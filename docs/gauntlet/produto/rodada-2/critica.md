# Crítica Independente — Exposição TraceFarm ("entrar no produto") · r2 (`2c7bad1`)

- **Alvo avaliado**: branch `GUSTAVOHOOO/galeria-tracefarm-produto`, ponta `2c7bad1` (base `32dbc35` da íntegra; cadeia `5a6f0a1` r1 → `53c3b5c` r1b → `2c7bad1` r2).
- **Veredito**: **FAIL**
- **Nota**: **6,4 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito).*
- **Capturas de evidência**: 45 PNGs em tamanho cheio (`1440×900`, `390×844` dpr 3 e `844×390` dpr 3) em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/critica-r2/`.
- **Ambiente**: servidor local na porta `4534`, Chrome (`channel: 'chrome'`, `--use-angle=d3d11`), memória livre conferida `>= 1,5 GB` antes de cada rodada (`1,65–4,76 GB` livres). Nenhuma edição ou commit em arquivos versionados; `tracesite` intacto em `52` alterações no `git status --porcelain`.

---

## Resumo Executivo e Top 3 Falhas (da mais grave para a menor)

A ideia central — entrar no produto real em HTML/CSS/JS a partir de um clique na Vitrine da TraceFarm, com os elementos do Quarto se transformando nos blocos do site e a narrativa guiada por rolagem calma — funciona muito bem **quando o usuário chega ao conteúdo assentado (ou via link direto)**, tem ótima fidelidade factual ao site real e obedece à correção de rolagem da `r1b` e ao foco agrícola amplo da `r2`.

Entretanto, a entrega **reprova** porque há defeitos graves que o dono vê imediatamente na navegação real dentro do Quarto, além de quebrar os gates de integração e qualidade do repositório:

1. **FALHA #1 (Crítica — visual imediato ao entrar pelo Quarto): A etiqueta `"TraceFarm"` (desktop) e a barra `"< TraceFarm >"` (celular) do Quarto permanecem presas flutuando sobre o site inteiro da TraceFarm.**
   - **Causa no código**:
     - `src/scripts/quarto/navegacao/index.ts:515-518`: `ativarObra('tracefarm')` chama `entrar('tracefarm')` já no 1.º clique (ainda com `hover`/`tap` ativo na Vitrine).
     - `src/scripts/rotas/roteador.ts:403-404, 505-509, 536-542`: `root.dataset.wrPassagem = '1'` permanece ativo durante `passagem.promessaFim`; como `passagem.gerenciaPalco` é `true`, `roteador.ts:505` pula a limpeza antes da transição e `src/scripts/tracefarm-produto/passagem-tracefarm.ts:1014-1019` chama `pausarQuarto()` com `wrPassagem` ainda igual a `'1'`.
     - `src/scripts/quarto/navegacao/interface.ts:239-242`: `ui.pausar(total)` executa `if (!total && emPassagem()) return;` duas vezes e nunca oculta `raiz`, `[data-nav-etiqueta]` nem `[data-nav-barra-movel]`.
     - `src/components/NavegacaoQuarto.astro:60-63, 108` (`z-index: 15` / `20`) sobrepõe `.tf-produto` (`z-index: 10` em `src/scripts/tracefarm-produto/tracefarm-produto.source.css:75`).
   - **Como reproduzir**:
     1. Abrir `http://127.0.0.1:4534/?gate` em `1440×900`, `390×844` ou `844×390`.
     2. Mover o ponteiro/tocar sobre a Vitrine da TraceFarm e clicar para entrar.
     3. Rolar o site da TraceFarm: a pílula branca `"TraceFarm"` (desktop) ou a barra `"< TraceFarm >"` (celular/paisagem) cobre o passaporte, títulos, paleta `#243535..#ffe100`, tópico 3, métricas e colofão.
   - **Evidência visual**: `09`..`19` (`1440×900`), `26`..`34` (`390×844`), `37`..`43` (`844×390`).

