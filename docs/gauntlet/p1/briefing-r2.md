# P1, rodada 2: revisão do orquestrador

A rodada 1 (dc22a7f) está tecnicamente sólida: troca de projeção, dolly zoom, trajetória, pular e movimento reduzido ficam como estão. O FAIL honesto foi bem-vindo e a varredura convence: um sol real não escreve as duas letras. Olhei as capturas e ficaram estes pontos, em ordem de importância. Faça nesta ordem; se o contexto apertar, pare depois do item completo, atualize estado.md e entregue.

## 1. Variante C: sombra coreografada (nova, vira o padrão)
- Problema da A: o piso vira uma massa cinza e ninguém lê W nem R.
- Problema da B: lê bem, mas parece texto impresso, alinhado à tela, solto das paredes. E as paredes continuam com a sombra real do R, que contradiz o piso.
- O dono já decidiu "sol coreografado": a hora define cor, comprimento e um arco limitado de direção, e as letras leem sempre (docs/decisoes-galeria.md, "Hora do dia"). A C é isso.
- Como deve parecer: luz entrando pelos recortes. Duas sombras que dão a impressão de vir das paredes W e R: inclinadas, com o pé das letras do lado do visitante e o topo apontando para o canto do fundo, deformadas como sombra oblíqua (cisalhadas e alongadas), não retangulares nem paralelas à tela. O W à esquerda e o R à direita da diagonal, sem se tocar, e os dois com a mesma inclinação aparente de sol.
- Técnica livre, por exemplo: projetar os perfis w.svg e r.svg com espessura zero, cada um com uma correção de direção e de origem, e recortar por máscara no piso. A posição da sombra tem de ser função contínua da direção do sol (para a chegada e para a hora do dia em Q7) e viajar na descida, sem aparecer por esmaecimento parado.
- Paredes: nada que contradiga o piso. Sem a sombra real das letras nas paredes do fundo; mantenha 2 tons duros coerentes com um sol atrás do visitante (por exemplo, uma parede um pouco mais escura que a outra e os batentes de porta e janela). As faces internas de W e R visíveis nas laterais também.
- A maior parte do piso e das paredes fica clara: é um quarto branco.
- Meta: cada letra com pelo menos 85% dentro do quadro e do piso em 1440x900, 1920x1080 e 390x844, hastes separadas, W e R sem se tocar. Mantenha ?variante=a e ?variante=b para comparar.

## 2. Linhas
- Em 0,25 s aparecem linhas que a logo não tem: emenda vertical na face ocre do R (quina) e outra linha vertical à direita; emendas no topo branco; e uma caixa fantasma à direita do bojo, onde a logo é vazia. Só arestas reais e visíveis: sem emendas entre malhas coplanares, e o que a máscara esconde não desenha linha.
- O contorno grosso (5,5 px) some em 0,12 s e vira linha de 1 px: perde peso de repente. Use linhas grossas 3D (LineSegments2, que funciona com PerspectiveCamera) começando com a espessura do contorno da logo e afinando de forma contínua até a linha fina do Quarto, sem quadro em que o peso caia de repente. Em t=0 o quadro continua igual ao da splash.
- Meça: a cobertura de pixels escuros de contorno por quadro, amostrada a cada 1/60 s de 0 a 0,6 s, sem degrau (defina o limite).

## 3. Enquadramento final
- Experimente olhos mais baixos (0,20 a 0,30 da altura) e FOV menor: 94° em retrato deforma, e o Quarto vai receber 4 a 6 Vitrines, então precisa parecer amplo. Porta e janela reconhecíveis, canto do fundo e um pouco do topo aberto visíveis também em paisagem, se for possível sem perder a leitura das letras. Registre em estado.md a comparação com imagens pequenas de 3 candidatos, e escolha um.

## Entrega
Gate atualizado e executado com `node tools/gauntlet/p1-rodada.mjs 2` (as 3 variantes na legibilidade; a C é a julgada), folhas de contato novas com a C, captura final da C nos 3 formatos, check e build com 0 erros, commit. Mesmos limites do briefing.md. Abra e olhe as suas imagens antes de terminar. No worker_done: hash, tabela PASS/FAIL, parâmetros finais e as 3 maiores fraquezas visuais.
