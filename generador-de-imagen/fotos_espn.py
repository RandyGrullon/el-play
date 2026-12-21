"""Busca en ESPN la foto real de los peloteros que MLB no tiene (los que quedan «sin foto») y la deja como foto manual
en avatares/fuentes/manuales/{id}.png, recortada con el encuadre de las de MLB. Así generar.py les hace el retrato.

Solo acepta una foto si el pelotero de ESPN nació el mismo día que el de MLB (para no ponerle a nadie la cara de un
tocayo). Anota lo que encontró en avatares/fuentes/manuales/espn.json y arma avatares/fuentes/manuales/espn.html para
mirarlas antes de generar. Las fotos de ESPN tienen sus derechos: igual que las de MLB, se quedan en la PC.

Uso, desde la raíz del repositorio:
  python generador-de-imagen/fotos_espn.py            todos los que no tienen foto (también los que generar.py no ha visto)
  python generador-de-imagen/fotos_espn.py --solo 1,2 solo esos
"""

import argparse
import html
import io
import json
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

# El Python de ComfyUI portable no busca módulos junto al script: se agrega su carpeta para usar lo de generar.py
sys.path.insert(0, str(Path(__file__).resolve().parent))
from generar import FOTOS, ROOT, TEAMS, generic_photo, get_json, http, ids_arg, load_players, load_team_photos, log, name_key, save_atomic  # noqa: E402

from PIL import Image  # noqa: E402

SEARCH = 'https://site.api.espn.com/apis/common/v3/search'
SEARCH_WEB = 'https://site.web.api.espn.com/apis/search/v2'
ATHLETE = 'https://site.web.api.espn.com/apis/common/v3/sports/baseball/mlb/athletes/{id}'
CORE = 'https://sports.core.api.espn.com/v2/sports/baseball/leagues/mlb/athletes/{id}'
STATS = 'https://statsapi.mlb.com/api/v1/people/{id}'
# La búsqueda de ESPN rechaza el identificador de generar.py (con su dirección web): este programa usa el suyo
UA = 'el-play-fotos/1.0 (python)'


