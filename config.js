// config.js
// All tunable settings live here so you don't have to hunt through the code.

module.exports = {
  // Input / output paths
  input: {
    websitesFile: 'websites.txt',
  },
  output: {
    resultsDir: 'results',
    resultsFile: 'results/leads.csv',
    retryDir: 'retry',
    retryFile: 'retry/retry.txt',
  },

  // Crawler behavior
  crawler: {
    // Upper bound on internal pages visited per site (homepage + discovered)
    maxPagesPerSite: 8,

    // Per-request timeout (ms)
    requestTimeoutMs: 15000,

    // Polite delay between requests to the SAME domain (ms)
    perDomainDelayMs: 1200,

    // Max concurrent domains being processed
    concurrency: 5,

    // Cap on response body size we'll parse (bytes). Avoids giant pages eating memory.
    maxResponseBytes: 2 * 1024 * 1024, // 2 MB

    // User-Agent rotation pool
    userAgents: [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    ],
  },

  // Extraction rules
  extraction: {
    // Only keep emails from these domains
    allowedEmailDomains: ['gmail.com'],

    // Local-part prefixes we drop even if they match the allowed domain
    // (e.g., noreply@gmail.com, support@gmail.com — rare but happens)
    bannedLocalParts: [
      'noreply', 'no-reply', 'donotreply', 'do-not-reply',
      'support', 'info', 'admin', 'contact', 'hello',
      'sales', 'help', 'team', 'office', 'mail', 'email',
    ],

    // Words we refuse to treat as a person's name
    nameBlocklist: new Set([
      'admin', 'administrator', 'user', 'users', 'team', 'staff',
      'support', 'info', 'contact', 'customer', 'guest', 'member',
      'home', 'about', 'services', 'portfolio', 'blog', 'welcome',
      'hello', 'hi', 'menu', 'login', 'register', 'signup', 'sign up',
    ]),

    // Phone: accept 8–15 digits after stripping formatting (E.164 max is 15)
    phone: {
      minDigits: 8,
      maxDigits: 15,
    },
  },
};
