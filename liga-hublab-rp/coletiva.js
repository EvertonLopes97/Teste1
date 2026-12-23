/*
 * Liga HubLab RP — coletiva de imprensa do treinador e central de notícias.
 * O "repórter" monta as perguntas com o que está acontecendo na liga: posição no campeonato, próximo jogo,
 * último resultado, quem está machucado ou cansado, artilheiro do time. Sem IA paga: são modelos de pergunta
 * escritos aqui, preenchidos com os dados da liga e sorteados de um jeito que se repete (mesma rodada, mesmas perguntas).
 * O treinador responde escrevendo ou gravando a voz dele. Funciona no navegador (window.LigaColetiva) e no Node.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaColetiva = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function preencher(t, d) { return t.replace(/\{(\w+)\}/g, function (m, k) { return d[k] !== undefined && d[k] !== null && d[k] !== '' ? d[k] : m; }); }
  function ordinal(n) { return n + 'º'; }

  var REPORTERES = ['Bia Fontes', 'Caio Rangel', 'Duda Prates', 'Léo Marçal', 'Rita Gouveia', 'Téo Valadares'];
  var GENERO_REPORTER = { 'Bia Fontes': 'fem', 'Caio Rangel': 'masc', 'Duda Prates': 'fem', 'Léo Marçal': 'masc', 'Rita Gouveia': 'fem', 'Téo Valadares': 'masc' };
  function generoReporter(nome) { return GENERO_REPORTER[nome] || 'masc'; }

  // cada tema tem perguntas pra situações diferentes; "quando" diz se a pergunta faz sentido com esses dados
  var TEMAS = {
    campeonato: [
      { quando: function (d) { return d.jogos === 0; }, textos: ['Professor, o campeonato ainda nem começou. Qual é a meta do {time} na temporada?', 'A liga começa agora. O {time} entra pra brigar pelo título ou o objetivo é outro?'] },
      { quando: function (d) { return d.jogos > 0 && d.posicao === 1; }, textos: ['O {time} é o líder com {pts} pontos. Dá pra falar em título já?', 'Liderança na mão, {pts} pontos. O que muda no vestiário estando lá em cima?'] },
      { quando: function (d) { return d.jogos > 0 && d.posicao > 1 && d.posicao <= 3; }, textos: ['O time está em {posicaoTxt}, {distLiderTxt}. O que falta pra chegar na ponta?', '{posicaoTxt} com {pts} pontos. Você está satisfeito com a campanha até aqui?'] },
      { quando: function (d) { return d.jogos > 0 && d.posicao > 3 && !d.ultimos; }, textos: ['O {time} aparece em {posicaoTxt}, com {pts} pontos. O torcedor pode esperar reação?', 'Campanha abaixo do esperado, {posicaoTxt}. Onde o time está errando?'] },
      { quando: function (d) { return d.jogos > 0 && d.ultimos; }, textos: ['O {time} está lá embaixo, em {posicaoTxt}. Você sente o cargo ameaçado?', 'Penúltimas posições, {pts} pontos. O que você fala pro torcedor que está preocupado?'] }
    ],
    proximo: [
      { quando: function (d) { return !!d.adversario && d.advPosicao && d.advPosicao < d.posicao; }, textos: ['Próximo jogo é contra o {adversario}, que está na sua frente na tabela. Como parar esse time?', 'O {adversario} vem em {advPosicaoTxt}. Jogo de seis pontos?'] },
      { quando: function (d) { return !!d.adversario && d.mando === 'casa'; }, textos: ['{dia} tem {adversario} em casa, no {estadio}. Dá pra contar com a torcida?', 'Jogo em casa contra o {adversario}. Vai ser pra cima desde o começo?'] },
      { quando: function (d) { return !!d.adversario && d.mando === 'fora'; }, textos: ['{dia} o time visita o {adversario}. Como se joga fora de casa nessa liga?', 'Jogo fora contra o {adversario}. Vai mudar alguma coisa na formação?'] },
      { quando: function (d) { return !!d.adversario && d.advForma; }, textos: ['O {adversario} chega com {advForma} nos últimos jogos. O que você estudou deles?'] },
      { quando: function (d) { return !d.adversario; }, textos: ['Sem jogo marcado por enquanto. Como o time aproveita essa semana?'] }
    ],
    time: [
      { quando: function (d) { return d.ultimo === 'V'; }, textos: ['Vem de vitória: {ultimoPlacar}. O que deu certo naquele jogo?', 'O time ganhou o último ({ultimoPlacar}). Dá pra manter a mesma escalação?'] },
      { quando: function (d) { return d.ultimo === 'D'; }, textos: ['A derrota no último jogo ({ultimoPlacar}) ainda pesa? O que você mudou nos treinos?', 'Depois do {ultimoPlacar}, a torcida cobrou. Você entende a cobrança?'] },
      { quando: function (d) { return d.ultimo === 'E'; }, textos: ['Empate no último jogo ({ultimoPlacar}). Ficou com gosto de vitória ou de derrota?'] },
      { quando: function (d) { return d.machucados > 0; }, textos: ['O {time} tem {machucadosTxt} no departamento médico. Como fica o time com esse desfalque?'] },
      { quando: function (d) { return d.cansados > 0; }, textos: ['Tem jogador no limite físico: {cansadosTxt}. Vai rodar o elenco?'] },
      { quando: function (d) { return d.gc >= d.jogos * 2 && d.jogos > 1; }, textos: ['A defesa já levou {gc} gols. O que está faltando lá atrás?'] },
      { quando: function (d) { return true; }, textos: ['Como está o clima no vestiário do {time} essa semana?', 'O torcedor quer saber: o {time} vai jogar pra frente?'] }
    ],
    jogador: [
      { quando: function (d) { return !!d.artilheiro; }, textos: ['{artilheiro} tem {artilheiroGols} gols. É o cara do time?', 'Muito se fala do {artilheiro}. Tem proposta pra ele? Ele fica?'] },
      { quando: function (d) { return !!d.pessoaReal; }, textos: ['{pessoaReal} é jogador de gente de verdade no seu elenco. Como é treinar um jogador assim?'] },
      { quando: function (d) { return !!d.capitao; }, textos: ['{capitao} é o seu capitão. O que ele representa pro grupo?'] },
      { quando: function (d) { return !!d.destaque; }, textos: ['{destaque} vem sendo o melhor do elenco no papel. Ele está pronto pra decidir?'] }
    ]
  };
  var ORDEM_TEMAS = ['campeonato', 'proximo', 'time', 'jogador'];
  var NOMES_TEMA = { campeonato: 'Campeonato', proximo: 'Próximo jogo', time: 'Time', jogador: 'Jogador' };

  // d = contexto (ver contexto() no liga.js); devolve [{tema, texto}]
  function perguntas(d, semente, n) {
    n = n || 4; var s = hash(semente || 'x'), lista = [];
    ORDEM_TEMAS.forEach(function (tema, ti) {
      var ok = TEMAS[tema].filter(function (g) { try { return g.quando(d); } catch (e) { return false; } });
      if (!ok.length) return;
      var g = ok[(s >>> (ti * 3)) % ok.length], t = g.textos[(s >>> (ti * 5 + 1)) % g.textos.length];
      lista.push({ tema: tema, texto: preencher(t, d) });
    });
    // se pediram mais, a segunda pergunta de "time"
    if (n > lista.length) {
      var extra = TEMAS.time.filter(function (g) { return g.quando(d); }).map(function (g) { return g.textos; }).reduce(function (a, b) { return a.concat(b); }, [])
        .map(function (t) { return preencher(t, d); }).filter(function (t) { return !lista.some(function (q) { return q.texto === t; }); });
      while (lista.length < n && extra.length) lista.push({ tema: 'time', texto: extra.splice((s >>> 7) % extra.length, 1)[0] });
    }
    return lista.slice(0, n);
  }
  function reporter(semente) { return REPORTERES[hash(semente) % REPORTERES.length]; }

  // manchete curta pra central de notícias, a partir das respostas
  function manchete(col, nomeTime) {
    var r = (col.perguntas || []).filter(function (p) { return p.resposta && p.resposta.texto; });
    if (!r.length) return 'Coletiva do ' + nomeTime + (col.temAudio ? ': ouça o treinador' : '');
    var frase = r[0].resposta.texto.replace(/\s+/g, ' ').trim(), corte = frase.search(/[.!?]/);
    if (corte > 20) frase = frase.slice(0, corte);
    if (frase.length > 90) frase = frase.slice(0, 87).replace(/\s+\S*$/, '') + '...';
    return 'Treinador do ' + nomeTime + ': "' + frase + '"';
  }

  // tipo da notícia pelo texto (as notícias antigas da liga não guardavam tipo)
  function tipoNoticia(n) {
    if (n.tipo) return n.tipo;
    var t = n.texto || '';
    if (/ \d+ x \d+ /.test(t)) return 'resultado';
    if (/contratou|comprou|emprestado|agora joga no|chega à liga|voltou de empréstimo/.test(t)) return 'mercado';
    if (/machucou/.test(t)) return 'lesao';
    if (/da base/.test(t)) return 'base';
    return 'geral';
  }
  var NOMES_TIPO = { resultado: 'Resultado', mercado: 'Mercado', lesao: 'Departamento médico', base: 'Base', coletiva: 'Coletiva', geral: 'Liga' };

  var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  return { perguntas: perguntas, reporter: reporter, generoReporter: generoReporter, manchete: manchete, tipoNoticia: tipoNoticia, NOMES_TIPO: NOMES_TIPO,
           NOMES_TEMA: NOMES_TEMA, TEMAS: ORDEM_TEMAS, DIAS: DIAS, ordinal: ordinal, hash: hash };
});
