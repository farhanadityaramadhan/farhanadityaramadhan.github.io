// What the dashboard pages share. Each page has its own script beside its .qmd file, which
// takes from here what it needs.
//
// In order: small helpers, drawing at the right moment, menus and questions, maps, lists, charts,
// tables, code to copy, citations and sharing, page address, room for text.

export const find = (selector) => document.querySelector(selector);
export const findAll = (selector) => [...document.querySelectorAll(selector)];
export const chart = (id) => find(`#${id} .js-plotly-plot`);

export const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
export const outOf = (part, whole) => whole > 0 ? 100 * part / whole : 0;
export const highest = (list, value) =>
  list.reduce((best, item) => value(item) > value(best) ? item : best);
export const bold = (text) => `<b>${text}</b>`;
export const byName = (a, b) => a.name.localeCompare(b.name);
export function runningTotal(numbers) {
  let total = 0;
  return numbers.map((number) => total += number ?? 0);
}

export const option = (value, text) => new Option(text, value);
export const placeOptions = (list) => [...list]
  .sort(byName).map(({ id, name }) => option(id, name));
export function optionGroup(label, options) {
  const element = document.createElement("optgroup");
  element.label = label;
  element.append(...options);
  return element;
}

export function percent(value) {
  const size = Math.abs(value);
  if (size === 0) return "0%";
  if (size < 0.05) return "<0.1%";
  return `${value < 0 ? "\u2212" : ""}${size.toFixed(size < 9.95 ? 1 : 0)}%`;
}

// From west to east, so a list reads like the map
export const islandNames = [
  "Sumatera", "Jawa", "Kalimantan", "Bali and Nusa Tenggara", "Sulawesi", "Maluku", "Papua",
];
// How Indonesia ("ID"), its provinces, and their kabupaten belong together
export function relate(places, kabupaten) {
  const byId = new Map([...places, ...kabupaten].map((place) => [place.id, place]));
  const country = byId.get("ID");
  const isKabupaten = (place) => Boolean(place.province);
  const provinceOf = (place) => isKabupaten(place) ? byId.get(place.province) : place;
  return {
    byId, country, isKabupaten, provinceOf,
    provinces: places.filter((place) => place !== country),
    oneStepBack: (place) => isKabupaten(place) ? provinceOf(place) : country,
    kabupatenOf: (province) =>
      kabupaten.filter((place) => province === country || place.province === province.id),
  };
}

// Buttons that belong together have the same data attribute, such as data-level
export function press(group, value) {
  findAll(`[data-${group}]`).forEach((button) =>
    button.setAttribute("aria-pressed", button.dataset[group] === String(value)));
}
export function onClick(group, choose) {
  findAll(`[data-${group}]`).forEach((button) =>
    button.addEventListener("click", () => choose(button.dataset[group])));
}

// Puts the content of a template on the page. Says whether there was one to open.
export function openTemplate(selector) {
  const template = find(`${selector} template`);
  template?.replaceWith(template.content);
  return Boolean(template);
}


// --- Drawing at the right moment ---

// Texts can get a line longer or shorter. This remembers where the figure in the middle of
// the screen is, and gives back a function that scrolls just as far as it has moved.
export function makeHoldPage(selectors) {
  const figures = selectors.map(find);
  return function holdPage() {
    const middle = innerHeight / 2;
    const distance = (figure) => {
      const { top, bottom } = figure.getBoundingClientRect();
      return Math.max(top - middle, middle - bottom, 0);
    };
    const nearest = figures.reduce((a, b) => distance(b) < distance(a) ? b : a);
    const before = nearest.getBoundingClientRect().top;
    return () => {
      const moved = nearest.getBoundingClientRect().top - before;
      if (scrollY > 0) scrollBy({ top: moved, behavior: "instant" });
    };
  };
}

