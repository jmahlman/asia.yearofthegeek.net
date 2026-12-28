---
---
(function () {
  // Once the trip is over (or when previewing a date after it), show the wrap-up tile at the end.
  var TRIP_END = Date.parse('2026-10-20T18:19:00-04:00');
  var LAST_DAY = '2026-10-20';
  var previewDate = new URLSearchParams(location.search).get('date');
  var tripOver = previewDate ? previewDate > LAST_DAY : Date.now() > TRIP_END;
  var finale = document.getElementById('home');
  if (tripOver) finale.hidden = false;
  else finale.remove();

  // tiles: everything that can scroll into focus. days: just the trip days.
  var tiles = Array.prototype.slice.call(document.querySelectorAll('.day'));
  var days = tiles.filter(function (d) { return d !== finale; });
  var hero = document.querySelector('.hero');
  var main = document.getElementById('main');
  var ship = document.getElementById('ship');
  // Two versions of us: the everyday one, and chibi us for while we're in Asia.
  var US_HOME = '{{ '/assets/img/us.png' | relative_url }}';
  var US_ASIA = '{{ '/assets/img/us-chibi.png' | relative_url }}';
  var US_IMG = US_HOME;
  function setAvatar(src) {
    if (src === US_IMG) return;
    US_IMG = src;
    Array.prototype.forEach.call(document.querySelectorAll('img.us-icon, img.us, img.cal-pin'), function (img) { img.src = src; });
  }
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Background map ---------- */

  var map = L.map('map', {
    zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
    boxZoom: false, keyboard: false, touchZoom: false, tap: false, zoomSnap: 0.25
  });
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18,
    attribution: 'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors'
  }).addTo(map);

  function parse(el, key) {
    var v = el.getAttribute('data-' + key);
    return v ? JSON.parse(v) : null;
  }

  // Keep each hop of a flight on the short way round (across the Pacific, not the Atlantic).
  function unwrap(points) {
    var out = [points[0].slice()];
    for (var i = 1; i < points.length; i++) {
      var lng = points[i][1], prev = out[i - 1][1];
      while (lng - prev > 180) lng -= 360;
      while (lng - prev < -180) lng += 360;
      out.push([points[i][0], lng]);
    }
    return out;
  }

  // The whole trip on the ground and at sea, drawn faintly underneath.
  var tripPoints = [];
  days.forEach(function (d) {
    var c = parse(d, 'coords');
    if (!c) return;
    var last = tripPoints[tripPoints.length - 1];
    if (!last || last[0] !== c[0] || last[1] !== c[1]) tripPoints.push(c);
  });
  L.polyline(tripPoints, { color: '#23213A', weight: 3, opacity: 0.35, dashArray: '2 8', lineCap: 'round' }).addTo(map);

  var flight = L.polyline([], { color: '#E0529C', weight: 4, opacity: 0.9, dashArray: '1 10', lineCap: 'round' }).addTo(map);
  // A plain dot for whichever day the reader has scrolled to.
  var spot = L.marker(tripPoints[0], {
    icon: L.divIcon({ className: 'spot land', html: '<span></span>', iconSize: [22, 22] }),
    interactive: false, keyboard: false, opacity: 0
  }).addTo(map);

  // John and Alessa, standing wherever they really are right now. Scrolling never moves them.
  var HOME = [39.8744, -75.2424];
  var us = L.marker(HOME, {
    icon: L.divIcon({
      className: 'dot land',
      html: '<span class="base"></span>' +
        '<img class="us" src="' + US_IMG + '" alt="">' +
        '<span class="bubble" aria-hidden="true">Yo!</span>',
      iconSize: [72, 84],
      iconAnchor: [36, 76]
    }),
    interactive: false, keyboard: false, zIndexOffset: 2000
  }).addTo(map);

  /* ---------- SNES-style moves: a jump with a "!" ---------- */

  var talkTimer, jumpTimer;
  function usJump(talk) {
    var el = us.getElement();
    if (!el || reduceMotion) return;
    el.classList.remove('hopping');
    void el.offsetWidth; // restart the animation if it's mid-jump
    el.classList.add('hopping');
    clearTimeout(jumpTimer);
    jumpTimer = setTimeout(function () { el.classList.remove('hopping'); }, 700);
    if (talk) {
      el.classList.add('talk');
      clearTimeout(talkTimer);
      talkTimer = setTimeout(function () { el.classList.remove('talk'); }, 1600);
    }
  }
  // The marker isn't drawn until the map has a view, so listen on the map container.
  document.getElementById('map').addEventListener('click', function (e) {
    if (e.target.closest('.dot')) usJump(true);
  });


  // On wide screens the cards sit on the left, so center things in the space to their right.
  // On narrow screens the focused card sits at the bottom instead, with the map showing above it.
  function narrow() { return window.innerWidth < 900; }
  var CLOCKS_H = 96; // room kept free for the clock bar at the bottom
  function focusLine() { return narrow() ? window.innerHeight - CLOCKS_H : window.innerHeight / 2; }
  function cardTop(target) {
    var card = target && target.querySelector && target.querySelector('.card');
    return window.innerHeight - CLOCKS_H - (card ? card.offsetHeight : window.innerHeight * 0.4);
  }
  function leftPad() {
    return narrow() ? 0 : main.getBoundingClientRect().right;
  }
  function offsetCenter(latlng, zoom, target) {
    var px = map.project(latlng, zoom);
    if (narrow()) {
      // Put the spot midway between the top buttons and the top of the card.
      var y = Math.max(90, (60 + cardTop(target)) / 2);
      return map.unproject(px.add([0, window.innerHeight / 2 - y]), zoom);
    }
    return map.unproject(px.subtract([leftPad() / 2, 0]), zoom);
  }
  function fit(points, target) {
    var opts = narrow()
      ? { paddingTopLeft: [30, 70], paddingBottomRight: [30, window.innerHeight - Math.max(200, cardTop(target)) + 20], maxZoom: 9 }
      : { paddingTopLeft: [leftPad() + 60, 60], paddingBottomRight: [60, 60], maxZoom: 9 };
    if (reduceMotion) map.fitBounds(points, opts);
    else map.flyToBounds(points, L.extend({ duration: 1.4 }, opts));
  }
  function setSpot(latlng, mode) {
    if (!latlng) { spot.setOpacity(0); return; }
    spot.setLatLng(latlng);
    spot.getElement().className = 'leaflet-marker-icon spot ' + mode;
    // No need for a dot where John and Alessa are already standing.
    spot.setOpacity(us.getLatLng().distanceTo(latlng) < 500 ? 0 : 1);
  }

  var shown = null;
  function show(target) {
    if (target === shown) return;
    shown = target;

    if (target === 'overview') {
      ship.classList.remove('show');
      flight.setLatLngs([]);
      setSpot(null);
      fit(tripPoints);
      return;
    }

    var mode = target.getAttribute('data-mode');
    ship.classList.toggle('show', mode === 'sea');
    // Only once scrolling has settled here, so zooming past the birthday doesn't set it off.
    if (target.querySelector('.party')) party();

    var route = parse(target, 'route');
    if (route) {
      route = unwrap(route);
      flight.setLatLngs(route);
      setSpot(null);
      fit(route, target);
      return;
    }

    flight.setLatLngs([]);
    var c = parse(target, 'coords');
    if (!c) return;
    setSpot(c, mode);
    var zoom = mode === 'sea' ? 6 : 10;
    var center = offsetCenter(c, zoom, target);
    if (reduceMotion) map.setView(center, zoom);
    else map.flyTo(center, zoom, { duration: 1.6 });
    // Landing on where we are right now: we say hi.
    if (target.classList.contains('today')) {
      map.once('moveend', function () { if (shown === target) setTimeout(function () { usJump(true); }, 150); });
    }
  }

  map.fitBounds(tripPoints, { paddingTopLeft: [leftPad() + 60, 60], paddingBottomRight: [60, 60] });
  shown = 'overview';

  /* ---------- Focus fading while scrolling ---------- */

  var pending = null, timer = null;

  /* ---------- Party time (days with celebrate:) ---------- */

  var balloons = document.getElementById('balloons');
  var partying = false;
  function party() {
    if (partying || reduceMotion) return;
    partying = true;
    if (window.confetti) {
      var colors = ['#FFD23F', '#E0529C', '#2F80ED', '#34A36B', '#ffffff'];
      confetti({ particleCount: 90, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors: colors });
      confetti({ particleCount: 90, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors: colors });
      setTimeout(function () { confetti({ particleCount: 120, spread: 110, startVelocity: 35, origin: { y: 0.35 }, colors: colors }); }, 450);
    }
    var html = '';
    for (var i = 0; i < 14; i++) {
      html += '<span style="left:' + (Math.random() * 92 + 2).toFixed(1) + '%;' +
        'animation-delay:' + (Math.random() * 1.8).toFixed(2) + 's;' +
        'animation-duration:' + (5 + Math.random() * 3).toFixed(2) + 's;' +
        'filter:hue-rotate(' + Math.round(Math.random() * 360) + 'deg);' +
        'font-size:' + (2.2 + Math.random() * 1.6).toFixed(2) + 'rem">🎈</span>';
    }
    balloons.innerHTML = html;
    // Let it finish before it can go again, so scrolling back and forth doesn't spam it.
    setTimeout(function () { balloons.innerHTML = ''; partying = false; }, 10000);
  }

  function update() {
    var mid = focusLine();
    var best = null, bestDist = Infinity;
    tiles.forEach(function (d) {
      var r = d.querySelector('.card').getBoundingClientRect();
      // Wide: how far the card's middle is from the middle of the screen. Narrow: its bottom from the bottom.
      // A card that spans that line (like a tall, opened one being read) counts as fully in focus.
      var dist = r.top < mid && r.bottom >= mid - 2 ? 0 : Math.abs((narrow() ? r.bottom : r.top + r.height / 2) - mid);
      // 1 when centered, fading to 0 about 60% of a screen away
      var f = Math.max(0, 1 - dist / (window.innerHeight * 0.6));
      d.style.setProperty('--f', f.toFixed(3));
      if (dist < bestDist) { bestDist = dist; best = d; }
    });
    tiles.forEach(function (d) { d.classList.toggle('focus', d === best); });

    if (overviewOn) return;
    var target = hero.getBoundingClientRect().bottom > (narrow() ? window.innerHeight / 2 : mid) ? 'overview' : best;
    // Wait for scrolling to settle a moment so fast flicks don't queue up a dozen flights.
    if (target !== pending) {
      pending = target;
      clearTimeout(timer);
      timer = setTimeout(function () { show(pending); }, 180);
    }
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { map.invalidateSize(); shown = null; update(); tick(); });

  /* ---------- Where are we today? ---------- */

  // Korea and Japan are both UTC+9, so "today" follows their calendar.
  var start = Date.parse('2026-09-29T07:05:00-04:00');
  var end = TRIP_END;
  var first = '2026-09-29', last = LAST_DAY;
  var now = Date.now();
  var status = document.getElementById('status');
  var jump = document.getElementById('jump');

  var todayDate = null;
  function markToday() {
    if (tripOver) {
      status.textContent = 'We made it home! Thanks for following along. 🎉';
      jump.hidden = false;
      jump.href = '#home';
      jump.innerHTML = '<img class="us-icon" src="' + US_IMG + '" alt=""> See how it ended';
      return;
    }
    var today = previewDate;
    if (!today) {
      if (now < start) {
        var n = Math.ceil((start - now) / 86400000);
        status.textContent = n + ' more sleep' + (n === 1 ? '' : 's') + ' until wheels up! Sep 29 to Oct 20, 2026.';
        return;
      }
      var k = new Date(now + 9 * 3600000);
      today = k.getUTCFullYear() + '-' + String(k.getUTCMonth() + 1).padStart(2, '0') + '-' + String(k.getUTCDate()).padStart(2, '0');
      if (today < first) today = first;
      if (today > last) today = last;
    }

    var sub = document.getElementById('day-' + today);
    if (!sub) return;
    var el = sub.closest('.day');
    el.classList.add('today');
    sub.classList.add('today');
    todayDate = today;
    document.getElementById('today-btn').hidden = false;
    var cheer = sub.querySelector('.party-title');
    status.textContent = cheer ? cheer.textContent.trim() : 'Right now: ' + el.querySelector('h2').textContent + ' ' + sub.getAttribute('data-emoji');
    jump.hidden = false;
    jump.href = '#day-' + today;
    // Jump straight there once everything has laid out (a smooth scroll this early gets cancelled).
    window.addEventListener('load', function () {
      el.querySelector('.card').scrollIntoView({ block: narrow() ? 'end' : 'center', behavior: 'instant' });
      update();
    });
  }

  /* ---------- Shared: jump to a tile ---------- */

  function goTo(date) {
    var sub = document.getElementById('day-' + date);
    if (!sub) return;
    sub.closest('.day').querySelector('.card').scrollIntoView({ block: narrow() ? 'end' : 'center', behavior: reduceMotion ? 'instant' : 'smooth' });
  }

  /* ---------- Overview: the whole trip, one marker per stop ---------- */

  var overviewOn = false;
  var overviewBtn = document.getElementById('overview-btn');
  var stops = L.layerGroup();
  var zoomControl = L.control.zoom({ position: 'bottomright' });
  var todayMarker = null;
  var interactions = ['dragging', 'scrollWheelZoom', 'doubleClickZoom', 'touchZoom', 'boxZoom', 'keyboard'];

  // Built the first time the overview opens, so today's stop is already known.
  function buildStops() {
    days.forEach(function (d) {
      var c = parse(d, 'coords');
      if (!c) return;
      var date = d.getAttribute('data-dates').split(' ')[0];
      var place = d.querySelector('h2').textContent;
      var when = d.querySelector('.when strong').textContent;
      var isToday = d.classList.contains('today');
      var emoji = d.querySelector('.node').textContent.trim();

      var popup = document.createElement('div');
      popup.className = 'stop-popup';
      popup.innerHTML = (isToday ? '<p class="here"><img class="us-icon" src="' + US_IMG + '" alt=""> We are here today</p>' : '') +
        '<strong></strong><span></span><button type="button">Open this day →</button>';
      popup.querySelector('strong').textContent = emoji + ' ' + place;
      popup.querySelector('span').textContent = when;
      popup.querySelector('button').addEventListener('click', function () {
        setOverview(false);
        goTo(date);
      });

      var marker = L.marker(c, {
        icon: L.divIcon({
          className: 'stop ' + d.getAttribute('data-mode') + (isToday ? ' today' : ''),
          html: '<span>' + emoji + '</span>' + '',
          iconSize: [40, 40]
        }),
        title: place + ' · ' + when,
        riseOnHover: true,
        zIndexOffset: isToday ? 1000 : 0
      })
        .bindPopup(popup, { offset: [0, -14], closeButton: false })
        .on('click', function () {
          var zoom = Math.max(map.getZoom(), d.getAttribute('data-mode') === 'sea' ? 7 : 10);
          if (reduceMotion) map.setView(c, zoom);
          else map.flyTo(c, zoom, { duration: 1.2 });
        })
        .addTo(stops);
      if (isToday) todayMarker = marker;
    });
  }

  function setOverview(on) {
    if (on === overviewOn) return;
    overviewOn = on;
    document.body.classList.toggle('is-overview', on);
    overviewBtn.setAttribute('aria-pressed', on);
    overviewBtn.querySelector('.label').textContent = on ? 'Back to days' : 'Overview';
    startBtn.querySelector('.label').textContent = on ? 'Reset' : 'Start';
    interactions.forEach(function (h) { map[h][on ? 'enable' : 'disable'](); });

    if (on) {
      clearTimeout(timer);
      ship.classList.remove('show');
      flight.setLatLngs([]);
      setSpot(null);
      if (!stops.getLayers().length) buildStops();
      stops.addTo(map);
      zoomControl.addTo(map);
      fitTrip();
    } else {
      map.closePopup();
      map.removeLayer(stops);
      zoomControl.remove();
      shown = pending = null;
      update();
    }
  }

  function fitTrip() {
    var opts = { padding: [70, 70] };
    if (reduceMotion) map.fitBounds(tripPoints, opts);
    else map.flyToBounds(tripPoints, L.extend({ duration: 1.2 }, opts));
  }

  overviewBtn.addEventListener('click', function () { setOverview(!overviewOn); });

  /* ---------- Start and Today buttons ---------- */

  var startBtn = document.getElementById('start-btn');
  var todayBtn = document.getElementById('today-btn');

  // In the overview, "Reset" zooms back out to the whole trip. Otherwise, back to the top of the page.
  startBtn.addEventListener('click', function () {
    if (overviewOn) {
      map.closePopup();
      fitTrip();
    } else {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' });
    }
  });

  todayBtn.addEventListener('click', function () {
    if (!todayDate) return;
    if (overviewOn && todayMarker) {
      todayMarker.fire('click');
      todayMarker.openPopup();
    } else {
      goTo(todayDate);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overviewOn) setOverview(false);
  });

  /* ---------- Calendar ---------- */

  var calendar = document.getElementById('calendar');
  var calGrid = document.getElementById('cal-grid');
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function buildCalendar() {
    var byDate = {};
    var subs = Array.prototype.slice.call(document.querySelectorAll('.sub'));
    subs.forEach(function (sub) {
      var day = sub.closest('.day');
      byDate[sub.id.slice(4)] = {
        emoji: sub.getAttribute('data-emoji'),
        place: day.querySelector('h2').textContent.split(',')[0],
        mode: day.getAttribute('data-mode'),
        today: sub.classList.contains('today')
      };
    });

    var html = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (w) {
      return '<div class="cal-dow">' + w + '</div>';
    }).join('');

    // Whole weeks, Sunday to Saturday, covering the trip. Dates are handled in UTC to dodge DST.
    var firstDay = new Date(subs[0].id.slice(4) + 'T00:00:00Z');
    var lastDay = new Date(subs[subs.length - 1].id.slice(4) + 'T00:00:00Z');
    var d = new Date(firstDay); d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    var stop = new Date(lastDay); stop.setUTCDate(stop.getUTCDate() + 6 - stop.getUTCDay());

    for (var shownMonth = -1; d <= stop; d.setUTCDate(d.getUTCDate() + 1)) {
      var iso = d.toISOString().slice(0, 10);
      var info = byDate[iso];
      var num = d.getUTCDate();
      if (d.getUTCMonth() !== shownMonth) { num = months[d.getUTCMonth()] + ' ' + num; shownMonth = d.getUTCMonth(); }
      if (!info) {
        html += '<div class="cal-day off"><span class="cal-num">' + num + '</span></div>';
        continue;
      }
      html += '<button type="button" class="cal-day ' + info.mode + (info.today ? ' today' : '') + '" data-date="' + iso + '">' +
        '<span class="cal-num">' + num + '</span>' +
        (info.today ? '<img class="cal-pin" src="' + US_IMG + '" alt="We are here today" title="We are here today">' : '') +
        '<span class="cal-emoji" aria-hidden="true">' + info.emoji + '</span>' +
        '<span class="cal-place">' + info.place + '</span>' +
        '</button>';
    }
    calGrid.innerHTML = html;
  }

  calGrid.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-date]');
    if (!btn) return;
    calendar.close();
    setOverview(false);
    goTo(btn.getAttribute('data-date'));
  });
  document.getElementById('calendar-btn').addEventListener('click', function () { calendar.showModal(); });
  document.getElementById('calendar-close').addEventListener('click', function () { calendar.close(); });
  // Clicking the dimmed area outside the panel closes it too.
  calendar.addEventListener('click', function (e) { if (e.target === calendar) calendar.close(); });

  /* ---------- Time zones: yours vs. theirs ---------- */

  var yourTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  var places = { 'Asia/Seoul': 'Korea', 'Asia/Tokyo': 'Japan', 'America/New_York': 'Philly', 'America/Los_Angeles': 'Seattle' };
  var HOUR = 3600000;

  // Minutes a zone is ahead of UTC at a given moment.
  function offset(tz, t) {
    var p = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'
    }).formatToParts(new Date(t)).forEach(function (x) { p[x.type] = +x.value; });
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60000) * 60000) / 60000;
  }
  // The moment a wall-clock time happens in a zone, e.g. ("2026-10-09", 16, 0, "Asia/Tokyo").
  function instant(date, h, m, tz) {
    var d = date.split('-');
    var guess = Date.UTC(+d[0], d[1] - 1, +d[2], h, m);
    var t = guess - offset(tz, guess) * 60000;
    return guess - offset(tz, t) * 60000;
  }
  function fmt(t, tz, opts) {
    return new Intl.DateTimeFormat(undefined, L.extend({ timeZone: tz }, opts)).format(new Date(t));
  }
  // "2026-10-09" in that zone
  function dayKey(t, tz) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
  }
  // "the day before" / "the next day" when a moment falls on a different date for you.
  function dayShift(t, tz) {
    var diff = Math.round((Date.parse(dayKey(t, yourTz)) - Date.parse(dayKey(t, tz))) / 86400000);
    return diff < 0 ? ' the day before' : diff > 0 ? ' the next day' : '';
  }
  function hoursText(mins) {
    var h = Math.abs(mins) / 60;
    return (h % 1 ? h.toFixed(1) : h) + (h === 1 ? ' hour' : ' hours');
  }

  // Each tile: how far ahead or behind their clock is, for the reader.
  days.forEach(function (d) {
    var note = d.querySelector('.tznote');
    var date = d.getAttribute('data-dates').split(' ')[0];
    var tz = d.getAttribute('data-tz');
    if (d.getAttribute('data-mode') === 'air') {
      note.textContent = '🕐 Travel day: each time below was local to that airport, and we crossed the date line.';
    } else {
      var noon = instant(date, 12, 0, tz);
      var diff = offset(tz, noon) - offset(yourTz, noon);
      var where = places[tz] || tz.split('/').pop().replace(/_/g, ' ');
      if (!diff) {
        note.textContent = '🕐 ' + where + ' time, same as yours.';
      } else {
        note.textContent = '🕐 ' + where + ' time, ' + hoursText(diff) + (diff > 0 ? ' ahead of' : ' behind') + ' you. ' +
          'Noon there is ' + fmt(noon, yourTz, { hour: 'numeric', minute: '2-digit' }) + dayShift(noon, tz) + ' for you.';
      }
    }
    note.hidden = false;
  });

  // Each schedule time: when that is for the reader.
  Array.prototype.forEach.call(document.querySelectorAll('.sched li[data-time]'), function (li) {
    var m = li.getAttribute('data-time').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (!m) return;
    var h = (+m[1] % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
    var tz = li.getAttribute('data-tz');
    var t = instant(li.getAttribute('data-date'), h, +m[2], tz);
    if (offset(tz, t) === offset(yourTz, t)) return;
    var out = li.querySelector('.yours');
    out.textContent = fmt(t, yourTz, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' your time';
    out.hidden = false;
  });

  // The clocks at the bottom. Where they are depends on where the trip is right now.
  var flights = [
    { from: start, to: Date.parse('2026-09-30T16:50:00+09:00'), tz: 'Asia/Seoul', label: '✈️ {who}, flying to Seoul' },
    { from: Date.parse('2026-10-20T15:15:00+09:00'), to: end, tz: 'America/New_York', label: '✈️ {who}, flying home' }
  ];
  var who = {{ site.travelers | jsonify }};
  var clockYou = document.getElementById('clock-you');
  var clockThem = document.getElementById('clock-them');
  var clockThemWho = document.getElementById('clock-them-who');
  // Previewing a day with ?date= moves the clocks to noon that day.
  var skew = 0;
  function setSkew() {
    if (tripOver && previewDate) {
      skew = instant(previewDate, 12, 0, 'America/New_York') - Date.now();
    } else if (todayDate && previewDate) {
      skew = instant(todayDate, 12, 0, document.getElementById('day-' + todayDate).getAttribute('data-tz')) - Date.now();
    }
  }

  function whereNow(t) {
    for (var i = 0; i < flights.length; i++) {
      if (t >= flights[i].from && t < flights[i].to) return { tz: flights[i].tz, label: flights[i].label.replace('{who}', who) };
    }
    if (t < start || t >= end || !todayDate) return { tz: 'America/New_York', label: '🏠 ' + who + ', in Philly' };
    var tz = document.getElementById('day-' + todayDate).getAttribute('data-tz');
    return { tz: tz, label: '🧳 ' + who + ', in ' + (places[tz] || tz) };
  }

  // Where to stand the avatar: home, today's stop, or partway along a flight.
  var airDays = days.filter(function (d) { return d.getAttribute('data-route'); });
  flights[0].route = unwrap(parse(airDays[0], 'route'));
  flights[1].route = unwrap(parse(airDays[airDays.length - 1], 'route'));

  function along(route, f) {
    var legs = [], total = 0;
    for (var i = 1; i < route.length; i++) {
      var len = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
      legs.push(len); total += len;
    }
    var go = f * total;
    for (var j = 0; j < legs.length; j++) {
      if (go <= legs[j]) {
        var k = legs[j] ? go / legs[j] : 0;
        return [route[j][0] + (route[j + 1][0] - route[j][0]) * k, route[j][1] + (route[j + 1][1] - route[j][1]) * k];
      }
      go -= legs[j];
    }
    return route[route.length - 1];
  }

  function placeUs(t) {
    var at = HOME, mode = 'land', tile = null;
    var fl = flights.filter(function (f) { return t >= f.from && t < f.to; })[0];
    if (fl) {
      at = along(fl.route, (t - fl.from) / (fl.to - fl.from));
      mode = 'air';
    } else if (t >= start && t < end && todayDate) {
      tile = document.getElementById('day-' + todayDate).closest('.day');
      var route = parse(tile, 'route');
      at = parse(tile, 'coords') || (t < flights[1].from ? route[0] : route[route.length - 1]);
      mode = tile.getAttribute('data-mode');
    }
    var el = us.getElement();
    us.setLatLng(at);
    el.classList.remove('land', 'sea', 'air');
    el.classList.add(mode);
    // The speech bubble says hello in the language of wherever we are.
    var hello = { 'Asia/Seoul': ['안녕하세요!', 'ko'], 'Asia/Tokyo': ['こんにちは!', 'ja'] };
    var say = (!fl && tile && hello[tile.getAttribute('data-tz')]) || ['Yo!', 'en'];
    var bubble = el.querySelector('.bubble');
    bubble.textContent = say[0];
    bubble.lang = say[1];
    // Chibi from landing in Seoul until takeoff from Tokyo.
    setAvatar(t >= flights[0].to && t < flights[1].from ? US_ASIA : US_HOME);
  }

  function tick() {
    var t = Date.now() + skew;
    placeUs(t);
    var there = whereNow(t);
    var small = window.innerWidth < 600;
    var opts = small
      ? { weekday: 'short', hour: 'numeric', minute: '2-digit' }
      : { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
    clockYou.textContent = fmt(t, yourTz, opts);
    var diff = offset(there.tz, t) - offset(yourTz, t);
    var gap = (diff > 0 ? '+' : '−') + hoursText(diff).replace(' hours', 'h').replace(' hour', 'h');
    clockThemWho.textContent = small ? there.label.replace(who + ', ', '') : there.label;
    clockThem.textContent = fmt(t, there.tz, opts) + (diff ? (small ? ' ' + gap : ' (' + gap + ')') : small ? '' : ' (same as you)');
    document.getElementById('clocks').classList.toggle('new-day', dayKey(t, there.tz) !== dayKey(t, yourTz));
  }

  /* ---------- Show more (narrow screens keep tiles short) ---------- */

  days.forEach(function (d) {
    var subs = d.querySelectorAll('.sub').length;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'more-btn';
    btn.setAttribute('aria-expanded', 'false');
    var closed = subs > 1 ? 'Show all ' + subs + ' days ▾' : 'Show details ▾';
    btn.textContent = closed;
    btn.addEventListener('click', function () {
      var open = d.classList.toggle('open');
      btn.setAttribute('aria-expanded', open);
      btn.textContent = open ? 'Show less ▴' : closed;
      // Opening: start reading from the top of the tile. Closing: settle it back into place.
      d.querySelector('.card').scrollIntoView({
        block: open ? 'start' : narrow() ? 'end' : 'center',
        behavior: reduceMotion ? 'instant' : 'smooth'
      });
    });
    d.querySelector('.card').appendChild(btn);
  });

  /* ---------- Wrap-up stats ---------- */

  function miles(a, b) {
    var R = 3958.8, rad = Math.PI / 180;
    var dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  if (tripOver) {
    var flown = 0, countries = {};
    days.forEach(function (d) {
      var route = parse(d, 'route');
      if (route) for (var i = 1; i < route.length; i++) flown += miles(route[i - 1], route[i]);
      else countries[places[d.getAttribute('data-tz')] || d.getAttribute('data-tz')] = true;
    });
    finale.querySelector('[data-stat="miles"]').textContent = (Math.round(flown / 100) * 100).toLocaleString();
    finale.querySelector('[data-stat="countries"]').textContent = Object.keys(countries).length;
  }

  /* ---------- Photos: "Show pictures" opens a viewer for that tile ---------- */

  var photos = [];
  try { photos = JSON.parse(document.getElementById('photos-data').textContent) || []; } catch (e) { photos = []; }
  var viewer = document.getElementById('viewer');
  var vImg = document.getElementById('viewer-img');
  var vCaption = document.getElementById('viewer-caption');
  var vMeta = document.getElementById('viewer-meta');
  var vTitle = document.getElementById('viewer-title');
  var vStrip = document.getElementById('viewer-strip');
  var set = [], at = 0;
  var baseUrl = {{ site.baseurl | jsonify }};

  function photoUrl(path) { return /^https?:/.test(path) ? path : baseUrl + path; }

  function showPhoto(i) {
    at = (i + set.length) % set.length;
    var p = set[at];
    vImg.src = photoUrl(p.src);
    vImg.width = p.w; vImg.height = p.h;
    vImg.alt = p.caption || 'Photo from ' + p.day;
    vCaption.textContent = p.caption || '';
    // Show the time as the phone saw it where the photo was taken ("2026-10-01T19:05+09:00" -> Thu, Oct 1, 7:05 PM).
    var t = p.taken.match(/^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/);
    var when = t ? fmt(Date.UTC(+t[1], t[2] - 1, +t[3], +t[4], +t[5]), 'UTC',
      { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : p.day;
    vMeta.textContent = [when, p.by && 'by ' + p.by, (at + 1) + ' of ' + set.length].filter(Boolean).join(' · ');
    Array.prototype.forEach.call(vStrip.children, function (b, k) {
      b.classList.toggle('on', k === at);
      if (k === at) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    // Warm up the next one so swiping feels instant.
    if (set.length > 1) new Image().src = photoUrl(set[(at + 1) % set.length].src);
    viewer.classList.toggle('single', set.length === 1);
  }

  function openPhotos(tile, dates) {
    set = photos.filter(function (p) { return dates.indexOf(p.day) !== -1; })
      .sort(function (a, b) { return Date.parse(a.taken) - Date.parse(b.taken); });
    if (!set.length) return;
    vTitle.textContent = tile.querySelector('h2').textContent;
    vStrip.innerHTML = '';
    set.forEach(function (p, k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Photo ' + (k + 1) + (p.caption ? ': ' + p.caption : ''));
      b.innerHTML = '<img alt="" loading="lazy">';
      b.firstChild.src = photoUrl(p.thumb || p.src);
      b.addEventListener('click', function () { showPhoto(k); });
      vStrip.appendChild(b);
    });
    viewer.showModal();
    showPhoto(0);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.photos-btn'), function (btn) {
    btn.addEventListener('click', function () {
      openPhotos(btn.closest('.day'), btn.getAttribute('data-dates').split(' '));
    });
  });
  document.getElementById('viewer-prev').addEventListener('click', function () { showPhoto(at - 1); });
  document.getElementById('viewer-next').addEventListener('click', function () { showPhoto(at + 1); });
  document.getElementById('viewer-close').addEventListener('click', function () { viewer.close(); });
  viewer.addEventListener('click', function (e) { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') showPhoto(at - 1);
    if (e.key === 'ArrowRight') showPhoto(at + 1);
  });
  viewer.addEventListener('close', function () { vImg.removeAttribute('src'); });

  // Swipe left and right on phones.
  var swipeX = null;
  vImg.addEventListener('pointerdown', function (e) { swipeX = e.clientX; });
  vImg.addEventListener('pointerup', function (e) {
    if (swipeX === null) return;
    var dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40) showPhoto(at + (dx < 0 ? 1 : -1));
  });
  vImg.addEventListener('dragstart', function (e) { e.preventDefault(); });

  markToday();
  buildCalendar();
  setSkew();
  tick();
  setInterval(tick, 15000);
  update();
})();
