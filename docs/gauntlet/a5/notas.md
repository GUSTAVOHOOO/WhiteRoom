# A5 — Guia Low-Poly v1 (Proposta Calibrada, Rodada 2 e Auditoria da Vizinhança)

- **Branch:** `GUSTAVOHOOO/galeria-a5-guia` (a partir de `GUSTAVOHOOO/galeria-a4-juntas` @ `188bea5`)
- **Crítica final A4 R3 copiada em:** [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](../a4/juntas/rodada-3/critica.md) (`0b56815`)
- **Crítica A5 rodada 1 copiada em:** [`docs/gauntlet/a5/critica.md`](./critica.md) (nota `7,6/10` sobre `e5dfc08` — 3 brechas no validador fechadas na rodada 2)
- **Proposta do guia v1:** [`docs/guia-low-poly.md`](../../guia-low-poly.md) · **Limites:** [`tools/low-poly/limites.mjs`](../../../tools/low-poly/limites.mjs)
- **Resumo para o dono (8 linhas):** [`docs/gauntlet/a5/resumo-dono.md`](./resumo-dono.md)
- **Status:** proposta endurecida (rodada 2), pronta para aprovação do dono (só passa a valer após o "sim").

---

## 1. Três miudezas da crítica A4 R3 (sem mexer no desenho aprovado)

| # | Commit | Arquivo(s) | Mudança | Medido antes (`188bea5`) → depois |
|---:|---|---|---|---|
| 0 | `0b56815` | `docs/gauntlet/a4/juntas/rodada-3/critica.md` | Cópia fiel da crítica final R3 (8,8/10) | — |
| 1 | `add9a6f` | `src/scripts/prototipo-a3/controlador.ts` | `contarGeometria` conta `geo.groups.length` quando `Array.isArray(no.material)` | Vitrine reportava `20` chamadas → agora reporta **`21` chamadas reais** (`18` mini-mundo + `3` passaporte, `≤ 25`) |
| 2 | `4bc4138` | `src/scripts/prototipo-a3/pecas/abrigo.ts` | Miolo opaco lateral/traseiro recuado em `dFileteFrente = 0,0016 H` atrás dos caibros; filete `#FFF4D2` corre até o último caibro frontal (`xBranco + 0,42 wBranco + 0,48 espApoio`) | Tampão escuro `quinaFrestaDir` sumiu a `12°` e `0°`; `90° = 0,075% (22 px) ≤ 0,10%`, `180° = 0%`, `vazando = 0`, `392` tris / `2` calls |
| 3 | `1eb36c8` | `src/scripts/prototipo-a3/pecas/pedra.ts`, `medidas.ts` | Docstrings e `ALTURAS_TABELA.pedraGrande` alinhados a `7,85% H` (`pedra-grande-1`) e `7,58% H` (`pedra-grande-2`, fator `0,965`), preservando `PEDRA.grandeAltura = 8% H` das pequenas | Erro na tabela caiu de `1,875%` para **`0,000%`** (pior da Vitrine voltou para `0,65%`), `0` mudança na silhueta/colisões |

---

## 2. Rodada 2 (fechamento das 3 brechas da crítica `7,6/10`)

As 5 peças e suas capturas não foram alteradas. Em `passaporte.ts`, entraram apenas metadados de contrato (`ficha.malhaTipografica: 'passaporte-capa-frontal'`, export `criarPecaSimplificada()` e remoção de `matCorpo.userData.excecaoRegra1`). Prova de geometria e cor idênticas (SHA-256 dos atributos `position`, `normal`, `color` e `index`):
- Passaporte completo: `006e1962860b461f281cef0988982ad65ecae25186a75110791e4eeddf748fa9` (idêntico antes e depois).
- Passaporte simplificado: `0054a5c293346e8f2fcd8654b36853356ee660aed25d060bddc729b5fde2f205` (idêntico antes e depois).
- Determinismo na Vitrine (`a4-juntas-rodada.mjs`): `hash=21acfc1aea32ac1a`, `diff=0px`, regressão A3 `pior μ=0.00048, p99=0.01`.

