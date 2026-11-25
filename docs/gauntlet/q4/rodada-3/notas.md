# Q4 — Rodada 3 (Pronta para integração com Q5)

- **Branch:** `GUSTAVOHOOO/galeria-q4-navegacao` (base `0981091`, R2 em `b927ba2`).
- **Porta:** `4423`.
- **Veredito dos gates:** `q4-rodada.mjs 3` **14/14 PASS** (`4,57 MB <= 8 MB`) · `q3-rodada.mjs` **12/12 PASS** (`0` regressões) · `npm run check` e `npm run build` limpos (`0` erros, `0` avisos).

---

## 1. Commits da rodada (1 por item + fechamento)

1. `22dc1fc` — `docs(q4): registra critica da rodada 2` (`docs/gauntlet/q4/rodada-2/critica.md`).
2. `ee422de` — `feat(q4): expoe ciclo de vida pausar, retomar e destruir com troca segura de main` (item 1).
3. `dd06837` — `fix(q4): fecha corrida de pinca na fronteira do import e tenta recarregar chunk apos falha` (item 2).
4. `1380424` — `fix(q4): atraca barra movel na base esquerda em paisagem baixa para evitar recuo em 844x390` (item 3).
5. `30d7e78` — `perf(q4): elimina split camera.js e abre folga acima de 1 KB gz na home` (item 4).
6. Commit final desta rodada — gate `tools/gauntlet/q4-rodada.mjs` (casos R3 1..3 + controle `b927ba2`) e `docs/gauntlet/q4/rodada-3/`.

---

## 2. Tabela PASS / FAIL

| Critério | Resultado | Evidência (rodada 3) |
|---|---|---|
| `checkBuildConsole` | **PASS** | `astro check` 0 erros/0 avisos; 0 erros de console/WebGL/`pageerror` |
| `viagens4e7Nos3Tamanhos` | **PASS** | `folgaMin = 0,407 m` (`>= 0,25 m`), `margemMin = [6,50%, 6,50%]`, `angMax = 0,000°` |
| `gestosHistoricoRotacaoAba` | **PASS** | `back 10/10`, `reload = true`, `sai = true`, trackpad 40 ev = `true`, celular + rotação = `true` |
| `chegadaIdenticaEPuloToque` | **PASS** | diff vs `0981091`: `0%` (`1440×900` e `390×844` fora barra HTML), `puloNaoAproxima = true` |
| `paradoZeroGlCpu4x50Viagens` | **PASS** | `parado = 0/0`, `GL = 0`, `pior4x = 16,7 ms` (`<= 50 ms`), `mem50`: `44/7/15 -> 44/7/15`, `heapDelta = +0,46 MB` |
| `bytesHomeAte12KbGz` | **PASS** | `257.333 -> 268.568 B` (`+11.235 B <= 12.288 B`) |
| `bytesHomeFolga1KbGz` | **PASS** | folga de `1.053 B` abaixo do teto `12.288 B` e `-1.034 B` abaixo da R2 (`269.602 B`) |
| `acessibilidade` | **PASS** | lista única, Tab 4/4, foco visível, Enter/Esc devolve foco, `aria-live`, alvos `>= 44 px`, zoom 200%, reduzido |
| `sabotagens4de4` | **PASS** | 4/4 reprovaram (`vitrine-no-caminho`, `roda-sem-trava`, `laco-nao-para`, `voltar-pula-nivel`) |
| `correcoesCriticoR2` | **PASS** | 5/5 no HEAD (`modo-quarto = 42.231 B < 43.630 B`) |
| `controle47877f8Reprovou5de5` | **PASS** | `47877f8` reprovou 5/5 (incluindo Caso 4 com `samplingInterval: 16`) |
| `correcoesCriticoR3` | **PASS** | 3/3 no HEAD (ciclo 20× + pinça/retry + `844×390`) |
| `controleB927ba2Reprovou3de3` | **PASS** | `b927ba2` reprovou 3/3 (detalhes abaixo) |
| `artefatosAte8Mb` | **PASS** | `4,57 MB <= 8 MB` |
| Regressão `q3-rodada.mjs` | **PASS** | **12/12 PASS** (`modo-quarto: 43.630 -> 42.231 B`, `-1.399 B`; `mem20x: 43/7/15 -> 43/7/15`; 5/5 sabotagens) |

---

## 3. Prova do controle real (`b927ba2` vs `HEAD`)

