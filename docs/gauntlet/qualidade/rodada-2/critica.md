# Crítica Rodada 2 — Qualidade automática no celular

- **Alvo:** `GUSTAVOHOOO/galeria-qualidade` (`d2e350c`), base `09fddc4` (merge em `bcc8905`), rodada 1 em `ab459e9` (`7,2`)
- **Veredito:** **FAIL — 7,9 / 10** (`PASS` exige `>= 8,5` e nenhuma troca perceptível ao visitante)
- **Repositório:** somente leitura (`git status --short` limpo; porta `4425` livre; artefatos do gate e da inspeção gravados apenas em scratch)

---

## 1. Até 3 falhas (mais grave primeiro)

### 1. `aoMudarQualidade` reseta a câmera da Q4 para a pose de entrada quando `sombra-leve` alterna (`quarto.ts:518-522`, `palco.ts:307,327`)
- **Evidência:**
  - `src/scripts/quarto/quarto.ts:518-522` chama `sincronizarCena(ultimoEstado, tempoAtual)` sempre que `aplicarSombraQualidade` muda (`2048 ↔ 4096 + momentos`). `sincronizarCena` (`quarto.ts:339`) executa `aplicarEstadoNaCameraPerspectiva(camera, ultimoEstado, ...)`, sobrescrevendo `camera` para a pose de chegada (`ultimoEstado`) **sem** chamar `ouvintePosSincronizacao` (`reaplicar` da Q4).
  - Ao parar após `sombra-leve` (`palco.ts:325-329`), `trocarDprCena` roda `redimensionar` → `reaplicar()` **antes**, e imediatamente depois `notificarQualidade()` (`palco.ts:327`) sobrescreve `camera` para a chegada antes do desenho final (`palco.ts:329`). Durante movimento em `sombra-leve` (`palco.ts:307`) também sobrescreve o quadro atual. Além disso, durante `trocarDprCena` (`palco.ts:306`) em viagem (`curva`), `reaplicar()` (`navegacao/index.ts:487-506`) replaneja `curva`, zera `iniV` e chama `aplicarEDesenhar()` recursivamente.
  - **Prova em navegador (`390×844 dpr 3`, `resumo-fase2.json` `q4CameraRace`):** com `window.__wrNavegacao.aproximarObra('tracefarm', true)`, ao simular movimento lento até `sombra-leve` e parar (`sinalizarMovimento(false)`), a câmera saltou de `[0.1469, -0.3113, 0.1031]` (foco na TraceFarm) para `[0.26, -0.22, 0.26]` (visão geral de chegada) enquanto a barra da Q4 ainda mostrava `< Voltar | TraceFarm`, gerando **`28,9843%`** (`858.642` px) de diferença entre `390-q4-obra-antes.png` e `390-q4-obra-pos-sombraLeve-parado.png`. O gate `qualidade-rodada.mjs` não detectou porque testa apenas na pose de chegada.
- **O que mudar:** Em `quarto.ts:518-522`, quando `aplicarSombraQualidade` mudar, atualizar apenas a luz e os uniformes de sombra (`luz.atualizar(...)` + `aplicarUniformesLuz(...)` em `uniformesBaseLuz` e `vitrines.uniformesLuz`) sem reescrever `camera`, ou só sincronizar câmera enquanto não houver navegação ativa (`!ouvintePosSincronizacao`). Na ligação Q4/palco, evitar desenho recursivo dentro de `reaplicar()` quando chamado durante `trocarDprCena`.

