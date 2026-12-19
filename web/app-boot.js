/* Drivo web app, part 5: shells (renter top bar, fleet rail), settings page, router and start-up. */
(function () {
  'use strict';
  var h = K.h, $ = K.$, A = K.api;
  var RULES = ['Two live bookings cannot overlap on one car (R1)', 'A rental lasts 1 to 30 days (R2)', 'Renters must be 21 or older with a valid licence (R3)', 'Only active cars can be booked, never over a workshop visit (R4)',
    'Weekly discount 10% from 7 days, 20% from 28 days (R5)', 'Seasons and weekend nights change the daily price (R6)', 'Promo codes must match dates, length and uses left (R7)', 'Every booking has a protection plan (R8)',
    'Gold gives 5% and Platinum gives 10% off (R9)', 'Drivers under 25 pay a young driver fee (R10)', 'A 20% deposit is paid online (R11)', 'Free cancellation 48 hours before pick-up, later costs one day (R12)',
    'Pick-up needs a free car and a paid deposit (R13)', 'Return: 200 km a day included, fuel and late fees apply (R14)', 'The balance is settled at return (R15)', 'A service is booked after 10000 km (R16)',
    'A major damage sends the car to the workshop (R17)', 'Only a returned booking can be reviewed, once (R18)', 'A booking can be extended while the car is free (R19)', 'One-way returns and delivery have fixed fees (R20)'];
  function pageSettings(root) {
    root.appendChild(SD.title('Settings', 'Language, appearance and rental rules'));
    var mode = localStorage.getItem('app_theme') || 'system', sel = K.select([['system', 'Follow my device'], ['light', 'Light'], ['dark', 'Dark']], mode);
    sel.addEventListener('change', function () { K.theme(sel.value); });
    root.appendChild(h('div', {class: 'grid cols-2'}, K.card('Appearance', h('div', {class: 'stack'}, K.field('Theme', sel), K.field('Language', K.langPicker()))), K.card('Rental rules', h('ul', {class: 'muted'}, RULES.map(function (t) { return h('li', null, t); })))));
  }
  function nav() { return SD.isDesk() ? SD.DESK_NAV : SD.RENTER_NAV; }
  function signOut() { SD.setSession(null); location.hash = ''; SD.showGate(); }
  function buildShell() {
    var desk = SD.isDesk(), p = $('#portal'), me = SD.session();
    p.className = 'portal ' + (desk ? 'desk' : 'renter');
    $('#rbar').hidden = desk; $('#rail').hidden = !desk; $('#dbar').hidden = !desk; $('#main').className = desk ? 'main dmain' : 'main rmain';
    K.openPalette = K.palette(nav().map(function (n) { return {label: n[2], icon: n[1], hint: 'Page', run: function () { SD.go(n[0]); }}; }));
    if (!desk) {
      var bar = $('#rbar'); K.clear(bar);
      var pill = h('button', {class: 'pill-search', id: 'pill', type: 'button', 'aria-label': 'Search cars', onclick: SD.openSearch});
      bar.appendChild(h('div', {class: 'rbar-in'}, h('span', {class: 'brandmark'}, h('i', null, K.icon('car', 18)), h('span', {class: 'brand-text'}, 'Drivo')), pill,
        h('nav', {class: 'rnav'}, nav().filter(function (n) { return n[0] !== 'settings'; }).map(function (n) { return h('a', {'data-page': n[0], 'aria-label': n[2], title: n[2], onclick: function () { SD.go(n[0]); }}, K.icon(n[1], 16), h('span', {class: 'nav-label'}, n[2])); })),
        K.langPicker(), (function () { var t = K.themeButton(); t.classList.add('theme-btn'); return t; })(), h('button', {class: 'who', type: 'button', 'aria-label': 'Your profile', onclick: function () { SD.go('profile'); }}, K.avatar(me.name, 32), h('span', null, me.name)),
        h('button', {class: 'icon-btn', 'aria-label': 'Sign out', title: 'Sign out', onclick: signOut}, K.icon('logout', 20))));
      SD.paintPill();
      A('profile?cid=' + me.id).then(function (pr) { if (pr.unread) { var a = $('[data-page=inbox]'); if (a) a.appendChild(h('span', {class: 'dot'}, String(Math.min(pr.unread, 99)))); } }).catch(function () {});
    } else {
      var rail = $('#rail'); K.clear(rail);
      rail.appendChild(h('span', {class: 'logo', title: 'Drivo fleet'}, K.icon('car', 24)));
      nav().forEach(function (n) { rail.appendChild(h('a', {'data-page': n[0], onclick: function () { SD.go(n[0]); }}, K.icon(n[1], 20), n[2])); });
      rail.appendChild(h('div', {class: 'sp'}));
      rail.appendChild(h('div', {class: 'foot'}, K.langPicker(), h('div', {class: 'row between'}, K.themeButton(), h('button', {class: 'icon-btn', 'aria-label': 'Sign out', title: 'Sign out', onclick: signOut}, K.icon('logout', 20)))));
      var db = $('#dbar'); K.clear(db);
      db.appendChild(h('button', {class: 'find', type: 'button', onclick: SD.deskSearch}, K.icon('search', 16), h('span', null, 'Search cars, renters, bookings'), h('kbd', null, 'Ctrl K')));
      db.appendChild(h('span', {class: 'date-chip'}, K.date(K.today(), {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'})));
      A('overview').then(function (o) { if (o.unread) { var a = $('[data-page=messages]'); if (a) a.appendChild(h('span', {class: 'dot'}, String(Math.min(o.unread, 99)))); } }).catch(function () {});
    }
  }
  var booted = false;
  SD.start = function () {
    if (!SD.session()) { SD.showGate(); return; }
    $('#gate').hidden = true; $('#portal').hidden = false; buildShell();
    var pages = {}, all = Object.assign({}, SD.GUEST, SD.DESK, {settings: pageSettings});
    Object.keys(all).forEach(function (k) {
      pages[k] = function (root) {
        if (!SD.session()) { SD.showGate(); return; }
        if (SD.isDesk() && SD.GUEST[k]) { SD.go('dashboard'); return; }
        if (!SD.isDesk() && SD.DESK[k]) { SD.go('explore'); return; }
        return all[k](root);
      };
    });
    if (!booted) {
      booted = true;
      K.router(pages, $('#main'), function (name) {
        K.$$('[data-page]').forEach(function (a) { var p = a.getAttribute('data-page'); a.classList.toggle('on', p === name || ((name === 'car' || name === 'checkout' || name === 'booked') && p === 'explore')); });
        var n = nav().filter(function (x) { return x[0] === name; })[0]; document.title = 'Drivo - ' + (n ? n[2] : 'Car rental');
      });
    } else K.refresh();
  };
  SD.deskSearch = function () {
    var inp = K.input({type: 'search', placeholder: 'Type a car, renter or booking code', 'aria-label': 'Search'}), list = h('ul', {class: 'pal-list'});
    var m = K.modal('Quick search', h('div', null, inp, list)); m.el.classList.add('pal');
    inp.addEventListener('input', function () { A('search?q=' + encodeURIComponent(inp.value)).then(function (rows) {
      K.clear(list); if (!rows.length) list.appendChild(h('li', {class: 'none'}, inp.value.length < 2 ? 'Keep typing' : 'No match'));
      rows.forEach(function (r) { list.appendChild(h('li', {onclick: function () { m.close(); if (r.kind === 'renter') SD.go('renters'); else if (r.kind === 'car') SD.go('fleet'); else SD.openBooking(r.id); }}, K.icon(r.kind === 'renter' ? 'user' : r.kind === 'car' ? 'car' : 'file', 16), r.label, h('small', null, r.sub))); }); }); });
  };
  K.theme();
  if (!K.openPalette) K.openPalette = function () {};
  if (SD.session()) SD.start(); else SD.showGate();
})();
