/* Tigerjakten – bāgh-chāl, the tiger game from Nepal.
   5 × 5 points with lines; points where row + column is even also have diagonals.
   4 tigers start in the corners. 20 goats are put out one per turn (goats begin), and only
   when all are out may goats move. Tigers step one point along a line or jump over a goat
   to the empty point right behind it and take it. Tigers win after 5 goats are taken; goats
   win when no tiger can move. 40 moves in a row without a capture after all goats are out:
   a draw (the game is a draw with perfect play).
   Side 0 = goats, side 1 = tigers. Board values: 0 empty, 1 goat, 2 tiger. */
(function () {
  'use strict';
  var N = 5, GET = 1, TIGER = 2, TAGNA_VINST = 5, LUGN_MAX = 80;
  var STEG = [], HOPP = [];
  (function () {
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) {
      var i = r * N + c, dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      if ((r + c) % 2 === 0) dirs = dirs.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
      STEG[i] = []; HOPP[i] = [];
      dirs.forEach(function (d) {
        var r1 = r + d[0], c1 = c + d[1], r2 = r + 2 * d[0], c2 = c + 2 * d[1];
        if (r1 >= 0 && r1 < N && c1 >= 0 && c1 < N) STEG[i].push(r1 * N + c1);
        if (r2 >= 0 && r2 < N && c2 >= 0 && c2 < N) HOPP[i].push([r1 * N + c1, r2 * N + c2]);
      });
    }
  })();

  function mk(o) {
    var b = []; for (var i = 0; i < 25; i++) b.push(0);
    (o.T || [0, 4, 20, 24]).forEach(function (c) { b[c] = TIGER; });
    (o.G || []).forEach(function (c) { b[c] = GET; });
    return { b: b, tur: o.tur || 0, kvar: o.kvar === undefined ? 20 : o.kvar, tagna: o.tagna || 0, lugn: 0, n: 0 };
  }

  function drag(st) {
    var b = st.b, ut = [], i, k;
    if (st.tur === 0) {
      if (st.kvar > 0) { for (i = 0; i < 25; i++) if (!b[i]) ut.push({ sel: null, to: i }); return ut; }
      for (i = 0; i < 25; i++) if (b[i] === GET) for (k = 0; k < STEG[i].length; k++) if (!b[STEG[i][k]]) ut.push({ sel: i, to: STEG[i][k] });
      return ut;
    }
    for (i = 0; i < 25; i++) if (b[i] === TIGER) {
      for (k = 0; k < HOPP[i].length; k++) { var h = HOPP[i][k]; if (b[h[0]] === GET && !b[h[1]]) ut.push({ sel: i, to: h[1], tag: [h[0]] }); }
      for (k = 0; k < STEG[i].length; k++) if (!b[STEG[i][k]]) ut.push({ sel: i, to: STEG[i][k] });
    }
    return ut;
  }

  function gor(st, m) {
    var b = st.b.slice(), ny = { b: b, tur: 1 - st.tur, kvar: st.kvar, tagna: st.tagna, lugn: st.lugn + 1, n: st.n + 1 };
    if (m.sel === null || m.sel === undefined) { b[m.to] = GET; ny.kvar--; ny.lugn = 0; }
    else { b[m.to] = b[m.sel]; b[m.sel] = 0; }
    if (m.tag) { m.tag.forEach(function (c) { b[c] = 0; }); ny.tagna += m.tag.length; ny.lugn = 0; }
    return ny;
  }

  function tigerDrag(b) {
    var steg = 0, hopp = 0, fast = 0;
    for (var i = 0; i < 25; i++) if (b[i] === TIGER) {
      var egna = 0;
      for (var k = 0; k < STEG[i].length; k++) if (!b[STEG[i][k]]) egna++;
      for (k = 0; k < HOPP[i].length; k++) { var h = HOPP[i][k]; if (b[h[0]] === GET && !b[h[1]]) { hopp++; egna++; } }
      steg += egna; if (!egna) fast++;
    }
    return { alla: steg, hopp: hopp, fast: fast };
  }

  function slut(st) {
    if (st.tagna >= TAGNA_VINST) return { vinnare: 1, text: 'Tigrarna har tagit fem getter.' };
    if (!drag(st).length) {
      if (st.tur === 1) return { vinnare: 0, text: 'Alla fyra tigrar är instängda. Getterna samarbetade!' };
      return { vinnare: 1, text: 'Getterna kan inte flytta någonstans.' };
    }
    if (st.kvar === 0 && st.lugn >= LUGN_MAX) return { vinnare: null, text: 'Ingen get har tagits på 40 drag. Det blir oavgjort – precis som när datorer spelar perfekt.' };
    return null;
  }

  function varde(st) {
    var t = tigerDrag(st.b);
    var get = -120 * st.tagna + 45 * t.fast - 3 * t.alla - (st.tur === 1 ? 40 : 12) * t.hopp;
    /* goats on the edges are safe; goats in the open help less */
    for (var i = 0; i < 25; i++) if (st.b[i] === GET) { var r = (i / 5) | 0, c = i % 5; if (r === 0 || r === 4 || c === 0 || c === 4) get += 2; }
    return st.tur === 0 ? get : -get;
  }

  function ordna(st, ms) {
    return ms.slice().sort(function (a, b) { return (b.tag ? 1 : 0) - (a.tag ? 1 : 0); });
  }

  /* ---- drawing ---- */
  function pos(st, c) { return [60 + (c % 5) * 95, 60 + ((c / 5) | 0) * 95]; }
  function ritaBrade(g, st, R) {
    R.svg('rect', { x: 8, y: 8, width: 484, height: 484, rx: 26, fill: '#b9ab94' }, g);
    R.svg('rect', { x: 18, y: 18, width: 464, height: 464, rx: 20, fill: '#d9ccb4' }, g);
    for (var i = 0; i < 9; i++) R.svg('circle', { cx: 40 + (i * 53) % 420, cy: 46 + (i * 131) % 410, r: 3 + i % 3, fill: '#cdbfa5' }, g);
    var d = '';
    for (var k = 0; k < 5; k++) {
      d += 'M60 ' + (60 + k * 95) + 'H440M' + (60 + k * 95) + ' 60V440';
    }
    d += 'M60 60L440 440M440 60L60 440M250 60L440 250L250 440L60 250Z';
    R.svg('path', { d: d, fill: 'none', stroke: '#6e604c', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
    for (var c = 0; c < 25; c++) { var p = pos(st, c); R.svg('circle', { cx: p[0], cy: p[1], r: 9, fill: '#6e604c' }, g); }
  }
  function tiger(g, x, y, R) {
    R.svg('circle', { cx: x - 22, cy: y - 22, r: 10, fill: '#d97a1e', stroke: '#5a2e08', 'stroke-width': 3 }, g);
    R.svg('circle', { cx: x + 22, cy: y - 22, r: 10, fill: '#d97a1e', stroke: '#5a2e08', 'stroke-width': 3 }, g);
    R.svg('circle', { cx: x, cy: y, r: 33, fill: '#ec9a35', stroke: '#5a2e08', 'stroke-width': 3 }, g);
    R.svg('path', { d: 'M' + (x - 33) + ' ' + (y - 6) + 'h12M' + (x - 32) + ' ' + (y + 8) + 'h11M' + (x + 33) + ' ' + (y - 6) + 'h-12M' + (x + 32) + ' ' + (y + 8) + 'h-11M' + x + ' ' + (y - 33) + 'v10M' + (x - 9) + ' ' + (y - 31) + 'v8M' + (x + 9) + ' ' + (y - 31) + 'v8', stroke: '#3b1f08', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
    R.svg('circle', { cx: x - 11, cy: y - 5, r: 4.5, fill: '#2b1a0a' }, g);
    R.svg('circle', { cx: x + 11, cy: y - 5, r: 4.5, fill: '#2b1a0a' }, g);
    R.svg('ellipse', { cx: x, cy: y + 13, rx: 12, ry: 9, fill: '#fbe6c8' }, g);
    R.svg('path', { d: 'M' + (x - 4) + ' ' + (y + 8) + 'h8l-4 5z', fill: '#3b1f08' }, g);
  }
  function get(g, x, y, R) {
    R.svg('path', { d: 'M' + (x - 14) + ' ' + (y - 24) + 'q-14 -16 -4 -26M' + (x + 14) + ' ' + (y - 24) + 'q14 -16 4 -26', fill: 'none', stroke: '#8a7a62', 'stroke-width': 6, 'stroke-linecap': 'round' }, g);
    R.svg('circle', { cx: x, cy: y, r: 29, fill: '#fbf7ee', stroke: '#6e604c', 'stroke-width': 3 }, g);
    R.svg('ellipse', { cx: x - 30, cy: y - 8, rx: 10, ry: 6, fill: '#efe6d4', stroke: '#6e604c', 'stroke-width': 2.5 }, g);
    R.svg('ellipse', { cx: x + 30, cy: y - 8, rx: 10, ry: 6, fill: '#efe6d4', stroke: '#6e604c', 'stroke-width': 2.5 }, g);
    R.svg('circle', { cx: x - 10, cy: y - 4, r: 4, fill: '#3b3226' }, g);
    R.svg('circle', { cx: x + 10, cy: y - 4, r: 4, fill: '#3b3226' }, g);
    R.svg('ellipse', { cx: x, cy: y + 12, rx: 8, ry: 6, fill: '#e9c9c0' }, g);
  }
  function ritaPjas(g, st, c, R) {
    var p = pos(st, c);
    if (st.b[c] === TIGER) { tiger(g, p[0], p[1], R); return true; }
    if (st.b[c] === GET) { get(g, p[0], p[1], R); return true; }
    return false;
  }
  function ikon(typ) {
    var s = '<svg viewBox="0 0 100 100" aria-hidden="true">';
    if (typ === 'tiger') s += '<circle cx="28" cy="28" r="10" fill="#d97a1e" stroke="#5a2e08" stroke-width="3"/><circle cx="72" cy="28" r="10" fill="#d97a1e" stroke="#5a2e08" stroke-width="3"/><circle cx="50" cy="52" r="33" fill="#ec9a35" stroke="#5a2e08" stroke-width="3"/><path d="M17 46h12M18 60h11M83 46h-12M82 60h-11M50 19v10" stroke="#3b1f08" stroke-width="4" stroke-linecap="round"/><circle cx="39" cy="47" r="4.5" fill="#2b1a0a"/><circle cx="61" cy="47" r="4.5" fill="#2b1a0a"/><ellipse cx="50" cy="65" rx="12" ry="9" fill="#fbe6c8"/>';
    else s += '<path d="M36 30q-14 -16 -4 -26M64 30q14 -16 4 -26" fill="none" stroke="#8a7a62" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="55" r="29" fill="#fbf7ee" stroke="#6e604c" stroke-width="3"/><circle cx="40" cy="51" r="4" fill="#3b3226"/><circle cx="60" cy="51" r="4" fill="#3b3226"/><ellipse cx="50" cy="67" rx="8" ry="6" fill="#e9c9c0"/>';
    return s + '</svg>';
  }

  function info(st) {
    return [['Getter kvar att sätta ut', st.kvar], ['Tagna getter', st.tagna + ' av 5'], ['Instängda tigrar', tigerDrag(st.b).fast + ' av 4']];
  }

  window.SPEL = {
    id: 'tigerjakten', kort: 'tj',
    titel: 'Tigerjakten', undertitel: 'Bāgh-chāl från Nepal – fyra tigrar mot tjugo getter',
    sidor: [
      { namn: 'Getterna', text: 'Många och svaga. Samarbeta och stäng in tigrarna!', ikon: ikon('get') },
      { namn: 'Tigrarna', text: 'Få och starka. Hoppa och ta fem getter!', ikon: ikon('tiger') }
    ],
    nivaer: { snall: { djup: 1, slump: 0.5 }, klurig: { djup: 3, slump: 0.05 }, mastare: { djup: 7, ms: 1300 } },
    nytt: function () { return mk({}); },
    drag: drag, gor: gor, slut: slut, varde: varde, ordna: ordna,
    geometri: function () { return { vb: [500, 500], hit: 44 }; },
    pos: pos, celler: function () { return 25; },
    ritaBrade: ritaBrade, ritaPjas: ritaPjas, info: info,
    turText: function (st) { return st.tur === 0 ? (st.kvar ? 'Getterna sätter ut en get.' : 'Getternas tur.') : 'Tigrarnas tur.'; },
    varforInte: function (st, cell) {
      if (st.tur === 0 && st.kvar > 0 && st.b[cell] === GET) return 'Först ska alla getter ut. Sätt ut en ny get på en tom punkt.';
      if (st.tur === 0 && st.b[cell] === TIGER) return 'Det är getternas tur.';
      if (st.tur === 1 && st.b[cell] === GET) return 'Det är tigrarnas tur. Tryck på en tiger.';
      return '';
    },
    kottenSager: function (st, m, G) {
      if (m.tag) return 'Jag hoppade och tog en get! Din tur.';
      if (G.mig === 1 && tigerDrag(st.b).fast > 0) return 'En tiger är instängd. Din tur!';
      return 'Din tur!';
    },
    regler: [
      'Brädet har 25 punkter. Pjäserna går längs linjerna.',
      'Fyra tigrar börjar i hörnen. Getterna börjar spelet.',
      'Getterna sätts ut en i taget. Först när alla 20 är ute får getterna flytta.',
      'En tiger går ett steg – eller hoppar över en get till den tomma punkten bakom. Då är geten tagen.',
      'Tigrarna vinner när de har tagit fem getter.',
      'Getterna vinner när ingen tiger kan röra sig.',
      'Har ingen get tagits på 40 drag (när alla getter är ute) blir det oavgjort.'
    ],
    lektioner: [
      { rubrik: 'Sätt ut en get', text: 'Du är getterna. Getterna börjar. Tryck på punkten som lyser för att sätta ut en get.',
        st: function () { return mk({ tur: 0 }); }, visa: [12], mal: function (m) { return m.to === 12 && m.sel === null; },
        fel: 'Tryck på punkten i mitten som lyser.', bra: 'Bra! Getterna sätts ut en i taget, tjugo stycken.' },
      { rubrik: 'Tigern går', text: 'Nu är du en tiger. En tiger går ett steg längs en linje. Tryck på tigern och sedan på en prick.',
        st: function () { return mk({ T: [0], G: [18, 22], tur: 1, kvar: 18 }); }, mal: function (m) { return m.sel === 0 && !m.tag; },
        bra: 'Bra! Tigrar och getter går bara längs linjerna, en punkt i taget.' },
      { rubrik: 'Tigern hoppar', text: 'Tigern kan hoppa över en get om punkten bakom är tom. Då är geten tagen! Hoppa över geten.',
        st: function () { return mk({ T: [0], G: [6, 22], tur: 1, kvar: 18 }); }, visa: [12], mal: function (m) { return !!m.tag; },
        fel: 'Hoppa över geten – till punkten som lyser.', bra: 'Tigern tog en get! Tigrarna vinner när de har tagit fem.' },
      { rubrik: 'Skydda geten', text: 'Tigern vill hoppa över geten. Sätt en ny get på punkten bakom – då kan tigern inte hoppa.',
        st: function () { return mk({ T: [0], G: [6], tur: 0, kvar: 19 }); }, visa: [12], mal: function (m) { return m.to === 12; },
        fel: 'Sätt geten på punkten bakom, den som lyser.', bra: 'Snyggt! Getter som står tätt ihop är svåra att ta.' },
      { rubrik: 'Stäng in en tiger', text: 'Tigern i hörnet har bara en väg ut. Sätt en get där, så är tigern instängd.',
        st: function () { return mk({ T: [0, 4, 20, 24], G: [1, 2, 5, 10, 12], tur: 0, kvar: 15 }); }, visa: [6], mal: function (m) { return m.to === 6; },
        fel: 'Hitta punkten bredvid tigern i hörnet – den som lyser.', bra: 'Tigern kan inte röra sig! Getterna vinner när alla fyra tigrar är instängda.' }
    ],
    lektionKlar: 'Tigrarna hoppar och tar, getterna samarbetar och stänger in. Prova båda sidorna mot Kotten!',
    kultur: {
      plats: 'Nepal', kontinent: 'Asien', avstand: 'ca 610 mil från Stockholm', lat: 27.7, lon: 85.3,
      platsText: 'Bāgh-chāl spelas i Nepal, i byar i bergen och i städer som Katmandu. I södra Indien finns släktingar med andra bräden men samma idé.',
      tid: { punkter: [{ ar: 2021 }], text: 'Ingen vet när spelet började. Det finns inga gamla texter om det. Den röda pricken är 2021, när en tidning i Katmandu skrev att allt färre spelar det.' },
      osaker: 'Ibland sägs det att spelet är tusen år gammalt. Det finns inga bevis för det – forskarna vet inte hur gammalt det är. Vi vet att det har spelats länge och att det spelas än i dag.',
      visste: [
        '<i>Bāgh</i> betyder tiger och <i>chāl</i> betyder drag på nepali. På språket newari kallas spelet <i>dhun kasa</i>, ”tigerspelet”.',
        'Brädet har ristats in i stenar vid tempel och på torg. Där kunde vem som helst sätta sig och spela.',
        'I södra Indien finns ett släktspel, <i>aadu puli attam</i> – ”get och tiger”.',
        'Datorer har räknat igenom hela spelet. Spelar båda perfekt blir det oavgjort!'
      ],
      ord: [{ ord: 'bāgh-chāl', skrift: 'बाघ चाल', lang: 'ne', sprak: 'Nepali', betyder: 'tigerns drag (bāgh = tiger, chāl = drag)', uttal: 'baag-tjaal' }],
      slakt: '<b>Jaktspel</b>: få starka pjäser mot många svaga. Släktingar: <i>aadu puli attam</i> (Indien), Tablut (Sápmi) och ”räv och gäss” (Europa).',
      material: '<h2>Av vad?</h2><p>Brädet kan ristas i sten, ritas i sanden eller sys på tyg. Pjäserna är ofta små tigrar och getter av metall – eller bara stenar och frön.</p>'
    },
    vuxen: '<p><b>Tigerjakten</b> är brädspelet <i>bāgh-chāl</i> från Nepal. Fyra tigrar jagar tjugo getter: tigrarna hoppar och tar getter, getterna samarbetar för att stänga in tigrarna. Två olika roller gör att barnet får tänka på två sätt.</p><p>Barnet lär sig reglerna steg för steg, spelar mot Kotten (Snäll, Klurig, Mästare) eller mot en kompis på samma skärm. Passar åk 4–9. Inga konton, ingen reklam, inget lämnar enheten och appen fungerar utan nät.</p>'
  };
})();
