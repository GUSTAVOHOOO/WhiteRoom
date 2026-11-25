# Crítica — Integração Fase 3, Parte 2, Rodada 2 (`Q4 + Q5` sobre Home Unificada)

**Veredito:** **PASS — 9,0 / 10** *(PASS exige ≥ 8,5 e nenhuma falha que o visitante perceba; todas as 4 falhas da rodada 1 foram resolvidas na causa raiz, 0 defeitos visuais ou funcionais percebidos pelo visitante na condução direta, `integra-rodada.mjs` PASS 8/8 e 7 pares A/B confirmam ausência de regressão real de quadro).*

- **Alvo:** `GUSTAVOHOOO/galeria-integra` (`462981d`) | **Rodada 1:** `571fbec` (7,8) | **Base sem navegação:** `04dde46`
- **Porta:** `4431` | **`git status --short`:** limpo (nenhuma edição no repositório)
- **Nota sobre Q24 antiga:** os 6 avisos WebGL `X4000`, `chegadaIdentica` e o peso extra da Q24 em `modo-quarto` (`48.120 B`) pertencem à branch da Q24 e são apenas citados sem contar contra esta entrega.

---

## Fase 1 — Análise estática (`571fbec..462981d`)

### 1. As 4 falhas da rodada 1 e a trava de pedido único por Passagem
1. **Falha 1 (CRÍTICA — `Escape` durante a Passagem de volta pulava nível):** **consertada na causa.**
   - [roteador.ts:789-800](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L789-L800) (`keydown` de `Escape`) e [roteador.ts:568-585](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L568-L585) (`voltarUmNivel`) bloqueiam o disparo quando `navegacaoEmCurso || travaPassagem !== null || root.dataset.wrPassagem === '1'`.
   - O ouvinte `navigate` centraliza a trava única em `travaPassagem` ([roteador.ts:171, 645-679, 691-737](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L645-L679)): bloqueia `traverse` além de `idxTrava` (`destIdx < idxTrava`) e `push` redundante para `/` durante a Passagem (`preventDefault()` quando cancelável ou rebote via `traverseTo(chaveAlvo)` + `armarRebote`/`aguardarRebote`), além de segurar `2x/3x history.back()` coalescido a 0 ms (`destIdx < origEntry.index - 1`).
   - [historico.ts:43-52](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/historico.ts#L43-L52) guarda `onPop` com `emPassagem()` (`interface.ts:5`).
   - **A trava nunca fica presa?** Todos os caminhos de saída da troca limpam `travaPassagem = null` e `delete root.dataset.wrPassagem`:
     - *Erro de rede:* `catch` de `buscarDocumento` ([roteador.ts:461-464](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/rotas/roteador.ts#L461-L464)) chama `cairParaCargaNormal()` (`:441-454`), zerando `travaPassagem = null` antes de `location.assign`.
     - *Cancelamento:* `encerrarAbortado()` (`:426-439`) e a restauração de mesmo caminho (`:344-367`, com `setTimeout(120)` + `aguardarRebote()`) zeram `travaPassagem = null`.
     - *Aba oculta:* `passagem.ts` usa `requestAnimationFrame`; ao voltar a ficar visível, `agora - inicio >= dur` fecha `f = 1`, resolve `promessaTroca`/`promessaFim` e chega a `:543` (`travaPassagem = null`); navegações no intervalo abortam via `cancelarNavegacaoAtiva()`.
     - *bfcache (`pageshow persisted`):* `:760-787` cancela a passagem ativa, chama `concluirRebote()`, zera `travaPassagem = null`, `navegacaoEmCurso = false` e restaura a página.
     - *Passagem interrompida / rebote:* `abortarLocal` (`:375-390`) ignora aborto do próprio rebote (`rebatendoParaChave !== null`) e aplica janela de `80 ms` para aborto externo real; se `traverseTo` falhar, `catch { concluirRebote(); }` (`:211-214`) impede travamento de `promessaRebote`.
2. **Falha 2 (ALTA — pico de `91,5 / 99,9 ms` em CPU 4× aos `4,34 s`):** **consertada na causa** em `a2edff9` + `e95062f`:
   - Remoção do loop síncrono `for (const inst of st.a) poseCache(inst)` em [navegacao/index.ts:170-176](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/index.ts#L170-L176) (mantendo cálculo preguiçoso sob demanda).
   - Remoção de `agendarAquecimentoTipografia()` em `roteador.ts` (forçava layout `void box.offsetHeight` pós-chegada).
   - Adiamento de `carregarNav()` em `350 ms` na entrada (`t = 2,60 → 2,95 s`) em [modo-quarto.ts:348-358](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/modo-quarto.ts#L348-L358), tirando a concorrência do quadro de troca.
3. **Falha 3 (MÉDIA — estouro oculto de `+902 B` no crítico, déficit na Fase 3 e divergência de ordem):** **crítico e ordem única consertados na causa; sobra total 3D limitada pelo piso sem Q24.**
   - Home crítico medido diretamente em `dist/` com `gzip -9`: `index.html` (`5.650 B`) + `Base.css` (`4.570 B`) + `Base.js` (`64 B`) + `rotas.js` (`7.563 B`) + `Splash.js` (`31.913 B`) = **`49.760 B` gz** (`+7.966 B <= 8.192 B` sobre `41.794 B`, folga de `226 B`).
   - Home total 3D real: `49.760` + `animacao.js` (`4.298 B`) + `pecas.js` (`169.763 B`) + `modo-quarto.js` (`48.120 B`) + `navegacao.js` (`9.496 B`) = **`281.437 B` gz** (`+24.104 B` sobre `257.333 B`, restando **`10.712 B` / `10,46 KB`** até o teto Fase 3 de `292.149 B` para Q6+Q7+Qualidade `14 KB` enquanto a Q24 não enxugar).
   - `OBRAS_LANCAMENTO` (`src/data/obras.ts:18`) agora deriva de `COMPOSICAO_C`.
4. **Falha 4 (MÉDIA — cegueiras de `integra-rodada.mjs` e retry no pulo):** **consertada na causa** (`f9aa7e4`, `257ca6d`, `6cb350a`):
   - `item-a 1440×900` usa `/?gate` e mede `poseAntes`/`aposVolta1` reais; `c8` testa Quarto vivo + Exposição sem corrida de 1 quadro; `item-e` amostra `[data-nav-barra-movel]`; `c10` testa falha/retry de `navegacao.js` no mesmo clique de pulo (`modo-quarto.ts:419`); `g` cobre 39 casos Esc/Voltar; `h` cobre ordem única.

### 2. Adiamento de `poseCache`/`carregarNav` (`a2edff9`) e retorno a `syncUi`/ativação imediatos (`e95062f`)
- **Toque/teclado/clique cedo:** `syncUi()` imediato em [navegacao/index.ts:578](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/navegacao/index.ts#L578) garante `[data-nav-barra-movel]` visível antes de qualquer chamada a `ui.area()`/`poseCache(inst)` (evita fallback `72 px` → pose idêntica com `distPose = 0`). `pularAnimacao()` (`modo-quarto.ts:419`) cancela o timer de `350 ms` e dispara `carregarNav()` imediatamente. Enquanto `navegacao.js` baixa, `armarPre()` ([modo-quarto.ts:225-289](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/modo-quarto.ts#L225-L289)) captura `pointerdown`/`pointerup`/swipe/`wheel`/setas/`Enter` e entrega `pend` para `criarNavegacaoQuarto`.
- **Lacuna pequena observada:** `armarPre()` não escuta `focusin` nem `click`. Se o visitante usar `Tab` para focar `<a data-obra-link>` *enquanto* `navEstado === 'carregando'` (ex.: 3G lento logo após pular a chegada), a etiqueta `[data-nav-etiqueta][data-foco="1"]` não acende para aquele foco inicial até o próximo `Tab`, e um `.click()` sintético/leitor de tela antes do carregamento segue o `<a>` direto para a Exposição em vez de aproximar. Além disso, em `390×844` na chegada normal sem cache, quando `headerLogoPronta === '1'` acende em `4,34 s`, `navEstado` ainda pode estar por alguns milissegundos em `'carregando'` devido ao atraso de `350 ms` em `carregarNav()`.

### 3. Auditoria de `4e0d8fe` (peso)
- Auditadas todas as 19 alterações linha a linha:
  - `@import 'tailwindcss' source(none)` + `@source` em `components`/`layouts`/`pages` (excluindo `prototipo-t1.astro`, que usa `<style>` próprio e é fora do roteador): busca em `src/scripts/` confirmou **0** classes utilitárias Tailwind geradas por scripts TS.
  - Remoções de `obterPalcoExistente` (`palco/index.ts`), `obterQuartoAtivo()` (`modo-quarto.ts`) e flag inerte `forcar` (`splash/controlador.ts`): confirmadas 0 referências no repo.
  - Textos acessíveis (`role="progressbar"`, `aria-valuenow`, `aria-label`, `h1`, `Voltar ao Quarto`), segurança do 404 (`m.querySelector('code')!.textContent = pathname` com HTML estático em `roteador.ts:139-140`), `try/catch` (agora mais seguro via `descartarSeguro`), timers de rede e fallback HTML foram preservados integralmente.

### 4. Auditoria de `6cb350a` e os gates
- **Alguma sonda, espera, tolerância ou limite afrouxado?** Não. Nenhuma constante de folga, margem, ângulo, duração, frame time, `chegadaIdentica` ou `X4000` foi relaxada. Em `integra-rodada.mjs:905-911`, retornar `quadrosDesenhados` dentro do mesmo `evaluate` do `ocultarAba()` eliminou corrida assíncrona de 1 rAF (tornou a sonda mais precisa). Em `q5-rodada.mjs`, interceptar `rotas*.js` em vez de `Base*.js` restaurou a detecção real das sabotagens e do salto do header.
- **Lacuna remanescente em `q5-rodada.mjs:355-359`:** `medirBytesDist()` agora segue imports estáticos (`rotas.js` entrou em `homeCriticoGz`), porém o laço `['animacao.', 'pecas.', 'modo-quarto.', 'vitrines.']` **ainda não soma `navegacao.*.js` (`9.496 B` gz)** em `totalHome3dGz` (`271.941 B` no script vs `281.437 B` reais).
- **Controles na `571fbec`:** segundo `parte-2-r2.md` §2 (e verificado por inspeção da `571fbec`), `item-g`, CPU 4× pós-chegada/chegada, `c10`, `item-h` e `q5 medirBytesDist` com `rotas.js` todos reprovavam na `571fbec`; `item-a 1440×900` passou (pois `df3dba0` já estava em `571fbec`).
- **`canvasVolta` 0% com foco igual mede o que deve?** Sim: garante foco exato de retorno (`a[data-obra-link="<slug>"]`) e 0,00% de diff pixel a pixel no `<canvas>` completo sem máscara (validando câmera, destaque `+0,34` da Vitrine focada, dimensão `900×600` após rotação na Exposição e restauração WebGL). Único adendo: testa ida direta via `entrarNaObra` (nível `'quarto'`), enquanto a volta no nível `'obra'` aproximado é coberta pelo `item-a` (`distPose = 0`) de `integra-rodada.mjs`.

### 5. Ordem única (`e797f78`)
- Ordem unificada (`tracefarm → clipes → pde → setac2`) verificada na lista HTML sem JS (`src/pages/index.astro`), `OBRAS_LANCAMENTO` (`src/data/obras.ts:18`), links `Próxima Obra` (`ExposicaoCasca.astro`), ordem de Tab, setas (`vitrines.obterAtivas()` via `COMPOSICAO_C`) e foco de retorno (`garantirFoco`). (Menu de Obras da Q6 ainda não existe neste escopo.)
- **Resíduo encontrado:** `IDS_OBRAS_LANCAMENTO` em [medidas.ts:178](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/src/scripts/quarto/vitrines/medidas.ts#L178) (re-exportado em `vitrines/index.ts:679`) e `OBRAS_LANCAMENTO` em [tools/gauntlet/q3-rodada.mjs:54](file:///C:/Users/Windows%2011/orca/workspaces/WhiteRoom/galeria-integra/tools/gauntlet/q3-rodada.mjs#L54) ainda mantêm a ordem antiga `['tracefarm', 'pde', 'clipes', 'setac2']` (hoje sem impacto no site em execução porque nenhum componente ativo lê essas constantes).

---

## Fase 2 — Execução dos gates, condução direta e 7 pares A/B

### 1. Gate `integra-rodada.mjs` (1 execução única, porta `4431`)
- **PASS (8/8 itens: `a`–`h`), `consoleLimpo: true` (0 erros, 0 `pageErrors`)**:
  - `a`: 3 viewports (`distPose = 0` em `1440×900`, `390×844`, `844×390`, saiu no 3º Back).
  - `b`: 20 voltas (`heapDelta = 0.35 MB`, ouvintes `25/2/5/3 → 25/2/5/3`, GL `43/7/17`, `ctxId = 1`, `perdas = 0`, 0 falhas).
  - `c` (`c1`–`c10`): PASS, incluindo `c8` (`qQuarto: 3→23→23→125`, `qExp: 125→125`), `c9` rotação, `c10` (`tentativasNav = 2`, `prontaNoMesmoClique = true`).
  - `d`: PASS (`0` quadros na Exposição e parado; gestos bloqueados durante ida e volta).
  - `e`: PASS nos 3 tamanhos (0 sobreposições, fade sincronizado de header, `Voltar` e barra móvel).
  - `f`: PASS sem Navigation API (`modo = carga`, volta sem splash) e sem JS.
  - `g`: PASS **39/39** casos `Esc`/`Back` nas duas direções e 3 tamanhos.
  - `h`: PASS ordem única `tracefarm, clipes, pde, setac2` em DOM, Tab, setas, sem JS e foco na volta (`clipes`).

### 2. Condução própria no navegador (`critic-drive.mjs`, Chrome D3D11, `1440×900`, `390×844 dpr 3`, `844×390 dpr 3`)
- **Chegada e navegar logo em seguida:** PASS em desktop (`949 ms`) e retrato (`1003 ms`). Em `390×844`, no instante de `headerLogoPronta === '1'`, `navEstado` ainda estava momentaneamente em `'carregando'`, concluindo logo depois sem perder o toque.
- **Todas as 4 Obras (`tracefarm`, `clipes`, `pde`, `setac2`) nos 3 tamanhos (aproximar → entrar → voltar 1×, 2×, 3×):** PASS (`distPose = 0` em todos os 12 cenários; foco retorna ao link certo; 3º voltar sai do site). Inspeção em tamanho cheio de todas as 4 Obras e tiras de quadros (`03-strip-ida.png`, `03-strip-volta.png`): 0 quadros brancos no Quarto, 0 recortes, header transparente e barra móvel alinhados sem sobreposição.
- **Mistura `Esc` + `history.back()` + drag + roda durante Passagem (ida, volta, cancelamento de ida, Exposição→Exposição e botão `Voltar ao Quarto`):** PASS; nenhum nível foi pulado durante a Passagem e o `Esc` seguinte desceu exatamente 1 nível (`obra → quarto`).
- **Reload aproximado, reload dentro da Obra, link direto (`/obras/setac2/`), rotação no meio da ida e da volta (`390×844 ↔ 844×390`), Slow 3G com toque cedo (`navAntes: "carregando"` → assentou em `tracefarm` com `distPose = 0`), `navegacao.js` abortado 1× com retry no pulo e pós-chegada, movimento reduzido (`248 ms` sem viagem de câmera) e teclado completo (`Tab` → `Enter` → `Enter` → `Esc` → `Shift+Tab` no `< Voltar>` → `Enter`):** todos PASS.
- **20 voltas (`1440×900`):** `max = 25,0 ms`, `p95 = 8,4 ms`, `med = 8,3 ms`, `>50 ms = 0` (3.585 quadros), `drawsExp = 0`, `contextoId = 1`, `perdasContexto = 0`, `42/7/17` constante; 0 erros/avisos novos (`6× X4000` da Q24 antiga).

### 3. Desempenho: 7 pares alternados A/B (`04dde46` via `git archive` vs `462981d`, `390×844 dpr 3`, CPU 4×)
Medidos em máquina livre (`2,84 GB` RAM livre) na janela de chegada `[2,50–4,40 s]` e pós-chegada `[4,40–5,60 s]`:

| Build | Chegada `[2,50–4,40 s]` max (7 voltas) | Mediana do pior | Med / p95 quadro | `>50 ms` | Pós-chegada `[4,40–5,60 s]` max | Pós mediana do pior |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| **`04dde46`** (sem nav) | `8,4 / 41,6 / 158,1 / 33,3 / 33,2 / 25,0 / 74,9` | **`33,3 ms`** | `8,3 / 16,7 ms` | **4** | `0 / 74,9 / 91,6 / 66,5 / 74,9 / 78,8 / 74,8` | **`74,9 ms`** |
| **`462981d`** (atual) | `33,2 / 33,3 / 33,7 / 33,3 / 33,2 / 33,2 / 49,9` | **`33,3 ms`** | `8,3 / 16,7 ms` | **0** | `66,6 / 58,2 / 41,6 / 50,0 / 58,2 / 41,6 / 41,6` | **`50,0 ms`** |

- **É ruído ou quadro pior perceptível, e onde nasce?**
  - **É ruído quantizado por vsync (120 Hz = `8,33 ms`/tick) sob estrangulamento sintético de CPU 4×, não regressão introduzida pela Q4/Q5.** A mediana do pior quadro na chegada é idêntica (`33,3 ms` vs `33,3 ms`), o p95 e a mediana são idênticos (`16,7 ms` / `8,3 ms`), e o pós-chegada melhorou (`50,0 ms` vs `74,9 ms`).
  - O pico único de `49,9 / 49,8 ms` no par 7 aconteceu em **`relS = 2,661 s` e `2,711 s`** — isto é, **na troca `Splash.js → modo-quarto.ts` (`t = 2,60 s`), antes sequer de `navegacao.js` começar a baixar (`relS = 2,986–3,015 s`)**. O trace CDP mostra `FunctionCall` de `Splash.js` (`31,2 ms` em 4× CPU) + `modo-quarto.js` (`28,2 ms` em 4× CPU), equivalente a `~7–8 ms` em CPU 1× real (imperceptível ao visitante), que sob CPU 4× oscila entre 4 ticks (`33,3 ms`), 6 ticks (`49,9 ms`) ou 7 ticks (`58,3 ms` visto na `q23`) conforme jitter de GC/compositor (na própria `04dde46`, o mesmo trecho oscilou para `41,6`, `74,9` e `158,1 ms`).
  - Após o fim da chegada (`relS = 4,383–4,391 s`), há ainda uma LongTask de `58–69 ms` (gerando quadros de `50–66,6 ms` em `4,43–4,45 s`) quando coincidem `liberarSplash()` (`aoConcluir`), `void headerEl.offsetHeight` e `syncUi()`/`getBoundingClientRect()` da barra móvel, já com a câmera totalmente parada.

---

## Até 3 falhas encontradas (mais grave primeiro)

1. **[MÉDIA — Medição de orçamento e margem da Fase 3] `q5-rodada.mjs` omite `navegacao.*.js` no total 3D e restam só `10,46 KB` até o teto Fase 3:**
   - **Evidência:** `q5-rodada.mjs:355-359` soma apenas `animacao.`, `pecas.`, `modo-quarto.` e `vitrines.`, medindo `271.941 B` (`+14.608 B`) contra `281.437 B` reais em `dist/` (`+24.104 B`; restam `10.712 B` até `292.149 B`, abaixo dos `14 KB` previstos para Q6+Q7+Qualidade).
   - **O que mudar:** incluir chunks dinâmicos próprios do Quarto (`navegacao.*.js`) no medidor de total 3D em `q5-rodada.mjs` e manter o enxugamento pendente da Q24 (ou tirar GSAP da splash) antes de iniciar Q6/Q7.

2. **[BAIXA — Ordem única residual em constantes não usadas no app] `IDS_OBRAS_LANCAMENTO` e `q3-rodada.mjs` ficaram com a ordem antiga (`medidas.ts:178`, `q3-rodada.mjs:54`):**
   - **Evidência:** `medidas.ts:178` (re-exportado em `vitrines/index.ts:679`) e `tools/gauntlet/q3-rodada.mjs:54` ainda listam `['tracefarm', 'pde', 'clipes', 'setac2']`, divergindo de `COMPOSICAO_C` e `OBRAS_LANCAMENTO` (`['tracefarm', 'clipes', 'pde', 'setac2']`).
   - **O que mudar:** derivar `IDS_OBRAS_LANCAMENTO` de `COMPOSICAO_C` (ou remover se morto) e atualizar `q3-rodada.mjs:54`.

3. **[BAIXA — Borda de pré-carga (`armarPre`) e limpeza pós-chegada em `4,38 s`]:**
   - **Evidência:** (a) em `390×844` na chegada normal, quando `headerLogoPronta === '1'` acende em `4,34 s`, `navEstado` ainda pode estar por instantes em `'carregando'` pelo atraso de `350 ms` de `carregarNav()` (`modo-quarto.ts:351`); e `armarPre()` (`modo-quarto.ts:225-289`) não captura `focusin` inicial nem `click` antes do chunk carregar; (b) `liberarSplash()`, `headerEl.offsetHeight` e `syncUi()` juntos em `4,34 s` geram LongTask de `58–69 ms` em `4,38–4,39 s` (com câmera já parada).
   - **O que mudar:** opcionalmente semear `st.f` com `document.activeElement` em `teclado.ligar()` e capturar `click` em `armarPre()`; manter `liberarSplash()` após um respiro mínimo pós-chegada (sem afetar `2,50–4,40 s`).

---

## Status das 4 falhas da rodada 1
1. **`Escape` durante Passagem de volta pulava nível (`roteador.ts`):** **RESOLVIDA na causa** (trava única `travaPassagem` + guarda em `keydown`/`voltarUmNivel`/`onPop`, 39/39 PASS no item `g` e em rajadas mistas reais).
2. **Pico de `91,5 / 99,9 ms` aos `4,34 s` em CPU 4× (`modo-quarto.ts`, `navegacao/index.ts`, `roteador.ts`):** **RESOLVIDA na causa** (`poseCache` preguiçoso, sem `offsetHeight` tipográfico, `carregarNav` após troca `2,60 s`, `syncUi` imediato; 0 quadros `>50 ms` em 7 pares na chegada).
3. **Estouro de `+902 B` no crítico, medidor de `rotas.js` e ordem única (`4e0d8fe`, `e797f78`, `6cb350a`):** **RESOLVIDA no crítico (`49.760 B`, `-226 B` de folga) e na ordem única do produto**; sobra 3D total ainda depende da Q24 nova e `q5-rodada.mjs` ainda não inclui `navegacao.*.js` no total 3D.
4. **Cegueiras de `integra-rodada.mjs` e retry no pulo (`f9aa7e4`, `257ca6d`, `6cb350a`):** **RESOLVIDA** (`item-a` com pose real em `1440×900`, `c8` vivo, `item-e` com barra móvel, `c10` retry no mesmo clique, `g` 39 casos, `h` ordem única).

## Veredito dos gates
- **`integra-rodada.mjs` (executado nesta sessão):** **PASS (8/8: `a`–`h`, console limpo)**.
- **Gates legados (`q4`, `q5`, `q23`, `q3` — por auditoria de código + `parte-2-r2.md`, não re-executados ponta a ponta nesta sessão):** reprovações remanescentes são apenas as esperadas por escopo cruzado (Q24 antiga: `X4000`, `chegadaIdentica`, teto solo `modo-quarto 48.120 B`, e teto solo `8 KB` no total 3D da Q5) mais ruído pontual longo de CPU 4× em máquina compartilhada (`q5` desktop `ida-2`, `q23` Gate 1 mobile `58,3 ms` explicado pelo A/B acima).

## O que ficou sem conferir
- Aparelhos móveis reais (**iPhone 13 / Safari WebKit** sem Navigation API e **Redmi Note 9S / Android**).
- Evento `visibilitychange` nativo real do SO (em headless Chromium o estado `hidden` segue emulado em `c8`).
- Leitor de tela real com áudio (NVDA / VoiceOver), conferido via DOM, foco e `aria-live`.
- Re-execução completa ponta a ponta dos 4 gates legados (`q4`, `q5`, `q23`, `q3`) nesta sessão (validados por inspeção do código/`6cb350a`, medições diretas em `dist/`, `integra-rodada.mjs`, condução própria e 7 pares A/B).
