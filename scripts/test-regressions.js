// Regression checks for the redirect rules, the import check and the storage replies.
// Runs the shipped files in a sandbox: every browser call is a stub, nothing real is touched.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
let failed = 0;
function check(label, fn) {
  try {
    const got = fn();
    if (got !== true) throw new Error(`got ${JSON.stringify(got)}`);
  } catch (e) {
    failed++;
    console.error(`FAIL: ${label}: ${e.message}`);
  }
}
const eq = (a, b) => (JSON.stringify(a) === JSON.stringify(b) ? true : { got: a, want: b });

function sandbox(files, exportNames, start = {}) {
  const state = { store: { ...start }, failSet: false, calls: [], listeners: [] };
  const on = () => ({ addListener() {}, removeListener() {} });
  const chrome = {
    runtime: {
      id: "test", lastError: undefined, getManifest: () => ({ version: "0" }), onInstalled: on(),
      onMessage: { addListener: (f) => state.listeners.push(f) },
      sendMessage: (msg, cb) => state.calls.push(["message", msg, cb]),
    },
    storage: {
      onChanged: on(),
      sync: {
        get(key, cb) { cb({ ...state.store }); },
        set(obj, cb) {
          if (state.failSet) chrome.runtime.lastError = { message: "QuotaExceededError" };
          else Object.assign(state.store, JSON.parse(JSON.stringify(obj)));
          cb?.();
          chrome.runtime.lastError = undefined;
        },
      },
    },
    tabs: {
      onUpdated: on(), onCreated: on(), onRemoved: on(),
      query: (_q, cb) => cb(state.tabs ?? []),
      update: (id, change) => state.calls.push(["update", id, change.url]),
      create: () => {}, get: () => {}, executeScript: () => {}, remove: () => {},
    },
    webRequest: { onBeforeRequest: on() }, webNavigation: { onCommitted: on() }, commands: { onCommand: on() },
  };
  const ctx = {
    chrome, URL, URLSearchParams, crypto: globalThis.crypto, setTimeout, console: { error() {}, log() {} },
    fetch: () => new Promise(() => {}), window: { addEventListener() {} }, document: { getElementById: () => null },
  };
  vm.createContext(ctx);
  vm.runInContext(files.map(read).join("\n") + `\n;globalThis.api = { ${exportNames.join(", ")} };`, ctx);
  return { ctx, state, api: ctx.api };
}

const { api, ctx } = sandbox(["utils.js", "rules.js"], [
  "isGoogleServiceUrl", "isAnyGoogleUrl", "urlMatchesRule", "convertAuthUserUrl", "normalizeImportPayload",
  "resolveRedirectForUrl", "loadProfiles", "deleteRule", "addRuleToProfile", "allSupportedGoogleServices",
  "currentAccountFromUrl", "rebindRuleAccountIds",
]);

// ── Only Google's own hosts count as Google
const spoofs = [
  "https://evil.example/mail.google.com/", "https://mail.google.com.evil.example/", "https://evil.example/.google.com/",
  "https://google.com@evil.example/", "https://mail.google.com:80@evil.example/", "https://google.com.evil.example/",
  "https://youtube.com.evil.example/", "https://youtu.be.evil.example/", "https://blogger.com.evil.example/",
  "https://evil.example/x.blogspot.com/", "https://x.blogspot.com.evil.example/", "https://evil.example/#mail.google.com/",
  "https://evil.example\\.google.com/",
];
for (const url of spoofs) {
  check(`not a Google service: ${url}`, () => api.isGoogleServiceUrl(url) === false);
  check(`not Google: ${url}`, () => api.isAnyGoogleUrl(url) === false);
  for (const s of api.allSupportedGoogleServices()) {
    const rule = { serviceName: s.name, serviceUrl: s.url, accountId: 1 };
    check(`${s.name} rule does not match ${url}`, () => api.urlMatchesRule(rule, url) === false);
  }
}
check("a path rule is tied to Google's host", () =>
  api.urlMatchesRule({ serviceUrl: "google.com/evilpath", accountId: 1 }, "https://evil.example/google.com/evilpath") === false);
// ── and real ones still do
for (const url of [
  "https://mail.google.com/", "https://mail.google.com", "https://mail.google.com:443/mail/u/0/#inbox",
  "https://docs.google.com/document/d/1", "https://maps.google.co.uk/", "https://books.google.com.au/books?id=1",
  "https://colab.research.google.com/", "https://scholar.google.co.il/citations", "https://www.youtube.com/watch?v=1",
  "https://youtu.be/1", "https://www.blogger.com/", "https://x.blogspot.com/2020/", "http://www.google.com/maps",
]) check(`Google service: ${url}`, () => api.isGoogleServiceUrl(url) === true);
for (const url of ["https://google.com", "https://www.google.com/", "https://www.google.co.uk/?q=1", "https://accounts.google.com/x"])
  check(`Google: ${url}`, () => api.isAnyGoogleUrl(url) === true);
