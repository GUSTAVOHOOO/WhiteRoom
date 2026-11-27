# Crítica — Navbar Parede (Rodada 1)

- **Veredito:** **FAIL**
- **Nota:** **6,5 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito)*
- **Alvo avaliado:** branch `GUSTAVOHOOO/galeria-navbar`, ponta `8907c8d` (base `6a9af92`)
- **Build entregue ao dono (`npm run build` na ponta `8907c8d`):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r1/site`
- **Capturas lado a lado e evidências (vistas em tamanho cheio):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r1/critica/`

---

## Resumo executivo

Os quatro defeitos mostrados nos três prints originais do dono (`5.png`, `6.png` e `8.png`) **sumiram naqueles enquadramentos exatos**, e a matemática da régua na quina real do teto está sólida (`<= 0,06 px` de desvio em 180 estados, sem nunca flutuar quando a quina sai do quadro), com bom desempenho sob CPU 4× (`med=0,3 ms`, `p95=0,6 ms`, `max=0,9 ms`; `0` quadros parado) e peso dentro do teto (`+4.033 B` de `+4.096 B` gz9).

Contudo, a implementação **reprova** por falhas reais visíveis e funcionais que o gate do construtor não cobriu:
1. O **traço fino até a Vitrine ao apontar/focar** (`mira`) está **invisível (`opacity: 0`)** em produção por erro de ordem/especificidade no CSS, e a **régua deslizante do celular trava ao tentar selecionar `Contato`** (volta para `SETAC² 2026` no quadro seguinte); além disso, pressionar `Enter` duas vezes seguidas com foco em `CONTATO` no header não abre `/contato/`.
2. Na varredura de `yaw` (`-30°..+30°` em passos de `5°`) e nas outras Obras, **`OBRAS`, `CONTATO` e `VOLTAR` ainda cruzam arestas e sombras** (especialmente `Clipes` em `1103×848` e `1635×664`, `Porta` em `1635×664` com `VOLTAR` cortado pela porta, `yaw = -15°` no `1635×664`/`1103×848`, e `844×390` cruzando janela e recorte `W` com contraste abaixo de `7:1`).
3. As **letras na parede encolheram para ~metade da altura do protótipo `v2`** (`46×21 px` vs `81×41 px` em `TraceFarm`), todos os 5 nomes saltam para o piso já em `yaw = -2°` e `+7°` no `1440×900` (muito antes de `±13°`), e `OBRAS`/`CONTATO` dão saltos de até `384 px` / `192 px` ao girar.

---

## 1. Reprodução exata dos prints do dono e varredura completa

### Comparativo lado a lado com `prints-dono/` (em `r1/critica/`)

| Print do dono | Enquadramento reproduzido | Arquivo lado a lado | Resultado nos defeitos originais |
| --- | --- | --- | --- |
| `5.png` (`1635×664`) | `SETAC² 2026` aproximada (`1635×664`) | `lado-a-lado-print5-1635x664.png` | **Corrigido:** sem régua V flutuando; `VOLTAR` separado da logo; `OBRAS`/`CONTATO` sem cruzar arestas; menu fechado. |
| `6.png` (`1134×140`, recorte superior) | `TraceFarm` aproximada (`1103×848`, tira `140 px`) | `lado-a-lado-print6-tracefarm-1103x848.png` | **Corrigido:** `VOLTAR` longe da logo; régua + agulha coladas à quina real atrás de `TraceFarm`; `OBRAS`/`CONTATO` livres. |
| `8.png` (`1103×848`) | `PDE Solver Studio` aproximada (`1103×848`) | `lado-a-lado-print8-1103x848.png` | **Corrigido:** sem régua flutuando; `VOLTAR` fixo e livre da logo; `OBRAS` desviou do recorte `W`; `CONTATO` livre. |

### Varredura `yaw -30°..+30°` (passos de `5°`) + 4 Obras e Porta aproximadas (menu fechado e aberto)

*(Em modo `obra`, a câmera trava o giro manual em `gestos.ts:115` e `navbar.ts:264`; portanto, a varredura cobriu os 13 ângulos de `yaw` no Quarto + as 5 aproximações, fechadas e abertas = 36 estados por viewport = 180 auditorias com medição por pixel.)*

