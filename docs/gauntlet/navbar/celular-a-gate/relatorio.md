# Navbar no celular (Opção A) — Gates ajustados e 3 defeitos fechados

## 1. Regras trocadas nos gates (antes / depois / sabotagem)

Nenhuma regra do computador (`≥ 600 px` e `> 440 px` de altura) nem teto de bytes (`+4.096 B gz`) foi removido ou afrouxado.

| Gate / Regra | O que media antes (régua/lista antiga) | O que mede agora (Opção A — Folha de Galeria / Gaveta Lateral) | Sabotagem que reprova |
|---|---|---|---|
| `navbar-rodada`: cabeçalho e base livre no celular (`auditarEstado`, `verificarOrdemCabecalho`, `verificarFolhaMovelDom`) | Exigia logo + OBRAS + CONTATO estáticos em todos os estados, régua no piso/teto e `VERSÃO SIMPLES` solta no celular (`< 360 px` ocultava CONTATO na Home). | Na visão geral: `Logo + WhiteRoom \| OBRAS + CONTATO`, sala limpa (`.ws` e `.wr` ocultos). Dentro da obra `< 600 px`: **só** `← VOLTAR` (sem caixa) e pílula `◇ OBRAS ▾`, base da tela 100% livre, zero colisão com portas, frestas de luz ou vitrines; em `844×390`: `← VOLTAR` à esquerda, `CONTATO` + `◇ OBRAS ▾` à direita e base 100% livre. | **Sab 16** (força `CONTATO` no cabeçalho dentro da obra `< 600 px` e move `VOLTAR` para a base) e **Sab 17** (empurra `OBRAS` sobre a vitrine TraceFarm). |
| `navbar-rodada`: folha/gaveta (`Celular`, `auditarEstado`) | Testava arrasto da régua `[data-wr-mob-trilho]` girando `yaw` em `390×844` e itens soltos no piso/parede. | Em `390×844`, `320×568` (folha inferior) e `844×390` (gaveta lateral direita): geometria da folha/gaveta, `aria-expanded` / `aria-controls`, 4 obras `data-modo="folha"`, obra atual destacada (`data-ativa="1"` + selo `ATUAL`), alvos `≥ 44 px`, contraste `≥ 7:1` no pixel real contra o papel fosco da folha, trava de foco (`Tab`/`Shift+Tab`) e devolução ao gatilho, fechamento por fora (scrim), `✕`, `Esc` e arrasto (baixo/direita), `CONTATO` e `VERSÃO SIMPLES` alcançáveis. | **Sab 18** (encolhe `✕` para `28 px`), **Sab 19** (baixa cor do texto de `TraceFarm` na folha para `#9e9e9e`, `< 7:1`), **Sab 20** (adultera `aria-expanded` e apaga `data-ativa`), **Sab 21** (quebra trava de foco jogando `Tab` para fora da folha). |
| `navbar-rodada`: movimento reduzido (`Celular`) | Sem validação específica da folha/gaveta móvel. | Em `prefers-reduced-motion: reduce`, exige `animationName === 'none'` e `transitionDuration === '0s'` em `.wp`, `[data-folha-scrim]` e `.wmf-chev`. | **Sab 22** (força `animation: wmfUp 0.3s ease` na `.wp` sob `reducedMotion: 'reduce'`). |
| `navbar-rodada`: `r2Item1` (celular) e `r2Item4CelularContato` | Clicava `[data-nav-ant]` / `[data-nav-nome-movel]` e `[data-wr-convite-porta]` na régua do piso. | `r2Item1`: abre folha em `390×844`, escolhe `SETAC²`, confirma destaque `ATUAL` e abre `/contato/` por `[data-folha-contato]`. `r2Item4`: `CONTATO` no topo da visão geral abre `/contato/` direto; dentro da obra (`390×844` e `320×568`), `CONTATO` oculto no cabeçalho e alcançável (`≥ 44 px`) na folha abre `/contato/` direto. | **Sab 16** (CONTATO vazando no cabeçalho dentro da obra) + **Sab 18** (alvo `< 44 px`) + **Sab 8** (duplicata de CONTATO). |
| `navbar-rodada`: `r2Item3ColunaSemDuplicata`, `r2Item5VersaoSimples` e `r3Item4SimplesSoQuarto` | Exigia `[data-wr-slot-simples]` visível solta na tela no celular e contava duplicata na grade do piso. | Desktop mantido intacto. No celular: zero duplicata de `CONTATO` (1 na Home, 0 no cabeçalho + 1 na folha dentro da obra); `.ws` solta proibida; `[data-folha-simples]` (`href="/?simples=1"`, `≥ 44 px`, contraste `≥ 7:1`, sem corte) visível na folha apenas com Quarto ativo (oculta em `/obras/clipes/` e `/contato/`). | **Sab 9** (desktop), **Sab 16** (elementos fora do cabeçalho) e **Sab 18/19** (alvo e contraste da folha). |
| `navbar-rodada`: `r3Item6ArrastoRapido` e `r4CabecalhoFixo` / `r4VersaoSimples` | Arrasto rápido de `54 px/30 ms` em `[data-wr-mob-trilho]` e cabeçalho único fixo incluindo `844×390` como coluna desktop. | `r3Item6`: arrasto curto (`18 px/120 ms`) mantém folha/gaveta aberta e flick rápido (`42 px/30 ms`) fecha tanto a folha (`390×844`) quanto a gaveta (`844×390`). `r4`: desktop (`≥ 600 px && > 440 px`, 7 telas) intacto; no celular (3 telas), cabeçalho fixo (`±1 px`, salto `0 px`) verificado separadamente na visão geral e dentro da obra. | **Sab 12** (cabeçalho movendo `> 1 px`) + **Sab 14** (recuo desktop) + **Sab 16/18** (celular). |
| `integra-rodada`: cenários `a`, `c9` e `i5` | `a` e `c9` clicavam `[data-nav-nome-movel]` (removido); `c9` comparava `VOLTAR` com `header a` (logo oculta na obra em `844×390`); `i5` clicava `[data-navbar-contato]` no cabeçalho de `390×844` dentro da obra. | `a` e `c9` abrem a folha (`[data-menu-obras-gatilho]`) e selecionam `[data-menu-obra="tracefarm"]`; `c9` valida `VOLTAR` à esquerda sem colisão com `OBRAS`/`CONTATO` visíveis em `844×390`; `i5` verifica `CONTATO` acessível (inclusive `[data-folha-contato]`) e, dentro da obra em `< 600 px`, abre `/contato/` pela folha. | Reprovado se a folha não aproximar a obra, se `VOLTAR` colidir em `844×390` ou se `CONTATO` ficar inacessível dentro da obra `< 600 px`. |

