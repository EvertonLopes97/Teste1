#!/usr/bin/env node
// aplicar-no-servidor.js — roda NO SERVIDOR do bot (o ENVIAR-PAUSA-DO-BOT.bat chama).
// Coloca o temporada-bot.js na pasta do hublab-bot e liga ele com 2 linhas:
//   whatsapp.js      → antes de mandar, pergunta se pode (pausa sem jogo)
//   supabase-sync.js → recap usa o ranking da temporada
// Guarda cópia dos dois arquivos antes (*.antes-temporada) e reinicia o bot no pm2.
// Desfazer: node aplicar-no-servidor.js --desfazer
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const desfazer = process.argv.includes('--desfazer');
const iModo = process.argv.indexOf('--modo');
const modoPedido = iModo > -1 ? String(process.argv[iModo + 1] || '').toLowerCase() : '';
const AQUI = __dirname;

function acharBot() {
  const lista = JSON.parse(execSync('pm2 jlist', { encoding: 'utf8' }) || '[]');
  const candidatos = lista.filter((p) => p.pm2_env && p.pm2_env.pm_cwd && p.name !== 'liga-hublab' && p.name !== 'hublab-live');
  const bot = candidatos.find((p) => p.name === 'hublab-bot')
    || candidatos.find((p) => fs.existsSync(path.join(p.pm2_env.pm_cwd, 'whatsapp.js')));
  if (!bot) throw new Error('não achei o hublab-bot no pm2 (pm2 jlist)');
  return { nome: bot.name, pasta: bot.pm2_env.pm_cwd };
}

function sai(msg) { console.error('\n  ✖ ' + msg + '\n  Nada foi mudado. Mande esta tela pro Claude.\n'); process.exit(1); }

let bot;
try { bot = acharBot(); } catch (e) { sai(e.message); }
const W = path.join(bot.pasta, 'whatsapp.js');
const S = path.join(bot.pasta, 'supabase-sync.js');
const T = path.join(bot.pasta, 'temporada-bot.js');
console.log(`  Bot: ${bot.nome} em ${bot.pasta}`);

if (desfazer) {
  for (const f of [W, S]) {
    if (fs.existsSync(f + '.antes-temporada')) { fs.copyFileSync(f + '.antes-temporada', f); console.log('  voltei ' + path.basename(f)); }
  }
  execSync(`pm2 restart ${bot.nome} --update-env`, { stdio: 'inherit' });
  console.log('\n  ✔ Desfeito: o bot voltou a anunciar como antes.\n');
  process.exit(0);
}

for (const f of [W, S]) if (!fs.existsSync(f)) sai('não achei ' + f);
let w = fs.readFileSync(W, 'utf8');
let s = fs.readFileSync(S, 'utf8');

const GANCHO_W = "  if (!(await require('./temporada-bot').podeEnviar(texto))) return; // pausa sem jogo (temporada-bot.js)";
const GANCHO_S = "\n// Temporada do bolão (15/12/2026): o recap mostra o ranking da temporada, igual ao site (temporada-bot.js)\n"
  + "if (module.exports && module.exports.buscarRankingSite) module.exports.buscarRankingSite = require('./temporada-bot').comTemporada(module.exports.buscarRankingSite);\n";

const ABRE = /async function enviar\(texto\)\s*\{\s*\n/;
const jaW = w.includes("require('./temporada-bot')");
const jaS = s.includes("require('./temporada-bot')");
if (!jaW && (w.match(new RegExp(ABRE, 'g')) || []).length !== 1) sai('o whatsapp.js do servidor é diferente do esperado (não achei "async function enviar(texto) {" uma vez só)');
if (!jaS && !/module\.exports\s*=\s*\{[^}]*buscarRankingSite/.test(s)) sai('o supabase-sync.js do servidor não tem buscarRankingSite');

// cópias antes de mexer (só na primeira vez, pra não sobrescrever a original)
for (const f of [W, S]) if (!fs.existsSync(f + '.antes-temporada')) fs.copyFileSync(f, f + '.antes-temporada');
const novoT = fs.readFileSync(path.join(AQUI, 'temporada-bot.js'), 'utf8');
const mudouCodigo = !jaW || !jaS || !fs.existsSync(T) || fs.readFileSync(T, 'utf8') !== novoT;
fs.writeFileSync(T, novoT);
if (!jaW) w = w.replace(ABRE, (m) => m + GANCHO_W + '\n');
if (!jaS) s = s.replace(/\s*$/, '\n') + GANCHO_S;
fs.writeFileSync(W, w);
fs.writeFileSync(S, s);

try {
  for (const f of [W, S, T]) execSync(`node --check "${f}"`, { stdio: 'pipe' });
  execSync(`node -e "require('${T}')"`, { cwd: bot.pasta, stdio: 'pipe' });
} catch (e) {
  fs.copyFileSync(W + '.antes-temporada', W);
  fs.copyFileSync(S + '.antes-temporada', S);
  sai('o teste do código falhou, voltei os arquivos: ' + String(e.stderr || e.message).slice(0, 300));
}

if (['auto', 'pausado', 'ligado', 'mudo'].includes(modoPedido)) fs.writeFileSync(path.join(bot.pasta, 'anuncios-modo.txt'), modoPedido + '\n');
if (mudouCodigo) execSync(`pm2 restart ${bot.nome} --update-env`, { stdio: 'inherit' });
if (modoPedido === 'mudo') {
  console.log('\n  ✔ Pronto: o bot do bolão PAROU de mandar mensagem no WhatsApp.');
  console.log('    Ele continua atualizando o site sozinho. A Liga não muda. Pra religar: LIGAR-ANUNCIOS-DO-BOT.bat\n');
  process.exit(0);
}
if (modoPedido === 'auto') {
  console.log('\n  ✔ Pronto: anúncios RELIGADOS. O bot anuncia jogo e ranking sempre que tiver jogo.\n');
  process.exit(0);
}
console.log('\n  ✔ Pronto. O bot só anuncia jogo e ranking no WhatsApp quando tiver jogo (ontem, hoje ou amanhã).');
console.log('    Aviso de live e avisos manuais continuam normais. O recap usa o ranking 2027.');
console.log('    Desfazer: node ~/hublab-bot-temporada/aplicar-no-servidor.js --desfazer\n');
