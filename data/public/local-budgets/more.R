# Adds more detail to the budget page: kinds of local taxes and fees, what education and health
# money was paid for, cash and debts at the end of the year, and spending in the first half year.
# Run clean.R first, and then from the project folder: source("data/public/local-budgets/more.R")
#
# The raw files come from the same page of the ministry (https://djpk.kemenkeu.go.id/?p=5412) and are
# not on GitHub. Save them in data/private/local-budgets/djpk, in the folders pajak, retribusi,
# fungsi, neraca, and semester_1.

library(tidyverse)
library(readxl)

raw    <- "data/private/local-budgets/djpk/"
output <- "data/public/local-budgets/"

read_clean <- function(name, folder = "local-budgets") {
  read_csv(paste0("data/public/", folder, "/", name, ".csv"), show_col_types = FALSE)
}
budgets  <- read_clean("budgets")  # every government alone, in million rupiah
combined <- read_clean("combined") # Indonesia, islands, and whole provinces
purposes <- read_clean("purposes")
areas <- read_clean("districts", "forest-loss") |> distinct(id, province = province_id, name = district)
provinces <- read_clean("provinces", "forest-loss") |> distinct(id, name = province, island)

# The codes and the other spellings of the places stand in clean.R. Read only that part of it.
script <- read_lines(paste0(output, "clean.R"))
from   <- str_which(script, "^# Compares names without spaces")
to     <- str_which(script, "^budgets <- mutate\\(budgets, id = code_of")
stopifnot(length(from) == 1, length(to) == 1)
eval(parse(text = script[from:(to - 1)]))

add_up <- function(data, keys) rowSums(select(data, all_of(keys)), na.rm = TRUE)
total  <- budgets |>
  transmute(
    year, id, taxes, fees, staff, goods, capital,
    end = if_else(is.na(taxes) | is.na(staff) | is.na(left_before), NA, add_up(budgets, c(
      "taxes", "fees", "companies", "other_own", "centre", "shared_revenue", "general_grant",
      "special_grant", "autonomy", "from_regions", "region_share", "region_aid", "grants_received",
      "emergency_aid", "other_income", "left_before", "reserve_used", "companies_sold", "loans",
      "lending_returned", "other_in"
    )) - add_up(budgets, c(
      "staff", "goods", "interest", "subsidies", "grants", "social", "capital", "unexpected",
      "share_passed_on", "aid_passed_on", "other_spending", "reserve_filled", "invested",
      "debt_repaid", "lending", "other_out"
    ))),
    income = add_up(budgets, c(
      "taxes", "fees", "companies", "other_own", "centre", "shared_revenue", "general_grant",
      "special_grant", "autonomy", "from_regions", "region_share", "region_aid",
      "grants_received", "emergency_aid", "other_income"
    )),
    spending = add_up(budgets, c(
      "staff", "goods", "interest", "subsidies", "grants", "social", "capital", "unexpected",
      "share_passed_on", "aid_passed_on", "other_spending"
    )),
    income = if_else(is.na(taxes), NA, income), spending = if_else(is.na(staff), NA, spending)
  )

# --- Read any of the files ---

# The newest version of a year
file_of <- function(folder, year) {
  files <- list.files(paste0(raw, folder), paste0("_", year, "_update"), full.names = TRUE)
  files[order(replace_na(str_extract(files, "\\d{4}-\\d{2}-\\d{2}"), "0"), decreasing = TRUE)][1]
}
read_sheet <- function(file, sheet = 1) {
  read_excel(file, sheet, col_names = FALSE, col_types = "text", .name_repair = "minimal") |>
    as.matrix() |>
    unname()
}
is_place <- function(x) str_detect(str_to_lower(x), "^(prov|kab|kota)") %in% TRUE

# One row per place and label, whatever the file looks like: with the places in rows, in columns, or
# only in the first row of each place. `mark` is what the file writes beside a place, such as "*".
read_long <- function(file, sheet = 1, fill_headings = FALSE) {
  table <- read_sheet(file, sheet)
  if (max(rowSums(apply(table, 2, is_place))) > 20) table <- t(table) # now the places are in rows
  names_in <- which.max(colSums(apply(table, 2, is_place)))
  rows     <- which(is_place(table[, names_in]))
  # In a few files, a place such as Buton Selatan stands there without "Kab." before its name
  below    <- seq(rows[1], nrow(table))
  rows     <- sort(union(rows, below[!is.na(code_of(table[below, names_in]))]))
  # A list has the label in one column and the amount in the next one
  is_list  <- ncol(table) <= 5
  if (is_list) {
    list <- tibble(place = table[, names_in], label = table[, names_in + 1], value = table[, names_in + 2])
    return(list[rows[1]:nrow(list), ] |> fill(place) |> filter(!is.na(label)) |>
             mutate(value = as.numeric(value), mark = NA))
  }
  header <- table[seq_len(rows[1] - 1), , drop = FALSE]
  # In the files by function, a heading above four columns only stands above the first
  if (fill_headings) header <- t(apply(header, 1, \(x) fill(tibble(x), x)$x))
  labels <- apply(header, 2, \(x) str_squish(paste(na.omit(x), collapse = " | ")))
  beside <- setdiff(seq_len(ncol(table)), names_in)
  mark   <- table[rows, min(names_in + 1, ncol(table))]
  map(beside, \(i) {
    tibble(place = table[rows, names_in], label = labels[i],
           value = suppressWarnings(as.numeric(table[rows, i])), mark = mark)
  }) |>
    list_rbind() |>
    filter(!is.na(value))
}

# Gives every label the first name that fits, in million rupiah. Labels without a name are left out.
name_them <- function(data, names) {
  data |>
    mutate(
      id = code_of(place), text = str_to_lower(label),
      key = names$key[map_int(text, \(x) detect_index(names$pattern, \(p) str_detect(x, p))) |> na_if(0)]
    ) |>
    filter(!is.na(id), !is.na(key)) |>
    summarise(value = sum(value) / 1e6, .by = c(id, key))
}

