# Reads the raw budget files of the Ministry of Finance and writes the small files the budget
# page uses. Run from the project folder: source("data/public/local-budgets/clean.R")
#
# The raw files are not on GitHub. Save them in data/private/local-budgets as apbd_2008.xls to
# apbd_2025.xlsx, purpose/purpose_2010.xlsx to purpose_2024.xlsx, the newer file of 2015 in
# djpk/fungsi, consumer-prices.xlsx, inflation.xlsx, and the tables of the ministry's website as
# website/2024-ID-3319.xml and so on.
#
# In order: read the files, give every row one name and every place one code, check the sums, leave out
# what does not fit, add spending by function and prices, add up Indonesia and the provinces, write the
# notes, list everything the page can show, and save.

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

# --- Numbers in the raw files that do not match other data ---

# Found in four ways. I compared every large line with the years before and after it. I checked
# whether the money left at the end of a year is what the next year starts with. I compared DAU
# with the regulation of the president that sets it for every place. And I compared the totals of
# 2012 to 2014 with the books of BPS about local finances, and some with the regional regulation
# on the accounts. These numbers are not in the sums, the map, and the rankings. Who chooses the place
# still sees them as they stand in the file, with a note (see `left_out`). Low numbers in the first year of a new
# kabupaten are normal, and stay. `what` says which part it is: "left" is only the money left
# over, "loans" only the loans received, and "central" only how the money from the central
# government is divided into DBH, DAU, DAK, and other funds.
problems <- tribble(
  ~year, ~place, ~what, ~why,
  2008, "Kab. Probolinggo", "all", "the numbers are the same as those of Kota Probolinggo",
  2009, "Kab. Aceh Tengah", "spending", "salaries are in another row",
  2009, "Kab. Mamuju Utara", "spending", "salaries are in another row",
  2009, "Kab. Nduga", "spending", "there is no spending",
  2010, "Kab. Mesuji", "all", "DAU, salaries, and goods and services are empty",
  2010, "Kab. Tapanuli Tengah", "spending", "capital spending is missing",
  2011, "Kab. Aceh Singkil", "spending", "capital spending is missing",
  2011, "Kab. Mamberamo Tengah", "spending", "some rows are empty",
  2011, "Kab. Sijunjung", "spending", "capital spending is missing",
  2011, "Kab. Situbondo", "spending", "goods and services are 0",
  2011, "Kota Bitung", "spending", "spending is more than twice its revenue",
  2011, "Kota Gunung Sitoli", "income", "DAU is Rp 0.25 billion, after Rp 101 billion in 2010",
  2011, "Kota Kupang", "all", "most amounts are far below those of the years around it",
  2011, "Kota Padang Sidempuan", "spending", "capital spending is missing",
  2012, "Kab. Sekadau", "spending", "there is no spending",
  2013, "Kab. Buru", "spending", "goods and services are missing",
  2014, "Kab. Padang Pariaman", "all", "14 of its 20 rows have the same amounts as those of Pasaman",
  2014, "Kab. Sikka", "spending", "only salaries are filled in",
  2014, "Kota Bima", "income", "other own-source revenue is Rp 721 billion, after Rp 4 billion in 2013",
  2014, "Kota Tangerang Selatan", "all", "grants received are Rp 4,043 billion, after Rp 48 billion in 2013, and capital spending is almost 8 times as high",
  2015, "Kab. Karawang", "spending", "goods and services are missing",
  2015, "Kab. Ogan Komering Ulu", "spending", "salaries fall from Rp 464 billion in 2014 to Rp 1 billion",
  2023, "Kab. Aceh Utara", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Kepulauan Sangihe", "spending", "goods and services are so high that the year ends with minus Rp 116 billion, while 2024 starts with Rp 55 billion",
  2023, "Kab. Bangka", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Bengkalis", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Parigi Moutong", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Paser", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Rote Ndao", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2023, "Kab. Tojo Una Una", "spending", "goods and services are more than 6 times as high as in 2022 and 2024",
  2025, "Kab. Minahasa Utara", "all", "personnel falls from Rp 396 billion in 2024 to Rp 182 billion, while local taxes rise from Rp 79 billion to Rp 633 billion",
  2025, "Kota Samarinda", "all", "revenue and spending are twice as high as in the city's own report (RLPPD 2025)",
  2011, "Prov. Kalimantan Tengah", "all", "the numbers are the same as those of 2010",
  2012, "Kab. Indragiri Hulu", "all", "15 of its 16 rows have the same amounts as in 2013",
  2015, "Kab. Indragiri Hulu", "all", "13 of its 17 rows have the same amounts as those of Rokan Hulu",
  2021, "Prov. Maluku", "all", "the numbers are the same as those of 2020",
  2021, "Kab. Konawe", "all", "all revenue is the same to the rupiah as in 2020, and the money for villages is missing",
  2012, "Kab. Pegunungan Bintang", "spending", "a large part of spending is missing",
  2013, "Prov. Sumatera Barat", "spending", "a large part of spending is missing",
  2013, "Kab. Pulau Morotai", "spending", "spending is far more than the money it had",
  2014, "Kab. Kepulauan Aru", "spending", "salaries fall from Rp 227 billion in 2013 to Rp 34 billion",
  2014, "Kab. Sidoarjo", "spending", "spending is more than the money it had",
  2015, "Kab. Way Kanan", "spending", "a large part of spending is missing",
  2015, "Kab. Penukal Abab Lematang Ilir", "spending", "a large part of spending is missing",
  2015, "Kab. Serdang Bedagai", "spending", "the money for villages is missing",
  2015, "Kab. Lebong", "spending", "the money for villages is missing",
  2015, "Kab. Bangka Selatan", "spending", "the money for villages is missing",
  2016, "Kab. Musi Rawas Utara", "spending", "the money for villages is missing",
  2016, "Kab. Pemalang", "spending", "the money for villages is missing",
  2016, "Kab. Trenggalek", "spending", "the money for villages is missing",
  2016, "Kab. Gorontalo", "spending", "the money for villages is missing",
  2021, "Kab. Muna Barat", "spending", "the money for villages is missing",
  2023, "Kab. Ogan Komering Ulu", "spending", "the money for villages falls from Rp 239 billion in 2022 to Rp 112 billion, and is Rp 239 billion in 2024",
  2024, "Kab. Muna", "spending", "the money for villages falls from Rp 171 billion in 2023 to Rp 72 billion, and is Rp 173 billion in 2025",
  2012, "Kota Bitung", "left", "the surplus is Rp 1,810 billion, after Rp 15 billion in 2011 and before Rp 32 billion in 2013",
  # DAU is not the amount in the regulation of the president
  2013, "Kota Sawahlunto", "income", "DAU is Rp 100 billion higher than in the regulation of the president",
  2013, "Kab. Ogan Komering Ulu Timur", "all", "DAU is that of 2014, and BPS has other totals",
  # Gorontalo: its regional regulation on the accounts has other amounts
  2013, "Prov. Gorontalo", "all", "the numbers are those of the plan, and not the realised ones",
  # One row is almost empty, and the next year does not fit by about the amount that is missing
  2010, "Kab. Pesisir Selatan", "income", "DAK falls from Rp 59 billion in 2009 to almost 0",
  2011, "Kab. Halmahera Timur", "income", "DAK falls from Rp 31 billion in 2010 to 0",
  2012, "Kab. Purworejo", "income", "special autonomy and adjustment funds fall from Rp 174 billion in 2011 to almost 0",
  2012, "Kab. Kendal", "income", "other revenue falls from Rp 116 billion in 2011 to 0",
  2012, "Kab. Karimun", "income", "other revenue falls from Rp 69 billion in 2011 to 0",
  2013, "Kab. Berau", "income", "other revenue falls from Rp 154 billion in 2012 to almost 0",
  2014, "Kota Serang", "income", "local taxes are Rp 7 billion, after Rp 45 billion in 2013",
  2014, "Kab. Labuhanbatu", "income", "financial assistance received falls from Rp 61 billion in 2013 to 0",
  2015, "Kota Palopo", "income", "revenue shares received fall from Rp 31 billion in 2014 to 0",
  2018, "Kab. Dharmasraya", "income", "revenue shares received fall from Rp 38 billion in 2017 to 0",
  2015, "Kab. Badung", "spending", "financial assistance given falls from Rp 269 billion in 2014 to 0",
  2015, "Kab. Lampung Selatan", "spending", "financial assistance given falls from Rp 26 billion in 2014 to 0",
  2017, "Prov. Papua Barat", "spending", "about half of capital spending is missing",
  # The start of the year fits neither the end of the year before nor the end of this year
  2023, "Kab. Manokwari Selatan", "loans", "without this loan the next year fits exactly",
  # "central": the money from the central government is right as a whole, but not its kinds
  2008, "Kab. Gunung Mas", "central", "all central transfers are in the row for revenue shares from other local governments",
  2008, "Kota Banda Aceh", "central", "DAU is in the row for DAK",
  2008, "Kab. Tasikmalaya", "central", "DAU is in the row for DBH",
  2008, "Kab. Banyuwangi", "central", "DAU is in the row for DBH",
  2008, "Kab. Sampang", "central", "everything is in the row for adjustment funds",
  2009, "Kab. Aceh Besar", "central", "DBH and DAK are 0",
  2009, "Prov. Jawa Timur", "central", "DBH is in the row for DAU",
  2009, "Prov. Bali", "central", "DAU is in the row for DBH",
  2009, "Kab. Kubu Raya", "central", "DAU is in the row for DBH",
  2010, "Kab. Jepara", "central", "DBH and DAK are 0",
  2010, "Kab. Sampang", "central", "DBH and DAK are 0",
  2011, "Kab. Aceh Tengah", "central", "DAU is in the row for DBH",
  2013, "Kab. Gunung Kidul", "income", "DBH is Rp 261 billion, after Rp 41 billion in 2012",
  2013, "Kab. Asmat", "central", "most of DAU is in the row for DBH",
  2014, "Kab. Pasuruan", "central", "most of DAU is in the row for DBH",
  2016, "Kab. Aceh Utara", "central", "DBH is 0",
  2016, "Prov. Jambi", "central", "DBH is 0",
  2016, "Kab. Lampung Timur", "central", "DAU and DAK are in the row for DBH",
  2016, "Kab. Sukoharjo", "central", "DBH is 0",
  2018, "Kab. Rokan Hilir", "central", "all money from the central government and from the province is in the row for DAU",
  2020, "Kab. Bandung Barat", "central", "DAU is in the row for DBH",
  2020, "Kab. Banyuwangi", "central", "DAU and DAK are in the row for DBH",
  2008, "Kab. Berau", "central", "DAU is in the row for DBH",
  2009, "Kab. Aceh Tengah", "central", "DBH and DAK are 0",
  2009, "Kota Banda Aceh", "central", "DBH and DAK are 0",
  2009, "Kota Batam", "central", "a part of DBH is in the row for adjustment funds",
  2010, "Kab. Aceh Tengah", "central", "DBH and DAK are 0",
  2012, "Prov. Aceh", "central", "a part is in the row for money from other local governments",
  2015, "Kab. Kutai Kartanegara", "central", "DAU and DAK are in the row for DBH",
  2016, "Kota Bukittinggi", "central", "DBH and DAK are 0",
  2018, "Prov. Bengkulu", "central", "a part of DAK is in the row for adjustment funds",
  2018, "Kab. Cirebon", "central", "a part of DAK is in the row for adjustment funds"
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

# The numbers exactly as they stand in the files, for the budgets that are left out below
in_files <- budgets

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

# What is left at the end of a year has to be the start of the next year. The sum of the rows is used
# here, because in 2009 one of the two sheets leaves the transfers out of its total.
end_of_year <- function() {
  add_up(budgets, income) - add_up(budgets, spending) + add_up(budgets, money_in) - add_up(budgets, money_out)
}
# In these budgets the surplus carried over does not fit the end of the year before. With the amount of
# the year before, this year closes too, within one percent of revenue. So that amount is used.
surplus_before <- tribble(
  ~year, ~place,
  2009, "Kota Prabumulih", 2009, "Kab. Dompu", 2010, "Kab. Minahasa Tenggara", 2010, "Kab. Dogiyai",
  2011, "Kota Sabang", 2011, "Kab. Bekasi", 2011, "Kab. Ngada", 2011, "Kab. Sukamara",
  2012, "Kota Binjai", 2012, "Kota Sorong", 2013, "Kab. Bolaang Mongondow Utara", 2014, "Prov. Bali",
  2014, "Kab. Bangli", 2015, "Kab. Maybrat", 2017, "Kota Makassar", 2018, "Kab. Lima Puluh Kota",
  2018, "Kab. Puncak", 2018, "Kab. Intan Jaya", 2018, "Kab. Yalimo", 2021, "Kab. Tapanuli Tengah",
  2021, "Kota Tual", 2024, "Kab. Halmahera Selatan"
) |>
  mutate(id = code_of(place), in_file = NA_real_, used = NA_real_)
for (k in seq_len(nrow(surplus_before))) {
  this   <- surplus_before[k, ]
  row    <- which(budgets$year == this$year & budgets$id == this$id)
  before <- which(budgets$year == this$year - 1 & budgets$id == this$id)
  after  <- which(budgets$year == this$year + 1 & budgets$id == this$id)
  surplus_before$in_file[k] <- budgets$left_before[row]
  surplus_before$used[k]    <- end_of_year()[before]
  budgets$total_in[row]     <- budgets$total_in[row] - budgets$left_before[row] + end_of_year()[before]
  budgets$left_before[row]  <- end_of_year()[before]
  stopifnot(abs(end_of_year()[row] - budgets$left_before[after]) <= 0.01 * budgets$total_income[row])
}

# The rows of Aceh Singkil in 2009 add up to Rp 63.3 billion less than all its spending, and its row
# for capital spending is empty. So the difference is counted there.
singkil <- which(budgets$year == 2009 & budgets$id == code_of("Kab. Aceh Singkil"))
stopifnot(near(budgets$capital[singkil], 0))
budgets$capital[singkil] <- budgets$total_spending[singkil] - add_up(budgets, spending)[singkil]

clean <- budgets |>
  mutate(end = end_of_year()) |>
  mutate(
    end = if_else(without("income", "spending"), NA, end),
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
      left_before, year, end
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
read_purposes <- function(year, file = paste0("purpose/purpose_", year, ".xlsx")) {
  table  <- read_sheet(paste0(raw, file), if (year == 2021) "pv_proposionalitas" else 1)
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

# For 2015 the ministry has a newer file (3 January 2023), without estimates but with only 390
# governments. Where its purposes add up to the spending of a place, within one percent, I use it. For
# the others I use the file of July 2021, in which some amounts are estimates of the ministry. Batang
# keeps the older file too: in the newer one only 5 percent is for general public services, and in 2014
# and 2016 it is 30 and 35 percent.
newer_2015 <- read_purposes(2015, "djpk/fungsi/apbd_realisasi_fungsi_2015_update-2023-01-03.xlsx")
is_better  <- newer_2015 |>
  summarise(sum = sum(value), .by = c(year, id)) |>
  inner_join(transmute(budgets, year, id, spending = add_up(budgets, spending)), by = c("year", "id")) |>
  filter(spending > 0, abs(sum / spending - 1) < 0.01, id != code_of("Kab. Batang"))
stopifnot(!anyNA(newer_2015$id), nrow(is_better) == 169)
by_purpose <- by_purpose |>
  anti_join(is_better, by = c("year", "id")) |>
  bind_rows(semi_join(newer_2015, is_better, by = c("year", "id")))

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
# These stand in another row too. For Lampung and Sulawesi Barat, the book of BPS has the same amounts
# in the right rows. The order matters: a row first gives its own amount away.
by_hand <- tribble(
  ~year, ~place, ~from, ~to,
  2012, "Prov. Sulawesi Barat", "interest", "grants",
  2012, "Prov. Sulawesi Barat", "subsidies", "social",
  2013, "Prov. Lampung", "grants", "aid_passed_on",
  2013, "Prov. Lampung", "interest", "grants",
  2013, "Prov. Lampung", "subsidies", "social",
  2014, "Prov. Bengkulu", "interest", "grants",
  2014, "Prov. Bengkulu", "subsidies", "aid_passed_on",
  2016, "Kab. Manggarai Barat", "grants", "goods",
  2017, "Kab. Mamuju", "grants", "aid_passed_on"
) |>
  mutate(id = code_of(place))
moved <- bind_rows(
  select(by_hand, year, id, from, to),
  wrong_row("emergency_aid", setdiff(income, c("taxes", "fees", "companies", "centre", "from_regions"))),
  wrong_row("social", setdiff(spending, "staff")),
  wrong_row("subsidies", setdiff(spending, "staff")),
  # Aceh Utara: the code above cannot see this one, because its spending of 2012 is left out. The aid
  # is Rp 48 billion in 2012 and 56 in 2014, and 0 in 2013, when social assistance jumps to 53.
  tibble(year = 2013, id = "ID-1108", from = "social", to = "aid_passed_on"),
  # Money from the central government that stands under money from other local governments. For Gunung
  # Mas the file does not say which kinds it is.
  tibble(year = 2008, id = "ID-6210", from = "region_share", to = "centre"),
  tibble(year = 2012, id = c("ID-11", "ID-13", "ID-19"), from = "region_share", to = "autonomy"),
  tibble(year = 2024, id = "ID-9404", from = "fees", to = "companies") # Mimika: income from mining
) |>
  mutate(amount = coalesce(amount, map_dbl(seq_along(id), \(k) clean[[from[k]]][clean$year == year[k] & clean$id == id[k]]))) |>
  anti_join(too_weak, by = c("year", "id")) |>
  # What I moved by hand counts, and not what the code above found for the same budget
  filter(!paste(year, id) %in% paste(by_hand$year, by_hand$id) | row_number() <= nrow(by_hand)) |>
  filter(!is.na(amount)) |>
  slice_min(coalesce(misfit, 0), by = c(year, id, to), with_ties = FALSE) |>
  select(-misfit)
for (k in seq_len(nrow(moved))) {
  place <- which(clean$year == moved$year[k] & clean$id == moved$id[k])
  clean[[moved$to[k]]][place] <- coalesce(clean[[moved$to[k]]][place], 0) + clean[[moved$from[k]]][place]
  clean[[moved$from[k]]][place] <- NA
}

# --- What a reader should know about one budget ---

# Each note stands beside the numbers of that place and year. `kind`: "bps" is another amount in the
# books of BPS, "gap" is a year that does not fit the next one, and "used" is what this page did.
in_words <- function(million) {
  size <- abs(million) / 1000
  paste0(if_else(million < 0, "\u2212", ""), "Rp ", if_else(
    size >= 999.5, paste(signif(size / 1000, 3), "trillion"),
    if_else(
      size >= 0.9995, paste(if_else(size >= 100, format(round(size), trim = TRUE), as.character(signif(size, 3))), "billion"),
      paste(signif(1000 * size, 3), "million")
    )
  ))
}
# The books of BPS have another amount here, in million rupiah. The page always shows the amount of the
# ministry's file, with this note. `fits` says whether the BPS amount fits the start of the next year.
bps_differs <- tribble(
  ~year, ~place, ~side, ~bps, ~fits,
  2012, "Kab. Donggala", "income", 667248, "only",
  2012, "Kab. Bungo", "income", 789652, "only",
  2012, "Kab. Mamuju Utara", "income", 427533, "only",
  2012, "Kab. Aceh Utara", "spending", 1212683, "only",
  2013, "Kab. Lahat", "income", 1229820, "only",
  2013, "Kab. Aceh Tamiang", "income", 669866, "only",
  2013, "Kab. Kediri", "income", 1773680, "only",
  2013, "Kab. Toraja Utara", "income", 621560, "only",
  2013, "Kab. Seruyan", "income", 802159, "only",
  2013, "Kab. Teluk Bintuni", "income", 1416174, "better",
  2013, "Kab. Indragiri Hulu", "income", 1384450, "better",
  2013, "Kota Banda Aceh", "spending", 905809, "only",
  2013, "Kab. Siak", "spending", 2285374, "only",
  2013, "Kab. Maluku Tenggara Barat", "spending", 517791, "only",
  2014, "Kab. Malaka", "income", 373082, "only",
  2014, "Prov. Papua Barat", "spending", 5428849, "only",
  2012, "Kab. Kepulauan Mentawai", "spending", 515945, "only",
  2012, "Kab. Tulang Bawang", "spending", 644581, "only",
  2012, "Prov. Kepulauan Bangka Belitung", "income", 1384937, "only",
  2013, "Kab. Minahasa Utara", "income", 589388, "only",
  2013, "Kab. Empat Lawang", "income", 664268, "only",
  2013, "Kota Batu", "income", 587806, "only",
  2013, "Kab. Hulu Sungai Selatan", "income", 849731, "only",
  2013, "Prov. Jambi", "spending", 3010741, "only",
  2013, "Prov. Bengkulu", "spending", 1727006, "only"
) |>
  mutate(id = code_of(place))
closing <- clean |>
  mutate(
    all_income = if_else(is.na(taxes), NA, add_up(clean, income)),
    all_spending = if_else(is.na(staff), NA, add_up(clean, spending)),
    end = if_else(is.na(left_before), NA, all_income - all_spending + add_up(clean, money_in) - add_up(clean, money_out))
  ) |>
  select(year, id, all_income, all_spending, left_before, end)
stopifnot(!anyNA(bps_differs$id), nrow(anti_join(bps_differs, filter(closing, !is.na(all_income)), by = c("year", "id"))) == 0)
pairs <- closing |>
  inner_join(transmute(closing, year = year - 1, id, start = left_before), by = c("year", "id")) |>
  filter(abs(end - start) > 0.05 * all_income) |>
  anti_join(bps_differs, by = c("year", "id")) |> # the note about BPS already explains these
  mutate(text = paste0(
    "It ended ", year, " with ", in_words(end), " (SiLPA), but its file of ", year + 1, " starts with ",
    in_words(start), ". The files do not show which of the two is right."
  ))
notes <- bind_rows(
  bps_differs |>
    left_join(closing, by = c("year", "id")) |>
    transmute(year, id, kind = "bps", side, text = paste0(
      "The ministry's file has ", in_words(if_else(side == "income", all_income, all_spending)), " of ",
      if_else(side == "income", "revenue", "spending"), ", and the book of BPS has ", in_words(bps), ". ",
      if_else(fits == "only", "Only the BPS amount fits", "The BPS amount fits better with"),
      " what it had left at the start of ", year + 1, "."
    )),
  transmute(pairs, year, id, kind = "gap", side = "left", text),
  transmute(pairs, year = year + 1, id, kind = "gap", side = "left", text),
  surplus_before |>
    transmute(year, id, kind = "used", side = "left", text = paste0(
      "The ministry's file has a surplus carried over (SiLPA) of ", in_words(in_file / 1e6), ". But it ended ",
      year - 1, " with ", in_words(used / 1e6), ", and with that amount ", year, " also fits the next year. So ",
      "this page uses that amount."
    )),
  tribble(
    ~year, ~place, ~kind, ~side, ~text,
    2012, "Kab. Kayong Utara", "same", "income", "Local taxes are Rp 47.8 billion in 2012, after Rp 1.41 billion in 2011 and before Rp 2.57 billion in 2013. The book of BPS has the same amount. The files do not show why it is so high.",
    2025, "Kab. Mimika", "row_changed", "income", "Other revenue is Rp 1.78 trillion, after Rp 12.8 billion in 2024. Profits from companies fall from Rp 1.57 trillion to Rp 8.21 billion. This is very likely the same mining money in another row, so own-source revenue (PAD) of 2025 is hard to compare with 2024.",
    2009, "Kab. Aceh Singkil", "used", "spending", "In the ministry's file its capital spending is empty, and the other rows add up to Rp 63.3 billion less than all its spending. This page counts that difference as capital spending.",
    2018, "Kab. Rokan Hilir", "used", "income", "In the ministry's file, all money from the central government and from the province is in the row for DAU. So the central transfers here also include the money from the province. That was Rp 307 billion in 2017, and Rp 104 billion in 2019."
  ) |>
    mutate(id = code_of(place)) |>
    select(-place)
) |>
  arrange(year, id)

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
  # A provincial government gets nothing from itself
  # stands in these rows.
  filter(id %in% areas$id)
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
  "own", "sum", NA, "income", "Own-source revenue (PAD)", "Pendapatan Asli Daerah (PAD)",
  "central", "sum", NA, "income", "Central transfers", "Transfer Pemerintah Pusat",
  "regions", "sum", NA, "income", "From other local governments", "Transfer Antar Daerah",
  "others", "sum", NA, "income", "Grants and other revenue", "Lain-lain Pendapatan Daerah yang Sah",
  "spending", "sum", NA, NA, "All spending", "Belanja Daerah",
  "passed", "sum", NA, "spending", "Transfers to villages, others", "Belanja Transfer",
  "help", "sum", NA, "spending", "Grants, social aid, subsidies", "Belanja Hibah, Bantuan Sosial, dan Subsidi",
  "rest", "sum", NA, "spending", "Interest, unforeseen, other", "Belanja Bunga, Tidak Terduga, dan Lainnya",
  # Every row of the budget
  "taxes", "income", "Own-source revenue (PAD)", "income", "Local taxes", "Pajak Daerah",
  "fees", "income", "Own-source revenue (PAD)", "income", "Fees and charges", "Retribusi Daerah",
  "companies", "income", "Own-source revenue (PAD)", "income", "Dividends from companies", "Hasil Pengelolaan Kekayaan Daerah yang Dipisahkan",
  "other_own", "income", "Own-source revenue (PAD)", "income", "Other own-source revenue", "Lain-lain PAD yang Sah",
  "centre", "income", "Central transfers", "income", "Central transfers, total", "Pendapatan Transfer Pemerintah Pusat",
  "shared_revenue", "income", "Central transfers", "income", "Revenue Sharing Fund (DBH)", "Dana Bagi Hasil (DBH)",
  "shared_taxes", "income", "Central transfers", "income", "DBH from taxes", "Dana Bagi Hasil Pajak",
  "shared_resources", "income", "Central transfers", "income", "DBH from natural resources", "Dana Bagi Hasil Sumber Daya Alam",
  "general_grant", "income", "Central transfers", "income", "General Allocation Fund (DAU)", "Dana Alokasi Umum (DAU)",
  "special_grant", "income", "Central transfers", "income", "Special Allocation Fund (DAK)", "Dana Alokasi Khusus (DAK)",
  "autonomy", "income", "Central transfers", "income", "Special autonomy, adjustment", "Dana Penyesuaian dan Otonomi Khusus",
  "from_regions", "income", "From other local governments", "income", "Local transfers, total", "Pendapatan Transfer Antar Daerah",
  "region_share", "income", "From other local governments", "income", "Revenue shares received", "Bagi Hasil dari Provinsi atau Pemda Lain",
  "region_aid", "income", "From other local governments", "income", "Financial assistance received", "Bantuan Keuangan dari Provinsi atau Pemda Lain",
  "grants_received", "income", "Grants and other revenue", "income", "Grants received", "Pendapatan Hibah",
  "emergency_aid", "income", "Grants and other revenue", "income", "Emergency fund", "Dana Darurat",
  "other_income", "income", "Grants and other revenue", "income", "Other revenue", "Lain-lain Pendapatan Sesuai Ketentuan",
  "staff", "spending", "Operating spending", "spending", "Personnel", "Belanja Pegawai",
  "staff_indirect", "spending", "Operating spending", "spending", "Indirect personnel", "Belanja Pegawai Tidak Langsung",
  "staff_direct", "spending", "Operating spending", "spending", "Direct personnel", "Belanja Pegawai Langsung",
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
  "aid_passed_on", "spending", "Unforeseen and transfers", "spending", "Financial assistance given", "Belanja Bantuan Keuangan",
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

# What each number means (`about`), and what is good to know about it (`note`). The meanings follow
# PP 12/2019 (articles 27 to 82), Permendagri 13/2006 for the rows that ended in 2020, and UU 1/2022.
captions <- read_csv(paste0(output, "captions.csv"), show_col_types = FALSE)
stopifnot(all(numbers$key %in% captions$key))
numbers <- left_join(numbers, captions, by = "key")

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
      # In 2008 and 2009 most places used a format (SAP) without a row for financial assistance. Most of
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
  "transfer", "General Allocation Fund (DAU)", 429.21, "Dana Alokasi Umum",
  "transfer", "Special Allocation Fund (DAK)", 50.89 + 130.44 + 2.21, "Dana Alokasi Khusus, with grants to regions",
  "transfer", "Revenue Sharing Fund (DBH)", 153.17, "Dana Bagi Hasil",
  "transfer", "Village Fund (Dana Desa)", 70.93, "Dana Desa",
  "transfer", "Special autonomy, other", 18.27 + 1.42 + 7.00, "Dana Otonomi Khusus, Yogyakarta, and incentives",
  # DBH paid in 2024 (B.2.2.2), and not yet paid: PMK 120/2025, the balance up to 2024. In other
  # cases 13.33 was paid too much.
  "paid", "natural resources", 91.02, "DBH Sumber Daya Alam",
  "paid", "taxes", 59.33, "DBH Pajak",
  "paid", "palm oil", 2.82, "DBH Sawit"
)
# DBH that the central government paid to the regions in a year, in trillion rupiah, from its audited
# accounts: LKPP 2022 (for 2021 and 2022) and LKPP 2024 (for 2023 and 2024). `taxes` is income tax, land
# and building tax, and tobacco excise. `resources` is oil, gas, mining, geothermal, forests, and fish.
paid <- tribble(
  ~year, ~taxes, ~resources, ~palm_oil, ~source,
  2021, 75.591, 41.566, 0, "LKPP 2022",
  2022, 67.590, 100.824, 0, "LKPP 2022",
  2023, 69.722, 132.740, 3.205, "LKPP 2024",
  2024, 59.329, 91.021, 2.825, "LKPP 2024"
)
stopifnot(abs(with(paid, taxes + resources + palm_oil) - c(117.157, 168.414, 205.667, 153.175)) < 0.002)
# DBH that the central government still had to pay the regions, in trillion rupiah. Every rule sets the
# whole amount up to the end of a year, with what was left from the years before. So these amounts do
# not add up. In other cases too much was paid (`too_much`), and that is not subtracted.
unpaid <- tribble(
  ~up_to, ~taxes, ~resources, ~palm_oil, ~too_much, ~rule,
  2022, 8.884, 38.026, 0, 12.331, "PMK 90/2023",
  2023, 19.675, 36.541, 0, 13.627, "PMK 89/2024",
  2024, 43.301, 40.286, 0, 13.328, "PMK 120/2025",
  2025, 47.497, 65.548, 0.933, 15.519, "PMK 101/2026"
)
stopifnot(abs(with(unpaid, taxes + resources + palm_oil) - c(46.910, 56.216, 83.587, 113.978)) < 0.002)
stopifnot( # the totals that stand in the accounts themselves
  abs(sum(taxes_2024$trillion[taxes_2024$part == "tax"]) - 2231.84) < 0.03,
  abs(sum(taxes_2024$trillion[taxes_2024$part == "transfer"]) - 863.54) < 0.03,
  abs(sum(taxes_2024$trillion[taxes_2024$part == "paid"]) - 153.17) < 0.03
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

# --- Numbers that are left out of the sums ---

# Every number that is in the files but not in the sums, the map, and the rankings, in million rupiah. The
# page shows it to who chooses this place, exactly as it is in the file, with a note that says why.
row_years <- map(set_names(str_split(numbers$years, " "), numbers$key), as.integer)
all_details <- unlist(details, use.names = FALSE)
in_files_long <- in_files |>
  select(year, id, any_of(c(income, spending, money_in, money_out, all_details))) |>
  # Parts are only there when the file divides the row
  mutate(across(any_of(all_details), \(x) if_else(near(x, 0), NA, x))) |>
  pivot_longer(-c(year, id), names_to = "key", values_to = "value", values_drop_na = TRUE) |>
  # The page shows these two from 2010, but all spending of 2008 and 2009 needs them too
  filter(map2_lgl(key, year, \(key, year) year %in% row_years[[key]]) |
           key %in% c("social", "aid_passed_on") & year < 2010)
counted <- clean |>
  select(year, id, any_of(unique(in_files_long$key))) |>
  pivot_longer(-c(year, id), names_to = "key", values_to = "counted", values_drop_na = TRUE)
is_central <- filter(problems, what == "central")
left_out <- in_files_long |>
  anti_join(counted, by = c("year", "id", "key")) |>
  anti_join(moved, by = c("year", "id", "key" = "from")) |>
  # Central money that is only counted as one amount: its own row, without the kinds
  bind_rows(semi_join(filter(in_files_long, key == "centre"), is_central, by = c("year", "id"))) |>
  bind_rows(
    by_purpose |>
      anti_join(purposes_clean, by = c("year", "id")) |>
      transmute(year, id, key = purpose, value)
  ) |>
  filter(!is.na(value)) |>
  mutate(value = value / 1e6) |>
  distinct(year, id, key, .keep_all = TRUE) |>
  arrange(id, year)

# The reason of every problem also gets the amounts of the years around it, unless it has amounts already
in_files$all_income   <- add_up(in_files, income)
in_files$all_spending <- add_up(in_files, spending)
row_of <- tribble( # the first pattern that fits says which row it is, and its name when the reason has none
  ~pattern, ~key, ~name,
  "Rp |same as|same amounts|those of the plan", NA, NA, "^DAU is that of", "general_grant", "DAU: ",
  "row for revenue shares from other|row for money from other", "region_share", "revenue shares received: ",
  "row for DBH|DBH and DAK are 0|DBH is 0|part of DBH", "shared_revenue", "DBH: ",
  "row for DAK|part of DAK", "special_grant", "DAK: ", "row for DAU", "general_grant", "DAU: ",
  "row for adjustment funds", "autonomy", "adjustment funds: ",
  "only salaries|goods and services are empty", "goods", "goods and services: ",
  "salaries", "staff", "personnel: ", "goods and services", "goods", "", "capital spending", "capital", "",
  "money for villages", "aid_passed_on", "", "this loan", "loans", "loans received: ",
  "most amounts", "all_income", "all revenue: ", "spending|rows are empty", "all_spending", "all spending: "
)
amount_in <- function(year, id, key) {
  found <- in_files[[key]][in_files$year == year & in_files$id == id]
  if (length(found) == 0) NULL else paste(if (near(found, 0)) "Rp 0" else in_words(found / 1e6), "in", year)
}
years_around <- function(year, id, why) {
  row <- row_of[detect_index(row_of$pattern, \(pattern) str_detect(why, pattern)), ]
  if (nrow(row) == 0 || is.na(row$key)) return("")
  amounts <- unlist(map((year - 1):(year + 1), \(y) amount_in(y, id, row$key)))
  paste0(" (", row$name, str_flatten_comma(amounts, last = if (length(amounts) > 2) ", and " else " and "), ")")
}
problems <- problems |>
  mutate(why = paste0(why, pmap_chr(list(year, id, why), years_around)) |> str_replace(fixed(") ("), "; "))

# What is left out because of it. In three budgets only the rows do not fit.
only_rows <- c("2009 ID-1104", "2009 ID-7601", "2011 ID-3512")
not_counted <- \(what) paste0(" So ", what, " in the sums, the map, and the rankings.")
what_is_out <- c(
  all = "this whole budget is not counted", income = "all revenue of this year is not counted",
  spending = "all spending of this year is not counted", left = "this surplus is not counted",
  loans = "this loan is not counted"
)
row_name <- function(key) str_to_lower(numbers$name[match(key, numbers$key)]) |>
  str_replace_all(c(
    "special autonomy, adjustment" = "special autonomy and adjustment funds", "emergency fund" = "emergency funds",
    "dividends from companies" = "profits from companies", "revenue sharing fund" = "Revenue Sharing Fund",
    "\\(silpa\\)" = "(SiLPA)", "\\(dau\\)" = "(DAU)", "\\(dak\\)" = "(DAK)", "\\(dbh\\)" = "(DBH)", ", total$" = ""
  ))
side_of_row <- \(key) case_when(key %in% income ~ "income", key %in% spending ~ "spending", .default = "left")

# One row falls to almost nothing for one year, and another row jumps by about the same amount. The page
# keeps both as they are in the file, and the note says that it may be the same money.
by_row <- clean |>
  select(year, id, any_of(c(income, spending)), -any_of("centre")) |>
  pivot_longer(-c(year, id), names_to = "key", values_to = "now", values_drop_na = TRUE) |>
  arrange(id, key, year) |>
  mutate(
    before = if_else(lag(year) == year - 1, lag(now), NA), after = if_else(lead(year) == year + 1, lead(now), NA),
    .by = c(id, key)
  ) |>
  filter(!is.na(before), !is.na(after)) |>
  mutate(side = side_of_row(key), change = now - (before + after) / 2) |>
  left_join(transmute(closing, year, id, all_income), by = c("year", "id"))
maybe_moved <- by_row |>
  filter(now < 0.05 * pmin(before, after), -change > pmax(20000, 0.03 * all_income)) |>
  inner_join(
    filter(by_row, change > 0, now > 2 * pmax(before, after)) |>
      select(year, id, side, to = key, to_now = now, to_before = before, to_after = after, to_change = change),
    by = c("year", "id", "side"), relationship = "many-to-many"
  ) |>
  filter(abs(change + to_change) < 0.3 * -change) |>
  slice_min(abs(change + to_change), by = c(year, id, key), with_ties = FALSE) |>
  slice_min(abs(change + to_change), by = c(year, id, to), with_ties = FALSE)
amount_or_0 <- \(x) if_else(x == 0, "Rp 0", in_words(x))
ends <- transmute(budgets, year = year + 1, id, ended = end_of_year() / 1e6)
notes <- bind_rows(
  notes,
  problems |>
    mutate(text = paste0(
      "In the ministry's file, ", why, ".",
      if_else(what == "spending" & paste(year, id) %in% only_rows, " All spending together does fit the next year, but not its rows.", ""),
      if_else(
        what == "central", " So only all central transfers together are counted in the sums and the map.",
        not_counted(what_is_out[what])
      )
    )) |>
    mutate(side = map(what, \(what) switch(what, all = c("income", "spending", "left"), loans = "left", what))) |>
    unnest(side) |>
    transmute(year, id, kind = "left_out", side, text),
  left_out |>
    filter(key == "left_before") |>
    anti_join(filter(problems, what %in% c("all", "left")), by = c("year", "id")) |>
    left_join(ends, by = c("year", "id")) |>
    transmute(year, id, kind = "left_out", side = "left", text = paste0(
      "The ministry's file has nothing or 0 as the surplus carried over (SiLPA)", if_else(
        is.na(ended), ". There is no year before to check it with.",
        paste0(", but ", year - 1, " ended with ", in_words(ended), ".")
      ), not_counted("this surplus is not counted")
    )),
  moved |>
    filter(!is.na(from), !is.na(to)) |>
    transmute(year, id, kind = "moved", side = side_of_row(to), text = paste0(
      "In the ministry's file, ", in_words(amount), " is in the row for ", row_name(from), ". This page counts it as ",
      row_name(to), ", because that fits the years around it."
    )),
  surplus_elsewhere |>
    left_join(select(clean, year, id, left_before), by = c("year", "id")) |>
    transmute(year, id, kind = "moved", side = "left", text = paste0(
      "In the ministry's file, the surplus carried over (SiLPA) of ", in_words(left_before), " is in the row for ",
      row_name(from), "."
    )),
  maybe_moved |>
    transmute(year, id, kind = "maybe_moved", side, text = paste0(
      "In ", year, " the row for ", row_name(key), " has ", amount_or_0(now), ", after ", in_words(before), " in ",
      year - 1, " and before ", in_words(after), " in ", year + 1, ". The row for ", row_name(to), " has ",
      in_words(to_now), ", after ", amount_or_0(to_before), " and before ", amount_or_0(to_after),
      ". So this may be the same money in another row."
    )),
  by_purpose |>
    anti_join(purposes_clean, by = c("year", "id")) |>
    anti_join(filter(problems, what %in% c("all", "spending")), by = c("year", "id")) |>
    summarise(all = sum(value) / 1e6, .by = c(year, id)) |>
    left_join(transmute(budgets, year, id, spent = add_up(budgets, spending) / 1e6), by = c("year", "id")) |>
    transmute(year, id, kind = "left_out", side = "purpose", text = paste0(if_else(
      abs(all / spent - 1) < 0.01,
      "In the ministry's file, the share of education, health, or general public services is less than a third of what is usual here.",
      paste0("In the ministry's files, all functions add up to ", in_words(all), ", and all spending is ", in_words(spent), ".")
    ), not_counted("its spending by function is not counted")))
) |>
  arrange(year, id)
stopifnot(!anyNA(notes$text))

# --- Save ---

write_csv(shares, paste0(output, "shares.csv"))
write_csv(paid, paste0(output, "paid.csv"))
write_csv(unpaid, paste0(output, "unpaid.csv"))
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
# `inFile` has the numbers that are left out of the sums, by place and year
in_file_json <- left_out |>
  mutate(id = if_else(id %in% areas$id | id == "ID-31", id, paste0(id, "-only")), value = value / 1000) |>
  split(~id) |>
  map(\(place) map(split(place, place$year), \(year) as.list(set_names(year$value, year$key))))
split(select(rows, -id, -year), rows$id) |>
  map(\(place) {
    imap(as.list(place), \(x, key) {
      is_unknown <- is.na(x) & 2008:2025 %in% row_years[[key]] & !is.na(place$taxes)
      # The page takes financing as unknown when revenue is, but in some budgets only revenue was wrong
      is_known_0 <- key %in% c(money_in, money_out, unlist(details[c("other_in", "other_out")])) &
        x %in% 0 & is.na(place$taxes)
      if (all(x %in% c(0, NA)) && !any(is_unknown | is_known_0)) NULL else x / 1000
    }) |>
      compact()
  }) |>
  c(list(inFile = map_depth(in_file_json, 3, jsonlite::unbox))) |>
  jsonlite::write_json(paste0(output, "rows.json"), na = "null", digits = 6)
write_csv(combined, paste0(output, "combined.csv"), na = "")
write_csv(clean, paste0(output, "budgets.csv"), na = "")
write_csv(moved, paste0(output, "moved.csv"))
write_csv(purposes_alone, paste0(output, "purposes.csv"), na = "")
write_csv(prices, paste0(output, "prices.csv"))
write_csv(notes, paste0(output, "notes.csv"))
write_csv(mutate(left_out, value = round(value)), paste0(output, "left-out.csv"))
write_csv(select(problems, year, id, place, what, why), paste0(output, "problems.csv"))
