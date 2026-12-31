/*
 * Liga HubLab RP — simulador de partidas (protótipo 0.1)
 *
 * Determinístico: mesma semente + mesmos times + mesmos comandos = o mesmo jogo,
 * lance por lance, no navegador e no servidor (Node). Por isso o simulador só usa
 * soma, multiplicação, divisão e raiz quadrada (sem seno/cosseno), que dão o mesmo
 * resultado em qualquer motor JavaScript.
 *
 * Coordenadas: campo centrado em (0,0). x vai de -W/2 a W/2 (linhas de fundo),
 * y vai de -H/2 a H/2 (laterais). Um "tick" vale 0,1 s de simulação.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaSim = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var VERSAO = '0.4.0';

  // cartas de habilidade, estilo de jogo e fintas (portado do League-Soccer, Apache-2.0): habilidades.js
  var Hab = null;
  try { Hab = (typeof module === 'object' && module.exports && typeof require === 'function') ? require('./habilidades.js') : null; } catch (e) { Hab = null; }
  if (!Hab && typeof window !== 'undefined') Hab = window.LigaHabilidades || null;
  if (!Hab) Hab = { // sem o arquivo: todo mundo sem carta, o jogo continua igual
    perfil: function () { return { estilo: 'nenhum', habilidades: [], com: [] }; }, sementeDe: function () { return 0; },
    tem: function () { return false; }, escolherFinta: function () { return null; }, fintaFalhou: function () { return false; },
    vontadeDeChutar: function () { return 1; }, alcanceDoChute: function () { return 0; }, vontadeDeDriblar: function () { return 1; },
    forcaDoMarcador: function () { return 1; }, velocidadeConduzindo: function () { return 1; }, gostoDePasse: function () { return 1; },
    bonusMarcacao: function () { return 0; }, bonusInterceptacao: function () { return 0; }, FINTAS: {}
  };
  var DT = 0.1;
  var GRAV = 9.8;

  // ---------- utilidades ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashTexto(s) {
    s = String(s);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function lerpM(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function dist(ax, ay, bx, by) { return hyp(bx - ax, by - ay); }
  function distSeg(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay, c = vx * vx + vy * vy;
    var t = c > 0 ? clamp(((px - ax) * vx + (py - ay) * vy) / c, 0, 1) : 0;
    return dist(px, py, ax + vx * t, ay + vy * t);
  }
  function sinal(v) { return v < 0 ? -1 : 1; }

  // ---------- campo, formações e posições ----------
  var CAMPOS = {
    11: { w: 105, h: 68, gol: 7.32, alturaGol: 2.44, area: 16.5, circulo: 9.15, marcaPenal: 11 },
    7:  { w: 65,  h: 45, gol: 5,    alturaGol: 2.0,  area: 12,   circulo: 6,    marcaPenal: 8 },
    5:  { w: 40,  h: 20, gol: 3,    alturaGol: 2.0,  area: 6,    circulo: 3,    marcaPenal: 6 }
  };
  // [posição, x (0 = própria linha de fundo, 1 = linha adversária), y (0..1)]
  var FORMACOES = {
    '4-4-2': [['GOL', .04, .5], ['LAT', .24, .12], ['ZAG', .19, .38], ['ZAG', .19, .62], ['LAT', .24, .88],
              ['MEI', .46, .15], ['VOL', .40, .40], ['VOL', .40, .60], ['MEI', .46, .85], ['ATA', .66, .40], ['ATA', .66, .60]],
    '4-3-3': [['GOL', .04, .5], ['LAT', .24, .12], ['ZAG', .19, .38], ['ZAG', .19, .62], ['LAT', .24, .88],
              ['VOL', .37, .5], ['MEI', .46, .30], ['MEI', .46, .70], ['ATA', .66, .15], ['ATA', .70, .5], ['ATA', .66, .85]],
    '3-5-2': [['GOL', .04, .5], ['ZAG', .19, .28], ['ZAG', .18, .5], ['ZAG', .19, .72], ['LAT', .42, .10],
              ['VOL', .38, .38], ['VOL', .38, .62], ['LAT', .42, .90], ['MEI', .50, .5], ['ATA', .67, .40], ['ATA', .67, .60]],
    '2-3-1': [['GOL', .05, .5], ['ZAG', .22, .32], ['ZAG', .22, .68], ['MEI', .45, .18], ['VOL', .40, .5], ['MEI', .45, .82], ['ATA', .66, .5]],
    '1-2-1': [['GOL', .05, .5], ['ZAG', .25, .5], ['MEI', .45, .25], ['MEI', .45, .75], ['ATA', .66, .5]]
  };
  var FORMACAO_PADRAO = { 11: '4-4-2', 7: '2-3-1', 5: '1-2-1' };
  // táticas que o dono muda antes ou durante o jogo (o padrão é sempre o do meio)
  var TATICAS = {
    pressao: ['baixa', 'media', 'alta'],
    estiloPasse: ['curto', 'misto', 'longo'],
    linha: ['recuada', 'media', 'alta'],
    finalizacao: ['trabalhada', 'normal', 'de_longe'],
    // 30/12 (regras 4): por onde atacar e onde marcar mais forte
    ataque: ['lados', 'misto', 'meio'],
    defesaFoco: ['lados', 'equilibrada', 'meio']
  };
  var CHAVES_TATICA = ['pressao', 'estiloPasse', 'linha', 'finalizacao', 'ataque', 'defesaFoco'];
  var PADRAO_TATICA = { pressao: 'media', estiloPasse: 'misto', linha: 'media', finalizacao: 'normal', ataque: 'misto', defesaFoco: 'equilibrada' };
  var NOME_TATICA = { pressao: 'marcação', estiloPasse: 'passe', linha: 'linha de defesa', finalizacao: 'finalização', ataque: 'jogada de ataque', defesaFoco: 'marcação forte' };
  var NOME_VALOR = { baixa: 'baixa', media: 'média', alta: 'alta', curto: 'curto', misto: 'misto', longo: 'longo', recuada: 'recuada',
                     trabalhada: 'trabalhar até a área', normal: 'normal', de_longe: 'arriscar de fora',
                     lados: 'pelos lados', meio: 'pelo meio', equilibrada: 'equilibrada' };
  function taticaOk(k, v) { return TATICAS[k] && TATICAS[k].indexOf(v) >= 0; }
  var POSICOES = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
  var NOME_POSICAO = { GOL: 'goleiro', ZAG: 'zagueiro', LAT: 'lateral', VOL: 'volante', MEI: 'meia', ATA: 'atacante' };
  var COMPAT = { GOL: ['GOL'], ZAG: ['ZAG', 'VOL', 'LAT'], LAT: ['LAT', 'ZAG', 'MEI'], VOL: ['VOL', 'MEI', 'ZAG'],
                 MEI: ['MEI', 'VOL', 'ATA', 'LAT'], ATA: ['ATA', 'MEI'] };
  var ALIAS_POS = { GK: 'GOL', GOLEIRO: 'GOL', ZAGUEIRO: 'ZAG', CB: 'ZAG', DEF: 'ZAG', ZAGA: 'ZAG', LATERAL: 'LAT', LB: 'LAT',
                    RB: 'LAT', LD: 'LAT', LE: 'LAT', VOLANTE: 'VOL', CDM: 'VOL', MEIA: 'MEI', MC: 'MEI', CM: 'MEI', CAM: 'MEI',
                    MID: 'MEI', ATACANTE: 'ATA', ST: 'ATA', CF: 'ATA', PONTA: 'ATA', FW: 'ATA', CA: 'ATA' };
  var CHAVES_ATR = ['vel', 'passe', 'chute', 'drible', 'defesa', 'goleiro'];
  var BASE_ATR = { // vel, passe, chute, drible, defesa, goleiro
    GOL: [50, 55, 35, 35, 45, 74], ZAG: [60, 58, 45, 48, 74, 20], LAT: [72, 62, 50, 62, 64, 20],
    VOL: [62, 68, 55, 58, 68, 20], MEI: [66, 72, 64, 70, 52, 20], ATA: [74, 60, 72, 70, 40, 20]
  };
  var MENTALIDADES = ['defensivo', 'equilibrado', 'ofensivo'];
  // calibragem de força (ver teste/teste-forca.js): quanto a diferença de elenco pesa e quanto o dia de cada time varia
  var PESO_FORCA = 0.58, FORMA_DIA = 8; // 0,58 desde as cartas de habilidade: o melhor jogador já ganha mais carta

  function normalizarPos(p) {
    p = String(p || '').toUpperCase().trim();
    if (ALIAS_POS[p]) p = ALIAS_POS[p];
    return POSICOES.indexOf(p) >= 0 ? p : 'MEI';
  }
  function atributosPadrao(nome, pos) {
    var r = mulberry32(hashTexto(String(nome) + '|' + pos));
    var base = BASE_ATR[pos] || BASE_ATR.MEI, a = {};
    for (var i = 0; i < CHAVES_ATR.length; i++) a[CHAVES_ATR[i]] = clamp(Math.round(base[i] + r() * 24 - 12), 30, 95);
    return a;
  }
  // overall (OVR) de 1 a 99: pesa o que importa em cada posição. É o mesmo número no jogo e no RP (liga.js usa este).
  var PESOS_OVR = { GOL: [0.1, 0.1, 0, 0, 0.1, 0.7], ZAG: [0.15, 0.15, 0.05, 0.05, 0.6, 0], LAT: [0.3, 0.2, 0.05, 0.15, 0.3, 0],
                    VOL: [0.15, 0.3, 0.1, 0.1, 0.35, 0], MEI: [0.15, 0.35, 0.2, 0.3, 0, 0], ATA: [0.25, 0.1, 0.4, 0.25, 0, 0] };
  function overall(atr, pos) {
    var w = PESOS_OVR[normalizarPos(pos)], g = 0;
    for (var i = 0; i < CHAVES_ATR.length; i++) g += (atr[CHAVES_ATR[i]] || 0) * w[i];
    return clamp(Math.round(g), 1, 99);
  }
  // jogar fora da posição (ideia dos jogos de carta, tipo eFootball): na posição dele o overall fica cheio;
  // numa posição que ele aprendeu treinando cai pouco; numa parecida cai um pouco; longe dela cai bastante.
  // O overall fora da posição já muda sozinho pelos pesos (atacante tem pouca marcação), e este fator soma a falta de costume.
  var FATOR_POS = { natural: 1, aprendida: 0.98, parecida: 0.93, fora: 0.84, gol: 0.55 };
  function encaixe(posNatural, posicoes, posSlot) {
    posNatural = normalizarPos(posNatural); posSlot = normalizarPos(posSlot);
    if (posSlot === posNatural) return 'natural';
    if (posSlot === 'GOL' || posNatural === 'GOL') return 'gol';
    if ((posicoes || []).map(normalizarPos).indexOf(posSlot) >= 0) return 'aprendida';
    return COMPAT[posSlot].indexOf(posNatural) >= 0 ? 'parecida' : 'fora';
  }
  function fatorPosicao(posNatural, posicoes, posSlot) { return FATOR_POS[encaixe(posNatural, posicoes, posSlot)]; }
  function ovrNaPosicao(atr, posNatural, posicoes, posSlot) {
    return clamp(Math.round(overall(atr, posSlot) * fatorPosicao(posNatural, posicoes, posSlot)), 1, 99);
  }
  // copia o jogador pra jogar naquele lugar: atributos e overall já com o encaixe da posição
  function naPosicao(j, posSlot) {
    var f = fatorPosicao(j.pos, j.posicoes, posSlot), x = {};
    for (var k in j) if (Object.prototype.hasOwnProperty.call(j, k)) x[k] = j[k];
    x.atr = {}; for (var q in j.atr) x.atr[q] = clamp(Math.round(j.atr[q] * f), 1, 99);
    x.ovrBase = j.ovrBase || j.ovr; x.posSlot = normalizarPos(posSlot); x.encaixe = encaixe(j.pos, j.posicoes, posSlot);
    x.ovr = ovrNaPosicao(j.atr, j.pos, j.posicoes, posSlot);
    return x;
  }
  function normalizarJogador(j, numeroPadrao) {
    j = j || {};
    var nome = String(j.nome || 'Jogador').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Jogador';
    var pos = normalizarPos(j.pos);
    var base = atributosPadrao(nome, pos), atr = {};
    for (var i = 0; i < CHAVES_ATR.length; i++) {
      var k = CHAVES_ATR[i];
      var v = j.atributos ? Number(j.atributos[k]) : NaN;
      atr[k] = isFinite(v) && v > 0 ? clamp(Math.round(v), 1, 99) : base[k];
    }
    var numero = parseInt(j.numero, 10);
    if (!(numero >= 1 && numero <= 99)) numero = numeroPadrao || 0;
    var id = String(j.id || ('j' + hashTexto(nome + '|' + pos).toString(36)));
    // cartas: quem foi descrito traz as dele; os outros ganham pelo sorteio fixo do id (cada um diferente do outro)
    var cartas = Hab.perfil(Hab.sementeDe(id), pos, atr, { estilo: j.estilo, habilidades: j.habilidades, com: j.com });
    return {
      id: id, estilo: cartas.estilo, habilidades: cartas.habilidades, com: cartas.com,
      nome: nome, pos: pos, numero: numero,
      img: j.img ? String(j.img) : '',
      alt: j.alt ? String(j.alt).slice(0, 300) : '',
      criado: !!j.criado, atr: atr, ovr: overall(atr, pos),
      posicoes: (Array.isArray(j.posicoes) ? j.posicoes : []).map(normalizarPos).filter(function (x, i, a) { return x !== pos && a.indexOf(x) === i; }).slice(0, 3),
      visual: copiaSimples(j.visual), idade: parseInt(j.idade, 10) || 0
    };
  }
  // copia só dados simples (texto, número, sim/não) de um objeto raso; o resto é ignorado
  // estádio: além dos campos simples, leva as peças, os cantos, o lado de fora, as placas do gol e os telões
  // (antes iam só os campos simples e o 3D do jogo perdia o formato escolhido no painel). Não mexe no resultado.
  function copiaEstadio(o) {
    var r = copiaSimples(o); if (!r) return r;
    ['pecas', 'cantos', 'extras', 'patroGol'].forEach(function (k) { var c = copiaSimples(o[k]); if (c) r[k] = c; });
    if (Array.isArray(o.teloes)) r.teloes = o.teloes.filter(function (t) { return typeof t === 'string'; }).slice(0, 8).map(function (t) { return t.slice(0, 12); });
    return r;
  }
  function copiaSimples(o) {
    if (!o || typeof o !== 'object') return null;
    var r = {}, n = 0;
    for (var k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k) || n >= 30) continue;
      var v = o[k];
      if (typeof v === 'string') r[k] = v.slice(0, 40); else if (typeof v === 'number' && isFinite(v)) r[k] = v; else if (typeof v === 'boolean') r[k] = v; else continue;
      n++;
    }
    return r;
  }

  function prepararTime(td, idx, n) {
    td = td || {};
    var formacao = (FORMACOES[td.formacao] && FORMACOES[td.formacao].length === n) ? td.formacao : FORMACAO_PADRAO[n];
    var slots = FORMACOES[formacao];
    var lista = (td.jogadores || []).map(function (j, k) { return normalizarJogador(j, k + 1); });
    // jogadores criados pela torcida entram primeiro: eles têm prioridade na escalação
    // o dono do time pode escolher os titulares (lista de ids); eles vêm antes de todo mundo
    var tit = Array.isArray(td.titulares) ? td.titulares.map(String) : [];
    function rank(j) { var t = tit.indexOf(j.id); return t >= 0 ? t : (j.criado ? 1000 : 2000); }
    var ordem = lista.map(function (j, k) { return { j: j, k: k }; })
      .sort(function (a, b) { return (rank(a.j) - rank(b.j)) || (a.k - b.k); }).map(function (x) { return x.j; });
    var livres = ordem.slice(), escalacao = new Array(n);
    function pegar(teste) {
      for (var i = 0; i < livres.length; i++) if (teste(livres[i])) return livres.splice(i, 1)[0];
      return null;
    }
    var s;
    // o dono pôs cada titular num lugar do campo (arrastando): respeita, mesmo fora da posição
    if (td.slotsFixos) for (s = 0; s < n; s++) { var idS = tit[s]; if (idS) escalacao[s] = pegar(function (j) { return j.id === idS; }); }
    for (s = 0; s < n; s++) if (!escalacao[s]) escalacao[s] = pegar(function (j) { return j.pos === slots[s][0]; });
    for (s = 0; s < n; s++) if (!escalacao[s]) escalacao[s] = pegar(function (j) { return COMPAT[slots[s][0]].indexOf(j.pos) >= 0; });
    for (s = 0; s < n; s++) if (!escalacao[s]) escalacao[s] = pegar(function (j) { return s === 0 || j.pos !== 'GOL'; });
    var sigla = String(td.sigla || String(td.nome || 'TIM').replace(/[^A-Za-z]/g, '').slice(0, 3) || 'TIM').toUpperCase().slice(0, 4);
    for (s = 0; s < n; s++) {
      if (!escalacao[s]) escalacao[s] = normalizarJogador({ nome: sigla + ' ' + (s + 1), pos: slots[s][0] }, s + 1);
      escalacao[s] = naPosicao(escalacao[s], slots[s][0]);
    }
    return {
      nome: String(td.nome || (idx === 0 ? 'Mandante' : 'Visitante')).slice(0, 40),
      sigla: sigla,
      cores: { primaria: (td.cores && td.cores.primaria) || (idx === 0 ? '#1d4ed8' : '#dc2626'),
               secundaria: (td.cores && td.cores.secundaria) || '#ffffff' },
      formacao: formacao, slots: slots, escalacao: escalacao, estadio: copiaEstadio(td.estadio), uniforme: copiaSimples(td.uniforme), cidade: String(td.cidade || ''), estado: String(td.estado || ''),
      reservas: livres.slice(0, 9), saíram: [], subs: 0,
      mentalidade: MENTALIDADES.indexOf(td.mentalidade) >= 0 ? td.mentalidade : 'equilibrado',
      pressao: taticaOk('pressao', td.pressao) ? td.pressao : 'media',
      estiloPasse: taticaOk('estiloPasse', td.estiloPasse) ? td.estiloPasse : 'misto',
      linha: taticaOk('linha', td.linha) ? td.linha : 'media',
      finalizacao: taticaOk('finalizacao', td.finalizacao) ? td.finalizacao : 'normal',
      ataque: taticaOk('ataque', td.ataque) ? td.ataque : 'misto',
      defesaFoco: taticaOk('defesaFoco', td.defesaFoco) ? td.defesaFoco : 'equilibrada',
      insta: td.insta ? String(td.insta).replace(/[^A-Za-z0-9._]/g, '').slice(0, 30) : '',
      // quem bate falta, pênalti e quem é o capitão (escolhido no painel do time)
      funcoes: { faltas: String((td.funcoes && td.funcoes.faltas) || ''), penaltis: String((td.funcoes && td.funcoes.penaltis) || ''), capitao: String((td.funcoes && td.funcoes.capitao) || '') },
      // time com dono: 'emergencia' (o computador só troca quem não aguenta mais ou está pendurado e fazendo falta)
      subsAutomaticas: td.subsAutomaticas === 'emergencia' ? 'emergencia' : td.subsAutomaticas !== false
    };
  }

  function novoStats() {
    return { posseTicks: 0, chutes: 0, noAlvo: 0, passes: 0, passesCertos: 0, desarmes: 0, faltas: 0, escanteios: 0,
             amarelos: 0, vermelhos: 0, impedimentos: 0, cabeceios: 0, laterais: 0 };
  }

  // ---------- a partida ----------
  function criarPartida(op) {
    op = op || {};
    var n = (op.jogadoresPorTime === 5 || op.jogadoresPorTime === 7) ? op.jogadoresPorTime : 11;
    var C = CAMPOS[n], W = C.w, H = C.h, MW = W / 2, MH = H / 2, GW = C.gol;
    var escala = W / 105;
    var semente = (Number(op.semente) >>> 0) || 1;
    var rng = mulberry32(semente);
    var duracaoSeg = clamp(Number(op.duracaoSeg) || 1200, 60, 5400);
    var totalTicks = Math.round(duracaoSeg / DT);
    // O tempo de tela vale 96 minutos de jogo: 90 de bola rolando e até 6 de acréscimo (o quarto árbitro levanta a placa
    // no fim de cada tempo com o que ficou parado: gol, substituição, cartão, atendimento). Se sobrar, o jogo acaba antes.
    var MT = totalTicks / 96, FIM_REG = Math.round(45 * MT);
    // jogo mais longo na tela = mais lances; o ritmo de finalização cai junto pra placar continuar de futebol
    var ritmoChute = clamp(Math.pow(760 / duracaoSeg, 0.5), 0.3, 1.1);
    var ritmoGol = clamp(Math.pow(760 / duracaoSeg, 1.05), 0.12, 1);
    var guardarFrames = op.guardarFrames !== false;
    // regras 2 (jogos novos): goleiro não leva a bola pra dentro do próprio gol e quem cabeceou por último leva o gol.
    // Jogo salvo sem esse número continua igualzinho (a reprise bate com o placar que já foi pra tabela).
    var R2 = (op.regras | 0) >= 2;
    var R3 = (op.regras | 0) >= 3; // regras 3 (23/12, terceira leva): jogo salvo com regras 2 continua igual
    // regras 4 (30/12): marcação individual nos 3 mais perigosos, antecipação, linha de defesa que sobe e desce junto,
    // bloco compacto, contra-pressão quando perde a bola e as táticas de ataque/marcação forte. Jogo salvo antes continua igual.
    var R4 = (op.regras | 0) >= 4;
    var times = [prepararTime(op.casa, 0, n), prepararTime(op.fora, 1, n)];
    // "cada jogo é um jogo": o time melhor leva vantagem de verdade, mas todo time tem o seu dia bom ou ruim.
    // A forma do dia sai da semente (sorteio separado, então o resto do jogo não muda) e mexe em todos os atributos do time.
    var rngDia = mulberry32((semente ^ 0x5bd1e995) >>> 0);
    var formaDia = [0, 1].map(function () { return op.semFormaDoDia ? 0 : Math.round((rngDia() + rngDia() + rngDia() - 1.5) * FORMA_DIA * 10) / 10; });
    times.forEach(function (T, t) {
      T.escalacao.concat(T.reservas).forEach(function (j) {
        for (var k in j.atr) j.atr[k] = clamp(Math.round(65 + (j.atr[k] - 65) * PESO_FORCA + formaDia[t]), 1, 99);
      });
    });
    var agendados = (op.comandos || []).filter(function (c) { return c && c.tick >= 0; })
      .map(function (c) { return JSON.parse(JSON.stringify(c)); })
      .sort(function (a, b) { return a.tick - b.tick; });

    var jog = [];
    for (var t = 0; t < 2; t++) for (var s = 0; s < n; s++) {
      jog.push({ i: t * n + s, t: t, s: s, x: 0, y: 0, vx: 0, vy: 0, fx: t === 0 ? 1 : -1, fy: 0, dec: 0, cd: 0, cruzar: false, folego: 100, expulso: false,
                 drib: null, mergulho: null, caido: 0, ladoCaido: 0, semDrible: 0 }); // todos os campos já criados: o motor do JS fica bem mais rápido
    }
    var bola = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
    var st = {
      tick: 0, fase: 'parado', reinicio: null, timer: 0, dono: -1, ultimoToque: 0, chute: null, passe: null,
      placar: [0, 0], segundoTempo: false, fim: false, saidaInicial: rng() < 0.5 ? 0 : 1,
      troca: null, trocasPendentes: [],
      inicio2: 0, acrescimo: 0, fimTempo: 0, paradas: 0, esperaApito: 0,
      amarelos: {}, faltasJog: {}, cartaoMostrado: 0, cartaoT: 0, bandeira: [0, 0], bandeiraT: [0, 0],
      lateralIdx: -1, lateralT: 0, ultimoCartao: -1, cabeceioIdx: -1, cabeceioT: 0, cabeceioCd: 0, semImpedimento: false, subsIA: [0, 0]
    };
    // trio de arbitragem: o juiz corre na diagonal; cada bandeirinha cuida de meio campo, numa lateral, na linha do penúltimo defensor
    var arb = { x: -4 * escala, y: -6 * escala, vx: 0, vy: 0 }, ass = [{ x: MW * 0.5, v: 0 }, { x: -MW * 0.5, v: 0 }];
    var cartoesLista = [];
    var eventos = [], frames = [], comandosAplicados = [], fila = [];
    var stats = [novoStats(), novoStats()];
    var pressor = [-1, -1], cobertura = [-1, -1], maisPerto = [-1, -1];
    var marca = [], perdeuEm = [-999, -999], posseDe = -1, linhaDef = [0.2, 0.2];
    for (var mi = 0; mi < 2 * n; mi++) marca.push(-1);

    function J(p) { return times[p.t].escalacao[p.s]; }
    function dirTime(tm) { return (tm === 0 ? 1 : -1) * (st.segundoTempo ? -1 : 1); }
    function idxGoleiro(tm) { return tm * n; }
    function placarTexto() { return times[0].sigla + ' ' + st.placar[0] + ' x ' + st.placar[1] + ' ' + times[1].sigla; }
    function segJogo() {
      return Math.floor(st.segundoTempo ? 2700 + (st.tick - st.inicio2) / MT * 60 : st.tick / MT * 60);
    }
    function minutoAtual() {
      var m = Math.floor(segJogo() / 60) + 1;
      return st.segundoTempo ? clamp(m, 46, 90) : clamp(m, 1, 45);
    }
    function minutoExtra() { // 45+2, 90+4
      var seg = segJogo(), lim = st.segundoTempo ? 5400 : 2700;
      return seg >= lim ? Math.floor((seg - lim) / 60) + 1 : 0;
    }
    function relogio() {
      var seg = segJogo(), mm = Math.floor(seg / 60), ss = seg % 60;
      return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
    }

    // ----- narração (texto em português, com variações fixas por tick para não mexer no sorteio do jogo) -----
    function escolher(lista) { return lista[st.tick % lista.length]; }
    var ARTIGO_FINTA = { 'chapeu': 'o', 'elastico': 'o', 'toque-duplo': 'o', 'giro-cruyff': 'o', 'corte-cruzado': 'o' };
    function nomeFinta(id) { var f = Hab.FINTAS && Hab.FINTAS[id]; return f ? (ARTIGO_FINTA[id] || 'a') + ' ' + f.nome : 'o drible'; }
    var PRIO = { gol: 3, defesa: 2, espalmada: 2, trave: 2, penalti: 2, intervalo: 2, fim: 2, inicio: 2,
                 chute_fora: 1, bloqueio: 1, desarme: 1, falta: 1, escanteio: 1, substituicao: 2, aviso_troca: 1, mentalidade: 1, tatica: 1, estreia: 1,
                 lateral: 0, tiro_de_meta: 0, interceptacao: 0, passe: 0,
                 cartao: 2, impedimento: 1, cabeceio: 1, acrescimo: 1, vantagem: 1, cobranca_falta: 2, goleiro_cruzamento: 1, lesao: 1 };
    // quanto cada parada pesa no acréscimo (minutos de jogo)
    var PARADA = { gol: 0.75, substituicao: 0.45, cartao: 0.35, penalti: 0.4, falta: 0.08, impedimento: 0.05, lesao: 0.8, aviso_troca: 0.1 };
    var ADJ = { defensivo: 'mais fechado', equilibrado: 'equilibrado', ofensivo: 'pra frente' };
    function texto(tipo, d) {
      var tm = d.time >= 0 ? times[d.time] : null, nome = d.nome, outro = d.outro;
      switch (tipo) {
        case 'inicio': return 'Rola a bola! ' + times[0].nome + ' contra ' + times[1].nome + '.';
        case 'estreia': return 'Estreia de ' + nome + ', camisa ' + d.numero + ', jogador criado pela torcida, no ' + tm.nome + '.';
        case 'gol':
          if (d.contra) return 'Gol contra de ' + nome + '! Ponto pro ' + tm.nome + '. ' + placarTexto() + '.';
          return escolher(['GOOOL do ' + tm.nome + '! ' + nome + ' manda pro fundo da rede.',
                           'É GOL! ' + nome + ' não perdoa e marca pro ' + tm.nome + '.',
                           'Golaço, sô! ' + nome + ' balança a rede pro ' + tm.nome + '.']) + ' ' + placarTexto() + '.';
        case 'defesa':
          if (d.rebote) return escolher([outro + ' voa no canto e espalma o chute de ' + nome + '! A bola ficou viva.', 'Defesaça de ' + outro + ' no canto! Ele solta e vai buscar.']);
          return escolher([nome + ' chuta e ' + outro + ' defende.', 'Que defesa de ' + outro + ' no chute de ' + nome + '!']);
        case 'drible':
          var td = d.tipoDrible;
          if (td === 'caneta') return escolher(['Caneta! ' + nome + ' passa a bola no meio das pernas de ' + outro + '!', 'Que caneta de ' + nome + ' em ' + outro + '!']);
          if (td === 'elastico') return escolher(['Elástico de ' + nome + '! ' + outro + ' ficou pra trás.', nome + ' dá o elástico e deixa ' + outro + ' no chão!']);
          if (td === 'chapeu') return escolher(['Chapéu! ' + nome + ' encobre ' + outro + ' e pega do outro lado!', 'Que chapéu de ' + nome + ' em cima de ' + outro + '!']);
          if (td === 'pedalada') return escolher(['Pedalada de ' + nome + ' e passa por ' + outro + '!', nome + ' pedala, pedala e vai embora de ' + outro + '.']);
          if (td === 'meia-lua') return escolher(['Meia-lua de ' + nome + ': toca de um lado e pega do outro de ' + outro + '!', 'Que meia-lua de ' + nome + '!']);
          if (td === 'arrancada') return escolher([nome + ' arranca e deixa ' + outro + ' na corrida!', 'Na velocidade, ' + nome + ' passa por ' + outro + '.']);
          if (td === 'roleta') return escolher(['Roleta! ' + nome + ' gira por cima da bola e deixa ' + outro + ' rodando!', 'Que roleta de ' + nome + ' em ' + outro + '!']);
          if (td === 'giro-cruyff') return escolher(['Giro de Cruyff de ' + nome + '! ' + outro + ' foi pro lado errado.', nome + ' puxa por trás da perna e sai de ' + outro + '.']);
          if (td === 'pisada') return escolher([nome + ' pisa na bola, puxa e tira ' + outro + ' da jogada!', 'Pisadinha de ' + nome + ' em cima de ' + outro + '.']);
          if (td === 'corte-cruzado') return escolher([nome + ' corta pro outro lado e ' + outro + ' passa direto!', 'Corte seco de ' + nome + ' em ' + outro + '.']);
          if (td === 'toque-duplo') return escolher(['Toque duplo de ' + nome + ', de um pé pro outro, e ' + outro + ' fica!', nome + ' toca de lado duas vezes e passa por ' + outro + '.']);
          if (td === 'ginga') return escolher(['Que ginga de ' + nome + '! ' + outro + ' comprou a finta.', nome + ' balança o corpo e deixa ' + outro + ' sentado.']);
          if (td === 'finta-chute') return escolher([nome + ' ameaça o chute, ' + outro + ' se joga e ele passa!', 'Finta de chute de ' + nome + ' e ' + outro + ' caiu!']);
          if (td === 'rabona') return escolher(['De rabona! ' + nome + ' passa por ' + outro + ' de letra!', 'Rabona de ' + nome + ' em cima de ' + outro + ', que ousadia!']);
          return escolher([nome + ' corta ' + outro + ' e segue!', 'Que drible de ' + nome + ' em cima de ' + outro + '!', nome + ' passa por ' + outro + '.']);
        case 'finta_errada': return escolher([nome + ' tenta ' + nomeFinta(d.tipoDrible) + ' em cima de ' + outro + ', se enrola e a bola escapa.',
                                              'Não deu! ' + nome + ' arriscou ' + nomeFinta(d.tipoDrible) + ' e perdeu o controle.']);
        case 'espalmada': return outro + ' espalma pra escanteio o chute de ' + nome + '.';
        case 'trave': return 'Na trave! ' + nome + ' quase marcou pro ' + tm.nome + '.';
        case 'chute_fora': return escolher([nome + ' finaliza pra fora.', nome + ' arrisca e a bola sai.', nome + ' bate, mas não acerta o gol.']);
        case 'bloqueio': return nome + ' bloqueia o chute.';
        case 'desarme': return escolher([nome + ' desarma ' + outro + '.', 'Boa roubada de ' + nome + ' em cima de ' + outro + '.']);
        case 'interceptacao': return nome + ' corta o passe.';
        case 'passe':
          if (d.lateral) return escolher([nome + ' cobra o lateral pra ' + outro + '.', 'Lateral cobrado por ' + nome + ', na mão, pra ' + outro + '.']);
          if (d.cabeca) return nome + ' ajeita de cabeça pra ' + outro + '.';
          if (d.profundidade) return escolher([nome + ' enfia a bola pra ' + outro + ' nas costas da zaga!', 'Passe em profundidade de ' + nome + ' procurando ' + outro + '.']);
          if (d.cruzamento) return escolher([nome + ' cruza na área procurando ' + outro + '.', 'Cruzamento de ' + nome + ' pra ' + outro + '.']);
          if (d.longo) return escolher(['Lançamento de ' + nome + ' pra ' + outro + '.', nome + ' lança ' + outro + ' lá na frente.', nome + ' vira o jogo pra ' + outro + '.']);
          return escolher([nome + ' toca pra ' + outro + '.', nome + ' rola pra ' + outro + '.', nome + ' encontra ' + outro + '.', nome + ' com ' + outro + '.', nome + ' passa pra ' + outro + '.']);
        case 'falta':
          if (d.jeito === 'carrinho') return escolher(['Carrinho de ' + nome + ' em ' + outro + '. Falta.', nome + ' vai de carrinho e derruba ' + outro + '.']);
          if (d.jeito === 'puxao') return escolher(['Puxão de camisa de ' + nome + ' em ' + outro + '. Falta.', nome + ' segura ' + outro + ' pela camisa. O juiz marca.']);
          if (d.jeito === 'empurrao') return escolher(['Empurrão de ' + nome + ' nas costas de ' + outro + '. Falta.', nome + ' empurra ' + outro + ' por trás.']);
          if (d.jeito === 'calco') return escolher(['Calço de ' + nome + ' em ' + outro + '.', nome + ' chega atrasado e acerta o pé de ' + outro + '.']);
          if (d.jeito === 'trombada') return escolher(['Trombada de ' + nome + ' em ' + outro + '. Falta.', nome + ' entra com o corpo em ' + outro + '.']);
          return 'Falta de ' + nome + ' em ' + outro + '.';
        case 'cartao':
          if (d.cor === 'amarelo') return escolher(['Cartão amarelo pra ' + nome + ', do ' + tm.nome + '.', 'O juiz mostra o amarelo pra ' + nome + '.', 'Amarelo pra ' + nome + '. Tem que tomar cuidado agora.']);
          if (d.segundo) return 'Segundo amarelo pra ' + nome + '! Tá expulso, o ' + tm.nome + ' fica com um a menos.';
          return escolher(['Vermelho direto! ' + nome + ' tá expulso e o ' + tm.nome + ' fica com um a menos.', 'É vermelho! ' + nome + ' vai mais cedo pro chuveiro.']);
        case 'impedimento': return escolher(['Bandeira levantada: ' + nome + ' estava impedido.', 'Impedimento de ' + nome + '. O bandeirinha marcou.']);
        case 'cabeceio':
          if (d.corte) return escolher([nome + ' sobe e afasta de cabeça.', 'Cortou de cabeça, ' + nome + '.']);
          return escolher([nome + ' sobe mais que todo mundo e cabeceia!', 'Cabeçada de ' + nome + '!', nome + ' testa firme!']);
        case 'acrescimo': return 'Placa levantada: mais ' + d.minutos + (d.minutos > 1 ? ' minutos' : ' minuto') + ' de acréscimo.';
        case 'vantagem': return 'Falta em ' + outro + ', mas o juiz dá a vantagem pro ' + tm.nome + '.';
        case 'cobranca_falta': return escolher([nome + ' ajeita a bola... vai bater a falta direto!', 'Cobrança de falta perigosa. ' + nome + ' na bola, bateu!']);
        case 'goleiro_cruzamento': return escolher([nome + ' sai do gol e segura o cruzamento.', 'Segurança de ' + nome + ', que pega lá no alto.']);
        case 'lesao': return nome + ' ficou no chão. O jogo para pro atendimento.';
        case 'penalti': return 'Pênalti pro ' + tm.nome + '! Falta de ' + outro + ' em ' + nome + '.';
        case 'escanteio': return 'Escanteio pro ' + tm.nome + '.';
        case 'lateral': return 'Lateral pro ' + tm.nome + '.';
        case 'tiro_de_meta': return 'Tiro de meta pro ' + tm.nome + '.';
        case 'intervalo': return 'Fim do primeiro tempo. ' + placarTexto() + '.';
        case 'fim': return 'Fim de jogo! ' + placarTexto() + '.';
        case 'mentalidade': return 'O treinador do ' + tm.nome + ' manda o time jogar ' + ADJ[d.mentalidade] + '.';
        case 'tatica':
          if (d.chave === 'formacao') return 'O ' + tm.nome + ' muda o desenho pro ' + d.valor + '.';
          if (d.chave === 'posicoes') return 'O treinador do ' + tm.nome + ' mexe no posicionamento: cada jogador num lugar novo do campo.';
          return 'O treinador do ' + tm.nome + ' muda a ' + NOME_TATICA[d.chave] + ': agora é ' + (NOME_VALOR[d.valor] || d.valor) + '.';
        case 'substituicao': return 'Substituição no ' + tm.nome + ': sai ' + outro + ', entra ' + nome + '.';
        case 'aviso_troca': return 'O árbitro para o jogo: vai ter substituição no ' + tm.nome + '. ' + nome + ' vai sair pra entrada de ' + outro + '.';
      }
      return '';
    }
    function evento(tipo, d) {
      d = d || {};
      var ev = { k: st.tick, min: minutoAtual(), tipo: tipo, time: d.time === undefined ? -1 : d.time,
                 idx: d.idx === undefined ? -1 : d.idx, nome: d.nome || '', placar: st.placar.slice(),
                 prio: PRIO[tipo] || 0, criado: !!d.criado };
      var ex = minutoExtra(); if (ex && tipo !== 'acrescimo') ev.acr = ex;
      ev.minTexto = ev.min + (ev.acr ? '+' + ev.acr : '');
      ['cor', 'segundo', 'minutos', 'corte', 'cabeca', 'lateral', 'direta', 'assist', 'assistId', 'id'].forEach(function (k) { if (d[k]) ev[k] = d[k]; });
      if (PARADA[tipo] && !st.fim) st.paradas += PARADA[tipo];
      if (d.contra) ev.contra = true;
      if (d.rebote) ev.rebote = true;
      if (d.tipoDrible) ev.tipoDrible = d.tipoDrible;
      if (d.noCanto) ev.noCanto = true;
      if (d.outro) ev.outro = d.outro;
      if (d.jeito) ev.jeito = d.jeito;
      if (tipo === 'passe') { ev.para = d.para; if (d.longo) ev.longo = true; if (d.cruzamento) ev.cruzamento = true; if (d.profundidade) ev.profundidade = true; }
      if (tipo === 'cartao') cartoesLista.push({ min: ev.min, minTexto: ev.minTexto, nome: ev.nome, time: ev.time, cor: d.cor, segundo: !!d.segundo, id: d.id || '' });
      ev.texto = texto(tipo, d);
      eventos.push(ev);
      return ev;
    }
    function dadosJog(i) { var p = jog[i], j = J(p); return { idx: i, time: p.t, nome: j.nome, numero: j.numero, criado: j.criado, id: j.id }; }
    // expulso sai de campo e fica na boca do túnel, do lado do banco do time dele
    function pontoTunel(p) { return [(p.t === 0 ? -1 : 1) * (5 + (p.s % 3)), MH + 2.3]; }

    // ----- posições -----
    function linhaImpedimento(tm) {
      // segundo defensor adversário mais recuado (em relação à direção de ataque de tm)
      var d = dirTime(tm), a = -1e9, b = -1e9;
      for (var i = 0; i < jog.length; i++) {
        var p = jog[i]; if (p.t === tm || p.expulso) continue;
        var v = p.x * d;
        if (v > a) { b = a; a = v; } else if (v > b) b = v;
      }
      return Math.max(b, bola.x * d, 0);
    }
    function posicaoBase(p) {
      var tm = times[p.t], sl = tm.slots[p.s], d = dirTime(p.t);
      var temBola = st.dono >= 0 && jog[st.dono].t === p.t;
      var ment = tm.mentalidade === 'ofensivo' ? 0.06 : (tm.mentalidade === 'defensivo' ? -0.06 : 0);
      ment += tm.linha === 'alta' ? 0.03 : (tm.linha === 'recuada' ? -0.04 : 0);
      var bp = (bola.x * d + MW) / W;
      var ox = p.s === 0 ? sl[1] : clamp(sl[1] + (bp - 0.5) * 0.45 + ment + (temBola ? 0.05 : -0.04), 0.05, 0.93);
      // a linha de defesa não se enterra na pequena área: segura na entrada da área (uns 14 m) até a bola chegar mais perto
      if (p.s !== 0 && !temBola) ox = Math.max(ox, Math.min(0.135 + (tm.linha === 'alta' ? 0.03 : (tm.linha === 'recuada' ? -0.025 : 0)), bp - 0.03));
      if (R4 && p.s !== 0) {
        var posJ = sl[0], foco = tm.defesaFoco, atq = tm.ataque, larg = (sl[2] - 0.5) * H * d;
        if (!temBola) {
          // bloco compacto: a defesa na linha (sobe e desce junto) e o meio no máximo uns 24 m à frente dela
          ox = clamp(sl[1] + (bp - 0.5) * 0.5 + ment - 0.04, 0.05, 0.93);
          if (posJ === 'ZAG' || posJ === 'LAT' || sl[1] < 0.3) ox = linhaDef[p.t] + (posJ === 'LAT' ? 0.015 : 0);
          else if (posJ !== 'ATA') ox = Math.min(ox, linhaDef[p.t] + 0.24);
          else ox = Math.min(ox, linhaDef[p.t] + 0.42);
          if (foco === 'meio') larg *= 0.74;
          var xd = d * (-MW + ox * W), yd = larg + (bola.y - larg) * (foco === 'lados' ? 0.4 : 0.32);
          return [xd, yd];
        }
        // com a bola: atacar pelos lados abre o time; pelo meio fecha e aproxima
        if (atq === 'lados') { if (Math.abs(sl[2] - 0.5) > 0.25) larg *= 1.14; if (posJ === 'LAT') ox = Math.min(0.9, ox + 0.05); }
        else if (atq === 'meio') { larg *= 0.82; if (posJ === 'MEI') ox = Math.min(0.9, ox + 0.03); }
        return [d * (-MW + ox * W), clamp(larg + (bola.y - larg) * 0.18, -MH + 1.5, MH - 1.5)];
      }
      var x = d * (-MW + ox * W);
      var y = (sl[2] - 0.5) * H * d;
      y += (bola.y - y) * 0.22;
      return [x, y];
    }
    function posicaoSaida(p, timeSaida, cobrador) {
      if (p.expulso) return pontoTunel(p);
      var d = dirTime(p.t), sl = times[p.t].slots[p.s];
      if (p.i === cobrador) return [-d * 0.4, 0];
      var x = d * (-MW + sl[1] * MW * 0.95);
      if (x * d > -1) x = -d * 1;
      var y = (sl[2] - 0.5) * H * d;
      if (p.t !== timeSaida) {
        var r = C.circulo + 0.5, dd = hyp(x, y);
        if (dd < r) x = -d * Math.sqrt(Math.max(0, r * r - y * y));
      }
      return [x, y];
    }

    // ----- movimento -----
    // Modelo de corpo do GameplayFootball / League-Soccer (Apache-2.0, ver TERCEIROS.md): o jogador anda em faixas de
    // velocidade (parado, conduzindo 3,5 m/s, correndo 5 m/s, pique até ~8 m/s), acelera e freia com limite, e o corpo
    // só vira o tanto que a velocidade deixa. Em pique a curva é aberta; pra virar muito ele freia, gira e sai de novo.
    var VEL_CONDUZ = 3.5, VEL_PIQUE = 8.0, GIRO_PARADO = 9.0, GIRO_PIQUE = 2.6, FREIO = 9.0;
    function mover(p, tx, ty, corre, turbo) {
      var a = J(p).atr;
      var maxV = (R3 ? 4.6 + a.vel * 0.045 : 5.2 + a.vel * 0.035) * // regras 3: rápido é mais rápido e lento mais lento (média igual)
                  (corre ? 1 : 0.72) * (turbo || 1) * (0.82 + 0.18 * p.folego / 100);
      if (st.dono === p.i) maxV *= 0.85;
      var dx = tx - p.x, dy = ty - p.y, dd = hyp(dx, dy), dvx = 0, dvy = 0;
      if (dd > 0.2) { var sp = Math.min(maxV, dd * 1.6); dvx = dx / dd * sp; dvy = dy / dd * sp; }
      // não amontoar com companheiros
      for (var k = 0; k < jog.length; k++) {
        var q = jog[k]; if (q === p || q.t !== p.t || q.expulso) continue;
        var sx = p.x - q.x, sy = p.y - q.y, sd = hyp(sx, sy);
        if (sd > 0.01 && sd < 2.2) { dvx += sx / sd * (2.2 - sd) * 1.2; dvy += sy / sd * (2.2 - sd) * 1.2; }
      }
      var s = hyp(p.vx, p.vy), alvo = hyp(dvx, dvy), hx, hy;
      if (alvo < 0.05) { hx = s > 0.01 ? p.vx / s : p.fx; hy = s > 0.01 ? p.vy / s : p.fy; alvo = 0; }
      else if (s < 0.6) { hx = dvx / alvo; hy = dvy / alvo; } // parado ou quase: sai pra qualquer lado
      else {
        var cx = p.vx / s, cy = p.vy / s, ux = dvx / alvo, uy = dvy / alvo;
        var ang = Math.atan2(cx * uy - cy * ux, cx * ux + cy * uy), giro = lerpM(GIRO_PARADO, GIRO_PIQUE, clamp(s / VEL_PIQUE, 0, 1)) * DT;
        var gira = clamp(ang, -giro, giro), co = Math.cos(gira), si = Math.sin(gira);
        hx = cx * co - cy * si; hy = cx * si + cy * co;
        if (Math.abs(ang) > 1.75) alvo = Math.min(alvo, VEL_CONDUZ * 0.6); // virada grande: freia pra girar
        else if (Math.abs(ang) > giro) alvo = Math.min(alvo, lerpM(alvo, VEL_CONDUZ, clamp((Math.abs(ang) - giro) / 1.2, 0, 1)));
      }
      var acel = (4.2 + a.vel * 0.025) * (turbo || 1);
      var ns = s + clamp(alvo - s, -FREIO * DT, acel * DT);
      if (ns < 0.02) ns = 0;
      p.vx = hx * ns; p.vy = hy * ns;
      p.x = clamp(p.x + p.vx * DT, -MW - 2.4, MW + 2.4);
      p.y = clamp(p.y + p.vy * DT, -MH - 2.4, MH + 2.4);
      if (ns > 0.4) { p.fx = hx; p.fy = hy; }
    }

    function atualizarPapeis() {
      for (var tm = 0; tm < 2; tm++) {
        maisPerto[tm] = -1; pressor[tm] = -1; cobertura[tm] = -1;
        var bx = bola.x + bola.vx * 0.35, by = bola.y + bola.vy * 0.35;
        var m1 = 1e9, m2 = 1e9;
        for (var i = 0; i < jog.length; i++) {
          var p = jog[i]; if (p.t !== tm || p.s === 0 || p.expulso) continue;
          var dd = dist(p.x, p.y, bx, by);
          if (dd < m1) { m2 = m1; cobertura[tm] = pressor[tm]; m1 = dd; pressor[tm] = i; }
          else if (dd < m2) { m2 = dd; cobertura[tm] = i; }
        }
        maisPerto[tm] = pressor[tm];
      }
      if (R4) papeisR4();
    }
    // ----- regras 4: marcação (ideias do Gameplay Football, Apache-2.0: CalculateManMarking, AddDefensiveComponent) -----
    function uDe(tm, x) { return (x * dirTime(tm) + MW) / W; } // 0 = linha de fundo do próprio time tm, 1 = a do adversário
    function papeisR4() {
      // quem tem a bola agora (pra contra-pressão de quem acabou de perder)
      var pt = st.dono >= 0 ? jog[st.dono].t : -1;
      if (pt >= 0 && pt !== posseDe) { if (posseDe >= 0) perdeuEm[posseDe] = st.tick; posseDe = pt; }
      for (var tm = 0; tm < 2; tm++) {
        var adv = 1 - tm, d = dirTime(tm);
        // linha de defesa: acompanha o atacante mais adiantado deles e a bola (sobe e desce junto)
        var maisFundo = 1, uBola = uDe(tm, bola.x + bola.vx * 0.7);
        for (var i = 0; i < jog.length; i++) { var q = jog[i]; if (q.t !== adv || q.s === 0 || q.expulso) continue; maisFundo = Math.min(maisFundo, uDe(tm, q.x)); }
        var lin = times[tm].linha, teto = lin === 'alta' ? 0.46 : (lin === 'recuada' ? 0.32 : 0.4), piso = lin === 'recuada' ? 0.1 : 0.125;
        var alvoL = clamp(Math.min(uBola - 7 * escala / W, maisFundo - 1.5 * escala / W), piso, teto);
        linhaDef[tm] += (alvoL - linhaDef[tm]) * 0.25;
        if (st.tick % 5 !== 0 && st.dono >= 0) continue;
        // os 3 mais perigosos deles (perto do nosso gol e no nosso campo) ganham marcador individual
        var gx = -d * MW, perig = [];
        for (i = 0; i < jog.length; i++) {
          q = jog[i]; if (q.t !== adv || q.s === 0 || q.expulso || i === st.dono) continue;
          var u = uDe(tm, q.x); if (u > 0.55) continue;
          perig.push({ i: i, v: dist(q.x, q.y, gx, 0) - (Math.abs(q.y) < C.area ? 4 : 0) * escala });
        }
        perig.sort(function (a, b) { return a.v - b.v || a.i - b.i; });
        var ocup = {}, antigo = {};
        for (i = 0; i < jog.length; i++) if (jog[i].t === tm) { if (marca[i] >= 0) antigo[i] = marca[i]; marca[i] = -1; }
        ocup[pressor[tm]] = ocup[cobertura[tm]] = true;
        for (var k = 0; k < Math.min(3, perig.length); k++) {
          var o = jog[perig[k].i], mx = o.x + (gx - o.x) * 0.15, my = o.y * 0.9, melhor = -1, md = 1e9;
          for (i = 0; i < jog.length; i++) {
            var p = jog[i]; if (p.t !== tm || p.s === 0 || p.expulso || ocup[i]) continue;
            var pos = J(p).pos, custo = dist(p.x, p.y, mx, my) + (pos === 'ATA' ? 18 : pos === 'MEI' ? 6 : 0) * escala - (antigo[i] === perig[k].i ? 5 * escala : 0);
            if (custo < md) { md = custo; melhor = i; }
          }
          if (melhor >= 0 && md < 30 * escala) { marca[melhor] = perig[k].i; ocup[melhor] = true; }
        }
      }
    }
    function alvoMarcacaoR4(p, dono) {
      var d = dirTime(p.t), gx = -d * MW, press = times[p.t].pressao, foco = times[p.t].defesaFoco;
      var centro = Math.abs(dono.y) < H * 0.22, recente = st.tick - perdeuEm[p.t] < 30 && press !== 'baixa';
      function antecipa(q, dd) { // ponto onde o atacante vai estar, do lado do nosso gol
        var ta = clamp(dd / 7, 0.15, 0.8), x = q.x + q.vx * ta, y = q.y + q.vy * ta;
        var vx = gx - x, vy = -y * 0.6, vd = hyp(vx, vy) || 1, lado = dd > 2.5 ? 0.9 : 0;
        return [x + vx / vd * lado, y + vy / vd * lado];
      }
      if (pressor[p.t] === p.i) {
        if (press === 'baixa' && dono.x * -d < -C.circulo && !recente) { var b0 = posicaoBase(p); return [b0[0], b0[1], 0]; }
        var a = antecipa(dono, dist(p.x, p.y, dono.x, dono.y));
        return [a[0], a[1], 1, press === 'alta' || recente ? 1.12 : 1];
      }
      if (cobertura[p.t] === p.i) {
        // contra-pressão (acabou de perder) ou marcação forte pelo meio: o segundo também aperta
        var chegando = dist(dono.x, dono.y, gx, 0) < (C.area + 9) * escala;
        if (chegando || (recente && dist(p.x, p.y, dono.x, dono.y) < 16 * escala) || (foco === 'meio' && centro && press !== 'baixa') || (foco === 'lados' && !centro && press !== 'baixa')) {
          var a2 = antecipa(dono, dist(p.x, p.y, dono.x, dono.y)); return [a2[0] + (gx - a2[0]) * 0.08, a2[1] + sinal(-dono.y) * 1.2, 1, 1.05];
        }
        return [dono.x + (gx - dono.x) * 0.3, dono.y * 0.75, 1];
      }
      if (marca[p.i] >= 0) {
        var q = jog[marca[p.i]], perto = dist(q.x, q.y, bola.x, bola.y) < 24 * escala;
        // na nossa área ou chegando nela: cola no atacante (menos de 1 m, do lado do gol) pra atrapalhar o chute
        var naArea = dist(q.x, q.y, gx, 0) < (C.area + 5) * escala;
        var tx = q.x + q.vx * 0.4, ty = q.y + q.vy * 0.4, vx = gx - tx, vy = -ty * 0.5, vd = hyp(vx, vy) || 1, folga = (naArea ? 0.85 : perto ? 1.4 : 3.2) * escala;
        tx += vx / vd * folga; ty += vy / vd * folga;
        // não passa da nossa linha de defesa atrás de quem está em impedimento
        var minX = linhaDef[p.t] * W - MW - 1.5 * escala;
        if (tx * d < minX) tx = minX * d;
        return [tx, ty, perto || naArea ? 1 : 0, naArea ? 1.08 : 1];
      }
      var b = posicaoBase(p); return [b[0], b[1], 0];
    }

    function alvoGoleiro(p) {
      var d = dirTime(p.t), gx = -d * MW;
      if (st.chute && st.chute.d === -d) {
        var ch = st.chute, yy = ch.res === 'defesa' || ch.res === 'espalmada' ? ch.y : (ch.res === 'gol' ? ch.y * 0.35 : ch.y * 0.6);
        return [gx + d * 0.6, clamp(yy, -GW / 2 - 0.5, GW / 2 + 0.5), 1, 1.7];
      }
      var bolaNaArea = (bola.x * -d) > MW - C.area && Math.abs(bola.y) < C.area * 1.25;
      if (st.dono < 0 && bolaNaArea && !st.chute) {
        var md = dist(p.x, p.y, bola.x, bola.y), maisPertoDeTodos = true;
        for (var i = 0; i < jog.length; i++) if (jog[i] !== p && dist(jog[i].x, jog[i].y, bola.x, bola.y) < md) { maisPertoDeTodos = false; break; }
        if (maisPertoDeTodos) return [bola.x, bola.y, 1, 1.1];
      }
      // regras 4: o goleiro fecha o ângulo. Fica na linha entre a bola e o meio do gol e sai mais quanto mais perto
      // a bola chega (no cara a cara sai bem pra diminuir o gol); bola longe, fica perto da linha como antes
      if (R4) {
        var dB = dist(bola.x, bola.y, gx, 0);
        var donoAdv = st.dono >= 0 && jog[st.dono].t !== p.t;
        if (donoAdv && dB < 32 * escala && dB > 0.5) {
          var sozinho = pressaoSobre(jog[st.dono]) > 3;
          var sai = 1.0 + clamp((24 * escala - dB) / (24 * escala), 0, 1) * (sozinho ? 3.4 : 1.7);
          sai = Math.min(sai, dB - 1.2);
          return [gx + (bola.x - gx) / dB * sai, clamp(bola.y / dB * sai, -GW / 2 - 0.6, GW / 2 + 0.6), 1, sozinho ? 1.15 : 1.05];
        }
      }
      return [gx + d * 1.0, clamp(bola.y * 0.3, -GW / 2 + 0.3, GW / 2 - 0.3), 1, 1];
    }

    function alvoSemBola(p) {
      if (p.s === 0) return alvoGoleiro(p);
      var d = dirTime(p.t), b;
      if (st.dono < 0) {
        if (st.passe && st.passe.para === p.i) return [bola.x + bola.vx * 0.45, bola.y + bola.vy * 0.45, 1];
        if (maisPerto[p.t] === p.i && !(st.passe && st.passe.t === p.t)) return [bola.x + bola.vx * 0.35, bola.y + bola.vy * 0.35, 1];
        b = posicaoBase(p); return [b[0], b[1], 0];
      }
      var dono = jog[st.dono];
      if (dono.t === p.t) {
        b = posicaoBase(p);
        var pos = J(p).pos;
        if (pos === 'ATA' || pos === 'MEI' || (pos === 'LAT' && times[p.t].mentalidade === 'ofensivo')) {
          // de vez em quando o atacante sai antes da hora na corrida de ruptura (ciclo fixo por jogador, sem sorteio)
          var adianta = pos === 'ATA' && ((st.tick + p.i * 37) % 110) < 14;
          var lim = linhaImpedimento(p.t) + (adianta ? 1.6 : -0.5);
          var ax = Math.min(b[0] * d + (pos === 'ATA' ? 6 : 3) * escala, lim);
          if (pos === 'ATA' && dono.x * d > -MW * 0.3) ax = Math.max(ax, lim - 2.5); // centroavante joga no ombro do último zagueiro
          b[0] = ax * d;
        }
        return [b[0], b[1], 0];
      }
      if (R4) return alvoMarcacaoR4(p, dono);
      var press = times[p.t].pressao;
      if (pressor[p.t] === p.i) {
        // pressão baixa: só sai pra pegar quando o adversário chega no nosso campo
        if (press === 'baixa' && dono.x * -d < -C.circulo) { b = posicaoBase(p); return [b[0], b[1], 0]; }
        return [dono.x, dono.y, 1, press === 'alta' ? 1.12 : 1];
      }
      if (cobertura[p.t] === p.i) {
        var gx = -d * MW;
        return [dono.x + (gx - dono.x) * 0.35, dono.y * 0.7, 1];
      }
      b = posicaoBase(p); return [b[0], b[1], 0];
    }

    function alvoConducao(p) {
      var d = dirTime(p.t), gx = d * MW;
      var vx = gx - p.x, vy = -p.y, vd = hyp(vx, vy) || 1;
      var tx = p.x + vx / vd * 8, ty = p.y + vy / vd * 8;
      var od = 1e9, o = null;
      for (var i = 0; i < jog.length; i++) {
        var q = jog[i]; if (q.t === p.t) continue;
        if ((q.x - p.x) * d < -1) continue;
        var dd = dist(p.x, p.y, q.x, q.y);
        if (dd < od) { od = dd; o = q; }
      }
      if (R4) {
        var atq = times[p.t].ataque, fora = (p.x * d) < MW - C.area - 1;
        // pelos lados: quem está aberto desce colado na linha até o fundo (pra cruzar); pelo meio: corta pra dentro
        if (atq === 'lados' && Math.abs(p.y) > H * 0.22 && fora) { tx = p.x + d * 8; ty = sinal(p.y) * Math.max(Math.abs(p.y), H * 0.36); }
        else if (atq === 'meio') ty = p.y * 0.6;
        // chutar de fora: na entrada da área ele para e arma o chute; só entra se tiver espaço de verdade
        if (times[p.t].finalizacao === 'de_longe' && fora && (p.x * d) > MW - C.area - 12 * escala && o && od < 6 && (o.x - p.x) * d > 0) { tx = p.x + d * 1.5; }
      }
      if (o && od < 5) ty -= sinal(o.y - p.y) * 4 * (1 - od / 5);
      return [clamp(tx, -MW + 1.5, MW - 1.5), clamp(ty, -MH + 1.5, MH - 1.5), 1];
    }

    // ----- ações com bola -----
    function chutarBola(tx, ty, vel, alto, alturaAlvo) {
      var dd = dist(bola.x, bola.y, tx, ty) || 1;
      bola.vx = (tx - bola.x) / dd * vel; bola.vy = (ty - bola.y) / dd * vel;
      var T = dd / vel;
      if (alturaAlvo !== undefined) bola.vz = clamp((alturaAlvo - Math.max(0, bola.z) + 0.5 * GRAV * T * T) / T, -6, 16);
      else bola.vz = alto ? clamp(0.5 * GRAV * T, 0, 14) : 0;
      if (bola.vz > 0 && bola.z <= 0) bola.z = 0.01;
    }

    // Chance de gol de um chute daqui (xG). Ideia do League-Soccer (Apache-2.0, gameplaytuning.hpp): só chuta
    // quando a chance passa de um mínimo (kMinShotXg = 0,14); abaixo disso conduz pra mais perto ou toca.
    // Fórmula própria: cai com a distância e cresce com o ângulo do gol visto do jogador; zagueiro na frente atrapalha.
    var XG_MIN = 0.14;
    function xgDe(x, y, t) {
      var d = dirTime(t), dx = Math.abs(d * MW - x) / escala, dy = Math.abs(y) / escala, gw = GW / escala / 2;
      var dd = Math.sqrt(dx * dx + dy * dy) || 0.1;
      var ang = Math.atan2(2 * gw * dx, dx * dx + dy * dy - gw * gw); if (ang < 0) ang += Math.PI;
      var xg = 0.75 * Math.exp(-dd / 9) * Math.pow(Math.max(ang, 0.02) / 0.64, 0.6);
      var na = 0, gx = d * MW;
      for (var i = 0; i < jog.length; i++) {
        var q = jog[i]; if (q.t === t || q.s === 0) continue;
        if ((q.x - x) * d <= 0 || (q.x - gx) * d > 0) continue;               // só quem está entre a bola e o gol
        if (distSeg(q.x, q.y, x, y, gx, clamp(y * 0.3, -GW / 2, GW / 2)) < 1.1) na++;
      }
      return clamp(xg * Math.pow(0.6, na), 0, 0.95);
    }
    // linhas do adversário (pra achar o passe entre linhas): a mais recuada de defesa e a do meio
    function linhasAdversario(t) {
      var d = dirTime(t), xs = [];
      for (var i = 0; i < jog.length; i++) { var q = jog[i]; if (q.t !== t && q.s !== 0 && !q.expulso) xs.push(q.x * d); }
      xs.sort(function (a, b) { return b - a; });
      var nDef = Math.max(2, Math.round(xs.length * 0.4));
      var defesa = xs.slice(0, nDef).reduce(function (a, b) { return a + b; }, 0) / nDef;
      var meio = xs.slice(nDef, nDef + Math.max(2, Math.round(xs.length * 0.4))).reduce(function (a, b) { return a + b; }, 0) / Math.max(1, Math.min(xs.length - nDef, Math.max(2, Math.round(xs.length * 0.4))));
      return { defesa: defesa, meio: meio };
    }

    function pressaoSobre(p) {
      var m = 99;
      for (var i = 0; i < jog.length; i++) { var q = jog[i]; if (q.t !== p.t) m = Math.min(m, dist(p.x, p.y, q.x, q.y)); }
      return m;
    }

    function melhorPasse(p, longo, cruzamento) {
      var d = dirTime(p.t), ment = times[p.t].mentalidade, melhor = -1, ms = -1e9;
      var pesoProg = ment === 'ofensivo' ? 0.14 : (ment === 'defensivo' ? 0.07 : 0.1);
      var est = times[p.t].estiloPasse, pesoDist = est === 'curto' ? 0.07 : (est === 'longo' ? -0.015 : 0.035);
      if (est === 'longo') pesoProg += 0.04;
      var lin = linhasAdversario(p.t), xgEu = xgDe(p.x, p.y, p.t), euNaArea = xgEu >= 0.2;
      for (var k = 0; k < jog.length; k++) {
        var m = jog[k]; if (m.t !== p.t || m === p || m.expulso) continue;
        var dd = dist(p.x, p.y, m.x, m.y);
        if (dd < 3.5 * escala || dd > (longo ? 65 : 32) * escala) continue;
        if (m.s === 0 && (p.s === 0 || cruzamento)) continue;
        var aberto = 99, marc = 99;
        for (var o = 0; o < jog.length; o++) {
          var q = jog[o]; if (q.t === p.t) continue;
          aberto = Math.min(aberto, distSeg(q.x, q.y, p.x, p.y, m.x, m.y));
          marc = Math.min(marc, dist(q.x, q.y, m.x, m.y));
        }
        var prog = (m.x - p.x) * d;
        var sc = prog * pesoProg + Math.min(aberto, 5) * 0.45 + Math.min(marc, 6) * 0.25 - dd * pesoDist + rng() * 0.9;
        if (aberto < 1.5) sc -= 2.0;
        if (m.s === 0) sc -= 2;
        // passe curto e apoiado (6 a 18 m) vale mais que o chutão, como num jogo de verdade
        if (!longo && dd > 6 * escala && dd < 18 * escala && aberto > 1.5) sc += est === 'longo' ? 0.3 : 0.9;
        // entre linhas: o companheiro está entre o meio e a defesa deles, livre e de frente pro gol
        var mx = m.x * d;
        if (mx > lin.meio + 2 * escala && mx < lin.defesa - 1 * escala && marc > 3 && aberto > 1.6) sc += 1.4;
        // dentro da área ele chuta; só toca se o colega tiver chance bem melhor (o passe pra empurrar pro gol)
        var xgM = xgDe(m.x, m.y, p.t);
        if (euNaArea) sc += xgM > xgEu * 1.6 + 0.08 && aberto > 1.4 ? 3 : -6;
        else if (xgM >= XG_MIN && marc > 2.5) sc += 1.2;
        if (cruzamento) {
          var naArea = (m.x * d) > MW - C.area && Math.abs(m.y) < C.area * 1.2;
          if (naArea) sc += 4;
        }
        if (R4 && !cruzamento) {
          var atq = times[p.t].ataque;
          if (atq === 'lados') { if (Math.abs(m.y) > H * 0.27) sc += 0.9; else if (mx > 0) sc -= 0.3; }
          else if (atq === 'meio') { if (Math.abs(m.y) < H * 0.2) sc += 0.8; else if (mx > 0) sc -= 0.4; }
          // inteligência: companheiro correndo pro espaço (de frente pro gol) vale mais que o parado
          var vm = (m.vx * d) > 2 && marc > 2.5 ? 0.4 : 0;
          sc += vm;
        }
        if (sc > ms) { ms = sc; melhor = k; }
      }
      return { idx: melhor, score: ms };
    }

    function passar(p, k, alto, alvo) {
      var a = J(p).atr, m = jog[k];
      var tx = alvo ? alvo[0] : m.x + m.vx * 0.5, ty = alvo ? alvo[1] : m.y + m.vy * 0.5;
      var dd = dist(p.x, p.y, tx, ty) || 1;
      var erro = (1 - a.passe / 100) * 0.16 * dd * (rng() * 2 - 1) * (alto || dd > 33 * escala ? 1.7 : 1); // lançamento erra mais
      var nx = -(ty - p.y) / dd, ny = (tx - p.x) / dd;
      tx = clamp(tx + nx * erro, -MW - 3, MW + 3); ty = clamp(ty + ny * erro, -MH - 3, MH + 3);
      // bola pro ponta colado na linha: às vezes sai forte demais e vai pra lateral
      if (!alvo && Math.abs(ty) > MH - 5 * escala && rng() < (1 - a.passe / 100) * 0.9) ty = sinal(ty) * (MH + 2 + rng() * 4);
      dd = dist(p.x, p.y, tx, ty);
      var aberto = 99;
      for (var o = 0; o < jog.length; o++) { var q = jog[o]; if (q.t !== p.t) aberto = Math.min(aberto, distSeg(q.x, q.y, p.x, p.y, tx, ty)); }
      var lancar = alto || dd > 33 * escala || (aberto < 0.8 && dd > 16 * escala);
      var vel = lancar ? clamp(dd * 0.5 + 7, 10, 21) : clamp(Math.sqrt(81 + 4.4 * dd), 9, 22);
      var cruz = !!st.cruzando;
      // impedimento (regra 11): na hora do passe, o companheiro está no campo de ataque, à frente da bola e do penúltimo
      // defensor. Só é marcado se ele mesmo participar do lance (pegar ou cabecear a bola). Tiro de meta, escanteio e lateral não têm.
      var dAt = dirTime(p.t), impedido = false;
      if (!st.semImpedimento && m.x * dAt > 0 && m.x * dAt > p.x * dAt + 0.5) {
        var gapImp = m.x * dAt - linhaImpedimento(p.t);
        if (gapImp > 0.35) impedido = true;
        // atacante colado na linha que sai na hora errada (o passe demorou um tico): às vezes fica impedido
        // (regras 3: só marca quem estava mesmo à frente, que o tira-teima mostra a linha)
        else if (!R3 && gapImp > -3 && (J(m).pos === 'ATA' || alvo) && rng() < 0.5) impedido = true;
      }
      st.semImpedimento = false;
      st.dono = -1; p.cd = 0.45; st.ultimoToque = p.t;
      st.passe = { de: p.i, para: k, t: p.t, cruz: cruz, impedido: impedido, k: st.tick, linha: r2(linhaImpedimento(p.t) * dAt) };
      var dp = dadosJog(p.i); dp.outro = J(m).nome; dp.para = k; dp.longo = lancar && !cruz; dp.cruzamento = cruz; dp.cabeca = !!st.deCabeca; dp.profundidade = !!alvo; evento('passe', dp);
      stats[p.t].passes++;
      // cruzamento chega na altura da cabeça (1,7 m) pra cabeçada; o resto como antes
      if (cruz) chutarBola(tx, ty, clamp(dd * 0.45 + 10, 15, 24), false, 1.7);
      else chutarBola(tx, ty, vel, lancar);
    }

    function chutar(p, pressao, penalti, modo) {
      var a = J(p).atr, d = dirTime(p.t), gx = d * MW;
      var dg = dist(p.x, p.y, gx, 0) / escala;
      var gk = jog[idxGoleiro(1 - p.t)], ag = J(gk).atr;
      var res, y, cabeca = modo === 'cabeca', falta = modo === 'falta';
      var pNoAlvo = penalti ? 0.86 : clamp(0.06 + a.chute / 150 - dg / 80 - (pressao < 2 ? 0.08 : 0), 0.1, 0.8);
      // regras 4: cara a cara (perto, ninguém em volta e ninguém entre ele e o gol além do goleiro): quase sempre vai no gol,
      // e o goleiro segura bem menos. Antes ele chutava pra fora quase todo jogo, o que não acontece no profissional.
      var caraACara = false;
      if (R4 && !penalti && !cabeca && !falta && dg < 17 && pressao > 3.2) {
        caraACara = true;
        for (var qc = 0; qc < jog.length && caraACara; qc++) {
          var dq = jog[qc]; if (dq.t === p.t || dq.s === 0 || dq.expulso) continue;
          if ((dq.x - p.x) * d > 0 && distSeg(dq.x, dq.y, p.x, p.y, gx, 0) < 1.6) caraACara = false;
        }
        if (caraACara) { pNoAlvo = clamp(0.62 + a.chute / 320 - dg / 160, 0.6, 0.9); stats[p.t].caraACara = (stats[p.t].caraACara || 0) + 1; }
      }
      // regras 4: zagueiro em cima (menos de 1,2 m) atrapalha o chute
      if (R4 && !penalti && !falta && !caraACara && pressao < 1.2) pNoAlvo = clamp(pNoAlvo - 0.06, 0.08, 0.8);
      if (cabeca) pNoAlvo = clamp(0.1 + a.chute / 190 - dg / 45 - (pressao < 1.2 ? 0.06 : 0), 0.12, 0.62);
      if (falta) {
        pNoAlvo = clamp(0.12 + a.chute / 175 - dg / 95, 0.15, 0.6);
        // a barreira (a 9,15 m) segura umas 2 de cada 10
        if (st.barreira && st.barreira.length && rng() < 0.2) {
          var bq = jog[st.barreira[Math.floor(rng() * st.barreira.length)]];
          stats[p.t].chutes++; evento('bloqueio', dadosJog(bq.i));
          st.dono = -1; p.cd = 0.6; st.ultimoToque = bq.t; st.passe = null; st.chute = null; st.barreira = null;
          bola.x = bq.x - d * 0.4; bola.y = bq.y; bola.z = 1.2; bola.vx = -d * (4 + rng() * 5); bola.vy = (rng() - 0.5) * 9; bola.vz = 2;
          return;
        }
        st.barreira = null;
      }
      stats[p.t].chutes++;
      if (rng() < pNoAlvo) {
        stats[p.t].noAlvo++;
        var pDef = penalti ? clamp(0.12 + ag.goleiro / 500, 0.1, 0.35)
                           : clamp(0.54 + ag.goleiro / 160 + dg / 100 - a.chute / 220, 0.3, 0.93);
        if (!penalti) pDef = 1 - (1 - pDef) * ritmoGol * (R4 ? 1.4 : R3 ? 1.12 : R2 ? 1.25 : 1); // regras 2: sem o gol contra falso do goleiro, o chute certo entra um pouco mais (placar continua de futebol)
        if (cabeca) pDef = clamp(pDef + 0.04, 0, 0.95);
        if (caraACara) pDef = clamp(0.3 + ag.goleiro / 360 + dg / 150 - a.chute / 420, 0.26, 0.6); // no cara a cara o goleiro só fecha o ângulo
        res = rng() < pDef ? (rng() < 0.3 && !penalti ? 'espalmada' : 'defesa') : 'gol';
        y = (rng() * 2 - 1) * (GW / 2 - 0.35);
      } else {
        res = rng() < 0.12 ? 'trave' : 'fora';
        var lado = rng() < 0.5 ? -1 : 1;
        y = res === 'trave' ? lado * GW / 2 : lado * (GW / 2 + 0.6 + rng() * 4 * escala);
      }
      var z = res === 'fora' && rng() < 0.4 ? C.alturaGol + 0.3 + rng() * 2 : rng() * (C.alturaGol - 0.3);
      if (falta && res !== 'fora') z = 0.9 + rng() * (C.alturaGol - 1.2); // por cima da barreira
      if (cabeca && res !== 'fora') z = rng() * 1.6;                      // cabeçada vai pro chão ou meia altura
      st.dono = -1; p.cd = 0.6; st.ultimoToque = p.t; st.passe = null;
      st.chute = { i: p.i, t: p.t, d: d, res: res, y: y };
      if (!cabeca) { bola.x = p.x + p.fx * 0.5; bola.y = p.y + p.fy * 0.5; }
      var vChute = cabeca ? 13 + a.chute / 20 : (falta ? 22 + a.chute / 14 : 20 + a.chute / 10);
      chutarBola(gx + d * 0.4, y, vChute, false, z);
      // o goleiro lê o chute, espera um tico (reação) e mergulha pra chegar junto com a bola no ponto onde ela vai
      // regras 3: no gol o goleiro também pula, mas chega atrasado (a bola passa por ele, não aparece dentro do gol)
      if (R3 && res === 'gol' && !penalti) {
        var tVg = dist(bola.x, bola.y, gx, y) / vChute, reG = Math.min(0.3, tVg * 0.45) + 0.12, sg = y - gk.y;
        if (Math.abs(sg) > 0.6) gk.mergulho = { y: clamp(gk.y + sg * 0.75, -GW / 2, GW / 2), x: gx - d * 0.5, t: 0, reacao: reG, voo: Math.max(0.25, tVg - reG + 0.25), y0: gk.y, x0: gk.x,
                                                lado: Math.abs(sg) > 0.9 ? sinal(sg) : 0, alto: z > 1.6 };
      }
      if (res === 'defesa' || res === 'espalmada') {
        var tVoo = dist(bola.x, bola.y, gx, y) / vChute, reacao = Math.min(0.25, tVoo * 0.3);
        var salto = y - gk.y;
        gk.mergulho = { y: clamp(y, -GW / 2 - 0.3, GW / 2 + 0.3), x: gx - d * 0.5, t: 0, reacao: reacao, voo: Math.max(0.2, tVoo - reacao), y0: gk.y, x0: gk.x,
                        lado: Math.abs(salto) > 0.9 ? sinal(salto) : 0, alto: z > 1.6 };
      }
    }

    // passe em profundidade: bola no espaço, nas costas da zaga, pro atacante que corre na linha do impedimento
    function passeEmProfundidade(p) {
      var d = dirTime(p.t), lim = linhaImpedimento(p.t), melhor = -1, ms = -1e9, alvoM = null;
      for (var k = 0; k < jog.length; k++) {
        var m = jog[k]; if (m.t !== p.t || m === p || m.expulso || m.s === 0) continue;
        var pos = J(m).pos; if (pos !== 'ATA' && pos !== 'MEI' && pos !== 'LAT') continue;
        var gap = lim - m.x * d; if (gap < -3 || gap > 7 || m.x * d < p.x * d + 3) continue;
        var ax = Math.min(lim + 8 * escala, MW - 3) * d, ay = clamp(m.y * 0.8, -MH + 2, MH - 2);
        var aberto = 99;
        for (var o = 0; o < jog.length; o++) { var q = jog[o]; if (q.t !== p.t && !q.expulso && q.s !== 0) aberto = Math.min(aberto, distSeg(q.x, q.y, p.x, p.y, ax, ay)); }
        if (aberto < 1.3) continue;
        var sc = rng() + aberto * 0.1 - Math.abs(gap) * 0.08;
        if (sc > ms) { ms = sc; melhor = k; alvoM = [ax, ay]; }
      }
      if (melhor < 0) return false;
      passar(p, melhor, dist(p.x, p.y, alvoM[0], alvoM[1]) > 30 * escala, alvoM);
      return true;
    }
    function decidirComBola(p) {
      p.dec -= DT;
      if (p.dec > 0) return;
      p.dec = 0.35 + rng() * 0.5;
      var a = J(p).atr, d = dirTime(p.t), ment = times[p.t].mentalidade;
      var gx = d * MW, dg = dist(p.x, p.y, gx, 0);
      var pressao = pressaoSobre(p);
      if (p.s === 0) {
        // goleiro: sai jogando curto quando tem zagueiro livre (saída de bola); senão lança
        var mcurto = melhorPasse(p, false, false);
        var estG = times[p.t].estiloPasse, chanceCurto = estG === 'curto' ? 0.9 : estG === 'longo' ? 0.2 : 0.6;
        if (mcurto.idx >= 0 && mcurto.score > (estG === 'curto' ? 1.2 : 2.2) && dist(p.x, p.y, jog[mcurto.idx].x, jog[mcurto.idx].y) < 25 * escala && rng() < chanceCurto) { passar(p, mcurto.idx, false); return; }
        var mg = melhorPasse(p, true, false);
        if (mg.idx >= 0) passar(p, mg.idx, true);
        return;
      }
      if (p.cruzar) {
        p.cruzar = false;
        var mc = melhorPasse(p, true, true);
        if (mc.idx >= 0) { st.cruzando = true; passar(p, mc.idx, true); st.cruzando = false; return; }
      }
      var dCr = dirTime(p.t);
      var chCruz = !R4 ? 0.4 : (times[p.t].ataque === 'lados' ? 0.62 : times[p.t].ataque === 'meio' ? 0.2 : 0.4);
      if (p.s !== 0 && Math.abs(p.y) > MH * 0.48 && p.x * dCr > MW - C.area * 1.8 && p.x * dCr < MW - 1 && rng() < chCruz) {
        var mcx = melhorPasse(p, true, true);
        if (mcx.idx >= 0) {
          var alc = jog[mcx.idx];
          if (alc.x * dCr > MW - C.area && Math.abs(alc.y) < C.area * 1.2) { st.cruzando = true; passar(p, mcx.idx, true); st.cruzando = false; return; }
        }
      }
      var jp = J(p), apetite = Hab.vontadeDeChutar(jp), alcance = Hab.alcanceDoChute(jp);
      var xg = xgDe(p.x, p.y, p.t) * (0.8 + a.chute / 250) * (pressao < 1.5 ? 0.8 : 1);
      // finalização: 'trabalhada' só chuta em chance boa (troca mais passe), 'de_longe' arrisca mais e de mais longe
      var fin = times[p.t].finalizacao, kFin = fin === 'trabalhada' ? 1.35 : (fin === 'de_longe' ? 0.72 : 1);
      if (fin === 'de_longe') alcance += 4;
      var minimo = XG_MIN * (ment === 'ofensivo' ? 0.8 : (ment === 'defensivo' ? 1.2 : 1)) / (1 + (apetite - 1) * 0.5) * kFin;
      var mp = null;
      if (R4 && p.s !== 0) {
        var foraArea = (p.x * d) < MW - C.area || Math.abs(p.y) > C.area * 1.25, xgBruto = xgDe(p.x, p.y, p.t);
        // arriscar de fora: da entrada da área (até uns 28 m), com linha de chute, ele bate; entra na área só às vezes
        if (fin === 'de_longe' && foraArea && dg < (27 + alcance) * escala && xgBruto > 0.018 && pressao > 1.3 && rng() < 0.42 * apetite * clamp(ritmoChute * 1.4, 0.35, 1)) { chutar(p, pressao, false); return; }
        // normal: de fora só quando sobra espaço e o chute tem linha (o meia que arrisca da entrada da área)
        else if (fin === 'normal' && foraArea && dg < (23 + alcance) * escala && xgBruto > 0.028 && pressao > 2 && (a.chute > 62 || alcance > 0) && rng() < 0.17 * apetite * clamp(ritmoChute * 1.4, 0.35, 1)) { chutar(p, pressao, false); return; }
        // trabalhar: de fora da área só chuta com chance muito boa
        if (fin === 'trabalhada' && foraArea && xg < minimo * 1.5) minimo = 9;
      }
      if (xg >= minimo) {
        // boa chance: chuta. Só rola pro lado se o colega estiver bem melhor (o passe pra empurrar pro gol)
        mp = melhorPasse(p, false, false);
        var rolar = mp.idx >= 0 && mp.score > 4 && rng() < 0.6;
        if (!rolar && rng() < clamp((0.3 + xg * 1.6) * apetite, 0.3, 0.95) * ritmoChute + 0.05) { chutar(p, pressao, false); return; }
        if (rolar) { passar(p, mp.idx, false); return; }
      } else if (fin !== 'trabalhada' && !(R4 && fin === 'de_longe') && dg < C.area * 2.2 + alcance * escala && (a.chute > 70 || alcance >= 5) && pressao > (R3 ? 2.2 : 2.5) && rng() < (R3 ? 0.045 : 0.03) * ritmoChute * apetite * (1 + alcance / 6) * (fin === 'de_longe' ? 2.2 : 1)) { chutar(p, pressao, false); return; } // chute de fora, de vez em quando (mais pra quem tem carta de chute de longe)
      if (p.s !== 0 && p.x * dirTime(p.t) > -MW * 0.25 && rng() < 0.3 * (1 + (a.passe - 65) / 60) && passeEmProfundidade(p)) return;
      var estilo = times[p.t].estiloPasse;
      if ((estilo === 'longo' && rng() < 0.34 * Hab.gostoDePasse(jp, 'alto')) || (estilo !== 'longo' && Hab.tem(jp, 'lancador') && rng() < 0.12)) {
        var ml = melhorPasse(p, true, false);
        if (ml.idx >= 0 && ml.score > 0.5) { passar(p, ml.idx, dist(p.x, p.y, jog[ml.idx].x, jog[ml.idx].y) > 26 * escala); return; }
      }
      if (!mp) mp = melhorPasse(p, false, false);
      // drible: com marcador em cima, quem tem drible bom parte pra cima em vez de recuar a bola
      var frente = (p.x * d) > -MW * 0.2, tenta = (a.drible - 55) / 30 + rng() * 1.1 + (ment === 'ofensivo' ? 0.25 : 0) + (frente ? 0.35 : -0.4);
      tenta += (Hab.vontadeDeDriblar(jp) - 1) * 1.2; // carta Zigue-zague, Bala, Infiltração (League-Soccer: GetDribbleDrive)
      // finta com o marcador vindo na frente, entre 1 e 4,5 m: chance do League-Soccer (12%, ou 35% pro Driblador) a cada decisão
      if (!(p.semDrible > 0) && p.s !== 0) {
        var mf = marcadorNaFrente(p);
        if (mf) {
          var fin = Hab.escolherFinta(jp, { distancia: mf.d, angulo: 0, virando: !frente || Math.abs(p.y) > MH - 6 }, rng(), rng());
          if (fin) { iniciarDrible(p, fin, mf.q, mf.d); return; }
        }
      }
      if (pressao < 2.2 && !(p.semDrible > 0) && tenta > 1.7 && (mp.idx < 0 || mp.score < tenta + 0.8)) { iniciarDrible(p); return; }
      var drible = (pressao > 3 ? 1.6 : 0.2) + (a.drible - 60) / 35 + rng() * 1.0 + (ment === 'ofensivo' ? 0.3 : 0);
      if (mp.idx >= 0 && mp.score > drible) passar(p, mp.idx, false);
    }
    // Drible no um contra um. Qual finta sai, se sai, e se ele se enrola: regras do League-Soccer (Apache-2.0,
    // playerskills.cpp PickFeint e FeintFumbled, ver habilidades.js). Só faz a finta quem tem a carta dela;
    // caneta, ginga e finta de chute só o Driblador arrisca. Sem finta, é o corte ou a arrancada simples.
    // Lá a chance de finta (12%, ou 35% do Driblador) é testada a cada instante perto do marcador; aqui ela só é
    // testada quando ele já decidiu partir pra cima, por isso a chance é maior.
    var CHANCE_FINTA = 0.6, CHANCE_FINTA_DRIBLADOR = 0.95;
    var TEMPO_FINTA = { 'corte': 0.7, 'arrancada': 0.8, 'finta-chute': 0.65, 'giro-cruyff': 0.8, 'chapeu': 0.9, 'pedalada': 0.8,
                        'caneta': 0.65, 'toque-duplo': 0.6, 'ginga': 0.6, 'rabona': 0.75, 'roleta': 0.85, 'corte-cruzado': 0.7,
                        'pisada': 0.75, 'elastico': 0.6 };
    function marcadorNaFrente(p) {
      var d = dirTime(p.t), m = null, md = 1e9;
      for (var i = 0; i < jog.length; i++) { var q = jog[i]; if (q.t === p.t || (q.x - p.x) * d < 0) continue; var dd = dist(p.x, p.y, q.x, q.y); if (dd < md) { md = dd; m = q; } }
      return m && md <= 4.5 ? { q: m, d: md } : null;
    }
    function iniciarDrible(p, fintaPronta, oPronto, odPronto) {
      // o marcador do um contra um é o mais perto NA FRENTE (até 4,5 m, como no League-Soccer); sem ninguém na frente,
      // é o mais perto em volta (até 2,6 m) e aí só cabe o corte ou a arrancada
      var d = dirTime(p.t), jp = J(p), a = jp.atr;
      var od = 1e9, o = null, odF = 1e9, oF = null;
      for (var i = 0; i < jog.length; i++) {
        var q = jog[i]; if (q.t === p.t) continue; var dd = dist(p.x, p.y, q.x, q.y);
        if (dd < od) { od = dd; o = q; }
        if ((q.x - p.x) * d >= 0 && dd < odF) { odF = dd; oF = q; }
      }
      if (oF && odF <= 4.5) { o = oF; od = odF; }
      if (oPronto) { o = oPronto; od = odPronto; oF = oPronto; }
      if (!o || (o !== oF && od > 2.6)) return;
      p.semDrible = 10; // não emenda um drible no outro
      var lado = Math.abs(p.y) > MH - 4 ? -sinal(p.y) : (rng() < 0.5 ? -1 : 1);
      // marcador na frente (até 90 graus de pra onde ele vai) ou atrás; mudando de direção quando está de costas pro ataque ou espremido na lateral
      var naFrente = (o.x - p.x) * d >= 0, frente = (p.x * d) > -MW * 0.2;
      var virando = !frente || Math.abs(p.y) > MH - 6 || rng() < 0.3;
      var sorte = rng(), escolha = rng();
      var finta = fintaPronta || Hab.escolherFinta(jp, { distancia: od, angulo: naFrente ? 0 : Math.PI, virando: virando }, sorte, escolha,
                                    { chance: CHANCE_FINTA, chanceDriblador: CHANCE_FINTA_DRIBLADOR });
      var tipo = finta;
      if (!tipo) tipo = rng() < 0.3 + (a.vel - 60) / 80 + (Hab.tem(jp, 'bala') ? 0.25 : 0) ? 'arrancada' : 'corte';
      var falhou = finta ? Hab.fintaFalhou(a.drible / 100, a.drible / 100, rng()) : false;
      var virada = !!(finta && Hab.FINTAS[finta] && Hab.FINTAS[finta].virada);
      var tempo = TEMPO_FINTA[tipo] || 0.7;
      // finta bem feita engana o marcador (risco menor); o corte simples é o de sempre
      var risco = finta ? 0.75 : (tipo === 'arrancada' ? 1.0 : 0.9);
      p.drib = { o: o.i, t: tempo, t0: tempo, lado: lado, tipo: tipo, risco: risco, falhou: falhou, virada: virada, finta: !!finta };
      p.dec = 0.8;
    }
    // cosseno e seno por série (só soma e multiplicação: dá o mesmo número em qualquer navegador)
    function cosSerie(x) { var x2 = x * x; return 1 - x2 / 2 + x2 * x2 / 24 - x2 * x2 * x2 / 720 + x2 * x2 * x2 * x2 / 40320; }
    function senSerie(x) { var x2 = x * x; return x * (1 - x2 / 6 + x2 * x2 / 120 - x2 * x2 * x2 / 5040 + x2 * x2 * x2 * x2 / 362880); }
    // finta que deu errado: a bola escapa num toque comprido e torto (League-Soccer FumbleTouch: gira até 0,35 pi e x1,6)
    function fintaErrada(i) {
      var p = jog[i], d = dirTime(p.t), amostra = rng() * 2 - 1, ang = amostra * 0.35 * Math.PI;
      var fx = p.fx || d, fy = p.fy || 0, c = cosSerie(ang), sn = senSerie(ang), v = 4.5 * 1.6;
      var rx = fx * c - fy * sn, ry = fx * sn + fy * c;
      var de = dadosJog(i); de.outro = J(jog[p.drib.o]).nome; de.tipoDrible = p.drib.tipo; evento('finta_errada', de);
      stats[p.t].fintasErradas = (stats[p.t].fintasErradas || 0) + 1;
      p.drib = null; p.cd = 0.6; p.dec = 0.3;
      st.dono = -1; st.ultimoToque = p.t; st.passe = null;
      bola.vx = rx * v; bola.vy = ry * v; bola.vz = 0; bola.z = 0;
    }

    // ----- disputas e domínio -----
    function naPropriaArea(p, x, y) {
      var d = dirTime(p.t);
      return (x * -d) > MW - C.area && Math.abs(y) < C.area * 1.25;
    }
    function ganharBola(i) {
      var p = jog[i];
      if (st.passe && st.passe.impedido && st.passe.para === i && st.passe.t === p.t) { marcarImpedimento(i); return; }
      if (p.s === 0 && st.passe && st.passe.cruz && st.passe.t !== p.t) { evento('goleiro_cruzamento', dadosJog(i)); st.passe = null; }
      if (st.chute) {
        if (st.chute.t !== p.t) evento('bloqueio', dadosJog(i));
        st.chute = null;
      } else if (st.passe) {
        if (st.passe.t === p.t) { stats[p.t].passesCertos++; if (st.passe.de !== i) st.assist = { de: st.passe.de, t: p.t, tick: st.tick }; }
        else {
          evento('interceptacao', dadosJog(i));
          // nem todo corte vira posse: às vezes a bola só desvia, e perto da lateral costuma ir pra fora
          if (p.s !== 0 && rng() < 0.3) {
            var ladoD = Math.abs(bola.y) > MH - 14 * escala ? sinal(bola.y) : (rng() < 0.5 ? -1 : 1);
            st.passe = null; st.dono = -1; st.ultimoToque = p.t; p.cd = 0.45;
            bola.vx = bola.vx * 0.3 + (rng() - 0.5) * 4; bola.vy = ladoD * (5 + rng() * 6); bola.vz = 0; bola.z = 0;
            return;
          }
        }
      }
      st.passe = null;
      st.dono = i; st.ultimoToque = p.t; p.dec = 0.2 + rng() * 0.3;
    }
    function marcarImpedimento(i) {
      var p = jog[i];
      stats[p.t].impedimentos++;
      var k = p.x >= 0 ? 0 : 1; st.bandeira[k] = 1; st.bandeiraT[k] = 3;
      evento('impedimento', dadosJog(i));
      // pro tira-teima: onde estava a linha e em que quadro saiu o passe (só informação, não muda o jogo)
      var evI = eventos[eventos.length - 1]; if (st.passe && st.passe.k !== undefined) { evI.linhaX = st.passe.linha; evI.kPasse = st.passe.k; evI.de = st.passe.de; }
      iniciarReinicio('falta', 1 - p.t, clamp(p.x, -MW + 1, MW - 1), clamp(p.y, -MH + 1, MH - 1), 2.2, -1);
      st.reinicio.indireta = true;
    }
    // bola na altura da cabeça: o goleiro sai do gol e pega, ou quem chega primeiro sobe e cabeceia
    // (no ataque é finalização, na defesa é corte, no meio é escorada pro companheiro)
    function checarCabeceio() {
      if (st.cabeceioCd > 0) return false;
      var gkI = -1, cands = [];
      for (var i = 0; i < jog.length; i++) {
        var p = jog[i]; if (p.cd > 0 || p.expulso) continue;
        var dd = dist(p.x, p.y, bola.x, bola.y);
        if (p.s === 0 && naPropriaArea(p, bola.x, bola.y)) { if (dd < 2.0 && bola.z < 2.7) gkI = i; continue; }
        if (dd < 1.25) cands.push(i);
      }
      if (gkI >= 0 && (!cands.length || rng() < 0.65)) { ganharBola(gkI); return true; }
      if (!cands.length) return false;
      var atkT = st.passe ? st.passe.t : st.ultimoToque, melhor = -1, ms = -1e9;
      for (var c = 0; c < cands.length; c++) {
        var q0 = jog[cands[c]], a0 = J(q0).atr, d0 = dist(q0.x, q0.y, bola.x, bola.y);
        var forca = q0.t === atkT ? (a0.chute * 0.5 + a0.vel * 0.2 + a0.drible * 0.3) : (a0.defesa * 0.75 + a0.vel * 0.25);
        var sc = forca / 100 + (1.25 - d0) * 0.6 + rng() * 0.7 + (q0.t !== atkT ? 0.12 : 0);
        if (sc > ms) { ms = sc; melhor = cands[c]; }
      }
      if (rng() < 0.18) { st.cabeceioCd = 0.25; return false; } // a bola passou por todo mundo
      var q = jog[melhor], d = dirTime(q.t);
      st.cabeceioCd = 0.5; st.cabeceioIdx = melhor; st.cabeceioT = 0.6; stats[q.t].cabeceios++;
      if (st.passe && st.passe.impedido && st.passe.para === melhor && st.passe.t === q.t) { marcarImpedimento(melhor); return true; }
      var noAtaque = q.t === atkT && (q.x * d) > MW - C.area * 1.15 && Math.abs(q.y) < C.area * 1.3;
      if (st.passe && st.passe.t === q.t) stats[q.t].passesCertos++;
      st.passe = null;
      if (noAtaque) { evento('cabeceio', dadosJog(melhor)); chutar(q, pressaoSobre(q), false, 'cabeca'); return true; }
      if (q.t !== atkT || (q.x * d) < 0) {
        var dc = dadosJog(melhor); dc.corte = true; evento('cabeceio', dc);
        st.dono = -1; st.ultimoToque = q.t; q.cd = 0.5;
        if (rng() < 0.3) chutarBola(q.x + d * (6 + rng() * 10) * escala, sinal(q.y || (rng() - 0.5)) * (MH + 4), 14 + rng() * 4, true); // isola pra lateral
        else chutarBola(q.x + d * (14 + rng() * 10) * escala, clamp(q.y * 1.2 + (rng() - 0.5) * 16 * escala, -MH + 1, MH - 1), 15 + rng() * 5, true);
        return true;
      }
      var mp = melhorPasse(q, false, false);
      st.ultimoToque = q.t;
      if (mp.idx >= 0 && dist(q.x, q.y, jog[mp.idx].x, jog[mp.idx].y) < 22 * escala) { st.deCabeca = true; passar(q, mp.idx, false); st.deCabeca = false; }
      else { st.dono = -1; q.cd = 0.4; chutarBola(q.x + d * 8 * escala, q.y, 9, false); }
      return true;
    }
    function checarControle() {
      if (st.dono >= 0) return;
      if (bola.z > 1.15 && bola.z < 2.75 && !st.chute && checarCabeceio()) return;
      var melhor = -1, md = 1e9;
      for (var i = 0; i < jog.length; i++) {
        var p = jog[i]; if (p.cd > 0 || p.expulso) continue;
        var gk = p.s === 0 && naPropriaArea(p, bola.x, bola.y);
        if (gk && st.chute) continue; // o goleiro é resolvido na linha do gol
        if (st.chute && p.t === st.chute.t) continue;
        var alcance = gk ? 2.0 : 1.1, altMax = gk ? 2.6 : (st.chute ? 1.9 : 1.15); // acima disso é cabeçada
        if (bola.z > altMax) continue;
        var dd = dist(p.x, p.y, bola.x, bola.y);
        if (dd < alcance && dd < md) { md = dd; melhor = i; }
      }
      if (melhor < 0) return;
      var q = jog[melhor], a = J(q).atr, v = hyp(bola.vx, bola.vy);
      var gkq = q.s === 0 && naPropriaArea(q, bola.x, bola.y);
      var habil = gkq ? a.goleiro : (q.t === st.ultimoToque ? (a.passe + a.drible) / 2 : a.defesa);
      var base = v < 7 ? 0.9 : (v < 14 ? 0.6 : 0.35);
      if (st.passe && st.passe.t !== q.t) base *= 0.55 + Hab.bonusInterceptacao(J(q));
      if (st.chute) base = 0.22;
      if (rng() < clamp(base * (0.55 + habil / 200), 0.05, 0.98)) ganharBola(melhor);
      else { q.cd = 0.3; if (v > 4) { bola.vx *= 0.7; bola.vy *= 0.7; } }
    }
    // cartões (regra 12): impedir chance clara de gol é vermelho (dentro da área, tentando a bola, vira amarelo);
    // parar contra-ataque é amarelo; entrada violenta, rara, é vermelho direto. Dois amarelos, expulso.
    function aplicarCartao(o, c, naArea) {
      var dC = dirTime(c.t), cor = null;
      var claro = (c.x * dC) > MW * 0.3 && Math.abs(c.y) < C.area * 1.4;
      if (claro) for (var i = 0; i < jog.length; i++) { var q = jog[i]; if (q.t !== o.t || q.s === 0 || q.expulso || q === o) continue; if (q.x * dC > c.x * dC) { claro = false; break; } }
      var r = rng();
      if (claro && dist(c.x, c.y, dC * MW, 0) > 32 * escala) claro = false;
      if (claro) cor = naArea ? (r < 0.08 ? 'vermelho' : 'amarelo') : (r < 0.4 ? 'vermelho' : 'amarelo');
      else {
        var tatica = hyp(c.vx, c.vy) > 4.5 && c.vx * dC > 2.5;
        if (r < 0.004) cor = 'vermelho';
        else if (r < 0.14 + (tatica ? 0.25 : 0) + (naArea ? 0.1 : 0)) cor = 'amarelo';
      }
      if (cor === 'amarelo' && st.amarelos[J(o).id] && rng() < 0.5) cor = null; // juiz pensa duas vezes antes do segundo amarelo
      if (cor) darCartao(o, cor);
    }
    function darCartao(o, cor) {
      var j = J(o), segundo = false;
      if (o.s === 0) { if (st.amarelos[j.id]) return; cor = 'amarelo'; } // goleiro: no máximo um amarelo (não tem goleiro reserva no simulador)
      if (cor === 'amarelo') { st.amarelos[j.id] = (st.amarelos[j.id] || 0) + 1; if (st.amarelos[j.id] >= 2) { cor = 'vermelho'; segundo = true; } }
      var dd = dadosJog(o.i); dd.cor = cor; dd.segundo = segundo;
      evento('cartao', dd);
      if (cor === 'amarelo' || segundo) stats[o.t].amarelos++;
      if (cor === 'vermelho') { stats[o.t].vermelhos++; expulsar(o); }
      st.cartaoMostrado = cor === 'vermelho' ? 2 : 1; st.cartaoT = 3; st.ultimoCartao = o.i;
    }
    function expulsar(o) {
      o.expulso = true; o.cd = 1e9; o.drib = null; o.mergulho = null;
      if (st.dono === o.i) st.dono = -1;
      st.trocasPendentes = st.trocasPendentes.filter(function (x) { return !(x.tm === o.t && x.sai === o.s); });
    }
    // jogador que ficou no chão: atendimento; às vezes não dá pra continuar e o treinador troca
    function machucou(i) {
      var p = jog[i], T = times[p.t];
      evento('lesao', dadosJog(i));
      p.folego = Math.max(0, p.folego - 12);
      if (rng() < 0.3 && T.subs + st.trocasPendentes.filter(function (x) { return x.tm === p.t; }).length < 5) {
        var r = reservaPara(p);
        if (r) st.trocasPendentes.push({ tm: p.t, sai: p.s, entraId: r.id, desde: st.tick });
      }
    }
    function reservaPara(p) {
      var T = times[p.t], pos = T.slots[p.s][0], usados = st.trocasPendentes.map(function (x) { return x.entraId; });
      var livres = T.reservas.filter(function (r) { return usados.indexOf(r.id) < 0 && r.pos !== 'GOL'; });
      return livres.filter(function (r) { return r.pos === pos; })[0] || livres.filter(function (r) { return COMPAT[pos].indexOf(r.pos) >= 0; })[0] || livres[0] || null;
    }
    function noCampo(tm, id) {
      if (!id) return -1;
      for (var k = 0; k < n; k++) { var q = jog[tm * n + k]; if (!q.expulso && String(J(q).id) === id) return q.i; }
      return -1;
    }
    function melhorDoTime(tm, atr) {
      var m = -1, mv = -1;
      for (var k = 1; k < n; k++) { var q = jog[tm * n + k]; if (q.expulso) continue; var v = J(q).atr[atr]; if (v > mv) { mv = v; m = q.i; } }
      return m;
    }
    // barreira: 4 defensores (2 no fut7, 1 no futsal) a 9,15 m, entre a bola e o gol
    function montarBarreira(r) {
      var tm = 1 - r.time, tam = n === 11 ? 4 : (n === 7 ? 2 : 1), gx = dirTime(r.time) * MW;
      var ux = gx - r.x, uy = -r.y, ud = hyp(ux, uy) || 1; ux /= ud; uy /= ud;
      r.bar = { x: r.x + ux * 9.15 * escala, y: r.y + uy * 9.15 * escala, px: -uy, py: ux };
      var lista = [];
      for (var k = 1; k < n; k++) { var q = jog[tm * n + k]; if (!q.expulso) lista.push(q); }
      lista.sort(function (a, b) { return dist(a.x, a.y, r.bar.x, r.bar.y) - dist(b.x, b.y, r.bar.x, r.bar.y) || a.i - b.i; });
      r.barreira = lista.slice(0, tam).map(function (q) { return q.i; });
      st.barreira = r.barreira.slice();
    }
    function cometerFalta(o, i, c) {
      c.drib = null;
      stats[o.t].faltas++; st.faltasJog[J(o).id] = (st.faltasJog[J(o).id] || 0) + 1;
      var naArea = naPropriaArea(o, c.x, c.y), d = dirTime(c.t), idxC = st.dono;
      // lei da vantagem: falta no campo de ataque com o time ainda com a bola, o juiz manda seguir (e o cartão vem igual)
      if (!naArea && c.x * d > -MW * 0.1 && rng() < 0.22) {
        evento('vantagem', { time: c.t, outro: J(c).nome });
        o.cd = 0.9; aplicarCartao(o, c, false);
        return false;
      }
      if (naArea) {
        var dd = dadosJog(idxC); dd.outro = J(o).nome; evento('penalti', dd);
        aplicarCartao(o, c, true);
        iniciarReinicio('penalti', c.t, d * (MW - C.marcaPenal), 0, 3, -1);
      } else {
        var df = dadosJog(i); df.outro = J(c).nome; df.time = o.t;
        // regras 3: o jeito da falta (só muda o texto e a animação, não sorteia nada): por trás é puxão ou empurrão,
        // de frente ou de lado é carrinho, calço ou trombada
        if (R3) { var atras = (o.x - c.x) * d < -0.2; df.jeito = atras ? (st.tick % 3 === 0 ? 'empurrao' : 'puxao') : ['carrinho', 'calco', 'trombada', 'carrinho'][st.tick % 4]; }
        evento('falta', df);
        aplicarCartao(o, c, false);
        // perto do gol: falta perigosa. De frente pro gol é cobrança direta com barreira; aberta é cruzamento na área
        var dG = dist(c.x, c.y, d * MW, 0), perigosa = c.x * d > 0 && dG < 36 * escala;
        var direta = perigosa && dG < 31 * escala && Math.abs(c.y) < C.area * 1.5;
        var cobF = perigosa ? noCampo(c.t, times[c.t].funcoes.faltas) : -1;
        if (perigosa && cobF < 0) cobF = direta ? melhorDoTime(c.t, 'chute') : melhorDoTime(c.t, 'passe');
        var lesao = rng() < 0.04;
        iniciarReinicio('falta', c.t, c.x, c.y, (perigosa ? 4.5 : (R4 ? 3.0 : 1.5)) + (lesao ? 6 : 0), perigosa ? cobF : idxC);
        st.reinicio.perigosa = perigosa; st.reinicio.direta = direta;
        // regras 4: quem sofreu a falta fica no chão uns 2 s e levanta; a bola fica parada no lugar da falta até quem bate chegar nela
        if (R4) st.caidoFalta = { i: idxC, ate: st.tick + Math.round(2.6 / DT) };
        if (direta) montarBarreira(st.reinicio);
        if (lesao) machucou(idxC);
      }
      return true;
    }
    function checarDisputa() {
      if (st.dono < 0) return false;
      var c = jog[st.dono], ac = J(c).atr;
      if (c.s === 0) return false; // goleiro com a bola na mão não é desarmado
      for (var i = 0; i < jog.length; i++) {
        var o = jog[i]; if (o.t === c.t || o.cd > 0 || o.expulso) continue;
        if (o.s === 0 && !naPropriaArea(o, c.x, c.y)) continue;
        if (dist(o.x, o.y, c.x, c.y) > 1.5) continue;
        var ao = J(o).atr, alvoDrible = c.drib && c.drib.o === i;
        var pDesarme = alvoDrible ? 0.06 * Math.pow(ao.defesa / Math.max(30, ac.drible), 2.2) : 0.035 * Math.pow(ao.defesa / Math.max(30, ac.drible), 2);
        if (c.drib && !alvoDrible) pDesarme *= 0.6;
        if (alvoDrible && c.drib.risco) pDesarme *= c.drib.risco;
        if (alvoDrible && c.drib.falhou) pDesarme *= 1.6; // se enrolou na finta: fica fácil tirar
        pDesarme *= (0.5 + 0.5 * Hab.forcaDoMarcador(J(c))) * (1 + Hab.bonusMarcacao(ao)); // Driblador/Zigue-zague escapam; Marcação individual pega mais
        // entrada atrasada ou puxão: falta mesmo sem tirar a bola (mais com pressão alta e contra quem dribla)
        var agress = 0.024 * (times[o.t].pressao === 'alta' ? 1.4 : (times[o.t].pressao === 'baixa' ? 0.75 : 1)) * (c.drib ? 1.6 : 1) * (1.2 - ao.defesa / 250) * (naPropriaArea(o, c.x, c.y) ? 0.06 : 1) * (st.amarelos[J(o).id] ? 0.4 : 1) * (R3 ? 1.25 : 1); // pendurado chega mais leve; regras 3: um pouco mais de falta
        if (rng() < agress) return cometerFalta(o, i, c);
        if (rng() >= pDesarme) continue;
        if (c.drib) c.drib = null;
        if (rng() < (naPropriaArea(o, c.x, c.y) ? 0.07 : 0.22)) return cometerFalta(o, i, c); // na área o zagueiro capricha mais
        var de = dadosJog(i); de.outro = J(c).nome; evento('desarme', de);
        stats[o.t].desarmes++;
        c.cd = 0.8; st.passe = null;
        if (rng() < 0.55) { st.dono = i; st.ultimoToque = o.t; o.dec = 0.3; }
        else {
          st.dono = -1; st.ultimoToque = o.t;
          bola.vx = o.fx * 4 + (rng() - 0.5) * 4; bola.vy = o.fy * 4 + (rng() - 0.5) * 4; bola.vz = 0; bola.z = 0;
          // perto da linha lateral o marcador costuma tirar pra fora (o lateral é do time que perdeu a bola)
          if (Math.abs(c.y) > MH - 10 * escala && rng() < 0.7) { bola.vy = sinal(c.y) * (6 + rng() * 5); bola.vx = (rng() - 0.5) * 6; }
        }
        return false;
      }
      return false;
    }

    // ----- bola -----
    function atualizarBola() {
      if (st.dono >= 0) {
        var p = jog[st.dono];
        bola.x = p.x + p.fx * 0.7; bola.y = p.y + p.fy * 0.7; bola.z = 0;
        bola.vx = p.vx; bola.vy = p.vy; bola.vz = 0;
        if (R2 && sinal(bola.x) === -dirTime(p.t) && Math.abs(bola.x) > MW - 0.35) { // quem defende esse gol não carrega a bola pra dentro dele
          bola.x = sinal(bola.x) * (MW - 0.35);
          if (Math.abs(p.x) > MW - 0.6) p.x = sinal(p.x) * (MW - 0.6);
        }
        if (p.drib && p.drib.t0) formaDaFinta(p);
        return;
      }
      bola.x += bola.vx * DT; bola.y += bola.vy * DT;
      if (bola.z > 0 || bola.vz > 0) {
        bola.z += bola.vz * DT; bola.vz -= GRAV * DT;
        if (bola.z <= 0) {
          bola.z = 0;
          if (bola.vz < -3) { bola.vz = -bola.vz * 0.35; bola.z = 0.01; } else bola.vz = 0;
          bola.vx *= 0.55; bola.vy *= 0.55;
        }
      } else {
        var v = hyp(bola.vx, bola.vy);
        if (v > 0) { var nv = Math.max(0, v - 2.2 * DT) * 0.995; bola.vx *= nv / v; bola.vy *= nv / v; }
      }
    }

    // o caminho da bola em cada finta (aparece no 3D, que desenha a bola dos quadros)
    function formaDaFinta(p) {
      var fr = clamp(1 - p.drib.t / p.drib.t0, 0, 1), arco = 4 * fr * (1 - fr), px = -p.fy, py = p.fx, lado = p.drib.lado, k = 0, fr2 = 0;
      switch (p.drib.tipo) {
        case 'chapeu': bola.z = 1.5 * arco; fr2 = 1.4 * fr; break;           // por cima do marcador
        case 'caneta': fr2 = 1.6 * arco; break;                               // entre as pernas e pega na frente
        case 'elastico': k = 0.55 * arco * (fr < 0.5 ? 1 : -1); break;        // pra fora e volta pro outro lado
        case 'pedalada': case 'ginga': case 'finta-chute': k = 0.25 * arco * (fr < 0.5 ? -1 : 1); break;
        case 'toque-duplo': k = 0.6 * fr; break;                              // um toque de cada pé, a bola vai de lado
        case 'rabona': bola.z = 0.3 * arco; k = 0.4 * arco; break;
        case 'roleta': case 'giro-cruyff': case 'pisada': case 'corte-cruzado': fr2 = -0.35 * arco; break; // a bola fica colada no giro
      }
      bola.x += px * k * lado + p.fx * fr2; bola.y += py * k * lado + p.fy * fr2;
    }

    function marcarGol(tm, autorIdx, contra) {
      st.placar[tm]++;
      var d = dadosJog(autorIdx); d.time = tm; d.contra = !!contra;
      // assistência: o último passe certo do mesmo time pra quem fez, nos 15 segundos de jogo antes do gol (só anota, não sorteia nada)
      var as = st.assist;
      if (!contra && as && as.t === tm && as.de !== autorIdx && st.tick - as.tick <= Math.round(15 / DT)) { var da = dadosJog(as.de); d.assist = da.nome; d.assistId = da.id; }
      st.assist = null;
      evento('gol', d);
      st.chute = null; st.passe = null; st.dono = -1;
      var lado = dirTime(tm);
      bola.x = lado * (MW + 1.2); bola.y = clamp(bola.y, -GW / 2 + 0.3, GW / 2 - 0.3); bola.vx = bola.vy = bola.vz = 0;
      bola.z = Math.min(Math.max(bola.z, 0), C.alturaGol - 0.3);
      iniciarReinicio('saida', 1 - tm, 0, 0, 4, -1);
    }

    function checarChute() {
      if (!st.chute) return false;
      var ch = st.chute;
      if (Math.abs(bola.y) > MH) { st.chute = null; return false; }
      if (bola.x * ch.d >= MW - 0.1) {
        var atk = jog[ch.i], dados = dadosJog(ch.i);
        var gk = idxGoleiro(1 - atk.t); dados.outro = J(jog[gk]).nome;
        if (ch.res === 'gol') { marcarGol(atk.t, ch.i, false); return true; }
        st.chute = null;
        if (ch.res === 'defesa') {
          // Alcance do goleiro como no League-Soccer (Apache-2.0): mão parada alcança 1,25 m e o resto é o mergulho.
          // Perto do corpo ele segura; longe ele espalma pra frente (nunca pra dentro do gol) e vai buscar a bola.
          // Com o mergulho ele já está no canto quando a bola chega: chute no meio ele segura; no canto, longe de onde
          // ele estava, às vezes espalma pra frente e levanta pra disputar o rebote.
          var G = jog[gk], mg = G.mergulho, salto = mg ? Math.abs(mg.y - mg.y0) : Math.abs(G.y - bola.y);
          var caido = mg && mg.lado !== 0;
          if (mg) G.mergulho = null;
          if (caido) { G.caido = 0.9; G.ladoCaido = mg.lado; }
          if (salto <= 1.25 || rng() < clamp(0.75 - (salto - 1.25) * 0.18 + (J(G).atr.goleiro - 70) / 100, 0.25, 0.9)) {
            dados.noCanto = caido; evento('defesa', dados);
            st.dono = gk; st.ultimoToque = 1 - atk.t; G.dec = caido ? 1.8 : 1.2; G.cd = 0;
            if (R2) { if (Math.abs(G.x) > MW - 0.6) G.x = sinal(G.x) * (MW - 0.6); bola.x = sinal(bola.x) * Math.min(Math.abs(bola.x), MW - 0.35); } // segurou em cima da linha, do lado de fora do gol
            return true;
          }
          dados.rebote = true; evento('defesa', dados);
          bola.x = ch.d * (MW - 0.6); bola.z = Math.min(bola.z, 0.6); bola.vz = 0;
          bola.vx = -ch.d * (3 + rng() * 4);                        // pra fora do gol, sempre
          bola.vy = sinal(bola.y || 1) * (1.5 + rng() * 3.5);
          st.dono = -1; st.ultimoToque = 1 - atk.t; st.passe = null;
          G.cd = 0.45; // ficou caído no canto (G.caido) e levanta pra disputar a sobra
          return true;
        }
        if (ch.res === 'espalmada') {
          evento('espalmada', dados);
          if (R3) { // a bola bate na mão do goleiro e sobe por cima do travessão: sai pela linha de fundo e vira escanteio
            var Ge = jog[gk]; if (Ge.mergulho) { Ge.caido = 0.9; Ge.ladoCaido = Ge.mergulho.lado; Ge.mergulho = null; }
            bola.x = ch.d * (MW + 0.25); bola.z = C.alturaGol + 0.35; bola.vx = ch.d * 3.2; bola.vz = 4; bola.vy = sinal(ch.y || 1) * 1.5; // já por cima do travessão, passando a linha
            st.dono = -1; st.passe = null; st.ultimoToque = 1 - atk.t;
            return false;
          }
          stats[atk.t].escanteios++;
          iniciarReinicio('escanteio', atk.t, ch.d * MW, sinal(ch.y || 1) * MH, 2.5, -1, true);
          return true;
        }
        if (ch.res === 'trave') {
          evento('trave', dados);
          bola.x = ch.d * (MW - 0.3); bola.vx = -bola.vx * 0.5; bola.vy = (rng() - 0.5) * 8;
          bola.z = Math.min(bola.z, 1.5); bola.vz = 0; st.ultimoToque = atk.t;
          return false;
        }
        if (rng() < 0.22) { // desviou em alguém no caminho: escanteio
          evento('chute_fora', dados); eventos[eventos.length - 1].desvio = true; eventos[eventos.length - 1].texto = escolher(['Desviou na zaga! Escanteio.', dados.nome + ' bate, a bola desvia e sai: escanteio.']);
          stats[atk.t].escanteios++;
          iniciarReinicio('escanteio', atk.t, ch.d * MW, sinal(bola.y || 1) * MH, 2.5, -1, true);
          return true;
        }
        evento('chute_fora', dados);
        iniciarReinicio('tiro_de_meta', 1 - atk.t, -dirTime(1 - atk.t) * (MW - C.area / 3), 0, 2.5, -1, true);
        return true;
      }
      if (hyp(bola.vx, bola.vy) < 1 && bola.z <= 0) st.chute = null;
      return false;
    }

    function checarSaida() {
      if (Math.abs(bola.y) > MH) {
        var tl = 1 - st.ultimoToque;
        iniciarReinicio('lateral', tl, clamp(bola.x, -MW + 1, MW - 1), sinal(bola.y) * MH, 1.5, -1, true);
        return true;
      }
      if (Math.abs(bola.x) > MW) {
        var lado = sinal(bola.x);
        var defensor = dirTime(0) === -lado ? 0 : 1;
        if (Math.abs(bola.y) < GW / 2 && bola.z < C.alturaGol) {
          var autor = st.dono >= 0 ? st.dono : (st.passe ? st.passe.de : -1);
          if (R2 && st.dono < 0 && st.cabeceioT > 0 && st.cabeceioIdx >= 0) autor = st.cabeceioIdx; // a cabeçada no caminho é de quem cabeceou
          if (autor < 0) {
            var md = 1e9;
            for (var i = 0; i < jog.length; i++) { var dd = dist(jog[i].x, jog[i].y, bola.x, bola.y); if (dd < md) { md = dd; autor = i; } }
          }
          marcarGol(1 - defensor, autor, jog[autor].t === defensor);
          return true;
        }
        if (st.ultimoToque === defensor) {
          stats[1 - defensor].escanteios++;
          iniciarReinicio('escanteio', 1 - defensor, lado * MW, sinal(bola.y) * MH, 2.5, -1, true);
        } else {
          iniciarReinicio('tiro_de_meta', defensor, lado * (MW - C.area / 3), 0, 2.5, -1, true);
        }
        return true;
      }
      return false;
    }

    // ----- bola parada -----
    function iniciarReinicio(tipo, tm, x, y, espera, cobrador, busca) {
      st.fase = 'parado'; st.dono = -1; st.chute = null; st.passe = null; st.barreira = null;
      var cob = cobrador;
      if (cob === undefined || cob < 0) {
        if (tipo === 'tiro_de_meta') cob = idxGoleiro(tm);
        else if (tipo === 'saida') { cob = tm * n + (n - 1); for (var ks = n - 1; ks > 0 && jog[tm * n + ks].expulso; ks--) cob = tm * n + ks - 1; }
        else if (tipo === 'penalti') {
          cob = noCampo(tm, times[tm].funcoes.penaltis);           // o batedor escolhido no painel; sem ele, o melhor chute
          if (cob < 0) cob = melhorDoTime(tm, 'chute');
        } else {
          var md = 1e9;
          for (var i = 0; i < jog.length; i++) {
            var p = jog[i]; if (p.t !== tm || p.s === 0 || p.expulso) continue;
            var dd = dist(p.x, p.y, x, y); if (dd < md) { md = dd; cob = i; }
          }
        }
      }
      st.reinicio = { tipo: tipo, time: tm, x: x, y: y, cob: cob, busca: !!busca, carrega: false, tBusca: 0, pronto: 0 };
      st.timer = espera;
      if (tipo !== 'saida' && !busca) { bola.x = x; bola.y = y; bola.z = 0; bola.vx = bola.vy = bola.vz = 0; }
      if (tipo === 'escanteio' || tipo === 'lateral' || tipo === 'tiro_de_meta') evento(tipo, { time: tm });
      if (tipo === 'escanteio') { var kb = x > 0 ? 0 : 1; st.bandeira[kb] = 2; st.bandeiraT[kb] = 2.5; } // bandeirinha aponta pro escanteio
    }
    // na área, no escanteio e na falta perigosa: quem ataca vai pra área (fica gente atrás), quem defende marca por zona
    var ESP_ATQ = [[6, -2.5], [7.5, 2.5], [10.5, 0], [12, -6], [9, 6], [16, 2]];
    var ESP_DEF = [[0.8, 3.4], [5, -1], [5.5, 3], [6.5, -4.5], [8, 1.5], [10, -1.5], [11, 4], [17, 0], [16, -8]];
    function posicaoNaArea(p, r) {
      var dAtq = dirTime(r.time), gx = dAtq * MW, lado = sinal(r.y || 1), k = 0, lista, sp;
      if (p.t === r.time) {
        lista = [];
        for (var q = 1; q < n; q++) { var a = jog[r.time * n + q]; if (!a.expulso && a.i !== r.cob) lista.push(a); }
        var fica = n === 11 ? 2 : 1;                       // os dois mais de trás seguram o contra-ataque
        var vaoArea = lista.slice(fica);
        k = vaoArea.indexOf(p);
        if (k < 0 || k >= ESP_ATQ.length) return [dAtq * MW * 0.08 * (lista.indexOf(p) + 1), (lista.indexOf(p) % 2 ? 1 : -1) * 6 * escala];
        sp = ESP_ATQ[k];
      } else {
        lista = [];
        for (var q2 = 1; q2 < n; q2++) { var b = jog[p.t * n + q2]; if (!b.expulso) lista.push(b); }
        k = lista.indexOf(p);
        if (k === lista.length - 1 && n === 11) return [dAtq * -2 * escala, -lado * 8 * escala]; // um fica lá na frente
        sp = ESP_DEF[Math.min(k, ESP_DEF.length - 1)];
      }
      var esc2 = Math.max(escala, 0.55);
      return [gx - dAtq * sp[0] * esc2, clamp(sp[1] * esc2 * lado, -MH + 1, MH - 1)];
    }
    function alvoReinicio(p) {
      var r = st.reinicio, d = dirTime(p.t);
      if (p.expulso) { var tu = pontoTunel(p); return [tu[0], tu[1], 0]; }
      if (r.tipo === 'saida') { var s = posicaoSaida(p, r.time, r.cob); return [s[0], s[1], 1]; }
      if (p.i === r.cob) {
        // regras 2: na falta perigosa e no pênalti quem bate espera uns passos atrás, na linha do gol, e corre pra bola no fim
        if (R2 && (r.tipo === 'penalti' || (r.tipo === 'falta' && (r.perigosa || r.direta)))) {
          var ux = r.x - d * MW, uy = r.y, ul = hyp(ux, uy) || 1;
          if (st.timer > 0.75) return [r.x + ux / ul * 2.6, r.y + uy / ul * 2.6, 1];
          return [r.x - d * 0.6, r.y, 1];
        }
        return [r.x - dirTime(p.t) * 0.8, r.y, 1];
      }
      if (p.s === 0) { var g = alvoGoleiro(p); return [g[0], g[1], 1]; }
      if (r.barreira && r.barreira.indexOf(p.i) >= 0) {
        var kb = r.barreira.indexOf(p.i) - (r.barreira.length - 1) / 2;
        return [r.bar.x + r.bar.px * kb * 0.65, r.bar.y + r.bar.py * kb * 0.65, 1];
      }
      if (r.tipo === 'escanteio' || (r.tipo === 'falta' && r.perigosa)) { var na = posicaoNaArea(p, r); return [na[0], na[1], 1]; }
      var b = posicaoBase(p), corre = r.busca ? 0 : 1;
      if (r.tipo === 'penalti') {
        var lim = MW - C.area - 1;
        if (Math.abs(b[0]) > lim) b[0] = sinal(b[0]) * lim;
      } else if (p.t !== r.time) {
        var dd = dist(b[0], b[1], r.x, r.y), raio = Math.min(C.circulo, 9.15);
        if (dd < raio && dd > 0.01) { b[0] = r.x + (b[0] - r.x) / dd * raio; b[1] = r.y + (b[1] - r.y) / dd * raio; }
      }
      return [b[0], b[1], corre];
    }
    // a bola saiu de verdade: rola até parar (ou bater na placa); o cobrador já vai pro lugar da cobrança e o
    // gandula mais perto joga outra bola pra ele, como no estádio. Ele pega, ajeita e cobra.
    var LIM_BX = MW + 1.8, LIM_BY = MH + 1.8;
    var GANDULAS = [[-MW * 0.5, -(MH + 2.6)], [MW * 0.5, -(MH + 2.6)], [-MW * 0.5, MH + 2.6], [MW * 0.5, MH + 2.6],
                    [-(MW + 2.6), -(GW / 2 + 6)], [-(MW + 2.6), GW / 2 + 6], [MW + 2.6, -(GW / 2 + 6)], [MW + 2.6, GW / 2 + 6]];
    st.gandula = -1;
    function pontoCobranca(r, c) {
      var d = dirTime(c.t);
      if (r.tipo === 'lateral') return [r.x, r.y + sinal(r.y) * 0.3];
      if (r.tipo === 'escanteio') return [r.x - d * 0.9, r.y - sinal(r.y) * 0.5];
      return [r.x - d * 0.6, r.y];
    }
    function tratarBusca() {
      var r = st.reinicio, c = jog[r.cob];
      r.tBusca += DT;
      for (var i = 0; i < jog.length; i++) { if (i === r.cob) continue; var a = alvoReinicio(jog[i]); mover(jog[i], a[0], a[1], a[2]); }
      if (!r.carrega) {
        var ac = pontoCobranca(r, c);
        if (!r.voo) {
          atualizarBola();
          if (Math.abs(bola.x) > LIM_BX) { bola.x = sinal(bola.x) * LIM_BX; bola.vx = -bola.vx * 0.25; bola.vy *= 0.5; }
          if (Math.abs(bola.y) > LIM_BY) { bola.y = sinal(bola.y) * LIM_BY; bola.vy = -bola.vy * 0.25; bola.vx *= 0.5; }
          mover(c, ac[0], ac[1], 1, 0.9);
          var parou = hyp(bola.vx, bola.vy) < 2.5 && bola.z < 0.4;
          if ((parou && r.tBusca > 0.7) || r.tBusca > 2.2) {
            var gi = 0, gd = 1e9;
            for (var g = 0; g < GANDULAS.length; g++) { var dg = dist(GANDULAS[g][0], GANDULAS[g][1], ac[0], ac[1]); if (dg < gd) { gd = dg; gi = g; } }
            st.gandula = gi;
            r.voo = { x0: GANDULAS[gi][0], y0: GANDULAS[gi][1], t: 0, T: clamp(gd / 14, 0.5, 1.5) };
            bola.x = r.voo.x0; bola.y = r.voo.y0; bola.z = 1.5; bola.vx = bola.vy = bola.vz = 0;
          }
          return;
        }
        var v = r.voo; v.t += DT;
        mover(c, ac[0], ac[1], 1, 0.9);
        var fr = clamp(v.t / v.T, 0, 1);
        bola.x = v.x0 + (c.x - v.x0) * fr; bola.y = v.y0 + (c.y - v.y0) * fr;
        bola.z = 1.5 + (1.0 - 1.5) * fr + 4 * fr * (1 - fr) * (1.2 + v.T); bola.vx = bola.vy = bola.vz = 0;
        if (fr >= 1) { r.carrega = true; r.voo = null; st.gandula = -1; }
        return;
      }
      var alvo = pontoCobranca(r, c), dd = dist(c.x, c.y, alvo[0], alvo[1]);
      // regras 4, tiro de meta: o goleiro pega a bola do gandula, põe no chão na marca, recua uns passos e vem bater
      // (antes ele andava até a marca com a bola na mão e ficava parado segurando, e a bola caía do nada no chute)
      if (R4 && r.tipo === 'tiro_de_meta') {
        var dTm = dirTime(c.t), atrasT = [r.x - dTm * 1.8, r.y], bateT = [r.x - dTm * 0.6, r.y];
        r.noChao = true; r.tmT = (r.tmT || 0) + DT;
        bola.x = r.x; bola.y = r.y; bola.z = 0; bola.vx = bola.vy = bola.vz = 0;
        if (!r.tmCorre) { mover(c, atrasT[0], atrasT[1], 0, 1); if (dist(c.x, c.y, atrasT[0], atrasT[1]) < 0.5 || r.tmT > 6) r.tmCorre = true; }
        else { mover(c, bateT[0], bateT[1], 1, 0.9); if (dist(c.x, c.y, bateT[0], bateT[1]) < 0.45 || r.tmT > 10) retomar(); }
        c.fx = dTm; c.fy = 0;
        return;
      }
      // regras 2, escanteio: põe a bola no canto, recua dois passos por fora do campo e vem correndo pra cruzar
      if (R2 && r.tipo === 'escanteio' && r.pronto > 0) {
        var dEsc = dirTime(c.t), atras = [r.x + dEsc * 1.3, r.y + sinal(r.y) * 1.3];
        if (r.pronto < 0.55) mover(c, atras[0], atras[1], 0, 1); else mover(c, alvo[0], alvo[1], 1, 0.9);
        r.pronto += DT; c.fx = 0; c.fy = -sinal(r.y);
        bola.x = r.x; bola.y = r.y; bola.z = 0; bola.vx = bola.vy = bola.vz = 0;
        if (r.pronto >= 1.15) retomar();
        return;
      }
      if (dd > 0.45 && r.tBusca < 16) mover(c, alvo[0], alvo[1], 1, 0.8);
      else { c.vx *= 0.5; c.vy *= 0.5; r.pronto += DT; var d = dirTime(c.t); c.fx = r.tipo === 'tiro_de_meta' ? d : 0; c.fy = r.tipo === 'tiro_de_meta' ? 0 : -sinal(r.y); }
      bola.x = c.x + c.fx * 0.3; bola.y = c.y + c.fy * 0.3; bola.z = r.tipo === 'escanteio' && r.pronto > 0 ? 0 : 1.0;
      if (r.tipo === 'lateral' && r.pronto > 0) { bola.x = c.x - c.fx * 0.1; bola.y = c.y - c.fy * 0.1; bola.z = 2.15; } // lateral: as duas mãos, bola atrás da cabeça
      bola.vx = c.vx; bola.vy = c.vy; bola.vz = 0;
      if (r.pronto >= (r.tipo === 'lateral' ? 0.6 : 1.0)) retomar();
    }
    function retomar() {
      var r = st.reinicio, c = jog[r.cob];
      if (r.tipo === 'saida') {
        for (var i = 0; i < jog.length; i++) { var s = posicaoSaida(jog[i], r.time, r.cob); jog[i].x = s[0]; jog[i].y = s[1]; jog[i].vx = jog[i].vy = 0; }
      }
      bola.x = r.x; bola.y = r.y; bola.z = 0; bola.vx = bola.vy = bola.vz = 0;
      var d = dirTime(c.t);
      c.x = r.x - d * 0.6; c.y = r.y; c.fx = d; c.fy = 0;
      if (r.tipo === 'lateral') { c.y = r.y + sinal(r.y) * 0.2; c.fx = 0; c.fy = -sinal(r.y); }
      if (r.tipo === 'escanteio') { c.x = r.x - d * 0.9; c.y = r.y - sinal(r.y) * 0.5; c.fx = 0; c.fy = -sinal(r.y); }
      st.reinicio = null; st.fase = 'jogo';
      st.dono = r.cob; st.ultimoToque = c.t; c.dec = 0.4; c.cd = 0;
      st.semImpedimento = r.tipo === 'escanteio' || r.tipo === 'tiro_de_meta';
      if (r.tipo === 'escanteio') { c.cruzar = true; c.dec = 0.6; }
      if (r.tipo === 'falta' && r.direta) { evento('cobranca_falta', dadosJog(r.cob)); chutar(c, 9, false, 'falta'); }
      else if (r.tipo === 'falta' && r.perigosa) { c.cruzar = true; c.dec = 0.5; }
      if (r.tipo === 'penalti') chutar(c, 9, true);
      if (r.tipo === 'lateral') cobrarLateral(c, r);
    }
    // lateral (regra 15): com as duas mãos, por cima da cabeça, os pés fora do campo; não tem impedimento
    // e quem cobra não pode tocar de novo antes de outro jogador
    function cobrarLateral(c, r) {
      stats[c.t].laterais++;
      var d = dirTime(c.t), melhor = -1, ms = -1e9;
      for (var k = 0; k < jog.length; k++) {
        var m = jog[k]; if (m.t !== c.t || m === c || m.expulso || m.s === 0) continue;
        var dd = dist(c.x, c.y, m.x, m.y); if (dd < 3 || dd > 24 * escala) continue;
        var aberto = 99;
        for (var o = 0; o < jog.length; o++) { var q = jog[o]; if (q.t !== c.t && !q.expulso) aberto = Math.min(aberto, distSeg(q.x, q.y, c.x, c.y, m.x, m.y)); }
        var sc = Math.min(aberto, 5) * 0.5 + (m.x - c.x) * d * 0.06 - dd * 0.03 + rng() * 0.8;
        if (sc > ms) { ms = sc; melhor = k; }
      }
      var tx, ty;
      if (melhor >= 0) { var mm = jog[melhor]; tx = mm.x + mm.vx * 0.4; ty = mm.y + mm.vy * 0.4; }
      else { tx = c.x + d * 10 * escala; ty = c.y - sinal(r.y) * 6 * escala; }
      st.dono = -1; c.cd = 0.8; st.ultimoToque = c.t; st.lateralIdx = c.i; st.lateralT = 0.45; st.semImpedimento = false;
      bola.x = c.x; bola.y = c.y; bola.z = 2.1;
      var dd2 = dist(bola.x, bola.y, tx, ty) || 1, vel = clamp(5 + dd2 * 0.5, 7, 15), T = dd2 / vel;
      bola.vx = (tx - bola.x) / dd2 * vel; bola.vy = (ty - bola.y) / dd2 * vel; bola.vz = clamp((0.4 - 2.1 + 0.5 * GRAV * T * T) / T, -4, 12);
      st.passe = melhor >= 0 ? { de: c.i, para: melhor, t: c.t } : null;
      if (melhor >= 0) { var dp = dadosJog(c.i); dp.outro = J(jog[melhor]).nome; dp.para = melhor; dp.lateral = true; evento('passe', dp); stats[c.t].passes++; }
    }

    // ----- comandos do treinador -----
    function executarComando(cmd) {
      var tm = cmd.time === 1 ? 1 : 0, T = times[tm];
      if (cmd.mentalidade) {
        if (MENTALIDADES.indexOf(cmd.mentalidade) < 0 || T.mentalidade === cmd.mentalidade) return false;
        T.mentalidade = cmd.mentalidade;
        evento('mentalidade', { time: tm, mentalidade: cmd.mentalidade });
        comandosAplicados.push({ tick: st.tick, time: tm, mentalidade: cmd.mentalidade });
        return true;
      }
      var mudou = false;
      CHAVES_TATICA.forEach(function (k) {
        if (cmd[k] && taticaOk(k, cmd[k]) && T[k] !== cmd[k]) {
          T[k] = cmd[k]; mudou = true;
          var c = { tick: st.tick, time: tm }; c[k] = cmd[k]; comandosAplicados.push(c);
          evento('tatica', { time: tm, chave: k, valor: cmd[k] });
        }
      });
      if (cmd.formacao && FORMACOES[cmd.formacao] && FORMACOES[cmd.formacao].length === n && T.formacao !== cmd.formacao) {
        T.formacao = cmd.formacao; T.slots = FORMACOES[cmd.formacao]; mudou = true;
        comandosAplicados.push({ tick: st.tick, time: tm, formacao: cmd.formacao });
        evento('tatica', { time: tm, chave: 'formacao', valor: cmd.formacao });
      }
      if (Array.isArray(cmd.posicoes) && cmd.posicoes.length === n) {
        var ok = cmd.posicoes.every(function (q) { return Array.isArray(q) && isFinite(q[0]) && isFinite(q[1]); });
        if (ok) {
          T.slots = T.slots.map(function (sl, k) {
            var q = cmd.posicoes[k];
            return k === 0 ? [sl[0], clamp(+q[0], 0.02, 0.12), clamp(+q[1], 0.35, 0.65)] : [sl[0], clamp(+q[0], 0.08, 0.85), clamp(+q[1], 0.04, 0.96)];
          });
          T.formacao = 'personalizada'; mudou = true;
          comandosAplicados.push({ tick: st.tick, time: tm, posicoes: T.slots.map(function (sl) { return [sl[1], sl[2]]; }) });
          evento('tatica', { time: tm, chave: 'posicoes', valor: 'personalizada' });
        }
      }
      if (mudou) return true;
      if (cmd.substituir) {
        var sai = parseInt(cmd.substituir.sai, 10), entra = parseInt(cmd.substituir.entra, 10);
        if (!(sai >= 0 && sai < n) || !(entra >= 0 && entra < T.reservas.length) || T.subs >= 5) return false;
        if (jog[tm * n + sai].expulso) return false; // expulso não pode ser substituído
        // a troca não é na hora: o árbitro para o jogo, quem sai vai até a linha e quem entra corre pra posição
        var jaPedido = st.trocasPendentes.concat(st.troca ? st.troca.lista : []).some(function (x) { return x.tm === tm && (x.sai === sai || x.entraId === T.reservas[entra].id); });
        if (jaPedido || T.subs + st.trocasPendentes.filter(function (x) { return x.tm === tm; }).length >= 5) return false;
        st.trocasPendentes.push({ tm: tm, sai: sai, entraId: T.reservas[entra].id, desde: st.tick });
        comandosAplicados.push({ tick: st.tick, time: tm, substituir: { sai: sai, entra: entra } });
        return true;
      }
      return false;
    }
    function aplicarComandos() {
      while (agendados.length && agendados[0].tick <= st.tick) fila.push(agendados.shift());
      var f = fila; fila = [];
      for (var i = 0; i < f.length; i++) executarComando(f[i]);
    }

    // ----- substituição com o jogo parado -----
    var BANCO = [0, MH + 1.6];
    function podeComecarTroca() {
      if (!st.trocasPendentes.length || st.troca || st.fim) return false;
      if (st.fase === 'parado' && st.reinicio && !st.reinicio.busca) return true;   // bola parada: hora certa
      var esperou = st.tick - st.trocasPendentes[0].desde;
      return esperou > 250 && st.dono >= 0 && bola.z < 0.3;                       // demorou: o árbitro para com a bola no pé
    }
    function comecarTroca() {
      var lista = st.trocasPendentes.splice(0);
      lista.forEach(function (x) { x.etapa = 'sai'; x.t = 0; x.i = x.tm * n + x.sai; });
      st.troca = { lista: lista, fasePrev: st.fase, t: 0 };
      st.fase = 'troca'; bola.vx = 0; bola.vy = 0; bola.vz = 0;
      lista.forEach(function (x) {
        var T = times[x.tm], ent = T.reservas.filter(function (r) { return r.id === x.entraId; })[0];
        evento('aviso_troca', { time: x.tm, idx: x.i, nome: T.escalacao[x.sai].nome, outro: ent ? ent.nome : '' });
      });
    }
    function tratarTroca() {
      var tr = st.troca; tr.t += DT;
      var andando = {};
      tr.lista.forEach(function (x) {
        var p = jog[x.i], T = times[x.tm]; x.t += DT; andando[x.i] = true;
        if (x.etapa === 'sai') {
          mover(p, BANCO[0] + (x.tm ? 1.2 : -1.2), BANCO[1], 0);
          if (hyp(p.x - BANCO[0], p.y - BANCO[1]) < 2 || x.t > 9) {
            var k = -1; T.reservas.forEach(function (r, q) { if (r.id === x.entraId) k = q; });
            if (k < 0) { x.etapa = 'fim'; return; }
            var saiu = T.escalacao[x.sai], entrou = naPosicao(T.reservas[k], T.slots[x.sai][0]);
            T.escalacao[x.sai] = entrou; T.reservas.splice(k, 1); T.saíram.push(saiu); T.subs++;
            p.x = BANCO[0] + (x.tm ? 1.2 : -1.2); p.y = BANCO[1]; p.vx = 0; p.vy = 0; p.folego = 100;
            evento('substituicao', { time: x.tm, idx: x.i, nome: entrou.nome, outro: saiu.nome, criado: entrou.criado });
            x.etapa = 'entra'; x.t = 0;
          }
        } else if (x.etapa === 'entra') {
          var alvo = posicaoBase(p);
          mover(p, alvo[0], alvo[1], 1);
          if (hyp(p.x - alvo[0], p.y - alvo[1]) < 3 || x.t > 7) x.etapa = 'fim';
        }
      });
      for (var i = 0; i < jog.length; i++) if (!andando[i]) mover(jog[i], jog[i].x, jog[i].y, 0);
      if (st.dono >= 0) { var dn = jog[st.dono]; bola.x = dn.x + dn.fx * 0.5; bola.y = dn.y + dn.fy * 0.5; }
      if (tr.lista.every(function (x) { return x.etapa === 'fim'; }) && tr.t > 1.5) {
        if (st.fase === 'troca') st.fase = tr.fasePrev;
        st.troca = null;
      }
    }

    // ----- trio de arbitragem (posições calculadas, sem sorteio) -----
    var CODIGO_REINICIO = { lateral: 1, escanteio: 2, tiro_de_meta: 3, falta: 4, penalti: 5, saida: 6 };
    function moverOficial(o, tx, ty, vmax) {
      var dx = tx - o.x, dy = ty - o.y, dd = hyp(dx, dy), sp = dd > 0.3 ? Math.min(vmax, dd * 1.2) : 0;
      var ax = (dd > 0.01 ? dx / dd * sp : 0) - o.vx, ay = (dd > 0.01 ? dy / dd * sp : 0) - o.vy, am = hyp(ax, ay), lim = 6 * DT;
      if (am > lim) { ax = ax / am * lim; ay = ay / am * lim; }
      o.vx += ax; o.vy += ay; o.x = clamp(o.x + o.vx * DT, -MW - 1, MW + 1); o.y = clamp(o.y + o.vy * DT, -MH - 1, MH + 1);
    }
    function atualizarArbitragem() {
      var r = st.reinicio, fx = r && !r.busca ? r.x : bola.x, fy = r && !r.busca ? r.y : bola.y;
      // o juiz corre na diagonal (do canto de baixo à esquerda ao de cima à direita), uns 10 m da jogada, por dentro
      var diag = fx / MW * MH * 0.6;
      var tx = clamp(fx - sinal(fx || 1) * 6 * escala, -MW + 6 * escala, MW - 6 * escala);
      var ty = clamp(diag + (fy - diag) * 0.35 + (fy > diag ? -1 : 1) * 4 * escala, -MH + 3, MH - 3);
      if (r && r.tipo === 'penalti') { tx = sinal(r.x) * (MW - C.area - 1.5); ty = -C.area * 0.7; }
      else if (r && r.tipo === 'saida') { tx = -6 * escala; ty = -9 * escala; }
      else if (r && r.tipo === 'falta' && !r.busca) { tx = r.x - sinal(r.x || 1) * 4; ty = clamp(r.y + (r.y > 0 ? -5 : 5), -MH + 2, MH - 2); }
      if (st.cartaoT > 2.4 && st.ultimoCartao >= 0) { var pc = jog[st.ultimoCartao]; tx = pc.x - 1.6; ty = pc.y; } // vai até o jogador mostrar o cartão
      var db = dist(tx, ty, bola.x, bola.y);
      if (db < 6 * escala && db > 0.01 && !(st.cartaoT > 2.4)) { tx = bola.x + (tx - bola.x) / db * 6 * escala; ty = bola.y + (ty - bola.y) / db * 6 * escala; }
      moverOficial(arb, tx, ty, st.fase === 'jogo' ? 7.5 : 4);
      for (var k = 0; k < 2; k++) {
        var lado = k === 0 ? 1 : -1, defT = dirTime(0) === -lado ? 0 : 1, a1 = -1e9, a2 = -1e9;
        for (var q = 0; q < n; q++) { var pq = jog[defT * n + q]; if (pq.expulso) continue; var v = pq.x * lado; if (v > a1) { a2 = a1; a1 = v; } else if (v > a2) a2 = v; }
        var linha = clamp(Math.max(a2, bola.x * lado, 0), 0, MW);
        if (r && r.tipo === 'escanteio' && sinal(r.x) === lado) linha = MW;
        var o = ass[k], dx = lado * linha - o.x, alvoV = clamp(dx * 2, -7, 7);
        o.v += clamp(alvoV - o.v, -7 * DT, 7 * DT); o.x = clamp(o.x + o.v * DT, -MW, MW);
      }
    }
    function baixarTimers() {
      if (st.cartaoT > 0) st.cartaoT -= DT;
      for (var k = 0; k < 2; k++) if (st.bandeiraT[k] > 0 && (st.bandeiraT[k] -= DT) <= 0) st.bandeira[k] = 0;
      if (st.lateralT > 0) st.lateralT -= DT;
      if (st.cabeceioT > 0) st.cabeceioT -= DT;
      if (st.cabeceioCd > 0) st.cabeceioCd -= DT;
    }
    // treinador do computador: do meio do segundo tempo em diante, troca quem está mais cansado (até 3 trocas)
    function subsDoComputador() {
      if (!st.segundoTempo || st.fase === 'fim' || st.tick % 50) return;
      var mins = segJogo() / 60;
      if (mins < 58 || mins > 86) return;
      for (var tm = 0; tm < 2; tm++) {
        var T = times[tm]; if (!T.subsAutomaticas || st.subsIA[tm] >= 3) continue;
        if (T.subs + st.trocasPendentes.filter(function (x) { return x.tm === tm; }).length >= 5) continue;
        var pior = null, emerg = T.subsAutomaticas === 'emergencia';
        for (var k = 1; k < n; k++) {
          var q = jog[tm * n + k]; if (q.expulso || st.trocasPendentes.some(function (x) { return x.tm === tm && x.sai === k; })) continue;
          if (emerg) { // só quem está sem perna, ou pendurado no amarelo e cometendo falta atrás de falta; o jogador de gente só sem perna nenhuma
            var jq = T.escalacao[k], pend = st.amarelos[jq.id] && (st.faltasJog[jq.id] || 0) >= 3;
            if (!(q.folego < (jq.criado ? 12 : 25) || (pend && !jq.criado))) continue;
          }
          if (!pior || q.folego < pior.folego) pior = q;
        }
        var janela = Math.floor((mins - 58) / 9);                                   // 58-66, 67-75, 76-84: uma troca por janela
        if (!pior || (!emerg && (st.subsIA[tm] > janela || pior.folego > 80))) continue;
        var rs = reservaPara(pior); if (!rs) continue;
        st.trocasPendentes.push({ tm: tm, sai: pior.s, entraId: rs.id, desde: st.tick }); st.subsIA[tm]++;
      }
    }
    // fim de cada tempo: aos 45 o quarto árbitro levanta a placa com o acréscimo; no fim dele o juiz apita
    // (espera um pouco se tiver pênalti marcado ou bola indo pro gol)
    function controlarTempo() {
      var reg = st.segundoTempo ? st.inicio2 + FIM_REG : FIM_REG;
      if (!st.acrescimo && st.tick >= reg) {
        var cabe = Math.max(1, Math.floor((totalTicks - st.tick) / MT) - (st.segundoTempo ? 0 : 3));
        st.acrescimo = clamp(Math.round(0.4 + st.paradas), 1, Math.min(st.segundoTempo ? 8 : 3, cabe));
        st.fimTempo = st.tick + Math.round(st.acrescimo * MT);
        evento('acrescimo', { minutos: st.acrescimo });
      }
      if (st.acrescimo && st.tick >= st.fimTempo) {
        var segura = (st.reinicio && st.reinicio.tipo === 'penalti') || !!st.chute;
        if (segura && st.esperaApito < 150 && st.tick < totalTicks) { st.esperaApito++; return; }
        st.esperaApito = 0;
        if (!st.segundoTempo) {
          evento('intervalo', {});
          st.segundoTempo = true; st.inicio2 = st.tick; st.acrescimo = 0; st.paradas = 0;
          for (var i = 0; i < jog.length; i++) jog[i].folego = Math.min(100, jog[i].folego + 12);
          iniciarReinicio('saida', 1 - st.saidaInicial, 0, 0, 5, -1);
          return;
        }
        terminar();
      }
      if (st.tick >= totalTicks && !st.fim) terminar();
    }
    function terminar() { st.fim = true; st.fase = 'fim'; st.dono = -1; evento('fim', {}); }

    // ----- frame -----
    function gravarFrame() {
      var donoF = st.dono >= 0 ? st.dono : (st.reinicio && st.reinicio.carrega && !st.reinicio.noChao ? -(st.reinicio.cob + 2) : -1);
      var f = [st.tick, r2(bola.x), r2(bola.y), r2(bola.z), donoF];
      for (var i = 0; i < jog.length; i++) f.push(r2(jog[i].x), r2(jog[i].y));
      for (var t = 0; t < 2; t++) {
        var G = jog[t * n], m = G.mergulho;
        f.push(m && m.t > m.reacao && m.lado ? m.lado : (G.caido > 0 && G.ladoCaido ? 2 * G.ladoCaido : 0));
      }
      f.push(st.gandula >= 0 ? st.gandula : -1); // de qual gandula a bola está vindo (-1: nenhum)
      // extras (0.4.0): relógio, período, acréscimo, trio de arbitragem, bandeiras, cartão na mão do juiz, tipo de bola parada,
      // quem cobra lateral, expulsos e quem cabeceou. A ordem está em EXTRAS, lá embaixo.
      var r = st.reinicio, codR = r ? (CODIGO_REINICIO[r.tipo] || 0) : 0;
      if (r && r.tipo === 'falta' && r.direta) codR = 7;
      var lat = r && r.tipo === 'lateral' && r.carrega && r.pronto > 0 ? r.cob : (st.lateralT > 0 ? st.lateralIdx : -1);
      var mask = 0; for (var e = 0; e < jog.length; e++) if (jog[e].expulso) mask += Math.pow(2, e);
      f.push(segJogo(), st.fim ? 2 : (st.segundoTempo ? 1 : 0), st.acrescimo, r2(arb.x), r2(arb.y), r2(ass[0].x), r2(ass[1].x),
             st.bandeira[0], st.bandeira[1], st.cartaoT > 0 ? st.cartaoMostrado : 0, codR, lat, mask, st.cabeceioT > 0 ? st.cabeceioIdx : -1);
      if (R4) { var fi = -1; if (st.dono >= 0 && jog[st.dono].drib) { var tf = TIPOS_FINTA.indexOf(jog[st.dono].drib.tipo); fi = st.dono * 32 + (tf < 0 ? 31 : tf); } f.push(fi); }
      if (guardarFrames) frames.push(f);
      return f;
    }

    // ----- passo principal -----
    function jogar() {
      atualizarPapeis();
      // regras 4: todo mundo decide olhando o mesmo instante e só depois anda (antes, o time que andava por último levava vantagem)
      var alvosR4 = R4 ? [] : null;
      for (var i = 0; i < jog.length; i++) {
        var p = jog[i];
        if (p.expulso) { var tu = pontoTunel(p); mover(p, tu[0], tu[1], 0); continue; }
        var vp = hyp(p.vx, p.vy); // fôlego: cai mais no pique; o 3D e o treinador do computador usam
        p.folego = Math.max(0, p.folego - (vp > 6 ? 0.03 : (vp > 3.5 ? 0.014 : 0.0035)) * (p.s === 0 ? 0.4 : 1) * 60 / MT);
        if (p.cd > 0) p.cd -= DT;
        if (p.semDrible > 0) p.semDrible -= DT;
        if (p.drib) {
          if (st.dono !== i) p.drib = null;
          else if (p.drib.falhou && (p.drib.t -= DT) <= p.drib.t0 * 0.5) fintaErrada(i);
          else if (!p.drib.falhou && (p.drib.t -= DT) <= 0) { // passou pelo marcador
            var ob = jog[p.drib.o]; ob.cd = Math.max(ob.cd, 0.9);
            var dr = dadosJog(i); dr.outro = J(ob).nome; dr.alvo = jog.indexOf(ob); dr.tipoDrible = p.drib.tipo || 'corte'; dr.finta = p.drib.finta; evento('drible', dr); stats[p.t].dribles = (stats[p.t].dribles || 0) + 1;
            if (p.drib.finta) stats[p.t].fintas = (stats[p.t].fintas || 0) + 1;
            p.drib = null; p.dec = 0.15;
          }
        }
        if (p.mergulho) {
          var m = p.mergulho; m.t += DT;
          if (!st.chute || st.fase !== 'jogo') p.mergulho = null;
          else if (m.t > m.reacao) {
            var fr = clamp((m.t - m.reacao) / m.voo, 0, 1);
            p.x = m.x0 + (m.x - m.x0) * fr; p.y = m.y0 + (m.y - m.y0) * fr; p.vx = 0; p.vy = (m.y - m.y0) / m.voo;
            continue;
          }
        }
        if (p.caido > 0) { p.caido -= DT; p.vx = p.vy = 0; continue; }
        var alvo;
        if (st.dono === i) {
          decidirComBola(p);
          if (st.dono !== i) { var b0 = posicaoBase(p); alvo = [b0[0], b0[1], 0]; }
          else if (p.drib) {
            var dd0 = dirTime(p.t), turbo = 1.12 * (1 + (Hab.velocidadeConduzindo(J(p)) - 1) * 0.5);
            // finta de virar (roleta, Cruyff, pisada, corte cruzado) sai pro lado; as outras passam reto pelo marcador
            if (p.drib.virada) alvo = [clamp(p.x + dd0 * 1.5 * escala, -MW + 1.5, MW - 1.5), clamp(p.y + p.drib.lado * 6 * escala, -MH + 1.5, MH - 1.5), 1, turbo];
            else alvo = [clamp(p.x + dd0 * 6 * escala, -MW + 1.5, MW - 1.5), clamp(p.y + p.drib.lado * 3.2 * escala, -MH + 1.5, MH - 1.5), 1, turbo];
          }
          else { alvo = p.s === 0 ? [p.x, p.y, 0] : alvoConducao(p); if (p.s !== 0) alvo[3] = 1 + (Hab.velocidadeConduzindo(J(p)) - 1) * 0.4; }
        } else alvo = alvoSemBola(p);
        if (alvosR4) alvosR4.push([p, alvo]); else mover(p, alvo[0], alvo[1], alvo[2], alvo[3]);
      }
      if (alvosR4) for (var ia = 0; ia < alvosR4.length; ia++) { var pa = alvosR4[ia][0], aa = alvosR4[ia][1]; mover(pa, aa[0], aa[1], aa[2], aa[3]); }
      atualizarBola();
      if (st.fase !== 'jogo') return;
      if (checarDisputa()) return;
      if (checarChute()) return;
      if (checarSaida()) return;
      checarControle();
      if (st.dono >= 0) stats[jog[st.dono].t].posseTicks++;
    }

    function passo() {
      if (st.fim) return gravarFrame();
      st.tick++;
      aplicarComandos();
      if (!st.troca && podeComecarTroca()) comecarTroca();
      if (st.troca) tratarTroca();
      else if (st.fase === 'parado' && st.reinicio && st.reinicio.busca) tratarBusca();
      else if (st.fase === 'parado') {
        var cf = R4 && st.caidoFalta && st.tick < st.caidoFalta.ate ? st.caidoFalta.i : -1;
        for (var i = 0; i < jog.length; i++) {
          if (i === cf) { jog[i].vx = jog[i].vy = 0; continue; } // caído: não anda enquanto levanta
          var a = alvoReinicio(jog[i]); mover(jog[i], a[0], a[1], a[2]);
        }
        st.timer -= DT;
        if (R4 && st.timer <= 0 && st.reinicio && st.reinicio.tipo !== 'saida') {
          // regras 4: só cobra com quem bate em cima da bola (e de pé); no máximo uns 8 s a mais de espera
          var rc = st.reinicio, cb = jog[rc.cob], ac = cb ? alvoReinicio(cb) : null;
          rc.esperaExtra = (rc.esperaExtra || 0) + DT;
          if (cb && rc.esperaExtra < 8 && (cf === rc.cob || dist(cb.x, cb.y, ac[0], ac[1]) > 0.7)) st.timer = 0.01;
        }
        if (st.timer <= 0) { st.caidoFalta = null; retomar(); }
      } else jogar();
      baixarTimers();
      subsDoComputador();
      atualizarArbitragem();
      controlarTempo();
      return gravarFrame();
    }

    // ----- começo -----
    iniciarReinicio('saida', st.saidaInicial, 0, 0, 2, -1);
    for (var q = 0; q < jog.length; q++) { var ps = posicaoSaida(jog[q], st.saidaInicial, st.reinicio.cob); jog[q].x = ps[0]; jog[q].y = ps[1]; }
    evento('inicio', {});
    for (var tt = 0; tt < 2; tt++) for (var ss = 0; ss < n; ss++) {
      var jj = times[tt].escalacao[ss];
      if (jj.criado) evento('estreia', { time: tt, idx: tt * n + ss, nome: jj.nome, numero: jj.numero, criado: true });
    }
    gravarFrame();

    // ----- leitura do estado (para tela, narração e leitores de tela) -----
    function info() {
      return {
        versao: VERSAO, n: n, campo: C, semente: semente, minutoTicks: MT, extras: EXTRAS, idxExtras: 5 + n * 4 + 3, gandulas: GANDULAS.map(function (g) { return [r2(g[0]), r2(g[1])]; }), duracaoSeg: duracaoSeg, totalTicks: totalTicks,
        times: times.map(function (T) {
          return { nome: T.nome, sigla: T.sigla, cores: T.cores, formacao: T.formacao, mentalidade: T.mentalidade, subs: T.subs, estadio: T.estadio, uniforme: T.uniforme, cidade: T.cidade, estado: T.estado,
                   pressao: T.pressao, estiloPasse: T.estiloPasse, linha: T.linha, finalizacao: T.finalizacao, ataque: T.ataque, defesaFoco: T.defesaFoco, insta: T.insta, slots: T.slots.map(function (x) { return x.slice(); }),
                   escalacao: T.escalacao.map(copiaJog), reservas: T.reservas.map(copiaJog) };
        })
      };
    }
    function copiaJog(j) { return { id: j.id, nome: j.nome, pos: j.pos, numero: j.numero, img: j.img, alt: j.alt, criado: j.criado, atr: j.atr, ovr: j.ovr, visual: j.visual, idade: j.idade }; }
    function estado() {
      var tot = stats[0].posseTicks + stats[1].posseTicks || 1;
      return { tick: st.tick, minuto: minutoAtual(), minutoExtra: minutoExtra(), segJogo: segJogo(), acrescimo: st.acrescimo, relogio: relogio(), placar: st.placar.slice(), fase: st.fase, fim: st.fim,
               expulsos: jog.filter(function (q) { return q.expulso; }).map(function (q) { return q.i; }),
               trocando: !!st.troca, trocasPendentes: st.trocasPendentes.length,
               dono: st.dono, segundoTempo: st.segundoTempo, buscando: !!(st.reinicio && st.reinicio.busca && !st.reinicio.carrega),
               posse: [Math.round(stats[0].posseTicks / tot * 100), Math.round(stats[1].posseTicks / tot * 100)] };
    }
    function situacao() {
      var e = estado(), base = minutoAtual() + ' minutos. ' + placarTexto() + '. ';
      if (st.fim) return 'Jogo encerrado. ' + placarTexto() + '.';
      if (st.fase === 'parado' && st.reinicio) {
        var nomes = { saida: 'Saída de bola', lateral: 'Lateral', escanteio: 'Escanteio', tiro_de_meta: 'Tiro de meta', falta: st.reinicio.direta ? 'Falta perigosa, cobrança direta,' : 'Falta', penalti: 'Pênalti' };
        return base + (nomes[st.reinicio.tipo] || 'Bola parada') + ' pro ' + times[st.reinicio.time].nome + '.';
      }
      if (st.dono < 0) return base + 'Bola dividida, sem dono.';
      var p = jog[st.dono], j = J(p), d = dirTime(p.t);
      var prog = (p.x * d + MW) / W;
      var zona = prog < 0.33 ? 'no campo de defesa' : (prog < 0.66 ? 'no meio-campo' : 'no ataque');
      if ((p.x * d) > MW - C.area && Math.abs(p.y) < C.area * 1.25) zona = 'dentro da área';
      var lat = p.y * d;
      var lado = lat > H / 6 ? ', pela esquerda' : (lat < -H / 6 ? ', pela direita' : ', pelo meio');
      return base + j.nome + ', do ' + times[p.t].nome + ', está com a bola ' + zona + lado + '. Posse: ' +
        times[0].sigla + ' ' + e.posse[0] + '%, ' + times[1].sigla + ' ' + e.posse[1] + '%.';
    }
    function resumo() {
      var gols = eventos.filter(function (e) { return e.tipo === 'gol'; });
      var e = estado();
      return {
        placar: st.placar.slice(), placarTexto: placarTexto(),
        casa: times[0].nome, fora: times[1].nome,
        gols: gols.map(function (g) { return { min: g.min, minTexto: g.minTexto, nome: g.nome, id: g.id, time: g.time, contra: !!g.contra, criado: g.criado, assist: g.assist || '', assistId: g.assistId || '' }; }),
        posse: e.posse, stats: JSON.parse(JSON.stringify(stats)),
        cartoes: cartoesLista.map(function (c) { return { min: c.min, minTexto: c.minTexto, nome: c.nome, time: c.time, cor: c.cor, segundo: c.segundo, id: c.id }; }),
        estreias: eventos.filter(function (x) { return x.tipo === 'estreia'; }).map(function (x) { return { nome: x.nome, time: x.time }; })
      };
    }

    return {
      passo: passo,
      rodarAteFim: function () { while (!st.fim) passo(); return this; },
      comando: function (c) { if (c && typeof c === 'object') fila.push(JSON.parse(JSON.stringify(c))); },
      eventos: eventos, frames: frames, comandosAplicados: comandosAplicados,
      info: info, estado: estado, situacao: situacao, resumo: resumo,
      n: n, campo: C, totalTicks: totalTicks, semente: semente, duracaoSeg: duracaoSeg
    };
  }

  function simularCompleta(op) { return criarPartida(op).rodarAteFim(); }
  // os números que vêm no fim de cada quadro, depois do gandula (versão 0.4.0)
  // regras 4: depois dos EXTRAS, um campo a mais: quem está tentando finta agora (idx * 32 + tipo; -1 = ninguém).
  // O 3D usa pra mostrar a finta desde o começo (e quando dá errado, a bola escapando). Quadro antigo não tem.
  var TIPOS_FINTA = ['corte', 'arrancada', 'finta-chute', 'giro-cruyff', 'chapeu', 'pedalada', 'caneta', 'toque-duplo', 'ginga', 'rabona', 'roleta', 'corte-cruzado', 'pisada', 'elastico',
                     'calcanhar', 'arrastada', 'lambreta', 'meia-lua', 'drible-da-vaca', 'chaleira'];
  var EXTRAS = ['segJogo', 'periodo', 'acrescimo', 'arbX', 'arbY', 'ass0X', 'ass1X', 'bandeira0', 'bandeira1', 'cartao', 'reinicio', 'lateral', 'expulsos', 'cabeceio'];
  function lerExtras(f, n) {
    var b = 5 + n * 4 + 3, o = {};
    if (!f || f.length < b + EXTRAS.length) return null; // quadro antigo (antes do juiz)
    for (var i = 0; i < EXTRAS.length; i++) o[EXTRAS[i]] = f[b + i];
    return o;
  }
  function textoRelogio(seg) { seg = Math.max(0, Math.floor(seg)); var mm = Math.floor(seg / 60), ss = seg % 60; return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss; }

  return {
    VERSAO: VERSAO, REGRAS: 4, DT: DT, CHAVES_TATICA: CHAVES_TATICA, PADRAO_TATICA: PADRAO_TATICA, NOME_TATICA: NOME_TATICA, NOME_VALOR: NOME_VALOR, CAMPOS: CAMPOS, FORMACOES: FORMACOES, POSICOES: POSICOES, NOME_POSICAO: NOME_POSICAO,
    MENTALIDADES: MENTALIDADES, TATICAS: TATICAS, FORMACOES: FORMACOES, overall: overall, ovrNaPosicao: ovrNaPosicao, fatorPosicao: fatorPosicao, encaixe: encaixe, FATOR_POS: FATOR_POS, COMPAT: COMPAT, mulberry32: mulberry32, hashTexto: hashTexto, atributosPadrao: atributosPadrao,
    normalizarPos: normalizarPos, normalizarJogador: normalizarJogador, criarPartida: criarPartida, simularCompleta: simularCompleta,
    EXTRAS: EXTRAS, TIPOS_FINTA: TIPOS_FINTA, lerExtras: lerExtras, textoRelogio: textoRelogio
  };
});
