// Nudi Ops: reads /ops/api/summary every 2 seconds and draws it.
// Charts are plain SVG so the page works with no outside scripts (also offline on stage).

const REFRESH_MS = 2000;
const KEY_STORE = "nudiOpsKey";
const SVG = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);

let opsKey = readKey();
let paused = false;
let latest = null;
let seenRequests = new Set();
let firstLoad = true;
let failures = 0;
let timer;

// ---------- access key (only needed when the server sets NUDI_OPS_KEY) ----------

/** The access key from the link (#key=...), kept for this tab and then removed from the address bar. */
function readKey() {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get("key");
  if (fromLink) {
    try { sessionStorage.setItem(KEY_STORE, fromLink); } catch { /* keep it in memory */ }
    history.replaceState(null, "", location.pathname); // keep the key out of the address bar
    return fromLink;
  }
  try { return sessionStorage.getItem(KEY_STORE) || ""; } catch { return ""; }
}

$("key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  opsKey = $("key-input").value.trim();
  try { sessionStorage.setItem(KEY_STORE, opsKey); } catch { /* memory only */ }
  refresh();
});

// ---------- formatting ----------

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const minuteFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
const ms = (value) => (value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`);
const percent = (value) => `${(value * 100).toFixed(value > 0 && value < 0.1 ? 1 : 0)}%`;
const clientName = { extension: "Extension", "family-dashboard": "Family", browser: "Browser" };
let windowMinutes = "30";

/** Sets an element's text. */
function setText(id, value) {
  $(id).textContent = String(value);
}

/** Makes an element with an optional class and text. */
function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Makes an SVG element with attributes (for the charts). */
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

// ---------- fetching ----------

/** Fetches the summary, redraws everything, and schedules the next refresh. */
async function refresh() {
  clearTimeout(timer);
  const params = new URLSearchParams({ window: windowMinutes, polls: String($("polls").checked) });
  try {
    const response = await fetch(`api/summary?${params}`, { headers: opsKey ? { "X-Ops-Key": opsKey } : {}, cache: "no-store" });
    if (response.status === 401) {
      $("key-box").hidden = false;
      $("dashboard").hidden = true;
      setLive("off", "Access key needed");
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    latest = await response.json();
    failures = 0;
    $("key-box").hidden = true;
    $("dashboard").hidden = false;
    render(latest);
    firstLoad = false;
    setLive("on", "Live");
    $("live").title = `Updated ${timeFormat.format(new Date())}`;
  } catch (error) {
    failures += 1;
    setLive("off", "Reconnecting…");
    $("live").title = `Cannot reach the backend (${error.message})`;
  } finally {
    if (!paused && $("key-box").hidden) timer = setTimeout(refresh, failures ? Math.min(10000, REFRESH_MS * 2 ** failures) : REFRESH_MS);
  }
}

/** The live / paused / error light at the top. */
function setLive(state, text) {
  $("live").className = `live ${paused ? "" : state}`;
  $("live-text").textContent = paused ? "Paused" : text;
}

// ---------- rendering ----------

/** Draws the health box, the number tiles, the charts and the tables. */
function render(data) {
  const { totals, active, health } = data;

  const box = $("health");
  box.className = `health ${health.status}`;
  $("health-icon").textContent = { healthy: "✓", degraded: "!", down: "×", idle: "–" }[health.status] ?? "?";
  $("health-label").textContent = { healthy: "Healthy", degraded: "Degraded", down: "Down", idle: "Idle" }[health.status] ?? health.status;
  box.title = health.reason;

  setText("t-rpm", totals.requests_last_minute);
  setText("t-total", totals.requests);
  $("t-scope").textContent = data.include_polls ? "all traffic" : "user actions";
  setText("t-failed", totals.failed);
  $("t-rate").textContent = percent(totals.error_rate);
  $("t-4xx").textContent = totals.client_errors;
  $("t-5xx").textContent = totals.server_errors;
  $("tile-errors").classList.toggle("alert", totals.failed > 0);
  setText("t-avg", Math.round(totals.latency.avg));
  $("t-p95").textContent = ms(totals.latency.p95);
  setText("t-active", active.devices);
  const clients = Object.entries(active.by_client).map(([name, count]) => `${count} ${(clientName[name] ?? name).toLowerCase()}`);
  $("t-clients").textContent = clients.length ? clients.join(" · ") : "None yet";

  $("storage").textContent = data.storage;
  $("last-request").textContent = totals.last_request_at
    ? `Last request ${Math.max(0, Math.round(data.generated_at - totals.last_request_at))}s ago`
    : "";

  drawTraffic(data.series);
  drawLatency(data.series);
  renderLog(data.recent);
  renderEndpoints(data.endpoints);
}

/** The CSS class for an HTTP status: client error (4xx) or server error (5xx). */
function statusClass(status) {
  return status >= 500 ? "server" : status >= 400 ? "client" : "";
}

/** The live request log; new rows are briefly highlighted. */
function renderLog(rows) {
  const body = $("log-body");
  const nextSeen = new Set();
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const id = `${row.at}|${row.method}|${row.route}|${row.device}`;
    nextSeen.add(id);
    const tr = el("tr", !firstLoad && !seenRequests.has(id) ? "new" : "");
    tr.append(el("td", "", timeFormat.format(new Date(row.at * 1000))));
    const request = el("td");
    request.append(el("span", "method", row.method), el("code", "", row.route));
    if (row.kind !== "action") request.append(el("span", "tag", row.kind));
    tr.append(request);
    const status = el("td");
    status.append(el("span", `status ${statusClass(row.status)}`, row.status));
    tr.append(status, el("td", "num", ms(row.ms)));
    const from = el("td", "muted", clientName[row.client] ?? row.client);
    from.title = `Device ${row.device}`;
    tr.append(from);
    fragment.append(tr);
  }
  if (!rows.length) {
    const tr = el("tr");
    const td = el("td", "muted", "No requests yet. Use Nudi and they appear here within 2 seconds.");
    td.colSpan = 5;
    tr.append(td);
    fragment.append(tr);
  }
  body.replaceChildren(fragment);
  seenRequests = nextSeen;
}

/** The per-endpoint table: requests, errors, average and P95 latency. */
function renderEndpoints(rows) {
  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = el("tr");
    const name = el("td");
    const [method, ...path] = row.endpoint.split(" ");
    name.append(el("span", "method", method), el("code", "", path.join(" ")));
    if (row.kind !== "action") name.append(el("span", "tag", row.kind));
    tr.append(name, el("td", "num", row.requests));
    const errors = el("td", row.errors ? "num bad" : "num muted", String(row.errors));
    if (row.errors) errors.title = `${percent(row.error_rate)} of calls failed`;
    tr.append(errors, el("td", "num", ms(row.p95_ms)));
    fragment.append(tr);
  }
  if (!rows.length) {
    const tr = el("tr");
    const td = el("td", "muted", "No endpoints called in this time range.");
    td.colSpan = 4;
    tr.append(td);
    fragment.append(tr);
  }
  $("endpoint-body").replaceChildren(fragment);
}

// ---------- charts ----------

/** A round top value and step for a chart's axis (e.g. 0, 25, 50, 75, 100). */
function niceScale(max, ticks = 4) {
  if (max <= 0) return { top: ticks, step: 1 };
  const raw = max / ticks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
  return { top: step * Math.ceil(max / step), step };
}

/** The chart frame: size, padding, axis lines and labels. */
function frame(container, series, maxValue, format) {
  const width = Math.max(280, container.clientWidth);
  const height = container.clientHeight;
  const pad = { top: 10, right: 8, bottom: 22, left: 44 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const { top, step } = niceScale(maxValue);
  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img" });
  const y = (value) => pad.top + plotH - (value / top) * plotH;
  for (let value = 0; value <= top + step / 2; value += step) {
    root.append(svg("line", { class: value === 0 ? "base" : "grid", x1: pad.left, x2: width - pad.right, y1: y(value), y2: y(value) }));
    const label = svg("text", { x: pad.left - 6, y: y(value) + 4, "text-anchor": "end" });
    label.textContent = format(value);
    root.append(label);
  }
  const slot = plotW / series.length;
  const labelEvery = Math.ceil(series.length / Math.max(2, Math.floor(plotW / 70)));
  series.forEach((point, index) => {
    if ((series.length - 1 - index) % labelEvery !== 0) return;
    const label = svg("text", { x: pad.left + slot * (index + 0.5), y: height - 6, "text-anchor": "middle" });
    label.textContent = minuteFormat.format(new Date(point.minute * 1000));
    root.append(label);
  });
  return { root, y, slot, pad, plotH, x: (index) => pad.left + slot * (index + 0.5) };
}

/** Hover on a chart: highlights one minute and shows its numbers. */
function addHover(root, chart, series, rows) {
  const wash = svg("rect", { class: "hover-wash", y: chart.pad.top, height: chart.plotH, width: chart.slot, visibility: "hidden" });
  root.prepend(wash);
  series.forEach((point, index) => {
    const hit = svg("rect", { class: "hit", x: chart.pad.left + chart.slot * index, y: chart.pad.top, width: chart.slot, height: chart.plotH });
    hit.addEventListener("pointermove", (event) => {
      wash.setAttribute("x", chart.pad.left + chart.slot * index);
      wash.setAttribute("visibility", "visible");
      showTooltip(event, minuteFormat.format(new Date(point.minute * 1000)), rows(point));
    });
    hit.addEventListener("pointerleave", () => { wash.setAttribute("visibility", "hidden"); hideTooltip(); });
    root.append(hit);
  });
}

/** Shows "No requests" on an empty chart. */
function emptyNote(container, series, field) {
  if (series.some((point) => point[field] > 0)) return;
  container.append(el("div", "empty", "No requests in this time range yet"));
}

/** The requests-per-minute bar chart (failed requests stacked in red). */
function drawTraffic(series) {
  const container = $("traffic-chart");
  const max = Math.max(1, ...series.map((point) => point.requests));
  const chart = frame(container, series, max, (value) => String(value));
  const barW = Math.max(2, Math.min(28, chart.slot - 4));
  series.forEach((point, index) => {
    if (!point.requests) return;
    const left = chart.x(index) - barW / 2;
    const ok = point.requests - point.errors;
    const radius = Math.min(4, barW / 2);
    // Successful at the bottom, failed stacked on top, 2px surface gap between them.
    if (ok > 0) {
      const top = chart.y(ok);
      chart.root.append(svg("path", { class: "bar-ok", d: roundedTop(left, top, barW, chart.y(0) - top, point.errors ? 0 : radius) }));
    }
    if (point.errors > 0) {
      const top = chart.y(point.requests);
      const bottom = chart.y(ok) - (ok > 0 ? 2 : 0);
      chart.root.append(svg("path", { class: "bar-err", d: roundedTop(left, top, barW, Math.max(1, bottom - top), radius) }));
    }
  });
  addHover(chart.root, chart, series, (point) => [
    ["ok", "Successful", point.requests - point.errors],
    ["err", "Failed", point.errors],
    [null, "Total", point.requests],
  ]);
  container.replaceChildren(chart.root);
  emptyNote(container, series, "requests");
}

/** An SVG path for a bar with rounded top corners. */
function roundedTop(x, y, w, h, r) {
  r = Math.min(r, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** The latency line chart: average and P95 per minute. */
function drawLatency(series) {
  const container = $("latency-chart");
  const max = Math.max(10, ...series.map((point) => point.p95_ms));
  const chart = frame(container, series, max, (value) => (value >= 1000 ? `${value / 1000}s` : `${value}`));
  for (const [field, name] of [["avg_ms", "avg"], ["p95_ms", "p95"]]) {
    // Minutes with no requests break the line instead of pretending latency was zero.
    let d = "";
    let drawing = false;
    series.forEach((point, index) => {
      if (!point.requests) { drawing = false; return; }
      d += `${drawing ? "L" : "M"}${chart.x(index)},${chart.y(point[field])}`;
      drawing = true;
    });
    chart.root.append(svg("path", { class: `line-${name}`, d }));
    series.forEach((point, index) => {
      if (!point.requests) return;
      const alone = !series[index - 1]?.requests && !series[index + 1]?.requests;
      if (alone || index === series.length - 1) chart.root.append(svg("circle", { class: `marker-${name}`, cx: chart.x(index), cy: chart.y(point[field]), r: 4 }));
    });
  }
  addHover(chart.root, chart, series, (point) => point.requests
    ? [["avg", "Average", ms(point.avg_ms)], ["p95", "P95", ms(point.p95_ms)], [null, "Requests", point.requests]]
    : [[null, "No requests", ""]]);
  container.replaceChildren(chart.root);
  emptyNote(container, series, "requests");
}

// ---------- tooltip ----------

/** Shows the tooltip near the pointer. */
function showTooltip(event, title, rows) {
  const tip = $("tooltip");
  const fragment = document.createDocumentFragment();
  fragment.append(el("strong", "", title));
  for (const [swatch, label, value] of rows) {
    const row = el("div", "row");
    const name = el("span");
    if (swatch) name.append(el("i", `swatch ${swatch === "avg" || swatch === "p95" ? `line ${swatch}` : swatch}`));
    name.append(label);
    row.append(name, el("span", "", String(value)));
    fragment.append(row);
  }
  tip.replaceChildren(fragment);
  tip.hidden = false;
  const { innerWidth } = window;
  const left = Math.min(event.clientX + 14, innerWidth - tip.offsetWidth - 8);
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, event.clientY - tip.offsetHeight - 12)}px`;
}

/** Hides the tooltip. */
function hideTooltip() { $("tooltip").hidden = true; }

// ---------- controls ----------

$("window").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-window]");
  if (!button) return;
  windowMinutes = button.dataset.window;
  for (const other of $("window").querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
  refresh();
});
$("polls").addEventListener("change", refresh);
$("pause").addEventListener("click", () => {
  paused = !paused;
  $("pause").setAttribute("aria-pressed", String(paused));
  $("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) { clearTimeout(timer); setLive("", ""); } else refresh();
});
new ResizeObserver(() => { if (latest) { drawTraffic(latest.series); drawLatency(latest.series); } }).observe($("traffic-chart"));
document.addEventListener("visibilitychange", () => { if (!document.hidden && !paused) refresh(); });

refresh();