2. **FALHA #2 (Alta — tela branca no Quarto + quebra de gates): Abortar no meio da entrada (`Esc` ou `Voltar`) ou voltar via histórico em `/?quarto=parado` deixa o canvas 3D com `opacity: 0` (vazio branco) e reprova `integra-rodada` (9/10 blocos) e `q5-rodada`.**
   - **Causa no código**:
     - `src/scripts/tracefarm-produto/passagem-tracefarm.ts:959-965`: `onKeyAbort` captura `Escape` no meio da `ida` e chama `window.__wrRotas?.navegarPara('/')`, violando o contrato do roteador (`roteador.ts:822-824`, que ignora `Esc` durante a passagem).
     - `src/scripts/tracefarm-produto/passagem-tracefarm.ts:1022`: `estadoLimpeza.fn = () => limparTudo(indoParaTrace)` passa `destinoFinalEhTrace = true` mesmo quando a `ida` foi abortada de volta para `'/'`, chamando `pausarQuarto()` (`L1015`) e gravando `canvas.style.opacity = '0'` com `.quarto-ativo` ainda ligado.
     - `src/scripts/tracefarm-produto/passagem-tracefarm.ts:469, 992`: na volta, `prevCanvasOp` é lido *depois* de `roteador.ts:485` → `palco-ciclo.ts:150` zerar `canvas.style.opacity = '0'`; `restaurarCena3D()` restaura `'0'`.
     - Soma-se ainda a exclusão proposital da TraceFarm em `agendarPreloadQuartoOcioso` (`src/scripts/rotas/roteador.ts:547, 608`) e a presença de 2 links `a[data-voltar-quarto="1"]` no DOM simultaneamente (`ExposicaoTraceFarm.astro` + `Header.astro` oculto por CSS).
   - **Como reproduzir**:
     1. Entrar na TraceFarm a partir de `/?gate` e após `~600 ms` apertar `Escape` ou chamar `history.back()`. O endereço volta a `/`, o WebGL continua desenhando (`quadrosDesenhados: 483`, `pausado: false`), mas `canvas.style.opacity` fica `"0"` — tela branca só com o cabeçalho da WhiteRoom e a etiqueta `"TraceFarm"` flutuando (`46-esc-meio-ida-blank-1440x900.png`).
     2. Em `/?quarto=parado`, entrar em TraceFarm (`__wrRotas.entrarNaObra('tracefarm')`) e chamar `history.back()`: após 2,8 s, `canvasOp === "0"`.
     3. Rodar `WR_GAUNTLET_PORT=4534 node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas` → `9/10` blocos falham (apenas `h` passa; em `g`, todas as 9 falhas de 39 casos são `obra: "tracefarm"`). Rodar `q5-rodada.mjs 99` → bytes `+10015 B / +23844 B` (`<= 8192 B`), `20x` em 4x `1139,6 ms` / `1464,3 ms`, `cancelamentos/bordas` FAIL (`reload=false, parado=false`) e timeout em `5/10` (`q5-rodada.mjs:1387`, pois `quartoPrecarregadoOcioso` não sai de `false`).

