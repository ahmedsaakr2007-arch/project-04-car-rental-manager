/* Drivo web app: the renter this browser created travels with its requests.
   The demo runs several instances and each has its own copy of the seed, so a
   renter who signed up on one request can be missing from the next. The browser
   keeps the renter it created and sends it with the quote and the booking, and
   the instance taking the booking creates the renter there instead of turning
   the visitor away. Loaded after app-scene.js and before app.js. */
(function () {
  'use strict';
  var SD = window.SD, K = window.K;
  if (!SD || !K || !K.api) return;
  var api = K.api;
  if (api.__renterWrapped) return;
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
