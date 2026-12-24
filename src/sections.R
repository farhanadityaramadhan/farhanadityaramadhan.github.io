# Writes the repeated HTML of Home and About, so index.qmd and about.qmd stay short.

library(glue)

variables <- yaml::read_yaml("_variables.yml")

# Print HTML so that Quarto keeps it exactly as it is
print_html <- function(...) {
  cat("\n```{=html}\n", ..., "\n```\n", sep = "")
}

# The banner of Home and About. The introduction and the topics are in _variables.yml.
draw_hero <- function(label, name, buttons = NULL) {
  topics <- paste0("<span>", variables$me$topics, "</span>", collapse = "")
  buttons <- if (is.null(buttons)) "" else glue('<div class="hero-buttons">{buttons}</div>')
  print_html(glue('
    <section class="hero full-width">
      <div class="hero-content">
        <div class="hero-label">{label}</div>
        <h1 class="hero-title">{name}</h1>
        <p class="hero-text">{variables$me$introduction}</p>
        <div class="hero-topics">{topics}</div>
        {buttons}
      </div>
    </section>'))
}

# "webpages/projects/analysis.qmd" is the section "analysis"
section_of <- function(page) tools::file_path_sans_ext(basename(page))
describe <- function(page) variables$section[[section_of(page)]]

# --- Home ---

# `posts` are paths of .qmd files. The first post is the large one.
draw_highlights <- function(posts) {
  cards <- c(highlight(posts[1], large = TRUE), sapply(posts[-1], highlight))
  print_html(
    '<section class="highlights"><span class="section-title">Highlights</span><div class="highlights-grid">',
    cards,
    '</div></section>'
  )
}

# One card, filled in from the header of the post itself
highlight <- function(path, large = FALSE) {
  if (!file.exists(path)) stop("Highlights in index.qmd: there is no post at ", path, call. = FALSE)
  post <- rmarkdown::yaml_front_matter(path)
  tag <- tools::toTitleCase(basename(dirname(path))) # the folder, such as "Analysis"
  # A post without a picture gets a plain navy card
  cover <- if (is.null(post$image)) "" else sub("^/", "", post$image)
  picture <- if (nzchar(cover)) glue('<img class="highlight-cover" src="{cover}" alt="" loading="lazy">') else ""
  background <- if (nzchar(cover)) glue(' style="--cover: url(\'{cover}\')"') else ""
  topics <- grep("^lang:", post$categories, value = TRUE, invert = TRUE)
  topics <- paste(glue('<span class="highlight-topic">{topics}</span>'), collapse = "")
  description <- if (large) glue('<div class="highlight-description">{post$description}</div>') else ""
  glue('
    <a class="highlight{if (large) " highlight--large" else ""}" href="{path}"{background}>
      {picture}
      <div class="highlight-text">
        <div class="highlight-tag">{tag}</div>
        <div class="highlight-title">{post$title}</div>
        {description}
        <div class="highlight-topics">{topics}</div>
        <div class="highlight-more">Read more &#8594;</div>
      </div>
    </a>')
}

# One photo panel. Its photo in images/contents/ has the name of the page, and `label` is
# the text shown while the panel is closed.
contents_panel <- function(group, title, page, label = title, description = describe(page), open = FALSE) {
  glue('
    <div class="contents-panel{if (open) " active" else ""}"
         style="--photo: url(\'images/contents/{section_of(page)}.webp\')">
      <div class="contents-panel-photo"></div>
      <div class="contents-panel-text">
        <div class="contents-panel-group">{group}</div>
        <div class="contents-panel-title">{title}</div>
        <div class="contents-panel-description">{description}</div>
        <a class="contents-panel-link" href="{page}">Explore &rarr;</a>
      </div>
      <button class="contents-panel-label" aria-label="{sub("&amp;", "and", title)}"><span>{label}</span></button>
    </div>')
}

# One item of the Resources section
resource <- function(icon, title, description, page) {
  picture <- if (icon %in% c("r", "python")) {
    glue('<svg><use href="images/icons/logos.svg#{icon}"/></svg>')
  } else if (endsWith(icon, ".svg")) {
    glue('<img src="images/icons/{icon}" alt="">')
  } else if (startsWith(icon, "bi-")) {
    glue('<i class="bi {icon}"></i>')
  } else {
    glue('<span class="resource-symbol">{icon}</span>')
  }
  glue('
    <a class="resource" href="{page}">
      <div class="resource-icon" aria-hidden="true">{picture}</div>
      <div class="resource-title">{title}</div>
      <div class="resource-text">{description}</div>
    </a>')
}

# Named lists of items, side by side. Each list has its own scroll buttons, and
# src/home.js shows three items of it at a time.
resource_lists <- function(...) {
  lists <- list(...)
  columns <- glue('
    <div class="resources-list">
      <div class="resources-header">
        <span class="resources-group">{names(lists)}</span>
        <div class="arrow-buttons" hidden>
          <button class="arrow-button" aria-label="Scroll {names(lists)} up">&#8593;</button>
          <button class="arrow-button" aria-label="Scroll {names(lists)} down">&#8595;</button>
        </div>
      </div>
      <div class="resources-box"><div class="resources-track">{sapply(lists, paste, collapse = "")}</div></div>
    </div>')
  print_html('<div class="resources-grid">', columns, '</div>')
}


# --- About ---

fact <- function(label, value) {
  glue('
    <div class="about-fact">
      <span class="about-fact-label">{label}</span>
      <span class="about-fact-value">{value}</span>
    </div>')
}

# One part of the site, as a box that links to its page
area <- function(icon, name, page, description = describe(page)) {
  glue('
    <a class="about-area" href="{page}">
      <span class="about-area-name"><i class="bi {icon}" aria-hidden="true"></i>{name}</span>
      <p>{description}</p>
      <span class="about-area-link">Explore &rarr;</span>
    </a>')
}

# The same box, but it opens to show several pages
foldable_area <- function(icon, name, description, pages) {
  links <- glue('<a href="{pages}">{names(pages)}</a>')
  glue('
    <details class="about-area">
      <summary>
        <span class="about-area-name"><i class="bi {icon}" aria-hidden="true"></i>{name}</span>
        <p>{description}</p>
        <span class="about-area-link"></span>
      </summary>
      <div class="about-area-pages">{paste(links, collapse = "")}</div>
    </details>')
}

skill <- function(label, tags, note = NULL) {
  note <- if (is.null(note)) "" else glue('<p class="about-domain-note">{note}</p>')
  glue('
    <div class="about-skill">
      <div class="about-skill-label">{label}</div>
      <div>{paste(tags, collapse = ", ")}{note}</div>
    </div>')
}

job <- function(start, end, role, organisation, description) {
  glue('
    <div class="about-job">
      <div class="about-job-date">
        <span class="about-job-date-start">{start}</span>
        <span class="about-job-date-end">{end}</span>
      </div>
      <div class="about-job-body">
        <div class="about-job-role">{role}</div>
        <div class="about-job-org">{organisation}</div>
        <p class="about-job-text">{description}</p>
      </div>
    </div>')
}
