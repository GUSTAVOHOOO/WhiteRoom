# Crítica Independente — Integração Parte 5, Rodada 2 (`3ce7d98` / código `169a3fb`)

- **Alvo:** branch `GUSTAVOHOOO/galeria-integra`, ponta `3ce7d98` (código `169a3fb`: `d577d3d`, `7650457`, `1a738b8`, `169a3fb`), Rodada 2 sobre `391e0c6` (`FAIL 7,8` em [critica-integra-5.md](./critica-integra-5.md)).
- **Veredito:** **PASS — 9,0 / 10** *(critério: `>= 8,5` e nenhuma falha perceptível pelo visitante)*.
  - As três falhas que reprovaram a Rodada 1 foram corrigidas de forma real e verificada por medição independente: (1) a primeira tela a frio empatou/superou a `99258fb` solo aprovada e o piso físico `EMPTY HTML` da máquina (`Sonda 2 <= 200 ms` medida sobre `r0->r1` é limite inválido neste host), (2) o pouso móvel `390×844 dpr 3 CPU 4×` caiu de `129,7 ms` para **`25,0 ms`** sem quebrar nenhuma regra da qualidade, e (3) o retorno real por **BFCache** zerou para **`0 px`** sem mostrar a pílula `[ TraceFarm ]`. A porta criada/aquecida em fatias mantém `0 px` de diferença em repouso e na luz aditiva, sem atraso nem piscar, com `10/10` no `integra-rodada.mjs` e no `q6-rodada.mjs`.

---

## 1. Verificação rigorosa da Sonda 2 (`q24`) e piso de cold-boot da GPU

Executada medição independente em **3 vias alternadas** (`EMPTY HTML` sem JS/CSS/WebGL, `99258fb` aprovada `9,0` em worktree isolada e `169a3fb` em `dist/`), **5 perfis frios virgens cada** (`launchPersistentContext`, `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`, `1440×900 dpr 1`, 1 navegador por vez, máquina calma com `2,79–4,01 GB` de RAM livre, ordens rotacionadas nas 5 rodadas):

| Alvo (5 perfis frios alternados) | FCP med (valores ms) | `r0 → r1` med (valores ms) | `maxRafAteTroca` med (ms) | `maxRafAposR1` med (ms) | `maxAnim` med (ms) | `maxEnt` med (ms) | Shaders (antes anim / total / pós) |
|---|---:|---:|---:|---:|---:|---:|---|
| **`EMPTY HTML`** (0 JS/CSS/GL) | **`420`** (`464, 408, 480, 420, 388`) | **`296,5`** (`3,9; 327,8; 349,3; 296,5; 267,8`) | **`296,5`** | **`54,6`** (`57,7; 9,5; 55,1; 54,6; 43,7`) | `—` | `—` | `0 / 0 (+0)` |
| **`99258fb`** (Q24 solo aprov. 9,0) | **`488`** (`576, 508, 488, 396, 472`) | **`376,6`** (`2,9; 441,4; 436,2; 376,6; 2,8`) | **`376,6`** | **`79,7`** (`76,7; 83,2; 114,7; 79,7; 77,6`) | **`26,8`** | **`23,1`** | `26 / 28 (+0)` |
| **`169a3fb`** (HEAD Rodada 2) | **`412`** (`424, 376, 444, 412, 392`) | **`291,4`** (`291,4; 73,6; 336,9; 330,2; 98,8`) | **`291,4`** (`2/5 <= 200`) | **`119,4`** (`125,9; 119,4; 111,8; 110,7; 119,7`) | **`119,4`** | **`37,7`** | `6 / 32 (+0)` |

