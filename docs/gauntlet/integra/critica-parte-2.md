# Crítica — Integração Fase 3, Parte 2 (`Q4 + Q5` sobre a Home Junta)

**Veredito:** **FAIL — 7,8 / 10** *(PASS exige ≥ 8,5 e nenhuma falha que o visitante perceba; há 1 falha funcional direta da regra "voltar desce um nível por vez" durante a Passagem de volta, 1 regressão de frame time sob CPU 4× na chegada e estouro do teto crítico de bytes mascarado por bug do gate Q5).*

- **Alvo:** `GUSTAVOHOOO/galeria-integra` (`571fbec`) | **Base:** `04dde46` | **Pontas isoladas:** Q4 `5448713`, Q5 `8ae0c78`
- **Porta:** `4431` | **`git status --short`:** limpo (nenhuma edição no repositório)
- **Nota sobre Q24 antiga:** os 6 avisos WebGL `X4000` (`f_wrEstaADireitaDoRNaTela`) e os `+3.153 B` gz (`+2,9 KB`+) herdados de `04dde46` pertencem à Q24 em conserto em outra branch; citados aqui sem contar como falha desta entrega.

---

## Fase 1 — Análise estática, merges, consertos e prova negativa

### 1. Merges `50a4942`, `09fddc4` e escopo proibido (`04dde46..571fbec`)
- **Arquivos intocados (0 alterações):** `camera.ts`, `materiais.ts`, `luz.ts`, `geometria.ts`, `linhas.ts`, `parametros.ts`, `vitrines/vitrine.ts`, `vitrines/composicao.ts`, `vitrines/medidas.ts`, `vitrines/luz.ts`. Nada de câmera, ritmo, material, vitrine ou Q24 foi alterado.
- **2 conflitos textuais em `50a4942`:**
  - [index.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/pages/index.astro): preservou `OBRAS_LANCAMENTO` (`<a href={obra.url} data-obra-link={obra.id}>`), script `wr_voltar_sem_splash` e `#wr-conteudo` da Q5 (`04dde46`), removendo `Image`/`getCollection` da base antiga da Q4 e trazendo `<NavegacaoQuarto />` (depois movido para [Base.astro](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/layouts/Base.astro) em `68aab1f`).
  - [modo-quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/modo-quarto.ts): preservou `desregistrarPausa()` + `iniciarNav()` em `notificarConclusao()`, `desregistrarPausa()` em `limparModo()`, `prepararQuartoOcioso()` / `obterQuartoAtivo()`, e o `AbortController` `acEnt` cujo `pageshow` chama `finalizarEntrada()` → `notificarConclusao()`.
- **2 auto-merges (`50a4942`):**
  - [quarto.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/quarto.ts) e [vitrines/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/vitrines/index.ts): `git diff 5448713..50a4942` e `04dde46..50a4942` confirmam preservação integral dos dois lados (Q24 `matTopoUnico`/`polygonOffset`/`dpr`/`uEscalaR`/`uTomSalaPiso`/`uMaciezSombra`/`uInflacaoM` + Q4 `parametrosNavegacao`, `definirOuvintePosSincronizacao`, `definirAoDestruir`, `definirDestaque`, `reconectarListaObras` e fallback de itens dinâmicos).
- **Ligação `09fddc4`:** [controlador.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/splash/controlador.ts) apenas conecta `aoEntrar`, `aoEnquadrar` e `ligarControlavelQuarto` nas 3 entradas de `iniciarModoQuarto`.

