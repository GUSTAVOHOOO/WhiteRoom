# Plano de implementação — Melhorias de arquitetura do WhiteRoom

Base de referência: commit `12c2099` (integração Parte 6, entrando na `main`), relatório [`arquitetura-whiteroom-r1.html`](file:///C:/Users/Windows%2011/.orca/bots/orquestrador/relatorios/arquitetura-whiteroom-r1.html), vocabulário de domínio em [`GLOSSARY.md`](../GLOSSARY.md), vocabulário de design em `codebase-design` (**module**, **interface**, **implementation**, **depth**, **seam**, **adapter**, **leverage**, **locality**, **deletion test**) e decisões estruturais em [`docs/adr/0003`](adr/0003-um-canvas-vivo-com-texto-em-html-e-url-por-obra.md) e [`docs/adr/0004`](adr/0004-roteador-proprio-em-vez-do-clientrouter.md).

---

## 1. Objetivo

Implementar os **6 candidatos aprovados** na revisão de arquitetura como uma **refatoração pura**, preservando 100% do comportamento visível para o visitante (mesmos quadros, mesma chegada, mesma navegação, mesma Passagem e mesmos bytes `gzip -9` ou menos):

1. **C1 (Strong — prioridade máxima):** unificar o **seam** das Obras (`RegistroObras`) e fechar a posse exclusiva do `Palco` 3D sobre o contexto WebGL (DPR, viewport, scissor, visibilidade), deixando o **seam** pronto para a futura nova Exposição/Passagem da TraceFarm e para PDE, SETAC² e Clipes.
2. **C2 (Strong):** fundir o ciclo de vida do Quarto num **deep module** (`CicloQuarto`), eliminando `palco-ciclo.ts` (**deletion test**), `Set<ControlavelQuarto>` e os ganchos globais em `window.__wrEncerrar*`.
3. **C3 (Strong):** isolar a máquina de transições e histórico num **module** puro (`TransicoesRota`) atrás de um **seam** substituível (`AdaptadorHistorico`: Navigation API, carga clássica e fake em memória), unificando `roteador.ts` e `navegacao/historico.ts` sob um único dono de `/`.
4. **C4 (Strong):** substituir a "minificação manual" (tuplas posicionais em `qualidade.ts`, `quarto.ts`, `navegacao/*` e transformação regex em `node_modules/three/.../LineMaterial.js`) por **interfaces** nomeadas, remoção de duplicação real (`armarPre`) e política explícita de build/bytes.
5. **C5 (Worth exploring — estratégico para `galeria-navbar`):** centralizar medidas seguras da tela, área útil, estado do Menu de Obras, prioridade de `Esc` e opacidade na Passagem num **deep module** `ChromeQuarto`.
6. **C6 (Worth exploring):** extrair a coreografia de pré-aquecimento de GPU (`PreaquecimentoGpu`) para fora de `quarto.ts`.

---

## 2. Fora do escopo

- **Nenhuma mudança visual, funcional ou de copy:** para quem usa o site, quadros, curvas de câmera, tempos de chegada, Passagem, Exposição e acessibilidade permanecem idênticos.
- **Nenhum redesenho da Exposição ou da Passagem da TraceFarm:** ambas serão refeitas depois; C1 apenas isola o código atual atrás do **seam** de **adapter** de Obra e do empréstimo seguro do `Palco`, para que a versão nova substitua o **adapter** sem tocar no núcleo.
- **Nenhuma implementação de novas Obras ou fases pendentes:** PDE, SETAC², Clipes, Q7 (hora do dia), Q8 (versão simples), idioma `/en/` e trabalho funcional da `galeria-navbar` ficam fora desta trilha.
- **Nenhum afrouxamento de testes, tolerâncias ou tetos:** nenhum gate em `tools/gauntlet/` nem os 126 testes de `tools/low-poly/test/` podem ter critérios relaxados. Mudanças de orçamento de bytes ou aposentadoria de sondas exigem decisão explícita do dono (Seção 6).
- **Miolo geométrico e shaders puros:** `vitrines/mini-mundos/tracefarm/pecas/*`, `quarto/materiais.ts` e `splash/cena/linhas/*` permanecem intactos (exceto `quarto/linhas.ts` somente se o dono escolher a Opção B da Decisão D2).

---

## 3. Regras de execução e orçamento de bytes

- **Tamanho de etapa:** cada etapa toca poucos arquivos (2 a 6), fecha **um seam por vez**, cabe num worker novo em **< 1 hora** e **<= 45% de contexto** (teto rígido 50%).
- **Prova mínima de toda etapa:** `npm run check` + `npm run build` + auditoria `gzip -9` do `dist/` (sem regressão de orçamento) + testes Node rápidos do **seam** criado + gates de `tools/gauntlet/` que cobrem a área alterada.
- **Linha de base de bytes (`gzip -9`, commit `3417b02`, [`parte-6.md`](gauntlet/integra/parte-6.md) §8):**
  - Home crítico direto: **`43.520 B`** (teto `45.150 B`, folga `+1.630 B`).
  - Total 3D Fase 3 (Base): **`278.932 B`** (teto `292.149 B`, folga bruta `+13.217 B`).
  - Reservas comprometidas (Q7 `5.939 B` + Q8 `2.048 B` + Navbar `4.077 B`): **`12.064 B`**.
  - **Folga líquida real hoje:** **`+1.153 B`**.
  - Exposição/Passagem TraceFarm no pacote do Quarto: **`0 B`** (invariante obrigatório).
- **Estimativa de custo em bytes `gzip -9` do Candidato 4 e plano para caber:**

| Peça | Impacto estimado `gzip -9` | Onde atua |
|---|---:|---|
| Remover duplicação `armarPre` (E4.2) | **`−150` a `−350 B`** | `modo-quarto.*.js` |
| Apagar `palco-ciclo.ts` + globais `window` (C2) e deduplicar `obterControlesNavVisiveis`/fade (C5) | **`−250` a `−450 B`** | `rotas.*.js` + `modo-quarto.*.js` |
| Nomear `ControladorQualidade` (E2.3) | **`+60` a `+120 B`** | `pecas.*.js` / `modo-quarto.*.js` |
| Nomear `ParametrosNavegacaoQuarto` + `PrimitivasThreeNavegacao` (E5.2) | **`+90` a `+180 B`** | `modo-quarto.*.js` + `navegacao.*.js` |
| Nomear `EstadoInternoNav`, `AreaUtilQuarto`, `PreCargaNav`, `_t`, `SnapshotTelemetriaNav` (E6.1) | **`+180` a `+350 B`** | `navegacao.*.js` (`Snapshot` isolado em `telemetria` sob demanda = `0 B` crítico) |
| Parar de transformar/minificar GLSL de `node_modules/.../LineMaterial.js` (E4.3, D2-A) | **`+350` a `+700 B`** | `pecas.*.js` |
| **Saldo líquido sem mangle no build (com D2-A)** | **`+280` a `+550 B`** *(pior caso `+800 B`)* | Cabe na folga de `+1.153 B`, mas reduz margem operacional |
| **Com mangle controlado de propriedades internas no build (D1-A/C)** | **`−400` a `−900 B`** *(saldo final negativo)* | Recupera folga inclusive para `galeria-navbar` |

> Por que a ordem das ondas ajuda o orçamento: **E2.2 (C5)**, **E4.1 (C2)** e **E4.2 (`armarPre`)** entram **antes** de **E5.2** e **E6.1**, acumulando economias reais no bundle antes de trocar as tuplas maiores por nomes claros.

---

## 4. Ondas e etapas (7 ondas · 15 etapas)

### Mapa de paralelismo e caminho crítico

```mermaid
flowchart LR
  subgraph O1["Onda 1 (3 em paralelo)"]
    E11["E1.1 Palco emprestar"]
    E12["E1.2 RegistroObras"]
    E13["E1.3 PreaquecimentoGpu"]
  end
  subgraph O2["Onda 2 (3 em paralelo)"]
    E21["E2.1 Vitrines detalhe"]
    E22["E2.2 ChromeQuarto layout/fade"]
    E23["E2.3 Qualidade nomeada"]
  end
  subgraph O3["Onda 3 (2 em paralelo)"]
    E31["E3.1 CicloQuarto estados"]
    E32["E3.2 ChromeQuarto menu/Esc"]
  end
  subgraph O4["Onda 4 (3 em paralelo)"]
    E41["E4.1 Apagar palco-ciclo"]
    E42["E4.2 Unificar armarPre"]
    E43["E4.3 LineMaterial build"]
  end
  subgraph O5["Onda 5 (2 em paralelo)"]
    E51["E5.1 TransicoesRota"]
    E52["E5.2 Params Nav nomeados"]
  end
  subgraph O6["Onda 6"]
    E61["E6.1 Estado Nav nomeado"]
  end
  subgraph O7["Onda 7"]
    E71["E7.1 Unificar historico.ts"]
  end

  E11 --> E22
  E11 --> E23
  E12 --> E21
  E12 --> E22
  E13 --> E31
  E21 --> E31
  E22 --> E32
  E22 --> E41
  E31 --> E41
  E31 --> E42
  E32 --> E42
  E41 --> E51
  E42 --> E52
  E52 --> E61
  E51 --> E71
  E61 --> E71
```

---

### Onda 1 — Fundações independentes (3 etapas em paralelo, 0 disputa de arquivos)

#### E1.1 — Empréstimo seguro do Palco 3D
- **Candidato:** C1 (1/3)
- **Arquivos:** `src/scripts/palco/tipos.ts`, `src/scripts/palco/palco.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`, `src/scripts/tracefarm-produto/passaporte-3d.ts`
- **O que muda:** adiciona ao **deep module** `Palco` uma **interface** fechada de empréstimo de renderização (ex.: `emprestarRenderizacao(opcoes)` que pausa o laço do Quarto, devolve um manipulador com `definirResolucao(w, h, dpr)`, `renderizar(cena, camera)` e `restaurar()` idempotente que devolve DPR alvo, viewport, scissor, `autoClear` e visibilidade ao estado do `Palco` mesmo em cancelamento ou perda de contexto WebGL). Em `passagem-tracefarm.ts` e `passaporte-3d.ts`, substitui as mutações cruas em `palco.renderer.setPixelRatio/setSize/setViewport/setScissor` por esse **seam**, sem alterar a coreografia visual nem redesenhar a Passagem/Exposição.
- **Dependências:** Nenhuma. *(Paralela a E1.2 e E1.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo --sem-build`; `node tools/gauntlet/qualidade-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9` sem regressão.
- **Risco:** Médio — mexe em DPR/viewport/contexto WebGL de celular (causa histórica de `3417b02`). Mitigado mantendo a restauração idempotente dentro do próprio `Palco`.
- **Modelo sugerido:** `neon`

#### E1.2 — Registro de Obras para rotas, Passagem e Exposição
- **Candidato:** C1 (2/3)
- **Arquivos:** `src/scripts/obras/tipos.ts` *(novo)*, `src/scripts/obras/registro.ts` *(novo)*, `src/scripts/obras/adapters/tracefarm.ts` *(novo)*, `src/scripts/rotas/passagem.ts`, `src/scripts/rotas/ciclo-pagina.ts`, `src/pages/obras/[slug].astro`, `tools/test/obras-registro.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** cria o **deep module** `RegistroObras` com **seam** único para **adapters** de Obra (`id`, `stylesheetHref?`, `classesHtmlExposicao?`, `carregarExposicao?`, `carregarPassagem?`, `gerenciaPalcoNaPassagem?`). Move toda a ramificação nominal da TraceFarm (`provedorComTraceFarm`, `tf-exposicao-ativa`, `tf-scroll-ativo`, `ehTraceFarm`, link do CSS da Exposição) para o **adapter** `tracefarm.ts` e dados de registro. Mantém imports dinâmicos (`0 B` de código da Exposição/Passagem TraceFarm no pacote do Quarto). Deixa o **seam** pronto para substituir o **adapter** da TraceFarm quando a nova Exposição/Passagem for feita e para plugar PDE, SETAC² e Clipes sem editar rotas. Inclui teste unitário com **adapter** fake em memória.
- **Dependências:** Nenhuma. *(Paralela a E1.1 e E1.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/obras-registro.test.mjs`; `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo --sem-build`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9` confirmando `0 B` da Exposição no chunk do Quarto.
- **Risco:** Baixo — preservação de chunk splitting dinâmico do Vite é verificável imediatamente no `dist/`.
- **Modelo sugerido:** `neon`

#### E1.3 — Extrair `PreaquecimentoGpu` de `quarto.ts`
- **Candidato:** C6 (única)
- **Arquivos:** `src/scripts/quarto/preaquecimento-gpu.ts` *(novo)*, `src/scripts/quarto/quarto.ts`, `tools/test/preaquecimento-gpu.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** extrai de `quarto.ts` toda a coreografia de empréstimo de peças da Splash (`origParents`, `origMateriais`), compilação fatiada em rAF (`compileAsync`), pré-upload `1×1` com `setScissorTest`/`setScissor`, descarte atrasado (`setTimeout` 2 s) e cancelamento seguro para um **deep module** `PreaquecimentoGpu`, conectado a `quarto.ts` por uma **interface** enxuta (`iniciar`, `cancelar`, `restaurarPecasSplash`, `ativarComPecas`). Reduz drasticamente os ramos `if (modoPreaquecer)` em `quarto.ts`. Adiciona teste unitário validando restauração de scissor, pais/materiais e cancelamento.
- **Dependências:** Nenhuma. *(Paralela a E1.1 e E1.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/preaquecimento-gpu.test.mjs`; `node tools/gauntlet/q24-rodada.mjs`; `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9`.
- **Risco:** Alto — mexe no trecho mais sensível a engasgo de 1ª tela e empréstimo de materiais da Splash (commits `169a3fb`, `7650457`). Mitigado mantendo idêntica a ordem de operações de rAF/scissor e rodando `q24` + `q2`.
- **Modelo sugerido:** `neon`

---

### Onda 2 — Vitrines sob demanda, `ChromeQuarto` (base da Navbar) e `qualidade.ts` (3 etapas em paralelo)

#### E2.1 — Seam de detalhe sob demanda das Vitrines e política de entrada
- **Candidato:** C1 (3/3)
- **Arquivos:** `src/scripts/quarto/vitrines/index.ts`, `src/scripts/quarto/vitrines/mini-mundos/index.ts`, `src/scripts/quarto/modo-quarto.ts`, `src/scripts/quarto/navegacao/index.ts`
- **O que muda:** substitui os 5 métodos específicos da TraceFarm (`carregarDetalheTraceFarm`, `concluirDetalheTraceFarmSeAtivo`, `retomarDetalheTraceFarm`, `aguardarDetalheTraceFarm`, `estadoDetalheTraceFarm`) por uma **interface** genérica de detalhes sob demanda no `ConjuntoVitrinesQuarto` (`carregarDetalheObra(id, opts)`, `concluirDetalhesAtivos()`, `retomarDetalhes()`, `aguardarDetalhe(id)`, `estadoDetalhe(id)`), alimentada por um mapa de loaders por Obra em `mini-mundos/index.ts` (preservando `_astro/detalhado.*.js <= 25 KB gz9`). Em `navegacao/index.ts:526`, troca o teste nominal `alvo === 'tracefarm'` por consulta ao contrato de Obra em `RegistroObras`.
- **Dependências:** E1.2. *(Paralela a E2.2 e E2.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/low-poly/test/*.test.mjs` (126/126); `node tools/gauntlet/q24-rodada.mjs --so-r4`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; confirmar `_astro/detalhado.*.js <= 25 KB gz9` e `0` recompilações de shader pós-troca.
- **Risco:** Médio — timing do dissolve Bayer 4×4 (`0,55 s` / `1,24..1,52 s`) e modo `?quarto` parado/url `?bloco`/`?detalhe` precisam manter comportamento exato.
- **Modelo sugerido:** `neon`

#### E2.2 — `ChromeQuarto`: área útil, recuos seguros e opacidade na Passagem
- **Candidato:** C5 (1/2)
- **Arquivos:** `src/scripts/interface/chrome-quarto.ts` *(novo)*, `src/scripts/quarto/navegacao/interface.ts`, `src/scripts/rotas/passagem.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`, `src/components/NavegacaoQuarto.astro`, `src/styles/global.css`, `tools/test/chrome-quarto.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** cria o **deep module** `ChromeQuarto` como fonte única de verdade para: (1) cálculo de recuos seguros (`visualViewport`, paisagem compacta `h <= 440 && w/h >= 1.75` / `max-height: 500px`, altura real do header e barra móvel), publicando CSS vars + `areaUtil(w, h)` e eliminando os números mágicos repetidos (`+26px`, `+32px`, `65px`, fallback `72px`) entre `global.css`, `NavegacaoQuarto.astro` e `navegacao/interface.ts`; (2) `definirOpacidadeChrome(0..1)` e `limparOpacidadeChrome()`, eliminando a cópia duplicada de `obterControlesNavVisiveis` e fade do header em `passagem.ts` e `passagem-tracefarm.ts`. Já expõe retângulos/zonas reservadas do chrome prontos para consumo pela futura `galeria-navbar`.
- **Dependências:** E1.1 e E1.2. *(Paralela a E2.1 e E2.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/chrome-quarto.test.mjs`; `node tools/gauntlet/q6-rodada.mjs`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9`.
- **Risco:** Médio — CSS de paisagem compacta (`844×390`, `568×320`) e `visualViewport` no iPhone exigem paridade exata de pixel.
- **Modelo sugerido:** `neon`

#### E2.3 — Interface nomeada de `ControladorQualidade`
- **Candidato:** C4 (1/4)
- **Arquivos:** `src/scripts/palco/qualidade.ts`, `src/scripts/palco/palco.ts`, `tools/test/qualidade.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** troca as tuplas posicionais `ControladorQualidade` (7 funções sem nome) e `ResultadoAmostraQualidade` (`[mudouDpr, mudouSombra, dprAlvo]`) por **interfaces** nomeadas e autoexplicativas, mantendo idêntica a máquina de degraus (`cheio` / `movimento-2` / `movimento-1.5` / `sombra-leve`). Registra o delta real em bytes `gzip -9` (estimado `+60` a `+120 B`).
- **Dependências:** E1.1. *(Paralela a E2.1 e E2.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/qualidade.test.mjs`; `node tools/gauntlet/qualidade-rodada.mjs`; medição exata do delta `gzip -9`.
- **Risco:** Baixo — refatoração estritamente tipada e confinada a 2 arquivos em `src/scripts/palco/`.
- **Modelo sugerido:** `hydrogen`

---

### Onda 3 — Ciclo de vida do Quarto (`CicloQuarto`) e Menu/Esc no `ChromeQuarto` (2 etapas em paralelo)

#### E3.1 — Criar `CicloQuarto` (máquina de estados) e remover globais `window.__wrEncerrar*`
- **Candidato:** C2 (1/2)
- **Arquivos:** `src/scripts/quarto/ciclo-quarto.ts` *(novo)*, `src/scripts/quarto/modo-quarto.ts`, `src/scripts/splash/controlador.ts`, `src/scripts/rotas/palco-ciclo.ts` *(shim temporário de delegação)*, `tools/test/ciclo-quarto.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** cria o **deep module** `CicloQuarto` dono dos estados explícitos `ocioso → entrada → ativo → pausado`, com **interface** curta (`entrar()`, `abrirParado()`, `prepararOcioso()`, `pausar()`, `retomar()`, `encerrarEntrada()`), absorvendo preload ocioso, limpeza garantida de overlay/header e eliminação dos ganchos globais `window.__wrEncerrarEntradaQuarto` e `window.__wrEncerrarSplashPorNavegacao`. `modo-quarto.ts` e `splash/controlador.ts` passam a falar só com `CicloQuarto`. `palco-ciclo.ts` fica provisoriamente como repasse fino para não disputar `roteador.ts` nesta etapa. Inclui teste unitário da corrida "navegar durante a chegada" (bug `98d6611`).
- **Dependências:** E1.3 e E2.1. *(Paralela a E3.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/ciclo-quarto.test.mjs`; `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/q24-rodada.mjs --so-r4`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9`.
- **Risco:** Alto — `modo-quarto.ts` é o arquivo #1 em churn (27 commits) e coordena a chegada crítica Splash → Quarto. Mitigado pelo isolamento de `PreaquecimentoGpu` (E1.3) e remoção de TraceFarm (E2.1) antes desta etapa.
- **Modelo sugerido:** `neon`

#### E3.2 — Centralizar estado do Menu de Obras e prioridade de `Esc` em `ChromeQuarto`
- **Candidato:** C5 (2/2)
- **Arquivos:** `src/scripts/interface/chrome-quarto.ts`, `src/scripts/interface/navbar.ts`, `src/scripts/quarto/navegacao/teclado.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `tools/test/chrome-quarto.test.mjs`
- **O que muda:** move para `ChromeQuarto` o estado explícito `estaMenuAberto()` / `definirMenuAberto()` e o despacho ordenado de `Esc` (Menu de Obras antes da Vitrine aproximada), eliminando `ev.stopImmediatePropagation()` em `navbar.ts` e as queries `document.querySelector('[data-menu-obras][open]')` repetidas em `teclado.ts` e `gestos.ts`.
- **Dependências:** E2.2. *(Paralela a E3.1.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/chrome-quarto.test.mjs`; `node tools/gauntlet/q6-rodada.mjs`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`.
- **Risco:** Baixo — 4 arquivos pequenos com comportamento determinístico coberto por teste unitário + `q6` + `integra`.
- **Modelo sugerido:** `hydrogen`

---

### Onda 4 — Deletion test de `palco-ciclo.ts`, deduplicação de gestos e `LineMaterial` (3 etapas em paralelo)

#### E4.1 — Apagar `palco-ciclo.ts` e `Set<ControlavelQuarto>` (deletion test)
- **Candidato:** C2 (2/2)
- **Arquivos:** `src/scripts/rotas/palco-ciclo.ts` *(removido)*, `src/scripts/rotas/roteador.ts`, `src/scripts/rotas/splash-estado.ts`, `src/scripts/rotas/tipos.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`
- **O que muda:** executa o **deletion test** em `palco-ciclo.ts` (**module** *shallow*), apagando o arquivo e o `Set<ControlavelQuarto>`, reconectando `roteador.ts`, `splash-estado.ts` e `passagem-tracefarm.ts` diretamente à **interface** curta de `CicloQuarto`. Mantém o import dinâmico de `modo-quarto` na rota de Obra para preservar `0 B` de Three.js em link direto para Obra (`q5-rodada.mjs`).
- **Dependências:** E3.1 e E2.2. *(Paralela a E4.2 e E4.3.)*
- **Prova de pronto:** `npm run check && npm run build`; confirmar que `palco-ciclo.ts` foi removido e que link direto para `/obras/*` segue sem Three.js no crítico; `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9` (esperada economia líquida).
- **Risco:** Baixo — troca mecânica de chamadores, vigiando apenas para não importar `modo-quarto` estaticamente a partir de `rotas/`.
- **Modelo sugerido:** `hydrogen`

#### E4.2 — Eliminar duplicação `armarPre` (pré-captura de gestos unificada)
- **Candidato:** C4 (2/4)
- **Arquivos:** `src/scripts/quarto/modo-quarto.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `src/scripts/quarto/navegacao/tipos.ts`, `src/scripts/quarto/navegacao/index.ts`
- **O que muda:** remove o parser duplicado de toque/pinça/roda/teclado em `armarPre` dentro de `modo-quarto.ts`, substituindo-o por um capturador mínimo de eventos pendentes entregue a `gestos.ts` (que interpreta tudo em um único lugar — **locality**). Recupera ~`150–350 B gz9` em `modo-quarto.*.js` antes das etapas de nomes claros.
- **Dependências:** E3.1 e E3.2. *(Paralela a E4.1 e E4.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; confirmar economia `gzip -9` em `modo-quarto.*.js`.
- **Risco:** Médio — gestos disparados nos primeiros milissegundos após a chegada (enquanto `navegacao.*.js` termina de carregar) precisam continuar funcionando sem clique fantasma nem pinça travada.
- **Modelo sugerido:** `neon`

#### E4.3 — Remover remendo regex em `node_modules/three/.../LineMaterial.js` no build
- **Candidato:** C4 (3/4)
- **Arquivos:** `astro.config.mjs` *(e `src/scripts/quarto/linhas.ts` apenas se o dono escolher Opção B na Decisão D2)*
- **O que muda:** executa a escolha do dono na **Decisão D2**:
  - *Opção A (recomendada):* mantém `pluginMinificarGlsl()` apenas para arquivos de `src/` e para de transformar/modificar `node_modules/three/examples/jsm/lines/LineMaterial.js`, conservando uma verificação **somente leitura** das 5 âncoras `ANCORAS_LINE_MATERIAL` para manter `lineMaterialFailLoud` (Sonda 4 de `q24`) 100% verde.
  - *Opção B:* substitui `LineMaterial` + `onBeforeCompile` em `linhas.ts` por `THREE.ShaderMaterial` próprio (exigindo autorização do dono para aposentar a Sonda 4).
- **Dependências:** Decisão D2 do dono. *(Paralela a E4.1 e E4.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q24-rodada.mjs` (incluindo `lineMaterialFailLoud` na Opção A e `contorno0a1s` em ambas); medição exata do delta `gzip -9` em `pecas.*.js`.
- **Risco:** Baixo (Opção A) / Alto (Opção B — risco visual de contorno em dpr 1/2/3).
- **Modelo sugerido:** `hydrogen` (Opção A) / `neon` (Opção B)

---

### Onda 5 — Máquina de transições do Roteador e interface `Quarto → Navegacao` (2 etapas em paralelo)

#### E5.1 — Extrair `TransicoesRota` (puro) e seam `AdaptadorHistorico` de `roteador.ts`
- **Candidato:** C3 (1/2)
- **Arquivos:** `src/scripts/rotas/transicoes.ts` *(novo)*, `src/scripts/rotas/historico-adapter.ts` *(novo)*, `src/scripts/rotas/roteador.ts`, `tools/test/transicoes-rota.test.mjs` *(novo, se D4 aprovada)*
- **O que muda:** extrai das 862 linhas de `roteador.ts` as ~20 variáveis soltas (`travaPassagem`, `rebatendoParaChave`, `timerAbortoExterno`, cancelamentos, BFCache e regra "1 nível por vez") para o **deep module** puro `TransicoesRota`, colocado atrás do **seam** `AdaptadorHistorico` com **3 adapters**: `NavigationApiAdapter` (produção), `CargaNormalAdapter` (produção sem Navigation API — ADR 0004) e `HistoricoFakeAdapter` (testes rápidos em memória). `roteador.ts` passa a ser o invólucro fino de fetch HTML, troca de `<main>`, foco e anúncios a11y.
- **Dependências:** E4.1. *(Paralela a E5.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/transicoes-rota.test.mjs` (cobrindo cancelamento, rebote, clique duplo, BFCache e modo sem Navigation API em milissegundos); `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9`.
- **Risco:** Alto — `roteador.ts` é o #3 em churn (20 commits) e concentra regras sutis de Safari/iOS/BFCache. Mitigado mantendo 100% do contrato externo de `Roteador` e cobrindo bordas em testes determinísticos + `q5` + `integra`.
- **Modelo sugerido:** `neon`

#### E5.2 — Substituir tuplas `ParametrosNavegacaoQuarto` e `PrimitivasThreeNavegacao` por interface nomeada
- **Candidato:** C4 (4/4 — parte A)
- **Arquivos:** `src/scripts/quarto/quarto.ts`, `src/scripts/quarto/navegacao/poses.ts`, `src/scripts/quarto/navegacao/navegacao.ts`, `src/scripts/quarto/navegacao/index.ts`
- **O que muda:** substitui a tupla posicional `ParametrosNavegacaoQuarto` (`cfg[0..10]`) e `p[9]` (`PrimitivasThreeNavegacao`) por **interfaces** nomeadas com campos legíveis (`bordaMin`, `bordaMax`, `unidadesPorMetro`, `distanciaFoco`, `pitchBase`, `fovPaisagem`, `fovRetrato`, `folga`, `azimute`, `primitivasThree`, `avaliarPoseFinal`), preservando a injeção de primitivas Three (sem duplicar imports de Three no chunk `navegacao.*.js`). Se a medição acumulada de bytes após E4.3 indicar necessidade conforme a **Decisão D1**, aplica aqui a política de build aprovada pelo dono.
- **Dependências:** E4.2 e Decisão D1 do dono. *(Paralela a E5.1.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; conferir que `navegacao.*.js` não puxou Three.js e medir delta `gzip -9` exato.
- **Risco:** Baixo — troca estritamente verificada pelo TypeScript.
- **Modelo sugerido:** `hydrogen`

---

### Onda 6 — Nomes claros internos da Navegação (1 etapa mecânica)

#### E6.1 — Substituir tuplas internas da Navegação (`EstadoInternoNav`, `AreaUtilQuarto`, `_t`, `SnapshotTelemetriaNav`)
- **Candidato:** C4 (4/4 — parte B)
- **Arquivos:** `src/scripts/quarto/navegacao/tipos.ts`, `src/scripts/quarto/navegacao/index.ts`, `src/scripts/quarto/navegacao/interface.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `src/scripts/quarto/navegacao/teclado.ts`, `src/scripts/quarto/navegacao/telemetria.ts`
- **O que muda:** troca os campos de 1 letra de `EstadoInternoNav` (`n, o, e, h, f, v, s, a, c, w, ht`), a tupla de 6 números `AreaUtilQuarto`, `PreCargaNav`, `GestoPendentePreCarga`, a tupla de 7 funções `_t` e o snapshot de 18 índices `SnapshotTelemetriaNav` por **interfaces** nomeadas claras. Mantém `telemetria.ts` isolado em chunk sob demanda (`0 B` no runtime crítico para `SnapshotTelemetriaNav`).
- **Dependências:** E5.2.
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; auditoria `gzip -9` confirmando permanência dentro do orçamento (D1).
- **Risco:** Baixo — mudança mecânica confinada ao subdiretório `src/scripts/quarto/navegacao/`, checada por `astro check`.
- **Modelo sugerido:** `hydrogen`

---

### Onda 7 — Unificação final do histórico e fechamento de regressão (1 etapa)

#### E7.1 — Unificar `navegacao/historico.ts` no seam `AdaptadorHistorico` + auditoria final
- **Candidato:** C3 (2/2)
- **Arquivos:** `src/scripts/quarto/navegacao/historico.ts`, `src/scripts/quarto/navegacao/index.ts`, `src/scripts/rotas/transicoes.ts`, `src/scripts/rotas/caminho.ts`, `tools/test/transicoes-rota.test.mjs`
- **O que muda:** remove o segundo dono de `history.pushState`/`replaceState`/`go(-2)` e o timer `setTimeout(120)` em `navegacao/historico.ts`, conectando os níveis `Quarto ↔ Vitrine` ao mesmo **seam** `AdaptadorHistorico` de `TransicoesRota`. Elimina os desvios mútuos frágeis (`ehEstadoInternoQuarto` / `dataset.wrPassagem` espalhados). Expande `transicoes-rota.test.mjs` para testar a cadeia completa `Exposição → Vitrine → Quarto → sair do site` em memória. Fecha com auditoria completa de `gzip -9` do `dist/` comparada à linha de base `3417b02`.
- **Dependências:** E5.1 e E6.1.
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/test/*.test.mjs`; `node --test tools/low-poly/test/*.test.mjs` (126/126); suíte de regressão completa: `integra-rodada.mjs --sem-build --sem-capturas`, `q5-rodada.mjs`, `q4-rodada.mjs`, `q6-rodada.mjs`, `q24-rodada.mjs --so-r4`, `tracefarm-r4-rodada.mjs --modo=completo --sem-build`, `qualidade-rodada.mjs`; tabela final `gzip -9` sem regressão frente à base `3417b02`.
- **Risco:** Médio — fecha a corrida histórica entre `popstate` da navegação interna e `navigate` do roteador (item A e item C de `integra-rodada.mjs`). Mitigado por rodar sobre `TransicoesRota` já provado (E5.1) e `navegacao/index.ts` já legível (E6.1).
- **Modelo sugerido:** `neon`

---

## 5. Colisões com a branch `galeria-navbar` e ordem que menos dói

### Diagnóstico da branch `GUSTAVOHOOO/galeria-navbar`
A branch `galeria-navbar` partiu de `6a9af92` (antes das Partes 5 e 6 da integração) e hoje está parada em estado **parcial** da Rodada 3 (`docs/gauntlet/navbar/estado.md`), tocando **30 arquivos em `src/`** — não só os 8 arquivos funcionais esperados (`navbar.ts`, `roteador.ts`, `modo-quarto.ts`, `gestos.ts`, `historico.ts`, `logo-header.ts`, `regua-movel.ts`, `global.css`), mas também:
- `Header.astro`, `MenuObras.astro` (removido), `NavegacaoQuarto.astro`, `ponte-quarto.ts` (novo — usando tuplas posicionais `window.__wrPonte` com `a[5]` e `s[0..15]`), `navegacao/{index,interface,poses,teclado,tipos}.ts`, `quarto.ts`, `telemetria.ts`, `rotas/{ciclo-pagina,palco-ciclo,passagem}.ts`;
- **Commit `94894da` (golf fora do escopo):** enxugou 21 arquivos da splash e rotas (`splash/animacao.ts`, `splash/barra.ts`, `splash/cena/cubo.ts`, `splash/controlador.ts`, `roteador.ts`, etc.) unicamente para fazer a navbar caber em `<= +4.096 B`.

### Mapa de colisão arquivo a arquivo

| Arquivo em `galeria-navbar` | Etapas deste plano que colidem | Intensidade da colisão | O que o plano resolve a favor da navbar |
|---|---|---|---|
| `src/styles/global.css` | E2.2 (C5) | **Alta** | Centraliza recuos/paisagem em CSS vars, tirando regras ad hoc de `global.css` |
| `src/components/NavegacaoQuarto.astro` | E2.2 (C5) | **Alta** | Mesmo **seam** de chrome e barra móvel (`regua-movel.ts`) |
| `src/scripts/interface/navbar.ts` | E3.2 (C5) | **Alta** | `ChromeQuarto` entrega `areaUtil()`, zonas proibidas (elimina `proibH` ad hoc) e dono único de `Esc` |
| `src/scripts/interface/regua-movel.ts` *(novo)* | Nenhum direto (consome E2.2) | **Nenhuma** | Consome `ChromeQuarto` e `Quarto` limpos |
| `src/scripts/interface/ponte-quarto.ts` *(novo)* | E2.1 / E5.2 / E6.1 (C1/C4) | **Conceitual** | Evita criar mais uma tupla global `window.__wrPonte` com índices `0..15` |
| `src/scripts/quarto/logo-header.ts` | **Nenhuma etapa** | **Zero** | Livre de conflito |
| `src/scripts/quarto/modo-quarto.ts` | E2.1, E3.1, E4.2 (C1/C2/C4) | **Alta** | `CicloQuarto` limpa os ganchos de ciclo onde a navbar se acoplava |
| `src/scripts/quarto/navegacao/gestos.ts` | E3.2, E4.2, E6.1 (C5/C4) | **Média** | Remove queries DOM de menu aberto e unifica pré-captura |
| `src/scripts/quarto/navegacao/historico.ts` | E7.1 (C3) | **Alta** | Um único dono de histórico em `/` |
| `src/scripts/rotas/roteador.ts` | E4.1, E5.1 (C2/C3) | **Alta** | Retira o golf de `cb8c31d` e isola transições em `TransicoesRota` |
| `src/scripts/rotas/{palco-ciclo,passagem,ciclo-pagina}.ts` | E1.2, E2.2, E4.1 (C1/C5/C2) | **Média** | `palco-ciclo.ts` some; `passagem.ts` usa `ChromeQuarto` |
| `src/scripts/quarto/navegacao/{index,interface,poses,teclado,tipos}.ts` e `quarto.ts` | E1.3, E2.1, E2.2, E3.2, E5.2, E6.1 | **Média/Alta** | Interfaces nomeadas e `ChromeQuarto` eliminam acoplamento por índice |
| 21 arquivos de `splash/*` (golf `94894da`) | E3.1 (`splash/controlador.ts`) | **Descartável** | Não devem ser mergeados; política de bytes (D1) elimina a necessidade desse golf |

### Ordem que menos dói (recomendada)
1. **Concluir primeiro a arquitetura na `main` (Ondas 1 a 7)** — enquanto a `galeria-navbar` permanece parada como referência.
   - **Por quê:** mergear `galeria-navbar` antes traria (a) uma R3 ainda incompleta, (b) 21 arquivos golfados fora do escopo (`94894da`) e (c) uma nova ponte de tuplas manuais (`window.__wrPonte`), que teriam de ser desfeitos logo em seguida por C2, C3, C4 e C5.
2. **Reabrir a `galeria-navbar` a partir da `main` já refatorada**, trazendo apenas o miolo funcional da navbar (`Header.astro`, `navbar.ts`, `regua-movel.ts`, `logo-header.ts`, gate `navbar-rodada.mjs`) e **descartando o commit `94894da`**.
   - A navbar parede pluga diretamente em `ChromeQuarto` (E2.2/E3.2) para área útil, retângulos reservados, `Esc` e opacidade na Passagem, e recebe um **seam** tipado e nomeado da câmera do Quarto (no lugar de `window.__wrPonte` em tuplas).
3. **Ponto alternativo de corte (caso o dono queira destravar a navbar mais cedo):** após o fim da **Onda 3** (`C1`, `C6`, `C5 ChromeQuarto` e `CicloQuarto` já prontos), já existe o módulo de posições que a navbar precisa; porém retomar a navbar ali ainda obrigará um rebase médio sobre `roteador.ts`, `historico.ts` e `navegacao/*` quando as Ondas 4–7 fecharem.

---

## 6. Decisões do dono (pendentes — o plano não decide)

### D1 — Orçamento de bytes `gzip -9` para o Candidato 4
- **Pergunta:** Com a folga líquida atual de **`+1.153 B`** até o teto Fase 3 (`292.149 B`, já reservando Q7 + Q8 + Navbar), como prefere absorver o saldo estimado de `+280` a `+550 B gz9` (até `+800 B` no pior caso) ao desfazer as tuplas manuais e o patch no `LineMaterial.js`?
- **Opções:**
  - **A)** Ativar minificação/mangle controlado de propriedades internas no build (Vite/Terser), mantendo o teto `292.149 B` intacto e recuperando ~`400–900 B gz9` de folga (incluindo para a navbar).
  - **B)** Não usar mangle de propriedades no build; compensar o máximo com deduplicações (C2 + C5 + `armarPre`) e autorizar revisão explícita do teto Fase 3 (separando "crítico 1ª tela <= `45.150 B`" de "total 3D pós-chegada", ex.: `295–300 KB gz9`, mantendo o teto global `<= 1,5 MB`) e alinhamento dos `checkBuildBytes` legados de `q5`/`q6`.
  - **C)** **Híbrido (Recomendação):** manter `292.149 B` sem afrouxar agora; executar primeiro as economias naturais (E2.2, E4.1, E4.2) e medir o `gzip -9` real após E4.3 e E5.2; ativar o mangle controlado de propriedades internas (Opção A) **somente se** a folga líquida cair abaixo de `+800 B`. Assim evitamos complexidade/risco de `mangleProps` se a economia natural pagar a conta, e garantimos zero afrouxamento de teto.

### D2 — Patch do `LineMaterial.js` em `astro.config.mjs` × Sonda 4 de `q24` (`lineMaterialFailLoud`)
- **Pergunta:** `tools/gauntlet/q24-r4-sondas.mjs` (`testarFailLoudLineMaterial`) testa explicitamente se `astro.config.mjs` verifica as 5 âncoras de `node_modules/three/.../LineMaterial.js` e falha o build quando quebram. Qual nível de limpeza prefere em E4.3?
- **Opções:**
  - **A) (Recomendação):** parar de **transformar/alterar** o arquivo `LineMaterial.js` dentro de `node_modules` em `astro.config.mjs` (deixando `pluginMinificarGlsl` só para `src/`), mantendo apenas a checagem **somente leitura** das 5 âncoras no build. Preserva 100% do gate `q24` sem afrouxar nenhuma sonda; custo estimado `+350` a `+700 B gz9` (coberto por D1).
  - **B)** Substituir `LineMaterial` + `onBeforeCompile` em `src/scripts/quarto/linhas.ts` por um `THREE.ShaderMaterial` próprio do WhiteRoom (elimina de vez a dependência de `LineMaterial.js` e tende a economizar bytes, mas exige autorizar a aposentadoria da Sonda 4 `lineMaterialFailLoud` e aumenta o risco visual na renderização de linhas).

### D3 — Sequência com a branch `GUSTAVOHOOO/galeria-navbar`
- **Pergunta:** Quando prefere retomar a `galeria-navbar`?
- **Opções:**
  - **A) (Recomendação):** concluir primeiro as **Ondas 1 a 7** na `main` e depois reaplicar apenas os arquivos funcionais da navbar (`Header.astro`, `navbar.ts`, `regua-movel.ts`, `logo-header.ts`) já em cima de `ChromeQuarto`, `CicloQuarto` e `TransicoesRota`, descartando o commit de golf `94894da` e a ponte em tuplas `ponte-quarto.ts`.
  - **B)** Pausa após a **Onda 3** (com `ChromeQuarto` pronto) para retomar a navbar mais cedo, aceitando um rebase posterior contra `roteador.ts`/`historico.ts`/`navegacao/*`.
  - **C)** Finalizar e mergear `galeria-navbar` antes de iniciar este plano.

### D4 — Suíte rápida de testes unitários Node (`tools/test/*.test.mjs`)
- **Pergunta:** Autoriza criar `tools/test/*.test.mjs` (rodando via `node --test`, fora de `src/`, `0 B` no `dist/`) para testar os novos **seams** (`RegistroObras`, `PreaquecimentoGpu`, `ChromeQuarto`, `Qualidade`, `CicloQuarto`, `TransicoesRota`) em milissegundos?
- **Recomendação:** **Sim** — é onde o **leverage** dos **seams** se paga de imediato, permitindo pegar regressões de corrida, cancelamento, `Esc` e scissor antes de subir o Chrome do gauntlet.

---

## 7. Riscos gerais

1. **Regressão silenciosa de chunk splitting (vazamento para 1ª tela ou rota de Obra):** importar `modo-quarto.ts`, `three` ou módulos de `tracefarm-produto/` estaticamente a partir de `rotas/` ou `obras/registro.ts` quebraria a regra de `0 B` da Exposição no Quarto e `0 B` de Three.js em link direto para Obra. *Mitigação:* toda etapa audita `dist/_astro/` + `gzip -9` antes de fechar.
2. **Ruído de cold-boot D3D11 na Sonda 2 de `q24` e interação `qualidade-rodada.mjs` × morph TraceFarm:** ambos são problemas pré-existentes documentados em [`parte-6.md`](gauntlet/integra/parte-6.md) §10; workers devem distinguir falhas pré-existentes documentadas de novas regressões, sem jamais afrouxar critérios dos gates.
3. **Erosão do orçamento de bytes durante a refatoração:** mexer em 6 frentes com `+1.153 B` de margem exige disciplina estrita de medição `gzip -9` ao fim de **cada etapa**, não só no final — por isso as etapas que economizam bytes (E2.2, E4.1, E4.2) vêm antes das que expandem nomes (E5.2, E6.1).
4. **Risco de acoplamento acidental na espera da nova TraceFarm:** durante E1.1 e E1.2, qualquer melhoria estética ou de fluxo dentro de `passagem-tracefarm.ts` ou `exposicao-scroll.ts` seria retrabalho desperdiçado. *Mitigação:* tocar nesses arquivos exclusivamente para plugar os dois **seams** (`Palco.emprestarRenderizacao` e `RegistroObras`).
5. **Conflito de contexto em arquivos grandes (`quarto.ts` 948 L, `roteador.ts` 862 L, `modo-quarto.ts` 842 L, `vitrines/index.ts` 883 L):** nenhum worker edita dois desses arquivos grandes simultaneamente num mesmo passo sem **seam** fechado; cada onda respeita 1 **seam** por worker para manter contexto `<= 45%`.
6. **Validação final em celulares reais (iPhone 13 e Redmi Note 9S):** conforme [`docs/decisoes-galeria.md`](decisoes-galeria.md), nada é marcado como aprovado em celular sem rodada final nos aparelhos físicos via túnel temporário após a conclusão da trilha (especialmente por causa de E1.1 DPR/WebGL, E2.2 `visualViewport`, E4.2 gestos e E5.1/E7.1 BFCache/histórico).
