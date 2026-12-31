/*
 * Liga HubLab RP — entrevista no intervalo e no fim do jogo.
 * O repórter chama quem foi destaque (quem fez o gol do empate, da virada, o goleiro que pegou tudo...)
 * e pergunta sobre o lance. Quem é o jogador responde: escreve o que quiser ou escolhe uma das respostas prontas.
 * Se demorar, vai a resposta automática. Funciona no navegador (window.LigaEntrevista) e no Node (servidor e testes).
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (raiz) raiz.LigaEntrevista = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function preencher(t, d) { return t.replace(/\{(\w+)\}/g, function (m, k) { return d[k] !== undefined && d[k] !== '' ? d[k] : m; }); }
  function primeiro(nome) { return String(nome || '').split(' ')[0]; }

  // situações: cada uma com perguntas e três respostas prontas (feliz, humilde, de grupo)
  var ROTEIRO = {
    gol_empate: {
      perguntas: ['{apelido}, você fez o gol de empate. Como é que foi esse momento?', 'Gol de empate seu, {apelido}! O que passou pela cabeça na hora da finalização?'],
      respostas: ['Foi uma sensação muito boa! A gente tava atrás e eu só pensei em botar pra dentro.', 'Graças a Deus a bola sobrou pra mim. O mérito é do grupo, que não desistiu.', 'Empatar é importante, mas a gente quer mais. {quero}']
    },
    gol_virada: {
      perguntas: ['{apelido}, gol da virada! Explica pra torcida o que foi esse lance.', 'Virada com gol seu, {apelido}. Dá pra acreditar?'],
      respostas: ['Que emoção! Virar um jogo assim não tem preço, esse gol é da torcida.', 'Trabalhamos muito a semana toda e hoje deu certo. Fico feliz de ajudar.', 'O time mostrou caráter. {quero}']
    },
    gol_abre: {
      perguntas: ['{apelido}, você abriu o placar. Como foi o lance do gol?', 'Gol seu pra abrir o jogo, {apelido}. Já esperava marcar hoje?'],
      respostas: ['Fico muito feliz! O passe veio na medida e eu só tive que completar.', 'Sempre entro pra ajudar. Hoje saiu o gol, mas o trabalho é coletivo.', 'Tá bom, mas ainda tem muito jogo. {quero}']
    },
    goleada: {
      perguntas: ['{apelido}, que atuação! Dá pra dizer que foi o jogo perfeito?', 'Placar elástico e gol seu, {apelido}. O que deu tão certo hoje?'],
      respostas: ['Foi um daqueles dias em que tudo dá certo. Aproveitamos cada chance.', 'Respeito total ao adversário. A gente só fez o nosso trabalho.', 'Agora é manter os pés no chão. {quero}']
    },
    goleiro: {
      perguntas: ['{apelido}, você fez {defesas} defesas. Foi a sua melhor partida?', 'Muralha hoje, {apelido}! Qual defesa foi a mais difícil?'],
      respostas: ['Fico feliz de ajudar. Goleiro vive disso, trabalho todo dia pra esse momento.', 'A defesa toda ajudou muito, eu só fiz a minha parte.', 'O importante é o resultado do time. {quero}']
    },
    perdendo: {
      perguntas: ['{apelido}, o {time} tá atrás no placar. O que precisa mudar?', 'Momento difícil, {apelido}. Como o time reage agora?'],
      respostas: ['A gente tem qualidade pra virar. É cabeça no lugar e muita entrega.', 'Erramos em alguns lances, mas dá pra corrigir. Vamos com tudo.', 'Ninguém aqui desiste. {quero}']
    },
    derrota: {
      perguntas: ['{apelido}, o resultado não veio. O que faltou hoje?', 'Derrota difícil, {apelido}. Qual a palavra pra torcida?'],
      respostas: ['Faltou caprichar no último passe. Agora é levantar a cabeça e trabalhar.', 'Peço desculpas à torcida. A gente vai voltar mais forte.', 'O campeonato é longo. {quero}']
    },
    destaque: {
      perguntas: ['{apelido}, você foi um dos melhores em campo, nota {nota}. Como avalia sua atuação?', 'Grande jogo seu, {apelido}! Qual foi o segredo hoje?'],
      respostas: ['Me senti muito bem, consegui ajudar com e sem a bola.', 'É fruto de muito treino. Fico feliz, mas o destaque é o grupo.', 'Que venham os próximos jogos. {quero}']
    }
  };
  var QUERO = { intervalo: 'Segundo tempo é pra buscar mais.', fim: 'Agora é pensar no próximo jogo.' };

  // momento: 'intervalo' ou 'fim'. eventos: lista do jogo até agora. notas: saída de LigaPainel.calcular (opcional)
  function montar(momento, eventos, info, notas) {
    momento = momento === 'fim' ? 'fim' : 'intervalo';
    var gols = eventos.filter(function (e) { return e.tipo === 'gol' && !e.contra; });
    var placar = (eventos.length ? eventos[eventos.length - 1].placar : null) || [0, 0];
    var escolha = null, sit = 'destaque', extra = {};
    var ult = gols[gols.length - 1];
    if (ult) {
      var p = ult.placar, meu = p[ult.time], dele = p[1 - ult.time];
      var antes = gols.length > 1 ? gols[gols.length - 2] : null;
      var liderAntes = antes ? (antes.placar[0] > antes.placar[1] ? 0 : antes.placar[1] > antes.placar[0] ? 1 : -1) : -1;
      sit = meu === dele ? 'gol_empate' : (meu === dele + 1 && liderAntes === -1 && gols.some(function (g) { return g.time !== ult.time; }) ? 'gol_virada' : (meu - dele >= 3 ? 'goleada' : (meu + dele === 1 ? 'gol_abre' : 'gol_abre')));
      escolha = { time: ult.time, nome: ult.nome };
    }
    // no fim, o destaque é quem ganhou; se não teve gol, vai o melhor em campo ou o goleiro que pegou tudo
    if (!escolha || momento === 'fim') {
      var melhor = notas && notas.melhor;
      var goleiros = notas ? notas.jogadores.filter(function (x) { return x.pos === 'GOL' && x.defesas >= 4; }) : [];
      if (goleiros.length && (!escolha || goleiros[0].nota >= (melhor ? melhor.nota : 0))) { escolha = { time: goleiros[0].time, nome: goleiros[0].nome }; sit = 'goleiro'; extra.defesas = goleiros[0].defesas; }
      else if (melhor && (!escolha || melhor.nota > 7.5)) { escolha = { time: melhor.time, nome: melhor.nome }; sit = 'destaque'; extra.nota = String(melhor.nota).replace('.', ','); }
    }
    if (!escolha) { var t0 = placar[0] >= placar[1] ? 0 : 1; escolha = { time: t0, nome: info.times[t0].escalacao[info.times[t0].escalacao.length - 1].nome }; }
    var t = escolha.time, meuP = placar[t], deleP = placar[1 - t];
    if (momento === 'fim' && meuP < deleP) sit = 'derrota';
    else if (momento === 'intervalo' && meuP < deleP && sit !== 'gol_empate') sit = 'perdendo';
    var R = ROTEIRO[sit], h = hash(momento + '|' + escolha.nome + '|' + placar.join('x'));
    var d = { apelido: primeiro(escolha.nome), nome: escolha.nome, time: info.times[t].nome, adv: info.times[1 - t].nome,
              quero: QUERO[momento], defesas: extra.defesas || '', nota: extra.nota || '' };
    var jogador = null;
    info.times[t].escalacao.concat(info.times[t].reservas || []).forEach(function (j) { if (!jogador && j.nome === escolha.nome) jogador = j; });
    return {
      momento: momento, situacao: sit, time: t, nome: escolha.nome, jogador: jogador,
      reporter: 'Repórter da Liga HubLab',
      pergunta: preencher(R.perguntas[h % R.perguntas.length], d),
      opcoes: R.respostas.map(function (r) { return preencher(r, d); }),
      automatica: h % R.respostas.length
    };
  }
  // limpa o que a pessoa escreveu: texto simples, até 280 letras
  function limparResposta(txt) {
    return String(txt || '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 280);
  }
  return { montar: montar, limparResposta: limparResposta, ROTEIRO: ROTEIRO };
});