### 2.1 Commits da rodada 2 (teste primeiro, 1 commit por item)
1. **`df519ee`** — `objeto-simbolo + texto-vetorial`: `gate.mjs` cobra `criarPecaSimplificada()` (`≤ 1.200` tris, `≤ 3` calls, `0` degenerados); `3°–12°` cai de `8%` para **`6%`**; R6 geral aplica **3 condições juntas por faceta** (`max(w,h)` 2D frontal `≥ 0,50% H`, `sqrt(area3D) ≥ 0,28% H`, `larguraMin3D ≥ 0,10% H`); folga tipográfica (`sqrt(area3D) ≥ 0,08% H`, `larguraMin3D ≥ 0,036% H`) vale **só** nas cascas separadas dentro de `ficha.malhaTipografica` que projetam inteiras na envoltória convexa da placa-base com relevo `≤ 0,50% H` e soma de área `≤ 15%` da malha e `≤ 5%` da peça.
2. **`3930cb8`** — R9 e R11: motivo `'tela'` travado em `fabricado` (`maquina`/`objeto-simbolo`), `0,08 ≤ L ≤ 0,96` e área `≤ 20%`; motivo `'fresta'` travado em `fabricado` (`construcao-pequena`/`maquina`/`colmeia`/`objeto-simbolo`), só escuro `L < 0,28` e área `≤ 3%`; `paleta.luz` / `nucleo-luz` acumulada por área em **qualquer `L`** (inclusive `L ≤ 0,94`), teto reduzido para **`5%`** (cobrado em R9 e R11); `fenda-escura` reduzida para **`≤ 2%`** de área e **`≤ 6°`** de matiz, exigindo família presente em **`≥ 5%`** da própria peça **e** **`≥ 50%`** dos vértices únicos do contorno da fenda encostados nessa família por aresta soldada ou proximidade 3D **`≤ 0,20% H`**.
3. **`82e0866`** — `organico-esculpido` e chanfro fabricado: `organico-esculpido` (`≤ 20%` em `3°–12°`, mediana `25–45°`) avaliado no total, em cada `THREE.Mesh` e em cada casca conexa **`≥ 24` facetas**, com soma das cascas `< 24` facetas travada em **`≤ 10%`** da área orgânica; `chanfro-fabricado` (Regra 3) checado automaticamente em todo fabricado fechado (`≥ 4` faixas chanfradas em **`0,50–0,80% H`** ligando faces a `70–115°` sob `30–60°`).
4. **Commit de documentação (este):** cópia da crítica R1 (`critica.md`), atualização de `docs/guia-low-poly.md`, `docs/gauntlet/a5/notas.md` e `docs/gauntlet/a5/resumo-dono.md` (8 linhas em português simples).

### 2.2 Calibração dos novos limites nas 5 peças reais e folga de cada uma

Todos os números novos foram calibrados diretamente sobre as 5 peças aprovadas (sem alterar nenhuma peça):

