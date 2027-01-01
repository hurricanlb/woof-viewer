// WOOF Model Output Panel Viewer (vanilla ES module, zero dependencies)

const state = {
  staticMode: location.hostname.endsWith("github.io") || location.protocol === "file:",
  catalog: null,
  runDetailCache: new Map(),
  runId: null,
  mapsSetIdx: 0,
  domainId: null,
  productId: null,
  fhr: null,
  view: "single",
  playing: false,
  playDir: 1,
  playTimer: null,
  fps: 2,
  bounce: false,
  preloadedUrls: new Set(),
  preloadAbort: 0,
  autoPollTimer: null,
};

const els = {
  headerSubtitle: document.getElementById("headerSubtitle"),
  modelSwitch: document.getElementById("modelSwitch"),
  runSelect: document.getElementById("runSelect"),
  meteogramTabBtn: document.getElementById("meteogramTabBtn"),
  galleryTabBtn: document.getElementById("galleryTabBtn"),
  infoBtn: document.getElementById("infoBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  themeToggle: document.getElementById("themeToggle"),
  playbackBar: document.getElementById("playbackBar"),
  stepBackBtn: document.getElementById("stepBackBtn"),
  stepFwdBtn: document.getElementById("stepFwdBtn"),
  playBtn: document.getElementById("playBtn"),
  playLabel: document.getElementById("playLabel"),
  fhrBadge: document.getElementById("fhrBadge"),
  validUtcLabel: document.getElementById("validUtcLabel"),
  validLocalLabel: document.getElementById("validLocalLabel"),
  frameSlider: document.getElementById("frameSlider"),
  tickStrip: document.getElementById("tickStrip"),
  speedSelect: document.getElementById("speedSelect"),
  bounceToggle: document.getElementById("bounceToggle"),
  cursorCoords: document.getElementById("cursorCoords"),
  workspace: document.getElementById("workspace"),
  productSidebar: document.getElementById("productSidebar"),
  productList: document.getElementById("productList"),
  preloadStatus: document.getElementById("preloadStatus"),
  activeRunBanner: document.getElementById("activeRunBanner"),
  emptyState: document.getElementById("emptyState"),
  emptyTitle: document.getElementById("emptyTitle"),
  emptyMessage: document.getElementById("emptyMessage"),
  viewSingle: document.getElementById("viewSingle"),
  singleTitle: document.getElementById("singleTitle"),
  singleMeta: document.getElementById("singleMeta"),
  singleFrame: document.getElementById("singleFrame"),
  singleImg: document.getElementById("singleImg"),
  singleSpinner: document.getElementById("singleSpinner"),
  filmstrip: document.getElementById("filmstrip"),
  zoomBtn: document.getElementById("zoomBtn"),
  openRawLink: document.getElementById("openRawLink"),
  downloadLink: document.getElementById("downloadLink"),
  viewMeteogram: document.getElementById("viewMeteogram"),
  meteogramList: document.getElementById("meteogramList"),
  viewGallery: document.getElementById("viewGallery"),
  galleryList: document.getElementById("galleryList"),
  lightboxDialog: document.getElementById("lightboxDialog"),
  lightboxTitle: document.getElementById("lightboxTitle"),
  lightboxMeta: document.getElementById("lightboxMeta"),
  lightboxImg: document.getElementById("lightboxImg"),
  lbPrevBtn: document.getElementById("lbPrevBtn"),
  lbNextBtn: document.getElementById("lbNextBtn"),
  infoDialog: document.getElementById("infoDialog"),
  infoTitle: document.getElementById("infoTitle"),
  infoBody: document.getElementById("infoBody"),
};

// ---------------------------------------------------------------------------
// Theme toggle (Modern Web Guidance: 2-state override over system default)
// ---------------------------------------------------------------------------
function setupThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const mql = window.matchMedia("(prefers-color-scheme: dark)");

  els.themeToggle.addEventListener("click", () => {
    const systemDark = mql.matches;
    const current = meta.content === "dark" ? "dark" : meta.content === "light" ? "light" : systemDark ? "dark" : "light";
    const target = current === "dark" ? "light" : "dark";
    const matchesSystem = (target === "dark") === systemDark;

    if (matchesSystem) {
      meta.content = "light dark";
      try { localStorage.removeItem("color-scheme"); } catch (_) {}
    } else {
      meta.content = target;
      try { localStorage.setItem("color-scheme", target); } catch (_) {}
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") {
      meta.content = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
    }
  });
}

// ---------------------------------------------------------------------------
// Dialog light-dismiss fallback for browsers without <dialog closedby>
// ---------------------------------------------------------------------------
function setupDialogFallbacks() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
}

