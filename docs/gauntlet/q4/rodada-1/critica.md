# Crítica Q4 (Rodada 1) — Navegação guiada no Quarto

- **Alvo:** `GUSTAVOHOOO/galeria-q4-navegacao`, commit `47877f8` (produto `b236cb5`), base `0981091` (merge `7f050e2`).
- **Veredito:** **FAIL — Nota: 7,5 / 10** (arquitetura limpa, curvas Hermite C² muito boas e celular funcional, mas há 2 defeitos reais de uso no desktop que o gate `q4-rodada.mjs` não pegou).

---

## Fase 1 — Auditoria sem navegador

### 1. Checklist do briefing (`docs/gauntlet/q4/briefing.md`)
1. **Quando começa:** **Atendido** (`src/scripts/quarto/modo-quarto.ts:179-200, 254, 274, 345, 377, 392, 398, 447`). Inicia só em `notificarConclusao()`, pula com toque sem aproximar (`gestos.ts:149` ignora `pointerup` sem `pointerdown` prévio), e `tempoUrl !== null` mantém `?t=` congelado (`modo-quarto.ts:180`).
2. **Computador:** **Parcial** (`gestos.ts:63-244`, `poses.ts:20-21, 70-78`, `navegacao/index.ts:304-327, 633-667`, `interface.ts:212-228`).
   - Arrasto `±35°`/`±10°` com limite macio (`0.72 * limite` + `tanh`) e amortecimento `1 - exp(-9.5 * dt)` idênticos à P2; trava de roda absorve caudas de 40 eventos (`gestos.ts:221-243`); Esc e Voltar recuam 1 nível por vez.
   - **Falha:** arrasto sem `setPointerCapture` nem ouvintes em `window` prende ao soltar sobre `<header>` (`z-10`) ou fora da janela (`gestos.ts:63-91, 246-251`); e a etiqueta/destaque de hover permanecem visíveis quando `nivel === 'obra'` (`interface.ts:213`, `navegacao/index.ts:210`).
3. **Celular:** **Atendido** (`NavegacaoQuarto.astro:56-64, 143-208`, `interface.ts:80-144, 196-209`, `gestos.ts:69-77, 163-171`). Tela cheia sem rolagem (`global.css:42-48`), swipe horizontal troca `obraEnquadrada`, nome sempre visível com setas ≥ 44×44 px (`44×44` e `112×44`), toque aproxima (na Vitrine ou no nome da barra), `pointercancel` tratado, `touch-action: pinch-zoom` preservado com 2 dedos, `--wr-nav-vv-topo/base` + `safe-area-inset-*`.
4. **Aproximação:** **Atendido** (`poses.ts:262-417`, `viagem.ts:74-181`, `navegacao/index.ts:361-468`). Duração ~0,88–1,22 s, termina a `0,000°` com Vitrine + Passaporte inteiros e margem exata de `6,5%` na área útil, contorno entre Obras com folga mínima `0,407 m` (`>= 0,25 m`), interrupções herdam posição e velocidade sem salto (`0,00000`), reduzido esmaece (`DURACAO_ESMAECIMENTO_S = 0,22 s`).
5. **Teclado e leitor de tela:** **Parcial** (`teclado.ts:36-153`, `vitrines/index.ts:100-126`, `interface.ts:232-243`). Lista única `main [data-quarto-obras]`, Tab percorre as 4 Obras, foco visível em `[data-nav-etiqueta][data-foco="1"]`, Enter aproxima, Esc devolve foco ao item, `aria-live="polite"` anuncia mudanças. **Ressalva menor:** ativar o botão `[data-nav-voltar]` via Enter perde o foco para `document.body`, e se `src/content/projetos/` passar a ter `li[data-obra-estatica="1"]` sem `data-obra-id`, `vitrines/index.ts:114` não gera `<button data-obra-botao>` e `teclado.ts:21-27` não extrai o `id`.
6. **Histórico:** **Atendido** (`historico.ts:50-187`). `pushState` com `{ wr: { nivel: 'obra', obra } }` na mesma URL preservando chaves pré-existentes (`montarEnvelope`), `replaceState` entre Obras, `back()` sai do site na visão geral, recarregar com estado empilhado substitui para `quarto` e volta 1 entrada na mesma URL sem erro.
7. **Gancho da Q5:** **Atendido** (`tipos.ts:86-87, 106`, `navegacao/index.ts:70-76, 470-474, 608-615`, `teclado.ts:108-115`). Segundo clique, Enter na Obra aproximada ou toque no nome da barra móvel chama `aoEntrar?.(obra)`.
8. **Parado é parado:** **Parcial** (`navegacao/index.ts:223-350`). Câmera assentada = 0 desenhos/s; viagem usa vetores reaproveitados (`estadoAvalScratch`). **Ressalva menor:** se houver arrasto no Quarto com foco de teclado ativo (`navegacao/index.ts:322-324`), `projetarAncoraEtiquetaTela` (`poses.ts:559`) chama `inst.obterCantosTotalMundo()` (`vitrine.ts:742-799`), alocando 8 `THREE.Vector3` por quadro; e se o arrasto prender ao soltar sobre o header, o `rAF` não para (`emMovimento: true`).

