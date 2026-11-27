# Gate da Navbar — Rodada 5 (Dois Modos: Parede na Home + Coluna nas Obras)

- **Branch:** `GUSTAVOHOOO/galeria-navbar`
- **Base de código auditada:** `3bafcce` (`src/` **intocado** nesta etapa)
- **Commits do gate:** `af0ce3b`, `a58b065` (`tools/gauntlet/navbar-rodada.mjs`)
- **Execução completa:** `node tools/gauntlet/navbar-rodada.mjs` (`891,1 s`, veredito global: **FAIL**, relatório bruto em [`relatorio.json`](./relatorio.json))
- **Declaração explícita de rigor:** **Nada fora do pedido foi afrouxado.** Permanecem intactos (ou endurecidos):
  - Orçamento de bytes (`<= +4.096 B` gz vs `6a9af92`),
  - Console limpo (`0` erros de console / `pageerror`),
  - Todos os fluxos de celular (`390x844`, `844x390`, `320x568`, arrasto rápido `54 px / 30 ms`, Contato topo + régua 2 toques + convite),
  - `r3SaltoPorQuadro` com `totalFrames = 210`, salto `<= 8,0 px` fora de dissolve, `maxSaltoHeaderSweepPx <= 0,05 px` e `swapsVisiveis = 0`,
  - `r4CabecalhoFixo` (`±1 px`, salto `0 px` em 10/10 telas), `r4VersaoSimples` (inteira + recuo seguro em 10/10 telas), `r3Item4SimplesSoQuarto`, `r2Item1` (mira + régua + Enter duplo), `regraNova` (9 sub-itens), `semJsWebglPerf` (CPU 4× `p95 <= 1,0 ms`), régua da quina `<= 1,0 px`, baseline `<= 4,5 px`, distância `VOLTAR ↔ logo >= 24 px`, caixas proibidas, colisões/bordas,
  - Contraste **nunca baixa de `7:1`** — inclusive **endurecido** em `Versão simples` de `4,5:1` para `7,0:1` em `auditarEstado` e `r2Item5VersaoSimples`,
  - Detector de cruzamento por pixel (`maxGrad > 16 || (span > 22 && maxGrad > 4.0)`) mantido 100% intacto em todos os itens de obra (`item:*` na parede, na coluna e no piso), `CONVITE` e `mobNome`,
  - Sabotagens reais ampliadas para **`15/15 PASS`**.

---

## 1. Diff de regras (antes → depois, com motivo)

### 1.1 Escopo das regras de coluna (somente dentro das obras)

| Regra (R4 — `e0c8e7b`) | Mudança (R5 — `af0ce3b`) | Motivo |
| --- | --- | --- |
| **`r4ListaColunas`** validava `verificarColunaEstado` (`modo === 'coluna'`, `<= 2` valores de `x`) em **todos** os estados abertos, inclusive `home-aberto` e `yaw-30..+30` na Home. | Passa a rodar `verificarColunaEstado` **exclusivamente dentro das obras** (`ehObra === true`: `obra-tracefarm-a`, `obra-clipes-a`, `obra-pde-a`, `obra-setac2-a`, `obra-porta-a`) nas 8 telas `>= 600 px`, mantendo integralmente `<= 2` colunas fixas (`±1 px`), altura/alinhamento idênticos (`±1 px`), zero sobreposição com a vitrine em foco (`<= 1 px²`) e `maxTrocasPorMudanca <= 1` nas 5 transições animadas (`home -> tracefarm -> clipes -> pde -> setac2 -> home`). | Na direção dos dois modos (Etapa 4a), a visão geral (Home) não tem coluna no canto — usa projeção 3D na parede; a lista em 2 colunas fixas existe somente dentro das obras. |
| **`r2Item3ColunaSemDuplicata`** coletava `tfBox1440` e `setacBox1440` em `1440x900:yaw0` (Home), onde agora vigora `modo === 'parede'`. | Passa a coletar `tfBox1440` e `setacBox1440` dentro da obra (`1440x900:aprox-tracefarm-aberto`), mantendo exatamente os mesmos limites (`modo === 'coluna'`, `fs >= 12 px`, `w >= 68/72 px`, `h >= 12 px`) e `semDuplicataOk` em `390x844` (verificado tanto na Home quanto dentro da obra: `contatosVis === 1` em ambos). | Na Home o modo é parede (validado por `r5HomeParede`); a legibilidade da coluna lateral pertence ao modo dentro da obra. |

