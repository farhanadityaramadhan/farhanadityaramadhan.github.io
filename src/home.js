// Home page: search bar, Contents panels, Graphics list, Projects carousel and Resources.

document.addEventListener("DOMContentLoaded", () => {
  setUpSearchBar();
  setUpContents();
  setUpGraphics();
  setUpProjects();
  setUpResources();
  loadPhotosOnScroll();
});

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// The search bar is only a picture of one: a click opens Quarto's own search.
function setUpSearchBar() {
  document.querySelector(".search-bar").addEventListener("click", (event) => {
    if (!event.target.matches("input, button")) return;
    document.querySelector("#quarto-search button").click();
  });
}

function setUpContents() {
  const panels = document.querySelectorAll(".contents-panel");
  panels.forEach((panel) =>
    panel.addEventListener("click", () => {
      panels.forEach((other) => other.classList.toggle("active", other === panel));
    })
  );
}

function setUpGraphics() {
  const track = document.getElementById("graphics-track");
  const posts = document.querySelectorAll("#graphics-source .quarto-post");
  if (posts.length === 0) return;
  track.append(...Array.from(posts, graphicsCard));

  const previous = document.getElementById("graphics-previous");
  const next = document.getElementById("graphics-next");
  makeScrollable([{ track, previous, next }], 4);
}

function setUpResources() {
  const lists = Array.from(document.querySelectorAll(".resources-list"), (list) => {
    const [previous, next] = list.querySelectorAll(".arrow-button");
    return { track: list.querySelector(".resources-track"), previous, next };
  });
  makeScrollable(lists, 3);
}

// Each list shows a few rows at a time, and its arrows move it by one row. All rows are
// as tall as the tallest one, so nothing on the page moves when a list scrolls.
function makeScrollable(lists, visible) {
  let rowHeight = 0;

  const show = (list) => {
    const rows = Array.from(list.track.children);
    const last = Math.max(0, rows.length - visible);
    list.position = clamp(list.position, 0, last);
    list.track.style.transform = `translateY(-${list.position * rowHeight}px)`;
    list.previous.parentElement.hidden = last === 0;
    list.previous.disabled = list.position === 0;
    list.next.disabled = list.position === last;
    // Keeps the Tab key out of the hidden rows.
    rows.forEach((row, i) => row.inert = i < list.position || i >= list.position + visible);
  };

  const fitRows = () => {
    lists.forEach(({ track }) => track.style.gridAutoRows = "");
    rowHeight = Math.max(...lists.map(({ track }) => track.offsetHeight / track.children.length));
    lists.forEach((list) => {
      const { track } = list;
      track.style.gridAutoRows = `minmax(${rowHeight}px, 1fr)`;
      track.parentElement.style.height = `${Math.min(visible, track.children.length) * rowHeight}px`;
      show(list);
    });
  };

  lists.forEach((list) => {
    const move = (step) => {
      list.position += step;
      show(list);
    };
    list.position = 0;
    list.previous.addEventListener("click", () => move(-1));
    list.next.addEventListener("click", () => move(1));
  });
  window.addEventListener("resize", fitRows);
  document.fonts.ready.then(fitRows);
  fitRows();
}

// Photos below the first screen start to load just before they come into view.
// In styles.css, .photos-on is what shows them.
function loadPhotosOnScroll() {
  const observer = new IntersectionObserver((sections) => {
    sections.filter((section) => section.isIntersecting).forEach(({ target }) => {
      target.classList.add("photos-on");
      observer.unobserve(target);
    });
  }, { rootMargin: "300px" });

  document.querySelectorAll(".highlight, .contents-strip, .projects-window")
    .forEach((section) => observer.observe(section));
}

