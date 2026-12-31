# Figure 6: year by year
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "own"         # Own-source revenue (PAD)
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

place <- filter(budgets, id == my_place)
whole <- whole_of(my_view)

if (whole %in% "purposes") {
  # Education, health, and the other purposes: percent of all spending
  bars <- transmute(place, year, part = "This", value = value_of(place, my_view))
  unit <- "Percent of all spending"
} else {
  # The rest is only shown for the parts of Figure 3
  has_rest <- my_view %in% c(
    "own", "central", "regions", "others", "staff", "goods", "capital", "passed", "help", "rest"
  )
  bars <- place |>
    transmute(year, This = .data[[my_view]], Rest = if (has_rest) .data[[whole]] - This else NA) |>
    pivot_longer(-year, names_to = "part", values_drop_na = TRUE) |>
    mutate(value = in_prices_of(value, year, 2025, my_prices) / 1000)
  unit <- paste("Billion rupiah,", if (my_prices == "real") "prices of 2025" else "nominal")
}

bars |>
  mutate(part = if_else(part == "This" & year == my_year, "Chosen", part)) |>
  mutate(part = fct_relevel(factor(part), "Rest", after = 0)) |>
  suppressWarnings() |> # there is not always a rest
  ggplot(aes(year, value, fill = part)) +
  geom_col(width = 0.75) +
  scale_fill_manual(
    values = c(
      Rest = blues[1], This = if (any(bars$part == "Rest")) blues[4] else blues[1], Chosen = blues[5]
    ),
    labels = c(Rest = "All other", This = name_of(my_view), Chosen = paste0(name_of(my_view), ", ", my_year)),
    name = NULL
  ) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(title = paste0(name_of(my_view), " in ", place$name[1]), x = NULL, y = unit)
