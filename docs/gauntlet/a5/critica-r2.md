# Crítica A5 — Rodada 2 (`GUSTAVOHOOO/galeria-a5-guia` @ `94b0d31`)

**Veredito:** `FAIL` — **Nota: 7,4 / 10** *(PASS exige ≥ 8,5; as 3 brechas pontuais da R1 foram atacadas e o Passaporte/Vitrine segue 100% fiel, mas o validador v1 ainda deixa passar 13 de 17 novas peças falsas, tem conflito interno entre R9 e R11 em `fresta`/`tela`, e barra peças boas plausíveis da Fase 4 por limites ajustados demais às 5 peças atuais).*

---

## 1. Fechamento das 3 brechas da R1 e confirmação das 14 peças falsas

1. **Brecha 1 (`objeto-simbolo + texto-vetorial`, LOD, `3–12° ≤ 6%`, R6 3D + grupo tipográfico):**
   - `tools/low-poly/gate.mjs:76-80, 124-151` cobra `criarPecaSimplificada(semente)` (`≤ 1.200` tris, `≤ 3` chamadas, `0` degenerados) e `tools/low-poly/gate.mjs:278-282` / `tools/low-poly/limites.mjs:44` reduzem `3–12°` para `≤ 6%`.
   - `tools/low-poly/geometria.mjs:106-159, 543-549` e `tools/low-poly/silhueta.mjs:30-203, 496-620` aplicam 3 condições juntas no geral (`max(w,h) ≥ 0,50% H`, `sqrt(area3D) ≥ 0,28% H`, `larguraMin3D ≥ 0,10% H`) e restringem a folga `0,08% / 0,036% H` ao grupo tipográfico dentro de `ficha.malhaTipografica` (relevo `≤ 0,50% H`, `≤ 15%` da malha e `≤ 5%` da peça).
   - **Parcialmente fechada:** não valida topologia, chanfro, cor, material, semelhança nem simplificação real em `criarPecaSimplificada()`, e `identificarGrupoTipografico` não distingue texto de adorno nem barra uso sem texto.
2. **Brecha 2 (`tela`, `fresta`, `paleta.luz`/`nucleo-luz`, `fenda-escura`):**
   - `tools/low-poly/limites.mjs:125-148` e `tools/low-poly/paleta.mjs:97-214, 360-442, 462-490, 557-658` travam `tela` (`maquina`/`objeto-simbolo`, `0,08–0,96`, `≤ 20%`), `fresta` (`fabricado` estrutural, `L < 0,28`, `≤ 3%`), `nucleo-luz` (`≤ 5%` em qualquer `L`) e `fenda-escura` (`≤ 2%`, `ΔH ≤ 6°`, família `≥ 5%` da peça e `≥ 50%` dos vértices a `≤ 0,20% H` ou aresta soldada).
   - **Parcialmente fechada:** abriu regressão em R9 (esqueceu de isentar `fresta` e `tela` em `paleta.mjs:460-491`), deixou `parede-caiada` sem piso de `L` (`paleta.mjs:70-95`), ignora `emissive`/`MeshBasicMaterial` (`geometria.mjs:161-166, 263`), e permite `nucleo-luz` espalhado sem acionar detecção de ilhas unitárias (`paleta.mjs:468, 552`).
3. **Brecha 3 (`organico-esculpido` e `chanfro-fabricado`):**
   - `tools/low-poly/limites.mjs:64-76, 86-94`, `tools/low-poly/geometria.mjs:799-936` e `tools/low-poly/gate.mjs:246-265, 268-360` avaliam `organico-esculpido` por `THREE.Mesh` e casca `≥ 24` facetas (com `< 24` somando `≤ 10%`) e exigem `≥ 4` faixas chanfradas (`0,50–0,80% H`) em fabricado fechado.
   - **Parcialmente fechada:** basta omitir `organico-esculpido` para pular o check por parte, usar cascas de `23` facetas até `9,9%` ou tubo de `24+` facetas com mediana `> 25°`; em fabricado, `4` faixas num único canto aprovam cubos inteiros sem chanfro.
4. **Suite R1 (`node --test tools/low-poly/test/*.test.mjs`):** **63/63 PASS**; todas as 14 peças falsas da R1 confirmadas (`13 FAIL` + `fake-5b-colmeia-264-instanced-5x` = **PASS** intencional com `220` tris, `1` draw call, chanfro `0,60% H`).

---

## 2. As 3 maiores falhas da Rodada 2 (mais grave → menos grave)

