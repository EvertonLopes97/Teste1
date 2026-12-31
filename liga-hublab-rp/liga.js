/*
 * Liga HubLab RP — gestão da liga (caixa, estádio, mercado, calendário, energia, lesões, amistosos e time fantasia).
 * Funciona igual no navegador (window.LigaGestao) e no servidor (require('./liga.js')).
 * Tudo aqui é dinheiro de mentira (HL$). Nada cobra ninguém: compra com dinheiro de verdade é só ideia, não existe aqui.
 * Desenho próprio, inspirado no gênero "manager" de futebol; nada copiado de jogo nenhum.
 * O estado da liga é um objeto JSON simples: dá pra salvar em arquivo, localStorage ou banco.
 */
(function (raiz, fabrica) {
  var noNode = typeof module === 'object' && module.exports;
  var Sim = noNode ? require('./sim.js') : raiz.LigaSim;
  var LT = noNode ? require('./dados/times.js') : raiz.LigaTimes;
  var V = noNode ? require('./dados/visual.js') : raiz.LigaVisual;
  var COL = noNode ? require('./coletiva.js') : raiz.LigaColetiva;
  var api = fabrica(Sim, LT, V, COL);
  if (noNode) module.exports = api;
  if (raiz) raiz.LigaGestao = api;
})(typeof window !== 'undefined' ? window : null, function (Sim, LT, V, COL) {
  'use strict';

  var MOEDA = 'HL$';
  var CHAVES = ['vel', 'passe', 'chute', 'drible', 'defesa', 'goleiro'];
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function dinheiro(v) { return MOEDA + ' ' + Math.round(v).toLocaleString('pt-BR'); }

  // sorteio guardado no próprio estado: mesma liga + mesmas ações = mesmo resultado
  function rng(liga) {
    liga.sorteio = (liga.sorteio + 0x6D2B79F5) | 0;
    var t = liga.sorteio;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // ===================== estádio =====================
  // Cada setor tem nível 0 a 5. Arquibancadas dão lugar; o resto dá renda, fama e muda o visual do 3D.
  var SETORES = {
    norte: { nome: 'Arquibancada Norte (atrás do gol)', max: 5, lugares: [0, 1500, 3500, 6000, 9000, 12000] },
    sul: { nome: 'Arquibancada Sul (atrás do gol)', max: 5, lugares: [0, 1500, 3500, 6000, 9000, 12000] },
    leste: { nome: 'Arquibancada Leste (lateral)', max: 5, lugares: [0, 2500, 6000, 10000, 15000, 21000] },
    oeste: { nome: 'Arquibancada Oeste (lateral, com os bancos)', max: 5, lugares: [0, 2500, 6000, 10000, 15000, 21000] },
    cobertura: { nome: 'Cobertura', max: 3 },
    iluminacao: { nome: 'Refletores', max: 3 },
    telao: { nome: 'Telão', max: 2 },
    camarote: { nome: 'Camarotes', max: 3 },
    gramado: { nome: 'Gramado', max: 3 },
    loja: { nome: 'Lojinha do clube', max: 3 }
  };
  var CUSTO_BASE = { norte: 220000, sul: 220000, leste: 320000, oeste: 320000, cobertura: 450000, iluminacao: 250000,
                     telao: 300000, camarote: 380000, gramado: 160000, loja: 140000 };
  function estadioPadrao(nome, cores) {
    return { nome: nome || 'Estádio Municipal', nivel: 1, norte: 1, sul: 1, leste: 1, oeste: 1, cobertura: 0, iluminacao: 1,
             telao: 0, camarote: 0, gramado: 1, loja: 0,
             corAssento: (cores && cores.primaria) || '#1d4ed8', corAssento2: (cores && cores.secundaria) || '#ffffff',
             mosaico: 'listras', bandeiras: 1,
             pecas: { norte: 'reta', sul: 'reta', leste: 'reta', oeste: 'reta' }, cantos: { ne: 'aberto', no: 'aberto', se: 'aberto', so: 'aberto' } };
  }
  // estádio por peças (desenho em estadio-pecas.js): o formato é só visual, a capacidade continua vindo do nível
  var FORMAS_ESTADIO = ['reta', 'curva', 'ferradura', 'ingreme', 'baixaLarga', 'doisAneis', 'camarote', 'centroAlto', 'pontasAltas', 'arco'];
  var CANTOS_ESTADIO = ['aberto', 'reto', 'curvo', 'torre', 'placar'];
  var LUGARES_TELAO = ['norte', 'leste', 'sul', 'oeste', 'ne', 'se', 'so', 'no'];
  function capacidade(e) {
    var c = 0;
    ['norte', 'sul', 'leste', 'oeste'].forEach(function (s) { c += SETORES[s].lugares[clamp(e[s] | 0, 0, 5)]; });
    return c + (e.camarote | 0) * 400;
  }
  function nivelEstadio(e) { // resumo de 1 a 5 pro 3D e pra fama
    var soma = 0, n = 0;
    for (var s in SETORES) { soma += (e[s] | 0) / SETORES[s].max; n++; }
    return clamp(1 + Math.round(soma / n * 4), 1, 5);
  }
  function custoMelhoria(e, setor) {
    var nv = (e[setor] | 0) + 1;
    if (!SETORES[setor] || nv > SETORES[setor].max) return -1;
    return Math.round(CUSTO_BASE[setor] * 0.5 * Math.pow(nv, 1.5) / 1000) * 1000;
  }

  // ===================== jogadores =====================
  function atributos(j) { return Sim.normalizarJogador(j).atr; }
  function geral(j) { var x = Sim.normalizarJogador(j); return Sim.overall(x.atr, x.pos); } // o mesmo overall do jogo
  function valor(j) { // valor de mercado
    var g = geral(j), idade = j.idade || 25;
    var fatorIdade = idade <= 21 ? 1.35 : idade <= 26 ? 1.15 : idade <= 30 ? 1 : idade <= 33 ? 0.7 : 0.45;
    return Math.max(20000, Math.round(Math.pow(Math.max(g - 30, 1), 2.25) * 160 * fatorIdade / 1000) * 1000);
  }
  function salario(j) { // por rodada; salarioExtra vem de acerto com o jogador (ex.: troca de número)
    var base = Math.max(2000, Math.round(valor(j) / 160 / 100) * 100);
    return j.salarioExtra ? Math.max(1000, base + (j.salarioExtra | 0)) : base;
  }
  function prepararJogador(j) {
    if (j.energia === undefined) j.energia = 100;
    if (j.lesao === undefined) j.lesao = 0;
    if (j.vitamina === undefined) j.vitamina = 0;
    if (!j.atributos) j.atributos = atributos(j); // fixa os atributos: trocar de nome não muda o jogador
    var h = Sim.hashTexto(String(j.id || j.nome) + '|carreira');
    if (j.forma === undefined) j.forma = 60;                       // ritmo de jogo (0 a 100): sobe com treino e vitória
    if (j.contrato === undefined) j.contrato = 1 + h % 3;           // temporadas de contrato
    if (!j.estat) j.estat = { jogos: 0, gols: 0 };
    if (!Array.isArray(j.posicoes)) j.posicoes = [];                // posições que ele aprendeu treinando
    if (j.aprendendo === undefined) j.aprendendo = null;            // { pos, pts }: treino de posição em andamento
    if (j.potencial === undefined) {                                // até onde ele chega treinando
      var id = j.idade || 25, sobra = id <= 21 ? 8 + (h >>> 4) % 8 : id <= 25 ? 3 + (h >>> 4) % 6 : id <= 29 ? (h >>> 4) % 3 : 0;
      j.potencial = Math.min(95, geral(j) + sobra);
    }
    return j;
  }

  // ===================== criar liga =====================
  var CONFIG_PADRAO = {
    jogadoresPorTime: 11,
    duracaoSeg: 1200,          // tempo de bola rolando na tela (2 tempos de 10 min)
    intervaloTempoSeg: 300,    // pausa do intervalo (5 min)
    intervaloJogosSeg: 360,    // pausa entre um jogo e o próximo (6 min), pra comentar na live
    modoRodada: 'sequencial',  // 'sequencial' (um jogo depois do outro) ou 'simultaneo'
    inicio: '2026-12-22', hora: '20:00', dias: [2, 4], fuso: '-03:00', // terças e quintas às 20h (Brasília), estreia 22/12
    pularDatas: ['2026-12-24', '2026-12-31', '2027-02-09'],         // véspera de Natal, véspera de Ano Novo e Carnaval: sem jogo
    treinoPontos: 3,           // treinos por rodada (ideia do modo carreira do League-Soccer, Apache-2.0)
    precoIngresso: 30, premioVitoria: 120000, premioEmpate: 50000, patrocinioBase: 80000,
    cadastroAberto: false,     // inscrição de clubes pelo site: desligada até ele liberar
    ligaDeTeste: true,         // 1ª liga: os 8 times são gerados e ele passa pros amigos; sem a regra de jogadores reais
    minimoJogadoresReais: 5,   // fora da liga de teste: time só entra com gestor e pelo menos isso de jogadores de verdade
    treinoProprioPorRodada: 2, // treinos que o dono do jogador (RP) gasta no próprio jogador, com ou sem time
    instaOrganizador: 'detto.galo', // perfil que quem entra é convidado a seguir (só link, nada é conferido nem postado)
    instaLiga: '',             // @ da página da liga (quem organiza põe em Gestão da liga)
    fichasDiarias: 1000, precoPacote: 500, cartasPorPacote: 5
  };

  function criarLiga(op) {
    op = op || {};
    var liga = {
      versao: 1, nome: op.nome || 'Liga HubLab RP', temporada: 1, moeda: MOEDA,
      sorteio: (Number(op.semente) | 0) || 20261212,
      config: Object.assign({}, CONFIG_PADRAO, op.config || {}),
      clubes: {}, ordem: [], livres: [], anuncios: [], jogos: [], amistosos: [], fantasia: {}, convites: {}, inscritos: [], propostas: [],
      noticias: [], rodadaAtual: 0
    };
    var times = op.times || LT.TIMES;
    times.forEach(function (t) { adicionarClube(liga, t, null); });
    liga.livres = gerarLivres(liga, op.livres || 40);
    montarCalendario(liga);
    return liga;
  }

  function adicionarClube(liga, t, dono) {
    var c = {
      sigla: String(t.sigla).toUpperCase(), nome: t.nome, cidade: t.cidade || '', estado: t.estado || '',
      cores: clone(t.cores), uniforme: clone(t.uniforme || {}), formacao: t.formacao || '4-4-2', insta: t.insta || '',
      dono: dono || null, caixa: 2000000, caixaInicio: 2000000, fama: 50, treinador: { nome: '', img: '' }, base: [],
      publico: { total: 0, jogos: 0, lotacao: 0 },
      estadio: Object.assign(estadioPadrao(t.estadio && t.estadio.nome, t.cores), t.estadioCustom || {}),
      elenco: (t.jogadores || []).map(function (j) { return prepararJogador(clone(j)); }),
      titulares: [], tatica: { mentalidade: 'equilibrado', pressao: 'media', estiloPasse: 'misto', linha: 'media', finalizacao: 'normal', ataque: 'misto', defesaFoco: 'equilibrada' },
      financas: []
    };
    liga.clubes[c.sigla] = c; liga.ordem.push(c.sigla);
    return c;
  }

  var POS_SORTEIO = ['GOL', 'ZAG', 'ZAG', 'LAT', 'VOL', 'MEI', 'MEI', 'ATA', 'ATA'];
  var PRE_GERADO = ['Kaká Jr', 'Pelezinho', 'Tadeu', 'Rui', 'Jairzinho', 'Bigode', 'Fumaça', 'Canela', 'Russo', 'Paçoca', 'Formiga',
                    'Tatu', 'Sabiá', 'Pipoca', 'Mosquito', 'Bolinha', 'Xodó', 'Lambari', 'Tico', 'Faísca'];
  var SOB_GERADO = ['da Vila', 'do Morro', 'Ferreira', 'Bastos', 'Quintana', 'Sampaio', 'Lacerda', 'Moreira', 'Valente', 'Arruda'];
  function gerarLivres(liga, qtd) {
    var pos = POS_SORTEIO, pre = PRE_GERADO, sob = SOB_GERADO;
    var lista = [];
    for (var i = 0; i < qtd; i++) {
      var p = pos[Math.floor(rng(liga) * pos.length)];
      var nome = pre[Math.floor(rng(liga) * pre.length)] + ' ' + sob[Math.floor(rng(liga) * sob.length)];
      var base = atributos({ nome: nome, pos: p }), bonus = Math.round(rng(liga) * 16 - 4), atr = {};
      CHAVES.forEach(function (k) { atr[k] = clamp(base[k] + bonus, 25, 95); });
      var j = { id: 'livre-' + liga.temporada + '-' + i, nome: nome, pos: p, numero: 0, idade: 18 + Math.floor(rng(liga) * 17),
                atributos: atr, insta: '' };
      if (V) j.visual = V.gerarVisual('livre|' + nome + '|' + i, p);
      lista.push(prepararJogador(j));
    }
    return lista;
  }

  // ===================== calendário =====================
  function paresRodadas(siglas) { // turno e returno, todos contra todos
    var s = siglas.slice(); if (s.length % 2) s.push(null);
    var n = s.length, rodadas = [];
    for (var r = 0; r < n - 1; r++) {
      var jogos = [];
      for (var i = 0; i < n / 2; i++) {
        var a = s[i], b = s[n - 1 - i];
        if (a && b) jogos.push(r % 2 ? [b, a] : [a, b]);
      }
      rodadas.push(jogos);
      s.splice(1, 0, s.pop());
    }
    return rodadas.concat(rodadas.map(function (js) { return js.map(function (j) { return [j[1], j[0]]; }); }));
  }
  function dataHora(data, hora, fuso) { return new Date(data + 'T' + hora + ':00' + fuso); }
  function minutosJogo(cfg) { return (cfg.duracaoSeg + cfg.intervaloTempoSeg) / 60; }
  function montarCalendario(liga) {
    var cfg = liga.config, rods = paresRodadas(liga.ordem.filter(function (x) { return !liga.clubes[x].acesso; }));
    if (cfg.turnos === 1) rods = rods.slice(0, rods.length / 2);
    var d = dataHora(cfg.inicio, cfg.hora, cfg.fuso), dias = cfg.dias && cfg.dias.length ? cfg.dias : [6];
    var offsetMin = -parseFuso(cfg.fuso);
    var pular = cfg.pularDatas || [];
    function diaSemanaLocal(dt) { return new Date(dt.getTime() - offsetMin * 60000).getUTCDay(); }
    function dataLocal(dt) { return new Date(dt.getTime() - offsetMin * 60000).toISOString().slice(0, 10); }
    function temJogo(dt) { return dias.indexOf(diaSemanaLocal(dt)) >= 0 && pular.indexOf(dataLocal(dt)) < 0; }
    while (!temJogo(d)) d = new Date(d.getTime() + 86400000);
    liga.jogos = [];
    rods.forEach(function (jogos, r) {
      jogos.forEach(function (par, k) {
        var desloc = cfg.modoRodada === 'simultaneo' ? 0 : k * (minutosJogo(cfg) + cfg.intervaloJogosSeg / 60);
        liga.jogos.push({ id: 'T' + liga.temporada + '-R' + (r + 1) + '-J' + (k + 1), rodada: r + 1, casa: par[0], fora: par[1],
                          inicio: new Date(d.getTime() + desloc * 60000).toISOString(), semente: 1 + Math.floor(rng(liga) * 999999998),
                          placar: null, oficial: true, react: false });
      });
      do { d = new Date(d.getTime() + 86400000); } while (!temJogo(d));
    });
  }
  function parseFuso(f) { var m = /^([+-])(\d\d):(\d\d)$/.exec(f || '-03:00'); return m ? (m[1] === '-' ? -1 : 1) * (m[2] * 60 + +m[3]) : -180; }
  function proximosJogos(liga, agoraMs) {
    agoraMs = agoraMs || Date.now();
    return liga.jogos.filter(function (j) { return !j.placar && Date.parse(j.inicio) + (liga.config.duracaoSeg + liga.config.intervaloTempoSeg) * 1000 > agoraMs; });
  }
  function horaLocal(iso, fuso) {
    var off = parseFuso(fuso || '-03:00'), d = new Date(Date.parse(iso) + off * 60000);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getUTCDate()) + '/' + p(d.getUTCMonth() + 1) + ' ' + p(d.getUTCHours()) + 'h' + p(d.getUTCMinutes());
  }

  // ===================== montar o time pra partida =====================
  function disponiveis(c) { return c.elenco.filter(function (j) { return !(j.lesao > 0); }); }
  function timeParaPartida(liga, sigla, opJogo) {
    var c = liga.clubes[sigla]; if (!c) return null;
    var cansa = !(opJogo && opJogo.semCansaco);
    var jogs = disponiveis(c).map(function (j) {
      var x = clone(j), f = cansa ? 0.78 + 0.22 * clamp(j.energia, 0, 100) / 100 : 1;
      // as cartas saem dos atributos cheios: cansado ele joga pior, mas não esquece a pedalada
      var cartas = Sim.normalizarJogador(j); x.estilo = cartas.estilo; x.habilidades = cartas.habilidades; x.com = cartas.com;
      if (cansa) f *= 1 + (clamp(j.forma === undefined ? 50 : j.forma, 0, 100) - 50) / 50 * 0.03; // forma: até 3% pra mais ou pra menos
      x.atributos = {}; CHAVES.forEach(function (k) { x.atributos[k] = Math.max(1, Math.round(j.atributos[k] * (k === 'goleiro' ? 0.92 + 0.08 * f : f))); });
      return x;
    });
    var e = c.estadio;
    var est = { nome: e.nome, nivel: nivelEstadio(e), capacidade: capacidade(e) };
    for (var s in SETORES) est[s] = e[s] | 0;
    est.corAssento = e.corAssento; est.corAssento2 = e.corAssento2; est.mosaico = e.mosaico; est.bandeiras = e.bandeiras;
    est.pecas = clone(e.pecas || {}); est.cantos = clone(e.cantos || {});
    return { nome: c.nome, sigla: c.sigla, cidade: c.cidade, estado: c.estado, cores: c.cores, uniforme: c.uniforme, insta: c.insta,
             formacao: c.formacao, jogadores: jogs, titulares: c.titulares.slice(), slotsFixos: !!c.slotsFixos, estadio: est,
             mentalidade: c.tatica.mentalidade, pressao: c.tatica.pressao, estiloPasse: c.tatica.estiloPasse, linha: c.tatica.linha, finalizacao: c.tatica.finalizacao || 'normal', ataque: c.tatica.ataque || 'misto', defesaFoco: c.tatica.defesaFoco || 'equilibrada',
             // time com dono: o computador só troca em emergência (sem perna, ou pendurado e fazendo falta), a não ser que o dono deixe com ele
             subsAutomaticas: c.dono && !c.trocaAutomatica ? 'emergencia' : true };
  }
  // foto do time pro jogo: só o que mexe no resultado (o boneco, a foto e as estatísticas voltam do elenco na hora de ver)
  var CAMPOS_FOTO = ['id', 'nome', 'pos', 'numero', 'idade', 'criado', 'atributos', 'posicoes', 'estilo', 'habilidades', 'com'];
  function fotoTime(t) {
    if (!t) return t;
    var r = {}; for (var k in t) if (k !== 'jogadores') r[k] = clone(t[k]);
    r.jogadores = (t.jogadores || []).map(function (j) { var x = {}; CAMPOS_FOTO.forEach(function (k) { if (j[k] !== undefined) x[k] = clone(j[k]); }); return x; });
    return r;
  }
  function fotoPartida(o) { var r = clone(o); delete r.comandos; r.casa = fotoTime(o.casa); r.fora = fotoTime(o.fora); return r; }
  // devolve o boneco (visual), a foto e o @ de cada jogador da foto guardada, pelo elenco de agora (não mexe no resultado)
  function vestirFoto(liga, t, sigla) {
    var c = liga.clubes[sigla]; if (!t || !c) return t;
    var porId = {}; c.elenco.forEach(function (j) { porId[j.id] = j; });
    t.jogadores.forEach(function (j) { var a = porId[j.id]; if (!a) return; ['visual', 'img', 'alt', 'insta'].forEach(function (k) { if (j[k] === undefined && a[k] !== undefined) j[k] = clone(a[k]); }); });
    if (c.uniforme) t.uniforme = clone(c.uniforme);
    return t;
  }
  function opcoesPartida(liga, jogo) {
    var cfg = liga.config;
    // jogo que já começou ou já acabou: os times ficam como estavam no apito (congelarAoVivo ou no fim do jogo), pra todo
    // mundo ver o mesmo jogo e a reprise bater com o placar oficial, mesmo depois do cansaço, das lesões e dos treinos
    if (jogo.op && jogo.op.casa && jogo.op.fora) {
      var o = clone(jogo.op); o.comandos = clone(jogo.comandos || []);
      vestirFoto(liga, o.casa, jogo.casa); vestirFoto(liga, o.fora, jogo.fora);
      return o;
    }
    return { casa: timeParaPartida(liga, jogo.casa, jogo), fora: timeParaPartida(liga, jogo.fora, jogo), semente: jogo.semente,
             jogadoresPorTime: cfg.jogadoresPorTime, duracaoSeg: cfg.duracaoSeg, comandos: jogo.comandos || [], regras: Sim.REGRAS || 0 };
  }
  // no horário do apito, guarda os dois times do jeito que estão (o servidor chama a cada pouco)
  function congelarJogo(liga, jogo, agoraMs) {
    if (!jogo || jogo.placar || jogo.op || !jogo.inicio || (liga.config && liga.config.livre)) return false;
    if ((agoraMs || Date.now()) < Date.parse(jogo.inicio)) return false;
    jogo.op = fotoPartida(opcoesPartida(liga, jogo)); return true;
  }
  function congelarAoVivo(liga, agoraMs) {
    var t = agoraMs || Date.now(), n = 0;
    liga.jogos.concat(jogosTorneios(liga), (liga.amistosos || []).filter(function (a) { return a.status === 'aceito'; }))
      .forEach(function (j) { if (estadoHorario(liga, j, t) === 'aovivo' && congelarJogo(liga, j, t)) n++; });
    return n;
  }
  // o treinador mexe no time durante o jogo ao vivo: o comando vale num tick marcado (um pouco à frente),
  // e fica guardado no jogo, então todo mundo que assiste aplica no mesmo lance e o placar oficial também
  function comandoAoVivo(liga, sigla, jogoId, cmd, tick, agoraMs) {
    var jogo = acharJogo(liga, String(jogoId || '')), t = agoraMs || Date.now();
    if (!jogo) return erro('Esse jogo não existe.');
    if (estadoHorario(liga, jogo, t) !== 'aovivo') return erro('Esse jogo não está rolando agora.');
    var lado = jogo.casa === sigla ? 0 : (jogo.fora === sigla ? 1 : -1);
    if (lado < 0) return erro('Seu time não está nesse jogo.');
    congelarJogo(liga, jogo, t);
    cmd = cmd && typeof cmd === 'object' ? cmd : {};
    var n = liga.config.jogadoresPorTime, c = { time: lado };
    var tat = (Sim.CHAVES_TATICA || ['pressao', 'estiloPasse', 'linha', 'finalizacao']).filter(function (k) { return Sim.TATICAS[k] && Sim.TATICAS[k].indexOf(cmd[k]) >= 0; });
    if (['defensivo', 'equilibrado', 'ofensivo'].indexOf(cmd.mentalidade) >= 0) c.mentalidade = cmd.mentalidade;
    else if (tat.length) tat.forEach(function (k) { c[k] = cmd[k]; });
    else if (cmd.formacao && Sim.FORMACOES[cmd.formacao] && Sim.FORMACOES[cmd.formacao].length === n) c.formacao = cmd.formacao;
    else if (Array.isArray(cmd.posicoes) && cmd.posicoes.length === n && cmd.posicoes.every(function (q) { return Array.isArray(q) && isFinite(q[0]) && isFinite(q[1]); }))
      c.posicoes = cmd.posicoes.map(function (q) { return [Math.round(+q[0] * 1000) / 1000, Math.round(+q[1] * 1000) / 1000]; });
    else if (cmd.substituir && typeof cmd.substituir === 'object') c.substituir = { sai: clamp(cmd.substituir.sai | 0, 0, n - 1), entra: clamp(cmd.substituir.entra | 0, 0, 30) };
    else return erro('Comando que não existe.');
    jogo.comandos = jogo.comandos || [];
    if (jogo.comandos.length >= 80) return erro('Já foram muitas mudanças nesse jogo.');
    // o tick que a tela pediu, dentro do que o relógio permite (não volta no tempo nem pula muito pra frente)
    var el = Math.max(0, (t - Date.parse(jogo.inicio)) / 100), ult = jogo.comandos.length ? jogo.comandos[jogo.comandos.length - 1].tick : 0;
    var minimo = Math.max(ult, Math.floor(el - liga.config.intervaloTempoSeg * 10 - 60), 0), maximo = Math.ceil(el + 300);
    c.tick = clamp(Math.round(Number(tick) || 0), minimo, Math.max(minimo, maximo));
    jogo.comandos.push(c);
    return { ok: true, tick: c.tick };
  }

  // ===================== dinheiro =====================
  function lancar(c, liga, valorHL, desc) {
    c.caixa = Math.round(c.caixa + valorHL);
    c.financas.push({ rodada: liga.rodadaAtual, valor: Math.round(valorHL), desc: desc });
    if (c.financas.length > 120) c.financas.splice(0, c.financas.length - 120);
  }
  function publicoEsperado(liga, casa, fora) {
    var e = casa.estadio, cap = capacidade(e);
    var demanda = 4000 + casa.fama * 180 + fora.fama * 60 + (e.cobertura | 0) * 900 + (e.telao | 0) * 600 + (e.iluminacao | 0) * 400;
    demanda *= 0.85 + rng(liga) * 0.3;
    return Math.round(Math.min(cap, demanda));
  }

  // ===================== resultado de jogo =====================
  // resumo = Sim.resumo(); escalados = [ids casa titulares+entraram, ids fora] (opcional; sem isso, os 11 mais descansados)
  function registrarResultado(liga, jogoId, resumo, escalados) {
    var jogo = liga.jogos.filter(function (j) { return j.id === jogoId; })[0]
            || jogosTorneios(liga).filter(function (j) { return j.id === jogoId; })[0]
            || liga.amistosos.filter(function (j) { return j.id === jogoId; })[0];
    if (!jogo || jogo.placar) return null;
    var cfg = liga.config, casa = liga.clubes[jogo.casa], fora = liga.clubes[jogo.fora];
    jogo.placar = resumo.placar.slice(); jogo.gols = resumo.gols || []; jogo.cartoes = resumo.cartoes || [];
    var oficial = jogo.oficial !== false;
    var rel = { jogo: jogo.id, placar: jogo.placar, lesoes: [], publico: 0 };
    if (oficial) {
      if (!jogo.torneio) liga.rodadaAtual = Math.max(liga.rodadaAtual, jogo.rodada);
      var publico = publicoEsperado(liga, casa, fora); rel.publico = publico;
      casa.publico = casa.publico || { total: 0, jogos: 0, lotacao: 0 };
      casa.publico.total += publico; casa.publico.jogos++; casa.publico.lotacao += publico / Math.max(1, capacidade(casa.estadio));
      var preco = cfg.precoIngresso * (1 + (casa.estadio.gramado | 0) * 0.05);
      lancar(casa, liga, publico * preco, 'Bilheteria (' + publico.toLocaleString('pt-BR') + ' pagantes)');
      lancar(casa, liga, (casa.estadio.camarote | 0) * 400 * preco * 5, 'Camarotes');
      lancar(casa, liga, (casa.estadio.loja | 0) * publico * 4, 'Lojinha');
      [casa, fora].forEach(function (c, i) {
        var g = jogo.placar[i], s = jogo.placar[1 - i];
        if (g > s) { lancar(c, liga, cfg.premioVitoria, 'Prêmio por vitória'); c.fama = clamp(c.fama + 2, 1, 100); }
        else if (g === s) lancar(c, liga, cfg.premioEmpate, 'Prêmio por empate');
        else c.fama = clamp(c.fama - 1, 1, 100);
        lancar(c, liga, cfg.patrocinioBase + c.fama * 1500, 'Patrocínio');
        var folha = c.elenco.reduce(function (t, j) { return t + salario(j); }, 0);
        lancar(c, liga, -folha, 'Salários');
        lancar(c, liga, -(nivelEstadio(c.estadio) * 12000), 'Manutenção do estádio');
      });
    }
    // cansaço e lesão valem em jogo oficial e em amistoso entre clubes
    [casa, fora].forEach(function (c, i) {
      var ids = escalados && escalados[i];
      var jogaram = ids ? c.elenco.filter(function (j) { return ids.indexOf(j.id) >= 0; })
                        : disponiveis(c).sort(function (a, b) { return b.energia - a.energia; }).slice(0, cfg.jogadoresPorTime);
      var dif = jogo.placar[i] - jogo.placar[1 - i];
      c.elenco.forEach(function (j) {
        if (!j.estat) j.estat = { jogos: 0, gols: 0 };
        (jogo.gols || []).forEach(function (g) {
          if (g.time === i && !g.contra && g.nome === j.nome) j.estat.gols++;
          if (g.time === i && g.assist && g.assist === j.nome) j.estat.assist = (j.estat.assist | 0) + 1;
        });
        (jogo.cartoes || []).forEach(function (k) {
          if (k.time !== i || k.nome !== j.nome) return;
          if (k.cor === 'vermelho') j.estat.vermelhos = (j.estat.vermelhos | 0) + 1; else j.estat.amarelos = (j.estat.amarelos | 0) + 1;
        });
      });
      jogaram.forEach(function (j) {
        if (!j.estat) j.estat = { jogos: 0, gols: 0 };
        j.estat.jogos++;
        j.forma = clamp((j.forma === undefined ? 60 : j.forma) + (dif > 0 ? 6 : dif === 0 ? 1 : -5), 0, 100);
        j.energia = clamp(Math.round(j.energia - (18 + rng(liga) * 14)), 5, 100);
        var risco = (0.012 + (j.energia < 40 ? 0.05 : j.energia < 60 ? 0.02 : 0)) * (1 - centros(c).medico * 0.1);
        if (rng(liga) < risco) {
          j.lesao = 1 + Math.floor(rng(liga) * (j.energia < 40 ? 5 : 3));
          rel.lesoes.push({ clube: c.sigla, nome: j.nome, rodadas: j.lesao });
          noticia(liga, j.nome + ' (' + c.nome + ') se machucou e fica fora ' + j.lesao + (j.lesao > 1 ? ' rodadas.' : ' rodada.'));
        }
      });
    });
    var tor = jogo.torneio ? torneioDe(liga, jogo.torneio) : null;
    if (tor && (tor.formato === 'tiro' || tor.etapa === 'mata') && jogo.confronto) {
      var irmaos = tor.jogos.filter(function (x) { return x.confronto === jogo.confronto; });
      if (irmaos[irmaos.length - 1] === jogo) vencedorConfronto(tor, jogo.confronto); // empate no fim vai pros pênaltis
    }
    noticia(liga, casa.nome + ' ' + jogo.placar[0] + ' x ' + jogo.placar[1] + ' ' + fora.nome + (jogo.penaltis ? ' (pênaltis ' + jogo.penaltis[0] + ' x ' + jogo.penaltis[1] + ')' : '') + (tor ? ' (' + tor.nome + ')' : oficial ? '' : ' (amistoso)'));
    if (tor) { avancarTorneio(liga, tor); return rel; }
    if (oficial && liga.jogos.filter(function (j) { return j.rodada === jogo.rodada && !j.placar; }).length === 0) fecharRodada(liga);
    return rel;
  }
  // ===================== centros do clube (30/12): CT, centro médico e base =====================
  // Ideia de jogo de manager (Top Eleven, Brasfoot): cada centro tem nível 0 a 5, pago com o dinheiro do jogo (não é dinheiro de verdade).
  var CENTROS = {
    treino: { nome: 'Centro de treinamento', desc: 'Treino rende mais e cansa menos; o elenco volta mais inteiro da rodada.' },
    medico: { nome: 'Centro médico', desc: 'Recupera energia mais rápido, cura lesão antes e diminui o risco de machucar.' },
    base: { nome: 'Categoria de base', desc: 'Peneira mais barata e garotos com potencial maior.' }
  };
  var CUSTO_CENTRO = [0, 250000, 600000, 1200000, 2200000, 3500000];
  // pra quando a liga ligar vendas: tudo aqui é de graça e nada cobra dinheiro de verdade sem o dono da liga decidir
  var LOJA_CENTROS = { medicoPersonalizado: { nome: 'Centro médico com a cara do clube (nome, cores e placa)', preco: 0, pago: true } };
  function centros(c) { c.centros = c.centros || {}; ['treino', 'medico', 'base'].forEach(function (k) { c.centros[k] = clamp(c.centros[k] | 0, 0, 5); }); return c.centros; }
  function melhorarCentro(liga, sigla, tipo) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (!CENTROS[tipo]) return erro('Esse centro não existe.');
    var ce = centros(c), nv = ce[tipo] + 1; if (nv > 5) return erro(CENTROS[tipo].nome + ' já está no nível máximo.');
    var custo = CUSTO_CENTRO[nv]; if (c.caixa < custo) return erro('Falta dinheiro: a obra custa ' + dinheiro(custo) + '.');
    lancar(c, liga, -custo, 'Obra: ' + CENTROS[tipo].nome + ' nível ' + nv);
    ce[tipo] = nv;
    if (tipo === 'medico' || tipo === 'treino') { c.estadio.extras = c.estadio.extras || {}; if (tipo === 'medico') c.estadio.extras.medico = true; else c.estadio.extras.ct = true; } // aparece no 3D do estádio
    noticia(liga, c.nome + ' subiu o ' + CENTROS[tipo].nome.toLowerCase() + ' pro nível ' + nv + '.');
    return { ok: true, nivel: nv, custo: custo };
  }
  // folga: o jogador (ou o elenco todo) descansa agora. Recupera energia, mas perde um tiquinho de ritmo. Uma por rodada.
  function darFolga(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var todos = id === 'todos', lista = todos ? c.elenco.filter(function (j) { return !(j.lesao > 0); }) : c.elenco.filter(function (j) { return j.id === id; });
    if (!lista.length) return erro(todos ? 'Ninguém pra dar folga.' : 'Jogador não é desse clube.');
    var r = liga.rodadaAtual | 0, deram = [];
    lista.forEach(function (j) {
      if (j.folga === r) return;
      j.folga = r; j.energia = clamp(j.energia + (todos ? 15 : 25) + centros(c).medico * 2, 0, 100);
      j.forma = clamp((j.forma === undefined ? 60 : j.forma) - (todos ? 2 : 3), 0, 100); deram.push(j.nome);
    });
    if (!deram.length) return erro(todos ? 'O elenco já folgou nesta rodada.' : lista[0].nome + ' já folgou nesta rodada.');
    return { ok: true, quantos: deram.length, nomes: deram };
  }
  // descanso natural: com o passar do tempo (horas de verdade) todo mundo recupera energia sozinho, mais rápido com centro médico.
  // O servidor chama de tempos em tempos; o jogo que já começou não muda (os times ficam guardados no apito).
  function descansarPeloTempo(liga, agoraMs) {
    var t = agoraMs || Date.now(), mudou = 0;
    liga.ordem.forEach(function (s) {
      var c = liga.clubes[s]; if (!c) return;
      if (!c.descansoEm) { c.descansoEm = t; return; }
      var horas = (t - c.descansoEm) / 3600000; if (horas < 0.25) return;
      c.descansoEm = t; horas = Math.min(horas, 72);
      var porHora = 1.25 + centros(c).medico * 0.35 + (c.estadio.gramado | 0) * 0.1;
      c.elenco.forEach(function (j) { if (j.lesao > 0) return; var e = clamp(j.energia + porHora * horas, 0, 100); if (Math.round(e) !== Math.round(j.energia)) mudou++; j.energia = Math.round(e * 10) / 10; });
    });
    return mudou;
  }
  // fim de rodada: todo mundo descansa, lesão anda, bots decidem
  function fecharRodada(liga) {
    devolverEmprestados(liga);
    liga.ordem.forEach(function (s) {
      var c = liga.clubes[s];
      c.elenco.forEach(function (j) {
        var ce = centros(c);
        j.energia = clamp(j.energia + 35 + (c.estadio.gramado | 0) * 3 + ce.medico * 3 + ce.treino * 2, 0, 100);
        if (j.lesao > 0) j.lesao--;
        if (j.lesao > 0 && ce.medico >= 2 && (Sim.hashTexto(j.id + '|' + liga.rodadaAtual) % 100) < ce.medico * 15) j.lesao--; // centro médico bom: volta antes
        j.vitamina = 0;
      });
      cumprirFichasGeradas(liga, c);
      if (!c.dono) decisaoBot(liga, c);
    });
    ofertasDosBots(liga);
  }
  function noticia(liga, texto, extra) {
    var n = { rodada: liga.rodadaAtual, texto: texto }; if (extra) Object.keys(extra).forEach(function (k) { n[k] = extra[k]; });
    liga.noticias.push(n); if (liga.noticias.length > 200) liga.noticias.shift();
  }

  function tabela(liga) {
    var t = {};
    liga.ordem.forEach(function (s) { if (!liga.clubes[s].acesso) t[s] = { sigla: s, nome: liga.clubes[s].nome, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pts: 0, forma: [] }; });
    liga.jogos.slice().sort(function (x, y) { return Date.parse(x.inicio) - Date.parse(y.inicio); }).forEach(function (j) {
      if (!j.placar) return;
      var a = t[j.casa], b = t[j.fora], ga = j.placar[0], gb = j.placar[1];
      a.j++; b.j++; a.gp += ga; a.gc += gb; b.gp += gb; b.gc += ga;
      if (ga > gb) { a.v++; b.d++; a.pts += 3; a.forma.push('V'); b.forma.push('D'); }
      else if (gb > ga) { b.v++; a.d++; b.pts += 3; a.forma.push('D'); b.forma.push('V'); }
      else { a.e++; b.e++; a.pts++; b.pts++; a.forma.push('E'); b.forma.push('E'); }
    });
    return Object.keys(t).map(function (k) { var x = t[k]; x.sg = x.gp - x.gc; x.forma = x.forma.slice(-5); x.aprov = x.j ? Math.round(x.pts / (x.j * 3) * 100) : 0; return x; })
      .sort(function (a, b) { return b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp || a.nome.localeCompare(b.nome); });
  }

  // ranking (como o da Conmebol): soma todo jogo oficial que valeu, os da liga e os amistosos marcados e aceitos.
  // vitória 3, empate 1, derrota 0. A classificação do campeonato continua só com os jogos da liga.
  function ranking(liga) {
    var t = {};
    liga.ordem.forEach(function (s) { t[s] = { sigla: s, nome: liga.clubes[s].nome, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pts: 0, amistosos: 0 }; });
    var jogos = liga.jogos.concat(jogosTorneios(liga)).filter(function (j) { return j.placar; })
      .concat((liga.amistosos || []).filter(function (a) { return a.placar && a.status === 'aceito'; }));
    jogos.forEach(function (j) {
      var a = t[j.casa], b = t[j.fora]; if (!a || !b) return;
      var ga = j.placar[0], gb = j.placar[1];
      a.j++; b.j++; a.gp += ga; a.gc += gb; b.gp += gb; b.gc += ga;
      if (!j.rodada) { a.amistosos++; b.amistosos++; }
      if (ga > gb) { a.v++; b.d++; a.pts += 3; } else if (gb > ga) { b.v++; a.d++; b.pts += 3; } else { a.e++; b.e++; a.pts++; b.pts++; }
    });
    return Object.keys(t).map(function (k) { var x = t[k]; x.sg = x.gp - x.gc; return x; })
      .sort(function (a, b) { return b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp || a.nome.localeCompare(b.nome); });
  }

  // ===================== ações do dono (todas checam se pode) =====================
  function erro(msg) { return { ok: false, erro: msg }; }
  function achar(c, id) { for (var i = 0; i < c.elenco.length; i++) if (c.elenco[i].id === id) return i; return -1; }

  function melhorarEstadio(liga, sigla, setor) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var custo = custoMelhoria(c.estadio, setor);
    if (custo < 0) return erro('Esse setor já está no máximo ou não existe.');
    if (c.caixa < custo) return erro('Falta dinheiro: custa ' + dinheiro(custo) + ', o caixa tem ' + dinheiro(c.caixa) + '.');
    lancar(c, liga, -custo, 'Obra: ' + SETORES[setor].nome);
    c.estadio[setor] = (c.estadio[setor] | 0) + 1; c.estadio.nivel = nivelEstadio(c.estadio);
    return { ok: true, custo: custo, nivel: c.estadio[setor], capacidade: capacidade(c.estadio) };
  }
  function personalizarEstadio(liga, sigla, p) { // nome, cores dos assentos, mosaico, bandeiras: de graça
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var e = c.estadio, cor = /^#[0-9a-fA-F]{6}$/;
    if (p.nome) e.nome = String(p.nome).replace(/[<>]/g, '').slice(0, 40);
    if (cor.test(p.corAssento || '')) e.corAssento = p.corAssento;
    if (cor.test(p.corAssento2 || '')) e.corAssento2 = p.corAssento2;
    if (['lisa', 'listras', 'xadrez', 'sigla'].indexOf(p.mosaico) >= 0) e.mosaico = p.mosaico;
    if (p.bandeiras !== undefined) e.bandeiras = clamp(p.bandeiras | 0, 0, 3);
    if (p.pecas && typeof p.pecas === 'object') {
      e.pecas = e.pecas || {};
      ['norte', 'sul', 'leste', 'oeste'].forEach(function (l) { if (FORMAS_ESTADIO.indexOf(p.pecas[l]) >= 0) e.pecas[l] = p.pecas[l]; });
    }
    if (p.cantos && typeof p.cantos === 'object') {
      e.cantos = e.cantos || {};
      ['ne', 'no', 'se', 'so'].forEach(function (k) { if (CANTOS_ESTADIO.indexOf(p.cantos[k]) >= 0) e.cantos[k] = p.cantos[k]; });
    }
    if (Array.isArray(p.teloes)) { // onde ficam os telões (atrás das arquibancadas, sem tapar cadeira)
      var tl = [];
      p.teloes.forEach(function (l) { if (LUGARES_TELAO.indexOf(l) >= 0 && tl.indexOf(l) < 0 && tl.length < 8) tl.push(l); });
      e.teloes = tl;
    }
    if (p.patroGol && typeof p.patroGol === 'object') { // placas ao lado do gol
      e.patroGol = { txt: String(p.patroGol.txt || '').replace(/[<>]/g, '').slice(0, 22), arte: p.patroGol.arte !== false };
    }
    if (p.rede && typeof p.rede === 'object') { // rede do gol: tipo e cor
      e.rede = { tipo: ['quadrada', 'veu', 'favo'].indexOf(p.rede.tipo) >= 0 ? p.rede.tipo : 'quadrada', cor: ['branca', 'preta', 'time', 'listrada'].indexOf(p.rede.cor) >= 0 ? p.rede.cor : 'branca' };
    }
    if (p.placas && typeof p.placas === 'object') { // placas atrás dos gols e a da frente da TV (nome da arena)
      e.placas = { fundo: ['liga', 'arena', 'time', 'texto'].indexOf(p.placas.fundo) >= 0 ? p.placas.fundo : 'liga', frente: p.placas.frente === 'arena' ? 'arena' : 'liga',
                   arena: String(p.placas.arena || '').replace(/[<>]/g, '').slice(0, 30) };
    }
    if (p.extras && typeof p.extras === 'object') { // lado de fora: estacionamento, centro médico, CT
      e.extras = { estacionamento: clamp(p.extras.estacionamento | 0, 0, 2), medico: !!p.extras.medico, ct: !!p.extras.ct };
    }
    return { ok: true, estadio: clone(e) };
  }
  function comprarLivre(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = -1; liga.livres.forEach(function (j, i) { if (j.id === id) k = i; });
    if (k < 0) return erro('Esse jogador não está mais livre.');
    if (c.elenco.length >= LIMITE_ELENCO) return erro('Elenco cheio (' + LIMITE_ELENCO + '). Venda ou rescinda com alguém antes.');
    var j = liga.livres[k], preco = valor(j);
    if (j.pessoa) return erro(j.nome + ' é jogador de uma pessoa: ele escolhe o time (pedido de entrada).');
    if (c.caixa < preco) return erro('Falta dinheiro: ' + dinheiro(preco) + '.');
    lancar(c, liga, -preco, 'Contratou ' + j.nome);
    liga.livres.splice(k, 1); j.numero = numeroLivre(c); c.elenco.push(j);
    noticia(liga, c.nome + ' contratou ' + j.nome + ' por ' + dinheiro(preco) + '.');
    return { ok: true, preco: preco, jogador: j };
  }
  function numeroLivre(c) { var usados = {}; c.elenco.forEach(function (j) { usados[j.numero] = 1; }); for (var n = 1; n < 100; n++) if (!usados[n]) return n; return 99; }
  function venderParaLiga(liga, sigla, id) { // venda na hora, por 70% do valor; o jogador vai pra lista de livres
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Jogador não é desse clube.');
    if (c.elenco.length <= 16) return erro('Elenco mínimo é 16.');
    if (c.elenco[k].pessoa) return erro(c.elenco[k].nome + ' é jogador de uma pessoa: não dá pra vender pra liga. Só com proposta que ele aceite.');
    var j = c.elenco.splice(k, 1)[0], preco = Math.round(valor(j) * 0.7);
    lancar(c, liga, preco, 'Vendeu ' + j.nome);
    c.titulares = c.titulares.filter(function (x) { return x !== id; });
    liga.anuncios = liga.anuncios.filter(function (a) { return a.id !== id; });
    j.id = 'livre-' + liga.temporada + '-' + Date.now().toString(36) + '-' + Math.floor(rng(liga) * 1e6); liga.livres.push(j);
    return { ok: true, preco: preco };
  }
  function anunciar(liga, sigla, id, preco) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (achar(c, id) < 0) return erro('Jogador não é desse clube.');
    preco = Math.round(Number(preco)); if (!(preco >= 10000 && preco <= 99000000)) return erro('Preço fora do limite.');
    liga.anuncios = liga.anuncios.filter(function (a) { return a.id !== id; });
    liga.anuncios.push({ id: id, clube: sigla, preco: preco });
    return { ok: true };
  }
  function comprarAnunciado(liga, sigla, id) {
    var a = liga.anuncios.filter(function (x) { return x.id === id; })[0]; if (!a) return erro('Esse anúncio saiu.');
    var comp = liga.clubes[sigla], vend = liga.clubes[a.clube];
    if (!comp || comp === vend) return erro('Não dá pra comprar do próprio clube.');
    if (comp.caixa < a.preco) return erro('Falta dinheiro: ' + dinheiro(a.preco) + '.');
    if (vend.elenco.length <= 16) return erro('O vendedor ficaria com menos de 16.');
    var k = achar(vend, id); if (k < 0) return erro('Jogador sumiu do elenco.');
    var j = vend.elenco.splice(k, 1)[0];
    vend.titulares = vend.titulares.filter(function (x) { return x !== id; });
    lancar(comp, liga, -a.preco, 'Comprou ' + j.nome + ' do ' + vend.nome);
    lancar(vend, liga, a.preco, 'Vendeu ' + j.nome + ' pro ' + comp.nome);
    j.numero = numeroLivre(comp); comp.elenco.push(j);
    liga.anuncios = liga.anuncios.filter(function (x) { return x.id !== id; });
    noticia(liga, comp.nome + ' comprou ' + j.nome + ' do ' + vend.nome + ' por ' + dinheiro(a.preco) + '.');
    return { ok: true };
  }
  function darVitamina(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Jogador não é desse clube.');
    var j = c.elenco[k], custo = 15000;
    if (j.vitamina) return erro(j.nome + ' já tomou vitamina nesta rodada.');
    if (j.lesao > 0) return erro(j.nome + ' está machucado: vitamina não cura lesão.');
    if (c.caixa < custo) return erro('Falta dinheiro.');
    lancar(c, liga, -custo, 'Vitamina pra ' + j.nome);
    j.energia = clamp(j.energia + 30, 0, 100); j.vitamina = 1;
    return { ok: true, energia: j.energia };
  }
  // fixo = true: ids vem na ordem dos lugares da formação (lugar 0 = goleiro...), e cada um joga exatamente ali,
  // mesmo fora da posição (aí o overall cai, ver ovrPosicoes). Sem fixo, o jogo encaixa cada um na posição dele.
  function escalar(liga, sigla, ids, formacao, fixo) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (formacao && Sim.FORMACOES[formacao] && Sim.FORMACOES[formacao].length === liga.config.jogadoresPorTime) c.formacao = formacao;
    var ok = function (id) { var k = achar(c, id); return k >= 0 && !(c.elenco[k].lesao > 0); }, n = liga.config.jogadoresPorTime;
    if (fixo) {
      var vistos = {};
      c.titulares = (ids || []).slice(0, n).map(function (id) { id = String(id || ''); if (!id || vistos[id] || !ok(id)) return ''; vistos[id] = 1; return id; });
      c.slotsFixos = true;
    } else {
      c.titulares = (ids || []).map(String).filter(ok).slice(0, n);
      c.slotsFixos = false;
    }
    return { ok: true, titulares: c.titulares, formacao: c.formacao, fixo: !!c.slotsFixos };
  }
  // overall do jogador em cada posição (o número que aparece na formação quando ele é arrastado pra lá)
  function ovrPosicoes(j) {
    var x = Sim.normalizarJogador(j), r = {};
    Sim.POSICOES.forEach(function (p) { r[p] = { ovr: Sim.ovrNaPosicao(x.atr, x.pos, x.posicoes, p), encaixe: Sim.encaixe(x.pos, x.posicoes, p) }; });
    return r;
  }
  // em qual lugar da formação atual cada titular joga e com qual overall (pro painel desenhar o campinho)
  function escalacaoAtual(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c) return null;
    var t = Sim.criarPartida({ casa: timeParaPartida(liga, sigla, { semCansaco: true }), fora: timeParaPartida(liga, sigla, { semCansaco: true }),
                               jogadoresPorTime: liga.config.jogadoresPorTime, semente: 1, guardarFrames: false, semFormaDoDia: true }).info().times[0];
    return t.escalacao.map(function (j, s) {
      var orig = c.elenco[achar(c, j.id)];
      return { lugar: s, posLugar: t.slots ? t.slots[s][0] : Sim.FORMACOES[c.formacao][s][0], id: j.id, nome: j.nome, pos: j.pos,
               ovr: orig ? ovrPosicoes(orig)[Sim.FORMACOES[c.formacao][s][0]].ovr : j.ovr, ovrBase: orig ? geral(orig) : j.ovr,
               encaixe: orig ? Sim.encaixe(orig.pos, orig.posicoes, Sim.FORMACOES[c.formacao][s][0]) : 'natural' };
    });
  }
  function mudarTatica(liga, sigla, t) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (Sim.MENTALIDADES.indexOf(t.mentalidade) >= 0) c.tatica.mentalidade = t.mentalidade;
    (Sim.CHAVES_TATICA || ['pressao', 'estiloPasse', 'linha', 'finalizacao']).forEach(function (k) { if (Sim.TATICAS[k] && Sim.TATICAS[k].indexOf(t[k]) >= 0) c.tatica[k] = t[k]; });
    return { ok: true, tatica: clone(c.tatica) };
  }
  function editarClube(liga, sigla, p) { // nome, cores, insta: o nome provisório vira o que a pessoa quiser
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var cor = /^#[0-9a-fA-F]{6}$/;
    if (p.nome) c.nome = String(p.nome).replace(/[<>]/g, '').trim().slice(0, 40) || c.nome;
    if (p.cores) { if (cor.test(p.cores.primaria || '')) c.cores.primaria = p.cores.primaria; if (cor.test(p.cores.secundaria || '')) c.cores.secundaria = p.cores.secundaria; }
    if (p.uniforme) ['modelo', 'calcao', 'meiao', 'goleiro'].forEach(function (k) { if (p.uniforme[k]) c.uniforme[k] = String(p.uniforme[k]).slice(0, 12); });
    if (p.insta !== undefined) { var h = handleInsta(p.insta); if (h === null) return erro('@ do Instagram inválido.'); c.insta = h; }
    if (p.trocaAutomatica !== undefined) c.trocaAutomatica = p.trocaAutomatica === true;
    return { ok: true };
  }
  // trocar a sigla do time (ex.: TRB vira DET). A sigla é a chave do time em toda a liga (jogos, propostas, reservas...),
  // então troca em todo lugar onde ela aparece sozinha. Guarda a troca em liga.siglasTrocadas pra quem ainda usa a antiga.
  function trocarSigla(liga, de, para) {
    de = String(de || '').toUpperCase(); para = String(para || '').trim().toUpperCase();
    var c = liga.clubes[de]; if (!c) return erro('Clube não existe.');
    if (!/^[A-Z]{3}$/.test(para)) return erro('A sigla tem que ter 3 letras, sem número nem acento.');
    if (para === de) return erro('Essa já é a sigla do time.');
    if (liga.clubes[para]) return erro('Já tem um time com a sigla ' + para + '.');
    (function trocar(o) {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) { if (o[i] === de) o[i] = para; else trocar(o[i]); } return; }
      Object.keys(o).forEach(function (k) {
        var v = o[k]; if (v === de) o[k] = v = para; else trocar(v);
        if (k === de) { o[para] = v; delete o[k]; }
      });
    })(liga);
    liga.siglasTrocadas = liga.siglasTrocadas || {};
    Object.keys(liga.siglasTrocadas).forEach(function (k) { if (liga.siglasTrocadas[k] === de) liga.siglasTrocadas[k] = para; });
    liga.siglasTrocadas[de] = para;
    noticia(liga, liga.clubes[para].nome + ' agora usa a sigla ' + para + ' (antes ' + de + ').');
    return { ok: true, de: de, para: para, clube: para };
  }
  function handleInsta(s) {
    s = String(s || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
    if (!s) return '';
    return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
  }

  // ===================== bots (clubes sem dono) =====================
  function decisaoBot(liga, c) {
    // 1) reforço: se a pior posição titular está fraca e sobra dinheiro, contrata um livre melhor
    var porPos = {};
    c.elenco.forEach(function (j) { var p = Sim.normalizarPos(j.pos); if (!porPos[p] || geral(j) > geral(porPos[p])) porPos[p] = j; });
    var fraca = null;
    Object.keys(porPos).forEach(function (p) { if (!fraca || geral(porPos[p]) < geral(porPos[fraca])) fraca = p; });
    if (fraca && c.caixa > 1500000 && c.elenco.length < 26) {
      var alvo = liga.livres.filter(function (j) { return Sim.normalizarPos(j.pos) === fraca && geral(j) > geral(porPos[fraca]) + 3 && valor(j) < c.caixa * 0.4; })
        .sort(function (a, b) { return geral(b) - geral(a); })[0];
      if (alvo) comprarLivre(liga, c.sigla, alvo.id);
    }
    // 2) obra: com caixa sobrando, faz a obra mais barata
    if (c.caixa > 1200000) {
      var melhor = null, menor = 1e12;
      Object.keys(SETORES).forEach(function (s) { var cm = custoMelhoria(c.estadio, s); if (cm > 0 && cm < menor) { menor = cm; melhor = s; } });
      if (melhor && c.caixa - menor > 800000) melhorarEstadio(liga, c.sigla, melhor);
    }
    // 2b) centros: com bastante dinheiro sobrando, sobe o mais barato até o nível 3
    var ceB = centros(c), maisBarato = ['medico', 'treino', 'base'].filter(function (k) { return ceB[k] < 3; }).sort(function (a, b) { return ceB[a] - ceB[b]; })[0];
    if (maisBarato && c.caixa - CUSTO_CENTRO[ceB[maisBarato] + 1] > 2500000) melhorarCentro(liga, c.sigla, maisBarato);
    // 3) cansados: vitamina pros titulares mais gastos se o caixa deixa
    c.elenco.filter(function (j) { return j.energia < 55 && !j.lesao; }).slice(0, 3).forEach(function (j) { if (c.caixa > 600000) darVitamina(liga, c.sigla, j.id); });
  }


  // ===================== treino (ideia: modo carreira do League-Soccer, Apache-2.0; reescrito) =====================
  // Cada rodada dá alguns treinos. Coletivo dá ritmo pra todo mundo; com foco, quem joga naquela função
  // pode subir 1 ponto no atributo, só até o potencial dele. Treino cansa.
  var FOCOS = {
    coletivo: { nome: 'Coletivo', desc: 'Todo mundo ganha ritmo de jogo.', atr: null, pos: null, cansa: 3 },
    finalizacao: { nome: 'Finalização', desc: 'Chute dos atacantes e meias.', atr: 'chute', pos: ['ATA', 'MEI'], cansa: 6 },
    drible: { nome: 'Drible', desc: 'Um contra um de atacantes, meias e laterais.', atr: 'drible', pos: ['ATA', 'MEI', 'LAT'], cansa: 6 },
    passe: { nome: 'Passe', desc: 'Toque de bola de meias, volantes e laterais.', atr: 'passe', pos: ['MEI', 'VOL', 'LAT'], cansa: 5 },
    marcacao: { nome: 'Marcação', desc: 'Defesa de zagueiros, laterais e volantes.', atr: 'defesa', pos: ['ZAG', 'LAT', 'VOL'], cansa: 6 },
    goleiros: { nome: 'Goleiros', desc: 'Só os goleiros.', atr: 'goleiro', pos: ['GOL'], cansa: 4 },
    fisico: { nome: 'Físico', desc: 'Velocidade do elenco todo. Cansa bastante.', atr: 'vel', pos: null, cansa: 10 }
  };
  function pontosTreino(liga, c) {
    if (!c.treino || c.treino.rodada !== liga.rodadaAtual) c.treino = { rodada: liga.rodadaAtual, pontos: liga.config.treinoPontos || 3 };
    return c.treino.pontos;
  }
  function treinar(liga, sigla, foco) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var F = FOCOS[foco]; if (!F) return erro('Esse treino não existe.');
    if (pontosTreino(liga, c) <= 0) return erro('Acabaram os treinos desta rodada. Depois do próximo jogo tem mais.');
    c.treino.pontos--;
    var melhoraram = [];
    c.elenco.forEach(function (j) {
      if (j.lesao > 0) return;
      var alvo = !F.pos || F.pos.indexOf(Sim.normalizarPos(j.pos)) >= 0;
      j.forma = clamp((j.forma === undefined ? 60 : j.forma) + (foco === 'coletivo' ? 5 : alvo ? 3 : 1), 0, 100);
      var ct = centros(c).treino;
      j.energia = clamp(j.energia - (alvo ? Math.round(F.cansa * (1 - ct * 0.08)) : 1), 5, 100);
      if (F.atr && alvo && geral(j) < (j.potencial || 0) && j.atributos[F.atr] < 95 && rng(liga) < 0.45 + ct * 0.05) {
        j.atributos[F.atr]++; melhoraram.push(j.nome);
      }
    });
    return { ok: true, pontos: c.treino.pontos, melhoraram: melhoraram };
  }
  // treino individual: um treino da rodada vai todo pra um jogador e um atributo. Dá pra subir atributo de outra
  // posição (ex.: atacante treinando marcação e cruzamento pra virar lateral), até o potencial + 5.
  function treinarJogador(liga, sigla, id, atr) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Esse jogador não é do seu elenco.');
    var j = c.elenco[k];
    if (CHAVES.indexOf(atr) < 0) return erro('Esse atributo não existe.');
    if (j.lesao > 0) return erro(j.nome + ' está machucado.');
    if (j.energia < 25) return erro(j.nome + ' está muito cansado pra treinar sozinho.');
    if (pontosTreino(liga, c) <= 0) return erro('Acabaram os treinos desta rodada. Depois do próximo jogo tem mais.');
    var teto = Math.min(95, (j.potencial || geral(j)) + 5);
    if (j.atributos[atr] >= teto) return erro(j.nome + ' já chegou no teto desse atributo (' + teto + ').');
    c.treino.pontos--;
    j.energia = clamp(j.energia - 8, 5, 100); j.forma = clamp((j.forma === undefined ? 60 : j.forma) + 2, 0, 100);
    var subiu = rng(liga) < 0.6;
    if (subiu) j.atributos[atr]++;
    return { ok: true, pontos: c.treino.pontos, subiu: subiu, valor: j.atributos[atr], ovrPos: ovrPosicoes(j) };
  }
  // treino de posição: 6 sessões e ele aprende a jogar ali (cai só 2% em vez de 7% a 16%). Até 3 posições a mais.
  var SESSOES_POSICAO = 6;
  function treinarPosicao(liga, sigla, id, pos) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Esse jogador não é do seu elenco.');
    var j = c.elenco[k]; pos = String(pos || '').toUpperCase();
    if (Sim.POSICOES.indexOf(pos) < 0) return erro('Posição não existe.');
    if (!Array.isArray(j.posicoes)) j.posicoes = [];
    if (pos === Sim.normalizarPos(j.pos)) return erro('Essa já é a posição dele.');
    if (pos === 'GOL' || Sim.normalizarPos(j.pos) === 'GOL') return erro('Goleiro não troca de posição no treino.');
    if (j.posicoes.indexOf(pos) >= 0) return erro(j.nome + ' já sabe jogar de ' + Sim.NOME_POSICAO[pos] + '.');
    if (j.posicoes.length >= 3) return erro(j.nome + ' já aprendeu 3 posições a mais.');
    if (j.lesao > 0) return erro(j.nome + ' está machucado.');
    if (pontosTreino(liga, c) <= 0) return erro('Acabaram os treinos desta rodada. Depois do próximo jogo tem mais.');
    c.treino.pontos--;
    if (!j.aprendendo || j.aprendendo.pos !== pos) j.aprendendo = { pos: pos, pts: 0 };
    j.aprendendo.pts++; j.energia = clamp(j.energia - 4, 5, 100);
    var pronto = j.aprendendo.pts >= SESSOES_POSICAO;
    if (pronto) { j.posicoes.push(pos); j.aprendendo = null; }
    return { ok: true, pontos: c.treino.pontos, pronto: pronto, falta: pronto ? 0 : SESSOES_POSICAO - j.aprendendo.pts, ovrPos: ovrPosicoes(j) };
  }

  // ===================== treino do próprio jogador (RP) =====================
  // a pessoa treina o jogador dela com os treinos dela, esteja ele num time ou livre no mercado
  function treinosProprios(liga, j) {
    if (!j.treinoProprio || j.treinoProprio.rodada !== liga.rodadaAtual) j.treinoProprio = { rodada: liga.rodadaAtual, pontos: liga.config.treinoProprioPorRodada || 2 };
    return j.treinoProprio.pontos;
  }
  function treinarMeuJogador(liga, dono, p) {
    var m = meuJogador(liga, dono); if (!m) return erro('Crie seu jogador primeiro.');
    var j = m.j; p = p || {};
    if (j.lesao > 0) return erro(j.nome + ' está machucado.');
    if (treinosProprios(liga, j) <= 0) return erro('Seus treinos desta rodada acabaram. Depois do próximo jogo tem mais.');
    var r0 = treinarMeuJogador0(liga, j, p);
    if (r0.ok) {
      j.assiduidade = (j.assiduidade | 0) + 1;
      if (j.ficha && ((p.atr && j.ficha.atr === p.atr) || (p.pos && j.ficha.pos === String(p.pos).toUpperCase()))) {
        j.confianca = clamp((j.confianca === undefined ? 50 : j.confianca) + 6, 0, 100); r0.cumpriuFicha = true; j.ficha = null;
      }
    }
    return r0;
  }
  function treinarMeuJogador0(liga, j, p) {
    if (p.atr) {
      if (CHAVES.indexOf(p.atr) < 0) return erro('Esse atributo não existe.');
      if (j.energia < 25) return erro(j.nome + ' está muito cansado pra treinar.');
      var teto = Math.min(95, (j.potencial || geral(j)) + 5);
      if (j.atributos[p.atr] >= teto) return erro(j.nome + ' já chegou no teto desse atributo (' + teto + ').');
      j.treinoProprio.pontos--;
      j.energia = clamp(j.energia - 8, 5, 100); j.forma = clamp((j.forma === undefined ? 60 : j.forma) + 2, 0, 100);
      var antes = Sim.normalizarJogador(j), subiu = rng(liga) < 0.6;
      if (subiu) j.atributos[p.atr]++;
      var depois = Sim.normalizarJogador(j), novas = depois.habilidades.concat(depois.com).filter(function (x) { return antes.habilidades.indexOf(x) < 0 && antes.com.indexOf(x) < 0; });
      return { ok: true, pontos: j.treinoProprio.pontos, subiu: subiu, valor: j.atributos[p.atr], cartasNovas: novas, ovrPos: ovrPosicoes(j) };
    }
    var pos = String(p.pos || '').toUpperCase();
    if (Sim.POSICOES.indexOf(pos) < 0) return erro('Escolha um atributo ou uma posição.');
    if (!Array.isArray(j.posicoes)) j.posicoes = [];
    if (pos === Sim.normalizarPos(j.pos)) return erro('Essa já é a posição dele.');
    if (pos === 'GOL' || Sim.normalizarPos(j.pos) === 'GOL') return erro('Goleiro não troca de posição no treino.');
    if (j.posicoes.indexOf(pos) >= 0) return erro(j.nome + ' já sabe jogar de ' + Sim.NOME_POSICAO[pos] + '.');
    if (j.posicoes.length >= 3) return erro(j.nome + ' já aprendeu 3 posições a mais.');
    j.treinoProprio.pontos--;
    if (!j.aprendendo || j.aprendendo.pos !== pos) j.aprendendo = { pos: pos, pts: 0 };
    j.aprendendo.pts++; j.energia = clamp(j.energia - 4, 5, 100);
    var pronto = j.aprendendo.pts >= SESSOES_POSICAO;
    if (pronto) { j.posicoes.push(pos); j.aprendendo = null; }
    return { ok: true, pontos: j.treinoProprio.pontos, pronto: pronto, falta: pronto ? 0 : SESSOES_POSICAO - j.aprendendo.pts, ovrPos: ovrPosicoes(j) };
  }

  // ===================== ficha de treino =====================
  // O treinador só treina o time todo junto (treinar) ou o próprio jogador dele. Pra um jogador só, ele passa uma ficha:
  // jogador de uma pessoa real cumpre treinando aquilo no Meu jogador; jogador gerado cumpre (ou não) sozinho no fim da rodada.
  // Quem cumpre ganha confiança com o treinador; quem treina bastante aparece nas sugestões de capitão e cobrador.
  function passarFicha(liga, sigla, id, p) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Esse jogador não é do seu elenco.');
    var j = c.elenco[k]; p = p || {};
    var ficha = { rodada: liga.rodadaAtual };
    if (p.atr) { if (CHAVES.indexOf(p.atr) < 0) return erro('Esse atributo não existe.'); ficha.atr = p.atr; }
    else {
      var pos = String(p.pos || '').toUpperCase(); if (Sim.POSICOES.indexOf(pos) < 0) return erro('Escolha um atributo ou uma posição.');
      if (pos === Sim.normalizarPos(j.pos)) return erro('Essa já é a posição dele.');
      if (pos === 'GOL' || Sim.normalizarPos(j.pos) === 'GOL') return erro('Goleiro não troca de posição no treino.');
      ficha.pos = pos;
    }
    if (pontosTreino(liga, c) <= 0) return erro('Acabaram os treinos desta rodada. Depois do próximo jogo tem mais.');
    c.treino.pontos--;
    j.ficha = ficha;
    return { ok: true, pontos: c.treino.pontos, real: !!(j.pessoa && j.dono && j.dono !== c.dono), dono: j.dono || '' };
  }
  function cumprirFichasGeradas(liga, c) { // fim da rodada: jogador gerado faz (ou não) a ficha
    c.elenco.forEach(function (j) {
      if (!j.ficha || (j.pessoa && j.dono && j.dono !== c.dono)) return;
      var f = j.ficha; j.ficha = null;
      var conf = j.confianca === undefined ? 50 : j.confianca;
      if (j.lesao > 0 || rng(liga) > 0.55 + conf / 400) { j.confianca = clamp(conf - 3, 0, 100); return; }
      j.assiduidade = (j.assiduidade | 0) + 1; j.confianca = clamp(conf + 4, 0, 100);
      if (f.atr) { var teto = Math.min(95, (j.potencial || geral(j)) + 5); if (j.atributos[f.atr] < teto && rng(liga) < 0.6) j.atributos[f.atr]++; }
      else if (f.pos) {
        if (!Array.isArray(j.posicoes)) j.posicoes = [];
        if (j.posicoes.indexOf(f.pos) < 0 && j.posicoes.length < 3) {
          if (!j.aprendendo || j.aprendendo.pos !== f.pos) j.aprendendo = { pos: f.pos, pts: 0 };
          j.aprendendo.pts++; if (j.aprendendo.pts >= SESSOES_POSICAO) { j.posicoes.push(f.pos); j.aprendendo = null; }
        }
      }
    });
  }
  // sugestões pro dono: quem anda treinando e cumprindo ficha vira candidato a capitão e cobrador
  function nota(j) { return (j.assiduidade | 0) * 3 + ((j.confianca === undefined ? 50 : j.confianca) - 50) / 2 + geral(j) / 10; }
  function sugestoes(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c || !c.elenco.length) return [];
    var f = c.funcoes || {}, out = [], porNota = c.elenco.slice().sort(function (a, b) { return nota(b) - nota(a); });
    var cap = porNota[0];
    if (cap && cap.id !== f.capitao && (cap.assiduidade | 0) >= 2) out.push({ funcao: 'capitao', id: cap.id, nome: cap.nome, motivo: 'é quem mais treina e cumpre as fichas' });
    var bons = porNota.slice(0, 8), fal = bons.slice().sort(function (a, b) { return (b.atributos.chute + b.atributos.passe) - (a.atributos.chute + a.atributos.passe); })[0];
    if (fal && fal.id !== f.faltas && (fal.assiduidade | 0) >= 1) out.push({ funcao: 'faltas', id: fal.id, nome: fal.nome, motivo: 'chuta bem e anda treinando' });
    var pen = bons.slice().sort(function (a, b) { return b.atributos.chute - a.atributos.chute; })[0];
    if (pen && pen.id !== f.penaltis && (pen.assiduidade | 0) >= 1) out.push({ funcao: 'penaltis', id: pen.id, nome: pen.nome, motivo: 'tem o melhor chute entre os que treinam' });
    return out;
  }
  var FUNCOES = { capitao: 'capitão', faltas: 'cobrador de falta', penaltis: 'cobrador de pênalti' };
  function definirFuncao(liga, sigla, funcao, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (!FUNCOES[funcao]) return erro('Função não existe.');
    if (id && achar(c, id) < 0) return erro('Esse jogador não é do seu elenco.');
    c.funcoes = c.funcoes || {}; c.funcoes[funcao] = id || '';
    var j = id ? c.elenco[achar(c, id)] : null;
    if (j) noticia(liga, j.nome + ' é o novo ' + FUNCOES[funcao] + ' do ' + c.nome + '.');
    return { ok: true, funcoes: c.funcoes };
  }
  // peneira: garoto da base, fraco hoje e com potencial alto (mesma fonte de ideia)
  function peneira(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    c.base = c.base || [];
    if (c.base.length >= 5) return erro('A base já tem 5 garotos. Suba ou dispense um antes.');
    var nb = centros(c).base, custo = Math.round(60000 * (1 - nb * 0.1)); if (c.caixa < custo) return erro('A peneira custa ' + dinheiro(custo) + '.');
    lancar(c, liga, -custo, 'Peneira na base');
    var p = POS_SORTEIO[Math.floor(rng(liga) * POS_SORTEIO.length)];
    var nome = PRE_GERADO[Math.floor(rng(liga) * PRE_GERADO.length)] + ' ' + SOB_GERADO[Math.floor(rng(liga) * SOB_GERADO.length)];
    var base = atributos({ nome: nome, pos: p }), atr = {}, menos = 8 + Math.round(rng(liga) * 8);
    CHAVES.forEach(function (k) { atr[k] = clamp(base[k] - menos, 20, 80); });
    var j = { id: 'base-' + sigla + '-' + liga.temporada + '-' + Math.floor(rng(liga) * 1e9).toString(36), nome: nome, pos: p, numero: 0,
              idade: 16 + Math.floor(rng(liga) * 3), atributos: atr, insta: '', contrato: 3 };
    j.potencial = Math.min(92 + nb, geral(j) + 18 + nb * 2 + Math.floor(rng(liga) * 14));
    if (V) j.visual = V.gerarVisual('base|' + j.id, p);
    prepararJogador(j); c.base.push(j);
    return { ok: true, jogador: j, custo: custo };
  }
  function promoverBase(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = -1; (c.base || []).forEach(function (j, i) { if (j.id === id) k = i; });
    if (k < 0) return erro('Esse garoto não está na base.');
    if (c.elenco.length >= LIMITE_ELENCO) return erro('Elenco cheio (' + LIMITE_ELENCO + ').');
    var j = c.base.splice(k, 1)[0]; j.numero = numeroLivre(c); c.elenco.push(j);
    noticia(liga, c.nome + ' subiu ' + j.nome + ' da base.');
    return { ok: true, jogador: j };
  }
  function dispensarBase(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var antes = (c.base || []).length; c.base = (c.base || []).filter(function (j) { return j.id !== id; });
    return antes === c.base.length ? erro('Esse garoto não está na base.') : { ok: true };
  }
  function renovarContrato(liga, sigla, id, anos) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = achar(c, id); if (k < 0) return erro('Jogador não é desse clube.');
    anos = clamp(anos | 0, 1, 4); var j = c.elenco[k], luvas = salario(j) * 3 * anos;
    if (j.emprestimo) return erro(j.nome + ' está emprestado: quem renova é o clube dono.');
    if (c.caixa < luvas) return erro('As luvas custam ' + dinheiro(luvas) + '.');
    lancar(c, liga, -luvas, 'Luvas: ' + j.nome + ' renovou por ' + anos + (anos > 1 ? ' temporadas' : ' temporada'));
    j.contrato = anos;
    return { ok: true, luvas: luvas, contrato: anos };
  }

  // ===================== propostas e empréstimos (ideia: lances do League-Soccer, Apache-2.0; reescrito) =====================
  // O clube pede um pouco acima do valor (mais se o jogador é titular). Cada vez que você melhora a oferta,
  // ele aceita 5% a menos, até 15%. O empresário leva 5% (no mínimo HL$ 25 mil). Clube com dono responde na mão.
  function melhores11(c) { return disponiveis(c).slice().sort(function (a, b) { return geral(b) - geral(a); }).slice(0, 11).map(function (j) { return j.id; }); }
  function precoPedido(c, j) {
    var base = valor(j) * (1.1 + (Sim.hashTexto(j.id + '|pedido') % 21) / 100);
    var titular = c.titulares.indexOf(j.id) >= 0 || melhores11(c).indexOf(j.id) >= 0;
    return Math.round(base * (titular ? 1.25 : 1) / 1000) * 1000;
  }
  function comissao(v) { return Math.max(25000, Math.round(v / 20 / 1000) * 1000); }
  function custoEmprestimo(j) { return Math.max(20000, Math.round(valor(j) * 0.08 / 1000) * 1000); }
  function acharJogador(liga, id) {
    for (var i = 0; i < liga.ordem.length; i++) { var c = liga.clubes[liga.ordem[i]], k = achar(c, id); if (k >= 0) return { c: c, j: c.elenco[k] }; }
    return null;
  }
  function fazerProposta(liga, sigla, id, oferta, tipo) {
    var comp = liga.clubes[sigla]; if (!comp) return erro('Clube não existe.');
    var o = acharJogador(liga, id); if (!o) return erro('Jogador não encontrado.');
    if (o.c === comp) return erro('Esse jogador já é seu.');
    if (o.j.emprestimo) return erro(o.j.nome + ' já está emprestado.');
    if (o.j.lesao > 0 && tipo === 'emprestimo') return erro(o.j.nome + ' está machucado.');
    liga.propostas = liga.propostas || [];
    if (liga.propostas.some(function (p) { return p.jogador === id && p.de === sigla && p.status === 'pendente'; })) return erro('Já tem proposta sua por ele esperando resposta.');
    if (comp.elenco.length >= LIMITE_ELENCO) return erro('Elenco cheio (' + LIMITE_ELENCO + '). Venda ou rescinda com alguém antes.');
    if (o.c.elenco.length <= 16) return erro('O ' + o.c.nome + ' ficaria com menos de 16.');
    var p = { id: 'P' + liga.temporada + '-' + (liga.propostas.length + 1), de: sigla, para: o.c.sigla, jogador: id, nome: o.j.nome,
              tipo: tipo === 'emprestimo' ? 'emprestimo' : 'compra', rodadas: 0, status: 'pendente', rodada: liga.rodadaAtual };
    // jogador de uma pessoa: além do clube, ele mesmo tem que aceitar (dupla aprovação)
    if (o.j.pessoa) { p.precisaJogador = true; p.donoJogador = o.j.dono; p.aceiteJogador = false; p.aceiteClube = false; }
    if (p.tipo === 'compra') {
      oferta = Math.round(Number(oferta)); if (!(oferta >= 10000 && oferta <= 99000000)) return erro('Oferta fora do limite.');
      p.valor = oferta; p.comissao = comissao(oferta);
    } else { p.valor = custoEmprestimo(o.j); p.comissao = 0; p.duracao = 5; }
    if (comp.caixa < p.valor + p.comissao) return erro('Falta dinheiro: precisa de ' + dinheiro(p.valor + p.comissao) + (p.comissao ? ' com a comissão do empresário.' : '.'));
    liga.propostas.push(p);
    if (!o.c.dono) avaliarProposta(liga, p);
    return { ok: true, proposta: p };
  }
  function avaliarProposta(liga, p) { // clube sem dono decide na hora
    var vend = liga.clubes[p.para], k = achar(vend, p.jogador);
    if (k < 0) { p.status = 'cancelada'; p.motivo = 'O jogador saiu de lá.'; return; }
    var j = vend.elenco[k];
    if (p.tipo === 'emprestimo') {
      if (melhores11(vend).indexOf(j.id) < 0) return clubeAceitou(liga, p);
      p.status = 'recusada'; p.motivo = 'Ele é titular lá, não emprestam.'; return;
    }
    var pedido = precoPedido(vend, j) * (100 - Math.min(15, 5 * p.rodadas)) / 100;
    if (p.valor >= pedido) return clubeAceitou(liga, p);
    p.status = 'recusada'; p.pedido = Math.ceil(pedido / 50000) * 50000;
    p.motivo = p.rodadas >= 3 ? 'Encerraram a conversa.' : 'Querem uns ' + dinheiro(p.pedido) + '.';
  }
  function concluirProposta(liga, p) {
    var comp = liga.clubes[p.de], vend = liga.clubes[p.para], k = achar(vend, p.jogador);
    if (k < 0) { p.status = 'cancelada'; p.motivo = 'O jogador saiu de lá.'; return erro(p.motivo); }
    if (comp.caixa < p.valor + p.comissao) { p.status = 'cancelada'; p.motivo = 'Faltou dinheiro na hora.'; return erro(p.motivo); }
    if (comp.elenco.length >= LIMITE_ELENCO || vend.elenco.length <= 16) { p.status = 'cancelada'; p.motivo = 'Elenco cheio ou pequeno demais.'; return erro(p.motivo); }
    var j = vend.elenco.splice(k, 1)[0];
    vend.titulares = vend.titulares.filter(function (x) { return x !== j.id; });
    liga.anuncios = liga.anuncios.filter(function (a) { return a.id !== j.id; });
    if (p.tipo === 'compra') {
      lancar(comp, liga, -p.valor, 'Comprou ' + j.nome + ' do ' + vend.nome);
      if (p.comissao) lancar(comp, liga, -p.comissao, 'Comissão do empresário (' + j.nome + ')');
      lancar(vend, liga, p.valor, 'Vendeu ' + j.nome + ' pro ' + comp.nome);
      noticia(liga, comp.nome + ' comprou ' + j.nome + ' do ' + vend.nome + ' por ' + dinheiro(p.valor) + '.');
    } else {
      lancar(comp, liga, -p.valor, 'Empréstimo de ' + j.nome);
      lancar(vend, liga, p.valor, 'Emprestou ' + j.nome + ' pro ' + comp.nome);
      j.emprestimo = { de: vend.sigla, ate: liga.rodadaAtual + (p.duracao || 5) };
      noticia(liga, j.nome + ' foi emprestado pelo ' + vend.nome + ' ao ' + comp.nome + ' por ' + (p.duracao || 5) + ' rodadas.');
    }
    j.numero = numeroLivre(comp); comp.elenco.push(j);
    p.status = 'aceita';
    liga.propostas.forEach(function (x) { if (x !== p && x.jogador === j.id && x.status === 'pendente') { x.status = 'cancelada'; x.motivo = 'Ele foi pra outro clube.'; } });
    return { ok: true, proposta: p };
  }
  // o clube vendedor disse sim; se o jogador é de uma pessoa, ainda falta o sim dele
  function clubeAceitou(liga, p) {
    if (p.precisaJogador && !p.aceiteJogador) {
      p.aceiteClube = true; p.status = 'pendente'; p.motivo = 'O clube aceitou. Falta ' + p.nome + ' dizer sim.';
      return { ok: true, proposta: p, esperandoJogador: true };
    }
    return concluirProposta(liga, p);
  }
  // a pessoa dona do jogador responde a proposta que fizeram por ele
  function responderComoJogador(liga, dono, id, aceita) {
    var p = acharProposta(liga, id); if (!p || !p.precisaJogador || p.donoJogador !== String(dono || '')) return erro('Proposta não encontrada.');
    if (p.status !== 'pendente') return erro('Essa proposta já terminou.');
    if (!aceita) { p.status = 'recusada'; p.motivo = p.nome + ' não quis ir.'; return { ok: true, proposta: p }; }
    p.aceiteJogador = true;
    if (p.aceiteClube) return concluirProposta(liga, p);
    p.motivo = p.nome + ' topou. Falta o clube dele aceitar.';
    var vend = liga.clubes[p.para];
    if (vend && !vend.dono) avaliarProposta(liga, p);
    return { ok: true, proposta: p };
  }
  function acharProposta(liga, id) { return (liga.propostas || []).filter(function (p) { return p.id === id; })[0]; }
  function melhorarProposta(liga, sigla, id, novoValor) {
    var p = acharProposta(liga, id); if (!p || p.de !== sigla) return erro('Proposta não encontrada.');
    if (p.tipo !== 'compra' || (p.status !== 'recusada' && p.status !== 'pendente')) return erro('Essa proposta não dá mais pra mexer.');
    if (p.rodadas >= 3) return erro('O clube encerrou a conversa sobre ' + p.nome + '.');
    var minimo = p.valor + Math.max(50000, Math.round(p.valor / 10 / 1000) * 1000);
    var v = Math.max(minimo, Math.round(Number(novoValor) || 0)), com = comissao(v), comp = liga.clubes[sigla];
    if (comp.caixa < v + com) return erro('Falta dinheiro: precisa de ' + dinheiro(v + com) + ' com a comissão.');
    p.valor = v; p.comissao = com; p.rodadas++; p.status = 'pendente'; delete p.motivo;
    if (!liga.clubes[p.para].dono) avaliarProposta(liga, p);
    return { ok: true, proposta: p };
  }
  function responderProposta(liga, sigla, id, aceita) {
    var p = acharProposta(liga, id); if (!p || p.para !== sigla) return erro('Proposta não encontrada.');
    if (p.status !== 'pendente') return erro('Essa proposta já foi respondida.');
    if (aceita) return clubeAceitou(liga, p);
    p.status = 'recusada'; p.motivo = 'O ' + liga.clubes[sigla].nome + ' recusou.';
    return { ok: true, proposta: p };
  }
  function cancelarProposta(liga, sigla, id) {
    var p = acharProposta(liga, id); if (!p || p.de !== sigla) return erro('Proposta não encontrada.');
    if (p.status !== 'pendente' && p.status !== 'recusada') return erro('Essa proposta já terminou.');
    p.status = 'cancelada'; p.motivo = 'Você desistiu.';
    return { ok: true };
  }
  function devolverEmprestados(liga) {
    liga.ordem.forEach(function (s) {
      var c = liga.clubes[s];
      c.elenco.slice().forEach(function (j) {
        if (!j.emprestimo || liga.rodadaAtual < j.emprestimo.ate) return;
        var dono = liga.clubes[j.emprestimo.de]; if (!dono) { delete j.emprestimo; return; }
        c.elenco.splice(achar(c, j.id), 1); c.titulares = c.titulares.filter(function (x) { return x !== j.id; });
        delete j.emprestimo; j.numero = numeroLivre(dono); dono.elenco.push(j);
        noticia(liga, j.nome + ' voltou de empréstimo pro ' + dono.nome + '.');
      });
    });
  }
  // depois de cada rodada, um clube sem dono pode fazer oferta por um reserva de clube com dono
  function ofertasDosBots(liga) {
    liga.propostas = liga.propostas || [];
    var bots = liga.ordem.filter(function (s) { return !liga.clubes[s].dono && liga.clubes[s].elenco.length < 26; });
    if (!bots.length) return;
    liga.ordem.forEach(function (s) {
      var c = liga.clubes[s]; if (!c.dono || c.elenco.length <= 17 || rng(liga) > 0.35) return;
      var top = melhores11(c), reservas = c.elenco.filter(function (j) { return top.indexOf(j.id) < 0 && !j.emprestimo && !(j.lesao > 0); });
      if (!reservas.length) return;
      var j = reservas[Math.floor(rng(liga) * reservas.length)], b = liga.clubes[bots[Math.floor(rng(liga) * bots.length)]];
      var v = Math.round(valor(j) * (0.85 + rng(liga) * 0.35) / 1000) * 1000;
      if (b.caixa < v + comissao(v)) return;
      var pb = { id: 'P' + liga.temporada + '-' + (liga.propostas.length + 1), de: b.sigla, para: s, jogador: j.id, nome: j.nome,
                 tipo: 'compra', valor: v, comissao: comissao(v), rodadas: 0, status: 'pendente', rodada: liga.rodadaAtual };
      if (j.pessoa) { pb.precisaJogador = true; pb.donoJogador = j.dono; pb.aceiteJogador = false; pb.aceiteClube = false; }
      liga.propostas.push(pb);
    });
  }

  // ===================== diretoria, treinador e jogo rápido =====================
  // metas por tamanho do clube (fama), ideia do quadro de metas do League-Soccer (Apache-2.0)
  function metas(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c) return [];
    var tab = tabela(liga), pos = 1, n = tab.length;
    tab.forEach(function (t, i) { if (t.sigla === sigla) pos = i + 1; });
    var alvo = c.fama >= 70 ? 2 : c.fama >= 50 ? Math.ceil(n / 2) : n - 2;
    var piso = Math.round((c.caixaInicio || 2000000) * 0.6 / 1000) * 1000;
    var pub = c.publico && c.publico.jogos ? Math.round(c.publico.lotacao / c.publico.jogos * 100) : 0;
    var jogou = tab.filter(function (t) { return t.sigla === sigla; })[0] || { j: 0 };
    return [
      { id: 'tabela', texto: 'Terminar entre os ' + alvo + ' primeiros', atual: jogou.j ? pos + 'º lugar' : 'ainda não jogou', ok: !jogou.j || pos <= alvo },
      { id: 'caixa', texto: 'Não deixar o caixa cair abaixo de ' + dinheiro(piso), atual: dinheiro(c.caixa), ok: c.caixa >= piso },
      { id: 'publico', texto: 'Ocupar pelo menos metade do estádio', atual: c.publico && c.publico.jogos ? pub + '% em média' : 'sem jogo em casa ainda', ok: !(c.publico && c.publico.jogos) || pub >= 50 }
    ];
  }
  function editarTreinador(liga, sigla, p) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    c.treinador = c.treinador || { nome: '', img: '' };
    if (p.nome !== undefined) c.treinador.nome = nomeLimpo(p.nome, 30);
    if (p.img !== undefined) {
      var img = String(p.img || '');
      if (img && !/^data:image\/(png|jpeg|webp);base64,/.test(img)) return erro('A foto precisa ser PNG, JPG ou WEBP.');
      if (img.length > 400000) return erro('Foto grande demais. Use uma menor (até uns 300 KB).');
      c.treinador.img = img;
    }
    // 23/12: avatar próprio do treinador (montado como o do jogador). Sem ele, usa o do jogador do dono.
    if (p.visual !== undefined) c.treinador.visual = p.visual && V ? V.normalizarVisual(p.visual, 'treinador-' + sigla, 'MEI') : null;
    if (p.usarAvatar !== undefined) c.treinador.usarAvatar = !!p.usarAvatar;
    return { ok: true, treinador: clone(c.treinador) };
  }
  var LIMITE_ELENCO = 30;
  // ===================== o jogador de cada pessoa =====================
  // Cada pessoa tem o seu jogador: nome, posição, foto ou rosto desenhado, e um overall próprio que começa médio e
  // sobe treinando. Ele entra num time se o time for da própria pessoa, se o time não tiver dono, ou se o dono deixar.
  function imgOk(img) {
    img = String(img || '');
    if (!img) return '';
    if (/^data:image\/(png|jpeg|webp);base64,/.test(img) && img.length <= 400000) return img;
    if (/^https:\/\/[^\s"'<>]{5,490}$/.test(img)) return img;
    return null;
  }
  function meuJogador(liga, dono) {
    dono = String(dono || ''); if (!dono) return null;
    for (var i = 0; i < liga.ordem.length; i++) {
      var c = liga.clubes[liga.ordem[i]];
      for (var k = 0; k < c.elenco.length; k++) if (c.elenco[k].pessoa && c.elenco[k].dono === dono) return { j: c.elenco[k], c: c };
    }
    for (var q = 0; q < liga.livres.length; q++) if (liga.livres[q].pessoa && liga.livres[q].dono === dono) return { j: liga.livres[q], c: null };
    return null;
  }
  function criarMeuJogador(liga, p) {
    var dono = nomeLimpo(p.dono, 40); if (dono.length < 2) return erro('Quem é o dono do jogador? (seu nome ou @)');
    if (p.consentimento !== true) return erro('Marque que você autoriza usar esse nome (e a foto, se mandar).');
    if (meuJogador(liga, dono)) return erro('Você já tem um jogador. Edite o seu.');
    var nome = nomeLimpo(p.nome); if (nome.length < 2) return erro('Põe o nome do jogador.');
    var pos = String(p.pos || '').toUpperCase(); if (Sim.POSICOES.indexOf(pos) < 0) return erro('Escolha a posição.');
    var img = imgOk(p.img); if (img === null) return erro('A foto precisa ser PNG, JPG ou WEBP de até uns 300 KB.');
    var insta = handleInsta(p.insta); if (insta === null) return erro('@ do Instagram inválido.');
    var base = atributos({ nome: nome, pos: pos }), atr = {};
    CHAVES.forEach(function (k) { atr[k] = clamp(base[k] - 4, 30, 80); });
    var j = { id: 'pessoa-' + Sim.hashTexto(dono + '|' + nome).toString(36), nome: nome, pos: pos, numero: clamp(p.numero | 0, 0, 99), idade: clamp(p.idade | 0, 16, 45) || 22,
              atributos: atr, insta: insta, img: img, criado: true, pessoa: true, dono: dono, consentimento: true, contrato: 3,
              visual: V ? V.normalizarVisual(p.visual || {}, nome, pos) : undefined };
    prepararJogador(j); j.potencial = Math.max(j.potencial, 86);
    liga.livres.push(j);
    var r = { ok: true, jogador: j };
    if (p.clube) { var e = pedirEntrada(liga, dono, p.clube, p.noLugarDe); r.entrada = e; }
    return r;
  }
  function editarJogador(liga, dono, p) { // a pessoa edita o próprio jogador (nome, número, foto, rosto)
    var m = meuJogador(liga, dono); if (!m) return erro('Você ainda não tem jogador.');
    var j = m.j;
    if (p.nome !== undefined) { var nome = nomeLimpo(p.nome); if (nome.length < 2) return erro('Nome curto demais.'); j.nome = nome; }
    if (p.numero !== undefined) {
      var n = clamp(p.numero | 0, 1, 99);
      if (m.c && m.c.elenco.some(function (x) { return x !== j && x.numero === n; })) return erro('A ' + n + ' já é de outro jogador do time.');
      j.numero = n;
    }
    if (p.img !== undefined) {
      if (p.img && p.consentimento !== true) return erro('Marque que a foto é sua ou que você tem autorização.');
      var img = imgOk(p.img); if (img === null) return erro('A foto precisa ser PNG, JPG ou WEBP de até uns 300 KB.'); j.img = img;
    }
    if (p.visual && V) j.visual = V.normalizarVisual(p.visual, j.nome, j.pos);
    if (p.insta !== undefined) { var h = handleInsta(p.insta); if (h === null) return erro('@ do Instagram inválido.'); j.insta = h; }
    return { ok: true, jogador: j };
  }
  // pedir pra entrar num time. Sem dono (ou o time é seu): entra na hora. Com dono de verdade: o dono recebe o pedido e aprova.
  // A pessoa pode pedir pra entrar no lugar de um jogador gerado (ele sai e fica sem clube) ou só entrar no elenco.
  // O elenco vai até LIMITE_ELENCO: cheio, alguém tem que sair (rescisão) pra abrir a vaga.
  function pedirEntrada(liga, dono, sigla, noLugarDe) {
    var m = meuJogador(liga, dono); if (!m) return erro('Crie seu jogador primeiro.');
    if (m.c) return erro(m.j.nome + ' já joga no ' + m.c.nome + '.');
    var c = liga.clubes[String(sigla || '').toUpperCase()]; if (!c) return erro('Time não encontrado.');
    noLugarDe = String(noLugarDe || '');
    if (noLugarDe) { var alvo = c.elenco[achar(c, noLugarDe)]; if (!alvo || alvo.pessoa || alvo.criado) return erro('Só dá pra entrar no lugar de um jogador gerado do ' + c.nome + '.'); }
    liga.pedidos = liga.pedidos || [];
    if (!c.dono || c.dono === m.j.dono) return colocarNoTime(liga, m.j, c, noLugarDe || 'auto');
    if (liga.pedidos.some(function (x) { return x.jogador === m.j.id && x.status === 'pendente'; })) return erro('Já tem um pedido seu esperando resposta.');
    var ped = { id: 'E' + (liga.pedidos.length + 1), tipo: 'entrada', jogador: m.j.id, nome: m.j.nome, pos: m.j.pos, dono: m.j.dono, clube: c.sigla, noLugarDe: noLugarDe,
                status: 'pendente', rodada: liga.rodadaAtual };
    liga.pedidos.push(ped);
    return { ok: true, pedido: ped, esperando: true };
  }
  // o gerado mais fraco (de preferência da mesma posição): quem sai quando o time sem dono lota
  function geradoMaisFraco(c, pos) {
    var ger = c.elenco.filter(function (x) { return !x.pessoa && !x.criado; });
    var mesma = ger.filter(function (x) { return Sim.normalizarPos(x.pos) === Sim.normalizarPos(pos); });
    var lista = mesma.length ? mesma : ger;
    lista.sort(function (a, b) { return geral(a) - geral(b); });
    return lista[0] || null;
  }
  function tirarDoTime(liga, c, sai, motivo) { // sai do elenco e vai pra lista de livres (sem clube)
    var k = achar(c, sai.id); if (k < 0) return;
    c.elenco.splice(k, 1);
    if (c.titulares) c.titulares = c.titulares.map(function (id) { return id === sai.id ? '' : id; });
    ['capitao', 'faltas', 'penaltis'].forEach(function (f) { if (c.funcoes && c.funcoes[f] === sai.id) c.funcoes[f] = ''; });
    sai.contrato = 0; liga.livres.push(sai);
    noticia(liga, sai.nome + ' ' + (motivo || 'saiu do ' + c.nome) + ' e está sem clube.');
  }
  // sai: id de quem sai. 'auto' = no lugar do gerado mais fraco se o elenco estiver cheio
  function colocarNoTime(liga, j, c, sai) {
    var velho = null;
    if (sai && sai !== 'auto') { velho = c.elenco[achar(c, sai)] || null; if (!velho) return erro('Quem ia sair não está mais no time.'); }
    else if (c.elenco.length >= LIMITE_ELENCO) {
      if (sai !== 'auto' || c.dono) return erro('O ' + c.nome + ' está com ' + LIMITE_ELENCO + ' jogadores. Escolha quem sai (rescisão) pra abrir a vaga.');
      velho = geradoMaisFraco(c, j.pos);
      if (!velho) return erro('O ' + c.nome + ' está cheio só de jogadores de verdade. Alguém tem que sair antes.');
    }
    var k = -1; liga.livres.forEach(function (x, i) { if (x === j) k = i; });
    if (k >= 0) liga.livres.splice(k, 1);
    var lugarTitular = velho && c.titulares ? c.titulares.indexOf(velho.id) : -1;
    if (velho) { if (!j.numero || c.elenco.some(function (x) { return x !== velho && x.numero === j.numero; })) j.numero = velho.numero; tirarDoTime(liga, c, velho, 'deu lugar a ' + j.nome + ' no ' + c.nome); }
    if (!j.numero || c.elenco.some(function (x) { return x.numero === j.numero; })) j.numero = numeroLivre(c);
    j.contrato = j.contrato || 3;
    c.elenco.push(j);
    if (lugarTitular >= 0) c.titulares[lugarTitular] = j.id;
    noticia(liga, j.nome + ' agora joga no ' + c.nome + '.');
    return { ok: true, entrou: true, clube: c.sigla, saiu: velho ? velho.nome : '' };
  }
  // o dono do time deixa ou não. sai: quem sai pra abrir a vaga (obrigatório se o elenco está cheio)
  function responderEntrada(liga, sigla, pedidoId, aceita, sai) {
    var ped = (liga.pedidos || []).filter(function (x) { return x.id === pedidoId; })[0];
    if (!ped || ped.clube !== sigla) return erro('Pedido não encontrado.');
    if (ped.status !== 'pendente') return erro('Esse pedido já foi respondido.');
    if (!aceita) { ped.status = 'recusado'; return { ok: true, pedido: ped }; }
    var m = meuJogador(liga, ped.dono); if (!m || m.c) { ped.status = 'cancelado'; return erro('O jogador não está mais livre.'); }
    var c = liga.clubes[sigla];
    var quem = String(sai || ped.noLugarDe || '');
    if (quem) { var x = c.elenco[achar(c, quem)]; if (!x) return erro('Quem ia sair não está mais no time.'); if (x.pessoa && x.dono !== c.dono) return erro(x.nome + ' é jogador de uma pessoa: rescinda com ele antes, separado.'); }
    var r = colocarNoTime(liga, m.j, c, quem || null);
    if (r.ok) ped.status = 'aceito';
    return r;
  }
  // rescisão: o time libera um jogador, que fica sem clube (o elenco não pode ficar com menos de 16)
  function rescindir(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var j = c.elenco[achar(c, id)]; if (!j) return erro('Esse jogador não é do ' + c.nome + '.');
    if (c.elenco.length <= 16) return erro('O elenco não pode ficar com menos de 16.');
    tirarDoTime(liga, c, j, 'teve o contrato rescindido com o ' + c.nome);
    return { ok: true, saiu: j.nome };
  }
  // ===================== ajustes da liga (só quem organiza) =====================
  function configurarLiga(liga, p) {
    p = p || {};
    if (p.instaLiga !== undefined) { var a = handleInsta(p.instaLiga); if (a === null) return erro('@ da liga inválido.'); liga.config.instaLiga = a; }
    if (p.instaOrganizador !== undefined) { var b = handleInsta(p.instaOrganizador); if (b === null) return erro('@ inválido.'); liga.config.instaOrganizador = b; }
    return { ok: true, config: { instaLiga: liga.config.instaLiga || '', instaOrganizador: liga.config.instaOrganizador || '' } };
  }
  // ===================== número da camisa =====================
  // Jogador gerado (ou o jogador do próprio dono): troca na hora. Jogador de uma pessoa real: vira conversa.
  // O dono propõe o número (e, se quiser, um ajuste de salário por rodada); o jogador topa, recusa ou pede outro salário.
  // Se o número já é de outro jogador real, ele também precisa topar (e fica com o número antigo do primeiro).
  function precisaAceite(c, j) { return !!(j && j.pessoa && j.dono && j.dono !== c.dono); }
  function aplicarNumero(c, j, n, extra) {
    var outro = c.elenco.filter(function (x) { return x !== j && x.numero === n; })[0];
    if (outro) outro.numero = j.numero || numeroLivre(c);
    j.numero = n;
    if (extra) j.salarioExtra = clamp((j.salarioExtra | 0) + (extra | 0), -50000, 200000);
    return outro || null;
  }
  function mudarNumero(liga, sigla, jogadorId, numero, salarioExtra) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var j = c.elenco.filter(function (x) { return x.id === jogadorId; })[0]; if (!j) return erro('Esse jogador não é do ' + c.nome + '.');
    var n = clamp(numero | 0, 1, 99); if (n !== (numero | 0)) return erro('O número vai de 1 a 99.');
    if (n === j.numero) return erro(j.nome + ' já usa a ' + n + '.');
    var extra = clamp(salarioExtra | 0, -50000, 200000);
    var outro = c.elenco.filter(function (x) { return x !== j && x.numero === n; })[0] || null;
    if (!precisaAceite(c, j) && !precisaAceite(c, outro)) {
      aplicarNumero(c, j, n, extra);
      return { ok: true, feito: true, troca: outro ? outro.nome : '' };
    }
    liga.pedidosNumero = liga.pedidosNumero || [];
    if (liga.pedidosNumero.some(function (x) { return x.status === 'pendente' && (x.jogador === j.id || (outro && x.outro === outro.id)); })) return erro('Já tem uma conversa de número com esse jogador esperando resposta.');
    var ped = { id: 'N' + (liga.pedidosNumero.length + 1), clube: c.sigla, donoClube: c.dono || '', jogador: j.id, nome: j.nome, de: j.numero, numero: n,
                salarioExtra: extra, status: 'pendente', rodada: liga.rodadaAtual,
                donoJogador: precisaAceite(c, j) ? j.dono : '', aceiteJogador: !precisaAceite(c, j),
                outro: outro ? outro.id : '', outroNome: outro ? outro.nome : '', donoOutro: precisaAceite(c, outro) ? outro.dono : '', aceiteOutro: !precisaAceite(c, outro),
                contraSalario: null };
    liga.pedidosNumero.push(ped);
    return { ok: true, esperando: true, pedido: ped };
  }
  function pedidoNumero(liga, id) { return (liga.pedidosNumero || []).filter(function (x) { return x.id === id; })[0]; }
  function fecharNumero(liga, ped) {
    var c = liga.clubes[ped.clube], j = c && c.elenco.filter(function (x) { return x.id === ped.jogador; })[0];
    if (!j) { ped.status = 'cancelado'; return erro('O jogador não está mais no time.'); }
    var outro = ped.outro ? c.elenco.filter(function (x) { return x.id === ped.outro; })[0] : null;
    var agora = c.elenco.filter(function (x) { return x !== j && x.numero === ped.numero; })[0] || null;
    if ((agora || null) !== (outro || null)) { ped.status = 'cancelado'; return erro('A ' + ped.numero + ' mudou de dono no meio da conversa. Proponha de novo.'); }
    aplicarNumero(c, j, ped.numero, ped.salarioExtra);
    ped.status = 'concluido';
    noticia(liga, j.nome + ' agora veste a ' + ped.numero + ' no ' + c.nome + '.');
    return { ok: true, feito: true, pedido: ped };
  }
  // quem responde: o dono do jogador, o dono do outro jogador ou (numa contraproposta) o dono do time
  function responderNumero(liga, pessoa, pedidoId, aceita, contraSalario) {
    var ped = pedidoNumero(liga, pedidoId); if (!ped) return erro('Conversa não encontrada.');
    if (ped.status !== 'pendente') return erro('Essa conversa já terminou.');
    pessoa = String(pessoa || '');
    var c = liga.clubes[ped.clube]; if (!c) return erro('Clube não existe.');
    if (ped.contraSalario !== null && pessoa === c.dono && pessoa !== ped.donoJogador) { // o dono do time responde ao pedido de salário
      if (!aceita) { ped.status = 'recusado'; return { ok: true, pedido: ped }; }
      ped.salarioExtra = ped.contraSalario; ped.contraSalario = null; ped.aceiteJogador = true;
    } else if (pessoa && pessoa === ped.donoJogador && !ped.aceiteJogador) {
      if (contraSalario !== undefined && contraSalario !== null && contraSalario !== '' && !aceita) {
        ped.contraSalario = clamp(contraSalario | 0, -50000, 200000); return { ok: true, pedido: ped, contraproposta: true };
      }
      if (!aceita) { ped.status = 'recusado'; return { ok: true, pedido: ped }; }
      ped.aceiteJogador = true;
    } else if (pessoa && pessoa === ped.donoOutro && !ped.aceiteOutro) {
      if (!aceita) { ped.status = 'recusado'; return { ok: true, pedido: ped }; }
      ped.aceiteOutro = true;
    } else return erro('Essa resposta não é sua.');
    if (ped.aceiteJogador && ped.aceiteOutro && ped.contraSalario === null) return fecharNumero(liga, ped);
    return { ok: true, pedido: ped, esperando: true };
  }
  function cancelarNumero(liga, sigla, pedidoId) {
    var ped = pedidoNumero(liga, pedidoId); if (!ped || ped.clube !== sigla) return erro('Conversa não encontrada.');
    if (ped.status !== 'pendente') return erro('Essa conversa já terminou.');
    ped.status = 'cancelado'; return { ok: true, pedido: ped };
  }
  // o que espera a resposta desta pessoa: pedidos de entrada nos times dela e propostas pelo jogador dela
  function pendenciasDe(liga, dono, siglasDoDono) {
    siglasDoDono = siglasDoDono || liga.ordem.filter(function (s) { return liga.clubes[s].dono === dono; });
    return {
      entradas: (liga.pedidos || []).filter(function (x) { return x.status === 'pendente' && siglasDoDono.indexOf(x.clube) >= 0; }),
      propostasPeloMeuJogador: (liga.propostas || []).filter(function (x) { return x.status === 'pendente' && x.precisaJogador && x.donoJogador === dono && !x.aceiteJogador; }),
      fichas: (function () { var r = []; liga.ordem.forEach(function (s) { var c = liga.clubes[s]; c.elenco.forEach(function (j) { if (j.ficha && j.pessoa && j.dono === dono && c.dono !== dono) r.push({ id: j.id, nome: j.nome, clube: s, ficha: j.ficha }); }); }); return r; })(),
      numeros: (liga.pedidosNumero || []).filter(function (x) {
        if (x.status !== 'pendente') return false;
        if (x.donoJogador === dono && !x.aceiteJogador && x.contraSalario === null) return true;
        if (x.donoOutro === dono && !x.aceiteOutro) return true;
        return x.contraSalario !== null && siglasDoDono.indexOf(x.clube) >= 0 && x.donoJogador !== dono;
      })
    };
  }
  // ===================== identidade do clube: uniforme, bandeira e camisa da torcida =====================
  var COR = /^#[0-9a-fA-F]{6}$/;
  // os mesmos modelos de uniformes.js (lista aqui pra o servidor validar sem depender do desenho)
  var MODELOS_CAMISA = ['lisa', 'listras', 'listrasFinas', 'listrasLargas', 'aros', 'arosFinos', 'faixa', 'faixaPeito', 'faixaCentral', 'metade',
                        'quartos', 'xadrez', 'degrade', 'vPeito', 'ombros', 'laterais', 'pinceladas', 'gola', 'cruz', 'diagonalDupla',
                        'losangos', 'bolinhas', 'zigueZague', 'chevrons', 'faixaDupla', 'duasVerticais', 'faixaInvertida', 'ondas', 'camuflado',
                        'pixel', 'barra', 'metadeCima', 'listrasSomem', 'xadrezGrande', 'raios', 'tresListras', 'lateralLarga',
                        'golaLarga', 'metadeDiagonal', 'listrasDiagonais', 'arosLargos', 'peitoral', 'tresFaixasLado', 'gradeFina', 'listraUnica',
                        'listrasOnduladas', 'pontas', 'faixaBaixa', 'ombroUnico', 'mosaico', 'faixaCurva'];
  var DESENHOS_BANDEIRA = ['listras', 'verticais', 'diagonal', 'cruz', 'escudo', 'estrela', 'metade', 'xadrez', 'triangulo', 'faixaLateral',
                           'arosFinos', 'quartos', 'moldura', 'sol', 'verticaisFinas', 'tricolor', 'tricolorDeitada', 'circulo', 'losango',
                           'diagonalDupla', 'chevron', 'ondas', 'estrelas', 'bordaDupla', 'cantoSuperior'];
  function editarIdentidade(liga, sigla, p) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    c.identidade = c.identidade || {};
    function cores(o, chaves) { var r = {}; chaves.forEach(function (k) { if (o && COR.test(o[k] || '')) r[k] = o[k]; }); return r; }
    if (p.uniforme) {
      var u = p.uniforme, MODELOS = MODELOS_CAMISA;
      if (MODELOS.indexOf(u.modelo) >= 0) c.uniforme.modelo = u.modelo;
      Object.assign(c.uniforme, cores(u, ['calcao', 'meiao', 'goleiro', 'detalhe', 'numero']));
      var OPC_UNI = { gola: ['redonda', 'v', 'polo', 'alta', 'henley', 'retro', 'friso'], mangaTipo: ['curta', 'longa'], punho: ['liso', 'colorido', 'listrado'],
        tecido: ['liso', 'dryfit', 'favo', 'listrinha', 'diagonal', 'algodao', 'quadriculado'], fonteNumero: ['bloco', 'condensada', 'classica', 'arredondada', 'moderna', 'retro', 'maquina'],
        contornoNumero: ['sim', 'nao'], emblema: ['escudo', 'sigla', 'circulo', 'bordado', 'nenhum'], posEmblema: ['peito', 'centro'],
        fonteEmblema: ['bloco', 'condensada', 'classica', 'arredondada', 'moderna', 'retro', 'maquina'] };
      Object.keys(OPC_UNI).forEach(function (k) { if (OPC_UNI[k].indexOf(u[k]) >= 0) c.uniforme[k] = u[k]; });
      if (u.patrocinio !== undefined) c.uniforme.patrocinio = nomeLimpo(u.patrocinio, 20);
      if (u.reserva) c.identidade.reserva = Object.assign({ modelo: MODELOS.indexOf(u.reserva.modelo) >= 0 ? u.reserva.modelo : 'lisa' }, cores(u.reserva, ['primaria', 'secundaria', 'calcao', 'meiao']));
    }
    if (p.bandeira) {
      var b = p.bandeira, DES = DESENHOS_BANDEIRA;
      c.identidade.bandeira = Object.assign({ desenho: DES.indexOf(b.desenho) >= 0 ? b.desenho : 'listras', texto: nomeLimpo(b.texto, 24),
        escudo: ['meio', 'canto', 'nenhum'].indexOf(b.escudo) >= 0 ? b.escudo : 'meio' }, cores(b, ['cor1', 'cor2', 'cor3']));
    }
    if (p.torcida) {
      var t = p.torcida, EST = ['classica', 'listrada', 'retro', 'treino'].concat(MODELOS_CAMISA);
      c.identidade.torcida = Object.assign({ estilo: EST.indexOf(t.estilo) >= 0 ? t.estilo : 'classica', frase: nomeLimpo(t.frase, 26), numero: clamp(t.numero | 0, 0, 99) || 12,
        escudo: t.escudo !== false }, cores(t, ['cor1', 'cor2']));
    }
    return { ok: true, identidade: clone(c.identidade), uniforme: clone(c.uniforme) };
  }

  function proximaRodada(liga) {
    var r = Infinity; liga.jogos.forEach(function (j) { if (!j.placar && j.rodada < r) r = j.rodada; });
    return r === Infinity ? [] : liga.jogos.filter(function (j) { return j.rodada === r; });
  }
  // joga a partida inteira na hora (sem tela) e lança o resultado
  // passar o time pra outra pessoa (ou deixar sem dono). Quem pode passar é conferido por quem chama (painel ou servidor).
  function passarTime(liga, sigla, novo) {
    var c = liga.clubes[sigla]; if (!c) return erro('Time não encontrado.');
    var v = nomeLimpo(novo, 40);
    if (v === (c.dono || '')) return erro('Esse já é o dono.');
    c.dono = v || null;
    return { ok: true, clube: sigla, dono: c.dono };
  }
  // ===================== pedir um time (quem organiza analisa e aprova) =====================
  // Vaga: time que ainda está sem dono ou com quem organiza a liga. A pessoa pede, com o nome e o @ do time;
  // quem organiza aprova (o time passa pra ela, com o nome novo) ou recusa. Um pedido por pessoa de cada vez.
  // time reservado (liga.reservas[sigla]: o de quem organiza ou o de um sócio) não é vaga pra ninguém pedir
  function vagaDeTime(liga, c) { return !!c && !c.acesso && !(liga.reservas && liga.reservas[c.sigla]) && (!c.dono || (!!liga.organizador && c.dono === liga.organizador)); }
  // time novo, quando os times da liga já têm dono: entra na fila de acesso (não joga a liga em andamento,
  // joga a próxima disputa que quem organiza montar, como uma Série B / liga de acesso)
  function criarTimeNovo(liga, dono, p) {
    dono = nomeLimpo(dono, 40); p = p || {};
    if (dono.length < 2) return erro('Entre na liga antes de criar um time.');
    if (liga.ordem.some(function (s) { return liga.clubes[s].dono === dono; })) return erro('Você já cuida de um time.');
    if (!p.forcar && timesVagos(liga).length) return erro('Ainda tem time sem dono na liga: escolha um deles.');
    var nome = nomeLimpo(p.nome, 40); if (nome.length < 3) return erro('Põe o nome do time.');
    var sigla = String(p.sigla || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    if (sigla.length !== 3) return erro('A sigla tem 3 letras (ex.: FAL).');
    if (liga.clubes[sigla]) return erro('A sigla ' + sigla + ' já é de outro time. Escolha outra.');
    var insta = handleInsta(p.insta); if (insta === null) return erro('@ do Instagram inválido.');
    var cor1 = COR.test(p.cor1 || '') ? p.cor1 : '#1d4ed8', cor2 = COR.test(p.cor2 || '') ? p.cor2 : '#ffffff';
    var base = LT.gerarTime({ nome: nome, sigla: sigla, estado: '', cidade: nomeLimpo(p.cidade, 40), formacao: '4-4-2',
      cores: { primaria: cor1, secundaria: cor2 }, uniforme: { modelo: 'lisa', calcao: cor2, meiao: cor1, goleiro: '#f97316' },
      estadio: 'Estádio do ' + nome });
    var c = adicionarClube(liga, base, dono);
    c.gestor = dono; c.insta = insta || ''; c.acesso = true; c.gerado = true;
    noticia(liga, 'O ' + nome + ' chega pra liga de acesso, de ' + dono + '.');
    return { ok: true, clube: c.sigla, nome: c.nome, acesso: true };
  }
  function timesVagos(liga) { return liga.ordem.filter(function (s) { return vagaDeTime(liga, liga.clubes[s]); }); }
  function pedirTime(liga, dono, sigla, p) {
    dono = nomeLimpo(dono, 40); if (dono.length < 2) return erro('Entre na liga antes de pedir um time.');
    p = p || {};
    if (liga.organizador && dono === liga.organizador) return erro('Você organiza a liga: os times vagos já são seus.');
    if (liga.ordem.some(function (s) { return liga.clubes[s].dono === dono; })) return erro('Você já cuida de um time.');
    var c = liga.clubes[String(sigla || '').toUpperCase()]; if (!c) return erro('Escolha a vaga.');
    if (!vagaDeTime(liga, c)) return erro('Esse time já tem dono. Escolha outra vaga.');
    liga.pedidosTime = liga.pedidosTime || [];
    if (liga.pedidosTime.some(function (x) { return x.dono === dono && x.status === 'pendente'; })) return erro('Você já tem um pedido de time esperando resposta.');
    var insta = handleInsta(p.insta); if (!insta) return erro('Põe o @ do Instagram do time (ou o seu).');
    var nome = nomeLimpo(p.nome, 40); if (nome && nome.length < 3) return erro('O nome do time está curto demais.');
    var ped = { id: 'T' + (liga.pedidosTime.length + 1), dono: dono, clube: c.sigla, nome: nome, insta: insta,
                cidade: nomeLimpo(p.cidade, 40), mensagem: nomeLimpo(p.mensagem, 200), status: 'pendente', rodada: liga.rodadaAtual };
    liga.pedidosTime.push(ped);
    return { ok: true, pedido: ped, esperando: true };
  }
  function responderPedidoTime(liga, id, aceita) {
    var ped = (liga.pedidosTime || []).filter(function (x) { return x.id === id; })[0];
    if (!ped || ped.status !== 'pendente') return erro('Pedido não encontrado.');
    if (aceita !== true) { ped.status = 'recusado'; return { ok: true, recusado: true }; }
    var c = liga.clubes[ped.clube];
    if (!vagaDeTime(liga, c)) return erro('Esse time já foi pra outra pessoa. Recuse este pedido.');
    if (liga.ordem.some(function (s) { return liga.clubes[s].dono === ped.dono; })) return erro(ped.dono + ' já cuida de um time.');
    c.dono = ped.dono; c.gestor = ped.dono; c.insta = ped.insta;
    if (ped.nome) c.nome = ped.nome;
    if (ped.cidade) c.cidade = ped.cidade;
    ped.status = 'aceito';
    liga.pedidosTime.forEach(function (x) { if (x !== ped && x.status === 'pendente' && (x.clube === ped.clube || x.dono === ped.dono)) x.status = 'recusado'; });
    noticia(liga, c.nome + ' agora é de ' + ped.dono + '.');
    return { ok: true, clube: c.sigla, dono: c.dono };
  }
  // jogador que quem organiza criou pra um seguidor (dono provisório) passa pra pessoa quando ela entra com o convite
  function assumirJogador(liga, de, para) {
    de = String(de || ''); para = nomeLimpo(para, 40);
    var m = meuJogador(liga, de); if (!m) return erro('Esse jogador não existe mais.');
    if (para.length < 2) return erro('Entre na liga antes.');
    if (meuJogador(liga, para)) return erro('Você já tem um jogador na liga. Fale com quem organiza.');
    m.j.dono = para;
    (liga.pedidos || []).forEach(function (x) { if (x.dono === de) x.dono = para; });
    (liga.propostas || []).forEach(function (x) { if (x.donoJogador === de) x.donoJogador = para; });
    (liga.pedidosNumero || []).forEach(function (x) { if (x.donoJogador === de) x.donoJogador = para; if (x.donoOutro === de) x.donoOutro = para; });
    return { ok: true, jogador: m.j };
  }
  // ===================== horário de verdade =====================
  // Jogo da liga e amistoso marcado acontecem no horário, sem acelerar nem pular. O placar só entra depois que ele termina
  // (bola rolando + intervalo + uma folga pro acréscimo). Antes disso ninguém simula, nem quem organiza.
  function acharJogo(liga, id) {
    return liga.jogos.filter(function (j) { return j.id === id; })[0]
        || jogosTorneios(liga).filter(function (j) { return j.id === id; })[0]
        || (liga.amistosos || []).filter(function (j) { return j.id === id && j.status === 'aceito'; })[0] || null;
  }
  function fimPrevisto(liga, jogo) {
    if (!jogo || !jogo.inicio) return 0;
    var cfg = liga.config; return Date.parse(jogo.inicio) + (cfg.duracaoSeg + cfg.intervaloTempoSeg + 300) * 1000;
  }
  // 'livre' (sem horário), 'antes', 'aovivo' (já começou e ainda não acabou) ou 'encerrado'
  function estadoHorario(liga, jogo, agoraMs) {
    if (!jogo) return 'livre';
    if (jogo.placar) return 'encerrado';
    if (!jogo.inicio || (liga && liga.config && liga.config.livre)) return 'livre';
    var t = agoraMs || Date.now();
    if (t < Date.parse(jogo.inicio)) return 'antes';
    return t < fimPrevisto(liga, jogo) ? 'aovivo' : 'encerrado';
  }
  // fecha sozinho todo jogo marcado cujo horário já passou (mesma semente do 3D, então o placar bate com o que passou na tela)
  function fecharVencidos(liga, agoraMs) {
    if (liga.config && liga.config.livre) return 0; // liga de treino: joga quando quiser, nada fecha pelo relógio
    var t = agoraMs || Date.now(), n = 0;
    var lista = liga.jogos.concat((liga.amistosos || []).filter(function (a) { return a.status === 'aceito'; }));
    // jogos de campeonato: um de cada vez na ordem do horário, porque fechar uma fase marca a próxima
    for (var volta = 0; volta < 20; volta++) {
      var vencido = jogosTorneios(liga).filter(function (j) { return !j.placar && j.inicio && fimPrevisto(liga, j) <= t; })
        .sort(function (a, b) { return Date.parse(a.inicio) - Date.parse(b.inicio); });
      if (!vencido.length) break;
      vencido.forEach(function (j) { if (!j.placar && simularJogo(liga, j.id, t).ok) n++; });
    }
    lista.forEach(function (j) {
      if (!j.placar && j.inicio && fimPrevisto(liga, j) <= t && simularJogo(liga, j.id, t).ok) n++;
    });
    return n;
  }
  // a liga de treino mora no aparelho (espaço curto): guarda a foto dos 80 jogos mais recentes; a oficial guarda todos
  function limitarFotos(liga) {
    if (!(liga.config && liga.config.livre)) return;
    var feitos = liga.jogos.concat(jogosTorneios(liga), liga.amistosos || []).filter(function (j) { return j.op && j.placar; })
      .sort(function (a, b) { return Date.parse(b.inicio || 0) - Date.parse(a.inicio || 0); });
    feitos.slice(80).forEach(function (j) { delete j.op; });
  }
  function simularJogo(liga, jogoId, agoraMs) {
    var jogo = acharJogo(liga, jogoId);
    if (!jogo || jogo.placar) return erro('Esse jogo não existe ou já foi jogado.');
    if (jogo.inicio && !liga.config.livre && (agoraMs || Date.now()) < fimPrevisto(liga, jogo))
      return erro('Esse jogo é ' + horaLocal(jogo.inicio, liga.config.fuso) + ' e acontece no horário, sem pular. O placar entra quando ele terminar.');
    // guarda os times do jeito que entraram: a reprise refaz exatamente esse jogo, lance por lance
    if (!jogo.op) { jogo.op = fotoPartida(opcoesPartida(liga, jogo)); limitarFotos(liga); }
    var partida = Sim.simularCompleta(opcoesPartida(liga, jogo)), r = partida.resumo(), esc = null;
    try { esc = partida.info().times.map(function (T) { return T.escalacao.map(function (j) { return j.id; }); }); } catch (e) { esc = null; }
    var rel = registrarResultado(liga, jogoId, r, esc);
    return { ok: true, jogo: jogo, placar: r.placar, gols: r.gols, relatorio: rel };
  }

  // ===================== modo carreira (liga de treino, config.livre) =====================
  // Os jogos têm data só pra dar a ordem: um atrás do outro, na hora que a pessoa quiser.
  function pendentesEmOrdem(liga) {
    return liga.jogos.concat(jogosTorneios(liga)).filter(function (j) { return !j.placar && j.inicio; })
      .sort(function (a, b) { return Date.parse(a.inicio) - Date.parse(b.inicio) || (a.id < b.id ? -1 : 1); });
  }
  // simula tudo que vem antes desse horário (as outras rodadas, as fases dos campeonatos)
  function simularAte(liga, limiteMs) {
    if (!liga.config.livre) return 0;
    var n = 0;
    for (var guarda = 0; guarda < 3000; guarda++) {
      var j = pendentesEmOrdem(liga)[0];
      if (!j || Date.parse(j.inicio) >= limiteMs) break;
      if (simularJogo(liga, j.id).ok) n++; else break;
    }
    return n;
  }
  // depois do jogo da pessoa: fecha os outros jogos do mesmo dia (a rodada)
  function fecharDiaDe(liga, jogoId) {
    var jogo = acharJogo(liga, jogoId) || liga.jogos.concat(jogosTorneios(liga)).filter(function (j) { return j.id === jogoId; })[0];
    if (!jogo || !jogo.inicio) return 0;
    var off = parseFuso(liga.config.fuso), dia = function (iso) { return new Date(Date.parse(iso) + off * 60000).toISOString().slice(0, 10); };
    var d = dia(jogo.inicio), n = 0;
    pendentesEmOrdem(liga).filter(function (j) { return dia(j.inicio) === d; }).forEach(function (j) { if (simularJogo(liga, j.id).ok) n++; });
    return n;
  }
  // próximo jogo do time (ou o próximo de todos, sem time)
  function proximoJogoLivre(liga, sigla) {
    var l = pendentesEmOrdem(liga);
    return (sigla && l.filter(function (j) { return j.casa === sigla || j.fora === sigla; })[0]) || l[0] || null;
  }
  // amistoso na hora, fora da tabela: não salva nada na liga (nem cansaço, nem ranking)
  function opcoesAmistosoLivre(liga, casa, fora, semente) {
    if (!liga.clubes[casa] || !liga.clubes[fora] || casa === fora) return null;
    return opcoesPartida(liga, { casa: casa, fora: fora, semente: semente || 1 + Math.floor(Math.random() * 999999998), semCansaco: true });
  }

  // ===================== campeonatos extras (copa, Série A/B, regional, liga de acesso) =====================
  // Cada um tem formato próprio e os jogos dele ficam em liga.torneios[i].jogos (a liga principal continua em liga.jogos).
  // Os jogos acontecem no horário, igual os da liga: o servidor fecha sozinho e o próximo mata-mata é sorteado na hora.
  var FORMATOS = { pontos: 'Pontos corridos', mata: 'Mata-mata (ida e volta)', tiro: 'Tiro curto (jogo único, quem perde sai)', grupos: 'Grupos + mata-mata' };
  var TIPOS_TORNEIO = { serieA: 'Série A', serieB: 'Série B', regional: 'Regional', copa: 'Copa', acesso: 'Liga de acesso', outro: 'Outro' };
  function jogosTorneios(liga) { var r = []; (liga.torneios || []).forEach(function (t) { r.push.apply(r, t.jogos || []); }); return r; }
  function torneioDe(liga, id) { return (liga.torneios || []).filter(function (t) { return t.id === id; })[0] || null; }
  // todos os jogos com horário (liga, campeonatos e amistosos aceitos), pra não marcar dois jogos do mesmo time no mesmo dia
  function todosComHorario(liga) {
    return liga.jogos.concat(jogosTorneios(liga), (liga.amistosos || []).filter(function (a) { return a.status === 'aceito' || a.status === 'proposto'; }))
      .filter(function (j) { return j.inicio; });
  }
  function proximoDiaLivre(liga, t, siglas, aPartirMs) {
    var cfg = liga.config, off = -parseFuso(cfg.fuso), pular = cfg.pularDatas || [], dias = t.cfg.dias;
    function dataLocal(ms) { return new Date(ms - off * 60000).toISOString().slice(0, 10); }
    function diaSemana(ms) { return new Date(ms - off * 60000).getUTCDay(); }
    var ocupados = {};
    todosComHorario(liga).forEach(function (j) { if (siglas.indexOf(j.casa) >= 0 || siglas.indexOf(j.fora) >= 0) ocupados[dataLocal(Date.parse(j.inicio))] = true; });
    var d = Date.parse(dataLocal(aPartirMs) + 'T' + t.cfg.hora + ':00' + cfg.fuso);
    if (d < aPartirMs) d += 86400000;
    for (var i = 0; i < 400; i++, d += 86400000) {
      var dl = dataLocal(d);
      if (dias.indexOf(diaSemana(d)) >= 0 && pular.indexOf(dl) < 0 && !ocupados[dl]) return d;
    }
    return d;
  }
  // marca uma leva de jogos (uma rodada, uma fase) no próximo dia livre de todos os times dela
  function marcarLeva(liga, t, pares, extra) {
    var cfg = liga.config, siglas = [];
    pares.forEach(function (p) { siglas.push(p[0], p[1]); });
    var d = proximoDiaLivre(liga, t, siglas, Math.max(t.cursor || 0, Date.parse(t.cfg.inicio + 'T00:00:00' + cfg.fuso), t.leva ? Date.now() : 0));
    t.leva = (t.leva | 0) + 1;
    pares.forEach(function (p, k) {
      var desloc = cfg.modoRodada === 'simultaneo' ? 0 : k * (minutosJogo(cfg) + cfg.intervaloJogosSeg / 60);
      var j = { id: t.id + '-L' + t.leva + '-J' + (k + 1), torneio: t.id, leva: t.leva, rodada: t.leva, casa: p[0], fora: p[1],
                inicio: new Date(d + desloc * 60000).toISOString(), semente: 1 + Math.floor(rng(liga) * 999999998), placar: null, oficial: true, react: false };
      Object.keys(extra || {}).forEach(function (x) { j[x] = extra[x]; });
      if (p[2]) Object.keys(p[2]).forEach(function (x) { j[x] = p[2][x]; });
      t.jogos.push(j);
    });
    t.cursor = d + 86400000;
  }
  function nomeFase(n) { return n <= 2 ? 'Final' : n <= 4 ? 'Semifinal' : n <= 8 ? 'Quartas de final' : n <= 16 ? 'Oitavas de final' : 'Primeira fase'; }
  // chaveamento: os primeiros da lista folgam se não fechar 2, 4, 8...; o resto joga o primeiro contra o último
  function montarMata(liga, t, vivos) {
    var P = 1; while (P < vivos.length) P *= 2;
    var folgas = P - vivos.length, joga = vivos.slice(folgas), pares = [];
    t.fase = (t.fase | 0) + 1; t.etapa = 'mata'; t.folgas = vivos.slice(0, folgas);
    var nome = nomeFase(vivos.length);
    for (var i = 0; i < joga.length / 2; i++) pares.push([joga[i], joga[joga.length - 1 - i], { confronto: t.fase + '-' + (i + 1) }]);
    if (!pares.length) return;
    if (t.formato === 'mata') {
      marcarLeva(liga, t, pares, { fase: t.fase, nomeFase: nome + ' (ida)', perna: 1 });
      marcarLeva(liga, t, pares.map(function (p) { return [p[1], p[0], p[2]]; }), { fase: t.fase, nomeFase: nome + ' (volta)', perna: 2 });
    } else marcarLeva(liga, t, pares, { fase: t.fase, nomeFase: nome, perna: 0 });
  }
  function criarTorneio(liga, p) {
    p = p || {};
    var nome = nomeLimpo(p.nome, 40); if (nome.length < 3) return erro('Dá um nome pro campeonato (3 letras ou mais).');
    if (!FORMATOS[p.formato]) return erro('Escolha o formato do campeonato.');
    var tipo = TIPOS_TORNEIO[p.tipo] ? p.tipo : 'outro', vistos = {};
    var times = (Array.isArray(p.times) ? p.times : []).map(function (s) { return String(s || '').toUpperCase(); })
      .filter(function (s) { if (!liga.clubes[s] || vistos[s]) return false; vistos[s] = true; return true; });
    if (times.length < 2) return erro('Escolha pelo menos 2 times.');
    if (times.length > 32) return erro('No máximo 32 times por campeonato.');
    var grupos = p.formato === 'grupos' ? ([2, 4].indexOf(p.grupos | 0) >= 0 ? p.grupos | 0 : 2) : 0, passam = [1, 2].indexOf(p.passam | 0) >= 0 ? p.passam | 0 : 2;
    if (grupos && times.length < grupos * 2) return erro('Com ' + grupos + ' grupos precisa de pelo menos ' + (grupos * 2) + ' times.');
    if (grupos && grupos * passam < 2) passam = 2;
    var inicio = /^\d{4}-\d\d-\d\d$/.test(p.inicio || '') && !isNaN(Date.parse(p.inicio)) ? p.inicio : liga.config.inicio;
    var hora = /^([01]\d|2[0-3]):[0-5]\d$/.test(p.hora || '') ? p.hora : liga.config.hora;
    var dias = (Array.isArray(p.dias) ? p.dias : []).map(function (x) { return x | 0; }).filter(function (x, i, a) { return x >= 0 && x <= 6 && a.indexOf(x) === i; });
    if (!dias.length) dias = (liga.config.dias || [6]).slice();
    liga.torneios = liga.torneios || [];
    var t = { id: 'C' + liga.temporada + '-' + (liga.torneios.length + 1), nome: nome, tipo: tipo, formato: p.formato, times: times, status: 'andamento',
              criado: new Date().toISOString(), jogos: [], fase: 0, leva: 0, campeao: null,
              cfg: { inicio: inicio, hora: hora, dias: dias, idaVolta: !!p.idaVolta, grupos: grupos, passam: passam,
                     sobem: clamp(p.sobem | 0, 0, times.length), descem: clamp(p.descem | 0, 0, times.length) } };
    t.cursor = Math.max(Date.now(), Date.parse(inicio + 'T00:00:00' + liga.config.fuso));
    var ordem = times.slice(); // a ordem escolhida vale como cabeça de chave
    if (p.formato === 'pontos') {
      t.etapa = 'pontos'; t.fase = 1;
      var rods = paresRodadas(ordem); if (!t.cfg.idaVolta) rods = rods.slice(0, rods.length / 2);
      rods.forEach(function (js, r) { marcarLeva(liga, t, js, { fase: 1, nomeFase: 'Rodada ' + (r + 1) }); });
    } else if (p.formato === 'grupos') {
      t.etapa = 'grupos'; t.fase = 1; t.grupos = {};
      var letras = 'ABCD';
      ordem.forEach(function (s, i) { var g = letras[(Math.floor(i / grupos) % 2 ? grupos - 1 - i % grupos : i % grupos)]; (t.grupos[g] = t.grupos[g] || []).push(s); });
      var porRodada = [];
      Object.keys(t.grupos).forEach(function (g) {
        var rods2 = paresRodadas(t.grupos[g]); rods2 = rods2.slice(0, rods2.length / 2);
        rods2.forEach(function (js, r) { porRodada[r] = (porRodada[r] || []).concat(js.map(function (x) { return [x[0], x[1], { grupo: g }]; })); });
      });
      porRodada.forEach(function (js, r) { marcarLeva(liga, t, js, { fase: 1, nomeFase: 'Grupos, rodada ' + (r + 1) }); });
    } else montarMata(liga, t, ordem);
    liga.torneios.push(t);
    noticia(liga, 'Começa o ' + nome + ' (' + FORMATOS[t.formato].split(' (')[0].toLowerCase() + ', ' + times.length + ' times).');
    return { ok: true, torneio: { id: t.id, nome: t.nome, jogos: t.jogos.length } };
  }
  // liga principal: turno único ou ida e volta, dia e hora. Só antes do primeiro jogo (depois a tabela já valeu).
  function refazerCalendario(liga, p) {
    p = p || {};
    if (liga.jogos.some(function (j) { return j.placar; })) return erro('A liga já começou. Dá pra mudar o formato só antes do primeiro jogo; crie um campeonato novo pra testar outro formato.');
    var cfg = liga.config, novo = {};
    if (p.turnos !== undefined) { if ([1, 2].indexOf(p.turnos | 0) < 0) return erro('Escolha turno único ou ida e volta.'); novo.turnos = p.turnos | 0; }
    if (p.inicio !== undefined) { if (!/^\d{4}-\d\d-\d\d$/.test(p.inicio) || isNaN(Date.parse(p.inicio))) return erro('Data de início inválida.'); novo.inicio = p.inicio; }
    if (p.hora !== undefined) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.hora)) return erro('Hora inválida.'); novo.hora = p.hora; }
    if (p.dias !== undefined) {
      var dias = (Array.isArray(p.dias) ? p.dias : []).map(function (x) { return x | 0; }).filter(function (x, i, a) { return x >= 0 && x <= 6 && a.indexOf(x) === i; });
      if (!dias.length) return erro('Escolha pelo menos um dia da semana.'); novo.dias = dias;
    }
    Object.keys(novo).forEach(function (k) { cfg[k] = novo[k]; });
    montarCalendario(liga);
    noticia(liga, 'Calendário da liga refeito: ' + (cfg.turnos === 1 ? 'turno único' : 'ida e volta') + ', estreia ' + horaLocal(liga.jogos[0] ? liga.jogos[0].inicio : new Date().toISOString(), cfg.fuso) + '.');
    return { ok: true, jogos: liga.jogos.length };
  }
  function cancelarTorneio(liga, id) {
    var t = torneioDe(liga, id); if (!t) return erro('Campeonato não encontrado.');
    if (t.status !== 'andamento') return erro('Esse campeonato já terminou.');
    t.jogos = t.jogos.filter(function (j) { return j.placar; }); t.status = 'cancelado';
    noticia(liga, 'O ' + t.nome + ' foi cancelado.');
    return { ok: true };
  }
  // classificação de pontos corridos (ou de um grupo)
  function tabelaTorneio(liga, t, grupo) {
    var lista = grupo ? (t.grupos || {})[grupo] || [] : t.times, x = {};
    lista.forEach(function (s) { var c = liga.clubes[s]; x[s] = { sigla: s, nome: c ? c.nome : s, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pts: 0 }; });
    t.jogos.forEach(function (j) {
      if (!j.placar || j.fase !== 1 || !x[j.casa] || !x[j.fora] || (grupo && j.grupo !== grupo)) return;
      var a = x[j.casa], b = x[j.fora], ga = j.placar[0], gb = j.placar[1];
      a.j++; b.j++; a.gp += ga; a.gc += gb; b.gp += gb; b.gc += ga;
      if (ga > gb) { a.v++; b.d++; a.pts += 3; } else if (gb > ga) { b.v++; a.d++; b.pts += 3; } else { a.e++; b.e++; a.pts++; b.pts++; }
    });
    return Object.keys(x).map(function (k) { x[k].sg = x[k].gp - x[k].gc; return x[k]; })
      .sort(function (a, b) { return b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp || a.nome.localeCompare(b.nome); });
  }
  // pênaltis: decididos pela semente do jogo (sempre o mesmo resultado pro mesmo jogo)
  function baterPenaltis(jogo) {
    var s = (jogo.semente | 0) ^ 0x5bd1e995;
    function r() { s = (s + 0x6D2B79F5) | 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var a = 0, b = 0, i;
    for (i = 0; i < 5; i++) { if (r() < 0.75) a++; if (r() < 0.75) b++; }
    for (i = 0; a === b && i < 50; i++) { if (r() < 0.75) a++; if (r() < 0.75) b++; }
    if (a === b) a++;
    return [a, b];
  }
  // quem passa num confronto de mata-mata (soma da ida e volta; empate vai pros pênaltis no último jogo)
  function vencedorConfronto(t, conf) {
    var js = t.jogos.filter(function (j) { return j.confronto === conf; }), ult = js[js.length - 1];
    if (!ult || js.some(function (j) { return !j.placar; })) return null;
    var dono = ult.fora, outro = ult.casa, gd = 0, go = 0; // dono = mandante da ida
    js.forEach(function (j) { if (j.casa === dono) { gd += j.placar[0]; go += j.placar[1]; } else { gd += j.placar[1]; go += j.placar[0]; } });
    if (js.length === 1) { dono = ult.casa; outro = ult.fora; gd = ult.placar[0]; go = ult.placar[1]; }
    if (gd !== go) return gd > go ? dono : outro;
    if (!ult.penaltis) ult.penaltis = baterPenaltis(ult);
    return ult.penaltis[0] > ult.penaltis[1] ? ult.casa : ult.fora;
  }
  function encerrarTorneio(liga, t, campeao) {
    t.status = 'encerrado'; t.campeao = campeao;
    if (t.etapa === 'pontos') {
      var tab = tabelaTorneio(liga, t);
      t.sobem = tab.slice(0, t.cfg.sobem).map(function (x) { return x.sigla; });
      t.descem = t.cfg.descem ? tab.slice(-t.cfg.descem).map(function (x) { return x.sigla; }) : [];
    }
    var c = liga.clubes[campeao];
    if (c) { c.titulos = (c.titulos || []).concat([{ torneio: t.id, nome: t.nome, temporada: liga.temporada }]); c.fama = clamp(c.fama + 5, 1, 100); }
    noticia(liga, (c ? c.nome : campeao) + ' é campeão do ' + t.nome + '!' + (t.sobem && t.sobem.length ? ' Sobem: ' + t.sobem.map(function (s) { return liga.clubes[s] ? liga.clubes[s].nome : s; }).join(', ') + '.' : ''));
  }
  // depois de cada jogo de campeonato: fecha a fase e marca a próxima quando todos os jogos dela terminaram
  function avancarTorneio(liga, t) {
    if (!t || t.status !== 'andamento') return;
    var daFase = t.jogos.filter(function (j) { return j.fase === t.fase; });
    if (!daFase.length || daFase.some(function (j) { return !j.placar; })) return;
    if (t.etapa === 'pontos') return encerrarTorneio(liga, t, tabelaTorneio(liga, t)[0].sigla);
    if (t.etapa === 'grupos') {
      var gs = Object.keys(t.grupos).sort(), pos = [];
      gs.forEach(function (g) { tabelaTorneio(liga, t, g).slice(0, t.cfg.passam).forEach(function (x, i) { (pos[i] = pos[i] || []).push(x.sigla); }); });
      var vivos = pos[0].concat(pos[1] || []); // 1º do A pega o 2º do último grupo (nunca dois do mesmo grupo)
      noticia(liga, 'Fim dos grupos do ' + t.nome + '. Classificados: ' + vivos.map(function (s) { return liga.clubes[s].nome; }).join(', ') + '.');
      t.formatoMata = 'tiro'; return montarMata(liga, t, vivos);
    }
    var confs = []; daFase.forEach(function (j) { if (confs.indexOf(j.confronto) < 0) confs.push(j.confronto); });
    var vivos2 = (t.folgas || []).concat(confs.map(function (k) { return vencedorConfronto(t, k); }));
    if (vivos2.length === 1) return encerrarTorneio(liga, t, vivos2[0]);
    montarMata(liga, t, vivos2);
  }

  // ===================== amistosos (os dois clubes precisam aceitar) =====================
  function proporAmistoso(liga, de, para, inicioIso) {
    if (!liga.clubes[de] || !liga.clubes[para] || de === para) return erro('Clubes inválidos.');
    if (inicioIso !== undefined && inicioIso !== null) {
      var ms = Date.parse(inicioIso);
      if (isNaN(ms)) return erro('Dia e hora do amistoso não valem.');
      if (ms < Date.now()) return erro('Esse horário já passou.');
      var janela = ((liga.config.duracaoSeg || 0) + (liga.config.intervaloTempoSeg || 0)) * 1000 + 30 * 60000;
      var choque = liga.jogos.concat(jogosTorneios(liga), (liga.amistosos || []).filter(function (x) { return x.status === 'aceito' || x.status === 'proposto'; })).filter(function (j) {
        return !j.placar && j.inicio && (j.casa === de || j.fora === de || j.casa === para || j.fora === para) && Math.abs(Date.parse(j.inicio) - ms) < janela;
      })[0];
      if (choque) return erro('Bate com outro jogo de ' + liga.clubes[de].nome + ' ou ' + liga.clubes[para].nome + ' nesse horário.');
      inicioIso = new Date(ms).toISOString();
    }
    var a = { id: 'A' + liga.temporada + '-' + (liga.amistosos.length + 1), casa: de, fora: para, inicio: inicioIso || null,
              status: 'proposto', aceites: [de], oficial: false, placar: null, semente: 1 + Math.floor(rng(liga) * 999999998) };
    liga.amistosos.push(a);
    if (!liga.clubes[para].dono) responderAmistoso(liga, a.id, para, rng(liga) < 0.7); // bot responde na hora
    return { ok: true, amistoso: a };
  }
  function responderAmistoso(liga, id, sigla, aceita) {
    var a = liga.amistosos.filter(function (x) { return x.id === id; })[0]; if (!a) return erro('Amistoso não existe.');
    if (a.status !== 'proposto' || sigla !== a.fora) return erro('Só o clube convidado responde.');
    a.status = aceita ? 'aceito' : 'recusado'; if (aceita) a.aceites.push(sigla);
    return { ok: true, amistoso: a };
  }

  // ===================== inscrição de clube pelo site (rascunho; desligado por padrão) =====================
  function pedirClube(liga, p) {
    if (!liga.config.cadastroAberto) return erro('Inscrições fechadas por enquanto.');
    var insta = handleInsta(p.insta); if (!insta) return erro('Pra criar time precisa do @ do Instagram do time.');
    var sigla = String(p.sigla || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    if (sigla.length !== 3 || liga.clubes[sigla]) return erro('Sigla inválida ou já usada.');
    var regra = checarRegraTime(liga, p); if (!regra.ok) return regra;
    var reais = regra.reais.map(function (x, i) { return { id: sigla.toLowerCase() + '-r' + i + '-' + Sim.hashTexto(x.insta).toString(36), nome: x.nome, pos: x.pos, insta: x.insta, criado: true, consentimento: true, visual: x.visual || undefined }; });
    var base = { nome: String(p.nome || '').replace(/[<>]/g, '').slice(0, 40), sigla: sigla, cores: p.cores || { primaria: '#1d4ed8', secundaria: '#ffffff' },
                 formacao: '4-4-2', jogadores: reais, estadio: { nome: 'Estádio do ' + sigla } };
    var c = adicionarClube(liga, base, String(p.dono || ''));
    c.insta = insta; c.pendente = true; // só joga quando tiver jogadores cadastrados e a organização liberar
    var codigo = 'HL-' + sigla + '-' + Math.floor(rng(liga) * 1e8).toString(36).toUpperCase();
    liga.convites[codigo] = sigla;
    return { ok: true, sigla: sigla, convite: codigo, jogadoresReais: reais.length, faltam: Math.max(0, liga.config.jogadoresPorTime - reais.length) };
  }
  // ===================== a 1ª liga começa gerada; depois gente de verdade entra no lugar =====================
  function nomeLimpo(x, max) { return String(x || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 30); }
  // um amigo cria o time dele e ele entra no lugar de um time gerado (a tabela e o calendário continuam iguais)
  // Regra de time (fora da liga de teste): gestor + pelo menos N jogadores de verdade, cada um com autorização.
  // Os jogadores reais vêm em p.jogadores [{ nome, pos, insta, consentimento: true }]; o resto do elenco segue gerado.
  function checarRegraTime(liga, p) {
    if (liga.config.ligaDeTeste) return { ok: true, reais: [] };
    var gestor = nomeLimpo(p.gestor || p.dono, 40); if (gestor.length < 2) return erro('O time precisa de um gestor (nome ou @ de quem cuida do time).');
    var min = liga.config.minimoJogadoresReais || 5, vistos = {}, reais = [];
    var lista = Array.isArray(p.jogadores) ? p.jogadores : [];
    for (var i = 0; i < lista.length; i++) {
      var x = lista[i] || {};
      if (x.consentimento !== true) return erro('Todo jogador de verdade precisa ter autorizado o uso do nome.');
      var nome = nomeLimpo(x.nome); if (nome.length < 2) return erro('Falta o nome de um jogador.');
      var insta = handleInsta(x.insta); if (!insta) return erro('Falta o @ do Instagram de ' + nome + ' (é como a gente sabe que é gente de verdade).');
      if (vistos[insta]) return erro('O @' + insta + ' apareceu duas vezes.');
      vistos[insta] = true;
      reais.push({ nome: nome, insta: insta, pos: Sim.normalizarPos(x.pos || 'MEI'), visual: x.visual || null });
    }
    if (reais.length < min) return erro('Pra inscrever o time precisa de pelo menos ' + min + ' jogadores de verdade. Faltam ' + (min - reais.length) + '.');
    return { ok: true, reais: reais, gestor: gestor };
  }
  function substituirTime(liga, siglaGerada, p) {
    var c = liga.clubes[siglaGerada]; if (!c) return erro('Time não encontrado.');
    if (c.dono) return erro('Esse time já tem dono.');
    var regra = checarRegraTime(liga, p || {}); if (!regra.ok) return regra;
    var insta = handleInsta(p.insta); if (!insta) return erro('Pra criar time precisa do @ do Instagram do time.');
    var nome = nomeLimpo(p.nome, 40); if (nome.length < 3) return erro('Põe o nome do time.');
    c.nome = nome; c.insta = insta; c.dono = String(p.dono || ''); c.gerado = false;
    if (p.cidade) c.cidade = nomeLimpo(p.cidade, 40);
    if (p.cores && /^#[0-9a-fA-F]{6}$/.test(p.cores.primaria || '') && /^#[0-9a-fA-F]{6}$/.test(p.cores.secundaria || '')) c.cores = { primaria: p.cores.primaria, secundaria: p.cores.secundaria };
    if (p.estadio) c.estadio.nome = nomeLimpo(p.estadio, 40);
    var codigo = 'HL-' + siglaGerada + '-' + Math.floor(rng(liga) * 1e8).toString(36).toUpperCase();
    liga.convites[codigo] = siglaGerada;
    // os jogadores de verdade entram no lugar de gerados da mesma posição (ou de quem sobrar)
    var entraram = [];
    regra.reais.forEach(function (x) {
      var alvo = c.elenco.filter(function (j) { return !j.criado && Sim.normalizarPos(j.pos) === x.pos; })[0] || c.elenco.filter(function (j) { return !j.criado; })[0];
      if (!alvo) return;
      var r = substituirJogador(liga, siglaGerada, alvo.id, { nome: x.nome, insta: x.insta, consentimento: true, visual: x.visual });
      if (r.ok) entraram.push(r.jogador.nome);
    });
    noticia(liga, 'O ' + nome + ' chega à liga no lugar do time gerado.');
    return { ok: true, sigla: siglaGerada, convite: codigo, jogadoresReais: entraram };
  }
  // jogador de verdade (criado pela pessoa) entra no lugar de um jogador gerado da mesma posição
  function substituirJogador(liga, sigla, idGerado, p) {
    var c = liga.clubes[sigla]; if (!c) return erro('Time não encontrado.');
    if (p.consentimento !== true) return erro('Só entra quem autorizou usar o nome (e a foto, se mandar).');
    var k = -1; c.elenco.forEach(function (j, q) { if (j.id === idGerado) k = q; });
    if (k < 0) return erro('Jogador não encontrado.');
    var velho = c.elenco[k]; if (velho.criado) return erro('Esse jogador já é de uma pessoa de verdade.');
    var nome = nomeLimpo(p.nome); if (nome.length < 2) return erro('Põe o nome de jogador.');
    var insta = handleInsta(p.insta); if (insta === null) return erro('@ do Instagram inválido.');
    var j = prepararJogador({ id: sigla.toLowerCase() + '-p' + Math.floor(rng(liga) * 1e9).toString(36), nome: nome, pos: velho.pos, numero: velho.numero,
                              idade: clamp(p.idade | 0, 16, 45) || velho.idade, criado: true, insta: insta, img: /^https:\/\//.test(p.img || '') ? String(p.img).slice(0, 500) : '',
                              atributos: velho.atributos, visual: V ? V.normalizarVisual(p.visual || {}, nome, velho.pos) : undefined });
    c.elenco[k] = j;
    return { ok: true, jogador: j, saiu: velho.nome };
  }
  // pedidos colados do Instagram (comentários ou Direct): acha quem pediu jogador, a posição, o número e o nome.
  // Só lê o texto que quem organiza colou; quem decide criar é ele, marcando cada um.
  var LIXO_IG = /^(responder|reply|ver tradu[çc][ãa]o|see translation|curtir|like|editado|edited|fixado|pinned|autor|author|seguindo|following|verificado|verified|ver respostas.*|view replies.*|ocultar respostas|.*curtidas?|.*likes?|\d+\s*(s|min|h|d|sem|w|m|a)|h[áa] \d+.*|\d+ de \w+.*|ontem|hoje|agora)$/i;
  var POS_PALAVRAS = [[/goleir|\bgol\b|\bgk\b|arqueiro|\bgoal/i, 'GOL'], [/zagueir|\bzaga\b|beque|\bzag\b|defensor|\bcb\b/i, 'ZAG'],
                      [/lateral|\bla?d\b|\bla?e\b|ala\b/i, 'LAT'], [/volante|cabe[çc]a de [áa]rea|\bvol\b/i, 'VOL'],
                      [/\bmeia\b|meio[ -]?campo|\bmeio\b|armador|\bmei\b|camisa 10 cl[áa]ssic/i, 'MEI'],
                      [/atacante|centro[ -]?avante|\bponta\b|ponteiro|\bata\b|\bcentroavante|artilheir|\bst\b|\bcf\b/i, 'ATA']];
  var NUM_POS = { GOL: 1, ZAG: 4, LAT: 2, VOL: 5, MEI: 10, ATA: 9 };
  var QUER = /(\bquero\b|\beu\b|\bbora\b|\bpartiu\b|\bme (coloca|bota|p[õo]e|inscreve|adiciona)|\bt[ôo] dentro\b|\bto dentro\b|\bparticipar\b|\bjogar\b|\bentrar\b|\bcria(r)? (o )?meu\b|\bdentro\b|\bopa\b|\bsim\b|🙋|✋|🖐|☝|🙌)/i;
  var NAO = /\bn[ãa]o\s+(quero|vou|posso|tenho interesse)\b/i;
  function nomeDoHandle(insta) {
    var partes = String(insta).replace(/\d+/g, ' ').split(/[._\s]+/).filter(function (x) { return x.length > 1; });
    var nome = partes.slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); }).join(' ');
    return nome.length >= 2 ? nome : String(insta).slice(0, 30);
  }
  function lerPedidosSeguidores(texto, ignorar) {
    var fora = (ignorar || []).map(function (x) { return String(handleInsta(x) || '').toLowerCase(); });
    var blocos = [], atual = null;
    function novo(insta) { atual = { insta: insta, texto: [] }; blocos.push(atual); }
    String(texto || '').split(/\r?\n/).forEach(function (bruta) {
      var l = bruta.replace(/\s+/g, ' ').trim();
      if (!l || LIXO_IG.test(l)) return;
      var so = /^@?([A-Za-z0-9._]{2,30})(\s*[✔️☑️]*\s*(verificado)?)?$/.exec(l);
      if (so && /[A-Za-z]/.test(so[1]) && (l.charAt(0) === '@' || /[0-9._]/.test(so[1]) || so[1] === so[1].toLowerCase()) && !QUER.test(so[1]) && !NAO.test(l)) {
        var achouPos = POS_PALAVRAS.some(function (pp) { return pp[0].test(so[1]); });
        if (!achouPos) { novo(so[1]); return; }
      }
      var ini = /^@?([A-Za-z0-9._]{2,30})[\s:,-]+(.+)$/.exec(l);
      if (ini && (l.charAt(0) === '@' || /[0-9._]/.test(ini[1]))) { novo(ini[1]); atual.texto.push(ini[2]); return; }
      if (atual) atual.texto.push(l);
    });
    var porHandle = {}, saida = [];
    blocos.forEach(function (b) {
      var insta = handleInsta(b.insta); if (!insta || !b.texto.length) return;
      var k = insta.toLowerCase(); if (fora.indexOf(k) >= 0) return;
      if (!porHandle[k]) { porHandle[k] = { insta: insta, textos: [] }; saida.push(porHandle[k]); }
      porHandle[k].textos = porHandle[k].textos.concat(b.texto);
    });
    return saida.map(function (p) {
      var t = p.textos.join(' ').replace(/@[A-Za-z0-9._]+/g, ' ');
      var pos = null; POS_PALAVRAS.some(function (pp) { if (pp[0].test(t)) { pos = pp[1]; return true; } return false; });
      var mn = /(?:camisa|n[úu]mero|n[ºo°]\.?|#)\s*(\d{1,2})\b/i.exec(t);
      var numero = mn ? clamp(+mn[1], 1, 99) : NUM_POS[pos || 'MEI'];
      var mnome = /(?:\bnome\b(?: do (?:meu )?jogador)?|me chama(?:m)? de|meu jogador (?:se chama|[ée])|pode ser)\s*[:=\-]?\s*([A-Za-zÀ-ÿ'][A-Za-zÀ-ÿ' ]{1,29})/i.exec(t);
      var nome = '';
      if (mnome) {
        nome = mnome[1].split(/\s+(?:e|na|no|de camisa|camisa|posi[çc][ãa]o|joga|jogo|sou|pfv|por favor|pf)\b/i)[0].trim();
        if (POS_PALAVRAS.some(function (pp) { return pp[0].test(nome); })) nome = '';
        nome = nome.split(/\s+/).slice(0, 3).map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join(' ');
      }
      var nomeDito = nomeLimpo(nome).length >= 2;
      var quer = QUER.test(t) && !NAO.test(t);
      return { insta: p.insta, nome: nomeDito ? nomeLimpo(nome) : nomeDoHandle(p.insta), nomeDito: nomeDito, pos: pos || 'MEI', posDita: !!pos,
               numero: numero, quer: quer, claro: quer && !!pos, trecho: p.textos.join(' / ').slice(0, 160) };
    });
  }
  // seguidor que topou entrar (comentou ou mandou o nome autorizando): vai pra fila
  function inscreverSeguidor(liga, p) {
    if (p.consentimento !== true) return erro('Precisa da autorização da pessoa pra usar o nome.');
    var nome = nomeLimpo(p.nome); if (nome.length < 2) return erro('Põe o nome de jogador.');
    var insta = handleInsta(p.insta); if (!insta) return erro('Precisa do @ do Instagram da pessoa.');
    if (liga.inscritos.some(function (x) { return x.insta === insta; })) return erro('Esse @ já está na fila.');
    liga.inscritos.push({ nome: nome, insta: insta, pos: Sim.normalizarPos(p.pos || 'MEI'), visual: p.visual || null, img: p.img || '', consentimento: true });
    return { ok: true, posicaoNaFila: liga.inscritos.length };
  }
  // distribui a fila pelos times, sempre no lugar de um gerado da mesma posição, equilibrando entre os clubes
  function usarInscritos(liga) {
    var feitos = [];
    while (liga.inscritos.length) {
      var p = liga.inscritos[0], alvo = null;
      liga.ordem.forEach(function (sg) {
        var c = liga.clubes[sg], ger = c.elenco.filter(function (j) { return !j.criado && Sim.normalizarPos(j.pos) === p.pos; });
        var reais = c.elenco.filter(function (j) { return j.criado; }).length;
        if (ger.length && (!alvo || reais < alvo.reais)) alvo = { sg: sg, id: ger[ger.length - 1].id, reais: reais };
      });
      if (!alvo) break;
      var r = substituirJogador(liga, alvo.sg, alvo.id, p);
      liga.inscritos.shift();
      if (r.ok) feitos.push({ nome: r.jogador.nome, time: alvo.sg, saiu: r.saiu });
    }
    return { ok: true, feitos: feitos, naFila: liga.inscritos.length };
  }
  function entrarNoTime(liga, codigo, p) {
    var sigla = liga.convites[codigo]; if (!sigla) return erro('Código de convite inválido.');
    var c = liga.clubes[sigla]; if (c.elenco.length >= LIMITE_ELENCO) return erro('Time cheio.');
    var insta = handleInsta(p.insta); if (insta === null) return erro('@ do Instagram inválido.');
    var nome = String(p.nome || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
    if (nome.length < 2) return erro('Põe seu nome de jogador.');
    var j = prepararJogador({ id: sigla.toLowerCase() + '-c' + (c.elenco.length + 1) + '-' + Math.floor(rng(liga) * 1e6).toString(36),
                              nome: nome, pos: p.pos || 'MEI', numero: numeroLivre(c), idade: clamp(p.idade | 0, 16, 45) || 22,
                              criado: true, insta: insta, img: '', visual: V ? V.normalizarVisual(p.visual || {}, nome, p.pos) : undefined });
    c.elenco.push(j);
    var faltam = Math.max(0, 11 - c.elenco.length);
    return { ok: true, jogador: j, faltam: faltam };
  }

  // ===================== time fantasia e jogos não oficiais =====================
  // Cada pessoa tem fichas grátis por dia, compra pacotes de cartas (cópias de jogadores da liga e livres)
  // e monta um time à parte. Jogo não oficial não mexe no campeonato, no caixa nem na energia dos jogadores reais.
  function fantasiaDe(liga, dono, hojeIso) {
    var f = liga.fantasia[dono];
    var dia = String(hojeIso || new Date().toISOString()).slice(0, 10);
    if (!f) f = liga.fantasia[dono] = { nome: 'Time dos Sonhos', cores: { primaria: '#7c3aed', secundaria: '#facc15' }, fichas: 0, dia: '', cartas: [], time: [], jogos: 0 };
    if (f.dia !== dia) { f.fichas += liga.config.fichasDiarias; f.dia = dia; }
    return f;
  }
  function abrirPacote(liga, dono, hojeIso) {
    var f = fantasiaDe(liga, dono, hojeIso), preco = liga.config.precoPacote;
    if (f.fichas < preco) return erro('Fichas acabaram por hoje. Amanhã tem mais.');
    f.fichas -= preco;
    var todos = [];
    liga.ordem.forEach(function (s) { liga.clubes[s].elenco.forEach(function (j) { todos.push({ j: j, clube: s }); }); });
    liga.livres.forEach(function (j) { todos.push({ j: j, clube: '' }); });
    var novas = [];
    for (var i = 0; i < liga.config.cartasPorPacote && todos.length; i++) {
      var x = todos[Math.floor(rng(liga) * todos.length)];
      var carta = clone(x.j); carta.id = 'carta-' + x.j.id + '-' + Math.floor(rng(liga) * 1e6).toString(36); carta.origem = x.clube;
      carta.energia = 100; carta.lesao = 0; carta.criado = !!x.j.criado;
      f.cartas.push(carta); novas.push(carta);
    }
    if (f.cartas.length > 60) f.cartas.splice(0, f.cartas.length - 60);
    return { ok: true, cartas: novas, fichas: f.fichas };
  }
  function montarFantasia(liga, dono, ids, nome) {
    var f = fantasiaDe(liga, dono);
    f.time = (ids || []).filter(function (id) { return f.cartas.some(function (c) { return c.id === id; }); }).slice(0, 18);
    if (nome) f.nome = String(nome).replace(/[<>]/g, '').slice(0, 40);
    return { ok: true, time: f.time };
  }
  function jogoNaoOficial(liga, dono, adversario, semente) { // adversario: sigla de clube da liga ou outro dono com time fantasia
    var f = fantasiaDe(liga, dono);
    var meus = f.cartas.filter(function (c) { return f.time.indexOf(c.id) >= 0; });
    if (meus.length < 11) meus = meus.concat(f.cartas.filter(function (c) { return f.time.indexOf(c.id) < 0; })).slice(0, 18);
    var casa = { nome: f.nome, sigla: 'FAN', cores: f.cores, formacao: '4-3-3', jogadores: meus };
    var fora;
    if (liga.clubes[adversario]) fora = timeParaPartida(liga, adversario, { semCansaco: true });
    else if (liga.fantasia[adversario]) {
      var g = liga.fantasia[adversario];
      fora = { nome: g.nome, sigla: 'RIV', cores: g.cores, formacao: '4-3-3', jogadores: g.cartas.filter(function (c) { return g.time.indexOf(c.id) >= 0; }) };
    } else return erro('Adversário não encontrado.');
    f.jogos++;
    return { ok: true, partida: { casa: casa, fora: fora, semente: semente || (1 + Math.floor(rng(liga) * 999999998)),
                                  jogadoresPorTime: liga.config.jogadoresPorTime, duracaoSeg: liga.config.duracaoSeg }, oficial: false };
  }

  // ===================== números dos jogadores (artilharia, assistências, cartões) =====================
  // conta só jogo oficial com placar; sai do que ficou guardado em cada jogo, então dá pra refazer a qualquer hora
  function estatisticasJogadores(liga) {
    var mapa = {};
    function de(sigla, nome) {
      var k = sigla + '|' + nome;
      if (!mapa[k]) {
        var c = liga.clubes[sigla], j = c && c.elenco.filter(function (x) { return x.nome === nome; })[0];
        mapa[k] = { nome: nome, sigla: sigla, time: c ? c.nome : sigla, id: j ? j.id : '', gols: 0, assist: 0, amarelos: 0, vermelhos: 0, jogos: j && j.estat ? j.estat.jogos | 0 : 0 };
      }
      return mapa[k];
    }
    liga.jogos.forEach(function (jg) {
      if (!jg.placar) return;
      var sig = [jg.casa, jg.fora];
      (jg.gols || []).forEach(function (g) {
        if (!g.contra && g.nome) de(sig[g.time], g.nome).gols++;
        if (g.assist) de(sig[g.time], g.assist).assist++;
      });
      (jg.cartoes || []).forEach(function (k) { var x = de(sig[k.time], k.nome); if (k.cor === 'vermelho') x.vermelhos++; else x.amarelos++; });
    });
    var l = Object.keys(mapa).map(function (k) { return mapa[k]; });
    function top(campo, desempate) {
      return l.filter(function (x) { return x[campo] > 0; }).sort(function (a, b) {
        return b[campo] - a[campo] || (desempate ? b[desempate] - a[desempate] : 0) || a.nome.localeCompare(b.nome);
      });
    }
    return { artilharia: top('gols', 'assist'), assistencias: top('assist', 'gols'),
             cartoes: l.filter(function (x) { return x.amarelos + x.vermelhos > 0; }).sort(function (a, b) {
               return (b.vermelhos * 3 + b.amarelos) - (a.vermelhos * 3 + a.amarelos) || a.nome.localeCompare(b.nome); }) };
  }

  // ===================== agenda do time, coletiva do treinador e central de notícias =====================
  // agenda padrão (automática): coletiva 1 dia antes de cada jogo às 18h; treino segunda, quarta e sexta. O dono muda.
  function agendaDe(c) {
    var a = c.agenda || {};
    return { antes: a.antes == null ? 1 : a.antes, hora: /^\d\d:\d\d$/.test(a.hora || '') ? a.hora : '18:00',
             treinos: Array.isArray(a.treinos) ? a.treinos.slice() : [1, 3, 5] };
  }
  function editarAgenda(liga, sigla, p) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    p = p || {}; var a = agendaDe(c);
    if (p.antes !== undefined) { var n = p.antes | 0; if (n < 0 || n > 3) return erro('A coletiva é de 0 a 3 dias antes do jogo.'); a.antes = n; }
    if (p.hora !== undefined) {
      var m = /^(\d\d):(\d\d)$/.exec(String(p.hora)); if (!m || +m[1] < 6 || +m[1] > 23 || +m[2] > 59) return erro('Hora da coletiva inválida (entre 06:00 e 23:59).');
      a.hora = m[0];
    }
    if (p.treinos !== undefined) {
      if (!Array.isArray(p.treinos)) return erro('Dias de treino inválidos.');
      var t = []; p.treinos.forEach(function (d) { d = d | 0; if (d >= 0 && d <= 6 && t.indexOf(d) < 0) t.push(d); });
      a.treinos = t.sort();
    }
    c.agenda = a;
    return { ok: true, agenda: clone(a) };
  }
  function partesLocais(ms, off) { var d = new Date(ms + off * 60000); return { a: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dia: d.getUTCDay() }; }
  function proximoJogoDe(liga, sigla) {
    return liga.jogos.filter(function (j) { return !j.placar && (j.casa === sigla || j.fora === sigla); })
      .sort(function (x, y) { return Date.parse(x.inicio) - Date.parse(y.inicio); })[0] || null;
  }
  // os próximos dias do time: jogos, coletivas e treinos, em ordem
  function agendaTime(liga, sigla, agoraMs, dias) {
    var c = liga.clubes[sigla]; if (!c) return [];
    agoraMs = agoraMs || Date.now(); dias = dias || 7;
    var off = parseFuso(liga.config.fuso), a = agendaDe(c), fim = agoraMs + dias * 86400000, ev = [], diasJogo = {};
    var hm = a.hora.split(':');
    liga.jogos.forEach(function (j) {
      if (j.placar || (j.casa !== sigla && j.fora !== sigla)) return;
      var t = Date.parse(j.inicio); if (t > fim + a.antes * 86400000) return;
      var adv = liga.clubes[j.casa === sigla ? j.fora : j.casa], p = partesLocais(t, off);
      diasJogo[p.a + '-' + p.m + '-' + p.d] = 1;
      if (t >= agoraMs && t <= fim) ev.push({ tipo: 'jogo', quando: j.inicio, texto: (j.casa === sigla ? 'Jogo em casa contra o ' : 'Jogo fora contra o ') + (adv ? adv.nome : '?'), jogoId: j.id });
      var tc = Date.UTC(p.a, p.m, p.d - a.antes, +hm[0], +hm[1]) - off * 60000;
      if (tc >= agoraMs && tc <= fim) ev.push({ tipo: 'coletiva', quando: new Date(tc).toISOString(), texto: 'Coletiva antes do jogo contra o ' + (adv ? adv.nome : '?'), jogoId: j.id });
    });
    for (var k = 0; k <= dias; k++) {
      var p = partesLocais(agoraMs + k * 86400000, off);
      if (a.treinos.indexOf(p.dia) < 0 || diasJogo[p.a + '-' + p.m + '-' + p.d]) continue;
      var tt = Date.UTC(p.a, p.m, p.d, 10, 0) - off * 60000;
      if (tt + 8 * 3600000 >= agoraMs) ev.push({ tipo: 'treino', quando: new Date(tt).toISOString(), texto: 'Dia de treino' });
    }
    return ev.sort(function (x, y) { return Date.parse(x.quando) - Date.parse(y.quando); });
  }
  // o que o repórter sabe do time na hora da coletiva
  function contextoColetiva(liga, sigla) {
    var c = liga.clubes[sigla], tab = tabela(liga), i = 0;
    while (i < tab.length && tab[i].sigla !== sigla) i++;
    var l = tab[i] || { j: 0, pts: 0, gc: 0, forma: [] }, lider = tab[0], dif = lider ? lider.pts - l.pts : 0;
    var d = { time: c.nome, jogos: l.j, posicao: i + 1, posicaoTxt: (i + 1) + 'º lugar', pts: l.pts, gc: l.gc,
              distLiderTxt: dif === 0 ? 'colado no líder' : 'a ' + dif + (dif === 1 ? ' ponto' : ' pontos') + ' do líder',
              ultimos: tab.length > 3 && i >= tab.length - 2, ultimo: l.forma[l.forma.length - 1] || '' };
    var feitos = liga.jogos.filter(function (j) { return j.placar && (j.casa === sigla || j.fora === sigla); })
      .sort(function (x, y) { return Date.parse(y.inicio) - Date.parse(x.inicio); });
    if (feitos[0]) {
      var u = feitos[0], casa = u.casa === sigla, outro = liga.clubes[casa ? u.fora : u.casa];
      d.ultimoPlacar = (casa ? u.placar[0] + ' x ' + u.placar[1] : u.placar[1] + ' x ' + u.placar[0]) + ' contra o ' + (outro ? outro.nome : '?');
    }
    var prox = proximoJogoDe(liga, sigla);
    if (prox) {
      var emCasa = prox.casa === sigla, adv = liga.clubes[emCasa ? prox.fora : prox.casa], k = 0;
      while (k < tab.length && tab[k].sigla !== adv.sigla) k++;
      d.adversario = adv.nome; d.mando = emCasa ? 'casa' : 'fora';
      d.estadio = (liga.clubes[prox.casa].estadio && liga.clubes[prox.casa].estadio.nome) || 'estádio';
      d.dia = COL ? COL.DIAS[partesLocais(Date.parse(prox.inicio), parseFuso(liga.config.fuso)).dia] : '';
      d.dia = d.dia ? d.dia.charAt(0).toUpperCase() + d.dia.slice(1) : 'No próximo jogo';
      if (tab[k] && tab[k].j) {
        d.advPosicao = k + 1; d.advPosicaoTxt = (k + 1) + 'º lugar';
        var f = tab[k].forma, v = f.filter(function (x) { return x === 'V'; }).length;
        if (f.length >= 2) d.advForma = v + (v === 1 ? ' vitória' : ' vitórias') + ' em ' + f.length;
      }
    }
    var mach = c.elenco.filter(function (j) { return j.lesao > 0; }), cans = c.elenco.filter(function (j) { return !(j.lesao > 0) && j.energia < 55; });
    d.machucados = mach.length; d.machucadosTxt = mach.length === 1 ? mach[0].nome : mach.length + ' jogadores (' + mach.slice(0, 3).map(function (j) { return j.nome; }).join(', ') + ')';
    d.cansados = cans.length; d.cansadosTxt = cans.slice(0, 3).map(function (j) { return j.nome; }).join(', ');
    var art = estatisticasJogadores(liga).artilharia.filter(function (x) { return x.sigla === sigla; })[0];
    if (art) { d.artilheiro = art.nome; d.artilheiroGols = art.gols; }
    var pr = c.elenco.filter(function (j) { return j.pessoa; })[0]; if (pr) d.pessoaReal = pr.nome;
    var cap = c.funcoes && c.funcoes.capitao && c.elenco.filter(function (j) { return j.id === c.funcoes.capitao; })[0]; if (cap) d.capitao = cap.nome;
    var melhor = c.elenco.filter(function (j) { return Sim.normalizarPos(j.pos) !== 'GOL'; }).sort(function (a, b) { return geral(b) - geral(a); })[0];
    if (melhor && !art) d.destaque = melhor.nome;
    return d;
  }
  // abre (ou devolve a que já está aberta) a coletiva do time pro próximo jogo
  function abrirColetiva(liga, sigla, agoraIso) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (!COL) return erro('A coletiva não carregou (falta o coletiva.js).');
    liga.coletivas = liga.coletivas || [];
    var prox = proximoJogoDe(liga, sigla), chave = prox ? prox.id : 'T' + liga.temporada + '-R' + liga.rodadaAtual + '-livre';
    var ja = liga.coletivas.filter(function (x) { return x.sigla === sigla && x.chave === chave; })[0];
    if (ja) return { ok: true, coletiva: ja, nova: false };
    var ctx = contextoColetiva(liga, sigla), semente = liga.temporada + '|' + sigla + '|' + chave;
    var col = { id: 'COL-' + sigla + '-' + COL.hash(semente).toString(36), sigla: sigla, chave: chave, rodada: liga.rodadaAtual,
                jogoId: prox ? prox.id : null, adversario: ctx.adversario || '', reporter: COL.reporter(semente),
                criada: agoraIso && !isNaN(Date.parse(agoraIso)) ? new Date(Date.parse(agoraIso)).toISOString() : new Date().toISOString(),
                status: 'aberta', perguntas: COL.perguntas(ctx, semente, 4).map(function (q) { return { tema: q.tema, texto: q.texto, resposta: null }; }) };
    liga.coletivas.push(col);
    while (liga.coletivas.length > 120) liga.coletivas.shift();
    return { ok: true, coletiva: col, nova: true };
  }
  var REF_AUDIO = /^(audio\/[\w-]{1,80}\.(webm|ogg|m4a)|local:[\w-]{4,80})$/;
  function acharColetiva(liga, sigla, id) { return (liga.coletivas || []).filter(function (x) { return x.id === id && x.sigla === sigla; })[0] || null; }
  function responderColetiva(liga, sigla, id, i, p) {
    var col = acharColetiva(liga, sigla, String(id || '')); if (!col) return erro('Essa coletiva não existe.');
    if (col.status !== 'aberta') return erro('Essa coletiva já foi publicada.');
    i = i | 0; var q = col.perguntas[i]; if (!q) return erro('Essa pergunta não existe.');
    p = p || {};
    var texto = String(p.texto || '').replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, 600);
    var audio = String(p.audio || ''); if (audio && !REF_AUDIO.test(audio)) return erro('Áudio inválido.');
    if (!texto && !audio) return erro('Escreva a resposta ou grave o áudio.');
    var voz = p.voz === 'fem' || p.voz === 'masc' ? p.voz : '';
    q.resposta = { texto: texto, audio: audio }; if (voz) q.resposta.voz = voz;
    return { ok: true, coletiva: col };
  }
  function publicarColetiva(liga, sigla, id) {
    var c = liga.clubes[sigla], col = acharColetiva(liga, sigla, String(id || '')); if (!c || !col) return erro('Essa coletiva não existe.');
    if (col.status !== 'aberta') return erro('Essa coletiva já foi publicada.');
    var resp = col.perguntas.filter(function (q) { return q.resposta; });
    if (!resp.length) return erro('Responda pelo menos uma pergunta antes de publicar.');
    col.perguntas = resp; col.status = 'publicada'; col.temAudio = resp.some(function (q) { return q.resposta.audio; });
    noticia(liga, COL.manchete(col, c.nome), { tipo: 'coletiva', sigla: sigla, ref: col.id });
    return { ok: true, coletiva: col };
  }

  // ===================== resumo pra tela =====================
  function resumoClube(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c) return null;
    return { sigla: c.sigla, nome: c.nome, cidade: c.cidade, estado: c.estado, insta: c.insta, dono: !!c.dono, caixa: c.caixa, fama: c.fama,
             cores: c.cores, uniforme: c.uniforme, funcoes: c.funcoes || {}, formacao: c.formacao, tatica: c.tatica, titulares: c.titulares, slotsFixos: !!c.slotsFixos,
             estadio: Object.assign(clone(c.estadio), { capacidade: capacidade(c.estadio), nivel: nivelEstadio(c.estadio) }),
             obras: Object.keys(SETORES).map(function (s) { return { setor: s, nome: SETORES[s].nome, nivel: c.estadio[s] | 0, max: SETORES[s].max, custo: custoMelhoria(c.estadio, s) }; }),
             elenco: c.elenco.map(function (j) { return { id: j.id, nome: j.nome, pos: j.pos, numero: j.numero, idade: j.idade, geral: geral(j), valor: valor(j),
                                                         salario: salario(j), energia: j.energia, lesao: j.lesao, criado: !!j.criado, insta: j.insta || '',
                                                         visual: j.visual, img: j.img || '', forma: j.forma, potencial: j.potencial, contrato: j.contrato, folga: j.folga === (liga.rodadaAtual | 0),
                                                         estat: j.estat, atributos: j.atributos, emprestimo: j.emprestimo || null,
                                                         posicoes: j.posicoes || [], aprendendo: j.aprendendo || null, ovrPos: ovrPosicoes(j),
                                                         dono: j.dono || '', pessoa: !!j.pessoa, ficha: j.ficha || null, assiduidade: j.assiduidade | 0, confianca: j.confianca === undefined ? 50 : j.confianca, estilo: j.estilo, habilidades: j.habilidades, com: j.com }; }),
             identidade: c.identidade || {}, donoClube: c.dono || '',
             treinador: c.treinador || { nome: '', img: '' }, centros: clone(centros(c)), base: (c.base || []).map(function (j) { return { id: j.id, nome: j.nome, pos: j.pos, idade: j.idade, geral: geral(j), potencial: j.potencial }; }),
             folha: c.elenco.reduce(function (t, j) { return t + salario(j); }, 0), financas: c.financas.slice(-15) };
  }

  return {
    MOEDA: MOEDA, SETORES: SETORES, CONFIG_PADRAO: CONFIG_PADRAO, dinheiro: dinheiro,
    criarLiga: criarLiga, montarCalendario: montarCalendario, proximosJogos: proximosJogos, horaLocal: horaLocal,
    configurarLiga: configurarLiga, rescindir: rescindir, LIMITE_ELENCO: LIMITE_ELENCO, mudarNumero: mudarNumero, passarFicha: passarFicha, sugestoes: sugestoes, definirFuncao: definirFuncao, FUNCOES: FUNCOES, responderNumero: responderNumero, cancelarNumero: cancelarNumero,
    geral: geral, valor: valor, salario: salario, capacidade: capacidade, nivelEstadio: nivelEstadio, custoMelhoria: custoMelhoria,
    timeParaPartida: timeParaPartida, opcoesPartida: opcoesPartida, registrarResultado: registrarResultado, fecharRodada: fecharRodada,
    trocarSigla: trocarSigla, criarTorneio: criarTorneio, cancelarTorneio: cancelarTorneio, refazerCalendario: refazerCalendario, tabelaTorneio: tabelaTorneio, jogosTorneios: jogosTorneios,
    torneioDe: torneioDe, vencedorConfronto: vencedorConfronto, FORMATOS: FORMATOS, TIPOS_TORNEIO: TIPOS_TORNEIO, tabela: tabela, ranking: ranking, resumoClube: resumoClube, estatisticasJogadores: estatisticasJogadores,
    fimPrevisto: fimPrevisto, estadoHorario: estadoHorario, fecharVencidos: fecharVencidos, acharJogo: acharJogo,
    melhorarEstadio: melhorarEstadio, personalizarEstadio: personalizarEstadio, congelarAoVivo: congelarAoVivo, comandoAoVivo: comandoAoVivo, congelarJogo: congelarJogo, comprarLivre: comprarLivre, venderParaLiga: venderParaLiga,
    anunciar: anunciar, comprarAnunciado: comprarAnunciado, darVitamina: darVitamina, darFolga: darFolga, melhorarCentro: melhorarCentro, descansarPeloTempo: descansarPeloTempo, CENTROS: CENTROS, CUSTO_CENTRO: CUSTO_CENTRO, LOJA_CENTROS: LOJA_CENTROS, centros: centros, escalar: escalar, mudarTatica: mudarTatica,
    editarClube: editarClube, handleInsta: handleInsta,
    proporAmistoso: proporAmistoso, responderAmistoso: responderAmistoso,
    pedirClube: pedirClube, entrarNoTime: entrarNoTime, substituirTime: substituirTime, substituirJogador: substituirJogador,
    checarRegraTime: checarRegraTime, passarTime: passarTime, vagaDeTime: vagaDeTime, timesVagos: timesVagos, criarTimeNovo: criarTimeNovo, noticia: noticia, pedirTime: pedirTime, responderPedidoTime: responderPedidoTime, assumirJogador: assumirJogador, treinarMeuJogador: treinarMeuJogador, treinosProprios: treinosProprios,
    inscreverSeguidor: inscreverSeguidor, usarInscritos: usarInscritos, lerPedidosSeguidores: lerPedidosSeguidores,
    fantasiaDe: fantasiaDe, abrirPacote: abrirPacote, montarFantasia: montarFantasia, jogoNaoOficial: jogoNaoOficial,
    FOCOS: FOCOS, pontosTreino: pontosTreino, treinar: treinar, treinarJogador: treinarJogador, treinarPosicao: treinarPosicao,
    SESSOES_POSICAO: SESSOES_POSICAO, ovrPosicoes: ovrPosicoes, escalacaoAtual: escalacaoAtual, peneira: peneira, promoverBase: promoverBase, dispensarBase: dispensarBase,
    meuJogador: meuJogador, criarMeuJogador: criarMeuJogador, editarJogador: editarJogador, pedirEntrada: pedirEntrada,
    responderEntrada: responderEntrada, responderComoJogador: responderComoJogador, pendenciasDe: pendenciasDe, editarIdentidade: editarIdentidade,
    renovarContrato: renovarContrato, precoPedido: precoPedido, comissao: comissao, custoEmprestimo: custoEmprestimo, melhores11: melhores11,
    fazerProposta: fazerProposta, melhorarProposta: melhorarProposta, responderProposta: responderProposta, cancelarProposta: cancelarProposta,
    metas: metas, editarTreinador: editarTreinador, agendaDe: agendaDe, editarAgenda: editarAgenda, agendaTime: agendaTime,
    contextoColetiva: contextoColetiva, abrirColetiva: abrirColetiva, responderColetiva: responderColetiva, publicarColetiva: publicarColetiva, proximoJogoDe: proximoJogoDe, proximaRodada: proximaRodada, simularJogo: simularJogo,
    simularAte: simularAte, fecharDiaDe: fecharDiaDe, proximoJogoLivre: proximoJogoLivre, opcoesAmistosoLivre: opcoesAmistosoLivre, prepararJogador: prepararJogador
  };
});