// ---------------------------------------------------------------------------
// Helpers & Formatting
// ---------------------------------------------------------------------------
const localDateFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const utcShortFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  weekday: "short",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatValidTimes(isoUtc) {
  if (!isoUtc) return { utc: "—", local: "" };
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return { utc: isoUtc, local: "" };
  return {
    utc: `${utcShortFmt.format(d)} UTC`,
    local: localDateFmt.format(d),
  };
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mediaUrl(runId, dirName, relPath, version) {
  const safeParts = relPath.split("/").map(encodeURIComponent).join("/");
  const prefix = state.staticMode ? "./media" : "/media";
  const base = `${prefix}/${encodeURIComponent(runId)}/${encodeURIComponent(dirName)}/${safeParts}`;
  return !state.staticMode && version !== undefined && version !== null
    ? `${base}?v=${encodeURIComponent(version)}`
    : base;
}

function getActiveRunDetail() {
  return state.runDetailCache.get(state.runId) || null;
}

function getActiveMapsSet(detail = getActiveRunDetail()) {
  if (!detail || !detail.maps_sets || !detail.maps_sets.length) return null;
  return detail.maps_sets[state.mapsSetIdx] || detail.maps_sets[0];
}

function getActiveDomain(detail = getActiveRunDetail()) {
  const ms = getActiveMapsSet(detail);
  if (!ms || !ms.domains) return null;
  return ms.domains[state.domainId] || Object.values(ms.domains)[0] || null;
}

function getProduct(domain, prodId) {
  if (!domain || !domain.products) return null;
  return domain.products.find((p) => p.id === prodId) || domain.products[0] || null;
}

function getFrameForHour(product, fhr) {
  if (!product || !product.frames || !product.frames.length) return null;
  if (fhr !== null && fhr !== undefined) {
    const exact = product.frames.find((f) => f.fhr === fhr);
    if (exact) return exact;
  }
  return product.frames[0];
}

function getRunDefaultDomain(detail) {
  if (!detail || !detail.maps_sets || !detail.maps_sets.length) return null;
  const ms = detail.maps_sets[0];
  return ms.domains[detail.default_domain] || Object.values(ms.domains)[0] || null;
}

function syncUrlState() {
  const params = new URLSearchParams();
  if (state.runId) params.set("run", state.runId);
  if (state.domainId) params.set("domain", state.domainId);
  if (state.productId) params.set("product", state.productId);
  if (state.fhr !== null && state.fhr !== undefined) params.set("fhr", String(state.fhr));
  if (state.view && state.view !== "single") params.set("view", state.view);
  const qs = params.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

function readUrlState() {
  const params = new URLSearchParams(location.search);
  const rawView = params.get("view") || "single";
  const view = ["single", "meteogram", "gallery"].includes(rawView) ? rawView : "single";
  return {
    run: params.get("run"),
    domain: params.get("domain"),
    product: params.get("product"),
    fhr: params.has("fhr") ? Number.parseInt(params.get("fhr"), 10) : null,
    view,
  };
}

// ---------------------------------------------------------------------------
// Lambert Conformal Conic Inverse (live Lat/Lon cursor readout)
// ---------------------------------------------------------------------------
function pixelToLatLon(georef, normX, normY) {
  if (!georef || !georef.plot_rect_px || !georef.extent || !georef.projection) return null;
  const imgX = normX * georef.image_width_px;
  const imgY = normY * georef.image_height_px;
  const pr = georef.plot_rect_px;
  if (imgX < pr.x || imgX > pr.x + pr.width || imgY < pr.y || imgY > pr.y + pr.height) {
    return null;
  }

  const u = (imgX - pr.x) / pr.width;
  const v = (imgY - pr.y) / pr.height;
  const x = georef.extent.x_min + u * (georef.extent.x_max - georef.extent.x_min);
  const y = georef.extent.y_max - v * (georef.extent.y_max - georef.extent.y_min);

  const proj = georef.projection;
  if (proj.kind !== "lambert_conformal") {
    const [lonMin, lonMax, latMin, latMax] = georef.geographic_bounds || [];
    if (lonMin === undefined) return null;
    return { lat: latMax - v * (latMax - latMin), lon: lonMin + u * (lonMax - lonMin) };
  }

  const R = 6370000.0; // WRF spherical earth radius
  const deg = Math.PI / 180;
  const phi1 = proj.standard_parallel_1_deg * deg;
  const phi2 = proj.standard_parallel_2_deg * deg;
  const phi0 = proj.reference_latitude_deg * deg;
  const lam0 = proj.central_meridian_deg * deg;

  let n;
  if (Math.abs(phi1 - phi2) < 1e-8) {
    n = Math.sin(phi1);
  } else {
    n = Math.log(Math.cos(phi1) / Math.cos(phi2)) /
        Math.log(Math.tan(Math.PI / 4 + phi2 / 2) / Math.tan(Math.PI / 4 + phi1 / 2));
  }
  const F = (Math.cos(phi1) * Math.pow(Math.tan(Math.PI / 4 + phi1 / 2), n)) / n;
  const rho0 = (R * F) / Math.pow(Math.tan(Math.PI / 4 + phi0 / 2), n);

  const dy = rho0 - y;
  const rho = Math.sign(n) * Math.hypot(x, dy);
  if (rho === 0) return null;
  const theta = Math.atan2(x, dy);
  const lat = (2 * Math.atan(Math.pow((R * F) / rho, 1 / n)) - Math.PI / 2) / deg;
  const lon = (lam0 + theta / n) / deg;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

// ---------------------------------------------------------------------------
// API Fetching (with automatic static-JSON fallback for GitHub Pages)
// ---------------------------------------------------------------------------
async function fetchCatalog(force = false) {
  if (!state.staticMode) {
    try {
      const res = await fetch(force ? "/api/runs?refresh=1" : "/api/runs", { cache: "no-store" });
      if (res.ok && (res.headers.get("content-type") || "").includes("application/json")) {
        state.catalog = await res.json();
        return state.catalog;
      }
    } catch (_) {
      // Fall through to static manifest
    }
    state.staticMode = true;
  }
  const res = await fetch("./data/runs.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to list runs (${res.status})`);
  state.catalog = await res.json();
  return state.catalog;
}

async function fetchRunDetail(runId, force = false) {
  if (!force && state.runDetailCache.has(runId)) {
    return state.runDetailCache.get(runId);
  }
  const url = state.staticMode
    ? `./data/runs/${encodeURIComponent(runId)}.json`
    : `/api/runs/${encodeURIComponent(runId)}${force ? "?refresh=1" : ""}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load run ${runId} (${res.status})`);
  const detail = await res.json();
  state.runDetailCache.set(runId, detail);
  return detail;
}

// ---------------------------------------------------------------------------
// Preloading for silky-smooth looping
// ---------------------------------------------------------------------------
function preloadActiveProduct() {
  const detail = getActiveRunDetail();
  const ms = getActiveMapsSet(detail);
  const domain = getActiveDomain(detail);
  const product = getProduct(domain, state.productId);
  if (!ms || !product) return;

  const token = ++state.preloadAbort;
  const urls = product.frames.map((f) => mediaUrl(detail.id, ms.maps_dir_name, f.rel_path, f.mtime));
  let loaded = urls.filter((u) => state.preloadedUrls.has(u)).length;

  const updateStatus = () => {
    if (token !== state.preloadAbort) return;
    if (loaded < urls.length) {
      els.preloadStatus.hidden = false;
      els.preloadStatus.textContent = `${loaded}/${urls.length}`;
    } else {
      els.preloadStatus.hidden = true;
    }
    updateTickDots();
  };

  updateStatus();
  let idx = 0;
  const concurrency = 4;

  const pump = () => {
    while (idx < urls.length && token === state.preloadAbort) {
      const url = urls[idx++];
      if (state.preloadedUrls.has(url)) continue;
      const img = new Image();
      img.decoding = "async";
      img.onload = img.onerror = () => {
        if (img.naturalWidth > 0) state.preloadedUrls.add(url);
        loaded += 1;
        updateStatus();
        pump();
      };
      img.src = url;
      return;
    }
  };

  for (let i = 0; i < concurrency; i++) pump();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function populateRunSelectors() {
  const runs = state.catalog?.runs || [];
  const makeOptions = (select, selectedId, filterHasMaps = false) => {
    select.innerHTML = "";
    const groups = [
      { key: "daily", label: "Atmosphere (WOOF)" },
      { key: "wave", label: "WOOF-Wave (WW3)" },
      { key: "other", label: "Nowcast / Other" },
    ];
    for (const g of groups) {
      const items = runs.filter((r) => r.group === g.key && (!filterHasMaps || r.has_maps));
      if (!items.length) continue;
      const optgroup = document.createElement("optgroup");
      optgroup.label = g.label;
      for (const r of items) {
        const opt = document.createElement("option");
        opt.value = r.id;
        let tag = "";
        if (r.is_latest && r.has_maps) tag = " ★";
        else if (r.in_progress) tag = " (running…)";
        else if (!r.has_maps && r.has_gallery) tag = " (gallery)";
        else if (!r.has_maps) tag = " (no maps)";
        opt.textContent = `${r.label}${tag}`;
        if (r.id === selectedId) opt.selected = true;
        optgroup.appendChild(opt);
      }
      select.appendChild(optgroup);
    }
  };

  makeOptions(els.runSelect, state.runId, false);

  // Show quick Atmo | Wave switcher when both run families are available
  const hasWave = Boolean(state.catalog?.default_wave_run_id);
  const hasAtmo = Boolean(state.catalog?.default_atmo_run_id);
  els.modelSwitch.hidden = !(hasWave && hasAtmo);
  const activeRun = runs.find((r) => r.id === state.runId);
  const isWave = Boolean(activeRun?.is_wave || activeRun?.group === "wave");
  for (const btn of els.modelSwitch.querySelectorAll("button[data-model]")) {
    btn.setAttribute("aria-pressed", String((btn.dataset.model === "wave") === isWave));
  }
}

function updateHeaderAndBanner() {
  const detail = getActiveRunDetail();
  if (!detail) {
    els.headerSubtitle.textContent = "No WOOF runs discovered";
    els.activeRunBanner.hidden = true;
    return;
  }

  const parts = [];
  if (detail.is_wave) {
    if (detail.meta?.domain?.nx && detail.meta?.domain?.ny) {
      const dxDeg = detail.meta.domain.dx_deg ? `${detail.meta.domain.dx_deg}°` : "0.05°";
      parts.push(`${detail.meta.domain.nx}×${detail.meta.domain.ny} · ${dxDeg}`);
    }
    if (detail.meta?.physics_profile) {
      parts.push(detail.meta.physics_profile);
    }
  } else {
    if (detail.meta?.domain?.nx && detail.meta?.domain?.ny) {
      const dxKm = detail.meta.domain.dx_m ? `${Math.round(detail.meta.domain.dx_m / 1000)} km` : "";
      parts.push(`${detail.meta.domain.nx}×${detail.meta.domain.ny}${dxKm ? ` · ${dxKm}` : ""}`);
    }
    if (detail.meta?.source) {
      parts.push(detail.meta.source);
    }
  }
  if (detail.has_maps) {
    parts.push(`${detail.product_count} products · ${detail.frame_count} hrs`);
  } else if (detail.has_gallery) {
    parts.push(`${detail.gallery_count} gallery sheets`);
  }
  els.headerSubtitle.textContent = parts.join(" · ") || detail.id;

  const running = (state.catalog?.runs || []).filter((r) => r.in_progress);
  if (running.length > 0) {
    els.activeRunBanner.hidden = false;
    els.activeRunBanner.textContent = `Live run in progress: ${running[0].label}. Auto-refreshing every 30s.`;
  } else {
    els.activeRunBanner.hidden = true;
  }
}

function renderSidebar() {
  const domain = getActiveDomain();
  els.productList.innerHTML = "";
  if (!domain) return;

  const byCat = new Map();
  for (const p of domain.products) {
    const cat = p.category || "Other";
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat).push(p);
  }

  for (const [cat, prods] of byCat.entries()) {
    const head = document.createElement("div");
    head.className = "product-category";
    head.textContent = cat;
    els.productList.appendChild(head);

    for (const p of prods) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "product-btn";
      btn.dataset.productId = p.id;
      btn.setAttribute("aria-pressed", String(p.id === state.productId));

      const labelSpan = document.createElement("span");
      labelSpan.textContent = p.label;

      const countSpan = document.createElement("span");
      countSpan.className = "product-count";
      countSpan.textContent = `${p.frame_count}h`;

      btn.append(labelSpan, countSpan);
      btn.addEventListener("click", () => {
        state.productId = p.id;
        syncSidebarSelection();
        renderActiveView();
        preloadActiveProduct();
        syncUrlState();
      });
      els.productList.appendChild(btn);
    }
  }
}

function syncSidebarSelection() {
  for (const btn of els.productList.querySelectorAll(".product-btn")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.productId === state.productId));
  }
}

