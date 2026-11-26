# Crítica — Q6 Rodada 3 (2026-11-25)

**Veredito:** **PASS — Nota: 9,0 / 10**  
**Alvo:** `GUSTAVOHOOO/galeria-q6-navbar` @ `9e02cfa` (frase isolada em `bef5f34`, base `e797f78`, R2 `fe1ce35`, porta `4426`)  
**Capturas para o dono (`C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-critico-r3/`, sem moldura):**
- `chegada-desktop-1440x900.png`
- `chegada-celular-390x844.png`
- `menu-aberto-1440x900.png`
- `obra-aproximada-celular-390x844.png`
- `porta-hover-1440x900.png`

---

## 1. Falhas (mais grave primeiro)

1. **Em 3G antes de `navbar.*.js` carregar no Quarto com Obra aproximada (`/` + `st.n === 'obra'`), o 1º `Esc` fecha o menu e vaza para `teclado.ts`, saindo da Obra no mesmo gesto:**
   - **Evidência:** `Base.astro:40` inicia `roteador.ts` antes de `modo-quarto.ts` registrar `teclado.ts:132`. Quando `navbar.*.js` (`navbar.ts:268-278`, em captura com `stopImmediatePropagation()`) ainda não carregou, `roteador.ts:949-955` fecha `menu.open = false` e chama `evento.preventDefault()` sem `evento.stopImmediatePropagation()`; imediatamente na bolha de `window`, `teclado.ts:51` avalia `menuAberto()` como `false` e não checa `e.defaultPrevented`, chamando `vol()`. Reproduzido ao vivo no Chrome (`esc3gBugCheck`: `withMenuOpen: { menuOpen: true, nivel: 'obra' }` -> 1 `Escape` -> `afterOneEsc: { menuOpen: false, nivel: 'quarto', emViagem: true }`).
   - **O que mudar:** Chamar `evento.stopImmediatePropagation()` ao fechar o menu em `roteador.ts:951` (e checar `e.defaultPrevented` em `teclado.ts:51`).

2. **Botão `Fechar` (`data-menu-obras-fechar`) no painel móvel fica inerte sem JS (e antes de `navbar.*.js`):**
   - **Evidência:** `MenuObras.astro:34-41` cria `<button type="button" data-menu-obras-fechar>`, ouvido apenas em `navbar.ts:216-218`. Com `javaScriptEnabled: false` em `390×844` (`noJsFecharStillOpen: true`), tocar em `Fechar` não fecha `<details>` (o visitante fecha pelo `<summary>Obras</summary>`).
   - **O que mudar:** Delegar o clique de `[data-menu-obras-fechar]` no fallback leve ou aceitar fechamento exclusivo pelo `<summary>` sem JS.

3. **Folga estreita de `197 B` no orçamento `total3d` e remoção da meta transitiva vs R1 no gate (`9ad1f2b`):**
   - **Evidência:** `totalHome3dGz` ficou em `289.174 B` (`+5.947 B` sobre `283.227 B` de `e797f78`, teto `6.144 B`); `9ad1f2b` removeu `economiaCriticoTransitivoVsR1Gz >= 1600` de `q6-rodada.mjs:2389` porque `+438 B` de `e797f78` em `rotas.*.js` deixou a economia transitiva vs R1 em `1.122 B`. Além disso, `q6-rodada.mjs:902` pula a medição de contraste em `extraR3` (`720×450`, `320×568`) — medido diretamente por nós em ambos (`>= 10,52:1` em `720×450`, `>= 10,86:1` em `320×568`).
   - **O que mudar:** Manter rigor no orçamento de Q7/Q8 para não estourar os `6 KB` de `total3d`.

---

## 2. As 3 falhas antigas da R2 — uma por uma