### 2. Limiar de recuperação `16,5 ms` é inatingível em aparelhos de `60 Hz` (`16,67 ms`) e lacunas residuais (`qualidade.ts:58,180`, `palco.ts:288-297,551`)
- **Evidência:**
  - `src/scripts/palco/qualidade.ts:58,180`: `LIMIAR_RECUPERACAO_MS = 16.5`, exigindo `dt <= 16.5 && med <= 16.5` em **todos** os quadros por `2.000 ms` (`else { iniEstavel = -1 }`). Como `qualRegistrarQuadro` mede intervalo entre timestamps (`t - ultMs`), em telas de **60 Hz** (Redmi Note 9S e iPhone 13 Chrome: `1000 / 60 = 16,67 ms > 16,5 ms`), qualquer único tick normal de 60 Hz zera `iniEstavel = -1`. A recuperação só passou no gate porque `qualidade-rodada.mjs:1250` injeta `t += 14`, e na inspeção deste PC porque o Chrome local roda a `120 Hz` (`medDt = 8,3 ms`).
  - `palco.ts:288-297` (`onPulso`): depende de o chamador executar `desenharAgora()` antes de agendar `requestAnimationFrame`; caso um chamador agende `rAF` antes de desenhar, `ultimoDtPulsoMs` fica defasado em 1 quadro (`<= 19,5 ms`) e `dtReal > ultimoDtPulsoMs + 2` descarta quadros lentos reais (`qualReiniciar()`).
  - `palco.ts:551` (`onVisibilityChange`): ao voltar de aba oculta após pausa durante os `50 ms` de assentamento, só chama `redimensionarAgora()` se `dprDiferente(resolverDpr(), dprAtual)` — em aparelho `dpr <= 1,5` (`dprCheio === dprMov`), `sombraLeve` (`2048`) ficaria ativa ao acordar.
- **O que mudar:** Ajustar `LIMIAR_RECUPERACAO_MS` para `~18` ms (compatível com vsync 60 Hz `16,7 ms`) tolerando jitter pontual de mediana em vez de zerar `iniEstavel` por 1 tick `> 16,5 ms`; documentar no contrato Q4/Q7 a ordem `desenharAgora()` antes de `requestAnimationFrame` (ou não reiniciar quando `desenhouDesdePulso` confirmar carga contínua); e incluir `obterQualidade().sombraLeve` na guarda de `onVisibilityChange` (`palco.ts:551`).

### 3. Salto de nitidez `2 → 3` após o pouso da entrada (`~4,41 s`), janela de `400 ms` no Redmi e ligação Q4 pendente (`modo-quarto.ts:318-320,415`, `qualidade.ts:62`)
- **Evidência:**
  - Na entrada `390×844 dpr 3`, a câmera/Passaporte pousam em `4,22 s` (`duracaoEntradaS = 1,62 s`), o header conclui em `4,34 s` (`logo-header.ts:9`), e o quadro único em `dpr 3` chega `~68 ms` depois (`~4,41 s`), quando a cena 3D já está imóvel há `~190 ms`. Sem clarão (`ΔmeanLum = 0,0438 sRGB`) e sem deslocamento (`bestShiftCenter = "0,0"`), mas com ganho de nitidez visível no recorte 4× da plaqueta `TraceFarm` (`0,8499%` px tela cheia, `maxLumDiff = 93,79 sRGB`, `4,9596%` no recorte `220×90` de `rodada-2/recorte-4x-plaqueta-2-25-3.png`) — olho atento percebe o "estalido" de nitidez no texto da plaqueta.
  - A janela de `400 ms` (`qualidade.ts:62`) evita quedas por engasgos curtos (`3×25 ms` / pico `250 ms`), mas num Redmi que realmente rode `dpr 2` a `25–50 ms/quadro` mantém os primeiros `~0,4 s` do arraste antes de aliviar para `dpr 1,5`.
  - A Q4 ainda não chama `sinalizarMovimento` nesta branch (folga de bytes `+2.016 / 2.048 B` gz, apenas `32 B` livres).
- **O que mudar:** Para o salto pós-entrada, a prova em `4×` mostrou que `2 → 2,5 → 3` não suaviza (`80%` do contraste fica no último passo `2,5 → 3`); ou mantém o comportamento autorizado pelo dono (1 quadro direto pós-`4,34 s` com validação em iPhone/Redmi reais), ou avalia no aparelho real se o estalido na plaqueta após `4,22 s` incomoda mais que encerrar a trava junto do fim do movimento 3D. Validar `400 ms` e `sinalizarMovimento` ligado na Q4 diretamente no Redmi Note 9S.

