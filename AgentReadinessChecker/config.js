// Check shape: { id, label, weight, why, evidence:{pass,warn,fail}, fix:{warn,fail}, informational?, applicable? }
// evidence/fix are copy templates shown for the matching outcome. weight is points within the category.
window.AGENT_READINESS_CONFIG = {
  gradeBands: [
    { min: 90, grade: 'A' },
    { min: 80, grade: 'B' },
    { min: 65, grade: 'C' },
    { min: 50, grade: 'D' },
    { min: 0, grade: 'F' },
  ],

  categories: [
    {
      id: 'find',
      label: 'Find',
      weight: 25,
      blurb: 'Can agents discover and reach your site at all?',
      checks: [
        {
          id: 'robots',
          label: 'robots.txt allows AI agents',
          weight: 5,
          why: 'A blanket-blocking robots.txt stops agent crawlers before they ever see your content.',
          evidence: {
            pass: 'robots.txt is valid and explicitly allows GPTBot, ClaudeBot and PerplexityBot.',
            warn: 'robots.txt exists but says nothing about AI user agents, so crawlers fall back to the default rule.',
            fail: 'robots.txt blocks all user agents with "Disallow: /", including AI crawlers.',
          },
          fix: {
            warn: 'User-agent: GPTBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /',
            fail: 'User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nAllow: /',
          },
        },
        {
          id: 'sitemap',
          label: 'XML sitemap with lastmod',
          weight: 4,
          why: 'Agents use your sitemap to find pages fast instead of crawling link-by-link.',
          evidence: {
            pass: 'sitemap.xml is referenced in robots.txt and every URL has a <lastmod> date.',
            warn: 'sitemap.xml exists but has no <lastmod> dates, so agents cannot tell what changed.',
            fail: 'No sitemap.xml found at the usual locations.',
          },
          fix: {
            warn: '<url>\n  <loc>https://example.com/page</loc>\n  <lastmod>2026-01-01</lastmod>\n</url>',
            fail: 'Sitemap: https://example.com/sitemap.xml\n\n(add this line to robots.txt and generate a sitemap.xml)',
          },
        },
        {
          id: 'llms_txt',
          label: '/llms.txt present',
          weight: 4,
          why: 'llms.txt gives agents a clean, curated map of your site in plain Markdown.',
          evidence: {
            pass: '/llms.txt is present and well-formed.',
            warn: '/llms.txt exists but is missing section headers, so agents may misread it.',
            fail: 'No /llms.txt or /llms-full.txt found.',
          },
          fix: {
            warn: '# Example Inc\n\n> One-line summary of what you do.\n\n## Docs\n- [Pricing](https://example.com/pricing): plans and costs',
            fail: '# Example Inc\n\n> One-line summary of what you do.\n\n## Docs\n- [Pricing](https://example.com/pricing): plans and costs',
          },
        },
        {
          id: 'canonical',
          label: 'Clean canonicals & redirects',
          weight: 4,
          why: 'Long redirect chains and soft 404s waste an agent’s limited crawl budget.',
          evidence: {
            pass: 'Canonical tags are consistent and redirects resolve in 1 hop.',
            warn: 'Some pages redirect twice before resolving.',
            fail: 'Key pages return a soft 404 (200 status, "not found" content).',
          },
          fix: {
            warn: 'Point internal links straight at the final URL instead of chaining redirects.',
            fail: 'Return a real 404/410 status for missing pages instead of a 200 "not found" page.',
          },
        },
        {
          id: 'no_blocking_meta',
          label: 'No blocking meta/X-Robots-Tag',
          weight: 4,
          why: 'A stray noindex tag can hide an otherwise perfect page from every agent.',
          evidence: {
            pass: 'No noindex/nofollow found on key pages.',
            warn: 'A staging-only noindex tag was left on one key page.',
            fail: 'Homepage sends "X-Robots-Tag: noindex, nofollow".',
          },
          fix: {
            warn: '<meta name="robots" content="index, follow">',
            fail: 'Remove the X-Robots-Tag header (or meta robots noindex) from pages you want agents to read.',
          },
        },
        {
          id: 'no_botwall',
          label: 'No bot-wall for agent UAs',
          weight: 4,
          why: 'A CAPTCHA or 403 in front of agent user agents is a dead end, not a slow crawl.',
          evidence: {
            pass: 'Common agent user agents all received a normal 200 response.',
            warn: 'One agent user agent received a 429 (rate limited) on a repeat request.',
            fail: 'Requests from GPTBot and ClaudeBot both received a 403.',
          },
          fix: {
            warn: 'Raise the rate limit (or allowlist) for known AI crawler user agents.',
            fail: 'Allowlist known AI crawler user agents in your WAF/bot-management rules.',
          },
        },
      ],
    },
    {
      id: 'read',
      label: 'Read',
      weight: 30,
      blurb: 'Can agents parse your content without running a browser?',
      checks: [
        {
          id: 'ssr_content',
          label: 'Content in raw HTML',
          weight: 5,
          why: 'Most agents read raw HTML; if your content only appears after JS runs, they see a blank page.',
          evidence: {
            pass: 'Raw HTML text length is 94% of the fully rendered page, so content ships server-side.',
            warn: 'Raw HTML has about 60% of the rendered text; some content loads client-side.',
            fail: 'Raw HTML is nearly empty; content is injected entirely by client-side JavaScript.',
          },
          fix: {
            warn: 'Server-render (or statically pre-render) the primary content instead of fetching it after load.',
            fail: 'Switch the page to server-side rendering or static generation so content exists before JS runs.',
          },
        },
        {
          id: 'structured_data',
          label: 'Valid JSON-LD structured data',
          weight: 5,
          why: 'Structured data tells an agent exactly what kind of entity and facts it’s looking at.',
          evidence: {
            pass: 'JSON-LD found for Organization and FAQPage, both pass schema validation.',
            warn: 'JSON-LD found for Organization but required fields (logo, sameAs) are missing.',
            fail: 'No JSON-LD structured data found on the page.',
          },
          fix: {
            warn: '{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Example Inc",\n  "logo": "https://example.com/logo.png",\n  "sameAs": ["https://x.com/example"]\n}',
            fail: '{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Example Inc",\n  "url": "https://example.com"\n}',
          },
        },
        {
          id: 'semantic_html',
          label: 'Semantic HTML & heading order',
          weight: 4,
          why: 'One clear h1 and a logical heading order is how agents outline a page without rendering it.',
          evidence: {
            pass: 'One h1, headings step down in order, and main/nav/header/footer landmarks are present.',
            warn: 'Three h1 tags found on one page, which blurs the page’s main topic.',
            fail: 'No landmark elements (main/nav/header/footer) found anywhere in the page.',
          },
          fix: {
            warn: 'Keep exactly one <h1> per page; demote the others to <h2>/<h3>.',
            fail: '<header>...</header>\n<nav>...</nav>\n<main>...</main>\n<footer>...</footer>',
          },
        },
        {
          id: 'metadata',
          label: 'Title, description & OG tags',
          weight: 4,
          why: 'Title and description are often the only summary an agent reads before deciding to visit.',
          evidence: {
            pass: 'Title, meta description, Open Graph and Twitter Card tags are all present and distinct per page.',
            warn: 'Meta description is missing on two of three sampled pages.',
            fail: 'No <title> tag found on the homepage.',
          },
          fix: {
            warn: '<meta name="description" content="One or two sentences describing this exact page.">',
            fail: '<title>Example Inc – Short, specific page title</title>',
          },
        },
        {
          id: 'markdown_alt',
          label: 'Markdown / alternate representation',
          weight: 4,
          why: 'A plain-Markdown alternate is cheaper and more reliable for an agent to parse than full HTML.',
          evidence: {
            pass: 'Requesting with "Accept: text/markdown" returns a clean Markdown version of the page.',
            warn: 'A .md variant exists but isn’t linked from the HTML page.',
            fail: 'No Markdown alternate, .md variant, or rel="alternate" link found.',
          },
          fix: {
            warn: '<link rel="alternate" type="text/markdown" href="/page.md">',
            fail: '<link rel="alternate" type="text/markdown" href="/page.md">',
          },
        },
        {
          id: 'a11y_basics',
          label: 'Accessibility basics',
          weight: 4,
          why: 'Alt text and form labels double as the plain-language descriptions agents rely on.',
          evidence: {
            pass: 'Images have descriptive alt text and form inputs all have associated labels.',
            warn: '6 of 20 images are missing alt text.',
            fail: 'No alt attributes found on any image; form inputs have no labels.',
          },
          fix: {
            warn: '<img src="chart.png" alt="Monthly review volume, Jan–Dec 2025">',
            fail: '<label for="email">Email</label>\n<input id="email" type="email" autocomplete="email">',
          },
        },
        {
          id: 'perf_weight',
          label: 'Page weight & compression',
          weight: 4,
          why: 'A slow, bloated page can time out an agent’s fetch budget before it reads anything.',
          evidence: {
            pass: 'TTFB is 180ms and responses are served with brotli compression.',
            warn: 'HTML document is 1.8MB uncompressed; no gzip/brotli encoding is sent.',
            fail: 'TTFB is over 4s and the page is uncompressed.',
          },
          fix: {
            warn: 'Enable gzip or brotli compression for HTML responses at the server/CDN.',
            fail: 'Add a CDN in front of the origin and enable compression; investigate the slow TTFB.',
          },
        },
      ],
    },
    {
      id: 'act',
      label: 'Act',
      weight: 30,
      blurb: 'Can agents actually do something on your site, not just read it?',
      checks: [
        {
          id: 'webmcp',
          label: 'WebMCP tool registration',
          weight: 5,
          why: 'WebMCP lets an agent call your page’s own actions directly instead of guessing at the UI.',
          evidence: {
            pass: 'navigator.modelContext registers tools for search and contact-form submission.',
            warn: 'navigator.modelContext is referenced but never actually registers a tool.',
            fail: 'No WebMCP tool registration or declarative tool attributes found.',
          },
          fix: {
            warn: 'navigator.modelContext.registerTool({ name: "search", ... })',
            fail: 'navigator.modelContext.registerTool({ name: "search", description: "Search this site", /* ... */ })',
          },
        },
        {
          id: 'mcp_discovery',
          label: 'MCP server discovery',
          weight: 4,
          why: 'A discoverable MCP server card lets agents connect with real tools, not just read-only text.',
          evidence: {
            pass: '/.well-known/mcp.json is present and lists a reachable MCP server.',
            warn: 'An MCP server is mentioned in llms.txt but has no /.well-known/mcp.json card.',
            fail: 'No MCP server discovery file or reference found anywhere.',
          },
          fix: {
            warn: '{\n  "mcpServers": {\n    "example": { "url": "https://example.com/mcp" }\n  }\n}',
            fail: '{\n  "mcpServers": {\n    "example": { "url": "https://example.com/mcp" }\n  }\n}',
          },
        },
        {
          id: 'openapi',
          label: 'OpenAPI spec discoverable',
          weight: 4,
          why: 'A machine-readable API spec is how an agent learns what it’s allowed to call.',
          evidence: {
            pass: '/openapi.json is valid OpenAPI 3.1 and linked via rel="service-desc".',
            warn: 'An OpenAPI file exists but fails schema validation.',
            fail: 'No OpenAPI/Swagger spec found at any common location.',
          },
          fix: {
            warn: 'Run your spec through an OpenAPI validator and fix the reported errors.',
            fail: '<link rel="service-desc" href="/openapi.json" type="application/json">',
          },
        },
        {
          id: 'api_catalog',
          label: 'API catalog / agent card',
          weight: 4,
          why: 'An API catalog or A2A agent card lets other agents find your capabilities without a human pointing them there.',
          evidence: {
            pass: '/.well-known/api-catalog lists every public API with a short description.',
            warn: 'An ai-plugin.json exists but hasn’t been updated to the current API version.',
            fail: 'No /.well-known/api-catalog, ai-plugin.json, or agent.json found.',
          },
          fix: {
            warn: 'Update ai-plugin.json to reference the current API version and spec URL.',
            fail: '{\n  "schema_version": "v1",\n  "name_for_human": "Example Inc",\n  "api": { "url": "https://example.com/openapi.json" }\n}',
          },
        },
        {
          id: 'auth_discovery',
          label: 'Agent-friendly auth discovery',
          weight: 4,
          why: 'Documented OAuth/API-key flows let an agent authenticate itself instead of getting stuck at a login wall.',
          evidence: {
            pass: '/.well-known/oauth-authorization-server is present and API keys are documented.',
            warn: 'API keys are documented, but no OAuth discovery endpoint exists.',
            fail: 'No documented auth flow for programmatic access.',
          },
          fix: {
            warn: 'Publish /.well-known/oauth-authorization-server alongside your existing API-key docs.',
            fail: 'Document an API-key or OAuth flow for programmatic access, even a simple one.',
          },
        },
        {
          id: 'forms_operable',
          label: 'Machine-operable forms',
          weight: 4,
          why: 'Labeled fields and standard autocomplete attributes let an agent fill out a form correctly on the first try.',
          evidence: {
            pass: 'All form inputs have labels, standard autocomplete attributes, and one clear submit button.',
            warn: 'Inputs are labeled, but none use standard autocomplete attributes.',
            fail: 'Form inputs rely on placeholder text instead of real <label> elements.',
          },
          fix: {
            warn: '<input type="email" autocomplete="email" name="email">',
            fail: '<label for="name">Full name</label>\n<input id="name" name="name" autocomplete="name">',
          },
        },
        {
          id: 'commerce_signals',
          label: 'Commerce / booking signals',
          weight: 5,
          why: 'Product, Offer and booking-protocol signals let a shopping agent check price and availability directly.',
          applicable: 'commerce',
          evidence: {
            pass: 'Product and Offer schema are present with live price and availability.',
            warn: 'Product schema exists but Offer.availability is missing.',
            fail: 'No Product/Offer schema or booking-protocol hints found on commerce pages.',
          },
          fix: {
            warn: '{\n  "@type": "Offer",\n  "price": "49.00",\n  "priceCurrency": "USD",\n  "availability": "https://schema.org/InStock"\n}',
            fail: '{\n  "@type": "Product",\n  "name": "Example product",\n  "offers": { "@type": "Offer", "price": "49.00", "priceCurrency": "USD" }\n}',
          },
        },
      ],
    },
    {
      id: 'trust',
      label: 'Trust',
      weight: 15,
      blurb: 'Is the site safe enough for an agent to act on with confidence?',
      checks: [
        {
          id: 'https_hsts',
          label: 'HTTPS everywhere & HSTS',
          weight: 6,
          why: 'Agents de-prioritize or refuse to act on sites without a trustworthy transport layer.',
          evidence: {
            pass: 'Every page loads over HTTPS with a valid cert and HSTS is enabled.',
            warn: 'HTTPS is valid, but HSTS is not enabled.',
            fail: 'Some pages are still served over plain HTTP.',
          },
          fix: {
            warn: 'Strict-Transport-Security: max-age=63072000; includeSubDomains',
            fail: 'Redirect all HTTP traffic to HTTPS and enable HSTS.',
          },
        },
        {
          id: 'security_headers',
          label: 'Security headers',
          weight: 9,
          why: 'Missing security headers are a quick way for an agent (or its safety layer) to flag a site as higher-risk.',
          evidence: {
            pass: 'CSP, X-Content-Type-Options, frame-ancestors, Referrer-Policy and Permissions-Policy are all present.',
            warn: 'Most headers are present, but there is no Content-Security-Policy.',
            fail: 'No security headers of any kind were found.',
          },
          fix: {
            warn: 'Content-Security-Policy: default-src \'self\'',
            fail: 'X-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin\nContent-Security-Policy: default-src \'self\'',
          },
        },
        {
          id: 'bot_identity',
          label: 'Verified-bot / Web Bot Auth',
          weight: 0,
          informational: true,
          why: 'Informational: cryptographic bot identity is an emerging signal, not yet scored.',
          evidence: {
            pass: 'Signed agent requests are recognized via Web Bot Auth.',
            warn: 'No verified-bot allowlisting configured yet.',
            fail: 'No verified-bot allowlisting configured yet.',
          },
          fix: { warn: '', fail: '' },
        },
        {
          id: 'content_signal',
          label: 'Content-Signal / usage policy',
          weight: 0,
          informational: true,
          why: 'Informational: Content-Signal and similar usage-policy directives are new and not yet scored.',
          evidence: {
            pass: 'robots.txt includes a Content-Signal directive covering AI training and search use.',
            warn: 'No Content-Signal, ai.txt, or TDM-reservation signal found.',
            fail: 'No Content-Signal, ai.txt, or TDM-reservation signal found.',
          },
          fix: { warn: '', fail: '' },
        },
      ],
    },
  ],
};