### 2. Os quatro consertos (`68aab1f`, `b7136e4`, `803ba5a`, `df3dba0`): causa vs remendo
1. **`68aab1f` (`NavegacaoQuarto` em `Base.astro` + `prepararQuartoOcioso` via `iniciarModoQuarto`):** **causa** (limpa). Resolve a ausência de `[data-quarto-nav]` e do registro de `ControladorModoQuarto` no link direto. Observação: `iniciarPausado: true` pula `carregarNav()` no link direto (bom para 0 carga ociosa), iniciando o `import('./navegacao/navegacao')` apenas no `retomar()`.
2. **`b7136e4` (trava gestos/popstate na Passagem e reconcilia histórico):** **misto (maior parte causa, mas deixou brecha em `roteador.ts`)**. Travar `emPassagem()` nos ouvintes da Q4, chamar `pausarInteracaoQuarto()` antes do fade e reconciliar `history.state` em `historico.retomar()` resolvem estado preso e corrida com `popstate` (sem duplicar ouvintes graças ao `AbortController` `ac`). Porém, [roteador.ts:713-720](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L713-L720) **não verifica `navegacaoEmCurso` nem `wrPassagem`** no `keydown` de `Escape` (veja Falha 1).
3. **`803ba5a` (esmaecimento sincronizado dos controles Q4 com header/canvas):** **causa**. `passagemNeutra` anima `[header, ...controlesSaida/Entrada]` na mesma curva `requestAnimationFrame` e aplica `pointer-events: none !important` via `html[data-wr-passagem="1"]`, mantendo controle visual limpo e removendo `style` inline ao final.
4. **`df3dba0` (sincroniza barra móvel antes de calcular área útil em retrato):** **causa**. `syncUi(); ui.inv();` antes de `poseCache` em `reaplicar()` garante medição real (`58 px`) em vez do fallback `72 px`, zerando o deslocamento `0,00441 u` em `390×844`.

### 3. Auditoria de `tools/gauntlet/integra-rodada.mjs` e prova negativa em `09fddc4`
- **Prova em exportação temporária limpa (`git archive 09fddc4`, porta `4431`, `--sem-capturas`):**
  - **Item `a`:** **FAIL** em `390×844` (`distPose = 0.00441`, `y: -0.31130 → -0.31571`) — prova `df3dba0`.
  - **Item `c`:** **FAIL** em `c1 linkDireto` (`temNavDom: false`, `navEstado: null` — prova `68aab1f`), `c3 avancar` (`back2` travou com `hist: setac2` vs `nav: quarto` — prova `b7136e4`), `c6 cancelarNoMeio` (timeout `8000 ms` em `cancelVolta:entrar` — prova `b7136e4`).
  - **Item `d`:** **FAIL** (timeout `8000 ms` por `Escape` sequestrando Passagem — prova `b7136e4`).
  - **Item `e`:** **FAIL** nos 3 tamanhos (`interIda: 0, travadoIda: true, interVolta: 0, saltoVolta: true` — prova `803ba5a`).
  - **Itens `b` e `f`:** PASS em `09fddc4`.
- **Falhas/cegueiras encontradas no próprio [integra-rodada.mjs](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/integra-rodada.mjs):**
  1. **Sonda nula em `1440×900` (`item-a`, linhas 295, 354-360, 393):** usa `${URL_BASE}/` sem `?gate`; `window.__wrNavegacao` fica `undefined`, `poseAntes.pose` e `aposVolta1.pose` vêm `null`, e `distPose` permanece `0` sem medir a pose da câmera (`aguardarAssentarNav` cai em `dormir(1250)`).
  2. **`c8 abaOculta` (linhas 887-900):** redefine `document.hidden`/`visibilityState` artificialmente enquanto o palco já está pausado em `/obras/pde/` (`pausado: true`, `0` draws), portanto passaria mesmo sem ouvinte de `visibilitychange`.
  3. **`item-e` (linhas 1175-1190):** amostra só `[data-nav-voltar]`, ignorando `[data-nav-barra-movel]` (visível em `390×844`/`844×390`) e `[data-nav-etiqueta]`.
  4. **Cobertura faltante:** não testa `Escape` durante a Passagem de volta (que deixou passar a Falha 1), navegação antes de `navegacao.js` carregar, `reload` dentro da Obra, rotação no meio da Passagem, 3G com toque cedo, `import()` abortado/retry, movimento reduzido integrado, nem `pde`/`setac2`/`clipes` no `item-a`; `anexarConsole` ignora `console.warn`.

### 4. Tabela das reprovações dos gates antigos (`parte-2.md` + auditoria do código dos gates)

