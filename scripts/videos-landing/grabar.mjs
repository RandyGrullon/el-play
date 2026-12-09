// Graba clips de El Play (web en modo simulado) para la landing: Chrome a tamaño de teléfono, en español y oscuro,
// cuadro a cuadro con el screencast de DevTools, y los pasa a MP4 (H.264) con el ffmpeg portátil.
// Uso: node grabar.mjs <base> <clip|todos>     base = http://localhost:5192
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const FFMPEG = require('@ffmpeg-installer/ffmpeg').path;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'out');
const RAW = path.join(HERE, 'raw');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.argv[2] || 'http://localhost:5192';
const WHICH = process.argv[3] || 'todos';
const LIVE = 1007940;
const W = 390;
const H = 844;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Toques visibles (un círculo que se desvanece) y sin el botón de las herramientas de desarrollo
const PREP = () => {
    try {
        localStorage.setItem('i18n_lng', 'es');
        localStorage.setItem('el-play-install-banner', JSON.stringify(Date.now()));
    } catch {}
    const style = () => {
        const css = document.createElement('style');
        css.textContent = `.tsqd-parent-container{display:none!important}
.__tap{position:fixed;z-index:2147483647;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;pointer-events:none;
background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.85);box-shadow:0 0 18px rgba(0,0,0,.35);animation:__tap .55s ease-out forwards}
@keyframes __tap{from{transform:scale(.55);opacity:1}to{transform:scale(1.35);opacity:0}}`;
        document.documentElement.appendChild(css);
        window.addEventListener('pointerdown', (event) => {
            const dot = document.createElement('div');
            dot.className = '__tap';
            dot.style.left = `${event.clientX}px`;
            dot.style.top = `${event.clientY}px`;
            document.documentElement.appendChild(dot);
            setTimeout(() => dot.remove(), 700);
        }, true);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', style);
    else style();
};

class Recorder {
    constructor(page, name) {
        this.page = page;
        this.name = name;
        this.frames = [];
        this.dir = path.join(RAW, name);
    }
    async start() {
        fs.rmSync(this.dir, { recursive: true, force: true });
        fs.mkdirSync(this.dir, { recursive: true });
        this.cdp = await this.page.context().newCDPSession(this.page);
        this.cdp.on('Page.screencastFrame', async (frame) => {
            const file = path.join(this.dir, `f${String(this.frames.length).padStart(5, '0')}.jpg`);
            fs.writeFileSync(file, Buffer.from(frame.data, 'base64'));
            this.frames.push({ file, t: frame.metadata.timestamp });
            try {
                await this.cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
            } catch {}
        });
        await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 });
    }
    async stop() {
        await this.cdp.send('Page.stopScreencast');
        await sleep(200);
        // Duración de cada cuadro = hasta el siguiente (el último, 1/30 s); ffmpeg lo pasa a 30 cuadros por segundo
        const list = this.frames
            .map((frame, index) => {
                const next = this.frames[index + 1];
                const duration = next ? Math.max(0.001, next.t - frame.t) : 1 / 30;
                return `file '${frame.file.replace(/\\/g, '/')}'\nduration ${duration.toFixed(4)}`;
            })
            .join('\n');
        const listFile = path.join(this.dir, 'list.txt');
        fs.writeFileSync(listFile, `${list}\nfile '${this.frames[this.frames.length - 1].file.replace(/\\/g, '/')}'\n`);
        fs.mkdirSync(OUT, { recursive: true });
        const mp4 = path.join(OUT, `${this.name}.mp4`);
        execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', 'fps=30,scale=720:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-movflags', '+faststart', '-an', mp4]);
        // Póster: el cuadro a 1/3 del clip
        const poster = path.join(OUT, `${this.name}.jpg`);
        const seconds = (this.frames[this.frames.length - 1].t - this.frames[0].t) / 3;
        execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', seconds.toFixed(2), '-i', mp4, '-frames:v', '1', '-q:v', '4', poster]);
        const size = fs.statSync(mp4).size;
        console.log(`${this.name}: ${this.frames.length} cuadros, ${(this.frames[this.frames.length - 1].t - this.frames[0].t).toFixed(1)} s, ${(size / 1024 / 1024).toFixed(2)} MB`);
    }
}

