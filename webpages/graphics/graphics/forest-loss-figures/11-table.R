# Figure 11: the table of every kabupaten and kota
my_year  <- 2025
my_view  <- "share"       # one of: views$view

all_kabupaten <- forest |>
  filter(level == "kabupaten", year == my_year, lost > 1000) |>
  left_join(distinct(provinces, province_id = id, province = name), by = "province_id") |>
  select(name, province, share, start, lost, left, palm, pulp, co2, pace, worst, replaced) |>
  arrange(desc(.data[[my_view]]))
print(all_kabupaten, n = 30)
