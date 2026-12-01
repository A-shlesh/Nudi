// README generator demo: reads a public GitHub repo, applies the same rules.json as the Action, and previews the section.
"use strict";

const SKIP_NAMES = /^(\.env|samconfig\.toml$|credentials$|id_rsa|id_ed25519)|\.(pem|key|p12|pfx|db|sqlite3?|png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|otf|mp3|mp4|wav|exe|dll|pyc)$|secret/i;
const TEST_FILE = /(^|\/)(tests?\/|test_[^/]*\.py$|[^/]*\.(test|spec)\.[jt]s$)/;
const DATA_FOLDERS = ["data", "datasets", "samples", "fixtures"];
const MAX_FETCHED_FILES = 12;

const $ = (id) => document.getElementById(id);

function setStatus(text, kind) {
  $("status").textContent = text;
  $("status").className = `status ${kind || ""}`;
}

function parseRepo(url) {
  const match = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  if (!match) throw new Error("Paste a GitHub address like https://github.com/owner/name");
  return { owner: match[1], name: match[2] };
}

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (response.status === 404) throw new Error("Repository not found. Is it public, and is the address right?");
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub's hourly limit for this network is used up. Try again in a while.");
  }
  if (!response.ok) throw new Error(`GitHub answered with an error (${response.status}). Try again.`);
  return response.json();
}

async function getText(repo, branch, path) {
  const response = await fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${branch}/${path}`);
  return response.ok ? response.text() : "";
}

async function readRepo(repo) {
  const info = await getJson(`https://api.github.com/repos/${repo.owner}/${repo.name}`);
  const branch = info.default_branch;
  const tree = await getJson(`https://api.github.com/repos/${repo.owner}/${repo.name}/git/trees/${branch}?recursive=1`);
  const all = tree.tree.filter((item) => item.type === "blob").map((item) => item.path);
  return { branch, all, truncated: Boolean(tree.truncated) };
}

function keepFile(path, rules) {
  const parts = path.split("/");
  const name = parts[parts.length - 1];
  return !SKIP_NAMES.test(name) && !parts.slice(0, -1).some((part) => rules.skip_folders.includes(part));
}

function wantedFiles(all, rules) {
  const names = ["package.json", "manifest.json", ".gitignore", ".env.example"];
  return all
    .filter((path) => keepFile(path, rules) || path.endsWith(".env.example"))
    .filter((path) => names.includes(path.split("/").pop()) || /(^|\/)requirements[^/]*\.txt$/.test(path))
    .slice(0, MAX_FETCHED_FILES);
}

function known(packages, table) {
  return [...packages].sort().filter((name) => table[name]).map((name) => table[name]);
}

