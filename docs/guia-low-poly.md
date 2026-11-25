# Guia de estilo low-poly — WhiteRoom (v1 — proposta para aprovação do dono)

> **Versão 1 (rodada 3 — aguardando aprovação do dono para valer).** Limites centralizados em [`tools/low-poly/limites.mjs`](../tools/low-poly/limites.mjs), organizados por **5 famílias** (`orgânico`, `estrutura`, `máquina ou veículo`, `placa`, `objeto-símbolo`) e calibrados com folga positiva sobre as 5 peças aprovadas da TraceFarm (**Ipê-amarelo, Colmeia, Pedra R5, Casa do Mel e Passaporte**, crítica 8,8/10 em [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](gauntlet/a4/juntas/rodada-3/critica.md)) mais o conjunto congelado de 4 peças boas da Fase 4 (**Caminhão simples, Placa com texto "MEL", Cerca de madeira e Silo rural**).
>
> **Fronteira honesta de responsabilidade:** o gate automático (`tools/low-poly/gate.mjs`) barra **erros honestos de modelagem** com travas gerais e deixa peças boas passarem; **ele não promete que "nada falso escapa"**. Julgamentos estéticos, semânticos e ataques deliberados de contorno pertencem à **Lista de conferência visual obrigatória do crítico** (seção 6) e à aprovação final do dono. Termos seguem [`GLOSSARY.md`](../GLOSSARY.md).

**Unidade de escala (`H`).** `H` = altura interna do vidro da Vitrine (`1,05 m` na TraceFarm). Na câmera de aproximação, meta de `H ≈ 750 px` CSS (desktop 1080 px de altura, quadro `825×750`) e `H ≈ 310 px` (celular 390 px de largura, quadro `341×310`, vidro `1,1×` mais largo que alto).

## 1. Direção aprovada pelo dono

- **Corrente:** facetado de escultura, papel dobrado e miniatura de museu.
- **Natureza vs. fabricado:** natureza é facetada (`flatShading: true` ou normais planas por face); objeto fabricado é liso com **1 chanfro fino de `0,50–0,80% H`** distribuído pelas quinas externas (`70–115°`) das cascas principais. Lei das quatro Obras.
- **Material fosco/acetinado com luz física:** proibido `MeshBasicMaterial` (sem luz), material brilhante/metálico (`roughness < 0,45` ou `metalness > 0,20`) e `emissive > 0,35` (e qualquer `emissive` sem `nucleo-luz` ou `tela` declarados na ficha).
- **Texto e marca reais nas peças:** permitidos como **geometria vetorial extrudada** nas famílias **`placa`** (relevo `≤ 1,20% H`, área `≤ 40%` da tábua / `≤ 30%` da peça) e **`objeto-símbolo`** (relevo `≤ 0,50% H`, área `≤ 15%` da capa / `≤ 5%` da peça), declarando `excecoesMaterial: ['texto-vetorial']` e `malhaTipografica`. Quando houver versão simplificada (`criarPecaSimplificada`, obrigatória em `objeto-símbolo` com texto e em `placa` acima de `1.200` tris), ela passa pelo **mesmo gate** da completa (paleta, material, chanfro, topologia), reduz triângulos de verdade e mantém cada lado da caixa dentro de **`3%`** e as mesmas cores dominantes.
- **Pós-processamento:** proibido na aprovação de forma e cor; depois, no máximo um brilho leve à noite, se o celular aguentar.
- **Escuros:** `#0f1012` apaga as facetas (varia só `0,013` em L a 42°). Modelar a partir de grafite claro (`L ≥ 0,28`, perto de `#2a2c31`); exceções de luminosidade (`fresta`, `tela`, `nucleo-luz`, `parede-caiada`) são travadas por tipo, faixa de `L` e área máxima e valem de forma coerente nas Regras 9 e 11.
- **Cor dominante de cada Mini-mundo** (a marca original continua intacta na Exposição):
  - **TraceFarm:** oliva e mel.
  - **Clipes:** grafite clareado com laranja.
  - **PDE Solver Studio:** índigo, com mapa de calor na superfície.
  - **SETAC² 2026:** teal (`#008080`) e cinza (`#c0c0c0`), com o amarelo (`#f5c802`) só na marca.

