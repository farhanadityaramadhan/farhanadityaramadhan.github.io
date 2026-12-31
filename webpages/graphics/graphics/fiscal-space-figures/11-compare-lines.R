# Figure 11: two places over the years
my_place   <- "ID"        # Indonesia
my_other   <- "ID-31"     # DKI Jakarta
my_measure <- "own"       # Own-source revenue (PAD)
my_mode    <- "each"      # each (every year), total (added up since 2008), or growth
my_prices  <- "nominal"   # "nominal": as in the data, or "real": in prices of 2025

two_lines <- budgets |>
  filter(id %in% c(my_place, my_other)) |>
  mutate(
    share = value_of(pick(everything()), my_measure), # as on the map
    real  = in_prices_of(.data[[my_measure]], year, 2025, my_prices) / 1000, # billion rupiah
    name  = fct_reorder(name, id != my_place)
  ) |>
  mutate(
    # A year without a usable number is not added up
    total  = if_else(is.na(real), NA, cumsum(coalesce(real, 0))),
    # From the first year with an amount above 0, as long as the years can be compared
    start  = min(year[coalesce(real, 0) > 0], Inf),
    growth = if_else(
      year < start | not_compared(id[1], start[1], year, side_of(my_measure)), NA,
      100 * (real / real[match(start, year)] - 1)
    ),
    .by = id
  )

is_amount <- is.na(whole_of(my_measure)) # all revenue, or all spending
two_lines$value <- switch(my_mode,
  each = if (is_amount) two_lines$real else two_lines$share,
  total = two_lines$total, growth = two_lines$growth
)
unit <- if (my_mode == "growth") "Growth since the first year, percent" else
  if (my_mode == "each" && !is_amount) title_of(my_measure) else
  paste("Billion rupiah,", if (my_prices == "real") "prices of 2025" else "nominal")

ggplot(two_lines, aes(year, value, colour = name)) +
  geom_line(linewidth = 1.2, na.rm = TRUE) +
  geom_point(size = 2, na.rm = TRUE) +
  scale_colour_manual(values = blues[c(5, 3)], name = NULL) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(title = name_of(my_measure), x = NULL, y = unit)
