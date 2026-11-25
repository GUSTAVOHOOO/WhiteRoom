# Crítica A4 Juntas — Rodada 2 (`GUSTAVOHOOO/galeria-a4-juntas`, `d2accf6`)

## Veredito Geral: **FAIL — Nota 7,8 / 10**

*(Subida clara frente à Rodada 1 `f5d1e51` de `6,5/10`: os problemas estruturais e de engenharia foram resolvidos e o gate unificado fecha **24/24** verificações fora do `gate.mjs` v0, mas ainda há defeitos visuais perceptíveis de primeira pelo dono na Pedra R4, na fresta da Casa do Mel a 90°/180° e no texto apagado do Passaporte — abaixo do corte **8,5 + zero apontamento imediato** exigido para PASS.)*

---

## Resumo Executivo das 3 Maiores Falhas (pior primeiro)

### 1. Pedra R4 (`pedra.ts`, `b9be27f`): 8 azimutes desconexos, corte claro demais frente ao Estudo B e cintura/ombro enfraquecidos
- **Medida:**
  - Nos renders 768×768 sem compressão em ângulo de estudo: Estudo B aprovado tem `L=[p05=0,619, med=0,770, p95=0,865, p99=0,868]`, enquanto a Peça Final A4 R2 estoura nos extremos: `L=[p05=0,518, med=0,824, p95=0,926, p99=0,926]` (**+0,058 OKLab L** mais clara nas faces iluminadas e **-0,101 L** mais escura na base).
  - Na Vitrine (`a4-juntas-rodada.mjs 2`), `pedra` atinge `pecaL = 0,936` (quase colada à parede caiada da Casa `0,954`), com o maior salto entre planos das 5 peças: `ΔL sol→lado = 0,154` e `ΔL lado→sombra = 0,151` (mais que o dobro da Casa `0,066 / 0,085` e quase o dobro sol→lado da Colmeia `0,081`).
  - Nos 8 azimutes, `0°/45°` mostram o corte creme claro (`0,926`), enquanto `135°/180°/225°` ficam 100% cinza-chumbo escuro (`~0,52`) sem nenhuma faceta clara, e na silhueta frontal a cintura escura esquerda afinou e o canto direito ficou mais chanfrado que o Estudo B (resíduos admitidos pelo construtor).
- **Imagens:**
  - `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r2/folha-pedra.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/azimutes-full-pedra-cor.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/vitrine-1440-perto-cor.png` (`pedra-grande-1` clara perto da água × `pedra-grande-2` escura atrás da escada)
- **O que mudar (`src/scripts/prototipo-a3/pecas/pedra.ts`):**
  1. Remover ou zerar o boost `+0,022 L` em `tabelaGrupos` sobre o grupo `0` (`corte`) para o creme voltar a `L ≈ 0,85–0,87` (igual ao Estudo B e abaixo da parede caiada da Casa), e distribuir ao menos 1–2 facetas superiores em `#d8d0c1` / `#b5b1a3` nos quadrantes `135°–225°` para que os 8 azimutes pareçam a mesma rocha calcária sob rotação, evitando o bloco cinza-escuro fechado atrás.
  2. Engrossar a faixa/cintura esquerda escura (`F1/W1/B1`) e devolver massa ao ombro superior direito (`T3/W3`) em `VERTICES_GRANDE_B` sem violar `IoU >= 0,90` nem lascas `< 2 px`.

### 2. Casa do Mel (`abrigo.ts`): fresta ventilada vira caixa de luz emissiva a 90°/180° e deixa micro-degrau a 45°
- **Medida:**
  - `geoFileteFresta` (`abrigo.ts:481-506`) fecha a parte recuada usando material emissivo `abrigo-janela-luz` (`#FFF4D2`, `emissiveIntensity: 0.28`) quase rente à face lateral branca (`x = +0,126 H` vs parede `+0,130 H`) e até as costas (`z = -0,072 H`). O gate passa `0` raios vazando fundo, mas em render o brilho emissivo preenche toda a banda superior (`PECA abrigo` `p95 L = 0,977` vs Estudo A `0,953`).
  - Parando em `wBranco * 0,5 - 0,004 H`, abre também um pequeno degrau escuro de `0,004 H` no canto superior direito acima da parede branca visível a `45°`, e em `cinza` na Vitrine (`quarto66/aproximacao/perto`) a fresta segue brilhando sob o beiral por manter o material emissivo aceso.
