# A4 Juntas — Rodada 3 (Acabamento, Gates, Prova do Controle e Lista A5)

- **Branch:** `GUSTAVOHOOO/galeria-a4-juntas` (base R2: `d2accf6`)
- **Crítica da R2 copiada em:** `docs/gauntlet/a4/juntas/rodada-2/critica.md`
- **Folhas novas peça × estudo e das cinco juntas (fora do git):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r3/` (`folha-ipe.png`, `folha-colmeia.png`, `folha-pedra.png`, `folha-casa-do-mel.png`, `folha-passaporte.png`, `folha-cinco-juntas.png`) e `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/comparar-juntas-r3.png`.
- **Pranchas desta rodada (no git):** `cinco-cor.png`, `cinco-cinza.png`, `azimutes-8-{arvore,colmeia,pedra,abrigo,passaporte}.png`, `azimutes-8-{arvore,colmeia,pedra,abrigo,passaporte}-cinza.png`, `ref-{aproximacao,perto}-{cor,cinza}.png`, `vitrine-antes-depois-{cor,cinza}.png`, `mobile-390x844-antes-depois.png`, `regressao-cor-a3.png`, `vizinhanca-recortes.png`, `metricas.json` (total: **1,02 MB**, limite 6,00 MB).
- **Intocados:** `arvore.ts` (Ipê), `medidas.ts`, `luz.ts`, `camera.ts`, `vitrine.ts`, terreno, água, trilha, vegetação, vidro e base.

---

## 1. Commits da Rodada 3 (um por item)

| Item | Commit | Escopo |
|---|---|---|
| Gate + Crítica | `5e717cd` | Cópia da crítica R2 em `docs/gauntlet/a4/juntas/rodada-2/critica.md` + endurecimento do gate unificado (`R3-1` a `R3-4`), guarda de RAM (`>= 1,5 GB`), geração das 6 folhas em `a4-juntas-r3/` e prova de controle sobre `d2accf6` |
| 1 — Pedra | `426b1a2` | `pedra.ts`: corte bege rosado (`L 0,8672`), cintura cinza-verde média mais alta à esquerda, ombro direito quadrado (`T3`), contraste `ΔL = 0,090 / 0,096 <= 0,11` e facetas claras no alto traseiro (`135°–225°`, `p95 >= 0,731`) |
| 2 — Casa do Mel | `bcce0bc` | `abrigo.ts`: miolo opaco recuado nas laterais (`90°`) e costas (`180°`), fechamento da quina sem degrau de `0,004 H` a `45°` e brilho `#FFF4D2` restrito ao filete discreto frontal (0 vazamento de fundo) |
| 3 — Passaporte | `126cca7` | `passaporte.ts`: título creme `L = 0,9534 >= 0,92` idêntico nos 2 LODs via `MeshStandardMaterial` dedicado (sem injeção por shader), estalo dentro do limite em `78/84/90 px` e relevo elevado para `0,0022 H` legível em `1440×900 aproximacao-cinza` |
| 4 — Colmeia | `9d50dad` | `colmeia.ts`: dobra da asa acentuada de `ΔL = 0,0390` para `0,0438 >= 0,04` sem reabrir o entalhe em `90°/270°` (`TCFL/TCFR` intactos em `zC`, 0 winding inconsistente) |
| Artefatos + Notas | *(este commit)* | `docs/gauntlet/a4/juntas/rodada-3/` (capturas, `metricas.json` e `notas.md`) |

---

## 2. Prova do controle obrigatório (`d2accf6` reprovando nas 4 medidas novas)

Com o gate endurecido do commit `5e717cd` rodando diretamente sobre o código da ponta `d2accf6` (antes de qualquer edição nas 4 peças), o gate unificado retornou **24/32 (`FAIL`)**, reprovando em **todas** as 4 medidas novas da rodada 3:

| Medida nova | Regra do gate R3 | Medido em `d2accf6` (controle) | Status controle | Medido na R3 final (`9d50dad`) | Status R3 |
|---|---|---|---|---|---|
| **R3-1 Pedra (corte + costas)** | Corte `L` em `0,85–0,87` (`p99` em `0,85–0,875`) e costas `135°/180°/225°` com `p95 >= 0,70` | `corteL = 0,9265`, `p99 = 0,9265`, `costasP95 = 0,6850 / 0,6847 / 0,6282` | **FAIL** | `corteL = 0,8672`, `p99 = 0,8692`, `costasP95 = 0,7334 / 0,7343 / 0,7314` | **PASS** |
| **R3-2 Pedra (`ΔL` entre planos)** | `ΔL sol→lado <= 0,11` e `ΔL lado→sombra <= 0,11` (nível das demais peças) | `pedra = 0,154 / 0,151` (`L = 0,824 / 0,670 / 0,518`) | **FAIL** | `pedra = 0,090 / 0,096` (`L = 0,784 / 0,694 / 0,598`) | **PASS** |
| **R3-3 Casa do Mel (`90°` e `180°`)** | Área acesa `#FFF4D2` `<= 0,10%` em `90°` e `180°` + `0` raios vazando fundo | `90° = 6,16% (1.795 px)`, `180° = 5,55% (1.953 px)` | **FAIL** | `90° = 0,034% (10 px)`, `180° = 0% (0 px)`, `vazando = 0` | **PASS** |
| **R3-4 Passaporte (título nos 2 LODs)** | Título creme `L >= 0,92` em `completa` e `simplificada`, `|ΔL| <= 0,015`, sem `onBeforeCompile` | `comp = 0,8586`, `simp = 0,8586`, `Δ = 0` | **FAIL** | `comp = 0,9534`, `simp = 0,9534`, `Δ = 0`, `semShader = true` | **PASS** |

---

## 3. Resultado do Gate Unificado (`a4-juntas-rodada.mjs 3`)

**Veredito:** `FAIL (28/32)` — **28/28** critérios de engenharia, visual R3, LOD, contraste, topologia, orçamento, câmera, determinismo, regressão e sabotagens passaram (`100%`). Permanecem exatamente os **4 FAIL honestos** de `tools/low-poly/gate.mjs` (v0) que aguardam calibração na A5 (nenhum limite ou máscara foi afrouxado).

