# Run this once, before the code of any figure. It reads the clean data from GitHub and
# calculates every number on the page.

library(tidyverse)
library(jsonlite)

github <- paste0(
  "https://raw.githubusercontent.com/farhanadityaramadhan/",
  "farhanadityaramadhan.github.io/main/data/public/"
)
read_clean <- function(name, folder = "local-budgets") {
  read_csv(paste0(github, folder, "/", name, ".csv"), show_col_types = FALSE)
}

# --- One table with every place and year ---
# Numbers that do not fit other years or other reports are empty here. They are in left-out.csv:
# read_clean("left-out")
# Indonesia, 7 islands and island groups, 38 whole provinces, their 38 provincial governments only,
# and 508 kabupaten and kota. A whole province adds up the provincial government and all its
# kabupaten and kota, and money they pay each other counts once, as far as the files show it. All
# amounts are in million rupiah.

# The name of every number, and where its colours begin. The files that start with "more" have the
# kinds of taxes and fees, education and health by type, cash and debts, and spending by June.
numbers <- bind_rows(read_clean("numbers"), read_clean("more-numbers"))
prices  <- read_clean("prices")  # consumer prices, 2025 = 100

kabupaten <- read_clean("districts", "forest-loss") |>
  distinct(id, province_id, name = district)
provinces <- read_clean("provinces", "forest-loss") |>
  distinct(id, name = province, island)

# An island group has an id such as "island-jawa"
island_id <- function(island) paste0("island-", str_replace_all(str_to_lower(island), " ", "-"))

add_up <- function(data, keys) rowSums(select(data, all_of(keys)), na.rm = TRUE)
purposes <- filter(numbers, part == "purpose")$key

budgets <- bind_rows(
  read_clean("budgets") |>
    left_join(read_clean("more-budgets"), by = c("id", "year")) |>
    inner_join(kabupaten, by = "id") |>
    left_join(read_clean("purposes"), by = c("id", "year")) |>
    mutate(level = "kabupaten"),
  # "ID-11" is Aceh with all its governments, "ID-11-only" is its provincial government alone
  read_clean("budgets") |>
    left_join(read_clean("more-budgets"), by = c("id", "year")) |>
    inner_join(select(provinces, id, name), by = "id") |>
    left_join(read_clean("purposes"), by = c("id", "year")) |>
    mutate(
      province_id = id, id = paste0(id, "-only"),
      name = paste("Provincial government of", name), level = "government"
    ),
  read_clean("combined") |>
    left_join(read_clean("more-combined"), by = c("id", "year")) |>
    left_join(
      bind_rows(
        select(provinces, id, name),
        transmute(distinct(provinces, island), id = island_id(island), name = island)
      ),
      by = "id"
    ) |>
    mutate(
      name = coalesce(name, "Indonesia"), province_id = id,
      level = case_when(id == "ID" ~ "country", str_starts(id, "island") ~ "island", .default = "province")
    )
) |>
  # Seven functions by type of spending. The columns of education and health are already there.
  left_join(read_clean("more-functions"), by = c("id", "year"))
budgets <- budgets |>
  mutate(
    # The groups of rows. Unknown numbers stay empty (NA).
    own      = add_up(budgets, c("taxes", "fees", "companies", "other_own")),
    central  = add_up(budgets, c("centre", "shared_revenue", "general_grant", "special_grant", "autonomy")),
    regions  = add_up(budgets, c("from_regions", "region_share", "region_aid")),
    others   = add_up(budgets, c("grants_received", "emergency_aid", "other_income")),
    passed   = add_up(budgets, c("share_passed_on", "aid_passed_on")),
    help     = add_up(budgets, c("grants", "social", "subsidies")),
    rest     = add_up(budgets, c("interest", "unexpected", "other_spending")),
    income   = own + central + regions + others,
    spending = staff + goods + capital + passed + help + rest,
    across(c(own, central, regions, others, income), \(x) if_else(is.na(taxes), NA, x)),
    across(c(passed, help, rest, spending), \(x) if_else(is.na(staff), NA, x)),
    result = income - spending, # the surplus or deficit of the year
    # `unsure` is housing and environment together, where the file of 2017 may have swapped them
    purposes = na_if(add_up(budgets, c(purposes, "unsure")), 0),
    # The files of 2008 and 2009 mix up financial and social assistance. All spending is right, but
    # these rows and groups are only known from 2010.
    across(c(aid_passed_on, social, passed, help), \(x) if_else(year < 2010, NA, x))
  ) |>
  # A row for every year, also when a place has no numbers
  complete(nesting(id, name, level, province_id), year) |>
  # Papua is a province and an island group, and Gorontalo a province and a kabupaten
  mutate(name = case_when(
    level == "island" & name %in% provinces$name ~ paste(name, "(island group)"),
    level == "province" & name %in% c(kabupaten$name, provinces$island) ~ paste(name, "(province)"),
    .default = name
  )) |>
  arrange(id, year)

# --- What the figures can show ---
# To see every number: select(numbers, key, name, official, about)
# To find the code of a place: distinct(budgets, id, name, level)

