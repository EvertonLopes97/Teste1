// Testes da gestão da liga e da entrevista. Rode com:  node teste/teste-liga.js
'use strict';
const assert = require('assert');
const L = require('../liga.js');
const E = require('../entrevista.js');
const Sim = require('../sim.js');
let ok = 0; function teste(n, f) { f(); ok++; console.log('ok -', n); }

teste('calendário: 8 times, ida e volta, quartas e sábados às 20h', () => {
  const l = L.criarLiga({});
  assert.strictEqual(l.jogos.length, 56);
  assert.strictEqual(L.horaLocal(l.jogos[0].inicio), '19/12 20h00');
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
console.log('\n' + ok + ' testes passaram.');
