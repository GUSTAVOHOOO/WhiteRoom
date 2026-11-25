# Crítica Rodada 3 — Qualidade automática no celular

- **Alvo:** `GUSTAVOHOOO/galeria-qualidade` (`301997d`), base `462981d`, rodada 2 em `d2e350c` (`7,9`)
- **Veredito:** **FAIL — 8,2 / 10** (`PASS` exige `>= 8,5` e nenhuma troca perceptível ao visitante)
- **Repositório:** somente leitura (`git status --short` limpo; porta `4425` livre; saídas e scripts isolados em scratch)
- **Da base (citados, não contados):** `X4000` (`6` avisos em `materiais.ts`, Q24), peso antigo da Q24 em `modo-quarto` (`48.120 B > 43.630 B` na `462981d`) e delta total 3D da Q5 (`+14.702 B > 8.192 B` na `462981d`).

---

## 1. Até 3 falhas (mais grave primeiro)

### 1. Recuperação com `med <= 18` sobe em tela `60 Hz` rodando a `50 fps` (e `43 fps`) reais, causando zigue-zague entre gestos (`qualidade.ts:164-169, 199`)
- **Causa no código (`src/scripts/palco/qualidade.ts:164-169`):**
  - `if (nivel > 0 && !recuperacoes && med <= 18)` mantém `iniEstavel` vivo sempre que a mediana da janela de 5 quadros for `<= 18 ms`, e só exige `dt <= 18` no quadro exato da troca (`t - iniEstavel >= 2000`).
  - Em tela de **`60 Hz`** (`16,67 ms`/vsync), rodar a **`50 fps` reais** significa pular 1 vsync a cada 5 quadros (`[16,67, 16,67, 16,67, 16,67, 33,33]`, média `20,0 ms`). Nessa sequência a mediana ordenada é **sempre `16,67 ms <= 18`**. O mesmo vale até para **`42,8 fps`** (`3 × 16,67 + 2 × 33,33`, mediana `16,67 ms`).
  - Embora `!recuperacoes` limite a 1 subida por sessão contínua, toda pausa `> 50 ms` zera `recuperacoes = 0` preservando `nivel` (`qualidade.ts:199`), gerando zigue-zague `1 → 0 → 1` ou `2 → 1 → 2` a cada novo arraste/voo.
- **Prova em navegador (`inspect-r3.mjs` `rec50fps` nos 3 perfis móveis):**
  - Ciclo repetido `[16,67 × 4, 33,33]` (`50,0 fps`): subiu de `sombra-leve` (`nivel 2`) para `movimento-1.5` (`nivel 1`).
  - Ciclo repetido `[16,67 × 3, 33,33 × 2]` (`42,8 fps`): subiu de `movimento-1.5` (`nivel 1`) para `movimento-2` (`nivel 0`).
  - O gate (`qualidade-rodada.mjs:650-660`) testou apenas **1** quadro perdido isolado (`i === 55`) em 2 s, não quedas periódicas de `50 fps`.

### 2. Cauda exponencial de ~1 s em `enquadrarMovel` e arrasto mantém imagem borrada `~0,48–0,50 s` depois da parada visual (`navegacao/index.ts:252-265`, `palco.ts:371-376`)
- **Causa no código (`src/scripts/quarto/navegacao/index.ts:252-265`):**
  - `mov = Math.abs(dy) > 1e-3 || Math.abs(dp) > 1e-3` segura `setMov(true)` até o decaimento `exp(-9.5 * dt)` atingir `0,001°`, somado ao debounce de `50 ms` + `1` rAF (`palco.ts:371-376`).
  - Quando `|dy|` cruza `0,05°` (~0,5 px em tela móvel, movimento visualmente encerrado), ainda restam `ln(0,05 / 0,001) / 9,5 = 412 ms` de cauda subpixel + `~67 ms` de assentamento = **`~480 ms`** com a cena já parada porém em `dpr <= 2` (ou `1,5` / sombra `2048`), produzindo estalido de nitidez perceptível quase meio segundo após parar.
- **Prova em navegador (`inspect-r3.mjs` & `inspect-r3-fixcheck.mjs`, `390×844 dpr 3`):**
  - `enquadrarMovel` via botão `[data-nav-prox]`: **`1.169,4 ms`** totais até `1170 px`, dos quais **`481,9 ms`** após `|Δyaw| <= 0,05°` (e `315,6 ms` após `<= 0,01°`). Via swipe por toque (`pointerType: 'touch'`): **`1.178,3 ms`** até `1170 px`.
  - Arrasto rápido (`tailArrasto`, solto em `-32,345°` até `-34,69°`): **`897,0 ms`** após soltar até `1170 px`, sendo **`497,2 ms`** após `|Δyaw| <= 0,05°`.

