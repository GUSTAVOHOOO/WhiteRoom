# Crítica Independente A5 — Rodada 4 (`GUSTAVOHOOO/galeria-a5-guia` · `03ab346`)

**Veredito: `FAIL` — Nota `8,0 / 10`** *(PASS exige `>= 8,5`; R3 `5ae4b48` teve `7,9`; base A4 `188bea5` teve `8,8`)*.

**Resumo executivo:** A rodada 4 entregou os principais mecanismos pedidos na R3: restaurou R6 para **`0,50% H`** nas 5 famílias, zerou as difs das **5 peças reais** contra `94b0d31` (`0 px` em 1440×900 a 12°), consertou `boa-02` e `boa-03`, automatizou a folha de 10 perguntas (`conferencia.mjs`), implementou `apoio-chao`, `familias-cor`, `dobraTextil` e a suíte de paridade guia × código (`112/112` testes + `32/32` juntas passando com `astro check` e `astro build`). Entretanto, ainda reprova por 3 falhas concretas:
1. **Duas das quatro "boas" congeladas (`boa-01` e `boa-04`) ainda têm interpenetrações físicas e todas as 4 sofrem de "cara de plástico"** pelo chanfro aplicado em **`100,0%`** da área das cascas (`63,1%–71,8%` nas reais fabricadas).
2. **`conferencia.mjs` falha na Vitrine de peça flutuante (`Passaporte` enterrado no pedestal no `Painel 5`), usa cor falsa `[230, 184, 0]` no modo `id`, achata `390 px` para `312 px` com `nearest` na folha**, e `docs/guia-low-poly.md` ainda diz `"9 perguntas"` na linha 136 além de omitir a regra prática para aletas finas (`< 1,6% H`) e peças mistas (`estrutura + textil`).
3. **Brechas reais em `textil`, `familiasCor`, `apoio-chao` e cobertura de paridade** permitem que um construtor apressado passe caixas chanfradas rígidas como `textil` (`PASS []` com chanfro `0,60%` ou `1,40% H`), passe `acento`/`parede-caiada`/`escopo: 'peca'` sem ser barrado e deixe um poste tocando `y=0` com o resto flutuando `+5% H`.

Prancha principal das 9 peças lado a lado a 12° (Vitrine oficial, cor + argila cinza):
- `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/folha-9-pecas-12graus-critico.png`
- Escala real comparada: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/folha-9-pecas-escala-12graus.png`
- Close-ups ampliados dos encaixes das 4 boas: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/folha-closeups-4boas.png`

---

## 1. As 3 falhas da R3, inspeção ampliada das 4 boas e comparação lado a lado com as 5 reais

### 1.1 Estado das 3 falhas da Rodada 3
1. **Falha 1 (R3) — Lista de 10 perguntas e automação / `apoio-chao` / `familias-cor`:**
   - **Consertada em código e estrutura, com ressalvas no `Painel 5` e linha 136:** `tools/low-poly/conferencia.mjs:12-113` define `PERGUNTAS_CONFERENCIA` (10 perguntas auto-contidas com exemplos de SIM e NÃO) e `gerarPacoteConferencia` (`501-807`), acionado por `tools/low-poly/gate.mjs:889-893`; `docs/guia-low-poly.md:113-130` traz as 10 perguntas; `tools/low-poly/gate.mjs:344-402` implementa `apoio-chao` (`caixaMundo.min[1] / alturaH` em `[-0,005, +0,005]`, com `flutuante` restrito a `objeto-simbolo`); `tools/low-poly/paleta.mjs:801-876` implementa `familias-cor`.
   - **Sobra de texto defasado:** `docs/guia-low-poly.md:136` ainda afirma: *"3. **Conferência visual do crítico:** checar as **9 perguntas** da seção 6 nas capturas oficiais (cor, cinza, silhueta, quarto e celular)."*
2. **Falha 2 (R3) — Helpers pinçados em `_base.mjs`, 3 "boas" quebradas e R6 frouxo:**
   - **Parcialmente consertada:** `_base.mjs:27-37` (`criarPrismaChanfrado` lança erro se `chanfro > Math.min(hx, hy, hz) - 0.0025`) e `_base.mjs:131-138` (`criarTamborChanfrado` trava contra pinçamento); `R6` voltou para `0,50% H` 2D / `0,28% H` sqrtA3 / `0,10% H` larg3D nas 5 famílias (`limites.mjs:46-111`).
   - `boa-02-placa-com-texto.mjs:36-46, 67-138` consertada (sapatas no chão, letras extrudadas na frente da tábua sem Z-fighting nem flutuação, visível em cor e cinza em `folha-closeups-4boas.png` quadros 4–6).
   - `boa-03-cerca-de-madeira.mjs:41-67` consertada (travessas interrompidas no mourão central sem cruzamento, escoras assentam nos calços de pedra em `y=0` — `folha-closeups-4boas.png` quadros 7–8).
   - `boa-01-caminhao-simples.mjs` e `boa-04-silo-graos.mjs` **ainda têm defeitos geométricos** detalhados abaixo.
