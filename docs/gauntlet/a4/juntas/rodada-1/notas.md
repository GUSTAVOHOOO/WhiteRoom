# Notas — A4 TraceFarm · As Cinco Peças Juntas (Rodada 1)

Integração das cinco peças finais da Obra TraceFarm na Vitrine (`arvore.ts`, `colmeia.ts`, `pedra.ts` R3 `5351062`, `abrigo.ts`, `passaporte.ts`), com os seis ajustes do Passo 2 e a harmonização de linguagem do Passo 3 ("parecem da mesma mão?").

> **Nota sobre a Pedra:** conforme orientação do coordenador após a aceitação da Pedra Rodada 3 (`5351062`, mesclada em `b895b47`), `pedra.ts` **não foi editada** nesta branch (uma Rodada 4 curta segue em paralelo na worktree `galeria-a4-pedra`). Todos os achados sobre a Pedra estão listados abaixo para registro e referência.

---

## 1. Resumo do gate unificado (`tools/gauntlet/a4-juntas-rodada.mjs`, porta 4422)

Veredito: **19/19 PASS** · `0,89 MB` em `docs/gauntlet/a4/juntas/rodada-1/` (limite `≤ 6 MB`) · `0` erros/avisos de console · determinismo `hash=e25dcf10b46887c3` (`diff = 0 px`).

### Orçamento nas 4 vistas da Vitrine (limite: `≤ 20.000` tris e `≤ 25` chamadas)

| Vista | Triângulos | Chamadas | Detalhe do Passaporte | Altura proj. Passaporte | Colmeias |
|---|---:|---:|---|---:|---|
| `quarto66` (6,6 m) | **6.924** | **20** | `simplificada` (`1.200` tris) | `41,9 px` | `1 InstancedMesh` (×5) |
| `quarto37` (3,7 m) | **6.924** | **20** | `simplificada` (`1.200` tris) | `75,0 px` | `1 InstancedMesh` (×5) |
| `aproximacao` (12°) | **12.504** | **20** | `completa` (`6.780` tris) | `171,6 px` | `1 InstancedMesh` (×5) |
| `perto` (12°) | **12.504** | **20** | `completa` (`6.780` tris) | `298,2 px` | `1 InstancedMesh` (×5) |

### Destaques do Passo 2
1. **Casa do Mel (`#F2EEE4`):** restaurada para `CORES_PALCO.casaCaiada` (`OKLCH L = 0,9495`, `ΔE = 0` vs alvo). No `gate.mjs` v0 dá `10 PASS · 2 FAIL` (Regra 11 `#F2EEE4` `L = 0,9495 > 0,94` e Regra 9 `ΔL ≤ 0,1072` por `#FFF4D2` e `#F2EEE4`), sem escurecer a parede. Sabotagem `?casa=parede-escura` (`#e6dfd1`) detectada como FAIL (`ΔE OKLab = 0,04458`).
2. **Alvado da Colmeia (`0,34% H`):** altura reduzida pela metade (`0,68% → 0,34% H`) e cor trocada de `#201510` para `#4a2c1d` (`terra-corte` escurecida, `OKLCH L = 0,3267`, `C = 0,0511`, `h = 47,0°`), ainda lida com clareza em `perto` e isolada. Exceção `excecoesDetalhe: [{ nome: 'alvado', alturaFracH: 0.0034, motivo: 'fresta' }]` declarada na `ficha`.
3. **Colmeias em `1 InstancedMesh`:** 5 instâncias em `colmeias-instanciadas` com `0` níveis sRGB de diferença no interior contra 5 malhas separadas (`aproximacao` e `perto`), poupando **4 chamadas de desenho** (`24 → 20`). Sabotagem `?colmeias=sem-instancia` detectada como FAIL.
4. **LOD do Passaporte com histerese:** `completa` (`6.780` tris) e `simplificada` (`1.200` tris, texto/selo em `ShapeGeometry` planar no plano médio com `curveSegs = 2`) pré-criadas uma única vez em `dobradica-capa`, alternadas apenas por `.visible` com limiares `subir = 90 px` / `descer = 78 px`. Na altura da troca (`84 px`): **`p99 = 12` níveis sRGB**, área `> 12` sRGB = **`0,895% < 1%`** (sem estalo visível). Sabotagem simplificada na `perto` detectada como FAIL.
5. **Sombra do Passaporte na copa amarela do ipê:** **`4,02%`** (WebGL real com vs sem Passaporte, meta `≤ 10%`), sem mexer em luz, posição ou altura.
6. **Regressão de cor vs A3 Rodada 3 (fora da máscara das 5 peças):** PASS nas 4 vistas — pior `μ = 0,00049 ≤ 0,01`, pior `p99 = 0,0100 ≤ 0,03`, pior `cena μ = 0,00933 ≤ 0,01`.
7. **Folga `abrigo × pedra-grande-2`:** após o merge da Pedra R3 (`5351062`), a laje da Casa cruzava `0,5 mm` (`0,0005 H`) do vértice traseiro de `pedra-grande-2`; `dLaje` em `abrigo.ts` passou de `dCorpo + 2,8% H` para `dCorpo + 2,4% H` (mantendo a caixa externa da Casa intacta), zerando novas interpenetrações (`0` novas; `1` conhecida `arvore-ipe × vegetacao-apoio`, `0,0196 H ≤ 3% H`) e `0` z-fighting.

