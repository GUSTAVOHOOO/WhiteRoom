# Laudo Crítico Q24 — Passagem Logo → Sala (`7396f8d`)

**Veredito:** **FAIL** — **Nota: 7,5 / 10**  
*(A barra para PASS exige >= 8,5 e nenhum defeito citado pelo dono visível a olho nu.)*

Branch avaliado: `GUSTAVOHOOO/galeria-q24-passagem` (`7396f8d`) contra `49927cd` (origem), `0981091` (o que o dono viu) e `60411c6` (reparação intermediária com defeitos A–E). Nenhuma alteração versionada no repositório (`git status --short` limpo ao final).

---

## 1. Top 3 Falhas (mais grave primeiro)

### 1) Sombra azulada atravessando a soleira da porta na pose final (`porta-chao`, mascarada pelo gate)
- **Quadro / tempo:** Pose estabelecida após entrada da sala (`dt >= 1,38 s` até `5,435 s` em `1440x900` [`q178-5.435-finalizada.png`](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/cap-head/1440x900-dpr1/q178-5.435-finalizada.png) e `5,447 s` em `390x844` [`q179-5.447-finalizada.png`](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/cap-head/390x844-dpr3/q179-5.447-finalizada.png); também em `dt = 0,950 s` no próprio `defeitos-depois.png`).
- **Recorte:** `380,420 160x100` (`1440x900`, caixa de máscara `porta-chao: 400..520, 435..500`).
- **Imagem:** [pose-final-0981-vs-head.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/pose-final-0981-vs-head.png).
- **Achado:** A extensão do piso externo em `0,70 u` (`meshPiso`) com atenuação `wrAtenSombraExt` desenha uma cunha diagonal de sombra azul-acinzentada para fora do vão da porta aberta (`2.819 px` com `|dRGB| > 2`, `1.711 px > 10`, `maxD = 45` sRGB em relação a `0981091`, onde o piso externo através da porta era branco ensolarado `RGB ~253-255`). A máscara `caixasMascara['porta-chao']` em `q24-rodada.mjs` esconde exatamente essa mudança. Além disso, `uInflacaoM = 0.0024` mantém as barras das 4 vitrines `+4,8 mm` mais espessas permanentemente em DPR 1, respondendo por parte dos `14.132 px` (`1,09%`) que diferem de `0981091` na pose final.

### 2) Vidro e peças das vitrines perfurando o piso sólido antes das bases ("vidro através do piso")
- **Quadro / tempo:** `tQ = 1,05..1,26 s` (`q149-4.942-finalizada.png` em `dt = 1,156 s` `1440x900`, `q123-4.504-finalizada.png` em `dt = 1,156 s` `390x666`; e em tempo real 60 fps por ~150–250 ms em `rt_351_3.619s..rt_363_3.768s` `1440x900` e `rt_304_3.727s..rt_325_3.968s` `390x666`).
- **Recorte:** `550,395 700x360` (`1440x900`, área central das vitrines).
- **Imagem:** [vitrines-0981-vs-head.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/vitrines-0981-vs-head.png) e [realtime-tail-1440x900-dpr1.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/realtime-tail-1440x900-dpr1.png).
- **Achado:** Durante ~12+ quadros em tempo real, as caixas aramadas de vidro e peças internas (cruz flutuante, agulha de Prismas, computador TraceFarm) surgem diretamente acima do piso sólido antes de os pedestais brancos subirem. Embora o comportamento já existisse em `0981091`, ele segue claramente visível a olho nu na entrada da sala (e o gate reporta `0 px` em `#6`/`#9` porque exige mancha sólida escura/tampa opaca).