function updateRangeFallbackProgress() {
  if (CSS.supports("accent-color", "auto")) return;
  const min = Number(els.frameSlider.min) || 0;
  const max = Number(els.frameSlider.max) || 0;
  const val = Number(els.frameSlider.value) || 0;
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  els.frameSlider.style.setProperty("--progress", `${pct}%`);
}

function renderTimeline() {
  const domain = getActiveDomain();
  const hours = domain?.forecast_hours || [];
  if (!hours.length || state.view === "gallery" || state.view === "meteogram") {
    els.playbackBar.hidden = state.view === "gallery" || state.view === "meteogram" || !hours.length;
    return;
  }
  els.playbackBar.hidden = false;

  const idx = Math.max(0, hours.indexOf(state.fhr));
  state.fhr = hours[idx];

  els.frameSlider.min = "0";
  els.frameSlider.max = String(Math.max(0, hours.length - 1));
  els.frameSlider.value = String(idx);
  updateRangeFallbackProgress();

  // Readout using current product frame
  const product = getProduct(domain, state.productId);
  const frame = getFrameForHour(product, state.fhr);
  els.fhrBadge.textContent = frame?.fhr_label || `F${String(state.fhr).padStart(3, "0")}`;
  const times = formatValidTimes(frame?.valid_utc);
  els.validUtcLabel.textContent = times.utc;
  els.validLocalLabel.textContent = times.local ? `(${times.local})` : "";

  // Tick strip
  if (els.tickStrip.children.length !== hours.length) {
    els.tickStrip.innerHTML = "";
    hours.forEach((h, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "tick-dot";
      dot.tabIndex = -1;
      dot.title = `F${String(h).padStart(3, "0")}`;
      dot.addEventListener("click", () => setFrameIndex(i));
      els.tickStrip.appendChild(dot);
    });
  }
  updateTickDots();

  // Filmstrip chips
  if (els.filmstrip.children.length !== hours.length) {
    els.filmstrip.innerHTML = "";
    hours.forEach((h, i) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "fhr-chip";
      chip.dataset.fhr = String(h);
      chip.textContent = `F${String(h).padStart(3, "0")}`;
      chip.addEventListener("click", () => setFrameIndex(i));
      els.filmstrip.appendChild(chip);
    });
  }
  for (const chip of els.filmstrip.children) {
    chip.setAttribute("aria-current", String(Number(chip.dataset.fhr) === state.fhr));
  }
}