### 2. Arquivos proibidos e contrato Q5
- `git diff --stat 0981091..47877f8` nos arquivos proibidos (`splash/`, `palco/`, `Header.astro`, `logo-header.ts`, `global.css`, `Base.astro`, `linhas.ts`, `materiais.ts`, `geometria.ts`, `luz.ts`, `camera.ts`, `parametros.ts`, `vitrines/vitrine.ts`): **vazio (0 alterações)**.
- Nota: `docs/gauntlet/q5/briefing.md` **não existe nesta worktree**; foi lido em `GUSTAVOHOOO/galeria-q5-rotas:docs/gauntlet/q5/briefing.md`. O contrato (`history.state.wr`, mesma URL sem apagar estado alheio, `aoEntrar?.(obra)`, limites de arquivo) foi integralmente cumprido.

### 3. Diff dos gates e regressões (Q3 / T6)
- `git diff 0981091..47877f8 -- tools/`: apenas `tools/gauntlet/q4-rodada.mjs` criado; nenhum gate anterior alterado ou afrouxado.
- Em `0981091` (`docs/gauntlet/q23/rodada-1/notas.md:22, 24`), `custoChamadasEMs` da Q3 (`0,50 ms` vs limite `0,46 ms`, `42 dc <= 60`) e as 2 falhas da T6 (`rotação 1,0 s` e `tempo3dProntoMs` CPU 4× = `2092,5 ms` vs `800 ms`) **já reprovavam antes da Q4**.
- A Q4 não piorou a T6 (`splash/`, `global.css` e `Header.astro` intactos, `NavegacaoQuarto` oculto em `display: none` até o fim da descida), **porém** a importação estática de `navegacao/` em `modo-quarto.ts:14-17` levou `modo-quarto.*.js` para `48.362 B` gz (`+4.732 B` sobre o teto legado `43.630 B` em `tools/gauntlet/q3-rodada.mjs:35, 84-100`), derrubando o critério `telemetriaSobDemanda` da Q3 de `11/12` (`0981091`) para `10/12`.

### 4. Ritmo e sensação vs P2
- Durações (`0,88–1,10 s` Quarto↔Obra, `0,95–1,22 s` entre Obras vs `0,88–1,10 s` e `0,95–1,25 s` na P2), curva direta Hermite, limites macios e resistência de arrasto foram mantidos.
- No contorno entre Obras, a Q4 substituiu `chordVel = 1,05/D` da P2 por `calcularVelocidadeMeioC2` (`(1,5/D)(P1 - P0) - 0,25·V0`, `viagem.ts:74-86`), garantindo aceleração contínua (C²) no ponto médio e eliminando o pequeno soluço/desaceleração no meio do trajeto da P2.

### 5. Bytes (`+11.062 B` / `+11.067 B` gz)
- Não é inevitável no carregamento inicial: `navegacao/` (~`9,9 KB` gz incluindo `medidas.*.js` + delta de `modo-quarto`) é importado estaticamente por `modo-quarto.ts:14-17`, que `splash/controlador.ts:786, 793` aguarda **antes** mesmo da montagem da splash (`tempo3dProntoMs`).
- Como `criarNavegacaoQuarto` só ativa em `notificarConclusao()` (após `2,60 s` + `1,74 s` = `4,34 s`), disparar `import('./navegacao')` no início de `iniciarModoQuarto` (durante a descida, sem shaders nem texturas WebGL — apenas listeners e matemática de 4 poses) tira ~10 KB do caminho crítico da splash sem causar engasgo (>50 ms) e ainda devolve o PASS em `telemetriaSobDemanda` da Q3 (observado que `medirDistGzipHome` de Q4 ainda somaria o chunk ao total de `dist/_astro/`).

