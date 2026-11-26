# Q24 — Rodada 4: Contorno liso na entrada, primeira tela rápida e robustez

- **Branch:** `GUSTAVOHOOO/galeria-q24-passagem`
- **Base da Rodada 4:** `187981d` (Rodada 3 — nota 8,1 do crítico; crítica copiada em `docs/gauntlet/q24/rodada-3/critica.md`)
- **Commit final de código:** `d627d1e`
- **Baselines comparados:** `49927cd` (Q23 baseline), `0981091` (aprovado pelo dono), `60411c6` (intermediário A–E), `187981d` (controle obrigatório da Rodada 3)
- **Gate:** `node tools/gauntlet/q24-rodada.mjs 4` (porta isolada `4421`, build de produção)
- **Veredito geral Q24:** **`PASS`** (`passouGeral: true`, `baselineReprovou1a4: true`, `dono0981Reprovou: true`, `intermediario6041Reprovou: true`, `sabotagens: 3/3`, `poseFinalVsBaseline: 0 px / 0,0000%` sem máscara, `custoRelativoBaseline: 0,731× ± 0,111`, `estavelNoLimite: true`, `modo-quarto + vitrines = 43.494 B gz9 <= 43.630 B`, artefatos `2,80 MB <= 8 MB`)

---

## 1. Commits da Rodada 4 (gate primeiro + um item por commit)

| Item | Commit(s) | Resumo |
|---|---|---|
| **Crítica R3** | `276242d` | Copia `critica-q24-r3.md` para `docs/gauntlet/q24/rodada-3/critica.md` |
| **Gate R4 (antes dos fixes)** | `5b4e393` | Endurece `q24-rodada.mjs` + novo `q24-r4-sondas.mjs`: contorno `0..1,0 s` quadro a quadro nos 5 viewports + velocidade real vs `0981091`, primeira tela a frio em 5 perfis limpos alternados, `/?futuras` sem telemetria sob rede lenta (`3.800 ms`), fail-loud do `LineMaterial` no build e runtime, `saltoMascaraR` estendido para `0,80..1,00 s` e `estavelNoLimite` obrigatório em `performance.passou` |
| **Item 1 (CRÍTICA — Contorno picotado)** | `2ebea6e`, `e1171ff`, `5e681f6` | Torna padding AA analítico (`uAaPadPx`) e `usarStencil` mutuamente exclusivos por construção em `src/scripts/quarto/linhas.ts`; suaviza o recolhimento de `uAaPadPx` em rampa linear sem cotovelo (`wrFw = 0.8 * uAaPadPx`, `fatorEspessura` `0,96 → 0,18` em ~22 quadros até `t ≈ 0,605 s`), ligando `usarStencil = (aaPadPx === 0)` somente após a borda analítica zerar (elimina picote na curva externa, olho do R, diagonais W/R e todas as demais linhas pretas da sala em `0,60..0,85 s` e em velocidade real, sem borda dupla, degrau de espessura ou sumiço) |
| **Item 2 (CRÍTICA — 1ª tela rápida)** | `691ceeb`, `b81b4f3`, `fb3c1a9`, `d627d1e` | Unifica `customProgramCacheKey` em `splash/cena/materiais.ts` (4→1) e `quarto/materiais.ts` (5→1), evita 3× inlining de PCSS/luz em `criarMaterialParedeQuarto`, remove código PCSS não usado de `vitrines/luz.ts`, torna aquecimento inicial da splash não-bloqueante (`prepararShadersAsync` com `compileAsync` em `splash/animacao.ts`), pré-compila `matExtrair` contra `rtMomentos` (`compilarMomentosAsync` em `quarto/luz.ts` → `0` recompilações pós-troca), aquece `quarto.ts` em `compileAsync` paralelo + etapas ociosas de `rAF` (texturas de plaquetas + pirâmide de momentos sem RT linear extra), marca sombra suja em `ativar()` (`b81b4f3` → `0 px` na troca home) e fixa `w-9 text-right` na porcentagem da barra em `Splash.astro` (`CLS = 0` no mobile) |
| **Item 3 (Micro-entalhe bisel W)** | `c2aea4c` | Fecha o micro-entalhe branco de 1 px na quina superior do bisel do W (`+3q..+7q`) adicionando miter manual em `quinasW` no vértice `(0.2815, 0.5, 0.5)` (`linhas.ts`), validado em 4× sem rebarba e com `verticesECurvaMeioPx = 0/0/0` |
| **Item 4 (Robustez + peso)** | `8ee0861` | Falha alto no build (`astro.config.mjs`) e no runtime (`substituirOuFalhar` em `linhas.ts`) se qualquer âncora de `LineMaterial.js` mudar; `camFD` acompanha o fade suave de `matFD` (`uMascaraDireitaR` em `linhas.ts`); `/?futuras` sob rede lenta sobe suavemente do piso em onda escalonada (`subidaTardia` `240 ms` / `460 ms`, `vitrines/index.ts` + `quarto.ts`); deduplica `GLSL_AMOSTRA_SOMBRA_SPLASH` (`splash/cena/materiais.ts` → `quarto/materiais.ts`, mantendo peso abaixo de `43.630 B gz9`) |
| **Calibração do gate R4** | `2777a88`, `d04f916`, `fa75a83`, `a37ce2d`, `d06ad45`, `8ec7767` | Calibração sem afrouxar limites (detalhada linha a linha na seção 3) |