// Sections on the screen are drawn at once, so a click feels fast. The others follow when
// nothing has been clicked for a moment, or as soon as they come near the screen. A section
// with a template always waits until it comes near.
export function makeDrawSoon(holdPage) {
  const onScreen = new Set();
  const waiting = new Map();
  let pause;
  const observer = new IntersectionObserver((changes) => {
    for (const { target, isIntersecting } of changes) {
      onScreen[isIntersecting ? "add" : "delete"](target);
    }
    drawWaiting([...onScreen]);
  }, { rootMargin: "400px" });
  findAll(".section").forEach((section) => observer.observe(section));

  // Measuring the page is slow, so it happens once for all sections together
  function drawWaiting(sections) {
    const ready = sections.filter((section) => waiting.has(section));
    if (ready.length === 0) return;
    const keepInPlace = holdPage();
    for (const section of ready) {
      const drawIt = waiting.get(section);
      waiting.delete(section);
      drawIt();
    }
    keepInPlace();
  }
  return function drawSoon(selector, drawIt) {
    const section = find(selector).closest(".section");
    waiting.set(section, drawIt);
    if (onScreen.has(section)) drawWaiting([section]);
    clearTimeout(pause);
    pause = setTimeout(() => drawWaiting([...waiting.keys()]
      .filter((section) => !section.querySelector("template"))), 250);
  };
}

// Dragging a slider passes many years. Draw at most once per frame, so it never lags behind the
// finger.
export function onSlide(slider, change, draw) {
  let isWaiting = false;
  slider.addEventListener("input", () => {
    change(Number(slider.value));
    if (isWaiting) return;
    isWaiting = true;
    requestAnimationFrame(() => {
      isWaiting = false;
      draw();
    });
  });
}


// --- Menus and questions ---

// Fills menus with Indonesia, the provinces, and the kabupaten of every province. `more` can add
// a group of other places after the provinces: a label and a list. It gives back a function that
// puts the kabupaten of one province first in the first menu, so they are easy to find.
export function fillPlaceMenus(menus, provinces, membersOf, more, islands) {
  for (const menu of menus) {
    find(menu).append(
      option("ID", "Indonesia"),
      ...(islands ? [optionGroup("Islands", islands.map(({ id, name }) => option(id, name)))] : []),
      optionGroup("Provinces", placeOptions(provinces)),
      ...(more ? [optionGroup(more.label, placeOptions(more.places))] : []),
      ...[...provinces].sort(byName).filter((province) => membersOf(province).length > 0)
        .map((province) => {
          const title = `Kabupaten and kota in ${province.name}`;
          const group = optionGroup(title, placeOptions(membersOf(province)));
          group.dataset.province = province.id;
          return group;
        }),
    );
  }
  const menu = find(menus[0]);
  const groups = [...menu.children].slice(1); // without Indonesia
  let first = "ID";
  return function putFirst(id) {
    if (id === first) return;
    menu.append(...groups); // back in the usual order
    const own = groups.find((group) => group.dataset.province === id);
    if (own) menu.children[0].after(own);
    first = id;
  };
}

// The bar with the menus stays in sight until the last figure
export function hideBarAfter(section) {
  addEventListener("scroll", () => {
    const isOver = section.getBoundingClientRect().bottom < 120;
    find("#follow").classList.toggle("follow--off", isOver);
  }, { passive: true });
}

export function setUpMoreQuestions() {
  find("#more").addEventListener("click", ({ target }) => {
    const isOpen = find("#more-questions").hidden;
    find("#more-questions").hidden = !isOpen;
    target.setAttribute("aria-expanded", isOpen);
    target.textContent = isOpen ? "Fewer questions" : "More questions";
  });
}


// --- Maps ---

export const mapFiles = {
  province: "/data/public/forest-loss/provinces.geojson",
  kabupaten: "/data/public/forest-loss/kabupaten.geojson",
};
export const wholeCountry = [94.5, 141.5, -11.5, 6.5]; // west, east, south, north

// One province with some room around it. The map is always 2.6 times as wide as it is tall.
export function zoomTo({ box: [west, east, south, north] }) {
  // There is more room below it, for the key of the colours.
  const height = 1.32 * Math.max(north - south, (east - west) / 2.6, 0.4);
  const [x, y] = [(west + east) / 2, (south + north) / 2 - 0.065 * height];
  return [x - 1.3 * height, x + 1.3 * height, y - height / 2, y + height / 2];
}

// A map whose file arrives late also draws late, and would cover what was chosen after it. So
// a map finishes one drawing before it starts another, and then only draws the newest.
const nextDrawing = new Map();
export async function drawInTurn(map, drawing) {
  const isBusy = nextDrawing.has(map);
  nextDrawing.set(map, drawing);
  if (isBusy) return;
  const isEmpty = !map.querySelector(".choroplethlocation");
  if (isEmpty) await new Promise((done) => map.once("plotly_afterplot", done));
  while (nextDrawing.get(map)) {
    const drawIt = nextDrawing.get(map);
    nextDrawing.set(map, null);
    await drawIt().catch(() => {}); // a file that fails must not stop the next drawing
  }
  nextDrawing.delete(map);
}