| Trava nova (rodada 2) | Limite final | Ipê (`arvore`) | Colmeia (`colmeia`) | Pedra (`pedra`) | Casa (`abrigo`) | Passaporte (`passaporte`) | Observação de folga |
|---|---|---|---|---|---|---|---|
| R6 geral `max(w,h)` 2D frontal | `≥ 0,50% H` | `1,063% H` (`+0,563`) | `0,504% H` (`+0,004`) | `1,514% H` (`+1,014`) | `0,605% H` (`+0,105`) | corpo `0,856% H` (`+0,356`) | Colmeia justa (`+0,004% H`) |
| R6 geral `sqrt(area3D)` | `≥ 0,28% H` | `0,936% H` (`+0,656`) | `0,301% H` (`+0,021`) | `0,961% H` (`+0,681`) | `0,570% H` (`+0,290`) | corpo `0,438% H` (`+0,158`) | Colmeia define o piso (`+0,021% H`) |
| R6 geral `larguraMin3D` no plano | `≥ 0,10% H` | `0,470% H` (`+0,370`) | `0,221% H` (`+0,121`) | `0,534% H` (`+0,434`) | `0,160% H` (`+0,060`) | corpo `0,160% H` (`+0,060`) | Abrigo (filete) e corpo do Passaporte com `+0,060% H` |
| R6 tipográfico (`sqrt(area3D)` / `larguraMin3D`) | `≥ 0,08%` / `≥ 0,036% H` | n/a | n/a | n/a | n/a | `0,100%` (`+0,020`) / `0,0452% H` (`+0,0092`) | Piso `0,036% H` = exatos `80%` de `0,0452% H` |
| R6 grupo tipográfico (relevo / área malha / peça) | `≤ 0,50% H` / `≤ 15%` / `≤ 5%` | n/a | n/a | n/a | n/a | `0,275% H` / `10,50%` / `2,16%` (`87` cascas) | Folga limpa nos 3 eixos |
| R4 `objeto-simbolo + texto-vetorial` (`3°–12°`) | `≤ 6%` | n/a | n/a | n/a | n/a | `5,01%` (`-0,99 pp`) | Caiu de `8%` para `6%` |
| LOD simplificado (`criarPecaSimplificada`) | `≤ 1.200` tris | n/a | n/a | n/a | n/a | `1.192` tris (`-8` tris), `3` calls | Cobrado direto no `gate.mjs` |
| R9/R11 `paleta.luz` / `nucleo-luz` (qualquer `L`) | `≤ 5%` área | `0%` | `0%` | `0%` | `2,50%` (`-2,50 pp`) | `0,23%` (`-4,77 pp`) | Caiu de `10%` para `5%` |
| R9 `fenda-escura` (área / `ΔH` / família / vértices `≤ 0,2% H`) | `≤ 2%` / `≤ 6°` / `≥ 5%` / `≥ 50%` | n/a | `0,38%` / `1,8°` / `34,81%` / **`4/8 = 50,0%`** a `0,030% H` | n/a | n/a | n/a | **Sem folga nos vértices** (`4/8 = 50,0%` exatos; trava mantida em `50%`) |
| R4 `organico-esculpido` por casca `≥ 24` + soma `< 24` | `≤ 20%`, `25–45°`, `< 24 ≤ 10%` | cascas `≥ 24`: `15,0–16,5%`, `32,9–39,4°`; `< 24`: **`8,65%`** (`galhoMeio 1,55%` + `copaC 7,10%`) | n/a | n/a | n/a | n/a | Folga de `1,35 pp` na soma `< 24` |
| R3 `chanfro-fabricado` (`0,50–0,80% H`) | `≥ 4` faixas | n/a | `16` faixas (`med 0,53% H`) | n/a | `16` faixas (`med 0,54% H`) | `30` faixas (`med 0,49%`, `14` em `0,55–0,71% H`) | Todos bem acima de `4` faixas |

---

## 3. Prova das 14 peças falsas da crítica (antes vs depois) e novos controles

Reproduzidas permanentemente em [`tools/low-poly/test/auditoria-a5-r2.test.mjs`](../../../tools/low-poly/test/auditoria-a5-r2.test.mjs):

