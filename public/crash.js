// FO-NV-Web: Absturzberichte von jedem Gerät, automatisch.
//
// Am iPad schließt das System einen Tab, der zu viel Speicher braucht, ohne jede Meldung – die Seite erfährt es nie.
// Deshalb ein "Flugschreiber": die Spielseite (addons.js) legt alle 2 s einen kleinen Zustand in localStorage ab (Ort,
// Bildrate, Speicher, Grafik-Objekte, letzte Protokollzeilen) und markiert ihn als "sauber", wenn das Spiel regulär
// verlassen wird. Findet der nächste Start (App oder Spielseite) einen nicht sauberen Zustand, schickt er ihn als
// Absturzbericht an den Server (POST /api/crash -> fnv-data/crashes/*.json, für alle Spieler an einer Stelle).
// Gelingt das Senden nicht (offline), bleibt der Bericht liegen und geht beim nächsten Start mit.
(function () {
  'use strict';
  var KEY = 'fonv.bb', PENDING = 'fonv.bb.pending';
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function put(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* voll/privat */ } }

  // ein nicht sauber beendeter Lauf vom letzten Mal: in die Warteschlange (der neue Lauf überschreibt KEY gleich)
  var last = get(KEY);
  if (last && !last.clean) {
    var q = get(PENDING) || [];
    last.detectedAt = Date.now();
    last.detectedOn = location.pathname;
    q.push(last);
    put(PENDING, q.slice(-10));
  }
  if (last) put(KEY, null);

  function flush() {
    var q = get(PENDING);
    if (!q || !q.length) return;
    var r = q[0];
    fetch('/api/crash', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-FONV': '1' },
      body: JSON.stringify({ kind: 'crash', ua: navigator.userAgent, report: r }),
    }).then(function (res) {
      if (!res.ok) return;
      var now = get(PENDING) || [];
      now.shift();
      put(PENDING, now.length ? now : null);
      if (now.length) setTimeout(flush, 500);
    }).catch(function () { /* offline: beim nächsten Start */ });
  }
  setTimeout(flush, 3000);

  window.fonvBlackBox = {
    beat: function (snap) { snap.clean = false; snap.t = Date.now(); put(KEY, snap); },
    clean: function (why) { var b = get(KEY); if (b) { b.clean = true; b.cleanWhy = why || ''; put(KEY, b); } },
  };
})();
