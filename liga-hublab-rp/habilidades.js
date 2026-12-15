/*
 * Liga HubLab RP — cartas de habilidade, cartas de comportamento (COM), estilo de jogo e fintas.
 *
 * Portado do League-Soccer / GameplayFootball (github.com/zocram4cc/GameplayFootball, commit efd50d9),
 * arquivos src/data/playerskills.cpp e src/data/playingstyles.cpp, licença Apache-2.0 (ver TERCEIROS.md).
 * Mudanças nossas: nomes em português, os atributos da liga (vel, passe, chute, drible, defesa, goleiro)
 * no lugar dos ~40 atributos do motor original, as posições da liga no lugar dos papéis, e a carta
 * "Elástico" (flip flap) virou também uma finta, que no original não tinha.
 *
 * Determinístico: só soma, multiplicação e divisão (mesmo resultado no navegador e no Node).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaHabilidades = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // ---------- cartas de habilidade (a lista de 43 do League-Soccer, na mesma ordem) ----------
  // id, nome em português, atributo da liga em que a carta se apoia
  var HABILIDADES = [
    ['pedalada', 'Pedalada', 'drible'],
    ['toque-duplo', 'Toque duplo', 'drible'],
    ['elastico', 'Elástico', 'drible'],
    ['roleta', 'Roleta', 'drible'],
    ['chapeu', 'Chapéu', 'drible'],
    ['corte-cruzado', 'Corte cruzado', 'drible'],
    ['giro-cruyff', 'Giro de Cruyff', 'drible'],
    ['arrastada', 'Arrastada', 'drible'],
    ['pisada', 'Pisada na bola', 'drible'],
    ['cabeceio', 'Cabeceio', 'cabeca'],
    ['bomba-de-longe', 'Bomba de longe', 'chute'],
    ['cavadinha', 'Cavadinha', 'chute'],
    ['chute-de-longe', 'Chute de longe', 'chute'],
    ['sem-rotacao', 'Chute sem rotação', 'chute'],
    ['chute-que-cai', 'Chute que cai', 'chute'],
    ['chute-que-sobe', 'Chute que sobe', 'chute'],
    ['acrobatica', 'Finalização acrobática', 'chute'],
    ['calcanhar', 'Calcanhar', 'drible'],
    ['de-primeira', 'Chute de primeira', 'chute'],
    ['passe-de-primeira', 'Passe de primeira', 'passe'],
    ['enfiada', 'Enfiada', 'passe'],
    ['passe-na-medida', 'Passe na medida', 'passe'],
    ['cruzamento-preciso', 'Cruzamento preciso', 'passe'],
    ['trivela', 'Trivela', 'chute'],
    ['rabona', 'Rabona', 'drible'],
    ['sem-olhar', 'Passe sem olhar', 'passe'],
    ['lancamento-baixo', 'Lançamento baixo', 'passe'],
    ['reposicao-baixa', 'Reposição baixa', 'goleiro'],
    ['reposicao-alta', 'Reposição alta', 'goleiro'],
    ['lateral-longo', 'Lateral longo', 'defesa'],
    ['reposicao-mao', 'Reposição longa com a mão', 'goleiro'],
    ['cobrador-penalti', 'Cobrador de pênalti', 'chute'],
    ['pegador-penalti', 'Pegador de pênalti', 'goleiro'],
    ['malandragem', 'Malandragem', 'defesa'],
    ['marcacao-individual', 'Marcação individual', 'defesa'],
    ['volta-pra-marcar', 'Volta pra marcar', 'folego'],
    ['interceptacao', 'Interceptação', 'defesa'],
    ['corte-acrobatico', 'Corte acrobático', 'defesa'],
    ['capitao', 'Capitão', 'cabeca-fria'],
    ['reserva-de-ouro', 'Reserva de ouro', 'vel'],
    ['raca', 'Raça', 'cabeca-fria'],
    ['arranque', 'Arranque', 'vel'],
    ['homem-alvo', 'Homem-alvo', 'cabeca']
  ];
  var N_HAB = HABILIDADES.length;
  var IDX = {}; HABILIDADES.forEach(function (h, i) { IDX[h[0]] = i; });

  // ---------- cartas de comportamento (COM) ----------
  var COM = [
    ['driblador', 'Driblador', 'drible'],
    ['zigue-zague', 'Corrida em zigue-zague', 'drible'],
    ['bala', 'Bala', 'vel'],
    ['infiltracao', 'Infiltração', 'chute'],
    ['lancador', 'Lançador', 'passe'],
    ['cruzamento-antecipado', 'Cruzamento antecipado', 'passe'],
    ['chutador-de-longe', 'Chutador de longe', 'chute']
  ];

  // ---------- estilo de jogo ----------
  var ESTILOS = [
    ['nenhum', 'Sem estilo definido', null],
    ['matador', 'Matador', 'chute'],
    ['puxa-marcacao', 'Puxa a marcação', 'vel'],
    ['raposa-da-area', 'Raposa da área', 'chegada'],
    ['pivo', 'Pivô', 'cabeca'],
    ['armador-criativo', 'Armador criativo', 'passe'],
    ['ponta-goleador', 'Ponta goleador', 'drible'],
    ['ponta-que-corta', 'Ponta que corta pra dentro', 'drible'],
    ['cruzador', 'Especialista em cruzamento', 'passe'],
    ['camisa-10', 'Camisa 10 clássico', 'passe'],
    ['meia-que-chega', 'Meia que chega na área', 'chegada'],
    ['box-to-box', 'Box-to-box', 'folego'],
    ['destruidor', 'Destruidor', 'defesa'],
    ['maestro', 'Maestro', 'passe'],
    ['cabeca-de-area', 'Cabeça de área', 'defesa'],
    ['zagueiro-construtor', 'Zagueiro construtor', 'passe'],
    ['lateral-ofensivo', 'Lateral ofensivo', 'vel'],
    ['lateral-finalizador', 'Lateral finalizador', 'chute'],
    ['lateral-defensivo', 'Lateral defensivo', 'defesa'],
    ['zagueiro-artilheiro', 'Zagueiro artilheiro', 'cabeca'],
    ['goleiro-linha', 'Goleiro que sai jogando', 'vel'],
    ['goleiro-defensivo', 'Goleiro de reflexo', 'goleiro']
  ];
  var EST = {}; ESTILOS.forEach(function (e, i) { EST[e[0]] = i; });

  // ---------- fintas (a lista de truques do League-Soccer, mais o elástico) ----------
  // virada: é finta de mudar de direção (só sai quando o jogador está girando) ou de passar reto pelo marcador
  var FINTAS = {
    'finta-chute': { nome: 'finta de chute', virada: false, carta: null },
    'giro-cruyff': { nome: 'giro de Cruyff', virada: true, carta: 'giro-cruyff' },
    'chapeu': { nome: 'chapéu', virada: false, carta: 'chapeu' },
    'pedalada': { nome: 'pedalada', virada: false, carta: 'pedalada' },
    'caneta': { nome: 'caneta', virada: false, carta: null },
    'toque-duplo': { nome: 'toque duplo', virada: false, carta: 'toque-duplo' },
    'ginga': { nome: 'ginga de corpo', virada: false, carta: null },
    'rabona': { nome: 'rabona', virada: false, carta: 'rabona' },
    'roleta': { nome: 'roleta', virada: true, carta: 'roleta' },
    'corte-cruzado': { nome: 'corte cruzado', virada: true, carta: 'corte-cruzado' },
    'pisada': { nome: 'pisada na bola', virada: true, carta: 'pisada' },
    'elastico': { nome: 'elástico', virada: false, carta: 'elastico' } // nosso: no original a carta existe, a finta não
  };
  var ORDEM_FINTAS = ['finta-chute', 'giro-cruyff', 'chapeu', 'pedalada', 'caneta', 'toque-duplo', 'ginga', 'rabona',
                      'roleta', 'corte-cruzado', 'pisada', 'elastico'];
  // números do League-Soccer (playerskills.hpp)
  var FINTA_DIST_MIN = 1.0, FINTA_DIST_MAX = 4.5, FINTA_ANGULO_MAX = 0.5 * Math.PI;
  var CHANCE_FINTA = 0.12, CHANCE_FINTA_DRIBLADOR = 0.35;

  // ---------- contas (iguais às do original) ----------
  function hash(seed, sal) {
    var h = Math.imul(seed | 0, 2654435761 | 0) >>> 0;
    h = (h ^ (Math.imul(sal | 0, 2246822519 | 0) >>> 0)) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 3266489917 | 0) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }
  function unidade(seed, sal) { return (hash(seed, sal) % 10000) / 10000; }
  function c01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function sementeDe(texto) {
    var h = 2166136261; texto = String(texto || '');
    for (var i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // posição da liga -> papel do motor original
  function papel(pos) {
    return { GOL: 'GK', ZAG: 'CB', LAT: 'LB', VOL: 'DM', MEI: 'CM', ATA: 'CF' }[pos] || 'CM';
  }
  function ehGoleiro(r) { return r === 'GK'; }
  function ehDefensor(r) { return r === 'CB' || r === 'LB' || r === 'RB'; }
  function ehAberto(r) { return r === 'LB' || r === 'RB' || r === 'LM' || r === 'RM' || r === 'LW' || r === 'RW'; }
  function ehAtacante(r) { return r === 'AM' || r === 'CF' || r === 'LM' || r === 'RM' || r === 'LW' || r === 'RW' || r === 'SS'; }
  function ehLateral(r) { return r === 'LB' || r === 'RB'; }

  // nota de 0 a 1 do jeito que a carta pede, a partir dos 6 atributos da liga
  function nota(atr, tipo) {
    atr = atr || {};
    var v = function (k) { return (Number(atr[k]) || 50) / 100; };
    switch (tipo) {
      case 'cabeca': return (v('chute') + v('defesa')) / 2;
      case 'folego': return (v('vel') + v('defesa')) / 2;
      case 'chegada': return (v('chute') + v('vel')) / 2;
      case 'cabeca-fria': return (v('vel') + v('passe') + v('chute') + v('drible') + v('defesa')) / 5;
      default: return v(tipo);
    }
  }

  function combinaComPosicao(i, r) {
    var id = HABILIDADES[i][0];
    switch (id) {
      case 'reposicao-baixa': case 'reposicao-alta': case 'reposicao-mao': case 'pegador-penalti': return ehGoleiro(r);
      case 'capitao': case 'raca': case 'reserva-de-ouro': case 'malandragem': return true;
      case 'marcacao-individual': case 'interceptacao': case 'corte-acrobatico': return ehDefensor(r) || r === 'DM' || r === 'CM';
      case 'volta-pra-marcar': return !ehGoleiro(r) && !ehDefensor(r);
      case 'cruzamento-preciso': case 'lateral-longo': return ehAberto(r);
      case 'homem-alvo': return r === 'CF' || r === 'CB';
      case 'bomba-de-longe': case 'chute-de-longe': case 'sem-rotacao': case 'chute-que-cai': case 'chute-que-sobe':
        return !ehGoleiro(r) && !ehDefensor(r);
      case 'cavadinha': case 'acrobatica': case 'de-primeira': return ehAtacante(r) || r === 'CM';
      case 'pedalada': case 'toque-duplo': case 'elastico': case 'roleta': case 'chapeu': case 'corte-cruzado':
      case 'giro-cruyff': case 'arrastada': case 'pisada': case 'calcanhar': case 'rabona':
        return ehAtacante(r) || r === 'CM' || r === 'LB' || r === 'RB';
      default: return !ehGoleiro(r);
    }
  }

  // Infer do League-Soccer: no máximo 10 cartas, visitadas a partir de um ponto sorteado pela semente;
  // chance por carta = (nota - 0,3) x 0,5, até 60%. Quem é de linha e não ganhou nenhuma leva "passe de primeira".
  function inferirHabilidades(semente, pos, atr) {
    var r = papel(pos), lista = [], dadas = 0;
    var inicio = hash(semente, 3) % N_HAB;
    for (var passo = 0; passo < N_HAB && dadas < 10; passo++) {
      var i = (inicio + passo) % N_HAB;
      if (!combinaComPosicao(i, r)) continue;
      var chance = Math.min(0.6, Math.max(0, (c01(nota(atr, HABILIDADES[i][2])) - 0.3) * 0.5));
      if (unidade(semente, 200 + i) < chance) { lista.push(HABILIDADES[i][0]); dadas++; }
    }
    if (!lista.length && !ehGoleiro(r)) lista.push('passe-de-primeira');
    return ordenar(lista);
  }
  function ordenar(lista) { return lista.slice().sort(function (a, b) { return IDX[a] - IDX[b]; }); }

  function estiloCombina(id, r) {
    switch (id) {
      case 'nenhum': return true;
      case 'matador': case 'raposa-da-area': case 'pivo': return r === 'CF' || r === 'SS';
      case 'puxa-marcacao': return r === 'CF' || r === 'AM' || r === 'SS';
      case 'armador-criativo': return r === 'AM' || ehAberto(r);
      case 'ponta-goleador': case 'ponta-que-corta': case 'cruzador': return ehAberto(r);
      case 'camisa-10': return r === 'AM' || r === 'CM';
      case 'meia-que-chega': return r === 'AM' || r === 'CM' || ehAberto(r);
      case 'box-to-box': return r === 'AM' || r === 'CM' || r === 'DM' || ehAberto(r);
      case 'destruidor': return r === 'CM' || r === 'DM' || r === 'CB';
      case 'maestro': return r === 'CM' || r === 'DM';
      case 'cabeca-de-area': return r === 'DM';
      case 'zagueiro-construtor': case 'zagueiro-artilheiro': return r === 'CB';
      case 'lateral-ofensivo': case 'lateral-finalizador': case 'lateral-defensivo': return ehLateral(r);
      case 'goleiro-linha': case 'goleiro-defensivo': return r === 'GK';
    }
    return false;
  }
  // InferPlayer: peso 1 + 3 x nota pra cada estilo da posição; mais ou menos 1 em 4 fica sem estilo
  function inferirEstilo(semente, pos, atr) {
    var r = papel(pos), pesos = [0], total = 0, i;
    for (i = 1; i < ESTILOS.length; i++) {
      var w = estiloCombina(ESTILOS[i][0], r) ? 1 + 3 * c01(nota(atr, ESTILOS[i][2])) : 0;
      pesos.push(w); total += w;
    }
    if (total <= 0) return 'nenhum';
    pesos[0] = total / 3;
    var sorte = unidade(semente, 1) * (total + pesos[0]);
    for (i = 0; i < ESTILOS.length; i++) { sorte -= pesos[i]; if (sorte < 0) return ESTILOS[i][0]; }
    return 'nenhum';
  }

  function bonusComDoEstilo(com, est) {
    switch (com) {
      case 'driblador': return est === 'camisa-10' || est === 'armador-criativo' || est === 'ponta-que-corta' ? 0.2 : 0;
      case 'zigue-zague': return est === 'ponta-goleador' || est === 'ponta-que-corta' || est === 'meia-que-chega' ? 0.2 : 0;
      case 'bala': return est === 'matador' || est === 'puxa-marcacao' || est === 'meia-que-chega' || est === 'lateral-ofensivo' || est === 'lateral-finalizador' ? 0.2 : 0;
      case 'infiltracao': return est === 'ponta-goleador' || est === 'ponta-que-corta' ? 0.3 : 0;
      case 'lancador': return est === 'maestro' || est === 'zagueiro-construtor' || est === 'cabeca-de-area' ? 0.3 : 0;
      case 'cruzamento-antecipado': return est === 'cruzador' || est === 'lateral-ofensivo' ? 0.3 : 0;
      case 'chutador-de-longe': return est === 'camisa-10' || est === 'box-to-box' || est === 'lateral-finalizador' ? 0.2 : 0;
    }
    return 0;
  }
  // InferCom: chance = nota - 0,4 + bônus do estilo, até 85%; no máximo 5; goleiro não tem
  function inferirCom(semente, pos, estilo, atr) {
    if (pos === 'GOL' || estilo === 'goleiro-linha' || estilo === 'goleiro-defensivo') return [];
    var lista = [];
    for (var i = 0; i < COM.length && lista.length < 5; i++) {
      var chance = Math.min(0.85, Math.max(0, c01(nota(atr, COM[i][2])) - 0.4) + bonusComDoEstilo(COM[i][0], estilo));
      if (unidade(semente, 100 + i) < chance) lista.push(COM[i][0]);
    }
    return lista;
  }

  // ficha completa do jogador. Quem tiver cartas escolhidas (jogador com nome e jeito descritos) fica com elas;
  // os outros ganham as cartas pelo sorteio fixo do nome, e ganham carta nova quando o atributo sobe no treino.
  function perfil(semente, pos, atr, escolhido) {
    escolhido = escolhido || {};
    var est = (typeof escolhido.estilo === 'string' && EST[escolhido.estilo] !== undefined && estiloCombina(escolhido.estilo, papel(pos)))
      ? escolhido.estilo : inferirEstilo(semente, pos, atr);
    var hab = Array.isArray(escolhido.habilidades)
      ? ordenar(escolhido.habilidades.filter(function (h, i, a) { return IDX[h] !== undefined && a.indexOf(h) === i; }).slice(0, 10))
      : inferirHabilidades(semente, pos, atr);
    var com = Array.isArray(escolhido.com)
      ? escolhido.com.filter(function (c, i, a) { return comIdx(c) >= 0 && a.indexOf(c) === i; }).slice(0, 5)
      : inferirCom(semente, pos, est, atr);
    if (pos === 'GOL') com = [];
    return { estilo: est, habilidades: hab, com: com };
  }
  function comIdx(c) { for (var i = 0; i < COM.length; i++) if (COM[i][0] === c) return i; return -1; }
  function tem(p, carta) { return !!p && ((p.habilidades && p.habilidades.indexOf(carta) >= 0) || (p.com && p.com.indexOf(carta) >= 0)); }

  // ---------- fintas ----------
  function liberada(p, id) {
    var f = FINTAS[id];
    if (f.carta) return tem(p, f.carta);
    return tem(p, 'driblador'); // finta de chute, caneta e ginga: no original qualquer um pode, mas só o Driblador se arrisca
  }
  // PickFeint: só com o marcador entre 1 e 4,5 m e na frente (até 90 graus); tenta 12% das vezes (35% o Driblador);
  // finta de virar só quando ele está mudando de direção, finta de passar reto só quando está seguindo.
  // op.chance troca os 12%/35% quando quem chama já decidiu partir pro um contra um (ver sim.js).
  function escolherFinta(p, sit, sorte, escolha, op) {
    op = op || {};
    if (!(sit.distancia >= FINTA_DIST_MIN && sit.distancia <= FINTA_DIST_MAX) || Math.abs(sit.angulo || 0) > FINTA_ANGULO_MAX) return null;
    var drib = tem(p, 'driblador');
    var chance = drib ? (op.chanceDriblador !== undefined ? op.chanceDriblador : CHANCE_FINTA_DRIBLADOR) : (op.chance !== undefined ? op.chance : CHANCE_FINTA);
    if (sorte >= chance) return null;
    var cand = [];
    for (var i = 0; i < ORDEM_FINTAS.length; i++) {
      var id = ORDEM_FINTAS[i];
      if (!liberada(p, id)) continue;
      if (FINTAS[id].virada !== !!sit.virando) continue;
      cand.push(id);
    }
    if (!cand.length) return null;
    return cand[Math.min(cand.length - 1, Math.floor(c01(escolha) * cand.length))];
  }
  // FeintFumbled: controle = metade domínio + metade drible; erra se sorte >= 0,4 + 0,55 x controle².
  // Quem tem 50 de drible erra quase metade; quem tem 90 erra 1 em 8; o melhor do mundo ainda erra 1 em 20.
  function fintaFalhou(dominio, drible, sorte) {
    var ctrl = c01(0.5 * dominio + 0.5 * drible);
    return sorte >= 0.4 + 0.55 * ctrl * ctrl;
  }

  // ---------- o que as cartas mudam no jogo (multiplicadores do original) ----------
  function vontadeDeChutar(p) {
    var a = 1;
    if (tem(p, 'de-primeira')) a += 0.1;
    if (tem(p, 'bomba-de-longe')) a += 0.15;
    if (tem(p, 'chute-de-longe')) a += 0.1;
    var e = p && p.estilo;
    if (e === 'raposa-da-area') a += 0.3; else if (e === 'matador') a += 0.25; else if (e === 'ponta-goleador') a += 0.15;
    else if (e === 'meia-que-chega' || e === 'lateral-finalizador') a += 0.1;
    else if (e === 'armador-criativo') a -= 0.2; else if (e === 'cabeca-de-area') a -= 0.25;
    else if (e === 'maestro' || e === 'zagueiro-construtor' || e === 'lateral-defensivo') a -= 0.15;
    else if (e === 'camisa-10' || e === 'destruidor') a -= 0.1;
    if (tem(p, 'chutador-de-longe')) a += 0.35;
    if (tem(p, 'infiltracao')) a += 0.15;
    return Math.max(0.55, Math.min(a, 2));
  }
  // metros a mais de onde ele arrisca o chute
  function alcanceDoChute(p) {
    var b = 0;
    if (tem(p, 'bomba-de-longe')) b += 3;
    if (tem(p, 'chute-de-longe')) b += 2;
    if (tem(p, 'sem-rotacao')) b += 1;
    if (tem(p, 'chutador-de-longe')) b += 9;
    if (tem(p, 'infiltracao')) b += 2;
    if (p && p.estilo === 'raposa-da-area') b -= 2;
    return Math.max(0, Math.min(b, 14));
  }
  // vontade de sair driblando (GetDribbleDrive)
  function vontadeDeDriblar(p) {
    var d = 1, e = p && p.estilo;
    if (e === 'camisa-10' || e === 'pivo') d *= 0.7;
    if (e === 'maestro') d *= 0.8;
    if (e === 'ponta-goleador') d *= 1.1;
    if (tem(p, 'zigue-zague')) d *= 1.3;
    if (tem(p, 'infiltracao') || tem(p, 'bala')) d *= 1.15;
    return d;
  }
  // quanto o marcador consegue tirar ele da bola (GetOpponentRepel): menor = escapa melhor
  function forcaDoMarcador(p) {
    var r = 1;
    if (p && p.estilo === 'pivo') r *= 0.85;
    if (tem(p, 'driblador')) r *= 0.6;
    if (tem(p, 'zigue-zague')) r *= 0.75;
    return r;
  }
  // velocidade conduzindo (GetDribbleVelocity)
  function velocidadeConduzindo(p) { return tem(p, 'bala') ? 1.25 : 1; }
  // preferência por tipo de passe (GetPassTypeBias): 'curto', 'enfiada' ou 'alto' (cruzamento / lançamento)
  function gostoDePasse(p, tipo) {
    var b = 1, e = p && p.estilo;
    if (tipo === 'curto') { if (e === 'camisa-10') b *= 1.15; if (e === 'armador-criativo') b *= 1.05; if (tem(p, 'lancador')) b *= 0.9; }
    else if (tipo === 'enfiada') {
      if (e === 'maestro' || e === 'zagueiro-construtor') b *= 1.15; if (e === 'armador-criativo') b *= 1.1;
      if (tem(p, 'infiltracao')) b *= 1.25; if (tem(p, 'lancador')) b *= 1.3;
    } else if (tipo === 'alto') {
      if (e === 'cruzador') b *= 1.25; if (e === 'ponta-goleador') b *= 1.1;
      if (tem(p, 'cruzamento-antecipado')) b *= 1.3; if (tem(p, 'lancador')) b *= 1.3;
    }
    return Math.max(0.5, Math.min(b, 1.6));
  }
  // marcação: carta de marcação individual dá +15% (GetMarkingQualityBonus); interceptação, +0,15 na disputa
  function bonusMarcacao(p) { return tem(p, 'marcacao-individual') ? 0.15 : 0; }
  function bonusInterceptacao(p) { return tem(p, 'interceptacao') ? 0.15 : 0; }

  function nomeHabilidade(id) { var i = IDX[id]; return i === undefined ? id : HABILIDADES[i][1]; }
  function nomeCom(id) { var i = comIdx(id); return i < 0 ? id : COM[i][1]; }
  function nomeEstilo(id) { var i = EST[id]; return i === undefined ? id : ESTILOS[i][1]; }
  function nomeFinta(id) { return FINTAS[id] ? FINTAS[id].nome : id; }

  return {
    HABILIDADES: HABILIDADES.map(function (h) { return { id: h[0], nome: h[1], atr: h[2] }; }),
    COM: COM.map(function (c) { return { id: c[0], nome: c[1], atr: c[2] }; }),
    ESTILOS: ESTILOS.map(function (e) { return { id: e[0], nome: e[1] }; }),
    FINTAS: FINTAS, ORDEM_FINTAS: ORDEM_FINTAS,
    sementeDe: sementeDe, unidade: unidade, papel: papel,
    inferirHabilidades: inferirHabilidades, inferirEstilo: inferirEstilo, inferirCom: inferirCom, perfil: perfil, tem: tem,
    estiloCombina: function (id, pos) { return estiloCombina(id, papel(pos)); },
    habilidadeCombina: function (id, pos) { return IDX[id] !== undefined && combinaComPosicao(IDX[id], papel(pos)); },
    escolherFinta: escolherFinta, fintaFalhou: fintaFalhou,
    vontadeDeChutar: vontadeDeChutar, alcanceDoChute: alcanceDoChute, vontadeDeDriblar: vontadeDeDriblar,
    forcaDoMarcador: forcaDoMarcador, velocidadeConduzindo: velocidadeConduzindo, gostoDePasse: gostoDePasse,
    bonusMarcacao: bonusMarcacao, bonusInterceptacao: bonusInterceptacao,
    nomeHabilidade: nomeHabilidade, nomeCom: nomeCom, nomeEstilo: nomeEstilo, nomeFinta: nomeFinta
  };
});
