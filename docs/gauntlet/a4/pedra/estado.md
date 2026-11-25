# Estado — A4 Pedra (TraceFarm · Rodada 1)

Peça final implementada em `src/scripts/prototipo-a3/pecas/pedra.ts` (`criarPedra`, `criarPeca`, `ficha`, `paleta`, `semente`), sem alterar nenhum arquivo compartilhado. Gate da peça (`tools/gauntlet/a4-pedra-rodada.mjs`): **15/15 PASS** (`0,67 MB` em `rodada-1/`). Vitrine inteira (`a3-rodada.mjs` verificado em rodada temporária descartada): **24/24 PASS** (`9.670` triângulos totais, `24` draw calls, `0` interpenetrações em `26` sólidos, `0` z-fighting).

## Decisão manual e forma
- **Frase mínima:** `pedra = bloco baixo assentado no chão + 1 corte plano inclinado que limpa a face`.
- **Decisão manual:** poliedro convexo exato por recorte de semi-espaços (14 facetas na grande, 8 na pequena), massa baixa e deitada com **1 corte plano inclinado dominante** voltado ao sol (`dot ≈ 0,96`), ombros superiores assimétricos em dois planos, cintura reentrante em planos virados para baixo (gerando a faixa escura **só pela luz e geometria**, sem cor pintada) e base enterrada `0,30% H` no terreno (sem fresta e sem base plana aparente).
- **Família de sementes:** `pedra-grande-1` usa o estudo **B** (mais baixa e deitada) como principal; `pedra-grande-2` e as demais sementes variam continuamente entre **B** e **A** (mais cheia), alternando lado do corte e giro mantendo sempre a regra do corte único. Todas as **12 sementes** testadas passam sem fendas, degenerados ou pedras em pé (`sementes-vitrine.png`, `sementes-12.png`).
- **Cor:** paleta v0 (`pedra-abrigo`: `#d8d0c1` no grupo do corte principal e `#b5b1a3` no corpo), aplicada por **5 ilhas conexas de 2–4 faces** (`0%` ilhas unitárias, mediana `3` faces, `ΔL ≤ 0,026`, `ΔH ≤ 4,8°` — Regra 9 PASS).

## Medidas (`H = 1,05 m`)
| Item | Declarado / Faixa | Medido | Status |
|---|---|---|---|
| Caixa `pedra-grande-1` (L × A × P) | `12,50 × 8,00 × 10,50% H` (±0,5%) | `12,50 × 8,00 × 10,50% H` (erro `0,000%`) | PASS |
| Triângulos / draw calls (`pedra-g` / `pedra-p`) | `24–60` / `8–20` tris · `1` call | `42–44` tris (`14` facetas) / `18–20` tris (`8` facetas) · `1` call | PASS |
| Base no terreno (5 pedras na Vitrine) | Entra `0,10–0,40% H`, `0` fresta | `-0,30% H` (grandes) · `-0,165` a `-0,198% H` (pequenas) | PASS |
| Regressão Vitrine fora máscara pedra+sombra | `ΔE μ ≤ 0,005`, `p99 ≤ 0,02` | Aprox. `μ=0,00035, p99=0,0090` · Perto `μ=0,00072, p99=0,0129` | PASS |
| Sabotagens (`pedra.md`) | Sem corte / Erguida `+1% H` | Ambas **FAIL** comprovado (`corte=7,82%` / `delta=+0,70% H`) | PASS |

## Diferenças residuais para o estudo B (após 3 voltas visuais)
1. **Vinco escuro diagonal inferior-direito menos fundo que no estudo B:** num casco estritamente convexo com base larga assentada, a faceta direita sob a cintura recebe luz rasante da hemisférica sem formar a cunha côncava escura pintada no estudo; foi preservada a convexidade real para manter sombra física limpa em 360°.
2. **Proporção ligeiramente mais compacta no enquadramento isolado:** o estudo B foi estilizado com base mais alongada (~1,7× visual), enquanto a peça crava a caixa declarada em `medidas.ts` (`12,5 × 8,0 × 10,5% H`) para não invadir o tufo vizinho nem a borda da água na Vitrine.
3. **Sombra de contato no piso ausente na captura isolada:** o estudo desenha sombra azulada chapada sob a pedra; no modo `?peca=pedra`, `luz.ts` oculta o piso (`ocultarPiso: true`), então a sombra de contato aparece só dentro da Vitrine.

## Números propostos para a A5 (1 regra calibrada com motivo medido)
- **Regra 4 — `angulos.medianaNaturezaMaxGraus` (`tools/low-poly/limites.mjs`):** o gate `tools/low-poly/gate.mjs` deu **12 PASS · 1 FAIL (`angulos`) · 1 AVISO (`contraste-faces-vizinhas`)**. O único FAIL é `mediana = 60,5°` contra `20–45°` (com `0,0%` em `3°–12°`). Motivo medido (Gauss-Bonnet): num casco convexo fechado de `F` facetas, o ângulo diedro médio escala como `~218° / √F` — para `pedra-g` (`14` facetas) fica em `55–63°` e para `pedra-p` (`8` facetas) em `72–79°`. O teto v0 `45°` foi calibrado na fixture `pedra-boa` de 30 facetas; subdividir a pedra até 30 facetas viola o briefing (`8–14 pontos: pedra se faz com pouco`).
- **Proposta para A5:** calibrar `medianaNaturezaMaxGraus` por faixa de facetas/tipo — `20–65°` para `pedra-g` (`10–18` facetas) e `20–82°` para `pedra-p` (`6–10` facetas), mantendo `≤ 5%` em `3°–12°` rígido.

## Fraquezas conhecidas
- **Pedras pequenas (`pedra-p`, `18–20` tris):** estão no teto da faixa `8–20`; reduzi-las para `12–16` tris na A5 dá ainda mais folga mantendo o corte único.
- **Folga justa na Vitrine (`pedra-grande-1` e `pedra-apoio-2`):** os tufos vizinhos em `medidas.ts` ficam a ~`0,5–0,8% H` das bordas das pedras; não houve alteração em `medidas.ts`, mas na A5 vale afastar os dois tufos em `1% H` para abrir respiro visual.
- **Contraste em sombra no modelo Anexo A:** `88,9%` (`8/9` arestas em sombra `≥ 0,015`, meta `90%`, AVISO no gate low-poly; `100%` no lado claro).

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
node tools/gauntlet/a4-pedra-rodada.mjs 1
npx rolldown src/scripts/prototipo-a3/pecas/pedra.ts --format esm --external three --file node_modules/.cache/a4-pedra-gate/pedra.mjs
node tools/low-poly/gate.mjs node_modules/.cache/a4-pedra-gate/pedra.mjs
```
