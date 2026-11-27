# Crítica — Navbar Parede (Rodada 2)

- **Veredito:** **FAIL**
- **Nota:** **7,6 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito)*
- **Alvo avaliado:** branch `GUSTAVOHOOO/galeria-navbar`, ponta `468f0e8` (base `6a9af92`, rodada 1 `8907c8d`)
- **Cópia do dono (preservada sem sobrescrever):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r2/site` (idêntica byte a byte ao nosso `npm run build` em `dist/`)
- **Capturas, comparativos lado a lado e auditoria (vistos em tamanho cheio):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r2/critica/`

---

## Resumo executivo

A Rodada 2 resolveu os **três bloqueios principais da Rodada 1** com clareza:
1. A **mira tracejada + losango** até a Vitrine/Porta voltou visível (`opacity: 1`) em todos os 5 itens (`1440×900`), a régua deslizante em `390×844` passou a **parar e permanecer em `Contato`** pelos botões `‹`/`›` (sem reverter para `SETAC² 2026`), e pressionar **`Enter` duas vezes em `CONTATO`** no header abre `/contato/`.
2. O **tamanho e presença das letras na parede** em `1440×900` voltaram ao nível do protótipo `v2` (`TraceFarm`: `77×41 px` vs `81×41 px` na `v2`; `SETAC² 2026`: `75×40 px` vs `92×44 px`), o efeito de parede alcançou `7/13` ângulos (`-15°..+15°`) em `1440×900`/`1920×1080`/`2560×1080`, e a duplicata de `CONTATO` com o menu aberto no celular foi eliminada (`contatosVis = 1`).
3. No celular (`390×844` e `844×390`), **`CONTATO` do topo abre `/contato/` direto**, enquanto pela régua deslizante do piso faz **2 toques com convite `◇ ENTRAR` sem caixa na porta** (`120×44 px`).

Apesar do avanço real sobre `8907c8d` (`6,5` → `7,6`), a entrega **reprova** por defeitos visuais e de navegação que o gate do construtor deixou passar (porque `textRect` em `tools/gauntlet/navbar-rodada.mjs:385-405` ignora os marcadores `.wd`/`.wo`, `caixasTexto` exclui `SIMPLES` na varredura e o gate só mede saltos em `1440×900` a cada `2°`):
1. **`VERSÃO SIMPLES` e `⊙ VOLTAR` cruzando moldura da porta em `390×844`, `VERSÃO SIMPLES` fixa sobre páginas roláveis (`/obras/.../`, `/contato/`), e `◇ CLIPES` encostada/cruzando o batente da janela** (`zoom-clipes-janela-1440x900.png`, `falhas/1635x664-yaw5.png`, `falhas/390x844-aprox-porta-aberto.png`, `390x844-expo-tracefarm-scrolled.png`).
2. **Saltos bruscos de até `297 px` em `1°` em `1635×664` (`-297/+290/-242 px`) e `121–133 px` em `1440×900` atravessando a quina**, além da **lista do piso colada/sobreposta em `844×390` (`0–2 px` visuais, `-5..-7 px` nas caixas)** e **`◇ SETAC² 2026` cortando a borda direita em `390×844` (`390,5 > 390`) e `320×568` (`321 > 320`)**.
3. **Arrasto tátil rápido na régua móvel em `390×844` cai no alvo anterior (`SETAC² 2026`)**, e nomes na parede ficam no piso na maioria dos olhares em `1280×720` (`3/13` com troca `5°→10°→15°`), `1103×848` (`3/13`) e `1635×664` (`1/13`).

---

## 1. Item (1): Mira visível, régua do celular em Contato e Enter duplo em CONTATO

