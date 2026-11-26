# Crítica Independente — Integração Parte 4, Rodada 2 (`4f8d6ad`)

- **Veredito:** **PASS — 8,9 / 10** *(PASS exige `>= 8,5` e nenhuma falha perceptível pelo visitante).*
- **Alvo:** `GUSTAVOHOOO/galeria-integra` @ `4f8d6ad` (Rodada 2 sobre `6a9af92`, que havia levado `FAIL 8,0` exclusivamente pela porta forte `32dbc35`).
- **Alterações auditadas (`6a9af92..4f8d6ad`):** apenas `src/scripts/quarto/porta.ts` (`80a7474`), `tools/gauntlet/q6-rodada.mjs` (`9e5490d`), `tools/gauntlet/qualidade-rodada.mjs` (`1165948`) e docs (`d3109ab`, `4f8d6ad`). Nenhum arquivo de `palco/`, `vitrines/`, `rotas/`, `navegacao/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts` ou `Header`/`MenuObras`/`pecas` foi tocado desde a Rodada 1.
- **Fora da conta (citados):** avisos `X4000`, `chegadaIdentica` e peso antigo da Q24; visual da navbar atual.

---

## 1. Fase 1 — Auditoria estática, gates e bytes

### 1.1 Preservação da Rodada 1 (`379ed49`, frase, cortes de peso)
- Conferido por `git diff --name-status 6a9af92..4f8d6ad` e leitura direta de [quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/quarto.ts), [navegacao/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/index.ts), [pecas.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/splash/cena/pecas.ts), [Header.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/components/Header.astro) e [logo-header.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/logo-header.ts): nada da junção, remoção da frase ou cortes de peso foi alterado.
- `npm run check` (`0 errors, 0 warnings, 9 hints` em 138 arquivos) e `npm run build` (`8` páginas estáticas) passaram limpos.

