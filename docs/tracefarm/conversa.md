# TraceFarm — Conversa da Fase 4 (passo 1)

Responda só **"sim"** (para aceitar a recomendação) ou diga o número e o ajuste. Tudo abaixo usa só o que já aprovamos, `ideias/` e o site público [tracefarm.com.br](https://www.tracefarm.com.br) (nenhum código ou dado privado foi aberto).

## Já decidido (com origem)
- **Objetivo e leis** (`decisoes-galeria.md` > "Objetivo", "Leis"): foco em cliente que contrata a WhiteRoom; entrar na Obra transforma o Quarto; Mini-mundos low-poly; marca original intacta na Exposição ("Arte").
- **Privacidade e lote fictício** (`decisoes-galeria.md` > "Obras", "Exposição"): só marca, paleta, fontes, stack, site público e conceito do passaporte; nada de código, tela interna ou dado real; 1 Demonstração com lote fictício rotulado.
- **Vitrine e 5 peças** (`decisoes-galeria.md` > "TraceFarm: prancha aprovada", "Estudos estilizados da TraceFarm", "Respostas do dono sobre as peças", "P2 aprovada"): composição C (`0,36 m` à direita); Passaporte fora do vidro (`8% H`), canto reto, pouso calmo; Ipê B (`#FFE100` ≤ 14% da copa); Casa do Mel A (`#F2EEE4`); Colmeia B (Embrapa); Pedra B/A; trilha em S com 3 marcos; paleta v0 de 20 cores.
- **Passagem e Exposição** (`decisoes-galeria.md` > "Passagem", "Exposição", "Movimento e toque", "Plataforma"; ADR 0003/0004): 2 cliques explorando / 1 pelo Menu; 3 tempos (`1,6–2,4 s` na 1ª vez, `~1 s` repetida/Menu); canvas vivo + HTML em `/obras/tracefarm/` na ordem dos 6 capítulos em português; celular com rolagem na Exposição e botões *"Interagir"*/*"Sair"* na Demonstração.

## Separação de decisões
- **Só o dono sabe (fato, dado, nome, permissão):** D3, D7, D8, D9, D10, D11, D12, D15.
- **Posso decidir se você não disser nada (acabamento, ritmo, arquitetura):** D1, D2, D4, D5, D6, D13, D14.

---

## Bloco 1 — Mini-mundo e passaporte
**D1 [Posso decidir se não disser nada]** Como fechar a vizinhança A3 (arbustos arredondados, marcos sem chanfro, muros e escadas lisos) e a folga da raiz do ipê para parecer da mesma mão das 5 peças?
Opções: A) Refazer arbustos/mata em cortes dobrados, chanfrar marcos (`0,55% H`), muros e escadas e zerar o contato raiz×arbusto · B) Só chanfrar marcos/muros e manter arbustos · C) Portar como está e polir depois.
Recomendação: **A** — Motivo: hoje a vizinhança A3 destoa em `perto` (`a4/juntas` R2) e temos ~`8.972` tris e `5` calls de folga no teto.

**D2 [Posso decidir se não disser nada]** Qual movimento próprio a TraceFarm faz no Quarto em repouso vs quando em foco?
Opções: A) Passaporte flutua lento (`≥ 6 s`, `≤ 1% H`) e a janela da Casa do Mel acende quente no foco · B) Só o Passaporte flutua · C) Tudo imóvel.
Recomendação: **A** — Motivo: mantém a regra de 1 movimento calmo por Mini-mundo (`decisoes-galeria.md` > "Rodada 4") e valoriza o foco.

**D3 [Só o dono sabe]** No 3D do Mini-mundo, confirmamos manter a capa vetorial atual do Passaporte (canto reto, sem abelha) e os 3 marcos só visuais (zero nome real de cooperativa/produtor)?
Opções: A) Sim, capa atual + marcos neutros em `#FFE100` · B) Código ilustrativo no marco · C) Ajustar algum traço da capa.
Recomendação: **A** — Motivo: protege dados privados e já passou nos gates da A4 com canto reto aprovado.

---

## Bloco 2 — Passagem (passaporte abre e verde avança como terra)
**D4 [Posso decidir se você não disser nada]** Como o "verde avança como terra" acontece na cena 3D ao entrar na TraceFarm?
Opções: A) Linha `#FFE100` sai da aresta do vidro pelo piso e 2–3 planos facetados verde-mata (`#27553b`/`#243535`) sobem em degraus pelo chão/paredes · B) Só banho de cor verde plana + linha · C) Troca direta em HTML 2D.
Recomendação: **A** — Motivo: materializa a regra "o verde avança como terra" dentro do mesmo canvas WebGL (`≤ 2` calls extras).

**D5 [Posso decidir se você não disser nada]** Qual duração e gesto do Passaporte na 1ª entrada vs reentrada/Menu de Obras?
Opções: A) 1ª vez `1,8 s` (Passaporte gira, abre a capa em `dobradica-capa`, linha corre e terra avança) e `0,9 s` no Menu/repetidas · B) Sempre `1,8 s` · C) Sempre `0,9 s`.
Recomendação: **A** — Motivo: cumpre os 3 tempos (`1,6–2,4 s`) na descoberta e `~1 s` nas repetidas (`decisoes-galeria.md` > "Movimento e toque").

**D6 [Posso decidir se você não disser nada]** O que o canvas WebGL mostra atrás do HTML dos 6 capítulos durante a rolagem?
Opções: A) Quarto transformado em `#243535` + linha `#FFE100` parado (`0` desenhos/s durante a leitura) · B) Cena 3D animando com o scroll · C) Fundo só HTML sem canvas visível.
Recomendação: **A** — Motivo: preserva a continuidade espacial (ADR 0003) sem gastar bateria/fps no Redmi Note 9S.

---

## Bloco 3 — Exposição nos seis capítulos
### Cap. 1 — Abertura
**O que o visitante vê:** Quarto já tomado pelo verde `#243535` e linha `#FFE100`, Passaporte aberto e identidade TraceFarm no topo.
> **RASCUNHO:** Todo lote tem um endereço. E uma história.
> A TraceFarm transforma a jornada do mel — do apiário ao pote — em evidência verificável para cooperativas e compradores.

**D7 [Só o dono sabe]** Autoriza usar o logotipo oficial da TraceFarm (`tracefarm.com.br`) e essa frase de abertura na WhiteRoom?
Opções: A) Sim, logo oficial + frase acima · B) Só o nome em texto (`Bitter`) + frase · C) Você manda outro slogan.
Recomendação: **A** — Motivo: conecta diretamente o Passaporte 3D à identidade pública real do projeto.

### Cap. 2 — Problema e público
**O que o visitante vê:** Faixa clara (`#F4F4F4`) explicando a dor documental das cooperativas, o público e o porquê da metáfora do mel.
> **RASCUNHO:** Cooperativas reúnem vários apicultores sob o mesmo selo; sem rastro por lote, uma falha compromete toda a carga.
> O site institucional usa a história do mel no oeste do Paraná e o Passaporte de origem para tornar procedência e auditoria legíveis a parceiros e compradores.

**D8 [Só o dono sabe]** Podemos citar "oeste do Paraná" e mencionar o destaque público *Hackathon Fruit Cultura 2025* (sem citar cooperativa nem produtor específico)?
Opções: A) Sim, "oeste do Paraná" + *Hackathon Fruit Cultura 2025* · B) Só "oeste do Paraná", sem prêmio · C) Sem menção de região nem prêmio.
Recomendação: **A** — Motivo: ambos são públicos em `tracefarm.com.br` e dão lastro real sem expor clientes.

### Cap. 3 — Demonstração (detalhes no Bloco 4)
**O que o visitante vê:** Texto curto apresentando o rastreio inverso ao lado do módulo interativo *"Do pote ao apiário"*.
> **RASCUNHO:** Escolha um pote e faça o caminho inverso até a origem: envase, colheita e apiário georreferenciado.
> Simulação com o lote fictício TF-0426 — o sistema completo de rastreabilidade da TraceFarm terá Exposição própria depois do lançamento.

**D9 [Só o dono sabe]** Confirma usar `TF-0426` e `"Santa Helena / PR (ilustrativo)"` rotulados como lote fictício de demonstração?
Opções: A) Sim, `TF-0426` + `"Santa Helena / PR (ilustrativo)"` · B) `TF-0426` + só `"Oeste do Paraná (ilustrativo)"` · C) Outro código fictício.
Recomendação: **A** — Motivo: já validado nos protótipos de `ideias/` e deixa explícito que não é dado real.

### Cap. 4 — Identidade visual
**O que o visitante vê:** Amostra interativa das 4 cores (`#243535`, `#324646`, `#F4F4F4`, `#FFE100`), selo/hexágono e fontes **Bitter** e **Archivo**.
> **RASCUNHO:** Verde profundo (#243535) e verde tinta (#324646) ancoram o campo; papel (#F4F4F4) sustenta os dossiês e amarelo sinal (#FFE100) destaca as evidências.
> A serifa Bitter dá peso editorial às histórias de origem, equilibrada pela sans Archivo na leitura técnica.

**D10 [Só o dono sabe]** Podemos auto-hospedar **Bitter** e **Archivo** (licença aberta OFL) carregadas só em `/obras/tracefarm/`?
Opções: A) Sim, carregar Bitter + Archivo (OFL) só nessa Exposição · B) Só usar no bloco de amostra · C) Manter fonte padrão da WhiteRoom.
Recomendação: **A** — Motivo: mantém a marca original intacta na Exposição sem adicionar bytes na home.

### Cap. 5 — Como foi feito
**O que o visitante vê:** Ficha técnica da construção do site público (stack, sequência em Canvas e cuidado com movimento reduzido).
> **RASCUNHO:** Desenvolvemos o site público da TraceFarm em Next.js, React, TypeScript e CSS Modules — com interface estática leve e código privado preservado fora da vitrine.
> Na abertura da página original, o passaporte ganha vida em Canvas com 57 quadros guiados pela rolagem e alternativa segura para movimento reduzido.

**D11 [Só o dono sabe]** A stack pública listada em `ideias/` (*Next.js, React, TypeScript, CSS Modules, Canvas 57 quadros, Framer Motion*) está certa e liberada para ir ao ar?
Opções: A) Sim, publicar essa lista exata · B) Publicar só "Next.js, React, TypeScript e Canvas" · C) Você envia ajustes/métricas públicas.
Recomendação: **A** — Motivo: coincide com `ideias/`, explica o passaporte original e não toca em nada do sistema interno.

### Cap. 6 — Link do projeto, próxima Obra e contato
**O que o visitante vê:** Link oficial para o site da TraceFarm, cartão da próxima Obra (`PDE Solver Studio`), `Voltar ao Quarto` e CTA da WhiteRoom.
> **RASCUNHO:** Visite o site público da TraceFarm para explorar o passaporte original ou siga para a próxima Obra no Quarto.
> Quer tirar um produto ou site institucional do papel com essa clareza? Fale com a WhiteRoom.

**D12 [Só o dono sabe]** Confirmamos abrir `https://www.tracefarm.com.br` em nova aba e apontar o CTA de contato para `/contato/` (casca Q6) até a Fase 6?
Opções: A) Sim, `tracefarm.com.br` (nova aba) + `/contato/` · B) Sem link externo por enquanto + `/contato/` · C) Outro link / WhatsApp direto.
Recomendação: **A** — Motivo: o site já está público e `/contato/` evita 404 antes da Fase 6.

---

## Bloco 4 — Demonstração (do pote ao apiário, lote fictício rotulado)
**D13 [Posso decidir se você não disser nada]** Qual motor usar no mapa *"Do pote ao apiário"* dentro do Cap. 3?
Opções: A) Canvas 2D topográfico leve (como `ideias/white-room-tracefarm-demo.html`) · B) Segunda cena 3D WebGL no mesmo canvas · C) Só cartões de texto sem mapa.
Recomendação: **A** — Motivo: custo quase nulo de GPU no Redmi, zero compilação de shader e funciona até sem WebGL.

**D14 [Posso decidir se você não disser nada]** Como estruturar os passos e o uso no celular?
Opções: A) 4 etapas (Pote → Envase → Colheita → Apiário) com botões *"Interagir"* e *"Sair"* no celular · B) Pinos soltos direto no scroll · C) Etapa única resumida.
Recomendação: **A** — Motivo: cumpre `decisoes-galeria.md` ("Movimento e toque") e não briga com a rolagem vertical.

**D15 [Só o dono sabe]** Além do selo fixo *"Lote fictício de demonstração · TF-0426"*, algum dado ilustrativo (ex.: safra/umidade fictícia) deve ou não aparecer nas 4 etapas?
Opções: A) Manter só código `TF-0426`, etapa e região ilustrativa (como em `ideias/`) · B) Acrescentar safra fictícia genérica · C) Você escreve os 4 cartões finais.
Recomendação: **A** — Motivo: explica o rastreio em segundos sem inventar laudos técnicos nem dados que pareçam reais.

*Fontes públicas consultadas: [tracefarm.com.br](https://www.tracefarm.com.br) (plataforma, oeste do Paraná, Hackathon Fruit Cultura 2025, passaporte digital) e Embrapa Doc. 351 (`docs/pranchas/tracefarm.md` R01).*