| Subitem R2 | Evidência medida em `468f0e8` | Veredito |
| --- | --- | :---: |
| Mira visível ao apontar (`1440×900`) | Todos os 5 itens (`pde`, `porta`, `setac2`, `tracefarm`, `clipes`) ativam `data-wr-mira-ativa="1"` e `opacity: 1` (`pxMiraDiff=142` em `TraceFarm`, `1440x900-hover-contato-parede.png`). | **PASS** |
| Régua móvel `390×844` via botões `‹`/`›` até `Contato` | Sai de `TraceFarm` → `SETAC² 2026` → `Contato` (`yaw=19°`) e **permanece** em `Contato`; próximo toque chega a `PDE Solver Studio`. | **PASS** |
| Régua móvel `390×844` via **arrasto tátil** até `Contato` | Arrasto lento (`dx=+54 px`, `~700 ms`) para em `Contato` (`yaw=19,0°`), toque leva à porta com `◇ ENTRAR` e 2º toque abre `/contato/`. Porém um **arrasto rápido (`dx=+54 px`, `~30 ms`) reverte para `SETAC² 2026` (`yaw=9,1°`)** porque `regua-movel.ts:56` escolhe o alvo por `ultYaw` atrasado em vez do alvo da régua. | **FAIL parcial** |
| `Enter` 2× em `CONTATO` no header (`1440×900`) | 1º `Enter` para diante da porta (`pAp=true`, `VOLTAR` visível, foco transferido para `[data-porta-contato-link]`); 2º `Enter` abre `/contato/`. | **PASS** |
| De dentro da Exposição (`/obras/tracefarm/`) por `Enter` | `CONTATO` abre `/contato/`; escolher `PDE` retorna ao Quarto (`/`) com `pg.p` consumido e `navEstado="pronta"`. | **PASS** |

---

## 2. Item (2): Varredura completa (`yaw -30°..+30°` e Obras/Porta) e saltos (`123 px` / `297 px`)

Na auditoria independente incluindo a caixa visual completa (`visRect` = texto + marcador `.wd`/`.wo`), `Versão simples` em todos os quadros, e bordas do viewport (`auditoria-critico-r2.json`):

| Viewport | Pass / Total (`auditar-r2`) | Principais falhas reais detectadas |
| --- | :---: | --- |
| `1440×900` (`dpr 1`) | **17 / 23** *(19/23 exc. bbox chegada nas aprox)* | **`◇ CLIPES` encostada no batente direito da janela (`yaw=0°`, `zoom-clipes-janela-1440x900.png`)**; `VERSÃO SIMPLES` cruza sombra dura/aresta em `yaw=0°` (`span=44,5`) e quina em `yaw=+30°` (`maxGrad=36,1`, `edgeHits=137`). |
| `1635×664` (`dpr 1`) | **14 / 23** *(17/23 exc. bbox aprox)* | **`◇ CLIPES` cruza a moldura direita da janela em `yaw=+5°`** (`maxGrad=29,7`, `falhas/1635x664-yaw5.png`); **`⊙ VOLTAR` cruza a quina da parede em `SETAC²`** (`maxGrad=33,4`, `edgeHits=9`); `OBRAS` toca a linha do teto em `yaw=-30°` (`maxGrad=22,0`); `SIMPLES` cruza quina em `yaw=-20°` (`maxGrad=99,1`). |
| `1103×848` (`dpr 1`) | **17 / 23** *(20/23 exc. bbox aprox)* | `SIMPLES` cruza sombra/aresta em `yaw=-15°, -10°, -5°` (`span=41,6..45,4`). Sem cruzamentos em `OBRAS`/`CONTATO`/`VOLTAR`. |
| `390×844` (`dpr 3`) | **3 / 23** | **`◇ SETAC² 2026` ultrapassa a borda direita em todos os 13 ângulos (`right=390,5 > 390`, `zoom-390x844-setac-borda.png`)**; **`⊙ VOLTAR` cruza a moldura da porta em `Contato`** (`maxGrad=80,5`, `edgeHits=288`); **`VERSÃO SIMPLES` cruza a moldura/quina da porta em `Contato`** (`maxGrad=82,4..92,2`, `edgeHits=468..622`) e o recorte `W` em `PDE` (`maxGrad=87,1`, `edgeHits=327`). |
| `844×390` (`dpr 3`) | **14 / 23** *(18/23 exc. bbox aprox)* | **Os 4 itens do piso colidem/ficam colados (`0–2 px` visuais, caixas sobrepostas em `5–7 px`: `zoom-844x390-piso.png`)**; `SIMPLES` cruza sombra/aresta em `yaw=-30°, -25°, +25°, +30°` (`maxGrad` até `86,8`, `edgeHits=186`). |
| `320×568` (`dpr 2`) | Chegada OK, Aberto **FAIL** | Com menu aberto (`320x568-aberto.png`), **`◇ SETAC² 2026` ultrapassa a borda direita (`right=321 > 320`)**. |

