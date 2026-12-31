# Figure 17: every Rp 100 of revenue of one place, in a hundred squares. The page rounds the parts
# in another order, so a part can have one square more or less there.
my_place <- "ID"          # Indonesia
my_year  <- 2025

revenue <- budgets |>
  filter(id == my_place, year == my_year) |>
  transmute(
    `Local taxes`       = 100 * taxes / income,
    `Other own-source revenue` = 100 * (own - taxes) / income,
    `Central transfers` = 100 * central / income,
    `Grants and other governments` = 100 * (regions + others) / income
  ) |>
  pivot_longer(everything(), names_to = "part", values_to = "share")
print(revenue)
if (anyNA(revenue$share)) stop("There is no usable number for this place in this year.")

# Whole squares that always add up to 100, from the bottom
ends <- round(cumsum(revenue$share))
squares <- tibble(square = 0:99, part = fct_inorder(revenue$part[findInterval(square, c(0, ends[1:3])) ]))

ggplot(squares, aes(9 - square %% 10, square %/% 10, fill = part)) +
  geom_tile(colour = "white", linewidth = 1) +
  scale_fill_manual(values = blues[c(5, 3, 4, 1)], name = NULL, drop = FALSE) +
  coord_equal() +
  labs(title = paste0("Every Rp 100 of revenue in ", budgets$name[match(my_place, budgets$id)], ", ", my_year)) +
  theme_map