## 2. Resultado dos gates e orçamento de bytes

- **`npm run check`**: **PASS** (`0 errors`, `0 warnings`, 182 arquivos).
- **`npm run build`**: **PASS** (8 páginas estáticas).
- **Orçamento de bytes (`dist/` gzip-9)**:
  - `totalHome3d`: **`282.937 B`** (base `279.986 B`)
  - Delta líquido: **`+2.951 B`** (teto `≤ +4.096 B`) — **folga `+1.145 B`** — **PASS**
- **`tools/gauntlet/navbar-rodada.mjs` (completo)**: **PASS** (`1045,9 s`, `0` erros de console)
  - Desktop: `40/40 PASS` (`1440×900:voo-50ms` corrigido alinhando `lS2` em `navbar.ts` à distância euclidiana `Math.hypot`)
  - Regra nova: `PASS`
  - Celular Opção A (`390×844`, `320×568`, `844×390`): `33/33 PASS`
  - R2: Item 1 `PASS`, Item 2 `115/115 PASS` (`maxSalto=0.00 px`), Item 3 `PASS`, Item 4 `PASS`, Item 5 `PASS` (`cr=10.31` desk / `19.58` mob)
  - R3: Varredura 1° `497/497 PASS` (`71/71` em todos os 7 viewports), Salto/quadro `4/4 PASS` (`1440×900 6.8 px`, `1280×720 4.5 px`, `1635×664 6.2 px`, `1103×848 5.3 px`, `swapsVisiveis=0`), Simples só Quarto `PASS`, Arrasto rápido folha/gaveta `PASS`
  - R4/R5 (10 telas): `10/10 PASS` (cabeçalho salto `0 px`, parede Home `7/7`, colunas obras `7/7`, versão simples `10/10`)
  - Sem JS / Sem WebGL / Perf CPU 4×: `PASS` (`p95 = 0,9 ms ≤ 1,0 ms`, `perfParado = 0`)
  - Sabotagens reais: **`22/22 PASS`** (15 desktop + 7 novas Opção A celular)
