# Q4 — Navegação guiada no Quarto (Rodada 2)

Rodada de correção dos itens reprovados pela crítica da rodada 1 ([`critica.md`](../rodada-1/critica.md)), nascida da ponta `47877f8` na branch `GUSTAVOHOOO/galeria-q4-navegacao`, mantendo zero alterações nos arquivos proibidos e todos os limites originais dos gates intactos.

## Commits desta rodada (um por item)

| Item | Commit | O que foi feito |
|---|---|---|
| Crítica R1 | `170d388` | Cópia integral da crítica da rodada 1 em `docs/gauntlet/q4/rodada-1/critica.md`. |
| 1. Arrasto preso | `e382978` | `setPointerCapture` no `pointerdown` em `gestos.ts`; `pointerup`, `pointercancel`, `lostpointercapture` e `window.blur` encerram o arrasto e restauram cursor/estado; pinça de 2 dedos libera captura para preservar `touch-action: pinch-zoom`. |
| 2. Etiqueta e destaque 3D | `13bf463` | Restritos a `nivel === 'quarto'` (`interface.ts` + `index.ts`) e limpeza de `obraHover` ao iniciar viagem. No nível `'obra'`, o nome da Obra segue visível na plaqueta 3D (desktop) e na barra inferior `[data-nav-barra-movel]` (celular), sem duplicação e sem sumir. |
| 3. Enter em Voltar | `a87436f` | Ativar `[data-nav-voltar]` por teclado (`Enter`/`Space` ou `detail === 0`) devolve o foco ao botão correspondente da Obra em `main [data-quarto-obras]`. |
| 4. Alocação no arrasto com foco | `ad4f7ca` | Cache `WeakMap` dos 8 cantos em mundo (`obterCantosTotalEmCache` em `poses.ts`, invalidado só se a pose/OBB da Vitrine mudar) + reuso de objetos scratch em `projetarAncoraEtiquetaTela`, `obterAreaUtil` e `sincronizarUi`. |
| 5. `navegacao/` sob demanda | `645112d`, `746cd8e`, `c2f312a` | `import('./navegacao/navegacao')` disparado no início da descida (fora do carregamento inicial e fora de `?t=`), pronto antes de o Quarto aceitar gestos; buffer pré-carga de toque/swipe/roda/teclado preserva gestos dados antes de o chunk chegar (inclusive ponteiro cruzando a fronteira de carga) e fallback gracioso se o download falhar (`dataset.navEstado = 'indisponivel'`, 0 `pageErrors`, Quarto vivo); telemetria de medição movida para `navegacao/telemetria.ts`. |
| 6. Itens estáticos na lista | `5d263eb` | `sincronizarListaHtmlObras` em `vitrines/index.ts` anota `data-obra-id` e `data-tipo` em `li[data-obra-estatica="1"]` quando `src/content/projetos/` tiver entradas estáticas, permitindo que `teclado.ts` extraia o `id` e restaure o foco. |

## Tabela PASS / FAIL — Gate `tools/gauntlet/q4-rodada.mjs 2` (porta `4423`)

