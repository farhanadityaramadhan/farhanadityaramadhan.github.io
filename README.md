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
| The forest page | `forest-loss.qmd` (text and charts), `forest-loss.js` (what a click does), and `forest-loss.css` (its own styles), all in `webpages/graphics/graphics/` |
| The budget page | `fiscal-space.qmd`, `fiscal-space.js`, and `fiscal-space.css`, in the same folder |
| What both pages share | `src/dashboard.R` (charts and tables), `src/dashboard.js` (maps, lists, menus), and `src/dashboard.css` (colours and spacing) |
| The R code that visitors can copy | `forest-loss-figures/` and `fiscal-space-figures/` in `webpages/graphics/graphics/` |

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
│   ├── dashboard.R                      # What the forest page and the budget page share: charts, tables
│   ├── dashboard.css                    # The same, for the styling
│   ├── dashboard.js                     # The same, for maps, lists, menus, and code to copy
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
│       └── graphics/                    # Individual graphic .qmd files, with their .js and .css
│           ├── forest-loss-figures/     # R code that visitors can copy, one file per figure
│           └── fiscal-space-figures/    # The same for the budget page
├── docs/                                # Rendered output (deployed to GitHub Pages)
├── data/
│   ├── public/                          # Cleaned data and the scripts that clean it
│   │   ├── forest-loss/                 # clean.R, and the numbers and maps it writes
│   │   └── local-budgets/               # The same for the budget page
│   └── private/                         # Raw data, kept on my computer only (in .gitignore)
├── files/                               # Static files (CV, PDFs)
├── fonts/                               # Self-hosted fonts and the icons in use
└── images/                              # Site images
```

---

## Local Development

### Prerequisites

- [Quarto CLI](https://quarto.org/docs/get-started/) installed
- [R](https://www.r-project.org/), needed for the homepage, the About page, and the two dashboards, with these packages:
  ```r
  install.packages(c("glue", "knitr", "rmarkdown", "yaml"))
  # For the forest page and the budget page
  install.packages(c("tidyverse", "plotly", "htmltools", "jsonlite"))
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

### The Two Dashboards

"Forest Loss in Indonesia" and "Local Government Budgets in Indonesia" are built in the same way. Each has a `.qmd` file with the text and charts, a `.js` file with what a click does, a `.css` file with its own styles, and a `clean.R` that makes its data. What both need stands once, in the three `dashboard` files in `src/`.

The first sentence beside the title is written twice: by R, so visitors can read it before the charts have loaded, and by JavaScript, which changes it after a click. When you change one, change the other too.

### Forest Loss in Indonesia

An interactive page with maps, charts, and a table of all 514 kabupaten and kota. It works without a server:

1. `data/public/forest-loss/clean.R` checks the raw [Trase](https://trase.earth/) files and writes small ones. The raw files are not on GitHub.
2. `forest-loss.qmd` draws the maps and charts with plotly, and writes the numbers into the page.
3. `forest-loss.js` changes everything on the page when a visitor clicks.

Good to know when changing it:

- Two heavy parts, the map of concessions and the code to copy, stand in a `<template>`. The browser skips them until a visitor comes near or opens them, which keeps the page fast.
- "Make these figures yourself" shows the files in `forest-loss-figures/`. Each file draws one figure, and the lines that start with `my_` follow what the visitor chose.
- "Cite this page" takes its date from the top of `forest-loss.qmd`.
- A shared link shows the title, sentence, and picture set at the top of `forest-loss.qmd`. The picture, `images/share/forest-loss.png`, has the title and the years in it, so make it again when these change.

### Local Government Budgets in Indonesia

An interactive page about the realised budgets (APBD) of all provinces, kabupaten, and kota from 2008 to 2025.

1. `data/public/local-budgets/clean.R` reads the files of the Ministry of Finance (DJPK), leaves out or corrects numbers that do not match other data, and writes small files. The raw files are not on GitHub.
2. `fiscal-space.qmd` draws the charts, and writes the most used numbers into the page.
3. `fiscal-space.js` changes everything on the page when a visitor clicks. It gets every single row of the budgets from `rows.json`, after the page is already there. Then `assets.json` (Figure 8) and `more.json` (Figures 18 to 23) follow in the background. `functions.json` (Figure 20) only loads when a visitor scrolls down. Their addresses end with a version, so a browser never mixes old and new files.

Good to know when changing it:

- A province, an island, and Indonesia add up all their governments. Money that these pay each other counts once.
- A number that is not known stays empty. It is never 0.
- `problems.csv` has every number that is not on the page and why, and `moved.csv` has every amount that stood in another row.
- `notes.csv` has the notes beside numbers that are on the page but do not fully fit, for example when the books of BPS have another amount.
- `left-out.csv` has the numbers that are in the ministry's files but not in the sums, the map, and the rankings. The page shows them, with a note, to who chooses that place. In `rows.json` they are in `inFile`.
- `breaks.csv` is written by hand. It has the years in which a rule changed what a number means, for the "?" marks in Figures 6 and 11.
- Fourteen budgets of 2024 and 2025 are missing or outdated in the Excel files. They come from the [website of the ministry](https://djpk.kemenkeu.go.id/portal/data/apbd), read on 26 December 2026.
- `taxes.csv` and `shares.csv` are for the section about tax (Figures 13 to 16), and are only about 2024. `paid.csv` has the DBH that the central government paid in 2021 to 2024, from its audited accounts (LKPP 2022 and 2024), and `unpaid.csv` the DBH that was not yet paid, from four rules of the Minister of Finance (PMK 90/2023, 89/2024, 120/2025, and 101/2026).
- `more.R` makes the detail for Figures 18 to 23: kinds of local taxes and fees, education and health by type of spending, cash and debts, and spending from January to June. Run it after `clean.R`. Its files start with `more`, and the page loads `more.json` after `rows.json`.
- `more-functions.csv` has seven functions by type of spending, for Figure 20. The page gets them from `functions.json`.
- `more-problems.csv` has every budget that `more.R` leaves out and why. `more-doubled.csv` has the balance sheets in which the ministry's file has all amounts two or four times too high.
- `captions.csv` has the text of every number: `about` says what it is, `note` gives the background, and `source` the article of the law. To change a text, edit this file, and run `clean.R` and `more.R` again.
- To add a number to the page, add a row to `numbers` in `more.R` and its text to `captions.csv`. It then stands in the menu, and all figures can show it.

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

The budget data in `data/public/local-budgets/` comes from the Ministry of Finance of Indonesia (DJPK) and is not covered by the MIT License.

The forest data in `data/public/forest-loss/` comes from [Trase](https://trase.earth/) and is not covered by the MIT License. The pulpwood data has a [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) licence, and Trase asks to be contacted before any commercial use.

---

## Contact

- Email: adin.ramaadin@gmail.com
- LinkedIn: [linkedin.com/in/adinramaadin](https://www.linkedin.com/in/adinramaadin/)
- Location: Jakarta, Indonesia
