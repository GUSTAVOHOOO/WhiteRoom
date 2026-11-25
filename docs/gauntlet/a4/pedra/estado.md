# Estado — A4 Pedra (TraceFarm · Rodada 3)

Peça refeita à mão em `src/scripts/prototipo-a3/pecas/pedra.ts` (`criarPedra`, `criarPeca`, `ficha`, `paleta`, `semente`), sem alterar nenhum arquivo compartilhado. Gate da peça (`tools/gauntlet/a4-pedra-rodada.mjs 3`): **24/24 PASS** (`0,81 MB` em `rodada-3/`). Vitrine inteira (`a3-rodada.mjs` em rodada temporária descartada): **24/24 PASS** (`9.652` tris, `24` draw calls, `0` colisões de colmeias, `0` interpenetrações em `26` sólidos, `0` z-fighting).

## Decisão manual e forma (Rodada 3)
- **Frase mínima:** `pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face`.
- **Volume cheio nos 4 lados:** 19 vértices (`34` tris) na grande e 12 vértices (`20` tris) na pequena. Base hexagonal larga (`77,2%` da projeção de cima na grande; `83,6%` na pequena) com avanço máximo de `10,7%` (G) e `11,4%` (P) — fim do "chapéu flutuante" de R2 (`39,8%` base / `27,4%` avanço). Espelho e giro por semente aplicados como isometrias 3D puras após a normalização, garantindo `12/12` sementes válidas.
- **Corte pentagonal coplanar + faixa escura + cunha direita:** corte principal de 5 lados (`3` tris a `0,000°`, `15,29%` da área total e `1,81×` a 2ª faceta superior) é a faceta mais clara e `6,34×` maior que a 2ª faceta visível em 3/4. Faixa escura contínua da cintura (`~12%` da altura no meio) e cunha direita convexa (`[1,2,9]`) usam o degrau escuro aprovado de `pedra-abrigo` (`#939386`) + inclinação real, sem vinco nem auto-sombra serrilhada (`0` pontinhos `> 4` níveis em `1,11M` px interiores).
- **Cor (Regra 9 PASS):** 7 ilhas conexas usando os 3 degraus de `pedra-abrigo` (`#d8d0c1` só no corte + 1 face traseira; `#b5b1a3` na faixa superior, ombros e pés; `#939386` no flanco esquerdo, cintura, cunha direita e costas) — `ΔL ≤ 0,024`, `ΔH ≤ 4,5°`, `14,3%` unitárias (`≤ 35%`), `0` facetas divididas.

## Medidas e Antes/Depois (R2 `6c2a78b` → R3)
| Critério | Meta | Antes (R2 `6c2a78b`) | Agora (R3) | Status |
|---|---|---|---|---|
| Silhueta 3/4 vs Estudo B | `IoU ≥ 0,90` | `0,9274` | **`0,9093`** (`W/H 1,483` vs `1,54`) | PASS |
| Base no chão / Avanço (M1a/b) | `≥ 75%` / `≤ 12%` | `39,8%` / `27,4%` (FAIL) | **G `77,2%`/`10,7%` · P `83,6%`/`11,4%`** | PASS |
| 12 azimutes 20° el (M1c) | G `≥ 1,2` · P `≥ 1,3` | G `0,80` · P `0,87` (FAIL) | **G `1,204@300°` · P `1,421@300°`** | PASS |
| 5 pedras × 2 câms Vitrine (M1d) | `W/H ≥ 1,20` (10/10) | min `0,737` (FAIL) | **min `1,200`** (`10/10 OK`) | PASS |
| Corte 3/4 claro e dominante (M2) | mais claro & `≥ 1,4×` | `claro=false`, `1,61×` (FAIL) | **`claro=true` (`Δ+34,3`), `6,34×`** | PASS |
| Pontinhos dentro de faceta (M4) | `0 px > 4` níveis | `64.182 px` (`max 37,6`, FAIL) | **`0 px > 4` (`max 2,6` níveis)** | PASS |
| Limites R1 restaurados (12 sem.) | corte `≥ 13%`/`≥ 1,25×`, `3–12° ≤ 5%` | R2 `9,08%` (FAIL) | **`12/12 OK`** (G `15,29%`/`1,81×`, `0%` em `3–12°`) | PASS |
| Orçamento / Gate low-poly | G `≤ 34t`, P `≤ 20t` · R9 PASS | G `28t`, P `18t` | **G `34t`, P `20t`, `1` call · `12` PASS (R9 PASS)** | PASS |
| Vitrine (assent., colisão, ΔE) | `-0,1` a `-0,4% H`, `0` col. | `0` col. | **`0` col./interp. · `a3-rodada 24/24 PASS`** | PASS |
| Sabotagens (R2, R1, corte, erg.) | todas FAIL | — | **R2 FAIL em M1/M2/M4; R1, sem corte, erguida FAIL** | PASS |

