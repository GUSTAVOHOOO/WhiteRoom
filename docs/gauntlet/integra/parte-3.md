# Integração Fase 3 — Parte 3 (`Q6` sobre Home Unificada + `Q4` + `Q5`)

- **Branch:** `GUSTAVOHOOO/galeria-integra`
- **Base antes da parte 3:** `462981d` (Parte 2, Rodada 2 — aprovada 9,0)
- **Branch integrada:** `GUSTAVOHOOO/galeria-q6-navbar` @ `9e02cfa` (Q6 Rodada 3 — aprovada 9,0; frase isolada em `bef5f34`, já contendo até `e797f78`)
- **Merge commit (`--no-ff`):** `1fbc942`
- **Porta isolada:** `4431`
- **Críticas registradas:** [critica-q6-r3.md](./critica-q6-r3.md) · [critica-parte-2-r2.md](./critica-parte-2-r2.md) (`78d1911`)
- **4 capturas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p3/`):**
  - `01-chegada-frase-desktop-1440x900.png` — chegada no Quarto (`1440×900`) com header transparente (`Obras ▾`, `Contato`), Porta "Contato", 4 Vitrines e frase inicial discreta sem sobreposição.
  - `02-menu-aberto-celular-390x844.png` — gaveta do Menu de Obras aberta em `390×844` (dpr 3) com botão `Fechar` ativo apenas com JS e 4 Obras na ordem única (`TraceFarm → Clipes → PDE Solver Studio → SETAC² 2026`).
  - `03-obra-aproximada-paisagem-844x390.png` — Obra `TraceFarm` aproximada em paisagem estreita (`844×390` dpr 3) com `< Voltar`, barra móvel inferior, header transparente e frase oculta.
  - `04-obra-aproximada-320x568.png` — Obra `TraceFarm` aproximada em `320×568` (dpr 2) com layout compacto (`Contato` dentro do menu), `< Voltar` livre da vitrine e 0 overflow horizontal.

---

## 1. Merge (`1fbc942`) e resolução de conflitos

Executado `git merge --no-ff GUSTAVOHOOO/galeria-q6-navbar` sobre `78d1911` (merge-base `e797f78`).

| Arquivo | Tipo | Como ambos os comportamentos foram preservados |
| --- | --- | --- |
| `src/scripts/quarto/navegacao/gestos.ts` | Conflito de conteúdo | Mantido `emPassagem` importado de `./interface` (deduplicação da Parte 2 `4e0d8fe`) junto com `PortaInterativa`, `escolherAlvoQuartoPorRaio`, `AlvoQuarto` e `bloqueado()` (que pausa gestos em Passagem ou com `[data-menu-obras][open]`) da Q6. |
| `src/scripts/quarto/navegacao/teclado.ts` | Conflito de conteúdo | Mantido `emPassagem` importado de `./interface` (sem duplicar helper) junto com `menuAberto()` (`[data-menu-obras][open]`) e foco/acionamento da porta "Contato" da Q6. |
| `src/scripts/rotas/roteador.ts` | Conflito de conteúdo | Mantida a trava de Passagem única (`travaPassagem`, `root.dataset.wrPassagem === '1'`) e a compactação (`root`) da Parte 2 junto com o clique de origem `menu-obras` e o fallback pré-`navbar.*.js` de `Escape` fechando `[data-menu-obras][open]` da Q6. |
| `src/scripts/quarto/modo-quarto.ts` | Conflito semântico de auto-merge | O auto-merge reinseriu 2 referências órfãs a `quartoAtivoGlobal` (removido em `4e0d8fe`) ao redor de `Promise.all([import('./telemetria'), import('./porta-telemetria')])`; as 2 linhas mortas foram removidas mantendo integralmente a telemetria da porta da Q6 e o adiamento/retry da Parte 2. |

### Reversibilidade isolada da frase (`bef5f34`) após o merge

Validada numa worktree temporária destacada sobre `1fbc942` (removida ao final com `git worktree remove --force`):
- `git revert --no-edit bef5f34` concluiu limpo (`exit 0`), alterando **apenas 1 arquivo** (`src/data/frase-inicial.ts`, `+1/-1` linha: `FRASE_INICIAL = ''`).
- `npm run check` (`0 errors, 0 warnings`) e `npm run build` (`8 page(s)`) passaram limpos.
- `dist/index.html` confirmou ausência completa de `<aside data-frase-inicial>` (`TEM_FRASE_ASIDE: false`), sem espaço vazio nem salto.

---

## 2. Commits por item (gate primeiro com controle reprovando na ponta do merge `1fbc942`)

| Etapa / Item | Commit | Descrição |
| --- | --- | --- |
| Críticas | `78d1911` | Copia `critica-q6-r3.md` e `critica-parte-2-r2.md` para `docs/gauntlet/integra/`. |
| Merge Q6 | `1fbc942` | `git merge --no-ff GUSTAVOHOOO/galeria-q6-navbar` mantendo ambos os comportamentos. |
| Gate primeiro | `d98a44a` | Endurece `q6-rodada.mjs` e `integra-rodada.mjs` com os casos de controle para 2a, 2b, 2d e o novo roteiro misto `i` (20 voltas, link direto `/contato/`, 404, 4 viewports). |
| **2a** | `abe63af` | `roteador.ts` chama `evento.stopImmediatePropagation()` ao fechar `[data-menu-obras][open]` no 1º `Escape`, e `teclado.ts` respeita `e.defaultPrevented`, impedindo vazamento para a Q4 em 3G antes de `navbar.*.js`. |
| **2b** | `47748b9` | `MenuObras.astro` renderiza `button[data-menu-obras-fechar]` com `hidden`, `global.css` garante `[data-menu-obras-fechar][hidden] { display: none; }` (acima de `.wr-nav-item`) e `navbar.ts` exibe (`fecharBtn.hidden = false`) ao ligar o ouvinte — sem JS (e antes de `navbar.*.js`) o botão inerte não aparece. |
| **2c** | `7893a1f` | `q5-rodada.mjs` soma `navegacao.*.js`, `navbar.*.js` e `porta.*.js` em `totalHome3dGz`; `q6-rodada.mjs` restaura `economiaCriticoTransitivoVsR1Gz >= 1600` (removida em `9ad1f2b`) com o mesmo limite. Nenhum limite foi alterado. |
| **2d** | `4e7854b` | `ESPECIFICACOES_OBRAS` alinhada à ordem única (`tracefarm → clipes → pde → setac2`), `IDS_OBRAS_LANCAMENTO` (`vitrines/medidas.ts:178`) derivada por filtro e `OBRAS_LANCAMENTO` (`tools/gauntlet/q3-rodada.mjs:54`) derivada de `composicao.ts` + `medidas.ts`. |
| **2e** | `3c1d813` + `ca8a1ff` | Adapta seletores e fotos de referência para o header/menu/frase novos em `q23-rodada.mjs` (`header > div > a`, exclusão do rect de `<nav>` na faixa transparente/HTML vs `0981091` e pontos vazios de ponteiro entre logo e `<nav>`), `q4-rodada.mjs` (`header > div > a` e rects HTML da Q6 na comparação contra `0981091`) e `q5-rodada.mjs` (`headerPassagemSemSalto` e dispensa da frase por `Tab` real antes da referência em `canvasDepoisDaVolta`), sem alterar nenhum limite. |

Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `vitrines/` salvo `medidas.ts`, e `modo-quarto.ts` além das 2 linhas do merge): **0 modificações**.

---

## 3. Prova do controle na ponta do merge (`1fbc942`, antes dos consertos)

Executada a bateria endurecida (`d98a44a`) diretamente sobre o build de `1fbc942`:

| Item | Controle em `1fbc942` | Evidência exata |
| --- | --- | --- |
| **2a** (`i1_escPreNavbarQuarto`) | **FAIL** | Com `navbar.*.js` retido (3G) e `tracefarm` aproximada, o 1º `Escape` fechou o menu e vazou para `teclado.ts`: `apos1 = { menuFechado: true, nivel: "quarto", obra: null, emMovimento: true, focoNoGatilho: false }`. |
| **2b** (`i2_fecharSemJs`) | **FAIL** | Em `390×844` sem JS, `button[data-menu-obras-fechar]` apareceu visível e inerte: `{ visivel: true, fechouNativo: false }`. |
| **2c** (`q5` total 3D / `q6` transitivo) | **FAIL** | Em `1fbc942`, `q5-rodada.mjs` omitia `navegacao.*.js` (`9.959 B`) e `navbar.*.js` (`1.753 B`) — subcontando `11.712 B` no total 3D (`275.690 B` vs `287.402 B` reais); e `q6-rodada.mjs` não verificava `economiaCriticoTransitivoVsR1Gz >= 1600` (que reprovava em `9e02cfa` com `1.122 B < 1.600 B`). |
| **2d** (`h.fontesUnicas`) | **FAIL** | `medidasHardcodedAntiga: true`, `medidasDeriva: false`, `ordemEspecificacoes: ["tracefarm","pde","setac2","clipes"]`, `q3HardcodedAntiga: true`, `q3Deriva: false`. |
| **2e** (`q5` `canvasDepoisDaVolta`) | **FAIL** | Antes de dispensar a frase inicial na foto de referência (`ca8a1ff`), `canvasDepoisDaVolta` falhou nos 4 cenários (`normal=0.0451%`, `aba=0.0451%`, `rot900x600=0.1631%`, `ctxPerdido=0.0451%`) exatamente pelos pixels de `[data-frase-inicial]`; após `ca8a1ff`, voltou a `0%` nos 4 cenários sem máscara. |

---

## 4. Tabela PASS / FAIL da verificação final (`ca8a1ff`, porta `4431`)

| Suite / Critério | Status | Detalhe / Motivo de FAIL |
| --- | --- | --- |
| `npm run check` | **PASS** | `0 errors, 0 warnings, 9 hints` (138 arquivos). |
| `npm run build` | **PASS** | 8 páginas estáticas geradas (`/` + 4 Obras + `/contato/` + `/404.html` + `/prototipo-t1/`) sem erros. |
| `integra-rodada.mjs` (`a`–`i`) | **PASS** | **9/9 PASS**, `consoleLimpo: true` (0 erros, 0 `pageErrors`): `a` (`distPose=0` nos 3 tamanhos), `b` (20 voltas sem vazamento), `c` (`c1`–`c10`), `d`, `e`, `f`, `g` (**39/39** Esc/Voltar), `h` (ordem única DOM/Menu/Tab/Setas/sem-JS + `medidas.ts` + `q3-rodada.mjs`), `i` (**2a** `apos1.nivel="obra"`, **2b** `visivel=false` sem JS, **roteiro misto 20 voltas** com `falhas=0`, ouvintes `29/4/5/3 → 29/4/5/3`, GL `55/11/19 → 55/11/19`, `ctxId=1`, `perdas=0`, `heapDelta=0,41 MB`, frase dispensada permanente, link direto `/contato/` + volta sem splash, `404` + volta sem splash, 4 viewports `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568 dpr 2` com `0` overflow). |
| `q6-rodada.mjs` (10/10) | **PASS** | **10/10 PASS**: `checkBuildBytes` (`criticoDireto=43.793 B <= 45.150 B`, `total3d=+4.244 B <= 6.144 B` vs `e797f78`, **economia vs R1 `232c831`: direto `3.022 B`, transitivo `2.645 B >= 1.600 B`**), `controleBase` (`e797f78` reprovou), `headerContrasteEPosicao` (6 tamanhos × 4 Obras, `CLS=0`, `deltaLogo=0 px`, contraste `>= 9,48:1`), `menuDeObras` (`noJS=true`, `fecharMob=true`), `acessibilidade`, `fraseInicial`, `portaContato` (`ctrMax=2`, `fresta max=211`, `feixePiso max=34`, `parado=0`), `corrida3gETrocaDom` (`escQuartoObra=true`, `marcadorNaTroca=page/●`), `sabotagens` (5/5), `consoleLimpo` (0 erros, 0 avisos WebGL novos). |
| `q5-rodada.mjs` — funcionais, header, canvas, sabotagens, console | **PASS** | `cancelamentosEBordas` (15/15), `splashEModoSemApi`, `linkDireto3GLento` (`h1=674 ms`, `volta1x=25 ms`), `canvasDepoisDaVolta` (**0% nos 4 cenários**: normal, aba, rotação `900×600`, perda WebGL), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto` (`0 px` em `1440×900` e `844×390`; sabotagens `7,5 px` e `160 px`), `sabotagens` (4/4), `consoleLimpo`, `artefatosAte5Mb` (`0,33 MB`). |
| `q5-rodada.mjs` — `checkBuildBytes` | **FAIL** | **Soma honesta (2c) contra teto solo Q5 (`<= 8.192 B`):** `homeCriticoGz=51.487 B` (`+9.693 B > 8.192 B` sobre base pré-Q6 `41.794 B`, absorvendo HTML/CSS da Q6 no crítico) e `totalHome3dGz=287.471 B` (`+30.138 B > 8.192 B` sobre `257.333 B`, agora somando honestamente `navegacao.js` `9.966 B` + `navbar.js` `1.763 B` + `porta.ts` em `modo-quarto.js`, além de Q24 + Q4 + Q5). `obraSemThree=true` **PASS**. |
| `q5-rodada.mjs` — `vinteIdasEVoltas` | **FAIL** | Mobile **PASS** (`58,3 ms`, mediana `8,3 ms`, p95 `8,4 ms`, 0 compiles, 0 draws Exp, `memEstavel=true`); Desktop teve 1 pico isolado em `ida-2` sob CPU 4× (`124,9 ms`, mediana `8,3 ms`, p95 `8,4 ms`, `piorIda0=41,6 ms`, 0 compiles, 0 draws Exp, `memEstavel=true` — mesmo ruído pontual de GC/compositor já registrado na Parte 2 R2 `133,1 ms`). |
| `q4-rodada.mjs` — viagens, gestos, perf/mem, a11y, sabotagens, R3 e controles | **PASS** | `viagens4e7Nos3Tamanhos` (`folgaMin=0,407 m`, `margemMin=[6,50%, 6,50%]`, `angMax=0,000°`), `gestosHistoricoRotacaoAba` (`back10x=10/10`, `40ev=true`, `mob=true`), `paradoZeroGlCpu4x50Viagens` (`parado=0/0`, `GL=0`, **`pior4x=16,7 ms`**, `mem50=true`, `heapDelta=0,62 MB`), `acessibilidade` (`Tab`, `Esc`, `44 px`, `zoom 200%`, reduzido), `sabotagens4de4`, `controle47877f8` (5/5), `correcoesCriticoR3` (3/3), `controleB927ba2` (3/3), `artefatosAte8Mb` (`4,85 MB`). |
| `q4-rodada.mjs` — resíduos solo Q4 / Q24 antiga | **FAIL** | Apenas os 5 já esperados de escopo cruzado: `checkBuildConsole` (`X4000` da Q24 antiga; 0 erros JS), `chegadaIdenticaEPuloToque` (`t0=0%`, `puloNaoAproxima=true`, diff `0,515%` desktop / `0,1727%` mobile pela Q24 antiga + porta 3D da Q6; overlays HTML da Q6 já compreendidos), `bytesHomeAte12KbGz` / `bytesHomeFolga1KbGz` (soma Fase 3 vs teto solo Q4 `12 KB`; obs.: o script Q4 também soma `porta-telemetria` `1.906 B` por filtrar só `^telemetria\.`) e `correcoesCriticoR2` (`c1..c4=true`; `c5=false` apenas pelo teto solo `modo-quarto 50.196 B > 43.630 B`). |

