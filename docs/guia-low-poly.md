# Guia de estilo low-poly — WhiteRoom (v1 — proposta para aprovação do dono)

> **Versão 1 (proposta calibrada em A5 — aguardando aprovação do dono para valer).** Limites centralizados em [`tools/low-poly/limites.mjs`](../tools/low-poly/limites.mjs), calibrados sobre as cinco peças aprovadas da TraceFarm (**Ipê-amarelo, Colmeia, Pedra R5, Casa do Mel e Passaporte**, crítica 8,8/10 em [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](gauntlet/a4/juntas/rodada-3/critica.md)). Nenhuma regra geral foi afrouxada: cada ajuste é uma **exceção estreita, nomeada e com limite próprio** onde o v0 reprovava peça aprovada por limitação do guia. Termos seguem [`GLOSSARY.md`](../GLOSSARY.md).

**Unidade de escala (`H`).** `H` = altura interna do vidro da Vitrine (`1,05 m` na TraceFarm). Na câmera de aproximação, meta de `H ≈ 750 px` CSS (desktop 1080 px de altura, quadro `825×750`) e `H ≈ 310 px` (celular 390 px de largura, quadro `341×310`, vidro `1,1×` mais largo que alto).

## 1. Direção aprovada pelo dono

- **Corrente:** facetado de escultura, papel dobrado e miniatura de museu.
- **Natureza vs. fabricado:** natureza é facetada (`flatShading: true` ou normais planas por face); objeto fabricado é liso com **1 chanfro fino de `0,50–0,80% H`** (conflito v0 `0,3–0,8%` vs Regra 6 fechado em A5 e checado automaticamente em `gate.mjs`). Lei das quatro Obras.
- **Texto e marca reais nas peças** (ex.: capa do passaporte): permitidos como **geometria vetorial extrudada ou plano vetorial** em `objeto-simbolo` com `excecoesMaterial: ['texto-vetorial']` e `malhaTipografica`, sempre exportando `criarPecaSimplificada(semente)` com LOD simplificado `≤ 1.200` tris cobrado diretamente pelo `gate.mjs`.
- **Pós-processamento:** proibido na aprovação de forma e cor; depois, no máximo um brilho leve à noite, se o celular aguentar.
- **Escuros:** `#0f1012` apaga as facetas (varia só `0,013` em L a 42°). Modelar a partir de grafite claro (`L ≥ 0,28`, perto de `#2a2c31`); exceções de luminosidade (`fresta`, `tela`, `nucleo-luz`, `parede-caiada`) são travadas por tipo, faixa de `L` e área máxima.
- **Cor dominante de cada Mini-mundo** (a marca original continua intacta na Exposição):
  - **TraceFarm:** oliva e mel.
  - **Clipes:** grafite clareado com laranja.
  - **PDE Solver Studio:** índigo, com mapa de calor na superfície.
  - **SETAC² 2026:** teal (`#008080`) e cinza (`#c0c0c0`), com o amarelo (`#f5c802`) só na marca.

### Em aberto (não assumir sem o dono)
- Hex oficial do índigo (PDE).
- Método numérico e equação real da peça do PDE.
- Teto final de chamadas de desenho no celular (medir em P4 com `renderer.info`; hoje a Vitrine TraceFarm opera em `21` chamadas reais com `geometry.groups`, abaixo de `25`).

## 2. Regras (v1 — decisão regra a regra frente ao v0)