### 3) Fantasma HLR × `Line2` na troca e quebra do traço no vértice interno em `390x666`
- **Quadro / tempo:** `dt = 0,017..0,034 s` (`q082-3.803-finalizada.png` `1440x900`, `q064-3.488-finalizada.png` `1920x1080`) e `dt = 0,901 s` (`q108-4.249-finalizada.png` `390x666-dpr3`).
- **Recorte:** `460,210 620x480` (`1440x900` em `t = 0,025 s` e `0,033 s`) e `300,1598 620x400` (`390x666` em `dt = 0,901 s`).
- **Imagem:** [hlr-sobreposicao-zoom.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/hlr-sobreposicao-zoom.png) e [detalhes-gaps-e-rw.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/detalhes-gaps-e-rw.png).
- **Achado:** Como `hlrFimS = 0.045 s` excede `line2FadeInFimS = 0.024 s`, os raios construtivos cinzas e linhas HLR sobrepõem-se ao `Line2` já em movimento por 2–3 quadros (`1.070 px` a `0,025 s` e `1.042 px` a `0,033 s`), sem detecção pelo gate em `t = 0,067 s`. Além disso, em `390x666` (`dt = 0,901 s`), os dois segmentos pretos da quina interna em V do topo deixam uma falha branca de `~12 px`; e no encontro R×W há micro-orelhas de miter `~1–2 px` (`detalhes-gaps-e-rw.png`).

---

## 2. Avaliação dos Defeitos A a E (`60411c6` → `HEAD`, `1440x900` e `390x844 dpr 3`)

- **A (linha preta cortando o topo branco no fim da barra do R, `780,300 180x110` e `390x844 dpr 3`):** **Corrigido.** O risco diagonal que atravessava a faixa branca superior do R tanto em `1440x900` quanto em `390x844` (`60411c6`) desapareceu completamente em `HEAD` ([defeito-A-topo-R-1440-390.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/defeito-A-topo-R-1440-390.png), [390x844-A-D-topo-curvaR.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/390x844-A-D-topo-curvaR.png)).
- **B (arestas do topo caem à metade da espessura no 3º quadro, `500,220 200x120`):** **Corrigido.** Em `60411c6` a aresta superior caía de `6 -> 5 px` (`1440`) e `9 -> 6 px` (`1920`, `390x844`, `390x666`) em `off = 3 (dt = 0,051 s)`; em `HEAD` mantém `6 px` (`1440`) e `9 px` (`1920`, `390x844`, `390x666`) sem degrau ([defeito-B-1440-topo-espessura.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/defeito-B-1440-topo-espessura.png)).
- **C (borrão preto no encontro aro/curva do R, `800,325 70x40`):** **Corrigido na junção.** O cruzamento preto que manchava o encontro aro/curva em `60411c6` sumiu tanto em `1440` quanto em `390x844` ([defeito-C-1440-borrao.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/defeito-C-1440-borrao.png)); apenas a espessura cheia do `Line2` fica ~25% maior que `0981` após o fim do HLR (`589` vs `472 px < 60` na região `790,318 90x55`).
- **D (pixel claro no ocre e escadinha na curva, `820,360 130x100`):** **Corrigido.** A varredura em `dt = 0..0,70 s` (`1440x900`) detectou outlier ocre `[203,157,65]` em `(902,379)` em `0981`/`6041` e `[194,149,60]` em `(1027,379)` `dt=0,663 s` em `0981`, mas **0 outliers** em `HEAD`; os 64 segmentos + AA isotrópico eliminaram a escadinha da curva em `1440` e `390x844` ([defeito-D-pixel-e-curva-10x.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/defeito-D-pixel-e-curva-10x.png)).
- **E (piso ao sol oscila 249/250/251 em `(420,640)` e `(720,740)` em `4,025..4,180 s`):** **Corrigido.** `60411c6` oscilava `249/250/251` (`rev = 5`) nos dois pontos; `HEAD` permanece travado em `[250,250,248]` sem oscilações (`rev = 0`, [defeito-E-chao-estirado.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/defeito-E-chao-estirado.png)).

---

## 3. Fiapo ocre (`tQ = 0,88..0,95 s`) e Percepção em Tempo Real (60 fps)