function pythonPackages(text) {
  return new Set(text.split("\n").map((line) => line.trim().split(/[<>=!~\[; ]/)[0].toLowerCase())
    .filter((name) => name && !name.startsWith("#") && !name.startsWith("-")));
}

function nodePackages(text) {
  try {
    const data = JSON.parse(text);
    return new Set([...Object.keys(data.dependencies || {}), ...Object.keys(data.devDependencies || {})]);
  } catch {
    return new Set();
  }
}

function detectStack(files, contents, rules) {
  const found = [];
  for (const path of files) {
    const name = path.split("/").pop();
    const text = contents[path] || "";
    let label = rules.files[name];
    if (label === "Chrome extension" && !text.includes('"manifest_version"')) label = null;
    if (label) found.push(label);
    if (/^requirements.*\.txt$/.test(name)) found.push(...known(pythonPackages(text), rules.python_packages));
    if (name === "package.json") found.push(...known(nodePackages(text), rules.node_packages));
  }
  if (files.some((path) => path.startsWith(".github/workflows/"))) found.push("GitHub Actions");
  return [...new Set(found)];
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function categoryScore(rule, files, stack, problem) {
  const lowered = files.map((path) => path.toLowerCase());
  const text = problem.toLowerCase();
  const stackHits = rule.stack.filter((name) => stack.includes(name)).length * 2;
  const pathHits = rule.paths.filter((pattern) => lowered.some((path) => path.includes(pattern))).length;
  const wordHits = rule.words.filter((word) => new RegExp(`\\b${escapeRegExp(word)}\\b`).test(text)).length;
  return stackHits + pathHits + wordHits;
}

function detectCategories(files, stack, problem, rules) {
  const scores = Object.fromEntries(
    Object.entries(rules.categories).map(([name, rule]) => [name, categoryScore(rule, files, stack, problem)]),
  );
  const chosen = Object.keys(scores).filter((name) => scores[name] >= 3).sort((a, b) => scores[b] - scores[a]);
  return chosen.length ? chosen : ["web_app"];
}

function detectFeatures(files, rules) {
  const lowered = files.map((path) => path.toLowerCase());
  const found = Object.entries(rules.features)
    .filter(([key]) => lowered.some((path) => path.includes(key)))
    .map(([, label]) => label);
  return [...new Set(found)];
}

const bullets = (items, empty) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
const codeBlock = (lines, empty) => (lines.length ? "```bash\n" + lines.join("\n") + "\n```" : empty);
const stem = (path) => path.split("/").pop().replace(/\.[^.]*$/, "").toLowerCase();
const folderOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".");
const named = (files, pattern) => files.filter((path) => pattern.test(stem(path)) && !TEST_FILE.test(path));

function npmScripts(path, text) {
  let scripts = {};
  try {
    scripts = JSON.parse(text).scripts || {};
  } catch {
    return [];
  }
  const folder = folderOf(path);
  return Object.keys(scripts).map((name) => (folder === "." ? `npm run ${name}` : `(cd ${folder} && npm run ${name})`));
}

function writers(project) {
  const { files, contents } = project;
  const usage = () => {
    const lines = files.filter((path) => !path.includes("/") && path.endsWith(".sh")).map((path) => `./${path}`);
    files.filter((path) => path.split("/").pop() === "package.json")
      .forEach((path) => lines.push(...npmScripts(path, contents[path] || "")));
    return codeBlock(lines, "No start scripts found.");
  };
  return {
    Features: () => bullets(project.features, "No features found from the file names yet."),
    Architecture: () => {
      const counts = {};
      files.filter((path) => path.includes("/")).forEach((path) => {
        const top = path.split("/")[0];
        counts[top] = (counts[top] || 0) + 1;
      });
      const rows = Object.keys(counts).sort().map((folder) => `| \`${folder}/\` | ${counts[folder]} |`);
      return rows.length ? "| Folder | Files |\n|---|---|\n" + rows.join("\n") : "A single-folder project.";
    },
    Install: () => {
      const lines = files.filter((path) => path.split("/").pop() === "requirements.txt").map((path) => `pip install -r ${path}`);
      files.filter((path) => path.split("/").pop() === "package.json").forEach((path) => {
        lines.push(folderOf(path) === "." ? "npm install" : `(cd ${folderOf(path)} && npm install)`);
      });
      return codeBlock(lines, "No install files found.");
    },
    Usage: usage,
    Commands: usage,
    Models: () => {
      const providers = files.filter((path) => path.includes("/providers/") && path.endsWith(".py") && !path.endsWith("__init__.py"))
        .map((path) => stem(path).charAt(0).toUpperCase() + stem(path).slice(1));
      const items = providers.length ? [`Providers: ${providers.join(", ")}`] : [];
      if (project.modelSettings.length) items.push(`Chosen with: ${project.modelSettings.map((name) => `\`${name}\``).join(", ")}`);
      return bullets(items, "No model files or settings found.");
    },
    Datasets: () => bullets(
      files.filter((path) => /\.(csv|json|jsonl|parquet|tsv)$/.test(path)
        && path.toLowerCase().split("/").slice(0, -1).some((part) => DATA_FOLDERS.includes(part)))
        .map((path) => `\`${path}\``),
      "No dataset files in the repository.",
    ),
    Metrics: () => {
      const tests = files.filter((path) => TEST_FILE.test(path) && /\.(py|ts|js)$/.test(path));
      const workflows = files.filter((path) => path.startsWith(".github/workflows/")).map((path) => path.split("/").pop());
      const items = tests.length ? [`${tests.length} test files`] : [];
      if (workflows.length) items.push(`Checked on every change by: ${workflows.join(", ")}`);
      return bullets(items, "No tests found yet.");
    },
    "Use case": () => {
      const paragraph = project.problem.split(/\n\s*\n/).map((part) => part.trim()).find((part) => part && !part.startsWith("#"));
      return paragraph ? paragraph.split(/\s+/).join(" ") : "Add a problem statement (docs/PROBLEM.md) to describe the use case.";
    },
    "Transaction flow": () => bullets(
      named(files, /payment|transaction|checkout|approval|wallet|ledger/).map((path) => `\`${path}\``),
      "No payment code found.",
    ),
    Security: () => bullets(
      named(files, /privacy|sanitize|auth|security|trust|lookalike|https/).map((path) => `\`${path}\``),
      "No security-related files found.",
    ),
    Integrations: () => bullets(
      files.filter((path) => path.startsWith(".github/workflows/") || /(^|\/)action\.ya?ml$/.test(path)).map((path) => `\`${path}\``),
      "No integrations found.",
    ),
  };
}

