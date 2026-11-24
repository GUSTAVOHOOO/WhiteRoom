P1: protótipo descartável da entrada no cubo (galeria WhiteRoom)

Você é o construtor da P1. Trabalhe só nesta worktree (branch criada da main local). Nunca faça push. Não mexa em outras worktrees. Responda e escreva em português.

## Leia primeiro (só isto, para poupar contexto)
1. GLOSSARY.md
2. docs/decisoes-galeria.md, seções "Quarto" e "Chegada"
3. docs/plano-galeria.md, "Metas" e "Cuidados de P1"
4. docs/pesquisa-galerias-3d.md, seção 3 inteira
5. Código: src/scripts/splash/cena/{constantes,camera,cubo,luz,materiais,pecas}.ts e, em animacao.ts, só o necessário para reproduzir o estado do cubo montado em 2,60 s
A referência da logo é 75bd2ea1-dad6-4791-aad9-9eb8a08a2b09.jpg, na raiz.

## Objetivo
A splash já monta o cubo até 2,60 s; isso está aprovado e não muda. Prototipe o que vem depois: a câmera entra no cubo pelo topo aberto e pousa dentro, na altura dos olhos. O interior vira o Quarto. O dono vai assistir e aprovar o movimento. O código não será mergeado, mas a técnica será reaproveitada em Q1/Q2.

Comportamento fechado com o dono:
- Duração de cerca de 1,5 s, com pular (clique, toque, Esc, Enter, Espaço) que chega ao estado final em até 300 ms.
- A câmera segue no azimute em que está, passa sobre a quina da frente, desce pelo topo aberto e pousa na altura dos olhos. Sem guinada (yaw) e sem rolagem (roll). A única rotação é levantar a cabeça: de 33,37° para baixo até perto de 8° para baixo, suave, concentrada no fim da descida, com a perspectiva já aberta.
- A perspectiva nasce com um FOV minúsculo e se abre. Use PerspectiveCamera desde o primeiro quadro da entrada, mantenha o plano do alvo com o mesmo tamanho na tela (dolly zoom), anime tan(fov/2) e ajuste near/far por quadro. NÃO interpole a matriz de projeção na mão.
- O sol sai da posição da splash (-0,335, 1, 0,26) e vai para trás do visitante durante a descida. No fim, as sombras do W e do R ficam legíveis no piso, em paisagem e em retrato. Sombra dura de 2 tons.
- Linguagem da marca: branco quente, plano chapado, linha fina. Dentro tudo branco; preto e ocre só por fora.
- As linhas SVG do HLR somem antes de a perspectiva se abrir (o HLR é tipado para câmera ortográfica).
- prefers-reduced-motion: sem movimento de câmera, troca por esmaecimento para o estado final.

## Fatos que o orquestrador já levantou (confira antes de confiar)
- O frustum ortográfico é assimétrico (deslocamentoX/Y em camera.ts) e o retrato usa ESCALA_ENQUADRAMENTO_RETRATO. A perspectiva precisa reproduzir os dois (setViewOffset, ou outro meio nativo da câmera), levando o deslocamento a zero ao longo da entrada.
- O desvio de 0,25 px da pesquisa foi calculado para um cubo de 540 px. Em telas maiores ou dpr alto, 0,5° pode passar de 0,5 px físico: escolha o FOV inicial a partir do tamanho em pixels para cumprir a meta.
- O cubo NÃO tem piso. Crie um, sem alterar o quadro de 2,60 s (ele apareceria pelos vãos das letras): precisa entrar sem salto visível.
- materiais.ts tem máscaras que só funcionam na vista isométrica (uMascaraDireitaR, uMascaraOmbroR, sombras desenhadas à mão na parede fundo-direita, no furo do R e no batente da porta; uIgnoraSombraInternaX desliga sombra em fundo-esquerda). Em perspectiva viram buracos na parede direita e sombras falsas. Os uniforms estão em material.userData.uniformes (uDirLuz também precisa acompanhar o sol). Resolva a mudança para materiais corretos sem um pulo visível, por exemplo quando a região está fora de quadro ou com uma mistura curta. Se precisar, crie materiais próprios do protótipo.
- A quina da frente é coluna cheia dos dois lados (W e R), até o topo (y = +0,5). O eixo de visão puro passa por y = 0,47 sobre a quina, ou seja, bateria na parede: a trajetória precisa de um arco por cima, com folga.
- O interior útil vai de -0,365 a +0,365 (paredes de 0,135). O frustum do mapa de sombra (±0,95) e a direção da luz foram feitos para a vista de fora; redimensione.
- Tensão principal a resolver: com a cabeça a -8° e o olho alto, o piso visível começa só na metade de trás; e, com o sol exatamente na diagonal, boa parte do W cai na parede da esquerda e boa parte do R cai na da direita. Trate isso como um problema a medir: varie altura dos olhos (o Quarto é o cubo ampliado, então a altura relativa é livre), ponto de pouso, FOV final (pode ser diferente em retrato), inclinação final (perto de 8°), azimute e elevação do sol. Faça uma varredura numérica e escolha pelo resultado, com captura. Prefira sombra real de um único sol. Se não houver solução legível com um sol real, entregue a melhor com sol real como padrão e UMA alternativa em ?variante=b (por exemplo, sombra projetada desenhada), explicando o custo.
- "Legível" quer dizer: uma pessoa que vê só o quadro final reconhece um W e um R no piso, sem espelhar, com as hastes separadas e a maior parte de cada letra dentro do quadro.

