# P2 Rodada 1 — Resumo do Gate

Gerado em: 2026-11-24T22:08:40.679Z · Peso total das capturas: **5.83 MB**

## Tabela PASS / FAIL

| Gate | Status |
|---|---|
| npm run check e npm run build (0 erros) | **PASS** |
| Chegada paisagem 1440×900 (4/4 visíveis, oclusão ≤ 15%, principal ≥ 200 px, mín. ≥ 120 px) | **PASS** |
| Chegada retrato 390×844 (principal ≥ 120 px inteira, +1 parcial, nome visível, alvos ≥ 44 px, pinça) | **PASS** |
| Passagem ≥ 1,2 m (4 e 7), porta/janela, manchas W/R ≥ 60% e nenhuma Vitrine no escuro | **PASS** |
| Viagens (chegada↔Obras, Obra→Obra, interrupção sem tranco, folga ≥ 0,25 m, de frente com 5–8% margem) | **PASS** |
| Navegação (menu HTML, painel sem reload, ?limpo, roda 1=1, Esc/botão/history.back, arrastar, porta) | **PASS** |
| Entrada P1 + pular com clique + movimento reduzido por esmaecimento sem câmera | **PASS** |
| Custo (≤ 120 draw calls e quadro 1440×900 ≤ +30% sobre P1) | **PASS** |
| Prova negativa: sabotagem de oclusão e de colisão reprovam (FAIL confirmado) | **PASS** |
| Capturas + folha-comparacao.png ≤ 10 MB (atual: 5.83 MB) | **PASS** |
| 0 erros de console, pageerror e avisos WebGL | **PASS** |

## Altura do vidro (px) na chegada por composição

| Composição | Formato | TraceFarm | PDE Solver | SETAC² 2026 | Clipes | Oclusão máx. |
|---|---|---:|---:|---:|---:|---:|
| A — Arco | 1440×900 | 211.5 px | 160.1 px | 143.2 px | 179.5 px | 6.0% |
| A — Arco | 390×844 | 153 px | 115.8 px | 103.6 px | 129.9 px | 5.9% |
| B — Primeiro plano | 1440×900 | 266.5 px | 158.4 px | 132.4 px | 161 px | 0.0% |
| B — Primeiro plano | 390×844 | 192.8 px | 114.6 px | 95.8 px | 116.5 px | 0.0% |
| C — Caminho até a porta | 1440×900 | 221.6 px | 173.3 px | 141.1 px | 143.5 px | 4.5% |
| C — Caminho até a porta | 390×844 | 160.4 px | 125.4 px | 102.1 px | 103.8 px | 44.6% |

## Espaço, luz, luminância e viagens

| Composição | Passagem mín. (4 / 7) | Manchas W/R | Porta / Janela | Folga viagens (4 / 7) | Draw calls (4 / 7) |
|---|---:|---:|---:|---:|---:|
| A — Arco | 1.43 m / 1.25 m | 64.6% | 100% / 100% | 0.448 m / 0.378 m | 74 / 110 |
| B — Primeiro plano | 1.27 m / 1.22 m | 78.7% | 100% / 100% | 0.458 m / 0.392 m | 74 / 110 |
| C — Caminho até a porta | 1.42 m / 1.23 m | 60.4% | 100% / 100% | 0.452 m / 0.353 m | 74 / 110 |

## Luminância média por Vitrine (1440×900 sRGB) e indicação de luz própria

| Composição | Obra | Luminância média | Sol direto (geo) | Precisa de luz própria? |
|---|---|---:|---:|---|
| A | tracefarm | 182.6 sRGB | 0% | Sim (sombra parcial/total) |
| A | pde | 172.9 sRGB | 0% | Sim (sombra parcial/total) |
| A | setac2 | 195.2 sRGB | 100% | Não (luz natural clara) |
| A | clipes | 178.3 sRGB | 30% | Sim (sombra parcial/total) |
| B | tracefarm | 195.8 sRGB | 0% | Sim (sombra parcial/total) |
| B | pde | 169.6 sRGB | 11% | Sim (sombra parcial/total) |
| B | setac2 | 212.1 sRGB | 100% | Não (luz natural clara) |
| B | clipes | 187.8 sRGB | 33% | Sim (sombra parcial/total) |
| C | tracefarm | 193.5 sRGB | 0% | Sim (sombra parcial/total) |
| C | pde | 175.1 sRGB | 7% | Sim (sombra parcial/total) |
| C | setac2 | 198.9 sRGB | 100% | Não (luz natural clara) |
| C | clipes | 192.8 sRGB | 4% | Sim (sombra parcial/total) |

## Sabotagem (prova de reprovação)

- Oclusão sabotada (PDE atrás da TraceFarm): **100.0%** (> 15%) → **FAIL**
- Colisão sabotada (Clipes no caminho da câmera): folga **-0.399 m** (< 0,25 m) → **FAIL**

## Custo por quadro (1440×900)

- P1 aprovada: **1.2 ms** mediana
- P2 (4 Obras): **0.8 ms** (-33.3% sobre P1, limite ≤ +30%)
- P2 (7 Vitrines): **1 ms**
