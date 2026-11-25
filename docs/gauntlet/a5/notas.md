# A5 — Guia Low-Poly v1 (Rodada 5: Acabamento Final)

- **Branch:** `GUSTAVOHOOO/galeria-a5-guia` (a partir de `GUSTAVOHOOO/galeria-a4-juntas` @ `188bea5`; R4 @ `03ab346`)
- **Críticas arquivadas:**
  - A4 R3 (8,8/10): [`docs/gauntlet/a4/juntas/rodada-3/critica.md`](../a4/juntas/rodada-3/critica.md)
  - A5 R1 (7,6/10): [`docs/gauntlet/a5/critica.md`](./critica.md)
  - A5 R2 (7,4/10): [`docs/gauntlet/a5/critica-r2.md`](./critica-r2.md)
  - A5 R3 (7,9/10): [`docs/gauntlet/a5/critica-r3.md`](./critica-r3.md)
  - A5 R4 (8,0/10): [`docs/gauntlet/a5/critica-r4.md`](./critica-r4.md)
- **Proposta do guia v1:** [`docs/guia-low-poly.md`](../../guia-low-poly.md) · **Limites:** [`tools/low-poly/limites.mjs`](../../../tools/low-poly/limites.mjs) · **Conferência visual:** [`tools/low-poly/conferencia.mjs`](../../../tools/low-poly/conferencia.mjs)
- **Resumo para o dono (8 linhas, sem jargão, sem "faltam"):** [`docs/gauntlet/a5/resumo-dono.md`](./resumo-dono.md)
- **Folhas da Rodada 5:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r5/`
  - 9 peças lado a lado a 12° (cor + argila cinza): `folha-9-pecas-12graus-r5.png`
  - Encaixes ampliados de 8 lados (cor + cinza) das 4 boas: `encaixes-8lados-boa-01.png`, `encaixes-8lados-boa-02.png`, `encaixes-8lados-boa-03.png`, `encaixes-8lados-boa-04.png`
  - Folhas de conferência visual das **5 peças reais**: `conferencia-real-arvore/`, `conferencia-real-colmeia/`, `conferencia-real-pedra/`, `conferencia-real-abrigo/`, `conferencia-real-passaporte/` (cada pasta com `folha-conferencia.png`, `vista-celular-390px.png`, `vista-vitrine-{cor,id}.png`, `conferencia-visual.md` e todas as vistas)
- **Integridade das 5 peças reais:** 0 arquivos alterados em `src/`; hashes SHA-256 de geometria e materiais 100% idênticos; juntas 32/32 PASS na porta 4422; R6 mantido em `0,50% H` em todas as 5 famílias.

---

## 1. Entregas da Rodada 5 (1 commit por item, teste primeiro)

1. **Amostras sem interpenetração e com chanfro seletivo (`60–75%` da área, sem ar de plástico):**
   - Novos helpers de papel dobrado em [`tools/low-poly/test/conjunto-congelado/_base.mjs`](../../../tools/low-poly/test/conjunto-congelado/_base.mjs): `criarCaixaSeca`, `criarPrismaChanfroTopo`, `criarPrismaChanfroFrente`, `criarTamborSeco`, `criarTamborChanfroTopo` e `criarEscoraCortada` (mesma linguagem construtiva de `abrigo.ts` e `colmeia.ts`).
   - **Caminhão (`boa-01`):** `560` tris, `69,4%` área chanfrada (`30,2%` quinas, `36` faixas), penetração máxima `0,10% H`; estribos laterais entre-eixos (`x = 0,024..0,102`) com folga limpa de `1,3% H` frente às rodas dianteiras (`x >= 0,115`), chassi estreito entre rodas, eixos internos e calotas externas sem atravessar os pneus.
   - **Placa "MEL" (`boa-02`):** `204` tris, `71,2%` área chanfrada (`15,8%` quinas, `12` faixas), penetração máxima `0,10% H`; chanfro seletivo só no contorno frontal da tábua e topos dos postes; sapatas e travessa traseira secas assentadas rente (`0,10% H`).
   - **Cerca (`boa-03`):** `172` tris, `68,4%` área chanfrada (`15,4%` quinas, `20` faixas), penetração máxima `0,10% H`; escoras cortadas em meia-esquadria apoiadas planas nos calços e encostadas na face vertical dos mourões abaixo da travessa inferior.
   - **Silo (`boa-04`):** `492` tris, `62,7%` área chanfrada (`23,7%` quinas, `44` faixas), penetração máxima `0,24% H`; corpo decagonal em 3 anéis empilhados alternados por 2 cintas secas, casinha sobre plinto em `y = 0` encostada na face plana `+X` (`lz = 0,060 < 0,0643`) sem invadir cilindro nem base, e moldura fina seca (zero tijolinhos estufados) emoldurando a fresta recuada.
   - **Teste de interpenetração e conectividade ([`quatro-boas-r5.test.mjs`](../../../tools/low-poly/test/quatro-boas-r5.test.mjs)):** prova SAT exata (`<= 0,30% H`) + conectividade ao chão (`<= 0,30% H`) + chanfro seletivo `60–75%`, com controle negativo reproduzindo a roda no estribo (`2,6% H`) e casinha no silo (`2,0% H`) da R4 reprovando.
2. **Folha de conferência corrigida ([`conferencia.mjs`](../../../tools/low-poly/conferencia.mjs) + [`conferencia-r5.test.mjs`](../../../tools/low-poly/test/conferencia-r5.test.mjs)):**
   - **Pedestal flutuante (Painel 5):** para peças com `apoio: 'flutuante'`, o pedestal fica em `min(0, minY - 8% H)` com sombra projetada no tampo; `0` pixels do Passaporte são ocluídos pelo pedestal.
   - **Modo ID (`CORES_ID_VITRINE`):** usa as cores oficiais da Vitrine (`#204080` miniMundo, `#00AA66` objeto-símbolo, `#404040` base, `#000000` fundo), com desvio automático para `#FF00FF` quando alguma cor dominante (`>= 5%` área) fica a `ΔE < 0,18` (como no Ipê). Nunca usa o amarelo `[230, 184, 0]`.
   - **Vista `390 px` real 1:1:** `vista-celular-390px.png` (`390×310 px`, `H ≈ 310 px`, sem pós) é embutida **1:1 byte a byte** no Painel 4 da `folha-conferencia.png` (zero `.resize()`, zero `nearest`); Painel 5 ID renderizado nativamente em `292×260`.
   - Folhas completas geradas, abertas e conferidas para todas as **5 peças reais** em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r5/`.
3. **Guia atualizado e paridade estendida ([`docs/guia-low-poly.md`](../../guia-low-poly.md) + [`guia-paridade.test.mjs`](../../../tools/low-poly/test/guia-paridade.test.mjs) + [`guia-exemplos-r5.test.mjs`](../../../tools/low-poly/test/guia-exemplos-r5.test.mjs)):**
   - `"9 perguntas"` corrigido para `10 perguntas` em todo o guia (0 ocorrências remanescentes).
   - Seção prática explicando **peça fina sem chanfro** (aletas/grades `< 1,6% H` em caixas secas dentro de R6) e **objeto misto rígido + lona** (escolha de `tipo` conforme superfície dominante), acompanhada de 2 exemplos executáveis que passam no gate (`exemplo-grade-fina-sem-chanfro` e `exemplo-poste-com-lona`).
   - Paridade estendida para `tamanhos.alvoPorcentagem`, `percentilReferencia`, `limiarGFracaoRef`, `limiarMFracaoRef`, `chanfro.anguloMinGraus/MaxGraus`, `acentoMaxFracaoArea` e `paredeCaiadaMaxFracaoArea`, com 8 mutações provando reprovação.
4. **Brechas honestas do gate fechadas + sabotagens nomeadas ([`gate.mjs`](../../../tools/low-poly/gate.mjs), [`geometria.mjs`](../../../tools/low-poly/geometria.mjs), [`paleta.mjs`](../../../tools/low-poly/paleta.mjs), [`limites.mjs`](../../../tools/low-poly/limites.mjs), [`brechas-r5.test.mjs`](../../../tools/low-poly/test/brechas-r5.test.mjs)):**
   - **Têxtil:** exige malha fechada (`fechada: true` e `0` bordas abertas) e exclui arestas incidentes a faixas retangulares de chanfro rígido (`facetasChanfroCandidatas` com `>= 4` vértices), barrando caixas chanfradas (`0,60% H` e `1,40% H`) e folhas abertas.
   - **Apoio no chão (`apoio-chao`):** além do `minY` global, verifica desconexão sem suporte em XZ e partes de apoio pendentes (mínimo local estrito em Y acima de `+0,50% H` sem suporte embaixo), barrando `erro-n-06` (cerca com 1 mourão em `y = 0` e 2 mourões + sapata a `+5% H`).
   - **Paleta:** trava `acento ≤ 25%` da peça (e nunca acima da família dominante; Ipê `3,6%`, Passaporte `17,8%`), trava `parede-caiada ≤ 60%` (Casa do Mel `19,1%`), e impede paleta local parcial (`escopo: 'peca'` com `< 5` famílias) de burlar `paleta-contagem`.
   - **Sabotagens nomeadas na Lista (Seção 6 + `PERGUNTAS_CONFERENCIA`):** paleta local forjada de 5 famílias renomeando cor errada para `"mel-madeira"` e cor intrusa `≤ 2%` nomeadas em **Q5**; auto-declaração abusiva de `apoio: 'flutuante'` sem justificativa (`+35% H`) nomeada em **Q2**.
5. **Resumo para o dono ([`resumo-dono.md`](./resumo-dono.md)):** 8 linhas exatas, zero jargão, sem `"faltam"`, descrevendo o que está pronto no fim da R5.

---

## 2. Conjunto congelado na Rodada 5 (9 BOAS + 15 RUINS + 7 históricas)

| Peça | Origem | Família / Tipo | Tris (LOD) | `minY` (% H) | Chanfro (`quinas / área`) | Max penetração | Resultado |
|---|---|---|---:|---:|---|---:|---|
| **Ipê-amarelo** (`arvore.ts`) | Real TraceFarm | `organico` / `arvore` | `340` | `0,00%` | n/a | n/a | **PASS** |
| **Colmeia** (`colmeia.ts`) | Real TraceFarm | `estrutura` / `colmeia` | `256` | `0,00%` | `19,1% / 67,5%` | n/a | **PASS** |
| **Pedra R5** (`pedra.ts`) | Real TraceFarm | `organico` / `pedra-g` | `34` | `-0,30%` | n/a | n/a | **PASS** |
| **Casa do Mel** (`abrigo.ts`) | Real TraceFarm | `estrutura` / `construcao-pequena` | `392` | `0,00%` | `29,0% / 71,8%` | n/a | **PASS** |
| **Passaporte** (`passaporte.ts`) | Real TraceFarm | `objeto-simbolo` | `5.260` (`1.192`) | `-17,00%` *(decl.)* | `35,9% / 63,1%` | n/a | **PASS** |
| **Caminhão simples** (`boa-01`) | Fase 4 R5 | `maquina-veiculo` / `veiculo` | `560` | `0,00%` | `30,2% / 69,4%` | `0,10% H` | **PASS** |
| **Placa "MEL"** (`boa-02`) | Fase 4 R5 | `placa` / `placa` | `204` | `0,00%` | `15,8% / 71,2%` | `0,10% H` | **PASS** |
| **Cerca de madeira** (`boa-03`) | Fase 4 R5 | `estrutura` / `cerca` | `172` | `0,00%` | `15,4% / 68,4%` | `0,10% H` | **PASS** |
| **Silo rural** (`boa-04`) | Fase 4 R5 | `estrutura` / `silo` | `492` | `0,00%` | `23,7% / 62,7%` | `0,24% H` | **PASS** |

- **15/15 `RUINS_HONESTOS`:** FAIL nas regras esperadas.
- **7/7 revisões históricas (`5351062`, `f5d1e51`, `d2accf6`):** FAIL pelas mesmas regras.
- **R6:** `0,50% H` em todas as 5 famílias sem afrouxamento.
