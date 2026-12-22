/* Speeds, feeds and tap drills: pure functions, no page access. Lengths are mm and speeds m/min inside;
   the published tables (inches, SFM) are converted with the exact definitions 1 in = 25.4 mm, 1 ft = 0.3048 m. */
(function (root) {
  "use strict";
  var D = typeof module !== "undefined" && module.exports ? require("./data.js") : root.CutData;

  var MM_PER_IN = 25.4, M_PER_FT = 0.3048;
  var EPS = 1e-6; // mm; absorbs floating-point noise when a drill sits exactly on a limit

  /* A number typed by a person. Returns null when blank, NaN when it cannot be read safely.
     Commas are refused: "6,5" could be 6.5 or 65. Fractions such as 1 1/2 are read only for inches. */
  function parseNum(text, inches) {
    var s = String(text == null ? "" : text).trim();
    if (s === "") return null;
    if (/^(\d+\.?\d*|\.\d+)$/.test(s)) return parseFloat(s);
    var m = inches && /^(?:(\d+)[ -])?(\d+)\/(\d+)$/.exec(s);
    if (m && +m[3] > 0) return (m[1] ? +m[1] : 0) + m[2] / m[3];
    return NaN;
  }

  function sfmToMpm(sfm) { return sfm * M_PER_FT; }
  function mpmToSfm(v) { return v / M_PER_FT; }
  function rpmFor(mpm, mm) { return mpm * 1000 / (Math.PI * mm); }
  function speedAt(rpm, mm) { return Math.PI * mm * rpm / 1000; }
  /* Always down, so rounding never pushes the cutting edge over the speed asked for. */
  function floorRpm(n) { return n >= 100 ? Math.floor(n + EPS) : Math.floor(n * 10 + EPS) / 10; }

  /* Straight line between table points; null outside the table, never stretched past its ends. */
  function interpolate(xs, ys, x) {
    if (!(x >= xs[0] - 1e-9 && x <= xs[xs.length - 1] + 1e-9)) return null;
    for (var i = 1; i < xs.length; i++) {
      if (x <= xs[i] + 1e-9) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    }
    return null;
  }

  function material(id) {
    for (var i = 0; i < D.MATERIALS.length; i++) if (D.MATERIALS[i].id === id) return D.MATERIALS[i];
    return null;
  }

  /* "2500" is a top speed. "45, 71, 112" is a list of gear speeds. */
  function parseSpindle(text) {
    var s = String(text == null ? "" : text).trim();
    if (s === "") return { top: null, gears: null };
    /* "2,500" could be one speed or two gears, so a comma must be followed by a space. */
    if (/,\S/.test(s)) return null;
    var parts = s.split(",").map(function (p) { return parseNum(p); });
    if (parts.some(function (n) { return !(n > 0); })) return null;
    if (parts.length === 1) return { top: parts[0], gears: null };
    return { top: null, gears: parts.sort(function (a, b) { return a - b; }) };
  }

  var CUT_NAMES = { slot: "slotting", rough: "roughing", finish: "finishing" };
  var OUTSIDE = "is outside this tool's tables";

  function carbideChip(row, op, flutes, cut, inch) {
    if (op === "drill") {
      var d = interpolate(D.CARBIDE.drillDia, D.CARBIDE.drill[row], inch);
      return d === null ? null : d / 1e5;
    }
    var sheet = D.CARBIDE.mill[flutes === 1 ? 2 : flutes];
    if (!sheet) return null;
    var c = interpolate(D.CARBIDE.millDia, sheet[row][cut], inch);
    return c === null ? null : c / 1e5;
  }

  /* Looks up speed (SFM) and feed (in per tooth or per rev) for one job. Either can be missing, with the reason. */
  function lookup(job) {
    var m = material(job.material), inch = job.dia / MM_PER_IN, h = m.hss;
    var out = { speed: null, feed: null, speedWhy: "", feedWhy: "", cut: null, notes: [] };
    var hard = m.hardness ? job.hardness : "soft";
    function noSpeed(why) { out.speedWhy = why; return out; }
    function setSpeed(r, src) { out.speed = { lo: r[0], hi: r[1], src: src, row: r[2] }; }
    if (m.note) out.notes.push(m.note);

    if (hard === "over45") {
      out.feedWhy = "Steel over 45 HRC " + OUTSIDE + ".";
      return noSpeed(out.feedWhy);
    }

    if (job.tool === "carbide") { // solid carbide end mill or drill
      var hv = m.hv, row = hv && (hard === "hard" ? hv.hard : hv);
      if (!row) {
        out.feedWhy = m.name + (hard === "hard" ? " at 38 to 45 HRC" : "") + " with solid carbide " + OUTSIDE + ".";
        return noSpeed(out.feedWhy);
      }
      var src = job.op === "drill" ? "harveyDrill" : "harveyMill" + (job.flutes === 1 ? 2 : job.flutes);
      var top = job.op === "drill" ? 0.25 : 0.5;
      if (job.op === "mill" && job.flutes > 4) {
        out.feedWhy = "End mills with more than 4 flutes: " + "this tool holds the 2, 3 and 4 flute sheets only.";
        return noSpeed(out.feedWhy);
      }
      var chip = carbideChip(row.row, job.op, job.flutes, job.cut, inch);
      if (chip === null) {
        out.feedWhy = "A " + trim(job.dia, 3) + " mm solid carbide " + (job.op === "drill" ? "drill " : "end mill ") + OUTSIDE +
          ", which run from 0.38 to " + (top * MM_PER_IN) + " mm.";
        return noSpeed(out.feedWhy);
      }
      var sfm = job.op === "drill" ? row.drill : row.mill;
      setSpeed([sfm, sfm, m.name], src);
      out.feed = { start: chip, lo: chip, hi: chip, src: src, row: job.op === "drill" ? "feed by drill diameter" : CUT_NAMES[job.cut] + " chip load by cutter diameter" };
      if (job.op === "mill") {
        out.cut = (inch < D.CARBIDE.millDia[3] - 1e-9 ? D.CARBIDE.cutSmall : D.CARBIDE.cut)[job.cut];
        out.notes.push("These figures are one maker's starting values for a short, uncoated end mill (flute length 1.5 times the diameter). Longer reach needs less.");
        if (job.flutes === 1) out.notes.push("There is no single-flute sheet, so the 2 flute chip load is used.");
      } else {
        out.notes.push("These figures are one maker's starting values for small solid carbide drills. The maker asks for pecking" +
          (m.hardness ? ": in steel, first peck " + (hard === "hard" ? "1 to 2" : "2 to 3") + " diameters, then " + (hard === "hard" ? "0.5 to 1." : "1 to 2.") : ": first peck 3 to 5 diameters, then 2 to 3."));
      }
      return out;
    }

    if (job.tool === "insert") { // indexable carbide, turning
      if (!m.insert) return both(m.name + " with a carbide insert " + OUTSIDE + ".");
      if (hard !== "soft") return both("The insert speeds here do not cover steel over 28 HRC.");
      if (job.cut !== "finish") return both("The insert speeds here are only for a light cut (0.10 mm per rev, 1 mm deep). Roughing needs a lower speed.");
      setSpeed(m.insert, "lms");
      out.feed = { start: 0.004, lo: 0.004, hi: 0.004, src: "lms", row: "the feed those speeds were worked out for" };
      out.notes.push("Speed, feed and depth belong together here: 0.10 mm per rev, 1 mm depth of cut, 180 minutes of tool life. A heavier feed or cut needs a lower speed. The page does not name the carbide grade or coating.");
      return out;
    }

    // High-speed steel, and brazed carbide in turning
    if (hard !== "soft") {
      if (job.op === "drill" && hard === "mid" && h.drillHard) {
        setSpeed(h.drillHard, "army");
      } else return both((job.tool === "brazed" ? "Brazed carbide" : "High-speed steel") + " in this material over 28 HRC " + OUTSIDE + ".");
    } else {
      var r = job.op === "turn" ? h.turn : job.op === "drill" ? h.drill : (job.cut === "finish" ? h.finish : h.rough);
      if (r) setSpeed(r, "army");
      else out.speedWhy = m.name + " with " + (job.tool === "brazed" ? "brazed carbide " : "high-speed steel ") + OUTSIDE + ".";
    }
    if (job.tool === "brazed" && out.speed) {
      out.speed = { lo: out.speed.lo * 2, hi: out.speed.hi * 3, src: "army", row: out.speed.row + ", times 2 to 3 for carbide-tipped bits (the table's own note)" };
    }

    if (job.op === "turn") {
      if (h.turnFeed) {
        var f = job.cut === "finish" ? h.turnFeed[0] : h.turnFeed[1];
        out.feed = { start: f, lo: f, hi: f, src: "army", row: h.turnFeed[2] + ", " + CUT_NAMES[job.cut] };
        out.notes.push(job.cut === "rough" ? "This is a heavy roughing feed for a rigid lathe and short, stout work. On a light lathe or a long, thin bar, use much less. Keep the feed below the nose radius of your tool."
          : "Use less feed on long, thin work.");
      } else out.feedWhy = h.turnFeedWhy || out.speedWhy;
    } else if (job.op === "drill") {
      var df = h.drillFeed && hard === "soft" ? interpolate(D.HSS_DRILL_FEED.map(first), D.HSS_DRILL_FEED.map(second), inch) : null;
      if (df !== null) out.feed = { start: df, lo: df, hi: df, src: "army", row: "Table 4-4, feed by drill diameter" };
      else out.feedWhy = !h.drill ? out.speedWhy : hard !== "soft" ? "The feed table has no column for steel over 28 HRC, and hard steel needs a lighter feed than soft." : h.drillFeed ? "A " + trim(job.dia, 3) + " mm drill " + OUTSIDE + ", which run from 1.59 to 50.8 mm." : "The feed table has no column for " + m.name.toLowerCase() + ".";
    } else if (h.chip) {
      /* The manual gives one range for every cutter diameter. Its low end is still too much for a small cutter,
         so it is never allowed above what the carbide sheet gives at this diameter. */
      var lo = h.chip[0], hv2 = m.hv, cap = null;
      if (inch < 0.5 - 1e-9) {
        cap = hv2 && job.flutes <= 4 ? carbideChip(hv2.row, "mill", job.flutes, job.cut, inch) : null;
        if (cap === null) {
          out.feedWhy = "The manual gives one chip range for all cutter sizes, " + inMm(h.chip[0]) + " to " + inMm(h.chip[1]) + " mm per tooth, and this tool has nothing to scale it down for this cutter under 12.7 mm.";
        }
      }
      if (!out.feedWhy) {
        var s = cap !== null && cap < lo ? cap : lo;
        out.feed = { start: s, lo: s, hi: cap !== null ? Math.max(s, Math.min(cap, h.chip[1])) : h.chip[1], src: "army",
          row: h.chip[2] + (s < lo ? ", cut down to the solid carbide sheet's chip load for this diameter" : ", low end") };
      }
    } else out.feedWhy = !h.rough ? out.speedWhy : "The chip load table has no column for this material with high-speed steel.";
    if (job.op === "mill" && out.speed) out.notes.push("The manual gives no width or depth of cut with these figures, and warns against deep cuts with a small end mill. Start with a light cut.");
    if (out.speed) out.notes.push("These are 1996 figures for plain " + (job.tool === "brazed" ? "carbide-tipped bits. For a clamped insert, choose carbide insert or use the figure on its box." : "high-speed steel. For coated or cobalt tools, use the maker's figure."));
    return out;

    function both(why) { out.speedWhy = why; out.feedWhy = why; return out; }
  }
  function first(p) { return p[0]; }
  function second(p) { return p[1]; }
  function trim(n, dp) { return String(+n.toFixed(dp)); }
  function inMm(inches) { return trim(inches * MM_PER_IN, 3); }

  var OPS = { turn: ["hss", "brazed", "insert"], drill: ["hss", "carbide"], mill: ["hss", "carbide"] };

  /* job: op, material, hardness, tool, cut, dia (mm), flutes, spindle (text), ownSpeed (m/min), ownFeed (mm per tooth or rev). */
  function recommend(job) {
    var errors = [], m = material(job.material);
    if (!OPS[job.op]) errors.push("Choose the operation.");
    if (!m) errors.push("Choose the work material.");
    if (OPS[job.op] && OPS[job.op].indexOf(job.tool) < 0) errors.push("Choose what the tool is made of. Carbide speed on a high-speed steel tool burns it.");
    if (m && m.hardness && ["soft", "mid", "hard", "over45"].indexOf(job.hardness) < 0) errors.push("Choose the hardness. Hard stock needs far less speed than soft.");
    if (job.op === "mill" && !CUT_NAMES[job.cut]) errors.push("Choose the cut: slotting, roughing or finishing.");
    if (job.op === "turn" && job.cut !== "rough" && job.cut !== "finish") errors.push("Choose the cut: roughing or finishing.");
    if (job.dia !== null && !(job.dia > 0)) errors.push("The diameter could not be read. Use a point for decimals, not a comma. Type fractions only with the unit set to inch.");
    else if (!(job.dia > 0)) errors.push(job.op === "turn" ? "Enter the work diameter being cut." : "Enter the tool diameter.");
    if (job.op === "mill" && !(job.flutes >= 1 && job.flutes <= 40 && job.flutes % 1 === 0)) errors.push("Enter the number of flutes as a whole number.");
    var spindle = parseSpindle(job.spindle);
    if (!spindle) errors.push("Spindle speeds: enter one top speed such as 2500, or a list such as 45, 71, 112. Put a space after each comma, and no comma inside a number.");
    if (job.ownSpeed != null && !(job.ownSpeed > 0)) errors.push("Your own surface speed must be a number above zero.");
    if (job.ownFeed != null && !(job.ownFeed > 0)) errors.push("Your own feed must be a number above zero.");
    if (job.ownFeed > 0 && job.dia > 0) {
      if (job.op === "turn" ? job.ownFeed > 2 : job.ownFeed > job.dia * 0.1) {
        errors.push("Your own feed is " + trim(job.ownFeed, 3) + " mm per " + (job.op === "mill" ? "tooth" : "rev") + ". That is far beyond any table here and would break the tool. Check that you did not enter feed per minute.");
      }
    }
    if (errors.length) return { errors: errors };

    var t = lookup(job), warnings = [], per = job.op === "mill" ? "tooth" : "rev";
    var speed = t.speed && { lo: sfmToMpm(t.speed.lo), hi: sfmToMpm(t.speed.hi), start: sfmToMpm(t.speed.lo), src: t.speed.src, row: t.speed.row };
    var feed = t.feed && { start: t.feed.start * MM_PER_IN, lo: t.feed.lo * MM_PER_IN, hi: t.feed.hi * MM_PER_IN, src: t.feed.src, row: t.feed.row };

    if (job.ownSpeed != null) {
      if (speed && job.ownSpeed > speed.hi * 2) warnings.push("Your surface speed is " + trim(job.ownSpeed / speed.hi, 1) + " times the top of the table. If the box says SFM, set the unit to SFM: 1 m/min is 3.28 SFM.");
      if (speed && job.ownSpeed < speed.lo / 2) warnings.push("Your surface speed is under half the table's figure. Check the unit.");
      speed = { lo: job.ownSpeed, hi: job.ownSpeed, start: job.ownSpeed, own: true };
    }
    if (job.ownFeed != null) {
      if (feed && job.ownFeed > feed.hi * 2) warnings.push("Your feed is " + trim(job.ownFeed / feed.hi, 1) + " times the table's figure. Check that it is per " + per + " and in the right unit.");
      feed = { start: job.ownFeed, lo: job.ownFeed, hi: job.ownFeed, own: true };
    }

    var out = { errors: [], speed: speed, feed: feed, per: per, warnings: warnings, notes: t.notes, cut: t.cut,
      speedWhy: speed ? "" : t.speedWhy, feedWhy: feed ? "" : t.feedWhy, rpm: null, wantedRpm: null, limited: false,
      actualSpeed: null, feedPerMin: null };
    if (!speed) return out;

    var want = rpmFor(speed.start, job.dia), rpm = floorRpm(want);
    out.wantedRpm = want;
    if (spindle.top !== null && spindle.top < want) { rpm = spindle.top; out.limited = true; }
    if (spindle.gears) {
      var ok = spindle.gears.filter(function (g) { return g <= want + EPS; });
      out.limited = true;
      if (ok.length) rpm = ok[ok.length - 1];
      else if (spindle.gears[0] <= rpmFor(speed.hi, job.dia) + EPS) {
        rpm = spindle.gears[0];
        warnings.push("Your slowest speed is above the start of the range but still inside it. Watch the tool for heat.");
      } else {
        warnings.push("No RPM given: your slowest speed, " + trim(spindle.gears[0], 1) + " RPM, already runs this diameter at " +
          trim(speedAt(spindle.gears[0], job.dia), 1) + " m/min, over the " + trim(speed.hi, 1) + " m/min limit. Use a smaller diameter, a tool that allows more speed, or a slower machine.");
        return out;
      }
    }
    if (!(rpm > 0)) { warnings.push("No RPM given: this works out below 0.1 RPM. Check the diameter and its unit."); return out; }
    out.rpm = rpm;
    out.actualSpeed = speedAt(rpm, job.dia);
    if (spindle.top === null && !spindle.gears) warnings.push("This RPM has not been checked against your machine. Enter its top speed in the form." + (job.op === "turn" ? " Never run a lathe above the speed marked on its chuck." : ""));
    if (out.limited && rpm < want * 0.95) warnings.push("This speed needs " + trim(floorRpm(want), 1) + " RPM, which your machine does not have. The feed rate here is worked out for " + trim(rpm, 1) + " RPM, so do not copy a feed rate from a chart.");
    if (feed) out.feedPerMin = feed.start * (job.op === "mill" ? job.flutes : 1) * rpm;
    if (job.op === "turn") out.notes.push("The RPM is for this diameter only. As the cut moves to a smaller diameter, the surface speed drops.");
    return out;
  }

  /* Form fields that belong to the old choice. A box figure is for one tool in one material, so it must not
     carry over to the next job, and one bar's hardness says nothing about another's. */
  function staleFields(changed) {
    var own = ["own-speed", "own-feed"];
    return changed === "material" ? ["hardness"].concat(own) : ["op", "tool", "hardness"].indexOf(changed) >= 0 ? own : [];
  }

  /* ---------- tap drills ---------- */

  /* Drills most shops can buy. The metric steps are this tool's own list, not a standard's. */
  function drillList(set) {
    var list = [], i;
    if (set === "metric" || set === "both") {
      for (i = 20; i < 60; i++) list.push({ name: trim(i * 0.05, 2) + " mm", mm: +(i * 0.05).toFixed(2) });
      for (i = 30; i < 140; i++) list.push({ name: trim(i * 0.1, 1) + " mm", mm: +(i * 0.1).toFixed(1) });
      for (i = 28; i <= 120; i++) list.push({ name: trim(i * 0.5, 1) + " mm", mm: i * 0.5 });
    }
    if (set === "inch" || set === "both") {
      D.GAUGE_DRILLS.forEach(function (g) { list.push({ name: g[0], mm: g[1] * MM_PER_IN }); });
      for (i = 1; i <= 64; i++) list.push({ name: fraction(i) + " in", mm: i / 64 * MM_PER_IN });
    }
    return list.sort(function (a, b) { return a.mm - b.mm; });
  }
  function fraction(n) {
    var d = 64;
    while (n % 2 === 0 && d > 1) { n /= 2; d /= 2; }
    return d === 1 ? String(n) : n + "/" + d;
  }

  function metricThread(d, p, chart) {
    var t = { name: "M" + d + " x " + p, D: d, P: p, chart: chart || null, limits: null };
    var tol = D.TD1_6H[p];
    if (tol) {
      var min = Math.round((d - 1.0825318 * p) * 1000) / 1000;
      t.limits = { min: min, max: Math.round((min + tol) * 1000) / 1000, name: "class 6H", src: "ames" };
    }
    return t;
  }
  function inchThread(r, series) {
    return { name: r[0] + " " + series, D: r[1] * MM_PER_IN, P: MM_PER_IN / r[2], tpi: r[2], chart: r[5] ? r[5] * MM_PER_IN : null,
      limits: { min: r[3] * MM_PER_IN, max: r[4] * MM_PER_IN, name: "class 2B", src: "army" } };
  }
  function threads(series) {
    if (series === "mc") return D.METRIC_COARSE.map(function (r) { return metricThread(r[0], r[1], r[2]); });
    if (series === "mf") return D.METRIC_FINE.map(function (r) { return metricThread(r[0], r[1]); });
    if (series === "unc") return D.UNC.map(function (r) { return inchThread(r, "UNC"); });
    if (series === "unf") return D.UNF.map(function (r) { return inchThread(r, "UNF"); });
    return [];
  }
  /* pitchUnit "mm" or "tpi". Class 6H limits are known only for metric threads with a tabulated pitch. */
  function customThread(dMm, pitch, pitchUnit, dUnit) {
    if (pitchUnit === "mm" && dUnit === "mm") return metricThread(dMm, pitch);
    var P = pitchUnit === "tpi" ? MM_PER_IN / pitch : pitch;
    return { name: (dUnit === "in" ? trim(dMm / MM_PER_IN, 4) + " in" : trim(dMm, 3) + " mm") + (pitchUnit === "tpi" ? " - " + trim(pitch, 2) + " TPI" : " x " + trim(pitch, 3)),
      D: dMm, P: P, chart: null, limits: null };
  }

  /* Percent of full 60 degree thread, on the usual shop basis: full depth 0.6495 x pitch a side (Table 7-9). */
  function threadPercent(t, drillMm) { return (t.D - drillMm) / (1.299038 * t.P) * 100; }

  function verdict(t, mm) {
    if (!t.limits) return "unknown";
    if (mm < t.limits.min - EPS) return "small";
    if (mm > t.limits.max + EPS) return "large";
    return "in";
  }

  /* opts: thread, tap "cut" or "form", set "metric" / "inch" / "both", own (mm, optional) */
  function tapDrill(opts) {
    var errors = [], t = opts.thread;
    if (!t || !(t.D > 0) || !(t.P > 0)) errors.push("Choose a thread, or enter its diameter and pitch.");
    else if (t.P > t.D / 2) errors.push("The pitch is more than half the diameter. Check whether you entered threads per inch as a pitch in mm, or mixed inches and mm.");
    if (opts.tap !== "cut" && opts.tap !== "form") errors.push("Choose the kind of tap. A cutting tap and a form tap need different holes.");
    if (["metric", "inch", "both"].indexOf(opts.set) < 0) errors.push("Choose which drills you have.");
    if (opts.own != null && !(opts.own > 0)) errors.push("The drill you have must be a number above zero.");
    if (errors.length) return { errors: errors };
    if (opts.tap === "form") return { errors: [], refused: true, thread: t };

    var ideal = t.D - t.P;
    function row(d) { return { name: d.name, mm: d.mm, percent: threadPercent(t, d.mm), verdict: verdict(t, d.mm) }; }
    var list = drillList(opts.set).filter(function (d) { return d.mm < t.D; });
    var usable = t.limits ? list.filter(function (d) { return verdict(t, d.mm) === "in"; }) : list;
    var pick = null, nearest = closest(list, ideal), chartUsed = false;
    if (t.chart) usable.forEach(function (d) { if (!pick && Math.abs(d.mm - t.chart) < 0.002) { pick = d; chartUsed = true; } });
    if (!pick) pick = closest(usable, ideal);
    /* Without limits to check against, a drill far from the target size is not an answer. */
    if (pick && !t.limits && Math.abs(pick.mm - ideal) > 0.1 * t.P) pick = null;

    var around = list.filter(function (d, i) {
      var below = list[i + 1], above = list[i - 1];
      function inside(x) { return x && (t.limits ? verdict(t, x.mm) === "in" : Math.abs(x.mm - ideal) <= 0.1 * t.P); }
      var besideTarget = d.mm <= ideal ? !below || below.mm > ideal : !above || above.mm <= ideal;
      return inside(d) || inside(below) || inside(above) || besideTarget;
    });
    return { errors: [], refused: false, thread: t, ideal: ideal, pick: pick && row(pick), chartUsed: chartUsed,
      nearest: nearest && row(nearest), rows: around.map(row),
      own: opts.own != null ? row({ name: "Your drill", mm: opts.own }) : null };
  }
  /* Nearest size; on a tie the larger drill, which is easier on the tap. */
  function closest(list, mm) {
    return list.reduce(function (best, d) {
      return !best || Math.abs(d.mm - mm) <= Math.abs(best.mm - mm) + EPS ? d : best;
    }, null);
  }

  var api = { MM_PER_IN: MM_PER_IN, parseNum: parseNum, parseSpindle: parseSpindle, sfmToMpm: sfmToMpm, mpmToSfm: mpmToSfm,
    rpmFor: rpmFor, speedAt: speedAt, floorRpm: floorRpm, interpolate: interpolate, material: material, lookup: lookup,
    recommend: recommend, staleFields: staleFields, threads: threads, customThread: customThread, threadPercent: threadPercent, drillList: drillList, tapDrill: tapDrill };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CutCalc = api;
})(typeof window !== "undefined" ? window : this);
