"""Encurtador da Alden em aldenquesada.org (GitHub Pages, repo AldenQuesada/encurtador).

O encurtador de verdade é o do adspy (igbot.publicacao_link, Edge Function `l`, conta os cliques e separa os robôs).
Este site só põe o domínio dela na frente: aldenquesada.org/<código> → …supabase.co/functions/v1/l/<código>.

- Uma página por link ativo da marca Alden Quesada Owner, com o título real do destino (prévia certa no Facebook,
  resposta 200 para o robô do Facebook, que assim não conta clique).
- O que vier depois do código (?o=<envio> das automações de Direct, utm) passa adiante intacto.
- 404.html repassa qualquer código novo que ainda não tem página (gerar de novo depois cria a página dele).

Uso: python3 gerar.py   (lê os links pela API do Supabase com o PAT do chaveiro `supabase_pat`), depois commit + push.
"""
import html
import json
import re
import subprocess
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
PROJETO = 'oqboitkpcvuaudouwvkl'
MARCA = 'dcec8bd2-2c73-4486-b589-15193654f7d6'   # Alden Quesada Owner
BASE = f'https://{PROJETO}.supabase.co/functions/v1/l'
DOMINIO = 'https://aldenquesada.org'
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'


def links() -> list[dict]:
    pat = subprocess.run(['security', 'find-generic-password', '-s', 'supabase_pat', '-w'],
                         capture_output=True, text=True, check=True).stdout.strip()
    sql = ("select codigo, destino from igbot.publicacao_link "
           f"where marca_id='{MARCA}' and ativo order by criado_em")
    req = urllib.request.Request(f'https://api.supabase.com/v1/projects/{PROJETO}/database/query',
                                 data=json.dumps({'query': sql}).encode(), method='POST',
                                 headers={'Authorization': f'Bearer {pat}', 'Content-Type': 'application/json',
                                          'User-Agent': 'encurtador-gerar'})
    return json.load(urllib.request.urlopen(req, timeout=60))


_titulos: dict[str, str] = {}


def titulo(destino: str) -> str:
    chave = destino.split('?')[0].split('#')[0]
    if chave not in _titulos:
        t = ''
        try:
            pagina = urllib.request.urlopen(urllib.request.Request(chave, headers={'User-Agent': UA}), timeout=15)
            m = re.search(r'<title[^>]*>(.*?)</title>', pagina.read(300_000).decode('utf-8', 'replace'), re.S | re.I)
            t = html.unescape(m.group(1)).strip() if m else ''
        except Exception:  # noqa: BLE001 — sem título, a página usa o domínio
            pass
        _titulos[chave] = t or 'Alden J. Quesada'
    return _titulos[chave]


def pagina(codigo: str, destino: str) -> str:
    t = html.escape(titulo(destino))
    alvo = f'{BASE}/{codigo}'
    return f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{t}</title><meta name="robots" content="noindex">
<meta property="og:title" content="{t}"><meta property="og:type" content="website">
<meta property="og:url" content="{DOMINIO}/{codigo}">
<meta http-equiv="refresh" content="0;url={alvo}">
<script>location.replace({json.dumps(alvo)} + location.search + location.hash)</script>
</head><body><p><a href="{alvo}">{t}</a></p></body></html>
"""


def propia(p: Path) -> bool:
    """Solo se borran páginas hechas aquí. `adulto-mayor` también tiene 12 letras y es la página de venta de un libro."""
    f = p / 'index.html'
    return f.exists() and BASE in f.read_text(encoding='utf-8')


def main():
    ls = links()
    vivos = set()
    for l in ls:
        if not re.fullmatch(r'[A-Za-z0-9_-]{12}', l['codigo']):
            continue
        pasta = RAIZ / l['codigo']
        pasta.mkdir(exist_ok=True)
        (pasta / 'index.html').write_text(pagina(l['codigo'], l['destino']), encoding='utf-8')
        vivos.add(l['codigo'])
    for p in RAIZ.iterdir():   # link desativado no adspy: a página sai (a 404 ainda repassa, e o adspy recusa)
        if p.is_dir() and re.fullmatch(r'[A-Za-z0-9_-]{12}', p.name) and p.name not in vivos and propia(p):
            (p / 'index.html').unlink(missing_ok=True)
            p.rmdir()
    print(f'{len(vivos)} links com página')


if __name__ == '__main__':
    main()
