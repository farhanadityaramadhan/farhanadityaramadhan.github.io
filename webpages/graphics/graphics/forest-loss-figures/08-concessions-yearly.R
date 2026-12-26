# Figure 8: pulpwood inside concessions, year by year
my_place <- "ID"          # Indonesia

concessions <- read_clean("concession_loss") |>
  left_join(read_clean("concessions"), by = "id")
# The concessions of a province, or those with land in a kabupaten. All of them for "ID".
if (my_place != "ID") {
  concessions <- filter(concessions, province_id == my_place | str_detect(kabupaten, my_place))
}

# For one concession, add for example: filter(name == "PT Mayawana Persada")
concessions |>
  summarise(pulp = sum(pulp), .by = year) |>
  ggplot(aes(factor(year), pulp)) +
  geom_col(fill = blues[2], width = 0.75) +
  scale_y_continuous(labels = scales::label_comma()) +
  labs(title = "Primary forest converted to pulpwood inside concessions", x = NULL, y = "Hectares")
