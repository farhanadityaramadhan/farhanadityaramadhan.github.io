# Figure 20: what the money of each function was paid for, 2016 to 2024
my_place <- "ID"          # Indonesia
my_year  <- 2024
my_tasks <- c("education", "health", "economy") # or government, safety, environment, housing, tourism, social_care
year_shown <- nearest_year("education_staff", my_year) # 2016 to 2024

parts <- budgets |>
  filter(id == my_place, year == year_shown) |>
  select(starts_with(paste0(my_tasks, "_")), -ends_with("_all")) |>
  pivot_longer(everything(), names_to = c("task", "kind"), names_pattern = "(.*)_([a-z]+)$") |>
  mutate(
    share = 100 * value / sum(value), .by = task,
    kind = factor(kind, levels = c("other", "capital", "goods", "staff"))
  )
print(parts)
if (anyNA(parts$share)) stop("There is no usable number for this place in this year.")

ggplot(parts, aes(share, factor(task, rev(my_tasks)), fill = kind)) +
  geom_col(width = 0.6) +
  scale_fill_manual(
    values = c(other = blues[2], capital = blues[3], goods = blues[4], staff = blues[5]),
    labels = c(other = "Grants, other", capital = "Capital spending", goods = "Goods, services", staff = "Personnel"),
    name = NULL
  ) +
  labs(
    title = paste0("Spending of each function by type in ", budgets$name[match(my_place, budgets$id)], ", ", year_shown),
    x = "Of every Rp 100", y = NULL
  )
