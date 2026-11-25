# Q6 — Navbar, Menu de Obras, Porta "Contato" e Frase Inicial (Rodada 1)

- **Branch:** `GUSTAVOHOOO/galeria-q6-navbar` (nascida de `GUSTAVOHOOO/galeria-integra`, base `04dde46`)
- **Porta isolada:** `4426` · build de produção (`dist/`) · Chrome Playwright (`channel: 'chrome'`, `--use-angle=d3d11`, `waitUntil: 'load'`)
- **Capturas em tamanho cheio para revisão visual:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q6-r1/`
  - `quarto-fechado-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - `quarto-aberto-{1440x900,1920x1080-dpr125,390x844-dpr3,844x390-dpr3}.png`
  - `exposicao-{1440x900,390x844}.png` e `contato-{1440x900,390x844}.png`
  - `porta-repouso-vs-hover.png`

---

## 1. Decisões aplicadas

1. **Frase inicial:** constante única `FRASE_INICIAL` em `src/data/frase-inicial.ts`. O texto recomendado (`"Software sob medida, exposto como obra."`) entra em **commit separado e reversível sozinho** — sem esse commit, `FraseInicial.astro` não renderiza nenhum nó no DOM (0 espaço vazio, 0 salto). Discreta na base do Quarto, invisível na splash/descida, entra após `headerLogoPronta === '1'` e some ao primeiro gesto do visitante.
2. **Página `/contato/`:** casca provisória em `src/pages/contato.astro` no padrão de `ExposicaoCasca.astro`, sem formulário nem dado pessoal, apenas título, linha de situação (*"Página de contato e time em preparação."*) e link `"Voltar ao Quarto"`.
3. **Idioma:** nenhum `EN` nem `"em breve"` exibido na navbar; encaixe pronto para a Fase 6 (`IDIOMAS_DISPONIVEIS` em `src/scripts/interface/navbar.ts` + slot `[data-navbar-idioma="fase-6" hidden]` em `Header.astro`).
4. **Contrato com Q4:** botão Voltar da Q4 (`z-index: 20`, alinhado ao `max-w-5xl` abaixo do header) tem 0 px² de interseção com a navbar e a frase inicial. Ganchos documentados: `registrarGanchoMenuObras` (`src/scripts/interface/navbar.ts`), `quarto.obterPorta()` (`src/scripts/quarto/quarto.ts`) e `registrarGanchoPortaContato` (`src/scripts/quarto/porta.ts`).

---

## 2. Tabela PASS / FAIL — Gate `q6-rodada.mjs`

| Critério | Status | Medida |
|---|---|---|
| 1. Check, build e bytes extras (`<= 6.144 B` gz vs `04dde46`) | **PASS** | `astro check`: `0` erros, `0` avisos · crítico `+3.282 B` gz · total 3D real `+5.884 B` gz (`270.643 → 276.527 B`) |
| 2. Controle na base `04dde46` (deve reprovar) | **PASS** | `04dde46` reprova: `menu=false`, `frase=false`, `porta=false`, `/contato/` = HTTP `404` |
| 3. Header transparente, logo 0 px, CLS=0, contraste >= 7:1 (parado + descida), 0% sobreposição | **PASS** | `1440×900`: `10,98:1` / `16,27:1` · `1920×1080 dpr 1,25`: `10,98:1` / `16,26:1` · `390×844 dpr 3`: `10,64:1` / `16,99:1` · `844×390 dpr 3`: `9,48:1` / `9,48:1` · `deltaLogo=0 px` · `CLS=0` · `overlap=0 px²` (Vitrines, Passaporte e zona Voltar Q4) · sem `EN` nem `"em breve"` |
| 4. Menu de Obras (4 Obras, 1 clique SPA, mesmo canvas, sem JS) | **PASS** | 4 Obras de `OBRAS_LANCAMENTO` · 1 clique -> `/obras/tracefarm/` (`contextoId=1`, `0` re-execuções da splash, `wrOrigemNavegacao=menu-obras`) · `/contato/` via navbar · sem JS (`<details>` + `<a href>`) navega normal |
| 5. Acessibilidade, teclado, focus trap, alvos >= 44 px, zoom 200%, reduzido | **PASS** | Tab, `:focus-visible`, `aria-expanded`, `aria-current="page"`, setas `ArrowDown`/`ArrowUp`/`Home`/`End`, focus trap (`Tab`/`Shift+Tab`), `Esc` fecha sem disparar `voltarUmNivel` e devolve foco · alvos `>= 44×44 px` · zoom 200% (`720×450`, `320×568`) sem overflow · `prefers-reduced-motion` OK |
| 6. Frase inicial (timing + 1º gesto) | **PASS** | Invisível em `t=2,59 s` e na descida (`t=1,20 s`), visível após chegada (`> 4,34 s`), some após 1º gesto (`wheel`/ponteiro/tecla) |
| 7. Porta "Contato" (hover/foco `>= 8 sRGB`, janela e W/R `0%`, clique -> `/contato/`, `0` draws parado) | **PASS** | Hover `p95=51 / max=197 sRGB` + `cursor: pointer` · Foco teclado `p95=51 / max=197 sRGB` · Janela / W / R: `0` px alterados e sem `pointer` · Parado após sair: `0` renders · Clique abre `/contato/` (`contextoId=1`) |
| 8. Sabotagens reais (5/5 reprovam) | **PASS** | Fundo atrás do gatilho, `Esc` quebrado no bundle, frase visível na splash, porta muda no hover e janela com `pointer` — 5/5 detectadas |
| Console limpo | **PASS** | `0` erros de console/página, `0` avisos WebGL novos |

