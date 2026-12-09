"""Generador de imagen de El Play, Fase 2: la versión animada de cada retrato con ComfyUI y Wan 2.2 5B (RTX 5070).

Toma el retrato bueno de avatares/salida/{id}.webp y le pide a ComfyUI (Wan 2.2, imagen a video) un clip corto de la
misma persona: parpadea, respira y sonríe un poco, con la cámara quieta. El clip se arma en bucle (ida y vuelta: el
último cuadro es el primero, el retrato quieto) y se guarda en avatares/animados/{id}.mp4 (H.264, sin audio) y
{id}.webm, de 512×512 y menos de 1,5 MB, con su manifest.json y la página de revisión. Instrucciones completas:
docs/GENERADOR-DE-IMAGEN.md (Fase 2).

Uso, desde la raíz del repositorio y con ComfyUI abierto:
  python generador-de-imagen/animar.py --revisar          revisa ComfyUI, los nodos, los modelos y ffmpeg, sin generar
  python generador-de-imagen/animar.py --piloto           6 clips, uno por equipo
  python generador-de-imagen/animar.py                    todos los retratos buenos que falten
  python generador-de-imagen/animar.py --rehacer 1,2      esos otra vez, con otra semilla
  python generador-de-imagen/animar.py --rechazar 1,2     esos no sirven
  python generador-de-imagen/animar.py --pagina           solo rehace avatares/animados/revision.html
Solo usa la biblioteca estándar y Pillow (el Python de ComfyUI portable ya la trae) y ffmpeg para el bucle y los formatos.
"""

import argparse
import copy
import html
import json
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from datetime import datetime
from pathlib import Path

# El Python de ComfyUI portable no busca módulos junto al script: se agrega su carpeta para usar lo de generar.py
sys.path.insert(0, str(Path(__file__).resolve().parent))
from generar import ROOT, TEAMS, Comfy, SetupError, http, ids_arg, log, pick, save_atomic  # noqa: E402

try:
    from PIL import Image
except ImportError:
    sys.exit('Falta Pillow: córrelo con el Python de ComfyUI (python_embeded\\python.exe) o instala Pillow (pip install pillow)')

HERE = Path(__file__).resolve().parent
# El flujo de la plantilla «Wan 2.2 5B (imagen a video)» de ComfyUI, exportado con Exportar (API). De él solo se cambian
# la imagen, el texto, la semilla, el tamaño y la cantidad de cuadros (y dónde guarda el video).
FLOW = HERE / 'flujos' / 'wan22-5b-imagen-a-video.json'

PROMPT = ('Subtle natural motion of the same man from the image: he blinks, breathes, and gives a slight confident smile, '
          'a small head tilt. Static camera, no zoom, no cuts. Keep his face, skin tone, jersey, cap and the cap logo exactly '
          'the same. Studio lighting, photorealistic.')
NEGATIVE = ('deformed face, distorted face, face morphing, different person, changing identity, warped eyes, melting, '
            'changing logo, morphing logo, logo flicker, text, letters, numbers, subtitles, watermark, camera movement, '
            'camera pan, zoom, shaky camera, cuts, cartoon, anime, illustration, painting, 3d render, plastic skin, '
            'oversaturated, blurry, low quality, extra fingers, hands')

SIDE = 704           # lado que genera Wan (múltiplo de 32)
OUT_SIDE = 512       # lado del clip final
FPS = 24
FRAMES = 49          # cuadros que genera (4n+1): unos 2 s; ida y vuelta da 4 s en bucle
MAX_KB = 1500


# ------------------------------------------------------------------------------------------------ ComfyUI y ffmpeg

def ffmpeg_path():
    return shutil.which('ffmpeg')


