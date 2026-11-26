# Q6 — Navbar, Menu de Obras, Porta "Contato" e Frase Inicial (Rodada 2)

- **Branch:** `GUSTAVOHOOO/galeria-q6-navbar` (após `git merge --no-ff GUSTAVOHOOO/galeria-integra` em `232c831`, trazendo Q4 viva sobre `16a89e1`)
- **Crítica R1 registrada em:** `docs/gauntlet/q6/rodada-1/critica.md` (`77a6b18`)
- **Porta isolada:** `4426` · build de produção (`dist/`) · Chrome Playwright (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`)
- **Capturas nos 4 tamanhos (`1440×900`, `1920×1080 dpr 1,25`, `390×844 dpr 3`, `844×390 dpr 3`):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-r2/`
  - `chegada-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - `menu-aberto-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - `obra-aproximada-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - `porta-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png` + `porta-repouso-vs-hover.png`
  - `exposicao-1440x900.png` e `contato-1440x900.png`

---

## 1. Commits (gate primeiro + 1 commit por item + frase isolada)

| Etapa | Hash | Descrição |
|---|---|---|
| Merge Q4 | `232c831` | `merge: integra Q4 (galeria-integra) em Q6 antes da rodada 2` |
| Crítica R1 | `77a6b18` | `docs(q6): registra critica da rodada 1` |
| Gate primeiro | `bbb7fc8` | `test(q6): endurece gate q6-rodada.mjs para casos R2 (a-f) e sabotagens fortes` |
| Item (a) | `29eb24e` | `fix(q6): posiciona Voltar da Q4 e frase inicial sem sobreposicao nos 4 tamanhos` |
| Item (b) | `07ade26` | `fix(q6): isola teclado do Menu de Obras da Q4 e prioriza Esc no menu` |
| Item (c) | `3dfc8c2` | `fix(q6): unifica porta Contato na navegacao da Q4 sem raycast concorrente` |
| Item (d) | `e72ad56` | `fix(q6): atualiza marcador SPA, corrige 320px, disclosure sem foco preso e menu 844x390` |
| Item (e) | `8c1a0a6` | `fix(q6): reposiciona fresta atras da folha da porta sem atravessamento` |
| Item (f) | `dc5292c` | `perf(q6): consolida script da navbar em Base.astro devolvendo >= 1,6 KB do critico` |
| Gate Q6 sab 3 | `7789bc5` | `test(q6): inclui display flex na mutacao CSS da sabotagem 3` |
| Gate Q23 ref | `7be3e30` | `test(q23): ajusta seletor da logo e clique bfcache para Q6 sem afrouxar limites` |
| Isolar frase | `0de3174` | `Revert "feat(q6): define frase inicial recomendada"` |
| **Frase (reversível sozinho)** | **`162338e`** | **`feat(q6): define frase inicial recomendada`** (altera somente `src/data/frase-inicial.ts`, `+1/-1` linha) |
| Gate Q6 sab 5 | `63c7796` | `test(q6): muta raycast unificado em navegacao na sabotagem 5` |

Arquivos proibidos (`quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `palco/`): **0 modificações**.

---

## 2. Prova do controle (gate primeiro sobre código pré-correção `6294861` + Q4 `232c831` e base `16a89e1`)

1. **Base sem Q6 (`16a89e1`) reprova:** `temMenuObras=false`, `temFraseInicial=false`, `temPortaInterativa=false`, `/contato/` = HTTP `404`.
2. **Estado R1 com Q4 viva (`bbb7fc8`, código de produto idêntico a `6294861` + `16a89e1`) reprova em TODOS os casos novos (a–f):**
   - **Item (a):** `[data-nav-voltar]` atrás de `<a>` Contato nos 4 tamanhos (`hit=A`, `ovHdr=9862,6 px²` em `1440×900`/`1920×1080`, `10035,9 px²` em `390×844`, `7425,9 px²` em `844×390`); em `390×844`, frase inicial colidindo com `[data-nav-barra-movel]` (`fraseVsBarra=4040 px²`).
   - **Item (b):** `q4Isolado=false` (`ArrowDown`/`ArrowUp`/`Enter` no menu vazavam para `teclado.ts` da Q4).
   - **Item (c):** `unificadaQ4=false` (`porta.ts` manipulava `document.body.style.cursor` e raycast concorrente com `[data-nav-superficie]` da Q4).
   - **Item (d):** `marcadorSpa=→/→`, `estiloAtual=false`, `disclosure=false` (foco preso em `role="region"`), `contato320=false` (empilhado em `320×568`), `menu844Ov=35218,6 px²` (cobrindo TraceFarm e Clipes em `844×390`).
   - **Item (e):** `geomSemAtravessar=false` (`meshFilete` em `x=-0,011` à frente da folha e `meshFresta` em `x=-0,046` atravessada pela folha até `x=-0,063`).
   - **Item (f):** `umScriptSo=false` (`Header.astro` com script separado de `1.641 B` gz), `economiaCriticoVsR1Gz=4 B < 1.600 B`.

