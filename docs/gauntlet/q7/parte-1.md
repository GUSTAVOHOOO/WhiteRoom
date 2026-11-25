# Q7 — Parte 1 (núcleo puro, RelogioSol isolado e prova visual)

- **Branch:** `GUSTAVOHOOO/galeria-q7-hora` (base `9e02cfa`, sem editar arquivos existentes em `src/scripts/quarto/`, `src/scripts/rotas/`, `src/scripts/palco/` nem `Header.astro`).
- **Folhas visuais:** `C:/Users/Windows 11/Documents/WhiteRoom/ideias/q7-p1/`:
  - `climas-1440x900.png` (4 climas lado a lado em 1440×900)
  - `climas-390x844.png` (4 climas lado a lado em 390×844 dpr 3)
  - `recorte-vitrines-noite.png` (Vitrines acesas + sombra lunar W/R às 23:00)
  - `ciclo-24h-1440x900.png` (grade 6×4 com 24 amostras horárias)
  - `relogio-sol-aberto-fechado.png` (RelogioSol fechado e aberto em desktop 1440 e celular 390)

## Tabela PASS / FAIL (Gate parcial `tools/gauntlet/q7-rodada.mjs`)

| Item do briefing | Status | Controle negativo | Evidência medida |
| --- | --- | --- | --- |
| 1. Check, build, 0 erros console/WebGL, 0 geolocation | **PASS** | **PASS** (spy geolocation dispara FAIL) | `astro check` 0 erros/0 warnings; 6/6 testes unitários; `teste-q7-relogio` ausente de `dist/`; 0 erros console; 0 refs/chamadas geolocation |
| 2. 4 climas e `t=0` (parcial na P1: `12:30` P1 + `23:00` via injeção) | **PASS** (parcial) | **PASS** (base pré-Q7 dá `0,00%` entre 12:30 e 23:00) | `12:30` diff vs P1 = `0,0000%`; `23:00` paredes `161,5 sRGB` (`B-R +19,4`), piso Δ `53,3 sRGB`, Vitrines spread `6,74%` (`t=0` em runtime fica para Parte 2; mistura matemática testada em unidade) |
| 3. Continuidade 24 h (`00:00`–`23:00` + `23:55`→`00:05`) | **PASS** | **PASS** (salto sabotado `64,44 sRGB > 18`) | Max Δ/h paredes `14,44 sRGB` (`<= 18`), quadro `11,38 sRGB`, `23:55→00:05` = `0,01 sRGB` |
| 4. RelogioSol + arraste CPU 4× + 0 shaders + 0 renders + bytes | **PASS** | **PASS** (base tem `0` relógios; alvo <44 px / shader>0 / render>0 reprovam) | Sem JS invisível (`hidden`, `0×0`); celular alvos `>= 44×44 px` (gatilho `44×44`, slider `332×44`, Agora `51×44`, × `44×44`); arraste, teclado, Agora e evento externo OK; CPU 4× pior quadro `9,0 ms` (média `7,56 ms <= 50 ms`); `0` compilações shader; `0` renders/s após 350 ms; previstos `5.720 B gz <= 6.144 B` |

## Luminâncias e contrastes nos quatro climas (`docs/gauntlet/q7/captura-metricas.json`)

### Desktop 1440×900 (dpr 1)

| Clima | Az / El | Paredes (Lum / B−R sRGB) | Piso (p10 → p90 / Δ sombra) | Vitrines (TraceFarm / Clipes / PDE / SETAC²) | Spread Vitrines |
| --- | --- | --- | --- | --- | --- |
| `08:00` Manhã | 41° / 36° | `223,5` / `+9,7` | `164,9 → 235,9` / **`71,0`** | `188,6` / `174,3` / `180,3` / `175,6` | `8,0%` |
| `12:30` Meio-dia (P1) | 51° / 41° | `225,7` / `+0,7` | `175,4 → 245,9` / **`70,5`** | `193,2` / `182,9` / `178,1` / `189,9` | `8,1%` |
| `17:45` Fim de tarde | 59° / 33° | `215,7` / `-6,6` | `163,6 → 222,6` / **`59,0`** | `190,6` / `171,3` / `187,7` / `174,7` | `10,9%` |
| `23:00` Noite branca | 49° / 39° | `161,5` / `+19,4` | `140,8 → 194,0` / **`53,2`** | `183,0` / `178,6` / `171,0` / `177,4` | `6,8%` |

### Celular 390×844 (dpr 3)

| Clima | Paredes (Lum / B−R sRGB) | Piso (p10 → p90 / Δ sombra) | TraceFarm / SETAC² (visíveis) |
| --- | --- | --- | --- |
| `08:00` Manhã | `227,2` / `+8,3` | `160,8 → 235,5` / **`74,7`** | `188,2` / `175,6` |
| `12:30` Meio-dia (P1) | `228,7` / `-1,0` | `182,8 → 247,6` / **`64,8`** | `192,8` / `189,8` |
| `17:45` Fim de tarde | `221,2` / `-10,4` | `162,7 → 225,2` / **`62,5`** | `190,1` / `174,5` |
| `23:00` Noite branca | `165,6` / `+19,0` | `142,2 → 202,4` / **`60,2`** | `182,5` / `178,3` |

## Orçamento em bytes previstos (teto `6.144 B` gzip)
- JS de produto (`hora-dia.ts` completo + `relogio-sol.ts`, build Vite sem harness de teste): `~4.093 B` gz (`4.573 B` gz com harness de teste).
- `RelogioSol.html` (delta incremental em `dist/index.html`): `596 B` gz.
- `RelogioSol.css` (delta incremental em `global.css`): `551 B` gz.
- Cola estimada da Parte 2: `480 B` gz.
- **Total previsto:** **`5.720 B` gz** (`424 B` de margem sob o teto de `6 KB`).

## Lacunas dos ganchos atuais documentadas para a Parte 2
1. `src/scripts/quarto/porta.ts` (`sincronizarEntrada`): folha `#e7e8ea` e plaqueta usam `MeshBasicMaterial` e ignoram `estadoLuz`, destacando-se como retângulo claro às `23:00`. Correção mínima de ~6 linhas na Parte 2.
2. `src/scripts/quarto/vitrines/index.ts` (`aplicarLayoutEPosicoes`): atualiza só `barras.uniforms.uDirLuz`, sem `uCorSol`/`uCorCeu` (~3 linhas na Parte 2).
3. `src/scripts/quarto/quarto.ts` (`sincronizarCena`): precisa aplicar `misturarChegadaHoraDia` durante `t ∈ [0, 1,5]` s para interpolar da splash até a hora real mantendo `t = 0` idêntico à `0981091`.

## 3 maiores fraquezas atuais
1. **Porta "Contato" clara demais às `23:00`:** visível nas folhas `climas-1440x900.png` e `climas-390x844.png` porque `porta.ts` não foi editado na Parte 1 (receita pronta em `ligacao.md`).
2. **Margem justa no teto de `6 KB` gzip (`5.720 / 6.144 B`):** embora conservadora (mede chunk isolado), se a Parte 2 adicionar mais de ~900 B de cola precisará enxugar `PERFIS_VIT` em `hora-dia.ts` (~550 B economizáveis) ou lazy-carregar o controlador do slider ao abrir o popover.
3. **Sem prova integrada da chegada `t = 0..1,5 s` no renderer real nem contraste da navbar sobre a parede noturna:** a mistura `0..1,5 s` está provada só em testes de unidade e o `RelogioSol` foi validado em página isolada fora de `dist/`; ambos só podem ser fechados no gate completo da Parte 2 após rebase em Q24 + Qualidade + Q6.
