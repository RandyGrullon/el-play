// Imagen de la ficha PRO para compartir (1080 × 1350): cabecera en el color del equipo con su cifra principal, los
// percentiles contra la liga, sus situaciones (OPS en pares) y el fantasy de la temporada.
import { DISPLAY, IMAGE_W, IMG, brandGradient, drawAvatar, drawFooter, ensureImageFonts, fitText, font, inkOn, loadPhoto, roundRect, shareOrDownload, slug } from '../estadisticas/imageKit';

export interface FichaImageData {
    id: number;
    name: string;
    teamId: number | null;
    color: string;
    /** «#8 · CF · Toros del Este» */
    line: string;
    /** «LIDOM · 2025-26» */
    season: string;
    main: { value: string; label: string };
    percentilesTitle: string;
    percentiles: { label: string; value: string; pct: number }[];
    situationsTitle: string;
    situations: { label: string; left: string; right: string }[];
    fantasy: { label: string; value: string; sub: string } | null;
    footer: string;
    text: string;
}

const H = 1350;

// Frío (azul) a caliente (rojo), como los percentiles de la ficha
const heat = (t: number) => {
    const stops = [
        [37, 99, 235],
        [100, 116, 139],
        [225, 29, 72]
    ];
    const k = Math.min(1, Math.max(0, t));
    const [a, b, f] = k <= 0.5 ? [stops[0], stops[1], k / 0.5] : [stops[1], stops[2], (k - 0.5) / 0.5];
    return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * f)).join(',')})`;
};

export const drawFicha = async (ctx: CanvasRenderingContext2D, data: FichaImageData) => {
    ctx.fillStyle = IMG.bg;
    ctx.fillRect(0, 0, IMAGE_W, H);
    const photo = await loadPhoto(data.id, data.name, data.teamId);
    const ink = inkOn(data.color);

    // Cabecera
    ctx.save();
    roundRect(ctx, 48, 48, IMAGE_W - 96, 330, 44);
    ctx.clip();
    ctx.fillStyle = data.color;
    ctx.fillRect(48, 48, IMAGE_W - 96, 330);
    const shade = ctx.createLinearGradient(0, 48, 0, 378);
    shade.addColorStop(0.4, 'rgba(0,0,0,0)');
    shade.addColorStop(1, ink === '#ffffff' ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.06)');
    ctx.fillStyle = shade;
    ctx.fillRect(48, 48, IMAGE_W - 96, 330);
    ctx.restore();
    drawAvatar(ctx, photo, data.name, 180, 213, 104, data.color);
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 0.85;
    ctx.font = font(700, 28);
    ctx.fillText(data.season.toUpperCase(), 316, 128);
    ctx.globalAlpha = 1;
    fitText(ctx, data.name, 460, 60, 900);
    ctx.fillText(data.name, 316, 196);
    ctx.globalAlpha = 0.85;
    fitText(ctx, data.line, 460, 28, 600);
    ctx.fillText(data.line, 316, 240);
    ctx.globalAlpha = 1;
    ctx.font = font(800, 96, DISPLAY);
    ctx.fillText(data.main.value, 316, 336);
    const mainWidth = ctx.measureText(data.main.value).width;
    ctx.font = font(800, 28);
    ctx.globalAlpha = 0.85;
    ctx.fillText(data.main.label, 316 + mainWidth + 18, 330);
    ctx.globalAlpha = 1;

    // Percentiles
    let y = 440;
    ctx.fillStyle = IMG.muted;
    ctx.font = font(800, 24);
    ctx.fillText(data.percentilesTitle.toUpperCase(), 64, y);
    ctx.fillStyle = brandGradient(ctx, 64, 0, IMAGE_W - 64, 0);
    ctx.fillRect(64 + ctx.measureText(data.percentilesTitle.toUpperCase()).width + 20, y - 9, IMAGE_W - 128 - ctx.measureText(data.percentilesTitle.toUpperCase()).width - 20, 2);
    y += 24;
    const rowH = Math.min(58, 420 / Math.max(1, data.percentiles.length));
    data.percentiles.forEach((row, index) => {
        const mid = y + index * rowH + rowH / 2;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = IMG.muted;
        ctx.font = font(800, 26);
        ctx.fillText(row.label, 64, mid);
        ctx.fillStyle = IMG.ink;
        ctx.font = font(800, 36, DISPLAY);
        ctx.fillText(row.value, 190, mid);
        const barX = 360;
        const barW = IMAGE_W - 64 - 90 - barX;
        roundRect(ctx, barX, mid - 7, barW, 14, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fill();
        const color = heat(row.pct / 100);
        const fill = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        fill.addColorStop(0, 'rgba(37,99,235,0.25)');
        fill.addColorStop(1, color);
        roundRect(ctx, barX, mid - 7, Math.max(14, (barW * row.pct) / 100), 14, 7);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(barX + (barW * row.pct) / 100, mid, 13, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = IMG.bg;
        ctx.stroke();
        ctx.textAlign = 'right';
        ctx.fillStyle = IMG.ink;
        ctx.font = font(800, 40, DISPLAY);
        ctx.fillText(String(row.pct), IMAGE_W - 64, mid);
    });
    y += data.percentiles.length * rowH + 40;

    // Situaciones
    if (data.situations.length) {
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillStyle = IMG.muted;
        ctx.font = font(800, 24);
        ctx.fillText(data.situationsTitle.toUpperCase(), 64, y);
        y += 20;
        const w = (IMAGE_W - 128 - 2 * 16) / 3;
        data.situations.slice(0, 3).forEach((pair, index) => {
            const x = 64 + index * (w + 16);
            roundRect(ctx, x, y, w, 132, 24);
            ctx.fillStyle = IMG.surface;
            ctx.fill();
            ctx.fillStyle = IMG.muted;
            ctx.textAlign = 'left';
            fitText(ctx, pair.label, w - 40, 22, 700);
            ctx.fillText(pair.label, x + 20, y + 40);
            ctx.fillStyle = IMG.ink;
            fitText(ctx, pair.left, w - 40, 30, 800, DISPLAY);
            ctx.fillText(pair.left, x + 20, y + 84);
            ctx.fillStyle = IMG.muted;
            fitText(ctx, pair.right, w - 40, 26, 600, DISPLAY);
            ctx.fillText(pair.right, x + 20, y + 116);
        });
        y += 160;
    }

    // Fantasy
    if (data.fantasy && y < H - 200) {
        roundRect(ctx, 64, y, IMAGE_W - 128, 104, 24);
        ctx.fillStyle = 'rgba(167,139,250,0.14)';
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = IMG.fantasy;
        ctx.font = font(800, 26);
        ctx.fillText(data.fantasy.label.toUpperCase(), 92, y + 52);
        ctx.textAlign = 'right';
        ctx.font = font(800, 60, DISPLAY);
        ctx.fillText(data.fantasy.value, IMAGE_W - 92 - 220, y + 54);
        ctx.font = font(600, 24);
        ctx.fillStyle = IMG.muted;
        ctx.fillText(data.fantasy.sub, IMAGE_W - 92, y + 54);
    }

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = brandGradient(ctx, 0, 0, IMAGE_W, 0);
    ctx.fillRect(0, H - 10, IMAGE_W, 10);
    drawFooter(ctx, H, data.footer);
};

export const shareFichaImage = async (data: FichaImageData) => {
    await ensureImageFonts();
    const canvas = document.createElement('canvas');
    canvas.width = IMAGE_W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas no disponible');
    await drawFicha(ctx, data);
    return shareOrDownload(canvas, `el-play-ficha-${slug(data.name)}.png`, data.text);
};
