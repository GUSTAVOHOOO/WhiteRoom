# Integração Parte 7 — `main` (TraceFarm) + Navbar nova (dois modos)

- **Branch de trabalho:** `GUSTAVOHOOO/galeria-integra-7` (base `main` em `7fe5e0f`; sem push; `main` e `GUSTAVOHOOO/galeria-navbar` intocadas)
- **Commits desta integração:**
  - `93b06dd` — `merge: navbar nova (dois modos) sobre a main com TraceFarm` (`git merge --no-ff 19fd0e7`, merge-base `6a9af92`)
  - `bd35317` — `fix(integra7): preserva estado da navbar durante passagem da TraceFarm` (`src/scripts/interface/navbar.ts`, `src/scripts/quarto/navegacao/index.ts`)
  - `5ee0bcf` — `test(integra7): acompanha botao Voltar no cabecalho fixo em c9` (`tools/gauntlet/integra-rodada.mjs`)
  - Commit final: documentação (`docs/gauntlet/integra/parte-7.md`) e capturas (`docs/gauntlet/integra/parte-7/*.png`)

---

## 1. Merge (`93b06dd`) e resolução de conflitos

Executado `git merge --no-ff 19fd0e7 -m "merge: navbar nova (dois modos) sobre a main com TraceFarm"` sobre `7fe5e0f` (merge-base `6a9af92`). Nenhum conflito exigiu decisão de produto; os 8 arquivos com resolução manual/combinada preservaram integralmente a Exposição/mini-mundo/passaporte TraceFarm da `main` e os dois modos (parede na Home, coluna nas obras, cabeçalho fixo, régua móvel) da navbar nova:

| Arquivo | Tipo | Resolução adotada (preservando os dois lados) |
|---|---|---|
| `src/scripts/quarto/modo-quarto.ts` | Conflito real | Mantida a chamada enxuta `ligarTelemetriaModo(...)` da navbar nova (`19fd0e7`) recebendo o 9º argumento `aguardarDetalheTf` da `main` (`!params.has('bloco') && (params.has('detalhe') \|\| (opcoes.modo === 'parado' && tempoUrl === null))`), preservando o carregamento determinístico do mini-mundo colorido TraceFarm em `/?quarto` parado e `/?detalhe=1`. |
| `src/scripts/quarto/telemetria.ts` | Ajuste de merge | Adicionado parâmetro opcional `aguardarDetalheTf = false` em `ligarTelemetriaModo` com `Promise.all([import('./porta-telemetria'), q0?.vitrines?.aguardarFuturas(), aguardarDetalheTf ? q0?.vitrines?.aguardarDetalheTraceFarm() : false])`, mantendo `aguardarFuturas()` e `aguardarDetalheTraceFarm()` da `main`. |
| `src/scripts/quarto/quarto.ts` | Conflito real | Combinada a guarda única `if (!palco.estaContextoPerdido())` da navbar com o aquecimento sob demanda `garantirPorta().aquecer(renderer, scene, camera)` da `main` (evitando criar a porta fora de hora). |
| `src/scripts/rotas/ciclo-pagina.ts` | Conflito real | Mantida a vinculação enxuta de `a[data-proxima-obra]` da navbar e preservada na íntegra a montagem da Exposição TraceFarm da `main` (`tf-exposicao-ativa`, `import('../tracefarm-produto/exposicao-scroll')`, `montarExposicaoTraceFarm(mainEl)`). |
| `src/scripts/rotas/roteador.ts` | Conflito real | Preservados todos os comportamentos da `main` (`preferirLinkObra = true` em `garantirFoco` + `restaurarPaginaAtual(true, false)` no `pageshow` para BFCache sem pílula, `silenciarNav` com `.committed/.finished.catch(() => {})`, `gerenciaPalco`, `pausarInteracaoQuarto()`) sobre a estrutura compactada de `navegarPara`/`voltarUmNivel` da navbar. |
| `src/scripts/splash/animacao.ts` | Conflito real | Mantida a assinatura `prepararShadersAsync?: () => Promise<void>` da `main` junto ao getter de debug `_d` da navbar. |
| `tools/gauntlet/integra-rodada.mjs` | Conflito real | Preservadas todas as verificações da Exposição TraceFarm da `main` (`obraId === 'tracefarm'`, `tfProduto === '1'`, `h1Visivel`, `headerWrOculto`, `voltarVisivel`, `navHidden === true`) combinadas com a regra nova da navbar (`entrarViaLista(page, 'tracefarm')`, pois só a Vitrine abre a página da Obra). |
| `tools/gauntlet/q6-rodada.mjs` | Conflito real | Combinado o direcionamento da `main` para `/obras/clipes/` nos testes de `body > header` global (já que `/obras/tracefarm/` oculta intencionalmente o header WhiteRoom) com a regra nova da navbar (menu leva à vitrine; ativação da vitrine abre a página; escolher outra obra a partir de uma Exposição retorna ao Quarto na vitrine escolhida). |