// Turns one entry of Quarto's hidden list into a card.
function graphicsCard(post) {
  const text = (selector) => post.querySelector(selector)?.textContent.trim() ?? "";
  const div = (name, ...content) => {
    const element = document.createElement("div");
    element.className = name;
    element.append(...content);
    return element;
  };

  const categories = Array.from(post.querySelectorAll(".listing-category"), (tag) => tag.textContent);
  const [topic = "Graphic", ...others] = categories;
  const tags = others.length > 0 ? others : [text(".listing-subtitle")];

  const arrow = div("graphics-card-arrow", "↗");
  arrow.setAttribute("aria-hidden", "true");

  const card = document.createElement("a");
  card.className = "graphics-card";
  card.href = post.querySelector("a").href;
  card.append(
    div(
      "graphics-card-text",
      div("graphics-card-topic", topic),
      div("graphics-card-title", text(".listing-title")),
      div("graphics-card-description", text(".listing-description")),
      div("graphics-card-tags", ...tags.map((tag) => div("graphics-card-tag", tag))),
    ),
    arrow,
  );
  return card;
}

function setUpProjects() {
  const track = document.getElementById("projects-track");
  const tabs = document.querySelectorAll(".projects-tab");
  const viewAll = document.getElementById("projects-view-all");
  const previous = document.getElementById("projects-previous");
  const next = document.getElementById("projects-next");

  let position = 0;
  let visible = 1;
  let step = 0; // width of a card and the gap after it

  const move = (direction) => {
    const last = Math.max(0, track.children.length - visible);
    position = clamp(position + direction, 0, last);
    track.style.transform = `translateX(-${position * step}px)`;
    previous.disabled = position === 0;
    next.disabled = position === last;
  };

  // Fit as many cards of about 240px as there is room for: at least two, or one on
  // phones. The number of posts plays no part, so cards are the same size in every tab.
  const fitCards = () => {
    const room = parseFloat(getComputedStyle(track.parentElement).width);
    const gap = parseFloat(getComputedStyle(track).columnGap);
    visible = room < 400 ? 1 : Math.max(2, Math.floor((room + gap) / (240 + gap)));

    const width = (room - (visible - 1) * gap) / visible;
    step = width + gap;
    track.style.setProperty("--card-width", `${width}px`);
    move(0);
  };

  const showTab = (chosen) => {
    const name = chosen.dataset.tab;
    tabs.forEach((tab) => {
      tab.classList.toggle("active", tab === chosen);
      tab.setAttribute("aria-selected", tab === chosen);
    });
    viewAll.href = `webpages/projects/${name}.html`;
    viewAll.textContent = `View all ${chosen.textContent} →`;

    track.classList.add("changing");
    setTimeout(() => {
      const cards = document.querySelectorAll(`#projects-source-${name} .g-col-1`);
      track.replaceChildren(...Array.from(cards, (card) => card.cloneNode(true)));
      // Behind the glass strip of a card lies its own picture (see .card::before).
      track.querySelectorAll(".card").forEach((card) => {
        const picture = card.querySelector("img");
        if (picture) card.style.setProperty("--cover", `url("${picture.src}")`);
      });
      // Quarto's tags filter lists. Here a click should open the post instead.
      track.querySelectorAll(".listing-category").forEach((tag) => tag.removeAttribute("onclick"));

      position = 0;
      fitCards();
      track.classList.remove("changing");
    }, 150);
  };

  tabs.forEach((tab) => tab.addEventListener("click", () => showTab(tab)));
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitCards, 150);
  });

  let touchStart = 0;
  track.addEventListener("touchstart", (event) => {
    touchStart = event.changedTouches[0].clientX;
  }, { passive: true });
  track.addEventListener("touchend", (event) => {
    const distance = event.changedTouches[0].clientX - touchStart;
    if (Math.abs(distance) > 45) move(distance < 0 ? 1 : -1);
  });

  // Without a mouse, the first tap shows a card's details and the second opens it.
  if (window.matchMedia("(hover: none)").matches) {
    document.addEventListener("click", (event) => {
      const tapped = event.target.closest("#projects-track .g-col-1");
      if (tapped?.classList.contains("revealed")) return;
      if (tapped) event.preventDefault();
      track.querySelectorAll(".revealed").forEach((card) => card.classList.remove("revealed"));
      tapped?.classList.add("revealed");
    });
  }

  showTab(tabs[0]);
}
