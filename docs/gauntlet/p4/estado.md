# Estado — Protótipo P4 (carga com quatro Mini-mundos densos)

Data: 2026-11-24 · Rodada 2 · Branch: `GUSTAVOHOOO/galeria-p4-carga` · Protótipo **descartável** (não mergear).
**Aviso essencial:** os FPS medidos neste computador **não valem como resposta**. A resposta sobre o teto de **20 mil triângulos e 25 chamadas por Mini-mundo** (30 fps no Redmi Note 9S, 60 fps no iPhone 13) só sai ao rodar `/prototipo-p4/teste/` nos celulares reais via túnel do orquestrador.

## O que foi construído e corrigido na rodada 2
- `/prototipo-p4/`: Quarto real de produção (`src/scripts/palco/` e `src/scripts/quarto/` intactos) com 4 Vitrines na composição C (TraceFarm, PDE, Clipes, SETAC²), vidro de 5 painéis sem `transmission`, sombra real e 4 Mini-mundos falsos densos, facetados e determinísticos (terreno, 2 massas grandes, 2 `InstancedMesh`, malhas médias e 1 Objeto-símbolo).
- `/prototipo-p4/teste/`: página do dono (letra grande, botão **Começar**, aviso de não mexer no celular, duração ~1 min 45 s a ~2 min 45 s, sempre ≤ 3 min):
  1. **Aquecimento global sem nota ("Aquecendo"):** exercita todas as variantes (sem sombra, 2048, 4096, com/sem vidro, só Quarto, mundos, dpr 1/2/3) e espera 3 janelas seguidas de 0,5 s com variação ≤ 10% (teto 12 s) antes de medir.
  2. **Escada de 19 degraus (5 bases + 14 fatores):** a base (20k tris · 25 chamadas · vidro · 4096 4-MSM · dpr 2) é medida no início (já quente), a cada 4 degraus e no fim (`Base 1` a `Base 5`).
  3. **Interpolação e mediana:** cada fator é comparado à **interpolação linear das duas bases vizinhas**; o veredito usa a **mediana das 5 bases**; **calor** compara `Base 5` contra `Base 1` quente.
  4. **Estabilidade explícita:** exibe a dispersão das 5 bases; se passar de **15%**, o cartão e o PNG ficam **amarelos ("Medida instável")** em vez de verde ou vermelho.
  5. **Coerência e WhatsApp:** teto estritamente monotônico (com aviso se houver inversão, e texto natural `"nem com 5 mil chegou a 60 fps"`); texto copiável em linhas curtas (≤ 67 caracteres) com os números crus das 5 bases e 14 degraus.

## O que cada número garante e o que não garante
| Medida | O que garante | O que NÃO garante |
|---|---|---|
| **rAF (média, p95, pior, >50 ms)** | Fluidez entregue à tela e engasgos reais de GC/compositor. | Margem acima do vsync (4 ms e 15 ms parecem ambos 60 fps em tela de 60 Hz). |
| **Folga anti-vsync (`N` desenhos até >33,3 ms + confirmação 2 quadros + `fenceSync`/`readPixels 1px`, mediana de 5)** | Custo real CPU+GPU sem trava de vsync e peso relativo de cada fator contra as bases vizinhas. | Não mede o compositor do SO; `readPixels 1px` adiciona dreno fixo (~1–3 ms) mais sensível quando `N` é baixo. |
| **`EXT_disjoint_timer_query_webgl2`** | Tempo exclusivo de GPU quando o driver expõe a extensão. | Indisponível no Safari/iOS (iPhone 13) e em parte dos Androids; amostras disjoint são descartadas. |
| **5 bases intercaladas + calor (`B5` vs `B1` quente)** | Detecta carga externa/instabilidade (>15% → amarelo) e queda térmica em ~2–3 min sem viés de partida fria. | Não captura estrangulamento térmico prolongado (>10 min) nem bateria fraca/modo economia. |

### Três maiores fraquezas da medida
1. **Material único nos Mini-mundos sintéticos:** 1 `MeshStandardMaterial` com `vertexColors` (sem trocas de textura/programa de planos vetoriais da arte final).
2. **`frustumCulled = false` em retrato (390×844):** força 100% das chamadas e vértices das 4 Vitrines, mas o overdraw cheio de fragmentos das 2 Vitrines laterais só aparece na câmera andando.
3. **Dreno de `readPixels 1px` + ausência de timer GPU no iOS:** quando `N = 1` ou `2`, a sincronia adiciona ~1–3 ms fixos ao `ms/cena`.

## Resultado do gate (`tools/gauntlet/p4-rodada.mjs 2`, porta 4412, build de produção)
| Verificação | Resultado | Evidência (rodada 2) |
|---|---|---|
| `astro check` e `astro build` | **PASS** | 0 erros |
| `renderer.info` (erro ≤ 2%) nos 13 cenários | **PASS** | 13/13 com **0,000%** de erro |
| Determinismo (2 execuções, buffers idênticos) | **PASS** | 20k (`531c0f8563b8ec95`) e 40k (`395202ec797f496e`) idênticos |
| Troca real de sombra (4096 MSM / 2048 / sem) | **PASS** | `mapWidth` 4096→2048→0, `uUsarMomentos` 1→0, diff **47,81%** |
| 3 execuções seguidas 390×844 dpr 2,75 CPU 4× | **PASS** | `111,2 s` / `108,5 s` / `104,4 s`; dispersões **54,8% / 63,3% / 49,0%** (máquina compartilhada com outros workers); todas deram **mesmo veredito `instavel`** em amarelo, erro 0%, memória estável, linhas ≤ 67 chars |
| Recuperação em segundo plano | **PASS** | Recomeçou o degrau (2 reinícios) e concluiu 19/19 |
| Console e contexto WebGL | **PASS** | 0 erros de console, 0 pageErrors, 0 perdas |
| Sabotagem: triângulos não desenhados | **PASS** (gate **FAIL**) | Erro **46,78%** → reprovou |
| Sabotagem: sombra não trocada | **PASS** (gate **FAIL**) | `mapWidth=4096`, diff **0,00%** → reprovou |
| Sabotagem: pular aquecimento (`B1` vs mediana) | **PASS** (gate **FAIL**) | `B1=180,1 ms` vs mediana `13,03 ms` (desvio **+1282,2%**) → reprovou |
| Artefatos em `docs/gauntlet/p4/rodada-2/` | **PASS** | **1,13 MB** (≤ 4 MB), prints em 390×844 e 1440×900 |
