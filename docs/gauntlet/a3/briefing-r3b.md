# A3, rodada 3b: a luz aprovada voltou atrás

A trilha e as escadas ficaram ótimas: não mexa mais nelas. Mas a troca para `VSMShadowMap` quebrou a luz que o dono aprovou. Compare `rodada-2/perto-cor.png` com `rodada-3/perto-cor.png`: uma mancha escura grande, de borda reta, cobre a copa do ipê (amarelo virou mostarda), o tronco, as colmeias de trás e metade do telhado; no piso, atrás e à esquerda, aparece um retângulo de sombra que não é de objeto nenhum (veja `topo-cor.png`). As árvores de trás também escureceram.

## Conserte
1. Ache a **causa** (diga qual é no estado.md): borda do frustum da sombra, plano do tampo ou do vidro projetando sombra, vazamento do VSM. Não compense com intensidade de luz.
2. Volte o resultado à luz da rodada 2. Se o VSM não servir, volte ao tipo de sombra anterior e suavize só a ponta da sombra do passaporte no tampo por outro caminho.
3. Passaporte, vidro e tampo só projetam o que projetavam na rodada 2.

## Gate (faltou isto)
Regressão de cor contra a rodada 2, na aproximação e no perto (1440x900, cor e cinza): média de ΔE OKLab até 0,01 e 99% dos pixels até 0,03, com máscara nas áreas que mudaram de propósito (trilha, escadas, muros, segunda árvore, mata da direita, sombra do tampo). Mostre a imagem da máscara e da diferença. Sabote com a sombra VSM atual e mostre o FAIL.

Regrave tudo em `docs/gauntlet/a3/rodada-3/` (inclusive `para-codex/`), gate inteiro verde, commit. 1 servidor, 1 navegador, derrubados no fim. Nunca faça push. worker_done: hash, causa, números da regressão.
