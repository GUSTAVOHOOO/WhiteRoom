# Q5 — Rotas com o 3D vivo (Rodada 1)

Porta `4424` · build de produção (`dist/`) · desktop `1440×900 dpr 1` e mobile `390×844 dpr 3`.

## Tabela PASS / FAIL

| Critério | Status | Medida |
|---|---|---|
| 1. 20 idas e voltas (canvas, contexto, 0 compilações, CPU 4x) | **FAIL** | desk pior `199,7 ms` (med `8,3 ms`, p95 `8,4 ms`) · mob pior `124,9 ms` (med `8,3 ms`, p95 `8,4 ms`; chegou a `58,3 ms` PASS com máquina mais livre) · compilações+ `0` · perdas `0` · draws Exposição `0` · memória e ouvintes estáveis |
| 2–3. Cancelamentos, histórico, Esc, bordas | **PASS** | duplo clique, voltar no meio, avançar, 2x voltar, Esc, `#hash`, reload, nova aba, sem `<main>`, erro rede, reduzido (`122 ms`); após cada cancelamento página montada, focada, sem `inert` e clicável |
| 4. Splash com e sem Navigation API | **PASS** | com API `true` · sem API `true` (0 repetições na volta, bfcache `persisted` OK, reload na home repete, link direto só barra) |
| 5. Link direto 3G lento + volta <= 50 ms (CPU 1x) | **PASS** | `h1` visível em `708 ms` antes de qualquer byte do Three (`2386 ms`) · volta 1x `33,3 ms` (<= 50 ms) · 0 splash |
| 6. Canvas depois da volta (0,0% diff) | **PASS** | normal `0%` · aba oculta `0%` · rotação `0%` · contexto perdido `0%` |
| 7. 404 sem injeção XSS | **PASS** | 0 `<img>` injetados, `textContent` literal em SPA e carga direta |
| 8. Sem JS e sem WebGL + metadados | **PASS** | noJS `true` · noWebGL `true` · 6/6 títulos e descrições próprios · `lang="pt-BR"` |
| 9. Bytes (home <= +8 KB gz, Obra sem Three) | **PASS** | home crítico `+7.581 B` · home total 3D `+8.024 B` (<= `8.192 B`) · Obra `14.999 B` (0 bytes de Three) |
| 10. Sabotagens 4/4 detectadas | **PASS** | recriar canvas, repetir splash, desmonte precoce e `innerHTML` no 404 reprovam |
| 11. Regressão (`q1`, `q2`, `q3`, `q23`, `t6`) | **PENDENTE** | não executada nesta sessão por teto de 45% de contexto (ver `estado.md`) |
| Console limpo | **PASS** | 0 erros JS/WebGL |
| Artefatos <= 5 MB | **PASS** | `0,34 MB` |

## Inspeção visual em tamanho cheio

Conferidas todas as capturas em tamanho cheio:
- `folha-ida.png` e `folha-volta.png`: Quarto pousado esmaece limpo para o papel `#fafaf8` e Exposição aparece; na volta, Quarto reaparece idêntico, sem clarão, sem canvas branco e sem salto de câmera.
- `folha-cancelamento.png`: cancelamento no meio da ida restaura imediatamente o Quarto vivo.
- `exposicao-1440x900.png` e `exposicao-390x844.png`: casca limpa (`h1` sem anel de foco visual indesejado, "Exposição em preparação", "Voltar ao Quarto" e "Próxima Obra" >= 44 px).
- `pagina-404.png`: caminho literal escapado via `textContent`, sem injeção.
