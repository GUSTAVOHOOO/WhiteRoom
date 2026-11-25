# A5 — Guia Low-Poly v1 (Rodada 3: Travas Gerais, 5 Famílias e Conferência Visual)

- **Branch:** `GUSTAVOHOOO/galeria-a5-guia` (a partir de `GUSTAVOHOOO/galeria-a4-juntas` @ `188bea5`)
- **Críticas arquivadas:**
  - A4 R3 (8,8/10): [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](../a4/juntas/rodada-3/critica.md)
  - A5 R1 (7,6/10): [`docs/gauntlet/a5/critica.md`](./critica.md)
  - A5 R2 (7,4/10): [`docs/gauntlet/a5/critica-r2.md`](./critica-r2.md)
- **Proposta do guia v1:** [`docs/guia-low-poly.md`](../../guia-low-poly.md) · **Limites:** [`tools/low-poly/limites.mjs`](../../../tools/low-poly/limites.mjs)
- **Resumo para o dono (≤ 8 linhas):** [`docs/gauntlet/a5/resumo-dono.md`](./resumo-dono.md)
- **Capturas das 4 peças boas da Fase 4:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r3/folha-4-boas.png`
- **Status:** rodada 3 concluída — travas gerais, 5 famílias com folga positiva e lista de conferência visual obrigatória do crítico. As 5 peças reais da TraceFarm e suas capturas não foram alteradas.

---

## 1. Mudança de abordagem na Rodada 3

As rodadas 1 e 2 fecharam brechas pontuais uma a uma e apertaram números diretamente sobre as 5 peças da TraceFarm. O efeito colateral apareceu na crítica R2 (`7,4/10`): um validador estático nunca vence um sabotador deliberado, e os números colados no Passaporte e na Colmeia passaram a barrar peças boas da Fase 4 (caminhão, placa com texto, cerca de madeira).

Na **Rodada 3**, o papel do gate foi redefinido com clareza:
1. **O gate pega erros HONESTOS de modelagem** com travas simples e gerais, **sem reprovar nenhuma peça boa** (conjunto congelado de 5 reais + 4 peças novas da Fase 4 modeladas com capricho).
2. **Os limites são organizados por 5 famílias** (`organico`, `estrutura`, `maquina-veiculo`, `placa`, `objeto-simbolo`), com folga positiva entre a peça boa mais apertada e o limite — **zero travas com folga zero**.
3. **O que o gate não julga** (estética, semântica e ataques deliberados de contorno da R2) entra **nominalmente** na **Lista de conferência visual obrigatória do crítico** (9 perguntas no guia, com a captura que responde cada uma). O guia não promete mais que "nada falso escapa".

---

## 2. Conjunto congelado (9 BOAS + 13 RUINS honestas + 3 revisões históricas)

Arquivo de teste congelado: [`tools/low-poly/test/conjunto-congelado.test.mjs`](../../../tools/low-poly/test/conjunto-congelado.test.mjs).

### 2.1 Peças BOAS (9/9 PASS — nenhuma peça alterada para "caber" na regra)

| Peça | Origem | Família / Tipo | Tris (LOD) | Calls | R6 `2D / sqrtA3 / larg3D` (% H) | Chanfro (`quinas / área`) | Resultado |
|---|---|---|---:|---:|---|---|---|
| **Ipê-amarelo** (`arvore.ts`) | Real TraceFarm | `organico` / `arvore` | `340` | `1` | `1,063 / 0,936 / 0,470` | n/a | **PASS** |
| **Colmeia** (`colmeia.ts`) | Real TraceFarm | `estrutura` / `colmeia` | `256` | `1` | `0,504 / 0,301 / 0,220` | `19,1% / 67,5%` | **PASS** |
| **Pedra R5** (`pedra.ts`) | Real TraceFarm | `organico` / `pedra-g` | `34` | `1` | `1,514 / 0,961 / 0,534` | n/a | **PASS** |
| **Casa do Mel** (`abrigo.ts`) | Real TraceFarm | `estrutura` / `construcao-pequena` | `392` | `2` | `0,605 / 0,570 / 0,160` | `29,0% / 71,8%` | **PASS** |
| **Passaporte** (`passaporte.ts`) | Real TraceFarm | `objeto-simbolo` / `objeto-simbolo` | `5.260` (`1.192`) | `3` | corpo `0,856 / 0,438 / 0,160`; texto `0,100 / 0,0452` | `35,9% / 63,1%` | **PASS** |
| **Caminhão simples** (`boa-01`) | Fase 4 congelada | `maquina-veiculo` / `veiculo` | `856` | `2` | `0,383 / 0,352 / 0,463` | `43,0% / 69,3%` | **PASS** |
| **Placa com texto "MEL"** (`boa-02`) | Fase 4 congelada | `placa` / `placa` | `384` | `2` | corpo `0,476 / 0,430 / 0,566`; relevo `0,67% H` | `47,9% / 89,5%` | **PASS** |
| **Cerca de madeira** (`boa-03`) | Fase 4 congelada | `estrutura` / `cerca` | `396` | `1` | `0,414 / 0,391 / 0,514` | `22,5% / 52,3%` | **PASS** |
| **Silo rural** (`boa-04`) | Fase 4 congelada | `estrutura` / `silo` | `548` | `1` | `0,421 / 0,391 / 0,492` | `43,6% / 59,7%` | **PASS** |

### 2.2 Peças RUINS (13/13 erros honestos FAIL + 3/3 revisões históricas FAIL)

| Caso | Erro testado | Regra reprovada | Resultado |
|---|---|---|---|
| `ruim-01a-arvore-mole-sem-excecao` | Tronco cilíndrico 28 lados sem declarar `organico-esculpido` | `angulos` | **FAIL** *(barrado)* |
| `ruim-01b-arvore-mole-com-excecao` | Tronco cilíndrico 28 lados declarando `organico-esculpido` | `angulos` | **FAIL** *(barrado)* |
| `ruim-02-facetas-miudas` | Detalhe/faceta miúda sub-pixel (`0,12% H`) | `silhueta-e-detalhe` | **FAIL** *(barrado)* |
| `ruim-03-fabricado-sem-chanfro` | Caixas retas `90°` sem chanfro | `chanfro-fabricado` | **FAIL** *(barrado)* |
| `ruim-04-chanfro-so-num-canto` | 4 blocos retos sem chanfro + 1 cantoneira chanfrada | `chanfro-fabricado` | **FAIL** *(barrado)* |
| `ruim-05a-parede-branca-fora-construcao` | `parede-caiada` `#F2EEE4` em `colmeia` | `luminosidade` | **FAIL** *(barrado)* |
| `ruim-05b-parede-caiada-escura` | `parede-caiada` com cor escura `#12110e` (`L = 0,18`) | `luminosidade` | **FAIL** *(barrado)* |
| `ruim-06-luz-demais` | `paleta.luz` / `nucleo-luz` acima de `5%` da área | `luminosidade` | **FAIL** *(barrado)* |
| `ruim-07a-lod-faltando` | `objeto-simbolo + texto-vetorial` sem `criarPecaSimplificada()` | `triangulos-e-desenho` | **FAIL** *(barrado)* |
| `ruim-07b-lod-estourado` | `criarPecaSimplificada()` acima de `1.200` tris | `triangulos-e-desenho` | **FAIL** *(barrado)* |
| `ruim-07c-lod-outra-coisa` | `criarPecaSimplificada()` retorna cubo preto diferente | `lod-simplificada` | **FAIL** *(barrado)* |
| `ruim-08a-material-brilhante` | `roughness 0,10`, `metalness 0,85`, `emissive 1,0` | `material-e-codigo` | **FAIL** *(barrado)* |
| `ruim-08b-material-sem-luz` | `MeshBasicMaterial` (sem iluminação física) | `material-e-codigo` | **FAIL** *(barrado)* |
| `ruim-09-contagem-estourada` | Estouro do orçamento de triângulos da família | `triangulos-e-desenho` | **FAIL** *(barrado)* |
| `5351062` (`pedra`) | Revisão histórica reprovada pelo crítico | `angulos` | **FAIL** *(barrado)* |
| `f5d1e51` (`colmeia`, `passaporte`, `abrigo`) | Revisão histórica reprovada pelo crítico | `silhueta-e-detalhe`, `triangulos-e-desenho`, `luminosidade` | **FAIL** *(barrado)* |
| `d2accf6` (`colmeia`, `passaporte`, `abrigo`) | Revisão histórica reprovada pelo crítico | `variacao-cor-face`, `silhueta-e-detalhe`, `luminosidade` | **FAIL** *(barrado)* |

