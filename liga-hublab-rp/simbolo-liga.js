// Símbolo da Liga HubLab RP (escolhido pelo Everton em 07/12):
//  - selo redondo = símbolo principal (topo das páginas, placa de LED da liga, artes do jogo)
//  - monograma HL = peças pequenas (ícone da aba, placar da TV, telão, backdrop da entrevista)
// E os ícones de lance que aparecem na frente do nome do jogador: bola (gol), chuteira (assistência), cartão.
// Desenho nosso, só com caminhos do canvas. Funciona no navegador e no Node (pra gerar os PNG).
(function (raiz) {
  'use strict';
  var ROXO = '#7c3aed', AMAR = '#fbbf24', ESC = '#0f172a', BRANCO = '#f8fafc';
  var FONTE = 'system-ui, "DejaVu Sans", Arial, sans-serif';

  function bola(x, cx, cy, r) {
    x.save();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    x.lineWidth = Math.max(1, r * 0.08); x.strokeStyle = '#111111'; x.stroke();
    x.fillStyle = '#111111';
    function pent(px, py, rr, rot) { x.beginPath(); for (var i = 0; i < 5; i++) { var a = rot + i * 2 * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](px + Math.cos(a) * rr, py + Math.sin(a) * rr); } x.closePath(); x.fill(); }
    pent(cx, cy, r * 0.36, -Math.PI / 2);
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
    for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5; pent(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92, r * 0.3, a + Math.PI); }
    x.restore();
  }
  function estrela(x, cx, cy, r, cor) {
    x.fillStyle = cor; x.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fill();
  }
  function textoEmArco(x, s, cx, cy, raio, cor, px, baixo) {
    x.save(); x.font = 'bold ' + px + 'px ' + FONTE; x.fillStyle = cor; x.textAlign = 'center'; x.textBaseline = 'middle';
    var letras = s.split(''), ws = letras.map(function (ch) { return x.measureText(ch).width / raio; }), tot = ws.reduce(function (p, q) { return p + q; }, 0);
    var th = baixo ? Math.PI / 2 + tot / 2 : -Math.PI / 2 - tot / 2;
    letras.forEach(function (ch, i) {
      var m = th + (baixo ? -ws[i] / 2 : ws[i] / 2);
      x.save(); x.translate(cx + Math.cos(m) * raio, cy + Math.sin(m) * raio); x.rotate(baixo ? m - Math.PI / 2 : m + Math.PI / 2); x.fillText(ch, 0, 0); x.restore();
      th += baixo ? -ws[i] : ws[i];
    });
    x.restore();
  }

  // selo redondo: centro (cx, cy) e raio R; hc = alto contraste (preto e amarelo)
  function selo(x, cx, cy, R, hc) {
    var k = R / 180;
    x.save();
    x.fillStyle = hc ? '#ffd60a' : AMAR; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
    x.fillStyle = hc ? '#000000' : ESC; x.beginPath(); x.arc(cx, cy, 168 * k, 0, Math.PI * 2); x.fill();
    x.fillStyle = hc ? '#000000' : ROXO; x.beginPath(); x.arc(cx, cy, 112 * k, 0, Math.PI * 2); x.fill();
    if (hc) { x.strokeStyle = '#ffd60a'; x.lineWidth = 4 * k; x.stroke(); }
    if (R >= 28) {
      textoEmArco(x, 'LIGA HUBLAB RP', cx, cy, 140 * k, hc ? '#ffffff' : BRANCO, 32 * k, false);
      textoEmArco(x, 'O CAMPEONATO DO RP', cx, cy, 140 * k, hc ? '#ffd60a' : AMAR, 20 * k, true);
      estrela(x, cx - 138 * k, cy + 4 * k, 10 * k, hc ? '#ffd60a' : AMAR); estrela(x, cx + 138 * k, cy + 4 * k, 10 * k, hc ? '#ffd60a' : AMAR);
    }
    bola(x, cx, cy, 74 * k);
    x.restore();
  }

  // monograma HL num retângulo (x0, y0, w, h); o desenho original é 300 x 210
  function hl(x, x0, y0, w, h, hc) {
    var k = Math.min(w / 300, h / 210), ox = x0 + (w - 300 * k) / 2, oy = y0 + (h - 210 * k) / 2;
    x.save();
    x.fillStyle = hc ? '#000000' : ROXO; x.beginPath();
    if (x.roundRect) x.roundRect(ox, oy, 300 * k, 210 * k, 40 * k); else x.rect(ox, oy, 300 * k, 210 * k);
    x.fill();
    if (hc) { x.strokeStyle = '#ffd60a'; x.lineWidth = 6 * k; x.stroke(); }
    x.font = 'bold ' + (170 * k) + 'px ' + FONTE; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = hc ? '#ffffff' : BRANCO; x.fillText('H', ox + 90 * k, oy + 165 * k);
    x.fillStyle = hc ? '#ffd60a' : AMAR; x.fillText('L', ox + 208 * k, oy + 165 * k);
    bola(x, ox + 274 * k, oy + 30 * k, 30 * k);
    x.restore();
  }

  // ícones de lance (tam = altura em px), desenhados a partir do canto esquerdo (x0) e centro vertical (cy); devolve a largura usada
  function iconeLance(x, tipo, x0, cy, tam) {
    x.save();
    if (tipo === 'gol') { bola(x, x0 + tam / 2, cy, tam * 0.46); x.restore(); return tam; }
    if (tipo === 'amarelo' || tipo === 'vermelho') {
      var cw = tam * 0.62, ch = tam * 0.9;
      x.translate(x0 + cw / 2 + tam * 0.08, cy); x.rotate(0.14);
      x.fillStyle = tipo === 'amarelo' ? '#facc15' : '#dc2626';
      x.fillRect(-cw / 2, -ch / 2, cw, ch);
      x.lineWidth = Math.max(1, tam * 0.06); x.strokeStyle = '#000000'; x.strokeRect(-cw / 2, -ch / 2, cw, ch);
      x.restore(); return cw + tam * 0.24;
    }
    if (tipo === 'assist') {
      // chuteira de perfil: cano, peito do pé, bico e as travas
      var s = tam / 100, bx = x0, by = cy - 50 * s;
      x.translate(bx, by); x.scale(s, s);
      x.fillStyle = '#f8fafc'; x.strokeStyle = '#000000'; x.lineWidth = 6;
      x.beginPath();
      x.moveTo(10, 20); x.lineTo(42, 20); x.lineTo(46, 46);
      x.quadraticCurveTo(70, 50, 92, 62); x.quadraticCurveTo(102, 70, 96, 78);
      x.lineTo(8, 78); x.quadraticCurveTo(2, 50, 10, 20); x.closePath();
      x.fill(); x.stroke();
      x.fillStyle = '#22c55e'; x.beginPath(); x.moveTo(20, 54); x.quadraticCurveTo(50, 46, 84, 64); x.lineTo(80, 70); x.quadraticCurveTo(50, 56, 22, 64); x.closePath(); x.fill();
      x.fillStyle = '#000000'; [16, 34, 62, 82].forEach(function (tx) { x.fillRect(tx, 78, 8, 12); });
      x.restore(); return tam * 1.05;
    }
    x.restore(); return 0;
  }

  // lista de ícones a partir das marcas de um jogador {gols, assist, amar, verm}
  function iconesDe(m) {
    var r = [];
    if (!m) return r;
    if (m.verm) r.push('vermelho'); else if (m.amar) r.push('amarelo');
    // até 2 gols, uma bola por gol; 3 ou mais, uma bola e o número (×3, ×4...)
    if ((m.gols || 0) > 2) r.push('gol', '\u00d7' + m.gols);
    else for (var i = 0; i < (m.gols || 0); i++) r.push('gol');
    for (var a = 0; a < Math.min(m.assist || 0, 2); a++) r.push('assist');
    return r;
  }

  // imagem pronta (data URL) pra usar em <img> e no ícone da aba
  var cache = {};
  function url(tipo, tam, hc) {
    var chave = tipo + tam + (hc ? 'h' : '');
    if (cache[chave]) return cache[chave];
    if (typeof document === 'undefined') return '';
    var cv = document.createElement('canvas'); cv.width = tam; cv.height = tipo === 'hl' ? Math.round(tam * 0.7) : tam;
    var x = cv.getContext('2d');
    if (tipo === 'hl') hl(x, 0, 0, cv.width, cv.height, hc); else selo(x, tam / 2, tam / 2, tam / 2 - 1, hc);
    return (cache[chave] = cv.toDataURL('image/png'));
  }

  raiz.LigaSimbolo = { selo: selo, hl: hl, bola: bola, iconeLance: iconeLance, iconesDe: iconesDe, url: url };
})(typeof window !== 'undefined' ? window : globalThis);
