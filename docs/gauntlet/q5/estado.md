# Q5: rotas com o 3D vivo — estado (rodada 2)

## O que está pronto
- **Páginas reais do Astro** a partir de fonte única (`src/data/obras.ts` lendo `ESPECIFICACOES_OBRAS` de `src/scripts/quarto/vitrines/medidas.ts` só em build-time): `/`, `/obras/{tracefarm,pde,setac2,clipes}/`, `/404.html`. Casca `ExposicaoCasca.astro` sem texto inventado; barra discreta `BarraDireta.astro`.
- **Roteador próprio** em `src/scripts/rotas/{index,roteador,passagem,palco-ciclo,ciclo-pagina,splash-estado,caminho,tipos}.ts`:
  - Navigation API trocando só `<main>`, `<title>`, `lang` e `meta[name="description"]` com `<canvas>` imóvel; fallback sem API em modo `carga` + `wr_voltar_sem_splash` em `sessionStorage`.
  - **Modos especiais preservados na volta**: `assinaturaModoEspecial()` captura os parâmetros especiais iniciais (`quarto`, `vazio`, `futuras`, `medir`, `gate`, `splash`, `debug`); voltar de uma Obra para `/?quarto=parado` ou `/?quarto=parado&vazio` intercepta via SPA e retoma o Quarto vivo sem ficar preso; `traverse` para um modo especial diferente do documento recarrega explicitamente.
  - **Corridas fechadas**: `controlador.signal` é checado após cada `await` (incluindo `garantirERetomarQuarto`, `res.text()`, `carregarDocumento404` e `promessaFim`); `pageshow persisted` limpa `wr_voltar_sem_splash`, cancela qualquer Passagem/navegação em curso e reconcilia o DOM caso a URL já tenha sido commitada antes do `pagehide`.
  - **Pico da `ida-0` eliminado**: aquecimento ocioso da tipografia da `ExposicaoCasca` (usando o `<main>` pré-buscado + títulos de `[data-quarto-obras] h2` após `quartoPronto=1`, removido antes da pintura) e desacoplamento de `#wr-anuncio` + foco para o quadro seguinte.
- **Três erros da P3 resolvidos**:
  1. `origem === destino` na volta: `caminhoAtual` e `searchAtual` mantidos em estado próprio do roteador.
  2. Desmontar antes da troca: `cicloPagina.desmontarAtual()` roda somente na troca atômica; cancelamento preserva página montada, focada, sem `inert` e clicável.
  3. 404 com HTML montado por texto: usa `/404.html` real (ou criação segura via DOM) e sempre `textContent` em `[data-wr-caminho-404]`.

## Contrato e integração com a Q4 (`src/scripts/quarto/navegacao/`)
- **Problema resolvido**: ao voltar de uma Obra para `/`, o roteador executa `mainDom.replaceWith(clonado)`, o que desanexa o `<ul data-quarto-obras>` original em que `teclado.ts` da Q4 escuta.
- **Sinal emitido na remontagem do Quarto**:
  1. `registrarControlavelQuarto({ pausar, retomar })` em `src/scripts/rotas/index.ts` agora chama `retomar(listaObras?: HTMLElement | null)` **depois** de `replaceWith(clonado)` e `montarPaginaAtual`, entregando o novo `<ul data-quarto-obras>` já conectado ao DOM.
  2. Em paralelo, o roteador dispara `window.dispatchEvent(new CustomEvent('wr:quarto-remontado', { detail: { main, listaObras } }))`.
- **O que a integração com a Q4 precisa fazer** (sem tocar `quarto/navegacao/` nesta branch):
  1. Passar `aoEntrar: entrarNaObra` (e opcionalmente `prebuscarObra(obra)` ao enquadrar uma Vitrine).
  2. Registrar o controlador da Q4 em `registrarControlavelQuarto({ pausar, retomar })`:
     - Em `pausar()`: pausar ponteiro/teclado e desanexar os ouvintes da lista `[data-quarto-obras]` antiga (ou usar delegação em `document`).
     - Em `retomar(listaObras)`: reanexar os ouvintes de `teclado.ts` no novo `listaObras` recebido (ou ouvir `wr:quarto-remontado` e usar `event.detail.listaObras`) e retomar a câmera/interação.
  3. `history.state = { wr: { nivel: 'obra', obra } }` na mesma URL continua ignorado e preservado pelo roteador.

## Alterações fora de `rotas/`
- `src/scripts/palco/{palco,tipos,index}.ts`: somente adições retrocompatíveis (`pausar()`, `retomar()`, `estaPausado()`, `obterEstatisticas()`, vínculo `Symbol.for('wr.palco')`); `redimensionamentoPendente` removido por redundância com a checagem exata de dimensões/DPR em `retomar()`.
- `src/scripts/splash/controlador.ts` (+32 linhas) e `src/scripts/quarto/modo-quarto.ts` (+35 linhas): somente acréscimos. Nenhum arquivo proibido foi tocado.