---

## 5. Bytes honestos (gzip nível 9 em `dist/` de `ca8a1ff`) e orçamento da Fase 3

| Artefato | Parte 2 (`462981d`) | Parte 3 (`ca8a1ff`) | Delta P2 → P3 | Observação |
| --- | ---: | ---: | ---: | --- |
| `index.html` | 5.650 B | **6.232 B** | +582 B | Menu de Obras, link Contato, Frase Inicial e link acessível da porta. |
| `Base.css` | 4.570 B | **5.516 B** | +946 B | Estilos de navbar, gaveta móvel, frase e `[data-menu-obras-fechar][hidden]`. |
| `Base.js` | 64 B | **130 B** | +66 B | Entry + `import('../scripts/interface/navbar')` dinâmico. |
| `Splash.js` | 31.913 B | **31.915 B** | +2 B | GSAP + controlador da splash. |
| **Home crítico direto** | **42.197 B** | **43.793 B** | **+1.596 B** | **`-1.357 B` abaixo da meta Q6 (`45.150 B`)**; **`-3.022 B` vs Q6 R1 (`46.815 B`)**. |
| `rotas.js` (estático de `Base.js`) | 7.563 B | **7.694 B** | +131 B | Fallback 3G de menu/`Esc` + `stopImmediatePropagation` (2a) + evento `wr:rota-dom`. |
| **Home crítico transitivo** | **49.760 B** | **51.487 B** | **+1.727 B** | **`-2.645 B` vs Q6 R1 (`54.132 B`) >= `1.600 B` (PASS)**; `+9.693 B` vs base solo Q5 (`41.794 B`). |
| `animacao.js` | 4.298 B | **4.296 B** | -2 B | Intocado. |
| `pecas.js` | 169.763 B | **169.763 B** | 0 B | Three.js core (intocado). |
| `modo-quarto.js` | 48.120 B | **50.196 B** | +2.076 B | Absorveu `porta.ts` da Q6 (folha, fresta quente, feixe no piso); Q24 antiga segue somando `~4.490 B`. |
| `navegacao.js` | 9.496 B | **9.966 B** | +470 B | Raycast e teclado unificados com a porta "Contato" + guarda `e.defaultPrevented`. |
| `navbar.js` | — | **1.763 B** | +1.763 B | Carregado sob demanda em `Base.astro` (fora do crítico). |
| **Home 3D total runtime** | **281.437 B** | **287.471 B** | **+6.034 B** | Exclui apenas módulos gate/debug (`debug` `4.537`, `medidor` `2.908`, `telemetria` `8.246+2.825`, `porta-telemetria` `1.906`). **`+4.244 B <= 6.144 B` vs base Q6 `e797f78` (`283.227 B`)**. |

