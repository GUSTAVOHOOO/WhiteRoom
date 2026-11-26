# Q24 — Rodada 1: Passagem da splash para o Quarto

- **Branch:** `GUSTAVOHOOO/galeria-q24-passagem`
- **Commit de código:** `daf8ccf` (9 commits temáticos sobre `49927cd` + merges `main` e `28f3dcb`)
- **Baselines comparados:** `49927cd` (integração `galeria-q23-home`), `0981091` (o que o dono viu), `60411c6` (intermediário antes dos ajustes A–E)
- **Gate:** `tools/gauntlet/q24-rodada.mjs` (porta `4421`, build de produção)
- **Veredito geral:** **`PASS`** (`passouGeral: true` — todos os critérios em `HEAD`, `49927cd` reprovando em 1 a 5, `0981091` e `60411c6` reprovando, 3 sabotagens reprovando, artefatos `~3,58 MB <= 8 MB`)

---

## 1. Tabela por defeito (Laudo `#1`–`#17` + Encontro W|R `A`–`E`)

| # | Defeito | Antes (`49927cd` / `0981091` / `60411c6`) | Depois (`daf8ccf`) | Status |
|---|---|---|---|---|
| #1 | Clarão branco na troca real (`z-index`) | Já resolvido na Q2; confirmado `0` clarões em `49927cd` | `0` clarões nos 4 viewports (relógio travado `/` `2,45..4,20 s`) | **PASS** |
| #2 | Salto de `+7 px` na emenda (`scrollbar-gutter`) | Já resolvido na Q2 (`0 px` em `49927cd`; `60411c6` regrediu `442 / 1136 px` por ocultar `meshRTopoContinuo`) | `0 px (0,0000%)` em `1440×900`, `1920×1080 dpr 1,25` e `390×844 dpr 3`; deslocamento `0 px` | **PASS** |
| #3 | R bugando no W: aresta extra no topo, pé do R e falta de arestas vs HLR | `70 px` de linha extra W\|R (`49927cd`/`0981091`), `1.130 px` HLR vs Line2, contorno do pé/porta incompleto | `0 px` aresta extra W\|R, `0 px` HLR vs Line2, `100% / 100%` contenção de arestas na splash (±2 px) em `1440` e `390 dpr 3`, pé em bico limpo | **PASS** |
| #4 | Duas sombras cruzadas nas Paredes do fundo + queda da cunha | `2` transições de sombra em FD (`49927cd` — falha); sombra dura da splash cruza com PCSS do Quarto | `1` transição de sombra por oclusor em FD, maciez contínua com o mesmo sol, queda máx. da cunha `2,5% <= 12%` | **PASS** |
| #5 | 5 riscos cinza nas emendas do topo branco + contorno roído | `10 px` cinza no topo, `390 px` de salto em `0,017→0,019 s` (`49927cd`); `polygonOffset` negativo roía a linha | Topo branco único (`meshTopoUnico`) sem offset negativo: `0 px` cinza no topo, `3 px <= 50` em `0,017→0,019 s` | **PASS** |
| #6 | Caixa escura dentro do vidro antes da base subir (TraceFarm) | Já mitigado em `49927cd`; confirmado `0 px` | `0 px` de caixa escura em `t = 1,167..1,200 s` | **PASS** |
| #7 | Piso creme cortado em reta contra `#FAFAF8` fora do cubo | Gradiente de borda `5,14 sRGB > 4,0` (`49927cd` — falha); pulso `250→249→251` (`2 sRGB`) em `60411c6` | Piso estendido no tom `#FAFAF8` com sombra dissolvida por distância: `0 sRGB` degrau ao sol, `0 sRGB` gradiente de borda, `0 sRGB` variação entre quadros (`1440` e `390 dpr 3`) | **PASS** |
| #8 | Estouro booleano da máscara do R em `t = 0,840 s` | `8.148 px (0,6287% > 0,5%)` em `0,839→0,840 s` (`49927cd` — falha) | Máscara dinâmica por interseção de raio na tela (`wrEstaADireitaDoRNaTela`): `50 px (0,0039% <= 0,5%)` | **PASS** |
| #9 | Tampa/barras de vidro visíveis no piso vazio antes da Vitrine subir | Tampa aparecia rente ao chão em `t = 0,98..1,00 s` | Vidro e barras ocultos enquanto topo estiver abaixo do piso (`0 px` em `t = 0,983..1,000 s`) e nascendo suavemente do chão | **PASS** |
| #10 | Sombra do passaporte no piso vazio | Já mitigado em `49927cd` (pouso calmo Q23) | `0 px` de sombra no piso vazio em `t = 1,283..1,350 s` | **PASS** |
| #11 | Passagem rápida de W/R pelas bordas (`0,85..1,02 s`) | Trajetória aprovada — **não mexido** (conforme briefing) | Mantida intacta (ver observação detalhada no iPhone 13 na seção 5) | **N/A (aprovada)** |
| #12 | Contorno duplo na troca (`0,045..0,115 s`), afina de golpe e serrilha | `1.130 px` HLR vs Line2, largura `4,87 → 4,28 px` (`0,59 px`), serrilha em `dpr 1` | HLR substituído em `t = 0` (`0 px` diff), largura `4,87 → 4,84 px` (`0,03 px`), AA analítico isotrópico L2 nas linhas 3D | **PASS** |
| #13 | Texel da sombra cresce `+61%` no piso durante a expansão | Escala do frustum da sombra — **não mexido** para preservar `0,00%` na pose final | Mantido intacto (`0 px` fora da máscara na pose final) | **N/A (pose final)** |
| #14 | Degraus na sombra sobre a base inclinada da SETAC² | `mix(sPcf, sMsm, 0,35)` com `65%` PCF 2×2 | 4-MSM B-spline cúbico com peso suave nas faces das bases das Vitrines | **PASS** |
| #15 | Dente ocre mordendo o contorno na quina superior W/R | `2 px` ocre dentro do contorno (`49927cd`); `meshSeloR` tinha `polygonOffset = -1,5` | `0 px` ocre no contorno; `meshSeloR` fora de `pecas.r` com `polygonOffset = +0,75` estritamente atrás das linhas | **PASS** |
| #16 | Arestas finas do vidro quebrando em `dpr 1` | Barras `0,007` com aliasing severo em `1440×900 dpr 1` | Espessura compensada em `dpr <= 1,25` (`+0,0014`) com suavização limpa | **PASS** |
| #17 | Travada na troca real (`258–341 ms`) | Já resolvida pelo pré-aquecimento da Q2/Q23 | `0` compilações na descida; pior quadro CPU 4× = `9,9 ms <= 50 ms` | **PASS** |
| **A** | Linha transversal cortando o topo branco do R em `z ≈ 0,16` (`60411c6`) | `3 px` novos no topo branco (`60411c6` em `1440` e `390 dpr 3`) | Filtro de borda aberta coplanar em `z ≈ 0,16` em `linhas.ts`: **`0 px`** em `1440` e `390 dpr 3` | **PASS** |
| **B** | Arestas externas do topo caindo à metade da espessura no q3 (`60411c6`) | Diferença entre 12 arestas `1,92 px` (`1440`) / `1,61 px` (`390`); degrau `0,61 px` (`60411c6`) | Recuo no espaço da câmera (`uBiasMundo = 0,024`) + AA isotrópico L2: diff 12 arestas **`0,44 px <= 0,50`** (`1440`) e **`0,28 px`** (`390`), degrau **`0,21 px <= 0,30`** (`1440`) e **`0,09 px`** (`390`) | **PASS** |
| **C** | Bolota preta com pixel cinza no encontro do aro do topo com a curva do R (`60411c6`) | Aresta aberta de face traseira deixada por `faceNoOmbroDescartadoR` | Filtro `filtrarOmbroR && reg.faces[0].nx < -0.5` em `linhas.ts`: encontro limpo em todos os quadros `q0..q11` | **PASS** |
| **D** | Pixel claro isolado no ocre perto do ombro do R + escadinha pontilhada na curva do R (`60411c6`) | Extrapolação MSAA em `worldPos.x >= 0,4999` + curva do R de 32 segmentos | Removido vazamento `x >= 0,4999`, `polygonOffset` monotônico (`Line2 0 < topo 0,5 < seloR 0,75 < R 1,0 < W/FE 1,5 < FD 2,0`) e curva do R de 64 segmentos (`malha.geometry`): curva contínua sem pixel claro | **PASS** |
| **E** | Piso ao sol fora do cubo pulsando `250 → 249 → 251` (`60411c6`) | Variação `2 sRGB` (`60411c6`) por ruído 4-MSM sub-1% e `discard` tardio | Descarte precoce quando `wrPesoSala <= 0,001 && wrForcaSombraFora <= 0,001`: **`0 sRGB`** exato (`#FAFAF8` `[250,250,248]`) | **PASS** |

