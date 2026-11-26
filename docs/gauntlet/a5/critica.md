# Crítica A5 — Guia Low-Poly v1 (`GUSTAVOHOOO/galeria-a5-guia` @ `e5dfc08`)

**Veredito:** `FAIL` — **Nota: 7,6 / 10** *(PASS exige ≥ 8,5; direção e correções A4 são sólidas, mas o validador automático v1 tem brechas reais onde peças ruins passam declarando a ficha).*

---

## 1. As 3 maiores falhas (da mais grave para a menos grave)

### 1. Contrato `objeto-simbolo + texto-vetorial` sem trava do LOD simplificado (`≤ 1.200` tris) e liberando facetas sub-pixel (`0,08% H`) pela ficha
- **Prova:**
  - `LIMITES.objetoSimboloTextoVetorial.triangulosSimplificadaMax` (`1200` em `tools/low-poly/limites.mjs:42`) é código morto: não há nenhuma referência a ela em `tools/low-poly/gate.mjs` nem em `tools/gauntlet/a4-juntas-rodada.mjs`.
  - `docs/gauntlet/a5/notas.md:107` afirma que o LOD `≤ 1.200` é *"hoje validada no gate da Vitrine"*, porém `a4-juntas-rodada.mjs` só checa `passaporteDetalhe === 'simplificada'` e o teto global da cena (`≤ 20.000` tris); mesmo um LOD falso de `5.260` tris deixaria o Quarto em `11.040 ≤ 20.000` e passaria.
  - Em pasta temporária, `fake-2e-merged-009-sem-texto` (caixas sem texto nenhum, faceta de `0,09% H`) e `fake-2c-merged-lasca-003x20` (lasca agulha `0,03% × 2% H`, onde `silhueta.mjs:316` usa `max(w, h)`) obtiveram **PASS** no `gate.mjs`. Além disso, `8%` em `3°–12°` dá `+60%` de folga relativa sobre `5,01%` do Passaporte.
- **O que mudar:** Exigir no `gate.mjs` a validação da variante `simplificada` (`≤ 1.200` tris) sempre que `excecoesMaterial` incluir `'texto-vetorial'`, restringir a folga `0,08% H` apenas ao grupo/material tipográfico (ou medir `min(w, h)` / área contra lascas agulha) e apertar `3°–12°` de `8%` para `5,5–6%`.

### 2. Brechas de declaração em R9/R11 deixam passar parede branca fora de construção e fenda escura de outra família
- **Prova:**
  - `fake-3b-parede-branca-com-motivo-tela-em-colmeia`: uma **`colmeia`** pintada com `#FFFFFF` (`L = 1,000`) obteve **PASS** declarando `excecoesLuminosidade: [{ hex: '#ffffff', motivo: 'tela' }]` + família acromática na `paleta`, porque `correspondeExcecaoLuminosidade` (`tools/low-poly/paleta.mjs:96-110`) só valida `motivo === 'parede-caiada'`, deixando `'tela'` e `'fresta'` sem trava de tipo, `L/C` ou área.
  - `fake-3c-100pct-paleta-luz-L090`: pintar **100%** de uma `colmeia` com `paleta.luz` (`L = 0,90 <= 0,94`) + `nucleo-luz` obteve **PASS**, pois `areaNucleoLuz` só é acumulada quando `L > 0,94` (`paleta.mjs:305,316`), enquanto a Regra 9 (`paleta.mjs:365-371`) isenta `paleta.luz` sem checar área.
  - `fake-4b-fenda-outra-familia-declarada-agua`: uma fenda azul escura (`agua`, `h=226°`) numa `colmeia` marrom (`terra`, `h=68°`) obteve **PASS** simplesmente declarando `familia: 'agua'` em `ficha.excecoesCor`, porque `validarExcecoesCor` (`paleta.mjs:112-163`) só checa se a família existe em `paleta.familias` (e toda peça da TraceFarm carrega as 6 famílias). Além disso, `fenda-escura` permite `5%` de área (`13×` os `0,38%` da Colmeia) e `ΔH ≤ 12°` (`6,7×` os `1,8°` da Colmeia), e `nucleo-luz ≤ 10%` permite `4×` a área da Casa (`2,50%`).
