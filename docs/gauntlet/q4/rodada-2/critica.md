# Crítica Q4 (Rodada 2) — Navegação guiada no Quarto

- **Alvo:** `GUSTAVOHOOO/galeria-q4-navegacao`, `HEAD` `b927ba2` (R1 em `47877f8`, base da home `0981091`).
- **Veredito:** **PASS — Nota: 8,7 / 10** (os 6 itens da R1 foram corrigidos de verdade, o gate `q4-rodada.mjs 2` passou 11/11 com controle autêntico em `47877f8`, e na navegação da home em desktop e celular retrato não há falha perceptível ao visitante; ficam 3 pontos a resolver antes da integração com a Q5).

---

## 1. Verificação dos 6 itens da crítica R1 (Fase 1)

1. **Arrasto preso ao soltar sobre `<header>`, `Voltar`, fora da janela, `blur` e `lostpointercapture`:** **Corrigido** em `src/scripts/quarto/navegacao/gestos.ts:49-65, 81-91, 101, 152-222, 273-282` (`setPointerCapture` no `pointerdown`, liberação na pinça de 2 dedos, `lostpointercapture`, `blur` e `pointerup`/`pointercancel` em `window`).
2. **Etiqueta HTML e destaque 3D restritos ao nível `'quarto'`:** **Corrigido** em `src/scripts/quarto/navegacao/interface.ts:209` e `src/scripts/quarto/navegacao/index.ts:224, 411`. No nível `'obra'`, desktop exibe apenas a plaqueta 3D sem duplicar rótulo HTML e celular mantém `[data-nav-barra-movel]`.
3. **Enter/Space em `Voltar` devolve foco à lista:** **Corrigido** em `src/scripts/quarto/navegacao/interface.ts:141-157`, `src/scripts/quarto/navegacao/index.ts:63-67` e `src/scripts/quarto/navegacao/teclado.ts:110-117`.
4. **Zero alocações no arrasto com foco ativo:** **Corrigido** em `src/scripts/quarto/navegacao/poses.ts:57-86, 474-518`, `src/scripts/quarto/navegacao/interface.ts:69-71, 129-139` e `src/scripts/quarto/navegacao/index.ts:197-220` (`WeakMap` de cantos invalidado por pose/OBB + objetos scratch).
5. **`navegacao/` sob demanda na descida + telemetria separada:** **Corrigido** em `src/scripts/quarto/modo-quarto.ts:179-337, 657-668`, `src/scripts/quarto/navegacao/navegacao.ts` e `src/scripts/quarto/navegacao/telemetria.ts`. `modo-quarto` caiu de `48.362 B` para `40.028 B` gz (`< 43.630 B` da Q3), `navegacao.*.js` (`10.356 B` gz) não baixa em `?t=0`, buffer pré-carga preserva gestos cedos e `route.abort` degrada com `dataset.navEstado = 'indisponivel'` e `0 pageErrors`.
6. **Itens estáticos `li[data-obra-estatica="1"]` na lista:** **Corrigido** em `src/scripts/quarto/vitrines/index.ts:108-123` (`data-obra-id` e `data-tipo` anotados por título); verificado por leitura estática (hoje `src/content/projetos/` contém apenas `_modelo.md`).

## 2. Arquivos proibidos e diff dos gates (`47877f8..HEAD` e `0981091..HEAD`)

- `git diff --stat 0981091..HEAD` em `splash/`, `palco/`, `Header.astro`, `logo-header.ts`, `global.css`, `Base.astro`, `linhas.ts`, `materiais.ts`, `geometria.ts`, `luz.ts`, `camera.ts`, `parametros.ts` e `vitrines/vitrine.ts`: **vazio (0 alterações)**.
- `git diff --stat 0981091..HEAD -- tools/`: alterou apenas `tools/gauntlet/q4-rodada.mjs`.
- `git diff 47877f8..HEAD -- tools/gauntlet/q4-rodada.mjs`: **nenhum limite foi afrouxado**; apenas acrescentou `medirModoQuartoENavegacaoGz` e `rodarCasosCriticoR2` com controle autêntico via `git archive` + build completo de `47877f8` exigindo reprovação 5/5 no controle e aprovação 5/5 no `HEAD`.

## 3. Veredito dos gates e inspeção manual (porta `4423`)

