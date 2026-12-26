# Figure 8: capital spending each year, by kind of asset
my_place <- "ID"          # Indonesia
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

kinds <- c(
  "Roads, irrigation, networks" = blues[5], "Buildings and structures" = blues[4],
  "Equipment and machinery" = blues[3], "Land" = blues[2], "Other" = blues[1],
  "Kind of asset not in the data" = "#c9cdd1"
)

budgets |>
  filter(id == my_place, !is.na(capital)) |>
  transmute(
    year, "Roads, irrigation, networks" = roads, "Buildings and structures" = buildings,
    "Equipment and machinery" = machines, "Land" = land,
    "Other" = coalesce(other_fixed_assets, 0) + coalesce(other_assets, 0),
    "Kind of asset not in the data" = pmax(0, capital - rowSums(pick(roads, buildings, machines, land, Other), na.rm = TRUE))
  ) |>
  pivot_longer(-year, names_to = "kind") |>
  mutate(
    kind  = factor(kind, levels = rev(names(kinds))),
    value = in_prices_of(value, year, 2025, my_prices) / 1000
  ) |>
  ggplot(aes(year, value, fill = kind)) +
  geom_col(width = 0.75, na.rm = TRUE) +
  scale_fill_manual(values = kinds, name = NULL) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(
    title = paste("Capital spending in", budgets$name[match(my_place, budgets$id)]),
    x = NULL, y = paste("Billion rupiah,", if (my_prices == "real") "prices of 2025" else "nominal")
  )
