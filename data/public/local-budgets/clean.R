# Reads the raw budget files of the Ministry of Finance and writes the small files the budget
# page uses. Run from the project folder: source("data/public/local-budgets/clean.R")
#
# The raw files are not on GitHub. Save them in data/private/local-budgets as apbd_2008.xls to
# apbd_2025.xlsx, purpose/purpose_2010.xlsx to purpose_2024.xlsx, consumer-prices.xlsx,
# inflation.xlsx, and the tables of the ministry's website as website/2024-ID-3319.xml and so on.

library(tidyverse)
library(readxl)

raw    <- "data/private/local-budgets/"
output <- "data/public/local-budgets/"

read_sheet <- function(file, sheet = 1) {
  read_excel(file, sheet, col_names = FALSE, col_types = "text", .name_repair = "minimal")
}
words      <- function(x) str_squish(as.character(unlist(x)))
number     <- function(x) suppressWarnings(as.numeric(unlist(x)))
is_place   <- function(x) str_detect(str_to_lower(x), "^(prov|kab|kota)") %in% TRUE

# --- The budget files: one long table with year, place, line, and value ---

# In some files every place is a row, and in others every place is a column
places_in_rows <- function(year, sheet, header, first_line, format) {
  table  <- read_sheet(budget_file(year), sheet)
  column <- which(map_lgl(table, \(x) sum(is_place(words(x))) > 20))[1]
  rows   <- which(is_place(words(table[[column]])))
  map(first_line:ncol(table), \(i) {
    label <- words(table[header, i]) |> discard(is.na) |> last()
    tibble(year, format, position = i, label, place = words(table[[column]][rows]),
           value = number(table[[i]][rows]))
  }) |>
    list_rbind()
}
places_in_columns <- function(year, sheet, header, first_line, format, unit = 1, label = 1) {
  table   <- read_sheet(budget_file(year), sheet)
  columns <- which(is_place(words(table[header, ])))
  rows    <- first_line:nrow(table)
  map(columns, \(i) {
    tibble(year, format, position = rows, label = words(table[[label]][rows]),
           place = words(table[header, i]), value = number(table[[i]][rows]) * unit)
  }) |>
    list_rbind()
}
budget_file <- function(year) list.files(raw, paste0("^apbd_", year), full.names = TRUE)

# From 2008 to 2010 there are two sheets. Every place filled in only one of them.
budgets_raw <- bind_rows(
  places_in_rows(2008, "SAP", 4, 4, "a"),
  places_in_rows(2008, "Permen", 4, 4, "b"),
  places_in_rows(2009, "Format_SAP", 3, 4, "a"),
  places_in_rows(2009, "Format_Permendagri13", 3, 4, "b"),
  places_in_columns(2010, "SAP", 4, 6, "a", unit = 1e6),
  places_in_columns(2010, "Permendagri", 4, 6, "b", unit = 1e6),
  map(2011:2012, \(year) places_in_rows(year, "gabungan", 6, 3, "b")),
  map(2013:2017, \(year) places_in_columns(year, as.character(year), 2, 4, "b", label = 4)),
  places_in_columns(2018, "LRA 2018", 4, 6, "b", label = 4),
  places_in_rows(2019, "last query", 6:8, 5, "b"),
  places_in_columns(2020, "Realisasi APBD 2020", 9, 12, "b"),
  places_in_columns(2021, "LRA 2021", 10, 12, "b"),
  places_in_columns(2022, "Sheet1", 5, 7, "b"),
  map(2023:2025, \(year) places_in_columns(year, "Tabel", 5, 6, "b"))
) |>
  filter(!is.na(label))

# --- The same name for the same line in every year ---

# The first pattern that fits a label gives the line its name. `part` is where the line stands:
# revenue (`income`), spending, or financing (money from last year, and loans). A line without a
# name is a subtotal or a note.
line_names <- tribble(
  ~part, ~pattern, ~line,
  "income", "^(total )?pendapatan( daerah)?$", "total_income",
  "income", "^(bagian )?pendapatan asli|^pad$|^pendapatan transfer$|perimbangan|^daper$|pusat - lainnya$|transfer pem(prov|erintah provinsi)", NA,
  "income", "transfer antar", "from_regions",
  "income", "transfer pemerintah pusat$", "centre",
  "income", "retribusi", "fees",
  "income", "dipisahkan", "companies",
  "income", "lain-lain (pad|pendapatan asli)", "other_own",
  "income", "bukan pajak dari|bagi hasil lainnya|bagi hasil pajak dari|bagi hasil provinsi|^pendapatan bagi hasil", "region_share",
  "income", "bagi hasil|^dbh$", "shared_revenue",
  "income", "pajak daerah", "taxes",
  "income", "umum|^dau$", "general_grant",
  "income", "alokasi khusus|^dak$", "special_grant",
  "income", "otonomi khusus|otsus|penyesuaian|insentif", "autonomy",
  "income", "bantuan keuangan", "region_aid",
  "income", "^lain-lain pendapatan( daerah)?( yang)? ?(yang )?sah", NA,
  "income", "hibah", "grants_received",
  "income", "darurat", "emergency_aid",
  "income", "lain", "other_income",
  "spending", "^belanja (tidak |tindak )?langsung$|^belanja operasi$|^(belanja )?transfer$", NA,
  "spending", "^belanja( daerah| dan transfer)?$", "total_spending",
  "spending", "pegawai", "staff",
  "spending", "barang", "goods",
  "spending", "bunga", "interest",
  "spending", "subsidi", "subsidies",
  "spending", "hibah", "grants",
  "spending", "sosial", "social",
  "spending", "tanah", "land",
  "spending", "mesin", "machines",
  "spending", "gedung", "buildings",
  "spending", "jalan", "roads",
  "spending", "aset tetap|pengerjaan", "other_fixed_assets",
  "spending", "aset", "other_assets",
  "spending", "modal", "capital",
  "spending", "terduga", "unexpected",
  "spending", "bagi hasil", "share_passed_on",
  "spending", "transfer lainnya|bantuan keuangan", "aid_passed_on",
  "spending", "lainnya", "other_spending",
  "financing", "^penerimaan( pembiayaan)?( daerah)?$", "total_in",
  "financing", "^penge(luaran|lularan)( pembiayaan)?( daerah)?$", "total_out",
  "financing", "sisa lebih perhitungan|silpa ta", "left_before",
  "financing", "^penerimaan (pinjaman|pembiayaan utang)", "loans",
  "financing", "\\butang", "debt_repaid",
  "financing", "pencairan", "reserve_used",
  "financing", "dipisahkan", "companies_sold",
  "financing", "kembali pemberian", "lending_returned",
  "financing", "piutang|bergulir|penerimaan pembiayaan lain", "other_in",
  "financing", "pembentukan", "reserve_filled",
  "financing", "penyertaan", "invested",
  "financing", "pemberian", "lending",
  "financing", "lanjutan|ketiga|^lainnya|pengeluaran pembiayaan lain", "other_out"
)
name_of <- function(label, part) {
  names <- filter(line_names, part == .env$part)
  names$line[map_int(label, \(x) detect_index(names$pattern, \(p) str_detect(x, p))) |> na_if(0)]
}

labels <- budgets_raw |>
  distinct(year, format, position, label) |>
  arrange(year, format, position) |>
  mutate(
    label = str_to_lower(label) |> str_remove("^[0-9. ]+") |> str_replace_all("propinsi", "provinsi"),
    part = case_when(
      cumany(str_detect(label, "^pembiayaan")) ~ "financing",
      cumany(str_detect(label, "^belanja( daerah)?$")) ~ "spending",
      .default = "income"
    ),
    .by = c(year, format)
  ) |>
  mutate(line = name_of(label, first(part)), .by = part) |>
  filter(!is.na(line)) |>
  # One sheet of 2010 has "Pembayaran Kegiatan Lanjutan" twice. The first one stands in the place of
  # loans given in the other sheet.
  mutate(line = if_else(
    year == 2010 & str_detect(label, "lanjutan") & sum(str_detect(label, "lanjutan")) == 2 &
      position == min(position[str_detect(label, "lanjutan")], Inf),
    "lending", line
  ), .by = c(year, format)) |>
  # These stand in some files twice. The last one is the complete one, or the one below a heading.
  filter(!line %in% c("total_spending", "capital", "unexpected") | position == max(position), .by = c(year, format, line))

# Some lines are made of two or three rows in some of the files. Those rows are kept too. Staff
# has two: first the pay that is not for one program (indirect), and then the pay that is.
labels <- labels |>
  mutate(
    detail = case_when(
      line == "staff" & n() == 2 ~ c("staff_indirect", "staff_direct")[row_number(position)],
      line == "shared_revenue" & str_detect(label, "sumber daya|^dana bagi hasil bukan") ~ "shared_resources",
      line == "shared_revenue" & str_detect(label, "^dana bagi hasil pajak$") ~ "shared_taxes",
      line == "other_in" & str_detect(label, "piutang") ~ "receivables",
      line == "other_in" & str_detect(label, "bergulir") ~ "revolving",
      line == "other_in" ~ "other_receipts",
      line == "other_out" & str_detect(label, "lanjutan") ~ "carried_work",
      line == "other_out" & str_detect(label, "ketiga") ~ "third_party",
      line == "other_out" ~ "other_payments"
    ),
    .by = c(year, format, line)
  )
add_rows <- function(labels, name) {
  budgets_raw |>
    inner_join(labels, by = c("year", "format", "position")) |>
    summarise(value = sum(value, na.rm = TRUE), .by = c(year, place, format, {{ name }})) |>
    pivot_wider(names_from = {{ name }}, values_from = value)
}
budgets <- add_rows(select(labels, year, format, position, line), line) |>
  left_join(
    add_rows(select(filter(labels, !is.na(detail)), year, format, position, detail), detail),
    by = c("year", "place", "format")
  )
# In 2009, Ogan Ilir has its revenue in one sheet and its spending in the other
in_two_sheets <- with(budgets, year == 2009 & str_detect(place, "Ogan Ilir"))
stopifnot(sum(in_two_sheets) == 2)
budgets <- budgets[in_two_sheets, ] |>
  mutate(format = "both") |>
  summarise(across(everything(), \(x) if (all(is.na(x))) NA else sum(x, na.rm = TRUE)), .by = c(year, place, format)) |>
  # The sheet with its spending does not divide capital spending into kinds
  mutate(across(c(land, machines, buildings, roads, other_fixed_assets, other_assets), \(x) NA)) |>
  bind_rows(budgets[!in_two_sheets, ]) |>
  filter(total_income > 0)

