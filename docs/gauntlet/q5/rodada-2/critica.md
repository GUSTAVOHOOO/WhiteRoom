# Crítica — Q5 Rotas com o 3D vivo (Rodada 2)

**Veredito:** **PASS — 9,0 / 10**  
**Alvo inspecionado:** `GUSTAVOHOOO/galeria-q5-rotas` em `8ae0c78` (rodada 1 em `591710a`, base `0981091`).

## 1. Itens da crítica da rodada 1 (todos corrigidos)
1. **Pico `ida-0` (`InlineNode::ShapeTextIncludingFirstLine`)**: resolvido com aquecimento ocioso de tipografia (`src/scripts/rotas/roteador.ts:175-222`) e adiamento de `#wr-anuncio` + foco por 1 rAF (`src/scripts/rotas/roteador.ts:498-509`).
2. **`/?quarto=parado` e `/?vazio` travando na volta**: corrigido com `assinaturaModoEspecial` (`src/scripts/rotas/caminho.ts:53-59`, `src/scripts/rotas/roteador.ts:150,603-616`). Testado com `voltaQuartoParadoOk: true` e `voltaVazioOk: true`.
3. **Aborto após `await` em `garantirERetomarQuarto` e `pageshow persisted` no meio da Passagem**: corrigido com checagem de `signal?.aborted` após cada `await` (`src/scripts/rotas/palco-ciclo.ts:128,145,149,162,166`, `src/scripts/rotas/roteador.ts:456`) e cancelamento/reconciliação em `pageshow` (`src/scripts/rotas/roteador.ts:660-687`).
4. **Contrato Q4 (`<ul data-quarto-obras>` desanexado no `replaceWith`)**: corrigido entregando `listaObras` conectada via `retomar(listaObras)` e evento `wr:quarto-remontado` após `replaceWith` (`src/scripts/rotas/palco-ciclo.ts:191-206`, `src/scripts/rotas/roteador.ts:494`, `src/scripts/rotas/tipos.ts:13-16`). Conferido contra `GUSTAVOHOOO/galeria-q4-navegacao` (`modo-quarto.ts:716`, `navegacao/index.ts:806`, `navegacao/teclado.ts:142`, `vitrines/index.ts:265`, `historico.ts`).
5. **Gate honesto**: 4 sabotagens mutam bundle/HTML real via `page.route` (`tools/gauntlet/q5-rodada.mjs:1703-1848`); bfcache cross-origin real (`127.0.0.1`↔`localhost`); sem fake `document.hidden`; rotação `900x600` mantida na volta (`0,0%` diff); `__wrIniciarJanela` não zera mais `__wrUltimoRaf`.
6. **`redimensionamentoPendente` morto em `palco.ts`**: removido em `ffd04a6`; `retomar()` checa dimensões/DPR reais (`src/scripts/palco/palco.ts:252-260`). `npx tsc --noEmit` limpo.

## 2. Veredito do gate e do pico
- **Gate (`node tools/gauntlet/q5-rodada.mjs 2`)**: **PASS** (`pior4x = 16.8 ms`: desktop `16.7 ms` / `ida-0 = 8.5 ms`, mobile `16.8 ms` / `ida-0 = 8.4 ms`, `compiles+ = 0`, `drawsExp = 0`, `4/4` sabotagens reais detectadas, bytes `+7.663 B` crítico e `+8.110 B` total 3D, folga `82 B`).
- **O que mudou na medida vs produto (comparação na mesma hora, CPU 4x, sem aquecimento do gate)**:
  - **Melhora real do produto** (`591710a` vs `8ae0c78`, contextos isolados sem `semJsESemWebGL`): `ida-0` caiu de `74.9 / 58.2 / 58.3 / 58.2 ms` (`591710a`) para `16.6 / 24.9 / 16.6 / 16.6 ms` (`8ae0c78`) em desktop (`tracefarm`, `pde`, `setac2`, `clipes`) e de `41.6 ms` para `16.7 ms` em mobile; `idle-quarto` durante o aquecimento ocioso permaneceu em `8.5 ms`.
  - **Efeito da ordenação do gate (`11695e6`)**: mover `semJsESemWebGL` antes de `vinteIdasEVoltas` pré-aquece o processo do Chrome para o 1º título `> 26` caracteres (`"PDE Solver Studio — WhiteRoom"`). Sem esse passo prévio, o 1º Chrome frio ainda registrou `91.6 ms` em `ida-1-pde` (`ida-0-tracefarm = 50.0 ms`) e `124.8 ms` quando `pde` foi a 1ª ida absoluta (`591710a` deu `99.8 ms` e `116.4 ms` nos mesmos testes) — atribuível ao shader D3D11 da barra de abas do próprio Chrome (`BrowserRasterWorker`), ocorrendo uma vez por processo do Chrome.
  - **`0981091`**: commit base (`galeria-q23-home`) não possui rotas `/obras/` nem roteador, portanto não tem `ida-0`/`ida-1`; a comparação direta de `ida-0`/`ida-1` na mesma hora foi feita contra `591710a` (rodada 1).

