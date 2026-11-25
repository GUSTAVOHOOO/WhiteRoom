# A5 — Guia Low-Poly v1 (Proposta Calibrada, Provas e Auditoria da Vizinhança)

- **Branch:** `GUSTAVOHOOO/galeria-a5-guia` (a partir de `GUSTAVOHOOO/galeria-a4-juntas` @ `188bea5`)
- **Crítica final R3 copiada em:** [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](../a4/juntas/rodada-3/critica.md) (`0b56815`)
- **Proposta do guia v1:** [`docs/guia-low-poly.md`](../../guia-low-poly.md) · **Limites:** [`tools/low-poly/limites.mjs`](../../../tools/low-poly/limites.mjs)
- **Resumo para o dono (≤ 30 linhas):** [`docs/gauntlet/a5/resumo-dono.md`](./resumo-dono.md)
- **Status:** proposta pronta para aprovação do dono (só passa a valer após o "sim").

---

## 1. Três miudezas da crítica R3 (1 commit cada, sem mexer no desenho aprovado)

| # | Commit | Arquivo(s) | Mudança | Medido antes (`188bea5`) → depois |
|---:|---|---|---|---|
| 0 | `0b56815` | `docs/gauntlet/a4/juntas/rodada-3/critica.md` | Cópia fiel da crítica final R3 (8,8/10) | — |
| 1 | `add9a6f` | `src/scripts/prototipo-a3/controlador.ts` | `contarGeometria` conta `geo.groups.length` quando `Array.isArray(no.material)` | Vitrine reportava `20` chamadas → agora reporta **`21` chamadas reais** (`18` mini-mundo + `3` passaporte, `≤ 25`) |
| 2 | `4bc4138` | `src/scripts/prototipo-a3/pecas/abrigo.ts` | Miolo opaco lateral/traseiro recuado em `dFileteFrente = 0,0016 H` atrás dos caibros; filete `#FFF4D2` corre até o último caibro frontal (`xBranco + 0,42 wBranco + 0,48 espApoio`) | Tampão escuro `quinaFrestaDir` sumiu a `12°` e `0°`; `90° = 0,075% (22 px) ≤ 0,10%`, `180° = 0%`, `vazando = 0`, `392` tris / `2` calls |
| 3 | `1eb36c8` | `src/scripts/prototipo-a3/pecas/pedra.ts`, `medidas.ts` | Docstrings e `ALTURAS_TABELA.pedraGrande` alinhados a `7,85% H` (`pedra-grande-1`) e `7,58% H` (`pedra-grande-2`, fator `0,965`), preservando `PEDRA.grandeAltura = 8% H` das pequenas | Erro na tabela caiu de `1,875%` para **`0,000%`** (pior da Vitrine voltou para `0,65%`), `0` mudança na silhueta/colisões |

---

## 2. Calibração v0 → v1: decisão regra a regra

Nenhuma regra geral foi afrouxada. Cada alteração é uma **exceção estreita, nomeada e com limite próprio** onde o v0 reprovava uma das 5 peças aprovadas pelo crítico (8,8) e pelo dono por limitação ou bug do guia:

| # | Regra | Decisão | v0 (antes) | v1 (depois) | Prova nas 5 peças aprovadas | Risco e mitigação |
|---|---|---|---|---|---|---|
| 1 | Sem contorno/textura/gradiente | **Manter** | `0 Line*`, `0 .map`, `0` gradiente | Igual | 5/5 com `0` violações (sem `onBeforeCompile`) | Quebrar estética low-poly; mantido |
| 2 | Silhueta legível em preto | **Manter** | 4/5 pessoas (12 PNGs) | Igual | 5/5 legíveis (`IoU` Ipê `0,920`, Pedra `0,935`) | Forma genérica; mantido `HUMANO` |
| 3 | Natureza facetada; fabricado liso + 1 chanfro | **Fechar conflito (apertar)** | Chanfro `0,3–0,8% H` (conflito com R6) | Chanfro **`0,50–0,80% H`** | Casa `0,52–0,58%`, Colmeia `0,50–0,58%`, Passaporte `0,50–0,55%`; Marcos A3 (`0,16–0,30%`) destoaram | `< 0,5% H` vira ruído sub-pixel; fechado |
| 4 | Ângulos e orientação (`3–12°`, mediana `20–45°`) | **Mudar (2 exceções estreitas)** | `≤ 5%` em `3–12°` para tudo; med `20–45°` nat. | Geral **`≤ 5%`** mantido.<br>• `organico-esculpido` (só `natureza` em `arvore`/`tronco`/`copa-*`): **`≤ 20%`** em `3–12°` + med **`25–45°`**.<br>• `objeto-simbolo` + `texto-vetorial`: **`≤ 8%`** em `3–12°` | Pedra `4,88%` / `42,6°` (geral); Colmeia `0%`; Casa `0%`; **Ipê `17,69%` / `37,34°`**; **Passaporte `5,01%`** (anel 48 segs) | Esfera lisa escapar → geral segue `≤ 5%`, `esfera-subdividida` (`>90%`) e pedra `5351062` (`58°`) seguem FAIL |
| 5 | Três tamanhos de faceta (60/30/10 + razão `≥ 2,5×`) | **Manter** | 60/30/10 AVISO; razão `< 2,5×` FAIL em nat. `≥ 24` fac. | Igual | Ipê `59,9/29,1/11,0%` (`149×`), Pedra `56,6/35,8/7,6%` (`106×`), Colmeia `62,9/13,6/23,6%`, Casa `75,8/11,5/12,7%`, Passaporte `97,8/0,6/1,6%` (AVISO) | `densidade-uniforme` segue FAIL |
| 6 | Tamanho mínimo de detalhe | **Mudar (1 exceção estreita)** | Piso `0,50% H` em sub-malha e faceta | Geral **`≥ 0,50% H`** mantido.<br>• `objeto-simbolo` + `texto-vetorial`: sub-malha **`≥ 0,50% H`**, faceta tipográfica **`≥ 0,08% H`** | Ipê `1,06%`, Pedra `1,51%`, Casa `0,605%`, Colmeia `0,504%` (alvado `0,54%` sem exceção `fresta`); **Passaporte `sub=21,94%`, `fac=0,103% H`** | Micro-detalhes em peças comuns → só `objeto-simbolo + texto-vetorial`; R1 (`0,03%`) e R2 (`0,07%`) seguem FAIL |
| 7 | Paleta única | **Manter** | `5–7` fam. × `3` + acento + luz (`≤ 24`) | Igual | TraceFarm `20` cores (`6×3+2`), 5/5 PASS | Paleta inchada; mantido |
| 8 | Degraus OKLCH (`ΔL`, `Δmatiz`) | **Manter** | `ΔL 0,06–0,12`; `ΔH 6–20°` (`C < 0,01` AVISO) | Igual | 5/5 PASS (12/12 pares TraceFarm) | Rampas sem matiz; mantido |
| 9 | Variação por face (grupos `2–4`, unit. `≤ 35%`) | **Mudar (bug + 2 exceções estreitas)** | `paleta.luz` excluída (`coresBaseSemLuz`); sem `parede-caiada` nem `fenda-escura` | Geral mantido (`ΔL±0,035`, `ΔH±8°`, `ΔC±0,012`, unit `≤ 35%`).<br>• Bug `paleta.luz`: aceita hex exato (`ΔE ≤ 0,004`) com `nucleo-luz` e área **`≤ 10%`**.<br>• `parede-caiada`: hex exato válido na R11.<br>• `fenda-escura` (`excecoesCor`): família da paleta, `L ≥ 0,28`, `ΔL ≤ 0,20`, `ΔH ≤ 12°`, `ΔC ≤ +0,01`, área **`≤ 5%`** | Pedra `ΔL=0,036, ΔH=7,8°, unit=12,5%`; **Casa** `#FFF4D2` (`2,50%`) + `#F2EEE4` (`19,1%`); **Passaporte** `#FFF4D2` (`0,23%`); **Colmeia** `#4a2c1d` (`0,38%`, `terra-corte`, `L=0,327, ΔL=0,172, ΔH=1,8°`) | Cores fora da paleta disfarçadas → exigem hex exato + família + teto de área; `ruido-por-triangulo` segue FAIL |
| 10 | Contraste entre faces vizinhas | **Manter** | `ΔE ≥ 0,02/0,015` (Anexo A = AVISO) | Igual | 5/5 AVISO no Anexo A; 5/5 separam na Vitrine (`ΔE chão ≥ 0,121`) | Facetas coladas na sombra; confirmar na cena |
| 11 | Luminosidade OKLCH | **Mudar (1 exceção estreita)** | `0,28 ≤ L ≤ 0,94` (`fresta`, `tela`, `nucleo-luz`) | Geral **`0,28–0,94`** mantido (`nucleo-luz ≤ 10%` área).<br>• Exceção **`parede-caiada`**: só `fabricado` / `construcao-pequena`, **`L ≤ 0,955`** e **`0,005 ≤ C ≤ 0,025`** | Ipê/Colmeia/Pedra `0,320–0,907`; **Casa `#F2EEE4` (`L = 0,9495, C = 0,0126`)** | Branco puro `#FFFFFF` (`L=1,0`) estourar → bloqueado por `L ≤ 0,955` e `C ≥ 0,005`; `preto-puro` segue FAIL |
| 12–20 | Acento, Luz, Pós, Determinismo, Movimento, Cinza, Ficha, Objeto-símbolo, Originalidade | **Manter** | Limites v0 | Iguais | 5/5 e Vitrine conformes (`acento 1,19%`, `diff 0 px`, `0` pós, `6,4 s`, argila cinza validada) | Sem afrouxamento |
| Orç. | Seção 3 — Triângulos e chamadas | **Mudar (3 calibrações estreitas)** | Sem `arvore`; `colmeia 60–140`; `objeto-simbolo 150–1.200` | • **`arvore`: `180–420`** tris.<br>• **`colmeia`: `60–280`** tris.<br>• **`objeto-simbolo + texto-vetorial`: `150–6.000`** (completa), **`≤ 1.200`** (LOD Quarto), **`≤ 3` chamadas** (sem texto segue `1.200`).<br>• Mini-mundo mantido: **`≤ 20k` tris, `≤ 25` calls** | Ipê `340/1`; Colmeia `256/1` (×5 inst.); Pedra `34/1`; Casa `392/2`; Passaporte `5.260/3` (`1.192` simp.); Vitrine **`11.040` tris / `21` calls** | Inflação de geometria no celular → tetos apertados por classe e teto global `20k/25` intacto |