# --- Kinds of local taxes, 2017 to 2025 ---

tax_kinds <- tribble(
  ~pattern, ~key,
  "kendaraan bermotor.*(bahan bakar)|bahan bakar kendaraan", "tax_fuel",
  "balik nama|bbnkb", "tax_owner", # also the part for kabupaten and kota (opsen), since 2025
  "kendaraan bermotor|opsen pkb|mobil penumpang|kendaraan di air", "tax_vehicle",
  "rokok", "tax_cigarettes",
  "perolehan hak|bphtb|perolehan atas", "tax_transfer",
  "bumi dan\\s+bangunan", "tax_property",
  "penerangan jalan|tenaga listrik", "tax_power",
  "restoran|makanan", "tax_food",
  "hotel", "tax_hotel",
  "hiburan", "tax_fun",
  "reklame", "tax_ads",
  "parkir", "tax_parking",
  "mineral|galian|batuan", "tax_minerals",
  "air", "tax_water",
  "walet|alat berat|lingkungan", "tax_other",
  "pajak|lainnya|tunggakan", "not_said" # the file does not say which tax it was
)
# Since 2021 the detail of a tax is in another column than its name
read_taxes <- function(year) {
  file  <- file_of("pajak", year)
  sheet <- detect(excel_sheets(file), \(x) str_detect(str_to_lower(x), "datarow"))
  data  <- if (is.null(sheet)) read_long(file) else tidy_sheet(file, sheet)
  name_them(data, tax_kinds) |> mutate(year, .before = 1)
}
# A sheet with one amount per row
tidy_sheet <- function(file, sheet) {
  table <- read_excel(file, sheet)
  names(table) <- str_to_lower(names(table))
  amount <- names(table)[str_detect(names(table), "^nilai")]
  table |>
    transmute(
      place = namapemda, value = as.numeric(.data[[amount]]),
      # Since 2025 one tax (PBJT) holds restaurants, electricity, hotels, parking, and entertainment
      label = if_else(str_detect(standarobjekmap, "PBJT"), standarrincimap, standarobjekmap)
    ) |>
    filter(!is.na(value))
}
taxes <- map(2017:2025, read_taxes) |> list_rbind()

# --- Kinds of local fees, 2017 to 2025 ---

fee_kinds <- tribble(
  ~pattern, ~key,
  "kesehatan hewan|pemeriksaan kesehatan hewan", "fee_other",
  "pelayanan kesehatan|jasa pelayanan non kapitasi|kapitasi", "fee_health",
  "sampah|kebersihan", "fee_waste",
  "parkir|perkir", "fee_parking",
  "pasar|grosir|pertokoan", "fee_market",
  "mendirikan bangunan|bangunan gedung", "fee_building",
  "kekayaan daerah|pemanfaatan aset", "fee_property",
  "tenaga kerja asing|imta", "fee_workers",
  "rekreasi|wisata", "fee_recreation",
  "pengujian kendaraan", "fee_inspection",
  "menara|telekomunikasi", "fee_towers",
  "terminal|pelabuh|penyeb|trayek", "fee_transport",
  "pertambangan rakyat", "fee_mining",
  # Only the name of a whole group, so the file does not say which fee it was
  "^(pendapatan )?(retribusi|reribusi) ?(jasa umum|jasa usaha|perizinan tertentu|perijinan tertentu|perisinan tertentu|daerah|lainnya|lain-lain)? ?(lainnya)? ?(- ?lra|-lra|lra)?$", "not_said",
  "^lain-lain retribusi", "not_said",
  "retri|rjum|rju|rpt|lainnya|izin|ijin|sewa|jasa|pelayanan|biaya|hasil|denda|leges|reribusi", "fee_other"
)
read_fees <- function(year) {
  file  <- file_of("retribusi", year)
  sheet <- detect(excel_sheets(file), \(x) x %in% c("datarow", "Datarow", "RAW") || (year == 2023 && x == "Sheet1"))
  data  <- if (is.null(sheet)) read_long(file) else {
    table <- read_excel(file, sheet)
    names(table) <- str_to_lower(names(table))
    amount <- names(table)[str_detect(names(table), "^nilai")]
    transmute(table, place = namapemda, label = standarrincimap, value = as.numeric(.data[[amount]])) |>
      filter(!is.na(value))
  }
  data |>
    mutate(
      label = str_remove(label, "^[0-9. ]+"),
      # A column without a name in 2019, and a tax in the file of fees in 2018: it is not said which fee
      label = if_else(label == "" | str_detect(label, "^Pajak"), "Retribusi lainnya", label)
    ) |>
    name_them(fee_kinds) |>
    mutate(year, .before = 1)
}
fees <- map(2017:2025, read_fees) |> list_rbind()

# In 2021 the ministry estimated the kinds of 53 places (*), and for 3 they do not fit (**)
marked_2021 <- read_long(file_of("pajak", 2021), "pivot_data") |>
  filter(str_detect(mark, "\\*")) |> distinct(place, mark)
stopifnot(sum(marked_2021$mark == "*") == 53, sum(marked_2021$mark == "**") == 3)

# A place counts in a year only when its kinds add up to its taxes or fees on the page, within five
# percent, and when the file says what at least 90 percent of the money is
keep_good <- function(data, keys, base, column) {
  wide <- data |>
    pivot_wider(names_from = key, values_from = value, values_fill = 0) |>
    (\(x) mutate(x, !!base := add_up(x, intersect(keys, names(x)))))()
  wide |>
    inner_join(select(total, year, id, page = all_of(column)), by = c("year", "id")) |>
    mutate(
      reason = case_when(
        year == 2021 & id %in% code_of(marked_2021$place) ~ "estimated",
        is.na(page) ~ "no budget",
        abs(.data[[base]] - page) > pmax(0.05 * page, 50) ~ "does not fit", # or Rp 50 million
        not_said > 0.1 * .data[[base]] ~ "not said", .data[[base]] <= 0 ~ "nothing",
        if_any(all_of(intersect(keys, names(wide))), \(x) x < 0) ~ "minus"
      )
    )
}
tax_keys <- unique(tax_kinds$key)
fee_keys <- unique(fee_kinds$key)
taxes_all <- keep_good(taxes, tax_keys, "taxes_all", "taxes")
fees_all  <- keep_good(fees, fee_keys, "fees_all", "fees")

