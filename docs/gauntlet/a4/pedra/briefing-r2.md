# A4 pedra, rodada 2: a forma é a do estudo

Compare `comparar-a4.png` em tamanho cheio. A peça virou uma **gema**: um pentágono grande de frente, rodeado por um friso de facetas iguais, quase simétrica e arredondada embaixo. O dono aprovou outra coisa (estudos B e A). As pequenas, na Vitrine, parecem lascas em pé.

## O que o estudo tem e a peça não tem
1. **Massa deitada:** silhueta mais larga que alta (no B, cerca de 1,6:1 na vista de três quartos), com a ponta esquerda baixa e o alto deslocado para a direita. Apoio largo no chão; nada de fundo de ovo.
2. **O corte** é um plano longo, em diagonal, da ponta esquerda baixa ao alto direito. Não é um pentágono de frente para a câmera.
3. **A cintura:** uma quebra quase horizontal a uns 40% da altura, e embaixo dela triângulos e trapézios **grandes e alternados** (escuro, médio, escuro em diagonal, claro). As diagonais escuras são facetas reais viradas para baixo.
4. **Poucas facetas, de tamanhos muito diferentes:** uma enorme, três ou quatro médias, o resto pequeno.

## Como
Abandone o recorte por semi-espaços sorteados. **Modele à mão**: 10 a 14 vértices escritos como coordenadas, lidos do estudo B na vista de três quartos (e fechados atrás com bom senso), e a lista das faces. O protótipo da A3 já tinha essa cintura: o estudo nasceu dele, fundindo facetas. Pode haver uma leve concavidade na cintura, se for ela que dá a diagonal escura; a regra do casco convexo do briefing cai.

Depois, um segundo conjunto para o A (mais cheio). As sementes só **misturam** os dois (interpolação vértice a vértice), espelham, giram e esticam até 12%: continuam a mesma pedra. As pequenas usam a mesma forma com menos vértices, sempre deitadas (largura de pelo menos 1,35 vez a altura, medida e reprovada por semente).

## Conferência nova
Sobreponha a silhueta da peça (mesma câmera de três quartos, mesma escala) à do estudo B: interseção sobre união de pelo menos 0,85, e mostre as duas sobrepostas em `comparar-a4.png`. Conte as facetas visíveis nessa vista: até 2 a mais que as do estudo. Sabotagem: a pedra da rodada 1 tem de reprovar nas duas medidas.

Caixa de 8% H de altura mantida; se a largura precisar mudar para a proporção do estudo, até 14% H, sem colidir com nada. Mesmos gates de antes. Regrave em `rodada-2/`, estado.md, commit (com este briefing). Porta 4416, 1 navegador, derrube tudo. Nunca faça push. worker_done: hash, tabela, IoU, as 2 diferenças que sobraram.
