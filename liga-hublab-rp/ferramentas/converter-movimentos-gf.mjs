// Converte os movimentos (.anim) do Gameplay Football / League-Soccer (Apache-2.0) pro formato da liga.
// Uso: node ferramentas/converter-movimentos-gf.mjs <pasta data/media/animations> modelos/movimentos-gf.js
// Cada movimento vira a rotação no MUNDO de cada junta (o esqueleto deles e o nosso estão em pé, em T, olhando
// pra frente), já no sistema do three.js (y pra cima, z pra frente), a 30 quadros por segundo, quantizada em 8 bits.
// O giro do corpo em volta do eixo vertical sai (quem vira o boneco é o simulador), e a altura do quadril vira um
// deslocamento relativo ao parado deles. Não copia código deles: só lê os números dos arquivos.
import fs from 'fs'; import path from 'path';
const [, , PASTA, SAIDA] = process.argv;
const PAI = { body: null, hip: 'body', left_thigh: 'hip', left_knee: 'left_thigh', left_ankle: 'left_knee', right_thigh: 'hip', right_knee: 'right_thigh', right_ankle: 'right_knee',
  middle: 'body', chest: 'middle', neck: 'chest', head: 'neck', left_clavicle: 'chest', left_shoulder: 'left_clavicle', left_elbow: 'left_shoulder', left_hand: 'left_elbow',
  right_clavicle: 'chest', right_shoulder: 'right_clavicle', right_elbow: 'right_shoulder', right_hand: 'right_elbow' };
// juntas que saem no arquivo final (a ordem é a mesma do leitor no navegador)
const SAI = ['body', 'middle', 'chest', 'neck', 'head', 'left_shoulder', 'left_elbow', 'left_hand', 'right_shoulder', 'right_elbow', 'right_hand',
  'left_thigh', 'left_knee', 'left_ankle', 'right_thigh', 'right_knee', 'right_ankle'];
