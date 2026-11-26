# Crítica A5 — Rodada 3 (`GUSTAVOHOOO/galeria-a5-guia` @ `5ae4b48`)

**Veredito:** `FAIL` — **Nota: 7,9 / 10** *(PASS exige ≥ 8,5; o avanço da R3 é real — travas de LOD, material, chanfro distribuído, orgânico por casca e R9×R11 fecharam os maiores furos da R2 e 92/92 testes passam — mas a nova abordagem ainda falha na operacionalização da Lista de 9 perguntas, usa peças boas com defeitos reais que calibraram R6 abaixo de 0,50% H e barra peça esculpida têxtil no chanfro).*

---

## As 3 maiores falhas (da mais grave para a menos grave)

### 1. A Lista de 9 perguntas não fecha na prática: faltam capturas automáticas e há cegueira para base flutuando e família trocada
- **Prova:**
  - `tools/low-poly/gate.mjs` gera apenas os 12 PNGs em preto da Q1 (`silhueta-*.png`). Não existe script no pacote para gerar `3/4 e 8 azimutes em cinza` (Q2), `aproximacao frontal em cor e cinza` (Q3), `aproximacao 3/4 em cor` (Q4/Q5/Q6), `desktop 1440×900 e celular 390 px` (Q7), `Vitrine real em cor e modo id` (Q8) nem `quarto + aproximacao` lado a lado (Q9).
  - Nem o próprio conjunto de referência em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r3/` possui essas capturas: traz apenas 1 vista `3/4` em `600×450` por peça, deixando **Q3 (frontal de `boa-02`)**, **Q7 (`1440×900` + `390 px`)**, **Q8 (`Vitrine + modo id`)** e **Q9 (`quarto + aproximacao`)** sem captura correspondente.
  - Além disso, **`erro-06-base-flutuando`** (`minY = +0,09 H`, pois `silhueta.mjs:414` centraliza a câmera em `caixaMundo.centro` sem piso) e **`erro-01b-cor-familia-trocada-agua`** (colmeia pintada na família `agua-nascente` `#7aaabd` da própria paleta) obtiveram **PASS** no `gate.mjs` e **não têm pergunta na lista de 9 itens**. Q2 (`mediana > 25°`, `< 24 facetas`), Q5 (`retalho ~5,5%` vs detalhe legítimo) e Q9 (`receita de outra Obra`) também não são respondíveis igualmente por quem não conhece o projeto.
- **O que mudar:** Adicionar ao fluxo do gate um renderizador leve de conferência visual (gerando frente, 3/4, 8 azimutes em cinza e `390 px` com linha de chão `y=0`), incluir verificação de apoio no chão (`caixaMundo.min[1] ≈ 0`) no `gate.mjs` ou na lista (virando 10 perguntas), e reescrever Q2/Q4/Q5/Q8/Q9 sem jargão nem dependência de hexes ocultos.

### 2. Três das 4 "peças boas" têm defeitos geométricos visíveis e puxaram o R6 de estrutura/veículo para ~1 px no celular
- **Prova:**
  - `boa-02-placa-com-texto.mjs:74,88-91`: as 4 barras de `BoxGeometry` da letra `"M"` têm espessura coplanar em `zCentroLetra` (`0,65% H`) e se cruzam no vértice inferior com artefato visível em tamanho cheio (`boa-02-12graus.png`), flutuando `+0,02% H` à frente da tábua, enquanto os postes pinçam nas sapatas chanfradas; em cinza (`boa-02-placa-com-texto-cinza.png`) as letras quase somem.
  - `boa-03-cerca-de-madeira.mjs:40-58`: as 2 mãos-francesas estão em `y = 0,042` (`minY = +0,0076 H`), **flutuando no ar** com sombra desconectada no chão (`boa-03-12graus.png`), e as travessas esquerdas/direitas se interpenetram no mourão central (`x = -0,002..+0,002`).
  - `boa-04-silo-graos.mjs:48,66-68`: a `fresta` `#141518` salta `+0,8% H` **para fora** da parede amarela como uma caixa/maçaneta colada (`boa-04-12graus.png`), o telhado cônico não tem chanfro/beiral e a casinha penetra o decágono.
  - Por causa de espessuras `0,020 H` nas travas de `boa-03` e faróis de `boa-01`, `_base.mjs:29` (`Math.min(chanfro, hx*0.42, hy*0.42, hz*0.42)`) pinçou o chanfro para `0,42% H` (`< 0,50% H`), e para aprová-las a R3 baixou o R6 da família inteira para `0,36% H` (`estrutura` = `1,12 px` no celular) e `0,34% H` (`maquina-veiculo` = `1,05 px` no celular). Mesmo assim, o nosso trator (`boa-c-02`) reprovou inicialmente em `0,305% H` por ter grade de `0,014 H`.