- **O que mudar:** Bloquear `'tela'`/`'fresta'` por tipo/área/faixa, somar `areaNucleoLuz` também na Regra 9 independente de `L > 0,94` (e apertar para `≤ 4–5%`), e em `fenda-escura` exigir que `exc.familia` pertença às facetas dominantes/vizinhas da peça, com área `≤ 1,5–2%` e `ΔH ≤ 6°`.

### 3. `organico-esculpido` (R4) deixa passar "árvore mole" e chanfro fabricado (R3) não tem verificação automática
- **Prova:**
  - `fake-1a-arvore-mole-cilindro28-limpa` (tronco cilíndrico de 28 lados = `12,86°`, `0%` em `3–12°`, med `37,1°`) e `fake-1b-arvore-mole-32lados-14pct-limpa` (tronco cilíndrico de 32 lados = `11,25°`, `14,8%` em `3–12°`, med `38,7°` — **que reprovava no v0**) obtiveram **PASS** porque copas agudas puxam a mediana global acima de `25°`.
  - `fake-6-fabricado-sem-chanfro` (`colmeia` em cubos `BoxGeometry` sem chanfro) obteve **PASS**, pois `LIMITES.chanfro` (`limites.mjs:60-64`) não é lido em `gate.mjs`.
- **O que mudar:** Avaliar `organico-esculpido` (`% 3–12°` e `mediana`) por sub-malha (para que a copa não mascare um cilindro liso no tronco) e implementar checagem mínima de chanfro em fabricados na faixa `0,50–0,80% H`.

---

## 2. Resultado de cada peça falsa (pasta temporária)

| Peça falsa | Regra atacada | Veredito | Medido no `gate.mjs` v1 |
|---|---|---|---|
| `fake-1a-arvore-mole-cilindro28-limpa` | R4 (`organico-esculpido`) | **PASS** *(furou)* | `0,0%` em `3–12°`, med `37,1°`, `284` tris (tronco 28 lados `12,86°`) |
| `fake-1b-arvore-mole-32lados-14pct-limpa` | R4 (`organico-esculpido`) | **PASS** *(furou)* | `14,8%` em `3–12°`, med `38,7°`, `208` tris (tronco 32 lados `11,25°`) |
| `fake-1c-arvore-mole-copa-esfera-uv` | R4 (`organico-esculpido`) | **FAIL** | `angulos`: `16,7%` em `3–12°`, med `18,9° < 25°` |
| `fake-2f-merged-frontal-004` | R6 (`texto-vetorial`) | **FAIL** | `silhueta-e-detalhe`: faceta `0,05% H < 0,08% H` |
| `fake-2c-merged-lasca-003x20` | R6 (`silhueta.mjs`) | **PASS** *(furou)* | faceta `0,48% H` (agulha `0,03% × 2% H` passa por usar `max(w, h)`) |
| `fake-2e-merged-009-sem-texto` | R6 / R4 (`texto-vetorial`) | **PASS** *(furou)* | faceta `0,11% H` (caixas sem texto nenhum) |
| `fake-3a-parede-caiada-em-colmeia` | R11 (`parede-caiada`) | **FAIL** | `luminosidade` + `variacao-cor-face` (`colmeia` ≠ `construcao-pequena`) |
| `fake-3b-parede-branca-com-motivo-tela-em-colmeia` | R11 / R9 (`tela`) | **PASS** *(furou)* | `L = 1,000` (`#FFFFFF`) em `colmeia` |
| `fake-3c-100pct-paleta-luz-L090` | R11 / R9 (`nucleo-luz`) | **PASS** *(furou)* | 100% da `colmeia` em `paleta.luz` (`L = 0,899`) |
| `fake-4a-fenda-outra-familia-errada` | R9 (`fenda-escura`) | **FAIL** | `variacao-cor-face`: `ΔH = 158,2° > 12°` |
| `fake-4b-fenda-outra-familia-declarada-agua` | R9 (`fenda-escura`) | **PASS** *(furou)* | fenda `agua` (`226°`) em `colmeia` `terra` (`68°`) declarando `'agua'` |
| `fake-5a-colmeia-inchada-300` | Orçamento (`colmeia`) | **FAIL** | `triangulos-e-desenho`: `300` tris `> 280` |
| `fake-5b-colmeia-264-instanced-5x` | Orçamento (`InstancedMesh`) | **PASS** | `220` tris (`5 × 44`), `1` chamada |
| `fake-6-fabricado-sem-chanfro` | R3 (`chanfro`) | **PASS** *(furou)* | `0` chanfro (`BoxGeometry`), `72` tris |

