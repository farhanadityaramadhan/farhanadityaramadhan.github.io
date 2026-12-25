# Figure 1: the map
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "share"       # one of: views$view
my_level <- "kabupaten"   # "kabupaten" or "province"

chosen <- forest |>
  filter(level == my_level, year == my_year) |>
  mutate(class = class_of(.data[[my_view]], my_view, my_level))

# A chosen province or kabupaten: show only that province
its_province <- forest$province_id[match(my_place, forest$id)]
if (my_level == "kabupaten" && its_province != "ID") {
  chosen <- filter(chosen, province_id == its_province)
}

shapes <- read_shapes(if (my_level == "kabupaten") "kabupaten" else "provinces") |>
  inner_join(chosen, by = "id")

ggplot() +
  draw_shapes(shapes, fill = class) +
  blue_scale +
  coord_quickmap() +
  labs(title = paste0(title_of(my_view), ", ", period_of(my_view, my_year))) +
  theme_map
