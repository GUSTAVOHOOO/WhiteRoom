# P1, rodada 3b: a sala precisa ser maior (prioridade, antes da luz)

## O que o dono disse
"A sala tá muito pequena. Vamos ter que mudar a perspectiva: quando ele entra no cubo, a sala tem que ficar mais aberta, como se tivesse mais sala, como se o cubo fosse maior, senão não vão caber as obras."

A sala ampla deixa de ser teste e vira o **padrão**. O cubo com as proporções atuais fica em `?sala=cubo`, só para comparar.

## O que fazer
1. Durante a descida, o interior se abre: visto de fora, o cubo é o da logo; ao entrar, a sala é muito maior do que parecia. Dois recursos, que podem se combinar:
   - **o visitante fica menor**: olhos mais baixos em relação à parede, com a mesma geometria (o cubo parece maior e as paredes, altas);
   - **a planta cresce**: as paredes do fundo se afastam de forma contínua enquanto a câmera desce, sem mudar a proporção da porta e da janela (elas mudam de lugar e de tamanho relativo, não de forma).
2. Compare três candidatos em `?sala=`: `menor` (só o visitante menor), `planta` (só a planta) e `mista`. Escolha o padrão e justifique com imagem. Todos precisam ler como o interior da mesma logo: canto do fundo, porta à esquerda, janela à direita e topo aberto.
3. **Régua das obras**: `?vitrines` mostra 6 caixas cinza com base e vidro simples (4 Obras, a 5ª e uma da casa), na escala de uma pessoa. Se os olhos estão a 1,60 m, cada Vitrine tem 1,0 a 1,4 m de largura, 1,5 a 1,9 m de altura total, e entre elas há pelo menos 1,5 m de passagem. Na chegada, as 4 primeiras devem ser localizáveis em 1440x900, e pelo menos 2 em retrato sem girar. É só régua: a composição será a P2.
4. Alvo: piso útil equivalente a pelo menos 9 x 9 m nessa escala (meça e informe), com vazio no primeiro plano. FOV até 68° em paisagem e 80° em retrato.
5. O crescimento não pode parecer truque: sem salto, sem parede que escorrega parada na tela, sem textura ou linha esticando. Comece a crescer quando o W e o R já passaram do meio da tela ou saíram dela, e acabe antes de a cabeça terminar de subir. Gate: posição projetada dos cantos do Quarto a 60 Hz sem degrau, e porta e janela com a proporção constante (erro até 1%).
6. A câmera não atravessa parede em momento algum, e as paredes W e R, que ficam atrás, acompanham (o sol entra por elas).
7. Mesmo quadro de t = 0 da splash (0% de pixelmatch).

Depois disso, siga `briefing-r3.md` a partir do item 1 (luz), já na sala nova. Se o contexto apertar, entregue a sala com o modelo de luz do item 1 e diga o que falta.

Acrescente à entrega: prancha `comparacao-sala.png` (cubo, menor, planta, mista) com e sem `?vitrines`, em 1440x900 e em 390x844.