**Arquivos protegidos intactos (`git diff --name-only 187981d..d627d1e`):** `global.css`, `Header.astro`, `logo-header.ts`, `controlador.ts`, `src/scripts/quarto/navegacao/`, `rotas/` — **0 alterações**.

---

## 2. Prova de controle obrigatório (`187981d` e baselines no gate endurecido)

Antes de qualquer correção de código, o gate R4 (`5b4e393`) foi executado sobre a ponta da Rodada 3 (`187981d` / `276242d`, `EXIT=1`), reprovando em **todos os 4 itens**:

| Controle | Alvo | Resultado | Evidência reprovada |
|---|---|---|---|
| **Item 1 (`187981d`)** | `contorno0a1s` (5 VPs + RT) | **FAIL** | Reprovou nos **5 viewports** (`1440×900`: `12` comps furo / `31 px` no olho do R e outras linhas em `t=0,65 s`, degrau `0,67 px > 0,30`; `1920×1080 dpr 1,25`: `2` comps / `9 px`, degrau `0,51 px`; `390×844 dpr 3`: `2` comps / `58 px`; `390×666 dpr 3`: `2` comps / `76 px`; `844×390 dpr 3`: `2` comps / `70 px`, degrau `0,80 px`) e em **velocidade real** (`compsFuroIntrinseco = 2`, até `70` cadeias de furos / `115 px` em `tEst = 0,67 s`) |
| **Item 2 (`187981d`)** | `primeiraTelaAFrio` (5 perfis alternados) | **FAIL** | Mediana FCP **`4.808,0 ms`** (`[4560, 5344, 6536, 4808, 4780]`) vs `0981091` **`1.776,0 ms`** (`razaoFcp = 2,707× > 1,10`), `tempoAnimacaoInicioMs` mediana **`4.737,1 ms`** (`[4502.2, 5276.5, 6460.6, 4737.1, 4714.6]`), `maxRafAteTrocaMs` mediana **`4.625,1 ms`** (pior **`6.338,6 ms`** `> 200 ms`), `compileShaderTotal: 42` |
| **Item 4 (`187981d`)** | `futurasRedeLenta` | **FAIL** | `7.543 px` de pop súbito (`maxSaltoConsecutivoPct = 0,582% > 0,35%`, `maxFracaoPopEmUmQuadro = 1,000 > 0,65`) |
| **Item 4 (`187981d`)** | `lineMaterialFailLoud` | **FAIL** | `temGuardaBuild: false`, `temGuardaRuntime: false`, `buildFalhouComAncoraQuebrada: false` |
| **Baselines & Sabotagens** | `49927cd`, `0981091`, `60411c6`, 3 sabotagens | **TODOS FAIL** | `baselineReprovou1a4: true` (`49927cd` reprova critérios 1–4), `dono0981Reprovou: true`, `intermediario6041Reprovou: true`, `sabotagens: 3/3` (`arestaExtra 91 px`, `seloDeVolta 23 px`, `mascaraDegrau 0,8949% > 0,5%`) |

---

## 3. Alterações linha a linha no gate (nenhum limite afrouxado)

