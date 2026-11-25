# Estado — Protótipo P4 (carga com quatro Mini-mundos densos)

Data: 2026-11-24 · Branch: `GUSTAVOHOOO/galeria-p4-carga` · Protótipo **descartável** (não mergear).
**Aviso essencial:** os FPS medidos neste computador **não valem como resposta**. A resposta sobre o teto de **20 mil triângulos e 25 chamadas por Mini-mundo** (30 fps no Redmi Note 9S, 60 fps no iPhone 13) só sai ao rodar `/prototipo-p4/teste/` nos celulares reais via túnel do orquestrador.

## O que foi construído
- `/prototipo-p4/`: Quarto real de produção (`src/scripts/palco/` e `src/scripts/quarto/` intactos) com 4 Vitrines na composição C (TraceFarm, PDE, Clipes, SETAC²), vidro de 5 painéis sem `transmission`, sombra real e 4 Mini-mundos falsos densos, facetados e determinísticos (terreno, 2 massas grandes, 2 `InstancedMesh`, malhas médias e 1 Objeto-símbolo), com triângulos e chamadas ajustáveis por parâmetro.
- `/prototipo-p4/teste/`: página do dono (letra grande, botão **Começar**, aviso de não mexer no celular, ~2 min 15 s a ~2 min 35 s). Escada automática de **16 degraus**, 1 fator por vez sobre a base (20k tris · 25 chamadas · vidro · sombra 4096 4-MSM · dpr 2 · pose parada · animação parada): só o Quarto; 5k/10k/20k/40k tris; 10/25/50 chamadas; vidro sim/não; sombra 4096 4-MSM, 2048 sem momentos e sem sombra; dpr 1/1,5/2/3; câmera andando (aproximação); 1 Mini-mundo ativo e 3 pausados; repetição do 1º degrau no fim (calor).
- Resultado em português com linhas verde/vermelho, ranking **"O que pesou mais"**, perda por calor, GPU, memória, perdas de contexto, botão **Copiar resultado**, cartão PNG pronto para print e reinício automático do degrau se a aba for para segundo plano.

## O que cada número garante e o que não garante
| Medida | O que garante | O que NÃO garante |
|---|---|---|
| **rAF (média, p95, pior, >50 ms)** | Fluidez real entregue à tela, engasgos de GC/compositor e quedas abaixo da taxa da tela. | Margem acima do vsync: 4 ms e 15 ms parecem ambos 60 fps numa tela de 60 Hz. |
| **Folga anti-vsync (`N` desenhos até >33,3 ms + `fenceSync`/`readPixels 1px`)** | Custo real de submissão+rasterização CPU/GPU sem trava de vsync, revelando folga para 30 e 60 fps e o peso relativo de cada fator. | Não mede o compositor do navegador/SO, mistura CPU+GPU, e `readPixels` impõe um custo fixo de dreno de pipeline (maior quando `N` é pequeno, 1–2). |
| **`EXT_disjoint_timer_query_webgl2`** | Tempo exclusivo de GPU por quadro quando o driver expõe a extensão (sem custo de `readPixels`). | Indisponível no Safari/iOS (iPhone 13) e em parte dos drivers Android; amostras com `GPU_DISJOINT_EXT` são descartadas. |
| **Repetição do 1º degrau no fim** | Detecta queda térmica após ~2,5 min de carga contínua no aparelho. | Não captura estrangulamento térmico prolongado (>10 min) nem bateria baixa/modo economia. |

### Três maiores fraquezas da medida
1. **Mini-mundos sintéticos vs. arte final:** usam 1 `MeshStandardMaterial` compartilhado com `vertexColors` (sem texturas nem planos vetoriais de marca/plaquetas); a arte real pode ter mais trocas de programa/estado se multiplicar materiais.
2. **`frustumCulled = false` em retrato (390×844):** garante que todas as 4 Vitrines sejam processadas (pior caso de vértices e chamadas), mas as 2 Vitrines fora do FOV horizontal não geram fragment overdraw na pose parada — o overdraw cheio só aparece na etapa de câmera andando.
3. **Dreno de pipeline por `readPixels 1px`:** em celulares lentos onde `N = 1` ou `2` já passa de 33 ms, o custo fixo de sincronizar o pipeline (~1–3 ms) superestima ligeiramente o `ms/cena` real.

## Resultado do gate (`tools/gauntlet/p4-rodada.mjs`, porta 4412, build de produção)
| Verificação | Resultado | Evidência (rodada 1) |
|---|---|---|
| `astro check` e `astro build` | **PASS** | 0 erros |
| `renderer.info` (erro ≤ 2%) nos 13 cenários | **PASS** | 13/13 com **0,000%** de erro em tris e chamadas |
| Determinismo (2 execuções, buffers idênticos) | **PASS** | 20k (`531c0f8563b8ec95`, 6,68 MB) e 40k (`395202ec797f496e`, 13,34 MB) iguais |
| Troca real de sombra (4096 MSM / 2048 / sem) | **PASS** | `mapWidth` 4096→2048→0, `uUsarMomentos` 1→0, diff 4096 vs sem = **47,81%** |
| Escada completa 390×844 dpr 2,75 CPU 4× | **PASS** | 16/16 degraus em **135,2 s** (~2 min 15 s), erro 0%, 0 perdas, Δgeom=0, Δheap=+4,23 MB, texto copiado legível |
| Segundo plano (`visibilitychange`) | **PASS** | Recomeçou o degrau interrompido (2 reinícios) e concluiu 16/16 |
| Console e contexto WebGL | **PASS** | 0 erros de console, 0 pageErrors, 0 perdas de contexto |
| Sabotagem: triângulos declarados e não desenhados | **PASS** (gate deu **FAIL**) | Declarados 85.504 vs desenhados 45.504 (**erro 46,78%**) → regra reprovou |
| Sabotagem: sombra não trocada | **PASS** (gate deu **FAIL**) | Solicitou `sem-sombra`, manteve 4096 px e diff **0,00%** → regra reprovou |
| Artefatos em `docs/gauntlet/p4/rodada-1/` | **PASS** | **0,93 MB** (limite 4 MB) |

## Prints e dados (`docs/gauntlet/p4/rodada-1/`)
- Cena: `cena-1440x900.png`, `cena-390x844.png`
- Roteiro do dono: `roteiro-inicio-390x844.png`, `roteiro-andamento-390x844.png`, `roteiro-resultado-390x844.png`, `roteiro-cartao-print.png`, `roteiro-inicio-1440x900.png`, `roteiro-resultado-1440x900.png`
- Relatório completo: `relatorio.json`
