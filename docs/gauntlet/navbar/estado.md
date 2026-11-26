# Estado da Navbar Parede — Rodada 3 (handoff)

- **Branch:** `GUSTAVOHOOO/galeria-navbar` (base `6a9af92`, ponta R2 `468f0e8`, gate R3 `84c6363`)
- **Spec:** `C:/Users/Windows 11/.orca/bots/orquestrador/ferramentas/whiteroom/specs/spec-navbar-r3.md`
- **Contexto deste registro:** o worker anterior avançou além de `84c6363` com três commits (`a30ed0a`, `94894da`, `32d615d`) e deixou ajustes adicionais em `navbar.ts`, `regua-movel.ts`, `roteador.ts`, `global.css` e `docs/gauntlet/navbar/rodada-3/relatorio.json` (datado de `12:06`, antes das últimas edições no working tree). Em `32d615d`, `totalFrames` de `r3SaltoPorQuadro` havia sido alterado de `210` para `300` no gate e foi revertido para `210` nesta etapa de salvamento.

---

## 1. Situação da `spec-navbar-r3.md`, item por item

| Item da spec | Estado | Evidência em código e relatórios (`docs/gauntlet/navbar/`) |
| --- | --- | --- |
| **Leitura prévia + registro da crítica R2 no git** | **pronto e provado** | `docs/gauntlet/navbar/rodada-2/critica.md` commitada em `096d374`. |
| **Preservar itens já resolvidos (mira, Contato toque/teclado, tamanho v2, sem duplicata, peso `<= +4.096 B`, `q6`/`integra`)** | **parcial** | Em `rodada-3/relatorio.json` (`12:06`), `r2Item1`, `r2Item3Encanto`, `r2Item4CelularContato` e `bytes` (`284.044 B` vs `279.986 B`, `+4.058 B`) passaram. Porém: (1) `32d615d` afrouxou `r2Item3Encanto` de todas na parede para `>= 3` (`navbar-rodada.mjs:1234`) e desabilitou `continuoOk` fora de `--somente-r2` (`:1327`); (2) o corte de bytes dependeu de enxugar 21 arquivos fora da navbar em `94894da` + compactação extra em `roteador.ts`; (3) `q6` e `integra` não foram re-rodados na R3; (4) houve edições no working tree após `relatorio.json`. |
| **1. Âncoras 3D fixas + perspectiva + histerese** | **parcial** | `navbar.ts:13-16` define dois pares de âncoras fixas `SP` por item e `hom()` projeta na parede (`:63-68,334-348`), com histerese de 4 quadros em `go()` (`:74-85`) e preferência pela âncora atual `ci` (`:350-358`). Porém ainda há regras ad hoc em `testA()` (`clipes` `hw <= 0.088`, `porta` bloqueada em `yaw <= -16`) e todo o cabeçalho/piso continua guiado por `proibH` e exceções manuais. |
| **2. Troca de âncora ou parede↔piso por dissolve (150–250 ms), salto `<= 8 px`** | **parcial** | `go()` (`navbar.ts:74-85`) executa dissolve em `100 + 115 ms` (`215 ms`, `data-wr-dissolve="1"`). `rodada-3/relatorio.json` registrou `maxSaltoForaDissolvePx = 5.7 px` e `swapsVisiveis = 0` (`23–32` dissolves/viewport), mas esse run usou `totalFrames = 300` (passo de `0,20°/q` em vez de `0,286°/q` com `210`) e não cobre `1920x1080`, `900x460`, `2560x1080` nem os celulares. |
| **3. Zero cruzamento (`.wd`/`.wo`/`Versão simples`/arestas/molduras); sem âncora livre vai ao piso com dissolve** | **parcial** | `relatorio.json` marcou `desktop` `40/40`, `celular` `7/7` e `r3Varredura1Grau` `71/71` nos 7 viewports de `VPS_R3`. Porém: (a) a varredura de `1°` não inclui `900x460`, `1920x1080` e `2560x1080`; (b) a aprovação apoiou-se em dezenas de faixas e números mágicos por sala/`yaw`/tela em `navbar.ts`; (c) há edições sem reteste em `navbar.ts`, `regua-movel.ts` e `global.css`. |
| **4. `Versão simples` só com Quarto ativo; sem encostar em moldura no celular (`>= 12 px`, sem caixa)** | **parcial** | `global.css:49` oculta `.ws` fora de `.quarto-ativo`; `r3Item4SimplesSoQuarto` e `r2Item5VersaoSimples` passaram em `relatorio.json` (`1440x900`, `390x844`, `320x568`). Porém no celular depende de posicionamentos manuais fragmentados (`global.css:92-96` com `[data-obra='1'] .ws`, `regua-movel.ts:33,85-86`, `navbar.ts:280-281`), e as regras movidas para `global.css` ainda não foram retestadas. |
| **5. Menu aberto em `390x844` e `320x568` dentro da borda; `844x390` sem colisão no piso** | **parcial** | Passou no `relatorio.json` de `12:06` (`71/71` em `390x844`, `844x390` e `320x568`), mas via tabela hardcoded em `regua-movel.ts:94-118` e desvios manuais em `navbar.ts:368-393`; precisa de revalidação pós-edits. |
| **6. Arrasto rápido na régua do celular (`dx 54 px` em `~30 ms`) para no item certo** | **pronto e provado** *(revalidar pós-edits)* | `regua-movel.ts:3,55,69` referencia `YAWS = [32, 18, 8, -7, -24]` pelo índice `mI` no `pointerdown` em vez de usar `ultYaw` atrasado, e faz `snap(idxAlvo())` no fim do arrasto. Provado em `r3Item6ArrastoRapido` (`SETAC² 2026` → `Contato`, `yaw: 19`). |
| **7. Gate `navbar-rodada.mjs` mede `.wd`/`.wo`, `Versão simples` na varredura e salto `<= 8 px`** | **parcial** | Implementado em `84c6363` (`tools/gauntlet/navbar-rodada.mjs:408-412,602,1599-1684`) e validado contra o controle negativo `controle-468f0e8.json` (reprovado em varredura `1°`, maioria na parede, salto `1154.3 px` e `Versão simples`). Entretanto, `32d615d` havia alterado `totalFrames` para `300` (agora revertido para `210`) e relaxado verificações da seção R2. |
| **Prova: varredura `1°` (7 telas) + Obras + maioria na parede em `1280x720`, `1103x848`, `1635x664`** | **parcial** | `relatorio.json` (`12:06`) registrou `71/71` nos 7 viewports de `VPS_R3` e fração de itens na parede `0.767` (`1280x720`, `61/61` olhares com maioria), `0.770` (`1103x848`, `59/61`) e `0.754` (`1635x664`, `61/61`), mas antes das edições posteriores e sem rodar após reverter `totalFrames = 210`. |
| **Prova: controle `468f0e8` registrado** | **pronto e provado** | `docs/gauntlet/navbar/rodada-3/controle-468f0e8.json` commitado em `84c6363`. |
| **Prova: `q6` e `integra` rodados** | **não feito** | Não há execução de `q6-rodada.mjs` nem `integra-rodada.mjs` na rodada 3 (últimos relatórios são de 25/11). |
| **Entregáveis: `r3/site`, vídeo/sequência 60° (`1440x900`, `390x844`) e `rodada-3/notas.md`** | **não feito** | `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r3/` contém apenas 24 `.png` avulsos (sem `site/` e sem vídeo/sequência de quadros da volta de 60°), e `docs/gauntlet/navbar/rodada-3/notas.md` não existe. |

