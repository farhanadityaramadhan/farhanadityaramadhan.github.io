# Figure 12: one dot for each kabupaten or kota
my_year  <- 2025
my_view  <- "share"       # one of: views$view

up <- if (my_view == "lost") "share" else my_view # hectares lost are already on the other axis

forest |>
  filter(level == "kabupaten", year == my_year, lost > 1000) |>
  ggplot(aes(lost, .data[[up]])) +
  geom_point(colour = blues[3], size = 2, na.rm = TRUE) +
  scale_x_log10(labels = scales::label_comma()) +
  scale_y_continuous(labels = if (up == "worst") waiver() else scales::label_comma()) +
  labs(title = title_of(up), x = "Hectares lost since 2001", y = NULL)