side_of <- function(key) if_else(key == "spending" | whole_of(key) %in% c("spending", "purposes"), "spending", "income")
name_of <- function(key) numbers$name[match(key, numbers$key)]
whole_of <- function(key) numbers$of[match(key, numbers$key)] # income (= revenue), spending, or purposes

# The number of the map: how large something is compared with all revenue or spending, in percent.
# All revenue and all spending themselves are in trillion rupiah, in prices of 2025 or nominal.
value_of <- function(data, key, my_prices = "nominal") {
  whole <- whole_of(key)
  if (is.na(whole)) in_prices_of(data[[key]], data$year, 2025, my_prices) / 1e6
  else 100 * data[[key]] / data[[whole]]
}
# The same as an amount: in trillion rupiah, or in billion when most amounts are smaller. The
# colours begin where 40, 60, 80, and 93 percent of all amounts above zero lie below.
amount_limits <- function(key, level, my_prices) {
  data    <- budgets[budgets$level == level, ]
  amounts <- in_prices_of(data[[key]], data$year, 2025, my_prices) / 1000 # billion rupiah
  limits  <- quantile(amounts[amounts > 0], c(0.4, 0.6, 0.8, 0.93), na.rm = TRUE, names = FALSE)
  size    <- 10^floor(log10(limits))
  limits  <- signif(pmax(1, floor(2 * limits / size + 0.5) / 2) * size, 2)
  for (i in 2:4) if (limits[i] <= limits[i - 1]) limits[i] <- signif(1.5 * limits[i - 1], 2)
  limits
}
# What the maps and the ranking show. `unit` is "percent" or "rupiah".
shown_of <- function(data, key, level, unit, my_prices) {
  if (unit == "percent" || is.na(whole_of(key))) return(value_of(data, key, my_prices))
  scale <- if (amount_limits(key, level, my_prices)[3] >= 1000) 1e6 else 1e3
  in_prices_of(data[[key]], data$year, 2025, my_prices) / scale
}
shown_title <- function(key, level, unit, my_prices) {
  prices <- if (my_prices == "real") " (prices of 2025)"
  if (is.na(whole_of(key))) return(paste0(title_of(key), prices))
  if (unit == "percent") return(title_of(key))
  is_large <- amount_limits(key, level, my_prices)[3] >= 1000
  paste0(name_of(key), if (is_large) ", trillion rupiah" else ", billion rupiah", prices)
}
title_of <- function(key) {
  whole <- c(
    purposes = "spending", spending = "spending", income = "revenue", taxes_all = "local taxes",
    fees_all = "local fees", education_all = "education spending", health_all = "health spending",
    balance_income = "revenue", half_staff_year = "personnel spending of the year",
    half_goods_year = "spending on goods and services of the year",
    half_capital_year = "capital spending of the year"
  )[whole_of(key)]
  # The kinds of spending of the seven other functions, such as "spending on economic affairs"
  if (numbers$part[match(key, numbers$key)] == "task") {
    whole <- paste("spending on", str_to_lower(str_replace(numbers$group[match(key, numbers$key)], ", ", " and ")))
  }
  if (is.na(whole)) paste0(name_of(key), ", trillion rupiah")
  else paste0(name_of(key), ", percent of all ", whole)
}
# An amount in the prices of another year. With my_prices <- "nominal" it stays as it is.
in_prices_of <- function(amount, year, other, my_prices = "nominal") {
  if (my_prices == "nominal") return(amount)
  amount * prices$index[match(other, prices$year)] / prices$index[match(year, prices$year)]
}

# Puts a value in one of the five classes, such as "10 to 20"
class_of <- function(value, key, level, unit = "percent", my_prices = "nominal") {
  limits <- unlist(select(filter(numbers, .data$key == .env$key), starts_with("limits")))
  if (unit == "rupiah" && !is.na(whole_of(key))) {
    limits <- amount_limits(key, level, my_prices)
    if (limits[3] >= 1000) limits <- limits / 1000
  }
  if (is.na(whole_of(key))) {
    limits <- switch(level, province = c(5, 10, 20, 50), government = c(2, 4, 8, 20),
      island = c(25, 50, 100, 250), limits)
  }
  text   <- format(limits, trim = TRUE, drop0trailing = TRUE, scientific = FALSE)
  labels <- c(
    paste("below", text[1]), paste(text[1:3], "to", text[2:4]), paste(text[4], "or more")
  )
  class <- labels[findInterval(value, limits) + 1]
  # Places that get or pay nothing have a colour of their own
  if (!key %in% c("result", "bills_minus_cash")) class[value %in% 0] <- "exactly 0"
  factor(class, levels = c(labels, "exactly 0"))
}

# --- Maps, colours, and style ---

blues <- c("#cfe0ee", "#94c0e0", "#4596cf", "#0071bc", "#003366")
grey  <- "#e6e6e6"