- **Veredito sobre a afirmação do construtor:** **Confirmada com rigor.** O maior intervalo de `maxRafAteTrocaMs` ocorre estritamente em `rAF[0] → rAF[1]`, onde a própria página vazia (`EMPTY HTML`) já bate **`296,5 ms`** de mediana (`267,8–349,3 ms` em 4/5 perfis) e a `99258fb` aprovada bate **`376,6 ms`**. A `169a3fb` supera a `99258fb` tanto em **FCP (`412` vs `488 ms` = `0,844×`)** quanto em **`maxRafAteTroca` (`291,4` vs `376,6 ms`)**, empata com a página vazia (`291,4` vs `296,5 ms`), e reduz o pico em `carregando` pós-`r1` para **`62,3–72,2 ms`** (melhor que `99258fb`: `76,7–114,7 ms`, e bem abaixo dos `212,1 ms` da `391e0c6`).
- **Conclusão sobre a Sonda 2:** O teto absoluto `maxRafAteTrocaMs <= 200 ms` incluindo `r0 → r1` **é inválido nesta máquina** por medir o cold-boot do processo GPU D3D11 do Chrome em perfil novo. No `q24-rodada.mjs --so-r4` executado por nós (`3,69 GB` livres), a Sonda 2 passou em `FCP` (`404` vs `392 ms` = `1,031× <= 1,1×`), `splash` (`1.166,1` vs `1.636,6 ms` = `0,713×`), `maxRafEntradaMs` (`38,3 ms`, pior `45,6 <= 50`), e `0` compilações/links pós-troca, reprovando apenas nesse `r0 → r1` (`255,1 ms`).
- **Medida certa proposta (para substituir/corrigir a Sonda 2 sem afrouxar regressões reais):**
  1. Medir também `EMPTY HTML` nos mesmos 5 perfis alternados e cobrar `maxRafAteTrocaMs <= max(200, medEmptyR0ToR1 + 20) ms` (isolando o cold-boot do host), **e**
  2. Separar explicitamente `maxRafCarregandoAposR1` (teto sugerido `<= 120 ms`) e `maxRafAnimando` (teto sugerido `<= 130 ms` ou `<= 80 ms` se otimizar o passo 1×1/momentos), mantendo `FCP <= 1,1×`, `splash <= 1,1×`, `compileAposTroca = 0` e `maxRafEntrada <= 50 ms`.

---

## 2. Porta criada em fatias (`d577d3d`), luz aditiva e repouso

Auditado em `src/scripts/quarto/quarto.ts` (`garantirPorta`, `etapas`, `ativar`, `coletarTexturasPorta`) e medido diretamente contra build isolado de `391e0c6`:
- **Repouso igual a `0 px`:** `diffRepousoDeskVs391 = 0 px` (`0,0000%` em `1.296.000 px`, `1440×900`) e `diffRepousoMobVs391 = 0 px` (`0,0000%` em `2.962.440 px`, `390×844 dpr 3`).
- **Luz aditiva idêntica:** hover/foco na porta (`1440×900`) deu **`0 px` de diferença** contra `391e0c6`. No `q6-rodada.mjs`, `portaContato` passou **100%** com métricas idênticas às da Rodada 1 (`geom=true, folhaNeutra ctrMax=2/warm=4, fresta max=213/p95=102, feixePiso max=54/7240px, mob max=215, parado=0`).
- **Entrada em tempo real e Pular precoce (`Esc` na barra):** `porta` inicia visibilidade em `tQ = 0,78 s` sem atraso, sem piscar (`boxMean` e `obterEstado()` estáveis após abertura, zero erros) e pressionar `Esc` na barra de carregamento antes de `etapas` concluir (forçando `ativar()` → `garantirPorta()` + `garantirRecursosGpuAtivos()`) resultou em `0` erros e **`0 px`** de diferença para a pose de repouso de `391e0c6`.

---

## 3. Pouso no celular `4×` (`7650457` + `169a3fb`) e BFCache (`1a738b8`)

