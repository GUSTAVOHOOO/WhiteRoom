# P3: rotas com o 3D vivo — estado da rodada 1

Protótipo descartável em `/prototipo-p3/` para validar se o `<canvas>` WebGL sobrevive entre páginas Astro reais com o mesmo contexto, sem engasgar e sem repetir a splash na volta ao Quarto.

## Arquitetura construída

- **Layout único** (`src/layouts/PrototipoP3.astro`, sem alterar `Base.astro`): `<canvas id="p3-canvas">` fixo e imóvel no DOM (`aria-hidden="true"`), `<header>` opaco sem `backdrop-filter`, `<div id="p3-anuncio" aria-live="polite">`, `<main id="p3-conteudo">` trocável e `<aside id="p3-guia-overlay">` persistente para o roteiro móvel.
- **Páginas estáticas reais**: Quarto (`/prototipo-p3/`), 4 Obras (`/prototipo-p3/obras/tracefarm/`, `pde/`, `setac2/`, `clipes/`), `/prototipo-p3/404/`, `/prototipo-p3/sem-main/` e `/prototipo-p3/teste/`.
- **Palco 3D** (`src/scripts/prototipo-p3/palco.ts`): Quarto cinza com Paredes do fundo, 4 Vitrines com vidro leve (sem `transmission`), Passagem GSAP de 1,8 s na 1ª visita (linha da aresta do vidro + cor do piso) e 1 s na repetição, Passagem inversa curta na volta, pré-compilação de shaders atrás da splash (`renderer.compile`), pausa em `pagehide`/`visibilitychange`, retomada em `pageshow` e recuperação de `webglcontextlost`/`webglcontextrestored`.
- **Roteador próprio** (`src/scripts/prototipo-p3/rota.ts`): escuta `window.navigation` (`navigate` + `intercept` com `focusReset: 'manual'` e `scroll: 'after-transition'`), dispara a Passagem no clique em paralelo ao `fetch` + parse, limpa a Exposição anterior (`exposicao.ts`: `gsap.context().revert()`, `ScrollTrigger`, ouvintes e temporizadores) antes da troca e foca `h1` (ou o link da Obra ao voltar). Cobre `#hash`, modificadores/`target`, 404, destino sem `<main>`, erro de rede, cliques rápidos, Voltar no meio da Passagem, `hasUAVisualTransition` e tecla `Escape`.
- **Splash e link direto** (`src/scripts/prototipo-p3/splash.ts`): splash falsa de 1 s só na entrada pela home; link direto de Obra mostra só barra de carregamento; `sessionStorage` + `pageshow.persisted` impedem repetição na volta.
- **Roteiro no aparelho** (`/prototipo-p3/teste/` + `teste.ts`): 6 passos em letra grande com detecção automática, modo automático de 20 idas e voltas com contador, resumo em português, botão "Copiar resultado" e cartão verde/vermelho em `<canvas>` para print.

## Alternativa sem Navigation API recomendada

Medimos `?rota=carga` e `?rota=push` sem `window.navigation` no Chromium:
- **`?rota=carga`** (padrão recomendado): carga completa nativa com marca em `sessionStorage` (`wr_p3_voltar_sem_splash`) que pulou a splash na volta (`splashNaVolta=0`). Perde continuidade 3D na troca, mas zera risco de histórico/Voltar quebrado em navegadores antigos e mantém código mínimo (alinhado ao ADR 0004).
- **`?rota=push`**: `pushState` síncrono no clique + `popstate` manteve o `<canvas>` vivo, restaurou `scrollY` (320 px) e ficou em `49,9 ms` no pior quadro em CPU 4x. Exige gerir mapa de rolagem à mão e ainda precisa validação de gesto nativo em iOS antigo.

**Recomendação**: manter **`?rota=carga`** como fallback padrão (Navigation API já cobre Chrome 105+, Firefox 147+ e Safari 26.2+) e só promover `?rota=push` se o iPhone 13 real estiver sem Navigation API e aprovar o gesto de voltar nele.

## Tabela do gate (`tools/gauntlet/p3-rodada.mjs`, porta 4410, build de produção)

`npm run check`: **PASS** (0 erros) · `npm run build`: **PASS** (0 erros) · Evidências em `docs/gauntlet/p3/rodada-1/` (**744,1 KB**, limite 4 MB).