# In 2018 the file has most of the tax on advertising under entertainment: DKI Jakarta has Rp 106
# billion of advertising then, 965 billion in 2017, and 1,078 billion in 2019. So I leave both out.
taxes_all <- mutate(taxes_all, across(c(tax_fun, tax_ads), \(x) if_else(year == 2018, NA, x)))

# A large tax does not disappear for one year, and a small one does not become the largest for one
# year. In the file of 2024, for example, all tax of Grobogan stands under hotels, and in 2021 Jawa
# Barat has 0 for cigarettes. The sum is right, so the money stands under the wrong tax. Taxes on
# property transfers and minerals can really jump, because one large sale is enough.
jumping <- taxes_all |>
  filter(is.na(reason)) |>
  select(year, id, taxes_all, starts_with("tax_"), -tax_transfer, -tax_minerals, -tax_other) |>
  pivot_longer(starts_with("tax_"), names_to = "key") |>
  # Kabupaten and kota really get a part of the two vehicle taxes only since 2025
  filter(!is.na(value), !(id %in% areas$id & key %in% c("tax_vehicle", "tax_owner"))) |>
  mutate(share = value / taxes_all) |>
  arrange(id, key, year) |>
  mutate(
    high = pmax(lag(value), lead(value), na.rm = TRUE), low = pmin(lag(value), lead(value), na.rm = TRUE),
    high_share = pmax(lag(share), lead(share), na.rm = TRUE), low_share = pmin(lag(share), lead(share), na.rm = TRUE),
    .by = c(id, key)
  ) |>
  filter((value > 8 * high & share - high_share > 0.15) | (value < low / 8 & low_share - share > 0.15))
# The test above compares a year with the years beside it. Two other signs of the same mistake: almost
# all money stands under one tax that is small in other years (Kota Blitar has only hotel tax in 2023
# and 2024), or a tax of more than a quarter of the money is 0 for one year (Kota Tangerang, 2017).
shares_of_taxes <- taxes_all |>
  filter(is.na(reason)) |>
  select(year, id, taxes_all, starts_with("tax_"), -tax_other) |>
  pivot_longer(starts_with("tax_"), names_to = "key") |>
  filter(!is.na(value), !(id %in% areas$id & key %in% c("tax_vehicle", "tax_owner"))) |>
  mutate(share = value / taxes_all) |>
  arrange(id, key, year)
only_one <- shares_of_taxes |>
  filter(any(share < 0.15), share > 0.95, !key %in% c("tax_transfer", "tax_minerals"), .by = c(id, key))
vanished <- shares_of_taxes |>
  # The first and the last year only have one year beside them
  mutate(before = lag(share), after = lead(share), .by = c(id, key)) |>
  filter(value == 0, pmin(coalesce(before, after), coalesce(after, before)) > 0.25)
wrong_tax <- bind_rows(jumping, only_one, vanished) |> distinct(year, id)
stopifnot(all(c("2023 ID-3572", "2024 ID-3572", "2017 ID-3671") %in% paste(wrong_tax$year, wrong_tax$id)))
taxes_all <- mutate(taxes_all, reason = if_else(
  is.na(reason) & paste(year, id) %in% paste(wrong_tax$year, wrong_tax$id), "wrong tax", reason
))

# --- What the money of each function was paid for, 2016 to 2024 ---

# A piece of the name in the files, the name of the function in purposes.csv, and its English name
tasks <- tribble(
  ~pattern, ~task, ~english, ~official,
  "pelayanan umum", "government", "General public services", "Pelayanan Umum",
  "ketertiban", "safety", "Public order, security", "Ketertiban dan Keamanan",
  "ekonomi", "economy", "Economic affairs", "Ekonomi",
  "lingkungan", "environment", "Environmental protection", "Lingkungan Hidup",
  "perumahan", "housing", "Housing, public facilities", "Perumahan dan Fasilitas Umum",
  "kesehatan", "health", "Health", "Kesehatan",
  "pariwisata", "tourism", "Tourism, and culture to 2020", "Pariwisata dan Budaya",
  "pendidikan", "education", "Education", "Pendidikan",
  "perlindungan sosial", "social_care", "Social protection", "Perlindungan Sosial"
)

read_split <- function(year) {
  file  <- file_of("fungsi", year)
  sheet <- if (year == 2021) "pv_proposionalitas" else 1
  read_long(file, sheet, fill_headings = TRUE) |>
    mutate(
      text = str_to_lower(label),
      task = tasks$task[match(str_extract(text, str_flatten(tasks$pattern, "|")), tasks$pattern)],
      kind = case_when(
        str_detect(text, "pegawai") ~ "staff", str_detect(text, "barang") ~ "goods",
        str_detect(text, "modal") ~ "capital", str_detect(text, "lainnya") ~ "other"
      )
    ) |>
    filter(!is.na(task), !is.na(kind), !str_detect(text, "total")) |>
    summarise(
      value = sum(value) / 1e6, isEstimated = any(mark == "*", na.rm = TRUE),
      .by = c(place, task, kind)
    ) |>
    transmute(year, id = code_of(place), key = paste(task, kind, sep = "_"), value, isEstimated)
}
split_keys <- c(outer(c("staff", "goods", "capital", "other"), c("education", "health"), \(x, y) paste(y, x, sep = "_")))
split_wide <- map(2016:2024, read_split) |>
  list_rbind() |>
  pivot_wider(names_from = key, values_from = value, values_fill = 0)
split_all <- split_wide |>
  select(year, id, isEstimated, all_of(split_keys)) |>
  left_join(select(purposes, year, id, education, health), by = c("year", "id"))
