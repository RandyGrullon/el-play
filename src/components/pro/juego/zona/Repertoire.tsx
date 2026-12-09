import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AtBat, LeagueId } from '../../../../types';
import { pitchTypeName } from '../../../../lib/baseball';
import { arsenalSeason, isStrike, isSwing, isWhiff, typeMix, useArsenal, useSeasonContext, usageByCount, type PitchItem, type TypeMixRow } from '../../../../lib/pro/vivo';
import { seasonLabel } from '../../../../lib/format';
import { Enter, GrowBar, ModuleHeader, ProSection, fmtPercent } from '../../kit';
import { fmtInches, fmtMph } from '../vivo/parts';
import { TypeStack, seenSentence } from './ZoneCard';
import { pitchColor } from './ZoneField';

// Repertorio del juego en tarjetas, una por tipo: uso, velocidad media y máxima, giro, abanicados (una sola regla:
// swings sin contacto entre swings) y quiebres; más el uso por conteo (primer pitcheo y con 2 strikes).

interface RepertoireProps {
    items: PitchItem[];
    /** Turnos del lanzador (para el uso por conteo); sin ellos no sale ese bloque */
    atBats?: AtBat[];
    title: string;
    /** «a 9 bateadores» o «de 3 lanzadores» */
    against: string;
    /** Lanzador del repertorio: con él sale su temporada (MLB pitchArsenal) al lado de lo de hoy */
    pitcherId?: number | null;
    league?: LeagueId;
    gamePk?: number | null;
}

const pct = (part: number, total: number, lang: string) => (total ? fmtPercent(part / total, 0, lang) : '—');

const Tile: React.FC<{ value: string; label: string }> = ({ value, label }) => (
    <div className="min-w-0 rounded-xl bg-raised px-2 py-2">
        <p className="truncate font-condensed text-xl font-extrabold leading-none tabular-nums">{value}</p>
        <p className="mt-1 break-words text-[10px] font-semibold leading-tight text-muted">{label}</p>
    </div>
);

