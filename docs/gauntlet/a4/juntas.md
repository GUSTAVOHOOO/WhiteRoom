# A4, as cinco juntas: "parecem da mesma mão?"

Você é o construtor da integração das cinco peças da TraceFarm. Trabalhe só na sua worktree, que nasceu da branch `GUSTAVOHOOO/galeria-a3-vitrine`. Nunca faça push. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/guia-low-poly.md`; `docs/gauntlet/a4/comum.md` (a seção "A mesma mão" manda)
2. Depois dos merges: `docs/gauntlet/a4/{casa,colmeia,ipe,passaporte,pedra}/estado.md`
3. `docs/pranchas/tracefarm.md`, "Direção proposta"
4. Imagens, em tamanho cheio, só para olhar (nunca copie para o git), em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/`: `arvore/estudo-b.png` (referência de estilo das cinco), `colmeia/estudo-b.png`, `passaporte/estudo-b.png`, `pedra/estudo-b.png`, `abrigo/estudo-a.png`

## Passo 1: juntar (um merge por commit, `--no-ff`)
`git merge main`, depois `GUSTAVOHOOO/galeria-a4-ipe` (`2b9c294`), `-passaporte` (`95f80fd`), `-casa` (`1b989cf`), `-colmeia` (`7538ae6`) e `-pedra` (a ponta que existir, pelo menos `6c2a78b`). Cada branch só mexe no próprio `pecas/<peca>.ts`, no gate e nos documentos dela: conflito fora disso é sinal de erro, pare e pergunte. A pedra está na rodada 3 em outra worktree (`galeria-a4-pedra`): não toque lá. Se o orquestrador avisar que a rodada 3 foi aceita, mergeie a ponta nova e repita os gates; se não avisar, entregue com a rodada 2 e diga.

Antes de mexer em qualquer coisa, capture o "antes": as cinco peças como chegaram, na Vitrine (`quarto37`, `quarto66`, `aproximacao`, `perto`) e cada uma isolada.

## Passo 2: ajustes já conhecidos (um commit por item)
1. **Casa:** parede de volta ao branco `casaCaiada` (`#F2EEE4`), como na A3 aprovada e no estudo A. Se uma regra v0 reprovar, mostre o FAIL e deixe a proposta para a A5; não escureça a parede para passar.
2. **Colmeia, alvado:** metade da altura de hoje (0,34% H) e menos preto, dentro da família `terra-corte` escurecida, sem sumir: ainda lê como fenda em `perto`. Se 0,34% H ficar abaixo do piso de 0,5% H, declare a exceção `fresta`.
3. **Colmeias em `InstancedMesh`:** uma chamada no lugar de cinco, mesmas posições e rotações, sombra igual. Diferença de imagem contra as cinco malhas: até 1 nível sRGB fora das bordas.
4. **Passaporte simplificado de longe:** `simplificada` quando a altura projetada dele for pequena, `completa` quando crescer, com histerese, as duas criadas uma vez só (troca de visibilidade, sem refazer geometria por quadro). Meça a troca: ninguém pode ver o estalo (pior pixel do livro, na altura da troca, até 12 níveis sRGB em área menor que 1% do livro).
5. **Sombra do passaporte na copa do ipê:** meça de novo com as peças finais (era 5,41%); meta até 10% da área amarela, sem mexer em luz, posição nem altura do passaporte.
6. **Referência de cor do `a3-rodada.mjs`:** as peças mudaram de propósito. Guarde a nova referência e mostre, por vista, a máscara das áreas trocadas e a diferença fora dela (médias e p99 nos limites de hoje). **Nenhum outro limite muda.** Um gate só, `tools/gauntlet/a4-juntas-rodada.mjs` (porta 4422).

## Passo 3: a mesma mão (o trabalho de verdade)
Olhe as cinco juntas em tamanho cheio e meça o que faz duas peças parecerem de mãos diferentes:
- **Escala da dobra:** tamanho da faceta grande, média e pequena de cada peça em pixels na `aproximacao`. Nenhuma peça com mais que o dobro da densidade das vizinhas (o Passaporte é a exceção, pelo texto).
- **Chanfro:** largura em % H em todo fabricado (Casa, colmeia, Passaporte, marcos) e quanto ele clareia na luz da A3. Um chanfro só, 0,5 a 0,8% H.
- **Degraus de cor:** diferença de claridade entre a face ao sol, a de lado e a de sombra, por peça. Diga qual foge e por quê.
- **Contraste com o chão:** cada peça se separa do fundo em `aproximacao` sem contorno?
- **Vizinhança:** arbustos, mata, marcos de lote, muros e degraus ainda são do protótipo. **Não mexa neles.** Aponte, com recorte, quais destoam das cinco peças: vira tarefa da fase 4.

Escreva as 5 maiores diferenças de mão entre as cinco. Corrija as 3 primeiras, com a menor mudança que resolve, sem perder o que cada peça ganhou (o gate próprio de cada uma continua com os números de hoje: rode os cinco, um por vez, e liste qualquer diferença). Duas voltas, no máximo.

## Invariantes
Câmeras, luz, composição, `medidas.ts`, relevo, trilha, água, vegetação, vidro e base: não mexa. Mini-mundo e Passaporte até **20 mil triângulos e 25 chamadas** na `aproximacao` e nas duas vistas do Quarto. 0 interpenetração nova, 0 z-fighting, determinismo, console limpo, `check` e `build` limpos. Sabote 3 vezes (colmeia fora da instância, simplificado na `perto`, parede escura de volta) e mostre os FAIL.

## Artefatos em `docs/gauntlet/a4/juntas/rodada-1/` (até 6 MB)
- `cinco-cor.png` e `cinco-cinza.png`: as cinco isoladas lado a lado, mesma luz, mesma escala entre si, mesmo ângulo do estudo, fundo `#FAFAF8`.
- A Vitrine antes e depois em `quarto37`, `quarto66`, `aproximacao`, `perto` (1440x900, e recorte em 390x844), cor e cinza.
- **Cada peça em 8 azimutes** na luz da Vitrine: uma folha por peça. Foi assim que descobrimos que a pedra só funcionava de um lado.
- `notas.md`: tabelas do passo 3, as 5 diferenças, o que corrigiu, os números propostos para a A5 (junte os das cinco).
- Fora do git: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/comparar-juntas.png`, com os cinco estudos em cima e as cinco peças embaixo, rotulados, mesmo ângulo e tamanho.

**Percorra tudo em tamanho cheio antes de entregar.** Gate verde não quer dizer peça certa. Um crítico novo vai comparar as cinco com os estudos depois de você.

Máquina compartilhada: 1 servidor, 1 navegador, sem gates em paralelo, derrube o que você subiu pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419 e 4421; se um gate antigo usa porta ocupada, rode na 4422 por variável ou parâmetro. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/a4/juntas/estado.md` (até 80 linhas). Commits em português, com a linha Co-Authored-By do seu ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; triângulos e chamadas nas 4 vistas; as 5 diferenças de mão (3 corrigidas); o que destoa na vizinhança; números para a A5; as 3 maiores fraquezas.