# --- The code of every place, the same as in the map ---

areas <- read_csv("data/public/forest-loss/districts.csv", show_col_types = FALSE) |>
  distinct(id, province = province_id, name = district)
provinces <- read_csv("data/public/forest-loss/provinces.csv", show_col_types = FALSE) |>
  distinct(id, name = province, island)

# Compares names without spaces, dots, and the word "Kabupaten"
short <- function(name) {
  str_to_upper(name) |>
    str_remove("^KAB(UPATEN)?\\b\\.?") |>
    str_replace("^PROV(INSI)?\\b\\.?", "PROV ") |>
    str_replace_all("KEPULAUAN|KEP\\b\\.?", "KEP") |>
    str_remove_all("\\(.*\\)|[^A-Z]")
}
# Other spellings, and places that got a new name
new_names <- c(
  ACEHPIDIE = "PIDIE", SIMEULEU = "SIMEULUE", TANAHKARO = "KARO", TOBASAMOSIR = "TOBA",
  KOTAPADANGSIDEMPUAN = "KOTAPADANGSIDIMPUAN", SAWAHLUNTOSIJUNJUNG = "SIJUNJUNG",
  OKUTIMUR = "OGANKOMERINGULUTIMUR", OKUSELATAN = "OGANKOMERINGULUSELATAN",
  PONTIANAK = "MEMPAWAH", PASIR = "PASER", KUTAI = "KUTAIKARTANEGARA",
  SANGIHETALAUD = "KEPSANGIHE", SANGIHE = "KEPSANGIHE", KEPSITARO = "KEPSIAUTAGULANDANGBIARO",
  PANGKAJENEKEP = "PANGKAJENEDANKEP", SELAYAR = "KEPSELAYAR", PULAUBURU = "BURU",
  MALUKUTENGGARABARAT = "KEPTANIMBAR", MAMUJUUTARA = "PASANGKAYU", BIREUN = "BIREUEN",
  SUBULUSSALAM = "KOTASUBULUSSALAM", PAKPAKBARAT = "PAKPAKBHARAT", MERANTI = "KEPMERANTI",
  PROVNANGGROEACEHDARUSSALAM = "PROVACEH", PROVBANGKABELITUNG = "PROVKEPBANGKABELITUNG",
  PROVRIAUKEP = "PROVKEPRIAU", PROVIRIANJAYABARAT = "PROVPAPUABARAT",
  PROVDIJOGJAKARTA = "PROVDIYOGYAKARTA", PROVDAERAHISTIMEWAYOGYAKARTA = "PROVDIYOGYAKARTA"
)
codes <- c(
  set_names(areas$id, short(areas$name)),
  set_names(provinces$id, short(paste("Prov", provinces$name)))
)
code_of <- function(place) {
  key <- short(place)
  unname(codes[coalesce(new_names[key], key)])
}
budgets <- mutate(budgets, id = code_of(place), .after = place)

# --- Fourteen budgets from the website of the ministry ---

# The Excel file of 2024 has no numbers for ten kabupaten, and an older version of the budget of
# the provincial government of Papua: its audited accounts have Rp 3,059 billion of revenue, and the file
# 2,693. The Excel file of 2025 has none for three governments. The website of the ministry has
# them all: djpk.kemenkeu.go.id/portal/data/apbd, read on 26 December 2026. The name of each
# file is the year and the code of the place. The website does not divide capital spending into
# kinds, so those stay unknown.
read_website <- function(file) {
  code  <- str_match(basename(file), "^([0-9]{4})-(ID-[0-9]+)")
  cells <- xml2::read_xml(file) |>
    xml2::xml_ns_strip() |>
    xml2::xml_find_all("//Row") |>
    map(\(row) str_squish(xml2::xml_text(xml2::xml_find_all(row, "Cell"))))
  tibble(label = str_to_lower(map_chr(cells, 1)), value = number(map_chr(cells, 3))) |>
    mutate(part = case_when(
      cumany(label == "pembiayaan daerah") ~ "financing", cumany(label == "belanja daerah") ~ "spending",
      .default = "income"
    )) |>
    # Headings, and rows that stand there twice: as a heading and as its only row
    filter(!label %in% c("akun", "pad", "tkdd", "pendapatan lainnya", "belanja lainnya", "pembiayaan daerah")) |>
    distinct(part, label, .keep_all = TRUE) |>
    mutate(line = name_of(label, first(part)), .by = part) |>
    (\(rows) { stopifnot(!anyNA(rows$line)); rows })() |>
    summarise(value = sum(value), .by = line) |>
    mutate(year = as.numeric(code[2]), id = code[3], format = "website") |>
    pivot_wider(names_from = line)
}
website <- map(list.files(paste0(raw, "website"), full.names = TRUE), read_website) |>
  list_rbind()
stopifnot(
  nrow(website) == 14, !anyNA(website$total_income), !anyNA(website$total_spending),
  !c("roads", "buildings", "land") %in% names(website)
)
budgets <- budgets |>
  anti_join(website, by = c("year", "id")) |>
  bind_rows(mutate(
    website, place = paste("website", id),
    # A row that is not on the website is 0, as long as the files of that year have it
    across(where(is.numeric), \(x) coalesce(x, 0))
  ))

# --- Checks ---

add_up <- function(data, ...) rowSums(select(data, any_of(c(...))), na.rm = TRUE)
income    <- c("taxes", "fees", "companies", "other_own", "centre", "shared_revenue",
               "general_grant", "special_grant", "autonomy", "from_regions", "region_share",
               "region_aid", "grants_received", "emergency_aid", "other_income")
spending  <- c("staff", "goods", "interest", "subsidies", "grants", "social", "capital",
               "unexpected", "share_passed_on", "aid_passed_on", "other_spending")
assets    <- c("land", "machines", "buildings", "roads", "other_fixed_assets", "other_assets")
money_in  <- c("left_before", "reserve_used", "companies_sold", "loans", "lending_returned", "other_in")
money_out <- c("reserve_filled", "invested", "debt_repaid", "lending", "other_out")
# The rows that are a part of another one
details   <- list(
  shared_revenue = c("shared_taxes", "shared_resources"),
  staff = c("staff_indirect", "staff_direct"), capital = assets,
  other_in = c("receivables", "revolving", "other_receipts"),
  other_out = c("carried_work", "third_party", "other_payments")
)
near <- function(a, b, rupiah = 1e6) abs(coalesce(a, 0) - coalesce(b, 0)) < rupiah

gaps <- budgets |>
  mutate(
    income_fits    = near(add_up(budgets, income), total_income),
    # In 2009 one of the two sheets leaves the money for other governments out of its total
    spending_fits  = near(add_up(budgets, spending), total_spending) |
      year == 2009 & near(add_up(budgets, setdiff(spending, c("share_passed_on", "aid_passed_on"))), total_spending),
    assets_fit     = is.na(roads) | near(add_up(budgets, assets), capital),
    details_fit    = pmap_lgl(
      imap(details, \(parts, line) {
        rowSums(!is.na(budgets[parts])) == 0 | near(add_up(budgets, parts), budgets[[line]])
      }),
      all
    ),
    financing_fits = near(add_up(budgets, money_in), total_in) &
      near(add_up(budgets, money_out), total_out)
  )
stopifnot(
  # 1. Every place has a code, and stands only once in a year
  !anyNA(budgets$id), !anyDuplicated(budgets[c("year", "id")]),
  # 2. The lines add up to the totals in the files. The raw files themselves have small gaps in
  #    the spending of two places in 2009, and in the financing of five places in 2010.
  gaps$income_fits, gaps$assets_fit, gaps$details_fit,
  gaps$year[!gaps$spending_fits] == 2009, sum(!gaps$spending_fits) == 2,
  gaps$year[!gaps$financing_fits] == 2010, sum(!gaps$financing_fits) == 5
)

# --- Numbers in the raw files that cannot be right ---