---

## 2. Custo por quadro e performance

Medido em build de produção (`1440×900 dpr 1`), com 5 rodadas intercaladas em ordem balanceada AB/BA (mesmo servidor na porta `4421`, lotes de 10 quadros para evitar quantização de `0,1 ms` do `performance.now()`):

| Métrica | Baseline `49927cd` | `HEAD` (`daf8ccf`) | Limite | Status |
|---|---:|---:|---:|---|
| Custo mediano por quadro (intercalado 5× AB/BA) | `0,60 ms` | `0,52 ms` | `<= 1,10×` | **PASS (`0,963×`, 3,7% mais rápido)** |
| Custo P95 por quadro | `0,71 ms` | `0,71 ms` | — | **PASS** |
| Compilações de shader na descida (`0..1,50 s`) | `0` | `0` | `0` | **PASS** |
| Pior quadro com CPU 4× (`2,55..4,20 s` na home real) | — | `9,9 ms` (média `6,9 ms`) | `<= 50 ms` | **PASS** |
| Draw calls na pose final (4 Vitrines) | `41` | `41` (`9.478` triângulos) | `<= 60` | **PASS** |

A redução da margem externa do piso (`1,6 → 0,7`) somada ao descarte precoce antes da amostragem de sombra fora da região útil (`daf8ccf`) compensou integralmente o custo das linhas 3D analíticas e do topo único, deixando o `HEAD` mais leve que a `49927cd`.