| Caso R3 | `b927ba2` (controle — reprova) | `HEAD` (aprova) |
|---|---|---|
| **1. Ciclo de vida + troca de `<main>` 20×** | `temApi = false` (sem `pausar`/`retomar`/`destruir`) -> **FAIL** | pausada `0` renders/sem reação; `retomar` reencontra `<main>` novo e restaura estado; ouvintes em 20× estáveis (`win 23->23`, `doc 2->2`, `sup 5->5`, `lista 3->3`); `destruir()` zera `sup/lista` (`0/0`) e limpa DOM -> **PASS** |
| **2. Pinça na fronteira do `import()` + retry de chunk** | pinça aproxima `tracefarm` (`nivel = "obra"`); retry permanece `navEstado = "indisponivel"` -> **FAIL** | pinça mantém `nivel = "quarto"`, `obraAtual = null`, próximo gesto vivo; após `route.abort('failed')` e volta da rede, clique tenta `#r1`, sobe para `pronta` e aproxima `tracefarm` (`tentativasRede = 2`, `0 pageErrors`) -> **PASS** |
| **3. Paisagem `844×390 dpr 3` (TraceFarm)** | recua para `distHorizM = 3,15 m` e `folgaPoseMetros = 0,727 m` (`< 0,90 m`), vitrine `233 px` -> **FAIL** | barra atracada na base esquerda (`x=12, y=332, 202×46`), sem sobrepor (`vitrine minX=338`), TraceFarm avança para `distHorizM = 2,665 m`, `folgaPoseMetros = 1,023 m`, `margemMin = 6,50%` (`6,67%` topo / `6,50%` base), `ang = 0°` -> **PASS** |

---

## 4. Orçamento de bytes gzip (home `/`)

| Arquivo | `0981091` (base) | `b927ba2` (R2) | `HEAD` (R3) | Delta vs R2 |
|---|---:|---:|---:|---:|
| `index.html` | — | `5.455 B` | `5.338 B` | `-117 B` |
| `Splash.*.js` | — | `32.608 B` | `32.588 B` | `-20 B` |
| `animacao.*.js` | — | `4.296 B` | `4.297 B` | `+1 B` |
| `index.*.css` | — | `4.731 B` | `4.768 B` | `+37 B` |
| `camera.*.js` (split) | `0 B` | `2.138 B` | **`0 B`** | **`-2.138 B`** |
| `modo-quarto.*.js` | — | `40.028 B` | `42.231 B` | `+2.203 B` |
| `navegacao.*.js` | `0 B` | `10.356 B` | `9.356 B` | `-1.000 B` |
| `pecas.BqTRaNmD.js` | `169.990 B` | `169.990 B` | `169.990 B` | `0 B` |
| **Total home gz** | **`257.333 B`** | **`269.602 B`** | **`268.568 B`** | **`-1.034 B`** |
| **Delta vs `0981091`** | `0 B` | `+12.269 B` | **`+11.235 B`** | **Folga vs 12 KB: `1.053 B`** |
| `telemetria.*.js` (lazy) | — | `11.350 B` | `11.071 B` | `-279 B` |

Arquivos proibidos (`git diff --stat 0981091`): **0 alterações**.

---

## 5. Receita de integração com a Q5 (14 linhas)

```ts
import { iniciarModoQuarto } from '../quarto/modo-quarto';
import { entrarNaObra, prebuscarObra, registrarControlavelQuarto } from '../rotas';

const ctrl = iniciarModoQuarto({
	modo: 'entrada', // ou 'parado' em /?quarto
	pecasReaproveitadas,
	aoEntrar: (obra) => void entrarNaObra(obra),
	aoEnquadrar: (obra) => prebuscarObra(obra),
});

registrarControlavelQuarto({
	pausar: () => ctrl.pausar(),
	retomar: (lista) => ctrl.retomar(lista),
});
```

---

## 6. Três maiores fraquezas remanescentes

1. **Extração de URL no retry depende do formato da mensagem de erro do motor JS em navegadores sem URL no `Error.message`:** no Chromium e Firefox a rejeição do `import()` traz a URL completa do chunk (`Failed to fetch dynamically imported module: https://...`), permitindo invalidar o cache de módulo falho com `#r${n}`; no WebKit/Safari real (`Importing a module script failed.`) o `match` não captura a URL e o retry volta ao especificador sem fragmento, podendo exigir validação em iOS real ou exposição da URL resolvida via manifesto/preload se Safari mantiver rejeições em cache.
2. **Recorte lateral da parede R ainda aparece na borda direita em paisagem ultra-larga (`844×390`, razão `2,16:1`):** atracar a barra móvel na base esquerda aproximou a TraceFarm de `3,15 m` para `2,665 m` (`+0,30 m` de folga traseira e `+21,5%` de altura em tela), mas com `fovFinalPaisagemGraus = 50°` vertical (fixo em `parametros.ts`, arquivo proibido) a abertura horizontal em `2,16:1` excede `91°` e deixa a quina da parede R visível no extremo direito da tela.
3. **Integração viva com `GUSTAVOHOOO/galeria-q5-rotas` ainda não executada em conjunto:** `pausar()`, `retomar(listaObras)` e troca de `<main>` 20× foram provados no Chrome contra o contrato exato de `rotas/index.ts`, mas o fluxo completo `home -> /obras/<slug>/ -> voltar` (incluindo `history.state` cruzando URLs reais e `bfcache` em Obra) só será exercitado quando as branches Q4 e Q5 forem integradas.
