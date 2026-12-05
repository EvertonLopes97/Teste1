# O que veio de projetos abertos (e com qual licença)

Tudo aqui pode ser usado em projeto comercial. Nada foi pago.

| Parte da liga | De onde veio | Licença | Como entrou |
|---|---|---|---|
| Bonecos dos jogadores (corpo, esqueleto e animações parado, andando, correndo, pulo, cabeceio, palmas) | "Animated Men" de Quaternius, convertido pra GLB em github.com/bstrauss23/quaternius-models | CC0 1.0 (domínio público) | Arquivo `modelos/boneco-quaternius.js` (GLB embutido). Licença original em `modelos/LICENCA-QUATERNIUS.txt`. |
| Jeito de correr: faixas de velocidade (parado, conduzindo 3,5 m/s, correndo 5 m/s, pique 8 m/s), aceleração e freada limitadas, curva que abre em velocidade | League-Soccer / GameplayFootball (github.com/zocram4cc/GameplayFootball, baseado em github.com/BazkieBumpercar/GameplayFootball) | Apache-2.0 | Só os números e a ideia, reescritos em JavaScript na função `mover` do `sim.js`. Nenhum código C++ foi copiado. |
| Carregar o modelo 3D e clonar esqueleto | three.js (GLTFLoader e SkeletonUtils) | MIT | Carregado do CDN, como o resto do three.js. |
| Quando chutar: só com chance de gol mínima (xG 0,14), senão conduz ou toca | League-Soccer, `gameplaytuning.hpp` (kMinShotXg) | Apache-2.0 | Só a ideia e o número; a fórmula do xG é nossa, em `sim.js` (`xgDe`). |
| Goleiro: segura o que chega a 1,25 m dele, o resto ele espalma pra fora do gol e vai buscar | League-Soccer, `gameplaytuning.hpp` (kKeeperStandingReach_m, KeeperTouchAwayFromOwnGoal) | Apache-2.0 | Ideia e número reescritos em `sim.js` (`checarChute`). |
| Treino com pontos por rodada, coletivo e com foco por posição, peneira na base | League-Soccer, `menu/career/career_training.cpp` | Apache-2.0 | Ideia reescrita em `liga.js` (`treinar`, `peneira`), com nossos números e o limite do potencial. |
| Proposta com negociação (cada melhora baixa o pedido 5%, até 15%) e comissão do empresário (5%, mínimo 25 mil) | League-Soccer, `menu/career/career_transfers.cpp` | Apache-2.0 | Reescrito em `liga.js` (`fazerProposta`, `melhorarProposta`). |
| Metas da diretoria conforme o tamanho do clube | League-Soccer, `menu/career/career_board.cpp` | Apache-2.0 | Reescrito em `liga.js` (`metas`). |
| Cartas de habilidade (43), cartas de comportamento (7), estilos de jogo (21), quem ganha cada carta pela posição e pelo atributo, as fintas (finta de chute, giro de Cruyff, chapéu, pedalada, caneta, toque duplo, ginga, rabona, roleta, corte cruzado, pisada), quando a finta sai (marcador na frente entre 1 e 4,5 m, 12% ou 35% pro Driblador), quando ela dá errado (0,4 + 0,55 x controle²) e o toque torto de quando dá errado, e o que cada carta muda (vontade de chutar, alcance do chute, vontade de driblar, escapar do marcador, velocidade conduzindo, tipo de passe, marcação, interceptação) | League-Soccer, `src/data/playerskills.cpp` e `src/data/playingstyles.cpp` (commit efd50d9) | Apache-2.0 | Portado pra JavaScript em `habilidades.js`, com nomes em português e os 6 atributos da liga no lugar dos do motor; usado em `sim.js` (`iniciarDrible`, `fintaErrada`, `decidirComBola`). O "Elástico" como finta é nosso (lá só existe a carta). Licença do original: Apache License 2.0, cópia em apache.org/licenses/LICENSE-2.0. |

Projetos olhados e NÃO usados: repositórios "soccer-unity" (sem licença, não pode usar), FootballEngine (GPL, só referência),
open-soccer, NeoStriker, ProEvoSoccerUnity (sem licença).