| Critério | Status | Medida |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros / 0 avisos · `astro build` OK · `0` erros console · `0` avisos WebGL · `0` pageErrors |
| `viagens4e7Nos3Tamanhos` | **PASS** | 4 Obras e `?futuras` (7 Vitrines) em `1440×900`, `1920×1080 dpr 1,25` e `390×844 dpr 3`: folga mínima `0,407 m` (`>= 0,25 m`), margem `6,50%–6,50%` (`5%–8%`), ângulo `0,000°`, `Δ² <= 0,00190 u`, interrupções `15/45/80%` sem salto |
| `gestosHistoricoRotacaoAba` | **PASS** | Arrasto, hover, 2º clique Q5 (`aoEntrar`), roda pulso + 40 eventos inércia, cliques rápidos, `10/10` voltar do navegador, reload empilhado + sair do site, aba escondida (`0` renders oculta), celular (swipe, nome sempre visível, setas, toque, `pointercancel`, pinça 2 dedos, rotação no meio da viagem) |
| `chegadaIdenticaEPuloToque` | **PASS** | `1440×900`: `t=0` `0,0000%` · final `0,0000%`; `390×844 dpr 3`: `t=0` `0,0000%` · final fora barra HTML `0,0000%`; pular chegada com toque não aproxima Obra |
| `paradoZeroGlCpu4x50Viagens` | **PASS** | Parado `1,2 s`: `0/0` (Quarto e Obra); `0` compilações/envios GL; pior quadro CPU 4×: **`24,9 ms`** (`16,7` / `24,9` / `16,8 ms`, teto `<= 50 ms`); 50 viagens estáveis (`44/7/15 → 44/7/15`, heap `+0,66 MB`) |
| `bytesHomeAte12KbGz` | **PASS** | `257.333 B` (`0981091`) → `269.602 B` (**`+12.269 B`** `<= 12.288 B` gzip); `modo-quarto` **`40.028 B` gz** (`-3.602 B` abaixo do teto Q3 de `43.630 B`); `navegacao.*.js` `10.356 B` gz carregado sob demanda na descida; telemetria lazy `11.350 B` gz |
| `acessibilidade` | **PASS** | Lista única `main [data-quarto-obras]`, Tab `tracefarm → clipes → pde → setac2`, foco visível, Enter/Esc devolvendo foco, `aria-live`, alvos `>= 44×44 px`, zoom `200%`, movimento reduzido por esmaecimento |
| `sabotagens4de4` | **PASS** | `4/4` sabotagens (`vitrine-no-caminho`, `roda-sem-trava`, `laco-nao-para`, `voltar-pula-nivel`) reprovaram como esperado |
| `correcoesCriticoR2` | **PASS** | `5/5` casos novos aprovados no `HEAD` (detalhamento abaixo) |
| `controle47877f8Reprovou5de5` | **PASS** | `5/5` casos novos reprovaram na ponta anterior `47877f8` (controle obrigatório) |
| `artefatosAte8Mb` | **PASS** | `4,39 MB` (`<= 8 MB`) em `docs/gauntlet/q4/rodada-2/` |

## Prova dos casos 1 a 5 — `HEAD` vs controle `47877f8`

| Caso | `47877f8` (controle — tem de reprovar) | `HEAD` (rodada 2 — tem de passar) |
|---|---|---|
| **1. Arrasto solto fora / header / Voltar / blur / lostpointercapture** | **FAIL**: ao soltar sobre `<header>`, cursor preso em `"grabbing"`, `emMovimento: true`, hover sem botão gira `39,06°`; soltar fora e `lostpointercapture` também travam | **PASS**: soltar sobre `<header>` (`deltaYaw = 0,000°`, `emMovimento: false`, cursor `"pointer"`), sobre `Voltar`, fora da janela, `blur` e `lostpointercapture` encerram limpo |
| **2. Etiqueta e destaque 3D só no nível `'quarto'`** | **FAIL**: na Obra aproximada, `[data-nav-etiqueta]` segue visível no hover e no foco (`diffHoverObra = 2,2664%`, `diffFocoObra = 2,3020%`) | **PASS**: `[data-nav-etiqueta]` oculta no hover e no foco em `'obra'`, `diffHoverObra = 0,0000%`, `diffFocoObra = 0,0000%`; no celular `[data-nav-barra-movel]` segue exibindo `"TraceFarm"` sem duplicar |
| **3. Enter no botão Voltar devolve foco à lista** | **FAIL**: `document.activeElement` cai em `BODY` (`obraFocada: null`, etiqueta de foco oculta) | **PASS**: foco retorna a `BUTTON[data-obra-botao="setac2"]` com etiqueta de foco `"SETAC² 2026"` (`data-foco="1"`) |
| **4. Arrasto com foco sem alocação por quadro** | **FAIL**: `HeapProfiler` (`samplingInterval: 64`, 70 quadros rAF com foco em `pde`) captura `4` amostras / `1.104 B` em `obterCantosTotalMundo` | **PASS**: `0` amostras / `0 B` em `obterCantosTotalMundo` com foco mantido em `pde` durante os 70 quadros |
| **5. `navegacao/` sob demanda na descida + teto `modo-quarto` + atraso/falha** | **FAIL**: `modo-quarto = 48.362 B` gz (`> 43.630 B`), `navegacaoGz = 0` (embutido no carregamento inicial) | **PASS**: `modo-quarto = 40.028 B` gz (`< 43.630 B`, `-3.602 B`), `navegacao.*.js = 10.356 B` gz; `0` requests em `?t=0`; pronto ao concluir a descida; toque antes de carregar aproxima `tracefarm` após chegada do chunk; falha (`route.abort`) mantém Quarto vivo com `0` `pageErrors` e `navEstado="indisponivel"` |