# Found in four ways. I compared every large line with the years before and after it. I checked
# whether the money left at the end of a year is what the next year starts with. I compared DAU
# with the regulation of the president that sets it for every place. And I compared the totals of
# 2012 to 2014 with the books of BPS about local finances, and some with the regional regulation
# on the accounts. These numbers stay empty on the page. Low numbers in the first year of a new
# kabupaten are normal, and stay. `what` says which part is wrong: "left" is only the money left
# over, "loans" only the loans received, and "central" only how the money from the central
# government is divided into DBH, DAU, DAK, and other funds.
problems <- tribble(
  ~year, ~place, ~what, ~why,
  2008, "Kab. Probolinggo", "all", "the same numbers as Kota Probolinggo",
  2009, "Kab. Aceh Singkil", "spending", "a large line is missing",
  2009, "Kab. Aceh Tengah", "spending", "salaries stand in another row",
  2009, "Kab. Mamuju Utara", "spending", "salaries stand in another row",
  2009, "Kab. Nduga", "spending", "no spending in the file",
  2010, "Kab. Mesuji", "all", "two large lines cannot be right",
  2010, "Kab. Tapanuli Tengah", "spending", "a large line is missing",
  2011, "Kab. Aceh Singkil", "spending", "a large line is missing",
  2011, "Kab. Mamberamo Tengah", "spending", "some rows are empty",
  2011, "Kab. Sijunjung", "spending", "a large line is missing",
  2011, "Kab. Situbondo", "spending", "goods and services are 0",
  2011, "Kota Bitung", "spending", "more than twice its revenue",
  2011, "Kota Gunung Sitoli", "income", "DAU is 1,000 times too low",
  2011, "Kota Kupang", "all", "far below the years around it",
  2011, "Kota Padang Sidempuan", "spending", "a large line is missing",
  2012, "Kab. Sekadau", "spending", "no spending in the file",
  2013, "Kab. Buru", "spending", "a large line is missing",
  2014, "Kab. Padang Pariaman", "all", "the same numbers as Kab. Pasaman",
  2014, "Kab. Sikka", "spending", "a large line is missing",
  2014, "Kota Bima", "income", "one line is about 30 times too high",
  2014, "Kota Tangerang Selatan", "all", "grants received and capital spending are far too high",
  2015, "Kab. Karawang", "spending", "a large line is missing",
  2015, "Kab. Ogan Komering Ulu", "spending", "a large line is missing",
  2016, "Kab. Manggarai Barat", "spending", "goods and services are written as grants",
  2023, "Kab. Aceh Utara", "spending", "goods and services are far too high",
  2023, "Kab. Bangka", "spending", "goods and services are far too high",
  2023, "Kab. Bengkalis", "spending", "goods and services are far too high",
  2023, "Kab. Parigi Moutong", "spending", "goods and services are far too high",
  2023, "Kab. Paser", "spending", "goods and services are far too high",
  2023, "Kab. Rote Ndao", "spending", "goods and services are far too high",
  2023, "Kab. Tojo Una Una", "spending", "goods and services are far too high",
  2025, "Kab. Minahasa Utara", "all", "one row of revenue is about 5 times too high, and a large part of the spending is missing",
  2025, "Kota Samarinda", "all", "revenue and spending are twice as high as in the city's own report (RLPPD 2025)",
  2011, "Prov. Kalimantan Tengah", "all", "the same numbers as in 2010",
  2012, "Kab. Indragiri Hulu", "all", "almost all numbers are those of 2013",
  2015, "Kab. Indragiri Hulu", "all", "the same numbers as Kab. Rokan Hulu",
  2021, "Prov. Maluku", "all", "the same numbers as in 2020",
  2021, "Kab. Konawe", "all", "the same numbers as in 2020",
  2012, "Kab. Pegunungan Bintang", "spending", "a large line is missing",
  2013, "Prov. Sumatera Barat", "spending", "a large line is missing",
  2013, "Kab. Pulau Morotai", "spending", "far more than the money it had",
  2014, "Kab. Kepulauan Aru", "spending", "a large line is missing",
  2014, "Kab. Sidoarjo", "spending", "more than the money it had",
  2015, "Kab. Way Kanan", "spending", "a large line is missing",
  2015, "Kab. Penukal Abab Lematang Ilir", "spending", "a large line is missing",
  2015, "Kab. Serdang Bedagai", "spending", "the money for villages is missing",
  2015, "Kab. Lebong", "spending", "the money for villages is missing",
  2015, "Kab. Bangka Selatan", "spending", "the money for villages is missing",
  2016, "Kab. Musi Rawas Utara", "spending", "the money for villages is missing",
  2016, "Kab. Pemalang", "spending", "the money for villages is missing",
  2016, "Kab. Trenggalek", "spending", "the money for villages is missing",
  2016, "Kab. Gorontalo", "spending", "the money for villages is missing",
  2021, "Kab. Muna Barat", "spending", "the money for villages is missing",
  2023, "Kab. Ogan Komering Ulu", "spending", "the money for villages is missing",
  2024, "Kab. Muna", "spending", "the money for villages is missing",
  2012, "Prov. Sulawesi Barat", "spending", "grants are written as interest",
  2013, "Prov. Lampung", "spending", "grants are written as interest",
  2014, "Prov. Bengkulu", "spending", "grants are written as interest",
  2012, "Kota Bitung", "left", "about 100 times too high",
  2018, "Kab. Lima Puluh Kota", "left", "a minus sign that does not belong there",
  2018, "Kab. Puncak", "left", "a minus sign that does not belong there",
  2018, "Kab. Intan Jaya", "left", "a minus sign that does not belong there",
  2018, "Kab. Yalimo", "left", "a minus sign that does not belong there",
  2024, "Kab. Halmahera Selatan", "left", "a minus sign that does not belong there",
  # DAU is not the amount in the regulation of the president
  2013, "Kota Sawahlunto", "income", "DAU is Rp 100 billion too high",
  2013, "Kab. Ogan Komering Ulu Timur", "all", "DAU is that of 2014, and BPS has other totals",
  # The regional regulation on the accounts, or BPS, has another total, which fits the next year
  2013, "Prov. Gorontalo", "all", "the plan, and not what was received and spent",
  2013, "Prov. Bengkulu", "spending", "about Rp 143 billion lower than in its accounts",
  2013, "Prov. Jambi", "spending", "about Rp 258 billion higher than in the book of BPS",
  2012, "Prov. Kepulauan Bangka Belitung", "income", "about Rp 99 billion higher than in the book of BPS",
  2014, "Prov. Papua Barat", "spending", "about Rp 83 billion lower than in the book of BPS",
  2012, "Kab. Tulang Bawang", "spending", "about Rp 181 billion higher than in the book of BPS",
  2012, "Kab. Aceh Utara", "spending", "about Rp 40 billion higher than in the book of BPS",
  2012, "Kab. Mamuju Utara", "income", "about Rp 11 billion lower than in the book of BPS",
  2013, "Kab. Minahasa Utara", "income", "about Rp 52 billion higher than in the book of BPS",
  2013, "Kab. Empat Lawang", "income", "about Rp 53 billion lower than in the book of BPS",
  2013, "Kota Batu", "income", "about Rp 34 billion lower than in the book of BPS",
  2013, "Kab. Hulu Sungai Selatan", "income", "about Rp 46 billion lower than in the book of BPS",
  2013, "Kab. Toraja Utara", "income", "about Rp 16 billion lower than in the book of BPS",
  2013, "Kab. Seruyan", "income", "about Rp 19 billion lower than in the book of BPS",
  2014, "Kab. Malaka", "income", "about Rp 8 billion higher than in the book of BPS",
  # One row is almost empty, and the next year does not fit by about the amount that is missing
  2010, "Kab. Pesisir Selatan", "income", "DAK is almost 0",
  2011, "Kab. Halmahera Timur", "income", "DAK is 0",
  2012, "Kab. Purworejo", "income", "special autonomy and adjustment funds are almost 0",
  2012, "Kab. Kendal", "income", "other revenue is 0",
  2012, "Kab. Karimun", "income", "other revenue is 0",
  2013, "Kab. Berau", "income", "other revenue is almost 0",
  2014, "Kota Serang", "income", "local taxes are about 10 times too low",
  2014, "Kab. Labuhanbatu", "income", "financial aid received is 0",
  2015, "Kota Palopo", "income", "revenue shares received are 0",
  2018, "Kab. Dharmasraya", "income", "revenue shares received are 0",
  2015, "Kab. Badung", "spending", "financial aid given is 0",
  2015, "Kab. Lampung Selatan", "spending", "financial aid given is 0",
  2017, "Prov. Papua Barat", "spending", "about half of capital spending is missing",
  # The start of the year fits neither the end of the year before nor the end of this year
  2008, "Kab. Kotabaru", "left", "with this shortfall the year ends at exactly 0",
  2009, "Kab. Dompu", "left", "it does not fit the years around it",
  2009, "Kota Prabumulih", "left", "it does not fit the years around it",
  2010, "Kab. Dogiyai", "left", "it does not fit the years around it",
  2010, "Kab. Minahasa Tenggara", "left", "it does not fit the years around it",
  2011, "Kab. Bekasi", "left", "it does not fit the years around it",
  2011, "Kota Sabang", "left", "it does not fit the years around it",
  2011, "Kab. Sukamara", "left", "it does not fit the years around it",
  2011, "Kab. Ngada", "left", "it does not fit the years around it",
  2012, "Kota Binjai", "left", "it does not fit the years around it",
  2012, "Kota Sorong", "left", "it does not fit the years around it",
  2013, "Kab. Bolaang Mongondow Utara", "left", "it does not fit the years around it",
  2014, "Prov. Bali", "left", "it does not fit the years around it",
  2014, "Kab. Bangli", "left", "it does not fit the years around it",
  2015, "Kab. Maybrat", "left", "it does not fit the years around it",
  2017, "Kota Makassar", "left", "it does not fit the years around it",
  2018, "Kab. Lombok Timur", "left", "it does not fit the years around it",
  2021, "Kab. Tapanuli Tengah", "left", "it does not fit the years around it",
  2021, "Kota Tual", "left", "it does not fit the years around it",
  2024, "Kab. Musi Banyuasin", "left", "it does not fit the years around it",
  2023, "Kab. Manokwari Selatan", "loans", "without this loan the next year fits exactly",
  # "central": the money from the central government is right as a whole, but not its kinds
  2008, "Kab. Gunung Mas", "income", "the central transfers are written as money from other local governments",
  2008, "Kota Banda Aceh", "central", "DAU is written as DAK",
  2008, "Kab. Tasikmalaya", "central", "DAU is written as DBH",
  2008, "Kab. Banyuwangi", "central", "DAU is written as DBH",
  2008, "Kab. Sampang", "central", "everything is written as an adjustment fund",
  2009, "Kab. Aceh Besar", "central", "DBH and DAK are 0",
  2009, "Prov. Jawa Timur", "central", "DBH is written as DAU",
  2009, "Prov. Bali", "central", "DAU is written as DBH",
  2009, "Kab. Kubu Raya", "central", "DAU is written as DBH",
  2010, "Kab. Jepara", "central", "DBH and DAK are 0",
  2010, "Kab. Sampang", "central", "DBH and DAK are 0",
  2011, "Kab. Aceh Tengah", "central", "DAU is written as DBH",
  2013, "Kab. Gunung Kidul", "income", "DBH is about Rp 222 billion too high",
  2013, "Kab. Asmat", "central", "most of DAU is written as DBH",
  2014, "Kab. Pasuruan", "central", "most of DAU is written as DBH",
  2016, "Kab. Aceh Utara", "central", "DBH is 0",
  2016, "Prov. Jambi", "central", "DBH is 0",
  2016, "Kab. Lampung Timur", "central", "DAU and DAK are written as DBH",
  2016, "Kab. Sukoharjo", "central", "DBH is 0",
  2018, "Kab. Rokan Hilir", "income", "all money from other governments is written as DAU",
  2020, "Kab. Bandung Barat", "central", "DAU is written as DBH",
  2020, "Kab. Banyuwangi", "central", "DAU and DAK are written as DBH",
  2008, "Kab. Berau", "central", "DAU is written as DBH",
  2009, "Kab. Aceh Tengah", "central", "DBH and DAK are 0",
  2009, "Kota Banda Aceh", "central", "DBH and DAK are 0",
  2009, "Kota Batam", "central", "a part of DBH is written as an adjustment fund",
  2010, "Kab. Aceh Tengah", "central", "DBH and DAK are 0",
  2012, "Prov. Aceh", "central", "a part is written as money from other local governments",
  2015, "Kab. Kutai Kartanegara", "central", "DAU and DAK are written as DBH",
  2016, "Kota Bukittinggi", "central", "DBH and DAK are 0",
  2018, "Prov. Bengkulu", "central", "a part of DAK is written as an adjustment fund",
  2018, "Kab. Cirebon", "central", "a part of DAK is written as an adjustment fund"
) |>
  mutate(id = code_of(place))
