# Q2: a chegada de verdade

Você é o construtor da Q2. Trabalhe só nesta worktree (nasceu da `main` já com a Q1). Nunca faça push. É produto: código limpo e tipado, sem modos de comparação. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/adr/0001` e `0003`
2. `docs/decisoes-galeria.md`: "Chegada", "Plataforma", "Movimento e toque", "P1 aprovada", "Celulares de teste"
3. `docs/gauntlet/q1/briefing.md`, `docs/gauntlet/q1/rodada-1/notas.md` e o código de `src/scripts/palco/` e `src/scripts/quarto/`
4. `docs/gauntlet/t6/estado.md`, `src/scripts/splash/`, `src/components/{Splash,Header}.astro`, `src/layouts/Base.astro`, `src/pages/index.astro`

## Objetivo
A home (`/`) monta o cubo como hoje e, em 2,60 s, **a câmera entra nele** e pousa no Quarto, que fica vivo na página. O voo da logo até o header deixa de existir. No fim da descida a logo do header **se desenha em traço**. Nada muda antes de 2,60 s.

## O que fazer
- **Entrada como padrão**, com a trajetória, a luz e a duração da Q1 (aprovadas na P1; não ajuste). `/?quarto` (parado) e `/?quarto=entrada` continuam só para gates.
- **Sem engasgo na troca:** o Quarto é baixado e aquecido (shaders, mapa de sombra, momentos) durante o carregamento, com a barra refletindo essa etapa. Meta: nenhum quadro acima de 50 ms entre 2,5 e 4,2 s com CPU 4x.
- **Telemetria fora do caminho:** hoje `modo-quarto.ts` importa `telemetria.ts` estaticamente. Ela passa a ser `import()` só em URL de gate.
- **Logo do header em traço:** as linhas da logo do header atual se desenham (cerca de 0,6 s, começando perto do fim da descida) e os preenchimentos entram depois. O último quadro é **idêntico, pixel a pixel**, ao header de hoje. Sem layout shift; o link e o nome acessível existem desde o começo.
- **Quarto na tela:** tela cheia, sem rolagem, canvas atrás do HTML. O conteúdo da home (título, lista de projetos) continua no HTML, acessível a leitor de tela e buscador, mas não cobre o Quarto. O header fica legível sobre a sala em paisagem e retrato.
- **Pular** (clique, toque, Esc, Enter, Espaço): em qualquer momento, pousa no Quarto com esmaecimento de 0,24 s e header pronto. Sem clique fantasma no que estiver embaixo.
- **Movimento reduzido:** sem viagem; Quarto montado com esmaecimento de 0,26 s.
- **Sem WebGL, falha ou carregamento acima de 10 s:** esmaece para a página HTML de hoje, visível e rolável, com a logo pronta no header. Nenhuma tela presa: mantenha as redes de segurança.
- **Reload toca de novo; voltar do histórico (bfcache) não repete** e o Quarto volta desenhado. Aba oculta no meio: pausa e retoma sem salto. Girar o celular e mudar o tamanho no meio da descida: sem tranco.
- **Pouso parado:** 0 desenhos por segundo e sombra congelada.
- **Limpeza:** apague o voo, o pouso e a troca 3D para SVG em 2,60 s, com o que só servia a eles. Não deixe código morto nem parâmetro sem uso. Os geradores da logo, os favicons e `whiteroom-logo*.svg` ficam.

## Medidor para celular (`/?medir`)
O dono vai abrir por túnel no iPhone 13 e no Redmi Note 9S. Com `?medir`, um módulo carregado só nesse caso mostra no fim, em letra grande: fps médio e pior quadro da montagem e da descida, dpr e tamanho do canvas, GPU informada, tamanho do mapa de sombra, se os momentos estão ativos, perdas de contexto, erros de shader; um botão "Copiar resultado" e um "De novo". Acrescente `?medir&sombra=leve` (mapa 2048 e sem momentos) para o dono comparar. Não troque o padrão por conta própria: diga o que recomenda.

## Gate (`tools/gauntlet/q2-rodada.mjs`, porta 4413, build de produção)
1. Check, build e console limpos.
2. **Até 2,60 s: 0,0000%** contra as referências da T6, em desktop e nos celulares do gate.
3. De 2,60 a 4,10 s: idêntico ao `/?quarto=entrada` da Q1 (`git archive main` numa pasta temporária) em 7 tempos, 1440x900 e 390x844; até 0,1% dos pixels, fora o header.
4. Troca de projeção até 0,5 px físico; degrau de luminância a 60 Hz até 6 sRGB.
5. Folha densa: um quadro a cada 0,06 s de 2,40 a 4,40 s, em paisagem e retrato. **Olhe em tamanho cheio.**
6. Header final 0,0000% contra o de hoje; CLS 0.
7. Todos os caminhos acima (pular em 5 momentos, reduzido, sem WebGL, falha, 10 s, reload, bfcache, aba oculta, rotação, perda de contexto forçada) com captura do estado final e prova de que a página aceita clique.
8. Um contexto WebGL só; 0 desenhos parado; memória estável em 10 idas e voltas.
9. Bytes da home (gzip) antes e depois, e quanto chega antes de a montagem começar.
10. Sabotagens que reprovam: logo do header com 1 px de desvio; Quarto baixado só em 2,60 s; splash repetida na volta.

`t5-rodada.mjs` e `t6-rodada.mjs`: retire ou troque só as partes de voo, pouso e troca para SVG, listando cada remoção no estado.md; o resto passa igual. Sem mexer em limites nem referências. O bfcache do Chromium pode falhar por fatores externos: se falhar, registre o motivo pelo evento CDP `Page.backForwardCacheNotUsed` e a memória livre, repita 3 vezes e relate tudo.

## Limites
Não mexa em `w.svg`, perfis, cores, coreografia até 2,60 s, logos, favicons, trajetória e luz do Quarto, `tools/low-poly`. Outro worker (Q3) cria `src/scripts/quarto/vitrines/` e põe **um gancho** em `quarto.ts` e em `modo-quarto.ts`: não reformate esses arquivos. Sem dependência nova, sem `ClientRouter`.

Máquina compartilhada com outros workers: 1 servidor, 1 navegador, sem gates em paralelo, derrube tudo no fim (pelo PID da porta, nunca `taskkill` por nome) e apague as pastas temporárias. Instale antes: `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: commits pequenos e verdes, nesta ordem: (a) telemetria separada e entrada padrão; (b) caminhos de exceção; (c) header em traço; (d) medidor; (e) limpeza. Se apertar, pare num passo verde e escreva `docs/gauntlet/q2/estado.md` (até 100 linhas). Artefatos em `docs/gauntlet/q2/rodada-1/` (até 8 MB). Commits em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; bytes e pior quadro antes e depois; o que foi removido; recomendação sobre a sombra no celular; as 3 maiores fraquezas.