---

## 2. Passo 3 — Tabelas de "a mesma mão"

### 2.1 Escala da dobra (`aproximacao` · `1440×900`)

| Peça | Triângulos | Facetas vis. aprox. | Lado G (px) | Lado M (px) | Lado P (px) | Área proj. (px²) | Densidade (`fac/kpx²`) | Leitura |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Ipê-amarelo (`arvore`) | `340` | `128` | `19,0` | `8,6` | `4,2` | `17.672` | **`7,24`** | Referência de estilo |
| Colmeia (`colmeia-1`) | `252` | `64` | `10,4` | `4,9` | `1,4` | `4.792` | **`13,35`** | `1,84×` ipê · `1,87×` pedra (`≤ 2×` vizinhas diretas) |
| Pedra grande (`pedra-grande-1` R3) | `34` | `14` | `14,8` | `7,0` | `3,7` | `1.958` | **`7,15`** | `0,99×` ipê (muito próxima) |
| Casa do Mel (`abrigo`) | `356` | `93` | `20,1` | `5,7` | `2,0` | `24.841` | **`3,74`** | Planos arquitetônicos grandes (paredes/telhado) |
| Passaporte (`passaporte`) | `6.780` | `134` | `14,2` | `3,1` | `1,2` | `68.596` | **`1,95`** | Exceção permitida (texto vetorial na capa) |

### 2.2 Chanfro nos fabricados (meta unificada: `0,50–0,80% H`)

| Peça | Largura do chanfro (`% H`) | Clareamento na luz A3 (`ΔL` OKLab) | Dentro da faixa? |
|---|---:|---:|---|
| Casa do Mel (cobertura / laje / corpo) | `0,58 / 0,54 / 0,52% H` | `+0,072` | **Sim** (unificado no Passo 3) |
| Colmeia (ninho / melgueira / tampa) | `0,58 / 0,56 / 0,50% H` | `+0,071` | **Sim** (unificado no Passo 3) |
| Passaporte (capa / lombada) | `0,50 / 0,55% H` | `+0,074` | **Sim** |
| Marcos de lote (protótipo A3 — **não mexido**) | `0,30 / 0,18 / 0,16% H` | — | **Não** (Fase 4) |

### 2.3 Degraus de cor na luz da Vitrine (`OKLab L` sol / lado / sombra)

| Peça | `L` sol | `L` lado | `L` sombra | `ΔL` sol→lado | `ΔL` lado→sombra | Observação |
|---|---:|---:|---:|---:|---:|---|
| Ipê-amarelo | `0,644` | `0,503` | `0,394` | `0,141` | `0,109` | Ritmo solar equilibrado (amarelo → oliva → sombra) |
| Colmeia | `0,671` | `0,583` | `0,506` | `0,088` | `0,077` | Degraus curtos e uniformes na família `mel-madeira` |
| **Pedra grande (R3)** | `0,816` | `0,606` | `0,506` | **`0,210`** | `0,100` | **Foge no salto sol→lado (`0,210`):** corte pentagonal `#d8d0c1` domina `6,34×` a 2ª faceta contra flancos em `#939386` (não mexida — R4 em curso) |
| Casa do Mel | `0,616` | `0,550` | `0,465` | `0,066` | `0,085` | Quinas 90° em `casaCaiada` + cobertura neutra |
| **Passaporte** | `0,915` | `0,841` | `0,686` | `0,073` | **`0,155`** | **Foge no contraste capa×assinatura:** texto `#FFF4D2` e folha `#FFE100` sobre `mataMedio`/`mataEscuro` (intencional pelo objeto gráfico) |