// Colours the areas of a large map. `blueOf` gives the number of a colour, from 0 to 5. The
// chosen area gets a thick outline: a black one would not show on navy, so there it is white.
export function colourMap(map, options) {
  const { file, box, blueOf, textOf, isChosen, hasBorders, annotations } = options;
  // The chosen area comes last, or its neighbours would cover its border
  const areas = [...options.areas].sort((a, b) => isChosen(a) - isChosen(b));
  const [west, east, south, north] = box;
  const colourOf = (area) => !isChosen(area) || blueOf(area) === 5 ? "white" : "#003366";
  const thin = hasBorders ? 0.6 : 0.4;
  return Plotly.update(map, {
    geojson: file,
    locations: [areas.map((area) => area.id)],
    z: [areas.map(blueOf)],
    text: [areas.map(textOf)],
    "marker.line.color": [areas.map(colourOf)],
    "marker.line.width": [areas.map((area) => isChosen(area) ? 3 : thin)],
  }, {
    "geo.lonaxis.range": [west, east],
    "geo.lataxis.range": [south, north],
    annotations,
  });
}

// plotly's own click event needs a mouse to hover first, so it misses taps on a phone. And after
// hovering, plotly stops the click of the browser. So this listens before plotly does (`true`),
// and looks for the shape under the mouse or finger itself. `choose` gets what plotly keeps with
// that shape.
export function onShapeClick(box, selector, choose) {
  box.addEventListener("click", ({ target, clientX, clientY }) => {
    if (target.closest("button")) return; // a button that lies on the map
    const shape = shapeAt(box, selector, clientX, clientY);
    if (!shape) return;
    // The label belongs to the map before the click
    box.querySelectorAll(".hoverlayer > *").forEach((label) => label.remove());
    choose(shape);
  }, true);
}
// Also looks a few pixels around that point, because some areas are very small
function shapeAt(map, selector, x, y) {
  const shapes = [...map.querySelectorAll(selector)].reverse(); // the top one first
  for (const [dx, dy] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
    const shape = shapes.find((shape) => shape.isPointInFill(
      new DOMPoint(x + dx, y + dy).matrixTransform(shape.getScreenCTM().inverse())));
    if (shape) return shape.__data__;
  }
}

// The small maps use the file of the large map, because plotly keeps the files it has read.
// Every area is kept twice: exact, for a province that fills the small map, and with few
// points, for all of Indonesia.
export function readOutlines(file) {
  return new Map(PlotlyGeoAssets[file].features.map(({ id, geometry }) => {
    const rings = geometry.coordinates.flat();
    const few = rings.map((ring) => ring
      .map((point) => point.map((number) => Math.round(number * 10) / 10))
      .filter((point, k, all) => k === 0 || String(point) !== String(all[k - 1])));
    const longest = Math.max(...few.map((ring) => ring.length));
    return [id, {
      exact: pathOf(rings),
      simple: pathOf(few.filter((ring) => ring.length > 4 || ring.length === longest)),
    }];
  }));
}
function pathOf(rings) {
  const path = new Path2D();
  for (const ring of rings) {
    ring.forEach(([x, y], k) => k === 0 ? path.moveTo(x, y) : path.lineTo(x, y));
    path.closePath();
  }
  return path;
}

// `colours` starts with the grey, and `colourAt` gives the number of the colour of an area
function drawTinyMap(canvas, areas, [west, east, , north], options) {
  const { size, detail, hasBorders, outlines, colours, colourAt } = options;
  canvas.width = size;
  canvas.height = size / 2.6;
  const scale = size / (east - west);
  const context = canvas.getContext("2d");
  context.setTransform(scale, 0, 0, -scale, -west * scale, north * scale);
  const paths = colours.map(() => new Path2D());
  for (const area of areas) {
    const outline = outlines.get(area.id);
    if (outline) paths[colourAt(area)].addPath(outline[detail]);
  }
  paths.forEach((path, k) => {
    context.fillStyle = colours[k];
    context.fill(path);
  });
  if (hasBorders) {
    context.lineWidth = devicePixelRatio * 0.5 / scale;
    context.strokeStyle = "white";
    paths.forEach((path) => context.stroke(path));
  }
}

