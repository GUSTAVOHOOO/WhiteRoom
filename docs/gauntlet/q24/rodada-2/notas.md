# Q24 — Rodada 2: Correção do laudo do crítico (passagem splash → Quarto)

- **Branch:** `GUSTAVOHOOO/galeria-q24-passagem`
- **Base da rodada 2:** `7396f8d` (Rodada 1 — nota 7,5 do crítico; crítica copiada em `docs/gauntlet/q24/rodada-1/critica.md`)
- **Commit final de código:** `7e33757`
- **Baselines comparados:** `49927cd` (integração `galeria-q23-home`), `0981091` (aprovado pelo dono), `60411c6` (intermediário A–E), `7396f8d` (controle obrigatório da Rodada 1)
- **Gate:** `tools/gauntlet/q24-rodada.mjs 2` (porta isolada `4421`, build de produção)
- **Veredito geral:** **`PASS`** (`passouGeral: true`, `poseFinalVsBaseline = 0 px / 0,0000%` sem máscara, `portaDiffPx = 0`, `custoRelativoBaseline = 0,889×`, artefatos `3,52 MB <= 8 MB`)

---

## 1. Commits da Rodada 2 (um por item + fechamento)

| Item | Commit | Resumo |
|---|---|---|
| **0 (Gate)** | `f2bbe22` | Endurece gate `q24-rodada.mjs` (HLR 17–34 ms, pose final sem máscara + porta `380,420 160x100`, contenção ±1 px, máscara R `0,80..0,90 s`, sonda de vidro/peças atravessando piso, vértice em V `390×666`) e copia crítica para `rodada-1/critica.md` |
| **1 (Porta/piso)** | `2e24bd2` | Dissolve extensão externa do piso com `(1 - uTomSalaPiso)` eliminando sombra azulada saindo pela porta na pose final, mantendo chão contínuo sem faixa nem degrau na soleira durante a entrada |
| **2 (Subida Vitrines)** | `320f75d` | Sobe pedestal + base branca primeiro (`u ∈ [0, 0,62]`) e faz Mini-mundo + vidro + 12 barras emergirem a partir do topo da base (`u ∈ [0,28, 1,0]`) com recorte no topo da base; mantém janelas `JANELAS_SOBEM` aprovadas |
| **3 (HLR e construção)** | `32abbda` | Separa camadas SVG `[data-hlr-camada="contorno"]` (encerra em `0,016 s`, `<= 0,024 s`) e `[data-hlr-camada="construcao"]` (saída suave `0,024 → 0,115 s`, ainda visível em `+0,051 s` como na `0981091`) |
| **4 (Vértice V + cantos)** | `9fc5ac8` | Ancora arestas internas do topo W/R em `(B, 0,5, B)` durante a expansão (fecha rasgo em V em `390×666`), reduz bias de arestas de profundidade recuadas (`0,02×`), usa topo reto (`butt`) nos trechos retos e miters limpos nos cantos |
| **5 (Barras 7 mm / Q4)** | `d8f946c` | Remove engrossamento permanente de `+4,8 mm` (`uInflacaoM = 0,0024`) em `dpr <= 1,25` e restaura barras `7 mm` opacas + `folga = 0,004` + sombra `mix(sPcf, sMsm, 0,35)` aprovados |
| Estabilização / 0 px | `23db24e`, `dfb8ef8`, `0c22108`, `e020e41`, `76772d0` | Estabiliza margem `pauseAt` do relógio travado, funde miters em 1 draw call, restaura malha exata do piso na pose final (`tomSalaPiso >= 0,999`) e cria `matBarrasInst` antes de `matCorpo` para `0 px` exato na pose final sem máscara |
| Qualidade / Perf | `54a3e16`, `a4e5abb`, `7e33757` | Elimina aviso HLSL `X4000` em `wrEstaADireitaDoRNaTela` (`0` avisos WebGL em Q2/Q3), cacheia `castShadow` das Vitrines (evitando 8 `traverse()`/quadro) e atualiza buffers de `LineSegments2` in-place sem realocar VBO por quadro |

