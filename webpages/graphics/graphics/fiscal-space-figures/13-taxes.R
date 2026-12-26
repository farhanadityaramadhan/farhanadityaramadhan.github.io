# Figure 13: every Rp 100 of tax in Indonesia, 2024. One square is Rp 1.
taxes   <- read_clean("taxes") # from the audited accounts of the central government
local   <- filter(budgets, id == "ID", year == 2024)$taxes / 1e6 # trillion rupiah
all_tax <- sum(taxes$trillion[taxes$part == "tax"]) + local

own  <- round(100 * local / all_tax)
sent <- round(100 * sum(taxes$trillion[taxes$part == "transfer"]) / all_tax)
rest <- 100 - own - sent
print(c(central_taxes = 100 - own, local_taxes = own, transferred = sent, not_transferred = rest))

# Light blue is central tax, blue is the amount of the transfers, and navy is local tax. The
# transfers are paid from the whole central budget, so this compares amounts.
steps <- tribble(
  ~step,                                   ~own,      ~sent,     ~rest,
  "1. Central tax and local tax",          blues[5],  blues[2],  blues[2],
  "2. Transfers to the regions",        "#f1f2f4", blues[4],  blues[2],
  "3. Both together",   blues[5],  blues[4],  blues[2]
)
squares <- expand_grid(steps, square = 0:99) |>
  mutate(
    colour = case_when(square < !!own ~ own, square < !!own + !!sent ~ sent, .default = rest),
    .by = step
  )

ggplot(squares, aes(9 - square %% 10, square %/% 10, fill = colour)) +
  geom_tile(colour = "white", linewidth = 1) +
  scale_fill_identity() +
  facet_wrap(~step) +
  coord_equal() +
  labs(title = "Every Rp 100 of tax in Indonesia, 2024") +
  theme_map
