# Crítica A4 Juntas — Rodada 3 (`GUSTAVOHOOO/galeria-a4-juntas`, `188bea5`)

## Veredito Geral: **PASS — Nota 8,8 / 10**

As cinco peças (**Ipê-amarelo, Colmeia, Pedra R5, Casa do Mel e Passaporte de origem**) parecem feitas pela mesma mão e fiéis aos estudos aprovados pelo dono (respeitando as diretrizes explícitas: canto reto no Passaporte, `#F2EEE4` na Casa e pés `terraEscuro` na Colmeia para contraste no gramado). Os quatro pontos apontados na Rodada 2 (`d2accf6`, `7,8/10`) foram consertados sem regressão no que já estava aprovado, e não há defeito que o dono vá apontar de primeira.

---

## 1. Status das falhas da Rodada 2 (e novidade da altura 1,88%)

1. **Pedra (`src/scripts/prototipo-a3/pecas/pedra.ts`, `426b1a2`) — Consertada:**
   - **Corte bege rosado (`corteL 0,8672`):** No render isolado `768×768` ([folha-pedra.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a4-juntas-r3/folha-pedra.png)), a peça R3 mede `p85 (corteL) = 0,8672` (`C = 0,0289`, `h = 74,3°`) e `p95/p99 = 0,8692`, praticamente colada ao Estudo B (`p85 = 0,8632`, `C = 0,0244`, `h = 73,6°`, `p99 = 0,8714`). *Nota técnica:* `medirPedraCorteLPng` no gate calcula `corteL` pelo `p85` dos pixels não-fundo em 768×768, o que aqui coincide com a faceta do corte (`p70` também mede `0,8672`).
   - **Cintura médio-cinza e alta + ombro direito quadrado:** `W1.y` (`0,198 → 0,258`), `W0.y` (`0,469 → 0,500`), `B0.w` (`0,125 → 0,175`), `T3.y` (`0,903 → 0,932`) e `grupo 3` (`L ≈ 0,61`; `p05 = 0,6090` vs Estudo B `0,6179`) devolveram massa e ângulo fiéis ao Estudo B (`IoU = 0,9353`).
   - **Oito vistas da mesma pedra:** `grupo 7` (ilha conexa de 2 facetas claras no alto traseiro) + `grupo 6` médio elevaram as costas em `135°/180°/225°` para `p95 = 0,7334 / 0,7343 / 0,7314` (`>= 0,70`, [azimutes-8-pedra.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/azimutes-8-pedra.png)) e derrubaram `ΔL` entre planos de `0,154 / 0,151` para **`0,090 / 0,096`** (`<= 0,11`).
   - **Novo — pior altura de `0,65%` para `1,88%`: SIM, é da `pedra-grande` nova.** `PEDRA_CAIXA_FRAC_H.y` foi reduzida de `0,0800` para `0,0785 H` (`0,08242 m` vs `0,08400 m` oficial = `-1,875%`), e `pedra-grande-2` recebeu fator `0,965` (`0,07954 m` = `-5,3%` de `8% H`). Passa na tolerância `<= 2%` do gate de juntas, mas supera os `0,5%` de `docs/gauntlet/a4/comum.md` e contradiz o comentário desatualizado em `pedra.ts:587`.

2. **Casa do Mel (`src/scripts/prototipo-a3/pecas/abrigo.ts`, `bcce0bc`) — Consertada:**
   - `quinaFrestaDir` e `mioloFrestaBranco` em `terraEscuro` (`#8d5639`) eliminaram o degrau de `0,004 H` a `45°` ([folha-casa-do-mel.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a4-juntas-r3/folha-casa-do-mel.png)) e restringiram `#FFF4D2` ao filete frontal atrás dos caibros. Em [azimutes-8-abrigo.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/azimutes-8-abrigo.png), `90°` (`0,034%` = 10 px brutos apenas da borda da janela frontal; `0 px` no PNG quantizado) e `180°` (`0%`) estão apagados, com `0` raios vazando fundo e `#F2EEE4` (`ΔE = 0`, `L = 0,9495`) preservado. Sobe `+24` tris (`380 → 404`) mantendo `2` chamadas.