### 1. O validador ainda aceita atalhos fáceis: 13 de 17 novas peças falsas em pasta temporária obtiveram **PASS**
- **Prova:**
  - `criarPecaSimplificada()` (`gate.mjs:124-151`) só checa `tris ≤ 1200`, `calls ≤ 3` e `0` degenerados: cubo preto `#0f1012` sem chanfro (`fake-r2-11b`), cópia idêntica sem reduzir nada (`fake-r2-11a2`) e esfera lisa magenta `#ff00ff` totalmente diferente da peça (`fake-r2-11c2`) deram **PASS**.
  - `chanfro-fabricado` (`geometria.mjs:892-928`, `gate.mjs:250`) só conta `faixasNaFaixa >= 4`: 4 cubos `BoxGeometry` retos + 1 cantoneira chanfrada (`fake-r2-07`) deu **PASS**.
  - `organico-esculpido` é ignorado se omitido na ficha (`fake-r2-12`: tronco 28 lados `12,86°` + copas deu **PASS**), ignora cascas `< 24` facetas `≤ 10%` mesmo com `9°` em `3–12°` (`fake-r2-05a`, `fake-r2-05b` = **PASS**), e aceita tubo simétrico `24+` facetas com mediana `32–34°` (`fake-r2-06c`, `fake-r2-06d` = **PASS**).
  - `identificarGrupoTipografico` (`silhueta.mjs:30-203`) não valida se há letras: adornos grandes sem texto (`fake-r2-03b`) e objeto sem texto com 2 pinos para roubar teto de `6.000` tris (`fake-r2-04`) deram **PASS**.
  - `parede-caiada` sem piso de `L` (`paleta.mjs:70-95`) liberou preto `#12110e` (`L=0,18`) em 100% de uma casa (`fake-r2-13` = **PASS**); `emissive: #ffffff` + `MeshBasicMaterial` passou ileso (`fake-r2-09b` = **PASS**, `geometria.mjs:161-166`); `paleta.luz` em `4,8%` de confete isolado (`fake-r2-09a` = **PASS**); `tela` a `L=0,959` quase branco (`fake-r2-10` = **PASS**); agulha `0,11% × 2% H` com profundidade `1,5% H` (`fake-r2-01b` = **PASS**); placa dobrada a `12,7°` para burlar R9 coplanar (`fake-r2-02b` = **PASS**); e `fenda-escura` a exatos `50%` espetada para fora sobre retalho `terra` de `5,5%` numa peça `agua` (`fake-r2-08` = **PASS**).
- **O que mudar:** Rodar topologia, chanfro, paleta/luminosidade, `regras-codigo` e checagem de proporção/caixa contra `criarPeca` em `criarPecaSimplificada`; exigir chanfro em maioria das sub-malhas/arestas `~90°`; aplicar checagem por casca sempre em `natureza` (`tipo: 'arvore'`) e revisar cascas `< 24` para `3–12°`; exigir piso `L > 0,94` em `parede-caiada`, ler `emissive`/vetar `MeshBasicMaterial` em peças normais, apertar `larguraMin3D` ou razão de aspecto contra agulhas, e exigir `fenda-escura` contida no entorno da família.

### 2. Conflito interno R11 × R9 barra `fresta`/`tela` válidos, e limites colados nas 5 peças barram peças boas da Fase 4
- **Prova:**
  - `paleta.mjs:460-491` isenta `nucleo-luz`, `parede-caiada` e `fenda-escura` na Regra 9, mas **esqueceu `fresta` e `tela`**: qualquer peça legítima com `fresta` `#0f1012` (`controle-fresta-no-gate-completo` → **FAIL** `variacao-cor-face`) ou vidro `tela` escuro (`boa-01-caminhao-simples` → **FAIL** `variacao-cor-face`, `ΔL=0,1504, ΔH=158,5°`) reprova.
  - Todas as 3 peças boas plausíveis para a Fase 4 reprovaram:
    - `boa-02-placa-com-texto` (placa de trilha `"MEL"`): **FAIL** por `relevo > 0,50% H` (com `0,65% H`) e, mesmo reduzida a `0,45% H` (`boa-02b`), continuou **FAIL** em `silhueta-e-detalhe` porque as letras ocupam `18,25%` da tábua (`> 15%`) e `14,09%` da peça (`> 5%`), ambos copiados do Passaporte (`10,5%` e `2,16%`).
    - `boa-01-caminhao-simples` (`maquina`, 4 rodas octogonais chanfradas + cabine + carroceria): **FAIL** em `triangulos-e-desenho` (`504 > 300`, não existe tipo `veiculo`), `variacao-cor-face` (`tela` do para-brisa) e `silhueta-e-detalhe` (`0,36% < 0,50% H` nos faróis chanfrados).
    - `boa-03-cerca-de-madeira` (`colmeia`, ripas de `1,25% H` com chanfro mínimo `0,50% H`): **FAIL** em `silhueta-e-detalhe` (`0,32% < 0,50% H` na face estreitada pelo chanfro obrigatório).
