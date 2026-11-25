# A4, ipê-amarelo

Leia antes `docs/gauntlet/a4/comum.md`. Peça: `src/scripts/prototipo-a3/pecas/arvore.ts` (`criarArvore`). Pasta: `docs/gauntlet/a4/ipe/`. Gate: `a4-ipe-rodada.mjs`. Porta: **4411**.

Estudo aprovado pelo dono: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/arvore/estudo-b.png`. Protótipo: `entrada-cor.png`, na mesma pasta.

Frase: `ipê = tronco inclinado que bifurca + 3 blocos largos de copa em guarda-chuva com toque amarelo`. Natureza, facetada. 58% H de altura, copa de cerca de 44% H.

## O que o estudo acerta e tem de aparecer
- Copa em **cortes de papel dobrado**: planos grandes e inclinados, arestas longas que atravessam a massa, reentrâncias e bicos; não é uma bola facetada. A massa principal é alta e à direita, a menor desce à esquerda, a terceira aparece atrás.
- Três faixas lidas de longe: mel e amarelo em cima, oliva no meio, verde-mata por baixo, com a linha entre elas quebrada, nunca um anel.
- Tronco torcido com planos longos claros e escuros, estrangulado antes da bifurcação, com raízes que abrem em leque e assentam no chão sem degrau.

## Erros do estudo a corrigir
- **Galhos entram na copa**: sem forquilha cortada à vista. No estudo as pontas param embaixo da copa, em dois toquinhos; na peça cada galho afunda na massa (a ponta fica dentro dela) e afina com lógica.
- **`#FFE100` só em poucas facetas** (no máximo 8% da área visível da árvore, na face que pega sol); o resto do alto é `#eecb4e` e `#dca833`.
- As massas se apoiam nos galhos: nenhuma copa flutua, nenhuma atravessa a outra de um jeito que pisque (z-fighting).

## Orçamento e gate
Até 350 triângulos e 1 ou 2 chamadas. O gate não tem o tipo "árvore": exporte as partes com fichas próprias (`tronco`, `copa-g`, `copa-p` para as menores) e rode o gate em cada uma; a ficha da árvore inteira vai no estado.md. A copa não encosta no vidro nem na Casa do Mel (folga mínima de 2% H) e lê como guarda-chuva nos 3 ângulos de silhueta. Sabotagens: uma copa erguida 3% H sem galho dentro; metade das faces altas em `#FFE100`.

Confira de trás e do topo também: a câmera gira 25° e a árvore é vista do Quarto a 3,7 m.