| # | Regra | v0 → v1 (decisão) | Número v1 | Prova nas 5 peças e risco | Quem verifica |
|---|---|---|---|---|---|
| 1 | **Sem contorno, textura, gradiente ou transparência não declarada** (exceções: `texto-vetorial` e `tela-pixel`) | **Manter** | `0` `Line*`, `0` `.map`/texturas, `0` gradiente por vértice, `0` `transmission` | 5/5 com `0` violações (Passaporte usa texto vetorial em malha, sem `onBeforeCompile`). Risco se afrouxar: perder leitura low-poly | Gate automático + revisão de código |
| 2 | **Silhueta** legível em preto na câmera do Quarto | **Manter** | 4 de 5 pessoas descrevem o assunto | 5/5 legíveis em 12 PNGs + 8 azimutes (`IoU` Ipê `0,920`, Pedra `0,935`). Risco: forma genérica | Gate gera PNGs + captura + pessoa |
| 3 | **Natureza facetada; fabricado liso com 1 chanfro** | **Fechar conflito (apertar `0,3–0,8%` → `0,5–0,8% H`) + checagem automática** | Natureza: `flatShading` ou normais planas (`< 3°`); fabricado fechado: **`≥ 4` faixas chanfradas** em **`0,50–0,80% H`** (ligando faces a `70–115°` com ângulos `30–60°`) | Casa `16` faixas (`med 0,54% H`), Colmeia `16` faixas (`med 0,53% H`), Passaporte `30` faixas (`0,49–0,71% H`); caixa sem chanfro, `0,20% H` e `1,50% H` reprovam no gate. Risco: `< 0,5%` vira serrilhado sub-pixel | Gate automático (`sombreamento-natureza` e `chanfro-fabricado`) + revisão |
| 4 | **Ângulos e orientação entre facetas vizinhas** (coplanares `< 3°` fundem em 1 faceta) | **Mudar (2 exceções estreitas; regra geral mantida)** | Geral: **`≤ 5%`** em `3°–12°`; mediana **`20–45°`** em natureza; `0` fendas em fechada; `0` winding inconsistente; `0` cascas invertidas.<br>• Exceção **`organico-esculpido`** (`excecoesGeometria`, só `natureza` em `arvore`/`tronco`/`copa-g`/`copa-p`): **`≤ 20%`** em `3°–12°` **e** mediana **`25–45°`** no total, por **`THREE.Mesh`** e por **casca conexa `≥ 24` facetas**, com soma das cascas `< 24` facetas **`≤ 10%`** da área.<br>• Exceção **`objeto-simbolo` + `texto-vetorial`**: **`≤ 6%`** em `3°–12°` | Pedra `4,88%` / med `42,6°` (PASS no geral; R3 `5351062` med `58,0°` → FAIL); Colmeia `0%`; Casa `0%`; **Ipê `17,69%` / `37,34°`** (cascas `≥ 24` em `15,0–16,5%` / `32,9–39,4°`; cascas `< 24` = `8,65% ≤ 10%`); **Passaporte `5,01% ≤ 6%`**. Risco: tronco cilíndrico escondido sob copa — bloqueado pela medição por sub-malha/casca e teto `10%` | Gate automático |
| 5 | **Três tamanhos de faceta** (método abaixo) | **Manter** | Alvo `60/30/10%` (banda `40–80 / 10–50 / 2–30%`, **AVISO** informativo); razão maior/menor `< 2,5×` é **FAIL** em `natureza` com `≥ 24` facetas | Ipê `59,9/29,1/11,0%` (`149×`), Pedra `56,6/35,8/7,6%` (`106×`), Colmeia `62,9/13,6/23,6%` (`1.350×`), Casa `75,8/11,5/12,7%` (`2.362×`), Passaporte `97,8/0,6/1,6%` (AVISO). Risco: `densidade-uniforme` segue FAIL | Gate automático |
| 6 | **Tamanho mínimo de detalhe** (caixa projetada + geometria 3D por faceta) | **Mudar (3 condições no geral + exceção tipográfica geométrica)** | Sub-malha **`≥ 0,50% H`**. Geral por faceta (3 condições juntas): `max(w,h)` 2D frontal **`≥ 0,50% H`**, `sqrt(area3D)` **`≥ 0,28% H`** e largura mínima 3D no plano da faceta **`≥ 0,10% H`**.<br>• Exceção **`objeto-simbolo` + `texto-vetorial`**: só nas cascas separadas dentro de `ficha.malhaTipografica` que caem inteiras no contorno convexo da placa-base com relevo **`≤ 0,50% H`**, somando **`≤ 15%`** da malha e **`≤ 5%`** da peça: `sqrt(area3D)` **`≥ 0,08% H`** e largura 3D **`≥ 0,036% H`** (80% da menor real). Placa, corpo e demais cascas levam a regra geral | Calibrado nas 5 peças: Ipê `1,06 / 0,94 / 0,47% H`, Pedra `1,51 / 0,96 / 0,53% H`, Casa `0,61 / 0,57 / 0,16% H`, Colmeia `0,504 / 0,301 / 0,221% H`, Passaporte corpo `0,86 / 0,438 / 0,160% H` e grupo tipográfico (`87` cascas, `10,50%` malha, `2,16%` peça, relevo `0,275% H`): `sqrtA3 = 0,100% H`, `minW3 = 0,0452% H`. Agulhas `0,03×2`, `0,05×3`, `0,08×6% H`, R1 `f5d1e51` e R2 `d2accf6` reprovam | Gate automático + revisão |
| 7 | **Paleta do Mini-mundo** em arquivo único | **Manter** | `5–7` famílias × `3` degraus + `1` acento + `1` luz; `≤ 24` cores-base | TraceFarm: `6×3 + 2 = 20` cores (`≤ 24`), 5/5 PASS. Risco: explosão de paleta | Gate automático |
| 8 | **Degraus do mesmo material** (OKLCH) | **Manter** | `ΔL 0,06–0,12` (obrigatório) e `Δmatiz 6–20°` (claro → quente, escuro → frio); `C < 0,01` vira **AVISO** no `Δmatiz` | 5/5 PASS (12/12 pares da TraceFarm). Risco: rampas cinzentas sem vida | Gate automático |
| 9 | **Variação por face** (OKLCH) | **Mudar (bug `paleta.luz` + 2 exceções estreitas travadas; ruído por triângulo mantido)** | Geral: `ΔL ±0,02–0,035`, `ΔH ±4–8°`, `ΔC ±0,012`, por **grupos de 2–4 faces** (ilhas unitárias `≤ 35%`, `0` divisão em faceta coplanar).<br>• **`paleta.luz` (`nucleo-luz`):** cor exata (`ΔE ≤ 0,004`) com área **`≤ 5%`** da peça, contada **em qualquer `L`** (inclusive `L ≤ 0,94`).<br>• **`parede-caiada`:** hex exato válido na Regra 11.<br>• **`fenda-escura`** (`ficha.excecoesCor`): `L ≥ 0,28`, `ΔL ≤ 0,20`, **`ΔH ≤ 6°`**, `ΔC ≤ +0,01`, área **`≤ 2%`** da peça, família presente **`≥ 5%`** da peça **e** **`≥ 50%`** dos vértices da fenda tocando a família por aresta soldada ou proximidade 3D **`≤ 0,20% H`** | Pedra `ΔL=0,036, ΔH=7,8°, unit=12,5%` (PASS); **Casa e Passaporte** `#FFF4D2` (`2,50%` e `0,23% ≤ 5%`); **Casa** `#F2EEE4`; **Colmeia** `#4a2c1d` (`0,38% ≤ 2%`, `terra-corte` ocupa `34,81%`, `4/8 = 50,0%` vértices a `0,030% H`, `ΔL=0,172`, `ΔH=1,8° ≤ 6°`). Fenda de outra família ou por 1 vértice reprova | Gate automático |
| 10 | **Contraste entre faces vizinhas visíveis** | **Manter** | `ΔE OKLab ≥ 0,02` (claro) e `≥ 0,015` (sombra) em `90%` das arestas (AVISO no modelo Anexo A + verificação na cena real) | 5/5 em AVISO no Anexo A isolado (`claro 62,5–94,7%`, `sombra 60,8–88,9%`) e 5/5 separando sem contorno na Vitrine (`ΔE chão ≥ 0,121`). Risco: faces colarem na sombra | Gate (Anexo A = AVISO) + captura na cena real |
| 11 | **Luminosidade de material** (OKLCH) | **Mudar (faixa geral `0,28–0,94` mantida; exceções todas travadas)** | Geral: **`0,28 ≤ L ≤ 0,94`**.<br>• **`nucleo-luz`**: `≤ 5%` da área (contada em qualquer `L`).<br>• **`parede-caiada`**: só `fabricado`/`construcao-pequena`, **`L ≤ 0,955`** e **`0,005 ≤ C ≤ 0,025`**.<br>• **`tela`**: só `fabricado` em `maquina`/`objeto-simbolo`, **`0,08 ≤ L ≤ 0,96`**, área **`≤ 20%`**.<br>• **`fresta`**: só `fabricado` estrutural (`construcao-pequena`/`maquina`/`colmeia`/`objeto-simbolo`), só escuro **`L < 0,28`**, área **`≤ 3%`** | Ipê, Colmeia, Pedra `0,320–0,907`; Passaporte `#FFF4D2` (`0,23%`); **Casa `#F2EEE4` (`L = 0,9495, C = 0,0126`)**. Branco puro `#FFFFFF` (inclusive via `tela` ou `fresta` em `colmeia`) e `paleta.luz` em excesso com `L ≤ 0,94` reprovam | Gate automático |
| 12 | **Acento da Obra** perto do foco | **Manter** | `≤ 10%` (meta `5–10%` da área visual ativa; na Vitrine inteira com fundo, `1,19%` medido) | TraceFarm: `#FFE100` em `1,19%` do quadro (copa do Ipê, folha do Passaporte, marcos). Risco: excesso de amarelo | Captura + pessoa |
| 13 | **Luz do Mini-mundo** | **Manter** | `1` direcional (sombra dura PCF), `1` hemisférica, `≤ 3` locais sem sombra; sombra com matiz, `L ≥ 0,18` | Vitrine A3/A4 usa `1` direcional + `1` hemisférica + `1` pontual na janela. Risco: cena lavada ou escura | Revisão de código + captura |
| 14 | **Sem pós-processamento** na aprovação | **Manter** | Captura oficial sempre com pós desligado (`NoToneMapping`, `0` `EffectComposer`) | 5/5 e Vitrine sem pós-processamento nem `onBeforeCompile` em peças | Captura + pessoa |
| 15 | **Determinismo por semente fixa** | **Manter** | Buffers idênticos em 2 execuções e independentes da ordem; sem `seededRandom` global nem `Math.random` | 5/5 PASS; Vitrine `diff = 0 px` em 2 cargas (`sem-semente` continua FAIL) | Gate automático |
| 16 | **Movimento** | **Manter** | `≤ 3` simultâneos, ciclo `≥ 4 s`, pausa em `prefers-reduced-motion` | Passaporte: `1` movimento, ciclo `6,4 s`, pausa em `reduzido` | Captura + teste de cena |
| 17 | **Cinza antes de cor** | **Manter** | Aprovar forma em argila cinza única com a luz final antes de colorir | 5/5 validadas em `cinco-cinza.png` e 8 azimutes cinza (incluindo relevo `0,0022 H` do Passaporte) | Captura + pessoa |
| 18 | **Ficha com autoria** por peça-chave | **Manter** | `≥ 1` decisão manual explícita + frase mínima (`"peça = X + Y"`) | 5/5 PASS | Gate automático + pessoa |
| 19 | **Objeto-símbolo** | **Manter** | Descrito por 1 operação (dobrar, cortar, soltar), legível em 3 ângulos | Passaporte (`abrir`/`dobrar`), legível em 8 azimutes e 3 silhuetas | Gate gera PNGs + pessoa |
| 20 | **Originalidade** | **Manter** | Nada reconhecível de terceiros | 5/5 modeladas em código sobre pranchas próprias | Revisão + pessoa |

