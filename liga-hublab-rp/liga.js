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
  var api = fabrica(Sim, LT, V);
  if (noNode) module.exports = api;
  if (raiz) raiz.LigaGestao = api;
})(typeof window !== 'undefined' ? window : null, function (Sim, LT, V) {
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
             mosaico: 'listras', bandeiras: 1 };
  }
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
  function salario(j) { return Math.max(2000, Math.round(valor(j) / 160 / 100) * 100); } // por rodada
  function prepararJogador(j) {
    if (j.energia === undefined) j.energia = 100;
    if (j.lesao === undefined) j.lesao = 0;
    if (j.vitamina === undefined) j.vitamina = 0;
    if (!j.atributos) j.atributos = atributos(j); // fixa os atributos: trocar de nome não muda o jogador
    return j;
  }

  // ===================== criar liga =====================
  var CONFIG_PADRAO = {
    jogadoresPorTime: 11,
    duracaoSeg: 1200,          // tempo de bola rolando na tela (2 tempos de 10 min)
    intervaloTempoSeg: 300,    // pausa do intervalo (5 min)
    intervaloJogosSeg: 360,    // pausa entre um jogo e o próximo (6 min), pra comentar na live
    modoRodada: 'sequencial',  // 'sequencial' (um jogo depois do outro) ou 'simultaneo'
    inicio: '2026-12-19', hora: '20:00', dias: [3, 6], fuso: '-03:00', // proposta: quartas e sábados às 20h (Brasília), começando 19/12
    precoIngresso: 30, premioVitoria: 120000, premioEmpate: 50000, patrocinioBase: 80000,
    cadastroAberto: false,     // inscrição de clubes pelo site: desligada até ele liberar
    fichasDiarias: 1000, precoPacote: 500, cartasPorPacote: 5
  };

  function criarLiga(op) {
    op = op || {};
    var liga = {
      versao: 1, nome: op.nome || 'Liga HubLab RP', temporada: 1, moeda: MOEDA,
      sorteio: (Number(op.semente) | 0) || 20261212,
      config: Object.assign({}, CONFIG_PADRAO, op.config || {}),
      clubes: {}, ordem: [], livres: [], anuncios: [], jogos: [], amistosos: [], fantasia: {}, convites: {}, inscritos: [],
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
      dono: dono || null, caixa: 2000000, fama: 50,
      estadio: Object.assign(estadioPadrao(t.estadio && t.estadio.nome, t.cores), t.estadioCustom || {}),
      elenco: (t.jogadores || []).map(function (j) { return prepararJogador(clone(j)); }),
      titulares: [], tatica: { mentalidade: 'equilibrado', pressao: 'media', estiloPasse: 'misto', linha: 'media' },
      financas: []
    };
    liga.clubes[c.sigla] = c; liga.ordem.push(c.sigla);
    return c;
  }

  function gerarLivres(liga, qtd) {
    var pos = ['GOL', 'ZAG', 'ZAG', 'LAT', 'VOL', 'MEI', 'MEI', 'ATA', 'ATA'];
    var pre = ['Kaká Jr', 'Pelezinho', 'Tadeu', 'Rui', 'Jairzinho', 'Bigode', 'Fumaça', 'Canela', 'Russo', 'Paçoca', 'Formiga',
               'Tatu', 'Sabiá', 'Pipoca', 'Mosquito', 'Bolinha', 'Xodó', 'Lambari', 'Tico', 'Faísca'];
    var sob = ['da Vila', 'do Morro', 'Ferreira', 'Bastos', 'Quintana', 'Sampaio', 'Lacerda', 'Moreira', 'Valente', 'Arruda'];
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
    var cfg = liga.config, rods = paresRodadas(liga.ordem);
    var d = dataHora(cfg.inicio, cfg.hora, cfg.fuso), dias = cfg.dias && cfg.dias.length ? cfg.dias : [6];
    var offsetMin = -parseFuso(cfg.fuso);
    function diaSemanaLocal(dt) { return new Date(dt.getTime() - offsetMin * 60000).getUTCDay(); }
    while (dias.indexOf(diaSemanaLocal(d)) < 0) d = new Date(d.getTime() + 86400000);
    liga.jogos = [];
    rods.forEach(function (jogos, r) {
      jogos.forEach(function (par, k) {
        var desloc = cfg.modoRodada === 'simultaneo' ? 0 : k * (minutosJogo(cfg) + cfg.intervaloJogosSeg / 60);
        liga.jogos.push({ id: 'T' + liga.temporada + '-R' + (r + 1) + '-J' + (k + 1), rodada: r + 1, casa: par[0], fora: par[1],
                          inicio: new Date(d.getTime() + desloc * 60000).toISOString(), semente: 1 + Math.floor(rng(liga) * 999999998),
                          placar: null, oficial: true, react: false });
      });
      do { d = new Date(d.getTime() + 86400000); } while (dias.indexOf(diaSemanaLocal(d)) < 0);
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
      x.atributos = {}; CHAVES.forEach(function (k) { x.atributos[k] = Math.max(1, Math.round(j.atributos[k] * (k === 'goleiro' ? 0.92 + 0.08 * f : f))); });
      return x;
    });
    var e = c.estadio;
    var est = { nome: e.nome, nivel: nivelEstadio(e), capacidade: capacidade(e) };
    for (var s in SETORES) est[s] = e[s] | 0;
    est.corAssento = e.corAssento; est.corAssento2 = e.corAssento2; est.mosaico = e.mosaico; est.bandeiras = e.bandeiras;
    return { nome: c.nome, sigla: c.sigla, cidade: c.cidade, estado: c.estado, cores: c.cores, uniforme: c.uniforme, insta: c.insta,
             formacao: c.formacao, jogadores: jogs, titulares: c.titulares.slice(), estadio: est,
             mentalidade: c.tatica.mentalidade, pressao: c.tatica.pressao, estiloPasse: c.tatica.estiloPasse, linha: c.tatica.linha };
  }
  function opcoesPartida(liga, jogo) {
    var cfg = liga.config;
    return { casa: timeParaPartida(liga, jogo.casa, jogo), fora: timeParaPartida(liga, jogo.fora, jogo), semente: jogo.semente,
             jogadoresPorTime: cfg.jogadoresPorTime, duracaoSeg: cfg.duracaoSeg, comandos: jogo.comandos || [] };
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
            || liga.amistosos.filter(function (j) { return j.id === jogoId; })[0];
    if (!jogo || jogo.placar) return null;
    var cfg = liga.config, casa = liga.clubes[jogo.casa], fora = liga.clubes[jogo.fora];
    jogo.placar = resumo.placar.slice(); jogo.gols = resumo.gols || [];
    var oficial = jogo.oficial !== false;
    var rel = { jogo: jogo.id, placar: jogo.placar, lesoes: [], publico: 0 };
    if (oficial) {
      liga.rodadaAtual = Math.max(liga.rodadaAtual, jogo.rodada);
      var publico = publicoEsperado(liga, casa, fora); rel.publico = publico;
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
      jogaram.forEach(function (j) {
        j.energia = clamp(Math.round(j.energia - (18 + rng(liga) * 14)), 5, 100);
        var risco = 0.012 + (j.energia < 40 ? 0.05 : j.energia < 60 ? 0.02 : 0);
        if (rng(liga) < risco) {
          j.lesao = 1 + Math.floor(rng(liga) * (j.energia < 40 ? 5 : 3));
          rel.lesoes.push({ clube: c.sigla, nome: j.nome, rodadas: j.lesao });
          noticia(liga, j.nome + ' (' + c.nome + ') se machucou e fica fora ' + j.lesao + (j.lesao > 1 ? ' rodadas.' : ' rodada.'));
        }
      });
    });
    noticia(liga, casa.nome + ' ' + jogo.placar[0] + ' x ' + jogo.placar[1] + ' ' + fora.nome + (oficial ? '' : ' (amistoso)'));
    if (oficial && liga.jogos.filter(function (j) { return j.rodada === jogo.rodada && !j.placar; }).length === 0) fecharRodada(liga);
    return rel;
  }
  // fim de rodada: todo mundo descansa, lesão anda, bots decidem
  function fecharRodada(liga) {
    liga.ordem.forEach(function (s) {
      var c = liga.clubes[s];
      c.elenco.forEach(function (j) {
        j.energia = clamp(j.energia + 35 + (c.estadio.gramado | 0) * 3, 0, 100);
        if (j.lesao > 0) j.lesao--;
        j.vitamina = 0;
      });
      if (!c.dono) decisaoBot(liga, c);
    });
  }
  function noticia(liga, texto) { liga.noticias.push({ rodada: liga.rodadaAtual, texto: texto }); if (liga.noticias.length > 200) liga.noticias.shift(); }

  function tabela(liga) {
    var t = {};
    liga.ordem.forEach(function (s) { t[s] = { sigla: s, nome: liga.clubes[s].nome, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pts: 0 }; });
    liga.jogos.forEach(function (j) {
      if (!j.placar) return;
      var a = t[j.casa], b = t[j.fora], ga = j.placar[0], gb = j.placar[1];
      a.j++; b.j++; a.gp += ga; a.gc += gb; b.gp += gb; b.gc += ga;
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
    return { ok: true, estadio: clone(e) };
  }
  function comprarLivre(liga, sigla, id) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var k = -1; liga.livres.forEach(function (j, i) { if (j.id === id) k = i; });
    if (k < 0) return erro('Esse jogador não está mais livre.');
    if (c.elenco.length >= 28) return erro('Elenco cheio (28). Venda alguém antes.');
    var j = liga.livres[k], preco = valor(j);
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
  function escalar(liga, sigla, ids, formacao) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    ids = (ids || []).map(String).filter(function (id) { var k = achar(c, id); return k >= 0 && !(c.elenco[k].lesao > 0); });
    c.titulares = ids.slice(0, 11);
    if (formacao && Sim.FORMACOES[formacao] && Sim.FORMACOES[formacao].length === liga.config.jogadoresPorTime) c.formacao = formacao;
    return { ok: true, titulares: c.titulares, formacao: c.formacao };
  }
  function mudarTatica(liga, sigla, t) {
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    if (Sim.MENTALIDADES.indexOf(t.mentalidade) >= 0) c.tatica.mentalidade = t.mentalidade;
    ['pressao', 'estiloPasse', 'linha'].forEach(function (k) { if (Sim.TATICAS[k].indexOf(t[k]) >= 0) c.tatica[k] = t[k]; });
    return { ok: true, tatica: clone(c.tatica) };
  }
  function editarClube(liga, sigla, p) { // nome, cores, insta: o nome provisório vira o que a pessoa quiser
    var c = liga.clubes[sigla]; if (!c) return erro('Clube não existe.');
    var cor = /^#[0-9a-fA-F]{6}$/;
    if (p.nome) c.nome = String(p.nome).replace(/[<>]/g, '').trim().slice(0, 40) || c.nome;
    if (p.cores) { if (cor.test(p.cores.primaria || '')) c.cores.primaria = p.cores.primaria; if (cor.test(p.cores.secundaria || '')) c.cores.secundaria = p.cores.secundaria; }
    if (p.uniforme) ['modelo', 'calcao', 'meiao', 'goleiro'].forEach(function (k) { if (p.uniforme[k]) c.uniforme[k] = String(p.uniforme[k]).slice(0, 12); });
    if (p.insta !== undefined) { var h = handleInsta(p.insta); if (h === null) return erro('@ do Instagram inválido.'); c.insta = h; }
    return { ok: true };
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
    // 3) cansados: vitamina pros titulares mais gastos se o caixa deixa
    c.elenco.filter(function (j) { return j.energia < 55 && !j.lesao; }).slice(0, 3).forEach(function (j) { if (c.caixa > 600000) darVitamina(liga, c.sigla, j.id); });
  }

  // ===================== amistosos (os dois clubes precisam aceitar) =====================
  function proporAmistoso(liga, de, para, inicioIso) {
    if (!liga.clubes[de] || !liga.clubes[para] || de === para) return erro('Clubes inválidos.');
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
    var base = { nome: String(p.nome || '').replace(/[<>]/g, '').slice(0, 40), sigla: sigla, cores: p.cores || { primaria: '#1d4ed8', secundaria: '#ffffff' },
                 formacao: '4-4-2', jogadores: [], estadio: { nome: 'Estádio do ' + sigla } };
    var c = adicionarClube(liga, base, String(p.dono || ''));
    c.insta = insta; c.pendente = true; // só joga quando tiver jogadores cadastrados e a organização liberar
    var codigo = 'HL-' + sigla + '-' + Math.floor(rng(liga) * 1e8).toString(36).toUpperCase();
    liga.convites[codigo] = sigla;
    return { ok: true, sigla: sigla, convite: codigo, faltam: 11 };
  }
  // ===================== a 1ª liga começa gerada; depois gente de verdade entra no lugar =====================
  function nomeLimpo(x, max) { return String(x || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 30); }
  // um amigo cria o time dele e ele entra no lugar de um time gerado (a tabela e o calendário continuam iguais)
  function substituirTime(liga, siglaGerada, p) {
    var c = liga.clubes[siglaGerada]; if (!c) return erro('Time não encontrado.');
    if (c.dono) return erro('Esse time já tem dono.');
    var insta = handleInsta(p.insta); if (!insta) return erro('Pra criar time precisa do @ do Instagram do time.');
    var nome = nomeLimpo(p.nome, 40); if (nome.length < 3) return erro('Põe o nome do time.');
    c.nome = nome; c.insta = insta; c.dono = String(p.dono || ''); c.gerado = false;
    if (p.cidade) c.cidade = nomeLimpo(p.cidade, 40);
    if (p.cores && /^#[0-9a-fA-F]{6}$/.test(p.cores.primaria || '') && /^#[0-9a-fA-F]{6}$/.test(p.cores.secundaria || '')) c.cores = { primaria: p.cores.primaria, secundaria: p.cores.secundaria };
    if (p.estadio) c.estadio.nome = nomeLimpo(p.estadio, 40);
    var codigo = 'HL-' + siglaGerada + '-' + Math.floor(rng(liga) * 1e8).toString(36).toUpperCase();
    liga.convites[codigo] = siglaGerada;
    noticia(liga, 'O ' + nome + ' chega à liga no lugar do time gerado.');
    return { ok: true, sigla: siglaGerada, convite: codigo };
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
    var c = liga.clubes[sigla]; if (c.elenco.length >= 28) return erro('Time cheio.');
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

  // ===================== resumo pra tela =====================
  function resumoClube(liga, sigla) {
    var c = liga.clubes[sigla]; if (!c) return null;
    return { sigla: c.sigla, nome: c.nome, cidade: c.cidade, estado: c.estado, insta: c.insta, dono: !!c.dono, caixa: c.caixa, fama: c.fama,
             cores: c.cores, uniforme: c.uniforme, formacao: c.formacao, tatica: c.tatica, titulares: c.titulares,
             estadio: Object.assign(clone(c.estadio), { capacidade: capacidade(c.estadio), nivel: nivelEstadio(c.estadio) }),
             obras: Object.keys(SETORES).map(function (s) { return { setor: s, nome: SETORES[s].nome, nivel: c.estadio[s] | 0, max: SETORES[s].max, custo: custoMelhoria(c.estadio, s) }; }),
             elenco: c.elenco.map(function (j) { return { id: j.id, nome: j.nome, pos: j.pos, numero: j.numero, idade: j.idade, geral: geral(j), valor: valor(j),
                                                         salario: salario(j), energia: j.energia, lesao: j.lesao, criado: !!j.criado, insta: j.insta || '',
                                                         visual: j.visual, img: j.img || '' }; }),
             folha: c.elenco.reduce(function (t, j) { return t + salario(j); }, 0), financas: c.financas.slice(-15) };
  }

  return {
    MOEDA: MOEDA, SETORES: SETORES, CONFIG_PADRAO: CONFIG_PADRAO, dinheiro: dinheiro,
    criarLiga: criarLiga, montarCalendario: montarCalendario, proximosJogos: proximosJogos, horaLocal: horaLocal,
    geral: geral, valor: valor, salario: salario, capacidade: capacidade, nivelEstadio: nivelEstadio, custoMelhoria: custoMelhoria,
    timeParaPartida: timeParaPartida, opcoesPartida: opcoesPartida, registrarResultado: registrarResultado, fecharRodada: fecharRodada,
    tabela: tabela, resumoClube: resumoClube,
    melhorarEstadio: melhorarEstadio, personalizarEstadio: personalizarEstadio, comprarLivre: comprarLivre, venderParaLiga: venderParaLiga,
    anunciar: anunciar, comprarAnunciado: comprarAnunciado, darVitamina: darVitamina, escalar: escalar, mudarTatica: mudarTatica,
    editarClube: editarClube, handleInsta: handleInsta,
    proporAmistoso: proporAmistoso, responderAmistoso: responderAmistoso,
    pedirClube: pedirClube, entrarNoTime: entrarNoTime, substituirTime: substituirTime, substituirJogador: substituirJogador,
    inscreverSeguidor: inscreverSeguidor, usarInscritos: usarInscritos,
    fantasiaDe: fantasiaDe, abrirPacote: abrirPacote, montarFantasia: montarFantasia, jogoNaoOficial: jogoNaoOficial
  };
});