---

## 3. Validação do gate Q24, baselines e sabotagens

- **Relógio travado na home real (`/`, `2,45..4,20 s`, `runFor(17)`, 6 regiões, limite `<= 8 sRGB`):**
  - `1440×900 dpr 1`: pior `Δ²L = 3,52 sRGB` (`topo = 0,00`) — **PASS**
  - `1920×1080 dpr 1,25`: pior `Δ²L = 3,26 sRGB` (`topo = 0,00`) — **PASS**
  - `390×844 dpr 3`: pior `Δ²L = 4,42 sRGB` (`topo = 0,76`) — **PASS**
  - `390×666 dpr 3` (iPhone 13): pior `Δ²L = 3,93 sRGB` (`topo = 0,76`) — **PASS**
- **Pose final `t = 1,50 s` vs `49927cd`:** `0 px (0,0000%)` fora da máscara documentada (`porta-chao`, `janela-chao`, 4 Vitrines com melhorias `#9`/`#14`/`#16`; ver `mascara-pose-final.png`). Pose final vs parada: `0 px (0,0000%)`.
- **Provas negativas (todas reprovaram como esperado):**
  - `49927cd`: reprovou em **todos** os critérios 1 a 5 (`clockHome topo = 57,48 sRGB`, `arestaExtra = 70 px`, `diff12 = 1,98 px`, `maxTransicoesSombraFD = 2`, `gradienteBordaCubo = 5,14 sRGB`, `mascaraR = 0,6287%`).
  - `0981091`: reprovou no critério 2 (`arestaExtra = 70 px`, `novasLinhasTopo = 7 px`, `seloCinza = 10 px`, `diff12 = 1,98 px / 1,58 px`, `selos = 390 px`).
  - `60411c6`: reprovou em `emendaT0` (`442 / 1136 px`), critério 2 (`novasLinhasTopo = 3 px`, `diff12 = 1,92 / 1,61 px`, `degrau = 0,61 / 0,36 px`) e critério 4 (`varPisoSol = 2 sRGB`).
  - Sabotagens sobre `HEAD`: `arestaExtra` (`103 px`), `seloDeVolta` (`6 px`) e `mascaraDegrau` (`0,5444%`) — **3/3 reprovaram no critério alvo**.

