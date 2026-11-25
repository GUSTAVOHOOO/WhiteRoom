# Crítica Independente — Integração Parte 4 (`6a9af92`)

- **Veredito:** **FAIL — 8,0 / 10** *(PASS exige `>= 8,5` e nenhuma falha perceptível ao visitante).*
- **Alvo:** `GUSTAVOHOOO/galeria-integra` @ `6a9af92` (bases aprovadas `4ea7185` e qualidade `3691076`, porta `4431`).
- **`git status --short`:** vazio (idêntico ao início; nenhuma edição no repositório).
- **Fora da conta (citados):** avisos `X4000`, `chegadaIdentica` e peso antigo da Q24; visual da navbar atual.

---

## 1. Fase 1 — Auditoria estática (sem navegador)

### 1.1 Merge `379ed49` (`quarto.ts`, `navegacao/index.ts`, `modo-quarto.ts`)
- **[quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/quarto.ts):** preserva integralmente os dois lados nos 4 trechos de conflito (`sincronizarLuz` seguido de `porta.sincronizarEntrada`, `porta.grupo` incluído em `destruir()`, `aquecerVitrines(0); porta.aquecer(...)` no pré-aquecimento e `aquecerVitrines(); porta.aquecer(...); sincronizarCena(...)` no ramo normal). Com `!mudouCss && ouvintePosSincronizacao`, redimensionamentos de DPR da qualidade automática preservam a câmera (`preservarCamera = true`) e mantêm a porta sincronizada.
- **[navegacao/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/index.ts):** separou `precisaCam()` de `precisa() => precisaCam() || portaAnimando`. `agendar()` chama `setMov(true)` somente se `precisaCam()` for verdadeiro; `tick()` atualiza a porta sem ligar `emMovimento`, encerra `setMov(false)` com `!precisaCam()` ao fim de `curva`, limpa `portaAnimando = false` em `abortarMov()`, e mantém o `try/finally` da qualidade automática. Em [palco.ts:266-279](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/palco/palco.ts#L266-L279) e [qualidade.ts:109](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/palco/qualidade.ts#L109), quando `emMovimento === false`, `registrarQuadro()` retorna `NADA` imediatamente e não agenda `onPulso` nem altera `movDts` / `movsBons` — logo, animar a porta parado **jamais** borra a tela (`dpr 3` cheio) nem conta movimento errado.
- **[modo-quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/modo-quarto.ts):** preserva os dois lados, sem linhas órfãs.
- **Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `vitrines/`):** `git diff --stat 379ed49..6a9af92` = **0 alterações**.

### 1.2 Remoção da frase inicial (`9026418`, `2b0bbc9`)
- Removidos `FraseInicial.astro`, `frase-inicial.ts`, `iniciarFraseInicial()` em [navbar.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/interface/navbar.ts), seletores `[data-frase-inicial]` em [global.css](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/styles/global.css), tag em [index.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/pages/index.astro) e esperas exclusivas dela nos gates.
- Busca em `src/` e `tools/` confirma 0 sobras no produto; [q6-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q6-rodada.mjs) passou a exigir ausência de DOM e CSS da frase sem afrouxar contraste, acessibilidade, 3G ou porta.