- **Imagens:**
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/azimutes-full-abrigo-cor.png` (`45°`, `90°`, `180°`)
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/az-abrigo-90-cor.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/az-abrigo-180-cor.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/vitrine-1440-aproximacao-cinza.png`
- **O que mudar (`src/scripts/prototipo-a3/pecas/abrigo.ts`):**
  1. Manter o miolo estrutural recuado escuro (`#8d5639`, `terraEscuro`, fechando 90°/180°/270° sem vazar fundo nem precisar de emissivo atrás) e limitar `#FFF4D2` apenas a um recuo frontal baixo/suave sobre a parede da janela (ou usar cor clara passiva/sombra dos caibros nas laterais `90°` e fundos `180°`), eliminando o degrau de `0,004 H` no canto superior direito a `45°` e a aparência de luminária acesa em `90°/180°` e no modo `cinza`.

### 3. Passaporte (`passaporte.ts`): remoção do shader apagou o creme de `"Passaporte de origem"` (`L=0,8586` vs Estudo B `0,965`) e relevo `0,0010 H` ainda é tênue em `aproximacao-cinza` desktop
- **Medida:**
  - Comparando direto os PNGs 768×768 em ângulo do Estudo B: `ESTUDO passaporte` tem `p95=0,938, p99=0,965`; `PECA passaporte` caiu para `p95=0,812, p99=0,859` (**-0,106 OKLab L** — batendo com `L=0,8586` `< 0,90` acusado pelo gate individual em `notas.md`). A olho nu em `folha-passaporte.png`, o título creme parece bege/esverdeado ao lado da capa no Estudo B e da janela/parede da Casa em `folha-cinco-juntas.png`.
  - No modo `cinza`, `PROFUNDIDADE_ASSINATURA = 0,0010 H` (`passaporte.ts:10`) é legível em `0°/45°/270°/315°`, `perto-cinza` e `mobile 390 dpr 3`, mas em `vitrine-1440-aproximacao-cinza.png` (~172 px de altura) fica apenas um relevo fantasma muito fraco.
- **Imagens:**
  - `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r2/folha-passaporte.png`
  - `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r2/folha-cinco-juntas.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-r2-critico/vitrine-1440-aproximacao-cinza.png`
- **O que mudar (`src/scripts/prototipo-a3/pecas/passaporte.ts`):**
  1. Para devolver `L >= 0,92` ao texto `#F2EEE4` sem reintroduzir estalo de LOD em `78/84/90 px`: usar branco quente mais claro (`#FFF4D2` ou material separado com leve `emissive: #F2EEE4` de baixa intensidade **idêntica** em `completa` e `simplificada`, ou ajustar normal/roughness dos dois LODs igualmente) e verificar `estaloPassaporte` nos dois sentidos após a mudança; opcionalmente subir relevo para `~0,0014–0,0016 H` testando o estalo em cinza a `aproximacao`.

---

