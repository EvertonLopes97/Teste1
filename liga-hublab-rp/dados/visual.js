/*
 * Liga HubLab RP — visual de cada jogador (o "estilo que a pessoa montou").
 * O mesmo objeto desenha o rosto (foto gerada, quando o jogador não tem foto própria)
 * e veste o boneco 3D: manga curta ou longa, chuteira, meião, cabelo, barba, pele, luva, altura e porte.
 * Script clássico: funciona com dois cliques no index.html e também no Node (servidor).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaVisual = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // tons de pele (1 = mais claro, 7 = mais escuro)
  var PELE = { 1: '#f6d7c3', 2: '#eac4a4', 3: '#d9a77f', 4: '#c18a5e', 5: '#a06b43', 6: '#7c4f2f', 7: '#5a3620' };
  var COR_CABELO = { preto: '#141110', castanho: '#4a2d1a', loiro: '#d8b45c', ruivo: '#a5431c', grisalho: '#9a9a9a',
                     platinado: '#efe9d8', azul: '#2a6fd6', verde: '#2e9e55', rosa: '#e0559a', vermelho: '#c21f2a' };
  var COR_CHUTEIRA = { preta: '#121212', branca: '#f2f2f2', laranja: '#ff7a00', rosa: '#ff4fa3', azul: '#1e88ff',
                       verde: '#19c25a', dourada: '#d4a017', vermelha: '#e11d2e', amarela: '#ffd400', roxa: '#8b5cf6' };

  var OPCOES = {
    pele: ['1', '2', '3', '4', '5', '6', '7'],
    cabelo: ['careca', 'raspado', 'curto', 'topete', 'black', 'cacheado', 'trancas', 'dreads', 'moicano', 'longo', 'coque'],
    corCabelo: Object.keys(COR_CABELO),
    barba: ['nenhuma', 'rala', 'bigode', 'cavanhaque', 'cheia'],
    manga: ['curta', 'longa'],
    chuteira: Object.keys(COR_CHUTEIRA),
    cano: ['baixo', 'alto'],
    meiao: ['alto', 'baixo'],
    luva: ['nao', 'sim'],
    faixa: ['nenhuma', 'testeira'],
    porte: ['magro', 'normal', 'forte'],
    oculos: ['nao', 'sim'],
    // acessórios do RP (itens da loja do jogador; na fase de teste são todos de graça)
    brinco: ['nenhum', 'ponto', 'argola', 'cruz', 'dois'],
    corBrinco: ['prata', 'dourado', 'preto', 'diamante'],
    corrente: ['nao', 'prata', 'dourada'],
    munhequeira: ['nao', 'branca', 'preta', 'colorida'],
    tatuagem: ['nao', 'braco', 'pescoco']
  };
  // o que é item de loja: hoje tudo sai de graça (preco 0). Cobrar de verdade só quando o dono da liga decidir como.
  var LOJA = {
    brinco: { nome: 'Brinco', preco: 0 }, corBrinco: { nome: 'Cor do brinco', preco: 0 }, corrente: { nome: 'Corrente', preco: 0 },
    munhequeira: { nome: 'Munhequeira', preco: 0 }, tatuagem: { nome: 'Tatuagem', preco: 0 }, chuteira: { nome: 'Chuteira colorida', preco: 0 }
  };
  var COR_METAL = { prata: '#d1d5db', dourado: '#e0b43a', preto: '#1f1f1f', diamante: '#bfefff' };
  var NOMES = {
    pele: 'tom de pele', cabelo: 'cabelo', corCabelo: 'cor do cabelo', barba: 'barba', manga: 'manga', chuteira: 'chuteira',
    cano: 'cano da chuteira', meiao: 'meião', luva: 'luva', faixa: 'faixa na cabeça', porte: 'porte', oculos: 'óculos esportivo', altura: 'altura (cm)',
    brinco: 'brinco', corBrinco: 'cor do brinco', corrente: 'corrente', munhequeira: 'munhequeira', tatuagem: 'tatuagem'
  };

  function rngDe(texto) {
    var h = 2166136261 >>> 0;
    texto = String(texto);
    for (var i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    var a = h;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sorteio(r, pesos) { // pesos: { valor: peso }
    var tot = 0, k; for (k in pesos) tot += pesos[k];
    var x = r() * tot; for (k in pesos) { x -= pesos[k]; if (x <= 0) return k; }
    return k;
  }

  // visual automático (sempre o mesmo pro mesmo nome), pros jogadores que a liga gera
  function gerarVisual(semente, pos) {
    var r = rngDe('visual|' + semente);
    var pele = sorteio(r, { 1: 1, 2: 2, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1.5 });
    var cabelo = sorteio(r, { careca: 0.6, raspado: 2.2, curto: 2.5, topete: 1.2, black: 1.2, cacheado: 1.2, trancas: 0.8, dreads: 0.5, moicano: 0.6, longo: 0.5, coque: 0.4 });
    var corCabelo = sorteio(r, Number(pele) <= 2 ? { preto: 2, castanho: 3, loiro: 2, ruivo: 0.6, grisalho: 0.2, platinado: 0.4 }
                                                 : { preto: 6, castanho: 2, loiro: 0.3, platinado: 0.6, grisalho: 0.2, azul: 0.15, vermelho: 0.15 });
    return {
      pele: pele, cabelo: cabelo, corCabelo: corCabelo,
      barba: sorteio(r, { nenhuma: 4, rala: 2, bigode: 0.5, cavanhaque: 1.2, cheia: 1.3 }),
      manga: r() < 0.82 ? 'curta' : 'longa',
      chuteira: sorteio(r, { preta: 3, branca: 2, laranja: 1, rosa: 0.8, azul: 1, verde: 0.8, dourada: 0.5, vermelha: 0.8, amarela: 0.6, roxa: 0.5 }),
      cano: r() < 0.3 ? 'alto' : 'baixo',
      meiao: r() < 0.85 ? 'alto' : 'baixo',
      luva: pos === 'GOL' ? 'sim' : 'nao',
      faixa: r() < 0.08 ? 'testeira' : 'nenhuma',
      porte: sorteio(r, { magro: 1, normal: 3, forte: pos === 'ZAG' || pos === 'GOL' ? 2.5 : 1 }),
      oculos: 'nao', brinco: 'nenhum', corBrinco: 'prata', corrente: 'nao', munhequeira: 'nao', tatuagem: 'nao',
      altura: Math.round((pos === 'GOL' || pos === 'ZAG' ? 182 : 172) + r() * 18 - 6),
      formato: Math.floor(r() * 4), olhos: Math.floor(r() * 3), nariz: Math.floor(r() * 3)
    };
  }

  // aceita o que a pessoa mandou (objeto ou texto "manga=longa,chuteira=laranja") e completa o resto
  function normalizarVisual(v, semente, pos) {
    if (typeof v === 'string') {
      var o = {};
      v.split(/[,&|]/).forEach(function (par) {
        var kv = par.split('='); if (kv.length !== 2) return;
        o[kv[0].trim()] = kv[1].trim().toLowerCase();
      });
      v = o;
    }
    var base = gerarVisual(semente || 'x', pos);
    if (!v || typeof v !== 'object') return base;
    var r = {};
    Object.keys(base).forEach(function (k) {
      var val = v[k];
      if (k === 'altura') { var a = parseInt(val, 10); r[k] = a >= 150 && a <= 210 ? a : base[k]; return; }
      if (k === 'formato' || k === 'olhos' || k === 'nariz') { var n = parseInt(val, 10); r[k] = n >= 0 && n <= 3 ? n : base[k]; return; }
      if (k === 'luva' && pos === 'GOL') { r[k] = 'sim'; return; }
      val = val === undefined || val === null ? '' : String(val).toLowerCase().trim();
      if (val === 'sem') val = k === 'barba' ? 'nenhuma' : 'nao';
      r[k] = OPCOES[k] && OPCOES[k].indexOf(val) >= 0 ? val : base[k];
    });
    return r;
  }

  function cores(v) {
    return { pele: PELE[v.pele] || PELE[4], cabelo: COR_CABELO[v.corCabelo] || COR_CABELO.preto,
             chuteira: COR_CHUTEIRA[v.chuteira] || COR_CHUTEIRA.preta };
  }

  function sombra(hex, f) { // escurece (f<1) ou clareia (f>1) uma cor
    var n = parseInt(String(hex).replace('#', ''), 16); if (!isFinite(n)) return hex;
    var r = Math.min(255, Math.round(((n >> 16) & 255) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  // texto curto do visual, pro leitor de tela e pra legenda
  function descrever(v) {
    if (!v) return '';
    var p = [];
    p.push('pele tom ' + v.pele + ' de 7');
    if (v.cabelo === 'careca') p.push('careca'); else p.push('cabelo ' + v.cabelo + ' ' + v.corCabelo);
    if (v.barba !== 'nenhuma') p.push(v.barba === 'cheia' ? 'barba cheia' : v.barba === 'rala' ? 'barba rala' : v.barba);
    p.push('camisa de manga ' + v.manga);
    p.push('chuteira ' + v.chuteira + (v.cano === 'alto' ? ' de cano alto' : ''));
    if (v.meiao === 'baixo') p.push('meião baixo');
    if (v.luva === 'sim') p.push('luvas');
    if (v.faixa === 'testeira') p.push('faixa na cabeça');
    if (v.brinco && v.brinco !== 'nenhum') p.push('brinco ' + (v.brinco === 'dois' ? 'duplo' : v.brinco) + ' ' + (v.corBrinco || 'prata'));
    if (v.corrente && v.corrente !== 'nao') p.push('corrente ' + v.corrente);
    if (v.munhequeira && v.munhequeira !== 'nao') p.push('munhequeira ' + v.munhequeira);
    if (v.tatuagem && v.tatuagem !== 'nao') p.push('tatuagem no ' + v.tatuagem);
    if (v.oculos === 'sim') p.push('óculos esportivo');
    p.push(v.altura + ' cm');
    return p.join(', ');
  }

  // ---------- rosto desenhado (vira a "foto" do jogador até ele mandar a dele) ----------
  function desenharRosto(ctx, tam, v, camisa, golaCor, op) { // op.soRosto: sem fundo, ombro e pescoço (pro rosto do boneco 3D)
    var so = !!(op && op.soRosto);
    var c = cores(v), s = tam / 256, r = rngDe('rosto|' + v.formato + v.olhos + v.nariz + v.pele);
    ctx.save(); ctx.scale(s, s);
    // fundo
    if (!so) { var g = ctx.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#2a3346'); g.addColorStop(1, '#101521');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256); }
    // ombros e camisa
    var largOmbro = v.porte === 'forte' ? 116 : v.porte === 'magro' ? 92 : 104;
    if (!so) {
    ctx.fillStyle = camisa || '#1d4ed8';
    ctx.beginPath(); ctx.moveTo(128 - largOmbro, 256); ctx.quadraticCurveTo(128 - largOmbro, 196, 128 - 40, 186);
    ctx.lineTo(128 + 40, 186); ctx.quadraticCurveTo(128 + largOmbro, 196, 128 + largOmbro, 256); ctx.closePath(); ctx.fill();
    ctx.fillStyle = golaCor || '#ffffff';
    ctx.beginPath(); ctx.moveTo(98, 186); ctx.lineTo(128, 214); ctx.lineTo(158, 186); ctx.lineTo(150, 186); ctx.lineTo(128, 204); ctx.lineTo(106, 186); ctx.closePath(); ctx.fill();
    // pescoço
    ctx.fillStyle = sombra(c.pele, 0.86); ctx.fillRect(108, 160, 40, 34);
    if (v.tatuagem === 'pescoco') { ctx.strokeStyle = 'rgba(20,20,40,0.55)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(114, 166); ctx.quadraticCurveTo(122, 176, 116, 186); ctx.moveTo(120, 170); ctx.lineTo(126, 180); ctx.stroke(); }
    if (v.tatuagem === 'braco') { ctx.fillStyle = 'rgba(20,20,40,0.5)'; ctx.fillRect(128 - largOmbro + 4, 230, 18, 22); ctx.fillRect(128 + largOmbro - 22, 230, 18, 22); }
    if (v.corrente === 'prata' || v.corrente === 'dourada') {
      ctx.strokeStyle = v.corrente === 'dourada' ? COR_METAL.dourado : COR_METAL.prata; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(108, 168); ctx.quadraticCurveTo(128, 200, 148, 168); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(128, 190, 4, 0, Math.PI * 2); ctx.fill();
    }
    }
    // cabelo de trás (longo, trancas, dreads)
    ctx.fillStyle = c.cabelo;
    if (v.cabelo === 'longo') { ctx.beginPath(); ctx.ellipse(128, 128, 66, 86, 0, 0, Math.PI * 2); ctx.fill(); }
    if (v.cabelo === 'dreads' || v.cabelo === 'trancas') {
      for (var t = 0; t < 9; t++) { var tx = 74 + t * 13.5; ctx.fillRect(tx, 96, v.cabelo === 'dreads' ? 9 : 6, 92 + (t % 3) * 6); }
    }
    // orelhas e cabeça
    var largC = [50, 54, 47, 52][v.formato] || 50, altC = [62, 60, 66, 58][v.formato] || 62;
    ctx.fillStyle = sombra(c.pele, 0.93);
    ctx.beginPath(); ctx.ellipse(128 - largC, 120, 10, 15, 0, 0, Math.PI * 2); ctx.ellipse(128 + largC, 120, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.pele; ctx.beginPath(); ctx.ellipse(128, 112, largC, altC, 0, 0, Math.PI * 2); ctx.fill();
    desenharBrinco(ctx, v, largC);
    // cabelo de cima
    ctx.fillStyle = c.cabelo;
    var topo = 112 - altC;
    switch (v.cabelo) {
      case 'raspado': ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.ellipse(128, topo + 26, largC - 2, 30, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1; break;
      case 'curto': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC + 1, 32, 0, Math.PI, 0); ctx.fill(); break;
      case 'topete': ctx.beginPath(); ctx.ellipse(128, topo + 22, largC + 1, 30, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.ellipse(118, topo + 2, 30, 16, -0.3, 0, Math.PI * 2); ctx.fill(); break;
      case 'black': ctx.beginPath(); ctx.ellipse(128, topo + 20, largC + 22, 46, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.ellipse(128, topo + 20, largC + 22, 14, 0, 0, Math.PI); ctx.fill(); break;
      case 'cacheado': for (var k = 0; k < 11; k++) { ctx.beginPath(); ctx.arc(128 - largC + k * largC / 5, topo + 14 + (k % 2) * 7, 13, 0, Math.PI * 2); ctx.fill(); } break;
      case 'trancas': case 'dreads': ctx.beginPath(); ctx.ellipse(128, topo + 22, largC + 2, 30, 0, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = sombra(c.cabelo, 1.6); ctx.lineWidth = 2;
        for (var q = -3; q <= 3; q++) { ctx.beginPath(); ctx.moveTo(128 + q * 12, topo + 2); ctx.lineTo(128 + q * 14, topo + 28); ctx.stroke(); } break;
      case 'moicano': ctx.beginPath(); ctx.ellipse(128, topo + 10, 13, 30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.ellipse(128, topo + 26, largC - 2, 28, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1; break;
      case 'longo': ctx.beginPath(); ctx.ellipse(128, topo + 22, largC + 4, 30, 0, Math.PI, 0); ctx.fill(); break;
      case 'coque': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC + 1, 30, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.arc(128, topo - 8, 17, 0, Math.PI * 2); ctx.fill(); break;
    }
    if (v.faixa === 'testeira') { ctx.fillStyle = golaCor || '#ffffff'; ctx.fillRect(128 - largC, topo + 30, largC * 2, 9); }
    // sobrancelhas, olhos, nariz, boca
    var oy = 108, ox = 22;
    ctx.fillStyle = sombra(c.cabelo === COR_CABELO.platinado ? '#6b5a3a' : c.cabelo, 1);
    ctx.fillRect(128 - ox - 13, oy - 17 + (v.olhos === 2 ? 2 : 0), 24, 5); ctx.fillRect(128 + ox - 11, oy - 17 + (v.olhos === 2 ? 2 : 0), 24, 5);
    ctx.fillStyle = '#ffffff';
    var abertura = [7, 5, 6][v.olhos] || 6;
    ctx.beginPath(); ctx.ellipse(128 - ox, oy, 10, abertura, 0, 0, Math.PI * 2); ctx.ellipse(128 + ox, oy, 10, abertura, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath(); ctx.arc(128 - ox + 1, oy, 4.5, 0, Math.PI * 2); ctx.arc(128 + ox + 1, oy, 4.5, 0, Math.PI * 2); ctx.fill();
    if (v.oculos === 'sim') { ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.strokeRect(128 - ox - 15, oy - 11, 30, 22); ctx.strokeRect(128 + ox - 15, oy - 11, 30, 22); }
    ctx.fillStyle = sombra(c.pele, 0.8);
    var larN = [7, 9, 11][v.nariz] || 9;
    ctx.beginPath(); ctx.moveTo(128, oy + 6); ctx.lineTo(128 - larN, oy + 30); ctx.lineTo(128 + larN, oy + 30); ctx.closePath(); ctx.fill();
    // barba
    ctx.fillStyle = c.cabelo;
    if (v.barba === 'cheia') { ctx.globalAlpha = 0.92; ctx.beginPath(); ctx.ellipse(128, 150, largC - 6, 26, 0, 0, Math.PI); ctx.fill(); ctx.fillRect(128 - largC + 4, 128, 12, 26); ctx.fillRect(128 + largC - 16, 128, 12, 26); ctx.globalAlpha = 1; }
    if (v.barba === 'rala') { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(128, 150, largC - 8, 24, 0, 0, Math.PI); ctx.fill(); ctx.globalAlpha = 1; }
    if (v.barba === 'cavanhaque') ctx.fillRect(116, 156, 24, 16);
    if (v.barba === 'bigode' || v.barba === 'cavanhaque' || v.barba === 'cheia') ctx.fillRect(110, 140, 36, 6);
    ctx.fillStyle = '#7a2e2e'; ctx.beginPath(); ctx.ellipse(128, 151, 14, 4.5, 0, 0, Math.PI); ctx.fill();
    ctx.restore();
  }

  function desenharBrinco(ctx, v, largC) {
    if (!v.brinco || v.brinco === 'nenhum') return;
    var cor = COR_METAL[v.corBrinco] || COR_METAL.prata, lados = [-1, 1];
    lados.forEach(function (l) {
      var x = 128 + l * (largC + 2), y = 133;
      ctx.fillStyle = cor; ctx.strokeStyle = cor; ctx.lineWidth = 2.5;
      if (v.brinco === 'argola') { ctx.beginPath(); ctx.arc(x, y + 5, 6, 0, Math.PI * 2); ctx.stroke(); }
      else if (v.brinco === 'cruz') { ctx.fillRect(x - 1.5, y, 3, 13); ctx.fillRect(x - 4.5, y + 3, 9, 3); }
      else { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); if (v.brinco === 'dois') { ctx.beginPath(); ctx.arc(x, y - 9, 2.5, 0, Math.PI * 2); ctx.fill(); } }
      if (v.corBrinco === 'diamante') { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(x - 1, y - 2, 2, 2); }
    });
  }

  // escudo do time, desenhado a partir das cores e da sigla (provisório até cada clube mandar o seu)
  function desenharEscudo(ctx, tam, cores, sigla, modelo) {
    var s = tam / 128, c1 = cores.primaria || '#1d4ed8', c2 = cores.secundaria || '#ffffff';
    ctx.save(); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(114, 10); ctx.lineTo(114, 62); ctx.quadraticCurveTo(112, 104, 64, 122); ctx.quadraticCurveTo(16, 104, 14, 62); ctx.closePath();
    ctx.fillStyle = c1; ctx.fill(); ctx.save(); ctx.clip();
    ctx.fillStyle = c2;
    if (modelo === 'listras') for (var x = 22; x < 114; x += 24) ctx.fillRect(x, 10, 10, 120);
    else if (modelo === 'metade') ctx.fillRect(64, 10, 64, 120);
    else if (modelo === 'aros') for (var y = 40; y < 128; y += 26) ctx.fillRect(0, y, 128, 10);
    else if (modelo === 'faixa') { ctx.translate(64, 66); ctx.rotate(-0.7); ctx.fillRect(-90, -9, 180, 18); ctx.setTransform(s, 0, 0, s, 0, 0); }
    else ctx.fillRect(0, 10, 128, 18);
    ctx.restore();
    ctx.lineWidth = 7; ctx.strokeStyle = c2; ctx.stroke();
    ctx.fillStyle = c1; ctx.fillRect(22, 46, 84, 36); ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.strokeRect(22, 46, 84, 36);
    ctx.fillStyle = c2; ctx.font = 'bold 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(sigla || '').slice(0, 3), 64, 65);
    ctx.restore();
  }

  return { desenharEscudo: desenharEscudo, OPCOES: OPCOES, NOMES: NOMES, PELE: PELE, COR_CABELO: COR_CABELO, COR_CHUTEIRA: COR_CHUTEIRA,
           gerarVisual: gerarVisual, normalizarVisual: normalizarVisual, cores: cores, sombra: sombra,
           descrever: descrever, desenharRosto: desenharRosto, rngDe: rngDe, LOJA: LOJA };
});
