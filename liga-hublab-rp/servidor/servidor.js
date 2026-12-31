#!/usr/bin/env node
/*
 * Liga HubLab RP — servidor de jogos ao vivo (esboço).
 *
 * Roda no seu servidor 24 horas, junto do bot. Não precisa instalar nada além do Node 18+.
 *   node servidor/servidor.js
 *
 * O que ele faz:
 *   - Serve a página do jogo (index.html, app.js, sim.js, dados/) em http://localhost:8787
 *   - Roda uma partida atrás da outra, em tempo real, com todos os times da liga (ida e volta)
 *   - Manda o jogo pra quem estiver assistindo por /ao-vivo (Server-Sent Events, funciona em qualquer navegador)
 *   - Recebe comandos dos treinadores em POST /comando (precisa de código)
 *   - Recebe jogadores novos da torcida em POST /jogador (precisa do código de administrador)
 *   - Guarda cada partida em servidor/dados-servidor/historico, pra rever lance por lance com ?partida=
 *
 * Configuração por variáveis de ambiente (todas opcionais):
 *   PORT=8787               porta
 *   HOST=127.0.0.1          use 0.0.0.0 pra abrir pra internet (de preferência atrás de um proxy com https)
 *   DURACAO_SEG=1200        quanto dura cada partida, em segundos reais (2 tempos de 10 min)
 *   INTERVALO_SEG=360       pausa entre uma partida e outra (6 min pra sua live)
 *   JOGADORES=11            11, 7 ou 5 por time
 *   TOKEN_TREINADOR=...     código mestre: comanda qualquer time
 *   TOKEN_ADMIN=...         código pra cadastrar jogador da torcida por POST /jogador
 *   PASTA_DADOS=...         onde guardar estado, histórico e jogadores (padrão: servidor/dados-servidor)
 *   LIGA_AUTO=1             simula sozinho os jogos da liga quando passa o horário (0 desliga)
 *   LIGA_SITE_URL           site que confere o login (Google ou Discord) de quem entra na liga (padrão https://www.hublab.agency)
 *
 * A liga do painel (liga.html) também mora aqui quando o painel é aberto por este servidor:
 *   - cada pessoa entra com o código dela (node servidor/contas.js nova "Nome"), e o servidor confere quem mexe em quê
 *   - GET /liga/info (aberto), GET /liga e POST /liga/acao (precisam do código)
 *   - POST /liga/entrar (login do site vira código de sessão), /liga/vincular e /liga/convite (jogador criado pra seguidor)
 *
 * Códigos por time: copie treinadores.exemplo.json pra dados-servidor/treinadores.json e troque os códigos.
 * Jogadores da torcida: copie jogadores-extra.exemplo.json pra dados-servidor/jogadores-extra.json.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const NUVEM = require('./nuvem.js');
const crypto = require('crypto');

const Sim = require('../sim.js');
const LT = require('../dados/times.js');
const G = require('../liga.js');
const { LigaServidor } = require('./liga-servidor.js');

// ---------------- configuração ----------------
function numEnv(nome, padrao, min, max) {
  const v = parseInt(process.env[nome], 10);
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : padrao;
}
const CFG = {
  porta: numEnv('PORT', 8787, 1, 65535),
  host: process.env.HOST || '127.0.0.1',
  duracaoSeg: numEnv('DURACAO_SEG', 1200, 60, 5400),
  intervaloSeg: numEnv('INTERVALO_SEG', 360, 5, 3600),
  jogadores: [11, 7, 5].indexOf(numEnv('JOGADORES', 11, 5, 11)) >= 0 ? numEnv('JOGADORES', 11, 5, 11) : 11,
  tokenTreinador: process.env.TOKEN_TREINADOR || '',
  tokenAdmin: process.env.TOKEN_ADMIN || '',
  pastaDados: path.resolve(process.env.PASTA_DADOS || path.join(__dirname, 'dados-servidor')),
};
const RAIZ = path.resolve(__dirname, '..');
const PASTA_HIST = path.join(CFG.pastaDados, 'historico');
const ARQ_ESTADO = path.join(CFG.pastaDados, 'estado.json');
const ARQ_TREINADORES = path.join(CFG.pastaDados, 'treinadores.json');
const ARQ_JOGADORES = path.join(CFG.pastaDados, 'jogadores-extra.json');
fs.mkdirSync(PASTA_HIST, { recursive: true });

function log() { console.log(new Date().toISOString(), '-', Array.prototype.join.call(arguments, ' ')); }
const LIGA = LigaServidor({ G, arqLiga: path.join(CFG.pastaDados, 'liga.json'), arqContas: path.join(CFG.pastaDados, 'contas.json'), log });
try { LIGA.aplicarReservas(); } catch (e) { log('Liga: não deu pra aplicar as reservas de time:', e.message); }
try { LIGA.ajustarOrganizador(); } catch (e) { log('Liga: não deu pra ajustar a conta de quem organiza:', e.message); }
const LIGA_AUTO = process.env.LIGA_AUTO !== '0';
function lerJson(arq, padrao) {
  try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { return padrao; }
}
function gravarJson(arq, obj) {
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  fs.renameSync(tmp, arq);
  NUVEM.espelhar(arq, obj); // cópia no Supabase
}

// ---------------- tabela de jogos (todos contra todos, ida e volta) ----------------
function montarTabela() {
  const siglas = LT.TIMES.map(t => t.sigla);
  const n = siglas.length, lista = siglas.slice();
  if (n % 2) lista.push(null);
  const rodadas = [];
  for (let r = 0; r < lista.length - 1; r++) {
    for (let i = 0; i < lista.length / 2; i++) {
      const a = lista[i], b = lista[lista.length - 1 - i];
      if (a && b) rodadas.push(r % 2 ? [b, a] : [a, b]);
    }
    lista.splice(1, 0, lista.pop()); // gira mantendo o primeiro fixo
  }
  return rodadas.concat(rodadas.map(p => [p[1], p[0]]));
}
const TABELA = montarTabela();

// ---------------- jogadores da torcida ----------------
const POS_OK = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
function imagemOk(u) {
  if (!u) return '';
  try { const x = new URL(String(u)); return x.protocol === 'https:' && String(u).length <= 600 ? x.toString() : ''; } catch (e) { return ''; }
}
function normalizarExtra(j) {
  if (!j || typeof j !== 'object') return null;
  const nome = String(j.nome || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
  if (!nome) return null;
  const pos = Sim.normalizarPos ? Sim.normalizarPos(j.pos) : String(j.pos || 'MEI').toUpperCase();
  const sigla = String(j.time || '').toUpperCase().slice(0, 4);
  if (!LT.porSigla(sigla)) return null;
  const numero = parseInt(j.numero, 10);
  return {
    nome, pos: POS_OK.indexOf(pos) >= 0 ? pos : 'MEI', time: sigla,
    numero: numero > 0 && numero < 100 ? numero : 0,
    img: imagemOk(j.img), alt: String(j.alt || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 300),
  };
}
function lerExtras() {
  const x = lerJson(ARQ_JOGADORES, []);
  return (Array.isArray(x) ? x : (x && x.jogadores) || []).map(normalizarExtra).filter(Boolean).slice(0, 500);
}
function timeComExtras(sigla, extras) {
  const t = JSON.parse(JSON.stringify(LT.porSigla(sigla)));
  extras.filter(e => e.time === sigla).forEach(e => {
    const usados = t.jogadores.map(j => j.numero);
    let num = e.numero;
    if (num && usados.indexOf(num) >= 0) { // quem criou fica com o número que pediu
      const dono = t.jogadores[usados.indexOf(num)];
      for (let m = 99; m > 0; m--) if (usados.indexOf(m) < 0) { dono.numero = m; usados.push(m); break; }
    }
    if (!num) for (let k = 99; k > 0; k--) if (usados.indexOf(k) < 0) { num = k; break; }
    t.jogadores.push({ nome: e.nome, pos: e.pos, img: e.img, alt: e.alt, numero: num, criado: true,
                       id: 'torcida-' + Sim.hashTexto(e.nome + e.pos + e.img).toString(36) });
  });
  return t;
}

// ---------------- códigos dos treinadores ----------------
function hash(s) { return crypto.createHash('sha256').update(String(s)).digest(); }
function igual(a, b) { return !!a && !!b && crypto.timingSafeEqual(hash(a), hash(b)); }
function quemE(token) {
  if (!token) return null;
  if (CFG.tokenTreinador && igual(token, CFG.tokenTreinador)) return { mestre: true };
  const mapa = lerJson(ARQ_TREINADORES, {});
  for (const sigla of Object.keys(mapa)) {
    if (sigla.startsWith('_')) continue;
    if (igual(token, mapa[sigla])) return { sigla: sigla.toUpperCase() };
  }
  return null;
}

// ---------------- partida rodando ----------------
const est = lerJson(ARQ_ESTADO, { proximo: 0, jogos: 0 });
let partida = null, info = null, ultimoQuadro = null, eventosEnviados = 0, relogio = null;
let emIntervalo = false, intervaloAte = 0, ultimoArquivo = '';
const clientes = new Set();

function enviar(res, tipo, dados) {
  try { res.write('event: ' + tipo + '\ndata: ' + JSON.stringify(dados) + '\n\n'); } catch (e) { clientes.delete(res); }
}
function espalhar(tipo, dados) {
  const msg = 'event: ' + tipo + '\ndata: ' + JSON.stringify(dados) + '\n\n';
  for (const res of clientes) { try { res.write(msg); } catch (e) { clientes.delete(res); } }
}
function pacoteInit() {
  return { info, placar: partida.estado().placar, quadro: ultimoQuadro, eventos: partida.eventos.slice(0, eventosEnviados) };
}

function comecarPartida() {
  const par = TABELA[est.proximo % TABELA.length];
  const extras = lerExtras();
  const semente = crypto.randomBytes(4).readUInt32LE(0) || 1;
  const casa = timeComExtras(par[0], extras), fora = timeComExtras(par[1], extras);
  partida = Sim.criarPartida({
    casa: JSON.parse(JSON.stringify(casa)), fora: JSON.parse(JSON.stringify(fora)),
    semente, jogadoresPorTime: CFG.jogadores, duracaoSeg: CFG.duracaoSeg, guardarFrames: false,
  });
  partida._entrada = { casa, fora };
  info = partida.info();
  eventosEnviados = 0; emIntervalo = false;
  ultimoQuadro = partida.passo();
  log('Começou', par[0], 'x', par[1], 'semente', semente);
  espalhar('init', pacoteInit());
  relogio = setInterval(tique, Sim.DT * 1000);
}

function tique() {
  ultimoQuadro = partida.passo();
  espalhar('quadro', ultimoQuadro);
  while (eventosEnviados < partida.eventos.length) {
    const ev = partida.eventos[eventosEnviados++];
    espalhar('evento', ev);
    if (ev.tipo === 'substituicao' || ev.tipo === 'mentalidade') {
      info = partida.info();
      if (ev.tipo === 'substituicao') espalhar('escalacao', { times: info.times });
    }
  }
  if (partida.estado().fim) terminarPartida();
}

function terminarPartida() {
  clearInterval(relogio); relogio = null;
  const e = partida.estado();
  const registro = {
    versao: Sim.VERSAO, quando: new Date().toISOString(),
    casa: partida._entrada.casa, fora: partida._entrada.fora,
    semente: partida.semente, jogadoresPorTime: CFG.jogadores, duracaoSeg: CFG.duracaoSeg,
    comandos: partida.comandosAplicados.slice(), placar: e.placar,
  };
  const nome = registro.quando.replace(/[:.]/g, '-') + '_' + info.times[0].sigla + '-' + info.times[1].sigla + '.json';
  try { gravarJson(path.join(PASTA_HIST, nome), registro); ultimoArquivo = nome; } catch (err) { log('Não gravei o histórico:', err.message); }
  est.proximo = (est.proximo + 1) % TABELA.length; est.jogos = (est.jogos || 0) + 1;
  try { gravarJson(ARQ_ESTADO, est); } catch (err) { log('Não gravei o estado:', err.message); }
  log('Fim', info.times[0].sigla, e.placar[0], 'x', e.placar[1], info.times[1].sigla, '->', nome);
  emIntervalo = true; intervaloAte = Date.now() + CFG.intervaloSeg * 1000;
  espalhar('intervalo-entre-jogos', infoIntervalo());
  setTimeout(comecarPartida, CFG.intervaloSeg * 1000);
}
function infoIntervalo() {
  const p = TABELA[est.proximo % TABELA.length];
  return { segundos: Math.max(0, Math.round((intervaloAte - Date.now()) / 1000)),
           proximo: { casa: LT.porSigla(p[0]).nome, fora: LT.porSigla(p[1]).nome },
           replay: ultimoArquivo ? 'historico/' + ultimoArquivo : '' };
}

// ---------------- limites contra abuso ----------------
const batidas = new Map();
const ATRAS_DE_PROXY = process.env.ATRAS_DE_PROXY === '1';
function ipDoPedido(req) {
  const direto = req.socket.remoteAddress || '?';
  if (!ATRAS_DE_PROXY || !/^(::1|127\.|::ffff:127\.)/.test(direto)) return direto;
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean);
  return xff.length ? xff[xff.length - 1].slice(0, 64) : direto;
}
function podeIP(ip, limite, janelaMs) {
  const agora = Date.now(), lista = (batidas.get(ip) || []).filter(t => agora - t < janelaMs);
  lista.push(agora); batidas.set(ip, lista);
  return lista.length <= limite;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of batidas) if (!v.some(t => a - t < 60000)) batidas.delete(k); }, 60000).unref();

function lerCorpo(req, max) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > max) { falha(new Error('grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); } catch (e) { falha(new Error('JSON inválido')); } });
    req.on('error', falha);
  });
}

// ---------------- HTTP ----------------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
                '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
                '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg',
                '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };
const BLOQUEADOS = ['servidor', 'teste', 'node_modules'];

function responder(res, status, corpo, extra) {
  const h = Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
                            'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }, extra || {});
  res.writeHead(status, h); res.end(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
}
const CORS = { 'Access-Control-Allow-Origin': '*' };

function servirArquivo(req, res, caminho) {
  let rel;
  try { rel = decodeURIComponent(caminho).replace(/^\/+/, '') || 'index.html'; } catch (e) { return responder(res, 400, { erro: 'endereço inválido' }); }
  const partes = rel.split(/[\\/]+/);
  if (partes.some(p => p.startsWith('.')) || BLOQUEADOS.indexOf(partes[0]) >= 0) return responder(res, 404, { erro: 'não encontrado' });
  const arq = path.resolve(RAIZ, rel);
  if (!arq.startsWith(RAIZ + path.sep)) return responder(res, 404, { erro: 'não encontrado' });
  const tipo = TIPOS[path.extname(arq).toLowerCase()];
  if (!tipo) return responder(res, 404, { erro: 'não encontrado' });
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) return responder(res, 404, { erro: 'não encontrado' });
    res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': st.size, 'Cache-Control': 'no-cache',
                         'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(arq).pipe(res);
  });
}

function aoVivo(req, res) {
  if (clientes.size >= 1000) return responder(res, 503, { erro: 'lotado, tente daqui a pouco' }, CORS);
  res.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache',
                                     'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' }, CORS));
  res.write('retry: 5000\n\n');
  clientes.add(res);
  if (partida) enviar(res, 'init', pacoteInit());
  if (emIntervalo) enviar(res, 'intervalo-entre-jogos', infoIntervalo());
  enviar(res, 'chat-historico', chat.slice(-50));
  avisarPublico();
  req.on('close', () => { clientes.delete(res); avisarPublico(); });
}

// ---------------- quem está assistindo e chat do jogo ----------------
// Assistir não precisa de nada. Comentar precisa do código da liga (o mesmo do painel).
// Os nomes que aparecem são só de quem tem código e avisou que está vendo (POST /presenca a cada ~30 s).
const presentes = new Map(); // pessoa -> último aviso (ms)
const chat = []; let chatSeq = 0;
const ultimoComentario = new Map();
let timerPublico = null;
function nomesPresentes() {
  const agora = Date.now();
  for (const [k, t] of presentes) if (agora - t > 70000) presentes.delete(k);
  return [...presentes.keys()].sort().slice(0, 50);
}
function avisarPublico() { // junta vários avisos seguidos num só
  if (timerPublico) return;
  timerPublico = setTimeout(() => { timerPublico = null; espalhar('publico', { assistindo: clientes.size, nomes: nomesPresentes() }); }, 1000);
}
setInterval(avisarPublico, 30000).unref();
function textoLimpo(t) { return String(t || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); }
async function chatPost(req, res, ip) {
  if (!podeIP(ip, 30, 60000)) return responder(res, 429, { erro: 'calma, muitas mensagens' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Pra comentar, entre com o seu código da liga.' });
  let c; try { c = await lerCorpo(req, 2048); } catch (e) { return responder(res, 400, { erro: e.message }); }
  if (c.apagar !== undefined) { // só quem organiza a liga apaga
    if (!quem.admin) return responder(res, 403, { erro: 'Só quem organiza a liga apaga mensagem.' });
    const i = chat.findIndex(m => m.id === Number(c.apagar)); if (i < 0) return responder(res, 404, { erro: 'Mensagem não encontrada.' });
    chat.splice(i, 1); espalhar('chat-apagar', { id: Number(c.apagar) }); return responder(res, 200, { ok: true });
  }
  const texto = textoLimpo(c.texto); if (!texto) return responder(res, 400, { erro: 'Mensagem vazia.' });
  const agora = Date.now(), ult = ultimoComentario.get(quem.pessoa) || 0;
  if (agora - ult < 3000) return responder(res, 429, { erro: 'Espera uns segundinhos entre uma mensagem e outra.' });
  ultimoComentario.set(quem.pessoa, agora); presentes.set(quem.pessoa, agora);
  const m = { id: ++chatSeq, quem: quem.pessoa, texto, quando: new Date(agora).toISOString(), admin: quem.admin };
  chat.push(m); if (chat.length > 200) chat.splice(0, chat.length - 200);
  espalhar('chat', m); avisarPublico();
  responder(res, 201, { ok: true });
}
function presenca(req, res, ip) {
  if (!podeIP(ip, 20, 60000)) return responder(res, 429, { erro: 'muitos pedidos' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código inválido.' });
  const novo = !presentes.has(quem.pessoa); presentes.set(quem.pessoa, Date.now());
  if (novo) avisarPublico();
  responder(res, 200, { ok: true, pessoa: quem.pessoa, admin: quem.admin });
}
setInterval(() => { for (const res of clientes) { try { res.write(': ping\n\n'); } catch (e) { clientes.delete(res); } } }, 15000).unref();

async function comando(req, res, ip) {
  if (!podeIP(ip, 10, 10000)) return responder(res, 429, { erro: 'muitos comandos, espera um pouquinho' }, CORS);
  const auth = String(req.headers.authorization || '');
  const quem = quemE(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
  if (!quem) return responder(res, 401, { erro: 'código do treinador inválido' }, CORS);
  let cmd;
  try { cmd = await lerCorpo(req, 2048); } catch (e) { return responder(res, 400, { erro: e.message }, CORS); }
  if (!partida || emIntervalo) return responder(res, 409, { erro: 'não tem jogo rolando agora' }, CORS);
  const time = cmd.time === 1 ? 1 : cmd.time === 0 ? 0 : -1;
  if (time < 0) return responder(res, 400, { erro: 'time precisa ser 0 (mandante) ou 1 (visitante)' }, CORS);
  if (!quem.mestre && info.times[time].sigla !== quem.sigla) return responder(res, 403, { erro: 'esse código não é desse time' }, CORS);
  const limpo = { time }, T = info.times[time];
  if (typeof cmd.mentalidade === 'string') {
    if (Sim.MENTALIDADES.indexOf(cmd.mentalidade) < 0) return responder(res, 400, { erro: 'mentalidade precisa ser ' + Sim.MENTALIDADES.join(', ') }, CORS);
    if (T.mentalidade === cmd.mentalidade) return responder(res, 422, { erro: 'o time já está assim' }, CORS);
    limpo.mentalidade = cmd.mentalidade;
  } else if (cmd.substituir && typeof cmd.substituir === 'object') {
    const sai = parseInt(cmd.substituir.sai, 10), entra = parseInt(cmd.substituir.entra, 10);
    if (T.subs >= 5) return responder(res, 422, { erro: 'já fez as 5 trocas' }, CORS);
    if (!(sai >= 0 && sai < T.escalacao.length) || !(entra >= 0 && entra < T.reservas.length)) return responder(res, 400, { erro: 'jogador não encontrado' }, CORS);
    limpo.substituir = { sai, entra };
  } else return responder(res, 400, { erro: 'comando desconhecido' }, CORS);
  partida.comando(limpo); // entra na fila e vale no próximo lance
  log('Comando', quem.mestre ? 'mestre' : quem.sigla, JSON.stringify(limpo));
  responder(res, 202, { ok: true, aviso: 'vale a partir do próximo lance' }, CORS);
}

async function novoJogador(req, res, ip) {
  if (!podeIP(ip, 20, 60000)) return responder(res, 429, { erro: 'muitos pedidos' });
  const auth = String(req.headers.authorization || '');
  if (!CFG.tokenAdmin || !igual(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '', CFG.tokenAdmin)) return responder(res, 401, { erro: 'código de administrador inválido' });
  let j;
  try { j = await lerCorpo(req, 8192); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const e = normalizarExtra(j);
  if (!e) return responder(res, 400, { erro: 'precisa de nome e de um time da liga (sigla)' });
  if (j.img && !e.img) return responder(res, 400, { erro: 'a imagem precisa ser um link https' });
  const lista = lerExtras();
  if (lista.length >= 500) return responder(res, 409, { erro: 'lista cheia (500)' });
  lista.push(e); gravarJson(ARQ_JOGADORES, lista);
  log('Jogador da torcida:', e.nome, e.pos, e.time);
  responder(res, 201, { ok: true, jogador: e, entraEm: 'na próxima partida do ' + LT.porSigla(e.time).nome });
}

// ---------------- liga do painel ----------------
function quemDoPedido(req) {
  const auth = String(req.headers.authorization || '');
  return LIGA.quem(auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
}
function ligaGet(req, res, ip) {
  if (!podeIP(ip, 60, 60000)) return responder(res, 429, { erro: 'muitos pedidos, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  const extra = { convitesTime: LIGA.convitesTimeDe(quem) };
  if (quem.admin) extra.convites = LIGA.convitesAbertos();
  if (quem.admin) extra.convitesDono = LIGA.convitesDono(quem);
  responder(res, 200, Object.assign({ pessoa: quem.pessoa, admin: quem.admin, site: LIGA.contas.temSite(quem.pessoa), logins: LIGA.contas.quantosSite(quem.pessoa), versao: LIGA.versao(), liga: LIGA.ligaPara(quem) }, extra));
}
// o jogo que está passando: a tela de cada um confere a cada pouco (times do apito + mudanças dos treinadores)
function ligaJogo(req, res, ip, url) {
  if (!podeIP(ip, 90, 60000)) return responder(res, 429, { erro: 'muitos pedidos, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  const j = LIGA.jogoAoVivo(url.searchParams.get('id'), Date.now(), quem);
  if (!j) return responder(res, 404, { erro: 'Esse jogo não existe.' });
  responder(res, 200, { ok: true, jogo: j, agora: Date.now() });
}
// ---------- entrar com o login do site (Google ou Discord), sem código ----------
// O painel no hublab.agency pede ao site um bilhete curto (5 min, só serve pra liga) e manda pra cá.
// Aqui o servidor pergunta ao próprio site se o bilhete vale (servidor com servidor) e devolve um código de sessão.
const SITE_LIGA = (function () { const u = String(process.env.LIGA_SITE_URL || 'https://www.hublab.agency').replace(/\/+$/, ''); return /^https:\/\/[a-z0-9.-]+$/i.test(u) || /^http:\/\/127\.0\.0\.1:\d+$/.test(u) ? u : 'https://www.hublab.agency'; })();
async function conferirNoSite(bilhete) {
  bilhete = String(bilhete || '');
  if (bilhete.length < 20 || bilhete.length > 2000) return null;
  // 1) o site deixa o bilhete no Supabase (vale uma vez, 5 min): não depende de chamar o site pela internet
  try {
    const d = await NUVEM.pegarBilhete(crypto.createHash('sha256').update(bilhete).digest('hex'));
    if (d && typeof d.uid === 'string' && d.uid.length >= 1) {
      if (Number(d.exp) > Date.now()) return { uid: d.uid, nome: String(d.nome || '').slice(0, 60) };
      log('Login da liga: bilhete vencido');
      return null;
    }
  } catch (e) { log('Login da liga: não consegui ler o bilhete no Supabase:', e.message); }
  // 2) se não achou lá, pergunta pro site
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(SITE_LIGA + '/api/usuario?tipo=liga-conferir', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'LigaHubLabRP/1.0' }, body: JSON.stringify({ t: bilhete }), signal: ctl.signal });
    if (!r.ok) { log('Login da liga: o site respondeu', r.status); return null; }
    const j = await r.json();
    if (!(j && j.ok === true && typeof j.uid === 'string' && j.uid.length >= 1)) log('Login da liga: o site não confirmou o bilhete');
    return j && j.ok === true && typeof j.uid === 'string' && j.uid.length >= 1 ? { uid: j.uid, nome: String(j.nome || '') } : null;
  } catch (e) { log('Não consegui conferir o login no site:', e.message); return null; } finally { clearTimeout(t); }
}
async function ligaEntrar(req, res, ip) {
  if (!podeIP(ip, 10, 60000)) return responder(res, 429, { erro: 'muitas tentativas, espera um pouquinho' });
  let corpo; try { corpo = await lerCorpo(req, 4096); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const u = await conferirNoSite(corpo.bilhete);
  if (!u) return responder(res, 401, { erro: 'Não deu pra confirmar o seu login no site. Entre de novo.' });
  try { LIGA.antesDoLoginSite(u.uid); const r = LIGA.contas.entrarPeloSite(u.uid, u.nome); LIGA.depoisDoLoginSite(u.uid, r.pessoa); log('Liga: entrou pelo site', r.pessoa + (r.nova ? ' (conta nova)' : '')); responder(res, 200, { ok: true, codigo: r.codigo, pessoa: r.pessoa, admin: r.admin, nova: r.nova }); }
  catch (e) { responder(res, 400, { erro: e.message }); }
}
async function ligaVincular(req, res, ip) { // quem já entra com código liga o login do site na conta dele
  if (!podeIP(ip, 10, 60000)) return responder(res, 429, { erro: 'muitas tentativas, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  let corpo; try { corpo = await lerCorpo(req, 4096); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const u = await conferirNoSite(corpo.bilhete);
  if (!u) return responder(res, 401, { erro: 'Não deu pra confirmar o seu login no site. Entre no site e tente de novo.' });
  try { const r = LIGA.contas.vincularSite(quem.pessoa, u.uid, LIGA.contaVazia, !!quem.admin); /* quem organiza pode trazer um login seu que já tinha conta comum */ log('Liga:', quem.pessoa, 'ligou o login do site' + (r.juntou ? ' (tirou a conta vazia ' + r.juntou + ')' : '')); responder(res, 200, { ok: true, juntou: r.juntou }); }
  catch (e) { responder(res, 409, { erro: e.message }); }
}
async function ligaConvite(req, res, ip) { // jogador pra seguidor: { usar } / { criar } / { refazer }; link do time: { criarTime } / { desligarTime } / { verTime } / { entrarTime, jogador }
  if (!podeIP(ip, 20, 60000)) return responder(res, 429, { erro: 'muitos pedidos, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  let corpo; try { corpo = await lerCorpo(req, 600 * 1024); } catch (e) { return responder(res, 400, { erro: e.message }); }
  let r;
  if (corpo.usar !== undefined) r = LIGA.usarConvite(quem, corpo.usar);
  else if (corpo.criar !== undefined) r = LIGA.criarConvidado(quem, corpo.criar);
  else if (corpo.refazer !== undefined) r = LIGA.refazerConvite(quem, corpo.refazer);
  else if (corpo.criarTime !== undefined) r = LIGA.criarConviteTime(quem, corpo.criarTime);
  else if (corpo.desligarTime !== undefined) r = LIGA.desligarConviteTime(quem, corpo.desligarTime);
  else if (corpo.verTime !== undefined) r = LIGA.verConviteTime(corpo.verTime);
  else if (corpo.entrarTime !== undefined) r = LIGA.entrarPeloConviteTime(quem, corpo.entrarTime, corpo.jogador);
  else if (corpo.criarDono !== undefined) r = LIGA.criarConviteDono(quem, corpo.criarDono);
  else if (corpo.desligarDono !== undefined) r = LIGA.desligarConviteDono(quem, corpo.desligarDono);
  else if (corpo.verDono !== undefined) r = LIGA.verConviteDono(corpo.verDono);
  else if (corpo.usarDono !== undefined) r = LIGA.usarConviteDono(quem, corpo.usarDono, corpo.escolha);
  else r = { ok: false, erro: 'Pedido inválido.', status: 400 };
  responder(res, r.ok ? 200 : (r.status || 422), Object.assign(r, { versao: LIGA.versao() }));
}
async function ligaAcao(req, res, ip) {
  if (!podeIP(ip, 40, 60000)) return responder(res, 429, { erro: 'muitas ações seguidas, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  let corpo;
  try { corpo = await lerCorpo(req, 600 * 1024); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const r = LIGA.acao(quem, String(corpo.fn || ''), corpo.args);
  responder(res, r.ok ? 200 : (r.status || 422), Object.assign(r, { versao: LIGA.versao() }));
}
// ---------------- áudio das coletivas ----------------
// o treinador grava a resposta no navegador; o arquivo fica em dados-servidor/audios com nome sorteado
const PASTA_AUDIOS = path.join(CFG.pastaDados, 'audios');
const EXT_AUDIO = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };
async function ligaAudio(req, res, ip) {
  if (!podeIP(ip, 20, 60000)) return responder(res, 429, { erro: 'muitos áudios seguidos, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  let corpo;
  try { corpo = await lerCorpo(req, 1700 * 1024); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const liga = LIGA.liga(), id = String(corpo.coletiva || '');
  const col = (liga.coletivas || []).filter(x => x.id === id)[0];
  if (!col) return responder(res, 404, { erro: 'Essa coletiva não existe.' });
  const c = liga.clubes[col.sigla];
  if (!quem.admin && (!c || c.dono !== quem.pessoa)) return responder(res, 403, { erro: 'Só o treinador do time grava essa coletiva.' });
  if (col.status !== 'aberta') return responder(res, 409, { erro: 'Essa coletiva já foi publicada.' });
  const tipo = String(corpo.tipo || '').split(';')[0].trim(), ext = EXT_AUDIO[tipo];
  if (!ext) return responder(res, 415, { erro: 'Formato de áudio não aceito (use webm, ogg ou m4a).' });
  let buf;
  try { buf = Buffer.from(String(corpo.dados || ''), 'base64'); } catch (e) { return responder(res, 400, { erro: 'Áudio inválido.' }); }
  if (!buf.length) return responder(res, 400, { erro: 'Áudio vazio.' });
  if (buf.length > 1200 * 1024) return responder(res, 413, { erro: 'Áudio grande demais (máximo 1 minuto).' });
  const nome = col.sigla.replace(/[^\w-]/g, '') + '-' + crypto.randomBytes(9).toString('hex') + '.' + ext;
  try { fs.mkdirSync(PASTA_AUDIOS, { recursive: true }); fs.writeFileSync(path.join(PASTA_AUDIOS, nome), buf); NUVEM.espelhar(path.join(PASTA_AUDIOS, nome)); } catch (e) { log('Não gravei o áudio:', e.message); return responder(res, 500, { erro: 'Não consegui guardar o áudio.' }); }
  log('Áudio de coletiva:', quem.pessoa, col.sigla, Math.round(buf.length / 1024) + 'KB');
  responder(res, 201, { ok: true, ref: 'audio/' + nome });
}
function ligaAudioGet(res, nome) {
  if (!/^[\w-]+\.(webm|ogg|m4a)$/.test(nome)) return responder(res, 404, { erro: 'não encontrado' });
  fs.readFile(path.join(PASTA_AUDIOS, nome), (err, buf) => {
    if (err) return responder(res, 404, { erro: 'não encontrado' });
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(nome)], 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}
// voz de IA da liga (Kokoro, servidor/voz, só pra dentro da máquina em 127.0.0.1:8790): o repórter e as respostas da coletiva.
// Cada fala vira um arquivo (mesmo texto e mesma voz = o mesmo arquivo), então nada é gerado duas vezes.
// Sem a voz ligada responde 503 e a tela usa a voz do navegador.
const PASTA_VOZ = path.join(CFG.pastaDados, 'voz');
const PORTA_VOZ = Number(process.env.VOZ_PORTA || 8790);
function ligaVoz(req, res, ip, url) {
  const texto = String(url.searchParams.get('t') || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const voz = url.searchParams.get('v') === 'fem' ? 'fem' : 'masc';
  if (!texto) return responder(res, 400, { erro: 'sem texto' });
  const nome = crypto.createHash('sha256').update(voz + '|' + texto).digest('hex').slice(0, 32) + '.ogg', arq = path.join(PASTA_VOZ, nome);
  const mandar = buf => { res.writeHead(200, { 'Content-Type': 'audio/ogg', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' }); res.end(buf); };
  fs.readFile(arq, (err, buf) => {
    if (!err) return mandar(buf);
    if (!podeIP(ip, 30, 60000)) return responder(res, 429, { erro: 'muitos pedidos, espera um pouquinho' });
    const corpo = JSON.stringify({ texto, voz });
    let feito = false; const falha = () => { if (!feito) { feito = true; responder(res, 503, { erro: 'voz indisponível' }); } };
    const pedido = http.request({ host: '127.0.0.1', port: PORTA_VOZ, path: '/falar', method: 'POST', timeout: 25000,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corpo) } }, r => {
      if (r.statusCode !== 200) { r.resume(); return falha(); }
      const partes = []; let tam = 0;
      r.on('data', c => { tam += c.length; if (tam < 4 * 1024 * 1024) partes.push(c); });
      r.on('end', () => {
        if (feito) return; feito = true;
        const b = Buffer.concat(partes);
        fs.mkdir(PASTA_VOZ, { recursive: true }, () => fs.writeFile(arq, b, () => {}));
        mandar(b);
      });
    });
    pedido.on('timeout', () => { pedido.destroy(); falha(); });
    pedido.on('error', falha);
    pedido.end(corpo);
  });
}
// imagens do time que o dono sobe (escudo, patrocínio, uniforme, bandeira, camisa da torcida): dados-servidor/imagens, nome sorteado
const PASTA_IMAGENS = path.join(CFG.pastaDados, 'imagens');
const EXT_IMAGEM = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
// confere pelo começo do arquivo que é mesmo PNG, JPG ou WEBP (não confia só no tipo que o navegador diz)
function tipoReal(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return '';
}
function apagarImagem(ref) {
  const nome = String(ref || '').replace(/^imagem\//, '');
  if (!/^[\w-]+\.(png|jpg|webp)$/.test(nome)) return;
  try { fs.unlinkSync(path.join(PASTA_IMAGENS, nome)); } catch (e) { /* já não estava */ }
  try { NUVEM.apagar && NUVEM.apagar(path.join(PASTA_IMAGENS, nome)); } catch (e) { /* ok */ }
}
async function ligaImagem(req, res, ip) {
  if (!podeIP(ip, 20, 60000)) return responder(res, 429, { erro: 'muitas imagens seguidas, espera um pouquinho' });
  const quem = quemDoPedido(req);
  if (!quem) return responder(res, 401, { erro: 'Código de acesso inválido.' });
  let corpo;
  try { corpo = await lerCorpo(req, 1400 * 1024); } catch (e) { return responder(res, 400, { erro: e.message }); }
  const sigla = String(corpo.sigla || '').toUpperCase(), tipo = String(corpo.tipo || '');
  if (corpo.remover === true) {
    const r = LIGA.definirImagem(quem, sigla, tipo, '');
    if (r.ok) apagarImagem(r.antiga);
    return responder(res, r.ok ? 200 : (r.status || 422), r);
  }
  let buf;
  try { buf = Buffer.from(String(corpo.dados || ''), 'base64'); } catch (e) { return responder(res, 400, { erro: 'Imagem inválida.' }); }
  if (!buf.length) return responder(res, 400, { erro: 'Imagem vazia.' });
  if (buf.length > 900 * 1024) return responder(res, 413, { erro: 'Imagem grande demais (máximo 900 KB).' });
  const ext = tipoReal(buf);
  if (!ext || EXT_IMAGEM[String(corpo.mime || '')] !== ext) return responder(res, 415, { erro: 'Mande PNG, JPG ou WEBP.' });
  if (LIGA.TIPOS_IMAGEM.indexOf(tipo) < 0) return responder(res, 400, { erro: 'Tipo de imagem inválido.' });
  const nome = sigla.replace(/[^A-Z]/g, '') + '-' + tipo + '-' + crypto.randomBytes(9).toString('hex') + '.' + ext;
  try { fs.mkdirSync(PASTA_IMAGENS, { recursive: true }); fs.writeFileSync(path.join(PASTA_IMAGENS, nome), buf); }
  catch (e) { log('Não gravei a imagem:', e.message); return responder(res, 500, { erro: 'Não consegui guardar a imagem.' }); }
  const r = LIGA.definirImagem(quem, sigla, tipo, 'imagem/' + nome);
  if (!r.ok) { try { fs.unlinkSync(path.join(PASTA_IMAGENS, nome)); } catch (e) { /* ok */ } return responder(res, r.status || 422, r); }
  NUVEM.espelhar(path.join(PASTA_IMAGENS, nome));
  apagarImagem(r.antiga);
  responder(res, 201, { ok: true, ref: r.ref, versao: LIGA.versao() });
}
function ligaImagemGet(res, nome) {
  if (!/^[\w-]+\.(png|jpg|webp)$/.test(nome)) return responder(res, 404, { erro: 'não encontrado' }, CORS);
  const arq = path.join(PASTA_IMAGENS, nome);
  const mandar = (buf) => {
    res.writeHead(200, Object.assign({ 'Content-Type': TIPOS[path.extname(nome)], 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" }, CORS));
    res.end(buf);
  };
  fs.readFile(arq, (err, buf) => {
    if (!err) return mandar(buf);
    // o servidor foi trocado e a pasta veio vazia: tenta pegar a cópia da nuvem uma vez
    Promise.resolve(NUVEM.restaurarArquivo ? NUVEM.restaurarArquivo(arq) : false).catch(() => false)
      .then(() => fs.readFile(arq, (e2, b2) => e2 ? responder(res, 404, { erro: 'não encontrado' }, CORS) : mandar(b2)));
  });
}
if (LIGA_AUTO) setInterval(() => { try { LIGA.simularVencidos(); } catch (e) { log('Liga automática:', e.message); } }, 60000).unref();
// no apito, guarda os times de cada jogo que começou (todo mundo vê o mesmo jogo, mesmo se alguém mexer no elenco)
setInterval(() => { try { LIGA.congelarAoVivo(); } catch (e) { log('Congelar jogos:', e.message); } }, 10000).unref();
// os jogadores recuperam energia sozinhos com o tempo (a cada 15 minutos)
setInterval(() => { try { if (LIGA.descansarPeloTempo) LIGA.descansarPeloTempo(); } catch (e) { log('Descanso:', e.message); } }, 15 * 60000).unref();

function historico(res, nome) {
  if (!nome) {
    let arqs = [];
    try { arqs = fs.readdirSync(PASTA_HIST).filter(f => f.endsWith('.json')).sort().reverse().slice(0, 50); } catch (e) { /* vazio */ }
    return responder(res, 200, arqs.map(f => 'historico/' + f), CORS);
  }
  if (!/^[\w-]+\.json$/.test(nome)) return responder(res, 404, { erro: 'não encontrado' }, CORS);
  fs.readFile(path.join(PASTA_HIST, nome), 'utf8', (err, txt) => err ? responder(res, 404, { erro: 'não encontrado' }, CORS) : responder(res, 200, txt, CORS));
}

const servidor = http.createServer((req, res) => {
  // Atrás do Caddy (mesmo servidor do bot) todo mundo chega de 127.0.0.1; aí vale o último endereço do X-Forwarded-For,
  // que o próprio Caddy escreve. Só confia nele com ATRAS_DE_PROXY=1 e quando o pedido vem da própria máquina.
  const ip = ipDoPedido(req);
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { return responder(res, 400, { erro: 'endereço inválido' }); }
  const p = url.pathname;
  // o painel do site (hublab.agency) fala com a liga oficial daqui: libera as rotas da liga pra outro endereço
  if (p === '/liga' || p.startsWith('/liga/')) res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, Object.assign({ 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600' }, CORS));
    return res.end();
  }
  if (req.method === 'GET' && p === '/ao-vivo') return aoVivo(req, res);
  if (req.method === 'GET' && p === '/estado') {
    const e = partida && partida.estado();
    return responder(res, 200, {
      versao: Sim.VERSAO, assistindo: clientes.size, jogosRodados: est.jogos || 0, emIntervalo,
      agora: partida ? { casa: info.times[0].nome, fora: info.times[1].nome, placar: e.placar, relogio: e.relogio, fim: e.fim } : null,
      intervalo: emIntervalo ? infoIntervalo() : null,
    }, CORS);
  }
  // endereço relativo: funciona direto (/assistir) e atrás do Caddy (bot.hublab.agency/liga-aovivo/assistir)
  if (req.method === 'GET' && (p === '/assistir' || p === '/assistir/')) { res.writeHead(302, { Location: p === '/assistir' ? 'index.html?tv=1&aovivo=./' : '../index.html?tv=1&aovivo=../' }); return res.end(); }
  if (req.method === 'POST' && p === '/chat') return chatPost(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'POST' && p === '/presenca') return presenca(req, res, ip);
  if (req.method === 'GET' && p === '/liga/info') return responder(res, 200, { modo: 'servidor', versao: LIGA.versao(), automatico: LIGA_AUTO });
  if (req.method === 'GET' && p === '/liga') return ligaGet(req, res, ip);
  if (req.method === 'GET' && p === '/liga/jogo') return ligaJogo(req, res, ip, url);
  if (req.method === 'POST' && p === '/liga/acao') return ligaAcao(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'POST' && p === '/liga/entrar') return ligaEntrar(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'POST' && p === '/liga/vincular') return ligaVincular(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'POST' && p === '/liga/convite') return ligaConvite(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'POST' && p === '/liga/imagem') return ligaImagem(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'GET' && p.startsWith('/liga/imagem/')) return ligaImagemGet(res, p.slice('/liga/imagem/'.length));
  if (req.method === 'POST' && p === '/liga/audio') return ligaAudio(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'GET' && p.startsWith('/liga/audio/')) return ligaAudioGet(res, p.slice('/liga/audio/'.length));
  if (req.method === 'GET' && p === '/liga/voz') return ligaVoz(req, res, ip, url);
  if (req.method === 'GET' && (p === '/historico' || p === '/historico/')) return historico(res, '');
  if (req.method === 'GET' && p.startsWith('/historico/')) return historico(res, p.slice('/historico/'.length));
  if (req.method === 'POST' && p === '/comando') return comando(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }, CORS));
  if (req.method === 'POST' && p === '/jogador') return novoJogador(req, res, ip).catch(e => responder(res, 500, { erro: 'falhou' }));
  if (req.method === 'GET' || req.method === 'HEAD') return servirArquivo(req, res, p);
  responder(res, 405, { erro: 'método não aceito' });
});

servidor.listen(CFG.porta, CFG.host, () => {
  log('Liga HubLab RP no ar em http://' + (CFG.host === '0.0.0.0' ? 'localhost' : CFG.host) + ':' + CFG.porta);
  log('Partidas de', CFG.duracaoSeg, 's,', CFG.jogadores, 'por time, intervalo de', CFG.intervaloSeg, 's.');
  if (!CFG.tokenTreinador && !fs.existsSync(ARQ_TREINADORES)) log('Aviso: sem TOKEN_TREINADOR nem treinadores.json, ninguém consegue comandar time.');
  comecarPartida();
});
function desligar() {
  log('Desligando…'); if (relogio) clearInterval(relogio);
  for (const r of clientes) { try { r.end(); } catch (e) { /* ok */ } }
  // antes de sair, manda pro Supabase o que ainda estiver na fila
  const sair = () => NUVEM.descarregar().catch(() => {}).then(() => process.exit(0));
  servidor.close(sair); setTimeout(() => process.exit(0), 6000).unref();
}
process.on('SIGINT', desligar); process.on('SIGTERM', desligar);
