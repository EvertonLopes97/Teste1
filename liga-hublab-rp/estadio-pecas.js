/*
 * Liga HubLab RP — estádio montado por peças.
 * Cada arquibancada (norte, sul, leste, oeste) escolhe um formato, e cada canto escolhe como liga uma na outra.
 * O nível de cada setor (obra) continua dando o tamanho; o formato muda o desenho. Todo formato existe em todo nível,
 * então são 10 formatos x 5 níveis = 50 arquibancadas diferentes por lado, e os cantos fecham o estádio.
 * O mesmo "perfil" serve pro desenho visto de cima e pras miniaturas (painel) e pro estádio 3D do jogo.
 * Código original deste projeto. Funciona no navegador e no Node (testes).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaEstadio = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var FORMAS = [
    { id: 'reta', nome: 'Reta', desc: 'Degraus retos, o clássico.' },
    { id: 'curva', nome: 'Curva', desc: 'A arquibancada abre em curva. Com os cantos redondos, o estádio fecha oval.' },
    { id: 'ferradura', nome: 'Ferradura', desc: 'Curva mais forte. Com os cantos redondos, o estádio fica quase redondo.' },
    { id: 'ingreme', nome: 'Íngreme', desc: 'Em pé, colada no gramado. Caldeirão.' },
    { id: 'baixaLarga', nome: 'Baixa e larga', desc: 'Poucos degraus, bem comprida.' },
    { id: 'doisAneis', nome: 'Dois anéis', desc: 'Dois andares com um vão no meio.' },
    { id: 'camarote', nome: 'Com camarotes', desc: 'Faixa de vidro dos camarotes no meio.' },
    { id: 'centroAlto', nome: 'Meio mais alto', desc: 'O centro sobe mais que as pontas.' },
    { id: 'pontasAltas', nome: 'Pontas altas', desc: 'As pontas sobem, o meio fica baixo.' },
    { id: 'arco', nome: 'Com arco', desc: 'Um arco de aço por cima da arquibancada.' }
  ];
  var CANTOS = [
    { id: 'aberto', nome: 'Aberto', desc: 'Sem nada no canto.' },
    { id: 'reto', nome: 'Quadrado', desc: 'Bloco reto ligando as duas arquibancadas.' },
    { id: 'curvo', nome: 'Redondo', desc: 'Curva ligando as duas: estádio redondo.' },
    { id: 'torre', nome: 'Torre de luz', desc: 'Só a torre dos refletores.' },
    { id: 'placar', nome: 'Placar', desc: 'Um placar no canto.' }
  ];
  var LADOS = ['norte', 'sul', 'leste', 'oeste'];
  var NOMES_LADO = { norte: 'Norte (atrás do gol)', sul: 'Sul (atrás do gol)', leste: 'Leste (lateral)', oeste: 'Oeste (lateral, dos bancos)' };
  var CANTOS_LADO = { ne: ['norte', 'leste'], no: ['norte', 'oeste'], se: ['sul', 'leste'], so: ['sul', 'oeste'] };
  var NOMES_CANTO = { ne: 'Norte com Leste', no: 'Norte com Oeste', se: 'Sul com Leste', so: 'Sul com Oeste' };
  var POR_ID = {}; FORMAS.forEach(function (f) { POR_ID[f.id] = f; });
  var CANTO_ID = {}; CANTOS.forEach(function (f) { CANTO_ID[f.id] = f; });

  function forma(id) { return POR_ID[id] ? id : 'reta'; }
  function canto(id) { return CANTO_ID[id] ? id : 'aberto'; }
  function pecasDe(e) { var p = (e && e.pecas) || {}, r = {}; LADOS.forEach(function (l) { r[l] = forma(p[l]); }); return r; }
  function cantosDe(e) { var p = (e && e.cantos) || {}, r = {}; Object.keys(CANTOS_LADO).forEach(function (k) { r[k] = canto(p[k]); }); return r; }

  // como cada formato fica num nível: fileiras, altura do degrau, fundura, curva das pontas, recuo, extras
  function perfil(f, nivel) {
    nivel = Math.max(0, Math.min(5, nivel | 0));
    var p = { fileiras: nivel ? 5 + nivel * 4 : 0, sobe: 0.48, prof: 0.85, curva: 0, poder: 2, recuo: 0, extraComp: 0,
              vao: 0, camarote: false, meio: 1, pontas: 1, arco: false };
    switch (forma(f)) {
      case 'curva': p.curva = 2.5 + nivel * 0.9; break;
      case 'ferradura': p.curva = 4 + nivel * 1.4; p.poder = 4; break;
      case 'ingreme': p.sobe = 0.66; p.prof = 0.72; p.recuo = -2; break;
      case 'baixaLarga': p.fileiras = nivel ? 4 + nivel * 3 : 0; p.extraComp = 8; break;
      case 'doisAneis': p.vao = nivel >= 2 ? 2.6 : 1.2; p.camarote = nivel >= 2; break;
      case 'camarote': p.camarote = true; break;
      case 'centroAlto': p.meio = 1.4; break;
      case 'pontasAltas': p.pontas = 1.35; break;
      case 'arco': p.arco = nivel >= 1; break;
    }
    return p;
  }
  // quanto a fileira desce em direção ao campo na posição u (-1 a 1 ao longo da arquibancada)
  function dobra(p, u) { return p.curva ? Math.min(5.5, p.curva * Math.pow(Math.abs(u), p.poder)) : 0; }
  // quantas fileiras naquela posição (meio mais alto / pontas altas)
  function fileirasEm(p, u) {
    var au = Math.abs(u);
    if (p.meio !== 1 && au < 0.34) return Math.round(p.fileiras * p.meio);
    if (p.pontas !== 1 && au > 0.62) return Math.round(p.fileiras * p.pontas);
    return p.fileiras;
  }

  // ---------- planta: onde fica cada peça, uma conta só pro desenho de cima (2D) e pro 3D ----------
  // x = ao longo do campo (+ = norte, atrás do gol), z = de lado (+ = leste). Metros, centro do campo no 0.
  // A beira de dentro das arquibancadas é uma linha fechada em volta do campo (uma superelipse por canto):
  // os lados e os cantos são pedaços dessa mesma linha, então sempre encaixam, sem buraco e sem um em cima do outro.
  // Curva e ferradura afastam o lado e arredondam os cantos vizinhos; com os 4 cantos redondos vira um estádio oval.
  var EMPURRA = { curva: 7, ferradura: 11 };
  var SINAL_CANTO = { ne: [1, 1], no: [1, -1], se: [-1, 1], so: [-1, -1] };
  var LUGARES = ['norte', 'leste', 'sul', 'oeste', 'ne', 'se', 'so', 'no'];
  var NOMES_LUGAR = { norte: 'Norte', sul: 'Sul', leste: 'Leste', oeste: 'Oeste', ne: 'Canto norte-leste', no: 'Canto norte-oeste', se: 'Canto sul-leste', so: 'Canto sul-oeste' };
  function nivelDe(e, l) { var v = e && e[l] !== undefined ? e[l] | 0 : 1; return Math.max(0, Math.min(5, v)); }
  // menor expoente que ainda deixa a linha por fora do canto do gramado (xc, zc)
  function nMinimo(a, b, xc, zc) {
    if (xc >= a || zc >= b) return 40;
    var lo = 1.6, hi = 40;
    for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (Math.pow(xc / a, m) + Math.pow(zc / b, m) <= 0.97) hi = m; else lo = m; }
    return hi;
  }
  function planta(e, op) {
    e = e || {}; op = op || {};
    var MW = op.MW || 52.5, MH = op.MH || 34, fg = op.fundoGol === undefined ? 2 : op.fundoGol;
    var pecas = pecasDe(e), cantos = cantosDe(e), niv = {}, pf = {}, base = {};
    LADOS.forEach(function (l) {
      niv[l] = nivelDe(e, l); pf[l] = perfil(pecas[l], Math.max(1, niv[l]));
      base[l] = ((l === 'norte' || l === 'sul') ? MW + fg + 5 : MH + 6.5) + (EMPURRA[pecas[l]] || 0) + pf[l].recuo;
    });
    var xc = MW + fg + 1.8, zc = MH + 3.2, xLim = MW + fg + 1, zLim = MH + 3;
    var quad = {};
    Object.keys(SINAL_CANTO).forEach(function (k) {
      var la = CANTOS_LADO[k], t = cantos[k], a = base[la[0]], b = base[la[1]];
      var redondo = ['curva', 'ferradura'].indexOf(pecas[la[0]]) >= 0 || ['curva', 'ferradura'].indexOf(pecas[la[1]]) >= 0;
      var alvo = t === 'curvo' ? 2 : t === 'reto' ? 14 : (redondo ? 3 : 14);
      quad[k] = { a: a, b: b, n: Math.max(alvo, nMinimo(a, b, xc, zc)) };
    });
    function quadDe(x, z) { return (x >= 0 ? 'n' : 's') + (z >= 0 ? 'e' : 'o'); }
    // linha de dentro bem picada, dando a volta a partir do meio do norte
    var M = 2880, densa = [];
    for (var i = 0; i < M; i++) {
      var ang = i / M * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
      var q = quad[quadDe(cs, sn)], r = 1 / Math.pow(Math.pow(Math.abs(cs) / q.a, q.n) + Math.pow(Math.abs(sn) / q.b, q.n), 1 / q.n);
      var x = r * cs, z = r * sn;
      var gx = (x < 0 ? -1 : 1) * Math.pow(Math.abs(x) / q.a, q.n - 1) / q.a, gz = (z < 0 ? -1 : 1) * Math.pow(Math.abs(z) / q.b, q.n - 1) / q.b, gl = Math.hypot(gx, gz) || 1;
      var dono = Math.abs(z) <= zLim ? (x > 0 ? 'norte' : 'sul') : Math.abs(x) <= xLim ? (z > 0 ? 'leste' : 'oeste') : quadDe(x, z);
      densa.push({ x: x, z: z, nx: gx / gl, nz: gz / gl, dono: dono });
    }
    // gira a lista pra começar numa troca de dono e corta em pedaços (cada pedaço começa no último ponto do anterior)
    var i0 = 0; while (i0 < M && densa[i0].dono === densa[0].dono) i0++;
    var anel = densa.slice(i0).concat(densa.slice(0, i0)), corridas = [], atual = null;
    anel.forEach(function (p) { if (!atual || atual.dono !== p.dono) { atual = { dono: p.dono, pts: atual ? [atual.pts[atual.pts.length - 1]] : [anel[anel.length - 1]] }; corridas.push(atual); } atual.pts.push(p); });
    function reamostrar(pts, passo) {
      var acum = [0]; for (var j = 1; j < pts.length; j++) acum.push(acum[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z));
      var tot = acum[acum.length - 1], n = Math.max(2, Math.round(tot / passo)), out = [], k = 0;
      for (var s = 0; s <= n; s++) {
        var alvo = tot * s / n; while (k < pts.length - 2 && acum[k + 1] < alvo) k++;
        var seg = acum[k + 1] - acum[k] || 1, t = Math.max(0, Math.min(1, (alvo - acum[k]) / seg)), A = pts[k], B = pts[k + 1];
        var nx = A.nx + (B.nx - A.nx) * t, nz = A.nz + (B.nz - A.nz) * t, nl = Math.hypot(nx, nz) || 1;
        out.push({ x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t, nx: nx / nl, nz: nz / nl, s: s / n });
      }
      return { pts: out, comp: tot };
    }
    var lista = corridas.map(function (c) {
      var lado = LADOS.indexOf(c.dono) >= 0, r = reamostrar(c.pts, lado ? 3 : 1.6);
      return { k: c.dono, tipo: lado ? 'lado' : 'canto', pts: r.pts, comp: r.comp };
    });
    var porK = {}; lista.forEach(function (P, idx) { P.idx = idx; porK[P.k] = P; });
    // fileiras, degrau e o vão (dois anéis / camarote) em cada ponto
    lista.forEach(function (P) {
      if (P.tipo === 'lado') {
        var p = pf[P.k], nv = niv[P.k];
        P.forma = pecas[P.k]; P.nivel = nv; P.perfil = p;
        P.pts.forEach(function (pt) {
          var filas = nv ? fileirasEm(p, pt.s * 2 - 1) : 0;
          pt.filas = filas; pt.prof = p.prof; pt.sobe = p.sobe; pt.k = 1;
          pt.rc = !filas ? -1 : p.vao ? Math.round(filas * 0.55) : (p.camarote ? Math.round(filas * 0.5) : -1);
          pt.vaoD = p.vao ? p.vao : 0.4; pt.vaoH = p.vao ? p.vao * 1.4 : p.sobe * 2.2; pt.vidro = !!p.camarote;
        });
      } else {
        var t = cantos[P.k], ant = lista[(P.idx + lista.length - 1) % lista.length], prox = lista[(P.idx + 1) % lista.length];
        P.forma = t;
        function fim(L, s) { if (!L || L.tipo !== 'lado' || !niv[L.k]) return { f: 0, prof: 0.85, sobe: 0.48 }; var p = pf[L.k]; return { f: fileirasEm(p, s), prof: p.prof, sobe: p.sobe }; }
        var A = fim(ant, 1), B = fim(prox, -1), cheio = t === 'reto' || t === 'curvo';
        P.pts.forEach(function (pt) {
          var s = pt.s;
          pt.filas = cheio ? Math.round(A.f + (B.f - A.f) * s) : 0; pt.prof = A.prof + (B.prof - A.prof) * s; pt.sobe = A.sobe + (B.sobe - A.sobe) * s; pt.rc = -1;
          pt.k = t === 'reto' ? 1 + (1 / Math.max(Math.abs(pt.nx), Math.abs(pt.nz), 0.5) - 1) * Math.sin(Math.PI * s) : 1;
        });
        P.nivel = Math.max(A.f, B.f) ? 1 : 0;
      }
    });
    var ext = { x: MW + 8, z: MH + 8 };
    lista.forEach(function (P) { P.pts.forEach(function (pt) { var o = fora(pt, fundoEm(pt, pt.filas)); ext.x = Math.max(ext.x, Math.abs(o[0])); ext.z = Math.max(ext.z, Math.abs(o[1])); }); });
    // onde vai cada coisa: o meio de cada pedaço (telão em cima do muro de trás), torres de luz por fora dos cantos
    var lugares = {};
    lista.forEach(function (P) {
      var meio = P.pts[Math.floor(P.pts.length / 2)], filas = 0; P.pts.forEach(function (pt) { filas = Math.max(filas, pt.filas); });
      var mf = meio.filas, fundo = fundoEm(meio, mf), o = fora(meio, fundo);
      var compFora = 0; for (var j = 1; j < P.pts.length; j++) { var qa = fora(P.pts[j - 1], fundoEm(P.pts[j - 1], P.pts[j - 1].filas)), qb = fora(P.pts[j], fundoEm(P.pts[j], P.pts[j].filas)); compFora += Math.hypot(qb[0] - qa[0], qb[1] - qa[1]); }
      lugares[P.k] = { k: P.k, canto: P.tipo === 'canto', x: o[0], z: o[1], nx: meio.nx, nz: meio.nz, fundo: fundo, topo: alturaEm(meio, mf), comp: Math.max(P.comp, compFora), temArquibancada: mf > 0 };
    });
    var torres = {};
    Object.keys(SINAL_CANTO).forEach(function (k) {
      var la = CANTOS_LADO[k], d = 0;
      la.forEach(function (l) { if (porK[l]) porK[l].pts.forEach(function (pt) { d = Math.max(d, fundoEm(pt, pt.filas)); }); });
      var P = porK[k], meio = P ? P.pts[Math.floor(P.pts.length / 2)] : { x: SINAL_CANTO[k][0] * xLim, z: SINAL_CANTO[k][1] * zLim, nx: 0.7, nz: 0.7, k: 1 };
      var o = fora(meio, d + 4); torres[k] = { x: o[0], z: o[1], nx: meio.nx, nz: meio.nz };
    });
    ext.x = Math.max(ext.x, MW + 14); ext.z = Math.max(ext.z, MH + 16);
    return { pecas: lista, porK: porK, lugares: lugares, torres: torres, ext: ext, base: base, quad: quad, MW: MW, MH: MH };
  }
  // ponto a uma fundura d pra fora (nos cantos quadrados estica até fechar o quadrado)
  function fora(pt, d) { return [pt.x + pt.nx * pt.k * d, pt.z + pt.nz * pt.k * d]; }
  // fundura onde começa a fileira f e a altura do pé dela (contando o vão dos dois anéis / camarotes)
  function fundoEm(pt, f) { return f * pt.prof + (pt.rc >= 0 && f >= pt.rc ? pt.vaoD : 0); }
  function alturaEm(pt, f) { return f * pt.sobe + (pt.rc >= 0 && f >= pt.rc ? pt.vaoH : 0); }
  // telões escolhidos (lugares válidos, sem repetir); sem escolha, um atrás do gol norte como sempre foi
  function teloesDe(e) {
    var l = e && Array.isArray(e.teloes) ? e.teloes.filter(function (k, i, a) { return LUGARES.indexOf(k) >= 0 && a.indexOf(k) === i; }) : null;
    return l || ['norte'];
  }
  function extrasDe(e) {
    var x = (e && e.extras) || {};
    return { estacionamento: x.estacionamento === undefined ? 1 : Math.max(0, Math.min(2, x.estacionamento | 0)), medico: !!x.medico, ct: !!x.ct };
  }

  // ---------- desenho visto de cima (painel) ----------
  // e: estádio (níveis por setor, pecas, cantos, corAssento, corAssento2, teloes, extras); w, h do canvas
  function desenharMapa(ctx, w, h, e, opcoes) {
    opcoes = opcoes || {};
    var c1 = e.corAssento || '#1d4ed8', c2 = e.corAssento2 || '#ffffff', P = planta(e), ex = extrasDe(e);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, w, h);
    // cabe tudo: arquibancadas e, em volta, o que fica do lado de fora (estacionamento, centro médico, CT)
    var fora2 = (ex.estacionamento || ex.medico || ex.ct) ? 30 : 6;
    var esc = Math.min(w / (2 * (P.ext.x + fora2)), h / (2 * (P.ext.z + fora2))), cx = w / 2, cy = h / 2;
    function X(x) { return cx + x * esc; } function Y(z) { return cy + z * esc; }
    var CW = 105 * esc, CH = 68 * esc; // campo
    // lado de fora (embaixo de tudo)
    var ox = P.ext.x + 4, oz = P.ext.z + 4;
    if (ex.estacionamento) {
      var fe = ex.estacionamento === 2 ? 24 : 14;
      ctx.fillStyle = '#374151'; ctx.fillRect(X(ox), Y(-oz * 0.8), fe * esc, oz * 1.6 * esc); ctx.fillRect(X(-ox - fe), Y(-oz * 0.8), fe * esc, oz * 1.6 * esc);
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1;
      [ox, -ox - fe].forEach(function (x0) { for (var zz = -oz * 0.8; zz < oz * 0.8; zz += 2.6) { ctx.beginPath(); ctx.moveTo(X(x0 + 1), Y(zz)); ctx.lineTo(X(x0 + Math.min(5, fe / 2.5)), Y(zz)); ctx.stroke(); } });
      rotulo('Estacionamento', X(ox + fe / 2), Y(oz * 0.8) + 10, true);
    }
    if (ex.medico) { var mx = -ox * 0.35, mz = -oz - 12; ctx.fillStyle = '#f8fafc'; ctx.fillRect(X(mx - 9), Y(mz - 6), 18 * esc, 12 * esc);
      ctx.fillStyle = '#dc2626'; ctx.fillRect(X(mx - 1.2), Y(mz - 4), 2.4 * esc, 8 * esc); ctx.fillRect(X(mx - 4), Y(mz - 1.2), 8 * esc, 2.4 * esc);
      rotulo('Centro médico', X(mx), Y(mz - 6) - 8, true); }
    if (ex.ct) { var tx = ox * 0.35, tz = -oz - 12; ctx.fillStyle = '#15803d'; ctx.fillRect(X(tx - 14), Y(tz - 8), 28 * esc, 16 * esc);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1; ctx.strokeRect(X(tx - 12), Y(tz - 6), 24 * esc, 12 * esc);
      ctx.beginPath(); ctx.moveTo(X(tx), Y(tz - 6)); ctx.lineTo(X(tx), Y(tz + 6)); ctx.stroke();
      rotulo('CT (treino)', X(tx), Y(tz - 8) - 8, true); }
    // gramado
    ctx.fillStyle = '#15803d'; ctx.fillRect(cx - CW / 2 - 4 * esc, cy - CH / 2 - 4 * esc, CW + 8 * esc, CH + 8 * esc);
    for (var f = 0; f < 10; f++) { if (f % 2) { ctx.fillStyle = '#166534'; ctx.fillRect(cx - CW / 2 + f * CW / 10, cy - CH / 2, CW / 10, CH); } }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, esc * 0.5);
    ctx.strokeRect(cx - CW / 2, cy - CH / 2, CW, CH);
    ctx.beginPath(); ctx.moveTo(cx, cy - CH / 2); ctx.lineTo(cx, cy + CH / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 9.15 * esc, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(cx - CW / 2, cy - 20 * esc, 16.5 * esc, 40 * esc); ctx.strokeRect(cx + CW / 2 - 16.5 * esc, cy - 20 * esc, 16.5 * esc, 40 * esc);
    // placas de patrocínio do lado do gol (as do lado de fora da trave, no fundo)
    ctx.fillStyle = '#facc15';
    [-1, 1].forEach(function (s) { [-1, 1].forEach(function (u) { ctx.fillRect(X(s * 55.2) - esc * 0.6, Y(u * 5.2) - (u < 0 ? 7 : 0) * esc, esc * 1.2, 7 * esc); }); });
    // arquibancadas e cantos: pedaço por pedaço, da beira de dentro até a última fileira
    P.pecas.forEach(function (pc) {
      var pts = pc.pts, nSeg = pts.length - 1, faixa = Math.max(1, Math.round(nSeg / 8));
      for (var i = 0; i < nSeg; i++) {
        var A = pts[i], B = pts[i + 1], fa = A.filas, fb = B.filas;
        if (!fa && !fb) continue;
        var a0 = fora(A, 0), b0 = fora(B, 0), a1 = fora(A, fundoEm(A, fa)), b1 = fora(B, fundoEm(B, fb));
        ctx.fillStyle = pc.tipo === 'canto' ? c1 : ((Math.floor(i / faixa) % 2) ? c2 : c1);
        ctx.beginPath(); ctx.moveTo(X(a0[0]), Y(a0[1])); ctx.lineTo(X(b0[0]), Y(b0[1])); ctx.lineTo(X(b1[0]), Y(b1[1])); ctx.lineTo(X(a1[0]), Y(a1[1])); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; ctx.stroke(); // fecha a fresta de meio pixel entre um pedaço e outro
      }
      // linhas dos degraus (a cada 3 fileiras) e a faixa do vão / camarote
      ctx.lineWidth = 1;
      var maxF = 0; pts.forEach(function (pt) { maxF = Math.max(maxF, pt.filas); });
      for (var r = 3; r < maxF; r += 3) linha(pts, function (pt) { return pt.filas > r ? fundoEm(pt, r) : null; }, 'rgba(0,0,0,.25)', 1);
      if (pc.tipo === 'lado' && pc.perfil && (pc.perfil.vao || pc.perfil.camarote))
        linha(pts, function (pt) { return pt.rc > 0 ? fundoEm(pt, pt.rc) - pt.vaoD / 2 : null; }, pc.perfil.camarote ? 'rgba(125,211,252,.95)' : 'rgba(0,0,0,.6)', Math.max(2, (pc.perfil.vao || 1.2) * esc));
      if (pc.tipo === 'lado' && pc.perfil && pc.perfil.arco && pc.nivel) linha(pts, function (pt) { return fundoEm(pt, pt.filas) * 0.6; }, '#e5e7eb', Math.max(2, esc * 1.4));
      if (pc.tipo === 'canto' && pc.forma === 'torre') { var t = P.torres[pc.k]; ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.z), 3 * esc, 0, Math.PI * 2); ctx.fill(); }
      if (pc.tipo === 'canto' && pc.forma === 'placar') { var m = pts[Math.floor(pts.length / 2)], q = fora(m, 6);
        ctx.fillStyle = '#111827'; ctx.fillRect(X(q[0]) - 6 * esc, Y(q[1]) - 3 * esc, 12 * esc, 6 * esc); ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.strokeRect(X(q[0]) - 6 * esc, Y(q[1]) - 3 * esc, 12 * esc, 6 * esc); }
      if (opcoes.destaque === pc.k) contorno(pts);
    });
    // telões (em cima do muro de trás, olhando pro campo)
    if ((e.telao | 0) > 0) teloesDe(e).forEach(function (k) {
      var L = P.lugares[k]; if (!L) return;
      var tamT = (e.telao | 0) >= 2 ? 1.5 : 1, larg = L.canto ? 11 * tamT : Math.min(16 * tamT, L.comp * 0.8), tx = -L.nz, tz = L.nx;
      ctx.strokeStyle = '#111827'; ctx.lineWidth = Math.max(4, esc * 2.2); ctx.beginPath();
      ctx.moveTo(X(L.x + L.nx * 1.5 - tx * larg / 2), Y(L.z + L.nz * 1.5 - tz * larg / 2)); ctx.lineTo(X(L.x + L.nx * 1.5 + tx * larg / 2), Y(L.z + L.nz * 1.5 + tz * larg / 2)); ctx.stroke();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(1.5, esc * 0.8); ctx.stroke();
    });
    // torres de luz por fora dos cantos
    if ((e.iluminacao === undefined ? 1 : e.iluminacao | 0) > 0) Object.keys(P.torres).forEach(function (k) {
      var t = P.torres[k]; ctx.fillStyle = '#9ca3af'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.z), Math.max(2, 1.6 * esc), 0, Math.PI * 2); ctx.fill();
    });
    // nome de cada lado no meio da arquibancada (ou na beira, se o lado não tem arquibancada)
    LADOS.forEach(function (k) {
      var pc = P.porK[k]; if (!pc) return;
      var m = pc.pts[Math.floor(pc.pts.length / 2)], q = fora(m, Math.max(2.5, fundoEm(m, m.filas) / 2));
      rotulo(k.charAt(0).toUpperCase() + k.slice(1), X(q[0]), Y(q[1]));
    });
    function linha(pts, dist, cor, larg) {
      ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.beginPath(); var aberto = false;
      pts.forEach(function (pt) { var d = dist(pt); if (d === null) { aberto = false; return; } var q = fora(pt, d); if (aberto) ctx.lineTo(X(q[0]), Y(q[1])); else { ctx.moveTo(X(q[0]), Y(q[1])); aberto = true; } });
      ctx.stroke();
    }
    function contorno(pts) {
      ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.beginPath();
      pts.forEach(function (pt, i) { var q = fora(pt, -1); if (i) ctx.lineTo(X(q[0]), Y(q[1])); else ctx.moveTo(X(q[0]), Y(q[1])); });
      for (var i = pts.length - 1; i >= 0; i--) { var q = fora(pts[i], fundoEm(pts[i], pts[i].filas) + 1.5); ctx.lineTo(X(q[0]), Y(q[1])); }
      ctx.closePath(); ctx.stroke();
    }
    function rotulo(txt, x, y, pequeno) {
      var tam = pequeno ? Math.max(10, Math.round(w / 64)) : Math.max(12, Math.round(w / 44));
      ctx.font = '700 ' + tam + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var mw = ctx.measureText ? ctx.measureText(txt).width / 2 + 3 : 30;
      x = Math.max(mw, Math.min(w - mw, x)); y = Math.max(tam, Math.min(h - tam, y)); // nunca sai do desenho
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round'; ctx.fillStyle = '#fff';
      ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
    }
  }

  // ---------- miniatura de um formato num nível (vista de frente e de cima, em perspectiva) ----------
  // cada formato enche a miniatura, pra dar pra ver a diferença de desenho; o tamanho de verdade aparece no mapa
  function miniatura(ctx, w, h, f, nivel, c1, c2) {
    var p = perfil(f, Math.max(1, nivel)), N = 22, K = 0.5; // K: quanto a fundura sobe na imagem
    ctx.clearRect(0, 0, w, h);
    var ceu = ctx.createLinearGradient ? ctx.createLinearGradient(0, 0, 0, h) : null;
    if (ceu && ceu.addColorStop) { ceu.addColorStop(0, '#38bdf8'); ceu.addColorStop(1, '#bae6fd'); ctx.fillStyle = ceu; } else ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(0, 0, w, h);
    var colunas = [], maxY = 0, maxD = 0;
    for (var i = 0; i < N; i++) {
      var u = -1 + 2 * (i + 0.5) / N, filas = fileirasEm(p, u), dob = Math.min(5.5, dobra(p, u));
      var fundo = filas * p.prof + (p.vao ? p.vao : 0), alto = filas * p.sobe + (p.vao ? p.vao * 1.4 : 0);
      colunas.push({ u: u, filas: filas, dob: dob, fundo: fundo, alto: alto });
      maxY = Math.max(maxY, (fundo - dob) * K + alto + (p.arco ? 7 : 0)); maxD = Math.max(maxD, dob * K);
    }
    var base = h * 0.86, esc = (h * 0.72) / (maxY + maxD + 1), larg = w * (p.extraComp ? 0.94 : 0.82), x0 = (w - larg) / 2;
    ctx.fillStyle = '#15803d'; ctx.fillRect(0, base - 2, w, h - base + 2);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(0, base + (h - base) * 0.45, w, 1);
    function Y(prof, alt) { return base - (prof * K + alt) * esc; }
    colunas.forEach(function (c, i) {
      var xa = x0 + i * larg / N, xb = xa + larg / N + 0.7, d0 = p.recuo * 0.3 - c.dob;
      var cor = (Math.floor(i / 3) % 2) ? c2 : c1;
      // face dos degraus
      ctx.fillStyle = cor; ctx.fillRect(xa, Y(d0 + c.fundo, c.alto), xb - xa, Y(d0, 0) - Y(d0 + c.fundo, c.alto));
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      for (var r = 2; r < c.filas; r += 2) ctx.fillRect(xa, Y(d0 + r * p.prof, r * p.sobe + (p.vao && r > c.filas * 0.55 ? p.vao * 1.4 : 0)), xb - xa, 1);
      // vão do segundo anel ou faixa dos camarotes
      var rv = Math.round(c.filas * 0.55);
      if (p.vao) { ctx.fillStyle = p.camarote ? '#38bdf8' : '#1f2937'; var ya = Y(d0 + rv * p.prof, rv * p.sobe + p.vao * 1.4), yb = Y(d0 + rv * p.prof, rv * p.sobe); ctx.fillRect(xa, ya, xb - xa, yb - ya); }
      else if (p.camarote) { var rc = Math.round(c.filas * 0.5); ctx.fillStyle = '#38bdf8'; var yc = Y(d0 + rc * p.prof, rc * p.sobe); ctx.fillRect(xa, yc - Math.max(2, esc * 1.3), xb - xa, Math.max(2, esc * 1.3)); }
      // muro de trás
      ctx.fillStyle = 'rgba(15,23,42,.75)'; ctx.fillRect(xa, Y(d0 + c.fundo, c.alto) - Math.max(1.5, esc * 0.8), xb - xa, Math.max(1.5, esc * 0.8));
    });
    if (p.arco) { var topo = Y(p.fileiras * p.prof, p.fileiras * p.sobe); ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = Math.max(2, w / 34);
      ctx.beginPath(); ctx.moveTo(x0, topo + 4); ctx.quadraticCurveTo(w / 2, topo - 12 * esc, x0 + larg, topo + 4); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }
  function miniaturaCanto(ctx, w, h, t, c1) {
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#15803d'; ctx.fillRect(0, 0, w * 0.45, h * 0.45);
    ctx.fillStyle = c1; ctx.fillRect(0, h * 0.5, w * 0.45, h * 0.45); ctx.fillRect(w * 0.5, 0, w * 0.45, h * 0.45);
    var P = [w * 0.48, h * 0.48], R = w * 0.47;
    if (t === 'reto') ctx.fillRect(P[0], P[1], R, R);
    else if (t === 'curvo') { ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.arc(P[0], P[1], R, 0, Math.PI / 2); ctx.closePath(); ctx.fill(); }
    else if (t === 'torre') { ctx.fillStyle = '#e5e7eb'; ctx.fillRect(P[0] + R * 0.35, P[1] + R * 0.35, R * 0.18, R * 0.18); ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(P[0] + R * 0.44, P[1] + R * 0.44, R * 0.3, 0, Math.PI * 2); ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; }
    else if (t === 'placar') { ctx.fillStyle = '#111827'; ctx.fillRect(P[0] + R * 0.15, P[1] + R * 0.3, R * 0.7, R * 0.35); ctx.fillStyle = '#fbbf24'; ctx.font = '700 ' + Math.round(R * 0.22) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('2 x 1', P[0] + R * 0.5, P[1] + R * 0.48); }
  }

  return { FORMAS: FORMAS, CANTOS: CANTOS, LADOS: LADOS, NOMES_LADO: NOMES_LADO, CANTOS_LADO: CANTOS_LADO, NOMES_CANTO: NOMES_CANTO,
           forma: forma, canto: canto, pecasDe: pecasDe, cantosDe: cantosDe, perfil: perfil, dobra: dobra, fileirasEm: fileirasEm,
           planta: planta, fora: fora, fundoEm: fundoEm, alturaEm: alturaEm, teloesDe: teloesDe, extrasDe: extrasDe, LUGARES: LUGARES, NOMES_LUGAR: NOMES_LUGAR,
           desenharMapa: desenharMapa, miniatura: miniatura, miniaturaCanto: miniaturaCanto };
});
