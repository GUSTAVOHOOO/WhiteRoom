# Integração Fase 3 — Parte 5 (`Q24 Passagem` + Qualidade Automática + Home Unificada + `Q4` + `Q5` + `Q6` + Porta Aditiva)

- **Branch:** `GUSTAVOHOOO/galeria-integra`
- **Base antes da parte 5:** `4f8d6ad` (Parte 4 Rodada 2 — aprovada `8,9`)
- **Branch integrada:** `GUSTAVOHOOO/galeria-q24-passagem` @ `99258fb` (Rodada 4 — aprovada `9,0`; código `d627d1e`; merge-base `7396f8d`)
- **Críticas registradas:** [critica-integra-4-r2.md](./critica-integra-4-r2.md) · [critica-q24-r4.md](./critica-q24-r4.md) (`6f091c7`)
- **Merge commit (`--no-ff`):** `75be89d` + ajuste pós-merge em `vitrines/index.ts` (`1a2d263`)
- **Porta isolada:** `4431`
- **Capturas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-p5/` — todas olhadas em tamanho cheio):**
  - `01-chegada-desktop-1440x900.png` (`1440×900`) — chegada no Quarto integrado (header transparente `Obras ▾`/`Contato`, porta neutra `"Contato"`, 4 Vitrines e Passaporte com shaders/sombras Q24, zero frase inicial).
  - `02-menu-aberto-celular-390x844.png` (`390×844 dpr 3`) — gaveta do Menu de Obras aberta na ordem única (`TraceFarm → Clipes → PDE Solver Studio → SETAC² 2026`) com subtítulos restaurados, `Fechar` e barra móvel inferior.
  - `03-obra-aproximada-paisagem-844x390.png` (`844×390 dpr 3`) — TraceFarm aproximada em paisagem estreita com `< Voltar`, barra móvel à esquerda, barras opacas da Q24 e `0` overflow.
  - `folha-passagem-conjunto.png` (`2000×1386`) — folha da passagem no conjunto: linha 1 = curva externa e olho do `R` em **4×** (`tQ = 0,55 · 0,60 · 0,65 · 0,70 s` em `1440×900`, traço preto contínuo sem picote); linha 2 = encontro `W|R` e quina superior do bisel do `W` em **4×** (`q0, +3q, +7q, +11q`, entalhe fechado sem rebarba); linha 3 = celular `390×844 dpr 3` (`W|R +3q` e curva do `R` `0,60 · 0,65 · 0,70 s` em **6× CSS**).

---

## 1. Merge (`75be89d` + `1a2d263`) e resolução detalhada de cada conflito

Executado `git merge --no-ff GUSTAVOHOOO/galeria-q24-passagem` (`99258fb`) sobre `6f091c7` (merge-base `7396f8d`). Houve conflito em **6 arquivos** e auto-merge auditado em **2 arquivos**.

### 1.1 `src/scripts/quarto/luz.ts` (2 trechos)

1. **Interface `MapaMomentosSombra`:** `HEAD` compactou os métodos para `alvo`, `atualizar`, `tam(tamanhoMapaSombra)` e `limpar(descartar)` (usados pela qualidade automática ao alternar `4096 ↔ 2048` e na perda de contexto); `Q24` adicionou `compilarAsync(renderer)`. **Resolução:** mantidos todos os métodos de `HEAD` (`alvo`, `atualizar`, `tam`, `limpar`, `destruir`) + `compilarAsync` da Q24.
2. **Retorno de `criarMapaMomentosSombra`:** expõe `compilarAsync` junto de `alvo: garantirAlvo`, `atualizar: atualizarDeMapa`, `tam`, `limpar` e `destruir`. Assim `compilarMomentosAsync` pré-compila `matExtrair` contra `rtMomentos` (0 recompilações pós-troca) preservando a troca dinâmica de resolução de sombra da qualidade automática.

### 1.2 `src/scripts/quarto/modo-quarto.ts` (2 trechos)

1. **`tickEntrada` (limpeza do overlay da splash):** `HEAD` limpava `overlayEl` em `tempoAcumS >= PARAMETROS_QUARTO.hlrFimS`; `Q24` separou `hlrFimS` (contorno SVG sai em `16 ms`) de `construcaoFimS` (`120 ms`). **Resolução:** mantido o nome `tempoAcumS` de `HEAD` (e `sinalizarMovimento(false, { imediato: true })` no pouso) com o limite da Q24 `Math.max(PARAMETROS_QUARTO.hlrFimS, PARAMETROS_QUARTO.construcaoFimS)`.
2. **`limparModo`, `ctrl` e carregamento de telemetria:** `HEAD` contém `limparModo`, `vincularDest`, `ctrl` (`pausar`/`retomar`/`destruir`/`obterNavegacao`), guarda `params.has('quarto') || params.has('gate')`, `porta-telemetria` e `navegacao/telemetria`; `Q24` adicionou `quartoAtual?.vitrines?.aguardarFuturas() ?? Promise.resolve()` ao `Promise.all` antes de marcar `data-quarto-pronto="1"`. **Resolução:** preservado todo o ciclo `limparModo`/`ctrl`/telemetrias de `HEAD` (incluindo `anexarTelemetriaVitrines`, já chamado dentro de `quarto/telemetria.ts`) e incluído `quartoAtual?.vitrines?.aguardarFuturas() ?? Promise.resolve()` no `Promise.all`.

### 1.3 `src/scripts/quarto/quarto.ts` (4 trechos + aquecimento da porta sem bloquear a 1ª tela)

1. **`uniformesParedes` em `sincronizarCena`:** `HEAD` usava booleano `mascaraDireitaRAtiva`; `Q24` trocou por `pesoMascaraDireitaR` contínuo (`camFD` sem degrau nem furo de stencil) e `uDiscardOmbroR = 1.0`. **Resolução:** mantido o acesso indexado compacto de `HEAD` com os valores da Q24 (`uniformesParedes[3].uDiscardDireitaR.value = estado.pesoMascaraDireitaR; uniformesParedes[1].uDiscardOmbroR.value = 1.0;`).
2. **Camadas SVG HLR (`svgLinhasHlr`):** `Q24` controla independentemente `[data-hlr-camada="contorno"]` (`opacidadeHlr`) e `[data-hlr-camada="construcao"]` (`opacidadeConstrucao`) com `mixBlendMode = 'darken'` após o contorno sair. **Resolução:** adotada a lógica completa da Q24 mantendo `const s = svgLinhasHlr.style` de `HEAD`.
3. **`destruir()`:** união dos dois lados: `cbDest?.()` (`ouvinteDestruir`), `cancelarPreaquecimentoPendente()`, cancelamento de `rafSubidaFuturas` e `descartarMateriaisSplashPendentes()`.
4. **`modoPreaquecer` e `garantirRecursosGpuAtivos()`:** `HEAD` fazia pré-aquecimento síncrono (`aquecerVitrines(0); porta.aquecer(...)`); `Q24` tornou o pré-aquecimento assíncrono (`compileAsync` + `compilarMomentosAsync` + `etapas` por `rAF`). **Resolução:** preservado integralmente o fluxo assíncrono não-bloqueante da Q24 e incluídas as texturas da `porta` (`obterTexturasAquecer()`, coletando `vitrines.obterTexturasPlaquetas()` + mapas de `porta.grupo` sem tocar em `porta.ts`) tanto nos lotes de `etapas` quanto em `garantirRecursosGpuAtivos()`, além de `porta.grupo` na lista `alvos` do fallback sem `KHR_parallel_shader_compile`. Como `compileAsync` percorre todos os materiais visíveis da `scene` (mesmo com `porta.grupo.visible = false`), os shaders e texturas da porta aquecem sem bloquear a barra inicial (`0` compilações pós-troca).

### 1.4 `src/scripts/quarto/vitrines/index.ts` (4 trechos + correção pós-merge `1a2d263`)

1. **Interface e retorno de `ConjuntoVitrinesQuarto`:** mantidos `atualizarQuadroMiniMundos` e `reconectarListaObras` (de `HEAD` / Q4 / Q5) junto de `obterTexturasPlaquetas`, `temSubidaTardiaAtiva` e `concluirSubidasTardias` (da Q24).
2. **`dispararCarregamentoFuturas`:** substituído `ultimaAssinaturaSombra = ''` (variável removida em `HEAD`) por `cachePosicoesFuturas = null; sombraForcadaSuja = true;`, garantindo que o cache `cachePosicoes` seja reconstruído assim que os mini-mundos futuros carregam.
3. **`aplicarLayoutEPosicoes` e `EstadoAnteriorSombra`:** combinado o cache sem alocação de strings de `HEAD` (`cachePosicoes` + `EstadoAnteriorSombra`, estendido com `elevacaoTopoM` e `topoVisivel`) com a subida em 2 estágios da Q24 (`pBase`/`pTopo` para vidro e mini-mundo jamais furarem o piso) e `subidaTardia` (`240 ms`/`460 ms` para `/?futuras` em rede lenta).
4. **Correção pós-merge (`1a2d263`, pega pelo gate Q3):** no primeiro merge (`75be89d`), o `if (!visivelNaEntrada) continue;` de `HEAD` pulava `calcularPosicaoEntradaSemColisao` e `inst.atualizarPoseMundo` quando `definirFuturas(true)` ativava `subidaTardia` em `t = 1,62 s`, deixando `sobre` e `contato` com `obbMundo` em `(0, 0)` (acendendo `passagemMinM = 0,27 m` / `oclusaoMax = 1` no `q3-rodada`). Removido o `continue` antecipado para sempre atualizar `obbMundo` e `grupo.visible = visivelNaEntrada` (como na Q24), restaurando `passagemMinM = 1,42 m` e `oclusaoMax = 4,5%` e economizando `-81 B gz` em `modo-quarto.js`.

### 1.5 `src/scripts/quarto/vitrines/medidas.ts` (1 trecho + restauração de `subtitulo`)

A Q24 nasceu antes da Q6 e havia removido `subtitulo` e mantido a ordem antiga (`tracefarm, pde, setac2, clipes`). **Resolução:** restaurado `readonly subtitulo: string` na interface e nas 7 entradas (usado por `MenuObras.astro`, `obras.ts` e `[slug].astro`), mantida a ordem canônica única (`TraceFarm → Clipes → PDE Solver Studio → SETAC² 2026`), removida a entrada duplicada de `clipes`, e mantidos os cortes de exportações mortas da Q24 (`METROS_POR_U`, `SPAN_INTERNO_FINAL_U`, `ALTURA_QUARTO_METROS`, `mundoParaMetros`).

### 1.6 `src/scripts/quarto/vitrines/vitrine.ts` (2 trechos + contrato `obterCantosTotalMundo`)

1. **Sombras em 2 estágios:** adotada a separação da Q24 (`meshPedestalEBase`, `malhasSombraMiniMundo`, `malhasSombraPassaporte`, `sincronizarSombraMiniMundo`, `sincronizarSombraPassaporte`) e removidas as listas substituídas de `HEAD` (`malhasCastShadowCorpo`/`malhasCastShadowSimbolo`).
2. **`obterCantosTotalMundo()`:** a Q24 moveu o helper para `vitrines/telemetria.ts`, porém `src/scripts/quarto/navegacao/poses.ts` (da Q4) depende de `inst.obterCantosTotalMundo()`. **Resolução:** restaurado `obterCantosTotalMundo()` em `vitrine.ts` (reaproveitando `instancia.obbMundo`, sem tocar em `navegacao/`).

### 1.7 Auto-merges auditados (`Splash.astro` e `src/scripts/splash/animacao.ts`)

- `src/components/Splash.astro`: preservou `data-splash-ref-jpg` removido (Parte 4) + `w-9 text-right` na porcentagem (Q24, `CLS = 0`).
- `src/scripts/splash/animacao.ts`: preservou `POLITICA_DPR_SPLASH` (Parte 4) + `prepararShadersAsync` com `compileAsync` não-bloqueante (Q24).

### 1.8 Invariantes preservados dos dois lados

- **Da Q24:** contorno do `R` liso em `0..1,0 s` (`99,61%` cob., `0` furos, degrau `0,28 <= 0,30 px`, `0` picotes em tempo real), bisel do `W` fechado sem rebarba, `LineMaterial` fail-loud em build e runtime, `0` avisos `X4000`, `0` compilações pós-troca, primeira tela rápida (`FCP 484–556 ms`, splash `1,11–1,23 s`), `/?futuras` rede lenta suave (`0,2389% <= 0,35%`, `7` obras), pose final `0 px (0,0000%)` fora header/porta Q6.
- **Do conjunto:** qualidade automática (`desktop 0 trocas`, em movimento só desce `mov-2 → mov-1.5 → sombra-leve`, parado sempre nítido `1170` e `4096 + momentos`, sobe 1 degrau 1× após 3 movs bons, exceção desarma movimento), porta aditiva (`0` escurecidos no sol, `0 px` na SETAC², `folhaNeutra ctrMax=2/warm=4`, `feixePiso max=54`), rotas Q5, navegação Q4 e Q6 (`10/10 PASS`).

---

## 2. Medição do risco conhecido (Item 2 — celular `390×844 dpr 3 CPU 4×` pós-troca)

Executadas **3 rodadas intercaladas AB/BA/AB** com a sonda exata do Q2 (`390×844 dpr 3`, `Emulation.setCPUThrottlingRate({ rate: 4 })`, `channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`, porta `4431`, `1,81–2,09 GB` RAM livre) comparando o conjunto integrado (`1a2d263`, qualidade automática ativa) contra a Q24 solo (`99258fb`, sem qualidade automática), complementadas pela rodada completa do `q2-rodada.mjs 99`:

| Versão | Janela Q2 (`2,5–4,2 s`) — 3 runs intercaladas (ms) | Mediana (ms) | `q2-rodada.mjs` (1 run) | Comportamento do `dpr` |
| --- | --- | ---: | --- | --- |
| **Q24 solo (`99258fb`, sem qualidade)** | `207,9 / 74,9 / 50,0` *(crítica R4: `66,6 / 99,8 / 149,8`)* | **`74,9`** | — | Fixo em `dpr 3` (`1170×2532`, `2,96M px`) na descida inteira. |
| **Conjunto (`1a2d263`, com qualidade)** | **`41,6 / 58,3 / 58,2`** | **`58,2`** | `58,3 ms` (`2,85 s`), `67,4 ms` (`3,04 s`), **`129,7 ms` (`4,03 s`)** | Desce para `dpr 2` (`780×1688`, `1,32M px`) em `t = 0` (`iniciarEmMovimento: true`) e volta para `dpr 3` no pouso (`tQ = 1,62 s`, `sinalizarMovimento(false, { imediato: true })`). |

### Veredito sobre a qualidade automática neste risco
- **No upload inicial pós-troca (`2,6–3,5 s`), a qualidade automática MELHORA o engasgo** (mediana caiu de **`74,9 ms`** — e `99,8 ms` na crítica R4 — para **`58,2 ms`**, com 1/3 abaixo de `50 ms` e `~22%` a `~42%` menos tempo de quadro), porque `iniciarEmMovimento: true` reduz o framebuffer MSAA de `2,96M px` (`dpr 3`) para `1,32M px` (`dpr 2`) durante toda a descida.
- **Porém o risco NÃO foi zerado e ganha um segundo gatilho no pouso (`~4,0 s`):** (a) o upload inicial de VBO/InputLayout/PSO de `Line2` + Vitrines ainda bate `58,2–67,4 ms` (> `50 ms`) sob CPU 4×; e (b) no instante do pouso (`tQ = 1,62 s`), `sinalizarMovimento(false, { imediato: true })` redimensiona o canvas de volta `780 → 1170` síncronamente dentro do último quadro da entrada, podendo gerar um pico pontual de **`129,7 ms`** em CPU 4× (realocação do framebuffer MSAA `dpr 3` + 1º render cheio).

### Correção proposta (fora desta parte) e custo estimado
1. **Pré-upload de VBO/InputLayout/PSO de `Line2` + `Vitrines` no framebuffer principal durante a pausa ociosa da splash (`2,15–2,60 s`):** fazer 1 passe `colorMask(false,false,false,false)` + `depthMask(false)` + `scissor(0,0,1,1)` sobre o framebuffer padrão (mesmo formato/MSAA da tela real, logo **`0` recompilações de shader**, diferente do antigo RT linear 4×4 removido em `d627d1e`) logo após `etapas` concluir. **Custo:** `~+150 B gz` em `quarto.ts`, `0` shaders extras, `0 px` diff visual, elimina o pico de `58–150 ms` pós-troca.
2. **Desacoplar a volta `dpr 2 → 3` do último quadro da descida (`modo-quarto.ts`):** agendar `sinalizarMovimento(false, { imediato: true })` no `rAF` seguinte ao pouso (em vez de síncrono no mesmo `tickEntrada` de `tQ = 1,62 s`), mantendo a cauda borrada `< 35 ms` (`<= 80 ms` da R4) e separando a realocação do MSAA `dpr 3` do render do último quadro. **Custo:** `~+25 B gz` em `modo-quarto.ts`.

---

## 3. Adaptações mínimas nos gates (linha a linha) e sabotagens que ainda reprovam

| Arquivo | Linhas / Trecho | Por que foi necessário | Sabotagem real provando que ainda reprova |
| --- | --- | --- | --- |
| `tools/gauntlet/q2-rodada.mjs` | L461, L1003, L1342, L2193: `.locator('header a')` → `.locator('header a[href="/"]')` | Na Q2, `<header>` tinha apenas 1 `<a>` (a logo); a Q6 adicionou `<nav>` (`Obras ▾`, `Contato`, 6 links), causando erro de *strict mode* no Playwright (a linha 1383 do próprio Q2 já usava `header a[href="/"]`). Nenhum limite alterado. | **5/5 sabotagens do Q2 reprovaram** (`1px=true`, `tardio=true`, `bfRepetida=true`, `fundoHeader=true`, `fundoLink=true`). |
| `tools/gauntlet/q24-rodada.mjs` | L26: `PORTA = Number(process.env.WR_GAUNTLET_PORT \|\| 4421)`; L2665–2682 (`compararPoseFinalComMascara`): `caixasMascara = [q6-header (0..1439, 0..63), q6-porta-folha (404..521, 177..487)]` e `portaDiffPx` checa `!naMascara(x, y)`. | Rodar na porta `4431` e comparar `f_90.png` contra a baseline pré-Q6 `49927cd` (que não tem header transparente de 64 px nem a folha 3D da porta Contato). **Limites mantidos em `0,0%` e `0 px`** fora dessas 2 caixas exatas (verificado: `outsideCount = 0 px` em todo `1440×900`, inclusive soleira `y: 488..519`). | **2 sabotagens reais:** (a) bloco 10×10 na soleira abaixo da porta (`x: 455..464, y: 495..504`) → **FAIL** (`foraMascaraDiffPx=90, portaDiffPx=90`); (b) bloco 10×10 no piso/vitrine (`720..729`) → **FAIL** (`foraMascaraDiffPx=100, foraPct=0,0086%`). Limpo: **`0 px / 0,0000%` (PASS)**. |
| `tools/gauntlet/q24-r4-sondas.mjs` | L478–517 (`analisarContornoQuadroR4`): quando `t >= 0,78` (`PORTA_ENTRADA_INICIO_S`), projeta o retângulo 3D do vão da porta Contato (`+3*dpr`) e ignora **somente** `maskGrupo === 5` (`outrasLinhasSala`) dentro desse vão. | Em `t = 0,817 s` (`> 0,78 s`), a folha 3D da porta Q6 entra no vão vazio da `0981091`, cobrindo 5 px do batente interno nos 5 viewports. `curvaExternaR`, `olhoR`, `diagonaisW`, `pernaR` e toda outra linha da sala permanecem 100% sem máscara com teto `0` furos. | **Sabotagem real em `src/scripts/quarto/linhas.ts`** (`const usarStencil = true;` em vez de `aaPadPx === 0`): `q24-rodada.mjs --so-r4 --sem-frio-r4` reprovou imediatamente (**`exitCode=1, passou=false, maxCompsFuroVs0981=2, area=12 px em t=0,483 s`**). |

---

## 4. Prova dos controles obrigatórios (porta `4431`)

1. **Controle `4f8d6ad` (ponta da Parte 4 R2, sem Q24) reprova no gate da Q24 pelo motivo certo:**
   - `lineMaterialFailLoud`: **`FAIL`** (`temGuardaBuild: false`, `temGuardaRuntime: false`).
   - Console WebGL em `/?quarto&t=0.65`: emitiu 5× `warning X4000: use of potentially uninitialized variable (f_wrEstaADireitaDoRNaTela)` (zerado no conjunto).
   - `analisarContornoQuadroR4` (`t = 0,65 s`, `1440×900`): **`FAIL`** — `coberturaPct = 96,5%` (`< 98%`), `compsFuroVs0981 = 2` (`> 0`), `diffPxTotal = 22.232 px` contra `0981091`.
2. **Controle `99258fb` (Q24 solo, sem porta nem qualidade) reprova nos gates de porta/qualidade pelo motivo certo:**
   - `integra-rodada.mjs --sem-build --sem-capturas --filtro=j` contra build de `99258fb`: **`EXIT 1 (FAIL)`** — ausência das APIs de navegação/qualidade (`window.__wrNavegacao` e `window.__wrQuarto.obterQualidade` inexistentes).
   - Verificação direta de porta/Q6 em `99258fb`: `temApiPorta: false`, `temMenuObras: false`, `temQualidade: false` (**FAIL**).

---

## 5. Tabela PASS / FAIL dos 8 gates + build (`1a2d263`, porta `4431`)

| Suite / Critério | Status | Detalhe / Motivo exato de qualquer FAIL |
| --- | --- | --- |
| `npm run check` & `npm run build` | **PASS** | `0 errors, 0 warnings, 9 hints` (139 arquivos); `8` páginas estáticas; `0` avisos `X4000`. |
| **`integra-rodada.mjs` (`a`–`j`, 10/10)** | **PASS** | **10/10 PASS**, `consoleLimpo: true` (`0` erros, `0` `pageErrors`): `a`–`h` PASS (`distPose=0`, `39/39` Esc/Voltar, ordem única), `i` PASS (4 viewports `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`, `320×568` sem overflow), **`j` PASS** (desktop `0` trocas; mobile `portaParadaOk=true`, queda `mov-2→mov-1.5→sombra-leve`, subida única após 3 movs bons, 20 voltas `falhas=0`, `2×` aba oculta, `2×` perda/restauração WebGL, `ouvintes 28/4/5/3→28/4/5/3`, `heapDelta=+1,11 MB`, `programs=14`). |
| **`q24-rodada.mjs`** (r99 + r98 `--so-r4`) | **PASS** (visual/rob.) / **FAIL** (1 `rafAte`) | **`checksHead` 6/6 PASS** (`emendaT0=0%`, `criterio1..5` todos `true`), **`performance` PASS** (`comp=0`, `custoRelativo=0,816 <= 1,1`, `estavelNoLimite=true`, `cpu4x=42,1 ms <= 50 ms`), **3/3 controles** (`49927cd`, `0981091`, `60411c6`), **3/3 sabotagens**, **`poseFinalVsBaseline` PASS (`0 px / 0,0000%`, `portaDiffPx=0` fora Q6 header/porta)**, **R4 Sonda 1 `contorno0a1s` PASS 5/5 VPs + RT** (`99,61%`, `0` furos, `0` excesso, degrau `0,28 px`, `0` picotes RT), **Sonda 3 `futurasRedeLenta` PASS** (`0,2389%`, `frac 0,411`, `7` obras), **Sonda 4 `failLoud` PASS**. Único **FAIL**: Sonda 2 `primeiraTelaAFrio.maxRafAteTrocaMs` (`med = 205,7–219,2 ms` com `3,65 GB` RAM livre vs limite `<= 200 ms`, `195,9/205,7/219,2/351,2 ms` — já batia `197,5 ms` na Q24 solo e subiu ~10–20 ms pelo `criarPortaContato` + `+2` programas da porta; **`FCP = 484–556 ms`**, **`splash = 1.110–1.228 ms`**, **`maxRafEntrada = 22–36 ms <= 50 ms`**, **`0` compilações pós-troca** passaram todos). |
| **`q3-rodada.mjs`** (11/12) | **PASS** (func.) / **FAIL** (1 solo) | **11/12 PASS**: `checkBuildConsole`, `visibilidadeChegada` (`pass=1,42/1,42 m`, `ocl=4,5%`, `WR=63,8%`), `luminanciaVitrines` (`spread=7,73%`), `semManchasForaVitrines` (`0%`), `custoChamadasEMs` (`47 dc, 9486 tris, 0,34 ms`), `entradaT0ESemInterpenetracao` (`0%/0m`), `zeroCompilacoes09a16` (`0/0/0`), `poseParadaEMemoria20x` (`49→49 / 11→11 / 15→15`), `sabotagens` (`5/5`), `nomesEmHtml`, `artefatos` (`4,63 MB`). Único **FAIL** esperado: `telemetriaSobDemanda` (`modo-quarto.js = 47.632 B` > baseline solo Q3 `43.630 B` porque inclui `porta.ts` + loader `navegacao` + `logo-header.ts`; `telemetria` segue separada em `11.881 B gz`). |
| **`q2-rodada.mjs`** (7/11) | **PASS** (base) / **FAIL** (4 esp./item 2) | **7/11 PASS**: `checkBuildConsole`, `ate260IgualT6` (`0,0000%`), `projecaoELuminancia` (`0,1091 px`), `folhaDensa`, `contextoParadoMemoria` (`ctx=1, 0/0, mem10 estável`), `sabotagens` (`5/5`), `artefatos` (`1,95 MB`). **4 FAIL**: `descidaIgualQ1` (`2,5755%`, histórico vs `main` vazia), `headerFinalECls` (`foraQuarto vs main` `0,37%/0,95%` pela `<nav>` Q6; no Quarto `pos=0/0px, CLS=0/0, contr=14,75/17,15:1` PASS), `semEngasgo4x` (desktop **PASS `49,6 ms`**, mobile **`129,7 ms`** — risco do item 2), `caminhosExcecaoEMedidor` (`13/14`, `medidor=OK`; único `bfcache` com `persisted=true/quartoAtivo=true` e `diffPct=0,0813%` do foco restaurado pós-Q6). |
| **`qualidade-rodada.mjs`** (24/25) | **PASS** (24) / **FAIL** (1 base) | **24/25 PASS** em `742,6 s`: todos os funcionais, R2, R3, R4, `bytesHome` (**PASS `-3.626 B <= 2.048 B`**), **4/4 controles** (`462981d`, `ab459e9`, `754fee1`, `301997d`), **4/4 sabotagens reais**. Único **FAIL** esperado: `desktopIntacto.diffVsBasePct` (`0,6214% / 0,4215%`) contra `2b0bbc9` pré-Q24 pela mudança intencional da Q24 nas barras opacas e sombra `0,35` MSM das Vitrines (os 3 viewports desktop passaram `ativo=false, trocasDegrau=0, trocasDpr=0, 4096 + momentos`). |
| **`q6-rodada.mjs`** (10/10) | **PASS** | **10/10 PASS**: `checkBuildBytes` (`critico=-67 B`, `total3d=-5.984 B` vs `e797f78`), `controleBase`, `headerContrasteEPosicao` (6 tamanhos × 4 Obras), `menuDeObras`, `acessibilidade`, `fraseInicial`, `portaContato` (`geom=true, folhaNeutra ctrMax=2/warm=4, fresta max=213, feixePiso max=54/7240px, mob max=215, parado=0`), `corrida3gETrocaDom`, `sabotagens` (`5/5`), `consoleLimpo`. |
| **`q5-rodada.mjs`** (func. PASS) | **PASS** (func.) / **FAIL** (2 solo/4×) | Todos os 9 funcionais **PASS**: `cancelamentosEBordas` (`15/15`), `splashEModoSemApi`, `linkDireto3GLento` (`h1=653 ms, volta1x=8,4 ms`), `canvasDepoisDaVolta` (`0%`), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto` (`0 px`), `sabotagens` (`4/4`), `consoleLimpo`, `artefatos` (`0,33 MB`). **2 FAIL** pré-existentes: `checkBuildBytes` (teto solo Q5 `8 KB` vs total Fase 3 `276.085 B`) e `vinteIdasEVoltas` (`mediana=9,6/8,4 ms, 0 compiles, 0 drawsExp, mem=true`; picos intermitentes GC/Layout sob 4× `ida-2=195,1 ms`, `volta-0=125,6 ms`). |
| **`q4-rodada.mjs`** (func. PASS) | **PASS** (func.) / **FAIL** (4 solo/Q6) | **`checkBuildConsole` voltou a PASS** (`0` avisos `X4000`!). Todos os funcionais **PASS**: `viagens4e7Nos3Tamanhos` (`folgaMin=0,410 m, margemMin=[6,50%, 6,50%], angMax=0,000°`), `gestosHistoricoRotacaoAba` (`back10x=10/10, 40ev=true`), `paradoZeroGlCpu4x50Viagens` (`parado=0/0, GL=0, pior4x=16,8 ms, 49/11/15→49/11/15, heapDelta=0,58 MB`), `acessibilidade`, `sabotagens4de4`, `controle47877f8` (`5/5`), `correcoesCriticoR3` (`3/3`), `controleB927ba2` (`3/3`), `artefatos` (`4,88 MB`). **4 FAIL** pré-existentes: `chegadaIdentica` (`t0=0%` PASS; `fim=0,287%/0,1727%` vs `0981091` pré-Q6 pela porta 3D — caiu de `0,515%`), `bytesHome*` (teto solo Q4 `12 KB`) e `correcoesCriticoR2` (`c1..c4=true`, `c5=false` pelo teto solo Q3). |