---

## 3. Prova do gate v1 (`tools/low-poly/`) e do gate unificado

### 3.1 Suite unitária (`node --test tools/low-poly/test/*.test.mjs`) — **49/49 PASS**
- **2/2 fixtures boas v0:** `pedra-boa.mjs`, `caixa-fabricada-boa.mjs` → **PASS**.
- **11/11 sabotagens v0:** `esfera-subdividida`, `ruido-por-triangulo`, `preto-puro`, `sem-semente`, `fenda-nao-indexada`, `triangulos-demais`, `material-com-map`, `face-invertida`, `casca-invertida`, `natureza-lisa`, `densidade-uniforme` → todas **FAIL exclusivamente na mesma regra do v0**.
- **Sabotagens próprias das 7 exceções novas (`tools/low-poly/test/excecoes-v1.test.mjs`) — todas FAIL logo depois do limite:**
  1. `arvore` com `456` tris (`> 420`) → FAIL exclusivo `triangulos-e-desenho`.
  2. `nucleo-luz` (`paleta.luz`) ocupando `~18%` da área (`> 10%`) ou usado sem declarar `nucleo-luz` → FAIL `luminosidade` / `variacao-cor-face`.
  3. `parede-caiada` com `L = 0,962` (`> 0,955`), com `C = 0,001` (`< 0,005`), ou declarada em `colmeia` → FAIL `luminosidade`.
  4. `fenda-escura` com `ΔH = 18°` (`> 12°`), `ΔL = 0,225` (`> 0,20`) ou cobrindo `~12%` da área (`> 5%`) → FAIL `variacao-cor-face`.
  5. `colmeia` com `288` tris (`> 280`, enquanto `264` passa) → FAIL exclusivo `triangulos-e-desenho`.
  6. `objeto-simbolo + texto-vetorial`: `6.024` tris (`> 6.000`), `4` calls (`> 3`), `~33%` em `3–12°` (`> 8%`), faceta `0,05% H` (`< 0,08% H`), e `objeto-simbolo` sem `texto-vetorial` com `1.248` tris (`> 1.200`) → todas **FAIL**.
  7. `organico-esculpido`: `> 20%` em `3–12°`, mediana `< 25°` (`~21°`) e declaração indevida em `pedra-g` → todas **FAIL** em `angulos`.