stopifnot(
  !anyNA(problems$id), !anyDuplicated(problems[c("year", "id", "what")]),
  nrow(anti_join(problems, budgets, by = c("year", "id"))) == 0
)

without <- function(...) {
  chosen <- filter(problems, what %in% c("all", ...))
  paste(budgets$year, budgets$id) %in% paste(chosen$year, chosen$id)
}
# Goes through the years of one place. A year ends with an unknown amount when its own start is
# unknown, so a 0 after it cannot be checked either.
without_zeros <- function(left, year, end) {
  for (i in seq_along(left)) {
    is_known <- i > 1 && !is.na(left[i - 1]) && !is.na(end[i - 1])
    is_first <- i == 1 && year[i] > 2008
    fits     <- is_first || is_known && abs(end[i - 1]) <= 1e9
    if (!is.na(left[i]) && near(left[i], 0) && !fits) left[i] <- NA
  }
  left
}

# In six budgets the surplus carried over stands in another row of financing. The amounts are what
# was left at the end of the year before.
surplus_elsewhere <- tribble(
  ~year, ~place, ~from,
  2012, "Kab. Manggarai", "reserve_used",
  2013, "Kota Subulussalam", "reserve_used",
  2015, "Kab. Buton Utara", "reserve_used",
  2017, "Prov. Jambi", "reserve_used",
  2016, "Kab. Lingga", "lending_returned",
  2018, "Kab. Lampung Tengah", "lending_returned"
) |>
  mutate(id = code_of(place))
for (k in seq_len(nrow(surplus_elsewhere))) {
  this <- surplus_elsewhere[k, ]
  row  <- which(budgets$year == this$year & budgets$id == this$id)
  stopifnot(length(row) == 1, near(budgets$left_before[row], 0), budgets[[this$from]][row] > 1e9)
  budgets$left_before[row] <- budgets[[this$from]][row]
  budgets[[this$from]][row] <- 0
}

clean <- budgets |>
  mutate(
    across(any_of(c("total_income", income, details$shared_revenue)), \(x) if_else(without("income"), NA, x)),
    across(any_of(c("total_spending", spending, assets, details$staff)), \(x) if_else(without("spending"), NA, x)),
    across(any_of(c("total_in", "total_out", money_in, money_out, details$other_in, details$other_out)), \(x) if_else(without(), NA, x)),
    left_before = if_else(without("left"), NA, left_before),
    loans = if_else(without("loans"), NA, loans)
  ) |>
  # Some files have nothing here, or 0, although the year before ended with money. I also do not
  # use it when I cannot tell: in 2008, and when the end of the year before is not known.
  arrange(id, year) |>
  mutate(
    left_before = without_zeros(
      left_before, year, total_income - total_spending + coalesce(total_in, 0) - coalesce(total_out, 0)
    ),
    .by = id
  ) |>
  select(
    year, id, any_of(c(income, spending, assets, money_in, money_out)),
    any_of(unlist(details, use.names = FALSE))
  ) |>
  mutate(across(-c(year, id), \(x) round(x / 1e6))) |> # million rupiah
  # From 2011 to 2018 most honoraria stand under salaries: BPS has Rp 5.8 trillion of them for the
  # provincial governments in 2018, and the file has 0. Only all personnel together is right.
  mutate(across(c(staff_indirect, staff_direct), \(x) if_else(between(year, 2011, 2018), NA, x))) |>
  arrange(id, year)

# --- Spending by purpose, 2010 to 2024 ---

# The ministry estimated some places in the files of 2010 to 2015
purposes <- c(
  "pelayanan umum" = "government", "ketertiban" = "safety", "ekonomi" = "economy",
  "lingkungan" = "environment", "perumahan" = "housing", "kesehatan" = "health",
  "pariwisata" = "tourism", "pendidikan" = "education", "perlindungan sosial" = "social_care",
  "lainnya" = "other"
)
read_purposes <- function(year) {
  table  <- read_sheet(
    paste0(raw, "purpose/purpose_", year, ".xlsx"),
    if (year == 2021) "pv_proposionalitas" else 1
  )
  header <- detect_index(1:8, \(i) any(str_detect(str_to_lower(words(table[i, ])), "pelayanan umum"), na.rm = TRUE))
  names  <- which(map_lgl(table, \(x) sum(is_place(words(x))) > 100))[1]
  rows   <- which(is_place(words(table[[names]])))
  tibble(position = seq_along(table), label = str_to_lower(words(table[header, ]))) |>
    fill(label) |> # one purpose has up to four columns, with its name above the first
    filter(position > names, !is.na(label), !str_detect(label, "total")) |>
    mutate(purpose = map_chr(label, \(x) {
      found <- detect_index(names(purposes), \(p) str_detect(x, p))
      if (found == 0) NA else purposes[[found]]
    })) |>
    filter(!is.na(purpose)) |>
    pmap(\(position, label, purpose) {
      tibble(year, id = code_of(words(table[[names]][rows])), purpose, value = number(table[[position]][rows]))
    }) |>
    list_rbind() |>
    summarise(value = sum(value, na.rm = TRUE), .by = c(year, id, purpose))
}
by_purpose <- map(2010:2024, read_purposes) |>
  list_rbind()

# A year of a place counts only if its purposes add up to its spending, within one percent
purpose_fits <- by_purpose |>
  summarise(sum = sum(value), .by = c(year, id)) |>
  inner_join(transmute(budgets, year, id, spending = add_up(budgets, spending)), by = c("year", "id")) |>
  filter(spending > 0, abs(sum / spending - 1) < 0.01)
stopifnot(!anyNA(by_purpose$id), nrow(purpose_fits) > 0.97 * n_distinct(by_purpose[c("year", "id")]))

# In the file of 2017 "environment" and "housing" are swapped for most places: environment is 15
# percent of all spending there and housing 2 percent, and in 2016 and 2018 it is the other way
# around. For some places, such as DKI Jakarta, they stand in the right place. So I swap them
# only when that brings a place closer to its own usual shares, in 2015, 2016, 2018, and 2019.
two_purposes <- by_purpose |>
  semi_join(purpose_fits, by = c("year", "id")) |>
  mutate(share = value / sum(value), .by = c(year, id)) |>
  filter(purpose %in% c("environment", "housing"), between(year, 2015, 2019)) |>
  pivot_wider(id_cols = c(year, id), names_from = purpose, values_from = share)
to_swap <- two_purposes |>
  filter(year != 2017) |>
  summarise(usual_e = median(environment), usual_h = median(housing), .by = id) |>
  inner_join(filter(two_purposes, year == 2017), by = "id") |>
  filter(
    abs(environment - usual_h) + abs(housing - usual_e) <
      abs(environment - usual_e) + abs(housing - usual_h)
  )
by_purpose <- by_purpose |>
  mutate(purpose = case_when(
    year == 2017 & id %in% to_swap$id & purpose == "environment" ~ "housing",
    year == 2017 & id %in% to_swap$id & purpose == "housing" ~ "environment",
    .default = purpose
  ))
# For these places the answer depends on which years I compare. Their two purposes stay empty.
cannot_tell <- code_of(c(
  "Kab. Pesisir Selatan", "Kab. Batanghari", "Kab. Subang", "Kab. Banyuwangi", "Kab. Situbondo",
  "Kota Surabaya", "Kab. Pandeglang", "Kab. Sambas", "Kab. Maros", "Kab. Soppeng", "Kab. Enrekang",
  "Kota Parepare", "Kab. Kolaka Timur", "Kab. Biak Numfor", "Kab. Nabire", "Prov. Jambi",
  "Prov. Kepulauan Riau"
))
stopifnot(!anyNA(cannot_tell), length(cannot_tell) == 17)

purposes_clean <- by_purpose |>
  semi_join(purpose_fits, by = c("year", "id")) |>
  anti_join(filter(problems, what %in% c("all", "spending")), by = c("year", "id")) |>
  mutate(value = round(value / 1e6)) |>
  pivot_wider(names_from = purpose, values_from = value, values_fill = 0) |>
  arrange(id, year)

# A kabupaten or kota does not stop paying for its schools for one year, and no government stops
# paying for its administration. So a year is left out when its share for education, health, or
# general public services is less than a third of what it usually is around then.
too_low <- function(share, year) {
  usual <- map_dbl(seq_along(share), \(i) {
    around <- order(abs(year - year[i]))[2:5] # the four nearest years
    median(share[around], na.rm = TRUE)
  })
  usual > 0.04 & share < usual / 3
}
purposes_clean <- purposes_clean |>
  mutate(all = add_up(purposes_clean, unname(purposes))) |>
  filter(
    !(id %in% areas$id & (too_low(education / all, year) | too_low(health / all, year))),
    !too_low(government / all, year),
    .by = id
  ) |>
  select(-all)
# The sums of provinces and of Indonesia use my best guess for the 17 places. For the places alone,
# the two purposes are only known together: `unsure` is what they add up to.
unsure <- purposes_clean$year == 2017 & purposes_clean$id %in% cannot_tell
purposes_alone <- purposes_clean |>
  mutate(
    unsure = if_else(.env$unsure, environment + housing, 0),
    across(c(environment, housing), \(x) if_else(.env$unsure, NA, x))
  )

# --- Consumer prices ---

# The index of Badan Pusat Statistik starts again at 100 every few years. Inside one part, the
# index gives the change of each month. Where a new part starts, a table with the monthly
# changes of all Indonesia fills in that one month. That table begins in 2010. For June 2008,
# BPS has 2.46 percent: https://www.bps.go.id/id/statistics-table/1/OTEzIzE=/
index <- read_sheet(paste0(raw, "consumer-prices.xlsx")) |>
  set_names(paste0("x", 1:16)) |>
  transmute(
    year  = as.integer(str_extract(x4, "^(19|20)[0-9]{2}")),
    month = match(str_squish(x4), month.name), value = number(x5)
  ) |>
  fill(year) |>
  filter(!is.na(month), !is.na(value), between(year, 2007, 2025))
changes <- read_sheet(paste0(raw, "inflation.xlsx"), "Inflasi KabKota")
january <- function(year) {
  column <- which(words(changes[1, ]) == year & words(changes[2, ]) == "Januari")
  number(changes[which(words(changes[[3]]) == "INDONESIA"), column])
}
new_part <- index$month == 1 & index$year %in% c(2014, 2020, 2024)
growth   <- index$value / lag(index$value)
growth[new_part] <- 1 + map_dbl(index$year[new_part], january) / 100
growth[index$year == 2008 & index$month == 6] <- 1.0246
prices <- index |>
  mutate(index = cumprod(coalesce(growth, 1))) |>
  filter(year >= 2008) |>
  summarise(index = mean(index), .by = year) |>
  mutate(index = round(100 * index / last(index), 2)) # 2025 = 100