*(Nota metodológica: na nossa primeira execução de `auditar-r2.mjs`, colisões contra `window.__wrVitrines.medirChegada()` em poses aproximadas refletiam apenas as caixas de chegada; desconsideramos essas na contagem de defeitos reais.)*

### Sobre o `maxSalto 123 px` "contínuo": isso se vê como salto?
**Sim — e em `1635×664` chega a quase `300 px` em `1°`!**
A leitura passo a passo (`1°` em `1°`, `-30°..+30°`) comprova que `pick()` em `navbar.ts:201-215` faz `OBRAS` e `CONTATO` pularem bruscamente de um lado para o outro da quina do teto sempre que um intervalo livre encolhe abaixo de `obW`/`ctW`:
- **`1440×900`:** `OBRAS` salta **`-121 px`** entre `yaw=9°` e `10°` (`1089 → 968`, pulando por cima da quina `sD` em `1440x900-salto-yaw9.png` → `1440x900-salto-yaw10.png`), e `CONTATO` salta **`-133 px`** entre `yaw=23°` e `24°` (`1219 → 1086`).
- **`1635×664`:** `OBRAS` e `CONTATO` dão **11 saltos > 50 px em passos de `1°`**, incluindo vai-e-vem de **`-224 px` (`5°→6°`)**, **`+290 px` (`6°→7°`: `925 → 1215`, `1635x664-salto-yaw6.png` → `1635x664-salto-yaw7.png`)** e **`-297 px` (`10°→11°`: `1258 → 961`, `1635x664-salto-yaw10.png` → `1635x664-salto-yaw11.png`)**, além de **`-242 px` (`-15°→-14°`)**, **`-225 px` (`19°→20°`)** e **`-204 px` (`24°→25°`)**. Para o visitante girando devagar, a palavra estala de um lado ao outro da quina.

---

## 3. Item (3): Tamanho/presença vs `v2`, parede na maioria dos olhares, nada duplicado

| Critério | Protótipo `v2` (`1440×900`) | Rodada 2 (`468f0e8`) | Avaliação |
| --- | --- | --- | --- |
| `TraceFarm` na parede | `81×41 px` | `77×41 px` (total com `◇`: `85×41 px`) | **Equivalente à `v2`** |
| `SETAC² 2026` na parede | `92×44 px` | `75×40 px` (total com `◇`: `84×40 px`) | **Bom / próximo à `v2`** |
| `PDE Solver Studio` na parede | `195×65 px` | `158×68 px` (total com `◇`: `169×68 px`) | **Altura equivalente** |
| `Clipes` na parede | `71×40 px` (folga da janela) | `42×40 px` (total `49×40 px`, **encostado na janela**) | **Comprimido (`hw=0.048`)** |
| Cobertura de parede (`-30°..+30°`) | `1440×900` | `1440×900`, `1920×1080`, `2560×1080`: **`7/13`** (`-15°..+15°`)<br>`1280×720`: **`3/13`** (`0°, 5°, 15°`, oscila piso↔parede em `10°`)<br>`1103×848`: **`3/13`** · `1635×664`: **`1/13`** | **Maioria só em `>=1440×900`; minoria e oscilação em `1280`/`1103`/`1635`** |
| Duplicata em `390×844` / `320×568` | `CONTATO` único | `contatosVis = 1` em todos os tamanhos móveis | **PASS** |

