# Estado — Protótipo A3 (Vitrine da TraceFarm · Rodada 3)

Protótipo navegável de composição em Three.js (`src/pages/prototipo-a3.astro` + `src/scripts/prototipo-a3/`), modularizado peça por peça para substituição direta na A4. Gate `rodada-3`: **23/23 PASS** (`9.682` triângulos, `24` draw calls no Mini-mundo + Passaporte, `1,81 MB` totais, `6/6` sabotagens comprovadas). Comparativos visuais em `docs/gauntlet/a3/rodada-3/emendas.png` (4 recortes 3× antes × depois) e `antes-depois.png`.

## Consertos da Rodada 3 (sobre a composição aprovada na Rodada 2)
1. **Trilha e escadas como fita única contínua:** reescrita sobre linha central analítica `C¹` em arcos circulares e retas da borda frontal até a porta da Casa do Mel, com largura suave (`9,6% H → 6,2% H`, salto máx `0,51%`, giro máx `5,37°/passo`). Escada 1 (`4` degraus, espelho `2,50% H`) e Escada 2 (`5` degraus, espelho `2,40% H`) são fatias perpendiculares maciças até o terreno com razão piso/espelho constante (`1,38`), casando nível e direção nas emendas (fresta máx `0,12% H ≤ 0,3% H`). Meio-fio contínuo virando mureta inclinada encaixada nos dois lances, sem pontas soltas; terreno recortado em U ao redor das escadas sem grama atravessando nem z-fighting (`0` conflitos). Métrica 48 seções: **44/48 com ≥ 80% da largura visível (91,67%, média 96,02%, 0 interrupções)**.
2. **Segunda árvore e flanco direito:** removida a segunda árvore cuja copa atravessava o telhado da Casa do Mel; direita e fundo fechados com domos de mata escura fora da projeção do telhado e dentro do vidro (`0` interpenetrações entre os `26` sólidos).
3. **Muros contínuos, sombra do Passaporte e base no piso:** muros de arrimo de P2 e P3 viraram panos contínuos com capeamento em meia-esquadria (zero fendas verticais); sombras trocadas para `VSMShadowMap` (`2048×2048`, `radius=6,2`, `blurSamples=16`) eliminando o serrilhado na ponta da sombra do Passaporte no tampo; base branca refeita com fundo `100%` plano em `y = 0` (chanfros só no topo e laterais), eliminando a linha escura sob a base da plaqueta.
4. **Gate endurecido (20 → 23 critérios + 6/6 sabotagens):** adicionados testes 3D de **interpenetração** tri×tri entre sólidos distintos (lista curta e justificada de 10 contatos permitidos), **continuidade da trilha** a cada 1% (`Δy = 2,50% H`, giro `5,37°`, `Δlarg = 0,51%`, fresta `0,12% H`) e **z-fighting** (`< 0,05% H`, `0` conflitos), todos comprovados por sabotagem controlada.

## Decisões mantidas da Rodada 2 (aprovadas pelo dono)
- **Base e câmera:** `base=baixa` (12% H, direto no piso), padrão `aproximacao` (`12°`, `H = 381,6 px`), entrada opcional `perto` (`H = 621,7 px`, 69,1% da tela).
- **Quarto e mobile:** a `3,7 m` (`H = 192,2 px`) tudo lê bem; a `6,6 m` (`H = 110,3 px`) mínimo recomendado `H ≥ 165 px`. Em mobile `390×844` o conjunto cabe inteiro na largura (`H = 232,7 px`, `X ∈ [9,7; 357,0]`).
- **Cor e luz intactas:** capa do Passaporte a **ΔE OKLab = 0,0192** de `#27553b`, base branca (`L frente = 0,9111`, `topo = 0,9887`), sol frontal em azimute `38°` / elevação `45°`.

## Medidas finais (`H = 1,05 m`)
| Item | Meta (% H) | Medido (% H) | Obs. |
|---|---:|---:|---|
| Vidro (L × A × P) / Base | 110 × 100 × 85 / 12 | 110,55 × 100,00 × 85,55 / 12,00 | Fundo plano em `y = 0`; base branca |
| Patamares (P1 / P2 / P3) | 16 / 26 / 38 | 16,00 / 26,00 / 38,00 | Bolsão d'água rebaixado a 13,2% H |
| Colmeia (×5) / Abrigo | 13,00 / 26,00 | 13,00 / 26,00 | Agrupadas 2 + 1 + 2; Casa do Mel caiada |
| Ipê / Pedra / Degrau | 58 / 8 / ≤3 | 58,00 / 8,00 / 3,00 (espelhos 2,40–2,50) | 2ª árvore removida; direita fechada com mata |
| Passaporte / Vão livre | 34 × 24 × 4,5 / 8,00 | 34,00 × 24,00 × 4,50 / 8,00 | Capa aberta 13°; sombra VSM suave no tampo |

## Fraquezas residuais nas emendas e pontos para a A4
1. **Recuo entre o muro de arrimo direito e a mureta das escadas:** os muros contínuos de P2 e P3 recuam `1,6%–2,4% H` da mureta externa para evitar interpenetração entre sólidos distintos, deixando um pequeno vão de talude visível em zoom 3× (em especial à direita da Escada 2); na A4 vale fundir muro e mureta em uma peça contínua chanfrada.
2. **Junta anti-z-fighting nas transições fita/escada (`0,12% H` ≈ 1,3 mm):** imperceptível na vista normal, aparece como linha sutil em 3× no encontro entre a fita ocre e o primeiro/último degrau de pedra.
3. **Fração de `#FFE100` baixa (`1,79%` ≤ `10%`):** calibrar mais faces superiores do ipê e o destaque do selo/folha na A4 sem voltar a blocos colados.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
npx astro dev --port 4407 --host 127.0.0.1
# Abrir http://127.0.0.1:4407/prototipo-a3 (?cam=quarto37|quarto66|aproximacao|perto, ?cor=cinza|v0, ?base=baixa|alta, ?giro=0|12|20, ?limpo=1)
node tools/gauntlet/a3-rodada.mjs 3
```
