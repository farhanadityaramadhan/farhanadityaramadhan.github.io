# Figure 4: every row of the budget
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

one_budget <- filter(budgets, id == my_place, year == my_year)

all_rows <- numbers |>
  filter(part != "sum") |>
  mutate(
    # Spending by purpose is only known from 2010 to 2024, so in other years it is empty (NA)
    billion_rupiah = in_prices_of(map_dbl(key, \(key) one_budget[[key]]), my_year, 2025, my_prices) / 1000,
    percent = map_dbl(key, \(key) value_of(one_budget, key))
  ) |>
  select(part, group, name, official, billion_rupiah, percent)
print(all_rows, n = Inf)
