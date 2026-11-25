# Análise quadro a quadro: da splash à sala

Você é o **analista**. Não conserte nada e não mexa em `src/`, `dist/` nem em gates: o resultado é um laudo. Código de medição só em `docs/gauntlet/q3/analise-quadros/`. Textos em português simples, com os termos do `GLOSSARY.md`.

## O que o dono viu (palavras dele)
"tem alguns erros, por exemplo esse [print]" e "quando sai da splash e entra na sala as sombras estão bugadas e a imagem buga também, um pequeno glitch que temos que refinar; pode disparar um agente só para analisar frame a frame e verificar os erros".

- Print dele (t = 0,12 s): `C:/Users/Windows 11/AppData/Local/Temp/orca-paste-1795571118794-fc33d676-b53c-4356-b5ac-c10640b7d18c.png`
- O mesmo defeito ampliado por mim: `C:/Users/Windows 11/AppData/Local/Temp/claude/09dfb9aff0020d85/88d6c34b-5914-4c8c-b97d-4bc989c7f8fc/scratchpad/crop.png` (t = 0,06 / 0,12 / 0,20 / 0,30 / 0,42 / 0,60): riscos cinza cortam o topo branco nas emendas das peças e roem o contorno preto; contorno serrilhado; a cunha de sombra na quina do fundo some no meio do caminho.

A entrada aprovada é a **A, `?vitrines=sobem`**. Analise só ela. Trajetória, duração, luz final e composição estão aprovadas: não são defeito.

## Leia
`GLOSSARY.md`; `docs/decisoes-galeria.md` ("Chegada", "P1 aprovada"); `src/scripts/quarto/{modo-quarto,quarto,linhas,materiais,luz,camera,geometria,parametros}.ts`; `src/scripts/quarto/vitrines/{index,vitrine,luz}.ts`; `src/scripts/splash/animacao.ts` e o que ela usa de `cena/` no fim da montagem.

## Como medir
O servidor `http://127.0.0.1:4414` já está no ar com o build desta branch e **o dono está usando**: não rode build, não derrube, não suba outro. Um navegador só. Chromium com `channel: 'chrome'` e `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`; `waitUntil: 'load'`. `window.__wrQuarto.seek(t)` posiciona a entrada. `npm ci` só em `tools/gauntlet` se faltar.

1. **Tempo fixo:** de `t = 0` a `1,50 s`, um quadro a cada 1/60 s (91 quadros), `/?quarto&t=0&vitrines=sobem`, em 1440x900 dpr 1, 1920x1080 dpr 1,25 e 390x844 dpr 3. Guarde num temporário.
2. **Tempo real:** `/?quarto=entrada&vitrines=sobem`, do último 0,3 s da montagem ao pouso, com screencast por CDP e o horário de cada quadro, 3 vezes. Anote quadros repetidos, travados e pulados. Separe o que só existe na reprodução real, o que só existe com `seek` (a página `/comparar/` anda para trás e pode criar estado sujo) e o que existe nos dois.
3. **A emenda splash → Quarto:** último quadro da splash contra `t = 0`, `1/60`, `2/60`... até 0,2 s, com ampliação de 4x no cubo inteiro.
4. **Detectores numéricos**, para nada passar: (a) segunda diferença de luminância em pontos fixos do mundo seguidos na tela (`obterPontosPlanosTela` e mais pontos seus no piso, nas paredes, nas faces do W e do R): pico isolado é salto; (b) espessura e cor do contorno preto ao longo do tempo, em 8 arestas; (c) área e borda de cada mancha de sombra: aparece de uma vez? some? treme? escorrega sobre a superfície? muda de dura para macia em que quadro?; (d) pixels claros dentro do contorno e pixels escuros dentro das faces claras (emendas, z-fighting, vazamento de luz).
5. **Com os olhos, em tamanho cheio:** percorra os 91 quadros em recortes de 4 regiões (cubo/quina do fundo, W, R, piso). Folha pequena esconde defeito.

## Confira um por um (e ache os que faltam aqui)
- Riscos nas emendas do topo; contorno roído e serrilhado; troca das linhas SVG por linhas 3D (0,045 a 0,115 s); linhas de construção somem de estalo? peso do contorno muda de estalo?
- A cunha de sombra da quina do fundo e a sombra nas faces internas do W e do R: duas sombras somadas (splash e Quarto)? onde e quando cada uma entra e sai?
- Piso e sombra do piso: quando nascem, se nascem de estalo, se a sombra se mexe de um jeito que o sol não explica (resolução e enquadramento do mapa mudando enquanto a sala cresce).
- 0,84 a 1,02 s: topos brancos do W e do R varrendo a tela, cantos cortados, paredes claras nas laterais, fiapo do R.
- 0,96 a 1,50 s: contorno da tampa do vidro no piso antes da peça; caixa escura dentro do vidro da TraceFarm (já sei: sombra de contato chega antes do pedestal, `JANELAS_SOBEM` em `vitrines/index.ts`); sombra do passaporte no ar; bordas de vidro.
- Último quadro da entrada contra a pose parada.
- A travada de 150 a 280 ms na troca (a Q2 já está tratando): só registre.

## Entrega, em `docs/gauntlet/q3/analise-quadros/`
- `laudo.md` (até 120 linhas): tabela com **um defeito por linha**: número, de qual quadro a qual quadro (t), onde na tela, o que se vê, visível em velocidade normal? (sim, só devagar, não), gravidade (grave, médio, pequeno), real / só seek / nos dois, aparelhos, **causa no código com arquivo e linha e como você provou** (experimento por `page.evaluate` ou leitura; "suspeita" quando não provou), e o conserto sugerido em uma frase. Ordem: do mais visível ao menos.
- `defeitos.png`: folha rotulada com cada defeito em ampliação de 3x ou 4x, antes/durante/depois.
- `curvas.png`: as curvas dos detectores, com os saltos marcados.
- `medir.mjs`, que reproduz os números (vira gate depois) e diz o limiar sugerido de cada um.
Até 8 MB. Apague os temporários, feche o navegador, **deixe o servidor 4414 no ar**. Commit em português só desta pasta, com a linha Co-Authored-By do seu ambiente, se houver. Nunca faça push.

## worker_done
Hash; número de defeitos por gravidade; os 5 piores em uma linha cada, com a causa; o que o dono chamou de "sombras bugadas" e de "glitch" é exatamente o quê; o que você não conseguiu provar.
