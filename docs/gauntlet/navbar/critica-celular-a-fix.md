# Crítica Independente — Correção dos 3 Defeitos da Navbar Celular (`7f7df06..2edf9c7`)

**Veredito:** **PASS** · **Nota:** **9,5 / 10**  
**Escopo auditado:** `git diff 7f7df06..2edf9c7` em `galeria-navbar-celular` (commit `2edf9c7`, branch `GUSTAVOHOOO/galeria-navbar-celular`).

---

## 1. Resolução dos 3 defeitos

1. **Defeito 1 — Escopo de `header` para `body > header` (BLOQUEANTE na TraceFarm):** **Resolvido.**
   - `src/scripts/interface/folha-movel.ts:19-23,32-37,91-93,98`: todos os 15 seletores `header` / `header > div` / `header[data-obra='1']` passaram a `body > header...`.
   - `src/styles/global.css:23-26,47,85,87-89,92,94`: todos os 12 seletores `header` passaram a `body > header...` (incluindo `@media (prefers-reduced-motion: reduce)` na linha `94`).
   - Prova no gate: `tracefarm-r4-rodada.mjs --modo=completo` passou `R5 Item 3: PASS` nas 6 telas pequenas (`320x568`, `568x320`, `360x640`, `390x844`, `740x360`, `844x390`).

2. **Defeito 2 — Duplicação de `CONTATO` na Home mobile aberta + scrim cobrindo o cabeçalho:** **Resolvido.**
   - `src/scripts/interface/folha-movel.ts:21,25`: removido `z-index: 39` de `body > header > div > a` e `.wt, .wtc, .wv`. Todos os botões do cabeçalho (inclusive `CONTATO` sem `z-index` e `VOLTAR` com `z-index: 36` em `src/styles/global.css:51`) ficam atrás de `.wmf-scrim` (`z-index: 38`, `position: fixed; inset: 0; pointer-events: auto` em `folha-movel.ts:39-40`), enquanto `.wp` fica acima (`z-index: 40` em `folha-movel.ts:42`).
   - `tools/gauntlet/navbar-rodada.mjs:533-574,630-633,801-807,2043-2049,2110-2118`: adicionados `clicavel(el)`, `contatosClicaveis` (`contatosHeaderClicaveis === 0` e `contatosFolhaClicaveis === 1` na Home aberta) e `headerAtrasScrim`.

3. **Defeito 3 — `role="dialog"` / `aria-modal="true"` na folha só no celular e aberta + limpeza no gate:** **Resolvido.**
   - `src/scripts/interface/folha-movel.ts:257-264`: em `sync(ativo, aberto)`, aplica `role="dialog"` e `aria-modal="true"` em `pnl` apenas quando `ativo && aberto`; caso contrário (fechada ou desktop), remove ambos com `removeAttribute` e chama `limparArrasto()`.
   - `tools/gauntlet/navbar-rodada.mjs:742-743,797-798,880-888,3315-3330`: exige `role="dialog"` e `aria-modal="true"` aberta no celular, exige `null` fechada e no desktop (`folhaCheck`), e amplia `Sab 20` para validar ambos os atributos.
   - Limpeza de resíduos: removido o laço `if (!mob)` vazio (antes `navbar-rodada.mjs:886-893`) e o log `(${item1ReguaInfo.stContato?.nome})` em `navbar-rodada.mjs:2009`.

---

## 2. O gate foi afrouxado? (Análise + sabotagem)

- **Não abre brecha com folha fechada nem no desktop.** Em `tools/gauntlet/navbar-rodada.mjs:1050-1051`:
  ```js
  const cobertoPorFolhaOuScrim = (c) =>
      mob && dom.aberto && ((dom.folha && areaInter(c, dom.folha) > 1) || (dom.folhaScrim && dom.headerAtrasScrim));
  ```
  Fora do celular (`!mob`) ou com a folha fechada (`!dom.aberto`), retorna `false` e todo o cabeçalho segue medido com contraste `>= 7:1`. No celular aberto (`mob && dom.aberto`), só exclui o cabeçalho quando `.wmf-scrim` está presente e `headerAtrasScrim` confirma via `elementFromPoint` que logo, `OBRAS`, `CONTATO` e `VOLTAR` estão atrás do scrim/folha (`navbar-rodada.mjs:566-574`).
- **Sabotagem executada (revertida em seguida):** alterei temporariamente `src/scripts/interface/folha-movel.ts:25` (`color: #000` → `color: #e4e4e0` dentro de `@media (max-width: 599px), (max-height: 440px)`), rodei `npx astro build` e `node tools/gauntlet/navbar-rodada.mjs --somente-r2 --sem-build`:
  - **Resultado:** `NAVBAR GATE: FAIL (153.5s)` (exit `1`), `r2Item2Varredura: 106/115` com **9 falhas exclusivamente nos estados `-fechado`** (`390x844:aprox-{tracefarm,clipes,pde,setac2}-fechado` com `cr=1.12..1.22`; `844x390:aprox-{tracefarm,clipes,pde,setac2,porta}-fechado` com `cr=1.15..1.28`), provando que baixo contraste no cabeçalho com a folha fechada continua reprovando.

---

## 3. Cobertura de `body > header` vs `#tf-header`

