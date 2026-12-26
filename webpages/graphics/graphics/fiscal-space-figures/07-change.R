# Figure 7: what changed since the first year. The files of 2008 and 2009 mix up transfers to
# villages and grants, so these two start in 2010.
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

parts <- c(
  "income", "own", "central", "regions", "others",
  "spending", "staff", "goods", "capital", "passed", "help", "rest"
)

first_year <- with(budgets, min(year[id == my_place & !is.na(income) & !is.na(spending)]))
change <- budgets |>
  filter(id == my_place) |>
  filter(year %in% c(first_year, 2010, my_year), year >= first_year) |>
  select(year, all_of(parts)) |>
  pivot_longer(-year, names_to = "part") |>
  mutate(value = in_prices_of(value, year, 2025, my_prices) / 1000) |> # billion rupiah
  summarise(
    start_year = if (is.na(value[match(first_year, year)])) 2010 else first_year,
    start = value[match(start_year, year)], now = value[match(my_year, year)],
    change_percent = if (isTRUE(start > 0)) round(100 * (now / start - 1)) else NA,
    .by = part
  ) |>
  mutate(
    change_percent = if_else(
      map_lgl(part, \(key) not_compared(my_place, first_year, my_year, side_of(key))), NA, change_percent
    ),
    part = name_of(part)
  )
print(change)
