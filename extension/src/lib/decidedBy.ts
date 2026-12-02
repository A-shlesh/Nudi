// "How Nudi decided": a small tag saying who made a finding or answer —
// Nudi's own rules, the AI, or a family member.

import type { DecidedBy } from "../types";
import { t } from "./i18n";
import { el } from "./ui";

const LABELS = { rules: "decided.rules", ai: "decided.ai", family: "decided.family" } as const;

/** A small tag that says who decided: Nudi's rules, the AI, or family. */
export function decidedByTag(by: DecidedBy): HTMLElement {
  const tag = el("span", `decided-tag ${by}`, t(LABELS[by]));
  tag.title = t("decided.title");
  return tag;
}
