// ─── Extension identity (must differ from official AMO add-on) ─────────────────

/** Official Mozilla add-on — do not reuse this gecko.id in this fork. */
const OFFICIAL_AMO_EXTENSION_ID = "roman.furman@uptech.team";

// ─── URL matching ────────────────────────────────────────────────────────────

/**
 * Google host endings: google.com, google.com.au, google.co.uk, then the end of the host.
 * Every matcher below is tied to the host of the address. A page such as
 * https://evil.example/mail.google.com/ or https://mail.google.com.evil.example/ is not Google.
 */
const GOOGLE_HOST_END = "google\\.co(?:m(?:\\.[a-z]{2})?|\\.[a-z]{2,3})(?::\\d+)?(?:[\\/?#]|$)";
/** Any subdomain labels; cannot reach into the path, the query or a user name. */
const HOST_PREFIX = "^https?:\\/\\/[^\\/?#@\\\\]*";

/** True when the address's own host is <label>.google.<tld>. `label` is regex source. */
function isGoogleSubdomain(label, url) {
  return new RegExp(`${HOST_PREFIX}(?:${label})\\.${GOOGLE_HOST_END}`, "i").test(url);
}

function isYouTubeUrl(url) {
  return /^https?:\/\/(www\.)?(?:youtube\.com|youtu\.be)(?::\d+)?(?:[\/?#]|$)/i.test(url);
}

function isBloggerUrl(url) {
  return (
    /^https?:\/\/(www\.)?blogger\.com(?::\d+)?(?:[\/?#]|$)/i.test(url) ||
    /^https?:\/\/[^\/?#@\\]*\.blogspot\.com(?::\d+)?(?:[\/?#]|$)/i.test(url)
  );
}

/** Path-prefix rules on www.google.com (and country TLDs). */
const GOOGLE_PATH_SERVICES = [
  "maps",
  "finance",
  "travel/flights",
  "travel",
  "flights",
  "shopping",
  "books",
  "scholar",
  "sheets",
  "spreadsheets",
  "alerts",
  "advanced_search",
];

function isGooglePathServiceUrl(url) {
  return GOOGLE_PATH_SERVICES.some((segment) => {
    const seg = segment.replace(/\//g, "\\/");
    return new RegExp(
      `^https?:\\/\\/(www\\.)?google\\.co(?:m|\\.[a-z]{2,3})\\/${seg}(?:\\/|\\?|#|$)`,
      "i"
    ).test(url);
  });
}

const GOOGLE_SERVICE_LABELS =
  "mail|drive|calendar|meet|docs|admin|photos|translate|keep|hangouts|chat|workspace|maps|news|ads|ediscovery|jamboard|earth|podcasts|classroom|business|myaccount|adsense|adwords|cloud|analytics|firebase|play|voice|tagmanager|duo|datastudio|lookerstudio|optimize|merchants|finance|colab\\.research|contacts|script|messages|search|stadia|developers|one|chrome|books|sites|groups|blogger|gemini|notebooklm|looker|forms|slides|pay|lens|aistudio|scholar";

function isGoogleServiceUrl(url) {
  return (
    isGoogleSubdomain(GOOGLE_SERVICE_LABELS, url) ||
    isGooglePathServiceUrl(url) ||
    isYouTubeUrl(url) ||
    isBloggerUrl(url)
  );
}

function isAnyGoogleUrl(url) {
  return (
    new RegExp(`^https?:\\/\\/(?:[^\\/?#@\\\\]*\\.)?${GOOGLE_HOST_END}`, "i").test(url) ||
    /^https?:\/\/(www\.)?youtube\.com(?::\d+)?(?:[\/?#]|$)/i.test(url) ||
    /^https?:\/\/(www\.)?blogger\.com(?::\d+)?(?:[\/?#]|$)/i.test(url)
  );
}

function convertToRedirectUrl(originalUrl, accountId) {
  const url = new URL(originalUrl);
  if (/youtube\.com|youtu\.be/i.test(url.hostname)) return convertAuthUserUrl(url, accountId);
  if (/blogger\.com|blogspot\.com/i.test(url.hostname)) return convertAuthUserUrl(url, accountId);
  return convertAuthUserUrl(url, accountId);
}

function escapeForRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
}

function convertAuthUserUrl(url, accountId) {
  const originalHref = url.href;
  const params = new URLSearchParams(url.search);
  // Only the path carries the account marker; /u/N in the query or the hash belongs to the page.
  const uMatch = url.pathname.match(/\/u\/(\d+)(?=\/|$)/i);

  if (accountId === 0) {
    const hadAuth = params.has("authuser");
    const hadUPath = Boolean(uMatch);
    params.delete("authuser");
    if (!hadAuth && !hadUPath) return null;
    if (hadAuth) url.search = params.toString();
    if (hadUPath) url.pathname = url.pathname.replace(/\/u\/\d+(?:\/|$)/i, "/");
    const out = url.toString();
    if (out === originalHref) return null;
    return out;
  }

  if (`${params.get("authuser")}` === `${accountId}`) return null;
  if (uMatch && uMatch[1] && `${uMatch[1]}` === `${accountId}`) return null;
  params.delete("authuser");
  params.set("authuser", accountId);
  url.search = params.toString();
  return url.toString();
}

function redirectCurrentTab(accountId) {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    if (tabs && tabs[0] && isGoogleServiceUrl(tabs[0].url)) {
      const url = convertToRedirectUrl(tabs[0].url, accountId);
      if (url) chrome.tabs.update(tabs[0].id, { url });
    }
  });
}

/** True when url belongs to a built-in Google service rule (not custom patterns). */
function urlMatchesServiceRule(serviceName, url) {
  const name = serviceName?.toLowerCase();
  if (!name) return false;

  if (name === "youtube") {
    return isYouTubeUrl(url);
  }
  if (name === "blogger") {
    return isBloggerUrl(url);
  }
  if (name === "search") {
    return /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/?(\?|$|#|\/search|\/webhp)/i.test(url);
  }
  if (name === "maps") {
    return (
      /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/maps/i.test(url) ||
      isGoogleSubdomain("maps", url)
    );
  }
  if (name === "scholar") {
    return (
      isGoogleSubdomain("scholar", url) ||
      /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/scholar/i.test(url)
    );
  }
  if (name === "sheets") {
    return (
      /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/(?:sheets|spreadsheets)/i.test(url) ||
      /^https?:\/\/docs\.google\.com\/spreadsheets/i.test(url)
    );
  }
  if (name === "finance") {
    return /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/finance/i.test(url);
  }
  if (name === "flights") {
    return /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/(?:travel\/flights|flights)/i.test(url);
  }
  if (name === "travel") {
    return (
      /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/travel/i.test(url) &&
      !/\/travel\/flights/i.test(url)
    );
  }
  if (name === "shopping") {
    return /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/shopping/i.test(url);
  }
  if (name === "books") {
    return (
      /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/books/i.test(url) ||
      isGoogleSubdomain("books", url)
    );
  }
  if (name === "slides") {
    return (
      /^https?:\/\/docs\.google\.com\/presentation/i.test(url) ||
      isGoogleSubdomain("slides", url)
    );
  }
  if (name === "forms") {
    return (
      /^https?:\/\/docs\.google\.com\/forms/i.test(url) ||
      isGoogleSubdomain("forms", url)
    );
  }
  if (name === "datastudio" || name === "lookerstudio") {
    return isGoogleSubdomain("datastudio|lookerstudio", url);
  }
  if (name === "cloud") {
    return /^https?:\/\/console\.cloud\.google\.com/i.test(url);
  }
  if (name === "adwords" || name === "ads") {
    return isGoogleSubdomain("ads|adwords", url);
  }
  if (name === "pay") {
    return isGoogleSubdomain("pay", url);
  }
  if (name === "lens") {
    return isGoogleSubdomain("lens", url);
  }
  if (name === "alerts") {
    return /^https?:\/\/(www\.)?google\.co(m|\.[a-z]{2,3})\/alerts/i.test(url);
  }
  if (name === "aistudio") {
    return isGoogleSubdomain("aistudio", url);
  }
  if (name === "searchconsole") {
    return isGoogleSubdomain("search", url) && /(?:search-console|webmasters)/i.test(url);
  }

  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return isGoogleSubdomain(escaped, url);
}

/** Legacy serviceUrl → canonical catalogue url (for imports + display). */
const LEGACY_SERVICE_URL_CANONICAL = {
  "maps.google.com": "google.com/maps",
  "finance.google.com": "google.com/finance",
  "shopping.google.com": "google.com/shopping",
  "books.google.com": "google.com/books",
  "datastudio.google.com": "lookerstudio.google.com",
  "adwords.google.com": "ads.google.com",
};

function canonicalServiceUrl(serviceUrl) {
  if (!serviceUrl) return serviceUrl;
  const key = serviceUrl.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
  return LEGACY_SERVICE_URL_CANONICAL[key] ?? serviceUrl;
}

function ruleDedupeKey(rule) {
  if (rule.isCustom) return `custom:${rule.serviceUrl || rule.pattern || ""}`;
  const name = (rule.serviceName || "").toLowerCase();
  if (name) return `name:${name}`;
  return `url:${canonicalServiceUrl(rule.serviceUrl || "").toLowerCase()}`;
}

/** Specificity score — higher wins when multiple rules match the same URL. */
function ruleMatchScore(rule, url) {
  if (!urlMatchesRule(rule, url)) return -1;
  if (rule.isCustom) return 100;

  const name = rule.serviceName?.toLowerCase();
  if (!name) return 20;

  if (name === "search") return 10;
  if (name === "flights" && /\/(?:travel\/flights|flights)/i.test(url)) return 85;
  if (name === "travel" && /\/travel/i.test(url)) return 75;
  if (name === "docs" && /docs\.google\.com\/(document|spreadsheets|presentation|forms)/i.test(url)) {
    return 88;
  }
  if (name === "sheets" && /docs\.google\.com\/spreadsheets/i.test(url)) return 95;
  if (name === "slides" && /docs\.google\.com\/presentation/i.test(url)) return 95;
  if (name === "forms" && /docs\.google\.com\/forms/i.test(url)) return 95;
  if (
    ["maps", "finance", "scholar", "sheets", "shopping", "books", "flights", "travel", "alerts"].includes(
      name
    )
  ) {
    return 80;
  }
  if (name === "cloud" && /console\.cloud\.google\.com/i.test(url)) return 85;
  if ((name === "datastudio" || name === "lookerstudio") && /lookerstudio\.google/i.test(url)) {
    return 85;
  }
  return 50;
}
/** Match imported rule.serviceUrl (legacy catalogue strings). */
function urlMatchesServiceUrlField(serviceUrl, url) {
  if (!serviceUrl) return false;
  const su = serviceUrl.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");

  if (su === "google.com") return urlMatchesServiceRule("search", url);

  const legacyName = {
    "maps.google.com": "maps",
    "finance.google.com": "finance",
    "shopping.google.com": "shopping",
    "books.google.com": "books",
    "scholar.google.com": "scholar",
    "datastudio.google.com": "datastudio",
    "lookerstudio.google.com": "lookerstudio",
  };
  if (legacyName[su]) return urlMatchesServiceRule(legacyName[su], url);

  if (su.includes("/")) {
    const pathPart = su.split("/").slice(1).join("/");
    if (pathPart === "maps") return urlMatchesServiceRule("maps", url);
    if (pathPart === "sheets" || pathPart === "spreadsheets") {
      return urlMatchesServiceRule("sheets", url);
    }
    if (pathPart === "scholar") return urlMatchesServiceRule("scholar", url);
    if (pathPart === "finance") return urlMatchesServiceRule("finance", url);
    if (pathPart === "shopping") return urlMatchesServiceRule("shopping", url);
    if (pathPart === "books") return urlMatchesServiceRule("books", url);
    if (pathPart === "travel/flights" || pathPart === "flights") {
      return urlMatchesServiceRule("flights", url);
    }
    if (pathPart === "travel") return urlMatchesServiceRule("travel", url);
    if (pathPart === "alerts") return urlMatchesServiceRule("alerts", url);
    return new RegExp(
      `^https?:\\/\\/(?:www\\.)?google\\.co(?:m(?:\\.[a-z]{2})?|\\.[a-z]{2,3})\\/${escapeForRegExp(pathPart)}`,
      "i"
    ).test(url);
  }

  try {
    const host = su.split("/")[0];
    const u = new URL(url);
    const urlHost = u.hostname.replace(/^www\./, "");
    return urlHost === host || urlHost.endsWith("." + host);
  } catch {
    return false;
  }
}

function urlMatchesRule(rule, url) {
  if (rule.isCustom && rule.pattern) {
    try {
      return new RegExp(rule.pattern, "i").test(url);
    } catch {
      return false;
    }
  }
  if (urlMatchesServiceRule(rule.serviceName, url)) return true;
  return urlMatchesServiceUrlField(rule.serviceUrl, url);
}

/** The rule that decides this address, or null when the profile's default account does. */
function getRuleForUrl(url, rules) {
  let bestScore = -1;
  let best = null;
  for (const rule of rules ?? []) {
    if (typeof rule.accountId !== "number") continue;
    const score = ruleMatchScore(rule, url);
    if (score > bestScore) {
      bestScore = score;
      best = rule;
    }
  }
  return best;
}

function getAccountForUrl(url, rules, fallbackAccount) {
  return getRuleForUrl(url, rules)?.accountId ?? fallbackAccount;
}

function sameEmail(a, b) {
  return typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();
}

/**
 * Google numbers accounts by sign-in order. After a sign-out, number 1 can be another person's or
 * another role's account, so a stored number is only good while its e-mail still sits there.
 */
function slotHoldsAccount(accounts, accountIndex, email) {
  if (!email || !Array.isArray(accounts) || !accounts.length) return true;
  const acc = getAccountByIndex(accounts, accountIndex);
  return !acc?.email || sameEmail(acc.email, email);
}

/** Auth flows and telemetry — never inject authuser here. */
function shouldIgnoreRedirectUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname;
    if (
      host.startsWith("accounts.") ||
      host.startsWith("ogs.") ||
      host.startsWith("apis.") ||
      host.startsWith("clients1.") ||
      host.includes("googleusercontent.com")
    ) {
      return true;
    }
    const path = u.pathname;
    if (
      path.startsWith("/signin") ||
      path.startsWith("/ServiceLogin") ||
      path.startsWith("/Logout") ||
      path.startsWith("/gen_204") ||
      path.startsWith("/_/") ||
      path.includes("/widget/")
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function getAccountByIndex(accounts, accountIndex) {
  if (!Array.isArray(accounts)) return null;
  return accounts.find((a) => a.index === accountIndex) ?? null;
}

// ─── Google ListAccounts (must run with session cookies on a Google tab) ─────

const LIST_ACCOUNTS_URLS = [
  "https://accounts.google.com/ListAccounts?gpsia=1&source=ogb&mo=1&listPages=0&origin=https://www.google.com",
  "https://accounts.google.com/ListAccounts?listPages=0&origin=https://www.google.com",
];

function decodeListAccountsPayload(str) {
  return str
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, p) => String.fromCharCode(parseInt(p, 16)))
    .replace(/\\\//g, "/")
    .replace(/\\n/g, "\n")
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"');
}

/** Parse HTML/text body from ListAccounts (postMessage or legacy script tag). */
function parseListAccountsResponse(rawText) {
  if (!rawText || typeof rawText !== "string") return null;

  const postMessageMatch = rawText.match(/postMessage\s*\(\s*['"](.*?)['"]\s*,/s);
  if (postMessageMatch) {
    try {
      return JSON.parse(decodeListAccountsPayload(postMessageMatch[1]));
    } catch {
      return null;
    }
  }

  const scriptMatch = rawText.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
  if (scriptMatch) {
    const dataStr = scriptMatch[1].split("'")[1];
    if (dataStr) {
      try {
        return JSON.parse(decodeListAccountsPayload(dataStr));
      } catch {
        return null;
      }
    }
  }

  return null;
}

function mapAccountRow(info, arrayIndex) {
  if (!Array.isArray(info)) return null;

  let email = typeof info[3] === "string" ? info[3] : "";
  if (!email.includes("@")) {
    const found = info.find((f) => typeof f === "string" && f.includes("@"));
    if (found) email = found;
  }
  if (!email) return null;

  // authuser=N in Google URLs is the account's position in ListAccounts order, not field [7].
  const index = arrayIndex;

  const name = (typeof info[2] === "string" && info[2]) || email.split("@")[0];

  return {
    index,
    name,
    email,
    profileUrl: typeof info[4] === "string" ? info[4] : "",
    isLoggedIn: info.length >= 10,
  };
}

/** Build extension account list from parsed ListAccounts payload. */
function accountsFromListAccountsPayload(parsed) {
  if (!parsed || !Array.isArray(parsed[1])) return [];
  const rows = parsed[1];
  const accounts = [];
  for (let i = 0; i < rows.length; i++) {
    const acc = mapAccountRow(rows[i], i);
    if (acc) accounts.push(acc);
  }
  accounts.sort((a, b) => a.index - b.index);
  return accounts;
}

function accountsFromListAccountsText(rawText) {
  return accountsFromListAccountsPayload(parseListAccountsResponse(rawText));
}

/** Code injected into a Google tab to fetch ListAccounts with session cookies. */
function buildListAccountsInjectCode() {
  return `(async function() {
  const urls = ${JSON.stringify(LIST_ACCOUNTS_URLS)};
  for (const u of urls) {
    try {
      const r = await fetch(u, { credentials: "include" });
      const text = await r.text();
      if (text && text.indexOf("gaia") >= 0) return text;
    } catch (e) {}
  }
  return null;
})()`;
}

function isAccountLoggedIn(accounts, accountIndex) {
  if (accountIndex === 0) return true;
  const acc = getAccountByIndex(accounts, accountIndex);
  if (!acc) return true;
  if (acc.isLoggedIn === false) return false;
  return true;
}

function currentAccountFromUrl(url) {
  try {
    const u = new URL(url);
    const auth = u.searchParams.get("authuser");
    if (auth !== null && auth !== "") return parseInt(auth, 10) || 0;
    const m = u.pathname.match(/\/u\/(\d+)/);
    if (m) return parseInt(m[1], 10) || 0;
  } catch {}
  return null;
}

/** Shared redirect decision for webRequest + tab updates. */
function resolveRedirectForUrl(url, settings, profiles, activeProfileId, accounts) {
  if (!url || typeof url !== "string") return null;
  if (shouldIgnoreRedirectUrl(url)) return null;
  if (url.includes("docs.google") && url.includes("/create")) return null;

  const prof = getActiveProfile(profiles, activeProfileId);
  if (!prof) return null;
  const defProf = getDefaultProfile(profiles);
  const resolvedRules = resolveRules(prof, defProf);

  const matchesService =
    isGoogleServiceUrl(url) ||
    resolvedRules.some((rule) => rule.isCustom && urlMatchesRule(rule, url));
  if (!matchesService) return null;

  let evalUrl = url;
  if (settings.enforceOnPrecachedUrls) {
    try {
      const u = new URL(url);
      u.pathname = u.pathname.replace(/\/u\/\d+\/?/i, "/");
      u.searchParams.delete("authuser");
      evalUrl = u.toString();
    } catch {}
  } else {
    if (/authuser/i.test(url)) return null;
    if (/\/u\/\d+/i.test(url)) return null;
  }

  const rule = getRuleForUrl(evalUrl, resolvedRules);
  const accountId = rule?.accountId ?? prof.defaultAccount;
  const accountEmail = rule ? rule.accountEmail : prof.defaultAccountEmail;
  if (!slotHoldsAccount(accounts, accountId, accountEmail)) return null;

  if (settings.enforceOnPrecachedUrls) {
    const current = currentAccountFromUrl(url);
    if (current !== null && current === accountId) return null;
    // Google often omits authuser=0; treat bare maps URL as already on default account.
    if (current === null && accountId === 0) return null;
  }

  const redirectUrl = convertToRedirectUrl(url, accountId);
  if (!redirectUrl) return null;
  if (!isAccountLoggedIn(accounts, accountId)) return null;

  return { redirectUrl, accountId };
}

/** Normalize legacy catalogue URLs in stored rules. */
function normalizeProfileServiceUrls(profiles) {
  if (!Array.isArray(profiles)) return false;
  let changed = false;
  for (const profile of profiles) {
    for (const rule of profile.rules ?? []) {
      if (rule.serviceUrl && !rule.isCustom) {
        const canon = canonicalServiceUrl(rule.serviceUrl);
        if (canon !== rule.serviceUrl) {
          rule.serviceUrl = canon;
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** After import or account list refresh, align accountId with accountEmail. */
function rebindRuleAccountIds(profiles, accounts) {
  let changed = normalizeProfileServiceUrls(profiles);
  if (!Array.isArray(profiles) || !Array.isArray(accounts) || !accounts.length) {
    return changed;
  }
  for (const profile of profiles) {
    for (const rule of profile.rules ?? []) {
      if (!rule.accountEmail) continue;
      const acc = accounts.find((a) => sameEmail(a.email, rule.accountEmail));
      if (acc && acc.index !== rule.accountId) {
        rule.accountId = acc.index;
        changed = true;
      }
    }
    if (typeof profile.defaultAccount === "number") {
      if (profile.defaultAccountEmail) {
        const byEmail = accounts.find((a) => sameEmail(a.email, profile.defaultAccountEmail));
        if (byEmail && byEmail.index !== profile.defaultAccount) {
          profile.defaultAccount = byEmail.index;
          changed = true;
        }
      }
    }
  }
  return changed;
}

// ─── Service catalogue ───────────────────────────────────────────────────────

function allSupportedGoogleServices() {
  return [
    { name: "YouTube",        title: "YouTube",          url: "youtube.com",                      img: "./images/logos/youtube.png",     category: "media" },
    { name: "Calendar",       title: "Calendar",         url: "calendar.google.com",              img: "./images/logos/calendar.png",    category: "productivity" },
    { name: "Drive",          title: "Drive",            url: "drive.google.com",                 img: "./images/logos/drive.png",       category: "productivity" },
    { name: "Maps",           title: "Maps",             url: "google.com/maps",                  img: "./images/logos/maps.png",        category: "utilities" },
    { name: "Meet",           title: "Meet",             url: "meet.google.com",                  img: "./images/logos/meet.png",        category: "communication" },
    { name: "Mail",           title: "Gmail",            url: "mail.google.com",                  img: "./images/logos/mail.png",        category: "communication" },
    { name: "Docs",           title: "Docs",             url: "docs.google.com",                  img: "./images/logos/docs.png",        category: "productivity" },
    { name: "Sheets",         title: "Sheets",           url: "google.com/sheets",                img: "./images/logos/docs.png",        category: "productivity" },
    { name: "Admin",          title: "Admin",            url: "admin.google.com",                 img: "./images/logos/admin.png",       category: "admin" },
    { name: "Photos",         title: "Photos",           url: "photos.google.com",                img: "./images/logos/photos.png",      category: "media" },
    { name: "Translate",      title: "Translate",        url: "translate.google.com",             img: "./images/logos/translate.png",   category: "utilities" },
    { name: "Keep",           title: "Keep",             url: "keep.google.com",                  img: "./images/logos/keep.png",        category: "productivity" },
    { name: "Chat",           title: "Chat",             url: "chat.google.com",                  img: "./images/logos/chat.png",        category: "communication" },
    { name: "Gemini",         title: "Gemini (AI)",      url: "gemini.google.com",                img: "./images/logos/google.png",      category: "utilities" },
    { name: "NotebookLM",     title: "NotebookLM",       url: "notebooklm.google.com",            img: "./images/logos/google.png",      category: "productivity" },
    { name: "AIStudio",       title: "AI Studio",        url: "aistudio.google.com",              img: "./images/logos/google.png",      category: "developer" },
    { name: "Search",         title: "Google Search",    url: "google.com",                       img: "./images/logos/search.png",      category: "utilities" },
    { name: "Shopping",       title: "Shopping",         url: "google.com/shopping",              img: "./images/logos/google.png",      category: "utilities" },
    { name: "Scholar",        title: "Scholar",          url: "scholar.google.com",               img: "./images/logos/google.png",      category: "utilities" },
    { name: "Slides",         title: "Slides",           url: "docs.google.com/presentation",     img: "./images/logos/docs.png",        category: "productivity" },
    { name: "Forms",          title: "Forms",            url: "docs.google.com/forms",            img: "./images/logos/docs.png",        category: "productivity" },
    { name: "News",           title: "News",             url: "news.google.com",                  img: "./images/logos/news.png",        category: "media" },
    { name: "Ads",            title: "Ads",              url: "ads.google.com",                   img: "./images/logos/ads.png",         category: "marketing" },
    { name: "Ediscovery",     title: "Ediscovery (Vault)",url: "ediscovery.google.com",           img: "./images/logos/ediscovery.png",  category: "admin" },
    { name: "Earth",          title: "Earth",            url: "earth.google.com",                 img: "./images/logos/earth.png",       category: "utilities" },
    { name: "Podcasts",       title: "Podcasts",         url: "podcasts.google.com",              img: "./images/logos/podcasts.png",    category: "media" },
    { name: "Classroom",      title: "Classroom",        url: "classroom.google.com",             img: "./images/logos/classroom.png",   category: "productivity" },
    { name: "Business",       title: "Business Profile", url: "business.google.com",              img: "./images/logos/business.png",    category: "marketing" },
    { name: "MyAccount",      title: "My Account",       url: "myaccount.google.com",             img: "./images/logos/google.png",      category: "admin" },
    { name: "Adsense",        title: "AdSense",          url: "adsense.google.com",               img: "./images/logos/adsense.png",     category: "marketing" },
    { name: "Adwords",        title: "Google Ads",       url: "ads.google.com",                   img: "./images/logos/ads.png",         category: "marketing" },
    { name: "Cloud",          title: "Cloud Console",    url: "console.cloud.google.com",         img: "./images/logos/cloud.png",       category: "developer" },
    { name: "Analytics",      title: "Analytics",        url: "analytics.google.com",             img: "./images/logos/analytics.png",   category: "marketing" },
    { name: "Firebase",       title: "Firebase Console", url: "console.firebase.google.com",      img: "./images/logos/firebase.png",    category: "developer" },
    { name: "Play",           title: "Google Play",      url: "play.google.com",                  img: "./images/logos/play.png",        category: "media" },
    { name: "Voice",          title: "Voice",            url: "voice.google.com",                 img: "./images/logos/voice.png",       category: "communication" },
    { name: "TagManager",     title: "Tag Manager",      url: "tagmanager.google.com",            img: "./images/logos/tagmanager.png",  category: "marketing" },
    { name: "DataStudio",     title: "Looker Studio",    url: "lookerstudio.google.com",          img: "./images/logos/datastudio.png",  category: "marketing" },
    { name: "LookerStudio",   title: "Looker Studio",    url: "lookerstudio.google.com",          img: "./images/logos/datastudio.png",  category: "marketing" },
    { name: "Merchants",      title: "Merchant Center",  url: "merchants.google.com",             img: "./images/logos/merchants.png",   category: "marketing" },
    { name: "Finance",        title: "Finance",          url: "google.com/finance",               img: "./images/logos/finance.png",     category: "utilities" },
    { name: "Collab",         title: "Colab",            url: "colab.research.google.com",        img: "./images/logos/google.png",      category: "developer" },
    { name: "Contacts",       title: "Contacts",         url: "contacts.google.com",              img: "./images/logos/contacts.png",    category: "communication" },
    { name: "Script",         title: "Apps Script",      url: "script.google.com",                img: "./images/logos/script.png",      category: "developer" },
    { name: "Messages",       title: "Messages",         url: "messages.google.com",              img: "./images/logos/messages.png",    category: "communication" },
    { name: "SearchConsole",  title: "Search Console",   url: "search.google.com",                img: "./images/logos/search.png",      category: "developer" },
    { name: "Developers",     title: "Developers",       url: "developers.google.com",            img: "./images/logos/developers.png",  category: "developer" },
    { name: "One",            title: "Google One",       url: "one.google.com",                   img: "./images/logos/one.png",         category: "utilities" },
    { name: "ChromeWebStore", title: "Chrome Web Store", url: "chrome.google.com",                img: "./images/logos/chrome.png",      category: "utilities" },
    { name: "Sites",          title: "Sites",            url: "sites.google.com",                 img: "./images/logos/sites.png",       category: "productivity" },
    { name: "Groups",         title: "Groups",           url: "groups.google.com",                img: "./images/logos/groups.png",      category: "communication" },
    { name: "Blogger",        title: "Blogger",          url: "blogger.com",                      img: "./images/logos/google.png",      category: "media" },
    { name: "Workspace",      title: "Workspace",        url: "workspace.google.com",             img: "./images/logos/google.png",      category: "admin" },
    { name: "Hangouts",       title: "Hangouts",         url: "hangouts.google.com",              img: "./images/logos/hangouts.png",    category: "communication" },
    { name: "Jamboard",       title: "Jamboard",         url: "jamboard.google.com",              img: "./images/logos/jamboard.png",    category: "productivity" },
    { name: "Duo",            title: "Duo",              url: "duo.google.com",                   img: "./images/logos/duo.png",         category: "communication" },
    { name: "Stadia",         title: "Stadia",           url: "stadia.google.com",                img: "./images/logos/stadia.png",      category: "media" },
    { name: "Optimize",       title: "Optimize",         url: "optimize.google.com",              img: "./images/logos/optimize.png",    category: "marketing" },
    { name: "Books",          title: "Books",            url: "google.com/books",                 img: "./images/logos/google.png",      category: "media" },
    { name: "Flights",        title: "Flights",          url: "google.com/travel/flights",        img: "./images/logos/google.png",      category: "utilities" },
    { name: "Travel",         title: "Travel",           url: "google.com/travel",                img: "./images/logos/google.png",      category: "utilities" },
    { name: "Looker",         title: "Looker",           url: "looker.google.com",                img: "./images/logos/google.png",      category: "developer" },
    { name: "Pay",            title: "Google Pay",       url: "pay.google.com",                   img: "./images/logos/google.png",      category: "utilities" },
    { name: "Lens",           title: "Google Lens",    url: "lens.google.com",                  img: "./images/logos/google.png",      category: "utilities" },
    { name: "Alerts",         title: "Google Alerts",  url: "google.com/alerts",                img: "./images/logos/google.png",      category: "utilities" },
  ];
}

// ─── Profile helpers ─────────────────────────────────────────────────────────

const DEFAULT_PROFILE_ID = "default";

const PROFILE_COLORS = [
  "#d66d58", "#4a90d9", "#5cb85c", "#9b59b6",
  "#e67e22", "#1abc9c", "#e91e63", "#607d8b",
];

function makeProfile(name, color, overrides = {}) {
  return {
    id: crypto.randomUUID(),
    name,
    color: color ?? PROFILE_COLORS[0],
    defaultAccount: 0,
    rules: [],
    customServices: [],
    ...overrides,
  };
}

function makeDefaultProfile() {
  return {
    id: DEFAULT_PROFILE_ID,
    name: "Default",
    color: "#8b8792",
    defaultAccount: 0,
    rules: [],
    customServices: [],
  };
}

// Resolve rules for a profile with inheritance from Default.
// Returns merged rule list: profile rules take precedence over default rules
// for the same serviceUrl.
function resolveRules(profile, defaultProfile) {
  if (!defaultProfile || profile.id === DEFAULT_PROFILE_ID) return profile.rules ?? [];
  const profileKeys = new Set((profile.rules ?? []).map(ruleDedupeKey));
  const inherited = (defaultProfile.rules ?? [])
    .filter((r) => !profileKeys.has(ruleDedupeKey(r)))
    .map((r) => ({ ...r, _inherited: true }));
  return [...(profile.rules ?? []), ...inherited];
}

// ─── Storage ─────────────────────────────────────────────────────────────────

class SyncStorage {
  /** callback(error): null when the values were written, else the browser's message. */
  static store(obj, callback) {
    chrome.storage.sync.set(obj, () => {
      const error = chrome.runtime.lastError?.message ?? null;
      if (error) console.error("BEDAG: settings were not saved:", error);
      callback?.(error);
    });
  }
  // A failed read hands over undefined and the callers stop there. Do not turn it into {}:
  // that reads as "no profiles yet" and the migration step would write an empty set over them.
  static get(key, callback) {
    chrome.storage.sync.get(key, callback);
  }
}

// Load profiles + activeProfileId; guarantee Default always exists.
function loadProfiles(callback) {
  SyncStorage.get(["profiles", "activeProfileId", "accounts"], (data) => {
    // Older versions stored an imported file unchecked; an entry that is no profile would stop every start.
    let profiles = (data.profiles ?? []).filter((p) => p && typeof p === "object");
    let activeProfileId = data.activeProfileId ?? DEFAULT_PROFILE_ID;

    if (!profiles.find(p => p.id === DEFAULT_PROFILE_ID)) {
      profiles = [makeDefaultProfile(), ...profiles];
    }
    if (!profiles.find(p => p.id === activeProfileId)) {
      activeProfileId = DEFAULT_PROFILE_ID;
    }

    callback({
      profiles,
      activeProfileId,
      accounts: data.accounts ?? [],
    });
  });
}

function saveProfiles(profiles, callback) {
  SyncStorage.store({ profiles }, callback);
}

function getActiveProfile(profiles, activeProfileId) {
  return profiles.find(p => p.id === activeProfileId) ?? profiles[0];
}

function getDefaultProfile(profiles) {
  return profiles.find(p => p.id === DEFAULT_PROFILE_ID);
}

// ─── Global settings (independent of profiles) ───────────────────────────────

const DEFAULT_SETTINGS = {
  enforceOnPrecachedUrls: true,
  profileSwitchRedirect: "ask", // "ask" | "always" | "never"
};

function loadSettings(callback) {
  SyncStorage.get("settings", (data) => {
    callback({ ...DEFAULT_SETTINGS, ...(data.settings ?? {}) });
  });
}

function saveSettings(settings, callback) {
  SyncStorage.store({ settings }, callback);
}

// ─── Import normalization (v2 profiles export or legacy v1.14) ─────────────

/** Firefox stores at most 8 KB per item, so no rule the add-on could save itself is longer. */
const MAX_PATTERN_LENGTH = 8192;

/** Custom patterns are "contains this text": letters, digits and escaped punctuation only. */
function isPlainTextPattern(pattern) {
  return (
    typeof pattern === "string" &&
    pattern.length > 0 &&
    pattern.length <= MAX_PATTERN_LENGTH &&
    /^(?:[^.*+?^${}()|[\]\\]|\\[.*+?^${}()|[\]\\\/])+$/.test(pattern)
  );
}

function isAccountNumber(n) {
  return Number.isInteger(n) && n >= 0;
}

function checkImportedRule(rule, where) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) return { error: `${where} is not a rule` };
  for (const key of ["serviceName", "serviceTitle", "serviceUrl", "accountEmail", "pattern"]) {
    if (rule[key] != null && typeof rule[key] !== "string") return { error: `${where}: ${key} is not text` };
  }
  if (!rule.serviceName && !rule.serviceUrl) return { error: `${where} names no service` };
  if (rule.accountId != null && !isAccountNumber(rule.accountId)) {
    return { error: `${where}: accountId must be 0, 1, 2, ...` };
  }
  if (rule.pattern != null && !isPlainTextPattern(rule.pattern)) {
    return { error: `${where}: the pattern must be plain text (no wildcards)` };
  }
  const clean = { ...rule };
  // Pictures come from the add-on itself; an address here would be loaded each time the popup opens.
  if (!/^(?:\.\/)?images\/[\w\/-]+\.(?:png|svg)$/.test(rule.serviceImg ?? "")) delete clean.serviceImg;
  return { rule: clean };
}

/** Returns { profiles } fit to store, or { error } and nothing is stored. */
function checkImportedProfiles(profiles) {
  const seen = new Set();
  const out = [];
  for (const [i, p] of profiles.entries()) {
    const where = `Profile ${i + 1}`;
    if (!p || typeof p !== "object" || Array.isArray(p)) return { error: `${where} is not a profile` };
    if (typeof p.id !== "string" || !p.id) return { error: `${where} has no id` };
    if (seen.has(p.id)) return { error: `${where} repeats the id of another profile` };
    seen.add(p.id);
    if (p.name != null && typeof p.name !== "string") return { error: `${where}: name is not text` };
    if (p.defaultAccount != null && !isAccountNumber(p.defaultAccount)) {
      return { error: `${where}: defaultAccount must be 0, 1, 2, ...` };
    }
    if (p.rules != null && !Array.isArray(p.rules)) return { error: `${where}: rules is not a list` };
    const rules = [];
    for (const [j, r] of (p.rules ?? []).entries()) {
      const checked = checkImportedRule(r, `${where}, rule ${j + 1}`);
      if (checked.error) return checked;
      rules.push(checked.rule);
    }
    for (const cs of Array.isArray(p.customServices) ? p.customServices : []) {
      if (cs?.pattern != null && !isPlainTextPattern(cs.pattern)) {
        return { error: `${where}: a custom service pattern must be plain text (no wildcards)` };
      }
    }
    out.push({
      ...p,
      name: p.name || (p.id === DEFAULT_PROFILE_ID ? "Default" : where),
      color: /^#[0-9a-f]{3,8}$/i.test(p.color ?? "") ? p.color : PROFILE_COLORS[i % PROFILE_COLORS.length],
      defaultAccount: p.defaultAccount ?? 0,
      rules,
      customServices: Array.isArray(p.customServices) ? p.customServices.filter((c) => c && typeof c === "object") : [],
    });
  }
  return { profiles: out };
}

/**
 * Accepts v2 export { profiles, activeProfileId } or legacy { rules, defaultAccount }.
 * Returns normalized v2 payload or { error: string }.
 */
function normalizeImportPayload(data) {
  if (!data || typeof data !== "object") {
    return { error: "Invalid settings file" };
  }

  if (Array.isArray(data.profiles)) {
    if (!data.profiles.length) return { error: "The file holds no profiles" };
    const checked = checkImportedProfiles(data.profiles);
    if (checked.error) return checked;
    return {
      profiles: checked.profiles,
      activeProfileId: typeof data.activeProfileId === "string" ? data.activeProfileId : DEFAULT_PROFILE_ID,
    };
  }

  if (Array.isArray(data.rules)) {
    const legacy = makeDefaultProfile();
    legacy.rules = data.rules;
    if (typeof data.defaultAccount === "number") {
      legacy.defaultAccount = data.defaultAccount;
    }
    if (Array.isArray(data.customServices)) {
      legacy.customServices = data.customServices;
    }
    const checked = checkImportedProfiles([legacy]);
    if (checked.error) return checked;
    for (const rule of checked.profiles[0].rules) {
      if (!rule.isCustom) rule.serviceUrl = canonicalServiceUrl(rule.serviceUrl);
    }
    return {
      profiles: checked.profiles,
      activeProfileId: DEFAULT_PROFILE_ID,
    };
  }

  return { error: "Unrecognized format: need profiles[] or legacy rules[]" };
}

function isOfficialDefaultGoogleAccountExtension(ext, runtimeId) {
  if (!ext || ext.id === runtimeId) return false;
  return ext.id === OFFICIAL_AMO_EXTENSION_ID;
}

// ─── Auto-migrate legacy JSON shape (rules at sync root after import) ─────────

function shouldMigrateLegacyStorage(data) {
  if (!Array.isArray(data.rules) || data.rules.length === 0) return false;
  if (!data.profiles || data.profiles.length === 0) return true;
  const def =
    data.profiles.find((p) => p.id === DEFAULT_PROFILE_ID) ?? data.profiles[0];
  return !def?.rules?.length;
}

/** Inspect sync storage to explain empty popup / failed import. */
function getStorageDiagnostics(data) {
  const profiles = data.profiles ?? [];
  const def =
    profiles.find((p) => p.id === DEFAULT_PROFILE_ID) ?? profiles[0];
  const rootRules = Array.isArray(data.rules) ? data.rules.length : 0;
  const profileRules = (def?.rules ?? []).length;
  const totalProfileRules = profiles.reduce(
    (n, p) => n + (p.rules?.length ?? 0),
    0
  );

  return {
    hasProfiles: profiles.length > 0,
    profileCount: profiles.length,
    rootRuleCount: rootRules,
    defaultProfileRuleCount: profileRules,
    totalProfileRuleCount: totalProfileRules,
    hasLegacyRulesAtRoot: rootRules > 0,
    hasAccounts: Array.isArray(data.accounts) && data.accounts.length > 0,
    canAutoMigrate: shouldMigrateLegacyStorage(data),
    activeProfileId: data.activeProfileId ?? DEFAULT_PROFILE_ID,
  };
}

function mergeLegacyRulesIntoProfiles(data) {
  const legacyRules = (data.rules ?? []).map((rule) => ({
    ...rule,
    serviceUrl: rule.isCustom ? rule.serviceUrl : canonicalServiceUrl(rule.serviceUrl),
  }));

  let profiles = Array.isArray(data.profiles) ? [...data.profiles] : [];
  if (!profiles.find((p) => p.id === DEFAULT_PROFILE_ID)) {
    profiles = [makeDefaultProfile(), ...profiles];
  }

  profiles = profiles.map((p) => {
    if (p.id !== DEFAULT_PROFILE_ID) return p;
    return {
      ...p,
      rules: legacyRules,
      defaultAccount:
        typeof data.defaultAccount === "number" ? data.defaultAccount : p.defaultAccount ?? 0,
      customServices: Array.isArray(data.customServices)
        ? data.customServices
        : p.customServices ?? [],
    };
  });

  return profiles;
}

function migrateLegacyStorageIfNeeded(callback) {
  SyncStorage.get(
    ["rules", "defaultAccount", "customServices", "profiles", "activeProfileId", "accounts"],
    (data) => {
      if (!shouldMigrateLegacyStorage(data)) {
        if (!data.profiles || data.profiles.length === 0) {
          SyncStorage.store(
            {
              profiles: [makeDefaultProfile()],
              activeProfileId: data.activeProfileId ?? DEFAULT_PROFILE_ID,
            },
            () =>
              callback?.({
                migrated: false,
                ruleCount: 0,
                diagnostics: getStorageDiagnostics({
                  ...data,
                  profiles: [makeDefaultProfile()],
                }),
              })
          );
          return;
        }
        callback?.({
          migrated: false,
          ruleCount: 0,
          diagnostics: getStorageDiagnostics(data),
        });
        return;
      }

      const profiles = mergeLegacyRulesIntoProfiles(data);

      SyncStorage.store(
        {
          profiles,
          activeProfileId: data.activeProfileId ?? DEFAULT_PROFILE_ID,
        },
        (error) => {
          if (error) {
            callback?.({ migrated: false, ruleCount: 0, error, diagnostics: getStorageDiagnostics(data) });
            return;
          }
          SyncStorage.get("accounts", (acctData) => {
            if (rebindRuleAccountIds(profiles, acctData.accounts ?? [])) {
              SyncStorage.store({ profiles });
            }
            callback?.({
              migrated: true,
              ruleCount: data.rules.length,
              profileCount: profiles.length,
              diagnostics: getStorageDiagnostics({
                ...data,
                profiles,
              }),
            });
          });
        }
      );
    }
  );
}