---

## 2. Checklist da Rodada 1 e Briefing (Fase 1)

| Item | Status | Arquivo:linha / Evidência |
|---|---|---|
| R1 Falha 1: Viewport Redmi `1081×2401` vs `1082×2402` (`1 px`) | **Atendida** | `palco.ts:197-221` (`vw = (fisicoW + 1e-3) / dprAtual`); `gl.VIEWPORT === canvas` e `0,0000%` (`0` px) roundtrip em `2,625`, `2,75`, `3` e `3,5`. |
| R1 Falha 2: Queda irreversível e sombra `2048` parado | **Atendida** (na pose de chegada) | `qualidade.ts:62,162-177,209` (`400 ms` antes da 1ª queda; `sombraLeve = ativo && emMovimento && nivel >= 2`); `luz.ts:186-190,302-326`; parado restaura `4096 + momentos` (`0,0000%`, `0` compilações). |
| R1 Falha 3a: `webglcontextrestored` nos `50 ms` | **Atendida** | `palco.ts:447-461,587-597` (`restaurarCena` recalcula `resolverDpr(cw, ch)`); validado em `390×844` e `412×915 dpr 2,625`. |
| R1 Falha 3b: `pausar()` / Exposição / `retomar()` | **Atendida** | `palco.ts:463-498` limpa `emMovimentoPalco` e `qualDefinirMov(false)`; `retomar()` volta em `dprCheio` + `4096 + momentos` (`0` draws na Exposição). |
| R1 Falha 3c: Notebook touch `<= 500 px` | **Atendida** | `qualidade.ts:67-70` exige `(pointer: coarse) and (hover: none)`; `400×700` com `maxTouchPoints=10` fica `ativo: false`. |
| R1 Falha 3d: Lacunas de `20–500 ms` sem rAF | **Atendida** (com ordem draw→rAF) | `palco.ts:161-173,285-298` (`onPulso` reinicia janela em pausas ociosas `25..480 ms`). |
| Briefing: Escopo `<= 500 px` + desktop intacto | **Atendida** | `qualidade.ts:67-70`; `1440×900`, `1920×1080 dpr 1,25`, `400×700` = `0` trocas e `0,0000%` diff vs `09fddc4`. |
| Briefing: Entrada `4,3 s` sem troca no meio (`dpr 2`) | **Atendida** | `modo-quarto.ts:186,198,415`, `quarto.ts:565-567`; splash `[780]` + descida `[780]` sem troca e `0` GL ops. |
| Briefing: Recuperação `2 s` sem zigue-zague | **Parcial** | Não faz zigue-zague (`!recuperacoes` limita a 1/sessão em `qualidade.ts:180,221`), mas `LIMIAR_RECUPERACAO_MS = 16.5` impede recuperação em `60 Hz` (`16,67 ms`). |
| Briefing: Contrato Q4 (`sinalizarMovimento`) | **Parcial** | Interface pequena e clara (`quarto.ts:116`, `notas.md` §3), porém quebrada quando `sombra-leve` alterna com câmera fora da chegada (Falha 1). |
| Briefing: Teto `<= 2.048 B` gz na home | **Atendida** | `+2.016 B` gz (`270.676 → 272.692 B` gz, folga `32 B`; sem chunks fantasma excluídos). |
| Gate `qualidade-rodada.mjs` (real vs mock) | **Parcial** | Exercita produto real (`desenharComTempo` chama `palco`/`qualidade`/`luz` reais, controles `09fddc4`/`ab459e9` reais, 4 sabotagens reais), porém não testa fronteiras exatas (`20,0`, `28,0`, `16,67 ms` 60 Hz), nem câmera movida pela Q4 durante `sombra-leve`. |
| `q5 7/12` e `q3 10/12` vs `09fddc4` | **Confirmado** | Todas as reprovações já vêm da `09fddc4` (ou anterior): Q3 `X4000` (`materiais.ts`) + `modoQuarto.gz` (`46.783 > 43.630` pré-`09fddc4`); Q5 `bytes`, `ida-1` frio, `canvasDepoisDaVolta` (Q4 `definirDestaque` ao focar na volta em `09fddc4`), e `Base*.js` (`44 B`) dividido em `rotas.*.js` (`18.604 B`) após merge Q4 em `09fddc4`. |

