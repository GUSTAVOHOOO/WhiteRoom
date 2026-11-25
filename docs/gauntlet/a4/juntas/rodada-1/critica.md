VEREDITO: FAIL · NOTA: 6,5 / 10 (branch GUSTAVOHOOO/galeria-a4-juntas, commit f5d1e51)

RESUMO DO QUE FOI FEITO E ACHADOS PRINCIPAIS
Gate unificado `node tools/gauntlet/a4-juntas-rodada.mjs 1` (porta 4422) rodou 1x e imprimiu `19/19 PASS` (`0.9 MB`). Foram inspecionadas em tamanho cheio as capturas existentes e geradas novas capturas fora do git (Chrome + `--use-angle=d3d11`, `waitUntil: 'load'`) para as 4 vistas da Vitrine (`1440x900` e `390x844`), 8 azimutes em `900x900` das 5 peças (`v0` e `cinza`) e quadros vizinhos da troca de LOD do Passaporte nos dois sentidos (`90 px` subindo e `78 px` descendo). Ipê-amarelo (`estudo-b`), Casa do Mel (`estudo-a`, com `#F2EEE4` restaurado) e a silhueta geral da Colmeia (`estudo-b`, chanfros `0,54% H`) convivem bem na Vitrine em cores, mas o conjunto falha por quebra de linguagem no Passaporte (sobretudo em argila `cinza` e no limiar real de descida do LOD), defeitos pontuais em Casa/Colmeia e afrouxamentos/omissões de gate. (Pedra R3 `5351062` apresenta o corte frontal plano já em R4 noutra worktree, além de verso `180°–225°` escuro `#8d8c7e`/`#8b8c7e`, e não foi usada isoladamente para reprovar).

ATÉ 3 FALHAS (DA MAIS GRAVE PARA A MENOR)

1. Passaporte quebra a unidade de "mesma mão", desaparece em `cinza` e ultrapassa a meta de troca de LOD em `78 px`:
- Medida: `2.972` triângulos (`completa`) / `1.200` (`simplificada`) em tipografia vetorial plana (`canto reto`) com relevo reduzido para `PROFUNDIDADE_ASSINATURA = 0.00025 H` (`passaporte.ts` commit `f95bcb2`) e `onBeforeCompile` injetando `totalEmissiveRadiance += vColor.rgb * (0.14 * pesoCreme)` apenas nos textos creme (`passaporte.ts:1171-1189`). No modo `cinza`, textos e selo quase somem numa placa lisa; em `mobile-aproximacao-cor` (`390x844`, `101,89 px`) e `quarto37` (`75 px`), `"RASTREABILIDADE COMPROVADA"` pontilha; em `90°`, há vãos abertos entre capa, folha amarela e miolo. Na troca de LOD: subindo em `90 px` (`ab90`: `p99 = 12`, `0,824% > 12` sRGB, `maxDiff = 102` nas letras `"Passaporte de origem"` e ícone traceFarm); descendo em `78 px` (`ab78`: **`p99 = 13`** e **`1,008% > 12` sRGB**, `37 / 3.669 px`, `maxDiff = 52`), acima do critério `<= 12` e `< 1%` medido pelo gate apenas no ponto médio `84 px`.
- Imagens (caminho absoluto):
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/passaporte-45-cinza.png`
  - `C:/Users/Windows 11/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-1/cinco-cinza.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/lod-ab-78px.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/lod-ab-90px.png`
- O que mudar: elevar o relevo/chanfro da capa (`~0,0008–0,0012 H`) para ler em argila `cinza` sem depender do `onBeforeCompile` emissivo; simplificar/engrossar o ícone e subtítulo para evitar ruído em `<= 110 px`; fechar a junção das folhas perto da lombada; equalizar `simplificada` vs `completa` também exatamente em `78 px` e `90 px` (`p99 <= 12`, `< 1%`).

2. Casa do Mel perde a luz quente da fresta superior do estudo A e continua reprovando R9 e R11 no `gate.mjs`:
- Medida: em `metricas.json` (`tools/low-poly/gate.mjs`), `abrigo` segue **FAIL em R11** (`luminosidade: L em [0.320, 0.967] (1 violação/ões)` — `#F2EEE4` tem `OKLCH L = 0.9495 > 0.94` sem exceção em `excecoesLuminosidade`) e **FAIL em R9** (`variacao-cor-face: ΔL≤0.1072, ΔH≤8.92°, 27 ilhas`), enquanto `a4-casa-rodada.mjs:748-752` deixa `avaliarModuloPeca` fora dos `criterios`. Visualmente em `45°` e `90°`, a fresta entre os caibros e o topo da parede branca está sombreada/vazada (vendo o fundo através em `90°`), sem o brilho creme `#FFF4D2` presente sob o telhado em `abrigo/estudo-a.png`.
- Imagens (caminho absoluto):
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/abrigo-45.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/abrigo-90.png`
  - (vs estudo `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/abrigo/estudo-a.png`)
- O que mudar: fechar internamente a fresta sob os caibros com filete aceso `#FFF4D2` fiel ao estudo A e sem vazamento em `90°`; formalizar a exceção de luminosidade para `#F2EEE4` se mantida e corrigir o contraste/ilhas R9 ligando `avaliarModuloPeca` ao veredito de `a4-casa-rodada.mjs`.