- **`tools/gauntlet/integra-rodada.mjs` (completo)**: **PASS** (`a`, `b`, `c`, `d`, `e`, `f`, `g`, `h`, `i`, `j` todos `PASS`, `consoleLimpo: true`).

## 3. Os 3 defeitos da crítica da Integração 7

1. **`320×568` aproximando da porta A (`CLIPES`/`CONTATO` na fresta quente Q24)**: **Resolvido.** Na Opção A, `CLIPES`, `CONTATO` e `VERSÃO SIMPLES` vivem dentro da folha inferior de papel fosco (não cortam a porta nem a fresta quente). Além disso, o gate novo detectou que a pílula `◇ OBRAS ▾` tocava em `5 px` o topo da moldura da porta em `320×568` fechado; `calcularPoseAproximacaoPorta` em `src/scripts/quarto/navegacao/poses.ts` passou a usar a altura geométrica do cabeçalho (`au[1]` / `au[5]` com `tan(fov/2)`, sem números mágicos por tela), deixando porta e fresta 100% livres (`R3 Var 320×568: 71/71 PASS`). Provas: `01-320x568-porta-a-fechado.png` e `01-320x568-porta-a.png`.
2. **`844×390` aproximando da TraceFarm (`PDE` cruzando sombra da vitrine futura à direita)**: **Resolvido.** Na Opção A, `844×390` (`max-height: 440px`) usa a gaveta lateral direita de papel fosco (`.wp`), eliminando a lista flutuante sobre a sombra da vitrine futura; no estado fechado, `← VOLTAR`, `CONTATO` e `◇ OBRAS ▾` ficam livres no topo (`R2 Var: 115/115 PASS`, `R3 Var 844×390: 71/71 PASS`). Provas: `02-844x390-tracefarm-fechado.png` e `02-844x390-tracefarm.png`.
3. **`1103×848` salto de `15,4 px` em um quadro (`r3SaltoPorQuadro`) por `setTimeout(100/115)` em `navbar.ts`**: **Resolvido.** `go()` e `rst()` em `src/scripts/interface/navbar.ts` foram migrados de `setTimeout` para uma máquina de estados sincronizada quadro a quadro com `requestAnimationFrame` e leitura da opacidade computada (`≤ 0.05` antes da troca e `≥ 0.98` + 1 `rAF` antes de desligar `data-wr-dissolve`). Prova: `R3 Salto 1103×848: 5.3 px ≤ 8.0 px`, `swapsVisiveis=0` (sem alterar o limite).

## 4. Capturas e prévia

- Capturas em `docs/gauntlet/navbar/celular-a-gate/`:
  - `01-320x568-porta-a-fechado.png` e `01-320x568-porta-a.png`
  - `02-844x390-tracefarm-fechado.png` e `02-844x390-tracefarm.png`
  - `03-390x844-folha-aberta.png`
  - `navbar-relatorio.json` e `integra-relatorio.json`
- `dist/` copiado (substituindo) para `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/navbar-celular-a/`.
