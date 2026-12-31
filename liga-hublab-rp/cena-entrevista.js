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

  // painel de patrocinadores (backdrop de entrevista): fundo escuro moderno, marcas pequenas em grade alternada,
  // no tamanho de verdade (cada marca tem uns 90 cm de largura no painel 3D, não fica gigante atrás do jogador)
  function backdrop(x, W, H, d) {
    var hc = d.contraste, lista = (d.patrocinios && d.patrocinios.length ? d.patrocinios : [{ placa: 'LIGA HUBLAB RP' }])
      .map(function (p) { return String(p.placa || p.nome || '').toUpperCase(); });
    lista.unshift('LIGA HUBLAB RP');
    if (d.escudo) lista.splice(1, 0, '#ESCUDO'); // o escudo do clube entra no painel, alternando com a liga e os patrocinadores
    if (hc) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
    else {
      var fg = x.createLinearGradient(0, 0, W, H); fg.addColorStop(0, '#0b1226'); fg.addColorStop(0.55, '#121c3a'); fg.addColorStop(1, '#0a1022'); x.fillStyle = fg; x.fillRect(0, 0, W, H);
      // riscos finos em diagonal, bem de leve
      x.save(); x.strokeStyle = 'rgba(255,255,255,0.035)'; x.lineWidth = Math.max(1, W / 800);
      for (var r = -H; r < W; r += W / 26) { x.beginPath(); x.moveTo(r, H); x.lineTo(r + H * 0.6, 0); x.stroke(); }
      x.restore();
    }
    var cols = 7, linhas = 6, cel = W / cols, alt = H / linhas, cores = hc ? ['#ffffff'] : ['#ffffff', '#facc15', '#e2e8f0', '#7dd3fc'];
    var k = 0;
    for (var linha = 0; linha < linhas; linha++) {
      for (var col = -1; col <= cols; col++) {
        var cx = col * cel + (linha % 2 ? cel / 2 : 0), cy = linha * alt;
        var txt = lista[k % lista.length], cor = cores[k % cores.length]; k++;
        x.save(); x.translate(cx + cel / 2, cy + alt / 2);
        // a liga entra com o monograma HL (o símbolo das peças pequenas)
        if (txt === '#ESCUDO') { var te = Math.min(cel, alt) * 0.62; x.globalAlpha = hc ? 1 : 0.95; try { x.drawImage(d.escudo, -te / 2, -te / 2, te, te); } catch (e) { /* sem escudo */ } x.restore(); continue; }
        if (txt === 'LIGA HUBLAB RP' && window.LigaSimbolo) { x.globalAlpha = hc ? 1 : 0.9; window.LigaSimbolo.hl(x, -cel * 0.16, -alt * 0.26, cel * 0.32, alt * 0.52, hc); x.restore(); continue; }
        var tam = Math.min(alt * 0.22, cel * 1.1 / Math.max(6, txt.length));
        x.font = '800 ' + tam + 'px system-ui, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = cor; x.globalAlpha = hc ? 1 : 0.92;
        x.fillText(txt, 0, 0, cel * 0.78);
        if (!hc) { var lw = Math.min(cel * 0.78, x.measureText(txt).width); x.globalAlpha = 0.55; x.fillStyle = '#facc15'; x.fillRect(-lw / 2, tam * 0.62, lw, Math.max(1, tam * 0.07)); }
        x.restore();
      }
    }
    // luz de estúdio no meio e borda de baixo com a faixa da liga
    if (!hc) {
      var g = x.createRadialGradient(W * 0.5, H * 0.42, 10, W * 0.5, H * 0.45, W * 0.75); g.addColorStop(0, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(2,6,23,.45)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      var fb = x.createLinearGradient(0, 0, W, 0); fb.addColorStop(0, '#6d28d9'); fb.addColorStop(0.5, '#facc15'); fb.addColorStop(1, '#0e7490'); x.fillStyle = fb; x.fillRect(0, H - H * 0.012, W, H * 0.012);
    }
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
    if (j.numero) x.fillText(String(j.numero), cx + W * 0.1, H * 0.73 + respira); // acima da tarja, nada por cima de nada
    if (d.time && d.time.sigla) { x.font = '800 ' + (H * 0.045) + 'px system-ui, Arial, sans-serif'; x.fillText(d.time.sigla, cx - W * 0.1, H * 0.72 + respira); }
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
    if (d.reporterGenero === 'fem') { // cabelo comprido caindo atrás do ombro
      x.beginPath(); x.moveTo(bx - H * 0.12, H * 0.42); x.quadraticCurveTo(bx - H * 0.17, H * 0.55, bx - H * 0.1, H * 0.66);
      x.lineTo(bx - H * 0.01, H * 0.62); x.quadraticCurveTo(bx - H * 0.06, H * 0.5, bx - H * 0.02, H * 0.4); x.closePath(); x.fill();
    }
    if (falando) { x.fillStyle = 'rgba(60,10,10,.85)'; x.beginPath(); x.ellipse(bx + H * 0.09, H * 0.52, H * 0.015, (Math.sin(t * 15) * 0.5 + 0.5) * H * 0.014 + H * 0.004, 0, 0, Math.PI * 2); x.fill(); }
    // braço estendido e a mão segurando o microfone
    var mx = W * 0.405, my = H * 0.53 + Math.sin(t * 1.5) * 3, ang = -0.42; // cabeça do microfone, inclinada pra boca do jogador
    var hx = mx - Math.cos(ang) * H * 0.2, hy = my - Math.sin(ang) * H * 0.2;  // onde a mão segura (cabo)
    var manga = d.contraste ? '#fff' : '#1f2937';
    x.strokeStyle = manga; x.lineWidth = H * 0.055; x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx + W * 0.03, H * 0.7); x.quadraticCurveTo(bx + W * 0.1, H * 0.7, hx - W * 0.01, hy + H * 0.02); x.stroke();
    microfone(x, H, hx, hy, mx, my, ang, d);
    // dedos por cima do cabo
    x.fillStyle = '#e0ac69'; x.strokeStyle = 'rgba(80,40,20,.35)'; x.lineWidth = 1;
    for (var f = 0; f < 4; f++) { var px = hx + Math.cos(ang) * (f - 1.5) * H * 0.016, py = hy + Math.sin(ang) * (f - 1.5) * H * 0.016;
      x.beginPath(); x.ellipse(px, py + H * 0.008, H * 0.011, H * 0.02, ang, 0, Math.PI * 2); x.fill(); x.stroke(); }
    x.beginPath(); x.ellipse(hx - Math.cos(ang) * H * 0.045, hy - Math.sin(ang) * H * 0.045 - H * 0.01, H * 0.024, H * 0.03, ang, 0, Math.PI * 2); x.fill();
  }

  // microfone de mão de TV: cabo preto fosco, anel metálico, globo de tela prateada com brilho, e a canopla (cubo) com a marca
  function microfone(x, H, hx, hy, mx, my, ang, d) {
    var L = Math.hypot(mx - hx, my - hy) + H * 0.07, r = H * 0.022;
    x.save(); x.translate(hx, hy); x.rotate(ang);
    // fio saindo do cabo
    x.strokeStyle = '#0b0b0b'; x.lineWidth = H * 0.008; x.beginPath(); x.moveTo(-H * 0.09, 0); x.bezierCurveTo(-H * 0.16, H * 0.05, -H * 0.12, H * 0.2, -H * 0.2, H * 0.35); x.stroke();
    // cabo afinando pra trás, com brilho no meio
    var g = x.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#050505'); g.addColorStop(0.35, '#4b4b4b'); g.addColorStop(0.55, '#1a1a1a'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.beginPath(); x.moveTo(-H * 0.09, -r * 0.7); x.lineTo(L - H * 0.075, -r); x.lineTo(L - H * 0.075, r); x.lineTo(-H * 0.09, r * 0.7); x.closePath(); x.fill();
    // anel metálico entre o cabo e o globo
    var gA = x.createLinearGradient(0, -r * 1.2, 0, r * 1.2); gA.addColorStop(0, '#6b7280'); gA.addColorStop(0.4, '#f3f4f6'); gA.addColorStop(1, '#374151');
    x.fillStyle = gA; x.fillRect(L - H * 0.078, -r * 1.15, H * 0.016, r * 2.3);
    // canopla: cubo com duas faces aparecendo (frente amarela com a marca, lado mais escuro)
    var cx0 = L - H * 0.16, cw = H * 0.075;
    x.fillStyle = d.contraste ? '#fff' : '#b48a0a'; x.beginPath(); x.moveTo(cx0 + cw, -cw / 2); x.lineTo(cx0 + cw + cw * 0.28, -cw / 2 - cw * 0.18); x.lineTo(cx0 + cw + cw * 0.28, cw / 2 - cw * 0.18); x.lineTo(cx0 + cw, cw / 2); x.closePath(); x.fill();
    x.fillStyle = d.contraste ? '#fff' : '#e3b20c'; x.beginPath(); x.moveTo(cx0, -cw / 2); x.lineTo(cx0 + cw * 0.28, -cw / 2 - cw * 0.18); x.lineTo(cx0 + cw + cw * 0.28, -cw / 2 - cw * 0.18); x.lineTo(cx0 + cw, -cw / 2); x.closePath(); x.fill();
    var gC = x.createLinearGradient(cx0, -cw / 2, cx0 + cw, cw / 2); gC.addColorStop(0, '#fde047'); gC.addColorStop(1, '#facc15');
    x.fillStyle = d.contraste ? '#fff' : gC; rr(x, cx0, -cw / 2, cw, cw, 3); x.fill();
    x.save(); x.translate(cx0 + cw / 2, 0); x.rotate(-ang); // a marca fica de pé, legível
    x.fillStyle = '#0b1220'; x.font = '900 ' + (cw * 0.34) + 'px system-ui, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('HUB', 0, -cw * 0.17); x.fillText('LAB', 0, cw * 0.19);
    x.restore();
    // globo: tela de metal (degradê esférico + trama) e o brilho da luz
    var R = H * 0.042, gx = L - H * 0.03;
    var gG = x.createRadialGradient(gx - R * 0.35, -R * 0.4, R * 0.1, gx, 0, R); gG.addColorStop(0, '#f8fafc'); gG.addColorStop(0.45, '#9ca3af'); gG.addColorStop(1, '#374151');
    x.fillStyle = gG; x.beginPath(); x.arc(gx, 0, R, 0, Math.PI * 2); x.fill();
    x.save(); x.beginPath(); x.arc(gx, 0, R, 0, Math.PI * 2); x.clip();
    x.strokeStyle = 'rgba(31,41,55,.45)'; x.lineWidth = 1;
    for (var k = -6; k <= 6; k++) { var o = k * R / 6;
      x.beginPath(); x.moveTo(gx + o - R, -R); x.lineTo(gx + o + R, R); x.stroke();
      x.beginPath(); x.moveTo(gx + o - R, R); x.lineTo(gx + o + R, -R); x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(gx - R * 0.35, -R * 0.45, R * 0.32, R * 0.18, -0.6, 0, Math.PI * 2); x.fill();
    x.restore();
    x.strokeStyle = 'rgba(17,24,39,.8)'; x.lineWidth = 1.5; x.beginPath(); x.arc(gx, 0, R, 0, Math.PI * 2); x.stroke();
    x.restore();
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
    // com o 3D carregado: o atleta de verdade, a foto no rosto e o microfone na mão do repórter (entrevista3d.js)
    var q3 = null;
    try { q3 = raiz.LigaEntrevista3D ? raiz.LigaEntrevista3D.quadro(W, H, d) : null; } catch (e) { q3 = null; }
    if (q3) x.drawImage(q3, 0, 0, W, H);
    else { backdrop(x, W, H, d); reporter(x, W, H, d); jogador(x, W, H, d); }
    tarja(x, W, H, d);
    x.restore();
  }
  // texto pra quem usa leitor de tela (a cena é só visual)
  function descrever(d) {
    var j = d.jogador || {}, pats = (d.patrocinios || []).map(function (p) { return p.nome; }).join(', ');
    return 'Entrevista na beira do campo: ' + (j.nome || 'o jogador') + (d.time && d.time.nome ? ', do ' + d.time.nome : '') +
      ', parado na frente do painel de patrocinadores' + (pats ? ' (' + pats + ')' : '') + ', e o repórter ' + (d.reporter || '') + ' com o microfone.';
  }
  var api = { desenhar: desenhar, descrever: descrever, painel: backdrop };
  if (raiz) raiz.LigaCenaEntrevista = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
