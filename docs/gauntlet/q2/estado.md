# Q2 — Estado (A Chegada de Verdade)

Status: **Concluída** na branch `GUSTAVOHOOO/galeria-q2-chegada` (sem push). Gate Q2 (`node tools/gauntlet/q2-rodada.mjs 1`) **APROVADO 11/11** com `0` erros de console, `0` avisos WebGL e artefatos em `docs/gauntlet/q2/rodada-1/` (`1,65 MB`).

## O que foi entregue (ordem dos commits)
- **(a) Telemetria separada e entrada padrão:** `src/scripts/quarto/telemetria.ts` virou `import()` dinâmico apenas em `?quarto`/`?gate` (`0 B` na `/`). A home `/` baixa e pré-aquece o Quarto (`preaquecer: true`, `[0.25, 0]`) durante o carregamento, refletido na barra, e entra no Quarto em `2,60 s` reaproveitando peças, geometrias e HLR no mesmo `<canvas data-palco>`. `<main>` permanece no DOM (`sr-only`) sem cobrir o Quarto; canvas fica atrás do `<header>`.
- **(b) Caminhos de exceção:** `ErroSemWebGL` limpo (1 chamada `getContext`, 0 erros no console), pular em qualquer momento (`0,24 s` sem clique fantasma), movimento reduzido (`0,26 s` direto no Quarto montado), fallback para HTML rolável em sem-WebGL/`?splash=falha`/`>10 s`, reload repete, bfcache não repete e redesenha, aba oculta pausa/retoma sem salto, rotação/resize sem tranco.
- **(c) Logo do header em traço:** `src/scripts/quarto/logo-header.ts` anima surgimento do header (`1,06–1,28 s`), traço do contorno (`1,14–1,56 s`) e preenchimentos (`1,50–1,74 s`, total `~0,6 s`), limpando estilos inline ao final (`0,0000%` contra o header da `main`, `CLS = 0`).
- **(d) Medidor mobile:** `src/scripts/quarto/medidor.ts` (`2,9 KB` gzip, lazy só sob `?medir` e `?medir&sombra=leve` com mapa `2048` sem momentos), com métricas em letra grande, "Copiar resultado" e "De novo". Padrão (`4096` + momentos) preservado.
- **(e) Limpeza e otimização de transição:** removidos voo, pouso e troca 3D→SVG (`[data-splash-logo]`, `[data-splash-svg-final]`, `LOGO_COMPLETO_SVG`, `vooT`, `pular` da splash); `hlrSujo` elimina recálculo HLR em `0..0,115 s`; entrega separada no rAF seguinte derruba pior quadro CPU 4× no celular de `108,6 ms` para `33,3 ms`.

## Remoções e adaptações em `t5-rodada.mjs` e `t6-rodada.mjs`
Limites e referências de T5/T6 **não foram alterados**. Foram removidos ou adaptados somente itens de voo, pouso e troca 3D→SVG:

### `tools/gauntlet/t5-rodada.mjs`
- Removidas constantes `META_DIFF_TROCA_PCT`, `META_POUSO_DESVIO_PX`, `TEMPOS_VOO`, função `gerarFolhaVoo`, etapa `5a`/`5b` (capturas `2,59 vs 2,61` de troca 3D→SVG e voo `2,60–3,10 s`), e campos `trocaDesktop`, `trocaMobile`, `pouso` de `metricas`/`tudoOk`.
- Removido teste `7d` (`pularPosTroca` — pular durante o voo SVG).
- Adaptados `7a` (`fluxoNormalEReload`: valida chegada ao Quarto e reload), `7c`/`7e` (`pularMeioMontagem`/`pularEsc`: validam pouso no Quarto com header pronto em vez de voo SVG), `7f` (`movimentoReduzido`: valida Quarto montado), `7g` (`fallbackFalha`: valida HTML visível sem `[data-splash-logo]`) e `7i` (`determinismoEResize`: valida determinismo 3D em `1,4 s` e `2,4 s`, sem `seek(2,85)` do voo).
- Resultado ao rodar `t5-rodada.mjs`: **9/10 PASS**; única falha em `estabilidadePosImpacto` (`1220–1240 ms`), pré-existente da T6b que moveu o encaixe do R de `1,22 s` para `1,25 s`.

### `tools/gauntlet/t6-rodada.mjs`
- Removidos `2.75` e `3.1` de `TEMPOS_CAPTURA` (mantido até `2.60 s`), `META_POUSO_DESVIO_PX`, `META_DIFF_TROCA_MOBILE_PCT`, bloco de troca `2,59 vs 2,61` no celular e bloco de desktop `2,60 s`/`3,10 s` (mantidos `2,59 s` e pose `1024×1024` a `0,0000%`).
- Removidos testes de rotação em `t = 2,7 s` (voo SVG), `pousoMobile` (pouso da logo voando no header) e `pularPosTroca` (pular após `2,6 s` no voo SVG) da regressão T5.
- Adaptadas verificações de `alturaDinamicaERolagem` (testa rolagem restaurada via `?splash=falha` já que `/` termina no Quarto sem rolagem), `movimentoReduzido` (valida Quarto montado), `fallbackFalha` (HTML rolável sem `[data-splash-logo]`) e `10.1–10.6` (esperam `headerLogoPronta` / Quarto ativo).
- Resultado ao rodar `t6-rodada.mjs`: enquadramento 8/8, `0%` desktop, toque, regressão T5 10/10, barra/3G/reload/bfcache/lento/10 s/pular e `p95` CPU 4× (`23,5 ms`) **PASS**; duas falhas sem tocar nos limites: `rotacao 1,0s` (pré-existente da T6b, R fora da tela em `1,0 s` com `power2.in`) e `tempo3dProntoMs` CPU 4× em `1350 ms` (limite legado `800 ms` anterior ao pré-aquecimento do Quarto).

## Como rodar os gates
- Q2: `node tools/gauntlet/q2-rodada.mjs 1` (porta `4413`)
- T5 adaptado: `node tools/gauntlet/t5-rodada.mjs 6` (porta `4403`)
- T6 adaptado: `node tools/gauntlet/t6-rodada.mjs 3` (porta `4403`)

## Compatibilidade Q3 e fraquezas conhecidas
- `src/scripts/quarto/quarto.ts` e `src/scripts/quarto/modo-quarto.ts` não foram reformatados (diffs mínimos para preservar o gancho da Q3).
- **Fraqueza 1:** pré-aquecer o Quarto (`4096` + momentos) antes da montagem eleva `tempo3dProntoMs` em CPU 4× de `~600 ms` para `1350 ms`, fazendo a barra aparecer mais cedo em aparelhos lentos.
- **Fraqueza 2:** o desempenho real do mapa `4096` + `HalfFloat` momentos ainda depende da medição em hardware real no Redmi Note 9S e iPhone 13 via `/?medir` vs `/?medir&sombra=leve` (em emulação desktop o modo leve já cortou o pior quadro da descida de `41,6 ms` para `25,0 ms`).
- **Fraqueza 3:** no desktop Windows com barra de rolagem clássica, a transição do Quarto (`overflow: hidden`) para o fallback HTML (`scrollbar-gutter: stable`) desloca o container centralizado do header em `7,5 px` (15 px de calha), e o `medidor.ts` ainda pode registrar um pico inicial na montagem se o navegador sofrer pausa de GC/driver logo no 1º rAF.