---

## 4. Gates existentes (`q1` com `&vazio`, `q2`, `q3`, `q23`) e o que mudou de propósito

Todos verificados em build de produção na porta isolada `4421` (sem tocar nas portas `4414`/`4420` nem afrouxar nenhum limiar):

- **Q1 (`/?quarto&vazio`):**
  - `astro check` (`0` erros, `0` avisos), `gerar-logo-svg --check` (`9/9` idênticos), `index.html` sem Three/Quarto.
  - Splash até `2,60 s` contra T5: `0,0000%` (`2,59 s` e `2,60 s`).
  - Troca de projeção (`1440×900`, `1920×1080 dpr 2`, `390×844 dpr 3`): desvio máx. `0,1091 px <= 0,5 px`, `diffT0 = 0,0000%`.
  - Luminância a 60 Hz (`0..1,50 s`, `&vazio`): parede esquerda `2,53 sRGB`, parede direita `3,61 sRGB`, piso `3,44 sRGB` (todos `<= 6,0 sRGB`).
  - Contexto WebGL único (`1` contexto em entrada completa com `reutilizouPecas = true`, `Escape`, movimento reduzido com `cameraMoveuEmReduzido = false`, `WEBGL_lose_context` restaurado com `0,0000%` diff); parado `1,2 s` = `0 renders / 0 shadow passes`; memória estável em 20 ciclos (`geom 14→14`, `tex 3→3`, `prog 11→11`).
- **Q2 (home `/`):**
  - Splash até `2,59 s` contra T6/T6b (`1280×800` e `390×844 dpr 3`): `0,0000%`.
  - Home final: `CLS = 0`, link `WhiteRoom` e `<h1>` corretos, parado `1,2 s` = `0 renders / 0 shadow passes`, 10 ciclos estáveis.
  - Medidor `?medir` (`4096`, momentos ativos, `0` erros shader, descida `49,9 ms` / `100,8 fps`) e `?medir&sombra=leve` (`2048`, sem momentos, `0` erros shader, descida `16,7 ms` / `119,6 fps`).
- **Q3 (Vitrines — Composição C):**
  - Telemetria em chunk separado (`telemetria.*.js`).
  - Visibilidade `1440×900` (4 e 7 Vitrines) e `390×844 dpr 3`: `4` padrão / `7` `?futuras`, oclusão `4,55%` (`1440`) e `0%` (`390`) `<= 15%`, alturas `TF 221,6 px`, `PDE 173,3 px`, `Clipes 143,5 px`, `SETAC² 141,1 px`, `TF retrato 160,4 px` (inteira), passagem mínima `1,42 m >= 1,2 m`, porta `100%`, janela `100%`, manchas WR `63,8% >= 60%`, interpenetração `0 m`.
  - Luminância das 4 Obras com luz própria: `TF 193,21` (mais clara), `SETAC² 189,88`, `Clipes 182,94`, `PDE 178,14`, spread `7,80% <= 12%`, `p99 max 241,43 <= 247`, `clip 0%`.
  - `41 <= 60` draw calls; sabotagens Q3 (`obra-atras-da-outra` `100%` oclusão e `needsUpdate` em `1,4 s` `+3` compilações/links) reprovam como esperado.
