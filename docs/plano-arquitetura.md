# Plano de implementação — Melhorias de arquitetura do WhiteRoom (v2)

Base de referência: commit `4417687` (sobre `12c2099`, integração Parte 6; sujeito a rebase prévio na **Onda 0b** sobre a `main` com `galeria-navbar`), relatório [`arquitetura-whiteroom-r1.html`](file:///C:/Users/Windows%2011/.orca/bots/orquestrador/relatorios/arquitetura-whiteroom-r1.html), crítica [`critica-plano-arquitetura.md`](file:///C:/Users/Windows%2011/.orca/bots/orquestrador/ferramentas/whiteroom/critica-plano-arquitetura.md) (`PASS COM AJUSTES`), vocabulário de domínio em [`GLOSSARY.md`](../GLOSSARY.md), vocabulário de design em `codebase-design` (**module**, **interface**, **implementation**, **depth**, **seam**, **adapter**, **leverage**, **locality**, **deletion test**) e decisões estruturais em [`docs/adr/0003`](adr/0003-um-canvas-vivo-com-texto-em-html-e-url-por-obra.md) e [`docs/adr/0004`](adr/0004-roteador-proprio-em-vez-do-clientrouter.md).

---

## 1. Objetivo

Implementar os **6 candidatos aprovados** na revisão de arquitetura como uma **refatoração pura**, preservando 100% do comportamento visível para o visitante (mesmos quadros, mesma chegada, mesma navegação, mesma Passagem e teto de bytes `gzip -9` intacto):

1. **C1 (Strong — prioridade máxima):** unificar o **seam** das Obras (`RegistroObras`) e fechar a posse exclusiva do `Palco` 3D sobre o contexto WebGL (DPR, viewport, scissor, `autoClear`, visibilidade), deixando o **seam** pronto para a futura nova Exposição/Passagem da TraceFarm e para PDE, SETAC² e Clipes.
2. **C2 (Strong):** fundir o ciclo de vida do Quarto num **deep module** (`CicloQuarto`), eliminando `palco-ciclo.ts` (**deletion test**), `Set<ControlavelQuarto>` e os ganchos globais de cancelamento `window.__wrEncerrar*` (preservando os 6 globais de telemetria/head `window.__wrSplash*`).
3. **C3 (Strong):** isolar a máquina de transições e histórico num **module** puro (`TransicoesRota`) atrás de um **seam** substituível (`AdaptadorHistorico`: Navigation API, carga clássica e fake em memória), unificando `roteador.ts` e `navegacao/historico.ts` sob um único dono de `/`.
4. **C4 (Strong):** substituir a "minificação manual" (tuplas posicionais em `qualidade.ts`, `quarto.ts`, `navegacao/*` incluindo `_m` / `AuxiliaresNavegacao`) por **interfaces** nomeadas e remover duplicação real (`armarPre`), mantendo intacto `astro.config.mjs` e o teto de bytes sem `mangleProps` (Decisões D1 e D2).
5. **C5 (Worth exploring — estratégico para `galeria-navbar`):** centralizar medidas seguras da tela, área útil, estado do Menu de Obras, prioridade de `Esc` e opacidade na Passagem num **deep module** `ChromeQuarto` (com helper mínimo puro de opacidade para não vazar código de layout do Quarto no chunk eager `rotas.*.js`).
6. **C6 (Worth exploring):** extrair a coreografia de pré-aquecimento de GPU (`PreaquecimentoGpu`) para fora de `quarto.ts`.

---

## 2. Fora do escopo

- **Nenhuma mudança visual, funcional ou de copy:** para quem usa o site, quadros, curvas de câmera, tempos de chegada, Passagem, Exposição e acessibilidade permanecem idênticos.
- **Nenhum redesenho da Exposição ou da Passagem da TraceFarm:** ambas serão refeitas depois; C1 apenas isola o código atual atrás do **seam** de **adapter** de Obra e do empréstimo seguro do `Palco`, para que a versão nova substitua o **adapter** sem tocar no núcleo. Em **E1.1**, a mutação direta em `quarto.scene.children` / `attach(passExterno)` (`passagem-tracefarm.ts:569-575`, `passaporte-3d.ts:506-519`) permanece fora de escopo até o redesenho da TraceFarm.
- **Substituição do `LineMaterial` (`D2-B`) e edição de `astro.config.mjs` (`D2-A`):** conforme **Decisão D2**, não fazemos D2-A (`astro.config.mjs` fica intacto agora, `0 B` de custo e Sonda 4 `lineMaterialFailLoud` preservada); substituir `LineMaterial` + `onBeforeCompile` por `THREE.ShaderMaterial` próprio em `src/scripts/quarto/linhas.ts` (`D2-B`) fica como **tarefa futura separada**, fora deste plano.
- **Seam tipado substituto de `window.__wrPonte`:** conforme **Decisão D3**, nenhuma etapa deste plano cria ainda o **seam** tipado de câmera/vitrine que substitui `window.__wrPonte` da `galeria-navbar` (tratamento posterior fora desta rodada, mantendo a navbar funcionando durante a refatoração).
- **Tuplas matemáticas internas do hot-path de câmera (`navegacao/tipos.ts:16-48`):** `PoseCameraNavegacao` (`p, a, f`), `EstadoAvaliadoViagem` (`p, a, vp, va, f`) e `CurvaViagemCamera` (`o, vp, dur, av`) ficam fora desta refatoração por orçamento de bytes (D1) e contenção de diff.
- **Nenhuma implementação de novas Obras ou fases pendentes:** PDE, SETAC², Clipes, Q7 (hora do dia), Q8 (versão simples), idioma `/en/` e novas funcionalidades da `galeria-navbar` (que termina e entra na `main` antes da Onda 1, ver D3 e Onda 0b) ficam fora desta trilha.
- **Nenhum afrouxamento de testes, tolerâncias ou tetos:** nenhum gate em `tools/gauntlet/` nem os 126 testes de `tools/low-poly/test/` podem ter critérios relaxados. Mudar o teto de bytes ou aposentar sondas exige decisão explícita do dono.
- **Miolo geométrico e shaders puros:** `vitrines/mini-mundos/tracefarm/pecas/*`, `quarto/materiais.ts`, `quarto/linhas.ts` e `splash/cena/linhas/*` permanecem intactos.

---

## 3. Regras de execução, sabotagens e orçamento de bytes

- **Tamanho de etapa:** cada etapa toca poucos arquivos, fecha **um seam por vez**, cabe num worker novo em **< 1 hora** e **<= 45% de contexto** (teto rígido 50%).
- **Comando padrão de testes unitários Node (D4 + Onda 0):**
  ```sh
  node --import ./tools/test/_loader.mjs --test tools/test/*.test.mjs
  ```
- **Script único de auditoria de bytes (Onda 0):** `node tools/gauntlet/auditar-bytes.mjs` (reproduz exatamente [`parte-6.md`](gauntlet/integra/parte-6.md) §8 e checa invariantes de chunk splitting e `data-tf-css="1"`).
- **Prova mínima de toda etapa:** `npm run check && npm run build` + `node tools/gauntlet/auditar-bytes.mjs` + testes unitários Node do **seam** criado/alterado + gates de `tools/gauntlet/` da área alterada comparados com o placar-base esperado (Seção 7).
- **Regra de parada por estouro de bytes (Decisão D1):** manter os tetos atuais (`45.150 B` Home crítico direto; `292.149 B` Total 3D Fase 3) e **não** usar `mangleProps`/mangle no build. **Se alguma etapa estourar qualquer teto vigente, o worker PARA imediatamente e reporta o estouro** — mudar o teto é decisão exclusiva do dono.
- **Regra explícita de manutenção de sabotagens por regex:** uma regex ou âncora literal de sabotagem em `tools/gauntlet/*.mjs` (`q5-rodada.mjs`, `q6-rodada.mjs`, `qualidade-rodada.mjs`) **só pode ser atualizada para seguir o código legitimamente movido/refatorado**, preservando integralmente o mesmo defeito injetado e o mesmo critério de falha — **nunca** para afrouxar o critério do teste. Todo worker que atualizar uma âncora de sabotagem deve declarar explicitamente no relatório da etapa: arquivo, linha da sabotagem, padrão anterior, padrão novo e confirmação de equivalência do defeito e do critério de reprovação.
- **Linha de base de bytes (`gzip -9`, commit `3417b02`, [`parte-6.md`](gauntlet/integra/parte-6.md) §8, antes do merge da `galeria-navbar`):**
  - Home crítico direto: **`43.520 B`** (teto `45.150 B`, folga `+1.630 B`).
  - Total 3D Fase 3 (Base): **`278.932 B`** (teto `292.149 B`, folga bruta `+13.217 B`).
  - Reservas comprometidas (Q7 `5.939 B` + Q8 `2.048 B` + Navbar `4.077 B`): **`12.064 B`**.
  - **Folga líquida antes da `galeria-navbar`:** **`+1.153 B`** (reconfirmada após o merge da navbar na **Onda 0b**).
  - Exposição/Passagem TraceFarm no pacote do Quarto: **`0 B`** (invariante obrigatório).
  - Three.js em link direto para Obra (`/obras/*`): **`0 B`** (invariante obrigatório).
  - `telemetria.*.js` na home normal (sem `?quarto`/`?gate`): **`0 B`** (invariante obrigatório).
  - Arte sob demanda `_astro/detalhado.*.js`: **`<= 25 KB gz9`** (hoje `24.257 B`).
- **Estimativa revisada de custo em bytes `gzip -9` (sem `mangleProps` e sem D2-A):**

| Peça | Impacto estimado `gzip -9` | Onde atua |
|---|---:|---|
| Remover duplicação `armarPre` (E4.2) | **`−150` a `−350 B`** | `modo-quarto.*.js` |
| Apagar `palco-ciclo.ts` + globais `window` + deduplicar opacidade chrome (E2.2/E3.1/E4.1) | **`−250` a `−450 B`** | `rotas.*.js` + `modo-quarto.*.js` |
| Novos módulos/adapters C1, C3 e C5 (`RegistroObras`, `TransicoesRota`, `AdaptadorHistorico`, `chrome-opacidade`) | **`+300` a `+700 B`** | `rotas.*.js` + chunks associados |
| Nomear `ControladorQualidade` (E2.3) | **`+60` a `+120 B`** | `pecas.*.js` / `modo-quarto.*.js` |
| Nomear `ParametrosNavegacaoQuarto`, `PrimitivasThreeNavegacao` e `_m`/`AuxiliaresNavegacao` (E5.2) | **`+120` a `+260 B`** | `modo-quarto.*.js` + `navegacao.*.js` |
| Nomear `EstadoInternoNav`, `AreaUtilQuarto`, `PreCargaNav`, `_t`, `SnapshotTelemetriaNav` (E6.1) | **`+180` a `+350 B`** | `navegacao.*.js` (`Snapshot` em `telemetria.*.js` = `0 B` crítico) |
| Manter `astro.config.mjs` / `LineMaterial.js` intactos (Decisão D2) | **`0 B`** *(poupa `+350–700 B` vs v1)* | `pecas.*.js` |
| **Saldo líquido sem `mangleProps` (D1 + D2)** | **`−40` a `+1.030 B`** *(pior caso próximo da folga `+1.153 B`)* | Validado etapa a etapa por `auditar-bytes.mjs` (estouro **PARA** e reporta) |

> Por que a ordem das ondas ajuda o orçamento: cortar **D2-A** libera `+350–700 B` que ajudam a pagar os adapters de **C1/C3/C5**, enquanto **E2.2 (C5)**, **E4.1 (C2)** e **E4.2 (`armarPre`)** acumulam economias antes de **E5.2** e **E6.1** trocarem as tuplas grandes por nomes claros.

---

## 4. Ondas e etapas (9 ondas: Onda 0, Onda 0b e Ondas 1–7 · 18 etapas)

### Mapa de paralelismo e caminho crítico

```mermaid
flowchart LR
  subgraph O0["Onda 0 (pré-requisito)"]
    E01["E0.1 Loader TS + auditar-bytes"]
  end
  subgraph O0b["Onda 0b (pós-navbar)"]
    E02["E0.2 Rebase main + galeria-navbar"]
  end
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
  subgraph O4["Onda 4 (2 em paralelo)"]
    E41["E4.1 Apagar palco-ciclo"]
    E42["E4.2 Unificar armarPre"]
  end
  subgraph O5["Onda 5 (2 em paralelo)"]
    E51a["E5.1a AdaptadorHistorico"]
    E52["E5.2 Params Nav + _m nomeados"]
  end
  subgraph O6["Onda 6 (2 em paralelo)"]
    E51b["E5.1b TransicoesRota"]
    E61["E6.1 Estado Nav nomeado"]
  end
  subgraph O7["Onda 7 (sequencial)"]
    E71["E7.1 Unificar historico.ts"]
    E72["E7.2 Bateria final + auditoria"]
  end

  E01 --> E02
  E02 --> E11
  E02 --> E12
  E02 --> E13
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
  E41 --> E51a
  E42 --> E52
  E51a --> E51b
  E52 --> E61
  E51b --> E71
  E61 --> E71
  E71 --> E72
```

---

### Onda 0 — Infraestrutura de testes TS e script único de auditoria `gzip -9`

#### E0.1 — Criar loader TS para `node --test` e script único `auditar-bytes.mjs`
- **Candidato:** Pré-requisito de execução (D4 + §3)
- **Arquivos:** `tools/test/_loader.mjs` *(novo)*, `tools/gauntlet/auditar-bytes.mjs` *(novo)*, `package.json` *(opcional: script `"test:unit"`)*
- **O que muda:**
  1. Cria `tools/test/_loader.mjs` via `module.registerHooks` para resolver imports relativos sem extensão `.ts` e diretórios (`/index.ts`) usados em `src/scripts/` (`moduleResolution: "bundler"`), eliminando o erro `ERR_MODULE_NOT_FOUND` ao rodar `node --test` diretamente no Node.
  2. Cria `tools/gauntlet/auditar-bytes.mjs`, reproduzindo exatamente a tabela de [`parte-6.md`](gauntlet/integra/parte-6.md) §8 (`index.html`, `Base.*.css`, `Base.astro_*.js`, `Splash.astro_*.js`, **Home crítico direto <= `45.150 B`**, `rotas.*.js`, home crítico transitivo, `navbar.*.js`, `animacao.*.js`, `pecas.*.js`, `modo-quarto.*.js`, `navegacao.*.js`, **Total 3D Fase 3 Base <= `292.149 B`**, `_astro/detalhado.*.js <= 25 KB`, `telemetria.*.js` `0 B` no crítico da home normal, Exposição TraceFarm `0 B` no Quarto, `0 B` de Three.js em `/obras/*` e verificação `data-tf-css="1"` exclusivo da TraceFarm em `dist/obras/*/index.html`).
- **Dependências:** Nenhuma.
- **Prova de pronto:** `npm run build`; `node tools/gauntlet/auditar-bytes.mjs` reproduzindo a baseline atual sem erros; teste smoke do loader importando um módulo `.ts` de `src/scripts/` sem extensão.
- **Risco:** Baixo — ferramental fora de `src/`, `0 B` no `dist/`.
- **Modelo sugerido:** `hydrogen`

---

### Onda 0b — Rebase do plano sobre a `main` com `galeria-navbar` (Decisão D3)

#### E0.2 — Rebase pós-merge de `galeria-navbar` e conferência de arquivos/linhas/bytes
- **Candidato:** Alinhamento obrigatório (Decisão D3, ordem do dono em 26/11)
- **Gatilho de entrada:** conclusão e merge da `galeria-navbar` (e alinhamento da `galeria-integra`) na `main` **antes** do início da Onda 1.
- **Arquivos:** `docs/plano-arquitetura.md` *(atualização pós-merge, sem alterar código de produção)*
- **O que muda:**
  1. Confere no workspace pós-merge quais arquivos e números de linha citados neste plano mudaram com a entrada da `galeria-navbar` e atualiza as listas de arquivos, linhas de referência e travas das etapas antes de despachar a Onda 1 — **especialmente E2.2 e E3.2** (as mais afetadas por `Header.astro`, `navbar.ts`, `regua-movel.ts`, `NavegacaoQuarto.astro`, `global.css` e `ponte-quarto.ts`), além de revisar impactos em `modo-quarto.ts`, `roteador.ts` e `navegacao/*`.
  2. Executa `npm run build && node tools/gauntlet/auditar-bytes.mjs` para registrar a nova linha de base pós-navbar contra os tetos vigentes (`45.150 B` / `292.149 B`, D1) e atualiza a tabela de placar-base da Seção 7 caso a navbar altere `q6`/`navbar-rodada`.
  3. **Registro explícito (D3):** confirma que **nenhuma etapa deste plano cria ainda o seam tipado de câmera/vitrine que substitui `window.__wrPonte`**; a `galeria-navbar` segue funcionando sobre seu contrato atual durante as Ondas 1–7, e a substituição de `window.__wrPonte` fica fora desta rodada.
- **Dependências:** E0.1 + merge de `galeria-navbar` na `main`.
- **Prova de pronto:** `docs/plano-arquitetura.md` revisado e alinhado ao `HEAD` da `main` pós-navbar; `auditar-bytes.mjs` executado e tabela de bytes/placar-base atualizada; **0 disputas de arquivo** revalidadas entre etapas paralelas.
- **Risco:** Médio — se a `galeria-navbar` alterou mais arquivos do que os previstos em §5, E2.2/E3.2/E4.2 precisam refletir exatamente os novos caminhos/linhas antes da Onda 1.
- **Modelo sugerido:** `neon`

---

### Onda 1 — Fundações independentes (3 etapas em paralelo, 0 disputa de arquivos)

#### E1.1 — Empréstimo seguro do Palco 3D
- **Candidato:** C1 (1/3)
- **Arquivos:** `src/scripts/palco/tipos.ts`, `src/scripts/palco/palco.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`, `src/scripts/tracefarm-produto/passaporte-3d.ts`, `tools/test/palco-emprestimo.test.mjs` *(novo)*
- **O que muda:** adiciona ao **deep module** `Palco` uma **interface** fechada de empréstimo de renderização (ex.: `emprestarRenderizacao(opcoes)` que pausa o laço do Quarto e devolve manipulador com `definirResolucao(w, h, dpr)`, `renderizar(cena, camera)` e `restaurar()` idempotente restaurando DPR alvo, viewport, scissor, `autoClear` e visibilidade ao estado do `Palco` mesmo em cancelamento ou perda de contexto WebGL). Em `passagem-tracefarm.ts` e `passaporte-3d.ts`, substitui as mutações cruas em `palco.renderer.setPixelRatio/setSize/setViewport/setScissor` por esse **seam**. **Recorte explícito:** a mutação direta em `quarto.scene.children` / `attach(passExterno)` (`passagem-tracefarm.ts:569-575`, `passaporte-3d.ts:506-519`) permanece fora de escopo até o redesenho da TraceFarm.
- **Dependências:** Onda 0 e Onda 0b. *(Paralela a E1.2 e E1.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/palco-emprestimo.test.mjs` (DPR, viewport, scissor, `autoClear`, perda de contexto, cancelamento e duplo `restaurar()`); `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo --sem-build`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` (sem estourar teto). *(Não roda a suíte inteira `qualidade-rodada.mjs` de 6 builds aqui para manter `< 1 h`; a regressão completa de qualidade roda em E2.3 e E7.2.)*
- **Risco:** Médio — mexe em DPR/viewport/contexto WebGL de celular (causa histórica de `3417b02`). Mitigado mantendo restauração idempotente dentro do próprio `Palco` e provada no teste unitário.
- **Modelo sugerido:** `neon`

#### E1.2 — Registro de Obras para rotas, Passagem e Exposição
- **Candidato:** C1 (2/3)
- **Arquivos:** `src/scripts/obras/tipos.ts` *(novo)*, `src/scripts/obras/registro.ts` *(novo)*, `src/scripts/obras/adapters/tracefarm.ts` *(novo)*, `src/scripts/rotas/passagem.ts`, `src/scripts/rotas/ciclo-pagina.ts`, `src/scripts/tracefarm-produto/exposicao-scroll.ts`, `src/pages/obras/[slug].astro`, `tools/test/obras-registro.test.mjs` *(novo)*
- **Trava de paralelismo obrigatória:** **E1.2 NÃO pode editar `src/scripts/tracefarm-produto/passagem-tracefarm.ts`** (reservado para E1.1 na Onda 1); `exposicao-scroll.ts` (`16-38, 68-72`) consome/reexporta as constantes/helper de CSS e classes do **adapter** mantendo compatibilidade com `passagem-tracefarm.ts:9`.
- **O que muda:** cria o **deep module** `RegistroObras` com **seam** único para **adapters** de Obra (`id`, `stylesheetHref?`, `classesHtmlExposicao?`, `entradaDiretaNoClique?: boolean`, `carregarExposicao?`, `carregarPassagem?`, `gerenciaPalcoNaPassagem?`). Já define `entradaDiretaNoClique: true` no **adapter** `tracefarm.ts` (contrato exigido por **E2.1** em `navegacao/index.ts:526` sem precisar reabrir `obras/*`). Move toda a ramificação nominal da TraceFarm (`provedorComTraceFarm`, `tf-exposicao-ativa`, `tf-scroll-ativo`, `ehTraceFarm`, link/helper do CSS da Exposição) para `adapters/tracefarm.ts` e registro, mantendo `import('../../tracefarm-produto/exposicao-scroll')` e `import('../../tracefarm-produto/passagem-tracefarm')` **estritamente dinâmicos** (`0 B` de código da Exposição/Passagem TraceFarm no chunk `rotas.*.js` e no pacote do Quarto).
- **Dependências:** Onda 0 e Onda 0b. *(Paralela a E1.1 e E1.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/obras-registro.test.mjs` (com **adapter** fake em memória e contrato `entradaDiretaNoClique`); `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo --sem-build`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` (confirmando `0 B` da Exposição no Quarto, `0 B` de Three.js em `/obras/*`, e `data-tf-css="1"` presente **apenas** em `dist/obras/tracefarm/index.html` e ausente em `clipes`/`pde`/`setac2`).
- **Risco:** Baixo — fronteira de chunk splitting dinâmico do Vite é checada imediatamente por `auditar-bytes.mjs`.
- **Modelo sugerido:** `neon`

#### E1.3 — Extrair `PreaquecimentoGpu` de `quarto.ts`
- **Candidato:** C6 (única)
- **Arquivos:** `src/scripts/quarto/preaquecimento-gpu.ts` *(novo)*, `src/scripts/quarto/quarto.ts`, `tools/test/preaquecimento-gpu.test.mjs` *(novo)*
- **O que muda:** extrai de `quarto.ts` (`163-188, 607-681, 764-875`) toda a coreografia de empréstimo de peças da Splash (`origParents`, `origMateriais`, `matsSplashPendentes`), compilação fatiada em rAF (`compileAsync`), pré-upload `1×1` com `setScissorTest`/`setScissor`, descarte atrasado (`setTimeout` 2 s) e cancelamento seguro para um **deep module** `PreaquecimentoGpu`, conectado a `quarto.ts` por **interface** enxuta (`iniciar`, `cancelar`, `restaurarPecasSplash`, `ativarComPecas`) — evitando virar um *pass-through* raso sobre `geomQuarto`, `garantirPorta`, `sincronizarCena` e `luz`. Reduz os ramos `if (modoPreaquecer)` em `quarto.ts` e adiciona teste unitário validando restauração de scissor, pais/materiais e cancelamento.
- **Dependências:** Onda 0 e Onda 0b. *(Paralela a E1.1 e E1.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/preaquecimento-gpu.test.mjs`; `node tools/gauntlet/q24-rodada.mjs`; `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs`.
- **Risco:** Alto — mexe no trecho mais sensível a engasgo de 1ª tela e empréstimo de materiais da Splash (commits `169a3fb`, `7650457`). Mitigado mantendo idêntica a ordem de operações de rAF/scissor e rodando `q24` + `q2`.
- **Modelo sugerido:** `neon`

---

### Onda 2 — Vitrines sob demanda, `ChromeQuarto` (área útil/opacidade) e `qualidade.ts` (3 etapas em paralelo)

#### E2.1 — Seam de detalhe sob demanda das Vitrines e política de entrada
- **Candidato:** C1 (3/3)
- **Arquivos:** `src/scripts/quarto/vitrines/index.ts`, `src/scripts/quarto/vitrines/mini-mundos/index.ts`, `src/scripts/quarto/modo-quarto.ts`, `src/scripts/quarto/navegacao/index.ts`
- **Trava de paralelismo e contrato:** leitura cirúrgica (`vitrines/index.ts:75-86, 666-858`, `modo-quarto.ts:227-256, 665-781`, `navegacao/index.ts:524-528`). **Não** edita `src/scripts/obras/*` nem altera `AreaUtilQuarto`.
- **O que muda:** substitui os 5 métodos específicos da TraceFarm (`carregarDetalheTraceFarm`, `concluirDetalheTraceFarmSeAtivo`, `retomarDetalheTraceFarm`, `aguardarDetalheTraceFarm`, `estadoDetalheTraceFarm`) por uma **interface** genérica de detalhes sob demanda no `ConjuntoVitrinesQuarto` (`carregarDetalheObra(id, opts)`, `concluirDetalhesAtivos()`, `retomarDetalhes()`, `aguardarDetalhe(id)`, `estadoDetalhe(id)`), alimentada por um mapa de loaders por Obra em `mini-mundos/index.ts` (preservando `_astro/detalhado.*.js <= 25 KB gz9`). Em `navegacao/index.ts:526`, troca o teste nominal `alvo === 'tracefarm'` por consulta ao campo `entradaDiretaNoClique` definido em `RegistroObras` na **E1.2**.
- **Dependências:** E1.2. *(Paralela a E2.2 e E2.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --test tools/low-poly/test/*.test.mjs` (126/126); `node tools/gauntlet/q24-rodada.mjs --so-r4`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` confirmando `_astro/detalhado.*.js <= 25 KB gz9` e `0` recompilações de shader pós-troca.
- **Risco:** Médio — timing do dissolve Bayer 4×4 (`0,55 s` / `1,24..1,52 s`) e modo `?quarto` parado/url `?bloco`/`?detalhe` precisam manter comportamento exato.
- **Modelo sugerido:** `neon`

#### E2.2 — `ChromeQuarto`: área útil, recuos seguros e opacidade na Passagem *(mais afetada pela Onda 0b)*
- **Candidato:** C5 (1/2)
- **Arquivos:** `src/scripts/interface/chrome-quarto.ts` *(novo)*, `src/scripts/interface/chrome-opacidade.ts` *(novo — helper mínimo puro)*, `src/scripts/quarto/navegacao/interface.ts`, `src/scripts/quarto/navegacao/telemetria.ts` *(linhas `204-225`: `medirAreaUtilAtual`)*, `src/scripts/rotas/passagem.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`, `src/components/NavegacaoQuarto.astro`, `src/styles/global.css`, `tools/test/chrome-quarto.test.mjs` *(novo)*, `tools/gauntlet/q5-rodada.mjs` *(somente atualização de âncora da sabotagem do header na linha `1860`, se necessário)*
- **Travas obrigatórias (chunk, tipo e escopo):**
  1. **Fronteira de chunk:** `rotas/passagem.ts` entra no bundle eager `rotas.*.js` (`Base.astro:39`). Por isso `definirOpacidadeChrome(0..1)` e `limparOpacidadeChrome()` ficam isolados em `chrome-opacidade.ts` (helper mínimo puro, **zero imports** de `quarto/*` ou `navegacao/poses.ts`), impedindo vazamento de cálculo de `areaUtil`/viewport do Quarto para o pacote crítico da home e `/obras/*`.
  2. **Trava de tipo paralelo:** E2.2 **não** altera o tipo tupla `AreaUtilQuarto` (usado por `navegacao/index.ts:201`, editado em paralelo por E2.1).
  3. **Recorte de fade:** unifica apenas o fade de chrome (`header` + controles de navegação) duplicado entre `passagem.ts` e `passagem-tracefarm.ts` (sem alterar morph de `passagem-tracefarm.ts`); os fades com contrato próprio em `navegacao/interface.ts:194` (`aoTrocar` no meio da curva do canvas) e `modo-quarto.ts:104` permanecem isolados.
- **O que muda:** cria o **deep module** `ChromeQuarto` como fonte única de verdade para recuos seguros (`visualViewport`, paisagem compacta `h <= 440 && w/h >= 1.75` / `max-height: 500px`, altura real do header e barra móvel), publicando CSS vars + `areaUtil(w, h)` e eliminando os números mágicos repetidos (`+26px`, `+32px`, `65px`, `64`, fallback `72px`) entre `global.css`, `NavegacaoQuarto.astro`, `navegacao/interface.ts` e `navegacao/telemetria.ts:204-225`; extrai `chrome-opacidade.ts` para eliminar a cópia duplicada de `obterControlesNavVisiveis` e fade do header em `passagem.ts` e `passagem-tracefarm.ts`.
- **Atenção à sabotagem em `q5-rodada.mjs:1860`:** `q5-rodada.mjs:1860` procura `/document\.querySelector\(["'`]header["'`]\):null/` em `_astro/rotas*.js`. Ao delegar o fade do header de `passagem.ts:78` para `chrome-opacidade.ts`, atualizar **apenas** o padrão da sabotagem em `q5-rodada.mjs` para seguir o código movido (mesmo defeito: impedir fade do header na passagem), declarando no relatório da etapa.
- **Dependências:** E0.2 (rebase pós-navbar), E1.1 e E1.2. *(Paralela a E2.1 e E2.3.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/chrome-quarto.test.mjs`; `node tools/gauntlet/q6-rodada.mjs`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/q5-rodada.mjs` (conferindo `headerPassagemSemSalto` + sabotagem); verificação visual/geométrica dedicada de paisagem compacta em **`844×390`, `568×320` e `740×360`** (sem `--sem-capturas` ou medição geométrica + recorte de pixels); `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` (medindo delta específico em `rotas.*.js` e `/obras/*`).
- **Risco:** Médio — CSS de paisagem compacta, `visualViewport` no iPhone e rebase pós-`galeria-navbar` exigem paridade exata de pixel.
- **Modelo sugerido:** `neon`

#### E2.3 — Interface nomeada de `ControladorQualidade`
- **Candidato:** C4 (1/3)
- **Arquivos:** `src/scripts/palco/qualidade.ts`, `src/scripts/palco/palco.ts`, `tools/test/qualidade.test.mjs` *(novo)*
- **Trava obrigatória de sabotagens (`qualidade-rodada.mjs:4212-4244`):** preservar **intactas, linha por linha**, as 5 âncoras literais mutadas pelas 4 sabotagens:
  1. `const DPR_MOVIMENTO_INICIAL = 2;`
  2. `if (Math.min(largura, altura) > LARGURA_MAX_CELULAR) return false;`
  3. `const QUADROS_SEGUIDOS_QUEDA = 3;`
  4. `const DURACAO_LENTO_DPR_MS = 400;`
  5. `if (!ehDispositivoCelular(largura, altura) || !emMovimento)`
- **O que muda:** troca as tuplas posicionais `ControladorQualidade` (7 funções sem nome) e `ResultadoAmostraQualidade` (`[mudouDpr, mudouSombra, dprAlvo]`) por **interfaces** nomeadas e autoexplicativas, mantendo idêntica a máquina de degraus (`cheio` / `movimento-2` / `movimento-1.5` / `sombra-leve`).
- **Dependências:** E1.1. *(Paralela a E2.1 e E2.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/qualidade.test.mjs`; `node tools/gauntlet/qualidade-rodada.mjs` (comparando placar com a Seção 7, inclusive `4/4` sabotagens reais verdes); `node tools/gauntlet/auditar-bytes.mjs` (medindo delta exato `gzip -9`).
- **Risco:** Baixo — refatoração tipada confinada a 2 arquivos em `src/scripts/palco/`, vigiando as 5 linhas literais acima.
- **Modelo sugerido:** `hydrogen`

---

### Onda 3 — Ciclo de vida do Quarto (`CicloQuarto`) e Menu/Esc no `ChromeQuarto` (2 etapas em paralelo)

#### E3.1 — Criar `CicloQuarto` (máquina de estados) e remover globais `window.__wrEncerrar*`
- **Candidato:** C2 (1/2)
- **Arquivos:** `src/scripts/quarto/ciclo-quarto.ts` *(novo)*, `src/scripts/quarto/modo-quarto.ts`, `src/scripts/splash/controlador.ts`, `src/scripts/rotas/palco-ciclo.ts` *(shim temporário de delegação)*, `src/scripts/rotas/splash-estado.ts` *(linhas `22-27`: único chamador de `__wrEncerrar*`)*, `tools/test/ciclo-quarto.test.mjs` *(novo)*
- **Travas obrigatórias (chunk, globais preservados e escopo):**
  1. **Fronteira de chunk obrigatória:** `ciclo-quarto.ts` **NÃO pode importar `modo-quarto.ts`, `quarto.ts` nem `palco.ts` estaticamente** — deve manter `import('../quarto/modo-quarto')` **dinâmico** (como `palco-ciclo.ts:38`), senão E4.1 vaza Three.js para o crítico da home e para `/obras/*`.
  2. **Globais preservados:** `window.__wrSplashIniciada`, `__wrSplashHeadInicio`, `__wrSplashEstado`, `__wrSplashExecucoes`, `__wrSplashPuladaPorVolta` e `__wrSplashPuladaPorBfcache` são contratos de telemetria/head inline (`src/pages/index.astro:9` e `splash-estado.ts`) e **não** devem ser apagados; apenas `window.__wrEncerrarEntradaQuarto` e `window.__wrEncerrarSplashPorNavegacao` são removidos (atualizando `splash-estado.ts:23-24` já nesta etapa para não quebrar o cancelamento na Onda 3).
  3. **Escopo estrito (~45% ctx):** restringir `ciclo-quarto.ts` à coordenação dos estados (`ocioso → entrada → ativo → pausado`), preload ocioso, limpeza de overlay/header e encerramento de entrada — **sem** redesenhar a animação interna de entrada de `modo-quarto.ts`.
- **O que muda:** cria o **deep module** `CicloQuarto` com **interface** curta (`entrar()`, `abrirParado()`, `prepararOcioso()`, `pausar()`, `retomar()`, `encerrarEntrada()`). `modo-quarto.ts`, `splash/controlador.ts` e `splash-estado.ts` passam a falar só com `CicloQuarto`; `palco-ciclo.ts` fica provisoriamente como repasse fino para não disputar `roteador.ts` nesta etapa. Inclui teste unitário da corrida "navegar durante a chegada" (bug `98d6611`).
- **Dependências:** E1.3 e E2.1. *(Paralela a E3.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/ciclo-quarto.test.mjs`; `node tools/gauntlet/q5-rodada.mjs` (BFCache + corrida durante chegada); `node tools/gauntlet/q4-rodada.mjs` (ativação pós-chegada); `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/q24-rodada.mjs --so-r4`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs`.
- **Risco:** Alto — `modo-quarto.ts` é o arquivo #1 em churn e coordena a chegada crítica Splash → Quarto. Mitigado pelo isolamento prévio de `PreaquecimentoGpu` (E1.3) e TraceFarm (E2.1) e pelo escopo estrito de coordenação.
- **Modelo sugerido:** `neon`

#### E3.2 — Centralizar estado do Menu de Obras e prioridade de `Esc` em `ChromeQuarto` *(mais afetada pela Onda 0b)*
- **Candidato:** C5 (2/2)
- **Arquivos:** `src/scripts/interface/chrome-quarto.ts`, `src/scripts/interface/navbar.ts`, `src/scripts/quarto/navegacao/teclado.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `tools/test/chrome-quarto.test.mjs`, `tools/gauntlet/q6-rodada.mjs` *(somente se necessário atualizar alvo da Sabotagem 2 nas linhas `2279-2285`)*
- **Trava de paralelismo obrigatória:** **E3.2 NÃO toca `src/scripts/quarto/modo-quarto.ts:331`** (3ª cópia de `document.querySelector('[data-menu-obras][open]')`, deixada para **E4.2** para não colidir com E3.1).
- **O que muda:** move para `ChromeQuarto` o estado explícito `estaMenuAberto()` / `definirMenuAberto()` e o despacho ordenado de `Esc` (Menu de Obras/navbar antes da Vitrine aproximada), eliminando `ev.stopImmediatePropagation()` em `navbar.ts` e as queries `document.querySelector('[data-menu-obras][open]')` repetidas em `teclado.ts` e `gestos.ts` (ou equivalente pós-rebase da `galeria-navbar` na Onda 0b).
- **Atenção à sabotagem 2 em `q6-rodada.mjs:2279-2285`:** `q6-rodada.mjs:2282` exige `body.includes('data-menu-obras-gatilho') && /["'`]Escape["'`]/.test(body)` no **mesmo chunk** JS. Ao mover o listener de `Escape` de `navbar.ts` para `chrome-quarto.ts` (chunk separado), a Sabotagem 2 falha (`mutou = false`). Atualizar a âncora da sabotagem em `q6-rodada.mjs:2279-2285` seguindo o código movido (ou manter callback no chunk respeitando o mesmo defeito de `Escape` não fechar o menu), sem afrouxar o critério de falha, e declarar no relatório da etapa.
- **Dependências:** E0.2 (rebase pós-navbar) e E2.2. *(Paralela a E3.1.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/chrome-quarto.test.mjs`; `node tools/gauntlet/q6-rodada.mjs` (validando Sabotagem 2); `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs`.
- **Risco:** Baixo/Médio — depende do mapeamento exato de `navbar.ts` trazido pela Onda 0b.
- **Modelo sugerido:** `hydrogen`

---

### Onda 4 — Deletion test de `palco-ciclo.ts` e deduplicação de gestos (2 etapas em paralelo)

*(Nota pela Decisão D2: a antiga E4.3 de `LineMaterial.js` foi **removida** deste plano — `astro.config.mjs` fica intacto e `ShaderMaterial` próprio em `linhas.ts` [D2-B] passa a ser tarefa futura separada.)*

#### E4.1 — Apagar `palco-ciclo.ts` e `Set<ControlavelQuarto>` (deletion test)
- **Candidato:** C2 (2/2)
- **Arquivos:** `src/scripts/rotas/palco-ciclo.ts` *(removido)*, `src/scripts/rotas/index.ts` *(linhas `1, 6, 19, 31`: import/reexport de `palco-ciclo` e `ControlavelQuarto`)*, `src/scripts/rotas/roteador.ts`, `src/scripts/rotas/splash-estado.ts`, `src/scripts/rotas/tipos.ts`, `src/scripts/tracefarm-produto/passagem-tracefarm.ts`
- **Trava de paralelismo obrigatória:** **E4.1 NÃO edita `src/scripts/quarto/modo-quarto.ts`** (reservado para E4.2).
- **O que muda:** executa o **deletion test** em `palco-ciclo.ts` (**module** *shallow*), apagando o arquivo e o `Set<ControlavelQuarto>`, atualizando `rotas/index.ts`, `roteador.ts`, `splash-estado.ts`, `rotas/tipos.ts` e `passagem-tracefarm.ts` para falarem diretamente com a **interface** curta de `CicloQuarto` (cujo import interno de `modo-quarto.ts` segue dinâmico). Mantém `0 B` de Three.js em link direto para `/obras/*`.
- **Dependências:** E3.1 e E2.2. *(Paralela a E4.2.)*
- **Prova de pronto:** `npm run check && npm run build`; confirmar `palco-ciclo.ts` removido; `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` (confirmando `0 B` de Three.js em `/obras/*` e economia líquida de bytes).
- **Risco:** Baixo — troca mecânica de chamadores, garantindo zero import estático de `modo-quarto.ts` a partir de `rotas/` ou `ciclo-quarto.ts`.
- **Modelo sugerido:** `hydrogen`

#### E4.2 — Eliminar duplicação `armarPre` (pré-captura de gestos unificada)
- **Candidato:** C4 (2/3)
- **Arquivos:** `src/scripts/quarto/modo-quarto.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `src/scripts/quarto/navegacao/tipos.ts`, `src/scripts/quarto/navegacao/index.ts`, `tools/test/pre-captura-gestos.test.mjs` *(novo)*
- **O que muda:** remove o parser duplicado de toque/pinça/roda/teclado em `armarPre` dentro de `modo-quarto.ts` (incluindo a 3ª query `document.querySelector('[data-menu-obras][open]')` em `modo-quarto.ts:331`, trocada por consulta ao `ChromeQuarto` de E3.2), substituindo-o por um capturador mínimo de eventos pendentes entregue a `gestos.ts` (que interpreta tudo num único lugar — **locality**). Adiciona teste unitário Node cobrindo a fila de pré-captura (toque, pinça de 2 dedos, clique fantasma, `wheel`, `keydown` e bloqueio por menu aberto). Recupera ~`150–350 B gz9` em `modo-quarto.*.js`.
- **Dependências:** E3.1 e E3.2. *(Paralela a E4.1.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/pre-captura-gestos.test.mjs`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/q2-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` confirmando economia em `modo-quarto.*.js`.
- **Risco:** Médio — gestos nos primeiros milissegundos pós-chegada (enquanto `navegacao.*.js` carrega) precisam continuar funcionando sem clique fantasma nem pinça travada.
- **Modelo sugerido:** `neon`

---

### Onda 5 — Seam `AdaptadorHistorico` e nomes claros `Quarto → Navegacao` (2 etapas em paralelo)

#### E5.1a — Criar seam `AdaptadorHistorico` + 3 adapters + testes unitários
- **Candidato:** C3 (1/3)
- **Arquivos:** `src/scripts/rotas/historico-adapter.ts` *(novo)*, `src/scripts/rotas/tipos.ts` *(se necessário exportar tipos do contrato)*, `tools/test/historico-adapter.test.mjs` *(novo)*
- **O que muda:** isola atrás de um **seam** único (`AdaptadorHistorico`) as operações de URL/histórico/navegação exigidas pelo roteador e pelo Quarto (`push`, `replace`, `back`, `go`, escuta de navegação/pop, leitura de estado), implementando os **3 adapters**: `NavigationApiAdapter` (produção com Navigation API), `CargaNormalAdapter` (produção sem Navigation API — ADR 0004) e `HistoricoFakeAdapter` (testes rápidos em memória).
- **Dependências:** E4.1. *(Paralela a E5.2.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/historico-adapter.test.mjs` (cobrindo os 3 adapters e comportamento sem Navigation API); `node tools/gauntlet/auditar-bytes.mjs`.
- **Risco:** Baixo — **seam** isolado antes de tocar nas 862 linhas de `roteador.ts`.
- **Modelo sugerido:** `hydrogen`

#### E5.2 — Substituir tuplas `ParametrosNavegacaoQuarto`, `PrimitivasThreeNavegacao` e `_m` por interfaces nomeadas
- **Candidato:** C4 (3/3 — parte A)
- **Arquivos:** `src/scripts/quarto/quarto.ts`, `src/scripts/quarto/modo-quarto.ts` *(linha `832`: `modNav?._m`)*, `src/scripts/quarto/navegacao/poses.ts`, `src/scripts/quarto/navegacao/navegacao.ts` *(linhas `12-22`: `_m` / `AuxiliaresNavegacao`)*, `src/scripts/quarto/navegacao/index.ts`, `src/scripts/quarto/navegacao/viagem.ts` *(linhas `64, 67, 68, 139, 141`)*, `src/scripts/quarto/navegacao/telemetria.ts` *(linhas `2, 20, 28, 33, 87, 93-95, 133-134, 205, 304, 343-354`)*
- **O que muda:** substitui a tupla posicional `ParametrosNavegacaoQuarto` (`cfg[0..10]`), `p[9]` (`PrimitivasThreeNavegacao`) e a tupla de 7 funções `_m` / `AuxiliaresNavegacao` por **interfaces** nomeadas com campos legíveis (`bordaMin`, `bordaMax`, `unidadesPorMetro`, `distanciaFoco`, `pitchBase`, `fovPaisagem`, `fovRetrato`, `folga`, `azimute`, `primitivasThree`, `avaliarPoseFinal`, e objeto nomeado de auxiliares em `navegacao.ts`), preservando a injeção de primitivas Three (sem duplicar imports de Three no chunk `navegacao.*.js` e mantendo `telemetria.*.js` sob demanda). `astro.config.mjs` permanece intacto (D1/D2).
- **Dependências:** E4.2. *(Paralela a E5.1a.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` confirmando que `navegacao.*.js` não puxou Three.js, `telemetria.*.js` segue `0 B` na home normal (sem `?quarto`/`?gate`) e o orçamento (D1) segue dentro do teto (se estourar, **PARA e reporta**).
- **Risco:** Baixo — troca estritamente verificada pelo `astro check` em todos os 7 arquivos.
- **Modelo sugerido:** `hydrogen`

---

### Onda 6 — Máquina `TransicoesRota` e nomes internos da Navegação (2 etapas em paralelo)

#### E5.1b — Extrair `TransicoesRota` (puro) de `roteador.ts` sobre `AdaptadorHistorico`
- **Candidato:** C3 (2/3)
- **Arquivos:** `src/scripts/rotas/transicoes.ts` *(novo)*, `src/scripts/rotas/historico-adapter.ts`, `src/scripts/rotas/roteador.ts`, `tools/test/transicoes-rota.test.mjs` *(novo)*
- **Trava de sabotagens em `q5-rodada.mjs:2022, 2094-2095, 2123`:** verificar após o build se as 3 regex injetadas em `_astro/rotas*.js` (`reSwap` na troca de `<main>`, `mCiclo`/`reBusy` para `.desmontarAtual()` + `aria-busy`, e `re404` para `[data-wr-caminho-404]...textContent`) continuam casando; se alguma mudar pelo movimento de código entre `roteador.ts` e `transicoes.ts`, atualizar apenas a regex seguindo a Seção 3 e declarar no relatório.
- **O que muda:** extrai das 862 linhas de `roteador.ts` as ~20 variáveis soltas (`travaPassagem`, `rebatendoParaChave`, `timerAbortoExterno`, cancelamentos, BFCache e regra "1 nível por vez") para o **deep module** puro `TransicoesRota`, ligado a `AdaptadorHistorico` (E5.1a). `roteador.ts` passa a ser o invólucro fino de fetch HTML, troca de `<main>`, foco e anúncios a11y.
- **Dependências:** E5.1a. *(Paralela a E6.1 — zero arquivos em comum.)*
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/transicoes-rota.test.mjs` (cancelamento, rebote, clique duplo, BFCache e modo sem Navigation API em milissegundos); `node tools/gauntlet/q5-rodada.mjs` (incluindo `4/4` sabotagens); `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` (se estourar teto, **PARA e reporta**).
- **Risco:** Alto — `roteador.ts` concentra regras sutis de Safari/iOS/BFCache. Mitigado pelo isolamento prévio de `AdaptadorHistorico` (E5.1a) e cobertura determinística em `transicoes-rota.test.mjs` + `q5`.
- **Modelo sugerido:** `neon`

#### E6.1 — Substituir tuplas internas da Navegação (`EstadoInternoNav`, `AreaUtilQuarto`, `PreCargaNav`, `_t`, `SnapshotTelemetriaNav`)
- **Candidato:** C4 (3/3 — parte B)
- **Arquivos:** `src/scripts/quarto/navegacao/tipos.ts`, `src/scripts/quarto/navegacao/index.ts`, `src/scripts/quarto/navegacao/interface.ts`, `src/scripts/quarto/navegacao/gestos.ts`, `src/scripts/quarto/navegacao/teclado.ts`, `src/scripts/quarto/navegacao/telemetria.ts`, `src/scripts/quarto/navegacao/poses.ts` *(linhas `6, 173, 183, 346`: `AreaUtilQuarto`)*, `src/scripts/quarto/modo-quarto.ts` *(linhas `20-21, 210-211, 357`: `GestoPendentePreCarga`/`PonteiroPreCarga`/`PreCargaNav`)*
- **Escopo explícito de tipos (decisão de orçamento D1):**
  - **Entram nesta etapa:** `EstadoInternoNav` (`n, o, e, h, f, v, s, a, c, w, ht`), `AreaUtilQuarto`, `PreCargaNav`, `GestoPendentePreCarga`, `PonteiroPreCarga`, `_t` e `SnapshotTelemetriaNav`.
  - **Ficam de fora por orçamento de bytes e contenção de diff:** `PoseCameraNavegacao` (`p, a, f`), `EstadoAvaliadoViagem` (`p, a, vp, va, f`) e `CurvaViagemCamera` (`o, vp, dur, av`) (`navegacao/tipos.ts:16-48`).
  - **Tratado em E7.1:** `EstadoHistoricoWr` (`navegacao/historico.ts:5`).
- **O que muda:** substitui as tuplas e letras crípticas listadas acima por **interfaces** nomeadas claras em todos os 8 arquivos numa única passada tipada pelo `astro check`. Mantém `telemetria.ts` isolado em chunk sob demanda (`0 B` no runtime crítico da home normal).
- **Dependências:** E5.2. *(Paralela a E5.1b — zero arquivos em comum.)*
- **Prova de pronto:** `npm run check && npm run build`; `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs` confirmando `telemetria.*.js` = `0 B` na home normal e permanência dentro do teto (D1: se estourar, **PARA e reporta**).
- **Risco:** Baixo — mudança mecânica em 8 arquivos validada pelo `astro check`, com atenção ao teto de bytes.
- **Modelo sugerido:** `hydrogen`

---

### Onda 7 — Unificação final do histórico e bateria de verificação (2 etapas sequenciais: E7.1 → E7.2)

#### E7.1 — Unificar `navegacao/historico.ts` no seam `AdaptadorHistorico`
- **Candidato:** C3 (3/3)
- **Arquivos:** `src/scripts/quarto/navegacao/historico.ts`, `src/scripts/quarto/navegacao/index.ts`, `src/scripts/quarto/navegacao/interface.ts` *(linha `5`: `emPassagem()` via `dataset.wrPassagem`)*, `src/scripts/rotas/transicoes.ts`, `src/scripts/rotas/caminho.ts`, `src/scripts/rotas/roteador.ts` *(linhas `4, 694`: `ehEstadoInternoQuarto` e entrega da instância do adaptador)*, `src/scripts/rotas/index.ts` *(exposição enxuta do seam de histórico/transições sem puxar `modo-quarto.ts`)*, `tools/test/transicoes-rota.test.mjs`
- **O que muda:** remove o segundo dono de `history.pushState`/`replaceState`/`go(-2)` e o timer `setTimeout(120)` em `navegacao/historico.ts` (absorvendo também `EstadoHistoricoWr`), conectando os níveis `Quarto ↔ Vitrine` ao mesmo **seam** `AdaptadorHistorico` / `TransicoesRota` (fornecido via `rotas/index.ts` para o chunk lazy `navegacao.*.js`, sem criar dependência estática inversa). Elimina os desvios mútuos frágeis (`ehEstadoInternoQuarto` / `dataset.wrPassagem` espalhados). Expande `transicoes-rota.test.mjs` para testar a cadeia completa `Exposição → Vitrine → Quarto → sair do site` em memória.
- **Dependências:** E5.1b e E6.1.
- **Prova de pronto:** `npm run check && npm run build`; `node --import ./tools/test/_loader.mjs --test tools/test/*.test.mjs`; `node --test tools/low-poly/test/*.test.mjs` (126/126); `node tools/gauntlet/q4-rodada.mjs`; `node tools/gauntlet/q5-rodada.mjs`; `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`; `node tools/gauntlet/auditar-bytes.mjs`.
- **Risco:** Médio — fecha a corrida histórica entre `popstate` da navegação interna e `navigate` do roteador (itens A e C de `integra-rodada.mjs`). Mitigado por rodar sobre `TransicoesRota` (E5.1b) e `navegacao/*` legível (E6.1).
- **Modelo sugerido:** `neon`

#### E7.2 — Bateria final completa de regressão, controles e auditoria `gzip -9`
- **Candidato:** Verificação final de toda a trilha (0 edição de código)
- **Arquivos:** apenas relatório final (nenhuma edição em `src/` ou `tools/`, salvo ajuste documental do placar final se solicitado)
- **O que muda:** executa isoladamente a suíte completa de regressão e auditoria de bytes para não estourar `< 1 h` no worker de E7.1, comparando cada gate contra o placar-base esperado da Seção 7 e os tetos `gzip -9` da Seção 3 (D1).
- **Dependências:** E7.1.
- **Prova de pronto:**
  - `npm run check && npm run build`
  - `node --import ./tools/test/_loader.mjs --test tools/test/*.test.mjs` (100% PASS)
  - `node --test tools/low-poly/test/*.test.mjs` (126/126 PASS)
  - `node tools/gauntlet/integra-rodada.mjs --sem-build --sem-capturas`
  - `node tools/gauntlet/q5-rodada.mjs`
  - `node tools/gauntlet/q4-rodada.mjs`
  - `node tools/gauntlet/q6-rodada.mjs`
  - `node tools/gauntlet/q24-rodada.mjs --so-r4`
  - `node tools/gauntlet/tracefarm-r4-rodada.mjs --modo=completo --sem-build`
  - `node tools/gauntlet/qualidade-rodada.mjs`
  - `node tools/gauntlet/auditar-bytes.mjs` (tabela final `gzip -9` dentro dos tetos vigentes de D1)
- **Risco:** Baixo — etapa dedicada de validação em Chrome D3D11 + auditoria.
- **Modelo sugerido:** `hydrogen`

---

## 5. Colisões com a branch `galeria-navbar` e ordem decidida (D3)

### Diagnóstico da branch `GUSTAVOHOOO/galeria-navbar` (base de inspeção da Onda 0b)
Por decisão do dono (26/11, **Decisão D3**), a `galeria-navbar` **não espera mais** as Ondas 1–7: ela termina e entra na `main` **antes** do início da Onda 1 deste plano. A análise abaixo serve como **mapa de inspeção da Onda 0b (`E0.2`)**, quando este plano será rebaseado sobre a `main` pós-navbar:

Em sua versão avaliada (base `6a9af92`, parcial R3 em `docs/gauntlet/navbar/estado.md`), a `galeria-navbar` tocava **30 arquivos em `src/`**, incluindo:
- Arquivos esperados da navbar (`navbar.ts`, `roteador.ts`, `modo-quarto.ts`, `gestos.ts`, `historico.ts`, `logo-header.ts`, `regua-movel.ts`, `global.css`, `Header.astro`, `MenuObras.astro` removido, `NavegacaoQuarto.astro`);
- `ponte-quarto.ts` (novo — expondo tuplas posicionais em `window.__wrPonte` com `a[5]` e `s[0..15]`), `navegacao/{index,interface,poses,teclado,tipos}.ts`, `quarto.ts`, `telemetria.ts`, `rotas/{ciclo-pagina,palco-ciclo,passagem}.ts`;
- Commit `94894da` (golf de 21 arquivos da splash e rotas para caber na reserva de `+4.077 B`).

### Mapa de atenção arquivo a arquivo para a Onda 0b

| Arquivo tocado pela `galeria-navbar` | Etapas deste plano que precisam conferência na Onda 0b | Intensidade do impacto | O que a Onda 0b deve conferir/ajustar |
|---|---|---|---|
| `src/styles/global.css` | **E2.2** (C5) | **Alta** | Regras CSS da navbar e paisagem compacta a consolidar em `ChromeQuarto` |
| `src/components/NavegacaoQuarto.astro` | **E2.2** (C5) | **Alta** | Integração com barra móvel / `regua-movel.ts` e vars de área útil |
| `src/scripts/interface/navbar.ts` | **E3.2** (C5) | **Alta** | Menu de obras/drawer novo, `proibH`, e prioridade de `Esc` |
| `src/scripts/interface/regua-movel.ts` *(novo)* | Consome **E2.2** | **Baixa** | Verificar imports/hooks com `NavegacaoQuarto.astro` e `ChromeQuarto` |
| `src/scripts/interface/ponte-quarto.ts` *(novo)* | **Fora do plano (D3)** | **Observação** | **Nenhuma etapa cria o seam substituto de `window.__wrPonte` agora**; apenas garantir não quebrar seus chamadores em E2.1/E5.2/E6.1 |
| `src/scripts/quarto/logo-header.ts` | **Nenhuma etapa** | **Zero** | Livre de conflito |
| `src/scripts/quarto/modo-quarto.ts` | **E1.3, E2.1, E3.1, E4.2, E5.2, E6.1** | **Alta** | Atualizar números de linha de `armarPre`, `CicloQuarto`, `PreaquecimentoGpu` e `ponte-quarto` |
| `src/scripts/quarto/navegacao/gestos.ts` | **E3.2, E4.2, E6.1** | **Média** | Atualizar pontos de verificação do menu aberto e pré-captura |
| `src/scripts/quarto/navegacao/historico.ts` | **E7.1** (C3) | **Alta** | Conferir interação com `roteador.ts` pós-navbar antes de unificar em `AdaptadorHistorico` |
| `src/scripts/rotas/roteador.ts` | **E4.1, E5.1b, E7.1** | **Alta** | Atualizar linhas base para extração de `TransicoesRota` |
| `src/scripts/rotas/{palco-ciclo,passagem,ciclo-pagina}.ts` | **E1.2, E2.2, E3.1, E4.1** | **Média** | Conferir assinaturas alteradas pela navbar |
| `src/scripts/quarto/navegacao/{index,interface,poses,teclado,tipos}.ts`, `quarto.ts`, `telemetria.ts` | **E1.3, E2.1, E2.2, E3.2, E5.2, E6.1** | **Média/Alta** | Reindexar todas as linhas citadas após o merge da navbar |
| Arquivos de `splash/*` | **E3.1** (`splash/controlador.ts`) | **Conferir** | Checar se `94894da` entrou na `main` e atualizar referências de `splash/controlador.ts` |

### Conflitos entre etapas paralelas (verificação pós-ajustes: 0 conflitos)

| Onda | Etapas paralelas | Disjunção verificada | Travas explícitas |
|---|---|---|---|
| **Onda 0 / 0b** | Sequencial (`E0.1 → E0.2`) | — | `E0.2` só roda após `galeria-navbar` na `main` |
| **Onda 1** | `E1.1`, `E1.2`, `E1.3` | **0 arquivos em comum** | `E1.2` **proibida** de editar `passagem-tracefarm.ts` |
| **Onda 2** | `E2.1`, `E2.2`, `E2.3` | **0 arquivos em comum** | `E2.2` **proibida** de alterar o tipo tupla `AreaUtilQuarto` e lógica de morph de `passagem-tracefarm.ts`; `E2.1` **proibida** de editar `obras/*` |
| **Onda 3** | `E3.1`, `E3.2` | **0 arquivos em comum** | `E3.2` **proibida** de editar `modo-quarto.ts:331` (reservada para `E4.2`) |
| **Onda 4** | `E4.1`, `E4.2` | **0 arquivos em comum** | `E4.1` **proibida** de editar `modo-quarto.ts` |
| **Onda 5** | `E5.1a` (`rotas/*`), `E5.2` (`quarto/*`) | **0 arquivos em comum** | `astro.config.mjs` intacto (D1/D2) |
| **Onda 6** | `E5.1b` (`rotas/*`), `E6.1` (`quarto/*`) | **0 arquivos em comum** | Separação total entre `rotas/` e `quarto/` |
| **Onda 7** | Sequencial (`E7.1 → E7.2`) | — | `E7.2` não edita código |

---

## 6. Decisões fechadas pelo orquestrador (26/11)

Todas as 4 decisões estratégicas estão **fechadas** para execução deste plano (não são mais perguntas abertas):

- **D1 — Orçamento de bytes `gzip -9` e proibição de `mangleProps`:**
  **Decisão:** manter o teto de bytes atual (`45.150 B` Home crítico direto; `292.149 B` Total 3D Fase 3 Base). **Sem `mangleProps`/mangle no build** (`astro.config.mjs` sem Terser/mangle de propriedades, preservando nomes do Three/sabotagens). **Se alguma etapa estourar o teto, ela PARA e reporta**; mudar o teto é decisão exclusiva do dono.
- **D2 — `LineMaterial.js` em `astro.config.mjs` × `linhas.ts`:**
  **Decisão:** **não fazer D2-A.** `astro.config.mjs` fica intacto agora (`0 B` de custo, Sonda 4 `lineMaterialFailLoud` de `q24` preservada); **D2-B** (substituir `LineMaterial` + `onBeforeCompile` por `ShaderMaterial` próprio em `src/scripts/quarto/linhas.ts`) vira **tarefa futura separada, fora deste plano**.
- **D3 — Sequência com a branch `galeria-navbar` e `window.__wrPonte`:**
  **Decisão:** a navbar **NÃO espera mais** — por ordem do dono (26/11), a navbar nova (`galeria-navbar`) termina e entra na `main` **antes** deste plano. Antes da Onda 1, a etapa **Onda 0b (`E0.2`)** rebaseia este plano sobre a `main` com a navbar nova: confere quais arquivos e linhas citados mudaram e atualiza as etapas (**E2.2** e **E3.2** são as mais afetadas). Fica registrado também que **nenhuma etapa deste plano cria ainda o seam tipado de câmera/vitrine que substitui `window.__wrPonte`**.
- **D4 — Suíte rápida de testes unitários Node (`tools/test/*.test.mjs`):**
  **Decisão:** **aprovado**, viabilizado pelo loader TS da **Onda 0 (`E0.1`)** em `tools/test/_loader.mjs` via `module.registerHooks` e executado via `node --import ./tools/test/_loader.mjs --test tools/test/*.test.mjs` (`0 B` no `dist/`).

---

## 7. Placar-base esperado dos gauntlets (baseline `4417687` / `3417b02`)

Referência oficial extraída de [`docs/gauntlet/integra/parte-6.md`](gauntlet/integra/parte-6.md) §6 (sujeita apenas à revalidação pós-navbar na Onda 0b). **Nenhum worker deve perder tempo depurando FAILs pré-existentes listados abaixo; porém qualquer FAIL novo fora desta lista é regressão bloqueante:**

| Suíte / Gate | Placar-base esperado | FAILs pré-existentes documentados (não são regressão nova) |
|---|---|---|
| `npm run check && npm run build` | **PASS** | `0 errors, 0 warnings` |
| `node --test tools/low-poly/test/*.test.mjs` | **126/126 PASS** | Nenhum |
| `integra-rodada.mjs --sem-build --sem-capturas` | **10/10 PASS (`a–j`)** | Nenhum |
| `tracefarm-r4-rodada.mjs --modo=completo --sem-build` | **PASS (`FINAL=PASS`)** | Nenhum (`erros = 0`, `warnings = 0`) |
| `q6-rodada.mjs` | **9/10 PASS** | `checkBuildBytes` (soma todos os `_astro/*.js`, incluindo chunks sob demanda). *(Revalidar placar após Onda 0b.)* |
| `q5-rodada.mjs` | **9/11 PASS** | `checkBuildBytes` (teto antigo `8 KB`) e pico `ida-0` sob CPU 4× (`307,9/365,9 ms`). |
| `q2-rodada.mjs` | **8/11 PASS** (`checkBuildConsole: PASS`) | `descidaIgualQ1` (`2,5755%` vs `main`), `headerFinalECls` (`0,3689%/0,9528%`) e `semEngasgo4x` (`mob` PASS `49,8 ms <= 50`; `desk` `66,4 ms` em 1 quadro na chegada do chunk sob CPU 4×). |
| `qualidade-rodada.mjs` | **19/25 PASS** | `desktopIntacto` (vs `2b0bbc9` pré-Q24), `bytesHome` (+38 KB com chunks sob demanda), `celularEntradaEParado`/`r3LigacaoNavegacao`/`r4ExcecaoNoVoo` (`qualidade × morph` lê `canvas.width` `585` durante morph `1,55 s` da TraceFarm sem esperar `dataset.wrPassagem !== '1'`) e `comparacaoFullSize390` (razão de linhas `0,679` pelas cores do mini-mundo na vitrine). |
| `q24-rodada.mjs --so-r4` | **3/4 PASS** | `primeiraTelaAFrio` (Sonda 2 — `compileAposTroca = 0`, `maxRafEntrada <= 50 ms`, `carregAposR1 <= 120 ms` e `animando <= 130 ms` passam; `r0→r1` e `FCP` oscilam por cold-boot GPU D3D11 no Windows). |
| `q24-rodada.mjs` (completa) | **12/14 PASS** | `primeiraTelaAFrio` (Sonda 2, acima) e `poseFinalVsBaseline` (`foraMascaraDiffPx = 250 px` da sombra do passaporte em código sobre o piso vs `49927cd`; `portaDiffPx = 0`). |

---

## 8. Riscos gerais

1. **Regressão silenciosa de chunk splitting (vazamento para 1ª tela ou rota de Obra):** importar `modo-quarto.ts`, `quarto.ts`, `palco.ts`, `three`, `navegacao/poses.ts`, `exposicao-scroll.ts` ou `passagem-tracefarm.ts` estaticamente a partir de `rotas/`, `ciclo-quarto.ts`, `chrome-opacidade.ts` ou `obras/registro.ts` quebraria a regra de `0 B` da Exposição no Quarto e `0 B` de Three.js em link direto para Obra (`/obras/*`), ou inflaria o pacote crítico da home. *Mitigação:* `node tools/gauntlet/auditar-bytes.mjs` obrigatório ao fim de toda etapa.
2. **Desalinhamento pós-merge da `galeria-navbar`:** como a navbar entra na `main` antes da Onda 1 (D3), arquivos e linhas citados em `modo-quarto.ts`, `navegacao/*`, `roteador.ts`, `navbar.ts`, `NavegacaoQuarto.astro` e `global.css` podem deslocar. *Mitigação:* **Onda 0b (`E0.2`)** obrigatória antes de despachar a Onda 1.
3. **Erosão do orçamento de bytes sem `mangleProps` (D1):** a margem líquida é estreita e não há mangle de build nem economia/gasto de D2-A. *Mitigação:* medição via `auditar-bytes.mjs` em **toda etapa** e regra estrita de **parar e reportar** em caso de estouro, além de manter fora tuplas matemáticas de curva (`PoseCameraNavegacao`, `EstadoAvaliadoViagem`, `CurvaViagemCamera`).
4. **Quebra de sabotagens acopladas a regex ou linhas literais (`q5`, `q6`, `qualidade`):** mutar o alvo errado em `qualidade.ts` ou mover código sem atualizar a regex da sabotagem gera falso FAIL. *Mitigação:* âncoras literais congeladas em **E2.3** e regra explícita de atualização equivalente + declaração obrigatória em **E2.2**, **E3.2** e **E5.1b**.
5. **Risco de acoplamento acidental na espera da nova TraceFarm:** durante E1.1 e E1.2, qualquer melhoria estética, de fluxo ou remoção das mutações em `quarto.scene.children` dentro de `passagem-tracefarm.ts` / `passaporte-3d.ts` seria retrabalho. *Mitigação:* tocar nesses arquivos exclusivamente para plugar `Palco.emprestarRenderizacao` (E1.1), proibindo E1.2 de editar `passagem-tracefarm.ts`.
6. **Conflito de contexto em arquivos grandes (`quarto.ts` 948 L, `roteador.ts` 862 L, `modo-quarto.ts` 842 L, `vitrines/index.ts` 883 L):** nenhum worker edita dois desses arquivos grandes simultaneamente sem **seam** fechado; divisão de E5.1 em `E5.1a`/`E5.1b` e separação da bateria em `E7.2` mantêm cada worker em `< 1 h` e `<= 45%` de contexto.
7. **Validação final em celulares reais (iPhone 13 e Redmi Note 9S):** conforme [`docs/decisoes-galeria.md`](decisoes-galeria.md), nada é marcado como aprovado em celular sem rodada final nos aparelhos físicos via túnel temporário após a conclusão de **E7.2** (especialmente por causa de E1.1 DPR/WebGL, E2.2 `visualViewport`, E4.2 gestos e E5.1b/E7.1 BFCache/histórico).