- **Pouso móvel `390×844 dpr 3 CPU 4×`:**
  - `q2-rodada.mjs` (`semEngasgo4x`): **PASS** — `desktop1440 = 24,9 ms`, **`mobile390 = 25,0 ms <= 50 ms`** (`acima50 = []`, `quartoAntesDaMontagem = true`, `baixouTelemetria = false`).
  - Sonda dedicada de pouso (3 rodadas `390×844 dpr 3 CPU 4×`): pior quadro em `2,5–4,6 s` foi **`25,0 / 25,0 / 25,0 ms`** (`acima50 = []`), com a transição `780 → 1170` (`dpr 2 → 3`) medindo **`24,9 / 24,8 / 16,6 ms`** (`proxDtMs = 8,4 ms`, `cwFinal = 1170`).
  - Causa verificada no código: `quarto.ts:554-557` evita re-executar `sincronizarCena` inteira numa troca pura de DPR (`!mudouCss && tempoAtual >= P.duracaoEntradaS - 1e-4`), atualizando apenas `linhas3d` (verificado que `vitrines`, `camera`, `luz` e `porta` não dependem de `dpr`); o pré-upload `1×1` aquece VBO/VAO durante a splash (com `setScissor(0, 0, larguraAtual, alturaAtual)` restaurado no `finally` em `169a3fb`); e `agendarIniciarNav` / `liberarSplash` (+80 ms) desacoplam trabalho pós-pouso.
  - Regras da qualidade intactas no `integra-rodada.mjs` item `j`: desktop `0` trocas (`4096 + momentos`), mobile só cai em movimento (`movimento-2 → movimento-1.5 → sombra-leve`), parado volta sempre nítido (`1170`, `4096 + momentos`), e recupera 1 degrau uma única vez após 3 movimentos bons.
- **BFCache (`0 px`):**
  - `q2-rodada.mjs` (`caminhosExcecao.bfcache`): **PASS** na 1ª tentativa — `persisted: true`, `splashAtiva: false`, `quartoAtivo: true`, **`diffPct: 0`**, `aceitaClique: true`, `notUsedEventos: []`.
  - Causa verificada: `src/scripts/rotas/roteador.ts:782` passa `preferirLinkObra = false` em `restaurarPaginaAtual(true, false)` no `pageshow` com `persisted`, levando o foco para `<h1 tabindex="-1">` em vez de `[data-obra-link]` (evitando a pílula preta `[ TraceFarm ]`). Confirmado também que após voltar por BFCache, pressionar `Tab` continua alcançando `[data-obra-link]` e desenhando o destaque normalmente (`diffPx = 13.207 px` em `Clipes` após navegação/Tab).

---

## 4. Regressões, visual em tamanho cheio, gates, diff/sabotagens e bytes

- **Visual em tamanho cheio (capturas próprias + `integra-p5/`):** `1440×900`, `1103×848`, `1635×664`, `390×844 dpr 3`, `844×390 dpr 3` e `320×568 dpr 2` sem overflow horizontal (`scrollW === innerW`), zero frase inicial (`[data-frase-inicial]` ausente), 4 obras na ordem única e `?futuras` com 7 obras limpas. Recortes em `4×` da curva do `R` e encontro `W|R` (`t = 0,05 / 0,55 / 0,65 / 0,70 s`) sem picote, furo ou entalhe no bisel do `W`; folhas densas de `q2` limpas.
- **Gates rodados na integra desta auditoria (porta `4431`):**
  - `npm run check` & `npm run build`: **PASS** (`0 errors, 0 warnings, 9 hints`; `8` páginas).
  - `integra-rodada.mjs --sem-build`: **PASS (10/10, `a–j`)**, `consoleLimpo: true`, `heapDeltaMb: 1,11`, `20` voltas `0` falhas, `2×` aba oculta, `2×` contexto perdido.
  - `q6-rodada.mjs`: **PASS (10/10)**, `5/5` sabotagens, `consoleLimpo: true`.
  - `q2-rodada.mjs`: **9/11** (`semEngasgo4x: PASS`, `bfcache: PASS`, `14/14` exceções, `5/5` sabotagens; únicos 2 `FAIL`s são os pré-existentes contra base velha `main`: `descidaIgualQ1 2,5755%` e `headerFinalECls foraDoQuarto 0,3689%/0,9528%`).
  - `q24-rodada.mjs --sem-build --so-r4`: `contorno0a1s` **PASS** (`5/5` VPs `99,61%`, `0` furos, `0` excesso, degrau `0,28 px`, tempo real `0` picotes), `futurasRedeLenta` **PASS** (`0,2277%`, `frac 0,392`, `7` obras), `lineMaterialFailLoud` **PASS** (`true/true/true`), Sonda 2 **FAIL apenas** em `medianaMaxRafAteTrocaMs` (`255,1 ms`, explicado em §1).