split_all <- split_all |>
  mutate(
    education_all = add_up(split_all, split_keys[1:4]), health_all = add_up(split_all, split_keys[5:8]),
    reason = case_when(
      isEstimated ~ "estimated", is.na(education) ~ "left out before",
      abs(education_all - education) > 2 | abs(health_all - health) > 2 ~ "does not fit",
      if_any(all_of(split_keys), \(x) x < 0) ~ "minus"
    )
  )

# The other seven functions, in the same way. They have a file of their own, which the page only loads
# when somebody wants to see them.
other_tasks <- filter(tasks, !task %in% c("education", "health"))
split_kinds <- c("staff", "goods", "capital", "other")
keys_of     <- function(task) paste(task, split_kinds, sep = "_")
task_keys   <- unlist(map(other_tasks$task, keys_of))
task_all    <- split_wide |>
  select(year, id, isEstimated, all_of(task_keys)) |>
  left_join(select(purposes, year, id, all_of(other_tasks$task)), by = c("year", "id"))
# In 2017 housing and environment are swapped for most places (see clean.R). purposes.csv has them
# right, so the kinds move along with them. Where that is not clear, both stay empty.
is_near   <- function(x, y) (abs(x - y) <= 2) %in% TRUE
in_file   <- \(task) add_up(task_all, keys_of(task))
is_swapped <- task_all$year == 2017 & !is_near(in_file("housing"), task_all$housing) &
  is_near(in_file("housing"), task_all$environment) & is_near(in_file("environment"), task_all$housing)
is_unclear <- task_all$year == 2017 & !is.na(task_all$government) & is.na(task_all$housing)
swapped    <- task_all
task_all[is_swapped, keys_of("housing")]     <- swapped[is_swapped, keys_of("environment")]
task_all[is_swapped, keys_of("environment")] <- swapped[is_swapped, keys_of("housing")]
task_all[is_unclear, c(keys_of("housing"), keys_of("environment"))] <- NA
task_sums <- map(set_names(other_tasks$task, paste0(other_tasks$task, "_all")), \(task) {
  if_else(is.na(task_all[[paste0(task, "_staff")]]), NA, add_up(task_all, keys_of(task)))
})
differs <- map2(task_sums, other_tasks$task, \(all, task) (abs(all - task_all[[task]]) > 2) %in% TRUE) |>
  reduce(`|`)
task_all <- task_all |>
  mutate(!!!task_sums) |>
  mutate(reason = case_when(
    isEstimated ~ "estimated", is.na(government) ~ "left out before", differs ~ "does not fit",
    if_any(all_of(task_keys), \(x) x < 0) ~ "minus"
  ))
print(c(swapped = sum(is_swapped), unclear = sum(is_unclear)))
print(count(task_all, year, reason) |> pivot_wider(names_from = reason, values_from = n))

# --- Cash and debts on 31 December, 2017 to 2025 ---

# The file of 2016 has unpaid bills for only a few places
balance_names <- tribble(
  ~pattern, ~key,
  "^[0-9. ]*kas dan setara kas$", "cash",
  "^[0-9. ]*utang belanja$", "bills",
  "^[0-9. ]*piutang transfer pemerintah pusat$", "centre_owes",
  "^[0-9. ]*tanah$", "land", # only for a check
  "^[0-9. ]*(utang pinjaman jangka pendek|bagian lancar utang jangka panjang|utang dalam negeri|utang jangka panjang lainnya|utang kepada .*|utang pembiayaan utang daerah.*)$", "debts"
)
# In the file of 2025, 78 governments stand there twice. Rows that are exactly the same count once. When
# two rows have different amounts, it is not clear which one is right, and the place is left out.
two_amounts <- character()
read_balance <- function(year) {
  file <- file_of("neraca", year)
  if (year == 2025) {
    rows <- read_excel(file, "RAW") |>
      transmute(place = namapemda, label = standarjenisneraca, value = nilaianggaran) |>
      distinct()
    named <- mutate(rows, text = str_to_lower(label)) |>
      filter(str_detect(text, paste(balance_names$pattern[balance_names$key != "land"], collapse = "|")))
    two_amounts <<- unique(code_of(named$place[duplicated(named[c("place", "label")])]))
    return(name_them(rows, balance_names) |> mutate(year, .before = 1))
  }
  read_long(file, if (year == 2021) "Pivot" else if (year %in% 2022:2024) "Sheet2" else 1) |>
    mutate(label = str_remove(label, "^.* \\| ")) |> # only the last heading
    name_them(balance_names) |>
    mutate(year, .before = 1)
}
balance_keys <- c("cash", "bills", "centre_owes", "debts")
balance_all <- map(2017:2025, read_balance) |>
  list_rbind() |>
  pivot_wider(names_from = key, values_from = value, values_fill = 0) |>
  inner_join(select(total, year, id, balance_income = income), by = c("year", "id")) |>
  # The money left at the end of the year (SiLPA) is mostly cash
  left_join(transmute(budgets, year = year - 1, id, left = left_before), by = c("year", "id")) |>
  # There is no file of 2026 yet, so for 2025 it is what the budget of 2025 itself had left
  left_join(select(total, year, id, end), by = c("year", "id")) |>
  mutate(left = if_else(year == 2025, end, left)) |>
  mutate(land_2021 = land[match(2021, year)], .by = id)

# In the files of 2023 and 2024 all amounts of many places are two times too high, and of a few
# places three or four times. Two things show it: the cash is exactly that many times the money left
# in the budget of the next year, and the land is about that many times the land of 2021. I divide
# only when both agree.
balance_all <- balance_all |>
  mutate(
    times     = if_else(year %in% 2023:2024 & left > 0, round(cash / left), 1),
    is_exact  = times %in% 2:4 & abs(cash / left / times - 1) < 0.03,
    land_fits = abs(land / land_2021 / times - 1) < 0.3,
    times     = if_else((is_exact & land_fits) %in% TRUE, times, 1),
    across(all_of(c(balance_keys, "land")), \(x) x / times),
    # Since 2022 the files show what the central government still had to pay
    centre_owes = if_else(year < 2022, NA, centre_owes),
    reason = case_when(
      is.na(balance_income) ~ "no budget", cash <= 0 ~ "no cash",
      year == 2025 & id %in% two_amounts ~ "two amounts",
      bills < 0 | debts < 0 | centre_owes < 0 ~ "minus",
      # Cash and the money left are far apart, by more than five percent of the revenue
      abs(cash - left) > 0.05 * balance_income ~ "cash does not fit",
      # The land says that the amounts may be too high, and there is nothing to check it with
      year >= 2023 & times == 1 & land / land_2021 > 1.7 & (is.na(left) | is_exact) ~ "may be doubled"
    )
  )