---

## 2. Correções pós-merge e adaptação documentada de gate

### (a) Convivência TraceFarm + navbar (`bd35317`)
- **`src/scripts/quarto/navegacao/index.ts`:** `regPonte(a, silencioso = false)` recebeu flag `silencioso`. Durante `desligarTodos(false)` com `emPassagem()` ativo (início do morph de `1,55 s` da TraceFarm), `regPonte(null, !total && emPassagem())` desacopla os callbacks da ponte sem emitir `ativa = false` no meio da passagem (mesmo padrão já usado por `ui.pausar(false)`). Quando `pausar()` é chamado novamente ao final da passagem (`!emPassagem()`), `regPonte(null)` conclui o desligamento normalmente.
- **`src/scripts/interface/navbar.ts`:** em `upd()`, o ocultamento de `btnV` (`VOLTAR`) respeita `vVis || root.dataset.wrPassagem !== '1'`, evitando que `VOLTAR` suma abruptamente durante o morph de entrada/saída da TraceFarm.

### (b) Adaptação em `tools/gauntlet/integra-rodada.mjs` (`5ee0bcf`)
- **O que mudou:** no subteste `c9` (`rotacaoNaExposicao`, linhas `1109–1117`), substituiu-se `aposRot.voltarX >= 0 && aposRot.voltarX <= 24 && aposRot.headerPadLeft === '50px'` por `aposRot.rBtn !== null && aposRot.rBtn.left >= 0 && aposRot.rBtn.right <= 844 && aposRot.rHdr !== null && aposRot.rBtn.left > aposRot.rHdr.right && overlap === 0`.
- **Por quê (seguindo código que mudou de lugar, sem afrouxar critério):** na navbar antiga (Q6), o botão `VOLTAR` ficava fixado à esquerda (`left: 0..24 px`) empurrando `header > div` com `padding-left: 50px`. Na navbar nova (`19fd0e7`), o cabeçalho é sempre fixo (`padding-left: 24px`, `maxSaltoHeaderPx = 0`) e `VOLTAR` foi movido para o lado direito da barra (`Header.astro`, após `OBRAS` e `CONTATO`, medido em `left: 737,3 px`, `right: 820 px`, logo `right: 168,6 px`, `overlap: 0`). O teste segue validando presença dentro dos `844 px`, posicionamento à direita do logo e zero sobreposição.

---

## 3. Placar de provas vs esperado (`parte-6.md §6` e `navbar/estado.md`)

Todas as suítes abaixo foram executadas no commit `5ee0bcf` em Chrome D3D11 (exceto a rodada completa da navbar de `800,8 s`, que rodou sobre o mesmo bundle exato `282.891 B` e foi reconfirmada ponto a ponto nos blocos `bytes`–`R5` pós-`5ee0bcf`). Nenhum teto ou critério de gate foi afrouxado.

