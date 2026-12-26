# Reads the raw Trase files and writes the small files the forest page uses.
# Run from the project folder: source("data/public/forest-loss/clean.R")

library(tidyverse)
library(jsonlite)

raw    <- "data/private/forest-loss/spatial-metrics-indonesia-"
output <- "data/public/forest-loss/"

# Every Trase file has the same columns, with the numbers in the last one
read_numbers <- function(file, name) {
  read_csv(paste0(raw, file, ".csv"), show_col_types = FALSE) |>
    select(year, id = region_trase_id, {{ name }} := last_col())
}

read_regions <- function(file) {
  read_csv(paste0(raw, file, ".csv"), show_col_types = FALSE) |>
    distinct(id = region_trase_id, region, parent = parent_region_trase_id)
}

# The loss, what replaced the forest, and the greenhouse gases of company oil palm, for one
# level: "province" or "kabupaten". Pulpwood is only known until 2024.
read_level <- function(level) {
  list(
    read_numbers(paste0("territorial_deforestation_", level), loss),
    read_numbers(paste0("palm-oil-palm_oil_deforestation_annual_", level), palm),
    read_numbers(paste0("wood-pulp-annual_woodpulp_deforestation_", level), pulp),
    read_numbers(paste0("palm-oil-gross_emission_luc_co2_", level), co2_clearing),
    read_numbers(paste0("palm-oil-emission_subsidence_co2_", level), co2_peat)
  ) |>
    reduce(left_join, by = c("year", "id")) |>
    left_join(read_regions(paste0("territorial_deforestation_", level)), by = "id") |>
    arrange(id, year)
}

# Peat fires, from 2015 to 2024. Trase also has them per kabupaten, but the page only shows
# provinces.
fires     <- read_numbers("palm-oil-emission_burned_peat_co2_province", co2_fires)
provinces <- read_level("province") |> left_join(fires, by = c("year", "id"))
districts <- read_level("kabupaten")

# --- Forest at the start of each year ---

province_forest <- read_numbers("remaining_forest_province", forest)
islands <- read_csv(paste0(raw, "remaining_forest_province.csv"), show_col_types = FALSE) |>
  distinct(id = region_trase_id, island = parent_region)

# For kabupaten it is inside the map file, with one column per year
district_map <- read_json(paste0(raw, "remaining_forest_kabupaten.geojson"))
district_forest <- district_map$features |>
  map("properties") |>
  map(\(district) {
    numbers <- keep_at(district, \(name) startsWith(name, "natural_forest_hectares_"))
    tibble(
      id     = paste0("ID-", district$kabupaten_geocode),
      year   = parse_number(names(numbers)),
      forest = as.numeric(unlist(numbers))
    )
  }) |>
  list_rbind()

# --- Checks ---

# 1. Nothing is missing: 38 provinces and 514 kabupaten and kota, in every year
all_years <- n_distinct(provinces$year)
stopifnot(
  nrow(provinces) == 38 * all_years,
  nrow(districts) == 514 * all_years,
  setequal(districts$id, district_forest$id)
)

# 2. The forest at the start of a year is last year's forest minus last year's loss
follows <- function(numbers, forest) {
  gap <- inner_join(numbers, forest, by = c("year", "id")) |>
    arrange(id, year) |>
    mutate(gap = lag(forest) - lag(loss) - forest, .by = id) |>
    pull(gap)
  max(abs(gap), na.rm = TRUE) < 1 # hectare
}
stopifnot(follows(provinces, province_forest), follows(districts, district_forest))

# 3. The kabupaten and kota add up to their province
measures <- c("loss", "palm", "pulp", "co2_clearing", "co2_peat")
added_up <- districts |>
  summarise(across(all_of(measures), sum), .by = c(year, parent)) |>
  inner_join(provinces, by = c("year", "parent" = "id"), suffix = c("", "_province"))
adds_up <- function(name) {
  gap <- added_up[[name]] - added_up[[paste0(name, "_province")]]
  max(abs(gap), na.rm = TRUE) < 1
}
stopifnot(nrow(added_up) == nrow(provinces), map_lgl(measures, adds_up))

# 4. Oil palm and pulpwood together never take more forest than was lost. This looks at all
#    years together, because in two single years a kabupaten has slightly more oil palm.
never_exceeds_loss <- function(numbers) {
  numbers |>
    summarise(ok = sum(palm) + sum(pulp, na.rm = TRUE) <= sum(loss) + 1, .by = id) |>
    pull(ok)
}
stopifnot(never_exceeds_loss(provinces), never_exceeds_loss(districts))

# --- Save the numbers ---

