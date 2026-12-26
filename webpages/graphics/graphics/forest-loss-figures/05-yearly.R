# Figure 5: year by year
my_place <- "ID"          # Indonesia
my_year  <- 2025
my_view  <- "share"       # one of: views$view

place <- filter(forest, id == my_place)

# What the bars are made of depends on the view
layers <- switch(
  my_view,
  share = transmute(place, year, Lost = share_of(loss, start)),
  left  = transmute(place, year, Left = left),
  palm  = transmute(place, year, `Industrial oil palm` = palm_ha),
  pulp  = transmute(place, year, Pulpwood = pulp_ha),
  co2   = transmute(
    place, year, `Clearing land` = clearing / 1e6, `Drained peat` = peat / 1e6,
    `Peat fires` = fires / 1e6 # only for Indonesia and provinces, 2015 to 2024
  ),
  pace  = ,
  worst = transmute(place, year, Lost = loss),
  transmute( # hectares lost, and what they were converted to
    place, year, `Industrial oil palm` = palm_ha, Pulpwood = replace_na(pulp_ha, 0),
    `Other or unknown (in 2025 also pulpwood)` = pmax(0, loss - `Industrial oil palm` - Pulpwood)
  )
) |>
  pivot_longer(-year, names_to = "part", values_to = "value", values_drop_na = TRUE) |>
  mutate(part = fct_rev(fct_inorder(part)))

# A colour means the same in every view: navy is the chosen year, or years
if (nlevels(layers$part) > 1) {
  colours <- set_names(blues[c(4, 2, 1)][seq_len(nlevels(layers$part))], rev(levels(layers$part)))
} else {
  chosen <- switch(
    my_view,
    pace  = (my_year - 4):my_year,
    worst = place$year[which.max(place$loss[place$year <= my_year])],
    my_year
  )
  before <- if (my_view == "pace") (my_year - 9):(my_year - 5)
  colours <- c(
    Chosen = blues[5], Before = blues[3], Other = switch(my_view, palm = blues[4], pulp = blues[2], blues[1])
  )
  layers <- layers |>
    mutate(part = case_when(year %in% chosen ~ "Chosen", year %in% before ~ "Before", .default = "Other"))
}

ggplot(layers, aes(year, value, fill = part)) +
  geom_col(width = 0.75) +
  scale_fill_manual(values = colours, name = NULL) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(
    title = paste("Year by year in", place$name[1]),
    x = NULL, y = switch(my_view, share = "Percent", co2 = "Million tonnes of CO2-equivalent", "Hectares")
  )