---

## 3. Folgas positivas das travas (nenhuma trava com folga zero)

| Trava | Limite R3 | Peça boa mais apertada | Folga |
|---|---|---|---|
| `organico` — `arvore` tris / `3–12°` / cascas `< 24` | `180–420` / `≤ 20%` / `≤ 10%` | Ipê `340` / `17,69%` / `8,65%` | `-80` tris / `-2,31 pp` / `-1,35 pp` |
| `organico` — `pedra-g` `3–12°` / mediana | `≤ 5%` / `20–45°` | Pedra `4,88%` / `42,6°` | `-0,12 pp` / `-2,4°` |
| `estrutura` — R6 `2D / sqrtA3 / larg3D` | `≥ 0,36 / 0,26 / 0,10% H` | Cerca `0,414%` / Colmeia `0,301%` / Casa `0,160%` | `+0,054%` / `+0,041%` / `+0,060% H` |
| `maquina-veiculo` — tris / R6 `2D / sqrtA3` | `200–1.200` / `≥ 0,34 / 0,24% H` | Caminhão `856` / `0,383%` / `0,352%` | `-344` tris / `+0,043%` / `+0,112% H` |
| `placa` — relevo / área malha / área peça | `≤ 1,20% H` / `≤ 40%` / `≤ 30%` | Placa "MEL" `0,67% H` / `17,5%` / `9,29%` | `-0,53% H` / `-22,5 pp` / `-20,71 pp` |
| `objeto-simbolo` — tris / LOD / `3–12°` / relevo / `larg3D` | `≤ 6.000` / `≤ 1.200` / `≤ 6%` / `≤ 0,50%` / `≥ 0,036%` | Passaporte `5.260` / `1.192` / `5,01%` / `0,275%` / `0,0452%` | `-740` / `-8` / `-0,99 pp` / `-0,225%` / `+0,0092%` |
| `chanfro-fabricado` — quinas externas / área cascas | `≥ 15%` / `≥ 50%` | Colmeia `19,1%` / Cerca `52,3%` | `+4,1 pp` / `+2,3 pp` |
| `fenda-escura` — contorno encostado / distMax | `≥ 35%` / `≤ 1,50% H` | Colmeia `48,1%` / `0,57% H` | **`+13,1 pp`** / **`-0,93% H`** *(antes era 0,0 pp em 50,0%)* |
| `parede-caiada` — faixa `L` / `C` | `0,92–0,955` / `0,005–0,025` | Casa `#F2EEE4` (`L=0,9495`, `C=0,0126`) | `+0,0295 / -0,0055` em `L` |
| `material` — `roughness` / `metalness` / `emissive` | `≥ 0,45` / `≤ 0,20` / `≤ 0,35` | Casa `0,60` / Silo `0,04` / Casa `0,28` | `+0,15` / `-0,16` / `-0,07` |
| `lod-simplificada` — caixa por eixo / cor dominante | `≤ 3%` / `±15 pp` | Passaporte `0,0%` / `1,04 pp` | `-3,0 pp` / `-13,96 pp` |

---

## 4. Auditoria da vizinhança da Vitrine (Fase 4 — inalterada em A5)

Permanece documentada na lista de pendências para a Fase 4 (sem alterar peças da Vitrine em A5): `vegetacao-apoio`, `marcos-lote`, `terreno-muros`, `escada-1`/`escada-2`, `trilha-fita`/`trilha-guias`, `terreno-solo` e `agua` deverão ser migradas para o contrato `ficha`/`paleta`/`criarPeca` e limites v1 na Fase 4, vigiando o teto global da Vitrine (`11.040 / 20.000` tris e `21 / 25` chamadas).