| # | Peça falsa (da `critica.md`) | Regra atacada | Antes (`e5dfc08`) | Depois (rodada 2) | O que reprova agora |
|---:|---|---|---|---|---|
| 1 | `fake-1a-arvore-mole-cilindro28-limpa` | R4 (`organico-esculpido`) | PASS *(furou)* | **FAIL** | `angulos`: sub-malha/casca do tronco com mediana `12,86° < 25°` (separada e mesclada) |
| 2 | `fake-1b-arvore-mole-32lados-14pct-limpa` | R4 (`organico-esculpido`) | PASS *(furou)* | **FAIL** | `angulos`: tronco `> 20%` em `3–12°` e mediana `11,25° < 25°` (separada e mesclada) |
| 3 | `fake-1c-arvore-mole-copa-esfera-uv` | R4 (`organico-esculpido`) | FAIL | **FAIL** | `angulos`: mediana `< 25°` |
| 4 | `fake-2f-merged-frontal-004` | R6 (`texto-vetorial`) | FAIL | **FAIL** | `silhueta-e-detalhe`: `sqrt(area3D) = 0,04% < 0,08% H` |
| 5 | `fake-2c-merged-lasca-003x20` | R6 (`silhueta.mjs`) | PASS *(furou)* | **FAIL** | `silhueta-e-detalhe`: `larguraMin3D = 0,03% < 0,10% H` e `sqrt(area3D) < 0,28% H` |
| 6 | `fake-2e-merged-009-sem-texto` | R6 (`texto-vetorial`) | PASS *(furou)* | **FAIL** | `silhueta-e-detalhe`: sem `malhaTipografica` / cascas de relevo e faceta `< 0,50/0,28/0,10% H` |
| 7 | `fake-3a-parede-caiada-em-colmeia` | R11 (`parede-caiada`) | FAIL | **FAIL** | `luminosidade` + `variacao-cor-face` (`colmeia ≠ construcao-pequena`) |
| 8 | `fake-3b-parede-branca-com-motivo-tela-em-colmeia` | R11 / R9 (`tela`) | PASS *(furou)* | **FAIL** | `luminosidade`: `'tela'` bloqueada em `colmeia` e `L = 1,000 > 0,96` |
| 9 | `fake-3c-100pct-paleta-luz-L090` | R11 / R9 (`nucleo-luz`) | PASS *(furou)* | **FAIL** | `luminosidade` + `variacao-cor-face`: `100% > 5%` mesmo com `L = 0,90 ≤ 0,94` |
| 10 | `fake-4a-fenda-outra-familia-errada` | R9 (`fenda-escura`) | FAIL | **FAIL** | `variacao-cor-face`: `ΔH = 158° > 6°` |
| 11 | `fake-4b-fenda-outra-familia-declarada-agua` | R9 (`fenda-escura`) | PASS *(furou)* | **FAIL** | `variacao-cor-face`: família `'agua'` presente em `0% < 5%` da peça |
| 12 | `fake-5a-colmeia-inchada-300` | Orçamento (`colmeia`) | FAIL | **FAIL** | `triangulos-e-desenho`: `308 > 280` tris |
| 13 | `fake-5b-colmeia-264-instanced-5x` | Orçamento (`InstancedMesh`) | PASS *(controle bom)* | **PASS** | `220` tris (`5 × 44`), `1` chamada, chanfro `0,60% H` |
| 14 | `fake-6-fabricado-sem-chanfro` | R3 (`chanfro-fabricado`) | PASS *(furou)* | **FAIL** | `chanfro-fabricado`: `0 < 4` faixas em `0,50–0,80% H` |

**Controles extras adicionados e todos provados em `auditoria-a5-r2.test.mjs`:**
- Sem `criarPecaSimplificada` ou com LOD `> 1.200` tris (`1.344` tris) → **FAIL** (`triangulos-e-desenho`).
- Agulhas gerais `0,03×2`, `0,05×3`, `0,08×6% H` (tri e quad) → todas **FAIL** (`silhueta-e-detalhe`).
- Agulha `0,03×2% H` colada na capa (`0,030% < 0,036% H`), casca miúda com relevo `1% H > 0,5% H`, casca fora do contorno da placa, cascas tipográficas somando `> 15%` da malha, `malhaTipografica` apontando para o corpo, chanfro fino (`0,08% H`) no corpo e faceta miúda na placa-base → todos **FAIL** (`silhueta-e-detalhe`).
- `objeto-simbolo + texto-vetorial` com `~6,5%` em `3°–12°` (`> 6%`) → **FAIL** (`angulos`).
- `tela` com `#FFFFFF` ou `> 20%` em `maquina`; `fresta` com `#FFFFFF`, `> 3%` ou em `natureza`; `paleta.luz` `L = 0,90` em `7%` (`> 5%`) → todos **FAIL**.
- `fenda-escura` com `ΔH = 7,5°` (`> 6°`), área `3%` (`> 2%`) ou encostando por apenas `1` vértice (`1/8 = 12,5% < 50%`) → todos **FAIL**.
- `fake-1a` repartida em `3` cascas cilíndricas de `20` facetas (`< 24` facetas, somando `> 10%` da área) → **FAIL** (`angulos`).
- Fabricado com chanfro fino (`0,20% H`) ou grosso (`1,50% H`) → ambos **FAIL** (`chanfro-fabricado`).