for (const s of api.allSupportedGoogleServices()) {
  if (s.name === "SearchConsole") continue;
  check(`${s.name} rule matches its own address`, () =>
    api.urlMatchesRule({ serviceName: s.name, serviceUrl: s.url }, `https://${s.url}${s.url.includes("/") ? "" : "/"}`) === true);
}

// ── /u/N is a marker in the path only
const conv = (u, id) => api.convertAuthUserUrl(new URL(u), id);
check("/u/1/ in the hash is left alone", () => conv("https://www.google.com/maps#/u/1/", 0) === null);
check("/u/1/ in the query is left alone", () => conv("https://www.google.com/maps?next=/u/1/", 0) === null);
check("/u/1/ in the query is not the current account", () =>
  eq(conv("https://www.google.com/maps?next=/u/1/", 1), "https://www.google.com/maps?next=%2Fu%2F1%2F&authuser=1"));
check("/u/1/ in the path goes when account 0 is wanted", () =>
  eq(conv("https://mail.google.com/mail/u/1/#inbox", 0), "https://mail.google.com/mail/#inbox"));
check("authuser and the hash survive together", () =>
  eq(conv("https://mail.google.com/mail/u/1/?authuser=1&x=a#/u/3/", 0), "https://mail.google.com/mail/?x=a#/u/3/"));

// ── Import: a file that cannot work is refused, and says why
const good = () => ({
  profiles: [{
    id: "default", name: "Default", color: "#8b8792", defaultAccount: 0, customServices: [],
    rules: [
      { serviceName: "Mail", serviceTitle: "Gmail", serviceUrl: "mail.google.com", serviceImg: "./images/logos/mail.png", accountEmail: "a@example.com", accountId: 1 },
      { serviceName: "Mail", serviceTitle: "Mail", serviceUrl: "mail.example.com/x", serviceImg: "./images/logos/google.png", accountId: 0, isCustom: true, pattern: "mail\\.example\\.com/x" },
    ],
  }],
  activeProfileId: "default",
});
check("a normal export comes back unchanged", () => eq(api.normalizeImportPayload(good()), good()));
const bad = {
  "a null profile": (d) => { d.profiles = [null]; },
  "no profiles": (d) => { d.profiles = []; },
  "a profile without id": (d) => { delete d.profiles[0].id; },
  "two profiles with one id": (d) => { d.profiles.push(d.profiles[0]); },
  "a negative default account": (d) => { d.profiles[0].defaultAccount = -1; },
  "a text default account": (d) => { d.profiles[0].defaultAccount = "1"; },
  "rules that are no list": (d) => { d.profiles[0].rules = {}; },
  "a null rule": (d) => { d.profiles[0].rules = [null]; },
  "a rule for account 1.5": (d) => { d.profiles[0].rules[0].accountId = 1.5; },
  "a rule for account -1": (d) => { d.profiles[0].rules[0].accountId = -1; },
  "a pattern for every address": (d) => { d.profiles[0].rules[1].pattern = ".*"; },
  "a pattern that can hang": (d) => { d.profiles[0].rules[1].pattern = "(a+)+$"; },
  "a very long pattern": (d) => { d.profiles[0].rules[1].pattern = "a".repeat(9000); },
  "a custom service pattern that can hang": (d) => { d.profiles[0].customServices = [{ pattern: "(a+)+$" }]; },
};
for (const [label, spoil] of Object.entries(bad)) {
  check(`import refuses ${label}`, () => { const d = good(); spoil(d); return typeof api.normalizeImportPayload(d).error === "string"; });
}
check("legacy import refuses a hanging pattern", () =>
  typeof api.normalizeImportPayload({ rules: [{ serviceName: "x", isCustom: true, pattern: "(a+)+$", accountId: 0 }] }).error === "string");
check("legacy import refuses a null rule", () => typeof api.normalizeImportPayload({ rules: [null] }).error === "string");
check("a missing default account becomes the first one", () => {
  const d = good(); delete d.profiles[0].defaultAccount;
  return eq(api.normalizeImportPayload(d).profiles[0].defaultAccount, 0);
});
check("web pictures and colours from a file are not kept", () => {
  const d = good();
  d.profiles[0].color = "url(https://evil.example/t.gif)";
  d.profiles[0].rules[0].serviceImg = "https://evil.example/t.gif";
  return JSON.stringify(api.normalizeImportPayload(d)).includes("evil.example") === false;
});
check("legacy example file still imports", () => {
  const got = api.normalizeImportPayload(JSON.parse(read("examples/legacy-v114-import.example.json")));
  return !got.error && got.profiles[0].rules.length === 3;
});
check("a stored null profile no longer stops the start", () => {
  const s = sandbox(["utils.js"], ["loadProfiles"], { profiles: [null] });
  let got; s.api.loadProfiles((d) => { got = d; });
  return eq(got.profiles.map((p) => p.id), ["default"]);
});

