# Estado — Protótipo A3 (Vitrine da TraceFarm · Rodada 3b)

Protótipo navegável de composição em Three.js (`src/pages/prototipo-a3.astro` + `src/scripts/prototipo-a3/`), modularizado peça por peça para substituição direta na A4. Gate `rodada-3`: **24/24 PASS** (`9.714` triângulos, `24` draw calls no Mini-mundo + Passaporte, `2,01 MB` totais, `7/7` sabotagens comprovadas). Comparativos visuais em `docs/gauntlet/a3/rodada-3/emendas.png` (4 recortes 3× antes × depois), `regressao-cor.png` (máscara + diferença R2×R3b + sabotagem VSM) e `antes-depois.png`.

## Causa da regressão de luz da Rodada 3a e correção na 3b
- **Causa raiz (comprovada em `three.module.js:9373`):** no `WebGLShadowMap` do Three.js, quando `renderer.shadowMap.type === THREE.VSMShadowMap`, a condição de renderização no mapa de sombra é `object.castShadow || (object.receiveShadow && type === VSMShadowMap)`. Assim, todo objeto com `receiveShadow = true` entra no mapa de sombra mesmo com `castShadow = false` — o plano `vidro-topo-sombra` (`ShadowMaterial` no tampo superior do vidro, `y = yTopoVidro + 0,0012 H`) passou a projetar uma sombra retangular opaca gigante cobrindo a copa e o tronco do ipê (amarelo virando mostarda), as colmeias de trás, a mata traseira, metade do telhado da Casa do Mel e um retângulo fantasma no piso atrás-esquerda.
- **Correção:** restaurado exatamente `THREE.PCFShadowMap` + parâmetros exatos da Rodada 2 (`2048×2048`, `frustum = 1,95 H`, `bias = -0,0004`, `normalBias = 0,012`, sem tocar em intensidades/direção de luz). Passaporte, vidro e tampo mantêm exatamente os mesmos `castShadow`/`receiveShadow` da Rodada 2 (`vidro-topo-sombra` com `castShadow = false`). Para suavizar **apenas** a ponta da sombra do Passaporte no tampo sem afetar nenhum outro pixel da cena, aplicou-se um filtro PCF gaussiano determinístico em disco (37 amostras em `onBeforeCompile`) restrito ao `ShadowMaterial` de `vidro-topo-sombra`. Também foram restauradas as posições/sementes exatas da Rodada 2 na plaqueta e na vegetação da esquerda (câmeras idênticas em 16 casas decimais).

## Consertos da Rodada 3 (sobre a composição aprovada na Rodada 2)
1. **Trilha e escadas como fita única contínua:** linha central analítica `C¹` em arcos circulares e retas da borda frontal até a porta da Casa do Mel (`9,4% H → 6,2% H`, salto máx `0,51%`, giro máx `5,37°/passo`). Escada 1 (`4` degraus × `2,50% H`) e Escada 2 (`5` degraus × `2,40% H`) com razão piso/espelho constante (`1,38`), fresta máx `0,12% H ≤ 0,3% H`, meio-fio contínuo virando mureta inclinada e recortes em U no terreno (`0` z-fighting). Visibilidade 48 seções: **44/48 ≥ 80% (91,67%, média 96,02%, 0 interrupções)**.
2. **Segunda árvore e flanco direito:** removida a 2ª árvore que atravessava o telhado; direita fechada com domos de mata escura fora da projeção do telhado e dentro do vidro (`0` interpenetrações entre os `26` sólidos).
3. **Muros contínuos, sombra do tampo e base no piso:** muros P2 e P3 contínuos com capeamento em meia-esquadria (zero fendas verticais); sombra do Passaporte no tampo suavizada via PCF gaussiano local (mantendo a luz R2 intacta); base branca com fundo `100%` plano em `y = 0` (sem linha escura inferior).
4. **Gate endurecido (24/24 PASS + 7/7 sabotagens):** além de interpenetração (`0` violações), continuidade da trilha (`Δy=2,50% H`, giro `5,37°`, `Δlarg=0,51%`, fresta `0,12% H`) e z-fighting (`0` conflitos), entrou a **regressão de cor vs Rodada 2** em 4 vistas `1440×900` fora da máscara das áreas alteradas de propósito:
   - `aproximacao-cor`: quadro `μ=0,00062`, `p99=0,0076` (cena `μ=0,00590`) · `aproximacao-cinza`: quadro `μ=0,00054`, `p99=0,0106` (cena `μ=0,00510`)
   - `perto-cor`: quadro `μ=0,00138`, `p99=0,0143` (cena `μ=0,00611`) · `perto-cinza`: quadro `μ=0,00095`, `p99=0,0150` (cena `μ=0,00422`)
   - **Sabotagem VSM (`?sombra=vsm`):** **4/4 FAIL** (`quadro p99 = 0,1325–0,1878 > 0,03`; `cena μ = 0,0309–0,0402 > 0,01`).

## Decisões mantidas da Rodada 2 e medidas finais (`H = 1,05 m`)
Base `base=baixa` (12% H, direto no piso), padrão `aproximacao` (`12°`, `H = 382,0 px`), `perto` (`H = 621,7 px`, 69,1%), mobile `390×844` inteira na largura (`H = 232,9 px`, `X ∈ [9,7; 357,0]`). Capa do Passaporte a **ΔE = 0,0192** de `#27553b`; base branca (`L frente = 0,9111`, `topo = 0,9887`).

| Item | Meta (% H) | Medido (% H) | Obs. |
|---|---:|---:|---|
| Vidro (L × A × P) / Base | 110 × 100 × 85 / 12 | 110,55 × 100,00 × 85,55 / 12,00 | Fundo plano em `y = 0`; base branca |
| Patamares (P1 / P2 / P3) | 16 / 26 / 38 | 16,00 / 26,00 / 38,00 | Bolsão d'água rebaixado a 13,2% H |
| Colmeia (×5) / Abrigo | 13,00 / 26,00 | 13,00 / 26,00 | Agrupadas 2 + 1 + 2; Casa do Mel caiada |
| Ipê / Pedra / Degrau | 58 / 8 / ≤3 | 58,00 / 8,00 / 3,00 (espelhos 2,40–2,50) | 2ª árvore removida; direita fechada com mata |
| Passaporte / Vão livre | 34 × 24 × 4,5 / 8,00 | 34,00 × 24,00 × 4,50 / 8,00 | Capa aberta 13°; sombra PCF suave só no tampo |

## Fraquezas residuais (para a A4)
1. **Recuo de 1,6%–2,4% H entre muros direitos e mureta das escadas:** evita interpenetração entre sólidos distintos, mas mostra pequena faixa de talude em 3×; na A4 fundir muro e mureta em peça contínua.
2. **Junta anti-z-fighting fita/escada (`0,12% H` ≈ 1,3 mm):** invisível na vista normal, surge como risco fino em 3×.
3. **Fração de `#FFE100` baixa (`1,80%` ≤ `10%`):** calibrar mais faces superiores do ipê e o selo/folha na A4.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
npx astro dev --port 4407 --host 127.0.0.1
# Abrir http://127.0.0.1:4407/prototipo-a3 (?cam=quarto37|quarto66|aproximacao|perto, ?cor=cinza|v0, ?base=baixa|alta, ?giro=0|12|20, ?limpo=1)
node tools/gauntlet/a3-rodada.mjs 3
```
