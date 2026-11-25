# TraceFarm — Conversa da Fase 4 (atualizada em 2026-11-25)

Registro das respostas recebidas do dono em 2026-11-25 e das poucas decisões que ainda pertencem exclusivamente a ele. Os detalhes conferidos no site e no repositório estão em [`quem-e.md`](./quem-e.md), [`assets.md`](./assets.md), [`ficha.md`](./ficha.md) e [`exposicao.md`](./exposicao.md).

## Já respondido ou decidido

### Respostas prévias mantidas
- **Aprovação geral de base** (*"eu aprovo tudo"*): confirmados o guia low-poly (`docs/guia-low-poly.md`), as 5 peças da Vitrine (com **canto reto** no Passaporte, pouso calmo e `#FFE100` em até 14% da copa do ipê), a **Passagem do Passaporte** e a regra regional de **citar só o oeste do Paraná** (sem nome de cooperativa ou produtor real).
- **Decisões de acabamento e arquitetura assumidas pela equipe (D1, D2, D4, D5, D6, D13, D14 da conversa anterior):**
  - **D1 / D2:** fechar vizinhança A3 no estilo A4 (`0,55% H` chanfro, sem folga raiz×arbusto) e manter só o Passaporte flutuando lento em repouso + janela da Casa do Mel acendendo no foco (opção **A**).
  - **D4 / D5 / D6:** Passagem com linha `#FFE100` + planos verde-mata em degraus (`1,8 s` na 1ª entrada; `0,9 s` no Menu/repetidas) e canvas parado atrás da leitura em HTML (`0` draws/s) (opções **A**).

### Respostas novas do dono (2026-11-25)
- **D3, D7 (logo/assets) e D10 (fontes OFL) — Respondidas e aprovadas:**
  - *Palavras do dono:* **"sobre a tracefarm pode usar tudo de asset, design, tudo mesmo"** e **"pode usar logo, assets, tudo é meu mesmo, eu que fiz, eu deixo"**.
  - *Aplicação:* logotipo oficial, paleta `#243535` / `#324646` / `#f4f4f4` / `#ffe100`, ilustrações SVG (`cta-underlay.svg`, `footer-landscape.svg`) e fontes **Bitter** e **Archivo** (licença SIL OFL 1.1 conferida, auto-hospedadas só na Exposição) estão liberados. Fotos com pessoas (`hackathon-photo.webp` e retratos da equipe) continuam **fora** por privacidade/terceiros (`assets.md`).
- **D7 (frase de abertura) — Respondida com nova frase oficial:**
  - *Palavras do dono:* **"a frase da Trace mais forte é 'do produtor local para um produto global'"**.
  - *Aplicação:* seguindo a grafia exata usada no próprio site (`src/content/landing.ts`), o título de abertura do Cap. 1 passa a ser **`"Do produtor local ao produto global."`**.
- **D8 (Hackathon e papel da Exposição) — Respondida e reorientada:**
  - *Palavras do dono:* **"pode falar sobre o hackathon, mas não tem nada a ver com a ideia do nosso site: é mostrar os outros projetos que a gente fez, no caso é um showroom do site da Trace"** e **"mas eu quero que você dispare um agente para entrar no repo da Trace e realmente entender o que somos e para fazer isso"**.
  - *Aplicação:* a Exposição foi reescrita em `exposicao.md` como **showroom do site institucional da TraceFarm** feito pela WhiteRoom; o *Hackathon Fruit Cultura 2025* aparece apenas como citação de passagem no Cap. 2, nunca como tema central.
- **D11 (Ficha técnica) — Respondida e conferida no repositório:**
  - *Palavras do dono:* **"pode publicar a ficha técnica"**.
  - *Aplicação:* ficha técnica conferida diretamente na árvore mais recente do site (04/11/2026) em `ficha.md` e resumida no Cap. 5 de `exposicao.md`, sem código nem dados privados.
- **Sobre Demonstração 3D:**
  - *Palavras do dono:* **"pode fazer demos 3D também"**.
  - *Aplicação:* 3D não é mais vetado; `exposicao.md` traz 3 propostas (incluindo uma 3D no palco WebGL) avaliadas em peso e desempenho para o Redmi Note 9S.

---

## O que ainda precisa de resposta do dono (máximo 4 perguntas)

Responda só **"sim em todas"** ou o número com o ajuste desejado:

1. **Formato da Demonstração (2D recomendada vs. 3D liberada):** Mesmo com 3D permitido, nossa avaliação técnica em `exposicao.md` recomenda a **Ideia 1 — Mapa topográfico "Do pote ao apiário" em Canvas 2D + HTML (`TF-0426`)**, por pesar ~`10 KB`, manter `0` bytes de Three no link direto (`/obras/tracefarm/`), garantir `60 fps` no Redmi Note 9S e evitar duplicar versão 3D + fallback HTML. Confirma seguir com a **Canvas 2D** recomendada (ou prefere ir de **Ideia 2 — Passaporte 3D**, assumindo manutenção de fallback HTML)?
   - **Recomendação:** **Ideia 1 (Canvas 2D leve "Do pote ao apiário")**, deixando o 3D para brilhar no Mini-mundo e na Passagem do Passaporte.

2. **Rótulo de origem e selo na Demonstração (`TF-0426` — antiga D9/D15):** Como você pediu para *"citar só o oeste do Paraná"* — e as imagens antigas do passaporte no site carregam *"Santa Helena / PR"* e um selo visual escrito *"TRACEFARM CERTIFIED"* (apontado na auditoria de 04/11 do próprio site como contraditório com *"não substitui certificadores"*) — confirmamos desenhar a Demonstração limpa com o lote **`TF-0426`**, origem **`"Oeste do Paraná (ilustrativo)"`** e selo fixo **`"Lote fictício de demonstração"`** (sem selo *"CERTIFIED"* nem dados reais)?
   - **Recomendação:** **Sim**, `TF-0426` + `"Oeste do Paraná (ilustrativo)"` + selo `"Lote fictício de demonstração"`.

3. **Texto dos 6 capítulos como showroom do site:** Aprova os textos prontos de `exposicao.md` abrindo com **`"Do produtor local ao produto global."`**, citando o hackathon apenas de passagem e apresentando o trabalho que fizemos no site da TraceFarm (sem citar cooperativa, pessoas ou contatos)?
   - **Recomendação:** **Sim.**

4. **Link oficial e contato (antiga D12):** Confirma abrir **`https://www.tracefarm.com.br`** em nova aba no Cap. 6 e apontar o CTA da WhiteRoom para **`/contato/`** até a Fase 6 (quando entram contato definitivo, e-mail e WhatsApp)?
   - **Recomendação:** **Sim**, `tracefarm.com.br` em nova aba + `/contato/`.
