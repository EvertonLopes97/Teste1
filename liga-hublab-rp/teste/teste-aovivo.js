// jogo ao vivo igual pra todo mundo: o servidor guarda os times no apito, as mudanças do treinador
// entram com o lance marcado, e o placar que o servidor fecha é o mesmo que todo mundo viu
const path = require('path'), fs = require('fs'), os = require('os');
const R = process.argv[2] || path.resolve(__dirname, '..');
const G = require(path.join(R, 'liga.js')), Sim = require(path.join(R, 'sim.js'));
const { LigaServidor, Contas } = require(path.join(R, 'servidor/liga-servidor.js'));
const assert = require('assert');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'aovivo-'));
const C = Contas(path.join(pasta, 'contas.json'));
const cEv = C.criar('Everton', true), cNa = C.criar('Nathan');
const L = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: path.join(pasta, 'contas.json') });
const ev = L.quem(cEv), na = L.quem(cNa);
const [s1, s2] = L.liga().ordem;
assert.ok(L.acao(ev, 'passarTime', [s1, 'Nathan']).ok);
const quando = new Date(Date.now() + 864e5 * 400).toISOString(), ini = Date.parse(quando);
assert.ok(L.acao(na, 'proporAmistoso', [s1, s2, quando]).ok);
const am = L.liga().amistosos[0];
assert.ok(L.acao(ev, 'responderAmistoso', [am.id, s2, true]).ok);

// antes do apito: nada congelado, e mudar o time ainda vale
assert.strictEqual(L.congelarAoVivo(ini - 60000), 0);
assert.ok(L.acao(na, 'mudarTatica', [s1, { finalizacao: 'de_longe', estiloPasse: 'longo' }]).ok);
// passou do apito: o servidor guarda os times
assert.strictEqual(L.congelarAoVivo(ini + 30000), 1, 'guarda os times do jogo que começou');
const j1 = L.jogoAoVivo(am.id, ini + 31000, na);
assert.strictEqual(j1.estado, 'aovivo');
assert.deepStrictEqual(j1.meus, [true, false], 'Nathan manda só no mandante');
assert.strictEqual(j1.op.casa.finalizacao, 'de_longe', 'a tática de antes do jogo vai junto');
// mudança feita no painel com o jogo rolando não muda o jogo que já começou (senão cada um veria um jogo)
assert.ok(L.acao(na, 'mudarTatica', [s1, { estiloPasse: 'curto' }]).ok);
assert.strictEqual(L.jogoAoVivo(am.id, ini + 32000, na).op.casa.estiloPasse, 'longo');
// comando ao vivo: só o dono do time, marcado num lance, e aparece pra todo mundo
const agoraReal = Date.now; Date.now = () => ini + 50000; // o relógio do servidor no meio do jogo
let r = L.acao(ev, 'comandoAoVivo', [s1, am.id, { mentalidade: 'ofensivo' }, 400]);
assert.ok(r.ok, 'o admin pode mexer: ' + JSON.stringify(r));
r = L.acao(na, 'comandoAoVivo', [s2, am.id, { mentalidade: 'ofensivo' }, 400]);
assert.strictEqual(r.status, 403, 'Nathan não manda no visitante');
r = L.acao(na, 'comandoAoVivo', [s1, am.id, { finalizacao: 'trabalhada', pressao: 'alta' }, 500]);
assert.ok(r.ok, JSON.stringify(r));
r = L.acao(na, 'comandoAoVivo', [s1, am.id, { hackear: true }, 600]);
assert.strictEqual(r.ok, false, 'comando que não existe');
Date.now = agoraReal;
const j2 = L.jogoAoVivo(am.id, ini + 60000, ev);
assert.strictEqual(j2.op.comandos.length, 2);
assert.deepStrictEqual(j2.op.comandos[1], { tick: 500, time: 0, pressao: 'alta', finalizacao: 'trabalhada' });
// dois aparelhos montando o jogo com o que o servidor mandou: mesmo placar
const a = Sim.simularCompleta(j2.op).resumo(), b = Sim.simularCompleta(JSON.parse(JSON.stringify(j2.op))).resumo();
assert.deepStrictEqual(a.placar, b.placar);
// o servidor fecha com o mesmo placar que a tela mostrou
L.simularVencidos(ini + 864e5);
assert.deepStrictEqual(L.liga().amistosos[0].placar, a.placar, 'placar oficial = placar da tela');
// a tática de finalização mexe no jogo (de longe chuta mais de fora)
const base = JSON.parse(JSON.stringify(j2.op)); base.comandos = [];
let longe = 0, trab = 0;
for (let k = 0; k < 6; k++) {
  const o1 = JSON.parse(JSON.stringify(base)); o1.semente = 100 + k; o1.casa.finalizacao = 'de_longe'; o1.fora.finalizacao = 'de_longe';
  const o2 = JSON.parse(JSON.stringify(base)); o2.semente = 100 + k; o2.casa.finalizacao = 'trabalhada'; o2.fora.finalizacao = 'trabalhada';
  const r1 = Sim.simularCompleta(o1).resumo(), r2 = Sim.simularCompleta(o2).resumo();
  longe += r1.stats[0].chutes + r1.stats[1].chutes; trab += r2.stats[0].chutes + r2.stats[1].chutes;
}
assert.ok(longe > trab, 'arriscar de fora chuta mais que trabalhar (' + longe + ' x ' + trab + ')');
console.log('ok: jogo ao vivo igual pra todo mundo (' + longe + ' chutes de longe x ' + trab + ' trabalhando)');