def espn_get(url, as_json=True):
    """GET a ESPN (dos reintentos); None si no existe"""
    request = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json' if as_json else '*/*'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                body = response.read()
                return json.loads(body) if as_json else body
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if attempt == 2:
                raise RuntimeError(f'{url.split("?")[0]} respondió {error.code}') from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            if attempt == 2:
                raise RuntimeError(f'No se pudo llegar a {url.split("?")[0]}: {error}') from None
        time.sleep(2 * (attempt + 1))


def birth_mlb(pid):
    try:
        return (get_json(STATS.format(id=pid)).get('people') or [{}])[0].get('birthDate')
    except RuntimeError:
        return None


def has_mlb_photo(pid):
    """¿MLB tiene foto real? (la de «sin foto» es el home plate genérico)"""
    raw = http(f'{FOTOS}/c_pad,ar_1:1,w_640,q_auto:best/v1/people/{pid}/headshot/silo/current', missing_ok=True)
    if not raw:
        return False
    image = Image.open(io.BytesIO(raw)).convert('RGBA')
    background = Image.new('RGBA', image.size, (118, 118, 118, 255))
    background.alpha_composite(image)
    return not generic_photo(background.convert('RGB'), pid, {})


def espn_match(name, birth):
    """El pelotero de ESPN (béisbol) con el mismo nombre que nació el mismo día; None si no hay o no coincide la fecha"""
    # Sin acentos y con muchos resultados: con «Luis García» ESPN devuelve otros y con 10 no salía el que era
    plain = ''.join(char for char in unicodedata.normalize('NFD', name) if not unicodedata.combining(char))
    query = urllib.parse.urlencode({'query': ' '.join(plain.split()), 'limit': 50, 'type': 'player'})
    items = (espn_get(f'{SEARCH}?{query}') or {}).get('items', [])
    # Esa búsqueda no encuentra a algunos (Lourdes Gurriel Jr.): la del sitio de ESPN sí
    if not items:
        web = urllib.parse.urlencode({'region': 'us', 'lang': 'en', 'limit': 10, 'query': ' '.join(plain.replace('.', '').split())})
        for group in (espn_get(f'{SEARCH_WEB}?{web}') or {}).get('results', []):
            if group.get('type') == 'player':
                items += [{'id': content['uid'].split('~a:')[-1], 'displayName': content.get('displayName', ''), 'sport': 'baseball'}
                          for content in group.get('contents', []) if '~l:10~a:' in content.get('uid', '')]
    for item in items:
        if item.get('sport') != 'baseball' or name_key(item.get('displayName', '')) != name_key(name):
            continue
        try:
            core = espn_get(CORE.format(id=item['id'])) or {}
        except RuntimeError:
            continue
        if birth and (core.get('dateOfBirth') or '')[:10] == birth:
            return item['id'], core
    return None


def headshot(espn_id):
    try:
        href = (((espn_get(ATHLETE.format(id=espn_id)) or {}).get('athlete') or {}).get('headshot') or {}).get('href')
    except RuntimeError:
        href = None
    href = href or f'https://a.espncdn.com/i/headshots/mlb/players/full/{espn_id}.png'
    if 'nophoto' in href:
        return None, href
    return espn_get(href, as_json=False), href


def frame(raw):
    """Foto de ESPN (600×436, fondo transparente) → cuadrada de 640 con el encuadre de las de MLB (gorra arriba al centro)"""
    image = Image.open(io.BytesIO(raw)).convert('RGBA')
    background = Image.new('RGBA', image.size, (118, 118, 118, 255))
    background.alpha_composite(image)
    photo = background.convert('RGB')
    width, height = photo.size
    side = round(width * 0.7733)
    left, top = round(width / 2 - side / 2), round(height * 0.0275)
    square = Image.new('RGB', (side, side), (118, 118, 118))
    square.paste(photo.crop((left, top, left + side, min(top + side, height))), (0, 0))
    return square.resize((640, 640), Image.LANCZOS)


def write_page(folder, found):
    cards = ''.join(
        f'<figure><img src="{pid}.png" alt=""><figcaption>{html.escape(entry["name"])} · {TEAMS.get(entry["teamId"], {}).get("abbrev", "")}<br>'
        f'<small>{pid} · ESPN {entry["espn"]} · {entry["nacimiento"]}</small></figcaption></figure>'
        for pid, entry in sorted(found.items(), key=lambda item: (item[1]['teamId'], item[1]['name'])) if entry['estado'] == 'ok')
    page = ('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Fotos de ESPN</title><style>'
            'body{margin:0;padding:16px;font:14px system-ui,sans-serif;background:#15171b;color:#ecedef}'
            'main{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}'
            'img{width:100%;border-radius:10px}figure{margin:0}small{color:#9aa1ab}</style></head><body>'
            f'<h1>Fotos de ESPN para los que MLB no tiene</h1><main>{cards}</main></body></html>')
    save_atomic(folder / 'espn.html', page)


def main():
    parser = argparse.ArgumentParser(description='Fotos de ESPN para los peloteros sin foto de MLB (docs/GENERADOR-DE-IMAGEN.md)')
    parser.add_argument('--solo', type=ids_arg, default=set(), help='solo estos ids')
    parser.add_argument('--carpeta', default=str(ROOT / 'avatares'), help='carpeta de trabajo (por defecto avatares/)')
    parser.add_argument('--temporada', type=int, help='otra temporada (por defecto la actual)')
    parser.add_argument('--reintentar', action='store_true', help='buscar otra vez a los que no se encontraron antes')
    args = parser.parse_args()

    base = Path(args.carpeta).resolve()
    folder = base / 'fuentes' / 'manuales'
    folder.mkdir(parents=True, exist_ok=True)
    record_path = folder / 'espn.json'
    record = json.loads(record_path.read_text(encoding='utf-8')) if record_path.exists() else {}
    if args.reintentar:
        record = {key: entry for key, entry in record.items() if entry.get('estado') == 'ok' or (args.solo and int(key) not in args.solo)}
    manifest_path = base / 'salida' / 'manifest.json'
    manifest = {entry['personId']: entry for entry in json.loads(manifest_path.read_text(encoding='utf-8'))} if manifest_path.exists() else {}
    season, players = load_players(args.temporada)
    team_photos = load_team_photos()
    queue = [player for player in players if not args.solo or player['id'] in args.solo]
    log(f'Temporada {season}: {len(queue)} peloteros por revisar')

    counts = {'ok': 0, 'no-esta': 0, 'sin-foto-espn': 0}
    for index, player in enumerate(queue, 1):
        pid, name = player['id'], player['name']
        key = str(pid)
        status = manifest.get(pid, {}).get('status')
        # Ya tiene foto manual, ya se buscó, o tiene retrato o foto del equipo: no hace falta
        if any((folder / f'{pid}{suffix}').exists() for suffix in ('.png', '.jpg', '.jpeg', '.webp')) or key in record:
            continue
        if status == 'ok' or team_photos.get(str(player['teamId']), {}).get(name_key(name)):
            continue
        if status != 'sin-foto' and has_mlb_photo(pid):
            continue
        birth = birth_mlb(pid)
        match = espn_match(name, birth) if birth else None
        entry = {'name': name, 'teamId': player['teamId'], 'nacimiento': birth}
        if not match:
            entry['estado'] = 'no-esta'
            log(f'[{index}/{len(queue)}] {name}: no está en ESPN (o no nació el mismo día)')
        else:
            espn_id, _ = match
            raw, href = headshot(espn_id)
            if not raw:
                entry.update(estado='sin-foto-espn', espn=espn_id)
                log(f'[{index}/{len(queue)}] {name}: ESPN {espn_id} tampoco tiene foto')
            else:
                frame(raw).save(folder / f'{pid}.png')
                entry.update(estado='ok', espn=espn_id, url=href)
                log(f'[{index}/{len(queue)}] {name}: foto de ESPN {espn_id}')
        counts[entry['estado']] += 1
        record[key] = entry
        save_atomic(record_path, json.dumps(record, ensure_ascii=False, indent=1))
        time.sleep(0.3)
    write_page(folder, {int(pid): entry for pid, entry in record.items()})
    log(f"Con foto de ESPN: {counts['ok']} · no están en ESPN: {counts['no-esta']} · ESPN sin foto: {counts['sin-foto-espn']}")
    log(f'Míralas en {folder / "espn.html"}')


if __name__ == '__main__':
    main()
