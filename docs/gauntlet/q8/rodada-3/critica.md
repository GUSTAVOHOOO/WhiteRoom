# Q8 — Crítica da Rodada 3 (FAIL 8,2)

**FAIL (8,2/10; PASS exige >= 8,5 e nada que o dono aponte de primeira).**
Auditada a ponta `764e9f8` (código `b0cd2d8`, rodada 3 sobre `a7e307b`, base `4ea7185`), com inspeção de diff, `git merge-tree` contra `4f8d6ad` (`GUSTAVOHOOO/galeria-integra`) e `8907c8d` (`GUSTAVOHOOO/galeria-navbar`), execução completa de `q8-rodada.mjs 3`, `q6-rodada.mjs 3`, `integra-rodada.mjs` na porta `4428` e bateria independente em 10 viewports (`1440×900`, `1103×848`, `390×844 dpr 3`, `390×664 dpr 3`, `375×667 dpr 2`, `360×640 dpr 3`, `320×568 dpr 2`, `844×390 dpr 3`, `568×320 dpr 2`, `720×450`) com capturas em tamanho cheio.

## Falhas (da mais grave para a menos grave)

1. **[UX celular / Legibilidade e caixa solta] Rótulo de 10 px em 2 linhas e caixa branca flutuante em `<= 374,98 px` e `max-height: 700 px` ([global.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q8-simples/src/styles/global.css#L385-L400)):**
   - Para caber ao lado da barra móvel em `320×568`, `.wr-btn-simples` vira uma caixa quadrada `44×46 px` (`padding: 0`, `border: 1px solid rgb(23 23 23 / 0.2)`, `background: rgb(250 250 248 / 0.82)`) colada na borda inferior direita (`right: 2px; bottom: 12px`), com texto `"Versão\nsimples"` em **`10 px`** (`0.625rem`, `line-height: 1.15`).
   - **Não é legível:** `10 px` fica abaixo do piso de `12–14 px` usado no restante da galeria (etiqueta `12 px`, Voltar `13 px`, botão normal `14 px`) e as letras quase encostam na borda lateral da caixa (~3 px de folga).
   - **É uma caixa branca solta e quase encosta na barra móvel:** em `320×568` com `PDE Solver Studio` aproximada, `[data-nav-barra-movel]` (`maxX = 272,7 px`) fica a apenas **`1,3 px`** do botão (`minX = 274 px`), quebrando a simetria da barra centralizada.
   - **Escopo excessivo de `(max-height: 700px)`:** essa regra rebaixa também `375×667` (iPhone SE), `360×640` (Android) e até **`390×664`** (iPhone 13 no Safari com barras visíveis), mesmo havendo espaço limpo no topo esquerdo (`14 px`, `114×44 px`, `0 px²` colisão, contraste `17,15:1` como em `390×844`).
2. **[Regressão de peso] `q6-rodada.mjs 3` reprovou no teto de bytes (`FAIL 9/10`):**
   - Os `+96 B` gz acrescentados na R3 (`+84 B` em `Base.css`, total `+1.993 B` vs `4ea7185` — a apenas `7 B` do teto `+2.000 B` da Q8) elevaram `total3d` sobre `e797f78` de `+6.141 B` (R2) para **`+6.237 B`**, rompendo o limite `+6.144 B` da Q6 por **`+93 B`**. (`q6-rodada.mjs` não foi reexecutado pelo construtor na R3.)
3. **[Integração futura com Navbar Parede `8907c8d`] Conflito direto em `Header.astro` e colisão de `30 px` no celular estreito:**
   - Em `764e9f8`, `<AlternadorModo />` foi colocado fora de `</header>` em [Header.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q8-simples/src/components/Header.astro#L3-L42). `git merge-tree --write-tree 764e9f8 8907c8d` gera **3 conflitos**: `src/components/Header.astro`, `src/scripts/interface/navbar.ts` e `src/styles/global.css`.
   - Na Navbar Parede (`8907c8d`), `.wmb` (régua móvel inferior) tem `~288 px` centrada (`x = 16..304` em `320 px`) e `.wv` (`Voltar`) desce para `bottom: 12px; left: 16px`: o quadrado `x = 274..318` em `320×568` **colidirá em `30 px`** com `.wmb`.
   - **Onde deve morar:** na base sem tocar `Header.astro`, em `src/layouts/Base.astro` (que a spec bloqueou durante a Q8 solo); e na integração com a Navbar Parede (`8907c8d`), **dentro do sistema da própria Navbar Parede** (no desktop em canto livre; no celular `>= 360 px` no topo esquerdo, agora livre com `Voltar` embaixo; e em `<= 350 px` dentro do `<header>` ao lado de `Obras`, onde `Contato` já é movido para dentro do menu, eliminando a caixa de `10 px` no rodapé).

## O que mudou na R3 e passou na verificação

- **Item 1 (Entrada direta e volta ao Quarto — PASS):** `<AlternadorModo />` em `Header.astro:3,42` (removido de `index.astro`) sobrevive a entrada direta, reload e `Back`/`Forward` em `/obras/tracefarm/`, `/obras/clipes/`, `/contato/` e `/404/` voltando por `Voltar`, logo ou `Esc`; permanece único (`qtd = 1`), fora de `<header>` e oculto (`display: none`) fora de `html.quarto-ativo`.
- **Item 2 (`390×844` com Obra aproximada — PASS):** em `390×844` (chegada e todas as 4 Obras), o botão fica visível no topo esquerdo (`114×44 px`, `14 px`, véu translúcido + fio inferior, `0 px²` colisão, contraste `17,15:1`, clicável com Obra aproximada).
- **Item 3 (`pendPop` e `?simples=1` — PASS):** [navegacao/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q8-simples/src/scripts/quarto/navegacao/index.ts#L328-L330) resolve `pendPop` em `rodarFade` (`233 ms` no gate; clique real em `[data-nav-voltar]` e interrupção a `60 ms` no meio do fade resolveram limpo); [modo-simples.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q8-simples/src/scripts/modo-simples.ts#L103-L110) preserva `?simples=1` e `wr_modo_simples` em erro de rede (inclusive após reload) e só limpa após retry bem-sucedido (`ctxId = 1`).
- **Item 4 (11 sabotagens e integridade dos limites — PASS):** nenhum limite anterior foi afrouxado em [q8-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q8-simples/tools/gauntlet/q8-rodada.mjs); as 4 novas mutações (`Sab 8..11`) são reais (HTML SSR, CSS, JS de navegação e JS de modo simples) e todas as `11/11` são pegas. (Nota: o gate aceita `background != transparent/white` e não checa tamanho de fonte mínimo nem folga mínima até a barra móvel.)
- **Itens R2 preservados (sem regressão):** movimento reduzido ao vivo (olhar, arrasto, foco, Obra aproximada, Exposição, celular), perda permanente de WebGL, 10 alternâncias (`ctxId = 1`, `0` desenhos em pausa), versão simples HTML sem JS/WebGL, contraste `7,72:1` e `@media print`.

## Veredito dos gates e medições

- **`q8-rodada.mjs 3`:** **PASS 9/9** (`controleBase` `4ea7185` reprova `5/5`, `11/11` sabotagens, `0` erros console/WebGL).
- **`integra-rodada.mjs`:** **PASS 9/9** (`a..i`, `consoleLimpo = true`, 20 voltas mistas com `wL 32→32`, `heapDelta = 0,41 MB`).
- **`q6-rodada.mjs 3`:** **FAIL 9/10** — `checkBuildBytes: FAIL` (`total3d = +6.237 B > 6.144 B` sobre `e797f78`).
- **Bytes medidos vs `4ea7185`:** Home 3D total **`+1.993 B` gz** (`287.471 → 289.464 B`, teto `+2.000 B`); crítico direto **`+705 B`** (`43.793 → 44.498 B`); crítico transitivo **`+938 B`** (`51.487 → 52.425 B`); `Base.css` `+84 B` vs R2 (`5.628 → 5.712 B`).
- **Merge-tree com `GUSTAVOHOOO/galeria-integra` (`4f8d6ad`):** **1 conflito apenas** (`src/scripts/interface/navbar.ts`, esperado pela remoção de `FraseInicial`/`IDIOMAS_DISPONIVEIS` na integra); `index.astro`, `Header.astro`, `modo-quarto.ts`, `navegacao/index.ts` e `global.css` auto-mesclam.
- **Sem conferir:** aparelhos físicos reais (iPhone 13 / Redmi Note 9S) e build combinada pós-merge com `4f8d6ad` + `8907c8d`.