### Em aberto (não assumir sem o dono)
- Hex oficial do índigo (PDE).
- Método numérico e equação real da peça do PDE.
- Teto final de chamadas de desenho no celular (medir em P4 com `renderer.info`; hoje a Vitrine TraceFarm opera em `21` chamadas reais com `geometry.groups`, abaixo de `25`).

## 2. Regras (v1 — travas gerais e divisão gate × olho)

| # | Regra | Decisão v1 | Número v1 | Prova e margem nas 9 peças boas (5 reais + 4 Fase 4) | Quem verifica |
|---|---|---|---|---|---|
| 1 | **Material limpo e físico** (sem contorno, textura, gradiente, transparência não declarada, `MeshBasicMaterial`, brilho/metal excessivo ou `emissive` fora do teto) | **Trava geral endurecida** | `0` `Line*`, `0` `.map`, `0` gradiente por vértice, `0` `transmission`, `0` `MeshBasicMaterial`, `roughness ≥ 0,45`, `metalness ≤ 0,20`, `emissive ≤ 0,35` (somente com `nucleo-luz`/`tela` na ficha e dentro da área permitida) | 9/9 PASS; piores margens: `roughness` Casa `0,60` (`+0,15`), `metalness` Silo `0,04` (`-0,16`), `emissive` Casa `0,28` (`-0,07`) e Passaporte `0,24` (`-0,11`) | Gate automático (`material-e-codigo`) + revisão |
| 2 | **Silhueta** legível em preto na câmera do Quarto + **Base no chão (`y = 0`)** | **Trava automática em `minY`** | 4 de 5 pessoas descrevem o assunto; **`-0,50% H ≤ minY ≤ +0,50% H`** (peças que voam, restritas a `objeto-simbolo`, declaram `apoio: 'flutuante'` e `minYEsperadoFracaoH` conferido em **`±1,00% H`**) | 9/9 legíveis em preto; base `0,00% H` em Ipê/Colmeia/Casa/4 boas, `-0,30% H` na Pedra, `-17,00% H` declarado no Passaporte; `erro-06` (`+9% H`) e flutuante fora de `objeto-simbolo` reprovam | Gate automático (`apoio-chao`, `silhueta-e-detalhe`) + crítico (conferência visual #1) |
| 3 | **Natureza facetada; fabricado rígido com chanfro distribuído; fabricado têxtil/esculpido com régua de dobra** | **Trava geral por quina externa + régua `textil`** | Natureza: `flatShading` ou normais planas (`< 3°`). Fabricado rígido fechado: chanfro **`0,50–0,80% H`** em **`≥ 4` faixas**, **`≥ 15%`** do comprimento das quinas externas `70–115°` e **`≥ 50%`** da área das cascas principais (`≥ 4%` da peça). Fabricado **`textil`** (saco de grãos, lona): **`≥ 24`** facetas, **`≥ 50%`** das arestas em dobras **`15–65°`**, **`≤ 25%`** em quinas rígidas `70–115°`, mediana **`20–55°`**, razão **`≥ 2,5×`** e **`≤ 10%`** em `3°–12°` | Colmeia `19,1%` quinas / `67,5%` área; Casa `29,0%` / `71,8%`; Passaporte `35,9%` / `63,1%`; Cerca `54,5%` / `100%`; Silo `71,6%` / `100%`; Caminhão `79,2%` / `100%`; Placa `58,9%` / `100%`; saco de grãos solto (`textil`) PASS. Sem chanfro, chanfro num canto só e caixa lisa declarada `textil` reprovam | Gate automático (`sombreamento-natureza` e `chanfro-fabricado`) |
| 4 | **Ângulos e orientação entre facetas vizinhas** (coplanares `< 3°` fundem em 1 faceta) | **Trava por casca em TODA peça orgânica** | Geral: **`≤ 5%`** em `3°–12°`; mediana **`20–45°`** em natureza; `0` fendas em fechada; `0` winding inconsistente; `0` cascas invertidas. Em **toda** peça `natureza` (com ou sem ficha), checa-se cada sub-malha e cada casca conexa **`≥ 24` facetas**, e em multi-casca a soma das cascas `< 24` facetas fica **`≤ 10%`** da área.<br>• `organico-esculpido` (`arvore`/`tronco`/`copa-g`/`copa-p`): **`≤ 20%`** em `3°–12°`, mediana **`25–45°`**.<br>• `objeto-simbolo` + `texto-vetorial`: **`≤ 6%`** em `3°–12°`; `placa` + `texto-vetorial`: **`≤ 8%`** | Pedra `4,88%` / `42,6°`; Ipê `17,69%` / `37,3°` (cascas `≥ 24`: `15,0–16,5%`, `< 24`: `8,65% ≤ 10%`); Passaporte `5,01% ≤ 6%`; demais `0%`. Árvore com tronco cilíndrico 28 lados reprova **com ou sem** ficha | Gate automático (`angulos`) + crítico (conferência visual #2) |
| 5 | **Três tamanhos de faceta** (método abaixo) | **Manter** | Alvo `60/30/10%` (banda `40–80 / 10–50 / 2–30%`, **AVISO** informativo); razão maior/menor `< 2,5×` é **FAIL** em `natureza` com `≥ 24` facetas | Ipê `149×`, Pedra `106×`; `densidade-uniforme` segue FAIL | Gate automático (`tamanhos-facetas`) |
| 6 | **Tamanho mínimo de detalhe por família** (2D frontal + 3D por faceta) | **Piso único v0 (`0,50% H`) em todas as famílias** | Sub-malha **`≥ 0,50% H`** (`1,55 px` no celular). Por faceta (3 condições juntas) em **todas as 5 famílias**: `max(w,h)` 2D **`≥ 0,50% H`** (`1,55 px` no celular), `sqrt(area3D)` **`≥ 0,28% H`** (`0,87 px`), `larguraMin3D` **`≥ 0,10% H`** (`0,31 px`). Exceção estreita restrita ao elemento nomeado `malhaTipografica`: `placa` (`sqrtA3 ≥ 0,12% H` / `0,37 px`, `larg3D ≥ 0,06% H` / `0,19 px`) e `objeto-simbolo` (`sqrtA3 ≥ 0,08% H` / `0,25 px`, `larg3D ≥ 0,036% H` / `0,11 px`) | Todas as 9 boas passam no piso `0,50% H` (Colmeia `0,504%`, Caminhão `0,506%`, Cerca `0,507%`, Silo `0,517%`, Placa `0,533%`, Casa `0,605%`, Passaporte corpo `0,856%`). `f5d1e51`, `d2accf6`, agulhas e facetas `< 0,50% H` reprovam | Gate automático (`silhueta-e-detalhe`) + crítico (conferência visual #3 e #7) |
| 7 | **Paleta do Mini-mundo** em arquivo único + **Famílias de cor da peça** | **Trava de famílias declaradas (`ficha.familiasCor`)** | `5–7` famílias × `3` degraus + `1` acento + `1` luz; `≤ 24` cores-base. Cada peça declara `ficha.familiasCor` (dominante primeiro): dominante medida coincide com `familiasCor[0]`, família não declarada **`≤ 2%`** da área e toda família declarada usada **`≥ 0,1%`** | TraceFarm: `6×3 + 2 = 20` cores (`≤ 24`), 9/9 PASS; `erro-01b` (colmeia em água), família não declarada `> 2%` e lista "todas" reprovam | Gate automático (`paleta-contagem`, `familias-cor`) + crítico (conferência visual #10) |
| 8 | **Degraus do mesmo material** (OKLCH) | **Manter** | `ΔL 0,06–0,12` e `Δmatiz 6–20°` (`C < 0,01` vira **AVISO** no `Δmatiz`) | 9/9 PASS (12/12 pares da TraceFarm) | Gate automático (`paleta-degraus`) |
| 9 | **Variação por face** (OKLCH) | **Conflito R9×R11 resolvido + contorno na fenda** | Geral: `ΔL ±0,02–0,035`, `ΔH ±4–8°`, `ΔC ±0,012`, grupos de `2–4` faces (ilhas unitárias `≤ 35%`, `0` divisão coplanar).<br>• Isenções válidas na Regra 11 (`nucleo-luz ≤ 5%`, `parede-caiada`, `fresta ≤ 3%`, `tela ≤ 20%`) valem também na Regra 9.<br>• **`fenda-escura`** (`ficha.excecoesCor`): `L ≥ 0,28`, `ΔL ≤ 0,20`, **`ΔH ≤ 6°`**, `ΔC ≤ +0,01`, área **`≤ 2%`**, família presente **`≥ 5%`** da peça, **`≥ 35%`** do perímetro do contorno encostado na família (`≤ 0,20% H` ou aresta soldada) **e** distância máxima de qualquer vértice à família **`≤ 1,50% H`** | Colmeia `#4a2c1d`: área `0,38%`, `ΔH = 1,8°`, contorno **`48,1% ≥ 35%`** (`+13,1 pp` de folga), distMax **`0,57% H ≤ 1,50% H`** (`-0,93% H` de folga). Caminhão (`tela`) e Silo (`fresta`) passam no gate completo | Gate automático (`variacao-cor-face`) + crítico (conferência visual #4, #5 e #6) |
| 10 | **Contraste entre faces vizinhas visíveis** | **Manter** | `ΔE OKLab ≥ 0,02` (claro) e `≥ 0,015` (sombra) em `90%` das arestas (AVISO no Anexo A + conferência na cena real) | 5/5 separando sem contorno na Vitrine (`ΔE chão ≥ 0,121`) | Gate (AVISO) + crítico (conferência visual #8) |
| 11 | **Luminosidade de material** (OKLCH) | **Trava geral + piso em parede-caiada + teto em tela** | Geral: **`0,28 ≤ L ≤ 0,94`**.<br>• **`nucleo-luz`**: `≤ 5%` da área (em qualquer `L`).<br>• **`parede-caiada`**: só `fabricado` em `construcao-pequena`/`galpao`, **`0,92 ≤ L ≤ 0,955`** e **`0,005 ≤ C ≤ 0,025`**.<br>• **`tela`**: só `fabricado` em `maquina`/`veiculo`/`objeto-simbolo`, **`0,08 ≤ L ≤ 0,92`**, área **`≤ 20%`**.<br>• **`fresta`**: só `fabricado` estrutural/máquina/veículo/símbolo, só escuro **`L < 0,28`**, área **`≤ 3%`** | Casa `#F2EEE4` (`L = 0,9495` em `[0,92, 0,955]`, `C = 0,0126`); Caminhão `tela` `2,49%`; Silo `fresta` `0,65%`. Parede caiada escura (`L=0,18`), tela quase branca (`L=0,959`) e luz > 5% reprovam | Gate automático (`luminosidade`) |
| 12 | **Acento da Obra** perto do foco | **Manter** | `≤ 10%` da área visual ativa | TraceFarm: `#FFE100` em `1,19%` do quadro | Crítico (conferência visual #8) |
| 13 | **Luz do Mini-mundo** | **Manter** | `1` direcional (sombra dura PCF), `1` hemisférica, `≤ 3` locais sem sombra; sombra com matiz, `L ≥ 0,18` | Vitrine A3/A4: `1` direcional + `1` hemisférica + `1` pontual | Revisão + captura |
| 14 | **Sem pós-processamento** na aprovação | **Manter** | Captura oficial com pós desligado (`NoToneMapping`, `0` `EffectComposer`) | 5/5 e Vitrine sem pós-processamento | Captura + crítico (conferência visual #7) |
| 15 | **Determinismo por semente fixa** | **Manter** | Buffers idênticos em 2 execuções e independentes da ordem; sem `seededRandom` global nem `Math.random` | 9/9 PASS; Vitrine `diff = 0 px` | Gate automático (`determinismo`) |
| 16 | **Movimento** | **Manter** | `≤ 3` simultâneos, ciclo `≥ 4 s`, pausa em `prefers-reduced-motion` | Passaporte: `1` movimento, ciclo `6,4 s` | Captura + teste de cena |
| 17 | **Cinza antes de cor** | **Manter** | Aprovar forma em argila cinza única com a luz final antes de colorir | 5/5 reais + 4/4 Fase 4 validadas em cinza | Crítico (conferência visual #2 e #3) |
| 18 | **Ficha com autoria** por peça-chave | **Manter** | `≥ 1` decisão manual explícita + frase mínima (`"peça = X + Y"`) | 9/9 PASS | Gate automático (`ficha-contrato`) + crítico |
| 19 | **Objeto-símbolo e LOD coerente** | **Trava completa na LOD** | 1 operação (dobrar, cortar, soltar), legível em 3 ângulos; `criarPecaSimplificada()` passa pelo mesmo gate da completa (paleta, material, chanfro, topologia), reduz triângulos e guarda cada lado da caixa dentro de **`3%`** e as mesmas cores dominantes (`±15 pp`, nova cor `≤ 10%`) | Passaporte simplificada: `1.192 < 5.260` tris, caixa `Δ = 0,0% ≤ 3%`, cores dominantes `Δ ≤ 1,04 pp`, `30` chanfros (`35,9%` quinas) | Gate automático (`lod-simplificada`) + crítico (conferência visual #9) |
| 20 | **Originalidade** | **Manter** | Nada reconhecível de terceiros | 9/9 modeladas em código próprio | Crítico (conferência visual #9) |

**Método da Regra 5 (60/30/10 e razão maior/menor):** soldam-se vértices (`1e-4`), fundem-se triângulos coplanares (`< 3°` no mesmo plano) em facetas e toma-se `a_ref = percentil 95` das áreas das facetas. Classifica-se **G** (`≥ 40%` de `a_ref`), **M** (`15–40%`) e **P** (`< 15%`), somando a área de cada classe (banda `40–80 / 10–50 / 2–30%`). A distribuição `60/30/10` é **AVISO** informativo; `razão maior/menor < 2,5×` é **FAIL** em `natureza` com `≥ 24` facetas (`Erro proibido nº 1`).

## 3. Limites por família (orçamento, detalhe mínimo e texto)

Todos os números abaixo vêm diretamente de [`tools/low-poly/limites.mjs`](../tools/low-poly/limites.mjs) (`LIMITES.familias` e `LIMITES.triangulosPorTipo`) e mantêm folga positiva frente à peça boa mais apertada de cada família.

| Família | Tipos (`ficha.tipo`) | Orçamento de triângulos | Detalhe mínimo corpo R6 (`max2D` / `sqrtA3` / `larg3D`) | Texto vetorial (`relevo` / `área malha` / `área peça` / `sqrtA3` / `larg3D` / `3–12°`) | Peça boa mais apertada e folga |
|---|---|---|---|---|---|
| **`organico`** | `pedra-p` (`8–24`), `pedra-g` (`24–60`), `copa-p` (`20–60`), `copa-g` (`80–160`), `tronco` (`40–120`), `arvore` (`180–420`), `tufo` (`4–12`), `flor` (`8–16`), `agua` (`150–500`), `fumaca` (`100–400`), `terreno` (`800–2.000`) | Ver por tipo na coluna à esquerda | `≥ 0,50% H` / `≥ 0,28% H` / `≥ 0,10% H` | Não permitido | Ipê `340/420` tris (`-80`), `17,69% ≤ 20%` (`-2,31 pp`), `<24` `8,65% ≤ 10%` (`-1,35 pp`); Pedra `4,88% ≤ 5%` (`-0,12 pp`), `42,6° ≤ 45°` (`-2,4°`) |
| **`estrutura`** | `colmeia` (`60–280`), `cerca` (`60–600`), `textil` (`60–400`), `construcao-pequena` (`300–900`), `silo` / `galpao` / `estrutura` (`200–1.000`) | `60–1.000` (por tipo) | `≥ 0,50% H` / `≥ 0,28% H` / `≥ 0,10% H` | Não permitido | Colmeia `256/280` tris (`-24`), `2D 0,504%` (`+0,004%`), `sqrtA3 0,301%` (`+0,021%`), quinas `19,1%` (`+4,1 pp`), fenda `48,1%` (`+13,1 pp`); Cerca `2D 0,507%`, área chanfro `100%`; Silo `2D 0,517%`; Casa `larg3D 0,160%`, caiada `L 0,9495` |
| **`maquina-veiculo`** | `maquina` (`80–600`), `veiculo` (`200–1.200`), `cabo` (`60–100`), `superficie-matematica` (`288–800`) | `60–1.200` (por tipo) | `≥ 0,50% H` / `≥ 0,28% H` / `≥ 0,10% H` | Não permitido | Caminhão `1.164/1.200` tris (`-36`), `2D 0,506%` (`+0,006%`), `sqrtA3 0,503%` (`+0,223%`), `tela ≤ 20%` |
| **`placa`** | `placa` (sem texto: `60–400`; com `texto-vetorial`: `80–2.500`, LOD `≤ 800` se `> 1.200` tris, `≤ 4` chamadas) | `60–400` · texto `80–2.500` | `≥ 0,50% H` / `≥ 0,28% H` / `≥ 0,10% H` | `≤ 1,20% H` / `≤ 40%` / `≤ 30%` / `≥ 0,12% H` / `≥ 0,06% H` / `≤ 8%` | Placa "MEL": `372/2.500` tris (`-2.128`), `2D 0,533%` (`+0,033%`), relevo `0,95% H` (`-0,25%`) |
| **`objeto-simbolo`** | `objeto-simbolo` (sem texto: `150–1.200`; com `texto-vetorial`: `150–6.000`, LOD obrigatório `≤ 1.200` tris, `≤ 3` chamadas) | `150–1.200` · texto `150–6.000` (LOD `≤ 1.200`) | `≥ 0,50% H` / `≥ 0,28% H` / `≥ 0,10% H` | `≤ 0,50% H` / `≤ 15%` / `≤ 5%` / `≥ 0,08% H` / `≥ 0,036% H` / `≤ 6%` | Passaporte: `5.260/6.000` (`-740`), LOD `1.192/1.200` (`-8`), `3–12° 5,01%` (`-0,99 pp`), relevo `0,275% H` (`-0,225%`), malha `10,50%` (`-4,5 pp`), peça `2,16%` (`-2,84 pp`), `sqrtA3 0,100%` (`+0,020%`), `larg3D 0,0452%` (`+0,0092%`) |

- **Teto do Mini-mundo (+ Objeto-símbolo):** **`≤ 20.000` tris** e **`≤ 25` chamadas de desenho** (TraceFarm: `6.972` tris / `21` chamadas no Quarto; `11.040` tris / `21` chamadas reais na aproximação).
- **Contagem de chamadas:** `geometry.groups` com array de materiais conta `groups.length` chamadas; `InstancedMesh` conta como `1` chamada.
- **Degenerados:** `0` tolerados (área `≤ 1e-10` ou aresta `≤ 1e-7` reprovam).

## 4. Contrato da peça, ordem segura e como rodar o gate

Todo módulo de peça ESM exporta:
- `ficha`: `{ id, nome, tipo, categoria: 'natureza' | 'fabricado', fechada, alturaH, fraseMinima, decisaoManual, familiasCor, apoio?, minYEsperadoFracaoH?, excecoesLuminosidade?, excecoesCor?, excecoesGeometria?, excecoesTransparencia?, excecoesMaterial?, malhaTipografica? }`
  - `familiasCor`: lista obrigatória (sem duplicatas) das famílias de `paleta.familias` usadas de fato na peça, com a dominante por área em `familiasCor[0]` (não declarada `≤ 2%` da área; declarada usada `≥ 0,1%`)
  - `apoio` / `minYEsperadoFracaoH`: padrão `'chao'` (`-0,50% H ≤ minY ≤ +0,50% H`); `'flutuante'` só é permitido em `objeto-simbolo` com `minYEsperadoFracaoH` conferido em `±1,00% H` (ex.: Passaporte `-0,17`)
  - `excecoesLuminosidade`: `[{ hex, motivo: 'fresta' | 'tela' | 'nucleo-luz' | 'parede-caiada' }]`
  - `excecoesCor`: `[{ hex, familia, motivo: 'fenda-escura' }]`
  - `excecoesGeometria`: `['organico-esculpido']` (somente `natureza` em `arvore`/`tronco`/`copa-g`/`copa-p`)
  - `excecoesMaterial`: `['texto-vetorial' | 'tela-pixel']`
  - `malhaTipografica`: nome exato da malha com relevo tipográfico (obrigatório quando `placa` ou `objeto-simbolo` usar `texto-vetorial`)
- `paleta`: `{ familias: [{ nome, degraus: [claro, medio, escuro] }], acento?, luz?, escopo? }`
- `semente` (opcional; padrão `ficha.id`)
- `criarPeca(semente)`: função pura que retorna `THREE.Object3D` com geometria e material físicos (`MeshStandardMaterial`, `flatShading: true` ou normais planas em natureza).
- `criarPecaSimplificada(semente)`: obrigatória em `objeto-simbolo` com `texto-vetorial` e em `placa` com `texto-vetorial` acima de `1.200` tris; quando presente, passa pelo **mesmo gate** da completa (paleta, material, chanfro, topologia) + caixa `≤ 3%` + cores dominantes.

**Ordem segura de geração:**
1. Criar PRNG local por peça (`criarPrng(semente)`, semente = `obra/peça/índice`). Nunca usar `Math.random()` nem `THREE.MathUtils.seededRandom()`.
2. Apagar `uv` e `normal` → garantir malha indexada/soldada (`mergeVertices`, tol `1e-4`) → aplicar deslocamentos e decisões manuais **antes** de separar vértices.
3. Chamar `toNonIndexed()` → aplicar atributo `color` igual nos 3 vértices de cada triângulo, por grupos de 2–4 faces vizinhas (`vertexColors: true`). Em `InstancedMesh`, guardar variação relativa no vértice e cor da família na instância.
4. Reunir por material (`mergeGeometries`) para conter chamadas de desenho.

**Rodar o gate (Node puro, sem navegador):**
```sh
node tools/low-poly/gate.mjs <caminho-do-modulo.mjs> [--saida <pasta>]
node --test tools/low-poly/test/*.test.mjs
```

## 5. Erros proibidos (não entregar peça assim)

1. Triangular tudo com a mesma densidade (razão `< 2,5×` em natureza com `≥ 24` facetas reprova).
2. Ruído de cor sorteado por triângulo isolado ou gradiente dentro do triângulo.
3. Facetar objeto fabricado ou deixar quinas retas sem chanfro (`0,50–0,80% H`), ou suavizar natureza.
4. Primitiva crua sem decisão manual ou faces/cascas invertidas.
5. Clichê de banco pronto (pinheiro de 3 cones, pedra cinza genérica, casinha de telhado vermelho).
6. Paleta genérica, material sem luz (`MeshBasicMaterial`), plástico/metal brilhante (`roughness < 0,45`, `metalness > 0,20`) ou sombra em cinza neutro sem matiz.
7. Contorno (`Line*`), textura fotográfica (`.map`), bloom ou pós-processamento para "salvar" a forma.
8. Espalhamento uniforme, tudo na mesma escala ou ilha flutuante fora da base da Vitrine.
9. Densidade de triângulos discrepante (`> 2×` entre peças vizinhas, salvo texto vetorial).
10. Objeto que só ilustra o tema em vez da ação do projeto; animação genérica de flutuar e girar.
11. Repetir a mesma receita geométrica nas 4 Obras.

## 6. Lista de conferência visual obrigatória do crítico (o que o gate NÃO julga)

O gate automático existe para barrar erros honestos de modelagem sem travar peças boas. Ele **não substitui o olho do crítico** e não tenta bloquear por código todo truque deliberado. Toda peça aprovada pelo gate **só passa de etapa** depois que o crítico responder **"sim"** a estas 9 perguntas nas capturas indicadas:

| # | Pergunta obrigatória do crítico | Ataques da R2 / riscos cobertos aqui (fora do código) | Captura que responde |
|---|---|---|---|
| 1 | **Silhueta reconhecível:** em preto chapado e sem legenda, 4 de 5 pessoas identificam o assunto à primeira vista? | Forma genérica ou clichê de banco pronto | `silhueta-quarto-desktop-{frente,tres-quartos,lateral}.png` e `aproximacao` |
| 2 | **Escultura orgânica real (não tubo simétrico):** em peças de natureza, tronco, galhos e copas parecem papel dobrado autoral — e não tubos simétricos com mediana > 25° ou gomos cilíndricos fatiados abaixo de 24 facetas? | Tubo liso `24+` facetas com mediana `32–34°` (`fake-r2-06c`, `fake-r2-06d`); tronco fatiado em `23` facetas dentro de `≤ 10%` da área (`fake-r2-05a`, `fake-r2-05b`) | 3/4 e 8 azimutes em `cinza` (argila única) |
| 3 | **Texto de verdade (não adorno fingindo texto):** em `placa` ou `objeto-símbolo` com `texto-vetorial`, o relevo forma letras ou marca legíveis — e não barras/pinos decorativos fingindo texto para pegar teto maior de triângulos ou folga de faceta? | Adorno grande sem letras (`fake-r2-03b`); peça sem texto com 2 pinos roubando teto de `6.000` tris (`fake-r2-04`) | `aproximacao` frontal em `cor` e `cinza` |
| 4 | **Luz concentrada em fonte real (não confete espalhado):** a cor `paleta.luz` / `nucleo-luz` (até 5%) está concentrada em janela, farol ou marca luminosa real — e não pulverizada em pontinhos isolados pela peça? | Confete de luz em `4,8%` espalhado em 16 pontos isolados (`fake-r2-09a`) | `aproximacao` frente e 3/4 em `cor` |
| 5 | **Fenda escura coerente com o material (não retalho artificial):** toda `fenda-escura` nasce de um encaixe ou abertura real daquela parte da peça — e não de um retalho artificial de ~5,5% de outra família enxertado só para liberar a cor? | Retalho de `terra` em `5,5%` de uma peça `agua` para justificar fenda (`fake-r2-08`) | `aproximacao` 3/4 em `cor` no detalhe da cavidade |
| 6 | **Variação de cor limpa (sem dobra falsa):** os grupos de 2–4 faces parecem planos pintados coerentes — e não faces planas dobradas em ~12,7° só para escapar da regra de faceta coplanar? | Quadrado dobrado em `12,7°` com 2 cores para burlar fusão coplanar (`fake-r2-02b`) | `aproximacao` 3/4 em `cor` e `cinza` |
| 7 | **Sem filetes piscando nem serrilhado no celular:** sob a luz real sem pós-processamento, não há agulhas/filetes estreitos (~0,11% H profundos) serrilhando ou sumindo em 390 px? | Agulha `0,11% × 2% H` com profundidade `1,5% H` (`fake-r2-01b`) | `aproximacao` em `desktop` 1440×900 e `celular` 390 px (sem pós) |
| 8 | **Contraste na sombra e acento no foco:** faces vizinhas se separam na sombra sem contorno (Regra 10) e a cor de acento da Obra concentra-se perto do foco (`≤ 10%` da cena ativa, Regra 12)? | Faces colando na sombra; excesso de cor de acento fora do foco | `aproximacao` na Vitrine real em `cor` e modo `id` |
| 9 | **Originalidade e coerência da versão de longe:** a peça expressa a ação do projeto sem repetir receita de outra Obra (Regras 19–20) e sua versão simplificada (`criarPecaSimplificada`) lê como o mesmo objeto visto do Quarto? | Receita repetida entre Obras; simplificação que perde o traço principal do objeto | `quarto` em `cor` + `aproximacao` lado a lado |
| 10 | **Família de cor coerente com o assunto e apoio no chão:** a peça está pintada com as cores certas para o que ela representa (e não trocada por outra família da paleta, como colmeia em azul-água `erro-01b`) e repousa na linha do chão `y = 0` (salvo peça-símbolo flutuante declarada)? | Peça pintada com família trocada da mesma paleta (`erro-01b`); base flutuando (`erro-06`) | `aproximacao` frente e 3/4 em `cor` com linha `y = 0` |

## 7. Fluxo de aprovação

1. **Cinza antes de cor:** modelar volumes e validar forma/silhueta em material cinza único com a luz final antes de aplicar paleta.
2. **Protótipo em Three.js:** montar volumes na Vitrine e passar pelo gate automático (`0` FAIL).
3. **Conferência visual do crítico:** checar as 9 perguntas da seção 6 nas capturas oficiais (cor, cinza, silhueta, quarto e celular).
4. **Dono aprova:** revisão visual do dono (com alvo no estudo conceitual + este guia) antes de fechar.
5. **Código e SVG finais:** implementar a peça final em código (Blender só como exceção, ADR 0002), rodar o gate v1 + conferência visual e aprovar antes do merge.