# Prices never moved more than this in a month
stopifnot(nrow(prices) == 18, between(growth[-1], 0.99, 1.04))

# --- Indonesia and its provinces, with all their governments together ---

# A province here is the provincial government together with its kabupaten and kota. Money that
# one of them gives to another would count twice: as spending of the giver, and again as revenue
# and spending of the receiver. So I take it out on both sides, like the ministry does in its
# report about all governments together (PMK 188/2018, and LKPK 2023). The amount is what the
# receiver wrote down, because the line of the giver also holds money for villages.
# The givers are almost always provinces, and mostly give shared taxes. So the money comes out
# of the shared taxes of the province first, then out of its aid, and only then out of the aid
# of kabupaten. What kabupaten give to villages stays.
received <- c("from_regions", "region_share", "region_aid")
lines    <- unique(c(income, spending, money_in, money_out, unlist(details, use.names = FALSE)))
add      <- function(x) if (all(is.na(x))) NA else sum(x, na.rm = TRUE)

combine <- function(data) {
  data |>
    summarise(
      # Before a province had its own government, the money came from the province it was part of
      has_province = any(is_province),
      moved     = if (has_province[1]) add_up(pick(everything()), received) |> sum() else 0,
      # Only when the spending of the giver is known, there is something to take out of spending
      payable   = if (has_province[1]) sum(got[giver_is_known]) else 0,
      p_share   = sum(share_passed_on[is_province], na.rm = TRUE),
      across(all_of(lines), add),
      .groups = "drop"
    ) |>
    mutate(
      cut_share = pmin(payable, p_share),
      cut_aid   = pmin(payable - cut_share, coalesce(aid_passed_on, 0)),
      not_found = payable - cut_share - cut_aid,
      across(all_of(received), \(x) if_else(has_province & !is.na(x), 0, x)),
      share_passed_on = share_passed_on - cut_share,
      aid_passed_on   = aid_passed_on - cut_aid
    )
}
# In some files a row jumps for one year, and another row falls by about the same amount. For example,
# the money for villages of Musi Banyuasin stands under social assistance in 2018. I put such an amount back
# in the row where it stood in the years around it, and leave the wrong row empty. A fall is used
# only once, for the jump that fits it best.
wrong_row <- function(from, others) {
  around <- clean |>
    filter(!is.na(taxes), !is.na(staff)) |>
    select(year, id, all_of(c(from, others))) |>
    pivot_longer(-c(year, id), names_to = "row", values_to = "amount", values_transform = \(x) coalesce(x, 0)) |>
    arrange(id, row, year) |>
    mutate(
      low = pmin(lag(amount), lead(amount)), high = pmax(lag(amount), lead(amount)),
      has_both = year - lag(year) == 1 & lead(year) - year == 1, .by = c(id, row)
    ) |>
    filter(has_both)
  jumps <- filter(around, row == from, amount > 20000, amount > 4 * high)
  falls <- filter(around, row != from, amount < 0.6 * low)
  inner_join(jumps, falls, by = c("year", "id"), suffix = c("", "_to")) |>
    mutate(jump = amount - high, fall = low_to - amount_to) |>
    filter(fall > 0.5 * jump) |>
    slice_min(abs(fall - jump), by = c(year, id), with_ties = FALSE) |>
    transmute(year, id, from = row, to = row_to, amount, misfit = abs(fall - jump))
}
# Here the jump and the fall do not fit well. I cannot see where the amount belongs, so it stays
# where it stands in the file.
too_weak <- tribble(
  ~year, ~place,
  2013, "Kota Bandar Lampung",
  2014, "Kab. Ogan Komering Ulu Selatan",
  2014, "Kab. Ciamis",
  2016, "Kab. Mukomuko",
  2021, "Kab. Gowa",
  2024, "Kab. Rejang Lebong"
) |>
  mutate(id = code_of(place))
moved <- bind_rows(
  wrong_row("emergency_aid", setdiff(income, c("taxes", "fees", "companies", "centre", "from_regions"))),
  wrong_row("social", setdiff(spending, "staff")),
  wrong_row("subsidies", setdiff(spending, "staff")),
  # Aceh Utara: the code above cannot see this one, because its spending of 2012 is left out. The aid
  # is Rp 48 billion in 2012 and 56 in 2014, and 0 in 2013, when social assistance jumps to 53.
  tibble(year = 2013, id = "ID-1108", from = "social", to = "aid_passed_on"),
  # Money from the central government that stands under money from other local governments
  tibble(year = 2012, id = c("ID-11", "ID-13", "ID-19"), from = "region_share", to = "autonomy"),
  tibble(year = 2024, id = "ID-9404", from = "fees", to = "companies") # Mimika: income from mining
) |>
  mutate(amount = coalesce(amount, map_dbl(seq_along(id), \(k) clean[[from[k]]][clean$year == year[k] & clean$id == id[k]]))) |>
  anti_join(too_weak, by = c("year", "id")) |>
  filter(!is.na(amount)) |>
  slice_min(coalesce(misfit, 0), by = c(year, id, to), with_ties = FALSE) |>
  select(-misfit)
for (k in seq_len(nrow(moved))) {
  place <- which(clean$year == moved$year[k] & clean$id == moved$id[k])
  clean[[moved$to[k]]][place] <- coalesce(clean[[moved$to[k]]][place], 0) + clean[[moved$from[k]]][place]
  clean[[moved$from[k]]][place] <- NA
}

governments <- clean |>
  left_join(select(areas, id, province), by = "id") |>
  mutate(is_province = is.na(province), province = coalesce(province, id)) |>
  # The provincial government that gives money to a place. Before 2023 (and 2014), some of today's
  # provinces were part of another one.
  mutate(giver = case_when(
    province == "ID-65" ~ "ID-64", province %in% c("ID-93", "ID-94", "ID-95") ~ "ID-91",
    province == "ID-96" ~ "ID-92", .default = province
  )) |>
  mutate(
    giver = if (any(is_province)) province else giver, .by = c(year, province)
  ) |>
  mutate(giver_is_known = paste(year, giver) %in% paste(year, id)[is_province & !is.na(staff)])
# What a place got from other governments. When only its revenue is left out, the amount in its file
# still says how much of the spending of its province must not count twice.
in_file <- budgets |>
  transmute(
    year, id,
    # In Minahasa Utara in 2013, the autonomy and adjustment funds also stand in the revenue shares
    got_in_file = round((add_up(budgets, received) - if_else(id == "ID-7106" & year == 2013, autonomy, 0)) / 1e6)
  ) |>
  semi_join(filter(problems, what == "income"), by = c("year", "id")) |>
  # A provincial government gets nothing from itself. And for Gunung Mas in 2008, central money
  # stands in these rows.
  filter(id %in% areas$id, !(id == "ID-6210" & year == 2008))
governments <- governments |>
  mutate(got = add_up(governments, received)) |>
  left_join(in_file, by = c("year", "id")) |>
  mutate(got = if_else(is.na(taxes), coalesce(got_in_file, got), got))
by_province <- governments |> group_by(id = province, year) |> combine()
# A provincial government is a large part of its province. When its revenue or its spending is left out,
# the sum of the others would be far too low, so then there is no sum for the whole province.
no_sum <- filter(governments, is_province, is.na(taxes) | is.na(staff)) |>
  transmute(year, id, no_income = is.na(taxes), no_spending = is.na(staff))
by_province <- by_province |>
  left_join(no_sum, by = c("year", "id")) |>
  mutate(
    across(any_of(c(income, details$shared_revenue, money_in, money_out, details$other_in, details$other_out)),
           \(x) if_else(no_income %in% TRUE, NA, x)),
    across(any_of(c(spending, assets, details$staff)), \(x) if_else(no_spending %in% TRUE, NA, x))
  )
all_of_them <- governments |> group_by(id = "ID", year) |> combine()
# An island group is all its provinces, such as "island-jawa"
island_of   <- function(province) {
  island <- provinces$island[match(province, provinces$id)]
  paste0("island-", str_replace_all(str_to_lower(island), " ", "-"))
}
by_island   <- governments |> group_by(id = island_of(province), year) |> combine()
together    <- bind_rows(all_of_them, by_island, by_province)

# From 2008 to 2010 only some places split a line into its parts. Then the parts say too little
# about a whole province, and stay empty. The kinds of assets stay, because the page shows how
# much of the total they leave out.
for (line in setdiff(names(details), "capital")) {
  parts    <- details[[line]]
  is_split <- abs(add_up(together, parts) - together[[line]]) <= 0.01 * abs(together[[line]])
  together[parts] <- map(together[parts], \(x) if_else(is_split, x, NA))
}

stopifnot(
  # Income and spending go down by the same amount, apart from 0.2 percent that no giver wrote
  # down, mostly in 2008 and 2009
  sum(together$not_found) < 0.0025 * sum(together$moved),
  near(sum(add_up(all_of_them, income)) + sum(all_of_them$moved), sum(add_up(clean, income)), 1),
  near(sum(add_up(by_island, income)) + sum(by_island$moved), sum(add_up(clean, income)), 1),
  near(sum(add_up(all_of_them, spending)) + sum(all_of_them$payable) - sum(all_of_them$not_found),
       sum(add_up(clean, spending)), 1)
)

# The same for the purposes. Money for other governments is part of "government" there: in 99 of
# 100 budgets, that purpose is at least as large as the money passed on.
combine_purposes <- function(data) {
  data |>
    summarise(
      moved = sum(moved), known = sum(known_spending), all_spending = sum(all_spending),
      across(all_of(unname(purposes)), \(x) sum(x, na.rm = TRUE)), .groups = "drop"
    ) |>
    mutate(government = government - pmin(moved, government)) |>
    # Only when the places with usable numbers make up at least three quarters of the spending
    filter(known > 0.75 * all_spending)
}
purposes_wide <- governments |>
  mutate(all_spending = add_up(governments, spending)) |>
  left_join(purposes_clean, by = c("year", "id")) |>
  mutate(known_spending = if_else(is.na(education), 0, all_spending)) |>
  # Take out what the kabupaten got, but only when the numbers of the province that gave it are
  # there
  mutate(
    gives = paste(year, giver) %in% paste(year, id)[is_province & !is.na(education)],
    moved = if_else(gives, got, 0)
  )
