# Figure 16: what the central government paid to the regions as DBH in 2024, and had not yet paid
sharing <- read_clean("taxes") |>
  filter(part %in% c("paid", "unpaid")) |>
  mutate(
    part = recode(part, paid = "Paid in 2024", unpaid = "Not yet paid, for 2024 and before"),
    name = fct_inorder(name)
  )
print(sharing)

ggplot(sharing, aes(trillion, part, fill = fct_rev(name))) +
  geom_col(colour = "white") +
  scale_fill_manual(values = blues[c(1, 3, 4)], guide = guide_legend(reverse = TRUE)) +
  labs(title = "DBH from the central government to the regions, trillion rupiah", x = NULL, y = NULL, fill = "From")