3. **FALHA #3 (Média-Alta — legibilidade e acabamento visual do "entrar na arte"): Passagem do passaporte (`t=0,85..0,96`), colisão de cards no FLIP de Marketing e tampa no Design prejudicam a leitura.**
   - **Causa no código**:
     - `src/scripts/tracefarm-produto/passagem-tracefarm.ts:936-942` + `src/scripts/quarto/vitrines/mini-mundos/tracefarm.ts:538-552`: em `t=0,92` (`07-morph-ida-t92-1440x900.png`), apesar de `medirDeltaPassaportePx() = 0` no retângulo externo, a textura 3D (`canvas` a `0.5`) e a capa HTML (`#tf-hero-passport` a `1`) ficam desalinhadas verticalmente por ~20–30 px no texto interno `"Passaporte de origem"`, exibindo letras duplicadas/borradas e ambos os ícones (hexágono 3D + check quadrado HTML) ao mesmo tempo, além da sobreposição do botão CTA amarelo e do logo em `t=0,85..0,92` (`06-morph-ida-t85`, `07-morph-ida-t92`).
     - `src/scripts/tracefarm-produto/exposicao-scroll.ts:284-296`: na seção `02 · Marketing`, durante a troca horizontal de colunas dos cards (`journeyP ~ 0,46`), `arcY = ±14 px` é insuficiente e os cards cruzam sobre o texto uns dos outros, gerando borrão ilegível (`13-mkt-ego-1440x900.png`), embora assentados (`journeyP = 0,617`, `47-mkt-assentado-1440x900.png`) fiquem limpos.
     - `src/scripts/tracefarm-produto/exposicao-scroll.ts:232` / `tracefarm-produto.source.css:736`: na cena `01 · Design` (`11-design-1440x900.png`, `28-design-390x844.png`), a capa em `--pp-deg: 32deg` tapa a metade esquerda do dossiê (`...em`, `...deia`, `...o Paraná`) e sua quina inferior encosta no rótulo da paleta.

---

## 1. Experiência (3D → HTML, Metamorfoses, Ida/Volta e Esc/Voltar)

- **Folha do construtor (`docs/gauntlet/produto/capturas/folha-20-momentos.png`) vs capturas em tamanho cheio**: A folha de 20 quadros do construtor mascara dois problemas que só ficam nítidos em escala real `1440×900`, `390×844` dpr 3 e `844×390` dpr 3: (a) a etiqueta/barra do Quarto grudada sobre quase toda a jornada clicada a partir da Vitrine (`09`..`19`, `26`..`34`, `37`..`43`), e (b) o borrão interno do passaporte em `t=0,92` (`07-morph-ida-t92-1440x900.png`) e o embaralhamento dos cards no meio do FLIP em `Marketing` (`13-mkt-ego-1440x900.png`).
- **Clique único na Vitrine**: Funciona em `1440×900` (`(821.1, 488.6)`), `390×844` (`(268.2, 449.9)`) e `844×390`, iniciando a transição sem etapa intermediária de enquadramento — porém justamente esse atalho em `navegacao/index.ts:515-518` aciona a falha da etiqueta presa e quebra `integra-rodada`.
- **Passagem 3D → HTML**: O trajeto do passaporte converge para `medirDeltaPassaportePx() = 0` em `t=0,85`, `0,92` e `1,0` (`02`..`08`). Os fios SVG do painel e o flip de letras `WhiteRoom → traceFarm` acompanham o enquadramento. Porém em `t=0,85..0,92` há dupla renderização (título/CTA no morph vs DOM abaixo com `mainOpacity = 0.968` e desvio vertical interno no passaporte em `t=0,92`). No modo sem transição (`10..19` quando já assentado em `t=1,0`, `08-morph-ida-t100`), o Hero fica limpo e bem proporcionado.
- **Metamorfoses 01–04 e fechamento**:
  - **01 · Design** (`11`, `28`, `38`): passa de capa para dossiê aberto e volta a fechar, sem caixas artificiais ao redor das trilhas (`22 palavras`). Ponto fraco visual na tampa aberta em `32°` cobrindo as palavras da página branca.
  - **02 · Marketing** (`12`..`15`, `29`..`30`, `39`, `47`): mudança clara de narrativa ("O QUE A EMPRESA DIZ → O QUE O CLIENTE PRECISA OUVIR"), faixa escura do passo `07 Capacidade futura` e 4 FAQs em `<details>` funcionando sem botões pesados. Assentado (`47`) é legível e direto; no meio do FLIP (`13`, `journeyP = 0,459`) os cards se sobrepõem uns aos outros.
  - **03 · SEO** (`16`, `31`, `40`): único endereço `www`, 4 URLs reais clicáveis/visíveis com foco na resposta da busca, boa leitura nos três viewports.
  - **04 · Dev** (`17`, `18`, `32`, `33`, `41`, `42`, `48`): barras com métricas de desempenho e cartões sem JS/cabeçalhos/consentimento muito legíveis quando assentados (`48-dev-assentado-844x390.png` é exemplar), embora a cortina em `clip-path: inset(...)` durante `panelP ~ 0,48` corte textos ao meio (`18`, `33`).
  - **Fechamento e volta**: o rodapé (`19`, `34`, `43`) traz silhueta do campo e link de retorno ao Quarto. Ao clicar em `a[data-voltar-quarto]` a partir de `/obras/tracefarm/`, a volta devolve o Quarto vivo (`canvasOp: "1"`, `quadrosDesenhados: 478`), embora o travamento de debug do morph de volta (`__tfMorphDebug`) não tenha disparado em duas tentativas isoladas (`critica-r2-probe.mjs` e `critica-r2-volta-only.mjs`, `locked: false`). Já **Esc** sentado em `t=1` volta limpo (`palcoPausado: false`), mas **Esc** ou **Voltar** no meio da `ida` e **Voltar** em `/?quarto=parado` quebram com `canvasOp: "0"` (`46-esc-meio-ida-blank-1440x900.png`).