---

## 3. Tabela PASS / FAIL — Gate `q6-rodada.mjs 2` (Q4 viva)

| Critério | Status | Medida |
|---|---|---|
| 1. Check, build, 1 script só e economia `>= 1,6 KB` no crítico (item f) | **PASS** | `astro check`: `0` erros, `0` avisos · `umScriptSo=true` (`0` script em `Header.astro`) · crítico `45.150 B` (transitivo `52.464 B`) · **economia vs R1 (`232c831`): `-1.665 B` direto / `-1.668 B` transitivo** · vs `16a89e1`: crítico `+1.577 B`, total 3D `+5.252 B <= 6.144 B` |
| 2. Controle na base `16a89e1` (deve reprovar) | **PASS** | `reprovou=true` (`menu=false`, `frase=false`, `porta=false`, `/contato/=404`) |
| 3. Convivência real com Q4 nos 4 tamanhos, contraste `>= 7:1` (parado + descida), logo `0 px`, CLS=0, menu `844×390` (itens a/d) | **PASS** | Todos os 4 tamanhos: `deltaLogo=0 px`, `CLS=0`, `voltarOk=true` (`top: 72 px`, `hit=SPAN` dentro de `[data-nav-voltar]`, `ovHdr=0`, `ovVitrine=0`, `ovBarra=0`), `fraseVsBarra=0 px²` (retrato `390×844` em `bottom: 5rem`, paisagem `844×390` em `bottom: 0.65rem`), `menu844Ov=0 px²` (painel compacto `12.25rem` à direita de Clipes) · contraste mínimo real `9,48:1` (`1440`: `10,98/16,27`, `1920`: `10,98/16,26`, `390`: `10,76/16,99`, `844`: `9,48/9,48`) · sem `EN` nem `"em breve"` |
| 4. Menu de Obras (4 Obras, SPA, marcador vivo `●` + estilo `aria-current`, sem JS — item d) | **PASS** | `TraceFarm` (`●` + fundo + barra esquerda), troca viva para `PDE` (`TraceFarm →`, `PDE ●`), `/contato/` (`●`, nenhuma obra ativa), mesmo canvas (`contextoId=1`, `splashExecucoes=1`), sem JS (`<details>` + `<a href>`) OK |
| 5. Teclado isolado da Q4, Esc prioritário, disclosure sem foco preso, `320×568` e alvos 44 px (itens b/d) | **PASS** | `q4Isolado=true` (setas/Enter no menu não acionam Q4; com Obra aproximada, 1º Esc fecha menu mantendo Obra e 2º Esc sobe ao Quarto) · `disclosureCoerente=true` (`role=null`, Tab sai do último item direto para Contato e fecha o menu) · `contato320=true` (`rTxt.t=424, rInd.t=425`, horizontal sem overflow `305 <= 320`) · alvos `>= 44×44 px` · reduzido OK |
| 6. Frase inicial (timing + 1º gesto) | **PASS** | Invisível em `t=2,59 s` e na descida `t=1,20 s`; visível após chegada (`"Software sob medida, exposto como obra."`); some após 1º gesto |
| 7. Porta "Contato" unificada na Q4 e geometria sem atravessamento (itens c/e) | **PASS** | `geomSemAtravessar=true` (`0` conflitos em `progresso = 0..1`: `xMinFolha` vai de `-0,0270` a `-0,0682`, `meshFresta` atrás em `x=-0,092`, `meshBatenteLuz` em `z=+0,1295 > zMaxFolha=+0,1244`) · `unificadaQ4=true` (`cursor: pointer` exclusivo em `[data-nav-superficie]`, `body.style.cursor=''`, arrasto iniciando na porta gira câmera `yaw=12,4°` sem abrir `/contato/`, foco via `teclado.ts` da Q4) · hover `p95=12/max=199 sRGB` · foco `p95=12/max=199 sRGB` · janela/W/R `0 px` e `cursor: grab` · parado `0` renders · clique abre `/contato/` (`contextoId=1`) |
| 8. Sabotagens reais fortes (5/5 reprovam) | **PASS** | 5/5 detectadas pelo medidor real do gate: fundo+baixo contraste no gatilho, Esc quebrado no JS, mutação da regra CSS real da frase na splash, `definirHover` quebrado e mutação do raycast unificado em `navegacao.*.js` atingindo a janela |
| 9. Console limpo | **PASS** | `0` erros, `0` avisos WebGL |

---

## 4. Gates de regressão (`integra`, `q5`, `q4` e ajuste `q23` — porta `4426`)

