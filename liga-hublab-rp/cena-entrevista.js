/*
 * Liga HubLab RP — a cena da entrevista, desenhada num canvas.
 * Como na beira do campo do Brasileirão: o painel de patrocinadores atrás (o "backdrop" com as marcas repetidas),
 * o jogador parado de frente com a camisa do time e a foto ou o rosto desenhado dele, e o repórter de lado
 * segurando o microfone com a canopla da transmissão. Quem está falando mexe a boca; embaixo vai a tarja com o nome.
 * Navegador: window.LigaCenaEntrevista.desenhar(canvas, dados). Tudo é desenho próprio, sem imagem de terceiros.
 *
 * dados = { jogador: {nome, numero, pos, img, visual}, time: {nome, sigla, cores}, reporter: 'Nome',
 *           patrocinios: [{nome, placa}], quemFala: 'reporter' | 'jogador' | '', legenda: 'texto', t: segundos,
 *           foto: HTMLImageElement já carregada (opcional), contraste: bool }
 */
(function (raiz) {
  'use strict';
  function corTexto(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff';
    var n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
  }
  function rr(x, a, b, w, h, r) {
    x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath();
  }
  function iniciais(n) { return String(n || '?').split(' ').filter(Boolean).slice(0, 2).map(function (p) { return p[0]; }).join('').toUpperCase(); }

  // painel de patrocinadores: as marcas em diagonal, repetidas, como o backdrop de entrevista
  function backdrop(x, W, H, d) {
    var hc = d.contraste, lista = (d.patrocinios && d.patrocinios.length ? d.patrocinios : [{ placa: 'LIGA HUBLAB RP' }])
      .map(function (p) { return String(p.placa || p.nome || '').toUpperCase(); });
    lista.unshift('LIGA HUBLAB RP');
    x.fillStyle = hc ? '#000' : '#f1f5f9'; x.fillRect(0, 0, W, H);
    var cel = W / 4.2, alt = H / 5.2, cores = hc ? ['#fff'] : ['#0f172a', '#b91c1c', '#1d4ed8', '#15803d', '#a16207'];
    var k = 0;
    for (var linha = -1; linha < 7; linha++) {
      for (var col = -1; col < 6; col++) {
        var cx = col * cel + (linha % 2 ? cel / 2 : 0), cy = linha * alt;
        var txt = lista[k % lista.length], cor = cores[k % cores.length]; k++;
        x.save(); x.translate(cx + cel / 2, cy + alt / 2);
        var tam = Math.min(alt * 0.36, cel * 1.5 / Math.max(6, txt.length));
        x.font = '800 ' + tam + 'px system-ui, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = cor; x.globalAlpha = hc ? 1 : 0.85;
        x.fillText(txt, 0, 0, cel * 0.9);
        x.restore();
      }
    }
    // faixa de luz suave (só fora do alto contraste)
    if (!hc) { var g = x.createRadialGradient(W * 0.55, H * 0.4, 10, W * 0.55, H * 0.45, W * 0.7); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(15,23,42,.35)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  }

  // jogador: ombros com a camisa do time e o rosto (foto, rosto desenhado ou iniciais)
  function jogador(x, W, H, d) {
    var j = d.jogador || {}, cor = (d.time && d.time.cores) || { primaria: '#1d4ed8', secundaria: '#ffffff' };
    var cx = W * 0.58, base = H, falando = d.quemFala === 'jogador', t = d.t || 0;
    var respira = Math.sin(t * 2) * 2;
    // tronco e camisa
    x.fillStyle = cor.primaria;
    x.beginPath(); x.moveTo(cx - W * 0.2, base); x.quadraticCurveTo(cx - W * 0.2, H * 0.66 + respira, cx - W * 0.08, H * 0.62 + respira);
    x.lineTo(cx + W * 0.08, H * 0.62 + respira); x.quadraticCurveTo(cx + W * 0.2, H * 0.66 + respira, cx + W * 0.2, base); x.closePath(); x.fill();
    x.strokeStyle = cor.secundaria; x.lineWidth = W * 0.008;
    x.beginPath(); x.moveTo(cx - W * 0.045, H * 0.62 + respira); x.lineTo(cx, H * 0.68 + respira); x.lineTo(cx + W * 0.045, H * 0.62 + respira); x.stroke();
    // número e sigla no peito
    x.fillStyle = corTexto(cor.primaria); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 ' + (H * 0.09) + 'px system-ui, Arial, sans-serif';
    if (j.numero) x.fillText(String(j.numero), cx + W * 0.1, H * 0.82 + respira);
    if (d.time && d.time.sigla) { x.font = '800 ' + (H * 0.045) + 'px system-ui, Arial, sans-serif'; x.fillText(d.time.sigla, cx - W * 0.1, H * 0.76 + respira); }
    // pescoço
    x.fillStyle = '#8d5524'; x.fillRect(cx - W * 0.03, H * 0.53 + respira, W * 0.06, H * 0.1);
    // rosto
    var R = H * 0.17, fy = H * 0.4 + respira;
    x.save(); x.beginPath(); x.arc(cx, fy, R, 0, Math.PI * 2); x.closePath(); x.clip();
    if (d.foto) {
      var im = d.foto, s = Math.max(2 * R / im.width, 2 * R / im.height);
      x.drawImage(im, cx - im.width * s / 2, fy - im.height * s / 2, im.width * s, im.height * s);
    } else if (j.visual && raiz.LigaVisual && raiz.LigaVisual.desenharRosto) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 256;
      try { raiz.LigaVisual.desenharRosto(cv.getContext('2d'), 256, j.visual, cor.primaria, cor.secundaria); } catch (e) { /* sem rosto desenhado */ }
      x.drawImage(cv, cx - R * 1.25, fy - R * 1.1, R * 2.5, R * 2.5);
    } else {
      x.fillStyle = '#c68642'; x.fillRect(cx - R, fy - R, 2 * R, 2 * R);
      x.fillStyle = '#111'; x.font = '800 ' + R * 0.8 + 'px system-ui, sans-serif'; x.fillText(iniciais(j.nome), cx, fy);
    }
    x.restore();
    x.lineWidth = H * 0.01; x.strokeStyle = cor.secundaria; x.beginPath(); x.arc(cx, fy, R, 0, Math.PI * 2); x.stroke();
    // boca: abre e fecha quando ele fala (por cima do rosto, discreta)
    if (falando) {
      var abre = (Math.sin(t * 16) * 0.5 + 0.5) * R * 0.14 + R * 0.03;
      x.fillStyle = 'rgba(60,10,10,.85)'; x.beginPath(); x.ellipse(cx, fy + R * 0.5, R * 0.18, abre, 0, 0, Math.PI * 2); x.fill();
    }
    // ondinhas de fala
    if (falando) {
      x.strokeStyle = 'rgba(250,204,21,.9)'; x.lineWidth = H * 0.008;
      for (var k = 0; k < 3; k++) { var rr2 = R * (1.15 + k * 0.18 + (t * 0.6 % 0.18)); x.beginPath(); x.arc(cx, fy, rr2, -0.5, 0.5); x.stroke(); }
    }
  }

  // repórter: de lado, com o microfone estendido pro jogador (a canopla leva a marca da transmissão)
  function reporter(x, W, H, d) {
    var bx = W * 0.2, t = d.t || 0, falando = d.quemFala === 'reporter';
    x.fillStyle = d.contraste ? '#fff' : '#1f2937';
    x.beginPath(); x.moveTo(bx - W * 0.16, H); x.quadraticCurveTo(bx - W * 0.15, H * 0.64, bx - W * 0.03, H * 0.6);
    x.lineTo(bx + W * 0.06, H * 0.62); x.quadraticCurveTo(bx + W * 0.12, H * 0.7, bx + W * 0.12, H); x.closePath(); x.fill();
    // cabeça de perfil
    x.fillStyle = '#e0ac69'; x.beginPath(); x.arc(bx, H * 0.47, H * 0.12, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#3b2412'; x.beginPath(); x.arc(bx - H * 0.02, H * 0.42, H * 0.12, Math.PI * 1.05, Math.PI * 1.95); x.fill();
    if (falando) { x.fillStyle = 'rgba(60,10,10,.85)'; x.beginPath(); x.ellipse(bx + H * 0.09, H * 0.52, H * 0.015, (Math.sin(t * 15) * 0.5 + 0.5) * H * 0.014 + H * 0.004, 0, 0, Math.PI * 2); x.fill(); }
    // braço e microfone
    var mx = W * 0.4, my = H * 0.56 + Math.sin(t * 1.5) * 3;
    x.strokeStyle = d.contraste ? '#fff' : '#1f2937'; x.lineWidth = H * 0.05; x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx + W * 0.04, H * 0.7); x.lineTo(mx - W * 0.05, my + H * 0.04); x.stroke();
    x.fillStyle = '#e0ac69'; x.beginPath(); x.arc(mx - W * 0.05, my + H * 0.04, H * 0.03, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#111'; x.lineWidth = H * 0.025; x.beginPath(); x.moveTo(mx - W * 0.05, my + H * 0.04); x.lineTo(mx, my); x.stroke();
    // canopla (cubo com a marca) e a espuma do microfone
    x.fillStyle = '#facc15'; rr(x, mx - W * 0.03, my - H * 0.045, W * 0.05, H * 0.07, 4); x.fill();
    x.fillStyle = '#111'; x.font = '800 ' + (H * 0.028) + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('HUB', mx - W * 0.005, my - H * 0.012); x.fillText('LAB', mx - W * 0.005, my + H * 0.014);
    x.fillStyle = '#334155'; x.beginPath(); x.arc(mx + W * 0.03, my - H * 0.01, H * 0.035, 0, Math.PI * 2); x.fill();
  }

  // tarja embaixo: nome, time e o que está sendo dito
  function tarja(x, W, H, d) {
    var j = d.jogador || {}, cor = (d.time && d.time.cores) || { primaria: '#1d4ed8' };
    var h = H * 0.13, y = H - h - H * 0.03;
    x.fillStyle = 'rgba(2,6,23,.9)'; rr(x, W * 0.03, y, W * 0.94, h, 8); x.fill();
    x.fillStyle = cor.primaria; x.fillRect(W * 0.03, y, W * 0.012, h);
    x.fillStyle = '#facc15'; x.font = '800 ' + (h * 0.32) + 'px system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'top';
    var titulo = (j.nome || '') + (d.time && d.time.nome ? ' • ' + d.time.nome : '');
    x.fillText(titulo, W * 0.06, y + h * 0.1, W * 0.88);
    x.fillStyle = '#fff'; x.font = '600 ' + (h * 0.26) + 'px system-ui, sans-serif';
    var leg = d.legenda || '';
    if (leg.length > 110) leg = leg.slice(0, 107) + '...';
    x.fillText(leg, W * 0.06, y + h * 0.52, W * 0.88);
    // selo AO VIVO
    x.fillStyle = '#dc2626'; rr(x, W * 0.82, H * 0.04, W * 0.15, H * 0.07, 6); x.fill();
    x.fillStyle = '#fff'; x.font = '800 ' + (H * 0.04) + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('● AO VIVO', W * 0.895, H * 0.075);
  }

  function desenhar(canvas, d) {
    var x = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    x.save(); x.clearRect(0, 0, W, H);
    backdrop(x, W, H, d);
    reporter(x, W, H, d);
    jogador(x, W, H, d);
    tarja(x, W, H, d);
    x.restore();
  }
  // texto pra quem usa leitor de tela (a cena é só visual)
  function descrever(d) {
    var j = d.jogador || {}, pats = (d.patrocinios || []).map(function (p) { return p.nome; }).join(', ');
    return 'Entrevista na beira do campo: ' + (j.nome || 'o jogador') + (d.time && d.time.nome ? ', do ' + d.time.nome : '') +
      ', parado na frente do painel de patrocinadores' + (pats ? ' (' + pats + ')' : '') + ', e o repórter ' + (d.reporter || '') + ' com o microfone.';
  }
  var api = { desenhar: desenhar, descrever: descrever };
  if (raiz) raiz.LigaCenaEntrevista = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
