# Encurtador aldenquesada.org

`aldenquesada.org/<código>` repassa para o encurtador do adspy (`igbot.publicacao_link`, que conta os cliques).

- Link novo criado no adspy: funciona na hora pela `404.html`. Para ganhar a página com prévia certa no Facebook,
  rode `python3 gerar.py`, depois `git add -A && git commit -m "links" && git push`.
- DNS (HostGator): `aldenquesada.org` com 4 registros A: 185.199.108.153, 185.199.109.153, 185.199.110.153,
  185.199.111.153. MX (Google) e TXT não mudam.

## Páginas de los libros

`/insomnio/`, `/menopausia/`, `/diabetes/` y `/adulto-mayor/` (con `config.js` y `analytics/`) son copias generadas del
repositorio `test-insomnio`. No editarlas aquí: cambiar allá y correr `python3 herramientas/publicar_dominio.py`.