| Gate | Caso reprovado | Classificação | Causa real e ação |
|---|---|---|---|
| **Q4** (`8/14`) | `checkBuildConsole` (6 avisos `X4000`) | **Q24 antiga** | Herdado de `04dde46`; em conserto na branch Q24. |
| **Q4** | `chegadaIdenticaEPuloToque` (`diffFim 0,495% / 0,086%`) | **Gate velho** | Compara contra `0981091` pré-header transparente (Q23r2) e Q24. Atualizar referência para pós-Q24. |
| **Q4** | `bytesHomeAte12KbGz` & `bytesHomeFolga1KbGz` (`+25.258 B > 12.288 B`) | **Orçamento** + **Gate velho** | Gate usa teto isolado da Q4 (`12 KB`) sobre build com Q24+Q5+Q4 (e mesmo somando Q4+Q5 `20 KB`, estoura pelo peso extra da Q24). |
| **Q4** | `acessibilidade` (`ordemTab` / `foco`) | **Gate velho** + **Divergência de ordem** | `q4-rodada.mjs:2043,2068` busca `dataset.obraBotao` (Q5 trocou para `<a data-obra-link>`) e espera ordem `COMPOSICAO_C` (`tracefarm, clipes, pde, setac2`), enquanto a lista Q5 usa `OBRAS_LANCAMENTO` (`tracefarm, pde, setac2, clipes`). |
| **Q4** | `correcoesCriticoR2` (`c3`, `c4`) | **Gate velho** | `q4-rodada.mjs:506,555,567` busca `[data-obra-botao]`; o código real (`teclado.ts:37`) já funciona com `li[data-obra-id] a` (provado pelo próprio JSON e pelo nosso `TECLADO_COMPLETO`). Atualizar seletores. |
| **Q4** | `correcoesCriticoR2` (`c5`: `modo-quarto 48.101 >= 43.630 B`) | **Orçamento** + **Q24 antiga** | `+3.153 B` da Q24 (`04dde46`) + `+1.318 B` de Q4/ligação; teto `43.630 B` (Q3 R1) precisa revisão após enxugamento da Q24. |
| **Q5** (`6/11`) | `checkBuildBytes` (`total +8.403 B > 8.192 B`) + omissão de `rotas.js` | **Orçamento** | **`q5-rodada.mjs:311-343` deixou de somar `rotas.Csx0MIPw.js` (`7.315 B` gz)** e `navegacao.*.js` (`9.540 B` gz). O home crítico real já é **`50.888 B`** (`+9.094 B` > `+8.192 B`, **+902 B acima do teto**). Corrigir medidor e usar orçamento cumulativo da Fase 3. |
| **Q5** | `vinteIdasEVoltas` desktop (`ida-1` frio `166,4 ms`, med `8,3 ms`, p95 `8,4 ms`) | **Gate velho** (artefato Chrome frio) | Shader D3D11 único no `BrowserRasterWorker` do Chrome no 1º título `>26` chars (`CrRendererMain <= 27,1 ms`). Não é defeito da página; gate deve separar 1º processo frio do custo do renderer. |
| **Q5** | `canvasDepoisDaVolta` (`diff 0,31–1,34%`) | **Gate velho** | Comportamento intencional da junção: Q5 devolve foco a `a[data-obra-link]` e Q4 acende destaque `+0,34` na Vitrine focada (`vitrines/index.ts:328`), ausente em `refAntes` sem foco. Atualizar referência do gate com foco neutro. |
| **Q5** | `headerPassagemSemSalto.antesReprovou` (`mutou: false`) | **Gate velho** | `q5-rodada.mjs:1801` intercepta `Base*.js`, mas o roteador foi extraído pelo Vite para `rotas.*.js`. |
| **Q5** | `sabotagens` (`sab1`, `sab3`, `sab4` `mutou: false`) | **Gate velho** | `q5-rodada.mjs:1889,1961,1990` interceptam `Base*.js` em vez de `rotas.*.js`. |
| **Q23** | `checkBuildConsole` (`X4000`) | **Q24 antiga** | Herdado de `04dde46`; em conserto na branch Q24. |
| **Q23** | Gate 1 `cpu4x` (`91,5 ms` desk / `99,9 ms` mob em `2,55–4,40 s`) | **Defeito (regressão Q4)** | A home aprovada (`04dde46`/`cc5cf6f`) **não tinha** esse pico (`16,8 / 33,3 ms`, `0/5 > 50 ms`). `modo-quarto.ts:364` dispara `iniciarNav()` em `notificarConclusao()` (`t = 4,34 s`), rodando `poseCache` síncrono das 4 Vitrines dentro da janela do Gate 1. Adiar `poseCache`/`iniciarNav` para `>100 ms` após `headerLogoPronta`. |
| **Q23** | Gate 5 `exceções 13/14` e timeout `900 s` no Gate 6 | **Gate pesado / não isolado** | Gate 6 excedeu `900 s` e subcaso faltante de Gate 5 já vinha de `04dde46` segundo `parte-2.md` (não re-executado nesta sessão). |
| **Q3** (`10/12`) | `checkBuildConsole` (`X4000`) | **Q24 antiga** | Em conserto na branch Q24. |
| **Q3** | `telemetriaSobDemanda` (`modo-quarto 43.630 → 48.101 B`) | **Orçamento** + **Q24 antiga** | Telemetria continua separada (`11.071 B` lazy); `+3.153 B` veio da Q24 e `+1.318 B` da integração Q4. |

