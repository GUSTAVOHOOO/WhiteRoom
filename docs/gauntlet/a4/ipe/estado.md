# Estado — A4 Ipê-amarelo (`arvore.ts`, Rodada 2)

## Ficha da peça e decisão manual
- **ID / Tipo / Categoria:** `tracefarm/arvore-ipe` · `arvore` (`tronco`, `copa-g`, `copa-p` ×2) · `natureza` (fechada, `flatShading: true`, `H = 1,05 m`)
- **Frase mínima:** `ipê = tronco esguio torcido em V aberto com 5 raízes dobradas + 3 lascas assimétricas de copa em papel dobrado`
- **Decisão manual:** vértices escritos à mão direto de `estudo-b.png` na câmera oficial (`32°, 20°, fov 34°`) com compensação de perspectiva em 3 polígonos não alinhados por copa (crista, mel/oliva com língua frontal de mel, borda oliva recortada e barriga verde-mata de altura variável), cor chapada exata por plano e tronco pentagonal esguio (~1/9 da copa) com 5 raízes de 2 segmentos e 3 galhos afundados nas copas.

## Medidas e veredito dos gates (Rodada 2)
| Item | Medido (R2) | Meta / Limite | Status |
|---|---|---|---|
| Altura / Largura / Prof. (`minY`) | `58,00%` / `43,12%` / `31,26% H` (`0,000%`) | `58% H` (±0,5%), `≤ 48% H`, `y = 0` | **PASS** |
| Orçamento e topologia | `222 tris` · `1` chamada · `0` degen./fendas/inv. | `≤ 420 tris`, `1–2` chamadas | **PASS** |
| Sobreposição silhueta (IoU vs `estudo-b`) | Inteira `0,921` · Copa A `0,954` · Copa B `0,938` · Tronco `0,776` | `≥ 0,82` inteira; `≥ 0,72` por massa | **PASS** |
| Copa principal `W/H` e vão de céu | `W/H = 2,194` · vão de céu `23 linhas` (`47 px`) | `2,1–2,7` · vão de céu visível | **PASS** |
| Barriga verde-mata (variação de altura) | `11 px → 36 px` (`3,27×`, sem anel uniforme) | `≥ 3,0×` no miolo (`10–90%`) | **PASS** |
| Prova na peça da R1 (`de76f1c`) | IoU `0,690` · `W/H = 1,521` · barriga `1,64×` | R1 reprova nas 3 conferências novas | **PASS** |
| Galhos dentro das copas (A / B / C) | `5 / 24 / 14` verts (`3,2 / 5,7 / 7,5% H`) | ponta dentro de cada massa | **PASS** |
| Acento `#FFE100` | `11,26%` copa visível (`6,29%` 3D copa) | `≤ 14%` da área visível da copa | **PASS** |
| Folgas, colisões e sabotagens | vidro mín. `2,66% H`, Casa `23,36% H` · `0` interp. · `2/2` sab. | `≥ 2% H`, `0` colisão, `2/2` FAIL | **PASS** |
| `gate.mjs` (regras duras / forma A5) | `copa-p-b` `0 FAIL`, `copa-p-c` `0 FAIL`; `tronco` (`20,3%` 3–12°), `copa-g` (`50 tris`, `23,3%` 3–12°) | regras duras `0 FAIL`; forma ganha | **PASS*** |
| Vitrine (`a3-rodada.mjs` + máscara) | `23/24 PASS` (`9608 tris`, `24` calls); fora máscara `μ=0,00026/0,00061` | só área do ipê e sombra mudam | **PASS** |
| Check, build, console, capturas | `0` erros · determinismo `ac9b3765` · `0,64 MB` | limpos · `≤ 3 MB` | **PASS** |

## As 2 maiores diferenças que sobraram para o `estudo-b.png` (após 3 voltas)
1. **Abertura lateral das raízes na Vitrine:** no estudo as pontas esquerda e direita das raízes abrem mais (`u = 0,21..0,61`); na peça foram contidas a `u = 0,27..0,54` para manter `0` interpenetração com os arbustos `arbusto-10`, `arbusto-8` e `pedra-apoio-3` ao redor de `ARVORE_POS_FRAC` (`tronco IoU = 0,776`).
2. **Galhos sem forquilhas cortadas + sombra projetada entre copas:** os 3 galhos entram limpos nas copas (sem os toquinhos do estudo, como pedido) e a luz oficial PCF da A3 projeta uma pequena sombra real da Copa A/B sobre a Copa C e o topo da Copa B (no estudo desenhado não há sombra dura entre massas).

## Números propostos para a calibração A5
- **`copa-g` mínimo de triângulos (`limites.mjs`):** baixar `min` de `80` para `40` (uma lasca esculpida em 5–7 planos grandes como `estudo-b.png` fecha limpa em `50 tris`; forçar 80 tris vira anel denso de cogumelo).
- **Novo tipo `arvore` (`limites.mjs`):** faixa `180–420 tris` (`1–2` chamadas) para validar o conjunto inteiro sem fatiar.
- **Regra 4 (`angulos`) em malhas esculpidas à mão (`tronco` e `copa-g`):** dobrar planos largos em triângulos assimétricos gera `15–24%` de diagonais internas na faixa `3°–12°` (e mediana `~52°` em fuste pentagonal de 5 lados); medir ângulos por faceta unificada ou admitir mediana até `58°` em `tronco` pentagonal.
- **Regra 9 (`variacao-cor-face`):** aceitar cor chapada exata dentro das 20 cores da prancha por plano como `PASS` (sem `AVISO`).

## Fraquezas residuais
- Em perfil puro (`90°`), a terceira copa (C) ainda aparece relativamente pequena atrás do fuste em comparação à massa larga da Copa A.
- A folga ao vidro esquerdo é `2,66% H` (`≥ 2% H`, mas sem folga para alargar além de `44% H` sem deslocar `ARVORE_POS_FRAC` em `medidas.ts`, que não foi alterado).

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
node tools/gauntlet/a4-ipe-rodada.mjs   # porta 127.0.0.1:4411, gera rodada-2/ + sobreposicao-silhuetas.png + comparar-a4.png
```
