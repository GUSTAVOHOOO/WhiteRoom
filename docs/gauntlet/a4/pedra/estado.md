# Estado — A4 Pedra (TraceFarm · Rodada 4)

Peça refinada à mão em `src/scripts/prototipo-a3/pecas/pedra.ts` (`criarPedra`, `criarPeca`, `ficha`, `paleta`, `semente`), sem alterar nenhum arquivo compartilhado. Gate da peça (`tools/gauntlet/a4-pedra-rodada.mjs 4`): **27/27 PASS** (`0,82 MB` em `rodada-4/`). Gate low-poly (`tools/low-poly/gate.mjs`): **13/13 PASS, 0 FAIL, 1 AVISO** (inclusive Regra 4 `angulos` PASS: `5,0%` em `3°–12°`, mediana `40,6°`). Vitrine inteira (`a3-rodada.mjs` em rodada temporária descartada): **24/24 PASS** (`9.652` tris, `24` draw calls, `0` colisões de colmeias, `0` interpenetrações em `26` sólidos, `0` z-fighting, `4/4` regressão de cor PASS).

## Decisão manual e retoques da Rodada 4
- **Corte longo em diagonal + faixa do alto (M1):** corte principal coplanar (`3` tris a `0,000°`, `14,5%` da área total e `2,42×` a 2ª faceta superior) reduzido de `6,34×` para **`2,31×`** a 2ª faceta visível em 3/4 (meta `1,6–3,0×`), continua a faceta mais clara (`Δ+33,3` níveis), com a aresta inferior **subindo** da esquerda para a direita (`+19,1 px` vs `-16,9 px` em `5351062`), dividindo o topo com a **faixa do alto** (`20,7%` da área visível, meta `18–28%`, quebra à esquerda em `47%` da altura).
- **Cunha escura alta na direita (M2):** diagonal direita retopologizada para `[B1, W3, W2]` + pé direito `[B1, B2, W3]` dentro dos mesmos `34` tris; nasce no ombro direito (`W3` a `59%` da altura) e desce em diagonal até o pé `B1` com inclinação negativa real e degrau `#939386`, mantendo **`base = 78,1%` PASS** (`≥ 75%`, sem precisar abrir mão do limite!) e `avanço = 10,3%`.
- **Pequenas restauradas na Vitrine (M3):** forma normalizada das pequenas (`20` tris, `100%` estritamente convexa, `0` arestas côncavas) ajustada sem tocar em quem chama; larguras em pixels na Vitrine voltaram de `63,0–73,3%` (R3) para **`90,7–103,0%` da A3** (`6/6 OK` em aproximação e perto), com `0` colisões e `0` interpenetrações.
- **Zero pontinhos nas 5 sementes × 4 azimutes (M4) e zero lascas `< 2 px` (M5):** topo da grande 100% convexo (`T1/T2` atrás de `C0`, `ny ≥ 0,86`) e pequenas 100% convexas (`0` arestas côncavas + diagonal direita `[1,2,7]/[2,8,7]` sem auto-interseção e `[0,1,7]` recuado): **`0 px > 4` níveis** (`max 2,9`) nas 3 vistas `1536 px` + 5 sementes × 4 azimutes (`23` vistas no total), e largura mínima de faceta visível a `768 px` em 3/4 = **`2,34 px`** (`G1 3,74`, `G2 2,34`, `P1 14,25`, `P2 8,81`, `P3 13,71 px`).