**Método da Regra 5 (60/30/10 e razão maior/menor):** soldam-se vértices (`1e-4`), fundem-se triângulos coplanares (`< 3°` no mesmo plano) em facetas e toma-se `a_ref = percentil 95` das áreas das facetas. Classifica-se **G** (`≥ 40%` de `a_ref`), **M** (`15–40%`) e **P** (`< 15%`), somando a área de cada classe (banda `40–80 / 10–50 / 2–30%`). A distribuição `60/30/10` permanece **AVISO** informativo (evita falsos erros em arquitetura e tipografia); `razão maior/menor < 2,5×` permanece **FAIL** em `natureza` com `≥ 24` facetas (`minFacetasParaReguaFirme`, Erro proibido nº 1).

## 3. Orçamento de triângulos e chamadas de desenho (v1)

| Peça (`ficha.tipo`) | Faixa v0 → v1 | Nota da calibração A5 |
|---|---|---|
| `pedra-p` / `pedra-g` | `8–20` / `24–60` (**mantido**) | Pedra R5: `20` tris (pequena) / `34` tris (grande), `1` chamada |
| `copa-p` / `copa-g` | `20–60` / `80–160` (**mantido**) | Partes isoladas mantidas |
| `tronco` (com galhos) | `40–120` (**mantido**) | Parte isolada mantida |
| **`arvore`** *(novo em v1)* | **`180–420`** | Peça composta inteira (tronco com raízes + copas); Ipê = `340` tris, `1` chamada |
| `tufo` / `flor` | `4–12` / `8–16` (**mantido**) | — |
| **`colmeia`** (ou objeto médio chanfrado) | `60–140` → **`60–280`** | `60–140` módulo simples; até `280` com chanfro `0,50–0,80% H` + cavidades + cavalete (Colmeia = `256` tris, `1` chamada, `InstancedMesh` ×5) |
| `construcao-pequena` | `300–900` (**mantido**) | Casa do Mel = `392` tris, `2` chamadas |
| `maquina` / `cabo` / `agua` / `fumaca` | `80–300` / `60–100` / `150–500` / `100–400` (**mantidos**) | — |
| `superficie-matematica` / `terreno` | `288–800` / `800–2.000` (**mantidos**) | — |
| `objeto-simbolo` (sem texto vetorial) | `150–1.200` (**mantido**) | Sem `texto-vetorial`, teto rígido de `1.200` tris |
| **`objeto-simbolo` + `texto-vetorial`** *(classe v1)* | **`150–6.000`** (completa) · **`≤ 1.200`** (LOD Quarto) · **`≤ 3` chamadas** | Passaporte: `5.260` tris completa, `1.192` tris simplificada (histerese 78/90 px), `3` chamadas (corpo + capa com 2 `geometry.groups`) |
| **Teto do Mini-mundo (+ Passaporte)** | **`≤ 20.000` tris; `≤ 25` chamadas** (**mantido**) | TraceFarm: `6.972` tris / `21` chamadas no Quarto; `11.040` tris / `21` chamadas reais na aproximação |

