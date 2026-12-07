/*
 * Liga HubLab RP — arte do clube: uniforme (camisa, calção, meião, goleiro), bandeira e camisa da torcida.
 * Tudo desenhado no canvas do navegador, com download em PNG. Código original deste projeto (sem arte de terceiros).
 * Usado pelo painel (liga.html). Os modelos de camisa são os mesmos que o jogo 3D entende:
 * lisa, listras, faixa, metade, gola e aros.
 */
(function (raiz) {
  'use strict';
  var U = (typeof module === 'object' && module.exports) ? require('./uniformes.js') : raiz.LigaUniformes;
  var COR = /^#[0-9a-fA-F]{6}$/;
  // imagem que o dono subiu na liga oficial (via LigaEscudo); sem ela, segue o desenho
  function imgTime(sigla, tipo) { var E = raiz && raiz.LigaEscudo; return sigla && E && E.imagemDoTime ? E.imagemDoTime(sigla, tipo) : null; }
  function caberImg(ctx, im, x, y, w, h) { var e = Math.min(w / im.naturalWidth, h / im.naturalHeight), lw = im.naturalWidth * e, lh = im.naturalHeight * e; ctx.drawImage(im, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh); }
  function cobrirImg(ctx, im, w, h) { var e = Math.max(w / im.naturalWidth, h / im.naturalHeight), lw = im.naturalWidth * e, lh = im.naturalHeight * e; ctx.drawImage(im, (w - lw) / 2, (h - lh) / 2, lw, lh); }
  function cor(c, padrao) { return COR.test(c || '') ? c : padrao; }
  function claro(hex) {
    hex = cor(hex, '#000000');
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function contraste(hex) { return claro(hex) ? '#111111' : '#ffffff'; }

  // contorno de uma camisa vista de frente, dentro de uma caixa (x, y, l, a)
  function caminhoCamisa(ctx, x, y, l, a, longa) {
    ctx.beginPath();
    ctx.moveTo(x + l * 0.34, y);                       // gola esquerda
    ctx.quadraticCurveTo(x + l * 0.5, y + a * 0.1, x + l * 0.66, y);
    ctx.lineTo(x + l * 0.88, y + a * 0.06);            // ombro direito
    if (longa) { ctx.lineTo(x + l * 0.99, y + a * 0.66); ctx.lineTo(x + l * 0.87, y + a * 0.68); ctx.lineTo(x + l * 0.8, y + a * 0.3); }
    else { ctx.lineTo(x + l, y + a * 0.3); ctx.lineTo(x + l * 0.86, y + a * 0.38); ctx.lineTo(x + l * 0.8, y + a * 0.28); } // manga direita
    ctx.lineTo(x + l * 0.8, y + a);                    // barra
    ctx.lineTo(x + l * 0.2, y + a);
    if (longa) { ctx.lineTo(x + l * 0.2, y + a * 0.3); ctx.lineTo(x + l * 0.13, y + a * 0.68); ctx.lineTo(x + l * 0.01, y + a * 0.66); }
    else { ctx.lineTo(x + l * 0.2, y + a * 0.28); ctx.lineTo(x + l * 0.14, y + a * 0.38); ctx.lineTo(x, y + a * 0.3); } // manga esquerda
    ctx.lineTo(x + l * 0.12, y + a * 0.06);
    ctx.closePath();
  }

  // pinta o padrão do modelo dentro do contorno já recortado (os modelos ficam em uniformes.js)
  function padraoCamisa(ctx, x, y, l, a, modelo, c1, c2) { U.pintar2D(ctx, x, y, l, a, modelo, c1, c2); }

  function camisa(ctx, x, y, l, a, op) {
    var c1 = cor(op.primaria, '#1d4ed8'), c2 = cor(op.secundaria, '#ffffff'), det = cor(op.detalhe, c2);
    ctx.save();
    var longa = op.mangaTipo === 'longa';
    caminhoCamisa(ctx, x, y, l, a, longa); ctx.clip();
    padraoCamisa(ctx, x, y, l, a, op.modelo || 'lisa', c1, c2);
    if (longa) { ctx.fillStyle = det; ctx.fillRect(x, y + a * 0.6, l * 0.16, a * 0.1); ctx.fillRect(x + l * 0.84, y + a * 0.6, l * 0.16, a * 0.1); } // punhos
    // gola (redonda ou em V)
    ctx.strokeStyle = det; ctx.lineWidth = Math.max(2, l * 0.035);
    ctx.beginPath();
    if (op.gola === 'v') { ctx.moveTo(x + l * 0.36, y); ctx.lineTo(x + l * 0.5, y + a * 0.15); ctx.lineTo(x + l * 0.64, y); }
    else { ctx.moveTo(x + l * 0.34, y); ctx.quadraticCurveTo(x + l * 0.5, y + a * 0.1, x + l * 0.66, y); }
    ctx.stroke();
    // escudo pequeno e patrocínio
    var base = op.modelo === 'listras' || op.modelo === 'metade' ? c1 : c1;
    if (op.escudo) { // o escudo do time no peito, do lado do coração
      var te = l * 0.17; ctx.save(); ctx.translate(x + l * 0.62 - te / 2, y + a * 0.13); try { op.escudo(ctx, te); } catch (e) { /* imagem carregando */ } ctx.restore();
    } else if (op.sigla) {
      ctx.fillStyle = det; ctx.beginPath(); ctx.arc(x + l * 0.62, y + a * 0.22, l * 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = contraste(det); ctx.font = '700 ' + Math.round(l * 0.04) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(op.sigla).slice(0, 3), x + l * 0.62, y + a * 0.225);
    }
    var pimg = imgTime(op.sigla, 'patrocinio');
    if (pimg) { // arte do patrocínio no peito
      caberImg(ctx, pimg, x + l * 0.27, y + a * 0.42, l * 0.46, a * 0.16);
    } else if (op.patrocinio) {
      var py = y + a * 0.5, ph = a * 0.12;
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(x + l * 0.27, py - ph / 2, l * 0.46, ph);
      ctx.fillStyle = '#111'; ctx.font = '800 ' + Math.round(ph * 0.55) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(op.patrocinio).slice(0, 14).toUpperCase(), x + l * 0.5, py + 1, l * 0.44);
    }
    if (op.numero !== undefined && op.numero !== null && op.numero !== '') {
      ctx.fillStyle = cor(op.corNumero, contraste(base)); ctx.font = '900 ' + Math.round(a * 0.22) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(op.numero), x + l * 0.5, y + a * 0.78);
    }
    ctx.restore();
    ctx.save(); caminhoCamisa(ctx, x, y, l, a, longa); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }

  function calcaoEMeiao(ctx, x, y, l, a, calcao, meiao, c2) {
    // calção
    ctx.fillStyle = calcao; ctx.beginPath();
    ctx.moveTo(x + l * 0.2, y); ctx.lineTo(x + l * 0.8, y); ctx.lineTo(x + l * 0.84, y + a * 0.32);
    ctx.lineTo(x + l * 0.54, y + a * 0.32); ctx.lineTo(x + l * 0.5, y + a * 0.14); ctx.lineTo(x + l * 0.46, y + a * 0.32);
    ctx.lineTo(x + l * 0.16, y + a * 0.32); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = c2; ctx.fillRect(x + l * 0.2, y, l * 0.6, a * 0.03);
    // meiões
    [0.25, 0.6].forEach(function (p) {
      ctx.fillStyle = meiao; ctx.fillRect(x + l * p, y + a * 0.42, l * 0.15, a * 0.42);
      ctx.fillStyle = c2; ctx.fillRect(x + l * p, y + a * 0.46, l * 0.15, a * 0.04);
      ctx.fillStyle = '#111'; ctx.fillRect(x + l * (p - 0.02), y + a * 0.84, l * 0.2, a * 0.08); // chuteira
    });
  }

  // uniforme completo: camisa principal com número, calção e meião, e a camisa do goleiro ao lado
  function desenharUniforme(ctx, w, h, op) {
    op = op || {};
    ctx.clearRect(0, 0, w, h);
    var uimg = imgTime(op.sigla, 'uniforme');
    if (uimg && !op.semImagem) { caberImg(ctx, uimg, 0, 0, w, h); return; }
    var c1 = cor(op.primaria, '#1d4ed8'), c2 = cor(op.secundaria, '#ffffff');
    var l = w * 0.46, a = h * 0.5;
    camisa(ctx, w * 0.03, h * 0.04, l, a, { primaria: c1, secundaria: c2, modelo: op.modelo, detalhe: op.detalhe, patrocinio: op.patrocinio, sigla: op.sigla, numero: op.numero || 10, escudo: op.escudo,
      gola: op.gola, mangaTipo: op.mangaTipo, corNumero: op.corNumero });
    calcaoEMeiao(ctx, w * 0.03, h * 0.56, l, h * 0.42, cor(op.calcao, '#ffffff'), cor(op.meiao, c1), c2);
    var gk = cor(op.goleiro, '#f97316');
    camisa(ctx, w * 0.53, h * 0.04, l * 0.9, a * 0.9, { primaria: gk, secundaria: claro(gk) ? '#111111' : '#ffffff', modelo: 'lisa', sigla: op.sigla, numero: 1, patrocinio: op.patrocinio, escudo: op.escudo });
    ctx.fillStyle = '#e2e8f0'; ctx.font = '600 ' + Math.round(h * 0.045) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Goleiro', w * 0.53 + l * 0.45, h * 0.56);
    if (op.reserva && op.reserva.primaria) {
      var r = op.reserva;
      camisa(ctx, w * 0.6, h * 0.62, l * 0.62, a * 0.62, { primaria: r.primaria, secundaria: cor(r.secundaria, c1), modelo: r.modelo, sigla: op.sigla, numero: '', escudo: op.escudo });
      ctx.fillText('Reserva', w * 0.6 + l * 0.31, h * 0.97);
    }
  }

  // bandeira do clube (2:3), com desenho, cores e frase
  function desenharBandeira(ctx, w, h, b, sigla, cores, escudoFn) {
    b = b || {}; cores = cores || {};
    var bimg = imgTime(sigla, 'bandeira');
    if (bimg) { ctx.save(); ctx.clearRect(0, 0, w, h); cobrirImg(ctx, bimg, w, h); ctx.restore(); return; }
    var c1 = cor(b.cor1, cor(cores.primaria, '#1d4ed8')), c2 = cor(b.cor2, cor(cores.secundaria, '#ffffff')), c3 = cor(b.cor3, '#111111');
    ctx.save(); ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = c2;
    var d = b.desenho || 'listras';
    if (d === 'listras') { for (var i = 1; i < 5; i += 2) ctx.fillRect(0, i * h / 5, w, h / 5); }
    else if (d === 'verticais') { ctx.fillRect(w / 3, 0, w / 3, h); }
    else if (d === 'diagonal') { ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, h * 0.7); ctx.lineTo(w * 0.7, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.3); ctx.lineTo(w * 0.3, h); ctx.closePath(); ctx.fill(); }
    else if (d === 'cruz') { ctx.fillRect(w * 0.3, 0, w * 0.12, h); ctx.fillRect(0, h * 0.44, w, h * 0.12); }
    else if (d === 'estrela') {
      ctx.fillStyle = c2; estrela(ctx, w * 0.5, h * 0.45, h * 0.3, h * 0.13);
    }
    else if (d === 'metade') { ctx.fillRect(w / 2, 0, w / 2, h); }
    else if (d === 'xadrez') { var q = h / 6; for (var xi = 0; xi * q < w; xi++) for (var yi = 0; yi < 6; yi++) if ((xi + yi) % 2) ctx.fillRect(xi * q, yi * q, q, q); }
    else if (d === 'triangulo') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.42, h / 2); ctx.lineTo(0, h); ctx.closePath(); ctx.fill(); }
    else if (d === 'faixaLateral') { ctx.fillRect(0, 0, w * 0.22, h); }
    else if (d === 'arosFinos') { for (var ai = 0; ai < 9; ai++) if (ai % 2) ctx.fillRect(0, ai * h / 9, w, h / 9); }
    else if (d === 'quartos') { ctx.fillRect(w / 2, 0, w / 2, h / 2); ctx.fillRect(0, h / 2, w / 2, h / 2); }
    else if (d === 'moldura') { var mb = h * 0.1; ctx.fillRect(0, 0, w, mb); ctx.fillRect(0, h - mb, w, mb); ctx.fillRect(0, 0, mb, h); ctx.fillRect(w - mb, 0, mb, h); }
    else if (d === 'sol') { ctx.save(); ctx.translate(w / 2, h * 0.45); for (var ri = 0; ri < 16; ri += 2) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, w, ri * Math.PI / 8, (ri + 1) * Math.PI / 8); ctx.closePath(); ctx.fill(); } ctx.restore(); }
    else if (d === 'verticaisFinas') { for (var vi = 1; vi < 9; vi += 2) ctx.fillRect(vi * w / 9, 0, w / 9, h); }
    else if (d === 'tricolor') { ctx.fillRect(w / 3, 0, w / 3, h); ctx.fillStyle = c3; ctx.fillRect(w * 2 / 3, 0, w / 3, h); }
    else if (d === 'tricolorDeitada') { ctx.fillRect(0, h / 3, w, h / 3); ctx.fillStyle = c3; ctx.fillRect(0, h * 2 / 3, w, h / 3); }
    else if (d === 'circulo') { ctx.beginPath(); ctx.arc(w / 2, h * 0.45, h * 0.36, 0, Math.PI * 2); ctx.fill(); }
    else if (d === 'losango') { ctx.beginPath(); ctx.moveTo(w / 2, h * 0.06); ctx.lineTo(w * 0.94, h / 2); ctx.lineTo(w / 2, h * 0.94); ctx.lineTo(w * 0.06, h / 2); ctx.closePath(); ctx.fill(); }
    else if (d === 'diagonalDupla') { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-0.6); ctx.fillRect(-w, -h * 0.2, w * 2, h * 0.1); ctx.fillRect(-w, h * 0.1, w * 2, h * 0.1); ctx.restore(); }
    else if (d === 'chevron') { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.5, h * 0.5); ctx.lineTo(0, h); ctx.lineTo(w * 0.18, h); ctx.lineTo(w * 0.68, h * 0.5); ctx.lineTo(w * 0.18, 0); ctx.closePath(); ctx.fill(); }
    else if (d === 'ondas') { for (var oi = 0; oi < 4; oi++) { ctx.beginPath(); var oy = h * (0.18 + oi * 0.22); ctx.moveTo(0, oy); for (var ox = 0; ox <= w; ox += w / 40) ctx.lineTo(ox, oy + Math.sin(ox / w * Math.PI * 4) * h * 0.04); ctx.lineTo(w, oy + h * 0.08); for (ox = w; ox >= 0; ox -= w / 40) ctx.lineTo(ox, oy + h * 0.08 + Math.sin(ox / w * Math.PI * 4) * h * 0.04); ctx.closePath(); ctx.fill(); } }
    else if (d === 'estrelas') { [[0.18, 0.2], [0.82, 0.2], [0.18, 0.8], [0.82, 0.8], [0.5, 0.12]].forEach(function (e) { estrela(ctx, w * e[0], h * e[1], h * 0.14, h * 0.06); }); }
    else if (d === 'bordaDupla') { var b1 = h * 0.14; ctx.fillRect(0, 0, w, b1); ctx.fillRect(0, h - b1, w, b1); ctx.fillStyle = c3; ctx.fillRect(0, b1, w, b1 * 0.5); ctx.fillRect(0, h - b1 * 1.5, w, b1 * 0.5); }
    else if (d === 'cantoSuperior') { ctx.fillRect(0, 0, w * 0.4, h * 0.5); }
    ctx.strokeStyle = c3; ctx.lineWidth = Math.max(4, h * 0.03); ctx.strokeRect(0, 0, w, h);
    var posE = d === 'escudo' ? 'meio' : (b.escudo || 'meio');
    if (posE !== 'nenhum') {
      var t = Math.round(h * (posE === 'canto' ? 0.32 : (d === 'escudo' ? 0.6 : 0.5)));
      ctx.save(); if (posE === 'canto') ctx.translate(h * 0.07, h * 0.07); else ctx.translate((w - t) / 2, b.texto ? h * 0.08 : (h - t) / 2);
      if (!(escudoFn && escudoFn(ctx, t))) {
        ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(t / 2, t / 2, t / 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c1; ctx.font = '900 ' + Math.round(t * 0.34) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(sigla || '').slice(0, 3), t / 2, t / 2);
      }
      ctx.restore();
    }
    if (b.texto) {
      var fh = Math.round(h * 0.11);
      ctx.font = '900 ' + fh + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, fh * 0.18); ctx.lineJoin = 'round'; ctx.strokeStyle = c3; ctx.fillStyle = '#ffffff';
      var ty = d === 'escudo' ? h * 0.85 : h * 0.86;
      ctx.strokeText(String(b.texto).toUpperCase(), w / 2, ty, w * 0.92); ctx.fillText(String(b.texto).toUpperCase(), w / 2, ty, w * 0.92);
    }
    ctx.restore();
  }
  function estrela(ctx, cx, cy, R, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
      ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr);
    }
    ctx.closePath(); ctx.fill();
  }

  // camisa da torcida: frente (frase) e costas (número 12 e nome), em quatro estilos
  function desenharCamisaTorcida(ctx, w, h, t, sigla, nomeClube, cores, escudoFn) {
    t = t || {}; cores = cores || {};
    var timg = imgTime(sigla, 'torcida');
    if (timg) { ctx.clearRect(0, 0, w, h); caberImg(ctx, timg, 0, 0, w, h); return; }
    var c1 = cor(t.cor1, cor(cores.primaria, '#1d4ed8')), c2 = cor(t.cor2, cor(cores.secundaria, '#ffffff'));
    var est = t.estilo || 'classica';
    var modelo = est === 'listrada' ? 'listras' : est === 'retro' ? 'gola' : est === 'treino' ? 'faixa' : est === 'classica' ? 'lisa' : (U.existe(est) ? est : 'lisa');
    ctx.clearRect(0, 0, w, h);
    var l = w * 0.46, a = h * 0.82;
    // frente
    camisa(ctx, w * 0.02, h * 0.08, l, a, { primaria: c1, secundaria: c2, modelo: modelo, sigla: sigla, detalhe: c2, escudo: t.escudo === false ? null : escudoFn });
    if (t.frase) {
      ctx.save(); caminhoCamisa(ctx, w * 0.02, h * 0.08, l, a); ctx.clip();
      var fh = Math.round(a * 0.075); ctx.font = '900 ' + fh + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, fh * 0.2); ctx.lineJoin = 'round'; ctx.strokeStyle = claro(c1) ? '#ffffff' : '#000000'; ctx.fillStyle = contraste(c1);
      var palavras = String(t.frase).toUpperCase().split(' '), linhas = [''], maxL = 13;
      palavras.forEach(function (p) { var u = linhas.length - 1; if ((linhas[u] + ' ' + p).trim().length > maxL && linhas[u]) linhas.push(p); else linhas[u] = (linhas[u] + ' ' + p).trim(); });
      linhas.slice(0, 2).forEach(function (ln, i) { var yy = h * 0.08 + a * (0.55 + i * 0.12); ctx.strokeText(ln, w * 0.02 + l / 2, yy, l * 0.55); ctx.fillText(ln, w * 0.02 + l / 2, yy, l * 0.55); });
      ctx.restore();
    }
    // costas
    camisa(ctx, w * 0.52, h * 0.08, l, a, { primaria: c1, secundaria: c2, modelo: modelo, numero: '' });
    ctx.save(); caminhoCamisa(ctx, w * 0.52, h * 0.08, l, a); ctx.clip();
    ctx.fillStyle = contraste(c1); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.round(a * 0.07) + 'px system-ui, Arial';
    ctx.fillText('TORCIDA', w * 0.52 + l / 2, h * 0.08 + a * 0.28, l * 0.55);
    ctx.font = '900 ' + Math.round(a * 0.3) + 'px system-ui, Arial';
    ctx.fillText(String(t.numero || 12), w * 0.52 + l / 2, h * 0.08 + a * 0.58);
    ctx.font = '700 ' + Math.round(a * 0.055) + 'px system-ui, Arial';
    ctx.fillText(String(nomeClube || sigla || '').toUpperCase().slice(0, 18), w * 0.52 + l / 2, h * 0.08 + a * 0.85, l * 0.58);
    ctx.restore();
    ctx.fillStyle = '#e2e8f0'; ctx.font = '600 ' + Math.round(h * 0.05) + 'px system-ui, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Frente', w * 0.02 + l / 2, h * 0.06); ctx.fillText('Costas', w * 0.52 + l / 2, h * 0.06);
  }

  // baixa o desenho do canvas como PNG
  function baixarPNG(canvas, nome) {
    var a = document.createElement('a');
    a.download = String(nome || 'arte').replace(/[^a-zA-Z0-9_-]+/g, '-') + '.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- posts do RP (1080 x 1350, formato do feed do Instagram) ----------
  // op: { tipo, nome, numero, pos, clube: { nome, sigla, cores } ou null, texto, insta, rosto (canvas ou imagem já carregada), escudo(ctx, tam) opcional }
  var POSTS = {
    contratado: { titulo: 'FUI CONTRATADO', linha: function (o) { return o.clube ? 'Novo reforço do ' + o.clube.nome : 'Acertei com um clube novo'; } },
    estreia: { titulo: 'DIA DE ESTREIA', linha: function (o) { return o.clube ? 'Primeira vez com a camisa do ' + o.clube.nome : 'Primeiro jogo na Liga HubLab RP'; } },
    gol: { titulo: 'GOL!', linha: function (o) { return o.texto || 'Bola na rede pela Liga HubLab RP'; } },
    treino: { titulo: 'DIA DE TREINO', linha: function (o) { return o.texto || 'Trabalhando pra evoluir'; } },
    livre: { titulo: 'DISPONÍVEL NO MERCADO', linha: function (o) { return o.texto || 'Procurando clube na Liga HubLab RP'; } },
    diario: { titulo: 'DIA A DIA', linha: function (o) { return o.texto || 'Mais um dia de RP'; } }
  };
  function quebrar(ctx, texto, larg) {
    var palavras = String(texto || '').split(/\s+/), linhas = [], at = '';
    palavras.forEach(function (p) { var t = at ? at + ' ' + p : p; if (ctx.measureText(t).width > larg && at) { linhas.push(at); at = p; } else at = t; });
    if (at) linhas.push(at);
    return linhas.slice(0, 3);
  }
  function desenharPostRP(ctx, w, h, op) {
    op = op || {};
    var P = POSTS[op.tipo] || POSTS.diario, c1 = (op.clube && op.clube.cores && op.clube.cores.primaria) || '#1e293b',
        c2 = (op.clube && op.clube.cores && op.clube.cores.secundaria) || '#fbbf24', s = w / 1080;
    ctx.save(); ctx.scale(s, s);
    var g = ctx.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, c1); g.addColorStop(1, '#0b1020');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1350);
    // faixas diagonais com a segunda cor
    ctx.globalAlpha = 0.18; ctx.fillStyle = c2;
    for (var k = -2; k < 6; k++) { ctx.beginPath(); ctx.moveTo(k * 260, 0); ctx.lineTo(k * 260 + 120, 0); ctx.lineTo(k * 260 + 520, 1350); ctx.lineTo(k * 260 + 400, 1350); ctx.closePath(); ctx.fill(); }
    ctx.globalAlpha = 1;
    // rosto ou foto num círculo
    ctx.save(); ctx.beginPath(); ctx.arc(540, 540, 330, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#0f172a'; ctx.fill(); ctx.clip();
    if (op.rosto) { try { ctx.drawImage(op.rosto, 210, 210, 660, 660); } catch (e) { /* imagem ainda carregando */ } }
    ctx.restore();
    ctx.lineWidth = 16; ctx.strokeStyle = c2; ctx.beginPath(); ctx.arc(540, 540, 330, 0, Math.PI * 2); ctx.stroke();
    // número
    if (op.numero) {
      ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(820, 300, 90, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = contraste(c2); ctx.font = 'bold 96px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(op.numero), 820, 306);
    }
    // escudo do clube
    if (op.escudo && op.clube) { ctx.save(); ctx.translate(120, 120); op.escudo(ctx, 180); ctx.restore(); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 112px system-ui, sans-serif';
    var tit = P.titulo; while (ctx.measureText(tit).width > 980 && parseInt(ctx.font, 10) > 60) ctx.font = 'bold ' + (parseInt(ctx.font, 10) - 6) + 'px system-ui, sans-serif';
    ctx.fillText(tit, 540, 1010);
    ctx.fillStyle = c2; ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(String(op.nome || '').toUpperCase().slice(0, 28) + (op.pos ? '  •  ' + op.pos : ''), 540, 1095);
    ctx.fillStyle = '#e2e8f0'; ctx.font = '44px system-ui, sans-serif';
    quebrar(ctx, P.linha(op), 940).forEach(function (l, i) { ctx.fillText(l, 540, 1170 + i * 54); });
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '34px system-ui, sans-serif';
    ctx.fillText('Liga HubLab RP' + (op.insta ? '  •  @' + op.insta : ''), 540, 1320);
    ctx.restore();
  }
  function descreverPost(op) {
    var P = POSTS[(op || {}).tipo] || POSTS.diario;
    return 'Post "' + P.titulo + '" de ' + (op.nome || 'jogador') + ': ' + P.linha(op || {}) + '.';
  }

  // texto que descreve cada arte (pra leitor de tela e pra quem não enxerga)
  function descreverUniforme(op) {
    op = op || {};
    return 'Uniforme modelo ' + (op.modelo || 'lisa') + ', camisa ' + (op.primaria || '') + ' com ' + (op.secundaria || '') +
           ', calção ' + (op.calcao || '') + ', meião ' + (op.meiao || '') + (op.patrocinio ? ', patrocínio ' + op.patrocinio : '') +
           '. Goleiro de ' + (op.goleiro || '') + '.';
  }
  function descreverBandeira(b) { b = b || {}; return 'Bandeira com desenho ' + (b.desenho || 'listras') + (b.texto ? ' e a frase ' + b.texto : '') + '.'; }
  function descreverTorcida(t) { t = t || {}; return 'Camisa da torcida estilo ' + (t.estilo || 'clássica') + (t.frase ? ', frase ' + t.frase : '') + ', número ' + (t.numero || 12) + ' nas costas.'; }

  function miniaturaBandeira(ctx, w, h, desenho, c1, c2) {
    desenharBandeira(ctx, w, h, { desenho: desenho, cor1: c1, cor2: c2, cor3: '#111111', escudo: 'nenhum' }, '', {}, null);
  }
  var NOMES_BANDEIRA = { listras: 'Listras', verticais: 'Faixa no meio', diagonal: 'Diagonal', cruz: 'Cruz', escudo: 'Escudo grande', estrela: 'Estrela',
                         metade: 'Metade', xadrez: 'Xadrez', triangulo: 'Triângulo', faixaLateral: 'Faixa do lado', arosFinos: 'Listras finas',
                         quartos: 'Quartos', moldura: 'Moldura', sol: 'Raios de sol', verticaisFinas: 'Listras em pé', tricolor: 'Três cores em pé',
                         tricolorDeitada: 'Três cores deitadas', circulo: 'Círculo', losango: 'Losango', diagonalDupla: 'Duas diagonais',
                         chevron: 'Seta', ondas: 'Ondas', estrelas: 'Estrelas', bordaDupla: 'Bordas', cantoSuperior: 'Canto' };
  var api = { MODELOS: U.PADROES, NOMES_MODELOS: U.NOMES, miniaturaCamisa: U.miniatura, PALETA: U.PALETA, miniaturaBandeira: miniaturaBandeira,
              NOMES_BANDEIRA: NOMES_BANDEIRA,
              DESENHOS_BANDEIRA: Object.keys(NOMES_BANDEIRA),
              ESTILOS_TORCIDA: ['classica', 'listrada', 'retro', 'treino'],
              desenharUniforme: desenharUniforme, desenharBandeira: desenharBandeira, desenharCamisaTorcida: desenharCamisaTorcida,
              baixarPNG: baixarPNG, descreverUniforme: descreverUniforme, descreverBandeira: descreverBandeira, descreverTorcida: descreverTorcida,
              contraste: contraste, claro: claro, POSTS: Object.keys(POSTS), desenharPostRP: desenharPostRP, descreverPost: descreverPost };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaArte = api;
})(typeof window !== 'undefined' ? window : null);