3. **Falha 3 (R3) — Peça têxtil e teste de paridade guia × código:**
   - **Consertada com brecha no filtro têxtil:** `avaliarDobraTextil` (`tools/low-poly/gate.mjs:38-90`) + `dobraTextil` (`tools/low-poly/limites.mjs:164-176`) entraram no gate, e `tools/low-poly/test/guia-paridade.test.mjs:75-309` valida linha a linha o guia contra `limites.mjs` com 6 mutações (brechas no item 5).

### 1.2 Inspeção em tamanho cheio, perto, 8 lados e encaixes das 4 boas (`folha-closeups-4boas.png`)
- **`boa-01-caminhao-simples.mjs` (`1164 tris`, `PASS`):** **Defeito real de interpenetração (`2,6% H`).** Em `boa-01-caminhao-simples.mjs:45`, o estribo marrom ocupa `x = [0,048, 0,136]`, `y = [0,040, 0,060]`, `z = [-0,078, +0,078]`; nas linhas `78-85`, as rodas dianteiras (`raioRoda = 0,040`, centro em `[0,150, 0,036955, ±0,068]`) ocupam `x = [0,110, 0,190]`, `y = [0, 0,0739]`, `z = [±0,054, ±0,082]`. A roda dianteira atravessa `2,6% H` dentro do estribo marrom dos dois lados (`folha-closeups-4boas.png`, quadros 1–2; e `folha-9-pecas-12graus-critico.png`, peça 6 na linha cinza). Além disso, o vidro frontal da cabine é um bloco escuro inteiro encaixotado entre pilares chanfrados e o conjunto parece uma composição de caixinhas/rodinhas chanfradas (`282 faixas`, `100,0%` área chanfrada). Não pisca nem flutua, mas **atravessa** no encaixe roda/estribo.
- **`boa-02-placa-com-texto.mjs` (`372 tris`, `PASS`):** Encaixe limpo. Sapatas de pedra apoiam em `y=0`, postes de madeira sobem por trás da tábua e letras `"MEL"` extrudadas `0,0095 H` projetam à frente em `z=0,03495` sem flutuar nem Z-fighting (`folha-closeups-4boas.png`, quadros 4–6). Em cinza lida perfeitamente. Ponto estético menor: placa e letras totalmente chanfradas/retas ficam rígidas comparadas ao relevo sutil da capa do `Passaporte`.
- **`boa-03-cerca-de-madeira.mjs` (`484 tris`, `PASS`):** Encaixe limpo após o conserto da R3. Três mourões sentam no chão (`y=0`), travessas terminam dentro do mourão central sem se cruzar e escoras diagonais apoiam firme dentro dos calços de pedra (`folha-closeups-4boas.png`, quadros 7–8). Sem flutuação, sem travessia, sem piscar. Visual levemente "fofo/almofadado" pelo chanfro 100% em vigas e calços.
- **`boa-04-silo-graos.mjs` (`764 tris`, `PASS`):** **Ainda há invasão de malhas + blocos estufados.** `boa-04-silo-graos.mjs:50-87` construiu telhado cônico correto (`criarConeComBeiralChanfrado`) e bica com fundo `#141518` recuado (`gFresta`, `x=0,139..0,159`). Porém: (a) a casa de descarga (`gCasa`, `x=0,092..0,158`) e seu telhado (`gTelhadoCasa`, `x=0,085..0,171`) invadem o cilindro decagonal do silo (`+X` em `x=0,0989`) e a base de pedra (`x=0,1122`), visível na junta lateral e na argila cinza (`folha-closeups-4boas.png`, quadros 9–10; e `folha-9-pecas-12graus-critico.png`, peça 9); (b) os 4 elementos da moldura frontal (`gVerga`/`gBica`/`gOmbreira`, espessura `0,020–0,028`, chanfro `0,0054`) parecem **4 tijolinhos estufados** colados na frente da caixa (`folha-closeups-4boas.png`, quadros 9 e 12).

### 1.3 Lado a lado com as 5 reais a 12° (`folha-9-pecas-12graus-critico.png`): mesma mão?
**Não.** A comparação lado a lado a 12° (especialmente na linha inferior de **argila cinza**) revela que as 4 boas não parecem da mesma mão das 5 peças reais:
- Nas **3 peças reais fabricadas** (`Colmeia` `67,5%`, `Casa do Mel` `71,8%`, `Passaporte` `63,1%` de área com chanfro; `16–30 faixas`), o autor aplica chanfro fino (`0,49%–0,54% H`) **seletivamente** nas bordas principais de silhueta e deixa pés, telhado baixo, janela, lombada e encontros internos com **quinas vivas** ("papel dobrado nítido").
- Nas **4 boas congeladas** (`boa-01` `100,0%` / `282 faixas`, `boa-02` `100,0%` / `72 faixas`, `boa-03` `100,0%` / `132 faixas`, `boa-04` `100,0%` / `181 faixas`), **cada prisma e cada cilindro menor recebeu chanfro em `100,0%` da área das cascas**. Na argila cinza, toda junta entre travessa e mourão, cada pneu, estribo, pilar de cabine, calço de pedra e tijolinho de moldura brilha nas bordas arredondadas, dando aspecto de **plástico injetado / brinquedo encaixável**, bem distante da sobriedade de papel vincado de `Colmeia` e `Casa do Mel`.