---

## 2. Rolagem (R1b/R2 confirmadas + Nativos + Toque 1:1)

Todas as medições independentes na porta `4534` confirmam integralmente a calibragem da `r1b`/`r2`:

| Cenário | Span dos capítulos | Avanço medido | % por ato | Meta | Status |
|---|---|---|---|---|---|
| Desktop `1440×900` · Roda `100 px` | `3240 px` (rodapé `1035 px`) | `100 px` em todos os 4 capítulos | **`3,09%`** (`9,66%` rodapé) | `<= 3,5%` | **PASS** |
| Desktop `1440×900` · Trackpad `20×8 px` | `3240 px` | `160 px` em todos os 4 capítulos | **`4,94%`** (`15,46%` rodapé) | `<= 5,5%` | **PASS** |
| Desktop `1440×900` · `PageDown` / `Espaço` | `3240 px` | `787 px` / `787 px` | Nativos do navegador | Não sequestrar | **PASS** |
| Celular `390×844` · Arrasto lento 1:1 `120 px` (sem fling) | `2363,19 px` | `105 px` (~15 px de *touch-slop* do SO) | **`4,44%`** | `<= 5,5%`, 1:1 | **PASS** |
| Celular `390×844` · Swipe rápido `120 px` (com fling nativo) | `2363,19 px` | `178–185 px` (`7,53%–7,83%`) | Inércia nativa livre | Não sequestrar | **PASS (nativo)** |

- `pointerCoarse: true` no celular desativa qualquer amortecimento artificial (`exposicao-scroll.ts` usa `usaAmortecimento = !reduzido && !matchMedia('(pointer: coarse)').matches`).
- **0 rAF parado**: tanto em desktop (`idleDesk.rafPending === false`) quanto no celular (`mobInfo.rafPending === false`) e no link direto (`state.rafPending === false`), nenhum `requestAnimationFrame` fica rodando quando a página está parada. Nada sequestra barra de rolagem ou teclado nativos.

---

## 3. Foco Agrícola e Fidelidade ao Site Real (`tracesite`)