export const Repertoire: React.FC<RepertoireProps> = ({ items, atBats, title, against, pitcherId, league = 'lidom', gamePk = null }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    // Temporada del lanzador: si hoy es su primer juego, la anterior (la vigente sería solo lo de hoy)
    const context = useSeasonContext(pitcherId, league, gamePk, !!pitcherId);
    const arsenal = useArsenal(league, pitcherId, arsenalSeason(context), !!pitcherId && !!context).data;
    const seasonName = arsenal?.season ? seasonLabel(arsenal.season, league) : null;
    const withToday = !!arsenal?.season && context?.season === arsenal.season;
    const seasonLine = (type: string) => {
        if (!arsenal?.season || !seasonName) return null;
        const row = arsenal.types.find((entry) => entry.type === type);
        return row
            ? t('pro.zona.rep.seasonType', { season: seasonName, pct: row.pct !== null ? fmtPercent(row.pct, 1, lang, true) : '—', mph: fmtMph(row.mph, lang) ?? '—' })
            : t('pro.zona.rep.seasonNone', { season: seasonName });
    };
    const rows = typeMix(items);
    const typed = items.some((item) => item.pitch.type);
    if (!items.length) return null;
    const strikes = items.filter((item) => isStrike(item.pitch)).length;
    const swings = items.filter((item) => isSwing(item.pitch)).length;
    const whiffs = items.filter((item) => isWhiff(item.pitch)).length;
    const big = rows.filter((row) => row.count > 1);
    const small = rows.filter((row) => row.count === 1);
    const usage = atBats ? usageByCount(atBats) : null;
    const name = (row: Pick<TypeMixRow, 'type'>) => pitchTypeName({ type: row.type === '??' ? null : row.type, typeDesc: null }, lang);

    return (
        <ProSection title={title} bodyClassName="p-4 space-y-3">
            <p className="text-xs text-muted">{t('pro.zona.rep.summary', { count: items.length, against, strikes, whiffs, swings })}</p>
            {!typed && <p className="text-xs text-muted">{t('pro.zona.rep.noTypes')}</p>}
            {typed &&
                big.map((row, index) => {
                    const color = pitchColor({ type: row.type, r: 'strike' }, true);
                    const move = [row.ivb !== null ? `IVB ${fmtInches(row.ivb, lang)}` : null, row.hb !== null ? `HB ${fmtInches(row.hb, lang)}` : null, t('pro.zona.rep.strikesPct', { value: pct(row.strikes, row.count, lang) })].filter(Boolean);
                    return (
                        <Enter key={row.type} index={index} className="rounded-[20px] bg-surface p-3.5 shadow-card ring-1 ring-inset ring-line/[0.06]">
                            <div className="flex items-start gap-2">
                                <span aria-hidden="true" className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                <p className="min-w-0 flex-1 leading-tight">
                                    <span className="text-[17px] font-black">{name(row)}</span>{' '}
                                    <span className="text-xs font-bold text-muted">{t('pro.zona.rep.typeCount', { code: row.type, count: row.count })}</span>
                                </p>
                                <p className="text-right leading-none">
                                    <span className="font-condensed text-[30px] font-extrabold tabular-nums">{fmtMph(row.share * 100, lang)}</span>
                                    <span className="ml-0.5 text-[11px] font-bold text-muted">{t('pro.zona.rep.usePct')}</span>
                                </p>
                            </div>
                            <GrowBar value={row.share} color={color} index={index} className="mt-2 h-1.5" />
                            <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                                <Tile value={fmtMph(row.avgMph, lang) ?? '—'} label={t('pro.zona.rep.avgMph')} />
                                <Tile value={fmtMph(row.maxMph, lang) ?? '—'} label={t('pro.zona.rep.maxMph')} />
                                <Tile value={row.avgSpin !== null ? String(Math.round(row.avgSpin)) : '—'} label="rpm" />
                                <Tile value={pct(row.whiffs, row.swings, lang)} label={t('pro.zona.rep.whiffOf', { whiffs: row.whiffs, swings: row.swings })} />
                            </div>
                            <p className="mt-2 text-xs text-muted">{move.join(' · ')}</p>
                            {seasonLine(row.type) && <p className="mt-1 text-xs font-semibold text-accent-ink">{seasonLine(row.type)}</p>}
                        </Enter>
                    );
                })}
            {typed &&
                small.map((row) => {
                    const item = items.find((entry) => (entry.pitch.type || '??') === row.type)!;
                    const color = pitchColor({ type: row.type, r: 'strike' }, true);
                    const parts = [
                        fmtMph(item.pitch.mph, lang) ? `${fmtMph(item.pitch.mph, lang)} mph` : null,
                        typeof item.pitch.spin === 'number' ? `${item.pitch.spin} rpm` : null,
                        item.pitch.call ? (isSwing(item.pitch) ? (isWhiff(item.pitch) ? t('pro.zona.rep.oneWhiff') : t('pro.zona.rep.oneContact')) : t('pro.zona.rep.oneTake')) : null,
                        row.ivb !== null ? `IVB ${fmtInches(row.ivb, lang)}` : null,
                        row.hb !== null ? `HB ${fmtInches(row.hb, lang)}` : null
                    ].filter(Boolean);
                    return (
                        <div key={row.type} className="flex items-start gap-2.5 rounded-2xl bg-raised p-3">
                            <span aria-hidden="true" className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                            <p className="min-w-0 text-xs leading-snug text-muted">
                                <span className="text-[15px] font-black text-ink">{name(row)}</span> <b>{t('pro.zona.rep.single', { code: row.type, pct: fmtPercent(row.share, 1, lang) })}</b>
                                <br />
                                {parts.join(' · ')}
                                {seasonLine(row.type) && (
                                    <>
                                        <br />
                                        <span className="font-semibold text-accent-ink">{seasonLine(row.type)}</span>
                                    </>
                                )}
                            </p>
                        </div>
                    );
                })}

            {typed && usage && usage.first.total > 0 && (
                <div className="rounded-2xl bg-raised p-3">
                    <ModuleHeader as="h3" title={t('pro.zona.rep.byCount')} className="mb-2.5" />
                    <div className="space-y-2.5">
                        {(['first', 'twoStrikes'] as const).map((key) =>
                            usage[key].total ? (
                                <div key={key} className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2">
                                    <p className="text-xs leading-tight">
                                        <b className="block text-[13px]">{t(`pro.zona.rep.${key}`)}</b>
                                        <span className="text-muted">{t(`pro.zona.rep.${key}Sub`, { count: usage[key].total })}</span>
                                    </p>
                                    <TypeStack rows={usage[key].types} total={usage[key].total} label={`${t(`pro.zona.rep.${key}`)}: ${seenSentence(t, usage[key].types, (type) => name({ type }))}`} />
                                </div>
                            ) : null
                        )}
                    </div>
                </div>
            )}
            {/* Tipos que tiró en la temporada y hoy no */}
            {typed && arsenal?.season && seasonName && arsenal.types.some((entry) => !rows.some((row) => row.type === entry.type)) && (
                <p className="text-xs text-muted">
                    {t('pro.zona.rep.seasonOnly', {
                        season: seasonName,
                        list: arsenal.types
                            .filter((entry) => !rows.some((row) => row.type === entry.type))
                            .map((entry) => `${name(entry)} ${entry.pct !== null ? fmtPercent(entry.pct, 1, lang, true) : ''}`.trim())
                            .join(', ')
                    })}
                </p>
            )}
            {arsenal?.season && seasonName && <p className="text-xs text-muted">{t(withToday ? 'pro.zona.rep.seasonNoteToday' : 'pro.zona.rep.seasonNote', { season: seasonName, count: arsenal.total ?? 0 })}</p>}
            <p className="text-xs text-muted">{t('pro.zona.rep.whiffRule')}</p>
        </ProSection>
    );
};
