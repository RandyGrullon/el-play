// Imagen PRO del final para compartir (1080 × 1350): R-H-E de los dos, decisiones, dos figuras con su Game Score,
// la serie y la gráfica de probabilidad de ganar. Se dibuja en un canvas con los datos reales del juego; es una
// imagen fija, así que va siempre en la «ventana PRO» oscura, con los colores de cada equipo.
import { ensureFonts } from '../../../../share/render';
import { loadPhotoIndex, photoSources } from '../../../../lib/photos';

export interface ShareTeam {
    id: number;
    abbrev: string;
    name: string;
    logo: string | null;
    color: string;
    runs: number;
    hits: number;
    errors: number;
    winner: boolean;
}

export interface ShareFigure {
    id: number;
    teamId: number;
    name: string;
    line: string;
    color: string;
}

export interface SharePro {
    away: ShareTeam;
    home: ShareTeam;
    /** «FINAL · VIE 16 OCT · QUISQUEYA» */
    meta: string;
    /** «Serie LIC 1-0» */
    series: string | null;
    /** Decisiones con su sigla en el idioma activo: G / P / SV (W / L / SV en inglés) */
    decisions: { kind: 'win' | 'loss' | 'save'; tag: string; text: string }[];
    figures: ShareFigure[];
    /** Probabilidad del visitante por turno (0-100) */
    winProb: number[];
    site: string;
    labels: { hits: string; errors: string };
}

const W = 1080;
const H = 1350;
const SANS = 'Outfit, system-ui, sans-serif';
const DISPLAY = '"Barlow Condensed", Outfit, sans-serif';
const BG = '#0b0c10';
const SURFACE = '#20232c';
const INK = '#f1f2f6';
const MUTED = '#9a9db0';
const UP = '#34c778';
const DOWN = '#ff5a5f';

const font = (weight: number, size: number, family = SANS) => `${weight} ${Math.round(size)}px ${family}`;

const inkOn = (hex: string) => {
    const value = parseInt(hex.replace('#', '').slice(0, 6), 16);
    const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#14151a' : '#ffffff';
};