| Critério | Chromium (`chromium-1254`, D3D11) | Firefox | WebKit |
|---|---|---|---|
| 20 idas e voltas (mesmo `<canvas>` e `contextoId`, 0 perdas, 40 limpezas, 0 ScrollTriggers vazados) | **PASS** (pior 33,2 ms, scroll 340 px) | NÃO INSTALADO | NÃO INSTALADO |
| Voltar nunca sai do site | **PASS** (20/20 em `/prototipo-p3/`) | NÃO INSTALADO | NÃO INSTALADO |
| CPU 4x sem quadro > 100 ms | **PASS** (pior 91,4 ms, `>100ms=0`) | NÃO INSTALADO | NÃO INSTALADO |
| bfcache (`pageshow.persisted`, `waitUntil: 'commit'`) | **PASS** (`persisted=true`, mesmo ID) | NÃO INSTALADO | NÃO INSTALADO |
| Clique duplo em Obras diferentes termina na última | **PASS** (SETAC², 2 canceladas) | NÃO INSTALADO | NÃO INSTALADO |
| Voltar no meio da Passagem | **PASS** (`main.inert=false`, mesmo ID) | NÃO INSTALADO | NÃO INSTALADO |
| Link direto para Obra (sem splash, só barra) | **PASS** (`splash=0`, barra ativa) | NÃO INSTALADO | NÃO INSTALADO |
| Movimento reduzido | **PASS** (276 ms, sem trajeto longo) | NÃO INSTALADO | NÃO INSTALADO |
| Perda de contexto WebGL forçada volta sozinha | **PASS** (restaurou em 193 ms) | NÃO INSTALADO | NÃO INSTALADO |
| Leitura com teclado (`h1`, `aria-live`, `Escape`) | **PASS** | NÃO INSTALADO | NÃO INSTALADO |
| Bordas 1.3 (`#hash`, 404 vivo, rotação, rede, sem `<main>`) | **PASS** | NÃO INSTALADO | NÃO INSTALADO |
| Sem API: `?rota=carga` (volta sem repetir splash) | **PASS** (`puladaPorVolta=true`) | NÃO INSTALADO | NÃO INSTALADO |
| Sem API: `?rota=push` (3D vivo + scroll + CPU 4x) | **PASS** (pior 49,9 ms, scroll 320 px) | NÃO INSTALADO | NÃO INSTALADO |
| Sabotagem 1: recriar `<canvas>` na troca | **FAIL** (sabotagem detectada) | — | — |
| Sabotagem 2: repetir splash na volta | **FAIL** (sabotagem detectada) | — | — |

*Nota*: Firefox e WebKit não têm binários instalados no cache local do Playwright (`%LOCALAPPDATA%\ms-playwright`) e não foram baixados conforme regra.

## O que só o aparelho real responde (iPhone 13 e Redmi Note 9S)

1. **iPhone 13 (Safari e Chrome/WKWebView)**: se a versão de iOS do aparelho já expõe `window.navigation`; se o gesto de deslizar da borda esquerda dispara `hasUAVisualTransition`, mantém o site aberto (sem reproduzir o bug #18377) e não deixa o `<canvas>` em branco após compor; comportamento real de bfcache e barra de endereço retrátil.
2. **Bloqueio de tela e troca de app**: se iOS/Android descartam ou pausam o contexto WebGL ao bloquear por 3–30 s e se `webglcontextrestored` devolve o desenho sem tela branca.
3. **Redmi Note 9S (Chrome)**: tempo real de quadro na GPU Adreno 618 durante 20 idas e voltas (CPU 4x de desktop não equivale a fill-rate e banda de memória móvel).
4. **Rotação física** retrato ↔ paisagem com barra de navegação móvel e redimensionamento do `<canvas>`.

## Como rodar por túnel (para o orquestrador)

```bash
npm run build
npx astro preview --host 0.0.0.0 --port 4410
```

Expor `http://127.0.0.1:4410` pelo túnel escolhido pelo orquestrador e enviar ao dono o link `<url-do-tunel>/prototipo-p3/teste/` (para testar a alternativa sem API: `?rota=carga` ou `?rota=push`). Pedir ao dono para rodar primeiro **"Toque em Começar"** (~2 min) e depois **"Modo automático: 20 idas e voltas sozinho"**, tirando print do cartão verde/vermelho ou tocando em **"Copiar resultado"**.

## Evidências visuais (`docs/gauntlet/p3/rodada-1/`)

- `folha-contato-passagem.png`: 6 instantes determinísticos (`t = 0.0` a `1.0`) da Passagem da TraceFarm.
- `roteiro-01-inicio-390x844.png` a `roteiro-04-resultado-390x844.png`: fluxo completo do roteiro móvel e cartão final `APROVADO`.
