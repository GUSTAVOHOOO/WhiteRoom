# A1 — Estado do guia low-poly v0 e gate automático

**Status:** pronto (v0, pós-revisão adversarial). Limites em `tools/low-poly/limites.mjs` para calibração em A4/A5. Relatórios e silhuetas das duas fixtures boas em `docs/gauntlet/a1/pedra-boa/` e `docs/gauntlet/a1/caixa-fabricada-boa/`.

## Decisões de método

- **Runtime leve (Node puro):** usa apenas `three` da raiz e `node:zlib` para PNG grayscale de silhueta via rasterizador próprio com z-buffer (sem navegador, servidor ou dependência nova).
- **Soldagem, orientação e facetas:** soldagem espacial por grade 27-vizinhos (tol. `1e-4`) por malha/instância. Aresta compartilhada deve ser percorrida em sentidos opostos pelos 2 triângulos (`FAIL` se mesmo sentido) e toda casca fechada por componente conexo deve ter volume assinado positivo (`FAIL` se negativo), respeitando escala negativa (`det < 0`); peça aberta (`fechada: false`) com `DoubleSide` declarado não reprova orientação. Triângulos adjacentes `< 3°` da normal da semente e a `≤ 1e-3 H` do plano fundem em 1 faceta.
- **Sombreamento em natureza (Regra 3):** em `natureza`, exige `flatShading: true` ou normais de vértice alinhadas à normal da face (`< 3°`), senão `FAIL`; `fabricado` não exige `flatShading`.
- **Tamanhos G/M/P e densidade (Regra 5):** `a_ref = p95` das áreas das facetas (`G ≥ 40%`, `M 15–40%`, `P < 15%`). Na v0, `60/30/10%` fica em `AVISO` até A5; razão maior/menor `< 2,5×` em `natureza` com `≥ 24` facetas (`minFacetasParaReguaFirme`) é `FAIL` (Erro proibido nº 1).
- **OKLab/OKLCH (Regras 7–11):** matrizes de Björn Ottosson sobre paleta (sRGB) e cor efetiva (`material.color × vertexColor × instanceColor`). Na Regra 8, famílias de croma quase zero (`< 0,01`, ex.: `#c0c0c0` do SETAC²) mantêm `ΔL` obrigatório (`FAIL`) e tratam `Δmatiz` como `AVISO` (o matiz da sombra vem da luz, Regra 13). Na Regra 9, `> 35%` de ilhas unitárias ou cor dividida na mesma faceta coplanar reprova.
- **Determinismo (Regra 15):** compara buffers após perturbar `THREE.MathUtils.seededRandom`, testa ordem `(A,B)` vs. `(B,A)` e audita `seededRandom`/`Math.random()`.

## Limites da medição, tensões e contradições entre documentos

1. **Regra 3 (chanfro `0,3–0,8% H`) vs. Regra 6 (`nada < 0,5% H`):** medido na caixa chanfrada (`H = 750 px` desktop / `310 px` celular), chanfros de `0,3%` e `0,4% H` projetam cantos de `0,33% H` (`2,48 px`) e `0,44% H` (`3,31 px`) e reprovam na Regra 6; só `≥ 0,5% H` (`0,55% H` projetado, `4,13 px`) atende ambas. Enquanto a A5 não decidir, o guia orienta **chanfro útil de `0,5–0,8% H`** (`limites.mjs` inalterado).
2. **Regra 10 (`ΔE OKLab ≥ 0,02` claro / `≥ 0,015` sombra em `≥ 90%`):** no modelo do Anexo A, `pedra-boa` marcou `66,7%` claro / `92,9%` sombra e `caixa-fabricada-boa` `73,5%` claro / `83,3%` sombra. Pares simétricos ao sol (`n1·l ≈ n2·l`) e paredes verticais na sombra (`n1.y = n2.y = 0`) sem luzes locais zeram `ΔE` (e o Anexo A mede só `0,006–0,011` em verde oliva na sombra a `22–42°`). Limiares mantidos como `AVISO` até captura na cena real.
3. **Regra 5 (`60/30/10%` em peça isolada):** `pedra-boa` (`57,7/42,3/0,0%`, razão `13,14×`) e `caixa-fabricada-boa` (`83,1/10,0/6,9%`, razão `3245×`) mostram fragilidade em peça isolada pequena ou fabricada simples (`AVISO` até A5).
4. **Contradição SETAC² entre pesquisa e plano:** `docs/pesquisa-referencias-low-poly.md` usa `#FFE100` para o amarelo do SETAC², enquanto `docs/plano-galeria.md` (Fase 5) usa `#f5c802` (junto de teal `#008080` e cinza `#c0c0c0`). O guia v0 adota os hex do plano (`#008080`, `#c0c0c0`, `#f5c802`) sem alterar os outros documentos.
5. **Câmera do Quarto v0:** estimada em `264×240 px` (desktop) e `132×120 px` (celular); substituir pela matriz real na Fase 3.

## O que o gate NÃO garante (verificação humana e de cena)

- **Reconhecimento da silhueta em preto** (Regras 2 e 19): gate entrega 12 PNGs e marca `HUMANO`.
- **Estética, originalidade e autoria** (Regras 3 visual, 18 qualidade e 20): avaliação humana/crítico.
- **Regras de cena completa** (Regras 10 final, 12, 13, 14, 16 e 17) e **FPS/chamadas reais** em aparelho (P4/Fase 3).

## Fixtures e artefatos gerados

- `docs/gauntlet/a1/pedra-boa/` e `docs/gauntlet/a1/caixa-fabricada-boa/`: `PASS` (`12 PASS · 0 FAIL · 2 AVISO · 1 HUMANO`), `relatorio.json`, `relatorio.md` e 12 PNGs cada.
- 11 fixtures ruins em `tools/low-poly/pecas-teste/` reprovando cada uma exclusivamente pela regra-alvo (incluindo `face-invertida`, `casca-invertida`, `natureza-lisa` e `densidade-uniforme`).
