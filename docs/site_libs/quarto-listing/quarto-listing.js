// Quarto's own quarto-listing.js, changed so that several categories can be on at
// once and languages ("lang:English") filter separately from topics.
// tools/fix-listing.bat copies it over the original after every render. Keep the
// functions on `window`: the pages Quarto writes call them.

const ALL = ""; // Quarto's name for the "All" filter

const selectedCategories = new Set([ALL]);
const selectedLanguages = new Set();
let categoriesBeforeAll = []; // to bring back when "All" is switched off

// Quarto calls this when a list on the page is ready.
window["quarto-listing-loaded"] = () => {
  restoreFromAddress();

  for (const [id, list] of Object.entries(allLists())) {
    sortTitlesByText(list);
    setUpPageLinks(id);
    loadVisibleImages(list);
    list.on("updated", () => {
      loadVisibleImages(list);
      showNoMatchesMessage(list);
      setTimeout(() => setUpPageLinks(id)); // the links are written after this event
    });
  }
};

// The tags of a post call this.
window.quartoListingCategory = (encodedName) => toggleFilter(decodeName(encodedName));

document.addEventListener("DOMContentLoaded", () => {
  for (const filter of filterElements()) {
    filter.onclick = () => toggleFilter(nameOf(filter));
  }
});

// The Back and Forward buttons of the browser
window.addEventListener("popstate", restoreFromAddress);

function allLists() {
  return window["quarto-listings"] ?? {};
}


// --- Filters ---

function filterElements() {
  return document.querySelectorAll(".quarto-listing-category .category");
}

// Quarto stores category names in base64.
function decodeName(encodedName) {
  return decodeURIComponent(atob(encodedName));
}

function nameOf(filter) {
  return decodeName(filter.dataset.category);
}

function isLanguage(name) {
  return name.startsWith("lang:");
}

function toggleFilter(name) {
  if (isLanguage(name)) {
    toggle(selectedLanguages, name);
  } else if (name === ALL) {
    toggleAll();
  } else {
    toggleCategory(name);
  }
  applyFilters();
  saveFiltersInAddress();
}

function toggle(set, name) {
  if (!set.delete(name)) set.add(name);
}

function categoryNames() {
  return Array.from(filterElements(), nameOf).filter((name) => name !== ALL && !isLanguage(name));
}

// Every box is ticked, either with "All" or one by one.
function allIsOn() {
  const names = categoryNames();
  return selectedCategories.has(ALL) ||
    (names.length > 0 && names.every((name) => selectedCategories.has(name)));
}

// After a click on "All", a click on a category leaves only that one on. After ticking
// the categories one by one, it switches just that one off. The same goes for a list
// with a single category, where "only that one" would change nothing.
function toggleCategory(name) {
  categoriesBeforeAll = [];
  if (selectedCategories.has(ALL)) {
    replaceAll(selectedCategories, categoryNames().length > 1 ? [name] : []);
  } else {
    toggle(selectedCategories, name);
  }
}

function toggleAll() {
  if (allIsOn()) {
    replaceAll(selectedCategories, categoriesBeforeAll);
  } else {
    categoriesBeforeAll = [...selectedCategories];
    replaceAll(selectedCategories, [ALL]);
  }
}

function replaceAll(set, names) {
  set.clear();
  names.forEach((name) => set.add(name));
}

function applyFilters() {
  const all = allIsOn();
  for (const filter of filterElements()) {
    const name = nameOf(filter);
    const isOn = isLanguage(name) ? selectedLanguages.has(name) : all || selectedCategories.has(name);
    filter.classList.toggle("active", isOn);
  }

  const categories = all ? [] : [...selectedCategories];
  const languages = [...selectedLanguages];
  const matchesAny = (chosen, names) =>
    chosen.length === 0 || chosen.some((name) => names.includes(name));

  for (const list of Object.values(allLists())) {
    if (categories.length === 0 && languages.length === 0) {
      list.filter(); // shows every post
      continue;
    }
    list.filter((post) => {
      const encodedNames = post.values().categories;
      if (encodedNames === null) return false;
      const names = decodeName(encodedNames).split(",");
      return matchesAny(categories, names) && matchesAny(languages, names);
    });
  }
}


// --- Page address ---

// The filters and the page number are kept in the address, so a filtered list can be
// shared. "All" is an empty name there, as in "#categories=,lang:English".
function readAddress() {
  return new URLSearchParams(location.hash.slice(1));
}

function restoreFromAddress() {
  const address = readAddress();
  const categories = address.get("categories");
  const names = categories ? categories.split(",") : [ALL];
  replaceAll(selectedCategories, names.filter((name) => !isLanguage(name)));
  replaceAll(selectedLanguages, names.filter(isLanguage));
  categoriesBeforeAll = [];
  applyFilters();

  for (const [id, list] of Object.entries(allLists())) {
    const page = address.get(`${id}-page`);
    if (page) showPage(list, page);
  }
}

function saveFiltersInAddress() {
  const names = [...selectedCategories, ...selectedLanguages];
  const categories = names.map(encodeURIComponent).join(",");
  history.pushState(null, "", names.length > 0 ? `#categories=${categories}` : "#");
}

function savePageInAddress(id, page) {
  const address = readAddress();
  address.set(`${id}-page`, page);
  history.pushState(null, "", `#${address}`);
}


// --- Lists ---

// For "Order By: Title". Quarto compares titles as links, and those start with the file
// name, so compare the words instead. Dates and the default order sort as before.
function sortTitlesByText(list) {
  const titleOf = (post) => post.elm.querySelector(".listing-title").textContent.trim();
  const quartoSort = list.utils.naturalSort.caseInsensitive;

  list.sortFunction = (a, b, { valueName }) =>
    valueName === "listing-title"
      ? titleOf(a).localeCompare(titleOf(b), "en", { numeric: true })
      : quartoSort(a.values()[valueName], b.values()[valueName]);
}

function showPage(list, page) {
  list.show((page - 1) * list.page + 1, list.page);
}

function setUpPageLinks(id) {
  const links = document.getElementById(id)
    .querySelectorAll(".pagination .page-item:not(.disabled) .page-link");
  for (const link of links) {
    link.onclick = () => {
      const page = link.dataset.i;
      savePageInAddress(id, page);
      showPage(allLists()[id], page);
      return false;
    };
  }
}

// Quarto keeps the pictures of posts on later pages in "data-src" until they are shown.
function loadVisibleImages(list) {
  for (const post of list.visibleItems) {
    post.elm?.querySelectorAll("img[data-src]").forEach((image) => {
      image.src = image.dataset.src;
      image.removeAttribute("data-src");
    });
  }
}

function showNoMatchesMessage(list) {
  document.querySelector(`#${list.listContainer.id} .listing-no-matching`)
    ?.classList.toggle("d-none", list.visibleItems.length > 0);
}