1. **Falha #1 R2 (zoom 200% `720×450`, `Voltar` nas 4 Obras e frase sobrepondo Obra):** **Consertada.** `NavegacaoQuarto.astro:70-78,126-134`, `global.css:117-120,287-292,309-317` e `navbar.ts:71-135` zeram colisões e `CLS = 0` em `720×450`, `Voltar` fica com `0 px²` em todas as 4 Obras nos 5 viewports `>= 390 px`, e a frase não aparece em nenhuma Obra aproximada nem volta após dispensa (incluindo pular chegada, volta de Obra, `/contato/` e link direto). Em `320×568`, o encoste apenas no vidro vazio (`671/703/111 px²` no AABB; `0 px²` em peça, plaqueta e base nas 4 Obras) é visualmente aceitável (`320x568-tracefarm.png` nem toca a linha inclinada do vidro; `pde` toca só a quina vazia).
2. **Falha #2 R2 (porta "Contato" tímida/bege):** **Consertada.** `porta.ts:154-282,300-310` e `gestos.ts:101-103,147` mantêm folha neutra da cor da parede (`0xe7e8ea -> 0xe9e9e8`, `ctrMax=2`, `warm=4`), abertura em `-Z` voltada para a câmera com fresta quente (`max=211/p95=58 sRGB`), rebatimento no batente e feixe suave no piso sem recorte duro (`max=34 sRGB`, `598 px`). Conferido em tamanho cheio, recortes 4x, repouso, hover, foco, toque, arrasto passando sobre a porta (`yaw=23,987°` sem abrir `/contato/`), entrada quadro a quadro (`t=0,78..1,50 s`) e saída (sem estalo).
3. **Falha #3 R2 (3G pré-`navbar.*.js`, trava `180 ms` e marcador no fade-in):** **Consertada na Exposição, na remoção dos `180 ms` e no `wr:rota-dom`, com a brecha residual de `Esc` no Quarto aproximado em 3G.** `navbar.ts:71-135,320-326` removeu os `180 ms` e sincroniza `aria-current="page"` / `●` na troca do DOM (`wr:rota-dom` em `roteador.ts:542`). `roteador.ts:931-963` fecha menu e preserva `wrOrigemNavegacao="menu-obras"` antes de `navbar.*.js` e convive com `travaPassagem` durante a Passagem sem duplicar nem furar.

---

## 3. Veredito dos gates, bytes, frase isolada e o que ficou sem conferir

- **`q6-rodada.mjs 3` (porta `4426`, 1 execução):** **PASS (10/10)** — controle em `e797f78` reprova (`menu=false, frase=false, porta=false, /contato/=404`); 5/5 sabotagens reprovam; 0 erros / 0 avisos WebGL.
- **`integra-rodada.mjs --sem-build --sem-capturas` (porta `4426`, 1 execução):** **PASS (8/8)** — itens `a..h` (incluindo `g` 39/39 e ordem `tracefarm, clipes, pde, setac2`), `consoleLimpo: true`.
- **Bytes (gzip nível 9 conferidos direto em `dist/`):**
  - Crítico direto: **`45.148 B`** (`index.html` `6.562` + `Splash` `32.168` + `Base.js` `130` + `Base.css` `6.288`; `+1.576 B` vs `e797f78` `43.572 B`; `-2 B` vs R2 `45.150 B`; `-1.667 B` vs R1 `46.815 B`).
  - Crítico transitivo (+ `rotas.*.js` `7.862 B`): **`53.010 B`** (`+1.684 B` vs `e797f78` `51.326 B`); `navbar.*.js`: `1.753 B`.
  - Total 3D runtime: **`289.174 B`** (`+5.947 B <= 6.144 B` vs `e797f78` `283.227 B`; folga exata **`197 B`**).
- **Reversão isolada de `bef5f34`:** limpa — altera somente `src/data/frase-inicial.ts` (`+1/-1`), `git diff bef5f34..9e02cfa -- src/` é vazio, e `FraseInicial.astro:8` omite `<aside>` quando vazia.
- **`git status --short`:** limpo (idêntico ao início após restaurar `docs/gauntlet/q6/rodada-3/resumo.json`).
- **Sem conferir:** dispositivos físicos reais (iPhone 13 e Redmi Note 9S — `100dvh` e safe-area reais), leitores de tela reais (VoiceOver/TalkBack) e execução isolada dos gates antigos `q4`/`q5`/`q23`.
