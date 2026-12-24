/**
 * The Match: Apps Script web app. One doPost router; rules live in core.js.
 * It lives inside its own Google Sheet and can only open that one sheet.
 * First time: open the sheet and choose The Match > Turn on (see docs/SETUP.md).
 */
var APP_URL = 'https://stonkeydonkey.github.io/the-match/';

function doGet() { return json_({ ok: true, data: 'The Match is running' }); }

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_({ ok: true, data: route_(req) });
  } catch (err) {
    if (!err || !err.code) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: err && err.code ? err.code : 'server_error' });
  }
}

function route_(req) {
  switch (req.action) {
    case 'names': return names_();
    case 'login': return login_(req);
    case 'join': return join_(req);
  }
  var user = auth_(req);
  switch (req.action) {
    case 'logout': return logout_(req);
    case 'sync': return sync_(user, req);
    default: throw apiErr('unknown_action');
  }
}

/**
 * Saves this phone's new study events and returns everything after the row it has already seen.
 * A person can only ever reach their own tab: the tab comes from the login, never from the request.
 */
function sync_(user, req) {
  var after = Math.max(1, Math.floor(Number(req.after)) || 1); // row 1 is the header
  var cell = req.events && req.events.length ? packEvents(req.events) : null;
  var sheet = sheet_('Study ' + user);
  if (cell) withLock_(function () { sheet.appendRow([nowIso_(), String(req.device || '').slice(0, 40), cell]); });
  var end = sheet.getLastRow();
  if (after > end) after = 1; // the sheet was replaced: send everything again
  var last = Math.min(end, after + PAGE_ROWS);
  var values = last > after ? sheet.getRange(after + 1, 3, last - after, 1).getValues() : [];
  return { events: values.map(function (r) { return String(r[0]); }), last: last, more: last < end };
}

// ---------- people and login ----------

function names_() {
  return sheet_('People').getDataRange().getValues().slice(1)
    .filter(function (r) { return USERS.indexOf(String(r[0])) >= 0 && r[1]; })
    .map(function (r) { return { id: String(r[0]), name: String(r[1]) }; });
}

function login_(req) {
  var user = String(req.user);
  if (USERS.indexOf(user) < 0 || !isValidPinFormat(req.pin)) throw apiErr('wrong_pin');
  var expected = PropertiesService.getScriptProperties().getProperty('PIN_' + user);
  if (!expected) throw apiErr('no_pin');
  return withLock_(function () { // locked, so guesses sent at the same moment are all counted
    var cache = CacheService.getScriptCache(), key = 'pin_tries_' + user, now = Date.now();
    var state = JSON.parse(cache.get(key) || 'null');
    if (isLocked(state, now)) throw apiErr('locked');
    if (!safeEqual(pinHash_(req.pin, expected.split(':')[0]), expected)) {
      var next = recordWrongPin(state, now);
      cache.put(key, JSON.stringify(next), 60 * 60);
      throw apiErr(isLocked(next, now) ? 'locked' : 'wrong_pin');
    }
    cache.remove(key);
    return newSession_(user, req);
  });
}

/** Someone opening their invite link picks their own PIN. Each link works once. */
function join_(req) {
  var user = String(req.user);
  if (USERS.indexOf(user) < 0 || !isValidPinFormat(req.pin)) throw apiErr('bad_input');
  return withLock_(function () {
    var people = sheet_('People'), rows = people.getDataRange().getValues();
    for (var r = 1; r < rows.length; r++) {
      if (String(rows[r][0]) !== user) continue;
      var code = (String(rows[r][2]).split('#join=')[1] || '').split('-')[1];
      if (!code || !safeEqual(code, String(req.code))) break;
      PropertiesService.getScriptProperties().setProperty('PIN_' + user, pinHash_(req.pin, randomId_()));
      people.getRange(r + 1, 3).setValue('');
      CacheService.getScriptCache().remove('pin_tries_' + user);
      return newSession_(user, req);
    }
    throw apiErr('used_invite');
  });
}

function pinHash_(pin, salt) { return salt + ':' + sha256_(salt + ':' + pin); }
function randomId_() { return Utilities.getUuid().replace(/-/g, ''); }

function newSession_(user, req) {
  var token = randomId_() + randomId_();
  sheet_('Sessions').appendRow([sha256_(token), "'" + user, String(req.device || '').replace(/^[=+@-]+/, '').slice(0, 40), nowIso_(), '']);
  return { token: token };
}

/** The row of this phone's session, or 0. */
function sessionRow_(token, values) {
  var hash = sha256_(String(token || ''));
  for (var r = 1; r < values.length; r++) if (values[r][0] === hash && !values[r][4]) return r + 1;
  return 0;
}

function auth_(req) {
  var values = sheet_('Sessions').getDataRange().getValues();
  var row = req.token ? sessionRow_(req.token, values) : 0;
  var user = row ? String(values[row - 1][1]).replace(/^'/, '') : '';
  if (USERS.indexOf(user) < 0) throw apiErr('unauthorized');
  return user;
}

function logout_(req) {
  var sheet = sheet_('Sessions');
  var row = sessionRow_(req.token, sheet.getDataRange().getValues());
  if (row) sheet.getRange(row, 5).setValue(nowIso_());
  return null;
}

// ---------- helpers ----------

var spreadsheet__ = null;
function sheet_(name) {
  if (!spreadsheet__) spreadsheet__ = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet__.getSheetByName(name);
  if (!sheet) throw apiErr('not_configured');
  return sheet;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function nowIso_() { return new Date().toISOString(); }
function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/** Makes the tabs and the invite links. Safe to run again: it only adds what is missing. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tabs = { People: ['id', 'name', 'invite link (works once)'], Sessions: ['tokenHash', 'user', 'device', 'since', 'signedOut'] };
  USERS.forEach(function (u) { tabs['Study ' + u] = ['savedAt', 'device', 'events']; });
  Object.keys(tabs).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var sheet = ss.insertSheet(name);
    sheet.appendRow(tabs[name]);
    sheet.setFrozenRows(1);
    if (name === 'People') USERS.forEach(function (u) { sheet.appendRow([u, 'Friend ' + u, inviteLink_(u)]); });
  });
  var blank = ss.getSheetByName('Sheet1');
  if (blank) ss.deleteSheet(blank);
}

function inviteLink_(user) { return APP_URL + '#join=' + user + '-' + randomId_(); }

/** Opening the sheet makes the tabs the first time, and adds a menu. */
function onOpen() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName('People')) setup();
  SpreadsheetApp.getUi().createMenu('The Match').addItem('Turn on', 'turnOn').addItem('New invite link for the selected person', 'newInvite').addToUi();
}

/** The first click makes Google ask the owner for permission, which the web app needs too. */
function turnOn() { SpreadsheetApp.getUi().alert('The Match is on.'); }

/** Whoever opens the new link picks a new PIN. The old PIN works until then. */
function newInvite() {
  var sheet = sheet_('People'), row = SpreadsheetApp.getActiveRange().getRow();
  var user = SpreadsheetApp.getActiveSheet().getName() === 'People' ? String(sheet.getRange(row, 1).getValue()) : '';
  if (USERS.indexOf(user) < 0) { SpreadsheetApp.getUi().alert('Click a name in the People tab first.'); return; }
  sheet.getRange(row, 3).setValue(inviteLink_(user));
}
