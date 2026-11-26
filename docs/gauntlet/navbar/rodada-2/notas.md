# Navbar Parede — Rodada 2 (Notas e Evidências)

Branch: `GUSTAVOHOOO/galeria-navbar` (base `6a9af92`, ponta rodada 1 `8907c8d`). Nenhum push ou merge realizado. Arquivos proibidos (`palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `porta.ts`, `vitrines/`) não foram tocados.

## Commits da Rodada 2 (um por item)

| Ordem | Hash | Descrição |
| --- | --- | --- |
| Crítica R1 | `dbc4d4e` | `docs(navbar): registra critica da rodada 1` |
| Testes R2 + Controle | `47a546e` | `test(navbar): amplia navbar-rodada.mjs para rodada 2 e registra controle 8907c8d` |
| Item 1 (Gravíssima) | `8faae4d` | `fix(navbar): torna mira visivel, trava regua movel em Contato e corrige Enter duplo na porta` |
| Item 2 (Grave) | `cc60166` | `fix(navbar): elimina cruzamentos na varredura, suaviza desvios e carrega regua movel sob demanda` |
| Item 3 (Moderada) | `160da25` | `fix(navbar): restaura presenca v2 na parede, amplia angulos parede e remove CONTATO duplicado` |
| Item 4 (Celular Contato) | `1a0e202` | `feat(navbar): Contato direto no topo movel e convite visivel na porta pela regua` |
| Item 5 (Versão simples) | `c5450ff` | `feat(navbar): reserva lugar fixo e discreto para Versao simples e fecha sabotagens 9/9` |

## Tabela PASS/FAIL

| Gate / Seção | Rodada 2 | Detalhe |
| --- | --- | --- |
| `npm run check` (`astro check`) | PASS | 0 errors, 0 warnings |
| `npm run build` | PASS | 8 páginas estáticas geradas |
| Bytes Home 3D (`<= +4.096 B` vs `6a9af92`) | PASS | `284.063 B` vs `279.986 B` (`+4.077 B`, margem `19 B`) |
| `navbar-rodada`: Desktop (7 janelas, chegada/aberto/apontado/4 Obras/extremos/voo) | PASS | `40/40` |
| `navbar-rodada`: Regra nova (mouse, teclado, destaque 3D, Contato → porta, Exposição → vitrine) | PASS | `splashExecs=0`, todos `true` |
| `navbar-rodada`: Celular (`390x844` régua deslizante + `844x390`) | PASS | `7/7` |
| `navbar-rodada`: R2 Item 1 (mira, régua em Contato, Enter duplo em Contato) | PASS | `mira op=1, px=142`, `stContato="Contato" yaw=19°`, `enter 2x → /contato/` |
| `navbar-rodada`: R2 Item 2 (varredura 5 viewports × 23 quadros + suavidade contínua) | PASS | `115/115`, `maxSalto=123,0 px`, `53` passos não-múltiplos de 12 |
| `navbar-rodada`: R2 Item 3 (encanto v2, parede na maioria dos olhares, sem duplicata) | PASS | `TraceFarm 77×41`, `SETAC² 75×40`, `parede 7/13 (-15°..+15°)`, `contatos390=1` |
| `navbar-rodada`: R2 Item 4 (celular Contato topo direto + régua 2 toques com convite) | PASS | `topoDireto=true`, `regua2Toques=true`, convite `120×44 px` sem caixa (`g=0,0, s=0,0`) |
| `navbar-rodada`: R2 Item 5 (`Versão simples` desktop, `390x844`, `320x568`) | PASS | `12 px`, sem caixa, contrastes `10,52 / 17,15 / 17,15:1`, `overflowX=false` |
| `navbar-rodada`: Sem JS, Sem WebGL, CPU 4x | PASS | `medMs=0,2`, `p95Ms=0,5` (`<= 1 ms`), parado `0` quadros |
| `navbar-rodada`: Sabotagens reais | PASS | `9/9` reprovadas pelo gate |
| `navbar-rodada`: Console limpo | PASS | `0` erros |
| `q6-rodada.mjs` (sem afrouxar) | PASS | 10/10 seções, `deltaLogo=0 px` nas 6 janelas, `critico=-534 B` vs `e797f78`, `total3d=+2.622 B`, `5/5` sabotagens |
| `integra-rodada.mjs` | PASS | Itens `a..j` aprovados (`g 39/39`, `h`, `i` 20 voltas + 4 viewports + 404/Contato, `j` 20 voltas móveis + desktop), console limpo, heap estável (`+0,62 / +1,30 MB`) |

## Prova dos Controles Negativos

1. **Ponta Rodada 1 (`8907c8d`, registrado em `controle-8907c8d.json`):** reprova em TODOS os 5 itens da Rodada 2:
   - **Item 1:** `miraOk=false` (`op=0, pxMiraDiff=0`), `reguaContatoOk=false` (reverteu para `"SETAC² 2026"` em `yaw=19°`), `enterContatoOk=false` (`apos2.path="/"`).
   - **Item 2:** `varredura=67/115` (`48` falhas de cruzamento em `R`, janela, `W`, moldura), `maxSaltoHeaderPx=468`, `passosNaoMultiplo12=0`, `continuoOk=false`.
   - **Item 3:** `tfBox1440=46×21`, `setacBox1440=48×22`, `paredeCount1440=2/13`, `contatosVis390Aberto=2`.
   - **Item 4:** `topoDiretoOk=false`, `regua2ToquesOk=false`, `conviteOk=false`.
   - **Item 5:** `r2Item5VersaoSimples=FAIL` (`rect=null` em `1440x900`, `390x844`, `320x568`).
2. **Protótipo `v2` (`ideias/navbar-estudo/r2/v2/site`, porta `4434` encerrada no `finally`):** reprova (`exit=1`): `Desktop 0/24` (`desvio 4,28–5,81 px` na quina, `baselineDiffPx=16,5`), `Regra Nova FAIL` (`hoverDestaque3d=false`, `hoverPortaAcende=false`), `Celular 0/7`.
3. **Base `6a9af92` / `e797f78`:** reprova nos controles de `navbar-rodada` (ausência de régua/parede) e `q6-rodada` (`menu=false, frase=false, porta=false, /contato/=404`).

## Peso (gzip-9 sobre `6a9af92`)

| Artefato | Bytes gz-9 |
| --- | ---: |
| `index.html` | 5.920 |
| `Base.*.css` | 5.002 |
| `Base.*.js` | 200 |
| `Splash.*.js` | 31.916 |
| `rotas.*.js` | 7.682 |
| `navbar.*.js` | 5.546 |
| `animacao.*.js` | 4.297 |
| `pecas.*.js` | 162.205 |
| `modo-quarto.*.js` | 50.667 |
| `navegacao.*.js` | 10.628 |
| **Total Home 3D (crítico + 3D)** | **284.063** (`+4.077 B` de `+4.096 B`) |
| `regua-movel.*.js` (sob demanda, retrato) | 1.786 (`q6` total `285.849 B`, `+2.622 B` vs `e797f78`) |

## Entrega Visual e Cópia do Site

- **Site estático (`dist/` completo):** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r2/site`
- **Capturas e comparativos lado a lado:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r2/`
  - Comparativos contra prints do dono: `comparativo-print5.png`, `comparativo-print6.png`, `comparativo-print8.png`
  - Comparativos contra protótipo `v2`: `comparativo-v2-aberto.png`, `comparativo-v2-apontado.png`, `comparativo-v2-mob-retrato.png`
  - Folha resumo + casos específicos: `folha-navbar-r2.png`, `r2-clipes-1635x664.png`, `r2-porta-1635x664.png`, `r2-pde-844x390.png`, `r2-mob-porta-convite-390x844.png`, `r2-simples-320x568.png`

Todas as capturas principais e comparativos foram inspecionados em tamanho cheio.

## 3 Maiores Fraquezas Honestas

1. **Proximidade de `CLIPES` com a borda direita da janela em `1440x900` (`yaw=0`..`+15°`):** para manter os 5 nomes na parede até `yaw=+15°` sem sair da borda direita (`x1 <= w - 4`), `CLIPES` foi posicionado em `sv = -0.278` com `hw = 0.048` (`s0 = -0.326` vs batente direito da janela `-0.3284`); não há cruzamento de pixel nem colisão, mas a margem visual até a moldura da janela é bem justa.
2. **Posição fixa de `VERSÃO SIMPLES` em `390x844` ao aproximar a porta (`r2-mob-porta-convite-390x844.png`):** em `top: 56px; left: 24px` (topo esquerdo livre do `VOLTAR`), o link fica legível e com alto contraste sobre a porta aberta, mas cruza visualmente a quina superior esquerda do batente da porta durante a aproximação de Contato.
3. **Folga estreita de orçamento de bytes (`+4.077 B` de `+4.096 B`, restando `19 B`):** o desvio contínuo completo (16 segmentos 3D + 5 viewports) somado ao slot `Versão simples` e ao overhead do `__vitePreload` do chunk dinâmico `regua-movel.ts` deixou apenas `19 B` de margem no teto de `+4.096 B`; futuras adições em `navbar.ts` ou `global.css` exigirão podar código equivalente antes de crescer.
