# Figure 16: what the central government paid to the regions as DBH in a year, and what it still had to
# pay at the end of a year. What was not yet paid has what was left from the years before.
sharing <- bind_rows(
  `Paid in the year` = read_clean("paid"),
  `Not yet paid at the end of` = rename(read_clean("unpaid"), year = up_to),
  .id = "part"
) |>
  select(part, year, `natural resources` = resources, taxes, `palm oil` = palm_oil) |>
  pivot_longer(-c(part, year), values_to = "trillion") |>
  mutate(
    percent = 100 * trillion / sum(trillion), .by = c(part, year),
    part = fct_inorder(part), name = fct_inorder(name)
  )
print(sharing, n = Inf)

ggplot(sharing, aes(trillion, fct_rev(factor(year)), fill = fct_rev(name))) +
  geom_col() +
  facet_wrap(~part, ncol = 1, scales = "free_y") +
  scale_fill_manual(values = blues[c(5, 2, 4)], guide = guide_legend(reverse = TRUE)) +
  labs(title = "DBH from the central government to the regions, trillion rupiah", x = NULL, y = NULL, fill = "From")
