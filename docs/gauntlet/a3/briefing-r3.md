# A3, rodada 3: consertos finais (o dono aprovou a composição)

Você é um construtor novo. Leia `docs/gauntlet/a3/briefing.md`, `briefing-r2.md`, `estado.md`, este arquivo e o código de `src/scripts/prototipo-a3/`. O dono disse: "de resto tá perfeito, perfeito mesmo, eu aprovo". **Só conserte o que está aqui.** Massas, posições, cores, luz, câmeras e medidas não mudam.

## 1. As escadas e as emendas da trilha (o que o dono apontou)
Veja o recorte dele: `docs/gauntlet/a3/retorno-dono-escadas.png`. Hoje a trilha são três atos com duas escadas feitas à parte, e as emendas não casam:
- o patamar de cima da escada de baixo entra torto no segundo trecho, com uma mureta sobrando solta sobre a grama, listras de z-fighting e o meio-fio cortado antes;
- o primeiro trecho da trilha termina antes da escada, com um vão de grama;
- a escada de cima é estreita, com degraus virando pilares altos, torta em relação à trilha, e o último lance não chega à trilha de cima.

Refaça como **uma fita só**: uma linha central contínua (posição e direção), da borda da frente até a porta da Casa do Mel, com a largura variando sem salto. Os degraus são fatias dessa fita: perpendiculares à linha central, da largura dela, sólidos até o terreno, com piso e espelho de proporção constante (o espelho de 3% H ou menos; aumente o número de degraus ou o comprimento do lance se preciso). O primeiro degrau encosta no fim do trecho plano e o último fica no mesmo nível e na mesma direção do trecho seguinte, sem fresta, sem sobreposição e sem peça coplanar. O meio-fio corre contínuo nos trechos planos e vira mureta encaixada nos lances, acompanhando a subida, sem pontas soltas. O terreno se recorta em volta: nada de grama atravessando a trilha nem trilha flutuando.

## 2. Segunda árvore
A copa atravessa o telhado da Casa do Mel (a bola amarela no telhado). Leve a árvore para trás e para a direita, fora da projeção do telhado, ou tire-a e feche a direita com a mata escura. Nenhuma peça atravessa outra.

## 3. Pequenos
- Fendas verticais entre os painéis dos muros: painéis encostados, com junta fina ou contínuos.
- A ponta da sombra do passaporte no tampo está serrilhada.
- A base da plaqueta e o piso: uma linha escura fina embaixo da base em alguns ângulos; confira se é fresta.

## Gate: o que deixou passar
Os 20 testes passaram com a copa furando o telhado e a trilha emendada. Acrescente e prove com sabotagem:
- **interpenetração** entre peças sólidas diferentes (árvore, telhado, colmeia, pedra, muro, escada), com uma lista curta e justificada de contatos permitidos (tronco no terreno etc.);
- **continuidade da trilha**: ao longo da linha central, a 1% de passo, salto de altura de até 1 espelho, giro de até 12 graus por passo, largura sem degrau acima de 5%, e nenhuma fresta maior que 0,3% H entre superfícies consecutivas;
- **z-fighting**: nenhum par de faces de peças diferentes coplanar (menos de 0,05% H) e sobreposto.

## Entrega
`node tools/gauntlet/a3-rodada.mjs 3`, capturas em `docs/gauntlet/a3/rodada-3/` (as mesmas da rodada 2, com a pasta `para-codex/` completa e atualizada), mais `emendas.png`: 4 recortes ampliados (3x) das duas escadas e das emendas, de frente e de cima, antes e depois. Confira também em 390x844. `estado.md` atualizado. Commit, com este arquivo e o recorte do dono.

1 servidor (4407) e 1 navegador; há outro worker na máquina; derrube tudo no fim. Contexto até 45%. Nunca faça push.

worker_done: hash, PASS/FAIL, o que mudou em cada item, qualquer fraqueza que sobrou nas emendas.