### 1.2 Retorno das regras do modo parede (`84c6363`/R3) para UMA pose (Home com `OBRAS` aberto)

| Regra trazida de volta / restaurada | Definição exata em R5 (mesmo rigor de `84c6363`, sem tolerância nova) | Motivo |
| --- | --- | --- |
| **Nova suíte `r5HomeParede`** (`verificarParedeHomeEstado`, nas 8 telas `>= 600 px`: `1440x900`, `1635x664`, `1103x848`, `1920x1080`, `1280x720`, `900x460`, `2560x1080`, `844x390`) | Na pose da Home (`yaw = 0`): **(a) Repouso fechado:** `0` itens visíveis (`home-fechado`); **(b) Itens na parede (`home-aberto`):** exatamente `4` itens visíveis (`tracefarm`, `clipes`, `pde`, `setac2`), todos com `modo === 'parede'` (nenhum em coluna/piso) e uniformidade de parede de `84c6363` (`alturaMundo` variação `<= 5%`, `yMundo` variação `<= 0,01`); **(c) Tamanho mínimo legível:** em `1440x900` mantém o corte exato `tamanhoV2Ok` de `84c6363` (`tracefarm >= 68×30 px`, `setac2 >= 72×30 px`), e em todas as 8 telas exige `fontSize >= 16 px`, `textRect >= 40×16 px`; **(d) Sem duplicata:** 4 IDs únicos e `contatosVis === 1`; **(e) Sem cobrir vitrine nem colidir:** interseção `<= 1 px²` contra **todas** as vitrines visíveis (`bboxTela`), logo, cabeçalho, `Versão simples`, irmãos e bordas do viewport; **(f) Pixel real:** medição `fg` vs `bg` na pose Home exigindo contraste `>= 7,0:1` e `!cruzaAresta` (`maxGrad <= 16` e sem sombra dura `span > 22 && maxGrad > 4.0`) em cada item na parede. | Garante o mesmo rigor de `84c6363`/R3 adaptado ao modo parede de uma pose (Home com `OBRAS` aberto), sem ressuscitar a exigência incompatível de manter todos os itens na parede durante giros extremos (`-30°..+30°`) onde as paredes saem do quadro. |
| **`auditarEstado.paredeUniformeOk`** | Restaurada de `84c6363` (lado a lado com `colunaUniformeOk`): sempre que houver `>= 2` itens `modo === 'parede'`, exige `(max - min) / min <= 0,05` em `alturaMundo` e `max - min <= 0,01` em `yMundo`. | Volta a valer porque o modo parede retornou na Home. |
| **`auditarEstado.alvosPequenos`** (`it.modo !== 'parede'`) | Restaurada a condição exata de `84c6363`: a exigência de alvo `>= 44×44 px` continua integral para `OBRAS`, `CONTATO`, `VOLTAR`, botões móveis e todos os itens de `coluna` e `piso`, não penalizando a projeção 3D em perspectiva (`matrix3d`) na parede em telas baixas (`900x460` / `844x390`). | Na R4 essa condição havia sido removida unicamente porque `modo === 'parede'` deixara de existir; com o retorno do modo parede na Home, volta à regra original de `84c6363`, enquanto o tamanho mínimo legível na parede é cobrado por `r5HomeParede`. |

### 1.3 Cruzamento de pixel do cabeçalho fixo (`OBRAS`, `CONTATO`, `VOLTAR`) e `Versão simples` (`SIMPLES`) — Decisão com prova

- **Decisão:** **Consequência geométrica inevitável** da combinação dos dois invariantes aprovados pelo dono:
  1. **Posição estritamente fixa** (`dx = 0 px`, `dy = 0 px` em 19 estados por tela — cobrado por `r4CabecalhoFixo` e `r4VersaoSimples`), e
  2. **Header e `Versão simples` transparentes, sem caixa/fundo opaco** (`semCaixa(el) === true` — cobrado por `caixasProibidas`).
