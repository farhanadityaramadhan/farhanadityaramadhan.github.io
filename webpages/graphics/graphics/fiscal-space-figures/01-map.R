# Figure 1: the map
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "own"         # Own-source revenue (PAD)
my_level <- "kabupaten"   # "island", "province", "government", or "kabupaten"
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025
my_unit  <- "percent"     # "percent" of revenue or spending, or "rupiah"

values <- budgets |>
  filter(year == my_year) |>
  transmute(place = id, class = class_of(
      shown_of(pick(everything()), my_view, my_level, my_unit, my_prices),
      my_view, my_level, my_unit, my_prices
    ))

shapes <- shapes_for(my_place, my_level) |>
  left_join(values, by = "place")

ggplot() +
  draw_shapes(shapes, fill = class) +
  blue_scale +
  coord_quickmap() +
  labs(title = paste0(shown_title(my_view, my_level, my_unit, my_prices), ", ", my_year)) +
  theme_map
