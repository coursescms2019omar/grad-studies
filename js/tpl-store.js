// Letter templates kept in this browser, so a letter is made without waiting for the server.
// TplStore: the files themselves (IndexedDB; memory if the browser refuses it).
// Templates: after login (and with each background refresh) one light call asks the server for each template's
// version stamp; only templates that are missing here or changed (replaced, or edited inside Drive) are downloaded.
var TplStore = (function () {
  var MEM = {}, DB = null;
  function open() {
    if (DB) return DB;
    DB = new Promise(function (ok, no) {
      try {
        var r = indexedDB.open('gs_tpl_cache', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('f', { keyPath: 'name' }); };
        r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
      } catch (e) { no(e); }
    });
    return DB;
  }
  function get(name) {
    if (MEM[name]) return Promise.resolve(MEM[name]);
    return open().then(function (db) {
      return new Promise(function (ok) { var q = db.transaction('f').objectStore('f').get(name); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; });
    }).catch(function () { return null; });
  }
  function put(rec) {
    MEM[rec.name] = rec;
    return open().then(function (db) {
      return new Promise(function (ok) { var tx = db.transaction('f', 'readwrite'); tx.objectStore('f').put(rec); tx.oncomplete = ok; tx.onerror = ok; });
    }).catch(function () {});
  }
  function clear() { MEM = {}; return open().then(function (db) { db.transaction('f', 'readwrite').objectStore('f').clear(); }).catch(function () {}); }
  return { get: get, put: put, clear: clear };
})();

var Templates = (function () {
  var stamps = {}, checking = null, inflight = {}, busy = 0;
  function b64ToBuf(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  function typeOf(name) { return ((window.App && App.db && App.db.letter_types) || []).filter(function (x) { return x.name === name; })[0] || {}; }
  // The kept copy is the latest when it matches the last stamp check and the file the sheet now names.
  function current(rec) {
    if (!rec) return false;
    var s = stamps[rec.name], t = typeOf(rec.name);
    if (!s || s.stamp !== rec.stamp || s.fileId !== rec.fileId) return false;
    return !t.template_file_id || t.template_file_id === rec.fileId;
  }
  function track(p) { busy++; return p.then(function (x) { busy--; return x; }, function (e) { busy--; throw e; }); }
  function download(name) {
    if (inflight[name]) return inflight[name];
    var s = stamps[name], t = typeOf(name);
    var fid = t.template_file_id && (!s || s.fileId !== t.template_file_id) ? t.template_file_id : (s && s.fileId) || t.template_file_id || '';
    inflight[name] = track(Api.server('getTemplate', { letterType: name, fileId: fid }).then(function (p) {
      var rec = { name: name, fileId: p.fileId, stamp: p.stamp, buf: p.buf || b64ToBuf(p.b64) };
      stamps[name] = { fileId: p.fileId, stamp: p.stamp };
      return TplStore.put(rec).then(function () { return rec; });
    })).finally(function () { delete inflight[name]; });
    return inflight[name];
  }
  async function get(name) {
    // Wait for the stamp check only if this session has not learnt this template's stamp yet.
    if (checking && !stamps[name]) await checking.catch(function () {});
    var rec = await TplStore.get(name);
    if (!current(rec)) rec = await download(name);
    return rec.buf.slice(0);
  }
  // A kept copy that is known to be the latest, or null; never asks the server.
  async function peek(name) { var rec = await TplStore.get(name); return current(rec) ? rec.buf.slice(0) : null; }
  function remember(name, fileId, stamp, buf) {
    if (!fileId || !stamp) return Promise.resolve();
    stamps[name] = { fileId: fileId, stamp: stamp };
    return TplStore.put({ name: name, fileId: fileId, stamp: stamp, buf: buf });
  }
  // Check every active template's stamp in one call, then download what changed, three at a time.
  function sync() {
    if (checking || !window.App || !App.db) return checking || Promise.resolve();
    var types = App.db.letter_types.filter(function (t) { return t.active !== 'لا'; })
      .map(function (t) { return { name: t.name, fileId: t.template_file_id || '' }; });
    checking = track(Api.server('templateStamps', { types: types }).then(function (st) {
      Object.keys(st).forEach(function (k) { if (st[k]) stamps[k] = st[k]; else delete stamps[k]; });
    })).finally(function () { checking = null; });
    return track(checking.then(async function () {
      var todo = [];
      for (var i = 0; i < types.length; i++) if (stamps[types[i].name] && !current(await TplStore.get(types[i].name))) todo.push(types[i].name);
      var next = function () { var n = todo.shift(); return n ? download(n).catch(function () {}).then(next) : null; };
      return Promise.all([next(), next(), next()]);
    })).catch(function () { /* the next refresh tries again; a letter still downloads its template when needed */ });
  }
  return { get: get, peek: peek, remember: remember, sync: sync, idle: function () { return !busy && !checking; } };
})();
