# O que veio de projetos abertos (e com qual licença)

Tudo aqui pode ser usado em projeto comercial. Nada foi pago.

| Parte da liga | De onde veio | Licença | Como entrou |
|---|---|---|---|
| Bonecos dos jogadores (corpo, esqueleto e animações parado, andando, correndo, pulo, cabeceio, palmas) | "Animated Men" de Quaternius, convertido pra GLB em github.com/bstrauss23/quaternius-models | CC0 1.0 (domínio público) | Arquivo `modelos/boneco-quaternius.js` (GLB embutido). Licença original em `modelos/LICENCA-QUATERNIUS.txt`. |
| Jeito de correr: faixas de velocidade (parado, conduzindo 3,5 m/s, correndo 5 m/s, pique 8 m/s), aceleração e freada limitadas, curva que abre em velocidade | League-Soccer / GameplayFootball (github.com/zocram4cc/GameplayFootball, baseado em github.com/BazkieBumpercar/GameplayFootball) | Apache-2.0 | Só os números e a ideia, reescritos em JavaScript na função `mover` do `sim.js`. Nenhum código C++ foi copiado. |
| Carregar o modelo 3D e clonar esqueleto | three.js (GLTFLoader e SkeletonUtils) | MIT | Carregado do CDN, como o resto do three.js. |

Projetos olhados e NÃO usados: repositórios "soccer-unity" (sem licença, não pode usar), FootballEngine (GPL, só referência),
open-soccer, NeoStriker, ProEvoSoccerUnity (sem licença).
