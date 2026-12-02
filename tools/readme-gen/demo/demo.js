// README generator demo page: form, loading and error states, results, preview tabs, copy, download and theme.
"use strict";

const $ = (id) => document.getElementById(id);
const THEMES = ["auto", "light", "dark"];
let shown = null; // the project and rules on screen, for "Improve wording with AI"

/** The status line under the form. */
function setStatus(text) {
  $("status").textContent = text;
}

/** Disables the Generate button while the repository is being read. */
function setBusy(busy) {
  $("go").disabled = busy;
  $("go").classList.toggle("loading", busy);
  $("go").querySelector(".label").textContent = busy ? "Reading repository…" : "Generate README";
  $("skeleton").hidden = !busy;
  if (busy) $("result").hidden = true;
}

/** A friendly error box (offline, repository not found, GitHub rate limit...). */
function showError(error) {
  const offline = error instanceof TypeError;
  $("error-title").textContent = offline ? "Could not reach GitHub" : error.title || "Something went wrong";
  $("error-text").textContent = offline ? "Check the internet connection and try again." : error.message;
  $("error").hidden = false;
  setStatus("");
}

/** A row of small labels (stack, features). */
function chips(id, items, accent) {
  const nodes = items.map((item) => {
    const chip = document.createElement("span");
    chip.className = `chip${accent ? " accent" : ""}`;
    chip.textContent = item;
    return chip;
  });
  if (!nodes.length) {
    const empty = document.createElement("span");
    empty.className = "empty";
    empty.textContent = "None found";
    nodes.push(empty);
  }
  $(id).replaceChildren(...nodes);
}

/** Bars showing how well the project fits each category. */
function scoreRows(project, rules) {
  const top = Math.max(THRESHOLD + 2, ...Object.values(project.scores));
  const rows = Object.entries(project.scores)
    .sort((a, b) => b[1] - a[1])
    .map(([name, score]) => {
      const row = document.createElement("div");
      row.className = `score-row${project.categories.includes(name) ? " kept" : ""}`;
      row.innerHTML = `<span class="score-name"></span>
        <span class="score-track"><span class="score-bar"></span><span class="score-line"></span></span>
        <span class="score-value"></span>`;
      row.querySelector(".score-name").textContent = rules.categories[name].label;
      row.querySelector(".score-bar").style.width = `${(score / top) * 100}%`;
      row.querySelector(".score-line").style.left = `${(THRESHOLD / top) * 100}%`;
      row.querySelector(".score-value").textContent = score;
      row.setAttribute("aria-label", `${rules.categories[name].label}: ${score} points`);
      return row;
    });
  $("scores").replaceChildren(...rows);
}

/** Shows what was found and the generated README. */
function showResult(project, rules) {
  const labels = project.categories.map((name) => rules.categories[name].label);
  $("stat-type").textContent = labels[0];
  $("stat-type-more").textContent = labels.length > 1 ? `also ${labels.slice(1).join(", ")}` : "single type";
  $("stat-files").textContent = project.files.length.toLocaleString();
  $("stat-branch").textContent = `${project.repo.owner}/${project.repo.name} · ${project.branch}`;
  $("stat-stack").textContent = project.stack.length;
  $("stat-features").textContent = project.features.length;
  chips("stack", project.stack, false);
  chips("features", project.features, true);
  scoreRows(project, rules);
  showMarkdown(project.markdown);
  shown = { project, rules, improved: null };
  setImproveLabel();
  $("result").hidden = false;
  const note = project.truncated ? " Very large repository: only part of it was read." : "";
  setStatus(`Done in ${((performance.now() - project.started) / 1000).toFixed(1)}s.${note}`);
}

/** Shows the README as raw markdown and rendered. */
function showMarkdown(markdown) {
  $("raw").textContent = markdown;
  $("rendered").innerHTML = renderMarkdown(markdown);
}

