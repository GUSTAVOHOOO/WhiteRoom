# Q3, rodada 2

As Vitrines, a luz própria e os blocos ficaram ótimos: não mexa neles nem na composição. Acerte só isto:

1. **Como elas aparecem.** Na `folha-entrada-006s.png`, entre 1,02 e 1,26 s os pedestais são **fantasmas translúcidos**, e a sombra já está inteira no piso antes do corpo. Faça uma segunda forma: **sobem do piso**, sólidas (recorte por plano de piso ou escala em Y a partir do chão, sem transparência), com a sombra crescendo junto, uma logo depois da outra da porta para o visitante (ou o contrário, escolha e diga por quê), `inOut`, prontas até 1,46 s. O vidro e o Mini-mundo vêm junto com a base; o passaporte pousa por último. Deixe `?vitrines=sobem` e `?vitrines=esmaecem` **só para o dono comparar** (uma sai depois). Nada atravessa parede; `t = 0` continua 0%.
2. **Recompilação no fim do esmaecimento:** trocar `material.transparent` com `needsUpdate` muda o programa e compila no meio da descida. Conte programas e compilações de 0,9 a 1,6 s: **0 compilações** depois do aquecimento, nos dois modos. Aqueça as variantes antes da entrada.
3. **Produto limpo:** `modo-quarto.ts` importa `vitrines/telemetria` estaticamente (861 linhas) e as sabotagens vivem em `vitrines/index.ts`. Passe a telemetria para `import()` só com `?quarto` na URL, e as sabotagens para dentro dela. Meça os bytes (gzip) do módulo do Quarto antes e depois.
4. `sincronizarListaHtmlObras` refaz o HTML a cada quadro da entrada: só quando a lista muda.
5. Plaqueta: nome com a grafia da Obra ("TraceFarm", "SETAC² 2026"), e letra uns 20% maior.

Mesmos gates, mais o item 2 e uma folha da entrada por modo (0,06 s, paisagem e retrato) em `rodada-2/`. Grave também `docs/gauntlet/q3/rodada-2/comparar-entrada.png` com os dois modos lado a lado em 6 tempos. Sabotagem: forçar `needsUpdate` em 1,4 s e mostrar o FAIL. Commit com este briefing. Porta 4414, 1 navegador, derrube tudo. Nunca faça push. worker_done: hash, tabela, bytes, qual modo você recomenda e por quê.