def configure(comfy, args):
    """Elige los modelos de Wan 2.2 5B según lo que tenga este ComfyUI; SetupError con lo que falte"""
    try:
        comfy.json('/system_stats', timeout=10)
    except RuntimeError:
        raise SetupError(f'ComfyUI no responde en {comfy.url}. Ábrelo (run_nvidia_gpu.bat) o pasa --comfy con su dirección.') from None
    flow = json.loads(FLOW.read_text(encoding='utf-8'))
    needed = sorted({node['class_type'] for node in flow.values()})
    missing = [name for name in needed if not comfy.node(name)]
    if missing:
        raise SetupError('A este ComfyUI le faltan nodos: ' + ', '.join(missing) + '. Actualízalo (update\\update_comfyui.bat).')
    unet = args.unet or pick(comfy.options('UNETLoader', 'unet_name'), [r'wan2\.?2', r'ti2v', r'5b'], (r'fp16',))
    clip = args.clip or pick(comfy.options('CLIPLoader', 'clip_name'), [r'umt5'], (r'fp8',))
    vae = args.vae or pick(comfy.options('VAELoader', 'vae_name'), [r'wan2\.?2', r'vae'])
    problems = []
    if not unet:
        problems.append('wan2.2_ti2v_5B_fp16.safetensors (models/diffusion_models)')
    if not clip:
        problems.append('umt5_xxl_fp8_e4m3fn_scaled.safetensors (models/text_encoders)')
    if not vae:
        problems.append('wan2.2_vae.safetensors (models/vae)')
    if 'wan' not in comfy.options('CLIPLoader', 'type'):
        problems.append('soporte de Wan en CLIPLoader (actualiza ComfyUI)')
    if not ffmpeg_path():
        problems.append('ffmpeg (para el bucle y los formatos; pídeselo a Randy)')
    if problems:
        raise SetupError('Falta: ' + '; '.join(problems) + '. Ver docs/GENERADOR-DE-IMAGEN.md, Fase 2.')
    return {'flow': flow, 'unet': unet, 'clip': clip, 'vae': vae, 'steps': args.pasos, 'frames': args.cuadros}


def build_graph(setup, image, prompt, seed, person_id):
    """El flujo exportado, con la imagen, el texto, la semilla, el tamaño, los cuadros y los modelos de esta PC"""
    graph = copy.deepcopy(setup['flow'])
    by_class = {}
    for node_id, node in graph.items():
        by_class.setdefault(node['class_type'], []).append(node_id)
    positive = graph['3']['inputs']['positive'][0]
    negative = graph['3']['inputs']['negative'][0]
    graph[positive]['inputs']['text'] = prompt
    graph[negative]['inputs']['text'] = NEGATIVE
    graph['3']['inputs']['seed'] = seed
    if setup['steps']:
        graph['3']['inputs']['steps'] = setup['steps']
    latent = graph[by_class['Wan22ImageToVideoLatent'][0]]['inputs']
    latent.update(width=SIDE, height=SIDE, length=setup['frames'])
    graph[by_class['LoadImage'][0]]['inputs']['image'] = image
    graph[by_class['UNETLoader'][0]]['inputs']['unet_name'] = setup['unet']
    graph[by_class['CLIPLoader'][0]]['inputs']['clip_name'] = setup['clip']
    graph[by_class['VAELoader'][0]]['inputs']['vae_name'] = setup['vae']
    graph[by_class['SaveVideo'][0]]['inputs']['filename_prefix'] = f'elplay-animados/{person_id}'
    for node in graph.values():
        node.pop('_meta', None)
    return graph


def run_video(comfy, graph, timeout=2400):
    """Encola el grafo, espera a que termine y devuelve los bytes del video guardado"""
    try:
        queued = comfy.json('/prompt', {'prompt': graph, 'client_id': comfy.client})
    except RuntimeError as error:
        raise SetupError(f'ComfyUI rechazó el flujo (revisa nodos y modelos con --revisar):\n{error}') from None
    prompt_id = queued['prompt_id']
    started = time.time()
    while time.time() - started < timeout:
        time.sleep(2)
        history = comfy.json(f'/history/{prompt_id}').get(prompt_id)
        if not history:
            continue
        status = history.get('status', {})
        if status.get('status_str') == 'error':
            messages = [message[1].get('exception_message', '') for message in status.get('messages', []) if message[0] == 'execution_error']
            raise RuntimeError('ComfyUI falló: ' + ('; '.join(messages) or 'sin detalle'))
        for output in history.get('outputs', {}).values():
            for key in ('images', 'videos', 'gifs'):
                for item in output.get(key, []):
                    if str(item.get('filename', '')).lower().endswith(('.mp4', '.webm', '.mov', '.mkv')):
                        query = urllib.parse.urlencode({'filename': item['filename'], 'subfolder': item.get('subfolder', ''), 'type': item.get('type', 'output')})
                        return http(f'{comfy.url}/view?{query}', timeout=120)
        if status.get('completed'):
            raise RuntimeError('ComfyUI terminó sin video')
    raise RuntimeError(f'ComfyUI no terminó en {timeout // 60} min')