### 2.4 Contraste com o chão/fundo em `aproximacao` (sem contorno)

| Peça | `L` peça | `L` fundo imediato | `ΔL` | `ΔE` OKLab | Separa sem contorno? |
|---|---:|---:|---:|---:|---|
| Ipê-amarelo | `0,762` | `0,984` (fundo branco) | `0,221` | `0,243` | **Sim** (forte) |
| Colmeia | `0,770` | `0,713` (grama/terra) | `0,058` | `0,110` | **Parcial por croma** (`ΔL = 0,058`, mas matiz ouro vs oliva `ΔE = 0,110` e sombra de apoio separam bem na leitura real) |
| Pedra grande | `0,923` | `0,709` (grama/água) | `0,214` | `0,226` | **Sim** (forte) |
| Casa do Mel | `0,954` | `0,601` (patamar/mata) | `0,354` | `0,354` | **Sim** (muito forte após retorno de `#F2EEE4`) |
| Passaporte | `0,392` | `0,985` (fundo branco) | `0,592` | `0,595` | **Sim** (máximo) |

---

## 3. As 5 maiores diferenças de mão (e as 3 corrigidas)

1. **[CORRIGIDA — `8867c74`] Largura inconsistente de chanfros nos fabricados:** o telhado da Casa tinha chanfro grosso (`0,82 × 0,76% H`) enquanto o topo da tampa da Colmeia tinha chanfro fino (`0,28% H`), destoando quando vistas lado a lado em `cinco-cor.png` e na Vitrine. **Ajuste:** cobertura da Casa reduzida para `0,58 × 0,58% H`, topo da tampa da Colmeia elevado para `0,50% H` e fundo para `0,34% H`, alinhando os três fabricados em `0,50–0,58% H` com clareamento praticamente idêntico (`ΔL = +0,072` Casa / `+0,071` Colmeia / `+0,074` Passaporte).
2. **[CORRIGIDA — `8867c74`] Passaporte em 360° — vazamento amarelo no vinco (`315°`) e contracapa igual à lombada (`180°–225°`):** a folha de 8 azimutes revelou um fio de `#FFE100` escapando pelo vinco da lombada em `315°` e a contracapa pintada em `mataEscuro` fundindo-se à lombada. **Ajuste:** recuo lateral interno da folha amarela no vinco (`recuoVincoFolha = 1,4% H`), núcleo do vinco fechado e contracapa em `mataMedio` (`#27553b`), mantendo intactos todos os contornos frontais (`0,251% / 1,112%`) e área da folha (`≥ A3`).
3. **[CORRIGIDA — `8867c74`] Micro-chanfro redundante sob a tampa da Colmeia (`0,18% H`):** criava uma tira sub-pixel sob a aba da tampa que aumentava a densidade de facetas da Colmeia sem ganho de leitura (enquanto o telhado da Casa fecha limpo por baixo). **Ajuste:** `chanfroBase = 0` na tampa, baixando a Colmeia de `260` para `252` triângulos (`-40` tris nas 5 instâncias) e limpando a silhueta inferior da aba.
4. **[DOCUMENTADA — `pedra.ts` NÃO TOCADA] Corte frontal super-dominante e costas cinza-escuras da Pedra R3:** o corte pentagonal claro ocupa `6,34×` a 2ª faceta (`ΔL sol→lado = 0,210`), enquanto `180°–270°` mostram blocos uniformemente escuros em `#939386`. Registrado para acompanhamento da Rodada 4 da Pedra.
5. **[DOCUMENTADA] Costas ocre-marrons da copa do Ipê (`180°–270°`):** na folha de 8 azimutes, o verso da copa A fica mais ocre-escuro sem envolver a saia oliva-verde vista de frente. Não aparece no arraste da Vitrine (`±25°`), mas fica registrado para futura vista 360° se o Quarto abrir giro completo.

---

## 4. O que destoa na vizinhança (protótipo A3 — NÃO mexido · Tarefa da Fase 4)

Documentado nos recortes em [`vizinhanca-recortes.png`](./vizinhanca-recortes.png):