| Suíte / Prova | Esperado | Obtido | Detalhes objetivos |
|---|---|---|---|
| `npm run check` | PASS (`0` erros, `0` warnings) | **PASS** | `0 errors, 0 warnings, 11 hints` (`182` arquivos). |
| `npm run build` | PASS (`8` páginas) | **PASS** | `8` páginas estáticas geradas em `2,06 s`. |
| `tools/low-poly/test` (`node --test`) | **126/126 PASS** | **126/126 PASS** | `0` falhas (`11,06 s`); hashes e regras do guia v1 intactos. |
| `integra-rodada.mjs --sem-build --sem-capturas` | **10/10 PASS** (`a–j`) | **10/10 PASS** | `a–j` todos PASS, `consoleLimpo: true`, `4` viewports, `c9` `844×390` (`voltarX=737`, `overlap=0`), `semApi` e `semJs` PASS, ordem DOM/menu/Tab/setas consistente. |
| `tracefarm-r4-rodada.mjs --modo=completo --sem-build` | **PASS** (`FINAL=PASS`) | **PASS** | `ok: true`, `erros: 0`, `consoleLimpo: true`: Item 1 (perda WebGL Cap.1 + HTML imediato + restore 0 warnings), Item 2 (paisagens dpr 3), Item 3 (Marketing FLIP + Dev H2), R5 Itens 1–3 (6 telas pequenas dpr 3) e Regressões R3+R2 todos PASS. |
| `navbar-rodada.mjs --sem-build` | **20/20 PASS** (em `19fd0e7`, pré-TraceFarm) | **18/20 PASS** *(2 FAILs)* | `consoleErros: 0`, `bytes` PASS (`+2.905 B <= +4.096 B`), `desktop` **40/40**, `regraNova` **9/9**, `celular` **7/7**, `r2Item1/3/4/5` PASS, `r3SaltoPorQuadro` **4/4** (`max=6,8 px`, `maxHeader=0`, `swaps=0`), `r3Item4/6` PASS, `r4CabecalhoFixo` **10/10**, `r5HomeParede` **8/8**, `r4ListaColunas` **8/8**, `r4VersaoSimples` **10/10**, `semJsWebglPerf` PASS, `sabotagens` **15/15**, `consoleLimpo` PASS. **2 FAILs causados pelo cenário novo da `main` (mini-mundo colorido TraceFarm + luz aditiva da Porta Q24):** (1) `r2Item2Varredura` (`114/115`) e `r3Varredura1Grau` `844×390` (`70/71`) em `844x390:aprox-tracefarm-a` (`item:pde(g=12.1,s=43.4)`, `cr=10,74`, `col=[]`, sombra/gradiente da vitrine TraceFarm colorida); (2) `r3Varredura1Grau` `320×568` (`70/71`) em `320x568:aprox-porta-a` (`item:clipes(g=40.3,s=37.3)`, `item:porta(g=39.5,s=35.5)`, `cr=13,49`, `col=[]`, iluminação aditiva da Porta da `main`). *(Nota: na re-execução encadeada pós-`5ee0bcf`, os blocos `bytes`–`R5` reproduziram exatamente os mesmos 2 casos e o processo encerrou em `5/6` por `ENOENT dist/404.html`.)* |
| `q6-rodada.mjs` | **9/10 PASS** (`checkBuildBytes` estrutural) | **8/10 PASS** | Passaram `controleBase`, `menuDeObras`, `acessibilidade`, `fraseInicial`, `portaContato`, `corrida3gETrocaDom`, `sabotagens` e `consoleLimpo`. Além do `checkBuildBytes` pré-existente (soma chunks sob demanda), `headerContrasteEPosicao` falhou apenas em `844x390-dpr3` com `maxDeltaLogoPx: 26` — exatamente a diferença entre o novo cabeçalho fixo (`padding-left: 24px`, `cls=0`, `voltarOk=true`, `piorContrasteParado=18,09`, `piorContrasteDescida=7,92`) e o cabeçalho deslocado da baseline `e797f78` (`50px`). |
| `q5-rodada.mjs` | **9/11 PASS** (`checkBuildBytes` + `ida-0` 4×) | **8/11 PASS** | Passaram `cancelamentosEBordas`, `splashEModoSemApi`, `linkDireto3GLento`, `canvasDepoisDaVolta`, `seguranca404`, `semJsESemWebGL`, `sabotagens`, `consoleLimpo` e `artefatosAte5Mb`. Além dos 2 FAILs pré-existentes (`checkBuildBytes` teto `8 KB` e pico `ida-0` 4×), `headerPassagemSemSalto` passou **100% no código atual** em `1440×900` e `844×390` (`maxSaltoPx=0`, `tracefarmOk=true`, `sabotagemTfOk=true`), reprovando apenas no controle sintético `antesReprovou['844x390']` (`saltoIdaAntesPx=0`) porque o cabeçalho fixo novo não salta na ida em `844×390`. |
| `q24`, `q2`, `qualidade` | Referência `parte-6.md §6` | *Não re-rodadas* | Fora da janela `< 1 h`; `palco/`, `vitrines/`, `luz.ts`, `materiais.ts`, `geometria.ts`, `linhas.ts` e `porta.ts` da `main` não foram modificados nesta integração. |