| Viewport | Pass / Total | Régua (desvio máx / flutuando) | `VOLTAR` fixo & `>=24px` & sem caixa | Principais falhas detectadas (pixel real) |
| --- | :---: | --- | :---: | --- |
| `1440×900` (`dpr 1`) | **28 / 36** | **36/36 PASS** (`<= 0,06 px`) | **PASS** (`x=413`, `dist=36,4 px`) | `CONTATO` cruza borda direita do `R` em `yaw = -25°, -20°, -15°` (`maxGrad` até `73,5`); `item:tracefarm(piso)` cai a `6,99:1` e cruza luz/porta com Porta aproximada; `item:porta(piso)` cruza sombra no piso em `yaw = -30°`. |
| `1635×664` (`dpr 1`) | **19 / 36** | **36/36 PASS** (`<= 0,05 px`) | **PASS pos/dist**, **FAIL cruzamento na Porta** (`x=590`) | **`OBRAS` cruza curva do `R` com `Clipes` aproximada** (`maxGrad=59,2`, `evidencia-clipes-1635x664.png`); **`VOLTAR` cruza a moldura da porta aberta** (`maxGrad=100,9`, `evidencia-porta-1635x664.png`); `OBRAS`/`CONTATO` cruzam o `R` em `yaw = -15°, -10°, -5°` (sombra dura) e `-25°/+25°` (`maxGrad` até `116,7`). |
| `1103×848` (`dpr 1`) | **25 / 36** | **36/36 PASS** (`<= 0,05 px`) | **PASS** (`x=244`) | **`OBRAS` cruza curva do `R` com `Clipes` aproximada** (`evidencia-clipes-1103x848.png`); `OBRAS`/`CONTATO` cruzam o `R` em `yaw = -30°..-15°` (`maxGrad=74,3`). |
| `390×844` (`dpr 3`) | **30 / 36** | n/a (retrato sem régua teto) | **PASS** (`bottom:12, left:16`) | `OBRAS` cruza borda vertical do `W` com `PDE` aproximada (`390x844_aprox_pde_aberto.png`); `CONTATO` cruza curva do `R` com `Clipes` aproximada; itens do piso cruzam pedestal em `PDE`/`Clipes`. |
| `844×390` (`dpr 3`) | **8 / 36** | **36/36 PASS** (`<= 0,06 px`) | **PASS** (`x=282`? `dist=282,5 px`, `bottom:12, left:16`) | **`CONTATO` cruza janela do fundo** em `yaw = +5°..+15°` (`maxGrad=97,6`, **contraste `6,83:1 < 7:1` em `+10°`**) e `Clipes`; **`OBRAS` cruza o recorte `W` em `PDE`** (`evidencia-pde-844x390.png`) e em `yaw = +20°..+30°` (**contraste `5,39:1` em `+25°`**); `CONTATO` cruza `R` em `yaw = -25°..-5°`; itens de piso cruzam pedestal em `SETAC²`/`PDE`/`TraceFarm`. |

*(Por que `navbar-rodada.mjs` passou? Porque `tools/gauntlet/navbar-rodada.mjs:784` pulou `medirPixel` em `clipes` e `tracefarm` no `1635×664` e `1103×848`, não testou `porta` aproximada nem a varredura intermediária de `yaw` como `-15°`, `-5°`, `+10°`, `+15°`, `+25°`.)*

---

## 2. Regra nova do dono (todos os caminhos)