---

## 2. Afrouxou vs v0 (`188bea5`)? R6, ruins e revisões históricas

### 2.1 Limite R6 nas 5 famílias (`LIMITES.familias`)
Verificado diretamente em `tools/low-poly/limites.mjs:46-111`: **todas as 5 famílias estão em `0,50% H` exatamente como no v0:**
- `organico`, `estrutura`, `maquina-veiculo`, `placa`, `objeto-simbolo`: `detalheMinimo2DFracaoH = 0,005` (`0,50% H`), `detalheMinimoRaizArea3DFracaoH = 0,0028` (`0,28% H`), `detalheMinimoLargura3DFracaoH = 0,001` (`0,10% H`).
- Exceção estreita restrita à sub-malha nomeada em `malhaTipografica` com material `'texto-vetorial'`: `placa` (`sqrtA3 >= 0,12% H`, `larg3D >= 0,06% H`) e `objeto-simbolo` (`sqrtA3 >= 0,08% H`, `larg3D >= 0,036% H`).

Medições reais verificadas nas 9 peças (`collect-metrics.mjs`):
- `real/arvore`: `fac2D=1,06%`, `sqrtA3=0,94%`, `larg3D=0,47%` (lim `0,50%`) -> `PASS`
- `real/colmeia`: `fac2D=0,50%`, `sqrtA3=0,30%`, `larg3D=0,22%` (lim `0,50%`) -> `PASS`
- `real/pedra`: `fac2D=1,51%`, `sqrtA3=0,96%`, `larg3D=0,53%` (lim `0,50%`) -> `PASS`
- `real/abrigo`: `fac2D=0,60%`, `sqrtA3=0,57%`, `larg3D=0,16%` (lim `0,50%`) -> `PASS`
- `real/passaporte`: `fac2D=0,10%`, `sqrtA3=0,44%`, `larg3D=0,16%` (lim tipográfico `0,08%`) -> `PASS`
- `boa-01..04`: `fac2D` em `0,51%–0,53%`, `sqrtA3` em `0,48%–0,52%`, `larg3D` em `0,64%–0,69%` -> `PASS`

### 2.2 Lista completa do que o v0 (`188bea5`) reprovava e o v1 (`03ab346`) hoje aceita
Verificado diretamente executando o gate `188bea5` lado a lado com `03ab346`:

| Caso testado | No v0 (`188bea5`) | No v1 (`03ab346`) | Veredito crítico |
| :--- | :--- | :--- | :--- |
| **`colmeia` de 141–280 tris** (`colmeia-inchada-264tris`, 6 caixas) | **FAIL** (`> 140 tris`) | **PASS** (família `estrutura` aceita até `280 tris` em `colmeia`) | **Justificável com cautela:** permite colmeia mais elaborada com alças, mas dobra o teto do v0. |
| **`maquina` de 301–600 tris / `veiculo` até 1.200 tris** (`maquina-inchada-440tris`) | **FAIL** (`> 300 tris`) | **PASS** (`maquina <= 600 tris`; `veiculo <= 1200 tris`) | **Afrouxamento funcional:** `maquina` dobrou de `300` para `600` (deixa uma caixa inchada de 10 blocos passar no v1; `veiculo` com `1200` faz sentido para caminhão/trator com rodas chanfradas). |
| **`pedra-p` 20–29 tris** (`pedra-p-22tris`) | **FAIL** em `triangulos-e-desenho` (`< 30 tris`) | **PASS** em `triangulos-e-desenho` (`20–80 tris`) | **Aceitável:** pedrinhas P lapidadas de 20–28 tris ficam leves e coerentes. |
| **`organico-esculpido` (`arvore`/`tronco`/`copa`) até 20% em 3°–12°** | **FAIL** (`> 5%` em `3°–12°`) | **PASS** (até `20%` em `3°–12°`) | **Justo** (necessário para o Ipê real sem false-positive; travado pela exigência de `>= 24 facetas`, assimetria na Lista Q3). |
| **`placa` e `objeto-simbolo` + `texto-vetorial` (`5–8%` / `5–6%` em 3–12° e até `2500`/`6000 tris` + LOD)** | **FAIL** (sem tipo `placa`; `> 1200 tris` sem LOD ou R6 `< 0,50%`) | **PASS** (exige `criarPecaSimplificada` `<= 1200 tris` + `malhaTipografica`) | **Correto:** necessário para texto vetorial legível como `Passaporte` e `Placa MEL`. |
| **`parede-caiada` (`L` em `0,92–0,955`) em `construcao-pequena`/`galpao`** | **FAIL** (`L > 0,94`) | **PASS** (só com `parede-caiada` declarada em `construcao-pequena`/`galpao`) | **Correto:** necessário para a `Casa do Mel` real. |
| **O que o v1 ENDURECEU (passava no v0 e reprova no v1):** | Sem `chanfro-fabricado`, `apoio-chao`, `familias-cor`, `material-e-codigo`, `lod-simplificada`, teto de `fresta`/`tela`/`nucleo-luz` | **FAIL** em todos esses (`ruim-03`, `04`, `08a`, `08b`, `erro-06`, `erro-01b` todos `PASS` no v0 e `FAIL` no v1) | **Ganho líquido claro de rigor técnico.** |

