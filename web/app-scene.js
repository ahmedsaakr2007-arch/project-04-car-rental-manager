/* Drivo web app, part 1: shared helpers (session, formats), car pictures drawn as SVG (no image files, no internet) and the price-pin map. */
(function () {
  'use strict';
  var h = K.h;
  var SD = window.SD = {GUEST: {}, DESK: {}};
  var KEY = 'dv_session';
  SD.session = function () { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  SD.setSession = function (s) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); };
  SD.isDesk = function () { var s = SD.session(); return !!s && s.role === 'desk'; };
  SD.cid = function () { var s = SD.session(); return s && s.role === 'renter' ? s.id : null; };
  SD.go = function (page, q) { location.hash = '#/' + page + (q ? '/' + q : ''); };
  SD.arg = function () { return (location.hash || '').replace(/^#\/?/, '').split('/')[1] || ''; };
  SD.qs = function (o) { return Object.keys(o).filter(function (k) { return o[k] !== '' && o[k] !== null && o[k] !== undefined && o[k] !== 0; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); };
  SD.title = function (t, sub, right) {
    return h('div', {class: 'page-title'}, h('div', null, h('h2', null, t), sub ? h('p', null, sub) : null), right || null);
  };
  SD.trip = function () {   /* the renter's chosen dates are remembered between pages */
    try { return JSON.parse(sessionStorage.getItem('dv_trip') || '{}'); } catch (e) { return {}; }
  };
  SD.setTrip = function (t) { sessionStorage.setItem('dv_trip', JSON.stringify(t)); };
  /* A booking the visitor made is kept in this browser. The demo server keeps a
     database per instance, so a booking can land on an instance that never saw
     it; SD.myTrips is the one read path that merges the two. */
  var BK = 'dr_bookings';
  SD.bookings = function () { try { return JSON.parse(localStorage.getItem(BK) || '[]'); } catch (e) { return []; } };
  SD.putBooking = function (b) {
    var all = SD.bookings().filter(function (x) { return x.id !== b.id; });
    all.unshift(b);
    try { localStorage.setItem(BK, JSON.stringify(all.slice(0, 40))); } catch (e) {}
    return b;
  };
  SD.patchBooking = function (id, patch) {
    var all = SD.bookings(), hit = null;
    all.forEach(function (x) { if (x.id === Number(id)) { Object.keys(patch).forEach(function (k) { x[k] = patch[k]; }); hit = x; } });
    if (hit) { try { localStorage.setItem(BK, JSON.stringify(all)); } catch (e) {} }
    return hit;
  };
  /* A renter who signs up is created on one instance of this demo, and the next
     request can land on another one that never saw them. The browser keeps the
     renter it created and sends it with the quote and the booking, so signing up
     and then booking works instead of failing with "Renter not found". */
  var RK = 'dr_renters';
  SD.renters = function () { try { return JSON.parse(localStorage.getItem(RK) || '[]'); } catch (e) { return []; } };
  SD.putRenter = function (r) {
    if (!r || !r.id) return r;
    var all = SD.renters().filter(function (x) { return x.id !== r.id; });
    all.unshift(r);
    try { localStorage.setItem(RK, JSON.stringify(all.slice(0, 10))); } catch (e) {}
    return r;
  };
  SD.localRenter = function (id) {
    var hit = null;
    SD.renters().forEach(function (x) { if (Number(x.id) === Number(id)) hit = x; });
    return hit;
  };
  SD.findBooking = function (id) { var hit = null; SD.bookings().forEach(function (x) { if (x.id === Number(id)) hit = x; }); return hit; };
  /* Every request that names this browser's renter carries the renter with it, and
     a signup reply is kept here, so a booking made on another instance still finds
     the visitor instead of answering "Renter not found". */
  (function () {
    var api = K.api;
    if (!api || api.__renterWrapped) return;
    var wrapped = function (path, body) {
      var b = body;
      if (b && typeof b === 'object' && b.customer_id !== undefined && b.customer_id !== null && !b.renter) {
        var held = SD.localRenter(b.customer_id);
        if (held) b = Object.assign({}, b, {renter: held});
      }
      var p = api(path, b);
      if (path === 'register' && p && p.then) return p.then(function (res) { SD.putRenter(res); return res; });
      return p;
    };
    wrapped.__renterWrapped = true;
    K.api = wrapped;
  })();
  SD.myTrips = function (r) {
    var seen = {}, up = ((r && r.upcoming) || []).slice(), past = ((r && r.past) || []).slice();
    up.concat(past).forEach(function (b) { seen[b.id] = 1; });
    SD.bookings().forEach(function (b) {
      if (seen[b.id]) return;
      if (b.status === 'returned' || b.status === 'cancelled') past.push(b); else up.push(b);
    });
    up.sort(function (a, b) { return a.start_date < b.start_date ? -1 : 1; });
    return {upcoming: up, past: past};
  };
  SD.statusBadge = function (s) {
    var map = {booked: ['Upcoming', 'info'], active: ['On the road', 'ok'], returned: ['Returned', ''], cancelled: ['Cancelled', 'bad'], no_show: ['No-show', 'warn']};
    var m = map[s] || [s, '']; return K.badge(m[0], m[1]);
  };
  SD.stars = function (r) { return h('span', {class: 'rate'}, K.icon('star', 14), r ? String(r) : 'New'); };
  SD.uid = 0;

  /* ------------------------------------------------------------ car pictures */
  var BODIES = {
    Sedan: {body: 'M30 124 L30 108 Q30 98 44 95 L104 88 Q124 60 160 58 L214 58 Q238 60 254 88 L286 96 Q298 100 298 112 L298 124 Z',
      win: ['M116 86 Q130 66 158 65 L176 65 L176 88 Z', 'M184 65 L212 65 Q228 68 240 88 L184 88 Z'], wheels: [88, 238], roof: 0},
    Hatchback: {body: 'M34 124 L34 106 Q34 97 48 95 L96 90 Q112 62 144 60 L206 60 Q222 62 230 84 L268 94 Q282 98 282 110 L282 124 Z',
      win: ['M106 88 Q118 70 144 68 L164 68 L164 90 Z', 'M172 68 L204 68 Q216 70 222 90 L172 90 Z'], wheels: [88, 232], roof: 0},
    SUV: {body: 'M26 126 L26 100 Q26 91 40 89 L72 85 L94 56 Q100 52 110 52 L232 52 Q246 52 252 62 L268 86 L290 92 Q300 96 300 108 L300 126 Z',
      win: ['M104 82 L116 62 L160 62 L160 84 Z', 'M168 62 L228 62 Q236 62 240 70 L250 84 L168 84 Z'], wheels: [88, 238], roof: 1},
    Van: {body: 'M22 126 L22 78 Q22 62 40 60 L224 56 Q244 56 254 70 L276 98 Q292 100 298 110 L298 126 Z',
      win: ['M40 74 L90 74 L90 96 L40 96 Z', 'M98 74 L150 74 L150 96 L98 96 Z', 'M158 74 L216 72 Q230 74 238 86 L252 96 L158 96 Z'], wheels: [84, 238], roof: 0},
    Convertible: {body: 'M28 124 L28 110 Q28 101 42 99 L110 94 L132 74 L154 72 L176 90 L264 98 Q292 102 292 114 L292 124 Z',
      win: ['M136 78 L152 76 L168 92 L128 94 Z'], wheels: [88, 234], roof: 0},
    Truck: {body: 'M26 126 L26 100 Q26 91 40 89 L70 86 Q84 58 114 56 L158 56 Q170 58 178 84 L178 90 L300 90 L300 126 Z',
      win: ['M92 84 Q102 66 120 64 L142 64 L142 86 Z', 'M148 64 L158 64 Q166 68 170 86 L148 86 Z'], wheels: [88, 242], roof: 0, bed: 1},
    Sports: {body: 'M24 124 L24 112 Q30 102 56 98 L124 92 Q150 68 184 68 L218 70 Q240 80 254 94 L292 100 Q302 104 302 114 L302 124 Z',
      win: ['M134 90 Q154 74 182 74 L200 74 L206 92 Z'], wheels: [86, 242], roof: 0}
  };
  var SCENES = {
    city: [['#2a1b6b', '#7c5cff', '#ffb38a'], ['#0f1230', '#3a2a8f', '#ff7ab6'], ['#cfe3ff', '#e9f1ff', '#ffffff']],
    coast: [['#4aa8ff', '#9fd8ff', '#ffe9b0'], ['#ff8a5b', '#ffc08a', '#ffe0a8'], ['#0b1b3d', '#274b87', '#5ce0b8']],
    desert: [['#ffb36b', '#ffdba8', '#fff0cf'], ['#7a2f5c', '#e0725c', '#ffc27a'], ['#14173a', '#5b3b8f', '#ffb86b']]
  };
  function shade(hex, amt) {
    var n = parseInt(hex.replace('#', ''), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function f(c) { return Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c * amt : (255 - c) * amt)))); }
    return '#' + [f(r), f(g), f(b)].map(function (c) { return (c < 16 ? '0' : '') + c.toString(16); }).join('');
  }
  function sceneBack(scene, variant, id) {
    var c = (SCENES[scene] || SCENES.city)[variant % 3], s = '';
    s += '<defs><linearGradient id="sky' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".62" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient></defs>';
    s += '<rect width="320" height="200" fill="url(#sky' + id + ')"/>';
    var dark = variant === 1 || (variant === 2 && scene !== 'city');
    s += '<circle cx="' + (60 + variant * 70) + '" cy="' + (46 + variant * 8) + '" r="' + (variant === 1 ? 26 : 20) + '" fill="' + (dark && variant === 2 ? '#f4f1ff' : '#fff6c9') + '" opacity=".9"/>';
    if (scene === 'city') {
      for (var i = 0; i < 9; i++) {
        var bx = i * 38 - 10, bh = 40 + ((i * 37) % 55);
        s += '<rect x="' + bx + '" y="' + (132 - bh) + '" width="30" height="' + bh + '" fill="' + (variant === 2 ? '#c4cde8' : '#1c1450') + '" opacity=".55"/>';
        for (var j = 0; j < 4; j++) s += '<rect x="' + (bx + 6) + '" y="' + (132 - bh + 8 + j * 14) + '" width="5" height="6" fill="' + (variant === 2 ? '#8e9bc4' : '#ffd36b') + '" opacity=".7"/>';
      }
    } else if (scene === 'coast') {
      s += '<rect y="104" width="320" height="30" fill="' + (variant === 2 ? '#10305f' : '#2b8fe0') + '" opacity=".85"/>';
      s += '<path d="M0 118 Q40 110 80 118 T160 118 T240 118 T320 118" stroke="#fff" stroke-opacity=".5" fill="none" stroke-width="2"/>';
      s += '<path d="M0 94 L40 70 L74 92 L110 64 L150 94 Z" fill="' + (variant === 2 ? '#1b2f63' : '#7bb4a2') + '" opacity=".55"/>';
    } else {
      s += '<path d="M0 120 Q60 80 130 112 T250 100 T320 116 L320 140 L0 140 Z" fill="' + (variant === 1 ? '#a8486a' : variant === 2 ? '#3a2468' : '#e8a45a') + '" opacity=".75"/>';
      s += '<path d="M0 134 Q80 108 170 130 T320 126 L320 150 L0 150 Z" fill="' + (variant === 1 ? '#7a2f5c' : variant === 2 ? '#241547' : '#d68a3c') + '" opacity=".85"/>';
    }
    s += '<rect y="132" width="320" height="68" fill="' + (variant === 2 && scene === 'city' ? '#aeb8d6' : '#241c46') + '"/>';
    s += '<rect y="162" width="320" height="3" fill="#ffffff" opacity=".18"/>';
    return s;
  }
  SD.carArt = function (car, o) {
    o = o || {};
    var id = ++SD.uid, b = BODIES[car.body] || BODIES.Sedan, col = car.color_hex || '#593bfb', variant = o.variant || 0;
    var dk = shade(col, -0.35), lt = shade(col, 0.35), s = '';
    s += sceneBack(car.scene || 'city', variant, id);
    s += '<ellipse cx="170" cy="150" rx="132" ry="9" fill="#000" opacity=".35"/>';
    s += '<defs><linearGradient id="bd' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + lt + '"/><stop offset=".45" stop-color="' + col + '"/><stop offset="1" stop-color="' + dk + '"/></linearGradient>' +
      '<linearGradient id="gl' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8f4ff"/><stop offset="1" stop-color="#6c86b3"/></linearGradient></defs>';
    if (b.bed) s += '<path d="M178 90 L300 90 L300 126 L178 126 Z" fill="' + dk + '"/><rect x="184" y="94" width="110" height="6" fill="#000" opacity=".25"/>';
    if (b.roof) s += '<rect x="112" y="46" width="112" height="5" rx="2" fill="#2a2a38"/>';
    s += '<path d="' + b.body + '" fill="url(#bd' + id + ')" stroke="' + dk + '" stroke-width="1.4"/>';
    b.win.forEach(function (w) { s += '<path d="' + w + '" fill="url(#gl' + id + ')" stroke="' + dk + '" stroke-width="1"/>'; });
    s += '<path d="M40 110 L290 110" stroke="' + dk + '" stroke-width="1.2" opacity=".6"/>';
    s += '<rect x="288" y="104" width="12" height="7" rx="3" fill="#fff6c9"/><rect x="22" y="104" width="9" height="7" rx="3" fill="#ff4d6d"/>';
    b.wheels.forEach(function (x) {
      s += '<circle cx="' + x + '" cy="128" r="19" fill="#15131f"/><circle cx="' + x + '" cy="128" r="11" fill="#c9cbe0"/><circle cx="' + x + '" cy="128" r="4" fill="#15131f"/>';
      for (var a = 0; a < 5; a++) { var an = a * 72 * Math.PI / 180; s += '<line x1="' + x + '" y1="128" x2="' + (x + Math.cos(an) * 10).toFixed(1) + '" y2="' + (128 + Math.sin(an) * 10).toFixed(1) + '" stroke="#15131f" stroke-width="2"/>'; }
    });
    if (variant === 2) s += '<path d="M298 108 L320 100 L320 122 Z" fill="#fff6c9" opacity=".25"/>';
    var svg = '<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + K.esc((car.make || '') + ' ' + (car.model || '')) + '">' + s + '</svg>';
    return h('div', {class: 'art', html: svg, style: {width: '100%', height: '100%'}});
  };
  /* tiny body outline used by the body-type filter chips */
  SD.bodyIcon = function (name) {
    var b = BODIES[name] || BODIES.Sedan;
    var svg = '<svg viewBox="20 40 290 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="' + b.body + '" fill="currentColor" opacity=".85"/>' +
      b.wheels.map(function (x) { return '<circle cx="' + x + '" cy="128" r="16" fill="currentColor"/><circle cx="' + x + '" cy="128" r="7" fill="#fff" opacity=".9"/>'; }).join('') + '</svg>';
    return h('span', {html: svg});
  };

  /* ------------------------------------------------------------ map */
  SD.map = function (cars, onPick, active) {
    var s = '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="100" height="100" fill="#e8e4ff"/>' +
      '<path d="M0 12 Q18 20 34 14 T62 22 T100 12 L100 0 L0 0 Z" fill="#b9d8ff"/>' +
      '<path d="M70 100 Q74 78 88 72 T100 64 L100 100 Z" fill="#b9d8ff"/>' +
      '<path d="M0 70 L30 54 L46 66 L70 40 L100 50" stroke="#fff" stroke-width="3.4" fill="none"/>' +
      '<path d="M20 100 L34 60 L58 30 L74 0" stroke="#fff" stroke-width="2.6" fill="none"/>' +
      '<path d="M0 40 L100 44" stroke="#fff" stroke-width="1.8" fill="none"/>' +
      '<path d="M50 0 L52 100" stroke="#fff" stroke-width="1.8" fill="none"/>' +
      '<g fill="#cfe9d4" opacity=".9"><rect x="8" y="46" width="14" height="10" rx="3"/><rect x="60" y="62" width="16" height="12" rx="3"/><rect x="74" y="20" width="14" height="10" rx="3"/></g></svg>';
    var wrap = h('div', {class: 'mapside', 'aria-label': 'Map of pick-up places'});
    wrap.appendChild(h('div', {html: s, style: {width: '100%', height: '100%'}}));
    var overlay = K.svg('svg', {viewBox: '0 0 100 100', preserveAspectRatio: 'xMidYMid slice', style: 'position:absolute;inset:0;width:100%;height:100%'});
    wrap.style.position = 'sticky';
    var seen = {};
    cars.forEach(function (c) {
      var k = c.branch_id, n = (seen[k] = (seen[k] || 0) + 1);
      var x = c.map_x + ((n - 1) % 3) * 9 - 9, y = c.map_y + Math.floor((n - 1) / 3) * 5 - 3;
      var g = K.svg('g', {'class': 'pin' + (active === c.id ? ' on' : ''), transform: 'translate(' + x + ' ' + y + ')', tabindex: '0', role: 'button'});
      g.appendChild(K.svg('rect', {x: -4.2, y: -2.1, width: 8.4, height: 4.2, rx: 2.1}));
      var t = K.svg('text', {x: 0, y: 0.85, 'font-size': '2.3'}); t.textContent = '$' + Math.round(c.price); g.appendChild(t);
      g.addEventListener('click', function () { onPick(c); });
      overlay.appendChild(g);
    });
    wrap.appendChild(overlay);
    return wrap;
  };
})();
