# Figure 10: two places over the years
my_place   <- "ID"        # Indonesia
my_other   <- "ID-14"     # Riau
my_measure <- "share"     # share, lost, left, replaced, palm, pulp, or co2
my_mode    <- "each"      # each (every year), total (added up since 2001), or growth

two_lines <- forest |>
  filter(id %in% c(my_place, my_other)) |>
  mutate(
    amount = switch(my_measure,
      left = left, palm = palm_ha, pulp = pulp_ha, replaced = palm_ha + pulp_ha,
      co2 = clearing + peat, loss
    ),
    # What the amount is a percentage of. NA means that it is not a percentage.
    whole  = switch(my_measure, share = start, replaced = , palm = , pulp = loss, NA),
    # Change: the average of five years, compared with the five years before
    before = mean_of(amount, 9, 5),
    growth = if_else(before >= 1, 100 * (mean_of(amount, 4, 0) / before - 1), NA),
    .by = id
  )

if (my_mode == "total" && my_measure != "left") {
  two_lines <- two_lines |>
    mutate(
      amount = cumsum(amount),
      whole  = if (my_measure == "share") whole else cumsum(whole), # there is one forest of 2001
      .by = id
    )
}

two_lines <- two_lines |>
  mutate(
    value = if (my_mode == "growth") growth
            else if (my_measure == "co2") amount / 1e6 # million tonnes of CO2-equivalent
            else if (my_measure %in% c("lost", "left")) amount
            else 100 * amount / whole,
    name  = fct_reorder(name, id != my_place)
  )

ggplot(two_lines, aes(year, value, colour = name)) +
  geom_line(linewidth = 1.2, na.rm = TRUE) +
  geom_point(size = 2, na.rm = TRUE) +
  scale_colour_manual(values = blues[c(5, 3)], name = NULL) +
  scale_y_continuous(labels = scales::label_comma()) +
  # Growth from almost nothing can be thousands of percent, so the axis stops at 300
  coord_cartesian(ylim = if (my_mode == "growth") c(-100, min(300, max(two_lines$value, 0, na.rm = TRUE)))) +
  labs(title = paste0(my_measure, ", ", my_mode), x = NULL, y = NULL)
