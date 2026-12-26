// Connects the maps, charts, tables, and controls of the forest page.
// forest-loss.qmd writes the data first: `years`, `places` (Indonesia and its provinces),
// `kabupaten`, `concessions`, and the colours.
//
// In order: places, numbers, the nine views, drawing, the sentence, questions, map, tiny maps,
// ranking, charts, concessions, table, controls, code, page address, room for text.
// Every click changes `chosen` and then calls draw(). What other dashboard pages need too comes
// from src/dashboard.js.

import {
  bold, chart, chartKey, codeNote, colourKey, colourMap, drawInTurn, fillPlaceMenus,
  fillRanking, find, findAll, fitChart, hideBarAfter, highest, islandNames, keepFitting,
  longestBar, makeDrawSoon, makeHoldPage, makeTable, makeTinyMaps, mapFiles, onClick,
  onNewWidth, onShapeClick, onSlide, openTemplate, option, optionGroup, outOf, percent,
  placeOptions, press, rankingHeading, rankingRow, readOutlines, relate, reserve, reserveTitle,
  runningTotal, saveInAddress, setUpCiting, setUpCode, setUpFilters, setUpMoreQuestions,
  setUpSharing, sum, turnYearLabels, wholeCountry, yearLabels, zoomTo,
} from "/src/dashboard.js";