purposes_together <- bind_rows(
  purposes_wide |> group_by(id = "ID", year) |> combine_purposes(),
  purposes_wide |> group_by(id = island_of(province), year) |> combine_purposes(),
  purposes_wide |>
    mutate(moved = if_else(giver == province, moved, 0)) |>
    group_by(id = province, year) |> combine_purposes() |>
    anti_join(filter(no_sum, no_spending), by = c("year", "id"))
)
combined <- together |>
  select(year, id, all_of(lines)) |>
  left_join(select(purposes_together, year, id, all_of(unname(purposes))), by = c("year", "id")) |>
  arrange(id, year)

# Where the kinds of central transfers are mixed up, the page only shows them together in one number,
# as the files do since 2021. The same goes for the province and the island of such a place. In the
# sum for Indonesia it matters little, so that stays.
kinds <- c("shared_revenue", "general_grant", "special_grant", "autonomy")
mixed <- filter(problems, what == "central") |>
  mutate(province = coalesce(areas$province[match(id, areas$id)], id))
mixed <- distinct(bind_rows(
  select(mixed, year, id), transmute(mixed, year, id = province), transmute(mixed, year, id = island_of(province))
))
in_one_number <- function(data, places = mixed) {
  is_mixed <- paste(data$year, data$id) %in% paste(places$year, places$id)
  data$centre <- if_else(is_mixed, add_up(data, c("centre", kinds)), data$centre)
  mutate(data, across(all_of(c(kinds, details$shared_revenue)), \(x) if_else(is_mixed, NA, x)))
}
# A provincial government alone has the id of its province here, but its own kinds can be right
clean    <- in_one_number(clean, filter(problems, what == "central"))
combined <- in_one_number(combined)

# --- Everything the page can show ---

# `of` says what a number is compared with. `name` follows the English of Statistics Indonesia
# (BPS) and of the accounts of the Ministry of Finance where they have a word, and `official` is
# the name in the files.
numbers <- tribble(
  ~key, ~part, ~group, ~of, ~name, ~official,
  # Groups of rows
  "income", "sum", NA, NA, "All revenue", "Pendapatan Daerah",
  "own", "sum", NA, "income", "Own revenue (PAD)", "Pendapatan Asli Daerah (PAD)",
  "central", "sum", NA, "income", "Central transfers", "Transfer Pemerintah Pusat",
  "regions", "sum", NA, "income", "From other local governments", "Transfer Antar Daerah",
  "others", "sum", NA, "income", "Grants and other revenue", "Lain-lain Pendapatan Daerah yang Sah",
  "spending", "sum", NA, NA, "All spending", "Belanja Daerah",
  "passed", "sum", NA, "spending", "Transfers to villages, others", "Belanja Transfer",
  "help", "sum", NA, "spending", "Grants, social aid, subsidies", "Belanja Hibah, Bantuan Sosial, dan Subsidi",
  "rest", "sum", NA, "spending", "Interest, unforeseen, other", "Belanja Bunga, Tidak Terduga, dan Lainnya",
  # Every row of the budget
  "taxes", "income", "Own revenue (PAD)", "income", "Local taxes", "Pajak Daerah",
  "fees", "income", "Own revenue (PAD)", "income", "Fees and charges", "Retribusi Daerah",
  "companies", "income", "Own revenue (PAD)", "income", "Dividends from companies", "Hasil Pengelolaan Kekayaan Daerah yang Dipisahkan",
  "other_own", "income", "Own revenue (PAD)", "income", "Other own revenue", "Lain-lain PAD yang Sah",
  "centre", "income", "Central transfers", "income", "Central transfers, total", "Pendapatan Transfer Pemerintah Pusat",
  "shared_revenue", "income", "Central transfers", "income", "Revenue sharing (DBH)", "Dana Bagi Hasil (DBH)",
  "shared_taxes", "income", "Central transfers", "income", "DBH from taxes", "Dana Bagi Hasil Pajak",
  "shared_resources", "income", "Central transfers", "income", "DBH from natural resources", "Dana Bagi Hasil Sumber Daya Alam",
  "general_grant", "income", "Central transfers", "income", "General allocation (DAU)", "Dana Alokasi Umum (DAU)",
  "special_grant", "income", "Central transfers", "income", "Special allocation (DAK)", "Dana Alokasi Khusus (DAK)",
  "autonomy", "income", "Central transfers", "income", "Special autonomy, adjustment", "Dana Penyesuaian dan Otonomi Khusus",
  "from_regions", "income", "From other local governments", "income", "Local transfers, total", "Pendapatan Transfer Antar Daerah",
  "region_share", "income", "From other local governments", "income", "Revenue shares received", "Bagi Hasil dari Provinsi atau Pemda Lain",
  "region_aid", "income", "From other local governments", "income", "Financial aid received", "Bantuan Keuangan dari Provinsi atau Pemda Lain",
  "grants_received", "income", "Grants and other revenue", "income", "Grants received", "Pendapatan Hibah",
  "emergency_aid", "income", "Grants and other revenue", "income", "Emergency fund from centre", "Dana Darurat",
  "other_income", "income", "Grants and other revenue", "income", "Other revenue", "Lain-lain Pendapatan Sesuai Ketentuan",
  "staff", "spending", "Operating spending", "spending", "Personnel", "Belanja Pegawai",
  "staff_indirect", "spending", "Operating spending", "spending", "Salaries (indirect)", "Belanja Pegawai Tidak Langsung",
  "staff_direct", "spending", "Operating spending", "spending", "Honoraria (direct)", "Belanja Pegawai Langsung",
  "goods", "spending", "Operating spending", "spending", "Goods and services", "Belanja Barang dan Jasa",
  "interest", "spending", "Operating spending", "spending", "Interest on debt", "Belanja Bunga",
  "subsidies", "spending", "Operating spending", "spending", "Subsidies", "Belanja Subsidi",
  "grants", "spending", "Operating spending", "spending", "Grants given", "Belanja Hibah",
  "social", "spending", "Operating spending", "spending", "Social assistance", "Belanja Bantuan Sosial",
  "capital", "spending", "Capital spending", "spending", "Capital spending", "Belanja Modal",
  "land", "spending", "Capital spending", "spending", "Land", "Belanja Modal Tanah",
  "machines", "spending", "Capital spending", "spending", "Equipment and machinery", "Belanja Modal Peralatan dan Mesin",
  "buildings", "spending", "Capital spending", "spending", "Buildings and structures", "Belanja Modal Gedung dan Bangunan",
  "roads", "spending", "Capital spending", "spending", "Roads, irrigation, networks", "Belanja Modal Jalan, Jaringan, dan Irigasi",
  "other_fixed_assets", "spending", "Capital spending", "spending", "Other fixed assets", "Belanja Modal Aset Tetap Lainnya",
  "other_assets", "spending", "Capital spending", "spending", "Other assets", "Belanja Modal Aset Lainnya",
  "unexpected", "spending", "Unforeseen and transfers", "spending", "Unforeseen spending", "Belanja Tidak Terduga",
  "share_passed_on", "spending", "Unforeseen and transfers", "spending", "Revenue shares paid out", "Belanja Bagi Hasil",
  "aid_passed_on", "spending", "Unforeseen and transfers", "spending", "Financial aid given", "Belanja Bantuan Keuangan",
  "other_spending", "spending", "Unforeseen and transfers", "spending", "Other spending", "Belanja Lainnya",
  "left_before", "financing", "Financing receipts", "income", "Surplus carried over (SiLPA)", "Sisa Lebih Perhitungan Anggaran Tahun Sebelumnya (SiLPA)",
  "reserve_used", "financing", "Financing receipts", "income", "Reserve fund withdrawals", "Pencairan Dana Cadangan",
  "companies_sold", "financing", "Financing receipts", "income", "Sales of equity holdings", "Hasil Penjualan Kekayaan Daerah yang Dipisahkan",
  "loans", "financing", "Financing receipts", "income", "Loans received", "Penerimaan Pinjaman Daerah",
  "lending_returned", "financing", "Financing receipts", "income", "Loans given, paid back", "Penerimaan Kembali Pemberian Pinjaman Daerah",
  "other_in", "financing", "Financing receipts", "income", "Other financing receipts", "(my sum of three rows)",
  "receivables", "financing", "Financing receipts", "income", "Receivables collected", "Penerimaan Piutang Daerah",
  "revolving", "financing", "Financing receipts", "income", "Revolving funds returned", "Penerimaan Kembali Investasi Dana Bergulir",
  "other_receipts", "financing", "Financing receipts", "income", "Receipts not specified", "Penerimaan Pembiayaan Lainnya",
  "reserve_filled", "financing", "Financing payments", "income", "Reserve fund deposits", "Pembentukan Dana Cadangan",
  "invested", "financing", "Financing payments", "income", "Equity investment", "Penyertaan Modal Daerah",
  "debt_repaid", "financing", "Financing payments", "income", "Loans repaid", "Pembayaran Cicilan Pokok Utang",
  "lending", "financing", "Financing payments", "income", "Loans given", "Pemberian Pinjaman Daerah",
  "other_out", "financing", "Financing payments", "income", "Other financing payments", "(my sum of three rows)",
  "carried_work", "financing", "Financing payments", "income", "Unfinished work of last year", "Pembayaran Kegiatan Lanjutan",
  "third_party", "financing", "Financing payments", "income", "Third-party funds paid over", "Pengeluaran Perhitungan Pihak Ketiga",
  "other_payments", "financing", "Financing payments", "income", "Payments not specified", "Pengeluaran Pembiayaan Lainnya",
  "education", "purpose", "Function", "purposes", "Education", "Pendidikan",
  "health", "purpose", "Function", "purposes", "Health", "Kesehatan",
  "government", "purpose", "Function", "purposes", "General public services", "Pelayanan Umum",
  "housing", "purpose", "Function", "purposes", "Housing, public facilities", "Perumahan dan Fasilitas Umum",
  "economy", "purpose", "Function", "purposes", "Economic affairs", "Ekonomi",
  "environment", "purpose", "Function", "purposes", "Environmental protection", "Lingkungan Hidup",
  "social_care", "purpose", "Function", "purposes", "Social protection", "Perlindungan Sosial",
  "safety", "purpose", "Function", "purposes", "Public order, security", "Ketertiban dan Keamanan",
  "tourism", "purpose", "Function", "purposes", "Tourism, and culture to 2020", "Pariwisata dan Budaya",
  "other", "purpose", "Function", "purposes", "No function given", "Lainnya"
)