// One small map for every year. Their colours change with what the page shows, and the number
// under each one follows the chosen place.
export function makeTinyMaps() {
  const buttons = findAll("[data-year]");
  let shown;
  return {
    // `describe` gives the number under a map, and a longer text for people who hear the page.
    // A year without data has no number.
    write(describe) {
      buttons.forEach((button, i) => {
        const { number, text } = describe(i);
        button.disabled = number === undefined;
        button.querySelector("span").textContent = number ?? "";
        button.setAttribute("aria-label", text);
      });
    },
    // `key` says what the maps show. Nothing is drawn when that is the same as before.
    colour({ key, areas, box, colourAt, ...options }) {
      const width = buttons[0].querySelector("canvas").clientWidth;
      const shows = [key, box, width].join();
      if (shows === shown || width === 0) return;
      shown = shows;
      buttons.forEach((button, i) => drawTinyMap(button.querySelector("canvas"), areas, box, {
        ...options, size: width * devicePixelRatio, colourAt: (area) => colourAt(area, i),
      }));
    },
  };
}

// `limits` are pairs: where a colour begins, and the label under it
export const colourKey = (limits, colours) => limits.map(([, label], k) =>
  `<span style="border-color: ${colours[k]}">${label}</span>`).join("");


// --- Lists with bars ---

// One row: a name, a bar, and a number. `bars` holds the CSS of each part of the bar.
export function rankingRow({ name, value, bars, isChosen, choose }) {
  const item = document.createElement("li");
  item.innerHTML = `<button type="button" aria-pressed="${isChosen}">
    <span class="ranking-name"></span>
    <span class="ranking-bar">${bars.map((bar) => `<i style="${bar}"></i>`).join("")}</span>
    <span class="ranking-value">${value}</span></button>`;
  item.querySelector(".ranking-name").textContent = name;
  item.firstChild.addEventListener("click", choose);
  return item;
}
export function rankingHeading(name, value = "") {
  const element = document.createElement("h3");
  element.innerHTML = `<span>${name}</span><span>${value}</span>`;
  return element;
}
// The longest bar of a list in all years, so the bars of two years can be compared. It is
// remembered, because it takes long to find.
const longest = new Map();
export function longestBar(name, list, years, valueOf) {
  const key = `${name} ${list.map((place) => place.id)}`;
  if (!longest.has(key)) {
    const values = list.flatMap((place) => years.map((_, k) => Math.abs(valueOf(place, k))));
    longest.set(key, Math.max(1e-9, ...values));
  }
  return longest.get(key);
}
// Scroll only the list to the chosen row, never the page
export function fillRanking(box, content) {
  box.replaceChildren(...content);
  const chosenRow = box.querySelector("[aria-pressed=true]");
  box.scrollTop = chosenRow ? chosenRow.offsetTop - box.clientHeight / 2 : 0;
}


// --- Charts ---

export const chartKey = (names, colours) =>
  names.map((name, k) => `<span style="--key: ${colours[k]}">${name}</span>`).join("");

// Every year has a label. On a phone they stand upright, or they would not fit.
const isNarrow = matchMedia("(max-width: 700px)");
export const yearLabels = () => isNarrow.matches
  ? { "xaxis.tickangle": -90, "margin.b": 36 }
  : { "xaxis.tickangle": 0, "margin.b": 22 };
export function turnYearLabels(ids) {
  isNarrow.addEventListener("change", () => {
    for (const id of ids) Plotly.relayout(chart(id), yearLabels());
  });
}

// Charts that fill the height beside another figure. plotly cannot do this on its own here,
// because its R package gives a chart a fixed size when the window changes.
export function fitChart(id) {
  const plot = chart(id);
  const { clientWidth: width, clientHeight: height } = plot;
  if (width === 0 || plot.layout.width === width && plot.layout.height === height) return;
  Plotly.relayout(plot, { width, height });
}
export function keepFitting(ids) {
  for (const id of ids) new ResizeObserver(() => fitChart(id)).observe(chart(id));
}


// --- Tables ---

