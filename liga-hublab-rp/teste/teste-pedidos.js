// Testes do leitor de pedidos colados do Instagram (comentários ou Direct). Rode com:  node teste/teste-pedidos.js
'use strict';
const assert = require('assert');
const L = require('../liga.js');
let ok = 0; function teste(n, f) { f(); ok++; console.log('ok -', n); }

const COLADO = `joao.silva_10
2 h
Quero! atacante camisa 9
Responder
maria_gol
1 h
eu, goleira, nome Maria Paredão
12 curtidas
Responder
pedrinho22
top demais
@carlos.zaga me coloca de zagueiro número 3
lucas_mei
não quero não, só assisto
detto.galo
valeu galera
joao.silva_10
pode ser Joãozinho
ana.lat
bora! lateral`;

teste('acha cada @, junta repetido e pula o seu', () => {
  const r = L.lerPedidosSeguidores(COLADO, ['@detto.galo']);
  assert.deepStrictEqual(r.map(x => x.insta), ['joao.silva_10', 'maria_gol', 'pedrinho22', 'carlos.zaga', 'lucas_mei', 'ana.lat']);
});
teste('posição, número e nome quando a pessoa fala', () => {
  const r = L.lerPedidosSeguidores(COLADO);
  const j = r.find(x => x.insta === 'joao.silva_10'), m = r.find(x => x.insta === 'maria_gol'), c = r.find(x => x.insta === 'carlos.zaga');
  assert.deepStrictEqual([j.pos, j.numero, j.nome, j.claro], ['ATA', 9, 'Joãozinho', true]);
  assert.deepStrictEqual([m.pos, m.numero, m.nome, m.claro], ['GOL', 1, 'Maria Paredão', true]);
  assert.deepStrictEqual([c.pos, c.numero, c.nomeDito], ['ZAG', 3, false]);
});
teste('só marca como claro quem pediu e falou a posição', () => {
  const r = L.lerPedidosSeguidores(COLADO);
  const claros = r.filter(x => x.claro).map(x => x.insta);
  assert.deepStrictEqual(claros, ['joao.silva_10', 'maria_gol', 'carlos.zaga', 'ana.lat']);
  assert.strictEqual(r.find(x => x.insta === 'lucas_mei').quer, false);
  assert.strictEqual(r.find(x => x.insta === 'pedrinho22').quer, false);
});
teste('texto vazio ou sem @ não inventa ninguém', () => {
  assert.deepStrictEqual(L.lerPedidosSeguidores(''), []);
  assert.deepStrictEqual(L.lerPedidosSeguidores('Quero jogar de atacante\nbora'), []);
});
console.log(ok + ' testes passaram');