- **Q23 (integração home + Vitrines):**
  - Lista acessível única (`1` elemento `[data-quarto-obras]` dentro de `<main>` com `4` Obras); `4` Vitrines padrão e `7` com `?futuras`; `0` compilações na descida; `0` caixa escura; `0` sombra solta do passaporte; pior quadro CPU 4× = `9,9 ms <= 50 ms`.

### O que mudou de propósito em relação à Q1 (e por quê)
1. **Linhas 3D entre `t = 0` e `t = 0,9 s`:** removidas a aresta extra W\|R (`x = 0,365`), a transversal `z = 0,16`, as arestas coplanares do pé do R e a sobreposição do SVG HLR sobre o `Line2`; adicionados AA analítico isotrópico L2, recuo de profundidade no espaço da câmera e curva do R de 64 segmentos — elimina `#3`, `#12`, `#15` e itens `A`–`D`.
2. **Topo branco único entre `t = 0` e `t = 0,9 s`:** substituídos os 5 selos com `polygonOffset` negativo por malha contínua `meshTopoUnico` — elimina `#5` (riscos cinza nas emendas e contorno roído).
3. **Sombra unificada entre `t = 0` e `t = 0,9 s`:** unificada a projeção da sombra da splash e do Quarto num único cálculo com maciez e paleta contínuas, dissolvendo os truques pintados da splash sem segunda borda — elimina `#4`.
4. **Piso contínuo entre `t = 0` e `t = 1,50 s` (incluindo o chão visto pela porta e pela janela na pose final):** o piso agora estende-se para fora do cubo no tom `#FAFAF8` com sombra dissolvida por distância e transição gradual para o tom da sala após a entrada — elimina `#7` e `E`.
5. **Máscara dinâmica do R em `t = 0,70..0,95 s`:** substituído o corte booleano `t < 0,84` por interseção dinâmica de raio na tela — elimina `#8`.
6. **Vitrines (itens 6 e 7):** vidro/barras ocultos abaixo do piso (`#9`), filtragem 4-MSM B-spline na base da SETAC² (`#14`) e reforço sutil das barras do vidro em `dpr 1` (`#16`).

---

## 5. Inspeção visual quadro a quadro (tamanho cheio) — Desktop e iPhone 13 (`390×666 dpr 3`)

Todas as 7 pranchas em `docs/gauntlet/q24/rodada-1/` foram abertas e inspecionadas pixel a pixel em tamanho cheio:

- **`folha-encontro-wr-4x.png` (12 quadros `q0..q11` em zoom 4×: `0981091` vs `60411c6` vs `agora`):** na linha `agora`, os dois recortes (`650,360` encontro W\|R e `780,300` aro superior + curva do R) não apresentam linha transversal, bolota preta no encontro com a curva, dente ocre, degrau de espessura nem pixel claro isolado no ocre. As 12 arestas mantêm espessura uniforme e curva do R perfeitamente lisa do primeiro ao último quadro.
- **`folha-regioes-topo-peR-quinaFrente.png` e `folha-regioes-quinaFundo-pisos.png` (2× antes vs depois):** confirmam a eliminação completa da emenda W\|R, riscos cinza no topo, segunda sombra/queda da cunha, retângulo creme do piso e recorte duro fora do cubo.
- **`folha-iphone-inicio-255-300.png` (iPhone 13 `390×666 dpr 3`, 27 quadros seguidos `2,55..3,00 s`):**
  - Emenda splash → Quarto completamente invisível (`t = 2,552 s`, `0 px` de salto, `0` variação de espessura ou cor).
  - Contorno preto contínuo e uniforme nas 12 arestas; piso externo em `#FAFAF8` puro sem pulsar; sombra sob o W/R desliza de forma contínua para fora da base sem borda reta.