---

## Fase 2 — Gate e inspeção manual no navegador (porta 4423)

- **`node tools/gauntlet/q4-rodada.mjs 1`**: **9/9 PASS** (`+11.067 B` gz `257.333 -> 268.400 B`; `folgaMin = 0,407 m`; `margemMin = [6,50%, 6,50%]`; `angMax = 0,000°`; `chegada 0%`; `parado = 0/0`; `GL = 0`; `pior4x = 49,9 ms` em mobile; `50` viagens `44/7/15 -> 44/7/15`, `heap -0,72 MB`; `4/4` sabotagens; `4,35 MB` artefatos; `0` erros console/WebGL/pageerror).
- **Playwright manual (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`, `1440×900` e `390×844 dpr 3`, além de `320×568`):**
  - Enquadramento de todas as 4 Obras, nome sempre visível no celular, `< Voltar` sem cobrir logo nem header (até `320×568`), pulo por toque sem aproximar, toque em `Voltar` durante viagem, pinça de 2 dedos (`scale 1 -> 5`), troca lateral por swipe CDP nas 4 Obras e Tab/Enter/Esc até `SETAC² 2026`: **funcionam bem**, com os 3 defeitos abaixo encontrados na inspeção manual.

### 3 maiores falhas (mais grave primeiro)
1. **Arrasto trava ao soltar sobre `<header>`, `Voltar` ou fora do viewport** (`src/scripts/quarto/navegacao/gestos.ts:63-91, 149-151, 246-251`) — `superficie` (`z-5`) não usa `setPointerCapture` nem ouvintes em `window`; soltar o mouse sobre `<header>` (`z-10`) prende `arrastoId`, `cursor: "grabbing"`, `emMovimento: true` e faz a câmera girar no hover sem botão apertado (evidência: `C:/Users/Windows 11/.gemini/antigravity-cli/brain/48a0d8bf-6b1b-486b-898e-98cc6ad47a09/scratch/capturas-critico/relatorio.json` linhas 911–928). **Correção:** `setPointerCapture` no `pointerdown` + `pointerup`/`pointercancel`/`blur` em `window`.
2. **Etiqueta HTML e destaque 3D seguem visíveis com a Obra já aproximada** (`src/scripts/quarto/navegacao/interface.ts:212-214`, `src/scripts/quarto/navegacao/index.ts:210`) — ao clicar/focar uma Obra, o rótulo flutuante permanece pairando sobre a Vitrine já em foco, duplicando a plaqueta (evidência: `C:/Users/Windows 11/.gemini/antigravity-cli/brain/48a0d8bf-6b1b-486b-898e-98cc6ad47a09/scratch/capturas-critico/desk-obra-tracefarm.png`, `desk-obra-clipes.png`, `desk-obra-pde.png`, `desk-obra-setac2.png`, `desk-teclado-enter-setac2.png`), divergindo da P2 (`controlador-p2.ts:293`). **Correção:** restringir etiqueta e bônus de luz a `nivel === 'quarto'`.
3. **Foco perdido ao ativar `Voltar` por teclado + alocações no arrasto com foco + import síncrono** (`src/scripts/quarto/navegacao/interface.ts:185-193`, `src/scripts/quarto/navegacao/index.ts:61-63, 322-324`, `poses.ts:559`, `modo-quarto.ts:14-17`) — Enter em `[data-nav-voltar]` joga o foco em `BODY` (`relatorio.json:322-326`); arrastar com foco ativo aloca 8 `Vector3`/quadro via `obterCantosTotalMundo()`; e `import` estático em `modo-quarto.ts` pesa no `tempo3dProntoMs` e reprova `telemetriaSobDemanda` da Q3. **Correção:** devolver foco ao botão da Obra ao acionar `Voltar` por teclado, cachear cantos em `poses.ts` e carregar `navegacao/` via `import()` durante a descida.