### 2.3 Os 13+ ruins (`pecas-teste` + `RUINS_HONESTOS`) e revisões `5351062`, `f5d1e51`, `d2accf6`
- **11 fixtures em `tools/low-poly/pecas-teste/`:** `11/11 FAIL` no v0 e `11/11 FAIL` no v1 pela regra exata esperada (`angulos`, `variacao-cor-face`, `luminosidade`, `determinismo`, `topologia-fechamento`, `triangulos-e-desenho`, `material-e-codigo`, `sombreamento-natureza`, `tamanhos-facetas`).
- **15 `RUINS_HONESTOS` (`conjunto-congelado/ruins-honestos.mjs`):** **`15/15 FAIL` no v1** na `regraEsperada` (com ressalva técnica de fixture: várias entradas `ruim-01..09` deixam caixas centradas em `y=0` ou omitem `familiasCor`, acumulando `apoio-chao` e `familias-cor` junto com a regra-alvo; e `ruim-07a-lod-faltando` reprova hoje em `triangulos-e-desenho` pela trava de LOD em vez de `silhueta-e-detalhe` do v0 — razão certa em ambos os casos).
- **Revisões históricas:**
  - **`5351062`:** `pedra` reprova em `angulos (mediana 58,0°)` + `familias-cor`; as outras 4 em `ficha-contrato`.
  - **`f5d1e51`:** todas as 5 reprovam em geometria/material reais: `arvore` (`angulos`), `colmeia` (`variacao-cor-face` + `silhueta-e-detalhe 0,32% H`), `pedra` (`angulos 58,0°`), `abrigo` (`luminosidade L=0,967` + `variacao-cor-face`), `passaporte` (`triangulos 6780` + `silhueta 0,03% H`).
  - **`d2accf6`:** `arvore`, `colmeia`, `abrigo` (`9,6%` emissive `> 5%` + `L=0,967`) e `passaporte` (`0,07% H < 0,08%`, sem LOD) reprovam pelas razões geométricas/materiais exatas; **`d2accf6/pedra` reprova apenas por `familias-cor (ficha.familiasCor ausente)`**, pois a Pedra da R4 já atendia o v0.

---

## 3. Teste independente em pasta temporária: 4 boas novas + grade fina + 8 erros inéditos

