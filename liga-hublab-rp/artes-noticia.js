/*
 * Liga HubLab RP: artes no estilo "Portal de notícias" (10/12). Foto grande em cima, etiqueta na cor do time,
 * manchete em letra forte e linha fina embaixo, como os perfis de time de simulação que postam o dia a dia do clube.
 * Mais quatro artes: notícia livre, craque do jogo, renovação e despedida. Funcionam em todos os estilos.
 * Estende o artes-time.js (window.LigaArtes). Tudo desenhado aqui no aparelho; nada é postado.
 * Código original deste projeto. Sem logo nem nome de portal de verdade: o "jornal" é o próprio time ou a liga.
 */
(function (raiz) {
  'use strict';
  var AT = raiz && raiz.LigaArtes; if (!AT) return;
  var COR = /^#[0-9a-fA-F]{6}$/;
  function cor(c, p) { return COR.test(c || '') ? c : p; }
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function luz(h) { var c = rgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function contraste(h) { return luz(h) > 0.6 ? '#111111' : '#ffffff'; }
  var FT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
  function ft(peso, px) { return peso + ' ' + Math.round(px) + 'px ' + FT; }
  var NOME_POS = { GOL: 'goleiro', ZAG: 'zagueiro', LAT: 'lateral', VOL: 'volante', MEI: 'meia', ATA: 'atacante' };

  // quebra o texto em linhas que cabem na largura; diminui a letra se passar do máximo de linhas
  function linhas(ctx, txt, maxW, px, peso, maxL, min) {
    var t = px, out;
    for (;;) {
      ctx.font = ft(peso, t); out = []; var l = '';
      String(txt).split(/\s+/).forEach(function (p) { var tent = l ? l + ' ' + p : p; if (ctx.measureText(tent).width > maxW && l) { out.push(l); l = p; } else l = tent; });
      if (l) out.push(l);
      if (out.length <= maxL || t <= (min || 30)) break;
      t -= 4;
    }
    if (out.length > maxL) { out = out.slice(0, maxL); out[maxL - 1] = out[maxL - 1].replace(/\s*\S*$/, '') + '...'; }
    return { linhas: out, px: t };
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function escudoEm(ctx, fn, x, y, t) { if (!fn) return; ctx.save(); ctx.translate(x, y); try { fn(ctx, t); } catch (e) { /* sem escudo */ } ctx.restore(); }

  // etiqueta e manchete prontas de cada arte (a pessoa troca pelo título e pela frase dela)
  function textos(tipo, op) {
    var j = op.jogador || {}, n = j.nome || 'Jogador', cl = (op.clube && op.clube.nome) || 'time', adv = (op.jogo && op.jogo.adversario) || '';
    var pos = NOME_POS[j.pos] || '';
    var T = {
      contratacao: ['OFICIAL', n + ' é o novo reforço do ' + cl, op.vindoDe ? 'Chega do ' + op.vindoDe + ' pra vestir a camisa ' + (j.numero || '') : (pos ? 'O ' + pos + ' assina e já fica à disposição' : 'Já fica à disposição do treinador')],
      convocacao: ['RELACIONADO', n + ' está relacionado ' + (adv ? 'pro jogo contra o ' + adv : 'pra próxima partida'), [(op.jogo || {}).data, (op.jogo || {}).hora].filter(Boolean).join(' às ')],
      craque: ['CRAQUE DO JOGO', n + ' é eleito o melhor em campo' + (adv ? ' contra o ' + adv : ''), 'A torcida escolheu e o ' + cl + ' comemora'],
      renovacao: ['RENOVAÇÃO', n + ' renova com o ' + cl, 'Fica mais uma temporada com a camisa ' + (j.numero || '')],
      saida: ['DESPEDIDA', n + ' se despede do ' + cl, 'Obrigado por tudo. Boa sorte na nova casa'],
      noticia: ['NOTÍCIA', 'Novidade no ' + cl, '']
    };
    var t = T[tipo] || T.noticia;
    return { etiqueta: t[0], manchete: op.titulo || t[1], fina: op.texto || t[2] };
  }

  // ---------- estilo portal: foto em cima, manchete embaixo ----------
  function portal(ctx, W, H, tipo, op) {
    var c = (op.clube && op.clube.cores) || {}, c1 = cor(c.primaria, '#1e293b'), c2 = cor(c.secundaria, '#f8fafc'), j = op.jogador || {};
    var tx = textos(tipo, op), hFoto = Math.round(H * (H > W * 1.5 ? 0.6 : 0.58)), M = 64;
    // fundo
    ctx.fillStyle = '#0b0f17'; ctx.fillRect(0, 0, W, H);
    // área da foto: degradê do time, escudo grande apagado e o jogador por cima
    var g = ctx.createLinearGradient(0, 0, W, hFoto); g.addColorStop(0, c1); g.addColorStop(1, rgba(c2, 0.55));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hFoto);
    ctx.save(); ctx.globalAlpha = 0.12; escudoEm(ctx, op.escudo, W * 0.42, hFoto * 0.08, hFoto * 0.9); ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.08; ctx.fillStyle = '#ffffff';
    for (var q = -H; q < W; q += 90) { ctx.beginPath(); ctx.moveTo(q, hFoto); ctx.lineTo(q + 30, hFoto); ctx.lineTo(q + 30 + hFoto, 0); ctx.lineTo(q + hFoto, 0); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    if (j.img) {
      var im = j.img, iw = im.width || im.naturalWidth || 1, ih = im.height || im.naturalHeight || 1;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, hFoto); ctx.clip();
      if (j.recortada) { var e = Math.min(W * 0.9 / iw, hFoto * 0.96 / ih); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30; try { ctx.drawImage(im, (W - iw * e) / 2, hFoto - ih * e, iw * e, ih * e); } catch (x) { /* carregando */ } }
      else { var s = Math.max(W / iw, hFoto / ih); try { ctx.drawImage(im, (W - iw * s) / 2, (hFoto - ih * s) * 0.3, iw * s, ih * s); } catch (x) { /* carregando */ } }
      ctx.restore();
    } else escudoEm(ctx, op.escudo, W / 2 - hFoto * 0.3, hFoto * 0.18, hFoto * 0.6);
    // sombra no pé da foto pra ler a etiqueta
    var sb = ctx.createLinearGradient(0, hFoto * 0.7, 0, hFoto); sb.addColorStop(0, 'rgba(11,15,23,0)'); sb.addColorStop(1, 'rgba(11,15,23,0.95)');
    ctx.fillStyle = sb; ctx.fillRect(0, hFoto * 0.7, W, hFoto * 0.3 + 1);
    // número da camisa no canto da foto
    if (j.numero != null && j.numero !== '' && ['contratacao', 'renovacao', 'saida'].indexOf(tipo) >= 0) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.font = ft('900', 150); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText(String(j.numero), W - M, M);
    }
    // escudo pequeno e nome do time no alto
    escudoEm(ctx, op.escudo, M, M, 96);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = ft('800', 34); ctx.fillStyle = '#ffffff';
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10; ctx.fillText(String((op.clube && op.clube.nome) || '').toUpperCase().slice(0, 26), M + 112, M + 48); ctx.restore();
    // etiqueta
    var yE = hFoto - 36; ctx.font = ft('900', 34);
    var wE = ctx.measureText(tx.etiqueta).width + 48;
    var corE = luz(c1) > 0.85 ? '#111827' : c1; ctx.fillStyle = corE; rr(ctx, M, yE - 30, wE, 60, 8); ctx.fill();
    ctx.fillStyle = contraste(corE); ctx.textBaseline = 'middle'; ctx.fillText(tx.etiqueta, M + 24, yE + 2);
    // manchete
    var yM = hFoto + 70, maxL = H > W * 1.5 ? 4 : 3, rod = H - 110;
    var L = linhas(ctx, tx.manchete, W - M * 2, 78, '900', maxL, 44);
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'top'; ctx.font = ft('900', L.px);
    L.linhas.forEach(function (l, i) { ctx.fillText(l, M, yM + i * L.px * 1.12); });
    var yF = yM + L.linhas.length * L.px * 1.12 + 24;
    if (tx.fina && yF + 40 < rod - 20) {
      var F = linhas(ctx, tx.fina, W - M * 2, 38, '500', 2, 28); ctx.font = ft('500', F.px); ctx.fillStyle = 'rgba(226,232,240,0.85)';
      F.linhas.forEach(function (l, i) { if (yF + (i + 1) * F.px * 1.25 < rod - 10) ctx.fillText(l, M, yF + i * F.px * 1.25); });
    }
    // rodapé: linha na cor do time, nome da liga e o @ do time
    ctx.fillStyle = luz(c1) > 0.85 ? c2 : c1; ctx.fillRect(M, rod, 120, 8);
    ctx.textBaseline = 'alphabetic'; ctx.font = ft('700', 28); ctx.fillStyle = 'rgba(255,255,255,0.75)';
    var ig = op.insta || (op.clube && op.clube.insta) || '';
    ctx.fillText((op.liga || 'Liga HubLab RP') + '  •  Simulação' + (ig ? '  •  @' + String(ig).replace(/^@/, '') : ''), M, H - 48);
  }

  // ---------- liga no módulo ----------
  var NOVOS = { noticia: 'Notícia', craque: 'Craque do jogo', renovacao: 'Renovação', saida: 'Despedida' };
  Object.keys(NOVOS).forEach(function (t) { if (AT.TIPOS.indexOf(t) < 0) AT.TIPOS.push(t); AT.NOMES_TIPO[t] = NOVOS[t]; });
  if (AT.ESTILOS.indexOf('portal') < 0) AT.ESTILOS.splice(1, 0, 'portal');
  AT.NOMES_ESTILO.portal = 'Portal de notícias';
  var desenharAntes = AT.desenhar, descreverAntes = AT.descrever;
  var TITULO = { craque: 'CRAQUE DO JOGO', renovacao: 'RENOVOU', saida: 'OBRIGADO', noticia: 'NOTÍCIA' };
  AT.desenhar = function (tipo, ctx, W, H, op) {
    op = op || {};
    if (op.estilo === 'portal' && ['contratacao', 'convocacao', 'craque', 'renovacao', 'saida', 'noticia'].indexOf(tipo) >= 0) {
      ctx.save(); try { return portal(ctx, W, H, tipo, op); } finally { ctx.restore(); }
    }
    if (TITULO[tipo]) {
      var tx = textos(tipo, op), est = op.estilo === 'portal' ? 'luta' : op.estilo;
      return desenharAntes('contratacao', ctx, W, H, Object.assign({}, op, { estilo: est, titulo: tipo === 'noticia' ? (op.titulo || 'NOTÍCIA').slice(0, 24) : TITULO[tipo], texto: tipo === 'noticia' ? op.texto : (op.texto || tx.manchete) }));
    }
    return desenharAntes(tipo, ctx, W, H, op.estilo === 'portal' ? Object.assign({}, op, { estilo: 'luta' }) : op);
  };
  AT.descrever = function (tipo, op) {
    op = op || {};
    if (op.estilo === 'portal' || NOVOS[tipo]) {
      var tx = textos(tipo, op);
      return 'Arte ' + (AT.NOMES_TIPO[tipo] || tipo).toLowerCase() + (op.estilo === 'portal' ? ' no estilo portal de notícias' : '') + ': etiqueta ' + tx.etiqueta + ', manchete "' + tx.manchete + '"' + (tx.fina ? ', ' + tx.fina : '') + '.' +
        ((op.jogador || {}).img ? ' Com a foto.' : ' Sem foto, com o escudo.');
    }
    return descreverAntes(tipo, op);
  };
  AT.textosNoticia = textos;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
