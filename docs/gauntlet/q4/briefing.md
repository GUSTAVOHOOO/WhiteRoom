# Q4: navegação guiada no Quarto

Você é o construtor da navegação. Trabalhe só na sua worktree, que nasceu de `GUSTAVOHOOO/galeria-q23-home` (`0981091`). Nunca faça push. É produto: código limpo e tipado, em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`: "Quarto", "Movimento e toque", "P1 aprovada", "P2 aprovada", "Depois do teste nos celulares"
2. A referência aprovada, que o dono andou no iPhone e disse "tá perfeito, muito bom mesmo": `git show GUSTAVOHOOO/galeria-p2-composicoes:src/scripts/prototipo-p2/navegacao.ts` (inteiro) e, do `controlador-p2.ts` ao lado, as seções de ponteiro, roda, teclado, histórico, interface e o laço de quadro; `docs/gauntlet/p2/briefing.md`, seção "Navegação"
3. `src/scripts/quarto/{modo-quarto,quarto,camera}.ts`, `src/scripts/quarto/vitrines/{index,composicao,medidas,vitrine}.ts`, `src/scripts/palco/tipos.ts`, `src/pages/index.astro`, as regras `quarto-ativo` de `global.css`

## O que construir
A sensação da P2, na home de verdade. Ritmo, curvas, limites e margens da P2 valem; o código é refeito limpo (o da P2 é um protótipo de 1.367 linhas num arquivo só, com painel, composições A/B e modo de teste: nada disso entra).

1. **Quando começa:** no fim da chegada (completa, pulada, `parado`, movimento reduzido). Durante a chegada, clique, toque e tecla continuam só pulando, como hoje; o toque que pulou não aproxima Obra.
2. **Computador:** arrastar olha em volta (35° para os lados, 10° na vertical, limite macio, amortecido); clicar numa Vitrine aproxima; rolar ou setas vão para a próxima e a anterior (um gesto, uma Obra; trava até assentar, inclusive com a inércia longa de trackpad); Esc e o botão Voltar recuam **um nível por vez**. Cursor e destaque discreto ao passar, com o nome da Obra em HTML.
3. **Celular:** tela cheia sem rolagem; arrastar para o lado troca de Obra; tocar aproxima; **nome da Obra enquadrada sempre visível**, com setas como alternativa ao gesto; `pointercancel` tratado; pinça de zoom preservada; alvos de 44 px ou mais; respeita `safe-area` e a barra do navegador que aparece e some.
4. **Aproximação:** cerca de 1 s, termina de frente, Vitrine e Passaporte inteiros, 5 a 8% de margem na **área útil** (desconte o header e a barra do celular). De uma Obra a outra, recua e contorna: folga mínima de 0,25 m de vidro, base e parede. Interromper no meio herda posição e velocidade, sem tranco. Em movimento reduzido, esmaece, sem viagem.
5. **Teclado e leitor de tela:** a lista única `[data-quarto-obras]` que já existe no `<main>` é o caminho: cada Obra é alcançável por Tab, com foco visível na tela (nome e destaque), Enter aproxima, Esc volta e o foco retorna ao item. Mudança anunciada em `aria-live`. Nada duplicado.
6. **Histórico:** aproximar empilha uma entrada na mesma URL (`history.state = { wr: { nivel: 'obra', obra } }`); ir de Obra a Obra **substitui** a entrada, para o voltar sempre levar ao Quarto; o voltar do navegador na visão geral sai do site, como se espera. Recarregar com a entrada empilhada abre na visão geral, sem erro. Tudo isso em `navegacao/historico.ts`, atrás de uma interface pequena.
7. **Gancho da Q5:** com a Obra aproximada, clicar de novo nela ou Enter chama `aoEntrar?.(obra)`, opção que ninguém liga ainda. Sem botão, sem rota, sem link morto.
8. **Parado é parado:** câmera assentada = 0 desenhos por segundo. Em movimento, 0 alocações por quadro no laço (reaproveite vetores), 0 compilações e 0 envios de textura.

Fora da Q4: navbar, Menu de Obras, frase inicial e a porta "Contato" (Q6); rotas e Exposição (Q5); qualidade adaptativa; hora do dia.

## Limites de arquivo (há gente trabalhando ao lado)
- Seu: `src/scripts/quarto/navegacao/` (novo, módulos pequenos: `poses`, `viagem`, `gestos`, `teclado`, `historico`, `interface`, `index`), um componente Astro para a camada HTML (`src/components/NavegacaoQuarto.astro`) com o estilo dele, uma linha no `index.astro`, o ponto de partida no `modo-quarto.ts`, e o **mínimo** para expor o que faltar em `quarto.ts` e `vitrines/index.ts` (só acréscimos, sem reordenar nada).
- **Não toque:** `splash/`, `palco/`, `Header.astro`, `logo-header.ts`, `global.css`, `Base.astro` (q23 ainda fecha o header; a Q5 vai usar `Base.astro` e as rotas), `linhas.ts`, `materiais.ts`, `geometria.ts`, `luz.ts`, `camera.ts`, `parametros.ts`, `vitrines/vitrine.ts` (Q24 está mexendo). Precisou de algo ali? Diga no `estado.md` e contorne.
- `?gate`, `?quarto`, `?vazio`, `?t=` continuam funcionando; a telemetria da navegação só entra por `import()` em URL de gate, como as outras. Nada em `window` fora disso.

## Aparência
A linguagem do site: branco quente, preto, linha fina, texto pequeno e calmo, sem caixa pesada, sem sombra, sem vidro fosco. Computador: só o nome junto da Obra ao passar ou focar, e o Voltar quando aproximado, **sempre no mesmo lugar**. Celular: nome da Obra e duas setas na base, o mínimo. Nada cobre Vitrine nem Passaporte. O header vira transparente na q23: não conte com fundo atrás da logo.

## Gate (`tools/gauntlet/q4-rodada.mjs`, porta 4423, build de produção, 1440x900, 1920x1080 dpr 1,25 e 390x844 dpr 3)
1. Todas as viagens (Quarto para cada Obra, cada par, volta), com `?futuras` também: folga mínima, margem final, 0,0° de frente, duração, suavidade (segunda diferença), interrupção em 15, 45 e 80% sem salto.
2. Gestos reais de ponteiro, roda (pulso único e inércia de trackpad com 40 eventos), toque, `pointercancel`, dois dedos, teclado, voltar do navegador 10 vezes seguidas, cliques rápidos em Obras diferentes (a última vence), girar o aparelho no meio da viagem, aba escondida no meio.
3. Chegada: `t = 0` e a pose final idênticas à `0981091` (0,00% fora da camada HTML); pular com toque não aproxima.
4. 0 desenhos parado; 0 compilações e envios; pior quadro com CPU 4x até 50 ms; 50 viagens sem crescer geometria, textura, programa nem memória JS; bytes a mais na home até 12 KB gzip.
5. Acessibilidade: ordem de Tab, foco visível, `aria-live`, alvos de 44 px, zoom de 200%, movimento reduzido.
6. Sabotagens que têm de reprovar: Vitrine no caminho, roda sem trava, voltar que pula nível, laço que não para.
7. `q1` (`&vazio`), `q2`, `q3`, `t6` continuam como estavam na `0981091` (falhas conhecidas em `docs/gauntlet/q23/rodada-1/notas.md`) (rode os dois lados se algum reprovar e mostre).

Artefatos em `docs/gauntlet/q4/rodada-1/` (até 8 MB): cada Obra aproximada nos 3 tamanhos, visão geral com destaque e com foco, uma folha de quadros por viagem (Quarto para TraceFarm, TraceFarm para PDE, volta) em paisagem e retrato, `notas.md`. **Olhe em tamanho cheio e mexa de verdade:** parece andar numa galeria ou apertar botões?

Máquina compartilhada, memória curta: 1 servidor, 1 navegador, sem gates em paralelo, derrube o que você subiu pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419, 4421 e 4422. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/q4/estado.md` (até 100 linhas). Commits pequenos e verdes, em português, com a linha Co-Authored-By do seu ambiente, se houver. Se o orquestrador avisar que a q23 fechou, mergeie a ponta dela e repita o gate.

## worker_done
Hash; tabela PASS/FAIL; folga mínima e pior quadro; bytes a mais; o que ficou diferente da P2 e por quê; o que precisou e não pôde tocar; as 3 maiores fraquezas.
