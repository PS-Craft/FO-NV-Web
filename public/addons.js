// FO-NV-Web: Ergänzungen für die Spielseite (game.html). tools/assemble.mjs bindet diese Datei ein.
// - Spielstände: Die Engine hält alles, was das Spiel unter /docs schreibt, nur in diesem Tab (pal_fs_web.cpp); ihr
//   Server-Modus (FNV_DOCS=server) bleibt beim Start hängen. Diese Datei lädt deshalb jeden neuen oder geänderten
//   Spielstand (.fos) selbst hoch, sobald er fertig geschrieben ist – mit Offline-Daten über sw.js zuerst aufs Gerät,
//   von dort in die Cloud.
// - Anzeige (fonv.display, in der App wählbar): "fullscreen" (Vollbild ab dem ersten Tippen/Klicken), "window"
//   (randlos im Fenster) – beide ohne Leisten und Knöpfe –, "classic" (Seite mit Leiste und Knöpfen).
// - Menü: Taste F8 oder der Knopf ☰ oben in der Mitte (mit Maus unsichtbar, bis sie an den oberen Rand kommt; auf
//   Touch-Geräten wie dem iPad ohne Tastatur immer leicht sichtbar).
// - Anmeldung verloren (Netzwechsel o. Ä.): nach ein paar Sekunden zurück zur Anmeldung.
// - Sauber beenden: "Speichern & verlassen" (Schnellspeichern, hochladen, zur App); beendet das Spiel sich selbst
//   (Hauptmenü -> Quit), geht es ebenfalls zur App. Fällt die Grafik aus, wird zuerst schnellgespeichert.
// - Hintergrund (App gewechselt, Bildschirm aus): das Spiel geht in die Pause, der Spielstand wird hochgeladen.
// - Akku sparen: höchstens 30 Bilder/s (localStorage fonv.fps = 30; tools/assemble.mjs, Bildtaktung).
// - Cheats laufen über die Spielkonsole (Module.ccall('fnv_console', …)), freigeschaltet per Cheat-Passwort.
(function () {
  'use strict';
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* egal */ } },
    sget: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* egal */ } },
  };

  var TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 1;
  var css = [
    'html.fonv-borderless, html.fonv-borderless body { background:#000; height:100%; margin:0; overflow:hidden; }',
    'html.fonv-borderless #wrap { max-width:none; padding:0; height:100%; display:flex; align-items:center; justify-content:center; }',
    'html.fonv-borderless #bar, html.fonv-borderless #saves, html.fonv-borderless #log { display:none; }',
    'html.fonv-borderless #gamePane { width:100%; display:flex; justify-content:center; }',
    'html.fonv-clean #fonv-btn { opacity:0; transition:opacity .2s; }',
    'html.fonv-clean.fonv-peek #fonv-btn, html.fonv-clean #fonv-btn:focus-visible { opacity:1; }',
    'html.fonv-borderless #stage { width:min(100vw, calc(100dvh * 16 / 9)); }',
    '#fonv-btn { position:fixed; top:calc(env(safe-area-inset-top) + 4px); left:50%; transform:translateX(-50%); z-index:60;',
    '  width:44px; height:22px; border:0; border-radius:11px; background:rgba(20,16,12,.45); color:rgba(241,227,200,.8);',
    '  font:600 14px/22px -apple-system,system-ui,sans-serif; padding:0; touch-action:manipulation; }',
    '#fonv-panel { position:fixed; top:calc(env(safe-area-inset-top) + 34px); left:50%; transform:translateX(-50%); z-index:60;',
    '  width:min(94vw,460px); max-height:calc(100dvh - env(safe-area-inset-top) - 48px); overflow:auto; overscroll-behavior:contain;',
    '  background:linear-gradient(180deg,rgba(38,30,22,.97),rgba(22,17,12,.97)); color:#f1e3c8; border-radius:18px;',
    '  border:1px solid rgba(232,160,60,.22); padding:14px; box-shadow:0 18px 60px rgba(0,0,0,.65);',
    '  font:15px/1.4 -apple-system,system-ui,sans-serif; -webkit-backdrop-filter:blur(8px); backdrop-filter:blur(8px); }',
    '#fonv-panel .hd { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:0 2px 10px; }',
    '#fonv-panel .hd b { font-size:16px; letter-spacing:.04em; color:#e8a03c; }',
    '#fonv-panel .hd span { font-size:12px; color:#b39d7c; font-variant-numeric:tabular-nums; }',
    '#fonv-panel .row { display:grid; grid-template-columns:1fr 1fr; gap:8px; }',
    '#fonv-panel .row.three { grid-template-columns:1fr 1fr 1fr; }',
    '#fonv-panel .big { min-height:52px; font-size:16px; }',
    '#fonv-panel .danger { background:#5a2a1e; }',
    '#fonv-panel .sw { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:46px; padding:0 12px;',
    '  background:#2c2219; border-radius:10px; margin-top:8px; }',
    '#fonv-panel button.sw { width:100%; justify-content:space-between; text-align:left; padding:6px 12px; }',
    '#fonv-panel .sw small { display:block; color:#b39d7c; font-size:12px; }',
    '#fonv-panel .sw i { flex:none; width:44px; height:26px; border-radius:13px; background:#4a3a2a; position:relative; transition:background .15s; }',
    '#fonv-panel .sw i::after { content:""; position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#f1e3c8; transition:left .15s; }',
    '#fonv-panel .sw.on i { background:#e8a03c; } #fonv-panel .sw.on i::after { left:21px; }',
    '#fonv-panel details { margin-top:12px; } #fonv-panel summary { cursor:pointer; color:#b39d7c; font-size:13px; text-transform:uppercase; letter-spacing:.06em; padding:6px 2px; }',
    '#fonv-busy { position:fixed; inset:0; z-index:72; background:rgba(10,8,6,.86); color:#f1e3c8; display:flex; align-items:center; justify-content:center;',
    '  font:17px/1.45 -apple-system,system-ui,sans-serif; text-align:center; padding:24px; }',
    '#fonv-busy .sp { width:36px; height:36px; border-radius:50%; border:3px solid rgba(232,160,60,.25); border-top-color:#e8a03c; margin:0 auto 14px; animation:fonvspin 0.9s linear infinite; }',
    '@keyframes fonvspin { to { transform:rotate(360deg); } }',
    '#fonv-panel[hidden] { display:none; }',
    // Teile der öffentlichen Website (Reiter, Chat, Erklärtext, Links auf Seiten, die es hier nicht gibt)
    '#tabs, #chat, #about, #howmade, #sitenav { display:none !important; }',
    '#fonv-lost { position:fixed; inset:0; z-index:70; background:rgba(10,8,6,.88); color:#f1e3c8; display:flex; align-items:center; justify-content:center;',
    '  font:16px/1.45 -apple-system,system-ui,sans-serif; text-align:center; padding:24px; }',
    '#fonv-lost div { max-width:460px; } #fonv-lost h3 { font-size:20px; margin:0 0 10px; } #fonv-lost .muted { color:#b39d7c; font-size:13px; }',
    '#fonv-lost button { min-height:48px; border:0; border-radius:12px; background:#e8a03c; color:#1a1410; font:600 16px -apple-system,system-ui,sans-serif; padding:0 22px; }',
    'html.fonv-notouch #touch { display:none !important; }',
    'html.fonv-notouch #screen { pointer-events:auto !important; }',
    'html.fonv-touch.fonv-notouch #screen { cursor:none; }',
    'html.fonv-touch.fonv-clean #fonv-btn { opacity:.55; width:64px; height:30px; border-radius:15px; line-height:30px; font-size:18px; }',
    '#fonv-panel h3 { margin:12px 0 6px; font-size:13px; text-transform:uppercase; letter-spacing:.06em; color:#b39d7c; }',
    '#fonv-panel .g { display:grid; grid-template-columns:1fr 1fr; gap:8px; }',
    '#fonv-panel button, #fonv-panel a.b { min-height:44px; border:0; border-radius:10px; background:#3a2c20; color:#f1e3c8;',
    '  font:inherit; text-align:center; text-decoration:none; display:flex; align-items:center; justify-content:center; padding:0 10px; }',
    '#fonv-panel .accent { background:#e8a03c; color:#1a1410; font-weight:600; }',
    '#fonv-panel form { display:flex; gap:8px; margin-top:8px; }',
    '#fonv-panel input { flex:1; min-height:44px; border-radius:10px; border:1px solid #4a3a2a; background:#1a1410; color:#f1e3c8;',
    '  padding:0 10px; font:inherit; }',
    '#fonv-panel .muted { color:#b39d7c; font-size:13px; margin:6px 0; }',
    '#fonv-toast { position:fixed; bottom:calc(env(safe-area-inset-bottom) + 16px); left:50%; transform:translateX(-50%); z-index:61;',
    '  background:rgba(26,20,16,.95); color:#f1e3c8; padding:10px 16px; border-radius:10px; font:14px -apple-system,system-ui,sans-serif;',
    '  transition:opacity .3s; pointer-events:none; }',
  ].join('\n');

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var toastTimer = 0;
  function toast(text, ms) {
    var t = document.getElementById('fonv-toast') || document.body.appendChild(el('div', { id: 'fonv-toast' }));
    t.textContent = text;
    t.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.style.opacity = '0'; }, ms || 2200);
  }

  // ---- Anzeige: Vollbild / Fenster / Mit Leiste ------------------------------------------------------------
  function mode() {
    var m = store.get('fonv.display');
    if (m === 'fullscreen' || m === 'window' || m === 'classic') return m;
    return store.get('fonv.borderless') === '0' ? 'classic' : 'fullscreen';   // ältere Einstellung übernehmen
  }
  function setMode(m) {
    store.set('fonv.display', m);
    var clean = m !== 'classic';
    document.documentElement.classList.toggle('fonv-borderless', clean);
    document.documentElement.classList.toggle('fonv-clean', clean);
    if (m === 'fullscreen' && !isFullscreen()) enterFullscreen();
    if (m !== 'fullscreen' && isFullscreen()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  }
  function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function enterFullscreen(quiet) {
    var d = document.documentElement;
    var fail = function () { if (!quiet) toast('Vollbild nicht möglich – App zum Home-Bildschirm hinzufügen'); };
    if (d.requestFullscreen) d.requestFullscreen({ navigationUI: 'hide' }).catch(fail);
    else if (d.webkitRequestFullscreen) d.webkitRequestFullscreen();
    else fail();
  }
  function toggleFullscreen() {
    if (isFullscreen()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else enterFullscreen();
  }

  // ---- Cheats --------------------------------------------------------------------------------------------
  var cheats = [];
  function runCommand(cmd) {
    var M = window.Module;
    if (!M || !M.ccall || !M._fnv_boot) { toast('Das Spiel läuft noch nicht'); return; }
    try {
      M.ccall('fnv_console', null, ['string'], [cmd]);
      toast('✓ ' + cmd);
    } catch (e) { toast('Fehler: ' + e); }
  }
  function unlock(pw) {
    return fetch('./api/cheats/unlock', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'X-FONV': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }),
    }).then(function (r) { return r.json().then(function (b) { if (!r.ok) throw new Error(b.error || 'Fehler'); return b; }); });
  }

  // ---- Spielstände hochladen -------------------------------------------------------------------------------
  // window.fnvSaves (Spielseite): list() = .fos-Dateien, die dieser Tab hält {path, size, mtime}; read(path) = Bytes
  var uploaded = {}, lastSeen = {}, saving = false;
  var CH = 8 << 20;
  function post(url, body) { return fetch(url, { method: 'POST', credentials: 'same-origin', body: body || null }); }
  async function upload(path, bytes) {
    // erst unter anderem Namen hochladen, dann umbenennen: bricht der Upload ab, bleibt der bisherige Stand heil
    var p = encodeURIComponent(path + '.up');
    var r = await post('/fs/truncate?p=' + p);
    if (!r.ok) throw new Error('Server ' + r.status);
    for (var off = 0; off < bytes.length; off += CH) {
      r = await post('/fs/write?p=' + p + '&o=' + off, bytes.subarray(off, off + CH));
      if (!r.ok) throw new Error('Server ' + r.status);
    }
    r = await post('/fs/rename?p=' + p + '&q=' + encodeURIComponent(path));
    if (!r.ok) throw new Error('Server ' + r.status);
  }
  // force (Tab wird verlassen): nicht erst den nächsten Durchlauf abwarten – iPadOS friert den Tab gleich ein
  async function syncSaves(force) {
    if (saving || !window.fnvSaves) return;
    saving = true;
    try {
      var list = window.fnvSaves.list();
      for (var i = 0; i < list.length; i++) {
        var f = list[i], sig = f.size + '|' + f.mtime;
        if (uploaded[f.path] === sig) continue;
        if (lastSeen[f.path] !== sig) {
          lastSeen[f.path] = sig;
          // erst hochladen, wenn fertig geschrieben: gleich nur, wenn die Datei seit 2 s unverändert ist
          if (!(force === true && Date.now() / 1000 - f.mtime >= 2)) continue;
        }
        var bytes = window.fnvSaves.read(f.path);
        if (!bytes) continue;
        await upload(f.path, bytes);
        uploaded[f.path] = sig;
        toast('Spielstand gesichert: ' + f.path.slice(f.path.lastIndexOf('/') + 1).replace(/\.fos$/i, ''));
      }
    } catch (e) {
      console.warn('[fonv] Spielstand hochladen:', e);       // nächster Versuch in ein paar Sekunden
    }
    saving = false;
  }

  // ---- Anmeldung -----------------------------------------------------------------------------------------
  // Nach einem Netzwechsel kennt der Server die Anmeldung manchmal nicht mehr (401): dann nach ein paar Sekunden zur
  // Startseite, wo der Browser wieder nach Name und Passwort fragt. Ohne Netz (offline) bleibt das Spiel einfach offen.
  // Kommt das Spiel vom Gerät, läuft es ohne Server weiter: dann nur ein Hinweis (Spielstände bleiben auf dem Gerät),
  // neu anmelden über Menü ☰ -> Zur App. Gestreamt geht ohne Anmeldung nichts mehr: erst beim zweiten 401 in Folge
  // (kein Ausrutscher) die Spielstände sichern, was noch geht, und zur Anmeldung.
  var leaving = false, authLost = 0;
  function checkAuth() {
    if (leaving) return;
    fetch('./api/me', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      if (leaving) return;
      if (r.status !== 401) {
        if (authLost) toast('Wieder angemeldet – Spielstände werden gesichert');
        authLost = 0;
        return;
      }
      authLost++;
      if (window.fonvLocal) { toast('Anmeldung abgelaufen – Spielstände bleiben auf dem Gerät. Neu anmelden: Menü ☰ → Zur App', 8000); return; }
      if (authLost < 2) { toast('Anmeldung abgelaufen – Spielstände werden gerade nicht gesichert', 8000); return; }
      leaving = true;
      toast('Anmeldung abgelaufen – gleich geht es zur Anmeldung', 6000);
      setTimeout(function () { location.replace('./?login=' + Date.now()); }, 5000);
    }, function () { /* offline */ });
  }

  // ---- Eingabe: Tastatur und Touch zugleich, Touch-Steuerung abschaltbar ------------------------------------
  // Die Spielseite nimmt Tasten nur an, wenn die Spielfläche den Fokus hat – mit Touch-Steuerung bekommt sie ihn nie
  // (iPad mit Tastatur). Deshalb hier: Tasten von überall ans Spiel (DirectInput-Codes wie in der Spielseite).
  var DIK = { Escape: 1, Digit1: 2, Digit2: 3, Digit3: 4, Digit4: 5, Digit5: 6, Digit6: 7, Digit7: 8, Digit8: 9, Digit9: 10,
    Digit0: 11, Minus: 12, Equal: 13, Backspace: 14, Tab: 15, KeyQ: 16, KeyW: 17, KeyE: 18, KeyR: 19, KeyT: 20, KeyY: 21,
    KeyU: 22, KeyI: 23, KeyO: 24, KeyP: 25, BracketLeft: 26, BracketRight: 27, Enter: 28, ControlLeft: 29, KeyA: 30,
    KeyS: 31, KeyD: 32, KeyF: 33, KeyG: 34, KeyH: 35, KeyJ: 36, KeyK: 37, KeyL: 38, Semicolon: 39, Quote: 40,
    Backquote: 41, ShiftLeft: 42, Backslash: 43, KeyZ: 44, KeyX: 45, KeyC: 46, KeyV: 47, KeyB: 48, KeyN: 49, KeyM: 50,
    Comma: 51, Period: 52, Slash: 53, ShiftRight: 54, NumpadMultiply: 55, AltLeft: 56, Space: 57, CapsLock: 58, F1: 59,
    F2: 60, F3: 61, F4: 62, F5: 63, F6: 64, F7: 65, F9: 67, F10: 68, Numpad7: 71, Numpad8: 72, Numpad9: 73,
    NumpadSubtract: 74, Numpad4: 75, Numpad5: 76, Numpad6: 77, NumpadAdd: 78, Numpad1: 79, Numpad2: 80, Numpad3: 81,
    Numpad0: 82, NumpadDecimal: 83, F11: 87, F12: 88, NumpadEnter: 156, ControlRight: 157, NumpadDivide: 181,
    AltRight: 184, Home: 199, ArrowUp: 200, PageUp: 201, ArrowLeft: 203, ArrowRight: 205, End: 207, ArrowDown: 208,
    PageDown: 209, Insert: 210, Delete: 211 };
  function touchOn() { return store.get('fonv.touch') !== '0'; }
  function setTouch(on) {
    store.set('fonv.touch', on ? '1' : '0');
    document.documentElement.classList.toggle('fonv-notouch', !on);
    // losgelassene Tasten/Stick: die Spielseite räumt bei "blur" auf
    if (!on) window.dispatchEvent(new Event('blur'));
  }
  function inputInit() {
    var canvas = document.getElementById('screen');
    if (TOUCH && !touchOn()) document.documentElement.classList.add('fonv-notouch');
    var typing = function (e) {
      var t = e.target;
      if (!(t instanceof Node)) return false;
      return t === canvas || (panel && panel.contains(t)) || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) || (t && t.isContentEditable);
    };
    var keyTo = function (e, down) {
      var d = DIK[e.code], M = window.Module;
      if (e.metaKey) {                                          // iPad-Tastaturen ohne Esc: Cmd+Punkt
        // antippen statt halten: das Loslassen kommt mit gedrückter Cmd-Taste nicht verlässlich an
        if (e.code === 'Period' && down && !e.repeat && M && M._fnv_key && !(panel && e.target instanceof Node && panel.contains(e.target))) {
          e.preventDefault();
          M._fnv_key(1, 1);
          setTimeout(function () { M._fnv_key(1, 0); }, 120);
        }
        return;
      }
      if (!d || !M || !M._fnv_key || typing(e)) return;   // Spielfläche mit Fokus: das macht die Spielseite
      e.preventDefault();
      if (!(down && e.repeat)) M._fnv_key(d, down ? 1 : 0);
    };
    window.addEventListener('keydown', function (e) { keyTo(e, true); });
    window.addEventListener('keyup', function (e) { keyTo(e, false); });
    // ---- Zeiger im Menü: genau dorthin, wo getippt/gezeigt wird ---------------------------------------------
    // Das Spiel kennt nur Mausbewegungen (relativ, beschleunigt). Wo sein Zeiger steht und ob ein Menü offen ist,
    // steht im Speicher der FalloutNV.exe 1.4.0.525 (InterfaceManager 0x11D8A80: Zeiger x +0x38, y +0x40 in
    // 1280x720; Menü offen: 0x11DEA2B). Damit regeln wir nach: Stand lesen, Bewegung senden, wieder lesen.
    // Passen die Werte nicht (andere Spielversion), bleibt alles beim Verhalten der Spielseite.
    var ui = function () {
      var M = window.Module;
      if (!M || !M.HEAPU8 || !M._fnv_mouse) return null;
      var dv = new DataView(M.HEAPU8.buffer), ptr = dv.getUint32(0x11D8A80, true);
      if (!ptr || ptr + 0x44 > M.HEAPU8.length) return null;
      var x = dv.getFloat32(ptr + 0x38, true), y = dv.getFloat32(ptr + 0x40, true);
      if (!(x >= -8 && x <= canvas.width + 8 && y >= -8 && y <= canvas.height + 8)) return null;
      return { menu: M.HEAPU8[0x11DEA2B] === 1, x: x, y: y };
    };
    var want = null, moving = false;
    var units = function (e) {                                  // Bildpunkte -> Mauseinheiten (gemessen: ~0,065·d²)
      var n = Math.abs(e);
      if (n < 1.5) return 0;
      var v = n < 12 ? Math.max(1, Math.round(n / 0.9)) : Math.round(Math.sqrt(n / 0.065) * 0.8);
      return e < 0 ? -v : v;
    };
    var step = function () {
      var u = ui(), w = want;
      if (!u || !w) { moving = false; want = null; if (w && w.done) w.done(); return; }
      var ex = w.x - u.x, ey = w.y - u.y;
      if ((Math.abs(ex) < 4 && Math.abs(ey) < 4) || ++w.n > 12) { moving = false; want = null; if (w.done) w.done(); return; }
      moving = true;
      window.Module._fnv_mouse(units(ex), units(ey), 0, -1, 0);
      var t0 = performance.now();
      (function wait() {                                         // bis das Spiel die Bewegung verarbeitet hat
        var c = ui();
        if (!c || c.x !== u.x || c.y !== u.y || performance.now() - t0 > 160) step(); else setTimeout(wait, 10);
      })();
    };
    var moveTo = function (x, y, done) {
      want = { x: x, y: y, n: 0, done: done || (want && want.done) };
      if (!moving) step();
    };
    var gamePoint = function (e) {
      var r = canvas.getBoundingClientRect();
      var w = canvas.width, h = canvas.height;                 // die Auflösung, in der das Spiel rechnet (z. B. 960x540)
      return { x: Math.max(0, Math.min(w, (e.clientX - r.left) / r.width * w)), y: Math.max(0, Math.min(h, (e.clientY - r.top) / r.height * h)) };
    };
    var press = function (button, down) { var M = window.Module; if (M && M._fnv_mouse) M._fnv_mouse(0, 0, 0, button, down ? 1 : 0); };

    // Touch im Menü: Finger setzt den Zeiger und drückt, Ziehen zieht (Regler, Bildlaufleisten), Loslassen lässt los.
    // Im Spiel selbst (kein Menü) bleibt die Touch-Steuerung der Spielseite: Stick, Umsehen, Tippen = Feuer.
    var pad = document.getElementById('touch'), finger = null;
    if (pad && canvas) {
      pad.addEventListener('pointerdown', function (e) {
        var u = ui();
        if (e.pointerType === 'mouse' || finger || !u || !u.menu || e.target.closest('button')) return;
        e.stopImmediatePropagation(); e.preventDefault();
        var au = window.fnvAudio;                               // das erledigt sonst die Spielseite beim Antippen
        if (au && au.ctx && au.ctx.state !== 'running') au.ctx.resume();
        try { pad.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
        finger = { id: e.pointerId, down: false, up: false, at: 0 };
        var g = gamePoint(e), f = finger;
        moveTo(g.x, g.y, function () {
          setTimeout(function () {                              // kurz stehen lassen: das Menü hebt den Eintrag erst hervor
            press(0, true); f.down = true; f.at = performance.now();
            if (f.up) setTimeout(function () { press(0, false); }, 90);
          }, 60);
        });
      }, true);
      pad.addEventListener('pointermove', function (e) {
        if (!finger || e.pointerId !== finger.id) return;
        e.stopImmediatePropagation();
        if (finger.down) { var g = gamePoint(e); moveTo(g.x, g.y); }
      }, true);
      var lift = function (e) {
        if (!finger || e.pointerId !== finger.id) return;
        e.stopImmediatePropagation();
        var f = finger;
        finger = null;
        f.up = true;
        if (f.down) setTimeout(function () { press(0, false); }, Math.max(0, 90 - (performance.now() - f.at)));
      };
      ['pointerup', 'pointercancel'].forEach(function (ev) { pad.addEventListener(ev, lift, true); });
    }

    // Maus/Trackpad ohne Zeigersperre (Safari am iPad kennt sie nicht): im Menü folgt der Spielzeiger dem Mauszeiger
    // genau, im Spiel dreht die Bewegung die Sicht. Mit Zeigersperre (PC) macht das die Spielseite selbst.
    if (canvas) {
      var btn = function (e) { return e.button === 2 ? 1 : e.button === 1 ? 2 : 0; };
      var free = function (e) { return e.pointerType === 'mouse' && document.pointerLockElement !== canvas && (TOUCH || !canvas.requestPointerLock); };
      var mouseMove = function (e) {
        if (!free(e)) return;
        var u = ui();
        if (u && u.menu) { var g = gamePoint(e); moveTo(g.x, g.y); }
        else if (window.Module && window.Module._fnv_mouse) window.Module._fnv_mouse(e.movementX || 0, e.movementY || 0, 0, -1, 0);
      };
      canvas.addEventListener('pointermove', mouseMove);
      canvas.addEventListener('pointerdown', function (e) {
        if (!free(e)) return;
        var u = ui(), b = btn(e);
        if (u && u.menu) { var g = gamePoint(e); moveTo(g.x, g.y, function () { press(b, true); }); } else press(b, true);
      });
      canvas.addEventListener('pointerup', function (e) { if (free(e)) setTimeout(function () { press(btn(e), false); }, 90); });
      canvas.addEventListener('contextmenu', function (e) { if (TOUCH) e.preventDefault(); });
    }

    // Tastatur oder Maus benutzt: Touch-Steuerung ausblenden; Finger auf dem Bild: wieder einblenden
    // (nur wenn sie im Menü nicht ganz ausgeschaltet ist)
    if (TOUCH) {
      var auto = function (hide) {
        if (!touchOn()) return;
        var c = document.documentElement.classList;
        if (c.contains('fonv-notouch') === hide) return;
        c.toggle('fonv-notouch', hide);
        if (hide) window.dispatchEvent(new Event('blur'));
        toast(hide ? 'Tastatur/Maus: Touch-Steuerung ausgeblendet' : 'Touch-Steuerung eingeblendet');
      };
      window.addEventListener('keydown', function (e) { if (DIK[e.code] && !typing(e)) auto(true); });
      document.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') auto(true);
        else if (!(panel && panel.contains(e.target)) && e.target !== btnEl()) auto(false);
      }, true);
    }
  }
  function btnEl() { return document.getElementById('fonv-btn'); }

  // ---- Spiel-Zustand, Schnellspeichern, Beenden ----------------------------------------------------------------
  // Menü offen (Pause, Pip-Boy, Dialog, Hauptmenü): Kennzeichen im Speicher der FalloutNV.exe 1.4.0.525 (siehe ui()).
  function menuOpen() {
    var M = window.Module;
    try { return !!(M && M.HEAPU8 && M.HEAPU8[0x11DEA2B] === 1); } catch (e) { return true; }
  }
  // Speicher-Wächter: wird der Spielspeicher knapp, die eigene Aufräumfunktion des Spiels (pcb = PurgeCellBuffers)
  // aufrufen – sie gibt zwischengespeicherte Gebiete frei, sodass neue Gebiete diesen Platz nutzen statt neuen.
  // Auf dem iPad schließt das System den Tab, wenn er zu viel belegt (Protokoll: Abbruch ohne Fehlermeldung bei
  // 2,4 GB Grenze bei 1,9 GB belegt). Nur in der Welt, höchstens alle 2 Minuten.
  var memGuardAt = 0;
  function memGuard() {
    var M = window.Module, R = window.fnvReport;
    try {
      var s = R && R.samples && R.samples[R.samples.length - 1];
      if (!M || !M._fnv_heap_used || !M._sbrk || !s || s.stage < 3 || menuOpen() || Date.now() - memGuardAt < 120000) return;
      var used = (M._fnv_heap_used() >>> 0) / 1024, brk = (M._sbrk(0) >>> 0) / 1048576;
      // die Grenze des Spielspeichers sinkt nie: nur auslösen, wenn sie seit dem letzten Aufräumen gewachsen ist
      if (used < 1750 && !(brk >= 2450 && brk - (memGuard.brkAt || 0) >= 64)) return;
      memGuardAt = Date.now();
      memGuard.brkAt = brk;
      M.ccall('fnv_console', null, ['string'], ['pcb']);
      memGuard.runs = (memGuard.runs || 0) + 1;
    } catch (e) { /* egal */ }
  }
  function tapKey(k) {
    var M = window.Module;
    if (!M || !M._fnv_key) return;
    M._fnv_key(k, 1);
    setTimeout(function () { M._fnv_key(k, 0); }, 120);
  }
  var busyEl = null;
  function busy(text, buttons) {
    if (!busyEl) { busyEl = el('div', { id: 'fonv-busy' }); document.body.appendChild(busyEl); }
    busyEl.innerHTML = '<div style="max-width:460px">' + (buttons ? '' : '<div class="sp"></div>') + '<p>' + text + '</p>' +
      (buttons || '') + '</div>';
    busyEl.hidden = false;
    return busyEl;
  }
  function newestSave() {
    var l = window.fnvSaves ? window.fnvSaves.list() : [];
    return l.reduce(function (a, f) { return !a || f.mtime > a.mtime ? f : a; }, null);
  }
  // Schnellspeichern (F5) und warten, bis der neue Stand auf dem Server liegt. false: das Spiel hat nicht gespeichert
  // (geht nicht in Menüs, Dialogen, im Kampf) oder der Upload kam nicht durch.
  async function quickSave(timeoutMs) {
    if (!window.fnvSaves || !window.Module || !window.Module._fnv_key) return false;
    var before = newestSave(), t0 = Date.now() / 1000;
    tapKey(63);
    var deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise(function (r) { setTimeout(r, 700); });
      var n = newestSave();
      if (!n || n.mtime < t0 - 1 || (before && n.path === before.path && n.mtime === before.mtime && n.size === before.size)) continue;
      await syncSaves(true);
      if (uploaded[n.path] === n.size + '|' + n.mtime) return n.path.slice(n.path.lastIndexOf('/') + 1).replace(/\.fos$/i, '');
    }
    return false;
  }
  var exiting = false;
  async function leaveGame(save) {
    if (exiting) return;
    exiting = true;
    panel.hidden = true;
    var name = false;
    if (save) {
      busy('Spielstand wird gesichert …');
      name = await quickSave(12000);
    }
    busy(save && !name ? 'Schnellspeichern ging gerade nicht (Menü, Dialog oder Kampf). Bisherige Spielstände werden hochgeladen …'
      : 'Spielstände werden hochgeladen …');
    await syncSaves(true);
    if (save && !name) await new Promise(function (r) { setTimeout(r, 2500); });
    if (window.fonvBlackBox) window.fonvBlackBox.clean('verlassen');
    location.href = './';
  }
  // das Spiel hat sich selbst beendet (Hauptmenü -> Quit): ExitProcess im Protokoll der Engine
  function onGameExit() {
    if (exiting) return;
    exiting = true;
    busy('Spiel beendet – zurück zur App …');
    if (window.fonvBlackBox) window.fonvBlackBox.clean('beendet');
    syncSaves(true).then(function () { setTimeout(function () { location.href = './'; }, 800); }, function () { location.href = './'; });
  }

  // App gewechselt, Bildschirm aus: im Spiel pausieren (Esc), damit nichts weiterläuft, während niemand zusieht –
  // spart Akku und Wärme. Zurück geht es mit einem Tipp auf "Weiter".
  var pausedForBackground = false;
  function onHidden() {
    if (!document.hidden || exiting || gpuLost) return;
    if (store.get('fonv.autopause') !== '0' && window.fnvBoot && window.fnvBoot.ready && !menuOpen()) { tapKey(1); pausedForBackground = true; }
    syncSaves(true);
  }

  // ---- Grafikeinheit ausgefallen -----------------------------------------------------------------------------
  // Geht dem Gerät der Grafikspeicher aus (iPad), verliert die Seite ihre Grafikeinheit: das Bild friert ein, das
  // Spiel selbst läuft weiter. Statt eines eingefrorenen Bildes: sagen, was los ist, und neu laden lassen.
  // Das Spiel selbst läuft danach weiter: deshalb zuerst schnellspeichern und hochladen, dann neu laden lassen.
  var gpuLost = false;
  async function gpuLostShow(why) {
    if (gpuLost || exiting) return;
    gpuLost = true;
    if (panel) panel.hidden = true;
    var box = el('div', { id: 'fonv-lost' }, '<div><h3>Die Grafik ist ausgefallen</h3><p id="fonv-lost-t">Spielstand wird gesichert …</p>' +
      '<p class="muted">' + esc(why).slice(0, 160) + '</p><p><button class="accent" id="fonv-reload" hidden>Spiel neu laden</button> ' +
      '<a href="./" style="color:#e8a03c;margin-left:10px">Zur App</a></p></div>');
    document.body.appendChild(box);
    document.getElementById('fonv-reload').addEventListener('click', function () { location.reload(); });
    var name = menuOpen() ? false : await quickSave(15000);
    await syncSaves(true);
    document.getElementById('fonv-lost-t').textContent = name
      ? 'Gesichert als „' + name + '“. Nach dem Neuladen: Hauptmenü → Weiter.'
      : 'Schnellspeichern ging gerade nicht (Menü, Dialog oder Kampf). Deine bisherigen Spielstände sind gesichert.';
    document.getElementById('fonv-reload').hidden = false;
  }

  // ---- Diagnose-Protokoll ---------------------------------------------------------------------------------
  // Alle paar Sekunden eine Zeile über den Zustand des Spiels in den eigenen Ordner auf dem Server
  // (Einstellungen/Spielstände: FONV-Diagnose/<Start>.txt). Schließt der Browser den Tab (iPad: zu wenig Speicher),
  // läuft kein Code mehr – die letzte Zeile zeigt dann, was das Spiel gerade tat. Nur eigene Daten, nur eigener Server.
  var diag = { name: '/docs/FONV-Diagnose/' + new Date().toISOString().replace(/[:.]/g, '-') + '.txt', off: 0, n: 0, sig: '', lines: [], errs: [], busy: false, t0: Date.now() };
  function diagHook() {
    var rep = window.fnvReport;
    if (rep && rep.add && !rep.fonv) {
      var add = rep.add;
      rep.fonv = true;
      rep.add = function (kind, m) {
        var line = String(m);
        if (/^\[web\] ExitProcess\(/.test(line)) onGameExit();
        if (/device lost|popErrorScope|^gpu: |abort|OOM|out of memory/i.test(line)) {
          if (diag.errs.length < 12) diag.errs.push(line.slice(0, 300));
          diagErrs.push(line.slice(0, 200));
          if (/device lost/i.test(line)) gpuLostShow(line);
        } else if (!/^\[(vorbis|d3d9|mmio|dsound)\]|^renderer: /.test(line)) { diag.lines.push(line.slice(0, 160)); if (diag.lines.length > 8) diag.lines.shift(); }
        if (!/GetProcAddress|reservation/.test(line)) { bbLines.push(line.slice(0, 160)); if (bbLines.length > 20) bbLines.shift(); }
        return add.apply(this, arguments);
      };
    }
    window.addEventListener('error', function (e) { diag.errs.push(String(e.message || e.type).slice(0, 200)); diagErrs.push(String(e.message || e.type).slice(0, 200)); diagTick(true); blackBox(); });
    window.addEventListener('unhandledrejection', function (e) {
      var why = String((e.reason && e.reason.message) || e.reason);
      if (diag.errs.length < 12) diag.errs.push(why.slice(0, 200));
      if (/popErrorScope|device (is )?lost/i.test(why)) gpuLostShow(why);
    });
    document.addEventListener('visibilitychange', function () { diagTick(true); });
  }
  // Wo ist der Spieler? (FalloutNV.exe 1.4.0.525: g_thePlayer 0x11DEA3C, Referenz: Position +0x30, Zelle +0x40;
  // Zelle: Name +0x1C, Weltraum +0xC0, dessen Name +0x1C) – "Lucky 38 Casino" oder Weltraum "The Strip" mit Koordinaten
  function where() {
    var M = window.Module;
    if (!M || !M.HEAPU8) return null;
    try {
      var H = M.HEAPU8, dv = new DataView(H.buffer), u = function (a) { return dv.getUint32(a, true); }, f = function (a) { return dv.getFloat32(a, true); };
      var str = function (p) { if (!p || p > H.length - 80) return ''; var t = ''; for (var i = 0; i < 80; i++) { var c = H[p + i]; if (!c) break; if (c < 32 || c > 126) return t + '?'; t += String.fromCharCode(c); } return t; };
      var pl = u(0x011DEA3C);
      if (!pl || pl > H.length - 0x48) return null;
      var cell = u(pl + 0x40), out = { x: Math.round(f(pl + 0x30)), y: Math.round(f(pl + 0x34)), z: Math.round(f(pl + 0x38)) };
      if (cell && cell < H.length - 0xC4) { out.cell = str(u(cell + 0x1C)); var ws = u(cell + 0xC0); out.ws = ws && ws < H.length - 0x20 ? str(u(ws + 0x1C)) : ''; }
      return out;
    } catch (e) { return null; }
  }
  // Grafik: Anzahl Texturen/Puffer/Pipelines und geschätzter Grafikspeicher der Texturen (MB)
  function gpuStat() {
    var r = window.renderer;
    if (!r || !r.textures) return null;
    var bytes = 0;
    try {
      r.textures.forEach(function (t) {
        var g = t.gpu; if (!g) return;
        var fmt = String(g.format || ''), bpp = /^bc1|^bc4/.test(fmt) ? 0.5 : /^bc/.test(fmt) ? 1 : /32float/.test(fmt) ? 16 : /16float|rg32/.test(fmt) ? 8 : 4;
        bytes += g.width * g.height * (g.depthOrArrayLayers || 1) * bpp * (g.mipLevelCount > 1 ? 1.33 : 1);
      });
    } catch (e) { /* egal */ }
    return { tex: r.textures.size, buf: r.buffers ? r.buffers.size : 0, pipes: r.pipelines ? r.pipelines.size : 0, texMB: Math.round(bytes / 1048576) };
  }
  // Flugschreiber (crash.js): alle 2 s der Zustand, damit ein Abbruch ohne Meldung (iPad) beim nächsten Start gemeldet wird
  var bbLines = [];
  function blackBox() {
    var B = window.fonvBlackBox;
    if (!B || exiting) return;
    var b = window.fnvBoot || {}, M = window.Module, smp = window.fnvReport && window.fnvReport.samples, last = smp && smp[smp.length - 1];
    var snap = { v: 1, diag: diag.name, page: location.pathname, s: Math.round((Date.now() - diag.t0) / 1000), stage: b.stage, ready: !!b.ready,
      fps: last ? last.fps : undefined, hidden: document.hidden, where: where(), gpu: gpuStat(), lines: bbLines.slice(-12), errs: diagErrs.slice(-6),
      quality: b.quality, local: !!window.fonvLocal, pcb: memGuard.runs || 0, gpuLost: !!gpuLost };
    try { if (M && M._sbrk) snap.brkMB = Math.round((M._sbrk(0) >>> 0) / 1048576); if (M && M._fnv_heap_used) snap.usedMB = Math.round((M._fnv_heap_used() >>> 0) / 1024); } catch (e) { /* egal */ }
    var pm = performance.memory; if (pm) snap.jsMB = Math.round(pm.usedJSHeapSize / 1048576);
    B.beat(snap);
  }
  var diagErrs = [];
  function diagTick(force) {
    if (diag.busy || diag.n > 3000) return;
    var b = window.fnvBoot || {}, P = window.PThread, pm = performance.memory;
    var st = document.getElementById('status');
    var e = {
      s: Math.round((Date.now() - diag.t0) / 1000), text: b.text, stage: b.stage, mb: Math.round((b.kb || 0) / 1024), retries: b.retries,
      status: st ? st.textContent : '', fail: b.failText, hidden: document.hidden, local: !!window.fonvLocal,
      threads: P ? P.runningWorkers.length + '/' + (P.runningWorkers.length + P.unusedWorkers.length) : '',
      jsMB: pm ? Math.round(pm.usedJSHeapSize / 1048576) : undefined, errs: diag.errs.splice(0), log: diag.lines.splice(0),
    };
    if (diag.n === 0) e.dev = { ua: navigator.userAgent, page: location.pathname + location.search, w: innerWidth, h: innerHeight, dpr: devicePixelRatio,
      cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory, touch: navigator.maxTouchPoints, quality: b.quality, env: window.fonvEnv,
      standalone: !!navigator.standalone, display: mode() };
    // belegter Spiel-Speicher (Obergrenze des Heaps, sbrk) und offene Musikstücke: zeigt, ob über die Zeit etwas wächst
    try { var Mo = window.Module; if (Mo && Mo._sbrk) e.heapMB = Math.round((Mo._sbrk(0) >>> 0) / 1048576); if (Mo && Mo._fnv_heap_used) e.usedMB = Math.round((Mo._fnv_heap_used() >>> 0) / 1024); if (memGuard.runs) e.pcb = memGuard.runs; } catch (er) { /* egal */ }
    try { if (window.fnvAudio && window.fnvAudio.tracks) e.music = window.fnvAudio.tracks.size; } catch (er) { /* egal */ }
    e.where = where(); e.gpu = gpuStat();
    e.res = (function () { var c = document.getElementById('screen'); return c ? c.width + 'x' + c.height : ''; })();
    var sig = [e.text, e.stage, e.mb, e.fail, e.hidden, e.status.replace(/\d+ fps/, 'fps'), e.where && (e.where.cell || e.where.ws)].join('|');
    if (!force && sig === diag.sig && !e.errs.length && !e.log.length && diag.n % 6 !== 0) { diag.n++; return; }
    diag.sig = sig;
    diag.n++;
    var bytes = new TextEncoder().encode(JSON.stringify(e) + '\n');
    var off = diag.off;
    diag.off += bytes.length;
    diag.busy = true;
    // X-FONV-DL: am Service Worker vorbei direkt zum Server (das Protokoll soll auch dann ankommen, wenn er hängt)
    var opt = { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'X-FONV-DL': '1' } };
    var q = encodeURIComponent(diag.name);
    // beim ersten Mal die Datei anlegen (legt auch den Ordner an), danach nur anhängen
    diag.made = diag.made || fetch('/fs/truncate?p=' + q, opt);
    diag.made.then(function () { return fetch('/fs/write?p=' + q + '&o=' + off, Object.assign({ body: bytes }, opt)); })
      .then(function () { diag.busy = false; }, function () { diag.busy = false; });
  }

  // ---- Panel ---------------------------------------------------------------------------------------------
  var panel, btn;
  function sw(id, on, title, sub) {
    return '<button class="sw' + (on ? ' on' : '') + '" data-a="' + id + '"><span>' + title + (sub ? '<small>' + sub + '</small>' : '') + '</span><i></i></button>';
  }
  function paint() {
    var label = store.sget('fonv.cheats');
    var fpsTxt = (document.getElementById('status') || {}).textContent || '';
    var m = /(\d+) fps/.exec(fpsTxt);
    var html =
      '<div class="hd"><b>FALLOUT: NEW VEGAS</b><span>' + (m ? m[1] + ' fps' : '') + (window.fonvLocal ? ' · vom Gerät' : ' · gestreamt') + '</span></div>' +
      '<div class="row"><button class="accent big" data-a="close">Weiterspielen</button><button class="big" data-a="savequit">Speichern &amp; verlassen</button></div>' +
      '<div class="row three" style="margin-top:8px"><button data-key="1">Pause</button><button data-key="15">Pip-Boy</button><button data-key="63">Schnell&shy;speichern</button></div>' +
      '<h3>Anzeige</h3><div class="row three"><button data-a="fs"' + (mode() === 'fullscreen' ? ' class="accent"' : '') + '>Vollbild</button>' +
      '<button data-a="win"' + (mode() === 'window' ? ' class="accent"' : '') + '>Fenster</button>' +
      '<button data-a="classic"' + (mode() === 'classic' ? ' class="accent"' : '') + '>Mit Leiste</button></div>' +
      sw('battery', store.get('fonv.fps') === '30', 'Akku sparen', 'höchstens 30 Bilder/s, weniger Wärme') +
      sw('autopause', store.get('fonv.autopause') !== '0', 'Pause im Hintergrund', 'beim App-Wechsel automatisch pausieren') +
      (TOUCH ? sw('touch', touchOn(), 'Touch-Steuerung', 'Stick und Knöpfe; Tastatur und Maus gehen immer') : '') +
      '<p class="muted">' + (TOUCH ? 'iPad-Tastatur ohne Esc: Cmd + Punkt. ' : 'Menü: F8. ') + 'Schnellladen: F9.</p>' +
      '<details' + (label ? ' open' : '') + '><summary>Cheats</summary>';
    if (label) {
      html += '<div class="row">' + cheats.map(function (c) { return '<button data-cmd="' + esc(c.cmd) + '" title="' + esc(c.help) + '">' + esc(c.label) + '</button>'; }).join('') + '</div>' +
        '<form data-f="cmd"><input name="c" placeholder="Eigener Konsolenbefehl" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Los</button></form>' +
        '<p class="muted">Freigeschaltet: ' + esc(label) + '</p>';
    } else {
      html += '<form data-f="unlock"><input name="p" type="password" placeholder="Cheat-Passwort" autocomplete="off"><button class="accent">Freischalten</button></form>';
    }
    html += '</details><div class="row" style="margin-top:12px"><a class="b" href="./">Zur App (ohne Speichern)</a><button class="danger" data-a="quit">Spiel beenden</button></div>';
    panel.innerHTML = html;
  }
  function onClick(e) {
    var t = e.target.closest('button');
    if (!t) return;
    var a = t.getAttribute('data-a');
    if (a === 'fs') { if (mode() === 'fullscreen') toggleFullscreen(); else setMode('fullscreen'); }
    else if (a === 'win') setMode('window');
    else if (a === 'classic') setMode('classic');
    else if (a === 'touch') { setTouch(!touchOn()); toast(touchOn() ? 'Touch-Steuerung an' : 'Touch-Steuerung aus – Tastatur/Maus'); }
    else if (a === 'battery') { store.set('fonv.fps', store.get('fonv.fps') === '30' ? '60' : '30'); toast(store.get('fonv.fps') === '30' ? 'Akku sparen: höchstens 30 Bilder/s' : 'Volle Bildrate'); }
    else if (a === 'autopause') { store.set('fonv.autopause', store.get('fonv.autopause') === '0' ? '1' : '0'); }
    else if (a === 'savequit') { leaveGame(true); return; }
    else if (a === 'quit') {
      if (t.getAttribute('data-sure')) { leaveGame(false); return; }
      t.setAttribute('data-sure', '1'); t.textContent = 'Wirklich? Nochmal tippen'; return;
    }
    else if (a === 'close') {
      panel.hidden = true;
      if (pausedForBackground && menuOpen()) { tapKey(1); }
      pausedForBackground = false;
      return;
    }
    else if (t.hasAttribute('data-key')) {
      var k = +t.getAttribute('data-key');
      panel.hidden = true;
      tapKey(k);
      return;
    }
    else if (t.hasAttribute('data-cmd')) runCommand(t.getAttribute('data-cmd'));
    setTimeout(paint, 200);
  }
  function onSubmit(e) {
    e.preventDefault();
    var f = e.target;
    if (f.getAttribute('data-f') === 'cmd') { var c = f.c.value.trim(); if (c) runCommand(c); f.c.value = ''; }
    else unlock(f.p.value).then(function (b) { store.sset('fonv.cheats', b.label); toast('Cheats freigeschaltet'); paint(); }, function (err) { toast(err.message); });
  }

  function togglePanel() {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) { paint(); if (document.exitPointerLock) document.exitPointerLock(); }
  }

  function init() {
    document.head.appendChild(el('style', {}, css));
    var m = mode();
    document.documentElement.classList.toggle('fonv-borderless', m !== 'classic');
    document.documentElement.classList.toggle('fonv-clean', m !== 'classic');
    // Vollbild braucht eine Geste: beim ersten Tippen/Klicken/Tastendruck (z. B. auf "Start") einmal versuchen
    // pointerup statt pointerdown: nur das gilt bei Touch als Nutzer-Geste. Die App vom Home-Bildschirm ist schon
    // bildschirmfüllend; Esc soll niemanden zurück ins Vollbild ziehen.
    var fsTried = false;
    var installed = !!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
    ['pointerup', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function (e) {
        if (installed || fsTried || mode() !== 'fullscreen' || isFullscreen() || e.key === 'Escape') return;
        fsTried = true;
        enterFullscreen(true);
      }, true);
    });
    // F8: Menü auf/zu (vor dem Spiel abfangen)
    window.addEventListener('keydown', function (e) {
      if (e.key !== 'F8' && e.code !== 'F8') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      togglePanel();
    }, true);
    window.addEventListener('keyup', function (e) { if (e.key === 'F8' || e.code === 'F8') e.stopImmediatePropagation(); }, true);
    // Maus am oberen Rand: Menüknopf kurz zeigen
    var peekTimer = 0;
    document.addEventListener('mousemove', function (e) {
      if (e.clientY > 48) return;
      document.documentElement.classList.add('fonv-peek');
      clearTimeout(peekTimer);
      peekTimer = setTimeout(function () { document.documentElement.classList.remove('fonv-peek'); }, 2000);
    }, { passive: true });
    document.documentElement.classList.toggle('fonv-touch', TOUCH);
    btn = el('button', { id: 'fonv-btn', 'aria-label': 'Menü' }, '☰');
    panel = el('div', { id: 'fonv-panel', hidden: '' });
    document.body.appendChild(btn);
    document.body.appendChild(panel);
    // Eingaben im Menü nicht ans Spiel durchreichen
    ['keydown', 'keyup', 'keypress', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) { e.stopPropagation(); });
      btn.addEventListener(ev, function (e) { e.stopPropagation(); });
    });
    btn.addEventListener('click', togglePanel);
    setInterval(function () { syncSaves(); }, 3000);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', function (e) {
      syncSaves(true);
      // Seite wird verlassen (Link, Neu laden, Zurück) – kein Absturz. Nur Hintergrund ohne pagehide bleibt "unsauber".
      if (window.fonvBlackBox && !e.persisted) window.fonvBlackBox.clean('pagehide');
    });
    setInterval(blackBox, 2000);
    if (m !== 'classic') toast(TOUCH ? 'Menü: ☰ oben in der Mitte antippen' : 'Menü: F8 oder Maus an den oberen Rand');
    setInterval(checkAuth, 20000);
    inputInit();
    diagHook();
    diagTick(true);
    setInterval(diagTick, 5000);
    setInterval(memGuard, 15000);
    window.addEventListener('online', function () { setTimeout(checkAuth, 2000); });
    panel.addEventListener('click', onClick);
    panel.addEventListener('submit', onSubmit);
    document.addEventListener('fullscreenchange', function () { if (!panel.hidden) paint(); });
    document.addEventListener('webkitfullscreenchange', function () { if (!panel.hidden) paint(); });
    fetch('./cheats.json').then(function (r) { return r.json(); }).then(function (l) { cheats = l; }, function () { cheats = []; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