| # | Critério | Status | Medido |
|---:|---|---|---|
| 1 | `astro check` (0 erros) | **PASS** | `exit 0` |
| 2 | `astro build` (0 erros) | **PASS** | `exit 0` |
| 3 | Regras de código (sem `Math.random`, `Line*`, texturas, `transmission`) | **PASS** | `0 violações` |
| 4 | Topologia das 13 peças da Vitrine (5 A4 + 8 apoio) | **PASS** | `13/13 ok` (0 degen, 0 fendas, 0 inv, 0 não-manifold) |
| 5 | Alturas oficiais da tabela (13 medidas `<= 2%`) | **PASS** | `13/13 ok` (pior erro `1,88%` na pedra grande, cedendo altura total para o ombro) |
| 6 | Continuidade da trilha (passo 1%) | **PASS** | `Δy = 2,5% H`, `giro = 5,37°`, `Δlarg = 0,51%`, `fresta = 0,12% H` |
| 7 | Orçamento nas 4 vistas (`<= 20k` tris e `<= 25` calls) | **PASS** | `Q66/Q37 = 6.984 / 20` · `Aprox/Perto = 11.052 / 20` |
| 8 | Casa do Mel com parede `casaCaiada` (`#F2EEE4`) | **PASS** | `ΔE = 0` (`L = 0,9495`) |
| 9 | **R3-1 Pedra:** `L` do corte `0,85–0,87` e costas `135°–225°` (`p95 >= 0,70`) | **PASS** | `corteL = 0,8672`, `p99 = 0,8692`, `costasP95 = 0,7334 / 0,7343 / 0,7314` |
| 10 | **R3-2 Pedra:** `ΔL sol→lado` e `lado→sombra <= 0,11` | **PASS** | `pedra = 0,090 / 0,096` (`L = 0,784 / 0,694 / 0,598`) |
| 11 | **R3-3 Casa do Mel:** área acesa `<= 0,10%` em `90°` e `180°`, 0 vazamento | **PASS** | `90° = 0,034% (10 px)`, `180° = 0% (0 px)`, `vazando = 0` |
| 12 | **R3-4 Passaporte:** título creme `L >= 0,92` nos 2 LODs (`Δ <= 0,015`), sem shader injetado | **PASS** | `comp = 0,9534`, `simp = 0,9534`, `Δ = 0`, `semShader = true` |
| 13 | Colmeia alvado `0,50–0,58% H` em terra-corte escurecida (`L >= 0,28`), sem exceção `fresta` | **PASS** | `#4a2c1d (L = 0,3267)`, `0,54% H`, `excFresta = false` |
| 14 | Colmeias em 1 `InstancedMesh` (`<= 1` nível sRGB fora das bordas vs 5 malhas) | **PASS** | `count = 5`, `diffInterior = 0/0 sRGB` |
| 15 | Passaporte LOD com histerese (`78/84/90 px` nos 2 sentidos: `p99 <= 12`, `< 1% > 12`) | **PASS** | `78d = 8/0,109%`, `78s = 8/0,109%`, `84 = 8/0,071%`, `90s = 8/0,103%`, `90d = 8/0,103%` |
| 16 | Sombra do Passaporte na copa amarela do ipê (`<= 10%`) | **PASS** | `3,82%` (`box = 417,191..716,545`) |
| 17 | Contraste com o chão em `aproximacao` (`ΔE >= 0,12` nas 5 peças) | **PASS** | `arvore = 0,2432`, `colmeia = 0,1212`, `pedra = 0,1841`, `abrigo = 0,2921`, `passaporte = 0,5949` |
| 18 | `avaliarPecaLowPoly` (v0) — Ipê (`arvore`) | **FAIL (A5)** | `0 PASS · 1 FAIL` (`ficha.tipo inválido: "arvore"`) |
| 19 | `avaliarPecaLowPoly` (v0) — Colmeia | **FAIL (A5)** | `11 PASS · 2 FAIL · 1 AVISO` (`256 tris > 240`; `R9 ΔH = 121,01°` no `#4a2c1d`) |
| 20 | `avaliarPecaLowPoly` (v0) — Pedra R5 | **PASS** | `13 PASS · 0 FAIL · 1 AVISO` |
| 21 | `avaliarPecaLowPoly` (v0) — Casa do Mel (`abrigo`) | **FAIL (A5)** | `10 PASS · 2 FAIL · 2 AVISO` (`R11 #F2EEE4 L = 0,9495`; `R9 #FFF4D2 + #F2EEE4`) |
| 22 | `avaliarPecaLowPoly` (v0) — Passaporte | **FAIL (A5)** | `8 PASS · 4 FAIL · 2 AVISO` (`5.260 tris / 3 calls`, `ang 5,0%`, `R9 #FFF4D2`, `R6 faceta = 0,10% H`) |
| 23 | Vão livre Passaporte (`8% H ± 2%`), dentro do vidro, encaixe terreno, 0 colisões colmeias | **PASS** | `vão = 8,00% H`, `fora = 0`, `enc = 0`, `col = 0` |
| 24 | 0 interpenetração nova (`tri×tri` + `pontoDentroMalha`) e 0 z-fighting | **PASS** | `interpNovas = 0` (`conhec = 1: arvore-ipe × vegetacao-apoio`), `zf = 0` |
| 25 | Interrupção de câmera sem salto (`Quarto 3,7m -> clique Vitrine -> Esc`) | **PASS** | `mov = 0,1972 m`, `salto = 0 m`, `retorno = 0 m` |
| 26 | Determinismo (buffers + 2 carregamentos idênticos) | **PASS** | `hash = 9c4ccc86d31aa542`, `diff = 0 px` |
| 27 | Cor capa Passaporte (`ΔE <= 0,05`), base branca (`L >= 0,90`), trilha 48 seç., acento `<= 10%` | **PASS** | `capa ΔE = 0,0192`, `base L = 0,911`, `trilha = 91,67%`, `acento = 1,19%` |
| 28 | Regressão de cor vs A3 R3 fora da máscara das 5 peças (`μ <= 0,01`, `p99 <= 0,03`) | **PASS** | `pior μ = 0,00048`, `p99 = 0,01`, `cena μ = 0,00943` |
| 29 | Mobile `390×844` sem corte lateral | **PASS** | Inteira na largura |
| 30 | Console sem erros nem avisos | **PASS** | `0 erros, 0 avisos` |
| 31 | 3 Sabotagens (colmeia sem inst., simplificado na perto, parede escura) | **PASS** | `3/3 FAIL` detectados (`col=FAIL, lod=FAIL, casa=FAIL`) |
| 32 | Tamanho da pasta rodada `<= 6 MB` | **PASS** | `1,02 MB` |

### Orçamento nas 4 vistas da Vitrine (teto: 20.000 triângulos e 25 chamadas)