1. **Mata e arbustos (`vegetacao.ts`):** domos arredondados de antiprisma com triangulação uniforme e contornos "fofos", destoando fortemente do papel dobrado largo do Ipê e do corte angular da Pedra R3. Também abriga o único contato residual conhecido com a ponta de raiz do Ipê (`0,0196 H`).
2. **Marcos de lote (`trilha.ts`):** blocos baixos e atarracados com chanfros micro (`0,16–0,30% H`, fora da faixa `0,50–0,80% H` dos fabricados), parecendo brinquedo de outra escala perto das Colmeias e da Casa.
3. **Muros de arrimo (`terreno.ts`):** placas cinzas lisas com quinas secas de `90°`, sem chanfro de `0,5–0,6% H` nem variação de degrau entre planos.
4. **Escadas e degraus (`trilha.ts`):** fita contínua monolítica sem chanfro nem separação entre espelho e piso, perdendo leitura contra o detalhamento fino da Casa e das Colmeias.

---

## 5. Verificação dos 5 gates individuais após a integração (rodados um por vez)

Todos os 5 gates foram executados sequencialmente (`1` servidor, `1` navegador por vez). **100% dos critérios intrínsecos de forma, orçamento, topologia, dimensões, folgas e sabotagens das 5 peças permaneceram em PASS.** As únicas divergências foram as esperadas pela integração das 5 peças juntas e pelos ajustes pedidos no Passo 2:

| Gate individual | Resultado | Critérios próprios da peça | Diferenças encontradas após integração |
|---|---|---|---|
| `a4-casa-rodada.mjs 1` | `13/15` | **Todos PASS** (`356` tris / `2` calls, caixa `0,164%`, fresta `65,4% / 81,0%`, telhado `0,000% H`, folgas `6,50% / 20,38% H`, 2/2 sabotagens, 0 erros) | (1) Máscara de regressão A3 cobre só a Casa (outras 4 peças mudaram); (2) `interpRes` antigo não expande `InstancedMesh` (`terreno-solo × colmeias-instanciadas` na origem local) + raiz conhecida `arvore-ipe × vegetacao-apoio`; (3) `gate.mjs` v0 acusa Regra 11 (`#F2EEE4` `L = 0,9495`) como esperado no Passo 2.1. |
| `a4-colmeia-rodada.mjs 2` | `15/18` | **Todos os inalterados PASS** (`252` tris `-8`, `1` call, caixa `0,00%`, tampa `0°`, ninho/melg `1,726:1`, dobra `47,73°` `ΔL ≥ 0,0626`, 5/5 encaixe, 0 interp, 3/3 sabotagens) | (1) Amostra fixa do gate antigo em `yN + 0,38% H` cai `0,04% H` **acima** do novo alvado de `0,34% H` (Passo 2.2), lendo a parede amarela do ninho; (2) `gate.mjs` v0 acusa Regra 6 (`0,32% H < 0,5% H`, exceção `fresta` declarada); (3) máscara A3 cobre só colmeias. |
| `a4-ipe-rodada.mjs` | Todos próprios PASS | **100% PASS** (`340` tris, IoU `0,920`, Conf.1 `0,881 / 0,852`, Conf.2 sombra WebGL `4,87% ≤ 10%`, Conf.3 barriga `8,65%`, Conf.4–5, prova R2, 2/2 sabotagens) | Apenas a regressão fora da máscara isolada do Ipê (as outras 4 peças mudaram na Vitrine). |
| `a4-passaporte-rodada.mjs 3` | `21/22` | **21/21 PASS** (`6.780 / 1.200` tris, Vitrine `12.504 / 20`, contornos `0,251% / 1,112%`, folha `#FFE100` `13.281 / 51.940 / 640 ≥ A3`, texto `L = 0,9118`, cor `ΔE = 0,0107 / 0,0171`, nitidez `0/0/0`, 4/4 sabotagens) | Apenas a regressão fora da máscara isolada do Passaporte (as outras 4 peças mudaram na Vitrine). |
| `a4-pedra-rodada.mjs 3` | `23/24` | **23/23 PASS** (`34t / 20t`, IoU `0,9093`, M1a/b `77,2% / 10,7%`, M1c `1,204`, M1d `1,211`, M2 `6,34×`, M4 `0 px > 4`, `12/12` sementes, `0` interp na Vitrine, 4/4 sabotagens) | Apenas a regressão fora da máscara isolada da Pedra (as outras 4 peças mudaram na Vitrine). |

---

## 6. Números consolidados propostos para a calibração A5 (`tools/low-poly/`)