*(Comparativos lado a lado inspecionados em `lado-a-lado-print5-1635x664.png`, `lado-a-lado-print6-1103x848.png`, `lado-a-lado-print8-1103x848.png`, `lado-a-lado-v2-aberto-1440x900.png`, `lado-a-lado-v2-apontado-1440x900.png` e `lado-a-lado-v2-paisagem-844x390.png`. Os 4 defeitos dos prints originais do dono continuam eliminados.)*

---

## 4. Item (4): Contato no celular (topo direto + régua em 2 toques com convite)

- **Topo (`CONTATO` em `390×844`/`844×390` e item `Contato` do menu em `320×568`):** abre `/contato/` direto em 1 toque (`navbar.ts:361`). **PASS.**
- **Régua deslizante do piso (`390×844`):** escolher `Contato` leva à frente da porta com o botão sem caixa **`◇ ENTRAR`** (`120×44 px`, `top: 44%`, abaixo da plaqueta `"Contato"`), e tocar em `Entrar` (ou na porta) abre `/contato/`. Visualmente elegante e intuitivo; os defeitos nesse fluxo são a **posição de `VERSÃO SIMPLES` e `⊙ VOLTAR` sobre as molduras da porta** e a **sensibilidade de arrasto rápido** em `regua-movel.ts:56`.

---

## 5. Item (5): Lugar da "Versão simples" e `CLIPES` justo ao batente da janela

1. **O dono veria `VERSÃO SIMPLES` cruzando a quina da moldura da porta ao aproximar `Contato` em `390×844` como defeito?**
   **Sim, sem dúvida.** Em `r2-mob-porta-convite-390x844.png` e `falhas/390x844-aprox-porta-aberto.png`, `VERSÃO SIMPLES` (`top: 56px; left: 24px`) corta diretamente a quina superior esquerda do batente da porta e a folha da porta (`maxGrad=82,4..92,2`, `468..622` pixels em borda), violando a regra básica de nenhum texto cruzar arestas/molduras. Além disso:
   - Na mesma posição fixa em `390×844`, `VERSÃO SIMPLES` também cruza o recorte `W` ao aproximar `PDE` (`maxGrad=87,1`, `327` pixels).
   - Como `.ws` (`src/styles/global.css:45,85`) usa `position: fixed` **sem escopo `.quarto-ativo`**, nas páginas internas roláveis em `390×844` (`/obras/tracefarm/`, `/contato/`, `/404`), **`VERSÃO SIMPLES` fica flutuando fixa em `top: 56..100 px` atravessando a borda inferior do header sólido (`64 px`) e invadindo o conteúdo rolável** (`390x844-expo-tracefarm-scrolled.png`, `390x844-contato-scrolled.png`).
   - No desktop `1440×900` (`bottom: 12px; right: 24px`), sem JS leva corretamente a `/?simples=1`, com `12 px`, sem caixa e contraste `10,52:1` na chegada, mas também cruza quinas de parede em giros extremos (`yaw=+30°` em `1440×900`; `yaw=-20°` em `1635×664`).
2. **`CLIPES` justo ao batente da janela em `1440×900`:**
   Em `zoom-clipes-janela-1440x900.png` (`sv=-0.278, hw=0.048`, `s0=-0.326` vs batente `-0.3284`), a folga visual do texto sozinho é de poucos pixels, mas o losango **`◇` de `◇ CLIPES` encosta na linha do batente em `1440×900` e chega a cruzar a moldura em `1635×664` (`yaw=+5°`, `maxGrad=29,7`)**.

---

## 6. Peso e Auditoria dos Gates

- **Peso (gzip-9, verificado no nosso `npm run build` em `dist/` e confirmado idêntico em `r2/site`):**
  - Base `6a9af92`: `279.986 B`
  - Home 3D (`468f0e8`): **`284.063 B`** (`index.html` `5.920`, `Base.css` `5.002`, `Base.js` `200`, `Splash.js` `31.916`, `rotas.js` `7.682`, `navbar+ponte` `5.546`, `animacao` `4.297`, `pecas` `162.205`, `modo-quarto` `50.667`, `navegacao` `10.628`) → **`+4.077 B` de `+4.096 B` (folga `19 B`)**.
  - Chunk sob demanda `regua-movel.*.js`: **`1.786 B` gz-9** (carregado automaticamente na chegada em celular retrato, elevando o total móvel retrato para **`285.849 B`**, `+5.863 B` sobre `6a9af92`, embora `navbar-rodada.mjs:132` não o some em `totalHome3d`).
