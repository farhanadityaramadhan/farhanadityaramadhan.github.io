// Connects the maps, charts, tables, and controls of the forest page.
// forest-loss.qmd writes the data first: `years`, `places` (Indonesia and its provinces),
// `kabupaten`, `concessions`, and the colours.
//
// In order: places, numbers, the nine views, drawing, the sentence, questions, map, tiny maps,
// ranking, charts, concessions, table, controls, code, page address, room for text.
// Every click changes `chosen` and then calls draw().

window.addEventListener("load", () => {
  const find = (selector) => document.querySelector(selector);
  const findAll = (selector) => [...document.querySelectorAll(selector)];
  const chart = (id) => find(`#${id} .js-plotly-plot`);

  const [firstYear, lastYear] = [years[0], years.at(-1)];
  const end = years.length - 1;
  const lastPulp = years.indexOf(2024); // the pulpwood numbers stop here

  // --- Places ---

  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  const runningTotal = (numbers) => {
    let total = 0;
    return numbers.map((number) => total += number ?? 0);
  };
  const byName = (a, b) => a.name.localeCompare(b.name);

  // To keep the page small, a single 0 stands for "0 in every year", and the emissions of a
  // kabupaten are in thousand tonnes. Undo both, so a kabupaten works like a province.
  for (const place of kabupaten) {
    const inFull = (numbers) => numbers.length === 1 ? years.map(() => 0) : numbers;
    const inTonnes = (numbers) => inFull(numbers).map((number) => number * 1000);
    place.loss = inFull(place.loss);
    place.palm = inFull(place.palm);
    place.pulp = inFull(place.pulp);
    place.clearing = inTonnes(place.clearing);
    place.peat = inTonnes(place.peat);
  }

  function addTotals(place) {
    place.lost = runningTotal(place.loss);
    place.palmTotal = runningTotal(place.palm);
    place.pulpTotal = runningTotal(place.pulp);
    place.clearingTotal = runningTotal(place.clearing);
    place.peatTotal = runningTotal(place.peat);
  }
  const allPlaces = [...places, ...kabupaten];
  allPlaces.forEach(addTotals);

  const byId = new Map(allPlaces.map((place) => [place.id, place]));
  const country = byId.get("ID");
  const provinces = places.filter((place) => place !== country);
  const isKabupaten = (place) => Boolean(place.province);
  const provinceOf = (place) => isKabupaten(place) ? byId.get(place.province) : place;
  const oneStepBack = (place) => isKabupaten(place) ? provinceOf(place) : country;
  const kabupatenOf = (province) =>
    kabupaten.filter((place) => province === country || place.province === province.id);

  // From west to east, so the ranking reads like the map
  const islandNames = [
    "Sumatera", "Jawa", "Kalimantan", "Bali and Nusa Tenggara", "Sulawesi", "Maluku", "Papua",
  ];
  const islands = islandNames.map((name) => {
    const members = provinces.filter((place) => place.island === name);
    const island = { name, provinces: members, start: sum(members.map((place) => place.start)) };
    for (const key of ["loss", "palm", "pulp", "clearing", "peat"]) {
      island[key] = years.map((_, i) => sum(members.map((place) => place[key][i])));
    }
    addTotals(island);
    return island;
  });


  // --- Numbers ---

  const outOf = (part, whole) => whole > 0 ? 100 * part / whole : 0;
  const hectares = (value) => {
    if (value >= 1e6) return `${(value / 1e6).toFixed(value < 1e7 ? 2 : 1)} million`;
    return Number(value.toPrecision(3)).toLocaleString("en");
  };
  // For narrow columns: 1.80m, 104k
  const inShort = (value) => {
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)}m`;
    return value >= 1e4 ? `${Number((value / 1000).toPrecision(3))}k` : hectares(value);
  };
  const percent = (value) => {
    if (value === 0) return "0%";
    if (value < 0.05) return "<0.1%";
    return `${value.toFixed(value < 9.95 ? 1 : 0)}%`;
  };
  const tonnes = (value) => {
    if (value === 0) return "0";
    const millions = value / 1e6;
    if (millions < 0.05) return "<0.1";
    const digits = millions < 9.95 ? 1 : 0;
    return millions.toLocaleString("en", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  };

  // The average loss a year in the five years up to year number i, and in the five before
  const averageNow = (numbers, i) => sum(numbers.slice(i - 4, i + 1)) / 5;
  const averageBefore = (numbers, i) => sum(numbers.slice(i - 9, i - 4)) / 5;
  const paceNow = (place, i) => averageNow(place.loss, i);
  const paceBefore = (place, i) => averageBefore(place.loss, i);
  const whole = (value) => hectares(Math.round(value));
  const yearsNow = (i) => `${years[i - 4]} to ${years[i]}`;
  const yearsBefore = (i) => `${years[i - 9]} to ${years[i - 5]}`;
  const firstPace = 9; // this needs ten years, so it starts in 2010
  // For numbers that are added up since the first year, such as "2001 to 2025"
  const sinceStart = (i, last = end) => {
    const year = years[Math.min(i, last)];
    return year === firstYear ? `in ${year}` : `${firstYear} to ${year}`;
  };

  const plusOrMinus = (value, write = whole) => {
    if (Math.abs(value) < 0.5) return "0";
    return (value > 0 ? "+" : "\u2212") + write(Math.round(Math.abs(value)));
  };
  // The number of the year with the most loss, up to year number i
  const worstIndex = (place, i) => {
    const losses = place.loss.slice(0, i + 1);
    return losses.indexOf(Math.max(...losses));
  };


  // --- The nine views ---

  // Oil palm, pulpwood, and the rest, as percentages of the forest lost by the end of a year
  const partsReplaced = (place, i) => {
    const last = Math.min(i, lastPulp);
    const [palm, pulp] = [place.palmTotal[last], place.pulpTotal[last]]
      .map((part) => outOf(part, place.lost[last]));
    return [palm, pulp, place.lost[last] > 0 ? Math.max(0, 100 - palm - pulp) : 0];
  };
  // The bars of every year chart use these, so a colour means the same in each view
  const barColours = {
    chosen: blues[4], // the year, or years, a view is about
    before: blues[2], // the years they are compared with
    other: blues[0], // all other years, and forest that became something else
    palm: blues[3],
    pulp: blues[1],
  };
  const forBoth = (colours) => ({ province: colours, kabupaten: colours });

  // Every part of the page reads what it shows from here.
  // colours: where each of the five blues begins, and the label under it. They stay the same
  //          in every year, so years can be compared.
  // of:      the number for a place, by the end of a year
  // yearly:  the bars for one place, in one to three layers
  // digits:  how the charts write a number
  // flow:    what is added up per five years, to see where it was
  // isTotal: whether it is added up since the first year, so the titles say so
  // Some views also have their own first year, titles, tooltip, or colours for the bars.
  const views = {
    share: {
      title: "Share of forest lost",
      isTotal: true,
      unit: "of its forest was lost",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [10, "10"], [20, "20"], [40, "40% or more"]]),
      of: (place, i) => outOf(place.lost[i], place.start),
      yearlyTitle: "Forest lost each year, as a share of the forest in 2001",
      yearlyDigits: ".2f",
      yearlySuffix: "%",
      yearly: (place) => [["Lost", place.loss.map((loss) => outOf(loss, place.start))]],
      explain: "How much of its forest a place has lost since 2001. For example, 12% means that " +
        "of every 100 hectares of primary forest in 2001, 12 are gone.",
    },
    lost: {
      title: "Hectares of forest lost",
      isTotal: true,
      unit: "hectares lost",
      write: hectares,
      writeShort: inShort,
      digits: ",.0f",
      colours: {
        province: [[0, "0"], [5e4, "50k"], [2e5, "200k"], [5e5, "500k"], [1e6, "1m or more"]],
        kabupaten: [[0, "0"], [1e3, "1k"], [1e4, "10k"], [5e4, "50k"], [1.5e5, "150k or more"]],
      },
      of: (place, i) => place.lost[i],
      yearlyTitle: "Forest lost each year, in hectares",
      yearly: (place) => {
        const pulp = place.pulp.map((number) => number ?? 0);
        const other = place.loss.map((loss, i) => Math.max(0, loss - place.palm[i] - pulp[i]));
        return [
          ["Oil palm", place.palm],
          ["Pulpwood (until 2024)", pulp],
          ["Other or unknown", other],
        ];
      },
      explain: "How many hectares of primary forest were lost in total, from 2001 to the end of " +
        "the year you choose.",
    },
    left: {
      title: "Hectares of forest left",
      unit: "hectares left",
      write: hectares,
      writeShort: inShort,
      digits: ",.0f",
      colours: {
        province: [[0, "0"], [5e5, "0.5m"], [2e6, "2m"], [5e6, "5m"], [7e6, "7m or more"]],
        kabupaten: [[0, "0"], [1e4, "10k"], [1e5, "100k"], [3e5, "300k"], [1e6, "1m or more"]],
      },
      of: (place, i) => Math.max(0, place.start - place.lost[i]),
      yearlyTitle: "Forest left at the end of each year, in hectares",
      yearly: (place) => [["Left", years.map((_, i) => views.left.of(place, i))]],
      explain: "How many hectares of primary forest were still standing at the end of the year " +
        "you choose.",
    },
    pace: {
      title: "Change in hectares lost a year",
      unit: "hectares a year more or less than in the five years before",
      write: plusOrMinus,
      writeShort: (value) => plusOrMinus(value, inShort),
      digits: "+,.0f",
      first: firstPace,
      colours: {
        province: [
          [-Infinity, "Slower"], [-5000, "\u22125k"], [-500, "\u2212500"], [500, "+500"],
          [5000, "+5k or more"],
        ],
        kabupaten: [
          [-Infinity, "Slower"], [-1000, "\u22121k"], [-100, "\u2212100"], [100, "+100"],
          [1000, "+1k or more"],
        ],
      },
      of: (place, i) => {
        const last = Math.max(i, firstPace);
        return paceNow(place, last) - paceBefore(place, last);
      },
      tooltip: (place, i) =>
        `${whole(paceNow(place, i))} hectares lost a year from ${yearsNow(i)}<br>` +
        `${whole(paceBefore(place, i))} hectares lost a year from ${yearsBefore(i)}`,
      yearlyTitle: "Forest lost each year, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Lost", place.loss]],
      yearlyKey: (place, i) => ({
        names: [yearsNow(i), yearsBefore(i), "Other years"],
        colours: [barColours.chosen, barColours.before, barColours.other],
        colourOf(k) {
          if (k > i || k < i - 9) return barColours.other;
          return k > i - 5 ? barColours.chosen : barColours.before;
        },
      }),
      explain: (i) => `Is forest loss getting faster or slower? This compares ${yearsNow(i)} ` +
        `with the five years before (${yearsBefore(i)}). \u22121,000 means 1,000 hectares a ` +
        "year less than before, so slower.",
    },
    worst: {
      title: "Year with the most forest loss",
      unit: "is the year with the most forest loss so far",
      write: (year) => year ? String(year) : "None",
      digits: ".0f",
      colours: forBoth([
        [2001, "2001"], [2006, "2006"], [2011, "2011"], [2016, "2016"], [2021, "2021 or later"],
      ]),
      of: (place, i) => place.lost[i] === 0 ? 0 : years[worstIndex(place, i)],
      tooltip: (place, i) => {
        if (place.lost[i] === 0) return "Lost no primary forest";
        const worst = worstIndex(place, i);
        return `Lost the most in ${years[worst]}: ${hectares(place.loss[worst])} hectares`;
      },
      isTimeline: true, // the ranking shows a mark on a line of years instead of a bar
      yearlyTitle: "Forest lost each year, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Lost", place.loss]],
      yearlyKey: (place, i) => ({
        names: [`Year with the most loss up to ${years[i]}`, "Other years"],
        colours: [barColours.chosen, barColours.other],
        colourOf: (k) => place.lost[i] > 0 && k === worstIndex(place, i)
          ? barColours.chosen
          : barColours.other,
      }),
      upRange: [firstYear - 1, lastYear + 1],
      explain: (i) => i === 0
        ? `The data starts in ${firstYear}, so this map can only show ${firstYear}. Choose a ` +
          "later year to compare. Grey places lost none."
        : `The year in which a place lost the most primary forest, from ${firstYear} to ` +
          `${years[i]}. Darker means more recent. Grey places lost none.`,
    },
    replaced: {
      title: "Lost forest that became oil palm or pulpwood",
      isTotal: true,
      unit: "of its lost forest became oil palm or pulpwood",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [15, "15"], [30, "30"], [50, "50% or more"]]),
      of: (place, i) => sum(partsReplaced(place, i).slice(0, 2)),
      lastKnown: lastPulp,
      tooltip: (place, i) => {
        const [palm, pulp, other] = partsReplaced(place, i).map(percent);
        return `Of its lost forest:<br>${palm} became oil palm<br>${pulp} became pulpwood<br>` +
          `${other} is other or unknown`;
      },
      rankingTitle: (i) =>
        `Oil palm (dark), pulpwood (light), ${sinceStart(i, lastPulp)}`,
      yearlyTitle: "Forest lost each year, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => views.lost.yearly(place),
      flow: (place, k) => place.palm[k] + (place.pulp[k] ?? 0),
      isRate: true,
      flowTitle: "Became oil palm or pulpwood",
      sortBy: "palm", // the column of the table to sort by
      explain: "What the land became after the forest was cleared. 30% means that of every 100 " +
        "hectares lost, 30 became a large oil palm or pulpwood plantation in the same year. " +
        "These numbers stop in 2024.",
    },
    palm: {
      title: "Share of the lost forest that became oil palm",
      isTotal: true,
      unit: "of its lost forest became oil palm",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [10, "10"], [20, "20"], [30, "30% or more"]]),
      of: (place, i) => outOf(place.palmTotal[i], place.lost[i]),
      yearlyTitle: "Forest lost each year that became oil palm, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Oil palm", place.palm]],
      barColour: barColours.palm,
      rankingTitle: (i) => `Became oil palm, ${sinceStart(i)}`,
      flow: (place, k) => place.palm[k],
      isRate: true, // Figure 4 shows which part of the lost forest it was
      flowTitle: "Lost forest that became oil palm",
      explain: "How much of the lost forest became oil palm. 13% means that of every 100 " +
        "hectares lost, 13 became a large oil palm plantation in the same year. Small farmers " +
        "are not counted.",
    },
    pulp: {
      title: "Share of the lost forest that became pulpwood",
      isTotal: true,
      unit: "of its lost forest became pulpwood",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [1, "1"], [5, "5"], [10, "10"], [20, "20% or more"]]),
      of: (place, i) => partsReplaced(place, i)[1],
      lastKnown: lastPulp,
      yearlyTitle: "Forest lost each year that became pulpwood, in hectares (until 2024)",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Pulpwood", place.pulp]],
      barColour: barColours.pulp,
      rankingTitle: (i) => `Became pulpwood, ${sinceStart(i, lastPulp)}`,
      flow: (place, k) => place.pulp[k] ?? 0,
      isRate: true,
      flowTitle: "Lost forest that became pulpwood",
      explain: "How much of the lost forest became pulpwood, which is trees for making paper. " +
        "24% means that of every 100 hectares lost, 24 became a plantation of these trees in " +
        "the same year. The numbers stop in 2024.",
    },
    co2: {
      title: "CO2 from oil palm, in million tonnes",
      isTotal: true,
      unit: "million tonnes of CO2",
      write: tonnes,
      digits: ",.1f",
      chartScale: 1e-6, // the charts show million tonnes
      colours: {
        province: [[0, "0"], [1e7, "10"], [1e8, "100"], [3e8, "300"], [7e8, "700 or more"]],
        kabupaten: [[0, "0"], [1e5, "0.1"], [1e6, "1"], [1e7, "10"], [5e7, "50 or more"]],
      },
      of: (place, i) => place.clearingTotal[i] + place.peatTotal[i],
      yearlyTitle: "CO2 each year, million tonnes",
      rankingTitle: (i) => `CO2, million tonnes, ${sinceStart(i)}`,
      yearly: (place) => {
        const layers = [
          ["Clearing land", place.clearing],
          ["Drained peat (from 2004)", place.peat],
        ];
        if (place.fires) layers.push(["Peat fires (2015 to 2024)", place.fires]);
        const inMillions = (numbers) => numbers.map((number) => (number ?? 0) / 1e6);
        return layers.map(([name, numbers]) => [name, inMillions(numbers)]);
      },
      flow: (place, k) => place.clearing[k] + place.peat[k],
      flowTitle: "Where the CO2 came from",
      totalName: "Million tonnes",
      writeTotal: tonnes,
      explain: "How much CO2 large oil palm companies released since 2001, by clearing land and " +
        "by draining peat, a wet soil full of carbon. Peat fires are not counted.",
    },
  };

  // Which of the five blues a value gets, from 1 to 5. It is 0, or grey, below the first limit.
  const blueOf = (view, value, level) =>
    view.colours[level].filter(([limit]) => value >= limit).length;
  const colourOf = (blue) => blue === 0 ? grey : blues[blue - 1];
  const explanation = ({ explain }, i) => typeof explain === "function" ? explain(i) : explain;
  const tooltipOf = (view, place, i) =>
    view.tooltip?.(place, i) ?? `${view.write(view.of(place, i))} ${view.unit}`;


  // --- Drawing ---

  const riau = byId.get("ID-14"); // lost the largest share
  const chosen = {
    place: country,
    other: riau,
    measure: "share", // what Figure 10 compares, and how: "each" year, "total", or "growth"
    mode: "each",
    year: lastYear,
    view: "share",
    level: "kabupaten",
    concession: null,
    span: "all", // the years of the concessions: "all", or one year
  };

  function draw({ keepAnswer = false, hold = true } = {}) {
    const keepInPlace = holdPage();
    if (chosen.other === chosen.place) {
      chosen.other = chosen.place === country ? riau : oneStepBack(chosen.place);
    }
    const view = views[chosen.view];
    chosen.year = Math.max(chosen.year, years[view.first ?? 0]);
    followView();
    const i = years.indexOf(chosen.year);

    if (keepAnswer) drawReading();
    else showAnswer(); // the page now shows something else than the answer
    find("#explain").textContent = explanation(view, i);
    findAll(".place-name").forEach((element) => element.textContent = chosen.place.name);
    drawControls();
    drawMap(i, view);
    drawTinyMaps(view);
    drawRanking(i, view);
    drawPeriods(view);
    drawSoon("#yearly-chart", () => drawYearly(i, view));
    drawSoon("#concessions-map", drawConcessions);
    drawSoon("#compare-chart", () => drawComparison(i, view));
    drawSoon("#table", drawTable);
    drawSoon("#copy", updateCode);
    saveInAddress();
    if (hold) keepInPlace();
  }

  // Texts can get a line longer or shorter. This remembers where the figure in the middle of
  // the screen is, and gives back a function that scrolls just as far as it has moved.
  const figures = [
    "#map", "#ranking", ".tiny-maps", "#periods", "#yearly-chart", "#concessions-map",
    "#concessions", "#concessions-yearly", "#compare", "#compare-chart", ".table-box", "#dots",
  ].map(find);
  function holdPage() {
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
  }

  // Sections on the screen are drawn at once, so a click feels fast. The others follow when
  // nothing has been clicked for a moment, or as soon as they come near the screen. A section
  // with a template always waits until it comes near.
  const onScreen = new Set();
  const waiting = new Map();
  let pause;
  const observer = new IntersectionObserver((sections) => {
    for (const { target, isIntersecting } of sections) {
      onScreen[isIntersecting ? "add" : "delete"](target);
      if (isIntersecting) drawWaiting(target);
    }
  }, { rootMargin: "400px" });
  findAll(".section").forEach((section) => observer.observe(section));

  function drawWaiting(section) {
    const drawIt = waiting.get(section);
    if (!drawIt) return;
    waiting.delete(section);
    const keepInPlace = holdPage();
    drawIt();
    keepInPlace();
  }
  function drawSoon(selector, drawIt) {
    const section = find(selector).closest(".section");
    waiting.set(section, drawIt);
    if (onScreen.has(section)) drawWaiting(section);
    clearTimeout(pause);
    pause = setTimeout(() => [...waiting.keys()]
      .filter((section) => !section.querySelector("template"))
      .forEach(drawWaiting), 250);
  }

  // Puts the content of a template on the page. Says whether there was one to open.
  function openTemplate(selector) {
    const template = find(`${selector} template`);
    template?.replaceWith(template.content);
    return Boolean(template);
  }


  // --- The sentence beside the title ---

  // The size of DKI Jakarta in hectares, to give big numbers a scale
  const jakarta = 66401;
  const comparedWithJakarta = (value) => {
    if (value < 1.5 * jakarta) return "";
    return `, about ${hectares(Math.round(value / jakarta))} times the size of Jakarta`;
  };
  const inWords = (number) => number.replace("<", "less than ");

  const inPeriodTo = (last) =>
    last === firstYear ? `In <b>${last}</b>` : `From ${firstYear} to <b>${last}</b>`;

  function sentence(i, { place, view } = chosen) {
    const province = isKabupaten(place) ? ` (${provinceOf(place).name})` : "";
    const name = `<b>${place.name}${province}</b>`;
    if (view !== "co2" && place.start < 1) {
      return `${name} had no primary forest left to lose at the start of 2001.`;
    }
    const isAboutLoss = !["co2", "left", "pace"].includes(view);
    if (isAboutLoss && place.lost[i] === 0) {
      return `${inPeriodTo(years[i])}, ${name} lost no primary forest. ` +
        `It had ${hectares(place.start)} hectares at the start of 2001.`;
    }
    return sentences[view](place, i, name);
  }

  const sentences = {
    share({ lost, start, loss }, i, name) {
      const thisYear = i === 0
        ? ""
        : ` In ${years[i]} alone, it lost ${hectares(loss[i])} hectares.`;
      return `${inPeriodTo(years[i])}, ${name} lost <b>${hectares(lost[i])} hectares</b> of ` +
        `primary forest${comparedWithJakarta(lost[i])}. That is ` +
        `<b>${inWords(percent(outOf(lost[i], start)))}</b> of the forest it had at the start of ` +
        `2001.${thisYear}`;
    },
    lost: (...place) => sentences.share(...place),
    left(place, i, name) {
      const left = views.left.of(place, i);
      const share = outOf(left, place.start);
      const howMuch = share > 99.5 ? "more than 99%" : inWords(percent(share));
      const compared = place.lost[i] === 0
        ? "all the primary forest"
        : `${howMuch} of the ${hectares(place.start)} hectares`;
      return `At the end of <b>${years[i]}</b>, ${name} still had <b>${hectares(left)} ` +
        `hectares</b> of primary forest${comparedWithJakarta(left)}. That is ${compared} it had ` +
        "at the start of 2001.";
    },
    pace(place, i, name) {
      const [now, before] = [paceNow(place, i), paceBefore(place, i)];
      if (now === 0 && before === 0) {
        return `From ${years[i - 9]} to <b>${years[i]}</b>, ${name} lost no primary forest.`;
      }
      const difference = views.pace.of(place, i);
      const result = Math.abs(difference) < 0.5
        ? "That is <b>about the same</b>."
        : `That is <b>${whole(Math.abs(difference))} hectares a year ` +
          `${difference > 0 ? "more" : "less"}</b>.`;
      return `From ${yearsBefore(i)}, ${name} lost ${whole(before)} hectares of primary forest a ` +
        `year on average. From ${yearsNow(i)}, it lost ${whole(now)} a year. ${result}`;
    },
    worst({ lost, loss }, i, name) {
      if (i === 0) {
        return `In <b>${firstYear}</b>, ${name} lost ${hectares(lost[i])} hectares of primary ` +
          "forest. The data starts in this year, so there is no earlier year to compare it with.";
      }
      const worst = worstIndex({ loss }, i);
      const share = inWords(percent(outOf(loss[worst], lost[i])));
      return `${inPeriodTo(years[i])}, ${name} lost the most primary forest in ` +
        `<b>${years[worst]}</b>: <b>${hectares(loss[worst])} hectares</b>. That is ${share} of ` +
        `the ${hectares(lost[i])} hectares it lost in all those years together.`;
    },
    replaced(place, i, name) {
      const last = Math.min(i, lastPulp);
      const [palm, pulp, other] = partsReplaced(place, i).map((part) => inWords(percent(part)));
      const period = inPeriodTo(years[last]);
      if (place.lost[last] === 0) return `${period}, ${name} lost no primary forest.`;
      return `${period}, ${name} lost ${hectares(place.lost[last])} hectares of primary ` +
        `forest. Oil palm replaced <b>${palm}</b> of it and trees for paper <b>${pulp}</b>. For ` +
        `the other <b>${other}</b>, the data does not say what replaced it.`;
    },
    palm: (place, i, name) => planted("oil palm", place.palmTotal[i], place, i, name),
    pulp(place, i, name) {
      const last = Math.min(i, lastPulp);
      return planted("trees for paper", place.pulpTotal[last], place, last, name);
    },
    co2(place, i, name) {
      const [clearing, peat] = [place.clearingTotal[i], place.peatTotal[i]];
      const period = inPeriodTo(years[i]);
      if (clearing + peat === 0) {
        return `${period}, the oil palm of large companies released no CO2 in ${name}, ` +
          "according to this data.";
      }
      const sources = clearing === 0 || peat === 0
        ? `All of it came from ${peat === 0 ? "clearing land" : "draining peat soil"}.`
        : `Of that, ${inWords(tonnes(clearing))} million came from clearing land and ` +
          `${inWords(tonnes(peat))} million from draining peat soil.`;
      return `${period}, the oil palm of large companies in ${name} released ` +
        `<b>${inWords(tonnes(clearing + peat))} million tonnes</b> of CO2. ${sources}`;
    },
  };

  function planted(what, area, { lost }, i, name) {
    const loss = `${inPeriodTo(years[i])}, ${name} lost ${hectares(lost[i])} hectares of ` +
      "primary forest. ";
    if (area === 0) {
      return `${loss}Large companies planted no ${what} there, according to this data.`;
    }
    return `${loss}Large companies planted ${what} on <b>${hectares(area)} hectares</b> of ` +
      `that land, which is <b>${inWords(percent(outOf(area, lost[i])))}</b> of the ` +
      "forest lost.";
  }


  // --- Questions ---

  const highest = (list, value) =>
    list.reduce((best, item) => value(item) > value(best) ? item : best);

  // For each question: what the page should show, and the answer in words, with the most
  // important ones in bold
  const bold = (text) => `<b>${text}</b>`;
  const questions = {
    most() {
      const byShare = highest(provinces, (place) => views.share.of(place, end));
      const bySize = highest(provinces, (place) => place.lost[end]);
      const share = percent(views.share.of(byShare, end));
      const size = hectares(bySize.lost[end]);
      return {
        show: { place: byShare, year: lastYear, view: "share", level: "kabupaten" },
        answer: byShare === bySize
          ? `${bold(byShare.name)}. It lost the most hectares (${bold(size)}) and also the ` +
            `largest share: ${bold(share)} of the primary forest it had in 2001 was gone by the ` +
            `end of ${lastYear}.`
          : `${bold(bySize.name)} lost the most hectares (${bold(size)}). ` +
            `${bold(byShare.name)} lost the largest share: ${bold(share)} of the ` +
            `primary forest it had in 2001.`,
      };
    },
    worst() {
      const i = worstIndex(country, end);
      const year = years[i];
      const top = highest(provinces, (place) => place.loss[i]);
      const share = percent(outOf(top.loss[i], country.loss[i]));
      return {
        show: { place: country, year: lastYear, view: "worst", level: "kabupaten" },
        answer: `${bold(year)}. Indonesia lost ` +
          `${bold(`${hectares(country.loss[i])} hectares`)} of primary forest in that one ` +
          `year, more than in any other year from ${firstYear} to ${lastYear}. Of that, ` +
          `${hectares(top.loss[i])} hectares (${share}) were in ${bold(top.name)}.`,
      };
    },
    slowing() {
      const [before, now] = [paceBefore(country, end), paceNow(country, end)];
      const lowest = country.loss.indexOf(Math.min(...country.loss));
      const since = lowest === end ? "" : " But the loss has gone up again since its lowest " +
        `year: from ${bold(hectares(country.loss[lowest]))} hectares in ${years[lowest]} to ` +
        `${bold(hectares(country.loss[end]))} in ${lastYear}.`;
      return {
        show: { place: country, year: lastYear, view: "pace", level: "kabupaten" },
        answer: `${bold(now < before ? "Yes" : "No")}. Indonesia lost about ` +
          `${bold(hectares(before))} hectares a year from ${yearsBefore(end)}, and about ` +
          `${bold(hectares(now))} a year from ${yearsNow(end)}.${now < before ? since : ""}`,
      };
    },
    worse() {
      const [first, second] =
        [...kabupaten].sort((a, b) => views.pace.of(b, end) - views.pace.of(a, end));
      const name = (place) => bold(`${place.name} (${provinceOf(place).name})`);
      const fromTo = (place) =>
        `from ${bold(whole(paceBefore(place, end)))} to ${bold(whole(paceNow(place, end)))}`;
      return {
        show: { place: first, other: second, year: lastYear, view: "pace", level: "kabupaten" },
        answer: `The loss went up the most in ${name(first)}, ${fromTo(first)} hectares a year, ` +
          `and in ${name(second)}, ${fromTo(second)}. This compares the average of ` +
          `${yearsBefore(end)} with ${yearsNow(end)}.`,
      };
    },
    replaced() {
      const palm = outOf(country.palmTotal[lastPulp], country.lost[lastPulp]);
      const pulp = outOf(country.pulpTotal[lastPulp], country.lost[lastPulp]);
      return {
        show: { place: country, year: lastYear, view: "replaced", level: "kabupaten" },
        answer: "Of all the forest lost from 2001 to 2024, large companies planted oil palm on " +
          `${bold(percent(palm))} and trees for paper on ${bold(percent(pulp))}. For the other ` +
          `${bold(percent(100 - palm - pulp))}, this data does not say what replaced the ` +
          "forest. Small farmers are in that last part.",
      };
    },
    where() {
      const sorted = [...kabupaten].sort((a, b) => b.lost[end] - a.lost[end]);
      const totals = runningTotal(sorted.map((place) => place.lost[end]));
      const count = totals.findIndex((total) => total >= totals.at(-1) / 2) + 1;
      return {
        show: { place: country, year: lastYear, view: "lost", level: "kabupaten" },
        answer: `${bold("Mostly in a few places")}. Just ${bold(count)} of the ` +
          `${kabupaten.length} kabupaten and kota account for half of all the primary ` +
          `forest lost from 2001 to ${lastYear}. ${bold(sorted[0].name)} lost the most: ` +
          `${bold(hectares(sorted[0].lost[end]))} hectares.`,
      };
    },
    palm() {
      const became = (period) =>
        outOf(inPeriod(country, period, views.palm.flow), inPeriod(country, period));
      const [before, now] = [periods[1], periods.at(-1)];
      const isLess = became(now) < became(before);
      return {
        show: { place: country, year: lastYear, view: "palm", level: "kabupaten" },
        answer: `${bold(isLess ? "Yes" : "No")}. Of the forest lost from ${before.join(" to ")}, ` +
          `${bold(percent(became(before)))} became large oil palm plantations. Of the ` +
          `forest lost from ${now.join(" to ")}, it was ` +
          `${bold(percent(became(now)))}. Figure 4 shows every five years.`,
      };
    },
    peat() {
      const millions = (number) => bold(`${tonnes(number)} million`);
      const firstPeat = country.peat.findIndex((number) => number > 0);
      const highest = country.clearing.indexOf(Math.max(...country.clearing));
      return {
        show: { place: country, year: lastYear, view: "co2", level: "kabupaten" },
        answer: `${bold("Yes")}, where it stands on drained peat. Trase estimates that this ` +
          `released ${millions(country.peat[end])} tonnes of CO2 in ${lastYear}, up from ` +
          `${millions(country.peat[firstPeat])} in ${years[firstPeat]}, because there is more ` +
          `oil palm on peat now. Clearing new land released ` +
          `${millions(country.clearing[end])} tonnes in ${lastYear}, down from ` +
          `${millions(country.clearing[highest])} in ${years[highest]}.`,
      };
    },
    moved() {
      const share = (name, period) => percent(outOf(
        inPeriod(islands.find((island) => island.name === name), period),
        inPeriod(country, period),
      ));
      const [first, last] = [periods[0], periods.at(-1)];
      const list = (period) => ["Sumatera", "Kalimantan", "Papua"].map((name) =>
        `${bold(share(name, period))} in ${name}`).join(", ").replace(/, ([^,]*)$/, ", and $1");
      return {
        show: { place: country, year: lastYear, view: "worst", level: "kabupaten" },
        answer: `${bold("Yes")}, from Sumatera to Kalimantan and Papua. From ` +
          `${first.join(" to ")}, Indonesia's forest loss was ${list(first)}. From ` +
          `${last.join(" to ")}, it was ${list(last)}. Figure 4 shows every island group.`,
      };
    },
  };

  // An answer takes the place of the sentence beside the title, until something else is chosen.
  // The first question, "start", brings back the page as it opened, with its first sentence.
  let asked = null;
  function showAnswer(question = null) {
    asked = question;
    drawReading();
  }
  function drawReading() {
    const isStart = !asked && addressOf(chosen) === startAddress;
    press("question", isStart ? "start" : asked);
    find("#reading").innerHTML =
      asked ? questions[asked]().answer : sentence(years.indexOf(chosen.year));
  }

  // Marks one button of a group as chosen
  function press(group, value) {
    findAll(`[data-${group}]`).forEach((button) =>
      button.setAttribute("aria-pressed", button.dataset[group] === String(value)));
  }


  // --- Map ---

  const map = chart("map");
  const equator = structuredClone([map.layout.annotations].flat()); // the word beside the line
  const shapes = {
    province: "/data/public/forest-loss/provinces.geojson",
    kabupaten: "/data/public/forest-loss/kabupaten.geojson",
  };
  const wholeCountry = [94.5, 141.5, -11.5, 6.5]; // west, east, south, north

  // One province with some room around it. The map is always 2.6 times as wide as it is tall.
  function zoomTo({ box: [west, east, south, north] }) {
    const height = 1.15 * Math.max(north - south, (east - west) / 2.6, 0.4);
    const [x, y] = [(west + east) / 2, (south + north) / 2];
    return [x - 1.3 * height, x + 1.3 * height, y - height / 2, y + height / 2];
  }

  // Such as "Share of forest lost, 2001 to 2025", or "Hectares of forest left, by 2025"
  function titleBy(view, i) {
    if (view.isTimeline) return `Year with the most loss, ${sinceStart(i)}`;
    return `${view.title}, ${view.isTotal ? sinceStart(i, view.lastKnown) : `by ${years[i]}`}`;
  }

  // What the maps show: which places, and which part of the world
  function mapArea() {
    const province = provinceOf(chosen.place);
    const isZoomed = chosen.level === "kabupaten" && province !== country;
    return {
      areas: chosen.level === "province" ? provinces : kabupatenOf(province),
      box: isZoomed ? zoomTo(province) : wholeCountry,
      isZoomed,
    };
  }

  // A map whose file arrives late also draws late, and would cover what was chosen after it. So
  // a map finishes one drawing before it starts another, and then only draws the newest.
  const nextDrawing = new Map();
  async function drawInTurn(map, drawing) {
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

  function drawMap(i, view) {
    const { place: chosenPlace, level } = chosen;
    const { areas, box, isZoomed } = mapArea();
    const isLit = (place) => place === chosenPlace;

    // A black outline would not show on navy, so there it is white
    const outline = blueOf(view, view.of(chosenPlace, i), level) === 5 ? "white" : "#1a1a1a";
    const thin = level === "province" || isZoomed ? 0.6 : 0.4;
    const [west, east, south, north] = box;
    drawInTurn(map, async () => {
      await Plotly.update(map, {
        geojson: shapes[level],
        locations: [areas.map((place) => place.id)],
        z: [areas.map((place) => blueOf(view, view.of(place, i), level))],
        text: [areas.map((place) => `<b>${place.name}</b><br>${tooltipOf(view, place, i)}`)],
        "marker.line.color": [areas.map((place) => isLit(place) ? outline : "white")],
        "marker.line.width": [areas.map((place) => isLit(place) ? 3 : thin)],
      }, {
        "geo.lonaxis.range": [west, east],
        "geo.lataxis.range": [south, north],
        annotations: isZoomed ? [] : equator,
      });
      readOutlines(level);
    });

    find("#map-title").textContent = titleBy(view, i);
    find("#back").hidden = !isZoomed;
    find("#back").textContent = `← All of ${oneStepBack(chosenPlace).name}`;
    find("#key").innerHTML = colourKey(view.colours[level]);
  }
  const colourKey = (colours) => colours.map(([, label], k) =>
    `<span style="border-color: ${blues[k]}">${label}</span>`).join("");

  // plotly's own click event needs a mouse to hover first, so it misses taps on a phone.
  // This looks for the shape under the finger instead, and then a few pixels around it. It
  // gives back what plotly keeps with that shape.
  function shapeAt(map, selector, x, y) {
    const shapes = [...map.querySelectorAll(selector)].reverse(); // the top one first
    for (const [dx, dy] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const shape = shapes.find((shape) => shape.isPointInFill(
        new DOMPoint(x + dx, y + dy).matrixTransform(shape.getScreenCTM().inverse())));
      if (shape) return shape.__data__;
    }
  }


  // --- Tiny maps ---

  // plotly keeps the map files it has read, so the small maps use the file of the large map.
  // Every area is kept twice: exact, for a province that fills the small map, and with few
  // points, for all of Indonesia.
  const outlines = {};
  function readOutlines(level) {
    if (outlines[level]) return;
    const { features } = PlotlyGeoAssets[shapes[level]];
    outlines[level] = new Map(features.map(({ id, geometry }) => {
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
    drawTinyMaps(views[chosen.view]);
  }
  function pathOf(rings) {
    const path = new Path2D();
    for (const ring of rings) {
      ring.forEach(([x, y], k) => k === 0 ? path.moveTo(x, y) : path.lineTo(x, y));
      path.closePath();
    }
    return path;
  }

  // Their colours change with the view and the province. The number under each one follows the
  // chosen place.
  const tinyMaps = findAll("[data-year]");
  let tinyMapsShow;
  function drawTinyMaps(view) {
    const { name } = chosen.place;
    find("#tiny-title").textContent = `The number under each map is for ${name}.`;
    tinyMaps.forEach((button, i) => {
      button.disabled = i < (view.first ?? 0);
      const number = view.of(chosen.place, i);
      const value = view.write(number);
      const short = view.writeShort?.(number) ?? value;
      button.querySelector("span").textContent = button.disabled ? "" : short;
      button.setAttribute("aria-label", button.disabled
        ? `${years[i]}: not enough years of data yet`
        : `${years[i]}, ${name}: ${value} ${view.unit}`);
    });

    const { level } = chosen;
    if (!outlines[level]) return; // the large map is still reading the file
    const { areas, box, isZoomed } = mapArea();
    const width = tinyMaps[0].querySelector("canvas").clientWidth;
    const shows = [chosen.view, level, box, width].join();
    if (shows === tinyMapsShow || width === 0) return;
    tinyMapsShow = shows;
    tinyMaps.forEach((button, i) => drawTinyMap(button.querySelector("canvas"), areas, box, {
      size: width * devicePixelRatio,
      detail: isZoomed ? "exact" : "simple",
      blueAt: (place) => i < (view.first ?? 0) ? 0 : blueOf(view, view.of(place, i), level),
    }));
  }

  function drawTinyMap(canvas, areas, [west, east, , north], { size, detail, blueAt }) {
    canvas.width = size;
    canvas.height = size / 2.6;
    const scale = size / (east - west);
    const context = canvas.getContext("2d");
    context.setTransform(scale, 0, 0, -scale, -west * scale, north * scale);
    const paths = [grey, ...blues].map(() => new Path2D());
    for (const place of areas) {
      const outline = outlines[chosen.level].get(place.id);
      if (outline) paths[blueAt(place)].addPath(outline[detail]);
    }
    paths.forEach((path, blue) => {
      context.fillStyle = colourOf(blue);
      context.fill(path);
    });
    if (detail === "exact" || chosen.level === "province") {
      context.lineWidth = devicePixelRatio * 0.5 / scale;
      context.strokeStyle = "white";
      paths.forEach((path) => context.stroke(path));
    }
  }


  // --- Ranking ---

  const tooSmall = 1000; // hectares lost. Below this, a share says very little
  const longestList = 100;

  // One row: a name, a bar, and a number. `bars` holds the CSS of each part of the bar.
  function rankingRow({ name, value, bars, isChosen, choose }) {
    const item = document.createElement("li");
    item.innerHTML = `<button type="button" aria-pressed="${isChosen}">
      <span class="ranking-name"></span>
      <span class="ranking-bar">${bars.map((bar) => `<i style="${bar}"></i>`).join("")}</span>
      <span class="ranking-value">${value}</span></button>`;
    item.querySelector(".ranking-name").textContent = name;
    item.firstChild.addEventListener("click", choose);
    return item;
  }
  function rankingHeading(name, value = "") {
    const element = document.createElement("h3");
    element.innerHTML = `<span>${name}</span><span>${value}</span>`;
    return element;
  }
  // Scroll only the list to the chosen row, never the page
  function fillRanking(box, content) {
    box.replaceChildren(...content);
    const chosenRow = box.querySelector("[aria-pressed=true]");
    box.scrollTop = chosenRow ? chosenRow.offsetTop - box.clientHeight / 2 : 0;
  }

  // The highest value of all years. It is remembered, because it takes long to find.
  const remembered = new Map();
  function longestBar(view, list) {
    const key = `${view.title} ${list.map((place) => place.id)}`;
    if (!remembered.has(key)) {
      const values = list.flatMap((place) => years.map((_, k) => Math.abs(view.of(place, k))));
      remembered.set(key, Math.max(1e-9, ...values));
    }
    return remembered.get(key);
  }

  // Provinces per island, or the kabupaten of what the map shows
  function drawRanking(i, view) {
    const province = provinceOf(chosen.place);
    const perIsland = chosen.level === "province";
    const isWhole = province === country;
    const members = perIsland ? provinces : kabupatenOf(province);
    const highestFirst = (list) => [...list].sort((a, b) =>
      view.of(b, i) - view.of(a, i) || b.lost[i] - a.lost[i]);

    // Bars are measured against the highest value of all years, so they can be compared
    const compared = members.filter((place) => !isWhole || place.lost[end] > tooSmall);
    const longest = longestBar(view, compared);
    const barsOf = (place, value) => {
      if (view !== views.replaced) return [barOf(value)];
      const [palm, pulp] = partsReplaced(place, i);
      return [
        `${barOf(palm)}; --bar: ${barColours.palm}`,
        `${barOf(pulp)}; --bar: ${barColours.pulp}`,
      ];
    };
    const barOf = (value) => {
      if (value === 0) return "width: 0";
      if (view.isTimeline) return `width: 7px; margin-left: ${96 * years.indexOf(value) / end}%`;
      const width = `width: ${100 * Math.abs(value) / longest}%`;
      return value < 0 ? `${width}; --bar: ${blues[1]}` : width;
    };
    const row = (place) => {
      const value = view.of(place, i);
      return rankingRow({
        name: place.name,
        value: view.write(value),
        bars: barsOf(place, value),
        isChosen: place === chosen.place,
        choose: () => choosePlace(place),
      });
    };
    const list = (group) => {
      const element = document.createElement("ol");
      element.append(...highestFirst(group).map(row));
      return element;
    };
    const content = [];
    if (perIsland) {
      for (const island of islands) {
        const heading = rankingHeading(island.name, view.write(view.of(island, i)));
        content.push(heading, list(island.provinces));
      }
    } else if (isWhole) {
      const big = members.filter((place) => place.lost[i] > tooSmall);
      const top = highestFirst(big).slice(0, longestList);
      content.push(rankingHeading(`Top ${top.length} with over 1,000 hectares lost`), list(top));
    } else {
      content.push(rankingHeading(province.name, view.write(view.of(province, i))), list(members));
    }

    const box = find("#ranking");
    find("#ranking-title").textContent = view.rankingTitle?.(i) ?? titleBy(view, i);
    fillRanking(box, content);
  }


  // --- Charts ---

  // Every year has a label. On a phone they stand upright, or they would not fit.
  const isNarrow = matchMedia("(max-width: 700px)");
  const yearLabels = () => isNarrow.matches
    ? { "xaxis.tickangle": -90, "margin.b": 36 }
    : { "xaxis.tickangle": 0, "margin.b": 22 };
  isNarrow.addEventListener("change", () => {
    for (const id of ["yearly-chart", "concessions-yearly", "compare-chart"]) {
      Plotly.relayout(chart(id), yearLabels());
    }
  });

  // From the bottom up: oil palm, pulpwood, and other. For CO2: clearing, drained peat, fires.
  const layerColours = [barColours.palm, barColours.pulp, barColours.other];
  const chartKey = (names, colours) =>
    names.map((name, k) => `<span style="--key: ${colours[k]}">${name}</span>`).join("");

  // What the colours of a view mean. With one kind of bar, they show the chosen year.
  function yearlyKey(view, place, i) {
    if (view.yearlyKey) return view.yearlyKey(place, i);
    const names = view.yearly(place).map(([name]) => name);
    if (names.length > 1) return { names, colours: layerColours };
    const { barColour = barColours.other } = view;
    const others = view.barColour ? `${names[0]} in other years` : "Other years";
    return {
      names: [years[i], others],
      colours: [barColours.chosen, barColour],
      colourOf: (k) => k === i ? barColours.chosen : barColour,
    };
  }

  function drawYearly(i, view) {
    const layers = view.yearly(chosen.place);
    find("#yearly-title").textContent = view.yearlyTitle;
    const { names, colours, colourOf } = yearlyKey(view, chosen.place, i);
    find("#yearly-key").innerHTML = chartKey(names, colours);

    // The chart always has three layers. The ones a view does not need stay empty.
    const nothing = ["", years.map(() => null)];
    const three = [0, 1, 2].map((k) => layers[k] ?? nothing);
    const suffix = view.yearlySuffix ?? "";
    Plotly.update(chart("yearly-chart"), {
      x: three.map(() => years),
      y: three.map(([, values]) => values),
      name: three.map(([name]) => name),
      "marker.color": colourOf ? [years.map((_, k) => colourOf(k))] : layerColours,
      hovertemplate: `%{y:${view.yearlyDigits ?? view.digits}}${suffix}`,
      hoverinfo: three.map(([name]) => name ? "all" : "skip"),
    }, { "yaxis.ticksuffix": suffix, ...yearLabels() });
  }

  // Five years at a time: which island, or which kabupaten, had which share
  const periods = [[2001, 2005], [2006, 2010], [2011, 2015], [2016, 2020], [2021, 2025]];
  const lossOf = (place, k) => place.loss[k];
  const inPeriod = (place, [from, to], flow = lossOf) =>
    sum(years.map((year, k) => year >= from && year <= to ? flow(place, k) : 0));

  const flowTitleOf = (view) => view.flowTitle ?? "Where the forest was lost";
  function drawPeriods(view) {
    const { place } = chosen;
    const province = provinceOf(place);
    const flow = view.flow ?? lossOf;
    const lastKnown = years[view.lastKnown ?? end];
    const known = periods.map(([from, to]) => [from, Math.min(to, lastKnown)]);
    const added = (members, what) =>
      known.map((period) => sum(members.map((member) => inPeriod(member, period, what))));

    // Either the part of the lost forest that became something, or the part each place has in
    // the total of a column
    const { parts, others } = partsOf(province, flow);
    const totals = added([...parts, ...others], flow);
    const sharesOf = (members) => {
      const values = added(members, flow);
      const wholes = view.isRate ? added(members, lossOf) : totals;
      return values.map((value, k) => outOf(value, wholes[k]));
    };
    const rows = parts.map((part) =>
      ({ name: part.name, shares: sharesOf([part]), isChosen: part === place }));
    if (others.length > 0) {
      rows.push({ name: `${others.length} others`, shares: sharesOf(others) });
    }

    const isNow = ([from, to]) => chosen.year >= from && chosen.year <= to ? ' class="now"' : "";
    const cell = (share, k) =>
      `<td${isNow(periods[k])} style="--share: ${share.toFixed(0)}%">${percent(share)}</td>`;
    const writeTotal = view.writeTotal ?? inShort;
    const total = (value, k) => `<td${isNow(periods[k])}>${writeTotal(value)}</td>`;
    const first = view.isRate
      ? `<th scope="row">All of ${province.name}</th>${sharesOf([province]).map(cell).join("")}`
      : `<th scope="row">${view.totalName ?? "Hectares lost"}</th>${totals.map(total).join("")}`;
    find("#periods-title").textContent = flowTitleOf(view);
    find("#periods").innerHTML = `
      <thead><tr><th scope="col">In ${province.name}</th>${known.map(([from, to], k) =>
        `<th scope="col"${isNow(periods[k])}>${from} to<br>${to}</th>`).join("")}</tr></thead>
      <tbody><tr class="total">${first}</tr>${rows.map((row) => `
        <tr${row.isChosen ? ' class="chosen"' : ""}><th scope="row">${row.name}</th>
          ${row.shares.map(cell).join("")}</tr>`).join("")}
        ${"<tr><th></th></tr>".repeat(7 - rows.length)}</tbody>`;
  }

  // The island groups of Indonesia, or the kabupaten and kota of a province: the six highest,
  // always with the chosen one, and all the others together
  function partsOf(province, flow) {
    if (province === country) return { parts: islands, others: [] };
    const totalOf = (place) => sum(years.map((_, k) => flow(place, k)));
    const isChosen = (place) => place === chosen.place;
    const sorted = kabupatenOf(province).sort((a, b) =>
      isChosen(b) - isChosen(a) || totalOf(b) - totalOf(a));
    const parts = sorted.length > 7 ? sorted.slice(0, 6) : sorted;
    const others = sorted.slice(parts.length);
    return { parts: parts.sort((a, b) => totalOf(b) - totalOf(a)), others };
  }

  const rowsToCompare = [
    ["share", "Share of forest lost"],
    ["lost", "Hectares lost"],
    ["left", "Hectares left"],
    ["palm", "Lost forest that became oil palm"],
    ["pulp", "Lost forest that became pulpwood"],
    ["co2", "CO2 from oil palm, million tonnes"],
  ];
  const writePace = (place, i) => `${plusOrMinus(views.pace.of(place, i))}
    <small>${whole(paceBefore(place, i))} from ${yearsBefore(i)}</small>
    <small>${whole(paceNow(place, i))} from ${yearsNow(i)}</small>`;

  // The rows marked in blue: about the view of the page, or about what Figure 10 compares when
  // the visitor has chosen something else there
  function rowsOf({ view, measure, mode }) {
    const start = compareAtStart(view);
    const isFollowing = measure === start.measure && mode === start.mode;
    const isPace = mode === "growth" && ["share", "lost"].includes(measure);
    const key = isFollowing ? view : isPace ? "pace" : measure;
    return key === "replaced" ? ["palm", "pulp"] : [key];
  }

  function comparisonTable(pair, i, view) {
    const marked = rowsOf(chosen);
    const pace = view === views.pace ? i : end;
    const row = (label, write, isNow) => `
      <tr${isNow ? ' class="now"' : ""}>
        <th scope="row">${label}</th>
        ${pair.map((place) => `<td>${write(place)}</td>`).join("")}
      </tr>`;
    const viewRow = ([key, label]) =>
      row(label, (place) => views[key].write(views[key].of(place, i)), marked.includes(key));
    const paceLabel = "Change in hectares lost a year";
    return `
      <thead><tr>
        <th scope="col">By the end of ${years[i]}</th>
        ${pair.map((place) => `<th scope="col">${place.name}</th>`).join("")}
      </tr></thead>
      <tbody>
        ${rowsToCompare.slice(0, 1).map(viewRow).join("")}
        ${row("Hectares at the start of 2001", (place) => hectares(place.start))}
        ${rowsToCompare.slice(1).map(viewRow).join("")}
        ${viewRow(["worst", "Year with the most loss"])}
        ${row(paceLabel, (place) => writePace(place, pace), marked.includes("pace"))}
      </tbody>`;
  }

  // What Figure 10 can compare.
  // of:     the amount of one year
  // outOf:  what it is a percentage of: the forest of 2001, or the forest lost in the same years
  // became: what the lost forest turned into
  // growth: what grows or shrinks, for the title
  const measures = {
    share: {
      name: "Share of forest lost", unit: "%", growth: "forest loss", of: lossOf, outOf: "start",
    },
    lost: { name: "Hectares of forest lost", growth: "forest loss", of: lossOf },
    left: { name: "Hectares of forest left", of: views.left.of, isLevel: true },
    replaced: {
      name: "Lost forest that became oil palm or pulpwood", unit: "%",
      growth: "forest loss to oil palm and pulpwood", became: "oil palm or pulpwood",
      of: views.replaced.flow, outOf: "loss", last: lastPulp,
    },
    palm: {
      name: "Lost forest that became oil palm", unit: "%", growth: "forest loss to oil palm",
      became: "oil palm", of: views.palm.flow, outOf: "loss",
    },
    pulp: {
      name: "Lost forest that became pulpwood", unit: "%", growth: "forest loss to pulpwood",
      became: "pulpwood", of: views.pulp.flow, outOf: "loss", last: lastPulp,
    },
    co2: {
      name: "CO2 from oil palm", unit: "million tonnes", growth: "CO2 from oil palm",
      of: views.co2.flow, scale: 1e-6,
    },
  };

  // A new view on the page also changes Figure 10. After that, visitors can still choose
  // something else there.
  const compareBy = {
    pace: { measure: "share", mode: "growth" },
    worst: { measure: "share", mode: "each" },
  };
  const compareAtStart = (view) => compareBy[view] ?? { measure: view, mode: "each" };
  let followedView = chosen.view;
  function followView() {
    if (chosen.view !== followedView) Object.assign(chosen, compareAtStart(chosen.view));
    followedView = chosen.view;
    if (measures[chosen.measure].isLevel) chosen.mode = "each";
  }

  // From almost nothing to a little is a growth of thousands of percent. The axis stops
  // before that, or all other points would look the same.
  const highestGrowth = 300;
  function growthRange(lines) {
    const top = Math.max(0, ...lines.flat().filter((value) => value !== null));
    return [-105, Math.min(highestGrowth, top) + 10];
  }

  // The 25 points of one line. A point that cannot be calculated is null, which leaves a gap.
  function lineOf(place, { measure, mode }) {
    const { of, outOf: base, scale = 1, last = end } = measures[measure];
    const amounts = years.map((_, k) => of(place, k));
    return years.map((_, k) => {
      if (k > last) return null;
      if (mode === "growth") {
        const before = k < firstPace ? 0 : averageBefore(amounts, k);
        return before < 1 ? null : 100 * (averageNow(amounts, k) / before - 1);
      }
      const from = mode === "total" ? 0 : k;
      const amount = sum(amounts.slice(from, k + 1));
      if (!base) return amount * scale;
      const whole = base === "start" ? place.start : sum(place.loss.slice(from, k + 1));
      return whole > 0 ? 100 * amount / whole : null;
    });
  }

  function lineTitle({ measure, mode }) {
    const { name, unit, growth, isLevel } = measures[measure];
    if (isLevel) return `${name} at the end of each year`;
    if (mode === "growth") return `Growth of the ${growth}`;
    const title = `${name} ${mode === "total" ? "since 2001" : "each year"}`;
    return measure === "co2" ? `${title}, ${unit}` : title;
  }

  // Reads one point of the line of the chosen place, so it is clear what the numbers mean
  function lineExplanation({ place, measure, mode, year }) {
    const { became, isLevel, last = end } = measures[measure];
    const { name } = place;
    const i = Math.min(years.indexOf(year), last);
    const values = lineOf(place, { measure, mode });
    if (mode === "growth") return growthExplanation(values, i, name, measures[measure].growth);
    if (isLevel) {
      return `At the end of ${years[i]}, ${name} still had ${hectares(values[i])} hectares of ` +
        "primary forest. Higher means more forest left.";
    }
    const isTotal = mode === "total" && i > 0;
    const period = isTotal ? `from 2001 to ${years[i]}` : `in ${years[i]}`;
    if (values[i] === null) return `${name} lost no primary forest ${period}.`;
    if (became) {
      return `Of the primary forest that ${name} lost ${period}, ${percent(values[i])} became ` +
        `${became}. Higher means a larger part of the loss.`;
    }
    const amount = {
      share: `${name} lost ${percent(values[i])} of the primary forest it had in 2001`,
      lost: `${name} lost ${hectares(values[i])} hectares of primary forest`,
      co2: `oil palm in ${name} released ${tonnes(values[i] * 1e6)} million tonnes of CO2`,
    }[measure];
    const howToRead = mode === "total"
      ? "Each year is added to the years before, so the line never goes down."
      : `Higher means more ${measure === "co2" ? "CO2" : "forest lost"}.`;
    return `${period[0].toUpperCase()}${period.slice(1)}, ${amount}. ${howToRead}`;
  }

  function growthExplanation(values, chosenYear, name, what) {
    const i = Math.max(chosenYear, firstPace);
    const [now, before] = [yearsNow(i), yearsBefore(i)];
    if (values[i] === null) {
      return `From ${before}, the ${what} in ${name} was almost zero, so ${now} cannot be ` +
        "compared with it.";
    }
    const size = Math.round(Math.abs(values[i])).toLocaleString("en");
    const change = size === "0"
      ? "about the same as"
      : `${size}% ${values[i] > 0 ? "higher" : "lower"} than`;
    const note = Math.max(...values) > highestGrowth
      ? `The figure stops at +${highestGrowth}%.`
      : "The line starts in 2010, because it needs ten years.";
    return `From ${now}, the ${what} in ${name} was ${change} from ${before}. ${note}`;
  }

  function lineDigits({ measure, mode }) {
    if (mode === "growth") return "+,.0f";
    return measures[measure].unit ? ",.2f" : ",.0f";
  }

  function drawComparison(i, view) {
    const { place, other, measure, mode } = chosen;
    const pair = [place, other];
    find("#compare").innerHTML = comparisonTable(pair, i, view);

    find("#measure").value = measure;
    press("line", mode);
    for (const button of findAll("[data-line]")) {
      button.disabled = Boolean(measures[measure].isLevel) && button.dataset.line !== "each";
    }
    const names = pair.map(({ name }) => name);
    find("#compare-title").textContent = lineTitle(chosen);
    find("#compare-explain").textContent = lineExplanation(chosen);
    find("#compare-key").innerHTML = chartKey(names, [blues[4], blues[2]]);
    const suffix = mode === "growth" || measures[measure].outOf ? "%" : "";
    const lines = pair.map((place) => lineOf(place, chosen));
    const range = mode === "growth"
      ? { "yaxis.range": growthRange(lines) }
      : { "yaxis.autorange": true };
    Plotly.update(chart("compare-chart"), {
      y: lines,
      name: names,
      hovertemplate: `%{y:${lineDigits(chosen)}}${suffix}`,
    }, { "yaxis.ticksuffix": suffix, ...range, ...yearLabels() });
    fitChart("compare-chart");
  }

  // Across: hectares lost. Up: the chosen view, or the share when the view is the hectares.
  let dots = [];
  function drawDots(i, found) {
    const up = views[chosen.view === "lost" ? "share" : chosen.view];
    const { suffix = "", chartScale = 1 } = up;
    dots = found.filter((place) => place.lost[i] >= 1);
    Plotly.update(chart("dots"), {
      x: [dots.map((place) => place.lost[i])],
      y: [dots.map((place) => up.of(place, i) * chartScale)],
      text: [dots.map((place) =>
        `<b>${place.name}</b>, ${provinceOf(place).name}<br>` +
        `${hectares(place.lost[i])} hectares lost<br>${tooltipOf(up, place, i)}`)],
      "marker.color": [dots.map((place) => place === chosen.place ? blues[4] : blues[2])],
      "marker.size": [dots.map((place) => place === chosen.place ? 14 : 8)],
    }, {
      "yaxis.ticksuffix": suffix,
      ...(up.upRange ? { "yaxis.range": up.upRange } : { "yaxis.autorange": true }),
    });
    find("#dots-up").textContent = `↑ ${up.title}`;
    fitChart("dots");
  }


  // --- Pulpwood inside concessions ---

  for (const concession of concessions) concession.total = runningTotal(concession.pulp);
  const concessionById = new Map(concessions.map((concession) => [concession.id, concession]));
  const concessionColours =
    [[0, "0"], [100, "100"], [1000, "1k"], [5000, "5k"], [20000, "20k hectares or more"]];

  find("#concessions-key").innerHTML = colourKey(concessionColours);

  // A province has the concessions that lie mostly in it, a kabupaten all that have land there
  const concessionsOf = (place) => concessions.filter((concession) =>
    place === country || concession.province === place.id ||
    concession.kabupaten.includes(place.id));

  const lastSpan = concessionYears.at(-1);
  const spanName = (span) => span === "all" ? `${concessionYears[0]} to ${lastSpan}` : span;
  const concessionsTitle = (span) => `Hectares lost to pulpwood, ${spanName(span)}`;
  // Hectares in the chosen year, or in all years together
  const totalOf = (concession, span = chosen.span) =>
    span === "all" ? concession.total.at(-1) : concession.pulp[concessionYears.indexOf(span)];

  function drawConcessions() {
    const { place, span } = chosen;
    const members = concessionsOf(place);
    if (!members.includes(chosen.concession)) chosen.concession = null;
    const sorted = [...members].sort((a, b) =>
      totalOf(b) - totalOf(a) || a.name.localeCompare(b.name));

    if (openTemplate("#concessions-map")) HTMLWidgets.staticRender();
    press("span", span);
    find("#concessions-text").innerHTML = concessionSentence(chosen);
    describeConcessionsMap();
    drawInTurn(chart("concessions-map"), () => drawConcessionsMap(sorted));
    drawConcessionsYearly(members);

    find("#concessions-title").textContent = concessionsTitle(span);
    const longest = Math.max(1, ...members.map((concession) => totalOf(concession)));
    const list = document.createElement("ol");
    list.append(...sorted.map((concession) => rankingRow({
      name: concession.name,
      value: hectares(totalOf(concession)),
      bars: [`width: ${100 * totalOf(concession) / longest}%`],
      isChosen: concession === chosen.concession,
      choose: () => chooseConcession(concession),
    })));
    const count = `${members.length} ${members.length === 1 ? "concession" : "concessions"}`;
    const all = hectares(sum(members.map((concession) => totalOf(concession))));
    fillRanking(find("#concessions"), [rankingHeading(count, all), list]);
  }

  function chooseConcession(concession) {
    chosen.concession = concession === chosen.concession ? null : concession;
    draw({ keepAnswer: true });
  }

  function concessionSentence({ place, concession, span }) {
    const inSpan = (item) => totalOf(item, span);
    const when = span === "all" ? `From ${spanName(span)}` : `In ${span}`;
    const what = "of primary forest were cleared there and planted with trees for paper";
    if (concession) {
      const names = concession.kabupaten.map((id) => byId.get(id).name);
      const lies = names.length > 3
        ? `${names.length} kabupaten and kota`
        : names.join(", ").replace(/, ([^,]*)$/, " and $1");
      const provincesOf = new Set(concession.kabupaten.map((id) => byId.get(id).province));
      return `The concession of <b>${escaped(concession.name)}</b> lies in ${lies}, ` +
        `${provincesOf.size > 1 ? "mostly " : ""}in the province ` +
        `${byId.get(concession.province).name}. ${when}, ` +
        `<b>${hectares(inSpan(concession))} hectares</b> ${what}.`;
    }
    const members = concessionsOf(place);
    const total = sum(members.map(inSpan));
    if (total === 0) {
      return `${when}, no concession in ${place.name} lost primary forest to pulpwood, ` +
        "according to this data.";
    }
    const top = highest(members, inSpan);
    if (isKabupaten(place)) {
      const some = members.filter((item) => inSpan(item) > 0).length;
      return `${when}, primary forest was cleared and planted with trees for paper in ${some} ` +
        `${some === 1 ? "concession" : "concessions"} with land in ${place.name}. The numbers ` +
        `are for the whole of each concession, also for land outside ${place.name}.`;
    }
    return `${when}, <b>${hectares(total)} hectares</b> of primary forest inside concessions in ` +
      `${place.name} were cleared and planted with trees for paper. The most was in the ` +
      `concession of ${escaped(top.name)}: ${hectares(inSpan(top))} hectares, or ` +
      `${percent(outOf(inSpan(top), total))}.`;
  }
  const escaped = (text) => text.replace("&", "&amp;");

  const showsAllConcessions = () => provinceOf(chosen.place) === country && !chosen.concession;

  function describeConcessionsMap() {
    const { place, concession } = chosen;
    const isWhole = showsAllConcessions();
    find("#concessions-map-title").textContent = isWhole
      ? "Each circle is one concession. Larger means more forest lost."
      : "Each area is one concession. Click one to see its numbers.";
    find("#concessions-back").hidden = isWhole;
    find("#concessions-back").textContent =
      `← All of ${concession ? place.name : oneStepBack(place).name}`;
  }

  function drawConcessionsMap(sorted) {
    const { concession } = chosen;
    const map = chart("concessions-map");
    const province = provinceOf(chosen.place);
    const isWhole = showsAllConcessions();
    const blue = (item) => totalOf(item) === 0 ? 0
      : concessionColours.filter(([limit]) => totalOf(item) >= limit).length;
    const label = (item) => `<b>${escaped(item.name)}</b><br>${hectares(totalOf(item))} hectares`;
    const isLit = (item) => item === concession;

    // Areas when the map is zoomed in, circles when it shows all of Indonesia
    const areas = isWhole ? [] : sorted;
    const circles = isWhole ? sorted.filter((item) => totalOf(item) > 0) : [];
    const widthOf = (item) =>
      Math.max(4, Math.sqrt(totalOf(item)) / 5 * map.clientWidth / 900);
    const [background, areaTrace, circleTrace] = map.data;
    const [west, east, south, north] = isWhole ? wholeCountry : zoomTo(concession ?? province);
    const { geo } = map.layout;
    // The kabupaten outside the chosen province are lighter
    const isInside = (id) => province === country || byId.get(id).province === province.id;
    return Plotly.react(map, [
      { ...background, z: background.locations.map((id) => isInside(id) ? 1 : 0) },
      {
        ...areaTrace,
        locations: areas.map((item) => item.id),
        z: areas.map(blue),
        text: areas.map(label),
        marker: {
          line: {
            color: areas.map((item) => isLit(item) ? "#1a1a1a" : "white"),
            width: areas.map((item) => isLit(item) ? 3 : 1),
          },
        },
      },
      {
        ...circleTrace,
        lon: circles.map(({ box: [west, east] }) => (west + east) / 2),
        lat: circles.map(({ box: [, , south, north] }) => (south + north) / 2),
        ids: circles.map((item) => item.id),
        text: circles.map(label),
        marker: {
          ...circleTrace.marker,
          size: circles.map(widthOf),
          color: circles.map((item) => blues[blue(item) - 1]),
        },
      },
    ], {
      ...map.layout,
      geo: {
        ...geo,
        lonaxis: { ...geo.lonaxis, range: [west, east] },
        lataxis: { ...geo.lataxis, range: [south, north] },
      },
    });
  }

  function drawConcessionsYearly(members) {
    const { concession } = chosen;
    const shown = concession ? [concession] : members;
    find("#concessions-yearly-title").textContent =
      `Hectares lost each year: ${concession?.name ?? "all these concessions"}`;
    Plotly.restyle(chart("concessions-yearly"), {
      y: [concessionYears.map((_, k) => sum(shown.map(({ pulp }) => pulp[k])))],
      "marker.color": [concessionYears.map((year) =>
        year === chosen.span ? barColours.chosen : barColours.pulp)],
      hovertemplate: "%{y:,.0f} hectares<extra></extra>",
    });
  }


  // --- Every kabupaten and kota ---

  const numberColumn = (key, title) =>
    ({ key, title, of: (place, i) => views[key].of(place, i), write: views[key].write });
  const columns = [
    { key: "name", title: "Name", isWord: true, of: (place) => place.name },
    { key: "province", title: "Province", isWord: true, of: (place) => provinceOf(place).name },
    numberColumn("share", "Share lost"),
    { key: "start", title: "In 2001, ha", of: (place) => place.start, write: hectares },
    numberColumn("lost", "Lost, ha"),
    numberColumn("left", "Left, ha"),
    numberColumn("palm", "Became oil palm"),
    numberColumn("pulp", "Became pulpwood"),
    numberColumn("co2", "CO2, million t"),
    {
      ...numberColumn("pace", "Change, ha a year"),
      write: (value, i) => i < firstPace ? "n/a" : plusOrMinus(value),
    },
    numberColumn("worst", "Worst year"),
  ];
  const sorting = { key: "share", down: true };

  const option = (value, text) => new Option(text, value);
  const placeOptions = (list) => [...list].sort(byName).map(({ id, name }) => option(id, name));
  const optionGroup = (label, options) => {
    const element = document.createElement("optgroup");
    element.label = label;
    element.append(...options);
    return element;
  };
  find("#where").append(
    option("ID", "All of Indonesia"),
    optionGroup("Islands", islandNames.map((name) => option(name, name))),
    optionGroup("Provinces", placeOptions(provinces)),
  );

  // Each filter with the value that lets everything through
  const filters = { search: "", where: "ID", size: "0", "lost-share": "0", became: "" };
  // Start without the places that lost very little. "Clear filters" shows them too.
  find("#size").value = tooSmall;

  function passFilters(i) {
    const words = find("#search").value.trim().toLowerCase();
    const where = find("#where").value;
    const size = Number(find("#size").value);
    const share = Number(find("#lost-share").value);
    const became = find("#became").value;

    const last = Math.min(i, lastPulp);
    const isMostly = {
      palm: (place) => place.palmTotal[last] > place.lost[last] / 2,
      pulp: (place) => place.pulpTotal[last] > place.lost[last] / 2,
      other: (place) => place.palmTotal[last] + place.pulpTotal[last] < place.lost[last] / 2,
    };
    return kabupaten.filter((place) =>
      place.name.toLowerCase().includes(words) &&
      (where === "ID" || place.province === where || provinceOf(place).island === where) &&
      (size === 0 || place.lost[i] > size) &&
      (share === 0 || views.share.of(place, i) > share) &&
      (became === "" || place.lost[last] > 0 && isMostly[became](place)));
  }

  // A new province or view on the page also changes the table. After that, visitors can still
  // choose another filter or column, so this only looks at what is new.
  let tableFollows = { province: country, view: "share" };
  function followPage() {
    const province = provinceOf(chosen.place);
    if (province !== tableFollows.province) find("#where").value = province.id;
    if (chosen.view !== tableFollows.view) {
      Object.assign(sorting, { key: views[chosen.view].sortBy ?? chosen.view, down: true });
    }
    tableFollows = { province, view: chosen.view };
  }

  function drawTable() {
    followPage();
    const i = years.indexOf(chosen.year);
    const { of, isWord } = columns.find(({ key }) => key === sorting.key);
    const found = passFilters(i).sort((a, b) => {
      const order = isWord ? of(a).localeCompare(of(b)) : of(a, i) - of(b, i);
      return sorting.down ? -order : order;
    });

    // Narrow screens have no room for ten columns. They keep the one that is sorted by, and
    // then these, in this order. dashboard.css hides the others.
    const order = ["name", "province", sorting.key, "share", "lost", "left", "palm", "pulp"];
    const kept = [...new Set(order)];
    const table = find("#table");
    table.dataset.phone = kept.slice(0, 5).join(" ");
    table.dataset.narrow = kept.slice(0, 8).join(" ");

    const period = chosen.year === firstYear
      ? `Losses are for ${firstYear}.`
      : `Losses are added up from ${firstYear} to ${chosen.year}.`;
    find("#found").textContent = found.length === 0
      ? "Nothing fits these filters."
      : `Showing ${found.length} of ${kabupaten.length} kabupaten and kota. ${period}`;
    const head = document.createElement("thead");
    head.insertRow().append(...columns.map(columnHeading));
    const body = document.createElement("tbody");
    body.append(...found.map((place) => tableRow(place, i)));
    find("#table").replaceChildren(head, body);
    drawDots(i, found);
  }

  function classesOf(key) {
    const { phone, narrow } = find("#table").dataset;
    return `column-${key}` + (phone.split(" ").includes(key) ? "" : " not-on-phone") +
      (narrow.split(" ").includes(key) ? "" : " not-on-narrow");
  }

  function columnHeading({ key, title, isWord }) {
    const cell = document.createElement("th");
    cell.innerHTML = `<button type="button">${title}</button>`;
    cell.scope = "col";
    cell.className = classesOf(key);
    const direction = sorting.down ? "descending" : "ascending";
    cell.setAttribute("aria-sort", key === sorting.key ? direction : "none");
    cell.firstChild.addEventListener("click", () => {
      // Words start at A, numbers start at the highest
      sorting.down = key === sorting.key ? !sorting.down : !isWord;
      sorting.key = key;
      drawTable();
    });
    return cell;
  }

  function tableRow(place, i) {
    const row = document.createElement("tr");
    row.setAttribute("aria-selected", place === chosen.place);
    for (const { key, of, write = String } of columns) {
      const cell = row.insertCell();
      cell.className = classesOf(key);
      cell.textContent = write(of(place, i), i);
    }
    row.addEventListener("click", () => choosePlace(place));
    return row;
  }


  // --- Controls ---

  function drawControls() {
    press("level", chosen.level);
    press("year", chosen.year);
    find("#year").min = years[views[chosen.view].first ?? 0];
    find("#year").value = chosen.year;
    find("#year-now").textContent = chosen.year;
    find("#compare-place").value = chosen.place.id;
    find("#other").value = chosen.other.id;
    drawFollow();
  }

  // The bar with three menus: what to show, which place, and which year. It stays in sight
  // until the last figure.
  for (const menu of ["#follow-place", "#compare-place", "#other"]) {
    find(menu).append(
      option("ID", "Indonesia"),
      optionGroup("Provinces", placeOptions(provinces)),
      ...[...provinces].sort(byName).map((province) => {
        const title = `Kabupaten and kota in ${province.name}`;
        const group = optionGroup(title, placeOptions(kabupatenOf(province)));
        group.dataset.province = province.id;
        return group;
      }),
    );
  }
  find("#measure").append(...Object.entries(measures).map(([key, { name, unit }]) =>
    option(key, unit ? `${name} (${unit})` : name)));
  const placeGroups = [...find("#follow-place").children].slice(1); // without Indonesia
  let firstInMenu = "ID";
  function drawFollow() {
    const first = views[chosen.view].first ?? 0;
    find("#follow-view").value = chosen.view;
    const places = find("#follow-place");
    // The kabupaten and kota of the chosen province come first, so they are easy to find
    const province = provinceOf(chosen.place).id;
    if (province !== firstInMenu) {
      places.append(...placeGroups); // back in the usual order
      const own = placeGroups.find((group) => group.dataset.province === province);
      if (own) places.children[0].after(own);
      firstInMenu = province;
    }
    places.value = chosen.place.id;
    find("#follow-year").replaceChildren(
      ...years.slice(first).reverse().map((year) => option(year, year)));
    find("#follow-year").value = chosen.year;
  }
  find("#follow-view").addEventListener("change", ({ target }) => chooseView(target.value));
  find("#follow-year").addEventListener("change", ({ target }) => chooseYear(target.value));
  for (const menu of ["#follow-place", "#compare-place"]) {
    find(menu).addEventListener("change", ({ target }) => choosePlace(byId.get(target.value)));
  }

  const lastFigure = find("#dots").closest(".section");
  addEventListener("scroll", () => {
    const isOver = lastFigure.getBoundingClientRect().bottom < 120;
    find("#follow").classList.toggle("follow--off", isOver);
  }, { passive: true });

  // Choosing the same place again goes one step back
  function choosePlace(place) {
    chosen.place = place === chosen.place ? oneStepBack(place) : place;
    if (isKabupaten(chosen.place)) chosen.level = "kabupaten";
    draw();
  }

  function chooseView(view) {
    chosen.view = view;
    draw();
  }

  function chooseYear(year) {
    chosen.year = Number(year);
    draw();
  }

  function onClick(group, choose) {
    findAll(`[data-${group}]`).forEach((button) =>
      button.addEventListener("click", () => choose(button.dataset[group])));
  }

  onClick("question", (question) => {
    Object.assign(chosen, question === "start" ? startState : questions[question]().show);
    draw({ hold: false });
    if (question !== "start") showAnswer(question);
  });
  find("#more").addEventListener("click", ({ target }) => {
    const isOpen = find("#more-questions").hidden;
    find("#more-questions").hidden = !isOpen;
    target.setAttribute("aria-expanded", isOpen);
    target.textContent = isOpen ? "Fewer questions" : "More questions";
  });
  onClick("level", (level) => {
    chosen.level = level;
    if (level === "province") chosen.place = provinceOf(chosen.place);
    draw({ keepAnswer: true });
  });
  onClick("year", chooseYear);

  find("#other").addEventListener("change", (event) => {
    chosen.other = byId.get(event.target.value);
    draw({ keepAnswer: true });
  });

  find("#measure").addEventListener("change", (event) => {
    chosen.measure = event.target.value;
    draw({ keepAnswer: true });
  });
  onClick("line", (mode) => {
    chosen.mode = mode;
    draw({ keepAnswer: true });
  });

  map.addEventListener("click", (event) => {
    const shape = shapeAt(map, ".choroplethlocation", event.clientX, event.clientY);
    const place = byId.get(shape?.loc); // the id of the place
    if (!place) return;
    // On a phone, 514 shapes are too small to tap. The first tap opens the province.
    const isTooFine =
      isKabupaten(place) && provinceOf(chosen.place) === country && map.clientWidth < 700;
    choosePlace(isTooFine ? provinceOf(place) : place);
  });
  find("#back").addEventListener("click", (event) => {
    event.stopPropagation(); // the button lies on the map
    chosen.place = oneStepBack(chosen.place);
    draw();
  });
  find("#concessions-map").addEventListener("click", ({ clientX, clientY }) => {
    const map = chart("concessions-map");
    const shape = shapeAt(map, ".choroplethlocation, .point", clientX, clientY);
    const circles = map.data.at(-1);
    // An area knows its id, and a circle only its number in the list
    const concession = concessionById.get(shape?.loc ?? circles.ids[shape?.i]);
    if (concession) chooseConcession(concession);
  });
  find("#concessions-back").addEventListener("click", (event) => {
    event.stopPropagation();
    if (chosen.concession) return chooseConcession(null);
    chosen.place = oneStepBack(chosen.place);
    draw();
  });
  // The same year again brings all years back
  const chooseSpan = (span) => {
    chosen.span = span === "all" || Number(span) === chosen.span ? "all" : Number(span);
    draw({ keepAnswer: true });
  };
  onClick("span", chooseSpan);
  chart("concessions-yearly").on("plotly_click", ({ points }) => chooseSpan(points[0].x));
  chart("yearly-chart").on("plotly_click", ({ points }) => chooseYear(points[0].x));
  chart("dots").on("plotly_click", ({ points }) => choosePlace(dots[points[0].pointIndex]));

  // Dragging the slider passes many years. Draw at most once per frame, so it never lags
  // behind the finger.
  let isWaiting = false;
  find("#year").addEventListener("input", (event) => {
    chosen.year = Number(event.target.value);
    find("#year-now").textContent = chosen.year;
    if (isWaiting) return;
    isWaiting = true;
    requestAnimationFrame(() => {
      isWaiting = false;
      draw();
    });
  });

  for (const id of Object.keys(filters)) {
    find(`#${id}`).addEventListener("input", () => {
      drawTable();
      find(".table-box").scrollTop = 0;
    });
  }
  find("#clear").addEventListener("click", () => {
    for (const [id, everything] of Object.entries(filters)) find(`#${id}`).value = everything;
    drawTable();
  });


  // --- Code to copy ---

  let codeParts = []; // they stand in a template until someone opens the section
  let shownCode = "setup";

  function showCode(name) {
    if (openTemplate("#code")) codeParts = findAll(".code-part");
    shownCode = name;
    for (const part of codeParts) part.hidden = part.dataset.part !== name;
    find("#code-title").textContent = partShown().dataset.title;
    find("#copy").textContent = "Copy this code";
    find(".code-box").scrollTop = 0;
    press("code", name);
    updateCode();
  }
  const partShown = () => codeParts.find((part) => part.dataset.part === shownCode);

  // The lines that start with "my_" get what is chosen on the page
  function updateCode() {
    if (codeParts.length === 0) return;
    const { place, other, measure, mode, year, view, level, span } = chosen;
    const [first, last] = span === "all" ? [concessionYears[0], lastSpan] : [span, span];
    const settings = {
      my_first: [first],
      my_last: [last],
      my_place: [`"${place.id}"`, place.name],
      my_other: [`"${other.id}"`, other.name],
      my_measure: [`"${measure}"`],
      my_mode: [`"${mode}"`],
      my_year: [year],
      my_view: [`"${view}"`],
      my_level: [`"${level}"`],
    };
    for (const line of partShown().querySelectorAll("code > span")) {
      const setting = settings[line.textContent.match(/^my_\w+(?= +<-)/)?.[0]];
      if (!setting) continue;
      const [value, name] = setting;
      line.querySelector(".st, .dv").textContent = value;
      if (name) line.querySelector(".co").textContent = `# ${name}`;
    }
    find("#code-note").textContent = codeNote(shownCode, chosen);
  }

  const notes = {
    clean: "You can skip this. It needs the raw files from Trase, and the clean files are ready.",
    setup: "Run this once. After that, every figure below works.",
  };
  function codeNote(name, { place, other, measure, mode, year, view, level, span }) {
    if (!(Number(name) > 0)) {
      return notes[name] ?? "This is how the page itself was made. It does not run on its own.";
    }
    const { textContent } = codeParts.find((part) => part.dataset.part === name);
    const used = [...textContent.matchAll(/^my_(\w+) +<-/gm)].map(([, setting]) => setting);
    const chosenNow = {
      place: place.name, other: `compared with ${other.name}`,
      measure: `"${lineTitle({ measure, mode })}"`, year, view: `"${views[view].title}"`,
      level: level === "province" ? "provinces" : "kabupaten and kota", first: spanName(span),
    };
    const list = used.map((setting) => chosenNow[setting]).filter(Boolean).join(", ");
    return `Run the setup first. This code then uses what you chose: ${list}.`;
  }

  findAll(".code-list [data-code]").forEach((button) => button.addEventListener("click", () => {
    showCode(button.dataset.code);
    // On a small screen the code is below the list
    if (matchMedia("(max-width: 1099px)").matches) find(".code-column").scrollIntoView();
  }));
  // The small buttons beside the figures also go to the code
  findAll(".code-link").forEach((button) => button.addEventListener("click", () => {
    showCode(button.dataset.code);
    openSection("#code");
  }));
  function openSection(id) {
    find(id).open = true;
    find(id).scrollIntoView();
  }
  // A closed section has no width to measure, so make room for its texts when it opens
  find("#code").addEventListener("toggle", ({ target }) => {
    if (!target.open) return;
    if (codeParts.length === 0) showCode(shownCode);
    reserveCodeRoom();
  });

  find("#go-cite").addEventListener("click", () => openSection("#cite"));
  findAll(".copy-citation").forEach((button) => button.addEventListener("click", async () => {
    const citation = button.closest(".label").nextElementSibling;
    await navigator.clipboard.writeText(citation.textContent.trim());
    button.textContent = "Copied";
  }));
  find("#copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(partShown().querySelector("code").textContent);
    find("#copy").textContent = "Copied";
  });


  // --- Page address ---

  // The address keeps what is chosen, so a link opens the same page for someone else
  const startState = { ...chosen };
  const startAddress = addressOf(chosen);
  function addressOf({ place, other, measure, mode, year, view, level, concession, span }) {
    const address = { place: place.id, with: other.id, year, show: view, map: level };
    if (concession) address.concession = concession.id;
    if (span !== "all") address.span = span;
    const start = compareAtStart(view);
    if (measure !== start.measure || mode !== start.mode) address.line = `${measure}-${mode}`;
    return new URLSearchParams(address).toString();
  }

  function saveInAddress() {
    const address = addressOf(chosen);
    const isStart = address === startAddress;
    history.replaceState(null, "", isStart ? location.pathname + location.search : `#${address}`);
  }

  // A phone opens its own share menu, and a computer copies the link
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

  function openFromAddress() {
    const address = new URLSearchParams(location.hash.slice(1));
    const year = Number(address.get("year"));
    chosen.place = byId.get(address.get("place")) ?? chosen.place;
    chosen.other = byId.get(address.get("with")) ?? chosen.other;
    if (years.includes(year)) chosen.year = year;
    if (address.get("show") in views) chosen.view = address.get("show");
    const isProvince = address.get("map") === "province" && !isKabupaten(chosen.place);
    chosen.level = isProvince ? "province" : "kabupaten";
    chosen.concession = concessionById.get(address.get("concession")) ?? null;
    const span = Number(address.get("span"));
    chosen.span = concessionYears.includes(span) ? span : "all";
    const [measure, mode] = address.get("line")?.split("-") ?? [];
    Object.assign(chosen, compareAtStart(chosen.view));
    if (measure in measures && find(`[data-line="${mode}"]`)) {
      Object.assign(chosen, { measure, mode });
    }
    followedView = chosen.view;
  }

  // Also when a link is pasted while the page is open
  window.addEventListener("hashchange", () => {
    openFromAddress();
    draw();
  });


  // --- Room for text ---

  // Sentences change with every click. If their boxes changed too, the page would jump. So each
  // box gets the height of the longest text it can show at this width, and no more than that.
  // The sentence beside the title, and all texts on a phone or tablet, fit exactly instead,
  // without empty space. There holdPage() keeps the figures in place.
  const isStacked = matchMedia("(max-width: 1099px)");
  const longestFirst = (textOf) =>
    [...kabupaten].sort((a, b) => textOf(b).length - textOf(a).length);
  const longNames = longestFirst((place) => place.name + provinceOf(place).name);
  const longPair = longestFirst((place) => place.name).slice(0, 2);
  const longProvince = highest(provinces, (place) => place.name.length);
  const testPairs = [longPair, longNames.slice(0, 2), [longProvince, country], [country, riau]];
  const longestConcession = highest(concessions, ({ name }) => name.length);

  // Makes one box tall enough for all these texts. `fill` puts a text in a hidden copy of the
  // box, to measure it.
  function reserve(selector, texts, fill = (copy, text) => copy.innerHTML = text) {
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
  function reserveTitle(id, titles, keys) {
    const line = find(`#${id}`).closest(".label");
    line.id ||= `${id}-line`;
    reserve(`#${line.id}`, titles.map((title, k) => [title, keys?.[k] ?? ""]), (copy, text) => {
      copy.querySelector(`#${id}`).innerHTML = text[0];
      const key = copy.querySelector(".chart-key");
      if (key) key.innerHTML = text[1];
    });
  }

  function reserveRoom() {
    const allViews = Object.values(views);
    reserve("#explain", allViews.map((view) => explanation(view, end)));
    reserveTitle("map-title", allViews.map((view) => titleBy(view, end)));
    reserveTitle("ranking-title",
      allViews.map((view) => view.rankingTitle?.(end) ?? titleBy(view, end)));
    reserveTitle("tiny-title", [`The number under each map is for ${longNames[0].name}.`]);
    reserveTitle("periods-title", allViews.map(flowTitleOf));
    reserveTitle("yearly-title", allViews.map(({ yearlyTitle }) => yearlyTitle),
      allViews.map((view) => chartKey(yearlyKey(view, country, end).names, blues)));
    const lines = Object.keys(measures).flatMap((measure) =>
      ["each", "total", "growth"].map((mode) => ({ measure, mode })));
    reserveTitle("compare-title", lines.map(lineTitle),
      lines.map(() => chartKey(longPair.map(({ name }) => name), blues)));
    reserve("#compare-explain", lines.flatMap((line) => longPair.map((place) =>
      lineExplanation({ ...line, place, year: lastYear }))));
    reserveTitle("concessions-title", [concessionsTitle("all")]);
    reserveTitle("concessions-yearly-title",
      [`Hectares lost each year: ${longestConcession.name}`]);
    reserveTitle("concessions-map-title",
      ["Each circle is one concession. Larger means more forest lost."]);
    reserveTitle("found",
      ["Showing 514 of 514 kabupaten and kota. Losses are added up from 2001 to 2025."]);
    reserve(".concession-words", [
      ...allPlaces.map((place) => ({ place, span: "all" })),
      ...concessions.map((concession) => ({ place: country, concession, span: "all" })),
    ].map(concessionSentence), (copy, text) => copy.lastElementChild.innerHTML = text);
    reserve("#compare", testPairs.map((pair) => comparisonTable(pair, end, views.share)));
    reserve("#dots-up", allViews.map((view) => `↑ ${view.title}`));
    reserveCodeRoom();
  }
  function reserveCodeRoom() {
    if (codeParts.length === 0) return;
    const longest = { ...chosen, place: longNames[0], other: longNames[1], view: "replaced" };
    reserve("#code-note", codeParts.map(({ dataset }) => codeNote(dataset.part, longest)));
    reserveTitle("code-title", codeParts.map(({ dataset }) => dataset.title));
  }

  // Charts that fill the height beside another figure. plotly cannot do this on its own here,
  // because its R package gives a chart a fixed size when the window changes.
  function fitChart(id) {
    const plot = chart(id);
    const { clientWidth: width, clientHeight: height } = plot;
    if (width === 0 || plot.layout.width === width && plot.layout.height === height) return;
    Plotly.relayout(plot, { width, height });
  }
  for (const id of ["compare-chart", "dots"]) {
    new ResizeObserver(() => fitChart(id)).observe(chart(id));
  }

  let resizing;
  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === lastWidth) return; // on a phone, only the address bar went away
    lastWidth = innerWidth;
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      reserveRoom();
      draw({ keepAnswer: true, hold: false });
    }, 150);
  });

  openFromAddress();
  reserveRoom();
  draw({ hold: false });
  // Once more when a font was late, because it changes how long the texts are
  if (document.fonts.status === "loading") document.fonts.ready.then(reserveRoom);
});
