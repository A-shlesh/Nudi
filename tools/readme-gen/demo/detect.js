// Rules for the README generator demo: the browser copy of detect.py and sections.py, driven by the same rules.json.
"use strict";

const SKIP_NAMES = /^(\.env|samconfig\.toml$|credentials$|id_rsa|id_ed25519)|\.(pem|key|p12|pfx|db|sqlite3?|png|jpe?g|gif|webp|ico|pdf|zip|gz|woff2?|ttf|otf|mp3|mp4|wav|exe|dll|pyc)$|secret/i;
const TEST_FILE = /(^|\/)(tests?\/|test_[^/]*\.py$|[^/]*\.(test|spec)\.[jt]s$)/;
const DATA_FOLDERS = ["data", "datasets", "samples", "fixtures"];
const MAX_FETCHED_FILES = 12;
const THRESHOLD = 3;

class FriendlyError extends Error {
  constructor(title, message) {
    super(message);
    this.title = title;
  }
}

/** Owner and name from a GitHub link, or a friendly error. */
function parseRepo(url) {
  const match = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  if (!match) throw new FriendlyError("That is not a GitHub repository address", "Paste an address like https://github.com/owner/name.");
  return { owner: match[1], name: match[2] };
}

/** Fetches JSON from the GitHub API with friendly errors (not found, rate limit). */
async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
  if (response.status === 404) {
    throw new FriendlyError("Repository not found", "Check the address, and make sure the repository is public.");
  }
  const limitReached = response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0";
  if (response.status === 403 && !limitReached) {
    throw new FriendlyError("GitHub refused the request", "The repository may be private or blocked. Try another public repository.");
  }
  if (limitReached) {
    throw new FriendlyError("GitHub's hourly limit is used up", "GitHub allows about 60 requests an hour per network without signing in. Try again later.");
  }
  if (!response.ok) throw new FriendlyError("GitHub answered with an error", `Status ${response.status}. Try again in a moment.`);
  return response.json();
}

