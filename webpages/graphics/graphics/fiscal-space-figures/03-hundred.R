# Figure 3: where every Rp 100 comes from, and where it goes. For 2008 and 2009, transfers to
# villages and grants are NA here. On the page they are one part, because the files mix them up.
my_place <- "ID"          # Indonesia
my_year  <- 2025

parts <- c(
  own = "#003366", central = "#0071bc", regions = "#4596cf", others = "#94c0e0",
  staff = "#37424d", goods = "#65717d", capital = "#8f9aa5", passed = "#b7bfc7",
  help = "#d5dade", rest = "#eceef0"
)

pieces <- budgets |>
  filter(id == my_place, year == my_year) |>
  select(income, spending, all_of(names(parts))) |>
  pivot_longer(all_of(names(parts)), names_to = "part", values_to = "amount") |>
  mutate(
    side  = if_else(whole_of(part) == "income", "Comes from", "Goes to"),
    share = 100 * amount / if_else(whole_of(part) == "income", income, spending),
    part  = fct_inorder(part)
  )
print(select(pieces, side, part, share), n = 10)

ggplot(pieces, aes(share, fct_rev(side), fill = fct_rev(part))) +
  geom_col(colour = "white") +
  geom_text(
    aes(label = if_else(share >= 6, paste0(round(share), "\n", str_wrap(name_of(part), 14)), "")),
    position = position_stack(vjust = 0.5), size = 3,
    colour = rep(c("white", "white", "#1a1a1a", "#1a1a1a", "white", "white", "#1a1a1a", "#1a1a1a", "#1a1a1a", "#1a1a1a"))
  ) +
  scale_fill_manual(values = parts, guide = "none") +
  labs(
    title = paste0("Of every Rp 100 in ", budgets$name[match(my_place, budgets$id)], ", ", my_year),
    x = NULL, y = NULL
  )
