// "Pet a cat online": Miel's clips one after another. Every sitting clip starts and ends in the same pose, so an answer can come at any moment.
// Nothing is sent anywhere; the count and the sound switch stay in this browser.
(function () {
  'use strict';
  var BASE = '/mirr-site/assets/pet/';
  var $ = function (id) { return document.getElementById(id); };
  var room = $('room'), cat = $('cat'), hearts = $('hearts'), hint = $('hint'), count = $('count'), ask = $('ask'), stage = document.querySelector('.stage');
  var front = $('va'), back = $('vb');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var store = { get: function (k) { try { return localStorage.getItem('catbeam.' + k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem('catbeam.' + k, v); } catch (e) {} } };
  var query = new URLSearchParams(location.search);

  // ---- clips
  var clips = {}, here = {};   // here: the clips that have arrived
  function clip(name) {
    if (!clips[name]) {
      clips[name] = fetch(BASE + 'v/' + name + '.mp4').then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then(function (b) { here[name] = true; return URL.createObjectURL(b.type ? b : new Blob([b], { type: 'video/mp4' })); })
        .catch(function () { delete clips[name]; return BASE + 'v/' + name + '.mp4'; });
    }
    return clips[name];
  }
  // One of these, and on a slow line one that is already here: an answer now beats a new one in ten seconds.
  function among(names) { var got = names.filter(function (n) { return here[n]; }); if (!got.length) got = names; return got[Math.floor(Math.random() * got.length)]; }
  var turn = 0, freeAt = 0;
  var wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  function firstFrame(v) {
    return new Promise(function (ok) {
      var done = false, go = function () { if (!done) { done = true; ok(); } };
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(go);
      v.addEventListener('timeupdate', go, { once: true });
      setTimeout(go, 900);
    });
  }
  // Puts a clip on the hidden player, waits for its first picture and lets it take over. false: something newer came first, or the browser refused.
  function show(name) {
    var mine = ++turn;
    return clip(name).then(function (src) { return wait(Math.max(0, freeAt - Date.now())).then(function () { return src; }); }).then(function (src) {
      if (mine !== turn) return false;
      back.src = src;
      back.onended = null;
      return Promise.resolve(back.play()).then(function () { return firstFrame(back); }).then(function () {
        if (mine !== turn) return false;
        var old = front;
        back.style.zIndex = 2; old.style.zIndex = 1;
        back.classList.add('on');
        front = back; back = old; freeAt = Date.now() + 260;
        setTimeout(function () { if (back === old) { old.pause(); old.classList.remove('on'); } }, 250);
        return new Promise(function (ok) { front.onended = function () { ok(mine === turn); }; });
      }, function () { return false; });
    });
  }

  // ---- what Miel is doing
  var pose = 'sit', loves = ['love', 'love_v2', 'love_v4', 'love_v5'], lastLove = '', petted = 0, again = false, busy = false;
  var acts = {};
  document.querySelectorAll('[data-act]').forEach(function (b) { acts[b.dataset.act] = b; });
  function idle() {
    if (pose !== 'sit') return;
    show(among(['idle_calm', 'idle_calm_v2'])).then(function (ended) { if (ended) idle(); });
  }
  function lock(on) { busy = on; ['call', 'treat', 'night'].forEach(function (k) { acts[k].disabled = on; }); }
  // Asked for while she is still busy with the last thing: it waits, its button pulses, and it comes next.
  var wish = null;
  function mark(key) { ['call', 'treat', 'night'].forEach(function (k) { acts[k].classList.toggle('soon', k === key); }); }
  function soon(act, key) { wish = act; mark(key); front.playbackRate = Math.max(front.playbackRate, 1.4); }
  function next() { var w = wish; wish = null; mark(''); if (w) w(); else if (again) love(); else idle(); }
  function refused() { busy = false; wish = null; mark(''); purr(0); }
  function chain(names) { return names.reduce(function (p, n) { return p.then(function (ok) { return ok === false ? false : show(n); }); }, Promise.resolve(true)); }

  function love() {
    again = false;
    var pick = loves.filter(function (n) { return here[n] && n !== lastLove; });
    var name = petted > 0 && petted % 9 === 0 && here.belly ? 'belly' : pick.length ? among(pick) : here[lastLove] ? lastLove : 'love';
    lastLove = name;
    busy = true;
    purr(0.5);
    show(name).then(function (ended) {
      if (!ended) return refused();
      if (again && !wish) return love();
      busy = false; purr(0); next();
    });
  }
  function pet(x, y) {
    petted += 1;
    hint.classList.add('gone');
    heart(x, y);
    tell();
    if (navigator.vibrate) navigator.vibrate(8);
    if (pose === 'sleep') { purr(0.28); clearTimeout(pet.t); pet.t = setTimeout(function () { purr(0); }, 2600); }
    else if (busy) again = true;
    else love();
    if (petted === 12 && !store.get('asked')) setTimeout(function () { ask.hidden = false; store.set('asked', '1'); }, 900);
  }
  function call() {
    if (pose !== 'sit') return;
    if (busy) return soon(call, 'call');
    var name = among(['meow', 'greet']);
    busy = true;
    play(name, 0.7);
    show(name).then(function (ended) { if (!ended) return refused(); busy = false; next(); });
  }
  function treat() {
    if (pose !== 'sit') return;
    if (busy) return soon(treat, 'treat');
    lock(true); pose = 'eat'; stage.classList.add('eating');
    chain(['eat_go', 'eat_loop']).then(function (ok) { stage.classList.remove('eating'); return ok ? show('eat_back') : false; }).then(function (ok) { pose = 'sit'; lock(false); if (ok) { if (again) love(); else idle(); } else idle(); });
  }
  function sleepOn() { if (pose === 'sleep') show('sleep').then(function (ended) { if (ended) sleepOn(); }); }
  function night() {
    if (busy) return soon(night, 'night');
    var word = $('nightWord');
    if (pose === 'sleep') {
      lock(true); stage.classList.remove('asleep'); word.textContent = 'Good night';
      show('wake').then(function () { pose = 'sit'; again = false; lock(false); idle(); });
      return;
    }
    lock(true); stage.classList.add('asleep'); hint.classList.add('gone');
    play('fall_asleep', 0.5);
    show('fall_asleep').then(function () { pose = 'sleep'; lock(false); acts.call.disabled = acts.treat.disabled = true; word.textContent = 'Wake up'; sleepOn(); });
  }

  // ---- sound (only after a touch; the phone's silent switch counts)
  var ctx = null, sounds = {}, purring = null, on = query.get('sound') !== 'off' && store.get('sound') !== 'off';
  function audio() {
    if (!on) return null;
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function sample(name) {
    if (!sounds[name]) sounds[name] = fetch(BASE + 'a/' + name + '.m4a').then(function (r) { return r.arrayBuffer(); }).then(function (b) { return new Promise(function (ok, no) { ctx.decodeAudioData(b, ok, no); }); }).catch(function () { delete sounds[name]; return null; });
    return sounds[name];
  }
  function play(name, volume) {
    if (!audio()) return;
    sample(name).then(function (b) { if (!b || !on) return; var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = volume; s.connect(g); g.connect(ctx.destination); s.start(); });
  }
  function purr(level) {
    if (!level && !purring) return;
    if (!audio() && level) return;
    if (!purring) {
      purring = { gain: ctx.createGain() };
      purring.gain.gain.value = 0; purring.gain.connect(ctx.destination);
      sample('purr').then(function (b) { if (!b) { purring = null; return; } var s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(purring.gain); s.start(); });
    }
    purring.gain.gain.cancelScheduledValues(ctx.currentTime);
    purring.gain.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, level ? 0.35 : 0.7);
  }

  // ---- hearts and words
  var HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6.2-8.5 11.1-8.5 11.1z" fill="COLOR"/></svg>';
  var COLORS = ['#ff5c93', '#ff93ba', '#ffc43d'];
  function heart(x, y) {
    if (calm || hearts.childElementCount > 24) return;
    var i = document.createElement('i');
    i.style.left = x + 'px'; i.style.top = y + 'px';
    i.style.setProperty('--dx', (Math.random() * 90 - 45) + 'px'); i.style.setProperty('--r', (Math.random() * 40 - 20) + 'deg');
    i.innerHTML = HEART.replace('COLOR', COLORS[petted % 3]);
    i.addEventListener('animationend', function () { i.remove(); });
    hearts.appendChild(i);
  }
  var friend = Math.min(99999, parseInt(query.get('n'), 10) || 0);
  function tell() {
    if (petted) count.textContent = petted === 1 ? 'You petted Miel once' : 'You petted Miel ' + petted + ' times';
    else count.textContent = friend > 1 ? 'Your friend petted Miel ' + friend + ' times. Your turn.' : '';
  }
  tell();

  // ---- touch: a tap is one stroke, and so is every hand's width on her fur
  var last = null;
  function at(e) { var r = room.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  cat.addEventListener('pointerdown', function (e) { if (e.button) return; last = at(e); try { cat.setPointerCapture(e.pointerId); } catch (x) {} pet(last[0], last[1]); });
  cat.addEventListener('pointermove', function (e) {
    if (!last) return;
    var p = at(e);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 56) { last = p; pet(p[0], p[1]); }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { cat.addEventListener(n, function () { last = null; }); });
  function petFromKey() { var r = room.getBoundingClientRect(), c = cat.getBoundingClientRect(); pet(c.left - r.left + c.width * (0.35 + Math.random() * 0.3), c.top - r.top + c.height * (0.25 + Math.random() * 0.25)); }
  cat.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) petFromKey(); } });
  cat.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  acts.pet.addEventListener('click', petFromKey);
  acts.call.addEventListener('click', call);
  acts.treat.addEventListener('click', treat);
  acts.night.addEventListener('click', night);
  $('askClose').addEventListener('click', function () { ask.hidden = true; });

  var soundKey = $('sound');
  function paintSound() { soundKey.setAttribute('aria-pressed', String(on)); }
  soundKey.addEventListener('click', function () { on = !on; store.set('sound', on ? 'on' : 'off'); if (!on && ctx) { purr(0); ctx.suspend(); } else audio(); paintSound(); });
  paintSound();

  // Older browsers, and pages that may not touch the clipboard, copy through a field.
  function copy(line) {
    function byField() {
      var f = document.createElement('textarea'), ok = false;
      f.value = line; f.setAttribute('readonly', ''); f.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(f); f.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      f.remove(); return ok;
    }
    return navigator.clipboard ? navigator.clipboard.writeText(line).then(function () { return true; }, byField) : Promise.resolve(byField());
  }
  $('share').addEventListener('click', function () {
    var url = location.origin + location.pathname + (petted > 1 ? '?n=' + petted : '');
    var text = petted > 1 ? 'I petted Miel ' + petted + ' times. Your turn:' : 'Pet a cat, right in your browser:';
    if (navigator.share) { navigator.share({ title: 'Pet a cat online', text: text, url: url }).catch(function () {}); return; }
    copy(text + ' ' + url).then(function (ok) { count.textContent = ok ? 'Link copied' : url.replace(/^https?:\/\//, ''); setTimeout(tell, ok ? 1800 : 6000); });
  });

  // ---- start: the picture is there, the living Miel takes its place, the answers load while nobody has asked yet
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (ctx) ctx.suspend(); front.pause(); }
    else { if (ctx && on) ctx.resume(); if (front.src && !front.ended) front.play().catch(function () {}); }
  });
  if (!calm) idle();
  // The first answers load while nobody has asked yet, the rest with the first touch: who only looks downloads little.
  function fetchAll(names) { names.reduce(function (p, n) { return p.then(function () { return clip(n); }); }, Promise.resolve()); }
  var saver = navigator.connection && navigator.connection.saveData;
  var later = window.requestIdleCallback || function (f) { return setTimeout(f, 1200); };
  if (!saver) later(function () { fetchAll(['love', 'love_v5', 'greet']); });
  document.addEventListener('pointerdown', function () {
    if (!saver) fetchAll(['meow', 'love_v2', 'love_v4', 'idle_calm', 'idle_calm_v2', 'belly', 'eat_go', 'eat_loop', 'eat_back', 'fall_asleep', 'sleep', 'wake']);
  }, { once: true });
})();
