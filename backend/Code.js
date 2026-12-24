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
    case 'outline': return outline_();
    case 'addPhoto': return addPhoto_(user, req.data);
    case 'photo': return photo_(req.id);
    case 'dropPhoto': return dropPhoto_(user, req.id);
    case 'notify': return notifyInfo_();
    case 'notifyOn': return notifyOn_(user, req);
    case 'notifyOff': return notifyOff_(user, String(req.endpoint));
    case 'notifyTest': return sendPush_(user, 'The Match', 'Notifications work on this device.');
    default: throw apiErr('unknown_action');
  }
}

/**
 * Saves this phone's new study events and returns everything after the row it has already seen.
 * A person can only ever reach their own tab: the tab comes from the login, never from the request.
 */
function sync_(user, req) {
  var cell = req.events && req.events.length ? packEvents(req.events) : null;
  var planCell = req.plan && req.plan.length ? packPlan(req.plan) : null; // both checked before either is saved
  var study = sheet_('Study ' + user), plan = req.planAfter === undefined ? null : sheet_('Plan'); // a missing tab stops here, before anything is saved
  var device = String(req.device || '').replace(/^[=+@-]+/, '').slice(0, 40);
  if (cell) withLock_(function () { study.appendRow([nowIso_(), device, cell]); });
  var page = page_(study, req.after, 3, 1);
  var out = { events: page.rows.map(function (r) { return String(r[0]); }), last: page.last, more: page.more };
  if (!plan) return out;
  // Plans are for all three to see. Whose it is comes from the login.
  if (planCell) withLock_(function () { plan.appendRow([nowIso_(), device, "'" + user, planCell]); });
  page = page_(plan, req.planAfter, 3, 2);
  out.plan = { rows: page.rows.map(function (r) { var from = String(r[0]).replace(/^'/, ''); return [from, from === user ? String(r[1]) : hideNudges(String(r[1]), user)]; }), last: page.last, more: page.more };
  if (planCell) announce_(user, req.plan);
  return out;
}

/** The rows after the one a phone has already seen, in parts. */
function page_(sheet, seen, column, width) {
  var after = Math.max(1, Math.floor(Number(seen)) || 1), end = sheet.getLastRow(); // row 1 is the header
  if (after > end) after = 1; // the sheet was replaced: send everything again
  var last = Math.min(end, after + PAGE_ROWS);
  return { rows: last > after ? sheet.getRange(after + 1, column, last - after, width).getValues() : [], last: last, more: last < end };
}

/**
 * Board photos, already small (see photos.ts), as text in a private tab: that needs no access to the owner's Drive.
 * An id is the row plus something nobody can guess.
 * shortcut: a sheet gets slow to open past roughly 500 photos, move them to Drive then.
 */
function addPhoto_(user, data) {
  data = String(data || '');
  if (data.length > MAX_PHOTO || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data)) throw apiErr('bad_input'); // a JPEG
  var secret = randomId_(), row = [secret, "'" + user];
  for (var i = 0; i < data.length; i += PHOTO_CELL) row.push("'" + data.slice(i, i + PHOTO_CELL));
  return withLock_(function () {
    var sheet = sheet_('Photos');
    sheet.appendRow(row);
    return { id: sheet.getLastRow() + '-' + secret };
  });
}

function photoRow_(id) {
  var parts = String(id).split('-'), n = Math.floor(Number(parts[0])), sheet = sheet_('Photos');
  if (!(n > 1) || n > sheet.getLastRow()) throw apiErr('no_photo');
  var range = sheet.getRange(n, 1, 1, 2 + Math.ceil(MAX_PHOTO / PHOTO_CELL)), values = range.getValues()[0];
  if (!parts[1] || !safeEqual(values[0], parts[1])) throw apiErr('no_photo');
  return { range: range, user: String(values[1]).replace(/^'/, ''), data: values.slice(2).map(function (c) { return String(c).replace(/^'/, ''); }).join('') };
}

function photo_(id) { return { data: photoRow_(id).data }; }

/** The row stays, empty, because ids are row numbers. */
function dropPhoto_(user, id) {
  var photo = photoRow_(id);
  if (photo.user !== user) throw apiErr('bad_input');
  photo.range.setValues([photo.range.getValues()[0].map(function () { return ''; })]);
  return null;
}

/** The First Aid tab: one column per block, its topics below the name. */
function outline_() {
  var rows = sheet_('First Aid').getDataRange().getValues();
  return { people: names_(), blocks: rows[0].map(function (name, c) {
    var seen = {};
    return { name: String(name).trim(), topics: rows.slice(1).map(function (r) { return String(r[c]).trim(); })
      .filter(function (t) { return t && !seen['_' + t] && (seen['_' + t] = true); }) };
  }).filter(function (b) { return b.name; }) };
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
  var tabs = { People: ['id', 'name', 'invite link (works once)'], Sessions: ['tokenHash', 'user', 'device', 'since', 'signedOut'], Plan: ['savedAt', 'device', 'user', 'plan'], Photos: ['id', 'user', 'photo, as text'] };
  USERS.forEach(function (u) { tabs['Study ' + u] = ['savedAt', 'device', 'events']; });
  var isNew = !ss.getSheetByName('People');
  Object.keys(tabs).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    var sheet = ss.insertSheet(name);
    sheet.appendRow(tabs[name]);
    sheet.setFrozenRows(1);
    if (name === 'People') USERS.forEach(function (u) { sheet.appendRow([u, 'Friend ' + u, inviteLink_(u)]); });
  });
  var blank = ss.getSheetByName('Sheet1');
  if (blank && isNew) ss.deleteSheet(blank);
  fillFirstAid_(ss);
}

