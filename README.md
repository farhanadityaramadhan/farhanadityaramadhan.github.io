# farhanadityaramadhan.github.io

Personal portfolio website for Farhan Aditya Ramadhan (Adin), built with [Quarto](https://quarto.org/) and deployed via GitHub Pages.

**Live site:** [farhanadityaramadhan.github.io](https://farhanadityaramadhan.github.io)

---

## About

This site serves as a centralized portfolio for academic work, data analysis projects, and curated learning resources. The content spans four areas: research papers and working papers, applied econometric analysis, blog writing, and a playground for experimental work.

The site also hosts a resources section with curated reading lists and notes covering R, Stata, Python, macroeconomics, econometrics, and causal inference.

---

## Where to Find What

| To change | Open |
|---|---|
| The four posts in Highlights | the list at the top of `index.qmd` |
| Text and order of the homepage | `index.qmd` |
| Facts, skills, and jobs on the About page | `about.qmd` |
| Introduction and topics under your name, and the line about each section | `_variables.yml` |
| Menu, footer, and site title | `_quarto.yml` |
| Colours, fonts, spacing | `styles.css`, with all colours at the top |
| How the moving parts of the homepage work | `src/home.js` |
| A post | its `.qmd` file in `webpages/` |

---

## Tech Stack

- **Framework**: [Quarto](https://quarto.org/) (v1.x)
- **Deployment**: GitHub Pages (`docs/` folder)
- **Styling**: Custom CSS on top of the Cosmo Bootstrap theme
- **Analytics**: Google Analytics (GA4)
- **Fonts**: Source Sans Pro
- **Icons**: Bootstrap Icons, plus the R and Python logos from Font Awesome

---

## Project Structure
```
.
├── index.qmd                            # Homepage
├── about.qmd                            # About page
├── head.html                            # Added to the <head> of every page
├── styles.css                           # All custom styling
├── theme.scss                           # Settings of the Quarto theme
├── _quarto.yml                          # Quarto project configuration
├── _variables.yml                       # Text used in more than one place
├── LICENSE                              # MIT License (source code)
├── src/
│   ├── hero-preload.html                # Loads the city photo early, a small one on phones
│   ├── home.js                          # Homepage: panels, scrolling lists, project carousel
│   ├── sections.R                       # Writes the repeated HTML of Home and About
│   ├── site.js                          # Small fixes to lists and filters, on every page
│   └── quarto-listing-multiselect.js    # Filters, sorting, and pages of the lists
├── tools/
│   └── fix-listing.bat                  # Installs quarto-listing-multiselect.js after a render
├── webpages/
│   ├── projects/
│   │   ├── analysis/                    # Individual analysis post .qmd files
│   │   ├── research/                    # Individual research post .qmd files
│   │   ├── blog/                        # Individual blog post .qmd files
│   │   ├── playground/                  # Individual playground post .qmd files
│   │   ├── analysis.qmd                 # Analysis listing page
│   │   ├── research.qmd                 # Research listing page
│   │   ├── blog.qmd                     # Blog listing page
│   │   ├── blog.yml                     # External blog posts (Substack) for the blog listing
│   │   └── playground.qmd               # Playground listing page
│   ├── resources/
│   │   ├── rstudio/                     # Individual R & RStudio resource .qmd files
│   │   ├── stata/                       # Individual Stata resource .qmd files
│   │   ├── python/                      # Individual Python resource .qmd files
│   │   ├── macro/                       # Individual macroeconomics resource .qmd files
│   │   ├── econometrics/                # Individual econometrics resource .qmd files
│   │   ├── causalinference/             # Individual causal inference resource .qmd files
│   │   ├── rstudio.qmd                  # R & RStudio listing page
│   │   ├── stata.qmd                    # Stata listing page
│   │   ├── python.qmd                   # Python listing page
│   │   ├── macro.qmd                    # Macroeconomics listing page
│   │   ├── econometrics.qmd             # Econometrics listing page
│   │   └── causalinference.qmd          # Causal inference listing page
│   └── graphics/
│       ├── graphics.qmd                 # Graphics listing page
│       └── graphics/                    # Individual graphic .qmd files
├── docs/                                # Rendered output (deployed to GitHub Pages)
├── data/                                # Source data for the R-based analyses
├── files/                               # Static files (CV, PDFs)
├── fonts/                               # Self-hosted fonts and the icons in use
└── images/                              # Site images
```

---

## Local Development

### Prerequisites

- [Quarto CLI](https://quarto.org/docs/get-started/) installed
- [R](https://www.r-project.org/), needed for the homepage and the About page, with three packages:
  ```r
  install.packages(c("glue", "knitr", "rmarkdown", "yaml"))
  ```
- Any editor, such as Positron or RStudio

### Running Locally
```bash
# Preview the site with live reload
quarto preview

# Render the full site
quarto render
```

After rendering, the `fix-listing.bat` post-render script runs automatically and replaces Quarto's default `quarto-listing.js` with the custom multi-select version in `src/`. That script is a Windows batch file, so rendering on macOS, Linux, or CI needs a shell equivalent.

---

## Custom Features

### Multi-Select Category Filtering

Quarto's default category filtering only supports single selection. This site replaces the bundled `quarto-listing.js` with a custom version in `src/quarto-listing-multiselect.js` that enables multi-select filtering. Ticking several categories shows the posts that match any of them. The same file keeps the filters in the page address, so the Back button undoes them, and makes "Order By: Title" follow the title instead of the file name.

### Graphics for Exploration

The homepage shows the graphics as a list beside a navy panel. `src/home.js` fills it from Quarto's own listing, shows four at a time, and moves it with the arrow buttons. The box keeps its size.

### Language Filter

Each post supports a `lang:English` or `lang:Indonesian` category prefix. The site separates these visually in the sidebar into a dedicated Language section, which operates independently from the main category filter.

### Homepage Carousel

The homepage shows the projects as a carousel with one tab per section. `src/home.js` copies the cards from Quarto's own listings, fits them to the screen, and handles the arrows.

---

## Adding New Content

### New Project or Blog Post

Create a new `.qmd` file inside the relevant folder (`webpages/projects/analysis/`, `research/`, `blog/`, or `playground/`). The listing pages pick it up automatically on the next render.

The front matter should follow this pattern:
```yaml
---
title: "Your Title"
subtitle: "A short subtitle"
description: "A one-sentence description for the listing card."
date: 2026-01-01
image: /images/your-image.webp
categories: [Econometrics, Policy, lang:Indonesian]
---
```

Keep the site fast by saving pictures as WebP, at most 1200 px wide.

In a listing page (not a post), `html-math-method: plain` keeps the formula library from loading. Remove it if a description needs a formula.

### Homepage

Everything below is in `index.qmd`. The HTML around it is written by `src/sections.R`.

- **Highlights**: list four posts under `params: highlights:`. The first one is large. The title, description, cover, and categories come from the post, and the label is the name of its folder. The small cards show the first two categories, so put the most important ones first.
- **Contents**: each `contents_panel(...)` is one photo panel. Its photo in `images/contents/` has the name of the page, and its description comes from `_variables.yml`.
- **Resources**: each `resource(...)` is one row. Copy a line to add one:
  ```r
  resource("python", "Python", "Books, tutorials, and notes on Python.", "webpages/resources/python.qmd")
  ```
  The parts are the icon, title, description, and page. A list with more than three rows gets scroll buttons; with three or fewer they stay hidden.
- **Projects and Graphics** fill themselves from the posts in their folders.

Covers are tall, 2:3, like a book. Other shapes work, but their sides are cut off.

### About Page

In `about.qmd`, each `fact(...)`, `area(...)`, `skill(...)`, and `job(...)` is one entry. Copy a line, change the words, and keep a comma between entries.

### New Resource

Create a new `.qmd` file inside the relevant resource subfolder (`webpages/resources/rstudio/`, `stata/`, etc.) and follow the same front matter pattern above.

---

## Deployment

After rendering locally, commit and push everything, including the whole `docs/` folder, to deploy to GitHub Pages.
```bash
quarto render
git add .
git commit -m "update site"
git push
```

---

## Photo Credits

City photo: Unsplash. Contents photos from Unsplash: Chris Ried, Deng Xiang, Hanna Morris, Inaki del Olmo, Luke Chesser, and Markus Winkler. From Pexels: Leeloo The First, N. Voitkevich, Nemuel, Pixabay, and Tom Fisk.

---

## License

The source code (all files outside `webpages/` and `files/`) is licensed under the [MIT License](LICENSE).

Written content under `webpages/` and `files/` (including blog posts, research, and analysis) is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it with attribution, but not for commercial purposes.

---

## Contact

- Email: adin.ramaadin@gmail.com
- LinkedIn: [linkedin.com/in/adinramaadin](https://www.linkedin.com/in/adinramaadin/)
- Location: Jakarta, Indonesia