---

## 6. Bytes honestos (gzip nível 9 em `dist/` de `1a2d263`) e folga da Fase 3

| Artefato | Parte 4 R2 (`4f8d6ad`) | Parte 5 (`1a2d263`) | Delta P4 → P5 | Observação |
| --- | ---: | ---: | ---: | --- |
| `index.html` | 6.116 B | **6.127 B** | +11 B | `w-9 text-right` na barra da splash (CLS = 0). |
| `Base.css` | 5.313 B | **5.334 B** | +21 B | Utilitários Tailwind `w-9 text-right`. |
| `Base.js` | 130 B | **130 B** | 0 B | Intocado. |
| `Splash.js` | 31.914 B | **31.914 B** | 0 B | Intocado. |
| **Home crítico direto** | **43.473 B** | **43.505 B** | **+32 B** | **`−1.645 B`** abaixo da meta Q6 (`45.150 B`). |
| `rotas.js` | 7.694 B | **7.694 B** | 0 B | Intocado. |
| **Home crítico transitivo** | **51.167 B** | **51.199 B** | **+32 B** | **`−2.933 B >= 1.600 B`** vs Q6 R1 (`54.132 B`). |
| `navbar.js` | 1.410 B | **1.410 B** | 0 B | Intocado. |
| `animacao.js` | 4.298 B | **4.409 B** | +111 B | `prepararShadersAsync` (`compileAsync` não-bloqueante). |
| `pecas.js` | 162.205 B | **161.176 B** | **−1.029 B** | Minificação GLSL + deduplicação `splash/cena/materiais.ts`. |
| `modo-quarto.js` *(+ vitrines)* | 50.477 B | **47.632 B** | **−2.845 B** | Minificação GLSL (`astro.config.mjs`) + `futuras.js` lazy (`1.077 B` fora da Home) + limpeza `vitrines/index.ts`. *(Na Home integrada, Rollup funde `vitrines` em `modo-quarto.js`, que também contém `porta.ts`, `logo-header.ts` e loader de `navegacao`.)* |
| `navegacao.js` | 10.259 B | **10.259 B** | 0 B | Intocado. |
| **Total runtime 3D da Home** | **279.816 B** | **276.085 B** | **−3.731 B** | Exclui apenas `debug`/`medidor`/`telemetria`/`porta-telemetria`/`futuras` lazy. |

