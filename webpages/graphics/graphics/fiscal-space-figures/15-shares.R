# Figure 15: how the law shares central revenue with the regions, in percent (UU 1/2022)
shares <- read_clean("shares")
print(shares)

shares |>
  mutate(central = 100 - regions, name = fct_rev(fct_inorder(name))) |>
  pivot_longer(c(regions, central), names_to = "who", values_to = "percent") |>
  ggplot(aes(percent, name, fill = fct_relevel(who, "central"))) +
  geom_col() +
  scale_fill_manual(
    values = c(regions = blues[4], central = blues[2]), name = NULL,
    labels = c(regions = "For the regions", central = "Stays with the central government")
  ) +
  facet_grid(fct_inorder(kind) ~ ., scales = "free_y", space = "free_y") +
  labs(title = "Who gets central revenue, by law", x = "Percent", y = NULL)