### 3. Exceção durante voo deixa `sinalizarMovimento` preso em `true` para sempre (`navegacao/index.ts:220-278`)
- **Causa no código (`src/scripts/quarto/navegacao/index.ts:220-278, 633`):**
  - `tick()` limpa `raf = 0` (`linha 221`) e executa `curva.av`, `aplicarEDesenhar()`, `assentar()`, `resV` e `pendPop` sem `try/finally`. Qualquer exceção interrompe o loop antes de `setMov(false)` (`linhas 239, 277`), travando `movSinal === true` e `palco` em `emMovimentoPalco === true` (`dpr <= 2` / `sombra-leve`). (Também `cancelarV()` em `destruir()` linha `633` precede `desligarTodos(true)` sem `try/finally`.)
- **Prova em navegador (`inspect-r3.mjs` `excecaoNoVoo`, `390×844 dpr 3`):**
  - Ao lançar exceção simulada no 3º quadro de `aproximarObra('tracefarm', false)`: **`emMovimentoPalco: true`**, **`degrau: "sombra-leve"`**, **`width: 585`**, `emViagemNav: true` presos após o erro.
  - Em `navegação destruída no meio`, `aba oculta` e `Passagem cancelada`, `sinalizarMovimento` voltou limpo para `false` (`width = 1170`).

---

## 2. Verificação das 3 falhas antigas da Rodada 2 e enxugamento (Fase 1)

| Item R2 / Checklist | Status | Arquivo:linha / Evidência |
|---|---|---|
| **R2 Falha 1:** Câmera da Q4 resetada em `sombra-leve` / `dpr` / `redimensionar` / `contextrestored` | **Consertada** | `quarto.ts:333-355` (`sincronizarLuz`), `quarto.ts:494-497` (`!mudouCss && ouvintePosSincronizacao` -> `preservarCamera = true` sem `reaplicar()`), `quarto.ts:508-522`. `maxDeltaCam = 0` e `diffPct = 0%` nas 4 Obras × 3 perfis móveis, meio do voo, arrasto, pinça, rotação e `contextrestored`. *(Obs.: em `roteador.ts:485`, `palco.retomar()` roda antes de `notificarRetomadaQuarto` na linha `522`; só reescreveria 1 quadro oculto se houver perda de contexto/resize enquanto pausado na Exposição — `voltaPosCtxPausado` voltou em `tracefarm`, `1170`, `4096 + momentos`.)* |
| **R2 Falha 2:** Recuperação `16,5 ms` em `60 Hz`, `onPulso` e `onVisibilityChange` em `dpr <= 1,5` | **Parcial** | `palco.ts:157-163, 274-287` (`!desenhouDesdePulso` invariante à ordem `rAF ↔ draw`; porém removeu guarda de `20..33 ms` para chamadores sem rAF), `palco.ts:525-528` (`else notificarQualidade()` restaura `4096 + momentos` em `dpr 1,5`). Porém `qualidade.ts:164` (`med <= 18`) recupera a `50 fps` em `60 Hz` (Falha 1 acima). |
| **R2 Falha 3:** Salto pós-pouso `~4,41 s`, `400 ms` Redmi e ligação Q4 | **Parcial** | `modo-quarto.ts:599` + `palco.ts:366-370` (`imediato: true` assenta `dpr 3` em `1` quadro / `8,4 ms` após pouso `4,22 s`); `navegacao/index.ts:127-131, 193, 204, 239, 277, 458` (`40/40` pares em 20 voltas). Porém sem `try/finally` em `tick` (Falha 3) e cauda borrada de `~0,5 s` após parada visual em arrasto/`enquadrarMovel` (Falha 2). |
| **Enxugamento (`d829e97`)** | **Seguro** (1 ressalva da `601d366`) | `d829e97` apenas deduplicou helpers (`sincronizarLuz`, `ajustarHlr`, `lerDimCss`, `aquecerVitrines`) e inlinou constantes sem remover proteções (`luz.ts:285-291` ainda seta `momentosPendentes = !desativarMomentos` via `marcarSombraSuja()`). A única simplificação que relaxou algo foi `onPulso` em `601d366` (lacunas ociosas de `20..33 ms` fora de loop rAF). |
| **Gate (21 casos)** | **Válido, com lacunas** | Usa `window.__wrNavegacao` real; ajuste de `descidaDpr2Unico` (`qualidade-rodada.mjs:636-640`) é legítimo pelo pouso em `4,22 s` antes do header (`4,34 s`), mantendo `amostras780Count >= 10`, `semVoltaPos1170` e `quadrosExtrasAteCheio <= 2`. Controles `462981d`, `ab459e9` e `754fee1` reais reprovam; `4/4` sabotagens em `qualidade.ts` reprovam. Faltam testes de `50 fps` em `60 Hz`, exceção no voo e Passagem cancelada. |