- **Contagem de chamadas:** `geometry.groups` com array de materiais conta `groups.length` chamadas (corrigido em `controlador.ts:contarGeometria` na A5: `21` chamadas reais, não `20`). `InstancedMesh` conta como `1` chamada.
- **Degenerados:** `0` tolerados (área `≤ 1e-10` ou aresta `≤ 1e-7` reprovam).
- **LOD:** no celular, mesma geometria das massas sem tufos/flores de textura (Regra 6); no Quarto, só massas e Objeto-símbolo em versão simplificada (`≤ 1.200` tris).

## 4. Contrato da peça, ordem segura e como rodar o gate

Todo módulo de peça ESM exporta:
- `ficha`: `{ id, nome, tipo, categoria: 'natureza' | 'fabricado', fechada, alturaH, fraseMinima, decisaoManual, excecoesLuminosidade?, excecoesCor?, excecoesGeometria?, excecoesTransparencia?, excecoesMaterial?, malhaTipografica? }`
  - `excecoesLuminosidade`: `[{ hex, motivo: 'fresta' | 'tela' | 'nucleo-luz' | 'parede-caiada' }]`
  - `excecoesCor`: `[{ hex, familia, motivo: 'fenda-escura' }]`
  - `excecoesGeometria`: `['organico-esculpido']` (somente `natureza` em `arvore`/`tronco`/`copa-g`/`copa-p`)
  - `excecoesMaterial`: `['texto-vetorial' | 'tela-pixel']`
  - `malhaTipografica`: nome exato da malha com relevo tipográfico (obrigatório quando `objeto-simbolo` + `texto-vetorial`)
