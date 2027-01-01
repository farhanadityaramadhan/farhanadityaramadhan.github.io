// Connects the maps, charts, tables, and controls of the budget page. fiscal-space.qmd writes
// the data first:
//   years, prices      the years, and the price index of each
//   places, islands    Indonesia, the provinces, and the island groups, each with all its budgets
//   governments        the provincial governments alone
//   kabupaten          and kota
//   numbers            every row of the budget, and its name, meaning, and colours
//   gaps, problems, movedFrom, borders    what is not included, and why
//   notes, breaks      what to know about one budget, and the years in which a rule changed
// Everything else comes later, from the files at the end of this script.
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
  const isAlone = (place) => isKabupaten(place) || isGovernment(place) || place.id === jakarta.id;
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

  const nameList = (names) => names.length < 3 ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;

  // --- Amounts ---

  // Amounts are in billion rupiah. The page starts with the groups, such as `own`. The file with
  // every single row is larger, and comes when the page is already there.
  let rows = null;
  let oldAssets = null; // capital spending by kind of asset of 2011 to 2013, for Figure 8
  // The kinds of taxes and fees, and all other detail that more.R makes, are in a file of their own.
  // It starts in 2016. Such a number belongs to a side, and is known when the last row of its side is.
  let more = null;
  const lastRow = {
    tax: "taxes_all", fee: "fees_all", split: "health_all", task: "social_care_all",
    balance: "balance_income", half: "half_capital_year",
  };
  // The kinds of spending of seven functions are in one more file, for Figure 20. Most visitors do not
  // need it, so it only comes when they get near that figure or choose such a number.
  let functions = null;
  const isTask = (key) => numberOf.get(key).part === "task";
  const isLoaded = (key) => isTask(key) ? Boolean(functions) : Boolean(more);
  const numberOf = new Map(numbers.map((number) => [number.key, number]));
  const incomeParts = ["own", "central", "regions", "others"];
  const spendingParts = ["staff", "goods", "capital", "passed", "help", "rest"];
  const purposes = numbers.filter(({ part }) => part === "purpose").map(({ key }) => key);
  const isPurpose = (key) => purposes.includes(key);
  const isDetail = (key) => numberOf.get(key).part in lastRow;
  function detailOf(place, key, i) {
    const inFile = place.inFile?.[years[i]];
    const side = numberOf.get(key)?.part ?? sideOfBase.get(key);
    if (inFile && lastRow[side] in inFile) return inFile[key] ?? 0;
    return more.kinds[(place.standsFor ?? place).id]?.[key]?.[i - years.indexOf(2016)];
  }
  // All taxes, for example, belong to the side "tax", but are not a number of their own
  const sideOfBase = new Map(
    numbers.filter(({ part }) => part in lastRow).map(({ of, part }) => [of, part]));

  // Revenue (`income`) or spending can be missing alone. Financing goes with revenue.
  const sideOf = (key) => {
    if (isPurpose(key)) return "purpose";
    const { of, part } = numberOf.get(key);
    if (part in lastRow) return part;
    return key === "spending" || of === "spending" ? "spending" : "income";
  };
  const addUp = (place, keys, i) =>
    place[keys[0]][i] === null ? null : sum(keys.map((key) => place[key][i]));
  const totalOf = (place, side, i) =>
    addUp(place, side === "spending" ? spendingParts : incomeParts, i);

  // The files of 2008 and 2009 mix up these rows, so the page shows them from 2010
  const isMixedUp = (key, i) =>
    years[i] < 2010 && ["passed", "help", "social", "aid_passed_on"].includes(key);

  // Some numbers in the ministry's files do not fit other years or other reports. They are not in the
  // sums, the map, and the rankings, so a place has no number there. The figures about the chosen place
  // do show them, exactly as in the file. They draw this copy of the place, which has those numbers too.
  const partsOf = {
    own: ["taxes", "fees", "companies", "other_own"],
    central: ["centre", "shared_revenue", "general_grant", "special_grant", "autonomy"],
    regions: ["from_regions", "region_share", "region_aid"],
    others: ["grants_received", "emergency_aid", "other_income"],
    staff: ["staff"], goods: ["goods"], capital: ["capital"], left_before: ["left_before"],
    passed: ["share_passed_on", "aid_passed_on"], help: ["grants", "social", "subsidies"],
    rest: ["interest", "unexpected", "other_spending"],
  };
  const copies = new Map();
  function asInFile(place) {
    const files = [rows, more, functions].map((file) => file?.inFile[place.id]).filter(Boolean);
    if (files.length === 0) return place;
    if (!copies.has(place)) {
      const inFile = {};
      for (const file of files) {
        for (const [year, amounts] of Object.entries(file)) {
          inFile[year] = { ...inFile[year], ...amounts };
        }
      }
      const copy = Object.assign(Object.create(place), { inFile });
      const fill = (key, isThere, value) => copy[key] = place[key].map((amount, i) => {
        const year = inFile[years[i]];
        return year && isThere(year) ? value(year) : amount;
      });
      for (const [key, parts] of Object.entries(partsOf)) {
        // The kinds of central money can be left out while all of it together is counted
        const known = incomeParts.includes(key) ? "taxes"
          : spendingParts.includes(key) ? "staff" : key;
        fill(key, (year) => known in year, (year) => sum(parts.map((part) => year[part] ?? 0)));
      }
      for (const key of ["education", "health"]) {
        fill(key, (year) => "education" in year,
          (year) => outOf(year[key], sum(purposes.map((purpose) => year[purpose] ?? 0))));
      }
      copies.set(place, copy);
    }
    return copies.get(place);
  }

  // null means that the number is not known, which is something else than 0
  function amountOf(place, key, i) {
    if (key === "income" || key === "spending") return totalOf(place, key, i);
    if (key === "result") {
      const [came, went] = ["income", "spending"].map((side) => totalOf(place, side, i));
      return came === null || went === null ? null : came - went;
    }
    // All spending needs the amounts of `passed` and `help`, but the page does not show them all
    if (!numberOf.get(key).years.includes(years[i])) return null;
    const inFile = place.inFile?.[years[i]];
    if (inFile && key in inFile && !isDetail(key)) return inFile[key];
    if (inFile && isPurpose(key) && "education" in inFile) return 0;
    if (isDetail(key)) {
      const isKnown = isLoaded(key) && typeof detailOf(place, lastRow[sideOf(key)], i) === "number";
      // A row that is always 0 is not in the file
      return isKnown ? detailOf(place, key, i) ?? (hasRow(place, key) ? null : 0) : null;
    }
    if (place[key] && !isPurpose(key)) return place[key][i];
    if (!rows) return null;
    const row = rows[(place.standsFor ?? place).id]?.[key];
    if (row) return row[i];
    // A row that is always 0 is not in the file
    const isKnown = isPurpose(key) ? place.education[i] : totalOf(place, sideOf(key), i);
    return isKnown === null ? null : 0;
  }

  const hasRow = (place, key) => Boolean(more.kinds[(place.standsFor ?? place).id]?.[key]);

  // How much a number is of every Rp 100 of all revenue, or all spending
  function shareOf(place, key, i) {
    if (isPurpose(key)) {
      if (place[key]) return place[key][i]; // education and health come as a share
      const amount = amountOf(place, key, i);
      if (amount === null) return null;
      // `unsure` is housing and environment together, where it is not clear which is which
      const isFiled = "education" in (place.inFile?.[years[i]] ?? {});
      const unsure = isFiled ? 0 : rows[(place.standsFor ?? place).id]?.unsure?.[i] ?? 0;
      return outOf(
        amount, unsure + sum(purposes.map((purpose) => amountOf(place, purpose, i) ?? 0)));
    }
    const amount = amountOf(place, key, i);
    // Detail is compared with a row of its own file, such as all taxes that are divided by kind
    const total = isDetail(key)
      ? amount === null ? null : detailOf(place, numberOf.get(key).of, i)
      : totalOf(place, sideOf(key), i);
    return amount === null || !(total > 0) ? null : 100 * amount / total;
  }

  // The amount in prices of another year. Prices went up, so Rp 100 of 2008 bought more.
  const inPricesOf = (amount, i, other) =>
    amount === null ? null : amount * prices[other] / prices[i];
  // What the page shows: amounts in prices of the last year, or as they stand in the files
  const isNominal = () => chosen.prices === "nominal";
  const asShown = (amount, i) => isNominal() ? amount : inPricesOf(amount, i, end);
  const inPrices = () => isNominal() ? "nominal" : `in prices of ${lastYear}`;
  // Behind the title of a figure, in the words of the two buttons at the top
  const unitWords = ({ name }) => `In ${name}, ${isNominal() ? "nominal" : `${lastYear} prices`}`;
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
  // In a sentence: "less than 0.1%", and not "<0.1%"
  const percentInText = (value) => percent(value).replace("<", "less than ");

  // --- Views ---

  // The most used numbers, some with a longer name (`long`) that says what is in them. `isLevel`: the
  // number cannot be added up over the years. What a number means stands in captions.csv.
  const mainNumbers = {
    income: { title: "All revenue: the size of the budget", short: "All revenue" },
    left_before: { isLevel: true },
    own: { long: "Own-source revenue (PAD: local taxes, fees, others)" },
    central: { long: "Central transfers (DBH, DAU, DAK, others)" },
    staff: {},
    goods: {},
    capital: { long: "Capital spending (roads, buildings, others)" },
    passed: { long: "Transfers to villages and other governments" },
    education: {},
    health: {},
    shared_revenue: { long: "Revenue Sharing Fund (DBH) from the central government" },
    general_grant: { long: "General Allocation Fund (DAU) from the central government" },
    special_grant: { long: "Special Allocation Fund (DAK) from the central government" },
    region_share: { long: "Revenue shares received from other local governments" },
    region_aid: { long: "Financial assistance received from other local governments" },
  };
  const wholeOf = {
    income: "revenue", spending: "spending", purposes: "spending",
    taxes_all: "local taxes", fees_all: "local fees", education_all: "education spending",
    health_all: "health spending", balance_income: "revenue",
    half_staff_year: "personnel spending of the year",
    half_goods_year: "spending on goods and services of the year",
    half_capital_year: "capital spending of the year",
  };
  // The seven other functions, such as "spending on housing and public facilities"
  const taskInWords = (group) => {
    const text = group.replace(", and culture to 2020", "").replace(", ", " and ");
    return text[0].toLowerCase() + text.slice(1);
  };
  for (const { of, group, part } of numbers) {
    if (part === "task") wholeOf[of] = `spending on ${taskInWords(group)}`;
  }

  // A view is everything a figure needs to show one number: its titles, colours, and values
  const madeViews = new Map();
  function viewOf(key) {
    if (!madeViews.has(key)) madeViews.set(key, makeView(key));
    return madeViews.get(key);
  }
  // Such as ", officially Pendapatan Asli Daerah". My own sums have no official name.
  function officially(name, official) {
    const [short] = name.match(/ \([A-Za-z-]+\)$/) ?? []; // an abbreviation that is in both names
    return official.startsWith("(") ? "" : `, officially <i>${official.replace(short, "")}</i>`;
  }
  function makeView(key) {
    const { name, official, about, note, of, part, limits, years: known } = numberOf.get(key);
    const isShare = Boolean(of);
    // Financing, cash, and debts are compared with something, but they are not a part of it
    const isPart = !["financing", "balance"].includes(part);
    const whole = wholeOf[of];
    // Shares have the same limits for every kind of place. Amounts do not.
    const forAmounts = {
      kabupaten: limits, province: [5, 10, 20, 50], government: [2, 4, 8, 20],
      island: [25, 50, 100, 250],
    };
    const limitsAt = (level) => isShare ? limits : forAmounts[level];
    // The lightest blue is a deficit, or more cash than unpaid bills
    const belowZero = { result: "<\u22125", bills_minus_cash: "<0" }[key];
    const hasDeficit = Boolean(belowZero);
    const labels = (level) => [0, ...limitsAt(level)].map((limit, k) => [
      k === 0 ? -Infinity : limit,
      k === 0 && hasDeficit ? belowZero
        : k < 4 ? String(limit).replace("-", "\u2212")
          : `${limit}${isShare ? "%" : " trillion"} or more`,
    ]);
    return {
      key, name, isShare, isPart, whole,
      short: name,
      title: !isShare ? name
        : isPart ? `${mainNumbers[key]?.long ?? name}, as a share of all ${whole}`
          : `${name}, compared with all revenue`,
      explain: `<b>${name}</b>${officially(name, official)}. ${about}`,
      background: [note, yearsInWords(known)].filter(Boolean).join(" "),
      mapNote: !isShare ? "The map shows the amount of each place."
        : !isPart ? "The map compares it with the revenue of each place."
          : part === "half"
            ? `The map shows what share of the ${whole} each place had paid by the end of June.`
            : ["spending", "purpose", "split", "task"].includes(part) || of === "spending"
              ? `The map shows what share of its ${whole} each place used for this.`
              : `The map shows what share of its ${whole} each place got from this.`,
      isLevel: isPurpose(key) || ["balance", "half"].includes(part), hasDeficit,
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
  // Such as "2008 to 2025", for a title
  function yearRange({ known }) {
    const [first, last] = [years[known.indexOf(true)], years[known.lastIndexOf(true)]];
    return first === last ? String(first) : `${first} to ${last}`;
  }
  // Such as "The numbers are from 2021 to 2025."
  function yearsInWords(known) {
    if (known.length === years.length) return "";
    const runs = [];
    for (const year of known) {
      if (runs.at(-1)?.[1] === year - 1) runs.at(-1)[1] = year;
      else runs.push([year, year]);
    }
    const parts = runs.map(([from, to]) => from === to ? `from ${from}` : `from ${from} to ${to}`);
    return `The numbers are ${known.length === 1 ? "only " : ""}${nameList(parts)}.`;
  }

  // What the number is, with the number of the chosen place as the example
  function explanationOf(view, place, i) {
    const value = view.of(place, i);
    // For many governments together, money that they pay each other is not in it
    const inside = !isAlone(place) && view.key === "passed"
      ? "Money that these governments gave each other is left out here." : "";
    const isAmount = view.isShare && inRupiah();
    const hasExample = view.isShare && !isAmount && value !== null && value >= 0.05;
    const example = !hasExample ? ""
      : view.isPart
        ? `For ${governmentsIn(place)} it was ${percent(value)} in ${years[i]}` +
          `${value < 1 ? "" : `, or Rp ${percent(value).replace("%", "")} of every Rp 100`}.`
        : `For ${governmentsIn(place)} it equalled ${percent(value)} of ${itsOwn(place)} revenue ` +
          `in ${years[i]}.`;
    const mapNote = isAmount ? "The map shows the amount of each place." : view.mapNote;
    // Three parts: what it is, what the map shows, and the background
    return [
      `${view.explain} ${inside}`,
      [levelMoved, mapNote, example, belowZeroNote(i)].filter(Boolean).join(" "),
      view.background,
    ].filter(Boolean).map((text) => `<span class="on-map">${text.trim()}</span>`).join("");
  }
  // The lightest blue looks like a small amount, but it can also be a shortfall
  function belowZeroNote(i) {
    const hasMinus = membersAt(chosen.level).some((place) => amountOf(place, chosen.view, i) < 0);
    if (!hasMinus || viewOf(chosen.view).hasDeficit && !inRupiah()) return "";
    return "The lightest blue also includes places with an amount below 0.";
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
    const id = [view.key, level, chosen.prices, Boolean(rows), Boolean(more)].join();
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

  // Which of the five blues a value gets, from 1 to 5. Grey, or 0, is only for unknown numbers, and
  // 6 is for places with exactly 0: they get or pay nothing, which is something else than a little.
  const blueOf = (view, value, level) =>
    value === null ? 0 : value === 0 && !view.hasDeficit ? 6
      : view.limits[level].filter(([limit]) => value >= limit).length;
  const titleBy = (view, i) =>
    `${view.title}, ${years[i]}${view.unit}${view.isShare ? "" : priceNote(i)}`;

  // The year itself when the number is known then, or else the nearest year that has it
  function nearestKnown({ known }, i) {
    const distance = (k) => known[k] ? Math.abs(k - i) : Infinity;
    return years.reduce((best, _, k) => distance(k) < distance(best) ? k : best, i);
  }

  function tooltipOf(view, place, i) {
    const value = view.of(place, i);
    if (value === null) return "No number for this year";
    if (view.isAmount) return tooltipOf(viewOf(view.key), place, i);
    if (!view.isShare) return money(value * 1000) + priceNote(i);
    const amount = isPurpose(view.key) ? ""
      : `<br>${moneyOf(amountOf(place, view.key, i), i)}${priceNote(i)}`;
    const top = sideOf(view.key) === "tax" ? `<br>Largest local tax: ${largestTax(place, i)}` : "";
    return `${view.isPart ? "" : "Equals "}${percent(value)} of its ${view.whole}${amount}${top}`;
  }

  // The kinds of a side, the largest first
  const kindsOf = (side) => numbers.filter(({ part }) => part === side).map(({ key }) => key);
  const inOrder = (place, side, i) => kindsOf(side)
    .map((key) => ({ key, share: shareOf(place, key, i), amount: amountOf(place, key, i) }))
    .filter(({ amount }) => amount !== null).sort((a, b) => b.amount - a.amount);
  const largestTax = (place, i) => {
    const [first] = inOrder(place, "tax", i);
    return first ? lowerFirst(numberOf.get(first.key).name) : "not known";
  };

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

  // A provincial tax is 0 in every kabupaten, and the other way around. So the page moves to the
  // governments that get the tax, and says so. Since 2025 both get a part of three of them.
  const sharedSince2025 = ["tax_vehicle", "tax_owner", "tax_minerals"];
  function isNotTheirs(key, level, year) {
    const { part, group } = numberOf.get(key);
    if (part !== "tax" || year >= 2025 && sharedSince2025.includes(key)) return false;
    return group === "Provinces" && level === "kabupaten" ||
      group === "Kabupaten and kota" && level === "government";
  }
  let yearMoved = ""; // the files do not have this number in the year that was chosen
  let levelMoved = ""; // why the map does not show what was chosen before
  let placeBefore = null; // the kabupaten to go back to
  function showWhoGetsIt() {
    const { view, level, year, place } = chosen;
    levelMoved = "";
    if (!isNotTheirs(view, level, year)) return;
    const isProvincial = level === "kabupaten";
    const isMany = place === country || place.isIsland;
    if (isProvincial) {
      placeBefore = isKabupaten(place) ? place : null;
      Object.assign(chosen, {
        level: "government", place: isMany ? country : governmentOf(homeOf(place)),
      });
    } else {
      const home = isMany ? country : homeOf(place);
      const isBack = placeBefore && provinceOf(placeBefore) === home;
      Object.assign(chosen, { level: "kabupaten", place: isBack ? placeBefore : home });
    }
    levelMoved = isProvincial
      ? "Only provincial governments get this tax, so the page shows those." +
        (isKabupaten(place) ? ` ${place.name} itself gets nothing from it.` : "")
      : "Only kabupaten and kota get this tax, so the page shows those.";
  }

  function draw({ keepAnswer = false, hold = true } = {}) {
    const shown = [chosen.view, chosen.measure];
    if (shown.some(isTask)) loadFunctions();
    else if (shown.some(isDetail)) loadMore();
    const keepInPlace = holdPage();
    if (chosen.other === chosen.place) {
      const next = isGovernment(chosen.place) ? homeOf(chosen.place) : oneStepBack(chosen.place);
      chosen.other = chosen.place === country ? jakarta : next;
    }
    const view = viewOf(chosen.view);
    const wanted = chosen.year;
    chosen.year = years[nearestKnown(view, years.indexOf(wanted))];
    if (chosen.year !== wanted) {
      yearMoved = ` The files do not have this number for ${wanted}, so the page now shows ` +
        `${chosen.year}.`;
    } else if (!keepAnswer) yearMoved = ""; // something else was chosen
    showWhoGetsIt();
    followView();
    const i = years.indexOf(chosen.year);

    if (keepAnswer) drawReading();
    else showAnswer(); // the page now shows something else than the answer
    find("#explain").innerHTML = explanationOf(view, asInFile(chosen.place), i);
    find("#not-included").innerHTML = mapNoteOf(view, chosen.place, i);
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
    drawSoon("#taxes", () => drawPlaceSquares(asInFile(chosen.place), i));
    drawSoon("#kinds", () => drawKinds(i));
    drawSoon("#split", () => drawSplit(i));
    drawSoon("#half-bars", () => drawHalf(i));
    drawSoon("#cash-chart", () => drawBalance(i));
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
    "#map", ".level-row", "#ranking", "#hundred", "#rows", ".tiny-maps", "#yearly-chart", "#change",
    "#built-chart", "#left-chart", "#compare", "#compare-chart", ".table-box", "#kinds", "#split",
    "#half-bars", "#cash-chart", "#debts-chart",
  ]);
  const drawSoon = makeDrawSoon(holdPage);

  // --- The sentence beside the title ---

  const inFull = (place) => {
    if (place === country) return `<b>all local governments in Indonesia together</b>`;
    if (place.id === jakarta.id) return `<b>${place.name}</b>`;
    if (isKabupaten(place)) return `<b>${place.name}</b> (${provinceOf(place).name})`;
    if (isGovernment(place)) return `<b>${inText(place)}</b>`;
    if (place.isIsland) return `<b>all local governments in ${inText(place)} together</b>`;
    return `<b>all local governments in ${place.name} together</b>`;
  };
  const lowerFirst = (text) =>
    /^[A-Z]{2}/.test(text) ? text : text[0].toLowerCase() + text.slice(1); // not DBH
  const upperFirst = (text) => text.replace(/^(<b>)?(.)/, (_, tag = "", letter) =>
    tag + letter.toUpperCase());

  // Several governments together have "their" revenue
  const itsOwn = (place) => isAlone(place) ? "its" : "their";
  const ownSheets = (place) => `${itsOwn(place)} own balance ${isAlone(place) ? "sheet" : "sheets"}`;

  // --- Can two years be compared? ---

  // Why not, in one sentence. Empty when they can.
  function whyNotCompared(place, from, i, side = "income") {
    const home = place.of ?? place.id;
    const border = borders.find(({ id }) => id === home);
    if (border && years[from] <= border.until && years[i] > border.until) {
      if (border.isNew) {
        return `${homeOf(place).name} has a provincial government in the data only since ` +
          `${border.until + 1}, so these two years are not compared.`;
      }
      return `The borders of ${homeOf(place).name} changed between ${years[from]} and ` +
        `${years[i]}, so these two years are not compared.`;
    }
    const isWhole = !isAlone(place) && place !== country && !place.isIsland;
    const has = (k) => totalOf(governmentOf(place), side, k) !== null;
    return isWhole && has(from) !== has(i)
      ? `The provincial government of ${place.name} has no number in one of the two ` +
        "years, so they are not compared." : "";
  }
  // What a reader has to know about a comparison that is still possible
  function changeNote(place, from, i, side = "income") {
    if (isKabupaten(place)) {
      const start = (one) => years.findIndex((_, k) => totalOf(one, "income", k) !== null ||
        gaps.some((gap) => gap.name === one.name && gap.year === years[k]));
      const isNew = kabupatenOf(provinceOf(place))
        .some((one) => start(one) > from && start(one) <= i);
      return isNew ? ` New kabupaten or kota in ${provinceOf(place).name} first have numbers ` +
        `after ${years[from]}. If one of them was a part of ${place.name} before, this ` +
        "compares two different areas." : "";
    }
    const missing = (k) => missingIn(place, side, k).map(({ name }) => name).sort().join();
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
  function withoutNote(place, side, i, write = missingNote) {
    // Without a number there is nothing to say about it
    const total = ["spending", "purpose"].includes(side) ? "spending" : "income";
    if (totalOf(place, total, i) === null) return "";
    return write(place, side, i) + borderNote(place, i);
  }
  function borderNote(place, i) {
    const border = borders.find(({ id, until }) =>
      id === (place.of ?? place.id) && years[i] <= until);
    if (!border || isGovernment(place) && border.isNew) return "";
    // The last sentence is about the kabupaten, which are not in a provincial government
    return ` ${isGovernment(place) ? border.note.split(". ")[0] + "." : border.note}`;
  }
  // New rules that change a number of one year, without a change in the money itself
  function ruleNote(place, key, i) {
    const year = years[i];
    if (key === "fee_health" && year >= 2024) {
      return " Since 2024 this also includes the income of public hospitals that keep their own books " +
        "(BLUD), so do not compare it with the years before.";
    }
    if (sideOf(key) === "balance" && year >= 2024) {
      const report = place === country && year === 2024 && key !== "centre_owes"
        ? " The combined report of all governments (LKPK 2024) has less: Rp 39.6 trillion of unpaid " +
          "bills. It leaves out what local governments owe each other, such as a province that still " +
          "has to pay its kabupaten. The bills to each other are probably the main difference." : "";
      return ` The ministry calls the balance sheets of ${year} provisional.${report}`;
    }
    if (["own", "other_own"].includes(key) && year === 2017 && !isGovernment(place) &&
      place !== jakarta) {
      return " In 2017 the rule was to count school money (BOS) as own-source revenue. " +
        (place === country
          ? "So the own-source revenue of Indonesia in 2017 is about Rp 15 to 16 trillion too high " +
            "here, by my estimate."
          : "So own-source revenue of 2017 is too high here, if this budget followed the rule.");
    }
    // In Mimika the mining money is in another row, and its note says so
    const isOtherRow = notesAbout(place, i).some(({ kind }) => kind === "row_changed");
    const isOnlyOne = isAlone(place) && place.id !== jakarta.id;
    if (["own", "taxes"].includes(key) && year === 2025 && isOnlyOne && !isOtherRow) {
      return " Since 2025 a part of the vehicle taxes goes straight to kabupaten and kota (opsen), and " +
        `provinces get less. So own-source revenue of ${year} is hard to compare ` +
        "with the years before.";
    }
    // The files of some kabupaten have their village funds there, such as Brebes in 2018
    const isLarge = isKabupaten(place) && shareOf(place, "other_income", i) > 5;
    if (key === "central" && year >= 2016 && year <= 2018 && isLarge) {
      return ` "${numberOf.get("other_income").name}" is large here. It can include the village ` +
        "funds, and then the central transfers shown here are too low.";
    }
    return "";
  }
  // Who is not in the sum, and why. Up to three places each get their own reason.
  function missingNote(place, side, i) {
    const missing = missingIn(place, side, i);
    if (missing.length === 0) return "";
    const isOne = missing.length === 1;
    const isFew = missing.length <= 3;
    const who = isFew ? upperFirst(nameList(missing.map(({ name }) => name)))
      : opensList(place, side, i, `${missing.length} local governments`);
    const start = `${who} ${isOne ? "is" : "are"} not included in ${years[i]}`;
    const reasons = missing.map(({ id }) => problems.find((one) =>
      one.id === id && one.year === years[i] && ["all", side].includes(one.what))?.why);
    if (isFew && reasons.every(Boolean)) {
      return isOne ? `${start}. In the ministry's file, ${reasons[0]}.`
        : `${start}. In the ministry's file, for ` +
          `${missing.map(({ name }, k) => `${name}, ${reasons[k]}`).join(". For ")}.`;
    }
    return isFew ? `${start}. ${opensList(place, side, i, "See why")}.`
      : `${start}. Click the number to see which ones, and why.`;
  }

  // What to know about one budget, such as another amount in the books of BPS. `sides` are "income",
  // "spending", and "left" for the surplus carried over.
  const notesAbout = (place, i) =>
    notes.filter(({ id, year }) => id === codeOf(place) && year === years[i]);
  const notesOf = (place, sides, i) => [...new Set(notesAbout(place, i)
    .filter(({ side }) => sides.includes(side)).map(({ text }) => text))].join(" ");

  // Why a government is not in the sums of a side. The sides of Figures 18 to 23 have short reasons of their
  // own, unless all revenue or all spending is left out.
  function whyLeftOutOf(place, side, i) {
    const about = notesAbout(place, i);
    const noteFor = (sides) =>
      about.find(({ kind, side }) => kind === "left_out" && sides.includes(side))?.text ?? "";
    if (!(side in lastRow)) return noteFor(side === "purpose" ? ["spending", "purpose"] : [side]);
    const { reason } = (side === "task" ? functions : more)?.problems.find((one) =>
      one.side === side && one.year === years[i] && one.id === codeOf(place)) ?? {};
    if (!reason) return "";
    if (["no budget", "left out before"].includes(reason)) {
      const isSpending = ["split", "task", "half"].includes(side);
      const moved = about.find(({ kind }) => kind === "moved")?.text ?? "";
      return noteFor(isSpending ? ["spending", "purpose"] : ["income"]) || moved;
    }
    const isMany = ["tax", "fee", "balance"].includes(side);
    return `In the ministry's file, ${detailReasons[reason]}. So the ${detailWords[side]} of this ` +
      `budget ${isMany ? "are" : "is"} not counted in the sums, the map, and the rankings.`;
  }
  // Beside the numbers of Figures 18 to 23. Empty for a place that is counted.
  const fileNote = (place, key, i) =>
    isOnlyInFile(place, key, i) ? ` ${whyLeftOutOf(place, sideOf(key), i)}` : "";

  // Is this number in the file, but not in the sums, the map, and the rankings?
  const isOnlyInFile = (place, key, i) => Boolean(rows) && isAlone(place) &&
    viewOf(key).of(place, i) === null && viewOf(key).of(asInFile(place), i) !== null;

  const sidesOf = (key) => {
    const side = sideOf(key);
    if (key === "result") return ["income", "spending", "left"];
    if (numberOf.get(key).part === "financing") return ["left"];
    if (side === "purpose") return ["spending", "purpose"];
    return partsOf.central.includes(key) || key === "central" ? ["income", "central"] : [side];
  };

  // The note under the map
  function mapNoteOf({ key }, place, i) {
    const side = key === "left_before" ? "left" : sideOf(key);
    const sides = sidesOf(key);
    return `${withoutNote(place, side, i)} ${isDetail(key) ? fileNote(place, key, i)
      : notesOf(place, sides, i)}`.trim();
  }
  // The same in a few words, for under a figure. A click on the names or the number opens the list.
  function notCounted(place, side, i) {
    const missing = missingIn(place, side, i).map(({ name }) => name);
    if (missing.length === 0) return "";
    return ` Not included: ${opensList(place, side, i,
      missing.length <= 3 ? nameList(missing) : `${missing.length} local governments`)}.`;
  }
  const opensList = (place, side, i, text) => `<button type="button" class="opens-list"
    data-missing="${place.id} ${side} ${i}" aria-expanded="false">${text}</button>`;
  // Every place that is not in a sum, with the reason. Places with the same reason stand together, and a
  // name opens the numbers of that place.
  function listOfMissing(place, side, i) {
    const byReason = new Map();
    for (const { id, name } of missingIn(place, side, i).toSorted(byName)) {
      const one = name.startsWith("the provincial") ? byId.get(`${id}-only`) : byId.get(id);
      const why = (one ? whyLeftOutOf(one, side, i) : "").replace(/ So .*$/, "")
        .replace(/^In the ministry's files?, /, "") || "the ministry's file has no numbers";
      const button = `<button type="button" data-open-place="${one?.id}" data-year="${years[i]}">${
        upperFirst(name.replace("the provincial government of", "Province of"))}</button>`;
      byReason.set(why, [...(byReason.get(why) ?? []), button]);
    }
    const all = [...byReason].sort((a, b) => b[1].length - a[1].length);
    const count = sum(all.map(([, names]) => names.length));
    return `<b>Not counted in ${years[i]}: ${count} local government${count === 1 ? "" : "s"}</b>
      <p>Each has its reason here. Click a name to see its numbers.</p>
      <ul>${all.map(([why, names]) =>
        `<li>${names.join(", ")}: ${why.replace(/\.$/, "")}.</li>`).join("")}</ul>`;
  }

  // Why there is no number. The first reason that fits is the answer.
  function whyMissing(place, key, i) {
    // A shared link can ask for detail before its file has loaded. The page draws again after that.
    const isMissing = isDetail(key) ? !isLoaded(key) : !rows && isAlone(place);
    if (isMissing) return "This number is still loading.";
    if (isDetail(key)) return whyNoDetail(place, key, i);
    if (key === "result") {
      const isIncome = totalOf(place, "income", i) === null;
      return whyMissing(place, isIncome ? "income" : "spending", i);
    }
    const side = sideOf(key);
    const { problem, isAbout } = problemOf(place, key, i);
    if (isAbout) return whyWrong(place, side, problem, i);
    const government = whyNoSum(place, side, i);
    if (government) return government;
    return whyKindsMixed(place, key, problem, i) || whyOneRow(place, key, i) ||
      whyNoBudget(place, side, i) || whyLeftOut(place, key, i);
  }

  // The kinds of taxes and fees, education and health, cash and debts, and the first half year
  const detailReasons = {
    estimated: "these amounts are marked as an estimate",
    "does not fit": "the kinds together are another amount than the total in its yearly file",
    "not said": "more than 10% of the money has no kind",
    "wrong tax": "a large part of the money is under another tax than in other years",
    minus: "one of the amounts is below 0", nothing: "there are only zeros",
    "no cash": "there is no cash",
    "two amounts": "this government has two different amounts for the same row",
    "cash does not fit": "the cash differs by more than 5% of its revenue from the surplus that " +
      "it carried over into the next year",
    "may be doubled": "all amounts may be counted twice, and no other source shows if they are",
    "months missing": "personnel spending by June is less than a quarter of the year",
    "too large": "more than 80% of the personnel spending of the year is already in June",
    "more than the year": "the first half year has more than the whole year",
  };
  const detailWords = {
    tax: "kinds of local taxes", fee: "kinds of local fees",
    split: "education and health spending", task: "spending by function and type",
    balance: "cash and debts",
    half: "spending from January to June",
  };
  function whyNoDetail(place, key, i) {
    const side = sideOf(key);
    const total = ["split", "task", "half"].includes(side) ? "spending" : "income";
    if (totalOf(place, total, i) === null) return whyMissing(place, total, i);
    if (!numberOf.get(key).years.includes(years[i])) {
      return `The page has no number for "${numberOf.get(key).name}" in <b>${years[i]}</b>.`;
    }
    if (!isAlone(place)) {
      return `There is no sum for ${inText(place)} in <b>${years[i]}</b>. Too many of its local ` +
        `governments have no usable data on ${detailWords[side]}: together more than 25% of the money.`;
    }
    // Fees that I counted in another row, such as the mining money of Mimika in 2024
    const row = { tax: "taxes", fee: "fees" }[side];
    if (rows && row && amountOf(place, row, i) === null) return whyMissing(place, row, i);
    const found = (isTask(key) ? functions : more).problems.find((one) =>
      one.side === side && one.year === years[i] && one.id === codeOf(place));
    const start = `The page shows no ${detailWords[side]} of ${inFull(place)} for <b>${years[i]}</b>`;
    const isSwapped = isTask(key) && /^(housing|environment)_/.test(key);
    if (isSwapped && amountOf(place, "government_staff", i) !== null) {
      return `${inFile(i)}, housing and environment are swapped for most places. For ` +
        `${inFull(place)} it is not clear, so neither is shown.`;
    }
    if (found?.reason === "left out before") {
      return `${start}, because its data by function does not match its other years or its total spending.`;
    }
    if (found) {
      return `${start}: in the ministry's file, ${detailReasons[found.reason]}.`;
    }
    return hasRow(place, lastRow[side]) && detailOf(place, lastRow[side], i) !== null
      ? `${start}: in the ministry's file, this money is in another row.`
      : `${start}, because the ministry's file has none.`;
  }

  // What does not match in the file. `isAbout`: it is about this number, and not another one.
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
  // The numbers of a provincial government are not those of the province as a whole
  const codeOf = (place) =>
    isGovernment(place) ? place.of : isKabupaten(place) || place.id === jakarta.id ? place.id : null;
  const inFile = (i) => `In the ministry's file of <b>${years[i]}</b>`;
  const withoutTags = (text) => text.replace(/<[^>]+>/g, "");
  // Under a figure. When all revenue or all spending is missing, Figure 3 already has the reason.
  function whyNotInFigure(place, key, i) {
    const total = ["split", "task", "half"].includes(sideOf(key)) ? "spending" : "income";
    return totalOf(place, total, i) === null
      ? noNumber(place, total, i) : withoutTags(whyNoDetail(place, key, i));
  }

  function whyWrong(place, side, { why }, i) {
    const [what, other] = side === "income" ? ["revenue", "spending"] : ["spending", "revenue"];
    const rest = totalOf(place, side === "income" ? "spending" : "income", i);
    const isFine = rest === null ? "" :
      ` Its ${other} was ${bold(moneyOf(rest, i))}${priceNote(i)}.`;
    return `The page shows no ${what} of ${inFull(place)} for <b>${years[i]}</b>: in the ministry's ` +
      `file, ${why}.${isFine}`;
  }

  // Without its provincial government, the sum of a whole province would be far too low
  function whyNoSum(place, side, i) {
    const isWhole = !isAlone(place) && !place.isIsland && place !== country;
    if (!isWhole) return "";
    const part = side === "income" ? "income" : "spending";
    const { problem, isAbout } = problemOf(governmentOf(place), part, i);
    if (!isAbout || totalOf(governmentOf(place), part, i) !== null) return "";
    return `The page shows no ${part === "income" ? "revenue" : "spending"} of all of ${place.name} ` +
      `for <b>${years[i]}</b>, because the provincial government is not included. In the ministry's ` +
      `file, for that government, ${problem.why}.`;
  }

  // Which kind of central money it was is not clear, but the sum of all kinds is
  const centralKinds = [
    "shared_revenue", "shared_taxes", "shared_resources", "general_grant", "special_grant",
    "autonomy",
  ];
  function whyKindsMixed(place, key, problem, i) {
    const central = amountOf(place, "central", i);
    if (!centralKinds.includes(key) || central === null) return "";
    const together = `For ${inFull(place)} in <b>${years[i]}</b>, the page shows the central transfers ` +
      `only as one amount: ${bold(moneyOf(central, i))}${priceNote(i)}.`;
    if (problem?.what === "central") {
      return `${together} In the ministry's file, ${problem.why}.`;
    }
    const isSum = !isAlone(place) && place !== country;
    return isSum && amountOf(place, "general_grant", i) === null
      ? `${together} For at least one local government there, the ministry's file has DBH, DAU, or ` +
        "DAK in another row." : "";
  }

  // Only this row does not match
  function whyOneRow(place, key, i) {
    const code = codeOf(place);
    if (movedFrom.some(({ id, year, from }) => id === code && year === years[i] && from === key)) {
      return `${inFile(i)}, the amount in this row of ${inFull(place)} stands in another row in the ` +
        "years around it. It is counted there, so this row has no number.";
    }
    const only = {
      left_before: ["left", "surplus carried over"], loans: ["loans", "loans received"],
    };
    const [what, words] = only[key] ?? [];
    const found = problems.find((one) =>
      one.id === code && one.year === years[i] && one.what === what);
    return found ? `The page shows no ${words} of ${inFull(place)} for <b>${years[i]}</b>: in the ` +
      `ministry's file, ${found.why}.` : "";
  }

  function whyNoBudget(place, side, i) {
    const code = codeOf(place);
    const start = years.findIndex((year, k) => totalOf(place, "income", k) !== null ||
      totalOf(place, "spending", k) !== null ||
      problems.some((one) => one.id === code && one.year === year));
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
      if (["housing", "environment"].includes(key) && place.education[i] !== null) {
        return `In the ministry's file of <b>${years[i]}</b>, housing and environment are ` +
          `swapped for most places. For ${name} it is not clear, so neither is shown.`;
      }
      return isAlone(place)
        ? `For ${name}, the ministry's amounts by function in <b>${years[i]}</b> differ by 1% or ` +
          "more from its total spending, or the share of education, health, or general public " +
          "services is less than a third of what is usual for it. So they are not shown."
        : `There is no sum for ${name} in <b>${years[i]}</b>. Too many of its local governments have ` +
          "no usable data by function: together more than 25% of the spending.";
    }
    if (key === "left_before") {
      const start = `The ministry's file of <b>${years[i]}</b> has nothing or 0 as the surplus ` +
        `carried over of ${name}`;
      return i === 0
        ? `${start}. There is no earlier year here to check it with, so it is not shown.`
        : `${start}. That does not fit the year before, or there is nothing to check it with, so ` +
          "it is not shown.";
    }
    if (isMixedUp(key, i)) {
      return `In the ministry's file of <b>${years[i]}</b>, most governments have no row for ` +
        "financial assistance. The page shows this number from 2010.";
    }
    if (assetKeys.includes(key) && isAlone(place)) {
      return `The data for ${name} in <b>${years[i]}</b> does not divide capital spending by ` +
        "kind of asset.";
    }
    return isAlone(place)
      ? `In <b>${years[i]}</b>, the ministry's file does not have this row for ${name}.`
      : `The data has no total of this row for ${name} in <b>${years[i]}</b>, because only some ` +
        "governments divided it in that year.";
  }

  function sentence(i, { place, view } = { place: asInFile(chosen.place), view: chosen.view }) {
    if (isDetail(view) ? !isLoaded(view) : !rows && !place[view] &&
      !["income", "spending", "result"].includes(view)) return "";
    const share = viewOf(view).of(place, i);
    if (share === null) return whyMissing(place, view, i);
    const text = (sentences[view] ?? (() => isDetail(view)
      ? detailSentence(place, view, i, share) : rowSentence(place, view, i)))(place, i, share);
    const isUnsure = place.inFile && isOnlyInFile(Object.getPrototypeOf(place), view, i);
    return upperFirst(text) + yearMoved + ruleNote(place, view, i) + (isUnsure
      ? " The ministry's file has this number, but the number does not fit other years or other " +
        "reports. The note beside the map says why." : "");
  }

  const revenue = (place, i) =>
    `In <b>${years[i]}</b>, ${inFull(place)} received ` +
    `<b>${moneyOf(totalOf(place, "income", i), i)}</b> of revenue${priceNote(i)}.`;
  const spent = (place, i) =>
    `In <b>${years[i]}</b>, ${inFull(place)} spent ` +
    `<b>${moneyOf(totalOf(place, "spending", i), i)}</b>${priceNote(i)}.`;
  // Such as "Of every Rp 100, Rp 38 was for personnel."
  const partOfSpending = (what) => (place, i, share) =>
    share < 0 ? rowSentence(place, chosen.view, i)
      : share === 0 ? `${spent(place, i)} <b>Nothing</b> of it was ${what}.`
        : `${spent(place, i)} Of every Rp 100, <b>${rupiah(share)}</b> was ${what}.`;
  const forFunction = (what) => (place, i, share) =>
    `Of every Rp 100 that ${inFull(place)} spent in <b>${years[i]}</b>, ` +
    `<b>${share === 0 ? "nothing" : rupiah(share)}</b> was for ${what}.`;

  const sentences = {
    income(place, i) {
      const first = years.findIndex((_, k) => totalOf(place, "income", k) !== null);
      const start = `${revenue(place, i)} Loans are not counted.`;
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
          `<b>${moneyOf(-amount, i)}</b>${priceNote(i)} ${from}.`;
      }
      if (amount === 0) return `${inFull(place)} carried over nothing ${from}.`;
      return `${inFull(place)} carried over a surplus (SiLPA) of ` +
        `<b>${moneyOf(amount, i)}</b>${priceNote(i)} ${from}. That equals ` +
        `<b>${percentInText(share)}</b> of ${itsOwn(place)} revenue in ${years[i]}.`;
    },
    own: (place, i, share) =>
      `${revenue(place, i)} Of every Rp 100, <b>${rupiah(share)}</b> was own-source revenue (PAD), such ` +
      `as local taxes and fees, and <b>${rupiah(shareOf(place, "central", i))}</b> came from the ` +
      "central government.",
    central: (place, i) => sentences.own(place, i, shareOf(place, "own", i)),
    staff: partOfSpending("for personnel: civil servants, the head of the region, and the council"),
    goods: partOfSpending("for goods and services"),
    capital: partOfSpending("capital spending, such as on roads, buildings, and equipment"),
    passed: partOfSpending("transferred to villages and other governments"),
    education: forFunction("education"),
    health: forFunction("health"),
    spending: (place, i) => spent(place, i),
    result(place, i, share) {
      const amount = amountOf(place, "result", i);
      const both = `In <b>${years[i]}</b>, ${inFull(place)} received ` +
        `${moneyOf(totalOf(place, "income", i), i)} and spent ` +
        `${moneyOf(totalOf(place, "spending", i), i)}${priceNote(i)}.`;
      return `${both} That is a ${amount < 0 ? "deficit" : "surplus"} of ` +
        `<b>${moneyOf(Math.abs(amount), i)}</b>. That equals ` +
        `<b>${percentInText(Math.abs(share))}</b> of ` +
        `${itsOwn(place)} revenue.`;
    },
  };
  // Such as "the hotel tax", "other local taxes", and "market fees"
  const taxName = (key) => {
    if (key === "fee_mining") return "a share of the profits of mining companies";
    const name = lowerFirst(numberOf.get(key).name);
    return name.endsWith("tax") ? `the ${name}` : name;
  };
  // The kinds of taxes and fees, education and health, cash and debts, and the first half year
  const detailSentences = {
    tax: taxSentence, fee: taxSentence, split: splitSentence, task: splitSentence,
    half: halfSentence, balance: balanceSentence,
  };
  const detailSentence = (place, key, i, share) =>
    detailSentences[sideOf(key)](place, key, i, share);
  const boldAmount = (place, key, i) => `<b>${moneyOf(amountOf(place, key, i), i)}</b>${priceNote(i)}`;

  function taxSentence(place, key, i, share) {
    const side = sideOf(key);
    const isTax = side === "tax";
    const its = itsOwn(place);
    const [top] = inOrder(place, side, i);
    const thisOne = isTax ? `This was ${its} largest local tax.` : `These were ${its} largest local fees.`;
    const largest = top.key === key ? thisOne
      : `${upperFirst(its)} largest local ${isTax ? "tax was" : "fees were"} ${taxName(top.key)}: ` +
        `${percent(top.share)}.`;
    const start = `In <b>${years[i]}</b>, ${inFull(place)} received`;
    if (share === 0) return `${start} nothing from ${taxName(key)}. ${largest}`;
    const part = share < 1 ? `<b>${percentInText(share)}</b> of all`
      : `<b>${rupiah(share)}</b> of every Rp 100 of`;
    return `${start} ${boldAmount(place, key, i)} from ${taxName(key)}. That is ${part} ` +
      `${its} local ${isTax ? "taxes" : "fees"}. ${largest}`;
  }

  function splitSentence(place, key, i, share) {
    const what = {
      staff: "personnel", goods: "goods and services", capital: "capital spending",
      other: "grants and other spending",
    }[key.split("_").at(-1)];
    return `Of every Rp 100 that ${inFull(place)} spent on ${taskInWords(numberOf.get(key).group)} in ` +
      `<b>${years[i]}</b>, <b>${share === 0 ? "nothing" : rupiah(share)}</b> was for ${what}.`;
  }

  function halfSentence(place, key, i, share) {
    const what = {
      half_staff: "personnel", half_goods: "goods and services",
      half_capital: "roads, buildings, equipment, and other capital spending",
    }[key];
    const start = `From January to June <b>${years[i]}</b>, ${inFull(place)} paid`;
    if (share === 0) return `${start} <b>nothing</b> for ${what}.`;
    return `${start} ${boldAmount(place, key, i)} for ${what}. That is <b>${percentInText(share)}</b> of ` +
      `what ${isAlone(place) ? "it" : "they"} paid for it in the whole year.`;
  }

  function balanceSentence(place, key, i, share) {
    if (key === "bills" || key === "bills_minus_cash") return billsSentence(place, i);
    const who = inFull(place);
    const day = `On 31 December <b>${years[i]}</b>`;
    const amount = boldAmount(place, key, i);
    const size = `That equals <b>${percentInText(share)}</b> of ${itsOwn(place)} revenue in ` +
      `${years[i]}.`;
    const isZero = amountOf(place, key, i) === 0;
    if (key === "cash") return `${day}, ${who} had ${amount} in cash and in the bank. ${size}`;
    if (key === "debts") {
      return isZero ? `${day}, ${who} had no loans to repay.`
        : `${day}, ${who} still had to repay loans of ${amount}. ${size}`;
    }
    return isZero
      ? `${day}, the central government owed ${who} no more transfers, by ${ownSheets(place)}.`
      : `${day}, the central government still had to pay ${amount} of transfers to ${who}, by ` +
        `${ownSheets(place)}. ${size}`;
  }

  function billsSentence(place, i) {
    const [bills, cash] = ["bills", "cash"].map((key) => amountOf(place, key, i));
    const start = `On 31 December <b>${years[i]}</b>, ${inFull(place)} had ` +
      (bills === 0 ? "<b>no</b> unpaid bills" : `<b>${moneyOf(bills, i)}</b> of unpaid bills`) +
      ` and ${boldAmount(place, "cash", i)} of cash.`;
    if (isAlone(place)) {
      return bills <= cash ? start : `${start} So the unpaid bills were larger than the cash, by ` +
        `${percentInText(shareOf(place, "bills_minus_cash", i))} of its revenue in ${years[i]}.`;
    }
    // For many governments together, the sum says little about each of them
    const members = [...kabupaten, ...governments].filter((one) => amountOf(one, "bills", i) !== null &&
      (place === country || homeOf(one) === place || islandOf(one) === place));
    if (members.length === 0) return start;
    const count = members.filter((one) =>
      amountOf(one, "bills", i) > amountOf(one, "cash", i)).length;
    return `${start} ${count === 0 ? "None" : `<b>${count}</b>`} of the ${members.length} governments had ` +
      "more unpaid bills than cash.";
  }

  // What a row is in a sentence, in the words of an APBD. Income is received, and spending is spent
  // on something. The rows of financing have a sentence of their own, where "X" is the amount.
  const inWords = {
    regions: "money from other local governments", others: "grants and other revenue",
    taxes: "local taxes", fees: "fees (Retribusi Daerah)", companies: "profits from companies",
    other_own: "other own-source revenue", centre: "central transfers",
    shared_revenue: "revenue sharing (DBH)", shared_taxes: "DBH from taxes",
    shared_resources: "DBH from natural resources", general_grant: "DAU", special_grant: "DAK",
    autonomy: "special autonomy and adjustment funds",
    from_regions: "transfers from other local governments",
    region_share: "revenue shares from other local governments",
    region_aid: "financial assistance from other local governments",
    grants_received: "grants (Hibah)", emergency_aid: "emergency funds (Dana Darurat)",
    other_income: "other revenue",
    help: "grants, social assistance, and subsidies", rest: "interest, unforeseen, and other spending",
    staff_indirect: "indirect personnel", staff_direct: "direct personnel",
    interest: "interest on loans", subsidies: "subsidies", grants: "grants to others (Hibah)",
    social: "social assistance (Bantuan Sosial)", land: "land", machines: "equipment and machinery",
    buildings: "buildings", roads: "roads, irrigation, and networks",
    other_fixed_assets: "other fixed assets", other_assets: "other assets",
    unexpected: "unforeseen needs (Belanja Tidak Terduga)",
    share_passed_on: "revenue shares for villages and other local governments",
    aid_passed_on: "financial assistance to villages and other local governments",
    other_spending: "what the files call other spending",
    government: "general public services", housing: "housing and public facilities",
    economy: "economic affairs", environment: "protection of the environment",
    social_care: "social protection", safety: "public order and security", tourism: "tourism",
    other: "things without a function in the files",
  };
  const financingWords = {
    reserve_used: "took X out of a reserve fund", reserve_filled: "put X into a reserve fund",
    companies_sold: "received X from selling shares in companies", loans: "borrowed X",
    lending_returned: "got back X of loans that it had given",
    other_in: "received X of other financing", receivables: "collected X that others still owed",
    revolving: "got back X from revolving funds (Dana Bergulir)",
    other_receipts: "received X of financing that the files do not specify",
    invested: "put X into companies (Penyertaan Modal)", debt_repaid: "repaid X of loans",
    lending: "lent X to others", other_out: "paid X of other financing",
    carried_work: "paid X for unfinished work of the year before",
    third_party: "paid over X that it held for others",
    other_payments: "paid X of financing that the files do not specify",
  };
  function rowSentence(place, key, i) {
    const { part, of } = numberOf.get(key);
    const amount = amountOf(place, key, i);
    const share = shareOf(place, key, i);
    const { whole, isPart } = viewOf(key);
    const isSpent = part === "purpose" || of === "spending";
    const own = itsOwn(place);
    const exact = share !== 0 && Math.abs(share) < 1 ? percentInText(share) : rupiah(share);
    const compared = isPart
      ? `That is <b>${exact}</b> of ${exact.endsWith("%") ? "all" : "every Rp 100 of"} ${own} ${whole}.`
      : `That equals <b>${percentInText(share)}</b> of ${own} revenue.`;
    // Between its own governments, so it counts once
    const isTakenOut = !isAlone(place) &&
      ["regions", "from_regions", "region_share", "region_aid"].includes(key);
    const note = isTakenOut ? " What they pay each other is not extra money for all of them together, " +
      "so it counts once. Choose one kabupaten or kota to see what it received." : "";
    const minus = amount < 0 ? " The file has a negative amount here, without an explanation." : "";
    const start = `In <b>${years[i]}</b>, ${inFull(place)}`;
    const size = `<b>${moneyOf(amount, i)}</b>${priceNote(i)}`;
    if (financingWords[key]) {
      const words = financingWords[key].replace("it h", isAlone(place) ? "it h" : "they h");
      return amount === 0 ? `${start} ${words.replace("X of", "no").replace("X", "nothing")}.`
        : `${start} ${words.replace("X", size)}. ${compared}${minus}`;
    }
    const what = inWords[key];
    if (amount === 0) {
      return `${start} ${isSpent ? `spent nothing on ${what}` : `received no ${what}`}.${note}`;
    }
    return `${start} ${isSpent ? `spent ${size} on ${what}` : `received ${size} of ${what}`}. ` +
      `${compared}${minus}${note}`;
  }

  // --- Questions ---

  // For each question: what the page should show, and the answer in words, with the most
  // important ones in bold
  const known = (list, key, i) => list.filter((place) => viewOf(key).of(place, i) !== null);
  const topOf = (key, i) =>
    highest(known(kabupaten, key, i), (place) => viewOf(key).of(place, i));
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
    const show = {
      place: country, year: years[i], view: key, level: "kabupaten", unit: "rupiah", marks: true,
      group: "none", prices: "nominal",
    };
    if (!first) return { show, answer: "These numbers are still loading." };
    const size = (place) => `${bold(place.name)} (${money(amount(place))})`;
    return {
      show,
      answer: `In ${years[i]}, ${size(first)}, ${size(second)}, and ${size(third)} got the most ` +
        `${what} of all kabupaten and kota. As a share of revenue it was highest in ` +
        `${bold(part.name)}: ${bold(percent(share(part)))}.${note}`,
    };
  }

  const questions = {
    largest() {
      const [kota, ...others] = [...known(kabupaten, "income", end)].sort((a, b) =>
        totalOf(b, "income", end) - totalOf(a, "income", end));
      const size = (place) => `${bold(place.name)} (${money(totalOf(place, "income", end))})`;
      return {
        show: { place: country, year: lastYear, view: "income", level: "kabupaten" },
        answer: `By revenue in ${lastYear}, ${size(jakarta)} had the largest budget. Of the ` +
          `kabupaten and kota, ${size(kota)} and ${size(others[0])} had the largest, and ` +
          `${size(others.at(-1))} the smallest. Figure 12 has all of them.`,
      };
    },
    depend: () => mostOf("central", end, "central transfers", " Village funds are included."),
    money: () => ({
      show: { place: country, year: lastYear, view: "staff", level: "kabupaten" },
      answer: `The largest part was for ${bold("personnel")}. Of every Rp 100 that local ` +
        `governments spent in ${lastYear}, ${bold(share("staff", end))} was for personnel, ` +
        `${bold(share("goods", end))} for goods and services, ${bold(share("capital", end))} was ` +
        `capital spending, and ${bold(share("passed", end))} was transferred to villages and ` +
        `others.`,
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
          `${lastYear}. A part of the growth comes from taxes that became local in 2011 and ` +
          '2014, such as the land and building tax. The "?" marks in Figure 6 explain when a rule changed.',
      };
    },
    schools() {
      // Between which shares half of the kabupaten and kota are
      const shares = known(kabupaten, "education", lastPurpose)
        .map((place) => shareOf(place, "education", lastPurpose)).sort((a, b) => a - b);
      const [low, high] = [0.25, 0.75]
        .map((part) => shares[Math.round(part * (shares.length - 1))]);
      return {
        show: { place: country, year: 2024, view: "education", level: "kabupaten" },
        answer: `Of every Rp 100 that local governments spent in 2024, ` +
          `${bold(share("education", lastPurpose))} was for education. For health it was ` +
          `${bold(share("health", lastPurpose))}. In half of the kabupaten and kota, education ` +
          `was between ${bold(rupiah(low))} and ${bold(rupiah(high))}.`,
      };
    },
    villages() {
      return {
        show: { place: country, year: lastYear, view: "passed", level: "kabupaten" },
        answer: `In ${lastYear}, local governments transferred ` +
          `${bold(money(amountOf(country, "passed", end)))} to villages and others outside these ` +
          `budgets: ${bold(share("passed", end))} of every Rp 100 they spent. The data has no ` +
          "row for villages alone. I think most of it is for them, because it includes the " +
          "village funds of the central government, which began in 2015.",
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
          `${lastYear}. That equals ${bold(percent(shareOf(country, "left_before", end)))} ` +
          `of their revenue in ${lastYear}. Compared with its revenue, ${inFull(most)} carried over ` +
          "the most of the kabupaten and kota: " +
          `${bold(percent(shareOf(most, "left_before", end)))}.`,
      };
    },
    taxkinds() {
      const i = end;
      const list = inOrder(country, "tax", i).slice(0, 3);
      const count = new Map();
      const all = kabupaten.filter((place) => amountOf(place, "tax_power", i) !== null);
      for (const place of all) {
        const { key } = inOrder(place, "tax", i)[0];
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const [[key, most]] = [...count].sort((a, b) => b[1] - a[1]);
      const size = ({ key, amount }) => `${bold(taxName(key))} (${money(amount)})`;
      return {
        show: { place: country, year: lastYear, view: key, level: "kabupaten" },
        answer: `For all local governments together, the largest local taxes in ${lastYear} were ` +
          `${size(list[0])}, ${size(list[1])}, and ${size(list[2])}. In a single kabupaten or ` +
          `kota the largest was most often ${bold(taxName(key))}: in ` +
          `${bold(`${most} of ${all.length}`)}.`,
      };
    },
    bills() {
      const i = end;
      const everyone = [...kabupaten, ...governments];
      const isMore = (place, k) => amountOf(place, "bills", k) > amountOf(place, "cash", k);
      const inYear = (k) => {
        const list = everyone.filter((place) => amountOf(place, "bills", k) !== null);
        return `${list.filter((place) => isMore(place, k)).length} of ${list.length}`;
      };
      return {
        show: { place: country, year: lastYear, view: "bills_minus_cash", level: "kabupaten" },
        answer: `On 31 December ${lastYear}, ${bold(inYear(i))} local governments had more unpaid ` +
          `bills than cash. In 2021 it was ${bold(inYear(years.indexOf(2021)))}. The numbers of ` +
          `${lastYear} are provisional.`,
      };
    },
    teachers() {
      const i = lastPurpose;
      const part = (key) => bold(rupiah(shareOf(country, key, i)));
      return {
        show: { place: country, year: 2024, view: "education_staff", level: "kabupaten" },
        answer: "Mostly personnel, such as teachers. Of every Rp 100 that local governments spent " +
          `on education in 2024, ${part("education_staff")} was for personnel, ` +
          `${part("education_goods")} for goods and services, ${part("education_capital")} for ` +
          `buildings, equipment, and books, and ${part("education_other")} for grants and other ` +
          `spending.`,
      };
    },
    june() {
      const part = (key) => bold(percent(shareOf(country, key, end)));
      return {
        show: { place: country, year: lastYear, view: "half_capital", level: "kabupaten" },
        answer: `By the end of June ${lastYear}, local governments had paid ` +
          `${part("half_capital")} of their capital spending of the whole year, such as for roads ` +
          `and buildings. For personnel it was ${part("half_staff")}, and for goods and services ` +
          `${part("half_goods")}.`,
      };
    },
    waiting() {
      const i = end;
      const list = [...kabupaten, ...governments]
        .filter((place) => amountOf(place, "centre_owes", i) > 0)
        .sort((a, b) => amountOf(b, "centre_owes", i) - amountOf(a, "centre_owes", i));
      const size = (place) =>
        `${bold(inText(place))} (${money(amountOf(place, "centre_owes", i))})`;
      return {
        show: {
          place: country, year: lastYear, view: "centre_owes", level: "kabupaten", unit: "rupiah",
          marks: true, prices: "nominal",
        },
        answer: list.length === 0 ? "These numbers are still loading."
          : `On 31 December ${lastYear}, the central government still had to pay ` +
            `${bold(money(amountOf(country, "centre_owes", i)))} of transfers to ` +
            `${bold(`${list.length} local governments`)}, by their own balance sheets (provisional). ` +
            `The most was for ${size(list[0])} and ${size(list[1])}. Figure 16 has the amount by the ` +
            "central government, for DBH alone.",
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
          `received loans of ${bold(money(loans[end]))}. That equals ${size(end)} of their ` +
          `revenue. The highest year was ${years[top]}: ${bold(money(loans[top]))}, or ` +
          `${size(top)} (in prices of ${lastYear}).`,
      };
    },
  };

  // An answer takes the place of the sentence beside the title, until something else is chosen.
  // The first question, "start", brings back the page as it opened, with its first sentence.
  const needsMore = ["taxkinds", "bills", "teachers", "june", "waiting"];
  const answerOf = (question) => needsMore.includes(question) && !more
    ? "These numbers are still loading." : questions[question]().answer;
  let asked = null;
  function showAnswer(question = null) {
    asked = question;
    drawReading();
  }
  function drawReading() {
    const isStart = !asked && addressOf(chosen) === startAddress;
    press("question", isStart ? "start" : asked);
    find("#reading").innerHTML =
      asked ? answerOf(asked) : sentence(years.indexOf(chosen.year));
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
      "they pay each other counts once, as far as the files show it.",
    kabupaten: "<b>Kabupaten and kota:</b> each area is one kabupaten or kota with its own " +
      "budget. The areas of DKI Jakarta share one budget.",
    province: "<b>Whole provinces:</b> each area adds up the budget of the provincial government " +
      "and the budgets of all its kabupaten and kota. Money they pay each other counts once, as " +
      "far as the files show it.",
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
    find("#key").innerHTML = `${colourKey(view.limits[level], blues)}<i class="key-break"></i>` +
      (areas.some((area) => blueOf(view, view.of(area, i), level) === 6)
        ? '<span class="key-none key-zero">Exactly 0</span>' : "") +
      '<span class="key-none">Not counted</span>';
  }

  // --- The ten highest places on the map ---

  const canMark = () => chosen.level !== "island" && !isZoomedIn();
  function topTen() {
    if (!chosen.marks || !canMark()) return [];
    const view = viewOnMap();
    const i = years.indexOf(chosen.year);
    return membersAt(chosen.level).filter((place) => view.of(place, i) > 0)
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
      const id = place.id === jakarta.id && chosen.level === "kabupaten"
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
      for (const mark of marks) {
        mark.x = Math.min(Math.max(mark.x, room), box.width - room);
        mark.y = Math.min(Math.max(mark.y, room), box.height - room);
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
    find("#tiny-title").textContent = `${view.title}, ${yearRange(view)}`;
    find("#tiny-note").textContent = (view.isShare ? "" :
      `${upperFirst(view.unit.slice(2))}, ${inPrices()}. `) +
      `Click a map to choose its year. The number under each map is for ${name}.`;
    tinyMaps.write((i) => {
      if (!view.known[i]) {
        const why = isMixedUp(chosen.view, i) ? "not shown" : "not in the data";
        return { text: `${years[i]}: ${why}` };
      }
      const value = view.write(view.of(chosen.place, i));
      return { number: value, text: `${years[i]}, ${name}: ${value}` };
    });

    const { level } = chosen;
    if (!outlines[fileOf(level)]) return; // the large map is still reading the file
    const { areas, box, isZoomed } = mapArea();
    tinyMaps.colour({
      key: [chosen.view, level, Boolean(rows), Boolean(more), chosen.prices, chosen.unit], areas, box,
      detail: isZoomed ? "exact" : "simple",
      hasBorders: isZoomed || level !== "kabupaten",
      outlines: outlines[fileOf(level)],
      colours: [grey, ...blues, zeroColour],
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
    const compared = view.isPart ? `of all ${view.whole}` : "compared with revenue";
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
    const id = [view.key, Boolean(rows), Boolean(more), chosen.prices, view.unit].join(" ");
    const longest = longestBar(id, members, years, (place, k) => view.of(place, k) ?? 0);
    const marked = topTen();
    const row = (place) => {
      const value = view.of(place, i);
      const rank = marked.indexOf(place) + 1;
      const width = `width: ${Math.min(100, 100 * Math.abs(value ?? 0) / longest)}%`;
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
    const place = asInFile(chosen.place);
    find("#hundred-title").textContent =
      `All revenue by source, and all spending by type, ${years[i]}`;
    drawPieces("from", incomeParts, i);
    drawPieces("to", spendingParts, i);
    const missing = ["income", "spending"].map((side) => withoutNote(place, side, i, notCounted));
    const joined = years[i] < 2010 && totalOf(place, "spending", i) !== null
      ? "In 2008 and 2009 most files have financial assistance under social assistance, so " +
        "transfers and social aid are one part here. "
      : "";
    const beside = notesOf(place, ["income", "spending"], i);
    find("#hundred-note").innerHTML = joined + (beside ? `${beside} ` : "") +
      (missing[0] === missing[1] ? missing[0].trim()
      : `${missing.map((note, k) => note.trim()
        .replace("Not included:", `Not included in ${k ? "spending" : "revenue"}:`))
        .filter(Boolean).join(" ")} So do not compare all revenue with all spending for this ` +
        "year.");
  }

  function drawPieces(id, keys, i) {
    const box = find(`#${id}`);
    const place = asInFile(chosen.place);
    let parts = keys.map((key) => ({
      key, share: shareOf(place, key, i), name: numberOf.get(key).name, colour: pieceColours[key],
    }));
    // In 2008 and 2009 the files mix up two parts of the spending. Together they are right.
    if (parts[0].share !== null && parts.some(({ key }) => isMixedUp(key, i))) {
      const both = {
        name: "Transfers, grants, social aid", colour: pieceColours.passed,
        share: 100 * (place.passed[i] + place.help[i]) / totalOf(place, "spending", i),
      };
      parts = parts.filter(({ key }) => key !== "help")
        .map((part) => part.key === "passed" ? both : part);
    }
    if (parts[0].share === null) {
      box.innerHTML = `<p>${whyMissing(chosen.place, keys[0], i)}</p>`;
      find(`#${id}-small`).textContent = "";
      return;
    }
    box.innerHTML = parts.filter(({ share }) => share > 0).map(({ key, share, name, colour }) => `
      <button type="button" class="piece" data-piece="${key ?? ""}" data-name="${name}"
        data-share="${share}" aria-pressed="${key === chosen.view}" ${key ? "" : "disabled"}
        title="${name}: ${percent(share)}"
        style="--part: ${Math.max(share, 0.4)}; --colour: ${colour}">
        <i></i><span><b>${share < 1 ? "<1" : Math.round(share)}</b> ${name}</span>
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
      ? `Where every Rp 100 of revenue of ${name} came from, ${years[i]}`
      : `Where every Rp 100 of revenue of local governments in ${name} came from, ${years[i]}`;
    const isKnown = share("own") !== null && share("taxes") !== null;
    for (const part of [".squares", ".squares-key"]) find("#place-squares " +
      `${part}`).hidden = !isKnown;
    find("#place-squares-words").textContent = isKnown ? ""
      : rows || share("own") === null ? `There is no number for ${name} in ` +
        `${years[i]}.` : "";
    if (!isKnown) return;
    // Whole squares that always add up to 100
    const [taxes, sent, rest] =
      [share("taxes"), share("central"), 100 - share("own") - share("central")].map(Math.round);
    const own = Math.max(0, 100 - taxes - sent - rest);
    find("#place-squares-words").textContent = `Rp ${sent} of every Rp 100 came from the central ` +
      "government. This figure follows the place and the year in the menus at the top.";
    const parts = [
      [`Grants and other ${isAlone(place) ? "governments" : "revenue"}`, rest, blues[0]],
      ["Central transfers", sent, blues[3]],
      ["Fees and other own-source revenue", own, blues[2]],
      ["Local taxes", taxes, blues[4]],
    ];
    find("#place-squares .squares").innerHTML = parts.map(([, count, colour]) =>
      `<i style="--colour: ${colour}"></i>`.repeat(count)).join("");
    find("#place-squares .squares-key").innerHTML = parts
      .filter(([, count]) => count > 0).map(([label, count, colour]) =>
        `<li><i style="--colour: ${colour}"></i><b>${count}</b> ${label}</li>`).join("");
  }

  // --- Taxes and fees by kind, education and health, and the first half year ---

  // Figures 18 and 19: a bar for every kind, the largest first. A click shows it on the map.
  function drawKinds(chosenYear) {
    if (!more) return;
    const i = nearestTo("tax_power", chosenYear);
    const place = asInFile(chosen.place);
    for (const [side, word] of [["tax", "taxes"], ["fee", "fees"]]) {
      const all = lastRow[side];
      const kinds = inOrder(place, side, i).filter(({ amount }) => amount > 0);
      find(`#${side}-title`).textContent = `Local ${word} that ${governmentsIn(place)} received, ` +
        `by kind, ${years[i]}`;
      find(`#${side}-list`).innerHTML = kinds.map(({ key, share, amount }) => {
        const { name } = numberOf.get(key);
        return `<button type="button" data-kind="${key}" aria-pressed="${key === chosen.view}">
          <span>${name}</span><i style="--part: ${100 * share / kinds[0].share}%"></i>
          <span>${moneyOf(amount, i).replace("Rp ", "")}</span><b>${percent(share)}</b></button>`;
      }).join("");
      const total = kinds.length > 0 && detailOf(place, all, i);
      const hospitals = side === "fee" && years[i] >= 2024
        ? " Since 2024 health service fees also include the income of public hospitals that keep " +
          "their own books (BLUD), so do not compare them with the years before." : "";
      find(`#${side}-words`).innerHTML = otherYearNote("tax_power", chosenYear, true) +
        (kinds.length === 0 ? whyNotInFigure(place, kindsOf(side)[0], i)
          : `All kinds together were ${moneyOf(total, i)}${priceNote(i)}.${hospitals}` +
            notCounted(place, side, i) + fileNote(chosen.place, kindsOf(side)[0], i));
    }
    findAll("#kinds [data-kind]").forEach((button) =>
      button.addEventListener("click", () => chooseView(button.dataset.kind)));
  }
  // These files do not have every year. A figure then shows the nearest year, and says so.
  const nearestTo = (key, i) => nearestKnown(viewOf(key), i);
  function otherYearNote(key, i, isOneYear = false) {
    if (viewOf(key).known[i]) return "";
    const known = numberOf.get(key).years;
    return `There are no numbers for ${years[i]}${years[i] > known.at(-1) ? " yet" : ""}` +
      `${isOneYear ? `, so the figure shows ${years[nearestTo(key, i)]}` : ""}. `;
  }

  // Figure 20: what the money of a function was spent on. Education and health are always there, and a menu
  // has the seven others.
  const taskMenu = find("#task");
  const taskOf = (key) => key.slice(0, key.lastIndexOf("_")); // such as "social_care"
  taskMenu.append(...numbers.filter(({ key, part }) => part === "task" && key.endsWith("_staff"))
    .map(({ key, group }) => option(taskOf(key), group)));
  taskMenu.value = "economy";
  taskMenu.addEventListener("change", () => draw({ keepAnswer: true }));
  const splitColours = { staff: blues[4], goods: blues[3], capital: blues[2], other: blues[1] };
  const splitNames = {
    staff: "Personnel", goods: "Goods, services", capital: "Capital spending", other: "Grants, other",
  };
  function drawSplit(chosenYear) {
    if (!more) return;
    const i = nearestTo("education_staff", chosenYear);
    const place = asInFile(chosen.place);
    find("#split-title").textContent =
      `What ${governmentsIn(place)} spent the money of each function on, ${years[i]}`;
    if (isTask(chosen.view)) taskMenu.value = taskOf(chosen.view);
    const other = taskMenu.value;
    for (const task of ["education", "health", other]) {
      const id = task === other ? "other" : task;
      const parts = Object.keys(splitNames).map((kind) =>
        ({ kind, key: `${task}_${kind}`, share: shareOf(place, `${task}_${kind}`, i) }));
      const box = find(`#split-${id}`);
      box.innerHTML = parts[0].share === null ? "" : parts.filter(({ share }) => share > 0)
        .map(({ kind, key, share }) => `
        <button type="button" class="piece" data-piece="${key}" data-name="${splitNames[kind]}"
          data-share="${share}" aria-pressed="${key === chosen.view}"
          title="${splitNames[kind]}: ${percent(share)}"
          style="--part: ${Math.max(share, 0.4)}; --colour: ${splitColours[kind]}">
          <i></i><span><b>${share < 1 ? "<1" : Math.round(share)}</b> ${splitNames[kind]}</span>
        </button>`).join("");
      box.querySelectorAll("button").forEach((button) =>
        button.addEventListener("click", () => chooseView(button.dataset.piece)));
      listNarrowPieces(`split-${id}`);
    }
    // The third function can be missing when the other two are not
    const isThere = shareOf(place, `${other}_staff`, i) !== null;
    if (!isThere) {
      find("#split-other").innerHTML = `<p>${functions
        ? whyNotInFigure(place, `${other}_staff`, i) : "Loading the numbers"}</p>`;
    }
    const isKnown = shareOf(place, "education_staff", i) !== null;
    // A new rule in 2021 moved money between two functions
    const roads = !isThere || !["housing", "economy"].includes(other) ? ""
      : " Since 2021 roads, irrigation, and government buildings are under economic affairs. Until " +
        "2020 they were under housing.";
    find("#split-words").innerHTML = otherYearNote("education_staff", chosenYear, true) +
      (isKnown
        ? (notCounted(place, "split", i) + fileNote(chosen.place, "education_staff", i)).trim() + roads
        : whyNotInFigure(place, "education_staff", i));
  }

  // Figure 21: how much of the spending of each year was paid from January to June
  const halfNames = ["Personnel", "Goods and services", "Capital spending"];
  find("#half-key").innerHTML =
    chartKey(["Paid from January to June", "Paid from July to December"], [blues[3], blues[1]]);
  function drawHalf(chosenYear) {
    if (!more) return;
    const i = nearestTo("half_staff", chosenYear);
    const place = asInFile(chosen.place);
    const lines = kindsOf("half").map((key) => years.map((_, k) => shareOf(place, key, k)));
    const [staff, goods, capital] = lines.map((line) => line[i]);
    const they = isAlone(place) ? "it" : "they";
    find("#half-words").innerHTML = otherYearNote("half_staff", chosenYear) + (staff === null
      ? whyNotInFigure(place, "half_staff", i)
      : `From January to June ${years[i]}, ${governmentsIn(place)} paid ${percent(staff)} of what ` +
        `${they} spent on personnel in all of ${years[i]}. For goods and services it was ` +
        `${percent(goods)}, and for capital spending, such as on roads and buildings, it ` +
        `was ${percent(capital)}.${years[chosenYear] === 2018 ? "" : " 2018 is missing, because the " +
          "ministry's file of that year has too few governments."}${notCounted(place, "half", i)}` +
        fileNote(chosen.place, "half_staff", i));
    // Three small charts, with a bar for every year. A whole bar is all spending of that year.
    const bar = (share, k) => {
      const year = years[k];
      if (share === null) return `<div><i></i><small>${year}</small></div>`;
      const size = Math.min(share, 100);
      const [early, late] = [percent(share), percent(100 - size)];
      return `<button type="button" data-half="${year}" aria-pressed="${k === chosenYear}"
        data-box="${year}|January to June: ${early}|July to December: ${late}"
        aria-label="${year}: ${early} from January to June, ${late} from July to December">
        <i style="--part: ${size}%"></i><small>${year}</small></button>`;
    };
    find("#half-bars").innerHTML = halfNames.map((name, kind) => `<div>
      <h3>${name}</h3>
      <div class="half-plot">${lines[kind]
        .map((share, k) => years[k] < 2016 ? "" : bar(share, k)).join("")}</div>
      </div>`).join("");
    findAll("[data-half]").forEach((button) =>
      button.addEventListener("click", () => chooseYear(button.dataset.half)));
  }

  // The same box as in the other charts. A mouse opens it by pointing. On a touch screen a tap does, and
  // it stays until the next tap.
  // Figure 16 has the same box. Its lines are in `data-box`, and the first one is the title.
  const barBoxes = findAll(".bar-box");
  const hideBarBoxes = () => barBoxes.forEach((box) => box.hidden = true);
  function showBarBox(bar) {
    hideBarBoxes();
    const box = bar.closest(".half-frame, .dbh").querySelector(".bar-box");
    const [title, ...lines] = bar.dataset.box.split("|");
    const colours = bar.dataset.half ? [blues[3], blues[1]] : [blues[3], blues[1], blues[4]];
    box.innerHTML = `<b>${title}</b>` + lines.map((line, k) =>
      `<span style="--colour: ${colours[k]}">${line}</span>`).join("");
    box.hidden = false;
    const frame = box.parentElement.getBoundingClientRect();
    const { left, right, top, bottom, height } = bar.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = box;
    if (bar.dataset.half) { // beside the bar, on the side with room
      const x = right + 6 + offsetWidth < frame.right ? right + 6 : left - 6 - offsetWidth;
      box.style.left = `${x - frame.left}px`;
      box.style.top = `${top - frame.top + (height - offsetHeight) / 2}px`;
    } else { // under the bar, so its numbers stay in sight
      box.style.left = "2.7rem";
      box.style.top = `${bottom - frame.top + 2}px`;
    }
  }
  for (const event of ["pointerover", "focusin", "click"]) {
    document.addEventListener(event, ({ target, pointerType }) => {
      if (event === "pointerover" && pointerType !== "mouse") return;
      const bar = target.closest?.("[data-box]");
      if (bar) showBarBox(bar);
      else hideBarBoxes();
    }, true); // before a click draws the bars again
  }

  // Figures 22 and 23: cash beside unpaid bills, and loans beside what the centre still had to pay
  function drawBalance(chosenYear) {
    if (!more) return;
    const i = nearestTo("cash", chosenYear);
    const place = asInFile(chosen.place);
    const real = (key) => years.map((_, k) => asShown(amountOf(place, key, k), k));
    // What is true for both figures stands once, under them
    const isKnown = amountOf(place, "cash", i) !== null;
    find("#balance-words").innerHTML = otherYearNote("cash", chosenYear) + (isKnown
      ? (ruleNote(place, "cash", i) + notCounted(place, "balance", i) +
        fileNote(chosen.place, "cash", i)).trim()
      : whyNotInFigure(place, "cash", i));
    for (const [id, keys] of [["cash", ["cash", "bills"]], ["debts", ["debts", "centre_owes"]]]) {
      const layers = keys.map(real);
      const unit = unitFor(layers);
      find(`#${id}-unit`).textContent = unitWords(unit);
      const amount = (key) => moneyOf(amountOf(place, key, i), i);
      const [them, their] = isAlone(place) ? ["it", "its"] : ["them", "their"];
      const owed = amountOf(place, "centre_owes", i);
      const day = `On 31 December ${years[i]}, ${governmentsIn(place)}`;
      const loans = amountOf(place, "debts", i) === 0 ? "had no loans to repay"
        : `still had to repay loans of ${amount("debts")}${priceNote(i)}`;
      const words = id === "cash"
        ? `${day} had ${amount("cash")} in cash and in the bank, and ` +
          `${amountOf(place, "bills", i) === 0 ? "no" : `${amount("bills")} of`} unpaid ` +
          `bills${priceNote(i)}.`
        : `${day} ${loans}.` + (owed === null ? "" : owed === 0
          ? ` By ${ownSheets(place)}, the central government owed ${them} no more transfers.`
          : ` By ${ownSheets(place)}, the central government still had to pay ${them} ` +
            `${amount("centre_owes")} of transfers. Figure 16 has the amount that the central ` +
            "government gives for DBH, which is counted in another way.");
      find(`#${id}-explain`).textContent = isKnown ? words : "";
      Plotly.update(chart(`${id}-chart`), {
        x: layers.map(() => years), y: layers.map((amounts) => scaled(amounts, unit)),
        hovertemplate: "%{y:,.3~r}",
      }, { ...yearLabels(), "xaxis.range": [2016.4, 2025.6] });
      fitChart(`${id}-chart`);
      markBreaks(`${id}-chart`, [], [chosen.place], ["balance"]);
    }
  }

  // --- Every row of the budget ---

  // The first four are in Figure 4. The others only have a list in the box with all choices, and
  // Figures 18 to 23.
  const columnsOfRows = [
    { part: "income", title: "Revenue", total: "income", note: "Where the money came from",
      share: "% of revenue" },
    { part: "spending", title: "Spending by type", total: "spending",
      note: "Such as salaries and goods", share: "% of spending" },
    { part: "purpose", title: "Spending by function", note: "The same spending, by task",
      share: "% of spending" },
    { part: "financing", title: "Financing", note: "Not revenue or spending",
      share: "compared with revenue" },
    { part: "tax", title: "Local taxes by kind", note: "From 2017" },
    { part: "fee", title: "Local fees by kind", note: "From 2017" },
    { part: "split", also: "task", title: "Each function by type", note: "What it was paid for" },
    { part: "balance", also: "half", title: "Cash, debts, first half",
      note: "On 31 December, and by June" },
  ];
  const isInFigure4 = (key) =>
    columnsOfRows.slice(0, 4).some(({ part }) => part === numberOf.get(key).part);

  function drawRows(i) {
    const { view } = chosen;
    const place = asInFile(chosen.place);
    const box = find("#rows");
    const isListed = isInFigure4(view);
    find("#rows-title").textContent = `The budget${isAlone(place) ? "" : "s"} of ` +
      `${governmentsIn(place)}, ${years[i]}${priceNote(i)}`;
    const { reading, notes } = rowsExplanation(place, i);
    find("#rows-reading").innerHTML = reading;
    find("#rows-notes").textContent = notes.trim();
    find("#rows-hint").textContent = isListed
      ? `"${numberOf.get(view).name}" is on the map now.` : "Click a row to see it on the map.";
    find("#to-map").hidden = !isListed;
    if (!rows) return;

    // The list keeps its place when something else is chosen
    const { scrollTop } = box;
    box.innerHTML = columnsOfRows.slice(0, 4).map(({ part, title, total, note, share }) => {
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
        ${part === "purpose" && !viewOf("education").known[i]
          ? `<p class="rows-empty">${whyNoFunctions(i)}</p>` : ""}
      </div>`;
    }).join("");
    box.scrollTop = scrollTop;
    box.querySelectorAll("button").forEach((button) =>
      button.addEventListener("click", () => chooseView(button.dataset.row)));
  }

  // All rows of a group together, such as the own-source revenue. The parts of a row do not count again.
  function groupSum(place, members, i) {
    const write = (amount) => `<span>${moneyOf(amount, i).replace("Rp ", "")}</span>`;
    // Own-source revenue, for example, is a number of its own, and is known when one of its rows is not
    const whole = numbers.find(({ part, name }) => part === "sum" && name === members[0].group);
    const amount = whole ? amountOf(place, whole.key, i) : null;
    if (amount !== null) return write(amount);
    // A sum without one of its rows would be too low. An amount that was moved is in another row.
    const isMoved = (key) => movedFrom.some(({ id, year, from }) =>
      id === codeOf(place) && year === years[i] && from === key);
    const isIncomplete = members.some(({ key, within, years: known }) => !within &&
      amountOf(place, key, i) === null && !isMoved(key) &&
      (known.includes(years[i]) || isMixedUp(key, i)));
    if (isIncomplete) return "";
    const amounts = members.filter(({ within }) => !within)
      .map(({ key }) => amountOf(place, key, i)).filter((amount) => amount !== null);
    return amounts.length === 0 ? "" : write(sum(amounts));
  }

  // Reads the chosen row aloud, or the sum when that is chosen
  function rowsExplanation(place, i) {
    const key = chosen.view;
    const view = viewOf(key);
    const { name, about, part } = numberOf.get(key);
    const amount = amountOf(place, key, i);
    const share = shareOf(place, key, i);
    const compared = view.isPart ? `or ${percentInText(share)} of all ${view.whole}`
      : `which equals ${percentInText(share)} of all ${view.whole}`;
    const sizes = [
      ...(amount === null ? [] : [moneyOf(amount, i) + priceNote(i)]),
      ...(share === null || !view.isShare ? [] : [compared]),
    ];
    const reading = `<b>${name}:</b> ${about} ` + (sizes.length === 0
      ? `There is no number for ${governmentsIn(place)} in ${years[i]}.`
      : amount === 0 ? `In ${years[i]} it was Rp 0.`
        : `In ${years[i]} it was ${sizes.join(", ").replace(/^or /, "")}.`);
    const twice = part === "purpose"
      ? " The third list has the same spending as the second list, grouped by task. Do not add the " +
        "two lists up." : "";
    const mixed = years[i] < 2010 ? " In 2008 and 2009 most files have financial assistance under social " +
      "assistance, so the second list shows neither. All spending includes them." : "";
    // What governments pay each other counts once, so for many together it is nothing
    const inside = !isAlone(place) && amountOf(place, "regions", i) === 0
      ? ' "From other local governments" is 0 here, because this adds up the budgets of all of them. ' +
        "What a province gives its kabupaten comes out of one of these budgets and goes into " +
        "another, so together they get nothing extra. Choose one kabupaten or kota to see what it " +
        "received." : "";
    // The files stop showing some rows, which does not mean that the money stopped
    const stopped = years[i] < 2021 ? ""
      : ' "Until 2020" means that the ministry\'s files do not have this row after 2020. The money ' +
        'can still exist: DAU, for example, is in "Central transfers, total" since 2021.';
    return { reading: reading + twice, notes:
      notesOf(place, ["income", "spending", "left", "central", "purpose"], i) +
      functionsNote(place, i) + mixed + inside + stopped };
  }
  // This stands in the third list, below its rows
  const whyNoFunctions = (i) => years[i] > 2024
    ? `No numbers for ${years[i]} yet. The ministry has only published the plan by function, not ` +
      "what was spent."
    : "Spending by function starts in 2010 here.";
  // Some places have no data by function that matches, so the third list can be smaller
  function functionsNote(place, i) {
    if (isAlone(place) || !rows) return "";
    const all = sum(purposes.map((purpose) => amountOf(place, purpose, i) ?? 0));
    const part = outOf(all, totalOf(place, "spending", i));
    return all > 0 && part < 97
      ? ` The third list has ${percent(part)} of all spending, because some places have no ` +
        "data by function that matches their total." : "";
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
  // A "?" above the years in which a rule changed what a number means, with a line through the chart.
  // `breaks` has the text. It opens like every other "?".
  // `places` adds the years in which a number of a place is only in the ministry's file (`sides`).
  function markBreaks(id, keys, places = [], sides = []) {
    const plot = chart(id);
    const box = plot.parentElement;
    box.style.position = "relative";
    box.querySelectorAll(".break").forEach((mark) => mark.remove());
    const { xaxis, _size: { l, t, h } } = plot._fullLayout;
    const rules = breaks.filter(({ key, year }) => keys.includes(key) && year >= years[0])
      .map(({ key, year, text }) => ({
        name: `break-${key}-${year}`, year, title: "a new rule", about: viewOf(key).name, text,
      }));
    const leftOut = places.flatMap((place) => years.map((year, i) => ({
      name: `file-${place.id}-${year}-${sides.join("-")}`, year, about: place.name,
      title: "does not fit other years or reports",
      text: !isAlone(place) ? "" : sides.map((side) => whyLeftOutOf(place, side, i)).find(Boolean),
    }))).filter(({ text }) => text);
    // Two marks for one year stand in one "?"
    for (const { name, year, title, about, text } of [...rules, ...leftOut]) {
      const sameYear = box.querySelector(`.break[data-year="${year}"]`);
      if (!find(`#tax-notes [data-about="${name}"]`)) {
        const note = document.createElement("div");
        note.dataset.about = name;
        note.innerHTML = `<b>${year}: ${title}</b><i>${about}</i><p>${text}</p>`;
        find("#tax-notes").append(note);
      }
      if (sameYear) {
        sameYear.dataset.note += ` ${name}`;
        continue;
      }
      const mark = document.createElement("button");
      mark.dataset.year = year;
      Object.assign(mark, { type: "button", className: "note-help break", textContent: "?" });
      mark.dataset.note = name;
      mark.setAttribute("aria-label", `What should I know about ${year}?`);
      const left = Math.min(l + xaxis.d2p(year), box.clientWidth - 10); // never past the edge
      mark.style.cssText = `left: ${left}px; top: ${t}px; --height: ${h}px`;
      box.append(mark);
    }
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
  const yearlyTitle = (view, hasRest = false) => isPurpose(view.key)
    ? `${view.title}, ${yearRange(view)}`
    : `${view.name}${hasRest ? ` and all other ${view.whole}` : ""}, ${yearRange(view)}`;
  function yearlyKey(names, year) {
    return names.length > 1
      ? chartKey([`${names[0]}, ${year}`, "Other years", names[1]], [blues[4], blues[3], blues[0]])
      : chartKey([year, "Other years"], [blues[4], blues[0]]);
  }
  function drawYearly(i, view) {
    const { layers, names, isPercent } = yearlyLayers(asInFile(chosen.place), view);
    const unit = unitFor(layers);
    find("#yearly-title").textContent = yearlyTitle(view, names.length > 1);
    find("#yearly-unit").textContent = isPercent ? "" : unitWords(unit);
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
    markBreaks("yearly-chart", [view.key], [chosen.place], sidesOf(view.key));
  }

  // Nominal amounts grow also because prices rise, so Figure 7 gives the real change of the total
  function realChange(place, from, i) {
    const [before, now] = [totalOf(place, "income", from), totalOf(place, "income", i)];
    if (!isNominal() || before === null || now === null || from === i) return "";
    const change = growthInWords(100 * (now / inPricesOf(before, from, i) - 1));
    return " The table has the amounts as they were in each year, but prices also rose. " +
      `In prices of ${years[i]}, all revenue went from ` +
      `${money(inPricesOf(before, from, i))} in ${years[from]} to ${money(now)} in ${years[i]} ` +
      `(${change}).${changeNote(place, from, i)}`;
  }

  // The first year, the change, and the chosen year
  function changeTable(place, i) {
    const start = years.findIndex((_, k) =>
      totalOf(place, "income", k) !== null && totalOf(place, "spending", k) !== null);
    const from = Math.min(start, i);
    // Revenue can be left out in a year in which spending is right, and the other way around
    const why = whyNotCompared(place, from, i);
    const whySpending = whyNotCompared(place, from, i, "spending");
    const unit = unitFor(["income", "spending"].map((side) => asShown(totalOf(place, side, i), i)));
    // Such as 0.04, not 0.0369
    const inTable = (value) =>
      Math.abs(value) < 1 ? String(Number(value.toFixed(2))) : threeDigits(value);
    // Two rows are only apart since 2010, so their change starts there
    const ten = years.indexOf(2010);
    let startsLater = false;
    const row = (key) => {
      const isLater = from < ten && i > ten && amountOf(place, key, from) === null &&
        amountOf(place, key, ten) !== null;
      startsLater ||= isLater;
      const now = asShown(amountOf(place, key, i), i);
      const before = isLater
        ? asShown(amountOf(place, key, ten), ten) : asShown(amountOf(place, key, from), from);
      const write = (amount) => amount === null ? "n/a" : inTable(amount * unit.scale);
      // From almost nothing, a percentage would be huge and say little
      const isTooSmall = before === null || before <= 0 || write(before) === "0";
      const isBlocked = sideOf(key) === "spending" ? whySpending : why;
      const change = now === null || isTooSmall || from === i || isBlocked
        ? "n/a" : growthInWords(100 * (now / before - 1));
      const isTotal = numberOf.get(key).of === null;
      return `<tr class="${isTotal ? "total" : ""}${key === chosen.view ? " now" : ""}">
        <th scope="row">${numberOf.get(key).name}</th>
        <td>${isLater ? "2010: " : ""}${write(before)}</td>
        <td>${change}</td><td>${write(now)}</td></tr>`;
    };
    const html = ["income", ...incomeParts, "spending", ...spendingParts].map(row).join("");
    const theTwo = ["passed", "help"].map((key) => `"${numberOf.get(key).name}"`).join(" and ");
    const mixedNote = startsLater
      ? ` In the files of 2008 and 2009, ${theTwo} are not clearly apart, so these two start in 2010.`
      : from < ten && i <= ten
        ? ` In the files of 2008 and 2009, ${theTwo} are not clearly apart, so these two have no number then.`
        : "";
    // The places without spending can be others than those without revenue
    const inBoth = changeNote(place, from, i);
    const forSpending = changeNote(place, from, i, "spending");
    const hasSpending = [from, i].every((k) => totalOf(place, "spending", k) !== null);
    const spendingNote = why || from === i || inBoth || !forSpending || !hasSpending ? ""
      : ` Spending:${forSpending}`;
    const whyNote = why && !whySpending ? ` Revenue: ${why}` : ` ${why}`;
    return {
      title: from === i ? `Revenue and spending in ${years[i]}, the first year`
        : `Revenue and spending in ${years[from]} and ${years[i]}, and the change`,
      unit: unitWords(unit),
      note: `${isNominal() || from === end ? ""
        : `Prices were lower before ${lastYear}, so older amounts are raised. The amounts of ` +
          `${lastYear} stay the same.`}${why ? whyNote : realChange(place, from, i)}` +
        spendingNote + mixedNote,
      html: `<thead><tr><th scope="col"></th><th scope="col">${years[from]}</th>
        <th scope="col">Change</th><th scope="col">${years[i]}</th></tr></thead>
        <tbody>${html}</tbody>`,
    };
  }
  const growthInWords = (change) => {
    const rounded = Math.round(change);
    if (rounded === 0) return "0%";
    return `${rounded > 0 ? "+" : "\u2212"}${Math.abs(rounded).toLocaleString("en")}%`;
  };
  function drawChange(i) {
    const { title, unit, note, html } = changeTable(asInFile(chosen.place), i);
    find("#change-title").textContent = title;
    find("#change-unit").textContent = unit;
    find("#change-note").textContent = note.trim();
    find("#change").innerHTML = html;
  }

  // What was built and bought. For some years the files only give the total.
  const assetKeys = [
    "roads", "buildings", "machines", "land", "other_fixed_assets", "other_assets",
  ];
  for (const id of ["built", "left", "cash", "debts"]) {
    const { data } = chart(`${id}-chart`);
    find(`#${id}-key`).innerHTML =
      chartKey(data.map(({ name }) => name), data.map(({ marker }) => marker.color));
  }
  // For 2011 to 2013 an older version of the files divides capital spending, for most places. Only
  // this figure uses it.
  function assetOf(place, key, i) {
    const old = assetKeys.includes(key) && oldAssets?.[place.id]?.[key]?.[i - years.indexOf(2011)];
    return typeof old === "number" ? old : amountOf(place, key, i);
  }
  function drawBuilt(i) {
    const place = asInFile(chosen.place);
    if (!rows) return;
    const real = (key) => years.map((_, k) => asShown(assetOf(place, key, k), k));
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
    find("#built-unit").textContent = unitWords(unit);
    find("#built-explain").innerHTML = builtExplanation(place, i);
    Plotly.update(chart("built-chart"), {
      x: [...layers, unknown].map(() => years),
      y: [...layers, unknown].map((layer) => scaled(layer, unit)),
      hovertemplate: "%{y:,.3~r}",
    }, yearLabels());
    fitChart("built-chart");
    markBreaks("built-chart", [], [chosen.place], ["spending"]);

    const saved = ["left_before", "loans", "debt_repaid"].map(real);
    const savedUnit = unitFor(saved);
    find("#left-unit").textContent = unitWords(savedUnit);
    find("#left-explain").innerHTML = leftExplanation(place, i);
    Plotly.update(chart("left-chart"), {
      x: saved.map(() => years),
      y: saved.map((amounts) => scaled(amounts, savedUnit)),
      hovertemplate: "%{y:,.3~r}",
    }, yearLabels());
    fitChart("left-chart");
    markBreaks("left-chart", [], [chosen.place], ["left"]);
  }

  // These read the chosen year aloud. The amounts are those of the charts.
  // In a few words: the page does not show it, or the ministry has no numbers
  function noNumber(place, side, i) {
    const isLeftOut = problemOf(place, side, i).isAbout || whyNoSum(place, side, i);
    return !isLeftOut && whyNoBudget(place, side, i).replace(/<[^>]+>/g, "") ||
      `There is no number for ${governmentsIn(place)} in ${years[i]}.`;
  }
  const inYear = (i) => `In ${years[i]}`;
  const pricesNote = (i) =>
    i === end || isNominal() ? "" : ` All amounts are in prices of ${lastYear}.`;
  function builtExplanation(place, i) {
    const amount = amountOf(place, "capital", i);
    if (amount === null) return noNumber(place, "spending", i);
    const parts = assetKeys.map((key) => [key, assetOf(place, key, i)])
      .filter(([, amount]) => amount !== null);
    const start = `${inYear(i)}, the capital spending of ${governmentsIn(place)} was ` +
      `${money(asShown(amount, i))}.`;
    const beside = notesOf(place, ["spending"], i);
    const note = pricesNote(i) + withoutNote(place, "spending", i, notCounted) +
      (beside ? ` ${beside}` : "");
    if (parts.length === 0) return `${start} The ministry's file of that year does not say what ` +
      `kinds of assets it was for.${note}`;
    const [key, part] = highest(parts, ([, amount]) => amount);
    if (!(part > 0)) return start + note;
    const divided = sum(parts.map(([, amount]) => amount));
    const kind = numberOf.get(key).name.toLowerCase().replace(/, (\w+)$/, ", and $1");
    const largest = `the largest part was for ${kind}: ` +
      `${percent(outOf(part, divided))}.`;
    const isOld = years[i] >= 2011 && years[i] <= 2013
      ? " The division comes from an older, provisional version of the file." : "";
    return (divided > 0.995 * amount ? `${start} T${largest.slice(1)}`
      : `${start} The ministry's file gives the kind of asset for ` +
        `${percent(outOf(divided, amount))} of it. Of that, ${largest}`) + isOld + note;
  }
  function leftExplanation(place, i) {
    const [left, borrowed, repaid] = ["left_before", "loans", "debt_repaid"]
      .map((key) => asShown(amountOf(place, key, i), i));
    if (repaid === null) return noNumber(place, "income", i);
    const name = upperFirst(governmentsIn(place));
    const start = left === null
      ? `There is no number for the money that ${governmentsIn(place)} had left over from ` +
        `${years[i] - 1}.`
      : left === 0 ? `${name} had nothing left over from ${years[i] - 1}.`
        : left < 0 ? `${name} started ${years[i]} with a shortfall of ${money(-left)} from ` +
          `${years[i] - 1}.`
          : `${name} started ${years[i]} with ${money(left)} left over from ${years[i] - 1} (SiLPA).`;
    const they = isAlone(place) ? "it" : "they";
    const came = borrowed === null ? "" : borrowed === 0 ? "borrowed nothing"
      : `borrowed ${money(borrowed)}`;
    const went = repaid === 0 ? "repaid no loans"
      : `repaid ${money(repaid)} of loans, without the interest`;
    const unsure = borrowed === null ? " There is no number for new loans." : "";
    const note = notesOf(place, ["left"], i);
    return `${start} ${inYear(i)} ${they} ${[came, went].filter(Boolean).join(" and ")}.${unsure}` +
      pricesNote(i) + withoutNote(place, "left", i, notCounted) + (note ? ` ${note}` : "");
  }

  // Two places in numbers. A row that is not known in this year says which years have it.
  const rowsToCompare = [
    "income", "own", "central", "regions", "spending", "staff", "goods", "capital", "passed",
    "education", "health", "left_before",
  ];
  // Papua is a province and an island group, and Gorontalo a province and a kabupaten
  const nameInPair = (place) => {
    const hasTwin = [...kabupaten, ...islandList].some(({ name }) => name === place.name);
    return isSameName(place) ? `${place.name} (island group)`
      : provinces.includes(place) && hasTwin ? `${place.name} (province)` : place.name;
  };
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
      ${pair.map((place) => `<th scope="col">${nameInPair(place)}</th>`).join("")}</tr></thead>
      <tbody>${keys.map(row).join("")}</tbody>`;
  }

  // What the percentages in Figure 10 are of. A number that is not always there is the last row.
  function pairNote(measure) {
    const view = viewOf(measure);
    const last = rowsToCompare.includes(measure) || !view.isShare ? ""
      : view.isPart ? ` The last row is a percentage of all ${view.whole}.`
        : " The last row is compared with revenue.";
    return "Own-source revenue, central transfers, and money from other local governments: percentages of " +
      "all revenue. Personnel to health: percentages of all spending. The surplus carried over is " +
      `compared with revenue.${last}`;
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
        amount === null || start === -1 || k < start ||
          whyNotCompared(place, start, k, sideOf(measure) === "spending" ? "spending" : "income")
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
    const range = yearRange(viewOf(measure));
    return isInPercent(line) ? `${title}, ${range}`
      : `${name}, ${range}, in ${unit.name}, ${inPrices()}`;
  }

  // Reads one point of the line of the chosen place, so it is clear what the numbers mean
  function lineExplanation({ place, measure, mode, year }) {
    const view = viewOf(measure);
    const i = nearestKnown(view, years.indexOf(year));
    const values = lineOf(place, { measure, mode });
    const name = governmentsIn(place);
    if (values[i] === null) {
      const start = values.findIndex((value) => value !== null);
      const hasStart = mode === "growth" && start !== -1 && start < i;
      const isZero = mode === "growth" && amountOf(place, measure, i) === 0;
      return hasStart && whyNotCompared(place, start, i) ||
        (isZero ? `"${view.name}" of ${name} was Rp 0 in every year with data so far, so ` +
          "there is no change to show."
          : isDetail(measure) || measure === "result"
            ? whyMissing(place, measure, i).replace(/<[^>]+>/g, "")
            : noNumber(place, sideOf(measure) === "income" ? "income" : "spending", i));
    }
    const what = `"${view.name}"`;
    const first = years[values.findIndex((value) => value !== null)];
    if (mode === "growth") {
      if (years[i] === first) return `The line of ${name} starts in ${first}, at 0%.`;
      const size = percent(Math.abs(values[i]));
      const start = years.indexOf(first);
      const amount = (k) => moneyOf(amountOf(place, measure, k), k);
      return `${what} of ${name} was ${amount(start)} in ` +
        `${first} and ${amount(i)} in ${years[i]}, both ${inPrices()}. ` +
        (values[i] > highestGrowth
          ? "That is more than eleven times as much, so there is no percentage."
          : values[i] < -100 ? "It is below zero now, so there is no percentage."
            : `That is ${size} ${values[i] < 0 ? "less" : "more"}.`) +
        changeNote(place, start, i, sideOf(measure) === "spending" ? "spending" : "income");
    }
    if (mode === "total") {
      const span = first === years[i] ? `In ${first}` : `From ${first} to ${years[i]}`;
      return `${span}, ${what} of ${name} was ${money(values[i])} in ` +
        `total, ${inPrices()}. Years without a number are not in it.` +
        areaNote(place, years.indexOf(first), i);
    }
    const beside = notesOf(place, sidesOf(measure), i);
    const note = ruleNote(place, measure, i) + (beside ? ` ${beside}` : "") +
      withoutNote(place, measure === "left_before" ? "left" : sideOf(measure), i, notCounted);
    if (!view.isShare) {
      return `In ${years[i]}, ${what} of ${name} was ${money(values[i])}, ${inPrices()}.${note}`;
    }
    return (view.isPart
      ? `In ${years[i]}, ${what} was ${percentInText(values[i])} of all ${view.whole} of ${name}.`
      : `In ${years[i]}, ${what} of ${name} equalled ${percentInText(values[i])} of ` +
        `${itsOwn(place)} ${view.whole}.`) + note;
  }
  // Both lines in words. The same sentence, such as about a new rule, stands there once.
  function pairExplanation(line) {
    const texts = [line.place, line.other].map((place) => lineExplanation({ ...line, place }));
    const sentences = texts.flatMap((text) => text.split(/(?<=\.) (?=[A-Z"])/));
    const isLast = (text) => text.startsWith("Not included");
    return [...new Set(sentences)].sort((a, b) => isLast(a) - isLast(b)).join(" ");
  }

  // A sum over years in which the borders of a province changed
  function areaNote(place, from, i) {
    const border = borders.find(({ id }) => id === (place.of ?? place.id));
    if (!border || years[from] > border.until || years[i] <= border.until) return "";
    const { name } = homeOf(place);
    return border.isNew
      ? ` ${name} has its own provincial government in the data only since ${border.until + 1}. ` +
        "The years before are only its kabupaten and kota."
      : ` Until ${border.until} the provincial government of ${name} served a larger area.`;
  }

  // From almost nothing to a little is a growth of thousands of percent. The figure stops before
  // that, or all other points would look the same.
  const highestGrowth = 1000;

  function drawComparison(i) {
    const { measure, mode } = chosen;
    const line = { ...chosen, place: asInFile(chosen.place), other: asInFile(chosen.other) };
    const pair = [line.place, line.other];
    find("#compare").innerHTML = comparisonTable(pair, i, measure);
    find("#pair-title").textContent = `Both places in numbers, ${years[i]}`;
    find("#compare-note").textContent = pairNote(measure);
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
    find("#compare-key").innerHTML = chartKey(pair.map(nameInPair), [blues[4], blues[2]]);
    const top = Math.max(...lines.flat().map((value) => value ?? 0));
    const low = Math.min(...lines.flat().map((value) => value ?? 0));
    find("#compare-explain").innerHTML = pairExplanation(line) +
      (mode === "growth" && top > highestGrowth
        ? " The figure stops at 1,000%, so a line above that is not drawn." : "");
    const range = mode === "growth" && top > highestGrowth
      ? { "yaxis.range": [Math.min(low, 0) - 20, highestGrowth] } : { "yaxis.autorange": true };
    Plotly.update(chart("compare-chart"), {
      y: inPercent ? lines : lines.map((line) => scaled(line, unit)),
      name: pair.map(nameInPair),
      hovertemplate: mode === "growth" ? "%{y:+,.0f}%" : inPercent ? "%{y:,.1f}%" : "%{y:,.3~r}",
    }, { "yaxis.ticksuffix": inPercent ? "%" : "", ...range, ...yearLabels() });
    fitChart("compare-chart");
    markBreaks("compare-chart", [measure], [chosen.place, chosen.other], sidesOf(measure));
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
      numberColumn("own", "Own-source revenue (PAD)"),
      numberColumn("central", "Central transfers"),
      numberColumn("regions", "From other local gov."),
      numberColumn("staff", "Personnel"),
      numberColumn("goods", "Goods, services"),
      numberColumn("capital", "Capital spending"),
      numberColumn("passed", "Transfers to villages, others"),
      numberColumn("education", purpose("Education")),
      numberColumn("health", purpose("Health")),
      numberColumn("left_before", "SiLPA, compared with revenue"),
    ];
    // A row from Figure 4 gets its own column
    if (!list.some(({ key }) => key === chosen.view) &&
      !isNotTheirs(chosen.view, "kabupaten", years[i])) {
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
      ? "No place fits these filters."
      : `Showing ${found.length} of ${kabupaten.length}.`;
    find("#table-title").textContent = "The budget of every kabupaten and kota, " +
      `${chosen.year}${priceNote(i)}`;
    table.fill(found, columns, i, ["own", "central", "staff", "capital", "education", "income"]);
  }

  // --- All choices in one box ---

  // What a choice means stands in a small box beside it. Only its "?" opens the box: when the mouse
  // points at it, when the Tab key reaches it, or after a click or tap. After a click it stays open
  // until the next click, so it also works on a phone, where nothing can be pointed at.
  const choicesBox = find("#choices");
  const meaning = find("#choice-meaning");
  const searchBox = find("#choices-search");
  const isPhone = matchMedia("(max-width: 767px)");

  // Such as "until 2020", for a row that the files do not have in every year
  function yearsInShort(known) {
    if (known.length === 1) return `only ${known[0]}`;
    const [first, last] = [known[0], known.at(-1)];
    if (first > firstYear && last < lastYear) return `${first}-${last}`;
    return last < lastYear ? `until ${last}` : first > firstYear ? `from ${first}` : "";
  }

  // A sum, such as all own-source revenue, is the heading of its group. Other sums come first.
  function fillChoices() {
    const choice = ({ key, name, official, about, note, within, years: known }, kind = "") => {
      const words = `${name} ${official} ${about} ${note ?? ""} ${mainNumbers[key]?.long ?? ""}`
        .toLowerCase().replaceAll('"', "");
      return `
      <div class="choice"><button type="button" data-choice="${key}"
        class="${within ? "row-part" : kind}" data-words="${words}">
        <span>${key === "income" ? "All revenue: size of the budget" : name}</span>
        <small>${yearsInShort(known)}</small></button>
        <button type="button" class="choice-help" data-help="${key}"
          aria-label="What is ${name}?">?</button></div>`;
    };
    find("#choices-lists").innerHTML = columnsOfRows.map(({ part, also, title, total, note }) => {
      const members = numbers.filter((number) => [part, also].includes(number.part));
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

  function showMeaning(key) {
    const { name, official, about, note, source, years: known } = numberOf.get(key);
    const row = choicesBox.querySelector(`[data-choice="${key}"]`).parentElement;
    meaning.innerHTML = `<b>${name}</b>` +
      `${official.startsWith("(") ? "" : `<i>${official}</i>`}<p>${about}</p>` +
      `${note ? `<p>${note}</p>` : ""}` +
      `<p class="quiet">${[yearsInWords(known), source && `Source: ${source}.`].filter(Boolean).join(" ")}</p>`;
    markHelp(key);
    meaning.dataset.key = key;
    meaning.hidden = false;
    placeBeside(meaning, row);
  }
  // Beside the row when there is room, and else below or above it. Never outside the screen.
  function placeBeside(box, row) {
    const { left, right, top, bottom } = row.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = box;
    const edge = 8;
    const isBeside = right + edge + width < innerWidth || left - edge - width > 0;
    const x = !isBeside ? (innerWidth - width) / 2
      : right + edge + width < innerWidth ? right + edge : left - edge - width;
    const y = isBeside ? top - edge : bottom + edge + height < innerHeight ? bottom + 4 : top - height - 4;
    box.style.left = `${x}px`;
    box.style.top = `${Math.max(edge, Math.min(y, innerHeight - height - edge))}px`;
  }
  function hideMeaning() {
    markHelp("");
    meaning.hidden = true;
    meaning.dataset.key = "";
  }
  // The "?" whose box is open is dark
  function markHelp(key) {
    choicesBox.querySelectorAll("[data-help]").forEach((help) =>
      help.setAttribute("aria-expanded", help.dataset.help === key));
  }
  // Leaves only the rows with these words. A list without any of them says so.
  function searchChoices() {
    hideMeaning();
    const words = searchBox.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const button of choiceButtons) {
      button.parentElement.hidden = !words.every((word) => button.dataset.words.includes(word));
    }
    for (const list of choicesBox.querySelectorAll("details")) {
      const count = list.querySelectorAll(".choice:not([hidden])").length;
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
    choicesBox.showModal();
    now.focus({ preventScroll: true });
    now.scrollIntoView({ block: "nearest" });
  }
  find("#follow-view").addEventListener("click", openChoices);
  // One button goes down to the second half of the lists, and back up from there
  const lists = find("#choices-lists");
  const moreButton = find("#choices-more");
  lists.addEventListener("scroll", () =>
    moreButton.classList.toggle("is-down", lists.scrollTop > 40), { passive: true });
  moreButton.addEventListener("click", () => {
    if (moreButton.classList.contains("is-down")) lists.scrollTo({ top: 0 });
    else choicesBox.querySelectorAll("details")[4].scrollIntoView({ block: "start" });
  });
  find("#choices-close").addEventListener("click", () => choicesBox.close());
  searchBox.addEventListener("input", searchChoices);
  choicesBox.addEventListener("click", ({ target }) => {
    if (target === choicesBox) choicesBox.close(); // beside the box
    if (meaning.contains(target)) return;
    const help = target.closest("[data-help]");
    if (help) {
      const { key } = meaning.dataset;
      if (key === help.dataset.help) return hideMeaning();
      return showMeaning(help.dataset.help);
    }
    const button = target.closest("[data-choice]");
    if (!button) return hideMeaning();
    choicesBox.close();
    chooseView(button.dataset.choice);
  });
  find("#choices-lists").addEventListener("scroll", () => {
    if (!meaning.hidden) showMeaning(meaning.dataset.key); // stays beside its choice
  });
  choicesBox.addEventListener("close", hideMeaning);

  // --- The "?" beside a tax, a transfer, or a figure ---

  // Works like the "?" in the box with all choices: a click or tap opens it, and the next one closes it
  const noteBox = find("#note-box");
  function showNote(button) {
    const [id, side, i] = button.dataset.missing?.split(" ") ?? [];
    noteBox.innerHTML = id ? listOfMissing(byId.get(id), side, Number(i))
      : button.dataset.note.split(" ").map((name) => find(`#tax-notes [data-about="${name}"]`).innerHTML).join("");
    noteBox.scrollTop = 0;
    noteBox.hidden = false;
    markNote(button);
    placeBeside(noteBox, button);
  }
  function hideNote() {
    noteBox.hidden = true;
    markNote(null);
  }
  const markNote = (button) => findAll(".note-help, .opens-list").forEach((one) =>
    one.setAttribute("aria-expanded", one === button));
  document.addEventListener("click", ({ target }) => {
    const name = target.closest?.("[data-open-place]");
    if (name && byId.has(name.dataset.openPlace)) {
      hideNote();
      chosen.year = Number(name.dataset.year);
      return goTo(byId.get(name.dataset.openPlace));
    }
    if (noteBox.contains(target)) return;
    const button = target.closest?.(".note-help, .opens-list");
    if (!button || button.getAttribute("aria-expanded") === "true") return hideNote();
    showNote(button);
  });
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape") hideNote();
  });
  // The box moves along with its "?", and closes when that is out of sight
  document.addEventListener("scroll", () => {
    if (noteBox.hidden) return;
    const button = findAll(':is(.note-help, .opens-list)[aria-expanded="true"]')[0];
    if (!button) return hideNote(); // the figure was drawn again
    const { top, bottom } = button.getBoundingClientRect();
    if (top < 0 || bottom > innerHeight) hideNote();
    else placeBeside(noteBox, button);
  }, { passive: true });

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
    for (const button of findAll("[data-level]")) {
      button.disabled = isNotTheirs(view.key, button.dataset.level, chosen.year);
      button.title = button.disabled ? "These governments do not get this tax" : "";
    }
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
    islandList.map((place) => ({
      id: place.id, name: isSameName(place) ? `${place.name} (island group)` : place.name,
    })),
  );
  // Figure 11 can compare all of them too
  find("#measure").append(...[...choicesBox.querySelectorAll("details")].map((list) =>
    optionGroup(list.querySelector("h3").textContent,
      [...list.querySelectorAll("[data-choice]")].map(({ dataset: { choice } }) =>
        option(choice, viewOf(choice).name)))));
  hideBarAfter(find("#debts-chart")); // the last figure that follows the menus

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
    ask(question);
    if (needsMore.includes(question) && !more) {
      loadMore().then(() => asked === question && ask(question));
    }
  });
  function ask(question) {
    // The question before can have left the map in rupiah, or with the ten highest places
    const button = find(`[data-question="${question}"]`);
    const before = button.getBoundingClientRect().top;
    Object.assign(chosen, { unit: "percent", marks: false },
      question === "start" ? startState
        : needsMore.includes(question) && !more ? {} : questions[question]().show);
    draw({ hold: false });
    if (question !== "start") showAnswer(question);
    // A longer answer pushes the questions down. So scroll along, as far as the answer stays in sight.
    const moved = button.getBoundingClientRect().top - before;
    const room = find("#reading").getBoundingClientRect().top - 60;
    scrollBy({ top: Math.min(moved, Math.max(room, 0)), behavior: "instant" });
  }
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
  for (const id of [
    "yearly-chart", "built-chart", "left-chart", "cash-chart", "debts-chart",
  ]) {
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
    clean: "You can skip this. It needs the raw files from the ministry and from BPS, which are " +
      "not on GitHub, and the clean files are ready.",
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
    if (taskMenu.value !== "economy") address.task = taskMenu.value; // the menu of Figure 20
    return new URLSearchParams(address).toString();
  }
  function openFromAddress() {
    const address = new URLSearchParams(location.hash.slice(1));
    const year = Number(address.get("year"));
    const task = [...taskMenu.options].find(({ value }) => value === address.get("task"));
    taskMenu.value = task ? task.value : "economy";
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
    // The caption and the notes share their room, so there is no gap between them
    reserve("#map-words", menuViews.flatMap((view) => [lastPurpose, end].map((i) =>
      [explanationOf(view, country, i), mapNoteOf(view, country, i)])), (copy, [caption, note]) => {
      copy.querySelector("#explain").innerHTML = caption;
      copy.querySelector("#not-included").innerHTML = note;
    });
    reserve("#level-note", Object.values(levelNotes));
    reserveTitle("map-title", menuViews.map((view) => titleBy(view, end)));
    reserve("#built-explain", longNames.flatMap((place) =>
      [5, end].map((i) => builtExplanation(place, i))));
    reserve("#left-explain", longNames.map((place) => leftExplanation(place, end)));
    reserveTitle("ranking-title", menuViews.map(({ short }) => `${short}, ${lastYear}`));
    reserveTitle("tiny-title", menuViews.map((view) => `${view.title}, ${yearRange(view)}`));
    reserve("#change-note", [country, ...longNames].flatMap((place) =>
      [1, end].map((i) => changeTable(place, i).note)));
    reserveTitle("yearly-title", menuViews.map((view) => yearlyTitle(view)));
    const lines = menuViews.flatMap(({ key, isLevel }) =>
      (isLevel ? ["each"] : ["each", "total", "growth"]).map((mode) => ({ measure: key, mode })));
    reserveTitle("compare-title", lines.map((line) => lineTitle(line, billions)),
      lines.map(() => chartKey(longPair.map(({ name }) => name), blues)));
    reserve("#compare-explain", lines.map((line) =>
      pairExplanation({ ...line, place: longPair[0], other: longPair[1], year: lastYear })));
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

  const chartIds = [
    "yearly-chart", "built-chart", "left-chart", "compare-chart", "cash-chart",
    "debts-chart",
  ];
  turnYearLabels(chartIds);
  keepFitting(chartIds);
  onNewWidth(() => {
    reserveRoom();
    draw({ keepAnswer: true, hold: false });
  });

  // --- The rest of the numbers ---

  // The page starts with the groups of rows. Each other file comes once, when somebody needs it.
  const loading = {};
  function load(name, use, showError) {
    loading[name] ??= fetch(`/data/public/local-budgets/${name}.json`)
      .then((response) => response.ok ? response.json() : Promise.reject(response.status))
      .then((file) => {
        use(file);
        // These were made without the new numbers
        copies.clear();
        amountViews.clear();
        draw({ keepAnswer: true });
      })
      .catch(() => showError("This part did not load. Please open the page again."));
    return loading[name];
  }
  const loadRows = () =>
    load("rows", (file) => rows = file, (sorry) => find("#rows").textContent = sorry);
  // Without it, Figure 8 only stays grey for three years
  const loadAssets = () => load("assets", (file) => oldAssets = file, () => {});
  function loadMore() {
    return load("more", (file) => {
      more = file;
      gaps.push(...file.gaps);
    }, (sorry) => findAll(".more-note").forEach((note) => note.textContent = sorry));
  }
  // The seven functions join the numbers of `more`, so that has to be there first
  function loadFunctions() {
    return loadMore().then(() => load("functions", (file) => {
      for (const [id, kinds] of Object.entries(file.kinds)) {
        more.kinds[id] = Object.assign(more.kinds[id] ?? {}, kinds);
      }
      functions = file;
      gaps.push(...file.gaps);
    }, (sorry) => find("#split-other").textContent = sorry));
  }
  // Well before the figure is in sight, so nobody has to wait for it
  function whenNear(selector, loadIt) {
    new IntersectionObserver((changes, observer) => {
      if (!changes.some(({ isIntersecting }) => isIntersecting)) return;
      observer.disconnect();
      loadIt();
    }, { rootMargin: "1500px" }).observe(find(selector));
  }
  whenNear("#kinds", loadMore);
  whenNear("#split", loadFunctions);

  openFromAddress();
  reserveRoom();
  draw({ hold: false });
  // Once more when a font was late, because it changes how long the texts are
  if (document.fonts.status === "loading") document.fonts.ready.then(reserveRoom);
  loadRows().then(loadAssets);
});
