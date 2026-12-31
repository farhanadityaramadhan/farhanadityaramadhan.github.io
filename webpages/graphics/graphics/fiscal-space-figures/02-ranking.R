# Figure 2: the ranking
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "own"         # Own-source revenue (PAD)
my_level <- "kabupaten"   # "island", "province", "government", or "kabupaten"
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025
my_unit  <- "percent"     # "percent" of revenue or spending, or "rupiah"
my_group  <- "none"       # "none": one list, or "island": the first 20 of every island

ranking <- budgets |>
  filter(level == my_level, year == my_year) |>
  filter(my_level != "kabupaten" | province_id %in% provinces_of(my_place)) |>
  mutate(value = shown_of(pick(everything()), my_view, my_level, my_unit, my_prices)) |>
  mutate(island = provinces$island[match(province_id, provinces$id)]) |>
  select(id, name, island, value) |>
  slice_max(
    value, n = if (my_group == "island") 20 else 100, with_ties = FALSE, na_rm = TRUE,
    by = all_of(if (my_group == "island") "island")
  )

# One list shows the first 40. The whole list is in `ranking`.
ranking |>
  slice_head(n = if (my_group == "island") 200 else 40) |>
  ggplot(aes(value, fct_reorder(name, value))) +
  geom_col(fill = blues[4]) +
  scale_x_continuous(labels = scales::label_comma()) +
  (if (my_group == "island") facet_wrap(~island, scales = "free_y")) +
  labs(title = paste0(shown_title(my_view, my_level, my_unit, my_prices), ", ", my_year), x = NULL, y = NULL)
