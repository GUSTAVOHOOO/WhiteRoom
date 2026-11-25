# Estado — A4 Ipê-amarelo (`arvore.ts`)

## Ficha da árvore inteira e decisão manual
- **ID / Tipo / Categoria:** `tracefarm/arvore-ipe` · `arvore` (no gate: `tronco`, `copa-g`, `copa-p` ×2) · `natureza` (fechada, `flatShading: true`, `H = 1,05 m`)
- **Frase mínima:** `ipê = tronco inclinado que bifurca + 3 blocos largos de copa em guarda-chuva com toque amarelo`
- **Decisão manual:** esculpir 4 raízes baixas e largas em leque assentadas em `y = 0` subindo em fuste octogonal torcido e estrangulado antes da bifurcação, enterrar as bases dos 3 galhos no nó e afundar suas pontas afiladas (`5,1–6,3% H`) dentro das 3 massas em cortes de papel dobrado (barriga plana escura, saia homotética, parede recortada com bicos/reentrâncias e cumeeira diagonal em 3 faixas quebradas de mel, oliva e verde-mata).

## Medidas e veredito dos gates (0 FAIL)
| Item | Medido | Meta / Limite | Status |
|---|---|---|---|
| Altura / Largura / Prof. (`minY`) | `58,00%` / `44,00%` / `36,88% H` (`0,000%`) | `58%` / `44% H` (±0,5%), `y = 0` | **PASS** |
| Orçamento (árvore inteira) | `314 tris` · `1` chamada · `0` degen./fendas/inv. | `≤ 350 tris`, `1–2` chamadas | **PASS** |
| `gate.mjs` (`tronco` / `copa-g` / `copa-p` B / C) | `118` / `88` / `54` / `54 tris`; `3,9/4,8/3,1/1,6%` em `3°–12°`; med. `41,7/36,7/33,5/33,9°` | `0 FAIL` por parte (med. `20–45°`, `≤ 5%`) | **PASS** |
| Galhos dentro das copas (A / B / C) | `48 / 36 / 30` verts dentro (`5,1 / 6,3 / 6,1% H`) | ponta dentro de cada massa, zero flutuação | **PASS** |
| Acento `#FFE100` | `3,24%` da área (`8/314` tris, faces solares) | `≤ 8%` da área visível | **PASS** |
| Folgas e colisões | vidro mín. `2,45% H` (esq.), Casa `22,25% H`; `0` interp. | `≥ 2% H`, `0` z-fighting/interpenetração | **PASS** |
| Sabotagens (`a4-ipe-rodada.mjs`) | Copa B erguida (`0` verts) · metades altas `#FFE100` (`22,17%`) | `2/2` FAIL detectados | **PASS** |
| Vitrine (`a3-rodada.mjs` + máscara) | `23/24 PASS` (`9700 tris`, `24` calls); fora máscara `μ=0,00027/0,00062` | só área do ipê e sombra mudam | **PASS** |
| Check, build, console, capturas | `0` erros; determinismo `3f9ea87d`; `0,65 MB` | limpos; `≤ 3 MB` | **PASS** |

## Diferenças mantidas frente ao `estudo-b.png` (após 3 voltas)
1. **Galhos sem forquilha cortada:** no estudo as pontas terminam em dois toquinhos sob a copa; na peça os 3 ramos afinam com lógica e afundam `5,1–6,3% H` dentro das massas (correção exigida no briefing).
2. **Menos `#FFE100` na crista:** o estudo traz ~18% do alto em amarelo vivo; a peça restringe `#FFE100` a `3,24%` nas faces solares de pico, com o restante do topo em `#eecb4e` e `#dca833` (regra `≤ 8%`).
3. **Proporção das 3 copas e raízes na Vitrine:** a copa B ficou ligeiramente mais compacta à esquerda e as raízes menos abertas para trás-esquerda para preservar folga `≥ 2% H` do vidro (`2,45% H`), `0` interpenetração entre as 3 copas e `0` colisão com a `pedra-apoio-3` e a mata de fundo; além disso, a captura isolada segue o palco da A3 (`ocultarPiso: true`, sem sombra no chão).

## Números propostos para a calibração A5
- **Novo tipo `arvore` em `tools/low-poly/limites.mjs`:** faixa `200–350` triângulos (`1–2` chamadas) para validar árvores compostas sem dividir em 4 wrappers externos.
- **Regra 9 (`variacao-cor-face`):** aceitar cor chapada exata dentro das 20 cores da prancha por grupos de 2–4 faces como `PASS` (hoje gera `AVISO` em peças de natureza sem desvio fora dos 20 hexes).
- **Regra 5 (`tamanhos-facetas` em `copa-p`):** para massas pequenas (`35–45` facetas) com barriga plana fundida, a faixa de área G sobe para `85–95%` (hoje `40–80%`, `AVISO`); manter razão `≥ 2,5×` firme.

## Fraquezas residuais
- Na vista `isolado-tres-quartos` (`codex-peca`, `fill=0,8` sobre Box3), a árvore ocupa menos do quadro que no enquadramento fechado de `estudo-b.png` (limitação da câmera fixa da A3, não alterada).
- Em `copa-g`, 5 arestas (`4,8%`, limite `5%`) ficam na faixa `3°–12°` próximo à transição da saia/cumeeira; está verde, mas com margem curta (`0,2%`).
- No modelo simplificado Anexo A (`contraste-faces-vizinhas`), 60–90% das arestas atingem `ΔE` (AVISO); na renderização real da Vitrine as facetas leem limpas em 3,7 m, aproximação e perto.

## Como rodar
```sh
npm ci && (cd tools/gauntlet && npm ci)
npm run check && npm run build
node tools/gauntlet/a4-ipe-rodada.mjs   # usa 127.0.0.1:4411, valida gate.mjs nas 4 partes e gera rodada-1 + comparar-a4.png
```