# --- Spending from January to June, 2016 to 2025 ---

# In 2018 the file has only 476 places, and before 2016 it has other rows
half_names <- tribble(
  ~pattern, ~key,
  "belanja pegawai", "half_staff", "belanja barang", "half_goods", "^[0-9. ]*belanja modal$", "half_capital"
)
half_years <- c(2016, 2017, 2019:2025)
read_half <- function(year) {
  file  <- file_of("semester_1", year)
  data  <- read_long(file, 1) |> mutate(label = str_remove(label, "^.* \\| "))
  # In 2021 capital spending stands there twice, as a group and as its only row
  if (year == 2021) data <- filter(data, !str_detect(label, "^52\\."))
  # Since 2023 there is a row for every kind of asset, below a row with their sum
  name_them(data, half_names) |> mutate(year, .before = 1)
}
half_keys <- half_names$key
half_all <- map(half_years, read_half) |>
  list_rbind() |>
  pivot_wider(names_from = key, values_from = value, values_fill = 0) |>
  inner_join(
    transmute(total, year, id, half_staff_year = staff, half_goods_year = goods, half_capital_year = capital),
    by = c("year", "id")
  ) |>
  mutate(
    reason = case_when(
      is.na(half_staff_year) ~ "no budget",
      # Salaries are paid every month, so less than a quarter means that months are missing
      half_staff < 0.25 * half_staff_year ~ "months missing",
      half_staff > 0.8 * half_staff_year ~ "too large",
      half_goods > half_goods_year | half_capital > half_capital_year * 1.001 ~ "more than the year",
      if_any(all_of(half_keys), \(x) x < 0) ~ "minus"
    )
  )

# --- Capital spending by kind of asset, 2011 to 2013 ---

# The newest files of these years only have the total. An older version, of 21 November 2014, has a
# sheet that divides it, in million rupiah, for most places. I use it only when the kinds add up to
# the capital spending on the page, within one percent.
asset_names <- tribble(
  ~pattern, ~key,
  "^tanah$", "land", "^peralatan dan mesin$", "machines", "^gedung dan bangunan$", "buildings",
  "^jalan, irigasi dan jaringan$", "roads", "^aset tetap lainnya$", "other_fixed_assets",
  "^aset lainnya$|^konstruksi dalam pengerjaan$", "other_assets"
)
assets <- map(2011:2013, \(year) {
  read_long(paste0(raw, "ringkasan/apbd_realisasi_ringkasan_", year, "_update-2014-11-21.xlsx"), "SAP") |>
    mutate(value = value * 1e6) |>
    name_them(asset_names) |>
    mutate(year, .before = 1)
}) |>
  list_rbind() |>
  pivot_wider(names_from = key, values_from = value, values_fill = 0) |>
  inner_join(select(total, year, id, capital), by = c("year", "id"))
assets <- assets |>
  filter(abs(add_up(assets, asset_names$key) / capital - 1) < 0.01) |>
  select(-capital)
print(count(assets, year))

# --- One table for all of it ---

tax_keys <- c(setdiff(tax_keys, "not_said"))
fee_keys <- c(setdiff(fee_keys, "not_said"))
taxes_all <- mutate(taxes_all, tax_other = tax_other + not_said)
fees_all  <- mutate(fees_all, fee_other = fee_other + not_said)
# `base` is what the numbers of a side are compared with, and `weight` how large a place is
sides <- list(
  tax     = list(data = taxes_all, keys = c(tax_keys, "taxes_all"), weight = "taxes"),
  fee     = list(data = fees_all, keys = c(fee_keys, "fees_all"), weight = "fees"),
  split   = list(data = split_all, keys = c(split_keys, "education_all", "health_all"), weight = "spending"),
  balance = list(
    data = mutate(balance_all, bills_minus_cash = bills - cash),
    keys = c(balance_keys, "bills_minus_cash", "balance_income"), weight = "income"
  ),
  half    = list(data = half_all, keys = c(half_keys, paste0(half_keys, "_year")), weight = "spending")
)

task_side <- list(data = task_all, keys = c(task_keys, names(task_sums)), weight = "spending")

# Every government alone. What is not usable stays empty.
alone <- map(sides, \(side) {
  side$data |> filter(is.na(reason)) |> select(year, id, all_of(side$keys))
}) |>
  reduce(full_join, by = c("year", "id")) |>
  arrange(id, year)

# Indonesia, the islands, and the whole provinces add up the governments with usable numbers. No
# sum when these are less than three quarters of all, by the money they receive or spend. Nothing is
# taken out: these taxes, fees, and kinds of spending are not paid from one local government to
# another. Only unpaid bills can be to each other, and the page says so.
island_of <- function(province) {
  island <- provinces$island[match(province, provinces$id)]
  paste0("island-", str_replace_all(str_to_lower(island), " ", "-"))
}
home <- function(id) coalesce(areas$province[match(id, areas$id)], id)
sum_side <- function(side, group_of) {
  total |>
    transmute(year, id, group = group_of(id), weight = .data[[side$weight]]) |>
    left_join(filter(side$data, is.na(reason)) |> select(year, id, all_of(side$keys)), by = c("year", "id")) |>
    summarise(
      known = sum(weight[!is.na(.data[[last(side$keys)]])], na.rm = TRUE) / sum(weight, na.rm = TRUE),
      across(all_of(side$keys), \(x) if (all(is.na(x))) NA else sum(x, na.rm = TRUE)),
      .by = c(year, group)
    ) |>
    filter(known >= 0.75) |>
    select(year, id = group, all_of(side$keys))
}
sum_all  <- \(side) bind_rows(
  sum_side(side, \(id) "ID"), sum_side(side, \(id) island_of(home(id))), sum_side(side, home)
)
together <- map(sides, sum_all) |>
  reduce(full_join, by = c("year", "id")) |>
  arrange(id, year)