## 3. Até 3 falhas (mais grave primeiro)
1. **Ordem do gate mascara pico frio de título >26 chars e esconde latência de 1º contexto (`tools/gauntlet/q5-rodada.mjs:440-444`)**: rodar `semJsESemWebGL` antes de `vinteIdasEVoltas` aquece o shader de UI do Chrome no processo, reduzindo o pior quadro medido para `16.8 ms` enquanto um Chrome frio sem pré-aquecimento bateu `50.0 ms` (`ida-0-tracefarm`) e `91.6–124.8 ms` (`pde`). **O que mudar:** manter `semJsESemWebGL` em contexto ou processo separado (ou registrar separadamente o pico do 1º processo frio vs contextos subsequentes) para não mascarar regressões de 1ª pintura/UI.
2. **Folga de bytes de apenas 82 B e aquecimento tipográfico sem `document.fonts.ready` (`src/scripts/rotas/roteador.ts:176-222`)**: o orçamento 3D está em `+8.110 / 8.192 B` (`82 B` de folga), e `agendarAquecimentoTipografia()` não aguarda `document.fonts?.ready` nem replica as classes/padding (`px-6`) do `<main>` (usa `width:768px` em vez de `720px`). Hoje não há web fonts (`@font-face`/`.woff2`), mas se entrarem na fase 4, o aquecimento medirá fonte fallback antes da web font carregar. **O que mudar:** aguardar `document.fonts?.ready` dentro de `agendarAquecimentoTipografia` e enxugar redundâncias pequenas (ex.: constantes não importadas ou `criarMain404Seguro`).
3. **Bordas menores de modo especial, rolagem pós-fade e fallback sem Navigation API (`src/scripts/rotas/roteador.ts:604,631,655-657`)**:
   - `modoDestino !== '' && modoDestino !== modoEspecialInicial` (`roteador.ts:604`) deixa voltar de `/?vazio` para `/` via SPA mantendo o Quarto vazio sob a URL `/`;
   - `scroll: 'after-transition'` (`roteador.ts:631`) restaura a rolagem após `promessaFim` (~380 ms), podendo gerar um salto visual no fim do fade-in ao voltar para uma Exposição rolada;
   - Sem Navigation API, `pagehide` (`roteador.ts:655-657`) marca `wr_voltar_sem_splash=1` mesmo saindo para outro site, pulando a splash numa entrada nova subsequente na mesma aba.
   **O que mudar:** tratar `modoEspecialInicial === 'vazio='` (ou diferenciar `''`) ao voltar para `/`, restaurar rolagem imediatamente após `replaceWith` (antes do fade-in), e manter marca de volta preferencialmente para navegação interna.

## 4. Fluxos manuais e inspeção visual (1440x900 e 390x844 dpr 3)
- Todos os fluxos dirigidos passaram sem erros de console/página: ida/volta para as 4 Obras, Próxima Obra em ciclo completo (`0` draws pausado), 10 idas rápidas (`65 ms`), voltar no meio da saída (`130 ms`) e da entrada (`480 ms`), reload na Obra + volta sem splash, link direto desktop e mobile com pré-carga ociosa, 404 com marcação XSS (`<svg>` e `<img>`) escapada em `textContent`, sem JS mobile, e movimento reduzido (`126 ms` / `157 ms`).
- Quadros da Passagem e primeiro quadro da volta inspecionados em tamanho cheio (`1440x900` e `390x844`): esmaecimento limpo para `#fafaf8` e retorno imediato na pose correta sem canvas branco, clarão ou salto de câmera.
- 4 capturas salvas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q5-r2/`:
  - `01-quarto-apos-volta-1440x900.png`
  - `02-exposicao-tracefarm-1440x900.png`
  - `03-exposicao-setac2-390x844.png`
  - `04-pagina-404-1440x900.png`

## 5. O que ficou sem conferir
- `visibilitychange` real para `hidden` (limitação do Chromium headless já documentada em `notas.md`).
- Dispositivos móveis físicos (iPhone 13 e Redmi Note 9S).
- Integração executada em conjunto com `GUSTAVOHOOO/galeria-q4-navegacao` (validada apenas por inspeção de código/assinaturas).
- Bateria completa das regressões `q1`, `q2`, `q3`, `q23` e `t6` nesta execução (registradas apenas na `notas.md` da rodada 2).