### 3.2 As cinco peças aprovadas no gate v1 — **5/5 PASS (0 FAIL)**
| Peça | Veredito v1 | PASS / FAIL / AVISO / HUMANO | Avisos (informativos) |
|---|---|---|---|
| `arvore.ts` (Ipê-amarelo) | **PASS** | `12 / 0 / 2 / 1` | `variacao-cor-face` (cor chapada de paleta); `contraste-faces-vizinhas` (Anexo A) |
| `colmeia.ts` (Colmeia) | **PASS** | `13 / 0 / 1 / 1` | `contraste-faces-vizinhas` (Anexo A) |
| `pedra.ts` (Pedra R5) | **PASS** | `13 / 0 / 1 / 1` | `contraste-faces-vizinhas` (Anexo A) |
| `abrigo.ts` (Casa do Mel) | **PASS** | `13 / 0 / 1 / 1` | `contraste-faces-vizinhas` (Anexo A) |
| `passaporte.ts` (Passaporte) | **PASS** | `12 / 0 / 2 / 1` | `tamanhos-facetas` (tipografia); `contraste-faces-vizinhas` (Anexo A) |

### 3.3 Versões reprovadas pelo crítico continuam reprovando no v1 e no gate unificado
| Versão reprovada | Peça | Veredito no `gate.mjs` v1 | O que reprova (gate v1 + gate unificado/crítico) |
|---|---|---|---|
| **`5351062`** (Pedra R3) | `pedra.ts` | **FAIL** | `angulos`: mediana **`58,0° > 45°`** (e no gate individual: corte `6,34×`, desce `-16,9 px`, pequenas `63–73%`, `96 px > 4`, lasca `1,31 px`) |
| **`f5d1e51`** (Juntas R1) | `colmeia.ts` | **FAIL** | `silhueta-e-detalhe`: alvado **`0,32% H < 0,50% H`**; `variacao-cor-face` (`fenda-escura` ausente); unificado: contraste chão `0,1158 < 0,12` |
| **`f5d1e51`** (Juntas R1) | `passaporte.ts` | **FAIL** | `triangulos-e-desenho`: **`6.780 > 6.000`** tris; `silhueta-e-detalhe`: faceta **`0,03% H < 0,08% H`**; unificado: `onBeforeCompile` + LOD estalo `1,008%` |
| **`f5d1e51`** (Juntas R1) | `abrigo.ts` | **FAIL** | `luminosidade` + `variacao-cor-face` (`parede-caiada` não declarada); unificado: vazamento de fundo a 90°/270° |
| **`d2accf6`** (Juntas R2) | `passaporte.ts` | **FAIL** | `silhueta-e-detalhe`: faceta **`0,07% H < 0,08% H`** (relevo `0,0010 H` fino); unificado R3-4: título `L = 0,8586 < 0,92` |
| **`d2accf6`** (Juntas R2) | `abrigo.ts` | **FAIL** | `luminosidade` + `variacao-cor-face`; unificado R3-3: área acesa `90° = 6,16%`, `180° = 5,55%` (`> 0,10%`) |
| **`d2accf6`** (Juntas R2) | `colmeia.ts` | **FAIL** | `variacao-cor-face` (`fenda-escura` ausente); gate individual: dobra `0,0390 < 0,04` |
| **`d2accf6`** (Juntas R2) | `pedra.ts` | PASS isolado (como no v0) | **FAIL** no gate unificado R3-1 (`corteL = 0,9265 > 0,87`, `costasP95 = 0,628 < 0,70`) e R3-2 (`ΔL = 0,154 / 0,151 > 0,11`) |