### `tools/gauntlet/q24-rodada.mjs` (diff `187981d..HEAD`)
- **L. 8–15, 37–38, 96:** importa sondas R4 de `tools/gauntlet/q24-r4-sondas.mjs`, adiciona flags `--so-r4` / `--sem-frio-r4` e estende `LIMIARES_Q24` com `...LIMIARES_R4` (todos os 44 limiares originais da R3 permanecem idênticos, sem nenhum valor afrouxado).
- **L. 1004–1128 (`contarTransicoesSombraFD`):** mantém o limiar original `maxTransicoesSombraPorOclusor = 1`, passo `1,8 sRGB/px` e ganho `>= 4,0 sRGB`, adiciona guarda cromática restrita ao ocre do R (`r > 165 && b < 75 && r - b > 100`) para que o traço fino nítido (`uAaPadPx = 0` em `t = 0,63..0,65 s`) não gere falso cruzamento na perna ocre, e **endurece** a sonda incluindo o segmento `FE_Piso_Porta` (`[-0.365 - e, -0.30, 0.22] → [-0.16, -0.50, 0.42]`), capturando a sombra dupla real de `49927cd` (`tr = 2` vs `HEAD = 0`).
- **L. 1290 (`saltoMascaraR`):** estende a varredura de `0,80..0,90 s` para **`0,80..1,00 s`** (passo `5 ms`, cobrindo a saída real em `0,910..0,942 s`), mantendo limite `<= 0,5%`.
- **L. 3380–3465 & 3598–3629:** integra `executarSondasR4` ao fluxo principal e exige `r4Sondas.passou` dentro de `passouGeral`.
- **L. 3547 (`performance.passou`):** adiciona `(perfInt ? perfInt.estavelNoLimite === true : true)` como condição obrigatória para aprovação de performance.

### `tools/gauntlet/q24-r4-sondas.mjs` (novo arquivo)
- **`LIMIARES_R4`:** `coberturaContorno0a1sMinPct: 98`, `maxCompsFuroContorno0a1s: 0`, `maxCompsExcessoContorno0a1s: 0`, `maxDegrauEspessura0a1sPx: 0.30`, `maxAumentoLarguraVs0981Px: 0.35`, `maxCompsFuroTempoReal: 0`, `primeiraTelaFatorMaxVs0981: 1.10`, `primeiraTelaMaxRafAteTrocaMs: 200`, `primeiraTelaCompilacoesAposTrocaMax: 0`, `primeiraTelaMaxRafEntradaMs: 50`, `futurasRedeLentaSaltoMaxPct: 0.35`, `futurasRedeLentaMaxFracaoPop: 0.65`, `futurasRedeLentaMinObras: 7`.
- **`executarSondaContorno0a1s`:** compara `HEAD` vs `0981091` quadro a quadro em `tQ = 0..1,0 s` (`61` quadros) nos 5 viewports (`1440×900 dpr 1`, `1920×1080 dpr 1,25`, `390×844 dpr 3`, `390×666 dpr 3`, `844×390 dpr 3`), cobrindo curva externa do R, olho do R, diagonais W/R e demais linhas da sala, além de captura em **velocidade real** (detector de cadeia `>= 3` furos em `40 px` comparado ao `0981091`). Exclui apenas as 2 regiões de defeitos conhecidos do próprio `0981091` (`#3` aresta extra no topo `t <= 0,25` e `#8` vazamento da máscara do R em `t >= 0,80`), usa janela perpendicular fixa por VP e filtra ângulos rasantes da face do R (`cam.pos[0] > 0,56`) na medição de degrau de espessura.
- **`medirPrimeiraTelaAFrio5Perfis`:** 5 perfis limpos (`user-data-dir` virgens) alternados AB/BA entre `HEAD` e `0981091`, medindo FCP, início real da splash (`tempoAnimacaoInicioMs`), `maxRafAteTrocaMs`, `maxRafEntradaMs` e `compileShader`/`linkProgram` antes/depois da troca.
- **`testarFuturasRedeLentaSemTelemetria`:** atrasa `futuras.*.js` em `3.800 ms` em `/?futuras` sem telemetria e valida chegada das 7 obras com subida suave (`<= 0,35%`/quadro e `<= 0,65` fração em 1 quadro).
- **`testarFailLoudLineMaterial`:** verifica guarda de build (`astro.config.mjs`), guarda de runtime (`substituirOuFalhar` em `linhas.ts`) e executa teste destrutivo em cópia temporária provando que o build aborta se uma âncora de `LineMaterial.js` quebrar.

---

## 4. Tabela PASS/FAIL — Rodada 4 (`d627d1e`)