# The seven other functions: one table, where "ID-11-only" is the provincial government of Aceh alone
only <- function(id) if_else(id %in% areas$id, id, paste0(id, "-only"))
functions <- task_all |>
  filter(is.na(reason)) |>
  select(year, id, all_of(task_side$keys)) |>
  mutate(id = only(id)) |>
  bind_rows(sum_all(task_side)) |>
  arrange(id, year)

# --- Checks ---

page_2024 <- filter(combined, id == "ID", year == 2024)
indonesia <- filter(together, id == "ID")
stopifnot(
  !anyDuplicated(alone[c("year", "id")]), !anyDuplicated(together[c("year", "id")]),
  !anyDuplicated(functions[c("year", "id")]),
  # The kinds add up to their sum
  all(near(add_up(alone, tax_keys), alone$taxes_all, 0.5) | is.na(alone$taxes_all) | alone$year == 2018),
  all(near(add_up(alone, fee_keys), alone$fees_all, 0.5) | is.na(alone$fees_all)),
  # Almost all local taxes and fees of 2024 are divided
  between(indonesia$taxes_all[indonesia$year == 2024] / page_2024$taxes, 0.98, 1.01),
  between(indonesia$fees_all[indonesia$year == 2024] / page_2024$fees, 0.95, 1.03),
  # At most a quarter of the places is left out in any year
  map_lgl(sides[c("tax", "fee", "balance", "half")], \(side) {
    all(count(filter(side$data, is.na(reason)), year)$n > 0.75 * 542)
  }),
  # The land no longer doubles
  with(summarise(filter(balance_all, is.na(reason)), land = median(land / land_2021, na.rm = TRUE), .by = year), all(land < 1.4))
)

# --- The names and meanings ---

numbers <- tribble(
  ~key, ~part, ~group, ~of, ~name, ~official,
  "result", "financing", "Result of the year", "income", "Surplus or deficit", "Surplus/Defisit",
  "tax_vehicle", "tax", "Provinces", "taxes_all", "Yearly vehicle tax", "Pajak Kendaraan Bermotor (PKB)",
  "tax_owner", "tax", "Provinces", "taxes_all", "Vehicle transfer tax", "Bea Balik Nama Kendaraan Bermotor (BBNKB)",
  "tax_fuel", "tax", "Provinces", "taxes_all", "Vehicle fuel tax", "Pajak Bahan Bakar Kendaraan Bermotor (PBBKB)",
  "tax_cigarettes", "tax", "Provinces", "taxes_all", "Cigarette tax", "Pajak Rokok",
  "tax_power", "tax", "Kabupaten and kota", "taxes_all", "Electricity tax", "Pajak Penerangan Jalan, now PBJT atas Tenaga Listrik",
  "tax_transfer", "tax", "Kabupaten and kota", "taxes_all", "Property transfer tax", "Bea Perolehan Hak atas Tanah dan Bangunan (BPHTB)",
  "tax_property", "tax", "Kabupaten and kota", "taxes_all", "Land and building tax", "Pajak Bumi dan Bangunan Perdesaan dan Perkotaan (PBB-P2)",
  "tax_food", "tax", "Kabupaten and kota", "taxes_all", "Restaurant tax", "Pajak Restoran, now PBJT atas Makanan dan/atau Minuman",
  "tax_hotel", "tax", "Kabupaten and kota", "taxes_all", "Hotel tax", "Pajak Hotel, now PBJT atas Jasa Perhotelan",
  "tax_fun", "tax", "Kabupaten and kota", "taxes_all", "Entertainment tax", "Pajak Hiburan, now PBJT atas Jasa Kesenian dan Hiburan",
  "tax_ads", "tax", "Kabupaten and kota", "taxes_all", "Advertising tax", "Pajak Reklame",
  "tax_parking", "tax", "Kabupaten and kota", "taxes_all", "Parking tax", "Pajak Parkir, now PBJT atas Jasa Parkir",
  "tax_minerals", "tax", "Kabupaten and kota", "taxes_all", "Sand and stone tax", "Pajak Mineral Bukan Logam dan Batuan (MBLB)",
  "tax_water", "tax", "Both", "taxes_all", "Water tax", "(my sum of two taxes)",
  "tax_other", "tax", "Both", "taxes_all", "Other local taxes", "(my sum of the small ones)",
  "fee_health", "fee", "Services", "fees_all", "Health service fees", "Retribusi Pelayanan Kesehatan",
  "fee_waste", "fee", "Services", "fees_all", "Waste collection fees", "Retribusi Pelayanan Persampahan/Kebersihan",
  "fee_market", "fee", "Services", "fees_all", "Market fees", "Retribusi Pelayanan Pasar, and Pasar Grosir dan/atau Pertokoan",
  "fee_parking", "fee", "Services", "fees_all", "Parking fees", "Retribusi Parkir di Tepi Jalan Umum, and Tempat Khusus Parkir",
  "fee_property", "fee", "Services", "fees_all", "Fees for public property", "Retribusi Pemakaian Kekayaan Daerah, since 2024 also Pemanfaatan Aset Daerah",
  "fee_recreation", "fee", "Services", "fees_all", "Recreation and sports fees", "Retribusi Tempat Rekreasi dan Olahraga",
  "fee_transport", "fee", "Services", "fees_all", "Terminal and port fees", "(my sum of four fees)",
  "fee_inspection", "fee", "Services", "fees_all", "Vehicle inspection fees", "Retribusi Pengujian Kendaraan Bermotor",
  "fee_towers", "fee", "Services", "fees_all", "Telecom tower fees", "Retribusi Pengendalian Menara Telekomunikasi",
  "fee_building", "fee", "Permits", "fees_all", "Building permit fees", "Retribusi Izin Mendirikan Bangunan, now Persetujuan Bangunan Gedung",
  "fee_workers", "fee", "Permits", "fees_all", "Foreign worker fees", "Retribusi Penggunaan Tenaga Kerja Asing",
  "fee_mining", "fee", "Permits", "fees_all", "Share of mining profits", "Retribusi Pertambangan Rakyat",
  "fee_other", "fee", "Other", "fees_all", "Other local fees", "(my sum of the small ones)",
  "education_staff", "split", "Education", "education_all", "Education: personnel", "Pendidikan, Belanja Pegawai",
  "education_goods", "split", "Education", "education_all", "Education: goods, services", "Pendidikan, Belanja Barang dan Jasa",
  "education_capital", "split", "Education", "education_all", "Education: capital spending", "Pendidikan, Belanja Modal",
  "education_other", "split", "Education", "education_all", "Education: grants, other", "Pendidikan, Belanja Lainnya",
  "health_staff", "split", "Health", "health_all", "Health: personnel", "Kesehatan, Belanja Pegawai",
  "health_goods", "split", "Health", "health_all", "Health: goods, services", "Kesehatan, Belanja Barang dan Jasa",
  "health_capital", "split", "Health", "health_all", "Health: capital spending", "Kesehatan, Belanja Modal",
  "health_other", "split", "Health", "health_all", "Health: grants, other", "Kesehatan, Belanja Lainnya",
  "cash", "balance", "On 31 December", "balance_income", "Cash", "Kas dan Setara Kas",
  "bills", "balance", "On 31 December", "balance_income", "Unpaid bills", "Utang Belanja",
  "bills_minus_cash", "balance", "On 31 December", "balance_income", "Unpaid bills minus cash", "(my own sum: Utang Belanja minus Kas dan Setara Kas)",
  "debts", "balance", "On 31 December", "balance_income", "Loans to pay back", "(my sum of short and long loans)",
  "centre_owes", "balance", "On 31 December", "balance_income", "Central transfers still due", "Piutang Transfer Pemerintah Pusat",
  "half_staff", "half", "January to June", "half_staff_year", "Personnel, by June", "Belanja Pegawai, Semester I",
  "half_goods", "half", "January to June", "half_goods_year", "Goods, services, by June", "Belanja Barang dan Jasa, Semester I",
  "half_capital", "half", "January to June", "half_capital_year", "Capital spending, by June", "Belanja Modal, Semester I"
) |>
  left_join(read_clean("captions"), by = "key") # what each number means, written by hand
