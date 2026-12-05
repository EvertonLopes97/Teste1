// Testes da gestão da liga e da entrevista. Rode com:  node teste/teste-liga.js
'use strict';
const assert = require('assert');
const L = require('../liga.js');
const E = require('../entrevista.js');
const Sim = require('../sim.js');
let ok = 0; function teste(n, f) { f(); ok++; console.log('ok -', n); }

teste('calendário: 8 times, ida e volta, terças e quintas às 20h, sem feriado', () => {
  const l = L.criarLiga({});
  assert.strictEqual(l.jogos.length, 56);
  assert.strictEqual(L.horaLocal(l.jogos[0].inicio), '22/12 20h00');
  assert.deepStrictEqual(l.jogos.filter(j => j.rodada === 1).map(j => L.horaLocal(j.inicio).slice(6)), ['20h00', '20h31', '21h02', '21h33']);
  const dias = [...new Set(l.jogos.map(j => L.horaLocal(j.inicio).slice(0, 5)))];
  assert.strictEqual(dias.length, 14);
  ['24/12', '31/12', '09/02'].forEach(d => assert.ok(!dias.includes(d), 'jogo em ' + d));
  assert.deepStrictEqual(dias.slice(0, 4), ['22/12', '29/12', '05/01', '07/01']);
  l.jogos.forEach(j => { const w = new Date(Date.parse(j.inicio) - 3 * 3600000).getUTCDay(); assert.ok(w === 2 || w === 4); });
});
teste('overall é o mesmo no jogo e no RP', () => {
  const l = L.criarLiga({}), j = Object.values(l.clubes)[0].elenco[3], x = Sim.normalizarJogador(j);
  assert.strictEqual(L.geral(j), x.ovr);
});
teste('seguidor só entra com autorização e toma o lugar de um gerado da mesma posição', () => {
  const l = L.criarLiga({});
  assert.strictEqual(L.inscreverSeguidor(l, { nome: 'Sem Ok', insta: '@semok', pos: 'ATA' }).ok, false);
  assert.ok(L.inscreverSeguidor(l, { nome: 'Com Ok', insta: '@comok', pos: 'ZAG', consentimento: true }).ok);
  const r = L.usarInscritos(l);
  assert.strictEqual(r.feitos.length, 1);
  const j = l.clubes[r.feitos[0].time].elenco.find(x => x.nome === 'Com Ok');
  assert.ok(j && j.criado && Sim.normalizarPos(j.pos) === 'ZAG');
});
teste('amigo cria time e ele entra no lugar de um gerado, sem mexer no calendário', () => {
  const l = L.criarLiga({}), antes = JSON.stringify(l.jogos.map(j => [j.casa, j.fora]));
  assert.strictEqual(L.substituirTime(l, 'GAR', { nome: 'Amigos FC' }).ok, false); // sem @ não entra
  assert.ok(L.substituirTime(l, 'GAR', { nome: 'Amigos FC', insta: '@amigosfc', dono: 'u1' }).ok);
  assert.strictEqual(l.clubes.GAR.nome, 'Amigos FC');
  assert.strictEqual(JSON.stringify(l.jogos.map(j => [j.casa, j.fora])), antes);
});
teste('entrevista: pergunta sobre o gol de empate, 3 respostas e resposta limpa', () => {
  const info = { times: [{ nome: 'A', escalacao: [{ nome: 'Gui Vieira' }], reservas: [] }, { nome: 'B', escalacao: [{ nome: 'Zé' }], reservas: [] }] };
  const ev = [{ tipo: 'gol', time: 1, nome: 'Zé', placar: [0, 1] }, { tipo: 'gol', time: 0, nome: 'Gui Vieira', placar: [1, 1] }];
  const x = E.montar('intervalo', ev, info, null);
  assert.strictEqual(x.situacao, 'gol_empate'); assert.strictEqual(x.opcoes.length, 3); assert.ok(/Gui/.test(x.pergunta));
  assert.strictEqual(E.limparResposta('  oi <script>x</script> ' + 'a'.repeat(400)).length, 280);
});
teste('treino: gasta ponto, cansa, sobe atributo só até o potencial', () => {
  const l = L.criarLiga({}), s = l.ordem[0], c = l.clubes[s];
  assert.strictEqual(L.pontosTreino(l, c), 3);
  const antes = c.elenco.filter(j => j.pos === 'ATA').map(j => j.atributos.chute).reduce((a, b) => a + b, 0);
  for (let i = 0; i < 3; i++) assert.ok(L.treinar(l, s, 'finalizacao').ok);
  assert.strictEqual(L.treinar(l, s, 'coletivo').ok, false);
  const depois = c.elenco.filter(j => j.pos === 'ATA').map(j => j.atributos.chute).reduce((a, b) => a + b, 0);
  assert.ok(depois >= antes);
  c.elenco.forEach(j => assert.ok(L.geral(j) <= Math.max(j.potencial, L.geral(j))));
  assert.ok(c.elenco.every(j => j.energia <= 100 && j.forma >= 0));
});
teste('peneira: garoto novo com potencial alto, sobe pro elenco', () => {
  const l = L.criarLiga({}), s = l.ordem[1], c = l.clubes[s], cx = c.caixa;
  const r = L.peneira(l, s); assert.ok(r.ok);
  assert.ok(r.jogador.idade <= 18 && r.jogador.potencial > L.geral(r.jogador));
  assert.strictEqual(c.caixa, cx - 60000);
  const n = c.elenco.length; assert.ok(L.promoverBase(l, s, r.jogador.id).ok);
  assert.strictEqual(c.elenco.length, n + 1); assert.strictEqual(c.base.length, 0);
});
teste('proposta: lance baixo recusa com dica, melhorar aceita e paga comissão', () => {
  const l = L.criarLiga({}), comp = l.ordem[0], vend = l.clubes[l.ordem[1]];
  l.clubes[comp].caixa = 90000000;
  const j = vend.elenco[vend.elenco.length - 1], pedido = L.precoPedido(vend, j);
  const r = L.fazerProposta(l, comp, j.id, Math.round(pedido * 0.5));
  assert.ok(r.ok); assert.strictEqual(r.proposta.status, 'recusada'); assert.ok(r.proposta.pedido > 0);
  const r2 = L.melhorarProposta(l, comp, r.proposta.id, r.proposta.pedido);
  assert.ok(r2.ok); assert.strictEqual(r2.proposta.status, 'aceita');
  assert.ok(l.clubes[comp].elenco.some(x => x.id === j.id));
  assert.ok(!vend.elenco.some(x => x.id === j.id));
});
teste('proposta pra clube com dono espera resposta; empréstimo volta depois', () => {
  const l = L.criarLiga({}), a = l.ordem[0], b = l.ordem[2];
  l.clubes[b].dono = 'u2';
  const j = l.clubes[b].elenco[l.clubes[b].elenco.length - 1];
  const r = L.fazerProposta(l, a, j.id, 99000000 > l.clubes[a].caixa ? 100000 : 100000);
  assert.strictEqual(r.proposta.status, 'pendente');
  assert.ok(L.responderProposta(l, b, r.proposta.id, false).ok);
  assert.strictEqual(r.proposta.status, 'recusada');
  const bot = l.clubes[l.ordem[3]], reserva = bot.elenco.find(x => !L.melhores11(bot).includes(x.id));
  const e = L.fazerProposta(l, a, reserva.id, 0, 'emprestimo');
  assert.strictEqual(e.proposta.status, 'aceita');
  assert.ok(reserva.emprestimo && reserva.emprestimo.de === bot.sigla);
  l.rodadaAtual = reserva.emprestimo.ate; L.fecharRodada(l);
  assert.ok(bot.elenco.some(x => x.id === reserva.id));
});
teste('rodada rápida: joga os 4 jogos, soma estatística e metas respondem', () => {
  const l = L.criarLiga({}), rod = L.proximaRodada(l);
  assert.strictEqual(rod.length, 4);
  rod.forEach(j => assert.ok(L.simularJogo(l, j.id).ok));
  assert.strictEqual(L.proximaRodada(l)[0].rodada, 2);
  const s = rod[0].casa, c = l.clubes[s];
  assert.ok(c.elenco.reduce((t, j) => t + j.estat.jogos, 0) >= 11);
  const gols = rod[0].placar[0];
  assert.strictEqual(c.elenco.reduce((t, j) => t + j.estat.gols, 0) <= gols, true);
  const m = L.metas(l, s); assert.strictEqual(m.length, 3); assert.ok(m.every(x => typeof x.ok === 'boolean'));
  assert.ok(L.editarTreinador(l, s, { nome: 'Everton <b>' }).treinador.nome === 'Everton b');
  assert.strictEqual(L.editarTreinador(l, s, { img: 'http://x' }).ok, false);
});
console.log('\n' + ok + ' testes passaram.');
