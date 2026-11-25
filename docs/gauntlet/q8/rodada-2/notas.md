# Q8 — Rodada 2: Correções da crítica (nota 7,5 → 9/9 Q8, 9/9 Integra, 10/10 Q6)

- **Branch:** `GUSTAVOHOOO/galeria-q8-simples`
- **Base:** `4ea7185` (`GUSTAVOHOOO/galeria-integra` — Parte 3)
- **Ponta anterior (reprovada 7,5):** `a71304d` (crítica registrada em `docs/gauntlet/q8/rodada-1/critica.md`)
- **Ponta de código verificada:** `75c6037`
- **Porta isolada:** `4428`
- **Capturas inspecionadas em tamanho cheio (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q8-r2/`):**
  - `quarto-{1440x900,1920x1080,390x844,844x390,720x450,320x568}.png` (6 PNGs)
  - `simples-{1440x900,1920x1080,390x844,844x390,720x450,320x568}.png` (6 PNGs)
  - `impressao-1440x900.png` (1 PNG de `@media print` com 3D ativo)

---

## 1. Commits por item e prova do controle na `a71304d`

Todos os 5 itens foram testados **antes** dos consertos contra a `a71304d` (`docs/gauntlet/q8/rodada-2/controle-a71304d.json`), provando reprovação em 5/5 antes e aprovação após cada commit:

| Item / Etapa | Commit | Controle em `a71304d` (FAIL) | Resultado após conserto (PASS) |
| --- | --- | --- | --- |
| Crítica R1 | `30c0ee6` | — | Registra crítica da rodada 1 em `docs/gauntlet/q8/rodada-1/critica.md`. |
| **Item 1** — Movimento reduzido ao vivo | `2ad6f6c` | `yaw -23,5° → 0°`; arrasto `-8,9° → 0°`; celular `clipes → tracefarm`; simples→3D `nRed=false` (`936 ms`); exposição→3D `nRed=false` (`1.003 ms`). | `yaw -24,75° → -24,75°`; arrasto `-29,08° → -33,10°`; foco teclado preservado (`tracefarm`); celular `clipes → clipes`; simples→3D `nRed=true` (`227 ms`); exposição→3D `nRed=true` (`227 ms`). |
| **Item 2** — WebGL perdido, `?simples` e rede | `ec844fe` | `isContextLost=true` ainda exibia `"Ver em 3D"` e abria tela branca (`quarto-ativo=true`); `?simples` disparava troca fantasma (`mesmoMain=false`, `navDelta=1`, `#wr-anuncio` sobrescrito); erro de rede marcava `wrSemWebgl=1` sem retentativa. | `isContextLost` oculta/desabilita `"Ver em 3D"` e cai para HTML sem tela branca; `?simples` limpo com `mesmoMain=true`, `navDelta=0` e `#wr-anuncio="Quarto em 3D ativado."`; erro de rede mantém botão ativo, exibe mensagem própria e permite retentativa bem-sucedida (`ctxId=1`). |
| **Item 3** — Contraste `>= 4,5:1` e `@media print` | `a288501` | `"SOFTWARE HOUSE"` `2,65:1` (`rgb(205,144,22)`) e mais 3 textos ocre pequenos (`Obra`, `WhiteRoom`, `404`) `< 4,5:1`; `@media print` mantinha `<main>` `1×1` recortado e canvas visível. | Todos os 4 textos pequenos (`index.astro`, `ExposicaoCasca.astro`, `contato.astro`, `404.astro`) em `text-carbono/75` medindo **`7,72:1`** no pixel; `@media print` exibe `<main>` (`1024×887`) + header sólido e oculta canvas/HUD/botões de modo. |
| **Item 5** — Ponto único e peso | `d25a1fd` | `AlternadorModo` duplicado em `MenuObras.astro` com `.wr-nav-item`/`.wr-menu-link`, regra de desvio da frase (`max-height: 440px`) e `+1.899 B` (1 B de folga na Q6). | `MenuObras.astro` revertido à `4ea7185`; `AlternadorModo.astro` em ponto único autocontido (`.wr-btn-simples`, sem classes do menu e sem desvio da frase); enxugamento geral. |
| **Item 4** — `envolverMiniMundos` + `q8-rodada.mjs` | `a7c58d0` | `envolverMiniMundos` morto sem chamador em `modo-quarto.ts`; gate sem sabotagens de código, sem exigir `focoNoSimples` em `ok` e sem testar `@media print`. | `envolverMiniMundos` removido; gate atualizado com 7 sabotagens reais por mutação de código, `focoNoSimples` obrigatório, `@media print`, contraste no pixel, 10 alternâncias e matriz de 6 cenários de estresse + perda de contexto. |
| Ajuste final (estresse + 320px + bytes) | `75c6037` | Estresse detectou `palco` sem cena após cancelar splash na chegada e sobreposição em `320×568` com Obra aproximada; peso `+1.910 B`. | `garantirERetomarQuarto` checa `!palco?.obterCenaAtiva()`; `.wr-btn-simples` recolhe sob Obra aproximada em `<= 639,98px` (`0 px²` em 6/6 tamanhos); peso final **`+1.897 B`** (`-2 B` vs R1). |

---

## 2. Alteração mínima em `src/scripts/quarto/navegacao/index.ts` (zero conflito com `3691076`)

Para ler `prefers-reduced-motion` ao vivo sem recriar a navegação (evitando zerar `yaw`/arrasto/foco/Obra em foco), foram alteradas apenas 5 linhas isoladas em `src/scripts/quarto/navegacao/index.ts`:
- Linhas 92–94: `const reduzido = ...` → `const mqlRed = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null; const ehReduzido = (): boolean => (mqlRed ? mqlRed.matches : Boolean(opcoes?.movimentoReduzido));`
- Linhas 209 (`atualizarPorta`), 360 (`viajar`), 434 (`enquadrarMovel`) e 697 (`_t[0]`): `reduzido` → `ehReduzido()`.

Verificado contra `git diff 4ea7185..3691076 -- src/scripts/quarto/navegacao/index.ts` (`GUSTAVOHOOO/galeria-qualidade`): nenhuma dessas linhas é tocada pela branch de qualidade (zero conflito de merge). Em `src/scripts/quarto/modo-quarto.ts`, `sincronizarMovimentoReduzido()` atualiza o estado/dataset no evento `change` e também em `retomar()`, sem jamais recriar `nav`.

---

## 3. O que mudou em `tools/gauntlet/q8-rodada.mjs` (linha a linha, sem afrouxar nenhum limite)

Nenhum limite anterior foi afrouxado; vários ficaram mais estritos:
- **Linhas 55–57:** `TETO_BYTES_GZ` apertado de `5120 B` para **`2000 B`** (`ALVO_BYTES_GZ = 2000 B`); adicionada `META_CONTRASTE_TEXTO = 4.5`.
- **Linhas 262–347:** adicionados `lumRel`, `medirContrastePixel` (medindo pixels reais da captura via `sharp` sobre o `Range` do texto) e `medirImpressao` (`media: 'print'` com `html.quarto-ativo`).
- **Linhas 853–868:** adicionadas **10 alternâncias consecutivas** 3D ↔ simples validando `contextoId === 1`, `perdas === 0`, `0` splashes extras e `palco.pausado === true` a cada pausa.
- **Linhas 961–991:** `urlDireta` (`/?simples=1` → `"Ver em 3D"`) passou a exigir `search === ''`, `mesmoMain === true` (mesmo nó DOM `<main>`), `anuncio === 'Quarto em 3D ativado.'` e `navDelta === 0`.
- **Linhas 1022–1113:** adicionados `contextoPerdidoRes` (`isContextLost` permanente sem tela branca) e `falhaRedeRetryRes` (aborto da 1ª carga de `modo-quarto*.js`, `wrSemWebgl !== '1'`, mensagem própria, retentativa 2ª carga com `ctxId === 1`).
- **Linhas 1210–1370:** `reduzidoAoVivo` passou a validar preservação de `yaw` (`|Δ| < 0,5°`), foco de teclado, arrasto em curso durante troca ao vivo, retorno simples→3D (`<= 450 ms`), retorno Exposição→3D (`<= 450 ms`) e celular `390×844` preservando `obraEnquadrada`.
- **Linhas 1390–1585:** seção 6 adaptada ao ponto único (`qtdBtns === 1`, `[data-btn-modo-simples]`), medindo `0 px²` contra Vitrines (chegada + 4 Obras aproximadas), plaquetas, `Voltar`, `Header` e `barraMovel` (sem exigir desvio da frase do rodapé, conforme instrução); `tabEntreModos.ok` passou a exigir **`aposEnterSimples.focoNoVer3d && aposEnter3d.focoNoSimples`** diretamente; adicionados `contrasteEImpressao` (4 páginas `>= 4,5:1` + `@media print` + captura `impressao-1440x900.png`).
- **Linhas 1600–1815:** nova seção **7/9 `cenariosEstresse`** testando alternância 3D ↔ simples e perda permanente de contexto WebGL em cada cenário: chegada, Passagem, Obra aproximada, menu aberto, aba oculta e rede lenta.
- **Linhas 1817–2030:** nova seção **8/9 `sabotagens`** com **7 mutações reais** via `page.route` nos bundles servidos (`navbar*.js`, `rotas*.js`, `navegacao*.js`, `Base*.css`), exigindo 7/7 detecções pelo próprio medidor do gate: `sabContextoPerdido`, `sabPausaPalco`, `sabMovimentoReduzido`, `sabContrasteOcre`, `sabImpressao`, `sabReplaceFantasma`, `sabErroRede`.

---

## 4. Tabela PASS / FAIL (`75c6037`, porta `4428`)

| Suite / Critério | Status | Evidência |
| --- | --- | --- |
| `npx astro check` | **PASS** | `0 errors, 0 warnings, 9 hints` (141 arquivos). |
| `npx astro build` | **PASS** | 8 páginas estáticas geradas sem erros. |
| **Q8** — `controleBase` (`4ea7185`) | **PASS** | `reprovouTodos=true` (5/5 falharam na base). |
| **Q8** — `semJsESemWebGL` | **PASS** | Sem JS (`1440×900`, `390×844`), WebGL bloqueado e `?splash=falha`. |
| **Q8** — `alternanciaEContexto` | **PASS** | 10 alternâncias (`ctxId=1`, `0` perdas, `0` splashes extras), `0` desenhos em pausa (`1,5 s`), `?simples` sem troca fantasma (`mesmoMain=true`, `navDelta=0`, anúncio preservado), contexto perdido sem tela branca, erro de rede com retentativa e mensagem própria. |
| **Q8** — `movimentoReduzido` | **PASS** | Fade chegada `271,3 ms` (`<= 300 ms`), Passagem `<= 200 ms`, `0,00%` diff em `2 s`, `yaw -24,75° → -24,75°`, arrasto e foco preservados, celular `clipes → clipes`, simples→3D `227 ms`, Exposição→3D `227 ms`. |
| **Q8** — `layoutEAcessibilidade` | **PASS** | 6/6 tamanhos (`ov=0 px²`, ponto único `114×44`, `ver3d=108×44`), `tab=true` (`focoNoVer3d=true`, `focoNoSimples=true`), contraste `7,72:1` nas 4 páginas, `@media print` PASS. |
| **Q8** — `cenariosEstresse` | **PASS** | 6/6 + perda de contexto em cada um (`chegada`, `passagem`, `obraAprox`, `menu`, `oculta`, `redeLenta`). |
| **Q8** — `sabotagens` | **PASS** | 7/7 mutações reais pegas (`ctx`, `pausa`, `red`, `contraste`, `print`, `replace`, `rede`). |
| **Q8** — `checkBuildBytes` | **PASS** | **`+1.897 B`** gz vs `4ea7185` (`<= 2.000 B`, `-2 B` vs R1); crítico `+616 B`, transitivo `+848 B`. |
| **Q8** — `consoleLimpo` | **PASS** | `0` erros de console, `0` `pageerror`, `0` avisos WebGL novos. |
| **Integra (`a`–`i`)** | **PASS** | **9/9 PASS**, `consoleLimpo=true`, `distPose=0`, 20 voltas mistas (`falhas=0`, ouvintes `32/5/5/3 → 32/5/5/3`, GL `55/11/19 → 55/11/19`, `ctxId=1`, `perdas=0`, `heapDelta=0,41 MB`). |
| **Q6 (`q6-rodada.mjs`)** | **PASS** | **10/10 PASS**: contraste header `>= 9,48:1`, `deltaLogo=0 px`, `CLS=0`, menu/acessibilidade/frase/porta/3G PASS, sabotagens `5/5`, `total3d=+6.141 B <= 6.144 B`, economia vs R1 `2.406 B / 1.797 B >= 1.600 B`. |

---

## 5. Bytes gzip (nível 9 em `dist/`)

| Artefato | Base `4ea7185` | R1 (`a65df61`) | R2 (`75c6037`) | Delta vs `4ea7185` | Delta vs R1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `index.html` | 6.232 B | 6.702 B | **6.637 B** | +405 B | -65 B |
| `Base.css` | 5.516 B | 5.632 B | **5.628 B** | +112 B | -4 B |
| `Base.js` | 130 B | 197 B | **198 B** | +68 B | +1 B |
| `Splash.js` | 31.915 B | 31.964 B | **31.946 B** | +31 B | -18 B |
| **Home crítico direto** | **43.793 B** | **44.495 B** | **44.409 B** | **+616 B** | **-86 B** |
| `rotas.js` | 7.694 B | 7.864 B | **7.926 B** | +232 B | +62 B |
| **Home crítico transitivo** | **51.487 B** | **52.359 B** | **52.335 B** | **+848 B** | **-24 B** |
| `navbar.js` (incl. `modo-simples.ts`) | 1.763 B | 2.634 B | **2.716 B** | +953 B | +82 B |
| `modo-quarto.js` | 50.196 B | 50.352 B | **50.269 B** | +73 B | -83 B |
| `navegacao.js` | 9.966 B | 9.966 B | **9.988 B** | +22 B | +22 B |
| `animacao.js` / `pecas.js` | 174.059 B | 174.059 B | **174.060 B** | +1 B | +1 B |
| **Home 3D total runtime** | **287.471 B** | **289.370 B** | **289.368 B** | **+1.897 B** | **-2 B** |

---

## 6. Arquivos proibidos verificados

Nenhum arquivo proibido foi tocado (`Header.astro`, `Base.astro`, `palco/`, `splash/animacao.ts`, `splash/cena/`, `quarto/vitrines/`, além de `MenuObras.astro` revertido integralmente à `4ea7185`).

---

## 7. Três maiores fraquezas

1. **Sobreposição transitória com a frase do rodapé em `720×450` e ocultação sob Obra aproximada em `<= 639,98px`:** por instrução explícita, `.wr-btn-simples` não desvia da frase do rodapé (que será trocada em outro trabalho), então em `720×450` (zoom 200%) o botão coincide com o texto da frase atual; em telas estreitas (`<= 639,98px`), quando uma Obra está aproximada, o botão recolhe para não invadir a Vitrine em `320×568` (voltando ao tocar em `Voltar`). Quando a nova barra for implementada, basta mover o componente único `<AlternadorModo />` para o slot definitivo.
2. **Margem ainda justa no teto solo da Q6 (`+6.141 B / 6.144 B`):** embora a Q8 tenha diminuído em relação à R1 (`+1.897 B`, abaixo do teto de `+2.000 B`) e reduzido o caminho crítico (`-86 B` direto / `-24 B` transitivo vs R1), a soma acumulada `Q6 + Q8` sobre `e797f78` deixa apenas `3 B` no teto solo da Q6; o orçamento integrado da Fase 3 continuará dependendo da troca da navbar/remoção do GSAP da splash para acomodar Q7.
3. **Sem animação contínua de Mini-mundos conectada nesta fase e sem teste em aparelhos físicos:** `envolverMiniMundos` foi removido por não haver chamador ainda na Fase 3 (os Mini-mundos atuais são estáticos); quando a Fase 4 conectar `vitrines.atualizarQuadroMiniMundos` ao laço de quadros, precisará checar `matchMedia('(prefers-reduced-motion: reduce)').matches` (Regra 16). Testes presenciais com VoiceOver/TalkBack no iPhone 13 e Redmi Note 9S também seguem pendentes.
