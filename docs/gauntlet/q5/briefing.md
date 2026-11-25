# Q5: rotas com o 3D vivo e carregamento aos poucos

Você é o construtor das rotas. Trabalhe só na sua worktree, que nasceu de `GUSTAVOHOOO/galeria-q23-home`. Nunca faça push. É produto: código limpo e tipado, em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/adr/0003` e `0004`; `docs/decisoes-galeria.md`: "Chegada", "Passagem", "Exposição", "Plataforma", "Movimento e toque"
2. A referência testada e aprovada em iPhone 13 e Redmi Note 9S: `git show GUSTAVOHOOO/galeria-p3-rotas:src/scripts/prototipo-p3/{rota,splash,exposicao,obras,iniciar}.ts` e `docs/gauntlet/p3/estado.md` na mesma branch
3. `src/layouts/Base.astro`, `src/pages/index.astro`, `src/scripts/splash/controlador.ts`, `src/scripts/palco/`, `src/scripts/quarto/modo-quarto.ts`

## O que construir
1. **Páginas reais do Astro:** `/obras/<slug>/` para as quatro Obras (TraceFarm, PDE Solver Studio, SETAC² 2026, Clipes), `404` e o Quarto em `/`. A Exposição aqui é só a casca: `<main>` com `h1`, uma linha de situação ("Exposição em preparação"), voltar ao Quarto e próxima Obra. Sem texto inventado sobre o projeto: a Exposição de verdade é da fase 4. Uma fonte só para os dados das Obras, a mesma que as Vitrines usam.
2. **Roteador** em `src/scripts/rotas/`, sobre a Navigation API, trocando só `<main>`, `<title>`, `lang` e a descrição. O `<canvas>` nunca sai do lugar e o contexto WebGL é o mesmo do começo ao fim. Cancela a navegação anterior (cliques rápidos, voltar no meio), cai para carga normal em erro de rede ou destino sem `<main>`, trata `#hash`, `target`, modificadores, download, outra origem, `reload`.
3. **Sem Navigation API:** carga normal com a marca em `sessionStorage`, para a volta não repetir a splash. O modo `push` da P3 **não** entra.
4. **Splash:** toca em todo carregamento da home; link direto para Obra mostra só a barra de carregamento; volta ao Quarto nunca repete a splash. A lei da home continua: a montagem até 2,60 s não muda em nada.
5. **Carregamento aos poucos:** no link direto para Obra, o texto aparece antes do 3D; Three, Quarto e Vitrines só baixam depois, ociosos, e prontos quando o visitante volta ao Quarto (entra já pousado, sem splash, sem engasgo). Quem está no Quarto tem a página da Obra enquadrada pré-buscada quando a rede não é econômica.
6. **Passagem neutra**, atrás de uma interface pequena (`iniciar`, `promessaTroca`, `promessaFim`, `cancelar`) que a fase 4 vai substituir por Obra: cerca de 0,8 s na ida e 0,6 s na volta, o Quarto esmaece para o papel e a Exposição aparece; na volta, o Quarto reaparece como estava. Cancelar no meio volta ao estado certo, sem página morta. Movimento reduzido: troca direta com esmaecimento curto.
7. **Pausa e retomada:** com a Exposição aberta, 0 desenhos por segundo; `pagehide`, `visibilitychange`, `pageshow` persistido e `webglcontextlost`/`restored` tratados. Na volta, o primeiro quadro já está certo: nada de canvas branco, clarão ou câmera pulando.
8. **Foco e leitura:** `h1` ao entrar; ao voltar, o item da Obra na lista `[data-quarto-obras]`; `aria-live` uma vez só; Esc volta um nível; rolagem restaurada no voltar.

### Três erros da P3 que não podem vir
- `origem` igual ao destino na volta (a URL já mudou quando o `popstate` chega): guarde a página anterior em estado próprio.
- Limpar a Exposição **antes** de a troca estar garantida: cancelada no meio, a página ficava viva sem nada montado. Desmonte só no instante da troca, ou remonte ao cancelar.
- Caminho do 404 dentro de HTML por texto: use `textContent`. A hospedagem responde a página 404 real; não monte HTML na mão.

