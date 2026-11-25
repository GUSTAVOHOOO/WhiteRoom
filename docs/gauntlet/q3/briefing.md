# Q3: o kit de Vitrines no Quarto

Você é o construtor da Q3. Trabalhe só nesta worktree (nasceu da `main` já com a Q1). Nunca faça push. É produto: código limpo e tipado. Código e textos em português, com os termos do `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`
2. `docs/decisoes-galeria.md`: "Obras", "Quarto", "Arte", "P1 aprovada", "P2 aprovada", "A3 aprovada"
3. `docs/gauntlet/q1/briefing.md` e o código de `src/scripts/palco/` e `src/scripts/quarto/`
4. **A referência aprovada**, sem checkout: `git show GUSTAVOHOOO/galeria-p2-composicoes:docs/gauntlet/p2/estado.md` e `:src/scripts/prototipo-p2/{composicoes,vitrines,metricas}.ts`. O dono escolheu a **composição C, caminho até a porta, com pedestal**. Navegação não é desta tarefa (Q4).
5. A Vitrine da TraceFarm, sem checkout: `git show GUSTAVOHOOO/galeria-a3-vitrine:src/scripts/prototipo-a3/vitrine.ts` e `medidas.ts`
6. `docs/guia-low-poly.md`, seções 1 a 3

## Objetivo
As 4 Obras no Quarto de verdade, na composição C, com base, pedestal, vidro, plaqueta e Mini-mundo de bloco cinza: a casca final que vai receber os Mini-mundos prontos sem mudar de código. Parece galeria, e não depósito de caixas.

## O que fazer (`src/scripts/quarto/vitrines/`)
- `medidas.ts` e `composicao.ts` (só a C; 4 Obras, lugar da 5ª e 2 Vitrines da casa, que só aparecem com `?futuras`), `vitrine.ts` (base, pedestal, vidro, plaqueta), `mini-mundos/` (um bloco por Obra), `luz.ts`, `index.ts`.
- **Contrato `MiniMundo`**: `criar(escala H)` devolve `THREE.Object3D` e `descartar`, com `quadro?(tempo, emFoco)`, ficha de triângulos e chamadas, e o Objeto-símbolo separado. A TraceFarm aceita peça **fora do vidro** (o passaporte, 34% H, 8% H acima da tampa). Trocar o bloco pelo mundo final é uma linha.
- **Uma família, quatro caráteres:** mesma linguagem de base branca, barra de aresta e plaqueta; proporções e alturas da C (0,36, 0,60, 0,80 e 1,02 m). Silhueta própria em cada bloco, refeita da P2 com cuidado (volumes com intenção, cinza, sem cor).
- **Vidro:** sem `transmission`; painéis quase transparentes com `depthWrite: false` e ordem fixa, arestas em barra fina de geometria. Não lava as cores de dentro e não cintila ao girar. Sem `Line`.
- **Plaqueta** na base com o nome da Obra como geometria vetorial ou textura de texto nítida em dpr 3 (explique a escolha); o nome também existe em HTML (a Q6 mostra).
- **Luz do Quarto de verdade:** bases, pedestais e blocos usam a mesma luz do Quarto (sol, céu, rebatimento, sombra 4-MSM). Elas projetam e recebem sombra, com contato bem assentado no piso; a sombra segue congelada quando nada muda.
- **Luz própria discreta** nas Vitrines que ficam na sombra do W e do R (TraceFarm, PDE e Clipes), sem mexer no sol: cor e intensidade por Vitrine, entrando por um objeto único (a Q7 vai acendê-la à noite). Deve parecer luz de vitrine de museu, e não objeto brilhando. Alvo: as 4 com luminância média a até 12% uma da outra, a TraceFarm a mais clara, sem estourar o branco.
- **Durante a entrada:** em `t = 0` o quadro continua 0% diferente da splash; as Vitrines não furam parede enquanto a sala cresce e não surgem de estalo. Veja como a P2 fez e melhore se preciso.
- **Retrato:** posições próprias se precisar; a TraceFarm inteira, com mais uma convidando ao gesto.
- **7 Vitrines:** alivie o fundo (com `?futuras` ele fica cheio).
- `/?quarto&vazio` mostra a sala sem Vitrines (é o que o gate da Q1 compara: ajuste só a URL dele). A home (`/`) não muda.

## Gate (`tools/gauntlet/q3-rodada.mjs`, porta 4414, build de produção)
1. Check, build e console limpos; `q1-rodada.mjs` passa com `&vazio`.
2. Regras de visibilidade da P2 na chegada, 1440x900 e 390x844: 4 Obras, até 15% de oclusão, vidro da TraceFarm de pelo menos 200 px (paisagem) e 150 px (retrato), as outras de pelo menos 120 px em paisagem; passagem de 1,2 m; porta e janela reconhecíveis; 60% das manchas de sol à vista.
3. Luminância por Vitrine; nenhuma mancha nova no piso e nas paredes fora da sombra das Vitrines (máscara e diferença contra `&vazio`).
4. Custo: chamadas, triângulos e ms por quadro com 0, 4 e 7 Vitrines; até 60 chamadas com 4 blocos e até +30% de ms sobre a sala vazia.
5. `t = 0` com 0%; folha densa da entrada (0,06 s) com Vitrines; interpenetração com paredes 0.
6. Pose parada: 0 desenhos por segundo. Memória estável em 20 entradas e saídas.
7. Sabotagens que reprovam: Vitrine sem sombra de contato; base 3 cm acima do piso; luz própria 3x mais forte; uma Obra atrás da outra.

Capturas em `docs/gauntlet/q3/rodada-1/` (até 8 MB): chegada, planta, cada Vitrine de frente e de três quartos, com e sem luz própria, 4 e 7, em paisagem e retrato, e uma `folha.png` rotulada para o dono. **Olhe em tamanho cheio antes de terminar:** qual Obra o olho acha primeiro? Os pedestais assentam no chão? O vidro parece vidro? Corrija antes de entregar.

## Limites
Só `src/scripts/quarto/vitrines/`, o gate, `docs/gauntlet/q3/`, a URL no `q1-rodada.mjs` e **um gancho pequeno** em `quarto.ts` e `modo-quarto.ts` (outro worker, a Q2, mexe em `modo-quarto.ts`, `splash/` e na home: não reformate). Se precisar expor função de luz em `materiais.ts`, mude o mínimo e prove que a sala vazia fica 0% diferente. Sem dependência nova, sem textura fotográfica, sem WebGPU, sem pós-processamento.

Máquina compartilhada: 1 servidor, 1 navegador, sem gates em paralelo, derrube tudo no fim (pelo PID da porta, nunca `taskkill` por nome). Instale antes: `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: se apertar, pare num passo verde e escreva `docs/gauntlet/q3/estado.md` (até 100 linhas). Commits em português, com a linha Co-Authored-By do seu próprio ambiente, se houver.

## worker_done
Hash; tabela PASS/FAIL; altura do vidro e luminância por Obra; custo com 0, 4 e 7; as 3 maiores fraquezas visuais.
