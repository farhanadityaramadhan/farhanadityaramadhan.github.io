# Figure 7: what changed since the first year. 
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

parts <- c(
  "income", "own", "central", "regions", "others",
  "spending", "staff", "goods", "capital", "passed", "help", "rest"
)

first_year <- with(budgets, min(year[id == my_place & !is.na(income) & !is.na(spending)]))
change <- budgets |>
  filter(id == my_place, !is.na(income), !is.na(spending)) |>
  filter(year == min(year) | year == my_year) |>
  select(year, all_of(parts)) |>
  pivot_longer(-year, names_to = "part") |>
  mutate(value = in_prices_of(value, year, 2025, my_prices) / 1000) |> # billion rupiah
  summarise(
    start = first(value), now = last(value),
    change_percent = if (first(value) > 0) round(100 * (last(value) / first(value) - 1)) else NA,
    .by = part
  ) |>
  mutate(
    part = name_of(part),
    change_percent = if (not_compared(my_place, first_year, my_year)) NA else change_percent
  )
print(change)