const alpha = (hex: string, a: number) => {
    const value = parseInt(hex.replace('#', '').slice(0, 6), 16);
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${a})`;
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

const loadPhoto = async (figure: ShareFigure) => {
    const sources = photoSources(figure.id, figure.name, figure.teamId, await loadPhotoIndex().catch(() => undefined), 240);
    for (const source of sources) {
        const img = await loadImage(source.url);
        if (img) return img;
    }
    return null;
};

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

const circleImage = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, x: number, y: number, size: number, fallback: string, initials: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = img ? '#ffffff' : fallback;
    ctx.fill();
    if (img) {
        ctx.clip();
        const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
        const sw = size / scale;
        const sh = size / scale;
        ctx.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, sh, x, y, size, size);
    } else {
        ctx.fillStyle = inkOn(fallback);
        ctx.font = font(800, size * 0.36);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, x + size / 2, y + size / 2 + 2);
    }
    ctx.restore();
};

const logoBadge = async (ctx: CanvasRenderingContext2D, team: ShareTeam, x: number, y: number, size: number) => {
    const img = team.logo ? await loadImage(team.logo) : null;
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    if (img) ctx.drawImage(img, x + size * 0.12, y + size * 0.12, size * 0.76, size * 0.76);
};

/** Dibuja la imagen y devuelve el canvas */
export const renderSharePro = async (data: SharePro): Promise<HTMLCanvasElement> => {
    await ensureFonts();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;

    // Fondo con borde degradado de la marca
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, '#1e4fd8');
    gradient.addColorStop(0.55, '#6d28d9');
    gradient.addColorStop(1, '#e11d48');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    roundRect(ctx, 10, 10, W - 20, H - 20, 64);
    ctx.fillStyle = BG;
    ctx.fill();
    ctx.save();
    roundRect(ctx, 10, 10, W - 20, H - 20, 64);
    ctx.clip();

    // Mitades con el color de cada equipo
    const top = 360;
    const half = (W - 20) / 2;
    for (const [index, team] of [data.away, data.home].entries()) {
        const x0 = 10 + index * half;
        ctx.fillStyle = team.color;
        ctx.fillRect(x0, 10, half, top);
        const ink = inkOn(team.color);
        const right = index === 1;
        const pad = 52;
        await logoBadge(ctx, team, right ? x0 + half - pad - 70 : x0 + pad, 56, 70);
        ctx.fillStyle = ink;
        ctx.textAlign = right ? 'right' : 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = font(800, 46);
        ctx.fillText(team.abbrev, right ? x0 + half - pad - 90 : x0 + pad + 90, 106);
        ctx.font = font(800, 210, DISPLAY);
        ctx.globalAlpha = team.winner ? 1 : 0.8;
        ctx.fillText(String(team.runs), right ? x0 + half - pad : x0 + pad, 330);
        ctx.globalAlpha = 1;
        const big = ctx.measureText(String(team.runs)).width;
        ctx.font = font(700, 40, DISPLAY);
        const he = `${team.hits} ${data.labels.hits} · ${team.errors} ${data.labels.errors}`;
        ctx.fillText(he, right ? x0 + half - pad - big - 24 : x0 + pad + big + 24, 318);
    }

    // Fecha, serie y decisiones
    let y = top + 90;
    ctx.textBaseline = 'alphabetic';
    ctx.font = font(700, 30);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'left';
    ctx.fillText(data.meta, 60, y);
    if (data.series) {
        ctx.textAlign = 'right';
        ctx.fillText(data.series, W - 60, y);
    }
    y += 64;
    ctx.textAlign = 'left';
    let x = 60;
    for (const decision of data.decisions) {
        ctx.font = font(800, 34);
        ctx.fillStyle = decision.kind === 'win' ? UP : decision.kind === 'loss' ? DOWN : INK;
        ctx.fillText(decision.tag, x, y);
        x += ctx.measureText(decision.tag).width + 12;
        ctx.fillStyle = INK;
        ctx.font = font(700, 34);
        ctx.fillText(decision.text, x, y);
        x += ctx.measureText(decision.text).width + 40;
        if (x > W - 200) {
            x = 60;
            y += 50;
        }
    }

    // Dos figuras
    y += 46;
    const cardW = (W - 120 - 24) / 2;
    const photos = await Promise.all(data.figures.slice(0, 2).map((figure) => loadPhoto(figure)));
    data.figures.slice(0, 2).forEach((figure, index) => {
        const cx = 60 + index * (cardW + 24);
        roundRect(ctx, cx, y, cardW, 150, 36);
        ctx.fillStyle = SURFACE;
        ctx.fill();
        const initials = figure.name
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join('');
        circleImage(ctx, photos[index], cx + 24, y + 27, 96, figure.color, initials);
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        ctx.font = font(800, 34);
        ctx.fillText(figure.name, cx + 140, y + 66, cardW - 160);
        ctx.fillStyle = MUTED;
        ctx.font = font(600, 28);
        ctx.fillText(figure.line, cx + 140, y + 108, cardW - 160);
    });
    if (data.figures.length) y += 150 + 40;

    // Probabilidad de ganar (visitante arriba, local abajo)
    if (data.winProb.length > 1) {
        // La gráfica llena lo que queda hasta el pie
        const chartH = Math.max(230, H - 150 - y - 40);
        ctx.font = font(800, 24);
        ctx.fillStyle = MUTED;
        ctx.textAlign = 'left';
        ctx.fillText(`${data.away.abbrev} 100 %`, 60, y + 4);
        ctx.fillText(`${data.home.abbrev} 100 %`, 60, y + chartH + 34);
        y += 16;
        const mid = y + chartH / 2;
        const sx = (i: number) => 60 + (i / (data.winProb.length - 1)) * (W - 120);
        const sy = (value: number) => y + chartH - (value / 100) * chartH;
        const area = () => {
            ctx.beginPath();
            ctx.moveTo(sx(0), mid);
            data.winProb.forEach((value, i) => ctx.lineTo(sx(i), sy(value)));
            ctx.lineTo(sx(data.winProb.length - 1), mid);
            ctx.closePath();
        };
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, y, W, chartH / 2);
        ctx.clip();
        area();
        ctx.fillStyle = alpha(data.away.color, 0.75);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, mid, W, chartH / 2);
        ctx.clip();
        area();
        ctx.fillStyle = alpha(data.home.color, 0.75);
        ctx.fill();
        ctx.restore();
        ctx.setLineDash([8, 10]);
        ctx.strokeStyle = 'rgba(241, 242, 246, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(60, mid);
        ctx.lineTo(W - 60, mid);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        data.winProb.forEach((value, i) => (i ? ctx.lineTo(sx(i), sy(value)) : ctx.moveTo(sx(i), sy(value))));
        ctx.stroke();
        y += chartH + 40;
    }

    // Pie: marca y sitio
    const footer = H - 90;
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = font(900, 44);
    ctx.fillText('El Play', 60, footer);
    const brand = ctx.measureText('El Play').width;
    const badgeX = 60 + brand + 18;
    roundRect(ctx, badgeX, footer - 36, 96, 44, 22);
    const pill = ctx.createLinearGradient(badgeX, 0, badgeX + 96, 0);
    pill.addColorStop(0, '#1e4fd8');
    pill.addColorStop(0.55, '#6d28d9');
    pill.addColorStop(1, '#e11d48');
    ctx.fillStyle = pill;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(800, 24);
    ctx.textAlign = 'center';
    ctx.fillText('PRO', badgeX + 48, footer - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = font(600, 30);
    ctx.fillText(data.site, W - 60, footer);
    ctx.restore();
    return canvas;
};

export const canvasToPng = (canvas: HTMLCanvasElement, name: string): Promise<File> =>
    new Promise((resolve, reject) => {
        canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('no se pudo crear la imagen'))), 'image/png');
    });