---

## 3. Veredito do gate e inspeção Fase 2

- **`node tools/gauntlet/qualidade-rodada.mjs 2` (1× na porta `4425`, saída em scratch):** **`16/16 PASS` em `382,5 s`** (`commitHead: "d2e350c"`, `+2.016 B` gz, desktop `0,0000%` diff, controle `09fddc4` FAIL, controle `ab459e9` FAIL nos 3 itens novos, `4/4` sabotagens FAIL, `0` erros JS/console/WebGL novos).
- **Inspeção dirigida (`critica-r2-fase2.mjs`, Chrome D3D11, `waitUntil: 'load'`, RAM inicial `1,60 GB`):**
  - `390×844 dpr 3`: entrada `780×1688 → 1170×2532` (`0,8499%`, `0` clarão, `bestShift: "0,0"`, nitidez da plaqueta TraceFarm visível no recorte 4×); roundtrip `cheio → mov-2 → mov-1.5 → sombra-leve → cheio` = `0,0000%` (`0` px), penumbra 4-MSM restaurada no pedestal; Exposição `pausado=true`, `0` draws, volta `1170×2532` (`splashExecucoes = 1`); **Q4 race em TraceFarm** = `28,9843%` diff (`camera` voltou para entrada).
  - `412×915 dpr 2,625` (Redmi): `1081×2401` (`cheio`), `824×1830` (`mov-2`), `618×1372` (`mov-1.5`), `gl.VIEWPORT === canvas` e `gl.SCISSOR_BOX === canvas` em todos os degraus e após `webglcontextlost` nos `50 ms`, roundtrip = **`0,0000%`** (`0` px, `bestShift: "0,0"`).
  - `844×390 dpr 3`: `2532×1170 → 1688×780 → 1266×585 → 2532×1170` = **`0,0000%`**; rotação em `sombra-leve` (`585×1266 → 1266×585 → 2532×1170 → 1170×2532`) = **`0,0000%`**; rotação pausada na Exposição volta em `1170×2532` + `4096 + momentos`.
  - `1440×900` sem toque: `ativo: false`, `0` trocas, `4096 + momentos`, **`0,0000%`** diff.
  - Dobrável `480×800 → 700×800` em `sombra-leve`: desativa modo celular e restaura `4096 + momentos`.

---

## 4. O que só o celular real prova

1. **Fluidez real (FPS / p95 / pior quadro) na Adreno 618 (Redmi Note 9S) e A15 (iPhone 13) com as 4 Vitrines:** validar se `dpr 2` na descida e `2 → 1,5 → 2048` com Q4 ligada tiram o Redmi dos `32,2 fps` (`83,5 ms`) e se `400 ms` antes da 1ª queda não parecem lentos demais com dedo real.
2. **Percepção humana em OLED real (`60/120 Hz`):** julgar ao vivo se o estalido de nitidez `2 → 3` na plaqueta `TraceFarm` (`~4,41 s`, pós-pouso em `4,22 s`) ou trocas `2 ↔ 1,5` durante viagem/arraste chamam atenção do visitante, e confirmar se a recuperação funciona a `60 Hz` após corrigir `16,5 ms`.
3. **Eventos reais de SO e térmico prolongado:** `visibilitychange` (troca de app/bloqueio de tela durante assentamento de `50 ms`), `bfcache` em iOS Safari/Android Chrome, gesto de voltar, e estabilidade de memória/temperatura em uso prolongado.