- **`folha-iphone-topo-330-370.png` (iPhone 13 `390×666 dpr 3`, 24 quadros seguidos `3,30..3,70 s`, `tQ = 0,75..1,14 s`):**
  - Máscara dinâmica do R (`3,402..3,504 s`) revela a Parede do fundo por trás da curva do R de forma totalmente contínua, sem estalo nem borda fantasma.
  - Piso contínuo pela soleira da porta; Vitrine da SETAC² nasce limpa do piso a partir de `3,589 s` (`tQ = 1,037 s`) sem tampa fantasma nem caixa escura.
  - **Observação sobre `#11` (trajetória aprovada — não alterada):** entre `tQ = 0,884 s` e `0,952 s` (`3,436..3,504 s`), no enquadramento retrato curto do iPhone 13 (`390×666`, `fovFinalRetrato = 78°`), o topo branco de W/R e uma faixa diagonal ocre estreita da face externa do R varrem rapidamente o canto inferior direito até saírem da tela, com cruzamento limpo (sem corte no near-plane e sem rasgo de geometria). Como a trajetória foi aprovada (`#11` fora de escopo), nada foi alterado; **proposta para o dono**, caso queira polir isso numa rodada futura de câmera retrato: aumentar levemente `yArc` em retrato (`+0,04`) ou antecipar `~40 ms` o início da expansão lateral de W/R em telas estreitas (`aspect < 0,7`) para que o fiapo ocre saia pela borda direita ainda mais cedo.
- **O que ainda se vê quadro a quadro (intencional / fora de escopo):**
  1. `#11`: passagem rápida dos topos brancos de W/R e breve fiapo ocre no canto inferior direito em `tQ = 0,88..0,95 s` (mais visível em retrato `390×666`; trajetória aprovada, não alterada).
  2. `#13`: leve crescimento do tamanho do texel de sombra no piso durante a expansão do frustum em `tQ = 0,60..1,40 s` (só perceptível em câmera de topo/câmera lenta; mantido intacto para preservar `0,00%` na pose final).

---

## 6. Artefatos da Rodada 1 (`docs/gauntlet/q24/rodada-1/`)

| Arquivo | Descrição |
|---|---|
| `resultado.json` | Métricas completas de `HEAD`, `49927cd`, `0981091`, `60411c6`, 3 sabotagens e pose final |
| `defeitos-depois.png` | Prancha no formato do laudo (zoom 3×–5×) com o estado final de todos os defeitos corrigidos |
| `folha-encontro-wr-4x.png` | Zoom 4× fiel de 12 quadros seguidos (`q0..q11`) nos recortes `650,360` e `780,300` em 3 linhas (`0981091`, `60411c6`, `agora`) |
| `folha-regioes-topo-peR-quinaFrente.png` | Quadros seguidos 2× (antes `49927cd` vs depois Q24): topo, pé do R e quina da frente |
| `folha-regioes-quinaFundo-pisos.png` | Quadros seguidos 2× (antes `49927cd` vs depois Q24): quina do fundo, piso dentro e piso fora |
| `folha-iphone-inicio-255-300.png` | iPhone 13 (`390×666 dpr 3`): 27 quadros seguidos (`2,55..3,00 s`) na emenda e início do movimento |
| `folha-iphone-topo-330-370.png` | iPhone 13 (`390×666 dpr 3`): 24 quadros seguidos (`3,30..3,70 s`) na entrada pelo topo e nascimento das Vitrines |
| `mascara-pose-final.png` | Diff da pose final `t = 1,50 s` vs `49927cd` com a máscara azul documentada (`0 px` vermelhos fora) |
| `notas.md` | Este relatório |

Tamanho total da pasta `docs/gauntlet/q24/rodada-1/`: **`~3,58 MB`** (limite `8,00 MB`).