| Caminho testado | Resultado | Detalhe observado |
| --- | :---: | --- |
| Desktop parede: clicar em `PDE`, `SETAC²`, `TraceFarm`, `Clipes` | **PASS** | Menu fecha, URL segue `/`, câmera para à frente da Vitrine (`nivel='obra'`); clique 3D na Vitrine abre `/obras/<slug>/`. |
| Desktop header `CONTATO` e menu parede `CONTATO` | **PASS** | Menu fecha, URL segue `/`, câmera para à frente da porta (`pAp=true`, `VOLTAR` visível); clique 3D na porta abre `/contato/`. |
| De dentro da Exposição (`/obras/tracefarm/`): escolher outra Obra (`PDE`) ou a mesma (`PDE`) | **PASS** | Volta ao Quarto (`/`, mesmo `<canvas>`, `splashExecs=0` extras) e para à frente da Vitrine escolhida. |
| De dentro da Exposição (`/obras/pde/`): escolher `CONTATO` | **Observação** | Vai direto a `/contato/` (`navbar.ts:286`, `id !== 'porta'`), não para na porta do Quarto. (Alinhado ao texto da spec para "outra Obra".) |
| Teclado: `Tab`/`ArrowDown`/`Enter` em Obra → `Enter` na Vitrine → `Esc` | **PASS** | Vai à frente da Vitrine e para; `Enter` seguinte entra em `/obras/<slug>/`. |
| Teclado: `Enter` em `CONTATO` → `Enter` na porta | **FAIL parcial** | 1º `Enter` leva à porta com foco ainda em `<a data-navbar-contato>`; **2º `Enter` sem `blur` não abre `/contato/`** (`navbar.ts:285` + `teclado.ts:70`). Só abre se tirar o foco antes. |
| Apontar/focar nome: destaque 3D + **traço fino (`mira`) até a Vitrine** | **FAIL** | O 3D acende, mas a **linha tracejada + losango nunca aparecem (`opacity: 0`)** em produção (`global.css:68,75`, `03-apontado-1440x900.png`). |
| Celular (`390×844 dpr 3`): régua deslizante (`‹`/`›` e escolha de `Contato`) | **FAIL** | Tocar `‹` ou `›` para ir a **`Contato` gira a câmera para a porta (`yaw=19°`), mas `navbar.ts:151` sobrescreve o rótulo de volta para `SETAC² 2026`** no quadro seguinte porque `enquadrarAlvoMovel('porta')` (`navegacao/index.ts:507-516`) não atualiza `st.e`. Usuário fica preso em `SETAC² 2026` e não alcança `PDE` nem seleciona `Contato` pelas setas da régua. |
| Celular (`390×844`): lista do menu `OBRAS` -> `Contato` no piso | **PASS** (com ressalva) | Leva à frente da porta e para; porém com `OBRAS` aberto, `CONTATO` aparece duplicado no topo e no piso (`08-mob-390x844-aberto.png`). |
| Sem JS e Sem WebGL | **PASS** | Links diretos abrem `/obras/<slug>/` e `/contato/` normalmente. |

---

## 3. Encanto comparado ao protótipo `v2`

- **O que manteve:** Em repouso (`01-chegada-1440x900.png`), a discrição quase invisível é fiel à `v2`; a régua na quina do teto em produção é na verdade **superior** à `v2` em precisão geométrica (`<= 0,06 px` vs `4,28–5,81 px` de desvio na `v2`) e por sumir limpa sem flutuar nas Obras.
- **O que perdeu em relação à `v2`:**
  1. **Tamanho e presença do letreiro na parede:** Em `navbar.ts:7,242`, `H_M = 0.06` mapeia a caixa inteira de `44 px` de toque (onde a fonte tem `16 px`), encolhendo as letras reais para ~metade do tamanho da `v2` (`TraceFarm`: `46×21 px` vs `81×41 px` na `v2`; `SETAC² 2026`: `48×22 px` vs `92×44 px` na `v2`). Ficam acanhadas no canto ao lado da `v2`.
  2. **Perda da linha de mira (`mira`):** Na `v2` (`desk-apontado.png`), apontar `TRACEFARM` ligava visualmente o letreiro à Vitrine por um traço fino tracejado com losango ocre; na produção atual, esse traço sumiu (`opacity: 0`).
  3. **Faixa útil do efeito na parede:** No `1440×900`, todos os 5 nomes já caem da parede para uma fileira comum no rodapé em `yaw = -2°` e `+7°`, deixando o efeito de parede ativo apenas numa janela estreita de `8°` (`-1°..+6°`).

---

## 4. Auditoria dos gates (`q6`, `integra`, `q5`, `q4`, controles e sabotagem)