3. Colmeia com entalhe nos cantos frontais superiores do ninho (`90°`/`270°`), alvado reduzido a `0,34% H` (quebrando `silhueta-e-detalhe`) e `contrasteChao = 0,1103` dispensado do gate:
- Medida: `alvado` comprimido para `0,34% H` em `#4a2c1d` (metade da boca visível no estudo B), abaixo do mínimo `0,5% H` de `tools/low-poly/silhueta.mjs` (`a4-colmeia-rodada.mjs` cai para `15/18` em `silhueta-e-detalhe`); em `90°` e `270°`, o recuo inclinado acima da alça cria um entalhe triangular invertido na quina superior frontal do `ninho` ausente em `colmeia/estudo-b.png`. Na Vitrine (`metricas.json`), `contrasteChao.colmeia` mede `deltaEOklab = 0,1103` (`< 0,12`, `deltaL = 0,0579`, `separaSemContorno: false`) e fica fora da `tabelaGate`.
- Imagens (caminho absoluto):
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/colmeia-90.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/colmeia-270.png`
  - `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/azimutes_full/colmeia-45.png`
  - (vs estudo `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/colmeia/estudo-b.png`)
- O que mudar: alinhar o topo do painel frontal recuado ao chanfro lateral do `ninho` para remover o entalhe em `90°`/`270°`; restaurar o `alvado` para `>= 0,50% H` (`~0,55–0,68% H` como no estudo B) sem depender da exceção `fresta`; e incluir `contrasteChao` no `tabelaGate` reforçando a separação dos pés no terreno/muro.

VEREDITO DOS GATES ALTERADOS / AFROUXADOS DESDE `GUSTAVOHOOO/galeria-a3-vitrine`
(Sem alterações em `tools/low-poly/*` nem em `a3-rodada.mjs`; `q1-rodada.mjs` e `t5/t6-rodada.mjs` mudaram apenas por Q1/splash `[data-palco]` vindo da `main`.)

1. Máscaras de regressão nos 5 gates individuais vs A3 R3:
- `a4-casa-rodada.mjs`, `a4-colmeia-rodada.mjs` (usa `vitRef.colmeias` ocultas com mesma transformada), `a4-ipe-rodada.mjs`, `a4-pedra-rodada.mjs`: **medida legítima** de isolamento por peça durante desenvolvimento paralelo.
- `a4-passaporte-rodada.mjs:1796`: **gate afrouxado** — rebaixa `aproximacao-cor` `(auto-fit)` para `'INFO'` sem reprovar `regressaoVitrine.ok`, ocultando o impacto do Passaporte no enquadramento principal (e em `a4-juntas-rodada.mjs`, `p99Cena = 0.1467` em `aproximacao-cinza` fora da máscara por deslocamento da caixa de vidro é ignorado pela fórmula `mediaCena <= 0.01`).
2. Interp antigo da Casa (`a4-casa-rodada.mjs:448-518` vs `InstancedMesh` das colmeias):
- **Medida/divergência legítima de desatualização estrutural (não afrouxamento)** — `a4-casa-rodada.mjs` foi escrito antes de `2cb967d`, não expande `InstancedMesh` nem exclui `terreno-solo × colmeias-instanciadas*` / `arvore-ipe × vegetacao-apoio <= 0.03 H`. Já `a4-juntas-rodada.mjs` expande `InstancedMesh`, porém em `448-532` omitiu `pontoDentroMalha` de `a3-rodada.mjs:642-653` e isentou `arvore-ipe × vegetacao-apoio <= 0.03 H`.
3. Colmeia: amostra do `alvado` de `0,38%` para `0,34% H` + exceção `fresta`:
- **Gate afrouxado / adaptado ao defeito** — mover a coordenada Y da sonda de cor para bater com uma fresta de `0,34% H` seria apenas ajuste de medição se o tamanho fosse válido, mas reduzir o `alvado` a `0,34% H` viola o limite mínimo de detalhe `0,5% H` em `tools/low-poly/silhueta.mjs` (causando `15/18` em `a4-colmeia-rodada.mjs`) e criou exceção ad-hoc `fresta` em vez de manter a abertura fiel ao estudo B; além disso, `a4-colmeia-rodada.mjs:712-717` já dispensava até 2 falhas em `triangulos-e-desenho`/`variacao-cor-face`.
4. Casa ponto fixo R9 (`variacao-cor-face`) e R11 (`luminosidade`) — e se ainda reprova:
- **Gate afrouxado / dispensado — e SIM, R9 e R11 da Casa continuam reprovando** (`luminosidade` com `#F2EEE4` `L=0.9495 > 0.94`; `variacao-cor-face` com `ΔL≤0.1072`). Em `a4-casa-rodada.mjs:748-752`, `avaliarModuloPeca` não entra em `criterios`; em `a4-juntas-rodada.mjs`, `avaliarPecaLowPoly` (`gate.mjs`) foi dispensado inteiramente nas 5 peças.
5. Demais dispensas/omissões observadas no diff dos gates A4:
- `a4-juntas-rodada.mjs`: deixa `contrasteChao` fora da `tabelaGate` (com `colmeia` em `0.1103 < 0.12`, `separaSemContorno: false`), mede estalo LOD só em `84 px` (perdendo o estouro em `78 px`), usa caixa fixa em `sombraPassaporteCopa`, omite `validarAlturas`, `validarContinuidadeTrilha`, `interrupcaoCamera`, `analisarGeometria` das malhas não-A4 e `tronco-ipe` em `colisoesColmeias`.
- `a4-ipe-rodada.mjs:1872`: `REGRAS_A5_PERMITIDAS` isenta 3 regras nas sub-partes e não valida conjunto unificado.
- `a4-pedra-rodada.mjs:1892`: exclui falha de mediana em `angulos` do resultado do `gate.mjs`.

MELHOR FOLHA PARA O DONO VER AS CINCO JUNTAS
- `C:/Users/Windows 11/orca/workspaces/WhiteRoom/galeria-a4-juntas/docs/gauntlet/a4/juntas/rodada-1/cinco-cor.png` (as 5 peças integradas lado a lado na escala real relativa da Vitrine sob iluminação final; para confronto direto com os estudos em escala normalizada por quadro: `C:/Users/Windows 11/Documents/WhiteRoom/ideias/estudos/tracefarm/comparar-juntas.png`).

ESTADO DO REPOSITÓRIO
Arquivo sobrescrito pelo `node tools/gauntlet/a4-juntas-rodada.mjs 1` e restaurado: `docs/gauntlet/a4/juntas/rodada-1/metricas.json`. `git status --short` final vazio; capturas extras mantidas fora do git em `C:/Users/Windows 11/AppData/Local/Temp/a4-juntas-critico/imgs/`.
