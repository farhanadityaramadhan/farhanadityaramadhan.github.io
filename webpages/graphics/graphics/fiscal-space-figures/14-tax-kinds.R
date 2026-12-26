# Figure 14: the kinds of central tax and of transfers, for every Rp 100 of tax in 2024
taxes   <- read_clean("taxes") # from the audited accounts of the central government
local   <- filter(budgets, id == "ID", year == 2024)$taxes / 1e6 # trillion rupiah
all_tax <- sum(taxes$trillion[taxes$part == "tax"]) + local

kinds <- taxes |>
  filter(part %in% c("tax", "transfer")) |>
  mutate(share = 100 * trillion / all_tax)
print(kinds)

ggplot(kinds, aes(share, fct_reorder(name, share))) +
  geom_col(fill = blues[4]) +
  geom_text(aes(label = round(share)), hjust = -0.3) +
  facet_wrap(~if_else(part == "tax", "Central taxes", "Transfers"), scales = "free_y") +
  labs(title = "For every Rp 100 of tax in Indonesia, 2024", x = NULL, y = NULL)
