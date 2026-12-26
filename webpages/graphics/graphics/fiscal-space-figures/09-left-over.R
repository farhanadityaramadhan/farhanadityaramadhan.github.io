# Figure 9: surplus carried over, loans received, and loans repaid each year
my_place <- "ID"          # Indonesia
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

budgets |>
  filter(id == my_place) |>
  select(year, left_before, loans, debt_repaid) |>
  pivot_longer(-year, names_to = "part") |>
  mutate(
    part  = fct_inorder(name_of(part)),
    value = in_prices_of(value, year, 2025, my_prices) / 1000
  ) |>
  ggplot(aes(year, value, fill = part)) +
  geom_col(position = "dodge", width = 0.8, na.rm = TRUE) +
  scale_fill_manual(values = blues[c(2, 5, 4)], name = NULL) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(
    title = paste("Surplus carried over and loans in", budgets$name[match(my_place, budgets$id)]),
    x = NULL, y = paste("Billion rupiah,", if (my_prices == "real") "prices of 2025" else "nominal")
  )
