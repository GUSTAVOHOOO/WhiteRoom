# P2: três composições do Quarto, navegáveis, em blocos cinza

Você é o construtor da P2. Trabalhe só nesta worktree, que nasceu da branch da P1 com a `main` mergeada. Nunca faça push. Protótipo **descartável**: o dono escolhe uma composição; nada daqui é mergeado. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`
2. `docs/decisoes-galeria.md`: "Quarto", "Movimento e toque" e "P1 aprovada"
3. `docs/gauntlet/p1/estado.md` e o código de `src/scripts/prototipo-p1/`
4. `docs/pesquisa-galerias-3d.md`: seções 2.2, 2.3, 2.4 e 4
5. Só para olhar: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/white-room-referencias-visuais/01-galeria-chegada.png` e `02-galeria-foco-tracefarm.png` (a hierarquia e o vazio; a sala não é essa)

## O que já está aprovado pelo dono (não mude)
A entrada da P1 com **`sala=planta`, borda macia e `projetor=espesso`** ("assim tá perfeito demais"): 9,66 x 9,66 m, pé-direito 5,71 m, olhos a 1,60 m, FOV 64° em paisagem e 78° em retrato, 7° para baixo, sol em azimute 51° e elevação 41°. Ele viu isso com as vitrines da régua na sala. Esses viram os padrões da P2. A sala, a luz, a trajetória e a duração não mudam.

## Objetivo
O dono anda pelas três composições, no computador e no formato de celular, e escolhe uma. A pergunta de cada uma: **em 2 segundos eu entendo que há obras diferentes, qual é a principal e que posso chegar perto?**

## Arquivos
- `src/pages/prototipo-p2.astro`, `src/scripts/prototipo-p2/`, `tools/gauntlet/p2-rodada.mjs`, `docs/gauntlet/p2/`.
- Reaproveite os módulos da P1 por importação. Se precisar expor algo neles, mude o mínimo e mantenha `/prototipo-p1` idêntico.
- Não toque em `src/scripts/splash`, `src/components`, `src/layouts`, `src/pages/index.astro`, `src/assets`, `package.json`.

## As três composições (`?comp=a|b|c`)
- **A, arco:** parte da disposição da régua que o dono viu, melhorada (ninguém escondido atrás de ninguém).
- **B, obra em primeiro plano:** a TraceFarm maior e perto, fora do centro, e as outras em profundidade, com muito vazio.
- **C, caminho até a porta:** as Vitrines desenham um percurso em curva do visitante até a porta de Contato, com alturas de base diferentes.

Cada uma tem de ser uma ideia mesmo, e não a mesma com números trocados. Pode propor outra no lugar da C se for melhor: justifique.

### O que entra na sala
- **4 Obras:** TraceFarm, PDE Solver Studio, SETAC² 2026, Clipes. TraceFarm é a primeira.
- **Lugar reservado da 5ª Obra e de 2 Vitrines da casa** (sobre e contato), visíveis só com `?futuras`. A composição tem de parecer completa com 4 e com 7; nunca vitrine vazia no lançamento.
- Vitrine da TraceFarm: vidro 1,10 x 1,00 x 0,85 H com H = 1,05 m, base branca de 12% H e o passaporte (34% H) flutuando 8% H acima, ou seja, 1,54 H no total. Teste com base baixa, no piso, e com pedestal (a A3 está comparando 0,70 m). As outras podem ter outra proporção (mais larga, mais alta), da mesma família.
- Cada Mini-mundo é um bloco cinza com **silhueta própria**: terreno com passaporte; superfície ondulada em malha; monitor de tubo com janelas; tira de timeline com cursor. Só volumes, sem cor. Vidro sem `transmission`, arestas em barras finas.

