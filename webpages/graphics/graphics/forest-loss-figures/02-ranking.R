# Figure 2: the ranking
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "share"       # one of: views$view
my_level <- "kabupaten"   # "kabupaten" or "province"

its_province <- forest$province_id[match(my_place, forest$id)]

ranking <- forest |>
  filter(level == my_level, year == my_year) |>
  filter(my_level == "province" | its_province != "ID" | lost > 1000) |>
  filter(my_level == "province" | its_province == "ID" | province_id == its_province) |>
  slice_max(.data[[my_view]], n = 100, with_ties = FALSE)

# The figure shows the first 40. The whole list is in `ranking`.
ranking |>
  slice_head(n = 40) |>
  ggplot(aes(.data[[my_view]], fct_reorder(name, .data[[my_view]], .na_rm = FALSE))) +
  (if (my_view == "worst") geom_point(colour = blues[4]) else geom_col(fill = blues[4])) +
  scale_x_continuous(
    labels = if (my_view == "worst") waiver() else scales::label_comma()
  ) +
  labs(title = paste0(title_of(my_view), ", ", period_of(my_view, my_year)), x = NULL, y = NULL)
