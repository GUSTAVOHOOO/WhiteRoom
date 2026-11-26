# Q8 — Rodada 3: Correções da crítica da rodada 2 (nota 8,0 → 9/9 Q8, 11/11 sabotagens)

- **Branch:** `GUSTAVOHOOO/galeria-q8-simples`
- **Base:** `4ea7185` (`GUSTAVOHOOO/galeria-integra` — Parte 3)
- **Ponta anterior (reprovada 8,0):** `a7e307b` (crítica registrada em `docs/gauntlet/q8/rodada-2/critica.md`)
- **Ponta de código verificada:** `b0cd2d8`
- **Porta isolada:** `4428`
- **Capturas inspecionadas em tamanho cheio (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q8-r3/`):**
  - `quarto-390x844.png`, `quarto-obra-390x844.png`, `simples-390x844.png`
  - `quarto-320x568.png`, `quarto-obra-320x568.png`, `quarto-obra-pde-320x568.png`, `simples-320x568.png`
  - `quarto-1440x900.png`, `quarto-1920x1080.png`, `quarto-844x390.png`, `quarto-720x450.png`
  - `simples-1440x900.png`, `simples-1920x1080.png`, `simples-844x390.png`, `simples-720x450.png`, `impressao-1440x900.png`

---

## 1. Commits por item e prova do controle na `a7e307b`

Todos os 3 itens de defeito foram testados **antes** dos consertos contra a `a7e307b` (`docs/gauntlet/q8/rodada-3/controle-a7e307b.json`, `reprovouTodos: true`):

| Item / Etapa | Commit | Controle em `a7e307b` (FAIL) | Resultado após conserto (PASS) |
| --- | --- | --- | --- |
| Crítica R2 + controle | `f06a998` | — | Registra `docs/gauntlet/q8/rodada-2/critica.md` e `docs/gauntlet/q8/rodada-3/controle-a7e307b.json`. |
| **Item 1** — `[Grave]` Entrada direta | `aced92e` | Entrando direto em `/obras/tracefarm/` (Voltar), `/contato/` (logo) ou `/nao-existe-r3/` (Esc), `[data-btn-modo-simples]` ausente no DOM (`noDom=false` nos 3). | `<AlternadorModo />` movido para fora de `</header>` em `Header.astro` (+2 linhas mínimas, ponto único sem depender das classes do menu, removido de `index.astro`). Presente (`qtd=1`), visível e funcional na volta ao Quarto nos 3 fluxos + reload. |
| **Item 2** — `[Celular]` Visibilidade e legibilidade | `af52d98`, `b0cd2d8` | Em `390×844` e `320×568` com Obra aproximada, `display: none` (`btnVisivel=false` nas 4 Obras); em `320×568` chegada, texto solto cruzado pela aresta da sala. | Nunca oculta no celular. Em `390×844`: topo esquerdo (`114×44`), alinhado à logo, véu translúcido da marca (`rgb(250 250 248 / 0.82)` + `blur`) e fio inferior discreto, `0 px²` contra header, logo, `Voltar`, barra e todas as 4 Obras (chegada e aproximadas). Em `<= 375px` (`320×568`): compacto `44×46` ancorado ao lado da barra móvel (`right: 2px; bottom: 12px`) em chegada e Obra aproximada, sem cortar a aresta da sala, `0 px²` de colisão mesmo com `PDE Solver Studio` e clicável com Obra aproximada. |
| **Item 3** — `[Menor]` `pendPop` e `?simples=1` | `f2c38a5` | `voltarAoQuarto(false)` com histórico e `reducedMotion: 'reduce'` concluía o fade mas não resolvia `pendPop` (timeout `1212 ms`); falha ao baixar `modo-quarto*.js` já apagava `?simples=1` (`searchDepois=""`). | `rodarFade` resolve `pendPop` após `syncDest()`/`syncUi()` (`229 ms`, `nivelFinal="quarto"`, `emViagem=false`); `ativar3d` só limpa sessão e `?simples=1` após `garantirERetomarQuarto` retornar `true` (preserva `?simples=1` em falha/aborto e limpa após retry bem-sucedido). |
| **Item 4** — Gate e sabotagens | `6981096` | Gate sem entrada direta nas 3 rotas, sem exigir visibilidade do botão com Obra aproximada, sem checar `pendPop` nem preservação de `?simples=1` em erro de rede; 7 sabotagens. | Adicionados os 4 casos ao `tools/gauntlet/q8-rodada.mjs` + 4 sabotagens reais por mutação (`sabEntradaDiretaBotao`, `sabCelularObraEsconde`, `sabPendPopReduzido`, `sabRemoveSimplesAntes`), total **11/11** sabotagens sem afrouxar nenhum limite. |

---

## 2. Alteração mínima em `Header.astro` (ponto único fácil de mover)

Para existir em toda chegada ao Quarto sem tocar `Base.astro` nem depender da navbar atual:
- `src/components/Header.astro`: apenas 2 linhas (`import AlternadorModo from './AlternadorModo.astro';` e `<AlternadorModo />` **após** `</header>`).
- Nenhuma classe do menu (`.wr-nav-item`, `.wr-menu-link`, etc.) é usada; `<header>` não teve seu DOM interno, altura, `innerText` nem ordem de `Tab` alterados. Quando a navbar for trocada em outro trabalho, basta mover essas 2 linhas.

---

## 3. Tabela PASS / FAIL (`b0cd2d8`, porta `4428`)

| Critério (`q8-rodada.mjs 3`) | Status | Evidência |
| --- | --- | --- |
| `npx astro check` | **PASS** | `0 errors, 0 warnings, 9 hints` (141 arquivos). |
| `npx astro build` | **PASS** | 8 páginas estáticas geradas limpas. |
| `controleBase` (`4ea7185`) | **PASS** | `reprovouTodos=true` (5/5 falharam na base). |
| `semJsESemWebGL` | **PASS** | Sem JS (`1440×900`, `390×844`), WebGL bloqueado e `?splash=falha`. |
| `alternanciaEContexto` | **PASS** | 10 alternâncias (`ctxId=1`, `0` perdas, `0` splashes extras), `0` desenhos em pausa (`1,5 s`), `?simples` sem troca fantasma, contexto perdido sem tela branca, erro de rede preserva `?simples=1` e limpa no retry (`ctxId=1`), entrada direta + reload nas 3 rotas (`/obras/tracefarm/` Voltar, `/contato/` logo, `/404/` Esc) com botão funcional. |
| `movimentoReduzido` | **PASS** | Fade chegada `267,9 ms`, Passagem `<= 200 ms`, `0,00%` diff em `2 s`, `yaw -24,75° → -24,75°`, arrasto e foco preservados, celular `clipes → clipes`, simples→3D `234 ms`, Exposição→3D `227 ms`, `pendPop` resolvido em `229 ms`. |
| `layoutEAcessibilidade` | **PASS** | 6/6 viewports (`ov=0 px²`, `aproxVis=true` nas 4 Obras, clique direto em Obra aproximada em `390×844` e `320×568`, alvos `114×44` e `44×46`, `ver3d=108×44`), Tab/Enter (`focoNoVer3d=true`, `focoNoSimples=true`), contraste `7,72:1` (4/4 páginas), `@media print` PASS. |
| `cenariosEstresse` | **PASS** | 6/6 cenários + perda de contexto em cada um (`chegada`, `passagem`, `obraAprox`, `menu`, `oculta`, `redeLenta`). |
| `sabotagens` | **PASS** | **11/11** mutações reais pegas (`ctx`, `pausa`, `red`, `contraste`, `print`, `replace`, `rede`, `direta`, `mobObra`, `pendPop`, `simplesUrl`). |
| `checkBuildBytes` | **PASS** | **`+1.993 B`** gz 3D vs `4ea7185` (`<= 2.000 B`); crítico `+705 B`, transitivo `+938 B`. |
| `consoleLimpo` | **PASS** | `0` erros de console, `0` `pageerror`, `0` avisos WebGL novos. |

---

## 4. Merge à frente (`git merge-tree HEAD 4f8d6ad`)

Simulação contra `GUSTAVOHOOO/galeria-integra` (`4f8d6ad`):
- **1 conflito apenas:** `src/scripts/interface/navbar.ts` (já sabido — `4f8d6ad` removeu `FraseInicial` e `IDIOMAS_DISPONIVEIS`).
- **Auto-mesclam sem conflito:** `src/pages/index.astro` (o conflito antigo deixou de ocorrer após remover `AlternadorModo` de `index.astro`), `src/scripts/quarto/modo-quarto.ts`, `src/scripts/quarto/navegacao/index.ts`, `src/styles/global.css`.
- **Sem conflito:** `src/components/Header.astro`, `src/scripts/modo-simples.ts`.

---

## 5. Bytes gzip (nível 9 em `dist/`)

| Artefato | Base `4ea7185` | R2 (`a7e307b`) | R3 (`b0cd2d8`) | Delta vs `4ea7185` | Delta vs R2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `index.html` | 6.232 B | 6.637 B | **6.639 B** | +407 B | +2 B |
| `Base.css` | 5.516 B | 5.628 B | **5.712 B** | +196 B | +84 B |
| `Base.js` | 130 B | 198 B | **200 B** | +70 B | +2 B |
| `Splash.js` | 31.915 B | 31.946 B | **31.947 B** | +32 B | +1 B |
| **Home crítico direto** | **43.793 B** | **44.409 B** | **44.498 B** | **+705 B** | **+89 B** |
| `rotas.js` | 7.694 B | 7.926 B | **7.927 B** | +233 B | +1 B |
| **Home crítico transitivo** | **51.487 B** | **52.335 B** | **52.425 B** | **+938 B** | **+90 B** |
| `navbar.js` (incl. `modo-simples.ts`) | 1.763 B | 2.716 B | **2.712 B** | +949 B | -4 B |
| `modo-quarto.js` | 50.196 B | 50.269 B | **50.270 B** | +74 B | +1 B |
| `navegacao.js` | 9.966 B | 9.988 B | **9.995 B** | +29 B | +7 B |
| `animacao.js` + `pecas.js` | 174.059 B | 174.060 B | **174.062 B** | +3 B | +2 B |
| **Home 3D total runtime** | **287.471 B** | **289.368 B** | **289.464 B** | **+1.993 B** | **+96 B** |

---

## 6. Arquivos proibidos verificados

Confirmado via `git diff --name-only 4ea7185..HEAD`: nenhum arquivo proibido tocado (`Base.astro`, `palco/`, `splash/animacao.ts`, `splash/cena/`, `quarto/vitrines/`, `porta.ts`).

---

## 7. Três maiores fraquezas

1. **Folga estreita no teto de `+2.000 B` gz (`+1.993 B`, 7 B de margem):** o CSS responsivo extra para manter o botão acessível e legível em `390×844` e `320×568` custou `+84 B` gz em `Base.css`, deixando apenas `7 B` de folga sobre o teto de `+2.000 B` (e não foram reexecutados os gates externos `q6-rodada.mjs` nem `integra-rodada.mjs` nesta rodada).
2. **Rótulo compacto em `10 px` (`0.625rem`) em telas `<= 375 px` (`320×568`):** para caber ao lado da barra móvel com `44×46 px` e `0 px²` de colisão mesmo na Obra mais larga (`PDE Solver Studio`), o rótulo `"Versão\nsimples"` usa duas linhas em `10 px`, o que é funcional mas visualmente apertado em telas muito estreitas (a solução definitiva será integrar o controle na nova navbar).
3. **Sem verificação em aparelhos físicos nem `q6`/`integra` nesta rodada:** a visibilidade, toque e `backdrop-filter` foram verificados em Chrome headless com DPR 2/3, mas sem teste em iOS Safari/Android reais (incluindo `visualViewport` com barra de endereço dinâmica) e sem rodar `q6-rodada.mjs`/`integra-rodada.mjs`.
