# Figure 4: five years at a time
my_place <- "ID"          # Indonesia
my_view  <- "share"       # one of: views$view

its_province <- forest$province_id[match(my_place, forest$id)]
periods <- c("2001 to 2005", "2006 to 2010", "2011 to 2015", "2016 to 2020", "2021 to 2025")

# The island groups of Indonesia, or the kabupaten and kota of a province
areas <- forest |>
  filter(
    if (its_province == "ID") level == "province"
    else level == "kabupaten" & province_id == its_province
  ) |>
  mutate(
    part  = if (its_province == "ID") island else name,
    value = switch(
      my_view,
      palm = palm_ha, pulp = pulp_ha, replaced = palm_ha + pulp_ha, co2 = clearing + peat, loss
    )
  ) |>
  filter(!is.na(value)) # pulpwood is known until 2024

# For oil palm and pulpwood: which part of the forest that a place lost. For the other views:
# which part of the total of Indonesia, or of the province, was in each place.
is_rate <- my_view %in% c("palm", "pulp", "replaced")

five_years <- areas |>
  mutate(part = "All together") |>
  bind_rows(areas) |>
  mutate(period = periods[(year - 2001) %/% 5 + 1]) |>
  summarise(value = sum(value), loss = sum(loss), .by = c(part, period)) |>
  mutate(
    percent = share_of(value, if (is_rate) loss else value[part == "All together"]),
    .by = period
  ) |>
  mutate(part = fct_reorder(part, value, sum))

ggplot(five_years, aes(period, part, fill = percent)) +
  geom_tile(colour = "white", linewidth = 1) +
  geom_text(aes(label = paste0(round(percent, 1), "%")), size = 3) +
  scale_fill_gradient(low = "#f3f6f9", high = "#66aad6", limits = c(0, 100), guide = "none") +
  scale_x_discrete(position = "top") +
  labs(
    title = if (is_rate) title_of(my_view) else "Share of the total, five years at a time",
    x = NULL, y = NULL
  )