| Vista | Triângulos | Chamadas | LOD Passaporte | Altura Passaporte | Colmeias instanciadas |
|---|---:|---:|---|---:|---|
| Quarto 6,6 m | **6.984** | **20** | `simplificada` (1.192 tris) | 41,92 px | `true` (1 call) |
| Quarto 3,7 m | **6.984** | **20** | `simplificada` (1.192 tris) | 75,05 px | `true` (1 call) |
| Aproximação (12°) | **11.052** | **20** | `completa` (5.260 tris) | 171,82 px | `true` (1 call) |
| Perto (12°) | **11.052** | **20** | `completa` (5.260 tris) | 298,52 px | `true` (1 call) |

---

## 4. Detalhamento dos 4 ajustes realizados

### 4.1 Pedra (`426b1a2` — `src/scripts/prototipo-a3/pecas/pedra.ts`)
- **Corte bege rosado no alvo:** `grupo 0` ajustado sobre `PALETA_V0.pedraAbrigo[0]` (`#d8d0c1`) com `dL = -0,036, dH = -7,8°, dC = +0,002` (respeitando Regra 9: `13/13 PASS` no `gate.mjs`). No render da Vitrine o corte passou de `L p99 = 0,9265` amarelado para **`L = 0,8672` (`p99 = 0,8692`, matiz rosado `h = 75,7°`)**, colado ao Estudo B (`0,863`).
- **Cintura cinza-verde média + massa esquerda + ombro direito quadrado:** `B0`, `W0`, `W1` e `T3` redesenhados para devolver massa à cintura esquerda (`W1.y = 0,258`, `B0.w = 0,175`) e perfil mais quadrado ao ombro direito (`T3 = [0,835, 0,932, 0,013]`), cedendo levemente a altura total da caixa (`y = 0,0785 H`, `-1,88%` de `8,00% H`, dentro da tolerância `<= 2%`) para preservar o desenho e `W/H >= 1,21` em `perto`. O `grupo 3` foi recalibrado em `escuroLch` (`dL = -0,010, dH = +7,6°, dC = -0,006`) para cinza-verde médio (`L ≈ 0,61`), eliminando o aspecto quase preto.
- **Contraste de planos e costas coerentes (`135°–225°`):** `grupo 6` trazido para `medioLch` e criação do `grupo 7` (ilha conexa de 2 facetas no alto traseiro em `claroLch`), reduzindo `ΔL sol→lado` / `lado→sombra` de `0,154 / 0,151` para **`0,090 / 0,096`** (`<= 0,11`) e elevando o `p95` das costas em `135° / 180° / 225°` de `0,685 / 0,685 / 0,628` para **`0,7334 / 0,7343 / 0,7314`** (`>= 0,70`).
- **Preservados integralmente:** base larga (`83,0%` G / `79,5%` P, avanço `10,8% / 10,1%`), 12 azimutes sem bigorna (`1,208` G / `1,500` P), 12/12 sementes válidas, 3 pequenas em `90,7%–106,1%` da largura A3, `0` pontinhos (`max = 1`), `0` lascas (`min = 2,71 px`), `0` interpenetrações e IoU `0,9353` vs Estudo B.

### 4.2 Casa do Mel (`bcce0bc` — `src/scripts/prototipo-a3/pecas/abrigo.ts`)
- **Miolo opaco recuado e quina limpa a 45°:** adicionados `quinaFrestaDir` e `mioloFrestaBranco` em `terraEscuro` (`#8d5639`, dentro de `abrigo-estrutura`), alinhados exatamente ao topo plano do `corpoBranco` (`xBranco + wBranco * 0,5 - chanfroTopoCorpo`), fechando `90°`, `180°` e a quina a `45°` sem o degrau escuro de `0,004 H`.
- **Filete quente `#FFF4D2` apenas na frente:** `geoFileteFresta` reduzido para uma lâmina frontal recuada (`dFileteFrente = 0,0056 H`) exclusivamente atrás dos caibros da fachada frontal e atrás de `quinaFrestaDir`. A área acesa caiu de `6,16% (1.795 px)` a `90°` e `5,55% (1.953 px)` a `180°` para **`0,034% (10 px)` a `90°` e `0% (0 px)` a `180°`**, mantendo `0` raios vazando fundo, `404` tris e `2` chamadas.

