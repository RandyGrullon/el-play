import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, PitcherLine } from '../../types';
import type { GamePro, ProPitcher } from '../../lib/pro/juego';
import { trackingLevel } from '../../lib/pro/juego';
import { pitchTypeName } from '../../lib/baseball';
import { fastballTrend, pitchItems, typeMix, type PitchItem } from '../../lib/pro/vivo';
import { Chip, Enter, LineChart, LiveDot, ModuleHeader, ProNote, ScatterChart, fmtSigned, type ScatterPoint } from './kit';
import { Avatar, fmtInches, fmtMph } from './juego/vivo/parts';
import { TypeStack } from './juego/zona/ZoneCard';
import { pitchColor } from './juego/zona/ZoneField';
import { PlayerLink } from '../ui/PlayerLink';

// Pestaña «Lanzadores» del juego PRO: una tarjeta por cada lanzador que ha tirado, de los dos equipos y sin tope.
// Lleva su línea de hoy, la mezcla de pitcheos en una barra apilada, la velocidad por tipo, la velocidad de la recta
// pitcheo a pitcheo (con cuánto cambió desde su primera entrada) y la nube de movimiento si hay rastreo.

interface LiveProPanelProps {
    game: GameDetail;
    /** Extras PRO del juego (quiebres, box ampliado); sin ellos sale lo del Lite */
    pro?: GamePro;
}

interface PitcherEntry {
    id: number;
    name: string;
    hand: string | null;
    side: 'away' | 'home';
    items: PitchItem[];
    line: PitcherLine | null;
    box: ProPitcher | null;
}

