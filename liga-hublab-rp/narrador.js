/*
 * Liga HubLab RP — narrador com banco de falas (estilo jogo de videogame, falas próprias da liga).
 * Cada fala tem lacunas que o jogo preenche na hora: {nome} {outro} {time} {adv} {placar} {min} {estadio} {patro}.
 * A fala é escolhida pelo lance e pela situação (abre o placar, empata, vira, goleada, fim de jogo...).
 * A escolha usa o número do lance, então todo mundo que assiste o mesmo jogo ouve a mesma fala.
 * Pra gravar com a sua voz: node ferramentas/lista_falas.js gera a lista de tudo que precisa ser gravado.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaNarrador = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var F = {
    inicio: [
      'Bola rolando no {estadio}! {time} e {adv}, valendo pela Liga HubLab RP.',
      'Começa o jogo! De um lado o {time}, do outro o {adv}. Que vença o melhor, uai!',
      'Apita o árbitro e a bola tá rolando. {time} contra {adv}, transmissão com oferecimento de {patro}.'
    ],
    passe: [
      '{nome} toca pra {outro}.', '{nome} rola pra {outro}.', '{nome} encontra {outro}.', 'Com {nome}... passa pra {outro}.',
      '{nome} de primeira pra {outro}.', '{nome} ajeita pra {outro}.'
    ],
    passe_longo: ['{nome} lança {outro}!', '{nome} vira o jogo pra {outro}.', 'Bola longa de {nome} procurando {outro}.'],
    cruzamento: ['{nome} cruza na área!', 'Levantou {nome}, bola na área procurando {outro}!', '{nome} manda pra área!'],
    gol_abre: [
      'GOOOL! É do {time}! {nome} abre o placar aos {min} minutos!',
      'GOOOOL! {nome}! Saiu o primeiro, {time} na frente!',
      'É GOL! {nome} estufa a rede e o {time} sai na frente: {placar}!'
    ],
    gol_empata: [
      'GOOOL! Tá empatado! {nome} deixa tudo igual: {placar}!',
      'GOL DO {time}! {nome} empata e o jogo pega fogo!',
      'GOOOL! {nome} não deixou barato: empate do {time}!'
    ],
    gol_vira: [
      'GOOOL! VIROU! {nome} coloca o {time} na frente: {placar}!',
      'É DE VIRADA! {nome}! O {time} passa à frente!'
    ],
    gol_amplia: [
      'GOOOL! {nome} amplia pro {time}: {placar}!',
      'Mais um do {time}! {nome} deixa o seu e faz {placar}!',
      'GOOOL! {nome} aumenta a vantagem do {time}!'
    ],
    gol_diminui: [
      'GOOOL! {nome} diminui pro {time}: {placar}. Ainda tem jogo!',
      'GOL DO {time}! {nome} põe fogo na partida: {placar}!'
    ],
    gol_goleada: [
      'GOOOL! É goleada! {nome} faz mais um: {placar}!',
      'De novo! {nome}! O {time} passeia: {placar}!'
    ],
    gol_final: [
      'NO FINALZINHO! GOOOL DE {nome}! Aos {min} minutos: {placar}!',
      'GOOOL NOS ACRÉSCIMOS DO TEMPO! {nome}! Que drama: {placar}!'
    ],
    gol_contra: [
      'Gol contra! {nome} tenta cortar e manda pro próprio gol. {placar}.',
      'Que azar! {nome} desvia contra o próprio patrimônio: {placar}.'
    ],
    gol_criado: ['E é o jogador da torcida! {nome} deixa o seu! {placar}!'],
    defesa: ['{nome} bate e {outro} defende!', 'Chutou {nome}... {outro} segura firme!', 'Que defesa de {outro}! {nome} quase marcou!',
             '{nome} arrisca, {outro} encaixa.'],
    espalmada: ['{outro} espalma pra escanteio o chute de {nome}!', 'Voou {outro}! Mandou pra fora a bomba de {nome}!'],
    trave: ['NA TRAVE! {nome} carimbou o poste!', 'Uh! {nome} acerta a trave!', 'Bateu na trave! Por pouco, {nome}!'],
    chute_fora: ['{nome} finaliza pra fora.', '{nome} arrisca e a bola passa longe.', 'Isola {nome}!', '{nome} bate, mas não acerta o gol.'],
    bloqueio: ['{nome} se joga e bloqueia o chute!', 'Bloqueio de {nome}! Salvou o {time}!'],
    desarme: ['{nome} desarma {outro}!', 'Chegou junto {nome} e tomou a bola de {outro}.', 'Desarme limpo de {nome}!'],
    interceptacao: ['{nome} intercepta o passe.', 'Leu a jogada {nome} e cortou.'],
    falta: ['Falta de {nome} em {outro}.', '{nome} chega atrasado em {outro}. Falta.'],
    escanteio: ['Escanteio pro {time}.', 'Vai ter escanteio pro {time}.'],
    lateral: ['Lateral pro {time}.', 'Bola pra fora, lateral do {time}.'],
    tiro_de_meta: ['Tiro de meta pro {time}.', 'Saiu pela linha de fundo. Tiro de meta.'],
    substituicao: ['Mexe o {time}: sai {outro}, entra {nome}.', 'Substituição no {time}. Entra {nome} no lugar de {outro}.'],
    intervalo: ['Fim do primeiro tempo: {placar}. Intervalo com oferecimento de {patro}.', 'Termina a primeira etapa: {placar}. Volta já!'],
    fim: ['Fim de jogo! {placar}.', 'Acabou! Placar final: {placar}. Valeu, torcida da Liga HubLab RP!', 'Apita o árbitro, fim de papo: {placar}.'],
    estreia: ['Estreia de {nome}, camisa {numero}, jogador criado pela torcida, no {time}.'],
    tatica: [], mentalidade: [], penalti: ['PÊNALTI pro {time}!', 'Marcou pênalti! Chance de ouro pro {time}.'],
    patrocinio: ['Esta transmissão tem o oferecimento de {patro}.', 'Liga HubLab RP, com {patro}.', '{patro}: patrocinador oficial da Liga HubLab RP.']
  };

  function hash(s) { var h = 2166136261 >>> 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function preencher(t, d) { return t.replace(/\{(\w+)\}/g, function (_, k) { return d[k] === undefined || d[k] === '' ? '' : String(d[k]); }).replace(/\s+/g, ' ').trim(); }
  function escolher(lista, semente) { return lista.length ? lista[semente % lista.length] : ''; }

  // ev: evento do simulador; ctx: { times: [{nome, sigla, estadio}], patrocinios: [...] }
  function grupoDoGol(ev) {
    var p = ev.placar || [0, 0], t = ev.time, meu = p[t], dele = p[1 - t];
    if (ev.contra) return 'gol_contra';
    if (ev.criado) return 'gol_criado';
    if (ev.min >= 86) return 'gol_final';
    if (meu + dele === 1) return 'gol_abre';
    if (meu === dele) return 'gol_empata';
    if (meu === dele + 1 && meu >= 2 && dele >= 1 && ev.virada) return 'gol_vira';
    if (meu - dele >= 3) return 'gol_goleada';
    if (meu < dele) return 'gol_diminui';
    return 'gol_amplia';
  }
  var historico = {}; // por partida: pra saber se foi virada
  function frase(ev, ctx) {
    ctx = ctx || {};
    var times = ctx.times || [{ nome: 'Mandante' }, { nome: 'Visitante' }];
    var t = ev.time >= 0 ? ev.time : 0;
    var patros = ctx.patrocinios && ctx.patrocinios.length ? ctx.patrocinios : ['HubLab Agency'];
    var d = {
      nome: ev.nome, outro: ev.outro || '', numero: ev.numero || '', min: ev.min,
      time: (times[t] || {}).nome, adv: (times[1 - t] || {}).nome,
      placar: ev.placar ? (times[0].sigla || times[0].nome) + ' ' + ev.placar[0] + ' x ' + ev.placar[1] + ' ' + (times[1].sigla || times[1].nome) : '',
      estadio: ((times[0] || {}).estadio && times[0].estadio.nome) || 'estádio',
      patro: patros[hash('p' + ev.k) % patros.length]
    };
    var grupo = ev.tipo;
    if (ev.tipo === 'gol') {
      var chave = ctx.idPartida || 'x', h = historico[chave] = historico[chave] || { lider: -1 };
      var p = ev.placar || [0, 0], antes = p.slice(); antes[ev.time]--;
      ev.virada = h.lider === 1 - ev.time && antes[ev.time] === antes[1 - ev.time];
      grupo = grupoDoGol(ev);
      h.lider = p[0] > p[1] ? 0 : p[1] > p[0] ? 1 : -1;
      if (ev.contra) { d.time = (times[ev.time] || {}).nome; }
    }
    if (ev.tipo === 'passe') grupo = ev.cruzamento ? 'cruzamento' : ev.longo ? 'passe_longo' : 'passe';
    ev.grupoFala = grupo;
    var lista = F[grupo];
    if (!lista || !lista.length) return ev.texto || '';
    return preencher(escolher(lista, hash(ev.k + '|' + ev.tipo + '|' + ev.idx)), d);
  }
  // fala de patrocínio de tempos em tempos (a cada ~15 minutos de jogo)
  function chamadaPatrocinio(minuto, ctx) {
    var patros = ctx && ctx.patrocinios && ctx.patrocinios.length ? ctx.patrocinios : ['HubLab Agency'];
    var nome = patros[Math.floor(minuto / 15) % patros.length];
    var cfg = (ctx && ctx.config || []).filter(function (c) { return c.nome === nome; })[0];
    if (ctx) ctx.escolhido = nome;
    if (cfg && cfg.chamada) return cfg.chamada;
    return preencher(escolher(F.patrocinio, minuto), { patro: nome });
  }
  function todas() { // tudo que dá pra gravar com voz própria (as lacunas viram trechos separados)
    var out = [];
    Object.keys(F).forEach(function (g) { F[g].forEach(function (t, i) { out.push({ grupo: g, n: i + 1, texto: t }); }); });
    return out;
  }

  return { FALAS: F, frase: frase, chamadaPatrocinio: chamadaPatrocinio, todas: todas, preencher: preencher };
});