**Arquivos protegidos intactos (`git diff --stat 7396f8d..HEAD`):** `global.css`, `Header.astro`, `logo-header.ts`, `controlador.ts`, `src/scripts/quarto/navegacao/`, `rotas/` — **0 alterações**. Trajetória da câmera mantida intacta.

---

## 2. Prova de controle obrigatório (reprovação da `7396f8d` e baselines no gate endurecido)

Antes de qualquer correção de código (commit `f2bbe22`), o gate endurecido foi executado contra a ponta da Rodada 1 (`7396f8d`) e contra as baselines `49927cd`, `0981091` e `60411c6`:

| Alvo de controle | Resultado no gate R2 | Métricas reprovadas |
|---|---|---|
| **`7396f8d` (Rodada 1)** | **FAIL** (como obrigatório) | `hlrVsLine2_017_034_px = 11.961 px` (`t17ms: 11961`, `t25ms: 125`, `t33ms: 85 > 0`); `poseFinalVsBaseline = 6.371 px (0,4916%)`; `portaDiffPx = 1.449 px > 0`; `maxVidroPecasAtravesPisoPx = 38.042 px` (`tracefarm@k78 t=1,300s hBase=0,000m`); `gapVerticeV390x666Px = 74 px` (`t885: 37`, `t901: 54`, `t915: 74 > 3`) |
| **`49927cd` (baseline Q23)** | **FAIL** (critérios 1–5) | `clockHome topo = 30,60 sRGB > 8`; `maxForaContencao1Px = 92 px > 50`; `arestaExtra = 70 px`; `seloCinza = 29 px`; `diff12 = 1,98 px`; `maxTransicoesSombraFD = 2`; `gradienteBordaCubo = 5,14 sRGB`; `mascaraR_080_090 = 0,6287% > 0,5%` |
| **`0981091` (commit do dono)** | **FAIL** (critério 2) | `maxForaContencao1Px = 92 px` (`1440`) / `154 px` (`390`) `> 50`; `arestaExtra = 70 px`; `novasLinhasTopo = 25 / 22 px`; `seloCinza = 29 / 27 px`; `diff12 = 1,98 / 1,58 px`; `selosAtivos_017_019 = 390 px` |
| **`60411c6` (intermediário A–E)** | **FAIL** (emenda, critério 2 e 4) | `emendaT0 = 442 / 1.136 px`; `maxForaContencao1Px = 280 / 405 px`; `novasLinhasTopo = 7 / 5 px`; `diff12 = 1,92 / 1,61 px`; `varPisoSol = 2 sRGB` |
| **3 Sabotagens em `HEAD`** | **3/3 FAIL** no critério alvo | `arestaExtra` (`103 px`), `seloDeVolta` (`23 px`), `mascaraDegrau` (`0,8919% > 0,5%`) |

---

## 3. Tabela PASS/FAIL — Rodada 2 (`7e33757`)