/** Puts the topic lists of firstaid.js (not on GitHub) in the First Aid tab. A column that has topics is never touched. */
function fillFirstAid_(ss) {
  if (typeof FIRST_AID === 'undefined') return;
  var sheet = ss.getSheetByName('First Aid'), names = Object.keys(FIRST_AID);
  if (!sheet) { sheet = ss.insertSheet('First Aid'); sheet.appendRow(names); sheet.setFrozenRows(1); }
  var rows = sheet.getDataRange().getValues();
  names.forEach(function (name) {
    var c = rows[0].indexOf(name), list = FIRST_AID[name];
    if (c < 0 || !list.length || rows.slice(1).some(function (r) { return r[c]; })) return;
    sheet.getRange(2, c + 1, list.length, 1).setValues(list.map(function (t) { return [t]; }));
  });
}

function inviteLink_(user) { return APP_URL + '#join=' + user + '-' + randomId_(); }

/** Opening the sheet adds whatever tabs are missing, and a menu. */
function onOpen() {
  setup();
  SpreadsheetApp.getUi().createMenu('The Match').addItem('Turn on', 'turnOn').addItem('New invite link for the selected person', 'newInvite').addToUi();
}

/** The first click makes Google ask the owner for permission, which the web app needs too. */
function turnOn() {
  PropertiesService.getScriptProperties().setProperty('PUSH_READY', '1');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'evening') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('evening').timeBased().everyDays(1).atHour(20).nearMinute(15).create(); // Google allows itself 15 minutes either way
  SpreadsheetApp.getUi().alert('The Match is on. It can send notifications, and checks every evening shortly after 8 pm.');
}

/** Whoever opens the new link picks a new PIN. The old PIN works until then. */
function newInvite() {
  var sheet = sheet_('People'), row = SpreadsheetApp.getActiveRange().getRow();
  var user = SpreadsheetApp.getActiveSheet().getName() === 'People' ? String(sheet.getRange(row, 1).getValue()) : '';
  if (USERS.indexOf(user) < 0) { SpreadsheetApp.getUi().alert('Click a name in the People tab first.'); return; }
  sheet.getRange(row, 3).setValue(inviteLink_(user));
}
