(function () {
  const CFG = window.AGENT_READINESS_CONFIG;
  const Scanner = window.AgentReadinessScanner;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const RADAR_COLOR = { find: 'var(--radar-find)', read: 'var(--radar-read)', act: 'var(--radar-act)', trust: 'var(--radar-trust)' };

  const ICONS = {
    pass: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8.5l3 3 7-7"/></svg>',
    warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 2l7 12H1L8 2z"/><path d="M8 6.5v3.2M8 12h.01"/></svg>',
    fail: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M8 7.3v3.4M8 5h.01"/></svg>',
  };

  function statusIconHtml(outcome) {
    const key = outcome === null || outcome === undefined ? 'info' : outcome;
    return '<span class="status-icon status-icon--' + key + '">' + (ICONS[key] || ICONS.info) + '</span>';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function statusWord(pct) {
    if (pct < 50) return 'low';
    if (pct < 80) return 'medium';
    return 'high';
  }

  function displayHost(url) {
    return url.replace(/^https?:\/\//i, '');
  }

  function statusColor(pct) {
    const word = statusWord(pct);
    return word === 'high' ? 'var(--green)' : word === 'medium' ? 'var(--amber)' : 'var(--red)';
  }

  // ── static "how we score" section, built once from config ──
  const SCORE_MODEL_ORA = [
    { label: 'Discovery', weight: 20, blurb: 'Can an agent find and trust you before it ever reads a page?' },
    { label: 'Access', weight: 30, blurb: 'Can an agent understand, integrate with, and authenticate to your systems?' },
    { label: 'Usability', weight: 40, blurb: 'Can an agent use you reliably, and act for a user once it’s in?' },
    { label: 'Commerce', weight: 10, blurb: 'Can an agent complete a transaction with you, not just browse?' },
  ];

  const FAQ_SCORE_CALC = {
    'ai-search':
      'We check four areas: Find (25 points), Read (30 points), Act (30 points), and Trust (15 points), and add up the points you earn in each. Checks that don’t apply to your site, like commerce signals on a non-commerce site, are excluded from the total rather than counted against you.',
    'ora-ai':
      'We check four layers: Discovery (20 points), Access (30 points), Usability (40 points), and Commerce (10 points), and add up the points you earn in each. Layers that don’t apply to your site, like commerce on a non-commerce site, are excluded from the total rather than counted against you.',
  };

  function renderScoreModel(style) {
    const grid = $('#score-model-grid');
    const items = style === 'ai-search' ? CFG.categories : SCORE_MODEL_ORA;
    grid.innerHTML = items
      .map((item) => '<div class="card"><p class="pts">' + item.weight + ' pts</p><h3>' + item.label + '</h3><p>' + item.blurb + '</p></div>')
      .join('');
  }

  function renderFaqScoreCalc(style) {
    const el = $('#faq-score-calc-answer');
    const key = style === 'ai-search' ? 'ai-search' : 'ora-ai';
    if (el) el.textContent = FAQ_SCORE_CALC[key];
  }

  // ── ring component (shared by overview grid + per-category deep-dive) ──
  function ringSvg(pct, color, size) {
    const strokeWidth = 10;
    const r = (size - strokeWidth) / 2;
    const c = 2 * Math.PI * r;
    return (
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true">' +
      '<circle class="ring-track" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" />' +
      '<circle class="ring-fill" data-pct="' + pct + '" data-circ="' + c + '" style="stroke:' + color + '" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" />' +
      '</svg>'
    );
  }

  function ringCardHtml({ pct, label, sublabel, color, size }) {
    const word = statusWord(pct);
    return (
      '<div class="ring-card">' +
      '<span class="status-chip status-chip--' + word + '">' + word.charAt(0).toUpperCase() + word.slice(1) + '</span>' +
      '<div class="ring-svg-wrap" style="width:' + size + 'px;height:' + size + 'px">' + ringSvg(pct, color, size) +
      '<div class="ring-center"><span class="num metric-number">' + Math.round(pct) + '%</span></div></div>' +
      '<p class="ring-caption">' + escapeHtml(label) + (sublabel ? '<small>' + escapeHtml(sublabel) + '</small>' : '') + '</p>' +
      '</div>'
    );
  }

  // ── bare score hero: no card, no grade badge, just the number colored by band ──
  function scoreRingHtml(score, size) {
    size = size || 190;
    const color = statusColor(score);
    return (
      '<div class="ring-svg-wrap" style="width:' + size + 'px;height:' + size + 'px">' + ringSvg(score, color, size) +
      '<div class="ring-center"><span class="num metric-number" style="color:' + color + '">' + Math.round(score) + '</span></div>' +
      '</div>'
    );
  }

  function scoreHeroHtml(score) {
    return (
      '<div class="score-hero-ring">' +
      scoreRingHtml(score) +
      '<p class="score-hero-label">Website Agent Readiness Score</p>' +
      '</div>'
    );
  }

  function scoreBarsHtml(categories) {
    return categories
      .map((cat) => {
        const pct = (cat.score / cat.weight) * 100;
        const color = RADAR_COLOR[cat.id];
        return (
          '<div class="score-bar-item">' +
          '<div class="score-bar-top"><span>' + escapeHtml(cat.label) + '</span><strong class="metric-number" style="color:' + color + '">' + Math.round(pct) + '%</strong></div>' +
          '<div class="score-bar-track"><div class="score-bar-fill" data-pct="' + pct + '" style="background:' + color + '"></div></div>' +
          '</div>'
        );
      })
      .join('');
  }

  function activateScoreBars(root) {
    $$('.score-bar-fill', root).forEach((bar) => {
      const pct = parseFloat(bar.getAttribute('data-pct'));
      bar.style.width = '0%';
      requestAnimationFrame(() => {
        bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
      });
    });
  }

  function activateRings(root) {
    $$('.ring-fill', root).forEach((circle) => {
      const pct = parseFloat(circle.getAttribute('data-pct'));
      const c = parseFloat(circle.getAttribute('data-circ'));
      circle.style.strokeDasharray = c.toFixed(2);
      circle.style.strokeDashoffset = c.toFixed(2);
      requestAnimationFrame(() => {
        circle.style.strokeDashoffset = (c * (1 - Math.max(0, Math.min(100, pct)) / 100)).toFixed(2);
      });
    });
  }

  // ── radar chart (inline SVG, no deps) ──
  function renderRadar(container, axes) {
    const size = 320;
    const center = size / 2;
    const maxR = 95;
    const n = axes.length;
    const pt = (i, frac) => {
      const angle = ((-90 + (i * 360) / n) * Math.PI) / 180;
      return [center + Math.cos(angle) * maxR * frac, center + Math.sin(angle) * maxR * frac];
    };
    const defs =
      '<defs>' +
      '<radialGradient id="radarBg" cx="50%" cy="50%" r="65%">' +
      '<stop offset="0%" stop-color="#f5f3ff" />' +
      '<stop offset="100%" stop-color="#ffffff" stop-opacity="0" />' +
      '</radialGradient>' +
      '<linearGradient id="radarStroke" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#6d28d9" />' +
      '<stop offset="100%" stop-color="#1d4ed8" />' +
      '</linearGradient>' +
      '<linearGradient id="radarFill" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.28" />' +
      '<stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.16" />' +
      '</linearGradient>' +
      '<filter id="radarGlow" x="-40%" y="-40%" width="180%" height="180%">' +
      '<feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#4c1d95" flood-opacity="0.22" />' +
      '</filter>' +
      '</defs>';
    const bgWash = '<circle cx="' + center + '" cy="' + center + '" r="' + maxR + '" fill="url(#radarBg)" />';
    const outerCircle = '<circle cx="' + center + '" cy="' + center + '" r="' + maxR + '" fill="none" stroke="#dcdce2" stroke-width="1.5" />';
    const gridSvg = [0.25, 0.5, 0.75]
      .map((f) => '<circle cx="' + center + '" cy="' + center + '" r="' + maxR * f + '" fill="none" stroke="#ececf0" stroke-width="1" stroke-dasharray="3,4" />')
      .join('');
    const axisLines = axes
      .map((_, i) => {
        const [x, y] = pt(i, 1);
        return '<line x1="' + center + '" y1="' + center + '" x2="' + x + '" y2="' + y + '" stroke="#ececf0" stroke-width="1" />';
      })
      .join('');
    const dataPts = axes.map((a, i) => pt(i, Math.max(0, Math.min(100, a.pct)) / 100));
    const dataPoly =
      '<polygon points="' + dataPts.map((p) => p.join(',')).join(' ') + '" fill="url(#radarFill)" stroke="url(#radarStroke)" stroke-width="2.5" stroke-linejoin="round" filter="url(#radarGlow)" />';
    const dots = dataPts
      .map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.5" fill="#fff" stroke="' + axes[i].color + '" stroke-width="2.5" />')
      .join('');
    const labels = axes
      .map((a, i) => {
        const [lx, ly] = pt(i, 1.35);
        let anchor = 'middle';
        if (lx < center - 5) anchor = 'end';
        else if (lx > center + 5) anchor = 'start';
        return (
          '<text x="' + lx + '" y="' + ly + '" text-anchor="' + anchor + '" class="radar-axis-label">' + escapeHtml(a.label) + '</text>' +
          '<text x="' + lx + '" y="' + (ly + 15) + '" text-anchor="' + anchor + '" class="radar-axis-pct metric-number" style="fill:' + a.color + '">' + Math.round(a.pct) + '%</text>'
        );
      })
      .join('');
    container.innerHTML =
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="100%" style="max-width:340px;display:block;margin:0 auto;overflow:visible">' +
      defs + bgWash + outerCircle + gridSvg + axisLines + dataPoly + dots + labels +
      '</svg>';
  }

  // ── contextual score messaging (headline + CTAs), banded by grade ──
  function scoreMessageFor(grade) {
    if (grade === 'A') {
      return {
        headline: 'Keep <em style="color:var(--green)">strong</em> readiness working for you',
        sub: 'Agents can already find, read, and act on this site with little friction. Re-check after major changes to make sure it stays that way.',
      };
    }
    if (grade === 'B') {
      return {
        headline: 'Turn <em style="color:var(--green)">good</em> readiness into great agent access',
        sub: 'This site is mostly agent-ready. Closing a handful of remaining gaps would take it the rest of the way.',
      };
    }
    if (grade === 'C') {
      return {
        headline: 'Turn <em style="color:var(--amber)">uneven</em> readiness into full agent access',
        sub: 'Agents can use parts of this site, but gaps in a few areas are still getting in their way.',
      };
    }
    return {
      headline: 'Turn <em style="color:var(--red)">low</em> readiness into a site agents can use',
      sub: 'Agents are currently struggling to find, read, or act on this site. Fixing the top issues below is the fastest way to change that.',
    };
  }

  function renderScoreMessage(result) {
    const m = scoreMessageFor(result.grade);
    $('#score-message').innerHTML =
      '<h2 class="score-message-headline">' + m.headline + '</h2>' +
      '<p class="score-message-sub">' + escapeHtml(m.sub) + '</p>' +
      '<div class="score-message-actions">' +
      '<a class="btn btn--gradient" href="https://birdeye.com/demo/" target="_blank" rel="noopener">Schedule a Demo</a>' +
      '<a class="btn btn--cta-outline" href="https://birdeye.com/ai-visibility-checker/" target="_blank" rel="noopener">Learn more</a>' +
      '</div>';
  }

  function checkRowHtml(c) {
    const naBadge = !c.applicable ? ' (not applicable)' : c.informational ? ' (informational)' : '';
    const evidence = c.applicable ? c.evidence : 'This check doesn’t apply to this type of site.';
    const fixBlock =
      c.fix && c.applicable
        ? '<pre>' + escapeHtml(c.fix) + '</pre><button type="button" class="copy-btn" data-fix="' + escapeHtml(c.fix) + '">Copy fix</button>'
        : '';
    return (
      '<details class="check-row">' +
      '<summary>' + statusIconHtml(c.applicable ? c.outcome : null) + '<span>' + escapeHtml(c.label) + naBadge + '</span><span class="chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></span></summary>' +
      '<div class="body"><p class="why">' + escapeHtml(c.why) + '</p><p>' + escapeHtml(evidence) + '</p>' + fixBlock + '</div>' +
      '</details>'
    );
  }

  function renderTopFixes(topFixes) {
    const wrap = $('#top-fixes-wrap');
    if (!topFixes.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    $('#top-fixes-list').innerHTML = topFixes
      .map(
        (f, i) =>
          '<li><span class="rank metric-number">' + (i + 1) + '</span><div><div class="label">' + escapeHtml(f.label) + ' · ' + f.categoryLabel + '</div><div class="why">' + escapeHtml(f.evidence) + '</div></div></li>'
      )
      .join('');
  }

  function renderOverview(result) {
    $('#report-title').textContent = displayHost(result.normalizedUrl);
    $('#report-meta').textContent = 'Scanned ' + new Date(result.scannedAt).toLocaleString();

    $('#score-hero').innerHTML = scoreHeroHtml(result.score);
    activateRings($('#score-hero'));

    $('#score-bars').innerHTML = scoreBarsHtml(result.categories);
    activateScoreBars($('#score-bars'));

    renderScoreMessage(result);

    renderRadar(
      $('#radar-wrap'),
      result.categories.map((cat) => ({ label: cat.label, pct: (cat.score / cat.weight) * 100, color: RADAR_COLOR[cat.id] }))
    );

    renderTopFixes(result.topFixes);
  }

  function renderCategorySections(result) {
    $('#category-sections').innerHTML = result.categories
      .map((cat) => {
        const pct = (cat.score / cat.weight) * 100;
        const ring = ringCardHtml({ pct, label: cat.label, sublabel: cat.score + '/' + cat.weight + ' pts', color: RADAR_COLOR[cat.id], size: 160 });
        return (
          '<section class="category-section" id="section-' + cat.id + '">' +
          '<div class="container">' +
          '<div class="category-section-head"><h2>' + escapeHtml(cat.label) + '</h2><p>' + escapeHtml(cat.blurb) + '</p></div>' +
          '<div class="category-card">' +
          '<div class="category-split">' +
          '<div class="category-sticky">' + ring + '</div>' +
          '<div class="category-checklist">' + cat.checks.map((c) => checkRowHtml(c)).join('') + '</div>' +
          '</div>' +
          '</div>' +
          '</div></section>'
        );
      })
      .join('');
    result.categories.forEach((cat) => activateRings($('#section-' + cat.id)));

    $$('.copy-btn', $('#category-sections')).forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-fix');
        navigator.clipboard
          .writeText(text)
          .then(() => {
            btn.setAttribute('data-copied', 'true');
            btn.textContent = 'Copied!';
            setTimeout(() => {
              btn.removeAttribute('data-copied');
              btn.textContent = 'Copy fix';
            }, 1500);
          })
          .catch(() => {});
      });
    });
  }

  // ── view switching ──
  function showLandingView() {
    $('#view-landing').hidden = false;
    $('#view-report').hidden = true;
    $('#landing-topbar').hidden = false;
    $('#report-topbar').hidden = true;
  }

  function showReportView() {
    $('#view-landing').hidden = true;
    $('#view-report').hidden = false;
    $('#landing-topbar').hidden = true;
    $('#report-topbar').hidden = false;
    window.scrollTo({ top: 0 });
  }

  const ERROR_COPY = {
    unreachable: 'The site didn’t respond. It may be down, or blocking requests from outside your network.',
    timeout: 'The scan timed out before it could finish reading the site.',
    blocked: 'The site returned a bot-wall or CAPTCHA, so we couldn’t read it as an agent would.',
  };

  function showError(message) {
    $('#error-message').textContent = ERROR_COPY[message] || message;
    $('#error-panel').hidden = false;
  }

  // ── Ora.ai style: a second mock report, structured like Ora's real public
  // agent-readiness report (layers + goal checklist + grouping), built from the
  // same scan result so both styles describe the same site consistently. ──
  const ORA_LAYERS = [
    { id: 'discovery', label: 'Discovery', weight: 20 },
    { id: 'access', label: 'Access', weight: 30 },
    { id: 'usability', label: 'Usability', weight: 40 },
    { id: 'payments', label: 'Commerce', weight: 10, commerce: true },
  ];

  const ORA_GOALS = [
    {
      id: 'discover-trust',
      layer: 'discovery',
      question: 'Can an agent discover and trust you?',
      protocols: ['ROBOTS', 'SITEMAP', 'DISCOVERY'],
      evidence: {
        high: 'robots.txt and sitemap.xml are both present and reachable, so agents can discover every page without guessing at your structure.',
        medium: 'A sitemap exists, but it isn’t referenced from robots.txt, so some agents may never find it.',
        low: 'No sitemap was found and several paths return crawl-blocking headers, so agents struggle to discover this site at all.',
      },
      fix: {
        medium: 'Add "Sitemap: https://yourdomain.com/sitemap.xml" to robots.txt.',
        low: 'Publish a sitemap.xml and remove blanket Disallow rules for known agent user-agents.',
      },
    },
    {
      id: 'welcome-agents',
      layer: 'discovery',
      question: 'Do you welcome agents?',
      protocols: ['ROBOTS', 'CRAWL', 'BOT AUTH'],
      evidence: {
        high: 'robots.txt explicitly allows major AI agent user-agents (GPTBot, ClaudeBot, PerplexityBot).',
        medium: 'robots.txt is permissive by default but doesn’t explicitly name agent user-agents, so behavior isn’t guaranteed.',
        low: 'robots.txt disallows several known AI agent user-agents outright.',
      },
      fix: {
        medium: 'Add explicit "User-agent: GPTBot / ClaudeBot / PerplexityBot" allow rules.',
        low: 'Remove the Disallow rules blocking GPTBot, ClaudeBot, and PerplexityBot.',
      },
    },
    {
      id: 'understand-you',
      layer: 'access',
      question: 'Does an agent understand who you are and what you do?',
      protocols: ['HTML', 'JSON-LD', 'LLMS.TXT', 'DOCS'],
      evidence: {
        high: 'Structured data (JSON-LD) and an llms.txt file both describe who you are in agent-readable form.',
        medium: 'Structured data is present, but there’s no llms.txt summarizing the site for agents.',
        low: 'No structured data or llms.txt was found, so agents have to infer the business from rendered text alone.',
      },
      fix: {
        medium: 'Publish an llms.txt at the root with a short, plain-language description of the business.',
        low: 'Add JSON-LD Organization markup and a root-level llms.txt file.',
      },
    },
    {
      id: 'integrate',
      layer: 'access',
      question: 'Can an agent integrate with you?',
      protocols: ['DOCS', 'API', 'MCP', 'SDK'],
      evidence: {
        high: 'A documented API and/or MCP server is published with clear, discoverable endpoints.',
        medium: 'API docs exist but aren’t linked from the homepage or discoverable via a standard path.',
        low: 'No public API, SDK, or MCP server was found.',
      },
      fix: {
        medium: 'Link the API docs from the footer and add a reference under /.well-known/.',
        low: 'Publish API documentation, or an MCP server manifest, at a predictable path.',
      },
    },
    {
      id: 'well-built',
      layer: 'access',
      question: 'Is your integration well-built?',
      protocols: ['API', 'MCP'],
      evidence: {
        high: 'The API returns consistent JSON, uses standard HTTP status codes, and errors include a machine-readable code.',
        medium: 'The API mostly works, but some endpoints return inconsistent shapes or undocumented errors.',
        low: 'The API/MCP surface returned malformed responses or undocumented error formats during the scan.',
      },
      fix: {
        medium: 'Standardize error responses to a single JSON shape with a "code" field.',
        low: 'Validate API/MCP responses against a schema before shipping.',
      },
    },
    {
      id: 'authenticate',
      layer: 'access',
      question: 'Can an agent authenticate to you?',
      protocols: ['OAUTH', 'SDK', 'AUTH.MD'],
      evidence: {
        high: 'OAuth 2.0 with a documented token flow is available for agent clients.',
        medium: 'Authentication exists, but it requires a manual, human-only sign-up step first.',
        low: 'No agent-friendly authentication flow (OAuth, API keys) was found.',
      },
      fix: {
        medium: 'Offer a self-serve API key flow alongside the manual sign-up.',
        low: 'Add an OAuth 2.0 client-credentials flow or issuable API keys.',
      },
    },
    {
      id: 'reliable-prod',
      layer: 'usability',
      question: 'Can an agent use you reliably in production?',
      protocols: ['API', 'MCP', 'OPS'],
      evidence: {
        high: 'Uptime and response times were stable across repeated checks, with no undocumented rate-limit surprises.',
        medium: 'Mostly stable, but a tight, undocumented rate limit was hit during repeated calls.',
        low: 'Repeated requests returned timeouts or 5xx errors during the scan.',
      },
      fix: {
        medium: 'Document rate limits and return a Retry-After header on 429s.',
        low: 'Investigate and fix the timeouts or 5xx errors surfaced during the scan.',
      },
    },
    {
      id: 'user-act',
      layer: 'usability',
      question: 'Can a user act through an agent?',
      protocols: ['APPS'],
      evidence: {
        high: 'Key actions (booking, purchase, support) can be completed end-to-end through the API or MCP tools.',
        medium: 'Some actions are exposed, but checkout or booking still requires a human to finish in a browser.',
        low: 'No actions are exposed beyond reading content, so a user can’t complete a task through an agent.',
      },
      fix: {
        medium: 'Expose the final checkout/booking step as a callable tool or API, not just a redirect.',
        low: 'Wrap at least one core task (booking, purchase, sign-up) in a callable tool or endpoint.',
      },
    },
    {
      id: 'operate-site',
      layer: 'usability',
      question: 'Can an agent operate your website directly?',
      protocols: ['WEBMCP', 'MARKDOWN', 'A11Y'],
      evidence: {
        high: 'A WebMCP or markdown-equivalent view of key pages lets agents operate the site without a full browser.',
        medium: 'Pages render fine but require JavaScript, so lightweight agents need a full browser to operate them.',
        low: 'Core content and controls only exist after client-side rendering, blocking non-browser agents entirely.',
      },
      fix: {
        medium: 'Offer a server-rendered or markdown alternative for key pages.',
        low: 'Server-render critical content, or publish a WebMCP manifest for key interactions.',
      },
    },
    {
      id: 'transact',
      layer: 'payments',
      question: 'Can an agent transact with you?',
      protocols: ['PRICING', 'X402', 'UCP'],
      evidence: {
        high: 'Pricing is machine-readable and a payments protocol (x402/UCP) is supported for agent-initiated transactions.',
        medium: 'Pricing is published, but no agent-payment protocol is supported yet.',
        low: 'No machine-readable pricing or agent payment support was found.',
      },
      fix: {
        medium: 'Add support for an agent payment protocol such as x402 or UCP.',
        low: 'Publish machine-readable pricing and add support for an agent payment protocol.',
      },
    },
  ];

  function oraSeeded(key) {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let a = h | 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Reserved demo domains (shared with the AI-search scanner): forces a goal's pct
  // into the matching low/medium/high band instead of the normal skewed random roll.
  const ORA_SCORE_CASE_RANGES = { high: [76, 99], medium: [42, 74], low: [4, 34] };

  function oraGoalPct(url, goalId) {
    const r = oraSeeded(url + '::ora::' + goalId);
    const forcedTier = window.AgentReadinessScanner.scoreCaseFor(url);
    if (forcedTier) {
      const [lo, hi] = ORA_SCORE_CASE_RANGES[forcedTier];
      return Math.round(lo + r * (hi - lo));
    }
    // Skewed toward the higher end (most sites do okay, some excel, a few genuinely struggle),
    // matching the overall grade spread of the AI-search scanner instead of a flat 0-100 roll.
    return Math.round(100 * Math.pow(r, 0.45));
  }

  function runOraMock(baseResult) {
    const url = baseResult.normalizedUrl;
    const act = baseResult.categories.find((c) => c.id === 'act');
    const commerceCheck = act && act.checks.find((c) => c.id === 'commerce_signals');
    const commerceApplicable = commerceCheck ? commerceCheck.applicable : true;

    const goals = ORA_GOALS.map((g) => {
      const pct = oraGoalPct(url, g.id);
      return Object.assign({}, g, { pct });
    });

    const layers = ORA_LAYERS.map((l) => {
      const applicable = l.commerce ? commerceApplicable : true;
      const layerGoals = goals.filter((g) => g.layer === l.id);
      const evenWeight = l.weight / layerGoals.length;
      const earned = applicable ? layerGoals.reduce((sum, g) => sum + (g.pct / 100) * evenWeight, 0) : 0;
      return Object.assign({}, l, { applicable, earned, goals: layerGoals });
    });

    const applicableLayers = layers.filter((l) => l.applicable);
    const totalWeight = applicableLayers.reduce((s, l) => s + l.weight, 0);
    const totalEarned = applicableLayers.reduce((s, l) => s + l.earned, 0);
    const overall = totalWeight > 0 ? Math.round((totalEarned / totalWeight) * 100) : 0;

    return { url, overall, layers, goals };
  }

  function oraScoreBlockHtml(ora, style) {
    const applicable = ora.layers.filter((l) => l.applicable);
    const ranked = applicable.slice().sort((a, b) => b.earned / b.weight - a.earned / a.weight);
    const strongest = ranked[0];
    const weakest = ranked[ranked.length - 1];
    const summary =
      strongest && weakest && strongest.id !== weakest.id
        ? "This site's " + strongest.label + ' layer is strongly built, and improving ' + weakest.label.toLowerCase() + ' would close its most impactful gap.'
        : 'This site has a single consistent readiness profile across its applicable layers.';
    const layersHtml = style === 'ora-2' ? oraLayersRingsHtml(ora) : '<div class="score-bars">' + oraLayersHtml(ora) + '</div>';
    return (
      '<div class="ora-score-card">' +
      '<div class="score-hero-row ora-score-hero-row">' +
      '<div class="ora-score-ring-col">' +
      '<h2 class="ora-score-heading">Website agent readiness score</h2>' +
      '<div class="score-hero-ring">' + scoreRingHtml(ora.overall) + '</div>' +
      '</div>' +
      '<div class="ora-score-bars-col">' +
      '<h3 class="ora-bars-heading">Readiness by layer</h3>' +
      layersHtml +
      '<p class="ora-score-summary">' + escapeHtml(summary) + '</p>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function oraLayersHtml(ora) {
    return ora.layers
      .map((l) => {
        const pct = l.applicable ? (l.earned / l.weight) * 100 : 0;
        const scoreText = l.applicable ? Math.round(l.earned) + '/' + l.weight : 'N/A';
        const color = l.applicable ? statusColor(pct) : 'var(--muted)';
        return (
          '<div class="score-bar-item" id="ora-layer-' + l.id + '">' +
          '<div class="score-bar-top"><span>' + escapeHtml(l.label) + '</span><strong class="metric-number" style="color:' + color + '">' + scoreText + '</strong></div>' +
          '<div class="score-bar-track"><div class="score-bar-fill" data-pct="' + pct + '" style="background:' + color + '"></div></div>' +
          '</div>'
        );
      })
      .join('');
  }

  function oraLayersRingsHtml(ora) {
    const size = 110;
    return (
      '<div class="ora-layer-rings">' +
      ora.layers
        .map((l) => {
          const pct = l.applicable ? (l.earned / l.weight) * 100 : 0;
          const color = l.applicable ? statusColor(pct) : 'var(--muted)';
          return (
            '<div class="ora-layer-ring-item" id="ora-layer-' + l.id + '">' +
            '<div class="ring-svg-wrap" style="width:' + size + 'px;height:' + size + 'px">' + ringSvg(pct, color, size) +
            '<div class="ring-center"><span class="num metric-number ora-layer-ring-pct" style="color:' + color + '">' + Math.round(pct) + '</span></div>' +
            '</div>' +
            '<p class="ora-layer-ring-label">' + escapeHtml(l.label) + '</p>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function oraGoalRowHtml(g) {
    const word = statusWord(g.pct);
    const evidence = g.evidence[word];
    const fix = word !== 'high' ? g.fix[word] : null;
    return (
      '<details class="ora-goal-row">' +
      '<summary>' +
      '<span class="chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></span>' +
      '<div class="ora-goal-body"><p class="ora-goal-question">' + escapeHtml(g.question) + '</p>' +
      '<div class="ora-goal-tags">' + g.protocols.map((p) => '<span class="ora-tag">' + escapeHtml(p) + '</span>').join('') + '</div></div>' +
      '<span class="status-chip status-chip--' + word + '">' + word.charAt(0).toUpperCase() + word.slice(1) + '</span>' +
      '</summary>' +
      '<div class="body"><p>' + escapeHtml(evidence) + '</p>' +
      (fix ? '<button type="button" class="ora-fix-btn" data-goal-id="' + g.id + '">How to fix</button>' : '') +
      '</div>' +
      '</details>'
    );
  }

  function oraGroupHtml(title, goals) {
    if (!goals.length) return '';
    return '<div class="ora-group"><h3 class="ora-group-title">' + escapeHtml(title) + '</h3>' + goals.map(oraGoalRowHtml).join('') + '</div>';
  }

  function renderOraGoalList(mode, ora) {
    const wrap = $('#ora-goal-list');
    if (!wrap) return;
    if (mode === 'protocols') {
      const byTag = {};
      ora.goals.forEach((g) => g.protocols.forEach((p) => (byTag[p] = byTag[p] || []).push(g)));
      wrap.innerHTML = Object.keys(byTag)
        .sort()
        .map((tag) => oraGroupHtml(tag, byTag[tag]))
        .join('');
    } else {
      wrap.innerHTML = ORA_LAYERS.map((l) => oraGroupHtml(l.label, ora.goals.filter((g) => g.layer === l.id))).join('');
    }
  }

  function oraResearchHtml() {
    const hub = 'https://research.birdeye.com/';
    const featured = {
      tag: 'AI Search',
      title: 'Birdeye’s State of AI Search 2026',
      blurb: 'AI is fundamentally changing how customers discover and evaluate your business.',
      img: 'assets/research/ai-search-2026.jpg',
      url: 'https://research.birdeye.com/research/state-of-ai-search-2026/',
    };
    const picks = [
      { tag: 'AI Search', title: 'Birdeye’s State of AI Search in Healthcare 2026', img: 'assets/research/ai-search-healthcare-2026.jpg' },
      { tag: 'AI Search', title: 'State of AI Search in Real Estate 2026', img: 'assets/research/ai-search-real-estate-2026.jpg' },
      { tag: 'Online Reviews', title: 'State of Online Reviews 2026', img: 'assets/research/online-reviews-2026.jpg' },
      { tag: 'Social Media', title: 'Birdeye’s State of Social 2026', img: 'assets/research/social-2026.jpg' },
    ];
    return (
      '<h3>Birdeye Research</h3>' +
      '<div class="ora-research-layout">' +
      '<a class="ora-research-featured" href="' + featured.url + '" target="_blank" rel="noopener">' +
      '<img src="' + featured.img + '" alt="" />' +
      '<span class="ora-research-tag">' + escapeHtml(featured.tag) + '</span>' +
      '<h4>' + escapeHtml(featured.title) + '</h4>' +
      '<p>' + escapeHtml(featured.blurb) + '</p>' +
      '<span class="ora-research-cta">Read paper →</span>' +
      '</a>' +
      '<div class="ora-research-picks">' +
      '<span class="ora-research-picks-label">Popular picks</span>' +
      '<ul>' +
      picks
        .map(
          (p) =>
            '<li><a href="' + hub + '" target="_blank" rel="noopener"><img src="' + p.img + '" alt="" /><span><span class="ora-research-tag">' +
            escapeHtml(p.tag) +
            '</span><strong>' +
            escapeHtml(p.title) +
            '</strong></span></a></li>'
        )
        .join('') +
      '</ul>' +
      '<a class="ora-research-more" href="' + hub + '" target="_blank" rel="noopener">View all research →</a>' +
      '</div>' +
      '</div>'
    );
  }

  function setupOraGroupBy() {
    const group = $('#ora-groupby');
    if (!group) return;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.segmented-opt');
      if (!btn || !oraLastResult) return;
      $$('.segmented-opt', group).forEach((b) => b.classList.toggle('is-active', b === btn));
      renderOraGoalList(btn.getAttribute('data-group'), oraLastResult);
    });
  }

  function setupOraFixModal() {
    const modal = $('#ora-fix-modal');
    if (!modal) return;
    const closeBtn = $('#ora-fix-modal-close');
    const copyBtn = $('#ora-fix-copy-btn');
    const copyLabel = copyBtn.querySelector('span');

    function closeModal() {
      modal.hidden = true;
    }

    function openModalFor(goalId) {
      if (!oraLastResult) return;
      const g = oraLastResult.goals.find((og) => og.id === goalId);
      if (!g) return;
      const word = statusWord(g.pct);
      const prompt = g.fix[word] || g.fix.low;
      if (!prompt) return;
      $('#ora-fix-modal-eyebrow').textContent = g.question;
      $('#ora-fix-prompt-text').textContent = prompt;
      modal.hidden = false;
    }

    document.addEventListener('click', (e) => {
      const fixBtn = e.target.closest('.ora-fix-btn');
      if (fixBtn) {
        openModalFor(fixBtn.getAttribute('data-goal-id'));
        return;
      }
      if (e.target === modal) closeModal();
    });
    closeBtn.addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });
    copyBtn.addEventListener('click', () => {
      const text = $('#ora-fix-prompt-text').textContent;
      navigator.clipboard
        .writeText(text)
        .then(() => {
          copyLabel.textContent = 'Copied!';
          setTimeout(() => {
            copyLabel.textContent = 'Copy prompt';
          }, 1500);
        })
        .catch(() => {});
    });
  }

  let oraLastResult = null;
  let currentStyle = 'ora-ai';

  function renderOraReport(result) {
    const host = displayHost(result.normalizedUrl);
    const ora = runOraMock(result);
    oraLastResult = ora;

    $('#ora-report-title').textContent = host;
    $('#ora-report-meta').textContent = 'Scanned ' + new Date(result.scannedAt).toLocaleString();

    $('#ora-score-block').innerHTML = oraScoreBlockHtml(ora, currentStyle);
    activateRings($('#ora-score-block'));
    activateScoreBars($('#ora-score-block'));
    renderOraGoalList('layers', ora);
    $('#ora-research-card').innerHTML = oraResearchHtml();
  }

  function renderReport(result) {
    renderOverview(result);
    renderCategorySections(result);
    renderOraReport(result);
    showReportView();
  }

  function goToReport(rawUrl, pushHistory) {
    const result = Scanner.runScan(rawUrl);
    if (!result.ok) {
      showError(result.error);
      return;
    }
    if (pushHistory) {
      history.pushState(null, '', '#/report?url=' + encodeURIComponent(result.normalizedUrl));
    }
    renderReport(result);
  }

  function goToLanding(pushHistory) {
    if (pushHistory) history.pushState(null, '', '#/');
    showLandingView();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const input = $('#url-input');
    const fieldError = $('#field-error');
    const submitBtn = $('#scan-submit');
    const submitLabel = $('#scan-submit-label');

    const check = Scanner.normalizeUrl(input.value);
    if (!check.ok) {
      fieldError.textContent = check.error;
      fieldError.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    fieldError.hidden = true;
    input.removeAttribute('aria-invalid');

    $('#error-panel').hidden = true;
    submitBtn.disabled = true;
    submitBtn.classList.add('is-loading');
    submitLabel.textContent = 'Checking...';

    await new Promise((resolve) => setTimeout(resolve, 900));

    submitBtn.disabled = false;
    submitBtn.classList.remove('is-loading');
    submitLabel.textContent = 'Check readiness';
    goToReport(input.value, true);
  }

  function setupScrollSpy(navId, sectionIds) {
    const tabs = $$('#' + navId + ' a');
    tabs.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        const id = tab.getAttribute('href').slice(1);
        const target = document.getElementById(id);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ block: 'start' });
      });
    });
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
    if (!('IntersectionObserver' in window) || !sections.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          tabs.forEach((t) => t.classList.toggle('is-active', t.getAttribute('href') === '#' + entry.target.id));
        });
      },
      { rootMargin: '-40% 0px -50% 0px' }
    );
    sections.forEach((s) => observer.observe(s));
  }

  function syncFromHash() {
    const hash = window.location.hash;
    const match = hash.match(/^#\/report\?url=([^&]*)/);
    if (match) {
      goToReport(decodeURIComponent(match[1]), false);
    } else {
      showLandingView();
    }
  }

  const SUGGESTION_DOMAINS = [
    'birdeye.com',
    'birdwatch.app',
    'birdcall.io',
    'birdee.com',
    'lowscore.com',
    'mediumscore.com',
    'highscore.com',
    'stripe.com',
    'shopify.com',
    'salesforce.com',
    'hubspot.com',
    'notion.so',
    'airbnb.com',
    'github.com',
    'wikipedia.org',
  ];

  function setupUrlSuggestions() {
    const input = $('#url-input');
    const list = $('#url-suggestions');
    if (!input || !list) return;

    function renderSuggestions(typed) {
      const matches = SUGGESTION_DOMAINS.filter((d) => d.startsWith(typed)).slice(0, 5);
      if (!matches.length) {
        list.hidden = true;
        list.innerHTML = '';
        return;
      }
      list.innerHTML = matches
        .map(
          (d) =>
            '<li><button type="button" class="url-suggestion-item" data-url="' +
            escapeHtml(d) +
            '"><img src="assets/birdeye-logo.svg" alt="" aria-hidden="true" class="url-suggestion-logo" /><span><strong>' +
            escapeHtml(d.slice(0, typed.length)) +
            '</strong>' +
            escapeHtml(d.slice(typed.length)) +
            '</span></button></li>'
        )
        .join('');
      list.hidden = false;
    }

    input.addEventListener('input', () => {
      const typed = input.value.trim().toLowerCase();
      if (!typed) {
        list.hidden = true;
        list.innerHTML = '';
        return;
      }
      renderSuggestions(typed);
    });
    input.addEventListener('focus', () => {
      const typed = input.value.trim().toLowerCase();
      if (typed) renderSuggestions(typed);
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        list.hidden = true;
      }, 120);
    });
    list.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('.url-suggestion-item');
      if (!btn) return;
      e.preventDefault();
      input.value = btn.getAttribute('data-url');
      list.hidden = true;
      list.innerHTML = '';
      input.focus();
    });
  }

  function applyStyle(style) {
    currentStyle = style;
    $$('.segmented-opt[data-style]').forEach((b) => {
      const active = b.getAttribute('data-style') === style;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    $('#style-ai-search-report').hidden = style !== 'ai-search';
    $('#style-ora-ai-report').hidden = style === 'ai-search';
    $('#report-nav-tabs-ai-search').hidden = style !== 'ai-search';
    renderScoreModel(style);
    renderFaqScoreCalc(style);
    if (oraLastResult) {
      $('#ora-score-block').innerHTML = oraScoreBlockHtml(oraLastResult, style);
      activateRings($('#ora-score-block'));
      activateScoreBars($('#ora-score-block'));
    }
  }

  function setupStyleSwitch() {
    $$('.segmented-opt[data-style]').forEach((btn) => {
      btn.addEventListener('click', () => applyStyle(btn.getAttribute('data-style')));
    });
  }

  function init() {
    applyStyle('ora-ai');
    setupStyleSwitch();
    setupUrlSuggestions();
    $('#scan-form').addEventListener('submit', handleSubmit);
    $('#back-to-landing').addEventListener('click', (e) => {
      e.preventDefault();
      history.back();
    });
    $('#footer-check-another').addEventListener('click', (e) => {
      e.preventDefault();
      goToLanding(true);
      $('#url-input').focus();
    });
    $('#download-report-btn').addEventListener('click', () => window.print());
    setupScrollSpy('report-nav-tabs-ai-search', ['section-overview', 'section-find', 'section-read', 'section-act', 'section-trust']);
    setupOraGroupBy();
    setupOraFixModal();
    window.addEventListener('popstate', syncFromHash);
    syncFromHash();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
