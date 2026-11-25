# Estado — A4 Passaporte de origem (Objeto-símbolo · TraceFarm)

Peça final em [`src/scripts/prototipo-a3/pecas/passaporte.ts`](../../../../src/scripts/prototipo-a3/pecas/passaporte.ts) (`criarPassaporte` + contrato seção 4: `ficha`, `paleta`, `semente`, `criarPeca`), baseada no **estudo B** e redesenhada em zoom a partir da capa real (`04-capa-original-tracefarm.png`). Gate da peça (`a4-passaporte-rodada.mjs 1`): **19/19 PASS** (`0,747 MB ≤ 3 MB`, 0 erros de console, 2/2 sabotagens detectadas). Vitrine completa (`a3-rodada.mjs`): **23/24 PASS** (`0` interpenetrações nos 27 sólidos, `13.606` tris, `25` draw calls, `vão = 8,00% H`), falhando apenas a regressão de cor vs R2 em `aproximacao` por causa da própria troca do Passaporte e do ajuste de 0,2% no auto-enquadramento da câmera.

## Decisão manual e anatomia do livro
- **Frase mínima:** `passaporte = capa verde-mata dobrada em lombada vincada + miolo aparente + assinatura vetorial`.
- **O gesto do B (`CORTE_CANTO_BISEL = 3,6% H`):** canto superior direito da capa frontal cortado em bisel de 45° com o mesmo chanfro uniforme de `0,50% H`, longe da assinatura, revelando a folha interna `#FFE100` dobrada a 7,8° sobre dois cadernos creme recuados (`#d8d0c1`) e contracapa reta lógica (`#0b3c2d`). Zerar `CORTE_CANTO_BISEL` devolve o canto reto.
- **Eixo da dobra separado:** capa frontal + assinatura vivem no grupo `dobradica-capa` (`userData.eixoDobra`, rotacionado `-13°`), pronto para a Passagem abrir a capa sem distorção. Duas qualidades via `detalhe?: 'completa' | 'simplificada'` (`5.180` tris na aproximação; `828` tris no Quarto; `2` draw calls).
- **Assinatura vetorial e tipografia:** caminhos SVG próprios convertidos em `THREE.Shape` fechados (sem fonte baixada, sem pacote novo, sem textura). A serifa da capa original é identificável como família transicional compatível com **Georgia** (proprietária Microsoft; equivalentes livres: Libre Baskerville / Lora em SIL OFL 1.1) e o subtítulo/marca com **Poppins/Montserrat** (SIL OFL 1.1); **nenhuma fonte foi embutida**. Selo botânico circular e hexágono de **topo plano** fiéis à capa original (sem abelha).

## Medidas e verificação (`H = 1,05 m`)
| Critério | Meta | Medido | Status |
|---|---|---|---|
| Altura / Largura / Espessura fechada | 34 / 24 / 4,5% H (±0,5%) | 34,00 / 24,00 / 4,50% H (erro 0,00%) | **PASS** |
| Topologia & ângulos (`tools/low-poly/gate.mjs`) | 0 fendas/não-manifold/invert./deg.; ≤5% em 3°–12° | 0 bordas, 0 não-manifold, 0 invert., 0 deg., 0,0% em 3°–12° | **PASS** |
| Sobreposição assinatura vs capa original | ≤ 1,0% altura da capa por elemento | Máx `0,911%` (9/9 elementos: 0,013% a 0,911%) | **PASS** |
| Cor na luz da Vitrine (`aproximacao`) | Capa `#27553b`, lombada `#0b3c2d`, ΔE ≤ 0,02 | Capa `ΔE = 0,0108`; lombada `ΔE = 0,0171` | **PASS** |
| Nitidez dpr 1..3 e z-fighting | 0 cintilação, texto estável | `0/0/0` px cintilando, variação texto `0,058%` | **PASS** |
| Sabotagens (`titulo-deslocado` 3% / `folha-escondida`) | Ambas reprovam | `2,675% > 1%` (FAIL) / `0` tris amarelos (FAIL) | **PASS** |

## Diferenças para o estudo B (e por quê)
1. **Contracapa e topo da lombada:** o estudo B dobra/recorta a contracapa de forma confusa perto da lombada; aqui a contracapa é reta e contínua com núcleo interno no vinco (sem fresta de luz de fundo e 0 interpenetração).
2. **Luminosidade do texto claro (`#d8d0c1` vs branco quase puro do estudo):** usamos `pedraAbrigo[0]` (`L = 0,86`), cor mais clara da paleta v0 fora da luz (`#FFF4D2`, `L = 0,97` reprova a Regra 11 e a Regra 9 no gate low-poly).
3. **Selo botânico e proporção do bisel:** o selo segue o desenho exato em zoom da capa original (anel aberto na base, folhas inferiores em S com nervuras) e foi contido a 100% dentro da face plana interna ao chanfro direito (evitando sobra de 1 px no perfil); o bisel de `3,6% H` é levemente mais contido que o do estudo para respeitar a margem da capa original.

## Números propostos para a A5 (2 regras do `tools/low-poly/gate.mjs`)
1. **`triangulosPorTipo['objeto-simbolo'].max` (`1.200` → `5.500` quando `excecoesMaterial` inclui `texto-vetorial`):** a peça tem `5.180` tris (`360` no livro + `4.820` nos 52 glifos extrudados fechados, ícone e selo botânico) e apenas `2` draw calls; a versão `simplificada` para o Quarto fica em `828` tris (`≤ 1.200`), e a Vitrine total fica em `13.606 ≤ 20.000` tris.
2. **`silhueta.detalheMinimoAbsolutoFracaoH` (`0,5% H`):** isentar faces laterais de extrusão de malhas com `excecoesMaterial: ['texto-vetorial']` (menor sub-malha real = `21,89% H`, mas a lateral de relevo de 1,4 mm das letras de `RASTREABILIDADE COMPROVADA` mede `0,07% H`, inerente a tipografia 3D fechada sem fendas).

## Fraquezas residuais
- A separação da dobradiça (`dobradica-capa`) torna o AABB rotacionado do Passaporte `2,99 mm` mais justo que o mesh único da A3, fazendo a câmera `aproximacao` (`camera.ts`) dar `~0,2%` (`0,7 px`) de zoom em relação à R2 (as 4 vistas de câmera fixa `perto`/`quarto37` têm `0` regressão fora da máscara).
- Sem alteração em `medidas.ts`/`vitrine.ts` (regra da A4), a Vitrine usa sempre `detalhe: 'completa'`; conectar `detalhe: 'simplificada'` no Quarto na integração A5 economiza ~`4.350` tris a distância.

## Como rodar
```sh
npm run check && npm run build
node tools/gauntlet/a4-passaporte-rodada.mjs 1
# Comparativo externo fora do git: .../estudos/tracefarm/passaporte/comparar-a4.png
```
