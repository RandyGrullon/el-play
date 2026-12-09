import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import type { GamePro } from '../../../../lib/pro/juego';
import { pitchTypeName } from '../../../../lib/baseball';
import { countBefore, hbView, spinClock, type PitchItem } from '../../../../lib/pro/vivo';
import { Enter, ProNote } from '../../kit';
import { absOf, callText, fmtInches, fmtMph, placeText } from '../vivo/parts';
import { pitchColor } from './ZoneField';

// Ficha de un pitcheo en la hoja de zona: velocidad de salida y al plato, resultado y lugar en palabras, el conteo
// antes y después, giro, tiempo al plato, extensión, eje y quiebres, y si fue retado por ABS. Sube al cambiar.

interface PitchCardProps {
    item: PitchItem;
    /** Pitcheos del turno */
    total: number;
    typed: boolean;
    pro?: GamePro;
}

const Tile: React.FC<{ value: string | null; unit?: string; label: string }> = ({ value, unit, label }) =>
    value === null ? null : (
        <div className="min-w-0 rounded-2xl bg-raised px-3 py-2.5">
            <p className="truncate font-condensed text-[24px] font-extrabold leading-none tabular-nums">
                {value}
                {unit && <span className="ml-0.5 font-sans text-[11px] font-bold text-muted">{unit}</span>}
            </p>
            <p className="mt-1 truncate text-[11px] font-semibold text-muted">{label}</p>
        </div>
    );

/** Quién pidió el reto ABS y cómo terminó: «Reto ABS de Mejía (LIC): revocado» */
export const absLine = (t: (key: string, options?: Record<string, unknown>) => string, item: Pick<PitchItem, 'pro'>, pro: GamePro | undefined) => {
    const review = absOf(item.pro);
    if (!review) return null;
    const who = review.player ? pro?.players?.[String(review.player)]?.name : null;
    const result = t(review.over ? 'pro.vivo.abs.overturned' : 'pro.vivo.abs.confirmed');
    return who ? t('pro.vivo.abs.byWho', { who, result }) : t('pro.vivo.abs.noWho', { result });
};

export const PitchCard: React.FC<PitchCardProps> = ({ item, total, typed, pro }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const { pitch, atBat, k } = item;
    const extra = item.pro;
    const color = pitchColor(pitch, typed);
    const before = countBefore(atBat.pitches, k);
    const after = { balls: pitch.b ?? before.balls, strikes: pitch.s ?? before.strikes };
    const place = placeText(t, pitch, atBat.batter.side);
    const tracked = !!extra && [extra.end, extra.pt, extra.ext, extra.ivb].some((value) => typeof value === 'number');
    const abs = absLine(t, item, pro);
    const mph = fmtMph(pitch.mph, lang);
    const end = fmtMph(extra?.end, lang);

    return (
        <Enter key={`${atBat.i}-${k}`} className="rounded-[20px] bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-raised px-3 text-[13px] font-extrabold">
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    {pitchTypeName(pitch, lang)}
                </span>
                <span className="text-xs font-semibold text-muted">{t('pro.zona.pitchOf', { n: k + 1, total })}</span>
            </div>
            {mph && (
                <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
                    <span className="font-condensed text-[44px] font-extrabold leading-none tabular-nums">{mph}</span>
                    <span className="text-sm font-bold text-muted">mph</span>
                    {end && <span className="text-sm font-semibold text-muted">{t('pro.zona.toPlate', { mph: end })}</span>}
                </p>
            )}
            <p className="mt-1.5 text-[15px] font-extrabold first-letter:uppercase">
                {callText(pitch, lang)}
                {place && <span className="font-semibold text-muted"> · {place}</span>}
            </p>
            <p className="text-xs text-muted">{t('pro.zona.countMove', { from: `${before.balls}-${before.strikes}`, to: `${after.balls}-${after.strikes}` })}</p>

            {tracked ? (
                <div className="mt-3 grid grid-cols-3 gap-2">
                    <Tile value={typeof pitch.spin === 'number' ? String(pitch.spin) : null} label={t('pro.zona.tile.spin')} />
                    <Tile value={fmtMph(extra?.pt, lang, 2)} unit="s" label={t('pro.zona.tile.plateTime')} />
                    <Tile value={fmtMph(extra?.ext, lang)} unit={t('pro.zona.feetUnit')} label={t('pro.zona.tile.extension')} />
                    <Tile value={spinClock(extra?.sd)} label={t('pro.zona.tile.axis')} />
                    <Tile value={fmtInches(extra?.ivb, lang)} label={t('pro.zona.tile.ivb')} />
                    <Tile value={fmtInches(hbView(extra), lang)} label={t('pro.zona.tile.hb')} />
                </div>
            ) : (
                <ProNote tone="pending" className="mt-3">
                    {t('pro.kit.game.noTracking')} {t('pro.zona.noTrackingPitch')}
                </ProNote>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                {abs ?? t('pro.vivo.abs.none')}
            </p>
        </Enter>
    );
};