# Reads a map file as a table of points. `hole` tells the outline and the holes apart.
read_shapes <- function(name) {
  read_json(paste0(github, "forest-loss/", name, ".geojson"))$features |>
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

# Two years are not compared when the borders of a province changed in between, or when its
# provincial government has no numbers in one of them. After the year below, the area is another.
border_change <- c(
  "ID-91" = 2022, "ID-92" = 2022, "ID-93" = 2022, "ID-94" = 2022, "ID-95" = 2022, "ID-96" = 2022,
  "ID-64" = 2013, "ID-65" = 2013
)
not_compared <- function(place, from, year, side = "income") { # or "spending"
  until    <- border_change[str_remove(place, "-only")]
  is_split <- !is.na(until) & from <= until & year > until
  is_whole <- str_detect(place, "^ID-[0-9]{2}$") & place != "ID-31"
  has <- function(year) {
    !is.na(budgets[[side]][match(paste(paste0(place, "-only"), year), paste(budgets$id, budgets$year))])
  }
  unname(is_split | (is_whole & has(from) != has(year)))
}

# The provinces that belong to a place: all of them for Indonesia, some for an island, or one
provinces_of <- function(place) {
  home <- budgets$province_id[match(place, budgets$id)]
  if (home == "ID") provinces$id
  else if (str_starts(home, "island")) provinces$id[island_id(provinces$island) == home]
  else home
}

# The shapes of a map, with what they show. The six parts of Jakarta have no budget of their own,
# so they get the numbers of DKI Jakarta.
shapes_for <- function(place, level) {
  if (level == "island") {
    return(mutate(read_shapes("provinces"), place = island_id(provinces$island[match(id, provinces$id)])))
  }
  if (level == "province") return(mutate(read_shapes("provinces"), place = id))
  if (level == "government") return(mutate(read_shapes("provinces"), place = paste0(id, "-only")))
  read_shapes("kabupaten") |>
    mutate(place = if_else(str_starts(id, "ID-31"), "ID-31", id)) |>
    filter(str_sub(id, 1, 5) %in% provinces_of(!!place))
}
draw_shapes <- function(shapes, ...) {
  geom_polygon(
    data = shapes, aes(x, y, group = paste(id, piece), subgroup = hole, ...),
    colour = "white", linewidth = 0.1
  )
}
blue_scale <- scale_fill_manual(
  values = c(blues, "#f3ead2"), drop = FALSE, na.value = grey, na.translate = FALSE, name = NULL
)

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

# --- Figures that are drawn in the same way ---

# Some files do not have every year. Then a figure takes the nearest year, like the page does.
nearest_year <- function(key, my_year) {
  known <- as.integer(str_split_1(as.character(numbers$years[match(key, numbers$key)]), " "))
  year  <- known[which.min(abs(known - my_year))]
  if (year != my_year) message("There are no numbers for ", my_year, ", so this shows ", year, ".")
  year
}

# Figures 18 and 19: a bar for every kind of local tax or fee, the largest on top
draw_kinds <- function(side, my_place, my_year, my_prices) {
  my_year <- nearest_year(if (side == "tax") "tax_power" else "fee_waste", my_year)
  kinds <- filter(numbers, part == side)
  place <- filter(budgets, id == my_place, year == my_year)
  bars  <- place |>
    select(all_of(kinds$key)) |>
    pivot_longer(everything(), names_to = "key", values_to = "amount") |>
    filter(amount > 0) |>
    mutate(
      name   = kinds$name[match(key, kinds$key)],
      share  = 100 * amount / place[[paste0(if (side == "tax") "taxes" else "fees", "_all")]],
      amount = in_prices_of(amount, my_year, 2025, my_prices) / 1000 # billion rupiah
    )
  if (nrow(bars) == 0) stop("There is no usable number for this place in this year.")
  print(arrange(bars, desc(share)))
  ggplot(bars, aes(share, fct_reorder(name, share))) +
    geom_col(fill = blues[4]) +
    geom_text(aes(label = paste0(round(share), "%")), hjust = -0.2) +
    labs(
      title = paste0("Local ", if (side == "tax") "taxes" else "fees", " by kind in ", place$name, ", ", my_year),
      x = paste("Percent of all local", if (side == "tax") "taxes" else "fees"), y = NULL
    )
}

# Figures 22 and 23: two amounts of the balance sheet, side by side for every year
draw_balance <- function(keys, colours, my_place, my_prices) {
  budgets |>
    filter(id == my_place, year >= 2017) |>
    select(year, all_of(keys)) |>
    pivot_longer(-year, names_to = "part") |>
    mutate(
      part  = fct_inorder(name_of(part)),
      value = in_prices_of(value, year, 2025, my_prices) / 1000
    ) |>
    ggplot(aes(year, value, fill = part)) +
    geom_col(position = "dodge", width = 0.8, na.rm = TRUE) +
    scale_fill_manual(values = colours, name = NULL) +
    scale_y_continuous(labels = scales::label_comma()) +
    labs(
      title = paste("On 31 December in", budgets$name[match(my_place, budgets$id)]),
      x = NULL, y = paste("Billion rupiah,", if (my_prices == "real") "prices of 2025" else "nominal")
    )
}