- **Ocorrências de mel no texto visível**: Em `src/components/tracefarm/ExposicaoTraceFarm.astro`, uma busca no DOM recolhido retorna exatamente **3 ocorrências** de `"mel"` visíveis (`matchesCount: 3`), mais **1 ocorrência** dentro da FAQ #1 fechada (`L432`):
  1. `L173` (Passaporte exemplo): `"Ex.: frutas, café ou mel"`
  2. `L432` (FAQ #1 fechada): `"Em piloto operacional na cadeia do mel..."`
  3. `L478` (`03 · SEO` tópico 2): `"/rastreabilidade-mel"` (URL publicada real)
  4. `L479`: `"Caso piloto hoje: rastreabilidade na cadeia do mel."`
  - Zero ocorrências de `"abelha"`, `"favo"`, `"colmeia"`, `"apícola"`, `"apiário"`, `"apicultor"`, `"florada"` ou `"pote"`. A frase `"Do produtor local ao produto global."` é o `<h1>` principal e o hackathon (`Hackathon Fruit Cultura 2025`) entra apenas de passagem, exatamente como pedido. As 4 ocorrências restantes são justas e mantêm a rastreabilidade agrícola geral como assunto principal.
- **Conferência contra `C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm` (52 dirty preservadas)**:
  - **Confirmados como reais**: `CE 178/2002`, `GS1 2.0`, `ISO 22005`, `GLOBALG.A.P. v6.1`, 6 etapas + passo `07` futuro, 4 URLs reais em `sitemap.ts` (`/origem-do-lote`, `/rastreabilidade-mel`, `/conformidade-exportacao`, `/perguntas-frequentes`), `/llms.txt`, `FAQPage` JSON-LD, redirecionamento `308 -> www.tracefarm.com.br`, cabeçalhos (`CSP`, `HSTS`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`), Consent Mode v2 com revogação antes de analytics, métricas Dev (`26 ms` TTFB, `356 ms` desktop FCP, `412 ms` mobile FCP, `57` quadros / `~1,53 MB`), e omissão intencional do nome da cooperativa (Coofamel), conforme regra de privacidade. `TF-0426` é explicitamente marcado como `"Lote fictício TF-0426 · Exemplo"`.
  - **Única nuance documental encontrada**: em `ExposicaoTraceFarm.astro:432` (FAQ #1), lê-se `"Em piloto operacional na cadeia do mel"`, enquanto `tracesite/src/content/landing.ts:32, 266` qualifica o estágio atual como `"Protótipo em piloto"` / `"não equivale à validação operacional"`. Recomenda-se alinhar a expressão para `"Em piloto na cadeia do mel"` (sem usar `"operacional"` para não contradizer a nota jurídica do site).

---

## 4. Desempenho e Robustez

- **Investigação da suposta queda de 45,5 fps (r1b) para 30,3 fps (r2) em `390×844` dpr 3, CPU 4x**:
  - Conferido em **3 rodadas calmas independentes** com RAM `> 2 GB`, Chrome D3D11 fechado no `finally`:
    - **Rodada 1**: `27,9 fps` (`96` quadros, mediana `16,6 ms`, `p95 = 66,6 ms`, **`MaxMs = 1048,2 ms`**) · Scroll 4x `94,2 fps` · Desktop morph `111,5 fps`, scroll `120,2 fps`.
    - **Rodada 2**: `36,8 fps` (`125` quadros, mediana `16,5 ms`, `p95 = 33,3 ms`, **`MaxMs = 973,3 ms`**) · Scroll 4x `105,8 fps` · Desktop morph `107,0 fps`, scroll `120,2 fps`.
    - **Rodada 3**: `38,0 fps` (`119` quadros, mediana `16,6 ms`, `p95 = 58,2 ms`, **`MaxMs = 723,7 ms`**) · Scroll 4x `102,4 fps` · Desktop morph `113,1 fps`, scroll `120,2 fps`.
  - **Conclusão comprovada**: **Não houve regressão de desempenho na r2** (o diff `53c3b5c..2c7bad1` mudou apenas texto/HTML/CSS em `ExposicaoTraceFarm.astro` e `tracefarm-produto.source.css`). Em regime estável a mediana do quadro sob CPU 4x é `16,5–16,6 ms` (~60 fps). A oscilação da média entre `27,9–38,0 fps` (e `45,5` vs `30,3` nos relatórios anteriores) decorre exclusivamente de **um único engasgo inicial (`723,7–1048,2 ms`)** na inicialização do morph 3D→DOM sob gargalo de CPU 4x. Ainda assim, no Q5 passo `2/10` (`20x` voltas em CPU 4x), esse pico estourou o teto tanto no desktop (`pior4x = 1139,6 ms`) quanto no celular (`pior4x = 1464,3 ms`).
- **Robustez conferida na sonda independente (`critica-r2-probe.json`)**:
  - **0 px de overflow horizontal** em 40 pontos de rolagem em `1440×900`, `390×844` e `844×390` (`maxOver = 0`).
  - **10 idas e voltas contínuas (`stress10`)**: `0` overlays vazados, `contextoIdIni = 1 → contextoIdFim = 1`, `perdasFim = 0`, `geomDelta = 0`, `texDelta = 0`, heap `+0,65 MB` (`7,21 → 7,86 MB`), sala viva ao fim.
  - **Link direto (`/obras/tracefarm/`)**: `threeBytes: 0`, `statsPalco: null`, nenhum byte de Three.js baixado, `11` requisições totais.
  - **Sem JS (`noJs`, `44-nojs-1440x900.png`)**: página legível do início ao fim (`h1Vis: true`, `5` seções, `4` `<details>`, `tfHeaderVis: "block"`, header global oculto, overflow `0`).
  - **Movimento reduzido (`reducedMotion`, `45-reduced-motion-1440x900.png`)**: `scrollHeight = 3819`, `scrollAtivoClass: false`, `devPanelVisible: "1"`, passagem ida/volta funcional (`redIdaPath: "/obras/tracefarm/"`, `redVoltaOk: true`).
  - **Console**: `0` erros e `0` `pageerror` em todas as rodadas próprias e no `integra-rodada.mjs`.

---

## 5. Código (`32dbc35..2c7bad1`) e Gates (`integra-rodada` e `q5-rodada`)

- **Arquivos tocados em rotas/navegação no diff `32dbc35..2c7bad1`**:
  - `src/scripts/quarto/navegacao/index.ts:515-518` (+4 linhas): atalho de 1 clique só para `'tracefarm'`.
  - `src/scripts/rotas/ciclo-pagina.ts:17-62` (+14 linhas): montagem/desmontagem dinâmica de `exposicao-scroll.ts`.
  - `src/scripts/rotas/passagem.ts:140-192` (+55/-2): `provedorComTraceFarm` com `gerenciaPalco: true` e import dinâmico de `passagem-tracefarm.ts`.
  - `src/scripts/rotas/roteador.ts:505, 547, 565-586, 608`: `!passagem.gerenciaPalco` delegando pausa do Quarto, `catch` em `Navigation.navigate/back`, e **remoção do preload ocioso do Quarto quando a obra é `'tracefarm'`**.
  - **Afrouxamento de gates?** Confirmado em `git diff 32dbc35..2c7bad1 -- tools/gauntlet/`: **vazio (0 alterações nos gates)**.
- **Resultado de `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas` (porta `4534`)**: **FAIL (9/10 blocos falharam; apenas `h` passou em 8,6 s)**:
  - `a`, `b`, `d`, `e`, `f`, `i`, `j`: timeout esperando o estado intermediário `'obra'` no 1.º clique em TraceFarm (quebrado por `navegacao/index.ts:515-518`).
  - `c` (`c.linkDireto` falhou por `strict mode violation: locator('a[data-voltar-quarto="1"]') resolved to 2 elements`; `cliqueDuplo`, `cancelarNoMeio`, `bfcache`, `retryNavNaDescida`, `rotacaoNaExposicao` falharam; `recarregarAproximado`, `avancar`, `escCadaNivel` e `abaOculta` passaram em outras obras).
  - `g` (**39 casos, 9 falhas**): **30/30** casos em `clipes`, `pde` e `setac2` **passaram**; **9/9** casos em `tracefarm` **falharam** (`1440×900` 5 falhas, `390×844` 2 falhas, `844×390` 2 falhas, em `ida`/`volta` com `esc`/`voltar`).
  - `h`: **PASS** (ordem `tracefarm, clipes, pde, setac2` com/sem JS e fontes únicas).
- **Resultado de `node tools/gauntlet/q5-rodada.mjs 99` (porta `4534`)**: **FAIL + Abortado por Timeout no passo 5/10**:
  - `1/10` Build & bytes: `build OK`, `obraSemThree = true`, **FAIL no orçamento da Home** (`home delta critico = +10015 B`, `total = +23844 B`, limite `<= 8192 B`).
  - `2/10` 20 voltas CPU 4x: **FAIL** (`desktop pior4x = 1139,6 ms`, `mobile pior4x = 1464,3 ms`; `compiles+ = 0`, `drawsExp = 0`, `mem = true`).
  - `3/10` Cancelamentos/bordas: **FAIL** (`reload = false`, `parado = false`; `red = 118 ms` ok, `esc = true` na obra sem meio-ida, `duplo/meio/avancar/2xBack/hash/aba/semMain/rede/vazio/abortAwait/pageshowMid = true`).
  - `4/10` Splash com/sem Navigation API: **PASS** (`com = true`, `sem = true`).
  - `5/10` Link direto 3G lento: **TIMEOUT (15 s)** em `q5-rodada.mjs:1387` (`window.__wrRotas?.obterTelemetria().quartoPrecarregadoOcioso === true`), porque `roteador.ts:547, 608` bloqueia o preload quando a obra é `'tracefarm'`. Passos `6/10`..`10/10` não executaram por causa dessa interrupção.

---

## 6. Peso das 3 Fraquezas Declaradas pelo Construtor (Perspectiva do Dono)

1. **Troca `WhiteRoom → traceFarm` por flip (`06-morph-ida-t85`, `07-morph-ida-t92`)**: Peso **baixo-médio** quando vista em movimento contínuo (a ideia agrada visualmente no desktop), mas entre `t=0,85` e `0,92` gera dupla exposição perto do cabeçalho DOM revelando `traceFarm`. Vale limpar o crossfade final, atrás apenas das falhas estruturais.
2. **Quina da capa rente ao rótulo da paleta no `01 · Design` (`11-design-1440x900.png`, `28-design-390x844.png`)**: Peso **médio** para o dono, não tanto pelo rótulo da paleta, mas porque a capa inclinada em `32°` tampa metade das palavras do próprio dossiê aberto (e no celular a barra `< TraceFarm >` presa agrava escondendo os quadrados de cor).
3. **Capa 3D da Vitrine ainda com hexágono trocando para check quadrado em `t=0,88..0,96` (`07-morph-ida-t92-1440x900.png`)**: Peso **baixo** isoladamente na Vitrine distante, porém no instante do pouso (`t=0,92`) acentua o borrão duplo sobre o passaporte onde o dono espera precisão ("como se você tivesse entrado na arte").

---

## O Que Foi Conferido vs. O Que Não Foi Conferido

- **Conferido**: `astro check` (`0` erros/avisos), `npm run build` (`2,39 s`), folha `folha-20-momentos.png`, 45 capturas próprias em tamanho cheio nos 3 viewports + No-JS + Reduced-Motion + pós-Esc + assentamentos, rolagem desktop/celular (roda, trackpad, drag 1:1 sem fling, swipe com fling, teclas nativas, 0 rAF parado), foco/mel e auditoria completa linha-a-linha em `P-gina-Institucional-Trace-Farm`, 3 rodadas calmas de FPS em CPU 4x + análise `p50/p95/MaxMs`, stress de 10 voltas WebGL, link direto 0 B Three.js, `diff 32dbc35..2c7bad1` e `53c3b5c..2c7bad1`, `integra-rodada.mjs` completo e `q5-rodada.mjs` até o passo 5/10.
- **Não conferido completamente**:
  - Passos `6/10` a `10/10` de `q5-rodada.mjs` (o script abortou com exceção no timeout do passo `5/10` causado por `quartoPrecarregadoOcioso === false`).
  - Quadros intermediários isolados do morph de volta (`20-morph-volta-t95`, `21`, `22`): em duas execuções distintas (`critica-r2-probe.mjs` e `critica-r2-volta-only.mjs`), ao clicar em `a[data-voltar-quarto]`, `window.__tfMorphDebug` não chegou a ser exposto (`locked: false`), embora o retorno ao Quarto via botão tenha concluído com `canvasOp: "1"` (`478` quadros).
