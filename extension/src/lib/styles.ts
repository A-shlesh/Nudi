// Styles the panel and on-page overlays.

import { FONT_FAMILY } from "./fonts";

export const STYLES = `
  :host { all: initial; }

  .app {
    --ink: #1a1a1a;          /* main text */
    --ink-2: #48443c;        /* secondary text, still 9:1 */
    --paper: #ffffff;
    --canvas: #f7f4ee;       /* warm panel background */
    --line: #d6d0c4;
    --line-strong: #8c8579;
    --brand: #0f5257;        /* deep teal, 8.9:1 on white */
    --brand-dark: #0a3a3e;
    --brand-tint: #e3efee;
    --focus: #ffbf47;        /* keyboard focus yellow */
    --danger: #a4161a;  --danger-tint: #fcebeb;
    --warn: #6b4500;    --warn-tint: #fff3d6;  --warn-line: #d9a441;
    --safe: #1e6b3a;    --safe-tint: #e6f2e9;
    --scale: 1;
    font-family: "${FONT_FAMILY}", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
    font-size: calc(18px * var(--scale));
    line-height: 1.45;
    color: var(--ink);
  }
  .app * { box-sizing: border-box; font-family: inherit; }

  /* Every interactive thing gets the same, very visible focus style. */
  .app :is(button, input, select, summary, a):focus-visible {
    outline: 3px solid var(--ink); outline-offset: 2px; box-shadow: 0 0 0 6px var(--focus);
  }

  .panel :is(button, summary, a, select):active:not(:disabled) { filter: brightness(0.86); }
  .panel .panel-box { position: relative; }
  .panel details:not([open]) > .panel-close { display: none; }
  .panel details[open] > summary { padding-inline-end: 64px; }
  .panel .answer-quote.panel-box { min-height: 54px; }
  .panel .panel-close { width: 44px; height: 44px; inset: 6px 6px auto auto; }
  .panel details[open] > :not(summary, .panel-close) { animation: fade-up 0.18s ease both; }
  .panel :is(.notice, .voice-question, .explain-card, .answer-quote).panel-box { padding-inline-end: 60px; }
  .shared-details[open] > summary { min-height: 54px; }

  /* ================= Side panel ================= */
  .panel {
    position: fixed; top: 0; right: 0; bottom: 0; z-index: 2147483646;
    width: 440px; max-width: 100vw; display: flex; flex-direction: column;
    background: var(--canvas); border-left: 1px solid var(--line);
    box-shadow: -16px 0 40px rgba(26, 26, 26, 0.16);
    animation: slide-in 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  @keyframes slide-in { from { transform: translateX(40px); opacity: 0; } }

  .header {
    flex: none; display: flex; align-items: center; gap: 12px;
    padding: 14px 16px 14px 20px; background: var(--brand); color: #fff;
  }
  .wordmark { flex: 1; min-width: 0; }
  .wordmark-name { font-size: 24px; font-weight: 700; line-height: 1; letter-spacing: 0.01em; }
  .wordmark-sub { font-size: 14px; opacity: 0.9; margin-top: 4px; }
  .header-btn {
    min-height: 44px; padding: 0 14px; border-radius: 8px; cursor: pointer;
    border: 2px solid rgba(255, 255, 255, 0.7); background: transparent; color: #fff;
    font-size: 16px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px;
  }
  .header-btn:hover { background: rgba(255, 255, 255, 0.12); border-color: #fff; }
  .header .header-btn:focus-visible { outline: 3px solid var(--focus); box-shadow: none; }

  .body { flex: 1; overflow-y: auto; padding: 20px 20px 28px; overflow-wrap: anywhere; }
  .body h2 { font-size: calc(21px * var(--scale)); font-weight: 700; margin: 30px 0 12px; line-height: 1.25; }
  .confused { margin-bottom: 16px; }
  .confused-trigger { width: 100%; }
  .confused-dialog {
    width: min(390px, calc(100vw - 32px)); max-height: calc(100dvh - 32px);
    padding: 18px; border: 2px solid var(--brand); border-radius: 12px; color: var(--ink);
    background: var(--paper); overflow-wrap: anywhere; animation: fade-up 0.2s ease both;
  }
  .confused-dialog::backdrop { background: rgb(26 26 26 / 48%); }
  .body .confused-dialog h2 { margin: 0 48px 12px 0; }
  .confused-recap p { margin: 0 0 12px; }
  .confused-actions { display: grid; gap: 12px; }
  .confused-actions button { min-width: 0; }
  .confused-dialog > .muted { margin: 10px 0 0; }
  .confused-dialog > .muted:empty { display: none; }
  .summary { margin: 18px 0 0; }
  .muted { color: var(--ink-2); }


  .family-help-bar {
    flex: none; padding: 8px 16px 10px; background: var(--canvas);
    border-bottom: 1px solid var(--line);
  }
  .family-help-bar .family-help-button { width: 100%; }
  .family-help-calls { display: grid; gap: 6px; justify-items: start; }

  .family-help-notice {
    margin: 6px 0 0; color: var(--ink-2); overflow-wrap: anywhere;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
  }
  .family-help-notice[hidden] { display: none; }
  .family-help-announcement {
    position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);
  }
  .family-help {
    width: min(410px, calc(100vw - 20px)); max-height: calc(100vh - 20px);
    padding: 16px; border: 2px solid var(--brand); border-radius: 16px;
    color: var(--ink); background: var(--paper); overflow-wrap: anywhere;
  }
  .family-help [hidden] { display: none !important; }
  .family-help::backdrop { background: rgb(0 0 0 / 45%); }
  .family-help[open] { animation: fade-up 0.18s ease both; }
  .family-help h2 { margin: 6px 58px 16px 0; font-size: 1.25em; }
  .family-help p { margin: 8px 0; }
  .family-help-context { white-space: pre-line; background: var(--brand-tint); padding: 8px; border-radius: 8px; }
  .family-help .ask-input { width: 100%; min-height: 92px; resize: vertical; }
  .family-help textarea:focus-visible, .family-help a:focus-visible {
    outline: 3px solid var(--ink); outline-offset: 2px; box-shadow: 0 0 0 6px var(--focus);
  }
  .family-help-status { min-height: 1.5em; }
  .family-help-message { border-top: 1px solid var(--line); padding: 8px 0; }
  @media (prefers-reduced-motion: reduce) { .family-help[open] { animation: none; } }

  /* ================= Verdict (is this page safe?) ================= */
  .verdict {
    padding: 16px 18px; border-radius: 10px; border-left: 8px solid; background: var(--paper);
    animation: fade-up 0.3s ease both;
  }
  .verdict-title { display: flex; align-items: center; gap: 10px; font-size: calc(21px * var(--scale)); font-weight: 700; line-height: 1.25; }
  .verdict p { margin: 6px 0 0; }
  .verdict.safe { border-color: var(--safe); background: var(--safe-tint); }
  .verdict.safe .verdict-title { color: var(--safe); }
  .verdict.careful { border-color: var(--warn-line); background: var(--warn-tint); }
  .verdict.careful .verdict-title { color: var(--warn); }
  .verdict.risky { border-color: var(--danger); background: var(--danger-tint); }
  .verdict.risky .verdict-title { color: var(--danger); }

  .link-btn {
    display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 2px;
    border: 0; background: none; cursor: pointer; color: var(--brand); font-size: calc(17px * var(--scale));
    font-weight: 700; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 2px;
  }
  .link-btn:hover { color: var(--brand-dark); text-decoration-thickness: 3px; }

  /* ================= Big choices ================= */
  .choices { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
  .choices:has(+ .extra-choices[open]) { display: none; }
  .extra-choice-controls { display: flex; flex-wrap: wrap; gap: 12px; }
  .extra-choice-controls:empty { display: none; }
  .choice { animation: fade-up 0.3s ease both; }
  .choice-btn {
    width: 100%; min-height: 68px; display: grid; grid-template-columns: 44px 1fr; align-items: center; gap: 14px;
    padding: 12px 16px; text-align: left; cursor: pointer; color: var(--ink);
    background: var(--paper); border: 2px solid var(--line-strong); border-radius: 12px;
    box-shadow: 0 4px 0 var(--line-strong); transition: border-color 0.12s, box-shadow 0.12s, transform 0.12s;
    font-size: calc(20px * var(--scale)); font-weight: 700; line-height: 1.25;
  }
  .choice-btn:hover { border-color: var(--brand); box-shadow: 0 4px 0 var(--brand); }
  .choice-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 var(--brand); }
  .choice-num {
    width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center;
    background: var(--brand); color: #fff; font-size: 20px; font-weight: 700;
  }
  .choice-note { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: calc(15px * var(--scale)); font-weight: 400; color: var(--warn); }
  .choice-btn.payment { border-color: var(--warn-line); box-shadow: 0 4px 0 var(--warn-line); }
  .choice-btn.payment .choice-num { background: var(--warn); }
  .choice .link-btn { margin-left: 60px; }

  /* ================= Watch out ================= */
  .notice {
    display: grid; grid-template-columns: 24px 1fr; gap: 12px; padding: 14px 16px; margin-bottom: 10px;
    background: var(--paper); border: 1px solid var(--line); border-left: 6px solid; border-radius: 8px;
    animation: fade-up 0.3s ease both;
  }
  .notice svg { margin-top: 2px; }
  .notice.danger { border-left-color: var(--danger); } .notice.danger svg { color: var(--danger); }
  .notice.caution { border-left-color: var(--warn-line); } .notice.caution svg { color: var(--warn); }
  .notice.info { border-left-color: var(--brand); } .notice.info svg { color: var(--brand); }
  .notice.fix { border-left-color: var(--brand); background: var(--brand-tint); border-color: #b9d5d3; }
  .notice.fix svg { color: var(--brand); }
  .notice.done { border-left-color: var(--safe); background: var(--safe-tint); } .notice.done svg { color: var(--safe); }
  .notice-title { font-weight: 700; margin-bottom: 2px; }

  .btn {
    min-height: 56px; padding: 0 20px; border-radius: 10px; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    font-size: calc(18px * var(--scale)); font-weight: 700; transition: transform 0.12s, box-shadow 0.12s;
  }
  .btn:active { transform: translateY(3px); }
  .btn.primary { border: 0; background: var(--brand); color: #fff; box-shadow: 0 4px 0 var(--brand-dark); }
  .btn.primary:hover { background: var(--brand-dark); }
  .btn.primary:active { box-shadow: 0 1px 0 var(--brand-dark); }
  .btn.secondary { border: 2px solid var(--ink); background: var(--paper); color: var(--ink); box-shadow: 0 4px 0 var(--ink); }
  .btn.secondary:hover { background: var(--canvas); }
  .btn.secondary:active { box-shadow: 0 1px 0 var(--ink); }
  .notice .btn { margin-top: 12px; min-height: 52px; }

  /* ================= Ask ================= */
  .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
  .chip {
    min-height: 44px; padding: 0 16px; border-radius: 999px; cursor: pointer;
    border: 2px solid var(--line-strong); background: var(--paper); color: var(--ink);
    font-size: calc(16px * var(--scale)); font-weight: 700;
  }
  .chip:hover { border-color: var(--brand); color: var(--brand); }
  .ask-label { display: block; font-weight: 700; margin-bottom: 6px; }
  .ask-form { display: flex; gap: 8px; }
  .ask-input {
    flex: 1; min-width: 0; min-height: 56px; padding: 0 14px; border-radius: 10px;
    border: 2px solid var(--ink-2); background: var(--paper); color: var(--ink); font-size: calc(18px * var(--scale));
  }
  .ask-input::placeholder { color: #6b665c; }
  .answer {
    margin-top: 14px; padding: 14px 16px; border-radius: 10px; background: var(--paper);
    border: 1px solid var(--line); border-left: 6px solid var(--brand); animation: fade-up 0.25s ease both;
  }
  .answer-who { font-size: 14px; font-weight: 700; color: var(--brand); text-transform: none; margin-bottom: 2px; }

  /* ================= Bottom controls ================= */
  .controls { flex: none; padding: 10px 16px 12px; background: var(--paper); border-top: 1px solid var(--line); display: grid; gap: 10px; }
  .controls-row { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; }
  .controls .btn { width: 100%; min-height: 46px; font-size: calc(16px * var(--scale)); padding: 4px 10px; overflow-wrap: anywhere; box-shadow: 0 3px 0 var(--brand-dark); }
  .controls .btn.secondary { box-shadow: 0 3px 0 var(--ink); }
  .controls .settings-btn { width: 50px; padding: 0; }
  .settings-btn[aria-expanded="true"] { background: var(--canvas); }
  .btn.listening { background: var(--danger); box-shadow: 0 4px 0 #6e0f12; color: #fff; border-color: var(--danger); }
  .settings-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .settings-box { position: relative; display: grid; gap: 12px; padding: 12px 14px 14px; border: 1px solid var(--line); border-radius: 10px; animation: fade-up 0.18s ease both; }
  .settings-box[hidden] { display: none; }
  .settings-title { margin: 0; padding-inline-end: 52px; font-size: calc(18px * var(--scale)); }
  .language-field { display: grid; gap: 6px; }
  .language-field select {
    min-height: 48px; width: 100%; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px;
    background: var(--paper); color: inherit; font: inherit;
  }
  .speech-sample { margin: 0; }
  .speech-sample:empty { display: none; }
  .setting-label { font-size: 15px; font-weight: 700; color: var(--ink-2); margin-right: 8px; }
  .segmented { display: inline-flex; border: 2px solid var(--line-strong); border-radius: 10px; overflow: hidden; }
  .segmented button {
    min-width: 48px; min-height: 44px; border: 0; border-right: 2px solid var(--line-strong);
    background: var(--paper); color: var(--ink); cursor: pointer; font-weight: 700;
  }
  .segmented button:last-child { border-right: 0; }
  .segmented button[aria-pressed="true"] { background: var(--ink); color: #fff; }
  .toggle {
    display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px;
    border: 2px solid var(--line-strong); border-radius: 10px; background: var(--paper); color: var(--ink);
    cursor: pointer; font-size: 15px; font-weight: 700;
  }
  .toggle .track { width: 36px; height: 20px; border-radius: 999px; background: var(--line-strong); position: relative; transition: background 0.15s; }
  .toggle .track::after {
    content: ""; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%;
    background: #fff; transition: transform 0.15s;
  }
  .toggle[aria-pressed="true"] .track { background: var(--brand); }
  .toggle[aria-pressed="true"] .track::after { transform: translateX(16px); }
  .privacy-line { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ink-2); }

  /* ================= Loading ================= */
  .loading { display: grid; gap: 14px; padding-top: 8px; }
  .loading-title { font-size: 22px; font-weight: 700; display: flex; align-items: center; gap: 12px; }
  .spinner { width: 28px; height: 28px; border-radius: 50%; border: 4px solid var(--brand-tint); border-top-color: var(--brand); animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .skeleton { height: 68px; border-radius: 12px; background: linear-gradient(90deg, #ece7dd 0%, #f7f4ee 50%, #ece7dd 100%); background-size: 200% 100%; animation: shimmer 1.2s linear infinite; }
  @keyframes shimmer { to { background-position: -200% 0; } }

  /* ================= "Open Nudi" tab (panel hidden) ================= */
  .tab {
    position: fixed; right: 0; top: 40%; z-index: 2147483646; display: flex; align-items: center; gap: 10px;
    padding: 12px 18px 12px 14px; border: 0; border-radius: 12px 0 0 12px; cursor: pointer;
    background: var(--brand); color: #fff; font-size: 18px; font-weight: 700;
    box-shadow: -6px 6px 20px rgba(26, 26, 26, 0.25); animation: slide-in 0.25s ease;
  }
  .tab:hover { background: var(--brand-dark); }

  /* ================= Spotlight ("Show me") ================= */
  .spot-layer { position: fixed; inset: 0; z-index: 2147483647; cursor: pointer; animation: fade 0.3s ease; }
  .spot {
    position: fixed; border-radius: 10px; pointer-events: none;
    box-shadow: 0 0 0 4px var(--focus), 0 0 0 9999px rgba(26, 26, 26, 0.66);
    animation: ring 1.4s ease-in-out infinite;
  }
  @keyframes ring { 50% { box-shadow: 0 0 0 10px var(--focus), 0 0 0 9999px rgba(26, 26, 26, 0.66); } }
  .tip {
    position: fixed; width: 320px; padding: 16px 18px; border-radius: 12px; cursor: default;
    background: var(--paper); color: var(--ink); border: 2px solid var(--ink);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35); animation: fade-up 0.25s ease;
  }
  .tip-title { font-size: 20px; font-weight: 700; margin-bottom: 12px; }

  /* ================= Payment check ================= */
  .backdrop {
    position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center;
    padding: 16px; background: rgba(26, 26, 26, 0.7); animation: fade 0.2s ease;
  }
  @keyframes fade { from { opacity: 0; } }
  .dialog {
    width: min(480px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; padding: 28px;
    border-radius: 16px; background: var(--paper); color: var(--ink); border-top: 10px solid var(--warn-line);
    box-shadow: 0 30px 80px rgba(0, 0, 0, 0.4); animation: rise 0.25s ease;
  }
  @keyframes rise { from { transform: translateY(16px); opacity: 0; } }
  .dialog h2 { margin: 0 0 6px; font-size: 28px; line-height: 1.2; }
  .amount { margin: 18px 0; padding: 14px 18px; border-radius: 10px; background: var(--warn-tint); border: 2px solid var(--warn-line); }
  .amount-label { font-size: 15px; font-weight: 700; color: var(--warn); }
  .amount-value { font-size: 40px; font-weight: 700; line-height: 1.1; color: var(--ink); }
  .checklist { margin: 0 0 22px; padding: 0; list-style: none; display: grid; gap: 8px; }
  .checklist li { display: grid; grid-template-columns: 24px 1fr; gap: 10px; }
  .checklist svg { color: var(--brand); margin-top: 2px; }
  .dialog-buttons { display: grid; gap: 14px; }
  .dialog .btn { width: 100%; min-height: 60px; font-size: 20px; }
  .dialog .privacy-line { margin-top: 16px; }

  /* Close (X) button in the top corner of every Nudi box: big, round, always visible. */
  .dialog-frame { position: relative; width: min(480px, 100%); }
  .dialog-frame .dialog { width: 100%; padding-right: 76px; }
  .close-x {
    position: absolute; top: 18px; right: 14px; width: 52px; height: 52px; padding: 0; z-index: 1;
    display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    border-radius: 50%; border: 2px solid var(--ink); background: var(--paper); color: var(--ink);
  }
  .close-x:hover { background: var(--warn-tint); }
  .close-x:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .tip { padding-right: 70px; }
  .tip .close-x { top: 10px; right: 10px; width: 44px; height: 44px; }

  /* ================= Side panel version ================= */
  /* In Chrome's side panel Nudi fills the panel instead of floating over the page. */
  .panel.docked {
    position: static; width: 100%; max-width: none; height: 100vh;
    border-left: 0; box-shadow: none; animation: none;
  }
  .share-badge {
    flex: none; padding: 6px 10px; border-radius: 999px; font-size: 13px; font-weight: 700;
    background: rgba(255, 255, 255, 0.16); border: 2px solid rgba(255, 255, 255, 0.7);
  }
  @media (max-width: 360px) {
    .panel.docked .header:has(.share-badge) { flex-wrap: wrap; }
    .panel.docked .header:has(.share-badge) .wordmark { flex-basis: calc(100% - 52px); }
    .panel.docked .share-badge { max-width: calc(100% - 52px); margin-inline-start: 52px; overflow-wrap: anywhere; }
  }
  .share-badge.on { background: #fff; color: var(--brand); border-color: #fff; }

  /* Website trust inside the verdict */
  .trust-site { margin-top: 12px; font-size: calc(16px * var(--scale)); word-break: break-all; }
  .meter { height: 12px; margin-top: 8px; border-radius: 999px; background: rgba(26, 26, 26, 0.12); overflow: hidden; }
  .meter-fill { height: 100%; border-radius: 999px; }
  .meter-fill.safe { background: var(--safe); }
  .meter-fill.caution { background: var(--warn-line); }
  .meter-fill.danger { background: var(--danger); }
  .meter-label { margin-top: 4px; font-size: 14px; font-weight: 700; color: var(--ink-2); }
  .trust-reasons { margin: 10px 0 0; padding-left: 22px; }
  .trust-reasons li { margin: 4px 0; }

  /* Family */
  .family .fold-body > p:first-child { margin-top: 0; }

  /* Folded sections: a big tappable title row with an arrow; the content opens below. */
  .fold { margin-top: 14px; background: var(--paper); border: 1px solid var(--line); border-radius: 12px; }
  .fold > summary {
    list-style: none; cursor: pointer; min-height: 56px; padding: 0 16px;
    display: flex; align-items: center; gap: 10px;
    font-size: calc(19px * var(--scale)); font-weight: 700;
  }
  .fold > summary::-webkit-details-marker { display: none; }
  .fold > summary::after {
    content: ""; width: 10px; height: 10px; margin-left: 6px; flex: none;
    border-right: 3px solid var(--ink); border-bottom: 3px solid var(--ink);
    transform: rotate(45deg); transition: transform 0.15s;
  }
  .fold[open] > summary::after { transform: rotate(-135deg); }
  .fold > summary:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; box-shadow: 0 0 0 6px var(--focus); }
  .fold-extra { margin-left: auto; font-size: 14px; color: var(--ink-2); }
  .fold-body { padding: 4px 16px 16px; }
  .verdict .fold { margin-top: 12px; background: rgba(255, 255, 255, 0.6); }
  .verdict .fold > summary { font-size: calc(17px * var(--scale)); min-height: 48px; }
  .body > .notice.fix, .body > .notice.done { margin-top: 18px; }
  .family .btn { margin-top: 12px; }
  .family .ask-input { width: 100%; }
  .family .btn, .family .whatsapp { display: flex; width: 100%; justify-content: center; text-decoration: none; }
  .family-qr {
    display: block; width: 220px; max-width: 100%; margin: 12px auto; padding: 8px; border-radius: 12px;
    background: #fff; border: 2px solid var(--brand);
  }
  .family-people { list-style: none; margin: 8px 0 0; padding: 0; }
  .family-person { display: flex; align-items: center; gap: 10px; min-height: 48px; border-bottom: 1px solid var(--line); }
  .family-person strong { font-size: calc(18px * var(--scale)); }
  .family-person .link-btn { margin-left: auto; }
  .family-request { padding: 12px; border-radius: 12px; background: var(--paper); border: 2px solid var(--brand); }
  .request-text { font-size: calc(22px * var(--scale)); font-weight: 700; }
  .shared-details { margin: 14px 0 4px; }
  .shared-details summary { cursor: pointer; font-weight: 700; color: var(--brand); min-height: 44px; display: flex; align-items: center; }
  .shared-details ul { margin: 6px 0; padding-left: 22px; }
  .never-shared { font-weight: 700; color: var(--safe); }

  /* Payment dialog: blocked and waiting */
  .dialog.blocked { border-top-color: var(--danger); }
  .danger-list svg { color: var(--danger); }
  .waiting { display: flex; align-items: center; gap: 14px; margin-bottom: 8px; }
  .waiting h2 { margin: 0; }

  /* First-time "read aloud?" question */
  .voice-question {
    margin-bottom: 16px; padding: 16px; border-radius: 12px;
    background: var(--brand-tint); border: 2px solid var(--brand);
  }
  .voice-question-title { display: flex; align-items: center; gap: 10px; font-size: calc(20px * var(--scale)); font-weight: 700; color: var(--brand); }
  .voice-question p { margin: 6px 0 12px; }

  /* Basic mode (helper server off) */
  .basic-banner {
    margin-bottom: 14px; padding: 12px 14px; border-radius: 10px; font-size: calc(16px * var(--scale));
    background: var(--warn-tint); border: 2px solid var(--warn-line); color: var(--ink);
  }

  /* AI features */
  .ai-note { margin: 10px 0 0; font-size: 14px; color: var(--ink-2); }
  .decided-tag {
    display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 999px; vertical-align: 1px;
    font-size: 12px; font-weight: 700; font-style: normal; background: var(--line); color: var(--ink-2);
  }
  .decided-tag.ai { background: var(--brand-tint); color: var(--brand); }
  .decided-tag.family { background: var(--warn-tint); color: var(--ink); }
  .answer-quote { margin: 6px 0 8px; padding-left: 10px; border-left: 3px solid var(--line-strong); color: var(--ink-2); font-style: italic; }
  .clarify { position: relative; padding-right: 60px; }
  .clarify .close-x { top: 0; right: 0; width: 44px; height: 44px; }
  .clarify-question { margin: 0 0 12px; font-size: calc(19px * var(--scale)); font-weight: 700; }
  .site-memory { margin-top: 14px; }
  .site-goal { margin: 0 0 8px; font-weight: 700; }
  .site-questions { margin: 4px 0 6px; padding-left: 20px; display: grid; gap: 6px; }
  .site-questions strong { display: block; }
  .ask-tip { margin: 12px 0 0; font-size: 14px; color: var(--ink-2); }

  /* "Explain this with Nudi" answer card, at the top of the panel */
  .explain-slot:empty { display: none; }
  .explain-card {
    margin-bottom: 16px; padding: 14px 16px; border-radius: 12px;
    background: var(--paper); border: 2px solid var(--brand); animation: fade-up 0.2s ease;
  }
  .explain-answer { font-size: calc(19px * var(--scale)); }

  /* What happens if you pay here (under the verdict) */
  .verdict-pay { margin: 6px 0 0; font-weight: 700; }

  /* "I think this website is fine" */
  .site-check { margin-top: 10px; }
  .site-check p { margin: 6px 0 10px; }
  .site-check .controls-row .btn { min-height: 52px; }
  .site-check-no { font-weight: 700; color: var(--danger); }
  .waiting.small { gap: 10px; font-weight: 700; }

  /* "Pay anyway": small on purpose, and a slow hold button */
  .dialog .pay-anyway { justify-self: center; margin-top: 4px; font-size: 16px; color: var(--ink-2); }
  .override-phone {
    margin: 12px 0 0; padding: 12px 14px; border-radius: 10px;
    background: var(--danger-tint); border: 2px solid var(--danger); font-weight: 700; color: var(--danger);
  }
  .hold-btn { position: relative; overflow: hidden; touch-action: none; user-select: none; }
  .hold-btn:disabled { cursor: not-allowed; border-color: var(--line-strong); color: var(--ink-2); box-shadow: none; }
  .hold-fill { position: absolute; inset: 0 auto 0 0; width: 0%; background: var(--warn-tint); transition: width 0.05s linear; }
  .hold-label { position: relative; }

  /* "What Nudi stopped" */
  .history-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
  .history-item { padding: 12px 14px; border-radius: 10px; border: 1px solid var(--line); border-left: 6px solid var(--warn-line); background: var(--paper); }
  .history-item.danger { border-left-color: var(--danger); }
  .history-item.trusted { border-left-color: var(--safe); }
  .history-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .risk-badge { padding: 2px 10px; border-radius: 999px; font-size: 13px; font-weight: 700; }
  .risk-badge.danger { background: var(--danger-tint); color: var(--danger); }
  .risk-badge.caution { background: var(--warn-tint); color: var(--warn); }
  .history-when { font-size: 14px; color: var(--ink-2); }
  .history-what { margin-top: 6px; font-weight: 700; }
  .history-site { font-size: calc(16px * var(--scale)); word-break: break-all; }
  .history-reasons { margin: 6px 0 0; padding-left: 20px; font-size: calc(16px * var(--scale)); }
  .history-fine { margin: 8px 0 0; font-weight: 700; color: var(--safe); }
  .history-heading { margin: 18px 0 8px; font-size: calc(18px * var(--scale)); }

  @keyframes fade-up { from { opacity: 0; transform: translateY(6px); } }

  @media (prefers-reduced-motion: reduce) {
    .app *, .app { animation: none !important; transition: none !important; }
  }
  @media (prefers-contrast: more) {
    .app { --line: #1a1a1a; --line-strong: #1a1a1a; --ink-2: #1a1a1a; }
  }
`;