### Regras que o gate mede (1440x900 e 390x844)
- Na chegada em paisagem: as 4 Obras visíveis, nenhuma com mais de 15% da área coberta por outra; a principal com vidro de pelo menos 200 px de altura e nenhuma abaixo de 120 px. **Fato:** na régua da P1 o vidro ficou com cerca de 85 px, pequeno demais; é o problema nº 1 a resolver. Chegue as Vitrines para perto ou aumente-as, sem perder o vazio do primeiro plano.
- Na chegada em retrato: a principal com pelo menos 120 px de vidro, inteira, e mais uma parcialmente à vista convidando ao gesto. Hoje a metade de baixo do celular é piso em sombra vazio: use melhor esse espaço, com posição própria se for preciso.
- Passagem entre Vitrines de pelo menos 1,2 m; porta e janela reconhecíveis; as manchas de sol do W e do R continuam sendo o desenho do piso (pelo menos 60% da área delas à vista).
- Nenhuma Vitrine no escuro: cada uma com leitura clara na luz aprovada. Meça a luminância média de cada uma e diga quem precisa de luz própria.
- Custo: até 120 chamadas de desenho no total e quadro a 1440x900 sem piorar mais de 30% sobre a P1.

## Navegação (igual nas três)
- Computador: arrastar olha em volta (até 35° para cada lado e 10° na vertical, amortecido, desacelera no limite); clicar ou Enter na Vitrine aproxima; rolar ou setas vão para a próxima e a anterior (um gesto = uma Obra; trava até assentar).
- Aproximação: cerca de 1 s, `inOut`, **termina de frente para a Obra**, com Vitrine e passaporte inteiros e 5 a 8% de margem. De uma Obra para outra, recua e contorna: a câmera nunca atravessa vidro, base ou parede (gate com folga mínima de 0,25 m). Interromper no meio herda posição e velocidade, sem tranco.
- Voltar: botão sempre no mesmo lugar, Esc, e voltar do navegador (`history.pushState`), um nível por vez.
- Celular: tela cheia sem rolagem, arrastar para o lado troca de Obra, tocar aproxima, **nome da Obra enquadrada sempre visível**, com setas como alternativa ao gesto, `pointercancel` tratado, alvos de pelo menos 44 px, pinça de zoom preservada.
- Menu de Obras em HTML, simples, com foco visível, que leva direto a cada uma. Nome em HTML ao passar o mouse ou focar.
- A porta tem plaqueta "Contato" e reage ao passar (fresta de luz); não leva a lugar nenhum. Janela e recortes não reagem.
- Movimento reduzido: sem viagem de câmera, troca por esmaecimento.
- A entrada da P1 toca ao carregar e entrega o controle no pouso (`?sem-entrada` pula). Se o visitante clicar durante a entrada, ela pula.
- Painel pequeno para alternar A/B/C, 4 ou 7 Vitrines, base baixa ou pedestal, sem recarregar. Some com `?limpo`.

## Entrega
1. `npm run check` e `npm run build` com 0 erros. Instale antes: `npm ci` na raiz e em `tools/gauntlet`.
2. Gate `node tools/gauntlet/p2-rodada.mjs 1` com as regras acima, telemetria de todas as viagens (chegada para cada Obra, cada Obra para a seguinte, volta) e 0 erros de console. Prove que ele reprova: sabote (uma Vitrine no caminho da câmera, uma escondida atrás da outra) e mostre os FAIL.
3. Capturas: para cada composição, chegada com 4 e com 7, planta vista de cima e cada Obra aproximada, em 1440x900 e 390x844. `docs/gauntlet/p2/rodada-1/folha-comparacao.png` com as três lado a lado (paisagem, retrato e planta), rotuladas, para o dono ver de uma vez. Total até 10 MB.
4. `docs/gauntlet/p2/estado.md` (até 100 linhas): as três ideias em uma frase, tabela de medidas, recomendação com motivo, fraquezas, como rodar.

**Olhe as imagens em tamanho cheio antes de terminar.** Parece uma galeria ou um depósito de caixas? Qual obra o olho acha primeiro? Corrija; números verdes não bastam.

Outro worker usa a máquina e a memória é curta (cerca de 2 GB livres): 1 servidor (porta 4408, `--host 127.0.0.1`), 1 navegador, sem gates em paralelo, derrube tudo no fim. Contexto até 45%: se apertar, termine as três composições com a navegação básica e as capturas e diga o que falta. Commit na branch desta worktree, em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; altura do vidro de cada Obra na chegada por composição (paisagem e retrato); recomendação e motivo; as 3 maiores fraquezas.