## Entregas
1. src/pages/prototipo-p1.astro e src/scripts/prototipo-p1/*. Importe a splash, não a altere. A página começa com o cubo montado, espera uns 0,4 s e entra. Controles discretos: repetir, pular, barra de tempo. Parâmetros determinísticos para captura: ?t=<segundos>, ?congelar, ?sem-ui. Deve funcionar em 1440x900, 1920x1080 e em celular retrato (390x844) com toque.
2. tools/gauntlet/p1-rodada.mjs, no padrão de t6-rodada.mjs, com porta própria 4406, que sobe e derruba o servidor sozinho e grava em docs/gauntlet/p1/rodada-<n>/:
   - Troca ortográfica para perspectiva: desvio máximo dos vértices projetados até 0,5 px físico em 1440x900 dpr1, 1920x1080 dpr2 e 390x844 dpr3, mais o pixelmatch entre os dois quadros.
   - Telemetria em pelo menos 180 amostras: yaw e roll constantes, pitch monótono, fov monótono, câmera sempre fora dos sólidos e com folga, e nenhum salto entre quadros na posição projetada dos vértices de referência (defina e justifique o limite de velocidade e aceleração).
   - Legibilidade: para cada letra, a fração da sombra que cai no piso, a fração dentro do quadro e a altura em px no quadro final, em paisagem e retrato.
   - Pular: até 300 ms e quadro final igual (pixelmatch perto de 0) ao da entrada completa. Movimento reduzido coberto.
   - Console sem erro nem aviso de WebGL.
   - Capturas em 0; 0,25; 0,5; 0,75; 1,0; 1,25 e 1,5 s em 1440x900 e 390x844, uma folha de contato por formato, e uma captura em câmera de cima mostrando as sombras no piso.
   - metricas.json e resumo.md com PASS/FAIL por item. FAIL honesto vale mais que limite afrouxado.
3. docs/gauntlet/p1/estado.md (até 120 linhas): decisões, parâmetros finais, tabela da varredura, o que não ficou bom, como rodar.

Antes de terminar, OLHE as suas capturas uma por uma (abra as imagens) e corrija o que estiver visivelmente quebrado: buraco na parede, câmera atravessando parede, sombra com serrilhado grosso, tela quase toda de piso, salto entre quadros.

## Limites
- Não altere src/scripts/splash, src/components, src/pages/index.astro, src/layouts, src/assets nem o package.json da raiz. O comando `git diff main -- src/scripts/splash src/components src/layouts src/pages/index.astro src/assets package.json` deve sair vazio.
- Sem Vitrines, navbar, navegação, hora do dia ou Passagem. Sem pós-processamento. WebGLRenderer.
- Máquina com pouca memória: no máximo 1 servidor e 1 navegador por vez; derrube tudo ao terminar. Não abra túnel. Em dev use a porta 4406.
- Se tools/gauntlet não tiver node_modules, rode `npm ci` lá dentro. O Chromium do Playwright já está no cache da máquina; se faltar a versão certa, não baixe outra: use o executablePath do cache em %LOCALAPPDATA%/ms-playwright.
- Contexto: mantenha abaixo de 45%. Não imprima arquivos gigantes nem JSON inteiro. Se estiver ficando cheio, atualize estado.md, faça commit e termine com worker_done dizendo o que falta.

## Prova de conclusão
`npm run check` e `npm run build` com 0 erros, `node tools/gauntlet/p1-rodada.mjs 1` executado, tudo commitado na branch desta worktree (mensagem em português; inclua a linha Co-Authored-By do seu próprio ambiente, se houver). O gate pode sair com código diferente de 0 se houver FAIL honesto documentado. No worker_done: hash do commit, tabela PASS/FAIL, os parâmetros finais (posição, altura dos olhos, pitch, fov, sol), caminho das folhas de contato e as 3 maiores fraquezas visuais na sua opinião.