// ── One identity for adding, deleting and inheriting a rule
const rulesAfter = (rules, act) => {
  ctx.App = { viewedProfile: { rules: [...rules] }, saveProfiles() {} };
  act();
  return ctx.App.viewedProfile.rules;
};
const builtIn = { serviceName: "Mail", serviceUrl: "mail.google.com", accountId: 0 };
const custom = { serviceName: "Mail", serviceUrl: "mail.example.com", accountId: 1, isCustom: true, pattern: "mail\\.example\\.com" };
const namelessA = { serviceUrl: "a.example.com", accountId: 0 };
const namelessB = { serviceUrl: "b.example.com", accountId: 1 };
check("deleting a built-in rule keeps a custom rule of that name", () => eq(rulesAfter([builtIn, custom], () => api.deleteRule(builtIn)), [custom]));
check("deleting a custom rule keeps a built-in rule of that name", () => eq(rulesAfter([builtIn, custom], () => api.deleteRule(custom)), [builtIn]));
check("deleting one nameless rule keeps the other", () => eq(rulesAfter([namelessA, namelessB, builtIn], () => api.deleteRule(namelessA)), [namelessB, builtIn]));
check("adding a nameless rule keeps the first", () => eq(rulesAfter([namelessA], () => api.addRuleToProfile(namelessB)), [namelessA, namelessB]));
check("adding the same service replaces its rule", () => eq(rulesAfter([builtIn], () => api.addRuleToProfile({ ...builtIn, accountId: 2 })).map((r) => r.accountId), [2]));

// ── An account number is only used while its e-mail is still there
const mail = "https://mail.google.com/mail/";
const go = (rule, accounts, extra = {}) => api.resolveRedirectForUrl(
  mail, { enforceOnPrecachedUrls: true }, [{ id: "default", defaultAccount: 0, rules: rule ? [rule] : [], ...extra }], "default", accounts);
const work = { ...builtIn, accountId: 1, accountEmail: "Work@example.com" };
const acc = (index, email) => ({ index, email, isLoggedIn: true });
check("a rule goes to its account", () => eq(go(work, [acc(0, "me@example.com"), acc(1, "work@example.com")])?.accountId, 1));
check("a rule does not go to whoever holds the number now", () => go(work, [acc(0, "me@example.com"), acc(1, "other@example.com")]) === null);
check("a rule still works before accounts are read", () => eq(go(work, [])?.accountId, 1));
check("the default account follows the same rule", () =>
  go(null, [acc(0, "me@example.com"), acc(1, "other@example.com")], { defaultAccount: 1, defaultAccountEmail: "work@example.com" }) === null);
check("a changed sign-in order is followed", () => {
  const p = [{ id: "default", defaultAccount: 1, defaultAccountEmail: "work@example.com", rules: [{ ...work }] }];
  api.rebindRuleAccountIds(p, [acc(0, "me@example.com"), acc(1, "other@example.com"), acc(2, "work@example.com")]);
  return eq([p[0].defaultAccount, p[0].rules[0].accountId], [2, 2]);
});

// ── The background says "saved" only when it was, and an empty choice of tabs is no tabs
const bg = () => sandbox(["utils.js", "service-worker.js"], ["redirectAllGoogleTabs"], { profiles: good().profiles });
const send = (s, msg) => { let r; s.state.listeners[0](msg, {}, (x) => { r = x; }); return r; };
for (const msg of [
  { type: "import_settings", data: good() },
  { type: "save_settings", data: { profileSwitchRedirect: "never" } },
  { type: "set_active_profile", profileId: "default", redirectTabs: false },
]) {
  check(`${msg.type}: success when stored`, () => eq(send(bg(), msg), { success: true }));
  check(`${msg.type}: an error when the browser refuses`, () => {
    const s = bg(); s.state.failSet = true;
    const r = send(s, msg);
    return r.success === false && r.error.includes("QuotaExceededError");
  });
}
for (const [label, tabIds, want] of [["no tabs ticked", [], []], ["one tab ticked", [7], [7]], ["no list", undefined, [7, 8]]]) {
  check(`switching profile with ${label}`, () => {
    const s = bg();
    s.state.tabs = [{ id: 7, url: mail }, { id: 8, url: mail }];
    send(s, { type: "set_active_profile", profileId: "default", redirectTabs: true, tabIds });
    return eq(s.state.calls.filter((c) => c[0] === "update").map((c) => c[1]), want);
  });
}

