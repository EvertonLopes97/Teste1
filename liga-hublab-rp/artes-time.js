/*
 * Liga HubLab RP — artes prontas pra postar: contratação (estilo noite de luta), convocação e escalação.
 * Tudo desenhado no canvas do navegador, nas cores do time, com escudo, nome, número e posição certos.
 * Código original deste projeto. Nada é postado: a pessoa baixa o PNG e posta se quiser.
 *
 * Recorte da foto (tirar o fundo):
 *  - recortarSimples: roda aqui mesmo, sem baixar nada; funciona bem com foto de fundo liso (parede, céu, tela verde).
 *  - recortarIA: usa o MediaPipe Image Segmenter (Google, licença Apache-2.0) rodando no navegador da pessoa.
 *    Baixa o código e o modelo na hora (jsdelivr e storage.googleapis.com), não manda a foto pra lugar nenhum e não custa nada.
 *    Se não der pra baixar, cai no recorte simples.
 */
(function (raiz) {
  'use strict';
  var U = (typeof module === 'object' && module.exports) ? require('./uniformes.js') : (raiz && raiz.LigaUniformes);
  var COR = /^#[0-9a-fA-F]{6}$/;
  function cor(c, p) { return COR.test(c || '') ? c : p; }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function luz(hex) { var c = rgb(hex); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function contraste(hex) { return luz(hex) > 0.6 ? '#111111' : '#ffffff'; }
  function misturar(a, b, t) { var x = rgb(a), y = rgb(b); return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(x[i] + (y[i] - x[i]) * t).toString(16)).slice(-2); }).join(''); }
  // a cor de destaque: a secundária, a menos que seja quase igual à primária ou apagada no fundo escuro
  function destaque(c1, c2) { return luz(c2) < 0.22 && luz(c1) < 0.22 ? '#fbbf24' : Math.abs(luz(c1) - luz(c2)) < 0.08 ? misturar(c2, '#ffffff', 0.5) : c2; }

  var ESTILOS = ['luta', 'diagonal', 'neon', 'classico', 'ouro', 'claro'];
  var NOMES_ESTILO = { luta: 'Noite de luta', diagonal: 'Diagonal', neon: 'Neon', classico: 'Clássico', ouro: 'Ouro', claro: 'Claro' };
  var FORMATOS = { feed: [1080, 1350], story: [1080, 1920], quadrado: [1080, 1080] };
  var NOMES_FORMATO = { feed: 'Feed (1080 x 1350)', story: 'Story (1080 x 1920)', quadrado: 'Quadrado (1080 x 1080)' };
  var TIPOS = ['contratacao', 'convocacao', 'escalacao'];
  var NOMES_TIPO = { contratacao: 'Contratação', convocacao: 'Convocação', escalacao: 'Escalação' };
  var NOME_POS = { GOL: 'GOLEIRO', ZAG: 'ZAGUEIRO', LAT: 'LATERAL', VOL: 'VOLANTE', MEI: 'MEIA', ATA: 'ATACANTE' };
  var FONTE = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

  function fonte(peso, px) { return peso + ' ' + Math.round(px) + 'px ' + FONTE; }
  // escreve sem passar da largura: diminui a letra até caber
  function caber(ctx, txt, maxW, px, peso, min) {
    var t = px; ctx.font = fonte(peso, t);
    while (ctx.measureText(txt).width > maxW && t > (min || 20)) { t -= 2; ctx.font = fonte(peso, t); }
    return t;
  }
  function textoContorno(ctx, txt, x, y, preenche, contorno, linha) {
    if (contorno) { ctx.lineJoin = 'round'; ctx.lineWidth = linha || 8; ctx.strokeStyle = contorno; ctx.strokeText(txt, x, y); }
    if (preenche) { ctx.fillStyle = preenche; ctx.fillText(txt, x, y); }
  }

  // ---------- fundos ----------
  function fundo(ctx, W, H, estilo, c1, c2) {
    var d = destaque(c1, c2), g;
    if (estilo === 'claro') {
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(0, H * 0.72); ctx.lineTo(W, H * 0.58); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = d; ctx.beginPath(); ctx.moveTo(0, H * 0.7); ctx.lineTo(W, H * 0.56); ctx.lineTo(W, H * 0.575); ctx.lineTo(0, H * 0.715); ctx.closePath(); ctx.fill();
      return;
    }
    var base = estilo === 'ouro' ? '#0a0805' : estilo === 'neon' ? '#05060d' : misturar(c1, '#000000', estilo === 'luta' ? 0.82 : 0.55);
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    if (estilo === 'luta') {
      // holofote de cima e fumaça na cor do time
      g = ctx.createRadialGradient(W * 0.6, H * 0.3, 10, W * 0.6, H * 0.35, H * 0.75);
      g.addColorStop(0, rgba(c1, 0.95)); g.addColorStop(0.45, rgba(c1, 0.35)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      g = ctx.createRadialGradient(W * 0.15, H * 0.9, 10, W * 0.15, H * 0.9, W * 0.8);
      g.addColorStop(0, rgba(d, 0.45)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // feixes de luz
      ctx.save(); ctx.globalAlpha = 0.09; ctx.fillStyle = '#ffffff';
      [[0.35, -0.1], [0.62, 0.05], [0.85, -0.05]].forEach(function (f) {
        ctx.beginPath(); ctx.moveTo(W * f[0] - 30, 0); ctx.lineTo(W * f[0] + 30, 0); ctx.lineTo(W * (f[0] + f[1]) + 260, H); ctx.lineTo(W * (f[0] + f[1]) - 260, H); ctx.closePath(); ctx.fill();
      });
      ctx.restore();
      // grão
      ctx.save(); ctx.globalAlpha = 0.05; ctx.fillStyle = '#ffffff';
      for (var i = 0; i < 900; i++) { var s = (i * 7919) % 997 / 997, t = (i * 104729) % 991 / 991; ctx.fillRect(s * W, t * H, 2, 2); }
      ctx.restore();
    } else if (estilo === 'diagonal') {
      ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.72, 0); ctx.lineTo(W * 0.38, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      // detalhe na cor de destaque só nas bordas (canto de baixo e a lateral), pra nunca passar por cima de texto
      ctx.fillStyle = d; ctx.beginPath(); ctx.moveTo(W, H * 0.8); ctx.lineTo(W, H); ctx.lineTo(W * 0.84, H); ctx.closePath(); ctx.fill();
      ctx.fillRect(W - 18, 0, 18, H * 0.78); ctx.fillRect(0, 0, 18, H * 0.3);
      ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      for (var k = -6; k < 14; k++) { ctx.beginPath(); ctx.moveTo(k * 90, 0); ctx.lineTo(k * 90 - H * 0.34, H); ctx.stroke(); }
      ctx.restore();
    } else if (estilo === 'neon') {
      ctx.save(); ctx.strokeStyle = rgba(c1, 0.35); ctx.lineWidth = 2;
      for (var y = H * 0.55; y < H; y += 38) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      for (var x = -W; x < W * 2; x += 90) { ctx.beginPath(); ctx.moveTo(W / 2, H * 0.55); ctx.lineTo(x, H); ctx.stroke(); }
      ctx.restore();
      g = ctx.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, W * 0.7);
      g.addColorStop(0, rgba(d, 0.5)); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.shadowColor = c1; ctx.shadowBlur = 40; ctx.strokeStyle = c1; ctx.lineWidth = 10;
      ctx.strokeRect(36, 36, W - 72, H - 72); ctx.restore();
    } else if (estilo === 'ouro') {
      g = ctx.createRadialGradient(W / 2, H * 0.38, 10, W / 2, H * 0.4, H * 0.7);
      g.addColorStop(0, 'rgba(250,204,21,0.45)'); g.addColorStop(0.5, rgba(c1, 0.25)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.strokeStyle = 'rgba(250,204,21,0.8)'; ctx.lineWidth = 6; ctx.strokeRect(40, 40, W - 80, H - 80);
      ctx.lineWidth = 2; ctx.strokeRect(58, 58, W - 116, H - 116); ctx.restore();
    } else { // clássico: degradê com listras da camisa bem de leve
      g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c1); g.addColorStop(1, misturar(c1, '#000000', 0.7));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.globalAlpha = 0.1; ctx.fillStyle = d;
      for (var q = 0; q < W; q += 160) ctx.fillRect(q, 0, 70, H);
      ctx.restore();
    }
  }
  // degradê metálico (estilo cartaz de luta) pra números e títulos grandes
  function metal(ctx, base, y0, y1) {
    if (!ctx.createLinearGradient) return base;
    var g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, misturar(base, '#ffffff', 0.65)); g.addColorStop(0.45, base); g.addColorStop(0.55, misturar(base, '#000000', 0.3)); g.addColorStop(1, misturar(base, '#ffffff', 0.25));
    return g;
  }
  function corTexto(estilo) { return estilo === 'claro' ? '#0f172a' : '#ffffff'; }
  function corOuro(estilo, d) { return estilo === 'ouro' ? '#facc15' : d; }
  // texto de destaque que fica no fundo claro: se a cor de destaque for clara demais, escurece pra dar leitura
  function legivel(estilo, d, c1) { return estilo === 'claro' && luz(d) > 0.6 ? (luz(c1) < 0.5 ? c1 : '#334155') : d; }

  // ---------- o jogador ----------
  // img: canvas ou imagem (recortada ou não). recortada: sem fundo -> desenha solto com brilho; senão num quadro
  function figura(ctx, img, x, y, w, h, op) {
    if (!img) return;
    var iw = img.width || img.naturalWidth || 1, ih = img.height || img.naturalHeight || 1;
    var esc = op.recortada ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih), dw = iw * esc, dh = ih * esc;
    var dx = x + (w - dw) / 2, dy = op.recortada ? y + h - dh : y + (h - dh) / 2;
    ctx.save();
    if (!op.recortada) {
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 40); else ctx.rect(x, y, w, h); ctx.clip();
    }
    if (op.recortada) {
      // contorno de luz na cor de destaque e sombra no chão
      ctx.shadowColor = op.brilho || '#ffffff'; ctx.shadowBlur = 60;
      try { ctx.drawImage(img, dx, dy, dw, dh); } catch (e) { /* imagem ainda carregando */ }
      ctx.shadowBlur = 18; ctx.shadowColor = 'rgba(0,0,0,0.6)';
    }
    try { ctx.drawImage(img, dx, dy, dw, dh); } catch (e) { /* imagem ainda carregando */ }
    ctx.restore();
    if (op.recortada) {
      // apaga o pé da foto num degradê, pra não ficar cortado seco
      var g = ctx.createLinearGradient(0, y + h - h * 0.14, 0, y + h);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, op.chao || 'rgba(0,0,0,0.85)');
      ctx.fillStyle = g; ctx.fillRect(x - 40, y + h - h * 0.14, w + 80, h * 0.14 + 2);
    } else {
      ctx.save(); ctx.lineWidth = 10; ctx.strokeStyle = op.brilho || '#ffffff';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 40); else ctx.rect(x, y, w, h); ctx.stroke(); ctx.restore();
    }
  }
  function escudoEm(ctx, op, x, y, t) { if (!op.escudo) return; ctx.save(); ctx.translate(x, y); try { op.escudo(ctx, t); } catch (e) { /* sem escudo */ } ctx.restore(); }
  function cabecalhoTime(ctx, W, op, y, estilo, d) {
    var c = op.clube || {}, t = 150;
    escudoEm(ctx, op, 70, y, t);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    caber(ctx, String(c.nome || '').toUpperCase(), W - 340, 64, '900', 30);
    textoContorno(ctx, String(c.nome || '').toUpperCase(), 245, y + t * 0.42, corTexto(estilo));
    ctx.font = fonte('700', 32); ctx.fillStyle = legivel(estilo, corOuro(estilo, d), cor(((op.clube || {}).cores || {}).primaria, '#334155'));
    ctx.fillText((op.liga || 'LIGA HUBLAB RP').toUpperCase(), 248, y + t * 0.8);
  }
  function yRodape(H, estilo) { return estilo === 'ouro' || estilo === 'neon' ? H - 76 : H - 44; }
  function rodape(ctx, W, H, op, estilo) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = fonte('600', 30);
    ctx.fillStyle = estilo === 'claro' ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.7)';
    var t = op.liga || 'Liga HubLab RP';
    var ig = op.insta || (op.clube && op.clube.insta) || '';
    ctx.fillText(t + (ig ? '  •  @' + String(ig).replace(/^@/, '') : ''), W / 2, yRodape(H, estilo)); // dentro da moldura, sem cruzar a linha
  }
  function camisaNumero(ctx, x, y, l, numero, c, estiloModelo) {
    var c1 = cor(c.primaria, '#1d4ed8'), c2 = cor(c.secundaria, '#ffffff');
    var a = l * 1.02, X = x - l / 2, Y = y - a / 2;
    ctx.save();
    if (U && U.contorno) { U.contorno(ctx, X, Y, l, a); ctx.save(); ctx.clip(); U.pintar2D(ctx, X, Y, l, a, estiloModelo || 'lisa', c1, c2); ctx.restore(); U.contorno(ctx, X, Y, l, a); }
    else { ctx.beginPath(); ctx.rect(X + l * 0.2, Y, l * 0.6, a); ctx.fillStyle = c1; ctx.fill(); }
    ctx.lineWidth = Math.max(2, l / 22); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = fonte('900', l * 0.42);
    textoContorno(ctx, String(numero == null ? '' : numero), x, y + a * 0.1, contraste(c1) === '#111111' ? '#111111' : '#ffffff', contraste(c1) === '#111111' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.65)', l / 14);
    ctx.restore();
  }

  // ---------- contratação ----------
  // op: { estilo, clube:{nome,sigla,cores,insta,uniforme}, escudo(ctx,t), jogador:{nome,numero,pos,img,recortada}, vindoDe, titulo, texto, insta }
  function desenharContratacao(ctx, W, H, op) {
    op = op || {}; var est = ESTILOS.indexOf(op.estilo) >= 0 ? op.estilo : 'luta', c = (op.clube && op.clube.cores) || {};
    var c1 = cor(c.primaria, '#1e293b'), c2 = cor(c.secundaria, '#fbbf24'), d = destaque(c1, c2), j = op.jogador || {}, ouro = corOuro(est, d);
    ctx.save(); fundo(ctx, W, H, est, c1, c2);
    var tit = String(op.titulo || 'CONTRATADO').toUpperCase();
    // palavra gigante atrás do jogador, vazada
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var px = caber(ctx, tit, W * 0.98, 300, '900', 120); ctx.globalAlpha = est === 'claro' ? 0.12 : 0.18;
    ctx.lineWidth = 6; ctx.strokeStyle = est === 'claro' ? c1 : '#ffffff'; ctx.strokeText(tit, W / 2, H * 0.36);
    ctx.globalAlpha = 1; ctx.restore();
    cabecalhoTime(ctx, W, op, 60, est, d);
    // jogador grande
    var yT = H - 440, top = 230, alt = yT - top + 30, larg = W * 0.86;
    figura(ctx, j.img, (W - larg) / 2 + (j.recortada ? W * 0.08 : 0), top, j.recortada ? larg : larg * 0.84, alt, { recortada: !!j.recortada, brilho: d, chao: est === 'claro' ? rgba(c1, 0.9) : 'rgba(0,0,0,0.9)' });
    // número grande ao lado
    if (j.numero != null && j.numero !== '') {
      ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = fonte('900', 200);
      textoContorno(ctx, String(j.numero), 56, yT - 70, metal(ctx, ouro, yT - 250, yT - 70), 'rgba(0,0,0,0.55)', 10);
      ctx.restore();
    }
    if (est !== 'claro') { var sb = ctx.createLinearGradient(0, yT - 60, 0, H); sb.addColorStop(0, 'rgba(0,0,0,0)'); sb.addColorStop(0.3, 'rgba(0,0,0,0.65)'); sb.addColorStop(1, 'rgba(0,0,0,0.85)'); ctx.fillStyle = sb; ctx.fillRect(0, yT - 60, W, H - yT + 60); }
    // faixa do título
    var alturaFaixa = 130;
    ctx.save(); ctx.fillStyle = est === 'claro' ? '#0f172a' : ouro; ctx.translate(0, yT);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, -36); ctx.lineTo(W, alturaFaixa - 36); ctx.lineTo(0, alturaFaixa); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    caber(ctx, tit, W * 0.9, 110, '900', 50);
    ctx.fillStyle = est === 'claro' ? '#ffffff' : contraste(ouro); ctx.fillText(tit, W / 2, yT + alturaFaixa / 2 - 14);
    // nome e posição
    var nome = String(j.nome || 'JOGADOR').toUpperCase();
    caber(ctx, nome, W * 0.9, 96, '900', 40);
    textoContorno(ctx, nome, W / 2, yT + alturaFaixa + 70, corTexto(est) === '#0f172a' ? '#ffffff' : '#ffffff', 'rgba(0,0,0,0.55)', 10);
    ctx.font = fonte('700', 40); ctx.fillStyle = est === 'claro' ? '#ffffff' : ouro;
    var linha = [NOME_POS[j.pos] || j.pos || '', j.numero != null && j.numero !== '' ? 'CAMISA ' + j.numero : ''].filter(Boolean).join('  •  ');
    if (linha) ctx.fillText(linha, W / 2, yT + alturaFaixa + 140);
    var sub = op.texto || (op.vindoDe ? 'Chega do ' + op.vindoDe + ' pra vestir a nossa camisa' : 'Bem-vindo ao ' + ((op.clube && op.clube.nome) || 'time'));
    ctx.font = fonte('500', 34); ctx.fillStyle = 'rgba(255,255,255,0.9)';
    if (yT + alturaFaixa + 200 < yRodape(H, est) - 48) ctx.fillText(sub.slice(0, 70), W / 2, yT + alturaFaixa + 200);
    rodape(ctx, W, H, op, est);
    ctx.restore();
  }

  // ---------- convocação ----------
  // op: como contratação + jogo:{ adversario, data, hora, local } e escudoAdv(ctx,t) opcional
  function desenharConvocacao(ctx, W, H, op) {
    op = op || {}; var est = ESTILOS.indexOf(op.estilo) >= 0 ? op.estilo : 'neon', c = (op.clube && op.clube.cores) || {};
    var c1 = cor(c.primaria, '#1e293b'), c2 = cor(c.secundaria, '#fbbf24'), d = destaque(c1, c2), j = op.jogador || {}, jg = op.jogo || {}, ouro = corOuro(est, d);
    ctx.save(); fundo(ctx, W, H, est, c1, c2);
    cabecalhoTime(ctx, W, op, 60, est, d);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tit = String(op.titulo || 'CONVOCADO').toUpperCase();
    caber(ctx, tit, W * 0.9, 150, '900', 60);
    ctx.save(); ctx.shadowColor = d; ctx.shadowBlur = est === 'neon' ? 40 : 0;
    textoContorno(ctx, tit, W / 2, 300, est === 'claro' ? c1 : '#ffffff', est === 'claro' ? null : rgba(d, 0.9), 6); ctx.restore();
    var top = 380, alt = H - 380 - (op.jogo && op.jogo.adversario ? 540 : 360);
    figura(ctx, j.img, W * 0.12, top, W * 0.76, alt, { recortada: !!j.recortada, brilho: d, chao: est === 'claro' ? rgba(c1, 0.9) : 'rgba(0,0,0,0.9)' });
    // placa com número e nome
    var yP = top + alt + 20;
    ctx.save(); ctx.fillStyle = est === 'claro' ? '#0f172a' : 'rgba(0,0,0,0.55)';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(W * 0.08, yP, W * 0.84, 170, 28); else ctx.rect(W * 0.08, yP, W * 0.84, 170); ctx.fill();
    ctx.fillStyle = ouro; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(W * 0.08, yP, 190, 170, [28, 0, 0, 28]); else ctx.rect(W * 0.08, yP, 190, 170); ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center'; ctx.font = fonte('900', 110); ctx.fillStyle = contraste(ouro);
    ctx.fillText(String(j.numero == null ? '' : j.numero), W * 0.08 + 95, yP + 92);
    ctx.textAlign = 'left'; var nome = String(j.nome || 'JOGADOR').toUpperCase();
    caber(ctx, nome, W * 0.84 - 240, 76, '900', 34); ctx.fillStyle = '#ffffff'; ctx.fillText(nome, W * 0.08 + 220, yP + 66);
    ctx.font = fonte('700', 36); ctx.fillStyle = ouro; ctx.fillText(NOME_POS[j.pos] || j.pos || '', W * 0.08 + 222, yP + 128);
    // o jogo
    var yJ = yP + 220;
    if (jg.adversario && yJ < H - 90) {
      ctx.textAlign = 'center'; ctx.font = fonte('800', 44); ctx.fillStyle = est === 'claro' ? '#ffffff' : '#ffffff';
      var linhaJogo = String((op.clube && op.clube.sigla) || '').toUpperCase() + '  x  ' + String(jg.adversario).toUpperCase();
      // confronto: o nosso escudo, o X e o do adversário, lado a lado (nada por cima de nada)
      escudoEm(ctx, op, W / 2 - 150, yJ - 30, 90);
      ctx.font = fonte('900', 60); textoContorno(ctx, 'X', W / 2, yJ + 15, ouro, 'rgba(0,0,0,0.5)', 6);
      if (op.escudoAdv) escudoEm(ctx, { escudo: op.escudoAdv }, W / 2 + 60, yJ - 30, 90);
      yJ += 90; ctx.fillStyle = '#ffffff';
      caber(ctx, linhaJogo, W * 0.86, 48, '800', 28); ctx.fillText(linhaJogo, W / 2, yJ + 10);
      var quando = [jg.data, jg.hora, jg.local].filter(Boolean).join('  •  ');
      if (quando && yJ + 64 < yRodape(H, est) - 44) { ctx.font = fonte('600', 34); ctx.fillStyle = ouro; ctx.fillText(quando.slice(0, 60), W / 2, yJ + 64); }
    } else if (op.texto && yJ < H - 90) {
      ctx.textAlign = 'center'; ctx.font = fonte('600', 38); ctx.fillStyle = '#ffffff'; ctx.fillText(String(op.texto).slice(0, 60), W / 2, yJ + 10);
    }
    rodape(ctx, W, H, op, est);
    ctx.restore();
  }

  // ---------- escalação ----------
  // op: { estilo, clube, escudo, formacao, titulares:[{nome,numero,pos,x,y}] (x = 0 gol .. 1 ataque, y = 0..1 de lado a lado),
  //       reservas:[{nome,numero}], treinador, jogo:{adversario,data,hora,local}, uniforme:{modelo} }
  function desenharEscalacao(ctx, W, H, op) {
    op = op || {}; var est = ESTILOS.indexOf(op.estilo) >= 0 ? op.estilo : 'classico', c = (op.clube && op.clube.cores) || {};
    var c1 = cor(c.primaria, '#1e293b'), c2 = cor(c.secundaria, '#fbbf24'), d = destaque(c1, c2), ouro = corOuro(est, d);
    var modelo = (op.uniforme && op.uniforme.modelo) || (op.clube && op.clube.uniforme && op.clube.uniforme.modelo) || 'lisa';
    ctx.save(); fundo(ctx, W, H, est, c1, c2);
    cabecalhoTime(ctx, W, op, 50, est, d);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tit = String(op.titulo || 'ESCALAÇÃO').toUpperCase();
    caber(ctx, tit, W * 0.8, 92, '900', 40); textoContorno(ctx, tit, W / 2, 262, est === 'claro' ? c1 : '#ffffff', est === 'claro' ? null : 'rgba(0,0,0,0.4)', 6);
    var jg = op.jogo || {}, sub = [jg.adversario ? 'x ' + String(jg.adversario).toUpperCase() : '', jg.data, jg.hora].filter(Boolean).join('  •  ');
    if (op.formacao) sub = (sub ? sub + '  •  ' : '') + op.formacao;
    if (sub) { ctx.font = fonte('700', 34); ctx.fillStyle = legivel(est, ouro, c1); ctx.fillText(sub.slice(0, 64), W / 2, 330); }
    // campo visto de cima, com o ataque pra cima
    var reservas = (op.reservas || []).slice(0, 12), temRes = reservas.length > 0 || op.treinador;
    var cx = 70, cy = 370, cw = W - 140, ch = H - cy - (temRes ? 260 : 120);
    ctx.save();
    ctx.fillStyle = est === 'claro' ? '#15803d' : 'rgba(255,255,255,0.06)';
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx, cy, cw, ch, 26); else ctx.rect(cx, cy, cw, ch); ctx.fill();
    ctx.strokeStyle = est === 'claro' ? 'rgba(255,255,255,0.8)' : rgba(d, 0.55); ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy + ch / 2); ctx.lineTo(cx + cw, cy + ch / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + cw / 2, cy + ch / 2, cw * 0.13, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(cx + cw * 0.25, cy + ch - ch * 0.15, cw * 0.5, ch * 0.15); ctx.strokeRect(cx + cw * 0.25, cy, cw * 0.5, ch * 0.15);
    ctx.restore();
    var tit2 = op.titulares || [], n = tit2.length, l = n > 7 ? 92 : 110;
    tit2.forEach(function (p) {
      var px = cx + cw * (0.08 + 0.84 * (p.y == null ? 0.5 : p.y)), py = cy + ch * (0.93 - 0.86 * Math.min(1, (p.x == null ? 0.5 : p.x) / 0.72));
      camisaNumero(ctx, px, py, l, p.numero, c, modelo);
      var nome = String(p.nome || '').toUpperCase().split(/\s+/).slice(-1)[0] || '';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      caber(ctx, nome, l * 1.9, 30, '800', 18);
      var wTxt = ctx.measureText(nome).width + 22;
      ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(px - wTxt / 2, py + l * 0.56, wTxt, 40, 10); else ctx.rect(px - wTxt / 2, py + l * 0.56, wTxt, 40); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillText(nome, px, py + l * 0.56 + 21);
    });
    // banco e treinador
    if (temRes) {
      var yb = cy + ch + 40; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = fonte('800', 32); ctx.fillStyle = ouro; ctx.fillText('BANCO', cx, yb + 10);
      ctx.font = fonte('600', 28); ctx.fillStyle = est === 'claro' ? '#ffffff' : 'rgba(255,255,255,0.9)';
      var linhas = [], at = '';
      reservas.forEach(function (r) { var t = (r.numero != null && r.numero !== '' ? r.numero + ' ' : '') + String(r.nome || '').split(/\s+/).slice(-1)[0]; var nt = at ? at + '   ' + t : t; if (ctx.measureText(nt).width > cw && at) { linhas.push(at); at = t; } else at = nt; });
      if (at) linhas.push(at);
      linhas.slice(0, 3).forEach(function (ln, i) { ctx.fillText(ln, cx, yb + 56 + i * 40); });
      if (op.treinador) { ctx.textAlign = 'right'; ctx.font = fonte('700', 30); ctx.fillStyle = ouro; ctx.fillText('TÉCNICO: ' + String(op.treinador).toUpperCase().slice(0, 30), cx + cw, yb + 10); }
    }
    rodape(ctx, W, H, op, est);
    ctx.restore();
  }

  function desenhar(tipo, ctx, W, H, op) {
    if (tipo === 'convocacao') return desenharConvocacao(ctx, W, H, op);
    if (tipo === 'escalacao') return desenharEscalacao(ctx, W, H, op);
    return desenharContratacao(ctx, W, H, op);
  }
  function descrever(tipo, op) {
    op = op || {}; var j = op.jogador || {}, cl = (op.clube && op.clube.nome) || 'time';
    if (tipo === 'escalacao') {
      return 'Arte de escalação do ' + cl + (op.formacao ? ' no ' + op.formacao : '') + ': ' +
        (op.titulares || []).map(function (p) { return p.numero + ' ' + p.nome; }).join(', ') + '.' +
        ((op.reservas || []).length ? ' Banco: ' + op.reservas.map(function (p) { return p.numero + ' ' + p.nome; }).join(', ') + '.' : '') +
        (op.treinador ? ' Técnico: ' + op.treinador + '.' : '');
    }
    var base = (tipo === 'convocacao' ? 'Arte de convocação' : 'Arte de contratação') + ' estilo ' + (NOMES_ESTILO[op.estilo] || '') + ': ' +
      (j.nome || 'jogador') + ', camisa ' + (j.numero == null ? '' : j.numero) + ', ' + (NOME_POS[j.pos] || j.pos || '').toLowerCase() + ', ' + cl + '.';
    if (tipo === 'convocacao' && op.jogo && op.jogo.adversario) base += ' Jogo contra ' + op.jogo.adversario + (op.jogo.data ? ' em ' + op.jogo.data : '') + '.';
    return base + (j.img ? (j.recortada ? ' Foto recortada, sem fundo.' : ' Com a foto.') : ' Sem foto.');
  }

  // ---------- recorte da foto ----------
  function canvasDe(img, max) {
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight, e = Math.min(1, (max || 900) / Math.max(iw, ih));
    var cv = (raiz && raiz.document) ? raiz.document.createElement('canvas') : null; if (!cv) return null;
    cv.width = Math.max(1, Math.round(iw * e)); cv.height = Math.max(1, Math.round(ih * e));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); return cv;
  }
  // tira o fundo parecido com as bordas (parede lisa, céu, tela verde): enche a partir das beiradas
  function recortarSimplesDados(dados, w, h, tolerancia) {
    var px = dados.data, tol = (tolerancia || 42), tol2 = tol * tol * 3, fora = new Uint8Array(w * h), fila = new Int32Array(w * h), ini = 0, fim = 0;
    // cor do fundo: média dos cantos
    function corEm(i) { return [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]; }
    var amostras = []; for (var t = 0; t < w; t += Math.max(1, (w / 20) | 0)) { amostras.push(corEm(t), corEm((h - 1) * w + t)); }
    for (var s = 0; s < h; s += Math.max(1, (h / 20) | 0)) { amostras.push(corEm(s * w), corEm(s * w + w - 1)); }
    function parecido(i) {
      var r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      for (var k = 0; k < amostras.length; k++) { var a = amostras[k], dr = r - a[0], dg = g - a[1], db = b - a[2]; if (dr * dr + dg * dg + db * db < tol2) return true; }
      return false;
    }
    function por(i) { if (!fora[i] && parecido(i)) { fora[i] = 1; fila[fim++] = i; } }
    for (var x = 0; x < w; x++) { por(x); por((h - 1) * w + x); }
    for (var y = 0; y < h; y++) { por(y * w); por(y * w + w - 1); }
    while (ini < fim) {
      var i = fila[ini++], xx = i % w, yy = (i / w) | 0;
      if (xx > 0) por(i - 1); if (xx < w - 1) por(i + 1); if (yy > 0) por(i - w); if (yy < h - 1) por(i + w);
    }
    // borda suave: pixel do jogador vizinho do fundo fica meio transparente
    for (var p = 0; p < w * h; p++) {
      if (fora[p]) { px[p * 4 + 3] = 0; continue; }
      var xq = p % w, yq = (p / w) | 0, viz = 0;
      if (xq > 0 && fora[p - 1]) viz++; if (xq < w - 1 && fora[p + 1]) viz++; if (yq > 0 && fora[p - w]) viz++; if (yq < h - 1 && fora[p + w]) viz++;
      if (viz) px[p * 4 + 3] = Math.round(px[p * 4 + 3] * (1 - viz * 0.22));
    }
    var tirado = 0; for (var z = 0; z < w * h; z++) tirado += fora[z];
    return tirado / (w * h);
  }
  function recortarSimples(img, tolerancia) {
    var cv = canvasDe(img); if (!cv) return null;
    var ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height);
    var tirou = recortarSimplesDados(d, cv.width, cv.height, tolerancia);
    ctx.putImageData(d, 0, 0);
    return { canvas: cortarSobra(cv), tirou: tirou };
  }
  // corta o espaço vazio em volta, pra figura ficar do tamanho certo na arte
  function cortarSobra(cv) {
    var ctx = cv.getContext('2d'), w = cv.width, h = cv.height, d = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return cv;
    var n = raiz.document.createElement('canvas'); n.width = x1 - x0 + 1; n.height = y1 - y0 + 1;
    n.getContext('2d').drawImage(cv, x0, y0, n.width, n.height, 0, 0, n.width, n.height); return n;
  }
  var MP_VERSAO = '0.10.14';
  var MP_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + MP_VERSAO;
  var MP_MODELO = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  var segmentador = null;
  function prepararIA() {
    if (segmentador) return Promise.resolve(segmentador);
    return import(MP_URL + '/vision_bundle.mjs').then(function (mp) {
      return mp.FilesetResolver.forVisionTasks(MP_URL + '/wasm').then(function (fs) {
        return mp.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: MP_MODELO }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
      });
    }).then(function (s) { segmentador = s; return s; });
  }
  // recorte com IA no próprio navegador; se falhar, faz o simples
  function recortarIA(img) {
    var cv = canvasDe(img, 1024); if (!cv) return Promise.reject(new Error('sem canvas'));
    return prepararIA().then(function (seg) {
      var r = seg.segment(cv), m = r.confidenceMasks && r.confidenceMasks[0];
      if (!m) throw new Error('sem máscara');
      var alfa = m.getAsFloat32Array(), ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height);
      // 30/12: borda mais generosa (o modelo às vezes apaga o alto da testa e o cabelo): engorda a máscara uns pixels
      // e só depois suaviza, pra não cortar a cabeça nem deixar serrilhado
      var W0 = cv.width, H0 = cv.height, raio = Math.max(2, Math.round(Math.max(W0, H0) / 220)), tmp = new Float32Array(alfa.length), mx = new Float32Array(alfa.length), x, y, k, v;
      for (y = 0; y < H0; y++) for (x = 0; x < W0; x++) { v = 0; for (k = -raio; k <= raio; k++) { var xx = x + k; if (xx >= 0 && xx < W0) { var q = alfa[y * W0 + xx]; if (q > v) v = q; } } tmp[y * W0 + x] = v; }
      for (x = 0; x < W0; x++) for (y = 0; y < H0; y++) { v = 0; for (k = -raio; k <= raio; k++) { var yy = y + k; if (yy >= 0 && yy < H0) { var q2 = tmp[yy * W0 + x]; if (q2 > v) v = q2; } } mx[y * W0 + x] = v; }
      for (var i = 0; i < alfa.length; i++) { var a = Math.max(0, Math.min(1, (Math.max(alfa[i], mx[i] * 0.85) - 0.15) / 0.45)); d.data[i * 4 + 3] = Math.round(d.data[i * 4 + 3] * a); }
      ctx.putImageData(d, 0, 0); if (r.close) r.close();
      return { canvas: cortarSobra(cv), modo: 'ia' };
    }).catch(function () {
      var s = recortarSimples(img); if (!s) throw new Error('sem recorte');
      return { canvas: s.canvas, modo: 'simples', tirou: s.tirou };
    });
  }

  // os 11 (ou 7, ou 5) no campinho, a partir do que o painel já calcula
  function titularesDaEscalacao(escalacao, formacoes, formacao, elenco) {
    var slots = (formacoes && formacoes[formacao]) || [];
    return (escalacao || []).map(function (e, i) {
      var s = slots[e.lugar != null ? e.lugar : i] || ['', 0.5, 0.5], j = (elenco || []).filter(function (x) { return x.id === e.id; })[0] || {};
      return { nome: e.nome, numero: j.numero != null ? j.numero : '', pos: s[0] || e.pos, x: s[1], y: s[2] };
    });
  }

  var api = { ESTILOS: ESTILOS, NOMES_ESTILO: NOMES_ESTILO, FORMATOS: FORMATOS, NOMES_FORMATO: NOMES_FORMATO, TIPOS: TIPOS, NOMES_TIPO: NOMES_TIPO,
              desenhar: desenhar, desenharContratacao: desenharContratacao, desenharConvocacao: desenharConvocacao, desenharEscalacao: desenharEscalacao,
              descrever: descrever, recortarSimples: recortarSimples, recortarSimplesDados: recortarSimplesDados, recortarIA: recortarIA,
              titularesDaEscalacao: titularesDaEscalacao, destaque: destaque };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaArtes = api;
})(typeof window !== 'undefined' ? window : null);
