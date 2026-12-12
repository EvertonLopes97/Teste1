'use strict';
// Guarda tudo da liga no Supabase, além do disco: a liga, as contas, o estado do ao vivo,
// o histórico das partidas, os jogadores da torcida e os áudios das coletivas.
//
// Usa a tabela hublab_dados, a mesma que o bot já usa (colunas chave, dados, atualizado_em),
// com chaves que começam por "liga_rp:" e o caminho do arquivo, por exemplo "liga_rp:liga.json".
// Não precisa criar tabela nova.
//
// Endereço e chave: SUPABASE_URL e SUPABASE_KEY, do ambiente ou do arquivo servidor/.env-nuvem
// (o instalador copia as duas linhas do .env do bot pra esse arquivo; ele não vai pro Git).
// Sem os dois, a liga funciona só com o disco, como antes.
//
// Ao ligar: se o Supabase já tem a liga, ele é a fonte da verdade e os arquivos do disco são refeitos
// a partir dele. Se ainda não tem nada, sobe o que estiver no disco.
// Ao gravar: cada arquivo é mandado alguns segundos depois (juntando gravações seguidas) e, se a
// internet falhar, tenta de novo até conseguir.

const fs = require('fs');
const path = require('path');

const PREFIXO = 'liga_rp:';
const TABELA = 'hublab_dados';
const PASTA = path.resolve(process.env.PASTA_DADOS || path.join(__dirname, 'dados-servidor'));