// The table of all places. A column has a key, a title, `of` for its value, and `write` for how
// to write it. A column of words says so with `isWord`.
// `sorting` keeps the column to sort by, and `redraw` runs after a click on a column title.
export function makeTable({ sorting, redraw, choose, isChosen }) {
  const table = find("#table");

  // Values that are not known always come last
  function sort(places, columns, i) {
    const { of, isWord } = columns.find(({ key }) => key === sorting.key);
    return places.sort((a, b) => {
      const [first, second] = [of(a, i), of(b, i)];
      if (first === null || second === null) return (first === null) - (second === null);
      const order = isWord ? first.localeCompare(second) : first - second;
      return sorting.down ? -order : order;
    });
  }

  // Narrow screens have no room for all columns. They keep the one that is sorted by, and then
  // the ones in `order`. dashboard.css hides the others.
  function fill(places, columns, i, order) {
    const kept = [...new Set(["name", "province", sorting.key, ...order])];
    const [onPhone, onNarrow] = [kept.slice(0, 5), kept.slice(0, 8)];
    const classesOf = (key) => `column-${key}` + (onPhone.includes(key) ? "" : " not-on-phone") +
      (onNarrow.includes(key) ? "" : " not-on-narrow");

    const head = document.createElement("thead");
    head.insertRow().append(...columns.map((column) => heading(column, classesOf(column.key))));
    const body = document.createElement("tbody");
    body.append(...places.map((place) => {
      const row = document.createElement("tr");
      row.setAttribute("aria-selected", isChosen(place));
      for (const { key, of, write = String } of columns) {
        const cell = row.insertCell();
        cell.className = classesOf(key);
        cell.textContent = write(of(place, i), i);
      }
      row.addEventListener("click", () => choose(place));
      return row;
    }));
    table.replaceChildren(head, body);
  }

  function heading({ key, title, isWord }, classes) {
    const cell = document.createElement("th");
    cell.innerHTML = `<button type="button">${title}</button>`;
    cell.scope = "col";
    cell.className = classes;
    const direction = sorting.down ? "descending" : "ascending";
    cell.setAttribute("aria-sort", key === sorting.key ? direction : "none");
    cell.firstChild.addEventListener("click", () => {
      // Words start at A, numbers start at the highest
      sorting.down = key === sorting.key ? !sorting.down : !isWord;
      sorting.key = key;
      redraw();
    });
    return cell;
  }

  return { sort, fill };
}

// Each filter comes with the value that lets everything through
export function setUpFilters(filters, redraw) {
  for (const id of Object.keys(filters)) {
    find(`#${id}`).addEventListener("input", () => {
      redraw();
      find(".table-box").scrollTop = 0;
    });
  }
  find("#clear").addEventListener("click", () => {
    for (const [id, everything] of Object.entries(filters)) find(`#${id}`).value = everything;
    redraw();
  });
}


// --- Code to copy ---

// The code stands in a template until someone opens the section. In the lines that start with
// "my_", `settingsNow` puts what is chosen on the page: a value, and sometimes a name for the
// comment behind it. `noteFor` writes the sentence above the code.
export function setUpCode({ settingsNow, noteFor, onOpen }) {
  let parts = [];
  let shown = "setup";
  const partShown = () => parts.find((part) => part.dataset.part === shown);

  function show(name) {
    if (openTemplate("#code")) parts = findAll(".code-part");
    shown = name;
    for (const part of parts) part.hidden = part.dataset.part !== name;
    find("#code-title").textContent = partShown().dataset.title;
    find("#copy").textContent = "Copy this code";
    find(".code-box").scrollTop = 0;
    press("code", name);
    update();
  }

  function update() {
    if (parts.length === 0) return;
    const settings = settingsNow();
    for (const line of partShown().querySelectorAll("code > span")) {
      const setting = settings[line.textContent.match(/^my_\w+(?= +<-)/)?.[0]];
      if (!setting) continue;
      const [value, name] = setting;
      line.querySelector(".st, .dv").textContent = value;
      if (name) line.querySelector(".co").textContent = `# ${name}`;
    }
    find("#code-note").textContent = noteFor(partShown());
  }

  findAll(".code-list [data-code]").forEach((button) => button.addEventListener("click", () => {
    show(button.dataset.code);
    // On a small screen the code is below the list
    if (matchMedia("(max-width: 1099px)").matches) find(".code-column").scrollIntoView();
  }));
  // The small buttons beside the figures also go to the code
  findAll(".code-link").forEach((button) => button.addEventListener("click", () => {
    show(button.dataset.code);
    openSection("#code");
  }));
  find("#code").addEventListener("toggle", ({ target }) => {
    if (!target.open) return;
    if (parts.length === 0) show(shown);
    onOpen();
  });
  find("#copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(partShown().querySelector("code").textContent);
    find("#copy").textContent = "Copied";
  });
  return { update, parts: () => parts };
}
function openSection(id) {
  find(id).open = true;
  find(id).scrollIntoView();
}

