// testa liga-servidor.js: contas, permissões e ações
const path = require('path'), fs = require('fs'), os = require('os');
const R = process.argv[2] || path.resolve(__dirname, '..');
const G = require(path.join(R, 'liga.js'));
const { LigaServidor, Contas } = require(path.join(R, 'servidor/liga-servidor.js'));
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'liga-'));
const assert = require('assert');
const C = Contas(path.join(pasta, 'contas.json'));
const cEv = C.criar('Everton', true), cNa = C.criar('Nathan'), cFa = C.criar('Fã');
assert.throws(() => C.criar('everton'));
assert.ok(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(cEv));
assert.ok(!fs.readFileSync(path.join(pasta, 'contas.json'), 'utf8').includes(cEv.replace(/-/g, '')), 'código não pode ficar salvo');
const L = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: path.join(pasta, 'contas.json') });
const ev = L.quem(cEv), na = L.quem(cNa.toLowerCase()), fa = L.quem(cFa);
assert.deepStrictEqual(ev, { pessoa: 'Everton', admin: true });
assert.strictEqual(na.pessoa, 'Nathan'); assert.strictEqual(L.quem('AAAA-BBBB-CCCC-DDDD'), null);
const liga = L.liga(); const [s1, s2] = liga.ordem;
assert.ok(liga.ordem.every(s => liga.clubes[s].dono === 'Everton'));
// Nathan não mexe no time do Everton
let r = L.acao(na, 'treinar', [s1, 'fisico']); assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 403);
// Everton passa o time
r = L.acao(ev, 'passarTime', [s1, 'Nathan']); assert.ok(r.ok, JSON.stringify(r));
assert.strictEqual(L.liga().clubes[s1].dono, 'Nathan');
r = L.acao(na, 'treinar', [s1, G.FOCOS ? Object.keys(G.FOCOS)[0] : 'fisico']); assert.ok(r.ok !== false || /treino|foco/i.test(r.erro), JSON.stringify(r));
// Nathan não passa time dos outros, nem simula
assert.strictEqual(L.acao(na, 'passarTime', [s2, 'Nathan']).ok, false);
assert.strictEqual(L.acao(na, 'simularJogo', [liga.jogos[0].id]).ok, false);
// fã cria jogador: o dono é sempre quem tem o código, mesmo mandando outro nome
r = L.acao(fa, 'criarMeuJogador', [{ dono: 'Everton', nome: 'Goku Silva', pos: 'ATA', numero: 9, idade: 20, consentimento: true }]);
assert.ok(r.ok, JSON.stringify(r));
assert.ok(G.meuJogador(L.liga(), 'Fã')); assert.strictEqual(G.meuJogador(L.liga(), 'Everton'), null);
r = L.acao(fa, 'treinarMeuJogador', ['Everton', { atr: 'drible' }]); assert.ok(r.ok, JSON.stringify(r));
// ação desconhecida ou perigosa
assert.strictEqual(L.acao(ev, 'criarLiga', [{}]).ok, false);
assert.strictEqual(L.acao(ev, '__proto__', []).ok, false);
assert.strictEqual(L.acao(null, 'treinar', [s1]).ok, false);
// erro não muda a liga
const antes = JSON.stringify(L.liga());
assert.strictEqual(L.acao(ev, 'simularJogo', ['nao-existe']).ok, false);
assert.strictEqual(JSON.stringify(L.liga()), antes);
// jogo marcado acontece no horário: nem o admin simula antes, nem mandando um relógio falso
r = L.acao(ev, 'simularJogo', [liga.jogos[0].id]); assert.strictEqual(r.ok, false); assert.ok(/horário/.test(r.erro), JSON.stringify(r));
r = L.acao(ev, 'simularJogo', [liga.jogos[0].id, Date.parse('2099-01-01')]); assert.strictEqual(r.ok, false);
assert.strictEqual(L.liga().jogos[0].placar, null);
// automático: jogos que já terminaram no relógio; persistiu em disco
const n = L.simularVencidos(Date.parse('2099-01-01'));
assert.ok(n > 0 && L.liga().jogos.every(j => j.placar));
const disco = JSON.parse(fs.readFileSync(path.join(pasta, 'liga.json'), 'utf8'));
assert.ok(disco.jogos[0].placar);
// reabrindo, a liga continua
const L2 = LigaServidor({ G, arqLiga: path.join(pasta, 'liga.json'), arqContas: path.join(pasta, 'contas.json') });
assert.strictEqual(L2.liga().clubes[s1].dono, 'Nathan');
// imagens do time: só o dono (ou quem organiza) troca; endereço tem que ser da pasta de imagens; remover devolve a antiga pra apagar
let ri = L2.definirImagem(L2.quem(cNa), s1, 'patrocinio', 'imagem/X-patrocinio-ab12.png'); assert.ok(ri.ok, JSON.stringify(ri));
assert.strictEqual(L2.liga().clubes[s1].identidade.imagens.patrocinio, 'imagem/X-patrocinio-ab12.png');
assert.strictEqual(L2.definirImagem(L2.quem(cFa), s1, 'escudo', 'imagem/a.png').status, 403);
assert.strictEqual(L2.definirImagem(L2.quem(cNa), s1, 'escudo', 'https://mal.com/a.png').ok, false);
assert.strictEqual(L2.definirImagem(L2.quem(cNa), s1, 'escudo', 'imagem/../../a.png').ok, false);
assert.strictEqual(L2.definirImagem(L2.quem(cNa), s1, 'fundo', 'imagem/a.png').ok, false);
assert.ok(L2.definirImagem(L2.quem(cEv), s1, 'bandeira', 'imagem/b.jpg').ok, 'quem organiza também troca');
ri = L2.definirImagem(L2.quem(cNa), s1, 'patrocinio', ''); assert.ok(ri.ok); assert.strictEqual(ri.antiga, 'imagem/X-patrocinio-ab12.png');
assert.ok(!('patrocinio' in L2.liga().clubes[s1].identidade.imagens));
// editar a bandeira pelo painel não apaga a imagem que subiu
assert.ok(L2.acao(L2.quem(cNa), 'editarIdentidade', [s1, { bandeira: { desenho: 'listras' } }]).ok);
assert.strictEqual(L2.liga().clubes[s1].identidade.imagens.bandeira, 'imagem/b.jpg');
console.log('ok - servidor da liga: contas, permissões, ações, automático, imagens (' + n + ' jogos)');