- **`node tools/gauntlet/q4-rodada.mjs 2`:** **11/11 PASS** (`checkBuildConsole`, `viagens4e7Nos3Tamanhos` com `folgaMin = 0,407 m`, `margemMin = [6,5%, 6,5%]`, `angMax = 0°`, `gestosHistoricoRotacaoAba` com `10/10` back, `chegadaIdenticaEPuloToque` `0%`, `paradoZeroGlCpu4x50Viagens` com `parado = 0/0`, `GL = 0`, `pior4x = 16,7 ms`, `bytesHomeAte12KbGz` `+12.269 B` de `257.333 -> 269.602 B`, `acessibilidade`, `sabotagens4de4`, `correcoesCriticoR2` `5/5`, `controle47877f8Reprovou5de5` `5/5`, `artefatosAte8Mb` `4.41 MB`, `0` erros de console/WebGL/pageerror).
- **Inspeção manual no Chrome (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`, `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`):**
  - Todas as 4 Obras enquadradas de frente (`0°`), sem etiqueta duplicada no desktop, barra móvel com nome sempre visível no celular, `< Voltar` fixo sem cobrir logo/Vitrine;
  - Arrasto e soltura sobre `<header>`, fora do viewport e sobre `Voltar` encerram sem prender cursor/câmera;
  - Pinça de 2 dedos via CDP em `390×844` preserva zoom (`scale 1 -> 1.786`) sem swipe/aproximação em operação normal;
  - Swipe CDP e setas da barra móvel percorrem as 4 Obras em ordem;
  - Teclado via Tab até `SETAC² 2026`, Enter, Enter Q5 (`aoEntrar`), setas `ArrowRight`/`ArrowLeft`, Esc e Enter no `Voltar` devolvem foco ao item certo;
  - Movimento reduzido alterna por esmaecimento;
  - `WEBGL_lose_context`/`restoreContext` restaura a Obra aproximada;
  - Rede 3G (`750 kbps`, `200 ms` RTT, gzip) com toque cedo pula chegada sem aproximar e preserva toque dado antes do chunk chegar;
  - Bloqueio do chunk `navegacao.*.js` (`route.abort`) mantém Quarto vivo (`navEstado = "indisponivel"`, `0 pageErrors`).

## 4. Até 3 falhas (mais grave primeiro)

1. **Descarte/remontagem e troca de `<main>` para Q5 deixam estado preso e duplicam ouvintes ao remontar**
   - **Evidência:** `src/scripts/quarto/modo-quarto.ts:123, 180-337`, `src/scripts/quarto/quarto.ts:586-615`, `src/scripts/quarto/vitrines/index.ts:222`, `src/scripts/quarto/navegacao/teclado.ts:37-127`, `src/scripts/quarto/navegacao/interface.ts:292-300`, `src/scripts/quarto/navegacao/historico.ts:75-83`. `iniciarModoQuarto` retorna `void` sem `destruir()`/`pausar()`/`retomar()` e `quarto.destruir()` não destrói `navegacaoAtual`; `vitrines/index.ts:222` e `teclado.ts:37` ligam-se a uma referência única de `<ul data-quarto-obras>` (que fica órfã quando a Q5 troca `<main>`); sem `pausar()`, `teclado.ts` (`Esc`/`Setas`/`Enter` em `window`), `historico.ts` (`popstate`) e `[data-nav-superficie]` (`z-5`) seguem ativos com a Exposição aberta; chamar `iniciarModoQuarto` novamente duplica ouvintes em `window`/`document`; e `ui.destruir()` não limpa `data-visivel`, `tabindex`, `etiquetaEl.hidden`, `superficie.style.cursor` nem `root.dataset.navEstado`.
   - **O que mudar:** retornar de `iniciarModoQuarto` (e vincular a `quarto.destruir()`) controles de `destruir()`, `pausar()`, `retomar()` e `reconectarListaObras()`; limpar todo estado DOM em `ui.destruir()` e `gestos.destruir()`, apagar `root.dataset.navEstado` e proteger `historico.ts:iniciar()` contra disparar `history.back()` em remontagem intra-sessão.

2. **Corrida de pinça (2 dedos) cruzando a fronteira de download do `import()` no buffer pré-carga + `catch` sem retry**
   - **Evidência:** Reproduzida no Chrome (`corridaPincaFronteira`, `0` erros JS, `nivel: "obra"`, `obraAtual: "tracefarm"`): ao encostar o 1º dedo antes de `navegacao.*.js` chegar, o chunk resolve enquanto o dedo pressiona (`modo-quarto.ts:197-206` aborta `acPreIni`, incluindo `pointerdown`) e o 2º dedo vai direto para `gestos.ts`; ao soltar o 1º dedo, `onPreEnd` (`modo-quarto.ts:265-283`) não viu o 2º dedo e dispara `{ tipo: 'toque' }`, aproximando a Obra no meio da pinça. Também: o `.catch` (`modo-quarto.ts:317-323`) trava `falhaNavegacao = true` permanentemente sem retry; e `enquadrarObraNoQuartoMovel` em `movimentoReduzido` (`navegacao/index.ts:540-552`) só atualiza `sincronizarUi()` depois do esmaecimento.
   - **O que mudar:** manter um ponteiro de `pointerdown` pré-carga em transição cancelável caso `gestos.ts` receba um 2º dedo (ou cancelar qualquer gesto pré-carga pendente quando `ponteirosAtivos.size >= 2`); permitir nova tentativa após erro de rede ao próximo gesto; chamar `sincronizarUi()` antes de `ui.esmaecer()` em `enquadrarObraNoQuartoMovel`.

3. **Folga mínima de 19 B no teto gzip da home (`+12.269 B <= 12.288 B`), código enxugável e afastamento em `844×390`**
   - **Evidência:** `resumo.json` mostra o chunk extra `camera.*.js` (`2.138 B` gz) causado por `navegacao/poses.ts:3-4` importar `avaliarPoseFinal` (`../camera`) e `PARAMETROS_QUARTO` (`../parametros`), dividindo o código entre `modo-quarto.*.js` e `navegacao.*.js`. Somam-se 111 linhas de buffer pré-carga em `modo-quarto.ts` (inclusive seletor morto `[data-nav-voltar], [data-nav-barra-movel]` antes de a UI existir), 3 SVGs inline repetidos + classes `wr-nav-*` longas em `NavegacaoQuarto.astro`, `pointerup`/`pointercancel` duplicados em `superficie` + `window` (`gestos.ts:275-281`) e `cam.clearViewOffset()` sem uso (`navegacao/index.ts:172`). No celular paisagem `844×390 dpr 3`, `TraceFarm` fecha `6,5%` de margem na área útil (~`254 px`), mas recua até quase a quina da sala, expondo o recorte lateral da parede R na captura em tamanho cheio.
   - **O que mudar:** expor `avaliarPoseFinal`/parâmetros via `InstanciaQuarto` para eliminar o split `camera.*.js` (ganho potencial na casa de centenas/milhares de bytes de overhead), enxugar o buffer e usar `<symbol>`/`<use>` + classes curtas em `NavegacaoQuarto.astro`, remover os 2 listeners redundantes em `superficie` e `clearViewOffset()`.

## 5. 4 capturas boas copiadas para `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q4-r2/`

- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q4-r2/desk-hover-tracefarm.png`
- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q4-r2/desk-1440-tracefarm.png`
- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q4-r2/mob-390-quarto.png`
- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q4-r2/mob-390-setac2.png`

## 6. O que ficou sem conferir

- **Aparelhos físicos (iPhone / Android reais):** tudo validado em Chromium emulado (`390×844 dpr 3` e `844×390 dpr 3`).
- **Gates anteriores (`q1`, `q2`, `q3`, `q23`, `t6`):** não re-executados nesta auditoria (verificado apenas via `git diff` que não houve mudança em código proibido nem nos scripts de gate, e confirmado `modo-quarto = 40.028 B < 43.630 B` da Q3).
- **Integração viva com `GUSTAVOHOOO/galeria-q5-rotas`:** `/obras/<slug>/`, troca real de `<main>` e `pausar`/`retomar` auditados apenas por leitura estática.
- **`bfcache` completo restaurado em Obra via `pageshow({ persisted: true })`:** verificado por leitura de `palco.ts`/`quarto.ts` e indiretamente pelo `saiuDoSiteOk` do gate; não disparamos `pageshow(persisted)` manual estando aproximado numa Obra.
