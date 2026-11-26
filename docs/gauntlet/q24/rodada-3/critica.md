# Crítica Independente Q24 — Rodada 3 (WhiteRoom)

- **Alvo avaliado:** branch `GUSTAVOHOOO/galeria-q24-passagem`, ponta `187981d` (código `d55ae19`), nesta worktree, comparado contra `28d77d6` (R2, 7,8), `0981091` (o que o dono viu; pose final fora do piso interno) e `49927cd` (Q23 baseline).
- **Veredito:** **FAIL — Nota 8,1 / 10** *(PASS exige nota >= 8,5 e nenhum defeito citado pelo dono visível a olho nu)*.
- **Síntese:** A Rodada 3 corrigiu os 4 problemas apontados na Rodada 2 (Passaporte/peças soltas apenas com a Vitrine, peso combinado de `42.917 B gz9` dentro do teto de `43.630 B`, custo relativo `0,985` com IC `[0,901; 1,069]` na minha medição e máscara do R sem estouro) e zerou as pontinhas da troca (`tQ = 0..0,15 s`). Contudo, a inspeção quadro a quadro de `2,40..5,50 s` (em tamanho cheio, em recortes `2x`/`3x` e em velocidade real) revelou que o defeito **"contorno roído"** citado pelo dono ("contorno roído" / "um detalhe na transição da logo para a sala, quando a câmera vai começar a entrar") **ainda ocorre a olho nu entre `tQ = 0,63 s` e `0,82 s` (`t ≈ 4,41..4,60 s`)** em toda a curva e olho interno do `R` (além de bordas diagonais em `390x844`/`390x666` e velocidade real), região que os probes do gate (`t <= 0,45 s` e `k <= 5`) não cobrem.

---

## Principais falhas encontradas (mais grave primeiro)

