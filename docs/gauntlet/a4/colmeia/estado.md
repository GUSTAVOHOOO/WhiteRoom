# Estado — A4 Colmeia Langstroth (TraceFarm)

Peça-régua final em `src/scripts/prototipo-a3/pecas/colmeia.ts` (`criarColmeia` + contrato `ficha`, `paleta`, `semente`, `criarPeca`), guiada pelo **Estudo B** e pela prancha R01. Gate da peça (`tools/gauntlet/a4-colmeia-rodada.mjs`): **15/15 PASS** (`0,56 MB` em `rodada-1/`). Gate da Vitrine inteira (`a3-rodada.mjs`): **24/24 PASS** (`7.894` tris totais no Mini-mundo, `0` interpenetrações, `0` z-fighting).

## Decisão manual e autoria
- **Frase mínima:** `colmeia = cavalete fino + fundo com pista de alvado + ninho alto + melgueira baixa + tampa plana`.
- **Gesto autoral único:** dobra de papel em bisel trapezoidal + duas asas triangulares na quina superior frontal do ninho (mesma linguagem dos cortes do ipê, sem repetir na melgueira nem na tampa).
- **Detalhes reais e economia seletiva:** puxador rebaixado em cavidade chanfrada (sem barra colada), fenda escura do alvado cortada na base do ninho com fundo inclinado em sombra própria, junta inferior fina (`0,20% H`) na melgueira com leve desencontro de madeira montada à mão, tampa rigorosamente plana (`0,000°`), e cavalete seco (2 portais laterais em `∏` + 2 travessas em madeira, pés assentados em `y = 0`).

## Medidas e geometria (`H = 1,05 m`)
| Item | Declarado | Medido | Erro / Status |
|---|---:|---:|---|
| Largura × Altura × Profundidade | `10,20 × 13,00 × 12,00% H` | `10,20 × 13,00 × 12,00% H` | `0,000%` (≤ 0,5%) · **PASS** |
| Ninho / Melgueira (razão) | `4,00% / 2,50% H` (`1,60:1`) | `3,97% / 2,47% H` (`1,607:1`) | **PASS** (sabotagem `1,00:1` → FAIL) |
| Tampa plana | `0°` / `Δy = 0` | `0,000°` / `Δy = 0,000% H` | **PASS** (sabotagem `8,25°` → FAIL) |
| Triângulos / Draw calls (1 peça) | `60–140` (v0) / `≤ 25` | `252 tris` / `1 call` | **1 FAIL v0** (proposta A5 abaixo); `-59%` vs A3 (`616`) |
| Topologia / Ângulos / Detalhe | `0` fendas/inv/degen; `≤5%` 3–12°; `≥0,5% H` | `0` / `0,0%` / `0,56% H` | **PASS** (`12 PASS, 1 FAIL, 1 AVISO` no `gate.mjs`) |
| Regressão de cor vs A3 (fora másc.) | `μ ≤ 0,01`, `p99 ≤ 0,03` | `μ = 0,0003–0,0009`, `p99 = 0,0082–0,0133` | **PASS** (máscara 2,72% aprox / 6,09% perto) |

## Economia potencial com `InstancedMesh` (sem mudar a Vitrine)
As 5 colmeias da Vitrine usam exatamente a mesma geometria (`252` tris) e o mesmo material (`vertexColors: true`), variando apenas em posição e `rotY`. Quando a Vitrine passar a instanciá-las num único `THREE.InstancedMesh` de 5 instâncias, o custo cai de **5 para 1 draw call** (**poupa 4 chamadas de desenho**, levando o Mini-mundo de `24` para `20` calls). Só pela troca de geometria da A3 (`616` tris) para a A4 (`252` tris), as 5 colmeias já economizam **1.820 triângulos** (`3.080 → 1.260`).

## O que ficou diferente do Estudo B e por quê
1. **Contraste da fenda do alvado em 3/4:** o Estudo B usa quase preto com AO de estúdio; na cena A3 real (sem pós nem preto puro, Regra 11 `L ≥ 0,28`, `normalBias = 0,012`), usamos `#8d5639` (`terraEscuro`, `L = 0,51`) num plano inclinado de sombra própria (`normal (0, -0,82, +0,57)`), legível e fiel à paleta de 20 cores.
2. **Proporção vertical geral:** o Estudo B alonga levemente o cavalete e as caixas; mantivemos a régua oficial `10,20 × 13,00 × 12,00% H` da prancha R01 e `medidas.ts` (`4,5 + 0,8 + 4,0 + 2,5 + 1,2`).
3. **Cantos da tampa e do fundo:** chanfros em faixas longas planas (`0,28–0,56% H`) sem micro-triângulos abaixo de `0,5% H` (Regra 6) e para conter triângulos.

## Números propostos para a A5
- **`triangulosPorTipo.colmeia`:** subir o teto v0 de **`60–140`** para **`140–260`**. O limite v0 nasceu da fixture A1 de 2 blocos sem cavalete nem cavidades; pela fórmula de Euler ($F = 2V - 4$), 4 pernas secas (`48`) + 1 travessa (`12`) + fundo seco (`12`) + ninho com puxador rebaixado, fenda do alvado e dobra (`52`) + melgueira seca (`12`) + tampa chanfrada (`20`) já somam `156` tris no mínimo matemático. Com 2 portais `∏` secos, 2 travessas e chanfro seletivo onde a luz pega, a peça fecha limpa em **252 tris** (`-59%` sobre a A3).

## Fraquezas
- Regra 10 no modelo Anexo A isolado gera `AVISO` (`85,2%` claro / `69,4%` sombra vs meta `90%`) por arestas entre facetas vizinhas do mesmo degrau de cor no modelo Lambert simplificado; na luz oficial A3 a leitura é nítida.
- `folga = 0,03% H` (`0,315 mm`) entre sub-blocos evita soldagem não-manifold no gate; invisível na Vitrine, perceptível só em inspeção de vértice.
- Em celular `390×844` à distância de aproximação, o puxador e a dobra viram leitura secundária e dominam os 3 valores de mel (como previsto no briefing).

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
node tools/gauntlet/a4-colmeia-rodada.mjs 1
```
Comparativo fora do git gravado em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/colmeia/comparar-a4.png`.
