# Figure 9: two places in a table
my_place <- "ID"          # Indonesia
my_other <- "ID-14"       # Riau
my_year  <- 2025

two_places <- forest |>
  filter(id %in% c(my_place, my_other), year == my_year) |>
  arrange(id != my_place) |>
  select(name, share, start, lost, left, palm, pulp, co2, worst, pace, before, now) |>
  pivot_longer(-name, names_to = "number") |>
  pivot_wider(names_from = name)
print(two_places)