### 4.3 Passaporte (`126cca7` — `src/scripts/prototipo-a3/pecas/passaporte.ts`)
- **Título creme `L >= 0,92` idêntico nos 2 LODs sem shader injetado:** criado `matTextoCreme` (`MeshStandardMaterial` padrão Three.js com `emissive: #FFF4D2`, `emissiveIntensity: 0,24` apenas no modo `v0`, zero `onBeforeCompile`, zero texturas; em `cinza` fica em argila fosca pura com `emissiveIntensity: 0`), atribuído via `geometry.groups` às faces frontais do texto creme tanto em `completa` quanto em `simplificada`. Resultado: **`L = 0,9534` em ambos os LODs (`ΔL = 0,0000`)**, mantendo estalo em `78/84/90 px` dentro do limite (`p99 = 8`, `<= 0,109% > 12 sRGB`, `maxDiff <= 19`) e `20–21` chamadas na Vitrine (`<= 25`).
- **Relevo legível em `1440×900 aproximacao-cinza`:** `PROFUNDIDADE_ASSINATURA` elevada de `0,0010 H` para `0,0022 H` (selo botânico `0,00187 H`), tornando título, ícone, barra, subtítulo, hexágono e selo claramente legíveis em `ref-aproximacao-cinza.png`.

### 4.4 Colmeia (`9d50dad` — `src/scripts/prototipo-a3/pecas/colmeia.ts`)
- **Dobra da asa acima de `0,04` sem reabrir o entalhe:** `yVincoDobra = yGT + 0,0038 H`, `xVinco = lx * 0,242` e `cDobraZ = dyDobra * 1,28` (`52,0°`), mantendo `TCFL/TCFR` colados em `zC` (zero entalhe a `90°/270°`, `0` winding inconsistente, `256` tris / `1` call). No gate individual `a4-colmeia-rodada.mjs 2`, `ΔL` da dobra subiu de `0,0397 / 0,0390` para **`0,0438` (frente e 3/4) -> PASS**.

---

## 5. Gates individuais das 4 peças tocadas (porta `4422`)

Todos executados sequencialmente após os ajustes (arquivos históricos em `docs/gauntlet/a4/{pedra,casa,passaporte,colmeia}/` restaurados após o registro para preservar o histórico das rodadas individuais no git):

| Gate individual | Resultado | Principais medidas | FAILs honestos observados |
|---|---|---|---|
| `a4-pedra-rodada.mjs 4` | **26/27 PASS** | `gate low-poly` **13/13 PASS**, `12/12` sementes **PASS**, IoU `0,9353`, `Medida 1a/1b` (`83% / 10,8%`), `1c` (`1,208 / 1,500`), `1d` (`min = 1,21`), `R4-1` (`2,29x`, `faixa = 19,7%`), `R4-3` (`90,7%–106,1%`), `R4-4` (`0 px > 4`), `R4-5` (`min = 2,71 px`), **0 interpenetrações**, **5/5 sabotagens PASS** | Apenas regressão A3 máscara só Pedras (`aprox μ = 0,00475`) pelas outras 4 peças A4 |
| `a4-casa-rodada.mjs 1` | **13/15 PASS** | `404 tris / 2 calls` **PASS**, caixa `32,00 × 26,00 × 23,96% H` **PASS**, fresta ventilada **PASS** (`frente = 85,4%`, `lat = 100,0%`), telhado plano **PASS**, folgas **PASS**, **0 violações da Casa**, **2/2 sabotagens PASS** | (1) `interpRes`: 1 violação pré-existente (`arvore-ipe × vegetacao-apoio`); (2) regressão A3 máscara só Casa |
| `a4-passaporte-rodada.mjs 3` | **20/22 PASS** | `corTextoCreme` **PASS** (`L = 0,9534`), `9/9` contornos **PASS** (`pior média 0,251%`, `máx 1,112%`), cantos iguais **PASS** (`0% H`), folha amarela **PASS**, cor capa/lombada **PASS** (`ΔE = 0,0102 / 0,0171`), dpr 1..3 **PASS**, Vitrine `11.052 tris / 21 calls` **PASS**, **4/4 sabotagens PASS** | (1) Orçamento peça individual: `3 calls` (contra teto legado de `2 calls` por peça) devido ao `matTextoCreme` padrão necessário para `L >= 0,92` sem `onBeforeCompile` (Vitrine inteira segue em `20–21 <= 25`); (2) regressão A3 máscara só Passaporte |
| `a4-colmeia-rodada.mjs 2` | **17/18 PASS** | **Dobra na asa PASS** (`ΔL = 0,0438` frente e 3/4 `>= 0,04`), caixa `0,00%`, tampa `0°`, alvado **PASS**, 5/5 instâncias com **0 interpenetrações**, **3/3 sabotagens PASS** | Apenas regressão A3 máscara só Colmeias pelas outras 4 peças A4 |