- **Prova empírica e geométrica (da rodada anterior R4/Etapa 4a e desta execução R5):**
  - Na cena 3D do Quarto, a quina teto-parede (linha escura de `1 px`, gradiente `95–110 sRGB/px`) nasce no vértice superior da sala e cruza diagonalmente a faixa superior direita (`y = 10..54 px`) já na chegada da Home (`yaw = 0`) em `1440x900` (`OBRAS: g=99, s=89.1`), `1103x848` (`OBRAS: g=99, s=70.9`), `1920x1080` (`CONTATO: g=99, s=89.1`), `2560x1080` (`CONTATO: g=99, s=89.1`) e `844x390` (`OBRAS: g=95.5, s=86.2`), e varre horizontalmente toda a largura do topo conforme a câmera gira de `-30°` a `+30°` ou entra nas obras (`clipes`, `pde`, `tracefarm`).
  - Da mesma forma, no canto inferior esquerdo fixo (`SIMPLES`), as quinas piso-parede, sombras diagonais e o batente da porta (`390x844:aprox-porta`) varrem a região fixa durante giros e aproximações (`g = 36,2..89,7`).
  - É matematicamente impossível manter simultaneamente (i) coordenadas fixas com `0 px` de desvio, (ii) transparência sem caixa e (iii) ausência de passagem de uma linha 3D de 1 px atrás dessas coordenadas sob rotação de 60° + 5 closes.
  - Entretanto, nos mesmos quadros onde `OBRAS`/`CONTATO`/`VOLTAR`/`SIMPLES` acusavam `cruzaAresta` pelo fio de aresta 3D, a legibilidade real sobre o fundo manteve contraste de **`9,2:1` a `17,15:1`** (ex.: `1440x900:aberto` `OBRAS cr=10,68 / box=16,56`; `SIMPLES cr=10,31`).
- **Substituição honesta adotada (sem apagar `cruzaAresta`):**
  1. **Não apagamos `cruzaAresta`:** o detector `maxGrad > 16 || (span > 22 && maxGrad > 4.0)` permanece **100% ativo como critério de reprovação** para todos os elementos que escolhem posição (`item:*` na parede, na coluna e no piso, `CONVITE` e `mobNome`), e continua sendo medido e registrado em `pixel.cruzamentosFixos` para os elementos fixos (transparência total de telemetria).
  2. **Medida equivalente e honesta nos 4 elementos fixos transparentes (`OBRAS`, `CONTATO`, `VOLTAR`, `SIMPLES`):** exige **contraste real `>= 7,0:1` em cada quadro** medido em **duas camadas**:
     - `contraste >= 7,0` sobre os pixels de fundo diretamente sob a tinta (`bgLums[p15]`), **E**
     - `contrasteBox >= 7,0` sobre o fundo real da caixa inteira do texto (`bgBoxLums[p15]`), garantindo que nenhum bloco/sombra escura comprometa a legibilidade da palavra enquanto tolera apenas a passagem geométrica de linhas finas sobre o header transparente.
  3. **Endurecimento de `Versão simples`:** o piso mínimo de contraste de `SIMPLES` subiu de **`4,5:1` para `7,0:1`** tanto em `auditarEstado` quanto em `r2Item5VersaoSimples`. **Contraste nunca baixa de `7:1` em nenhum elemento.**
  4. **Prova de que a medida pega defeitos reais:** nesta execução, a regra reprovou exatamente os **11 quadros reais** de `844x390` (`y-25..-21` em `OBRAS`, `cr = 6,04..6,91 < 7,0`; e `y20..25` em `CONTATO`, `cr = 6,65..6,83 < 7,0`), além de reprovar na **Sabotagem 6** quando `CONTATO` tem cor reduzida para `#9e9e9e`.

### 1.4 Ajustes declarados nas sabotagens e infraestrutura do runner

- **Sabotagem 6** *(atualizada para os dois detectores de pixel)*: agora exige que **ambos** reprovem `pixel.ok` simultaneamente — (a) reduzir contraste de `CONTATO` (cabeçalho fixo transparente) para `#9e9e9e` (`< 7:1` em `baixoContraste`) **e** (b) empurrar `item:tracefarm` (item de parede, não fixo) sobre a moldura da janela (`cruzaAresta` em `cruzamentos`).
- **Sabotagem 7** *(alinhada ao modo parede na Home)*: encolhe `tracefarm` para `8px` na Home aberta e confirma reprovação em `verificarParedeHomeEstado` (`tamanhoV2Ok === false`).
- **Sabotagem 11** *(corrigida contra falso-positivo prévio)*: na R4, empurrar `.wo` de `VOLTAR` em `setac2` acabava passando acidentalmente porque `SIMPLES` já reprovava `pixel.ok` naquela pose; agora verifica explicitamente que (a) mover `.wo` expande `dom.voltarTxt` (`> +80 px`) **e** (b) mover `.wd` de `item:tracefarm` sobre a aresta da janela reprova `pixel.ok` com `item:tracefarm` em `cruzamentos`.
- **Sabotagem 15** *(nova, para o modo parede na Home)*: na Home aberta, move `item:tracefarm` sobre a `bboxTela` da vitrine `tracefarm` e verifica que `verificarParedeHomeEstado` reprova com `cobreVitrine === true`.
- **Timeout global do script (`TIMEOUT_GLOBAL_MS`)**: ajustado de `15 min` para `25 min` apenas porque o acréscimo das capturas de pixel de `r5HomeParede` nos 8 viewports levou o tempo total da bateria completa a `~14,9 min` (`891,1 s`). Nenhum timeout de teste ou limiar de desempenho foi alterado.
- **Telemetria em `r3Varredura1Grau`**: adicionado o campo `baixoCr` no objeto de falha (sem alterar critério de aprovação) para identificar explicitamente qual elemento caiu abaixo de `7:1`.

