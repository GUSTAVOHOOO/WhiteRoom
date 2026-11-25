# Q8 — Rodada 1: Versão simples em HTML e movimento reduzido

- **Branch:** `GUSTAVOHOOO/galeria-q8-simples`
- **Base:** `4ea7185` (`GUSTAVOHOOO/galeria-integra` — Parte 3 aprovada 9,0)
- **Porta isolada:** `4428`
- **Decisão de movimento reduzido (item 4 do briefing):** aplicada conforme "Movimento e toque" em `docs/decisoes-galeria.md` — 3D montado na pose final por esmaecimento (`<= 0,26 s`), Passagem por esmaecimento (`<= 0,14 s`), Mini-mundos parados (Regra 16) e botão `"Versão simples"` visível.
- **Capturas (2 modos × 6 tamanhos = 12 PNGs em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q8-r1/`):**
  - `quarto-{1440x900,1920x1080,390x844,844x390,720x450,320x568}.png`
  - `simples-{1440x900,1920x1080,390x844,844x390,720x450,320x568}.png`

---

## 1. Posicionamento do botão `"Versão simples"`

- **Telas largas (`>= 769px`: `1440×900`, `1920×1080`, `844×390`):** botão discreto no **canto inferior direito livre** do Quarto (`position: fixed`, alinhado à margem direita do container `max-w-5xl`, mesma linha tipográfica `.wr-nav-item` da navbar aprovada, sem caixa nem sombra).
  - **Motivo:** colocá-lo dentro do `<nav>` da barra superior deslocava `Obras ▾` 120 px para a esquerda sobre a aresta diagonal cinza do teto, derrubando o contraste medido pela Q6 de `10,98:1` para `6,92:1` (`1440×900`), `6,60:1` (`1920×1080`) e `4,86:1` na descida (`844×390`). No canto inferior direito, o header da Q6 fica intocado (`0 px` delta na logo, contraste `>= 9,48:1`), `Header.astro` não precisa ser tocado (evitando conflito com a Q7) e a sobreposição com todas as 4 Vitrines (chegada e aproximadas), plaquetas, `Voltar`, barra móvel e frase inicial é **`0 px²`**.
- **Telas compactas e zoom 200% (`<= 768px`: `390×844`, `720×450`, `320×568`):** botão no **rodapé do Menu de Obras** (`.wr-menu-modo-mob`), com separador fino `border-parede` e alvo `>= 44×44 px` (`342×48`, `194×44`, `272×48`), mantendo a barra superior limpa e livre da frase inicial/barra móvel (em `720×450` a frase ocupa o canto inferior direito e a barra móvel o esquerdo).
- **Sem JS, fora de `/` ou já na versão simples:** oculto (`display: none`) para não exibir controle inerte. Na versão simples, `"Ver em 3D"` aparece no topo de `<main>` quando há WebGL2 e fica oculto/desabilitado com aviso claro (`[data-aviso-sem-webgl]`) sem WebGL ou com `?splash=falha`; sem JS há `<noscript>` explicativo.

---

## 2. Commits por item (gate primeiro)

| Etapa | Commit | Descrição |
| --- | --- | --- |
| Gate primeiro + controle | `51c65f1` | Cria `tools/gauntlet/q8-rodada.mjs` e registra `controle-4ea7185.json` provando que `4ea7185` reprova em todos os casos novos. |
| Item 1 (HTML da marca) | `3abddbb` | Estrutura `<main id="wr-conteudo" data-wr-pagina="quarto">` em `index.astro` com linguagem WhiteRoom (`papel`, linhas `border-parede`, `FRASE_INICIAL`, 4 Obras preservando `data-quarto-obras`/`data-obra-id`/`data-obra-link`, Contato, `"Ver em 3D"`, aviso sem WebGL e `<noscript>`) + leitura inicial de `?simples=1`/`wr_modo_simples`. |
| Item 2 (Alternância + rotas) | `4651f28` | Cria `AlternadorModo.astro` e `src/scripts/modo-simples.ts`; preserva contexto WebGL (`pausar`/`retomar`) e respeita `wr_modo_simples` em `splash/controlador.ts` e `rotas/{splash-estado,palco-ciclo,roteador}.ts`. |
| Item 3 (Movimento reduzido) | `6e18624` | Ouve `matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', ...)` em `modo-quarto.ts`, atualiza chegada/navegação ao vivo e pausa `atualizarQuadroMiniMundos` (Regra 16). |
| Enxugamento + medição fade | `8a45e5a` | Reverte `Base.astro`, inicia `modo-simples.ts` junto da navbar e mede a duração real do esmaecimento de chegada em `q8-rodada.mjs`. |
| Correção de contraste Q6 | `7533704` | Reverte `Header.astro` e move `"Versão simples"` para o canto inferior livre (`>= 769px`) e rodapé do Menu de Obras (`<= 768px`), medindo todas as 4 Obras aproximadas. |
| Ajuste final de bytes | `a65df61` | Enxuga 43 B gz em `index.astro`, `global.css` e `modo-simples.ts`, deixando o total 3D em `+1.899 B` vs `4ea7185` (`+6.143 B <= 6.144 B` no teto solo da Q6). |

---

## 3. Tabela PASS / FAIL (`a65df61`, porta `4428`)

| Suite / Critério | Status | Evidência |
| --- | --- | --- |
| `npx astro check` | **PASS** | `0 errors, 0 warnings, 9 hints` (141 arquivos). |
| `npx astro build` | **PASS** | 8 páginas estáticas geradas sem erros. |
| **Q8** — `controleBase` (`4ea7185`) | **PASS** | `reprovouTodos=true` (`btnSimples=false`, `btn3d=false`, `liveRed=false`, `simplesUrl=false`, `avisoFalha=false`). |
| **Q8** — `semJsESemWebGL` | **PASS** | Sem JS (`1440×900` e `390×844`), WebGL bloqueado e `?splash=falha`: `/` visível, rolável, header sólido, 4 Obras + Contato + 404 navegáveis, `"Ver em 3D"` oculto/desabilitado, aviso claro visível. |
| **Q8** — `alternanciaEContexto` | **PASS** | Pausa `palco` (`0` desenhos em `1,5 s`), mantém versão simples ao ir/voltar de `/obras/tracefarm/`, `/contato/`, `404` e `reload`, `Esc` de 1 nível + trava de Passagem intactos; `"Ver em 3D"` retoma mesmo WebGL (**`contextoId=1`, `0` perdas, `0` splashes extras**); entrada direta `/?simples=1` → `"Ver em 3D"` monta em pose final sem splash (`contextoId=1`). |
| **Q8** — `movimentoReduzido` | **PASS** | Chegada fade `272,5 ms` (`<= 300 ms`), sem viagem; Passagem `144 ms / 141 ms` (`<= 200 ms`); `0,00%` mudança nos Mini-mundos em `2 s` (`0` desenhos); `emulateMedia` ao vivo atualiza imediatamente (`q=true, n=true`, aprox `236 ms`, `0` px diff em `2 s`). |
| **Q8** — `layoutEAcessibilidade` | **PASS** | 6/6 tamanhos (`1440×900`, `1920×1080`, `390×844`, `844×390`, `720×450`, `320×568`): **`0 px²`** de sobreposição (chegada + 4 Obras aproximadas), alvos `>= 44×44 px`, `0` overflow horizontal (incl. zoom 200%), `Tab/Enter` entre modos. |
| **Q8** — `checkBuildBytes` | **PASS** | **`+1.899 B` (`1,85 KB`) gz** no total 3D (alvo `3 KB`, teto `5 KB`); crítico direto `+702 B`, transitivo `+872 B`; `0` scripts extras no Header/Obra. |
| **Q8** — `consoleLimpo` | **PASS** | `0` erros de console, `0` `pageerror`, `0` avisos WebGL novos. |
| **Integra (`a`–`i`)** | **PASS** | **9/9 PASS**, `consoleLimpo=true`, `distPose=0`, 39/39 Esc/Voltar, roteiro misto 20 voltas (`falhas=0`, ouvintes `32/5/5/3 → 32/5/5/3`, GL `55/11/19 → 55/11/19`, `ctxId=1`, `perdas=0`, `heapDelta=0,42 MB`). |
| **Q6 (`q6-rodada.mjs`)** | **PASS** | **10/10 PASS** sem afrouxar nenhum limite: `headerContrasteEPosicao` (`>= 9,48:1`, `deltaLogo=0 px`, `CLS=0`), `menuDeObras`, `acessibilidade`, `fraseInicial`, `portaContato`, `corrida3gETrocaDom`, `sabotagens` (5/5), `checkBuildBytes` (`total3d=+6.143 B <= 6.144 B`, economia vs R1 direto `2.320 B` / transitivo `1.773 B >= 1.600 B`), `consoleLimpo`. |

---

## 4. Bytes gzip (nível 9 em `dist/`)

| Artefato | Base `4ea7185` | Atual `a65df61` | Delta |
| --- | ---: | ---: | ---: |
| `index.html` | 6.232 B | **6.702 B** | +470 B |
| `Base.css` | 5.516 B | **5.632 B** | +116 B |
| `Base.js` | 130 B | **197 B** | +67 B |
| `Splash.js` | 31.915 B | **31.964 B** | +49 B |
| **Home crítico direto** | **43.793 B** | **44.495 B** | **+702 B** |
| `rotas.js` | 7.694 B | **7.864 B** | +170 B |
| **Home crítico transitivo** | **51.487 B** | **52.359 B** | **+872 B** |
| `navbar.js` (incl. `modo-simples.ts`) | 1.763 B | **2.634 B** | +871 B |
| `modo-quarto.js` | 50.196 B | **50.352 B** | +156 B |
| `animacao.js` / `pecas.js` / `navegacao.js` | 184.025 B | **184.025 B** | 0 B |
| **Home 3D total runtime** | **287.471 B** | **289.370 B** | **+1.899 B (1,85 KB)** |

---

## 5. Arquivos compartilhados tocados

Nenhum arquivo proibido foi tocado (`quarto/navegacao/`, `palco/`, `splash/{animacao,cena/}`, `quarto/{camera,geometria,linhas,luz,materiais,parametros,quarto}.ts`, `quarto/vitrines/`, `Header.astro`, `Base.astro`).

| Arquivo compartilhado | Bloco adicionado / alterado |
| --- | --- |
| `src/pages/index.astro` | Checagem de `?simples=1`/`wr_modo_simples` no script inline do `<head>`, `<AlternadorModo local="canto" />` e marcação HTML da marca em `<main>` preservando todos os atributos Q4/Q5. |
| `src/components/MenuObras.astro` | 2 linhas: import e `<AlternadorModo local="menu" />` no rodapé do painel (visível só em `<= 768px` e `html.quarto-ativo`). |
| `src/styles/global.css` | 1 bloco único no final do arquivo (`/* Q8: versão simples em HTML e alternador de modo */`). |
| `src/scripts/interface/navbar.ts` | 2 linhas: import e chamada `iniciarModoSimples()` em `iniciarNavbar()`. |
| `src/scripts/splash/controlador.ts` | Retorno imediato quando `root.dataset.wrModoSimples === '1'` e sinalização `wrSemWebgl` + evento `wr:sem-webgl` no `executarFallbackHtml`. |
| `src/scripts/rotas/splash-estado.ts` | 1 bloco único exportando `CHAVE_MODO_SIMPLES`, `estaModoSimplesAtivo()` e `definirModoSimplesSessao()`. |
| `src/scripts/rotas/palco-ciclo.ts` | Guardas de `estaModoSimplesAtivo()` em `agendarPreloadQuartoOcioso`, `garantirERetomarQuarto` (com parâmetro opcional `ignorarSimples`) e `restaurarVisualQuartoAposCancelamento`. |
| `src/scripts/rotas/roteador.ts` | Guardas de `estaModoSimplesAtivo()` em `executarTroca`, `restaurarPaginaAtual` e `pageshow` para manter a versão simples sem retomar o palco. |
| `src/scripts/quarto/modo-quarto.ts` | 1 bloco único no fim de `iniciarModoQuarto` (`mqlReduzido` ao vivo + wrapper de pausa em `vitrines.atualizarQuadroMiniMundos` + limpeza em `limparModo`). |

---

## 6. Três maiores fraquezas

1. **Margem apertada no teto solo da Q6 (`+6.143 B / 6.144 B`):** embora a Q8 tenha consumido apenas `+1.899 B` (`1,85 KB` gz — 1,15 KB abaixo do alvo de 3 KB), a soma acumulada `Q6 + Q8` sobre `e797f78` está a 1 B do teto solo da Q6; qualquer acréscimo futuro de Fase 3 (como Q7) exigirá o corte previsto do GSAP na splash ou revisão do orçamento integrado.
2. **Descoberta de `"Versão simples"` em retrato/zoom 200% (`<= 768px`) dentro do Menu de Obras:** para manter a barra superior limpa e não disputar espaço com a frase inicial e a barra móvel, quem chega no celular retrato precisa abrir `Obras ▾` para ver `"Versão simples"`. Em compensação, o botão nunca encosta em Vitrine, plaqueta, `Voltar`, barra móvel nem frase.
3. **Recriação do controlador de navegação ao alternar `prefers-reduced-motion` ao vivo:** como `quarto/navegacao/` não pode ser editado pela Q8, mudar `reducedMotion` em tempo real recria `nav` via `modo-quarto.ts` (preservando a Obra aproximada). Se o visitante estiver no meio de um arrasto de câmera no exato instante da troca de preferência do SO, o olhar volta ao centro. Além disso, testes reais com VoiceOver/TalkBack em iPhone 13 e Redmi Note 9S continuam pendentes.