# The four kinds of the other functions have the same words every time
about_kind <- c(
  staff = "Pay and allowances", goods = "Supplies, services, maintenance, and travel",
  capital = "Buildings, roads, equipment, and other lasting things",
  other = "Everything that is not for personnel, goods and services, or capital, such as grants and aid,"
)
name_kind     <- c(staff = "personnel", goods = "goods, services", capital = "capital spending", other = "grants, other")
official_kind <- c(staff = "Pegawai", goods = "Barang dan Jasa", capital = "Modal", other = "Lainnya")
in_words      <- \(english) str_to_lower(str_replace(str_remove(english, ", and culture to 2020"), ", ", " and "))
task_numbers <- other_tasks |>
  cross_join(tibble(kind = split_kinds)) |>
  transmute(
    key = paste(task, kind, sep = "_"), part = "task", group = english, of = paste0(task, "_all"),
    name = paste0(str_remove(english, ", (and|public|security).*"), ": ", name_kind[kind]),
    official = paste0(official, ", Belanja ", official_kind[kind]),
    about = paste0(about_kind[kind], " within the function \"", in_words(english), "\".")
  )
numbers <- bind_rows(numbers, task_numbers) |>
  arrange(match(part, c("financing", "tax", "fee", "split", "task", "balance", "half")))
stopifnot(!anyNA(numbers$about), setequal(setdiff(numbers$key, "result"), c(tax_keys, fee_keys, split_keys, task_keys, balance_keys, "bills_minus_cash", half_keys)))

# Where each of the five blues begins, like in clean.R
round_nice <- function(x) {
  size <- 10^floor(log10(x))
  signif(pmax(1, round(2 * x / size) / 2) * size, 2)
}
limits_for <- function(key, of) {
  data   <- if (key %in% task_keys) functions else alone
  shares <- 100 * data[[key]] / data[[of]]
  shares <- shares[data$id %in% areas$id]
  if (key %in% c("tax_vehicle", "tax_owner", "tax_fuel", "tax_cigarettes")) return(c(10, 20, 30, 40)) # provinces
  limits <- round_nice(quantile(shares[shares > 0], c(0.4, 0.6, 0.8, 0.93), na.rm = TRUE, names = FALSE))
  for (i in 2:4) if (limits[i] <= limits[i - 1]) limits[i] <- signif(1.5 * limits[i - 1], 2)
  limits
}
my_limits <- list(
  result = c(-5, 0, 2, 5), bills = c(1, 2, 5, 10), bills_minus_cash = c(0, 2, 5, 10), half_staff = c(40, 45, 50, 55),
  half_goods = c(20, 30, 35, 45), half_capital = c(5, 10, 20, 30), education_staff = c(50, 60, 65, 75),
  health_staff = c(25, 30, 35, 45), health_goods = c(40, 45, 50, 60)
)
numbers <- numbers |>
  mutate(
    within = NA,
    limits = map2(key, of, \(key, of) my_limits[[key]] %||% limits_for(key, of)),
    years = map_chr(key, \(key) {
      if (key == "result") return(paste(2008:2025, collapse = " "))
      data <- if (key %in% task_keys) functions else bind_rows(alone, together)
      paste(sort(unique(data$year[!data[[key]] %in% c(0, NA)])), collapse = " ")
    })
  ) |>
  unnest_wider(limits, names_sep = "_")

# --- Save ---

