# Run this once, before the code of any figure. It reads the clean data from GitHub and
# calculates every number on the page.

library(tidyverse)
library(jsonlite)

folder <- paste0(
  "https://raw.githubusercontent.com/farhanadityaramadhan/",
  "farhanadityaramadhan.github.io/main/data/public/forest-loss/"
)
read_clean <- function(name) read_csv(paste0(folder, name, ".csv"), show_col_types = FALSE)

# --- One table with Indonesia, 38 provinces, and 514 kabupaten and kota, for every year ---

provinces <- read_clean("provinces") |>
  select(id, name = province, island, year, start, loss, palm_ha = palm, pulp_ha = pulp,
         clearing = co2_clearing, peat = co2_peat, fires = co2_fires) |> # fires: 2015 to 2024
  mutate(level = "province", province_id = id)

kabupaten <- read_clean("districts") |>
  select(id, province_id, name = district, year, start, loss, palm_ha = palm, pulp_ha = pulp,
         clearing = co2_clearing, peat = co2_peat) |>
  mutate(level = "kabupaten", clearing = clearing * 1000, peat = peat * 1000) # to tonnes

indonesia <- provinces |>
  summarise(across(c(start, loss, palm_ha, pulp_ha, clearing, peat, fires), sum), .by = year) |>
  mutate(level = "country", id = "ID", province_id = "ID", name = "Indonesia")

share_of <- function(part, whole) replace_na(100 * part / whole, 0) # 0 of 0 counts as 0
mean_of  <- function(x, first, last) { # the average of some earlier years, for each year
  map_dbl(seq_along(x), \(i) if (i > first) mean(x[(i - first):(i - last)]) else NA)
}

forest <- bind_rows(indonesia, provinces, kabupaten) |>
  arrange(id, year) |>
  mutate(
    lost      = cumsum(loss),                         # hectares lost since 2001
    left      = pmax(0, start - lost),                # hectares still standing
    share     = share_of(lost, start),                # percent of the forest of 2001
    # Pulpwood is known until 2024, so its share stops there
    lost_2024 = cumsum(if_else(year <= 2024, loss, 0)),
    palm_2024 = cumsum(if_else(year <= 2024, palm_ha, 0)),
    pulp_sum  = cumsum(replace_na(pulp_ha, 0)),
    palm      = share_of(cumsum(palm_ha), lost),      # percent of the lost forest
    pulp      = share_of(pulp_sum, lost_2024),
    replaced  = share_of(palm_2024 + pulp_sum, lost_2024),
    co2       = cumsum(clearing + peat) / 1e6,        # million tonnes of CO2-equivalent
    # The average loss a year in the last five years, and in the five years before
    now       = mean_of(loss, 4, 0),
    before    = mean_of(loss, 9, 5),
    pace      = now - before,
    worst     = if_else(lost > 0, year[match(cummax(loss), loss)], NA),
    .by = id
  )

# --- What the figures can show: a title, and where each of the five blues begins ---
# Every place has a code. To find one: distinct(forest, id, name, level)

views <- tribble(
  ~view,      ~title,                                                    ~province,                    ~kabupaten,
  "share",    "Share of primary forest lost, percent",                           c(0, 5, 10, 20, 40),          c(0, 5, 10, 20, 40),
  "lost",     "Hectares of primary forest lost",                                 c(0, 5e4, 2e5, 5e5, 1e6),     c(0, 1e3, 1e4, 5e4, 1.5e5),
  "left",     "Hectares of primary forest left",                                 c(0, 5e5, 2e6, 5e6, 7e6),     c(0, 1e4, 1e5, 3e5, 1e6),
  "pace",     "Change in the average yearly loss, in hectares",                          c(-Inf, -5e3, -500, 500, 5e3), c(-Inf, -1e3, -100, 100, 1e3),
  "replaced", "Lost forest converted to industrial oil palm or pulpwood, percent",   c(0, 5, 15, 30, 50),          c(0, 5, 15, 30, 50),
  "palm",     "Lost forest converted to industrial oil palm, percent",               c(0, 5, 10, 20, 30),          c(0, 5, 10, 20, 30),
  "pulp",     "Lost forest converted to pulpwood, percent",               c(0, 1, 5, 10, 20),           c(0, 1, 5, 10, 20),
  "co2",      "Emissions from industrial oil palm, million tonnes of CO2-equivalent",                       c(0, 10, 100, 300, 700),      c(0, 0.1, 1, 10, 50),
  "worst",    "Year with the most forest loss",                          c(2001, 2006, 2011, 2016, 2021), c(2001, 2006, 2011, 2016, 2021)
)
title_of  <- function(view) views$title[views$view == view]
# Most numbers are added up since 2001, so a title says "2001 to 2025"
period_of <- function(view, year) {
  if (view %in% c("left", "pace", "worst")) return(paste("by", year))
  if (view %in% c("replaced", "pulp")) year <- min(year, 2024) # pulpwood stops in 2024
  if (year == 2001) "in 2001" else paste("2001 to", year)
}
limits_of <- function(view, level) views[[level]][[which(views$view == view)]]

# Puts a value in one of the five classes, such as "10 to 20"
class_of <- function(value, view, level) {
  limits <- limits_of(view, level)
  number <- format(limits, big.mark = ",", trim = TRUE, scientific = FALSE, drop0trailing = TRUE)
  labels <- c(paste(number[1:4], "to", number[2:5]), paste(number[5], "or more"))
  if (view == "pace") labels[1] <- paste("below", number[2])
  if (view == "worst") labels <- c(paste(limits[1:4], "to", limits[1:4] + 4), "2021 or later")
  factor(labels[findInterval(value, limits)], levels = labels)
}

# --- Maps, colours, and style ---

blues <- c("#cfe0ee", "#94c0e0", "#4596cf", "#0071bc", "#003366")
grey  <- "#e6e6e6"

# Reads a map file as a table of points. `hole` tells the outline and the holes apart.
read_shapes <- function(name) {
  read_json(paste0(folder, name, ".geojson"))$features |>
    map(\(area) {
      imap(area$geometry$coordinates, \(polygon, piece) {
        imap(polygon, \(ring, hole) {
          tibble(x = map_dbl(ring, 1), y = map_dbl(ring, 2), piece = piece, hole = hole)
        })
      }) |>
        list_flatten() |>
        list_rbind() |>
        mutate(id = area$id)
    }) |>
    list_rbind()
}

draw_shapes <- function(shapes, ...) {
  geom_polygon(
    data = shapes, aes(x, y, group = paste(id, piece), subgroup = hole, ...),
    colour = "white", linewidth = 0.1
  )
}

blue_scale <- scale_fill_manual(values = blues, drop = FALSE, na.value = grey, name = NULL)

theme_set(
  theme_minimal(base_size = 12) +
    theme(
      plot.title = element_text(face = "bold", colour = "#003366"),
      plot.title.position = "plot",
      panel.grid.minor = element_blank(),
      panel.grid.major.x = element_blank(),
      legend.position = "top", legend.justification = "left"
    )
)
theme_map <- theme_void() +
  theme(plot.title = element_text(face = "bold", colour = "#003366"), legend.position = "bottom")