def ffmpeg(*args):
    result = subprocess.run([ffmpeg_path(), '-hide_banner', '-loglevel', 'error', '-y', *args], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError('ffmpeg: ' + (result.stderr.strip()[-400:] or 'falló'))


def finish(raw, mp4, webm):
    """Video de Wan → bucle de ida y vuelta (el último cuadro vuelve al retrato quieto), 512×512, MP4 H.264 sin audio y
    WebM VP9, cada uno de menos de 1,5 MB (si no cabe, más compresión)"""
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / 'wan.mp4'
        source.write_bytes(raw)
        loop = (f'[0:v]scale={OUT_SIDE}:{OUT_SIDE}:flags=lanczos,fps={FPS},split[a][b];'
                f'[b]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0,format=yuv420p[v]')
        for crf in (23, 27, 31, 35):
            ffmpeg('-i', str(source), '-filter_complex', loop, '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf),
                   '-movflags', '+faststart', str(mp4))
            if mp4.stat().st_size <= MAX_KB * 1024:
                break
        for crf in (34, 38, 42, 46):
            ffmpeg('-i', str(source), '-filter_complex', loop, '-map', '[v]', '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', str(crf),
                   '-row-mt', '1', str(webm))
            if webm.stat().st_size <= MAX_KB * 1024:
                break
    return round(mp4.stat().st_size / 1024), round(webm.stat().st_size / 1024)


# ------------------------------------------------------------------------------------------------ retratos y manifiesto

def load_manifest(path):
    if not path.exists():
        return {}
    return {entry['personId']: entry for entry in json.loads(path.read_text(encoding='utf-8'))}


def write_manifest(path, manifest):
    entries = sorted(manifest.values(), key=lambda entry: (entry.get('teamId') or 0, entry.get('name') or ''))
    save_atomic(path, json.dumps(entries, ensure_ascii=False, indent=1))


def portrait_version(entry):
    """Qué versión del retrato se animó: si lo rehicieron después, el clip ya no le corresponde"""
    return f"{entry.get('intentos', 0)}-{entry.get('generado', '')}"


def eligible(portraits, salida):
    """Solo los retratos buenos: con archivo y sin rechazar (los que se van a rehacer se rehacen antes de animarlos)"""
    return [entry for entry in portraits.values() if entry.get('status') == 'ok' and entry.get('file') and (salida / entry['file']).exists()]


def write_page(base, manifest, portraits):
    """avatares/animados/revision.html: el retrato al lado del clip; se marca qué rehacer y la página arma el comando"""
    cards = []
    for entry in sorted(manifest.values(), key=lambda e: (e.get('teamId') or 0, e.get('name') or '')):
        team = TEAMS.get(entry.get('teamId'), {})
        pid = entry['personId']
        portrait = portraits.get(pid, {})
        still = f"../salida/{portrait['file']}" if portrait.get('file') else ''
        clip = f"{pid}.mp4?v={entry.get('intentos', 0)}" if entry['status'] == 'ok' else ''
        left = f'<img loading="lazy" src="{still}" alt="Retrato">' if still else '<div class="empty">sin retrato</div>'
        right = (f'<video src="{clip}" autoplay loop muted playsinline preload="metadata"></video>' if clip
                 else f'<div class="empty">{html.escape(entry["status"])}</div>')
        note = f'<p class="note">{html.escape(entry["nota"])}</p>' if entry.get('nota') else ''
        cards.append(f'''<article class="card" data-id="{pid}" data-team="{team.get('abbrev', '')}" data-status="{entry['status']}">
  <div class="pair">{left}{right}</div>
  <header><strong>{html.escape(entry.get('name') or str(pid))}</strong><span style="--c:{team.get('hex', '#888')}">{team.get('abbrev', '')}</span></header>
  <p class="meta">{pid} · intento {entry.get('intentos', 0)} · {entry.get('kb_mp4', '—')} KB mp4 · {entry.get('kb_webm', '—')} KB webm · {entry.get('segundos', '—')} s</p>{note}
  <div class="actions"><button data-a="">Bien</button><button data-a="rehacer">Rehacer</button><button data-a="rechazar">Rechazar</button></div>
</article>''')
    counts = {status: sum(1 for e in manifest.values() if e['status'] == status) for status in ('ok', 'rechazado', 'error')}
    teams = ''.join(f'<button class="chip" data-team="{t["abbrev"]}">{t["abbrev"]}</button>' for t in TEAMS.values())
    python = f'& "{sys.executable}"' if ' ' in sys.executable else sys.executable
    page = PAGE.replace('{{CARDS}}', '\n'.join(cards)).replace('{{TEAMS}}', teams).replace('{{PY}}', json.dumps(python)).replace(
        '{{SUMMARY}}', f"{counts['ok']} listos · {counts['rechazado']} rechazados · {counts['error']} con error · {datetime.now():%d/%m %H:%M}")
    save_atomic(base / 'revision.html', page)


PAGE = r'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Revisión de clips</title>
<style>
:root{--bg:#f4f3ef;--card:#fff;--ink:#1d1f24;--muted:#646a73;--line:#dedbd2;--redo:#b8860b;--no:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#15171b;--card:#1f2228;--ink:#ecedef;--muted:#9aa1ab;--line:#30343c;--redo:#e0b341;--no:#f2766b;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
.top{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:12px max(16px,3vw);display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
h1{font-size:18px;margin:0}.summary{color:var(--muted)}.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:4px 10px;cursor:pointer;font:inherit}
.chip.on{background:var(--ink);color:var(--bg)}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;padding:16px max(16px,3vw) 160px}
.card{background:var(--card);border:2px solid var(--line);border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px}
.card[data-mark=rehacer]{border-color:var(--redo)}.card[data-mark=rechazar]{border-color:var(--no)}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:6px}.pair img,.pair video,.empty{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;background:#7776}
.empty{display:grid;place-items:center;color:var(--muted)}
header{display:flex;justify-content:space-between;gap:8px;align-items:center}header span{background:var(--c);color:#fff;border-radius:6px;padding:1px 7px;font-weight:700;font-size:12px}
.meta,.note{margin:0;color:var(--muted);font-size:12px}.note{color:var(--no)}
.actions{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.actions button{font:inherit;font-size:12px;padding:6px 0;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer}
.card:not([data-mark]) [data-a=""],.card[data-mark=rehacer] [data-a=rehacer],.card[data-mark=rechazar] [data-a=rechazar]{background:var(--ink);color:var(--bg)}
.bar{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px max(16px,3vw);display:flex;flex-direction:column;gap:6px}
.bar code{display:block;white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--bg);padding:8px;border-radius:8px;user-select:all}
.bar button{align-self:flex-start;font:inherit;padding:6px 12px;border-radius:8px;border:0;background:var(--ink);color:var(--bg);cursor:pointer}
</style></head><body>
<div class="top"><h1>Revisión de clips</h1><span class="summary">{{SUMMARY}}</span><div class="chips"><button class="chip on" data-team="">Todos</button>{{TEAMS}}<button class="chip" data-team="*">Marcados</button></div></div>
<main>
{{CARDS}}
</main>
<div class="bar"><span>Marca lo que no sirva (borde de color) y corre esto en la terminal, desde la raíz del repositorio:</span><code id="cmd"></code><button id="copy">Copiar</button></div>
<script>
const KEY = 'elplay-revision-animados';
const PY = {{PY}};
let marks = {};
try { marks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const cards = [...document.querySelectorAll('.card')];
const render = () => {
  for (const card of cards) { const m = marks[card.dataset.id]; if (m) card.dataset.mark = m; else delete card.dataset.mark; }
  const by = { rehacer: [], rechazar: [] };
  for (const [id, m] of Object.entries(marks)) if (by[m]) by[m].push(id);
  const parts = Object.entries(by).filter(([, ids]) => ids.length).map(([m, ids]) => `--${m} ${ids.join(',')}`);
  document.getElementById('cmd').textContent = parts.length ? `${PY} generador-de-imagen/animar.py ${parts.join(' ')}` : 'Nada marcado: todos los clips están bien.';
  try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch {}
};
document.querySelector('main').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-a]'); if (!button) return;
  const id = button.closest('.card').dataset.id;
  if (button.dataset.a) marks[id] = button.dataset.a; else delete marks[id];
  render();
});
document.querySelector('.chips').addEventListener('click', (event) => {
  const chip = event.target.closest('.chip'); if (!chip) return;
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
  const team = chip.dataset.team;
  for (const card of cards) card.hidden = team === '*' ? !marks[card.dataset.id] : !!team && card.dataset.team !== team;
});
document.getElementById('copy').addEventListener('click', async () => {
  const text = document.getElementById('cmd').textContent;
  try { await navigator.clipboard.writeText(text); } catch { getSelection().selectAllChildren(document.getElementById('cmd')); }
});
render();
</script></body></html>
'''


# ------------------------------------------------------------------------------------------------ principal

def main():
    parser = argparse.ArgumentParser(description='Versión animada de los retratos con ComfyUI y Wan 2.2 (docs/GENERADOR-DE-IMAGEN.md, Fase 2)')
    parser.add_argument('--revisar', action='store_true', help='solo revisa ComfyUI, nodos, modelos y ffmpeg')
    parser.add_argument('--piloto', action='store_true', help='6 clips, uno por equipo')
    parser.add_argument('--solo', type=ids_arg, default=set(), help='animar solo estos ids (aunque ya estén hechos)')
    parser.add_argument('--rehacer', type=ids_arg, default=set(), help='ids a animar otra vez con otra semilla')
    parser.add_argument('--rechazar', type=ids_arg, default=set(), help='ids cuyo clip no sirve')
    parser.add_argument('--limite', type=int, default=0, help='parar después de N clips')
    parser.add_argument('--pagina', action='store_true', help='solo rehace avatares/animados/revision.html')
    parser.add_argument('--comfy', default='http://127.0.0.1:8188', help='dirección de ComfyUI')
    parser.add_argument('--carpeta', default=str(ROOT / 'avatares'), help='carpeta de los retratos (por defecto avatares/)')
    parser.add_argument('--pasos', type=int, default=0, help='pasos del muestreo (por defecto los de la plantilla, 20)')
    parser.add_argument('--cuadros', type=int, default=FRAMES, help='cuadros que genera Wan (4n+1; 49 ≈ 2 s, que en bucle son 4)')
    parser.add_argument('--unet', help='archivo del modelo Wan 2.2 a usar')
    parser.add_argument('--clip', help='archivo del codificador de texto')
    parser.add_argument('--vae', help='archivo del VAE')
    args = parser.parse_args()
    if (args.cuadros - 1) % 4:
        sys.exit('--cuadros tiene que ser 4n+1 (49, 73, 97…)')

    base = Path(args.carpeta).resolve()
    salida = base / 'salida'
    out_dir = base / 'animados'
    uploads = base / 'fuentes' / 'animar'
    for folder in (out_dir, uploads):
        folder.mkdir(parents=True, exist_ok=True)
    portraits = load_manifest(salida / 'manifest.json')
    manifest_path = out_dir / 'manifest.json'
    manifest = load_manifest(manifest_path)

    if args.pagina:
        write_page(out_dir, manifest, portraits)
        log(f'Listo: {out_dir / "revision.html"}')
        return

    for pid in args.rechazar:
        if pid in manifest:
            manifest[pid].update(status='rechazado', nota='rechazado en la revisión')
            for suffix in ('.mp4', '.webm'):
                (out_dir / f'{pid}{suffix}').unlink(missing_ok=True)
    if args.rechazar:
        write_manifest(manifest_path, manifest)
        log(f'Rechazados: {sum(1 for pid in args.rechazar if pid in manifest)}')
        if not args.rehacer:
            write_page(out_dir, manifest, portraits)
            return

    comfy = Comfy(args.comfy)
    try:
        setup = configure(comfy, args)
    except SetupError as error:
        sys.exit(str(error))
    log('ComfyUI listo para animar:')
    log(f"  modelo  {setup['unet']}")
    log(f"  texto   {setup['clip']}")
    log(f"  vae     {setup['vae']}")
    log(f"  {setup['frames']} cuadros a {SIDE} px (ida y vuelta: {(setup['frames'] * 2 - 2) / FPS:.1f} s a {FPS} cps), "
        f"{setup['steps'] or setup['flow']['3']['inputs']['steps']} pasos · ffmpeg {ffmpeg_path()}")
    if args.revisar:
        good = eligible(portraits, salida)
        log(f'Retratos buenos para animar: {len(good)}')
        return

    good = {entry['personId']: entry for entry in eligible(portraits, salida)}

    def finished(pid):
        entry = manifest.get(pid, {})
        if entry.get('status') == 'rechazado':
            return True
        return entry.get('status') == 'ok' and entry.get('retrato') == portrait_version(good[pid]) and (out_dir / f'{pid}.mp4').exists()

    if args.rehacer:
        queue = [good[pid] for pid in sorted(args.rehacer) if pid in good]
    elif args.solo:
        queue = [good[pid] for pid in sorted(args.solo) if pid in good]
    elif args.piloto:
        queue, teams = [], set()
        for entry in sorted(good.values(), key=lambda e: (e.get('teamId') or 0, e.get('name') or '')):
            if entry['teamId'] in teams:
                continue
            teams.add(entry['teamId'])
            if not finished(entry['personId']):
                queue.append(entry)
    else:
        queue = [entry for entry in sorted(good.values(), key=lambda e: (e.get('teamId') or 0, e.get('name') or '')) if not finished(entry['personId'])]
    if args.limite:
        queue = queue[:args.limite]
    log(f'Por animar: {len(queue)}')

    done, failures_in_row, durations = 0, 0, []
    try:
        for index, portrait in enumerate(queue, 1):
            pid, team_id = portrait['personId'], portrait['teamId']
            label = f"[{index}/{len(queue)}] {portrait['name']} ({TEAMS.get(team_id, {}).get('abbrev', '?')})"
            previous = manifest.get(pid, {})
            attempt = previous.get('intentos', 0) + 1
            seed = (pid * 7919 + attempt * 104729) % (2 ** 48)
            started = time.time()
            try:
                # El retrato a 704 px (el tamaño que genera Wan) y en PNG para subirlo
                still = uploads / f'{pid}.png'
                Image.open(salida / portrait['file']).convert('RGB').resize((SIDE, SIDE), Image.LANCZOS).save(still)
                image = comfy.upload(still, f'elplay-animar-{pid}.png')
                raw = run_video(comfy, build_graph(setup, image, PROMPT, seed, pid))
                kb_mp4, kb_webm = finish(raw, out_dir / f'{pid}.mp4', out_dir / f'{pid}.webm')
            except SetupError as error:
                sys.exit(str(error))
            except Exception as error:
                failures_in_row += 1
                manifest[pid] = {**previous, 'personId': pid, 'name': portrait['name'], 'teamId': team_id, 'status': 'error', 'intentos': attempt, 'nota': str(error)[:300]}
                write_manifest(manifest_path, manifest)
                log(f'{label}: falló ({error})')
                if failures_in_row >= 3:
                    sys.exit('Tres fallos seguidos: se para aquí. Revisa ComfyUI (su ventana dice el error) y vuelve a correrlo; sigue donde quedó.')
                continue
            failures_in_row = 0
            seconds = round(time.time() - started)
            manifest[pid] = {'personId': pid, 'name': portrait['name'], 'teamId': team_id, 'status': 'ok', 'intentos': attempt, 'semilla': seed,
                             'retrato': portrait_version(portrait), 'archivos': [f'{pid}.mp4', f'{pid}.webm'], 'kb_mp4': kb_mp4, 'kb_webm': kb_webm,
                             'segundos': seconds, 'modelo': setup['unet'], 'generado': datetime.now().isoformat(timespec='seconds'), 'nota': ''}
            write_manifest(manifest_path, manifest)
            done += 1
            durations.append(seconds)
            average = sum(durations[-10:]) / len(durations[-10:])
            left = (len(queue) - index) * average
            log(f'{label}: listo en {seconds} s ({kb_mp4} KB mp4, {kb_webm} KB webm) · faltan ~{int(left // 3600)} h {int(left % 3600 // 60)} min')
    except KeyboardInterrupt:
        log('\nParado. Lo hecho quedó guardado; vuelve a correrlo para seguir.')
    finally:
        write_page(out_dir, manifest, portraits)
        comfy.free()
    log(f'Animados: {done}. Revisa {out_dir / "revision.html"}')


if __name__ == '__main__':
    main()
