# A4 passaporte, rodada 3: canto reto

O dono decidiu: **canto reto**, como na capa real. O resto da rodada 2 (`1d59e09`) está aceito: não mexa em assinatura, selo, cores, lombada, miolo e dobradiça.

1. `CORTE_CANTO_BISEL` a zero e código do corte **removido** (contorno da capa, corte da folha, `userData`, textos da `ficha`): sem parâmetro morto. Os quatro cantos ficam com o mesmo chanfro fino da capa.
2. A **folha amarela** continua aparecendo: hoje quem a mostrava bem era o corte. Com o canto reto ela tem de ser lida pela lateral da abertura (13°) e por cima, como uma fita limpa, em frente, três quartos e na aproximação da Vitrine, com pelo menos a área visível do protótipo da A3 aprovado (meça nas mesmas câmeras). Ajuste só o recuo da folha; nada fura nada.
3. Confira a aresta de cima em tamanho cheio: capa, folha, miolo e contracapa em degraus claros, sem fresta de fundo e sem z-fighting.

Gate: os mesmos 20 itens, com o item do corte trocado por "cantos iguais" (4 cantos com o mesmo contorno até 0,1% H) e a sabotagem "corte de volta" reprovando. Artefatos em `rodada-3/` (até 2 MB) e `comparar-a4.png` regravado **na mesma câmera e proporção do estudo** (na rodada 2 a peça saiu mais de lado que o estudo e o texto parecia condensado). Atualize `estado.md`.

Só `pecas/passaporte.ts`, o gate do passaporte e `docs/gauntlet/a4/passaporte/`. Porta 4418, 1 servidor, 1 navegador, derrube tudo pelo PID. Commit com este briefing, com a linha Co-Authored-By do seu ambiente, se houver. Nunca faça push. worker_done: hash, tabela, área visível da folha antes e depois.
