# Q1: um renderer só e o Quarto de verdade

Você é o construtor da Q1. Trabalhe só nesta worktree (nasceu da `main`). Nunca faça push. Diferente dos protótipos, **isto vai para o produto**: código limpo, tipado, sem modos de comparação. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/adr/0001`, `0003` e `0004`
2. `docs/decisoes-galeria.md`: "Quarto", "Chegada", "P1 aprovada" e "P2 aprovada"
3. `docs/pesquisa-stack-galeria.md`: 1.4, 3.3 e 3.4
4. `docs/gauntlet/t6/estado.md` (splash em produção) e o código de `src/scripts/splash/` e `src/components/Splash.astro`
5. **A referência aprovada**, sem checkout: `git show GUSTAVOHOOO/galeria-p1-entrada:docs/gauntlet/p1/estado.md` e `git show GUSTAVOHOOO/galeria-p1-entrada:src/scripts/prototipo-p1/<arquivo>` (`parametros`, `cinematica`, `geometria-sala`, `materiais-p1`, `linhas-p1`, `cena-p1`, `controlador`). Configuração aprovada pelo dono: **`sala=planta`, borda macia, `projetor=espesso`**. As capturas de referência você gera rodando o protótipo numa pasta temporária (`git worktree add` fora do repo não; use `git archive GUSTAVOHOOO/galeria-p1-entrada | tar -x` numa pasta temporária e `npm ci` lá, ou copie o `node_modules`).

## Objetivo
1. **Um único `WebGLRenderer` e um único `<canvas>`** para splash e Quarto, parado no DOM fora do `<main>` e fora da overlay da splash, vivo depois que a splash termina.
2. **O Quarto como módulo de produção** (`src/scripts/quarto/`), com a arquitetura, a luz e a câmera de entrada aprovadas na P1.
3. **A home continua idêntica hoje.** O voo da logo até o header só sai na Q2. O Quarto aparece apenas com `/?quarto` (pose final, parado) e `/?quarto=entrada` (toca a entrada depois da montagem, sem o voo), para o gate e para o dono.

## Arquitetura pedida
- `src/scripts/palco/`: dono do renderer, do canvas `[data-palco]`, do tamanho, do dpr, do laço sob demanda (só desenha quando alguém pede), de `pagehide`/`pageshow`, aba oculta e perda/restauração de contexto. Contrato pequeno: quem desenha registra uma **cena ativa** (`quadro(tempo)`, `redimensionar`, `destruir`); trocar de cena não recria contexto.
- A splash passa a usar o palco em vez de criar o seu renderer. O HLR em SVG, o `criarCena` e os modos `/?debug*` continuam funcionando. `destruir()` da splash libera o que é só dela, e nunca o renderer.
- Camadas: o canvas fica atrás do HTML quando a splash acaba, e acima do fundo da splash enquanto ela toca. Cuidado: hoje ele está **dentro** da overlay (`z-20`, entre o fundo e as linhas `z-30`), com `visibility`/`opacity` controladas pela animação, e some com `overlayEl.remove()`. Nenhum quadro piscado na troca, nem no pular, no fallback, no movimento reduzido e no bfcache.
- `src/scripts/quarto/`: `parametros.ts` (só o aprovado), `geometria.ts`, `materiais.ts`, `luz.ts`, `linhas.ts`, `camera.ts` (trajetória determinística `avaliar(t, largura, altura)`), `quarto.ts` (monta e expõe `aplicarEntrada(t)`, `pose final`, `redimensionar`, `destruir`). Sem `?sala`, `?borda`, `?projetor`, sem malhas do projetor fino, sem régua de vitrines, sem telemetria dentro do produto (o gate mede por um módulo carregado só em `/?quarto`).
- Peças do cubo: uma só instância, reaproveitada da splash para o Quarto (mesma geometria; materiais trocados na entrada). Porta e janela como aberturas, por enquanto; a folha da porta, a plaqueta e as Vitrines são da Q3/Q4.
- Contrato pronto para a Q7: cor, intensidade e direção do sol, céu e rebatimento entram por um objeto único (`EstadoLuz`) que pode mudar a cada quadro. Nesta tarefa ele tem um valor só: o aprovado.
- **Sombra congelada** quando nada muda (pose final parada: 0 passes de sombra por quadro).
- `three` e o Quarto não entram no HTML inicial: carregamento por `import()`, como a splash. Meça os bytes (gzip) antes e depois.

## Defeitos da P1 a resolver aqui
- Camadas finas (degraus) na borda macia em dpr 3, visíveis na ponta das manchas em 390x844. Tem de ficar contínua, sem ruído e sem custo acima de +10% por quadro.
- Pontinhos escuros nas emendas das linhas em dpr 3.
- Halo claro de 1 a 2 px na borda superior das paredes durante a descida (t de 0,95 a 1,1 s).

## Gate (`tools/gauntlet/q1-rodada.mjs`, porta 4409)
1. `npm run check` e `npm run build` com 0 erros; console sem erros nem avisos de WebGL.
2. **Splash intacta:** `node tools/gauntlet/t6-rodada.mjs` e `t5-rodada.mjs` passam (adapte só o que for seletor do canvas; não mexa em limite nem em referência). Desktop contra as referências: 0,0000% no trecho até 2,60 s e no pouso.
3. **Quarto igual ao aprovado:** `/?quarto` contra o protótipo com a configuração aprovada, em 1440x900, 1920x1080 e 390x844 (dpr 1, 2 e 3), t = 0; 0,25; 0,5; 0,75; 1,0; 1,25; 1,5: diferença de até 0,5% dos pixels (pixelmatch 0,1), fora as regiões dos defeitos corrigidos, que você lista e mostra em recorte 3x antes/depois.
4. Troca de projeção com até 0,5 px físico e 0% em t = 0; luminância por plano a 60 Hz com degrau de até 6 sRGB (mesma métrica da P1).
5. **Um contexto só:** conte as chamadas de `getContext` com WebGL na página inteira (exatamente 1 canvas) do carregamento ao fim, com pular, movimento reduzido, voltar do histórico e perda de contexto forçada (`WEBGL_lose_context`): tudo redesenha sozinho.
6. Quadro parado: 0 chamadas de desenho por segundo. Memória: entrar e sair do Quarto 20 vezes sem crescer geometrias, texturas e programas (`renderer.info`).
7. Custo por quadro e bytes em tabela, contra a P1 e contra a `main`.
8. Sabotagens que precisam reprovar: segundo renderer criado, cena não destruída, sombra não congelada, sol girado 2 graus.

Artefatos em `docs/gauntlet/q1/rodada-1/` (até 8 MB), com folha de contato em paisagem e retrato.

## Limites
Não mexa em `w.svg`, perfis, cores, coreografia até 2,60 s, logos e favicons. Sem dependência nova. Sem `ClientRouter`. Não traga páginas `/prototipo-*`. Não use WebGPU (os materiais dependem de `onBeforeCompile`). Memória curta na máquina: 1 servidor e 1 navegador por vez, sem gates em paralelo; derrube tudo no fim e apague a pasta temporária. Instale antes: `npm ci` na raiz e em `tools/gauntlet`.

Contexto até 45%: divida em commits pequenos, nesta ordem: (a) palco e splash sobre ele, com os gates T5/T6 verdes; (b) Quarto parado; (c) entrada; (d) defeitos. Se apertar, pare ao fim de uma etapa verde, escreva `docs/gauntlet/q1/estado.md` (até 100 linhas: arquitetura, decisões, o que falta, como rodar) e avise. Um construtor novo continua de lá. Commits em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; mapa dos módulos em 10 linhas; bytes e custo por quadro antes/depois; o que ficou para a Q2; as 3 maiores fraquezas.