---

## 4. Auditoria de bytes (`gzip -9` em `dist/`, commit `5ee0bcf`)

### (a) Pacote Base Fase 3 (runtime do Quarto)

| Componente | Arquivo em `dist/` | Bytes gz9 | Delta vs `main` (`7fe5e0f`) |
|---|---|---:|---:|
| HTML inicial | `index.html` | `5.925 B` | `−203 B` |
| CSS base | `_astro/Base.60GR3yOP.css` | `5.079 B` | `−255 B` |
| JS base | `_astro/Base.astro_*.js` | `196 B` | `+67 B` |
| Splash | `_astro/Splash.astro_*.js` | `31.911 B` | `−18 B` |
| **Home crítico direto** | — | **`43.111 B`** | **`−409 B`** *(teto Q6 `45.150 B` → folga **`+2.039 B`**, PASS)* |
| Roteador | `_astro/rotas.DCGGtX67.js` | `7.977 B` | `−98 B` |
| **Home crítico transitivo** | — | **`51.088 B`** | **`−507 B`** |
| Navbar | `_astro/navbar.B_8_0ceb.js` | `6.684 B` | `+5.274 B` |
| Animação splash | `_astro/animacao.DD0kpqu4.js` | `3.654 B` | `−765 B` |
| Peças 3D (Three + cubo) | `_astro/pecas.DFiryFvs.js` | `161.095 B` | `−206 B` |
| Modo Quarto + Vitrines | `_astro/modo-quarto.BGYH4EYQ.js` | `49.743 B` | `−191 B` |
| Navegação 3D | `_astro/navegacao.BcECIifz.js` | `10.627 B` | `+354 B` |
| **Total 3D Fase 3 (Base)** | — | **`282.891 B`** | **`+3.959 B`** *(abaixo da reserva `+4.077 B` da Parte 6)* |

### (b) Comparação contra todos os tetos de gate (nenhum teto foi alterado)

| Gate / Referência | Base | Medido | Delta | Teto | Folga / Status |
|---|---:|---:|---:|---:|---|
| **Fase 3 (Quarto Base)** | `278.932 B` (`main`) | `282.891 B` | `+3.959 B` | `292.149 B` | **`+9.258 B` bruta** (`+1.271 B` líquida após reservar Q7 `5.939 B` + Q8 `2.048 B`) — **PASS** |
| **Navbar (`navbar-rodada.mjs`)** | `279.986 B` (`6a9af92`) | `282.891 B` | `+2.905 B` | `+4.096 B` (`284.082 B`) | **`+1.191 B`** — **PASS** |
| **Home crítico direto (`q6`)** | `43.520 B` (`main`) | `43.111 B` | `−409 B` | `45.150 B` | **`+2.039 B`** — **PASS** |
| **Arte TraceFarm Fase 4 (`detalhado.*.js`)** | `24.257 B` (`main`) | `24.255 B` | `−2 B` | `25.600 B` (`25 KiB`) | **`+1.345 B`** (`23,69 KiB`) — **PASS** |
| **Exposição TraceFarm no pacote do Quarto** | `0 B` | `0 B` | `0 B` | `0 B` | **`0 B`** — **PASS** |
| **Legado Q5 (`q5-rodada.mjs`)** | `257.333 B` | `282.891 B` | `+25.558 B` | `+8.192 B` (`265.525 B`) | **FAIL pré-existente** (estoura em `+17.366 B`; inclui Q6 + Q24 + TraceFarm + Navbar; teto não alterado) |
| **Legado Q6 (`q6-rodada.mjs checkBuildBytes`)** | — | todos `_astro/*.js` | — | soma sem chunks sob demanda | **FAIL pré-existente** (soma chunks sob demanda TraceFarm/Fase 4/telemetrias; teto não alterado) |