---

## 2. Resultado global por suíte (`891,1 s`)

| Suíte | Status | Resumo |
| --- | --- | --- |
| `checkBuild` | **PASS** | `npm run check` (`0` erros) + `npm run build` OK |
| `bytes` | **PASS** | `283.866 B` (`+3.880 B <= +4.096 B`, folga `216 B`) |
| `celular` | **PASS** | **7/7 PASS** (`390x844` `4/4`, `844x390` `3/3`) |
| `r2Item1` | **PASS** | Mira (`op=1`, `72 px`, `145 px` diff), régua Contato, Enter duplo |
| `r2Item3ColunaSemDuplicata` | **PASS** | Dentro de `tracefarm` (`1440x900`): `tf=99×17` (`13 px`), `setac=103×17` (`13 px`), `modo='coluna'`; `contatos390=1/1` |
| `r2Item4CelularContato` | **PASS** | Topo direto + régua 2 toques + convite (`>= 44 px`) |
| `r2Item5VersaoSimples` | **PASS** | `1440x900` (`cr=10,31`), `390x844` (`cr=10,98`), `320x568` (`cr=17,15`) — todos `>= 7,0:1` |
| `r3SaltoPorQuadro` | **PASS** | **4/4 telas** (`maxFora = 6,6 px <= 8,0 px`, `maxHeader = 0,0 px`, `swapsVisiveis = 0`, `totalFrames = 210`) |
| `r3Item4SimplesSoQuarto` | **PASS** | Visível na Home, oculta em `/obras/*` e `/contato/` |
| `r3Item6ArrastoRapido` | **PASS** | `54 px / 30 ms`: `SETAC² 2026` → `Contato` (`yaw=19°`) |
| `r4CabecalhoFixo` | **PASS** | **10/10 telas** (`dx=0`, `dy=0`, `maxSaltoCabPx=0,0 px`) |
| `r4ListaColunas` | **PASS** | **8/8 telas `>= 600 px`** (dentro das obras: 2 colunas fixas `±1 px`, altura/alinhamento `0 px`, `0` cobertura de vitrine, `maxTrocas = 1`) |
| `r4VersaoSimples` | **PASS** | **10/10 telas** (inteira + recuo seguro + fixa em `>= 600 px`) |
| `semJsWebglPerf` | **PASS** | Sem JS, sem WebGL, CPU 4× `p95 = 0,6 ms <= 1,0 ms`, parado `0` chamadas |
| `sabotagens` | **PASS** | **15/15** sabotagens reprovadas pelo gate |
| `consoleLimpo` | **PASS** | `0` erros de console / `pageerror` |
| `desktop` | **FAIL** | `34/40` PASS (6 falhas reais na Home aberta: `item:pde x LOGO`, `item:pde` cruzando sombra/aresta e `900x460` `alturaMundo` desigual) |
| `regraNova` | **FAIL** | `8/9` sub-itens PASS; `tecladoOk` sofreu `Timeout 30000ms` ao voltar de `/contato/` sob carga de SwiftShader |
| `r2Item2Varredura` | **FAIL** | `100/115` PASS (`maxSaltoHeaderPx = 0,00 px` PASS; 15 falhas reais em `item:*` na Home e dentro de obras/porta) |
| `r3Varredura1Grau` | **FAIL** | `445/497` PASS nos 7 viewports (`320x568` `71/71 PASS`; falhas reais em `item:*` e contraste `< 7,0` em `844x390`) |
| `r5HomeParede` | **FAIL** | `2/8` telas PASS (`1103x848` e `1280x720` PASS; 6 telas com defeitos reais na Home aberta) |

---

## 3. Tabela Passou / Falhou por tela

