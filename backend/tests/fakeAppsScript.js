// In-memory stand-ins for the Google services Code.js uses, so the whole router runs in Node.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function fakeSheet(name) {
  const rows = [];
  const plain = (v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v); // as Sheets does
  const sheet = {
    getName: () => name, getLastRow: () => rows.length, setFrozenRows() {},
    appendRow: (v) => { rows.push(v.map(plain)); },
    getDataRange: () => sheet.getRange(1, 1, rows.length, Math.max(1, ...rows.map((r) => r.length))),
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValue(v) { (rows[r - 1] ||= [])[c - 1] = plain(v); },
      setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => { (rows[r - 1 + i] ||= [])[c - 1 + j] = plain(v); })); },
    }),
    _rows: rows,
  };
  return sheet;
}

function createContext(files = []) {
  const sheets = {}, props = {}, cache = {};
  const ss = {
    getId: () => 'sheet1', getUrl: () => 'https://example/sheet1', getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = fakeSheet(n)), deleteSheet: (s) => { delete sheets[s.getName()]; },
  };
  const ctx = {
    console: { log() {}, error: console.error },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ({ alert() {} }) },
    ScriptApp: {
      getProjectTriggers: () => [...ctx._triggers], deleteTrigger: (t) => { ctx._triggers = ctx._triggers.filter((x) => x !== t); },
      newTrigger(name) { const t = { getHandlerFunction: () => name, timeBased: () => t, everyDays: () => t, atHour: (h) => { t.hour = h; return t; }, nearMinute: () => t, create: () => { ctx._triggers.push(t); return t; } }; return t; },
    },
    _triggers: [],
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), sleep() {}, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (_a, text) => Array.from(crypto.createHash('sha256').update(text).digest(), (b) => (b > 127 ? b - 256 : b)),
    },
    UrlFetchApp: {
      fetch(url, opts) {
        const code = ctx._codes.shift() || 201;
        if (code === 'denied') throw new Error('You do not have permission to call UrlFetchApp.fetch');
        ctx._pushes.push({ url, headers: opts.headers, body: Buffer.from(opts.payload) });
        return { getResponseCode: () => code, getContentText: () => 'why' };
      },
    },
    _pushes: [], _codes: [],
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx);
  for (const f of ['core.js', 'webPushLib.js', 'push.js', 'Code.js', ...files]) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
  ctx.post = (body) => {
    vm.runInContext('spreadsheet__ = null', ctx); // every request starts fresh
    return JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text);
  };
  return Object.assign(ctx, { _props: props, _sheets: sheets, _cache: cache });
}
module.exports = { createContext };