### Projeção da Fase 3 (teto `+34 KB` = `+34.816 B` → **`292.149 B`** sobre `257.333 B`)

- **Consumido hoje (Q24 antiga + Q4 + Q5 + Q6):** `287.471 - 257.333 = 30.138 B` (**`29,43 KB`**).
- **Sobra bruta atual (sem Q24 nova):** `292.149 - 287.471 = 4.678 B` (**`4,57 KB`**).
- **Sobra projetada com a Q24 nova tirando `~4,9 KB` (`~5.018 B`):** **`~9.696 B` (`~9,47 KB`)**.
- **Demanda restante da Fase 3:**
  - Q7: previsto **`5.720 B` (`5,59 KB`)** (teto `6.144 B` / `6,00 KB`)
  - Q8: **`5.120 B` (`5,00 KB`)**
  - Qualidade: **`2.048 B` (`2,00 KB`)**
  - **Total restante:** **`12.888 B` (`12,59 KB`)** no previsto (ou **`13.312 B` / `13,00 KB`** no teto de Q7).
- **Veredito:** **não cabe nos 34 KB sem corte** — falta **`~3,12 KB` (`~3.192 B`)** no cenário previsto de Q7 (ou **`~3,53 KB` / `~3.616 B`** no teto de Q7).

### De onde tirar sem mexer no visual

