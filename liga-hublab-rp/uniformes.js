/*
 * Liga HubLab RP — padrões de camisa e paleta de cores do uniforme.
 * Um lugar só pros desenhos: o painel (prévia em 2D, com miniatura de cada modelo) e o jogo 3D
 * (textura do boneco simples e pintura do boneco animado) usam a mesma lista.
 * Código original deste projeto (sem arte de terceiros). Funciona no navegador e no Node (testes).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaUniformes = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // cada padrão: nome, desenho 2D (dentro de uma caixa x, y, l, a, já recortada) e a regra da pintura 3D
  // (no 3D, p é a posição no corpo em metros: p.x = lado, de -0,3 a 0,3 no tronco; p.y = altura, tronco de 1,0 a 1,5)
  var PADROES = [
    { id: 'lisa', nome: 'Lisa', d2: function () {}, glsl: 'if (p.y > 1.49) c = uC2;' },
    { id: 'listras', nome: 'Listras', d2: function (x, X, Y, L, A) { var n = 7, w = L / n; for (var i = 1; i < n; i += 2) x.fillRect(X + i * w, Y, w, A); },
      glsl: 'if (fract((p.x + 2.0) * 9.0) < 0.42) c = uC2;' },
    { id: 'listrasFinas', nome: 'Listras finas', d2: function (x, X, Y, L, A) { var w = L / 16; for (var i = 1; i < 16; i += 2) x.fillRect(X + i * w + w * 0.3, Y, w * 0.4, A); },
      glsl: 'if (fract((p.x + 2.0) * 18.0) < 0.28) c = uC2;' },
    { id: 'listrasLargas', nome: 'Listras largas', d2: function (x, X, Y, L, A) { var w = L / 4; x.fillRect(X + w, Y, w, A); x.fillRect(X + w * 3, Y, w, A); },
      glsl: 'if (fract((p.x + 2.0) * 4.5) < 0.5) c = uC2;' },
    { id: 'aros', nome: 'Aros', d2: function (x, X, Y, L, A) { for (var k = 0; k < 5; k++) x.fillRect(X, Y + A * (0.18 + k * 0.18), L, A * 0.08); },
      glsl: 'if (fract(p.y * 7.0) < 0.38) c = uC2;' },
    { id: 'arosFinos', nome: 'Aros finos', d2: function (x, X, Y, L, A) { for (var k = 0; k < 11; k++) x.fillRect(X, Y + A * (0.12 + k * 0.08), L, A * 0.025); },
      glsl: 'if (fract(p.y * 14.0) < 0.26) c = uC2;' },
    { id: 'faixa', nome: 'Faixa diagonal', d2: function (x, X, Y, L, A) { x.save(); x.translate(X + L / 2, Y + A / 2); x.rotate(-0.55); x.fillRect(-L, -A * 0.09, L * 2, A * 0.18); x.restore(); },
      glsl: 'if (abs(p.x + (p.y - 1.22) * 0.9) < 0.055) c = uC2;' },
    { id: 'faixaPeito', nome: 'Faixa no peito', d2: function (x, X, Y, L, A) { x.fillRect(X, Y + A * 0.34, L, A * 0.14); },
      glsl: 'if (p.y > 1.25 && p.y < 1.33) c = uC2;' },
    { id: 'faixaCentral', nome: 'Faixa no meio', d2: function (x, X, Y, L, A) { x.fillRect(X + L * 0.42, Y, L * 0.16, A); },
      glsl: 'if (abs(p.x) < 0.065) c = uC2;' },
    { id: 'metade', nome: 'Metade', d2: function (x, X, Y, L, A) { x.fillRect(X + L / 2, Y, L / 2, A); },
      glsl: 'if (p.x > 0.0) c = uC2;' },
    { id: 'quartos', nome: 'Quartos', d2: function (x, X, Y, L, A) { x.fillRect(X + L / 2, Y, L / 2, A * 0.45); x.fillRect(X, Y + A * 0.45, L / 2, A * 0.55); },
      glsl: 'if ((p.x > 0.0) != (p.y > 1.26)) c = uC2;' },
    { id: 'xadrez', nome: 'Xadrez', d2: function (x, X, Y, L, A) { var n = 8, w = L / n, hh = A / 10; for (var i = 0; i < n; i++) for (var j = 0; j < 10; j++) if ((i + j) % 2) x.fillRect(X + i * w, Y + j * hh, w, hh); },
      glsl: 'if (mod(floor((p.x + 2.0) * 11.0) + floor(p.y * 11.0), 2.0) > 0.5) c = uC2;' },
    { id: 'degrade', nome: 'Degradê', d2: function (x, X, Y, L, A, c1, c2) { var g = x.createLinearGradient(0, Y, 0, Y + A); g.addColorStop(0, c2); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(X, Y, L, A); },
      glsl: 'c = mix(c, uC2, clamp((p.y - 1.0) / 0.5, 0.0, 1.0));' },
    { id: 'vPeito', nome: 'V no peito', d2: function (x, X, Y, L, A) { x.beginPath(); x.moveTo(X, Y + A * 0.06); x.lineTo(X + L / 2, Y + A * 0.42); x.lineTo(X + L, Y + A * 0.06); x.lineTo(X + L, Y + A * 0.2); x.lineTo(X + L / 2, Y + A * 0.56); x.lineTo(X, Y + A * 0.2); x.closePath(); x.fill(); },
      glsl: 'if (abs(p.y - (1.42 - abs(p.x) * 0.9)) < 0.045) c = uC2;' },
    { id: 'ombros', nome: 'Ombros e mangas', d2: function (x, X, Y, L, A) { x.fillRect(X, Y, L, A * 0.16); x.fillRect(X, Y, L * 0.22, A * 0.4); x.fillRect(X + L * 0.78, Y, L * 0.22, A * 0.4); },
      glsl: 'if (p.y > 1.4 || abs(p.x) > 0.3) c = uC2;' },
    { id: 'laterais', nome: 'Faixas do lado', d2: function (x, X, Y, L, A) { x.fillRect(X + L * 0.2, Y + A * 0.28, L * 0.08, A); x.fillRect(X + L * 0.72, Y + A * 0.28, L * 0.08, A); },
      glsl: 'if (abs(p.x) > 0.19 && abs(p.x) < 0.29 && p.y < 1.4) c = uC2;' },
    { id: 'pinceladas', nome: 'Riscos', d2: function (x, X, Y, L, A) { x.save(); x.translate(X, Y); for (var k = 0; k < 9; k++) { x.save(); x.translate(L * (k / 8), A * 0.1); x.rotate(0.35); x.fillRect(0, 0, L * 0.03, A * 1.2); x.restore(); } x.restore(); },
      glsl: 'if (fract((p.x + p.y * 0.35 + 2.0) * 12.0) < 0.2) c = uC2;' },
    { id: 'gola', nome: 'Gola e punho', d2: function (x, X, Y, L, A) { x.fillRect(X, Y + A * 0.28, L * 0.2, A * 0.1); x.fillRect(X + L * 0.8, Y + A * 0.28, L * 0.2, A * 0.1); },
      glsl: 'if (p.y > 1.45) c = uC2;' },
    { id: 'cruz', nome: 'Cruz', d2: function (x, X, Y, L, A) { x.fillRect(X + L * 0.42, Y, L * 0.16, A); x.fillRect(X, Y + A * 0.3, L, A * 0.14); },
      glsl: 'if (abs(p.x) < 0.06 || (p.y > 1.26 && p.y < 1.33)) c = uC2;' },
    { id: 'diagonalDupla', nome: 'Duas faixas', d2: function (x, X, Y, L, A) { x.save(); x.translate(X + L / 2, Y + A / 2); x.rotate(-0.55); x.fillRect(-L, -A * 0.16, L * 2, A * 0.07); x.fillRect(-L, A * 0.06, L * 2, A * 0.07); x.restore(); },
      glsl: 'float dd = p.x + (p.y - 1.22) * 0.9; if (abs(dd - 0.06) < 0.03 || abs(dd + 0.06) < 0.03) c = uC2;' }
  ];
  var POR_ID = {}; PADROES.forEach(function (p) { POR_ID[p.id] = p; });

  // paleta pronta (dá também pra escolher qualquer cor no seletor)
  var PALETA = [
    ['Branco', '#ffffff'], ['Preto', '#111111'], ['Cinza', '#8b8f98'], ['Grafite', '#3f4650'], ['Vermelho', '#d11a2a'], ['Vinho', '#7a1630'],
    ['Laranja', '#f57c00'], ['Amarelo', '#ffd400'], ['Dourado', '#c9a227'], ['Verde', '#119c45'], ['Verde-limão', '#9be22d'], ['Verde-escuro', '#0f5132'],
    ['Azul', '#1d4ed8'], ['Azul-celeste', '#5ab4f0'], ['Azul-marinho', '#0b1f4d'], ['Turquesa', '#14b8a6'], ['Roxo', '#6d28d9'], ['Lilás', '#b794f4'],
    ['Rosa', '#ec4899'], ['Marrom', '#6b3e1e'], ['Bege', '#e8d8b5'], ['Grená', '#8b1e2d'], ['Prata', '#c7ccd4'], ['Coral', '#ff6f61']
  ];

  function existe(id) { return !!POR_ID[id]; }
  function padrao(id) { return POR_ID[id] || POR_ID.lisa; }
  // pinta o padrão numa caixa já recortada (fundo c1, detalhes c2)
  function pintar2D(ctx, X, Y, L, A, id, c1, c2) {
    ctx.fillStyle = c1; ctx.fillRect(X, Y, L, A);
    ctx.fillStyle = c2; padrao(id).d2(ctx, X, Y, L, A, c1, c2);
  }
  function glsl(id) { return padrao(id).glsl; }

  // miniatura de uma camisa (pra escolher o modelo pela imagem, não pelo nome)
  function miniatura(ctx, w, h, id, c1, c2) {
    ctx.clearRect(0, 0, w, h);
    var l = w * 0.86, a = h * 0.86, x = (w - l) / 2, y = (h - a) / 2;
    ctx.save(); contorno(ctx, x, y, l, a); ctx.clip(); pintar2D(ctx, x, y, l, a, id, c1, c2); ctx.restore();
    ctx.save(); contorno(ctx, x, y, l, a); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = Math.max(1.5, w / 40); ctx.stroke(); ctx.restore();
  }
  function contorno(ctx, x, y, l, a) {
    ctx.beginPath();
    ctx.moveTo(x + l * 0.34, y); ctx.quadraticCurveTo(x + l * 0.5, y + a * 0.1, x + l * 0.66, y);
    ctx.lineTo(x + l * 0.88, y + a * 0.06); ctx.lineTo(x + l, y + a * 0.3); ctx.lineTo(x + l * 0.86, y + a * 0.38); ctx.lineTo(x + l * 0.8, y + a * 0.28);
    ctx.lineTo(x + l * 0.8, y + a); ctx.lineTo(x + l * 0.2, y + a); ctx.lineTo(x + l * 0.2, y + a * 0.28); ctx.lineTo(x + l * 0.14, y + a * 0.38);
    ctx.lineTo(x, y + a * 0.3); ctx.lineTo(x + l * 0.12, y + a * 0.06); ctx.closePath();
  }

  return { PADROES: PADROES.map(function (p) { return p.id; }), NOMES: PADROES.reduce(function (o, p) { o[p.id] = p.nome; return o; }, {}),
           PALETA: PALETA, existe: existe, pintar2D: pintar2D, glsl: glsl, miniatura: miniatura, contorno: contorno };
});