tidy_name <- function(name) {
  str_to_title(name) |>
    str_replace("Dki Jakarta|Daerah Khusus Ibukota Jakarta", "DKI Jakarta") |>
    str_replace("Daerah Istimewa Yogyakarta", "DI Yogyakarta") |>
    str_replace("Kota Administrasi ", "Kota ")
}
at_start <- function(forest) {
  forest |>
    filter(year == min(year)) |>
    select(id, start = forest)
}

provinces |>
  left_join(islands, by = "id") |>
  left_join(at_start(province_forest), by = "id") |>
  mutate(
    forest_left = start - cumsum(loss),
    share_lost  = 100 * (1 - forest_left / start),
    .by = id
  ) |>
  mutate(
    province = tidy_name(region),
    island   = str_replace(str_to_title(island), "^Nusa Tenggara$", "Bali and Nusa Tenggara"),
    across(c(start, loss, forest_left, palm, pulp, share_lost), \(x) round(x, 2)),
    across(starts_with("co2"), round)
  ) |>
  select(
    id, province, island, year, start, loss, forest_left, palm, pulp, share_lost,
    co2_clearing, co2_peat, co2_fires
  ) |>
  write_csv(paste0(output, "provinces.csv"))

districts |>
  left_join(at_start(district_forest), by = "id") |>
  mutate(
    district = tidy_name(region),
    across(starts_with("co2"), \(x) x / 1000), # thousand tonnes, to keep the file small
    across(c(start, all_of(measures)), \(x) round(x, 2))
  ) |>
  select(id, province_id = parent, district, year, start, all_of(measures)) |>
  write_csv(paste0(output, "districts.csv"))

# --- Save the maps ---

# plotly fills the inside of an outline only if its points run clockwise, and of a hole only
# if they run the other way. The files mix both, so turn the ones that run the wrong way.
turn_ring <- function(ring, clockwise, digits) {
  x <- round(map_dbl(ring, 1), digits)
  y <- round(map_dbl(ring, 2), digits)
  area <- sum(x * lead(y, default = y[1]) - lead(x, default = x[1]) * y) / 2
  if (abs(area) < 1e-6) return(NULL) # a dot too small to see
  is_clockwise <- area < 0
  if (is_clockwise == clockwise) ring else rev(ring)
}
turn_polygon <- function(polygon, digits) {
  outline <- turn_ring(polygon[[1]], clockwise = TRUE, digits)
  if (is.null(outline)) return(NULL)
  holes <- map(polygon[-1], \(hole) turn_ring(hole, clockwise = FALSE, digits))
  c(list(outline), compact(holes))
}

# Keeps only the shape and the code of each area
save_map <- function(map, code, file, digits) {
  map$features <- map$features |>
    discard(\(feature) is.null(feature$geometry)) |>
    map(\(feature) {
      polygons <- map(feature$geometry$coordinates, \(polygon) turn_polygon(polygon, digits))
      list(
        type       = "Feature",
        id         = paste0("ID-", feature$properties[[code]]),
        properties = setNames(list(), character()),
        geometry   = list(type = "MultiPolygon", coordinates = compact(polygons))
      )
    })
  write_json(map, paste0(output, file), auto_unbox = TRUE, digits = digits)
  map$features
}

province_shapes <- read_json(paste0(raw, "remaining_forest_province.geojson")) |>
  save_map("province_geocode", "provinces.geojson", digits = 4)
district_shapes <- save_map(district_map, "kabupaten_geocode", "kabupaten.geojson", digits = 3)

# Kepulauan Seribu is the only place without a shape
stopifnot(
  setequal(map_chr(province_shapes, "id"), provinces$id),
  setdiff(districts$id, map_chr(district_shapes, "id")) == "ID-3101"
)

# --- Pulpwood inside concessions, 2015 to 2024 ---

# A concession is land the government allows a company to use. Keep the ones where forest was
# lost to pulpwood.
concession_file <- "wood-pulp-annual_woodpulp_deforestation_wood-pulp-concession"
concession_loss <- read_numbers(concession_file, pulp) |>
  filter(sum(pulp) > 0, .by = id) |>
  arrange(id, year)

# The map file repeats each concession, because some borders changed a little over the years.
# Keep the last shape of each.
concession_map <- read_json(paste0(raw, concession_file, ".geojson"))
concession_ids <- map_chr(
  concession_map$features,
  \(feature) paste0("ID-", feature$properties$wood_pulp_concession_geocode)
)
has_shape <- map_lgl(concession_map$features, \(feature) !is.null(feature$geometry))
wanted    <- concession_ids %in% concession_loss$id & has_shape
concession_map$features <-
  concession_map$features[wanted & !duplicated(paste(concession_ids, wanted), fromLast = TRUE)]
