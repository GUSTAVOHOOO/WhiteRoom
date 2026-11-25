# A5 — Guia Low-Poly v1 (Rodada 4: Ajustes Finais e Conferência Visual Auto-Contida)

- **Branch:** `GUSTAVOHOOO/galeria-a5-guia` (a partir de `GUSTAVOHOOO/galeria-a4-juntas` @ `188bea5`)
- **Críticas arquivadas:**
  - A4 R3 (8,8/10): [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](../a4/juntas/rodada-3/critica.md)
  - A5 R1 (7,6/10): [`docs/gauntlet/a5/critica.md`](./critica.md)
  - A5 R2 (7,4/10): [`docs/gauntlet/a5/critica-r2.md`](./critica-r2.md)
  - A5 R3 (7,9/10): [`docs/gauntlet/a5/critica-r3.md`](./critica-r3.md)
- **Proposta do guia v1:** [`docs/guia-low-poly.md`](../../guia-low-poly.md) · **Limites:** [`tools/low-poly/limites.mjs`](../../../tools/low-poly/limites.mjs) · **Conferência visual:** [`tools/low-poly/conferencia.mjs`](../../../tools/low-poly/conferencia.mjs)
- **Resumo para o dono (≤ 8 linhas):** [`docs/gauntlet/a5/resumo-dono.md`](./resumo-dono.md)
- **Folhas da Rodada 4:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4/`
  - 9 peças lado a lado a 12° (cor + cinza): `folha-9-pecas-perto-12graus.png`
  - 4 boas em 8 azimutes + close-ups: `boas-4-8azimutes.png`, `boa-01-perto-r4.png`, `boa-02-perto-r4.png`, `boa-02-cinza-r4.png`, `boa-03-perto-r4.png`, `boa-04-perto-r4.png`
  - Folhas de conferência visual geradas pelo gate (2 peças): `conferencia-placa-mel/folha-conferencia.png` e `conferencia-caminhao/folha-conferencia.png`
- **Status:** rodada 4 concluída — todos os 8 ajustes da crítica R3 implementados com teste primeiro e 1 commit por item. As 5 peças reais mantiveram hashes SHA-256 de geometria e materiais 100% idênticos e capturas com `0 px` de diferença (somente metadados `apoio`/`minYEsperadoFracaoH` no Passaporte e `familiasCor` nas 5 fichas, autorizados pelo coordenador).

---

## 1. Resumo das 8 entregas da Rodada 4

1. **4 peças boas refeitas de verdade e `_base.mjs` sem pinçamento:**
   - `_base.mjs` agora lança erro se alguma dimensão for fina demais para manter face plana `≥ 0,50% H` sem pinçar o chanfro.
   - **Placa "MEL" (`boa-02`):** letras `M`, `E`, `L` extrudadas em 3 polígonos únicos fechados (zero barras coplanares cruzadas, zero Z-fighting), embutidas `0,005% H` na tábua com relevo de `0,95% H` legível em argila cinza, postes encaixados `0,8% H` dentro das sapatas de pedra sem estrangulamento.
   - **Cerca (`boa-03`):** travessas encaixadas entre mourões com folga de `2,2% H` no mourão central (zero interpenetração) e 2 escoras ancoradas em sapatas chanfradas assentadas em `y = 0`.
   - **Silo (`boa-04`):** fresta `#141518` embutida dentro de moldura real de bica (verga, ombreiras e peitoril) sem bloco saltado para fora, telhado cônico com beiral saliente e chanfro `0,58% H`, e casa de descarga alinhada à face plana `+X` do decágono.
   - **Caminhão (`boa-01`):** cabine com recesso real de para-brisa e janelas laterais emolduradas por colunas A e parede traseira, grade frontal, estribos, eixos/calotas, guardas e faróis chanfrados sem pinçar (`minInset = 0,540% H`).