*(Obs. de escopo: arquivos proibidos listados na spec — `palco/`, `quarto/{linhas,materiais,geometria,luz,camera,parametros}.ts`, `porta.ts`, `vitrines/` — permaneceram intocados desde `6a9af92`; porém `94894da` alterou 21 arquivos em `quarto/`, `rotas/` e `splash/` para ganhar folga de bundle.)*

---

## 2. Números mágicos por sala / tela / yaw em `src/scripts/interface/navbar.ts`

*(Estado atual do arquivo após as edições salvas em `wip:`.)*

| Linha(s) | Condição | Valor(es) | Problema que tenta tapar |
| --- | --- | --- | --- |
| `13–16` | Por alvo (`SP`) | `pde: [-0.22, -0.3]`, `porta: [-0.55, -0.66]`, `setac2: [-0.98, -1.09]`, `tracefarm: [-1.01, -0.89]`, `clipes: [-0.155, -0.215]` | Achar dois pontos livres na parede longe de batentes e quinas para reduzir queda ao piso. |
| `135` | `bW >= 1800` / `aspect >= 1.9` / `1200 <= bW < 1360` / padrão | `lR + 172`, `110`, `84`, `40` | Empurrar `--vx` do botão `VOLTAR` para longe da logo e da quina/porta em `2560x1080`, `1635x664`, `1280x720` etc. (foi ajustado de `150` para `172` na última edição). |
| `192–204` | Geometria extra `arFix` | `we = Y_T - 0.7775 * sW`, `wd = Y_T - 0.2185 * sW`, `j0/j1 = xJ ± 0.19`, `z = -0.383`, `-0.643` (`0.175`), `[mn - 0.11, -0.62, 0.175, -0.5, 4]`, `[mn, 0.05, Y_T, -0.5, 5]` | Projetar moldura da janela, postes de vitrine, batente da porta (`k=4`) e linha auxiliar (`k=5`) para gerar `proibH`. |
| `211` | `(k === 4 && !pAp)`, `(k === 5 && (atId !== 'pde' \|\| ret))`, `(k === 2 && sh && yaw <= -12)` | pula segmento | Evitar que a linha `k=5` bloqueie outras obras além de `pde` e que a janela `k=2` feche o header em `h < 440` quando `yaw <= -12`. |
| `222` | `k === 5` / `k === 3` / demais × `sh`, `wide`, `ret` | `20 / 90 / 120`, `14 / 56 / 52`, `10 / 14` | Engordar `proibH` em torno de `k=5` e `k=3` conforme proporção da janela porque a projeção da linha sozinha não cobria a palavra/contorno. |
| `226` | Janela `k=2` (`jx1 >= jx0`) | `sh ? 28 : 44` (esq) e `sh ? 36 : 44` (dir) | Impedir `OBRAS`/`CONTATO` de encostarem na moldura da janela no header. |
| `229` | Canto `p3(1, mx)` | `prR[1] < yH1 + 120` | Estender `rx0` quando a quina direita quase toca a faixa do header. |
| `230` | `vVis && !ret && h > 500` | `[vX - 10, vX + vW + 10]` | Reservar caixa do `VOLTAR` no topo apenas quando ele não está no rodapé (`h > 500` e não retrato). |
| `231` | `atId === 'clipes' && w >= 360` | `w * (w < 1200 ? 0.445 : wide && !sh ? 0.464 : 0.454)` | Forçar um teto `rx0` percentual na aproximação de `Clipes` para evitar colisão de `OBRAS`/`CONTATO` com a aresta/vitrine. |
| `232` | `w < 360 && atId === 'setac2'` | `proibH.push([162, 260])` | Tampar faixa fixa em `320x568` na obra `SETAC²` onde `OBRAS` cruzava aresta. |
| `233` | `rx0 < 1e9` (`clipes`, `tracefarm`, `wide`, `sh` × faixas de `yaw`) | `0`, `96`, `18` (`yaw < -10`), `32` (`yaw < -2`), `144` (`yaw <= 8`), `0` (`yaw > 8`), `62` | Compensar o corte direito `rx0` por sala e ângulo em telas baixas (`844x390` / `900x460`) e largas (`1635x664` / `2560x1080`). |
| `234` | `sh && yaw > 8 && yaw <= 10.5` | `proibH.push([766, w])` | Bloqueio pontual da direita do header nessa janela estreita de `2,5°` em `h < 440`. |
| `236` | `minX` / `maxX` do header | `sh && atId === 'pde' ? 372 : lR + 14`; em `w < 360`: `w - 2` ou `min(w - 6, wsL - (yaw <= -26 ? 28 : 4))` | Empurrar `OBRAS` para `>= 372 px` em `PDE` (`900x460`/`844x390`) e desviar de `Versão simples` no topo direito em `320x568`. |
| `237` | `ret \|\| sh \|\| atId === 'clipes'` | `gap = 4` vs `12` | Espremer `OBRAS` e `CONTATO` no mesmo vão estreito nessas poses. |
| `268` | `ret && w >= 360 && ehOb` sem vão livre | `nDy = rd(h - 56 - obY)` | Jogar `OBRAS`/`CONTATO` para perto do rodapé quando não cabem no topo em `390x844` (ex. `aprox-porta`). |
| `280–281` | `simK` (`sh`, `ehOb`, `atId === 'clipes'`, `yaw <= -22`, `yaw < 18`, `wide`, `h > 500`) | `C / L (24) / V (118) / W (0.69*w) / R (w - wsW - 24)` | Ficar movendo `Versão simples` entre cinco cantos conforme sala/`yaw`/altura para escapar de quinas e do `VOLTAR`. |
| `335–343` | `testA` (`id === 'porta'`, `id === 'clipes'`) | `yaw <= -16`, `hw <= 0.088` (`0.155` nos outros), `sLo >= mn + 0.04`, `sHi <= 0.16/0.12`, janela `xJ ± 0.215`, `mg 6/8/14/16` | Impedir `Porta` de aparecer na parede à esquerda e estreitar `Clipes` para caber ao lado da janela. |
| `367–374` | `sh`, `sS[1]`, `vVis`, `yaw > 8`, `atId` | `limE` (`wsW+34 / 116 / 245 / 12` vs `72`), `limD` (`w*0.58 / w-wsW-34 / w-16` vs `w-72`), `colD`, `colY = 112` em `clipes && h > 500` | Escapar de `Versão simples`, `VOLTAR` e `Vitrine` quando itens caem no piso ou em colunas laterais por obra. |
| `380–390` | `yaw >= 21.5` (`sh`), `w < 1200 && yaw <= -28 && id === 'setac2'`, `setac2 && sh && k === 2`, `atId === 'tracefarm'` | Grade `2x2` em `x=300`; `x = 856`; `w - bw - 168, h - 44`; coords fixas `264/20/220/48` e `w - bw - 168/24` | Posicionamentos manuais por tela e obra no piso aberto porque o cálculo geral colidia com `Versão simples` ou com a vitrine. |