| Critério / Item | Limite | `7396f8d` (R1) | `HEAD` (`7e33757`) | Status |
|---|---|---|---|---|
| **Emenda `t=0`** (`1440`, `1920 dpr 1,25`, `390 dpr 3`) | `0 px (0%)`, desloc. `<= 0,5 px` | `0 px` | `0 px / 0 px / 0 px`, desloc. `0 px` | **PASS** |
| **Relógio travado home `/`** (4 viewports, 7 regiões incl. `pisoDentroSala`) | `<= 8 sRGB`, `0` clarões, `trocaHomeDiffPx = 0` | `PASS` (sem `pisoDentroSala`) | `3,52 / 3,26 / 4,43 / 4,09 sRGB`, `0` clarões, `0 px` troca em todos os 4 | **PASS** |
| **Item 1 — Pose final sem máscara vs `49927cd` (`caixasMascara: []`)** | `0,0000%`, `portaDiffPx = 0` | `6.371 px (0,4916%)`, porta `1.449 px` (**FAIL**) | **`0 px (0,0000%)`**, **`portaDiffPx = 0 px`** | **PASS** |
| **Item 1 — Chão contínuo na entrada** | degrau `<= 3`, gradiente `<= 4`, var `0 sRGB` | `0 / 0 / 0` | `0 / 0 / 0 sRGB` (`1440` e `390 dpr 3`) | **PASS** |
| **Item 2 — Vidro/peças das Vitrines furando o piso** (`k=58..86`) | `0 px` | `38.042 px` (**FAIL**) | **`0 px`** em todos os quadros da subida | **PASS** |
| **Item 3 — Fantasma HLR sobre Line2** (`17, 25, 33 ms`) | `0 px` | `11.961 / 125 / 85 px` (**FAIL**) | **`0 / 0 / 0 px`** (contorno encerra em `0,016 s`, construção sai suave `0,024 → 0,115 s`) | **PASS** |
| **Item 4 — Vértice em V no topo em `390×666 dpr 3`** (`885, 901, 915 ms`) | `<= 3 px` | `37 / 54 / 74 px` (**FAIL**) | **`0 / 0 / 0 px`** | **PASS** |
| **Item 4 — Contenção de contorno ±1 px e pontinhas nos cantos** | `<= 50 px` fora | `49927cd/0981: 92/154 px` | **`17 px`** (`1440`) e **`4 px`** (`390 dpr 3`), cantos limpos em 4× | **PASS** |
| **Item 5 — Barras das Vitrines em `dpr 1` e Q4** | Pose final `0 px`, barras `7 mm` | `+4,8 mm` permanente (**FAIL**) | `7 mm` opacas restauradas, **`0 px`** pose final | **PASS** |
| **Encontro W\|R (A–E preservados sem regressão)** | `0 px` extra/topo/cinza/ocre, `diff12 <= 0,5`, `degrau <= 0,3` | `0 / 0 / 0 / 0`, `diff12 0,44`, `degrau 0,21` | `0 / 0 / 0 / 0`, **`diff12 0,25 px`** (`1440`/`390`), **`degrau 0,17 / 0,07 px`** | **PASS** |
| **Máscara do R varredura `0,80..0,90 s`** (passo `5 ms` + `839/840`) | `<= 0,5%` | `0,3698%` | **`0,3698%`** (pior `0,839→0,840 s`, contínuo) | **PASS** |
| **Uma sombra + cunha contínua** | `<= 1` transição FD, queda `<= 12%` | `1`, `2,5%` | **`1` transição**, queda **`2,5%`** | **PASS** |
| **Performance (5× AB/BA + CPU 4× + compilações)** | `<= 1,10×`, CPU 4× `<= 50 ms`, `0` comp. | `0,963×`, `9,9 ms`, `0` | **`0,889×`** (11,1% mais rápido que `49927cd`), `0,72 ms` med (`P95 1,01 ms`), **CPU 4× `10,6 ms`** (`média 7,68 ms`), **`0` comp.** | **PASS** |
| **Artefatos da pasta `rodada-2/`** | `<= 8,00 MB` | `3,58 MB` | **`3,52 MB`** | **PASS** |

---

## 4. Resposta ao Item 5 — O engrossamento de `+4,8 mm` valia depois, na Q4?

**Sim.** Em `7396f8d`, o material compartilhado `criarMaterialBarrasVidro()` aplicava `uInflacaoM = 0,0024` (em cada face, logo **`+4,8 mm`** na largura total de cada barra, subindo de `7 mm` para **`11,8 mm`**, `+69%`) permanentemente sempre que `dpr <= 1,25` — sem desligar ao fim da entrada. Isso afetava tanto a **pose final** (quebrando a equivalência com a `0981091`) quanto a **aproximação da Q4**, onde as barras de `11,8 mm` ficariam visivelmente grossas demais em close-up. Além disso, `folga = 0,006` e a mistura `mix(sPcf, sMsm, 0,65)` nas bases alteravam a pose final aprovada.