/** The label of the "Improve wording with AI" button. */
function setImproveLabel(busy = false) {
  const label = busy ? "Asking the AI…" : shown?.improved ? "Show the rules' version" : "Improve wording with AI";
  $("improve").textContent = label;
  $("improve").disabled = busy;
}

/** Rewords the sections with AI, or switches back to the rules' text if they are already reworded. */
async function toggleImprove() {
  if (!shown) return;
  const { project, rules } = shown;
  if (shown.improved) {
    shown.improved = null;
    showMarkdown(renderSection(project, rules));
    setImproveLabel();
    setStatus("Showing the rules' version.");
    return;
  }
  $("error").hidden = true;
  setImproveLabel(true);
  const started = performance.now();
  try {
    const reply = await improveWording(project, rules);
    if (shown?.project !== project) return; // a new repository was generated meanwhile
    shown.improved = reply.sections;
    showMarkdown(renderSection(project, rules, reply.sections));
    const count = Object.keys(reply.sections).length;
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    setStatus(`${count} section${count === 1 ? "" : "s"} reworded by ${reply.mode} in ${seconds}s. Type, stack and features are unchanged.`);
  } catch (error) {
    showError(error);
  } finally {
    setImproveLabel();
  }
}

/** Reads the GitHub repository, works out its facts and writes the README sections. */
async function generate(rulesReady) {
  $("error").hidden = true;
  setBusy(true);
  setStatus("");
  const started = performance.now();
  try {
    const rules = await rulesReady;
    const project = await analyseRepo($("repo").value, $("problem").value, rules);
    project.started = started;
    showResult(project, rules);
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

/** Switches between the raw and rendered README. */
function setView(view) {
  $("panes").dataset.view = view;
  document.querySelectorAll(".segmented button").forEach((button) => {
    button.setAttribute("aria-selected", String(button.dataset.view === view));
  });
}

/** Downloads the README as a file. */
function download() {
  const blob = new Blob([$("raw").textContent], { type: "text/markdown" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "README-section.md";
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Copies the README to the clipboard. */
async function copy() {
  try {
    await navigator.clipboard.writeText($("raw").textContent);
    $("copy").textContent = "Copied";
    setTimeout(() => ($("copy").textContent = "Copy"), 1500);
  } catch {
    setStatus("Copy did not work here. Select the markdown and copy it by hand.");
  }
}

/** Applies and remembers the light, dark or automatic theme. */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme").title = `Theme: ${theme}`;
  try {
    localStorage.setItem("readme-demo-theme", theme);
  } catch {
    // Private windows can block storage; the theme then lasts for this visit only.
  }
}

/** The theme chosen last time. */
function savedTheme() {
  try {
    return localStorage.getItem("readme-demo-theme") || "auto";
  } catch {
    return "auto";
  }
}

/** Connects the form and buttons to their actions. */
function wireUp(rulesReady) {
  $("form").addEventListener("submit", (event) => {
    event.preventDefault();
    generate(rulesReady);
  });
  document.querySelectorAll(".example").forEach((button) => {
    button.addEventListener("click", () => {
      $("repo").value = button.dataset.repo;
      $("problem").value = "";
      generate(rulesReady);
    });
  });
  document.querySelectorAll(".segmented button").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });
  $("improve").addEventListener("click", toggleImprove);
  $("copy").addEventListener("click", copy);
  $("download").addEventListener("click", download);
}

/** Starts the page: theme, rules file, then the form. */
async function start() {
  applyTheme(savedTheme());
  $("theme").addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length];
    applyTheme(next);
  });
  if (window.matchMedia("(max-width: 900px)").matches) setView("rendered");
  // Buttons work straight away and wait for the rules if they are still loading.
  const rules = fetch("../rules.json").then((response) => response.json());
  wireUp(rules);
  rules.catch(() => {
    showError({ title: "Could not load rules.json", message: "Serve this folder with python -m http.server from tools/readme-gen, then open /demo/." });
    $("go").disabled = true;
  });
}

start();