---

## 4. Verificação completa (rodada 2)

- **Suite unitária (`node --test tools/low-poly/test/*.test.mjs`):** **63/63 PASS** (2/2 fixtures boas v0, 11/11 sabotagens v0 exclusivas, 7 blocos `excecoes-v1`, 14 blocos `auditoria-a5-r2`, 5/5 peças reais e versões reprovadas `5351062`, `f5d1e51`, `d2accf6`).
- **5 peças reais no `gate.mjs` v1 (rodada 2) — 5/5 PASS (0 FAIL):**
  - `arvore.ts`: `13 PASS · 0 FAIL · 2 AVISO · 1 HUMANO`
  - `colmeia.ts`: `14 PASS · 0 FAIL · 1 AVISO · 1 HUMANO`
  - `pedra.ts`: `14 PASS · 0 FAIL · 1 AVISO · 1 HUMANO`
  - `abrigo.ts`: `14 PASS · 0 FAIL · 1 AVISO · 1 HUMANO`
  - `passaporte.ts`: `13 PASS · 0 FAIL · 2 AVISO · 1 HUMANO` (`5.260` tris completa; LOD `1.192` tris; `3` calls; `87` cascas tipográficas).
- **Versões reprovadas pelo crítico continuam FAIL no `gate.mjs`:**
  - `5351062` (`pedra.ts`): **FAIL** (`angulos`: mediana `58,0° > 45°`).
  - `f5d1e51` (`colmeia`, `passaporte`, `abrigo`): **FAIL** (`silhueta-e-detalhe`, `variacao-cor-face`, `triangulos-e-desenho`, `luminosidade`).
  - `d2accf6` (`colmeia`, `passaporte`, `abrigo`): **FAIL** (`variacao-cor-face`, `triangulos-e-desenho`, `silhueta-e-detalhe`, `luminosidade`; `pedra` segue PASS isolada e FAIL no gate unificado R3-1/R3-2).
- **Gate unificado das juntas (`a4-juntas-rodada.mjs`, porta `4422`):** **32/32 PASS** (`4,23 MB`, `Q66/Q37 = 6.972 / 21`, `Aprox/Perto = 11.040 / 21`, `13/13` alturas, `4/4` R3, `5/5` gate v1, `diff = 0 px`, `0` erros/avisos console, `3/3` sabotagens).
- **`astro check`:** **PASS** (`0` erros, `0` avisos) · **`npm run build` (`astro build`):** **PASS** (`exit 0`).

---

## 5. Auditoria da vizinhança da Vitrine no guia v1 (Fase 4 — não mexida)

As peças de apoio herdadas do protótipo A3 **não foram alteradas** na A5. Medindo cada uma diretamente com os analisadores do v1 (`H = 1,05 m`), eis exatamente o que elas reprovam e deve entrar na Fase 4:

| Elemento da vizinhança | Arquivo | Medido no v1 | Regras v1 reprovadas / pendências para a Fase 4 |
|---|---|---|---|
| **Arbustos e mata (`vegetacao-apoio`)** | `pecas/vegetacao.ts` | `1.044` tris, `860` facetas, **`5,79%` em `3°–12°`**, domos de antiprisma | • **Regra 4 (`angulos`):** `5,79% > 5%` sem exceção `organico-esculpido`.<br>• **Regra 18 (`ficha`):** sem contrato `ficha`/`paleta`/`criarPeca`.<br>• **Interpenetração conhecida:** raiz do Ipê cruza `vegetacao-apoio` em **`24` pares de triângulos (`0,0196 H`)**. |
| **Marcos de lote (`marcos-lote`)** | `pecas/trilha.ts` | `396` tris, `234` facetas, chanfros **`0,16–0,30% H`**, **`56` micro-facetas (`0,162% H`)** | • **Regra 3 (`chanfro-fabricado`):** chanfros `< 0,50% H`.<br>• **Regra 6 (`silhueta-e-detalhe`):** **FAIL** com `56` micro-facetas `< 0,50% H`.<br>• **Regra 18:** sem contrato `ficha`. |
| **Muros de arrimo (`terreno-muros`)** | `pecas/terreno.ts` | `112` tris, `40` facetas, `0` chanfro, **`2` facetas coplanares divididas**, **`36,4%` unitárias**, **`ΔL = 0,0416`** | • **Regra 3 (`chanfro-fabricado`):** placas sem chanfro `0,50–0,80% H` e com material natureza.<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`2` coplanares divididas, `36,4% > 35%`, `ΔL = 0,0416`). |
| **Escadas e degraus (`escada-1`, `escada-2`)** | `pecas/trilha.ts` | `72` e `100` tris, quinas secas `90°` sem chanfro | • **Regra 3 (`chanfro-fabricado`):** sem chanfro `0,50–0,80% H`.<br>• **Regra 18:** sem contrato `ficha`. |
| **Trilha e guias (`trilha-fita`, `trilha-guias`)** | `pecas/trilha.ts` | `460` tris (`29,45%` em `3°–12°`, `31` micro-facetas `0,335% H`) e `1.160` tris (`31,0%` em `3°–12°`, `2` micro-facetas `0,335% H`) | • **Regra 4 (`angulos`):** **FAIL** (`29,45%` e `31,0% > 5%`).<br>• **Regra 6 (`silhueta-e-detalhe`):** **FAIL** (`< 0,50% H`). |
| **Terreno-solo (`terreno-solo`)** | `pecas/terreno.ts` | `248` tris, **`8,28%` em `3°–12°`**, **`mediana 90°`**, **`28` coplanares divididas**, **`42,9%` unitárias** | • **Regra 4 (`angulos`):** **FAIL** (`8,28% > 5%`, mediana `90° > 45°`).<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`28` coplanares divididas, `42,9%`).<br>• **Orçamento:** `248` tris (abaixo de `terreno 800–2.000`). |
| **Água (`agua`)** | `pecas/agua.ts` | `48` tris, `mediana 90°`, **`6` coplanares divididas**, **`60,0%` unitárias** | • **Regra 4 (`angulos`):** **FAIL** (mediana `90° > 45°`).<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`6` coplanares divididas, `60%`).<br>• **Orçamento:** `48` tris (abaixo de `agua 150–500`). |

---

## 6. Riscos residuais do guia v1

1. **Margem justa em duas medições calibradas sobre a Colmeia:** `max(w,h) = 0,504% H` (piso `0,50% H`) e proximidade de vértices da `fenda-escura` em `4/8 = 50,0%` exatos (piso `50%`). Futuras peças com fenda escura ou chanfros secundários devem projetar folga acima desses pisos, sem afrouxar o validador.
2. **Revisão visual continua obrigatória em `organico-esculpido`:** a checagem por sub-malha, casca `≥ 24` facetas e teto de `10%` para cascas pequenas bloqueia cilindros lisos e gomos fatiados, mas a estética de papel dobrado (Regra 17 cinza antes de cor) continua exigindo inspeção humana.
3. **Salto de orçamento na Fase 4:** ao refazer os elementos da vizinhança com chanfros `0,50–0,80% H` e arbustos em papel dobrado, vigiar a margem restante da Vitrine (`11.040 / 20.000` tris e `21 / 25` chamadas) e desempenho real em celular (P4).
