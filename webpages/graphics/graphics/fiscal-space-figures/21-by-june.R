# Figure 21: which part of each year's spending was paid from January to June
my_place <- "ID"          # Indonesia

budgets |>
  filter(id == my_place, between(year, 2016, 2025)) |>
  transmute(
    year, Personnel = 100 * half_staff / half_staff_year,
    `Goods and services` = 100 * half_goods / half_goods_year,
    `Capital spending` = 100 * half_capital / half_capital_year
  ) |>
  pivot_longer(-year, names_to = "kind", values_to = "first") |>
  mutate(kind = fct_inorder(kind), `January to June` = first, `July to December` = 100 - first) |>
  pivot_longer(c(`January to June`, `July to December`), names_to = "half", values_to = "share") |>
  ggplot(aes(year, share, fill = fct_rev(half))) +
  geom_col(width = 0.7, na.rm = TRUE) +
  facet_wrap(~kind) +
  scale_x_continuous(breaks = seq(2016, 2025, 3)) +
  scale_fill_manual(values = c("January to June" = blues[4], "July to December" = blues[2]), name = NULL) +
  guides(fill = guide_legend(reverse = TRUE)) +
  labs(
    title = paste("Spending from January to June in", budgets$name[match(my_place, budgets$id)]),
    x = NULL, y = "Percent of the spending of the whole year"
  )
