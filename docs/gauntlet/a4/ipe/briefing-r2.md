# A4 ipê, rodada 2: esculpir a partir do estudo

Olhe `comparar-a4.png` em tamanho cheio, peça e estudo. A peça virou três **cogumelos**: base plana escura igual em volta, parede em faixa e topo arredondado. O dono aprovou outra coisa. Hoje ela está pior que o protótipo, e na folha ela nem está no mesmo ângulo do estudo.

## O que o estudo tem (leia a imagem, plano por plano)
**Copa principal (direita, alta)**
- É uma lasca larga e inclinada: cerca de **2,4 vezes mais larga que alta**, subindo da esquerda baixa para a direita alta, com o ponto mais alto a 3/4 da largura e um bico à direita.
- Em cima, **5 a 7 planos grandes**, em diagonal, com arestas longas que atravessam a massa inteira. Uma ponta de mel desce pela frente e corta o oliva.
- Oliva: 4 a 5 planos grandes de tons diferentes, com a borda de baixo **recortada**: um entalhe fundo à esquerda, uma saliência no meio, um dente à direita.
- Verde-mata: a barriga **não é um anel**. Aparece em faixa de altura variável, some num trecho e afunda no entalhe.

**Copa da esquerda:** mesma linguagem, menor, um pouco mais baixa, encosta por trás da principal e tem um degrau na frente. **Terceira:** pequena, atrás e entre as duas, quase só oliva.

**Tronco:** esguio. Base larga com **4 ou 5 raízes com dois segmentos cada** (sobem, dobram e pousam), torção em planos longos, um claro e um escuro lado a lado, cintura na metade, bifurcação em **V aberto e nítido** com vão de céu: um galho reto e longo à esquerda, o principal à direita, um terceiro fino entre eles. Largura do tronco no meio: cerca de 1/9 da largura da copa.

## Como
1. Ponha a câmera de três quartos **igual à do estudo** (a de `entrada-cor.png`, que gerou o estudo) e trabalhe nessa vista.
2. **Escreva os vértices à mão**, lidos do estudo (coordenadas na imagem mais uma profundidade escolhida), em três polígonos por copa: crista, linha mel/oliva e barriga, com pontos **que não se alinham** entre si. Nada de anéis com o mesmo número de pontos, saia homotética ou perfil girado. Feche por trás com o mesmo critério (a câmera gira 25°).
3. Cor por plano, como no estudo: cada faceta grande tem o seu tom da paleta. Sem listra vertical de mel descendo numa face oliva qualquer.
4. `#FFE100`: até 14% da área visível da copa (o briefing dizia 8% da árvore; no estudo o amarelo é o que faz ser ipê). Galhos continuam entrando na copa.

A altura continua 58% H. A largura pode ir a 48% H se o vidro e a Casa permitirem (folga de 2% H); se não couber à esquerda, desloque as massas para a direita dentro da peça. Até 420 triângulos.

## Conferência nova
- Na vista do estudo, sobreposição das silhuetas com escala e base alinhadas: interseção sobre união de pelo menos 0,82, **e** por massa (principal, esquerda, tronco com galhos) de pelo menos 0,72. Mostre as sobreposições.
- Largura sobre altura da copa principal entre 2,1 e 2,7. Vão de céu visível entre os galhos.
- Barriga: altura da faixa escura varia pelo menos 3 vezes entre o ponto mais fino e o mais grosso.
- A peça da rodada 1 tem de **reprovar** nas três.
- Gates de antes continuam (fendas, degenerados, determinismo, colisões, paleta). Se os ângulos ou o 60/30/10 reclamarem por causa da forma do estudo, a forma ganha: mostre o FAIL e proponha o número.

Compare em tamanho cheio e corrija as 3 maiores diferenças, até três voltas. Regrave em `rodada-2/`, `comparar-a4.png` **no mesmo ângulo e tamanho do estudo**, estado.md, commit (com este briefing). Porta 4411, 1 navegador, derrube tudo. Nunca faça push. worker_done: hash, tabela, as IoU, as 2 diferenças que sobraram.
