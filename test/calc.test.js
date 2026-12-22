"use strict";
const test = require("node:test");
const assert = require("node:assert");
const C = require("../assets/calc.js");
const D = require("../assets/data.js");

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} got ${a}, expected ${b} +/- ${tol}`);
const base = { op: "drill", material: "low", hardness: "soft", tool: "hss", cut: "rough", dia: 10, flutes: 4, spindle: "" };
const rec = (o) => C.recommend(Object.assign({}, base, o));
const thread = (series, start) => C.threads(series).find((t) => t.name.startsWith(start));
const tap = (o) => C.tapDrill(Object.assign({ tap: "cut", set: "metric" }, o));

/* ---- the main job, against hand calculation ---- */

test("10 mm HSS drill in mild steel: hand calculation", () => {
  // 80 SFM x 0.3048 = 24.384 m/min; 24384 / (3.14159 x 10) = 776.2 -> 776 RPM
  // feed at 0.3937 in: 0.006 + (0.3937 - 0.375)/0.0625 x 0.001 = 0.0062992 in = 0.16 mm/rev; x 776 = 124.2 mm/min
  const r = rec({});
  assert.equal(r.rpm, 776);
  near(r.speed.start, 24.384, 1e-9);
  near(r.feed.start, 0.16, 1e-4);
  near(r.feedPerMin, 124.16, 0.05);
});

test("6 mm 4 flute carbide end mill, roughing 304: hand calculation", () => {
  // 200 SFM = 60.96 m/min -> 60960 / (3.14159 x 6) = 3234.0 -> 3234 RPM
  // 6 mm = 0.23622 in, between 0.187 (.00067) and 0.250 (.00089): .00067 + .00022 x 0.04922/0.063 = .00084188 in = 0.021384 mm
  // x 4 flutes x 3234 = 276.6 mm/min
  const r = rec({ op: "mill", material: "ss304", tool: "carbide", dia: 6 });
  assert.equal(r.rpm, 3234);
  near(r.feed.start, 0.021384, 1e-5);
  near(r.feedPerMin, 276.6, 0.2);
  assert.deepEqual(r.cut, [0.6, 1]);
});

test("the manual's own 1/2 in aluminium example, with exact constants", () => {
  // TC 9-524 page 8-20 uses 300 SFM, 0.005 in, 2 teeth and the shortcut x4: 2400 RPM, 24 in/min.
  // Exact: 300 x 12 / (pi x 0.5) = 2291.8 -> 2291 RPM, x 2 x 0.005 = 22.91 in/min.
  const r = rec({ op: "mill", material: "al", dia: 12.7, flutes: 2, ownSpeed: 300 * 0.3048, ownFeed: 0.127 });
  assert.equal(r.rpm, 2291);
  near(r.feedPerMin / 25.4, 22.91, 0.001);
});

test("RPM and speed conversions are exact inverses, and RPM only rounds down", () => {
  near(C.sfmToMpm(100), 30.48, 1e-12);
  near(C.mpmToSfm(30.48), 100, 1e-12);
  for (const d of [0.5, 6.35, 25, 400]) for (const v of [5, 30, 250]) near(C.speedAt(C.rpmFor(v, d), d), v, 1e-9);
  assert.equal(C.floorRpm(776.9), 776);
  assert.equal(C.floorRpm(12.79), 12.7);
  assert.equal(C.floorRpm(2000), 2000);
});

/* ---- 1. wrong tool material or hardness ---- */

test("nothing is assumed: tool, hardness, cut and material must be chosen", () => {
  assert.match(rec({ tool: "" }).errors.join(), /made of/);
  assert.match(rec({ hardness: "" }).errors.join(), /hardness/i);
  assert.match(rec({ material: "" }).errors.join(), /material/);
  assert.match(rec({ op: "mill", cut: "" }).errors.join(), /cut/);
  assert.match(rec({ tool: "insert" }).errors.join(), /made of/, "an insert is not offered for drilling");
  assert.deepEqual(rec({ material: "al", hardness: "" }).errors, [], "hardness is not asked for aluminium");
});

test("high-speed steel never starts faster than carbide, and brazed never faster than an insert", () => {
  for (const m of D.MATERIALS) for (const op of ["drill", "mill"]) for (const cut of ["rough", "finish"]) {
    const h = rec({ op, material: m.id, cut, dia: 6 }), c = rec({ op, material: m.id, cut, dia: 6, tool: "carbide" });
    if (h.speed && c.speed) assert.ok(h.speed.start < c.speed.start, `${m.id} ${op} ${cut}`);
  }
  for (const m of D.MATERIALS) {
    const b = rec({ op: "turn", material: m.id, cut: "finish", tool: "brazed" }), i = rec({ op: "turn", material: m.id, cut: "finish", tool: "insert" });
    if (b.speed && i.speed) assert.ok(b.speed.start < i.speed.start, m.id);
  }
});

test("harder stock never gets a faster speed or a heavier feed", () => {
  const order = ["soft", "mid", "hard", "over45"];
  for (const m of D.MATERIALS.filter((x) => x.hardness)) for (const op of ["drill", "mill", "turn"]) for (const tool of ["hss", "carbide", "brazed", "insert"]) {
    let last = null, gone = false;
    for (const hardness of order) {
      const r = rec({ op, material: m.id, tool, hardness, cut: "finish", dia: 5 });
      if (r.errors.length) continue;
      if (!r.speed) { gone = true; continue; }
      assert.ok(!gone, `${m.id} ${op} ${tool}: a figure reappears at ${hardness}`);
      if (last) { assert.ok(r.speed.start <= last.speed.start); if (r.feed && last.feed) assert.ok(r.feed.start <= last.feed.start); }
      last = r;
    }
  }
});

test("a gap in the tables is stated and gives no numbers", () => {
  for (const o of [{ hardness: "over45", tool: "carbide" }, { material: "iron", tool: "carbide" }, { material: "ti" },
    { op: "turn", material: "alloy", tool: "insert", cut: "finish" }, { op: "turn", tool: "insert", cut: "rough" }]) {
    const r = rec(o);
    assert.deepEqual(r.errors, []);
    assert.equal(r.speed, null); assert.equal(r.rpm, null); assert.equal(r.feed, null); assert.equal(r.feedPerMin, null);
    assert.ok(r.speedWhy.length > 20 && r.feedWhy.length > 20, JSON.stringify(o));
  }
});

test("every combination gives either a figure or a reason, never NaN", () => {
  let n = 0;
  for (const m of D.MATERIALS) for (const op of ["turn", "drill", "mill"]) for (const tool of ["hss", "brazed", "insert", "carbide"])
    for (const hardness of ["soft", "mid", "hard", "over45"]) for (const cut of ["slot", "rough", "finish"]) for (const flutes of [1, 2, 3, 4, 6])
      for (const dia of [0.2, 0.5, 1.4, 3, 6.35, 12.7, 20, 60]) {
        const r = rec({ op, material: m.id, tool, hardness, cut, dia, flutes });
        if (r.errors.length) continue;
        n++;
        const where = [m.id, op, tool, hardness, cut, dia, flutes].join(" ");
        if (r.speed) { assert.ok(r.rpm > 0 && r.actualSpeed <= r.speed.start + 1e-9, where); assert.ok(D.SOURCES[r.speed.src] && r.speed.row, where); }
        else assert.ok(r.speedWhy, where);
        if (r.feed) { assert.ok(r.feed.start > 0 && r.feed.lo <= r.feed.hi, where); assert.ok(D.SOURCES[r.feed.src] && r.feed.row, where); }
        else assert.ok(r.feedWhy, where);
        if (r.speed && r.feed) assert.ok(r.feedPerMin > 0, where);
      }
  assert.ok(n > 5000);
});

/* ---- 2. units ---- */

test("numbers that could be read two ways are refused", () => {
  assert.ok(Number.isNaN(C.parseNum("6,5")));
  assert.ok(Number.isNaN(C.parseNum("1/2")), "a fraction is not a millimetre size");
  assert.equal(C.parseNum("1/2", true), 0.5);
  assert.equal(C.parseNum("1 1/4", true), 1.25);
  assert.ok(Number.isNaN(C.parseNum("1/0", true)));
  assert.ok(Number.isNaN(C.parseNum("-5")));
  assert.ok(Number.isNaN(C.parseNum("1e3")));
  assert.equal(C.parseNum("  "), null);
  assert.match(rec({ dia: C.parseNum("6,5") }).errors.join(), /not a comma/);
});

test("SFM typed as m/min, and feed per minute typed as per tooth, are caught", () => {
  assert.match(rec({ ownSpeed: 350 }).warnings.join(), /SFM/);
  assert.match(rec({ op: "mill", ownFeed: 150 }).errors.join(), /feed per minute/);
  assert.match(rec({ op: "turn", ownFeed: 80 }).errors.join(), /feed per minute/);
  assert.match(rec({ op: "mill", tool: "carbide", ownFeed: 0.2 }).warnings.join(), /per tooth/);
});

/* ---- 3. spindle limits ---- */

test("a top speed caps the RPM and the feed follows it", () => {
  // 3 mm carbide end mill in aluminium: 304.8 m/min needs 32340 RPM; the machine stops at 8000
  const free = rec({ op: "mill", material: "al", tool: "carbide", dia: 3 }), r = rec({ op: "mill", material: "al", tool: "carbide", dia: 3, spindle: "8000" });
  assert.equal(free.rpm, 32340);
  assert.equal(r.rpm, 8000);
  near(r.feedPerMin / free.feedPerMin, 8000 / 32340, 1e-9);
  near(r.actualSpeed, 75.4, 0.01);
  assert.match(r.warnings.join(), /does not have/);
});

test("a gear list picks the fastest speed that is not over, and refuses when all are too fast", () => {
  assert.equal(rec({ spindle: "1120, 710, 450" }).rpm, 710);
  // 80 mm HSS face cut in tool steel: 35 to 40 SFM -> 42.4 to 48.5 RPM
  const t = { op: "turn", material: "tool", cut: "finish", dia: 80 };
  assert.equal(rec({ ...t, spindle: "45, 71" }).rpm, 45);
  const none = rec({ ...t, spindle: "71, 112" });
  assert.equal(none.rpm, null); assert.equal(none.feedPerMin, null);
  assert.match(none.warnings.join(), /No RPM given/);
});

test("spindle text that could mean two things is refused", () => {
  for (const s of ["2,500", "1,250, 2,500", "2 500", "abc", "0", "45,71"]) assert.ok(C.parseSpindle(s) === null, s);
  assert.deepEqual(C.parseSpindle("63, 125").gears, [63, 125]);
  assert.equal(C.parseSpindle("2500").top, 2500);
});

/* ---- 4. chip load and diameter ---- */

test("chip load scales with diameter and is never stretched past the sheet", () => {
  const at = (dia, tool) => rec({ op: "mill", material: "al", tool: tool || "carbide", dia, flutes: 2 }).feed;
  assert.ok(at(1).start < at(3).start && at(3).start < at(10).start);
  assert.equal(at(0.3), null); assert.equal(at(12.8), null);
  assert.ok(at(0.381)); assert.ok(at(12.7));
  assert.equal(rec({ tool: "carbide", dia: 6.4 }).feed, null);
  assert.equal(rec({ dia: 1.5 }).feed, null); assert.equal(rec({ dia: 51 }).feed, null);
});

test("a small HSS end mill never gets more chip than the carbide sheet at that size", () => {
  for (const m of D.MATERIALS) for (const dia of [0.5, 1, 2, 3, 5, 8, 12]) for (const cut of ["slot", "rough", "finish"]) {
    const h = rec({ op: "mill", material: m.id, dia, cut }), c = rec({ op: "mill", material: m.id, dia, cut, tool: "carbide" });
    if (h.feed && c.feed) assert.ok(h.feed.start <= c.feed.start + 1e-12, `${m.id} ${dia} ${cut}`);
  }
  // cast iron has no carbide row to scale by, so small cutters get no feed
  assert.equal(rec({ op: "mill", material: "iron", dia: 6 }).feed, null);
  near(rec({ op: "mill", material: "iron", dia: 16 }).feed.start, 0.0508, 1e-9);
});

test("published tables are ordered, and carbide chip load rises with diameter", () => {
  const up = (a, strict) => a.every((v, i) => !i || (strict ? v > a[i - 1] : v >= a[i - 1]));
  assert.ok(up(D.CARBIDE.millDia, true) && up(D.CARBIDE.drillDia, true) && up(D.HSS_DRILL_FEED.map((p) => p[0]), true) && up(D.HSS_DRILL_FEED.map((p) => p[1])));
  for (const f of [2, 3, 4]) for (const row of "ABCDEFGH") {
    const g = D.CARBIDE.mill[f][row];
    for (const cut of ["slot", "rough", "finish"]) { assert.equal(g[cut].length, 11); assert.ok(up(g[cut], true), f + row + cut); }
    g.slot.forEach((v, i) => assert.ok(v <= g.rough[i] && g.rough[i] <= g.finish[i], f + row));
  }
  for (const row of "ABCDEFGH") { assert.equal(D.CARBIDE.drill[row].length, 9); assert.ok(up(D.CARBIDE.drill[row], true)); }
});

/* ---- 5. tap drills ---- */

test("M6 and M8: hand calculation", () => {
  // M6 x 1: 6 - 1 = 5.0; (6 - 5) / 1.299038 = 77.0%; 6H minor 4.917 to 5.153
  const r = tap({ thread: thread("mc", "M6 ") });
  assert.equal(r.pick.name, "5 mm"); near(r.pick.percent, 76.98, 0.01);
  near(r.thread.limits.min, 4.917, 1e-9); near(r.thread.limits.max, 5.153, 1e-9);
  assert.equal(tap({ thread: thread("mc", "M8 ") }).pick.name, "6.8 mm");
});

test("the recommended metric coarse drill matches the wall chart", () => {
  D.METRIC_COARSE.filter((r) => r[2]).forEach((r) => {
    const t = tap({ thread: thread("mc", `M${r[0]} x`) });
    near(t.pick.mm, r[2], 1e-9, "M" + r[0]);
    assert.equal(t.pick.verdict, "in", "M" + r[0]);
  });
});

test("6H limits rebuild the published chart", () => {
  const chart = { "1.6x0.35": [1.221, 1.321], "2.5x0.45": [2.013, 2.138], "3.5x0.6": [2.850, 3.010], "4x0.7": [3.242, 3.422], "5x0.8": [4.134, 4.334],
    "10x0.75": [9.188, 9.378], "10x1.25": [8.647, 8.912], "12x1.75": [10.106, 10.441], "14x2": [11.835, 12.210], "20x2.5": [17.294, 17.744],
    "24x3": [20.752, 21.252], "30x3.5": [26.211, 26.771], "36x4": [31.670, 32.270], "42x4.5": [37.129, 37.799], "48x5": [42.587, 43.297],
    "56x5.5": [50.046, 50.796], "64x6": [57.505, 58.305], "36x2": [33.835, 34.210] };
  for (const k in chart) {
    const [d, p] = k.split("x").map(Number), t = C.customThread(d, p, "mm", "mm");
    near(t.limits.min, chart[k][0], 0.00101, k); near(t.limits.max, chart[k][1], 0.00101, k);
  }
  // independent check: ISO 965-1 tolerance formulas, grade 6 (before rounding to preferred numbers)
  for (const p in D.TD1_6H) {
    const f = p < 1 ? 433 * p - 190 * Math.pow(p, 1.22) : 230 * Math.pow(p, 0.7);
    near(D.TD1_6H[p] * 1000 / f, 1, 0.04, "pitch " + p);
  }
});

test("inch thread limits sit on the 60 degree thread geometry", () => {
  for (const r of D.UNC.concat(D.UNF)) {
    near(r[3], r[1] - 1.0825318 / r[2], 0.0011, r[0] + " min"); // published 2B minimum is the basic minor diameter, rounded
    assert.ok(r[4] > r[3] && r[4] < r[1] - 0.6 / r[2], r[0] + " max");
  }
});

test("a drill is recommended only when it leaves the hole inside the limits", () => {
  for (const s of ["mc", "mf", "unc", "unf"]) for (const set of ["metric", "inch", "both"]) for (const t of C.threads(s)) {
    const r = tap({ thread: t, set });
    if (r.pick) assert.ok(r.pick.mm >= t.limits.min - 1e-6 && r.pick.mm <= t.limits.max + 1e-6, `${t.name} ${set}`);
    if (set === "metric") assert.ok(r.pick, `no metric drill for ${t.name}`);
  }
});

test("9/16-18: the printed chart drill, 33/64, is over the 2B limit and is not recommended", () => {
  // 33/64 = 0.515625 in, limit 0.515 in
  const r = tap({ thread: thread("unf", "9/16-18"), set: "inch" });
  assert.equal(r.pick, null);
  assert.equal(r.nearest.verdict === "in", false);
  assert.equal(r.rows.find((d) => d.name === "33/64 in").verdict, "large");
  assert.equal(tap({ thread: thread("unf", "9/16-18") }).pick.name, "12.9 mm"); // 0.5069 in target = 12.88 mm
});

test("the drill in your hand is judged against the limits", () => {
  const t = thread("mc", "M10 ");
  assert.equal(tap({ thread: t, own: 8.5 }).own.verdict, "in");
  assert.equal(tap({ thread: t, own: 8.8 }).own.verdict, "large");
  assert.equal(tap({ thread: t, own: 8.3 }).own.verdict, "small");
  assert.equal(tap({ thread: C.customThread(10, 1.1, "mm", "mm"), own: 8.9 }).own.verdict, "unknown");
});

test("a form tap gets no cut-tap drill", () => {
  const r = tap({ thread: thread("mc", "M6 "), tap: "form" });
  assert.equal(r.refused, true); assert.equal(r.pick, undefined);
  assert.match(tap({ thread: thread("mc", "M6 "), tap: "" }).errors.join(), /kind of tap/);
});

test("TPI typed as a pitch in mm is caught", () => {
  assert.match(tap({ thread: C.customThread(12, 13, "mm", "mm") }).errors.join(), /threads per inch/);
  const t = C.customThread(12.7, 13, "tpi", "in");
  near(t.P, 1.9538, 1e-4);
  assert.equal(t.limits, null);
  assert.equal(tap({ thread: t, set: "inch" }).pick.name, "27/64 in");
});

test("drill list: gauge sizes run in order and fractions reduce", () => {
  const g = D.GAUGE_DRILLS;
  assert.equal(g.length, 106);
  g.forEach((d, i) => { if (i) assert.ok(d[1] > g[i - 1][1], d[0]); });
  const byName = Object.fromEntries(g);
  assert.equal(byName["#7"], 0.201); assert.equal(byName.F, 0.257); assert.equal(byName.U, 0.368);
  const inch = C.drillList("inch").map((d) => d.name);
  assert.ok(inch.includes("5/16 in") && inch.includes("1 in") && !inch.includes("20/64 in"));
});

/* ---- 6. the source's own faults ---- */

test("a table row that contradicts itself is withheld, with the reason", () => {
  const r = rec({ op: "turn", material: "ss304", cut: "rough" });
  assert.ok(r.speed && r.rpm); assert.equal(r.feed, null); assert.equal(r.feedPerMin, null);
  assert.match(r.feedWhy, /misprint/);
});

/* ---- found in review ---- */

test("a drill feed for soft steel is not given for steel over 28 HRC", () => {
  const r = rec({ material: "alloy", hardness: "mid", dia: 8.5 });
  assert.equal(r.rpm, 228); // 20 SFM = 6.096 m/min; 6096 / (3.14159 x 8.5) = 228.3
  assert.equal(r.feed, null); assert.equal(r.feedPerMin, null);
  assert.match(r.feedWhy, /over 28 HRC/);
  assert.ok(rec({ material: "alloy", dia: 8.5 }).feed);
});

test("an RPM with no machine speed entered says it has not been checked", () => {
  // 20 mm aluminium with an insert: 859.5 m/min -> 13679 RPM, far above most lathes
  const job = { op: "turn", material: "al", tool: "insert", cut: "finish", dia: 20 };
  assert.equal(rec(job).rpm, 13679);
  assert.match(rec(job).warnings.join(), /not been checked.*chuck/);
  assert.doesNotMatch(rec({ ...job, spindle: "2500" }).warnings.join(), /not been checked/);
});

test("a box figure or a hardness never carries over to another tool or material", () => {
  for (const id of ["op", "material", "tool", "hardness"]) assert.ok(["own-speed", "own-feed"].every((f) => C.staleFields(id).includes(f)), id);
  assert.ok(C.staleFields("material").includes("hardness"));
  for (const id of ["dia", "flutes", "spindle", "own-speed", "own-feed", "cut"]) assert.deepEqual(C.staleFields(id), [], id);
});

test("a high-speed steel end mill result says no depth of cut is given", () => {
  assert.match(rec({ op: "mill", dia: 6 }).notes.join(), /no width or depth/);
});
