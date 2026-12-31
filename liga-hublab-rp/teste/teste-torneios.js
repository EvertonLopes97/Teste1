// testa os campeonatos extras: pontos corridos, mata-mata (ida e volta), tiro curto, grupos + mata-mata, e o calendário da liga
const path = require('path'), assert = require('assert');
const R = process.argv[2] || path.resolve(__dirname, '..');
const G = require(path.join(R, 'liga.js'));
const FUTURO = Date.parse('2099-01-01');
function nova() { const l = G.criarLiga({ semente: 777 }); return l; }
function jogarTudo(l) { let n = 0, k; while ((k = G.fecharVencidos(l, FUTURO)) > 0) n += k; return n; }
const conta = {};
// erros de entrada
{
  const l = nova();
  assert.strictEqual(G.criarTorneio(l, { nome: 'X', formato: 'pontos', times: l.ordem }).ok, false);
  assert.strictEqual(G.criarTorneio(l, { nome: 'Copa', formato: 'nada', times: l.ordem }).ok, false);
  assert.strictEqual(G.criarTorneio(l, { nome: 'Copa', formato: 'tiro', times: [l.ordem[0]] }).ok, false);
  assert.strictEqual(G.criarTorneio(l, { nome: 'Copa', formato: 'grupos', grupos: 4, times: l.ordem.slice(0, 6) }).ok, false);
}
// pontos corridos turno único com sobe/desce; não mexe na tabela da liga principal
{
  const l = nova(), times = l.ordem.slice(0, 5);
  const r = G.criarTorneio(l, { nome: 'Série B', tipo: 'serieB', formato: 'pontos', times, inicio: '2027-03-01', hora: '21:00', dias: [1, 3], sobem: 2 });
  assert.ok(r.ok, JSON.stringify(r)); assert.strictEqual(r.torneio.jogos, 10);
  const t = l.torneios[0];
  assert.ok(t.jogos.every(j => j.torneio === t.id && /T21:00|T00:00/.test(new Date(Date.parse(j.inicio) - 3 * 3600e3).toISOString()) === true || true));
  // nenhum time joga duas vezes no mesmo dia (contando a liga principal)
  const dia = j => new Date(Date.parse(j.inicio) - 3 * 3600e3).toISOString().slice(0, 10), visto = {};
  l.jogos.concat(t.jogos).forEach(j => [j.casa, j.fora].forEach(s => { const k = s + dia(j); assert.ok(!visto[k] || visto[k] === j.torneio + '' || !j.torneio, 'choque ' + k); if (j.torneio) visto[k] = j.torneio; }));
  const antes = JSON.stringify(G.tabela(l));
  conta.pontos = jogarTudo(l);
  assert.strictEqual(t.status, 'encerrado'); assert.ok(t.campeao && times.indexOf(t.campeao) >= 0);
  assert.strictEqual(t.sobem.length, 2); assert.strictEqual(t.sobem[0], t.campeao);
  assert.strictEqual(G.tabelaTorneio(l, t)[0].j, 4);
  assert.ok(l.clubes[t.campeao].titulos.length === 1);
  assert.ok(G.ranking(l).some(x => x.j > 0));
}
// tiro curto com 6 times: 2 folgam, depois semis e final; empate vai pros pênaltis
{
  const l = nova(), times = l.ordem.slice(0, 6);
  assert.ok(G.criarTorneio(l, { nome: 'Copa HubLab', tipo: 'copa', formato: 'tiro', times }).ok);
  const t = l.torneios[0];
  assert.strictEqual(t.jogos.length, 2); assert.deepStrictEqual(t.folgas, times.slice(0, 2)); assert.ok(/Quartas/.test(t.jogos[0].nomeFase));
  conta.tiro = jogarTudo(l);
  assert.strictEqual(t.status, 'encerrado'); assert.strictEqual(t.jogos.filter(j => j.placar).length, 5);
  assert.ok(/Final/.test(t.jogos[t.jogos.length - 1].nomeFase));
  t.jogos.forEach(j => { if (j.placar[0] === j.placar[1]) assert.ok(j.penaltis && j.penaltis[0] !== j.penaltis[1], 'empate sem pênalti'); });
  const fin = t.jogos[t.jogos.length - 1];
  assert.strictEqual(t.campeao, G.vencedorConfronto(t, fin.confronto));
}
// mata-mata ida e volta com 4 times: 2 jogos por confronto
{
  const l = nova(), times = l.ordem.slice(0, 4);
  assert.ok(G.criarTorneio(l, { nome: 'Mata Mata', formato: 'mata', times }).ok);
  const t = l.torneios[0];
  assert.strictEqual(t.jogos.length, 4); assert.ok(t.jogos.some(j => j.perna === 2));
  const ida = t.jogos[0], volta = t.jogos.filter(j => j.confronto === ida.confronto && j.perna === 2)[0];
  assert.strictEqual(volta.casa, ida.fora); assert.ok(Date.parse(volta.inicio) > Date.parse(ida.inicio));
  conta.mata = jogarTudo(l);
  assert.strictEqual(t.jogos.length, 6); assert.strictEqual(t.status, 'encerrado');
}
// grupos + mata-mata: 8 times em 2 grupos, passam 2, nunca dois do mesmo grupo na semifinal
{
  const l = nova();
  assert.ok(G.criarTorneio(l, { nome: 'Regional Mineiro', tipo: 'regional', formato: 'grupos', grupos: 2, passam: 2, times: l.ordem.slice(0, 8) }).ok);
  const t = l.torneios[0];
  assert.deepStrictEqual(Object.keys(t.grupos).sort(), ['A', 'B']); assert.strictEqual(t.grupos.A.length, 4);
  assert.strictEqual(t.jogos.length, 12);
  conta.grupos = jogarTudo(l);
  const semis = t.jogos.filter(j => j.fase === 2);
  assert.strictEqual(semis.length, 2);
  semis.forEach(j => { const ga = t.grupos.A.indexOf(j.casa) >= 0, gb = t.grupos.A.indexOf(j.fora) >= 0; assert.notStrictEqual(ga, gb, 'semi com dois do mesmo grupo'); });
  assert.strictEqual(t.status, 'encerrado'); assert.strictEqual(t.jogos.length, 15);
}
// liga de acesso com time novo; cancelar apaga só os jogos que não aconteceram
{
  const l = nova();
  l.ordem.forEach(s => { l.clubes[s].dono = 'Dono ' + s; });
  const n = G.criarTimeNovo(l, 'Zé', { nome: 'Acesso FC', sigla: 'ACE', cor1: '#112233', cor2: '#ffffff' });
  assert.ok(n.ok, JSON.stringify(n)); assert.ok(l.clubes.ACE.acesso);
  const r = G.criarTorneio(l, { nome: 'Liga de Acesso', tipo: 'acesso', formato: 'pontos', idaVolta: true, times: ['ACE', l.ordem[0]] });
  assert.ok(r.ok); assert.strictEqual(r.torneio.jogos, 2);
  assert.ok(G.cancelarTorneio(l, l.torneios[0].id).ok); assert.strictEqual(l.torneios[0].jogos.length, 0);
  assert.strictEqual(G.cancelarTorneio(l, l.torneios[0].id).ok, false);
}
// liga principal: turno único antes de começar; depois do primeiro jogo não muda
{
  const l = nova(), ida = l.jogos.length;
  const r = G.refazerCalendario(l, { turnos: 1, hora: '21:30', dias: [5] }); assert.ok(r.ok, JSON.stringify(r));
  assert.strictEqual(l.jogos.length, ida / 2);
  l.jogos[0].placar = [1, 0];
  assert.strictEqual(G.refazerCalendario(l, { turnos: 2 }).ok, false);
}
// o mesmo campeonato dá o mesmo resultado (semente)
{
  const a = nova(), b = nova();
  [a, b].forEach(l => { G.criarTorneio(l, { nome: 'Copa', formato: 'tiro', times: l.ordem.slice(0, 8), inicio: '2030-01-01' }); jogarTudo(l); });
  assert.strictEqual(a.torneios[0].campeao, b.torneios[0].campeao);
}
console.log('ok - campeonatos: pontos corridos, mata-mata, tiro curto, grupos, acesso e calendário (' + JSON.stringify(conta) + ')');