function renderSection(project, rules) {
  const write = writers(project);
  const titles = [...new Set(project.categories.flatMap((name) => rules.sections[name]))];
  const labels = project.categories.map((name) => rules.categories[name].label).join(", ");
  const lines = [
    "## Project overview",
    "",
    `**Type:** ${labels}  `,
    `**Built with:** ${project.stack.join(", ") || "not detected"}`,
    "",
    "<sub>This section is refreshed automatically when the code changes. Edit the rest of the README by hand.</sub>",
  ];
  titles.forEach((title) => lines.push("", `### ${title}`, "", write[title]()));
  return lines.join("\n");
}

function modelSettings(contents) {
  const names = new Set();
  Object.entries(contents).filter(([path]) => path.endsWith(".env.example")).forEach(([, text]) => {
    for (const match of text.matchAll(/^\s*([A-Z_]*MODEL[A-Z_]*)\s*=/gm)) names.add(match[1]);
  });
  return [...names].sort();
}

function chips(id, items, mainFirst) {
  $(id).replaceChildren(...(items.length ? items : ["none found"]).map((item, index) => {
    const chip = document.createElement("span");
    chip.className = `chip${mainFirst && index === 0 ? " main" : ""}`;
    chip.textContent = item;
    return chip;
  }));
}

async function generate(rules) {
  $("result").hidden = true;
  const repo = parseRepo($("repo").value);
  setStatus("Reading the repository from GitHub…", "loading");
  const { branch, all, truncated } = await readRepo(repo);
  const files = all.filter((path) => keepFile(path, rules)).sort();
  const wanted = wantedFiles(all, rules);
  const texts = await Promise.all(wanted.map((path) => getText(repo, branch, path)));
  const contents = Object.fromEntries(wanted.map((path, index) => [path, texts[index]]));
  const problem = $("problem").value.trim() || (await getText(repo, branch, "docs/PROBLEM.md"));
  const stack = detectStack(files, contents, rules);
  const project = {
    files,
    contents,
    problem,
    stack,
    categories: detectCategories(files, stack, problem, rules),
    features: detectFeatures(files, rules),
    modelSettings: modelSettings(contents),
  };
  const markdown = renderSection(project, rules);
  chips("categories", project.categories.map((name) => rules.categories[name].label), true);
  chips("stack", project.stack);
  chips("features", project.features);
  $("raw").textContent = markdown;
  $("rendered").innerHTML = renderMarkdown(markdown);
  $("result").hidden = false;
  const note = truncated ? " Very large repository: only part of it was read." : "";
  setStatus(`Done: ${files.length} files read from ${repo.owner}/${repo.name} (${branch}).${note}`, "");
}

async function start() {
  let rules;
  try {
    rules = await (await fetch("../rules.json")).json();
  } catch {
    setStatus("Could not load rules.json. Serve this folder with: python -m http.server (from tools/readme-gen).", "error");
    $("go").disabled = true;
    return;
  }
  $("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("go").disabled = true;
    try {
      await generate(rules);
    } catch (error) {
      const offline = error instanceof TypeError;
      setStatus(offline ? "Could not reach GitHub. Check the internet connection and try again." : error.message, "error");
    } finally {
      $("go").disabled = false;
    }
  });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("raw").textContent);
      setStatus("Markdown copied.", "");
    } catch {
      setStatus("Copy did not work here. Select the text and copy it by hand.", "error");
    }
  });
}

start();
