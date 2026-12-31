// Calibragem da força: roda vários jogos entre times iguais, um pouco diferentes e bem diferentes
// e mostra quanto cada um vence, empata e perde. Rode com:  node teste/teste-forca.js [jogos por confronto]
// Referência do futebol de verdade (ligas grandes): mandante ~45% / empate ~26% / visitante ~29%;
// favoritão em casa vence ~70-75% e ainda perde uns 8-12% das vezes.
'use strict';
const assert = require('assert');
const Sim = require('../sim.js');
const { TIMES } = require('../dados/times.js');
const N = parseInt(process.argv[2] || '80', 10);

function ajustar(t, d) {
  const c = JSON.parse(JSON.stringify(t));
  c.jogadores.forEach(j => {
    const a = j.atributos || Sim.atributosPadrao(j.nome, Sim.normalizarPos(j.pos));
    j.atributos = {}; for (const k in a) j.atributos[k] = Math.max(20, Math.min(99, a[k] + d));
  });
  return c;
}
function lote(nome, casa, fora) {
  let v = 0, e = 0, d = 0, g = 0;
  for (let s = 1; s <= N; s++) {
    const [a, b] = Sim.simularCompleta({ casa, fora, semente: s * 7919, duracaoSeg: 1200, guardarFrames: false }).resumo().placar;
    g += a + b; if (a > b) v++; else if (a === b) e++; else d++;
  }
  const r = { v: v / N, e: e / N, d: d / N, g: g / N };
  console.log(nome.padEnd(30), 'casa', Math.round(r.v * 100) + '%', '| empate', Math.round(r.e * 100) + '%', '| fora', Math.round(r.d * 100) + '%', '| gols/jogo', r.g.toFixed(2));
  return r;
}
const A = TIMES[0], B = TIMES[1];
const igual = lote('iguais', A, B);
const pouco = lote('casa um pouco melhor (+4/-4)', ajustar(A, 4), ajustar(B, -4));
const muito = lote('casa bem melhor (+8/-8)', ajustar(A, 8), ajustar(B, -8));
assert(muito.v > igual.v + 0.1 && pouco.v > igual.v, 'o time mais forte tem que vencer mais');
assert(muito.d > 0.02, 'zebra tem que acontecer de vez em quando');
assert(muito.v < 0.92, 'nem o favoritão pode ganhar sempre');
console.log('ok - força pesa e zebra acontece');
