# Q2 + Q3 juntas: a home com Vitrines

Você é o construtor da integração. Trabalhe só na sua worktree, que nasceu da branch da Q2 (`c6857de`). Nunca faça push. É produto: código limpo e tipado, em português, com os termos do `GLOSSARY.md`.

## Leia primeiro
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`, de "P1 aprovada" ao fim
2. `docs/gauntlet/q2/{briefing,estado}.md`, `docs/gauntlet/q3/briefing.md` e, na branch da Q3, `git show GUSTAVOHOOO/galeria-q3-vitrines:docs/gauntlet/q3/{briefing-r2.md,rodada-2/notas.md}`
3. `src/scripts/{palco,quarto,splash}` das duas branches

## Passos (commits pequenos e verdes, nesta ordem)
1. `git merge --no-edit main` (traz este briefing) e depois `git merge GUSTAVOHOOO/galeria-q3-vitrines` (use o commit `551cbad`: a worktree dela está sendo lida por um analista, não mexa lá). Conflitos esperados e pequenos em `quarto.ts` e `modo-quarto.ts`. A telemetria das Vitrines segue a regra da Q2: `import()` só em URL de gate.
2. **Pré-aquecimento com Vitrines:** a Q2 prepara o Quarto no carregamento com peças emprestadas da splash; as Vitrines têm de entrar nesse preparo (programas, texturas das plaquetas já enviadas à GPU, sombra e momentos), e não na troca. Na descida inteira, 0 compilações, 0 envios de textura e nenhum quadro acima de 50 ms com CPU 4x (2,5 a 4,4 s), em desktop e em 390x844 dpr 3. Hoje, sem isso, as Vitrines somam uns 130 ms à troca. `t = 0` continua 0,0000% diferente da splash, e as peças emprestadas voltam exatamente como estavam.
3. **Só a entrada A (sobem).** O dono escolheu. Remova `esmaecem`, `ModoEntradaVitrines`, `usarEsmaecimento`, `?vitrines=`, opacidade de entrada e materiais transparentes que só serviam a ela, `aplicarOpacidadeEntrada` se ficar sem uso, e o comentário de sabotagem em `vitrine.ts`. Sem parâmetro morto.
4. **Sombra de contato:** hoje ela cresce antes de o pedestal chegar ao piso e vira uma **caixa escura dentro do vidro** (TraceFarm, t = 1,20 a 1,28 s; veja `sobem` em `t = 1,26`). Ela só pode existir embaixo de corpo opaco que já cruzou o piso, e cresce com ele. Confira as quatro Vitrines de 0,96 a 1,50 s, um quadro a cada 1/60 s: nenhum retângulo escuro sem corpo em cima.
5. **Pouso do passaporte mais calmo** (pedido do dono): em vez de cair 2,25 m em 0,18 s, desce de no máximo 0,45 m acima do repouso, em 0,34 s ou mais, com saída suave, e é a última coisa a parar, até 1,62 s (pode passar do fim da câmera; nada mais se mexe depois). Nasce sem estalo: sugestão, surge subindo de dentro do topo da Vitrine ou crescendo do repouso; escolha o que parecer físico e não fantasma, e diga por quê. Sem furar o vidro e sem sombra solta no ar.
6. **Vitrines futuras** (5ª Obra e 2 da casa): só são criadas com `?futuras`.
7. A lista escondida `[data-quarto-obras]` e o `<main>` escondido da Q2 repetem os nomes das Obras para o leitor de tela: fique com uma lista só.
8. **Header transparente no Quarto (decisão do dono):**
   - Com o Quarto na tela (`quarto-ativo`, depois da splash), o header não tem fundo, desfoque nem linha de baixo: só a logo e o nome WhiteRoom por cima da sala. A sala aparece inteira até o topo da tela.
   - Na versão simples em HTML (sem WebGL, falha, 10 s) e em qualquer outra página o header continua como hoje, 0,0000%.
   - Surge sem estalo: a logo se desenha em traço como já faz e o nome entra junto; nada de faixa branca aparecendo no meio da descida.
   - Toque e clique passam para o canvas onde não há logo nem link. CLS 0; posição e tamanho da logo e do nome iguais aos de hoje.
   - Legibilidade: contraste do nome e do contorno da logo contra a sala de pelo menos 7:1, medido nos pixels atrás do texto em 1440x900, 1920x1080, 390x844 e 844x390, parado e nos quadros da descida em que o header já aparece.
   - Gate: no item "header final" da Q2, compare a logo e o nome (recorte sem fundo) com o de hoje, e o restante da faixa com o Quarto sem header (0,0000%). Sabotagem: fundo branco de volta reprova.
   - Capturas: chegada final em paisagem e retrato antes e depois.

Não mexa em trajetória, duração da câmera, luz, sombra do W e do R, linhas do cubo, composição, blocos, vidro e header: um analista está medindo defeitos na passagem da splash para a sala (riscos nas emendas, contorno, sombras) e isso será a rodada seguinte.

## Gate
`q2-rodada.mjs` e `q3-rodada.mjs` adaptados à home com Vitrines (o da Q2 compara a descida com a Q1 em `?vazio`; nenhum limite afrouxado; liste o que mudou), `q1-rodada.mjs` com `&vazio`, `t6-rodada.mjs`. Novos, em `tools/gauntlet/q23-rodada.mjs` (porta 4419):
1. Engasgo: quadros de 2,5 a 4,4 s, 5 voltas, CPU 1x e 4x, desktop e celular, contra a mesma medida da Q2 sozinha (`git archive` em pasta temporária), intercaladas.
2. Compilações e envios de textura entre 2,55 e 4,40 s: 0.
3. Contato sem caixa escura (item 4), com a `551cbad` reprovando.
4. Passaporte: velocidade máxima, sem salto na segunda diferença da posição, 0 interpenetração, última parada até 1,62 s.
5. Todos os caminhos de exceção da Q2 com Vitrines no estado final; parado, 0 desenhos por segundo; 10 idas e voltas estáveis; bytes da home antes e depois.

Artefatos em `docs/gauntlet/q23/rodada-1/` (até 8 MB): folha densa de 2,40 a 4,40 s (paisagem e retrato), a chegada final nos dois formatos, `contato-antes-depois.png`, `notas.md`. **Olhe em tamanho cheio.**

Máquina compartilhada: 1 servidor, 1 navegador, sem gates em paralelo, derrube o que você subiu pelo PID da porta, nunca `taskkill` por nome. As portas 4413 e 4414 são do dono: não derrube. Se um gate antigo usa uma delas, rode na 4419 por variável ou parâmetro. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/q23/estado.md` (até 100 linhas). Commits em português, com a linha Co-Authored-By do seu ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; pior quadro e bytes antes e depois; como o passaporte entra agora; as 3 maiores fraquezas.