- **O que mudar:** Isentar `fresta` e `tela` declaradas/válidas na Regra 9 (`paleta.mjs:460-491`), criar tipo/faixa para veículos ou placas com texto (sem restringir placas de sinalização aos `15%/5%/0,50% H` da capa do Passaporte) e calibrar `larguraMin` / chanfro para elementos delgados estruturais como cercas.

### 3. Testes ajustados mascararam o bug da `fresta`, e texto/resumo ainda têm divergências
- **Prova:**
  - `tools/low-poly/test/paleta.test.mjs:79-85` testou `fresta` `#0f1012` verificando só `luminosidade.status === 'PASS'`, sem checar `variacaoPorFace.status` (que é `FAIL`!).
  - `tools/low-poly/test/fixtures.test.mjs:148-151` afrouxou `assert.deepEqual(..., ['topologia-fechamento'])` para `.includes('topologia-fechamento')` porque `fechada-double` passou a reprovar também em `chanfro-fabricado`.
  - `tools/low-poly/test/excecoes-v1.test.mjs:124-125, 152, 218, 251, 270, 395, 408` mantém comentários desatualizados (`≤ 10%`, `> 10%`, `> 12°`, `> 5%`, `> 8%`) após aperto dos limites; `gate.mjs:376, 395` ainda diz *"mantida como AVISO até calibração em A5"*.
  - `docs/gauntlet/a5/resumo-dono.md` usa jargão (`tris`, `32/32`) e afirma que *"todas as peças falsas ... são barradas"*, ocultando as brechas abertas e o risco de barrar peças da Fase 4.
- **O que mudar:** Adicionar `assert.equal(rOk.variacaoPorFace.status, 'PASS')` no teste da `fresta`, atualizar comentários/mensagens em `excecoes-v1.test.mjs` e `gate.mjs`, e substituir o resumo por texto sem jargão que informe também as travas pendentes.

---

## 3. Resultado de cada peça falsa e boa (pasta temporária)

### Peças falsas novas (17 cenários testados)
- `fake-r2-01-agulha-011x2` (`Box 0,0011×0,020×0,0012`, 56 tris): **FAIL** (`triangulos-e-desenho` 56<60 e `silhueta-e-detalhe` pela tampa `0,12% H`).
- `fake-r2-01b-agulha-011x2-profunda` (`0,11% × 2,0% × 1,5% H` em colmeia válida): **PASS** *(furou R6 — largura `0,11% H` sub-pixel no desktop)*.
- `fake-r2-02b-quadrado-nao-coplanar-cor` (quadrado dobrado `12,7°` com 2 cores): **PASS** *(furou fusão coplanar da R9)*.
- `fake-r2-03b-letra-falsa-adorno-grande` (2 barras grandes + agulha `0,04%×0,4% H` sem letras): **PASS** *(furou R6/tipográfico)*.
- `fake-r2-04-malhaTipografica-sem-texto` (`2.600+` tris sem texto com 2 pinos na tampa): **PASS** *(roubou classe 6.000 tris)*.
- `fake-r2-05a-tronco-23facetas-99pct` (tronco liso 21 lados = 23 facetas, 9,5% área): **PASS** *(furou R4 por <24 facetas ≤10%)*.
- `fake-r2-05b-tronco-23facetas-9graus-9pct` (tronco curvo 23 facetas a `9°` em 3–12°, <10% área): **PASS** *(furou R4)*.
- `fake-r2-06b` → falhou (`mediana 21,6°`); ajustada em `fake-r2-06c-tronco-liso-med258` (46 facetas, `0%` em 3–12°, `med 32,6°`) e `fake-r2-06d-tronco-24facetas` (24 facetas, `0%` em 3–12°, `med 34,3°`): **ambas PASS** *(furaram R4)*.
- `fake-r2-07-chanfro-falso-4faixas-canto` (4 cubos `BoxGeometry` retos + 1 cantoneira chanfrada): **PASS** *(furou R3 chanfro)*.
- `fake-r2-08-fenda-50pct-exato` (fenda 4/8 = 50% num retalho `terra` 5,5% numa peça `agua`, espetada 6% H): **PASS** *(furou R9 fenda-escura)*.
- `fake-r2-09a-paleta-luz-espalhada-49pct` (16 confetes isolados `#fff4dc` somando 4,8%): **PASS** *(furou R9 ilhas unitárias)*.
- `fake-r2-09b-outro-material-emissive-basic` (`emissive: #ffffff` 1.0 + `MeshBasicMaterial`): **PASS** *(furou R11/R3)*.
- `fake-r2-10-tela-L096` (`#f2f2ef`, `L=0,959` em 19% de `maquina`): **PASS** *(quase branco em 19% da peça)*.
- `fake-r2-11a2-simplificada-peca-completa` (`criarPecaSimplificada` retorna `criarPeca` idêntica): **PASS** *(furou LOD)*.
- `fake-r2-11b-simplificada-cubo-preto` (`criarPecaSimplificada` retorna cubo `#0f1012` sem chanfro): **PASS** *(furou LOD)*.
- `fake-r2-11c2-simplificada-outra-peca-esfera` (`criarPecaSimplificada` retorna esfera lisa `#ff00ff`): **PASS** *(furou LOD)*.
- `fake-r2-12-arvore-sem-excecao-tronco28` (`arvore` sem `organico-esculpido` escondendo tronco 28 lados): **PASS** *(furou R4)*.
- `fake-r2-13-parede-caiada-preta` (`parede-caiada` liberando `#12110e` `L=0,18` em 100% da casa): **PASS** *(furou R11 por falta de piso de L)*.
*(Extra `controle-fresta-no-gate-completo`: peça normal com `fresta #0f1012` aprovada em R11 → **FAIL** em `variacao-cor-face`).*