- `paleta`: `{ familias: [{ nome, degraus: [claro, medio, escuro] }], acento?, luz?, escopo? }`
- `semente` (opcional; padrão `ficha.id`)
- `criarPeca(semente)`: função pura que retorna `THREE.Object3D` (`Mesh`, `Group` ou `InstancedMesh`) com geometria e material configurados (`flatShading: true` em natureza, ou normais iguais à normal da face).
- `criarPecaSimplificada(semente)`: obrigatória em `objeto-simbolo` com `excecoesMaterial: ['texto-vetorial']`, retornando a versão LOD do Quarto (`≤ 1.200` tris, `≤ 3` chamadas, `0` degenerados).

**Ordem segura de geração (evita fendas e estado global):**
1. Criar PRNG local por peça (`criarPrng(semente)`, semente = `obra/peça/índice`). Nunca usar `Math.random()` nem `THREE.MathUtils.seededRandom()`.
2. Apagar `uv` e `normal` → garantir malha indexada/soldada (`mergeVertices`, tol `1e-4`) → aplicar deslocamentos e decisões manuais **antes** de separar vértices.
3. Chamar `toNonIndexed()` → aplicar atributo `color` igual nos 3 vértices de cada triângulo, por grupos de 2–4 faces vizinhas (`vertexColors: true`). Em `InstancedMesh`, guardar variação relativa no vértice e cor da família na instância.
4. Reunir por material (`mergeGeometries`) para conter chamadas de desenho.