*(Acoplados fora de `navbar.ts`: `regua-movel.ts:95-105` usa coordenadas fixas para `w < 360 && vVis` (`x=60`, `252-bw`, `y=452,474,496`) e `:85-86` desloca `Versão simples` em `translate3d(76px,-462px,0)` / `-24px`; `global.css:92-96` usa `.wv { left: 56px }`, `.ws { bottom: 104px }` e `[data-obra='1'] .ws { bottom: 92px }` em portrait.)*

---

## 3. Opinião técnica: a abordagem de faixas proibidas por caso tem conserto?

**Não — do jeito atual ela precisa ser substituída por uma regra geral.**  
Cada constante específica (`atId === 'setac2'`, `yaw > 8 && yaw <= 10.5`, `w < 1200 && yaw <= -28`, `x = 856`) tapa um frame falho de um viewport conhecido e cria colisões nos vizinhos ou em larguras não testadas (`900x460`, `1920x1080`, `2560x1080`). Além disso, misturar cálculo de vãos contínuos com limiares descontínuos gera micro-ajustes difíceis de prever e obriga o código de `navbar.ts`, `regua-movel.ts` e `global.css` a carregarem exceções acopladas.

**Regra geral recomendada:**
1. **Obstáculos reais projetados, sem ramos por sala/`yaw`:** Projetar em 2D usando a mesma `mvp` apenas a geometria real da cena (quinas da sala, janela, porta quando visível/aproximada, caixa 3D da vitrine em foco via `alvos`/medidas reais) + os retângulos medidos da UI fixa (logo, `VOLTAR`, régua móvel). Nada de `atId === '...'`, `yaw > 8` ou faixas `162..260`/`[766, w]`.
2. **Candidatos canônicos com histerese + dissolve (mesmo padrão das âncoras 3D):** Para `OBRAS`, `CONTATO`, `VOLTAR` e `Versão simples`, definir de 2 a 3 posições canônicas claras por elemento (preferida + 1–2 recuos limpos), validar interseção contra os obstáculos reais com uma única folga uniforme (ex. `12–16 px`) e manter o slot atual por histerese até colidir ou o preferido ficar livre por `N` quadros — trocando **sempre com dissolve**, nunca deslizando através de quinas.
3. **Resolvedor único de piso/colunas:** Quando itens caem no piso (menu aberto, obra aproximada ou retrato), calcular as zonas livres reais abaixo do topo e acima da régua móvel/rodapé usando as larguras medidas reais (`dimsP`) e escolher linha horizontal ou duas colunas laterais livres da vitrine projetada, sem coordenadas fixas por obra.

---

## 4. Proposta de próximas etapas pequenas (cada uma < 1h, com prova)

1. **Etapa 1 — Linha de base honesta pós-revert (`~30 min`)**  
   Rodar `navbar-rodada.mjs` (já com `totalFrames = 210` restaurado) no estado atual salvo e revisar se os relaxamentos de `32d615d` na seção R2 (`continuoOk` / `paredeCount1440`) fazem sentido ou devem ser reavaliados face à spec R3.  
   *Prova:* `relatorio.json` com `totalFrames = 210` + lista exata de falhas (incluindo verificar `900x460`, `1920x1080`, `2560x1080` em varredura `1°`).
2. **Etapa 2 — Substituir `proibH` ad hoc do header e `Versão simples` pela regra geral de candidatos + obstáculos projetados (`~45 min`)**  
   Remover os desvios por `atId`/`yaw`/`sh` de `navbar.ts` (`L135, 211, 222, 231–237, 280–281`) usando projeção real de obstáculos + 2–3 slots canônicos com dissolve.  
   *Prova:* `npm run build` + `navbar-rodada.mjs --somente-r3` PASS em varredura `1°` (incluindo `900x460`) e `r3SaltoPorQuadro <= 8 px` com `totalFrames = 210`.
3. **Etapa 3 — Unificar layout do piso e celular (`390x844`, `844x390`, `320x568`) sem coordenadas hardcoded (`~45 min`)**  
   Substituir `ord` fixo em `regua-movel.ts:95-105`, `[data-obra='1'] .ws` em `global.css:95` e `x = 856` / `colY` especial em `navbar.ts:374-390` por um resolvedor único baseado em área livre real.  
   *Prova:* `navbar-rodada.mjs` (`desktop`, `celular`, `r2Item5VersaoSimples`, `r3Item4SimplesSoQuarto`, `r3Varredura1Grau`, `r3Item6ArrastoRapido`) PASS em todas as larguras (`320` a `2560`).
4. **Etapa 4 — Orçamento de bytes (`<= +4.096 B`) + gates `q6` e `integra` (`~45 min`)**  
   Confirmar que a remoção dos ramos especiais devolve folga confortável em `navbar.ts`/`global.css` (`<= +4.096 B` vs `6a9af92`) e auditar/rodar `q6-rodada.mjs` e `integra-rodada.mjs` para garantir que os cortes de `94894da` não causaram regressão.  
   *Prova:* `navbar-rodada.mjs` completo (`11/11` sabotagens), `q6-rodada.mjs` e `integra-rodada.mjs` PASS sem afrouxar limites.