## Contrato com a Q4 (navegação no Quarto, outra worktree, ao mesmo tempo)
- Dela: `src/scripts/quarto/navegacao/`, `src/components/NavegacaoQuarto.astro`, o ponto de partida em `modo-quarto.ts`. **Não toque nesses.**
- Ela empilha `history.state = { wr: { nivel: 'obra', obra } }` **na mesma URL**. O seu roteador ignora navegação com o mesmo caminho e `state.wr`, e nunca apaga esse estado.
- Ela tem a opção `aoEntrar?.(obra)`. Você expõe `entrarNaObra(id)` em `src/scripts/rotas/index.ts`; quem liga as duas é o orquestrador, na integração. Para testar sozinho, use os links da lista do `<main>` (cada Obra da lista aponta para `/obras/<slug>/`).
- Ao sair do Quarto você chama `pausar()` e, ao voltar, `retomar()`: defina essa interface pequena em `rotas/` e implemente-a sobre o palco; a Q4 vai se pendurar nela depois.

**Não toque:** `quarto/linhas.ts`, `materiais.ts`, `geometria.ts`, `luz.ts`, `camera.ts`, `parametros.ts`, `quarto/vitrines/` (Q24 está lá), `global.css`, `Header.astro`, `logo-header.ts` (header transparente sendo feito agora; estilo novo vai no componente da página). Em `controlador.ts` e `modo-quarto.ts`, só o mínimo e só acréscimos. Precisou de algo fora disso? Diga no `estado.md`.

## Gate (`tools/gauntlet/q5-rodada.mjs`, porta 4424, build de produção, desktop e 390x844 dpr 3)
1. 20 idas e voltas: mesmo `<canvas>`, mesmo contexto, 0 perdas, 0 compilações depois da primeira, memória e ouvintes estáveis, pior quadro com CPU 4x até 100 ms (meta 50).
2. Voltar nunca sai do site antes da hora; clique duplo em Obras diferentes termina na última; voltar no meio da Passagem; avançar; voltar duas vezes rápido; Esc; recarregar na Obra; abrir em aba nova.
3. Depois de **cada** cancelamento, a página atual está montada, com foco, sem `inert`, e clicável.
4. Splash: conta as execuções em home, volta, link direto, reload, bfcache (`persisted`), com e sem Navigation API (apague `window.navigation` antes do carregamento).
5. Link direto com 3G lento: `h1` visível antes de qualquer byte do Three; volta ao Quarto sem splash e sem quadro acima de 50 ms (CPU 1x).
6. Canvas depois da volta: compare a captura com a de antes (0,0% fora do HTML), inclusive depois de aba oculta, rotação e contexto perdido.
7. 404 com caminho `/<img src=x onerror=...>/` não injeta nada.
8. Sem JS e sem WebGL: todas as páginas lidas e navegáveis. HTML válido, `title` e descrição próprios, `lang`.
9. Bytes: home até 8 KB gzip a mais; página de Obra sem Three no caminho crítico.
10. Sabotagens que reprovam: recriar o canvas, repetir splash na volta, desmontar antes da hora, `innerHTML` no 404.
11. `q1` (`&vazio`), `q2`, `q3`, `q23`, `t6` como estavam na base (rode os dois lados se algum reprovar).

Artefatos em `docs/gauntlet/q5/rodada-1/` (até 5 MB): folha de quadros da ida, da volta e de um cancelamento, a Exposição casca nos dois formatos, o 404, `notas.md`. **Olhe em tamanho cheio.**

Máquina compartilhada, memória curta: 1 servidor, 1 navegador, sem gates em paralelo, derrube o que você subiu pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419, 4421, 4422 e 4423. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/q5/estado.md` (até 100 linhas). Commits pequenos e verdes, em português, com a linha Co-Authored-By do seu ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; pior quadro; bytes; como cada um dos três erros da P3 ficou resolvido; o que a integração com a Q4 precisa; as 3 maiores fraquezas.
