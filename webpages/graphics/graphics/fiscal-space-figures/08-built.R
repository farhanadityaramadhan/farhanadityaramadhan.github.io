# Figure 8: capital spending each year, by kind of asset
my_place <- "ID"          # Indonesia
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

kinds <- c(
  "Roads, irrigation, networks" = blues[5], "Buildings and structures" = blues[4],
  "Equipment and machinery" = blues[3], "Land" = blues[2], "Other" = blues[1],
  "The files do not say the kind" = "#c9cdd1"
)

# For 2011 to 2013 an older version of the files divides the spending, for most places. A sum of
# places, such as Indonesia, has the places with a division, and the rest is grey.
members <- budgets |>
  filter(level %in% c("kabupaten", "government"), province_id %in% provinces_of(my_place)) |>
  distinct(id)
old <- read_clean("more-assets") |>
  mutate(id = if_else(id %in% provinces$id, paste0(id, "-only"), id)) |>
  filter(if (my_place %in% members$id) id == my_place else id %in% members$id) |>
  summarise(across(-id, sum), .by = year)

budgets |>
  filter(id == my_place, !is.na(capital)) |>
  rows_update(old, by = "year", unmatched = "ignore") |>
  transmute(
    year, "Roads, irrigation, networks" = roads, "Buildings and structures" = buildings,
    "Equipment and machinery" = machines, "Land" = land,
    "Other" = coalesce(other_fixed_assets, 0) + coalesce(other_assets, 0),
    "The files do not say the kind" = pmax(0, capital - rowSums(pick(roads, buildings, machines, land, Other), na.rm = TRUE))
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