- **Diff linha a linha de `tools/gauntlet/q6-rodada.mjs`:** Nenhum limite numérico foi afrouxado (`7:1`, `CLS=0`, `deltaLogo=0`, `44 px`, `0 px²` sobre Vitrines, `LIMITE_BYTES_EXTRAS_GZ = 6.144 B`, `5/5` sabotagens, `8,0 sRGB` e limites `p95<=5`/`|warm|<=4` da porta intactos). Os ajustes são compatíveis com a arquitetura nova (medir links reais do menu no `844×390`, substituir `.wr-menu-ind` por `.wd`, testar a regra nova, atualizar `rectFolhaCentro` para a abertura da Parte 4 `04120bb` — anterior a esta branch — e **endurecer** exigindo `distVoltarLogo >= 24 px`). Em `integra-rodada.mjs`, apenas o item `e` mudou para checar que a régua móvel se recolhe com Obra aproximada e multiplicar `btnOp * hdrOp`.
- **Execução direta na porta `4435`:**
  - `navbar-rodada.mjs` (`8907c8d`): **PASS** (`65,7 s`, `bytes +4.033 B`, `40/40` desktop, `9/9` regraNova, `7/7` celular, `p95=0,6 ms` 4×, `4/4` sabotagens).
  - **Controle negativo `v2`** (`--somente-controle`): **FAIL** (`exit 1`, `75,3 s` — `0/24` desktop por desvio `4,28–5,81 px` da régua e `baselineDiffPx=16,5`, `regraNova=FAIL`, `0/7` celular).
  - **Controle negativo base `6a9af92`** (`--somente-controle` em worktree isolada): **FAIL** (`exit 1`, `73,1 s` — `0/24` desktop por `sem-regua`, `VOLTAR` em caixa proibida `bg=rgb(250, 250, 248)`, cruzamento em `obra-clipes`, `regraNova=FAIL`, `0/7` celular).
  - **Sabotagem própria** (cópia de `dist/` com deslocamento `+6 px` na coordenada `Y` do SVG da régua): **FAIL** (`exit 1`, `66,7 s` — detectou `desvio-5,97 px` / `desvio-6,04 px` e reprovou `voo-50ms`, desktop `13/40` e celular `4/7`).
  - `q6-rodada.mjs`: **PASS** (`273,1 s`, `10/10` PASS, `total3d=+792 B` vs `e797f78`, `portaContato ctrMax=2/warm=4`).
  - `integra-rodada.mjs`: **PASS** (`424,5 s`, `a..j` todos PASS).
  - `q5-rodada.mjs`: **FAIL** (`245,9 s`) — confirmado: todos os funcionais e sabotagens passam (`cancelamentos`, `splash`, `3G`, `0%` canvas, `404 XSS`, `semJS/WebGL`, `headerPassagemSemSalto=0 px`); falha apenas em `checkBuildBytes` (teto solo `+8 KB` vs base antiga `257.333 B`) e no pico histórico isolado de CPU 4× desktop (`116,5 ms` na `ida-2`, `mediana=8,3 ms`, `p95=8,4 ms`, mobile `58,3 ms` PASS).
  - `q4-rodada.mjs`: **FAIL** (`408,3 s`) — confirmado: núcleo Q4 (`viagens4e7Nos3Tamanhos`, `gestosHistoricoRotacaoAba`, `paradoZeroGlCpu4x50Viagens=34,7 ms`, `sabotagens4de4`, controles) passa; falha apenas nos itens históricos contra `0981091` (`X4000`, `chegada 0,52%`, `bytesHome +28.576 B`, `r2.c5`) e em `a11y`/`r2.c2`/`r3.c3` que ainda buscavam a antiga barra móvel visível com Obra aproximada e em paisagem `844×390`.

---

## 5. Fraquezas declaradas medidas na prática

1. **Peso (`+4.033 B` de `+4.096 B`, folga de `63 B`):** Confirmado no build (`284.019 B` vs `279.986 B`); cortar `__wrNavbarPerf` em produção e otimizar `clip2/clip3` dá fôlego para corrigir os bugs acima sem estourar o teto.
2. **Desvio de `OBRAS`/`CONTATO` em passos de `12 px`:** Na varredura `1°` a `1°` em `1440×900` (`resumo-audit.json`), não há só degraus de `12 px`: ocorrem saltos bruscos de **`+384 px`** (`yaw -16° → -15°`, quando a guarda fixa `yaw < -16` desliga), **`-192 px`** (`yaw 1° → 2°`) e **`-180 px`** (`yaw 20° → 21°`), que são perceptíveis como estalo durante o arrasto contínuo.
3. **Troca de todos os nomes para o piso (`|yaw| > 13°` ou `h < 520 px`):** Na prática, em `1440×900`, a troca ocorre bem antes — entre **`yaw = -2°` e `+7°`** — porque basta uma das extremidades (`PDE` ou `Clipes`) falhar um limite de margem/quina (`navbar.ts:247`) para derrubar os 5 nomes juntos ao rodapé, causando estalo visual logo no início do giro.

---

## 6. Proposta do construtor para Contato no celular (2 toques)

