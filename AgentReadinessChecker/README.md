# AI Agent Readiness Checker (prototype)

A free-tool page, sibling to [birdeye.com/ai-visibility-checker](https://birdeye.com/ai-visibility-checker/),
that scores whether AI agents can find, read, and act on a site. **This is a frontend-only prototype.**
There is no backend, no real network scanning, and no SSRF surface, per the scope agreed for this build.
`scanner.js` simulates a scan entirely in the browser, deterministically, from the URL text.

## Files

- `index.html` : two views in one document: `#view-landing` (hero, loading state, explainer, FAQ +
  FAQPage JSON-LD, footer CTA) and `#view-report` (its own topbar with scroll-spy nav tabs, a score
  hero, contextual messaging, a combined radar chart / top-fixes card, and per-category deep-dive
  sections). Only one view is ever visible; only one `<h1>` exists in the DOM regardless of view state
  (the report title is an `<h2>`).
- `style.css` : white-card, status-driven palette (red/amber/green) matched to the real product report
  UI, with a dedicated radar-chart color set. Every numeric display (`.metric-number`) is forced to
  Poppins regular (400) per the brief. Shared `--radius-*` tokens keep the "Check Readiness" button and
  the pill it sits in at the same corner radius. Includes a `@media print` block for the report view.
  Mobile-first, `prefers-reduced-motion` guards throughout.
- `config.js` : the one place that defines every check, its category, point weight, "why it matters"
  copy, and evidence/fix text per outcome. Change scoring or copy here without touching any other file.
- `scanner.js` : `runScan(url)` normalizes the URL, evaluates every applicable check, computes
  category and overall scores, and picks the top 3 fixes by impact. Pure function, no I/O.
- `app.js` : wires the form, staged loading animation, hash-based routing (`#/` and
  `#/report?url=...`) that navigates the user into a real second view rather than revealing content
  inline, hand-rolled inline-SVG ring gauges and an N-axis radar chart (no charting library), results
  rendering, checklist, copy-to-clipboard, scroll-spy nav highlighting, print-to-PDF via
  `window.print()`, and FAQ/how-we-score sections (the latter two render from `config.js`, so they
  can't drift from it).

## Navigating to the report

Clicking "Check Readiness" doesn't just reveal results below the fold. It pushes a real route
(`location.hash = '#/report?url=...'` via `history.pushState`) and swaps in `#view-report`, with its
own topbar (logo, back link, section nav tabs, Download Report, Schedule Demo). Back/forward browser
navigation and reload both work, handled by a `popstate` listener (`syncFromHash`) that re-parses the
hash and re-renders the matching view, including re-running the scan for a direct link into a report.

## Radar chart

The overview card includes a radar/spider chart plotting the tool's own four category scores, Find,
Read, Act, and Trust, as a single gold polygon over a faint circular grid, with each axis colored to
match its category. It's hand-rolled inline SVG (`renderRadar` in `app.js`), using polar-to-Cartesian
point math, with no charting library.

## Scoring model

Four categories, weighted by how much they actually affect an agent's ability to use a site:

| Category | Points | Covers |
|---|---|---|
| Find | 25 | robots.txt, sitemap, llms.txt, canonicals/redirects, blocking meta tags, bot-walls |
| Read | 30 | SSR content, structured data, semantic HTML, metadata, Markdown alternates, a11y basics, page weight |
| Act | 30 | WebMCP, MCP/OpenAPI/API-catalog discovery, auth discovery, machine-operable forms, commerce signals |
| Trust | 15 | HTTPS/HSTS, security headers (plus 2 informational-only checks that don't affect the score yet) |

Each check resolves to `pass` (full weight), `warn` (half weight), or `fail` (zero). A category's score
is `earned / applicableMax * categoryWeight`, where `applicableMax` excludes any check marked **not
applicable** (currently just commerce/booking signals on non-commerce sites), so an n/a check never
drags the score down. The overall score is the sum of the four category scores, mapped to a grade:
A 90 to 100, B 80 to 89, C 65 to 79, D 50 to 64, F under 50.

## Adding a new check

1. Open `config.js`, find the right category in `categories[]`.
2. Add an entry to its `checks[]` array: `id`, `label`, `weight`, `why` (one sentence on why it matters
   to agents), and `evidence`/`fix` text for each outcome (`pass`/`warn`/`fail`).
3. If the check only applies to some sites (like `commerce_signals`), set `applicable: 'commerce'` and
   extend `isApplicable()` in `scanner.js` with the new case.
4. If it's informational-only (not yet scored), set `weight: 0, informational: true`.
5. Nothing else needs to change. `scanner.js` and `app.js` both read the config, and the category's
   point weight in the table above should still sum to its checks' weights.

## Mock-scan demo hooks

Since there's no real network layer, the error states are reachable with magic substrings in the URL
(not shown in the UI, for demoing and testing only): a URL containing `unreachable`, `timeout`, or
`blocked` triggers that error panel instead of a scan. Any other URL always scores the same way on
repeat checks (the outcome is a seeded hash of the URL plus the check id, not `Math.random()`).

## Known gaps vs. the original brief

- **No backend / SSRF safeguards.** Out of scope per the agreed prototype scope. If this becomes a
  real feature, Step 3 of the original brief (SSRF allowlist, redirect/size/time caps, rate limiting,
  10-minute cache) still applies in full and none of it is implemented here.
- **No Figma mockup existed** for the score/checklist screens. The Figma link in the brief pointed to
  the *existing* AI Visibility Checker file, not a new design. Layout and copy here were written from
  the Step 2 to 4 spec, matched to the Visibility Checker's real visual system (confirmed via Figma)
  rather than traced from a mockup, then iterated against screenshots the user provided directly. See
  the chat history for the confirmed design-direction decisions.
- **No PDF download / email gate.** The brief made both conditional on the Figma showing them; it
  doesn't, so neither is built.
- **No automated screenshots.** This environment has no Playwright/Chromium available. The page was
  verified structurally (HTML/JSON-LD validity, one `<h1>`, asset 200s, scan-logic determinism and
  score-math tests) and opened in a real browser for visual review each round.