# What each number means, after PP 12/2019 (articles 27 to 82), Permendagri 13/2006 for the rows
# that ended in 2020, and UU 1/2022
about <- tribble(
  ~key, ~about,
  "income", "All money that local governments received in the year and do not have to pay back. Loans, and the surplus carried over from the year before, are not in it.",
  "own", "Money that local governments raise themselves: local taxes, fees, dividends from companies, and others such as bank interest and fines.",
  "central", "Money that local governments received from the central government, such as DBH, DAU, DAK, and village funds. What ministries spend in the region themselves is not in it.",
  "regions", "Money that a local government received from another local government. Mostly a province pays it to its kabupaten and kota: a part of its taxes, and financial aid.",
  "others", "Money that local governments received in other ways. It is my sum of three rows: grants received, the emergency fund, and other revenue.",
  "spending", "What local governments paid for their work in the year, such as pay, goods, and roads. Paying back loans, lending money, and investing in companies are not in it. They stand under financing.",
  "passed", "Money that local governments paid to villages and to other local governments: a part of their taxes and fees, and financial aid. In 2008 and 2009 most files had no row for financial aid, so this page shows it from 2010.",
  "help", "Money that local governments gave away. It is my sum of three rows. Grants go to governments, companies, and organisations, also to recognised groups of people. Subsidies go to companies. Social assistance goes to people, families, and groups. In 2008 and 2009 most of the financial aid to villages and other governments also stood here, so this page shows it from 2010.",
  "rest", "Three small kinds of spending that I added up: interest on debt, unforeseen spending such as after disasters, and other spending.",
  "taxes", "Taxes that people and companies pay to local governments. Provinces tax, for example, vehicles, vehicle fuel, and, since 2014, cigarettes. The central government collects the cigarette tax for them. Kabupaten and kota tax, for example, hotels, restaurants, electricity, property transfers (since 2011), and land and buildings in towns and villages (since 2014 at the latest). DKI Jakarta has both kinds.",
  "fees", "Money that people and companies pay to local governments for a service or a permit. Since 2024 this includes services of local public service agencies (BLUD), such as public hospitals.",
  "companies", "The part of the profit that companies pay to a local government, because it has invested in them. These can be local, state, or private companies.",
  "other_own", "Own revenue that is not a tax, fee, or dividend, such as bank interest, sales of assets, and fines. Until 2023 also most income of local public service agencies (BLUD), such as many public hospitals. In 2017 also school money (BOS) in many kabupaten and kota.",
  "centre", "All money that local governments received from the central government, in one number. The files have this row since 2021. Since then it is the same as Central transfers.",
  "shared_revenue", "Money that local governments received from the central government. The central government collects certain revenues, such as income tax and money from oil, gas, and mining, and by law it passes a percentage on to them. This is not what a region paid to the central government.",
  "shared_taxes", "The part of DBH that comes from taxes. The central government collects income tax of individuals, land tax, tax on property transfers, and tobacco excise, and passes a percentage on to local governments.",
  "shared_resources", "The part of DBH that comes from natural resources. The central government receives money from forestry, minerals and coal, oil, gas, geothermal energy, and fisheries, and passes a percentage on to local governments.",
  "general_grant", "Money that local governments received from the central government to make the financial differences between regions smaller. Until 2020, the last year of this row, a region got more when it had more salaries of civil servants to pay, and when its needs were larger than the revenue it could raise.",
  "special_grant", "Money that local governments received from the central government for activities that the central government chooses, such as school buildings. Since 2016 also for teacher allowances and the running costs of schools.",
  "autonomy", "Several kinds of money that local governments received from the central government, in one row. The files do not say how much each was. They are: special autonomy funds, only for Aceh and Papua; adjustment funds, from 2011 to 2015 mostly for teacher allowances and schools (BOS); and in most places village funds since 2015, and the funds for Yogyakarta. In Papua, the provinces passed a part on to kabupaten and kota, which also wrote it here. So for the island group a part counts twice.",
  "from_regions", "All money that a local government received from other local governments, in one number. The files have this row since 2021. Since then it is the same as From other local governments.",
  "region_share", "Money that a local government received from another one: a percentage of its taxes. Mostly a province pays kabupaten and kota a part of the taxes on vehicles and fuel.",
  "region_aid", "Money that a local government received from another one: to even out their finances, for cooperation, or for a set purpose.",
  "grants_received", "Money, goods, or services that local governments received from others and do not have to pay back. From 2018 to 2020, by the amounts, mostly school money (BOS) in kabupaten and kota.",
  "emergency_aid", "Money that local governments received from the central government after a disaster, when they cannot pay for it themselves.",
  "other_income", "Money that local governments received and that fits no other row. From 2016 to 2018 the village funds of some kabupaten, such as Brebes and Klaten, stand here. In 2021 the rule put school money (BOS) of kabupaten and kota here.",
  "staff", "Pay and allowances that local governments give to civil servants (ASN), the head of the region and the deputy, and council members. The rule (PP 12/2019) names no other workers here. Until 2020 also extra pay for work on programs. A law of 2022 limits personnel to 30% of all spending, with five years to reach it. The law does not count the teacher allowances from central transfers (UU 1/2022, article 146). This row does count them. So a place with more than 30% here can still be within the limit.",
  "staff_indirect", "Salaries and allowances that local governments pay their staff, whatever they work on. In the budget this is called indirect, because it does not belong to one program. The files have it until 2020. From 2011 to 2018 the files put most honoraria under salaries, so this page leaves those years out.",
  "staff_direct", "Extra pay and wages that local governments give for work on one program or activity. In the budget this is called direct. The files have it until 2020. From 2011 to 2018 the files put most honoraria under salaries, so this page leaves those years out.",
  "goods", "What local governments pay for goods and services that they use within 12 months, such as supplies, rent, maintenance, and travel. Also goods that they buy to give or sell to people.",
  "interest", "Interest that local governments pay on the money they borrowed. Paying back the loan itself stands under financing.",
  "subsidies", "Money that local governments pay to companies, so that a basic product or service stays affordable for people.",
  "grants", "Money, goods, or services that local governments give for a set purpose to the central government, other local governments, companies, organisations, or recognised groups of people. Since 2021 also to political parties.",
  "social", "Money or goods that local governments give to people, families, or groups. Since a rule of 2011 it is meant for people who would otherwise fall into serious hardship, for example because of a crisis or a natural disaster. In 2008 and 2009 most of the financial aid to villages and other governments also stood here, so this page shows it from 2010.",
  "capital", "What local governments pay for things that they use themselves for more than 12 months: land, equipment, buildings, roads, irrigation, and networks.",
  "land", "What local governments pay to buy land and make it ready for use.",
  "machines", "What local governments pay for machines, motor vehicles, electronics, and office equipment.",
  "buildings", "What local governments pay to buy or build offices, schools, hospitals, and other buildings, until they are ready for use.",
  "roads", "What local governments pay for roads, bridges, irrigation, and networks such as those for water and electricity.",
  "other_fixed_assets", "What local governments pay for lasting things that are not land, machines, buildings, or roads, such as books and art.",
  "other_assets", "What local governments pay for other lasting things, such as those that are not used for the work of the government.",
  "unexpected", "What local governments pay for emergencies such as disasters, for urgent needs that could not be planned, and to give back money when they had received too much in earlier years. Since 2020 also some social assistance. For all of Indonesia it was highest in 2020.",
  "share_passed_on", "Money that a province pays to its kabupaten and kota: a percentage of its taxes. Or money that a kabupaten pays to its villages: a percentage of its taxes and fees.",
  "aid_passed_on", "Money that local governments give to villages and other local governments. Since 2015 the village funds (Dana Desa) of the central government are also here. They stand in the budget of the kabupaten, also since 2020, when they began to go straight to the villages. From 2011 to 2020 also money for political parties. In 2008 and 2009 most files had no row for financial aid, so this page shows it from 2010.",
  "other_spending", "A row that only stands in the file of 2020. The file does not say what the money was for.",
  "left_before", "Money that was left at the end of the year before, so local governments could still use it in this year. It is everything that came in during that year, also loans and older surpluses, minus everything that was paid. Below 0 means that more was paid than came in. A part of it may only be used for a set purpose. The files do not say how much.",
  "reserve_used", "Money that local governments took out of their own savings (the reserve fund). They save it over several years for projects that are too large for one year.",
  "companies_sold", "Money that local governments received because they sold a company, or a part of one.",
  "loans", "Money that local governments borrowed and received in the year. They have to pay it back later.",
  "lending_returned", "Money that local governments had lent to others, and that was paid back to them.",
  "other_in", "My sum of three rows: old bills that others paid to local governments, money that came back from small loan funds, and receipts that the files do not explain.",
  "receivables", "Money that others still owed to local governments, and paid to them in this year.",
  "revolving", "Money that came back to local governments from funds for small loans to community groups and small firms.",
  "other_receipts", "Other money that came in under financing. The files do not say what it is.",
  "reserve_filled", "Money that local governments put into their own savings (the reserve fund), for projects that are too large for one year.",
  "invested", "Money that local governments invested in companies, such as those of the local government or the state.",
  "debt_repaid", "Money that local governments paid back on what they had borrowed. The interest stands under spending.",
  "lending", "Money that local governments lent to other governments, companies, cooperatives, or people. They get it back later.",
  "other_out", "My sum of three rows: work that was not finished in the year before, money that was held for others, and payments that the files do not explain.",
  "carried_work", "What local governments paid for activities that were not finished in the year before.",
  "third_party", "Money that local governments had held for others, such as contributions taken from salaries, and now paid to them.",
  "other_payments", "Other money that went out under financing. The files do not say what it is.",
  "education", "What local governments spent on education: pay, goods, and buildings together. It also includes youth, sports, and libraries, and since 2021 culture. By law, at least 20% of spending is for education. The ministry checks this in its own way, so its share can be different from the one here. Do not compare 2024 with earlier years, because the file of 2024 counts education differently.",
  "health", "What local governments spent on health: pay, goods, and buildings together. Do not compare 2024 with earlier years, because the file of 2024 counts health differently.",
  "government", "What local governments spent on running the government: the council, the offices, and the finance department. Most of the money that they pass on to villages and other governments also stands here.",
  "housing", "What local governments spent on housing and public facilities. Until 2020 all public works stood here. Since 2021 roads, irrigation, and government buildings stand under economic affairs. Do not compare 2020 and earlier years with 2021 and later years.",
  "economy", "What local governments spent on the economy, such as farming, trade, and transport. Since 2021 also roads, irrigation, and government buildings, which stood under housing before. Do not compare 2020 and earlier years with 2021 and later years.",
  "environment", "What local governments spent on protecting the environment: pay, goods, and buildings together.",
  "social_care", "What local governments spent on social protection, such as social services and the protection of women and children: pay, goods, and buildings together. This is a task of the government. The row Social assistance is something else: money or goods that people receive.",
  "safety", "What local governments spent on public order and security: pay, goods, and buildings together.",
  "tourism", "What local governments spent on tourism: pay, goods, and buildings together. Until 2020 also on culture, which stands under education since 2021. Do not compare 2020 and earlier years with 2021 and later years.",
  "other", "Spending that the file does not put under any of the nine functions. Only some files have this row."
)
numbers <- left_join(numbers, about, by = "key")