## Item 1: Status de cada falha da Rodada 1
- **Passaporte — legível em cinza:** **Parcial.** Relevo `0,0010 H` e selo `0,00085 H` leem bem em `perto-cinza`, `mobile 390×844 dpr 3` e `azimutes-full-passaporte-cinza.png` (`0°/45°/270°/315°`), mas são ainda muito sutis em `vitrine-1440-aproximacao-cinza.png`.
- **Passaporte — sem estalo em 78, 84 e 90 px:** **Consertada.** `passaporteLod.ok=true`, `histereseOk=true`: `78d=6/0,136%`, `78s=6/0,136%`, `84=6/0,094%`, `90s=8/0,103%`, `90d=8/0,103%` (`maxDiff <= 19` sRGB vs `102` na R1). Lombada fechada a `90°/315°`, subtítulo/ícone nítidos em `390×844 dpr 3`, canto reto limpo. Porém a remoção de `onBeforeCompile` apagou o título para `L=0,8586` (`p99=0,859`).
- **Casa do Mel — sem vazar a 90° e com luz quente:** **Vazamento consertado / luz quente parcial (efeito colateral forte).** Zero raios vazando fundo na frente e laterais (`validarFrestaVentilada`), `#F2EEE4` com `ΔE=0 (L=0,9495)`. Contudo `#FFF4D2` (`emissiveIntensity: 0.28`) preenche quase até a quina externa `+0,126 H` e costas, deixando `90°` (`az-abrigo-90-cor.png`) e `180°` (`az-abrigo-180-cor.png`) com aspecto de placa luminosa, além de um micro-degrau de `0,004 H` a `45°`.
- **Colmeia — sem entalhe e alvado maior:** **Consertada.** `TCFL/TCFR` fecham o entalhe a `90°/270°` (`az-colmeia-270-cor.png`); `alvado` em `0,54% H` e `#4a2c1d` (`L=0,3267`, `excFresta=false`); 5 colmeias em 1 `InstancedMesh` (`0/0` sRGB diff); pés `terraEscuro` (`#8d5639`) com `contrasteChao = 0,1227 >= 0,12`. (Efeito colateral menor: suavizou levemente a dobra de `0,0626` para `0,0390–0,0397`.)
- **Pedra R4 (`b9be27f`):**
  - **Corte diagonal do estudo B se lê:** **Consertada na forma** (`folha-pedra.png`), mas com valor luminoso exagerado (`0,926` vs `0,868`).
  - **8 azimutes parecem a mesma pedra:** **Não consertada.** Metade iluminada estoura clara (`0°/45°`), metade traseira (`135°/180°/225°`) fica inteira cinza-chumbo (`0,518`), sem o tom calcário quente unificador (`azimutes-full-pedra-cor.png`).
  - **Pequenas no tamanho da A3:** **Consertada** (`90,7–103,0%` da largura A3, 0 pontinhos/lascas).
  - **Resíduos admitidos (cintura escura esquerda mais fina e canto direito mais chanfrado):** **Reais** e visíveis de primeira em `folha-pedra.png`.

---

## Item 2: Veredito dos Gates (`f5d1e51..HEAD`), "FAIL honestos" e Regressão A3

- **Houve limite, máscara ou isenção afrouxada?** **NÃO.** O diff `f5d1e51..HEAD` **endureceu** os gates: `a4-juntas-rodada.mjs` passou a checar LOD `78/84/90` nos dois sentidos, exigiu `contrasteChao >= 0,12` como PASS/FAIL, restaurou `pontoDentroMalha`, alturas, trilha e interrupção de câmera, computou `boxCopaCalc` dinamicamente e validou `f5d1e51` (`21/28 FAIL`). `a4-passaporte-rodada.mjs` promoveu `aproximacao-cor` de `INFO` para `FAIL`. As únicas adaptações estruturais foram compatibilizar `InstancedMesh`, adaptar `validarFrestaVentilada` em `a4-casa-rodada.mjs` para fresta recuada (`z < 0,082 H`, `x < 0,1275 H`) e filtrar `z <= zMaxPlaca` em `a4-passaporte-rodada.mjs` por causa das paredes laterais `#27553b` (sabotagens seguem reprovando). `tools/low-poly/*` e `tools/gauntlet/a3-rodada.mjs` estão intactos.
- **Resultado da execução única de `node tools/gauntlet/a4-juntas-rodada.mjs 2`:** **`VEREDITO FINAL: FAIL (24/28) · 1.06 MB`** — **24/24** checks de engenharia, topologia, orçamento (`6960/20` e `11028/20`), LOD, sombras (`3,82%`), acento (`1,19%`), contraste chão (`>= 0,1227`), câmera, determinismo (`0px`), regressão A3 (`pior μ=0,00048, p99=0,01`), mobile `390×844` e sabotagens (`3/3`) **PASS**; reprovam apenas 4 itens em `gateLowPoly5`.
- **Veredito de cada "FAIL honesto" (`gateLowPoly5`, para A5):**
  1. `arvore` (`ficha.tipo inválido: "arvore"`): **Limite do guia v0.** `limites.mjs` não contempla agregado `"arvore"`.
  2. `colmeia` (`256 tris` vs `60–140`; `variacao-cor-face ΔH=121,01°`): **Limite/bug do guia v0.** Peça fechada chanfrada + cavalete não cabe em 60–140 tris; `paleta.mjs:243` casa `#4a2c1d` por distância OKLab com verde `#0b3c2d` (h=168°) em vez de `#8d5639` (h=47°).
  3. `abrigo` (`R11 L=0,967 > 0,92`; `R9 ΔL=0,1072, ΔH=8,92°`): **Limite/bug do guia v0.** `#F2EEE4` (`0,9495`) foi aprovado pelo dono fora do teto `0,92`; `#FFF4D2` é excluído em `paleta.mjs:233` (`coresBaseSemLuz`), gerando falso erro contra `#d8d0c1`. *(Não confundir com o problema real do vazamento lateral da fresta a 90°/180° — que é falha da peça, não do guia.)*
  4. `passaporte` (`5260 tris`, `angulos 5,0%`, `R9`, `R6 faceta=0,07% H`): **Maioria limite/bug do guia v0** (tipografia vetorial extrudada precisa faixa própria em `limites.mjs` + mesmo bug `paleta.mjs:233`), **exceto a cor escurecida do texto (`L=0,8586`) que é problema real da peça** empurrado para depois.