## Regressão dos gates anteriores (`q2` e `q3`, porta `4423`)

| Gate | Resultado | Detalhes |
|---|---|---|
| `q3-rodada.mjs` (porta `4423`) | **11/12** (igual à `0981091`) | `telemetriaSobDemanda` **voltou a PASS** (`modo-quarto`: `43.630 → 40.028 B` gz, `-3.602 B`; telemetria lazy `11.350 B` gz). Visibilidade, luminância, `0%` manchas fora, `0%` em `t=0`, `0` compilações, parado `0/0`, memória `20×` (`43→43`), `5/5` sabotagens e `nomesEmHtml` **PASS**. Único `FAIL`: `custoChamadasEMs` (`42 dc <= 60`, `0,54 ms` vs `0,46 ms` na máquina compartilhada — já reprovava na `0981091`). |
| `q2-rodada.mjs` (porta `4423`) | **11/11 PASS** | `ate260IgualT6 = 0%`, `descidaIgualQ1 = 0%`, projeção `0,1091 px`, `headerFinalECls = 0% / CLS 0`, `CPU 4× desk = 41,7 ms / mob = 50,0 ms` (OK), `14/14` exceções + medidor, contexto único, parado `0/0`, memória `10×` estável e `3/3` sabotagens **PASS**. |

## Auditoria de arquivos proibidos e inspeção visual

- `git diff --stat 0981091` em `Header.astro`, `Base.astro`, `global.css`, `splash/`, `palco/`, `logo-header.ts`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` e `vitrines/vitrine.ts`: **vazio (0 alterações)**.
- Capturas inspecionadas em tamanho cheio (`obra-tracefarm-1440x900.png`, `obra-tracefarm-390x844.png`, `visao-geral-destaque.png`, `visao-geral-foco.png`): sem rótulo flutuante duplicando a plaqueta na Obra aproximada no desktop, barra inferior móvel legível e constante no celular, e rótulos limpos de hover/foco apenas na visão geral.

## As 3 maiores fraquezas

1. **Margem justa no orçamento total de bytes da Q4 (`+12.269 B` contra teto de `12.288 B` gzip, folga de `19 B`):** separar `navegacao/` do `modo-quarto` liberou `3,6 KB` no teto da Q3 (`40.028 B < 43.630 B`) e tirou `10,3 KB` do caminho crítico inicial, porém o `medirDistGzipHome` da Q4 soma todos os chunks de `dist/_astro/` (incluindo o chunk lazy `navegacao.*.js` e o split `camera.*.js` gerado pelo Rollup), pagando o overhead de dicionário gzip separado. Qualquer acréscimo futuro na home precisará cuidar para não provocar novos splits do Rollup.
2. **Alinhamento do botão `Voltar` acoplado à geometria atual do `Header.astro` (`h-16`, `max-w-5xl`):** por não poder tocar em `Header.astro` nem em `global.css`, o posicionamento fixo do `Voltar` assume a faixa atual de `64 px` e `64rem`; na Q6, quando a navbar definitiva entrar com Menu de Obras e idioma, o botão precisará ser integrado ao header.
3. **Validação em aparelhos físicos ainda pendente (iPhone 13 / Redmi Note 9S):** o comportamento de `setPointerCapture` em toque com `touch-action: pinch-zoom`, `visualViewport` dinâmico e o buffer pré-carga sob rede móvel real foram validados em Chromium emulado (`390×844 dpr 3`), mas precisam de rodada nos aparelhos físicos antes do aceite final.
