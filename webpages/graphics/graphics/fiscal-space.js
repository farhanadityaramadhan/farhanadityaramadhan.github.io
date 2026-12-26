// Connects the maps, charts, tables, and controls of the budget page. fiscal-space.qmd writes
// the data first:
//   years, prices      the years, and the price index of each
//   places, islands    Indonesia, the provinces, and the island groups, each with all its budgets
//   governments        the provincial governments alone
//   kabupaten          and kota
//   numbers            every row of the budget, and its name, meaning, and colours
//   gaps, problems, movedFrom, borders    what is missing or was wrong, and why
//   jakartaIds, blues, grey
//
// In order: places, amounts, views, drawing, the sentence, questions, map and small maps,
// ranking, of every Rp 100, every row, charts, table, the two boxes with all choices, controls,
// code, page address, room for text. Every click changes `chosen` and then calls draw(). What
// other dashboard pages need too comes from src/dashboard.js.

import {
  bold, byName, chart, chartKey, codeNote, colourKey, colourMap, drawInTurn, fillPlaceMenus,
  fillRanking, find, findAll, fitChart, hideBarAfter, highest, islandNames, keepFitting,
  longestBar, makeDrawSoon, makeHoldPage, makeTable, makeTinyMaps, mapFiles, onClick,
  onNewWidth, onShapeClick, onSlide, option, optionGroup, outOf, percent, placeOptions, press,
  rankingHeading, rankingRow, readOutlines, relate, reserve, reserveTitle, saveInAddress,
  setUpCiting, setUpCode, setUpFilters, setUpMoreQuestions, setUpSharing, sum, turnYearLabels,
  wholeCountry, yearLabels, zoomTo,
} from "/src/dashboard.js";