const FPS = 30, Z_PARADO = -0.142659;
function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
function qnorm(q) { const n = Math.hypot(...q) || 1; return q.map(v => v / n); }
function qlerp(a, b, t) { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1; return qnorm(a.map((v, i) => v * (1 - t) + s * b[i] * t)); }
function qrot(q, v) { const p = qmul(qmul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]); return [p[0], p[1], p[2]]; }
function amostra(keys, f) { // keys: [[frame, valores]]
  if (f <= keys[0][0]) return keys[0][1]; const u = keys[keys.length - 1]; if (f >= u[0]) return u[1];
  for (let i = 1; i < keys.length; i++) if (keys[i][0] >= f) { const a = keys[i - 1], b = keys[i], t = (f - a[0]) / (b[0] - a[0]); return a[1].length === 4 ? qlerp(a[1], b[1], t) : a[1].map((v, k) => v * (1 - t) + b[1][k] * t); }
}
// GF: x = esquerda do jogador, -y = frente, z = cima. three: x = esquerda, z = frente, y = cima
const conv = q => [q[0], q[2], -q[1], q[3]];
function ler(arq) {
  const txt = fs.readFileSync(arq, 'utf8'), linhas = txt.split(/\r?\n/), trilhas = {}, extra = {};
  for (const l of linhas) {
    const t = l.split(','); if (!t[0] || t[0][0] === '<' || t[0] === 'extension') break;
    const n = t[0], k = []; let i = 1, pos = n === 'player';
    while (i < t.length) { const f = +t[i]; if (pos) { k.push([f, [+t[i + 1], +t[i + 2], +t[i + 3]]]); i += 4; } else { k.push([f, [+t[i + 1], +t[i + 2], +t[i + 3], +t[i + 4]]]); i += 5; } }
    trilhas[n] = k;
  }
  const m = txt.match(/<balldirection>\s*([-\d.]+)\s*<\/balldirection>/); if (m) extra.bola = +m[1];
  const st = txt.match(/<steps>\s*(\d+)\s*<\/steps>/); if (st) extra.passos = +st[1];
  return { trilhas, extra };
}
const arquivos = []; (function andar(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) andar(p); else if (e.name.endsWith('.anim')) arquivos.push(p); } })(PASTA);
arquivos.sort();
const saida = [];
for (const arq of arquivos) {
  const { trilhas, extra } = ler(arq), rel = path.relative(PASTA, arq).replace(/\\/g, '/').replace(/\.anim$/, '');
  let ult = 0; for (const n in trilhas) ult = Math.max(ult, trilhas[n][trilhas[n].length - 1][0]);
  const dur = ult / 100, nq = Math.max(2, Math.round(dur * FPS) + 1), cat = rel.split('/')[0];
  // virar junto com o simulador: na corrida, domínio e matada o giro sai quadro a quadro; no resto só o do começo
  const giroPorQuadro = cat === 'movement' || cat === 'movement_special' || cat === 'ballcontrol' || cat === 'trap' || cat === 'templates';
  const quadros = []; let yaw0 = null;
  for (let q = 0; q < nq; q++) {
    const f = Math.min(ult, q * 100 / FPS), W = {};
    const local = n => trilhas[n] ? amostra(trilhas[n], f) : [0, 0, 0, 1];
    for (const n of Object.keys(PAI)) { const p = PAI[n]; W[n] = qnorm(p ? qmul(W[p], local(n)) : local(n)); }
    const wb = conv(W.body), fr = qrot(wb, [0, 0, 1]), yaw = Math.atan2(fr[0], fr[2]);
    if (yaw0 === null) yaw0 = yaw;
    const y = giroPorQuadro ? yaw : yaw0, tira = [0, Math.sin(-y / 2), 0, Math.cos(-y / 2)];
    const pl = trilhas.player ? amostra(trilhas.player, f) : [0, 0, Z_PARADO];
    quadros.push({ q: SAI.map(n => qnorm(qmul(tira, conv(W[n])))), dz: pl[2] - Z_PARADO });
  }
  saida.push({ nome: rel, dur, extra, quadros });
}
// empacota: por quadro, 17 juntas x 4 bytes (componente * 127) + altura (int8, centímetros)
const partes = [], indice = [];
let tot = 0;
for (const a of saida) {
  const buf = Buffer.alloc(a.quadros.length * (SAI.length * 4 + 1)); let o = 0;
  for (const qd of a.quadros) { for (const q of qd.q) for (const v of q) buf.writeInt8(Math.max(-127, Math.min(127, Math.round(v * 127))), o++); buf.writeInt8(Math.max(-127, Math.min(127, Math.round(qd.dz * 100))), o++); }
  indice.push([a.nome, +a.dur.toFixed(3), a.quadros.length, tot, a.extra.bola === undefined ? null : +a.extra.bola.toFixed(3)]); partes.push(buf); tot += buf.length;
}
const b64 = Buffer.concat(partes).toString('base64');
const js = `/* Liga HubLab RP: ${saida.length} movimentos convertidos do Gameplay Football / League-Soccer
 * (github.com/zocram4cc/GameplayFootball, original de Bastiaan Konings Schuiling; Apache License 2.0, ver TERCEIROS.md).
 * Gerado por ferramentas/converter-movimentos-gf.mjs: rotação no mundo de ${SAI.length} juntas a ${FPS} quadros por segundo. Não edite à mão. */
(function (raiz) {
  var D = { fps: ${FPS}, juntas: ${JSON.stringify(SAI)},
    indice: ${JSON.stringify(indice)},
    dados: '${b64}' };
  if (typeof module === 'object' && module.exports) module.exports = D;
  if (raiz) raiz.LigaMovimentosGF = D;
})(typeof window !== 'undefined' ? window : null);
`;
fs.writeFileSync(SAIDA, js);
console.log('movimentos', saida.length, 'quadros', saida.reduce((t, a) => t + a.quadros.length, 0), 'bytes', js.length);
