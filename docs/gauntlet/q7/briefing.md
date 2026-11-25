# Q7: hora do dia, noite e relógio de sol

Você é o construtor da iluminação por hora. Trabalhe só na sua worktree, nascida da `main` após `Q24`, `Qualidade` e `Q6`. Nunca faça push. Código limpo e tipado, em português, com `GLOSSARY.md`.

## Leia primeiro (só isto)
1. `GLOSSARY.md`; `docs/decisoes-galeria.md`: "Hora do dia", "Arte" (sem pós-processamento), "P1 aprovada", "Respostas do dono (2026-11-25, madrugada)"
2. `docs/plano-galeria.md` ("Depois do lançamento: janela mostrando o céu da hora")
3. `0981091`: `src/scripts/quarto/{luz,camera,materiais,parametros,quarto,modo-quarto}.ts`, `src/scripts/quarto/vitrines/luz.ts`; de Q24 (`a028f4b`): `quarto/{camera,materiais,quarto}.ts`, `vitrines/luz.ts`; de Q6: `Header.astro`

## O que construir
Base fechada em `docs/decisoes-galeria.md` ("Hora do dia"):
1. **Quatro climas contínuos (`src/scripts/quarto/hora-dia.ts`):** manhã, meio-dia (âncora P1: azimute `51°`, elevação `41°`), fim de tarde dourado e noite. Interpolação suave em ciclo de `24 h` (contínua entre `23:59` e `00:00`). Lê só `new Date()` do aparelho (**nunca** geolocalização); aceita `?hora=HH:MM` só para gates e comparação.
2. **Arco coreografado e noite branca:** direção de sol/lua fica num arco onde W e R projetam sombras legíveis no piso e nenhuma Vitrine fica no escuro. À noite o Quarto segue **branco** em meia-luz azulada (`EstadoLuz`: `corCeu` e `corCavidade` azuladas, lua fraca desenha W e R no piso) e `EstadoLuzVitrines` acende **todos** os Mini-mundos por dentro (inclusive `setac2`, que é `0.0` de dia) — sem pós-processamento nem céu fora da janela.
3. **Chegada contínua:** `t = 0` (splash e troca) continua `0,0000%` igual à `0981091` em qualquer hora; durante `0..1,5 s` da descida, direção solar e atmosfera interpolam suavemente da splash até a hora atual.
4. **Relógio de sol na barra (`RelogioSol.astro`):** controle pequeno encaixado na navbar da Q6, padrão hora real, arrastável por ponteiro e teclado (`role="slider"`, `0..24`, setas), alvos `>= 44×44 px` no celular (popover compacto se necessário) e ação rápida "Agora". Atualiza `definirLuz` + `definirLuzVitrines`, chama `sinalizarMovimento` da Qualidade durante o arraste e congela (`0` desenhos/s) ao soltar.

## Arquivos e contrato com outras tarefas
- **Pode:** `src/scripts/quarto/hora-dia.ts` (novo), `src/components/RelogioSol.astro` (novo), acréscimos em `quarto/{luz,quarto,modo-quarto}.ts`, `vitrines/luz.ts`, encaixe na barra de `Header.astro`, `tools/gauntlet/q7-rodada.mjs`, `docs/gauntlet/q7/`.
- **Não pode:** `splash/`, `linhas.ts`, `geometria.ts`, `vitrines/{composicao,medidas,vitrine}.ts`, `vitrines/mini-mundos/`, `rotas/`, `navegacao/`, `MenuObras`, `FraseInicial`.
- **Disputas e ordem:** `quarto.ts` e `vitrines/luz.ts` cruzam com **Q24** (`a028f4b`); `luz.ts`, `quarto.ts` e `modo-quarto.ts` cruzam com **Qualidade** e **Q4**; `Header.astro` cruza com **Q6** e **Q8**. **Nasce após Q24+Qualidade+Q6** (`hora-dia.ts` puro pode ser adiantado em paralelo) e **mergeia antes de Q8**.

## Gate (`tools/gauntlet/q7-rodada.mjs`, porta 4427, build, `1440×900`, `390×844 dpr 3`)
1. Check, build e `0` erros console/WebGL; `0` chamadas a `navigator.geolocation`.
2. **4 climas (`?hora=08:00`, `12:30`, `17:45`, `23:00`):** `t = 0` com `0,0000%` contra `0981091` em qualquer hora; `12:30` preserva iluminação da P1; às `23:00`, paredes mantêm luminância `55–195` sRGB (meia-luz azulada, `B > R` >= `6` sRGB), sombra W/R no piso legível (contraste `>= 10` sRGB) e as 4 Vitrines acesas (`spread <= 20%`).
3. **Continuidade 24 h:** 24 amostras (`00:00` a `23:00`, mais `23:55`→`00:05`) com diferença máxima por hora `<= 18` sRGB.
4. **Relógio de sol:** arraste 0→24 h e teclado mudam a cena; `0` compilações de shader no arraste; CPU 4× pior quadro `<= 50 ms`; `0` desenhos/s `300 ms` após soltar; alvo `>= 44×44 px` no celular.
5. **Controle (versão anterior reprova):** comparar `?hora=12:30` vs `?hora=23:00` na base (`0981091` / pré-Q7) dá `0,00%` de diferença e `0` relógio de sol na barra -> **FAIL**. Bytes extras na home `<= 6 KB` gzip.

## O que o dono precisa ver
Folha lado a lado dos 4 climas (`08:00`, `12:30`, `17:45`, `23:00`) em `1440×900` e `390×844`, recorte das Vitrines acesas e sombra lunar W/R à noite, e captura do relógio de sol aberto na barra.

Máquina compartilhada: 1 servidor (porta `4427`), 1 navegador, sem gates em paralelo, derrube pelo PID da porta, nunca `taskkill` por nome. Outros workers usam 4416, 4419–4426. Playwright: `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`. `npm ci` na raiz e em `tools/gauntlet`. Contexto até 45%: pare num passo verde com `docs/gauntlet/q7/estado.md`. Commits em português.

## worker_done
Hash; tabela PASS/FAIL; luminâncias/contrastes nos 4 climas; pior quadro no arraste (CPU 4×); bytes extras; 3 maiores fraquezas.
