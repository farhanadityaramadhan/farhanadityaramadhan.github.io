# Figure 6: the map of the concessions
my_place <- "ID"          # Indonesia
my_first <- 2015
my_last  <- 2024          # the same year twice shows only that year

concessions <- read_clean("concession_loss") |>
  left_join(read_clean("concessions"), by = "id")
# The concessions of a province, or those with land in a kabupaten. All of them for "ID".
if (my_place != "ID") {
  concessions <- filter(concessions, province_id == my_place | str_detect(kabupaten, my_place))
}

totals <- concessions |>
  filter(year >= my_first, year <= my_last) |>
  summarise(pulp = sum(pulp), .by = c(id, name, west, east, south, north)) |>
  mutate(class = cut(
    pulp, c(0, 100, 1000, 5000, 20000, Inf), right = FALSE,
    labels = c("0 to 100", "100 to 1,000", "1,000 to 5,000", "5,000 to 20,000", "20,000 or more")
  ))

its_province <- forest$province_id[match(my_place, forest$id)]
land <- read_shapes("kabupaten") |>
  inner_join(distinct(forest, id, province_id), by = "id") |>
  filter(its_province == "ID" | province_id == its_province)

map <- ggplot() +
  geom_polygon(
    data = land, aes(x, y, group = paste(id, piece), subgroup = hole),
    fill = "#dcdfe2", colour = "white", linewidth = 0.1
  ) +
  blue_scale +
  coord_quickmap() +
  theme_map +
  labs(title = paste("Hectares of primary forest converted to pulpwood,", my_first, "to", my_last))

if (my_place == "ID") {
  # Seen from far away a concession is only a dot, so draw circles
  map + geom_point(
    data = filter(totals, pulp > 0), alpha = 0.8,
    aes((west + east) / 2, (south + north) / 2, size = pulp, colour = class)
  ) +
    scale_size_area(max_size = 12, guide = "none") +
    scale_colour_manual(values = blues, drop = FALSE, name = NULL)
} else {
  map + draw_shapes(inner_join(read_shapes("concessions"), totals, by = "id"), fill = class)
}