/** A file's text from the repository ("" if it cannot be read). */
async function getText(repo, branch, path) {
  const response = await fetch(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/${branch}/${path}`);
  return response.ok ? response.text() : "";
}

/** The default branch and every file path in the repository. */
async function readRepo(repo) {
  const info = await getJson(`https://api.github.com/repos/${repo.owner}/${repo.name}`);
  const branch = info.default_branch;
  const tree = await getJson(`https://api.github.com/repos/${repo.owner}/${repo.name}/git/trees/${branch}?recursive=1`);
  const all = tree.tree.filter((item) => item.type === "blob").map((item) => item.path);
  return { branch, all, truncated: Boolean(tree.truncated) };
}

/** True for files worth looking at (not private or binary files, not skipped folders). */
function keepFile(path, rules) {
  const parts = path.split("/");
  const name = parts[parts.length - 1];
  return !SKIP_NAMES.test(name) && !parts.slice(0, -1).some((part) => rules.skip_folders.includes(part));
}

/** The few files whose text is read (package lists, manifests, .gitignore, .env.example). */
function wantedFiles(all, rules) {
  const names = ["package.json", "manifest.json", ".gitignore", ".env.example"];
  return all
    .filter((path) => keepFile(path, rules) || path.endsWith(".env.example"))
    .filter((path) => names.includes(path.split("/").pop()) || /(^|\/)requirements[^/]*\.txt$/.test(path))
    .slice(0, MAX_FETCHED_FILES);
}

/** The display names of the packages the rules know about. */
function known(packages, table) {
  return [...packages].sort().filter((name) => table[name]).map((name) => table[name]);
}

/** Package names from a requirements.txt. */
function pythonPackages(text) {
  return new Set(text.split("\n").map((line) => line.trim().split(/[<>=!~\[; ]/)[0].toLowerCase())
    .filter((name) => name && !name.startsWith("#") && !name.startsWith("-")));
}

/** Package names from a package.json. */
function nodePackages(text) {
  try {
    const data = JSON.parse(text);
    return new Set([...Object.keys(data.dependencies || {}), ...Object.keys(data.devDependencies || {})]);
  } catch {
    return new Set();
  }
}

/** The tools and frameworks used, from file names and package lists. */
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
  const language = mainLanguage(files, rules);
  return [...new Set((language ? [language] : []).concat(found))];
}

/** The language with the most files. */
function mainLanguage(files, rules) {
  const counts = {};
  files.forEach((path) => {
    const dot = path.lastIndexOf(".");
    const label = dot > path.lastIndexOf("/") ? rules.languages[path.slice(dot).toLowerCase()] : null;
    if (label) counts[label] = (counts[label] || 0) + 1;
  });
  const names = Object.keys(counts).sort();
  return names.length ? names.reduce((best, name) => (counts[name] > counts[best] ? name : best)) : null;
}

/** Escapes text for use inside a regular expression. */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** How well the project fits one category, from files, stack and problem words. */
function categoryScore(rule, files, stack, problem) {
  const lowered = files.map((path) => path.toLowerCase());
  const text = problem.toLowerCase();
  const stackHits = rule.stack.filter((name) => stack.includes(name)).length * 2;
  const pathHits = rule.paths.filter((pattern) => lowered.some((path) => path.includes(pattern))).length;
  const wordHits = rule.words.filter((word) => new RegExp(`\\b${escapeRegExp(word)}\\b`).test(text)).length;
  return stackHits + pathHits + wordHits;
}

/** Scores for every category. */
function scoreCategories(files, stack, problem, rules) {
  return Object.fromEntries(
    Object.entries(rules.categories).map(([name, rule]) => [name, categoryScore(rule, files, stack, problem)]),
  );
}

/** The categories that fit best. */
function detectCategories(scores) {
  const chosen = Object.keys(scores).filter((name) => scores[name] >= THRESHOLD).sort((a, b) => scores[b] - scores[a]);
  if (chosen.length) return chosen;
  // Nothing is clear: take the best guess, or call it a web app when there is no signal at all.
  const best = Object.keys(scores).reduce((top, name) => (scores[name] > scores[top] ? name : top));
  return scores[best] > 0 ? [best] : ["web_app"];
}

/** The first plain paragraphs of the existing README. */
function readmeIntro(readme) {
  const text = readme.replace(/<!-- readme-gen:start -->[\s\S]*?<!-- readme-gen:end -->/, "");
  return text.split(/\n\s*\n/).map((part) => part.trim())
    .filter((part) => part && !/^(#|\[|!|<|\||```|>)/.test(part))
    .slice(0, 2).join("\n\n");
}

/** Feature names found from file names. */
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

/** The npm commands from a package.json. */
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

/** One function per README section, each writing that section from the facts. */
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
      if (!lines.length && (files.includes("pyproject.toml") || files.includes("setup.py"))) lines.push("pip install .");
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

/** The rules' text for each section this project gets, by title. */
function draftSections(project, rules) {
  const write = writers(project);
  const titles = [...new Set(project.categories.flatMap((name) => rules.sections[name]))];
  return Object.fromEntries(titles.map((title) => [title, write[title]()]));
}

/** The README section; `improved` holds AI rewordings that replace the rules' text for those titles. */
function renderSection(project, rules, improved = {}) {
  const drafts = draftSections(project, rules);
  const labels = project.categories.map((name) => rules.categories[name].label).join(", ");
  const lines = [
    "## Project overview",
    "",
    `**Type:** ${labels}  `,
    `**Built with:** ${project.stack.join(", ") || "not detected"}`,
    "",
    "<sub>This section is refreshed automatically when the code changes. Edit the rest of the README by hand.</sub>",
  ];
  Object.entries(drafts).forEach(([title, text]) => lines.push("", `### ${title}`, "", improved[title] || text));
  return lines.join("\n");
}

/** AI model setting names from .env.example files (names only). */
function modelSettings(contents) {
  const names = new Set();
  Object.entries(contents).filter(([path]) => path.endsWith(".env.example")).forEach(([, text]) => {
    for (const match of text.matchAll(/^\s*([A-Z_]*MODEL[A-Z_]*)\s*=/gm)) names.add(match[1]);
  });
  return [...names].sort();
}

/** Everything the page shows for a repository: facts, scores and the README sections. */
async function analyseRepo(url, problemText, rules) {
  const repo = parseRepo(url);
  const { branch, all, truncated } = await readRepo(repo);
  const files = all.filter((path) => keepFile(path, rules)).sort();
  const wanted = wantedFiles(all, rules);
  const texts = await Promise.all(wanted.map((path) => getText(repo, branch, path)));
  const contents = Object.fromEntries(wanted.map((path, index) => [path, texts[index]]));
  const problem = problemText.trim()
    || (await getText(repo, branch, "docs/PROBLEM.md"))
    || readmeIntro(await getText(repo, branch, "README.md"));
  const stack = detectStack(files, contents, rules);
  const scores = scoreCategories(files, stack, problem, rules);
  const project = {
    repo,
    branch,
    truncated,
    files,
    contents,
    problem,
    stack,
    scores,
    categories: detectCategories(scores),
    features: detectFeatures(files, rules),
    modelSettings: modelSettings(contents),
  };
  project.markdown = renderSection(project, rules);
  return project;
}