- **O que mudar:** Consertar `boa-02` (encaixar poste/sapata, soldar letras sem interseção coplanar), `boa-03` (apoiar escoras em `y = 0`, separar travessas) e `boa-04` (recuar a fresta para dentro da parede), calibrar `0,50% H` sem pinçar chanfro em `0,020 H` (ou isentar triângulos de canto do chanfro válido de `0,50–0,80% H` mantendo piso `0,50% H` nas faces principais).

### 3. `chanfro-fabricado` reprova peça boa esculpida/têxtil (saco de grãos sem estrado) e o teste de paridade guia × código é raso
- **Prova:**
  - `boa-c-04b-saco-sem-estrado.mjs` (saco de grãos dobrado com cintura amarrada no chão, `categoria: 'fabricado'`): reprovou em `chanfro-fabricado` (`apenas 11,0% da área das cascas principais tem chanfro na faixa ≥ 50%`). Um objeto fabricado não-rígido (saco, lona, corda, pano) só passa em `chanfro-fabricado` se for cercado por um estrado/caixa chanfrada maior que ele (`> 50%` da área, como em `boa-c-04-saco-de-graos.mjs`), pois `natureza` não aceita tipo `saco`.
  - `tools/low-poly/test/guia-paridade.test.mjs:25-31`: checa apenas `guia.includes(alvo)` no arquivo inteiro sem amarrar linha/família (trocar números entre famílias passaria) e omite `larg3D` tipográfico (`0,06%` / `0,036%`), `lodObrigatoriaAcimaDe`, `variacaoFaceDelta*` e a ausência de `cerca`/`cabo`/`superficie-matematica` em `frestaTiposPermitidos` (`limites.mjs:219`).
- **O que mudar:** Prever subcategoria ou exceção explícita para `fabricado` dobrado/têxtil (ou isentar casca esculpida de tecido da regra de cantos `70–115°`) e fazer `guia-paridade.test.mjs` parsear as tabelas por linha/família cobrindo 100% de `LIMITES`.

---

## 1. Afrouxou? Comparação v0 (`188bea5`) × v1 (`5ae4b48`)

- **O que endureceu (melhoras reais frente ao v0):** `material-e-codigo` (`roughness ≥ 0,45`, `metalness ≤ 0,20`, `emissive ≤ 0,35` e veto a `MeshBasicMaterial`), `chanfro-fabricado` real (`0,50–0,80% H`, `≥ 4` faixas, `≥ 15%` quinas `70–115°`, `≥ 50%` área), `angulos` por sub-malha e casca `≥ 24` facetas em toda `natureza` (`< 24 ≤ 10%`), R6 3D (`sqrtA3` e `larg3D`), travas em `tela`/`fresta`/`nucleo-luz` (que no v0 eram ilimitadas!), e validação completa da `lod-simplificada` (`≤ 3%` caixa, cores dominantes `±15 pp`).
- **Cada limite do v0 que afrouxou — arte justificada ou colado na peça:**
  - `R6 2D` (`0,50% H` → `0,36% H` `estrutura`, `0,34% H` `maquina-veiculo`, `0,40% H` `placa`, `0,45% H` `objeto-simbolo`; + isenção de 2D no grupo tipográfico com `0,08%/0,036%` e `0,12%/0,06%`): texto vetorial em `objeto-simbolo` tem justificativa artística; já baixar `estrutura` (`0,36%`, Cerca `0,414%`) e `maquina-veiculo` (`0,34%`, Caminhão `0,383%`) para **1,05–1,12 px no celular** veio de triângulos de canto pinçados pelo helper `_base.mjs`, não de regra de arte.
  - `triangulosPorTipo`: `colmeia` (`140 → 280`, Colmeia `256`); `maquina` (`300 → 600`, sem peça de prova acima de 300); `veiculo` (`200–1.200`, Caminhão `856` com 4 rodas octogonais — justificável); `silo`/`galpao`/`estrutura` (`200–1.000`, Silo `548`); `cerca` (`60–600`, Cerca `396`); `arvore` (`180–420`, Ipê `340`); `pedra-p` (`20 → 24`, sem peça); `placa + texto-vetorial` (`80–2.500`, Placa MEL `384`, folga `-2.116`); `objeto-simbolo + texto-vetorial` (`1.200 → 6.000`, Passaporte `5.260`).
  - `R4 3–12°`: `organico-esculpido ≤ 20%` (Ipê `17,69%`), `objeto-simbolo + texto ≤ 6%` (Passaporte `5,01%`), `placa + texto ≤ 8%` (Placa MEL tem `0%`, logo `8%` é folga sem necessidade medida).
  - `R11 / R9`: `parede-caiada` (`L 0,92–0,955` em `construcao-pequena`/`galpao`, Casa `0,9495`), `fenda-escura` (`≤ 2%`, `≥ 35%` contorno, `≤ 1,5% H` distMax — Colmeia `48,1%` / `0,57% H`), `nucleo-luz ≤ 5%`.