// The sentence above the code. `words` says what is chosen, for every line that starts with
// "my_", and what the part "clean" is.
export function codeNote({ dataset: { part }, textContent }, words) {
  if (part === "clean") return words.clean;
  if (part === "setup") return "Run this once. After that, every figure below works.";
  if (!(Number(part) > 0)) {
    return "This is how the page itself was made. It does not run on its own.";
  }
  const settings = [...textContent.matchAll(/^my_(\w+) +<-/gm)].map(([, setting]) => setting);
  const list = settings.map((setting) => words[setting]).filter(Boolean).join(", ");
  return `Run the setup first. This code then uses what you chose: ${list}.`;
}


// --- Citations and sharing ---

export function setUpCiting() {
  find("#go-cite").addEventListener("click", () => openSection("#cite"));
  findAll(".copy-citation").forEach((button) => button.addEventListener("click", async () => {
    const citation = button.closest(".label").nextElementSibling;
    await navigator.clipboard.writeText(citation.textContent.trim());
    button.textContent = "Copied";
  }));
}

// A phone opens its own share menu, and a computer copies the link
export function setUpSharing() {
  find("#share").addEventListener("click", async ({ target }) => {
    const title = find(".dashboard header h1").textContent;
    const url = location.href;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title, url }).catch(() => {}); // closed without sharing
      return;
    }
    await navigator.clipboard.writeText(url);
    target.textContent = "Link copied";
    setTimeout(() => target.textContent = "Share this page", 2500);
  });
}


// --- Page address ---

// The address keeps what is chosen, so a link opens the same page for someone else. As the page
// opens at first, the address stays short.
export function saveInAddress(address, startAddress) {
  const isStart = address === startAddress;
  history.replaceState(null, "", isStart ? location.pathname + location.search : `#${address}`);
}


// --- Room for text ---

// Sentences change with every click. If their boxes changed too, the page would jump. So each
// box gets the height of the longest text it can show at this width, and no more than that.
// On a phone or tablet all texts fit exactly instead, without empty space.
const isStacked = matchMedia("(max-width: 1099px)");

// Makes one box tall enough for all these texts. `fill` puts a text in a hidden copy of the
// box, to measure it.
export function reserve(selector, texts, fill = (copy, text) => copy.innerHTML = text) {
  const box = find(selector);
  if (box.offsetWidth === 0) return; // in a closed section
  if (isStacked.matches) {
    box.style.minHeight = "";
    return;
  }
  const copy = box.cloneNode(true);
  Object.assign(copy.style, {
    position: "absolute", visibility: "hidden", boxSizing: "border-box",
    width: `${box.offsetWidth}px`, height: "auto", minHeight: 0,
  });
  box.parentElement.append(copy);
  const longest = [...texts].sort((a, b) => String(b).length - String(a).length).slice(0, 12);
  const heights = longest.map((text) => {
    fill(copy, text);
    return copy.getBoundingClientRect().height;
  });
  copy.remove();
  box.style.minHeight = `${Math.ceil(Math.max(...heights))}px`;
}

// The same for the title of a figure, where the text is only a part of the line
export function reserveTitle(id, titles, keys) {
  const line = find(`#${id}`).closest(".label");
  line.id ||= `${id}-line`;
  reserve(`#${line.id}`, titles.map((title, k) => [title, keys?.[k] ?? ""]), (copy, text) => {
    copy.querySelector(`#${id}`).innerHTML = text[0];
    const key = copy.querySelector(".chart-key");
    if (key) key.innerHTML = text[1];
  });
}

// Runs again when the window gets another width
export function onNewWidth(redraw) {
  let resizing;
  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === lastWidth) return; // on a phone, only the address bar went away
    lastWidth = innerWidth;
    clearTimeout(resizing);
    resizing = setTimeout(redraw, 150);
  });
}
