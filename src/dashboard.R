# What the dashboard pages share in R: colours, charts without a menu, filters, tables, and
# citations. Each page reads this file first: source("src/dashboard.R")

library(tidyverse)
library(plotly)
library(htmltools)

# Five flat blues instead of a smooth fade. Grey means there is nothing to show.
blues <- c("#cfe0ee", "#94c0e0", "#4596cf", "#0071bc", "#003366")
grey  <- "#e6e6e6"
# Each colour twice, at the start and the end of its sixth, so the edges are hard
six_colours <- map2(rep(0:5, each = 2) / 6 + c(0, 1 / 6), rep(c(grey, blues), each = 2), c)

text_font <- list(family = "Source Sans Pro, Arial, sans-serif", size = 13, color = "#1a1a1a")
tooltip   <- list(bgcolor = "white", bordercolor = "#003366", font = text_font)

# plotly is 3.5 MB. With "defer" the browser shows the text first, and the charts after it.
# The heights are in dashboard.css, because they depend on the screen.
# "typedarray" is only for browsers from before 2012.
fit_page <- function(plot, height = "calc(var(--chart-height))") {
  plot$dependencies <- plot$dependencies |>
    discard(\(library) library$name == "typedarray") |>
    map_if(
      \(library) !is.null(library$script),
      \(library) list_modify(library, script = list(src = library$script, defer = NA))
    )
  plot$width  <- "100%"
  plot$height <- height
  plot
}

# What the maps have in common: Indonesia, and nothing that asks for a mouse or a menu
plain_map <- function(plot, ...) {
  plot |>
    layout(
      font = text_font, hoverlabel = tooltip, dragmode = FALSE, showlegend = FALSE,
      margin = list(l = 0, r = 0, t = 0, b = 0),
      geo = list(
        projection = list(type = "mercator"),
        lonaxis = list(range = c(94.5, 141.5)),
        lataxis = list(range = c(-11.5, 6.5), ...),
        showframe = FALSE, showcoastlines = FALSE, showland = FALSE
      )
    ) |>
    config(displayModeBar = FALSE, scrollZoom = FALSE) |>
    fit_page(height = "auto")
}

# What the charts have in common. Without automargin = FALSE they would change size with every
# new label.
plain_axis <- function(...) {
  list(
    title = "", gridcolor = "#e0e0e0", zeroline = FALSE, fixedrange = TRUE,
    automargin = FALSE, ...
  )
}
plain_chart <- function(plot, xaxis, yaxis, ...) {
  plot |>
    layout(
      font = text_font, hoverlabel = tooltip, dragmode = FALSE, showlegend = FALSE,
      margin = list(l = 44, r = 0, t = 4, b = 22), xaxis = xaxis, yaxis = yaxis, ...
    ) |>
    config(displayModeBar = FALSE) |>
    fit_page()
}
axis_of_years <- function(years) {
  plain_axis(
    range = range(years) + c(-0.5, 0.5), tickvals = years, tickfont = list(size = 11),
    ticklabeloverflow = "allow", # or plotly hides the last year on a phone
    showgrid = FALSE
  )
}

# One small map for every year. JavaScript draws them, because their colours change.
tiny_map <- function(year) {
  tags$button(
    type = "button", `data-year` = year,
    tags$canvas(`aria-hidden` = "true"), tags$b(year), tags$span()
  )
}

# --- Filters, tables, and citations ---

filter_menu <- function(id, label, choices) {
  options <- imap(choices, \(value, text) tags$option(value = value, text))
  tags$label(label, tags$select(id = id, unname(options)))
}

source_links <- function(sources) {
  imap(sources, \(link, name) tagList(tags$a(href = link, name), tags$br())) |> unname()
}
# The table "How the numbers were made". `methods` has the columns number, how, keep_in_mind, and
# sources, and `pages` has one link for every row.
methods_table <- function(methods, pages) {
  titles <- c("Number", "How it was made", "Keep in mind", "Source")
  tags$table(
    class = "methods",
    tags$thead(tags$tr(map(titles, \(title) tags$th(scope = "col", title)))),
    tags$tbody(map(seq_len(nrow(methods)), \(i) {
      tags$tr(
        tags$th(scope = "row", methods$number[i]),
        tags$td(`data-title` = titles[2], methods$how[i]),
        tags$td(`data-title` = titles[3], methods$keep_in_mind[i]),
        tags$td(
          `data-title` = titles[4],
          source_links(c(methods$sources[[i]], "Data page" = pages[i]))
        )
      )
    }))
  )
}

cite_box <- function(title, text) {
  tags$div(
    tags$p(
      class = "label", title,
      tags$button(type = "button", class = "text-button copy-citation", "Copy")
    ),
    text
  )
}
# One reference in APA 7. `title` is what stands in italics: the journal, or the data set.
# Written as one line of HTML, because tags$p() would put a space inside "11(1)".
reference <- function(before, title, after, link = NULL) {
  before <- htmlEscape(before) # the & between names
  HTML(paste0(
    "<p>", before, " <em>", title, "</em>", after,
    if (!is.null(link)) paste0(" <a href=\"", link, "\">", link, "</a>"), "</p>"
  ))
}

# --- Numbers for JavaScript ---

as_const <- function(name, value, digits = 2) {
  paste0("const ", name, " = ", jsonlite::toJSON(value, na = "null", digits = digits), ";\n")
}
