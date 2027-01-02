/* Liquid Glass – Extras für den Granit Launcher.
   Rein additiv und defensiv: bricht nie den restlichen Launcher.
   1) Cursor-Licht: ein Spiegelglanz, der dem Zeiger folgt.
   2) Schnellsuche (Strg/⌘ + K): springt zu jeder Seite der Seitenleiste. */
(function () {
  "use strict";

  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  ready(function () {
    try { setupCursorLight(); } catch (e) { console.warn("[liquid] cursor-light:", e); }
    try { setupCommandPalette(); } catch (e) { console.warn("[liquid] command-palette:", e); }
  });

  /* ---- 1) Cursor-Licht -------------------------------------------------- */
  function setupCursorLight() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var el = document.createElement("div");
    el.className = "lq-light";
    document.body.appendChild(el);
    var lx = window.innerWidth / 2, ly = window.innerHeight * 0.4, pending = false;
    window.addEventListener("pointermove", function (e) {
      lx = e.clientX; ly = e.clientY;
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        el.style.setProperty("--lx", lx + "px");
        el.style.setProperty("--ly", ly + "px");
      });
    }, { passive: true });
  }

  /* ---- 2) Schnellsuche (Strg/⌘ + K) ------------------------------------ */
  function setupCommandPalette() {
    var ov = document.createElement("div");
    ov.className = "cmdk-ov";
    ov.innerHTML =
      '<div class="cmdk" role="dialog" aria-label="Schnellsuche">' +
        '<div class="cmdk-in"><svg><use href="#i-globe"/></svg>' +
          '<input type="text" id="cmdk-input" placeholder="Seite suchen … (z. B. Mods, Shop, Freunde)" autocomplete="off" spellcheck="false"></div>' +
        '<div class="cmdk-list" id="cmdk-list"></div>' +
        '<div class="cmdk-foot">' +
          '<span><kbd>↑</kbd><kbd>↓</kbd> wählen</span>' +
          '<span><kbd>↵</kbd> öffnen</span>' +
          '<span><kbd>Esc</kbd> schließen</span>' +
          '<span style="margin-left:auto"><kbd>Strg</kbd>+<kbd>K</kbd></span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);

    var input = ov.querySelector("#cmdk-input");
    var list = ov.querySelector("#cmdk-list");
    var items = [], active = 0, open = false;

    function collect() {
      var navs = Array.prototype.slice.call(document.querySelectorAll(".nav[data-page]"));
      return navs
        .filter(function (n) { return !n.classList.contains("hidden") && n.offsetParent !== null; })
        .map(function (n) {
          var label = (n.textContent || "").replace(/\s+/g, " ").trim();
          var use = n.querySelector("svg use");
          var icon = use ? (use.getAttribute("href") || use.getAttribute("xlink:href")) : "#i-globe";
          return { label: label, icon: icon || "#i-globe", nav: n };
        })
        .filter(function (it) { return it.label; });
    }

    function render(q) {
      q = (q || "").toLowerCase().trim();
      var all = collect();
      items = q ? all.filter(function (it) { return it.label.toLowerCase().indexOf(q) !== -1; }) : all;
      active = 0;
      if (!items.length) { list.innerHTML = '<div class="cmdk-empty">Nichts gefunden.</div>'; return; }
      list.innerHTML = "";
      items.forEach(function (it, i) {
        var row = document.createElement("div");
        row.className = "cmdk-item" + (i === active ? " active" : "");
        row.innerHTML = '<svg><use href="' + it.icon + '"/></svg><span>' + escapeHtml(it.label) + "</span><small>Seite</small>";
        row.addEventListener("click", function () { choose(i); });
        row.addEventListener("mousemove", function () { if (active !== i) setActive(i); });
        list.appendChild(row);
      });
    }

    function setActive(i) {
      active = i;
      Array.prototype.forEach.call(list.children, function (c, idx) { c.classList.toggle("active", idx === active); });
      var a = list.children[active];
      if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
    }

    function choose(i) {
      var it = items[i];
      close();
      if (it) { try { it.nav.click(); } catch (e) {} }
    }

    function openPal() {
      open = true;
      ov.classList.add("open");
      input.value = "";
      render("");
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
    }

    function close() { open = false; ov.classList.remove("open"); }

    input.addEventListener("input", function () { render(input.value); });
    ov.addEventListener("mousedown", function (e) { if (e.target === ov) close(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(active + 1, items.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
      else if (e.key === "Enter") { e.preventDefault(); choose(active); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
    });
    window.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        open ? close() : openPal();
      } else if (e.key === "Escape" && open) {
        close();
      }
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
})();
