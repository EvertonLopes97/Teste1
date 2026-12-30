/*
 * Liga HubLab RP: nomes em português dos movimentos convertidos do Gameplay Football / League-Soccer (Apache-2.0),
 * o grupo de cada um e a escolha do movimento certo pra cada lance do jogo 3D.
 * Os dados dos movimentos estão em modelos/movimentos-gf.js; quem toca é o atleta3d.js (tocarGF).
 * Funciona no navegador e no Node (testes).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaMovimentos = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var GRUPOS = {
    movement: 'Andar e correr', movement_special: 'Goleiro com a bola e levantar', templates: 'Passada base',
    ballcontrol: 'Domínio', trap: 'Matar a bola', pass: 'Passe', highpass: 'Lançamento e cruzamento', shot: 'Chute',
    deflect: 'Goleiro: defesa', interfere: 'Disputa e corte', sliding: 'Carrinho', trip: 'Contato e queda',
    celebration: 'Comemoração', special: 'Juiz'
  };
  var PALAVRAS = [
    [/\bidle\b/, 'parado'], [/\bwalk\b/, 'andando'], [/\bsprint\b/, 'em pique'], [/\bdribble\b/, 'conduzindo'],
    [/highballs/, 'bola alta'], [/lastditch/, 'no último instante'], [/nonbase/, ''], [/angled|newangles/, ''], [/special/, ''],
    [/headerdive/, 'peixinho de cabeça'], [/header_jump_backwards/, 'de cabeça pulando pra trás'], [/header_jump_forwards/, 'de cabeça pulando pra frente'],
    [/header_jump/, 'de cabeça pulando'], [/header/, 'de cabeça'], [/bicycle/, 'bicicleta'], [/zidane/, 'girando com a bola'],
    [/throw/, 'arremesso lateral'], [/showcard/, 'mostrando o cartão'], [/holdball/, 'segurando a bola'], [/deflect/, 'espalmando'],
    [/stand_up_from_back/, 'levantando de costas'], [/stand_up_from_front/, 'levantando de frente'], [/back_to_front/, 'virando'],
    [/protectback/, 'protegendo a bola de costas'], [/protectfront/, 'protegendo a bola de frente'], [/protectside/, 'protegendo a bola de lado'],
    [/sidebump/, 'trombada de lado'], [/bump/, 'esbarrão'], [/side_behind/, 'por trás, de lado'], [/trip_t1/, 'desequilíbrio'], [/trip_t2/, 'tropeção'], [/trip_t3/, 'queda'],
    [/chest_jump/, 'de peito pulando'], [/chest/, 'de peito'], [/crotch/, 'de coxa'], [/knee|kneeheight/, 'na altura do joelho'], [/trunk/, 'na altura do peito'],
    [/midheight/, 'meia altura'], [/ground/, 'rasteira'], [/high/, 'no alto'], [/reach/, 'esticando'], [/stretch/, 'esticando'], [/slide/, 'de carrinho'],
    [/happy_extreme/, 'muito feliz'], [/happy_normal/, 'feliz'], [/sad_normal/, 'triste'], [/accel/, 'acelerando'], [/decel/, 'freando'],
    [/turn/, 'virando'], [/2step/, 'em dois passos'], [/long/, 'longo'], [/short/, 'curto'], [/close/, 'perto'], [/far/, 'longe'], [/left/, 'pra esquerda'],
    [/strongfoot/, 'pé bom'], [/ballside/, 'do lado da bola'], [/front/, 'de frente'], [/side/, 'de lado'], [/frombehind/, 'vindo de trás'], [/fromabove/, 'vindo de cima'],
    [/fromside/, 'vindo de lado'], [/ballfrombelow/, 'vindo de baixo'], [/jump/, 'pulando']
  ];
  function extra(id) { for (var i = 0; i < EXTRAS.length; i++) if (EXTRAS[i].id === id) return EXTRAS[i]; return null; }
  function grupo(nome) { return String(nome).split('/')[0]; }
  function angulo(nome) { var m = String(nome).match(/(?:^|[\/_ ])(\d{3})(?=[_.]|$)/); return m ? parseInt(m[1], 10) : 0; }
  function nomePT(nome) {
    var g = grupo(nome), resto = String(nome).split('/').slice(1).join(' ').toLowerCase(), ditos = [], usados = {};
    PALAVRAS.forEach(function (p) { if (p[0].test(resto) && !usados[p[1]]) { usados[p[1]] = 1; if (p[1]) ditos.push(p[1]); resto = resto.replace(p[0], ' '); } });
    var a = angulo(nome), txt = (GRUPOS[g] || g) + (ditos.length ? ': ' + ditos.join(', ') : '');
    if (a && g !== 'celebration' && g !== 'special') txt += ' (' + a + '°)';
    return txt;
  }
  // escolha do movimento por lance: estado de corrida (parado, andando, em pique, conduzindo) e uma variação
  function estado(vel, comBola) { return comBola ? (vel > 1.2 ? 'dribble' : 'idle') : vel < 0.8 ? 'idle' : vel < 4.6 ? 'walk' : 'sprint'; }
  function escolher(lista, filtro, semente) {
    var l = lista.filter(filtro); if (!l.length) return null;
    var h = 0, s = String(semente || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return l[h % l.length];
  }
  // lance: 'passe', 'passeAlto', 'cabeceio', 'chute', 'chuteForte', 'dominio', 'matarAlta', 'defesaSegura', 'defesaEspalma',
  // 'corte', 'carrinho', 'falta', 'protege', 'virada', 'comemora', 'triste', 'cartao', 'levantar', 'lateral'
  // ctx: { vel, comBola, altura (da bola, m), angulo (graus de 0 a 180 entre o corpo e o alvo), lado (-1 ou 1), semente }
  function paraLance(lista, lance, ctx) {
    ctx = ctx || {}; var st = estado(ctx.vel || 0, !!ctx.comBola), sm = ctx.semente, alt = ctx.altura || 0, ang = ctx.angulo || 0;
    function tem(re) { return function (n) { return re.test(n); }; }
    function perto(n) { return Math.abs(angulo(n) - ang) <= 50; }
    var em = function (g) { return function (n) { return n.indexOf(g + '/') === 0; }; };
    var c = null;
    switch (lance) {
      case 'passe': c = escolher(lista, function (n) { return em('pass')(n) && n.indexOf('/' + st + '/') > 0 && !/header|throw|lastditch|kneeheight/.test(n) && perto(n); }, sm)
                     || escolher(lista, function (n) { return em('pass')(n) && n.indexOf('/' + st + '/') > 0 && !/header|throw|lastditch/.test(n); }, sm); break;
      case 'passeAlto': c = escolher(lista, function (n) { return em('highpass')(n) && n.indexOf('/' + st + '/') > 0 && !/throw/.test(n); }, sm) || escolher(lista, function (n) { return em('highpass')(n) && !/throw/.test(n); }, sm); break;
      case 'lateral': c = escolher(lista, tem(/^highpass\/.*throw|^pass\/.*throw/), sm); break;
      case 'cabeceio': c = alt > 1.9 ? escolher(lista, tem(/header_jump|interfere\/.*header_jump/), sm) : escolher(lista, tem(/^pass\/.*header(?!_jump)|^shot\/.*header/), sm); break;
      case 'chute': if (ang > 110) c = escolher(lista, tem(/^shot\/.*angled\/D135/), sm); if (c) break; c = escolher(lista, function (n) { return em('shot')(n) && n.indexOf('/' + (st === 'dribble' ? 'sprint' : st) + '/') > 0 && !/bicycle|headerdive|header/.test(n); }, sm)
                     || escolher(lista, function (n) { return em('shot')(n) && !/bicycle|headerdive|header/.test(n); }, sm); break;
      case 'bicicleta': c = 'shot/idle/180_bicycle'; break;
      case 'peixinho': c = 'shot/sprint/000_headerdive'; break;
      case 'dominio': c = escolher(lista, function (n) { return em('ballcontrol')(n) && n.indexOf('/' + (st === 'dribble' ? 'walk' : st) + '/') > 0 && perto(n); }, sm) || escolher(lista, em('ballcontrol'), sm); break;
      case 'matarAlta': c = escolher(lista, function (n) { return em('trap')(n) && /highballs/.test(n) && (alt > 1.2 ? /chest/.test(n) : /knee|crotch/.test(n)); }, sm) || escolher(lista, tem(/^trap\/.*highballs/), sm); break;
      case 'matar': c = escolher(lista, function (n) { return em('trap')(n) && !/highballs/.test(n) && n.indexOf('/' + (st === 'dribble' ? 'walk' : st) + '/') > 0; }, sm) || escolher(lista, em('trap'), sm); break;
      case 'defesaSegura': c = escolher(lista, function (n) { return em('deflect')(n) && /holdball/.test(n) && (alt < 0.4 ? /ground/.test(n) : alt < 0.8 ? /knee/.test(n) : alt < 1.5 ? /trunk|midheight/.test(n) : /high/.test(n)); }, sm) || escolher(lista, tem(/^deflect\/.*holdball/), sm); break;
      case 'defesaEspalma': c = escolher(lista, function (n) { return em('deflect')(n) && /deflect/.test(n.split('/').pop()) && (alt < 0.5 ? /ground/.test(n) : alt < 1.6 ? /midheight|trunk|knee/.test(n) : /high/.test(n)); }, sm) || escolher(lista, tem(/^deflect\/.*deflect/), sm); break;
      // mergulho pro lado (os de 90 graus do Gameplay Football caem pra direita do goleiro; pra esquerda sai espelhado)
      case 'defesaLado': c = escolher(lista, function (n) { return em('deflect')(n) && /\/090_/.test(n) && /deflect_far|holdball_close/.test(n) && (alt < 0.5 ? /ground/.test(n) : alt < 1.5 ? /midheight|trunk/.test(n) : /high/.test(n)); }, sm)
                       || escolher(lista, function (n) { return em('deflect')(n) && /\/090_/.test(n) && /deflect_far/.test(n); }, sm); break;
      // 30/12: os que nunca apareciam: passe no sufoco (marcador colado), arrancada saindo parado e freada do pique
      case 'passeApertado': c = escolher(lista, function (n) { return em('pass')(n) && /lastditch|nonbase\/.*kneeheight/.test(n) && (st === 'idle' ? /\/(idle|walk)\//.test(n) : n.indexOf('/' + st + '/') > 0 || /\/walk\//.test(n)); }, sm) || escolher(lista, tem(/^pass\/.*lastditch/), sm); break;
      case 'arranque': c = escolher(lista, tem(/^movement\/(idle|walk)\/(angled\/)?(newangles\/)?[^/]*accel/), sm); break;
      case 'freada': c = escolher(lista, tem(/^movement\/sprint\/(newangles\/)?[^/]*(decel|idlelevel1)|^movement\/idle\/000_idlelevel1/), sm); break;
      case 'corte': c = escolher(lista, function (n) { return em('interfere')(n) && (alt > 1.6 ? /header/.test(n) : !/header/.test(n)); }, sm); break;
      case 'carrinho': c = escolher(lista, function (n) { return em('sliding')(n) && n.indexOf('/' + st + '/') > 0; }, sm) || escolher(lista, em('sliding'), sm); break;
      case 'falta': c = escolher(lista, function (n) { return em('trip')(n) && /trip_t[23]/.test(n) && n.indexOf('/' + (st === 'idle' ? 'idle' : st === 'dribble' ? 'dribble' : 'sprint') + '/') > 0; }, sm) || escolher(lista, tem(/^trip\/trip_t[23]/), sm); break;
      case 'esbarrao': c = escolher(lista, tem(/^trip\/trip_t1\/.*(bump|decel)/), sm); break;
      case 'protege': c = escolher(lista, tem(/^trip\/trip_t1\/.*protect/), sm); break;
      case 'virada': c = escolher(lista, function (n) { return em('movement')(n) && n.indexOf('/' + st + '/') > 0 && perto(n) && angulo(n) >= 45; }, sm); break;
      case 'goleiroComBola': c = escolher(lista, tem(/^movement_special\/.*holdball/), sm); break;
      case 'levantar': c = escolher(lista, tem(ctx.deCostas ? /stand_up_from_back/ : /stand_up_from_front(?!_holdball)/), sm); break;
      case 'comemora': c = (ctx.forte ? 'celebration/happy_extreme/000_decel_decel' : 'celebration/happy_normal/000'); break;
      case 'triste': c = 'celebration/sad_normal/000'; break;
      case 'cartao': c = 'special/000_showcard'; break;
    }
    return c && lista.indexOf(c) >= 0 ? c : null;
  }
  // movimentos engatilhados: lances que o jogo já reconhece mas que ainda não têm movimento próprio.
  // Quando chegar um pacote com o movimento (mesmo formato do conversor), é só pôr o nome do arquivo aqui.
  var EXTRAS = [
    { id: 'rabona', nome: 'Rabona (cruzar por trás da perna)', lance: 'passeAlto', usaHoje: 'highpass/walk/045_air_left' },
    { id: 'letra', nome: 'Chute de letra', lance: 'chute', usaHoje: 'shot/walk/180_turn' },
    { id: 'elastico', nome: 'Elástico', lance: 'drible', usaHoje: 'movement/dribble/angled/newangles/D135_to_D045_045_left' },
    { id: 'pedalada', nome: 'Pedalada', lance: 'drible', usaHoje: 'movement/dribble/angled/D045' },
    { id: 'chapeu', nome: 'Chapéu', lance: 'drible', usaHoje: 'trap/walk/highballs/000_knee' },
    { id: 'caneta', nome: 'Caneta', lance: 'drible', usaHoje: 'movement/dribble/045_decel' },
    { id: 'toque-duplo', nome: 'Toque duplo', lance: 'drible', usaHoje: 'movement/dribble/angled/D045_decel' },
    { id: 'ginga', nome: 'Ginga de corpo', lance: 'drible', usaHoje: 'movement/dribble/angled/D135_decel' },
    { id: 'finta-chute', nome: 'Finta de chute', lance: 'drible', usaHoje: 'shot/walk/010_short' },
    { id: 'giro-cruyff', nome: 'Giro de Cruyff', lance: 'drible', usaHoje: 'movement/dribble/180_decel' },
    { id: 'roleta', nome: 'Roleta', lance: 'drible', usaHoje: 'shot/dribble/090_zidane' },
    { id: 'corte-cruzado', nome: 'Corte cruzado', lance: 'drible', usaHoje: 'movement/dribble/135_decel' },
    { id: 'pisada', nome: 'Pisada na bola', lance: 'drible', usaHoje: 'movement/dribble/090_decel' },
    { id: 'reposicaoMao', nome: 'Goleiro repondo com a mão', lance: 'reposicao', usaHoje: 'highpass/idle/special/000_throw' },
    { id: 'tiroDeMeta', nome: 'Tiro de meta caprichado', lance: 'tiroDeMeta', usaHoje: 'highpass/idle/000_long' },
    { id: 'joelhada', nome: 'Comemoração de joelho na grama', lance: 'comemora', usaHoje: 'celebration/happy_extreme/000_decel_decel' },
    { id: 'aviaozinho', nome: 'Comemoração de aviãozinho', lance: 'comemora', usaHoje: 'celebration/happy_normal/000' },
    { id: 'reclamaJuiz', nome: 'Reclamar com o juiz de mãos abertas', lance: 'reclama', usaHoje: null },
    { id: 'aquecimento', nome: 'Aquecimento na beira do campo', lance: 'banco', usaHoje: null }
  ];
  // só o detalhe, sem o nome do grupo (pra legenda que já mostra o grupo em cima)
  function detalhePT(nome) { var g = GRUPOS[grupo(nome)] || '', t = nomePT(nome); return t.indexOf(g + ': ') === 0 ? t.slice(g.length + 2) : (t === g ? '' : t.replace(g, '').trim()); }
  return { GRUPOS: GRUPOS, grupo: grupo, nomePT: nomePT, detalhePT: detalhePT, angulo: angulo, paraLance: paraLance, EXTRAS: EXTRAS, extra: extra };
});
