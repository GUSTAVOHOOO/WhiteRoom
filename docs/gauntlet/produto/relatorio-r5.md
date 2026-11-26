# TraceFarm "Entrar no Produto" — Rodada 5 (Telas Pequenas `dpr 3`)

- **Branch:** `GUSTAVOHOOO/galeria-tracefarm-produto`
- **Base da rodada:** `f5a74ed` (r4, sobre `6df5374`)
- **Porta de validação:** `4532` (nunca `4533`)
- **Arquivos proibidos:** 0 alterações em `src/scripts/palco/`, `src/scripts/quarto/`, `src/scripts/tracefarm-produto/*.ts` e `src/components/tracefarm/ExposicaoTraceFarm.astro`. Apenas CSS (`tracefarm-produto.source.css` + compilado `public/assets/tracefarm/tracefarm-produto.css`), gate (`tools/gauntlet/tracefarm-r4-rodada.mjs`) e registros de prova.
- **Cópia do dono atualizada:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/r1/site` (`npm run build` + cópia integral de `dist/`, 38 arquivos).

---

## 1. Cadeia de commits da Rodada 5

1. `0a1e696` — `docs(tracefarm): arquiva critica da rodada 4 em rodada-4/critica.md`
2. `96f9109` — `test(tracefarm): estende gate r4 para telas pequenas r5 e prova controle na f5a74ed`
3. `8bbb535` — `fix(tracefarm): elimina colisao de .tf-spec-tag e .tf-ruler-cap em telas pequenas (item 1)`
4. `e57ee73` — `fix(tracefarm): contem passaporte HTML sem vazar QR ou rodape em telas pequenas (item 2)`
5. `c789d9b` — `fix(tracefarm): ajusta Caminho, SEO e Painel em telas pequenas sem cortes (item 3)`
6. `2daaeb3` — `test(tracefarm): ajusta rota de sabotagem sem JS e checagem de fundo SVG no gate r5`
7. `784fbea` — `fix(tracefarm): preserva espaco de linha FLIP em 844x390 no Caminho`
8. `6bb6cf3` — `test(tracefarm): usa scroll instantaneo entre atos na medicao de roda`
9. `4fd419f` — `fix(tracefarm): afasta cota 0 px da capa aberta em telas pequenas`
10. `5761b6e` — `test(tracefarm): aguarda entrada beat-in antes das capturas r5`
11. `b844b04` — `fix(tracefarm): ajusta espacamento interno de .tf-pp-page para 320x568 sem JS`
12. *(commit final)* — `docs(tracefarm): registra provas e relatorio da rodada 5`

---

## 2. Prova do controle (`f5a74ed` reprovando antes das correções)

Arquivo bruto: [`rodada-5/controle-f5a74ed.json`](./rodada-5/controle-f5a74ed.json).

| Verificação na base `f5a74ed` | Controle | Observado na `f5a74ed` |
|---|---|---|
| **Item 1** · `.tf-spec-tag` × `.tf-ruler-cap span` (`heroP=0,74` nas 6 telas `dpr 3`) | **FAIL** | **FAIL** — `929 px²` em `568×320`, `185 px²` em `390×844`, `179 px²` em `320×568`, `37 px²` em `360×640`; e `overlapStageRuler=1411..1432 px²` em `740×360` e `844×390` |
| **Item 2** · `.tf-pp-page` sem vazar QR/rodapé (`noJS`, `reducedMotion`, `loseContext`) | **FAIL** | **FAIL** — vazamento de `+39 px` (`568×320` sem JS), `+25 px` (`390×844` `loseContext()` em `0,50`), `+143 px` (`320×568`), `+65 px` (`360×640`); `.tf-pp-lot` quebrando em 2 linhas |
| **Item 3** · `min-width: 44rem` cortando Caminho, SEO e Painel Dev | **FAIL** | **FAIL** — em `568×320`: Painel em 1 coluna (`panelP=0,72` empurra painel escuro atrás do header e corta embaixo, `11` cortes) e Caminho (`journeyP=0,25` corta `04–06` e oculta `07`, `9` cortes); cortes também em `320×568`, `360×640`, `390×844`, `740×360` e `844×390` |

---

## 3. Correções aplicadas em CSS (`tracefarm-produto.source.css` + `tracefarm-produto.css`)

1. **Item 1 (`8bbb535`):** Deu `line-height: 1.1..1.15` explícito a `.tf-ruler-cap span`, ajustou `top` da régua e reservou folga vertical em `.tf-stage-wrap` / `.tf-h1-wrap` no retrato (`<= 48rem`), retrato curto (`orientation: portrait and max-height: 44rem`) e paisagem compacta (`orientation: landscape and max-height: 34rem`), zerando sobreposição tanto contra `.tf-spec-tag` quanto contra `.tf-stage` nas 6 telas.
2. **Item 2 (`e57ee73`, `4fd419f`, `b844b04`):** Moveu os overrides de `.tf-pp-page`, `.tf-pp-cover-*` e `.tf-pp-back-*` do retrato para depois das regras base (resolvendo precedência de cascata), aplicou `overflow: hidden` em `.tf-pp-page` com escala proporcional em `@media (max-width: 48rem)`, `@media (orientation: portrait) and (max-height: 44rem)` e `@media (orientation: landscape) and (max-height: 34rem)`, fixou `.tf-pp-lot` com `white-space: nowrap; flex-shrink: 0` e afastou `.tf-passport-dims` (`0 px`) da capa aberta.
3. **Item 3 (`c789d9b`, `784fbea`):** Moveu `.tf-split-panel { grid-template-columns: repeat(2, 1fr) }` para `@media (orientation: landscape) and (max-height: 34rem)` (incluindo `568×320`), manteve `.tf-hero-divider` e espaçamento FLIP (`gap: 0.6rem 0.75rem`) em `min-width: 44rem` para `844×390`, compactou Caminho (grade `2×3` com `grid-auto-rows: 1fr` no retrato e `3×2` em paisagem), SEO (`2×2` tópicos) e Painel Dev para caberem inteiros entre cabeçalho e borda inferior nas 6 telas pequenas.

---

## 4. Tabela final PASS / FAIL

Arquivos completos: [`rodada-5/resultado-completo.json`](./rodada-5/resultado-completo.json), [`rodada-5/integra-final.json`](./rodada-5/integra-final.json), [`capturas/folha-20-momentos.png`](./capturas/folha-20-momentos.png).

| Gate / Verificação | Status | Métricas medidas na ponta final |
|---|---|---|
| `npm run check` (`astro check`) | **PASS** | 0 erros, 0 avisos (144 arquivos) |
| `npm run build` (`astro build`) | **PASS** | 8 páginas estáticas em `1,84 s` |
| **R5 Item 1** · 6 telas (`320×568`, `568×320`, `360×640`, `390×844`, `740×360`, `844×390`, `dpr 3`) + `noJS` + `reducedMotion` + sabotagem | **PASS** | `overlapSpecRuler=0 px²` e `overlapStageRuler=0 px²` em todas as telas e momentos (`0`, `0,50`, `0,74`, `0,86`); sabotagem reprova (`881 px²`) |
| **R5 Item 2** · Reserva HTML `.tf-pp-page` (`noJS`, `reducedMotion`, `loseContext` em `0,50`/`0,74`) nas 6 telas `dpr 3` + sabotagem | **PASS** | `maxOver=0`, `scrollOverH=0`, `scrollOverW=0`, `lotUmaLinha=true`, `coverOk=true`, `backOk=true`, `bookDentro=true`, `overflowX=0`; sabotagem reprova (`+106 px` em `568×320` sem JS, `+9 px` em `390×844` WebGL perdido) |
| **R5 Item 3** · Caminho, SEO, Painel/Dev e Fechamento (`scroll-ativo`, `noJS`, `reducedMotion`) nas 6 telas `dpr 3` + sabotagem | **PASS** | `clippedCount=0`, `overflowX=0`, `twoColsPanel=true` nas 3 paisagens (`568×320`, `740×360`, `844×390`), `journeyOverlap=0`, `wfOverlap=0`; sabotagem reprova (`panel72TwoCols=false`, `panel72Clipped=4`, `jrn25Clipped=6`) |
| **R4 Itens 1, 2, 3** (perda WebGL + `844/740/568 dpr 3` + Marketing FLIP `0 px²` & Dev H2) + sabotagens | **PASS (3/3)** | `avisosWebgl=0`; `844/740/568 dpr 3` `ok=true`; Marketing `maxOverlapPx2=0`, `h2Cortado=false`, `fantasmaDev=false`; todas as sabotagens reprovam |
| **Regressões R3+R2 + Rolagem por ato** | **PASS** | Desktop Morph **113,8 fps**, Scroll **120,2 fps**; Mobile 4× Morph **49,2 fps** (`p50=8,5 ms`), Scroll 3D **72,8 fps**; rolagem por ato (`hero`, `journey`, `seo`, `panel`): roda **3,09%**, trackpad **4,94%**, `PageDown=787 px`; 0 rAF parado; 10 voltas `contextoId=1`, `leakedOverlays=0`; 3G `H1=763 ms < Three 4.759 ms` |
| **`integra-rodada`** (`a`–`j`, porta `4532`) | **PASS (10/10)** | Todos os itens `a`–`j` `ok=true`, `20` voltas mobile DPR 3 (`falhas=0`, `glEstavel=true`), `consoleLimpo=true` (0 erros) |

---

## 5. Riscos residuais

1. Na captura direta de `/obras/tracefarm/` com entrada rápida (`< 700 ms`), a animação CSS `tf-beat-in` do copy de abertura ainda está em curso (comportamento original preservado; o gate de captura aguarda `750 ms` após entrada direta).
2. Orçamento legado Q5 (`1/10` e `2/10`) permanece fora do escopo desta rodada CSS (já documentado na r4; `0 B` adicionados ao pacote crítico do Quarto).
