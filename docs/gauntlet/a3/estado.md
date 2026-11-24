# Estado — Protótipo A3 (Vitrine da TraceFarm)

Protótipo navegável de composição em Three.js (`src/pages/prototipo-a3.astro` + `src/scripts/prototipo-a3/`), modularizado peça por peça para substituição direta na A4. Gate `rodada-1`: **18/18 PASS** (`8.504` triângulos, `18` chamadas de desenho no Mini-mundo + Passaporte, `1,31 MB` totais).

## Decisões e recomendações para o dono
- **Base (`baixa` vs `alta`):** **Recomendo `base=baixa` (12% H, direto no piso)** — ou um pedestal bem menor (≤ 0,35 m) caso a P1 exija elevação. Com `base=alta` (+0,70 m), o bloco do pedestal domina ~40% da silhueta no Quarto e sobe o terreno quase à altura dos olhos (1,60 m), achatando a leitura da trilha em S e dos 3 patamares.
- **Aproximação (`aproximacao` vs `perto`):** **Recomendo `aproximacao` como pouso padrão** (Vitrine + base + Passaporte inteiros com margem confortável de ~6–9%, respondendo em 3 s que o mel tem um caminho e o Passaporte conta esse caminho) **com transição opcional para `perto`** (`H = 621,7 px`, 69,1% da tela) ao rolar/clicar no Mini-mundo, onde arrastar para cima traz o Passaporte de volta ao quadro.
- **Giro horizontal (`0°` / `12°` / `20°`):** **Recomendo `12°`.** Em `0°` os cortes laterais e a profundidade da Casa do Mel ficam planos; em `20°` a aresta frontal direita do vidro cruza a fachada do abrigo; em `12°` os 4 estratos dobram a esquina, a trilha em S fica 96,91% visível e o Passaporte exibe lombada, capa e folha `#FFE100` juntos.
- **Quarto (3,7 m vs 6,6 m) e tamanho mínimo na tela:** A **3,7 m** (`H = 192 px`, Passaporte `56×75 px`), o Objeto-símbolo e as 3 massas leem com clareza. A **6,6 m** (`H = 110 px`, Passaporte `31×42 px`), as 3 massas ainda se separam por cor, mas colmeias (~14 px) e assinatura da capa perdem identidade. **Tamanho mínimo recomendado na tela: `H ≥ 165 px`** (manter distância ≤ 4,5 m com `H = 1,05 m`, ou escalar a Vitrine para `H ≈ 1,55–1,60 m` na sala de 6,6 m).
- **Luz e vidro:** Iluminação física calibrada para `NoToneMapping` (`DirectionalLight 2,05` em `0,55; 0,78; 0,30`, `HemisphereLight 1,22` com sombra azulada `#6883a3`, `PointLight 0,11` só na janela), mantendo fidelidade à paleta sem estourar branco. Vidro sem `transmission`, painéis com `opacity 0,045/0,095`, `depthWrite: false`, 12 arestas sólidas finas e `ShadowMaterial` no tampo para sombra real do Passaporte.

## Medidas finais (`H = 1,05 m`)
| Item | Meta (% H) | Medido (% H) | Obs. |
|---|---:|---:|---|
| Vidro (L × A × P) | 110 × 100 × 85 | 110,55 × 100,00 × 85,55 | Inclui espessura das arestas (`0,55% H`) |
| Base compacta / Pedestal alta | 12% H / +0,70 m | 12,00% H / +0,70 m | Plaqueta simples centralizada |
| Patamares (P1 / P2 / P3) | 16 / 26 / 38 | 16,00 / 26,00 / 38,00 | Folga de 2% H até o vidro; 4 estratos horizontais |
| Colmeia Langstroth (régua, ×5) | 13,00 | 13,00 | 4,5 + 0,8 + 4,0 + 2,5 + 1,2% H, tampa plana |
| Casa do Mel (abrigo) | 26,00 | 26,00 | 32 × 24% H, beiral 3% H, fresta ventilada |
| Ipê-amarelo (árvore) | 58,00 | 58,00 | Copa 44% H, tronco bifurcado 30% H |
| Pedra grande / Degrau | 8,00 / 3,00 | 8,00 / 3,00 | Assentados no solo (erro 0,0 mm) |
| Passaporte / Vão livre | 34 × 24 × 4,5 / 8,00 | 34,00 × 24,00 × 4,50 / 8,00 | Sombra real no tampo; ciclo 6,4 s (`0,8% H`) |

## O que mudou em relação ao esquema (`tracefarm-esquema.svg`) e por quê
1. **Curva P1→P2 trazida até a borda frontal direita (`x = +0,27 H`):** na planta do esquema o corte frontal inteiro ficava no Patamar 1, divergindo da elevação. Trazer o degrau para a frente-direita harmonizou planta, elevação e a referência 04, expondo os 4 estratos horizontais também na frente.
2. **Espaçamento do arco de 5 colmeias e pedras de apoio:** no esquema, C1 e C2 tinham distância insuficiente entre centros (~0,12 H). Afastamos os centros (`≥ 0,21 H`) e reposicionamos as 2 pedras de apoio para zerar colisões e liberar 96,91% da trilha em S na aproximação.
3. **Recuo do tronco do Ipê e orientação do Passaporte:** tronco movido para `(-0,34 H, -0,16 H)` no Patamar 2 para que a copa larga (`44% H`) respeite a folga do vidro `-X` (topo em `84% H`, 16% H abaixo da tampa). Passaporte girado levemente ao sol (`rotY +8°`, `rotX -6,3°`, `rotZ -6,3°`) para iluminar o verde-mata `#27553b`, mostrar o miolo creme + folha `#FFE100` e projetar sombra cheia no tampo.
4. **Janela da Casa do Mel em 3 folhas:** acrescentados 2 montantes finos de madeira sobre o plano `#FFF4D2` para evitar aparência de tela luminosa e reforçar a arquitetura rural (R03).

## Maiores fraquezas visuais (para atacar na A4)
1. **Flores do ipê ainda leem como almofadas pousadas:** em close (`para-codex/arvore-cor.png`), os 8 blocos `#FFE100` ficam separados demais da silhueta da copa; na A4 devem fundir-se em cachos orgânicos integrados aos planos da copa.
2. **Leitura a 6,6 m no limite:** com `H = 1,05 m`, a 6,6 m (`110 px`) o Passaporte (`31×42 px`) e as colmeias (~14 px) perdem detalhe; a P1 precisa decidir se aproxima a câmera ou escala a Vitrine.
3. **Selo botânico e assinatura do Passaporte em relevo segmentado:** o anel de 18 segmentos e os 4 brotos cumprem o papel de protótipo de volume, mas mostram emendas em 1536×1536; na A4 devem migrar para plano vetorial fiel à capa original.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
npx astro dev --port 4407 --host 127.0.0.1
# Abrir http://127.0.0.1:4407/prototipo-a3 (params: ?cam=quarto37|quarto66|aproximacao|perto, ?cor=cinza|v0, ?base=baixa|alta, ?giro=0|12|20, ?limpo=1)
node tools/gauntlet/a3-rodada.mjs 1
```
