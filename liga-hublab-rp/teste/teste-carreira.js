// modo carreira (liga de treino, config.livre) e amistoso fora da tabela
'use strict';
const assert = require('assert');
const G = require('../liga.js');
const liga = G.criarLiga({});
liga.config.livre = true;
const sig = liga.ordem[0];
// nada fecha pelo relógio, nada espera horário
assert.strictEqual(G.fecharVencidos(liga, Date.parse('2099-01-01')), 0);
const p1 = G.proximoJogoLivre(liga, sig);
assert.ok(p1 && (p1.casa === sig || p1.fora === sig));
assert.strictEqual(G.estadoHorario(liga, p1), 'livre');
// pula pro 3º jogo do time: o que vem antes é simulado
const meus = liga.jogos.filter(j => j.casa === sig || j.fora === sig).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
const alvo = meus[2];
const n = G.simularAte(liga, Date.parse(alvo.inicio));
assert.ok(n > 0);
assert.ok(liga.jogos.every(j => Date.parse(j.inicio) >= Date.parse(alvo.inicio) || j.placar), 'tudo antes simulado');
assert.ok(!alvo.placar);
const r = G.simularJogo(liga, alvo.id);
assert.ok(r.ok, r.erro);
G.fecharDiaDe(liga, alvo.id);
assert.ok(liga.jogos.filter(j => j.rodada === alvo.rodada).every(j => j.placar), 'rodada fechada');
const p2 = G.proximoJogoLivre(liga, sig);
assert.ok(p2 && Date.parse(p2.inicio) > Date.parse(alvo.inicio));
// liga oficial (sem livre) continua esperando o horário
const of = G.criarLiga({});
const j0 = of.jogos[0];
assert.strictEqual(G.simularJogo(of, j0.id, Date.parse(j0.inicio) - 1000).ok, false);
assert.strictEqual(G.simularAte(of, Date.parse('2099-01-01')), 0);
// amistoso fora da tabela: monta os dois times e não mexe na liga
const antes = JSON.stringify(of);
const op = G.opcoesAmistosoLivre(of, of.ordem[0], of.ordem[3], 123);
assert.ok(op && op.casa.sigla === of.ordem[0] && op.fora.sigla === of.ordem[3] && op.semente === 123);
assert.strictEqual(G.opcoesAmistosoLivre(of, of.ordem[0], of.ordem[0]), null);
assert.strictEqual(JSON.stringify(of), antes);
console.log('teste-carreira: ok');