### Orçamento restante da Fase 3 (teto = `257.333 + 34 KB` = **`292.149 B`**)

- **Consumido hoje (`1a2d263`):** `276.085 − 257.333` = **`18.752 B` (`18,31 KB`)**.
- **Sobra bruta atual:** `292.149 − 276.085` = **`16.064 B` (`15,69 KB`)**.
- **Demanda restante declarada:**
  - **Q7 (Hora do dia):** `5,7 KB` = **`5.837 B`**
  - **Q8 (Simples):** `2,0 KB` = **`2.048 B`**
  - **Navbar Parede** *(delta líquido medido sobre `6a9af92`, já substituindo o menu atual)*: **`+4.033 B`**
  - **Soma das 3 entregas restantes:** `5.837 + 2.048 + 4.033` = **`11.918 B` (`11,64 KB`)**.
- **Folga líquida final no teto da Fase 3:** `16.064 − 11.918` = **`+4.146 B` (`+4,05 KB`)** *(cabe com folga sem mexer na GSAP).*

---

## 7. Três maiores riscos atuais

1. **Engasgo residual em celular `390×844 dpr 3 CPU 4×` pós-troca e no pouso (`58,2 ms` med / `129,7 ms` em `relS = 4,03 s`):** a qualidade automática reduziu o upload inicial pós-troca (`74,9 → 58,2 ms` med), mas o primeiro desenho de `Line2`+Vitrines ainda passa de `50 ms` sob CPU 4× e a volta síncrona `dpr 2 → 3` no pouso (`{ imediato: true }`) adicionou um pico de `129,7 ms`. Correção proposta na seção 2 (`~+175 B gz`).
2. **Margem justa em `maxRafAteTrocaMs` a frio (`205,7–219,2 ms` vs teto `<= 200 ms`):** `criarPortaContato` + `+2` programas `MeshBasicMaterial` da porta empurraram o único quadro longo da barra de carga a frio de `197,5 ms` (na Q24 solo) para `205,7–219,2 ms` (embora `FCP = 484–556 ms`, `splash = 1,11–1,23 s`, `maxRafEntrada = 22–36 ms` e `0` compilações pós-troca estejam excelentes). Se necessário numa rodada futura, adiar `criarPortaContato` para o 1º `rAF` ocioso de `etapas` devolve esses ~20 ms sem custo visual.
3. **Pico intermitente pré-existente da Q5 sob CPU 4× (`ida-2 = 195,1 ms`, `volta-0 = 125,6 ms`) e ausência de hardware físico:** inalterados nesta parte (`CPU 1× = 8,4 ms`); testes em iPhone 13 e Redmi Note 9S físicos seguem pendentes.
