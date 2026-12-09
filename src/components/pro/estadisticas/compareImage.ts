// Imagen del cara a cara para compartir (1080 × 1350): los dos peloteros en el color de su equipo, el marcador de
// métricas ganadas y cada métrica con su cifra, su percentil y las barras en espejo.
import { DISPLAY, IMAGE_W, IMG, brandGradient, drawAvatar, drawFooter, ensureImageFonts, fitText, font, inkOn, loadPhoto, roundRect, shareOrDownload, slug } from './imageKit';

export interface CompareSide {
    id: number;
    name: string;
    short: string;
    sub: string;
    color: string;
    teamId: number | null;
}

export interface CompareImageData {
    league: string;
    season: string;
    title: string;
    verdict: string;
    score: string;
    a: CompareSide;
    b: CompareSide;
    rows: { label: string; a: string; b: string; pa: number | null; pb: number | null; winner: 'a' | 'b' | null }[];
    footer: string;
    lang: string;
}

const H = 1350;

export const drawCompare = async (ctx: CanvasRenderingContext2D, data: CompareImageData) => {
    ctx.fillStyle = IMG.bg;
    ctx.fillRect(0, 0, IMAGE_W, H);
    const [photoA, photoB] = await Promise.all([loadPhoto(data.a.id, data.a.name, data.a.teamId), loadPhoto(data.b.id, data.b.name, data.b.teamId)]);

    // Encabezado
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = IMG.muted;
    ctx.font = font(800, 26);
    ctx.fillText(`${data.league} · ${data.season}`.toUpperCase(), 64, 92);
    ctx.fillStyle = IMG.ink;
    fitText(ctx, data.title, IMAGE_W - 128, 54, 900);
    ctx.fillText(data.title, 64, 150);

    // Las dos cabeceras en el color de su equipo
    const top = 190;
    const half = (IMAGE_W - 128) / 2;
    const sides: [CompareSide, HTMLImageElement | null, number][] = [
        [data.a, photoA, 64],
        [data.b, photoB, 64 + half]
    ];
    ctx.save();
    roundRect(ctx, 64, top, IMAGE_W - 128, 300, 36);
    ctx.clip();
    for (const [side, photo, x] of sides) {
        ctx.fillStyle = side.color;
        ctx.fillRect(x, top, half, 300);
        const ink = inkOn(side.color);
        drawAvatar(ctx, photo, side.name, x + half / 2, top + 106, 72, side.color);
        ctx.fillStyle = ink;
        ctx.textAlign = 'center';
        fitText(ctx, side.short, half - 40, 44, 900);
        ctx.fillText(side.short, x + half / 2, top + 232);
        ctx.font = font(700, 26);
        ctx.globalAlpha = 0.85;
        ctx.fillText(side.sub, x + half / 2, top + 270);
        ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(IMAGE_W / 2, top + 106, 40, 0, Math.PI * 2);
    ctx.fillStyle = IMG.bg;
    ctx.fill();
    ctx.fillStyle = IMG.ink;
    ctx.font = font(900, 28);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', IMAGE_W / 2, top + 108);

    // Marcador
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = IMG.ink;
    ctx.font = font(800, 64, DISPLAY);
    ctx.fillText(data.score, 64, top + 380);
    const scoreWidth = ctx.measureText(data.score).width;
    ctx.fillStyle = IMG.muted;
    fitText(ctx, data.verdict, IMAGE_W - 128 - scoreWidth - 32, 28, 600);
    ctx.fillText(data.verdict, 64 + scoreWidth + 28, top + 372);

    // Filas
    const rowTop = top + 420;
    const rowH = Math.min(78, (H - 150 - rowTop) / data.rows.length);
    data.rows.forEach((row, index) => {
        const y = rowTop + index * rowH;
        ctx.fillStyle = index % 2 ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(64, y, IMAGE_W - 128, rowH - 6);
        const mid = y + rowH / 2 - 10;
        ctx.textBaseline = 'middle';
        ctx.font = font(800, 38, DISPLAY);
        ctx.textAlign = 'left';
        ctx.fillStyle = row.winner === 'a' ? IMG.ink : IMG.muted;
        ctx.fillText(row.a, 84, mid);
        ctx.textAlign = 'right';
        ctx.fillStyle = row.winner === 'b' ? IMG.ink : IMG.muted;
        ctx.fillText(row.b, IMAGE_W - 84, mid);
        ctx.textAlign = 'center';
        ctx.fillStyle = IMG.muted;
        ctx.font = font(800, 22);
        ctx.fillText(row.label.toUpperCase(), IMAGE_W / 2, mid);
        ctx.font = font(800, 20);
        ctx.fillStyle = IMG.faint;
        ctx.fillText(`P${row.pa ?? '—'}  ·  P${row.pb ?? '—'}`, IMAGE_W / 2, mid + 24);
        // Barras en espejo desde el centro
        const barY = y + rowH - 20;
        const barMax = (IMAGE_W - 128) / 2 - 220;
        const center = IMAGE_W / 2;
        const wa = Math.max(6, ((row.pa ?? 0) / 100) * barMax);
        const wb = Math.max(6, ((row.pb ?? 0) / 100) * barMax);
        ctx.globalAlpha = row.winner === 'a' ? 1 : 0.38;
        roundRect(ctx, center - 110 - wa, barY, wa, 8, 4);
        ctx.fillStyle = data.a.color;
        ctx.fill();
        ctx.globalAlpha = row.winner === 'b' ? 1 : 0.38;
        roundRect(ctx, center + 110, barY, wb, 8, 4);
        ctx.fillStyle = data.b.color;
        ctx.fill();
        ctx.globalAlpha = 1;
    });

    ctx.fillStyle = brandGradient(ctx, 0, 0, IMAGE_W, 0);
    ctx.fillRect(0, H - 10, IMAGE_W, 10);
    drawFooter(ctx, H, data.footer);
};

export const shareCompareImage = async (data: CompareImageData) => {
    await ensureImageFonts();
    const canvas = document.createElement('canvas');
    canvas.width = IMAGE_W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas no disponible');
    await drawCompare(ctx, data);
    return shareOrDownload(canvas, `el-play-cara-a-cara-${slug(data.a.short)}-${slug(data.b.short)}.png`, `${data.a.name} vs ${data.b.name} · ${data.verdict}`);
};
