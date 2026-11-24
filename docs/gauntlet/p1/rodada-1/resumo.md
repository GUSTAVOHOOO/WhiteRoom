# P1 Rodada 1 — Resumo do Gate

Gerado em: 2026-11-24T20:10:47.408Z

## Tabela PASS / FAIL

| Gate | Status |
|---|---|
| astro check e astro build sem erros | **PASS** |
| Troca ortográfica → perspectiva (≤ 0,5 px físico + pixelmatch) | **PASS** |
| Telemetria (≥ 180 amostras: yaw/roll/pitch/fov/folga/continuidade/HLR) | **PASS** |
| Legibilidade W e R no piso — padrão (1 sol real) | **FAIL** |
| Legibilidade W e R no piso — ?variante=b (sombra desenhada) | **PASS** |
| Pular em ≤ 300 ms com quadro final idêntico (desktop + celular) | **PASS** |
| prefers-reduced-motion sem movimento de câmera e quadro final idêntico | **PASS** |
| Console sem erro nem aviso de WebGL | **PASS** |

## Troca ortográfica → perspectiva (t = 0)

| Viewport | FOV inicial | Desvio máx. (px físico) | Pixelmatch (%) | Status |
|---|---:|---:|---:|---|
| 1440×900 dpr 1 | 0.250° | 0.109 px | 0% | PASS |
| 1920×1080 dpr 2 | 0.104° | 0.109 px | 0% | PASS |
| 390×844 dpr 3 | 0.301° | 0.109 px | 0% | PASS |

## Telemetria da trajetória (201 amostras)

| Viewport | Yaw Δ | Roll Δ | Pitch | FOV | FOV @ HLR=0 | Folga mín. sólidos | Vel. máx. | Acel. máx. |
|---|---:|---:|---|---|---:|---:|---:|---:|
| 1440x900 | 0° | 0° | 33.371° → 8° (monót.) | 0.2498° → 72° (monót.) | 0.3217° | 0.051 u (t=1.117s) | 1806.4 px/s | 14212.1 px/s² |
| 390x844 | 0° | 0° | 33.371° → 8° (monót.) | 0.3015° → 94° (monót.) | 0.4077° | 0.0425 u (t=1.117s) | 1159.3 px/s | 8676.6 px/s² |

## Legibilidade das sombras no piso (t = 1,5 s)

### Padrão (1 sol real — azimute 45°, elevação 52°)

| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Piso na tela | Porta/Janela | Status |
|---|---|---:|---:|---:|---|---:|---|---|
| 1440x900 | W | 53.6% | 52.8% | 247.8 px | NÃO | 34.4% | sim/sim | FAIL |
| 1440x900 | R | 51.1% | 64.3% | 271.7 px | sim | 34.4% | sim/sim | FAIL |
| 390x844 | W | 53.6% | 49.8% | 294.4 px | NÃO | 39.4% | sim/sim | FAIL |
| 390x844 | R | 51.1% | 55.4% | 309.6 px | sim | 39.4% | sim/sim | FAIL |

### Alternativa `?variante=b` (sombra projetada desenhada no piso)

| Viewport | Letra | Fração no piso | Fração no quadro | Altura (px) | Vãos abertos | Status |
|---|---|---:|---:|---:|---|---|
| 1440x900 | W | 100.0% | 100.0% | 190.4 px | sim | PASS |
| 1440x900 | R | 100.0% | 100.0% | 190.4 px | sim | PASS |
| 390x844 | W | 100.0% | 100.0% | 121 px | sim | PASS |
| 390x844 | R | 100.0% | 100.0% | 121 px | sim | PASS |

## Pular e movimento reduzido

- Pular desktop (Esc): 247.6 ms (wall 251 ms), diff vs final = 0% → **PASS**
- Pular celular (toque): 247.6 ms (wall 255 ms), diff vs final = 0% → **PASS**
- Movimento reduzido: detectado=true, câmera moveu=false, diff vs final = 0% → **PASS**

## Artefatos visuais

- Folha de contato 1440×900: `docs/gauntlet/p1/rodada-1/folha-contato-1440x900.png`
- Folha de contato 390×844: `docs/gauntlet/p1/rodada-1/folha-contato-390x844.png`
- Câmera de cima (sol real): `docs/gauntlet/p1/rodada-1/topo-sombras-sol-real.png`
- Câmera de cima (variante B): `docs/gauntlet/p1/rodada-1/topo-sombras-variante-b.png`
- Console: 0 erro(s), 0 pageerror(s), 0 aviso(s) WebGL