### 3.4 Gate unificado das cinco juntas (`a4-juntas-rodada.mjs`, porta `4422`) — **32/32 PASS**
- `astro check`: **PASS** (`0` erros, `0` avisos) · `astro build`: **PASS** (`exit 0`).
- Orçamento nas 4 vistas: `Q66/Q37 = 6.972 tris / 21 calls` · `Aprox/Perto = 11.040 tris / 21 calls` (`≤ 20.000` / `≤ 25`).
- Alturas oficiais: `13/13 ok` (pior erro **`0,65%`**; `pedra-grande = 0,000%`).
- `R3-1` Pedra (`corteL = 0,8672`, `costasP95 ≥ 0,731`), `R3-2` Pedra (`ΔL = 0,090/0,096`), `R3-3` Casa (`90° = 0,075% / 22 px`, `180° = 0%`, `vazando = 0`), `R3-4` Passaporte (`L = 0,9534` nos 2 LODs, `semShader = true`): **4/4 PASS**.
- `gateLowPoly5` (v1): **5/5 PASS**.
- Regressão A3 (`pior μ = 0,00048, p99 = 0,01`), determinismo (`diff = 0 px`), console (`0/0`), mobile `390×844` e `3/3` sabotagens: **todos PASS**.

---

## 4. Auditoria da vizinhança da Vitrine no guia v1 (Fase 4 — não mexida)

As peças de apoio herdadas do protótipo A3 **não foram alteradas** na A5. Medindo cada uma diretamente com os analisadores do v1 (`H = 1,05 m`), eis exatamente o que elas reprovam e deve entrar na Fase 4:

| Elemento da vizinhança | Arquivo | Medido no v1 | Regras v1 reprovadas / pendências para a Fase 4 |
|---|---|---|---|
| **Arbustos e mata (`vegetacao-apoio`)** | `pecas/vegetacao.ts` | `1.044` tris, `860` facetas, **`5,79%` em `3°–12°`**, domos de antiprisma | • **Regra 4 (`angulos`):** `5,79% > 5%` sem exceção `organico-esculpido` (domos arredondados destoam do papel dobrado do Ipê).<br>• **Regra 18 (`ficha`):** sem contrato `ficha`/`paleta`/`criarPeca`.<br>• **Interpenetração conhecida:** raiz do Ipê cruza `vegetacao-apoio` em **`24` pares de triângulos (`0,0196 H`)** — única violação residual da Vitrine. |
| **Marcos de lote (`marcos-lote`)** | `pecas/trilha.ts` | `396` tris, `234` facetas, chanfros **`0,16–0,30% H`**, **`56` micro-facetas (`0,162% H` = `1,22 px`)** | • **Regra 3 (chanfro v1 `0,50–0,80% H`):** sapata (`0,18%`), placa (`0,30%`) e faixa (`0,16%`) ficam todos abaixo de `0,50% H`.<br>• **Regra 6 (`silhueta-e-detalhe`):** **FAIL** com `56` micro-facetas `< 0,50% H` (menor `0,162% H`).<br>• **Regra 18:** sem contrato `ficha`. |
| **Muros de arrimo (`terreno-muros`)** | `pecas/terreno.ts` | `112` tris, `40` facetas, `0` chanfro (quinas secas `90°`), **`2` facetas coplanares com cor dividida**, **`36,4%` ilhas unitárias**, **`ΔL = 0,0416`** | • **Regra 3:** placas lisas de `90°` sem chanfro de `0,50–0,80% H` (e renderizadas com `criarMaterialNatureza` / `flatShading: true` em vez de fabricado).<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`2` facetas coplanares divididas, `36,4% > 35%` unitárias, `ΔL = 0,0416 > 0,035`). |
| **Escadas e degraus (`escada-1`, `escada-2`)** | `pecas/trilha.ts` | `72` e `100` tris, quinas secas `90°` sem chanfro | • **Regra 3 (fabricado):** bloco monolítico sem chanfro de `0,50–0,80% H` nem recorte entre espelho e piso; usa `criarMaterialNatureza`.<br>• **Regra 18:** sem contrato `ficha`. |
| **Trilha e guias (`trilha-fita`, `trilha-guias`)** | `pecas/trilha.ts` | `460` tris (`29,45%` em `3°–12°`, **`31` micro-facetas `0,335% H`**) e `1.160` tris (`31,0%` em `3°–12°`, **`2` micro-facetas `0,335% H`**) | • **Regra 4 (`angulos`):** **FAIL** (`29,45%` e `31,0% > 5%` em `3°–12°` pelos arcos muito segmentados).<br>• **Regra 6 (`silhueta-e-detalhe`):** **FAIL** (`31` e `2` micro-facetas `< 0,50% H`). |
| **Terreno-solo (`terreno-solo`)** | `pecas/terreno.ts` | `248` tris, **`8,28%` em `3°–12°`**, **`mediana 90°`**, **`28` facetas coplanares divididas**, **`42,9%` unitárias**, `ΔL=0,049, ΔH=19,4°` | • **Regra 4 (`angulos`):** **FAIL** (`8,28% > 5%`, mediana `90° > 45°` em natureza).<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`28` facetas coplanares divididas entre camadas de terra/grama, `42,9%` unitárias).<br>• **Orçamento:** `248` tris (abaixo de `terreno 800–2.000`). |
| **Água (`agua`)** | `pecas/agua.ts` | `48` tris, `mediana 90°`, **`6` facetas coplanares divididas**, **`60,0%` unitárias**, `ΔL = 0,0454` | • **Regra 4 (`angulos`):** **FAIL** (mediana `90° > 45°`).<br>• **Regra 9 (`variacao-cor-face`):** **FAIL** (`6` facetas coplanares divididas, `60%` unitárias).<br>• **Orçamento:** `48` tris (abaixo de `agua 150–500`). |

---

## 5. Três maiores riscos do guia v1

1. **Abuso de `texto-vetorial` em futuras Obras (PDE, SETAC², Clipes):** a classe `objeto-simbolo + texto-vetorial` eleva o teto de `1.200` para `6.000` tris e `3` chamadas. Embora restrita a `ficha.tipo === 'objeto-simbolo'` (máximo 1 por Mini-mundo) e sujeita ao teto global (`20k` tris / `25` calls), o gate automático da peça isolada ainda não força a existência da malha LOD `simplificada ≤ 1.200` tris no próprio `gate.mjs` (hoje validada no gate da Vitrine).
2. **`organico-esculpido` (`≤ 20%` em `3°–12°`) usado para mascarar malha mole em árvores futuras:** exigir mediana `25–45°` e razão `≥ 2,5×` bloqueia esferas suaves e cilindros de muitos lados, mas ainda permite uma árvore com até `20%` de transições rasas — na revisão visual (Regra 17 cinza antes de cor) continua essencial conferir se o tronco/copa lê como papel dobrado e não como malha subdividida.
3. **Salto visual e de orçamento ao corrigir a vizinhança na Fase 4:** os 4 elementos da vizinhança (arbustos, marcos, muros, escadas/trilha) reprovam em chanfro, ângulos e micro-facetas. Ao refazê-los no padrão v1 (especialmente adicionando chanfros `0,50–0,80% H` em muros, escadas e marcos e esculpindo os arbustos em papel dobrado), será preciso vigiar a margem restante da Vitrine (`11.040 / 20.000` tris e `21 / 25` chamadas) para não estourar as `4` chamadas de folga nem o desempenho em Android real (P4).
