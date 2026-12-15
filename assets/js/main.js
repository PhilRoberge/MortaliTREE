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

  /* ---------- Colorblind mode: swaps every red–green pair (tree dots, the waffle, the MTBS classes)
     for blue / vermilion / amber colours that stay distinct with red–green colour blindness.
     The YlOrRd ramp stays: it runs light to dark, so it reads by lightness alone. ---------- */
  var cbButtons = document.querySelectorAll(".cb-toggle");
  function setColorblind(on, remember) {
    document.documentElement.classList.toggle("cb", on);
    cbButtons.forEach(function (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); });
    document.querySelectorAll("[data-cb]").forEach(function (el) {
      if (el.dataset.std === undefined) el.dataset.std = el.textContent;
      el.textContent = on ? el.dataset.cb : el.dataset.std;
    });
    document.querySelectorAll("img[data-cb-src]").forEach(function (img) {
      if (img.dataset.stdSrc === undefined) { img.dataset.stdSrc = img.getAttribute("src"); img.dataset.stdAlt = img.alt; }
      img.src = on ? img.dataset.cbSrc : img.dataset.stdSrc;
      if (img.dataset.cbAlt) img.alt = on ? img.dataset.cbAlt : img.dataset.stdAlt;
    });
    document.querySelectorAll("[data-cb-bg]").forEach(function (el) {
      if (el.dataset.stdBg === undefined) el.dataset.stdBg = el.style.background;
      el.style.background = on ? el.dataset.cbBg : el.dataset.stdBg;
    });
    if (remember) { try { localStorage.setItem("mortalitree-colorblind", on ? "1" : "0"); } catch (e) {} }
  }
  cbButtons.forEach(function (b) {
    b.addEventListener("click", function () { setColorblind(!document.documentElement.classList.contains("cb"), true); });
  });
  (function () {
    var on = /[?&]colorblind=1\b/.test(location.search);
    try { on = on || localStorage.getItem("mortalitree-colorblind") === "1"; } catch (e) {}
    if (on) setColorblind(true, false);
  })();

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

  /* ---------- Explorer ---------- */
  var exCanvas = document.getElementById("explore-canvas");
  var swipe = document.getElementById("swipe");
  var tip = document.getElementById("tip");
  var exRes = "600m", hover = null, exGeom = null, intro = null, skipPlay = false;
  function skipNextPlay() {
    // called when a "Show on map" link sends the reader to a blank, off-screen map
    if (intro && !intro.demo && swipe.classList.contains("counting") && !intro.raf) { skipPlay = true; finishIntro(); }
  }
  var panel = {
    where: document.getElementById("cell-where"), dead: document.getElementById("cell-dead"), pct: document.getElementById("cell-pct"),
    pre: document.getElementById("cell-pre"), waffle: document.getElementById("waffle")
  };
  for (var w = 0; w < 100; w++) panel.waffle.appendChild(document.createElement("i"));
  var dots = panel.waffle.children;

  function setPanel(where, pre, dead) {
    panel.where.textContent = where;
    panel.dead.textContent = fmt(dead); panel.pre.textContent = fmt(pre);
    var k = pre ? Math.round(100 * dead / pre) : 0;
    panel.pct.textContent = k + "%";
    for (var i = 0; i < 100; i++) dots[i].classList.toggle("d", i < k);
    panel.waffle.setAttribute("aria-label", k + " of every 100 trees killed");
  }
  function resetPanel() { setPanel("Whole fire", 912116, 649455); }

  function exDraw() {
    var d = data[exRes]; if (!d || (intro && !intro.demo)) return;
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
    if (intro && !intro.demo) return; // the panel is busy building itself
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
  function onLeave() { if (intro && !intro.demo) return; hover = null; tip.hidden = true; resetPanel(); exDraw(); }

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
    el.addEventListener("click", function () { skipNextPlay(); showCell(key, el); if (swipe.getBoundingClientRect().top < 0) swipe.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); });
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
    return set;
  }
  var setSwipe = makeSwipe(swipe, document.getElementById("swipe-range"), document.querySelector("#swipe-line span"));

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
        gC.appendChild(svgEl("path", { d: c.d, pathLength: 1, "class": "contour" + (c.z % 1000 === 0 ? " index" : "") }));
      });
      ["track", "minor", "major"].forEach(function (k) {
        if (ctx.roads[k]) gR.appendChild(svgEl("path", { d: ctx.roads[k], pathLength: 1, "class": "road " + k }));
      });
      var d = "";
      grid.cells.forEach(function (c) { d += "M" + c.col + " " + c.row + "h1v1h-1z"; });
      ctxMap.appendChild(gC);
      ctxMap.appendChild(gR);
      ctxMap.appendChild(svgEl("path", { d: d, pathLength: 1, "class": "grid" }));
      ctxMap.appendChild(svgEl("rect", { x: TILE.x, y: TILE.y, width: TILE.w, height: TILE.h, "class": "tile-box" }));
      drawLeaders();
      var img = tileFig.querySelector(".tile-shot img");
      if (img && !img.complete) img.addEventListener("load", drawLeaders);
      if ("ResizeObserver" in window) new ResizeObserver(drawLeaders).observe(tileFig);
    });
  }

  /* ---------- How it works: animated dots (step 2) and squares (step 3) ---------- */
  var dots22 = document.getElementById("dots22"), cellsSvg = document.getElementById("cells");
  if (dots22 || cellsSvg) {
    fetch("data/how_patch.json").then(function (r) { return r.json(); }).then(function (P) {
      if (dots22) {
        var frag = document.createDocumentFragment();
        /* every tree is drawn green; the ones that died get a red twin on top that cross-dissolves in, all in sync */
        P.dots.forEach(function (d) {
          var at = { cx: d[0], cy: d[1], r: Math.max(2.6, d[2]) };
          frag.appendChild(svgEl("circle", at));
          if (d[3]) { at["class"] = "r"; frag.appendChild(svgEl("circle", at)); }
        });
        dots22.appendChild(frag);
      }
      if (cellsSvg) {
        var n = P.cells.length, w = P.size / n;
        P.cells.forEach(function (row, i) {
          row.forEach(function (col, j) {
            var rc = svgEl("rect", { x: (j * w).toFixed(2), y: (i * w).toFixed(2), width: w.toFixed(2), height: w.toFixed(2), fill: col });
            cellsSvg.appendChild(rc);
          });
        });
      }
      if ("IntersectionObserver" in window && !reduceMotion) {
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            var svg = e.target.querySelector("svg");
            if (e.isIntersecting) svg.classList.add("play");
            else if (svg.id === "dots22") svg.classList.remove("play");
            else svg.classList.remove("play");
          });
        }, { threshold: 0.35 });
        if (dots22) io.observe(dots22.closest(".ba"));
        if (cellsSvg) io.observe(cellsSvg.parentNode);
      } else {
        [dots22, cellsSvg].forEach(function (el) { if (el) el.classList.add("play"); });
      }
    });
  }

  /* ---------- California progress ---------- */
  var ca = CFG.california2020;
  var prog = document.getElementById("ca-progress");
  var fill = document.getElementById("ca-fill");
  if (ca && prog && fill) {
    var frac = ca.firesDone / ca.firesTotal;
    prog.textContent = ca.firesDone + " of " + ca.firesTotal + " fires complete, " +
      (ca.treesCounted / 1e6).toFixed(1) + " million trees counted (" + ca.asOf + ").";
    /* the solid stretch of the line toward the next stage shows the share of fires done */
    var target = "calc((100% + 16px) * " + frac.toFixed(4) + ")";
    var show = function () { fill.style.width = target; };
    if ("IntersectionObserver" in window && !reduceMotion) {
      new IntersectionObserver(function (es) {
        var e = es[es.length - 1];
        if (e.isIntersecting && e.intersectionRatio >= 0.4) show();
        else if (!e.isIntersecting) fill.style.width = "0";
      }, { threshold: [0, 0.4] }).observe(fill.parentNode);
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
  // Bios: each name is a toggle; the full bio replaces that person's short title in place, and the other cards step back.
  var teamGrid = document.getElementById("team-grid");
  if (teamGrid) {
    var toggles = teamGrid.querySelectorAll(".bio-toggle");
    var openId = null;
    function showBio(id) {
      openId = id;
      toggles.forEach(function (b) {
        var bid = b.getAttribute("aria-controls").replace("bio-", "");
        var on = bid === id, li = b.closest(".member");
        b.setAttribute("aria-expanded", on ? "true" : "false");
        li.classList.toggle("open", on);
        var bio = document.getElementById("bio-" + bid);
        if (bio) bio.setAttribute("aria-hidden", on ? "false" : "true");
      });
      teamGrid.classList.toggle("has-open", !!id);
      sizeOpenCard();
    }
    // widen the open card to about two columns, shifting it left if it would run past the grid's right edge
    function sizeOpenCard() {
      teamGrid.querySelectorAll(".member").forEach(function (li) { li.style.removeProperty("--open-w"); li.style.removeProperty("--open-shift"); });
      if (!openId) return;
      var li = teamGrid.querySelector('.member[data-id="' + openId + '"]');
      var gs = teamGrid.getBoundingClientRect(), cs = getComputedStyle(teamGrid);
      var cols = cs.gridTemplateColumns.split(" ").length, gap = parseFloat(cs.columnGap) || 0;
      var colW = (gs.width - gap * (cols - 1)) / cols;
      var idx = Array.prototype.indexOf.call(teamGrid.querySelectorAll(".member"), li);
      var left = gs.left + (idx % cols) * (colW + gap);
      // the card's padding (26px a side) sits outside --open-w; keep its outer edge 12px inside the window
      var pad = 26, minX = 12, maxX = document.documentElement.clientWidth - 12;
      var w = Math.min(gs.width, Math.max(colW, 600), maxX - minX - 2 * pad);
      var shift = Math.min(0, gs.right - (left + w), maxX - pad - w - left);
      shift = Math.max(shift, minX + pad - left);
      li.style.setProperty("--open-w", w + "px");
      li.style.setProperty("--open-shift", shift + "px");
    }
    window.addEventListener("resize", function () { if (openId) sizeOpenCard(); });
    toggles.forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var id = b.getAttribute("aria-controls").replace("bio-", "");
        showBio(openId === id ? null : id);
      });
    });
    // clicking a faded card (anywhere but its links) brings that person forward
    teamGrid.querySelectorAll(".member").forEach(function (li) {
      var x = document.createElement("button");
      x.type = "button"; x.className = "bio-close"; x.setAttribute("aria-label", "Close bio"); x.innerHTML = "&times;";
      x.addEventListener("click", function (e) { e.stopPropagation(); showBio(null); });
      li.appendChild(x);
      li.addEventListener("click", function (e) {
        if (!openId || li.classList.contains("open") || e.target.closest("a")) return;
        showBio(li.getAttribute("data-id"));
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && openId) {
        var t = teamGrid.querySelector('.bio-toggle[aria-controls="bio-' + openId + '"]');
        showBio(null); if (t) t.focus();
      }
    });
    // clicking outside the team grid closes the open bio
    document.addEventListener("click", function (e) { if (openId && !teamGrid.contains(e.target)) showBio(null); });
  }

  // Addresses are assembled here rather than written in the page, to keep them away from scrapers.
  document.querySelectorAll("a.mail").forEach(function (a) {
    var addr = a.getAttribute("data-user") + "@" + a.getAttribute("data-domain");
    a.href = "mailto:" + addr;
    a.title = addr;
    a.textContent = "";
    a.append(a.getAttribute("data-user"), document.createElement("wbr"), "@" + a.getAttribute("data-domain"));
  });

  /* ---------- Scroll reveals: each block eases in as it arrives, and resets once it has left the screen,
     so it plays again whether the reader scrolls down or back up. Works inside the Squarespace iframe too:
     IntersectionObserver measures against the top-level page's viewport. ---------- */
  var canReveal = "IntersectionObserver" in window && !reduceMotion;
  function onEnterLeave(el, ratio, enter, leave) {
    var inside = false;
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      if (!inside && e.isIntersecting && e.intersectionRatio >= ratio) { inside = true; enter(); }
      else if (inside && !e.isIntersecting) { inside = false; leave(); }
    }, { threshold: [0, ratio] }).observe(el);
  }
  if (canReveal) {
    document.documentElement.classList.add("rv-on");
    [
      [".hero-title > *, .hero-intro > *", 110],
      [".band .wrap > h2, .band .wrap > .lede", 90],
      [".pstats > p", 70], ["#problem .prose > p", 90], ["#problem table.compare", 0],
      ["#tile-fig", 0], ["#how .steps > li", 120], ["#scale .ladder > li", 120],
      ["#impact .impact-col", 140], ["#team .member", 90],
      [".bench > figure", 140], ["#sources .wrap > *:not(h2)", 0]
    ].forEach(function (g) {
      var seen = new Map();
      document.querySelectorAll(g[0]).forEach(function (el) {
        var n = seen.get(el.parentNode) || 0; seen.set(el.parentNode, n + 1);
        el.classList.add("rv"); el.style.setProperty("--d", (n * g[1]) + "ms");
        onEnterLeave(el, 0.12, function () { el.classList.add("in"); }, function () { el.classList.remove("in"); });
      });
    });
    document.querySelectorAll(".hist .hcol").forEach(function (c, i) { c.style.setProperty("--hd", (i * 55) + "ms"); });
  }

  /* ---------- Opening: the map pixelates in, the counters climb, then the divider shows itself off ---------- */
  var replay = document.getElementById("replay"), hint = document.getElementById("swipe-hint");
  var REST = 50;
  var cellPanel = document.querySelector(".cell-panel");
  [].forEach.call(cellPanel.querySelectorAll(".waffle-key, .numbers h3, .stat-list > div, .numbers .fine"), function (el, i) {
    el.classList.add("fade"); el.style.setProperty("--i", i);
  });
  // Fade the key, note and numbers in one after another; `step` is the gap between them
  function panelFadeIn(step) {
    cellPanel.style.setProperty("--step", step + "ms");
    void cellPanel.offsetWidth; // commit the hidden state so the fade actually runs
    cellPanel.classList.remove("hold");
  }
  function panelHold(on) {
    cellPanel.classList.toggle("hold", on);
    panel.waffle.classList.toggle("building", on);
    if (on) for (var i = 0; i < 100; i++) dots[i].classList.remove("on");
  }
  function setCounts() {} // the tally now lives in the panel and is driven by setPanel
  function finishIntro() {
    if (!intro) return;
    cancelAnimationFrame(intro.raf); intro = null; swipe.classList.remove("counting");
    panelHold(false); panelFadeIn(40); resetPanel();
    setSwipe(REST); setCounts(912116, 649455); exDraw(); replay.hidden = false;
  }
  function stopDemo() {
    if (intro && intro.demo) { cancelAnimationFrame(intro.raf); intro = null; exDraw(); replay.hidden = false; }
    swipe.classList.add("touched");
  }
  // Quintic in-out: a speed ramp that eases off the mark, rushes through the middle and lands softly
  var ease = function (t) { return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2; };

  function demoSlider() {
    // Right edge -> far left (revealing MTBS) -> a beat -> back to the middle, each leg speed-ramped
    var keys = [[100, 0], [100, 80], [0, 780], [0, 940], [REST, 1440]], t0 = null;
    intro = { demo: true, raf: 0 };
    swipe.classList.add("demo");
    function step(ts) {
      if (!intro) return;
      if (t0 === null) t0 = ts;
      var t = ts - t0, k = 1;
      while (k < keys.length - 1 && t > keys[k][1]) k++;
      var a = keys[k - 1], b = keys[k], f = b[1] > a[1] ? Math.min(1, Math.max(0, (t - a[1]) / (b[1] - a[1]))) : 1;
      setSwipe(a[0] + (b[0] - a[0]) * ease(f));
      if (t < keys[keys.length - 1][1]) intro.raf = requestAnimationFrame(step);
      else { intro = null; swipe.classList.remove("demo"); replay.hidden = false; }
    }
    intro.raf = requestAnimationFrame(step);
  }

  function blankCastle() {
    if (reduceMotion || !data["600m"]) return;
    if (intro) cancelAnimationFrame(intro.raf);
    intro = { demo: false, raf: 0 }; // holds exDraw off until the next count-in
    hover = null; tip.hidden = true;
    swipe.classList.remove("demo"); swipe.classList.add("counting"); setSwipe(100);
    var g = fitCanvas(exCanvas); g.ctx.fillStyle = "#f6f1e9"; g.ctx.fillRect(0, 0, g.w, g.h);
    panelHold(true); setPanel("Whole fire", 0, 0);
    document.querySelectorAll(".stat-list .pick").forEach(function (p) { p.classList.remove("on"); });
  }

  function countIn() {
    if (exRes !== "600m") document.querySelector('.res-toggle button[data-res="600m"]').click();
    if (intro) cancelAnimationFrame(intro.raf);
    intro = null; hover = null; resetPanel();
    var d = data["600m"];
    if (reduceMotion) { setSwipe(REST); setCounts(912116, 649455); exDraw(); return; }
    replay.hidden = true;
    swipe.classList.remove("touched");
    setSwipe(100); // MortaliTREE fills the frame while it counts in
    swipe.classList.add("counting");
    var g = fitCanvas(exCanvas);
    g.ctx.fillStyle = "#f6f1e9"; g.ctx.fillRect(0, 0, g.w, g.h);
    var order = d.cells.slice();
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
    var dur = 1500, start = null, drawn = 0, pre = 0, dead = 0; // the map fills in 1.5 s
    intro = { demo: false, raf: 0 };
    // the panel's 100 dots arrive in their own random order, in step with the squares
    panelHold(true); setPanel("Whole fire", 0, 0);
    panelFadeIn(110); // the numbers arrive alongside the dots, spread across the fill
    var killedDots = 71, rank = [];
    for (var r = 0; r < 100; r++) { rank.push(r); dots[r].classList.toggle("d", r < killedDots); }
    for (var q = 99; q > 0; q--) { var s2 = Math.floor(Math.random() * (q + 1)); var tq = rank[q]; rank[q] = rank[s2]; rank[s2] = tq; }
    var dotsOn = 0;
    function frame(ts) {
      if (!intro) return;
      if (start === null) start = ts;
      // gentle ease-in-out so the squares arrive steadily rather than all at once
      var p = Math.min(1, (ts - start) / dur), eased = 0.5 - Math.cos(Math.PI * p) / 2;
      var upto = Math.round(eased * order.length);
      for (; drawn < upto; drawn++) { var c = order[drawn]; drawCell(g.ctx, g.u, c); pre += c.pre; dead += c.dead; }
      panel.dead.textContent = fmt(dead); panel.pre.textContent = fmt(pre); panel.pct.textContent = (pre ? Math.round(100 * dead / pre) : 0) + "%";
      for (var want = Math.round(eased * 100); dotsOn < want; dotsOn++) dots[rank[dotsOn]].classList.add("on");
      if (p < 1) intro.raf = requestAnimationFrame(frame);
      else {
        intro = null; swipe.classList.remove("counting"); setCounts(912116, 649455);
        panelHold(false); resetPanel(); exDraw();
        setTimeout(function () { if (!intro && !swipe.classList.contains("touched")) demoSlider(); }, 150);
      }
    }
    intro.raf = requestAnimationFrame(frame);
  }

  // Any hand on the divider, the size toggle or the map ends the show
  document.querySelector("#swipe-line span").addEventListener("pointerdown", stopDemo);
  document.getElementById("swipe-range").addEventListener("keydown", stopDemo);
  document.querySelectorAll(".res-toggle button").forEach(function (b) { b.addEventListener("click", function () { if (intro && !intro.demo) finishIntro(); else stopDemo(); }, true); });
  exCanvas.addEventListener("pointerdown", function () { if (intro && !intro.demo) finishIntro(); });
  replay.addEventListener("click", function () { load("600m").then(countIn); });

  /* ---------- Start ---------- */
  resetPanel();
  load("600m").then(function () {
    // Play the opening whenever the map comes on screen (straight away on desktop, after a scroll on phones),
    // and again each time the reader scrolls away and comes back
    if (!canReveal) { countIn(); return; }
    blankCastle();
    // The map and its panel count as one block (on phones the panel sits below the map):
    // it plays when either comes into view and resets only once both have left the screen
    var shown = new Map(), armed = true;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && e.intersectionRatio >= 0.1) shown.set(e.target, true);
        else if (!e.isIntersecting) shown.set(e.target, false);
      });
      var any = shown.get(swipe) || shown.get(cellPanel);
      if (any && armed) { armed = false; if (skipPlay) skipPlay = false; else countIn(); }
      else if (!armed && shown.get(swipe) === false && shown.get(cellPanel) === false) { armed = true; skipPlay = false; blankCastle(); }
    }, { threshold: [0, 0.1] });
    io.observe(swipe); io.observe(cellPanel);
  }).catch(function () { setCounts(912116, 649455); });

  var rt, lastW = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW) return; // the embed growing taller is not a reason to stop the show
    lastW = window.innerWidth;
    clearTimeout(rt);
    rt = setTimeout(function () { if (intro && !intro.demo && intro.raf) finishIntro(); exDraw(); }, 120);
  });
})();
