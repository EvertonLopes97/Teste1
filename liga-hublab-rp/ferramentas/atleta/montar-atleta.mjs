// Monta modelos/atleta.glb a partir dos pacotes CC0 da Quaternius (Universal Base Characters + Universal Animation Library 1 e 2).
// Uso (no PC de desenvolvimento, com Node 20): npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions sharp
// depois rode: node ferramentas/atleta/montar-atleta.mjs <pasta-dos-pacotes> <saida.glb>
// Em seguida converta o .glb em base64 dentro de modelos/atleta.js (window.LIGA_ATLETA_GLB = "...").
// monta modelos/atleta.glb: corpo atlético (Quaternius UBC, CC0) + olhos + sobrancelha + cabelos + barba + animações (UAL 1 e 2, CC0)
import { NodeIO, Document } from '@gltf-transform/core';
import { mergeDocuments, prune, dedup, resample, unpartition } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'fs';
const io = new NodeIO();
const U = (process.argv[2] || './pacotes-quaternius').replace(/\/?$/, '/'); // pasta com base/, hair/ e anim/ (UAL1/UAL2 *_Standard.glb)
const SAIDA = process.argv[3] || 'atleta.glb';
const base = await io.read(U + 'base/Superhero_Male_FullBody.gltf');
const R = base.getRoot();
const skin = R.listSkins()[0];
const juntas = Object.fromEntries(skin.listJoints().map(j => [j.getName(), j]));
const armature = R.listScenes()[0].listChildren().find(n => n.getName() === 'Armature');
// limpa atributos que não usamos
for (const m of R.listMeshes()) for (const p of m.listPrimitives()) for (const s of ['TEXCOORD_1','TEXCOORD_2','TEXCOORD_3','COLOR_0','COLOR_1']) { const a = p.getAttribute(s); if (a) p.setAttribute(s, null); }
// nomes fixos
for (const n of armature.listChildren()) { const m = n.getMesh(); if (!m) continue; const nome = m.getName().startsWith('Sphere') ? 'Corpo' : m.getName() === 'Face' ? 'Sobrancelha' : 'Olhos'; n.setName(nome); m.setName(nome); }
// cabelos e barba: viram malhas comuns (sem esqueleto) num grupo "Cabelos", na posição de origem; o jogo prende no osso da cabeça
const grupo = base.createNode('Cabelos'); armature.addChild(grupo);
const mHair = R.listMaterials().find(m => m.getName() === 'MI_Hair_1');
for (const [arq, nome] of [['Hair_Buzzed','Raspado'],['Hair_SimpleParted','Social'],['Hair_Long','Longo'],['Hair_Beard','Barba']]) {
  const d = await io.read(U + 'hair/' + arq + '.gltf');
  const src = d.getRoot().listMeshes()[0].listPrimitives()[0];
  const prim = base.createPrimitive();
  for (const s of ['POSITION','NORMAL','TEXCOORD_0']) { const a = src.getAttribute(s); const b = base.createAccessor().setType(a.getType()).setArray(a.getArray().slice()); prim.setAttribute(s, b); }
  const ix = src.getIndices(); prim.setIndices(base.createAccessor().setType('SCALAR').setArray(ix.getArray().slice()));
  prim.setMaterial(mHair);
  const mesh = base.createMesh(nome).addPrimitive(prim);
  grupo.addChild(base.createNode(nome).setMesh(mesh));
}
// animações
const QUERO = { UAL1: { Idle_Loop:'Parado', Walk_Loop:'Andando', Jog_Fwd_Loop:'Trote', Sprint_Loop:'Pique', Jump_Start:'PuloInicio', Jump_Loop:'PuloAr', Jump_Land:'PuloFim',
                        Dance_Loop:'Danca', Idle_Talking_Loop:'Falando', Hit_Chest:'Trombada', Roll:'Rolamento', Death01:'Queda', Crouch_Idle_Loop:'Agachado' },
                UAL2: { Idle_FoldArms_Loop:'BracosCruzados', Slide_Start:'CarrinhoInicio', Slide_Loop:'Carrinho', Slide_Exit:'CarrinhoFim', Hit_Knockback:'Derrubado',
                        LayToIdle:'Levantando', OverhandThrow:'Arremesso', Yes:'Sim', Idle_No_Loop:'Reclamando', NinjaJump_Start:'Impulso' } };