// Desplazamiento suave (como un dedo) de la página, con aceleración y frenado
const swipe = async (page, dy, ms = 900) => {
    await page.evaluate(
        ({ dy, ms }) =>
            new Promise((resolve) => {
                const from = window.scrollY;
                const start = performance.now();
                const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
                const step = (now) => {
                    const t = Math.min(1, (now - start) / ms);
                    window.scrollTo(0, from + dy * ease(t));
                    if (t < 1) requestAnimationFrame(step);
                    else resolve();
                };
                requestAnimationFrame(step);
            }),
        { dy, ms }
    );
};
const tap = async (page, locator) => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
};
// Espera a que termine la animación de la jugada (se va el botón de cerrar)
const waitAnimation = async (page, max = 12000) => {
    const close = page.getByRole('button', { name: 'Cerrar la animación' });
    try {
        await close.waitFor({ state: 'visible', timeout: 3000 });
        await close.waitFor({ state: 'detached', timeout: max });
    } catch {}
};

// El juego en vivo fijo (la foto tomada al arrancar el simulador: el jonrón entre las últimas 12 jugadas) y, si se
// pide, cambiado (efectos y ¡Playball!) sin tocar el servidor
const SNAPSHOT = JSON.parse(fs.readFileSync(path.join(HERE, 'juego-1007940.json'), 'utf8'));
const patchGame = async (page, edit = { current: null }) => {
    await page.route(`**/api/v2/game/${LIVE}*`, async (route) => {
        const json = structuredClone(SNAPSHOT);
        // Que no salga «no se ha actualizado desde hace…»: la foto es de hace unos minutos
        const now = new Date().toISOString();
        json.updatedAt = now;
        json.lastPlayAt = now;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(edit.current ? edit.current(json) : json) });
    });
    return edit;
};

