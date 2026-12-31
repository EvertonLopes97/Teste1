/*
 * Liga HubLab RP: artes no estilo "Minimalista preto" (30/12). Fundo preto chapado, o escudo do time grande e apagado
 * saindo pela esquerda, título em letra estreita e forte, rótulos pequenos com letra espaçada e um traço fino na cor do time.
 * Sete artes: próximo jogo, fim de jogo (com quem fez os gols), escalação no campo, classificação, destaque da partida,
 * nota oficial e capa de destaque (título livre, ex.: BASTIDORES). As outras artes da lista saem numa capa no mesmo estilo.
 * Os dados vêm da liga: próximo jogo, último resultado, tabela e escalação de qualquer time, sem digitar nada.
 * Estende o artes-time.js (window.LigaArtes). Tudo desenhado aqui no aparelho; nada é postado.
 * Código original deste projeto. Letra estreita: Anton (OFL), carregada pelo artes-selecao.js.
 */
(function (raiz) {
  'use strict';
  var AT = raiz && raiz.LigaArtes; if (!AT) return;
  var COR = /^#[0-9a-fA-F]{6}$/;
  function cor(c, p) { return COR.test(c || '') ? c : p; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function luz(h) { var c = rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function sat(h) { var c = rgb(h), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx ? (mx - mn) / mx : 0; }
  var FC = 'LigaCondensada, Impact, "Arial Narrow", sans-serif', FC0 = FC;
  var FT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
  var FS = '"Bodoni 72", Didot, "Playfair Display", Georgia, "Times New Roman", serif';
  function fc(px) { var m = /^(italic |bold |\d00 |italic \d00 )+/.exec(FC); return m ? m[0] + Math.round(px) + 'px ' + FC.slice(m[0].length) : Math.round(px) + 'px ' + FC; }
  function ft(peso, px) { return peso + ' ' + Math.round(px) + 'px ' + FT; }
  var FUNDO = '#050505', BRANCO = '#f5f5f5', CINZA = 'rgba(245,245,245,0.62)', LINHA = 'rgba(245,245,245,0.14)', ESCURO0 = 'rgba(5,5,5,', TEMA = 'minimal';
  function escuro(a) { return ESCURO0 + a + ')'; }
  function tom(a) { var k = rgb(BRANCO); return 'rgba(' + k[0] + ',' + k[1] + ',' + k[2] + ',' + a + ')'; }
  // 30/12: variações do minimalista: fundo na cor do time, escudo grande no meio, fundo claro; e a letra do título
  var TEMAS = { minimal: 'Minimalista preto', minimalCor: 'Minimalista na cor do time', minimalEscudo: 'Minimalista com escudo no fundo', minimalClaro: 'Minimalista claro' };
  var FONTES_TITULO = { condensada: FC0, serifa: '"Bodoni 72", Didot, "Playfair Display", Georgia, "Times New Roman", serif', moderna: '800 system-ui, "Segoe UI", Roboto, Arial, sans-serif', retro: 'italic 900 "Arial Black", Impact, sans-serif' };
  function aplicarTema(op) {
    TEMA = TEMAS[op.estilo] ? op.estilo : 'minimal';
    var f = FONTES_TITULO[op.fonteTitulo] || FC0; FC = f;
    FUNDO = '#050505'; BRANCO = '#f5f5f5'; CINZA = 'rgba(245,245,245,0.62)'; LINHA = 'rgba(245,245,245,0.14)'; ESCURO0 = 'rgba(5,5,5,';
    if (TEMA === 'minimalClaro') { FUNDO = '#f2f0ea'; BRANCO = '#111111'; CINZA = 'rgba(17,17,17,0.62)'; LINHA = 'rgba(17,17,17,0.14)'; ESCURO0 = 'rgba(242,240,234,'; }
    else if (TEMA === 'minimalCor') {
      var c = (op.clube && op.clube.cores) || {}, base = cor(c.primaria, '#111111');
      if (luz(base) > 0.82) base = cor(c.secundaria, '#111111'); // camisa branca: usa a segunda cor
      var k = rgb(base), claro = luz(base) > 0.6;
      FUNDO = base; ESCURO0 = 'rgba(' + k[0] + ',' + k[1] + ',' + k[2] + ',';
      if (claro) { BRANCO = '#111111'; CINZA = 'rgba(17,17,17,0.66)'; LINHA = 'rgba(17,17,17,0.16)'; }
      else { CINZA = 'rgba(245,245,245,0.72)'; LINHA = 'rgba(245,245,245,0.18)'; }
    }
  }

  // a cor do traço: a principal do time se aparece no preto, senão a segunda; o Detto FC usa o verde dele
  function acento(op) {
    op = op || {}; var cl = op.clube || {}, c = cl.cores || {};
    if (COR.test(op.acento || '')) return op.acento;
    if (TEMA === 'minimalCor') return luz(FUNDO) > 0.6 ? '#111111' : '#f5f5f5';
    if (/^detto\b/i.test(String(cl.nome || '').trim())) return '#1DB954';
    var c1 = cor(c.primaria, ''), c2 = cor(c.secundaria, '');
    function serve(x) { return x && luz(x) > 0.2 && luz(x) < 0.9 && sat(x) > 0.25; }
    return serve(c1) ? c1 : serve(c2) ? c2 : (c1 && luz(c1) > 0.2 ? c1 : '#1DB954');
  }
  // medidas: tudo foi desenhado numa tela 756 x 1344 (story) e escala pro tamanho pedido
  function medidas(W, H) {
    var u = Math.min(W / 756, H / 1344), topo = H * 0.12, base = H * 0.84;
    // 30/12: o bloco do meio fica centrado entre o cabeçalho e o rodapé, em qualquer tamanho (feed, story ou quadrado)
    return { u: u, cx: W / 2, curto: H / W < 1.5, topo: topo, base: base, centro: function (alt) { return topo + Math.max(0, (base - topo - alt) / 2); } };
  }
  // a foto do jogador inteira (recortada: cabe toda, nunca corta a cabeça); com fundo: cobre a área e some nas bordas
  function figura(ctx, img, recortada, cx, larg, alt, yBase) {
    var iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight; if (!iw || !ih) return null;
    var e = recortada ? Math.min(larg / iw, alt / ih) : Math.max(larg / iw, alt / ih), w = iw * e, hh = ih * e, x = cx - w / 2, y = yBase - hh;
    ctx.save(); ctx.filter = 'grayscale(1) contrast(1.08)'; ctx.drawImage(img, x, y, w, hh); ctx.filter = 'none'; ctx.restore();
    return { x: x, y: y, w: w, h: hh };
  }

  // texto com letra espaçada (desenha letra por letra, funciona em todo navegador)
  function espacado(ctx, txt, x, y, px, cor2, esp, alinhar, peso) {
    txt = String(txt || '').toUpperCase(); ctx.font = ft(peso || '600', px); ctx.fillStyle = cor2 || CINZA; ctx.textBaseline = 'middle';
    var larg = 0, ls = [], i;
    for (i = 0; i < txt.length; i++) { var w = ctx.measureText(txt[i]).width; ls.push(w); larg += w + (i < txt.length - 1 ? esp : 0); }
    var x0 = alinhar === 'left' ? x : alinhar === 'right' ? x - larg : x - larg / 2;
    ctx.textAlign = 'left';
    for (i = 0; i < txt.length; i++) { ctx.fillText(txt[i], x0, y); x0 += ls[i] + esp; }
    return larg;
  }
  function espacadoCabe(ctx, txt, x, y, px, cor2, esp, maxW, alinhar, peso) {
    var t = px, e = esp; ctx.font = ft(peso || '600', t);
    function largura() { var s = String(txt || '').toUpperCase(); ctx.font = ft(peso || '600', t); return ctx.measureText(s).width + e * Math.max(0, s.length - 1); }
    while (largura() > maxW && t > 9) { t -= 1; e = esp * t / px; }
    return espacado(ctx, txt, x, y, t, cor2, e, alinhar, peso);
  }
  function titulo(ctx, txt, x, y, px, maxW, alinhar, cor2) {
    txt = String(txt || '').toUpperCase(); var t = px; ctx.font = fc(t);
    while (ctx.measureText(txt).width > maxW && t > 16) { t -= 2; ctx.font = fc(t); }
    ctx.fillStyle = cor2 || BRANCO; ctx.textAlign = alinhar || 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, x, y);
    return t;
  }
  function traco(ctx, cx, y, w, a, u) { ctx.fillStyle = a; ctx.fillRect(Math.round(cx - w / 2), Math.round(y), Math.round(w), Math.max(2, Math.round(3 * u))); }

  // escudo do time por função (o mesmo do resto do site: o que o dono mandou, ou o gerado)
  function escudo(ctx, fn, x, y, t) { if (!fn) return false; ctx.save(); ctx.translate(x - t / 2, y - t / 2); try { fn(ctx, t); } catch (e) { /* sem escudo */ } ctx.restore(); return true; }
  function escudoVazio(ctx, x, y, t, u) { // contorno de escudo, pra adversário sem escudo
    var w = t * 0.78, h = t * 0.92, l = x - w / 2, tp = y - h / 2;
    ctx.save(); ctx.strokeStyle = BRANCO; ctx.lineWidth = Math.max(2, 5 * u); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(l, tp + h * 0.1); ctx.quadraticCurveTo(x, tp - h * 0.04, l + w, tp + h * 0.1);
    ctx.lineTo(l + w, tp + h * 0.5); ctx.quadraticCurveTo(l + w, tp + h * 0.86, x, tp + h); ctx.quadraticCurveTo(l, tp + h * 0.86, l, tp + h * 0.5); ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  function escudoOuVazio(ctx, fn, x, y, t, u) { if (!escudo(ctx, fn, x, y, t)) escudoVazio(ctx, x, y, t, u); }
  // o escudo gigante, cinza e apagado, saindo pela esquerda
  var cacheFundo = { chave: '', cv: null };
  function fundo(ctx, W, H, op) {
    ctx.fillStyle = FUNDO; ctx.fillRect(0, 0, W, H);
    if (!op.escudo || !raiz.document) return;
    var t = Math.round(Math.min(H * 0.62, W * 1.05)), chave = (op.clube && op.clube.sigla) + ':' + t + ':' + (op.escudoVersao || '') + ':' + TEMA;
    if (cacheFundo.chave !== chave) {
      var cv = raiz.document.createElement('canvas'); cv.width = cv.height = t; var x = cv.getContext && cv.getContext('2d'); if (!x) return;
      try { op.escudo(x, t); } catch (e) { return; }
      try { // cinza: mexe nos pixels (o filtro do canvas não existe em todo celular)
        var d = x.getImageData(0, 0, t, t), p = d.data;
        if (TEMA !== 'minimalEscudo') for (var i = 0; i < p.length; i += 4) { var g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = g; }
        x.putImageData(d, 0, 0);
      } catch (e) { /* imagem de outro endereço: fica colorida mesmo, bem apagada */ }
      cacheFundo = { chave: chave, cv: cv };
    }
    ctx.save();
    if (TEMA === 'minimalEscudo') { var t2 = Math.round(Math.min(H * 0.8, W * 1.25)); ctx.globalAlpha = 0.16; ctx.drawImage(cacheFundo.cv, (W - t2) / 2, (H - t2) / 2 - H * 0.04, t2, t2); }
    else { ctx.globalAlpha = TEMA === 'minimalCor' ? 0.14 : TEMA === 'minimalClaro' ? 0.09 : 0.11; ctx.drawImage(cacheFundo.cv, -t * 0.36, H * 0.05, t, t); }
    ctx.restore();
    // escurece embaixo, como nas artes de referência
    var g2 = ctx.createLinearGradient(0, H * 0.55, 0, H); g2.addColorStop(0, escuro(0)); g2.addColorStop(1, escuro(0.85));
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
  }
  function nomeClube(op) { var c = op.clube || {}; return String(op.nomeCompleto || c.nome || 'Liga HubLab RP'); }
  function rodape(ctx, W, H, op, m, txt, a) {
    var y = H * 0.885; espacadoCabe(ctx, txt, m.cx, y, 15 * m.u * 1.3, CINZA, 3.2 * m.u, W * 0.8);
    traco(ctx, m.cx, y + 22 * m.u, 64 * m.u, a, m.u);
  }

  // ---------- próximo jogo ----------
  function proximoJogo(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u, j = op.proximo || {}, jg = op.jogo || {};
    fundo(ctx, W, H, op);
    espacadoCabe(ctx, nomeClube(op), m.cx, H * 0.075, 17 * u, CINZA, 3.6 * u, W * 0.84);
    var t = Math.min(W * 0.3, 210 * u, (m.base - m.topo) * 0.36), y0 = m.centro(t + 100 * u + 112 * u * 0.78 + 60 * u), yE = y0 + t / 2;
    var euCasa = j.mando !== 'fora';
    var fnA = euCasa ? op.escudo : j.escudoAdv, fnB = euCasa ? j.escudoAdv : op.escudo;
    escudoOuVazio(ctx, fnA, m.cx - W * 0.25, yE, t, u); escudoOuVazio(ctx, fnB, m.cx + W * 0.25, yE, t, u);
    ctx.font = ft('300', 40 * u); ctx.fillStyle = CINZA; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('X', m.cx, yE);
    var yT = y0 + t + 100 * u + 112 * u * 0.78;
    titulo(ctx, op.titulo || 'Próximo jogo', m.cx, yT, 112 * u, W * 0.88);
    var adv = jg.adversario || j.adversario || '';
    if (adv) espacadoCabe(ctx, (euCasa ? 'em casa contra ' : 'fora contra ') + adv + (j.rodada ? ' · rodada ' + j.rodada : ''), m.cx, yT + 46 * u, 15 * u * 1.2, CINZA, 2.6 * u, W * 0.86);
    var quando = [jg.data || j.dia, jg.hora || j.hora].filter(Boolean).join(' · ') || 'em breve';
    rodape(ctx, W, H, op, m, quando + (j.estadio ? ' · ' + j.estadio : ''), a);
  }
  // ---------- fim de jogo ----------
  function fimDeJogo(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u, r = op.resultado || {}, p = op.placar || {};
    fundo(ctx, W, H, op);
    espacadoCabe(ctx, op.titulo || 'Fim de jogo', m.cx, H * 0.075, 17 * u, CINZA, 3.6 * u, W * 0.84);
    var nos = p.nos != null ? p.nos : r.nos, eles = p.eles != null ? p.eles : r.eles, euCasa = r.mando !== 'fora';
    var gA = euCasa ? nos : eles, gB = euCasa ? eles : nos, fnA = euCasa ? op.escudo : r.escudoAdv, fnB = euCasa ? r.escudoAdv : op.escudo;
    var gols0 = (p.gols && p.gols.length ? p.gols : (r.gols || [])), nL = (gols0.some(function (g) { return g.nosso !== false; }) ? 1 : 0) + (gols0.some(function (g) { return g.nosso === false; }) ? 1 : 0);
    var hb = 140 * u + 110 * u + Math.max(0, nL - 1) * 40 * u + (op.jogador && op.jogador.nome && op.craqueNoFim ? 50 * u : 0);
    var yP = m.centro(hb) + 140 * u, t = 120 * u;
    escudoOuVazio(ctx, fnA, m.cx - W * 0.36, yP - 50 * u, t, u); escudoOuVazio(ctx, fnB, m.cx + W * 0.36, yP - 50 * u, t, u);
    var sx = gA == null ? '-' : String(gA), sy = gB == null ? '-' : String(gB);
    ctx.font = fc(190 * u); ctx.fillStyle = BRANCO; ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right'; ctx.fillText(sx, m.cx - 34 * u, yP + 22 * u);
    ctx.textAlign = 'left'; ctx.fillText(sy, m.cx + 34 * u, yP + 22 * u);
    ctx.font = ft('300', 46 * u); ctx.textAlign = 'center'; ctx.fillStyle = CINZA; ctx.fillText('x', m.cx, yP - 10 * u);
    // quem fez os gols: os nossos com o nosso escudo, os deles com o deles
    var gols = (p.gols && p.gols.length ? p.gols.map(function (g) { return { txt: g, nosso: true }; }) : (r.gols || [])).slice(0, 8);
    var meus = gols.filter(function (g) { return g.nosso; }), outros = gols.filter(function (g) { return !g.nosso; });
    var linhas = [];
    function juntar(lista) { var porNome = {}, ordem = []; lista.forEach(function (g) { var k = g.nome || g.txt; if (!porNome[k]) { porNome[k] = []; ordem.push(k); } if (g.min != null) porNome[k].push(g.min + "'"); }); return ordem.map(function (k) { return k + (porNome[k].length ? ' ' + porNome[k].join(', ') : ''); }); }
    if (meus.length) linhas.push({ fn: op.escudo, txt: juntar(meus).join(' · ') });
    if (outros.length) linhas.push({ fn: r.escudoAdv, txt: juntar(outros).join(' · ') });
    var yG = yP + 110 * u;
    linhas.forEach(function (l, i) {
      var y = yG + i * 40 * u; ctx.font = ft('600', 19 * u);
      var w = Math.min(W * 0.8, espacadoCabeLargura(ctx, l.txt, 19 * u, 2.4 * u, W * 0.74)), x0 = m.cx - w / 2;
      escudo(ctx, l.fn, x0 - 22 * u, y, 26 * u);
      espacadoCabe(ctx, l.txt, x0, y, 19 * u, CINZA, 2.4 * u, W * 0.74, 'left');
    });
    if (op.jogador && op.jogador.nome && op.craqueNoFim) espacadoCabe(ctx, 'craque: ' + op.jogador.nome, m.cx, yG + linhas.length * 40 * u + 20 * u, 16 * u, a, 2.6 * u, W * 0.8);
    rodape(ctx, W, H, op, m, nomeClube(op), a);
  }
  function espacadoCabeLargura(ctx, txt, px, esp, maxW) { var s = String(txt).toUpperCase(), t = px, e = esp; ctx.font = ft('600', t); var w = ctx.measureText(s).width + e * (s.length - 1); while (w > maxW && t > 9) { t -= 1; e = esp * t / px; ctx.font = ft('600', t); w = ctx.measureText(s).width + e * (s.length - 1); } return w; }
  // ---------- escalação ----------
  function escalacao(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u;
    fundo(ctx, W, H, op);
    espacadoCabe(ctx, nomeClube(op), m.cx, H * 0.05, 17 * u, CINZA, 3.6 * u, W * 0.84);
    var tt = titulo(ctx, op.titulo || 'Escalação', m.cx, H * 0.05 + 26 * u + 76 * u * 0.92, 76 * u, W * 0.84);
    // campo em linhas brancas finas, ataque pra cima
    var cy = H * 0.05 + 26 * u + 76 * u * 0.92 + 26 * u, ch = H * 0.86 - 40 * u - cy, cw = Math.min(W * 0.76, ch * 0.7), cx = m.cx - cw / 2;
    ctx.save(); ctx.strokeStyle = tom(0.85); ctx.lineWidth = Math.max(1.5, 2.2 * u);
    ctx.strokeRect(cx, cy, cw, ch);
    ctx.beginPath(); ctx.moveTo(cx, cy + ch / 2); ctx.lineTo(cx + cw, cy + ch / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(m.cx, cy + ch / 2, cw * 0.13, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(cx + cw * 0.22, cy, cw * 0.56, ch * 0.14); ctx.strokeRect(cx + cw * 0.36, cy, cw * 0.28, ch * 0.055);
    ctx.strokeRect(cx + cw * 0.22, cy + ch * 0.86, cw * 0.56, ch * 0.14); ctx.strokeRect(cx + cw * 0.36, cy + ch * 0.945, cw * 0.28, ch * 0.055);
    ctx.beginPath(); ctx.arc(m.cx, cy + ch * 0.1, 2.5 * u, 0, Math.PI * 2); ctx.fillStyle = BRANCO; ctx.fill();
    ctx.restore();
    var tit = op.titulares || [], r = (tit.length > 7 ? 22 : 26) * u;
    tit.forEach(function (p) {
      var px = cx + cw * (0.1 + 0.8 * (p.y == null ? 0.5 : p.y)), py = cy + ch * (0.92 - 0.82 * Math.min(1, (p.x == null ? 0.5 : p.x) / 0.72));
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fillStyle = '#1a1a1a'; ctx.fill();
      if (p.rosto) { ctx.clip(); ctx.filter = 'grayscale(1)'; ctx.drawImage(p.rosto, px - r, py - r, r * 2, r * 2); ctx.filter = 'none'; }
      ctx.restore();
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.lineWidth = Math.max(1.5, 2 * u); ctx.strokeStyle = BRANCO; ctx.stroke();
      if (p.numero !== '' && p.numero != null) { // número num selo pequeno
        var bx = px + r * 0.72, by = py + r * 0.72, br = r * 0.42;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fillStyle = BRANCO; ctx.fill();
        ctx.fillStyle = FUNDO; ctx.font = ft('800', br * 1.15); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(p.numero), bx, by + 0.5);
        if (!p.rosto) { ctx.fillStyle = BRANCO; ctx.font = fc(r * 1.05); ctx.fillText(String(p.numero), px, py + 1); }
      }
      var nome = String(p.nome || '').split(/\s+/).filter(Boolean); nome = nome.length > 1 && nome[nome.length - 1].length <= 3 ? nome.join(' ') : nome.slice(-1)[0] || '';
      espacadoCabe(ctx, nome, px, py + r + 13 * u, 11.5 * u, BRANCO, 1.2 * u, cw * 0.26, 'center', '700');
    });
    var rod = op.treinador ? 'Técnico: ' + op.treinador : (op.formacao ? 'Formação ' + op.formacao : nomeClube(op));
    rodape(ctx, W, H, op, m, rod, a);
  }
  // ---------- classificação ----------
  function classificacao(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u, L = op.liga || {}, rows = (L.tabela || []).slice(0, 12), eu = op.clube && op.clube.sigla;
    fundo(ctx, W, H, op);
    var cabH = 26 * u + 82 * u * 0.92 + 60 * u, disp = H * 0.9 - H * 0.05 - cabH, lh = Math.min(80 * u, disp / Math.max(rows.length + 1, 9));
    var y0 = Math.max(H * 0.05, (H * 0.92 - (cabH + lh * (rows.length + 0.6))) / 2);
    espacadoCabe(ctx, (L.nome || 'Liga HubLab') + (L.rodada ? ' · rodada ' + L.rodada : ''), m.cx, y0, 15 * u, CINZA, 3.2 * u, W * 0.84);
    titulo(ctx, op.titulo || 'Classificação', m.cx, y0 + 26 * u + 82 * u * 0.92, 82 * u, W * 0.84);
    var x0 = W * 0.06, x1 = W * 0.94, y = y0 + cabH;
    var cJ = x1 - W * 0.26, cSG = x1 - W * 0.14, cP = x1 - W * 0.02;
    function cab(txt, x, al) { espacado(ctx, txt, x, y, 12 * u, tom(0.45), 1.6 * u, al || 'center'); }
    cab('#', x0 + 14 * u); cab('clube', x0 + 92 * u, 'left'); cab('J', cJ); cab('SG', cSG); cab('Pts', cP);
    ctx.fillStyle = LINHA; ctx.fillRect(x0, y + lh * 0.5, x1 - x0, 1);
    rows.forEach(function (t, i) {
      var yy = y + lh * (i + 1), meu = t.sigla === eu;
      if (meu) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x0, yy - lh / 2 + 1, x1 - x0, lh - 2); ctx.fillStyle = a; ctx.fillRect(x0, yy - lh / 2 + 4 * u, Math.max(2, 3 * u), lh - 8 * u); }
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = ft('500', 19 * u); ctx.fillStyle = meu ? BRANCO : CINZA; ctx.fillText(String(i + 1), x0 + 14 * u, yy);
      escudo(ctx, t.escudo, x0 + 56 * u, yy, lh * 0.66);
      espacadoCabe(ctx, t.nome, x0 + 92 * u, yy, 19 * u, meu ? BRANCO : tom(0.86), 1.4 * u, cJ - x0 - 120 * u, 'left', meu ? '800' : '700');
      ctx.textAlign = 'center'; ctx.font = ft('500', 19 * u); ctx.fillStyle = CINZA; ctx.fillText(String(t.j), cJ, yy);
      ctx.fillText((t.sg > 0 ? '+' : '') + t.sg, cSG, yy);
      ctx.font = ft('800', 21 * u); ctx.fillStyle = BRANCO; ctx.fillText(String(t.pts), cP, yy);
      ctx.fillStyle = LINHA; ctx.fillRect(x0, yy + lh / 2, x1 - x0, 1);
    });
    if (!rows.length) espacadoCabe(ctx, 'a tabela anda depois da primeira rodada', m.cx, H * 0.4, 15 * u, CINZA, 2 * u, W * 0.84);
  }
  // ---------- destaque da partida ----------
  function craque(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u, j = op.jogador || {};
    fundo(ctx, W, H, op);
    espacadoCabe(ctx, op.titulo || 'Destaque da partida', m.cx, H * 0.065, 15 * u, CINZA, 3.4 * u, W * 0.84);
    // a foto (ou o rosto do boneco), em preto e branco, de baixo pra cima
    var img = j.img && !j.desenho ? j.img : null;
    if (!img) { // sem foto: o número da camisa gigante, só o contorno, e o escudo apagado
      var num = j.numero != null && j.numero !== '' ? String(j.numero) : '';
      if (num) { var tn = H * 0.5; ctx.font = fc(tn); while (ctx.measureText(num).width > W * 0.9 && tn > 60) { tn -= 10; ctx.font = fc(tn); }
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = Math.max(2, 3 * u); ctx.strokeStyle = rgba(a, 0.9); ctx.strokeText(num, m.cx, H * 0.84);
        ctx.fillStyle = tom(0.04); ctx.fillText(num, m.cx, H * 0.84); }
    }
    if (img) {
      // o nome fica em cima; a foto vai do fim do texto até embaixo, inteira (recortada não perde a testa nem o cabelo)
      var alvoH = H * (m.curto ? 0.62 : 0.7), topoFoto = H * 0.065 + 40 * u + 118 * u * 0.78 + 70 * u;
      if (j.recortada) alvoH = Math.min(alvoH, H - topoFoto);
      var fg = figura(ctx, img, !!j.recortada, m.cx, W * (j.recortada ? 0.9 : 0.95), alvoH, H), x = fg ? fg.x : 0, y = fg ? fg.y : H, w = fg ? fg.w : W, hh = fg ? fg.h : 0;
      if (fg && !j.recortada) { // foto com fundo: some nas bordas pro preto
        var g = ctx.createLinearGradient(0, y, 0, y + hh * 0.3); g.addColorStop(0, FUNDO); g.addColorStop(1, escuro(0)); ctx.fillStyle = g; ctx.fillRect(0, y, W, hh * 0.3);
        var gl = ctx.createLinearGradient(x, 0, x + w * 0.2, 0); gl.addColorStop(0, FUNDO); gl.addColorStop(1, escuro(0)); ctx.fillStyle = gl; ctx.fillRect(x, y, w * 0.2, hh);
        var gr = ctx.createLinearGradient(x + w, 0, x + w * 0.8, 0); gr.addColorStop(0, FUNDO); gr.addColorStop(1, escuro(0)); ctx.fillStyle = gr; ctx.fillRect(x + w * 0.8, y, w * 0.2, hh);
      }
      var gb = ctx.createLinearGradient(0, H * 0.78, 0, H); gb.addColorStop(0, escuro(0)); gb.addColorStop(1, escuro(0.92)); ctx.fillStyle = gb; ctx.fillRect(0, H * 0.78, W, H * 0.22);
    }
    // nome grande com serifa e a frase em itálico
    var nome = String(j.nome || '').split(/\s+/).filter(Boolean), curto = (nome.length > 1 && nome[0].length <= 3 ? nome.slice(0, 2).join(' ') : nome[0] || 'CRAQUE').toUpperCase();
    var t = 118 * u; ctx.font = '400 ' + Math.round(t) + 'px ' + FS; while (ctx.measureText(curto).width > W * 0.86 && t > 30) { t -= 4; ctx.font = '400 ' + Math.round(t) + 'px ' + FS; }
    ctx.fillStyle = BRANCO; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(curto, m.cx, H * 0.065 + 40 * u + t * 0.78);
    ctx.font = 'italic 400 ' + Math.round(30 * u) + 'px ' + FS; ctx.fillStyle = tom(0.85);
    ctx.fillText(op.texto || 'Craque do jogo', m.cx, H * 0.065 + 40 * u + t * 0.78 + 46 * u);
    var nota = j.nota != null && j.nota !== '' ? 'nota ' + String(j.nota).replace('.', ',') : (j.numero != null && j.numero !== '' ? 'camisa ' + j.numero : nomeClube(op));
    rodape(ctx, W, H, op, m, nota, a);
  }
  // ---------- convocação em lista: a lista por setor do lado e o jogador escolhido de fundo ----------
  var SETOR = { GOL: 'Goleiros', ZAG: 'Defensores', LAT: 'Defensores', VOL: 'Meio-campo', MEI: 'Meio-campo', ATA: 'Atacantes' };
  function lista(ctx, W, H, op) {
    var m = medidas(W, H), a = acento(op), u = m.u, j = op.jogador || {}, img = j.img && !j.desenho ? j.img : null;
    fundo(ctx, W, H, op);
    var gente = (op.elenco && op.elenco.length ? op.elenco : (op.titulares || []).concat(op.reservas || []));
    var grupos = [['Goleiros', []], ['Defensores', []], ['Meio-campo', []], ['Atacantes', []]];
    gente.forEach(function (p) { var g = SETOR[String(p.pos || '').toUpperCase()] || 'Meio-campo'; grupos.filter(function (x) { return x[0] === g; })[0][1].push(p); });
    grupos = grupos.filter(function (g) { return g[1].length; }).map(function (g) { return [g[0], g[1].slice(0, 8)]; });
    if (img) { // jogador de fundo, à direita, inteiro
      var fg = figura(ctx, img, !!j.recortada, W * 0.76, W * 0.46, H * 0.8, H);
      if (fg && !j.recortada) { var gl = ctx.createLinearGradient(fg.x, 0, fg.x + fg.w * 0.35, 0); gl.addColorStop(0, FUNDO); gl.addColorStop(1, escuro(0)); ctx.fillStyle = gl; ctx.fillRect(fg.x, fg.y, fg.w * 0.35, fg.h);
        var gt = ctx.createLinearGradient(0, fg.y, 0, fg.y + fg.h * 0.25); gt.addColorStop(0, FUNDO); gt.addColorStop(1, escuro(0)); ctx.fillStyle = gt; ctx.fillRect(0, fg.y, W, fg.h * 0.25); }
      var gb = ctx.createLinearGradient(0, H * 0.8, 0, H); gb.addColorStop(0, escuro(0)); gb.addColorStop(1, escuro(0.9)); ctx.fillStyle = gb; ctx.fillRect(0, H * 0.8, W, H * 0.2);
    }
    var x0 = W * 0.07, colW = img ? W * 0.44 : W * 0.86;
    espacadoCabe(ctx, nomeClube(op), x0, H * 0.06, 15 * u, CINZA, 3.2 * u, colW, 'left');
    ctx.textAlign = 'left'; var tt = 96 * u; ctx.font = fc(tt); var tit = String(op.titulo || 'Convocados').toUpperCase();
    while (ctx.measureText(tit).width > colW && tt > 30) { tt -= 3; ctx.font = fc(tt); }
    ctx.fillStyle = BRANCO; ctx.textBaseline = 'alphabetic'; ctx.fillText(tit, x0, H * 0.06 + 22 * u + tt * 0.78);
    ctx.fillStyle = a; ctx.fillRect(x0, H * 0.06 + 40 * u + tt * 0.78, 64 * u, Math.max(2, 3 * u));
    // tamanho da letra pra caber tudo entre o título e o rodapé
    var yI = H * 0.06 + 86 * u + tt * 0.78, yF = H * 0.86, duas = !img && grupos.length > 2;
    var col = duas ? [grupos.slice(0, Math.ceil(grupos.length / 2)), grupos.slice(Math.ceil(grupos.length / 2))] : [grupos];
    var linhasMax = Math.max.apply(null, col.map(function (c) { return c.reduce(function (s, g) { return s + 1.7 + g[1].length; }, 0); }));
    var px = Math.max(12 * u, Math.min(30 * u, (yF - yI) / Math.max(1, linhasMax) / 1.45)), lh = px * 1.45;
    col.forEach(function (c, ci) {
      var x = x0 + ci * (W * 0.45), y = yI + px, w = duas ? W * 0.4 : colW;
      c.forEach(function (g) {
        espacadoCabe(ctx, g[0], x, y, px * 0.62, a, 2.6 * u, w, 'left', '700'); y += lh * 1.05;
        g[1].forEach(function (p) {
          var num = p.numero != null && p.numero !== '' ? String(p.numero) : '';
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = fc(px * 1.05); ctx.fillStyle = CINZA; ctx.fillText(num, x, y);
          espacadoCabe(ctx, p.nome, x + px * 1.9, y, px * 0.78, BRANCO, 1.2 * u, w - px * 2.1, 'left', '700');
          y += lh;
        });
        y += lh * 0.65;
      });
    });
    var rod = op.treinador ? 'Técnico: ' + op.treinador : nomeClube(op);
    if (img) { espacadoCabe(ctx, rod, x0, H * 0.885, 15 * u * 1.3, CINZA, 3.2 * u, colW, 'left'); ctx.fillStyle = a; ctx.fillRect(x0, H * 0.885 + 22 * u, 64 * u, Math.max(2, 3 * u)); } // do lado da lista, sem passar por cima da foto
    else rodape(ctx, W, H, op, m, rod, a);
  }
  // ---------- capas (nota oficial, bastidores, e as outras artes no mesmo estilo) ----------
  function capa(ctx, W, H, op, tit, sub) {
    var m = medidas(W, H), a = acento(op), u = m.u;
    fundo(ctx, W, H, op);
    var t = Math.min(W * 0.36, 250 * u, (m.base - m.topo) * 0.42), yE = m.centro(t + 100 * u + 70 * u) + t / 2;
    escudoOuVazio(ctx, op.escudo, m.cx, yE, t, u);
    var yT = yE + t * 0.5 + 100 * u, tp = titulo(ctx, tit, m.cx, yT, 104 * u, W * 0.88);
    traco(ctx, m.cx, yT + 26 * u, 84 * u, a, u);
    if (sub) espacadoCabe(ctx, sub, m.cx, yT + 66 * u, 15 * u, CINZA, 2.8 * u, W * 0.84);
    return tp;
  }
  var NOVOS = { proximoJogo: 'Próximo jogo', classificacao: 'Classificação', notaOficial: 'Nota oficial', capa: 'Capa de destaque' };
  var TITULO_CAPA = { contratacao: 'Reforço', convocacao: 'Convocados', lista: 'Convocados', numeracoes: 'Numeração', noticia: 'Notícia', renovacao: 'Renovou', saida: 'Obrigado', notaOficial: 'Nota oficial', capa: 'Bastidores' };
  function desenharMinimal(tipo, ctx, W, H, op) {
    if (tipo === 'proximoJogo') return proximoJogo(ctx, W, H, op);
    if (tipo === 'fimDeJogo') return fimDeJogo(ctx, W, H, op);
    if (tipo === 'escalacao') return escalacao(ctx, W, H, op);
    if (tipo === 'classificacao') return classificacao(ctx, W, H, op);
    if (tipo === 'craque') return craque(ctx, W, H, op);
    if (tipo === 'lista') return lista(ctx, W, H, op);
    var jf = op.jogador || {};
    // reforço, renovação, saída e convocação com foto: o jogador inteiro, o título em cima e o nome grande
    if (['contratacao', 'convocacao', 'renovacao', 'saida'].indexOf(tipo) >= 0 && jf.img && !jf.desenho)
      return craque(ctx, W, H, Object.assign({}, op, { titulo: op.titulo || TITULO_CAPA[tipo], texto: op.texto || (jf.numero != null && jf.numero !== '' ? 'camisa ' + jf.numero : nomeClube(op)) }));
    var j = op.jogador || {}, comJog = ['contratacao', 'convocacao', 'renovacao', 'saida'].indexOf(tipo) >= 0 && j.nome;
    return capa(ctx, W, H, op, op.titulo || TITULO_CAPA[tipo] || 'Liga HubLab', comJog ? j.nome + (j.numero != null && j.numero !== '' ? ' · ' + j.numero : '') : (op.texto || nomeClube(op)));
  }

  // ---------- dados da liga pra arte (qualquer time) ----------
  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function parseFuso(f) { var m = /^([+-])(\d\d):?(\d\d)$/.exec(f || '-03:00'); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : -180; }
  function dadosDaLiga(liga, sigla, G, escudoDe) {
    var out = { liga: { nome: (liga && liga.nome) || 'Liga HubLab', rodada: liga && liga.rodadaAtual, tabela: [] } };
    if (!liga || !liga.clubes || !G) return out;
    var off = parseFuso(liga.config && liga.config.fuso);
    try {
      out.liga.tabela = G.tabela(liga).map(function (t) { return { sigla: t.sigla, nome: t.nome, j: t.j, sg: t.sg, pts: t.pts, escudo: escudoDe(t.sigla) }; });
    } catch (e) { /* sem tabela */ }
    var c = liga.clubes[sigla]; if (!c) return out;
    var prox = G.proximoJogoDe ? G.proximoJogoDe(liga, sigla) : null;
    if (prox) {
      var advS = prox.casa === sigla ? prox.fora : prox.casa, adv = liga.clubes[advS] || {}, casa = liga.clubes[prox.casa] || {};
      var d = prox.inicio ? new Date(Date.parse(prox.inicio) + off * 60000) : null;
      out.proximo = { adversario: adv.nome || advS, siglaAdv: advS, escudoAdv: escudoDe(advS), mando: prox.casa === sigla ? 'casa' : 'fora', rodada: prox.rodada,
        dia: d ? DIAS[d.getUTCDay()] + ' ' + ('0' + d.getUTCDate()).slice(-2) + '/' + ('0' + (d.getUTCMonth() + 1)).slice(-2) : '', hora: d ? d.getUTCHours() + 'h' + (d.getUTCMinutes() ? ('0' + d.getUTCMinutes()).slice(-2) : '') : '',
        estadio: casa.estadio && casa.estadio.nome ? casa.estadio.nome : '' };
    }
    var ult = (liga.jogos || []).filter(function (j) { return j.placar && (j.casa === sigla || j.fora === sigla); })
      .sort(function (x, y) { return Date.parse(y.inicio || 0) - Date.parse(x.inicio || 0); })[0];
    if (ult) {
      var souCasa = ult.casa === sigla, aS = souCasa ? ult.fora : ult.casa;
      out.resultado = { nos: ult.placar[souCasa ? 0 : 1], eles: ult.placar[souCasa ? 1 : 0], mando: souCasa ? 'casa' : 'fora', adversario: (liga.clubes[aS] || {}).nome || aS, escudoAdv: escudoDe(aS), rodada: ult.rodada,
        gols: (ult.gols || []).map(function (g) { var doCasa = g.time === 0; return { nome: g.nome + (g.contra ? ' (contra)' : ''), min: g.minTexto || g.min, nosso: doCasa === souCasa }; }) };
    }
    return out;
  }

  // ---------- liga no módulo de artes ----------
  var desenharAntes = AT.desenhar, descreverAntes = AT.descrever;
  Object.keys(NOVOS).forEach(function (t) { if (AT.TIPOS.indexOf(t) < 0) AT.TIPOS.push(t); AT.NOMES_TIPO[t] = NOVOS[t]; });
  if (AT.ESTILOS.indexOf('minimal') < 0) AT.ESTILOS.unshift('minimal');
  AT.NOMES_ESTILO.minimal = 'Minimalista preto';
  ['minimalClaro', 'minimalEscudo', 'minimalCor'].forEach(function (e) { if (AT.ESTILOS.indexOf(e) < 0) AT.ESTILOS.splice(1, 0, e); AT.NOMES_ESTILO[e] = TEMAS[e]; });
  AT.FONTES_TITULO = Object.keys(FONTES_TITULO); AT.NOMES_FONTE_TITULO = { condensada: 'Estreita e forte', serifa: 'Clássica (com serifa)', moderna: 'Moderna', retro: 'Retrô inclinada' };
  function ehMinimal(e) { return !!TEMAS[e]; }
  AT.ehMinimal = ehMinimal;
  AT.TIPOS_SO_MINIMAL = Object.keys(NOVOS);
  AT.desenhar = function (tipo, ctx, W, H, op) {
    op = op || {};
    if (ehMinimal(op.estilo) || AT.TIPOS_SO_MINIMAL.indexOf(tipo) >= 0) {
      aplicarTema(op);
      ctx.save(); try { return desenharMinimal(tipo, ctx, W, H, op); } finally { ctx.restore(); }
    }
    return desenharAntes(tipo, ctx, W, H, op);
  };
  AT.descrever = function (tipo, op) {
    op = op || {}; var cl = (op.clube && op.clube.nome) || 'time', L = op.liga || {};
    if (tipo === 'proximoJogo') { var p = op.proximo || {}, jg = op.jogo || {};
      return 'Arte de próximo jogo do ' + cl + ', fundo preto: contra ' + (jg.adversario || p.adversario || 'adversário a definir') + ([jg.data || p.dia, jg.hora || p.hora].filter(Boolean).length ? ', ' + [jg.data || p.dia, jg.hora || p.hora].filter(Boolean).join(' às ') : '') + '.'; }
    if (tipo === 'classificacao') return 'Arte da classificação' + (L.rodada ? ' na rodada ' + L.rodada : '') + ': ' + (L.tabela || []).slice(0, 8).map(function (t, i) { return (i + 1) + 'º ' + t.nome + ' ' + t.pts + ' pontos'; }).join(', ') + '.';
    if (tipo === 'notaOficial' || tipo === 'capa') return 'Capa no estilo minimalista do ' + cl + ': escudo no meio e o título ' + String(op.titulo || TITULO_CAPA[tipo]).toUpperCase() + '.';
    if (ehMinimal(op.estilo) && tipo === 'fimDeJogo' && !(op.placar && (op.placar.nos != null || op.placar.eles != null))) {
      var r = op.resultado || {}; if (r.nos == null) return 'Fim de jogo: o ' + cl + ' ainda não jogou.';
      return 'Fim de jogo, fundo preto: ' + cl + ' ' + r.nos + ' x ' + r.eles + ' ' + r.adversario + '.' + ((r.gols || []).length ? ' Gols: ' + r.gols.map(function (g) { return g.nome + ' ' + g.min + "'"; }).join(', ') + '.' : '');
    }
    if (ehMinimal(op.estilo) && tipo === 'craque') return 'Destaque da partida, fundo preto: ' + ((op.jogador || {}).nome || 'jogador') + ((op.jogador || {}).nota ? ', nota ' + op.jogador.nota : '') + ', ' + cl + '.';
    return descreverAntes(tipo, op);
  };
  AT.acento = acento;
  AT.dadosDaLiga = dadosDaLiga;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
