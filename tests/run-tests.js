const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const storage = {};
const event = { addListener() {} };
const ctx = vm.createContext({
  URL,
  URLSearchParams,
  Blob,
  Response,
  DecompressionStream,
  AbortSignal,
  console,
  chrome: {
    storage: {
      local: {
        get: async (k) =>
          Object.fromEntries([k].flat().map((x) => [x, storage[x]])),
        set: async (values) => Object.assign(storage, values),
      },
      onChanged: event,
    },
    contextMenus: { onClicked: event },
    runtime: { onMessage: event, onStartup: event, onInstalled: event },
    alarms: { onAlarm: event },
  },
});
function execute(file) {
  vm.runInContext(read(file), ctx, { filename: file });
}
ctx.importScripts = (...files) => files.forEach(execute);
execute(manifest.background.service_worker);
let passed = 0;
function check(actual, expected) {
  assert.deepStrictEqual(actual, expected);
  passed++;
}
const key = "linklens.settings";
const inspect = (url, extra = {}) => ctx.inspect({ url, ...extra }, {});
async function run() {
  for (const file of [
    ...Object.values(manifest.icons),
    ...manifest.content_scripts[0].js,
    manifest.options_page,
    manifest.action.default_popup,
    "offscreen.html",
  ])
    check(fs.existsSync(path.join(root, file)), true);
  for (const f of [
    "content.js",
    "lib/card.js",
    "popup.js",
    "options.js",
    "offscreen.js",
  ])
    new vm.Script(read(f));
  const base = "https://example.org/";
  for (const k of [
    "utm_source",
    "utm_medium",
    "FBCLID",
    "gclid",
    "mc_cid",
    "%75tm_medium",
  ])
    check(
      (await inspect(base + "?" + k + "=click&a=%20&a=2#part")).cleanedUrl,
      base + "?a=%20&a=2#part",
    );
  for (const x of [
    "?signature=x",
    "?X-Amz-Signature=x",
    "?code=z",
    "login?user=abc",
    "?token=12",
    "?state=aa",
  ]) {
    const u = base + x + "&utm_source=1";
    check((await inspect(u)).cleanedUrl, u);
  }
  check((await inspect("javascript:void(0)")).error.length > 0, true);
  check((await inspect("https://a.b.example.co.uk")).base, "example.co.uk");
  check((await inspect("https://test.github.io")).base, "test.github.io");
  check((await inspect(base, { linkText: "example.net" })).warnings.length, 1);
  storage[key] = { warnOnMismatch: false };
  check((await inspect(base, { linkText: "example.net" })).warnings.length, 0);
  check((await inspect(base)).status, "Unavailable");
  storage[key] = { useLocalDb: false };
  check((await inspect(base)).status, "Disabled");
  storage[key] = {};
  for (const s of [
    "https://google.com.example.org",
    "https://user@example.org",
    "https://[::1]",
    "http://127.0.0.1",
    "https://exаmple.org",
    "https://example.org:8443",
    "https://a.b.c.d.example.org",
  ])
    check((await inspect(s)).warnings.length > 0, true);
  const rows = [
    { verified: "yes", online: "yes", url: base, target: "Example" },
    { verified: "no", online: "yes", url: base + "skip" },
  ];
  ctx.fetch = async () => ({
    ok: true,
    url: "https://example.org/db",
    arrayBuffer: async () =>
      require("node:zlib").gzipSync(JSON.stringify(rows)),
  });
  check((await ctx.syncFeed()).count, 1);
  check((await inspect(base + "#frag")).hit, "Example");
  check((await inspect(base + "skip")).status, "Checked · no match");
  ctx.fetch = async () => {
    throw Error("offline");
  };
  check((await ctx.syncFeed()).ok, false);
  check((await inspect(base)).hit, "Example");
  check((await inspect(base, { expand: true })).failed, true);
  let calls = 0;
  ctx.fetch = async (url, opts) => {
    calls++;
    check(opts.credentials, "omit");
    return { ok: true, url: base + "?utm_medium=1", redirected: true };
  };
  await inspect("https://bit.ly/test");
  check(calls, 0);
  const result = await inspect("https://bit.ly/test?secret=1", {
    expand: true,
  });
  check(result.changed, true);
  check(result.cleanedUrl, base);
  check(storage["linklens.history"][0].from, "bit.ly");
  check(storage["linklens.history"][0].final, "example.org");
  check(JSON.stringify(storage["linklens.history"]).includes("secret"), false);
  await ctx.handle({ type: "clear" }, {});
  check(storage["linklens.history"].length, 0);
  const short = "https://shorturl.at/DYkmt";
  const hover = { hover: true, linkText: short };
  const preview = await inspect(short, hover);
  check(preview.changed, true);
  check(preview.base, "example.org");
  check(
    preview.warnings.some((w) => w.includes("shorturl.at")),
    true,
  );
  const before = calls;
  for (const url of [
    base,
    short + "?token=abc",
    "https://shorturl.at.example.org/x",
    "https://bit.ly:8443/x",
  ])
    check((await inspect(url, hover)).attempted, false);
  storage[key] = { autoExpand: false };
  check((await inspect(short, hover)).attempted, false);
  check(calls, before);
  check((await inspect(short, { expand: true })).changed, true);
  storage[key] = {};
  ctx.fetch = async () => ({
    ok: false,
    status: 403,
    redirected: true,
    url: base,
  });
  check((await inspect(short, hover)).httpStatus, 403);
  ctx.fetch = async () => {
    throw Error("offline");
  };
  const offline = await inspect(short, hover);
  check(offline.failed, true);
  check(offline.final, short);
  console.log(passed + " checks passed");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
