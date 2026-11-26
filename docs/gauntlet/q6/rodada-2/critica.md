# Crítica — Q6 Rodada 2 (2026-11-25)

**Veredito:** **FAIL — Nota: 8,0 / 10**  
**Alvo:** `GUSTAVOHOOO/galeria-q6-navbar` @ `fe1ce35` (frase isolada em `162338e`, base `16a89e1`, R1 `6294861`, porta `4426`)  
**Capturas para o dono:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-critico-r2/`

---

## 1. Falhas (mais grave primeiro)

1. **Colisão direta da frase inicial com a barra móvel em zoom 200% (`720×450`) na home e colisões de `Voltar` / frase nas Obras além de `tracefarm` no celular (`390×844`, `844×390`, `320×568`):**
   - **Evidência:** Em `720×450` (zoom 200% de `1440×900`), `src/scripts/quarto/navegacao/interface.ts:58` ativa `[data-nav-barra-movel]` (`w <= 768`) centralizada em `bottom: 12px` (`NavegacaoQuarto.astro:116-120`, `minY: 392, maxY: 438`), enquanto `src/styles/global.css:291-298` (`@media (orientation: landscape) and (max-height: 500px)`) sobrescreve o `bottom: 5rem` de `global.css:124-128` e puxa `[data-frase-inicial]` para `bottom: 0.65rem` (`minY: 419,6, maxY: 439,6`). Na chegada no Chrome em `720×450`, a barra móvel cobre diretamente `"Software sob medida, exposto como obra."` (**`3.714,9 px²`** na chegada / TraceFarm / SETAC² / Clipes; **`4.145,9 px²`** em PDE). Além disso, `q6-rodada.mjs:944` só aproximou `tracefarm`; ao aproximar todas as 4 Obras, em `390×844` `[data-nav-voltar]` sobrepõe a Vitrine de `setac2` (**`189,7 px²`**), em `320×568` `[data-nav-voltar]` sobrepõe todas as 4 Vitrines (**`155,9–1.378,6 px²`**), e, caso a frase ainda esteja visível ao aproximar, corta o pedestal em `844×390` (**`1.108,1–2.141,1 px²`**) e `320×568` (**`2.106–3.068 px²`**).
   - **O que mudar:** Alinhar o media query de `[data-frase-inicial]` em `global.css` ao mesmo corte de `NavegacaoQuarto.astro:127` (`@media (max-height: 440px) and (min-aspect-ratio: 7/4)`) para que `720×450` mantenha `bottom: 5rem` acima da barra móvel; estender `q6-rodada.mjs` para medir zoom 200% na `/` e todas as 4 Obras em `aproximarObra`; avaliar recuo de `[data-nav-voltar]` / margem superior da aproximação em telas `<= 390 px` para `setac2`.

2. **Hover da porta "Contato" excessivamente tímido/bege em tamanho cheio — perde o convite visual da fresta de luz:**
   - **Evidência:** Em `src/scripts/quarto/porta.ts:127-169,215-223`, a remoção do `meshFilete` eliminou o atravessamento, mas sob a câmera de chegada (`1440×900`, `porta-hover-1440x900.png`) a rotação de `-0,165 rad` expõe apenas ~2 px de fresta na borda direita e um pequeno triângulo no piso (`p95 = 12 sRGB` contra `51` na R1). Visualmente, a mudança percebida é quase toda do `corFolhaHover = 0xf1eadc` tingindo a folha inteira de bege/creme, em vez de parecer uma porta entreaberta com fresta de luz quente arquitetônica convidando ao clique. (A plaqueta `"Contato"` está legível e limpa.)
   - **O que mudar:** Manter a geometria sem atravessamento (`porta.ts:114-149`), reduzir o tingimento uniforme da face inteira da folha (mantendo o branco quente próximo da parede) e reforçar a abertura/luz visível na fresta vertical e no rebatimento do batente/piso na borda `+Z` para que o efeito leia como fresta de luz real, não como folha amarelada.

3. **Janela assíncrona de `navbar.*.js` (`Base.astro:41`) em 3G + trava de `180 ms` da frase (`navbar.ts:83`) + marcador atrasado no fade-in:**
   - **Evidência:** Com `navbar.*.js` (`1.711 B` gz) atrasado em rede lenta na rota `/obras/tracefarm/`, `<details>` abre nativamente com `aria-expanded="false"`, **pressionar `Esc` com o menu aberto não fecha o menu e cai no `roteador.ts:713`, expulsando o visitante para `/` com o menu ainda aberto** (`afterEscBeforeNavJs: { path: '/', open: true }`), e clicar em `PDE` navega sem `data-wr-origem-navegacao="menu-obras"` (`origem: null`) deixando `<details>` aberto até `navbar.*.js` chegar. Adicionalmente: (i) clicar em `TraceFarm` em `< 180 ms` após `headerLogoPronta = '1'` (`navbar.ts:83`) deixa a frase inicial acesa em `opacity: 1` sobre a Obra aproximada (`clickUnder180ms: { nivel: 'obra', dispensada: null, fraseOpacity: '1' }`); (ii) `navbar.ts:313` só atualiza `aria-current="page"`/`●` em `wr:navegacao-fim` (após os ~380 ms de fade-in), mantendo o item antigo marcado durante a transição; (iii) sem JS no celular, `<button type="button" data-menu-obras-fechar>Fechar</button>` não fecha `<details>`.
   - **O que mudar:** Em `roteador.ts:713`, ignorar `Escape` quando `document.querySelector('[data-menu-obras][open]')` existir (e fechar o menu ao iniciar navegação pelo roteador); remover ou reduzir a janela de `180 ms` em `navbar.ts:83` e/ou dispensar a frase ao aproximar Obra; atualizar `aria-current`/`●` assim que o DOM trocar (ou no início de `executarTroca`) além de `wr:navegacao-fim`.

---

## 2. Itens (a) a (f) da crítica R1 — verificação linha a linha

- **(a) `Voltar` da Q4 e frase vs barra móvel:** Corrigido nos 4 viewports do gate (`src/components/NavegacaoQuarto.astro:65,122-126`; `src/styles/global.css:124-128,296-298`), mas **quebra em zoom 200% (`720×450`)** pela regra `global.css:291-298` e `Voltar` toca `setac2` em `390×844` e todas as 4 Vitrines em `320×568` (Falha #1).
- **(b) Teclado do Menu de Obras isolado da Q4 e `Esc` prioritário:** **Corrigido de verdade** (`src/scripts/interface/navbar.ts:186-207,223-271`; `src/scripts/quarto/navegacao/teclado.ts:48,51`; `src/scripts/quarto/navegacao/gestos.ts:85`; `src/scripts/quarto/modo-quarto.ts:285`). Testado no Quarto livre, Obra aproximada (`1º Esc` fecha menu, `2º Esc` volta), Exposição, `/contato/`, `/404` e durante `data-wr-passagem="1"`.
- **(c) Porta "Contato" unificada na Q4 sem raycast concorrente:** **Corrigido de verdade** (`src/scripts/quarto/porta.ts`; `src/scripts/quarto/navegacao/poses.ts:271-321` `escolherAlvoQuartoPorRaio`; `gestos.ts:74-82,110-126`; `navegacao/index.ts:203-216,468-535`; `teclado.ts:108-131`). Sem mudança em poses/tempos/gestos das Obras. Validado em hover, foco, clique, toque, swipe iniciado na porta, arrasto passando sobre a porta, pinça, toque longo cancelado, porta fora da tela/em Obra e Quarto remontado após ida e volta de `/contato/`.
- **(d) Marcador SPA, `320×568`, disclosure sem foco preso e menu `844×390`:** **Corrigido de verdade** (`navbar.ts:34-54,214-220,313-317`; `MenuObras.astro:31,57-61,76-79`; `global.css:245-251,291-313`), com ressalva do atraso de ~380 ms até `wr:navegacao-fim`. `320×568` sem overflow (`320 <= 320`), `Contato` horizontal, `Tab` sai do painel direto para `Contato` e fecha o menu, `844×390` compacto (`12,25 rem`) fora de TraceFarm/Clipes.
- **(e) Geometria folha/fresta sem atravessamento:** **Corrigido geometricamente** (`src/scripts/quarto/porta.ts:114-169`, `meshFresta` em `x = -0,092` atrás da folha e `meshBatenteLuz` em `z = +0,1295`), porém o ganho visual de hover ficou muito discreto/bege (Falha #2).
- **(f) Consolidação de scripts em `Base.astro`:** **Corrigido no orçamento crítico** (`Header.astro` sem `<script>`; `src/layouts/Base.astro:41` carrega `navbar.*.js` sob demanda após `iniciarRotas()`), com economia de `1.665 B` direto / `1.668 B` transitivo vs R1, gerando porém a corrida em 3G (Falha #3).

---

## 3. Veredito do gate, bytes, reversão isolada e o que ficou sem conferir

- **Gate `q6-rodada.mjs 2` (rodado 1 vez, porta 4426):** **PASS (9/9)**. Controle em `16a89e1` reprova; 5/5 sabotagens são reais e fortes e exercitam os medidores reais do gate; `q23-rodada.mjs` (`7be3e30`) ajustou só seletores/disparo sem afrouxar limites. `porta-telemetria.ts` vai em chunk separado (`1.514 B` gz) apenas para `?quarto` / `?gate` (`modo-quarto.ts:672-674`).
- **Bytes (gzip nível 9, conferidos no `dist/` e no gate):**
  - Base `16a89e1`: crítico direto `43.573 B` · transitivo `50.888 B` · total 3D runtime `282.591 B`
  - R1 + Q4 `232c831`: crítico direto `46.815 B` · transitivo `54.132 B` · total 3D runtime `288.400 B`
  - R2 atual `fe1ce35`: crítico direto **`45.150 B`** (`+1.577 B` vs base; **`-1.665 B`** vs R1) · transitivo **`52.464 B`** (`+1.576 B` vs base; **`-1.668 B`** vs R1; `rotas.*.js` `7.314 B` inclui `__vitePreload`) · `navbar.*.js` **`1.711 B`** · total 3D runtime **`287.843 B`** (**`+5.252 B <= 6.144 B`** vs `16a89e1`).
- **Reversão isolada de `162338e`:** Testada em worktree temporária (`git revert --no-edit 162338e`, alterando só `src/data/frase-inicial.ts` `+1/-1`), `astro check` + `astro build` limpos, `0` nós `[data-frase-inicial]` na `/`, `CLS = 0`, `0` erros, navegação e porta intactas; worktree removida.
- **5 capturas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-critico-r2/`):**
  - `chegada-desktop-1440x900.png`
  - `chegada-celular-390x844.png`
  - `menu-aberto-1440x900.png`
  - `obra-aproximada-celular-390x844.png`
  - `porta-hover-1440x900.png`
- **Sem conferir:** aparelhos físicos reais (iPhone 13 e Redmi Note 9S — `100dvh` e safe-area no Safari/Android), re-execução dos gates antigos (`q4`/`q5`/`q23`/`integra`) e leitores de tela reais (VoiceOver/TalkBack).