- **Diff dos gates e arquivos proibidos (`6a9af92..468f0e8`):**
  - Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `porta.ts`, `vitrines/`): **0 alterações**.
  - `q6-rodada.mjs`: 0 alterações entre R1 (`8907c8d`) e R2 (`468f0e8`); `q5-rodada.mjs` e `q4-rodada.mjs`: 0 alterações desde `6a9af92`.
  - `integra-rodada.mjs` (`8907c8d..468f0e8`): apenas 4 linhas ajustadas em `testarItemI`/`testarItemJ` para refletir que no celular (`vp.isMobile`) o link `CONTATO` do topo abre `/contato/` direto. Nenhum limite afrouxado.
  - `navbar-rodada.mjs` (`8907c8d..468f0e8`): nenhum limite R1 afrouxado (endureceu `medirPixel: vp.full` nas 4 Obras em `1635×664`/`1103×848` e adicionou itens R2 + sabotagens 5..9), porém mantém pontos cegos no `textRect` (ignora `.wd`/`.wo`), omite `simplesTxt` da medição por pixel na varredura e permite `maxSaltoHeaderPx <= 130` sem checar `1635×664`.
- **Execuções diretas:**
  - `npm run check` (`0 errors, 0 warnings`) e `npm run build` (`8` páginas): **PASS**.
  - `navbar-rodada.mjs --porta=4435 --sem-build` (`468f0e8`): **PASS** (`203,4 s` — `40/40` desktop, `7/7` celular, `115/115` varredura do gate, CPU 4× `med=0,4 ms / p95=0,6 ms`, parado `0` quadros, `9/9` sabotagens).
  - Controle negativo `v2` (`--somente-controle`, porta `4436`): **FAIL** (`exit 1`, `65,0 s` — `0/24` desktop, `regraNova=FAIL`, `0/7` celular).
  - **Sabotagem própria** (cópia temporária de `dist/` com `Base.*.css` adulterado: `wr-mira-ativa` → `wr-mira-off`, letreiros `.wi` de `1.1875rem` → `.65rem`, `.ws` → `9px`!important): **FAIL** (`exit 1`, `162,3 s` — `r2Item1` `mira=false`, `r2Item2` `72/115`, `r2Item3` `tf=47×22`, `r2Item5` `fs=9`).

---

## 7. As 3 maiores falhas (da mais grave para a menor)

1. **Grave (Visual / Cruzamentos e corte de borda): `VERSÃO SIMPLES` e `⊙ VOLTAR` cruzando a moldura da porta em `390×844`, `VERSÃO SIMPLES` flutuando sobre o header em páginas roláveis, `◇ CLIPES` encostando/cruzando o batente da janela, e `◇ SETAC² 2026` saindo da tela no celular**
   - *Onde:* `src/styles/global.css:45,81,85`; `src/scripts/interface/navbar.ts:13,269`; `src/scripts/interface/regua-movel.ts:81-84`
   - *Como reproduzir:* (a) Em `390×844`, escolha `Contato` pela régua do piso (`r2-mob-porta-convite-390x844.png`, `falhas/390x844-aprox-porta-aberto.png`): `VERSÃO SIMPLES` corta a quina superior esquerda da porta (`maxGrad=82,4..92,2`) e o círculo `⊙` de `VOLTAR` corta a borda vertical esquerda do batente (`maxGrad=80,5`). (b) Em `390×844`, abra `/obras/tracefarm/` ou `/contato/` e role a página (`390x844-expo-tracefarm-scrolled.png`): `VERSÃO SIMPLES` permanece fixa em `top: 56..100 px`, atravessando a borda do header e o `<main>`. (c) Em `1440×900` (`yaw=0°`) e `1635×664` (`yaw=+5°`), abra `OBRAS` (`zoom-clipes-janela-1440x900.png`, `falhas/1635x664-yaw5.png`): o `◇` de `◇ CLIPES` encosta no batente em `1440×900` e cruza a moldura em `1635×664` (`maxGrad=29,7`). (d) Em `390×844` (`zoom-390x844-setac-borda.png`) e `320×568` (`320x568-aberto.png`), abra `OBRAS`: `◇ SETAC² 2026` alcança `right=390,5 px` (`390 px`) e `321 px` (`320 px`).