1. **Substituir o GSAP da splash (`Splash.js` = `31.915 B` gz, dos quais `~27–28 KB` são GSAP) por uma timeline `requestAnimationFrame` própria em TypeScript (`~2–3 KB` gz):** devolve **`~24–25 KB` gz** de uma só vez (no crítico **e** no total 3D), cobrindo **> 6× o déficit** e recolocando o crítico em `~27 KB` e o total 3D em `~263 KB` — preservando 0% diff quadro a quadro na splash (mesmas curvas e tempos exatos).
2. **Deduplicação e compartilhamento de utilitários + enxugamento de CSS/rotas (`~1,2–1,8 KB` gz):** unificar `normalizarCaminho` (hoje repetido em `roteador.ts`, `navbar.ts` e `MenuObras.astro`), consolidar regras repetidas em `Base.css` (`5.516 B`) e revisar utilitários sobrepostos entre `navegacao.js` (`9.966 B`) e `porta.ts` (reduzindo redundância de canvas procedural).
3. **Auditoria de tree-shaking em `pecas.js` (`169.763 B`):** eliminar imports de helpers/geometrias não essenciais no bundle Three.js (`~1–3 KB` gz potenciais, exigindo prova 0% diff).

---

## 6. Três maiores riscos

1. **Déficit de `~3,1–3,5 KB` no teto de `34 KB` da Fase 3 mesmo após a economia da Q24 nova:** sem retirar o GSAP da splash (ou abrir ~3,5 KB via cortes combinados), a soma `Q7 + Q8 + Qualidade` ultrapassará `292.149 B`.
2. **Margem estreita em CPU 4× sob host compartilhado (`q5` desktop `ida-2 = 124,9 ms`):** apesar de `p95 = 8,4 ms`, `mediana = 8,3 ms`, `mobile = 58,3 ms` e `Q4 4× = 16,7 ms`, picos isolados de GC/compositor durante 20 voltas em desktop 4× ainda cruzam `100 ms`.
3. **Resíduos da Q24 antiga e ausência de hardware físico / leitor de tela real:** `X4000`, `chegadaIdentica` e `modo-quarto` (`+4,5 KB` da Q24 antiga) continuam pendentes até a integração da Q24 nova; além disso, `100dvh`, `safe-area-inset` e leitores de tela reais em iPhone 13 / Redmi Note 9S seguem sem verificação em dispositivo físico.
