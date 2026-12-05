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
    { id: 'curva', nome: 'Curva', desc: 'As pontas viram pro campo: deixa o estádio redondo.' },
    { id: 'ferradura', nome: 'Ferradura', desc: 'Curva fechada nas pontas, abraça o campo.' },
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

  // ---------- desenho visto de cima (painel) ----------
  // e: estádio (níveis por setor, pecas, cantos, corAssento, corAssento2); w, h do canvas
  function desenharMapa(ctx, w, h, e, opcoes) {
    opcoes = opcoes || {};
    var c1 = e.corAssento || '#1d4ed8', c2 = e.corAssento2 || '#ffffff', pecas = pecasDe(e), cantos = cantosDe(e);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, w, h);
    var esc = Math.min(w / 175, h / 135), cx = w / 2, cy = h / 2;
    var CW = 105 * esc, CH = 68 * esc; // campo
    // gramado
    ctx.fillStyle = '#15803d'; ctx.fillRect(cx - CW / 2 - 4 * esc, cy - CH / 2 - 4 * esc, CW + 8 * esc, CH + 8 * esc);
    for (var f = 0; f < 10; f++) { if (f % 2) { ctx.fillStyle = '#166534'; ctx.fillRect(cx - CW / 2 + f * CW / 10, cy - CH / 2, CW / 10, CH); } }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1, esc * 0.5);
    ctx.strokeRect(cx - CW / 2, cy - CH / 2, CW, CH);
    ctx.beginPath(); ctx.moveTo(cx, cy - CH / 2); ctx.lineTo(cx, cy + CH / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 9.15 * esc, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(cx - CW / 2, cy - 20 * esc, 16.5 * esc, 40 * esc); ctx.strokeRect(cx + CW / 2 - 16.5 * esc, cy - 20 * esc, 16.5 * esc, 40 * esc);
    // cada lado: no 2D, "fora" é pra longe do campo
    var lados = {
      leste: { ox: cx, oy: cy + CH / 2 + 6.5 * esc, ux: 1, uy: 0, nx: 0, ny: 1, comp: (105 + 14) * esc },
      oeste: { ox: cx, oy: cy - CH / 2 - 6.5 * esc, ux: -1, uy: 0, nx: 0, ny: -1, comp: (105 + 14) * esc },
      norte: { ox: cx + CW / 2 + 7 * esc, oy: cy, ux: 0, uy: -1, nx: 1, ny: 0, comp: (68 + 8) * esc },
      sul: { ox: cx - CW / 2 - 7 * esc, oy: cy, ux: 0, uy: 1, nx: -1, ny: 0, comp: (68 + 8) * esc }
    };
    LADOS.forEach(function (k) {
      var L = lados[k], nivel = e[k] === undefined ? 1 : e[k] | 0, p = perfil(pecas[k], nivel);
      if (!nivel) return;
      var comp = L.comp + p.extraComp * esc, N = 24, sel = opcoes.destaque === k;
      for (var i = 0; i < N; i++) {
        var u0 = -1 + 2 * i / N, u1 = -1 + 2 * (i + 1) / N, um = (u0 + u1) / 2;
        var filas = fileirasEm(p, um), fundo = (filas * p.prof + (p.vao ? p.vao + 1 : 0)) * esc, rec = p.recuo * esc;
        var d0 = rec - Math.min(5.5, dobra(p, u0)) * esc, d1 = rec - Math.min(5.5, dobra(p, u1)) * esc;
        var a = [L.ox + L.ux * u0 * comp / 2 + L.nx * d0, L.oy + L.uy * u0 * comp / 2 + L.ny * d0];
        var b = [L.ox + L.ux * u1 * comp / 2 + L.nx * d1, L.oy + L.uy * u1 * comp / 2 + L.ny * d1];
        var b2 = [b[0] + L.nx * fundo, b[1] + L.ny * fundo], a2 = [a[0] + L.nx * fundo, a[1] + L.ny * fundo];
        ctx.fillStyle = (Math.floor(i / 3) % 2) ? c2 : c1;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(a2[0], a2[1]); ctx.closePath(); ctx.fill();
        // linhas dos degraus
        ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
        for (var r = 3; r < filas; r += 3) { var dd = r * p.prof * esc; ctx.beginPath(); ctx.moveTo(a[0] + L.nx * dd, a[1] + L.ny * dd); ctx.lineTo(b[0] + L.nx * dd, b[1] + L.ny * dd); ctx.stroke(); }
        if (p.vao) { var dv = Math.round(filas * 0.55) * p.prof * esc; ctx.strokeStyle = p.camarote ? 'rgba(125,211,252,.95)' : 'rgba(0,0,0,.6)'; ctx.lineWidth = Math.max(2, p.vao * esc);
          ctx.beginPath(); ctx.moveTo(a[0] + L.nx * dv, a[1] + L.ny * dv); ctx.lineTo(b[0] + L.nx * dv, b[1] + L.ny * dv); ctx.stroke(); }
        else if (p.camarote) { var dc = Math.round(filas * 0.5) * p.prof * esc; ctx.strokeStyle = 'rgba(125,211,252,.95)'; ctx.lineWidth = Math.max(2, esc * 1.2);
          ctx.beginPath(); ctx.moveTo(a[0] + L.nx * dc, a[1] + L.ny * dc); ctx.lineTo(b[0] + L.nx * dc, b[1] + L.ny * dc); ctx.stroke(); }
      }
      if (p.arco) { ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = Math.max(2, esc * 1.4); var fundoA = p.fileiras * p.prof * esc * 0.6;
        ctx.beginPath(); ctx.moveTo(L.ox - L.ux * comp / 2 + L.nx * fundoA, L.oy - L.uy * comp / 2 + L.ny * fundoA); ctx.lineTo(L.ox + L.ux * comp / 2 + L.nx * fundoA, L.oy + L.uy * comp / 2 + L.ny * fundoA); ctx.stroke(); }
      if (sel) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; var fd = (p.fileiras * p.prof + 2) * esc;
        ctx.strokeRect(Math.min(L.ox - L.ux * comp / 2, L.ox + L.ux * comp / 2 + L.nx * fd) - 2, Math.min(L.oy - L.uy * comp / 2, L.oy + L.uy * comp / 2 + L.ny * fd) - 2,
                       Math.abs(L.ux * comp) + Math.abs(L.nx * fd) + 4, Math.abs(L.uy * comp) + Math.abs(L.ny * fd) + 4); }
      // nome do lado
      ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(9 * esc / 1.2 + 6) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var fl = (p.fileiras * p.prof * 0.5) * esc;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineJoin = 'round';
      var nomeLado = k.charAt(0).toUpperCase() + k.slice(1);
      ctx.strokeText(nomeLado, L.ox + L.nx * fl, L.oy + L.ny * fl); ctx.fillText(nomeLado, L.ox + L.nx * fl, L.oy + L.ny * fl);
    });
    // cantos
    var cantosPos = { ne: [cx + CW / 2 + 7 * esc, cy + CH / 2 + 6.5 * esc, 1, 1], no: [cx + CW / 2 + 7 * esc, cy - CH / 2 - 6.5 * esc, 1, -1],
                      se: [cx - CW / 2 - 7 * esc, cy + CH / 2 + 6.5 * esc, -1, 1], so: [cx - CW / 2 - 7 * esc, cy - CH / 2 - 6.5 * esc, -1, -1] };
    Object.keys(cantosPos).forEach(function (k) {
      var t = cantos[k], P = cantosPos[k], la = CANTOS_LADO[k], niv = Math.min(e[la[0]] === undefined ? 1 : e[la[0]] | 0, e[la[1]] === undefined ? 1 : e[la[1]] | 0);
      var R = (5 + Math.max(1, niv) * 4) * 0.85 * esc;
      if (t === 'reto' && niv) { ctx.fillStyle = c1; ctx.fillRect(P[2] > 0 ? P[0] : P[0] - R, P[3] > 0 ? P[1] : P[1] - R, R, R); }
      else if (t === 'curvo' && niv) {
        ctx.fillStyle = c1; ctx.beginPath(); var a0 = Math.atan2(P[3], P[2]) - Math.PI / 4;
        ctx.moveTo(P[0], P[1]); ctx.arc(P[0], P[1], R, a0, a0 + Math.PI / 2); ctx.closePath(); ctx.fill();
      } else if (t === 'torre') { ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.arc(P[0] + P[2] * R * 0.5, P[1] + P[3] * R * 0.5, 3 * esc, 0, Math.PI * 2); ctx.fill(); }
      else if (t === 'placar') { ctx.fillStyle = '#111827'; ctx.fillRect(P[0] + P[2] * R * 0.3 - 6 * esc, P[1] + P[3] * R * 0.3 - 3 * esc, 12 * esc, 6 * esc);
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.strokeRect(P[0] + P[2] * R * 0.3 - 6 * esc, P[1] + P[3] * R * 0.3 - 3 * esc, 12 * esc, 6 * esc); }
      if (opcoes.destaque === k) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.strokeRect(P[0] + Math.min(0, P[2] * R) - 2, P[1] + Math.min(0, P[3] * R) - 2, R + 4, R + 4); }
    });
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
           desenharMapa: desenharMapa, miniatura: miniatura, miniaturaCanto: miniaturaCanto };
});