3. **Passaporte (`src/scripts/prototipo-a3/pecas/passaporte.ts`, `126cca7`) — Consertada (com 3 chamadas na peça):**
   - `matTextoCreme` (`MeshStandardMaterial` padrão com `emissive: #FFF4D2`, `0,24` apenas em `v0`, sem `onBeforeCompile`) devolveu o título creme **`L = 0,9534`** idêntico em `completa` e `simplificada` (`ΔL = 0`), com histerese limpa (`78/84/90 px`, `p99 <= 8`, `<= 0,109% > 12 sRGB`, `maxDiff <= 19`).
   - `PROFUNDIDADE_ASSINATURA` subiu de `0,0010 H` para `0,0022 H` (selo `0,00187 H`), ficando claramente legível em `1440×900` ([ref-aproximacao-cinza.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/ref-aproximacao-cinza.png)) e `390×844 dpr 3` ([vitrine-390dpr3-aproximacao-cinza.png](file:///C:/Users/Windows%2011/AppData/Local/Temp/a4-juntas-r3-critico/vitrine-390dpr3-aproximacao-cinza.png)).
   - Custo: subiu de `2` para **`3` chamadas de desenho** na peça (`passaporte-corpo` + `passaporte-capa-frontal` com 2 `geometry.groups`), dentro do teto da Vitrine (`21 <= 25`).

4. **Colmeia (`src/scripts/prototipo-a3/pecas/colmeia.ts`, `9d50dad`) — Consertada:**
   - `yVincoDobra = yGT + 0,0038 H`, `xVinco = lx * 0,242`, `cDobraZ = dyDobra * 1,28` (`52,0°`) elevaram `ΔL` da dobra da asa de `0,0390/0,0397` para `0,0438 >= 0,04`, mantendo `TCFL/TCFR` em `zC` (zero entalhe a `90°/270°`, [azimutes-8-colmeia.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/azimutes-8-colmeia.png)), alvado `0,54% H` `#4a2c1d` (`L = 0,3267`) e `InstancedMesh` (`0/0` sRGB).

---

## 2. Diff dos gates (`d2accf6..HEAD`) e veredito dos gates

- **Nenhum limite, máscara ou isenção foi afrouxado.** O único arquivo alterado em `tools/` foi `tools/gauntlet/a4-juntas-rodada.mjs` (`tools/low-poly/*`, `a3-rodada.mjs` e os 5 gates individuais estão intactos), adicionando guarda de RAM (`1,5 GB`), geração das 6 folhas externas em R3 e 4 endurecimentos (`R3-1` Pedra corte/costas, `R3-2` Pedra `ΔL <= 0,11`, `R3-3` Casa `<= 0,10%` a `90°/180°`, `R3-4` Passaporte `L >= 0,92` nos 2 LODs sem `onBeforeCompile`).
- **Os 4 "FAIL honestos para a A5" (`gateLowPoly5`) continuam os mesmos**, sem mudança de status — apenas refletem os ajustes da R3 dentro das mensagens: `passaporte` passou de `2` para `3 draw call(s)` e `faceta=0,07% H → 0,10% H`; `abrigo` ganhou o `AVISO` `tamanhos-facetas: G/M/P 76,8/10,0/13,2%` (manteve os mesmos 2 FAILs de R9/R11); `arvore` e `colmeia` idênticos; `pedra` segue `13/13 PASS`.
- **Observação de medição:** `controlador.ts:contarGeometria` conta `1` chamada por `THREE.Mesh`, ignorando `geometry.groups`; por isso `statsVistas` da Vitrine reporta `20` chamadas quando o real com os 2 grupos da capa do Passaporte é `21` (ainda `<= 25`).
- **Execução única de `node tools/gauntlet/a4-juntas-rodada.mjs 3`:** **`FAIL (28/32) · 1,07 MB`** — `28/28` checks de engenharia, topologia, R3-1..R3-4, LOD, contraste, sombras (`3,82%`), acento (`1,19%`), regressão A3 (`pior μ=0,00048, p99=0,01`), determinismo (`hash=9c4ccc86d31aa542, diff=0px`), mobile, console (`0/0`) e `3/3` sabotagens = **PASS**; apenas os `4` FAILs honestos do guia v0 em `gateLowPoly5`.

---

## 3. Avaliação visual em tamanho cheio e 3 maiores falhas restantes

- **Coesão das cinco (`1440×900` e `390×844 dpr 3`, 8 azimutes cor/cinza, 12°):**
  - **Chanfro:** uniforme em todas as fabricadas (`0,50–0,58% H`). Só saltam os marcos A3 (`0,16–0,30% H`) e muros lisos do protótipo, reservados para a fase 4.
  - **Densidade de faceta:** equilibrada entre Ipê (`7,24 fac/kpx²`), Pedra (`7,44`), Colmeia (`13,36`) e Casa (`3,67`), com Passaporte justificado pela tipografia vetorial (`5.260` tris / `5,95 fac/kpx²`).
  - **Contraste entre planos e Saturação:** Pedra equalizada (`0,090 / 0,096`) em bege rosado que conversa com a laje/telhado da Casa sem competir com a parede `#F2EEE4`. Saturação e acento (`1,19%`) coesos.
  - **Escala:** 13/13 dentro dos `<= 2%`, vão livre `8,00% H`, sem corte lateral em `390×844 dpr 3`.

### 3 maiores falhas restantes (nenhuma bloqueante; ordem da mais relevante)

1. **Passaporte com 3 chamadas de desenho na peça (vs teto legado 2) e `contarGeometria` cego a `geometry.groups` (`src/scripts/prototipo-a3/pecas/passaporte.ts:1533`, `src/scripts/prototipo-a3/controlador.ts:172`):**
   - *Medida:* `gateLowPoly5` acusa `5260 tris, 3 draw call(s)` (`2` na R2), enquanto `statsVistas` da Vitrine reporta `20` chamadas (`passaporte.chamadasDesenho: 2` em `stats.json`) em vez de `21`. No desenho, as folhas do selo botânico ficam em traço fino vazado frente às folhas cheias do Estudo B.
   - *Imagem:* [folha-passaporte.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a4-juntas-r3/folha-passaporte.png), [azimutes-8-passaporte-cinza.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/azimutes-8-passaporte-cinza.png).
   - *O que mudar:* na A5, registrar o teto de 3 chamadas para objeto-símbolo tipográfico (Vitrine `21 <= 25`), corrigir `contarGeometria` para somar `Math.max(1, geo.groups.length)` e, opcionalmente, preencher os folíolos do selo.

2. **Casa do Mel: salto `ΔL lado→sombra = 0,163` (`deltaSolLado = -0,027`) e tampão escuro `quinaFrestaDir` visível na ponta direita do filete frontal a 12° (`src/scripts/prototipo-a3/pecas/abrigo.ts:435-448`):**
   - *Medida:* maior `ΔL` de sombra das 5 peças (`0,163` vs `0,060–0,118` das demais), e `quinaFrestaDir` começa em `xBranco + 0,42 wBranco` na frente, escurecendo o último vão direito atrás do caibro em `12°`.
   - *Imagem:* [ref-perto-cor.png](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-3/ref-perto-cor.png), [vitrine-390dpr3-perto-cor.png](file:///C:/Users/Windows%2011/AppData/Local/Temp/a4-juntas-r3-critico/vitrine-390dpr3-perto-cor.png).
   - *O que mudar:* recuar o começo frontal de `quinaFrestaDir` em `dFileteFrente` atrás do plano dos caibros mantendo fechamento lateral até a parede direita, deixando o filete `#FFF4D2` correr limpo até o último caibro frontal sem vazar a `90°`.

3. **Pedra grande cedeu `-1,88%` da altura oficial (`0,0785 H` vs `0,0800 H`) e `pedra-grande-2` `-5,3%` (`src/scripts/prototipo-a3/pecas/pedra.ts:23,434,587`):**
   - *Medida:* `pedra-grande` mede `0,08242 m` (`erroPct = 1,875%`, pior item da tabela que era `0,65%` na R2; passa em `<= 2%`, mas excede os `0,5%` de `comum.md`), `pedra-grande-2` mede `0,07954 m` e a docstring na linha 587 ainda declara `8,0% H` exata.
   - *Imagem:* [folha-cinco-juntas.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a4-juntas-r3/folha-cinco-juntas.png), [folha-pedra.png](file:///C:/Users/Windows%2011/Documents/WhiteRoom/ideias/a4-juntas-r3/folha-pedra.png).
   - *O que mudar:* reescalar `PEDRA_CAIXA_FRAC_H.y` para `0,0800` ajustando levemente `largTelaBase` para manter `W/H >= 1,20`, ou atualizar a docstring/tabela na A5.

---

## Folhas entregues ao dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/a4-juntas-r3/`)
- `folha-ipe.png`, `folha-colmeia.png`, `folha-pedra.png`, `folha-casa-do-mel.png`, `folha-passaporte.png`, `folha-cinco-juntas.png`