# What each group is made of
groups <- list(
  own      = c("taxes", "fees", "companies", "other_own"),
  central  = c("centre", "shared_revenue", "general_grant", "special_grant", "autonomy"),
  regions  = received,
  others   = c("grants_received", "emergency_aid", "other_income"),
  passed   = c("share_passed_on", "aid_passed_on"),
  help     = c("grants", "subsidies", "social"),
  rest     = c("interest", "unexpected", "other_spending"),
  income   = income, spending = spending, purposes = c(unname(purposes), "unsure")
)
stopifnot(setequal(numbers$key, c(lines, purposes, setdiff(names(groups), "purposes"))))

# Every number of every place: the rows, the groups, and what the shares are a part of
add_groups <- function(data) {
  sums <- map(groups, \(keys) {
    known <- if ("education" %in% keys) !is.na(data$education)
             else if (all(keys %in% income)) !is.na(data$taxes) else !is.na(data$staff)
    if_else(known, add_up(data, keys), NA)
  })
  bind_cols(data, as_tibble(sums))
}
each_alone <- clean |>
  left_join(purposes_alone, by = c("year", "id")) |>
  add_groups()
kabupaten_all <- filter(each_alone, id %in% areas$id)
combined_all <- add_groups(combined)
share_of <- function(data, key) 100 * data[[key]] / data[[numbers$of[numbers$key == key]]]

# Where each of the five blues begins. For the numbers in the short menu I chose the limits. For
# all others: about 40, 60, 80, and 93 percent of all amounts above zero lie below them.
round_nice <- function(x) {
  size <- 10^floor(log10(x))
  signif(pmax(1, round(2 * x / size) / 2) * size, 2)
}
limits_for <- function(key) {
  shares <- share_of(kabupaten_all, key)
  limits <- round_nice(quantile(shares[shares > 0], c(0.4, 0.6, 0.8, 0.93), na.rm = TRUE, names = FALSE))
  for (i in 2:4) if (limits[i] <= limits[i - 1]) limits[i] <- signif(1.5 * limits[i - 1], 2)
  limits
}
my_limits <- list(
  own = c(5, 10, 20, 40), central = c(60, 70, 80, 90), staff = c(30, 35, 40, 50),
  goods = c(15, 20, 25, 30), capital = c(10, 15, 20, 30), passed = c(5, 10, 15, 20),
  education = c(20, 25, 30, 35), health = c(10, 15, 20, 25), left_before = c(2, 5, 10, 20),
  government = c(25, 30, 35, 45), aid_passed_on = c(5, 10, 15, 20),
  staff_indirect = c(40, 45, 55, 60), staff_direct = c(2.5, 4.5, 6.5, 9),
  # In trillion rupiah for a kabupaten. For a province, see `forAmounts` in fiscal-space.js.
  income = c(0.5, 1, 2, 4), spending = c(0.5, 1, 2, 4)
)
numbers <- numbers |>
  mutate(
    within = map_chr(key, \(key) names(details)[map_lgl(details, \(parts) key %in% parts)][1]),
    limits = map(key, \(key) my_limits[[key]] %||% limits_for(key)),
    # The years with amounts. The kinds of assets, for example, are missing from 2011 to 2021.
    years = map_chr(key, \(key) {
      data <- bind_rows(kabupaten_all, combined_all)
      if (key == "centre") data <- filter(data, year >= 2021) # before, only for the mixed-up ones
      # In 2008 and 2009 most places used a format (SAP) without a row for financial aid. Most of
      # it stands under social assistance there. The amounts stay in the files, because all
      # spending is right only with them, but the page shows these numbers from 2010.
      if (key %in% c("aid_passed_on", "social", "passed", "help")) data <- filter(data, year >= 2010)
      paste(sort(unique(data$year[!data[[key]] %in% c(0, NA)])), collapse = " ")
    })
  ) |>
  unnest_wider(limits, names_sep = "_")

# --- Taxes of all Indonesia, and what goes to the regions, 2024 ---

# Typed over from the audited accounts of the central government (LKPP 2024), in trillion rupiah:
# the pages about tax revenue (B.2.1.1), transfers to local governments (B.2.2.2), and appendix
# 2.A. Money that the central government really received and paid.
taxes_2024 <- tribble(
  ~part, ~name, ~trillion, ~what,
  "tax", "VAT and luxury goods tax", 808.09 + 0.80 + 19.54, "PPN and PPnBM, also on imports",
  "tax", "Income tax: companies", 332.65 + 65.11, "PPh articles 25/29 of companies, and PPh of oil and gas",
  "tax", "Income tax: other kinds", 140.87 + 35.73 + 73.76 + 64.53 + 82.85 + 0.18 + 8.31, "PPh articles 4(2), 22, 23, and 26, and other",
  "tax", "Income tax: individuals", 243.56 + 14.40, "PPh article 21, and articles 25/29 of individuals",
  "tax", "Excise (cukai)", 226.37, "Cukai",
  "tax", "Import and export duties", 52.97 + 20.89, "Bea masuk and bea keluar",
  "tax", "Land tax and other taxes", 32.49 + 6.97 + 1.77, "PBB of plantations, forestry, mining, oil, and gas; stamp duty; interest and fines",
  "transfer", "General allocation (DAU)", 429.21, "Dana Alokasi Umum",
  "transfer", "Special allocation (DAK)", 50.89 + 130.44 + 2.21, "Dana Alokasi Khusus, with grants to regions",
  "transfer", "Revenue sharing (DBH)", 153.17, "Dana Bagi Hasil",
  "transfer", "Village funds", 70.93, "Dana Desa",
  "transfer", "Special autonomy, other", 18.27 + 1.42 + 7.00, "Dana Otonomi Khusus, Yogyakarta, and incentives",
  # DBH paid in 2024 (B.2.2.2), and not yet paid: PMK 120/2025, the balance up to 2024. In other
  # cases 13.33 was paid too much.
  "paid", "natural resources", 91.02, "DBH Sumber Daya Alam",
  "paid", "taxes", 59.33, "DBH Pajak",
  "paid", "palm oil", 2.82, "DBH Sawit",
  "unpaid", "natural resources", 40.29, "Kurang bayar DBH Sumber Daya Alam",
  "unpaid", "taxes", 43.30, "Kurang bayar DBH Pajak"
)
stopifnot( # the totals that stand in the accounts themselves
  abs(sum(taxes_2024$trillion[taxes_2024$part == "tax"]) - 2231.84) < 0.03,
  abs(sum(taxes_2024$trillion[taxes_2024$part == "transfer"]) - 863.54) < 0.03,
  abs(sum(taxes_2024$trillion[taxes_2024$part == "paid"]) - 153.17) < 0.03,
  abs(sum(taxes_2024$trillion[taxes_2024$part == "unpaid"]) - 83.59) < 0.03
)

# The part of central revenue that the law gives to the regions, in percent (UU 1/2022)
shares <- tribble(
  ~kind, ~name, ~regions, ~article,
  "Tax", "Land tax of plantations, forests, mines", 100, "113",
  "Tax", "Income tax of individuals", 20, "112",
  "Tax", "Excise (cukai) on tobacco", 3, "114",
  "Tax", "VAT", 0, "not listed in 111",
  "Tax", "Income tax of companies", 0, "not listed in 111",
  "Natural resources, not tax", "Mining royalties and fees", 80, "116",
  "Natural resources, not tax", "Forest fees, geothermal, fisheries", 80, "115, 118, and 119",
  "Natural resources, not tax", "Reforestation fund", 40, "115",
  "Natural resources, not tax", "Gas, after tax and levies", 30.5, "117",
  "Natural resources, not tax", "Oil, after tax and levies", 15.5, "117"
)

# --- Save ---

write_csv(shares, paste0(output, "shares.csv"))
write_csv(mutate(taxes_2024, year = 2024, .before = 1), paste0(output, "taxes.csv"))
write_csv(numbers, paste0(output, "numbers.csv"), na = "")

# The amounts of every row for the page, in billion rupiah. The page rounds them to three
# digits. They are not rounded here, or some would be rounded twice and end one too high.
# "ID-11" is Aceh with all its governments, and "ID-11-only" is its provincial government alone.
already_there <- c("staff", "goods", "capital", "left_before") # the page itself has these
rows <- each_alone |>
  mutate(id = if_else(id %in% areas$id, id, paste0(id, "-only"))) |>
  bind_rows(combined_all) |>
  select(id, year, all_of(setdiff(c(lines, unname(purposes), "unsure"), already_there))) |>
  complete(id, year = 2008:2025) |>
  arrange(id, year)
# A row that is always 0 is left out, to save room. A row that is not known in one of the years in
# which the files have it has to stay, or the page would show 0 for it.
row_years <- map(set_names(str_split(numbers$years, " "), numbers$key), as.integer)
split(select(rows, -id, -year), rows$id) |>
  map(\(place) {
    imap(as.list(place), \(x, key) {
      is_unknown <- is.na(x) & 2008:2025 %in% row_years[[key]] & !is.na(place$taxes)
      if (all(x %in% c(0, NA)) && !any(is_unknown)) NULL else x / 1000
    }) |>
      compact()
  }) |>
  jsonlite::write_json(paste0(output, "rows.json"), na = "null", digits = 6)
write_csv(combined, paste0(output, "combined.csv"), na = "")
write_csv(clean, paste0(output, "budgets.csv"), na = "")
write_csv(moved, paste0(output, "moved.csv"))
write_csv(purposes_alone, paste0(output, "purposes.csv"), na = "")
write_csv(prices, paste0(output, "prices.csv"))
write_csv(select(problems, year, id, place, what, why), paste0(output, "problems.csv"))