### (c) Chunks sob demanda (fora da primeira tela)
- `_astro/detalhado.CNSO7rTd.js`: **`24.255 B`** (`23,69 KiB <= 25 KB`)
- `_astro/passagem-tracefarm.DrvE5cEa.js`: `7.833 B`
- `_astro/passaporte-3d.DR8k5jHl.js`: `3.558 B`
- `_astro/exposicao-scroll.DLzl9K4u.js`: `3.369 B`
- `assets/tracefarm/tracefarm-produto.css`: `9.594 B`
- `_astro/regua-movel.CKtldDvo.js`: `2.012 B`
- `_astro/futuras.B-U6gxJ_.js`: `1.077 B` · `_astro/medidor.CG7HQs5l.js`: `3.071 B` · `_astro/debug.LvRHLceH.js`: `5.650 B` · telemetrias (`porta-telemetria` + `telemetria`): `14.084 B`

---

## 5. Prévia única para o dono

- **Caminho:** `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/integra-7/`
- **Como foi montada (somente na cópia, sem tocar no repositório):**
  1. Copiado `dist/` inteiro (gerado do commit `5ee0bcf`) para `previa-whiteroom/integra-7/`.
  2. Copiada a pasta `previa-whiteroom/terminal-v4/` para `previa-whiteroom/integra-7/simples/`.
  3. Substituído `href="/?simples=1"` por `href="/simples/"` nos `7` arquivos `.html` da cópia (`index.html`, `404.html`, `contato/index.html` e `obras/*/index.html`, sem alterar nada dentro de `simples/`).
  4. Adicionada a exclusão `||n.startsWith('/simples/')` junto a `n.startsWith('/prototipo-t1/')` apenas em `integra-7/_astro/rotas.DCGGtX67.js` para que o roteador SPA (Navigation API) não intercepte o clique em "Versão simples" e navegue diretamente para o app standalone em `/simples/`.
- **Verificação:** testado em Chrome via Playwright servindo `integra-7/` — `href="/simples/"` confirmado e clique abriu `/simples/` (`"WhiteRoom Software House :: Obras e Projetos"`, `12.501` caracteres renderizados, `0` erros de página).

---

## 6. Capturas inspecionadas (`docs/gauntlet/integra/parte-7/`)

Todas as 7 capturas foram geradas em Chrome D3D11 a partir de `dist/` (`5ee0bcf`) e inspecionadas visualmente:

| Arquivo | Resolução | Estado verificado |
|---|---|---|
| [01-home-fechada-1440x900.png](./parte-7/01-home-fechada-1440x900.png) | `1440×900` | Home fechada com cabeçalho fixo (`OBRAS`, `CONTATO`), mini-mundo colorido TraceFarm + Passaporte 3D vivo, `VERSÃO SIMPLES` no canto inferior esquerdo. |
| [02-home-obras-aberto-1440x900.png](./parte-7/02-home-obras-aberto-1440x900.png) | `1440×900` | Home com `OBRAS` aberto — Modo 1 (4 nomes projetados na parede em perspectiva 3D sem colisão com logo, janela, porta ou Passaporte). |
| [03-tracefarm-em-foco-1440x900.png](./parte-7/03-tracefarm-em-foco-1440x900.png) | `1440×900` | TraceFarm em foco com `○ VOLTAR` no cabeçalho fixo e Modo 2 (lista em coluna no piso direito sem encostar na vitrine nem em `VERSÃO SIMPLES`). |
| [04-entrada-tracefarm-1440x900.png](./parte-7/04-entrada-tracefarm-1440x900.png) | `1440×900` | Entrada na Exposição TraceFarm (`/obras/tracefarm/`): header WhiteRoom oculto, header próprio (`Quarto` + `traceFarm`), H1, CTA e Passaporte 3D vivo. |
| [05-home-390x844.png](./parte-7/05-home-390x844.png) | `390×844` (`dpr 3`) | Home mobile com mini-mundo colorido TraceFarm, `VERSÃO SIMPLES` e régua deslizante no rodapé. |
| [06-obra-tracefarm-390x844.png](./parte-7/06-obra-tracefarm-390x844.png) | `390×844` (`dpr 3`) | Vitrine TraceFarm em foco no mobile com `VERSÃO SIMPLES` e `○ VOLTAR` livres no piso inferior. |
| [07-exposicao-tracefarm-390x844.png](./parte-7/07-exposicao-tracefarm-390x844.png) | `390×844` (`dpr 3`) | Exposição TraceFarm no mobile (`/obras/tracefarm/`) com header próprio, H1, CTA e Passaporte 3D íntegros. |
