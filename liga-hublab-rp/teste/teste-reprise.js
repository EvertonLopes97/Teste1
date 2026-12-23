// a reprise refaz exatamente o jogo que aconteceu, mesmo depois do cansaço, das lesões e dos treinos que vieram depois
const path = require('path'), fs = require('fs'), os = require('os');
const R = process.argv[2] || path.resolve(__dirname, '..');
const G = require(path.join(R, 'liga.js')), Sim = require(path.join(R, 'sim.js'));
const { LigaServidor, Contas } = require(path.join(R, 'servidor/liga-servidor.js'));
const assert = require('assert');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'reprise-'));
const C = Contas(path.join(pasta, 'contas.json')), cEv = C.criar('Everton', true);
const L = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: path.join(pasta, 'contas.json') });
const ev = L.quem(cEv), [s1, s2] = L.liga().ordem;
const quando = new Date(Date.now() + 864e5 * 500).toISOString();
assert.ok(L.acao(ev, 'proporAmistoso', [s1, s2, quando]).ok);
const a0 = L.liga().amistosos[0]; if (a0.status !== 'aceito') assert.ok(L.acao(ev, 'responderAmistoso', [a0.id, s2, true]).ok);
// fecha sem ninguém ter congelado no apito (servidor desligado na hora do jogo)
L.simularVencidos(Date.parse(quando) + 864e5 * 30);
const l = L.liga(), feitos = l.jogos.concat(l.amistosos).filter(j => j.placar);
assert.ok(feitos.length > 5);
feitos.forEach(j => {
  assert.ok(j.op, 'guardou os times do jogo ' + j.id);
  const rep = Sim.simularCompleta(G.opcoesPartida(l, j)).resumo();
  assert.deepStrictEqual(rep.placar, j.placar, 'reprise do ' + j.id + ' bate com o placar');
});
const op = G.opcoesPartida(l, feitos[0]);
assert.ok(op.casa.jogadores.some(j => j.visual), 'a reprise volta com o boneco de cada jogador');
console.log('ok - reprise igual ao jogo que aconteceu (' + feitos.length + ' jogos)');