**Correção adotada (`d8f946c`):** removida integralmente a inflação geométrica `uInflacaoM` em `dpr 1`, restauradas as barras originais de `7 mm` opacas, `folga = 0,004` da redoma de vidro e a receita de sombra `mix(sPcf, sMsm, 0,35)` aprovadas na `0981091`/`49927cd`. Resultado: pose final `0 px (0,0000%)` sem máscara e Q4 100% fiel ao desenho aprovado.

---

## 5. Verificação de `npm run check`, `npm run build` e gates `q1 (&vazio)`, `q2`, `q3`

- **`npm run check`:** `0` erros, `0` avisos (`101` arquivos).
- **`npm run build`:** limpo, `0` erros.
- **`Q1 (&vazio)` (porta isolada `4421`):**
  - `gerar-logo-svg --check`: `9/9` idênticos; `index.html` sem Three/Quarto.
  - Troca de projeção (`1440×900`, `1920×1080 dpr 2`, `390×844 dpr 3`): desvio máx. **`0,1091 px <= 0,5 px`**, `diffT0 = 0 px (0,0000%)`.
  - Contexto WebGL único (`numCtx = 1`, `reutilizouPecas = true`), movimento reduzido (`cameraMoveuEmReduzido = false`), parado `1,2 s` = `0 renders / 0 shadow passes`, memória 20 ciclos sem vazamento (`geom 17→14`, `tex 3→3`, `prog 12→11`), `0` erros de console e **`0` avisos WebGL**.
  - *(Nota: o script bruto `q1-rodada.mjs` exige o diretório temporário externo `wr-p1-ref-capturas` da antiga branch P1; a verificação integral de `&vazio` foi executada na porta `4421` e a luminância 60 Hz oficial foi validada pelo passo 6 do `q2-rodada.mjs`: `FE=3,09`, `FD=3,62`, `Piso=3,48 sRGB <= 6,0 sRGB`.)*
- **`Q2` (`q2-rodada.mjs`):** **10/11 PASS** — `checkBuildConsole: PASS` (`0` erros, **`0` avisos WebGL** após `54a3e16`), `ate260IgualT6: 0,0000%`, `projecaoELuminancia: 0,1091 px` e `3,09 / 3,62 / 3,48 sRGB`, `headerFinalECls: 0% / CLS 0`, `semEngasgo4x: desk 33,4 ms / mob 41,6 ms <= 50 ms`, `caminhosExcecao: 14/14`, `contexto=1 parado=0/0 mem10=estável`, `sabotagens: 3/3`. Único `FAIL` esperado é `descidaIgualQ1` (`8,1419%`), pois a home `/` contém as 4 Vitrines da Q23 e as melhorias visuais da Q24 em relação ao snapshot vazio congelado da Q1.
- **`Q3` (`q3-rodada.mjs`):** **PASS completo (`12/12` critérios)** — `checkBuildConsole: true` (`0` avisos WebGL), `visibilidadeChegada: true` (`TF 221,6 px`, `PDE 173,3 px`, `Clipes 143,5 px`, `SETAC² 141,1 px`, oclusão `4,5% <= 15%`, passagem `1,42 m >= 1,2 m`, manchas WR `63,8% >= 60%`), `luminanciaVitrines: true` (`spread 7,73% <= 12%`), `semManchasForaVitrines: 0%`, **`custoChamadasEMs: true`** (`41 dc <= 60`, `0,34 ms` com 4 Vitrines), `zeroCompilacoes09a16: true`, `poseParadaEMemoria20x: true` (`geom 42→42, tex 7→7, prog 17→17`), `sabotagensReprovaram: 5/5`.

