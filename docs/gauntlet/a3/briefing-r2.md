# A3, rodada 2: composição que convence

A técnica da rodada 1 está boa (gate, medidas, organização por peça). O orquestrador olhou as imagens em tamanho cheio e **não** vai mostrá-las ao dono ainda: parecem tela de jogo genérica, e não miniatura de museu. Continue na mesma worktree. O `briefing.md` segue valendo. Reabra `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-low-poly/04-tracefarm-terrario-alto.png` e deixe-a ao lado da sua captura: o alvo é aquela riqueza de massas e aquele caminho que sobe, com o conteúdo da prancha.

## Problemas, em ordem de importância
1. **A trilha não é um caminho.** Em `aproximacao-cor.png` ela é uma tábua solta na frente, some atrás da colmeia da frente, vira três degraus, reaparece como um cotovelo, some e termina em quatro tijolos soltos no ar ao lado do barranco. O S não se lê. Os 96,91% vêm de uma linha central; não provam leitura.
   - Uma única fita contínua, mais larga (8 a 10% H na frente, afinando até 6% H lá em cima), encaixada no terreno (nível ou rebaixada, nunca tábua por cima), em S amplo que usa a largura da Vitrine, da borda de vidro da frente (chega na plaqueta) até a porta da Casa do Mel.
   - Escadas encaixadas em recortes do barranco, com espelho e laterais, da largura da trilha.
   - Nenhuma peça na frente dela na câmera de aproximação: tire a colmeia da frente do caminho.
   - Métrica nova: a largura visível da fita em 48 seções, com pelo menos 80% da largura visível em 90% das seções, e nenhum trecho interrompido. Olhe com os olhos semicerrados: ela é a forma clara mais longa da imagem.
2. **O terreno é uma pilha de tampos de mesa.** Curvas de nível de verdade, com borda em facetas, bojos e reentrâncias, taludes inclinados em alguns pontos e muro baixo de pedra em outros (planos grandes, não pedrinhas). O bloco avançado da direita, com o canto em chanfro, fica estranho. A água está por cima dos estratos, com um bloco azul saindo na frente: ela é uma **lâmina rebaixada** num bolsão do terreno, com margem de pedra ou terra em volta e, no corte do vidro, uma faixa fina de água sobre o fundo de terra.
3. **Está vazio e espalhado por igual.** Colmeias e arbustos do mesmo tamanho distribuídos como peças num tabuleiro. Faça grupos: 2 colmeias juntas embaixo, 1 no meio do caminho, 2 perto da Casa; massa escura de mata baixa atrás (fundo-esquerda e fundo-direita) em 3 alturas, para o Mini-mundo ter fundo e o olho ficar dentro; arbustos médios assentando o ipê e a Casa. Uma segunda árvore pequena (até 28% H) atrás da Casa do Mel, para fechar a direita. O topo da Vitrine continua com vazio, mas o meio não pode ser um buraco.
4. **O ipê está fraco.** Tronco de poste, três galhos retos, flores que parecem almofadas pontudas. Tronco grosso na base, curvo, inclinado para dentro, bifurcação baixa; copa de 3 massas grandes facetadas em guarda-chuva. Amarelo como **faces** do alto da copa (degraus de mel `#eecb4e`/`#dca833` com poucas faces `#FFE100`), sem objetos colados.
5. **Cor e luz.** O preto-esverdeado do passaporte, o telhado e a frente da base estão muito mais escuros que a paleta: a luz vem tão de cima e de lado que as faces da frente ficam sempre na sombra. Traga o sol mais para a frente (azimute perto de 35 a 45° à direita do visitante, elevação perto de 45°) e suba o preenchimento, até a capa do passaporte de frente ficar a ΔE OKLab de no máximo 0,05 de `#27553b` e a frente da base ler como **branco** (L de pelo menos 0,90; o topo mais claro que a frente). A sombra continua com matiz azulado. A luz da janela estoura e lava a parede inteira: deixe só o plano `#FFF4D2` e um halo pequeno. A Casa do Mel é caiada, quase branca, e não cinza.
6. **Passaporte.** De frente e em três quartos a silhueta é um retângulo. Abra a capa uns 10 a 15°, com o miolo creme visível e a folha amarela como uma lâmina fina que escapa, e não uma segunda capa amarela. Título e linhas como planos chapados de até 0,2% H de espessura, e não barras em relevo. Hexágono e anel do selo contínuos (um `Shape` com furo). Selo: folhas simples com contorno de folha.
7. **Marcos de lote.** Parecem postes de jogo. Placas baixas de pedra clara com uma faixa amarela, encostadas na trilha.
8. **Enquadramento.** Em 1440x900 a Vitrine ocupa pouco mais de um terço da largura: mantenha as margens verticais pedidas, mas confira se 5% bastam. Em 390x844 suba o conjunto para o centro óptico e use melhor a largura.

## O que não muda
Medidas da tabela, vidro, orçamento, escopo de arquivos, base e câmeras. Continua sendo protótipo de volumes: simplifique as peças, não as massas.

## Como trabalhar
Faça 1, 2 e 3 **primeiro em cinza** e olhe a captura de aproximação. Só passe à cor quando a composição em cinza responder sozinha: por onde eu entro, para onde vou, o que é principal. Depois 4 a 8.

## Entrega
Gate rodada 2 (`node tools/gauntlet/a3-rodada.mjs 2`) com as métricas novas (largura visível da trilha, ΔE da capa, L da base) e as sabotagens; mesmas capturas em `docs/gauntlet/a3/rodada-2/`, mais `antes-depois.png` (rodada 1 x rodada 2 na aproximação, cinza e cor). `estado.md` atualizado. Commit, incluindo este arquivo. 1 servidor e 1 navegador, derrubados no fim. Contexto até 45%: se apertar, pare depois do item completo e diga o que falta.

worker_done: hash, PASS/FAIL, o que mudou por item (uma linha cada), as 3 maiores fraquezas.
