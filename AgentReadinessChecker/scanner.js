// Client-only mock scanner. No network calls: every "result" is a deterministic
// simulation derived from the URL text, so the same URL always scores the same way.
// Demo hooks: a URL containing "unreachable" / "timeout" / "blocked" simulates that error state.
(function () {
  const CFG = window.AGENT_READINESS_CONFIG;

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededRandom(key) {
    return mulberry32(hashString(key))();
  }

  function normalizeUrl(raw) {
    let input = (raw || '').trim();
    if (!input) return { ok: false, error: 'Enter a URL to check.' };
    if (!/^https?:\/\//i.test(input)) input = 'https://' + input;
    let url;
    try {
      url = new URL(input);
    } catch (e) {
      return { ok: false, error: 'That doesn’t look like a valid URL.' };
    }
    if (!url.hostname.includes('.') || url.hostname.length < 4) {
      return { ok: false, error: 'That doesn’t look like a valid URL.' };
    }
    url.hash = '';
    return { ok: true, url: url.toString().replace(/\/$/, ''), hostname: url.hostname };
  }

  function simulatedErrorFor(normalized) {
    const lower = normalized.toLowerCase();
    if (lower.includes('unreachable')) return 'unreachable';
    if (lower.includes('timeout')) return 'timeout';
    if (lower.includes('blocked')) return 'blocked';
    return null;
  }

  // Reserved demo domains: typing one of these forces a believable low/medium/high
  // overall score (consistently in both the AI-search and Ora.ai report styles),
  // so a specific case can always be pulled up on demand instead of hunting for a
  // URL that happens to hash into the right band.
  function scoreCaseFor(normalizedUrl) {
    const lower = normalizedUrl.toLowerCase();
    if (lower.includes('lowscore')) return 'low';
    if (lower.includes('mediumscore')) return 'medium';
    if (lower.includes('highscore')) return 'high';
    return null;
  }

  function isApplicable(check, hostname) {
    if (check.applicable === 'commerce') {
      return seededRandom('commerce:' + hostname) < 0.4;
    }
    return true;
  }

  function outcomeFor(normalizedUrl, checkId) {
    const r = seededRandom(normalizedUrl + '::' + checkId);
    const forcedTier = scoreCaseFor(normalizedUrl);
    if (forcedTier === 'high') {
      if (r < 0.9) return 'pass';
      if (r < 0.98) return 'warn';
      return 'fail';
    }
    if (forcedTier === 'medium') {
      if (r < 0.35) return 'pass';
      if (r < 0.88) return 'warn';
      return 'fail';
    }
    if (forcedTier === 'low') {
      if (r < 0.03) return 'pass';
      if (r < 0.18) return 'warn';
      return 'fail';
    }
    if (r < 0.55) return 'pass';
    if (r < 0.8) return 'warn';
    return 'fail';
  }

  // Deterministically shuffles a category's scoreable checks per URL, then cycles a
  // pass/warn/fail/pass pattern across them so every category shows a believable mix
  // (some good, some average, some bad) instead of leaving it to chance.
  function seededShuffle(arr, seedKey) {
    const rand = mulberry32(hashString(seedKey));
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  const OUTCOME_TIERS = ['pass', 'warn', 'fail'];

  // Independent per-check odds already give most categories a natural mix. The only
  // fix needed is the occasional category that lands on the same outcome for every
  // check by chance, which reads as suspiciously uniform, so nudge just those back
  // toward a believable good/average/bad spread.
  function categoryOutcomeMap(normalizedUrl, cat, hostname) {
    const scoreable = cat.checks.filter((c) => !c.informational && isApplicable(c, hostname));
    const map = {};
    scoreable.forEach((c) => {
      map[c.id] = outcomeFor(normalizedUrl, c.id);
    });
    const distinctCount = new Set(scoreable.map((c) => map[c.id])).size;
    if (scoreable.length >= 2 && distinctCount === 1) {
      const baseTier = OUTCOME_TIERS.indexOf(map[scoreable[0].id]);
      const order = seededShuffle(
        scoreable.map((c) => c.id),
        normalizedUrl + '::order::' + cat.id
      );
      order.forEach((id, i) => {
        if (i % 2 === 1) {
          map[id] = OUTCOME_TIERS[(baseTier + 1) % OUTCOME_TIERS.length];
        }
      });
    }
    return map;
  }

  function pointsFor(outcome, weight) {
    if (outcome === 'pass') return weight;
    if (outcome === 'warn') return weight * 0.5;
    return 0;
  }

  function gradeFor(score) {
    const bands = CFG.gradeBands;
    for (let i = 0; i < bands.length; i++) {
      if (score >= bands[i].min) return bands[i].grade;
    }
    return 'F';
  }

  function runScan(rawUrl) {
    const normalized = normalizeUrl(rawUrl);
    if (!normalized.ok) return { ok: false, error: normalized.error };

    const simulatedError = simulatedErrorFor(rawUrl);
    if (simulatedError) return { ok: false, error: simulatedError, normalizedUrl: normalized.url };

    const categories = CFG.categories.map((cat) => {
      let earned = 0;
      let maxPoints = 0;
      const outcomeMap = categoryOutcomeMap(normalized.url, cat, normalized.hostname);
      const checks = cat.checks.map((check) => {
        const applicable = isApplicable(check, normalized.hostname);
        if (check.informational || !applicable) {
          const outcome = check.informational ? outcomeFor(normalized.url, check.id) : null;
          return {
            id: check.id,
            label: check.label,
            why: check.why,
            weight: check.weight,
            informational: !!check.informational,
            applicable,
            outcome,
            points: 0,
            evidence: outcome ? check.evidence[outcome] : null,
            fix: outcome && outcome !== 'pass' ? check.fix[outcome] : null,
          };
        }
        const outcome = outcomeMap[check.id];
        const points = pointsFor(outcome, check.weight);
        earned += points;
        maxPoints += check.weight;
        return {
          id: check.id,
          label: check.label,
          why: check.why,
          weight: check.weight,
          informational: false,
          applicable: true,
          outcome,
          points,
          evidence: check.evidence[outcome],
          fix: outcome !== 'pass' ? check.fix[outcome] : null,
        };
      });

      const categoryScore = maxPoints > 0 ? Math.round((earned / maxPoints) * cat.weight) : cat.weight;
      return { id: cat.id, label: cat.label, blurb: cat.blurb, weight: cat.weight, score: categoryScore, checks };
    });

    const score = Math.max(0, Math.min(100, Math.round(categories.reduce((sum, c) => sum + c.score, 0))));
    const grade = gradeFor(score);

    const allChecks = categories.flatMap((cat) =>
      cat.checks
        .filter((c) => c.applicable && !c.informational && c.outcome !== 'pass')
        .map((c) => ({ ...c, categoryId: cat.id, categoryLabel: cat.label, impact: c.weight * (c.outcome === 'fail' ? 1 : 0.5) }))
    );
    const topFixes = allChecks.sort((a, b) => b.impact - a.impact).slice(0, 3);

    return {
      ok: true,
      normalizedUrl: normalized.url,
      scannedAt: new Date().toISOString(),
      score,
      grade,
      categories,
      topFixes,
    };
  }

  window.AgentReadinessScanner = { runScan, normalizeUrl, scoreCaseFor };
})();