---

## 6. Inspeção visual (tamanho cheio + recortes 4×, `2,40–5,50 s`, 4 viewports)

Inspecionados quadros em tamanho cheio e recortes 4× (`HEAD` vs `0981091` e `7396f8d`) em `1440×900 dpr 1`, `1920×1080 dpr 1,25`, `390×844 dpr 3` e `390×666 dpr 3`, além das pranchas da pasta `docs/gauntlet/q24/rodada-2/` e das folhas oficiais `-r2` geradas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/`:

- **`encontro-wr-antes-depois-desktop-1440x900-r2.png` e `encontro-wr-antes-depois-celular-390x844-r2.png`:** encontro W\|R preservado integralmente (sem aresta extra, sem transversal, sem bolota, sem dente ocre, espessura uniforme), cantos de W, janela, porta e perna do R limpos em 4× sem pontinhas arredondadas, e raios de construção da splash presentes em `+0,051 s` saindo suavemente antes do zoom (`0,115 s`).
- **`pose-final-antes-depois-1440x900-r2.png`:** sombra azulada na porta (`380,420 160x100`) completamente eliminada (`0 px` em `pixelmatch` contra `49927cd` e `0981091`); barras `7 mm` idênticas à referência.
- **`folha-iphone-topo-330-370.png` (`390×666 dpr 3`):** vértice interno em V 100% fechado em `0,884 / 0,901 / 0,918 s` (`0 px` de rasgo), piso contínuo na soleira em `0,85 s`, e bases brancas das Vitrines emergindo sólidas antes do vidro e dos Mini-mundos.

### O que ainda se vê (intencional / fora de escopo)
1. **Diferença sub-limiar (`~5 sRGB`) na soleira da porta em `Diff ×12` contra `0981091`:** ao suprimir `recPorta` na oclusão de contato do piso (`N.y <= 0,75`), removeu-se a leve faixa cinzenta de AO de `~5 sRGB` no chão dentro da espessura da porta para manter o piso contínuo sem faixa na entrada (`0 px` em `pixelmatch 0,1`, imperceptível a olho nu em 1×).
2. **`#11` (trajetória aprovada):** passagem rápida dos topos brancos de W/R e breve faixa ocre no canto inferior direito em `390×666 dpr 3` (`0,88..0,95 s`). Não alterado por ser trajetória aprovada.
3. **`#13` (escala do frustum de sombra):** leve variação de tamanho do texel no piso durante a expansão (`0,60..1,40 s`), mantido intacto para preservar `0,0000%` na pose final.

### 3 maiores fraquezas remanescentes
1. **Sensibilidade do benchmark intercalado AB/BA à carga da máquina Windows:** com quadros sub-milissegundo (`~0,72 ms`), oscilações de clock/agendador do SO podem introduzir variância entre rodadas (embora o `HEAD` `7e33757` seja consistentemente mais rápido após o cache de `castShadow` e atualização in-place de `LineSegments2`: `0,889×`, 4 de 5 pares abaixo de `0,90×`).
2. **Miters estáticos apenas enquanto `expansaoQuarto == 0` (`t < 0,25 s`):** após o início da expansão, a camada de miters se desliga e os vértices passam a depender apenas das tampas retas (`butt`) de `LineSegments2`; como as linhas já estão afinando e em perspectiva inclinada, não há defeito visível em 1×, mas em zoom extremo 4× a >0,35 s os cantos externos podem mostrar micro-chanfro de ~0,5 px.
3. **Aliasing natural das barras `7 mm` em `1440×900 dpr 1`:** ao remover a inflação permanente de `+4,8 mm` para preservar a pose final e a Q4, volta a existir o serrilhamento fino nativo de geometria `7 mm` em tela `dpr 1` (exatamente igual ao da `0981091` aprovada pelo dono).