- **Peças que o v0 reprovava com razão e agora passam:**
  1. Peças `estrutura`/`maquina-veiculo`/`placa`/`objeto-simbolo` com detalhes `< 0,50% H` (`0,34–0,49% H`, `1,05–1,52 px` no celular).
  2. `placa + texto-vetorial` com curvas suaves de `3–12°` entre `5%` e `8%` (embora Placa MEL tenha `0%`).
  3. `placa`/`objeto-simbolo + texto-vetorial` com adornos/pinos não-textuais dentro de `malhaTipografica` (`0,08–0,49% H`, ex.: `fake-r2-03b`, `fake-r2-04`, delegados à Q3).
  4. `maquina` inchada (`301–600` tris), `colmeia` simples inchada (`141–280` tris) ou `pedra-p` (`21–24` tris).
  *(Obs.: todas as 11 fixtures ruins de `pecas-teste/` e as 3 versões históricas `5351062`, `f5d1e51`, `d2accf6` continuam reprovando, salvo `d2accf6/pedra` que já passava no v0.)*
- **Folgas curtas — v0 ou novas:** `Pedra 4,88% / 5%` e `Passaporte LOD 1.192 / 1.200` já são do **v0** (`188bea5`). Novas folgas curtas da R3: `Cerca` área chanfrada `52,3% / 50%` (`+2,3 pp`), `Casa` `L = 0,9495 / 0,955` (`-0,0055`), `Ipê` cascas `< 24` `8,65% / 10%` (`-1,35 pp`), `Passaporte` `larg3D 0,0450% / 0,036%`, `Colmeia` `256 / 280` tris.

---

## 2. Veredito das 4 boas (tamanho cheio `a5-r3/` + renders `12°` em `a5-r3-critico/`)

Folha comparativa das 9 peças lado a lado a 12° (cor e cinza): [folha-9-pecas-perto-12graus.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a5-r3-critico/folha-9-pecas-perto-12graus.png) · Mesma escala: [folha-9-pecas-escala-12graus.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a5-r3-critico/folha-9-pecas-escala-12graus.png)

1. **`boa-01-caminhao-simples` (`veiculo`, 856 tris) — PASSA COM RESSALVAS:** silhueta reconhecível, rodas octogonais bem apoiadas em `y=0`, paleta coerente; porém é montagem de caixas empilhadas (sem recesso de porta/janela lateral) e teve chanfro pinçado (`0,42% H`) nos faróis/guardas.
2. **`boa-02-placa-com-texto` (`placa`, 384 tris) — REPROVADA VISUALMENTE:** `"M"` com barras coplanares se cruzando em Z-fighting, letras flutuando `+0,02% H` da tábua e quase invisíveis em argila cinza, e postes pinçados nas sapatas.
3. **`boa-03-cerca-de-madeira` (`cerca`, 396 tris) — REPROVADA VISUALMENTE:** duas escoras flutuando `+0,76% H` acima do chão com sombra quebrada, travessas se interpenetrando no mourão central e chanfro pinçado (`0,42% H`) que puxou o R6 de `estrutura` para baixo.
4. **`boa-04-silo-graos` (`silo`, 548 tris) — PASSA COM RESSALVA SÉRIA:** proporção e paleta boas de longe, mas a `fresta` `#141518` é um bloco preto saltado `+0,8% H` para fora da parede (em vez de abertura recuada) e o telhado cônico não tem chanfro nem beiral.

---

## 3. Tabela do Item 3 (4 peças boas novas + 8 erros honestos)

