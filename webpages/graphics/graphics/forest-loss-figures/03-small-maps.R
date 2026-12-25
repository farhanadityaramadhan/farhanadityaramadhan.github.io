# Figure 3: one small map for every year. This one takes longer to draw than the others.
my_place <- "ID"          # Indonesia
my_view  <- "share"       # one of: views$view
my_level <- "kabupaten"   # "kabupaten" or "province"

chosen <- forest |>
  filter(level == my_level) |>
  mutate(class = class_of(.data[[my_view]], my_view, my_level))

its_province <- forest$province_id[match(my_place, forest$id)]
if (my_level == "kabupaten" && its_province != "ID") {
  chosen <- filter(chosen, province_id == its_province)
}

shapes <- read_shapes(if (my_level == "kabupaten") "kabupaten" else "provinces") |>
  inner_join(select(chosen, id, year, class), by = "id", relationship = "many-to-many")

ggplot() +
  draw_shapes(shapes, fill = class) +
  blue_scale +
  facet_wrap(~year, ncol = 5) +
  coord_quickmap() +
  labs(title = paste0(title_of(my_view), ", by the end of each year")) +
  theme_map
