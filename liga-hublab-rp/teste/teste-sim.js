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
    assert.strictEqual(p.frames[0].length, 5 + n * 4 + 3 + Sim.EXTRAS.length); // + estado dos 2 goleiros + gandula + juiz, relógio e o resto
  }
});

teste('cartas e fintas do League-Soccer: fixas por jogador, só com a carta, e aparecem no jogo', () => {
  const Hab = require('../habilidades.js');
  const j = TIMES[0].jogadores[9];
  const a = Sim.normalizarJogador(j), b = Sim.normalizarJogador(j);
  assert.deepStrictEqual([a.estilo, a.habilidades, a.com], [b.estilo, b.habilidades, b.com]);
  assert.ok(a.habilidades.length <= 10 && a.com.length <= 5);
  const gol = Sim.normalizarJogador({ nome: 'Goleirão', pos: 'GOL' });
  assert.strictEqual(gol.com.length, 0);
  // escolhido à mão fica do jeito que veio
  const meu = Sim.normalizarJogador({ nome: 'Detto', pos: 'ATA', habilidades: ['pedalada', 'chapeu', 'nada'], com: ['driblador'], estilo: 'matador' });
  assert.deepStrictEqual([meu.estilo, meu.habilidades, meu.com], ['matador', ['pedalada', 'chapeu'], ['driblador']]);
  // sem carta não tem finta; finta de virar só virando
  const sem = { habilidades: [], com: [] };
  assert.strictEqual(Hab.escolherFinta(sem, { distancia: 2, angulo: 0, virando: false }, 0, 0.5), null);
  assert.strictEqual(Hab.escolherFinta({ habilidades: ['roleta'], com: [] }, { distancia: 2, angulo: 0, virando: true }, 0, 0.5), 'roleta');
  assert.strictEqual(Hab.escolherFinta({ habilidades: ['roleta'], com: [] }, { distancia: 2, angulo: 0, virando: false }, 0, 0.5), null);
  assert.strictEqual(Hab.escolherFinta({ habilidades: ['pedalada'], com: [] }, { distancia: 0.5, angulo: 0, virando: false }, 0, 0.5), null);
  // quem dribla bem erra menos (FeintFumbled)
  assert.ok(Hab.fintaFalhou(0.5, 0.5, 0.6) && !Hab.fintaFalhou(0.9, 0.9, 0.6));
  let fintas = 0;
  for (let s = 1; s <= 10; s++) fintas += Sim.simularCompleta({ casa: TIMES[s % 8], fora: TIMES[(s + 1) % 8], semente: s }).eventos.filter(e => (e.tipo === 'drible' && !['corte', 'arrancada'].includes(e.tipoDrible)) || e.tipo === 'finta_errada').length;
  assert.ok(fintas > 5, 'quase não saiu finta: ' + fintas);
});

teste('regras do futebol: juiz, cartões, acréscimo, lateral com a mão, cabeceio e cobrador escolhido', () => {
  const tot = { amarelo: 0, vermelho: 0, acr: 0, cab: 0, lat: 0, latAlto: 0, falta: 0, vantagem: 0, quadrosJuiz: 0 };
  for (let s = 1; s <= 12; s++) {
    const p = Sim.simularCompleta({ casa: TIMES[s % 8], fora: TIMES[(s + 2) % 8], semente: s * 31 });
    const n = p.n, ev = p.eventos;
    const acr = ev.filter(e => e.tipo === 'acrescimo');
    assert.strictEqual(acr.length, 2, 'tem que ter placa de acréscimo nos dois tempos');
    assert.ok(acr.every(e => e.minutos >= 1 && e.minutos <= 8));
    tot.acr += acr[1].minutos;
    assert.ok(p.frames.length <= p.totalTicks + 1, 'o jogo cabe no tempo de tela');
    assert.ok(ev.findIndex(e => e.tipo === 'acrescimo') < ev.findIndex(e => e.tipo === 'intervalo'));
    for (const e of ev) {
      if (e.tipo === 'cartao') tot[e.cor]++;
      if (e.tipo === 'cabeceio') tot.cab++;
      if (e.tipo === 'falta') tot.falta++;
      if (e.tipo === 'vantagem') tot.vantagem++;
    }
    // ninguém volta pro campo depois de expulso e expulso não fica com a bola
    const exp = {};
    for (const e of ev) if (e.tipo === 'cartao' && e.cor === 'vermelho') exp[e.idx] = e.k;
    for (const f of p.frames) {
      const x = Sim.lerExtras(f, n);
      assert.ok(x, 'quadro novo traz os extras');
      if (Math.abs(x.arbX) <= p.campo.w / 2 + 1 && Math.abs(x.arbY) <= p.campo.h / 2 + 1) tot.quadrosJuiz++;
      for (const i in exp) if (f[0] > exp[i] + 1) {
        assert.ok(x.expulsos & Math.pow(2, +i), 'expulso marcado no quadro');
        assert.notStrictEqual(f[4], +i, 'expulso com a bola');
      }
      if (x.lateral >= 0) { tot.lat++; if (f[3] >= 1.9) tot.latAlto++; }
    }
  }
  console.log('   em 12 jogos:', JSON.stringify(tot));
  assert.ok(tot.amarelo > 10, 'quase não teve amarelo');
  assert.ok(tot.falta > 50 && tot.cab > 100);
  assert.ok(tot.latAlto > 0 && tot.latAlto >= tot.lat * 0.4, 'lateral é com a bola acima da cabeça');
  assert.ok(tot.quadrosJuiz > 0.99 * 12 * 11000, 'juiz dentro do campo');
  // o batedor de pênalti escolhido no painel é quem bate
  const casa = JSON.parse(JSON.stringify(TIMES[0])), alvo = casa.jogadores[3];
  casa.funcoes = { penaltis: alvo.id || 'pen-x' }; if (!alvo.id) alvo.id = 'pen-x';
  let achou = false;
  for (let s = 1; s <= 40 && !achou; s++) {
    const p = Sim.simularCompleta({ casa, fora: TIMES[5], semente: s, guardarFrames: false });
    const ev = p.eventos;
    for (let k = 0; k < ev.length; k++) if (ev[k].tipo === 'penalti' && ev[k].time === 0) {
      const prox = ev.slice(k + 1).find(e => ['gol', 'defesa', 'chute_fora', 'trave', 'espalmada'].includes(e.tipo));
      if (prox && prox.tipo !== 'defesa' && prox.tipo !== 'espalmada') { assert.strictEqual(prox.nome, alvo.nome); achou = true; break; }
    }
  }
  assert.ok(achou, 'não saiu pênalti pro time da casa em 40 jogos');
});

console.log(`\n${ok} testes passaram.`);