- **Veredito dos 2 FAILs individuais (fora `gateLowPoly5`):**
  - **Dobra da colmeia `0,0390 / 0,0397` vs `0,04` (`a4-colmeia-rodada.mjs:1133`):** **Aceitável / efeito colateral honesto (não conserto barato).** Limiar `0,04` não foi afrouxado; diferença de `0,001` L vem da troca `TCFL/TCFR` que fechou o entalhe.
  - **Texto creme do Passaporte `L=0,8586` vs `0,90` (`a4-passaporte-rodada.mjs:1076`):** **Não é conserto barato (é consequência honesta de tirar o shader emissivo), porém NÃO é aceitável visualmente** porque apaga o título no comparativo com o Estudo B (`0,859` vs `0,965`).
- **"regressão A3" reprova de propósito nas cinco?** **Sim.** (Obs.: executei apenas `a4-juntas-rodada.mjs 2`, sem rodar os 5 scripts individuais à parte.) Pela leitura direta dos 5 scripts e diffs (`a4-{casa,colmeia,ipe,passaporte,pedra}-rodada.mjs`), cada gate individual mascara apenas a própria peça contra `docs/gauntlet/a3/rodada-3/`; quando as 5 peças A4 coexistem na Vitrine, as outras 4 peças ficam fora da máscara individual e estouram `p99` (`0,02–0,03`). Quando todas são mascaradas juntas em `a4-juntas-rodada.mjs 2`, o critério passa limpo (`pior μ=0,00048, p99=0,01, cena μ=0,0094`).

---

## Item 3: Análise das Cinco Juntas na Vitrine (12°, `1440×900` e `390×844 dpr 3`)
- **Chanfro:** Uniforme entre as peças fabricadas (`Casa 0,58/0,54/0,52% H`, `Colmeia 0,58/0,56/0,50% H`, `Passaporte 0,50/0,55% H`). Salta apenas no canto direito mais chanfrado da Pedra frente ao Estudo B e nos marcos A3 (`0,16–0,30% H`, fora da A4).
- **Densidade de faceta:** Coesa entre natureza e estrutura (`Ipê 7,24`, `Pedra 7,64`, `Colmeia 13,36`, `Casa 3,55` fac/kpx²). Passaporte concentra `5260 tris` na tipografia, ficando quase liso/fantasma em `vitrine-1440-aproximacao-cinza.png`.
- **Contraste entre planos:** **Desbalanceado na Pedra R4** (`ΔL sol→lado = 0,154`, `lado→sombra = 0,151` — mais que o dobro da Casa `0,066/0,085`). Na Casa, a fresta emissiva `#FFF4D2` fica chapada a `90°/180°` sem leitura de profundidade sob o beiral.
- **Saturação e Luminância:** Matizes conversam muito bem (`Ipê C=0,106–0,195`, `Colmeia 0,122–0,142`, `Passaporte 0,055–0,165`, `Casa 0,023–0,079`, `Pedra 0,026–0,030`, acento `1,19%`). O salto está na **luminância**: Pedra iluminada (`0,936`) encosta na Casa caiada (`0,954`), enquanto o texto do Passaporte (`0,859`) perde vivacidade.
- **Escala:** **Aprovada.** Todas dentro da tabela (`13/13 <= 0,65% erro`), pequenas pedras no porte da A3 (`90,7–103,0%`), vão livre `8,00% H`, sombra na copa `3,82%`, `0` colisões e `390×844 dpr 3` sem corte lateral.

---

## Folhas geradas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r2/`)
- `folha-ipe.png`
- `folha-colmeia.png`
- `folha-pedra.png`
- `folha-casa-do-mel.png`
- `folha-passaporte.png`
- `folha-cinco-juntas.png`
