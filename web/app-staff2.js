/* Drivo web app, part 4: fleet console (fleet, maintenance, damages, renters, pricing, reports, messages, reviews). */
(function () {
  'use strict';
  var h = K.h, A = K.api, D = SD.DESK;
  var COLORS = ['#593bfb', '#0d9f7a', '#d97706', '#0e7490', '#a21caf', '#c42139', '#2563eb'];
  var BODIES = ['Sedan', 'Hatchback', 'SUV', 'Van', 'Convertible', 'Truck', 'Sports'];
  function badge(s) { var k = {active: 'ok', maintenance: 'warn', retired: '', open: 'bad', repaired: 'ok', charged: 'info', scheduled: 'info', in_shop: 'warn', done: 'ok'}[s] || ''; return K.badge(s.replace('_', ' '), k); }

  /* ------------------------------------------------------------ fleet */
  function carForm(c, done) {
    c = c || {};
    var f = {make: K.input({value: c.make || ''}), model: K.input({value: c.model || ''}), plate: K.input({value: c.plate || ''}), year: K.input({type: 'number', value: c.year || 2024}), color: K.input({value: c.color || ''}), hex: K.input({type: 'color', value: c.color_hex || '#593bfb'}),
      body: K.select(BODIES, c.body || 'Sedan'), trans: K.select(['Automatic', 'Manual'], c.transmission || 'Automatic'), fuel: K.select(['Petrol', 'Diesel', 'Hybrid', 'Electric'], c.fuel || 'Petrol'), seats: K.input({type: 'number', value: c.seats || 5, min: 1, max: 9}),
      price: K.input({type: 'number', value: c.daily_price || 50, min: 1}), km: K.input({type: 'number', value: c.mileage || 0}), scene: K.select(['city', 'coast', 'desert'], c.scene || 'city'), branch: K.select([[1, 'Downtown Cairo'], [2, 'Cairo Airport'], [3, 'Alexandria Corniche'], [4, 'New Giza'], [5, 'Hurghada Marina']], c.branch_id || 1)};
    A('branches').then(function (bl) { K.clear(f.branch); bl.forEach(function (b) { var o = h('option', {value: b.id}, b.name); if (b.id === (c.branch_id || 1)) o.selected = true; f.branch.appendChild(o); }); });
    var body = h('div', {class: 'stack'}, h('div', {class: 'grid cols-2'}, K.field('Make', f.make), K.field('Model', f.model)), h('div', {class: 'grid cols-2'}, K.field('Plate', f.plate), K.field('Year', f.year)),
      h('div', {class: 'grid cols-2'}, K.field('Colour name', f.color), K.field('Colour', f.hex)), h('div', {class: 'grid cols-2'}, K.field('Body', f.body), K.field('Gearbox', f.trans)), h('div', {class: 'grid cols-2'}, K.field('Fuel', f.fuel), K.field('Seats', f.seats)),
      h('div', {class: 'grid cols-2'}, K.field('Daily price', f.price), K.field('Odometer (km)', f.km)), h('div', {class: 'grid cols-2'}, K.field('Scenery', f.scene), K.field('Branch', f.branch)));
    var m = K.modal(c.id ? 'Edit car' : 'Add a car', body, [K.btn('Save', 'primary', function () {
      var p = {make: f.make.value, model: f.model.value, plate: f.plate.value, year: +f.year.value, color: f.color.value || 'Grey', color_hex: f.hex.value, body: f.body.value, transmission: f.trans.value, fuel: f.fuel.value, seats: +f.seats.value, daily_price: +f.price.value, mileage: +f.km.value, scene: f.scene.value, branch_id: +f.branch.value};
      A(c.id ? 'fleet/update' : 'fleet/add', Object.assign({id: c.id}, p)).then(function () { m.close(); K.toast('Saved'); K.refresh(); }).catch(K.fail); })], {wide: true});
  }
  var fBody = '', fStat = '';
  D.fleet = function (root) {
    K.loading(root);
    SD.load('fleet').then(function (cars) {
      K.clear(root); root.appendChild(SD.title('Fleet', cars.length + ' cars across all branches', [K.btn('Add a car', 'primary', function () { carForm(); }, 'plus')]));
      var seg = h('div', {class: 'seg'}, [['', 'All']].concat(BODIES.map(function (b) { return [b, b]; })).map(function (s) { return h('button', {class: fBody === s[0] ? 'on' : '', onclick: function () { fBody = s[0]; K.refresh(); }}, s[1]); }));
      var st = K.select([['', 'Any status'], ['active', 'Active'], ['maintenance', 'In workshop'], ['retired', 'Retired']], fStat); st.addEventListener('change', function () { fStat = st.value; K.refresh(); });
      root.appendChild(h('div', {class: 'toolbar'}, seg, st));
      var list = cars.filter(function (c) { return (!fBody || c.body === fBody) && (!fStat || c.status === fStat); });
      root.appendChild(h('div', {class: 'fleet-cards'}, list.map(function (c) {
        var since = c.mileage - c.last_service_km, pct = Math.min(100, Math.round(since / 150)), cls = since > 10000 ? 'bad' : since > 7500 ? 'warn' : '';
        return h('article', {class: 'fleet-card', onclick: function () { carDialog(c); }}, h('div', {class: 'photo'}, SD.carArt(c)),
          h('div', {class: 'body'}, h('div', {class: 'row between'}, h('b', null, c.make + ' ' + c.model), badge(c.out ? 'on the road' : c.status)), h('small', null, c.plate + ' - ' + c.branch_name + ' - ' + K.money(c.daily_price) + ' / day'),
            h('small', null, c.trips + ' trips, ' + K.money(c.revenue) + ' earned'), h('div', {class: 'svc ' + cls, title: 'Distance since the last service'}, h('i', {style: {width: pct + '%'}})), h('small', null, K.num(since) + ' km since service')));
      })));
    });
  };
  function carDialog(c) {
    var acts = [K.btn('Edit', 'ghost', function () { m.close(); carForm(c); }, 'edit'), K.btn('Schedule service', 'ghost', function () { m.close(); workDialog(c.id); }, 'wrench'), K.btn('Report damage', 'ghost', function () { m.close(); damageDialog(c.id); }, 'alert')];
    ['active', 'maintenance', 'retired'].filter(function (s) { return s !== c.status; }).forEach(function (s) { acts.push(K.btn('Set ' + s, 'ghost', function () { A('fleet/status', {id: c.id, status: s}).then(function () { m.close(); K.toast('Status updated'); K.refresh(); }).catch(K.fail); })); });
    var m = K.modal(c.make + ' ' + c.model + ' - ' + c.plate, h('div', {class: 'stack'}, h('div', {style: {borderRadius: '14px', overflow: 'hidden', aspectRatio: '16/8'}}, SD.carArt(c, {variant: 1})),
      h('div', {class: 'kv'}, SD.kv('Body', c.body), SD.kv('Gearbox', c.transmission), SD.kv('Fuel', c.fuel), SD.kv('Seats', String(c.seats)), SD.kv('Odometer', K.num(c.mileage) + ' km'), SD.kv('Rating', c.rating + ' (' + c.reviews + ')')), h('div', {class: 'row'}, acts)), null, {wide: true});
  }

  /* ------------------------------------------------------------ maintenance */
  function workDialog(carId) {
    A('fleet').then(function (cars) {
      var car = K.select(cars.map(function (c) { return [c.id, c.make + ' ' + c.model + ' - ' + c.plate]; }), carId || cars[0].id), kind = K.select(['Oil and filters', 'Brakes', 'Tyres', 'Full service', 'Air conditioning', 'Body repair'], 'Full service');
      var s = K.input({type: 'date', value: K.addDays(K.today(), 1)}), e = K.input({type: 'date', value: K.addDays(K.today(), 2)}), cost = K.input({type: 'number', value: 120, min: 0}), note = K.input({placeholder: 'Note'});
      var m = K.modal('Schedule maintenance', h('div', {class: 'stack'}, K.field('Car', car), K.field('Work', kind), h('div', {class: 'grid cols-2'}, K.field('From', s), K.field('To', e)), K.field('Estimated cost', cost), K.field('Note', note)),
        [K.btn('Schedule', 'primary', function () { A('maintenance/add', {car_id: +car.value, kind: kind.value, start: s.value, end: e.value, cost: +cost.value, note: note.value}).then(function () { m.close(); K.toast('Work order created'); K.refresh(); }).catch(K.fail); })]);
    });
  }
  D.maintenance = function (root) {
    K.loading(root);
    SD.load('maintenance').then(function (r) {
      K.clear(root); root.appendChild(SD.title('Maintenance', 'Work orders and cars due for service', [K.btn('New work order', 'primary', function () { workDialog(); }, 'plus')]));
      root.appendChild(h('div', {class: 'kpis'}, [['a', 'Work orders', String(r.items.length), 'all time', 'wrench'], ['c', 'In the shop', String(r.items.filter(function (i) { return i.status === 'in_shop'; }).length), 'right now', 'car'], ['b', 'Cost this month', K.money(r.cost_month), 'parts and labour', 'dollar'], ['d', 'Due for service', String(r.due.length), 'over 7,500 km', 'alert']].map(function (k) { return h('div', {class: 'kpi ' + k[0]}, h('small', null, k[1]), h('b', null, k[2]), h('em', null, k[3]), K.icon(k[4], 30)); })));
      var cols = [['scheduled', 'Scheduled'], ['in_shop', 'In the shop'], ['done', 'Done']];
      root.appendChild(h('div', {class: 'board'}, cols.map(function (c) {
        var items = r.items.filter(function (i) { return i.status === c[0]; }).slice(0, c[0] === 'done' ? 8 : 20);
        return h('div', {class: 'col'}, h('h4', null, h('span', null, c[1]), h('span', null, String(items.length))), items.map(function (i) {
          var next = c[0] === 'scheduled' ? 'in_shop' : c[0] === 'in_shop' ? 'done' : null;
          return h('div', {class: 'work-card', style: {borderInlineStartColor: i.color_hex}}, h('b', null, i.make + ' ' + i.model + ' - ' + i.plate), h('span', null, i.kind), h('small', null, SD.d(i.start_date) + ' to ' + SD.d(i.end_date) + ' - ' + K.money(i.cost)),
            next ? K.btn(next === 'done' ? 'Mark done' : 'Start work', 'ghost', function () { A('maintenance/set', {id: i.id, status: next}).then(function () { K.toast('Updated'); K.refresh(); }).catch(K.fail); }) : null);
        }));
      })));
      root.appendChild(K.card('Due for service', K.table({pageSize: 6, rows: r.due, cols: [{key: 'make', label: 'Car', render: function (c) { return c.make + ' ' + c.model; }}, {key: 'plate', label: 'Plate'}, {key: 'since', label: 'Since service', align: 'num', render: function (c) { return K.num(c.since === undefined ? c.mileage - c.last_service_km : c.since) + ' km'; }},
        {key: 'id', label: '', noSort: true, render: function (c) { return K.btn('Schedule', 'ghost', function () { workDialog(c.id); }); }}]}), null, 'mt'));
    });
  };

  /* ------------------------------------------------------------ damages */
  function damageDialog(carId) {
    A('fleet').then(function (cars) {
      var car = K.select(cars.map(function (c) { return [c.id, c.make + ' ' + c.model + ' - ' + c.plate]; }), carId || cars[0].id), sev = K.select([['minor', 'Minor'], ['medium', 'Medium'], ['major', 'Major (sends the car to the workshop)']], 'minor'), d = K.input({placeholder: 'What is damaged'}), cost = K.input({type: 'number', value: 100, min: 0});
      var m = K.modal('Report damage', h('div', {class: 'stack'}, K.field('Car', car), K.field('Severity', sev), K.field('Description', d), K.field('Repair cost', cost)), [K.btn('Save report', 'primary', function () { A('damage/add', {car_id: +car.value, severity: sev.value, description: d.value, cost: +cost.value}).then(function () { m.close(); K.toast('Damage reported'); K.refresh(); }).catch(K.fail); })]);
    });
  }
  D.damages = function (root) {
    K.loading(root);
    SD.load('damages').then(function (rows) {
      K.clear(root); root.appendChild(SD.title('Damages', rows.filter(function (r) { return r.status === 'open'; }).length + ' open reports', [K.btn('Report damage', 'primary', function () { damageDialog(); }, 'plus')]));
      root.appendChild(K.card(null, K.table({pageSize: 10, rows: rows, empty: 'No damage reports', cols: [{key: 'reported_on', label: 'Date', render: function (r) { return SD.d(r.reported_on); }}, {key: 'make', label: 'Car', render: function (r) { return r.make + ' ' + r.model + ' - ' + r.plate; }},
        {key: 'severity', label: 'Severity', render: function (r) { return h('span', {class: 'sev ' + r.severity}, r.severity); }}, {key: 'description', label: 'What happened'}, {key: 'code', label: 'Booking'}, {key: 'cost', label: 'Cost', align: 'num', render: function (r) { return K.money(r.cost); }},
        {key: 'status', label: 'Status', render: function (r) { return badge(r.status); }},
        {key: 'id', label: '', noSort: true, render: function (r) { return r.status === 'open' ? h('div', {class: 'row'}, K.btn('Repaired', 'ghost', function () { A('damage/set', {id: r.id, status: 'repaired'}).then(function () { K.refresh(); }).catch(K.fail); }), r.code ? K.btn('Charge renter', 'ghost', function () { A('damage/set', {id: r.id, status: 'charged'}).then(function () { K.toast('Charged to the booking'); K.refresh(); }).catch(K.fail); }) : null) : null; }}]})));
    });
  };

  /* ------------------------------------------------------------ renters */
  D.renters = function (root) {
    K.loading(root);
    SD.load('people').then(function (rows) {
      K.clear(root); root.appendChild(SD.title('Renters', rows.length + ' renters, checked licences and loyalty tiers'));
      root.appendChild(K.card(null, K.table({pageSize: 10, search: true, rows: rows, cols: [{key: 'name', label: 'Renter', render: function (r) { return h('div', {class: 'row'}, K.avatar(r.name, 30), h('div', null, h('b', null, r.name), h('small', {class: 'hint-line', style: {display: 'block'}}, r.email))); }},
        {key: 'tier', label: 'Tier', render: function (r) { return K.badge(r.tier, 'info'); }}, {key: 'trips', label: 'Trips', align: 'num'}, {key: 'spent', label: 'Spent', align: 'num', render: function (r) { return K.money(r.spent); }}, {key: 'points', label: 'Points', align: 'num', render: function (r) { return K.num(r.points); }},
        {key: 'license_expiry', label: 'Licence', render: function (r) { return r.expired ? h('span', {class: 'badge lic-bad'}, 'Expired ' + r.license_expiry) : r.license_expiry; }},
        {key: 'verified', label: 'Checks', noSort: true, render: function (r) { return h('div', {class: 'row'}, K.btn(r.verified ? 'Verified' : 'Verify', r.verified ? 'ghost' : 'primary', function () { A('people/verify', {id: r.id, verified: !r.verified}).then(function () { K.refresh(); }); }),
          K.btn(r.blocked ? 'Unblock' : 'Block', r.blocked ? 'primary' : 'ghost', function () { A('people/block', {id: r.id, blocked: !r.blocked}).then(function () { K.refresh(); }).catch(K.fail); })); }}]})));
    });
  };

  /* ------------------------------------------------------------ pricing */
  D.pricing = function (root) {
    K.loading(root);
    SD.load('pricing').then(function (p) {
      K.clear(root); root.appendChild(SD.title('Pricing', 'Seasons, promo codes, extras and protection plans'));
      function add(title, fields, path, map) {
        var inputs = fields.map(function (f) { return K.input({type: f[1], placeholder: f[0], value: f[2] || '', 'aria-label': f[0]}); });
        return h('div', {class: 'toolbar'}, inputs, K.btn(title, 'primary', function () { A(path, map(inputs.map(function (i) { return i.value; }))).then(function () { K.toast('Saved'); K.refresh(); }).catch(K.fail); }, 'plus'));
      }
      root.appendChild(K.card('Seasons', h('div', null, K.table({rows: p.seasons, pageSize: 6, cols: [{key: 'name', label: 'Season'}, {key: 'start_date', label: 'From'}, {key: 'end_date', label: 'To'}, {key: 'multiplier', label: 'Price factor', align: 'num', render: function (s) { return 'x' + s.multiplier; }},
        {key: 'id', label: '', noSort: true, render: function (s) { return K.btn('Delete', 'ghost', function () { A('season/delete', {id: s.id}).then(function () { K.refresh(); }); }); }}]}),
        add('Add season', [['Name', 'text'], ['From', 'date', K.today()], ['To', 'date', K.addDays(K.today(), 20)], ['Factor', 'number', '1.2']], 'season/add', function (v) { return {name: v[0], start: v[1], end: v[2], multiplier: +v[3]}; }))));
      root.appendChild(K.card('Promo codes', h('div', null, K.table({rows: p.promos, pageSize: 6, cols: [{key: 'code', label: 'Code'}, {key: 'percent', label: 'Off', align: 'num', render: function (r) { return r.percent + '%'; }}, {key: 'start_date', label: 'From'}, {key: 'end_date', label: 'To'}, {key: 'min_days', label: 'Min days', align: 'num'}, {key: 'uses_left', label: 'Uses left', align: 'num'}]}),
        add('Add promo', [['Code', 'text'], ['Percent', 'number', '10'], ['From', 'date', K.today()], ['To', 'date', K.addDays(K.today(), 60)], ['Min days', 'number', '1'], ['Uses', 'number', '100']], 'promo/add', function (v) { return {code: v[0], percent: +v[1], start: v[2], end: v[3], min_days: +v[4], uses: +v[5]}; })), null, 'mt'));
      root.appendChild(K.card('Extras', h('div', null, K.table({rows: p.extras, pageSize: 8, cols: [{key: 'name', label: 'Extra'}, {key: 'price', label: 'Price', align: 'num', render: function (r) { return K.money(r.price) + ' / ' + r.per; }}, {key: 'active', label: 'On sale', render: function (r) { return r.active ? K.badge('Yes', 'ok') : K.badge('Hidden', ''); }},
        {key: 'id', label: '', noSort: true, render: function (r) { return K.btn(r.active ? 'Hide' : 'Show', 'ghost', function () { A('extra/toggle', {id: r.id}).then(function () { K.refresh(); }); }); }}]}),
        add('Add extra', [['Name', 'text'], ['Price', 'number', '5']], 'extra/add', function (v) { return {name: v[0], price: +v[1], per: 'day', icon: 'star'}; })), null, 'mt'));
      root.appendChild(K.card('Protection plans', h('div', null, K.table({rows: p.plans, cols: [{key: 'name', label: 'Plan'}, {key: 'per_day', label: 'Per day', align: 'num', render: function (r) { return K.money(r.per_day); }}, {key: 'deductible', label: 'Deductible', align: 'num', render: function (r) { return K.money(r.deductible); }}, {key: 'description', label: 'Covers'}]}),
        add('Add plan', [['Name', 'text'], ['Per day', 'number', '9'], ['Deductible', 'number', '300'], ['Covers', 'text']], 'plan/add', function (v) { return {name: v[0], per_day: +v[1], deductible: +v[2], description: v[3]}; })), null, 'mt'));
    });
  };

  /* ------------------------------------------------------------ reports */
  var rMonth = null;
  D.reports = function (root) {
    if (!rMonth) rMonth = K.today().slice(0, 7);
    K.loading(root);
    SD.load('report?month=' + rMonth).then(function (r) {
      K.clear(root); var mIn = K.input({type: 'month', value: rMonth, 'aria-label': 'Month'}); mIn.addEventListener('change', function () { rMonth = mIn.value; K.refresh(); });
      root.appendChild(SD.title('Reports', 'Month by month performance', [mIn, K.btn('Export CSV', 'ghost', function () { K.csv('car-report-' + rMonth + '.csv', ['Car', 'Plate', 'Body', 'Days rented', 'Utilization', 'Revenue'], r.per_car.map(function (c) { return [c.car, c.plate, c.body, c.days, c.utilization, c.revenue]; })); }, 'download'), K.btn('Print', 'ghost', function () { window.print(); }, 'printer')]));
      root.appendChild(h('div', {class: 'kpis'}, [['a', 'Revenue', K.money(r.revenue), r.trips + ' trips', 'dollar'], ['b', 'Utilization', r.utilization + '%', 'of fleet days', 'gauge'], ['d', 'Average daily rate', K.money(r.adr), 'per rented day', 'car'], ['e', 'Revenue per car per day', K.money(r.revpac), 'RevPAC', 'chart'], ['c', 'Fees collected', K.money(r.fees), 'late, fuel, km, damage', 'alert']].map(function (k) { return h('div', {class: 'kpi ' + k[0]}, h('small', null, k[1]), h('b', null, k[2]), h('em', null, k[3]), K.icon(k[4], 30)); })));
      root.appendChild(h('div', {class: 'grid cols-2'}, K.card('Daily revenue', K.line(r.daily.map(function (d) { return {label: d.label.slice(8), value: Math.round(d.value)}; }))), K.card('Revenue by body type', K.bars(r.by_body.map(function (b, i) { return {label: b.label, value: Math.round(b.value), color: COLORS[i % COLORS.length]}; })))));
      root.appendChild(K.card('Revenue per car', K.table({pageSize: 10, rows: r.per_car, cols: [{key: 'car', label: 'Car'}, {key: 'plate', label: 'Plate'}, {key: 'body', label: 'Body'}, {key: 'days', label: 'Days', align: 'num'}, {key: 'utilization', label: 'Utilization', align: 'num', render: function (c) { return c.utilization + '%'; }}, {key: 'revenue', label: 'Revenue', align: 'num', render: function (c) { return K.money(c.revenue); }}]}), null, 'mt'));
    });
  };

  /* ------------------------------------------------------------ messages */
  D.messages = function (root) {
    K.loading(root);
    SD.load('threads').then(function (threads) {
      K.clear(root); root.appendChild(SD.title('Messages', 'Renters write to the desk here'));
      var cur = threads.length ? threads[0].customer_id : 0, list = h('div', {class: 'tl-list'}), chat = h('div', {class: 'chat'});
      function paintList() { K.clear(list); threads.forEach(function (t) { list.appendChild(h('button', {type: 'button', class: 'thread' + (t.customer_id === cur ? ' on' : ''), onclick: function () { cur = t.customer_id; t.unread = 0; paintList(); open(); }}, K.avatar(t.name, 36), h('div', null, h('b', null, t.name + (t.unread ? ' (' + t.unread + ')' : '')), h('small', null, t.body)))); }); }
      function open() {
        K.clear(chat); if (!cur) return;
        A('thread?cid=' + cur).then(function (msgs) {
          var log = h('div', {class: 'chat-log'}), inp = K.input({placeholder: 'Reply', 'aria-label': 'Reply'});
          msgs.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (m) { log.appendChild(h('div', {class: 'bub' + (m.sender === 'desk' ? ' me' : '')}, m.body, h('small', null, K.date(m.created_at, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}) + (m.code ? ' - ' + m.code : '')))); });
          function send() { if (!inp.value.trim()) return; A('reply', {cid: cur, body: inp.value}).then(function () { open(); }).catch(K.fail); }
          inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
          chat.appendChild(log); chat.appendChild(h('div', {class: 'chat-send'}, inp, K.btn('Send', 'primary', send, 'chevr'))); log.scrollTop = log.scrollHeight;
        });
      }
      paintList(); open(); root.appendChild(h('div', {class: 'inbox'}, list, chat));
    });
  };

  /* ------------------------------------------------------------ reviews */
  D.reviews = function (root) {
    K.loading(root);
    SD.load('reviews').then(function (r) {
      K.clear(root); root.appendChild(SD.title('Reviews', 'Average rating ' + r.avg + ' from ' + r.items.length + ' reviews'));
      root.appendChild(h('div', {class: 'grid cols-2'}, K.card('Rating split', K.bars(r.dist.map(function (d, i) { return {label: d.label, value: d.value, color: COLORS[i % COLORS.length]}; }))),
        K.card('Latest reviews', h('div', null, r.items.slice(0, 6).map(function (i) { return h('div', {class: 'review'}, h('div', {class: 'row'}, K.avatar(i.name, 30), h('b', null, i.name), SD.stars(i.rating)), h('small', null, i.make + ' ' + i.model + ' - ' + SD.dl(i.created_on)), h('p', null, i.comment)); })))));
    });
  };
})();
