---
status: accepted
---
# Roteador próprio em vez do ClientRouter do Astro

O canvas precisa continuar vivo entre o Quarto e as Exposições. Usamos páginas estáticas reais do Astro, com o canvas parado no DOM e um roteador pequeno sobre a Navigation API que troca só o `<main>`. O `ClientRouter` move o canvas de um `<body>` para outro, apaga as classes do `<html>` que a splash usa, engasgou mais nas medições (33–67 ms contra 8–17 ms no pior quadro) e tem bugs abertos no iPhone e no Safari. Detalhes em `docs/pesquisa-stack-galeria.md`.

## Consequences

- O código do roteador é nosso para manter.
- Sem a Navigation API, o link vira carga normal, e uma marca impede que a splash se repita na volta ao Quarto.
- Falta validar em iPhone real.
