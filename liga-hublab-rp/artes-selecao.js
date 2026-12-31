/*
 * Liga HubLab RP: artes no estilo "Seleção" (07/12). Fundo claro com recortes na cor do time, título gigante em letra
 * estreita, listas por posição em faixas com ícone, escudo e bandeira grandes. Mais três artes novas:
 *   lista       - convocação em lista (goleiros, zagueiros, meias, atacantes) com o técnico
 *   numeracoes  - grade de camisas com o nome e o número de cada um
 *   fimDeJogo   - placar final com as bandeiras, gols, assistências e o melhor em campo
 * Estende o artes-time.js (window.LigaArtes). Tudo desenhado aqui no aparelho; nada é postado.
 * Letra: Anton (SIL Open Font License 1.1, ver TERCEIROS.md), em fontes/anton.woff2. Sem ela, usa Impact/Arial Narrow.
 * Código original deste projeto (o estilo foi inspirado em referências mandadas pelo dono da liga; nada copiado).
 */
(function (raiz) {
  'use strict';
  var AT = raiz && raiz.LigaArtes; if (!AT) return;
  var U = raiz.LigaUniformes || null;
  var COR = /^#[0-9a-fA-F]{6}$/;
  function cor(c, p) { return COR.test(c || '') ? c : p; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function luz(h) { var c = rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function sat(h) { var c = rgb(h), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c); return mx ? (mx - mn) / mx : 0; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function contraste(h) { return luz(h) > 0.6 ? '#111111' : '#ffffff'; }
  // a cor forte do time (a que aparece bem no fundo branco)
  function forte(c1, c2) {
    var ok = function (h) { return luz(h) < 0.78; };
    if (ok(c1) && ok(c2)) return sat(c2) > sat(c1) + 0.25 ? c2 : c1;
    return ok(c1) ? c1 : (ok(c2) ? c2 : '#b91c1c');
  }
  var FC = '"LigaCondensada", Impact, "Arial Narrow", "Roboto Condensed", sans-serif';
  var FT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
  function fc(px) { return Math.round(px) + 'px ' + FC; }
  function ft(peso, px) { return peso + ' ' + Math.round(px) + 'px ' + FT; }

  // carrega a letra estreita uma vez; quem desenha pode pedir pra redesenhar quando ela chegar
  var esperando = [], fonteOk = false;
  (function () {
    if (!raiz.document || !raiz.FontFace || !raiz.document.fonts) return;
    var s = raiz.document.currentScript, base = s && s.src ? s.src.replace(/[^/]*$/, '') : '';
    try {
      new raiz.FontFace('LigaCondensada', 'url(' + base + 'fontes/anton.woff2) format("woff2")').load().then(function (f) {
        raiz.document.fonts.add(f); fonteOk = true; esperando.splice(0).forEach(function (cb) { try { cb(); } catch (e) { /* segue */ } });
      }).catch(function () { /* fica a Impact */ });
    } catch (e) { /* navegador antigo */ }
  })();
  function preparar(cb) { if (fonteOk) return; if (cb) esperando.push(cb); }

  function novoCanvas(w, h) {
    var c = raiz.document && raiz.document.createElement ? raiz.document.createElement('canvas') : null;
    if (c) { c.width = w; c.height = h; } return c;
  }
  function caberC(ctx, txt, maxW, px, min) { var t = px; ctx.font = fc(t); while (ctx.measureText(txt).width > maxW && t > (min || 20)) { t -= 2; ctx.font = fc(t); } return t; }
  function caberT(ctx, txt, maxW, px, peso, min) { var t = px; ctx.font = ft(peso, t); while (ctx.measureText(txt).width > maxW && t > (min || 14)) { t -= 1; ctx.font = ft(peso, t); } return t; }
  function espacado(ctx, txt, x, y, esp, alinha) { // letras separadas, como "C O N V O C A Ç Ã O"
    var w = 0, i, l = String(txt).split(''); for (i = 0; i < l.length; i++) w += ctx.measureText(l[i]).width + (i < l.length - 1 ? esp : 0);
    var cx = alinha === 'center' ? x - w / 2 : (alinha === 'right' ? x - w : x), a = ctx.textAlign; ctx.textAlign = 'left';
    for (i = 0; i < l.length; i++) { ctx.fillText(l[i], cx, y); cx += ctx.measureText(l[i]).width + esp; }
    ctx.textAlign = a; return w;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function escudoEm(ctx, fn, x, y, t) { if (!fn) return false; ctx.save(); ctx.translate(x, y); try { fn(ctx, t); } catch (e) { /* sem escudo */ } ctx.restore(); return true; }
  function bandeiraEm(ctx, fn, x, y, w, h) {
    if (!fn) return false; var c = novoCanvas(w, h); if (!c) return false;
    try { fn(c.getContext('2d'), w, h); } catch (e) { return false; }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.drawImage(c, x, y, w, h); ctx.restore();
    ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.strokeRect(x, y, w, h); ctx.restore(); return true;
  }

  // ---------- fundo claro com recortes na cor do time ----------
  function fundoClaro(ctx, W, H, acc, op) {
    ctx.fillStyle = '#f4f5f7'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e9ecf1'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // escudo bem apagado ao fundo
    if (op.escudo) { ctx.save(); ctx.globalAlpha = 0.06; escudoEm(ctx, op.escudo, W * 0.18, H * 0.3, W * 0.64); ctx.restore(); }
    ctx.fillStyle = acc;
    // cunhas diagonais nos cantos
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.2, 0); ctx.lineTo(0, H * 0.13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.86, 0); ctx.lineTo(W, H * 0.09); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, H); ctx.lineTo(W * 0.72, H); ctx.lineTo(W, H * 0.8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W * 0.16, H); ctx.lineTo(0, H * 0.9); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.moveTo(W, H * 0.62); ctx.lineTo(W, H * 0.78); ctx.lineTo(W * 0.62, H); ctx.lineTo(W * 0.48, H); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }
  function fundoEscuro(ctx, W, H, acc) {
    ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(W * 0.3, H * 0.45, 40, W * 0.3, H * 0.45, W * 0.9); g.addColorStop(0, rgba(acc, 0.55)); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rgba(acc, 0.85);
    for (var i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(W * (0.5 + i * 0.12), 0); ctx.lineTo(W * (0.56 + i * 0.12), 0); ctx.lineTo(W * (0.3 + i * 0.12), H); ctx.lineTo(W * (0.24 + i * 0.12), H); ctx.closePath(); ctx.globalAlpha = 0.07; ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  // ---------- ícones das posições (desenho próprio) ----------
  function icone(ctx, tipo, x, y, t, c) {
    ctx.save(); ctx.translate(x, y); ctx.scale(t / 40, t / 40); ctx.fillStyle = c; ctx.strokeStyle = c; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    if (tipo === 'GOL') { // luva
      ctx.beginPath(); ctx.moveTo(8, 38); ctx.lineTo(8, 20); ctx.lineTo(6, 10); ctx.quadraticCurveTo(6, 6, 10, 7); ctx.lineTo(13, 17);
      ctx.lineTo(13, 4); ctx.quadraticCurveTo(16, 1, 18, 4); ctx.lineTo(18, 16); ctx.lineTo(19, 2); ctx.quadraticCurveTo(22, -1, 24, 2); ctx.lineTo(24, 16);
      ctx.lineTo(26, 5); ctx.quadraticCurveTo(29, 3, 30, 6); ctx.lineTo(30, 20); ctx.lineTo(34, 14); ctx.quadraticCurveTo(37, 13, 37, 17); ctx.lineTo(30, 30); ctx.lineTo(30, 38); ctx.closePath(); ctx.stroke();
    } else if (tipo === 'ZAG') { // escudinho
      ctx.beginPath(); ctx.moveTo(20, 3); ctx.lineTo(35, 9); ctx.lineTo(33, 25); ctx.quadraticCurveTo(28, 34, 20, 38); ctx.quadraticCurveTo(12, 34, 7, 25); ctx.lineTo(5, 9); ctx.closePath(); ctx.stroke();
    } else if (tipo === 'MEI') { // bola
      ctx.beginPath(); ctx.arc(20, 20, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); for (var k = 0; k < 5; k++) { var a = -Math.PI / 2 + k * Math.PI * 2 / 5; ctx.lineTo(20 + Math.cos(a) * 7, 20 + Math.sin(a) * 7); } ctx.closePath(); ctx.fill();
    } else { // chuteira
      ctx.beginPath(); ctx.moveTo(4, 14); ctx.lineTo(16, 14); ctx.lineTo(18, 22); ctx.quadraticCurveTo(30, 22, 36, 27); ctx.quadraticCurveTo(38, 31, 34, 32); ctx.lineTo(4, 32); ctx.closePath(); ctx.fill();
      for (var s = 0; s < 4; s++) ctx.fillRect(7 + s * 8, 33, 4, 4);
    }
    ctx.restore();
  }
  var GRUPOS = [['GOL', 'GOLEIROS'], ['ZAG', 'ZAGUEIROS'], ['MEI', 'MEIAS'], ['ATA', 'ATACANTES']];
  var NOME_POS = { GOL: 'GOLEIRO', ZAG: 'ZAGUEIRO', LAT: 'LATERAL', LE: 'LATERAL', LD: 'LATERAL', VOL: 'VOLANTE', MEI: 'MEIA', MC: 'MEIA', PE: 'PONTA', PD: 'PONTA', ATA: 'ATACANTE', CA: 'CENTROAVANTE' };
  function grupoDe(pos) { pos = String(pos || '').toUpperCase(); if (pos === 'GOL') return 'GOL'; if (pos === 'ZAG' || pos === 'LAT' || pos === 'LE' || pos === 'LD') return 'ZAG'; if (pos === 'VOL' || pos === 'MEI' || pos === 'MC') return 'MEI'; return 'ATA'; }
  function porGrupo(elenco) { var r = { GOL: [], ZAG: [], MEI: [], ATA: [] }; (elenco || []).forEach(function (j) { r[grupoDe(j.pos)].push(j); }); return r; }
  function sobrenome(n) { var p = String(n || '').trim().split(/\s+/); return p.length > 1 && p[p.length - 1].length > 2 ? p.slice(-2).join(' ') : p.join(' '); }

  function faixa(ctx, x, y, w, h, acc, tipo, txt) {
    ctx.save(); ctx.fillStyle = acc; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - h * 0.35, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    icone(ctx, tipo, x + 12, y + h * 0.16, h * 0.68, contraste(acc));
    ctx.fillStyle = contraste(acc); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; caberC(ctx, txt, w - h - 30, h * 0.72, 18); ctx.fillText(txt, x + h + 6, y + h * 0.54);
    ctx.restore();
  }
  function blocoGrupo(ctx, x, y, w, acc, g, nomeG, lista, px, comPos) {
    var hF = Math.round(px * 1.9); faixa(ctx, x, y, w, hF, acc, g, nomeG);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; var yy = y + hF + px * 1.35;
    lista.forEach(function (j) {
      var t = '• ' + String(j.nome || '').toUpperCase() + (comPos && j.pos ? ' (' + String(j.pos).toUpperCase() + ')' : '');
      caberT(ctx, t, w - 10, px, '800', 14); ctx.fillStyle = '#1f2430'; ctx.fillText(t, x + 8, yy); yy += px * 1.3;
    });
    return yy - y;
  }
  // tira a sobra transparente em volta do boneco recortado (fica guardado na própria imagem)
  function aparar(img) {
    var iw = img.width || img.naturalWidth || 1, ih = img.height || img.naturalHeight || 1, r = { sx: 0, sy: 0, sw: iw, sh: ih };
    if (img.__aparo) return img.__aparo;
    try {
      var c = novoCanvas(iw, ih), x = c.getContext('2d'); x.drawImage(img, 0, 0);
      var d = x.getImageData(0, 0, iw, ih).data, x0 = iw, y0 = ih, x1 = -1, y1 = -1, i, j;
      for (j = 0; j < ih; j += 2) for (i = 0; i < iw; i += 2) if (d[(j * iw + i) * 4 + 3] > 20) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
      if (x1 > x0 && y1 > y0) r = { sx: x0, sy: y0, sw: Math.min(iw - x0, x1 - x0 + 2), sh: Math.min(ih - y0, y1 - y0 + 2) };
    } catch (e) { /* imagem de outro site: usa inteira */ }
    try { img.__aparo = r; } catch (e2) { /* segue */ }
    return r;
  }
  function figuraSel(ctx, img, x, y, w, h, recortada, acc, alinha) {
    if (!img) return;
    var iw = img.width || img.naturalWidth || 1, ih = img.height || img.naturalHeight || 1;
    ctx.save();
    if (recortada) {
      var a = aparar(img), e = Math.min(w / a.sw, h / a.sh), dw = a.sw * e, dh = a.sh * e;
      var dx = alinha === 'esquerda' ? x : (alinha === 'centro' ? x + (w - dw) / 2 : x + w - dw);
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetX = -10;
      try { ctx.drawImage(img, a.sx, a.sy, a.sw, a.sh, dx, y + h - dh, dw, dh); } catch (e1) { /* carregando */ }
    } else { // foto com fundo: num recorte em diagonal
      var e2 = Math.max(w / iw, h / ih), dw2 = iw * e2, dh2 = ih * e2;
      ctx.beginPath(); ctx.moveTo(x + w * 0.18, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.clip();
      try { ctx.drawImage(img, x + (w - dw2) / 2, y + (h - dh2) / 2, dw2, dh2); } catch (e3) { /* carregando */ }
      ctx.restore(); ctx.save(); ctx.strokeStyle = acc; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x + w * 0.18, y); ctx.lineTo(x, y + h); ctx.stroke();
    }
    ctx.restore();
  }
  function rodapeSel(ctx, W, H, op, acc, txt) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    if (txt) { ctx.fillStyle = acc; caberC(ctx, txt, W * 0.7, 64, 24); ctx.save(); ctx.translate(W / 2, H - 92); ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.fillText(txt, 0, 0); ctx.restore(); }
    var ig = op.insta || (op.clube && op.clube.insta) || '';
    ctx.font = ft('700', 26); ctx.fillStyle = '#4b5563';
    ctx.fillText((op.liga || 'Liga HubLab RP') + (ig ? '  •  @' + String(ig).replace(/^@/, '') : ''), W / 2, H - 40);
  }
  function cabecalhoSel(ctx, W, op, acc, titulo, sub, y, reserva) {
    var c = op.clube || {}, t = 170;
    escudoEm(ctx, op.escudo, 64, y, t);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = acc;
    var x0 = 64 + t + 34, px = caberC(ctx, titulo, W - x0 - 60 - (reserva || 0), 190, 60);
    ctx.fillText(titulo, x0, y + px * 0.78);
    ctx.font = fc(40); ctx.fillStyle = '#1f2430'; espacado(ctx, sub, x0 + 4, y + px * 0.78 + 56, 9, 'left');
    ctx.fillStyle = acc; ctx.fillRect(x0 - 18, y + 10, 5, px * 0.78 + 50);
    return y + px * 0.78 + 80;
  }

  // ---------- convocação (estilo Seleção): lista por posição, com o jogador em destaque se tiver foto ----------
  function convocacao(ctx, W, H, op, titulo) {
    var c = (op.clube && op.clube.cores) || {}, c1 = cor(c.primaria, '#b91c1c'), c2 = cor(c.secundaria, '#ffffff'), acc = forte(c1, c2);
    var j = op.jogador || {}, temFoto = !!j.img;
    fundoClaro(ctx, W, H, acc, op);
    var sub = String(op.titulo || ('DO ' + ((op.clube && op.clube.nome) || ''))).toUpperCase().slice(0, 34);
    var y = cabecalhoSel(ctx, W, op, acc, titulo, sub, 70);
    var G = porGrupo(op.elenco && op.elenco.length ? op.elenco : (op.titulares || []).concat(op.reservas || []));
    var fim = H - 160;
    // técnico à esquerda e bandeira à direita, na mesma linha
    if (op.treinador || op.bandeira) {
      if (op.treinador) { ctx.textAlign = 'left'; ctx.font = fc(36); ctx.fillStyle = '#1f2430'; ctx.fillText('TREINADOR:', 64, y + 30); ctx.fillStyle = acc; caberC(ctx, String(op.treinador).toUpperCase(), W * 0.5, 52, 24); ctx.fillText(String(op.treinador).toUpperCase(), 64, y + 84); }
      if (op.bandeira && !temFoto) bandeiraEm(ctx, op.bandeira, W - 64 - 150, y, 150, 100);
      y += 112;
    }
    if (temFoto) {
      figuraSel(ctx, j.img, W * 0.42, y - 100, W * 0.6, H - 110 - (y - 100), !!j.recortada, acc);
      if (op.bandeira) bandeiraEm(ctx, op.bandeira, W - 64 - 130, y - 110, 130, 86);
      var colW = W * 0.44, grupos = GRUPOS.filter(function (g) { return G[g[0]].length; }), lst = [].concat(G.GOL, G.ZAG, G.MEI, G.ATA);
      if (lst.length === 1) { // um jogador só (reforço): nome e número grandes
        var u = lst[0], nm = String(u.nome || '').toUpperCase().split(/\s+/), yN = y + 40;
        if (u.numero != null && u.numero !== '') { ctx.textAlign = 'left'; ctx.fillStyle = acc; ctx.font = fc(230); ctx.fillText(String(u.numero), 56, yN + 200); yN += 250; }
        ctx.fillStyle = '#1f2430'; nm.forEach(function (pal) { var t2 = caberC(ctx, pal, colW, 120, 40); ctx.fillText(pal, 56, yN + t2 * 0.85); yN += t2 * 0.95; });
        if (u.pos) { yN += 20; faixa(ctx, 56, yN, colW * 0.8, 64, acc, grupoDe(u.pos), NOME_POS[String(u.pos).toUpperCase()] || String(u.pos).toUpperCase()); }
      } else {
        var peso = grupos.reduce(function (s, g) { return s + 3.6 + 1.3 * Math.min(7, G[g[0]].length); }, 0);
        var px = Math.max(16, Math.min(34, (fim - y - 10) / Math.max(1, peso))), yy = y + 10;
        grupos.forEach(function (g) { yy += blocoGrupo(ctx, 56, yy, colW, acc, g[0], g[1], G[g[0]].slice(0, 7), px, false) + px * 0.35; });
      }
    } else {
      var cw = (W - 56 * 2 - 40) / 2, alt = (fim - y) / 2, maxN = Math.max(1, Math.max.apply(null, GRUPOS.map(function (g) { return G[g[0]].length; })));
      var px2 = Math.max(20, Math.min(34, (alt - 60) / ((Math.min(maxN, 7) + 2) * 1.3)));
      GRUPOS.forEach(function (g, i) { var x = 56 + (i % 2) * (cw + 40), yy2 = y + Math.floor(i / 2) * alt; blocoGrupo(ctx, x, yy2, cw, acc, g[0], g[1], G[g[0]].slice(0, 7), px2, true); });
    }
    rodapeSel(ctx, W, H, op, acc, op.texto ? String(op.texto).toUpperCase().slice(0, 30) : 'RUMO AO TÍTULO!');
  }

  // ---------- numerações: grade de camisas com nome e número ----------
  function camisa(ctx, x, y, l, numero, c1, c2, modelo, corNum) {
    var a = l * 1.02, X = x - l / 2, Y = y - a / 2;
    ctx.save();
    if (U && U.contorno) { U.contorno(ctx, X, Y, l, a); ctx.save(); ctx.clip(); U.pintar2D(ctx, X, Y, l, a, modelo || 'lisa', c1, c2); ctx.restore(); U.contorno(ctx, X, Y, l, a); }
    else { rr(ctx, X + l * 0.15, Y, l * 0.7, a, 10); ctx.fillStyle = c1; ctx.fill(); }
    ctx.lineWidth = Math.max(2, l / 26); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = fc(l * 0.44);
    var cn = cor(corNum, contraste(c1)); ctx.lineJoin = 'round'; ctx.lineWidth = l / 20; ctx.strokeStyle = luz(cn) > 0.5 ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.7)';
    var t = ('0' + (numero == null ? '' : numero)).slice(-2); ctx.strokeText(t, x, y + a * 0.14); ctx.fillStyle = cn; ctx.fillText(t, x, y + a * 0.14);
    ctx.restore();
  }
  function numeracoes(ctx, W, H, op) {
    var c = (op.clube && op.clube.cores) || {}, c1 = cor(c.primaria, '#b91c1c'), c2 = cor(c.secundaria, '#ffffff'), acc = forte(c1, c2);
    var u = (op.clube && op.clube.uniforme) || {};
    fundoClaro(ctx, W, H, acc, op);
    var nome = String((op.clube && op.clube.nome) || 'TIME').toUpperCase();
    var y = cabecalhoSel(ctx, W, op, acc, nome.length > 16 ? (op.clube.sigla || nome).toUpperCase() : nome, String(op.titulo || 'NUMERAÇÕES').toUpperCase().slice(0, 30), 60);
    var lista = (op.elenco && op.elenco.length ? op.elenco : (op.titulares || []).concat(op.reservas || [])).slice().sort(function (a, b) { return (a.numero || 99) - (b.numero || 99); }).slice(0, 24);
    var n = lista.length || 1, cols = n > 16 ? 5 : 4, rows = Math.ceil(n / cols), area = H - 150 - y;
    var cw = (W - 100) / cols, ch = area / rows, l = Math.min(cw * 0.78, ch * 0.66);
    lista.forEach(function (j, i) {
      var cx = 50 + cw * (i % cols) + cw / 2, cy = y + ch * Math.floor(i / cols) + ch * 0.56;
      camisa(ctx, cx, cy, l, j.numero, cor(c1, '#b91c1c'), cor(u.detalhe, c2), u.modelo, u.numero);
      var nm = sobrenome(j.nome).toUpperCase(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      caberC(ctx, nm, cw * 0.9, l * 0.17, 12); ctx.fillStyle = '#1f2430'; ctx.fillText(nm, cx, cy - l * 0.66);
    });
    rodapeSel(ctx, W, H, op, acc, op.texto ? String(op.texto).toUpperCase().slice(0, 30) : '');
  }

  // ---------- fim de jogo: placar, bandeiras, gols e assistências, melhor em campo ----------
  function fimDeJogo(ctx, W, H, op) {
    var c = (op.clube && op.clube.cores) || {}, c1 = cor(c.primaria, '#b91c1c'), c2 = cor(c.secundaria, '#ffffff'), acc = forte(c1, c2);
    var p = op.placar || {}, jg = op.jogo || {}, j = op.jogador || {};
    fundoEscuro(ctx, W, H, acc);
    // jogador em destaque à esquerda
    if (j.img) figuraSel(ctx, j.img, 0, H * 0.12, W * 0.56, H * 0.8, !!j.recortada || !j.foto, acc, 'centro');
    var X = W * 0.56, L = W - X - 40;
    // fase/competição no topo
    ctx.fillStyle = acc; ctx.fillRect(X - 20, 50, W - X + 20, 84);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = contraste(acc); caberC(ctx, String(op.titulo || 'AMISTOSO').toUpperCase(), L, 56, 24);
    ctx.fillText(String(op.titulo || 'AMISTOSO').toUpperCase(), X + L / 2, 94);
    ctx.fillStyle = '#ffffff'; caberC(ctx, 'FIM DE JOGO', L, 96, 40); ctx.fillText('FIM DE JOGO', X + L / 2, 210);
    function linhaTime(y, fnBand, fnEsc, sigla, nome, gols) {
      var bw = L * 0.6, bh = bw * 0.62;
      if (!bandeiraEm(ctx, fnBand, X, y, bw, bh)) { ctx.fillStyle = '#ffffff'; ctx.fillRect(X, y, bw, bh); escudoEm(ctx, fnEsc, X + bw / 2 - bh * 0.42, y + bh * 0.08, bh * 0.84); }
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.font = fc(bh * 1.05); ctx.fillText(String(gols == null ? '-' : gols), X + bw + (L - bw) / 2, y + bh * 0.55);
      ctx.font = fc(46); caberC(ctx, String(nome || sigla || '').toUpperCase(), bw + 20, 46, 20); ctx.fillText(String(nome || sigla || '').toUpperCase(), X + bw / 2, y + bh + 40);
      return y + bh + 70;
    }
    var y = linhaTime(270, op.bandeira, op.escudo, op.clube && op.clube.sigla, op.clube && op.clube.nome, p.nos);
    ctx.fillStyle = acc; ctx.font = fc(64); ctx.textAlign = 'center'; ctx.fillText('X', X + L * 0.8, y - 30);
    y = linhaTime(y + 10, op.bandeiraAdv, op.escudoAdv, '', jg.adversario || 'ADVERSÁRIO', p.eles);
    // gols e assistências lado a lado
    function bloco(x, y0, w, tit, itens) {
      ctx.textAlign = 'left'; ctx.fillStyle = acc; ctx.font = fc(36); ctx.fillText(tit, x, y0);
      ctx.fillStyle = '#e5e7eb'; var yy = y0 + 42;
      (itens || []).slice(0, 5).forEach(function (t) { caberT(ctx, String(t), w, 28, '700', 14); ctx.fillText(String(t), x, yy); yy += 36; });
      return yy;
    }
    var yb = Math.max(bloco(X, y + 30, L * 0.5 - 10, 'GOLS:', p.gols), bloco(X + L * 0.52, y + 30, L * 0.48, 'ASS:', p.assist));
    // melhor em campo
    var mvp = op.mvp || (j.nome ? { nome: j.nome, img: j.rosto || j.img, rosto: !!j.rosto } : null);
    if (mvp && yb < H - 330) {
      var r = Math.min(120, (H - yb - 150) / 2), cx = X + L / 2, cy = yb + 70 + r;
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.font = fc(54); ctx.fillText('MVP - ' + sobrenome(mvp.nome).toUpperCase().split(' ')[0], cx, yb + 30);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#1f2937'; ctx.fill(); ctx.clip();
      if (mvp.img) { var ap = mvp.rosto ? null : aparar(mvp.img), iw = mvp.img.width || mvp.img.naturalWidth || 1, ih = mvp.img.height || mvp.img.naturalHeight || 1; try { if (ap) { var e5 = 2.3 * r / ap.sw; ctx.drawImage(mvp.img, ap.sx, ap.sy, ap.sw, ap.sh, cx - ap.sw * e5 / 2, cy - r * 0.95, ap.sw * e5, ap.sh * e5); } else { var e = Math.max(2 * r / iw, 2 * r / ih); ctx.drawImage(mvp.img, cx - iw * e / 2, cy - r * 0.92, iw * e, ih * e); } } catch (e4) { /* carregando */ } }
      ctx.restore(); ctx.lineWidth = 8; ctx.strokeStyle = acc; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.textAlign = 'left'; ctx.font = ft('700', 24); ctx.fillStyle = 'rgba(255,255,255,0.7)';
    var ig = op.insta || (op.clube && op.clube.insta) || ''; ctx.fillText((op.liga || 'Liga HubLab RP') + (ig ? '  •  @' + String(ig).replace(/^@/, '') : ''), 40, H - 36);
  }

  // ---------- liga no módulo de artes ----------
  var desenharAntes = AT.desenhar, descreverAntes = AT.descrever;
  ['lista', 'numeracoes', 'fimDeJogo'].forEach(function (t) { if (AT.TIPOS.indexOf(t) < 0) AT.TIPOS.push(t); });
  AT.NOMES_TIPO.lista = 'Convocação em lista'; AT.NOMES_TIPO.numeracoes = 'Numerações (camisas)'; AT.NOMES_TIPO.fimDeJogo = 'Fim de jogo';
  if (AT.ESTILOS.indexOf('selecao') < 0) AT.ESTILOS.unshift('selecao');
  AT.NOMES_ESTILO.selecao = 'Seleção (título gigante)';
  AT.desenhar = function (tipo, ctx, W, H, op) {
    op = op || {};
    ctx.save();
    try {
      if (tipo === 'lista') return convocacao(ctx, W, H, Object.assign({}, op, { jogador: {} }), 'CONVOCAÇÃO');
      if (tipo === 'numeracoes') return numeracoes(ctx, W, H, op);
      if (tipo === 'fimDeJogo') return fimDeJogo(ctx, W, H, op);
      if (op.estilo === 'selecao' && tipo === 'convocacao') return convocacao(ctx, W, H, op, 'CONVOCAÇÃO');
      if (op.estilo === 'selecao' && tipo === 'contratacao') return convocacao(ctx, W, H, Object.assign({}, op, { elenco: [op.jogador || {}], titulo: 'DO ' + ((op.clube && op.clube.nome) || 'TIME') }), String(op.titulo || 'REFORÇO').toUpperCase());
      if (op.estilo === 'selecao') return desenharAntes(tipo, ctx, W, H, Object.assign({}, op, { estilo: 'claro' }));
      return desenharAntes(tipo, ctx, W, H, op);
    } finally { ctx.restore(); }
  };
  AT.descrever = function (tipo, op) {
    op = op || {}; var cl = (op.clube && op.clube.nome) || 'time';
    if (tipo === 'lista' || tipo === 'numeracoes') {
      var l = (op.elenco || []).map(function (j) { return (j.numero != null ? j.numero + ' ' : '') + j.nome; });
      return (tipo === 'lista' ? 'Convocação em lista do ' : 'Numerações do ') + cl + ': ' + l.join(', ') + '.' + (op.treinador && tipo === 'lista' ? ' Treinador: ' + op.treinador + '.' : '');
    }
    if (tipo === 'fimDeJogo') {
      var p = op.placar || {};
      return 'Fim de jogo' + (op.titulo ? ', ' + op.titulo : '') + ': ' + cl + ' ' + (p.nos == null ? '-' : p.nos) + ' x ' + (p.eles == null ? '-' : p.eles) + ' ' + ((op.jogo || {}).adversario || 'adversário') + '.' +
        ((p.gols || []).length ? ' Gols: ' + p.gols.join(', ') + '.' : '') + ((p.assist || []).length ? ' Assistências: ' + p.assist.join(', ') + '.' : '') +
        (op.jogador && op.jogador.nome ? ' Melhor em campo: ' + op.jogador.nome + '.' : '');
    }
    return descreverAntes(tipo, op);
  };
  AT.prepararSelecao = preparar;
  AT.grupoDe = grupoDe;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