for (const [arq, lista] of Object.entries(QUERO)) {
  const d = await io.read(U + 'anim/' + arq + '_Standard.glb');
  for (const a of d.getRoot().listAnimations()) {
    const novo = lista[a.getName()]; if (!novo) continue;
    const an = base.createAnimation(novo);
    for (const c of a.listChannels()) {
      const alvo = juntas[c.getTargetNode().getName()]; if (!alvo) continue;
      const path = c.getTargetPath();
      if (path === 'scale') continue;
      if (path === 'translation' && !['pelvis','root'].includes(alvo.getName())) continue;
      const sa = c.getSampler();
      const inp = base.createAccessor().setType('SCALAR').setArray(sa.getInput().getArray().slice());
      const arr = sa.getOutput().getArray().slice();
      if (path === 'translation' && alvo.getName() === 'pelvis') for (let i = 0; i < arr.length; i++) arr[i] *= 0.9491 / 0.9167; // pernas do atleta são mais longas que as do manequim
      const out = base.createAccessor().setType(sa.getOutput().getType()).setArray(arr);
      const s2 = base.createAnimationSampler().setInput(inp).setOutput(out).setInterpolation(sa.getInterpolation());
      an.addSampler(s2).addChannel(base.createAnimationChannel().setTargetNode(alvo).setTargetPath(path).setSampler(s2));
    }
  }
}
// texturas: pele vira "mapa de detalhe" (a cor de pele vem do jogo), normal e cabelo menores
async function trocar(nome, fn) { const t = R.listTextures().find(t => t.getURI().includes(nome)); if (!t) throw new Error('sem ' + nome); const buf = await fn(t.getImage()); t.setImage(buf.data).setMimeType(buf.mime).setURI(nome + (buf.mime === 'image/png' ? '.png' : '.jpg')); return t; }
// detalhe da pele: textura clara dividida pela cor média da pele, guardada a 80%
const claro = sharp(U + 'base/T_Superhero_Male_Ligh.png').resize(1024).removeAlpha();
const { data, info } = await claro.raw().toBuffer({ resolveWithObject: true });
let sr=0,sg=0,sb=0,cn=0;
for (let i=0;i<data.length;i+=3){ const r=data[i],g=data[i+1],b=data[i+2]; if (r > g + 18 && r > 90) { sr+=r; sg+=g; sb+=b; cn++; } }
const med=[sr/cn,sg/cn,sb/cn]; console.log('pele média', med.map(Math.round));
const det = Buffer.alloc(data.length);
for (let i=0;i<data.length;i+=3) for (let k=0;k<3;k++) det[i+k] = Math.min(255, Math.round(data[i+k] / med[k] * 0.8 * 255));
const detJpg = await sharp(det, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 82 }).toBuffer();
const mBody = R.listMaterials().find(m => m.getName() === 'MI_Superhero_Male');
mBody.getBaseColorTexture().setImage(detJpg).setMimeType('image/jpeg').setURI('pele_detalhe.jpg');
mBody.getNormalTexture().setImage(await sharp(U + 'base/T_Superhero_Male_Normal.png').resize(1024).removeAlpha().jpeg({ quality: 86 }).toBuffer()).setMimeType('image/jpeg').setURI('pele_normal.jpg');
const rough = mBody.getMetallicRoughnessTexture(); if (rough) mBody.setMetallicRoughnessTexture(null);
mBody.setRoughnessFactor(0.6).setMetallicFactor(0).setName('Corpo');
// cabelo: tons de cinza (o jogo pinta)
mHair.getBaseColorTexture().setImage(await sharp(U + 'base/T_Hair_1_BaseColor.png').resize(512).grayscale().linear(1.35, 0).jpeg({ quality: 80 }).toBuffer()).setMimeType('image/jpeg').setURI('cabelo.jpg');
if (mHair.getNormalTexture()) mHair.setNormalTexture(null);
if (mHair.getMetallicRoughnessTexture()) mHair.setMetallicRoughnessTexture(null);
mHair.setName('Cabelo');
const mEyes = R.listMaterials().find(m => m.getName() === 'MI_Eyes');
if (mEyes.getNormalTexture()) mEyes.setNormalTexture(null);
mEyes.getBaseColorTexture().setImage(await sharp(U + 'base/T_Eye_Brown.png').resize(128).png().toBuffer()).setMimeType('image/png').setURI('olhos.png');
mEyes.setName('Olhos');
base.getRoot().getAsset().copyright = 'Universal Base Characters e Universal Animation Library 1 e 2, por Quaternius (quaternius.com). Licença CC0 1.0. Montado pela Liga HubLab RP.';
await base.transform(resample({ tolerance: 0.0008 }), prune(), dedup(), unpartition());
await io.write(SAIDA, base);
console.log('tamanho', fs.statSync(SAIDA).size, 'anims', R.listAnimations().map(a=>a.getName()).join(','));