---

## 3. Regressões rodadas (`q5` e `q23`, porta `4426`)

- **`q5-rodada.mjs`:** **9/11 PASS** — idêntico à base `04dde46`, **0 regressões**:
  - PASS: `cancelamentosEBordas`, `splashEModoSemApi`, `linkDireto3GLento` (`h1=707 ms`, `volta1x=16,7 ms`), `canvasDepoisDaVolta` (`0%` × 4), `seguranca404`, `semJsESemWebGL`, `headerPassagemSemSalto` (`0 px` em `1440×900` e `844×390`), `sabotagens` (4/4), `consoleLimpo` (`0` erros), `artefatosAte5Mb` (`0,34 MB`), `20x mobile` (`83,2 ms`).
  - FAIL pré-existentes da `04dde46`: `checkBuildBytes` (teto antigo da Q5 já excedido pela Q24 no total 3D e com só `188 B` de folga no crítico; `obraSemThree=true` PASS) e `20x desktop` `ida-1` (`174,6 ms`, shader frio do tab-strip do Chrome; `med=8,3 ms`, `p95=8,4 ms`).
- **`q23-rodada.mjs`:**
  - PASS: Gate 2 (`GL 2,55–4,40 s = 0/0`, `t=0 = 0%/0%`), Gate 3 (`contato 2,14 sRGB`, `551cbad 45,14 sRGB`), Gate 4 (`passaporte PASS`), `parado=0/0`, `mem10=true`, `a11yUnica=true`, `futuras=true`, `390×844 cpu1x/4x` (`33,3 ms`).
  - Observações esperadas/pré-existentes: `checkBuildConsole` (6 avisos `X4000` pré-existentes da Q24), `1440×900 cpu4x` (`83,2 ms` sob máquina compartilhada, med `25 ms`), `bfcache` em Gate 5 (`diffPct=0,043%` porque o clique de saída do teste dispensa a frase inicial antes do `goBack`), e Gate 6 (`locator('header a')` do script antigo da Q23 assume 1 único `<a>` no header, antes da Q6 adicionar os links do Menu de Obras e Contato).

---

## 4. 3 maiores fraquezas

1. **Orçamento crítico acumulado da home (Q5 + Q6 + Q24):** a Q6 ficou dentro do próprio teto (`+5.884 B <= 6.144 B` gz no total 3D e `+3.282 B` gz no crítico), mas como a `04dde46` já tinha só `188 B` de folga no teto antigo da Q5, o teto antigo de `q5-rodada.mjs` agora estoura até a limpeza de peso da Q24 e/ou consolidação do `<script>` de `Header.astro` dentro de `Base.astro`.
2. **Interação da porta no celular (toque vs arrasto da Q4):** hoje `porta.ts` usa `pointerdown/pointerup` com limiar `<= 6 px` direto na `window`; quando a Q4 entrar na integração, o raycast da porta precisa migrar para o roteamento unificado de `navegacao/gestos.ts` (usando `quarto.obterPorta()` e `registrarGanchoPortaContato`) para evitar competição com gestos de arrasto e aproximação.
3. **Sem teste em aparelhos físicos nesta rodada:** validado em Chromium headless nos 4 tamanhos (incluindo dpr 3 e zoom 200%), ainda pendente o passe real no iPhone 13 e Redmi Note 9S no fecho da Fase 3 (inclusive comportamento de `100dvh` e barra do Safari ao abrir a gaveta do Menu de Obras).
