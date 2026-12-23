// Checks the reader of Google's ListAccounts answer. Exits 1 on any mismatch.
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const utilsSrc = fs.readFileSync(path.join(__dirname, "..", "utils.js"), "utf8");
eval(utilsSrc);

const empty =
  `<!DOCTYPE html><html><body><script type="text/javascript">window.parent.postMessage('\\x5b\\x22gaia.l.a.r\\x22,\\x5b\\x5d\\x5d', 'https://accounts.google.com');</script></body></html>`;
assert.deepStrictEqual(accountsFromListAccountsText(empty), [], "no accounts");

// Row layout as the reader expects it: 2 = name, 3 = e-mail, 4 = picture. Made-up accounts.
const row = (name, email) => ["gaia.l.a", 1, name, email, `https://example.com/${name}.png`, 1, 1, 0, null, 1, "0"];
const want = (index, name, email) => ({
  index, name, email, profileUrl: `https://example.com/${name}.png`, isLoggedIn: true,
});

const payload = ["gaia.l.a.r", [row("First", "first@example.com"), row("Second", "second@example.com")]];
const expected = [want(0, "First", "first@example.com"), want(1, "Second", "second@example.com")];
assert.deepStrictEqual(accountsFromListAccountsPayload(payload), expected, "parsed payload");

// The same payload the way Google sends it: escaped inside a postMessage call.
const escaped = JSON.stringify(payload)
  .replace(/\//g, "\\/")
  .replace(/"/g, "\\x22")
  .replace(/\[/g, "\\x5b")
  .replace(/\]/g, "\\x5d");
const html = `<script>window.parent.postMessage('${escaped}', 'https://accounts.google.com');</script>`;
assert.deepStrictEqual(accountsFromListAccountsText(html), expected, "escaped answer");

// A row without an e-mail is skipped; the ones after it keep their own number.
const gap = accountsFromListAccountsPayload(["x", [row("First", "first@example.com"), ["gaia.l.a", 1], row("Third", "third@example.com")]]);
assert.deepStrictEqual(gap.map((a) => a.index), [0, 2], "numbers keep their gaps");

assert.deepStrictEqual(accountsFromListAccountsText("not an answer"), [], "unreadable answer");
console.log("ListAccounts reader checks passed.");