// ── The popup: the pieces that talk to the background, cut out of app.js
function appFunction(name) {
  const src = read("app.js");
  const at = src.indexOf(`function ${name}(`);
  let depth = 0;
  for (let i = src.indexOf("{", src.indexOf(")", at)); i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}" && --depth === 0) return src.slice(at, i + 1);
  }
  throw new Error(`${name} not found in app.js`);
}
check("the popup passes on an empty choice of tabs", () => {
  const sent = [];
  const f = new Function("chrome", appFunction("doSwitchProfile") + "; return doSwitchProfile;")({ runtime: { sendMessage: (m) => sent.push(m) } });
  f("p", true, []);
  f("p", true);
  return eq(sent.map((m) => m.tabIds ?? null), [[], null]);
});
for (const [label, reply, error] of [["the background is gone", undefined, "Receiving end does not exist"], ["no profiles come back", { profiles: [] }, null]]) {
  check(`export writes no file when ${label}`, () => {
    const el = { classList: { remove() {} } }, said = [];
    let files = 0;
    const chrome = { runtime: { lastError: error ? { message: error } : undefined, getManifest: () => ({}), sendMessage: (_m, cb) => cb(reply) } };
    const doc = { getElementById: () => el, createElement: () => ({ click() { files++; } }) };
    new Function("chrome", "document", "RUNNING_IN_TAB", "showStatus", "Blob", "URL",
      appFunction("initImportExport") + "; initImportExport();")(chrome, doc, true, (m, t) => said.push(t), class {}, { createObjectURL() {}, revokeObjectURL() {} });
    // one element stands for every button, so ask for the export handler by its text
    const src = appFunction("initImportExport");
    const body = src.slice(src.indexOf("exportBtn.onclick = () => {") + "exportBtn.onclick = ".length, src.indexOf("importBtn.onclick = () => importFile"));
    new Function("chrome", "document", "showStatus", "Blob", "URL", `(${body.trim().replace(/;$/, "")})()`)(
      chrome, doc, (m, t) => said.push(t), class {}, { createObjectURL() {}, revokeObjectURL() {} });
    return eq([files, said], [0, ["error"]]);
  });
}

// ── A refused save, an own export, and the profile form
check("the longest custom rule the add-on can store is accepted on import", () => {
  const r = api.normalizeImportPayload({ rules: [{ serviceName: "x", isCustom: true, accountId: 0, serviceUrl: "a", pattern: "a".repeat(2000) }] });
  return r.error === undefined || r.error;
});
check("an export leaves out entries the import would refuse", () => {
  const s = bg(); s.state.store.profiles = [null, { id: "default", rules: [] }];
  return api.normalizeImportPayload(send(s, "export_settings")).error === undefined;
});
check("a refused merge of earlier rules is not reported as done", () => {
  const s = bg();
  Object.assign(s.state.store, { rules: [{ serviceName: "Mail", accountId: 1 }], profiles: [] });
  s.state.failSet = true;
  const r = send(s, "try_migrate_legacy");
  return r.migrated === false && r.error.includes("QuotaExceededError");
});
function profileForm(accounts, profile, pick) {
  const made = [];
  const node = (tag) => {
    const n = { tag, style: {}, children: [], classList: { add() {}, remove() {} }, appendChild(c) { this.children.push(c); if (c.selected) this.value = String(c.value); }, querySelectorAll: () => [] };
    made.push(n);
    return n;
  };
  const p = sandbox(["utils.js", "profiles.js"], ["showEditProfileModal"]);
  const byId = {};
  p.ctx.document = { createElement: node, getElementById: (id) => (byId[id] ??= node("div")) };
  p.ctx.openProfileModal = p.ctx.closeProfileModal = () => {};
  p.ctx.App = { accounts, profiles: [profile], saveProfiles() {} };
  p.api.showEditProfileModal(profile);
  const select = made.find((n) => n.tag === "select");
  if (pick !== undefined) { select.value = pick; select.onchange(); }
  made.find((n) => n.tag === "button" && n.textContent === "Save").onclick();
  return [profile.defaultAccount, profile.defaultAccountEmail];
}
const me = { index: 0, email: "me@x.com" }, other = { index: 1, email: "other@x.com" };
const workProfile = () => ({ id: "p", name: "P", color: "#111111", defaultAccount: 1, defaultAccountEmail: "work@x.com", rules: [] });
check("editing a profile keeps its account when somebody else holds the number", () => eq(profileForm([me, other], workProfile()), [1, "work@x.com"]));
check("editing a profile keeps its account when nobody holds the number", () => eq(profileForm([me], workProfile()), [1, "work@x.com"]));
check("picking another account in the form is stored", () => eq(profileForm([me, other], workProfile(), "1"), [1, "other@x.com"]));

if (failed) {
  console.error(`${failed} regression check(s) failed.`);
  process.exit(1);
}
console.log("All regression checks passed.");
