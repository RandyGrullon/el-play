// Piezas para dibujar las imágenes PRO para compartir (cara a cara y ficha) en un <canvas> a tamaño real.
// Fotos y logos de mlbstatic se pueden usar en canvas (Access-Control-Allow-Origin: *); las del uniforme de LIDOM
// las sirve nuestra API. Si una foto no carga se dibujan las iniciales.
import { loadPhotoIndex, photoSources } from '../../../lib/photos';

export const IMAGE_W = 1080;
export const SANS = 'Outfit, system-ui, sans-serif';
export const DISPLAY = '"Barlow Condensed", Outfit, sans-serif';

/** Paleta fija de la imagen (oscura, como la ventana PRO del diseño): no depende del tema de quien la recibe */
export const IMG = {
    bg: '#0b0c10',
    surface: '#16181f',
    raised: '#20232c',
    ink: '#f1f2f6',
    muted: '#9a9db0',
    faint: '#636778',
    good: '#2563eb',
    bad: '#c2410c',
    mid: '#64748b',
    fantasy: '#a78bfa',
    gradient: ['#1e4fd8', '#6d28d9', '#e11d48']
};

export const font = (weight: number, size: number, family = SANS) => `${weight} ${Math.round(size)}px ${family}`;

/** Achica la letra hasta que el texto quepa */
export const fitText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight: number, family = SANS, min = 20) => {
    let current = size;
    ctx.font = font(weight, current, family);
    while (ctx.measureText(text).width > maxWidth && current > min) {
        current -= 2;
        ctx.font = font(weight, current, family);
    }
    return current;
};

export const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
};

export const brandGradient = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) => {
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, IMG.gradient[0]);
    gradient.addColorStop(0.55, IMG.gradient[1]);
    gradient.addColorStop(1, IMG.gradient[2]);
    return gradient;
};

/** Texto sobre el color de un equipo: blanco salvo fondos claros (AGU) */
export const inkOn = (hex: string) => {
    const value = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#14151a' : '#ffffff';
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

/** La mejor foto que cargue (uniforme del equipo, MLB, MiLB), o null */
export const loadPhoto = async (personId: number, name: string, teamId: number | null | undefined, size = 360) => {
    const sources = photoSources(personId, name, teamId, await loadPhotoIndex().catch(() => undefined), size);
    for (const source of sources) {
        const img = await loadImage(source.url);
        if (img) return img;
    }
    return null;
};

/** Foto en círculo (o iniciales en el color del equipo si no hay foto) */
export const drawAvatar = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, name: string, cx: number, cy: number, r: number, color: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.clip();
    if (img) {
        const scale = Math.max((2 * r) / img.naturalWidth, (2 * r) / img.naturalHeight);
        const w = img.naturalWidth * scale;
        const h = img.naturalHeight * scale;
        ctx.drawImage(img, cx - w / 2, cy - r, w, h);
    } else {
        ctx.fillStyle = color;
        ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        ctx.fillStyle = inkOn(color);
        ctx.font = font(900, r * 0.8);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const initials = name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0])
            .join('')
            .toUpperCase();
        ctx.fillText(initials, cx, cy + r * 0.04);
    }
    ctx.restore();
};

/** Marca de El Play abajo: «El Play · PRO» y el sitio */
export const drawFooter = (ctx: CanvasRenderingContext2D, height: number, note: string) => {
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = IMG.ink;
    ctx.font = font(900, 40);
    ctx.fillText('El Play', 64, height - 64);
    const width = ctx.measureText('El Play').width;
    roundRect(ctx, 64 + width + 16, height - 98, 88, 40, 20);
    ctx.fillStyle = brandGradient(ctx, 64 + width + 16, height - 98, 64 + width + 104, height - 58);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(800, 22);
    ctx.textAlign = 'center';
    ctx.fillText('PRO', 64 + width + 60, height - 70);
    ctx.textAlign = 'right';
    ctx.fillStyle = IMG.muted;
    ctx.font = font(600, 26);
    ctx.fillText(note, IMAGE_W - 64, height - 66);
};

/** Comparte el archivo (hoja del sistema en el teléfono) o lo descarga donde no se puede compartir archivos */
export const shareOrDownload = async (canvas: HTMLCanvasElement, fileName: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> => {
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('no se pudo crear la imagen'))), 'image/png'));
    const file = new File([blob], fileName, { type: 'image/png' });
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: 'El Play', text });
            return 'shared';
        } catch (error) {
            if ((error as Error).name === 'AbortError') return 'cancelled';
        }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'downloaded';
};

/** Las letras del sitio (Outfit y Barlow) antes de dibujar */
export const ensureImageFonts = async () => {
    if (typeof document === 'undefined' || !document.fonts) return;
    await Promise.all(['400 40px Outfit', '600 40px Outfit', '800 40px Outfit', '900 40px Outfit', '800 40px "Barlow Condensed"'].map((value) => document.fonts.load(value).catch(() => undefined)));
};

export const slug = (text: string) =>
    text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
