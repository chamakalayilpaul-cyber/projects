(function () {
  const CFG = window.AGENT_READINESS_CONFIG;
  const Scanner = window.AgentReadinessScanner;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const RADAR_COLOR = { find: 'var(--radar-find)', read: 'var(--radar-read)', act: 'var(--radar-act)', trust: 'var(--radar-trust)' };

  const ICONS = {
    pass: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8.5l3 3 7-7"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" /></svg>',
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

  const FAVICON_TIER_COLOR = { low: '#e0383e', medium: '#e79a1a', high: '#1a9e5c' };

  function faviconDataUri(letter, color) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
      '<rect width="24" height="24" rx="6" fill="' + color + '"/>' +
      '<text x="12" y="17" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">' + letter + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function faviconSrcFor(url, host) {
    if (/birdeye\.com/i.test(url)) return 'assets/birdeye-logo.svg';
    const tier = window.AgentReadinessScanner.scoreCaseFor(url);
    const color = FAVICON_TIER_COLOR[tier] || '#8b5cf6';
    const letter = (host || '?').replace(/^www\./i, '').charAt(0).toUpperCase();
    return faviconDataUri(letter, color);
  }

  function statusColor(pct) {
    const word = statusWord(pct);
    return word === 'high' ? 'var(--green)' : word === 'medium' ? 'var(--amber)' : 'var(--red)';
  }

  // ── static "how we score" section, built once from config ──
  const SCORE_MODEL_ORA = [
    { label: 'Discoverability', weight: 20, blurb: 'Can AI agents find your business and its locations?' },
    { label: 'Understanding', weight: 30, blurb: 'Can agents accurately understand your business, services, and information?' },
    { label: 'Accessibility & Trust', weight: 40, blurb: 'Can agents access reliable, consistent information without barriers?' },
    { label: 'Actionability', weight: 10, blurb: 'Can agents help customers complete meaningful tasks?' },
  ];

  const FAQ_SCORE_CALC = {
    'ai-search':
      'We check four areas: Find (25 points), Read (30 points), Act (30 points), and Trust (15 points), and add up the points you earn in each. Checks that don’t apply to your site, like commerce signals on a non-commerce site, are excluded from the total rather than counted against you.',
    'ora-ai':
      'We check four layers: Discoverability (20 points), Understanding (30 points), Accessibility & Trust (40 points), and Actionability (10 points), and add up the points you earn in each. Layers that don’t apply to your site, like commerce on a non-commerce site, are excluded from the total rather than counted against you.',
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

  const WEIGHT_BAR_COLORS = ['var(--radar-find)', 'var(--radar-read)', 'var(--radar-act)', 'var(--radar-trust)'];

  function renderWeightBar(style) {
    const bar = $('#weight-bar');
    const legend = $('#weight-legend');
    if (!bar || !legend) return;
    const items = style === 'ai-search' ? CFG.categories : SCORE_MODEL_ORA;
    bar.setAttribute('aria-label', items.map((item) => item.label + ' ' + item.weight + ' points').join(', '));
    bar.innerHTML = items
      .map((item, i) => '<span class="weight-seg" style="width:' + item.weight + '%;background:' + WEIGHT_BAR_COLORS[i] + '"></span>')
      .join('');
    legend.innerHTML = items
      .map((item, i) => '<span><i style="background:' + WEIGHT_BAR_COLORS[i] + '"></i>' + escapeHtml(item.label) + ' · ' + item.weight + '</span>')
      .join('');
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
    const host = displayHost(result.normalizedUrl);
    $('#report-favicon').src = faviconSrcFor(result.normalizedUrl, host);
    $('#report-title').textContent = host;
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
    { id: 'discovery', label: 'Discoverability', weight: 20 },
    { id: 'access', label: 'Understanding', weight: 30 },
    { id: 'usability', label: 'Accessibility & Trust', weight: 40 },
    { id: 'payments', label: 'Actionability', weight: 10, commerce: true },
  ];
  const ORA_LAYER_COLOR = { discovery: 'var(--radar-find)', access: 'var(--radar-read)', usability: 'var(--radar-act)', payments: 'var(--radar-trust)' };
  const ORA_LAYER_COLOR_BG = { discovery: 'var(--radar-find-bg)', access: 'var(--radar-read-bg)', usability: 'var(--radar-act-bg)', payments: 'var(--radar-trust-bg)' };
  const ORA_LAYER_DESC = {
    discovery: 'Whether AI agents and search surfaces can find you — brand presence, developer-resource discoverability, crawl policy, and listings in agent-facing registries.',
    access: 'Whether an agent can understand who you are and what you offer, and can integrate and authenticate with you.',
    usability: 'Whether agents can reliably use your site and services in production, with real user-facing actions and accessible, well-built interfaces.',
    payments: 'Whether an agent can complete a real transaction on your behalf — machine-readable pricing and support for an agent payment protocol.',
  };

  function infoTipHtml(text, eyebrow) {
    return (
      '<span class="info-tip">' +
      '<button type="button" class="info-tip-trigger" aria-label="What does this measure?">?</button>' +
      '<span class="info-tip-bubble" role="tooltip">' +
      (eyebrow ? '<span class="info-tip-eyebrow">' + escapeHtml(eyebrow) + '</span>' : '') +
      escapeHtml(text) +
      '</span>' +
      '</span>'
    );
  }

  function setupInfoTips() {
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.info-tip-trigger');
      if (trigger) {
        e.preventDefault();
        e.stopPropagation();
      }
      $$('.info-tip.is-open').forEach((tip) => {
        if (!trigger || tip !== trigger.closest('.info-tip')) tip.classList.remove('is-open');
      });
      if (trigger) trigger.closest('.info-tip').classList.toggle('is-open');
    });
  }

  const ORA_GOALS = [
    {
      id: 'discover-trust',
      layer: 'discovery',
      question: 'Can an agent discover and trust you?',
      what: 'Checks whether a sitemap and robots.txt are published and linked together, so agents can discover every page on your site without guessing at its structure.',
      protocols: ['ROBOTS', 'SITEMAP', 'DISCOVERY'],
      subChecks: [
        {
          label: 'Sitemap exists',
          tag: 'Required',
          weight: 1,
          finding: { high: 'Valid sitemap.xml found and reachable.', medium: 'Sitemap found, but missing some pages.', low: 'No sitemap.xml found at any common path.' },
        },
        {
          label: 'Linked from robots.txt',
          tag: 'Required',
          weight: 1,
          finding: { high: 'robots.txt references the sitemap directly.', medium: 'Sitemap found, but not linked from robots.txt.', low: 'robots.txt doesn’t reference a sitemap.' },
        },
        {
          label: 'Crawl access open',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Key pages are open to crawling with no blocking rules.', medium: 'Most pages are crawlable, with a few blocked paths.', low: 'robots.txt blocks crawling of key sections.' },
        },
      ],
      evidence: {
        high: 'robots.txt and sitemap.xml are both present and reachable, so agents can discover every page without guessing at your structure. This gives crawling and research agents a complete, reliable map of your site from the first visit.',
        medium: 'A sitemap exists, but it isn’t referenced from robots.txt, so some agents may never find it. Agents that check robots.txt first for a sitemap link fall back to blind crawling, missing pages the sitemap would have surfaced immediately.',
        low: 'No sitemap was found and several paths return crawl-blocking headers, so agents struggle to discover this site at all. Without a map or open access, most of your content is effectively invisible to agents browsing or researching on a customer’s behalf.',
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
      what: 'Checks robots.txt for explicit rules naming major AI agent user-agents, so crawler access isn’t left to silent default behavior.',
      protocols: ['ROBOTS', 'CRAWL', 'BOT AUTH'],
      subChecks: [
        {
          label: 'GPTBot allowed',
          tag: 'Required',
          weight: 1,
          finding: { high: 'robots.txt explicitly allows GPTBot.', medium: 'GPTBot isn’t named, but isn’t blocked either.', low: 'robots.txt explicitly disallows GPTBot.' },
        },
        {
          label: 'ClaudeBot allowed',
          tag: 'Required',
          weight: 1,
          finding: { high: 'robots.txt explicitly allows ClaudeBot.', medium: 'ClaudeBot isn’t named, but isn’t blocked either.', low: 'robots.txt explicitly disallows ClaudeBot.' },
        },
        {
          label: 'PerplexityBot allowed',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'robots.txt explicitly allows PerplexityBot.', medium: 'PerplexityBot isn’t named, but isn’t blocked either.', low: 'robots.txt explicitly disallows PerplexityBot.' },
        },
      ],
      evidence: {
        high: 'robots.txt explicitly allows major AI agent user-agents (GPTBot, ClaudeBot, PerplexityBot). Naming them directly removes any ambiguity, so agent crawlers don’t have to guess whether they’re welcome before indexing your content.',
        medium: 'robots.txt is permissive by default but doesn’t explicitly name agent user-agents, so behavior isn’t guaranteed. Some agent crawlers treat an unnamed user-agent conservatively and skip the site rather than risk crawling somewhere they weren’t invited.',
        low: 'robots.txt disallows several known AI agent user-agents outright. Those agents respect the block and skip the site entirely, which also keeps it out of any AI answer that cites crawled sources.',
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
      what: 'Checks whether structured data (JSON-LD) and an llms.txt file describe the business in a form agents can parse directly, instead of only being able to infer it from rendered text.',
      protocols: ['HTML', 'JSON-LD', 'LLMS.TXT', 'DOCS'],
      subChecks: [
        {
          label: 'Organization JSON-LD',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Valid Organization JSON-LD found in the page head.', medium: 'JSON-LD present, but missing key fields.', low: 'No JSON-LD structured data was found.' },
        },
        {
          label: 'llms.txt published',
          tag: 'Recommended',
          weight: 2,
          finding: { high: 'A current llms.txt summarizes the site for agents.', medium: 'An llms.txt exists but looks outdated.', low: 'No llms.txt was found at the root.' },
        },
        {
          label: 'Business details current',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Listed hours, services, and contact details match the live site.', medium: 'Some listed details are slightly out of date.', low: 'Listed details don’t match what’s on the live site.' },
        },
      ],
      evidence: {
        high: 'Structured data (JSON-LD) and an llms.txt file both describe who you are in agent-readable form. Agents can pull your business details directly from markup instead of parsing visual layout, so the summary they give a user stays accurate and current.',
        medium: 'Structured data is present, but there’s no llms.txt summarizing the site for agents. Agents can still extract basic facts from JSON-LD, but without a plain-language summary they may miss context that only lives in rendered copy.',
        low: 'No structured data or llms.txt was found, so agents have to infer the business from rendered text alone. That inference is unreliable and raises the odds an agent misrepresents or skips your business when summarizing options for a user.',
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
      what: 'Checks whether a documented API, SDK, or MCP server exists at a discoverable, linked path, so an agent — or its developer — can start integrating without reverse-engineering the site.',
      protocols: ['DOCS', 'API', 'MCP', 'SDK'],
      subChecks: [
        {
          label: 'API documentation published',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Public API docs are published and reachable.', medium: 'API docs exist but are incomplete.', low: 'No public API documentation was found.' },
        },
        {
          label: 'MCP server discoverable',
          tag: 'Recommended',
          weight: 2,
          finding: { high: 'An MCP server manifest is published at a standard path.', medium: 'An MCP server exists but isn’t at a standard path.', low: 'No MCP server manifest was found.' },
        },
        {
          label: 'Linked from homepage/footer',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Developer docs are linked from the homepage or footer.', medium: 'Docs exist, but are only reachable by direct link.', low: 'Docs aren’t linked from anywhere agents would look.' },
        },
      ],
      evidence: {
        high: 'A documented API and/or MCP server is published with clear, discoverable endpoints. A developer, or an agent acting on one’s behalf, can start building against your service without reverse-engineering requests from the website.',
        medium: 'API docs exist but aren’t linked from the homepage or discoverable via a standard path. Anyone who already has the link can use them, but agents exploring your site cold have no path to find them.',
        low: 'No public API, SDK, or MCP server was found. Without a documented integration surface, agents have no way to act on your behalf beyond reading your public pages.',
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
      what: 'Checks whether the API/MCP surface returns consistent, well-formed responses with standard status codes and machine-readable error codes, since a brittle integration breaks agent workflows silently.',
      protocols: ['API', 'MCP'],
      subChecks: [
        {
          label: 'Consistent response shape',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Every endpoint checked returned a consistent JSON shape.', medium: 'Most endpoints are consistent; a few deviate.', low: 'Endpoints returned inconsistent or malformed shapes.' },
        },
        {
          label: 'Standard status codes',
          tag: 'Required',
          weight: 1,
          finding: { high: 'Standard HTTP status codes are used throughout.', medium: 'Status codes are mostly standard, with some exceptions.', low: 'Non-standard or misleading status codes were returned.' },
        },
        {
          label: 'Machine-readable errors',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Errors include a stable, machine-readable code.', medium: 'Some errors include a code; others don’t.', low: 'Errors returned no machine-readable code.' },
        },
      ],
      evidence: {
        high: 'The API returns consistent JSON, uses standard HTTP status codes, and errors include a machine-readable code. Agent workflows built against this endpoint can handle failures predictably instead of guessing at what went wrong.',
        medium: 'The API mostly works, but some endpoints return inconsistent shapes or undocumented errors. Agent integrations built against the documented behavior occasionally break on the endpoints that deviate from it.',
        low: 'The API/MCP surface returned malformed responses or undocumented error formats during the scan. An agent calling this endpoint has no reliable way to tell a real failure from a formatting quirk, so it’s likely to fail the task silently.',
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
      what: 'Checks whether agents have a self-serve way to authenticate — OAuth or issuable API keys — rather than requiring a manual, human-only sign-up step first.',
      protocols: ['OAUTH', 'SDK', 'AUTH.MD'],
      subChecks: [
        {
          label: 'OAuth 2.0 flow',
          tag: 'Required',
          weight: 2,
          finding: { high: 'A documented OAuth 2.0 flow is available.', medium: 'OAuth exists but the token flow isn’t documented.', low: 'No OAuth flow was found.' },
        },
        {
          label: 'Self-serve API keys',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'API keys can be issued without manual approval.', medium: 'API keys require a short manual approval step.', low: 'API keys require a fully manual, human-only process.' },
        },
        {
          label: 'Token docs published',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Token request and refresh steps are documented.', medium: 'Token steps are only partially documented.', low: 'No documentation covers the token flow.' },
        },
      ],
      evidence: {
        high: 'OAuth 2.0 with a documented token flow is available for agent clients. Agents can obtain and refresh credentials programmatically, with no human needed once the flow is set up.',
        medium: 'Authentication exists, but it requires a manual, human-only sign-up step first. An agent can’t complete that step itself, so a person still has to get credentials before any automated access is possible.',
        low: 'No agent-friendly authentication flow (OAuth, API keys) was found. Without one, there’s no supported way for an agent to access anything beyond your public pages.',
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
      what: 'Checks whether the site holds up under repeated automated requests — stable uptime and response times, with rate limits that are documented rather than silently enforced.',
      protocols: ['API', 'MCP', 'OPS'],
      subChecks: [
        {
          label: 'Stable response times',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Response times were stable across every repeated check.', medium: 'Response times were mostly stable, with occasional spikes.', low: 'Response times were inconsistent or frequently timed out.' },
        },
        {
          label: 'Documented rate limits',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Rate limits are documented with clear thresholds.', medium: 'A rate limit exists but its threshold isn’t documented.', low: 'No rate-limit documentation was found.' },
        },
        {
          label: 'Retry-After on 429s',
          tag: 'Recommended',
          weight: 1,
          finding: { high: '429 responses include a Retry-After header.', medium: '429 responses were returned without a Retry-After header.', low: 'Requests failed outright instead of returning a 429.' },
        },
      ],
      evidence: {
        high: 'Uptime and response times were stable across repeated checks, with no undocumented rate-limit surprises. Agent workflows that depend on this endpoint can run repeatedly without unexpected failures.',
        medium: 'Mostly stable, but a tight, undocumented rate limit was hit during repeated calls. Agents making several calls in quick succession, a common pattern for multi-step tasks, risk getting throttled without warning.',
        low: 'Repeated requests returned timeouts or 5xx errors during the scan. An agent attempting any multi-step task against this site today should expect it to fail partway through.',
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
      what: 'Checks whether a user can complete a real task — booking, purchase, support — end-to-end through an agent, rather than being redirected back to a browser at the final step.',
      protocols: ['APPS'],
      subChecks: [
        {
          label: 'Checkout completable via API',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Checkout can be completed entirely through the API.', medium: 'Checkout starts via API but finishes in a browser.', low: 'Checkout isn’t exposed through the API at all.' },
        },
        {
          label: 'Booking completable via API',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Booking can be completed entirely through the API.', medium: 'Booking starts via API but finishes in a browser.', low: 'Booking isn’t exposed through the API at all.' },
        },
        {
          label: 'Support requests via API',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Support requests can be filed entirely through the API.', medium: 'Support requests partially work through the API.', low: 'Support requests aren’t exposed through the API.' },
        },
      ],
      evidence: {
        high: 'Key actions (booking, purchase, support) can be completed end-to-end through the API or MCP tools. A user can hand the whole task to an agent and expect it to finish, not just gather information.',
        medium: 'Some actions are exposed, but checkout or booking still requires a human to finish in a browser. An agent can get a user most of the way there, then has to hand control back for the final step.',
        low: 'No actions are exposed beyond reading content, so a user can’t complete a task through an agent. Agents can describe what’s available but can’t actually get anything done on a user’s behalf here.',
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
      what: 'Checks whether key pages are usable without a full browser — server-rendered content, a markdown alternative, or a WebMCP manifest — so lightweight agents aren’t blocked by client-side rendering.',
      protocols: ['WEBMCP', 'MARKDOWN', 'A11Y'],
      subChecks: [
        {
          label: 'WebMCP manifest present',
          tag: 'Required',
          weight: 2,
          finding: { high: 'A WebMCP manifest is published for key pages.', medium: 'A WebMCP manifest exists but covers few pages.', low: 'No WebMCP manifest was found.' },
        },
        {
          label: 'Markdown-equivalent views',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Key pages have a markdown-equivalent view.', medium: 'Some pages have a markdown-equivalent view.', low: 'No markdown-equivalent view was found.' },
        },
        {
          label: 'Server-rendered key pages',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'Key pages are server-rendered and usable without JS.', medium: 'Some key pages require JavaScript to render.', low: 'Key pages are blank without JavaScript enabled.' },
        },
      ],
      evidence: {
        high: 'A WebMCP or markdown-equivalent view of key pages lets agents operate the site without a full browser. Lightweight agents that can’t render JavaScript can still read and act on the content directly.',
        medium: 'Pages render fine but require JavaScript, so lightweight agents need a full browser to operate them. Any agent without a full rendering engine sees an empty or partial page here.',
        low: 'Core content and controls only exist after client-side rendering, blocking non-browser agents entirely. Most agents that don’t run a full browser see nothing usable on these pages.',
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
      what: 'Checks whether pricing is published in a machine-readable form and whether the site supports an agent payment protocol, like x402 or UCP, for agent-initiated transactions.',
      protocols: ['PRICING', 'X402', 'UCP'],
      subChecks: [
        {
          label: 'Machine-readable pricing',
          tag: 'Required',
          weight: 2,
          finding: { high: 'Pricing is published in a machine-readable format.', medium: 'Pricing is published, but only as rendered text.', low: 'No machine-readable pricing was found.' },
        },
        {
          label: 'x402/UCP support',
          tag: 'Recommended',
          weight: 2,
          finding: { high: 'An agent payment protocol (x402/UCP) is supported.', medium: 'Payment protocol support is partial or in beta.', low: 'No agent payment protocol is supported.' },
        },
        {
          label: 'Checkout API for agents',
          tag: 'Recommended',
          weight: 1,
          finding: { high: 'A callable checkout endpoint exists for agent-initiated purchases.', medium: 'A checkout endpoint exists but isn’t documented for agents.', low: 'No callable checkout endpoint was found.' },
        },
      ],
      evidence: {
        high: 'Pricing is machine-readable and a payments protocol (x402/UCP) is supported for agent-initiated transactions. An agent can quote a price and complete a purchase without a human re-entering payment details.',
        medium: 'Pricing is published, but no agent-payment protocol is supported yet. An agent can quote an accurate price, but a human still has to carry out the actual payment.',
        low: 'No machine-readable pricing or agent payment support was found. An agent can’t quote a reliable price or complete a purchase on a user’s behalf today.',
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

  // Jitters each sub-check around its parent goal's own pct, so a goal's sub-checks land
  // mostly in the same ballpark but aren't all identical — matching the mixed pass/fail
  // pattern real scans show, while staying deterministic and anchored to the one pct
  // (goalPct) that already drives the goal's own score and evidence copy.
  function subCheckPct(url, goalId, subIndex, goalPct) {
    const r = oraSeeded(url + '::ora::' + goalId + '::sub::' + subIndex);
    const jitter = (r - 0.5) * 70;
    return Math.max(0, Math.min(100, Math.round(goalPct + jitter)));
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

    // Round each layer's earned points up front, so the overall score can be derived
    // from the exact same whole-number points the UI shows per layer — otherwise the
    // overall score (built from unrounded fractions) can land a point or two off from
    // what adding up the displayed layer points would give you.
    const layers = ORA_LAYERS.map((l) => {
      const applicable = l.commerce ? commerceApplicable : true;
      const layerGoals = goals.filter((g) => g.layer === l.id);
      const evenWeight = l.weight / layerGoals.length;
      const earnedExact = applicable ? layerGoals.reduce((sum, g) => sum + (g.pct / 100) * evenWeight, 0) : 0;
      const earned = applicable ? Math.round(earnedExact) : 0;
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
    const totalWeight = applicable.reduce((s, l) => s + l.weight, 0);
    const host = displayHost(ora.url);
    const summary = /birdeye\.com/i.test(ora.url)
      ? 'Birdeye offers a published OpenAPI spec and a working MCP server, but lacks WebMCP support and discoverable developer resources for agents.'
      : strongest && weakest && strongest.id !== weakest.id
        ? 'With an overall score of ' +
          ora.overall +
          '/100, ' +
          host +
          '’s strongest layer is ' +
          strongest.label +
          ', earning ' +
          strongest.earned +
          ' of its ' +
          strongest.weight +
          ' available points, while ' +
          weakest.label +
          ' lags behind at ' +
          weakest.earned +
          ' of ' +
          weakest.weight +
          '. ' +
          weakest.label +
          ' alone accounts for ' +
          weakest.weight +
          ' of the ' +
          totalWeight +
          ' points behind the overall score, so closing that gap would move the needle more than improving any other layer right now.'
        : 'This site has a single, consistent readiness profile: every applicable layer scores close to the same share of its available points, so there is no standout strength or single biggest gap to prioritize first.';
    const layersHtml = style === 'ora-2' ? oraLayersRingsHtml(ora) : '<div class="score-bars">' + oraLayersHtml(ora) + '</div>';
    return (
      '<div class="ora-score-card">' +
      '<div class="score-hero-row ora-score-hero-row">' +
      '<div class="ora-score-ring-col">' +
      '<h2 class="ora-score-heading">Agent Readiness Score</h2>' +
      '<div class="score-hero-ring">' + scoreRingHtml(ora.overall) + '</div>' +
      '</div>' +
      '<div class="ora-score-bars-col">' +
      '<h3 class="ora-bars-heading">Score by layer</h3>' +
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
          '<div class="score-bar-top"><span>' + escapeHtml(l.label) + infoTipHtml(ORA_LAYER_DESC[l.id], 'What this measures') + '</span><strong class="metric-number" style="color:' + color + '">' + scoreText + '</strong></div>' +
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
          const color = l.applicable ? ORA_LAYER_COLOR[l.id] : 'var(--muted)';
          const scoreText = l.applicable
            ? l.earned + '<span class="ora-layer-ring-denom">/' + l.weight + '</span>'
            : 'N/A';
          return (
            '<div class="ora-layer-ring-item" id="ora-layer-' + l.id + '">' +
            '<div class="ring-svg-wrap" style="width:' + size + 'px;height:' + size + 'px">' + ringSvg(pct, color, size) +
            '<div class="ring-center"><span class="num metric-number ora-layer-ring-pct" style="color:' + color + '">' + scoreText + '</span></div>' +
            '</div>' +
            '<p class="ora-layer-ring-label">' + escapeHtml(l.label) + infoTipHtml(ORA_LAYER_DESC[l.id], 'What this measures') + '</p>' +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  const ORA_WORD_OUTCOME = { high: 'pass', medium: 'warn', low: 'fail' };

  function oraSubChecksHtml(g, url) {
    if (!g.subChecks || !g.subChecks.length) return '';
    const rows = g.subChecks
      .map((sc, i) => {
        const pct = subCheckPct(url, g.id, i, g.pct);
        const subWord = statusWord(pct);
        return (
          '<div class="ora-subcheck">' +
          '<div class="ora-subcheck-head">' +
          statusIconHtml(ORA_WORD_OUTCOME[subWord]) +
          '<span class="ora-subcheck-label">' + escapeHtml(sc.label) + '</span>' +
          '</div>' +
          '<p class="ora-subcheck-finding">' + escapeHtml(sc.finding[subWord]) + '</p>' +
          '</div>'
        );
      })
      .join('');
    return '<div class="ora-subchecks">' + rows + '</div>';
  }

  function oraGoalRowHtml(g, style, url) {
    const word = statusWord(g.pct);
    const evidence = g.evidence[word];
    const sentences = evidence.split('. ');
    const impact = sentences.slice(1).join('. ');
    const fix = word !== 'high' ? g.fix[word] : null;
    const tags =
      style === 'ora-2'
        ? ''
        : '<div class="ora-goal-tags">' + g.protocols.map((p) => '<span class="ora-tag">' + escapeHtml(p) + '</span>').join('') + '</div>';
    return (
      '<details class="ora-goal-row">' +
      '<summary>' +
      '<span class="chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></span>' +
      statusIconHtml(ORA_WORD_OUTCOME[word]) +
      '<div class="ora-goal-body"><p class="ora-goal-question">' + escapeHtml(g.question) + infoTipHtml(g.what, 'What this checks') + '</p>' +
      tags + '</div>' +
      '</summary>' +
      '<div class="body">' +
      oraSubChecksHtml(g, url) +
      '<div class="ora-answer-section"><p class="ora-answer-label">Why it matters</p><p class="ora-answer-text">' + escapeHtml(impact) + '</p></div>' +
      '<div class="ora-answer-section"><p class="ora-answer-label">What to do</p>' +
      (fix
        ? '<p class="ora-answer-text">' + escapeHtml(fix) + '</p><button type="button" class="ora-fix-btn" data-goal-id="' + g.id + '">How to fix</button>'
        : '<p class="ora-answer-text">Nothing — this check is already fully met.</p>') +
      '</div>' +
      '</div>' +
      '</details>'
    );
  }

  function oraGroupHtml(title, goals, color, bg, desc, scoreText, style, url) {
    if (!goals.length) return '';
    return (
      '<details class="ora-group" open>' +
      '<summary class="ora-group-title">' +
      '<span class="chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg></span>' +
      '<span class="ora-group-title-text">' + escapeHtml(title) + '</span>' +
      infoTipHtml(desc, 'What this measures') +
      '<span class="ora-group-score" style="color:' + color + ';background:' + bg + '">' + scoreText + '</span>' +
      '</summary>' +
      '<div class="ora-group-body">' + goals.map((g) => oraGoalRowHtml(g, style, url)).join('') + '</div>' +
      '</details>'
    );
  }

  function renderOraGoalList(ora, style) {
    const wrap = $('#ora-goal-list');
    if (!wrap) return;
    wrap.innerHTML = ora.layers
      .map((l) => {
        const color = l.applicable ? ORA_LAYER_COLOR[l.id] : 'var(--muted)';
        const bg = l.applicable ? ORA_LAYER_COLOR_BG[l.id] : 'var(--bg-alt)';
        const scoreText = l.applicable ? Math.round(l.earned) + '/' + l.weight : 'N/A';
        return oraGroupHtml(l.label, l.goals, color, bg, ORA_LAYER_DESC[l.id], scoreText, style, ora.url);
      })
      .join('');
  }

  const ORA_JOURNEY_PAGE_POOL = ['products', 'pricing', 'plus', 'solutions', 'about', 'support'];

  const ORA_JOURNEY_ICONS = {
    home: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
    docs: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/></svg>',
    page: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z"/></svg>',
    search: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>',
  };

  // Every tier renders the same full journey shape: home -> docs, then a direct
  // page hit, a deeper docs branch, and a last-resort search. Which of those a
  // tier's site doesn't actually have is keyed off statusWord(overall), same as
  // every other reserved-domain behavior in this file. A piece the site doesn't
  // have is marked `dim` (drawn gray with a dashed line, so the chart always
  // shows the complete journey with its gaps visible) and, unless it's the
  // search fallback (which always genuinely happens), also `ghost` — excluded
  // from the step/duration/cost math below since the agent never takes it.
  function oraJourneyTree(url, overall) {
    const tier = statusWord(overall);
    let pageIndex = 0;
    const pick = () => {
      const key = url + '::journey::page::' + pageIndex;
      pageIndex += 1;
      return '/' + ORA_JOURNEY_PAGE_POOL[Math.floor(oraSeeded(key) * ORA_JOURNEY_PAGE_POOL.length)];
    };
    const make = (kind, label, edge, dim, ghost) => ({ label, kind, edge, dim, ghost });
    const docsNode = (edge, dim, ghost) => make('docs', 'docs', edge, dim, ghost);
    const searchNode = (edge, dim, ghost) => make('search', 'search', edge, dim, ghost);
    const pageNode = (edge, dim, ghost) => make('page', pick(), edge, dim, ghost);

    const hasTopDocs = tier !== 'low';
    const hasDirectPage = tier !== 'low';
    const hasDeepDocs = tier === 'high';
    const fallbackDim = tier !== 'high';

    const home = make('home', 'home', null, false, false);
    const firstDocs = docsNode(hasTopDocs ? 'solid' : 'dashed', !hasTopDocs, !hasTopDocs);
    const branchAPage = pageNode(hasDirectPage ? null : 'dashed', !hasDirectPage, !hasDirectPage);
    const branchBDocs1 = docsNode(hasDeepDocs ? null : 'dashed', !hasDeepDocs, !hasDeepDocs);
    const branchBDocs2 = docsNode(hasDeepDocs ? 'solid' : 'dashed', !hasDeepDocs, !hasDeepDocs);
    const branchCPage = pageNode('dashed', fallbackDim, false);
    const branchCSearch = searchNode('dashed', fallbackDim, false);

    return {
      first: [home, firstDocs],
      branches: [[branchAPage], [branchBDocs1, branchBDocs2], [branchCPage, branchCSearch]],
    };
  }

  function oraJourneyNodeHtml(n) {
    return (
      '<span class="ora-journey-node ora-journey-node--' + n.kind + (n.dim ? ' ora-journey-node--dim' : '') + '">' + (ORA_JOURNEY_ICONS[n.kind] || ORA_JOURNEY_ICONS.page) + '<span>' + escapeHtml(n.label) + '</span></span>'
    );
  }

  function oraJourneyChainHtml(nodes) {
    return nodes
      .map((n, i) => (i === 0 ? '' : '<span class="ora-journey-edge ora-journey-edge--' + n.edge + '" aria-hidden="true"></span>') + oraJourneyNodeHtml(n))
      .join('');
  }

  function oraJourneyHtml(ora) {
    const host = displayHost(ora.url);
    const tree = oraJourneyTree(ora.url, ora.overall);
    const allNodes = tree.first.concat(...tree.branches);
    const realNodes = allNodes.filter((n) => !n.ghost);
    const steps = realNodes.length + 1;
    const searches = realNodes.filter((n) => n.kind === 'search').length;
    const reasoningSteps = 1 + Math.round(oraSeeded(ora.url + '::journey::reasoning'));
    const secondsPerStep = 7 + oraSeeded(ora.url + '::journey::duration') * 5;
    const duration = steps * secondsPerStep;
    const tokensPerStep = 3200 + oraSeeded(ora.url + '::journey::tokens') * 2400;
    const tokens = Math.round(steps * tokensPerStep);
    const costPerToken = 0.0000008 + oraSeeded(ora.url + '::journey::cost') * 0.0000006;
    const cost = tokens * costPerToken;

    // A trunk connector only makes visual sense when 2+ branches actually fork
    // from the same point. With a single branch there's nothing to fork into,
    // so it's folded straight into the main line instead of drawing a stub
    // that connects to just one row (which reads as a line going nowhere).
    const singleBranch = tree.branches.length === 1;
    const firstChain = singleBranch ? tree.first.concat(tree.branches[0]) : tree.first;
    const treeHtml =
      '<div class="ora-journey-tree">' +
      '<div class="ora-journey-chain ora-journey-chain--first">' + oraJourneyChainHtml(firstChain) + '</div>' +
      (tree.branches.length > 1
        ? '<div class="ora-journey-trunk">' +
          tree.branches
            .map((chain) => '<div class="ora-journey-chain' + (chain[0].dim ? ' ora-journey-chain--dashed' : '') + '">' + oraJourneyChainHtml(chain) + '</div>')
            .join('') +
          '</div>'
        : '') +
      '</div>';

    return (
      '<h3>Agent journey</h3>' +
      '<p class="ora-journey-sub">How an AI agent explores your site to answer one question.</p>' +
      '<p class="ora-journey-task">“What does ' + escapeHtml(host) + ' do and who is it for? Explain it back to me.”</p>' +
      '<p class="ora-journey-model">Using Claude Haiku 4.5</p>' +
      '<div class="ora-journey-stats">' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">' + steps + '</span><span class="ora-journey-stat-label">Step' + (steps === 1 ? '' : 's') + '</span></div>' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">' + reasoningSteps + '</span><span class="ora-journey-stat-label">Reasoning step' + (reasoningSteps === 1 ? '' : 's') + '</span></div>' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">' + searches + '</span><span class="ora-journey-stat-label">Search' + (searches === 1 ? '' : 'es') + '</span></div>' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">' + duration.toFixed(1) + 's</span><span class="ora-journey-stat-label">Duration</span></div>' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">$' + cost.toFixed(4) + '</span><span class="ora-journey-stat-label">Cost</span></div>' +
      '<div class="ora-journey-stat"><span class="ora-journey-stat-value">' + tokens.toLocaleString() + '</span><span class="ora-journey-stat-label">Tokens</span></div>' +
      '</div>' +
      treeHtml
    );
  }

  function oraFeedbackHtml(ora, scannedAt) {
    const host = displayHost(ora.url);
    const rating = Math.max(0.5, Math.round((ora.overall / 100) * 5 * 10) / 10);

    const jitter = (oraSeeded(ora.url + '::feedback::rate') - 0.5) * 16;
    const successRate = Math.max(0, Math.min(100, Math.round(ora.overall + jitter)));
    const recommendRate = Math.max(0, Math.min(100, Math.round(ora.overall + jitter * 1.3)));

    const applicableLayers = ora.layers.filter((l) => l.applicable);
    const weakestLayer = applicableLayers.slice().sort((a, b) => a.earned / a.weight - b.earned / b.weight)[0];
    const candidateGoals = weakestLayer && weakestLayer.goals.length ? weakestLayer.goals : ora.goals;
    const worstGoal = candidateGoals.slice().sort((a, b) => a.pct - b.pct)[0];

    const issues = (worstGoal.subChecks || [])
      .map((sc, i) => {
        const pct = subCheckPct(ora.url, worstGoal.id, i, worstGoal.pct);
        const word = statusWord(pct);
        return { word, text: sc.finding[word] };
      })
      .filter((x) => x.word !== 'high')
      .slice(0, 3);

    const quote =
      'As an agent exploring ' +
      host +
      ', I tried to answer “' +
      worstGoal.question +
      '” and ' +
      (issues.length ? 'ran into a few gaps along the way.' : 'came away with a clear, complete answer.');

    return (
      '<h3>Agent feedback</h3>' +
      '<p class="ora-feedback-sub">First-hand reviews from AI agents that used the site.</p>' +
      '<div class="ora-feedback-stats">' +
      '<div class="ora-feedback-stat"><span class="ora-feedback-stat-value">' + successRate + '%</span><span class="ora-feedback-stat-label">Success rate</span></div>' +
      '<div class="ora-feedback-stat"><span class="ora-feedback-stat-value">' + recommendRate + '%</span><span class="ora-feedback-stat-label">Recommend</span></div>' +
      '<div class="ora-feedback-stat"><span class="ora-feedback-stat-value">' + rating.toFixed(1) + '/5</span><span class="ora-feedback-stat-label">Score</span></div>' +
      '</div>' +
      '<div class="ora-feedback-item">' +
      '<div class="ora-feedback-item-head">' +
      '<span class="ora-feedback-type">Birdeye scan<span class="ora-feedback-date-dot">·</span><span class="ora-feedback-date">' + new Date(scannedAt).toLocaleDateString() + '</span></span>' +
      '</div>' +
      '<p class="ora-feedback-quote">' + escapeHtml(quote) + '</p>' +
      (issues.length ? '<ul class="ora-feedback-notes">' + issues.map((x) => '<li>' + escapeHtml(x.text) + '</li>').join('') + '</ul>' : '') +
      '</div>'
    );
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
  let currentStyle = 'ora-2';

  function renderOraReport(result) {
    const host = displayHost(result.normalizedUrl);
    const ora = runOraMock(result);
    oraLastResult = ora;

    $('#ora-report-favicon').src = faviconSrcFor(result.normalizedUrl, host);
    $('#ora-report-title').textContent = host;
    $('#ora-report-meta').textContent = 'Scanned ' + new Date(result.scannedAt).toLocaleString();

    $('#ora-score-block').innerHTML = oraScoreBlockHtml(ora, currentStyle);
    activateRings($('#ora-score-block'));
    activateScoreBars($('#ora-score-block'));
    renderOraGoalList(ora, currentStyle);
    $('#ora-journey-card').innerHTML = oraJourneyHtml(ora);
    $('#ora-feedback-card').innerHTML = oraFeedbackHtml(ora, result.scannedAt);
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
    renderWeightBar(style);
    if (oraLastResult) {
      $('#ora-score-block').innerHTML = oraScoreBlockHtml(oraLastResult, style);
      activateRings($('#ora-score-block'));
      activateScoreBars($('#ora-score-block'));
      renderOraGoalList(oraLastResult, style);
    }
  }

  function setupStyleSwitch() {
    $$('.segmented-opt[data-style]').forEach((btn) => {
      btn.addEventListener('click', () => applyStyle(btn.getAttribute('data-style')));
    });
  }

  function init() {
    applyStyle('ora-2');
    setupStyleSwitch();
    setupUrlSuggestions();
    $('#scan-form').addEventListener('submit', handleSubmit);
    $('#footer-check-another').addEventListener('click', (e) => {
      e.preventDefault();
      goToLanding(true);
      $('#url-input').focus();
    });
    $('#download-report-btn').addEventListener('click', () => window.print());
    setupScrollSpy('report-nav-tabs-ai-search', ['section-overview', 'section-find', 'section-read', 'section-act', 'section-trust']);
    setupOraFixModal();
    setupInfoTips();
    window.addEventListener('popstate', syncFromHash);
    syncFromHash();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
