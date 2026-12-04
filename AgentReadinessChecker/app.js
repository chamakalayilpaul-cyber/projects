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
  function renderScoreModel() {
    const grid = $('#score-model-grid');
    grid.innerHTML = CFG.categories
      .map((cat) => '<div class="card"><p class="pts">' + cat.weight + ' pts</p><h3>' + cat.label + '</h3><p>' + cat.blurb + '</p></div>')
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
  function scoreHeroHtml(score) {
    const size = 190;
    const color = statusColor(score);
    return (
      '<div class="score-hero-ring">' +
      '<div class="ring-svg-wrap" style="width:' + size + 'px;height:' + size + 'px">' + ringSvg(score, color, size) +
      '<div class="ring-center"><span class="num metric-number" style="color:' + color + '">' + Math.round(score) + '</span></div>' +
      '</div>' +
      '<p class="score-hero-label">Agent Readiness Score</p>' +
      '</div>'
    );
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

  function renderReport(result) {
    renderOverview(result);
    renderCategorySections(result);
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

  function setupScrollSpy() {
    const tabs = $$('#report-nav-tabs a');
    tabs.forEach((tab) => {
      tab.addEventListener('click', (e) => {
        const id = tab.getAttribute('href').slice(1);
        const target = document.getElementById(id);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ block: 'start' });
      });
    });
    const sections = ['section-overview', 'section-find', 'section-read', 'section-act', 'section-trust']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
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

  function setupStyleSwitch() {
    $$('.segmented-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const style = btn.getAttribute('data-style');
        $$('.segmented-opt').forEach((b) => {
          const active = b.getAttribute('data-style') === style;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });
  }

  function init() {
    renderScoreModel();
    setupStyleSwitch();
    $('#scan-form').addEventListener('submit', handleSubmit);
    $$('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('#url-input').value = chip.getAttribute('data-url');
        $('#scan-form').requestSubmit();
      });
    });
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
    setupScrollSpy();
    window.addEventListener('popstate', syncFromHash);
    syncFromHash();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