whole_rupiah <- \(x) round(x) # in million rupiah, like the other files
write_csv(numbers, paste0(output, "more-numbers.csv"), na = "")
write_csv(mutate(alone, across(-c(year, id), whole_rupiah)), paste0(output, "more-budgets.csv"), na = "")
write_csv(mutate(together, across(-c(year, id), whole_rupiah)), paste0(output, "more-combined.csv"), na = "")

# Which budgets have no usable numbers for a side, and why
reasons_of <- \(side, name) side$data |>
  filter(!is.na(reason), year %in% unique(alone$year)) |>
  transmute(side = name, year, id, reason)
reasons <- list_rbind(imap(sides, reasons_of))
write_csv(bind_rows(reasons, reasons_of(task_side, "task")), paste0(output, "more-problems.csv"))
write_csv(mutate(functions, across(-c(year, id), whole_rupiah)), paste0(output, "more-functions.csv"), na = "")
write_csv(filter(balance_all, times > 1) |> transmute(year, id, times), paste0(output, "more-doubled.csv"))

# The kinds of assets of 2011 to 2013, also for Indonesia, the islands, and the provinces. There the
# places without a division are missing, and Figure 8 shows them in grey.
write_csv(mutate(assets, across(-c(year, id), whole_rupiah)), paste0(output, "more-assets.csv"))
assets_together <- map(list(\(id) "ID", \(id) island_of(home(id)), home), \(group_of) {
  assets |>
    mutate(id = group_of(id)) |>
    summarise(across(all_of(asset_names$key), sum), .by = c(year, id))
}) |>
  list_rbind()
assets_for_page <- assets |>
  mutate(id = if_else(id %in% areas$id, id, paste0(id, "-only"))) |>
  bind_rows(assets_together) |>
  complete(id, year = 2011:2013) |>
  arrange(id, year)
assets_for_page <- split(select(assets_for_page, -id, -year), assets_for_page$id) |>
  map(\(place) map(as.list(place), \(x) round(x / 1000, 3)))

# For the page, in billion rupiah, from 2016 to 2025. A row that is always 0 is left out: the page shows 0 for it when the
# last row of its side, such as `taxes_all`, is known.
rows <- alone |>
  mutate(id = only(id)) |>
  bind_rows(together)
row_years <- map(set_names(str_split(numbers$years, " "), numbers$key), as.integer)
base_of   <- unlist(imap(sides, \(side, name) set_names(rep(last(side$keys), length(side$keys)), side$keys)))
names(base_of) <- str_remove(names(base_of), "^[a-z]+\\.")
kinds_of <- function(rows, base_of) {
  rows <- arrange(complete(rows, id, year = 2016:2025), id, year)
  split(select(rows, -id, -year), rows$id) |>
    map(\(place) {
      imap(as.list(place), \(x, key) {
        is_gap <- is.na(x) & !is.na(place[[base_of[[key]]]]) &
          2016:2025 %in% (if (key %in% names(row_years)) row_years[[key]] else 2016:2024)
        if (all(x %in% c(0, NA)) && !any(is_gap)) NULL else round(x / 1000, 3)
      }) |>
        compact()
    })
}
kinds <- kinds_of(rows, base_of)

# The numbers that are left out of the sums, in billion rupiah. The page shows them to who chooses this
# place, as they are in the file, with the reason. A 0 is only written down for the last row of a side.
# When a government has two amounts for one row, there is no single number to show. All spending and
# revenue of a budget that is left out comes from left-out.csv.
filed <- read_clean("left-out") |>
  pivot_wider(names_from = key, values_from = value)
filed_base <- filed |>
  transmute(
    year, id, balance_income = add_up(filed, intersect(names(filed), c(
      "taxes", "fees", "companies", "other_own", "centre", "shared_revenue", "general_grant", "special_grant",
      "autonomy", "from_regions", "region_share", "region_aid", "grants_received", "emergency_aid", "other_income"
    ))),
    half_staff_year = staff, half_goods_year = goods, half_capital_year = capital
  )
in_file_of <- function(side) {
  side$data |>
    filter(!is.na(reason), reason != "two amounts") |>
    select(year, id, all_of(side$keys)) |>
    pivot_longer(-c(year, id), names_to = "key", values_to = "value") |>
    left_join(
      pivot_longer(filed_base, -c(year, id), names_to = "key", values_to = "base"), by = c("year", "id", "key")
    ) |>
    mutate(value = coalesce(value, base)) |>
    # Without what it is compared with, a number has no share
    filter(!anyNA(value[key == last(side$keys)]), .by = c(year, id)) |>
    filter(!is.na(value), value != 0 | key == last(side$keys)) |>
    transmute(id = only(id), year, key, value = round(value / 1000, 3))
}
by_place_and_year <- function(data) {
  split(data, data$id) |>
    map(\(place) map(split(place, place$year), \(year) map(set_names(as.list(year$value), year$key), jsonlite::unbox)))
}
# Which budgets have no usable numbers, to say it beside the sums
gaps_of <- function(side, name) {
  total |>
    filter(year %in% side$data$year) |>
    anti_join(filter(side$data, is.na(reason)), by = c("year", "id")) |>
    transmute(id, province = home(id), year, side = name, name = coalesce(
      areas$name[match(id, areas$id)],
      paste("the provincial government of", provinces$name[match(id, provinces$id)])
    ))
}
gaps <- list_rbind(imap(sides, gaps_of))
jsonlite::write_json(assets_for_page, paste0(output, "assets.json"), na = "null")
jsonlite::write_json(list(
  kinds = kinds, gaps = gaps, problems = reasons,
  inFile = by_place_and_year(list_rbind(map(sides, in_file_of)))
), paste0(output, "more.json"), na = "null", digits = 6)
jsonlite::write_json(list(
  kinds = kinds_of(functions, set_names(rep(last(task_side$keys), length(task_side$keys)), task_side$keys)),
  gaps = gaps_of(task_side, "task"), problems = reasons_of(task_side, "task"),
  inFile = by_place_and_year(in_file_of(task_side))
), paste0(output, "functions.json"), na = "null", digits = 6)
