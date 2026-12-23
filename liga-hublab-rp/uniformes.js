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

  // padrão desenhado por uma regra: na prévia, a caixa vira uma grade (x de -0,3 a 0,3; y de 1,5 em cima a 1,0 embaixo)
  function fr(v) { return v - Math.floor(v); }
  function cl(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function regra(id, nome, f, g) {
    return { id: id, nome: nome, glsl: g, d2: function (x, X, Y, L, A) {
      var n = Math.max(32, Math.min(150, Math.round(Math.max(L, A) / 1.4))), w = L / n, h = A / n;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        if (f(-0.3 + 0.6 * (i + 0.5) / n, 1.5 - 0.5 * (j + 0.5) / n)) x.fillRect(X + i * w, Y + j * h, w + 0.6, h + 0.6);
      }
    } };
  }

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
      glsl: 'float dd = p.x + (p.y - 1.22) * 0.9; if (abs(dd - 0.06) < 0.03 || abs(dd + 0.06) < 0.03) c = uC2;' },
    // padrões novos: a mesma regra em JS (prévia 2D) e em GLSL (3D), pra o desenho bater nos dois
    regra('losangos', 'Losangos', function (x, y) { return Math.abs(fr((x + 2) * 4) - 0.5) + Math.abs(fr(y * 5) - 0.5) < 0.3; },
      'if (abs(fract((p.x + 2.0) * 4.0) - 0.5) + abs(fract(p.y * 5.0) - 0.5) < 0.3) c = uC2;'),
    regra('bolinhas', 'Bolinhas', function (x, y) { var a = fr((x + 2) * 10) - 0.5, b = fr(y * 10) - 0.5; return a * a + b * b < 0.0625; },
      'vec2 bq = vec2(fract((p.x + 2.0) * 10.0) - 0.5, fract(p.y * 10.0) - 0.5); if (dot(bq, bq) < 0.0625) c = uC2;'),
    regra('zigueZague', 'Zigue-zague', function (x, y) { return fr(y * 5 + Math.abs(fr((x + 2) * 6) - 0.5) * 0.8) < 0.3; },
      'if (fract(p.y * 5.0 + abs(fract((p.x + 2.0) * 6.0) - 0.5) * 0.8) < 0.3) c = uC2;'),
    regra('chevrons', 'Setas', function (x, y) { return fr(y * 5 + Math.abs(x) * 4) < 0.3; },
      'if (fract(p.y * 5.0 + abs(p.x) * 4.0) < 0.3) c = uC2;'),
    regra('faixaDupla', 'Duas faixas no peito', function (x, y) { return (y > 1.22 && y < 1.26) || (y > 1.3 && y < 1.34); },
      'if ((p.y > 1.22 && p.y < 1.26) || (p.y > 1.3 && p.y < 1.34)) c = uC2;'),
    regra('duasVerticais', 'Duas faixas em pé', function (x) { return Math.abs(Math.abs(x) - 0.09) < 0.03; },
      'if (abs(abs(p.x) - 0.09) < 0.03) c = uC2;'),
    regra('faixaInvertida', 'Faixa invertida', function (x, y) { return Math.abs(x - (y - 1.22) * 0.9) < 0.055; },
      'if (abs(p.x - (p.y - 1.22) * 0.9) < 0.055) c = uC2;'),
    regra('ondas', 'Ondas', function (x, y) { return fr(y * 7 + Math.sin((x + 2) * 20) * 0.12) < 0.38; },
      'if (fract(p.y * 7.0 + sin((p.x + 2.0) * 20.0) * 0.12) < 0.38) c = uC2;'),
    regra('camuflado', 'Camuflado', function (x, y) { return Math.sin(x * 23 + Math.sin(y * 17) * 2) + Math.sin(y * 19 + x * 7) * 0.8 > 0.6; },
      'if (sin(p.x * 23.0 + sin(p.y * 17.0) * 2.0) + sin(p.y * 19.0 + p.x * 7.0) * 0.8 > 0.6) c = uC2;'),
    regra('pixel', 'Pixels', function (x, y) { return (Math.floor((x + 2) * 25) * 7 + Math.floor(y * 25) * 13) % 5 < 1.5; },
      'if (mod(floor((p.x + 2.0) * 25.0) * 7.0 + floor(p.y * 25.0) * 13.0, 5.0) < 1.5) c = uC2;'),
    regra('barra', 'Barra embaixo', function (x, y) { return y < 1.12; }, 'if (p.y < 1.12) c = uC2;'),
    regra('metadeCima', 'Metade de cima', function (x, y) { return y > 1.25; }, 'if (p.y > 1.25) c = uC2;'),
    regra('listrasSomem', 'Listras que somem', function (x, y) { return fr((x + 2) * 9) < 0.42 * cl((y - 1) / 0.5); },
      'if (fract((p.x + 2.0) * 9.0) < 0.42 * clamp((p.y - 1.0) / 0.5, 0.0, 1.0)) c = uC2;'),
    regra('xadrezGrande', 'Xadrez grande', function (x, y) { return (Math.floor((x + 2) * 5) + Math.floor(y * 5)) % 2 > 0.5; },
      'if (mod(floor((p.x + 2.0) * 5.0) + floor(p.y * 5.0), 2.0) > 0.5) c = uC2;'),
    regra('raios', 'Raios de sol', function (x, y) { return fr(Math.atan2(y - 1.38, x) * 12 / 6.2832 + 2) < 0.5; },
      'if (fract(atan(p.y - 1.38, p.x) * 12.0 / 6.2832 + 2.0) < 0.5) c = uC2;'),
    regra('tresListras', 'Três listras no peito', function (x, y) { return Math.abs(x) < 0.18 && y > 1.15 && fr(x * 10 + 2) < 0.5; },
      'if (abs(p.x) < 0.18 && p.y > 1.15 && fract(p.x * 10.0 + 2.0) < 0.5) c = uC2;'),
    regra('lateralLarga', 'Lados de outra cor', function (x) { return Math.abs(x) > 0.15; }, 'if (abs(p.x) > 0.15) c = uC2;'),
    // 23/12: mais modelos
    regra('golaLarga', 'Gola larga', function (x, y) { return y > 1.42; }, 'if (p.y > 1.42) c = uC2;'),
    regra('metadeDiagonal', 'Metade na diagonal', function (x, y) { return x > (y - 1.25) * 0.9; }, 'if (p.x > (p.y - 1.25) * 0.9) c = uC2;'),
    regra('listrasDiagonais', 'Listras na diagonal', function (x, y) { return fr((x + y * 0.8 + 2) * 8) < 0.4; },
      'if (fract((p.x + p.y * 0.8 + 2.0) * 8.0) < 0.4) c = uC2;'),
    regra('arosLargos', 'Aros largos', function (x, y) { return fr(y * 3.5) < 0.5; }, 'if (fract(p.y * 3.5) < 0.5) c = uC2;'),
    regra('peitoral', 'Peito de outra cor', function (x, y) { return y > 1.28 && Math.abs(x) < 0.2; }, 'if (p.y > 1.28 && abs(p.x) < 0.2) c = uC2;'),
    regra('tresFaixasLado', 'Três faixas do lado', function (x, y) { return Math.abs(x) > 0.2 && fr(Math.abs(x) * 40) < 0.45; },
      'if (abs(p.x) > 0.2 && fract(abs(p.x) * 40.0) < 0.45) c = uC2;'),
    regra('gradeFina', 'Grade fina', function (x, y) { return fr((x + 2) * 12) < 0.12 || fr(y * 12) < 0.12; },
      'if (fract((p.x + 2.0) * 12.0) < 0.12 || fract(p.y * 12.0) < 0.12) c = uC2;'),
    regra('listraUnica', 'Uma listra do lado', function (x) { return Math.abs(x - 0.12) < 0.04; }, 'if (abs(p.x - 0.12) < 0.04) c = uC2;'),
    regra('listrasOnduladas', 'Listras onduladas', function (x, y) { return fr((x + Math.sin(y * 14) * 0.03 + 2) * 8) < 0.4; },
      'if (fract((p.x + sin(p.y * 14.0) * 0.03 + 2.0) * 8.0) < 0.4) c = uC2;'),
    regra('pontas', 'Pontas', function (x, y) { return fr(y * 6 - Math.abs(fr((x + 2) * 6) - 0.5)) < 0.35; },
      'if (fract(p.y * 6.0 - abs(fract((p.x + 2.0) * 6.0) - 0.5)) < 0.35) c = uC2;'),
    regra('faixaBaixa', 'Faixa na barriga', function (x, y) { return y > 1.1 && y < 1.18; }, 'if (p.y > 1.1 && p.y < 1.18) c = uC2;'),
    regra('ombroUnico', 'Um ombro de outra cor', function (x, y) { return y > 1.36 && x < -0.05; }, 'if (p.y > 1.36 && p.x < -0.05) c = uC2;'),
    regra('mosaico', 'Mosaico', function (x, y) { return fr(Math.sin(Math.floor((x + 2) * 9) * 12.9 + Math.floor(y * 9) * 78.2) * 437.5) < 0.35; },
      'if (fract(sin(floor((p.x + 2.0) * 9.0) * 12.9 + floor(p.y * 9.0) * 78.2) * 437.5) < 0.35) c = uC2;'),
    regra('faixaCurva', 'Faixa curva', function (x, y) { return Math.abs(y - 1.3 + x * x * 2) < 0.04; }, 'if (abs(p.y - 1.3 + p.x * p.x * 2.0) < 0.04) c = uC2;')
  ];

  // uniformes prontos (modelo + cores): um toque e o time já sai vestido, depois dá pra mexer em cada parte.
  // Combinações de cor genéricas, sem nome nem marca de clube nenhum.
  var PRONTOS = [
    ['Clássico preto e branco', 'listras', '#111111', '#ffffff', '#ffffff', '#111111', '#111111', 'redonda'],
    ['Alvinegro liso', 'lisa', '#ffffff', '#111111', '#111111', '#111111', '#ffffff', 'v'],
    ['Tricolor de faixa', 'faixa', '#ffffff', '#d11a2a', '#111111', '#111111', '#ffffff', 'redonda'],
    ['Rubro-negro aros', 'aros', '#d11a2a', '#111111', '#ffffff', '#111111', '#d11a2a', 'redonda'],
    ['Celeste e branco', 'listrasLargas', '#5ab4f0', '#ffffff', '#111111', '#111111', '#ffffff', 'v'],
    ['Verde e branco', 'arosFinos', '#119c45', '#ffffff', '#ffffff', '#ffffff', '#119c45', 'redonda'],
    ['Azul royal', 'ombros', '#1d4ed8', '#ffffff', '#ffffff', '#ffffff', '#1d4ed8', 'v'],
    ['Grená com faixa', 'faixaPeito', '#8b1e2d', '#c9a227', '#c9a227', '#ffffff', '#8b1e2d', 'redonda'],
    ['Laranja moderno', 'degrade', '#f57c00', '#ffd400', '#111111', '#111111', '#f57c00', 'v'],
    ['Amarelo e azul', 'laterais', '#ffd400', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#ffffff', 'redonda'],
    ['Vinho e azul', 'metade', '#7a1630', '#0b1f4d', '#ffffff', '#ffffff', '#7a1630', 'redonda'],
    ['Branco com V', 'vPeito', '#ffffff', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#ffffff', 'v'],
    ['Xadrez vermelho', 'xadrez', '#ffffff', '#d11a2a', '#d11a2a', '#ffffff', '#ffffff', 'redonda'],
    ['Marinho e dourado', 'faixaCentral', '#0b1f4d', '#c9a227', '#c9a227', '#0b1f4d', '#0b1f4d', 'v'],
    ['Roxo de raios', 'raios', '#6d28d9', '#b794f4', '#ffffff', '#111111', '#6d28d9', 'redonda'],
    ['Grafite e limão', 'pontas', '#3f4650', '#9be22d', '#9be22d', '#3f4650', '#3f4650', 'v'],
    ['Turquesa ondas', 'ondas', '#14b8a6', '#ffffff', '#ffffff', '#0b1f4d', '#14b8a6', 'redonda'],
    ['Preto camuflado', 'camuflado', '#111111', '#3f4650', '#9be22d', '#111111', '#111111', 'redonda'],
    ['Branco e verde diagonal', 'metadeDiagonal', '#ffffff', '#119c45', '#119c45', '#119c45', '#ffffff', 'v'],
    ['Vermelho peito branco', 'peitoral', '#d11a2a', '#ffffff', '#ffffff', '#ffffff', '#d11a2a', 'redonda'],
    ['Azul celeste retrô', 'golaLarga', '#5ab4f0', '#ffffff', '#ffffff', '#0b1f4d', '#5ab4f0', 'redonda'],
    ['Listras diagonais', 'listrasDiagonais', '#1d4ed8', '#ffd400', '#ffd400', '#1d4ed8', '#1d4ed8', 'v'],
    ['Rosa e preto', 'tresFaixasLado', '#ec4899', '#111111', '#111111', '#111111', '#ec4899', 'v'],
    ['Coral moderno', 'faixaCurva', '#ff6f61', '#ffffff', '#ffffff', '#0b1f4d', '#ff6f61', 'redonda'],
    ['Prata e marinho', 'gradeFina', '#c7ccd4', '#0b1f4d', '#0b1f4d', '#0b1f4d', '#c7ccd4', 'redonda'],
    ['Verde-escuro e dourado', 'quartos', '#0f5132', '#c9a227', '#c9a227', '#0f5132', '#0f5132', 'v'],
    ['Preto e laranja', 'listraUnica', '#111111', '#f57c00', '#f57c00', '#111111', '#111111', 'v'],
    ['Branco mosaico', 'mosaico', '#ffffff', '#5ab4f0', '#5ab4f0', '#ffffff', '#ffffff', 'redonda'],
    ['Amarelo de faixa baixa', 'faixaBaixa', '#ffd400', '#119c45', '#119c45', '#119c45', '#ffd400', 'redonda'],
    ['Bege retrô', 'arosLargos', '#e8d8b5', '#6b3e1e', '#6b3e1e', '#6b3e1e', '#e8d8b5', 'redonda'],
    ['Azul e vermelho listrado', 'listrasOnduladas', '#1d4ed8', '#d11a2a', '#ffffff', '#1d4ed8', '#1d4ed8', 'v'],
    ['Lilás de ombro', 'ombroUnico', '#b794f4', '#6d28d9', '#6d28d9', '#ffffff', '#b794f4', 'v']
  ].map(function (k, i) { return { id: 'pronto' + (i + 1), nome: k[0], modelo: k[1], primaria: k[2], secundaria: k[3], detalhe: k[4], calcao: k[5], meiao: k[6], gola: k[7] }; });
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
           PRONTOS: PRONTOS, PALETA: PALETA, existe: existe, pintar2D: pintar2D, glsl: glsl, miniatura: miniatura, contorno: contorno };
});