window.addEventListener("load", () => {
  const end = years.length - 1;
  const [firstYear, lastYear] = [years[0], years[end]];

  // --- Places ---

  const { byId, country, provinces, isKabupaten, provinceOf, oneStepBack, kabupatenOf } =
    relate(places, kabupaten);

  // The six parts of Jakarta have no budget of their own. On the map of the kabupaten they are
  // areas with the numbers of DKI Jakarta.
  const jakarta = byId.get("ID-31");
  // `standsFor` is the place that an area on the map gets its numbers from.
  const areaFor = (place, id) => Object.assign(Object.create(place), { id, standsFor: place });
  const jakartaAreas = jakartaIds.map((id) => areaFor(jakarta, id));

  // A province is all its governments together. The provincial government alone is a place too,
  // and `of` is the province it belongs to.
  for (const place of governments) byId.set(place.id, place);
  const governmentAreas = governments.map((place) => areaFor(place, place.of));
  const isGovernment = (place) => Boolean(place.of);
  const governmentOf = (province) => byId.get(`${province.id}-only`) ?? country;
  const homeOf = (place) => isGovernment(place) ? byId.get(place.of) : provinceOf(place);
  // An island group is all its provinces
  for (const place of islands) {
    const boxes = provinces.filter(({ island }) => island === place.name).map(({ box }) => box);
    const edge = (k) => (k % 2 ? Math.max : Math.min)(...boxes.map((box) => box[k]));
    byId.set(place.id, Object.assign(place, { isIsland: true, box: [0, 1, 2, 3].map(edge) }));
  }
  const islandList = islandNames.map((name) => islands.find((place) => place.name === name));
  const islandOf = (place) => place === country || place.isIsland ? place
    : islandList.find(({ name }) => name === homeOf(place).island);
  const islandAreas = provinces.map((province) => areaFor(islandOf(province), province.id));
  // The kabupaten and kota of a province, of an island, or of Indonesia
  const kabupatenIn = (place) => place.isIsland
    ? kabupaten.filter((one) => provinceOf(one).island === place.name) : kabupatenOf(place);
  // One government, and not many together
  const isAlone = (place) => isKabupaten(place) || isGovernment(place) || place === jakarta;
  // Papua and Maluku are a province and an island group
  const isSameName = (place) =>
    Boolean(place.isIsland) && provinces.some(({ name }) => name === place.name);
  // The name inside a sentence, and on the map of the provinces
  const inText = (place) =>
    isGovernment(place) ? `the provincial government of ${homeOf(place).name}`
      : isSameName(place) ? `the island group ${place.name}` : place.name;
  // A province or Indonesia stands for many budgets, and not for that of the central government
  const governmentsIn = (place) =>
    isAlone(place) ? inText(place) : `all local governments in ${inText(place)}`;
  const onMap = (place) => isGovernment(place) ? homeOf(place).name : place.name;

  const nameList = (names) => names.join(", ").replace(/, ([^,]*)$/, " and $1");


  // --- Amounts ---

  // Amounts are in billion rupiah. The page starts with the groups, such as `own`. The file with
  // every single row is larger, and comes when the page is already there.
  let rows = null;
  const numberOf = new Map(numbers.map((number) => [number.key, number]));
  const incomeParts = ["own", "central", "regions", "others"];
  const spendingParts = ["staff", "goods", "capital", "passed", "help", "rest"];
  const purposes = numbers.filter(({ part }) => part === "purpose").map(({ key }) => key);
  const isPurpose = (key) => purposes.includes(key);

  // Revenue (`income`) or spending can be missing alone. Financing goes with revenue.
  const sideOf = (key) => {
    if (isPurpose(key)) return "purpose";
    const { of } = numberOf.get(key);
    return key === "spending" || of === "spending" ? "spending" : "income";
  };
  const addUp = (place, keys, i) =>
    place[keys[0]][i] === null ? null : sum(keys.map((key) => place[key][i]));
  const totalOf = (place, side, i) =>
    addUp(place, side === "spending" ? spendingParts : incomeParts, i);

  // null means that the number is not known, which is something else than 0
  function amountOf(place, key, i) {
    if (key === "income" || key === "spending") return totalOf(place, key, i);
    if (place[key] && !isPurpose(key)) return place[key][i];
    if (!rows || !numberOf.get(key).years.includes(years[i])) return null;
    const row = rows[(place.standsFor ?? place).id]?.[key];
    if (row) return row[i];
    // A row that is always 0 is not in the file
    const isKnown = isPurpose(key) ? place.education[i] : totalOf(place, sideOf(key), i);
    return isKnown === null ? null : 0;
  }

  // How much a number is of every Rp 100 of all revenue, or all spending
  function shareOf(place, key, i) {
    if (isPurpose(key)) {
      if (place[key]) return place[key][i]; // education and health come as a share
      const amount = amountOf(place, key, i);
      return amount === null
        ? null : outOf(amount, sum(purposes.map((purpose) => amountOf(place, purpose, i) ?? 0)));
    }
    const amount = amountOf(place, key, i);
    const total = totalOf(place, sideOf(key), i);
    return amount === null || !(total > 0) ? null : 100 * amount / total;
  }

  // The amount in prices of another year. Prices went up, so Rp 100 of 2008 bought more.
  const inPricesOf = (amount, i, other) =>
    amount === null ? null : amount * prices[other] / prices[i];
  // What the page shows: amounts in prices of the last year, or as they stand in the files
  const isNominal = () => chosen.prices === "nominal";
  const asShown = (amount, i) => isNominal() ? amount : inPricesOf(amount, i, end);
  const inPrices = () => isNominal() ? "nominal" : `in prices of ${lastYear}`;
  // Behind an amount of one year. Nominal is what people expect, so that says nothing.
  const priceNote = (i) => i === end || isNominal() ? "" : ` (${inPrices()})`;
  const moneyOf = (amount, i) => money(asShown(amount, i));

  const threeDigits = (value) => {
    const size = Math.abs(value);
    const text = size >= 100
      ? Math.round(size).toLocaleString("en") : String(Number(size.toPrecision(3)));
    return value < 0 ? `\u2212${text}` : text;
  };
  // Such as "Rp 12.3 trillion". `amount` is in billion rupiah.
  function money(amount) {
    if (amount === null) return "n/a";
    const size = Math.abs(amount);
    if (size === 0) return "Rp 0";
    const [value, unit] = size >= 999.5 ? [amount / 1000, "trillion"]
      : size >= 0.9995 ? [amount, "billion"] : [amount * 1000, "million"];
    const number = threeDigits(value);
    return number.startsWith("\u2212")
      ? `\u2212Rp ${number.slice(1)} ${unit}` : `Rp ${number} ${unit}`;
  }
  // Such as "Rp 31". It always follows "of every Rp 100".
  const rupiah = (share) => share > 0 && share < 1 ? "less than Rp 1" : `Rp ${Math.round(share)}`;
  const written = (value, write = percent) => value === null ? "n/a" : write(value);


  // --- Views ---

  // The most used numbers have their own explanation, and sometimes a longer name (`long`) that
  // says what is in them. `isLevel`: the number cannot be added up over the years.
  const mainNumbers = {
    income: {
      title: "All revenue: the size of the budget",
      short: "All revenue",
      explain: "All money that the local government received in one year and does not have to " +
        "pay back (Pendapatan Daerah). Loans and the surplus carried over from the year before " +
        "are not in it.",
    },
    left_before: {
      isLevel: true,
      explain: "The surplus carried over from the year before (SiLPA): all receipts of that year " +
        "minus all its payments, including loans and earlier surpluses. It is not a part of " +
        "this year's revenue.",
    },
    own: {
      long: "Own revenue (PAD: local taxes, fees, others)",
      explain: "Pendapatan Asli Daerah (PAD): the revenue that a local government raises itself. " +
        "It has four parts: local taxes, fees, dividends from companies, and others such as " +
        "interest. Income tax and VAT are not in it, because they are central taxes.",
    },
    central: {
      long: "Central transfers (DBH, DAU, DAK, others)",
      explain: "The part of all revenue that the central government transferred: DBH, DAU, DAK, " +
        "special autonomy, incentives, and village funds. What ministries spend in the region " +
        "themselves is not in it.",
    },
    staff: {
      explain: "The part of all spending for personnel: pay and allowances of civil servants " +
        "(ASN), the head of the region, and council members.",
    },
    goods: {
      explain: "The part of all spending for goods and services that are used within 12 months, " +
        "such as supplies, rent, maintenance, and travel. Goods bought to be given to people are " +
        "also here.",
    },
    capital: {
      long: "Capital spending (roads, buildings, others)",
      explain: "The part of all spending for assets that the government itself uses for more " +
        "than 12 months: land, equipment, buildings, roads, irrigation, and networks (Belanja " +
        "Modal).",
    },
    passed: {
      long: "Transfers to villages and other governments",
      explain: "The part of all spending that was paid to villages and to other local " +
        "governments (Belanja Transfer). A province mostly pays kabupaten and kota a percentage " +
        "of its taxes. A kabupaten mostly pays its villages.",
    },
    education: {
      explain: "The part of all spending for the function education, whatever was paid for: " +
        "personnel, goods, or buildings. This page has the years 2010 to 2024.",
    },
    health: {
      explain: "The part of all spending for the function health, whatever was paid for: " +
        "personnel, goods, or buildings. This page has the years 2010 to 2024.",
    },
  };
  const wholeOf = { income: "revenue", spending: "spending", purposes: "spending" };

  // A view is everything a figure needs to show one number: its titles, colours, and values
  const madeViews = new Map();
  function viewOf(key) {
    if (!madeViews.has(key)) madeViews.set(key, makeView(key));
    return madeViews.get(key);
  }
  function makeView(key) {
    const { name, official, about, of, part, limits, years: known } = numberOf.get(key);
    const isShare = Boolean(of);
    // Financing is compared with revenue, but it is not a part of it
    const isPart = part !== "financing";
    const whole = wholeOf[of];
    // Shares have the same limits for every kind of place. Amounts do not.
    const forAmounts = {
      kabupaten: limits, province: [5, 10, 20, 50], government: [2, 4, 8, 20],
      island: [25, 50, 100, 250],
    };
    const limitsAt = (level) => isShare ? limits : forAmounts[level];
    const labels = (level) => [0, ...limitsAt(level)].map((limit, k) => [
      k === 0 ? -Infinity : limit,
      k < 4 ? String(limit) : `${limit}${isShare ? "%" : " trillion"} or more`,
    ]);
    return {
      key, name, isShare, isPart, whole,
      short: name,
      title: !isShare ? name
        : isPart ? `${mainNumbers[key]?.long ?? name}, as a share of all ${whole}`
          : `${name}, against all revenue`,
      explain: `${part === "sum" ? "" : `${official}. `}${about} ` +
        (!isShare || isPart ? "" : "It is not a part of revenue. ") + yearsInWords(known),
      mapNote: !isShare || mainNumbers[key] ? ""
        : isPart ? `The map shows it as a share of all ${whole}.`
          : "The map shows how large it was for every Rp 100 of revenue.",
      isLevel: isPurpose(key),
      ...mainNumbers[key],
      known: years.map((year) => known.includes(year)),
      limits: Object.fromEntries(Object.keys(forAmounts).map((level) => [level, labels(level)])),
      of: isShare
        ? (place, i) => shareOf(place, key, i)
        : (place, i) => {
          const amount = amountOf(place, key, i);
          return amount === null ? null : asShown(amount, i) / 1000;
        },
      // In narrow lists an amount is in trillion rupiah, and the title says so
      write: (value) => written(value, isShare ? percent : threeDigits),
      unit: isShare ? "" : ", in trillion rupiah",
    };
  }
  // Such as "The files have this row from 2021 to 2025."
  function yearsInWords(known) {
    if (known.length === years.length) return "";
    const runs = [];
    for (const year of known) {
      if (runs.at(-1)?.[1] === year - 1) runs.at(-1)[1] = year;
      else runs.push([year, year]);
    }
    const parts = runs.map(([from, to]) => from === to ? `in ${from}` : `from ${from} to ${to}`);
    return `The data has it ${nameList(parts)}.`;
  }

  // What the number is, with the number of the chosen place as the example
  function explanationOf(view, place, i) {
    const value = view.of(place, i);
    const about = [view.explain.trim(), inRupiah() ? "" : view.mapNote].filter(Boolean).join(" ");
    if (!view.isShare || value === null || Math.abs(value) < 0.05) return about;
    return `${about} ${percent(value)} means Rp ${percent(value).replace("%", "")} ` +
      `${view.isPart ? "of" : "for"} every Rp 100 of ${view.whole}.`;
  }

  // --- The same number in rupiah ---

  // The maps and Figure 2 can show a share as an amount too. Its colours begin where 40, 60, 80,
  // and 93 percent of all amounts above zero lie below, in all years together, so two years can
  // be compared. `limits_for` in clean.R does the same for the shares.
  const inRupiah = () => chosen.unit === "rupiah";
  const membersAt = (level) =>
    ({ island: islandList, province: provinces, government: governments, kabupaten })[level];
  function niceLimits(values) {
    const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
    if (sorted.length === 0) return [1, 2, 3, 4];
    const twoDigits = (value) => Number(value.toPrecision(2));
    const limits = [0.4, 0.6, 0.8, 0.93].map((part) => {
      const place = (sorted.length - 1) * part;
      const low = sorted[Math.floor(place)];
      const value = low + (place % 1) * (sorted[Math.ceil(place)] - low);
      const size = 10 ** Math.floor(Math.log10(value));
      return twoDigits(Math.max(1, Math.round(2 * value / size) / 2) * size);
    });
    for (let k = 1; k < 4; k++) {
      if (limits[k] <= limits[k - 1]) limits[k] = twoDigits(1.5 * limits[k - 1]);
    }
    return limits;
  }
  const amountViews = new Map();
  function amountView(view, level) {
    const id = [view.key, level, chosen.prices, Boolean(rows)].join();
    if (!amountViews.has(id)) {
      const amount = (place, i) => asShown(amountOf(place, view.key, i), i);
      const limits = niceLimits(membersAt(level).flatMap((place) =>
        years.map((_, i) => amount(place, i))));
      const isLarge = limits[2] >= 1000; // in trillion rupiah, or in billion
      const scale = isLarge ? 0.001 : 1;
      const word = isLarge ? "trillion" : "billion";
      amountViews.set(id, {
        ...view,
        isShare: false, isAmount: true, unitName: `${word} rupiah`, unit: `, in ${word} rupiah`,
        title: mainNumbers[view.key]?.long ?? view.name,
        write: (value) => written(value, threeDigits),
        of(place, i) {
          const value = amount(place, i);
          return value === null ? null : value * scale;
        },
        limits: { [level]: [0, ...limits].map((limit, k) => [
          k === 0 ? -Infinity : limit * scale,
          `${threeDigits(limit * scale)}${k < 4 ? "" : ` ${word} or more`}`,
        ]) },
      });
    }
    return amountViews.get(id);
  }
  // What Figures 1, 2, and 5 show
  const viewOnMap = () => {
    const view = viewOf(chosen.view);
    return view.isShare && inRupiah() ? amountView(view, chosen.level) : view;
  };

  // Which of the five blues a value gets, from 1 to 5. Grey, or 0, is only for unknown numbers.
  const blueOf = (view, value, level) =>
    value === null ? 0 : view.limits[level].filter(([limit]) => value >= limit).length;
  const titleBy = (view, i) =>
    `${view.title}, ${years[i]}${view.unit}${view.isShare ? "" : priceNote(i)}`;

  // The year itself when the number is known then, or else the nearest year that has it
  function nearestKnown({ known }, i) {
    const distance = (k) => known[k] ? Math.abs(k - i) : Infinity;
    return years.reduce((best, _, k) => distance(k) < distance(best) ? k : best, i);
  }

  function tooltipOf(view, place, i) {
    const value = view.of(place, i);
    if (value === null) return "No usable number for this year";
    if (view.isAmount) return tooltipOf(viewOf(view.key), place, i);
    if (!view.isShare) return money(value * 1000) + priceNote(i);
    const amount = isPurpose(view.key) ? ""
      : `<br>${moneyOf(amountOf(place, view.key, i), i)}${priceNote(i)}`;
    return `${view.isPart ? "" : "As large as "}${percent(value)} of its ${view.whole}${amount}`;
  }


  // --- Drawing ---

  const chosen = {
    place: country,
    other: jakarta,
    measure: "own", // what Figure 11 compares, and how: "each" year, "total", or "growth"
    mode: "each",
    year: lastYear,
    view: "own",
    level: "kabupaten",
    prices: "nominal", // as in the data of the ministry, or "real": in prices of the last year
    unit: "percent", // what the maps and Figure 2 show: "percent", or "rupiah"
    marks: false, // the ten highest places with a number on the map
    group: "none", // Figure 2: one list, or a list for every "island"
  };

  function draw({ keepAnswer = false, hold = true } = {}) {
    const keepInPlace = holdPage();
    if (chosen.other === chosen.place) {
      const next = isGovernment(chosen.place) ? homeOf(chosen.place) : oneStepBack(chosen.place);
      chosen.other = chosen.place === country ? jakarta : next;
    }
    const view = viewOf(chosen.view);
    chosen.year = years[nearestKnown(view, years.indexOf(chosen.year))];
    followView();
    const i = years.indexOf(chosen.year);

    if (keepAnswer) drawReading();
    else showAnswer(); // the page now shows something else than the answer
    find("#explain").textContent = explanationOf(view, chosen.place, i);
    const word = isGovernment(chosen.place) ? "of" : "in";
    findAll(".place-name").forEach((element) =>
      element.textContent = `${word} ${inText(chosen.place)}`);
    drawControls(view);
    const onMaps = viewOnMap();
    drawMap(i, onMaps);
    drawTinyMaps(onMaps);
    drawRanking(i, onMaps);
    drawSoon("#hundred", () => drawHundred(i));
    drawSoon("#rows", () => drawRows(i));
    drawSoon("#taxes", () => drawPlaceSquares(chosen.place, i));
    drawSoon("#yearly-chart", () => drawYears(i, view));
    drawSoon("#built-chart", () => drawBuilt(i));
    drawSoon("#compare-chart", () => drawComparison(i));
    drawSoon("#table", drawTable);
    drawSoon("#copy", code.update);
    saveInAddress(addressOf(chosen), startAddress);
    if (hold) keepInPlace();
  }

  // The figure in the middle of the screen stays where it is, also when a text gets longer
  const holdPage = makeHoldPage([
    "#map", "#ranking", "#hundred", "#rows", ".tiny-maps", "#yearly-chart", "#change",
    "#built-chart", "#left-chart", "#compare", "#compare-chart", ".table-box",
  ]);
  const drawSoon = makeDrawSoon(holdPage);


  // --- The sentence beside the title ---

  const inFull = (place) => {
    if (place === country) return `<b>all local governments in Indonesia together</b>`;
    if (place === jakarta) return `<b>${place.name}</b>`;
    if (isKabupaten(place)) return `<b>${place.name}</b> (${provinceOf(place).name})`;
    if (isGovernment(place)) return `<b>${inText(place)}</b>`;
    if (place.isIsland) return `<b>all local governments in ${inText(place)} together</b>`;
    return `<b>the whole province of ${place.name}</b>`;
  };
  const lowerFirst = (text) =>
    /^[A-Z]{2}/.test(text) ? text : text[0].toLowerCase() + text.slice(1); // not DBH
  const upperFirst = (text) => text.replace(/^(<b>)?(.)/, (_, tag = "", letter) =>
    tag + letter.toUpperCase());

  // Several governments together have "their" revenue
  const itsOwn = (place) => place === country || place.isIsland ? "their" : "its";

  // --- Can two years be compared? ---

  // Why not, in one sentence. Empty when they can.
  function whyNotCompared(place, from, i) {
    const home = place.of ?? place.id;
    if (borders.some(({ id, until }) => id === home && years[from] <= until && years[i] > until)) {
      return `The borders of ${homeOf(place).name} changed between ${years[from]} and ` +
        `${years[i]}, so I do not compare these two years.`;
    }
    const isWhole = !isAlone(place) && place !== country && !place.isIsland;
    const has = (k) => totalOf(governmentOf(place), "income", k) !== null;
    return isWhole && has(from) !== has(i)
      ? `The provincial government of ${place.name} has no usable numbers in one of the two ` +
        "years, so I do not compare them." : "";
  }
  // What a reader has to know about a comparison that is still possible
  function changeNote(place, from, i) {
    if (isKabupaten(place)) {
      const start = (one) => years.findIndex((_, k) => totalOf(one, "income", k) !== null ||
        gaps.some((gap) => gap.name === one.name && gap.year === years[k]));
      const isNew = kabupatenOf(provinceOf(place))
        .some((one) => start(one) > from && start(one) <= i);
      return isNew ? ` New kabupaten or kota appeared in ${provinceOf(place).name} after ` +
        `${years[from]}, so the area of ${place.name} can have changed.` : "";
    }
    const missing = (k) => missingIn(place, "income", k).map(({ name }) => name).sort().join();
    return missing(from) === missing(i) ? "" : " Some governments are missing in one of the two " +
      "years, so a part of the change can come from that.";
  }

  // Which places are missing in the numbers of a province or Indonesia
  function missingIn(place, side, i) {
    if (isAlone(place)) return [];
    return gaps.filter((gap) => gap.side === side && gap.year === years[i] &&
      (place === country || gap.province === place.id ||
        place.isIsland && byId.get(gap.province).island === place.name));
  }
  function withoutNote(place, side, i) {
    const border = borders.find(({ id, until }) => id === place.id && years[i] <= until);
    return missingNote(place, side, i) + (border ? ` ${border.note}` : "");
  }
  function missingNote(place, side, i) {
    const missing = missingIn(place, side, i).map(({ name }) => name);
    if (missing.length === 0) return "";
    const has = missing.length === 1 ? "has" : "have";
    const isMany = missing.length > 3;
    if (side === "left") {
      return " For the surplus, " +
        `${isMany ? `${missing.length} local governments` : nameList(missing)} ${has} no usable ` +
        `number for ${years[i]}.`;
    }
    const names = isMany
      ? `${missing.length} local governments that ${has}` : `${nameList(missing)}, which ${has}`;
    return ` This is without ${names} no usable numbers for ${years[i]}.`;
  }

  // Why there is no number. The first reason that fits is the answer.
  function whyMissing(place, key, i) {
    const side = sideOf(key);
    const { problem, isAbout } = problemOf(place, key, i);
    if (isAbout) return whyWrong(place, side, problem, i);
    return whyKindsMixed(place, key, problem, i) || whyOneRow(place, key, problem, i) ||
      whyNoBudget(place, side, i) || whyLeftOut(place, key, i);
  }

  // What I found wrong in the file. `isAbout`: it is about this number, and not another one.
  function problemOf(place, key, i) {
    const side = sideOf(key);
    const code = codeOf(place);
    const found = problems.filter(({ id, year }) => id === code && year === years[i]);
    const problem = found.find(({ what }) => ["all", side].includes(what)) ??
      found.find(({ what }) => what === (key === "left_before" ? "left" : "central")) ?? found[0];
    const isAbout = problem && (["all", side].includes(problem.what) ||
      side === "purpose" && problem.what === "spending");
    return { problem, isAbout };
  }
  // The wrong numbers of a provincial government are not those of the province as a whole
  const codeOf = (place) => isGovernment(place) ? place.of : isKabupaten(place) ? place.id : null;
  const inFile = (i) => `In the ministry's file of <b>${years[i]}</b>`;

  function whyWrong(place, side, { why }, i) {
    const [what, other] = side === "income" ? ["revenue", "spending"] : ["spending", "revenue"];
    const rest = totalOf(place, side === "income" ? "spending" : "income", i);
    const isFine = rest === null ? "" :
      ` I found no such problem in its ${other}: ${bold(moneyOf(rest, i))}${priceNote(i)}.`;
    return `${inFile(i)}, the ${what} of ${inFull(place)} looks wrong to me (${why}). ` +
      `So I leave it out.${isFine}`;
  }

  // Which kind of central money it was is not clear, but the sum of all kinds is
  const centralKinds = [
    "shared_revenue", "shared_taxes", "shared_resources", "general_grant", "special_grant",
    "autonomy",
  ];
  function whyKindsMixed(place, key, problem, i) {
    const central = amountOf(place, "central", i);
    if (!centralKinds.includes(key) || central === null) return "";
    const together = " So I only show them together, as central transfers: " +
      `${bold(moneyOf(central, i))}${priceNote(i)}.`;
    if (problem?.what === "central") {
      return `${inFile(i)}, the kinds of central transfers of ${inFull(place)} look mixed up to ` +
        `me (${problem.why}).${together}`;
    }
    const isSum = !isAlone(place) && place !== country;
    return isSum && amountOf(place, "general_grant", i) === null
      ? `${inFile(i)}, the kinds of central transfers look mixed up to me for at least one local ` +
        `government in ${inText(place)}.${together}` : "";
  }

  // Only this row was wrong
  function whyOneRow(place, key, problem, i) {
    const code = codeOf(place);
    if (movedFrom.some(({ id, year, from }) => id === code && year === years[i] && from === key)) {
      return `${inFile(i)}, ${inFull(place)} wrote an amount in this row that seems to belong in ` +
        "another one: it stood there in the years before and after. So I counted it there, and " +
        "leave this row out.";
    }
    return key === "left_before" && problem?.what === "left"
      ? `${inFile(i)}, the surplus carried over of ${inFull(place)} looks wrong to me ` +
        `(${problem.why}). So I leave it out.` : "";
  }

  function whyNoBudget(place, side, i) {
    const start = years.findIndex((_, k) => totalOf(place, "income", k) !== null);
    if (i < start) {
      return `The data has no budget of ${inFull(place)} before <b>${years[start]}</b>.`;
    }
    return totalOf(place, side === "income" ? "income" : "spending", i) === null
      ? `The ministry's file of <b>${years[i]}</b> has no numbers for ${inFull(place)}.` : "";
  }

  // clean.R leaves these out, or the files do not have them
  function whyLeftOut(place, key, i) {
    const name = inFull(place);
    if (isPurpose(key)) {
      return isAlone(place)
        ? `For ${name}, the ministry's amounts by function in <b>${years[i]}</b> differ by 1% or ` +
          "more from its total spending, or almost nothing stands under education or health. So " +
          "I leave them out."
        : `For ${name}, the places with usable amounts by function in <b>${years[i]}</b> make up ` +
          "less than three quarters of the spending. So I show no number.";
    }
    if (key === "left_before") {
      return `The ministry's file of <b>${years[i]}</b> says that ${name} carried over exactly ` +
        "nothing, although something else than zero was left in the last year before it in the " +
        "data. I do not trust this, so I leave it out.";
    }
    return isAlone(place)
      ? `In <b>${years[i]}</b>, the ministry's file does not have this row for ${name}.`
      : `The data has no total of this row for ${name} in <b>${years[i]}</b>, because only some ` +
        "governments divided it in that year.";
  }

  function sentence(i, { place, view } = chosen) {
    if (!rows && !place[view] && !["income", "spending"].includes(view)) return "";
    const share = viewOf(view).of(place, i);
    if (share === null) return whyMissing(place, view, i);
    const text = (sentences[view] ?? (() => rowSentence(place, view, i)))(place, i, share);
    return upperFirst(text) + withoutNote(place, view === "left_before" ? "left" : sideOf(view), i);
  }

  const revenue = (place, i) =>
    `In <b>${years[i]}</b>, ${inFull(place)} had revenue of ` +
    `<b>${moneyOf(totalOf(place, "income", i), i)}</b>${priceNote(i)}.`;
  const spent = (place, i) =>
    `In <b>${years[i]}</b>, ${inFull(place)} spent ` +
    `<b>${moneyOf(totalOf(place, "spending", i), i)}</b>${priceNote(i)}.`;
  // Such as "Of every Rp 100, Rp 38 was for personnel."
  const partOfSpending = (what) => (place, i, share) =>
    `${spent(place, i)} Of every Rp 100, <b>${rupiah(share)}</b> was ${what}.`;
  const forFunction = (what) => (place, i, share) =>
    `Of every Rp 100 that ${inFull(place)} spent in <b>${years[i]}</b>, ` +
    `<b>${rupiah(share)}</b> was for ${what}.`;

  const sentences = {
    income(place, i) {
      const first = years.findIndex((_, k) => totalOf(place, "income", k) !== null);
      const start = `${revenue(place, i)} Loans are not in it.`;
      if (i <= first) return start;
      const why = whyNotCompared(place, first, i);
      if (why) return `${start} ${why}`;
      const before = totalOf(place, "income", first);
      const now = totalOf(place, "income", i);
      const change = 100 * (now / inPricesOf(before, first, i) - 1);
      const other = isNominal() ? i : end; // the year whose prices both amounts have
      return `${start} In prices of ${years[other]}, revenue went from ` +
        `${money(inPricesOf(before, first, other))} in ${years[first]} to ` +
        `${money(inPricesOf(now, i, other))} in ${years[i]}, which is ` +
        `<b>${percent(Math.abs(change))} ` +
        `${change < 0 ? "less" : "more"}</b>.${changeNote(place, first, i)}`;
    },
    left_before(place, i, share) {
      const amount = amountOf(place, "left_before", i);
      const from = `from ${years[i] - 1} into <b>${years[i]}</b>`;
      if (amount < 0) {
        return `${inFull(place)} carried over a shortfall of ` +
          `<b>${moneyOf(-amount, i)}</b>${priceNote(i)} ${from}: in ${years[i] - 1} payments ` +
          "were higher than receipts.";
      }
      return `${inFull(place)} carried over a surplus (SiLPA) of ` +
        `<b>${moneyOf(amount, i)}</b>${priceNote(i)} ${from}. That is as large as ` +
        `<b>${rupiah(share)}</b> for every Rp 100 of revenue in ${years[i]}.`;
    },
    own: (place, i, share) =>
      `${revenue(place, i)} Of every Rp 100, <b>${rupiah(share)}</b> was own revenue (PAD), such ` +
      `as local taxes and fees, and <b>${rupiah(shareOf(place, "central", i))}</b> was ` +
      "transferred by the central government.",
    central: (place, i) => sentences.own(place, i, shareOf(place, "own", i)),
    staff: partOfSpending("for personnel: civil servants, the head of the region, and the council"),
    goods: partOfSpending("for goods and services"),
    capital: partOfSpending("capital spending, such as on roads, buildings, and equipment"),
    passed: partOfSpending("transferred to villages and other governments"),
    education: forFunction("education"),
    health: forFunction("health"),
    spending: (place, i) => spent(place, i),
  };
  function rowSentence(place, key, i) {
    const { name } = numberOf.get(key);
    const share = shareOf(place, key, i);
    const { whole, isPart } = viewOf(key);
    const exact = share !== 0 && Math.abs(share) < 1 ? percent(share) : rupiah(share);
    const isPercent = exact.endsWith("%");
    const amount = `<b>${exact.replace("<", "less than ")}</b>`;
    const compared = isPart
      ? `That is ${amount} of ${isPercent ? `all ${whole}` : `every Rp 100 of ${whole}`}.`
      : `That is as large as ${amount} ${isPercent ? "of" : "for every Rp 100 of"} ` +
        `${itsOwn(place)} revenue, but it is not a part of revenue.`;
    // Between its own governments, so it counts once
    const isTakenOut = !isAlone(place) &&
      ["regions", "from_regions", "region_share", "region_aid"].includes(key);
    const note = !isTakenOut ? ""
      : " Payments between these governments are left out, so that money counts once.";
    return `In <b>${years[i]}</b>, "${name}" in the budget of ${inFull(place)} was ` +
      `<b>${moneyOf(amountOf(place, key, i), i)}</b>${priceNote(i)}. ${compared}${note}`;
  }


  // --- Questions ---

  // For each question: what the page should show, and the answer in words, with the most
  // important ones in bold
  const known = (list, key, i) => list.filter((place) => viewOf(key).of(place, i) !== null);
  const topOf = (key, i, list = kabupaten) =>
    highest(known(list, key, i), (place) => viewOf(key).of(place, i));
  const lowestOf = (key, i, list = kabupaten) =>
    highest(known(list, key, i), (place) => -viewOf(key).of(place, i));
  const share = (key, i) => rupiah(shareOf(country, key, i));
  const lastPurpose = years.indexOf(2024);

  // Who got the most of a number, in rupiah and as a part of revenue
  function mostOf(key, i, what, note) {
    const inOrder = (list, valueOf) => list.filter((place) => amountOf(place, key, i) !== null)
      .sort((a, b) => valueOf(b) - valueOf(a));
    const amount = (place) => amountOf(place, key, i);
    const share = (place) => shareOf(place, key, i);
    const [first, second, third] = inOrder(kabupaten, amount);
    const part = inOrder(kabupaten, share)[0];
    const [whole] = inOrder(provinces, amount);
    const show = {
      place: country, year: years[i], view: key, level: "kabupaten", unit: "rupiah", marks: true,
      group: "none", prices: "nominal",
    };
    if (!first) return { show, answer: "These numbers are still loading." };
    const size = (place) => `${bold(place.name)} (${money(amount(place))})`;
    return {
      show,
      answer: `In ${years[i]}, the kabupaten and kota with the most ${what} in rupiah were ` +
        `${size(first)}, ${size(second)}, and ${size(third)}. As a part of revenue it was ` +
        `highest in ${bold(part.name)}: ${bold(percent(share(part)))}. Of the whole provinces, ` +
        `${size(whole)} got the most.${note} The map shows the ten highest ` +
        `amounts.${missingNote(country, "income", i)}`,
    };
  }

  const questions = {
    largest() {
      const [kota, ...others] = [...known(kabupaten, "income", end)].sort((a, b) =>
        totalOf(b, "income", end) - totalOf(a, "income", end));
      const [first, second] = [...known(provinces, "income", end)].sort((a, b) =>
        totalOf(b, "income", end) - totalOf(a, "income", end));
      const size = (place) => `${bold(place.name)} (${money(totalOf(place, "income", end))})`;
      return {
        show: { place: country, year: lastYear, view: "income", level: "kabupaten" },
        answer: `By revenue in ${lastYear}, the largest budgets of kabupaten and kota are those ` +
          `of ${size(kota)}, ${size(others[0])}, and ${size(others[1])}. The smallest is that of ` +
          `${size(others.at(-1))}. Of the whole provinces, ${size(first)} and ${size(second)} ` +
          "have the most. Figure 2 has the top 100, and Figure 12 has all of " +
          `them.${missingNote(country, "income", end)}`,
      };
    },
    depend: () => mostOf("central", end, "central transfers", " Village funds are included."),
    money: () => ({
      show: { place: country, year: lastYear, view: "staff", level: "kabupaten" },
      answer: `The largest part was for ${bold("personnel")}. Of every Rp 100 that local ` +
        `governments spent in ${lastYear}, ${bold(share("staff", end))} was for personnel, ` +
        `${bold(share("goods", end))} for goods and services, ${bold(share("capital", end))} was ` +
        `capital spending, and ${bold(share("passed", end))} was transferred to villages and ` +
        `others.${missingNote(country, "spending", end)}`,
    }),
    grow() {
      const own = (i) => amountOf(country, "own", i);
      const before = inPricesOf(own(0), 0, end);
      return {
        show: {
          place: country, year: lastYear, view: "own", level: "kabupaten",
          measure: "own", mode: "growth", prices: "real",
        },
        answer: `${bold(own(end) > before ? "Yes" : "No")}: from ${bold(money(before))} in ` +
          `${firstYear} to ${bold(money(own(end)))} in ${lastYear}, both in prices of ` +
          `${lastYear}. Part of this is new rules: by 2011 the tax on property transfers, and by ` +
          "2014 the tax on land and buildings in towns and villages, moved from the central " +
          "government to kabupaten and kota. In 2014 a tax on cigarettes for the provinces " +
          `began.${changeNote(country, 0, end)}`,
      };
    },
    schools() {
      const [most, least] = [topOf("education", lastPurpose), lowestOf("education", lastPurpose)];
      return {
        show: { place: country, year: 2024, view: "education", level: "kabupaten" },
        answer: `Of every Rp 100 that local governments spent in 2024, ` +
          `${bold(share("education", lastPurpose))} was for education. For health it was ` +
          `${bold(share("health", lastPurpose))}. Among the kabupaten and kota, the share for ` +
          `education was highest in ${inFull(most)}, ` +
          `${bold(percent(shareOf(most, "education", lastPurpose)))}, and lowest in ` +
          `${inFull(least)}, ${bold(percent(shareOf(least, "education", lastPurpose)))}.` +
          missingNote(country, "purpose", lastPurpose),
      };
    },
    villages() {
      const [from, to] = [2014, 2017].map((year) => years.indexOf(year));
      return {
        show: { place: country, year: lastYear, view: "passed", level: "kabupaten" },
        answer: `In ${lastYear}, local governments transferred ` +
          `${bold(money(amountOf(country, "passed", end)))} to villages and others outside these ` +
          `budgets: ${bold(share("passed", end))} of every Rp 100 they spent. In 2014 it was ` +
          `${share("passed", from)}, and in 2017 ${share("passed", to)}. The data has no row for ` +
          "villages alone. I think most of it is for them, because the village funds of the " +
          `central government began in 2015.${missingNote(country, "spending", end)}`,
      };
    },
    built() {
      const amounts = assetKeys.map((key) => [key, amountOf(country, key, end)]);
      const [first, second, third] = amounts.sort((a, b) => b[1] - a[1]);
      const total = amountOf(country, "capital", end);
      const part = ([key, amount]) =>
        `${bold(numberOf.get(key).name.toLowerCase())}: ${percent(outOf(amount, total))}`;
      return {
        show: { place: country, year: lastYear, view: "capital", level: "kabupaten" },
        answer: `In ${lastYear}, the capital spending of local governments was ` +
          `${bold(money(total))}. The largest parts were ${part(first)}; ${part(second)}; ` +
          `${part(third)}. Figure 8 shows the other years.`,
      };
    },
    left() {
      const most = topOf("left_before", end);
      return {
        show: { place: country, year: lastYear, view: "left_before", level: "kabupaten" },
        answer: "Local governments carried over " +
          `${bold(money(amountOf(country, "left_before", end)))} from ${years[end - 1]} into ` +
          `${lastYear}. That is as large as ${bold(share("left_before", end))} for every Rp 100 ` +
          `of revenue in ${lastYear}. Compared with its revenue, ${inFull(most)} carried over ` +
          `the most: ${bold(percent(shareOf(most, "left_before", end)))}.`,
      };
    },
    borrow() {
      const loans = years.map((_, i) => inPricesOf(amountOf(country, "loans", i), i, end));
      const top = loans.indexOf(Math.max(...loans));
      const size = (i) => percent(shareOf(country, "loans", i));
      return {
        show: {
          place: country, year: lastYear, view: "loans", level: "kabupaten", prices: "real",
        },
        answer: `${bold("Yes, but little compared with their revenue")}. In ${lastYear} they ` +
          `received loans of ${bold(money(loans[end]))}, as large as ${size(end)} of their ` +
          `revenue. The highest year was ${years[top]}: ${bold(money(loans[top]))}, or ` +
          `${size(top)}. The amounts are in prices of ${lastYear}. Figure 9 also shows what they ` +
          "repaid.",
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


  // --- Map and small maps ---

  const map = chart("map");
  const outlines = {}; // the small maps use the file of the large map

  // The provinces and the provincial governments have the same map
  const fileOf = (level) => level === "kabupaten" ? "kabupaten" : "province";

  // The map shows the kabupaten and kota of one province
  const isZoomedIn = () => chosen.level === "kabupaten" && provinceOf(chosen.place) !== country;

  // What the maps show: which areas, and which part of the world
  function mapArea() {
    const province = provinceOf(chosen.place);
    const isZoomed = isZoomedIn();
    const areasIn = (province) => {
      if (province === jakarta) return jakartaAreas;
      const hasJakarta = province === country || province === islandOf(jakarta);
      return hasJakarta ? [...kabupatenIn(province), ...jakartaAreas] : kabupatenIn(province);
    };
    const wholeProvinces =
      { island: islandAreas, province: provinces, government: governmentAreas };
    return {
      areas: wholeProvinces[chosen.level] ?? areasIn(province),
      box: isZoomed ? zoomTo(province) : wholeCountry,
      isZoomed,
    };
  }

  // What one area of the map is. A province and its government are easy to mix up.
  const levelNotes = {
    island: "<b>Islands:</b> each island or island group adds up all its whole provinces. Money " +
      "they pay each other counts once.",
    kabupaten: "<b>Kabupaten and kota:</b> each area is one kabupaten or kota with its own budget.",
    province: "<b>Whole provinces:</b> each area adds up the budget of the provincial government " +
      "and the budgets of all its kabupaten and kota. Money they pay each other counts once.",
    government: "<b>Provincial governments only:</b> each area shows one budget, that of the " +
      "governor and the provincial agencies. The budgets of its kabupaten and kota are not in it.",
  };

  function drawMap(i, view) {
    const { place: chosenPlace, level } = chosen;
    const { areas, box, isZoomed } = mapArea();
    drawInTurn(map, async () => {
      await colourMap(map, {
        file: mapFiles[fileOf(level)], areas, box,
        blueOf: (place) => blueOf(view, view.of(place, i), level),
        textOf: (place) => `<b>${onMap(place)}</b><br>${tooltipOf(view, place, i)}`,
        isChosen: (place) => (place.standsFor ?? place) === chosenPlace,
        hasBorders: level !== "kabupaten" || isZoomed,
      });
      drawMarks();
      const file = fileOf(level);
      if (outlines[file]) return;
      outlines[file] = readOutlines(mapFiles[file]);
      drawTinyMaps(viewOnMap());
    });

    find("#map-title").textContent = titleBy(view, i);
    find("#level-note").innerHTML = levelNotes[level];
    find("#back").hidden = !isZoomed;
    find("#back").textContent = `← All of ${oneStepBack(chosenPlace).name}`;
    find("#key").innerHTML = colourKey(view.limits[level], blues) +
      '<span class="key-none">No numbers</span>';
  }

  // --- The ten highest places on the map ---

  const canMark = () => chosen.level !== "island" && !isZoomedIn();
  function topTen() {
    if (!chosen.marks || !canMark()) return [];
    const view = viewOnMap();
    const i = years.indexOf(chosen.year);
    return membersAt(chosen.level).filter((place) => view.of(place, i) !== null)
      .sort((a, b) => view.of(b, i) - view.of(a, i)).slice(0, 10);
  }
  function drawMarks() {
    const layer = find("#map-marks");
    const { projection } = map._fullLayout.geo._subplot;
    const centres = new Map([...findAll("#map .choroplethlocation")]
      .map(({ __data__: { loc, ct } }) => [loc, ct]));
    // The key of the colours lies on the map too, so the numbers stay out of it
    const box = map.getBoundingClientRect();
    const key = find("#key").getBoundingClientRect();
    const room = 11; // as wide as a circle needs
    const [left, right] = [key.left - box.left - room, key.right - box.left + room];
    const [top, bottom] = [key.top - box.top - room, key.bottom - box.top + room];
    const marks = topTen().map((place, k) => {
      const id = place === jakarta && chosen.level === "kabupaten"
        ? jakartaIds[0] : place.of ?? place.id;
      const [x, y] = projection(centres.get(id));
      return { rank: k + 1, name: onMap(place), x, y, atX: x, atY: y };
    });
    // Places close together, such as the cities around Jakarta, move apart until all are readable
    for (let turn = 0; turn < 80; turn++) {
      for (const a of marks) for (const b of marks) {
        const [dx, dy] = [b.x - a.x || 0.1 * (b.rank - a.rank), b.y - a.y];
        const away = Math.hypot(dx, dy);
        if (a === b || away >= 20) continue;
        const push = (20 - away) / 2 / (away || 1);
        [a.x, a.y, b.x, b.y] = [a.x - dx * push, a.y - dy * push, b.x + dx * push, b.y + dy * push];
      }
      for (const mark of marks) {
        if (mark.x < left || mark.x > right || mark.y < top || mark.y > bottom) continue;
        if (mark.y - top < right - mark.x) mark.y = top - 1;
        else mark.x = right + 1;
      }
    }
    layer.innerHTML = marks.map(({ x, y, atX, atY }) =>
      `<line x1="${atX}" y1="${atY}" x2="${x}" y2="${y}"></line>`).join("") +
      marks.map(({ rank, x, y }) =>
        `<circle cx="${x}" cy="${y}" r="9"></circle>` +
        `<text x="${x}" y="${y + 4}">${rank}</text>`).join("");
  }

  const tinyMaps = makeTinyMaps();
  function drawTinyMaps(view) {
    const name = inText(chosen.place);
    find("#tiny-title").textContent =
      "The number under each map is for " +
        `${name}${view.unit}${view.isShare ? "" : `, ${inPrices()}`}.`;
    tinyMaps.write((i) => {
      if (!view.known[i]) return { text: `${years[i]}: not in the data` };
      const value = view.write(view.of(chosen.place, i));
      return { number: value, text: `${years[i]}, ${name}: ${value}` };
    });

    const { level } = chosen;
    if (!outlines[fileOf(level)]) return; // the large map is still reading the file
    const { areas, box, isZoomed } = mapArea();
    tinyMaps.colour({
      key: [chosen.view, level, Boolean(rows), chosen.prices, chosen.unit], areas, box,
      detail: isZoomed ? "exact" : "simple",
      hasBorders: isZoomed || level !== "kabupaten",
      outlines: outlines[fileOf(level)],
      colours: [grey, ...blues],
      colourAt: (place, i) => blueOf(view, view.of(place, i), level),
    });
  }


  // --- Ranking ---

  const longestList = 100;
  const longestPerIsland = 20;

  function drawRanking(i, view) {
    const { level } = chosen;
    const province = provinceOf(chosen.place);
    const isZoomed = isZoomedIn();
    const members = !isZoomed ? membersAt(level)
      : province === jakarta ? [jakarta] : kabupatenIn(province);
    const list = makeList(i, view, members);

    // What the numbers are stands once, above the first list
    const compared = view.isPart ? `of all ${view.whole}` : "of revenue in size";
    const what = `<small>${view.isShare ? compared : view.unitName ?? "trillion rupiah"}</small>`;
    const headings = {
      island: `All ${members.length} island groups`,
      province: `All ${members.length} provinces`,
      government: `All ${members.length} provincial governments`,
      kabupaten: `Top ${longestList} kabupaten and kota`,
    };
    const perIsland = () => islandNames.flatMap((name, k) => {
      const group = members.filter((place) => homeOf(place).island === name);
      const heading = group.length > longestPerIsland
        ? `${name}: top ${longestPerIsland} of ${group.length}` : name;
      return [rankingHeading(heading, k === 0 ? what : ""), list(group, longestPerIsland)];
    });
    const content = isZoomed
      ? [rankingHeading(province.name, view.write(view.of(province, i))), list(members)]
      : chosen.group === "island" && level !== "island" ? perIsland()
        : [rankingHeading(headings[level], what), list(members, longestList)];
    find("#ranking-title").textContent =
      `${view.short}, ${years[i]}${view.isShare ? "" : priceNote(i)}`;
    press("group", chosen.group);
    press("marks", chosen.marks);
    press("unit", chosen.unit);
    // Hidden when there is nothing to choose: some numbers are always in rupiah, and some lists
    // cannot be divided by island
    find("#unit-choice").classList.toggle("is-off", !viewOf(chosen.view).isShare);
    find("#ranking-group").classList.toggle("is-off", isZoomed || level === "island");
    fillRanking(find("#ranking"), content);
  }

  // Gives back a function that makes the list of a group, with the highest number first. The
  // bars of all groups have the same scale.
  function makeList(i, view, members) {
    const id = [view.key, Boolean(rows), chosen.prices, view.unit].join(" ");
    const longest = longestBar(id, members, years, (place, k) => view.of(place, k) ?? 0);
    const marked = topTen();
    const row = (place) => {
      const value = view.of(place, i);
      const rank = marked.indexOf(place) + 1;
      const width = `width: ${100 * Math.abs(value ?? 0) / longest}%`;
      return rankingRow({
        name: rank === 0 ? onMap(place) : `${rank}. ${onMap(place)}`,
        value: view.write(value),
        bars: [value < 0 ? `${width}; --bar: ${blues[1]}` : width],
        isChosen: place === chosen.place,
        choose: () => choosePlace(place),
      });
    };
    const valueOf = (place) => view.of(place, i) ?? -Infinity;
    return (group, count = group.length) => {
      const element = document.createElement("ol");
      const sorted = [...group].sort((a, b) => valueOf(b) - valueOf(a));
      element.append(...sorted.slice(0, count).map(row));
      return element;
    };
  }


  // --- Of every Rp 100 ---

  // Revenue in blues, spending in greys
  const pieceColours = {
    own: blues[4], central: blues[3], regions: blues[2], others: blues[1],
    staff: "#37424d", goods: "#65717d", capital: "#8f9aa5", passed: "#b7bfc7", help: "#d5dade",
    rest: "#eceef0",
  };

  function drawHundred(i) {
    const { place } = chosen;
    find("#hundred-title").textContent =
      `All revenue by source, and all spending by type, ${years[i]}`;
    drawPieces("from", incomeParts, i);
    drawPieces("to", spendingParts, i);
    const notes = ["income", "spending"].map((side) => withoutNote(place, side, i));
    find("#hundred-note").innerHTML = notes[0] === notes[1] ? notes[0]
      : `${notes.map((note, k) => note && `${k ? "Spending" : "Revenue"}: ${note.trim()}`)
        .filter(Boolean).join(" ")} So do not compare all revenue with all spending for this year.`;
  }

  function drawPieces(id, keys, i) {
    const box = find(`#${id}`);
    const parts = keys.map((key) => ({ key, share: shareOf(chosen.place, key, i) }));
    if (parts[0].share === null) {
      box.innerHTML = `<p>${whyMissing(chosen.place, keys[0], i)}</p>`;
      find(`#${id}-small`).textContent = "";
      return;
    }
    const nameOf = (key) => numberOf.get(key).name;
    box.innerHTML = parts.filter(({ share }) => share > 0).map(({ key, share }) => `
      <button type="button" class="piece" data-piece="${key}" data-name="${nameOf(key)}"
        data-share="${share}" aria-pressed="${key === chosen.view}"
        title="${nameOf(key)}: ${percent(share)}"
        style="--part: ${Math.max(share, 0.4)}; --colour: ${pieceColours[key]}">
        <i></i><span><b>${share < 1 ? "<1" : Math.round(share)}</b> ${nameOf(key)}</span>
      </button>`).join("");
    box.querySelectorAll("button").forEach((button) =>
      button.addEventListener("click", () => chooseView(button.dataset.piece)));
    listNarrowPieces(id);
  }

  // A piece that is too narrow for its name is listed below the bar
  function listNarrowPieces(id) {
    const box = find(`#${id}`);
    const narrow = [...box.children].filter(({ dataset }) =>
      dataset.share * box.clientWidth / 100 < 84);
    for (const piece of box.children) {
      piece.classList.toggle("piece--small", narrow.includes(piece));
    }
    const list = narrow.map(({ dataset: { name, share } }) =>
      `${lowerFirst(name)} ${share < 1 ? "less than 1" : Math.round(share)}`);
    find(`#${id}-small`).textContent =
      list.length === 0 ? "" : `Too small for a label: ${list.join("; ")}`;
  }


  // --- The revenue of the chosen place in a hundred squares ---

  // Figure 17. The same colours as in Figure 13: navy for local taxes, blue for central transfers
  function drawPlaceSquares(place, i) {
    const share = (key) => shareOf(place, key, i);
    const name = inText(place);
    find("#place-squares-title").textContent = isAlone(place)
      ? `Every Rp 100 that ${name} received, ${years[i]}`
      : `Every Rp 100 that local governments in ${name} received, ${years[i]}`;
    const isKnown = share("own") !== null && share("taxes") !== null;
    for (const part of [".squares", ".squares-key"]) find("#place-squares " +
      `${part}`).hidden = !isKnown;
    find("#place-squares-words").textContent = isKnown ? ""
      : rows || share("own") === null ? `There is no usable number for ${name} in ` +
        `${years[i]}.` : "";
    if (!isKnown) return;
    // Whole squares that always add up to 100
    const [taxes, sent, rest] =
      [share("taxes"), share("central"), 100 - share("own") - share("central")].map(Math.round);
    const own = Math.max(0, 100 - taxes - sent - rest);
    find("#place-squares-words").textContent = `Rp ${sent} of every Rp 100 came from the central ` +
      "government. For another place or year, use the menus at the top.";
    const parts = [
      [isAlone(place) ? "Grants and other " +
        "governments" : "Grants and other " +
        "revenue", rest, blues[0]],
      ["Central transfers", sent, blues[3]],
      ["Fees and other own revenue", own, blues[2]],
      ["Local taxes", taxes, blues[4]],
    ];
    find("#place-squares .squares").innerHTML = parts.map(([, count, colour]) =>
      `<i style="--colour: ${colour}"></i>`.repeat(count)).join("");
    find("#place-squares .squares-key").innerHTML = parts
      .filter(([, count]) => count > 0).map(([label, count, colour]) =>
        `<li><i style="--colour: ${colour}"></i><b>${count}</b> ${label}</li>`).join("");
  }


  // --- Every row of the budget ---

  const columnsOfRows = [
    { part: "income", title: "Revenue", total: "income", note: "Where the money came " +
      "from", share: "% " +
      "of revenue" },
    { part: "spending", title: "Spending by " +
      "type", total: "spending", note: "What the money was " +
      "paid for", share: "% " +
      "of spending" },
    { part: "purpose", title: "Spending by " +
      "function", note: "Same spending, by " +
      "task", share: "% " +
      "of spending" },
    { part: "financing", title: "Financing", note: "Not revenue or " +
      "spending", share: "against " +
      "revenue" },
  ];

  function drawRows(i) {
    const { place, view } = chosen;
    const box = find("#rows");
    const isListed = numberOf.get(view).part !== "sum";
    find("#rows-title").textContent = `The budget${isAlone(place) ? "" : "s"} of ` +
      `${governmentsIn(place)}, ${years[i]}${priceNote(i)}`;
    find("#rows-reading").textContent = rowsExplanation(place, i);
    find("#rows-hint").textContent = isListed
      ? `"${numberOf.get(view).name}" is on the map now.` : "Click a row to see it on the map.";
    find("#to-map").hidden = !isListed;
    if (!rows) return;

    // The list keeps its place when something else is chosen
    const { scrollTop } = box;
    box.innerHTML = columnsOfRows.map(({ part, title, total, note, share }) => {
      const members = numbers.filter((number) => number.part === part);
      const groups = [...new Set(members.map(({ group }) => group))];
      const amount = total ? moneyOf(totalOf(place, total, i), i) : "";
      // A group has a heading, unless its first row already has the same name
      const groupOf = (group) => {
        const inGroup = members.filter((number) => number.group === group);
        const hasHeading = groups.length > 1 && inGroup[0].name !== group;
        const heading = hasHeading
          ? `<h4><span>${group}</span>${groupSum(place, inGroup, i)}</h4>` : "";
        const isLead = (number) => groups.length > 1 && !hasHeading && number === inGroup[0];
        return heading +
          inGroup.map((number) => budgetRow(place, number, i, isLead(number))).join("");
      };
      return `<div>
        <h3><span>${title}</span><span>${amount}</span></h3>
        <p><span>${note}</span><span>${share}</span></p>
        ${groups.map(groupOf).join("")}
      </div>`;
    }).join("");
    box.scrollTop = scrollTop;
    box.querySelectorAll("button").forEach((button) =>
      button.addEventListener("click", () => chooseView(button.dataset.row)));
  }

  // All rows of a group together, such as the own revenue. The parts of a row do not count again.
  function groupSum(place, members, i) {
    const amounts = members.filter(({ within }) => !within)
      .map(({ key }) => amountOf(place, key, i)).filter((amount) => amount !== null);
    if (amounts.length === 0) return "";
    return `<span>${moneyOf(sum(amounts), i).replace("Rp ", "")}</span>`;
  }

  // Reads the chosen row aloud, or the sum when that is chosen
  function rowsExplanation(place, i) {
    const key = chosen.view;
    const view = viewOf(key);
    const { name, about, part } = numberOf.get(key);
    const amount = amountOf(place, key, i);
    const share = shareOf(place, key, i);
    const compared = `${percent(share)} ${view.isPart ? "of" : "compared with"} all ${view.whole}`;
    const sizes = [
      ...(amount === null ? [] : [moneyOf(amount, i)]),
      ...(share === null || !view.isShare ? [] : [compared]),
    ];
    const reading = sizes.length === 0
      ? `There is no usable number for "${name}" of ${inText(place)} in ${years[i]}.`
      : `"${name}" was ${sizes.join(", or ")}. ${about}`;
    const twice = part === "purpose"
      ? " This is the same spending as in the second list, grouped by task. Do not add the two " +
        "up." : "";
    if (viewOf("education").known[i]) return reading + twice;
    const why = years[i] > 2024
      ? `for ${years[i]} the ministry has only published the plan by function, not what was spent`
      : "I only use spending by function from 2010 on";
    return `${reading} The third list is empty, because ${why}.`;
  }

  function budgetRow(place, { key, name, official, about, within, years: known }, i, isLead) {
    const amount = amountOf(place, key, i);
    const share = shareOf(place, key, i);
    const isInFile = known.includes(years[i]);
    const [first, second] = isInFile
      ? [amount === null ? "" : moneyOf(amount, i).replace("Rp ", ""), written(share)]
      : [otherYears(known, years[i]), ""];
    const kind = within ? "row-part" : isLead ? "row-lead" : "";
    return `<button type="button" data-row="${key}" title="${official}: ${about}"
      class="${kind}${isInFile ? "" : " row-off"}" aria-pressed="${key === chosen.view}">
      <span>${name}</span><span>${first}</span><b>${second}</b></button>`;
  }
  // For a row that the files do not have in the chosen year: when they do
  function otherYears(known, year) {
    if (known.length === 1) return `only in ${known[0]}`;
    const next = known.find((other) => other > year);
    return next ? `from ${next}` : `until ${known.at(-1)}`;
  }


  // --- Charts ---

  // Amounts of a chart are in trillion or billion rupiah, whichever is easier to read
  function unitFor(amounts) {
    const top = Math.max(...amounts.flat().map((amount) => Math.abs(amount ?? 0)));
    return top >= 10000 ? { name: "trillion rupiah", scale: 0.001 }
      : { name: "billion rupiah", scale: 1 };
  }
  const scaled = (amounts, { scale }) =>
    amounts.map((amount) => amount === null ? null : amount * scale);

  // Year by year: the number of the map, and the rest of all revenue or spending
  function drawYears(i, view) {
    drawYearly(i, view);
    drawChange(i);
  }
  function yearlyLayers(place, view) {
    const { key, isShare, whole } = view;
    if (isPurpose(key)) {
      const layers = [years.map((_, k) => view.of(place, k))];
      return { layers, names: [view.name], isPercent: true };
    }
    const real = (amounts) => amounts.map((amount, k) => asShown(amount, k));
    const amounts = years.map((_, k) => amountOf(place, key, k));
    const hasRest = isShare && numberOf.get(key).part !== "financing" &&
      [...incomeParts, ...spendingParts].includes(key);
    if (!hasRest) return { layers: [real(amounts)], names: [view.name] };
    const rest = years.map((_, k) =>
      amounts[k] === null ? null : totalOf(place, whole, k) - amounts[k]);
    return { layers: [real(amounts), real(rest)], names: [view.name, `All other ${whole}`] };
  }
  function yearlyTitle(view, unit) {
    return isPurpose(view.key)
      ? `${view.title}, year by year`
      : `${view.name}, year by year, in ${unit.name}, ${inPrices()}`;
  }
  function yearlyKey(names, year) {
    return names.length > 1
      ? chartKey([`${names[0]}, ${year}`, "Other years", names[1]], [blues[4], blues[3], blues[0]])
      : chartKey([year, "Other years"], [blues[4], blues[0]]);
  }
  function drawYearly(i, view) {
    const { layers, names, isPercent } = yearlyLayers(chosen.place, view);
    const unit = unitFor(layers);
    find("#yearly-title").textContent = yearlyTitle(view, unit);
    find("#yearly-key").innerHTML = yearlyKey(names, years[i]);
    const [first, second = years.map(() => null)] =
      isPercent ? layers : layers.map((layer) => scaled(layer, unit));
    const other = names.length > 1 ? blues[3] : blues[0];
    const suffix = isPercent ? "%" : "";
    Plotly.update(chart("yearly-chart"), {
      x: [years, years],
      y: [first, second],
      name: [names[0], names[1] ?? ""],
      "marker.color": [years.map((_, k) => k === i ? blues[4] : other), blues[0]],
      hovertemplate: `%{y:,.${isPercent ? 1 : 3}${isPercent ? "f" : "~r"}}${suffix}`,
      hoverinfo: ["all", names.length > 1 ? "all" : "skip"],
    }, { "yaxis.ticksuffix": suffix, ...yearLabels() });
    fitChart("yearly-chart");
  }

  // Nominal amounts grow also because prices rise, so Figure 7 gives the real change of the total
  function realChange(place, from, i) {
    const [before, now] = [totalOf(place, "income", from), totalOf(place, "income", i)];
    if (!isNominal() || before === null || now === null || from === i) return "";
    const change = growthInWords(100 * (now / inPricesOf(before, from, i) - 1));
    return ` In prices of ${years[i]}, all revenue went from ` +
      `${money(inPricesOf(before, from, i))} to ${money(now)} ` +
      `(${change}).${changeNote(place, from, i)}`;
  }

  // The first year, the change, and the chosen year
  function changeTable(place, i) {
    const start = years.findIndex((_, k) =>
      totalOf(place, "income", k) !== null && totalOf(place, "spending", k) !== null);
    const from = Math.min(start, i);
    const why = whyNotCompared(place, from, i);
    const unit = unitFor(["income", "spending"].map((side) => asShown(totalOf(place, side, i), i)));
    // Such as 0.04, not 0.0369
    const inTable = (value) =>
      Math.abs(value) < 1 ? String(Number(value.toFixed(2))) : threeDigits(value);
    const row = (key) => {
      const now = asShown(amountOf(place, key, i), i);
      const before = asShown(amountOf(place, key, from), from);
      const write = (amount) => amount === null ? "n/a" : inTable(amount * unit.scale);
      // From almost nothing, a percentage would be huge and say little
      const isTooSmall = before === null || before <= 0 || write(before) === "0";
      const change = now === null || isTooSmall || from === i || why
        ? "n/a" : growthInWords(100 * (now / before - 1));
      const isTotal = numberOf.get(key).of === null;
      return `<tr class="${isTotal ? "total" : ""}${key === chosen.view ? " now" : ""}">
        <th scope="row">${numberOf.get(key).name}</th>
        <td>${write(before)}</td><td>${change}</td><td>${write(now)}</td></tr>`;
    };
    const keys = ["income", ...incomeParts, "spending", ...spendingParts];
    return {
      title: from === i ? `Revenue and spending in ${years[i]}, the first year`
        : `What changed from ${years[from]} to ${years[i]}`,
      note: `In ${unit.name}, ${inPrices()}.${why ? ` ${why}` : realChange(place, from, i)}`,
      html: `<thead><tr><th scope="col"></th><th scope="col">${years[from]}</th>
        <th scope="col">Change</th><th scope="col">${years[i]}</th></tr></thead>
        <tbody>${keys.map(row).join("")}</tbody>`,
    };
  }
  const growthInWords = (change) => {
    const rounded = Math.round(change);
    if (rounded === 0) return "0%";
    return `${rounded > 0 ? "+" : "\u2212"}${Math.abs(rounded).toLocaleString("en")}%`;
  };
  function drawChange(i) {
    const { title, note, html } = changeTable(chosen.place, i);
    find("#change-title").textContent = title;
    find("#change-note").textContent = note;
    find("#change").innerHTML = html;
  }

  // What was built and bought. For some years the files only give the total.
  const assetKeys = [
    "roads", "buildings", "machines", "land", "other_fixed_assets", "other_assets",
  ];
  for (const id of ["built", "left"]) {
    const { data } = chart(`${id}-chart`);
    find(`#${id}-key`).innerHTML =
      chartKey(data.map(({ name }) => name), data.map(({ marker }) => marker.color));
  }
  function drawBuilt(i) {
    const { place } = chosen;
    if (!rows) return;
    const real = (key) => years.map((_, k) => asShown(amountOf(place, key, k), k));
    const [roads, buildings, machines, land, fixed, others] = assetKeys.map(real);
    const other = fixed.map((amount, k) =>
      amount === null && others[k] === null ? null : (amount ?? 0) + (others[k] ?? 0));
    const total = real("capital");
    const layers = [roads, buildings, machines, land, other];
    const unknown = total.map((amount, k) => {
      if (amount === null) return null;
      const rest = amount - sum(layers.map((layer) => layer[k] ?? 0));
      return rest > 0.005 * amount ? rest : null;
    });
    const unit = unitFor([total]);
    find("#built-unit").textContent = `In ${unit.name}, ${inPrices()}`;
    find("#built-explain").textContent = builtExplanation(place, i);
    Plotly.update(chart("built-chart"), {
      x: [...layers, unknown].map(() => years),
      y: [...layers, unknown].map((layer) => scaled(layer, unit)),
      hovertemplate: "%{y:,.3~r}",
    }, yearLabels());
    fitChart("built-chart");

    const saved = ["left_before", "loans", "debt_repaid"].map(real);
    const savedUnit = unitFor(saved);
    find("#left-unit").textContent = `In ${savedUnit.name}, ${inPrices()}`;
    find("#left-explain").textContent = leftExplanation(place, i);
    Plotly.update(chart("left-chart"), {
      x: saved.map(() => years),
      y: saved.map((amounts) => scaled(amounts, savedUnit)),
      hovertemplate: "%{y:,.3~r}",
    }, yearLabels());
    fitChart("left-chart");
  }

  // These read the chosen year aloud. The amounts are those of the charts.
  const inYear = (i) => i === end || isNominal()
    ? `In ${years[i]}` : `In ${years[i]} (in prices of ${lastYear})`;
  function builtExplanation(place, i) {
    const amount = amountOf(place, "capital", i);
    if (amount === null) return `There is no usable number for ${inText(place)} in ${years[i]}.`;
    const parts = assetKeys.map((key) => [key, amountOf(place, key, i)])
      .filter(([, amount]) => amount !== null);
    const start = `${inYear(i)}, the capital spending of ${governmentsIn(place)} was ` +
      `${money(asShown(amount, i))}.`;
    if (parts.length === 0) return `${start} The data of that year does not divide it by kind of ` +
      "asset.";
    const [key, part] = highest(parts, ([, amount]) => amount);
    if (!(part > 0)) return start;
    const divided = sum(parts.map(([, amount]) => amount));
    const largest = `the largest part was for ${numberOf.get(key).name.toLowerCase()}: ` +
      `${percent(outOf(part, divided))}.`;
    return divided > 0.995 * amount ? `${start} T${largest.slice(1)}`
      : `${start} Only ${percent(outOf(divided, amount))} of it is divided by kind of asset in ` +
        `the data. Of that part, ${largest}`;
  }
  function leftExplanation(place, i) {
    const [left, borrowed, repaid] = ["left_before", "loans", "debt_repaid"]
      .map((key) => asShown(amountOf(place, key, i), i));
    if (borrowed === null) return `There is no usable number for ${inText(place)} in ${years[i]}.`;
    const name = upperFirst(governmentsIn(place));
    const start = left === null
      ? `I have no usable number for the surplus that ${governmentsIn(place)} carried over into ` +
        `${years[i]}.`
      : left === 0 ? `${name} carried over nothing from ${years[i] - 1}.`
        : left < 0 ? `${name} carried over a shortfall of ${money(-left)} from ${years[i] - 1}.`
        : `${name} carried over a surplus of ${money(left)} from ${years[i] - 1}.`;
    return `${start} ${inYear(i)}, loans received were ${money(borrowed)}, and debt principal ` +
      `repaid was ${money(repaid)}, without interest.${missingNote(place, "left", i)}`;
  }

  // Two places in numbers. A row that is not known in this year says which years have it.
  const rowsToCompare = [
    "income", "own", "central", "regions", "spending", "staff", "goods", "capital", "passed",
    "education", "health", "left_before",
  ];
  function comparisonTable(pair, i, marked) {
    const row = (key) => {
      const view = viewOf(key);
      const write = (place) => !view.known[i] ? otherYears(numberOf.get(key).years, years[i])
        : view.isShare ? view.write(view.of(place, i)) : moneyOf(amountOf(place, key, i), i);
      return `<tr${key === marked ? ' class="now"' : ""}><th scope="row">${view.name}</th>
        ${pair.map((place) => `<td>${write(place)}</td>`).join("")}</tr>`;
    };
    const keys = rowsToCompare.includes(marked) ? rowsToCompare : [...rowsToCompare, marked];
    return `<thead><tr><th scope="col">In ${years[i]}${priceNote(i)}</th>
      ${pair.map(({ name }) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
      <tbody>${keys.map(row).join("")}</tbody>`;
  }

  // A new view on the page also changes Figure 11. After that, visitors can still choose
  // something else there.
  let followedView = chosen.view;
  function followView() {
    if (chosen.view !== followedView && chosen.measure !== chosen.view) {
      Object.assign(chosen, { measure: chosen.view, mode: "each" });
    }
    followedView = chosen.view;
    if (viewOf(chosen.measure).isLevel) chosen.mode = "each";
  }

  // The points of one line. A year that is not known is null, which leaves a gap.
  // each:   the same number as on the map
  // total:  all years so far together
  // growth: compared with the first year
  function lineOf(place, { measure, mode }) {
    const view = viewOf(measure);
    if (mode === "each") {
      return years.map((_, k) => view.isShare
        ? view.of(place, k) : asShown(amountOf(place, measure, k), k));
    }
    const amounts = years.map((_, k) => asShown(amountOf(place, measure, k), k));
    if (mode === "growth") {
      // The first year with an amount above 0 is where the line starts
      const start = amounts.findIndex((amount) => amount !== null && amount > 0);
      return amounts.map((amount, k) =>
        amount === null || start === -1 || k < start || whyNotCompared(place, start, k)
          ? null : 100 * (amount / amounts[start] - 1));
    }
    let total = 0;
    return amounts.map((amount) => amount === null ? null : total += amount);
  }

  const isInPercent = ({ measure, mode }) =>
    mode === "growth" || mode === "each" && viewOf(measure).isShare;
  function lineTitle(line, unit, start = firstYear) {
    const { measure, mode } = line;
    const { title, name } = viewOf(measure);
    if (mode === "growth") return `${name}: change since ${start} in percent, ${inPrices()}`;
    if (mode === "total") return `${name}: added up since ${start}, in ${unit.name}, ${inPrices()}`;
    return isInPercent(line) ? `${title}, each ` +
      "year" : `${name}, each year, in ${unit.name}, ` +
      `${inPrices()}`;
  }

  // Reads one point of the line of the chosen place, so it is clear what the numbers mean
  function lineExplanation({ place, measure, mode, year }) {
    const view = viewOf(measure);
    const i = nearestKnown(view, years.indexOf(year));
    const values = lineOf(place, { measure, mode });
    const name = inText(place);
    if (values[i] === null) {
      const start = values.findIndex((value) => value !== null);
      const hasStart = mode === "growth" && start !== -1 && start < i;
      return hasStart && whyNotCompared(place, start, i) ||
        `There is no usable number for ${name} in ${years[i]}.`;
    }
    const what = lowerFirst(view.name);
    const first = years[values.findIndex((value) => value !== null)];
    if (mode === "growth") {
      if (years[i] === first) return `The line of ${name} starts in ${first}, at 0%.`;
      const size = Math.abs(values[i]) < 1000 ? percent(Math.abs(values[i]))
        : `${Math.round(Math.abs(values[i])).toLocaleString("en")}%`;
      const start = years.indexOf(first);
      const amount = (k) => moneyOf(amountOf(place, measure, k), k);
      return `"${what[0].toUpperCase()}${what.slice(1)}" of ${name} was ${amount(start)} in ` +
        `${first} and ${amount(i)} in ${years[i]}, both ${inPrices()}. That is ${size} ` +
        `${values[i] < 0 ? "less" : "more"}.` +
        changeNote(place, start, i);
    }
    if (mode === "total") {
      return `From ${first} to ${years[i]}, "${what}" of ${name} was ${money(values[i])} in ` +
        `total, ${inPrices()}. Years without a usable number are not in it.`;
    }
    if (!view.isShare) {
      return `In ${years[i]}, "${what}" of ${name} was ${money(values[i])}, ${inPrices()}.`;
    }
    return view.isPart
      ? `In ${years[i]}, "${what}" was ${percent(values[i])} of all ${view.whole} of ${name}.`
      : `In ${years[i]}, "${what}" of ${name} was as large as ${percent(values[i])} of ` +
        `${itsOwn(place)} revenue.`;
  }

  // From almost nothing to a little is a growth of thousands of percent. The figure stops before
  // that, or all other points would look the same.
  const highestGrowth = 1000;

  function drawComparison(i) {
    const { place, other, measure, mode } = chosen;
    const pair = [place, other];
    find("#compare").innerHTML = comparisonTable(pair, i, measure);
    find("#measure").value = measure;
    press("line", mode);
    for (const button of findAll("[data-line]")) {
      button.disabled = Boolean(viewOf(measure).isLevel) && button.dataset.line !== "each";
    }

    const inPercent = isInPercent(chosen);
    const lines = pair.map((place) => lineOf(place, chosen));
    const unit = unitFor(lines);
    const starts = new Set(lines
      .map((line) => line.findIndex((value) => value !== null)).filter((k) => k >= 0));
    find("#compare-title").textContent = lineTitle(chosen, unit,
      starts.size > 1 ? "the first year of each line" : years[[...starts][0]]);
    find("#compare-explain").textContent = lineExplanation(chosen);
    find("#compare-key").innerHTML = chartKey(pair.map(({ name }) => name), [blues[4], blues[2]]);
    const top = Math.max(...lines.flat().map((value) => value ?? 0));
    const low = Math.min(...lines.flat().map((value) => value ?? 0));
    const range = mode === "growth" && top > highestGrowth
      ? { "yaxis.range": [Math.min(low, 0) - 20, highestGrowth] } : { "yaxis.autorange": true };
    Plotly.update(chart("compare-chart"), {
      y: inPercent ? lines : lines.map((line) => scaled(line, unit)),
      name: pair.map(({ name }) => name),
      hovertemplate: mode === "growth" ? "%{y:+,.0f}%" : inPercent ? "%{y:,.1f}%" : "%{y:,.3~r}",
    }, { "yaxis.ticksuffix": inPercent ? "%" : "", ...range, ...yearLabels() });
    fitChart("compare-chart");
  }


  // --- Every kabupaten and kota ---

  // Education and health stop earlier, so their columns can be about another year
  const numberColumn = (key, title) => ({
    key,
    title,
    of: (place, i) => viewOf(key).of(place, i),
    write: (value, i) => viewOf(key).known[i] ? viewOf(key).write(value) : "",
  });
  const columnsFor = (i) => {
    const purpose = (name) => viewOf("education").known[i] ? name : `${name}, until 2024`;
    const list = [
      { key: "name", title: "Name", isWord: true, of: (place) => place.name },
      { key: "province", title: "Province", isWord: true, of: (place) => provinceOf(place).name },
      numberColumn("income", "Revenue, trillion Rp"),
      numberColumn("own", "Own revenue (PAD)"),
      numberColumn("central", "Central transfers"),
      numberColumn("regions", "From other local gov."),
      numberColumn("staff", "Personnel"),
      numberColumn("goods", "Goods, services"),
      numberColumn("capital", "Capital spending"),
      numberColumn("passed", "Transfers to villages, others"),
      numberColumn("education", purpose("Education")),
      numberColumn("health", purpose("Health")),
      numberColumn("left_before", "SiLPA, against revenue"),
    ];
    // A row from Figure 4 gets its own column
    if (!list.some(({ key }) => key === chosen.view)) {
      list.splice(2, 0, numberColumn(chosen.view, viewOf(chosen.view).name));
    }
    return list;
  };
  const sorting = { key: "own", down: true };
  const table = makeTable({
    sorting, redraw: () => drawTable(), choose: (place) => choosePlace(place),
    isChosen: (place) => place === chosen.place,
  });

  find("#where").append(
    option("ID", "All of Indonesia"),
    optionGroup("Islands", islandNames.map((name) => option(name, name))),
    optionGroup("Provinces", placeOptions(provinces.filter((place) => place !== jakarta))),
  );
  const filters = { search: "", where: "ID", kind: "", size: "", "own-share": "" };

  // A filter such as "10-20" lets values from 10 to 20 through
  function isBetween(value, range) {
    if (range === "") return true;
    const [low, high] = range.split("-").map(Number);
    return value !== null && value >= low && (!high || value < high);
  }
  function passFilters(i) {
    const words = find("#search").value.trim().toLowerCase();
    const where = find("#where").value;
    const kind = find("#kind").value;
    return kabupaten.filter((place) =>
      place.name.toLowerCase().includes(words) &&
      (where === "ID" || place.province === where || provinceOf(place).island === where) &&
      (kind === "" || (kind === "kota") === place.name.startsWith("Kota ")) &&
      isBetween(viewOf("income").of(place, i), find("#size").value) &&
      isBetween(viewOf("own").of(place, i), find("#own-share").value));
  }

  // A new province or view on the page also changes the table. After that, visitors can still
  // choose another filter or column, so this only looks at what is new.
  let tableFollows = { province: country, view: "own" };
  function followPage() {
    const province = homeOf(chosen.place);
    if (province !== tableFollows.province) {
      find("#where").value = province === jakarta ? "ID"
        : province.isIsland ? province.name : province.id;
    }
    if (chosen.view !== tableFollows.view) Object.assign(sorting, { key: chosen.view, down: true });
    tableFollows = { province, view: chosen.view };
  }

  function drawTable() {
    followPage();
    const i = years.indexOf(chosen.year);
    const columns = columnsFor(i);
    if (!columns.some(({ key }) => key === sorting.key)) sorting.key = "own";
    const found = table.sort(passFilters(i), columns, i);
    find("#found").textContent = found.length === 0
      ? "Nothing fits these filters."
      : `Showing ${found.length} of ${kabupaten.length} kabupaten and kota, ` +
        `${chosen.year}${priceNote(i)}`;
    table.fill(found, columns, i, ["own", "central", "staff", "capital", "education", "income"]);
  }


  // --- All choices in one box ---

  const choicesBox = find("#choices");
  const searchBox = find("#choices-search");
  const isPhone = matchMedia("(max-width: 767px)");

  // Such as "until 2020", for a row that the files do not have in every year
  function yearsInShort(known) {
    if (known.length === 1) return `only ${known[0]}`;
    const [first, last] = [known[0], known.at(-1)];
    if (first > firstYear && last < lastYear) return `${first}-${last}`;
    return last < lastYear ? `until ${last}` : first > firstYear ? `from ${first}` : "";
  }

  // A sum, such as all own revenue, is the heading of its group. Other sums come first.
  function fillChoices() {
    const choice = ({ key, name, official, about, within, years: known }, kind = "") => {
      const words = `${name} ${official} ${about} ${mainNumbers[key]?.long ?? ""}`.toLowerCase();
      return `
      <button type="button" data-choice="${key}" class="${within ? "row-part" : kind}"
        data-words="${words}">
        <span>${key === "income" ? "All revenue: size of the budget" : name}</span>
        <small>${yearsInShort(known)}</small></button>`;
    };
    find("#choices-lists").innerHTML = columnsOfRows.map(({ part, title, total, note }) => {
      const members = numbers.filter((number) => number.part === part);
      const groups = [...new Set(members.map(({ group }) => group))];
      const headings = groups.map((group) => numbers.find((number) =>
        number.name === group && number.part === "sum"));
      const sums = numbers.filter((number) => number.part === "sum" && !headings.includes(number) &&
        (number.key === total || number.of === total && total));
      const lists = groups.map((group, k) => {
        const inGroup = members.filter((number) => number.group === group);
        const heading = headings[k] ? choice(headings[k], "row-lead")
          : groups.length > 1 && inGroup[0].name !== group ? `<h4>${group}</h4>` : "";
        return heading + inGroup.map((number) => choice(number,
          groups.length > 1 && number.name === group ? "row-lead" : "")).join("");
      });
      return `<details open><summary><h3>${title}</h3><small>${note}</small></summary>
        ${sums.map((number) => choice(number, number.key === total ? "row-lead" : "")).join("")}
        ${lists.join("")}</details>`;
    }).join("");
  }
  fillChoices();
  const choiceButtons = [...choicesBox.querySelectorAll("[data-choice]")];

  function describeChoice(key) {
    const { name, official, about } = numberOf.get(key);
    find("#choices-about").innerHTML = `<b>${name}</b> (<i>${official}</i>): ${about}`;
  }
  // Leaves only the rows with these words. A list without any of them says so.
  function searchChoices() {
    const words = searchBox.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const button of choiceButtons) {
      button.hidden = !words.every((word) => button.dataset.words.includes(word));
    }
    for (const list of choicesBox.querySelectorAll("details")) {
      const count = list.querySelectorAll("button:not([hidden])").length;
      list.classList.toggle("is-searched", words.length > 0);
      list.classList.toggle("is-empty", count === 0);
      if (words.length > 0) list.open = count > 0 || !isPhone.matches;
    }
  }
  // On a phone only the list with the chosen row is open, so all four names are in sight
  function openChoices() {
    searchBox.value = "";
    searchChoices();
    for (const button of choiceButtons) {
      button.setAttribute("aria-pressed", button.dataset.choice === chosen.view);
    }
    const now = choicesBox.querySelector('[aria-pressed="true"]');
    for (const list of choicesBox.querySelectorAll("details")) {
      list.open = !isPhone.matches || list.contains(now);
    }
    describeChoice(chosen.view);
    choicesBox.showModal();
    now.focus({ preventScroll: true });
    now.scrollIntoView({ block: "nearest" });
  }
  find("#follow-view").addEventListener("click", openChoices);
  find("#choices-close").addEventListener("click", () => choicesBox.close());
  searchBox.addEventListener("input", searchChoices);
  choicesBox.addEventListener("click", ({ target }) => {
    if (target === choicesBox) choicesBox.close(); // beside the box
    const button = target.closest("[data-choice]");
    if (!button) return;
    choicesBox.close();
    chooseView(button.dataset.choice);
  });
  for (const event of ["pointerover", "focusin"]) {
    choicesBox.addEventListener(event, ({ target }) => {
      const key = target.closest("[data-choice]")?.dataset.choice;
      if (key) describeChoice(key);
    });
  }

  // --- All places in one box ---

  const placesBox = find("#places");
  const placesSearch = find("#places-search");
  const placeButton = (place, name = place.name, kind = "") => `
    <button type="button" data-place="${place.id}" class="${kind}"><span>${name}</span></button>`;

  // A province has two buttons: the province itself, and its kabupaten and kota
  find("#places-lists").innerHTML = placeButton(country, "All of Indonesia", "row-lead") +
    islandList.map((island) => `
      <details open><summary><h3>${island.name}</h3></summary>
        ${placeButton(island, `All of ${island.name}`, "row-lead")}
        ${provinces.filter((place) => islandOf(place) === island).sort(byName).map((place) => {
          const count = kabupatenOf(place).length;
          const more = count === 0 ? "" : `<button type="button" data-near="${place.id}"
            aria-label="Show the ${count} kabupaten and kota of ${place.name}"
            >${count} kab/kota</button>`;
          return `<div class="place-row">${placeButton(place)}${more}</div>`;
        }).join("")}
      </details>`).join("");

  function showNear(place) {
    const province = place.isIsland ? country : homeOf(place);
    const members = province === country ? [] : kabupatenOf(province).sort(byName);
    find("#places-near").innerHTML = members.length === 0
      ? '<p class="quiet">Click the number beside a province to see its kabupaten and kota ' +
        "here, or type a name above.</p>"
      : `<h3>In ${province.name}</h3><div>
          ${placeButton(governmentOf(province), "Provincial government only", "row-lead")}
          ${members.map((member) => placeButton(member)).join("")}</div>`;
    placesBox.querySelectorAll("[data-near]").forEach((button) =>
      button.setAttribute("aria-pressed", button.dataset.near === province.id));
    markPlace();
  }
  function markPlace() {
    placesBox.querySelectorAll("[data-place]").forEach((button) =>
      button.setAttribute("aria-pressed", button.dataset.place === chosen.place.id));
  }

  // Every place with the words, and what kind of place it is
  const kindOf = (place) => place === country ? "country" : place.isIsland ? "island"
    : isGovernment(place) ? "provincial government only"
      : isKabupaten(place) ? provinceOf(place).name : "whole province";
  const everyPlace = [country, ...islandList, ...provinces, ...governments, ...kabupaten];
  function searchPlaces() {
    const words = placesSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const isSearching = words.length > 0;
    find("#places-lists").hidden = isSearching;
    find("#places-near").hidden = isSearching;
    find("#places-found").hidden = !isSearching;
    if (!isSearching) return;
    const found = everyPlace.filter((place) => {
      const text = `${onMap(place)} ${kindOf(place)}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    // Places whose own name starts with the words come first
    const isFirst = (place) => onMap(place).toLowerCase().startsWith(words.join(" "));
    found.sort((a, b) => isFirst(b) - isFirst(a));
    find("#places-found").innerHTML = found.length === 0
      ? '<p class="quiet">No place has this name.</p>'
      : found.slice(0, 60).map((place) => `
        <button type="button" data-place="${place.id}"><span>${onMap(place)}</span>
          <small>${kindOf(place)}</small></button>`).join("");
    markPlace();
  }
  find("#follow-place").addEventListener("click", () => {
    placesSearch.value = "";
    searchPlaces();
    showNear(chosen.place);
    for (const list of placesBox.querySelectorAll("details")) {
      list.open = !isPhone.matches || Boolean(list.querySelector('[aria-pressed="true"]'));
    }
    placesBox.showModal();
    placesSearch.focus({ preventScroll: true });
  });
  find("#places-close").addEventListener("click", () => placesBox.close());
  placesSearch.addEventListener("input", searchPlaces);
  placesBox.addEventListener("click", ({ target }) => {
    if (target === placesBox) placesBox.close(); // beside the box
    const near = target.closest("[data-near]");
    if (near) {
      showNear(byId.get(near.dataset.near));
      find("#places-near").scrollIntoView({ block: "nearest" }); // on a phone it is lower down
    }
    const button = target.closest("[data-place]");
    if (!button) return;
    placesBox.close();
    goTo(byId.get(button.dataset.place));
  });


  // --- Controls ---

  function drawControls(view) {
    press("level", chosen.level);
    press("prices", chosen.prices);
    press("year", chosen.year);
    const knownYears = years.filter((_, k) => view.known[k]);
    find("#year").min = knownYears[0];
    find("#year").max = knownYears.at(-1);
    find("#year").value = chosen.year;
    find("#year-now").textContent = chosen.year;
    find("#compare-place").value = chosen.place.id;
    find("#other").value = chosen.other.id;

    find("#follow-name").textContent = viewOf(chosen.view).name;
    putFirst(homeOf(chosen.place).id);
    find("#follow-place-name").textContent =
      isSameName(chosen.place) ? `${chosen.place.name} (island group)`
        : isGovernment(chosen.place) ? `${homeOf(chosen.place).name} (provincial ` +
          "government)" : chosen.place.name;
    find("#follow-year").replaceChildren(
      ...knownYears.reverse().map((year) => option(year, year)));
    find("#follow-year").value = chosen.year;
  }

  const putFirst = fillPlaceMenus(
    ["#compare-place", "#other"], provinces, kabupatenOf,
    {
      label: "Provincial governments only",
      places: governments.map((place) =>
        ({ id: place.id, name: `${homeOf(place).name} (provincial government)` })),
    },
    islandList,
  );
  // Figure 11 can compare all of them too
  find("#measure").append(...[...choicesBox.querySelectorAll("details")].map((list) =>
    optionGroup(list.querySelector("h3").textContent,
      [...list.querySelectorAll("[data-choice]")].map(({ dataset: { choice } }) =>
        option(choice, viewOf(choice).name)))));
  hideBarAfter(find("#place-squares")); // the last figure that follows the menus

  find("#follow-year").addEventListener("change", ({ target }) => chooseYear(target.value));
  find("#compare-place").addEventListener("change", ({ target }) => goTo(byId.get(target.value)));
  function goTo(place) {
    chosen.place = place;
    chosen.level = levelFor(place);
    draw();
  }
  // The map has to show areas of the same kind as the chosen place
  function levelFor(place) {
    if (isKabupaten(place)) return "kabupaten";
    if (isGovernment(place)) return "government";
    if (place.isIsland) return chosen.level === "kabupaten" ? "kabupaten" : "island";
    if (chosen.level === "island") return place === country ? "island" : "province";
    return chosen.level === "government" && place !== country ? "province" : chosen.level;
  }

  // Choosing the same place again goes one step back
  function choosePlace(place) {
    goTo(place === chosen.place ? oneStepBack(place) : place);
  }
  function chooseView(view) {
    chosen.view = view;
    draw();
  }
  function chooseYear(year) {
    chosen.year = Number(year);
    draw();
  }

  onClick("question", (question) => {
    Object.assign(chosen, question === "start" ? startState : questions[question]().show);
    draw({ hold: false });
    if (question !== "start") showAnswer(question);
  });
  setUpMoreQuestions();
  onClick("level", (level) => {
    chosen.level = level;
    if (level === "island") chosen.place = islandOf(chosen.place);
    else if (level !== "kabupaten" && chosen.place.isIsland) chosen.place = country;
    else if (level === "government") chosen.place = governmentOf(homeOf(chosen.place));
    else if (level === "province" || isGovernment(chosen.place)) {
      chosen.place = homeOf(chosen.place);
    }
    draw({ keepAnswer: true });
  });
  onClick("year", chooseYear);
  find("#to-map").addEventListener("click", () =>
    find("#map").closest(".row").scrollIntoView({ block: "start" }));

  // These do not change what the sentence beside the title is about, so an answer can stay there
  const change = (key, value) => {
    chosen[key] = value;
    draw({ keepAnswer: true });
  };
  find("#other").addEventListener("change", ({ target }) =>
    change("other", byId.get(target.value)));
  find("#measure").addEventListener("change", ({ target }) => change("measure", target.value));
  onClick("line", (mode) => change("mode", mode));
  onClick("prices", (prices) => change("prices", prices));
  onClick("unit", (unit) => change("unit", unit));
  onClick("group", (group) => change("group", group));
  onClick("marks", () => change("marks", !chosen.marks));

  onShapeClick(find("#map"), ".choroplethlocation", ({ loc }) => {
    const area = byId.get(loc);
    const place = jakartaIds.includes(loc) ? jakarta
      : chosen.level === "government" ? governmentOf(area)
        : chosen.level === "island" ? islandOf(area) : area;
    // On a phone, 514 shapes are too small to tap. The first tap opens the province.
    const isTooFine =
      isKabupaten(place) && provinceOf(chosen.place) === country && map.clientWidth < 700;
    choosePlace(isTooFine ? provinceOf(place) : place);
  });
  find("#back").addEventListener("click", () => {
    chosen.place = oneStepBack(chosen.place);
    draw();
  });
  for (const id of ["yearly-chart", "built-chart", "left-chart"]) {
    chart(id).on("plotly_click", ({ points }) => chooseYear(points[0].x));
  }
  onSlide(find("#year"), (year) => {
    chosen.year = year;
    find("#year-now").textContent = year;
  }, draw);
  setUpFilters(filters, drawTable);


  // --- Code to copy ---

  // What the lines that start with "my_" get
  function codeSettings() {
    const { place, other, measure, mode, year, view, level } = chosen;
    return {
      my_place: [`"${place.id}"`, place.name],
      my_other: [`"${other.id}"`, other.name],
      my_measure: [`"${measure}"`, viewOf(measure).name],
      my_mode: [`"${mode}"`],
      my_year: [year],
      my_view: [`"${view}"`, viewOf(view).name],
      my_level: [`"${level}"`],
      my_prices: [`"${chosen.prices}"`],
      my_group: [`"${chosen.group}"`],
      my_unit: [`"${chosen.unit}"`],
    };
  }
  // The same in words, for the sentence above the code
  const levelNames = {
    island: "islands", province: "whole provinces", kabupaten: "kabupaten and kota",
    government: "provincial governments only",
  };
  const modeNames = { each: "each year", total: "added up", growth: "growth" };
  const codeWords = ({ place, other, measure, mode, year, view, level, prices } = chosen) => ({
    clean: "You can skip this. It needs the raw files from the ministry, and the clean files are " +
      "ready.",
    place: place.name, other: `compared with ${other.name}`, year,
    measure: `"${viewOf(measure).name}"`, mode: modeNames[mode], view: `"${viewOf(view).name}"`,
    level: levelNames[level],
    prices: prices === "nominal" ? "nominal amounts" : "amounts adjusted for prices",
  });

  // A closed section has no width to measure, so make room for its texts when it opens
  const code = setUpCode({
    settingsNow: codeSettings,
    noteFor: (part) => codeNote(part, codeWords()),
    onOpen: () => reserveCodeRoom(),
  });
  setUpCiting();
  setUpSharing();


  // --- Page address ---

  // The address keeps what is chosen, so a link opens the same page for someone else
  const startState = { ...chosen };
  const startAddress = addressOf(chosen);
  function addressOf(choice) {
    const { place, other, measure, mode, year, view, level, prices, group, unit, marks } = choice;
    const address = { place: place.id, with: other.id, year, show: view, map: level };
    if (measure !== view || mode !== "each") address.line = `${measure}-${mode}`;
    if (prices === "real") address.prices = prices;
    if (group === "island") address.group = group;
    if (unit === "rupiah") address.unit = unit;
    if (marks) address.top = 10;
    return new URLSearchParams(address).toString();
  }
  function openFromAddress() {
    const address = new URLSearchParams(location.hash.slice(1));
    const year = Number(address.get("year"));
    // What the address does not say is as on the first visit, so the Back button works
    chosen.place = byId.get(address.get("place")) ?? startState.place;
    chosen.other = byId.get(address.get("with")) ?? startState.other;
    chosen.year = years.includes(year) ? year : startState.year;
    chosen.view = numberOf.has(address.get("show")) ? address.get("show") : startState.view;
    chosen.prices = address.get("prices") === "real" ? "real" : "nominal";
    chosen.unit = address.get("unit") === "rupiah" ? "rupiah" : "percent";
    chosen.marks = address.get("top") === "10";
    chosen.group = address.get("group") === "island" ? "island" : "none";
    const levels = ["island", "province", "government"];
    chosen.level = levels.includes(address.get("map")) ? address.get("map") : "kabupaten";
    chosen.level = levelFor(chosen.place);
    const [measure, mode] = address.get("line")?.split("-") ?? [];
    const isLine = numberOf.has(measure) && ["each", "total", "growth"].includes(mode);
    Object.assign(chosen, isLine ? { measure, mode } : { measure: chosen.view, mode: "each" });
    followedView = chosen.view;
  }
  // Also when a link is pasted while the page is open
  window.addEventListener("hashchange", () => {
    openFromAddress();
    draw();
  });


  // --- Room for text ---

  // The longest texts each box can show
  const nameLength = (place) => place.name.length + provinceOf(place).name.length;
  const longNames = [...kabupaten].sort((a, b) => nameLength(b) - nameLength(a)).slice(0, 3);
  const longPair = [...kabupaten].sort((a, b) => b.name.length - a.name.length).slice(0, 2);
  const menuViews = Object.keys(mainNumbers).map(viewOf);
  const billions = { name: "billion rupiah" };

  function reserveRoom() {
    reserve("#explain", menuViews.map((view) => explanationOf(view, country, lastPurpose)));
    reserve("#level-note", Object.values(levelNotes));
    reserveTitle("map-title", menuViews.map((view) => titleBy(view, end)));
    reserve("#built-explain", longNames.flatMap((place) =>
      [5, end].map((i) => builtExplanation(place, i))));
    reserve("#left-explain", longNames.map((place) => leftExplanation(place, end)));
    reserveTitle("ranking-title", menuViews.map(({ short }) => `${short}, ${lastYear}`));
    reserveTitle("tiny-title", [`The number under each map is for ${longPair[0].name}.`]);
    reserveTitle("yearly-title", menuViews.map((view) => yearlyTitle(view, billions)));
    const lines = menuViews.flatMap(({ key, isLevel }) =>
      (isLevel ? ["each"] : ["each", "total", "growth"]).map((mode) => ({ measure: key, mode })));
    reserveTitle("compare-title", lines.map((line) => lineTitle(line, billions)),
      lines.map(() => chartKey(longPair.map(({ name }) => name), blues)));
    reserve("#compare-explain", lines.flatMap((line) => longPair.map((place) =>
      lineExplanation({ ...line, place, year: lastYear }))));
    const bangka = governmentOf(byId.get("ID-19")); // the longest name
    const pairs = [longPair, longNames.slice(0, 2), [country, jakarta], [bangka, country]];
    reserve("#compare", pairs.map((pair) => comparisonTable(pair, end, "own")));
    reserveCodeRoom();
  }
  function reserveCodeRoom() {
    const parts = code.parts();
    if (parts.length === 0) return;
    const longest = {
      ...chosen, place: longNames[0], other: longNames[1], view: "passed", measure: "passed",
    };
    reserve("#code-note", parts.map((part) => codeNote(part, codeWords(longest))));
    reserveTitle("code-title", parts.map(({ dataset }) => dataset.title));
  }

  const chartIds = ["yearly-chart", "built-chart", "left-chart", "compare-chart"];
  turnYearLabels(chartIds);
  keepFitting(chartIds);
  onNewWidth(() => {
    reserveRoom();
    draw({ keepAnswer: true, hold: false });
  });

  openFromAddress();
  reserveRoom();
  draw({ hold: false });
  // Once more when a font was late, because it changes how long the texts are
  if (document.fonts.status === "loading") document.fonts.ready.then(reserveRoom);

  fetch("/data/public/local-budgets/rows.json")
    .then((response) => response.ok ? response.json() : Promise.reject(response.status))
    .then((file) => {
      rows = file;
      draw({ keepAnswer: true });
    })
    .catch(() => find("#rows").textContent =
      "This part did not load. Please open the page again.");
});
