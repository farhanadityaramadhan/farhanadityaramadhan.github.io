# Figure 7: the list of the concessions
my_place <- "ID"          # Indonesia
my_first <- 2015
my_last  <- 2024          # the same year twice shows only that year

concessions <- read_clean("concession_loss") |>
  left_join(read_clean("concessions"), by = "id")
# The concessions of a province, or those with land in a kabupaten. All of them for "ID".
if (my_place != "ID") {
  concessions <- filter(concessions, province_id == my_place | str_detect(kabupaten, my_place))
}

concession_list <- concessions |>
  filter(year >= my_first, year <= my_last) |>
  summarise(hectares = sum(pulp), .by = c(id, name)) |>
  arrange(desc(hectares), name)
print(concession_list, n = 30)