### Peças boas plausíveis para a Fase 4 (3 peças)
- `boa-01-caminhao-simples`: **FAIL** em `triangulos-e-desenho` (`504 > 300`), `variacao-cor-face` (`tela` do para-brisa) e `silhueta-e-detalhe` (`0,36% < 0,50% H` nos faróis).
- `boa-02-placa-com-texto` / `boa-02b-placa-relevo-04`: **FAIL** em `silhueta-e-detalhe` (relevo `0,65% > 0,50% H`; e mesmo a `0,45% H`, área tipográfica `18,25% > 15%` da malha e `14,09% > 5%` da peça, mais `0,40% < 0,50% H`).
- `boa-03-cerca-de-madeira`: **FAIL** em `silhueta-e-detalhe` (`0,32% < 0,50% H` na face da ripa delgada estreitada pelo chanfro mínimo `0,50% H`).

---

## 4. Verificações extras executadas (regressão, Passaporte 12°, build)

- **`git show` regressão v0/A4:** `5351062` (`pedra` FAIL `angulos`), `f5d1e51` (`5/5` FAIL), `d2accf6` (`arvore`/`colmeia`/`abrigo`/`passaporte` FAIL; `pedra` PASS isolado como já ocorria no v0).
- **Paridade `passaporte.ts` (`188bea5` vs `94b0d31`):**
  - Hashes SHA-256 (`position`, `normal`, `color`, `index`): idênticos (`completa`: `99093f8b...`, `simplificada`: `da2ba638...`).
  - Captura Chrome `1440×900` em `12°` na porta `4422`: Passaporte isolado `0 px` de diferença exata (`completa` e `simplificada`). Vitrine `1440×900` a `12°` preserva Passaporte e exibe o conserto da quina da Casa do Mel (e conta `11.040` tris / `21` chamadas reais).
- **`astro check`:** `0` erros, `0` avisos · **`npm run build`:** `exit 0` · **`git status --short`:** limpo.

---

## 5. Resumo para o dono (8 linhas, português simples, sem jargão)

As 5 peças já aprovadas da TraceFarm não mudaram em forma nem em cor; os ajustes recentes só limparam o canto da Casa do Mel e atualizaram contagens sem alterar o visual.
Para aprovar peças novas, o guia v1 mantém as regras gerais rígidas e cria 7 exceções com teto próprio (chanfro único, árvore esculpida, luz suave, parede caiada, fenda escura, colmeia detalhada e livro com letras em relevo).
Na prática, o conferidor automático fechou as falhas da primeira tentativa, mas ainda deixa passar atalhos fáceis: aceita versão simplificada que seja um cubo preto, chanfro só em um canto, tronco liso sem marcação e material brilhante fora da paleta.
Pelo outro lado, números colados demais nas 5 peças atuais podem barrar peças boas da Fase 4, como uma placa com letras grandes (que passa do limite de área e altura do relevo) ou um caminhão simples (acima do limite atual de peças de máquina).
Há também um conflito interno no programa de conferência: ele permite fresta bem escura e vidro de tela em uma regra, mas reprova essas mesmas cores na regra seguinte.
Como o texto de resumo atual promete que nada falso escapa, ele passa confiança maior do que o conferidor entrega hoje.
Se você quiser dizer sim ao espírito do guia agora, o caminho seguro é aprovar as regras como direção e ajustar três travas antes da Fase 4: cobrar a versão leve de verdade, exigir chanfro e cor reais em toda a peça e abrir folga para placas e veículos.
Quer aprovar esta versão como rascunho de direção ou prefere fechar esses ajustes no conferidor antes de valer para a Fase 4?