1. **Paleta / Regra 9 (`paleta.mjs`) e Regra 11 (`luminosidade`):**
   - Incluir degrau caiado `casaCaiada` (`#F2EEE4`, `OKLCH L = 0,9495`) como exceção arquitetônica `cal-branca` (ou elevar teto de parede caiada para `L ≤ 0,955`), evitando escurecer a Casa para `#e6dfd1`.
   - Isentar na **Regra 9** (`variacao-cor-face`) todas as faces já aceitas por `excecoesLuminosidade` (`nucleo-luz`, `fresta`, `tela`) e `paleta.luz` (`#FFF4D2`), alinhando Regra 9 à Regra 11 (resolve os FAILs v0 em Casa, Colmeia e Passaporte).
   - Aceitar cor chapada exata das 20 cores da prancha por plano (Ipê).
2. **Regra 6 (`silhueta-e-detalhe`) — exceção `fresta`:** honrar `ficha.excecoesDetalhe` para frestas funcionais declaradas (`alvado` em `0,34% H`) e `texto-vetorial` (`0,03–0,07% H` na capa do Passaporte).
3. **Orçamentos por tipo (`limites.mjs`):**
   - `colmeia`: `60–140` → **`140–260` tris** (peça final fechada em `252` tris, `1` chamada; `5` em `InstancedMesh`).
   - `arvore` (novo tipo) + `tronco` `max 120 → 240` (`226` tris com 5 raízes + forquilha em malha única) e `copa-g` `min 80 → 40` (`58` tris); árvore inteira `180–420` tris (`340` medidos).
   - `objeto-simbolo`: `max` para **`7.000` tris** quando declarar `texto-vetorial` (`completa = 6.780`), mantendo `simplificada ≤ 1.200` tris (`1.200` medidos) no Quarto.
4. **Regra 4 (`angulos`) — natureza esculpida e pedras cheias:**
   - `medianaNaturezaMaxGraus`: calibrar para `~60°` em `pedra-g` (`58,0°` medido com `0,0%` em `3°–12°`) e `~75°` em `pedra-p`.
   - Em malhas orgânicas esculpidas com planos largos dobrados (`arvore`), medir diedro por faceta coplanar unificada ou tolerar até `20%` em `3°–12°` (`15–19%` medido, mediana saudável `32°–41°`).
   - Em `objeto-simbolo` com `texto-vetorial` circular (48 segs), isentar anel tipográfico da faixa `3°–12°` (`5,5%` medido).
5. **Regras 5 e 10 em `fabricado`:** manter Regra 5 (`60/30/10`) informativa em arquitetura (`79,9 / 6,2 / 13,9%` na Casa) e calibrar banda de sombra do Anexo A na Regra 10 para blocos ortogonais (`64–75%` em Colmeia/Casa/Pedra).
6. **Colisão e interpenetração em `a3-rodada.mjs` / A5:** expandir `InstancedMesh` nas matrizes reais de cada instância e medir `Box3` de colisão por vértice no espaço do mundo (evitando o falso positivo de `~27 mm` do `Box3.setFromObject` sobre AABBs locais rotacionadas entre `colmeia-3` e `pedra-grande-2`).

---

## 7. As 3 maiores fraquezas residuais

1. **Contraste de luminosidade da Colmeia contra a grama (`ΔL = 0,058` em `aproximacao`):** na imagem em cores o contraste de matiz (`ΔE = 0,110`) e as sombras separam bem as colmeias, mas em escala de cinza (`vitrine-antes-depois-cinza.png`) o corpo `melMedio` fica próximo em valor da grama iluminada — ficará ainda mais nítido quando os patamares/vegetação forem retrabalhados na Fase 4.
2. **Contraste alto e costas escuras da Pedra R3 (`ΔL sol→lado = 0,210`):** o corte pentagonal claro domina `6,34×` a 2ª faceta enquanto os ângulos traseiros (`180°–270°`) ficam uniformemente escuros; mantida intocada por diretriz do coordenador enquanto a Rodada 4 da Pedra é concluída.
3. **Salto visual entre as 5 peças finais e a vizinhança do protótipo A3:** os domos arredondados da mata/arbustos, os marcos de lote sub-chanfrados (`0,16–0,30% H`) e os muros/escadas sem chanfro saltam aos olhos em `perto` ao lado das 5 peças refinadas — além do único contato residual conhecido (`arvore-ipe × vegetacao-apoio`, `0,0196 H`), tudo endereçável na Fase 4.
