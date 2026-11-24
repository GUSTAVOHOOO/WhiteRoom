# Estado — Protótipo A3 (Vitrine da TraceFarm · Rodada 2)

Protótipo navegável de composição em Three.js (`src/pages/prototipo-a3.astro` + `src/scripts/prototipo-a3/`), modularizado peça por peça para substituição direta na A4. Gate `rodada-2`: **20/20 PASS** (`10.612` triângulos, `20` chamadas de desenho no Mini-mundo + Passaporte, `1,50 MB` totais). Comparativo visual em `docs/gauntlet/a3/rodada-2/antes-depois.png`.

## Evolução da Rodada 1 para a Rodada 2 (itens 1 a 8)
1. **Trilha contínua em S:** reescrita como fita estruturada embutida rente ao terreno (9,6% H na borda frontal junto à plaqueta afinando até 6,2% H na porta da Casa do Mel) com meio-fio sutil e 2 escadas encaixadas em recortes do barranco (com espelhos maciços e muretas laterais rentes). Métrica 48 seções: **47/48 seções com ≥ 80% da largura visível (97,92%, média 97,16%, 0 interrupções)**.
2. **Terreno escultórico e bolsão rebaixado de água:** curvas de nível orgânicas com bojos, reentrâncias, taludes inclinados na esquerda e muros baixos de pedra em planos grandes nos terraços direitos (removido o bloco angular frontal direito). A água virou lâmina rasa rebaixada (`2,8% H` abaixo da grama) dentro de bolsão recortado do Patamar 1, lendo-se no corte de vidro como faixa fina sobre a terra.
3. **Agrupamento de massas e fundo:** colmeias agrupadas (2 juntas embaixo à esquerda, 1 no meio à direita, 2 juntas perto da Casa do Mel); mata escura de fundo em 3 alturas (domos largos atrás do Ipê e da Casa); arbustos médios agrupados assentando o Ipê e os muros; segunda árvore pequena (`27,5% H ≤ 28% H`) atrás da Casa fechando a direita.
4. **Ipê-amarelo:** tronco grosso na base, curvo, inclinado para dentro com bifurcação baixa orgânica; 3 massas grandes facetadas em guarda-chuva; amarelo pintado **nas próprias faces** do alto da copa (`#eecb4e`/`#dca833` + poucas faces `#FFE100`), sem almofadas coladas.
5. **Cor e luz:** sol trazido para frente (azimute `38°`, elevação `45°`, `DirectionalLight 2,15` + `HemisphereLight 1,85` com sombra azulada `#afc4dc`). Capa do Passaporte a **ΔE OKLab = 0,0192** de `#27553b` (≤ 0,05); base lendo como **branco** (`L = 0,9111` na frente, `0,9887` no topo); Casa do Mel caiada quase branca (`#f2eee4`) com halo curto na janela (`0,026`, sem lavar a parede).
6. **Passaporte:** capa aberta `13°` em torno da lombada expondo o miolo creme e uma lâmina fina `#FFE100` (`0,22% H`); gráficos da capa como planos chapados de `0,18% H`; hexágono e anel do selo contínuos (`THREE.Shape` com furo) e 4 folhas com contorno real de folha.
7. **Marcos de lote:** trocados os postes por 3 placas baixas de pedra clara (`#d8d0c1`, `3,8% H`) com faixa `#FFE100`, encostadas na trilha.
8. **Enquadramento:** em `1440×900` aproximação tightened (~5% margem inferior, H = `382 px`); em `390×844` conjunto subido para o centro óptico usando ~89% da largura (`H = 232,9 px`, `X ∈ [9,7; 357,0]`).

## Decisões e recomendações para o dono
- **Base:** recomendo `base=baixa` (12% H, direto no piso), pois o pedestal de 0,70 m ocupa ~40% da silhueta no Quarto e achata a vista da trilha em S.
- **Aproximação:** recomendo `aproximacao` como padrão (Vitrine + Passaporte inteiros) com entrada opcional em `perto` (`H = 621,7 px`, 69,1% da tela) onde arrastar para cima traz o Passaporte.
- **Giro:** recomendo `12°` (mostra os 4 estratos na lateral, abre a profundidade do S com 97,92% da largura visível e revela a abertura de `13°` do Passaporte sem a aresta do vidro cortar o abrigo).
- **Quarto (3,7 m vs 6,6 m):** a 3,7 m (`H = 192 px`) tudo lê bem; a 6,6 m (`H = 110 px`, Passaporte `32×42 px`) colmeias e capa ficam no limite — mínimo recomendado na tela `H ≥ 165 px` (`H ≈ 1,55–1,60 m` a 6,6 m ou distância ≤ 4,5 m).

## Medidas finais (`H = 1,05 m`)
| Item | Meta (% H) | Medido (% H) | Obs. |
|---|---:|---:|---|
| Vidro (L × A × P) / Base | 110 × 100 × 85 / 12 | 110,55 × 100,00 × 85,55 / 12,00 | Base branca: `L frente = 0,911`, `topo = 0,989` |
| Patamares (P1 / P2 / P3) | 16 / 26 / 38 | 16,00 / 26,00 / 38,00 | Bolsão d'água rebaixado a 13,2% H |
| Colmeia (×5) / Abrigo | 13,00 / 26,00 | 13,00 / 26,00 | Agrupadas 2 + 1 + 2; Casa do Mel caiada |
| Ipê / 2ª árvore / Pedra / Degrau | 58 / ≤28 / 8 / 3 | 58,00 / 27,50 / 8,00 / 3,00 | Assentados no solo (erro 0,0 mm) |
| Passaporte / Vão livre | 34 × 24 × 4,5 / 8,00 | 34,00 × 24,00 × 4,50 / 8,00 | Capa aberta 13°; ΔE = `0,0192` vs `#27553b` |

## Maiores fraquezas visuais (para atacar na A4)
1. **Segunda árvore pequena muito colada ao beiral da Casa do Mel:** limitada a `≤ 28% H` (`27,5% H`) e recuada para caber no vidro, sua copa aparece pouco acima do telhado e encosta visualmente no beiral traseiro; na A4 vale inclinar seu tronco para fora-trás e ajustar a folga com o abrigo.
2. **Muros baixos de pedra ainda com juntas retangulares marcadas:** os blocos chanfrados nos terraços P2 e P3 cumprem a leitura de plano grande, mas as fendas escuras entre painéis ficam modulares demais e na A4 devem virar planos contínuos de alvenaria esculpida.
3. **Fração de `#FFE100` baixa (`1,77%`) após remover as almofadas do ipê:** dentro do teto `≤ 10%`, mas abaixo da faixa ideal de 5–10% da Regra 12; na A4 calibrar mais faces superiores do ipê e o detalhe do selo/folha para reforçar o acento sem voltar a blocos colados.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
npx astro dev --port 4407 --host 127.0.0.1
# Abrir http://127.0.0.1:4407/prototipo-a3 (?cam=quarto37|quarto66|aproximacao|perto, ?cor=cinza|v0, ?base=baixa|alta, ?giro=0|12|20, ?limpo=1)
node tools/gauntlet/a3-rodada.mjs 2
```
