# Q1 — Rodada 1

## Tabela PASS / FAIL

| Critério | Status |
|---|---|
| checkBuildConsole | PASS |
| splashIntacta | PASS |
| quartoIgualP1 | PASS |
| trocaProjecao | PASS |
| luminancia60Hz | PASS |
| contextoUnico | PASS |
| quadroParadoEMemoria | PASS |
| custoPorQuadro | PASS |
| semThreeNoHtml | PASS |
| sabotagens | PASS |
| defeitosCorrigidos | PASS |

## Bytes (gzip nível 9) — `main` vs `Q1`

| Artefato | `main` (B gz) | `Q1` (B gz) | Delta |
|---|---:|---:|---:|
| `index.html` (inicial) | 5473 | 5653 | +180 B |
| CSS global | 3873 | 3972 | +99 B |
| Controlador splash | 35636 | 35968 | +332 B |
| Three + palco + splash (dinâmico) | 168239 | 173252 | +5013 B |
| Quarto + telemetria (só `/?quarto`) | 0 | 24759 | +24759 B |

## Custo por quadro — P1 vs Q1

| Cenário | P1 mediana (ms) | Q1 mediana (ms) | Delta |
|---|---:|---:|---:|
| 1440×900 dpr 1 | 1 | 1.1 | 10% |
| 390×844 dpr 3 CPU 4× | 5.2 | 4.9 | -5.8% |
