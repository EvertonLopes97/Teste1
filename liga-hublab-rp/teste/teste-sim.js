// Testes do simulador. Rode com:  node teste/teste-sim.js
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const Sim = require('../sim.js');
const { TIMES, porSigla } = require('../dados/times.js');

function hashFrames(p) { return crypto.createHash('sha256').update(JSON.stringify(p.frames)).digest('hex').slice(0, 16); }
let ok = 0;
function teste(nome, fn) { fn(); ok++; console.log('ok -', nome); }

teste('mesma semente dá o mesmo jogo, lance por lance', () => {
  const a = Sim.simularCompleta({ casa: TIMES[0], fora: TIMES[1], semente: 2027 });
  const b = Sim.simularCompleta({ casa: TIMES[0], fora: TIMES[1], semente: 2027 });
  assert.strictEqual(hashFrames(a), hashFrames(b));
  assert.deepStrictEqual(a.resumo().placar, b.resumo().placar);
  assert.strictEqual(a.eventos.length, b.eventos.length);
});

teste('semente diferente dá outro jogo', () => {
  const a = Sim.simularCompleta({ casa: TIMES[0], fora: TIMES[1], semente: 1 });
  const b = Sim.simularCompleta({ casa: TIMES[0], fora: TIMES[1], semente: 2 });
  assert.notStrictEqual(hashFrames(a), hashFrames(b));
});

teste('comandos do treinador ao vivo podem ser reproduzidos depois, igualzinho', () => {
  const ao = Sim.criarPartida({ casa: TIMES[2], fora: TIMES[3], semente: 77 });
  while (!ao.estado().fim) {
    const t = ao.estado().tick;
    if (t === 1500) ao.comando({ time: 0, mentalidade: 'ofensivo' });
    if (t === 3500) ao.comando({ time: 1, substituir: { sai: 9, entra: 0 } });
    ao.passo();
  }
  assert.strictEqual(ao.comandosAplicados.length, 2);
  const replay = Sim.simularCompleta({ casa: TIMES[2], fora: TIMES[3], semente: 77, comandos: ao.comandosAplicados });
  assert.strictEqual(hashFrames(ao), hashFrames(replay));
});

teste('jogador criado fora do site entra no time e tem estreia narrada', () => {
  const casa = JSON.parse(JSON.stringify(porSigla('TRB')));
  casa.jogadores.push({ nome: 'Detto Galo', pos: 'ATA', numero: 97, img: 'https://exemplo.com/detto.png', criado: true });
  const p = Sim.criarPartida({ casa, fora: porSigla('GAR'), semente: 5 });
  const esc = p.info().times[0].escalacao;
  assert.ok(esc.some(j => j.nome === 'Detto Galo' && j.criado && j.img), 'criado deveria estar entre os titulares');
  assert.ok(p.eventos.some(e => e.tipo === 'estreia' && e.nome === 'Detto Galo'));
});

teste('posição em texto livre é entendida (ex.: "atacante", "GK")', () => {
  assert.strictEqual(Sim.normalizarPos('atacante'), 'ATA');
  assert.strictEqual(Sim.normalizarPos('gk'), 'GOL');
  assert.strictEqual(Sim.normalizarPos('qualquer'), 'MEI');
});

teste('100 jogos sem números quebrados e com placares de futebol', () => {
  let gols = 0;
  for (let s = 1; s <= 100; s++) {
    const p = Sim.simularCompleta({ casa: TIMES[s % 8], fora: TIMES[(s + 3) % 8], semente: s });
    for (const f of p.frames) for (const v of f) assert.ok(Number.isFinite(v), 'valor inválido no frame');
    const r = p.resumo();
    gols += r.placar[0] + r.placar[1];
    assert.ok(p.eventos.some(e => e.tipo === 'intervalo') && p.eventos.some(e => e.tipo === 'fim'));
  }
  const media = gols / 100;
  console.log('   média de gols por jogo (11x11):', media.toFixed(2));
  assert.ok(media > 1 && media < 5, 'média de gols fora do normal: ' + media);
});

teste('fut7 e futsal (5) também rodam', () => {
  for (const n of [5, 7]) {
    const p = Sim.simularCompleta({ casa: TIMES[0], fora: TIMES[1], semente: 9, jogadoresPorTime: n });
    assert.strictEqual(p.frames[0].length, 5 + n * 4 + 3); // + estado dos 2 goleiros + gandula
  }
});

console.log(`\n${ok} testes passaram.`);