const CLIPS = {
    // Portada → juego en vivo: el marcador, el conteo y la zona pitcheo a pitcheo
    'en-vivo': async (page, rec) => {
        await page.goto(`${BASE}/`);
        await page.getByText('Tigres del Licey').first().waitFor();
        await sleep(1200);
        await rec.start();
        await sleep(1500);
        await swipe(page, 260, 900);
        await sleep(700);
        await swipe(page, -260, 700);
        await sleep(500);
        await tap(page, page.locator(`a[href="/juego/${LIVE}"]`).first());
        await page.waitForURL(`**/juego/${LIVE}`);
        await sleep(5200);
        await tap(page, page.getByRole('button', { name: 'Zona' }).first());
        await sleep(5600);
        await rec.stop();
    },
    // La repetición de jugadas: jonrón, ponche y sencillo
    jugadas: async (page, rec) => {
        await patchGame(page);
        await page.goto(`${BASE}/juego/${LIVE}`);
        const homer = page.getByRole('button', { name: 'Ver la jugada otra vez: Jonrón' }).first();
        await homer.waitFor();
        await homer.scrollIntoViewIfNeeded();
        await swipe(page, -120, 300);
        await sleep(800);
        await rec.start();
        await sleep(900);
        await tap(page, homer);
        await waitAnimation(page);
        await sleep(1500);
        await tap(page, page.getByRole('button', { name: 'Ver la jugada otra vez: Ponche' }).first());
        await waitAnimation(page);
        await sleep(1500);
        await tap(page, page.getByRole('button', { name: 'Ver la jugada otra vez: Sencillo' }).last());
        await waitAnimation(page);
        await sleep(900);
        await rec.stop();
    },
    // El terreno con los jugadores; entrar a uno y volver al terreno
    terreno: async (page, rec) => {
        await patchGame(page);
        await page.goto(`${BASE}/juego/${LIVE}`);
        const open = page.getByRole('button', { name: 'Ver el terreno' });
        await open.waitFor();
        await sleep(1000);
        await rec.start();
        await sleep(800);
        await tap(page, open);
        const dialog = page.getByRole('dialog', { name: 'El terreno' });
        await dialog.waitFor();
        await sleep(3200);
        const player = dialog.locator('a[href^="/jugador/"]').nth(4);
        if (await player.count()) {
            await tap(page, player);
            await page.waitForURL('**/jugador/**');
            await sleep(2600);
            await swipe(page, 400, 1000);
            await sleep(900);
            await page.goBack();
            await dialog.waitFor();
            await sleep(2600);
        } else {
            await sleep(4000);
        }
        await rec.stop();
    },
    // Líderes y estadísticas
    estadisticas: async (page, rec) => {
        await page.goto(`${BASE}/lideres`);
        await sleep(2500);
        await rec.start();
        await sleep(1400);
        const chip = page.getByRole('button', { name: 'Promedio de bateo' }).first();
        if (await chip.count()) {
            await tap(page, chip);
            await sleep(1800);
        }
        await swipe(page, 380, 1300);
        await sleep(1200);
        const tab = page.getByRole('link', { name: 'Estadísticas' }).first();
        if (await tab.count()) await tap(page, tab);
        else await page.goto(`${BASE}/estadisticas`);
        await sleep(2400);
        await swipe(page, 520, 1700);
        await sleep(1400);
        await swipe(page, 520, 1700);
        await sleep(1400);
        await rec.stop();
    },
    // Posiciones y la carrera de los equipos
    posiciones: async (page, rec) => {
        await page.goto(`${BASE}/posiciones`);
        await sleep(2500);
        await rec.start();
        await sleep(1800);
        await swipe(page, 330, 1600);
        await sleep(1400);
        await swipe(page, 330, 1600);
        await sleep(2600);
        await swipe(page, -660, 1800);
        await sleep(1200);
        await rec.stop();
    },
    // Juego detenido: apagón, tormenta eléctrica y niebla (cambian sin recargar, con su fundido)
    efectos: async (page, rec) => {
        const edit = await patchGame(page);
        const delayed = (state) => (json) => ({ ...json, detailedState: state });
        const refetch = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        edit.current = delayed('Delayed: Power');
        await page.goto(`${BASE}/juego/${LIVE}`);
        await page.getByText('Tigres del Licey').first().waitFor();
        await sleep(2500);
        await rec.start();
        await sleep(5500);
        edit.current = delayed('Delayed: Lightning');
        await refetch();
        await sleep(6000);
        edit.current = delayed('Delayed: Fog');
        await refetch();
        await sleep(6000);
        await rec.stop();
    },
    // ¡Playball!: las luces del play al empezar el juego (alta de la 1.ª, 0-0)
    playball: async (page, rec) => {
        const edit = await patchGame(page);
        const first = (json, detailedState) => ({
            ...json,
            detailedState,
            inning: { ...(json.inning || {}), n: 1, ordinal: '1st', isTop: true, state: 'Top' },
            away: { ...json.away, runs: 0, hits: 0, errors: 0 },
            home: { ...json.home, runs: 0, hits: 0, errors: 0 },
            linescore: [{ n: 1, away: 0, home: 0 }],
            atBats: [],
            currentAtBat: null,
            runners: { first: false, second: false, third: false },
            count: { balls: 0, strikes: 0, outs: 0 }
        });
        edit.current = (json) => first(json, 'Warmup');
        await page.goto(`${BASE}/juego/${LIVE}`);
        await page.getByText('Tigres del Licey').first().waitFor();
        await sleep(1500);
        await rec.start();
        await sleep(1500);
        edit.current = (json) => first(json, 'In Progress');
        // Que la app lea otra vez enseguida (como al volver a la app)
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await sleep(7500);
        await rec.stop();
    }
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
try {
    const names = WHICH === 'todos' ? Object.keys(CLIPS) : WHICH.split(',');
    for (const name of names) {
        const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'es-DO', timezoneId: 'America/Santo_Domingo', reducedMotion: 'no-preference' });
        await context.addInitScript(PREP);
        // Sin fotos de peloteros: los nombres del simulador son inventados y la foto sería de una persona real
        await context.route('https://img.mlbstatic.com/mlb-photos/**', (route) => route.abort());
        const page = await context.newPage();
        const rec = new Recorder(page, name);
        try {
            await CLIPS[name](page, rec);
        } catch (error) {
            console.log(`FALLA ${name}: ${error.message}`);
            await page.screenshot({ path: path.join(OUT, `${name}-falla.png`) }).catch(() => {});
        }
        await context.close();
    }
} finally {
    await browser.close();
}
