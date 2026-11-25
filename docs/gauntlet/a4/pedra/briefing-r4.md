# Briefing Rodada 4 — A4 Pedra (TraceFarm)

Retoque sobre a `5351062` (rodada 3 aceita para a montagem das cinco), mantendo todos os gates da rodada 3 sem afrouxar limites (`base ≥ 75%`, `avanço ≤ 12%`, `12` azimutes `G ≥ 1,2 / P ≥ 1,3`, `IoU ≥ 0,90`, `0` pontinhos, orçamento `≤ 34t / ≤ 20t`, limites R1 `corte ≥ 13% / ≥ 1,25×` e `3–12° ≤ 5%`).

## 5 correções pedidas e medidas novas
1. **Corte diagonal e faixa do alto (Medida R4-1):** reduzir a razão do corte sobre a 2ª faceta visível em 3/4 de `6,34×` para **`1,6–3,0×`** (alcançado: **`2,31×`**), manter o corte como a faceta mais clara (`Δ+33,3`), inverter a borda inferior do corte para **subir da esquerda para a direita** (`+19,1 px` vs `-16,9 px` em `5351062`), e deixar a **faixa do alto** entre **`18%` e `28%`** da área visível (`20,7%`, quebra na metade esquerda).
2. **Cunha escura direita alta:** subir a cunha `[B1, W3, W2]` com geometria (mesmos `34` tris) para nascer no ombro direito (`W3` em `~59%` da altura) e descer em diagonal até o pé `B1`, preservando **`base = 78,1%` PASS** (`≥ 75%`).
3. **Largura das 3 pequenas na Vitrine vs A3 (Medida R4-3):** restaurar `pedra-apoio-1`, `pedra-apoio-2` e `pedra-apoio-3` na forma normalizada (sem mudar a escala de quem chama) para **`85–110%`** da largura em pixels da A3 (`972fc67`) em `aproximacao` e `perto`, sem colisões (`90,7–103,0%`, `6/6 OK`, `0` colisões).
4. **Zero pontinhos nas 5 sementes × 4 azimutes (Medida R4-4):** estender a checagem (`0 px > 4` níveis do vizinho dentro da faceta) para as 5 sementes em uso na Vitrine em 4 azimutes cada (`32°, 122°, 212°, 302°`) + 3 vistas `1536 px` (`0 px > 4`, `max 2,9`).
5. **Zero lascas `< 2 px` a 768 px em 3/4 (Medida R4-5):** eliminar o risco branco / fresta na aresta inferior direita de `pedra-apoio-1` e `pedra-apoio-3` (`1,31–1,34 px` em `5351062`); todas as 5 sementes têm largura média mínima `≥ 2,34 px` (`5/5 OK`).

## Sabotagem comprovada da `5351062`
`tools/gauntlet/a4-pedra-rodada.mjs 4` comprova que a `5351062` **REPROVA** nas 4 medidas novas:
- **M1:** `FAIL` — razão `6,34×` (fora de `1,6–3,0×`), faixa `7,8%` (fora de `18–28%`), borda inferior desce `-16,9 px`.
- **M3:** `FAIL` — pequenas em `63,0–73,3%` da largura A3 (abaixo de `85%`).
- **M4:** `FAIL` — `96 px > 4` níveis (`max 70,3`) em `pedra-apoio-2`.
- **M5:** `FAIL` — lascas de `1,34 px` em `pedra-apoio-1` e `1,31 px` em `pedra-apoio-3`.