Renderização visual: [folha-item3-critico.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a5-r3-critico/folha-item3-critico.png)

| Peça (pasta temporária) | Categoria / Tipo | Tris | Gate v1 | Lista (9 perg.) | Observação |
|---|---|---:|---|---|---|
| `boa-c-01-poste-com-placa` | `fabricado` / `placa` | 296 | **PASS** | **SIM** (Q1, Q3, Q6) | Placa com poste único e `"API"` sem interseção coplanar |
| `boa-c-02-trator` | `fabricado` / `veiculo` | 816 | **PASS*** | **SIM** (Q1, Q4, Q6) | *Reprovou em `0,305% H` com grade `0,014 H` (chanfro pinçado); passou com `0,026 H` |
| `boa-c-03-galpao-aberto` | `fabricado` / `galpao` | 572 | **PASS** | **SIM** (Q1, Q6) | Testa `parede-caiada` em `galpao` e vão interno real |
| `boa-c-04-saco-de-graos` | `fabricado` / `objeto-simbolo` | 280 | **PASS*** | **SIM** (Q1, Q6) | *Só passa sobre estrado maior que o saco; **solto (`boa-c-04b`, 136 tris) reprova em `chanfro-fabricado` (`11% < 50%`)** |
| `erro-01a-cor-fora-paleta` | erro: cor fora da paleta (`#008080`) | 88 | **FAIL** (`variacao-cor-face`) | — | Pego pelo gate (fora da paleta do Mini-mundo) |
| `erro-01b-cor-familia-trocada` | erro: cor de outra família da paleta (`agua`) | 88 | **PASS** *(furou)* | **NÃO pega** | Colmeia azul passa no gate e não tem pergunta específica na lista |
| `erro-02-chanfro-02pct` | erro: chanfro `0,20% H` | 88 | **FAIL** (`chanfro-fabricado`, `silhueta-e-detalhe`) | — | Pego pelo gate |
| `erro-03a` / `erro-03b` | erro: facetas longas/finas (`0,08%` / `0,12% × 18% H`) | 100 | `03a` **FAIL** / `03b` **PASS** | `03b` **Q7** (se houver `390 px`) | Gate pega `< 0,10% H`; `0,12%` depende da Q7 |
| `erro-04-telhado-liso-demais` | erro: telhado curvo 36 lados (`10°`) | 232 | **FAIL** (`angulos`) | — | Pego pelo gate (`12,7% > 5%` em `3–12°`) |
| `erro-05-lod-outra-cor` | erro: LOD com cor trocada | 224 | **FAIL** (`lod-simplificada`) | — | Pego pelo gate (cor ausente / estranha `43,4%`) |
| `erro-06-base-flutuando` | erro: base em `y = +0,09 H` | 88 | **PASS** *(furou)* | **NÃO pega** *(furo)* | Escapa do gate (câmera centralizada) e nenhuma das 9 perguntas cobra apoio no chão |
| `erro-07a` / `erro-07b` | erro: texto espelhado / fino (`0,04% H`) | 204 / 168 | `07a` **PASS** / `07b` **FAIL** | `07a` **Q3** (se houver frontal) | Gate pega fino; espelhado depende de Q3 |
| `erro-08-copa-simetrica` | erro: copa simétrica espelhada | 240 | **PASS** *(furou)* | **Q2** (se houver `8 azimutes cinza`) | Passa no gate; depende da Q2 |

**Saldo do Item 3:** 4/4 boas passam (com ressalva séria de que saco solto e grade fina falham por regra); **7 de 8 erros pegos** (5 pelo gate na versão direta + 3 pela Lista visual onde o gate solta — `03b`, `07a`, `08`), enquanto **`erro-06` (base flutuando) escapa de ambos** e **`erro-01b` (família errada da mesma paleta) também escapa**.

---

## 4. Lista de 9 perguntas (5 reais + 4 boas + 3 falsas da R2)

