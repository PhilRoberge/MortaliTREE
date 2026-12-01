/* MortaliTREE site: hero count-in, Castle Fire explorer, swipe comparisons,
   and auto-height messaging for embedding in Squarespace. No dependencies. */
(function () {
  "use strict";

  var CFG = window.MORTALITREE_CONFIG || {};
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };

  /* ---------- Embedding (Squarespace iframe) ---------- */
  var embedded = /[?&]embed=1\b/.test(location.search);
  try { embedded = embedded || window.self !== window.top; } catch (e) { embedded = true; }
  if (embedded) {
    document.documentElement.classList.add("embedded");
    var target = CFG.parentOrigin || "*";
    var lastH = 0;
    var postHeight = function () {
      var h = Math.ceil(document.documentElement.getBoundingClientRect().height);
      if (Math.abs(h - lastH) > 1) { lastH = h; window.parent.postMessage({ type: "mortalitree:height", height: h }, target); }
    };
    if ("ResizeObserver" in window) new ResizeObserver(postHeight).observe(document.documentElement);
    window.addEventListener("load", postHeight);
    window.addEventListener("resize", postHeight);
    // The iframe never scrolls itself, so in-page links ask the parent page to scroll.
    document.addEventListener("click", function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href^="#"]');
      if (!a) return;
      var el = document.getElementById(a.getAttribute("href").slice(1));
      if (!el) return;
      ev.preventDefault();
      window.parent.postMessage({ type: "mortalitree:scroll", top: el.getBoundingClientRect().top + window.scrollY }, target);
    });
  }

  /* ---------- Colour ramp (YlOrRd, as in the one-pager) ---------- */
  var RAMP = ["#ffffcc", "#ffeda0", "#fed976", "#feb24c", "#fd8d3c", "#fc4e2a", "#e31a1c", "#bd0026", "#800026"]
    .map(function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
  function rampColor(t) {
    t = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
    var i = Math.min(Math.floor(t), RAMP.length - 2), f = t - i, a = RAMP[i], b = RAMP[i + 1];
    return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")";
  }

  /* ---------- Grid geometry ----------
     Map extent matches the proposal figures: the 600 m cell grid plus one cell
     of margin on every side (78 x 69 cells). x = east, y = north.            */
  var EXT = { x0: -3356, cols: 78, yTop: 2873, rows: 69 }; // in 600 m units

  function prepare(json) {
    var half = json.cell_m === 300 ? 0.5 : 1;
    var cells = json.cells.map(function (c) {
      return {
        qx: c[0], qy: c[1], pre: c[2], dead: c[3],
        col: c[0] * half - EXT.x0,            // left edge, in 600 m units
        row: EXT.yTop - (c[1] + 1) * half,    // top edge, in 600 m units
        size: half,
        color: rampColor(c[2] ? c[3] / c[2] : 0)
      };
    });
    var index = {};
    cells.forEach(function (c) { index[c.qx + "," + c.qy] = c; });
    return { cells: cells, index: index, half: half, m: json.cell_m };
  }

  function fitCanvas(canvas) {
    var dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = w * EXT.rows / EXT.cols;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h, u: w / EXT.cols };
  }

  function drawCell(ctx, u, c, color) {
    var gap = Math.min(1, u * c.size * 0.08);
    ctx.fillStyle = color || c.color;
    ctx.fillRect(c.col * u + gap / 2, c.row * u + gap / 2, c.size * u - gap, c.size * u - gap);
  }

  var data = {};
  function load(res) {
    if (data[res]) return Promise.resolve(data[res]);
    return fetch("data/castle_" + res + ".json").then(function (r) { return r.json(); })
      .then(function (j) { data[res] = prepare(j); return data[res]; });
  }

  /* ---------- Hero: the fire counts itself in ---------- */
  var heroCanvas = document.getElementById("hero-canvas");
  var elPre = document.getElementById("count-pre"), elDead = document.getElementById("count-dead"), elPct = document.getElementById("count-pct");
  var replay = document.getElementById("replay");
  var heroAnim = null;

  function heroDrawAll(d) {
    var g = fitCanvas(heroCanvas);
    g.ctx.clearRect(0, 0, g.w, g.h);
    d.cells.forEach(function (c) { drawCell(g.ctx, g.u, c); });
  }

  function heroRun(d) {
    if (heroAnim) cancelAnimationFrame(heroAnim);
    if (reduceMotion) { heroDrawAll(d); return; }
    var g = fitCanvas(heroCanvas);
    g.ctx.clearRect(0, 0, g.w, g.h);
    var order = d.cells.slice();
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
    var dur = 2600, start = null, drawn = 0, pre = 0, dead = 0;
    replay.hidden = true;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur), eased = 1 - Math.pow(1 - p, 2.2);
      var upto = Math.round(eased * order.length);
      for (; drawn < upto; drawn++) { var c = order[drawn]; drawCell(g.ctx, g.u, c); pre += c.pre; dead += c.dead; }
      elPre.textContent = fmt(pre); elDead.textContent = fmt(dead);
      elPct.textContent = (pre ? Math.round(100 * dead / pre) : 0) + "%";
      if (p < 1) heroAnim = requestAnimationFrame(frame);
      else { heroAnim = null; replay.hidden = false; }
    }
    heroAnim = requestAnimationFrame(frame);
  }

  replay.addEventListener("click", function () { load("600m").then(heroRun); });

  /* ---------- Explorer ---------- */
  var exCanvas = document.getElementById("explore-canvas");
  var swipe = document.getElementById("swipe");
  var tip = document.getElementById("tip");
  var exRes = "600m", hover = null, exGeom = null;
  var panel = {
    where: document.getElementById("cell-where"), dead: document.getElementById("cell-dead"),
    pre: document.getElementById("cell-pre"), waffle: document.getElementById("waffle")
  };
  for (var w = 0; w < 100; w++) panel.waffle.appendChild(document.createElement("i"));
  var dots = panel.waffle.children;

  function setPanel(where, pre, dead) {
    panel.where.textContent = where;
    panel.dead.textContent = fmt(dead); panel.pre.textContent = fmt(pre);
    var k = pre ? Math.round(100 * dead / pre) : 0;
    for (var i = 0; i < 100; i++) dots[i].classList.toggle("d", i < k);
    panel.waffle.setAttribute("aria-label", k + " of every 100 trees killed");
  }
  function resetPanel() { setPanel("Whole fire", 912116, 649455); }

  function exDraw() {
    var d = data[exRes]; if (!d) return;
    exGeom = fitCanvas(exCanvas);
    var ctx = exGeom.ctx;
    ctx.fillStyle = "#f6f1e9"; ctx.fillRect(0, 0, exGeom.w, exGeom.h);
    d.cells.forEach(function (c) { drawCell(ctx, exGeom.u, c); });
    if (hover) {
      ctx.lineWidth = 2; ctx.strokeStyle = "#241d18";
      ctx.strokeRect(hover.col * exGeom.u, hover.row * exGeom.u, hover.size * exGeom.u, hover.size * exGeom.u);
    }
  }

  function cellAt(clientX, clientY) {
    var d = data[exRes]; if (!d || !exGeom) return null;
    var r = exCanvas.getBoundingClientRect();
    var x = (clientX - r.left) / exGeom.u, y = (clientY - r.top) / exGeom.u;   // 600 m units
    var qx = Math.floor((x + EXT.x0) / d.half), qy = Math.floor((EXT.yTop - y) / d.half) - 0;
    // row = yTop - (qy+1)*half  =>  qy = (yTop - row)/half - 1, with row <= y < row+half
    qy = Math.ceil((EXT.yTop - y) / d.half) - 1;
    return d.index[qx + "," + qy] || null;
  }

  function onMove(ev) {
    var c = cellAt(ev.clientX, ev.clientY);
    if (c !== hover) { hover = c; exDraw(); }
    if (!c) { tip.hidden = true; resetPanel(); return; }
    var pct = c.pre ? Math.round(100 * c.dead / c.pre) : 0;
    setPanel("One " + exRes.replace("m", " m") + " square", c.pre, c.dead);
    var sr = swipe.getBoundingClientRect();
    tip.innerHTML = "<b>" + pct + "% killed</b><br>" + fmt(c.dead) + " of " + fmt(c.pre) + " trees";
    tip.hidden = false;
    var x = ev.clientX - sr.left, y = ev.clientY - sr.top;
    var flip = x > sr.width - 180;
    tip.style.left = x + "px"; tip.style.top = y + "px";
    tip.style.transform = flip ? "translate(calc(-100% - 12px), -50%)" : "translate(12px, -50%)";
  }
  function onLeave() { hover = null; tip.hidden = true; resetPanel(); exDraw(); }

  // "Show on map" picks in the by-the-numbers list highlight one 600 m square
  function showCell(key, el) {
    var go = function () {
      if (exRes !== "600m") document.querySelector('.res-toggle button[data-res="600m"]').click();
      load("600m").then(function (d) {
        var c = d.index[key]; if (!c) return;
        hover = c; exDraw();
        setPanel("One 600 m square", c.pre, c.dead);
        document.querySelectorAll(".stat-list .pick").forEach(function (p) { p.classList.toggle("on", p === el); });
      });
    };
    go();
  }
  document.querySelectorAll(".stat-list .pick").forEach(function (el) {
    var key = el.getAttribute("data-cell");
    el.addEventListener("click", function () { showCell(key, el); if (swipe.getBoundingClientRect().top < 0) swipe.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); });
    el.addEventListener("mouseenter", function () { showCell(key, el); });
    el.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); showCell(key, el); } });
  });
  exCanvas.addEventListener("pointermove", onMove);
  exCanvas.addEventListener("pointerdown", onMove);
  exCanvas.addEventListener("pointerleave", onLeave);

  document.querySelectorAll(".res-toggle button").forEach(function (b) {
    b.addEventListener("click", function () {
      exRes = b.getAttribute("data-res"); hover = null;
      document.querySelectorAll(".res-toggle button").forEach(function (o) {
        var on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-pressed", on ? "true" : "false");
      });
      load(exRes).then(exDraw);
    });
  });

  /* ---------- Swipe dividers ---------- */
  function makeSwipe(box, input, grabEl) {
    function set(v) { v = Math.max(0, Math.min(100, v)); input.value = v; box.style.setProperty("--pos", v + "%"); }
    input.addEventListener("input", function () { set(+input.value); });
    var dragging = false;
    function fromEvent(ev) { var r = box.getBoundingClientRect(); set(100 * (ev.clientX - r.left) / r.width); }
    grabEl.addEventListener("pointerdown", function (ev) {
      dragging = true; grabEl.setPointerCapture(ev.pointerId); fromEvent(ev); ev.preventDefault();
    });
    grabEl.addEventListener("pointermove", function (ev) { if (dragging) fromEvent(ev); });
    grabEl.addEventListener("pointerup", function () { dragging = false; });
    grabEl.addEventListener("pointercancel", function () { dragging = false; });
    set(+input.value);
  }
  makeSwipe(swipe, document.getElementById("swipe-range"), document.querySelector("#swipe-line span"));
  var ba = document.getElementById("ba");
  makeSwipe(ba, ba.querySelector("input"), ba);

  /* ---------- Context map: grid, roads and contours, with leader lines to the tile ---------- */
  var TILE = { x: 18, y: 29, w: 2, h: 2 }; // the magnified 1.2 km tile, in 600 m cell units
  var ctxMap = document.getElementById("context-map");
  var leaders = document.getElementById("leaders");
  var tileFig = document.getElementById("tile-fig");
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

  function drawLeaders() {
    var box = ctxMap && ctxMap.querySelector(".tile-box"), img = tileFig && tileFig.querySelector(".tile-shot img");
    if (!box || !img) return;
    var f = tileFig.getBoundingClientRect(), a = img.getBoundingClientRect(), b = box.getBoundingClientRect();
    var stacked = b.top > a.bottom; // narrow screens: map sits below the photo
    var pairs = stacked
      ? [[a.left, a.bottom, b.left, b.top], [a.right, a.bottom, b.right, b.top]]
      : [[a.right, a.top, b.left, b.top], [a.right, a.bottom, b.left, b.bottom]];
    leaders.innerHTML = "";
    pairs.forEach(function (p) {
      leaders.appendChild(svgEl("line", { x1: p[0] - f.left, y1: p[1] - f.top, x2: p[2] - f.left, y2: p[3] - f.top }));
    });
  }

  if (ctxMap) {
    Promise.all([load("600m"), fetch("data/castle_context.json").then(function (r) { return r.json(); })]).then(function (res) {
      var grid = res[0], ctx = res[1];
      var gC = svgEl("g", {}), gR = svgEl("g", {});
      ctx.contours.forEach(function (c) {
        gC.appendChild(svgEl("path", { d: c.d, "class": "contour" + (c.z % 1000 === 0 ? " index" : "") }));
      });
      ["track", "minor", "major"].forEach(function (k) {
        if (ctx.roads[k]) gR.appendChild(svgEl("path", { d: ctx.roads[k], "class": "road " + k }));
      });
      var d = "";
      grid.cells.forEach(function (c) { d += "M" + c.col + " " + c.row + "h1v1h-1z"; });
      ctxMap.appendChild(gC);
      ctxMap.appendChild(gR);
      ctxMap.appendChild(svgEl("path", { d: d, "class": "grid" }));
      ctxMap.appendChild(svgEl("rect", { x: TILE.x, y: TILE.y, width: TILE.w, height: TILE.h, "class": "tile-box" }));
      drawLeaders();
      var img = tileFig.querySelector(".tile-shot img");
      if (img && !img.complete) img.addEventListener("load", drawLeaders);
      if ("ResizeObserver" in window) new ResizeObserver(drawLeaders).observe(tileFig);
    });
  }

  /* ---------- California progress ---------- */
  var ca = CFG.california2020;
  var prog = document.getElementById("ca-progress");
  if (ca && prog) {
    var pct = 100 * ca.firesDone / ca.firesTotal;
    prog.querySelector(".progress-text").textContent =
      ca.firesDone + " of " + ca.firesTotal + " fires complete, " + (ca.treesCounted / 1e6).toFixed(1) +
      " million trees counted (" + ca.asOf + ").";
    var fill = prog.querySelector(".progress-fill");
    var show = function () { fill.style.width = pct + "%"; };
    if ("IntersectionObserver" in window && !reduceMotion) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { show(); io.disconnect(); } }, { threshold: 0.4 });
      io.observe(prog);
    } else show();
  }

  /* ---------- Team: photos and emails ---------- */
  var photos = CFG.teamPhotos || {};
  document.querySelectorAll(".member").forEach(function (li) {
    var src = photos[li.getAttribute("data-id")];
    if (!src) return;
    var img = new Image();
    img.alt = "";
    img.onload = function () { var av = li.querySelector(".avatar"); av.textContent = ""; av.appendChild(img); };
    img.src = src;
  });
  // Addresses are assembled here rather than written in the page, to keep them away from scrapers.
  document.querySelectorAll("a.mail").forEach(function (a) {
    var addr = a.getAttribute("data-user") + "@" + a.getAttribute("data-domain");
    a.href = "mailto:" + addr;
    a.title = addr;
    a.textContent = "";
    a.append(a.getAttribute("data-user"), document.createElement("wbr"), "@" + a.getAttribute("data-domain"));
  });

  /* ---------- Start ---------- */
  resetPanel();
  load("600m").then(function (d) { heroRun(d); exDraw(); })
    .catch(function () {
      // Data could not load (e.g. opened from disk). Keep the final numbers and show the static figure.
      heroCanvas.insertAdjacentHTML("afterend", '<img src="assets/img/castle-mortality-600m.webp" alt="">');
      heroCanvas.remove(); replay.hidden = true;
    });

  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(function () { if (data["600m"] && !heroAnim) heroDrawAll(data["600m"]); exDraw(); }, 120);
  });
})();
