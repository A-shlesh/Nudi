// Small markdown renderer for the demo: headings, paragraphs, bullet and numbered lists, tables, code and inline styles.
"use strict";

/** Escapes text so it shows as text, never as HTML. */
function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Inline markdown: code, bold and https links (escaped first, so it is safe). */
function inline(text) {
  return escapeHtml(text)
    .replace(/&lt;sub&gt;(.*?)&lt;\/sub&gt;/g, "<small>$1</small>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
}

/** One markdown table row as HTML. */
function tableRow(line, cell) {
  const cells = line.trim().replace(/^\||\|$/g, "").split("|");
  return "<tr>" + cells.map((text) => `<${cell}>${inline(text.trim())}</${cell}>`).join("") + "</tr>";
}

/** Markdown to HTML for the preview: headings, paragraphs, lists, tables and code. */
function renderMarkdown(source) {
  const lines = source.split("\n");
  const html = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.startsWith("```")) {
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) code.push(lines[index++]);
      html.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      index += 1;
    } else if (/^#{1,6} /.test(line)) {
      const level = line.indexOf(" ");
      html.push(`<h${level}>${inline(line.slice(level + 1))}</h${level}>`);
      index += 1;
    } else if (line.startsWith("|") && (lines[index + 1] || "").startsWith("|---")) {
      const rows = [tableRow(line, "th")];
      index += 2;
      while (index < lines.length && lines[index].startsWith("|")) rows.push(tableRow(lines[index++], "td"));
      html.push(`<table>${rows.join("")}</table>`);
    } else if (line.startsWith("- ")) {
      const items = [];
      while (index < lines.length && lines[index].startsWith("- ")) items.push(`<li>${inline(lines[index++].slice(2))}</li>`);
      html.push(`<ul>${items.join("")}</ul>`);
    } else if (/^\d+\. /.test(line)) {
      const items = [];
      while (index < lines.length && /^\d+\. /.test(lines[index])) {
        items.push(`<li>${inline(lines[index++].replace(/^\d+\. /, ""))}</li>`);
      }
      html.push(`<ol>${items.join("")}</ol>`);
    } else if (line.trim()) {
      const paragraph = [];
      while (index < lines.length && lines[index].trim() && !/^(#|- |\d+\. |\||```)/.test(lines[index])) {
        paragraph.push(inline(lines[index].replace(/ {2}$/, "")) + (lines[index].endsWith("  ") ? "<br>" : ""));
        index += 1;
      }
      html.push(`<p>${paragraph.join(" ")}</p>`);
    } else {
      index += 1;
    }
  }
  return html.join("\n");
}