- **Avaliação:** No estado atual, a proposta tem um agravante não percebido: a régua móvel trava ao ir para `Contato`, deixando o link `CONTATO` do topo como único caminho confiável. Além disso, no celular (`390×844`), quem toca em **`CONTATO`** no header espera ver logo e-mail/GitHub/equipe; parar diante da porta sem rótulo de ação obriga um segundo toque menos intuitivo do que numa Vitrine (que exibe miniatura e plaqueta). Por outro lado, o trajeto até a porta acendendo a fresta quente tem valor artístico quando o visitante está explorando a sala pela régua do piso.
- **Recomendação:** **Separar os dois gatilhos** (após corrigir `st.e` na régua móvel):
  - **Header `CONTATO` no celular:** abrir `/contato/` direto em 1 toque (ou se o dono mantiver 2 toques por coerência estrita, exibir um convite discreto de entrada como nas Vitrines ao parar diante da porta);
  - **Régua deslizante do piso (`Contato`):** manter os 2 passos (gira para a porta → toca para ir à frente dela → toca na porta para entrar).

---

## 7. As 3 maiores falhas (da mais grave para a menor)

1. **Gravíssima (Funcional + Especificação): Traço de mira até a Vitrine invisível (`opacity: 0`) e régua móvel presa ao escolher `Contato`**
   - *Onde:* `src/styles/global.css:68,75`; `src/scripts/interface/navbar.ts:151` + `src/scripts/quarto/navegacao/index.ts:507-516` (e `navbar.ts:285` + `teclado.ts:70`).
   - *Como reproduzir:* (a) Em `1440×900`, abra `OBRAS` e passe o mouse sobre `TraceFarm` (`03-apontado-1440x900.png`): `data-wr-mira-ativa="1"` é gravado, mas `.wk, .wm { opacity: 0; }` na linha 75 sobrescreve `[data-wr-mira-ativa='1'] { opacity: 1; }` na linha 68, deixando `opacity = 0`. (b) Em `390×844`, toque duas vezes em `‹` na régua do piso para ir de `TraceFarm` a `Contato`: a câmera gira para a porta (`yaw = 19°`), mas `upd()` lê `obEnq = 'setac2'` e recoloca a régua em `SETAC² 2026`. (c) Foque `CONTATO` no header e aperte `Enter` 2× seguidas sem tirar o foco: fica parado em `/` na frente da porta.
2. **Grave (Visual): Cruzamentos de aresta/sombra/moldura em `Clipes`, `Porta`, `yaw = -15°` e `844×390`**
   - *Onde:* `src/scripts/interface/navbar.ts:103,177-186`.
   - *Como reproduzir:* Abra `/` em `1635×664` ou `1103×848` e aproxime `Clipes` (`OBRAS` cruza a curva do `R`, `maxGrad=59,2`), aproxime `Porta` em `1635×664` (`VOLTAR` cruza a porta aberta, `maxGrad=100,9`), gire para `yaw = -15°` em `1635×664` (`OBRAS`/`CONTATO` cruzam o `R`), ou em `844×390` gire para `yaw = +10°` (`CONTATO` cruza a janela com `6,83:1`) ou aproxime `PDE` (`OBRAS` cruza o `W`).
3. **Moderada (Encanto + Saltos): Letras da parede ~50% menores que na `v2`, queda precoce para o piso (`yaw -2°/+7°`) e saltos de até `384 px` no header**
   - *Onde:* `src/scripts/interface/navbar.ts:7,178,237,242,247` + `src/styles/global.css:62`.
   - *Como reproduzir:* Em `1440×900`, abra `OBRAS` e compare com `v2/capturas/desk-aberto.png` (`TraceFarm` cai de `81×41 px` para `46×21 px`); gire lentamente de `0°` a `+7°` ou `-2°` para ver os 5 nomes pularem para o piso; gire entre `-16°` e `-15°` para ver `OBRAS` saltar `+384 px`; em `390×844`, abra `OBRAS` e veja `CONTATO` duplicado no topo e no piso.

---

## O que não foi conferido

- Teste em **aparelhos físicos** (iPhone 13 e Redmi Note 9S); toda a validação móvel e CPU 4× ocorreu no Chrome emulado via Playwright.
- Varredura de `-30°..+30°` em `5°` para as janelas secundárias `1920×1080`, `1280×720`, `900×460` e `2560×1080` (testadas apenas pelos estados do `navbar-rodada.mjs`).
- Áudio real de **leitor de tela** (NVDA/VoiceOver); validado apenas por atributos ARIA e ordem de foco.
- Arrasto tátil contínuo na régua móvel até parar exatamente sobre `Contato` (validado pelos botões `‹`/`›`, que compartilham `snapM` e `upd` em `navbar.ts:151,330-335`).
