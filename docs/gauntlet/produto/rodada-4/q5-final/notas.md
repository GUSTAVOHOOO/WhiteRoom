# Q5 — Rotas com o 3D vivo (Rodada 4)

Porta `4532` · build de produção (`dist/`) · desktop `1440×900 dpr 1` e mobile `390×844 dpr 3`.

## Tabela PASS / FAIL

| Critério | Status | Medida |
|---|---|---|
| 1. 20 idas e voltas (canvas, contexto, 0 compilações, CPU 4x) | **FAIL** | desk pior `465.9 ms` (ida-0 `465.9 ms`, med `8.3 ms`, p95 `16.7 ms`) · mob pior `499.1 ms` (ida-0 `499.1 ms`, med `8.3 ms`, p95 `16.7 ms`) · compilações+ `0` · perdas `0` · draws Exposição `0` |
| 2–3. Cancelamentos, corridas, modos especiais, bordas | **PASS** | duplo clique, voltar no meio, avançar, 2x voltar, Esc, `#hash`, reload, nova aba, sem `<main>`, erro rede, reduzido (`125 ms`), `/?quarto=parado`=true, `/?vazio`=true, abort-await=true, pageshow-mid=true |
| 4. Splash com e sem Navigation API (bfcache real) | **PASS** | com API `true` (bfcache real `persisted=true`) · sem API `true` (0 repetições na volta, reload repete) |
| 5. Link direto 3G lento + volta <= 50 ms (CPU 1x) | **PASS** | `h1` em `781 ms` antes de Three (`4794 ms`) · volta 1x `24.9 ms` |
| 6. Canvas depois da volta (0,0% diff) | **PASS** | normal `0%` · aba/CDP `0%` (visReal=`false`) · rotação mantida 900×600 `0%` · contexto perdido `0%` |
| 7. 404 sem injeção XSS | **PASS** | 0 `<img>` injetados, `textContent` literal em SPA e carga direta |
| 8. Sem JS e sem WebGL + metadados | **PASS** | noJS `true` · noWebGL `true` · 6/6 títulos e descrições próprios |
| 8b. Header na Passagem (salto 0 px em opacity > 0,02) | **PASS** | 1440×900 `0 px` (antes `7.5 px`) · 844×390 `0 px` (antes `160 px`) |
| 9. Bytes (home <= +8 KB gz, Obra sem Three) | **FAIL** | home crítico `+9744 B` · home total 3D `+23654 B` · Obra `25749 B` (sem Three) |
| 10. Sabotagens reais 4/4 reprovadas | **PASS** | mutações reais via rota interceptada: canvas, splash, desmonte precoce e `innerHTML` no 404 reprovam |
| Console limpo | **PASS** | 0 erros |

## Artefatos visuais

- `folha-ida.png`: 6 quadros da Passagem neutra (Quarto → TraceFarm)
- `folha-volta.png`: 6 quadros da Passagem neutra (TraceFarm → Quarto)
- `folha-cancelamento.png`: 6 quadros de cancelamento no meio da Passagem
- `exposicao-1440x900.png` e `exposicao-390x844.png`: casca da Exposição nos dois formatos
- `pagina-404.png`: página 404 real com caminho seguro em `textContent`

## Limitações de ambiente (sem prova)

- Chromium headless não emite visibilitychange real para hidden (nem 2ª aba, nem Browser.setWindowBounds minimized, nem Page.setWebLifecycleState); ciclo CDP frozen→active + 0,0% diff validado, mas visibilitychange real ficou sem prova em headless