window.addEventListener("load", () => {
  const [firstYear, lastYear] = [years[0], years.at(-1)];
  const end = years.length - 1;
  const lastPulp = years.indexOf(2024); // the pulpwood numbers stop here

  // --- Places ---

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

  const { byId, country, provinces, isKabupaten, provinceOf, oneStepBack, kabupatenOf } =
    relate(places, kabupaten);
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

  const hectares = (value) => {
    if (value >= 1e6) return `${(value / 1e6).toFixed(value < 1e7 ? 2 : 1)} million`;
    return Number(value.toPrecision(3)).toLocaleString("en");
  };
  // For narrow columns: 1.80m, 104k
  const inShort = (value) => {
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)}m`;
    return value >= 1e4 ? `${Number((value / 1000).toPrecision(3))}k` : hectares(value);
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
  // A small square in a colour, for a title that is also a colour key
  const swatch = (colour) => `<i class="swatch" style="background: ${colour}"></i>`;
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
      title: "Share of primary forest lost",
      isTotal: true,
      unit: "of its primary forest of 2001 was lost",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [10, "10"], [20, "20"], [40, "40% or more"]]),
      of: (place, i) => outOf(place.lost[i], place.start),
      rankingTitle: (i) => `Share of forest lost, ${sinceStart(i)}`,
      yearlyTitle: "Primary forest lost each year, as a share of the primary forest at the start " +
        "of 2001",
      yearlyDigits: ".2f",
      yearlySuffix: "%",
      yearly: (place) => [["Lost", place.loss.map((loss) => outOf(loss, place.start))]],
      explain: "Primary forest lost from 2001 to the end of the year you choose, as a share of " +
        "the primary forest at the start of 2001. ",
    },
    lost: {
      title: "Hectares of primary forest lost",
      isTotal: true,
      unit: "hectares of primary forest lost",
      write: hectares,
      writeShort: inShort,
      digits: ",.0f",
      colours: {
        province: [[0, "0"], [5e4, "50k"], [2e5, "200k"], [5e5, "500k"], [1e6, "1m or more"]],
        kabupaten: [[0, "0"], [1e3, "1k"], [1e4, "10k"], [5e4, "50k"], [1.5e5, "150k or more"]],
      },
      of: (place, i) => place.lost[i],
      rankingTitle: (i) => `Hectares lost, ${sinceStart(i)}`,
      yearlyTitle: "Primary forest lost each year, in hectares",
      yearly: (place) => {
        const pulp = place.pulp.map((number) => number ?? 0);
        const other = place.loss.map((loss, i) => Math.max(0, loss - place.palm[i] - pulp[i]));
        return [
          ["Industrial oil palm", place.palm],
          ["Pulpwood (until 2024)", pulp],
          ["Other or unknown (in 2025 also pulpwood)", other],
        ];
      },
      explain: "Hectares of primary forest lost from 2001 to the end of the year you choose. " +
        "Lost means that trees over 5 metres were removed and tree cover fell below 30%.",
    },
    left: {
      title: "Hectares of primary forest left",
      unit: "hectares of primary forest left",
      write: hectares,
      writeShort: inShort,
      digits: ",.0f",
      colours: {
        province: [[0, "0"], [5e5, "0.5m"], [2e6, "2m"], [5e6, "5m"], [7e6, "7m or more"]],
        kabupaten: [[0, "0"], [1e4, "10k"], [1e5, "100k"], [3e5, "300k"], [1e6, "1m or more"]],
      },
      of: (place, i) => Math.max(0, place.start - place.lost[i]),
      rankingTitle: (i) => `Hectares left, by ${years[i]}`,
      yearlyTitle: "Primary forest left at the end of each year, in hectares",
      yearly: (place) => [["Left", years.map((_, i) => views.left.of(place, i))]],
      explain: "Hectares of primary forest left at the end of the year you choose: the primary " +
        "forest at the start of 2001, minus all loss since then.",
    },
    pace: {
      title: "Change in the average yearly loss, in hectares",
      unit: "hectares a year, compared with the five years before",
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
      rankingTitle: (i) => `Change in average loss, by ${years[i]}`,
      tooltip: (place, i) =>
        `${whole(paceNow(place, i))} hectares lost a year from ${yearsNow(i)}<br>` +
        `${whole(paceBefore(place, i))} hectares lost a year from ${yearsBefore(i)}`,
      yearlyTitle: "Primary forest lost each year, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Lost", place.loss]],
      yearlyKey: (_, i) => ({
        names: [yearsNow(i), yearsBefore(i), "Other years"],
        colours: [barColours.chosen, barColours.before, barColours.other],
        colourOf(k) {
          if (k > i || k < i - 9) return barColours.other;
          return k > i - 5 ? barColours.chosen : barColours.before;
        },
      }),
      explain: (i) => `The average loss a year from ${yearsNow(i)}, compared with the average from ` +
        `${yearsBefore(i)}. \u22121,000 means that on average 1,000 hectares a year less were ` +
        `lost.${years[i - 9] < 2011 && years[i] >= 2011
          ? " The way of measuring changed in 2011, so read this with care." : ""}`,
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
      yearlyTitle: "Primary forest lost each year, in hectares",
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
          `${years[i]}. Darker means more recent. Grey places lost none. Some forest burned in ` +
          "late 2015 but was only seen, and counted, in 2016 (Gaveau et al., 2022).",
    },
    replaced: {
      title: "Share of the lost forest converted to industrial oil palm or pulpwood",
      isTotal: true,
      unit: "of the primary forest it lost was converted in the same year",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [15, "15"], [30, "30"], [50, "50% or more"]]),
      of: (place, i) => sum(partsReplaced(place, i).slice(0, 2)),
      lastKnown: lastPulp,
      tooltip: (place, i) => {
        const [palm, pulp, other] = partsReplaced(place, i).map(percent);
        return `Of the primary forest it lost:<br>${palm} was converted to industrial oil ` +
          `palm<br>${pulp} was converted to pulpwood<br>${other} is other or unknown`;
      },
      rankingTitle: (i) =>
        `${swatch(barColours.palm)}Oil palm, ${swatch(barColours.pulp)}pulpwood, ` +
        sinceStart(i, lastPulp),
      yearlyTitle: "Primary forest lost each year, in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => views.lost.yearly(place),
      flow: (place, k) => place.palm[k] + (place.pulp[k] ?? 0),
      isRate: true,
      flowTitle: "Converted to oil palm or pulpwood",
      sortBy: "palm", // the column of the table to sort by
      explain: "Primary forest that was cleared and converted to an industrial oil palm or " +
        "pulpwood plantation in the same calendar year, as a share of all primary forest lost.  " +
        "It stops in 2024, because the pulpwood data stops there. Forest converted in a later " +
        "year is not included.",
    },
    palm: {
      title: "Share of the lost forest converted to industrial oil palm",
      isTotal: true,
      unit: "of the primary forest it lost was converted to industrial oil palm",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [5, "5"], [10, "10"], [20, "20"], [30, "30% or more"]]),
      of: (place, i) => outOf(place.palmTotal[i], place.lost[i]),
      yearlyTitle: "Primary forest converted to industrial oil palm in the year it was cleared, " +
        "in hectares",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Industrial oil palm", place.palm]],
      barColour: barColours.palm,
      rankingTitle: (i) => `To industrial oil palm, ${sinceStart(i)}`,
      flow: (place, k) => place.palm[k],
      isRate: true, // Figure 4 shows which part of the lost forest it was
      flowTitle: "Converted to industrial oil palm",
      explain: "Primary forest that was cleared and converted to an industrial oil palm " +
        "plantation in the same calendar year, as a share of all primary forest lost.  " +
        "Independent smallholders are not included.",
    },
    pulp: {
      title: "Share of the lost forest converted to pulpwood",
      isTotal: true,
      unit: "of the primary forest it lost was converted to pulpwood",
      write: percent,
      suffix: "%",
      digits: ".1f",
      colours: forBoth([[0, "0"], [1, "1"], [5, "5"], [10, "10"], [20, "20% or more"]]),
      of: (place, i) => partsReplaced(place, i)[1],
      lastKnown: lastPulp,
      yearlyTitle: "Primary forest converted to pulpwood each year, in hectares (until 2024)",
      yearlyDigits: ",.0f",
      yearly: (place) => [["Pulpwood", place.pulp]],
      barColour: barColours.pulp,
      rankingTitle: (i) => `To pulpwood, ${sinceStart(i, lastPulp)}`,
      flow: (place, k) => place.pulp[k] ?? 0,
      isRate: true,
      flowTitle: "Converted to pulpwood",
      explain: "Primary forest that was cleared and converted to a pulpwood plantation, as a " +
        "share of all primary forest lost, until 2024.  Pulpwood is trees, mostly acacia, grown " +
        "to make pulp for paper, cardboard, and textiles.",
    },
    co2: {
      title: "Emissions from industrial oil palm, in million tonnes of CO2-equivalent",
      isTotal: true,
      unit: "million tonnes of CO2-equivalent",
      write: tonnes,
      digits: ",.1f",
      chartScale: 1e-6, // the charts show million tonnes
      colours: {
        province: [[0, "0"], [1e7, "10"], [1e8, "100"], [3e8, "300"], [7e8, "700 or more"]],
        kabupaten: [[0, "0"], [1e5, "0.1"], [1e6, "1"], [1e7, "10"], [5e7, "50 or more"]],
      },
      of: (place, i) => place.clearingTotal[i] + place.peatTotal[i],
      yearlyTitle: "Emissions from industrial oil palm each year, in million tonnes of " +
        "CO2-equivalent",
      rankingTitle: (i) => `Million tonnes CO2-eq, ${sinceStart(i)}`,
      yearly: (place) => {
        const layers = [
          ["Clearing land", place.clearing],
          ["Drained peat (0 before 2004)", place.peat],
        ];
        if (place.fires) layers.push(["Peat fires (2015 to 2024)", place.fires]);
        const inMillions = (numbers) => numbers.map((number) => (number ?? 0) / 1e6);
        return layers.map(([name, numbers]) => [name, inMillions(numbers)]);
      },
      flow: (place, k) => place.clearing[k] + place.peat[k],
      flowTitle: "Share of each place in these emissions",
      totalName: "Million tonnes CO2-eq",
      writeTotal: tonnes,
      explain: "Trase's estimate of greenhouse gases from industrial oil palm plantations since " +
        "2001. It adds up clearing land, and drained peat soil that breaks down. It is a gross " +
        "number: what new palms take up is not subtracted. Peat fires are not included.",
    },
  };

  // Which of the five blues a value gets, from 1 to 5. It is 0, or grey, below the first limit.
  const blueOf = (view, value, level) =>
    view.colours[level].filter(([limit]) => value >= limit).length;
  // What the number is, with the number of the chosen place as the example
  function explanation({ explain, suffix, of }, i, place = chosen.place) {
    const text = (typeof explain === "function" ? explain(i) : explain)
      .replace(/ {2,}/g, " ").trim();
    const value = of(place, i);
    if (suffix !== "%" || !(value > 0)) return text;
    const exact = percent(value);
    return `${text} ${exact} means ${exact.replace("%", "")} of every 100 hectares.`;
  }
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
    drawSoon("#copy", code.update);
    saveInAddress(addressOf(chosen), startAddress);
    if (hold) keepInPlace();
  }

  // The figure in the middle of the screen stays where it is, also when a text gets longer
  const holdPage = makeHoldPage([
    "#map", "#ranking", ".tiny-maps", "#periods", "#yearly-chart", "#concessions-map",
    "#concessions", "#concessions-yearly", "#compare", "#compare-chart", ".table-box", "#dots",
  ]);
  const drawSoon = makeDrawSoon(holdPage);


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
      return `The map of primary forest in 2000 shows less than 1 hectare in ${name}.`;
    }
    const isAboutLoss = !["co2", "left", "pace"].includes(view);
    if (isAboutLoss && place.lost[i] === 0) {
      return `${inPeriodTo(years[i])}, no loss of primary forest was detected in ${name}. ` +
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
        `<b>${inWords(percent(outOf(lost[i], start)))}</b> of the primary forest it had at the ` +
        `start of 2001.${thisYear}`;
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
      const late = years[worst] === 2016
        ? " A part of this can be forest that burned in late 2015 but was only seen in 2016." : "";
      return `${inPeriodTo(years[i])}, ${name} lost the most primary forest in ` +
        `<b>${years[worst]}</b>: <b>${hectares(loss[worst])} hectares</b>. That is ${share} of ` +
        `the ${hectares(lost[i])} hectares it lost in all those years together.${late}`;
    },
    replaced(place, i, name) {
      const last = Math.min(i, lastPulp);
      const [palm, pulp, other] = partsReplaced(place, i).map((part) => inWords(percent(part)));
      const period = inPeriodTo(years[last]);
      if (place.lost[last] === 0) return `${period}, ${name} lost no primary forest.`;
      return `${period}, ${name} lost ${hectares(place.lost[last])} hectares of primary ` +
        `forest. Of this, <b>${palm}</b> was converted to industrial oil palm and <b>${pulp}</b> ` +
        "to pulpwood plantations, in the same year it was cleared. For the other " +
        `<b>${other}</b>, the data does not say what happened.`;
    },
    palm: (place, i, name) => converted("industrial oil palm", place.palmTotal[i], place, i, name),
    pulp(place, i, name) {
      const last = Math.min(i, lastPulp);
      return converted("pulpwood", place.pulpTotal[last], place, last, name);
    },
    co2(place, i, name) {
      const [clearing, peat] = [place.clearingTotal[i], place.peatTotal[i]];
      const period = inPeriodTo(years[i]).replace(/^./, (letter) => letter.toLowerCase());
      if (clearing + peat === 0) {
        return "Trase counts no emissions from clearing land or drained peat for industrial oil " +
          `palm in ${name} ${period}.`;
      }
      const sources = clearing === 0 || peat === 0
        ? `All of it is from ${peat === 0 ? "clearing land" : "drained peat soil"}.`
        : `Of that, ${inWords(tonnes(clearing))} million is from clearing land and ` +
          `${inWords(tonnes(peat))} million from drained peat soil.`;
      return `By the numbers of Trase, industrial oil palm in ${name} gave ` +
        `<b>${inWords(tonnes(clearing + peat))} million tonnes</b> of CO2-equivalent ${period}, ` +
        `without peat fires. ${sources}`;
    },
  };

  function converted(what, area, { lost }, i, name) {
    const loss = `${inPeriodTo(years[i])}, ${name} lost ${hectares(lost[i])} hectares of ` +
      "primary forest. ";
    if (area === 0) {
      return `${loss}In this data, none of it was converted to ${what} in the year it was cleared.`;
    }
    return `${loss}Of this, <b>${hectares(area)} hectares</b>, or ` +
      `<b>${inWords(percent(outOf(area, lost[i])))}</b>, was converted to ${what} in the same ` +
      "year it was cleared.";
  }


  // --- Questions ---

  // For each question: what the page should show, and the answer in words, with the most
  // important ones in bold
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
        answer: `${bold(year)}: ${bold(`${hectares(country.loss[i])} hectares`)} in Indonesia. ` +
          (year === 2016 ? "This includes forest that burned in late 2015 but was only seen on " +
            "satellite images in 2016, because of clouds (Gaveau et al., 2022). " : "") +
          `${hectares(top.loss[i])} hectares (${share}) were in ${bold(top.name)}.`,
      };
    },
    slowing() {
      const [before, now] = [paceBefore(country, end), paceNow(country, end)];
      const lowest = country.loss.indexOf(Math.min(...country.loss));
      const lossIn = (year) => country.loss[years.indexOf(year)];
      const without2016 = sum([2017, 2018, 2019, 2020].map(lossIn)) / 4;
      const later = country.loss.slice(lowest + 1);
      const since = later.length < 2 ? "" : ` The lowest year was ${years[lowest]}, with ` +
        `${bold(hectares(country.loss[lowest]))}. All later years were higher: between ` +
        `${bold(hectares(Math.min(...later)))} and ${bold(hectares(Math.max(...later)))}.`;
      return {
        show: { place: country, year: lastYear, view: "pace", level: "kabupaten" },
        answer: `Compared with the five years before, ${bold(now < before ? "yes" : "no")}: on ` +
          `average, Indonesia lost ${bold(hectares(before))} hectares a year from ` +
          `${yearsBefore(end)}, and ${bold(hectares(now))} from ` +
          `${yearsNow(end)}.${now < before ? since : ""} The first average includes forest that ` +
          "burned in late 2015 but was counted in 2016. Without 2016 it is " +
          `${bold(hectares(without2016))}.`,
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
        answer: `Of the primary forest lost from 2001 to 2024, ${bold(percent(palm))} was ` +
          `converted to industrial oil palm and ${bold(percent(pulp))} to pulpwood in the same ` +
          `year. For the other ${bold(percent(100 - palm - pulp))}, this data does not say what ` +
          "happened. Smallholder oil palm is in that part: it was 7% of the loss from 2001 to " +
          "2019 in Gaveau et al. (2022).",
      };
    },
    where() {
      const sorted = [...kabupaten].sort((a, b) => b.lost[end] - a.lost[end]);
      const totals = runningTotal(sorted.map((place) => place.lost[end]));
      const count = totals.findIndex((total) => total >= totals.at(-1) / 2) + 1;
      const some = kabupaten.filter((place) => place.start >= 1 && place.lost[end] > 0).length;
      const none = kabupaten.filter((place) => place.start < 1).length;
      return {
        show: { place: country, year: lastYear, view: "lost", level: "kabupaten" },
        answer: `Half of the loss from ${firstYear} to ${lastYear} was in ${bold(count)} of the ` +
          `${kabupaten.length} kabupaten and kota. ${bold(some)} lost some primary forest, and ` +
          `${none} had less than 1 hectare to begin with. ${bold(sorted[0].name)} lost the most: ` +
          `${bold(hectares(sorted[0].lost[end]))} hectares.`,
      };
    },
    palm() {
      const area = (period) => inPeriod(country, period, views.palm.flow);
      const share = (period) => outOf(area(period), inPeriod(country, period));
      const [before, now] = [periods[1], periods.at(-1)];
      const [lessLand, lessShare] = [area(now) < area(before), share(now) < share(before)];
      const result = lessLand === lessShare
        ? `${bold(lessLand ? "Yes" : "No")}, in hectares and as a share`
        : `${bold(lessLand ? "Yes" : "No")} in hectares, but ${lessShare ? "yes" : "no"} as a ` +
          "share";
      return {
        show: { place: country, year: lastYear, view: "palm", level: "kabupaten" },
        answer: `${result}. From ${before.join(" to ")}, ${bold(hectares(area(before)))} ` +
          "hectares were converted to industrial oil palm in the year they were cleared: " +
          `${bold(percent(share(before)))} of the loss. From ${now.join(" to ")} it was ` +
          `${bold(hectares(area(now)))} hectares, or ${bold(percent(share(now)))}.`,
      };
    },
    peat() {
      const millions = (number) => bold(`${tonnes(number)} million`);
      const firstPeat = country.peat.findIndex((number) => number > 0);
      const highest = country.clearing.indexOf(Math.max(...country.clearing));
      return {
        show: { place: country, year: lastYear, view: "co2", level: "kabupaten" },
        answer: `Trase estimates ${millions(country.peat[end])} tonnes of CO2-equivalent in ` +
          `${lastYear}, and ${millions(country.peat[firstPeat])} in ${years[firstPeat]}. It ` +
          "counts the same 90 tonnes a year for each hectare of industrial oil palm on peat in " +
          `its data. So this only follows the area: about ${hectares(country.peat[end] / 90)} ` +
          `hectares in ${lastYear}. Palms planted in the last three years are probably not in ` +
          `it. Clearing land gave ${millions(country.clearing[end])} tonnes in ${lastYear}, and ` +
          `${millions(country.clearing[highest])} in ${years[highest]}, the highest year.`,
      };
    },
    moved() {
      const [first, middle, last] = [periods[0], periods[2], periods.at(-1)];
      const lossIn = (name, period) =>
        inPeriod(islands.find((island) => island.name === name), period);
      const aYear = (name, period) => bold(hectares(lossIn(name, period) / 5));
      return {
        show: { place: country, year: lastYear, view: "lost", level: "province" },
        answer: `In Sumatera it fell from ${aYear("Sumatera", first)} hectares a year in ` +
          `${first.join(" to ")} to ${aYear("Sumatera", last)} in ${last.join(" to ")}. In ` +
          `Kalimantan it rose from ${aYear("Kalimantan", first)} to ` +
          `${aYear("Kalimantan", middle)} in ${middle.join(" to ")}, and was ` +
          `${aYear("Kalimantan", last)} in ${last.join(" to ")}. In Papua it was ` +
          `${aYear("Papua", first)} in the first period and ${aYear("Papua", last)} in the last. ` +
          "The way of measuring changed in 2011, so compare with care.",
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


  // --- Map ---

  const map = chart("map");
  const equator = structuredClone([map.layout.annotations].flat()); // the word beside the line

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

  function drawMap(i, view) {
    const { place: chosenPlace, level } = chosen;
    const { areas, box, isZoomed } = mapArea();
    drawInTurn(map, async () => {
      await colourMap(map, {
        file: mapFiles[level], areas, box,
        blueOf: (place) => blueOf(view, view.of(place, i), level),
        textOf: (place) => `<b>${place.name}</b><br>${tooltipOf(view, place, i)}`,
        isChosen: (place) => place === chosenPlace,
        hasBorders: level === "province" || isZoomed,
        annotations: isZoomed ? [] : equator,
      });
      if (outlines[level]) return;
      outlines[level] = readOutlines(mapFiles[level]);
      drawTinyMaps(views[chosen.view]);
    });

    find("#map-title").textContent = titleBy(view, i);
    find("#back").hidden = !isZoomed;
    find("#back").textContent = `← All of ${oneStepBack(chosenPlace).name}`;
    find("#key").innerHTML = colourKey(view.colours[level], blues);
  }


  // --- Tiny maps ---

  // plotly keeps the map files it has read, so the small maps use the file of the large map.
  // Every area is kept twice: exact, for a province that fills the small map, and with few
  // points, for all of Indonesia.
  const outlines = {};

  const tinyTitle = (view, name) => view.isTotal
    ? `Each map adds up all years since 2001. The number is for ${name}.`
    : `The number under each map is for ${name}, by the end of that year.`;
  const tinyMaps = makeTinyMaps();
  function drawTinyMaps(view) {
    const { name } = chosen.place;
    find("#tiny-title").textContent = tinyTitle(view, name);
    tinyMaps.write((i) => {
      if (i < (view.first ?? 0)) return { text: `${years[i]}: not enough years of data yet` };
      const number = view.of(chosen.place, i);
      const value = view.write(number);
      return {
        number: view.writeShort?.(number) ?? value,
        text: `${years[i]}, ${name}: ${value} ${view.unit}`,
      };
    });

    const { level } = chosen;
    if (!outlines[level]) return; // the large map is still reading the file
    const { areas, box, isZoomed } = mapArea();
    tinyMaps.colour({
      key: [chosen.view, level], areas, box,
      detail: isZoomed ? "exact" : "simple",
      hasBorders: isZoomed || level === "province",
      outlines: outlines[level],
      colours: [grey, ...blues],
      colourAt: (place, i) =>
        i < (view.first ?? 0) ? 0 : blueOf(view, view.of(place, i), level),
    });
  }


  // --- Ranking ---

  const tooSmall = 1000; // hectares lost. Below this, a share says very little
  const longestList = 100;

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
    const longest = longestBar(view.title, compared, years, view.of);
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
      const count = big.length > top.length ? `Top ${top.length} of ` +
        `${big.length}` : "All " +
        `${top.length}`;
      content.push(rankingHeading(`${count} that lost over 1,000 hectares`), list(top));
    } else {
      content.push(rankingHeading(province.name, view.write(view.of(province, i))), list(members));
    }

    const box = find("#ranking");
    find("#ranking-title").innerHTML = view.rankingTitle?.(i) ?? titleBy(view, i);
    fillRanking(box, content);
  }


  // --- Charts ---

  // From the bottom up: oil palm, pulpwood, and other. For CO2: clearing, drained peat, fires.
  const layerColours = [barColours.palm, barColours.pulp, barColours.other];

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

  const flowTitleOf = (view) => view.flowTitle ?? "Share of each place in the loss";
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
    ["share", "Share of primary forest lost"],
    ["lost", "Hectares lost"],
    ["left", "Hectares left"],
    ["palm", "Lost forest converted to industrial oil palm"],
    ["pulp", "Lost forest converted to pulpwood (until 2024)"],
    ["co2", "Emissions from industrial oil palm, million tonnes CO2-eq"],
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
    const paceLabel = "Change in the average yearly loss, in hectares";
    return `
      <thead><tr>
        <th scope="col">By the end of ${years[i]}</th>
        ${pair.map((place) => `<th scope="col">${place.name}</th>`).join("")}
      </tr></thead>
      <tbody>
        ${rowsToCompare.slice(0, 1).map(viewRow).join("")}
        ${row("Hectares of primary forest at the start of 2001", (place) => hectares(place.start))}
        ${rowsToCompare.slice(1).map(viewRow).join("")}
        ${viewRow(["worst", "Year with the most loss"])}
        ${row(paceLabel, (place) => writePace(place, pace), marked.includes("pace"))}
      </tbody>`;
  }

  // What Figure 10 can compare.
  // of:     the amount of one year
  // outOf:  what it is a percentage of: the forest of 2001, or the forest lost in the same years
  // became: what the lost forest was converted to
  // growth: what becomes more or less, for the title
  const measures = {
    share: {
      name: "Share of primary forest " +
        "lost", unit: "%", growth: "forest " +
        "loss", of: lossOf, outOf: "start",
    },
    lost: { name: "Hectares of primary forest lost", growth: "forest loss", of: lossOf },
    left: { name: "Hectares of primary forest left", of: views.left.of, isLevel: true },
    replaced: {
      name: "Lost forest converted to industrial oil palm or pulpwood", unit: "%",
      growth: "conversion to oil palm and pulpwood", became: "industrial oil palm or pulpwood",
      of: views.replaced.flow, outOf: "loss", last: lastPulp,
    },
    palm: {
      name: "Lost forest converted to industrial oil palm", unit: "%",
      growth: "conversion to industrial oil " +
        "palm", became: "industrial oil " +
        "palm", of: views.palm.flow, outOf: "loss",
    },
    pulp: {
      name: "Lost forest converted to pulpwood", unit: "%", growth: "conversion to pulpwood",
      became: "pulpwood", of: views.pulp.flow, outOf: "loss", last: lastPulp,
    },
    co2: {
      name: "Emissions from industrial oil palm", unit: "million tonnes CO2-eq",
      growth: "emission from industrial oil palm",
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
    if (mode === "growth") return `Change in the average yearly ${growth}, against the five ` +
      "years before";
    const title = `${name} ${mode === "total" ? "since 2001" : "each year"}`;
    return measure === "co2" ? `${title}, ${unit}` : title;
  }

  // Reads one point of the line of the chosen place, so it is clear what the numbers mean
  function lineExplanation({ place, measure, mode, year }) {
    const { became, isLevel, last = end } = measures[measure];
    const { name } = place;
    const i = Math.min(years.indexOf(year), last);
    const values = lineOf(place, { measure, mode });
    if (mode === "growth") return growthExplanation(values, i, name, measure);
    if (isLevel) {
      return `At the end of ${years[i]}, ${name} still had ${hectares(values[i])} hectares of ` +
        "primary forest. Higher means more forest left.";
    }
    const isTotal = mode === "total" && i > 0;
    const period = isTotal ? `from 2001 to ${years[i]}` : `in ${years[i]}`;
    if (values[i] === null) return `${name} lost no primary forest ${period}.`;
    if (became) {
      return `Of the primary forest that ${name} lost ${period}, ${percent(values[i])} was ` +
        `converted to ${became} in the year it was cleared. ` + (values[i] > 100
        ? "This is over 100% because the two maps do not fit exactly in this year."
        : "Higher means a larger share of the loss, not more hectares.");
    }
    const amount = {
      share: `${name} lost ${percent(values[i])} of the primary forest it had in 2001`,
      lost: `${name} lost ${hectares(values[i])} hectares of primary forest`,
      co2: `industrial oil palm in ${name} gave ${tonnes(values[i] * 1e6)} million tonnes of ` +
        "CO2-equivalent, by the estimate of Trase",
    }[measure];
    const howToRead = mode === "total"
      ? "Each year is added to the years before, so the line never goes down."
      : `Higher means that ${measure === "co2" ? "more was emitted" : "more was lost"} in that ` +
        "year.";
    return `${period[0].toUpperCase()}${period.slice(1)}, ${amount}. ${howToRead}`;
  }

  function growthExplanation(values, chosenYear, name, measure) {
    const what = `average yearly ${measures[measure].growth}`;
    const i = Math.max(chosenYear, firstPace);
    const [now, before] = [yearsNow(i), yearsBefore(i)];
    if (values[i] === null) {
      return `From ${before}, the ${what} in ${name} was less than 1 ` +
        `${measure === "co2" ? "tonne" : "hectare"}, which is too little to compare ${now} with.`;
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

  find("#concessions-key").innerHTML = colourKey(concessionColours, blues);

  // A province has the concessions that lie mostly in it, a kabupaten all that have land there
  const concessionsOf = (place) => concessions.filter((concession) =>
    place === country || concession.province === place.id ||
    concession.kabupaten.includes(place.id));

  const lastSpan = concessionYears.at(-1);
  const spanName = (span) => span === "all" ? `${concessionYears[0]} to ${lastSpan}` : span;
  const concessionsTitle = (span) => `Hectares converted to pulpwood, ${spanName(span)}`;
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
    const what = "of primary forest there were cleared and converted to pulpwood";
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
      return `${when}, no primary forest was converted to pulpwood in a concession in ` +
        `${place.name}, according to this data.`;
    }
    const top = highest(members, inSpan);
    if (isKabupaten(place)) {
      const some = members.filter((item) => inSpan(item) > 0).length;
      return `${when}, primary forest was cleared and converted to pulpwood in ${some} ` +
        `${some === 1 ? "concession" : "concessions"} with land in ${place.name}. The numbers ` +
        `are for the whole of each concession, also for land outside ${place.name}.`;
    }
    return `${when}, <b>${hectares(total)} hectares</b> of primary forest inside concessions in ` +
      `${place.name} were cleared and converted to pulpwood. The most was in the ` +
      `concession of ${escaped(top.name)}: ${hectares(inSpan(top))} hectares, or ` +
      `${percent(outOf(inSpan(top), total))}.`;
  }
  const escaped = (text) => text.replace("&", "&amp;");

  const showsAllConcessions = () => provinceOf(chosen.place) === country && !chosen.concession;

  function describeConcessionsMap() {
    const { place, concession } = chosen;
    const isWhole = showsAllConcessions();
    find("#concessions-map-title").textContent = isWhole
      ? "Each circle is one concession. Larger means more primary forest converted to pulpwood."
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
      `Hectares converted to pulpwood each year: ${concession?.name ?? "all these concessions"}`;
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
    { key: "start", title: "Primary forest in 2001, " +
      "ha", of: (place) => place.start, write: hectares },
    numberColumn("lost", "Lost, ha"),
    numberColumn("left", "Left, ha"),
    numberColumn("palm", "To oil palm, % of loss"),
    numberColumn("pulp", "To pulpwood, % of loss (until 2024)"),
    numberColumn("co2", "CO2-eq, million t"),
    {
      ...numberColumn("pace", "Change in average loss, ha a year"),
      write: (value, i) => i < firstPace ? "n/a" : plusOrMinus(value),
    },
    numberColumn("worst", "Year with most loss"),
  ];
  const sorting = { key: "share", down: true };
  const table = makeTable({
    sorting, redraw: () => drawTable(), choose: (place) => choosePlace(place),
    isChosen: (place) => place === chosen.place,
  });

  find("#where").append(
    option("ID", "All of Indonesia"),
    optionGroup("Islands", islandNames.map((name) => option(name, name))),
    optionGroup("Provinces", placeOptions(provinces)),
  );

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
    const found = table.sort(passFilters(i), columns, i);
    const period = chosen.year === firstYear
      ? `Losses are for ${firstYear}.`
      : `Losses are added up from ${firstYear} to ${chosen.year}.`;
    find("#found").textContent = found.length === 0
      ? "Nothing fits these filters."
      : `Showing ${found.length} of ${kabupaten.length} kabupaten and kota. ${period}`;
    table.fill(found, columns, i, ["share", "lost", "left", "palm", "pulp"]);
    drawDots(i, found);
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
  const putFirst =
    fillPlaceMenus(["#follow-place", "#compare-place", "#other"], provinces, kabupatenOf);
  find("#measure").append(...Object.entries(measures).map(([key, { name, unit }]) =>
    option(key, unit ? `${name} (${unit})` : name)));
  function drawFollow() {
    const first = views[chosen.view].first ?? 0;
    find("#follow-view").value = chosen.view;
    putFirst(provinceOf(chosen.place).id);
    find("#follow-place").value = chosen.place.id;
    find("#follow-year").replaceChildren(
      ...years.slice(first).reverse().map((year) => option(year, year)));
    find("#follow-year").value = chosen.year;
  }
  find("#follow-view").addEventListener("change", ({ target }) => chooseView(target.value));
  find("#follow-year").addEventListener("change", ({ target }) => chooseYear(target.value));
  for (const menu of ["#follow-place", "#compare-place"]) {
    find(menu).addEventListener("change", ({ target }) => choosePlace(byId.get(target.value)));
  }

  hideBarAfter(find("#dots").closest(".section"));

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

  onClick("question", (question) => {
    Object.assign(chosen, question === "start" ? startState : questions[question]().show);
    draw({ hold: false });
    if (question !== "start") showAnswer(question);
  });
  setUpMoreQuestions();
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

  onShapeClick(find("#map"), ".choroplethlocation", ({ loc }) => {
    const place = byId.get(loc);
    // On a phone, 514 shapes are too small to tap. The first tap opens the province.
    const isTooFine =
      isKabupaten(place) && provinceOf(chosen.place) === country && map.clientWidth < 700;
    choosePlace(isTooFine ? provinceOf(place) : place);
  });
  find("#back").addEventListener("click", () => {
    chosen.place = oneStepBack(chosen.place);
    draw();
  });
  onShapeClick(find("#concessions-map"), ".choroplethlocation, .point", ({ loc, i }) => {
    const circles = chart("concessions-map").data.at(-1);
    // An area knows its id, and a circle only its number in the list
    const concession = concessionById.get(loc ?? circles.ids[i]);
    if (concession) chooseConcession(concession);
  });
  find("#concessions-back").addEventListener("click", () => {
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

  onSlide(find("#year"), (year) => {
    chosen.year = year;
    find("#year-now").textContent = year;
  }, draw);
  setUpFilters(filters, drawTable);


  // --- Code to copy ---

  // What the lines that start with "my_" get
  function codeSettings() {
    const { place, other, measure, mode, year, view, level, span } = chosen;
    const [first, last] = span === "all" ? [concessionYears[0], lastSpan] : [span, span];
    return {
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
  }

  // The same in words, for the sentence above the code
  const codeWords = ({ place, other, measure, mode, year, view, level, span } = chosen) => ({
    clean: "You can skip this. It needs the raw files from Trase, and the clean files are ready.",
    place: place.name, other: `compared with ${other.name}`,
    measure: `"${lineTitle({ measure, mode })}"`, year, view: `"${views[view].title}"`,
    level: level === "province" ? "provinces" : "kabupaten and kota", first: spanName(span),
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
  function addressOf({ place, other, measure, mode, year, view, level, concession, span }) {
    const address = { place: place.id, with: other.id, year, show: view, map: level };
    if (concession) address.concession = concession.id;
    if (span !== "all") address.span = span;
    const start = compareAtStart(view);
    if (measure !== start.measure || mode !== start.mode) address.line = `${measure}-${mode}`;
    return new URLSearchParams(address).toString();
  }

  function openFromAddress() {
    const address = new URLSearchParams(location.hash.slice(1));
    const year = Number(address.get("year"));
    // What the address does not say is as on the first visit, so the Back button works
    chosen.place = byId.get(address.get("place")) ?? startState.place;
    chosen.other = byId.get(address.get("with")) ?? startState.other;
    chosen.year = years.includes(year) ? year : startState.year;
    chosen.view = Object.hasOwn(views, address.get("show")) ? address.get("show") : startState.view;
    const isProvince = address.get("map") === "province" && !isKabupaten(chosen.place);
    chosen.level = isProvince ? "province" : "kabupaten";
    chosen.concession = concessionById.get(address.get("concession")) ?? null;
    const span = Number(address.get("span"));
    chosen.span = concessionYears.includes(span) ? span : "all";
    const [measure, mode] = address.get("line")?.split("-") ?? [];
    Object.assign(chosen, compareAtStart(chosen.view));
    if (Object.hasOwn(measures, measure) && ["each", "total", "growth"].includes(mode)) {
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

  // The longest texts each box can show
  const longestFirst = (textOf) =>
    [...kabupaten].sort((a, b) => textOf(b).length - textOf(a).length);
  const longNames = longestFirst((place) => place.name + provinceOf(place).name);
  const longPair = longestFirst((place) => place.name).slice(0, 2);
  const longProvince = highest(provinces, (place) => place.name.length);
  const testPairs = [longPair, longNames.slice(0, 2), [longProvince, country], [country, riau]];
  const longestConcession = highest(concessions, ({ name }) => name.length);

  function reserveRoom() {
    const allViews = Object.values(views);
    reserve("#explain", allViews.map((view) => explanation(view, end, country)));
    reserveTitle("map-title", allViews.map((view) => titleBy(view, end)));
    reserveTitle("ranking-title",
      allViews.map((view) => view.rankingTitle?.(end) ?? titleBy(view, end)));
    reserveTitle("tiny-title", allViews.map((view) => tinyTitle(view, longNames[0].name)));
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
      [`Hectares converted to pulpwood each year: ${longestConcession.name}`]);
    reserveTitle("concessions-map-title",
      ["Each circle is one concession. Larger means more primary forest converted to pulpwood."]);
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
    const parts = code.parts();
    if (parts.length === 0) return;
    const longest = { ...chosen, place: longNames[0], other: longNames[1], view: "replaced" };
    reserve("#code-note", parts.map((part) => codeNote(part, codeWords(longest))));
    reserveTitle("code-title", parts.map(({ dataset }) => dataset.title));
  }

  turnYearLabels(["yearly-chart", "concessions-yearly", "compare-chart"]);
  keepFitting(["compare-chart", "dots"]);
  onNewWidth(() => {
    reserveRoom();
    draw({ keepAnswer: true, hold: false });
  });

  openFromAddress();
  reserveRoom();
  draw({ hold: false });
  // Once more when a font was late, because it changes how long the texts are
  if (document.fonts.status === "loading") document.fonts.ready.then(reserveRoom);
});