### 5. Orçamento de bytes (`dist/` gzip nível 9) e gancho `sinalizarMovimento`
Medição direta sobre `dist/` gerado em `571fbec`:
- **Home crítico real:** `index.html` (`5.982 B` gz / `15.284` raw) + `Base.css` (`5.356` / `22.531`) + `Base.js` (`64` / `44`) + `rotas.js` (`7.315` / `19.844`) + `Splash.js` (`32.171` / `84.998`) = **`50.888 B` gz** (`142.701 B` raw; delta **`+9.094 B` gz** vs `41.794 B` em `0981091`). *(Obs.: `parte-2.md` §5 grafou `122.701 B` raw por omitir `19.844 B` de `rotas.js` na soma raw).*
- **Home total 3D real:** crítico (`50.888`) + `animacao.js` (`4.298` / `12.453`) + `pecas.js` (`169.764` / `652.349`) + `modo-quarto.js` (`48.101` / `149.906`) + `navegacao.js` (`9.540` / `22.073`) = **`282.591 B` gz** (`979.482 B` raw; delta **`+25.258 B` gz** vs `257.333 B` em `0981091`).
- **Modo-quarto:** `48.101 B` gz (`+4.471 B` vs `43.630 B` da Q3 R1). Telemetria lazy fora da home normal: `8.246 + 2.825 = 11.071 B` gz.
- **Obra crítica (`/obras/tracefarm/`):** `17.248 B` gz (`0 B` de Three.js). **404 crítica:** `17.015 B` gz.
- **O que sobra para Q6 (`6 KB`), Q7 (`6 KB`) e Qualidade (`2 KB`) = `14 KB` (`14.336 B`):**
  - Teto somado Fase 3 (`Q5 8 + Q4 12 + Q6 6 + Q7 6 + Qualidade 2 = 34 KB = 34.816 B` sobre `257.333 B`): **`292.149 B`**.
  - Saldo hoje: **`9.558 B` (`9,33 KB`)** — **faltam `4.778 B` (`4,67 KB`)**. Só fecha quando a Q24 devolver os `~3–5 KB` extras de `04dde46` (chegando a `~12,5–14,5 KB` livres), e o **home crítico** (`+9.094 B`) já está sem folga para Q6 (`Header`/`MenuObras`/`FraseInicial`) e Q7 (`RelogioSol`).
- **Gancho `quarto.sinalizarMovimento(true/false)` sem mexer em câmera:** **sim, existe encaixe limpo** em [navegacao/index.ts](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/index.ts) (e hoje `sinalizarMovimento` ainda não existe em `src/`). Basta manter um booleano `movAtivo` com `setMov(on)` chamando `quarto.sinalizarMovimento?.(on)`: ligar (`true`) em `agendar()` (`:194`), `viajar()` (`:290`), `gestos` drag (`:436`), `enquadrarMovel()` (`:382`) e `rodarFade()` (`:276`); desligar (`false`) ao assentar em `tick()` (`:218-230` ao fim de `curva`, antes/no lugar do desenho extra de `assentar()` para que a Qualidade pinte o 1 quadro cheio, e em `!mov && !arrast` nas linhas `:242-261`), ao fim de `rodarFade()` (`:284`) e em `desligarTodos()` (`:562`), `onVis` (`:531`) e `destruir()` (`:619`), sem tocar em `camera.ts`.