function updateTickDots() {
  const detail = getActiveRunDetail();
  const ms = getActiveMapsSet(detail);
  const domain = getActiveDomain(detail);
  const product = getProduct(domain, state.productId);
  const hours = domain?.forecast_hours || [];
  const dots = els.tickStrip.children;
  for (let i = 0; i < dots.length && i < hours.length; i++) {
    const h = hours[i];
    dots[i].classList.toggle("active", h === state.fhr);
    if (ms && product) {
      const f = getFrameForHour(product, h);
      const url = f ? mediaUrl(detail.id, ms.maps_dir_name, f.rel_path, f.mtime) : null;
      dots[i].classList.toggle("loaded", Boolean(url && state.preloadedUrls.has(url)));
    }
  }
}

function updatePanelAspect(domain) {
  const geo = domain?.georef;
  if (geo?.image_width_px && geo?.image_height_px) {
    document.documentElement.style.setProperty(
      "--panel-aspect",
      `${geo.image_width_px} / ${geo.image_height_px}`
    );
  }
}

function renderSingleView() {
  const detail = getActiveRunDetail();
  const ms = getActiveMapsSet(detail);
  const domain = getActiveDomain(detail);
  const product = getProduct(domain, state.productId);
  const frame = getFrameForHour(product, state.fhr);
  if (!ms || !domain || !product || !frame) return;

  updatePanelAspect(domain);
  const url = mediaUrl(detail.id, ms.maps_dir_name, frame.rel_path, frame.mtime);
  els.singleTitle.textContent = product.label;
  els.singleMeta.textContent = `${frame.fhr_label} · ${domain.id} · ${formatBytes(frame.bytes)}`;
  els.openRawLink.href = url;
  els.downloadLink.href = url;
  els.downloadLink.download = frame.file;

  if (els.singleImg.dataset.src !== url) {
    els.singleImg.dataset.src = url;
    els.singleImg.alt = `${product.label} — ${frame.fhr_label}`;
    if (!state.preloadedUrls.has(url)) {
      els.singleSpinner.hidden = false;
    }
    const loader = new Image();
    loader.onload = () => {
      state.preloadedUrls.add(url);
      if (els.singleImg.dataset.src === url) {
        els.singleImg.src = url;
        els.singleSpinner.hidden = true;
      }
      updateTickDots();
    };
    loader.onerror = () => {
      if (els.singleImg.dataset.src === url) {
        els.singleSpinner.hidden = true;
      }
    };
    loader.src = url;
  }

  // Keep lightbox synced if open on single view
  if (els.lightboxDialog.open && els.lightboxDialog.dataset.mode === "single") {
    els.lightboxImg.src = url;
    els.lightboxTitle.textContent = product.label;
    els.lightboxMeta.textContent = `${frame.fhr_label} · ${formatValidTimes(frame.valid_utc).utc}`;
  }
}

function renderGalleryView() {
  const detail = getActiveRunDetail();
  els.galleryList.innerHTML = "";
  const items = detail?.gallery || [];
  if (!items.length) return;

  for (const item of items) {
    const card = document.createElement("figure");
    card.className = "gallery-card";
    const img = document.createElement("img");
    const url = mediaUrl(detail.id, item.source_dir || "gallery", item.rel_path, item.mtime);
    img.src = url;
    img.alt = item.caption || item.file;
    img.loading = "lazy";
    img.addEventListener("click", () => {
      els.lightboxDialog.dataset.mode = "gallery";
      els.lightboxTitle.textContent = item.file;
      els.lightboxMeta.textContent = detail.label;
      els.lightboxImg.src = url;
      els.lightboxImg.alt = item.caption || item.file;
      els.lbPrevBtn.hidden = true;
      els.lbNextBtn.hidden = true;
      els.lightboxDialog.showModal();
    });
    card.appendChild(img);
    if (item.caption) {
      const cap = document.createElement("figcaption");
      cap.className = "gallery-caption";
      cap.textContent = item.caption;
      card.appendChild(cap);
    }
    els.galleryList.appendChild(card);
  }
}

