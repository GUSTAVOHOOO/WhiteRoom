# Crítica Independente — Exposição TraceFarm ("entrar no produto") · r4 (`f5a74ed`)

- **Alvo avaliado**: branch `GUSTAVOHOOO/galeria-tracefarm-produto`, ponta `f5a74ed`, sobre `6df5374` (r3 aprovada em `8,6 / 10` em [rodada-3/critica.md](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/docs/gauntlet/produto/rodada-3/critica.md)).
- **Veredito**: **FAIL**
- **Nota**: **8,2 / 10** *(aprovação exige `>= 8,5` e nada que o dono veria como defeito).*
- **Capturas de evidência**: 34 PNGs em tamanho cheio em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/tracefarm-produto/critica-r4/`.
- **Ambiente**: servidor local na porta `4534` (portas `4532` e `4533` intocadas), Chrome (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`), RAM livre medida `>= 1,5 GB` antes de cada build ou Chrome (`2,38–5,11 GB` livres). Zero edições ou commits na árvore principal (`git status --short` apenas com este arquivo não rastreado; `tracesite` preservado em `52` alterações).

---

## Resumo Executivo e 3 Falhas Restantes (que o dono veria no acabamento)

A Rodada 4 resolveu corretamente os mecanismos centrais dos três itens da r3 sem nenhuma regressão do que foi aprovado:

- **Item 1 (perda/restauração WebGL no Cap. 1)**: ao disparar `loseContext()` em `1440×900` e `390×844` dpr 3, `data-tf-passport3d` é removido imediatamente (sem precisar rolar), o canvas oculta e o passaporte HTML de reserva assume no ato; ao chamar `restoreContext()`, o passaporte 3D volta imediatamente e no retorno ao Quarto há **0 warnings** `INVALID_OPERATION` (contra **24** na `6df5374`). Também funciona perdendo no Cap. 2 e voltando ao Cap. 1.
- **Item 2 (enquadramento do passaporte 3D em paisagem `844×390`, `740×360` e `568×320` dpr 3)**: o passaporte 3D cabe **100% inteiro** dentro da viewport nos 5 momentos (`entrada`, `0,32`, `0,50`, `0,74`, `0,86`), sem cortar bordas (`0 px` overflow).
- **Item 3 (Marketing FLIP & Dev H2)**: varredura fina (`journeyP = 0,38..0,78` a cada `0,005`; `panelP = 0,38..0,99` a cada `0,01`) confirmou **`0 px²` de sobreposição** entre cards nos 4 viewports, ordens ego/cliente corretas e `clip-path: none` em todas as camadas do painel Dev (**0** cortes no H2 e **0** sobreposição fantasma).
- **Regressões e gates**: `npm run check` (144 arquivos, 0 erros/avisos), `npm run build` (8 páginas), `integra-rodada` **10/10 PASS** com console limpo, `rolagemPorAto` (`3,09%` roda e `4,94%` trackpad em todos os 4 atos de rolagem; `4,44%` arrasto celular), `0` rAF/draws parado, `10` voltas íntegras, sem JS / sem WebGL / movimento reduzido visíveis, `Splash.*.js` com `0 B` da Exposição, e FPS celular CPU 4× em máquina calma `49,9–55,5 fps` (morph) e `78,9–90,7 fps` (rolagem 3D).

Contudo, em uma rodada específica de **acabamento**, a inspeção das capturas em tamanho cheio expõe **3 defeitos visuais que o dono veria**:

1. **FALHA #1 (O dono veria no Design em `568×320` dpr 3 e `390×844` dpr 3): `.tf-ruler-cap span` corta `.tf-spec-tag` ao meio em `568×320`**
   - **Arquivos/linhas**: [tracefarm-produto.source.css:432-504, 1853-1879](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L1853-L1879) (`public/assets/tracefarm/tracefarm-produto.css`).
   - **O que acontece**: Ao contrário da nota em [relatorio-r4.md:70](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/docs/gauntlet/produto/relatorio-r4.md#L70) (*"quebra linha acima da régua tipográfica .tf-ruler-cap (sem afetar leitura)"*), na captura em tamanho cheio `vp-568x320-dpr3-design_074.png` (e em `r4-capturas/18-land-568x320-design.png`) a etiqueta `.tf-spec-tag` (`"fio 2 px · #ffe100"`, `top: 80,6..98,5 px`) quebra abaixo de `.tf-stage` e fica sob `.tf-ruler-cap span` (`"Bitter 500 · altura 1,05 · 16 ch"`, `top: -0.88rem`, `top: 89,5..102,4 px`, fundo opaco `#f4f4f4`). A régua **corta metade inferior da etiqueta (`931 px²` de sobreposição)**, deixando o texto fatiado e ilegível no topo esquerdo. Em `390×844` dpr 3 (`vp-390x844-dpr3-design_074.png`), `.tf-ruler-cap span` também morde a borda inferior de `.tf-spec-tag` (`189 px²`).
   - **Como reproduzir**: Abrir `/?quarto=parado&gate` em `568×320` dpr 3, tocar na Vitrine TraceFarm e rolar até `heroP = 0,74` (Design).

2. **FALHA #2 (O dono veria na reserva HTML / sem JS em `568×320` e `390×844`): conteúdo interno do passaporte HTML vaza para fora da borda inferior**
   - **Arquivos/linhas**: [tracefarm-produto.source.css:631-755, 1918-1962](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L1918-L1962).
   - **O que acontece**: Como `.tf-pp-page` não tem contenção de altura/overflow e usa tipografia/espaçamentos que somam mais que os `166 px` (`568×320`) ou `229 px` (`390×844`) da moldura `.tf-passport-book`, quando o fallback HTML aparece — tanto em `568×320` dpr 3 sem JS (`nojs-568x320-dpr3.png`) quanto em `390×844` dpr 3 durante a perda de WebGL do Item 1 (`06-cap1-perda-html-390x844.png`) — o **QR code e o texto `"Amostra demonstrativa..."` vazam para fora da borda inferior** da página/capa, invadindo a faixa de paleta em `390×844` e sobressaindo abaixo da capa fechada em `568×320`. Além disso, em `390×844`, `.tf-pp-lot` quebra `TF-0426` em duas linhas.
   - **Como reproduzir**: (a) Abrir `/obras/tracefarm/` com JS desativado em `568×320` dpr 3; ou (b) em `390×844` dpr 3 entrar em `/obras/tracefarm/`, rolar até `heroP = 0,50` e disparar `loseContext()` em `[data-palco]`.

3. **FALHA #3 (Acabamento em `568×320` nos Capítulos 2 e 4): painel Dev e Caminho cortados por faixa de largura `min-width: 44rem` (e quadro vazio breve nas trocas)**
   - **Arquivos/linhas**: [tracefarm-produto.source.css:2004-2054](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/tracefarm-produto.source.css#L2004-L2054), [exposicao-scroll.ts:327-338, 386-387](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/src/scripts/tracefarm-produto/exposicao-scroll.ts#L327-L338).
   - **O que acontece**: O bloco `@media (orientation: landscape) and (max-height: 34rem) and (min-width: 44rem)` exige `704 px` para colocar o Painel em 2 colunas, mantendo `568×320` (`35,5 rem`) em coluna única alta demais para `271 px` úteis: em `panelP = 0,72` (`vp-568x320-dpr3-dev.png`), todo o painel escuro (`Chega primeiro o que importa` e as barras) fica **empurrado para trás do cabeçalho fixo** e os últimos cartões cortam embaixo; no Caminho (`vp-568x320-dpr3-caminho.png`), os cartões `04–06` cortam e o bloco `07` some fora da tela. Secundariamente, em `exposicao-scroll.ts:327-338, 386-387`, as trocas de Marketing (`egoPhase 0,45..0,55`, `mkt-meio-0468-1440x900.png`) e Dev (`devP 0,44..0,56`, `dev-0490-1440x900.png`) passam por um intervalo breve com **todas as camadas em `opacity: 0`**.
   - **Como reproduzir**: Abrir `/obras/tracefarm/` em `568×320` dpr 3 e rolar até `journeyP = 0,25` e `panelP = 0,72`.

---

## Auditoria do Diff (`6df5374..f5a74ed`), Gates e Sabotagens

- **Diff `6df5374..f5a74ed`**:
  - Arquivos proibidos (`src/scripts/palco/`, `src/scripts/quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `src/scripts/quarto/porta.ts`): **0 alterações** (em `32dbc35..f5a74ed` e `6df5374..f5a74ed`).
  - Gates existentes (`integra-rodada.mjs`, `q5-rodada.mjs`, `tracefarm-r3-rodada.mjs`): **0 linhas editadas**; nenhum limite foi afrouxado.
  - Gate novo [tools/gauntlet/tracefarm-r4-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/tracefarm-r4-rodada.mjs): preserva todos os limiares da r3 (`wheelPct <= 3,5`, `trackPct <= 5,5`, `yPgDn >= 400`, `mobMorph4x >= 30 fps`, `mobScroll3d4x >= 30 fps`, `0 rAF parado`, `0 px overflow`, `10 voltas`, `3G H1 antes de Three`). Observações: (1) em [L505-L506](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-tracefarm-produto/tools/gauntlet/tracefarm-r4-rodada.mjs#L505-L506) usa `dpr: 2` (em vez de `dpr: 3`) em `740×360` e `568×320`; (2) não mede colisão `.tf-spec-tag` × `.tf-ruler-cap` nem vazamento interno de `.tf-pp-page` no fallback HTML.
- **Controle na `6df5374`** (`node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=controle`, worktree temporária isolada, porta `4534`):
  - **Item 1**: **FAIL** (`avisosWebglCount: 24`, `duranteImediato.pp3d: "1"`, `ppHtmlOp: 0`).
  - **Item 2**: **FAIL** (`844×390`, `740×360`, `568×320` reprovam).
  - **Item 3**: **FAIL** (`maxOverlapPx2 = 37.985 / 23.386 / 36.654`, `h2Cortado: true`, `fantasmaDev: true`).
  - **Resultado final controle**: **FAIL** (`ok: false`).
- **`tracefarm-r4-rodada.mjs --modo=completo`** (na `f5a74ed`, porta `4534`):
  - **PASS** em `item1` (`warnings=0`), `item2`, `item3`, `regressaoR3R2` (`deskMorph=112,1 fps`, `deskScroll=120,2 fps`, `mobMorph4x=40,9 fps`, `mobScroll3d4x=80,8 fps`, `wheel=3,09%`, `track=4,94%`, `10 voltas ok`, `3G H1=650 ms < Three 4679 ms`, `noJs`/`red` ok) e `consoleLimpo: true`.
- **Sabotagem própria da crítica** (worktree temporária sobre `f5a74ed`, build isolado, `tracefarm-r4-rodada.mjs --modo=controle` na porta `4534`):
  - Quebrar `height<=34rem` → `height<=18rem` no CSS compilado fez **Item 2 reprovar (`ok: false`)**.
  - Trocar `slotPos = egoPhase` + sobrepor `--dev-site-o`/`--dev-layer-o` em `exposicao-scroll.ts` fez **Item 3 reprovar (`maxOverlapPx2 = 35.828`, `fantasmaDev: true`)**.
  - *(Nota honesta sobre Item 1: trocar `descartarInternos(internos, false)` por `true` dentro de `webglcontextlost` ainda deu `warnings=0` no ANGLE/SwiftShader porque `.dispose()` ocorre antes da restauração do contexto; já a sabotagem embutida do gate — bloquear ouvintes `webglcontextlost/restored` — reprovou com `12` warnings e `pp3d: "1"`.)*
- **`integra-rodada.mjs --sem-build --sem-capturas`** (porta `4534`): **PASS 10/10** (`a`–`j` todos `ok: true`, `consoleLimpo: true`, `0` erros).

---

## Medições Independentes (`critica-r4-probe.mjs`, porta `4534`)

- **Rolagem por ato (`1440×900`, todos os 4 atos de rolagem `span = 3240 px`)**:
  - Roda `100 px`: **`3,09%`** em Hero, Caminho, Páginas e Painel (`<= 3,5%`).
  - Trackpad `20×8 px`: **`4,94%`** em Hero, Caminho, Páginas e Painel (`<= 5,5%`).
  - `PageDown`: `785 px` / `787 px` / `787 px` / `783 px` nativos.
  - Arrasto celular `390×844` `120 px` sem fling: `105 px / 2363 px =` **`4,44%`**.
  - Repouso (`500 ms`): `rafPending: false`, `drawsDelta: 0`.
- **FPS celular `390×844` dpr 3 CPU 4× em máquina calma** (`3,52 GB` e `4,48 GB` livres):
  - Rodada 1: Morph **`55,5 fps`** (`p50 = 8,4 ms`, `max = 507,5 ms`) · Rolagem 3D Cap. 1 **`90,7 fps`** (`p50 = 8,3 ms`, `max = 25,1 ms`).
  - Rodada 2: Morph **`49,9 fps`** (`p50 = 8,4 ms`, `max = 607,2 ms`) · Rolagem 3D Cap. 1 **`78,9 fps`** (`p50 = 8,4 ms`, `max = 49,9 ms`).
- **Pacote e CSS**: `Splash.*.js` (`82.830 B` raw) tem `0` referências a `tracefarm-produto`, `passaporte-3d` ou `exposicao-scroll`; `public/assets/tracefarm/tracefarm-produto.css` (`34.507 B`) contém as regras compiladas de `height<=34rem`, `width>=44rem`, `--dev-site-o` e `--dev-layer-o` sem `clip-path`.

---

## O Que Foi Conferido vs. O Que Não Foi Conferido

- **Conferido**: `npm run check`, `npm run build`, `git diff 6df5374..f5a74ed` e `32dbc35..f5a74ed`, `tracefarm-r4-rodada.mjs --modo=completo`, controle na `6df5374`, sabotagem própria em worktree temporária, `integra-rodada.mjs` (`10/10`), rolagem por ato (`4` atos + arrasto mobile + `0` rAF), 2 rodadas calmas de FPS celular CPU 4×, perda/restauração WebGL no Cap. 1 (desktop e mobile + Cap. 2→Cap. 1), varredura em `844×390`, `740×360` e `568×320` todos em **dpr 3** (com JS e sem JS), varredura fina de Marketing FLIP e Dev, 34 capturas em tamanho cheio em `critica-r4/`, `folha-20-momentos.png`, `r4-capturas/16..18`, e integridade de `tracesite` (`52` alterações).
- **Não conferido**: reexecução direta de `tools/gauntlet/q5-rodada.mjs` (apenas auditado `git diff` inalterado e lido `docs/gauntlet/produto/rodada-4/q5-final/notas.md`), dispositivos móveis físicos reais e `visibilitychange` real para `hidden` (limitação conhecida do Chromium headless registrada em `q5-final/notas.md`).