**Rodar o gate (Node puro, sem navegador):**
```sh
node tools/low-poly/gate.mjs <caminho-do-modulo.mjs> [--saida <pasta>]
node --test tools/low-poly/test/*.test.mjs
```
Gera `relatorio.json`, `relatorio.md` (com `PASS` / `FAIL` / `AVISO` / `HUMANO`) e 12 PNGs de silhueta em preto (`quarto` e `aproximacao` × `desktop` e `celular` × 3 ângulos). Retorna código `0` só quando há `0` `FAIL`.

## 5. Erros proibidos (não entregar peça assim)

1. Triangular tudo com a mesma densidade (esfera subdividida, grade uniforme — razão `< 2,5×` em natureza com `≥ 24` facetas reprova).
2. Ruído de cor sorteado por triângulo isolado ou gradiente dentro do triângulo.
3. Facetar objeto fabricado (liso + 1 chanfro fino de `0,50–0,80% H`, sem deslocamento aleatório) ou suavizar natureza (`flatShading: false` com normais suaves).
4. Primitiva crua sem decisão manual (cone, cubo, icosaedro sem corte/achatamento) ou faces/cascas invertidas.
5. Clichê de banco pronto (pinheiro de 3 cones, pedra cinza genérica, casinha de telhado vermelho).
6. Paleta genérica (verde/azul/marrom padrão) ou sombra em cinza neutro sem matiz na luz.
7. Contorno (`Line*`), textura fotográfica (`.map`), bloom ou pós-processamento para "salvar" a forma.
8. Espalhamento uniforme, tudo na mesma escala ou ilha flutuante fora da base da Vitrine.
9. Densidade de triângulos discrepante (`> 2×` entre peças vizinhas, salvo Objeto-símbolo com texto vetorial).
10. Objeto que só ilustra o tema em vez da ação do projeto; animação genérica de flutuar e girar.
11. Repetir a mesma receita geométrica nas 4 Obras.

## 6. Fluxo de aprovação

1. **Cinza antes de cor:** modelar volumes e validar forma/silhueta em material cinza único com a luz final antes de aplicar paleta.
2. **Protótipo em Three.js:** montar volumes e composição na Vitrine e passar pelo gate automático (`0` FAIL).
3. **Captura → Codex:** capturar o protótipo e gerar estudo estilizado, uma peça por vez (estudo interno; nunca vai para o site).
4. **Dono aprova:** revisão visual do dono (com alvo no estudo conceitual + este guia) antes de fechar.
5. **Código e SVG finais:** implementar a peça final em código (Blender só como exceção, ADR 0002), rodar o gate v1 e aprovar antes do merge.