---

## Fase 2 — Gate `integra-rodada.mjs` e condução direta no navegador

- **Gate `tools/gauntlet/integra-rodada.mjs` (1 execução em build de produção, porta `4431`):** **PASS (`6/6`: `a`–`f`, `consoleLimpo: true`, 0 erros)**.
- **Condução própria (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`, `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`):**
  - Chegada pelo splash + navegação antes de `navegacao.js` carregar e durante `entregarParaQuarto` (`01_splash_navegar_cedo`): **PASS**.
  - Aproximar, entrar, voltar 1×, 2× e 3× em **todas as 4 Obras** nos 3 tamanhos (`02_quatro_obras_3_tamanhos`): **PASS** (`distAprox = 0`, `distQuarto = 0`).
  - Passagem quadro a quadro (`03` e `04`) + toques durante ida e volta + cancelamentos cedo (60 ms) e tarde (330–340 ms) + reload aproximado e dentro da Obra: **PASS** (0 quadro branco no Quarto, 0 salto de logo, 0 estado misto, barra móvel e botão Voltar esmaecem sincronizados com o header).
  - **Mistura Browser Back + Esc + botão da tela (`ESC_DURANTE_PASSAGEM`):** **FAIL** quando `Escape` é pressionado novamente dentro dos `240 ms` iniciais da Passagem de volta em `/obras/<slug>/` — pula direto para `quarto` livre (`hist: { nivel: 'quarto', obra: null }, nav.nivel: 'quarto'`).
  - Link direto imediato antes do preload ocioso (`04`), rotação no meio da Passagem ida e volta (`390×844 → 844×390`), rede 3G com toque cedo (`5A-3G`): **PASS**.
  - Import da navegação abortado + retry (`5B`): **PASS** após a chegada concluir; se o usuário clicar para pular a chegada enquanto falho, precisa de um 2º clique após o fim do pulo (`5B-skip`).
  - Movimento reduzido (`redState`), teclado até a última Obra (`clipes` no DOM) + Tab até `[data-nav-voltar]` + leitor (`aria-live`, foco visível `2px solid`) (`TECLADO_COMPLETO` + `REDUZIDO_E_TAB_VOLTAR`): **PASS**.
  - 20 voltas sob CPU 4× repetidas 2× (`07_vinte_voltas_tempos`): **custo estável de página `med 8,3 ms` / `p95 8,4 ms`** (`run1: max 41,6 ms, >50=0`; `run2: max 158,0 ms, >50=2` — máximo varia com jitter da máquina, portanto só mediana/p95 são estáveis; `contextoId: 1`, `perdasContexto: 0`, `43/7/17`).

---

## Até 4 falhas encontradas (mais grave primeiro)

1. **[CRÍTICA — Produto] `Escape` durante a Passagem de volta pula o nível aproximado (`src/scripts/rotas/roteador.ts:713-720`):**
   - **Evidência:** o ouvinte `keydown` de `Escape` no roteador checa `ehRotaQuarto(caminhoAtual)`, mas `caminhoAtual` só muda após `promessaTroca` (`~240 ms`). Pressionar `Escape` 2× rápido em `/obras/clipes/` (20 ms de intervalo em `ESC_DURANTE_PASSAGEM`) dispara `voltarUmNivel()` duas vezes sobre `navigation.back()` e desce direto para `quarto` livre (`hist: { nivel: 'quarto', obra: null }, nav.nivel: 'quarto'`), violando "voltar desce um nível por vez".
   - **O que mudar:** bloquear `voltarUmNivel()` / `Escape` quando `navegacaoEmCurso || document.documentElement.dataset.wrPassagem === '1'`.

2. **[ALTA — Desempenho / Gate `q23`] `iniciarNav()` + `poseCache` síncrono em `4,34 s` causa pico de `91,5 / 99,9 ms` sob CPU 4× (`src/scripts/quarto/modo-quarto.ts:364`, `navegacao/index.ts:581`):**
   - **Evidência:** a home aprovada (`04dde46`/`cc5cf6f`) fechava `q23` Gate 1 em `16,8 ms` desk / `33,3 ms` mob (`0/5 > 50 ms`). Após o merge da Q4, `notificarConclusao()` roda `iniciarNav()` + `poseCache` das 4 Vitrines aos `4,34 s` dentro da janela `2,50–4,40 s`.
   - **O que mudar:** adiar o pré-cálculo de `poseCache` das 4 Vitrines (ou `iniciarNav()` quando não houver gesto pendente em `ptsPre`/`pendente`) para `> 100 ms` após `headerLogoPronta === '1'`.

3. **[MÉDIA — Orçamento / Medidor e Ordem de Foco] Estouro oculto de `+902 B` no crítico (`q5-rodada.mjs` ignora `rotas.js`), déficit na Fase 3 e divergência Tab vs Setas (`src/data/obras.ts` vs `composicao.ts`):**
   - **Evidência:** o home crítico real mede **`50.888 B` gz** (`+9.094 B > 8.192 B`) por causa de `rotas.Csx0MIPw.js` (`7.315 B`) omitido em `q5-rodada.mjs:311-343`; no total 3D (`282.591 B`), sobram só `9,33 KB` para `14 KB` de Q6+Q7+Qualidade enquanto a Q24 não enxugar; e `Tab` percorre `tracefarm → pde → setac2 → clipes`, enquanto `ArrowRight` percorre `tracefarm → clipes → pde → setac2`.
   - **O que mudar:** corrigir `medirBytesDist()` em `q5-rodada.mjs` para seguir imports JS, fechar o enxugamento da Q24 antes de Q6/Q7/Qualidade e definir explicitamente se `Tab` e setas devem compartilhar a mesma ordem.

4. **[MÉDIA — Gate `integra-rodada.mjs` e borda de retry] Sonda `null` em `1440×900`, `abaOculta` em pausa e clique de pulo com import falho (`tools/gauntlet/integra-rodada.mjs:295,354,888,1175`, `modo-quarto.ts:346`):**
   - **Evidência:** em `integra-rodada.mjs`, `item-a 1440×900` roda sem `?gate`, deixando `pose` como `null` e `distPose = 0` sem checar câmera; `c8` testa `visibilitychange` falso na Exposição já pausada; `item-e` ignora `[data-nav-barra-movel]`. No produto, se `navegacao.js` falhou na descida e o usuário clicar para pular a chegada, `iniciarNav()` não retenta no pulo (`DIAG 5B-skip` exigiu 2º clique).
   - **O que mudar:** validar pose via `__wrNavegacao` (ou evento/telemetria) em `1440×900`, testar `visibilitychange` no Quarto ativo e amostrar `[data-nav-barra-movel]` em `item-e`; opcionalmente retentar `carregarNav()` quando o usuário pular a chegada após falha prévia.

---

## 4 capturas boas para o dono
Salvas e inspecionadas em tamanho cheio em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-critica/`:
1. `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-critica/01-quarto-aproximado-1440x900.png`
2. `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-critica/02-quarto-aproximado-390x844.png`
3. `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-critica/03-quarto-aproximado-844x390.png`
4. `C:/Users/Windows 11/Documents/WhiteRoom/ideias/integra-critica/04-exposicao-tracefarm-1440x900.png`

## O que ficou sem conferir
- Aparelhos móveis reais (**iPhone 13 / Safari WebKit** e **Redmi Note 9S / Android**), em especial o fallback de retry `#r${n}` quando a mensagem de erro do WebKit não expõe a URL e a navegação real sem Navigation API.
- Evento `visibilitychange` nativo do SO (Chromium headless não transita para `hidden` real).
- Re-execução completa ponta a ponta dos 4 gates legados (`q4`, `q5`, `q23`, `q3`) nesta sessão (validados por inspeção de código, `parte-2.md`, medição real de `dist/` e reprodução focada das falhas-chave; sem confirmar qual dos 14 subcasos de Gate 5 da `q23` deu `13/14`).
- Leitor de tela real com áudio (NVDA / VoiceOver); conferido programaticamente via DOM, foco, foco visível e regiões `aria-live`.