- **`integra-rodada.mjs`:** **6/6 PASS** (`a, b, c, d, e, f` todos PASS, `consoleLimpo: true`, `0` erros; `[data-nav-voltar]` em `top: 72, bottom: 116` com `overlap: 0` nos 3 tamanhos).
- **`q5-rodada.mjs`:** **0 regressões da Q6** — crítico `45.150 B` (`+3.356 B <= 8.192 B`, `obraSemThree=true`), `cancelamentosEBordas`, `splashEModoSemApi`, `linkDireto3GLento` (`h1=657 ms`, `volta1x=16,6 ms`), `seguranca404`, `semJsESemWebGL`, `20x mobile` (`25 ms`), `headerPassagemSemSalto` atual (`0 px` em `1440×900` e `844×390`), `consoleLimpo` (`0` erros) e `artefatosAte5Mb` (`0,34 MB`) todos PASS. Falhas exclusivamente pré-existentes da base `integra` (`totalHome3dGz +11.510 B` da Q4+Q24; `ida-1` frio `124,8 ms` do shader da barra de abas do Chrome; `canvasDepoisDaVolta` `1,33%` porque a Q4 foca e destaca a TraceFarm ao voltar; sabotagens/antes de `Base.*.js` que agora ficam no chunk `rotas.*.js` dividido na `integra`).
- **`q4-rodada.mjs`:** Passaram integralmente todas as etapas de chegada (`t=0 = 0%`, `puloNaoAproxima=true`), viagens (`folgaMin=0,407 m`, `margemMin=6,50%`, `angMax=0,000°`), gestos reais (`back10x=10/10`, `reload`, `sai`, `40ev`, `mob`), performance/memória (`parado=0/0`, `GL=0`, `pior4x=50 ms`, `mem50=true`: `48->48` geom, `9->9` tex, `19->19` prog). Na etapa 8 (`a11y`), o loop antigo de `q4-rodada.mjs:2039` procura `dataset.obraBotao` (substituído por `dataset.obraLink` na `integra`), fazendo 12 Tabs e pousando em `Contato` antes do `Enter` (desalinhamento pré-existente do gate Q4 com o SSR da Q5/integra).
- **`q23-rodada.mjs` (`7be3e30`):** Ajustadas as duas referências desatualizadas sem afrouxar limites: `page.locator('header > div > a')` (logo explícita, pois Q6 adicionou links no `<nav>`) e clique programático `el.click()` no teste de `bfcache` (evitando o `pointerdown` sintético que dispensava a frase inicial em `0,043%` antes da saída). Verificado: `logoShotBytes=4435` (sem erro strict-mode) e `persisted=true`; nota: com a Q4 agora viva da `integra`, o `pageshow` foca `[data-obra-link="tracefarm"]` e exibe destaque/etiqueta Q4 (`1,336%`).

---

## 5. Bytes (gzip nível 9)

| Métrica | Base `16a89e1` (sem Q6) | R1 + Q4 (`232c831`) | R2 final (`63c7796`) | Delta vs `16a89e1` | Economia vs R1 |
|---|---:|---:|---:|---:|---:|
| Home crítico direto (`index.html` + CSS + `<script src>`) | `43.573 B` | `46.815 B` | **`45.150 B`** | `+1.577 B` | **`-1.665 B`** |
| Home crítico transitivo (+ `rotas.*.js`) | `50.888 B` | `54.132 B` | **`52.464 B`** | `+1.576 B` | **`-1.668 B`** |
| Home total 3D runtime (`_astro/` sem telemetria) | `282.591 B` | `288.400 B` | **`287.843 B`** | `+5.252 B` | `-557 B` |
| Scripts `<script src>` em `/obras/tracefarm/` | `1` (`Base`) | `2` (`Header` + `Base`) | **`1` (`Base`)** | `0` | `-1` script |

---

## 6. 3 maiores fraquezas

1. **Contraste de hover da porta mais sutil que na R1 (`p95 = 12 sRGB`, `max = 199 sRGB` vs `p95 = 51` antes):** ao remover o filete chapado que atravessava a folha e colocar a fresta corretamente atrás da folha (`x = -0,092`) com rebatimento no batente (`z = +0,1295`), a abertura física de `-0,165 rad` fica realista e sem sobreposição, mas visualmente mais discreta sob a câmera de chegada (embora acima do piso `>= 8 sRGB`).
2. **Carga assíncrona do chunk `navbar.*.js` (`1,7 KB` gz) via `Base.astro`:** em redes muito lentas, nos primeiros milissegundos antes de `navbar.*.js` resolver, o `<details>` já abre/fecha nativamente sem JS e o `aria-current` inicial já vem no HTML, mas atalhos de teclado (`Esc` prioritário / setas) e dispensa da frase só passam a valer assim que o módulo termina de baixar.
3. **Validação ainda restrita a Chromium headless e desalinhamentos pré-existentes dos gates antigos (`q4` etapa 8 / `q5` sabotagens / `q23` bfcache com Q4 viva):** falta passe em aparelhos físicos (iPhone 13 e Redmi Note 9S, especialmente `100dvh` e área segura inferior com barra móvel + frase) e atualização futura dos scripts `q4`/`q5` na integração final após o merge completo da Fase 3.
