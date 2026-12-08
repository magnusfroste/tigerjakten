/* ram.js – Världens spel: the frame every game in the series shares (the same file in each app).
   The game itself lives in spel.js as window.SPEL (rules, board, pieces, lessons, culture data);
   this file gives it the screens: start, "Var kommer spelet ifrån?", choices, the board with
   selection and animation, the tutorial runner, Kotten's alpha-beta search, undo and the end card.

   SPEL contract (all pure functions on a state object st with st.tur = 0 | 1):
     nytt(alt) -> st              drag(st) -> [{sel, to, tag?}]   (sel = cell tapped first or null)
     gor(st, m) -> new st         slut(st) -> null | {vinnare: 0 | 1 | null, text}
     varde(st) -> number for the side to move (higher = better for st.tur)
     geometri(st) -> {vb: [w, h], hit}   pos(st, cell) -> [x, y]   celler(st) -> number of cells
     ritaBrade(g, st, R)   ritaPjas(g, st, cell, R) -> true when a piece was drawn
   Optional: aiDrag(st, niva), nivaer, info(st), ordna(st, moves), lektioner, alternativ. */
(function () {
  'use strict';
  var S = window.SPEL;
  var NS = 'http://www.w3.org/2000/svg';
  window.__errs = window.__errs || [];
  window.addEventListener('error', function (e) { window.__errs.push(String(e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { window.__errs.push(String(e.reason)); });

  var NIVAER = [
    { id: 'snall', namn: 'Snäll', text: 'Kotten tänker inte så noga.' },
    { id: 'klurig', namn: 'Klurig', text: 'Kotten tänker några drag framåt.' },
    { id: 'mastare', namn: 'Mästare', text: 'Kotten tänker så långt den hinner.' }
  ];
  var NIVA_STD = {
    snall: { djup: 1, slump: 0.45 },
    klurig: { djup: 2, slump: 0.08 },
    mastare: { djup: 6, ms: 1100, slump: 0 }
  };

  var G = {
    skarm: 'start', lage: null, st: null, hist: [], vald: null, mig: 0, niva: 'snall',
    alt: {}, slut: null, senast: null, forra: null, tanker: false, spelade: 0,
    lek: -1, lekKlar: false, aiTimer: null, auto: true, bubbla: ''
  };

  /* ---------------- small helpers ---------------- */
  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var R = { svg: svg, NS: NS };
  function ljud(n) { try { if (window.__sma) window.__sma(n); } catch (e) { /* no sound */ } }
  function blanda(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function nyckel(m) { return (m.sel === null || m.sel === undefined ? '*' : m.sel) + '>' + m.to; }
  function lika(a, b) { return a && b && nyckel(a) === nyckel(b); }

  function ritaKotten(cv, px) {
    if (!cv || !window.KOTTEN) return;
    var d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(px * d); cv.height = Math.round(px * d);
    cv.style.width = px + 'px'; cv.style.height = px + 'px';
    var c = cv.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, px, px);
    window.KOTTEN.draw(c, px / 2, px / 2, px);
  }

  /* ---------------- world map (equirectangular, lon -180..180, lat 86..-60) ---------------- */
  var LAND = [
    [[-168, 66], [-162, 70], [-140, 70], [-125, 70], [-95, 72], [-80, 73], [-62, 66], [-55, 52], [-66, 45], [-70, 42], [-76, 35], [-81, 31], [-80, 25], [-82, 27], [-84, 30], [-90, 29], [-97, 27], [-97, 22], [-92, 18], [-87, 21], [-88, 16], [-83, 15], [-83, 10], [-79, 9], [-80, 7], [-85, 10], [-92, 14], [-105, 20], [-110, 24], [-112, 30], [-117, 32], [-124, 40], [-124, 48], [-133, 56], [-147, 60], [-158, 58], [-165, 61]],
    [[-55, 60], [-44, 60], [-38, 66], [-22, 70], [-18, 77], [-20, 82], [-40, 83], [-60, 82], [-72, 78], [-58, 75], [-52, 68]],
    [[-80, 8], [-72, 12], [-62, 10], [-52, 5], [-50, 0], [-35, -5], [-35, -9], [-39, -14], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-62, -40], [-65, -45], [-68, -50], [-69, -55], [-74, -52], [-75, -46], [-73, -38], [-71, -30], [-70, -18], [-76, -14], [-81, -6], [-80, 0], [-78, 3]],
    [[-9, 37], [-9, 43], [-2, 43.5], [-1, 46], [-4, 48], [2, 51], [5, 53], [8, 54], [8, 57], [10, 58], [5, 58], [5, 62], [10, 64], [15, 68], [20, 70], [28, 71], [40, 67], [44, 68], [55, 68], [60, 70], [70, 73], [80, 73], [100, 77], [112, 74], [130, 72], [140, 72], [160, 70], [170, 70], [180, 68], [180, 65], [170, 60], [162, 56], [156, 51], [150, 59], [140, 58], [135, 54], [141, 48], [132, 43], [129, 40], [126, 37], [127, 35], [122, 40], [118, 38], [122, 32], [120, 27], [117, 23], [110, 21], [108, 16], [109, 12], [105, 9], [103, 10], [100, 13], [101, 7], [104, 1], [100, 3], [98, 8], [98, 16], [94, 17], [92, 22], [88, 22], [80, 15], [77, 8], [73, 16], [72, 21], [67, 24], [61, 25], [57, 26], [56, 24], [59, 22], [52, 17], [45, 13], [43, 14], [39, 21], [35, 28], [33, 30], [34, 32], [36, 36], [30, 36], [27, 37], [26, 40], [23, 40], [24, 38], [22, 37], [21, 40], [19, 42], [16, 43], [13, 45], [12, 44], [16, 41], [16, 38], [15, 40], [12, 42], [10, 44], [7, 44], [3, 43], [0, 39], [-2, 37], [-6, 36]],
    [[-17, 21], [-17, 15], [-13, 9], [-8, 4], [-2, 5], [5, 6], [9, 4], [10, -1], [12, -5], [13, -12], [12, -18], [15, -27], [18, -34], [22, -34], [27, -34], [32, -29], [35, -24], [35, -19], [40, -15], [40, -10], [39, -5], [41, -1], [44, 2], [48, 5], [51, 11], [44, 11], [43, 13], [39, 17], [37, 22], [34, 27], [32, 31], [25, 32], [20, 31], [15, 32], [11, 33], [10, 37], [5, 37], [-1, 35], [-6, 36], [-10, 31], [-13, 28]],
    [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
    [[-5, 50], [1, 51], [2, 53], [-1, 55], [-2, 58], [-5, 58], [-6, 56], [-3, 54], [-5, 52]],
    [[-10, 52], [-6, 52], [-6, 55], [-8, 55]],
    [[-24, 65], [-14, 66], [-14, 64], [-22, 63]],
    [[130, 31], [135, 34], [140, 35], [142, 40], [141, 45], [144, 44], [140, 41], [137, 37], [132, 35]],
    [[114, -22], [114, -34], [117, -35], [123, -34], [131, -31], [138, -35], [141, -38], [146, -39], [150, -37], [153, -30], [153, -25], [146, -19], [145, -15], [142, -11], [141, -16], [136, -12], [132, -11], [126, -14], [122, -18]],
    [[173, -35], [176, -37], [178.5, -37.5], [178, -39], [175, -41.5], [174, -39.5], [174, -37]],
    [[172, -41], [174, -41.5], [171, -44], [169, -46.5], [166, -46], [168, -44]],
    [[95, 5], [98, 4], [104, -3], [106, -6], [102, -4], [95, 3]],
    [[109, 1], [117, 7], [119, 1], [116, -4], [110, -3]],
    [[131, -1], [141, -3], [150, -10], [143, -9], [138, -8]]
  ];
  function kartPunkt(lon, lat) { return [(lon + 180).toFixed(1), (86 - lat).toFixed(1)]; }
  function karta(k) {
    var s = '<svg class="karta" viewBox="0 0 360 146" role="img" aria-label="Världskarta med ' + esc(k.plats) + ' och Sverige">';
    s += '<rect width="360" height="146" rx="6" fill="var(--hav)"/>';
    LAND.forEach(function (p) {
      s += '<polygon points="' + p.map(function (q) { return kartPunkt(q[0], q[1]).join(','); }).join(' ') + '" fill="var(--land)"/>';
    });
    if (k.oar) k.oar.forEach(function (o) { var q = kartPunkt(o[0], o[1]); s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (o[2] || 1.2) + '" fill="var(--land)"/>'; });
    var sv = kartPunkt(18.07, 59.33), dit = kartPunkt(k.lon, k.lat);
    var samma = Math.abs(sv[0] - dit[0]) < 4 && Math.abs(sv[1] - dit[1]) < 10;
    if (!samma) s += '<line x1="' + sv[0] + '" y1="' + sv[1] + '" x2="' + dit[0] + '" y2="' + dit[1] + '" stroke="var(--linje)" stroke-width="1.2" stroke-dasharray="3 2.5"/>';
    s += '<circle cx="' + sv[0] + '" cy="' + sv[1] + '" r="2.6" fill="#2f6fae" stroke="#fff" stroke-width="0.9"/>';
    s += '<text x="' + (sv[0] - 4) + '" y="' + (sv[1] - 5) + '" font-size="7" text-anchor="end" fill="#1f4c7a" font-weight="700">Sverige</text>';
    s += '<g transform="translate(' + dit[0] + ',' + dit[1] + ')"><path d="M0 0 C-5 -7 -6 -10 -6 -12 A6 6 0 1 1 6 -12 C6 -10 5 -7 0 0 Z" fill="#d9472b" stroke="#fff" stroke-width="1"/><circle cy="-12" r="2.2" fill="#fff"/></g>';
    var lx = Math.min(Math.max(+dit[0], 30), 330), ly = +dit[1] > 126 ? +dit[1] - 19 : +dit[1] + 10, anc = 'middle';
    if (samma) { lx = +dit[0] + 8; ly = +dit[1] - 8; anc = 'start'; }
    s += '<text x="' + lx + '" y="' + ly + '" font-size="7.5" text-anchor="' + anc + '" fill="#7a2414" font-weight="700">' + esc(k.kortPlats || k.plats) + '</text>';
    return s + '</svg>';
  }

  /* ---------------- timeline: 3000 f.Kr. – nu ---------------- */
  function tidslinje(t) {
    function x(ar) { return 10 + (ar + 3000) / 5026 * 340; }
    var s = '<svg class="tidslinje" viewBox="0 0 360 64" role="img" aria-label="Tidslinje">';
    s += '<rect x="10" y="26" width="340" height="8" rx="4" fill="var(--land)"/>';
    [-3000, -1500, 0, 1000, 2026].forEach(function (a) {
      var lab = a === 2026 ? 'nu' : a < 0 ? (-a) + ' f.Kr.' : a === 0 ? 'år 0' : String(a);
      s += '<line x1="' + x(a) + '" y1="34" x2="' + x(a) + '" y2="40" stroke="var(--dim)"/>';
      var anc = a === -3000 ? 'start' : a === 2026 ? 'end' : 'middle';
      s += '<text x="' + (a === 2026 ? x(a) + 4 : a === -3000 ? x(a) - 4 : x(a)) + '" y="54" font-size="11" text-anchor="' + anc + '" fill="var(--dim)">' + lab + '</text>';
    });
    (t.band || []).forEach(function (b) {
      s += '<rect x="' + x(b.fran) + '" y="22" width="' + Math.max(4, x(b.till) - x(b.fran)) + '" height="16" rx="5" fill="url(#osaker)" stroke="#c98a1a" stroke-dasharray="2 2"/>';
    });
    (t.punkter || []).forEach(function (p) {
      s += '<circle cx="' + x(p.ar) + '" cy="30" r="5" fill="#d9472b" stroke="#fff" stroke-width="1.5"/>';
    });
    s += '<defs><pattern id="osaker" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fbe3a6"/><rect width="3" height="6" fill="#f5cf6e"/></pattern></defs>';
    s += '</svg>';
    return s;
  }

  /* ---------------- screens ---------------- */
  function bygg() {
    var k = S.kultur;
    document.getElementById('app').innerHTML =
      '<section id="start" class="skarm">' +
        '<header class="hero"><canvas class="kotten-stor" aria-hidden="true"></canvas><div><p class="serie">Världens spel</p>' +
        '<h1>' + esc(S.titel) + '</h1><p class="under">' + esc(S.undertitel) + '</p></div></header>' +
        '<button class="kort-karta" data-g="varld" aria-label="Var kommer spelet ifrån?">' + karta(k) +
          '<span class="kk-text"><b>Var kommer spelet ifrån?</b><span>' + esc(k.plats) + ' · ' + esc(k.avstand) + '</span></span></button>' +
        '<div class="knappar">' +
          '<button class="stor lar" data-g="lar"><span class="ik">1</span>Lär dig spelet</button>' +
          '<button class="stor kotten" data-g="val-kotten"><span class="ik">2</span>Spela mot Kotten</button>' +
          '<button class="stor tva" data-g="val-tva"><span class="ik">3</span>Två spelare</button>' +
        '</div>' +
        '<details class="vuxen"><summary>För dig som är vuxen</summary>' + S.vuxen +
          '<p><a href="larare.html">Lärarsida: regler, Lgr22 och källor</a></p>' +
          '<p><a href="https://www.skolappar.org/app/tigerjakten">Mer om appen på Skolappar</a></p></details>' +
        '<footer class="fot">Version 1 · uppdaterad 2026-12-08</footer>' +
      '</section>' +
      '<section id="varld" class="skarm" hidden>' + varldHtml(k) + '</section>' +
      '<section id="val" class="skarm" hidden></section>' +
      '<section id="spel" class="skarm" hidden>' +
        '<div class="topp"><button class="liten" data-g="meny" aria-label="Till menyn">‹ Meny</button>' +
          '<div class="tur" aria-live="polite"></div>' +
          '<button class="liten" data-g="angra" aria-label="Ångra">↶ Ångra</button>' +
          '<button class="liten rund" data-g="regler" aria-label="Regler">?</button></div>' +
        '<div class="yta"><div class="bradet"><svg class="brade" role="img" aria-label="Spelbrädet"></svg></div>' +
          '<div class="panel"><div class="prat"><canvas class="kotten-liten" aria-hidden="true"></canvas><p class="bubbla"></p></div>' +
          '<div class="info"></div><div class="lektion"></div></div></div>' +
        '<div class="slutkort" hidden></div>' +
        '<div class="reglerkort" hidden><div class="ruta"><h2>Så spelar man</h2><ul>' +
          S.regler.map(function (r) { return '<li>' + r + '</li>'; }).join('') +
          '</ul><button class="stor" data-g="stang">Okej!</button></div></div>' +
      '</section>';
    ritaKotten($('.kotten-stor'), 96);
    document.getElementById('app').addEventListener('click', klick);
    $('.brade').addEventListener('pointerdown', function (e) {
      var t = e.target.closest('[data-cell]');
      if (t) { e.preventDefault(); tryck(+t.getAttribute('data-cell')); }
    });
  }

  function varldHtml(k) {
    var s = '<div class="topp"><button class="liten" data-g="meny">‹ Tillbaka</button><div class="tur">Var kommer spelet ifrån?</div><span></span></div>';
    s += '<div class="las">';
    s += '<div class="block">' + karta(k) + '<p class="stort"><b>' + esc(k.plats) + '</b> i ' + esc(k.kontinent) + '. ' + esc(k.avstand.charAt(0).toUpperCase() + k.avstand.slice(1)) + '.</p>' +
      (k.platsText ? '<p>' + k.platsText + '</p>' : '') + '</div>';
    s += '<div class="block"><h2>Tidslinjen</h2>' + tidslinje(k.tid) + '<p>' + k.tid.text + '</p></div>';
    if (k.osaker) s += '<div class="block osaker"><span class="marke">Vi vet inte säkert</span><p>' + k.osaker + '</p></div>';
    s += '<div class="block"><h2>Visste du?</h2><ul class="visste">' + k.visste.map(function (v) { return '<li>' + v + '</li>'; }).join('') + '</ul></div>';
    s += '<div class="block ord"><h2>Ett ord på originalspråket</h2>' + k.ord.map(function (o) {
      return '<p><span class="ordet" lang="' + esc(o.lang) + '">' + esc(o.ord) + '</span>' + (o.skrift ? ' <span class="skrift" lang="' + esc(o.lang) + '">' + esc(o.skrift) + '</span>' : '') +
        '<br>' + esc(o.sprak) + ': <b>' + esc(o.betyder) + '</b>. Säg ungefär <i>' + esc(o.uttal) + '</i>.</p>';
    }).join('') + '</div>';
    s += '<div class="block"><h2>Släktträdet</h2><p>' + k.slakt + '</p></div>';
    if (k.material) s += '<div class="block material">' + k.material + '</div>';
    s += '</div>';
    return s;
  }

  function visa(id) {
    ['start', 'varld', 'val', 'spel'].forEach(function (s) { document.getElementById(s).hidden = s !== id; });
    G.skarm = id;
    if (id === 'spel') { layout(); render(); }
    var e = document.getElementById(id); if (e) e.scrollTop = 0;
  }

  /* ---- choices before a game ---- */
  function valSkarm(lage) {
    G.lage = lage;
    var s = '<div class="topp"><button class="liten" data-g="meny">‹ Meny</button><div class="tur">' +
      (lage === 'kotten' ? 'Spela mot Kotten' : 'Två spelare') + '</div><span></span></div><div class="las">';
    if (lage === 'kotten') {
      s += '<div class="block"><h2>Vilken sida vill du vara?</h2><div class="rad">' + S.sidor.map(function (sd, i) {
        return '<button class="valknapp' + (G.mig === i ? ' pa' : '') + '" data-sida="' + i + '">' + (sd.ikon || '') + '<span>' + esc(sd.namn) + '</span><small>' + esc(sd.text || '') + '</small></button>';
      }).join('') + '</div></div>';
      s += '<div class="block"><h2>Hur klurig ska Kotten vara?</h2><div class="rad">' + NIVAER.map(function (n) {
        return '<button class="valknapp' + (G.niva === n.id ? ' pa' : '') + '" data-niva="' + n.id + '"><span>' + n.namn + '</span><small>' + n.text + '</small></button>';
      }).join('') + '</div></div>';
    }
    (S.alternativ || []).forEach(function (a) {
      if (G.alt[a.id] === undefined) G.alt[a.id] = a.std;
      s += '<div class="block"><h2>' + esc(a.namn) + '</h2><div class="rad">' + a.val.map(function (v) {
        return '<button class="valknapp' + (G.alt[a.id] === v.v ? ' pa' : '') + '" data-alt="' + a.id + '" data-v="' + v.v + '"><span>' + esc(v.namn) + '</span>' + (v.text ? '<small>' + esc(v.text) + '</small>' : '') + '</button>';
      }).join('') + '</div></div>';
    });
    s += '<button class="stor kotten go" data-g="go">Spela!</button></div>';
    document.getElementById('val').innerHTML = s;
    visa('val');
  }

  function klick(e) {
    var b = e.target.closest('button,[data-g]');
    if (!b) return;
    if (b.hasAttribute('data-sida')) { G.mig = +b.getAttribute('data-sida'); ljud('knapp'); valSkarm(G.lage); return; }
    if (b.hasAttribute('data-niva')) { G.niva = b.getAttribute('data-niva'); ljud('knapp'); valSkarm(G.lage); return; }
    if (b.hasAttribute('data-alt')) {
      var a = (S.alternativ || []).find(function (x) { return x.id === b.getAttribute('data-alt'); });
      var raw = b.getAttribute('data-v');
      var v = a.val.find(function (x) { return String(x.v) === raw; });
      G.alt[a.id] = v.v; ljud('knapp'); valSkarm(G.lage); return;
    }
    var g = b.getAttribute('data-g');
    if (!g) return;
    ljud('knapp');
    if (g === 'varld') visa('varld');
    else if (g === 'meny') { stopAI(); visa('start'); }
    else if (g === 'lar') startaLektion(0);
    else if (g === 'val-kotten') valSkarm('kotten');
    else if (g === 'val-tva') valSkarm('tva');
    else if (g === 'go') nyttSpel(G.lage);
    else if (g === 'angra') angra();
    else if (g === 'regler') $('.reglerkort').hidden = false;
    else if (g === 'stang') $('.reglerkort').hidden = true;
    else if (g === 'igen') nyttSpel(G.lage);
    else if (g === 'byt') { G.mig = 1 - G.mig; nyttSpel(G.lage); }
    else if (g === 'nasta') nastaLektion();
    else if (g === 'lek-om') startaLektion(G.lek);
    else if (g === 'till-kotten') valSkarm('kotten');
  }

  /* ---------------- layout ---------------- */
  function layout() {
    var yta = $('.yta'); if (!yta || G.skarm !== 'spel') return;
    var W = window.innerWidth, H = window.innerHeight;
    var topp = $('#spel .topp').getBoundingClientRect().height;
    var liggande = W > H * 1.05;
    yta.classList.toggle('liggande', liggande);
    var size;
    if (liggande) size = Math.min(H - topp - 20, W - Math.min(360, Math.max(240, W * 0.32)) - 36);
    else size = Math.min(W - 20, H - topp - 190);
    size = Math.max(220, Math.floor(size));
    var b = $('.bradet'); b.style.width = size + 'px'; b.style.height = size + 'px';
    ritaKotten($('.kotten-liten'), liggande ? 64 : 52);
  }
  window.addEventListener('resize', function () { layout(); });

  /* ---------------- game flow ---------------- */
  function stopAI() { if (G.aiTimer) { clearTimeout(G.aiTimer); G.aiTimer = null; } G.tanker = false; }

  function nyttSpel(lage, alt) {
    stopAI();
    G.lage = lage; G.lek = -1;
    if (alt) for (var k in alt) G.alt[k] = alt[k];
    (S.alternativ || []).forEach(function (a) { if (G.alt[a.id] === undefined) G.alt[a.id] = a.std; });
    G.st = S.nytt(G.alt); G.hist = []; G.vald = null; G.slut = null; G.senast = null; G.forra = null;
    $('.slutkort').hidden = true;
    $('.lektion').innerHTML = '';
    G.bubbla = lage === 'kotten' ? (G.st.tur === G.mig ? 'Du börjar. Din tur!' : 'Jag börjar!') : S.sidor[G.st.tur].namn + ' börjar.';
    visa('spel');
    kanskeKotten();
  }

  function arKotten() { return G.lage === 'kotten' && G.st && G.st.tur !== G.mig && !G.slut; }

  function kanskeKotten() {
    if (!arKotten() || !G.auto) return;
    G.tanker = true; render();
    G.aiTimer = setTimeout(function () {
      G.aiTimer = null;
      var t0 = Date.now();
      var m = aiDrag(G.st, G.niva);
      var vanta = Math.max(0, 550 - (Date.now() - t0));
      G.aiTimer = setTimeout(function () { G.aiTimer = null; G.tanker = false; if (m) gorDrag(m, true); }, vanta);
    }, 60);
  }

  function tryck(cell) {
    if (!G.st || G.slut || G.tanker || arKotten()) return;
    if (G.lek >= 0 && G.lekKlar) return;
    var moves = S.drag(G.st);
    var val = null;
    if (G.vald !== null) {
      val = moves.filter(function (m) { return m.sel === G.vald && m.to === cell; });
      if (val.length) return forsok(val[0]);
      if (G.vald === cell) { G.vald = null; render(); return; }
    }
    if (moves.some(function (m) { return m.sel === cell; })) { G.vald = cell; ljud('plock'); render(); return; }
    val = moves.filter(function (m) { return (m.sel === null || m.sel === undefined) && m.to === cell; });
    if (val.length) return forsok(val[0]);
    G.vald = null;
    if (S.varforInte) { var t = S.varforInte(G.st, cell, moves); if (t) G.bubbla = t; }
    render();
  }

  function forsok(m) {
    if (G.lek >= 0) {
      var L = S.lektioner[G.lek];
      if (L.mal && !L.mal(m, G.st)) {
        G.vald = null; G.bubbla = L.fel || 'Prova ett annat drag. Titta efter det som lyser.';
        render(); return;
      }
    }
    gorDrag(m, false);
  }

  function gorDrag(m, avKotten) {
    G.hist.push(G.st);
    G.forra = G.st;
    G.st = S.gor(G.st, m);
    G.senast = m; G.vald = null;
    ljud(m.tag && m.tag.length ? 'stjarna' : 'plats');
    G.slut = S.slut(G.st);
    if (G.lek >= 0) {
      var L = S.lektioner[G.lek];
      if (!L.motdrag || !L.motdrag(G.st)) {
        G.lekKlar = true; G.bubbla = L.bra || 'Bra!';
      } else {
        var md = L.motdrag(G.st);
        G.tanker = true; render(); animera();
        G.aiTimer = setTimeout(function () {
          G.tanker = false; G.hist.push(G.st); G.forra = G.st; G.st = S.gor(G.st, md); G.senast = md;
          ljud(md.tag && md.tag.length ? 'stjarna' : 'plats');
          G.lekKlar = true; G.bubbla = L.bra || 'Bra!'; render(); animera();
        }, 700);
        return;
      }
      render(); animera(); return;
    }
    if (G.slut) { render(); animera(); return visaSlut(); }
    if (G.lage === 'kotten') {
      if (avKotten) G.bubbla = (S.kottenSager && S.kottenSager(G.st, m, G)) || 'Din tur!';
      else G.bubbla = m.tag && m.tag.length ? 'Oj, bra drag!' : 'Hmm …';
    } else {
      G.bubbla = (S.turText ? S.turText(G.st) : S.sidor[G.st.tur].namn + 's tur.');
    }
    render(); animera();
    kanskeKotten();
  }

  function angra() {
    if (G.lek >= 0 || !G.hist.length) return;
    stopAI();
    if (G.lage === 'kotten') {
      /* back to the last position where it was the child's turn */
      var st = null;
      while (G.hist.length) { st = G.hist.pop(); if (st.tur === G.mig) break; }
      if (!st || st.tur !== G.mig) { if (st) G.hist.push(st); kanskeKotten(); return; }
      G.st = st;
    } else G.st = G.hist.pop();
    G.slut = null; G.senast = null; G.forra = null; G.vald = null;
    $('.slutkort').hidden = true;
    G.bubbla = 'Vi tar om det draget.';
    render();
  }

  function visaSlut() {
    G.spelade++;
    var r = G.slut, k = $('.slutkort'), rubrik, text = r.text || '';
    if (G.lage === 'kotten') {
      if (r.vinnare === null) { rubrik = 'Oavgjort!'; G.bubbla = 'Ingen vann. Bra kämpat!'; }
      else if (r.vinnare === G.mig) { rubrik = 'Du vann!'; G.bubbla = 'Grattis! Det var snyggt spelat.'; }
      else { rubrik = 'Kotten vann den här gången'; G.bubbla = 'Tack för spelet! Vill du försöka igen?'; }
    } else {
      rubrik = r.vinnare === null ? 'Oavgjort!' : S.sidor[r.vinnare].namn + ' vann!';
      G.bubbla = 'Bra spelat, båda två!';
    }
    var fakta = S.kultur.visste[(G.spelade - 1) % S.kultur.visste.length];
    k.innerHTML = '<div class="ruta"><canvas class="kotten-slut" aria-hidden="true"></canvas><h2>' + esc(rubrik) + '</h2><p>' + text + '</p>' +
      '<div class="visste-litet"><b>Visste du?</b> ' + fakta + '</div>' +
      '<div class="rad"><button class="stor kotten" data-g="igen">Spela igen</button>' +
      (G.lage === 'kotten' ? '<button class="stor tva" data-g="byt">Byt sida</button>' : '') +
      '<button class="stor lar" data-g="meny">Meny</button></div></div>';
    setTimeout(function () { if (G.slut) { k.hidden = false; ritaKotten($('.kotten-slut'), 84); ljud(r.vinnare === G.mig || G.lage !== 'kotten' ? 'stjarna' : 'plats'); } }, 650);
    render();
  }

  /* ---------------- tutorial ---------------- */
  function startaLektion(i) {
    stopAI();
    G.lage = 'lar'; G.lek = i; G.lekKlar = false;
    var L = S.lektioner[i];
    G.st = L.st(); G.hist = []; G.vald = null; G.slut = null; G.senast = null; G.forra = null;
    $('.slutkort').hidden = true;
    G.bubbla = L.bubbla || (L.mal ? 'Din tur!' : 'Läs och tryck på Nästa.');
    if (!L.mal) G.lekKlar = true;
    visa('spel');
  }
  function nastaLektion() {
    if (G.lek + 1 < S.lektioner.length) startaLektion(G.lek + 1);
    else {
      G.lek = -1; G.lekKlar = false;
      $('.lektion').innerHTML = '';
      G.bubbla = 'Nu kan du spela!';
      var k = $('.slutkort');
      k.innerHTML = '<div class="ruta"><canvas class="kotten-slut" aria-hidden="true"></canvas><h2>Nu kan du reglerna!</h2><p>' + (S.lektionKlar || 'Bra jobbat. Vill du spela mot Kotten?') + '</p>' +
        '<div class="rad"><button class="stor kotten" data-g="till-kotten">Spela mot Kotten</button><button class="stor tva" data-g="val-tva">Två spelare</button><button class="stor lar" data-g="meny">Meny</button></div></div>';
      k.hidden = false; ritaKotten($('.kotten-slut'), 84); ljud('stjarna');
    }
  }

  /* ---------------- AI: negamax with alpha-beta and iterative deepening ---------------- */
  var STOPP = {};
  function aiDrag(st, niva) {
    if (S.aiDrag) { var x = S.aiDrag(st, niva); if (x) return x; }
    var cfg = Object.assign({}, NIVA_STD[niva] || NIVA_STD.snall, (S.nivaer || {})[niva] || {});
    var moves = blanda(S.drag(st).slice());
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    if (cfg.slump && Math.random() < cfg.slump) return moves[Math.floor(Math.random() * moves.length)];
    var deadline = performance.now() + (cfg.ms || 4000), noder = 0;
    function sok(s, djup, a, b, ply) {
      if ((++noder & 255) === 0 && performance.now() > deadline) throw STOPP;
      var r = S.slut(s);
      if (r) return r.vinnare === null ? 0 : (r.vinnare === s.tur ? 1e6 - ply : -1e6 + ply);
      if (djup <= 0) return S.varde(s);
      var ms = S.drag(s);
      if (S.ordna) ms = S.ordna(s, ms);
      var best = -Infinity;
      for (var i = 0; i < ms.length; i++) {
        var v = -sok(S.gor(s, ms[i]), djup - 1, -b, -a, ply + 1);
        if (v > best) best = v;
        if (v > a) a = v;
        if (a >= b) break;
      }
      return best;
    }
    var bast = moves[0], bastV = -Infinity;
    if (S.ordna) moves = S.ordna(st, moves);
    for (var d = 1; d <= cfg.djup; d++) {
      try {
        var a = -Infinity, val = null, valV = -Infinity;
        for (var i = 0; i < moves.length; i++) {
          var v = -sok(S.gor(st, moves[i]), d - 1, -Infinity, -a, 1);
          if (v > valV) { valV = v; val = moves[i]; }
          if (v > a) a = v;
        }
        bast = val; bastV = valV;
        /* search the best move first next round */
        moves.splice(moves.indexOf(val), 1); moves.unshift(val);
        if (Math.abs(bastV) > 9e5) break;
      } catch (e) {
        if (e !== STOPP) throw e;
        break;
      }
    }
    return bast;
  }

  /* ---------------- drawing ---------------- */
  function render() {
    if (!G.st || G.skarm !== 'spel') return;
    var st = G.st, b = $('.brade');
    var geo = S.geometri(st);
    b.setAttribute('viewBox', '0 0 ' + geo.vb[0] + ' ' + geo.vb[1]);
    while (b.firstChild) b.removeChild(b.firstChild);
    var g0 = svg('g', { 'class': 'lager-brade' }, b);
    S.ritaBrade(g0, st, R);
    var moves = (G.slut || arKotten() || G.tanker || (G.lek >= 0 && G.lekKlar)) ? [] : S.drag(st);
    var L = G.lek >= 0 ? S.lektioner[G.lek] : null;
    var mal = {}, kan = {};
    moves.forEach(function (m) {
      if (L && L.mal && !L.mal(m, st)) return;
      if (G.vald !== null && m.sel === G.vald) mal[m.to] = 1;
      else if (m.sel === null || m.sel === undefined) { if (G.vald === null) mal[m.to] = 1; }
      else kan[m.sel] = 1;
    });
    var gx = svg('g', { 'class': 'lager-senast' }, b);
    if (G.senast) {
      [G.senast.sel, G.senast.to].forEach(function (c) {
        if (c === null || c === undefined) return;
        var p = S.pos(st, c); svg('circle', { cx: p[0], cy: p[1], r: geo.hit * 0.9, 'class': 'senast' }, gx);
      });
    }
    var gp = svg('g', { 'class': 'lager-pjas' }, b);
    var n = S.celler(st);
    for (var c = 0; c < n; c++) {
      var g = svg('g', { 'data-pj': c }, gp);
      if (!S.ritaPjas(g, st, c, R)) gp.removeChild(g);
      else if (kan[c] && G.vald === null) g.setAttribute('class', 'kan');
    }
    if (G.forra && G.senast && G.senast.tag) {
      G.senast.tag.forEach(function (c) {
        var g = svg('g', { 'class': 'spoke' }, gp);
        S.ritaPjas(g, G.forra, c, R);
      });
    }
    var go = svg('g', { 'class': 'lager-over' }, b);
    if (G.vald !== null) { var p = S.pos(st, G.vald); svg('circle', { cx: p[0], cy: p[1], r: geo.hit * 0.92, 'class': 'vald' }, go); }
    Object.keys(mal).forEach(function (c) {
      var p = S.pos(st, +c); svg('circle', { cx: p[0], cy: p[1], r: geo.hit * 0.36, 'class': 'mal' }, go);
    });
    if (L && L.visa) L.visa.forEach(function (c) { var p = S.pos(st, c); svg('circle', { cx: p[0], cy: p[1], r: geo.hit * 0.95, 'class': 'ledtrad' }, go); });
    var gh = svg('g', { 'class': 'lager-tryck' }, b);
    for (var c2 = 0; c2 < n; c2++) {
      var q = S.pos(st, c2);
      if (q) svg('circle', { cx: q[0], cy: q[1], r: geo.hit, 'data-cell': c2, fill: 'transparent' }, gh);
    }
    /* top line and panel */
    var tur;
    if (G.lek >= 0) tur = 'Lär dig · ' + (G.lek + 1) + ' av ' + S.lektioner.length;
    else if (G.slut) tur = 'Spelet är slut';
    else if (G.lage === 'kotten') tur = G.st.tur === G.mig ? 'Din tur' : 'Kottens tur';
    else tur = S.sidor[st.tur].namn + 's tur';
    $('#spel .tur').innerHTML = (G.lek < 0 && !G.slut ? '<span class="prick p' + st.tur + '"></span>' : '') + esc(tur);
    $('[data-g="angra"]').style.visibility = G.lek < 0 && G.hist.length ? 'visible' : 'hidden';
    $('.bubbla').textContent = G.tanker && G.lek < 0 ? 'Jag tänker …' : G.bubbla;
    var inf = S.info ? S.info(st) : [];
    $('.info').innerHTML = inf.map(function (r) { return '<div class="irad"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join('');
    if (L) {
      $('.lektion').innerHTML = '<h2>' + esc(L.rubrik || '') + '</h2><p>' + L.text + '</p>' +
        (G.lekKlar ? '<button class="stor kotten" data-g="nasta">' + (G.lek + 1 < S.lektioner.length ? 'Nästa' : 'Klart!') + '</button>' : '') +
        (G.lekKlar && L.mal ? '<button class="liten" data-g="lek-om">Gör om</button>' : '');
    }
  }

  function animera() {
    var m = G.senast;
    if (!m || m.sel === null || m.sel === undefined || m.sel === m.to) return;
    var g = document.querySelector('.lager-pjas [data-pj="' + m.to + '"]');
    if (!g) return;
    var a = S.pos(G.st, m.sel), b = S.pos(G.st, m.to);
    var dx = a[0] - b[0], dy = a[1] - b[1], t0 = performance.now(), dur = 240;
    function steg(t) {
      var f = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - f, 3);
      g.setAttribute('transform', 'translate(' + (dx * (1 - e)).toFixed(2) + ',' + (dy * (1 - e)).toFixed(2) + ')');
      if (f < 1) requestAnimationFrame(steg); else g.removeAttribute('transform');
    }
    requestAnimationFrame(steg);
  }

  /* ---------------- test hook ---------------- */
  var hook = {
    start: function (lage, opt) {
      opt = opt || {};
      if (opt.mig !== undefined) G.mig = opt.mig;
      if (opt.niva) G.niva = opt.niva;
      if (lage === 'lar') { startaLektion(opt.lektion || 0); return hook.state(); }
      nyttSpel(lage || 'kotten', opt.alt);
      return hook.state();
    },
    state: function () {
      return {
        skarm: G.skarm, lage: G.lage, tur: G.st ? G.st.tur : null, mig: G.mig, niva: G.niva,
        vald: G.vald, slut: G.slut, tanker: G.tanker, lektion: G.lek, lektionKlar: G.lekKlar,
        lektioner: S.lektioner.length, bubbla: G.bubbla, drag: G.st ? S.drag(G.st).map(nyckel) : [],
        st: G.st ? JSON.parse(JSON.stringify(G.st)) : null, errs: window.__errs.slice()
      };
    },
    drag: function () { return G.st ? S.drag(G.st).map(nyckel) : []; },
    /* make a move by its key ("sel>to", "*>to") or index, as the player whose turn it is */
    gor: function (k) {
      var ms = S.drag(G.st), m = typeof k === 'number' ? ms[k] : ms.find(function (x) { return nyckel(x) === k; });
      if (!m) return false;
      if (G.lek >= 0) forsok(m); else gorDrag(m, false);
      return true;
    },
    /* the move Kotten would choose here, as a key */
    forslag: function (niva) { var m = aiDrag(G.st, niva || 'klurig'); return m ? nyckel(m) : null; },
    tryck: function (c) { tryck(c); return hook.state(); },
    nasta: function () { nastaLektion(); return hook.state(); },
    /* the move the tutorial step asks for (first legal move it accepts) */
    lektionsDrag: function () {
      var L = S.lektioner[G.lek]; if (!L || !L.mal) return null;
      var m = S.drag(G.st).find(function (x) { return L.mal(x, G.st); });
      return m ? nyckel(m) : null;
    },
    pos: function (c) {
      var r = $('.brade').getBoundingClientRect(), geo = S.geometri(G.st), p = S.pos(G.st, c);
      return [r.left + p[0] / geo.vb[0] * r.width, r.top + p[1] / geo.vb[1] * r.height];
    },
    meny: function () { stopAI(); visa('start'); return hook.state(); },
    varld: function () { visa('varld'); return hook.state(); }
  };
  window['__' + S.kort] = hook;

  bygg();
  visa('start');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
