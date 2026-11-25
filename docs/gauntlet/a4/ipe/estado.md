# Estado — A4 Ipê-amarelo (`arvore.ts`, Rodada 3)

## Ficha da peça e decisão manual
- **ID / Tipo / Categoria:** `tracefarm/arvore-ipe` · `arvore` (`tronco`, `copa-g`, `copa-p` ×2) · `natureza` (fechada, `flatShading: true`, `H = 1,05 m`)
- **Frase mínima:** `ipê = tronco torcido em V modelado com 5 raízes baixas separadas + 3 lascas assimétricas voltadas ao visitante`
- **Decisão manual:** escultura girada dentro de `arvore.ts` para `az = 12,2°` (entre aproximação `11,5°` e perto `13,6°` na Vitrine, sem alterar câmera nem `ARVORE_POS_FRAC`); tronco, 5 braços separados de raiz (com dobra baixa e chão visível entre eles) e forquilha em V modelados numa única malha fechada com 3 planos torcidos (`terraM`/`terraC`/`terraE`) e plano claro contínuo do pé ao galho direito; 3º galho entrando por baixo da copa C sem ponta exposta (`-30°..+50°`); crista avançada para sair da sombra do Passaporte; barriga em `mataC`/`mataM` (`#274835` na tela); costas da copa A quebradas em planos desencontrados.

## Medidas e veredito dos gates (Rodada 3)
| Item | Medido (R3) | Meta / Limite | Status |
|---|---|---|---|
| Altura / Largura / Prof. (`minY`) | `58,00%` / `46,58%` / `27,34% H` (`0,000%`) | `58% H` (±0,5%), `≤ 48% H`, `y = 0` | **PASS** |
| Orçamento e topologia | `340 tris` · `1` chamada · `0` degen./fendas/inv./zf | `≤ 420 tris`, `1–2` chamadas | **PASS** |
| Vista do estudo (`12,2°`, `20°`) | IoU inteira `0,920` · Copa A `0,925` · B `0,904` · Tronco `0,836` | `≥ 0,90` int./copas; `≥ 0,82` tronco | **PASS** |
| Copa A `W/H`, vão de céu e barriga | `W/H = 2,183` · vão `23L` (`52 px`) · barriga `9,5×` | `2,1–2,7` · vão visível · `≥ 3,0×` | **PASS** |
| Conf. 1 — Vitrine (só ipê vs estudo) | Aprox. `0,881` (`W/H 2,19`, `151 px` AB) · Perto `0,852` (`2,20`, `138 px`) | `≥ 0,85` · `2,0–2,7` · A/B encostando | **PASS** |
| Conf. 2 — Sombra Passaporte na crista | Geom. `8,17%` / `8,29%` · WebGL real (com vs sem) `5,41%` | `≤ 10%` da área amarela | **PASS** |
| Conf. 3 — Verde da barriga | Físico `#274832` (`8,25%`) · WebGL `#274835` (`Y=0,2478`, `8,65%`) | `≤ 15%` da lum. do estudo (`0,2712`) | **PASS** |
| Conf. 4 — Tronco, forquilha e 3º galho | Forquilha malha única `true` · 3º galho exposto `-30°..50°`: `0` | malha única · `0` ponta visível | **PASS** |
| Conf. 5 — Costas Copa A (perfil/costas) | `13` planos traseiros distintos (sem tampa reta) | `≥ 3` planos desencontrados | **PASS** |
| Prova na peça R2 (`8e7157f`) | Aprox. `0,742` / Perto `0,738` · lum `48,9%` · tronco `0,776` / `60` pts | R2 reprova em Conf. 1, 3 e 4 | **PASS** |
| Galhos nas copas e acento `#FFE100` | `4 / 19 / 24` verts (`3,0 / 5,6 / 6,1% H`) · `#FFE100` `11,58%` vis. (`5,19%` 3D) | dentro das 3 copas · `≤ 14%` | **PASS** |
| Folgas, colisões e sabotagens | Vidro mín. `2,50% H`, Casa `20,38% H` · arbusto `0,81% H` (`0` pedra/colmeia) · `2/2` | `≥ 2% H`, arbusto `≤ 3% H`, `2/2` FAIL | **PASS** |
| `gate.mjs` (regras duras / forma A5) | Regras duras `0 FAIL`; forma A5: `angulos` (`15–19%` 3–12°), `tronco` (`226`), `copa-g` (`58`) | regras duras `0 FAIL`; forma ganha | **PASS*** |
| Vitrine (`a3-rodada.mjs` + máscara) | `22/24 PASS` (`9726 tris`, `24` calls, `0` z-fighting); fora máscara `μ=0,00026/0,00061` | só ipê/sombra + raiz sob arbusto `≤ 3% H` | **PASS** |
| Check, build, console, capturas | `0` erros · determinismo `0c1750ed` · `0,70 MB` | limpos · `≤ 3 MB` | **PASS** |

## As 2 maiores diferenças que sobraram para o `estudo-b.png` (após 3 voltas)
1. **Sombra projetada real entre massas:** a luz PCF oficial da A3 projeta uma pequena sombra da Copa A sobre a borda interna da Copa B e do Passaporte em `5,41%` da quina traseira amarela (no estudo ilustrado não há sombra projetada entre copas nem de um objeto acima).
2. **Transição das raízes no colar inferior:** no estudo os planos longos do fuste descem continuamente até o topo dos 3 braços frontais com menos quebra horizontal; na peça a transição do anel de 10 vértices das 5 raízes separadas para o fuste hexagonal mantém uma dobra sutil logo acima da base para garantir fechamento manifold e `0` z-fighting.

## Números propostos para a calibração A5
- **`tronco` teto de triângulos (`limites.mjs`):** subir `max` de `120` para `240` quando modelar 5 raízes dobradas separadas + forquilha em V numa malha única manifold (`226 tris` medidos; árvore inteira `340 ≤ 420`).
- **`copa-g` mínimo (`limites.mjs`):** baixar `min` de `80` para `40` (`58 tris` com costas quebradas em planos largos) e criar tipo `arvore` (`180–420 tris`, `1–2` chamadas).
- **Regra 4 (`angulos`) em malhas esculpidas à mão:** diagonais internas de planos largos dobrados geram `15–19%` na faixa `3°–12°` (com mediana saudável `32°–41°`); medir ângulos por faceta unificada ou elevar tolerância da faixa `3°–12°` para `20%` em escultura manual.
- **Regra 9 (`variacao-cor-face`):** aceitar cor chapada exata das 20 cores da prancha por plano como `PASS`.

## Fraquezas residuais
- `prototipo-a3?peca=arvore` continua com a câmera fixa em `32°` (`camera.ts` não pode ser alterado nesta tarefa); após o giro interno para o visitante (`12,2°`), a vista oficial da peça no isolado passa a ser `12,2°` (registrada no gate e em `comparar-a4.png`).
- Na Vitrine em `perto` (`14,6°` de elevação), a perspectiva de baixo encurta levemente o topo da copa (`IoU = 0,852`, dentro da meta `≥ 0,85`).

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
node tools/gauntlet/a4-ipe-rodada.mjs   # porta 127.0.0.1:4411, gera rodada-3/ + sobreposições + comparar-a4.png (4 quadros)
```