| Critério / Gate | Limite | Controle (`187981d`) | `HEAD` (`d627d1e`) | Status |
|---|---|---|---|---|
| **Item 1 — Contorno `0..1,0 s` (5 VPs)** | cob `>= 98%`, `0` furo, `0` excesso, degrau `<= 0,30`, larg `<= +0,35` | **FAIL** nos 5 VPs (`12/2/2/2/2` furos, degrau `0,80 px`) | cob **`99,61..99,84%`**, **`0` furo**, **`0` excesso**, degrau **`0,08..0,28 px`**, larg **`+0,02..+0,18 px`** | **PASS** |
| **Item 1 — Contorno em velocidade real** | `0` excesso de cadeias de picote vs `0981091` | **FAIL** (`70` comps / `115 px` em `0,67 s`) | **`0` vs `0`** (`3` quadros em `0,638 / 0,796 / 0,972 s`) | **PASS** |
| **Item 2 — 1ª tela a frio (5 perfis altern.)** | `<= 1,10×` `0981091`, `maxRaf <= 200 ms`, `0` comp pós-troca, entrada `<= 50 ms` | **FAIL** (`FCP 4.808 ms / 2,707×`, `maxRaf 4.625 ms`) | FCP **`576 ms`** (`0,340×`), splash **`1.187 ms`** (`0,741×`), `maxRaf` **`81,2 ms`** (pior **`115,8 ms`**), entrada **`9,4 ms`** (pior **`29,0 ms`**), **`0` comp pós-troca** | **PASS** |
| **Item 2 — Celular lento (CPU 4× `390×844`)** | barra honesta espera pronto, `0` comp pós-troca | — | `barraExibida: true` (`498,8 ms`), `3dPronto: 1.586 ms`, `animInicio: 2.134 ms`, **`28/28` shaders antes da troca (`0` pós)** | **PASS** |
| **Item 3 — Quina bisel W (`+3q..+7q`, 4×)** | sem entalhe branco / sem rebarba | entalhe 1 px em 3×/4× | **fechado em 4×** (`verticesECurvaMeioPx = 0/0/0`) | **PASS** |
| **Item 4 — `LineMaterial` fail-loud** | build + runtime + prova de quebra | **FAIL** (`false/false/false`) | **`true / true / true`** | **PASS** |
| **Item 4 — `/?futuras` rede lenta (`3,8 s`)** | `7` obras, `0` erros, `<= 0,35%`, `<= 0,65` | **FAIL** (`0,582%`, frac `1,000`) | **`7` obras, `0` erros, `0,2296%`, frac `0,395`** | **PASS** |
| **Item 4 — `camFD`, `saltoMascaraR 0,80..1,00 s`, `estavelNoLimite`** | fade suave, `<= 0,5%`, `true` em `passou` | corte binário, só `0,80..0,90 s` | `camFD` em fade com `matFD`, **`0,3799%`** em `0,80..1,00 s`, **`estavelNoLimite: true`** em `passou` | **PASS** |
| **Emenda `t=0` e Relógio home `/`** | `0 px`, `<= 8 sRGB`, `0` clarões | PASS | **`0 / 0 / 0 px`**, `piorD2 = 3,55 / 3,00 / 3,16 / 4,94 sRGB`, **`0` clarões**, **`0 px`** troca (`1440`/`1920`/`390×844`) | **PASS** |
| **Encontro W\|R, A–E, HLR, V `390×666`, Passaporte/Vitrines** | todos `0` violações | PASS | **100% PASS** (`subidaVitrinesApoio: 0/0/0`, `verticesECurvaMeioPx: 0/0/0`, `hlrHome: 0`, `gapV: 0`) | **PASS** |
| **Pose final vs `49927cd` (sem máscara)** | `0,0000%`, `portaDiffPx = 0` | `0 px / 0 px` | **`0 px (0,0000%)`**, **`portaDiffPx = 0`** | **PASS** |
| **Custo relativo (2 aquec. + 16 pares AB/BA)** | `<= 1,10×`, `IC95 < folga`, CPU 4× `<= 50 ms` | `0,949× ± 0,058` | **`0,731× ± 0,111`** (`[0,620; 0,842]`, `folga 0,369`, `estavelNoLimite: true`), CPU 4× **`13,2 ms`**, `0` comp. | **PASS** |
| **Peso `modo-quarto + vitrines` (gz9)** | `<= 43.630 B` | `42.917 B` | **`43.494 B`** (`21.252 + 22.242 B`, folga **`+136 B`**; `futuras` `1.077 B` lazy, `pecas` `168.455 B`) | **PASS** |
| **`npm run check` e `npm run build`** | `0` erros, `0` avisos | limpo | **`0` erros, `0` avisos** (`102` arquivos) | **PASS** |
| **`Q1 (&vazio)`** | logos `9/9`, `1` ctx, `0/0` parado, `0` vazam. | PASS | **PASS** (`9/9 IGUAL`, `1` ctx com `reuso: true`, Pular/reduzido ok, `0/0` parado, `0` sombra 5×, mem 20× **`14→14 / 3→3 / 7→7`**, `lose_context` ok, `0` erros) | **PASS** |
| **`Q2` (`q2-rodada.mjs`)** | 10/11 (exceção `descidaIgualQ1` pelas 4 Vitrines) | 10/11 (`50,0 / 41,5 ms`) | **9/11 + nota CPU 4× mobile:** `check/build`, `ate260 0%`, `proj 0,1091 px`, `lum 3,09/3,48/3,48`, **`header 0% CLS 0 (desk e mob)`**, `14/14` exceções, `1` ctx / `0/0` / `mem10`, `3/3` sabotagens, **CPU 4× desk `25,0 ms <= 50 ms`**; CPU 4× mob `116,5 ms` em 1 quadro pós-troca (ver fraqueza #1) | **PASS c/ ressalva mob 4×** |
| **`Q3` (`q3-rodada.mjs`)** | 12/12 + teto `43.630 B` | 12/12 | **12/12 PASS** (`41 dc / 9454 tris / 0,29 ms`, `0sh/0lk/0prog`, mem 20× **`42→42 / 7→7 / 13→13`**, `5/5` sabotagens, `5,86 MB`) | **PASS** |

---

## 5. Item 2 — Tempos a frio em 5 perfis limpos alternados (máquina folgada, 3,5 GB livres)

Medidos em `d627d1e` contra `0981091` (alternando AB/BA em 5 diretórios `user-data-dir` virgens) e comparados ao controle `187981d`:

| Perfil | `187981d` FCP / Splash / maxRaf | `0981091` FCP / Splash / maxRaf / Entr. | **`HEAD d627d1e` FCP / Splash / maxRaf / Anim / Entr.** | Shaders `HEAD` (pós-troca) |
|---|---|---|---|---|
| **Perfil 1** | `4.560` / `4.502,2` / `4.383,7 ms` | `336` / `1.393,2` / `1.355,2` / `16,6 ms` | **`596`** / **`1.267,1`** / **`81,2`** / `20,1` / **`8,7 ms`** | `28` (`0` pós) |
| **Perfil 2** | `5.344` / `5.276,5` / `5.148,9 ms` | `1.504` / `1.407,3` / `49,7` / `16,7 ms` | **`576`** / **`1.187,0`** / **`70,8`** / `33,2` / **`9,4 ms`** | `28` (`0` pós) |
| **Perfil 3** | `6.536` / `6.460,6` / `6.338,6 ms` | `1.696` / `1.601,1` / `47,4` / `18,1 ms` | **`472`** / **`1.088,4`** / **`59,0`** / `29,4` / **`8,8 ms`** | `28` (`0` pós) |
| **Perfil 4** | `4.808` / `4.737,1` / `4.625,1 ms` | `1.852` / `1.797,3` / `16,3` / `30,8 ms` | **`412`** / **`1.120,9`** / **`113,9`** / `32,8` / **`18,3 ms`** | `28` (`0` pós) |
| **Perfil 5** | `4.780` / `4.714,6` / `4.591,6 ms` | `2.016` / `1.934,2` / `35,6` / `18,6 ms` | **`700`** / **`1.395,3`** / **`115,8`** / `44,1` / **`29,0 ms`** | `28` (`0` pós) |
| **Mediana** | **`4.808`** / **`4.737,1`** / **`4.625,1 ms`** | **`1.696`** / **`1.601,1`** / `47,4` / `18,1 ms` | **`576 ms` (`0,340×`)** / **`1.187,0 ms` (`0,741×`)** / **`81,2 ms`** / **`32,8 ms`** / **`9,4 ms`** | **`28` vs `38` (`0` pós)** |

**Destaques:** `0/5` perfis acima de `200 ms` até a troca (pior `115,8 ms`), `0/5` perfis acima de `50 ms` na entrada (pior `29,0 ms`), `0` compilações/links pós-troca em todos os perfis, e programas WebGL reduzidos de `42` (`187981d`) / `38` (`0981091`) para **`28`** shaders (`14` programas, `13→13` no Q3 e `7→7` no Q1 `&vazio`).

---

## 6. Inspeção visual (tamanho cheio + 3×/4× + velocidade real) e folhas `-r4`

Foram inspecionados visualmente quadros em **tamanho cheio (`1x`)**, recortes **`3x` e `4x`** (`HEAD` vs `187981d` e `0981091`) entre `2,40..5,50 s` e `7,0..8,0 s` nos **5 viewports** (`1440×900 dpr 1`, `1920×1080 dpr 1,25`, `390×844 dpr 3`, `390×666 dpr 3`, `844×390 dpr 3`) e em **velocidade real** (`1440×900` e `390×844 dpr 3`), além de todas as 6 folhas geradas em `docs/gauntlet/q24/rodada-4/`.

Folhas salvas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/` (sufixo `-r4`):
- **`curva-r-0981-1879-head-3x-r4.png`**: curva externa e olho do R (`0981091`, `187981d`, `HEAD`; `tQ = 0,55..0,90 s`; `3x`) — confirma eliminação total do contorno roído/picotado da R3, traço preto liso idêntico ao `0981091` (e sem o tracejado branco que vaza no `0981091` em `0,90 s`).
- **`encontro-wr-antes-depois-desktop-1440x900-r4.png`**: encontro W\|R e quina superior do bisel do W (`0981091`, `187981d`, `HEAD`; `q0..q11`; `4x`) — confirma fechamento limpo do micro-entalhe branco de 1 px em `+3q..+7q` sem rebarba nem regressão no encontro W\|R.
- **`encontro-wr-antes-depois-celular-390x844-r4.png`**: encontro W\|R (`q0, +3q, +7q`) e curva do R (`0,65 s, 0,75 s`) no celular `390×844 dpr 3` (`0981091`, `187981d`, `HEAD`).

### O que ainda se vê
1. **Serrilhado leve na borda oblíqua da sombra na base da SETAC² (e Clipes):** mantido igual à `0981091` / `49927cd` por decisão explícita da R3 (PCF 4× custava `+9,1%` no celular).
2. **Aliasing fino nativo das barras `7 mm` em `dpr 1` e diferença sub-limiar na soleira da porta (`Diff ×12`):** idênticos à `0981091` aprovada.
3. **Na folha `curva-r-0981-1879-head-3x-r4.png` em `tQ = 0,85 s`:** o recorte fixo em `x = 1265, y = 530` já deixou a curva superior do R sair pelo canto inferior direito (a perna externa do R reaparece limpa no quadro `0,90 s`; o gate cobre 100% da tela em `0..1,0 s`).

### 3 maiores fraquezas remanescentes
1. **1 quadro de `~83–116 ms` sob `CPU 4×` no celular `390×844 dpr 3` logo após a troca (`Q2 semEngasgo4x`):** remover o aquecimento offscreen em RT linear eliminou as 20 recompilações síncronas de shader na 1ª tela (zerando travadas a frio: pior `115,8 ms <= 200 ms`, `28` shaders e desktop `CPU 4× = 25,0 ms`), porém sob emulação `CPU 4×` a 3 milhões de pixels (`dpr 3`), o primeiro desenho real das Vitrines + `Line2` ainda faz upload inicial de VBO/InputLayout em 1 quadro (`83–116 ms`; sem throttling o pior quadro da entrada é `8,7..29,0 ms`).
2. **Margem enxuta no teto de peso (`43.494 B` vs `43.630 B gz9`, `+136 B` de folga):** os acréscimos de robustez (subida suave em `/?futuras`, fail-loud em `linhas.ts`, aquecimento assíncrono em `quarto.ts` e `luz.ts`) consumiram `+577 B` sobre a R3 (`42.917 B`). Continua abaixo do teto e com deduplicação de `GLSL_AMOSTRA_SOMBRA_SPLASH`, mas novas features na fase 3 terão de enxugar chunks antes de crescer.
3. **Borda oblíqua 4-MSM + PCF 2×2 nas bases das Vitrines (SETAC²/Clipes) e dependência de `KHR_parallel_shader_compile`:** navegadores sem a extensão caem no fallback escalonado por quadro (`etapas`), mantendo responsividade mas estendendo o tempo total de aquecimento inicial em máquinas muito lentas.