const PitcherCard: React.FC<{ game: GameDetail; entry: PitcherEntry; current: boolean; index: number }> = ({ game, entry, current, index }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const team = game[entry.side];
    const mix = typeMix(entry.items);
    const typed = entry.items.some((item) => item.pitch.type);
    const trend = fastballTrend(entry.items);
    const moved = mix.filter((row) => row.ivb !== null && row.hb !== null);
    const line = entry.line;
    const box = entry.box;
    const role = box ? t(box.starter ? 'pro.vivo.duel.starter' : 'pro.vivo.duel.reliever') : null;
    const hand = entry.hand ? t(`pro.vivo.hand.throws.${entry.hand}`, { defaultValue: entry.hand }) : null;
    const speeds = trend?.points.map((point) => point.mph) ?? [];
    const yMin = speeds.length ? Math.floor(Math.min(...speeds) - 1) : 80;
    const yMax = speeds.length ? Math.ceil(Math.max(...speeds) + 1) : 100;
    const limit = Math.max(20, ...moved.map((row) => Math.ceil(Math.max(Math.abs(row.ivb as number), Math.abs(row.hb as number)) / 5) * 5 + 5));
    const points: ScatterPoint[] = moved.map((row) => ({
        id: row.type,
        x: row.hb as number,
        y: row.ivb as number,
        color: pitchColor({ type: row.type, r: 'strike' }, true),
        name: `${pitchTypeName({ type: row.type, typeDesc: null }, lang)}: IVB ${fmtInches(row.ivb, lang)}, HB ${fmtInches(row.hb, lang)}`,
        label: row.type,
        r: 6,
        halo: row.spread ? Math.max(9, Math.min(30, row.spread * 3)) : undefined
    }));
    const extras = box
        ? [
              box.bf !== null ? t('pro.vivo.pitchers.bf', { count: box.bf }) : null,
              box.go !== null && box.ao !== null ? t('pro.vivo.pitchers.goao', { go: box.go, ao: box.ao }) : null,
              box.ir ? t('pro.vivo.pitchers.inherited', { ir: box.ir, irs: box.irs }) : null,
              box.hld ? t('pro.vivo.pitchers.hold') : null,
              box.gs !== null && box.starter ? t('pro.vivo.pitchers.gameScore', { value: box.gs }) : null
          ].filter(Boolean)
        : [];

    return (
        <Enter as="article" index={index} className="rounded-[22px] bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]" aria-label={entry.name}>
            <div className="flex items-start gap-3">
                <PlayerLink id={entry.id} decorative className="flex shrink-0">
                    <Avatar person={{ id: entry.id, name: entry.name }} team={team} size={46} />
                </PlayerLink>
                <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-1.5 truncate text-base font-black leading-tight">
                        {/* Cada pelotero lleva a su página */}
                        <PlayerLink id={entry.id} className="truncate">
                            {entry.name}
                        </PlayerLink>
                        {current && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold uppercase text-[rgb(var(--pro-live))]">
                                <LiveDot size={6} />
                                {t('pro.vivo.pitchers.now')}
                            </span>
                        )}
                    </h3>
                    <p className="truncate text-xs text-muted">{[team.abbrev, box?.number ? `#${box.number}` : null, role, hand].filter(Boolean).join(' · ')}</p>
                </div>
                <p className="shrink-0 text-right leading-none">
                    <span className="font-condensed text-[26px] font-extrabold tabular-nums">{line?.np ?? entry.items.length}</span>
                    <span className="block text-[10px] font-bold uppercase text-muted">{t('pro.vivo.duel.pitches')}</span>
                </p>
            </div>

            {line && (
                <table className="mt-3 w-full table-fixed text-center tabular-nums">
                    <caption className="sr-only">{t('pro.zona.todayOf', { name: entry.name })}</caption>
                    <thead>
                        <tr className="text-[10px] font-bold uppercase text-muted">
                            {(['ip', 'h', 'r', 'er', 'bb', 'k'] as const).map((key) => (
                                <th key={key} scope="col" className="font-bold">
                                    <abbr title={t(`pro.vivo.stat.${key}.name`)} className="no-underline">
                                        {t(`pro.vivo.stat.${key}.short`)}
                                    </abbr>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="font-condensed text-xl font-extrabold">
                            <td>{line.ip}</td>
                            <td>{line.h}</td>
                            <td>{line.r}</td>
                            <td>{line.er}</td>
                            <td>{line.bb}</td>
                            <td>{line.k}</td>
                        </tr>
                    </tbody>
                </table>
            )}
            {extras.length > 0 && <p className="mt-1 text-center text-[11px] text-muted">{extras.join(' · ')}</p>}

            {typed && entry.items.length > 0 && (
                <div className="mt-3 space-y-2">
                    <TypeStack rows={mix} total={entry.items.length} label={t('pro.vivo.pitchers.mixAria', { list: mix.map((row) => `${pitchTypeName({ type: row.type, typeDesc: null }, lang)} ${row.count}`).join(', ') })} />
                    <ul className="grid grid-cols-2 gap-1.5 min-[400px]:grid-cols-3">
                        {mix.map((row) => (
                            <li key={row.type} className="flex min-w-0 items-center gap-1.5 rounded-xl bg-raised px-2 py-1.5">
                                <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                                <span className="min-w-0 leading-tight">
                                    <span className="block truncate text-xs font-extrabold">{pitchTypeName({ type: row.type === '??' ? null : row.type, typeDesc: null }, lang)}</span>
                                    <span className="block truncate text-[11px] text-muted">
                                        {fmtMph(row.avgMph, lang) ? t('pro.vivo.pitchers.speed', { avg: fmtMph(row.avgMph, lang), max: fmtMph(row.maxMph, lang) }) : t('pro.zona.pitches', { count: row.count })}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {trend && trend.points.length > 2 && (
                <div className="mt-3">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <p className="min-w-0 text-xs font-bold leading-tight text-muted">{t('pro.vivo.pitchers.trend', { type: pitchTypeName({ type: trend.type, typeDesc: null }, lang) })}</p>
                        {trend.delta !== null && (
                            <Chip tone={trend.delta <= -1 ? 'down' : trend.delta >= 1 ? 'up' : 'neutral'}>
                                {t('pro.vivo.pitchers.delta', { value: fmtSigned(trend.delta, 1), inning: trend.firstInning })}
                            </Chip>
                        )}
                    </div>
                    <LineChart
                        height={120}
                        label={t('pro.vivo.pitchers.trendAria', { name: entry.name, type: pitchTypeName({ type: trend.type, typeDesc: null }, lang), first: fmtMph(speeds[0], lang), last: fmtMph(speeds[speeds.length - 1], lang) })}
                        yDomain={[yMin, yMax]}
                        xDomain={[1, Math.max(2, entry.items.length)]}
                        formatY={(value) => String(value)}
                        series={[{ id: trend.type, name: trend.type, color: pitchColor({ type: trend.type, r: 'strike' }, true), points: trend.points.map((point) => ({ x: point.n, y: point.mph })), endDot: true }]}
                    />
                    <p className="text-center text-[10px] font-semibold text-muted">{t('pro.vivo.pitchers.byNumber')}</p>
                </div>
            )}

            {points.length > 0 && (
                <div className="mt-3">
                    <p className="mb-1 text-xs font-bold text-muted">{t('pro.zona.move.title')}</p>
                    <ScatterChart
                        points={points}
                        height={200}
                        xDomain={[-limit, limit]}
                        yDomain={[-limit, limit]}
                        refX={{ value: 0 }}
                        refY={{ value: 0 }}
                        formatX={(value) => (value ? `${value < 0 ? '−' : ''}${Math.abs(value)}″` : '0')}
                        formatY={(value) => (value ? `${value < 0 ? '−' : ''}${Math.abs(value)}″` : '0')}
                        xLabel={t('pro.zona.move.x')}
                        yLabel="IVB"
                        label={t('pro.zona.move.aria', { name: entry.name, list: points.map((point) => point.name).join('; ') })}
                    />
                </div>
            )}
        </Enter>
    );
};

export const LiveProPanel: React.FC<LiveProPanelProps> = ({ game, pro }) => {
    const { t } = useTranslation();
    const currentId = game.state === 'live' ? (game.matchup?.pitcher.id ?? null) : null;

    // Lanzadores en el orden en que entraron, con sus pitcheos del juego (y su ficha PRO si llegó)
    const entries = useMemo(() => {
        const list: PitcherEntry[] = [];
        for (const atBat of game.atBats) {
            const id = atBat.pitcher.id;
            if (!id || list.some((entry) => entry.id === id)) continue;
            const side = atBat.top ? 'home' : 'away';
            list.push({
                id,
                name: atBat.pitcher.name,
                hand: atBat.pitcher.hand,
                side,
                items: pitchItems(game.atBats, pro, (item) => item.pitcher.id === id),
                line: game.box[side].pitchers.find((row) => row.id === id) ?? null,
                box: pro?.box[side].pitchers.find((row) => row.id === id) ?? null
            });
        }
        return list;
    }, [game.atBats, game.box, pro]);

    if (!entries.length) return <ProNote tone="neutral">{t('pro.vivo.pitchers.none')}</ProNote>;

    return (
        <div className="space-y-5">
            {pro && trackingLevel(pro) === 'none' && <ProNote tone="pending">{t('pro.vivo.pitchers.noTracking')}</ProNote>}
            {(['away', 'home'] as const).map((side) => {
                const list = entries.filter((entry) => entry.side === side);
                if (!list.length) return null;
                return (
                    <section key={side} aria-label={game[side].name} className="space-y-3">
                        <ModuleHeader as="h3" title={game[side].name} aside={t('pro.vivo.pitchers.total', { count: list.length })} />
                        {list.map((entry, index) => (
                            <PitcherCard key={entry.id} game={game} entry={entry} current={entry.id === currentId} index={index} />
                        ))}
                    </section>
                );
            })}
        </div>
    );
};