## Medidas e Antes/Depois (R3 `5351062` → R4)
| Critério | Meta | Antes (R3 `5351062`) | Agora (R4) | Status |
|---|---|---|---|---|
| Corte 3/4, diagonal e faixa do alto (R4-1) | `1,6–3,0×`, sobe, `18–28%` | `6,34×`, desce `-16,9 px`, `7,8%` (FAIL) | **`2,31×`, mais claro (`Δ+33,3`), sobe `+19,1 px`, faixa `20,7%`** | PASS |
| Base no chão / Avanço (M1a/b) | `≥ 75%` / `≤ 12%` | G `77,2%`/`10,7%` | **G `78,1%`/`10,3%` · P `79,5%`/`10,1%`** | PASS |
| 12 azimutes 20° el (M1c) | G `≥ 1,2` · P `≥ 1,3` | G `1,204` · P `1,421` | **G `1,204@300°` · P `1,500@300°`** | PASS |
| 5 pedras × 2 câms Vitrine (M1d) | `W/H ≥ 1,20` (10/10) | min `1,200` | **min `1,212`** (`10/10 OK`) | PASS |
| Largura px 3 pequenas vs A3 (R4-3) | `85–110%` (6/6) | `63,0–73,3%` (FAIL) | **`90,7–103,0%`** (`6/6 OK`: aprox `30/34/25 px`, perto `48/58/39 px`) | PASS |
| Pontinhos 5 sem. × 4 az + 1536 (R4-4) | `0 px > 4` níveis | `96 px > 4` (`max 70,3`, `apoio-2`, FAIL) | **`0 px > 4` (`max 2,9` níveis em 23 vistas)** | PASS |
| Lascas `< 2 px` a 768 px 3/4 (R4-5) | `≥ 2,0 px` (5/5) | `1,31 px` (`apoio-1/3`, FAIL) | **min `2,34 px`** (`5/5 OK`, zero fresta clara) | PASS |
| Silhueta 3/4 vs Estudo B | `IoU ≥ 0,90` | `0,9093` | **`0,9016`** (`W/H 1,440` vs `1,54`) | PASS |
| Gate low-poly / 12 sem. / Orçamento | R9 PASS · `12/12` · `≤34t/≤20t` | `12` PASS `1` FAIL | **`13/13 PASS (0 FAIL)` · `12/12 OK` · `34t/20t`, `1` call** | PASS |
| Sabotagens (R3, R2, R1, corte, erg.) | todas FAIL | — | **R3 (`5351062`) FAIL em M1/M3/M4/M5; R2/R1/corte/erg. FAIL** | PASS |

## Larguras em pixels das 3 pequenas na Vitrine (A3 → R3 → R4)
- **Aproximação (1440×900):** `pedra-apoio-1`: A3 `30 px` → R3 `22 px` (`73,3%`) → **R4 `30 px` (`100,0%`)**; `pedra-apoio-2`: A3 `33 px` → R3 `24 px` (`72,7%`) → **R4 `34 px` (`103,0%`)**; `pedra-apoio-3`: A3 `27 px` → R3 `17 px` (`63,0%`) → **R4 `25 px` (`92,6%`)**.
- **Perto (1440×900):** `pedra-apoio-1`: A3 `49 px` → R3 `35 px` (`71,4%`) → **R4 `48 px` (`98,0%`)**; `pedra-apoio-2`: A3 `57 px` → R3 `41 px` (`71,9%`) → **R4 `58 px` (`101,8%`)**; `pedra-apoio-3`: A3 `43 px` → R3 `28 px` (`65,1%`) → **R4 `39 px` (`90,7%`)**.

## As 2 diferenças residuais para o estudo B
1. **Cintura escura à esquerda mais estreita:** para a aresta inferior do corte subir claramente da esquerda para a direita (`+19,1 px`) mantendo `base ≥ 78%` e `avanço ≤ 10,3%`, o canto `W1` desceu mais à esquerda e o bloco escuro da cintura ocupa uma faixa um pouco mais fina do que no estudo B.
2. **Canto superior direito (`T3`) e ombro direito (`W3`) ligeiramente mais chanfrados:** para fechar a silhueta dentro da caixa `13,94 × 8,00 × 12,85% H` sem tocar `colmeia-2`/`tufo-15` e manter `W/H ≥ 1,20` em `300°`, o canto direito do topo cai um pouco antes que o perfil mais quadrado do estudo B (`IoU = 0,9016`), e a cunha escura direita desce um pouco mais estreita.

## Como rodar
```sh
node tools/gauntlet/a4-pedra-rodada.mjs 4
npx rolldown src/scripts/prototipo-a3/pecas/pedra.ts --format esm --external three --file node_modules/.cache/a4-pedra-gate/pedra.mjs
node tools/low-poly/gate.mjs node_modules/.cache/a4-pedra-gate/pedra.mjs
```