2. **Grave (Visual / Saltos e colisão no piso `844×390`): `OBRAS`/`CONTATO` saltam até `297 px` em `1°` em `1635×664` e `121–133 px` em `1440×900`; lista do piso em `844×390` junta os 4 nomes sem espaço**
   - *Onde:* `src/scripts/interface/navbar.ts:201-215,300-301`
   - *Como reproduzir:* (a) Gire o Quarto em passos de `1°`: em `1440×900`, `OBRAS` pula `-121 px` entre `9°` e `10°` por cima da quina (`1440x900-salto-yaw9.png` → `1440x900-salto-yaw10.png`) e `CONTATO` pula `-133 px` entre `23°` e `24°`; em `1635×664`, `OBRAS`/`CONTATO` saltam `+290 px` (`6°→7°`) e `-297 px` (`10°→11°`) atravessando a quina (`1635x664-salto-yaw6.png` → `yaw7.png` → `yaw10.png` → `yaw11.png`). (b) Em `844×390 dpr 3`, abra `OBRAS` (`zoom-844x390-piso.png`): `ls = dims * 0.52` subestima a largura real a `11 px`, sobrepondo as caixas em `5–7 px` e colando texto ao losango seguinte (`0–2 px` visuais).
3. **Moderada (Funcional tátil + Cobertura de parede): Arrasto rápido na régua móvel em `390×844` erra `Contato` e parede fica na minoria dos olhares em `1280×720`/`1103×848`/`1635×664`**
   - *Onde:* `src/scripts/interface/regua-movel.ts:47-48,55-57`; `src/scripts/interface/navbar.ts:263-281`
   - *Como reproduzir:* (a) Em `390×844`, faça um arrasto rápido (`dx=+54 px` em `~30 ms`) sobre o trilho da régua móvel: como `fim()` lê `ultYaw` (`9,1°`, ainda interpolando) em vez do alvo desejado, a régua volta para `SETAC² 2026` em vez de parar em `Contato`. (b) Varra `-30°..+30°` em `5°` com `OBRAS` aberto: em `1280×720` os nomes só ficam na parede em `3/13` olhares (`0°, 5°, 15°`, caindo ao piso em `10°` e voltando em `15°`), em `1103×848` em `3/13` e em `1635×664` em apenas `1/13`.

---

## O que não foi conferido

- **Aparelhos físicos** (iPhone 13 e Redmi Note 9S); toda a auditoria móvel e de toque ocorreu no Chrome emulado via Playwright.
- **Reexecução completa de `q6-rodada.mjs`, `integra-rodada.mjs`, `q5-rodada.mjs` e `q4-rodada.mjs` na ponta `468f0e8`:** conferimos seus diffs linha a linha contra `8907c8d`/`6a9af92` (nenhum limite afrouxado), mas não reexecutamos essas suítes nesta crítica além de `navbar-rodada.mjs`, do controle `v2`, da sabotagem própria e das auditorias independentes (`auditar-r2.mjs`, `verificar-extra.mjs`, `check-expo-pde.mjs`).
- **Leitor de tela real** (NVDA/VoiceOver) e **controle negativo `8907c8d`** em worktree separada (inspecionado pelo registro em `docs/gauntlet/navbar/rodada-2/controle-8907c8d.json` e pelo diff `8907c8d..468f0e8`).
