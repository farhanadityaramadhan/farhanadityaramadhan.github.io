# Figure 5: one small map for every year. This one takes longer to draw than the others.
my_place <- "ID"          # Indonesia
my_view  <- "own"         # Own-source revenue (PAD)
my_level <- "kabupaten"   # "island", "province", "government", or "kabupaten"
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025
my_unit  <- "percent"     # "percent" of revenue or spending, or "rupiah"

values <- budgets |>
  transmute(
    place = id, year,
    class = class_of(
      shown_of(pick(everything()), my_view, my_level, my_unit, my_prices),
      my_view, my_level, my_unit, my_prices
    )
  ) |>
  complete(place, year)

shapes <- shapes_for(my_place, my_level) |>
  left_join(values, by = "place", relationship = "many-to-many")

ggplot() +
  draw_shapes(shapes, fill = class) +
  blue_scale +
  facet_wrap(~year, ncol = 6) +
  coord_quickmap() +
  labs(title = shown_title(my_view, my_level, my_unit, my_prices)) +
  theme_map