- **Todas as rotas públicas** (`src/pages/index.astro`, `src/pages/contato.astro`, `src/pages/404.astro`, `src/pages/obras/[slug].astro`) usam `src/layouts/Base.astro:28,34`, onde `<Header />` (`src/components/Header.astro:9`) é filho direto de `<body>` → `body > header` seleciona 100% delas.
- **`#tf-header`** (`src/components/tracefarm/ExposicaoTraceFarm.astro:21`) está dentro de `<main id="wr-conteudo">` (`ExposicaoTraceFarm.astro:11`), que entra via `<slot />` em `Base.astro:37` (`body > main > header`). Logo `body > header` não casa com `#tf-header`.
- **Fora de `body > header`:** a única outra ocorrência de `<header>` em `src/` é `src/pages/prototipo-t1.astro:277` (`<body><main><header>`), página interna de conferência geométrica da logo que não usa `Base.astro`, é excluída de Tailwind (`@source not '../pages/prototipo-t1.astro'` em `src/styles/global.css:5`) e não carrega `navbar.ts`/`folha-movel.ts`.

---

## 4. Gates completos e orçamento de bytes (`dist/` gzip-9)

| Verificação | Resultado | Detalhes principais |
| :--- | :--- | :--- |
| `npm run check` | **PASS** | `0 errors`, `0 warnings`, `11 hints` pré-existentes (182 arquivos) |
| `npm run build` | **PASS** | 8 páginas estáticas em `1.74s` |
| `node tools/gauntlet/navbar-rodada.mjs` | **PASS** (`967.6s`) | Desktop `40/40`, Regra Nova `PASS`, Celular `33/33`, R2 `115/115` (`maxSalto=0.00px`, `contatos390=1/1`), R3 `71/71` × 7 viewports, R4/R5 `10/10`, SemJS/SemWebGL/Perf4x `PASS` (`med=0.3ms`, `p95=0.6ms`, `max=0.9ms`), Sabotagens `22/22 PASS`, `0` erros |
| `node tools/gauntlet/integra-rodada.mjs` | **PASS** | Itens `a..j` todos `PASS`, `consoleLimpo: true` (`0` erros / `0` pageErrors) |
| `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo` | **PASS** | `FINAL=PASS · erros=0`; Item 1..3 `PASS`; `R5 Item 1..3 PASS` nas 6 telas pequenas; Regressões R3+R2 `PASS` |

**Orçamento de bytes (`dist/` gzip-9):**
- **Crítico direto Q6:** `index.html` (`5.927`) + `Base.css` (`5.018`) + `Base.js` (`195`) + `Splash.js` (`31.911`) = **`43.051 B`** vs teto **`45.150 B`** (folga **`2.099 B`** — **PASS**).
- **Delta Navbar (`navbar-rodada.mjs`):** `totalHome3d = 282.941 B`, `deltaVsBase = +2.955 B` sobre `279.986 B` vs teto **`+4.096 B`** (folga **`1.141 B`** — **PASS**).
- **Fase 3:** `282.941 B` vs teto **`292.149 B`** (folga bruta **`9.208 B`**; mesmo somado ao chunk sob demanda celular `folha-movel.*.js` de `3.761 B`, resulta em `286.702 B`, `5.447 B` abaixo do teto — **PASS**).

---

## 5. Inspeção visual (celular fix + desktop 1440×900 dentro de obra)

- [home-390x844-folha-aberta.png](./celular-a-fix/home-390x844-folha-aberta.png): o scrim modal cobre e borra o cabeçalho (`WhiteRoom`, `OBRAS ^`, `CONTATO`); na folha em primeiro plano ficam nítidos `CATÁLOGO · 04 OBRAS`, `✕`, as 4 obras e o rodapé `CONTATO` / `VERSÃO SIMPLES`.
- [tracefarm-320x568.png](./celular-a-fix/tracefarm-320x568.png): `#tf-header` preserva altura compacta (~`50 px`), sem invadir a barra amarela nem `RASTREABILIDADE EM CONSTRUÇÃO / Seis etapas conectadas, da origem ao dossiê.`.
- [critico-1440x900-obra-aberta.png](./celular-a-fix/critico-1440x900-obra-aberta.png): captura tirada em `1440×900` dentro da obra `TraceFarm` com o menu aberto confirma que o desktop não mudou (`OBRAS`, `CONTATO`, `○ VOLTAR` alinhados no topo, `VERSÃO SIMPLES` no canto inferior esquerdo, coluna de 4 obras no canto inferior direito, `role=null`, `aria-modal=null`).

---

## 6. Observações menores (não bloqueantes)

1. **`tools/gauntlet/navbar-rodada.mjs:569` (brecha teórica no guarda de `headerAtrasScrim`):** `if (getComputedStyle(el).pointerEvents === 'none') return true;` faz com que um controle de cabeçalho que recebesse `pointer-events: none` e `z-index > 38` passasse em `headerAtrasScrim` e tivesse seu contraste ignorado. **O que fazer:** em endurecimento futuro, exigir `elementFromPoint` sobre o scrim/folha independentemente de `pointerEvents === 'none'` (verificando antes apenas visibilidade real).
2. **`src/scripts/interface/folha-movel.ts:39,257-259` (contorno translúcido e irmãos na árvore ARIA):** o scrim usa `rgba(23,23,23,.18)` com `blur(2px)`, deixando o `CONTATO` do topo ainda legível como vulto borrado, e os irmãos de `<details>` em `body > header` não recebem `inert`/`aria-hidden="true"` enquanto a folha modal está aberta (mitigado por `aria-modal="true"` e pela trava de foco `Tab`). **O que fazer:** opcionalmente aplicar `inert` nos irmãos do cabeçalho quando `ativo && aberto` caso deseje isolamento estrito de leitores de tela antigos.