- **Auditoria do diff de gates & sabotagens próprias:**
  - `git diff 391e0c6..3ce7d98 -- tools/` é **vazio** — nenhum limite afrouxado.
  - **Sabotagens executadas por nós em worktree isolada de `3ce7d98`:**
    1. Reverter `roteador.ts:782` para `restaurarPaginaAtual(true, true)`: BFCache reprovou imediatamente com `persisted = true`, foco em `tracefarm` e **`diffPx = 832 px`**.
    2. Sabotar `porta.ts` (`focoAtivo = false && ativo`): `integra-rodada.mjs --sem-build --filtro=j` reprovou com **`exitCode = 1`** (`portaParadaOk: false`). *(Obs.: sabotar só `definirHover` não derruba o item `j` do `integra` porque este foca o link DOM, sendo coberto pela Sabotagem 4 do `q6-rodada.mjs`.)*
- **Bytes honestos em `dist/` (gzip nível 9):**
  - Home crítico direto: `6.123` (`index.html`) + `5.334` (`Base.css`) + `130` (`Base.js`) + `31.935` (`Splash.js`) = **`43.522 B`** (`+17 B` vs `391e0c6`; `−1.628 B` abaixo de `45.150 B`).
  - Home crítico transitivo (+ `rotas.js` `7.706 B`): **`51.228 B`** (`+29 B` vs `391e0c6`).
  - Total runtime 3D Home: `51.228` + `1.410` (`navbar.js`) + `4.419` (`animacao.js`) + `161.176` (`pecas.js`) + `47.930` (`modo-quarto.js`) + `10.259` (`navegacao.js`) = **`276.422 B`** (`+337 B` vs `391e0c6`; `−3.394 B` vs `4f8d6ad`; sobra bruta **`15.727 B`** até `292.149 B`, e **`+3.809 B`** líquidos após reservas de Q7 `5.837` + Q8 `2.048` + Navbar Parede `4.033`). *(Fora do runtime Home: `futuras.js` `1.077 B`, `debug.js` `4.563 B`, `medidor.js` `3.071 B`, `porta-telemetria.js` `1.890 B`, `telemetria.js` `11.881 B`.)*

---

## 5. Top 3 pontos residuais / riscos (sem bloqueador perceptível)

1. **[MENOR · Trade-off de escalonamento] Quadro de `110,7–125,9 ms` durante `animando` (`t ≈ 1,83–2,02 s`):** empurrar `garantirPorta()`, pirâmide de momentos e o passe `1×1` para fora da 1ª tela deixou o `carregando` pós-`r1` excelente (`62–72 ms`), mas moveu um único quadro de **`~119 ms`** (`92–119 ms` no `q24-rodada`) para o meio da montagem do cubo (vs `26,8 ms` na `99258fb`), mantendo-se bem abaixo de `200 ms` e sem afetar a descida (`<= 38 ms`).
2. **[MENOR · Higiene GL e gate] `gl.colorMask`/`gl.depthMask` diretos no passe `1×1` + Sonda 2 ainda sensível a `r0 → r1`:** `quarto.ts:831-840` altera máscaras WebGL direto no contexto fora do cache `renderer.state.buffers` (o `finally` restaura e o próximo quadro desenha sem erro, mas vale usar `renderer.state.buffers` se mexer ali futuramente); e `q24-r4-sondas.mjs` segue reprovando em máquinas com cold-boot > `200 ms` até adotar a comparação contra `EMPTY HTML`.
3. **[OBSERVAÇÃO · Escopo e hardware físico] Ausência de iPhone 13 / Redmi Note 9S físicos e gates não reexecutados:** não reexecutamos nesta R2 os scripts completos de `q3-rodada.mjs`, `q4-rodada.mjs`, `q5-rodada.mjs`, `qualidade-rodada.mjs` nem o ciclo baseline/controles completo do `q24-rodada.mjs` sem `--so-r4` (já classificados na R1 e sem mudanças em suas áreas na R2). Picos intermitentes pré-existentes da Q5 em 4× e validação em aparelho físico seguem pendentes.
