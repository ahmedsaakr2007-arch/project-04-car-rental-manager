/* Drivo web app, part 2: sign-in and the renter side (explore, car page, checkout, booked, trips, saved, inbox, profile). */
(function () {
  'use strict';
  var h = K.h, A = K.api, $ = K.$;
  var G = SD.GUEST;
  var ICO = {truck: 'M2 7h12v10H2zM14 10h4l4 3v4h-8M6 19a2 2 0 100-4 2 2 0 000 4zM18 19a2 2 0 100-4 2 2 0 000 4z', gauge: 'M4 18a9 9 0 1116 0M12 18l4-6', fuel: 'M5 21V5a2 2 0 012-2h6a2 2 0 012 2v16M5 21h10M15 9h2a2 2 0 012 2v5a1.5 1.5 0 003 0V8l-3-3',
    gear: 'M6 4v16M18 4v16M6 12h12M6 4a2 2 0 100 .01M18 4a2 2 0 100 .01M6 20a2 2 0 100 .01', seat: 'M7 3v9a3 3 0 003 3h6l3 6M7 12H4M10 15v6', door: 'M5 3h10l4 4v14H5zM15 3v4h4M9 13h2', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', pin: 'M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', chat: 'M4 5h16v11H9l-5 4z', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', chevr: 'M9 5l7 7-7 7'};
  Object.keys(ICO).forEach(function (k) { K.registerIcon(k, ICO[k]); });
  var BODIES = ['Sedan', 'Hatchback', 'SUV', 'Van', 'Convertible', 'Truck', 'Sports'];
  SD.RENTER_NAV = [['explore', 'search', 'Explore'], ['trips', 'car', 'Trips'], ['saved', 'heart', 'Saved'], ['inbox', 'chat', 'Inbox'], ['profile', 'user', 'Profile'], ['settings', 'cog', 'Settings']];
  SD.load = function (p, b) { return (b === undefined ? A(p) : A(p, b)).catch(function (e) { K.fail(e); throw e; }); };
  SD.post = function (p, b, ok) { return A(p, b).then(function (r) { if (ok) K.toast(ok); K.refresh(); return r; }).catch(K.fail); };
  SD.d = function (iso) { return K.date(iso.slice(0, 10), {month: 'short', day: 'numeric'}); };
  SD.dl = function (iso) { return K.date(iso.slice(0, 10), {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'}); };
  function nights(t) { return Math.round((new Date(t.end) - new Date(t.start)) / 86400000); }
  function trip() {
    var t = SD.trip();
    if (!t.start || t.start < K.today() || !t.end || t.end <= t.start) { t = {start: K.addDays(K.today(), 28), end: K.addDays(K.today(), 32), branch: 0, q: ''}; SD.setTrip(t); }
    if (!t.pick) t.pick = '10:00';
    if (!t.ret) t.ret = '10:00';
    return t;
  }
  var F = SD.filters = {body: '', trans: '', fuel: '', seats: 0, max: 0, sort: 'recommended', instant: false};

  /* counts and specs read as words, and never print "undefined" */
  SD.spec = function (n, one, many) {
    var v = Number(n);
    if (n === null || n === undefined || n === '' || isNaN(v)) return 'not listed';
    return v + ' ' + (v === 1 ? one : (many || one + 's'));
  };

  /* ------------------------------------------------------------ gate */
  SD.showGate = function () {
    $('#portal').hidden = true; var g = $('#gate'); g.hidden = false; K.clear(g);
    var mode = 'login', box = h('div'), tabs = h('div', {class: 'tabs'});
    function paintTabs() {
      K.clear(tabs);
      [['login', 'Log in'], ['signup', 'Sign up']].forEach(function (t) { tabs.appendChild(h('button', {type: 'button', class: mode === t[0] ? 'on' : '', onclick: function () { mode = t[0]; paintTabs(); paint(); }}, t[1])); });
    }
    function enter(r) { SD.setSession({role: 'renter', id: r.id, name: r.name}); location.hash = '#/explore'; SD.start(); }
    function paint() {
      K.clear(box);
      if (mode === 'login') {
        var em = K.input({type: 'email', placeholder: 'you@example.com', 'aria-label': 'Email'});
        var go = function () { A('login', {email: em.value}).then(enter).catch(K.fail); };
        em.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        var demo = h('div', {class: 'demo-row'});
        A('renters').then(function (rows) { rows.slice(0, 6).forEach(function (r) { demo.appendChild(h('button', {type: 'button', onclick: function () { A('login', {email: r.email}).then(enter).catch(K.fail); }}, r.name.split(' ')[0] + ' (' + r.tier + ')')); }); });
        box.appendChild(h('div', {class: 'stack'}, K.field('Email', em), K.btn('Continue', 'primary big', go), h('p', {class: 'hint-line'}, 'Try a demo renter'), demo));
      } else {
        var f = {name: K.input({placeholder: 'Full name'}), email: K.input({type: 'email', placeholder: 'you@example.com'}), phone: K.input({type: 'tel'}), licence: K.input({placeholder: 'EG-12345678'}),
          expiry: K.input({type: 'date', value: K.addDays(K.today(), 900)}), birth: K.input({type: 'date', value: '1995-01-01'}), country: K.input({value: 'Egypt'})};
        box.appendChild(h('div', {class: 'stack'}, K.field('Full name', f.name), K.field('Email', f.email), h('div', {class: 'grid cols-2'}, K.field('Phone', f.phone), K.field('Country', f.country)),
          h('div', {class: 'grid cols-2'}, K.field('Licence number', f.licence), K.field('Licence expiry', f.expiry)), K.field('Date of birth', f.birth),
          K.btn('Create my account', 'primary big', function () {
            A('register', {name: f.name.value, email: f.email.value, phone: f.phone.value, licence: f.licence.value, expiry: f.expiry.value, birth: f.birth.value, country: f.country.value}).then(function (r) {
              /* Keep the new renter in this browser as well as in the reply: the
                 booking may land on an instance that never saw the signup. */
              SD.putRenter({id: r.id, name: r.name, email: r.email, phone: r.phone, licence: f.licence.value, expiry: f.expiry.value, birth: f.birth.value, country: f.country.value});
              enter(r);
            }).catch(K.fail);
          })));
      }
    }
    paintTabs(); paint();
    /* One surface: the photo carries the whole page, the words and the form sit
       on it. No half-and-half split with a dividing line down the middle. */
    g.appendChild(h('div', {class: 'gate-art'},
      h('img', {class: 'hero-photo', src: 'img/cars/suv-5.jpg', alt: 'A rental SUV on an open road at dusk'})));
    g.appendChild(h('div', {class: 'gate-form'},
      h('div', {class: 'gate-intro'},
        h('h1', null, 'Rent the perfect car'),
        h('p', null, 'Pick a car you like, choose your dates and drive away. Cars from five branches, one clear price.'),
        h('div', {class: 'perks'}, h('span', null, 'Instant booking'), h('span', null, 'Free cancellation'), h('span', null, 'Insurance included'))),
      h('div', {class: 'gate-card'},
        h('span', {class: 'brandmark'}, h('i', null, K.icon('car', 20)), 'Drivo'),
        h('h2', null, 'Welcome back'), h('p', {class: 'sub'}, 'Log in or create an account to book a car.'),
        tabs, box,
        h('div', {class: 'staff-link'}, h('div', null, h('b', null, 'I manage the fleet'), h('small', null, 'Open the fleet console for the desk team')),
          K.btn('Fleet console', 'ghost', function () { SD.deskSignIn(); }, 'chevr')),
        h('div', {class: 'row'}, K.langPicker(), K.themeButton()))));
  };

  /* the desk side is a deliberate choice: a passcode step, not a stray click */
  SD.deskSignIn = function () {
    var code = K.input({type: 'password', placeholder: 'Desk passcode', autocomplete: 'off'});
    var m = K.modal('Fleet console', h('div', {class: 'stack'},
      h('p', {class: 'hint-line'}, 'The desk side of the demo: fleet, bookings, contracts and payments. It is not a real staff account, so the demo passcode is printed right here.'),
      K.field('Desk passcode (demo: drivo-desk)', code)),
    [K.btn('Cancel', 'ghost', function () { m.close(); }), K.btn('Enter console', 'primary', function () {
      if ((code.value || '').trim().toLowerCase() !== 'drivo-desk') { K.toast('That passcode is not right', 'error'); return; }
      m.close(); SD.setSession({role: 'desk', id: 0, name: 'Fleet desk'}); location.hash = '#/dashboard'; SD.start();
    })]);
  };

  /* ------------------------------------------------------------ search popover */
  SD.pillText = function () {
    var t = trip(), w = window.innerWidth || 999, narrow = w < 520, mid = w < 1500;
    /* On a phone the times do not fit beside the branch, and a pill that reads
       "Jan 14 ..." is worse than one that leaves the times out. On a laptop the
       row is tighter than a 27-inch screen, so the times step out there too. */
    var a = narrow ? SD.d(t.start) : SD.d(t.start) + (mid ? '' : ' ' + t.pick);
    var b = narrow ? SD.d(t.end) : SD.d(t.end) + (mid ? '' : ' ' + t.ret);
    return [a + ' - ' + b, t.q || 'Anywhere'];
  };
  SD.openSearch = function () {
    var t = trip(), s = K.input({type: 'date', value: t.start, min: K.today()}), e = K.input({type: 'date', value: t.end, min: K.today()}), q = K.input({placeholder: 'Make, model or city', value: t.q || ''});
    var br = K.select([[0, 'All branches']].concat((SD.branchList || []).map(function (b) { return [b.id, b.name]; })), t.branch || 0);
    var pt = K.input({type: 'time', value: t.pick, 'aria-label': 'Pick-up time'}), rt = K.input({type: 'time', value: t.ret, 'aria-label': 'Return time'});
    var m = K.modal('Where and when', h('div', {class: 'searchpop'}, K.field('Search', q), h('div', {class: 'two'}, K.field('Pick-up date', s), K.field('Pick-up time', pt)),
      h('div', {class: 'two'}, K.field('Return date', e), K.field('Return time', rt)), K.field('Branch', br)),
      [h('button', {class: 'btn ghost', onclick: function () { m.close(); }}, 'Cancel'), h('button', {class: 'btn primary', onclick: function () {
        if (e.value <= s.value) { K.toast('Return must be after pick-up', 'error'); return; }
        SD.setTrip({start: s.value, end: e.value, pick: pt.value || '10:00', ret: rt.value || '10:00', q: q.value, branch: +br.value}); m.close(); SD.paintPill(); SD.go('explore'); K.refresh();
      }}, 'Search')]);
  };
  SD.paintPill = function () { var p = $('#pill'); if (!p) return; K.clear(p); var t = SD.pillText(); p.appendChild(h('span', null, 'Cars')); p.appendChild(h('span', null, t[0])); p.appendChild(h('span', null, t[1])); p.appendChild(h('i', null, K.icon('search', 16))); };

  /* ------------------------------------------------------------ explore */
  function carCard(c, t) {
    var heart = h('button', {class: 'heart' + (c.saved ? ' on' : ''), 'aria-label': 'Save', onclick: function (ev) {
      ev.stopPropagation(); A('favorite', {cid: SD.cid(), car_id: c.id}).then(function (r) { c.saved = !c.saved; heart.classList.toggle('on', c.saved); }).catch(K.fail); }}, K.icon('heart', 18));
    /* A real photograph of the exact car the listing names. See web/img/cars/CREDITS.md
       for the source and licence of every file; the drawn scene is only a fallback for a
       listing that has no photograph yet. */
    var PHOTO = {
      'City hatchback or similar': 'img/cars/hatchback-1.jpg',
      'Compact SUV or similar': 'img/cars/suv-1.jpg',
      'Mid-size SUV or similar': 'img/cars/suv-2.jpg',
      'Performance coupe or similar': 'img/cars/sports-2.jpg',
      'Premium SUV or similar': 'img/cars/suv-5.jpg',
      'Sport hatchback or similar': 'img/cars/hatchback-4.jpg',
      'Sports coupe or similar': 'img/cars/sports-1.jpg'
    };
    /* the catalogue is named by the class of car the photograph shows, so no year is claimed */
    var name = c.make + ' ' + c.model;
    var art = PHOTO[c.make + ' ' + c.model] ? h('img', {class: 'carphoto', src: PHOTO[c.make + ' ' + c.model], alt: c.make + ' ' + c.model, loading: 'lazy'}) : SD.carArt(c);
    var photo = h('div', {class: 'photo'}, art, heart, c.great_deal ? h('span', {class: 'tag'}, K.icon('bolt', 14), 'Great deal') : (c.instant ? h('span', {class: 'tag'}, K.icon('bolt', 14), 'Instant Book') : null));
    return h('article', {class: 'carcard', tabindex: '0', onclick: function () { SD.go('car', c.id); }, onkeydown: function (e) { if (e.key === 'Enter') SD.go('car', c.id); }}, photo,
      h('div', {class: 'body'},
        h('h4', null, name),
        h('div', {class: 'meta'}, SD.stars(c.rating), h('span', {class: 'sep'}, null), h('span', null, c.branch_name), h('span', {class: 'sep'}, null), h('span', null, c.seats + ' seats')),
        h('div', {class: 'price-line'}, h('div', {class: 'amount'}, h('b', null, K.money(c.price)), h('small', null, ' / day')), h('span', {class: 'pill'}, 'View car', K.icon('chevr', 14)))));
  }

  G.explore = function (root) {
    var t = trip(); K.loading(root);
    A('branches').then(function (bl) { SD.branchList = bl; SD.paintPill(); });
    var params = SD.qs({cid: SD.cid(), start: t.start, end: t.end, start_time: t.pick, end_time: t.ret, body: F.body, trans: F.trans, fuel: F.fuel, seats: F.seats, max: F.max, q: t.q, sort: F.sort, branch: t.branch, instant: F.instant ? 1 : 0});
    A('explore?' + params).then(function (cars) {
      K.clear(root);
      var chips = h('div', {class: 'chipbar'}, h('button', {class: 'bodychip' + (!F.body ? ' on' : ''), onclick: function () { F.body = ''; K.refresh(); }}, K.icon('car', 26), 'All'),
        /* the chips offer only the body types the catalogue actually has */
        Object.keys(cars.reduce(function (a, x) { a[x.body] = 1; return a; }, {})).map(function (b) { return h('button', {class: 'bodychip' + (F.body === b ? ' on' : ''), onclick: function () { F.body = b; K.refresh(); }}, SD.bodyIcon(b), b); }));
      function sel(opts, key, label) { var s = K.select(opts, F[key], {'aria-label': label}); s.addEventListener('change', function () { F[key] = key === 'seats' || key === 'max' ? +s.value : s.value; K.refresh(); }); return s; }
      var filters = h('div', {class: 'filters'}, sel([['', 'Any gearbox'], ['Automatic', 'Automatic'], ['Manual', 'Manual']], 'trans', 'Gearbox'),
        sel([['', 'Any fuel'], ['Petrol', 'Petrol'], ['Diesel', 'Diesel'], ['Hybrid', 'Hybrid'], ['Electric', 'Electric']], 'fuel', 'Fuel'),
        sel([[0, 'Any seats'], [4, '4+ seats'], [5, '5+ seats'], [7, '7+ seats']], 'seats', 'Seats'),
        sel([[0, 'Any price'], [40, 'Up to $40'], [70, 'Up to $70'], [110, 'Up to $110']], 'max', 'Price'),
        sel([['recommended', 'Recommended'], ['price', 'Lowest price'], ['rating', 'Top rated'], ['new', 'Newest']], 'sort', 'Sort'),
        h('button', {class: 'chip' + (F.instant ? ' on' : ''), onclick: function () { F.instant = !F.instant; K.refresh(); }}, K.icon('bolt', 14), 'Instant Book'));
      var left = h('div', null, h('p', {class: 'hint-line'}, SD.spec(cars.length, 'car') + ' for ' + SD.spec(nights(t), 'day') + ', ' + SD.d(t.start) + ' to ' + SD.d(t.end)),
        cars.length ? h('div', {class: 'cars-grid'}, cars.map(function (c) { return carCard(c, t); })) :
          h('div', {class: 'empty-big'}, K.icon('car', 44), h('h3', null, 'No cars match'), h('p', null, 'Try other dates or remove a filter.'), K.btn('Clear filters', 'primary', function () { F.body = F.trans = F.fuel = ''; F.seats = F.max = 0; F.instant = false; SD.setTrip(Object.assign(t, {q: '', branch: 0})); SD.paintPill(); K.refresh(); })));
      root.appendChild(chips); root.appendChild(filters);
      root.appendChild(h('div', {class: 'results'}, left, SD.map(cars, function (c) { SD.go('car', c.id); })));
    }).catch(K.fail);
  };

  /* ------------------------------------------------------------ car page */
  function priceCalendar(car, t, onPick) {
    var month = t.start.slice(0, 7), box = h('div');
    function draw() {
      K.clear(box);
      A('car/prices?id=' + car.id + '&month=' + month).then(function (map) {
        var first = new Date(month + '-01T00:00:00'), pad = (first.getDay() + 6) % 7, grid = h('div', {class: 'pricecal'});
        ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (d) { grid.appendChild(h('div', {class: 'dow'}, d)); });
        for (var i = 0; i < pad; i++) grid.appendChild(h('span', {class: 'blank'}, '.'));
        Object.keys(map).sort().forEach(function (iso) {
          var v = map[iso], cls = v.busy ? 'busy' : (iso === t.start || iso === t.end ? 'edge' : (iso > t.start && iso < t.end ? 'in' : ''));
          grid.appendChild(h('button', {type: 'button', class: cls, disabled: v.busy || iso < K.today(), title: v.busy ? 'Booked' : '', onclick: function () { onPick(iso); }}, String(+iso.slice(8)), h('small', null, '$' + Math.round(v.price))));
        });
        var title = K.date(month + '-01', {month: 'long', year: 'numeric'});
        function shift(n) { var d = new Date(month + '-01T00:00:00'); d.setMonth(d.getMonth() + n); month = K.iso(d).slice(0, 7); draw(); }
        box.appendChild(h('div', {class: 'row between', style: {marginBottom: '8px'}}, h('b', null, title), h('div', {class: 'row'}, h('button', {class: 'icon-btn', 'aria-label': 'Previous month', onclick: function () { shift(-1); }}, K.icon('chevl', 16)), h('button', {class: 'icon-btn', 'aria-label': 'Next month', onclick: function () { shift(1); }}, K.icon('chevr', 16)))));
        box.appendChild(grid);
      });
    }
    draw(); return box;
  }
  SD.quoteLines = function (q) {
    return h('div', {class: 'lines'}, q.lines.map(function (l) { return h('div', {class: l.amount < 0 ? 'neg' : ''}, h('span', null, l.label), h('span', null, K.money(l.amount))); }),
      h('div', {class: 'tot'}, h('span', null, 'Total'), h('span', null, K.money(q.total))));
  };
  G.car = function (root) {
    var id = +SD.arg(), t = trip(); K.loading(root);
    A('car?' + SD.qs({id: id, cid: SD.cid(), start: t.start, end: t.end})).then(function (c) {
      K.clear(root);
      var gal = h('div', {class: 'gallery'}, [0, 1, 2].map(function (v) { return h('div', null, SD.carArt(c, {variant: v})); }));
      var qbox = h('div'), cal = null;
      function pick(iso) {
        if (!t.end || t.end <= t.start || (t.start && t.end && (iso <= t.start || t.picking !== 'end'))) { t.start = iso; t.end = K.addDays(iso, 1); t.picking = 'end'; }
        else { t.end = iso; t.picking = 'start'; }
        SD.setTrip(t); paintQuote(); redrawCal();
      }
      var calWrap = h('div');
      function redrawCal() { K.clear(calWrap); calWrap.appendChild(priceCalendar(c, t, pick)); }
      var sIn = K.input({type: 'date', value: t.start, min: K.today(), 'aria-label': 'Pick-up'}), eIn = K.input({type: 'date', value: t.end, min: K.today(), 'aria-label': 'Return'});
      var pIn = K.input({type: 'time', value: t.pick, 'aria-label': 'Pick-up time'}), rIn = K.input({type: 'time', value: t.ret, 'aria-label': 'Return time'});
      function onDate() { if (eIn.value <= sIn.value) eIn.value = K.addDays(sIn.value, 1); t.start = sIn.value; t.end = eIn.value; t.pick = pIn.value || '10:00'; t.ret = rIn.value || '10:00'; SD.setTrip(t); paintQuote(); redrawCal(); }
      sIn.addEventListener('change', onDate); eIn.addEventListener('change', onDate); pIn.addEventListener('change', onDate); rIn.addEventListener('change', onDate);
      function paintQuote() {
        sIn.value = t.start; eIn.value = t.end; K.clear(qbox);
        A('quote', {car_id: c.id, start: t.start, end: t.end, start_time: t.pick, end_time: t.ret, customer_id: SD.cid(), extras: []}).then(function (q) {
          qbox.appendChild(SD.quoteLines(q));
          qbox.appendChild(q.available ? h('p', {class: 'hint-line'}, 'Free cancellation up to 48 hours before pick-up. Pay ' + K.money(q.deposit) + ' now.') : h('p', {class: 'badge bad'}, 'Not available on these dates'));
          btn.disabled = !q.available;
        }).catch(function (e) { qbox.appendChild(h('p', {class: 'badge bad'}, e.message)); btn.disabled = true; });
      }
      var btn = K.btn('Continue to book', 'primary big', function () { SD.go('checkout', c.id); });
      var heart = h('button', {class: 'icon-btn', 'aria-label': 'Save', onclick: function () { A('favorite', {cid: SD.cid(), car_id: c.id}).then(function () { c.saved = !c.saved; heart.classList.toggle('on', c.saved); }); }}, K.icon('heart', 20));
      if (c.saved) heart.classList.add('on');
      var box = h('aside', {class: 'bookbox'}, h('div', {class: 'big-price'}, h('b', null, K.money(c.daily_price)), h('small', null, 'base rate per day')), h('div', {class: 'dates'}, h('label', null, h('span', null, 'Pick-up'), sIn), h('label', null, h('span', null, 'Time'), pIn), h('label', null, h('span', null, 'Return'), eIn), h('label', null, h('span', null, 'Time'), rIn)), qbox, btn,
        h('div', {class: 'hint-line'}, 'This booking is not real: no car will be held.'),
        h('div', {class: 'hint-line'}, 'You will not be charged until you confirm.'));
      var specs = [['seat', SD.spec(c.seats, 'seat'), 'Capacity'], ['gear', c.transmission, 'Gearbox'], ['fuel', c.fuel, 'Fuel'], ['door', SD.spec(c.doors, 'door'), c.body], ['gauge', K.num(c.mileage) + ' km', 'Odometer'], ['pin', c.branch.city, c.branch.name]];
      var left = h('div', null, h('h1', null, c.make + ' ' + c.model + ' ' + c.year), h('div', {class: 'sub'}, SD.stars(c.rating), h('span', null, c.reviews + ' reviews'), h('span', null, c.trips + ' trips'), c.instant ? h('span', {class: 'allstar'}, K.icon('bolt', 14), 'Instant Book') : null, heart),
        h('div', {class: 'specs'}, specs.map(function (s) { return h('div', {class: 'spec'}, h('i', null, K.icon(s[0], 18)), h('div', null, h('b', null, s[1]), h('small', null, s[2]))); })),
        h('div', {class: 'sec'}, h('h3', null, 'About this car'), h('p', null, c.description)),
        h('div', {class: 'sec'}, h('h3', null, 'Features'), h('div', {class: 'feats'}, c.features.map(function (f) { return h('div', null, K.icon(f.icon, 18), f.name); }))),
        h('div', {class: 'sec'}, h('h3', null, 'Pick-up place'), h('div', {class: 'host'}, K.icon('pin', 26), h('div', null, h('b', null, c.branch.name), h('small', null, c.branch.address + ', ' + c.branch.city)), c.delivery ? h('span', {class: 'allstar'}, K.icon('truck', 14), 'Delivery available') : null)),
        h('div', {class: 'sec'}, h('h3', null, 'Prices and availability'), calWrap),
        h('div', {class: 'sec'}, h('h3', null, c.reviews ? 'Reviews' : 'No reviews yet'), c.reviews_list.map(function (r) { return h('div', {class: 'review'}, h('div', {class: 'row'}, K.avatar(r.name, 30), h('b', null, r.name), SD.stars(r.rating)), h('p', null, r.comment), h('small', null, SD.dl(r.created_on))); })),
        c.similar.length ? h('div', {class: 'sec'}, h('h3', null, 'Similar cars'), h('div', {class: 'cars-grid'}, c.similar.map(function (s) {
          return carCard(Object.assign({branch_name: c.branch.name, trips: 0, total: null, instant: 0, great_deal: false, saved: false}, s), t); }))) : null);
      root.appendChild(h('a', {class: 'btn ghost', onclick: function () { SD.go('explore'); }}, K.icon('chevl', 16), 'Back to results'));
      root.appendChild(gal); root.appendChild(h('div', {class: 'detail'}, left, box));
      redrawCal(); paintQuote();
    }).catch(K.fail);
  };

  /* ------------------------------------------------------------ checkout */
  G.checkout = function (root) {
    var id = +SD.arg(), t = trip(); K.loading(root);
    A('car?' + SD.qs({id: id, cid: SD.cid(), start: t.start, end: t.end})).then(function (c) {
      K.clear(root);
      var st = {plan: c.plans[0].id, extras: {}, delivery: false, promo: '', method: 'card', pick: c.branch_id, ret: c.branch_id, note: ''};
      var sum = h('div'), body = h('div');
      function payload() { return {car_id: c.id, start: t.start, end: t.end, start_time: t.pick, end_time: t.ret, customer_id: SD.cid(), promo: st.promo, insurance_id: st.plan, delivery: st.delivery, pickup_branch: st.pick, return_branch: st.ret,
        renter: SD.localRenter(SD.cid()),
        extras: Object.keys(st.extras).filter(function (k) { return st.extras[k] > 0; }).map(function (k) { return {id: +k, quantity: st.extras[k]}; })}; }
      var btn = K.btn('Confirm and pay', 'primary big', function () {
        var p = payload(); p.method = st.method; p.note = st.note;
        A('book', p).then(function (b) { SD.putBooking(b); SD.go('booked', b.id); }).catch(K.fail); }, 'check');
      function paintSum() {
        K.clear(sum);
        A('quote', payload()).then(function (q) {
          sum.appendChild(h('div', {class: 'bookbox'}, h('div', {style: {borderRadius: '14px', overflow: 'hidden', aspectRatio: '16/9'}}, SD.carArt(c)), h('b', null, c.make + ' ' + c.model + ' ' + c.year),
            h('span', {class: 'hint-line'}, SD.dl(t.start) + ' at ' + t.pick + ' to ' + SD.dl(t.end) + ' at ' + t.ret + ' (' + SD.spec(q.days, 'day') + ')'), SD.quoteLines(q),
            h('span', {class: 'hint-line'}, 'Your rate: ' + K.money(q.per_day) + ' per day, all in'),
            h('p', {class: 'hint-line'}, (st.method === 'cash' ? 'Deposit due at the desk: ' : 'Deposit charged now: ') + K.money(q.deposit)), btn));
          btn.disabled = !q.available;
        }).catch(function (e) { sum.appendChild(h('div', {class: 'bookbox'}, h('p', {class: 'badge bad'}, e.message))); });
      }
      function section(title, sub, content) { return h('div', {class: 'step'}, h('h3', null, title), h('p', null, sub), content); }
      var plans = h('div', {class: 'plans'});
      function paintPlans() { K.clear(plans); c.plans.forEach(function (p) { plans.appendChild(h('button', {type: 'button', class: 'plan' + (st.plan === p.id ? ' on' : ''), onclick: function () { st.plan = p.id; paintPlans(); paintSum(); }},
        K.icon('shield', 22), h('div', null, h('b', null, p.name), h('small', null, p.description + ' Deductible ' + K.money(p.deductible) + '.')), h('span', {class: 'pp'}, p.per_day ? K.money(p.per_day) + ' / day' : 'Included'))); }); }
      paintPlans();
      var ex = h('div'); c.extras_list.forEach(function (e) {
        var n = h('span', null, '0');
        function bump(d) { st.extras[e.id] = Math.max(0, Math.min(5, (st.extras[e.id] || 0) + d)); n.textContent = st.extras[e.id]; paintSum(); }
        ex.appendChild(h('div', {class: 'xrow'}, K.icon(e.icon, 20), h('div', {class: 'grow'}, h('b', null, e.name), h('small', null, K.money(e.price) + (e.per === 'day' ? ' per day' : ' per trip'))),
          h('div', {class: 'stepper'}, h('button', {type: 'button', 'aria-label': 'Less', onclick: function () { bump(-1); }}, '-'), n, h('button', {type: 'button', 'aria-label': 'More', onclick: function () { bump(1); }}, '+'))));
      });
      var brs = (SD.branchList || c.branches).map(function (b) { return [b.id, b.name + ', ' + b.city]; });
      var pickSel = K.select(brs, st.pick), retSel = K.select(brs, st.ret), del = h('input', {type: 'checkbox'});
      pickSel.addEventListener('change', function () { st.pick = +pickSel.value; paintSum(); }); retSel.addEventListener('change', function () { st.ret = +retSel.value; paintSum(); });
      del.addEventListener('change', function () { st.delivery = del.checked; paintSum(); });
      var promo = K.input({placeholder: 'Promo code'}); promo.addEventListener('change', function () { st.promo = promo.value.trim().toUpperCase(); paintSum(); });
      var methods = h('div', {class: 'paytabs'});
      var payNote = h('p', {class: 'hint-line'});
      function paintMethods() {
        K.clear(methods);
        [['card', 'Card'], ['wallet', 'Wallet'], ['cash', 'Cash at desk']].forEach(function (m) { methods.appendChild(h('button', {type: 'button', class: 'chip' + (st.method === m[0] ? ' on' : ''), onclick: function () { st.method = m[0]; paintMethods(); paintSum(); }}, m[1])); });
        payNote.textContent = st.method === 'cash'
          ? 'Nothing is charged now. The deposit is due at the desk when you pick the car up.'
          : 'Only the deposit is charged now. The rest is settled when you return the car.';
      }
      paintMethods();
      var note = h('textarea', {rows: 2, placeholder: 'Anything the branch should know'}); note.addEventListener('input', function () { st.note = note.value; });
      body.appendChild(h('a', {class: 'btn ghost', onclick: function () { SD.go('car', c.id); }}, K.icon('chevl', 16), 'Back to the car'));
      body.appendChild(section('Protection plan', 'Choose how covered you want to be.', plans));
      body.appendChild(section('Extras', 'Add what makes the trip easier.', ex));
      body.appendChild(section('Pick-up and return', 'Collect and return at any branch.', h('div', {class: 'stack'}, K.field('Pick-up branch', pickSel), K.field('Return branch', retSel),
        c.delivery ? h('label', {class: 'row'}, del, 'Deliver the car to my address') : null)));
      body.appendChild(section('Promo code', 'Have a code? Enter it here.', promo));
      body.appendChild(section('Payment', 'How you want to settle the deposit.', h('div', null, methods, payNote, note)));
      root.appendChild(SD.title('Review and book', 'One last look before you confirm'));
      root.appendChild(h('div', {class: 'checkout'}, body, sum)); paintSum();
    }).catch(K.fail);
  };

  /* ------------------------------------------------------------ booked */
  G.booked = function (root) {
    K.loading(root);
    var id = SD.arg();
    A('booking?id=' + id).catch(function () {
      /* The demo server may have put this booking on an instance that is gone;
         the browser still has the reply it was given. */
      var s = SD.findBooking(id);
      if (!s) throw new Error('This booking is not on the demo server any more, and this browser has no copy of it.');
      return s;
    }).then(function (b) {
      K.clear(root);
      var kv = function (k, v) { return h('div', null, h('small', null, k), h('b', null, v)); };
      var dep = (b.payments || []).filter(function (p) { return p.kind === 'deposit'; })[0];
      var paidLabel = dep && dep.method === 'cash' ? 'Deposit due at the desk' : 'Paid now';
      root.appendChild(h('div', {class: 'confirm'}, h('div', {class: 'tick'}, K.icon('check', 36)), h('h2', null, 'You are booked'),
        h('p', {class: 'hint-line'}, 'In this demo the booking is kept in this browser, so it is still here after a reload. The real system holds the car and emails the details.')));
      root.appendChild(h('div', {class: 'ticket'}, h('div', {class: 'pic'}, SD.carArt(b.car, {variant: 1})),
        h('div', {class: 'info'}, h('div', {class: 'row between'}, h('b', null, b.car.make + ' ' + b.car.model), h('span', {class: 'code'}, b.code)),
          h('div', {class: 'kv'}, kv('Pick-up', SD.dl(b.start_date)), kv('Return', SD.dl(b.end_date)), kv('From', b.pickup.name), kv('Return to', b.dropoff.name), kv('Plate', b.car.plate), kv('Protection', b.plan.name), kv(paidLabel, K.money(b.paid)), kv('Balance', K.money(b.balance)), kv('Total', K.money(b.total))),
          (b.extras && b.extras.length) ? h('div', {class: 'kv'}, b.extras.map(function (e) {
            return h('div', null, h('small', null, 'Extra'), h('b', null, e.name + ' x' + e.quantity + ' - ' + K.money(e.amount)));
          })) : null,
          h('div', {class: 'row'}, K.btn('View my trips', 'primary', function () { SD.go('trips'); }), K.btn('Keep exploring', 'ghost', function () { SD.go('explore'); }), K.btn('Print', 'ghost', function () { window.print(); }, 'printer')))));
    }).catch(K.fail);
  };

  /* ------------------------------------------------------------ trips */
  SD.tripCard = function (b, mine) {
    var acts = h('div', {class: 'acts'});
    acts.appendChild(K.btn('Details', 'ghost', function () { SD.tripDetail(b); }));
    if (mine) {
      if (b.can_cancel) acts.appendChild(K.btn('Cancel', 'ghost', function () { K.confirm('Cancel this trip', b.free_cancel ? 'Cancelling now is free. Your deposit is refunded.' : 'Cancelling now costs one day. The rest of the deposit is refunded.', 'Cancel trip', function () {
        A('cancel', {id: b.id}).then(function () { SD.patchBooking(b.id, {status: 'cancelled', can_cancel: false}); K.toast('Trip cancelled'); K.refresh(); })
          .catch(function () {
            var s = SD.patchBooking(b.id, {status: 'cancelled', can_cancel: false});
            if (s) { K.toast('Cancelled in this browser: the demo server never had this booking'); K.refresh(); }
            else K.toast('That trip is not on the demo server any more', 'error');
          });
      }, true); }));
      if (b.status === 'booked' || b.status === 'active') acts.appendChild(K.btn('Extend', 'ghost', function () {
        var d = K.input({type: 'date', value: K.addDays(b.end_date, 1), min: K.addDays(b.end_date, 1)}); var m = K.modal('Extend the rental', K.field('New return date', d), [K.btn('Extend', 'primary', function () { m.close();
          A('extend', {id: b.id, end: d.value}).then(function () { K.toast('Trip extended'); K.refresh(); })
            .catch(function () {
              var s = SD.patchBooking(b.id, {end_date: d.value});
              if (s) { K.toast('Extended in this browser: the demo server never had this booking'); K.refresh(); }
              else K.toast('That trip is not on the demo server any more', 'error');
            });
        })]); }));
      if (b.status === 'returned' && !b.review) acts.appendChild(K.btn('Rate this trip', 'primary', function () { SD.rateModal(b); }));
    }
    return h('article', {class: 'trip'}, h('div', {class: 'pic'}, SD.carArt(b.car)),
      h('div', null, h('div', {class: 'row'}, h('h4', null, b.car.make + ' ' + b.car.model), SD.statusBadge(b.status)), h('div', {class: 'meta'}, h('span', null, SD.d(b.start_date) + ' to ' + SD.d(b.end_date) + ' (' + b.days + ' days)'), h('span', null, b.pickup.name), h('span', null, b.code + ' - ' + K.money(b.total)))), acts);
  };
  SD.rateModal = function (b) {
    var r = 5, stars = h('div', {class: 'row'}), txt = h('textarea', {rows: 3, placeholder: 'How was the car?'});
    function paint() { K.clear(stars); for (var i = 1; i <= 5; i++) (function (i) { stars.appendChild(h('button', {type: 'button', class: 'icon-btn' + (i <= r ? ' on' : ''), 'aria-label': i + ' stars', style: {color: i <= r ? 'var(--teal-deep)' : 'var(--muted)'}, onclick: function () { r = i; paint(); }}, K.icon('star', 26))); })(i); }
    paint(); var m = K.modal('Rate your trip', h('div', {class: 'stack'}, stars, txt), [K.btn('Send review', 'primary', function () { m.close(); SD.post('review', {id: b.id, rating: r, comment: txt.value}, 'Thanks for your review'); })]);
  };
  SD.tripDetail = function (b) {
    A('booking?id=' + b.id).catch(function () { var s = SD.findBooking(b.id); if (!s) throw new Error('This booking is not on the demo server any more.'); return s; }).then(function (d) {
      var kv = function (k, v) { return h('div', null, h('small', null, k), h('b', null, v)); };
      K.modal(d.code, h('div', {class: 'stack'}, h('div', {class: 'kv'}, kv('Car', d.car.make + ' ' + d.car.model), kv('Status', d.status), kv('Pick-up', SD.dl(d.start_date)), kv('Return', SD.dl(d.end_date)), kv('Total', K.money(d.total)), kv('Paid', K.money(d.paid)), kv('Balance', K.money(d.balance)), kv('Protection', d.plan.name)),
        d.extras.length ? h('p', null, 'Extras: ' + d.extras.map(function (e) { return e.name + ' x' + e.quantity; }).join(', ')) : null,
        d.inspections.length ? h('div', {class: 'insp'}, d.inspections.map(function (i) { return h('div', {class: 'spec'}, h('div', null, h('b', null, i.phase === 'pickup' ? 'Picked up' : 'Returned'), h('small', null, K.num(i.mileage) + ' km, fuel ' + i.fuel_eighths + '/8'))); })) : null), null, {wide: true});
    });
  };
  G.trips = function (root) {
    K.loading(root);
    function draw(r) {
      var t = SD.myTrips(r);
      K.clear(root); root.appendChild(SD.title('My trips', 'Your upcoming and past rentals'));
      root.appendChild(h('h3', null, 'Upcoming')); root.appendChild(h('div', {class: 'stack', style: {margin: '12px 0 28px'}}, t.upcoming.length ? t.upcoming.map(function (b) { return SD.tripCard(b, true); }) : h('div', {class: 'empty-big'}, K.icon('car', 40), h('h3', null, 'No trips yet'), K.btn('Find a car', 'primary', function () { SD.go('explore'); }))));
      root.appendChild(h('h3', null, 'Past')); root.appendChild(h('div', {class: 'stack', style: {marginTop: '12px'}}, t.past.map(function (b) { return SD.tripCard(b, true); })));
      if (SD.bookings().length) root.appendChild(h('p', {class: 'hint-line'}, 'Bookings made in this browser stay here even when the demo server has forgotten them: it keeps its database per instance.'));
    }
    A('trips?cid=' + SD.cid()).then(draw).catch(function () { draw(null); });
  };
  G.saved = function (root) {
    K.loading(root);
    SD.load('saved?cid=' + SD.cid()).then(function (cars) {
      K.clear(root); root.appendChild(SD.title('Saved cars', 'Cars you marked with a heart')); var t = trip();
      root.appendChild(cars.length ? h('div', {class: 'cars-grid'}, cars.map(function (c) { return carCard(c, t); })) : h('div', {class: 'empty-big'}, K.icon('heart', 40), h('h3', null, 'Nothing saved yet'), K.btn('Explore cars', 'primary', function () { SD.go('explore'); })));
    });
  };

  /* ------------------------------------------------------------ inbox */
  G.inbox = function (root) {
    K.loading(root);
    SD.load('inbox?cid=' + SD.cid()).then(function (msgs) {
      K.clear(root); root.appendChild(SD.title('Inbox', 'Messages with the Drivo desk'));
      var log = h('div', {class: 'chat-log'}), inp = K.input({placeholder: 'Write a message', 'aria-label': 'Message'});
      msgs.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (m) { log.appendChild(h('div', {class: 'bub' + (m.sender === 'renter' ? ' me' : '')}, m.body, h('small', null, K.date(m.created_at, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}) + (m.code ? ' - ' + m.code : '')))); });
      function send() { if (!inp.value.trim()) return; A('message', {cid: SD.cid(), body: inp.value}).then(function () { K.refresh(); }).catch(K.fail); }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
      root.appendChild(h('div', {class: 'inbox'}, h('div', {class: 'tl-list'}, h('div', {class: 'thread on'}, K.avatar('Drivo Desk', 38), h('div', null, h('b', null, 'Drivo desk'), h('small', null, msgs.length ? msgs[0].body : 'Say hello')))),
        h('div', {class: 'chat'}, log, h('div', {class: 'chat-send'}, inp, K.btn('Send', 'primary', send, 'chevr')))));
      log.scrollTop = log.scrollHeight;
    });
  };

  /* ------------------------------------------------------------ profile */
  G.profile = function (root) {
    K.loading(root);
    SD.load('profile?cid=' + SD.cid()).then(function (p) {
      K.clear(root); root.appendChild(SD.title('Profile', 'Your licence, points and history'));
      var exp = p.license_expiry < K.today();
      root.appendChild(h('div', {class: 'grid cols-2'},
        h('div', {class: 'licence'}, h('div', {class: 'row between'}, h('b', null, 'Driver licence'), h('span', {class: 'tier'}, K.icon('star', 14), p.tier)), h('h2', {style: {color: '#fff', margin: '14px 0 4px'}}, p.name), h('small', null, p.license_no),
          h('div', {class: 'row between', style: {marginTop: '16px'}}, h('div', null, h('small', null, 'Expires'), h('b', null, SD.dl(p.license_expiry))), h('div', null, h('small', null, 'Country'), h('b', null, p.country)), h('div', null, h('small', null, 'Verified'), h('b', null, p.verified ? 'Yes' : 'Pending')))),
        K.card('Loyalty', h('div', {class: 'stack'}, K.stat('star', 'Points', K.num(p.points), p.next_tier_at ? K.num(p.next_tier_at - p.points) + ' to the next tier' : 'Top tier reached', 'var(--k1)'),
          K.stat('car', 'Trips', String(p.trips), 'Spent ' + K.money(p.spent), 'var(--k2)'), h('p', {class: 'hint-line'}, 'Your tier gives ' + Math.round(p.tier_discount * 100) + '% off every rental.')))));
      if (exp) root.appendChild(h('p', {class: 'badge bad'}, 'Your licence has expired. Renew it before the next trip.'));
      root.appendChild(K.card('Contact', h('div', {class: 'kv'}, h('div', null, h('small', null, 'Email'), h('b', null, p.email)), h('div', null, h('small', null, 'Phone'), h('b', null, p.phone)), h('div', null, h('small', null, 'Member since'), h('b', null, SD.dl(p.joined))), h('div', null, h('small', null, 'Age'), h('b', null, String(p.age))))));
    });
  };
})();
