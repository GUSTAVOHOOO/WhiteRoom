# TraceFarm — Ficha Técnica Conferida

Conferida diretamente no `package.json`, `package-lock.json` e no código-fonte da árvore de trabalho local mais recente (`C:/Users/Windows 11/tracesite/P-gina-Institucional-Trace-Farm`, estado de 04/11/2026), além de verificação ao vivo em `https://www.tracefarm.com.br` (`dfadecf`, 21/09/2026). **Nenhum trecho de código, segredo ou chave é reproduzido aqui.**

## 1. Comparação entre versões
- **`HEAD` local** (`dfadecf2`, 21/09/2026), **`GUSTAVOHOOO/trace-webpage` no GitHub** (`origin/main`, `dfadecf2`) e o **site no ar** (`https://www.tracefarm.com.br`) estão exatamente na mesma revisão publicada.
- A **árvore de trabalho local** (52 arquivos alterados/novos até **04/11/2026**) é a **versão mais nova**: traz a auditoria UI/UX (`docs/design-audit-2026-11-04/`) e as rodadas de correção em andamento (`fix-home`, `fix-shell`, `fix-internal`), mantendo a arquitetura e rejeitando o experimento `/prototype`.

## 2. Stack declarada vs. realmente em uso

| Camada | Pacote / Recurso (`package.json` / código) | Versão conferida | Uso real verificado no código |
|---|---|---|---|
| Framework web | `next` | `16.2.11` | App Router com 6 rotas estáticas (`/` e 5 páginas secundárias), metadados dinâmicos, `opengraph-image.tsx`, `robots.ts`, `sitemap.ts`, `llms.txt/route.ts` e headers de segurança em `next.config.ts` |
| Interface | `react`, `react-dom` | `19.2.4` | Componentes Server por padrão; Client Components apenas onde há estado, canvas, scroll ou consentimento (`SiteHeader`, `PassportScrollAnimation`, `JourneyProgress`, `JourneyStageItem`, `MobileScheduleDock`, `ConsentBanner`, `ConsentGatedAnalytics`, `CookiePreferencesButton`, `ShellFocusGuard`, `TrackedScheduleLink`) |
| Linguagem | `typescript` (`strict: true`) | `^5` (target ES2017) | Tipagem estrita em todo o `src/` (`tsconfig.json`) |
| Estilo | CSS Modules + CSS Custom Properties (`globals.css`) | Nativo do Next.js (override `postcss` `8.5.12`) | 100% CSS próprio por componente + tokens globais. **Não usa Tailwind CSS** |
| Tipografia | `next/font/google` (`Bitter` e `Archivo`) | Variáveis (`wght` 100–900; `Archivo` também `wdth` 62–125) | Auto-hospedadas em build pelo Next.js com `display: swap` e fallback métrico |
| Animação do passaporte | Canvas 2D nativo (`PassportScrollAnimation.tsx`) + `framer-motion` (`useReducedMotion`) | `framer-motion` `^12.42.2` | Sequência de 57 quadros WebP (`1280×720`, 1.533,4 KB totais) sincronizada com a rolagem na hero (`visualViewport` + `ResizeObserver` + DPR máximo 2 + pré-carga em fila `[0, 56, 1..55]` com concorrência 4); em `prefers-reduced-motion`, exibe imagem estática do quadro final (`frame-56`) |
| Animações de página | `framer-motion` + CSS Scroll-Driven (`animation-timeline: view()`) | Nativo CSS + `framer-motion` `^12.42.2` | `MotionConfig reducedMotion="user"` global (`MotionProvider.tsx`); barra de progresso da jornada via `useScroll`/`useTransform` (`JourneyProgress.tsx`); revelação de painéis via `animation-timeline: view()` (`MarketContext` e `ValidationEvidence`) |
| Imagens e otimização | `next/image` (override `sharp` `0.35.3`) | Next built-in (`qualities: [75, 90, 100]`) | Carregamento prioritário no logo e quadro 0; `loading="lazy"` nas imagens abaixo da dobra |
| Ícones | `lucide-react` | `^1.26.0` | Importado em 4 componentes apenas para 3 ícones (`Menu`, `X`, `ExternalLink`) |
| Analytics e consentimento | `@next/third-parties` (`GoogleAnalytics`) + módulo próprio `consent.ts` | `^16.3.3` | Consent Mode v2 iniciado negado por padrão antes de qualquer requisição externa; só injeta analytics após aceite explícito. A versão local de 04/11 adiciona revogação pelo rodapé e limita o aceite a `analytics_storage` |
| Motor 3D | *Nenhum* | — | **Não usa Three.js nem WebGL.** Todo efeito visual do site é 2D (Canvas + SVG + CSS) |
| Qualidade e testes (`devDependencies`) | `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `@playwright/test`, `@axe-core/playwright`, `eslint`, `eslint-config-next` | Vitest `^4.1.10`, Playwright `^1.61.1`, Axe `^4.12.1`, ESLint `^9` | 21 arquivos de teste unitário/componente em `src/` e 5 suítes E2E/acessibilidade em `tests/` (incluindo checagem WCAG AA com axe-core) |
| Runtime | Node.js | `>= 20.19.0` | Declarado em `package.json` |

## 3. Segurança, SEO/GEO e métricas observadas
- **Headers HTTP (`next.config.ts`, commit `bf954e3`):** `Content-Security-Policy` restritiva (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`, `upgrade-insecure-requests`), `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` desligando câmera, microfone e geolocalização.
- **Descoberta e dados estruturados:** `robots.ts` liberado com sitemap automático; `sitemap.ts` deriva `lastModified` do histórico `git log`; `llms.txt` gera índice em texto limpo; esquemas JSON-LD cobrem organização, site, serviço, equipe, FAQ, artigos e contato (sem segredos ou dados privados de produção agrícola).
- **Medição observada no site no ar (`https://www.tracefarm.com.br`, `1440×900`, 25/11/2026):** carregamento completo da home disparou 76 requisições e ~1.645 KB somados nos cabeçalhos `Content-Length` (puxados pelos 57 quadros WebP carregados após a primeira dobra), com altura total de `10.975 px`. O `README.md` do site registra LCP mobile em torno de `2,85 s` (`328,9 KB` de transferência inicial), Accessibility `100` e CLS `0`.

## 4. Resumo publicável para o Cap. 5 da Exposição
- **Aprovado publicar (sem código nem segredos):** Next.js 16, React 19, TypeScript, CSS Modules, Canvas 2D com 57 quadros WebP guiados pela rolagem, Framer Motion + animações CSS por rolagem com suporte real a movimento reduzido, fontes Bitter e Archivo (OFL), Consent Mode v2 e dados estruturados (JSON-LD + `llms.txt`).