### 1.3 Cortes de peso (`04f0c4e`, `9b0b349`, `0e6ba20`)
- **`04f0c4e` (`SVGLoader` fora):** `SVGLoader` era usado exclusivamente em [pecas.ts:129-230](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/splash/cena/pecas.ts#L129-L230) para converter `<path d="...">` dos 4 perfis (`fundo-direita.svg`, `fundo-esquerda.svg`, `w.svg`, `r.svg`, que usam apenas `M/H/V/L/C/A/Z`) em `THREE.Shape[]`. Substituído por `carregarFormasSvg()` com `THREE.ShapePath` e `anguloSvg()` idêntico a `parseArcCommand`/`svgAngle` do `SVGLoader`.
  - **Prova matemática (Node + `ExtrudeGeometry`):** `fundo-direita` (`288`), `fundo-esquerda` (`252`), `r` (`6156`) e `w` (`396` coords) tiveram **`maxVertexDiff = 0`**.
  - **Logo e traço do header:** [Header.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/components/Header.astro) embute `LOGO_HEADER_SVG` inline e [logo-header.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/logo-header.ts) anima `contorno`/`faces`, sem qualquer vínculo com `SVGLoader`. Comparação `pixelmatch` contra `2b0bbc9` deu **`0 px` (`0%`)** na splash (`t=0`, `0.70`, `1.25`, `2.59`), no Quarto (`1440×900`, `1920×1080 dpr 1.25`, `390×844 dpr 3`), em `?splash=lento`, `?splash=falha` e com abort real de rede em `animacao.*.js` (`maxDelta = 0` na caixa da logo).
- **`9b0b349` e `0e6ba20`:** mover `data-splash-ref-jpg` para [debug.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/splash/cena/debug.ts) e limpar `IDIOMAS_DISPONIVEIS`/`escolherVitrinePorRaio` + deduplicar `normalizarCaminho` SSR em [MenuObras.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/components/MenuObras.astro) manteve `Base.js` em `130 B` gz9 e **`0 px` diff**.

### 1.4 Bytes medidos por rede real (Home `/`, gzip-9)
| Camada | Arquivos baixados até `navEstado=pronta` | Bruto (B) | Gzip-9 (B) |
| --- | --- | ---: | ---: |
| Crítico direto | `/` (`6.117`) + `Base.css` (`5.313`) + `Base.js` (`130`) + `Splash.js` (`31.911`) | 120.009 | **43.471** |
| Crítico transitivo | `+ rotas.js` (`7.694`) | 140.058 | **51.165** |
| Runtime 3D completo | `+ animacao.js` (`4.298`) + `modo-quarto.js` (`50.649`) + `navbar.js` (`1.410`) + `pecas.js` (`162.205`) + `navegacao.js` (`10.259`) | 961.979 | **279.986** |
| Prefetch ocioso | `/obras/tracefarm/` (fora do 3D) | 12.972 | 5.070 |

- Confere com `43.471` / `279.986` / teto `292.149 B` (folga bruta `12.163 B` antes da Q24). Chunks de `?debug`/`?medir`/`?gate` não são baixados.

---

## 2. Veredito dos 3 FAILs declarados (provas reproduzidas)

1. **`desktopIntacto` (`2,31%` / `2,07%` contra `462981d`) — É DO GATE (referência pré-Q6 desatualizada).**
   - Diff contra `462981d`: `29.919 px` (`2,3086%` em `1440×900`) e `67.044 px` (`2,0693%` em `1920×1080 dpr 1,25`), exclusivamente sobre `<nav>` (`Obras v Contato`) e a porta 3D (`diff-desktop-1440-vs-462981d.png`).
   - Contra `4ea7185` (Parte 3): apenas `639 px` (`0,0493%` em `1440×900`) — exatamente a frase removida (`diff-desktop-1440-vs-4ea7185.png`).
   - Contra `2b0bbc9` (pós-Q6 sem frase): **`0 px` (`0,0000%`)** em `1440×900`, `1920×1080 dpr 1,25` e `390×844 dpr 3`.
   - *Ação:* atualizar referência/comparação para base pós-Q6 sem frase (ou mascarar `[data-frase-inicial]` na `4ea7185`), mantendo limite `0,00%`.

2. **`folhaNeutra` (`ctrMax=195`, `warm=4,02` em `q6-rodada.mjs`) — É DO GATE (caixa fixa de amostragem).**
   - Em `1440×900`, a projeção exata da maçaneta `#2a2a27` fica em `x = 490,8..497,7` a `15,5°`, `487,7..494,6` a `18,3°`, e entra para **`480,3..487,3`** (`y = 378,2..401,9`) a `24,6°` (`0,43 rad`, `32dbc35`).
   - `rectFolhaCentro` ([q6-rodada.mjs:1815](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q6-rodada.mjs#L1815), `0,25..0,65` -> `x = 433,7..482,3`) invade a maçaneta em `2,0 px`, gerando `maxDelta=195`, `warmShiftMedia=4,02`.
   - Recuando a borda direita da caixa para `0,55` (`x = 433,7..470,1`, fora de `480,3`), a folha volta a medir `maxDelta=2, p95Delta=2, mediaDelta=2, warmShiftMedia=4,00` (**PASS** sem alterar nenhum limite; visual confirmado em 4× em `folha-neutra-box-4x.png`).

3. **`pico 199,7 ms` no `q5` (`vinteIdasEVoltas`, desktop, `ida-2`, CPU 4×) — É DO SITE (pré-existente da Q5 sob CPU 4× sintética), NÃO é da Parte 4 nem mero bug do gate.**
   - Reproduzido em execução dedicada com CPU 4× + CDP `Tracing`: **`108,2 ms` em `ida-2`**, `mediana = 8,3 ms`, `p95 = 8,4 ms`, `longTasks = []` (`>= 50 ms`). Os maiores eventos de trace foram **`Layout` (`29,45 ms`)** e **`FireAnimationFrame` (`28,48 ms`)** na troca de `<main>` / `quarto-ativo` / `aplicarFoco` em [roteador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts).
   - Já ocorria antes de `379ed49` (P3), é imperceptível em CPU 1× real (`volta1x = 16,7 ms` em P4), mas o limite `<= 100 ms` do `q5-rodada` não pode ser afrouxado.

---

## 3. Fase 2 — Gates, 6 viewports e inspeção visual da Porta

- **`integra-rodada.mjs` (`a`–`j`):** **10/10 PASS**, `consoleLimpo: true` (RAM `2,33–2,60 GB`).
- **6 viewports dirigidos diretamente (`1440×900`, `1103×848`, `1635×664`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568`):** `0` overflow, `0` erros, nada da frase e nenhum buraco onde ela ficava.
- **Porta em repouso vs `2b0bbc9`:** **`0 px` diff**. Entrada/saída quadro a quadro suaves com mouse (`0 → 0,612 → 0,904 → 0,983 → 1`), teclado (`0 px` diff vs mouse; pós-blur `0 px` vs repouso) e toque (`touchStart` abre a `0,995` mantendo `w = 1170` / `emMovimento = false`, arrasto cancela, tap navega a `/contato/`).
- **Estresse móvel (`390×844 dpr 3`):** pinça 2 dedos estável; queda `movimento-2 → movimento-1.5 → sombra-leve` (`w=585, 2048 sem momentos`) assentando nítido (`w=1170, 4096 + momentos`); recuperação sobe `sombra-leve → movimento-1.5` **1 única vez** após 3 movimentos bons (`m=3`); 20 voltas misturando aba oculta (`2×`), perda/restauração WebGL (`2×`), Exposição e Esc encerraram **20/20** nítidas (`w=1170, 4096 + momentos, contextoId=1, perdas=2, restauracoes=2, errs=[]`).

### Avaliação da Porta forte (`32dbc35`) vs Opção 3 (`ee97928`) com olho de dono
Inspecionando `porta-1440-hover-forte.png`, `porta-1440-hover-zoom2x.png`, `porta-390-hover-zoom2x.png`, `folha-neutra-box-4x.png` e `folha-porta-2-3-forte.png` em tamanho cheio e ampliado:
1. **`32dbc35` parece mancha laranja, não luz real:** os materiais usam `NormalBlending` com RGB `(255, 202, 94)`. Na faixa de piso já iluminada pelo sol (`#faf9f5`), o blend **escurece e mancha** o branco do piso para laranja-pêssego em vez de somar luminância; sobre a sombra azulada do sol, gera uma poça bege/laranja suja e um degrau horizontal nítido na base do batente.
2. **Derramamento na parede à direita (`meshParedeLuz`) é fisicamente impossível e vaza atrás da SETAC²:** o plano `0,42 × 0,80` projeta brilho na mesma parede coplanar `-X` atrás da porta — subindo **acima da verga da porta** (`y = +0,30 > +0,175`), **vazando por trás e através da caixa de vidro e das janelas flutuantes da SETAC²**, e deixando uma linha escura vertical separando batente e parede além de um corte angular no topo da porta aberta em `390×844`.
3. **Direção do feixe no piso:** o centro do feixe desloca `+0,16 * x` na direção da SETAC² (exigindo `maskSetac` para recortar a base enquanto a parede brilha atrás do vidro).
4. **Comparação:** **Opção 3 (`ee97928`)** é visualmente mais limpa e coerente (sem mancha impossível atrás da SETAC²), embora ainda use `NormalBlending` pêssego no piso.
5. **Mudança em 2 linhas em [porta.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/porta.ts) para virar luz de verdade:**
   1. Trocar os materiais de derramamento (`matFeixePiso`, `matBatenteLuz`, `matFresta`) para **`blending: THREE.AdditiveBlending`** (com RGB marfim-claro e opacidade moderada), somando brilho real sem escurecer o piso branco ao sol nem sujar a sombra.
   2. **Zerar/remover `meshParedeLuz`** (`PORTA_OP_PAREDE_LUZ = 0`, ou restringi-la a `<= 0,12 × 0,67` abaixo da verga e fora da SETAC²) e orientar o eixo do feixe do piso pela abertura real da folha em vez de `+0,16 * x` em direção à SETAC².

---

## 4. Até 3 falhas (mais grave primeiro)

1. **[CRÍTICA — Visual percebido pelo visitante] Porta forte (`32dbc35`) parece mancha laranja no piso e vaza na parede atrás da SETAC²:**
   `NormalBlending` `(255, 202, 94)` escurece a faixa ensolarada do piso, suja a sombra do sol e `meshParedeLuz` (`0,42×0,80`) sobe acima da verga (`+0,30`) e atravessa visualmente a Vitrine/vidro da SETAC² (além do recorte duro no topo em `390×844`).
2. **[MÉDIA — Pré-existente Q5 sob CPU 4×] Pico intermitente de `Layout + FireAnimationFrame` (`108,2–199,7 ms` em `ida-2`) em desktop 20×:**
   Mantém `q5-rodada` intermitente sob 4× CPU; imperceptível em 1× (`16,7 ms`).
3. **[BAIXA — Gates desatualizados com P4 e hardware real] `desktopIntacto` (`462981d`) e `folhaNeutra` (`box 0,25..0,65`):**
   Ambos são artefatos dos gates atuais (`462981d` pré-Q6 e caixa fixa que captura a maçaneta a `24,6°`), corrigíveis sem mexer em limites.

---

## 5. O que ficou sem conferir
- Execução isolada completa de `qualidade-rodada.mjs`, `q6-rodada.mjs`, `q5-rodada.mjs`, `q4-rodada.mjs` (todos os 3 `FAIL`s declarados foram investigados e provados com scripts focados, e `integra-rodada.mjs` rodou integralmente 10/10).
- Hardware móvel real (iPhone 13 / Redmi Note 9S) para conforto visual da qualidade automática, `100dvh`/`safe-area` físicos e leitor de tela com áudio.
