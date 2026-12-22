/* Page wiring. All arithmetic is in calc.js and every published figure is in data.js. */
(function () {
  "use strict";
  var C = window.CutCalc, D = window.CutData, IN = C.MM_PER_IN;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function options(sel, list, keep) {
    var was = keep ? sel.value : "";
    sel.textContent = "";
    list.forEach(function (o) { var e = el("option", "", o[1]); e.value = o[0]; sel.appendChild(e); });
    if (list.some(function (o) { return o[0] === was; })) sel.value = was;
  }
  function store(key, val) {
    try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { /* storage blocked: the tool still works */ }
    return null;
  }

  /* Three significant figures for small values, so a tiny chip load never shows as 0. */
  function num(n, dp) {
    if (n !== 0 && Math.abs(n) < Math.pow(10, -dp) * 100) return String(+n.toPrecision(3));
    return n.toLocaleString("en-US", { maximumFractionDigits: dp });
  }
  function speedText(v) { return num(v, 1) + " m/min (" + num(C.mpmToSfm(v), 0) + " SFM)"; }
  function feedText(v, per) { return num(v, 3) + " mm/" + per + " (" + num(v / IN, 4) + " in)"; }
  function range(lo, hi, f) { return hi - lo < 1e-9 ? f(lo) : f(lo) + " to " + f(hi); }

  /* A length field in mm, or null when blank, or NaN when unreadable. */
  function length(id) {
    var inch = $(id + "-unit").value === "in", n = C.parseNum($(id).value, inch);
    return n === null ? null : inch ? n * IN : n;
  }
  function mark(id, bad) { $(id).setAttribute("aria-invalid", bad ? "true" : "false"); }
  function todo(box, list, blank) {
    box.textContent = "";
    if (blank) { box.appendChild(el("p", "job", blank)); return; }
    var w = el("div", "warn stop"), ul = el("ul", "todo");
    w.appendChild(el("b", "", "Not worked out yet"));
    list.forEach(function (t) { ul.appendChild(el("li", "", t)); });
    w.appendChild(ul); box.appendChild(w);
  }
  function primary(items) {
    var box = el("div", "result-primary big");
    items.forEach(function (i) {
      var d = el("div");
      d.appendChild(el("div", "k", i[0])); d.appendChild(el("div", "v", i[1]));
      if (i[2]) d.appendChild(el("div", "sub", i[2]));
      box.appendChild(d);
    });
    return box;
  }
  function table(rows) {
    var t = el("table", "breakdown"), b = el("tbody");
    rows.forEach(function (r) {
      var tr = el("tr"); tr.appendChild(el("td", "", r[0]));
      var td = el("td", "", r[1]); if (r[2]) td.appendChild(el("div", "src", r[2]));
      tr.appendChild(td); b.appendChild(tr);
    });
    t.appendChild(b); return t;
  }
  function notes(list) {
    var ul = el("ul", "notes");
    list.forEach(function (n) { ul.appendChild(el("li", "", n)); });
    return ul;
  }
  function sourceText(x) { return x.own ? "Your own figure, not from a table here." : x.row + ". " + D.SOURCES[x.src].name + "."; }

  /* ---------- speeds and feeds ---------- */
  var TOOLS = {
    turn: [["hss", "High-speed steel"], ["brazed", "Carbide, brazed tip"], ["insert", "Carbide, clamped insert"]],
    drill: [["hss", "High-speed steel"], ["carbide", "Solid carbide"]],
    mill: [["hss", "High-speed steel"], ["carbide", "Solid carbide"]]
  };
  var CUTS = {
    turn: [["rough", "Roughing"], ["finish", "Finishing or light cut"]],
    mill: [["slot", "Slotting, full width"], ["rough", "Roughing, side"], ["finish", "Finishing, side"]]
  };
  function chosen(id) { var s = $(id); return s.value ? s.options[s.selectedIndex].text : ""; }

  function shapeForm() {
    var op = $("op").value, m = C.material($("material").value);
    options($("tool"), [["", op ? "Choose" : "Choose the operation first"]].concat(TOOLS[op] || []), true);
    options($("cut"), [["", "Choose"]].concat(CUTS[op] || []), true);
    $("f-cut").hidden = !CUTS[op];
    $("f-flutes").hidden = op !== "mill";
    $("f-hardness").hidden = !(m && m.hardness);
    $("dia-label").textContent = op === "turn" ? "Work diameter being cut" : op === "mill" ? "Cutter diameter" : "Tool diameter";
    $("own-feed-label").textContent = op === "mill" ? "Feed per tooth" : "Feed per rev";
  }

  function drawCut() {
    var box = $("cut-out"), dia = length("dia"), fl = C.parseNum($("flutes").value);
    var ownSpeed = C.parseNum($("own-speed").value), ownFeed = length("own-feed");
    if (ownSpeed !== null && $("own-speed-unit").value === "sfm") ownSpeed = C.sfmToMpm(ownSpeed);
    $("dia-echo").textContent = dia > 0 ? "= " + num(dia, 3) + " mm = " + num(dia / IN, 4) + " inch" : "";
    mark("dia", dia !== null && !(dia > 0)); mark("flutes", fl !== null && !(fl >= 1 && fl % 1 === 0));
    mark("own-speed", ownSpeed !== null && !(ownSpeed > 0)); mark("own-feed", ownFeed !== null && !(ownFeed > 0));
    mark("spindle", C.parseSpindle($("spindle").value) === null);
    if (!$("op").value && !$("material").value && dia === null) return todo(box, [], "Fill in the job. The result appears here.");

    var job = { op: $("op").value, material: $("material").value, hardness: $("hardness").value, tool: $("tool").value,
      cut: $("cut").value, dia: dia, flutes: fl, spindle: $("spindle").value, ownSpeed: ownSpeed, ownFeed: ownFeed };
    var r = C.recommend(job);
    if (r.errors.length) return todo(box, r.errors);
    box.textContent = "";

    var mat = C.material(job.material), what = [num(dia, 3) + " mm " + chosen("op").toLowerCase(), chosen("tool").toLowerCase(), mat.name];
    if (mat.hardness) what.push(chosen("hardness").split(":")[0]);
    if (CUTS[job.op]) what.push(chosen("cut").toLowerCase());
    if (job.op === "mill") what.push(fl + (fl === 1 ? " flute" : " flutes"));
    box.appendChild(el("p", "job", what.join(", ")));

    box.appendChild(primary([
      ["Spindle", r.rpm ? num(r.rpm, 1) + " RPM" : "Not given", r.limited && r.rpm ? "limited by your machine" : ""],
      ["Feed rate", r.feedPerMin ? num(r.feedPerMin, 0) + " mm/min" : "Not given", r.feedPerMin ? num(r.feedPerMin / IN, 1) + " in/min" : ""]
    ]));
    r.warnings.forEach(function (w) { box.appendChild(el("div", "warn", w)); });
    if (!r.speed) box.appendChild(el("div", "warn stop", "No speed: " + r.speedWhy + " Use the figure on the tool's box or in its catalogue, and type it in under the job."));
    if (!r.feed && r.feedWhy !== r.speedWhy) box.appendChild(el("div", "warn stop", "No feed: " + r.feedWhy + " Use the tool maker's figure."));

    var rows = [], per = r.per;
    if (r.speed) {
      rows.push([r.speed.own ? "Surface speed, yours" : "Surface speed, start", speedText(r.speed.start), sourceText(r.speed)]);
      if (r.speed.hi - r.speed.lo > 1e-9) rows.push(["Table range", range(r.speed.lo, r.speed.hi, speedText)]);
      if (r.limited && r.rpm) rows.push(["Speed at " + num(r.rpm, 1) + " RPM", speedText(r.actualSpeed)]);
    }
    if (r.feed) {
      rows.push([(r.feed.own ? "Feed, yours, per " : "Feed per ") + per, feedText(r.feed.start, per), sourceText(r.feed)]);
      if (r.feed.hi - r.feed.lo > 1e-9) rows.push(["Table range", range(r.feed.lo, r.feed.hi, function (v) { return feedText(v, per); })]);
    }
    if (r.feedPerMin) rows.push(["Feed rate is", (job.op === "mill" ? fl + " teeth × " : "") + num(r.feed.start, 3) + " mm × " + num(r.rpm, 1) + " RPM"]);
    if (r.cut && r.feed && !r.feed.own) rows.push(["For a cut no more than", num(r.cut[0] * dia, 2) + " mm wide, " + num(r.cut[1] * dia, 2) + " mm deep"]);
    if (rows.length) box.appendChild(table(rows));
    if (r.speed && !(r.speed.own && (!r.feed || r.feed.own))) box.appendChild(notes(r.notes));
  }

  /* ---------- tap drill ---------- */
  var list = [];
  function shapeTap() {
    var s = $("series").value;
    $("f-size").hidden = s === "custom"; $("f-custom").hidden = s !== "custom";
    list = C.threads(s);
    options($("size"), [["", s ? "Choose" : "Choose the series first"]].concat(list.map(function (t, i) { return [String(i), t.name]; })));
  }
  function sizeText(mm) { return num(mm, 3) + " mm (" + (mm / IN).toFixed(4) + " in)"; }
  function verdictText(row, t) {
    if (row.verdict === "in") return "Inside the limits";
    if (row.verdict === "small") return "Too small by " + num(t.limits.min - row.mm, 3) + " mm";
    if (row.verdict === "large") return "Too large by " + num(row.mm - t.limits.max, 3) + " mm";
    return "No limits held";
  }
  function drawTap() {
    var box = $("tap-out"), s = $("series").value, t = null;
    if (s === "custom") {
      var d = length("cd"), tpi = $("cp-unit").value === "tpi", p = C.parseNum($("cp").value);
      mark("cd", d !== null && !(d > 0)); mark("cp", p !== null && !(p > 0));
      if (d > 0 && p > 0) t = C.customThread(+d.toFixed(6), p, tpi ? "tpi" : "mm", $("cd-unit").value);
    } else if ($("size").value !== "") t = list[+$("size").value];
    var own = length("own-drill");
    mark("own-drill", own !== null && !(own > 0));
    if (!s && !$("tap").value) return todo(box, [], "Choose a thread. The drill appears here.");

    var r = C.tapDrill({ thread: t, tap: $("tap").value, set: $("set").value, own: own });
    if (r.errors.length) return todo(box, r.errors);
    box.textContent = "";
    if (r.refused) {
      box.appendChild(primary([["Tap drill for " + t.name + ", form tap", "Not given"]]));
      box.appendChild(el("div", "warn stop", "A form tap needs a larger hole than a cutting tap, and a hole that is slightly small can break it. This tool has no published figure for form taps. Use the hole size from the tap maker, and do not use a cutting-tap drill chart."));
      return;
    }
    box.appendChild(primary([["Drill for " + t.name + ", cutting tap", r.pick ? r.pick.name : "None fits",
      r.pick ? sizeText(r.pick.mm) + ", about " + Math.round(r.pick.percent) + "% thread" : ""]]));
    if (!r.pick) {
      box.appendChild(el("div", "warn stop", t.limits ? "None of the drills you chose leaves the hole inside the limits. See how far off the nearest ones are below, or choose another set of drills."
        : "No drill in this list is close enough to the target size. Use another set of drills, or bore to size."));
    }
    var rows = [["Target size", sizeText(r.ideal), "Outside diameter minus pitch: " + num(t.D, 3) + " − " + num(t.P, 3) + " mm"]];
    if (t.limits) rows.push(["Finished hole must be", num(t.limits.min, 3) + " to " + num(t.limits.max, 3) + " mm", "Minor diameter, " + t.limits.name + ". " + D.SOURCES[t.limits.src].name + "."]);
    box.appendChild(table(rows));
    if (!t.limits) box.appendChild(el("div", "warn", "This tool holds no hole limits for this thread, so nothing below has been checked against a standard. If it is a BSP or BSW thread, stop: those are 55 degree threads and this formula is wrong for them."));
    if (r.own) {
      var ok = r.own.verdict === "in";
      box.appendChild(el("div", ok ? "warn" : "warn stop", "Your " + sizeText(r.own.mm) + " drill: " + verdictText(r.own, t).toLowerCase() + ", " + (r.own.percent <= 0 ? "no thread at all." : "about " + Math.round(r.own.percent) + "% thread.")));
    }
    var wrap = el("div", "scroll"), tb = el("table", "breakdown"), head = el("tr"), body = el("tbody"), th = el("thead");
    wrap.tabIndex = 0; wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", "Drills near the target size");
    ["Drill", "mm", "Thread", "Hole"].forEach(function (h) { head.appendChild(el("th", "", h)); });
    th.appendChild(head); tb.appendChild(th);
    r.rows.forEach(function (d) {
      var tr = el("tr", r.pick && d.name === r.pick.name ? "pick" : "");
      tr.appendChild(el("td", "", d.name)); tr.appendChild(el("td", "", d.mm.toFixed(3))); tr.appendChild(el("td", "", Math.round(d.percent) + "%"));
      tr.appendChild(el("td", d.verdict === "in" ? "in" : d.verdict === "unknown" ? "" : "out", verdictText(d, t)));
      body.appendChild(tr);
    });
    tb.appendChild(body); wrap.appendChild(tb); box.appendChild(wrap);
    box.appendChild(notes(["A drill often cuts a little larger than its size. Drill a test hole and measure it."]
      .concat(t.limits ? "Within the limits, a larger drill makes tapping easier and a smaller one gives a fuller thread." : [])));
  }

  /* ---------- conversions ---------- */
  function drawConv() {
    var from = $("conv-from").value, box = $("conv-out"), v = C.parseNum($("conv-val").value), d = length("conv-dia"), errs = [];
    $("conv-val-label").textContent = from === "rpm" ? "Spindle speed, RPM" : "Surface speed, " + (from === "sfm" ? "SFM" : "m/min");
    mark("conv-val", v !== null && !(v > 0)); mark("conv-dia", d !== null && !(d > 0));
    if (v === null && d === null) return todo(box, [], "Enter a speed and a diameter.");
    if (!(v > 0)) errs.push("Enter the speed as a number above zero.");
    if (d === null ? from === "rpm" : !(d > 0)) errs.push("Enter the diameter as a number above zero.");
    if (errs.length) return todo(box, errs);
    box.textContent = "";
    var mpm = from === "rpm" ? C.speedAt(v, d) : from === "sfm" ? C.sfmToMpm(v) : v;
    var rpm = from === "rpm" ? v : d ? C.rpmFor(mpm, d) : null;
    box.appendChild(primary(from === "rpm" ? [["Surface speed", num(C.mpmToSfm(mpm), 1) + " SFM"], ["Surface speed", num(mpm, 1) + " m/min"]]
      : [["Spindle", rpm ? num(C.floorRpm(rpm), 1) + " RPM" : "Needs a diameter", rpm ? "rounded down from " + num(rpm, 2) : ""]]));
    var rows = [["Surface speed", num(C.mpmToSfm(mpm), 1) + " SFM = " + num(mpm, 2) + " m/min"]];
    if (d) rows.push(["Diameter", num(d, 3) + " mm = " + num(d / IN, 4) + " inch"]);
    if (rpm) rows.push(["Spindle", num(rpm, 2) + " RPM", "RPM = m/min × 1000 ÷ (π × mm)"]);
    box.appendChild(table(rows));
  }

  /* ---------- start ---------- */
  function show(name) {
    document.querySelectorAll("[data-tab]").forEach(function (t) {
      var on = t.getAttribute("data-tab") === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
      $("panel-" + t.getAttribute("data-tab")).hidden = !on;
    });
  }
  document.querySelectorAll("[data-tab]").forEach(function (t) { t.addEventListener("click", function () { show(t.getAttribute("data-tab")); }); });
  document.querySelectorAll("[data-print]").forEach(function (b) { b.addEventListener("click", function () { window.print(); }); });
  document.querySelectorAll("form").forEach(function (f) { f.addEventListener("submit", function (e) { e.preventDefault(); }); });

  options($("material"), [["", "Choose"]].concat(D.MATERIALS.map(function (m) { return [m.id, m.name]; })));
  $("spindle").value = store("omsme-cut-spindle") || "";
  $("set").value = store("omsme-cut-drills") || "";

  $("cut-form").addEventListener("input", function (e) {
    if (e.target.id === "material") $("hardness").value = ""; // never carry one bar's hardness over to another
    shapeForm(); drawCut();
    if (e.target.id === "spindle") store("omsme-cut-spindle", $("spindle").value);
  });
  $("cut-clear").addEventListener("click", function () {
    var keep = $("spindle").value;
    $("cut-form").reset(); $("spindle").value = keep;
    shapeForm(); drawCut();
  });
  $("tap-form").addEventListener("input", function (e) {
    if (e.target.id === "series") shapeTap();
    drawTap();
    if (e.target.id === "set") store("omsme-cut-drills", $("set").value);
  });
  $("conv-form").addEventListener("input", drawConv);

  Object.keys(D.SOURCES).forEach(function (k) {
    var li = el("li"), a = el("a", "", D.SOURCES[k].name);
    a.href = D.SOURCES[k].url; li.appendChild(a); $("source-list").appendChild(li);
  });
  shapeForm(); shapeTap(); drawCut(); drawTap(); drawConv();
})();