| Tela | `desktop` | `celular` | `r2Item2` (`5°`+aprox) | `r3Var1°` (`1°`+aprox) | `r3Salto` (`210q`) | `r4Cabecalho` (`±1px / 0px`) | `r5HomeParede` (pose Home) | `r4Colunas` (só obras) | `r4Simples` (inteira+recuo) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`1440x900`** | **FAIL** (9/11) | — | **FAIL** (15/23) | **FAIL** (42/71) | **PASS** (`6,6 / 0 px`) | **PASS** (`0 px`) | **FAIL** (`pde x LOGO`, `pde` sombra) | **PASS** (`[36,1234]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`1635x664`** | **FAIL** (6/7) | — | **FAIL** (21/23) | **FAIL** (67/71) | **PASS** (`4,1 / 0 px`) | **PASS** (`0 px`) | **FAIL** (`pde` aresta `g=95`) | **PASS** (`[41,1424]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`1103x848`** | **PASS** (6/6) | — | **FAIL** (22/23) | **FAIL** (70/71) | **PASS** (`5,3 / 0 px`) | **PASS** (`0 px`) | **PASS** (`4/4`, `cr=14,48`) | **PASS** (`[28,905]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`1920x1080`** | **FAIL** (3/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`pde x LOGO`, `pde` sombra) | **PASS** (`[48,1702]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`1280x720`** | **PASS** (4/4)* | — | — | **FAIL** (68/71) | **PASS** (`4,4 / 0 px`) | **PASS** (`0 px`) | **PASS** (`4/4`, `cr=14,47`) | **PASS** (`[32,1078]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`900x460`** | **FAIL** (3/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`altM 0,08..0,10`, `clipes`/`pde` aresta) | **PASS** (`[24,706]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`2560x1080`** | **FAIL** (3/4)* | — | — | — | — | **PASS** (`0 px`) | **FAIL** (`pde x LOGO`, `pde` sombra) | **PASS** (`[48,2342]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`844x390`** | — | **PASS** (3/3) | **FAIL** (20/23) | **FAIL** (57/71) | — | **PASS** (`0 px`) | **FAIL** (`3/4`, falta `clipes`) | **PASS** (`[24,650]`, `maxTr=1`) | **PASS** (`dx=0,dy=0`) |
| **`390x844`** | — | **PASS** (4/4) | **FAIL** (22/23) | **FAIL** (70/71) | — | **PASS** (`0 px`) | — *(piso `<600px`)* | — *(piso `<600px`)* | **PASS** (`dx=0,dy=12`) |
| **`320x568`** | — | — | — | **PASS** (71/71) | — | **PASS** (`0 px`) | — *(piso `<600px`)* | — *(piso `<600px`)* | **PASS** (`dx=0,dy=0`) |

*\*Nos 4 viewports `full: false` (`1920x1080`, `1280x720`, `900x460`, `2560x1080`), o bloco `desktop` roda sem medição de pixel (`medirPixel: false`), mas `r5HomeParede` mede pixels reais em todas as 8 telas `>= 600 px`.*

---

## 4. Defeitos reais que sobram (em `src/`, para a próxima etapa)

Com o falso-positivo do cabeçalho fixo transparente e do escopo de coluna na Home eliminados, sobram **5 defeitos reais** no código do site (`0` erros de console, `0` alvos pequenos, `0` caixas proibidas, `0` sobreposições com vitrines):

### Defeito 1 — `PDE SOLVER STUDIO` na parede da Home colide com a caixa do logo e cruza sombra/batente (`r5HomeParede`, `desktop`, `r2Item2`, `r3Var`)
- **Telas e quadros:**
  - `1440x900` (`aberto`, `apontado-tracefarm`, `yaw0..yaw30`, `y1..y30`): `item:pde x LOGO` (AABB do `textRect` inclinado de `PDE SOLVER STUDIO` invade o retângulo do logo em `y0..y4`) **e** `item:pde(g=14,1..18,3, s=36,2..43,2)` cruza a borda diagonal de sombra solar na parede esquerda.
  - `1920x1080` e `2560x1080` (`home-aberto`): mesmos dois problemas (`item:pde x LOGO` e `item:pde(g=15,2..15,3, s=43,2)`).
  - `1635x664` (`home-aberto`, `yaw0`, `y1..y3`): `item:pde(g=95, s=5,1)` em `y0` e `g=20..20,9` em `y1..y3` (encosta na moldura da porta / aresta).
- **Causa provável em `src/scripts/interface/navbar.ts`:** `resolverParede` coloca `pde` muito alto/à esquerda na parede (`yMid = 0.275` / `0.245`), onde a AABB inclinada do texto longo (`PDE SOLVER STUDIO`) toca o logo e entra na faixa de sombra solar diagonal da parede esquerda (ou na moldura da porta em `1635x664`).

### Defeito 2 — Na Home aberta, `844x390` omite `Clipes` (`3/4` itens) e `900x460` quebra uniformidade de altura na parede (`r5HomeParede`, `desktop`)
- **Telas e quadros:**
  - `844x390:home-aberto`: apenas `3` itens na parede (`tracefarm`, `pde`, `setac2`); **`clipes` some** (`qtd-itens=3`, `falta-obra:clipes`).
  - `900x460:home-aberto`: `clipes` reduz escala sozinho para `alturaMundo = 0,080` enquanto os outros 3 ficam em `0,100` (`paredeUniformeOk = false`, variação `25% > 5%`), além de `item:clipes(g=46,4, s=49,7)` e `item:pde(g=87,7, s=43)` cruzarem molduras/arestas.
- **Causa provável em `src/scripts/interface/navbar.ts`:** `resolverParede` testa `SCALES` por item individualmente (em vez de aplicar uma escala comum ao conjunto quando necessário) e em telas baixas (`h <= 460 px`) `clipes` não encontra vão limpo à direita da janela e acaba encolhendo sozinho (`900x460`) ou sendo descartado (`844x390`).

### Defeito 3 — Contraste abaixo de `7:1` no cabeçalho fixo em `844x390` em ângulos extremos (`r3Varredura1Grau`)
- **Tela e quadros:** `844x390` (paisagem baixa):
  - `y-25`, `y-24`, `y-23`, `y-22`, `y-21`: `OBRAS` cai para **`cr = 6,04..6,91 < 7,0`** (`box = 8,04..8,59`).
  - `y20`, `y21`, `y22`, `y23`, `y24`, `y25`: `CONTATO` cai para **`cr = 6,65..6,83 < 7,0`** (`box = 8,70..8,71`).
- **Causa provável:** Em altura muito baixa (`390 px`), nos extremos de giro a região sombreada/cinza da parede ou moldura sobe até a altura da tinta de `OBRAS`/`CONTATO`, reduzindo o contraste sob a tinta logo abaixo de `7:1`.

### Defeito 4 — Itens da lista em coluna/piso cruzam arestas ou sombras 3D dentro de algumas obras e na porta (`r2Item2`, `r3Var`)
- **Telas e quadros:**
  - `1440x900:aprox-tracefarm-aberto`: `item:tracefarm(g=6,1, s=41,6)`, `item:pde(g=24,5, s=8,4)`.
  - `1280x720`: `aprox-tracefarm-a` (`pde`, `setac2`), `aprox-pde-a` (`tracefarm g=119,1`), `aprox-setac2-a` (`pde g=36,4`).
  - `1635x664`: `aprox-pde-a` (`pde g=118,2`, `setac2 g=118,2`).
  - `1103x848`: `aprox-tracefarm-a` (`tracefarm`, `clipes`, `pde`, `setac2`, `g=42,5..79,9`).
  - `844x390`: `aprox-tracefarm-a`, `aprox-pde-a`, `aprox-setac2-a` (`g=77,3..97,6`).
  - `390x844`: `aprox-porta-a` (`item:clipes g=21,1`, `item:setac2 g=24,7`).
- **Causa provável:** Dentro das obras, a coluna lateral fixa verticalmente centralizada (`colY`) atravessa linhas de piso/parede, sombras diagonais ou a borda lateral de uma vitrine vizinha não focada (contraste segue `8,98..14,52:1`, mas o detector `cruzaAresta` nos itens de lista acusa a interseção com arestas/sombras).

### Defeito 5 — `regraNova.tecladoOk` sofreu timeout (`30000 ms`) ao retornar de `/contato/` sob carga
- **Suíte:** `regraNova` (`8/9` sub-itens passaram; `erroRegra: "page.waitForFunction: Timeout 30000ms exceeded."` na etapa de voltar de `/contato/` para `/` e navegar com `ArrowDown x2 + Enter` até `clipes`).
- **Observação:** Mesma falha já registrada na execução anterior da Etapa 4a (`estado.md` linha 175). Requer investigação em `src/` para confirmar se há corrida real na retomada do Quarto/foco após `/contato/ -> /` sob CPU/GPU carregada.
