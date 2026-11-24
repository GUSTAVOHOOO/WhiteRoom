# A1 — Estado do guia low-poly v0 e gate automático

**Status:** pronto (v0). Todos os limites estão centralizados em `tools/low-poly/limites.mjs` para calibração em A4/A5. Relatórios e silhuetas das duas fixtures boas estão em `docs/gauntlet/a1/pedra-boa/` e `docs/gauntlet/a1/caixa-fabricada-boa/`.

## Decisões de método

- **Runtime leve (Node puro):** usa apenas `three` da raiz (geometria/matrizes) e `node:zlib` para codificar PNG grayscale de silhueta via rasterizador próprio com z-buffer. Sem navegador, servidor ou dependência nova no `package.json`.
- **Soldagem e facetas:** soldagem espacial por grade de 27 vizinhos (tol. `1e-4`) executada por malha/instância, evitando falsas arestas não-manifold entre sub-malhas que se tocam. Triângulos adjacentes com ângulo `< 3°` contra a normal da semente e distância ao plano `≤ 1e-3 H` fundem em **1 faceta** (cubo = 6 facetas, 12 arestas de `90°`).
- **Tamanhos G/M/P (Regra 5):** `a_ref = p95` das áreas das facetas; **G** `≥ 40%`, **M** `15–40%`, **P** `< 15%` de `a_ref`, com banda v0 de ±20 pp em torno de `60/30/10%`.
- **OKLab/OKLCH:** matrizes publicadas de Björn Ottosson, convertendo cores da paleta (sRGB) e cores efetivas da geometria (`material.color × vertexColor × instanceColor`, em linear-sRGB).
- **Variação por face (Regra 9):** agrupa facetas vizinhas de mesma cor (`ΔE ≤ 0,004`) em ilhas conexas; mais de `35%` de ilhas unitárias (ou cores distintas dentro de uma mesma faceta coplanar) reprova como sorteio por triângulo isolado.
- **Determinismo (Regra 15):** compara buffers após perturbar `THREE.MathUtils.seededRandom`, testa ordem `(A,B)` vs. `(B,A)` e audita o código-fonte contra `seededRandom` e `Math.random()`.

## Limites da medição e tensões encontradas na pesquisa (mantidos sem afrouxar)

1. **Regra 3 (chanfro `0,3–0,8% H`) vs. Regra 6 (`nada < 0,5% H`):** medido na caixa chanfrada (`H = 750 px` desktop / `310 px` celular), chanfros de `0,3% H` e `0,4% H` projetam cantos de `0,33% H` (`2,48 px`) e `0,44% H` (`3,31 px`), reprovando na Regra 6. Só a partir de `0,5% H` (`0,55% H` projetado, `4,13 px` desktop / `1,71 px` celular) um chanfro atende ambas.
2. **Regra 10 (`ΔE OKLab ≥ 0,02` claro / `≥ 0,015` sombra em `≥ 90%` das arestas):** no modelo simplificado do Anexo A (direcional `0,65` + hemisférica `0,35`), `pedra-boa` marcou `66,7%` claro / `92,9%` sombra e `caixa-fabricada-boa` marcou `73,5%` claro / `83,3%` sombra. Pares simétricos ao vetor do sol (`n1·l ≈ n2·l`) e paredes verticais na sombra (`n1.y = n2.y = 0`) recebem iluminação idêntica sem luzes locais (e o próprio Anexo A mostra verde oliva gerando só `0,006–0,011` na sombra entre `22°` e `42°`). O gate mantém os limiares e emite `AVISO` em peça isolada até a medição na cena real.
3. **Regra 5 (`60/30/10%` em peça isolada):** `pedra-boa` (`30` facetas) marcou `57,7/42,3/0,0%` (`razão 13,14×`) e `caixa-fabricada-boa` (`52` facetas) marcou `83,1/10,0/6,9%` (`razão 3245×`), pois planos lisos de peças fabricadas (Regra 3) naturalmente concentram `> 80%` da área. Mantido o alvo como `AVISO` até calibração em A4/A5.
4. **Câmera do Quarto v0:** estimada em `H = 240 px` (desktop `264×240`) e `H = 120 px` (celular `132×120`); substituir pela matriz real quando a Fase 3 travar a câmera do Quarto.

## O que o gate NÃO garante (verificação humana e de cena)

- **Reconhecimento da silhueta em preto** (Regras 2 e 19): o gate gera os 12 PNGs e marca `HUMANO`; pessoas julgam se o assunto é reconhecível.
- **Direção artística, originalidade e autoria** (Regras 3, 18 e 20): presença da ficha é automática, mas qualidade estética, chanfro visual, frase mínima útil e ausência de cópia de terceiros exigem pessoa/crítico.
- **Regras de cena completa** (Regras 10 final, 12, 13, 14, 16 e 17): acento em `5–10%` dos pixels, inventário de luzes, ausência de pós-processamento, movimento/`prefers-reduced-motion`, aprovação em cinza antes da cor e captura sem antisserrilhado na iluminação real.
- **Desempenho real:** FPS em aparelho e `renderer.info` no celular ficam para a fase de cena (P4/Fase 3).

## Fixtures e artefatos gerados

- `docs/gauntlet/a1/pedra-boa/`: `PASS` (`11 PASS · 0 FAIL · 2 AVISO · 1 HUMANO`), `relatorio.json`, `relatorio.md` e 12 PNGs.
- `docs/gauntlet/a1/caixa-fabricada-boa/`: `PASS` (`11 PASS · 0 FAIL · 2 AVISO · 1 HUMANO`), `relatorio.json`, `relatorio.md` e 12 PNGs.
