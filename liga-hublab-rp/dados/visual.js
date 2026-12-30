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
  var NOMES_COR_CHUTEIRA = { preta: 'Preta', branca: 'Branca', laranja: 'Laranja', rosa: 'Rosa', azul: 'Azul', verde: 'Verde', dourada: 'Dourada', vermelha: 'Vermelha', amarela: 'Amarela', roxa: 'Roxa' };

  // desenhos de chuteira e de meião (sem marca de fábrica: só cor, faixa e textura)
  var NOMES_EST_CHUT = { lisa: 'Lisa', bico: 'Bico de outra cor', risca: 'Risca do lado', degrade: 'Degradê', sola: 'Sola colorida', faixas: 'Duas faixas',
    calcanhar: 'Calcanhar colorido', colarinho: 'Colarinho', raio: 'Raio', pontilhada: 'Pontilhada', camuflada: 'Camuflada', dentro: 'Lado de dentro',
    quadriculada: 'Quadriculada', chama: 'Chama', cadarco: 'Cadarço colorido', travas: 'Sola e calcanhar', marmore: 'Mármore', listrada: 'Listrada', time: 'Cores do time' };
  var NOMES_EST_MEIAO = { liso: 'Liso', listras: 'Duas listras no topo', listrado: 'Listrado', punho: 'Punho colorido', faixa: 'Faixa larga', pontilhado: 'Pontilhado',
    metade: 'Metade de cima', losango: 'Losangos' };
  var OPCOES = {
    pele: ['1', '2', '3', '4', '5', '6', '7'],
    cabelo: ['careca', 'raspado', 'curto', 'degrade', 'social', 'franja', 'espetado', 'topete', 'undercut', 'black', 'cacheado', 'trancas', 'dreads', 'moicano', 'longo', 'rabo', 'coque'],
    corCabelo: Object.keys(COR_CABELO),
    barba: ['nenhuma', 'rala', 'bigode', 'cavanhaque', 'cheia', 'curta', 'contorno', 'costeleta', 'cavanhaqueLongo', 'bigodao', 'ancora',
             'lenhador', 'vandyke', 'bigodeFino', 'ferradura', 'mosca', 'queixeira', 'porFazer', 'semBigode', 'imperial', 'fechada'],
    corBarba: ['cabelo', 'preto', 'castanho', 'ruivo', 'loiro', 'grisalho'],
    manga: ['curta', 'longa'],
    chuteira: Object.keys(COR_CHUTEIRA),
    cano: ['baixo', 'alto'],
    meiao: ['alto', 'baixo'],
    estiloChuteira: ['lisa', 'bico', 'risca', 'degrade', 'sola', 'faixas', 'calcanhar', 'colarinho', 'raio', 'pontilhada', 'camuflada', 'dentro', 'quadriculada', 'chama', 'cadarco', 'travas', 'marmore', 'listrada', 'time'],
    corChuteira2: Object.keys(COR_CHUTEIRA),
    estiloMeiao: ['liso', 'listras', 'listrado', 'punho', 'faixa', 'pontilhado', 'metade', 'losango'],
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
  // molduras da plaquinha de nome e foto no jogo 3D. "pago: true" fica pronto pra loja (por enquanto ninguém compra:
  // só quem organiza a liga pode dar). "arte" é a imagem que você gerar e puser em imagens/molduras/ (PNG 512x128, fundo transparente).
  var MOLDURAS = {
    padrao: { nome: 'Padrão', preco: 0 },
    torcida: { nome: 'Da torcida (dourada)', preco: 0, soCriado: true },
    ouro: { nome: 'Ouro', preco: 0, pago: true, cores: ['#fde68a', '#f59e0b', '#b45309'] },
    prata: { nome: 'Prata', preco: 0, pago: true, cores: ['#f8fafc', '#94a3b8', '#475569'] },
    neon: { nome: 'Neon', preco: 0, pago: true, cores: ['#22d3ee', '#a855f7', '#22d3ee'], brilho: true },
    fogo: { nome: 'Fogo', preco: 0, pago: true, cores: ['#fde047', '#f97316', '#dc2626'], brilho: true },
    diamante: { nome: 'Diamante', preco: 0, pago: true, cores: ['#e0f2fe', '#7dd3fc', '#e0f2fe', '#38bdf8'], brilho: true },
    lenda: { nome: 'Lenda (arte)', preco: 0, pago: true, arte: 'imagens/molduras/lenda.png', cores: ['#fbbf24', '#7c3aed', '#fbbf24'] }
  };
  // nomes pra mostrar (a escolha é pela imagem; o nome vai junto pra quem usa leitor de tela)
  var NOMES_CABELO = { careca: 'Careca', raspado: 'Raspado', curto: 'Curto', degrade: 'Degradê', social: 'Social de lado', franja: 'Franja',
    espetado: 'Espetado', topete: 'Topete', undercut: 'Undercut', black: 'Black power', cacheado: 'Cacheado', trancas: 'Tranças',
    dreads: 'Dreads', moicano: 'Moicano', longo: 'Longo', rabo: 'Rabo de cavalo', coque: 'Coque' };
  var FORMATOS_ROSTO = ['Oval', 'Redondo', 'Fino', 'Largo', 'Comprido', 'Quadrado'];
  var NOMES_OLHOS = ['Abertos', 'Puxados', 'Sérios', 'Grandes'];
  var NOMES_NARIZ = ['Fino', 'Médio', 'Largo', 'Pontudo'];
  // detalhes do rosto que mexem no próprio boneco 3D (cada um muda o desenho de verdade)
  var DETALHES_ROSTO = {
    queixo: ['Normal', 'Fino', 'Largo', 'Pra frente', 'Com furinho'],
    macas: ['Normais', 'Altas', 'Fundas'],
    boca: ['Média', 'Fina', 'Carnuda', 'Larga'],
    orelhas: ['Normais', 'Pequenas', 'Grandes', 'De abano'],
    sobrancelha: ['Média', 'Grossa', 'Fina', 'Arqueada'],
    marca: ['Nenhuma', 'Sardas', 'Pinta', 'Cicatriz', 'Olheiras']
  };
  // 30/12: 60 ajustes finos do rosto do boneco 3D (cada um vira uma variação do próprio modelo, MakeHuman CC0)
  // dois: 1 = vai de -1 a 1 (os dois lados); 0 = só de 0 a 1
  var AJUSTES_ROSTO = [
    { grupo: 'cabeca', nome: 'Cabeça', itens: [
      { id: 'cabecaLargura', nome: 'Largura', menos: 'Estreita', mais: 'Larga', dois: 1 },
      { id: 'cabecaAltura', nome: 'Altura', menos: 'Baixa', mais: 'Alta', dois: 1 },
      { id: 'cabecaFundo', nome: 'Profundidade', menos: 'Rasa', mais: 'Funda', dois: 1 },
      { id: 'cabecaRedonda', nome: 'Redonda', menos: '', mais: 'Bem redonda', dois: 0 },
      { id: 'cabecaQuadrada', nome: 'Quadrada', menos: '', mais: 'Bem quadrada', dois: 0 },
      { id: 'cabecaOval', nome: 'Oval', menos: '', mais: 'Bem oval', dois: 0 },
      { id: 'cabecaTriangulo', nome: 'Triangular', menos: '', mais: 'Bem triangular', dois: 0 },
      { id: 'cabecaGordura', nome: 'Gordinha', menos: 'Seca', mais: 'Cheia', dois: 1 },
    ] },
    { grupo: 'testa', nome: 'Testa', itens: [
      { id: 'testaAltura', nome: 'Altura da testa', menos: 'Baixa', mais: 'Alta', dois: 1 },
      { id: 'testaInclinada', nome: 'Inclinação', menos: 'Reta', mais: 'Pra trás', dois: 1 },
      { id: 'temporas', nome: 'Têmporas', menos: 'Fundas', mais: 'Cheias', dois: 1 },
    ] },
    { grupo: 'sobrancelha', nome: 'Sobrancelha', itens: [
      { id: 'sobrAltura', nome: 'Altura', menos: 'Baixa', mais: 'Alta', dois: 1 },
      { id: 'sobrAngulo', nome: 'Ângulo', menos: 'Caída', mais: 'Levantada', dois: 1 },
      { id: 'sobrSaliente', nome: 'Osso da sobrancelha', menos: 'Liso', mais: 'Saliente', dois: 1 },
    ] },
    { grupo: 'olhos', nome: 'Olhos', itens: [
      { id: 'olhoTamanho', nome: 'Tamanho', menos: 'Pequenos', mais: 'Grandes', dois: 1 },
      { id: 'olhoAbertura', nome: 'Abertura', menos: 'Fechados', mais: 'Abertos', dois: 1 },
      { id: 'olhoDistancia', nome: 'Distância', menos: 'Juntos', mais: 'Separados', dois: 1 },
      { id: 'olhoInclinacao', nome: 'Inclinação', menos: 'Caídos', mais: 'Puxados', dois: 1 },
      { id: 'olhoCantoFora', nome: 'Canto de fora', menos: 'Baixo', mais: 'Alto', dois: 1 },
      { id: 'olhoCantoDentro', nome: 'Canto de dentro', menos: 'Baixo', mais: 'Alto', dois: 1 },
      { id: 'olheira', nome: 'Olheira', menos: 'Sem', mais: 'Funda', dois: 1 },
      { id: 'epicanto', nome: 'Dobra no canto', menos: 'Sem', mais: 'Marcada', dois: 1 },
      { id: 'olhoFundo', nome: 'Fundo do olho', menos: 'Pra fora', mais: 'Fundo', dois: 1 },
      { id: 'palpebra', nome: 'Pálpebra', menos: 'Fina', mais: 'Pesada', dois: 1 },
    ] },
    { grupo: 'nariz', nome: 'Nariz', itens: [
      { id: 'narizLargura', nome: 'Largura', menos: 'Fino', mais: 'Largo', dois: 1 },
      { id: 'narizComprimento', nome: 'Comprimento', menos: 'Curto', mais: 'Comprido', dois: 1 },
      { id: 'narizProjecao', nome: 'Projeção', menos: 'Achatado', mais: 'Pra frente', dois: 1 },
      { id: 'narizPontaLarg', nome: 'Ponta', menos: 'Fina', mais: 'Grossa', dois: 1 },
      { id: 'narizPontaAlt', nome: 'Altura da ponta', menos: 'Caída', mais: 'Arrebitada', dois: 1 },
      { id: 'narizBase', nome: 'Base', menos: 'Estreita', mais: 'Larga', dois: 1 },
      { id: 'narinas', nome: 'Narinas', menos: 'Fechadas', mais: 'Abertas', dois: 1 },
      { id: 'narizAsa', nome: 'Asa do nariz', menos: 'Fina', mais: 'Aberta', dois: 1 },
      { id: 'narizCorcova', nome: 'Corcova', menos: 'Sem', mais: 'Marcada', dois: 1 },
      { id: 'narizCurva', nome: 'Curva', menos: 'Reto', mais: 'Curvo', dois: 1 },
      { id: 'narizAltura', nome: 'Altura no rosto', menos: 'Baixo', mais: 'Alto', dois: 1 },
      { id: 'narizGrego', nome: 'Ponte do nariz', menos: 'Funda', mais: 'Reta (grego)', dois: 1 },
    ] },
    { grupo: 'boca', nome: 'Boca', itens: [
      { id: 'bocaLargura', nome: 'Largura', menos: 'Pequena', mais: 'Larga', dois: 1 },
      { id: 'bocaAltura', nome: 'Altura no rosto', menos: 'Baixa', mais: 'Alta', dois: 1 },
      { id: 'bocaProjecao', nome: 'Projeção', menos: 'Pra dentro', mais: 'Pra frente', dois: 1 },
      { id: 'labioCimaVolume', nome: 'Lábio de cima', menos: 'Fino', mais: 'Carnudo', dois: 1 },
      { id: 'labioBaixoVolume', nome: 'Lábio de baixo', menos: 'Fino', mais: 'Carnudo', dois: 1 },
      { id: 'labioCimaAltura', nome: 'Altura do lábio de cima', menos: 'Baixo', mais: 'Alto', dois: 1 },
      { id: 'labioBaixoAltura', nome: 'Altura do lábio de baixo', menos: 'Baixo', mais: 'Alto', dois: 1 },
      { id: 'cantosBoca', nome: 'Cantos da boca', menos: 'Caídos', mais: 'Pra cima', dois: 1 },
      { id: 'arcoCupido', nome: 'Arco do lábio', menos: 'Reto', mais: 'Marcado', dois: 1 },
      { id: 'filtro', nome: 'Risquinho do bigode', menos: 'Liso', mais: 'Fundo', dois: 1 },
      { id: 'covinhas', nome: 'Covinhas', menos: 'Sem', mais: 'Fundas', dois: 1 },
      { id: 'bigodeChines', nome: 'Bigode chinês', menos: 'Liso', mais: 'Marcado', dois: 1 },
    ] },
    { grupo: 'queixo', nome: 'Queixo e maxilar', itens: [
      { id: 'queixoLargura', nome: 'Largura do queixo', menos: 'Fino', mais: 'Largo', dois: 1 },
      { id: 'queixoAltura', nome: 'Altura do queixo', menos: 'Curto', mais: 'Comprido', dois: 1 },
      { id: 'queixoProjecao', nome: 'Queixo pra frente', menos: 'Pra trás', mais: 'Pra frente', dois: 1 },
      { id: 'maxilar', nome: 'Maxilar', menos: 'Fino', mais: 'Marcado', dois: 1 },
      { id: 'queixoFurado', nome: 'Furinho no queixo', menos: 'Sem', mais: 'Fundo', dois: 1 },
      { id: 'prognatismo', nome: 'Mandíbula', menos: 'Recuada', mais: 'Avançada', dois: 1 },
    ] },
    { grupo: 'bochechas', nome: 'Bochechas', itens: [
      { id: 'macas', nome: 'Maçãs do rosto', menos: 'Fundas', mais: 'Altas', dois: 1 },
      { id: 'bochecha', nome: 'Bochecha', menos: 'Magra', mais: 'Cheia', dois: 1 },
      { id: 'bochechaDentro', nome: 'Bochecha de dentro', menos: 'Funda', mais: 'Cheia', dois: 1 },
    ] },
    { grupo: 'orelhas', nome: 'Orelhas', itens: [
      { id: 'orelhaTamanho', nome: 'Tamanho', menos: 'Pequenas', mais: 'Grandes', dois: 1 },
      { id: 'orelhaAbano', nome: 'Abano', menos: 'Coladas', mais: 'De abano', dois: 1 },
      { id: 'orelhaLobulo', nome: 'Lóbulo', menos: 'Pequeno', mais: 'Grande', dois: 1 },
    ] },
  ];
  var AJUSTE_ROSTO = {}; AJUSTES_ROSTO.forEach(function (g) { g.itens.forEach(function (a) { AJUSTE_ROSTO[a.id] = a; }); });
  // aceita objeto {narizLargura: 0.4} ou texto "narizLargura:0.4;bocaLargura:-0.2"; arredonda e corta no limite de cada ajuste
  function limparRosto(v, base) {
    var o = {}, k;
    if (typeof v === 'string') { var t = {}; v.split(/[;,]/).forEach(function (par) { var kv = par.split(':'); if (kv.length === 2) t[kv[0].trim()] = kv[1]; }); v = t; }
    for (k in base || {}) o[k] = base[k];
    if (v && typeof v === 'object') for (k in v) {
      var a = AJUSTE_ROSTO[k]; if (!a) continue; var n = parseFloat(v[k]); if (!isFinite(n)) continue;
      n = Math.max(a.dois ? -1 : 0, Math.min(1, n)); n = Math.round(n * 100) / 100;
      if (n) o[k] = n; else delete o[k];
    }
    return o;
  }
  // rosto sorteado: só uns poucos ajustes leves, pra cada jogador ficar diferente sem ficar esquisito
  function sortearRosto(r) {
    var o = {}, ids = Object.keys(AJUSTE_ROSTO), n = 8 + Math.floor(r() * 8);
    for (var i = 0; i < n; i++) { var k = ids[Math.floor(r() * ids.length)], a = AJUSTE_ROSTO[k]; var x = (a.dois ? r() * 2 - 1 : r()) * 0.45; o[k] = Math.round(x * 100) / 100; }
    return o;
  }
  var NOMES_DETALHE = { queixo: 'Queixo', macas: 'Maçãs do rosto', boca: 'Boca', orelhas: 'Orelhas', sobrancelha: 'Sobrancelha', marca: 'Marca no rosto' };
  var NOMES_COR_BARBA = { cabelo: 'Combina com o cabelo', preto: 'Preta', castanho: 'Castanha', ruivo: 'Ruiva', loiro: 'Loira', grisalho: 'Grisalha' };
  var NOMES_BARBA = { nenhuma: 'Sem barba', rala: 'Rala', bigode: 'Bigode', cavanhaque: 'Cavanhaque', cheia: 'Cheia', curta: 'Curta (fechada)', contorno: 'Só no contorno',
                     costeleta: 'Costeleta', cavanhaqueLongo: 'Cavanhaque comprido', bigodao: 'Bigodão', ancora: 'Bigode e queixo',
                     lenhador: 'Lenhador (grande)', vandyke: 'Bigode e cavanhaque fino', bigodeFino: 'Bigode fininho', ferradura: 'Ferradura', mosca: 'Mosca (só embaixo da boca)',
                     queixeira: 'Só na linha do queixo', porFazer: 'Por fazer (3 dias)', semBigode: 'Cheia sem bigode', imperial: 'Bigode e mosca comprida', fechada: 'Fechada e baixa' };
  var NOMES_COR_CABELO = { preto: 'Preto', castanho: 'Castanho', loiro: 'Loiro', ruivo: 'Ruivo', grisalho: 'Grisalho', platinado: 'Platinado',
    azul: 'Azul', verde: 'Verde', rosa: 'Rosa', vermelho: 'Vermelho' };

  // ---------- acessórios (cada um com desenho próprio no rosto e no boneco 3D) ----------
  // onde: 'jogo' aparece sempre; 'fora' só fora de campo (vitrine, artes, entrevista), no jogo some.
  // pago: item da loja que vai ser cobrado quando a liga ligar as vendas; hoje sai de graça (preço 0).
  // vaga: as 3 primeiras são grátis; da 4ª à 6ª são vagas pagas (no teste, liberadas de graça).
  var ACESSORIOS = [
    { id: 'brincoPonto', nome: 'Brinco de ponto', grupo: 'orelha' },
    { id: 'brincoArgola', nome: 'Argola', grupo: 'orelha' },
    { id: 'brincoCruz', nome: 'Brinco de cruz', grupo: 'orelha' },
    { id: 'brincoDuplo', nome: 'Brinco duplo', grupo: 'orelha' },
    { id: 'brincoDiamante', nome: 'Brinco de diamante', grupo: 'orelha', pago: true },
    { id: 'brincoPena', nome: 'Brinco de pena', grupo: 'orelha', onde: 'fora' },
    { id: 'correntePrata', nome: 'Corrente de prata', grupo: 'pescoco' },
    { id: 'correnteOuro', nome: 'Corrente dourada', grupo: 'pescoco', pago: true },
    { id: 'correnteCruz', nome: 'Corrente com cruz', grupo: 'pescoco' },
    { id: 'correnteGrossa', nome: 'Corrente grossa', grupo: 'pescoco', onde: 'fora', pago: true },
    { id: 'colarBolinhas', nome: 'Colar de bolinhas', grupo: 'pescoco', onde: 'fora' },
    { id: 'colarMedalha', nome: 'Colar com medalha', grupo: 'pescoco', onde: 'fora' },
    { id: 'munhequeiraBranca', nome: 'Munhequeira branca', grupo: 'pulso' },
    { id: 'munhequeiraPreta', nome: 'Munhequeira preta', grupo: 'pulso' },
    { id: 'munhequeiraTime', nome: 'Munhequeira do time', grupo: 'pulso' },
    { id: 'pulseiraMicanga', nome: 'Pulseira de miçanga', grupo: 'pulso' },
    { id: 'relogio', nome: 'Relógio', grupo: 'pulso', onde: 'fora', pago: true },
    { id: 'bracadeira', nome: 'Braçadeira de capitão', grupo: 'braco' },
    { id: 'testeira', nome: 'Testeira', grupo: 'cabeca' },
    { id: 'faixaAmarrada', nome: 'Faixa amarrada', grupo: 'cabeca' },
    { id: 'tiara', nome: 'Tiara', grupo: 'cabeca' },
    { id: 'bone', nome: 'Boné', grupo: 'cabeca', onde: 'fora' },
    { id: 'touca', nome: 'Touca', grupo: 'cabeca', onde: 'fora' },
    { id: 'fone', nome: 'Fone de ouvido', grupo: 'cabeca', onde: 'fora', pago: true },
    { id: 'oculosEsporte', nome: 'Óculos esportivo', grupo: 'olhos' },
    { id: 'oculosEscuro', nome: 'Óculos escuro', grupo: 'olhos', onde: 'fora', pago: true },
    { id: 'fitaNariz', nome: 'Fita no nariz', grupo: 'rosto' },
    { id: 'piercing', nome: 'Piercing na sobrancelha', grupo: 'rosto' },
    { id: 'tatuagemPescoco', nome: 'Tatuagem no pescoço', grupo: 'pele' },
    { id: 'tatuagemBraco', nome: 'Tatuagem no braço', grupo: 'pele' },
    { id: 'bracoFechado', nome: 'Braço fechado de tatuagem', grupo: 'pele', pago: true }
  ];
  var ACESSORIO = {}; ACESSORIOS.forEach(function (a) { a.onde = a.onde || 'jogo'; a.pago = !!a.pago; ACESSORIO[a.id] = a; });
  var VAGAS = { gratis: 3, total: 6 };
  var GRUPO_UNICO = { orelha: 1, cabeca: 1, olhos: 1 }; // nesses grupos é um só de cada vez
  function limparAcessorios(lista) {
    if (typeof lista === 'string') lista = lista.split(/[,;|\s]+/);
    if (!Array.isArray(lista)) return [];
    var r = [], grupos = {};
    lista.forEach(function (id) {
      var a = ACESSORIO[id]; if (!a || r.indexOf(id) >= 0 || r.length >= VAGAS.total) return;
      if (GRUPO_UNICO[a.grupo] && grupos[a.grupo]) return;
      grupos[a.grupo] = 1; r.push(id);
    });
    return r;
  }
  // os campos antigos (brinco, corrente...) viram a lista nova, e a lista nova preenche os campos antigos de volta
  function acessoriosDosCampos(v) {
    var l = [];
    if (v.brinco && v.brinco !== 'nenhum') l.push(v.corBrinco === 'diamante' ? 'brincoDiamante' : { ponto: 'brincoPonto', argola: 'brincoArgola', cruz: 'brincoCruz', dois: 'brincoDuplo' }[v.brinco]);
    if (v.corrente === 'prata') l.push('correntePrata'); if (v.corrente === 'dourada') l.push('correnteOuro');
    if (v.munhequeira && v.munhequeira !== 'nao') l.push({ branca: 'munhequeiraBranca', preta: 'munhequeiraPreta', colorida: 'munhequeiraTime' }[v.munhequeira]);
    if (v.tatuagem === 'braco') l.push('tatuagemBraco'); if (v.tatuagem === 'pescoco') l.push('tatuagemPescoco');
    if (v.faixa === 'testeira') l.push('testeira'); if (v.oculos === 'sim') l.push('oculosEsporte');
    return limparAcessorios(l);
  }
  function camposDosAcessorios(v) {
    var tem = function (id) { return v.acessorios.indexOf(id) >= 0; };
    v.brinco = tem('brincoCruz') ? 'cruz' : tem('brincoArgola') ? 'argola' : tem('brincoDuplo') ? 'dois' : (tem('brincoPonto') || tem('brincoDiamante')) ? 'ponto' : 'nenhum';
    if (tem('brincoDiamante')) v.corBrinco = 'diamante';
    v.corrente = tem('correnteOuro') ? 'dourada' : (tem('correntePrata') || tem('correnteCruz')) ? 'prata' : 'nao';
    v.munhequeira = tem('munhequeiraBranca') ? 'branca' : tem('munhequeiraPreta') ? 'preta' : tem('munhequeiraTime') ? 'colorida' : 'nao';
    v.tatuagem = (tem('tatuagemBraco') || tem('bracoFechado')) ? 'braco' : tem('tatuagemPescoco') ? 'pescoco' : 'nao';
    v.faixa = tem('testeira') ? 'testeira' : 'nenhuma';
    v.oculos = tem('oculosEsporte') ? 'sim' : 'nao';
    return v;
  }
  // o que aparece agora: no jogo, os de "só fora de campo" somem
  function acessoriosVisiveis(v, emJogo) {
    return (v && v.acessorios || []).filter(function (id) { var a = ACESSORIO[id]; return a && (!emJogo || a.onde !== 'fora'); });
  }
  function vagaDe(i) { return i < VAGAS.gratis ? 'gratis' : 'paga'; }
  var COR_METAL = { prata: '#d1d5db', dourado: '#e0b43a', preto: '#1f1f1f', diamante: '#bfefff' };
  var NOMES = {
    pele: 'tom de pele', cabelo: 'cabelo', corCabelo: 'cor do cabelo', barba: 'barba', corBarba: 'cor da barba', manga: 'manga', chuteira: 'chuteira',
    queixo: 'queixo', macas: 'maçãs do rosto', boca: 'boca', orelhas: 'orelhas', sobrancelha: 'sobrancelha', marca: 'marca no rosto',
    cano: 'cano da chuteira', meiao: 'meião', estiloChuteira: 'desenho da chuteira', corChuteira2: 'segunda cor da chuteira', estiloMeiao: 'desenho do meião', luva: 'luva', faixa: 'faixa na cabeça', porte: 'porte', oculos: 'óculos esportivo', altura: 'altura (cm)',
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
      estiloChuteira: 'lisa', corChuteira2: 'branca', estiloMeiao: 'liso',
      oculos: 'nao', brinco: 'nenhum', corBrinco: 'prata', corrente: 'nao', munhequeira: 'nao', tatuagem: 'nao',
      altura: Math.round((pos === 'GOL' || pos === 'ZAG' ? 182 : 172) + r() * 18 - 6),
      formato: Math.floor(r() * 4), olhos: Math.floor(r() * 3), nariz: Math.floor(r() * 3), acessorios: [],
      // sorteados por último: quem já existia mantém o resto igual
      queixo: Math.floor(r() * 5), macas: Math.floor(r() * 3), boca: Math.floor(r() * 4), orelhas: r() < 0.7 ? 0 : 1 + Math.floor(r() * 3),
      sobrancelha: Math.floor(r() * 4), marca: r() < 0.65 ? 0 : 1 + Math.floor(r() * 4), corBarba: 'cabelo',
      rosto: sortearRosto(r)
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
      if (k === 'formato' || k === 'olhos' || k === 'nariz' || DETALHES_ROSTO[k]) { var n = parseInt(val, 10), max = k === 'formato' ? FORMATOS_ROSTO.length - 1 : DETALHES_ROSTO[k] ? DETALHES_ROSTO[k].length - 1 : 3; r[k] = n >= 0 && n <= max ? n : base[k]; return; }
      if (k === 'rosto') { r[k] = val === undefined || val === null ? base[k] : limparRosto(val); return; }
      if (k === 'acessorios') { r[k] = val === undefined || val === null ? null : limparAcessorios(val); return; }
      if (k === 'luva' && pos === 'GOL') { r[k] = 'sim'; return; }
      val = val === undefined || val === null ? '' : String(val).toLowerCase().trim();
      if (val === 'sem') val = k === 'barba' ? 'nenhuma' : 'nao';
      var achou = OPCOES[k] ? OPCOES[k].filter(function (o) { return o.toLowerCase() === val; })[0] : undefined; // aceita maiúscula/minúscula (cavanhaqueLongo)
      r[k] = achou !== undefined ? achou : base[k];
    });
    if (!r.acessorios) r.acessorios = acessoriosDosCampos(r);
    return camposDosAcessorios(r);
  }

  function cores(v) {
    var cab = COR_CABELO[v.corCabelo] || COR_CABELO.preto;
    var barba = v.corBarba && v.corBarba !== 'cabelo' && COR_CABELO[v.corBarba] ? COR_CABELO[v.corBarba] : cab;
    // fio de barba clara some na pele: escurece um pouco pra aparecer
    var n = parseInt(barba.slice(1), 16), lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    var sat = Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255) - Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255);
    if (lum > 0.4 && sat < 40) barba = sombra(barba, 0.75);
    else if (lum > 0.4) { // escurece puxando pro dourado/acobreado, sem ficar esverdeado
      var hx = function (x) { x = Math.round(Math.max(0, Math.min(255, x))).toString(16); return x.length < 2 ? '0' + x : x; };
      barba = '#' + hx(((n >> 16) & 255) * 0.7) + hx(((n >> 8) & 255) * 0.55) + hx((n & 255) * 0.4);
    }
    return { pele: PELE[v.pele] || PELE[4], cabelo: cab, barba: barba,
             chuteira: COR_CHUTEIRA[v.chuteira] || COR_CHUTEIRA.preta, chuteira2: COR_CHUTEIRA[v.corChuteira2] || COR_CHUTEIRA.branca };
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
    if (v.barba !== 'nenhuma') p.push(v.barba === 'cheia' ? 'barba cheia' : v.barba === 'rala' ? 'barba rala' : v.barba === 'curta' ? 'barba curta' : (NOMES_BARBA[v.barba] || v.barba).toLowerCase());
    p.push('camisa de manga ' + v.manga);
    p.push(v.estiloChuteira === 'time' ? 'chuteira nas cores do time' + (v.cano === 'alto' ? ' de cano alto' : '') :
      'chuteira ' + v.chuteira + (v.estiloChuteira && v.estiloChuteira !== 'lisa' ? ', desenho ' + (NOMES_EST_CHUT[v.estiloChuteira] || v.estiloChuteira).toLowerCase() + ' em ' + (v.corChuteira2 || 'branca') : '') + (v.cano === 'alto' ? ' de cano alto' : ''));
    if (v.estiloMeiao && v.estiloMeiao !== 'liso') p.push('meião ' + (NOMES_EST_MEIAO[v.estiloMeiao] || v.estiloMeiao).toLowerCase());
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
    var so = !!(op && op.soRosto), emJogo = !!(op && op.emJogo), vis = acessoriosVisiveis(v, emJogo);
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
    if (!so) desenharAcessorios(ctx, vis, 'pescoco', { largC: 50, altC: 62, largOmbro: largOmbro, gola: golaCor, camisa: camisa });
    // cabelo de trás (longo, trancas, dreads)
    ctx.fillStyle = c.cabelo;
    if (v.cabelo === 'longo') { ctx.beginPath(); ctx.ellipse(128, 128, 66, 86, 0, 0, Math.PI * 2); ctx.fill(); }
    if (v.cabelo === 'rabo') { ctx.beginPath(); ctx.ellipse(128 + 46, 150, 14, 40, -0.25, 0, Math.PI * 2); ctx.fill(); }
    if (v.cabelo === 'dreads' || v.cabelo === 'trancas') {
      for (var t = 0; t < 9; t++) { var tx = 74 + t * 13.5; ctx.fillRect(tx, 96, v.cabelo === 'dreads' ? 9 : 6, 92 + (t % 3) * 6); }
    }
    // orelhas e cabeça
    var largC = [50, 55, 45, 56, 46, 53][v.formato] || 50, altC = [62, 58, 66, 58, 71, 61][v.formato] || 62;
    ctx.fillStyle = sombra(c.pele, 0.93);
    ctx.beginPath(); ctx.ellipse(128 - largC, 120, 10, 15, 0, 0, Math.PI * 2); ctx.ellipse(128 + largC, 120, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c.pele; ctx.beginPath();
    if (v.formato === 5) { // quadrado: queixo reto
      ctx.moveTo(128 - largC, 112 - altC * 0.55); ctx.quadraticCurveTo(128 - largC, 112 - altC, 128, 112 - altC); ctx.quadraticCurveTo(128 + largC, 112 - altC, 128 + largC, 112 - altC * 0.55);
      ctx.lineTo(128 + largC, 112 + altC * 0.55); ctx.quadraticCurveTo(128 + largC * 0.9, 112 + altC, 128, 112 + altC); ctx.quadraticCurveTo(128 - largC * 0.9, 112 + altC, 128 - largC, 112 + altC * 0.55); ctx.closePath();
    } else ctx.ellipse(128, 112, largC, altC, 0, 0, Math.PI * 2);
    ctx.fill();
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
      case 'degrade': ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.ellipse(128, topo + 30, largC, 32, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.ellipse(128, topo + 18, largC - 10, 22, 0, Math.PI, 0); ctx.fill(); break;
      case 'social': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC + 2, 32, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.ellipse(140, topo + 14, largC - 8, 18, 0.15, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = sombra(c.cabelo, 0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(106, topo + 6); ctx.lineTo(102, topo + 30); ctx.stroke(); break;
      case 'franja': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC + 2, 32, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.moveTo(128 - largC + 4, topo + 22); for (var fr = 0; fr <= 8; fr++) ctx.lineTo(128 - largC + 4 + fr * (largC * 2 - 8) / 8, topo + 40 + (fr % 2) * 7); ctx.lineTo(128 + largC - 4, topo + 22); ctx.closePath(); ctx.fill(); break;
      case 'espetado': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC, 28, 0, Math.PI, 0); ctx.fill();
        for (var es = -3; es <= 3; es++) { ctx.beginPath(); ctx.moveTo(128 + es * 13 - 9, topo + 12); ctx.lineTo(128 + es * 15, topo - 16 + Math.abs(es) * 5); ctx.lineTo(128 + es * 13 + 9, topo + 12); ctx.closePath(); ctx.fill(); } break;
      case 'undercut': ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.ellipse(128, topo + 30, largC, 30, 0, Math.PI, 0); ctx.fill(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.ellipse(122, topo + 8, largC - 4, 20, -0.12, 0, Math.PI * 2); ctx.fill(); break;
      case 'rabo': ctx.beginPath(); ctx.ellipse(128, topo + 22, largC + 2, 28, 0, Math.PI, 0); ctx.fill(); break;
      case 'coque': ctx.beginPath(); ctx.ellipse(128, topo + 24, largC + 1, 30, 0, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.arc(128, topo - 8, 17, 0, Math.PI * 2); ctx.fill(); break;
    }
    if (v.faixa === 'testeira') { ctx.fillStyle = golaCor || '#ffffff'; ctx.fillRect(128 - largC, topo + 30, largC * 2, 9); }
    desenharAcessorios(ctx, vis, 'cabeca', { largC: largC, altC: altC, topo: topo, gola: golaCor, camisa: camisa, cabelo: c.cabelo });
    // sobrancelhas, olhos, nariz, boca
    var oy = 108, ox = 22;
    ctx.fillStyle = sombra(c.cabelo === COR_CABELO.platinado ? '#6b5a3a' : c.cabelo, 1);
    ctx.fillRect(128 - ox - 13, oy - 17 + (v.olhos === 2 ? 2 : 0), 24, 5); ctx.fillRect(128 + ox - 11, oy - 17 + (v.olhos === 2 ? 2 : 0), 24, 5);
    ctx.fillStyle = '#ffffff';
    var abertura = [7, 4, 5, 9][v.olhos] || 6;
    ctx.beginPath(); ctx.ellipse(128 - ox, oy, 10, abertura, 0, 0, Math.PI * 2); ctx.ellipse(128 + ox, oy, 10, abertura, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath(); ctx.arc(128 - ox + 1, oy, 4.5, 0, Math.PI * 2); ctx.arc(128 + ox + 1, oy, 4.5, 0, Math.PI * 2); ctx.fill();
    if (v.oculos === 'sim') { ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.strokeRect(128 - ox - 15, oy - 11, 30, 22); ctx.strokeRect(128 + ox - 15, oy - 11, 30, 22); }
    ctx.fillStyle = sombra(c.pele, 0.8);
    var larN = [7, 9, 11, 6][v.nariz] || 9, compN = v.nariz === 3 ? 36 : 30;
    ctx.beginPath(); ctx.moveTo(128, oy + 6); ctx.lineTo(128 - larN, oy + compN); ctx.lineTo(128 + larN, oy + compN); ctx.closePath(); ctx.fill();
    desenharAcessorios(ctx, vis, 'rosto', { largC: largC, altC: altC, topo: topo, oy: oy, ox: ox });
    // barba
    ctx.fillStyle = c.cabelo;
    if (v.barba === 'cheia') { ctx.globalAlpha = 0.92; ctx.beginPath(); ctx.ellipse(128, 150, largC - 6, 26, 0, 0, Math.PI); ctx.fill(); ctx.fillRect(128 - largC + 4, 128, 12, 26); ctx.fillRect(128 + largC - 16, 128, 12, 26); ctx.globalAlpha = 1; }
    if (v.barba === 'rala') { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(128, 150, largC - 8, 24, 0, 0, Math.PI); ctx.fill(); ctx.globalAlpha = 1; }
    if (v.barba === 'cavanhaque') ctx.fillRect(116, 156, 24, 16);
    if (v.barba === 'bigode' || v.barba === 'cavanhaque' || v.barba === 'cheia') ctx.fillRect(110, 140, 36, 6);
    // barbas novas (23/12)
    if (v.barba === 'curta') { ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(128, 150, largC - 7, 24, 0, 0, Math.PI); ctx.fill(); ctx.fillRect(110, 140, 36, 5); ctx.globalAlpha = 1; }
    if (v.barba === 'contorno') { ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = ctx.fillStyle; ctx.beginPath(); ctx.ellipse(128, 146, largC - 8, 28, 0, 0.1, Math.PI - 0.1); ctx.stroke(); ctx.restore(); }
    if (v.barba === 'costeleta') { ctx.fillRect(128 - largC + 4, 116, 9, 26); ctx.fillRect(128 + largC - 13, 116, 9, 26); }
    if (v.barba === 'cavanhaqueLongo') { ctx.fillRect(110, 140, 36, 6); ctx.fillRect(117, 154, 22, 26); }
    if (v.barba === 'bigodao') { ctx.beginPath(); ctx.ellipse(128, 143, 24, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    if (v.barba === 'ancora') { ctx.fillRect(110, 140, 36, 6); ctx.fillRect(118, 156, 20, 14); }
    ctx.fillStyle = '#7a2e2e'; ctx.beginPath(); ctx.ellipse(128, 151, 14, 4.5, 0, 0, Math.PI); ctx.fill();
    ctx.restore();
  }

  // acessórios que os campos antigos não cobrem (os antigos continuam desenhados pelo código de sempre)
  function desenharAcessorios(ctx, lista, fase, o) {
    var tem = function (id) { return lista.indexOf(id) >= 0; };
    ctx.save();
    if (fase === 'pescoco') {
      if (tem('correnteCruz')) { ctx.fillStyle = COR_METAL.prata; ctx.fillRect(126, 186, 4, 16); ctx.fillRect(121, 190, 14, 4); }
      if (tem('correnteGrossa')) { ctx.strokeStyle = COR_METAL.dourado; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(106, 168); ctx.quadraticCurveTo(128, 206, 150, 168); ctx.stroke();
        ctx.strokeStyle = '#a07818'; ctx.lineWidth = 1.5; for (var i = 0; i < 9; i++) { var tt = i / 8, x = (1 - tt) * (1 - tt) * 106 + 2 * (1 - tt) * tt * 128 + tt * tt * 150, y = (1 - tt) * (1 - tt) * 168 + 2 * (1 - tt) * tt * 206 + tt * tt * 168; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.stroke(); } }
      if (tem('colarBolinhas')) { for (var b = 0; b < 11; b++) { var t2 = b / 10, bx = (1 - t2) * (1 - t2) * 108 + 2 * (1 - t2) * t2 * 128 + t2 * t2 * 148, by = (1 - t2) * (1 - t2) * 166 + 2 * (1 - t2) * t2 * 198 + t2 * t2 * 166;
        ctx.fillStyle = ['#f97316', '#fde68a', '#22c55e', '#38bdf8'][b % 4]; ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, Math.PI * 2); ctx.fill(); } }
      if (tem('colarMedalha')) { ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(110, 166); ctx.lineTo(128, 200); ctx.lineTo(146, 166); ctx.stroke();
        ctx.fillStyle = COR_METAL.dourado; ctx.beginPath(); ctx.arc(128, 206, 8, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#a07818'; ctx.beginPath(); ctx.arc(128, 206, 4, 0, Math.PI * 2); ctx.fill(); }
      if (tem('bracadeira')) { ctx.fillStyle = '#facc15'; ctx.fillRect(128 - o.largOmbro + 6, 226, 22, 14); ctx.fillStyle = '#111'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('C', 128 - o.largOmbro + 17, 237); }
      if (tem('bracoFechado')) { ctx.strokeStyle = 'rgba(20,20,40,0.6)'; ctx.lineWidth = 2; for (var k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(128 + o.largOmbro - 14, 232 + k * 6, 6 + k, 0, Math.PI); ctx.stroke(); } }
    } else if (fase === 'cabeca') {
      var L = o.largC, T0 = o.topo;
      if (tem('brincoPena')) [-1, 1].forEach(function (l) { var x = 128 + l * (L + 2); ctx.fillStyle = '#d1d5db'; ctx.fillRect(x - 1, 132, 2, 6); ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.ellipse(x, 148, 4, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 138); ctx.lineTo(x, 158); ctx.stroke(); });
      if (tem('faixaAmarrada')) { ctx.fillStyle = o.camisa || '#dc2626'; ctx.fillRect(128 - L, T0 + 30, L * 2, 10); ctx.beginPath(); ctx.moveTo(128 + L - 2, T0 + 34); ctx.lineTo(128 + L + 22, T0 + 52); ctx.lineTo(128 + L + 14, T0 + 56); ctx.closePath(); ctx.fill(); }
      if (tem('tiara')) { ctx.strokeStyle = '#111827'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(128, T0 + 34, L - 2, 30, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
      if (tem('bone')) { ctx.fillStyle = o.camisa || '#1d4ed8'; ctx.beginPath(); ctx.ellipse(128, T0 + 26, L + 4, 34, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(128 - L - 4, T0 + 22, L * 2 + 8, 8);
        ctx.fillStyle = sombra(o.camisa || '#1d4ed8', 0.7); ctx.beginPath(); ctx.ellipse(128, T0 + 30, L + 16, 9, 0, 0, Math.PI); ctx.fill(); ctx.fillStyle = o.gola || '#fff'; ctx.beginPath(); ctx.arc(128, T0 + 6, 6, 0, Math.PI * 2); ctx.fill(); }
      if (tem('touca')) { ctx.fillStyle = o.camisa || '#334155'; ctx.beginPath(); ctx.ellipse(128, T0 + 32, L + 4, 44, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = o.gola || '#fff'; ctx.fillRect(128 - L - 4, T0 + 26, L * 2 + 8, 10); ctx.beginPath(); ctx.arc(128, T0 - 14, 9, 0, Math.PI * 2); ctx.fill(); }
      if (tem('fone')) { ctx.strokeStyle = '#111827'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(128, T0 + 50, L + 8, 56, 0, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
        ctx.fillStyle = '#111827'; ctx.fillRect(128 - L - 16, 104, 16, 30); ctx.fillRect(128 + L, 104, 16, 30); ctx.fillStyle = '#ef4444'; ctx.fillRect(128 - L - 12, 110, 8, 18); ctx.fillRect(128 + L + 4, 110, 8, 18); }
    } else if (fase === 'rosto') {
      if (tem('oculosEscuro')) { ctx.fillStyle = 'rgba(10,10,20,0.92)'; ctx.beginPath(); ctx.ellipse(128 - o.ox, o.oy + 2, 16, 12, 0, 0, Math.PI * 2); ctx.ellipse(128 + o.ox, o.oy + 2, 16, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(122, o.oy - 3, 12, 3); }
      if (tem('fitaNariz')) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(116, o.oy + 14, 24, 7); }
      if (tem('piercing')) { ctx.fillStyle = COR_METAL.prata; ctx.beginPath(); ctx.arc(128 + o.ox + 12, o.oy - 20, 2.5, 0, Math.PI * 2); ctx.arc(128 + o.ox + 14, o.oy - 13, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
  // miniatura do acessório (o desenho dele, grande, pra escolher pela imagem)
  function miniaturaAcessorio(ctx, w, h, id, corTime) {
    var s = Math.min(w, h) / 64, c = corTime || '#1d4ed8';
    ctx.save(); ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, w, h); ctx.translate((w - 64 * s) / 2, (h - 64 * s) / 2); ctx.scale(s, s);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var P = COR_METAL.prata, D = COR_METAL.dourado;
    function corrente(cor, larg) { ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.beginPath(); ctx.moveTo(14, 10); ctx.quadraticCurveTo(32, 62, 50, 10); ctx.stroke(); }
    function orelha() { ctx.fillStyle = '#d9a77f'; ctx.beginPath(); ctx.ellipse(32, 24, 12, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#c18a5e'; ctx.beginPath(); ctx.ellipse(33, 24, 6, 11, 0, 0, Math.PI * 2); ctx.fill(); }
    function pulso(cor) { ctx.fillStyle = '#d9a77f'; ctx.fillRect(22, 4, 20, 56); ctx.fillStyle = cor; ctx.fillRect(18, 26, 28, 16); }
    function cabeca() { ctx.fillStyle = '#d9a77f'; ctx.beginPath(); ctx.ellipse(32, 40, 20, 24, 0, 0, Math.PI * 2); ctx.fill(); }
    switch (id) {
      case 'brincoPonto': orelha(); ctx.fillStyle = P; ctx.beginPath(); ctx.arc(32, 40, 4, 0, Math.PI * 2); ctx.fill(); break;
      case 'brincoArgola': orelha(); ctx.strokeStyle = D; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(32, 48, 8, 0, Math.PI * 2); ctx.stroke(); break;
      case 'brincoCruz': orelha(); ctx.fillStyle = P; ctx.fillRect(30, 40, 4, 20); ctx.fillRect(25, 45, 14, 4); break;
      case 'brincoDuplo': orelha(); ctx.fillStyle = P; ctx.beginPath(); ctx.arc(32, 40, 3.5, 0, Math.PI * 2); ctx.arc(31, 30, 2.8, 0, Math.PI * 2); ctx.fill(); break;
      case 'brincoDiamante': orelha(); ctx.fillStyle = COR_METAL.diamante; ctx.beginPath(); ctx.moveTo(32, 36); ctx.lineTo(38, 42); ctx.lineTo(32, 50); ctx.lineTo(26, 42); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(30, 40, 3, 3); break;
      case 'brincoPena': orelha(); ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.ellipse(32, 52, 5, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(32, 40); ctx.lineTo(32, 63); ctx.stroke(); break;
      case 'correntePrata': corrente(P, 3); break;
      case 'correnteOuro': corrente(D, 3.5); break;
      case 'correnteCruz': corrente(P, 2.5); ctx.fillStyle = P; ctx.fillRect(30, 36, 4, 18); ctx.fillRect(25, 40, 14, 4); break;
      case 'correnteGrossa': corrente(D, 8); ctx.strokeStyle = '#a07818'; ctx.lineWidth = 1.5; for (var i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(16 + i * 5.5, 14 + Math.sin(i / 6 * Math.PI) * 20, 3, 0, Math.PI * 2); ctx.stroke(); } break;
      case 'colarBolinhas': for (var b = 0; b < 12; b++) { var t = b / 11; ctx.fillStyle = ['#f97316', '#fde68a', '#22c55e', '#38bdf8'][b % 4]; ctx.beginPath(); ctx.arc(14 + t * 36, 10 + Math.sin(t * Math.PI) * 26, 4, 0, Math.PI * 2); ctx.fill(); } break;
      case 'colarMedalha': ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(32, 40); ctx.lineTo(48, 8); ctx.stroke(); ctx.fillStyle = D; ctx.beginPath(); ctx.arc(32, 48, 10, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#a07818'; ctx.beginPath(); ctx.arc(32, 48, 5, 0, Math.PI * 2); ctx.fill(); break;
      case 'munhequeiraBranca': pulso('#f8fafc'); break;
      case 'munhequeiraPreta': pulso('#111827'); break;
      case 'munhequeiraTime': pulso(c); break;
      case 'pulseiraMicanga': ctx.fillStyle = '#d9a77f'; ctx.fillRect(22, 4, 20, 56); for (var m = 0; m < 6; m++) { ctx.fillStyle = ['#ef4444', '#fde68a', '#22c55e'][m % 3]; ctx.beginPath(); ctx.arc(20 + m * 4.8, 34, 3.2, 0, Math.PI * 2); ctx.fill(); } break;
      case 'relogio': ctx.fillStyle = '#d9a77f'; ctx.fillRect(22, 4, 20, 56); ctx.fillStyle = '#111827'; ctx.fillRect(20, 28, 24, 12); ctx.fillStyle = D; ctx.beginPath(); ctx.arc(32, 34, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(32, 34, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(32, 34); ctx.lineTo(32, 29); ctx.moveTo(32, 34); ctx.lineTo(35, 34); ctx.stroke(); break;
      case 'bracadeira': ctx.fillStyle = '#d9a77f'; ctx.fillRect(20, 4, 24, 56); ctx.fillStyle = '#facc15'; ctx.fillRect(16, 22, 32, 18); ctx.fillStyle = '#111'; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('C', 32, 31); break;
      case 'testeira': cabeca(); ctx.fillStyle = c; ctx.fillRect(10, 22, 44, 9); break;
      case 'faixaAmarrada': cabeca(); ctx.fillStyle = '#dc2626'; ctx.fillRect(10, 22, 44, 9); ctx.beginPath(); ctx.moveTo(50, 26); ctx.lineTo(62, 38); ctx.lineTo(56, 42); ctx.closePath(); ctx.fill(); break;
      case 'tiara': cabeca(); ctx.strokeStyle = '#111827'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(32, 36, 20, 20, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); break;
      case 'bone': ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(32, 36, 22, 24, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = sombra(c, 0.65); ctx.beginPath(); ctx.ellipse(36, 38, 26, 6, 0, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(32, 13, 3, 0, Math.PI * 2); ctx.fill(); break;
      case 'touca': ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(32, 44, 22, 30, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(10, 40, 44, 9); ctx.beginPath(); ctx.arc(32, 12, 6, 0, Math.PI * 2); ctx.fill(); break;
      case 'fone': ctx.strokeStyle = '#111827'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(32, 36, 22, Math.PI, 0); ctx.stroke(); ctx.fillStyle = '#111827'; ctx.fillRect(4, 34, 12, 20); ctx.fillRect(48, 34, 12, 20); ctx.fillStyle = '#ef4444'; ctx.fillRect(7, 38, 6, 12); ctx.fillRect(51, 38, 6, 12); break;
      case 'oculosEsporte': ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.fillStyle = 'rgba(125,211,252,.5)'; ctx.fillRect(8, 24, 20, 14); ctx.fillRect(36, 24, 20, 14); ctx.strokeRect(8, 24, 20, 14); ctx.strokeRect(36, 24, 20, 14); ctx.beginPath(); ctx.moveTo(28, 28); ctx.lineTo(36, 28); ctx.stroke(); break;
      case 'oculosEscuro': ctx.fillStyle = '#0b0b12'; ctx.beginPath(); ctx.ellipse(18, 32, 12, 9, 0, 0, Math.PI * 2); ctx.ellipse(46, 32, 12, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(28, 28, 8, 3); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(12, 28, 5, 2); ctx.fillRect(40, 28, 5, 2); break;
      case 'fitaNariz': cabeca(); ctx.fillStyle = '#c18a5e'; ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(27, 50); ctx.lineTo(37, 50); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(22, 40, 20, 6); break;
      case 'piercing': cabeca(); ctx.fillStyle = '#4a2d1a'; ctx.fillRect(34, 28, 14, 4); ctx.fillStyle = P; ctx.beginPath(); ctx.arc(46, 25, 2.5, 0, Math.PI * 2); ctx.arc(47, 35, 2.5, 0, Math.PI * 2); ctx.fill(); break;
      case 'tatuagemPescoco': ctx.fillStyle = '#d9a77f'; ctx.fillRect(20, 0, 24, 64); ctx.strokeStyle = 'rgba(20,20,40,.8)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(28, 14); ctx.quadraticCurveTo(38, 28, 30, 44); ctx.moveTo(34, 18); ctx.lineTo(38, 30); ctx.stroke(); break;
      case 'tatuagemBraco': ctx.fillStyle = '#d9a77f'; ctx.fillRect(20, 0, 24, 64); ctx.fillStyle = 'rgba(20,20,40,.75)'; ctx.beginPath(); ctx.moveTo(32, 20); ctx.lineTo(38, 32); ctx.lineTo(32, 44); ctx.lineTo(26, 32); ctx.closePath(); ctx.fill(); break;
      case 'bracoFechado': ctx.fillStyle = '#d9a77f'; ctx.fillRect(20, 0, 24, 64); ctx.strokeStyle = 'rgba(20,20,40,.8)'; ctx.lineWidth = 2; for (var k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(32, 6 + k * 9, 6 + (k % 2) * 3, 0, Math.PI); ctx.stroke(); } break;
    }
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
           descrever: descrever, desenharRosto: desenharRosto, rngDe: rngDe, LOJA: LOJA, MOLDURAS: MOLDURAS,
           ACESSORIOS: ACESSORIOS, ACESSORIO: ACESSORIO, VAGAS: VAGAS, limparAcessorios: limparAcessorios, acessoriosVisiveis: acessoriosVisiveis, vagaDe: vagaDe,
           miniaturaAcessorio: miniaturaAcessorio, NOMES_CABELO: NOMES_CABELO, FORMATOS_ROSTO: FORMATOS_ROSTO, NOMES_OLHOS: NOMES_OLHOS, NOMES_NARIZ: NOMES_NARIZ,
           NOMES_BARBA: NOMES_BARBA, NOMES_COR_CABELO: NOMES_COR_CABELO, DETALHES_ROSTO: DETALHES_ROSTO, NOMES_DETALHE: NOMES_DETALHE, AJUSTES_ROSTO: AJUSTES_ROSTO, AJUSTE_ROSTO: AJUSTE_ROSTO, limparRosto: limparRosto, NOMES_COR_BARBA: NOMES_COR_BARBA,
           NOMES_EST_CHUT: NOMES_EST_CHUT, NOMES_EST_MEIAO: NOMES_EST_MEIAO, COR_CHUTEIRA: COR_CHUTEIRA, NOMES_COR_CHUTEIRA: NOMES_COR_CHUTEIRA };
});