5. **Etapa 5 — Entregáveis visuais e documentação final da R3 (`~30 min`)**  
   Gerar `dist/` em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/navbar/r3/site`, gravar a sequência/vídeo da volta de 60° em `1440x900` e `390x844` em `.../ideias/navbar/r3/`, inspecionar tudo em tamanho cheio e fechar `docs/gauntlet/navbar/rodada-3/notas.md`.  
   *Prova:* `git status --short` vazio, `notas.md` registrado e inspeção visual concluída.

---

## Etapa 1 — Gate honesto e linha de base (`7154bb2` → atual)

- **Gate restaurado para `84c6363`:** commit `7154bb2` (`wip: gate volta às regras de 84c6363`), deixando `git diff 84c6363 -- tools/gauntlet/` vazio (restauradas `r2Item3Encanto` linha 1234 para `every(parede)`, `continuoOk` linha 1327 ativo sempre, espera fixa de `120 ms` em `desktop` linha 830 e `esperarYawEDissolve` original linhas 1484–1503; `totalFrames = 210` já havia voltado em `098963e`).
- **Auditoria do commit `94894da` (21 arquivos):** 20 de 21 arquivos apenas encurtam sintaxe ou movem telemetria/debug para `telemetria.ts` e `splash/cena/debug.ts` (com `_d()`) sem alterar comportamento visível; exceção: `src/scripts/rotas/roteador.ts`, que removeu o listener capture em `[data-menu-obras] a[href]` (depois reintegrado em `cb8c31d`).
- **Resultado da rodada completa (`node tools/gauntlet/navbar-rodada.mjs`, `728,5 s`, `docs/gauntlet/navbar/rodada-3/linha-de-base.md` e `relatorio.json`):** **FAIL**.
  - **Passaram:** `checkBuild`, `bytes` (`284.076 B`, `+4.090 B <= +4.096 B`, folga de apenas `6 B`), `regraNova`, `celular` (`7/7`), `r2Item1`, `r2Item4CelularContato`, `r2Item5VersaoSimples`, `r3ParedeMaioria` (`61/61` em `1440`/`1280`/`1635`, `59/61` em `1103`), `r3SaltoPorQuadro` (`max = 6,0 px <= 8,0 px`, `swapsVisiveis = 0`, `totalFrames = 210`), `r3Item4SimplesSoQuarto`, `r3Item6ArrastoRapido`, `semJsWebglPerf` (`p95 = 0,9 ms`), `sabotagens` (`11/11`), `consoleLimpo`.
  - **Falharam (4 suítes / 13 ocorrências):**
    1. `desktop` (`35/40`): `1440x900:obra-clipes` (`cr=4,39`), `1440x900:obra-pde` (`cr=2,71`), `1635x664:obra-setac2` (`cr=6,00`), `1103x848:obra-clipes` (`cr=4,39`), `1103x848:obra-pde` (`cr=2,68`) — contraste abaixo de `7,0` por medir aos `120 ms + 2 rAF` durante dissolve de `215 ms` (sem colisão nem cruzamento).
    2. `r2Item2Varredura` (`113/115` + `continuoOk=false`): `1440x900:aprox-pde-fechado` (`cr=4,93`), `1635x664:aprox-setac2-fechado` (`cr=6,00`) pelo mesmo dissolve em curso aos `140 ms`, mais `maxSaltoHeaderPx = 587,0 px > 130 px` (`continuoOk=false`: regra R2 incompatível com salto via dissolve da R3).
    3. `r2Item3Encanto`: `paredeMaioriaOk = false` (`paredeCount1440 = 3/13` com **todos** os itens na parede vs `>= 7/13` exigido em `84c6363`).
    4. `r3Varredura1Grau` (`493/497`): `1280x720:y-23` (`cr=5,24`), `1635x664:y-29` (`cr=1,41`), `1103x848:y27` (`cr=1,88`), `844x390:y-27` (`cr=5,24`) — contraste baixo por corrida em `esperarYawEDissolve` de `84c6363` (lê `!data-wr-dissolve` antes do próximo rAF iniciar o dissolve e captura o quadro durante o fade; `col=[]` e `cruz=[]` em todas).
- **Atenção para Etapa 2:** `900x460`, `1920x1080` e `2560x1080` só rodaram os 4 quadros sem medição de pixel do bloco `desktop` (não entram na varredura `1°` nem em `r3SaltoPorQuadro`), e a folga de bundle está em apenas `6 B` (`+4.090 B / +4.096 B`).

---

## Etapa 2 — Posições simples e previsíveis (protótipo `navbar-r4`)

Direção adotada a partir do feedback do dono (26/11): substitui as "âncoras na parede" e o cabeçalho deslizante da R3 por posições fixas e previsíveis, mantendo a mudança de lado apenas na lista de obras.

### O que mudou
- **Cabeçalho sempre fixo (`Header.astro`, `global.css`, `navbar.ts`):** logo + `WhiteRoom` à esquerda; `OBRAS`, `CONTATO` e `VOLTAR` sempre na mesma ordem, espaçamento (`gap-5`) e posição em todas as obras e na Home (`VOLTAR` reserva seu lugar no flex do Quarto com `visibility: hidden` na Home e só aparece dentro de uma obra, sem deslocar `OBRAS`/`CONTATO`). Removido `--vx` e todo deslocamento horizontal do cabeçalho (`maxSaltoHeaderPx = 0,0 px`).
- **Lista de obras com 2 posições fixas (`navbar.ts`, `global.css`):** apenas os 4 itens de obra mudam de lado entre coluna à esquerda (`padX`) ou coluna à direita (`w - padX - colW`), sempre na mesma altura vertical centralizada na área livre entre o cabeçalho e `Versão simples`, com alinhamento uniforme à esquerda (`justify-content: flex-start`). Escolha geral por medição 2D projetada das vitrines (`alvos`) + arestas reais do cubo da sala (`sala = [mn, mx]`), histerese espacial (`HYST_PX = 48 px`) + debounce temporal (`4` quadros) e troca coordenada com o dissolve existente (`100 + 115 = 215 ms`).
- **`Versão simples` em lugar fixo reservado (`global.css`):** fixada no canto inferior esquerdo (`left: max(24px, safe-area)`, `bottom: max(16px, safe-area)`), sem `translate3d` nem `simK` no desktop, nunca cortada.
- **Celular (`< 600 px`):** preservado o comportamento que já passava na R3 (`regua-movel.ts`, `VOLTAR` no rodapé esquerdo e `Versão simples` acima da régua/rodapé sem cortes em `390x844` e `320x568`).

### Números mágicos removidos vs mantidos
- **Removidos:** todos os **19/19** grupos de números mágicos por sala / `yaw` / tela listados na seção 2 deste arquivo em `src/scripts/interface/navbar.ts` (`SP` com âncoras por obra, breakpoints de `--vx`, `arFix` extra, ramos `k===2/4/5`, multiplicadores de `proibH`, cortes percentuais de `clipes`, faixas fixas de `setac2`/`yaw 8..10.5`, `minX=372` de `pde`, `simK` em 5 cantos, `testA` por obra, `colD`/`colY` por obra e grade/coords fixas de `tracefarm`/`setac2`).
- **Restantes (com motivo):**
  - Em `navbar.ts`: apenas constantes gerais de layout/física independentes de sala ou viewport (`Y_T/Y_P = ±0,5`, `HYST_PX = 48 px`, recuo proporcional `cl(w*0.025, 24, 48)`, folga vertical `12 px`, altura mínima de toque `44 px`, proporção geral da caixa de vitrine `(topoY - Y_P) * 0.34`, quebra celular `w < 600` e dissolve `100 + 115 ms` / `4` quadros).
  - Em `regua-movel.ts` e `global.css` (`@media (max-width: 599px)`): mantidas intencionalmente as regras do celular `< 600 px` (`YAWS`, `STEP = 54`, layout compacto `< 360 px`) conforme instrução de preservar o que já passava no celular.

### Prova, prévia e capturas
- **`npm run check`:** PASS (`0 errors, 0 warnings`, 140 arquivos).
- **`npm run build`:** PASS (`8` páginas estáticas).
- **Bundle (`bytes`):** `281.954 B` (`+1.968 B` vs base `279.986 B`, limite `+4.096 B` — redução de `-2.122 B` gz frente à Etapa 1).
- **Prévia para o dono:** `dist/` copiado para `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/navbar-r4/`.
- **Capturas (`docs/gauntlet/navbar/rodada-4/`):** `1440x900` e `1920x1080` (`home-repouso`, `home`, `tracefarm`, `clipes`, `pde`, `setac2`) e `390x844` (`home`, `home-aberto`, `tracefarm`).

### Auditoria no gate R3 sem alterações (`tools/gauntlet/navbar-rodada.mjs --sem-build --sem-sabotagens`)
- **Passaram:** `bytes` (`+1.968 B`), `regraNova` (`10/10`), `r2Item1` (mira `559 px`, régua Contato, Enter duplo), `r2Item4CelularContato`, `r2Item5VersaoSimples` (`1440x900`, `390x844`, `320x568`), `r3SaltoPorQuadro` (`0,0 px` fora de dissolve, `0` swaps visíveis, `4` dissolves nos 4 viewports), `r3Item4SimplesSoQuarto`, `r3Item6ArrastoRapido`, `semJsWebglPerf` (CPU 4× `p95 = 0,4 ms`), `consoleLimpo` (`0` erros) e `390x844` retrato em `celular` (`4/4`).
- **Falham por causa da direção nova:**
  1. `r3ParedeMaioria` (`0/61`) e `r2Item3Encanto` (`paredeMaioriaOk=false`, `0/13`; `tamanhoV2Ok=false` por `h=17 px` de texto em coluna `0.8125rem` vs texto grande `1.1875rem` na parede; `semDuplicataOk=true`): âncoras na parede foram substituídas pelas 2 colunas laterais fixas.
  2. `desktop` (`24/40`), `celular` (os 3 quadros de `844x390` paisagem `>= 600 px`), `r2Item2Varredura` (`35/115`, com `maxSaltoHeaderPx = 0,0 px` e `continuoOk = true`) e `r3Varredura1Grau` (incl. `390x844` `65/71` e `320x568` `67/71`): falhas por `cruzamentos` de pixel de `OBRAS`/`CONTATO`/`VOLTAR`/`SIMPLES` fixos e da coluna lateral sobre arestas/sombras 3D do cenário (`col = []`, `alvosPequenos = []`, `overflowX = false`, `baselineOk = true`, `regua = ok`).
- **Defeitos reais observados (contraste `< 7,0` em telas estreitas/baixas):**
  1. `1103x848:aberto` (`desktop`, `cr = 5,60 < 7,0`) e `844x390:y-25..-22` (`r3Varredura1Grau`, `cr = 6,67..6,92 < 7,0`): em larguras menores com menu aberto na Home, quando há vitrines próximas das duas bordas, a coluna lateral (`~170 px`) encosta sobre a borda acinzentada de uma vitrine vizinha, reduzindo o contraste abaixo de `7:1` (embora acima de `4,5:1`).
  2. `390x844:aprox-porta-f` (`r3Varredura1Grau`): `Versão simples` no canto inferior esquerdo (`bottom: 92 px`) cruza a aresta vertical do batente da porta (`cr = 14,52`, sem corte nem colisão de UI).

---

## Etapa 4a — Dois modos (parede na visão geral, coluna dentro da obra) + correções

Ajuste a partir do retorno do dono (26/11) sobre a Etapa 2, mantendo o cabeçalho sempre fixo e restaurando os nomes na parede exclusivamente na visão geral (Home), sem trazer de volta os 19 grupos de números mágicos por sala / `yaw` / tela da R3.

### O que mudou
- **Dois modos explícitos (`navbar.ts`, `global.css`):**
  - **Visão geral (Home, `!ehOb`, `w >= 600 px`):** lista oculta em repouso; ao clicar em `OBRAS`, os 4 nomes das obras aparecem projetados em perspectiva 3D **na parede** (`data-modo="parede"`, `hom()`, `font-size: 1.1875rem`), com dissolve ao entrar/sair de quadro ou trocar de modo e mira tracejada ligando o nome na parede ao topo da vitrine em hover.
  - **Dentro de uma obra (`ehOb`, `w >= 600 px`):** mantém a lista lateral em 2 colunas fixas (`data-modo="coluna"`) no canto livre, exatamente como na Etapa 2.
  - **Cabeçalho fixo (`Header.astro`, `global.css`):** logo + `WhiteRoom`, `OBRAS`, `CONTATO` e `VOLTAR` permanecem sempre fixos (`maxSaltoCabPx = 0,0 px` em 10/10 telas).
- **Regra geral única para o modo parede (0 números mágicos por sala / `yaw` / tela):**
  - Projeção geométrica pura por raio da câmera da Home `(px, pz)` através do centro de cada vitrine `(cx, cz)` até as duas paredes de fundo (`x = mn` e `z = mn`), respeitando os vãos arquitetônicos reais (quinas da sala e abertura da janela `[xJ ± 0,22]`).
  - Colisões com bordas da tela, cabeçalho medido (`getBoundingClientRect()` via interseção exata com o quadrilátero inclinado `hitQuad`), vitrines ou irmãos na mesma parede são resolvidas por regra geral: deslocamento contínuo dentro do vão livre da parede + redução uniforme de escala (`[1, 0.9, 0.8, 0.7, 0.6]`) e altura arquitetônica comum (`[0.275, 0.245, 0.215]`), sem nenhum ramo por obra, `yaw` ou viewport.
- **Lado da coluna congelado durante o voo (`emViagem`, `navbar.ts`):**
  - Enquanto `emV === true`, a coluna mantém `colLock` (lado da partida) sem recalcular `scoreL`/`scoreR` nem atualizar `ultFoco`, decidindo uma única vez na chegada (`!emV`). Oscilação dupla eliminada (`maxTrocasPorMudanca = 1` nas 8/8 telas `>= 600 px`).
- **`Versão simples` inteira e com recuo seguro em todas as larguras (`global.css`, `regua-movel.ts`, `navbar.ts`):**
  - Removido completamente `translate3d(76px,-462px,0)`, `translate3d(-24px,0,0)` e `[data-obra='1'] .ws { bottom: 2px }` de `regua-movel.ts`; nenhum `transform` em JS é aplicado sobre `.ws`.
  - Em `>= 600 px`: fixa no canto inferior esquerdo (`left: max(24px, safe-area)`, `bottom: max(16px, safe-area)`). Em `360..599 px`: acima da régua/rodapé (`bottom: 104px` / `92px`). Em `< 360 px`: fixa no topo direito (`top: 10px; right: 8px; width: 60px`) tanto na Home quanto em todas as obras e na porta.

### Prova, prévia e capturas
- **`npm run check`:** PASS (`0 errors, 0 warnings`, 140 arquivos).
- **`npm run build`:** PASS (`8` páginas estáticas).
- **Bundle (`bytes`):** `283.866 B` (`+3.880 B` vs base `279.986 B`, limite `+4.096 B` — folga de `216 B`).
- **Prévia para o dono:** `dist/` copiado para `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/navbar-r5/`.
- **Capturas (`docs/gauntlet/navbar/rodada-5/`):** `1440x900` e `1831x904` (`home-fechada`, `home-obras`, `tracefarm`, `pde`); `390x844` e `320x568` (`home`, `tracefarm`).

### Resultado do gate R4 (sem alterar `tools/gauntlet/`, `docs/gauntlet/navbar/rodada-5/relatorio.json`)
- **Passaram:** `bytes` (PASS), `r4CabecalhoFixo` (**10/10 telas**, `salto = 0,0 px`), `r4VersaoSimples` (**10/10 telas**, inclusive `320x568` em todas as obras e porta), `r3SaltoPorQuadro` (**4/4 telas**, `max = 6,6 px <= 8,0 px`, `maxHeader = 0 px`, `swapsVisiveis = 0`), `r2Item1` (mira `op = 1`, `145 px`, régua Contato, Enter duplo), `r2Item4CelularContato`, `r2Item5VersaoSimples`, `r3Item4SimplesSoQuarto`, `r3Item6ArrastoRapido`, `semJsWebglPerf` (CPU 4× `p95 = 0,4 ms <= 1,0 ms`), `sabotagens` (**14/14**), `consoleLimpo` (`0` erros), `390x844` em `celular` (`4/4`) e `maxTrocasPorMudanca = 1` nas **8/8 telas `>= 600 px`** em `r4ListaColunas`. Contraste `< 7:1` em `desktop` zerado (`0` ocorrências; `1103x848:aberto` resolvido).
- **Falham por desenho (esperado até o gate ser ajustado para os dois modos):**
  1. `r4ListaColunas` (`0/8` no veredito global): o gate R4 exige `modo === 'coluna'` e `<= 2` valores de `x` também na Home e nos `yaws` da Home, onde agora vigora o modo parede (`modo === 'parede'`); dentro das obras e nas transições animadas (`maxTrocasPorMudanca = 1`) passou em todas as 8 telas.
  2. `r2Item3ColunaSemDuplicata`: mede `1440x900` na Home (`yaw=0`) esperando `modo === 'coluna'`, enquanto na Home agora os itens estão em `modo === 'parede'` (`fs = 19 px`, `h = 44–45 px`); `semDuplicataOk` (`contatos390 = 1`) passou.
  3. `desktop` (`23/40`), `celular` (`844x390`, `0/3`), `r2Item2Varredura` (`44/115`, `maxSaltoHeaderPx = 0,0 px`) e `r3Varredura1Grau`: cruzamentos de pixel do cabeçalho fixo (`OBRAS`/`CONTATO`/`VOLTAR`) e `Versão simples` fixa sobre arestas/sombras 3D do cenário (mesmo comportamento estrutural da Etapa 2/R4; `col = []`, `alv = []`, `cx = []`, `overflowX = false`).
- **Observações / defeitos residuais:**
  1. `r3Varredura1Grau` em `844x390:y-25..-21`: contraste `6,02–6,04 < 7,0` em 4 ângulos extremos da tela paisagem baixa (`390 px` de altura).
  2. `regraNova`: `tecladoOk` sofreu timeout transitório sob carga do SwiftShader no run completo (`erroRegra: Timeout 30000ms`), embora os 8 sub-itens anteriores tenham passado e a reprodução isolada do fluxo completo de teclado (`Voltar ao Quarto -> ArrowDown x2 -> Enter -> Clipes`) tenha passado integralmente.
  3. Em `1440x900:yaw0` após `yaw=-10`, `PDE` havia ocultado por borda da AABB inclinada contra o logo (`0,3 px` de margem); corrigido em seguida trocando o teste de AABB pelo quadrilátero inclinado real (`hitQuad`) em `navbar.ts` (recompilado e verificado nas capturas finais e na prévia `navbar-r5`).

---

## Etapa 5a — Modo parede da Home sem defeitos (`f4e38af` → atual)

Correção exclusiva dos Defeitos 1 e 2 de `docs/gauntlet/navbar/rodada-5/gate.md` (`r5HomeParede` de `2/8` para `8/8` PASS), mantendo `tools/gauntlet/` intocado e zero números mágicos por tela, sala ou `yaw`.

### O que mudou (solução geral, 0 números mágicos)
- **Escala e altura uniformes no conjunto (`src/scripts/interface/navbar.ts`):** `resolverParede` passou a testar `(hM, yMid)` em laço externo único para os 4 itens juntos (`hM` de `0,100` a `0,080` em passos de `0,005`; `yMid` de `0,300` a `0,190` em passos de `0,022`), eliminando a divergência de escala individual que quebrava `alturaMundo` em `900x460` e nunca ocultando item em tela baixa (`844x390`).
- **Obstáculos reais medidos + AABB real do texto (`navbar.ts`):**
  - Removido `hitQuad` (que deixava a AABB inclinada de `PDE SOLVER STUDIO` invadir `LOGO` em `1440x900`, `1920x1080` e `2560x1080`); o teste agora usa a AABB real da faixa de texto medida via `Range` (`trc`) contra `hdrObs` (`logoA` inteiro + texto medido de `OBRAS`/`CONTATO`), vitrines projetadas (`projAlvoBox`), arestas arquitetônicas reais projetadas via `segs3` (teto, quina central, moldura da janela `[xJ ± 0,19]` e batente da porta via `alvos` `'porta'`) e o limite geométrico da sombra solar projetada pelas paredes frontais (azimute `51°`, elevação `41°`, penumbra `PEN_SOL = 0,07`).
  - Escolha conjunta por parede preservando a ordem espacial natural dos alvos e minimizando o deslocamento a partir do raio câmera→vitrine (`hitWall`).
- **Quebra tipográfica geral para títulos longos na parede (`src/styles/global.css`):** `.wi[data-modo='parede']` recebeu regra tipográfica única (`white-space: normal; max-width: 9.6rem; line-height: .96; padding: 0`), quebrando títulos longos em duas linhas de mesma escala (`PDE SOLVER / STUDIO`) enquanto títulos curtos seguem em linha única, com fração vertical real `tf` medida do DOM em `medirItens()`.
- **Economia de bytes na navbar (sem tocar fora dela):** simplificações em `navbar.ts` e `global.css` (remoção de `hitQuad`, unificação de `hitWall`, `segs3`, `drawM`, `mkSl` e laços L/R na coluna) economizaram **`-268 B` gz** sobre o primeiro protótipo (`+4.315 B` → **`+4.047 B`** vs base `6a9af92`, limite `+4.096 B`, folga **`49 B`**).

### `r5HomeParede` antes → depois por tela (`2/8` → `8/8 PASS`)
| Tela | Antes (R5 — `e99e152`) | Depois (R6 — `f4e38af`) |
| --- | --- | --- |
| `1440x900` | **FAIL** (`pde x LOGO`, `pde` sombra `g=14,1 s=43,2`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,300`, `cr=14,60`, `0` cruzamentos) |
| `1635x664` | **FAIL** (`pde` aresta porta `g=95`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,278`, `cr=14,48`, `0` cruzamentos) |
| `1103x848` | **PASS** (`4/4`, `cr=14,48`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,300`, `cr=14,61`, `0` cruzamentos) |
| `1920x1080` | **FAIL** (`pde x LOGO`, `pde` sombra `g=15,3 s=43,2`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,300`, `cr=14,61`, `0` cruzamentos) |
| `1280x720` | **PASS** (`4/4`, `cr=14,47`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,300`, `cr=14,61`, `0` cruzamentos) |
| `900x460` | **FAIL** (`altM 0,08..0,10`, `clipes`/`pde` aresta) | **PASS** (`4/4`, `altM=0,090`, `yM=0,234`, `cr=14,47`, `0` cruzamentos) |
| `2560x1080` | **FAIL** (`pde x LOGO`, `pde` sombra `g=15,2 s=43,2`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,300`, `cr=14,61`, `0` cruzamentos) |
| `844x390` | **FAIL** (`3/4`, falta `clipes`) | **PASS** (`4/4`, `altM=0,100`, `yM=0,212`, `cr=14,34`, `0` cruzamentos) |

### Prova, prévia e capturas
- **`npm run check`:** PASS (`0 errors, 0 warnings`, 140 arquivos).
- **`npm run build`:** PASS (`8` páginas estáticas).
- **Bundle (`bytes`):** `284.033 B` (`+4.047 B <= +4.096 B`, folga `49 B`; `navbarJs = 6.794 B`, `baseCss = 5.048 B`).
- **Suíte direcionada (`r5HomeParede` + `sabotagens`):** `node tools/gauntlet/navbar-rodada.mjs --somente-r5 --sem-build` → **PASS (`190,3 s`)**: `bytes` PASS, `r4CabecalhoFixo` **10/10**, `r5HomeParede` **8/8**, `r4ListaColunas` **8/8**, `r4VersaoSimples` **10/10**, `sabotagens` **15/15**, `consoleLimpo` **0 erros**.
- **Rodada completa (`node tools/gauntlet/navbar-rodada.mjs --sem-build --relatorio=docs/gauntlet/navbar/rodada-6/relatorio.json`, `808,4 s`):** **FAIL** apenas nos 3 defeitos pré-existentes fora do escopo da Etapa 5a (`regraNova.tecladoOk` timeout `30000 ms`; `r2Item2Varredura` `108/115` apenas em `aprox-*` de coluna/piso; `r3Varredura1Grau` `479/497` apenas em `aprox-*` + contraste `< 7:1` no header em `844x390` ângulos extremos). **Passaram 100%:** `bytes`, `desktop` (**40/40**, antes `34/40`), `celular` (**7/7**), `r2Item1`, `r2Item3ColunaSemDuplicata`, `r2Item4CelularContato`, `r2Item5VersaoSimples`, `r3SaltoPorQuadro` (**4/4**, `max=6,8 px`, `swaps=0`), `r3Item4SimplesSoQuarto`, `r3Item6ArrastoRapido`, `r4CabecalhoFixo` (**10/10**), `r5HomeParede` (**8/8**), `r4ListaColunas` (**8/8**), `r4VersaoSimples` (**10/10**), `semJsWebglPerf` (`p95=0,4 ms`), `sabotagens` (**15/15**) e `consoleLimpo`. Todas as varreduras da Home (`yaw -30..+30°` em `r2Item2` e `r3Var` fora o contraste fixo de `844x390`) ficaram com **0 falhas**.
- **Prévia:** `dist/` copiado para `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/navbar-r6/`.
- **Capturas (`docs/gauntlet/navbar/rodada-6/`):** `1440x900-home-obras.png`, `1920x1080-home-obras.png`, `844x390-home-obras.png`, `900x460-home-obras.png` + `relatorio.json`.

---

## Etapa 5b — Fechamento dos 3 defeitos finais (`67a2610` → atual)

Correção exclusiva dos 3 defeitos residuais da Rodada 6 (`regraNova.tecladoOk`, cruzamentos em `aprox-*` de coluna/piso e contraste `< 7:1` do cabeçalho em `844x390`), mantendo `tools/gauntlet/` intocado, zero números mágicos por tela, sala ou `yaw`, e reduzindo o bundle em `-97 B` gz frente à Etapa 5a.

### Causa e correção de cada defeito
1. **`regraNova.tecladoOk` (defeito real do site — não era lentidão do teste):**
   - **Causa:** Ao retornar de `/contato/` (aberto pela Porta, com `st.n = 'obra'`, `st.p = true` e câmera `st.c` apontando para a Porta), `ligarTodos(lista, true)` redefinia `st.n = 'quarto'` e chamava `reaplicar()`. Em `src/scripts/quarto/navegacao/index.ts` (`L696–699`), o ramo `else` (`yaw === 0 && pit === 0`) copiava `poseBase` para `poseAtual` e chamava apenas `emitirCam()` **sem** chamar `aplicarEDesenhar()`. A matriz `mvp` da câmera Three.js continuava presa na pose da Porta, levando `navbar.ts` a projetar os 4 itens da parede fora da tela (`data-vis="0"`), de modo que `ArrowDown` deixava o foco preso em `<summary>` e `Enter` fechava o menu em vez de navegar para `Clipes`. (Obs. sobre o timeout de 30 s no log: `navbar-rodada.mjs` passa `{ timeout: 8_000 }` como 2º argumento `arg` de `page.waitForFunction(fn, arg, options)`, caindo no padrão de 30 s do Playwright quando a condição nunca se cumpre.)
   - **Correção:** `reaplicar()` em `src/scripts/quarto/navegacao/index.ts` passou a chamar `aplicarEDesenhar()` no ramo `else`; em `src/scripts/interface/navbar.ts`, o handler `keydown` de `det` passou a abrir o menu (`if (ds) setAb(true)`) antes de ler `visIts()`.
2. **Cruzamento de arestas/sombras 3D na coluna lateral e piso (`aprox-*` em `r2Item2Varredura` e `r3Varredura1Grau`):**
   - **Causa:** (a) Em `>= 600 px`, `MODO 2` centralizava a coluna verticalmente bem sobre a faixa de rodapé/vitrines, usava 3 segmentos diagonais incorretos em `arestas` sem os rodapés/porta reais, e `projAlvoBox` projetava vitrines atrás da câmera (`cw <= 0.12`), gerando caixas fantasmas (como `setac2` em `844x390:aprox-pde`); (b) em `390x844:aprox-porta`, a grade do piso (`y = h - 102`) cruzava a borda inferior/lateral da porta aberta.
   - **Correção geral (0 números mágicos):** Unificado `archPts(sala, alvos, floor)` entre modo parede e modo coluna (arestas reais do cubo, rodapés, janela e porta) + filtro `cw <= 0.12` em `projAlvoBox`. A coluna dentro das obras (`font-size: .75rem`, `padding: 0 .1875rem`, `stepY = 20`, `clip-path: inset(12px 0)` para alvos sem sobreposição de clique mantendo caixa `44 px`) ancora na faixa livre do piso (`colY = h - 3 * stepY - 38`) entre `xL = ceil(trc(lS).right) + 3` (recuo medido de `Versão simples`) e `xR = w - padR - colW` (`padR = clamp(round(w * 0.014), 10, 32)`), escolhendo o lado pela penalidade de obstáculos reais projetados (vitrines + arestas em texto e margem). Em `< 600 px`, `navbar.ts` projeta os batentes reais da porta no piso inferior e passa `yAlt` a `regua-movel.ts` para posicionar a grade acima de `Versão simples` quando o batente ocupa o rodapé.
3. **Contraste `< 7:1` do cabeçalho fixo transparente em `844x390` nos yaws extremos (`OBRAS` 6,02–6,91; `CONTATO` 6,65–6,83):**
   - **Causa:** `.wt` herdava `#171717` (`lInk = 0,0086`), derrubando o contraste logo abaixo de `7:1` quando o fundo cinza/sombra subia atrás da tinta em altura baixa (`390 px`), enquanto `.wv` já usava `#000` em `font-weight: 700`.
   - **Correção geral (sem caixa nem faixa):** `.quarto-ativo .wt` unificado à regra de `.wv` (`color: #000; font-weight: 700`), elevando o pior contraste em `844x390` para **`7,70:1`** (`>= 7,0:1` em todos os ângulos) com cabeçalho 100% transparente.

### Antes → Depois das suítes e rodada completa (`docs/gauntlet/navbar/rodada-7/relatorio.json`)
| Suíte | Antes (Rodada 6 — `67a2610`) | Depois (Rodada 7 — Etapa 5b) |
| --- | --- | --- |
| `bytes` | PASS (`284.033 B`, `+4.047 B`, folga `49 B`) | **PASS** (`283.936 B`, `+3.950 B`, folga **`146 B`**) |
| `regraNova` | FAIL (`8/9`, `tecladoOk=false`, timeout 30 s) | **PASS** (`9/9`, `tecladoOk=true`, `erroRegra=null`) |
| `r2Item2Varredura` | FAIL (`108/115`, 7 `aprox-*`) | **PASS** (**`115/115`**, `maxSalto=0,00 px`) |
| `r3Varredura1Grau` | FAIL (`479/497`, 11 `aprox-*` + 7 contraste `844x390`) | **PASS** (**`497/497`**, `71/71` nos 7 viewports) |
| Demais 16 suítes | PASS (`desktop 40/40`, `celular 7/7`, `r2Item1/3/4/5`, `r3Salto 4/4`, `r3Item4/6`, `r4Cabecalho 10/10`, `r5HomeParede 8/8`, `r4ListaColunas 8/8`, `r4VersaoSimples 10/10`, `semJsWebglPerf`, `sabotagens 15/15`, `consoleLimpo`) | **PASS 16/16** (`desktop 40/40`, `celular 7/7`, `r3Salto 4/4 max=6,7 px`, `r4Cabecalho 10/10`, `r5HomeParede 8/8`, `r4ListaColunas 8/8`, `r4VersaoSimples 10/10`, `perf p95=0,4 ms`, `sabotagens 15/15`, `consoleLimpo 0 erros`) |
| **Veredito global** | **FAIL** | **PASS (`20/20` suítes, `809,6 s`)** |

### Prova e prévia
- **`npm run check`:** PASS (`0 errors, 0 warnings`, 140 arquivos).
- **`npm run build`:** PASS (`8` páginas estáticas).
- **Bundle (`bytes`):** `283.936 B` (`+3.950 B <= +4.096 B`, folga `146 B`; `-97 B` vs Etapa 5a, após remoção de `uniaoLarg`, `rowH` e unificação de `archPts` e `.wi`).
- **Suíte direcionada (`--somente-r5 --sem-build`):** **PASS (`181,0 s`)** — `bytes` PASS, `r4CabecalhoFixo 10/10`, `r5HomeParede 8/8`, `r4ListaColunas 8/8`, `r4VersaoSimples 10/10`, `sabotagens 15/15`, `consoleLimpo`.
- **Rodada completa (`node tools/gauntlet/navbar-rodada.mjs --sem-build --relatorio=docs/gauntlet/navbar/rodada-7/relatorio.json`):** **PASS (`809,6 s`, `20/20` suítes PASS)**.
- **Prévia:** `dist/` copiado para `C:/Users/Windows 11/.orca/bots/orquestrador/previa-whiteroom/navbar-r7/`.
- **Números mágicos:** `0` ramos ou constantes por tela, sala ou `yaw` em `src/scripts/interface/navbar.ts`, `src/scripts/quarto/navegacao/index.ts` e `src/styles/global.css`; `tools/gauntlet/` intocado (`git diff 67a2610 -- tools/gauntlet/` vazio).