1. **Falha 1 [Bloqueante · Defeito citado pelo dono visível a olho nu] — "Contorno roído" na curva do `R` e em bordas oblíquas ao entrar (`tQ = 0,63..0,82 s` / `t ≈ 4,41..4,60 s`):**
   - **Observação:** Em tamanho cheio `1x` já é visível a olho nu em [q122-4.483-finalizada.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/caps/head/1440x900-dpr1/q122-4.483-finalizada.png) (`x≈1085, y≈450..600` e `q118-4.415-finalizada.png`), e fica evidente em `2x`/`3x` em todos os viewports testados (`1440x900 dpr 1`, `1920x1080 dpr 1,25`, `390x844 dpr 3`, `390x666 dpr 3`) e em **velocidade real com cache** (`dT = +676..+842 ms`). Em `0981091`, os mesmos quadros apresentam traço preto sólido e contínuo. Presente desde a R2 (`28d77d6`) e mantido no HEAD.
   - **Recortes & Imagens:**
     - `1440x900`, recorte curva `R` (`950,360 220x260`, zoom `3x`, `tQ=0,58..0,72 s`): [contorno-roido-curva-r-3x-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/contorno-roido-curva-r-3x-r3-critico.png) (`tQ=0,58 s` limpo → `0,63/0,68/0,72 s` picotado em HEAD e R2; `0981` liso).
     - `1920x1080`, `390x844`, `390x666` (`tQ=0,68 s`, zoom `2x`): [folha-curva-r-vps-2x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/folhas/folha-curva-r-vps-2x.png).
     - Velocidade real `1440x900` (`RT dT=+676..+842 ms`, zoom `3x`): [folha-rt-curva-r-3x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/folhas/folha-rt-curva-r-3x.png).
   - **Causa raiz no código:** Em [linhas.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q24-passagem/src/scripts/quarto/linhas.ts#L1362-L1375), `usarStencil = suavizacaoCor > 0.02` (`linhas.ts:1362`) liga `stencilWrite = true` + `NotEqualStencilFunc` (`tQ ≈ 0,629 s`, via `line2SuavizaInicioS: 0.55` em `parametros.ts:54`), enquanto `pesoAaAnalitico = Math.max(0, 1 - suavizacaoCor * 1.4)` ainda mantém `uAaPadPx > 0` (`~1,16 px`). As bordas semitransparentes do padding analítico (`wrCob >= 0.004`, `linhas.ts:633`) gravam `stencilRef = 1` no stencil e bloqueiam os segmentos/caps adjacentes da curva (`ehCurvaR`), perfurando o contorno. O gate não enxerga porque `minCoberturaArestaPct` para em `t <= 0.45` (`q24-rodada.mjs:1979`) e `verticesECurvaMeioPx` só avalia `k = 1..5` (`q24-rodada.mjs:1831`).

2. **Falha 2 [Menor · Só zoom 3x–4x] — Micro-entalhe na quina do `W|R` ao rotacionar (`+3q..+7q`, `tQ = 0,05..0,12 s`):**
   - **Observação:** Em `tQ = 0` a emenda Splash → Sala está idêntica (`0 px`), mas ao começar o giro (`+3q` e `+7q`, `q084`/`q088` em `1440x900`, `q062` em `1920x1080`, `q083` em `390x844`), surge um micro-dente branco (~1 px nativo) na quina superior esquerda do bisel de `W` e na borda do degrau em `1440x900 +7q`. Praticamente imperceptível em `1x` (e herdado de R2, muito menor que `0981`), visível apenas em `3x`/`4x`.
   - **Recortes & Imagens:** [item7-pontinhas-1920x1080-4x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/folhas/item7-pontinhas-1920x1080-4x.png) (`W|R HEAD +3q`), [item7-mobile-390-4x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/folhas/item7-mobile-390-4x.png) (`390x844 HEAD +3q`), [folha-item7-dinamico-3x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/folhas/folha-item7-dinamico-3x.png) (`W|R HEAD +7q`). Gate limita Item 7 a `k = 1..5` (`q24-rodada.mjs:1831`).

3. **Falha 3 [Robustez de build/rede e lacunas de cobertura no gate]:**
   - `astro.config.mjs` (`pluginMinificarGlsl`) + `linhas.ts:563-641`: preserva `#include`/`#if`/`#define` e não altera o modo `dev`, **mas** minifica `src/scripts/splash/cena/materiais.ts` no build (`pecas.js`, visual inalterado) e **não falha alto** se Three.js mudar `LineMaterial.js` (6 `.replace()` em `linhas.ts` sem assert).
   - `futuras.ts`: em `/` padrão não baixa; em `/?quarto&futuras` aguarda `aguardarFuturas()`; em `/?futuras` sem telemetria sob rede lenta (`slowFuturas` 3500 ms: `troca=2712 ms`, itens `4 -> 7`), se chegar após `tQ ≈ 0,96 s` as Vitrines futuras surgem sem pré-aquecimento prévio.
   - Gate `q24-rodada.mjs`: `saltoMascaraR_080_090Pct` olha `0,80..0,90 s` quando `posicao.x > 0.501` ocorre em `~0,91..0,94 s`; `estavelNoLimite` não entra em `performance.passou` (embora tenha passado `true`); `camFD` (`linhas.ts:1403`) alterna em degrau binário em `x=0.501` enquanto `matFD` faz fade por `pesoMascaraDireitaR`.

---

## Itens da Rodada 3 (1 linha por item)

- **(1) Passaporte e peças soltas só aparecem com a Vitrine:** **PASS** — Passaporte só inicia em `tQ = 1,33 s` após base/topo/vidro da TraceFarm (`subidaVitrinesApoio: 0` violações; R2 tinha Passaporte solto no rodapé em `1,30–1,34 s`; PDE/Clipes limpos).
- **(7) Vértices e curva do R como na splash (sem pontinha/toco/quebra):** **FAIL parcial (reprovado por "contorno roído" em `tQ=0,63..0,82 s`)** — Zerou pontinhas/tocos/sobras na troca e em `k=1..5` (`0 px` excesso/falta/quebra em 4 VPs), porém `usarStencil` pica a curva do `R` a partir de `tQ = 0,63 s` (ver Falha 1).
- **(2) Peso (`<= 43.630 B`, sem trocar Line2):** **PASS** — `modo-quarto.NLfeQ7kX.js` (`20.600 B`) + `vitrines.CGAIGD05.js` (`22.317 B`) = **`42.917 B gz9`** (`-713 B` de folga); `Line2` mantido.
- **(3) Custo relativo estável:** **PASS** — Na nossa medição limpa, razão **`0,985`**, IC 95% **`[0,901; 1,069]`** (`iqrRazao = 0,214`, `estavelNoLimite = true`, `piorQuadroCpu4x = 12,5 ms`).
- **(4) Sombra da SETAC²:** **PASS** — Mantida idêntica ao `0981091` em `4x` (`regressoes-setac2-porta-vidro-pose.png`).
- **(5) Máscara do R sai em uns 4 quadros:** **PASS** — Superfície `matFD` (`wrFadeMascaraR`) esmaece suavemente em `0,91..0,96 s` (`3–4` quadros) em desktop e `390x666`, sem estouro branco (`item5-mascara-r-2x.png`, `folha-item5-r2-vs-head.png`).
- **(6) Compilação fria só medida:** **MEDIDA** — Em 3 perfis limpos: **HEAD** travou **`5.481,5 / 5.498,0 / 5.590,2 ms`** (`tFcp = 5804 / 224 / 5816 ms`; 2/3 tela branca antes do splash, 1/3 + RT frio barra congelada em `5%` por `5,59–6,32 s`, `0` travamentos na entrada da sala `entMax = 8,5..25 ms`); **`0981091` (`main`)** travou **`1.455,2 / 1.480,0 / 1.854,5 ms`** (`tFcp = 1796 / 1832 / 2192 ms`, `bar = false`), ou seja, HEAD ficou ~3,5x maior antes da splash devido aos shaders extras do Q24 pré-compilados sincronamente em `prepararQuartoAntecipado()`.

---

## Regressões obrigatórias (1 linha por item)

- **Encontro W|R:** **PASS** — Emenda diagonal coesa e sem sobreposição em `1440x900` e `390x844` (`2x`) frente ao `0981091` (`encontro-wr-desktop-1440x900-r3-critico.png`, `encontro-wr-celular-390x844-r3-critico.png`; micro-dente `1 px` visível apenas em `3x–4x`).
- **A (`780,300 180x110`):** **PASS** — Aro `R` idêntico à splash em `tTroca` e `+3q` (`item7-pontinhas-1440x900-4x.png`), sem o cisco/pontinha da R2.
- **B (`500,220 200x120` no 3º quadro):** **PASS** — Topo branco único contínuo, `0 px` cinza/selos ou linhas novas.
- **C (`800,325 70x40`):** **PASS** — Quina interna do aro `R` limpa e alinhada com a splash (`item7-pontinhas-1440x900-4x.png`).
- **D (`1033,386` em 1920x1080 e `820,360 130x100`):** **PASS na troca / FAIL em `tQ=0,63..0,82 s`** — Sem quebra na troca/`+3q` (`item7-pontinhas-1920x1080-4x.png`), porém a curva do `R` nesta área pica quando `usarStencil` ativa (ver Falha 1).
- **E (`420,640` e `720,740` em `4,025..4,180 s`):** **PASS** — Piso fora do cubo uniforme em `[250, 250, 248]` sRGB em todos os 10 quadros do HEAD (`regressao-e-amostras.json`), contra manchas cinza/branco do `0981091` (`hlr-construcao-e-piso-e.png`).
- **HLR e construção:** **PASS** — HLR zera em `15–16 ms` (`contornoApos16msPx = 0`), construção ativa em `51 ms` (`2527 px`) e some em `120 ms` (`hlr-construcao-e-piso-e.png`).
- **Vértice em V em `390x666`:** **PASS** — `gapVerticeV390x666Px = 0` e braços contínuos em `tQ = 0,88..0,92 s` (`item7-mobile-390-4x.png`).
- **Sombra da porta:** **PASS** — Idêntica ao `0981091` (`poseFinalPortaDiffMaxPx = 0`, `regressoes-setac2-porta-vidro-pose.png`).
- **Vidro e peças através do piso:** **PASS** — `0 px` (`maxVidroPecasAtravesPisoPx = 0` no gate e visível em `1x`/`2x`).
- **Pose final:** **PASS** — `0,00%` (`0 px`) contra `49927cd` e alinhada ao `0981091` (`hlr-construcao-e-piso-e.png`).

---

## Fase 1 (Diff `28d77d6..187981d`, sem navegador)

- `camera.ts` (+5 linhas): adicionou somente `pesoMascaraDireitaR`; nenhum número de trajetória, FOV, ritmo, cor, medida ou sombra mudou.
- `splash/cena/materiais.ts`: extraiu `GLSL_MASCARA_DIREITA_R_ORTO` e `wrTestarSilhuetaR` sem alterar resultado visual da splash.
- `medidas.ts` / `composicao.ts` / `mini-mundos/*`: remoção de campos/constantes não usados e ajuste de `Passaporte`; `fundirPartes` equivale a `mergeGeometries` para todos os chamadores atuais (atributos homogêneos não-indexados `Float32BufferAttribute` `position`/`normal`/`color`, sem `uv`).
- `vitrines/luz.ts`: diff líquido contra R2 = 0 bytes (reversão `5f37030`).
- `astro.config.mjs`: `apply: 'build'`, preserva `#include`/`#if`/`#define` e mantém `dev` intocado, mas também minifica `src/scripts/splash/` no build e não aborta se `LineMaterial.js` mudar.

---

## Veredito dos Gates & Bytes

- **`node tools/gauntlet/q24-rodada.mjs 3` (porta 4421, 1 execução):** **`passouGeral: true`** (`artefatosBytes: 3029867`, `emendaT0: 0 px` nos 3 VPs, `verticesECurvaMeioPx: 0`, `subidaVitrinesApoio: 0`, `custoRelativoBaseline: 0,985`, IC `[0,901; 1,069]`, `piorQuadroCpu4xMs: 12,5 ms`, `49927cd`/`0981091`/`60411c6` e 3 sabotagens reprovaram como esperado). Salvo em [gate-q24-resultado.json](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/gate-q24-resultado.json).
- **`node tools/gauntlet/q3-rodada.mjs 2` (porta 4414, 1 execução):** **`PASS`** (`todos 12 critérios: true`, `check: PASS`, `build: PASS`, `0sh/0lk/0prog` compilações em `0,9–1,6 s`, `4` Vitrines `41dc/9454tris/0,29ms`, `5/5` sabotagens reprovaram, `Artefatos: 5,76 MB`). Salvo em [gate-q3-metricas.json](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/3d6d9cac-46bd-4cb9-a916-a36a2a1e911a/scratch/gate-q3-metricas.json).
- **Bytes (`dist/_astro`, gzip nível 9):**
  - `modo-quarto.NLfeQ7kX.js`: `61.047 B raw` / **`20.600 B gz9`**
  - `vitrines.CGAIGD05.js`: `67.786 B raw` / **`22.317 B gz9`**
  - **Soma quarto + vitrines:** **`42.917 B gz9`** (teto **`43.630 B`**, folga `713 B`)
  - Demais chunks: `futuras.B-U6gxJ_.js` `1.077 B gz9` (`2.772 B raw`), `pecas.CFJfV0GJ.js` `168.405 B gz9`, `telemetria.D1cnP3Z9.js` `2.984 B gz9`.

---

## Folhas geradas

- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/` (sufixo `-r3-critico`):
  - [encontro-wr-desktop-1440x900-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-desktop-1440x900-r3-critico.png) (`0981091` vs `HEAD`, 2x)
  - [encontro-wr-celular-390x844-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-celular-390x844-r3-critico.png) (`0981091` vs `HEAD`, 2x)
  - [subida-vitrines-desktop-1440x900-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/subida-vitrines-desktop-1440x900-r3-critico.png) (`R2 28d77d6` vs `HEAD`)
  - [subida-vitrines-celular-390x666-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/subida-vitrines-celular-390x666-r3-critico.png) (`R2 28d77d6` vs `HEAD`)
  - [contorno-roido-curva-r-3x-r3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/contorno-roido-curva-r-3x-r3-critico.png) (`0981` vs `R2` vs `HEAD` em `tQ=0,58..0,72 s`, 3x)
- Auxiliares em `scratch/folhas/`: `item7-pontinhas-1440x900-4x.png`, `item7-pontinhas-1920x1080-4x.png`, `item7-mobile-390-4x.png`, `folha-item7-dinamico-3x.png`, `item5-mascara-r-2x.png`, `folha-item5-r2-vs-head.png`, `regressoes-setac2-porta-vidro-pose.png`, `hlr-construcao-e-piso-e.png`, `folha-curva-r-vps-2x.png`, `folha-rt-curva-r-3x.png`, `folha-passaporte-subida-2x.png`.
