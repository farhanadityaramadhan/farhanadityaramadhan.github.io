// Small fixes to the pages Quarto writes. Loaded on every page.
//
// "defer" in head.html runs this before Quarto's own list code starts. That
// matters: Quarto then removes posts beyond the first page, and they would be missed.

groupFilters();
moveFiltersOnPhones();
moveLanguageTags();
flattenDescriptions();
openExternalPostsInNewTab();
markSubstackPosts();
tidyArticleTags();
document.querySelector("a.navbar-brand")?.setAttribute("aria-label", "Farhan Aditya Ramadhan - Home");

// Split the filters beside a list into "Language" and "Categories".
function groupFilters() {
  const sidebar = document.querySelector(".quarto-listing-category");
  if (!sidebar) return;

  const filters = Array.from(sidebar.querySelectorAll(".category"));
  const nameOf = (filter) => decodeURIComponent(atob(filter.dataset.category));
  const isLanguage = (filter) => nameOf(filter).startsWith("lang:");
  const languages = filters.filter(isLanguage);
  if (languages.length === 0) return;
  languages.forEach((filter) => filter.textContent = nameOf(filter).replace("lang:", ""));

  const heading = (text) => {
    const element = document.createElement("div");
    element.className = "filter-heading";
    element.textContent = text;
    return element;
  };
  sidebar.replaceChildren(
    heading("Language"),
    ...languages,
    heading("Categories"),
    ...filters.filter((filter) => !isLanguage(filter)),
  );
}

// Quarto hides the filters on small screens. Put them in a fold-out box instead.
function moveFiltersOnPhones() {
  const filters = document.querySelector(".quarto-listing-category");
  const list = document.querySelector(".quarto-listing");
  if (!filters || !list) return;

  const column = filters.parentElement;
  const box = document.createElement("details");
  box.className = "phone-filters";
  box.innerHTML = "<summary>Filter by language and category</summary>";
  list.before(box);

  const phone = window.matchMedia("(max-width: 767.98px)");
  const place = () => {
    (phone.matches ? box : column).append(filters);
    box.hidden = !phone.matches;
  };
  phone.addEventListener("change", place);
  place();
}

// Give the language its own line, below the other tags of a post.
function moveLanguageTags() {
  document.querySelectorAll(".listing-category").forEach((tag) => {
    if (!tag.textContent.trim().startsWith("lang:")) return;
    tag.textContent = tag.textContent.trim().replace("lang:", "");

    const line = document.createElement("div");
    line.className = "listing-language";
    tag.parentElement.after(line);
    line.append(tag);
  });
}

// Descriptions are paragraphs inside links, which CSS cannot shorten to a few lines.
function flattenDescriptions() {
  document.querySelectorAll(".quarto-post .listing-description").forEach((description) => {
    description.textContent = description.textContent.trim().replace(/\s+/g, " ");
  });
}

function openExternalPostsInNewTab() {
  document.querySelectorAll('.quarto-listing a[href^="http"]').forEach((link) => {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  });
}

function markSubstackPosts() {
  document.querySelectorAll(".quarto-post, .g-col-1").forEach((post) => {
    if (!post.querySelector("a[href]")?.href.includes("substack.com")) return;
    post.insertAdjacentHTML(
      "beforeend",
      '<div class="substack-badge"><img src="/images/icons/substack.svg" alt="Substack"></div>',
    );
  });
}

// Articles: show "Indonesian" instead of "lang:Indonesian".
function tidyArticleTags() {
  document.querySelectorAll(".quarto-title .quarto-category").forEach((tag) => {
    tag.textContent = tag.textContent.trim().replace("lang:", "");
  });
}
