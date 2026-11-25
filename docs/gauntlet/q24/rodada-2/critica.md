# Crítica Q24 — Rodada 2 (branch `GUSTAVOHOOO/galeria-q24-passagem`, ponta `28d77d6`)

**Veredito:** **FAIL — Nota 7,8 / 10**  
*(Aprovação exige `>= 8,5` e zero defeitos visíveis a olho nu. A Rodada 2 corrigiu de forma limpa a emenda W|R, HLR vs Line2, saída suave das linhas de construção, vértice em V no `390x666`, barras das Vitrines em `dpr 1`, sombra pela porta e os defeitos A–E, mas introduziu uma regressão flagrante a olho nu no pouso do Passaporte em tempo real e em relógio travado, segue `+4.096 B` acima do teto gzip-9 e reprovou na execução única do `q24-rodada.mjs 2` em máquina ociosa por `custoRelativoBaseline: 1,19 > 1,10`.)*

---

## Top 4 falhas (mais grave primeiro)

1. **CRÍTICA (visível a olho nu em 60 fps e relógio travado) — Passaporte ("peça surgindo do nada") brota no rodapé do fundo e flutua solto no ar durante a subida da TraceFarm**
   - **Quadros / tempos (relógio travado):**
     - `1440x900-dpr1`: `q105` (`5.069 s` — pedestal TraceFarm ainda baixo, sem vidro), `q106` (`5.103 s` — `tQuarto ≈ 1,292 s`: Passaporte surge aparentemente apoiado/colado na emenda parede/piso do fundo enquanto a cúpula da TraceFarm ainda não existe), `q107` (`5.137 s` — flutua no ar acima do vidro subindo), até `q109` (`5.205 s` — ainda ~20 cm acima do topo do vidro).
     - `390x666-dpr3`: `q106` (`5.102 s` — Passaporte solto no fundo acima da TraceFarm).
   - **Em velocidade real (60 fps):**
     - `1440x900-dpr1`: `rt#356` (`7.47 s`) a `rt#362` (`7.57 s`) — visível em `rt#358` (`7.51 s`) grudado no rodapé ao fundo antes da subida do vidro, e solto no ar em `rt#360` (`7.54 s`).
     - `390x666-dpr3`: `+1.36s` (`4.07 s`) a `+1.50s` (`4.22 s`) — claramente percebido a olho nu no fluxo normal.
   - **Causa no código:** [src/scripts/quarto/vitrines/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q24-passagem/src/scripts/quarto/vitrines/index.ts#L316-L326) atrasou o vidro/topo para `(uSubida - 0.28) / 0.72` (`topoVisivel` exige `alturaBase > 0.05`), mas manteve `PASSAPORTE_POUSO_*` (`1.24..1.62 s`) sem o mesmo atraso, e [src/scripts/quarto/vitrines/vitrine.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q24-passagem/src/scripts/quarto/vitrines/vitrine.ts#L728-L735) ignora `elevacaoBaseM <= 0` (`const yOffPass = elevacaoBaseM > 0 ? ... : deslocYPassaporteM`), mantendo o Passaporte na cota final enquanto a vitrine abaixo dele está oculta ou abaixo do piso.
   - **Evidências:** [passaporte-subida-1440x900-dpr1.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/passaporte-subida-1440x900-dpr1.png), [passaporte-subida-390x666-dpr3.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/passaporte-subida-390x666-dpr3.png), [realtime-1440x900-entrada-passaporte.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/realtime-1440x900-entrada-passaporte.png), [realtime-390x666-dpr3.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/realtime-390x666-dpr3.png).

2. **Peso do bundle `modo-quarto + vitrines` em `gzip -9` acima do teto (`+4.096 B`)**
   - Teto de referência (`q3-rodada.mjs:35` `BASELINE_R1_QUARTO_BYTES.modoQuartoGz`): **`43.630 B`**.
   - `49927cd`: `16.228 B` (`modo-quarto`) + `24.757 B` (`vitrines`) = **`40.985 B gz9`** (`+2.645 B` de folga).
   - `7396f8d` (R1): `19.532 B` + `26.621 B` = **`46.153 B gz9`** (`-2.523 B`).
   - `28d77d6` (R2 / HEAD): `20.529 B` (`62.035 raw`) + `27.197 B` (`86.719 raw`) = **`47.726 B gz9`** (**`+4.096 B` acima do teto**, `+1.573 B` sobre a R1).
   - **Onde enxugar sem mudar 1 pixel:** substituir `three/addons/lines/` (`32.134 B raw / 10.990 B gz9`); minificar comentários/espaços de GLSL (`1.076 B` + `2.091 B` = `3.167 B gz9`); carregar `futuras.ts` sob demanda (`~559 B gz9`); trocar `BufferGeometryUtils.mergeGeometries`.

3. **Gate `q24-rodada.mjs 2` reprovou na execução única em máquina limpa (`passouGeral: false`) + lacunas nas sondas**
   - Em máquina limpa (`FreeRAM = 3,38 GB`, `CPU = 8%`, `RAM livre` reportada pelo script `3,20 GB`), `node tools/gauntlet/q24-rodada.mjs 2` retornou **`exit code 1`** porque `performance.custoRelativoBaseline` fechou em **`1,19 > 1,10`** (`performance.passou: false`, rodadas intercaladas `[1.19, 0.75, 1.07, 1.583, 1.547]`; `quadroMedioMs: 0,75 ms` vs `baseline` `0,48..0,64 ms`, `piorQuadroCpu4xMs: 8,7 ms <= 50 ms`).
   - Lacunas do gate: `hlrVsLine2_017_034_px` só roda em `/?quarto&t=0` (não em `/`), oculta apenas `contorno` sem testar existência/fade de `construcao` e só mede `>= 0,017 s` (pula `0,006..0,016 s` após `hlrFimS = 0,016 s`); `maxVidroPecasAtravesPisoPx` encerra por vitrine assim que `alturaOpacaAcimaPisoM > 0,001`, deixando passar o Passaporte solto acima do piso.

4. **Reversão de `luz.ts` reintroduz leve serrilhado na borda oblíqua da base `SETAC²` + estalo binário discreto de `mascaraR` (`4.793 px`)**
   - Em [src/scripts/quarto/vitrines/luz.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q24-passagem/src/scripts/quarto/vitrines/luz.ts#L231-L239), reverter do B-spline `0.80` da R1 de volta para `wrLerMomentosLod(..., 0.8)` com `mix(sPcf, sMsm, 0.35)` preserva `0 px` com a `49927cd`, mas devolve leve degrau na sombra oblíqua frontal/lateral da base `SETAC²` em [porta-sombra-e-setac2-final.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/porta-sombra-e-setac2-final.png).
   - Em [src/scripts/quarto/camera.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-q24-passagem/src/scripts/quarto/camera.ts#L265), `mascaraDireitaRAtiva = posicao.x > 0.501` ainda desliga em degrau binário em `0,839 -> 0,840 s` (`4.793 px` / `0,3698%`, observado entre `q092-4.627` e `q093-4.661` no recorte `760,180 560x680` em [mascaraR-090-094.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/mascaraR-090-094.png)), embora discreto durante o zoom rápido.
   - Em tempo real sem cache de shaders, o primeiro contexto (`1440x900-dpr1`) teve compilação inicial em `tSplashMs = 6,1 ms` (`maxRaf = 3.593,7 ms`) e `58,1 ms` em `618 ms`, mas **0 engasgos `> 33 ms`** durante a troca e descida; contextos seguintes (`390x666` etc.) rodaram sem engasgos na entrada.

---

## Auditoria item a item (Rodada 2 + Regressões)

| Item | Estado | Evidência resumida |
| :--- | :--- | :--- |
| **(0) Gate endurecido primeiro** | **Parcial / PASS no endurecimento** | Entre `f2bbe22..28d77d6`, nenhuma tolerância, janela ou máscara foi afrouxada (`caixasMascara: []`, `poseFinalPortaDiffMaxPx: 0`); `alturaOpacaAcimaPisoM` endureceu (`0,015 -> 0,001`) e `pisoDentroSala` aproximou-se da porta (`bMin+0.1 r20`). As 3 sabotagens reprovaram. Mas deixou passar o Passaporte e a execução única reprovou em performance (`1,19x`). |
| **(1) Sombra azulada pela porta na pose final** | **PASS** | `poseFinalPortaDiffMaxPx: 0` vs `49927cd`; sem máscara vs `0981091` em `1440x900` há `0 px > 10 sRGB` fora do header (`semHeader: 829 px <= 10 sRGB` de subpixel em quina/borda pelo delta de `0,017 s` de chegada em `5,494 s`). Vão da porta contínuo e iluminado em [porta-sombra-e-setac2-final.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/porta-sombra-e-setac2-final.png). |
| **(2) Vidro e peças das Vitrines na subida** | **FAIL** | Vidro através do piso foi corrigido (`maxVidroPecasAtravesPisoPx: 0`), porém o Passaporte aparece solto no fundo / flutuando acima da TraceFarm em `q105..q109` (`5.069..5.205 s`) e em tempo real. |
| **(3) Fantasma HLR sobre Line2 e saída das linhas de construção** | **PASS** | `hlrFimS = 0,016 s` elimina linhas HLR fantasmas; `construcao` sai suavemente entre `0,024` e `0,115 s` em [hlr-e-construcao-1440x900.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/hlr-e-construcao-1440x900.png). |
| **(4) Vértice em V no `390x666` e pontinhas** | **PASS** | `gapVerticeV390x666Px: 0` no gate; inspeção quadro a quadro em `390x666`, `390x844`, `844x390` e `1920x1080` confirma cantos em *miter* fechados sem pontinhas em [vertice-V-e-pontinhas-390x666.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/vertice-V-e-pontinhas-390x666.png). |
| **(5) Barras das Vitrines em `dpr 1` e `dpr 3`** | **PASS** | Inflação de `+4,8 mm` removida; `folga = 0,004` restaurada antes do vidro. Closes `frente` e `tres-quartos` (`tracefarm`, `setac2`, `pde`, `clipes`) nítidos em `1440x900 dpr 1` e `390x844 dpr 3` em [vitrines-perto-dpr1-vs-dpr3.png](file:///C:/Users/Windows%2011/.gemini/antigravity-cli/brain/97a078da-74da-495b-ab6a-98ff4cc6bc30/scratch/folhas/vitrines-perto-dpr1-vs-dpr3.png). |
| **Regressão Encontro W\|R** | **PASS** | O defeito de `0981091` (traço claro/sobreposição no topo do R e encontro W\|R) não ocorre em `HEAD` no desktop nem no celular (`encontro-WR-desktop-4x.png`, `encontro-WR-mobile-390x666.png`). |
| **Regressão A (`780,300 180x110`)** | **PASS** | Sem risco diagonal cruzando o topo branco do R em `HEAD` (havia em `60411c6`). |
| **Regressão B (`500,220 200x120`)** | **PASS** | Arestas do topo à espessura total desde `+0`, sem meia-espessura no 3º quadro (como ocorria em `60411c6` `q32`). |
| **Regressão C (`800,325 70x40`)** | **PASS** | Sem borrão/degrau preto na junção do aro com a curva do R (presente em `60411c6` `+1/+2`). |
| **Regressão D (`1033,386` e `820,360 130x100`)** | **PASS** | Escadinha/halo na curva do R corrigida; varredura completa do ocre no R em `1440x900` e `1033,386` em `1920x1080` deu `0` pixels claros isolados. |
| **Regressão E (`420,640` e `720,740`, `4,025..4,180 s`)** | **PASS** | Em `4,025..4,180 s` no relógio travado ambos os pontos ainda estão no fundo off-white (`250,250,248`, delta `0` em `HEAD` vs `2` em `60411c6`); acompanhando a descida no piso (`4,50..5,45 s`) e no gate (`maxVarPisoSolEntreQuadrosSrgb: 0`), sem oscilação de luz no piso em `HEAD`. |

---

## Notas técnicas da Fase 1 e Fase 2

- **Câmera (`camera.ts`):** apenas `+10` linhas para `opacidadeConstrucao`; nenhum valor da trajetória, FOV ou sol foi alterado.
- **Vitrines e parâmetros (`parametros.ts`, `vitrine.ts`, `luz.ts`):** janelas `JANELAS_SOBEM` preservadas; `line2FadeInFimS` (`0,024 -> 0,012`), `hlrFadeOutInicioS` (`0,016 -> 0,006`), `hlrFimS` (`0,045 -> 0,016`), `construcaoFadeOutInicioS` (`0,024`), `construcaoFimS` (`0,115`).
- **Origem dos limites:** `50 px` (`contencao1PxForaMaxPx`) é empírico entre `HEAD` (`17`/`4 px`) e `0981091` (`92`/`154 px`); `0,5%` (`mascaraR`) é empírico entre `HEAD` (`0,3698%`) e `49927cd` (`0,9899%`); `0,115 s` vem do `hlrFimS` original de `49927cd`. `descidaIgualQ1 = 8,14%` em `q2-rodada.mjs` é esperado porque compara `/?quarto=entrada` (com Vitrines e ajustes da Q24) ao `main` anterior às Vitrines.
- **Buffers in-place e caches (`7e33757`, `a4e5abb`):** seguros para pular, voltar, ocultar aba, desmontar/remontar na Q5 e troca de viewport/DPR (`frustumCulled = false` nas `Line2`, atualização de `uDpr`/`aaPadPx` no resize). Teste empírico `seek(0 -> 1.75 -> 0.4 -> 1.25 -> 0)` + `setViewportSize(390x844)` teve `0` erros e `0 px` de diferença no canvas WebGL abaixo do header HTML (`2.636 px` apenas na faixa do header em `y = 13..64`).
- **Pose final sem máscara vs `0981091`:**
  - `1440x900-dpr1` (`5,494 vs 5,490 s`): `1.602 px > 0` (`0,1236%`), `0 px > 25`, `0 px > 10` fora do header.
  - `1920x1080-dpr1.25`: `2.454 px > 0` (`0,0757%`), `128 px > 10` (header/quina/janela).
  - `390x844-dpr3`: `6.869 px > 0` (`0,2319%`); `390x666-dpr3`: `6.523 px > 0` (`0,2790%`); `844x390-dpr3`: `2.509 px > 0` (`0,0847%`) — diferenças concentradas no header e subpixels da soleira/quina/janela (em `390x844`, `0981091` trocou em `3,770 s` vs `HEAD` em `3,350 s`, estando a `1,717 s` contra `2,142 s` já pousada do `HEAD`). No gate em `t = 1,75 s` exato vs `49927cd`, `poseFinalVsBaseline` deu **`0 px`**.

---

## Folhas `-r2-critico` copiadas para `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q24/`

- [encontro-wr-desktop-1440x900-r2-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-desktop-1440x900-r2-critico.png) (`2260x932`)
- [encontro-wr-celular-r2-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/encontro-wr-celular-r2-critico.png) (`2160x1720`, `390x666` + `390x844` DPR 3)
- [pose-final-desktop-1440x900-r2-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/pose-final-desktop-1440x900-r2-critico.png) (`2200x550`)
- [pose-final-celular-390x844-r2-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/q24/pose-final-celular-390x844-r2-critico.png) (`1660x1269`)
