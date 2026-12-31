# Figure 12: the table of every kabupaten and kota. Revenue is in trillion rupiah, all others in
# percent. Education and health stop in 2024, so they are NA in 2025.
my_year  <- 2025
my_view  <- "own"         # Own-source revenue (PAD)
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

keys <- unique(c(
  my_view, "income", "own", "central", "regions", "staff", "goods", "capital", "passed",
  "education", "health", "left_before"
))

one_year <- filter(budgets, level == "kabupaten", year == my_year)
all_kabupaten <- map(set_names(keys), \(key) value_of(one_year, key, my_prices)) |>
  as_tibble() |>
  mutate(
    name = one_year$name,
    province = provinces$name[match(one_year$province_id, provinces$id)], .before = 1
  ) |>
  arrange(desc(.data[[my_view]]))
print(all_kabupaten, n = 30)