function lerEnvArquivo() {
  const arq = path.join(__dirname, '.env-nuvem');
  let txt = '';
  try { txt = fs.readFileSync(arq, 'utf8'); } catch (e) { return; }
  txt.split(/\r?\n/).forEach(l => {
    const m = /^\s*(SUPABASE_URL|SUPABASE_KEY)\s*=\s*(.*)\s*$/.exec(l);
    if (!m || process.env[m[1]]) return;
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}
lerEnvArquivo();

const URL_BASE = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const CHAVE_API = String(process.env.SUPABASE_KEY || '').trim();
const ATIVA = /^(https:\/\/[^\s/]+|http:\/\/127\.0\.0\.1:\d+)$/.test(URL_BASE) && CHAVE_API.length > 20 && typeof fetch === 'function';

let log = function () { console.log.apply(console, [new Date().toISOString(), '- [nuvem]'].concat([].slice.call(arguments))); };
function usarLog(fn) { if (typeof fn === 'function') log = function () { fn.apply(null, ['[nuvem]'].concat([].slice.call(arguments))); }; }

function cabecalhos(extra) {
  return Object.assign({ apikey: CHAVE_API, Authorization: 'Bearer ' + CHAVE_API, 'Content-Type': 'application/json' }, extra || {});
}

// caminho do arquivo <-> chave na tabela (só arquivos dentro da pasta de dados)
function chaveDe(arq) {
  const rel = path.relative(PASTA, path.resolve(arq)).split(path.sep).join('/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || /\.tmp$/.test(rel)) return null;
  return PREFIXO + rel;
}
function arquivoDe(chave) {
  if (typeof chave !== 'string' || chave.indexOf(PREFIXO) !== 0) return null;
  const rel = chave.slice(PREFIXO.length);
  if (!rel || rel.indexOf('\0') >= 0) return null;
  const abs = path.resolve(PASTA, rel);
  if (abs !== PASTA && abs.indexOf(PASTA + path.sep) !== 0) return null; // nada fora da pasta de dados
  return abs;
}

// arquivo binário (áudio) vai como { b64: "..." }; o resto vai como o próprio JSON
function conteudoDoDisco(abs) {
  const buf = fs.readFileSync(abs);
  if (/\.json$/i.test(abs)) { try { return JSON.parse(buf.toString('utf8')); } catch (e) { /* vai como binário */ } }
  return { b64: buf.toString('base64') };
}
function gravarNoDisco(abs, dados) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const tmp = abs + '.tmp';
  if (dados && typeof dados === 'object' && typeof dados.b64 === 'string' && !/\.json$/i.test(abs)) fs.writeFileSync(tmp, Buffer.from(dados.b64, 'base64'));
  else fs.writeFileSync(tmp, JSON.stringify(dados));
  fs.renameSync(tmp, abs);
}

// ---------------- envio (com fila e nova tentativa) ----------------
const pendentes = new Map(); // chave -> dados
let timer = null, enviando = null, falhasSeguidas = 0, avisouFalha = false;

async function mandarUm(chave, dados) {
  const r = await fetch(URL_BASE + '/rest/v1/' + TABELA + '?on_conflict=chave', {
    method: 'POST',
    headers: cabecalhos({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify([{ chave: chave, dados: dados, atualizado_em: new Date().toISOString() }]),
  });
  if (!r.ok) throw new Error('Supabase respondeu ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
}

async function enviarPendentes() {
  timer = null;
  if (!pendentes.size) return;
  const lote = Array.from(pendentes.entries());
  pendentes.clear();
  for (let i = 0; i < lote.length; i++) {
    const [chave, dados] = lote[i];
    try {
      await mandarUm(chave, dados);
      falhasSeguidas = 0;
      if (avisouFalha) { log('voltou a salvar no Supabase.'); avisouFalha = false; }
    } catch (e) {
      // devolve pra fila o que não foi (se não chegou versão mais nova enquanto isso)
      for (let j = i; j < lote.length; j++) if (!pendentes.has(lote[j][0])) pendentes.set(lote[j][0], lote[j][1]);
      falhasSeguidas++;
      if (!avisouFalha || falhasSeguidas % 20 === 0) { log('não consegui salvar no Supabase (vou tentar de novo):', e.message); avisouFalha = true; }
      agendar(Math.min(60000, 2000 * Math.pow(2, Math.min(falhasSeguidas, 5))));
      return;
    }
  }
  if (pendentes.size) agendar(1500);
}
function agendar(ms) {
  if (timer) return;
  timer = setTimeout(() => { enviando = enviarPendentes().finally(() => { enviando = null; }); }, ms);
  if (timer.unref) timer.unref();
}

// chamado depois de cada gravação no disco
function espelhar(arq, dados) {
  if (!ATIVA) return;
  const chave = chaveDe(arq);
  if (!chave) return;
  try { if (dados === undefined) dados = conteudoDoDisco(path.resolve(arq)); } catch (e) { return; }
  pendentes.set(chave, dados);
  agendar(/estado\.json$/.test(chave) ? 5000 : 1500);
}

// manda já tudo que estiver na fila (usado pelo contas.js antes de sair)
async function descarregar() {
  if (!ATIVA) return true;
  if (timer) { clearTimeout(timer); timer = null; }
  if (enviando) await enviando;
  for (let t = 0; t < 3 && pendentes.size; t++) {
    await enviarPendentes();
    if (timer) { clearTimeout(timer); timer = null; }
  }
  return pendentes.size === 0;
}

// ---------------- ao ligar ----------------
async function listarNaNuvem() {
  const linhas = [];
  const passo = 200;
  for (let de = 0; de < 100000; de += passo) {
    const u = URL_BASE + '/rest/v1/' + TABELA + '?select=chave,dados&chave=like.' + encodeURIComponent(PREFIXO + '*') + '&order=chave.asc&limit=' + passo + '&offset=' + de;
    const r = await fetch(u, { headers: cabecalhos() });
    if (!r.ok) throw new Error('Supabase respondeu ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
    const parte = await r.json();
    linhas.push.apply(linhas, parte);
    if (parte.length < passo) break;
  }
  return linhas;
}
function arquivosDoDisco(dir) {
  let out = [];
  let itens = [];
  try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  itens.forEach(it => {
    const abs = path.join(dir, it.name);
    if (it.isDirectory()) out = out.concat(arquivosDoDisco(abs));
    else if (it.isFile() && !/\.tmp$/.test(it.name)) out.push(abs);
  });
  return out;
}

async function restaurar() {
  if (!ATIVA) { log('Supabase não configurado: a liga fica só no disco do servidor.'); return { ativa: false }; }
  fs.mkdirSync(PASTA, { recursive: true });
  let linhas;
  try { linhas = await listarNaNuvem(); } catch (e) {
    log('não consegui ler o Supabase agora, sigo com o disco:', e.message);
    return { ativa: true, erro: e.message };
  }
  if (linhas.length) {
    let n = 0;
    linhas.forEach(l => {
      const abs = arquivoDe(l.chave);
      if (!abs || l.dados == null) return;
      try { gravarNoDisco(abs, l.dados); n++; } catch (e) { log('não refiz', l.chave + ':', e.message); }
    });
    log('liga carregada do Supabase (' + n + ' arquivos).');
    return { ativa: true, baixados: n };
  }
  // Supabase ainda vazio: sobe o que tem no disco
  const arqs = arquivosDoDisco(PASTA);
  arqs.forEach(a => espelhar(a));
  await descarregar();
  log('Supabase estava vazio; subi ' + arqs.length + ' arquivos do disco.');
  return { ativa: true, subidos: arqs.length };
}

// refaz só um arquivo a partir do Supabase (o contas.js usa antes de mexer nas contas)
async function restaurarArquivo(arq) {
  if (!ATIVA) return false;
  const chave = chaveDe(arq);
  if (!chave) return false;
  const r = await fetch(URL_BASE + '/rest/v1/' + TABELA + '?select=dados&chave=eq.' + encodeURIComponent(chave), { headers: cabecalhos() });
  if (!r.ok) throw new Error('Supabase respondeu ' + r.status);
  const l = await r.json();
  if (!l.length || l[0].dados == null) return false;
  gravarNoDisco(path.resolve(arq), l[0].dados);
  return true;
}

async function testar() {
  if (!ATIVA) return { ok: false, motivo: 'faltam SUPABASE_URL e SUPABASE_KEY' };
  try {
    const chave = PREFIXO + '_teste';
    await mandarUm(chave, { quando: new Date().toISOString() });
    const r = await fetch(URL_BASE + '/rest/v1/' + TABELA + '?select=chave&chave=eq.' + encodeURIComponent(chave), { headers: cabecalhos() });
    const l = r.ok ? await r.json() : [];
    await fetch(URL_BASE + '/rest/v1/' + TABELA + '?chave=eq.' + encodeURIComponent(chave), { method: 'DELETE', headers: cabecalhos() }).catch(() => {});
    if (!r.ok || !l.length) return { ok: false, motivo: 'gravou mas não consegui ler de volta (status ' + r.status + ')' };
    return { ok: true };
  } catch (e) { return { ok: false, motivo: e.message }; }
}

// login da liga pelo site: o site (api/usuario?tipo=liga-token) deixa aqui uma linha "liga_bilhete:<sha256 do bilhete>"
// com { uid, nome, exp }. A liga lê, confere o prazo e apaga (vale uma vez só). Assim o servidor não depende de
// conseguir chamar o site pela internet.
async function pegarBilhete(hash) {
  if (!ATIVA || !/^[a-f0-9]{64}$/.test(String(hash || ''))) return null;
  const chave = 'liga_bilhete:' + hash;
  const r = await fetch(URL_BASE + '/rest/v1/' + TABELA + '?select=dados&chave=eq.' + encodeURIComponent(chave), { headers: cabecalhos() });
  if (!r.ok) throw new Error('Supabase respondeu ' + r.status);
  const l = await r.json();
  if (!l.length || !l[0].dados) return null;
  await fetch(URL_BASE + '/rest/v1/' + TABELA + '?chave=eq.' + encodeURIComponent(chave), { method: 'DELETE', headers: cabecalhos() }).catch(() => {});
  return l[0].dados;
}

module.exports = { ativa: ATIVA, pasta: PASTA, espelhar, descarregar, restaurar, restaurarArquivo, testar, usarLog, chaveDe, arquivoDe, pegarBilhete };

// node servidor/nuvem.js --testar  -> confere se grava e lê no Supabase
if (require.main === module && process.argv.indexOf('--testar') >= 0) {
  testar().then(r => {
    if (r.ok) console.log('Supabase OK: a liga consegue gravar e ler na tabela ' + TABELA + '.');
    else { console.log('Supabase NÃO OK: ' + r.motivo); process.exitCode = 1; }
  });
}