concession_shapes <- save_map(
  concession_map, "wood_pulp_concession_geocode", "concessions.geojson", digits = 3
)

# Is each point inside the shape? Counts how many borders lie to the right of the point: an
# odd number means inside. Holes work too, because they add one more border.
is_inside <- function(x, y, polygons) {
  crossings <- numeric(length(x))
  for (ring in list_flatten(polygons)) {
    x1 <- map_dbl(ring, 1)
    y1 <- map_dbl(ring, 2)
    x2 <- lead(x1, default = x1[1])
    y2 <- lead(y1, default = y1[1])
    for (i in which(y1 != y2)) {
      crosses   <- (y1[i] > y) != (y2[i] > y)
      border    <- x1[i] + (y - y1[i]) * (x2[i] - x1[i]) / (y2[i] - y1[i])
      crossings <- crossings + (crosses & x < border)
    }
  }
  crossings %% 2 == 1
}

box_of <- function(feature) {
  points <- matrix(unlist(feature$geometry$coordinates), nrow = 2) # longitude, latitude
  tibble(
    id = feature$id,
    west = min(points[1, ]), east = max(points[1, ]),
    south = min(points[2, ]), north = max(points[2, ])
  )
}
district_boxes <- map(district_shapes, box_of) |> list_rbind()

# Where a concession lies: spread 40 by 40 points over it, and count how many of the points
# inside the concession fall in each kabupaten
places_of <- function(concession) {
  box  <- box_of(concession)
  grid <- expand_grid(
    x = seq(box$west, box$east, length.out = 40),
    y = seq(box$south, box$north, length.out = 40)
  ) |>
    filter(is_inside(x, y, concession$geometry$coordinates))
  near <- with(
    district_boxes,
    west <= box$east & east >= box$west & south <= box$north & north >= box$south
  )
  map(district_shapes[near], \(district) {
    share <- mean(is_inside(grid$x, grid$y, district$geometry$coordinates))
    tibble(id = concession$id, kabupaten = district$id, share)
  }) |>
    list_rbind()
}
concession_places <- map(concession_shapes, places_of) |>
  list_rbind() |>
  left_join(distinct(districts, kabupaten = id, province_id = parent), by = "kabupaten")

# The province is the one that holds most of the land. Trase still lists three concessions in
# Papua Selatan under Papua Barat. A kabupaten counts when it holds at least 5% of the land.
concession_provinces <- concession_places |>
  summarise(share = sum(share), .by = c(id, province_id)) |>
  slice_max(share, by = id, with_ties = FALSE) |>
  select(id, province_id)
concession_kabupaten <- concession_places |>
  filter(share >= 0.05) |>
  arrange(desc(share)) |>
  summarise(kabupaten = paste(kabupaten, collapse = " "), .by = id)

company_name <- function(name) {
  str_to_title(name) |>
    str_replace("^Pt ", "PT ") |>
    str_replace("\\(Sk ", "(SK ") |>
    str_replace("Itci", "ITCI") |>
    str_replace_all("\\bIii\\b|\\bIi\\b", toupper)
}
concessions <- read_regions(concession_file) |>
  semi_join(concession_loss, by = "id") |>
  left_join(concession_provinces, by = "id") |>
  left_join(concession_kabupaten, by = "id") |>
  left_join(list_rbind(map(concession_shapes, box_of)), by = "id") |>
  mutate(name = company_name(region))

moved <- concessions |> filter(parent != province_id) |> pull(name)
by_province <- concession_loss |>
  left_join(concessions, by = "id") |>
  summarise(inside = sum(pulp), .by = c(year, province_id)) |>
  left_join(provinces, by = c("year", "province_id" = "id"))
stopifnot(
  # Every concession has a shape, a province, and at least one kabupaten
  !anyNA(concessions),
  # Only the three concessions in Papua change province
  length(moved) == 3, all(concessions$province_id[concessions$name %in% moved] == "ID-93"),
  # Concessions never have more pulpwood than their whole province
  by_province$inside <= by_province$pulp + 1
)

concessions |>
  select(id, name, province_id, kabupaten, west, east, south, north) |>
  write_csv(paste0(output, "concessions.csv"))
write_csv(concession_loss, paste0(output, "concession_loss.csv"))

# --- Boxes around the provinces, for zooming in ---

map(province_shapes, box_of) |>
  list_rbind() |>
  write_csv(paste0(output, "province_boxes.csv"))
