/* Drivo web app, part 3: fleet console (dashboard, fleet calendar, bookings with pick-up and return, counter booking). */
(function () {
  'use strict';
  var h = K.h, A = K.api, D = SD.DESK;
  SD.DESK_NAV = [['dashboard', 'grid', 'Dashboard'], ['calendar', 'calendar', 'Fleet calendar'], ['bookings', 'list', 'Bookings'], ['counter', 'plus', 'Counter booking'], ['fleet', 'car', 'Fleet'],
    ['maintenance', 'wrench', 'Maintenance'], ['damages', 'alert', 'Damages'], ['renters', 'users', 'Renters'], ['pricing', 'dollar', 'Pricing'], ['reports', 'chart', 'Reports'], ['messages', 'chat', 'Messages'], ['reviews', 'star', 'Reviews'], ['settings', 'cog', 'Settings']];
  K.registerIcon('grid', 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z');
  var COLORS = ['#593bfb', '#0d9f7a', '#d97706', '#0e7490', '#a21caf', '#c42139', '#2563eb'];
  function mini(c) { return h('span', {class: 'mini'}, SD.carArt(c)); }
  function kv(k, v) { return h('div', null, h('small', null, k), h('b', null, v)); }
  function fuelBar(n) { var f = h('div', {class: 'fuel' + (n <= 2 ? ' low' : '')}); for (var i = 1; i <= 8; i++) f.appendChild(h('i', {class: i <= n ? 'on' : ''})); return f; }
  SD.fuelBar = fuelBar; SD.mini = mini; SD.kv = kv;

  /* ------------------------------------------------------------ booking dialogs */
  function inspectForm(kind, b, d) {
    var fuel = K.select([8, 7, 6, 5, 4, 3, 2, 1, 0].map(function (n) { return [n, n + ' / 8']; }), 8), km = K.input({type: 'number', min: 0, value: d.mileage}), clean = h('input', {type: 'checkbox', checked: true}), note = h('textarea', {rows: 2, placeholder: 'Notes'});
    var dmg = {on: false}, dBox = h('div', {class: 'stack'}), sev = K.select([['minor', 'Minor'], ['medium', 'Medium'], ['major', 'Major']], 'minor'), ddesc = K.input({placeholder: 'What happened'}), dcost = K.input({type: 'number', min: 0, placeholder: 'Repair cost'});
    var meth = K.select([['cash', 'Cash'], ['card', 'Card'], ['wallet', 'Wallet']], 'cash');
    var dchk = h('input', {type: 'checkbox'}); dchk.addEventListener('change', function () { dmg.on = dchk.checked; K.clear(dBox); if (dmg.on) { dBox.appendChild(K.field('Severity', sev)); dBox.appendChild(K.field('Description', ddesc)); dBox.appendChild(K.field('Cost', dcost)); } });
    var body = h('div', {class: 'stack'}, h('div', {class: 'grid cols-2'}, K.field('Fuel level', fuel), K.field('Odometer (km)', km)), h('label', {class: 'row'}, clean, 'Car is clean'), note);
    if (kind === 'return') { body.appendChild(h('label', {class: 'row'}, dchk, 'Report new damage')); body.appendChild(dBox); body.appendChild(K.field('Settle the balance with', meth)); }
    return {el: body, get: function () {
      var p = {id: b.id, fuel: +fuel.value, mileage: +km.value, clean: clean.checked, note: note.value};
      if (kind === 'return') { p.method = meth.value; if (dmg.on) p.damage = {severity: sev.value, description: ddesc.value, cost: +dcost.value || 0}; }
      return p; }};
  }
  SD.openBooking = function (id) {
    A('booking?id=' + id).then(function (b) {
      var acts = [];
      function fin(r, msg) { return function () { m.close(); K.toast(msg); K.refresh(); }; }
      if (b.status === 'booked') {
        acts.push(K.btn('Pick up', 'primary', function () { m.close(); SD.pickupDialog(b); }, 'car'));
        acts.push(K.btn('Mark no-show', 'ghost', function () { A('noshow', {id: b.id}).then(fin(0, 'Marked as no-show')).catch(K.fail); }));
        acts.push(K.btn('Cancel', 'ghost', function () { K.confirm('Cancel booking', 'The deposit is refunded under the cancellation rule.', 'Cancel booking', function () { A('cancel', {id: b.id}).then(fin(0, 'Booking cancelled')).catch(K.fail); }, true); }));
        acts.push(K.btn('Change car', 'ghost', function () { m.close(); changeCar(b); }));
      }
      if (b.status === 'active') acts.push(K.btn('Return car', 'primary', function () { m.close(); SD.returnDialog(b); }, 'check'));
      if (b.balance > 0 && (b.status === 'active' || b.status === 'booked')) acts.push(K.btn('Take payment', 'ghost', function () {
        var amt = K.input({type: 'number', value: b.balance, min: 0}), meth = K.select([['cash', 'Cash'], ['card', 'Card'], ['wallet', 'Wallet']], 'cash');
        var m2 = K.modal('Take payment', h('div', {class: 'stack'}, K.field('Amount', amt), K.field('Method', meth)), [K.btn('Save payment', 'primary', function () { m2.close(); SD.post('pay', {id: b.id, amount: +amt.value, method: meth.value}, 'Payment saved'); })]); }));
      acts.push(K.btn('Contract', 'ghost', function () { SD.contract(b.id); }));
      var rows = [['Car', b.car.make + ' ' + b.car.model + ' (' + b.car.plate + ')'], ['Renter', b.customer.name + ' (' + b.customer.tier + ')'], ['Pick-up', SD.dl(b.start_date) + ' at ' + b.start_time], ['Return', SD.dl(b.end_date) + ' at ' + b.end_time], ['Branches', b.pickup.name + ' to ' + b.dropoff.name],
        ['Protection', b.plan.name], ['Total', K.money(b.total)], ['Paid', K.money(b.paid)], ['Balance', K.money(b.balance)]];
      var fees = [['Base', b.base_total], ['Discount', -b.discount], ['Extras', b.extras_total], ['Protection', b.insurance_total], ['Delivery', b.delivery_fee], ['Young driver', b.young_fee], ['Late', b.late_fee], ['Fuel', b.fuel_fee], ['Extra km', b.km_fee], ['Damage', b.damage_fee], ['Tax', b.tax]].filter(function (f) { return f[1]; });
      var body = h('div', {class: 'stack'}, h('div', {class: 'row between'}, h('div', {class: 'row'}, mini(b.car), SD.statusBadge(b.status)), h('span', {class: 'code'}, b.code)), h('div', {class: 'kv'}, rows.map(function (r) { return kv(r[0], r[1]); })),
        h('div', {class: 'lines'}, fees.map(function (f) { return h('div', {class: f[1] < 0 ? 'neg' : ''}, h('span', null, f[0]), h('span', null, K.money(f[1]))); })),
        b.inspections.length ? h('div', {class: 'insp'}, b.inspections.map(function (i) { return h('div', {class: 'spec'}, h('div', null, h('b', null, i.phase === 'pickup' ? 'Pick-up check' : 'Return check'), h('small', null, K.num(i.mileage) + ' km' + (i.clean ? '' : ', needs cleaning')), fuelBar(i.fuel_eighths))); })) : null,
        b.damages.length ? h('p', {class: 'badge bad'}, b.damages.length + ' damage report(s) linked') : null, h('div', {class: 'row'}, acts));
      var m = K.modal('Booking ' + b.code, body, null, {wide: true});
    }).catch(K.fail);
  };
  SD.contract = function (id) {
    A('contract?id=' + id).then(function (k) {
      var rows = [['Renter', k.customer.name + ' - licence ' + k.customer.licence + ', expires ' + k.customer.licence_expiry], ['Contact', k.customer.phone + ' - ' + k.customer.email],
        ['Vehicle', k.car.title + ' - ' + k.car.plate + ' - ' + k.car.body + ', ' + SD.spec(k.car.seats, 'seat') + ', ' + k.car.transmission],
        ['Pick-up', SD.dl(k.start_date) + ' at ' + k.start_time + ' - ' + k.pickup], ['Return', SD.dl(k.end_date) + ' at ' + k.end_time + ' - ' + k.dropoff],
        ['Days', String(k.days)], ['Protection', k.plan], ['Total', K.money(k.total)], ['Deposit', K.money(k.deposit)], ['Paid', K.money(k.paid)], ['Balance', K.money(k.balance)]];
      var body = h('div', {class: 'contract'}, h('div', {class: 'row between'}, h('div', null, h('b', null, 'Drivo rental contract'), h('small', null, 'Contract ' + k.code + ' - issued ' + SD.dl(k.issued))), SD.statusBadge(k.status)),
        h('div', {class: 'kv'}, rows.map(function (r) { return kv(r[0], r[1]); })),
        h('div', {class: 'lines'}, k.lines.filter(function (l) { return l.amount; }).map(function (l) { return h('div', {class: l.amount < 0 ? 'neg' : ''}, h('span', null, l.label), h('span', null, K.money(l.amount))); })),
        h('p', {class: 'hint-line'}, 'The renter signs this at pick-up, and the car is handed over with a fuel and odometer check.'));
      var m = K.modal('Contract ' + k.code, body, [K.btn('Print', 'primary', function () { window.print(); }), K.btn('Close', 'ghost', function () { m.close(); })], {wide: true});
    }).catch(K.fail);
  };
  SD.pickupDialog = function (b) {
    var f = inspectForm('pickup', b, b.car), m = K.modal('Pick up ' + b.car.make + ' ' + b.car.model, f.el, [K.btn('Hand over the keys', 'primary', function () { A('pickup', f.get()).then(function () { m.close(); K.toast('Car handed over'); K.refresh(); }).catch(K.fail); })]);
  };
  SD.returnDialog = function (b) {
    var f = inspectForm('return', b, b.car), m = K.modal('Return ' + b.car.make + ' ' + b.car.model, f.el, [K.btn('Complete the return', 'primary', function () {
      A('return', f.get()).then(function (r) { m.close(); K.toast('Return complete. Balance ' + K.money(r.balance === undefined ? 0 : r.balance)); K.refresh(); }).catch(K.fail); })]);
  };
  function changeCar(b) {
    A('explore?' + SD.qs({start: b.start_date, end: b.end_date})).then(function (cars) {
      var sel = K.select(cars.filter(function (c) { return c.id !== b.car_id; }).map(function (c) { return [c.id, c.make + ' ' + c.model + ' - ' + c.plate + ' - ' + K.money(c.price)]; }), '');
      var m = K.modal('Change car', K.field('Free cars on these dates', sel), [K.btn('Switch car', 'primary', function () { m.close(); SD.post('changecar', {id: b.id, car_id: +sel.value}, 'Car changed'); })]);
    });
  }

  /* ------------------------------------------------------------ dashboard */
  function queue(title, rows, kind) {
    return K.card(title, h('div', {class: 'queue'}, rows.length ? rows.map(function (r) {
      return h('div', {class: 'q-item'}, mini(r), h('div', {class: 'grow'}, h('b', null, r.make + ' ' + r.model), h('small', null, r.renter + ' - ' + r.code + (r.late_days ? ' - ' + r.late_days + ' day(s) late' : ''))),
        K.btn(kind === 'out' ? 'Pick up' : 'Return', r.late_days ? 'danger' : 'primary', function () { A('booking?id=' + r.id).then(function (b) { (kind === 'out' ? SD.pickupDialog : SD.returnDialog)(b); }); }));
    }) : h('p', {class: 'empty'}, 'Nothing waiting')));
  }
  D.dashboard = function (root) {
    K.loading(root);
    SD.load('overview').then(function (o) {
      K.clear(root); root.appendChild(SD.title('Fleet dashboard', K.date(o.today, {weekday: 'long', month: 'long', day: 'numeric'}), [K.btn('New booking', 'primary', function () { SD.go('counter'); }, 'plus')]));
      var kp = function (cls, label, val, note, ico) { return h('div', {class: 'kpi ' + cls}, h('small', null, label), h('b', null, val), h('em', null, note), K.icon(ico, 30)); };
      root.appendChild(h('div', {class: 'kpis'}, kp('a', 'Cars on the road', String(o.out), o.available + ' free right now', 'car'), kp('b', 'Utilization', o.utilization + '%', o.fleet + ' cars in the fleet', 'gauge'),
        kp('c', 'Revenue this month', K.money(o.month_revenue), K.money(o.owed) + ' still owed', 'dollar'), kp('d', 'In the workshop', String(o.workshop), o.due_service.length + ' due for service', 'wrench'), kp('e', 'Upcoming bookings', String(o.upcoming), o.open_damages + ' open damage reports', 'calendar')));
      root.appendChild(h('div', {class: 'grid cols-2'}, queue('Pick-ups today', o.pickups, 'out'), queue('Returns due', o.returns, 'in')));
      root.appendChild(h('div', {class: 'grid cols-2', style: {marginTop: '16px'}},
        K.card('Revenue, last 14 days', K.bars(o.revenue_series.map(function (r, i) { return {label: r.label.slice(5), value: Math.round(r.value), color: COLORS[0]}; }))),
        K.card('Fleet by body type', h('div', {class: 'row'}, K.donut(o.fleet_by_body.map(function (p, i) { return {label: p.label, value: p.value, color: COLORS[i % COLORS.length]}; })), K.legend(o.fleet_by_body.map(function (p, i) { return {label: p.label + ' (' + p.value + ')', value: p.value, color: COLORS[i % COLORS.length]}; })))))); 
      root.appendChild(h('div', {class: 'grid cols-2', style: {marginTop: '16px'}},
        K.card('Service due', h('div', {class: 'queue'}, o.due_service.slice(0, 5).map(function (c) { return h('div', {class: 'q-item'}, h('div', {class: 'grow'}, h('b', null, c.make + ' ' + c.model + ' - ' + c.plate), h('small', null, K.num(c.mileage - c.last_service_km) + ' km since the last service')), K.btn('Schedule', 'ghost', function () { SD.go('maintenance'); })); }))),
        K.card('Licences expiring soon', h('div', {class: 'queue'}, o.licences_expiring.length ? o.licences_expiring.map(function (r) { return h('div', {class: 'q-item'}, K.avatar(r.name, 34), h('div', {class: 'grow'}, h('b', null, r.name), h('small', null, 'Expires ' + SD.dl(r.license_expiry)))); }) : h('p', {class: 'empty'}, 'All licences are valid')))));
    });
  };

  /* ------------------------------------------------------------ fleet calendar */
  var calStart = null, calDays = 21;
  D.calendar = function (root) {
    if (!calStart) calStart = K.addDays(K.today(), -3);
    K.loading(root);
    SD.load('grid?start=' + calStart + '&days=' + calDays).then(function (g) {
      K.clear(root);
      var shift = function (n) { calStart = K.addDays(calStart, n); K.refresh(); };
      root.appendChild(SD.title('Fleet calendar', 'Every car, every day. Click a bar to open the booking.', [K.btn('Earlier', 'ghost', function () { shift(-7); }, 'chevl'), K.btn('Today', 'ghost', function () { calStart = K.addDays(K.today(), -3); K.refresh(); }), K.btn('Later', 'ghost', function () { shift(7); }, 'chevr')]));
      root.appendChild(h('div', {class: 'keyrow'}, h('span', null, h('i', {style: {background: 'var(--s-booked)'}}), 'Booked'), h('span', null, h('i', {style: {background: 'var(--s-active)'}}), 'On the road'), h('span', null, h('i', {style: {background: 'var(--s-returned)'}}), 'Returned'), h('span', null, h('i', {style: {background: 'var(--s-work)'}}), 'Workshop')));
      var W = 46, grid = h('div', {class: 'tl-grid', style: {gridTemplateColumns: '200px repeat(' + g.days + ', ' + W + 'px)'}});
      grid.appendChild(h('div', {class: 'tl-h'}, 'Car'));
      var days = []; for (var i = 0; i < g.days; i++) { var iso = K.addDays(g.start, i); days.push(iso); var dd = new Date(iso + 'T00:00:00').getDay();
        grid.appendChild(h('div', {class: 'tl-h' + (iso === g.today ? ' today' : (dd === 5 || dd === 6 ? ' wk' : ''))}, K.date(iso, {weekday: 'narrow'}), h('br'), String(+iso.slice(8)))); }
      g.cars.forEach(function (c) {
        grid.appendChild(h('div', {class: 'tl-name'}, h('span', {class: 'sw', style: {background: c.color_hex}}), h('div', null, h('b', null, c.make + ' ' + c.model), h('small', null, c.plate))));
        days.forEach(function (iso, di) {
          var cell = h('div', {class: 'tl-cell' + (iso === g.today ? ' today' : '')});
          function bar(it, cls, label, fn) {
            var s = it.start_date, e = it.end_date;
            if ((di === 0 && s < iso && e > iso) || s === iso) {
              var from = s < iso ? iso : s, span = Math.max(1, Math.round((new Date(e) - new Date(from)) / 86400000)); span = Math.min(span, g.days - di);
              cell.appendChild(h('div', {class: 'tl-bar ' + cls, style: {width: (span * W - 6) + 'px', insetInlineStart: '2px'}, title: label, onclick: fn}, label));
            }
          }
          c.bookings.forEach(function (b) { if (b.status === 'cancelled' || b.status === 'no_show') return; bar(b, b.status === 'active' && b.end_date < g.today ? 'late' : b.status, b.renter, function () { SD.openBooking(b.id); }); });
          (c.work || []).forEach(function (w) { bar(w, 'work', w.kind || 'Service', null); });
          grid.appendChild(cell);
        });
      });
      root.appendChild(h('div', {class: 'tl'}, grid));
    });
  };

  /* ------------------------------------------------------------ bookings */
  var bFilter = '', bText = '';
  D.bookings = function (root) {
    K.loading(root);
    SD.load('bookings?' + SD.qs({status: bFilter, q: bText})).then(function (rows) {
      K.clear(root); root.appendChild(SD.title('Bookings', rows.length + ' bookings', [K.btn('Export CSV', 'ghost', function () { K.csv('bookings.csv', ['Code', 'Renter', 'Car', 'From', 'To', 'Status', 'Total', 'Paid'], rows.map(function (r) { return [r.code, r.renter, r.make + ' ' + r.model, r.start_date, r.end_date, r.status, r.total, r.paid]; })); }, 'download')]));
      var seg = h('div', {class: 'seg'}, [['', 'All'], ['today_out', 'Pick-ups today'], ['today_in', 'Returns due'], ['booked', 'Upcoming'], ['active', 'On the road'], ['returned', 'Returned'], ['cancelled', 'Cancelled']].map(function (s) { return h('button', {class: bFilter === s[0] ? 'on' : '', onclick: function () { bFilter = s[0]; K.refresh(); }}, s[1]); }));
      var q = K.input({type: 'search', placeholder: 'Code, renter, car', value: bText, 'aria-label': 'Search'}); q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { bText = q.value; K.refresh(); } });
      root.appendChild(h('div', {class: 'toolbar'}, seg, q));
      root.appendChild(K.card(null, K.table({pageSize: 12, rows: rows, onRow: function (r) { SD.openBooking(r.id); }, empty: 'No bookings here', cols: [
        {key: 'code', label: 'Code'}, {key: 'renter', label: 'Renter'}, {key: 'make', label: 'Car', render: function (r) { return r.make + ' ' + r.model; }}, {key: 'start_date', label: 'From', render: function (r) { return SD.d(r.start_date); }}, {key: 'end_date', label: 'To', render: function (r) { return SD.d(r.end_date); }},
        {key: 'status', label: 'Status', render: function (r) { return SD.statusBadge(r.status); }}, {key: 'total', label: 'Total', align: 'num', render: function (r) { return K.money(r.total); }}, {key: 'paid', label: 'Balance', align: 'num', render: function (r) { return r.overdue ? K.badge(K.money(r.balance), 'bad') : K.money(r.balance); }}]})));
    });
  };

  /* ------------------------------------------------------------ counter booking */
  D.counter = function (root) {
    K.loading(root);
    Promise.all([A('renters'), A('branches')]).then(function (res) {
      K.clear(root); var renters = res[0], brs = res[1];
      var st = {cid: renters[0].id, start: K.addDays(K.today(), 0), end: K.addDays(K.today(), 3), st: '09:00', et: '09:00', car: 0, plan: 1, promo: '', extras: {}, method: 'cash', delivery: false, pick: brs[0].id};
      var carBox = h('div', {class: 'cars-grid'}), sum = h('div');
      root.appendChild(SD.title('Counter booking', 'Book a car for a renter standing at the desk'));
      var cs = K.select(renters.map(function (r) { return [r.id, r.name + ' - ' + r.tier]; }), st.cid), sIn = K.input({type: 'date', value: st.start, min: K.today()}), eIn = K.input({type: 'date', value: st.end}), pr = K.input({placeholder: 'Promo code'});
      var sT = K.input({type: 'time', value: st.st, 'aria-label': 'Pick-up time'}), eT = K.input({type: 'time', value: st.et, 'aria-label': 'Return time'});
      var plans = K.select([[1, 'Basic'], [2, 'Standard'], [3, 'Premium']], 1), pm = K.select([['cash', 'Cash'], ['card', 'Card'], ['wallet', 'Wallet']], 'cash');
      A('pricing').then(function (p) { K.clear(plans); p.plans.forEach(function (x) { plans.appendChild(h('option', {value: x.id}, x.name + ' (' + K.money(x.per_day) + ' / day)')); }); });
      cs.addEventListener('change', function () { st.cid = +cs.value; quote(); }); sIn.addEventListener('change', function () { st.start = sIn.value; if (eIn.value <= sIn.value) { eIn.value = K.addDays(sIn.value, 1); st.end = eIn.value; } cars(); });
      eIn.addEventListener('change', function () { st.end = eIn.value; cars(); });
      sT.addEventListener('change', function () { st.st = sT.value; cars(); }); eT.addEventListener('change', function () { st.et = eT.value; cars(); }); plans.addEventListener('change', function () { st.plan = +plans.value; quote(); }); pr.addEventListener('change', function () { st.promo = pr.value.trim().toUpperCase(); quote(); }); pm.addEventListener('change', function () { st.method = pm.value; });
      function cars() {
        K.clear(carBox); A('explore?' + SD.qs({start: st.start, end: st.end, start_time: st.st, end_time: st.et})).then(function (list) {
          if (!list.some(function (c) { return c.id === st.car; })) st.car = 0;
          list.forEach(function (c) { carBox.appendChild(h('article', {class: 'carcard', onclick: function () { st.car = c.id; K.$$('.carcard', carBox).forEach(function (x) { x.style.outline = ''; }); this.style.outline = '3px solid var(--accent)'; quote(); }},
            h('div', {class: 'photo'}, SD.carArt(c)), h('h4', null, c.make + ' ' + c.model), h('div', {class: 'price-line'}, h('b', null, K.money(c.price)), h('small', null, 'per day, ' + c.branch_name)))); });
          quote();
        });
      }
      function payload() { return {customer_id: st.cid, car_id: st.car, start: st.start, end: st.end, start_time: st.st, end_time: st.et, promo: st.promo, insurance_id: st.plan, delivery: st.delivery, extras: [], method: st.method, pickup_branch: null, return_branch: null}; }
      function quote() {
        K.clear(sum); if (!st.car) { sum.appendChild(h('p', {class: 'hint-line'}, 'Choose a car below')); return; }
        A('quote', payload()).then(function (q) { sum.appendChild(SD.quoteLines(q)); sum.appendChild(K.btn('Create booking', 'primary big', function () { A('desk/book', payload()).then(function (b) { K.toast('Booked ' + b.code); SD.openBooking(b.id); }).catch(K.fail); }, 'check')); }).catch(function (e) { sum.appendChild(h('p', {class: 'badge bad'}, e.message)); });
      }
      root.appendChild(h('div', {class: 'grid cols-2'}, K.card('Renter and dates', h('div', {class: 'stack'}, K.field('Renter', cs), h('div', {class: 'grid cols-2'}, K.field('Pick-up', sIn), K.field('Return', eIn)), h('div', {class: 'grid cols-2'}, K.field('Pick-up time', sT), K.field('Return time', eT)), K.field('Protection', plans), K.field('Promo code', pr), K.field('Payment', pm))), K.card('Price', sum)));
      root.appendChild(h('h3', {style: {margin: '20px 0 12px'}}, 'Free cars on these dates')); root.appendChild(carBox); cars();
    });
  };
})();