- **Encontro W|R e duas cores no piso:** Corrigidos a olho nu em tempo real ([realtime-1440x900-dpr1.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/realtime-1440x900-dpr1.png), [realtime-390x666-dpr3.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/d3f9258d-05c6-4614-8749-523a05c874d1/scratch/folhas/realtime-390x666-dpr3.png)): W e R não colidem mais e a sombra no piso ao redor do cubo se dissolve sem caixa cortada.
- **Fiapo ocre (`0,88..0,95 s`):** Em `1440` `mask_t_0.95` restam `1.093 px` na quina inferior direita (`q136 = 4.094 px`, `q137 = 0 px`; `390x666`: `q109 = 26.089 px`, `q110 = 0 px`). Na gravação real 60 fps (`rt_342_3.527s` `1440`, `rt_292_3.610s` `390x666`), cruza a borda em 1–2 quadros (~17–25 ms), praticamente imperceptível em velocidade normal.
- **Troca e Vitrines em tempo real:** Houve um salto/engasgo próximo à troca em tempo real (`75 ms` entre `rt_252` e `rt_255` desktop / `49,9 ms` rAF; `66 ms` mobile entre `rt_204` e `rt_207`), e as vitrines de vidro perfurando o chão duram ~150–250 ms (`rt_351..363` e `rt_304..325`), claramente visíveis a olho nu.
- **Caminhos de exceção:** Verificados ao vivo no `diagnostico.json` (`pularNaEntradaDiffStopPx: 0`, `pularNaSplashDiffStopPx: 0`, `reduzidoDiffStopPx: 0`, `perdaContextoT025: { restaurou: true, diffPx: 0 }`) e por inspeção de código (`bfcache`/`visibilitychange` usam o mesmo `HEAD`).

---

## 4. Veredito dos Gates (`q24-rodada.mjs` + Auditoria Fase 1)

- **Execução única ao vivo (`node tools/gauntlet/q24-rodada.mjs`, porta `4421`):** Exit `0` (`passouGeral: true`, `baselineReprovou1a4: true`, `dono0981Reprovou: true`, `intermediario6041Reprovou: true`, 3 sabotagens reprovaram como esperado; `quadroMedioMs: 0,92`, `p95: 1,76`, `piorQuadroCpu4xMs: 30,6`, `custoRelativoBaseline: 0,958` com amplitude `0,492..1,577` nos 5 pares AB/BA, `compilacoesNaDescida: 0`).
- **Auditoria Fase 1 (`49927cd..HEAD`) — Falhas estruturais no gate:**
  1. `hlrVsLine2_t0067_px` sonda `t = 0,067 s`, após `hlrFimS = 0,045 s` já ter ocultado o DOM (`0 px` garantido), perdendo os `1.070 px` (`0,025 s`) e `1.042 px` (`0,033 s`).
  2. `mascaraR_839_840_pct` sonda `0,839->0,840`, enquanto `camera.ts:256` mudou para `posicao.x > 0.501`; `pisoDentro` para em `tQ = 0,76 s` antes de `pisoTomSalaInicioS = 0,95..1,38 s`.
  3. `"Contido ±2 px >= 98%"` e cunha (`y = 0,25`) aprovaram `49927cd` (`99,69%`, `2,5 <= 12%`) e `0981091` (`99,69%`), além da grade `3x26` esparsa (~13 px) e descarte de arestas sobre fundo `< 140` em `maxDiff12Arestas`.
  4. `poseFinalVsBaseline` mascara `6.371 px` (`0,4916%`), ocultando a sombra indevida na porta (`porta-chao`, `maxD = 45`) e o engrossamento `uInflacaoM` das vitrines Q4/Q5.
  5. Sondas `#6`/`#9` das vitrines não capturam aramado/peças finas saindo pelo piso.

---

## 5. Folhas Entregues ao Dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/`)

- Desktop (`1440x900`, DPR 1): [encontro-wr-antes-depois-desktop-1440x900.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-antes-depois-desktop-1440x900.png)
- Celular (`390x844`, DPR 3): [encontro-wr-antes-depois-celular-390x844.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-antes-depois-celular-390x844.png)
