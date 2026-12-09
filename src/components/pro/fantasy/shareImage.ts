// Imagen del equipo para compartir (1080 × 1350): las 6 fotos con la corona del capitán, los puntos de cada uno, el total
// del día y el puesto en la tabla. Se dibuja en canvas con el degradado de la marca (variables --pro-grad-* de la app).
import { loadPhotoIndex, photoSources } from '../../../lib/photos';

export interface ShareSlot {
    id: number;
    name: string;
    teamId: number;
    teamLogo: string | null;
    teamColor: string;
    /** Puntos (con la corona) o null si su juego no ha empezado */
    points: number | null;
    captain: boolean;
}

export interface ShareCardData {
    title: string;
    subtitle: string;
    league: string;
    slots: ShareSlot[];
    total: string;
    unit: string;
    split: string;
    rank: string | null;
    site: string;
}

const W = 1080;
const H = 1350;
const SANS = 'Outfit, system-ui, sans-serif';
const DISPLAY = '"Barlow Condensed", Outfit, sans-serif';

const font = (weight: number, size: number, family = SANS) => `${weight} ${Math.round(size)}px ${family}`;

/** Color de una variable RGB de la app («30 79 216» → rgb(30 79 216)) con respaldo */
const brand = (name: string, fallback: string) => {
    try {
        const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return value ? `rgb(${value})` : fallback;
    } catch {
        return fallback;
    }
};

const loadImage = (src: string, timeout = 6000): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = setTimeout(() => resolve(null), timeout);
        img.onload = () => {
            clearTimeout(timer);
            resolve(img.naturalWidth > 0 ? img : null);
        };
        img.onerror = () => {
            clearTimeout(timer);
            resolve(null);
        };
        img.src = src;
    });

const loadPhoto = async (slot: ShareSlot) => {
    const index = await loadPhotoIndex();
    for (const source of photoSources(slot.id, slot.name, slot.teamId, index, 360)) {
        const img = await loadImage(source.url);
        if (img) return img;
    }
    return null;
};

const ensureFonts = async () => {
    if (typeof document === 'undefined' || !document.fonts) return;
    await Promise.all(['600 40px Outfit', '800 40px Outfit', '900 40px Outfit', '800 40px "Barlow Condensed"'].map((value) => document.fonts.load(value).catch(() => undefined)));
};

const initialsOf = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();

/** Achica la letra hasta que quepa */
const fit = (ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight: number, family = SANS) => {
    let current = size;
    ctx.font = font(weight, current, family);
    while (ctx.measureText(text).width > max && current > 18) {
        current -= 2;
        ctx.font = font(weight, current, family);
    }
};

const crown = (ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) => {
    const w = size;
    const h = size * 0.7;
    ctx.save();
    ctx.translate(cx - w / 2, cy - h / 2);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w * 0.27, h * 0.55);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(w * 0.73, h * 0.55);
    ctx.lineTo(w, h * 0.25);
    ctx.lineTo(w * 0.86, h);
    ctx.lineTo(w * 0.14, h);
    ctx.closePath();
    ctx.fillStyle = '#f2b84b';
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
};

/** Dibuja la imagen y la devuelve en un canvas */
export const renderFantasyCard = async (data: ShareCardData): Promise<HTMLCanvasElement> => {
    await ensureFonts();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas no disponible');

    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, brand('--pro-grad-1', '#1e4fd8'));
    gradient.addColorStop(0.55, brand('--pro-grad-2', '#6d28d9'));
    gradient.addColorStop(1, brand('--pro-grad-3', '#e11d48'));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    // Velo oscuro abajo para que el total se lea siempre
    const shade = ctx.createLinearGradient(0, H * 0.55, 0, H);
    shade.addColorStop(0, 'rgba(11,12,16,0)');
    shade.addColorStop(1, 'rgba(11,12,16,0.45)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    const [logo, ...photos] = await Promise.all([loadImage('/logo.svg'), ...data.slots.map(loadPhoto)]);
    const logos = await Promise.all(data.slots.map((slot) => (slot.teamLogo ? loadImage(slot.teamLogo) : Promise.resolve(null))));

    // Cabecera
    if (logo) ctx.drawImage(logo, 72, 72, 96, 96);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'alphabetic';
    ctx.font = font(900, 52);
    ctx.fillText(data.title, 188, 118);
    ctx.font = font(600, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(data.subtitle, 188, 162);
    ctx.font = font(800, 30);
    const chip = ctx.measureText(data.league).width + 48;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(W - 72 - chip, 88, chip, 60, 30);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(data.league, W - 72 - chip + 24, 129);

    // Las 6 fotos en dos filas de tres
    const cols = 3;
    const cell = (W - 144) / cols;
    const r = 108;
    data.slots.slice(0, 6).forEach((slot, index) => {
        const cx = 72 + cell * (index % cols) + cell / 2;
        const cy = 360 + Math.floor(index / cols) * 380;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = slot.teamColor;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        const photo = photos[index];
        if (photo) {
            const scale = Math.max((r * 2) / photo.naturalWidth, (r * 2) / photo.naturalHeight);
            const w = photo.naturalWidth * scale;
            const h = photo.naturalHeight * scale;
            ctx.drawImage(photo, cx - w / 2, cy - h / 2, w, h);
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.font = font(800, 80);
            ctx.textAlign = 'center';
            ctx.fillText(initialsOf(slot.name), cx, cy + 28);
            ctx.textAlign = 'left';
        }
        ctx.restore();
        const badge = logos[index];
        if (badge) {
            ctx.beginPath();
            ctx.arc(cx + r * 0.72, cy + r * 0.72, 38, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.drawImage(badge, cx + r * 0.72 - 28, cy + r * 0.72 - 28, 56, 56);
        }
        if (slot.captain) crown(ctx, cx, cy - r - 26, 64);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        fit(ctx, slot.name, cell - 24, 36, 800);
        ctx.fillText(slot.name, cx, cy + r + 58);
        ctx.font = font(800, 54, DISPLAY);
        ctx.fillText(slot.points === null ? '—' : String(slot.points).replace('-', '−'), cx, cy + r + 116);
        ctx.textAlign = 'left';
    });

    // Total, desglose, puesto y sitio
    ctx.fillStyle = '#ffffff';
    ctx.font = font(800, 220, DISPLAY);
    ctx.fillText(data.total, 72, H - 110);
    const totalWidth = ctx.measureText(data.total).width;
    ctx.font = font(800, 56);
    ctx.fillText(data.unit, 72 + totalWidth + 16, H - 118);
    ctx.font = font(600, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(data.split, 76, H - 64);
    ctx.textAlign = 'right';
    if (data.rank) {
        ctx.font = font(800, 38);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(data.rank, W - 72, H - 118);
    }
    ctx.font = font(700, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(data.site, W - 72, H - 64);
    ctx.textAlign = 'left';
    return canvas;
};

export const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
    new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no se pudo crear la imagen'))), 'image/png'));