function renderMeteogramView() {
  const detail = getActiveRunDetail();
  els.meteogramList.innerHTML = "";
  const items = detail?.meteograms || [];
  if (!items.length) return;

  for (const item of items) {
    const card = document.createElement("article");
    card.className = "meteogram-card";
    const metaData = item.data;

    const head = document.createElement("div");
    head.className = "meteogram-head";
    const titleWrap = document.createElement("div");
    const h2 = document.createElement("h2");
    const isSkewT = item.file.toLowerCase().includes("skewt");
    if (isSkewT) {
      const cleanName = (item.slug || item.file).replace(/_?skewt_?summary$/i, "").replace(/_/g, " ");
      h2.textContent = `${cleanName.toUpperCase()} — Skew-T Sounding Summary`;
    } else {
      h2.textContent = `${item.label || item.slug} — Forecast Meteogram`;
    }
    const sub = document.createElement("div");
    sub.className = "meteogram-meta";
    if (metaData) {
      sub.textContent = `Grid ${metaData.grid_lat}°N, ${Math.abs(metaData.grid_lon)}°W · Elev ${metaData.elevation_ft} ft · ${detail.label}`;
    } else {
      sub.textContent = detail.label;
    }
    titleWrap.append(h2, sub);

    const actions = document.createElement("div");
    actions.className = "stage-tools";
    const url = mediaUrl(detail.id, "meteograms", item.rel_path, item.mtime);
    const rawLink = document.createElement("a");
    rawLink.className = "tool-btn";
    rawLink.href = url;
    rawLink.target = "_blank";
    rawLink.rel = "noopener";
    rawLink.textContent = "Raw PNG";
    const dlLink = document.createElement("a");
    dlLink.className = "tool-btn";
    dlLink.href = url;
    dlLink.download = item.file;
    dlLink.textContent = "Save";
    actions.append(rawLink, dlLink);

    head.append(titleWrap, actions);
    card.appendChild(head);

    if (metaData?.summary) {
      const s = metaData.summary;
      const stats = [
        ["Temp Range", `${s.temp_min_f}°F – ${s.temp_max_f}°F`],
        ["Dewpoint Range", `${s.dewpoint_min_f}°F – ${s.dewpoint_max_f}°F`],
        ["Peak 10m Wind", `${s.peak_wind_kt} kt`],
        ["MSLP Range", `${s.mslp_min_hpa} – ${s.mslp_max_hpa} mb`],
        ["Total QPF", `${s.total_qpf_in} in`],
      ];
      const grid = document.createElement("div");
      grid.className = "meteogram-summary-grid";
      for (const [k, v] of stats) {
        const box = document.createElement("div");
        box.className = "info-stat";
        const lbl = document.createElement("div");
        lbl.className = "info-stat-label";
        lbl.textContent = k;
        const val = document.createElement("div");
        val.className = "info-stat-value";
        val.textContent = v;
        box.append(lbl, val);
        grid.appendChild(box);
      }
      card.appendChild(grid);
    }

    const chartWrap = document.createElement("div");
    chartWrap.className = "meteogram-chart-wrap";
    const img = document.createElement("img");
    img.src = url;
    img.alt = `${item.label || item.slug} forecast meteogram`;
    img.decoding = "async";
    img.addEventListener("click", () => {
      els.lightboxDialog.dataset.mode = "meteogram";
      els.lightboxTitle.textContent = `${item.label || item.slug} Meteogram`;
      els.lightboxMeta.textContent = detail.label;
      els.lightboxImg.src = url;
      els.lightboxImg.alt = img.alt;
      els.lbPrevBtn.hidden = true;
      els.lbNextBtn.hidden = true;
      els.lightboxDialog.showModal();
    });
    chartWrap.appendChild(img);
    card.appendChild(chartWrap);

    if (Array.isArray(metaData?.frames) && metaData.frames.length) {
      const capId = `met-cap-${item.slug}`;
      const wrap = document.createElement("div");
      wrap.className = "table-wrapper";
      wrap.tabIndex = 0;
      wrap.setAttribute("role", "region");
      wrap.setAttribute("aria-labelledby", capId);

      const tbl = document.createElement("table");
      tbl.className = "met-table";
      const cap = document.createElement("caption");
      cap.id = capId;
      cap.textContent = `Hourly Forecast Values — ${item.label || item.slug}`;
      tbl.appendChild(cap);

      const cols = [
        "Time (Local)",
        "Temp (°F)",
        "Apparent (°F)",
        "Wet-Bulb (°F)",
        "Dewpoint (°F)",
        "RH (%)",
        "Wind (kt)",
        "Dir (°)",
        "MSLP (mb)",
        "1h QPF (in)",
        "Total QPF (in)",
        "Cloud (%)",
      ];
      const thead = document.createElement("thead");
      const headRow = document.createElement("tr");
      for (const col of cols) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = col;
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      tbl.appendChild(thead);

      const tbody = document.createElement("tbody");
      for (const r of metaData.frames) {
        const tr = document.createElement("tr");
        const timeTh = document.createElement("th");
        timeTh.scope = "row";
        timeTh.textContent = r.short_local || r.valid_local || r.valid_utc;
        tr.appendChild(timeTh);

        const cells = [
          ["Temp (°F)", r.temp_f],
          ["Apparent (°F)", r.apparent_f],
          ["Wet-Bulb (°F)", r.wetbulb_f],
          ["Dewpoint (°F)", r.dewpoint_f],
          ["RH (%)", `${r.rh_pct}%`],
          ["Wind (kt)", r.wind_kt],
          ["Dir (°)", `${r.wind_dir_deg}°`],
          ["MSLP (mb)", r.mslp_hpa],
          ["1h QPF (in)", r.qpf_hourly_in],
          ["Total QPF (in)", r.qpf_total_in],
          ["Cloud (%)", `${r.cloud_pct}%`],
        ];
        for (const [label, val] of cells) {
          const td = document.createElement("td");
          td.dataset.label = label;
          td.textContent = String(val);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      card.appendChild(wrap);
    }

    els.meteogramList.appendChild(card);
  }
}

function renderActiveView() {
  const detail = getActiveRunDetail();
  const hasMaps = Boolean(detail?.has_maps);
  const hasGallery = Boolean(detail?.has_gallery);
  const hasMeteograms = Boolean(detail?.has_meteograms);

  els.galleryTabBtn.hidden = !hasGallery;
  els.meteogramTabBtn.hidden = !hasMeteograms;

  // Update tab selection states & roving focusgroup target
  const tabs = Array.from(document.querySelectorAll('.segmented button[role="tab"]'));
  for (const btn of tabs) {
    const selected = btn.dataset.view === state.view;
    btn.setAttribute("aria-selected", String(selected));
    btn.tabIndex = selected ? 0 : -1;
  }

  // Hide all views
  els.emptyState.hidden = true;
  els.viewSingle.hidden = true;
  els.viewMeteogram.hidden = true;
  els.viewGallery.hidden = true;

  const showSidebar = hasMaps && state.view === "single";
  els.productSidebar.hidden = !showSidebar;
  els.workspace.classList.toggle("no-sidebar", !showSidebar);

  if (!detail) {
    els.playbackBar.hidden = true;
    els.emptyState.hidden = false;
    els.emptyTitle.textContent = "No WOOF runs found";
    els.emptyMessage.textContent = `Check that ${state.catalog?.runs_root || "/Volumes/WOOF-APFS/woof-runs"} is mounted and try refreshing.`;
    return;
  }

  if (state.view === "meteogram" && hasMeteograms) {
    els.playbackBar.hidden = true;
    els.viewMeteogram.hidden = false;
    renderMeteogramView();
    return;
  }

  if (state.view === "gallery" && hasGallery) {
    els.playbackBar.hidden = true;
    els.viewGallery.hidden = false;
    renderGalleryView();
    return;
  }

  if (!hasMaps) {
    els.playbackBar.hidden = true;
    els.emptyState.hidden = false;
    if (detail.in_progress) {
      els.emptyTitle.textContent = `${detail.label} is running`;
      els.emptyMessage.textContent =
        "Data assimilation or forecast integration is still underway. Panels will appear here automatically once rendering completes.";
    } else {
      els.emptyTitle.textContent = "No rendered map panels";
      els.emptyMessage.textContent = hasGallery
        ? "This run has summary gallery sheets. Switch to the Gallery tab to view them."
        : "This run directory does not contain rendered PNG panels yet.";
    }
    return;
  }

  renderTimeline();

  els.viewSingle.hidden = false;
  renderSingleView();

  // Keep lightbox synced if open on a product panel from any view
  if (els.lightboxDialog.open && els.lightboxDialog.dataset.mode === "single") {
    const targetProdId = els.lightboxDialog.dataset.productId || state.productId;
    const prod = getProduct(getActiveDomain(detail), targetProdId);
    const ms = getActiveMapsSet(detail);
    const frame = getFrameForHour(prod, state.fhr);
    if (ms && prod && frame) {
      els.lightboxImg.src = mediaUrl(detail.id, ms.maps_dir_name, frame.rel_path, frame.mtime);
      els.lightboxImg.alt = `${prod.label} — ${frame.fhr_label}`;
      els.lightboxTitle.textContent = prod.label;
      els.lightboxMeta.textContent = `${frame.fhr_label} · ${formatValidTimes(frame.valid_utc).utc}`;
    }
  }
}

// ---------------------------------------------------------------------------
// Actions & Playback
// ---------------------------------------------------------------------------
function setView(view) {
  state.view = view;
  if ((view === "gallery" || view === "meteogram") && state.playing) togglePlay(false);
  renderActiveView();
  if (view === "single") preloadActiveProduct();
  syncUrlState();
}

function setFrameIndex(idx) {
  const domain = getActiveDomain();
  const hours = domain?.forecast_hours || [];
  if (!hours.length) return;
  const clamped = ((idx % hours.length) + hours.length) % hours.length;
  state.fhr = hours[clamped];
  renderActiveView();
  syncUrlState();
}

function stepFrame(delta) {
  const domain = getActiveDomain();
  const hours = domain?.forecast_hours || [];
  if (!hours.length) return;
  const cur = Math.max(0, hours.indexOf(state.fhr));
  if (state.bounce && state.playing) {
    let next = cur + state.playDir;
    if (next >= hours.length) {
      state.playDir = -1;
      next = Math.max(0, hours.length - 2);
    } else if (next < 0) {
      state.playDir = 1;
      next = Math.min(hours.length - 1, 1);
    }
    state.fhr = hours[next];
  } else {
    const next = (cur + delta + hours.length) % hours.length;
    state.fhr = hours[next];
  }
  renderActiveView();
}

function stepProduct(delta) {
  const domain = getActiveDomain();
  if (!domain || !domain.products.length) return;
  const cur = Math.max(0, domain.products.findIndex((p) => p.id === state.productId));
  const next = (cur + delta + domain.products.length) % domain.products.length;
  state.productId = domain.products[next].id;
  syncSidebarSelection();
  renderActiveView();
  preloadActiveProduct();
  syncUrlState();
}

function togglePlay(forceState = null) {
  const next = forceState !== null ? forceState : !state.playing;
  state.playing = next;
  if (state.playTimer) {
    clearInterval(state.playTimer);
    state.playTimer = null;
  }
  els.playBtn.querySelector(".play-icon").hidden = next;
  els.playBtn.querySelector(".pause-icon").hidden = !next;
  els.playLabel.textContent = next ? "Pause" : "Play";

  if (next) {
    state.playDir = 1;
    const ms = Math.max(100, Math.round(1000 / state.fps));
    state.playTimer = setInterval(() => stepFrame(1), ms);
  }
}

function openLightboxForProduct(prodId) {
  const detail = getActiveRunDetail();
  const ms = getActiveMapsSet(detail);
  const domain = getActiveDomain(detail);
  const prod = getProduct(domain, prodId);
  const frame = getFrameForHour(prod, state.fhr);
  if (!ms || !prod || !frame) return;

  els.lightboxDialog.dataset.mode = "single";
  els.lightboxDialog.dataset.productId = prod.id;
  els.lbPrevBtn.hidden = false;
  els.lbNextBtn.hidden = false;
  els.lightboxTitle.textContent = prod.label;
  els.lightboxMeta.textContent = `${frame.fhr_label} · ${formatValidTimes(frame.valid_utc).utc}`;
  els.lightboxImg.src = mediaUrl(detail.id, ms.maps_dir_name, frame.rel_path, frame.mtime);
  els.lightboxImg.alt = `${prod.label} — ${frame.fhr_label}`;
  els.lightboxDialog.showModal();
}

function openInfoDialog() {
  const detail = getActiveRunDetail();
  if (!detail) return;
  els.infoTitle.textContent = detail.label;

  const meta = detail.meta || {};
  const stats = [];
  stats.push(["Run ID", detail.id]);
  stats.push(["Status", (meta.status || "unknown").toUpperCase()]);
  if (meta.version) stats.push(["WOOF Version", meta.version]);
  if (meta.source) stats.push(["Forcing Source", meta.source]);
  if (meta.domain) {
    const dx = meta.domain.dx_m
      ? `${(meta.domain.dx_m / 1000).toFixed(1).replace(/\.0$/, "")} km`
      : meta.domain.dx_deg
      ? `${meta.domain.dx_deg}°`
      : "—";
    const grid = `${meta.domain.nx ?? "?"} × ${meta.domain.ny ?? "?"}${meta.domain.nz ? ` × ${meta.domain.nz}` : ""}`;
    stats.push(["Grid", `${grid} (${dx})`]);
  }
  if (meta.wall_seconds) stats.push(["Forecast Wall Time", `${meta.wall_seconds.toFixed(1)} s`]);
  if (detail.total_pngs) stats.push(["Rendered PNGs", String(detail.total_pngs)]);
  if (meta.init_utc) stats.push(["Init Time", meta.init_utc]);

  const body = els.infoBody;
  body.innerHTML = "";

  const gridEl = document.createElement("div");
  gridEl.className = "info-grid";
  for (const [k, v] of stats) {
    const box = document.createElement("div");
    box.className = "info-stat";
    const lbl = document.createElement("div");
    lbl.className = "info-stat-label";
    lbl.textContent = k;
    const val = document.createElement("div");
    val.className = "info-stat-value";
    val.textContent = v;
    box.append(lbl, val);
    gridEl.appendChild(box);
  }
  body.appendChild(gridEl);

  if (meta.wave) {
    const w = meta.wave;
    const sec = document.createElement("section");
    sec.className = "info-section";
    const h = document.createElement("h3");
    h.textContent = "WAVEWATCH III Summary";
    sec.appendChild(h);

    const tbl = document.createElement("table");
    tbl.className = "info-table";
    const rows = [
      ["Boundary Conditions", w.bc_mode || "—"],
      ["WW3 Version", w.version || "—"],
      ["Area", w.area || "—"],
    ];
    const unitMap = {
      wave_hs: ["Max Hs", "m"],
      wave_tp: ["Max Peak Period Tp", "s"],
      wave_t01: ["Max Mean Period T01", "s"],
      wave_lm: ["Max Wavelength", "m"],
      wave_wind: ["Max 10m Wind", "m/s"],
    };
    for (const [k, [label, unit]] of Object.entries(unitMap)) {
      if (w.stats?.[k]) {
        rows.push([label, `${w.stats[k].max} ${unit}`]);
      }
    }
    if (w.switches) {
      rows.push(["Physics Switches", w.switches]);
    }
    for (const [k, v] of rows) {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.textContent = k;
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.append(th, td);
      tbl.appendChild(tr);
    }
    sec.appendChild(tbl);
    body.appendChild(sec);
  }

  if (meta.da) {
    const sec = document.createElement("section");
    sec.className = "info-section";
    const h = document.createElement("h3");
    h.textContent = "Data Assimilation Summary";
    sec.appendChild(h);

    const tbl = document.createElement("table");
    tbl.className = "info-table";
    const rows = [
      ["Ensemble Members", meta.da.members ?? "—"],
      ["DA Legs", meta.da.legs ?? "—"],
      ["Wall Time", meta.da.wall_seconds ? `${meta.da.wall_seconds.toFixed(1)} s` : "—"],
      ["ASOS Analysis Times", meta.da.surface_times?.length ?? 0],
    ];
    for (const ct of meta.da.conventional_tables || []) {
      rows.push([`Obs: ${ct.name}`, `${ct.rows ?? 0} rows`]);
    }
    for (const [k, v] of rows) {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.textContent = k;
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.append(th, td);
      tbl.appendChild(tr);
    }
    sec.appendChild(tbl);
    body.appendChild(sec);
  }

  const dom = getActiveDomain();
  if (dom?.georef?.geographic_bounds) {
    const [w, e, s, n] = dom.georef.geographic_bounds;
    const sec = document.createElement("section");
    sec.className = "info-section";
    const h = document.createElement("h3");
    h.textContent = "Map Bounds & Projection";
    sec.appendChild(h);

    const tbl = document.createElement("table");
    tbl.className = "info-table";
    const rows = [
      ["Projection", dom.georef.projection?.kind || "—"],
      ["Image Size", `${dom.georef.image_width_px} × ${dom.georef.image_height_px} px`],
      ["Latitude", `${s.toFixed(2)}°N to ${n.toFixed(2)}°N`],
      ["Longitude", `${Math.abs(w).toFixed(2)}°W to ${Math.abs(e).toFixed(2)}°W`],
    ];
    for (const [k, v] of rows) {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.textContent = k;
      const td = document.createElement("td");
      td.textContent = v;
      tr.append(th, td);
      tbl.appendChild(tr);
    }
    sec.appendChild(tbl);
    body.appendChild(sec);
  }

  els.infoDialog.showModal();
}

async function selectRun(runId, opts = {}) {
  state.runId = runId;
  const detail = await fetchRunDetail(runId, Boolean(opts.force));

  state.mapsSetIdx = 0;
  const ms = getActiveMapsSet(detail);
  const domIds = ms ? Object.keys(ms.domains || {}) : [];
  if (opts.domain && domIds.includes(opts.domain)) {
    state.domainId = opts.domain;
  } else if (detail.default_domain && domIds.includes(detail.default_domain)) {
    state.domainId = detail.default_domain;
  } else {
    state.domainId = domIds[0] || null;
  }

  const dom = getActiveDomain(detail);
  if (dom) {
    if (opts.product && dom.products.some((p) => p.id === opts.product)) {
      state.productId = opts.product;
    } else if (!state.productId || !dom.products.some((p) => p.id === state.productId)) {
      state.productId = dom.products[0]?.id || null;
    }
    const hrs = dom.forecast_hours || [];
    if (opts.fhr !== null && opts.fhr !== undefined && hrs.includes(opts.fhr)) {
      state.fhr = opts.fhr;
    } else if (state.fhr === null || !hrs.includes(state.fhr)) {
      state.fhr = hrs[0] ?? null;
    }
  } else {
    state.productId = null;
    state.fhr = null;
  }

  if (!detail.has_maps && detail.has_gallery) {
    state.view = "gallery";
  } else if (opts.view) {
    state.view = opts.view;
  } else if (state.view === "gallery" && !detail.has_gallery) {
    state.view = "single";
  } else if (state.view === "meteogram" && !detail.has_meteograms) {
    state.view = "single";
  }

  populateRunSelectors();
  updateHeaderAndBanner();
  renderSidebar();
  renderActiveView();
  if (detail.has_maps && state.view === "single") {
    preloadActiveProduct();
  }
  syncUrlState();
}

async function refreshAll(manual = false) {
  if (manual) els.refreshBtn.classList.add("spinning");
  try {
    const prevRunIds = new Set(
      (state.catalog?.runs || []).map((r) => `${r.id}:${r.total_pngs}:${r.updated_utc || ""}`)
    );
    await fetchCatalog(true);
    state.runDetailCache.clear();
    const curSummary = (state.catalog?.runs || []).find((r) => r.id === state.runId);
    const hasNew = (state.catalog?.runs || []).some(
      (r) => !prevRunIds.has(`${r.id}:${r.total_pngs}:${r.updated_utc || ""}`)
    );

    if (!curSummary && state.catalog.default_run_id) {
      await selectRun(state.catalog.default_run_id, { force: true });
    } else if (manual || hasNew) {
      await selectRun(state.runId || state.catalog.default_run_id, {
        force: true,
        domain: state.domainId,
        product: state.productId,
        fhr: state.fhr,
        view: state.view,
      });
    } else {
      populateRunSelectors();
      updateHeaderAndBanner();
    }
  } finally {
    if (manual) setTimeout(() => els.refreshBtn.classList.remove("spinning"), 350);
  }
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
function bindEvents() {
  for (const btn of els.modelSwitch.querySelectorAll("button[data-model]")) {
    btn.addEventListener("click", () => {
      const targetId =
        btn.dataset.model === "wave"
          ? state.catalog?.default_wave_run_id
          : state.catalog?.default_atmo_run_id || state.catalog?.default_run_id;
      if (targetId && targetId !== state.runId) {
        selectRun(targetId, { fhr: state.fhr, view: state.view });
      }
    });
  }

  els.runSelect.addEventListener("change", () => {
    const nextRun = (state.catalog?.runs || []).find((r) => r.id === els.runSelect.value);
    const curRun = (state.catalog?.runs || []).find((r) => r.id === state.runId);
    const switchedFamily = Boolean(nextRun && curRun && nextRun.group !== curRun.group);
    selectRun(els.runSelect.value, {
      product: switchedFamily ? undefined : state.productId,
      fhr: state.fhr,
    });
  });

  const tabButtons = Array.from(document.querySelectorAll('.segmented button[role="tab"]'));
  for (const btn of tabButtons) {
    btn.addEventListener("click", () => setView(btn.dataset.view));
    btn.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const visible = tabButtons.filter((b) => !b.hidden);
      const curIdx = visible.indexOf(btn);
      if (curIdx === -1 || !visible.length) return;
      e.preventDefault();
      e.stopPropagation();
      const next = visible[(curIdx + (e.key === "ArrowRight" ? 1 : -1) + visible.length) % visible.length];
      next.focus();
      setView(next.dataset.view);
    });
  }

  els.infoBtn.addEventListener("click", openInfoDialog);
  els.refreshBtn.addEventListener("click", () => refreshAll(true));

  els.playBtn.addEventListener("click", () => togglePlay());
  els.stepBackBtn.addEventListener("click", () => {
    if (state.playing) togglePlay(false);
    stepFrame(-1);
  });
  els.stepFwdBtn.addEventListener("click", () => {
    if (state.playing) togglePlay(false);
    stepFrame(1);
  });

  els.frameSlider.addEventListener("input", () => {
    if (state.playing) togglePlay(false);
    setFrameIndex(Number.parseInt(els.frameSlider.value, 10));
  });

  els.speedSelect.addEventListener("change", () => {
    state.fps = Number.parseInt(els.speedSelect.value, 10) || 2;
    if (state.playing) togglePlay(true);
  });

  els.bounceToggle.addEventListener("change", () => {
    state.bounce = els.bounceToggle.checked;
  });

  els.zoomBtn.addEventListener("click", () => openLightboxForProduct(state.productId));
  els.singleImg.addEventListener("click", () => openLightboxForProduct(state.productId));
  els.lbPrevBtn.addEventListener("click", () => stepFrame(-1));
  els.lbNextBtn.addEventListener("click", () => stepFrame(1));

  // Cursor lat/lon readout on single map hover
  els.singleFrame.addEventListener("pointermove", (e) => {
    const dom = getActiveDomain();
    const geo = dom?.georef;
    if (!geo) return;
    const rect = els.singleImg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    const ll = pixelToLatLon(geo, normX, normY);
    if (!ll) {
      els.cursorCoords.hidden = true;
      return;
    }
    const latStr = `${Math.abs(ll.lat).toFixed(2)}°${ll.lat >= 0 ? "N" : "S"}`;
    const lonStr = `${Math.abs(ll.lon).toFixed(2)}°${ll.lon >= 0 ? "W" : "E"}`;
    els.cursorCoords.hidden = false;
    els.cursorCoords.textContent = `${latStr}, ${lonStr}`;
  });
  els.singleFrame.addEventListener("pointerleave", () => {
    els.cursorCoords.hidden = true;
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === " ") {
      if (state.view !== "gallery" && state.view !== "meteogram") {
        e.preventDefault();
        togglePlay();
      }
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (state.playing) togglePlay(false);
      stepFrame(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (state.playing) togglePlay(false);
      stepFrame(-1);
    } else if (e.key === "ArrowDown") {
      if (state.view === "single") {
        e.preventDefault();
        stepProduct(1);
      }
    } else if (e.key === "ArrowUp") {
      if (state.view === "single") {
        e.preventDefault();
        stepProduct(-1);
      }
    } else if (e.key === "1") {
      setView("single");
    } else if (e.key === "2") {
      if (getActiveRunDetail()?.has_meteograms) setView("meteogram");
    } else if (e.key === "3") {
      if (getActiveRunDetail()?.has_gallery) setView("gallery");
    } else if (e.key.toLowerCase() === "f") {
      if (state.view === "single") {
        e.preventDefault();
        if (els.lightboxDialog.open) els.lightboxDialog.close();
        else openLightboxForProduct(state.productId);
      }
    } else if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      refreshAll(true);
    }
  });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
async function init() {
  setupThemeToggle();
  setupDialogFallbacks();
  bindEvents();

  const urlState = readUrlState();
  try {
    await fetchCatalog();
    const initialRun =
      urlState.run && state.catalog.runs.some((r) => r.id === urlState.run)
        ? urlState.run
        : state.catalog.default_run_id;

    if (initialRun) {
      await selectRun(initialRun, {
        domain: urlState.domain,
        product: urlState.product,
        fhr: urlState.fhr,
        view: urlState.view,
      });
    } else {
      renderActiveView();
    }
  } catch (err) {
    els.emptyState.hidden = false;
    els.emptyTitle.textContent = "Unable to load runs";
    els.emptyMessage.textContent = String(err.message || err);
  }

  // Gentle auto-refresh in local server mode so newly completed runs appear automatically
  if (!state.staticMode) {
    state.autoPollTimer = setInterval(() => {
      if (!document.hidden) refreshAll(false);
    }, 30000);
  }
}

init();
