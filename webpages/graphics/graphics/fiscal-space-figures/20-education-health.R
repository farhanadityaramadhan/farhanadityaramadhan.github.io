# Figure 20: what education and health money was paid for, 2016 to 2024
my_place <- "ID"          # Indonesia
my_year  <- 2024

parts <- budgets |>
  filter(id == my_place, year == my_year) |>
  select(starts_with(c("education_", "health_")), -education_all, -health_all) |>
  pivot_longer(everything(), names_to = c("task", "kind"), names_sep = "_") |>
  mutate(
    share = 100 * value / sum(value), .by = task,
    kind = factor(kind, levels = c("other", "capital", "goods", "staff"))
  )
print(parts)
if (anyNA(parts$share)) stop("There is no usable number for this place in this year.")

ggplot(parts, aes(share, str_to_title(task), fill = kind)) +
  geom_col(width = 0.6) +
  scale_fill_manual(
    values = c(other = blues[2], capital = blues[3], goods = blues[4], staff = blues[5]),
    labels = c(other = "Grants, other", capital = "Capital spending", goods = "Goods, services", staff = "Personnel"),
    name = NULL
  ) +
  labs(
    title = paste0("Education and health money in ", budgets$name[match(my_place, budgets$id)], ", ", my_year),
    x = "Of every Rp 100", y = NULL
  )