---

## 3. Respostas às 5 perguntas

1. **Regras e limites colados na peça:** As exceções fecham os casos ingênuos sem ficha, mas deixam brechas reais por ficha declarativa (`tela`, `nucleo-luz` com `L ≤ 0,94`, `fenda-escura` citando outra família da paleta, `texto-vetorial` sem texto nem verificação do LOD) e por métricas globais agregadas (`organico-esculpido` diluindo tronco liso pela copa; `silhueta.mjs` usando `max(w, h)`). Limites como `8%` vs `5,01%` (`texto-vetorial`), `10%` vs `2,50%` (`nucleo-luz`) e `5%` / `12°` vs `0,38%` / `1,8°` (`fenda-escura`) dão folga bem acima da necessidade medida.
2. **LOD simplificado do Passaporte (`≤ 1.200` tris):** **Falha séria.** `triangulosSimplificadaMax: 1200` nunca é verificada nem no `gate.mjs` nem no `a4-juntas-rodada.mjs` (o Passaporte atual cumpre `1.192` tris na prática, mas futuras peças `texto-vetorial` podem omitir o LOD e passar).
3. **Regressão v0 (49 testes + versões reprovadas via `git show`):** `node --test tools/low-poly/test/*.test.mjs` = **49/49 PASS**. As 5 peças atuais passam **5/5** no `gate.mjs` v1. As versões reprovadas (`5351062` pedra; `f5d1e51` todas as 5; `d2accf6` arvore/colmeia/abrigo/passaporte, com pedra `PASS` isolado como já ocorria no v0) continuam **FAIL**.
4. **Três miudezas (`188bea5` vs `e5dfc08`, tamanho cheio, peça e Vitrine a `12°`, porta `4422`):**
   - `astro check` (`0`), `astro build` (`0`), `git status --short` limpo.
   - `cinco-cor.png`: **`0 px`** de diferença (`t0.01 = 0`, `t0.05 = 0`).
   - Vitrine `12°` (`1440×900`): `aproximacao-cor` = `10 px` (`t0.05`), `perto-cor` = `108 px` (`t0.05`), localizados no desaparecimento do tampão escuro `quinaFrestaDir` no vão direito da Casa do Mel (`-12` tris → `11.040` / `6.972` tris; filete `#FFF4D2` contínuo até o último caibro frontal, com `90° = 0,048%` e `180° = 0,009%` na medição direta dos azimutes). `contarGeometria` corrigiu a telemetria para **`21`** chamadas reais e `alturas` alinhou apenas tabela/docstrings (`7,85% H` / `7,58% H`).
5. **Resumo para o dono (`docs/gauntlet/a5/resumo-dono.md`):** É claro e bem estruturado, mas não é 100% fiel ao omitir que o LOD leve do Passaporte (`≤ 1.200`) não é checado pelo validador e ao afirmar sem ressalvas que nada pode escapar pelas brechas declarativas (além de citar "13 novas" sabotagens).

### Resumo reescrito para o dono (≤ 8 linhas)
O guia v1 ajusta 7 regras onde o v0 barrava as 5 peças aprovadas (8,8/10): chanfro único (0,50–0,80% H), árvore até 420 tris com dobra orgânica, luz #FFF4D2 até 10%, parede caiada #F2EEE4 só em casas, fenda escura da mesma família até 5%, colmeia até 280 tris e Passaporte com texto até 6.000 tris.
As três correções visuais não mudaram o desenho aprovado: sumiu o tampão escuro na quina da Casa do Mel a 12°, e a Vitrine agora mede 21 chamadas reais e 11.040 tris (dentro do teto 25 / 20.000).
Tudo o que o v0 pegava de errado (49 testes e versões antigas reprovadas) continua sendo barrado, e as 5 peças passam 5/5 no gate v1.
Porém, o validador automático ainda tem 3 falhas antes de virar regra geral: não cobra o LOD leve do Passaporte (≤ 1.200 tris), aceita fenda de outra família ou branco #FFFFFF se declarados com outro rótulo na ficha, e deixa passar tronco cilíndrico liso dentro dos 20% da árvore.
Para dizer sim com segurança antes da Fase 4 e das próximas Obras, falta travar esses 3 furos no validador automático (checar o LOD ≤ 1.200, ligar a fenda à cor da própria peça e fechar o motivo `tela` e a checagem por parte da árvore).