### 1.2 Auditoria do diff dos gates (`q6-rodada.mjs` e `qualidade-rodada.mjs`)
- **[q6-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q6-rodada.mjs#L1815-L1820) (`9e5490d`):** única alteração foi recuar `rectFolhaCentro.maxX` de `0,65` para `0,55` (`3.306 px` úteis no centro da folha), tirando a maçaneta `#2a2a27` (que gira até `x = 480,3..487,3` a `24,6°`). **Nenhum limite foi afrouxado** (`p95 <= 5,0`, `media <= 3,5`, `|warm| <= 4,0`).
- **[qualidade-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/qualidade-rodada.mjs#L4005-L4045) (`1165948`):** manteve `COMMIT_BASE = 462981d` para `controleBaseReprova` e `bytesBase`, e separou `COMMIT_BASE_DESKTOP = 2b0bbc9` (pós-Q6 sem frase inicial) exclusivamente para `diffDesktopVsBase` (`1440×900` e `1920×1080 dpr 1,25`), preservando o limite exato **`0,0000%`** (`threshold = 0,01`). Nenhum limite foi afrouxado.

### 1.3 Bytes medidos em `dist/` e por rede real no Chrome (`/`, gzip-9)
| Camada | Arquivos baixados até `navEstado=pronta` | Bruto (B) | Gzip-9 (B) |
| --- | --- | ---: | ---: |
| Crítico direto | `/` (`6.116`) + `Base.css` (`5.313`) + `Base.js` (`130`) + `Splash.js` (`31.914`) | 120.009 | **43.473** |
| Crítico transitivo | `+ rotas.js` (`7.694`) | 140.058 | **51.167** |
| Runtime 3D completo | `+ animacao.js` (`4.298`) + `modo-quarto.js` (`50.477`) + `navbar.js` (`1.410`) + `pecas.js` (`162.205`) + `navegacao.js` (`10.259`) | 961.073 | **279.816** |
| Prefetch ocioso | `/obras/tracefarm/` (fora do 3D) | 12.972 | 5.069 |

- A remoção de `meshParedeLuz` reduziu `modo-quarto.js` em **`−172 B gz`** (`50.649 → 50.477 B`), deixando o runtime 3D em **`279.816 B`** (**`12.333 B` / `12,04 KB` abaixo do teto `292.149 B`** antes da Q24).

---

## 2. Veredito dos itens da Rodada 2 e sabotagens (declaradas + próprias)

1. **`folhaNeutra` (`0,55` em `q6-rodada.mjs`) — APROVADA.**
   - Estado limpo (`4f8d6ad`): `maxDelta=2, p95=2, media=2, warmShiftMedia=4,00` (**PASS**).
   - **Sabotagem declarada pelo construtor** (`corFolhaHover 0xe9e9e8 → 0xffe49a`): reprovou com `max=80, p95=80, media=80, warm=104` (**FAIL**).
   - **Sabotagem própria A (tint sutil)** (`corFolhaHover 0xe9e9e8 → 0xeee6d6`): reprovou com `max=20, p95=20, media=20, warm=27` (**FAIL**).
   - **Sabotagem própria B (invasão de borda)** (`meshBatenteLuz` deslocado para `z = -PORTA_LARGURA * 0,35` sobre a faixa `0,55..0,65` da folha): `folhaNeutra 0,55` segue em `ctrMax=2`, porém `inspecionarFolhaEFresta()` (`geomPorta`) reprova imediatamente nos 5 ângulos (`quarto-porta-batente-luz:zLuz=[-0.0910,-0.0910]invadeFolha`). O par `folhaNeutra 0,55 + geomPorta` não deixa ponto cego.

2. **`desktopIntacto` (`2b0bbc9` em `qualidade-rodada.mjs`) — APROVADA.**
   - Contra build real de `2b0bbc9` em worktree isolada: **`0 px` (`0,0000%`)** em `1440×900`, `1920×1080 dpr 1,25`, `1103×848`, `1635×664` e `390×844 dpr 3`.
   - **Sabotagem declarada pelo construtor** (`corFolhaRepouso 0xe7e8ea → 0xf2dfc0`): reprovou com `29.616 px` (`2,2852%`) em `1440×900` e `66.843 px` (`2,0631%`) em `1920×1080 dpr 1,25` (**FAIL**).
   - **Sabotagem própria A (vazamento de luz em repouso)** (`matFeixePiso.opacity = (0,45 + ...)` em `p=0`): reprovou com `14.665 px` (`1,1316%`) em `1440×900` e `34.231 px` (`1,0565%`) em `1920×1080 dpr 1,25` (**FAIL**).
   - **Sabotagem própria B (qualidade móvel vazando para desktop)** (`ehDispositivoCelular` forçada `true` em `pecas.js`): reprovou em `avaliacaoHead.desktop` (`ativo=true, trocasDegrau=2`, sombra rebaixada para `2048` sem momentos).

3. **Pico Q5 (`199,7 ms` sob CPU 4×) — Inalterado (fora de escopo desta rodada):** permanece pré-existente da Q5 em `roteador.ts`; imperceptível em CPU 1×.

---

## 3. Fase 2 — Gates, 6 viewports e inspeção visual da Porta (`80a7474`)

- **`q6-rodada.mjs 3`:** **10/10 PASS**, `consoleLimpo: true`, `5/5` sabotagens reprovadas, `fraseInicial` ausente em splash, descida e chegada.
- **`integra-rodada.mjs` (1 execução, porta `4431`):** **9/10 PASS**, `consoleLimpo: true`.
  - Itens `a, b, c, d, e, f, h, i, j`: **PASS** (item `j`: `0` trocas em desktop; em `390×844 dpr 3` `portaParadaOk=true` com `w=1170`, queda `movimento-2 → movimento-1.5 → sombra-leve`, subida única após 3 movs bons, 20 voltas mistas com `falhas=0`, `2×` aba oculta, `2×` perda/restauração WebGL, `heapDelta=+1,16 MB`, ouvintes `28/4/5/3 → 28/4/5/3`, `contextoId=1`).
  - Item `g` (`Esc/Voltar` em Passagem): **`38/39` PASS, `1/39` FAIL** em `844×390` (`dir: ida, gatilho: voltar, dt: 240, vezes: 3, obra: setac2` desceu para `quarto` em vez de segurar em `obra: setac2`). Em reprodução dedicada (`3` repetições do mesmo cenário), passou `3/3` (`obra: setac2`), confirmando corrida intermitente pré-existente da Q5 em [roteador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L348-L360) (`travaPassagem` / `rebaterPara` sob 3 `history.back()` em 50 ms).
- **Direção manual nos 6 viewports (`1440×900`, `1103×848`, `1635×664`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568 dpr 2`):** `0` erros, `0` overflow horizontal, chegada limpa sem frase nem buraco (inclusive em `?splash=lento` e `?splash=falha`), voo, arrasto, pinça 2 dedos (`yaw=0`, `nivel='quarto'`), Exposição `/obras/tracefarm/`, `/contato/`, `Voltar` e `Esc` operando corretamente.

### Julgamento da Porta nova (`80a7474`) em tamanho cheio e ampliado (4× / 2×)
Inspecionando as folhas do construtor em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p4/r2/` e capturas próprias em tamanho cheio e 4×/2× nos 5 viewports onde a porta aparece (`1440×900`, `1103×848`, `1635×664`, `390×844 dpr 3`, `844×390 dpr 3`):
1. **Mancha:** **eliminada.** Com `AdditiveBlending`, `0` pixels são escurecidos no piso ao sol (`minDeltaRGB = [+3, +1, 0]` nos 5 viewports); a sombra azulada do piso ganha luminância quente (`maxDelta = 54` no desktop e `38` em `390×844`) sem estourar em branco puro (`estourados255 = 0`), e a folha permanece neutra (`#e7e8ea → #e9e9e8`, `ctrMax = 2`).
2. **Vazamento:** **eliminado.** Sem `meshParedeLuz`, a região atrás do vidro e janelas flutuantes da SETAC² mede **`0` pixels alterados** e acima da verga mede **`0` pixels alterados** nos 5 viewports; também não vaza para o rodapé esquerdo nem atrás do pedestal da SETAC².
3. **Estalo:** **nenhum.** Na 1ª abertura sem aquecimento prévio por interação (`p: 0 → 0,305 → 0,979 → 1` e quadros `0 → 0,22 → 0,61 → 0,73 → 0,83 → 0,99`) e na saída (`0,619 → 0,019 → 0`, `diffSaida = 0 px`), a curva `smootherstep` é contínua; teclado (`diffTecladoVsMouse = 0 px`) e toque em `390×844` (`p = 0,996` mantendo `w = 1170`, retorno a `0` no cancelamento) comportam-se igual.
4. **Recorte:** limpo. O corte angular no topo do vão em `390×844` sumiu, as bordas externas do feixe no piso (`penL`, `1 / (1 + 0,65x + 1,55x²)`) dissolvem suavemente sem borda retangular, e a linha diagonal cinza no alto do batente direito vista no zoom 4× é apenas a quina real da espessura da parede (`0,135`) já presente em repouso.
5. **Parece luz:** **sim** — soma luminância onde incide sobre sol e sombra, respeita a abertura real de `24,6°` e a oclusão da SETAC². *Nada a mudar na porta nesta entrega* (o dono já aprovou a intensidade).

---

## 4. Falhas encontradas (mais grave primeiro)

1. **[MÉDIA — Pré-existente Q5] Corrida intermitente em `integra-rodada` item `g` (`1/39` FAIL em `844×390`):**
   Em `dir: ida, gatilho: voltar, dt: 240, vezes: 3, obra: setac2`, 3 chamadas `history.back()` em 50 ms durante a Passagem desceram direto para `quarto` em vez de segurar em `obra: setac2` (passou `3/3` em reprodução isolada). Origem pré-existente em [roteador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L348-L360).
2. **[BAIXA — Pré-existente Q5 sob CPU 4×] Pico intermitente em `q5` (`108,2–199,7 ms` em `ida-2`):**
   Não tocado nesta rodada; imperceptível em CPU 1× (`16,7 ms`).

*(Nenhuma falha crítica nem falha introduzida pela Rodada 2.)*

---

## 5. O que ficou sem conferir
- Execução isolada completa de `qualidade-rodada.mjs` (os itens alterados na R2 — `desktopIntacto` contra `2b0bbc9` e sabotagens — foram verificados diretamente; os 24 itens restantes já passaram na R1 sem alteração de código fora de `porta.ts` e dos dois gates), `q5-rodada.mjs` e `q4-rodada.mjs`.
- Hardware móvel físico (iPhone 13 e Redmi Note 9S) para tato real, `100dvh`/`safe-area-inset` e leitor de tela com áudio.
