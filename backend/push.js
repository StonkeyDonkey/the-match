// Notifications (web push, free). Each phone or laptop that turns them on gives us a private address at
// Apple, Google or Microsoft plus keys. We encrypt each notification for it (webPushLib.js) and they deliver it.
// Sending needs Google's "external service" permission, given once with The Match > Turn on.

// Only real push services, so the server can't be pointed at some other address.
var PUSH_ENDPOINT = /^(https:\/\/(?:(?:[\w-]+\.)*push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com))\/\S+$/;
var MAX_DEVICES = 4; // each; the list has to fit in one 9 KB property

/** n random bytes. getUuid is Apps Script's only secure random source. */
function randomBytes_(n) {
  var out = [];
  while (out.length < n) {
    out = out.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8));
  }
  return out.slice(0, n).map(function (b) { return b & 255; });
}

/** Our sender keys, made once. Changing them would silence every device until it subscribes again. */
function pushKeys_() {
  var props = PropertiesService.getScriptProperties();
  var read = function () { return JSON.parse(props.getProperty('PUSH_KEYS') || 'null'); };
  return read() || withLock_(function () {
    var keys = read() || WebPush.makeKeys(randomBytes_(48));
    props.setProperty('PUSH_KEYS', JSON.stringify(keys));
    return keys;
  });
}

function pushSubs_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PUSH_SUBS') || '[]'); }

function changePushSubs_(change) {
  withLock_(function () { PropertiesService.getScriptProperties().setProperty('PUSH_SUBS', JSON.stringify(change(pushSubs_()))); });
}

/** ready: the owner has given the permission. on: who has notifications on somewhere. */
function notifyInfo_() {
  var on = pushSubs_().map(function (s) { return s.user; });
  return { key: pushKeys_().pub, ready: !!PropertiesService.getScriptProperties().getProperty('PUSH_READY'), on: USERS.filter(function (u) { return on.indexOf(u) >= 0; }) };
}

/** Remembers this device. The app calls it at every start, so a lost subscription repairs itself. */
function notifyOn_(user, req) {
  var keys = (req.sub && req.sub.keys) || {}, endpoint = String((req.sub && req.sub.endpoint) || '');
  if (endpoint.length > 600 || !PUSH_ENDPOINT.test(endpoint) || !WebPush.validKeys(keys.p256dh, keys.auth)) throw apiErr('bad_input');
  if (pushSubs_().some(function (s) { return s.endpoint === endpoint && s.user === user && s.p256dh === keys.p256dh && s.auth === keys.auth; })) return null;
  changePushSubs_(function (list) {
    var rest = list.filter(function (s) { return s.endpoint !== endpoint; });
    var mine = rest.filter(function (s) { return s.user === user; });
    mine.push({ user: user, endpoint: endpoint, p256dh: keys.p256dh, auth: keys.auth });
    return rest.filter(function (s) { return s.user !== user; }).concat(mine.slice(-MAX_DEVICES));
  });
  return null;
}

function notifyOff_(user, endpoint) {
  changePushSubs_(function (list) { return list.filter(function (s) { return s.user !== user || s.endpoint !== endpoint; }); });
  return null;
}

/** Tells the others about new posts, comments and nudges. Never throws: they are already saved. */
function announce_(user, list) {
  try {
    if (!pushSubs_().length) return;
    var cache = CacheService.getScriptCache(), name = '';
    names_().forEach(function (p) { if (p.id === user) name = p.name; });
    list.forEach(function (e) {
      var n = noticeFor(user, name, e);
      if (!n) return;
      var once = 'told_' + sha256_(user + e[0] + e[1]); // a phone that lost our answer sends the same thing again
      if (cache.get(once)) return;
      cache.put(once, '1', 21600);
      n.to.forEach(function (to) { sendPush_(to, n.title, n.body); });
    });
  } catch (err) { console.error(err && err.stack ? err.stack : err); }
}

/** Runs by itself every evening (see turnOn). Google runs the newest pushed code here, not the released version. */
function evening() {
  var props = PropertiesService.getScriptProperties(), today = dayOf(Date.now());
  if (props.getProperty('EVENING') === String(today)) return; // once a day, whatever happens
  props.setProperty('EVENING', String(today));
  if (!pushSubs_().length) return;
  var plan = sheet_('Plan'), rows = plan.getLastRow() > 1 ? plan.getRange(2, 3, plan.getLastRow() - 1, 2).getValues() : [];
  eveningNotices(rows, names_(), today).forEach(function (n) { n.to.forEach(function (to) { sendPush_(to, n.title, n.body); }); });
}

/** One notification to every device of a person. code is the push service's answer (0 = none). */
function sendPush_(to, title, body) {
  // Apple's "declarative" shape: the iPhone shows it by itself; push-sw.js shows it elsewhere.
  var text = JSON.stringify({ web_push: 8030, notification: { title: title, body: body, navigate: APP_URL } });
  var out = { sent: false, code: 0 }, gone = [];
  pushSubs_().forEach(function (sub) {
    if (sub.user !== to) return;
    var r = deliver_(sub, text);
    if (r.ok) out.sent = true;
    if (r.ok || !out.sent) out.code = r.code;
    if (r.code === 404 || r.code === 410) gone.push(sub.endpoint); // notifications were turned off there
    else if (!r.ok) logPush_([nowIso_(), "'" + to, r.code, "'" + r.error]);
  });
  if (gone.length) changePushSubs_(function (list) { return list.filter(function (s) { return gone.indexOf(s.endpoint) < 0; }); });
  return out;
}

function deliver_(sub, text) {
  var r = { ok: false, code: 0, error: '' };
  for (var tries = 0; tries < 2 && !r.ok; tries++) {
    if (tries) Utilities.sleep(800);
    try {
      var sealed = WebPush.encrypt(text, sub.p256dh, sub.auth, WebPush.makeKeys(randomBytes_(48)), randomBytes_(16));
      var res = UrlFetchApp.fetch(sub.endpoint, {
        method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
        headers: { Authorization: vapidHeader_(sub.endpoint.match(PUSH_ENDPOINT)[1]), 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high' },
        payload: Array.from(sealed, function (b) { return b > 127 ? b - 256 : b; }) // Apps Script bytes are signed
      });
      r.code = res.getResponseCode();
      r.ok = r.code >= 200 && r.code < 300;
      r.error = r.ok ? '' : String(res.getContentText()).slice(0, 200);
    } catch (e) { r.code = 0; r.error = String(e && e.message).slice(0, 200); }
    if (r.code >= 400 && r.code < 500 && r.code !== 429) break; // asking again won't help
  }
  return r;
}

/** Signed for 12 hours and reused for 6: Apple asks senders not to make a new one each time. */
function vapidHeader_(audience) {
  var cache = CacheService.getScriptCache(), header = cache.get('vapid_' + audience);
  if (!header) {
    header = WebPush.vapid(audience, APP_URL, Math.floor(Date.now() / 1000) + 43200, pushKeys_());
    cache.put('vapid_' + audience, header, 21600);
  }
  return header;
}

/** Failed sends, in a private "PushLog" tab. Never the words. */
function logPush_(row) {
  withLock_(function () {
    var ss = SpreadsheetApp.getActiveSpreadsheet(), sheet = ss.getSheetByName('PushLog');
    if (!sheet) { sheet = ss.insertSheet('PushLog'); sheet.appendRow(['time', 'to', 'code', 'error']); sheet.setFrozenRows(1); }
    sheet.appendRow(row);
  });
}
