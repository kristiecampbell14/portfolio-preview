/* Shared behavior for every page: theme switch, menu, header, contact links, reveal-on-scroll. */
(function () {
  const S = window.SITE;

  // Light/dark switch. The script in <head> already set data-theme before the
  // first paint. This keeps the buttons in step, remembers a click, and
  // follows the device setting for as long as the visitor hasn't picked.
  // Canvases that bake colours in (the dot field) listen for "themechange".
  const root = document.documentElement;
  const themeButtons = [...document.querySelectorAll("[data-theme-toggle]")];
  const savedTheme = () => {
    try {
      const t = localStorage.getItem("theme");
      return t === "light" || t === "dark" ? t : null;
    } catch (e) {
      return null;
    }
  };
  // The button's visible word names where a click takes you ("Dark" on the
  // light page), so its spoken name says the same: "Switch to dark mode".
  const syncThemeButtons = () => {
    const dark = root.dataset.theme === "dark";
    themeButtons.forEach((b) => b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode"));
  };
  const applyTheme = (theme) => {
    if (root.dataset.theme === theme) return;
    const swap = () => {
      root.dataset.theme = theme;
      syncThemeButtons();
      document.dispatchEvent(new CustomEvent("themechange", { detail: { theme } }));
    };
    // a quick crossfade where the browser can do one, an instant swap otherwise
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !still) document.startViewTransition(swap);
    else swap();
  };
  themeButtons.forEach((b) =>
    b.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("theme", next); } catch (e) { /* still switches, just not remembered */ }
      applyTheme(next);
    })
  );
  const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");
  deviceDark.addEventListener("change", (e) => {
    if (!savedTheme()) applyTheme(e.matches ? "dark" : "light");
  });
  // a page restored from the back/forward cache missed any switch made since
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) applyTheme(savedTheme() || (deviceDark.matches ? "dark" : "light"));
  });
  syncThemeButtons();

  // Menu
  const toggle = document.querySelector("[data-menu-toggle]");
  const menu = document.querySelector("[data-menu]");
  if (toggle && menu) {
    menu.hidden = false;
    const setOpen = (open) => {
      menu.classList.toggle("is-open", open);
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.querySelector(".sr-only").textContent = open ? "Close menu" : "Menu";
      if (open) setTimeout(() => menu.querySelector("a")?.focus({ preventScroll: true }), 300);
    };
    toggle.addEventListener("click", () => setOpen(!menu.classList.contains("is-open")));
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
    });
  }

  // Header gets a solid background once you've scrolled past the intro
  const header = document.querySelector("[data-header]");
  const intro = document.querySelector("[data-intro]");
  if (header) {
    let threshold = 10;
    const measure = () => {
      threshold = intro ? intro.offsetHeight - window.innerHeight * 0.9 : 10;
    };
    const onScroll = () => header.classList.toggle("is-solid", window.scrollY > threshold);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    measure();
    onScroll();
  }

  // Inline nav: mark the section you are actually in. The link list is the
  // source of truth, so a new section in the header joins the spy for free.
  // Story pages build their nav after this file runs, so they call it too;
  // `onChange` hears about the link that just became current. With
  // `through`, a section runs on until the next one starts, so anything
  // between two anchors (an outcome band, say) counts toward the first.
  window.wireNavSpy = function (inlineNav, onChange, opts = {}) {
    const spy = [...inlineNav.querySelectorAll('a[href^="#"]')]
      .map((a) => ({ a, el: document.getElementById(a.getAttribute("href").slice(1)) }))
      .filter((t) => t.el);
    const introEl = document.querySelector("[data-intro]");

    // Whichever section fills the most screen is the one being read. Judging
    // by how much is on screen rather than by where a section's top sits
    // means the pill moves when the view does, and it needs no special case
    // at either end: the last section wins once it dominates, even though the
    // page runs out of scroll before it could ever reach the top.
    //
    // About is the exception. It is pinned inside the sticky intro, so its
    // own box never moves and the intro's box stands in for it. It stays out
    // of the running until the layer has crossfaded in, so the hero is not
    // labelled About.
    const rangeOf = (t, i) => {
      if (introEl && introEl !== t.el && introEl.contains(t.el)) {
        const r = introEl.getBoundingClientRect();
        const travel = Math.max(1, introEl.offsetHeight - window.innerHeight);
        return -r.top / travel >= 0.5 ? r : null;
      }
      const r = t.el.getBoundingClientRect();
      const next = spy[i + 1];
      return opts.through && next ? { top: r.top, bottom: next.el.getBoundingClientRect().top } : r;
    };

    let spyQueued = false, last = null;
    const markActive = () => {
      spyQueued = false;
      const vh = window.innerHeight;
      let current = null, most = 0;
      spy.forEach((t, i) => {
        const r = rangeOf(t, i);
        if (!r) return;
        const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        // ties go to the later section, so the nav keeps moving forward
        if (visible > 0 && visible >= most) { most = visible; current = t; }
      });
      spy.forEach((t) => {
        if (t === current) t.a.setAttribute("aria-current", "true");
        else t.a.removeAttribute("aria-current");
      });
      if (onChange && current !== last) { last = current; onChange(current && current.a); }
    };
    const queueSpy = () => {
      if (!spyQueued) { spyQueued = true; requestAnimationFrame(markActive); }
    };
    window.addEventListener("scroll", queueSpy, { passive: true });
    window.addEventListener("resize", queueSpy);
    markActive();
  };
  const inlineNav = document.querySelector("[data-nav-inline]");
  if (inlineNav) window.wireNavSpy(inlineNav);

  // Contact links + year
  document.querySelectorAll("[data-email]").forEach((a) => (a.href = "mailto:" + S.email));
  document.querySelectorAll("[data-linkedin]").forEach((a) => (a.href = S.linkedin));
  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

  // Reveal on scroll
  let pending = [], revealQueued = false;
  function checkReveals() {
    revealQueued = false;
    const limit = window.innerHeight * 0.9;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top < limit) { el.classList.add("in"); return false; }
      return true;
    });
  }
  const queueReveals = () => { if (!revealQueued) { revealQueued = true; requestAnimationFrame(checkReveals); } };
  window.addEventListener("scroll", queueReveals, { passive: true });
  window.addEventListener("resize", queueReveals);
  window.observeReveals = function (root) {
    pending.push(...(root || document).querySelectorAll(".reveal:not(.in)"));
    checkReveals();
  };
  window.observeReveals();

  window.escapeHTML = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Browser-mockup markup, shared by the carousel and project pages
  window.browserMock = function (p, imgSrc, eager) {
    const e = window.escapeHTML;
    const view = imgSrc
      ? `<img src="${e(imgSrc)}" alt="${e(p.title)} screenshot" ${eager ? "" : 'loading="lazy"'} />`
      : `<div class="placeholder" data-accent="${e(p.accent || "forest")}">
           <svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5" /></svg>
           <span>Cover coming soon</span>
         </div>`;
    return `<div class="browser">
      <div class="browser__bar"><span class="browser__dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="browser__url">${e(p.url || "")}</span></div>
      <div class="browser__view">${view}</div>
    </div>`;
  };
})();