2. **Piso R6 restaurado para `0,50% H` em todas as 5 famílias** (`0,50% H` 2D / `0,28% H` `sqrtA3` / `0,10% H` `larg3D`), idêntico ao v0 — zero afrouxamento por família; apenas a exceção estreita do elemento nomeado `malhaTipografica` (`placa`: `0,12% / 0,06% H` = `0,37 / 0,19 px` no celular; `objeto-simbolo`: `0,08% / 0,036% H` = `0,25 / 0,11 px` no celular).
3. **Trava `apoio-chao` (`minY` entre `-0,50%` e `+0,50% H`):** flutuante restrito a `objeto-simbolo` com `minYEsperadoFracaoH` conferido em `±1,00% H` (Passaporte `-17,00% H`); qualquer outra família declarando flutuante reprova; `erro-06` (`+9% H`) reprova.
4. **Trava `familias-cor` (`ficha.familiasCor`):** dominante por área deve coincidir com `familiasCor[0]`, família não declarada `≤ 2%` da área, família declarada não usada (`< 0,1%`) reprova; `erro-01b` (colmeia em água) reprova; pergunta entra na conferência visual (#5).
5. **Tipo `textil` (`60–400` tris) com régua de dobra esculpida:** exige `≥ 24` facetas, `≥ 50%` arestas em dobras `15–65°`, `≤ 25%` quinas rígidas `70–115°`, mediana `20–55°`, razão `≥ 2,5×` e `≤ 10%` em `3–12°`. Saco de grãos solto (sem estrado) passa; caixa lisa e pilha de caixas declaradas `textil` reprovam.
6. **Gerador automático de conferência visual (`tools/low-poly/conferencia.mjs`):** `gate.mjs --saida <pasta>` gera sozinho numa pasta só as 12 silhuetas + `vista-frente-{cor,cinza}.png` + `vista-tres-quartos-{cor,cinza}.png` + `vista-8-azimutes-cinza.png` + `vista-celular-390px.png` (sem pós, 1×) + `vista-vitrine-{cor,id}.png` + `vista-quarto-vs-aproximacao.png` + linha do chão `y = 0` + `folha-conferencia.png` (com as **10 perguntas numeradas auto-contidas** embaixo) + `conferencia-visual.md`.
7. **Paridade guia × código linha a linha e por família (`guia-paridade.test.mjs`):** parseia as tabelas das seções 2 e 3 por número de regra e por família, cobrindo 100% de `LIMITES` (inclusive `larg3D` tipográfico, `variacaoFaceDelta*`, `lodObrigatoriaAcimaDe`, `dobraTextil`, `apoioChao` e `frestaTiposPermitidos` sem `cerca`), provada por **6 mutações** dos dois lados.
8. **`resumo-dono.md` reescrito em 8 linhas sem jargão**, fiel ao estado final da rodada 4.

---

## 2. Conjunto congelado (9 BOAS + 15 RUINS honestas + 3 revisões históricas)

### 2.1 Peças BOAS (9/9 PASS no piso R6 `0,50% H`)

| Peça | Origem | Família / Tipo | Tris (LOD) | Calls | `minY` (% H) | R6 `2D / sqrtA3 / larg3D` (% H) | Chanfro (`quinas / área`) | Resultado |
|---|---|---|---:|---:|---:|---|---|---|
| **Ipê-amarelo** (`arvore.ts`) | Real TraceFarm | `organico` / `arvore` | `340` | `1` | `0,00%` | `1,063 / 0,936 / 0,470` | n/a | **PASS** |
| **Colmeia** (`colmeia.ts`) | Real TraceFarm | `estrutura` / `colmeia` | `256` | `1` | `0,00%` | `0,504 / 0,301 / 0,220` | `19,1% / 67,5%` | **PASS** |
| **Pedra R5** (`pedra.ts`) | Real TraceFarm | `organico` / `pedra-g` | `34` | `1` | `-0,30%` | `1,514 / 0,961 / 0,534` | n/a | **PASS** |
| **Casa do Mel** (`abrigo.ts`) | Real TraceFarm | `estrutura` / `construcao-pequena` | `392` | `2` | `0,00%` | `0,605 / 0,570 / 0,160` | `29,0% / 71,8%` | **PASS** |
| **Passaporte** (`passaporte.ts`) | Real TraceFarm | `objeto-simbolo` / `objeto-simbolo` | `5.260` (`1.192`) | `3` | `-17,00%` *(decl.)* | corpo `0,856 / 0,438 / 0,160`; texto `0,100 / 0,0452` | `35,9% / 63,1%` | **PASS** |
| **Caminhão simples** (`boa-01`) | Fase 4 R4 | `maquina-veiculo` / `veiculo` | `1.164` | `2` | `0,00%` | `0,506 / 0,503 / 0,661` | `79,2% / 100,0%` | **PASS** |
| **Placa "MEL"** (`boa-02`) | Fase 4 R4 | `placa` / `placa` | `372` | `2` | `0,00%` | corpo `0,533 / 0,521 / 0,686`; relevo `0,95% H` | `58,9% / 100,0%` | **PASS** |
| **Cerca de madeira** (`boa-03`) | Fase 4 R4 | `estrutura` / `cerca` | `484` | `1` | `0,00%` | `0,507 / 0,521 / 0,686` | `54,5% / 100,0%` | **PASS** |
| **Silo rural** (`boa-04`) | Fase 4 R4 | `estrutura` / `silo` | `764` | `1` | `0,00%` | `0,517 / 0,484 / 0,637` | `71,6% / 100,0%` | **PASS** |

### 2.2 Peças RUINS (15/15 erros honestos FAIL + 3/3 revisões históricas FAIL + controles)

- Todos os 13 casos ruins da R3 (`ruim-01a`..`ruim-09`) + **`erro-06-base-flutuando`** (`apoio-chao`) + **`erro-01b-cor-familia-trocada`** (`familias-cor`) = **15/15 FAIL**.
- Controles extras R4: caixa lisa declarada `textil` (`chanfro-fabricado` FAIL), pilha de caixas declarada `textil` (`chanfro-fabricado` FAIL), flutuante fora de `objeto-simbolo` (`apoio-chao` FAIL), família declarada vazia / não declarada > 2% (`familias-cor` FAIL), detalhe `0,42% H` em veículo (`silhueta-e-detalhe` FAIL).
- Revisões históricas **`5351062`**, **`f5d1e51`** e **`d2accf6`**: **7/7 FAIL** pelas mesmas regras.

---

## 3. Limites que mudaram em relação ao v0 (`188bea5`)

| Limite | v0 (`188bea5`) | v1 final (R4) | Por quê |
|---|---|---|---|
| **R6 2D corpo (todas as 5 famílias)** | `0,50% H` | **`0,50% H`** *(restaurado)* | Consertadas as 4 boas e eliminado o pinçamento em `_base.mjs`, 9/9 boas passam em `0,50% H` (`1,55 px` celular). |
| **R6 3D corpo + grupo tipográfico nomeado** | só 2D `0,50% H` | corpo `sqrtA3 ≥ 0,28% H`, `larg3D ≥ 0,10% H`; `malhaTipografica` `placa` (`0,12% / 0,06% H` = `0,37 / 0,19 px` cel.) e `objeto-simbolo` (`0,08% / 0,036% H` = `0,25 / 0,11 px` cel.) | Fecha agulhas 3D e viabiliza texto vetorial legível na placa e no Passaporte sem baixar a família. |
| **Base no chão (`apoio-chao`)** | não existia | `-0,50% H ≤ minY ≤ +0,50% H`; flutuante só `objeto-simbolo` em `minYEsperadoFracaoH ± 1,00% H` | Barra peça flutuando (`erro-06`) e impede flutuante como passe livre em estruturas/veículos. |
| **Famílias de cor (`familias-cor`)** | não existia | `ficha.familiasCor` obrigatória (dominante primeiro, não declarada `≤ 2%`, declarada usada `≥ 0,1%`) | Barra cor de família trocada (`erro-01b`) e impede declarar "todas" as famílias. |
| **Material (`material-e-codigo`)** | sem piso/teto PBR | proíbe `MeshBasicMaterial`, `roughness ≥ 0,45`, `metalness ≤ 0,20`, `emissive ≤ 0,35` (só `nucleo-luz`/`tela`) | Barra material sem luz, plástico espelhado e emissive estourado. |
| **Chanfro fabricado + `textil`** | não checado por geometria | rígido: `0,50–0,80% H`, `≥ 4` faixas, `≥ 15%` quinas `70–115°`, `≥ 50%` área; `textil` (`60–400` tris): `≥ 24` facetas, `≥ 50%` dobras `15–65°`, `≤ 25%` quinas `70–115°`, med `20–55°`, razão `≥ 2,5×`, `≤ 10%` em `3–12°` | Barra caixa sem chanfro ou chanfro num canto só e permite saco/lona esculpidos sem abrir porta para caixa lisa. |
| **R4 ângulos orgânicos e texto** | `≤ 5%` geral | `organico-esculpido` (`arvore`/`tronco`/`copa-*`) `≤ 20%`, med `25–45°`, checagem por casca `≥ 24` facetas e `< 24 ≤ 10%` área em toda natureza; `objeto-simbolo + texto ≤ 6%`; `placa + texto ≤ 8%` | Calibrado no Ipê (`17,69%`), Passaporte (`5,01%`) e bloqueia tronco cilíndrico liso com ou sem ficha. |
| **R9 / R11 exceções de luminosidade e fenda** | `tela`/`fresta`/`nucleo-luz` sem teto de área | `nucleo-luz ≤ 5%`; `tela` (`maquina`/`veiculo`/`objeto-simbolo`) `L 0,08–0,92`, `≤ 20%`; `fresta` (8 tipos explícitos, exclui `cerca`) `L < 0,28`, `≤ 3%`; `parede-caiada` (`construcao-pequena`/`galpao`) `L 0,92–0,955`, `C 0,005–0,025`; `fenda-escura` `≤ 2%`, `ΔH ≤ 6°`, contorno `≥ 35%`, distMax `≤ 1,50% H` | Endurece exceções que eram ilimitadas no v0 e resolve conflito R9×R11. |
| **Orçamentos por tipo (`triangulosPorTipo`)** | tipos básicos | acrescenta `arvore` (`180–420`), `cerca` (`60–600`), `textil` (`60–400`), `silo`/`galpao`/`estrutura` (`200–1.000`), `veiculo` (`200–1.200`), `colmeia` (`60–280`), `maquina` (`80–600`), `placa + texto` (`80–2.500`, LOD `≤ 800` se `> 1.200`), `objeto-simbolo + texto` (`150–6.000`, LOD `≤ 1.200`) | Cobre peças reais aprovadas e repertório da Fase 4 com folga positiva. |
| **LOD simplificada (`lod-simplificada`)** | não validada | passa pelo mesmo gate da completa + redução real de tris + caixa `≤ 3%` por eixo + cores dominantes `±15 pp` / nova cor `≤ 10%` | Impede LOD placeholder ou trocada. |