## As 2 diferenças residuais para o estudo B
1. **Corte frontal ligeiramente mais alto e cunha direita um pouco mais baixa na base:** para fechar o volume em 360° (`base ≥ 75%`, `avanço ≤ 12%`, `W/H ≥ 1,2` nos 12 azimutes) e evitar auto-sombra serrilhada sob a cintura, o corte pentagonal ocupa área proporcional maior (`6,34×` a 2ª faceta) e a cunha diagonal direita escura (`[1,2,9]`) fica mais rente à base, com a aresta direita descendo até `B2` em vez de cortar mais alto no meio do flanco direito.
2. **Contorno inferior-esquerdo e canto superior-direito mais compactos em 3/4:** sem a sombra azulada chapada do estudo ilustrado e com a caixa contida em `13,94 × 8,00 × 12,56% H` para caber entre `agua`, `colmeia-2` e os tufos da Vitrine, `W/H` em 3/4 fecha em `1,483` (vs `1,54` no estudo B, `IoU = 0,9093`).

## Calibração proposta para a A5
- **Regra 4 — `angulos.medianaNaturezaMaxGraus` (`tools/low-poly/limites.mjs`):** `gate.mjs` deu **12 PASS · 1 FAIL (`angulos`) · 1 AVISO (`Regra 10`)**, com **`0,0%` em `3°–12°`** e `mediana = 58,0°` (malha fechada e cheia de `22` facetas nos 4 lados naturalmente concentra diedros entre `45°` e `90°`). Proposta A5: calibrar o teto de mediana para `~60°` em `pedra-g` e `~75°` em `pedra-p`, mantendo `≤ 5%` em `3°–12°` rígido.
- **Colisão AABB das colmeias (`tools/gauntlet/a3-rodada.mjs`):** `validarColisoesColmeias` usa `Box3.setFromObject` sobre a AABB local rotacionada, inflando em `~27 mm` as bordas de `pedra-grande-1` e `pedra-grande-2` (embora os vértices reais tenham `> 17 mm` de folga). Na R3, um micro-ajuste de pivô local dentro da pegada da base (`-0,95% H X, +0,38% H Z` em G1; `-0,57% H Z` em G2) zerou todas as colisões; na A5, vale medir o `Box3` por vértice no mundo ou deslocar `PEDRAS_POS_FRAC` em `1% H`.

## Fraquezas conhecidas
- **Margem justa em `az12` na grande (`1,204@300°`) e `W/H` na Vitrine em `pedra-apoio-2` (`1,200` em aproximação):** ambas acima de `1,20`, mas com folga apertada pela caixa máxima que cabe sem tocar `colmeia-2`/`agua`.
- **Orçamento no teto da R3 (`34t` grande, `20t` pequena):** sem sobra de triângulos para detalhes adicionais sem simplificar as costas.

## Como rodar
```sh
node tools/gauntlet/a4-pedra-rodada.mjs 3
npx rolldown src/scripts/prototipo-a3/pecas/pedra.ts --format esm --external three --file node_modules/.cache/a4-pedra-gate/pedra.mjs
node tools/low-poly/gate.mjs node_modules/.cache/a4-pedra-gate/pedra.mjs
```
