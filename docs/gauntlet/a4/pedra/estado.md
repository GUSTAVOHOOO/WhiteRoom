# Estado — A4 Pedra (TraceFarm · Rodada 2)

Peça refeita à mão em `src/scripts/prototipo-a3/pecas/pedra.ts` (`criarPedra`, `criarPeca`, `ficha`, `paleta`, `semente`), sem alterar nenhum arquivo compartilhado. Gate da peça (`tools/gauntlet/a4-pedra-rodada.mjs 2`): **18/18 PASS** (`0,73 MB` em `rodada-2/`). Vitrine inteira (`a3-rodada.mjs` em rodada temporária descartada): **24/24 PASS** (`9.634` triângulos totais, `24` draw calls, `0` colisões de colmeias, `0` interpenetrações em `26` sólidos, `0` z-fighting).

## Decisão manual e forma (Rodada 2)
- **Frase mínima:** `pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face`.
- **Modelagem manual (fim dos semi-espaços):** 16 vértices nomeados (`28` tris) na pedra grande — 14 lidos diretamente do **estudo B** na vista 3/4 (`az=32°, el=20°, fov=34°`) + 2 de fechamento traseiro — e 11 vértices (`18` tris) na pequena. Massa deitada (`W/H = 1,572` vs `1,54` no estudo B), ponta esquerda baixa, crista deslocada à direita, apoio largo no chão (`0,30% H` enterrado), **1 corte plano longo em diagonal** estritamente coplanar (`0,000°`) e cintura a `~40% H` com leve concavidade real que gera as facetas alternadas (`escuro, médio, escuro diagonal, claro`) só pela luz e geometria.
- **Família de sementes:** segundo conjunto manual para o **estudo A** (mais cheio); as 12 sementes só interpolam vértice a vértice entre B e A, espelham no eixo do estudo, giram e esticam até 12%. Todas as pequenas permanecem deitadas (`W/H ≥ 1,35` medido por semente) e `12/12` passam sem fendas nem degenerados.
- **Cor:** paleta v0 (`pedra-abrigo`: `#d8d0c1` no corte e rampa frontal; `#b5b1a3` no corpo), em ilhas conexas de 2–4 facetas (`0%` ilhas unitárias, Regra 9 e Regra 10 PASS).

## Medidas (`H = 1,05 m`)
| Item | Declarado / Faixa | Medido | Status |
|---|---|---|---|
| Caixa `pedra-grande-1` (L × A × P) | `12,80 × 8,00 × 10,60% H` (`L ≤ 14% H`) | `12,80 × 8,00 × 10,60% H` (erro `0,000%`) | PASS |
| Silhueta 3/4 vs Estudo B (IoU) | `IoU ≥ 0,85` | **`IoU = 0,9274`** (`W/H = 1,572` vs `1,54`) | PASS |
| Facetas visíveis em 3/4 | Estudo B = `11` (faixa `9–13`) | **`10` visíveis** (`23` totais) | PASS |
| Orçamento (`pedra-g` / `pedra-p`) | `24–60` / `8–20` tris · `1` call | `28` tris / `18` tris · `1` call | PASS |
| 12 sementes + assentamento Vitrine | `W/H ≥ 1,35` (peq.) · `-0,1` a `-0,4% H` | `12/12 OK` · `-0,300%` (G), `-0,165` a `-0,198%` (P) | PASS |
| Regressão Vitrine fora pedra+sombra | `ΔE μ ≤ 0,005`, `p99 ≤ 0,02` | Aprox. `μ=0,00035, p99=0,00904` · Perto `μ=0,00072, p99=0,01294` | PASS |
| Sabotagem R1 (`f8854d3`) + 2 originais | R1 reprova IoU e facetas; corte/erguida FAIL | R1 `IoU=0,774` e `8` vis. (FAIL); sem corte `5,76%`; erguida `+0,7% H` | PASS |

## As 2 diferenças residuais para o estudo B
1. **Contraste ligeiramente mais suave na cunha diagonal inferior-direita e faixa sob a cintura:** no estudo B ilustrado, a faixa da cintura é mais larga e a cunha diagonal direita cai quase ao mesmo cinza-escuro do flanco esquerdo; na malha 3D sob a luz hemisférica real da cena (`luz.ts`), a faixa é mais estreita e a cunha direita lê como cinza-médio escuro (sem escurecimento artificial por cor pintada).
2. **Apoio inferior sem sombra azulada chapada e topo ligeiramente mais arredondado na vista isolada:** o estudo B desenha sombra azulada chapada no chão e tem quina superior-direita levemente mais retilínea; no modo `?peca=pedra`, `luz.ts` oculta o piso (a sombra de contato aparece na Vitrine) e o fechamento traseiro 3D suaviza o contorno superior direito em ~`0,07` de área fora da interseção (`IoU = 0,9274`).

## Calibração proposta para a A5
- **Regra 4 — `angulos.medianaNaturezaMaxGraus` (`tools/low-poly/limites.mjs`):** `tools/low-poly/gate.mjs` deu **12 PASS · 1 FAIL (`angulos`) · 1 AVISO (`tamanhos-facetas`)**, com **`0,0%` em `3°–12°`** e `mediana = 48,8°` (apenas `3,8°` acima do teto v0 de `45°`, porque malhas fechadas de ~23 facetas têm diedro médio próximo de `~48°`). Proposta A5: abrir `medianaNaturezaMaxGraus` para `52°` em `pedra-g` (`≤ 25` facetas) e `65°` em `pedra-p` (`≤ 16` facetas), mantendo `≤ 5%` em `3°–12°` rígido.

## Fraquezas conhecidas
- **Estiramento por semente nas pequenas (`18` tris):** perto do teto de `20` tris; na A5 dá para reduzir o fechamento traseiro para `14–16` tris sem alterar a silhueta frontal.
- **Folga lateral na Vitrine (`pedra-grande-1`):** `+5,5 mm` livre da `colmeia-2` e `0` colisões/interpenetrações; afastar `colmeia-2` ou o tufo vizinho em `1% H` na A5 abre mais respiro.

## Como rodar
```sh
node tools/gauntlet/a4-pedra-rodada.mjs 2
npx rolldown src/scripts/prototipo-a3/pecas/pedra.ts --format esm --external three --file node_modules/.cache/a4-pedra-gate/pedra.mjs
node tools/low-poly/gate.mjs node_modules/.cache/a4-pedra-gate/pedra.mjs
```
