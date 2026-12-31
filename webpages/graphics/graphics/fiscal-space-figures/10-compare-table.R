# Figure 10: two places in a table. Revenue and spending are in trillion rupiah, all others in
# percent. Education and health stop in 2024, so they are NA in 2025.
my_place   <- "ID"        # Indonesia
my_other   <- "ID-31"     # DKI Jakarta
my_year    <- 2025
my_measure <- "own"       # Own-source revenue (PAD)
my_prices  <- "nominal"   # "nominal": as in the data, or "real": in prices of 2025

keys <- unique(c(
  "income", "own", "central", "regions", "spending", "staff", "goods", "capital", "passed",
  "education", "health", "left_before", my_measure
))

two_places <- expand_grid(place = c(my_place, my_other), key = keys) |>
  mutate(
    value = map2_dbl(place, key, \(place, key) {
      value_of(budgets[budgets$id == place & budgets$year == my_year, ], key, my_prices)
    }),
    place = budgets$name[match(place, budgets$id)],
    number = name_of(key)
  ) |>
  select(number, place, value) |>
  pivot_wider(names_from = place)
print(two_places)