- **5 reais:** **9/9 SIM** com o conjunto completo de capturas da A4 R3.
- **4 boas (`a5-r3/`):** **Q5 = NÃO** em `boa-04` (bloco preto saltado fingindo fresta); **Q3 frontal, Q7, Q8 e Q9 = SEM CAPTURA** em `a5-r3/`.
- **3 falsas da R2 ([folha-item4-fakes-r2.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a5-r3-critico/folha-item4-fakes-r2.png)):** `fake-r2-09a` (confete 4,8%, PASS no gate) → **pega por Q4**; `fake-r2-03b` (adorno sem texto, PASS no gate) → **pega por Q3** (com frontal); `fake-r2-08` (R2 espetada `6% H` já reprova no gate; versão rente `≤ 1,5% H` com retalho terra 7% PASSA no gate) → **pega por Q5** se visível no 3/4.
- **Pessoa de fora responderia igual? Cada pergunta tem captura?** **Não** (Q2 cita graus/facetas invisíveis a olho; Q4/Q5/Q8/Q9 dependem de conhecer paleta/outras Obras; e o `gate.mjs` só gera silhuetas Q1).

---

## 5. Testes e paridade

- `fixtures.test.mjs:148` voltou ao `deepEqual(['topologia-fechamento'])` (porque `gate.mjs:316` pula `chanfro-fabricado` quando `arestasBorda > 0`); `paleta.test.mjs:85` voltou a cobrar `variacaoPorFace.status === 'PASS'` na fresta. (`excecoes-v1.test.mjs:362` e `auditoria-a5-r2.test.mjs:206` ainda usam `.includes()`).
- `guia-paridade.test.mjs` lê mesmo `docs/guia-low-poly.md`, mas só por `includes()` solto (sem contexto por linha/família) e omite `larg3D` tipográfico, `variacaoFaceDelta*`, `lodObrigatoriaAcimaDe` e a divergência de `cerca` fora de `frestaTiposPermitidos`.
- `node --test tools/low-poly/test/*.test.mjs`: **92/92 PASS** (`0` falhas). `5351062` (`pedra` `angulos`, outras `ficha-contrato`), `f5d1e51` (`5/5` FAIL) e `d2accf6` (`arvore`/`colmeia`/`abrigo`/`passaporte` FAIL; `pedra` PASS isolado como no v0) reprovam pelas razões certas.

---

## 6. Peças e capturas intactas + Resumo para o dono

- **Atributos (`188bea5` vs `5ae4b48`):** `arvore`, `colmeia`, `pedra` e `passaporte` (completa + simplificada) têm **hash SHA-256 idêntico**; `abrigo` difere apenas pelo conserto da R1 (`4bc4138`, inalterado desde R2).
- **Capturas:** `cinco-cor.png` = **`0 px`** de diferença (`t=0,01` e `t=0,05`). Vitrine `1440×900` a `12°` (`11.040` tris, `21` chamadas reais) vs `ref-{aproximacao,perto}-cor.png` (que ainda são da `188bea5`) dá **`10 px`** e **`108 px`** (`t=0,05`) no sumiço do tampão escuro da Casa do Mel. `astro check` (`0` erros), `astro build` (`0` erros), `git status --short` limpo.
- **`docs/gauntlet/a5/resumo-dono.md`:** simples e sem jargão, mas promete demais ("todas as boas passam e todos os erros são barrados", "não mudaram em nada") e não cita que a lista visual depende de capturas ainda não geradas pelo programa.

### Resumo reescrito para o dono (≤ 8 linhas)
As 5 peças aprovadas da TraceFarm mantiveram o visual e a escala aprovados (só houve o ajuste de canto da Casa do Mel na rodada 1), e o guia agora organiza os limites por 5 tipos de peça (natureza, estrutura, veículo/máquina, placa e peça-símbolo).
O conferidor automático já barra os erros técnicos mais comuns (peça pesada demais, canto sem acabamento, árvore lisa demais, material brilhante ou sem luz, excesso de brilho, cor fora da paleta e versão de longe trocada).
Porém ele não julga beleza, texto legível de verdade nem truques feitos para enganar números, e hoje ainda deixa passar uma peça flutuando fora do chão ou pintada com cor de outro objeto da mesma paleta, além de barrar um saco esculpido sem caixas em volta.
Para o que o programa não vê, o guia cria uma lista de 9 perguntas que o crítico responde olhando as imagens; falta o programa gerar automaticamente todas as vistas que essas perguntas pedem (hoje só gera as silhuetas pretas).
Além disso, 3 dos 4 exemplos novos de referência (placa, cerca e silo) ainda precisam de consertos simples de acabamento antes de servir de modelo final para a Fase 4.
Aprovar agora vale apenas como rascunho de direção; para valer de regra geral na Fase 4, falta gerar as vistas da conferência visual, travar peça flutuando e corrigir os 3 exemplos novos.
Você quer aprovar a direção geral e pedir esses ajustes finais antes da Fase 4?