---

## 3. Veredito dos gates e inspeção Fase 2

- **`qualidade-rodada.mjs 3` (porta `4425`):** **21/21 PASS em `681,6 s`** (`0` erros JS/console/WebGL novos).
- **`integra-rodada.mjs` (porta `4425`):** **8/8 PASS** (`ok: true`, `consoleLimpo: true`, `39/39` Esc/Voltar, `20/20` voltas).
- **Bytes (gzip nível 9 vs `462981d`):** Home JS `271.217 → 273.196 B` (**`+1.979 B`**, folga `69 B <= 2.048 B`); Home 3D total `281.437 → 283.416 B`; `modo-quarto.js` `48.120 → 48.511 B` (`+391 B`).
- **Inspeção dirigida (`inspect-r3.mjs` e `inspect-r3-fixcheck.mjs`, Chrome D3D11, `waitUntil: 'load'`):**
  - **Pouso `390×844 dpr 3`:** último draw em `780` (`qd 513`) → **`1` quadro (`8,4 ms`)** para `1170` (`qd 514`), depois **`0` desenhos** em `1,6 s`. Plaqueta `TraceFarm` nítida no recorte 3× (`390-pouso-plaqueta-3x.png`).
  - **4 Obras (`tracefarm`, `clipes`, `pde`, `setac2`) × 3 perfis (`390×844 dpr 3`, `412×915 dpr 2,625`, `844×390 dpr 3`):** com tempo monotônico, todas degradam `mov-2 → mov-1.5 → sombra-leve (2048)` → recuperam `60 Hz (4096 + momentos)` → param em `dpr` cheio e `4096 + momentos` com **`maxDeltaCam = 0`**, **`diffPct = 0,0000%` (`0` px)** e `gl.VIEWPORT === canvas`.
  - **Meio do voo (`pde`), pinça, Exposição em `sombra-leve`, rotação + `contextrestored`, aba oculta, Passagem cancelada:** `maxDeltaCam = 0`, `diffPct = 0,0000%`, `sombra = 4096 + momentos`, `w = 1170`.
  - **Desktop (`1440×900`) e notebook com toque (`1280×800` / `400×700` `hasTouch: false, maxTouchPoints: 10`):** `ativo: false`, **`0` trocas**, `4096 + momentos`, `deltaCam = 0`, **`0,0000%` diff**. *(Nota: Playwright `hasTouch: true` em `400×700` força `(pointer: coarse)` no Chromium e ativa modo celular; em notebook real com mouse/trackpad `(pointer: coarse)` é `false`.)*

---

## 4. O que só o celular real prova (roteiro de 5 minutos para o dono)

1. **Abrir o site limpo (`/`):** ver se os 4,3 s iniciais passam lisos no **iPhone 13** e no **Redmi Note 9S**, se o `dpr` cheio entra junto do pouso da câmera (~4,2 s) sem estalido atrasado na plaqueta da **TraceFarm** e sem tremor de 1 px no Redmi.
2. **Abrir `/?medir` (e `/?medir&sombra=leve` no Redmi):** tocar em **Copiar resultado** e conferir se FPS/pior quadro melhoraram frente ao teste anterior (Redmi `32,2 fps`, iPhone `56 fps`).
3. **Tocar e deslizar pelas 4 Obras (`TraceFarm`, `Clipes`, `PDE`, `SETAC²`):**
   - Ao deslizar de lado ou arrastar e soltar, reparar se o texto fica borrado por cerca de meio segundo depois que a tela já parece parada.
   - No Redmi, mover o dedo por 4–5 s: confirmar se os `400 ms` iniciais não parecem lentos demais, se a câmera **nunca** volta para a entrada quando a sombra cai, e se não fica alternando nítido/borrado em `60 Hz`.
4. **Entrar em uma Obra aproximada, girar o celular e trocar de app:** abrir a página da TraceFarm, voltar pelo botão Voltar, bloquear/trocar de app por 3 s e girar retrato ↔ paisagem ↔ retrato — conferir que volta sempre na mesma Obra, nítida e com sombra macia no pedestal branco.