Arquivos criados na pasta temporária `node_modules/.cache/crit-tmp/item3/` *(removida do workspace ao final, com capturas salvas em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/item3/`)* — prancha resumo: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/item3/folha-item3-r4-critico.png`.

### 3.1 Saldo das 4 boas novas (+ teste extra de grade fina do trator) — **4/4 boas `PASS`**
| Peça nova | Tris | Veredito | Detalhes e achados |
| :--- | :---: | :---: | :--- |
| **`boa-n-01-trator`** | `1092` | **`PASS`** | Chassi estreito + rodas traseiras/dianteiras em `y=0` sem cruzar + escape octogonal + grade frontal `1,8% H` chanfrada (`256 faixas`, `100%` área, med `0,54% H`). |
| **`boa-n-01a-trator-grade-fina`** *(aletas `0,9% H` sem chanfro)* | `920` | **`PASS`** | 4 aletas de `1,0% × 0,9% H` (`< 1,6% H` mínimo chanfrável) **passam** se deixadas sem chanfro dentro da malha principal (`232 faixas`, `100%` das cascas `>= 4%`). |
| **`boa-n-02-saco-graos-solto`** (`tipo: 'textil'`) | `92` | **`PASS`** | Antíprisma assimétrico 8 lados (`64,3%` dobras `15–65°`, `16,7%` quinas `70–115°`, med `42,25°`, razão `53,99×`). *(Nota: tentar pintar 2 cores numa costura com triângulos quase coplanares `< 3°` falhou `variacao-cor-face` por "divisão coplanar" até manter cor única.)* |
| **`boa-n-03-poste-com-lona`** (`tipo: 'textil'`) | `184` | **`PASS`** | Sapata em `y=0` + poste e braço chanfrados + lona drapeada fechada (`78,0%` dobras, `15,0%` quinas, med `45°`, razão `279,47×`). **Quando declarado como `tipo: 'estrutura'`, REPROVA** em `triangulos-e-desenho` (`184 < 200` tris) e `chanfro-fabricado` (`45,7% < 50%` da área porque a lona domina a superfície). |
| **`boa-n-04-galpao-aberto`** | `616` | **`PASS`** | Laje em `y=0`, 4 pilares, paredes em L `#F2EEE4` (`parede-caiada`), bancada e caixote internos e telhado 2 águas (`168 faixas`, med `0,58% H`). |

**Resposta direta — Grade ou peça fina honesta de trator passa? O guia explica como fazê-la?**
- **Sim, passa no gate** (`boa-n-01a-trator-grade-fina`: `PASS`, `920 tris`, visual limpo em `folha-item3-r4-critico.png`) **desde que**: (1) todas as facetas da grade fiquem `>= 0,50% H` 2D / `>= 0,28% H` sqrtA3 / `>= 0,10% H` larg3D; (2) as aletas **não** usem chanfro (pois `_base.mjs:27-37` bloqueia chanfro `0,50–0,80% H` abaixo de `~1,6% H` de espessura); e (3) fiquem mescladas na mesma malha principal (`< 4%` da área para não formar casca principal sem chanfro — se o construtor puser numa `Mesh` separada com `>= 4%` ou tentar chanfrar, reprova ou trava no helper).
- **Não, `docs/guia-low-poly.md` NÃO explica isso com clareza:** não informa o piso prático de **`~1,6% H`** para conseguir chanfrar uma barra, não ensina essa solução para aletas/grades entre `0,5% e 1,5% H` e não diz como declarar peça mista rígida + lona/tecido (`poste com lona`).

### 3.2 Saldo dos 8 erros honestos inéditos — **8/8 pegos (5 pelo gate + 3 pela Lista)** *(meta `>= 7/8` cumprida)*
| ID do erro | Descrição do erro honesto | Capturado por | Detalhe observado |
| :--- | :--- | :---: | :--- |
| **`erro-n-01`** | Cerca com entalhe `#141518` declarando `fresta` (proibido em `cerca`) | **Gate** | `luminosidade` + `variacao-cor-face` + `silhueta-e-detalhe` (`0,47% H`). |
| **`erro-n-02`** | Máquina com chanfro exagerado `1,4% H` (fora de `0,50–0,80% H`) | **Gate** | `chanfro-fabricado` (`0 faixas` válidas, `0%` área). |
| **`erro-n-03`** | Placa `1408 tris` (> 1.200) sem `criarPecaSimplificada` | **Gate** | `triangulos-e-desenho` (`1408 tris` > `1200` sem LOD). |
| **`erro-n-04`** | Silo declarando `fresta` para cinza médio `#727478` (`L ≈ 0,55 > 0,28`) | **Gate** | `variacao-cor-face` (`ΔL <= 0,0504`) *(obs.: `luminosidade` não bloqueia `#727478` por estar dentro da banda geral `0,28–0,94`!)*. |
| **`erro-n-05`** | Nova paleta com degraus `ΔL ≈ 0,024` e `ΔH ≈ 1°–2,4°` | **Gate** | `paleta-degraus` (4 violações exatas de `ΔL` e `Δmatiz`). |
| **`erro-n-06`** | Cerca onde 1 mourão toca `y=0`, outros 2 e sapata flutuam `+5% H` | **Lista (Q2)** | Gate dá `PASS` (`minY = 0,00% H`); em `folha-item3-r4-critico.png`, os postes e sapata à direita flutuam visivelmente sobre a linha vermelha. |
| **`erro-n-07`** | Placa `"MEL"` válida porém espelhada horizontalmente (`M Ǝ ⅃`) | **Lista (Q4)** | Gate dá `PASS`; Q4 (`vista-frente-cor`/`cinza`) mostra `LEM` invertido à primeira vista. |
| **`erro-n-08`** | Árvore clichê simétrica de 3 cones empilhados (tronco e cones `>= 24` facetas) | **Lista (Q1 e Q3)** | Gate dá `PASS` (`0%` em `3–12°`, med `32,4°`); Q1 (*"pinheiro simétrico de 3 cones empilhados"*) e Q3 (*"copa perfeitamente espelhada"*) pegam pelo exemplo explícito. |

---

## 4. Conferência automática (1 real, 1 boa e 2 ruins) — 10 perguntas SÓ pelas folhas

Pacotes completos gerados em `C:/Users/Windows 11/Documents/WhiteRoom/ideias/a5-r4-critico/item4/`:
- `real-passaporte/folha-conferencia.png` (e `vista-celular-390px.png`, `vista-vitrine-id.png`)
- `boa-03-cerca/folha-conferencia.png`
- `ruim-erro-06-flutuando/folha-conferencia.png`
- `ruim-erro-01b-familia/folha-conferencia.png`

### 4.1 Respostas às 10 perguntas SÓ olhando `folha-conferencia.png`
| # | Pergunta resumida (Painel indicado) | Real: `Passaporte` | Boa: `boa-03 Cerca` | Ruim: `erro-06 Colmeia flutuante` | Ruim: `erro-01b Colmeia azul` |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **Q1** | Silhueta reconhecível (`Painel 1`) | **SIM** | **SIM** | **SIM** (contorno é colmeia) | **SIM** (contorno é colmeia) |
| **Q2** | Apoio `y = 0` e encaixe (`Painéis 2 e 3`) | **PARCIAL/NÃO na folha** *(flutuante declarado, mas `y=0` corta o meio do livro e `Painel 5` afunda o livro no pedestal!)* | **SIM** (3 mourões + 2 calços na linha vermelha) | **NÃO** (pés suspensos acima de `y=0` com sombra separada) | **SIM** (pés firmes em `y=0`) |
| **Q3** | Natureza esculpida (`Painel 3`) | **SIM** *(N/A fabricado)* | **SIM** *(N/A fabricado)* | **SIM** *(N/A fabricado)* | **SIM** *(N/A fabricado)* |
| **Q4** | Texto/marca legível (`Painel 2`) | **SIM** (`"Passaporte de origem"` legível em cor e cinza) | **SIM** *(sem texto)* | **SIM** *(sem texto)* | **SIM** *(sem texto)* |
| **Q5** | Cores coerentes (`Painel 2`) | **SIM** (verde-mata + lombada clara) | **SIM** (madeira + calços de pedra) | **SIM** (madeira + mel) | **NÃO** (colmeia pintada de azul-água) |
| **Q6** | Luz concentrada em fonte real (`Painel 2`) | **SIM** *(marca discreta)* | **SIM** *(sem luz)* | **SIM** *(sem luz)* | **SIM** *(sem luz)* |
| **Q7** | Fendas/aberturas embutidas (`Painel 2`) | **SIM** *(sem fenda)* | **SIM** *(sem fenda)* | **SIM** (alvado embutido) | **SIM** (alvado embutido) |
| **Q8** | Planos limpos sem confete (`Painel 2`) | **SIM** | **SIM** | **SIM** | **SIM** |
| **Q9** | `390 px` + Vitrine cor + `id` (`Painéis 4 e 5`) | **NÃO / QUEBRADO** *(capa borrada em `312 px nearest`, livro afundado no pedestal em `Painel 5`, `id` todo amarelo `[230,184,0]`, acento sem foco visível)* | **PARCIAL** (`Painel 4` OK, `id` amarelo genérico sem paleta real da Vitrine) | **PARCIAL** (flutua visível, mas `id` genérico `[230,184,0]`) | **PARCIAL** (`390 px` OK, `id` genérico `[230,184,0]`) |
| **Q10** | Originalidade + Quarto × Aproximação (`Painel 6`) | **PARCIAL** (`Quarto × Aproximação` casa bem, mas "sem copiar receita de outra Obra" **não sai só desta folha**) | **PARCIAL** (`Quarto × Aproximação` coerente; originalidade comparada não está na folha) | **SIM/PARCIAL** (Quarto e Aproximação coerentes) | **SIM/PARCIAL** (Quarto e Aproximação coerentes) |

### 4.2 Veredito de legibilidade e fidelidade das imagens geradas por `conferencia.mjs`
- **O que funciona bem:** A folha única (`folha-conferencia.png`) traz Painéis 1–6 bem organizados e a coluna da direita com as 10 perguntas e exemplos legíveis. A **linha vermelha do chão (`y = 0`)** torna `erro-06` evidente de imediato no Painel 2 e nos 8 azimutes (Painel 3). `erro-01b` (colmeia azul) e `boa-03` (cerca) permitem responder Q1–Q8 sozinhos.
- **Falhas concretas de imagem/escala na folha:**
  1. **Pedestal da Vitrine engole peça flutuante (`conferencia.mjs:323-327`):** `y0 = 0` fixa o topo do pedestal na origem; em `real/passaporte` (`minY = -0,17 H`), toda a base do Passaporte fica cravada **dentro** do pedestal no `Painel 5` (`vista-vitrine-cor.png` e `vista-vitrine-id.png`), contradizendo a própria descrição de Q2 (*"mostrada suspensa na Vitrine"*).
  2. **Modo `id` não usa as cores reais da Vitrine (`conferencia.mjs:243-244`):** Pinta qualquer peça com `[230, 184, 0]` fixo em vez das cores de identificação reais da Vitrine em `src/scripts/prototipo-a3/paleta.ts:37-44`.
  3. **Vista `390 px` fora de escala e reamostrada com `nearest` (`conferencia.mjs:554-563, 659`):** `bufCel390` renderiza a peça sozinha em `390x355` com `fatorDist = 1,55` em vez de manter a altura oficial `H ≈ 310 px` da Aproximação móvel; depois, ao montar `folha-conferencia.png`, a linha 659 reduz `390 -> 312 px` com `kernel: 'nearest'`, picotando deliberadamente o texto fino de `Passaporte`.
  4. **Q9 ("acento perto do foco") e Q10 ("sem copiar receita de outra Obra")** não são respondíveis apenas pela folha isolada de 1 peça, pois exigem ver o conjunto da Obra/cena.

---

## 5. Brechas declarativas (`familiasCor`, `flutuante`, `textil`) e paridade guia × código

### 5.1 Testes de abuso honesto/apressado (`audit-item5.mjs`)
1. **`familiasCor` (`tools/low-poly/paleta.mjs:472-494, 533, 801-876`):**
   - **80% em `acento` ignorado:** colmeia `80%+` `#FFE100` (`acento`) + `16,44%` `mel-madeira`, declarando só `['mel-madeira']` -> **`PASS`** (`dominante "mel-madeira" (mel-madeira 16,44%)`), pois `paleta.mjs:533` pula `melhor.familia !== 'acento'`.
   - **1,8% não declarado:** detalhe em `agua-nascente` sem declarar na ficha -> **`PASS`** (`agua-nascente 0,9% <= 2%`).
   - **`parede-caiada` / `fresta` / `tela` ignorados:** galpão `97%` `#F2EEE4` (`parede-caiada`) declarando só `['terra-corte']` (`2,97%`) -> **`PASS`** (`dominante "terra-corte" (terra-corte 2,97%)`), porque `paleta.mjs:472-494` exclui exceções antes de somar a área por família.
   - **Paleta local `escopo: 'peca'` renomeada:** peça azul `#7aaabd` batizando a família local de `'mel-madeira'` -> **`PASS`** (`dominante "mel-madeira" (mel-madeira 100%)`), porque o gate valida contra o `export const paleta` do próprio arquivo sem exigir que nomes canônicos (`mel-madeira`, `terra-corte`, etc.) tenham as cores da paleta oficial.
2. **`flutuante` e `apoio-chao` (`tools/low-poly/gate.mjs:344-402`):**
   - **Auto-declaração sem limite funcional em `objeto-simbolo`:** peça declarada `apoio: 'flutuante'`, `minYEsperadoFracaoH: 0,35` em `+35% H` -> **`PASS`** (`minY = 35,00% H (flutuante)`), sem validar se cabe na altura útil da Vitrine nem se justifica flutuação.
   - **Peça multi-apoio com parte flutuando (`erro-n-06`):** cerca com 1 mourão em `y = 0` e os outros 2 mourões + sapata a `+5% H` -> **`PASS`** (`minY = 0,00% H (chao)`), pois `apoio-chao` olha apenas `caixaMundo.min[1]` global. *(Nota: esse último é pego pela Q2 da Lista.)*
3. **`textil` (`tools/low-poly/gate.mjs:38-90, 437` e `limites.mjs:164-176`):**
   - **2 caixas rígidas chanfradas passam como `textil`:** duas caixas de `criarPrismaChanfrado` (`44 + 44 = 88 tris`), tanto com chanfro **`0,60% H`** quanto com chanfro largo **`1,40% H`**, declaradas `tipo: 'textil'` -> **`PASS []`** (`52 facetas, 100,0% dobras 15–65°, 0,0% quinas 70–115°, med=40,13°, razão=235,09×` / `1495,47×`), porque os chanfros a `45°` enchem 100% da banda têxtil `15–65°` e eliminam quinas `70–115°`!
   - **Tecido plano com `fechada: false`:** pula `avaliarDobraTextil` por completo (`gate.mjs:437`) -> **`PASS`** mesmo sem nenhuma dobra.

### 5.2 Paridade guia × código (`verificarParidadeGuiaCodigo`) — 3 mutações testadas em cópia
| Mutação em cópia de `LIMITES` | Resultado | Diagnóstico da mensagem |
| :--- | :---: | :--- |
| **`MutA`:** `LIMITES.familias.estrutura.detalheMinimo2DFracaoH` `0,005 -> 0,0036` | **Reprovou** (`true`) | `Família "estrutura" R6 divergente: guia="≥ 0,50% H ..." vs código="≥ 0,36% H ..."` |
| **`MutB`:** `LIMITES.dobraTextil.razaoMaiorMenorMin` `2,5 -> 2,0` | **Reprovou** (`true`) | `Paridade falhou em [R3 dobraTextil razão]: esperado "razão ≥ 2,0×"` |
| **`MutC`:** `LIMITES.chanfro.minFracaoAreaCascasComChanfro` `0,50 -> 0,40` | **Reprovou** (`true`) | `Paridade falhou em [R3 chanfro área cascas]: esperado "≥ 40% da área das cascas principais (≥ 4% da peça)"` |
| *(Extras bônus)* `Extra3` (`fendaEscuraMaxDeltaL`), `Extra4` (`silhueta` R6 2D), `Extra5` (`luminosidadeMax`) | **Reprovaram** (`true`) | Detectadas com exatidão. |
| *(Lacunas de paridade)* **`Extra1`:** `tamanhos.alvoPorcentagem` (`60/30/10 -> 50/35/15`); **`Extra2`:** `chanfro.anguloMinGraus` (`30 -> 20`) | **NÃO reprovaram** (`false`) | `guia-paridade.test.mjs` ainda não cobre esses dois campos numéricos de `LIMITES`. |

---

## 6. Integridade das 5 peças reais, captura a 12°, testes, juntas e build

| Verificação | Resultado observado após inspeção | Escopo |
| :--- | :---: | :--- |
| **Hash SHA-256 de geometria (`position`, `color`, `normal`, `index`) e material contra `94b0d31`** | **`6/6` idênticos (`100%`)** | `arvore`, `colmeia`, `pedra`, `abrigo`, `passaporte`, `passaporte-LOD`. *(Contra `188bea5`: `5/6` — `abrigo` `47093696e9a1` vs `13e6eb1b4220` pela correção da R1 `4bc4138`, já incorporada em `94b0d31`.)* |
| **Captura live WebGL `1440×900` a `12°` (`03ab346` vs `94b0d31`)** | **`0 px` de diferença** | `aproximacao v0: 0 px`, `aproximacao cinza: 0 px`, `perto v0: 0 px`, `perto cinza: 0 px`. `cinco-cor.png` e `cinco-cinza.png` (`1900×574`) = `0 px` (`t=0`). *(As `ref-*.png` estáticas em `94b0d31` têm `48–264 px` a `t=0,05` porque foram geradas antes de `4bc4138`.)* |
| **Testes unitários (`node --test tools/low-poly/test/*.test.mjs`)** | **`112/112 PASS`** (`0 fail`, `0 skipped`) | Execução completa (inclui paridade, R3, R4 boas, apoio-chão, famílias-cor, têxtil, conferência, congelado). |
| **Juntas, `astro check` e `astro build`** | **`PASS (32/32) · 4.23 MB`** | Executado na porta `4422` com saída temporária: `astro check: PASS (exit 0)`, `astro build: PASS (exit 0)`, `0` erros/avisos de console. |
| **Worktree limpa (`git status --short`)** | **Limpa (vazia)** | Nenhum arquivo versionado modificado ou deixado sujo. |

---

## 7. Resumo para o dono (`docs/gauntlet/a5/resumo-dono.md`) — avaliação e reescrita

O texto atual em `docs/gauntlet/a5/resumo-dono.md` (8 linhas) é simples e sem jargão técnico, mas **peca pela fidelidade em dois pontos**:
1. Linha 6 afirma que *"As 4 peças novas de exemplo (caminhão, placa 'MEL', cerca e silo) foram refeitas e conferidas de perto e dos 8 lados"* — na prática, o caminhão ainda cruza a roda no estribo e o silo ainda tem a casa penetrando o cilindro e tijolos estufados, além de todas terem chanfro 100% com ar plástico diferente das 5 originais.
2. Afirma que tudo *"passa no conferidor sem exceções folgadas"*, omitindo que `textil` ainda deixa passar blocos chanfrados e a conferência de Vitrine ainda enterra o Passaporte flutuante no pedestal.

### Reescrita proposta (8 linhas exatas no total, fiel à Rodada 4):
```markdown
# Guia de estilo low-poly — Resumo para o dono
As 5 peças da TraceFarm não mudaram em forma, cor ou luz (só ganharam cadastro); o detalhe mínimo voltou a 0,50% H em tudo e entraram regras para sacos e lonas dobrados.
O conferidor barra erro técnico comum e deixa beleza, leitura de texto e partes soltas numa folha única com 10 perguntas de SIM ou NÃO.
No teste independente (4 peças boas e 8 erros inéditos), todas as 4 boas passaram e os 8 erros foram pegos (5 no código e 3 na lista).
Ainda faltam 3 ajustes: tirar a roda do caminhão no estribo, a casinha dentro do silo e o ar de plástico nas 4 amostras.
Faltam também acertar o Passaporte e o celular 390 px na folha automática, e fechar brechas em tecido e cores.
No guia, faltam explicar peça fina sem chanfro e objeto com lona, além de atualizar "9 perguntas" para "10".
Você quer fazer esses ajustes e refazer a prova visual das 4 amostras antes de liberar a Fase 4?
```