---

## 6. Lista final consolidada para a A5 (calibração do guia v0 e `tools/low-poly/`)

1. **`ficha.tipo` para árvores (`arvore.ts`):** incluir `"arvore"` (ou `"arvore-media"`, 200–450 tris, 1 chamada) em `tools/low-poly/limites-v0.mjs`; hoje `avaliarPecaLowPoly` falha imediatamente em `ficha-contrato`.
2. **Regra 9 (`tools/low-poly/paleta.mjs:233`) excluindo `PALETA_V0.luz` (`#FFF4D2`):** `coresBaseSemLuz` descarta a cor oficial de luz da paleta ao validar faces de janela/filete (Casa do Mel) e texto creme (Passaporte), causando falso FAIL `ΔL = 0,1072, ΔH = 8,92°`.
3. **Regra 11 (`luminosidade`) para paredes caiadas (`#F2EEE4`):** `CORES_PALCO.casaCaiada` (`L = 0,9495`, aprovada pelo dono no Estudo A) excede o teto genérico v0 `L <= 0,90`; precisa de categoria/teto para arquitetura caiada.
4. **Regra 9 para fenda escurecida dentro da família (`#4a2c1d`, Colmeia):** `terra-corte` escurecida (`L = 0,3267`, alvado `0,54% H` sem preto) gera `ΔH = 121,01°` ao ser pareada com `mel-madeira`; calibrar regra para cavidades escurecidas da paleta (`L >= 0,28`).
5. **Orçamento de `objeto-medio` / `construcao-pequena` (`colmeia.ts`):** `256` tris / 1 call instanciada ×5 passa por 16 tris do teto v0 (`240`) por causa dos chanfros 45° + dobra de papel + cavalete; calibrar teto para `280` tris.
6. **Classe própria para Objeto-símbolo tipográfico (`passaporte.ts`):** `5.260` tris completa / `1.192` tris simplificada e `3` chamadas (2 na capa + 1 no corpo para manter texto creme `L >= 0,92` via `MeshStandardMaterial` sem `onBeforeCompile`, totalizando `20–21` chamadas na Vitrine `<= 25`) precisa de faixa própria no guia cobrindo triângulos, 3 chamadas em objeto-símbolo, ilhas unitárias de letras (`48,1%`), facetas `< 0,5% H` (`0,10% H`) e curvas tipográficas em `3°–12°` (`5,0%`).
7. **Ângulo `3°–12°` em peças orgânicas (`arvore.ts`):** tronco e copas do Ipê ficam em `15%–19%` de arestas em `3°–12°` com geometria convexa limpa; calibrar tolerância para folhagem/tronco orgânico.
8. **Interpenetração pré-existente de apoio (`arvore-ipe × vegetacao-apoio`):** única violação herdada da A3 fora das 5 peças alteradas (`24` pares de triângulos entre a raiz do Ipê e o arbusto de apoio vizinho); ajustar posição do arbusto em `medidas.ts` na A5.

---

## 7. As 3 maiores fraquezas restantes

1. **Chamadas de desenho do Passaporte no gate individual (`3` vs `2`):** para entregar `L >= 0,92` (`0,9534`) igual nos 2 LODs **sem** `onBeforeCompile` e **sem** textura (Regra 1), a capa frontal do Passaporte usa 2 grupos de material (`matCapa` + `matTextoCreme`), elevando a peça de `2` para `3` chamadas. A Vitrine inteira continua com folga (`20–21` chamadas contra teto `25`), mas o gate individual antigo do Passaporte (`<= 2 calls`) registra esse `FAIL` honesto até a A5.
2. **Contraste `ΔL` da Casa do Mel no conjunto (`abrigo = -0,027 / 0,163`):** como a parede frontal caiada `#F2EEE4` tem `L = 0,95` e recebe sol quase cheio enquanto a parede traseira/lateral de madeira escura `#8d5639` cai em sombra profunda, o salto `lado → sombra` da Casa (`0,163`) continua maior que o das outras 4 peças (`0,06–0,118`).
3. **Interpenetração herdada `arvore-ipe × vegetacao-apoio` (`24` pares de tris):** permanece como a única violação conhecida da Vitrine (herdada da A3 em `medidas.ts`, fora do escopo desta rodada pois `arvore.ts` e `medidas.ts` ficaram intocados) e continua marcando `FAIL` no teste de 26 sólidos do gate individual da Casa do Mel.
