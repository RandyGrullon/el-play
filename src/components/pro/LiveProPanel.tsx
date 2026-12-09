import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { GameDetail, PitcherLine } from '../../types';
import type { GamePro, ProPitcher } from '../../lib/pro/juego';
import { trackingLevel } from '../../lib/pro/juego';
import { pitchTypeName } from '../../lib/baseball';
import { fastballTrend, isStrike, pitchItems, pitchedInnings, typeMix, type PitchItem, type TypeMixRow } from '../../lib/pro/vivo';
import { Chip, Enter, GradientCard, GrowBar, LineChart, LiveDot, ModuleHeader, ProNote, ScatterChart, fmtPercent, fmtSigned, type ScatterPoint } from './kit';
import { Avatar, fmtInches, fmtMph, ordinal } from './juego/vivo/parts';
import { TypeStack } from './juego/zona/ZoneCard';
import { pitchColor } from './juego/zona/ZoneField';
import { PlayerLink } from '../ui/PlayerLink';
import { TeamLink } from '../ui/TeamLink';
import { TeamLogo } from '../ui/TeamLogo';

// Pestaña «Lanzadores» del juego PRO: todos los lanzadores que han tirado, de los dos equipos y sin tope. El que
// está lanzando va arriba en grande (línea, pitcheos, mezcla, velocidad de la recta y movimiento); los demás en
// tarjetas compactas por equipo (línea, mezcla, velocidad de la recta en miniatura) que se abren al tocarlas.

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
    /** Primera y última entrada en que lanzó (del juego) */
    innings: [number, number] | null;
}

type T = (key: string, options?: Record<string, unknown>) => string;

const STATS = ['ip', 'h', 'r', 'er', 'bb', 'k'] as const;

const CARD = 'rounded-[22px] bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]';

const typeName = (row: Pick<TypeMixRow, 'type'>, lang: string) => pitchTypeName({ type: row.type === '??' ? null : row.type, typeDesc: null }, lang);

/** «Relevo · 4.ª a 6.ª», «Abridor» */
const roleLine = (t: T, entry: PitcherEntry, lang: string) => {
    const role = entry.box ? t(entry.box.starter ? 'pro.vivo.duel.starter' : 'pro.vivo.duel.reliever') : null;
    const innings = entry.innings ? (entry.innings[0] === entry.innings[1] ? ordinal(entry.innings[0], lang) : t('pro.vivo.pitchers.innings', { from: ordinal(entry.innings[0], lang), to: ordinal(entry.innings[1], lang) })) : null;
    return [role, innings].filter(Boolean).join(' · ');
};

/** «1.2 IP · 6 H · 4 C · 4 CL · 0 BB · 1 K · 1 HR» */
const lineText = (t: T, line: PitcherLine) =>
    [...STATS.map((key) => `${line[key]} ${t(`pro.vivo.stat.${key}.short`)}`), line.hr ? `${line.hr} ${t('pro.vivo.stat.hr.short')}` : null].filter(Boolean).join(' · ');

const lineAria = (t: T, line: PitcherLine) => STATS.map((key) => `${line[key]} ${t(`pro.vivo.stat.${key}.name`)}`).join(', ');

/** Pitcheos y strikes de hoy (la línea oficial si llegó; si no, contados de los turnos) */
const pitchCounts = (entry: PitcherEntry) => ({
    pitches: entry.line?.np ?? entry.items.length,
    strikes: entry.line?.st ?? entry.items.filter((item) => isStrike(item.pitch)).length
});

/** Chip con el cambio de velocidad de la recta desde su primera entrada */
const DeltaChip: React.FC<{ delta: number | null; inning: number }> = ({ delta, inning }) => {
    const { t } = useTranslation();
    if (delta === null) return <Chip>{t('pro.vivo.pitchers.oneInning')}</Chip>;
    return <Chip tone={delta <= -1 ? 'down' : delta >= 1 ? 'up' : 'neutral'}>{t('pro.vivo.pitchers.delta', { value: fmtSigned(delta, 1), inning })}</Chip>;
};

/** Velocidad de la recta en miniatura (decorativa: el rango va escrito al lado) */
const Spark: React.FC<{ speeds: number[] }> = ({ speeds }) => {
    if (speeds.length < 2) return null;
    const min = Math.min(...speeds);
    const max = Math.max(...speeds);
    const w = 64;
    const h = 22;
    const points = speeds.map((mph, index) => `${((index / (speeds.length - 1)) * w).toFixed(1)},${(h - 2 - ((mph - min) / Math.max(0.1, max - min)) * (h - 4)).toFixed(1)}`).join(' ');
    return (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="block overflow-visible">
            <polyline points={points} fill="none" className="stroke-ink" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
    );
};

/** Lista de tipos con su uso, velocidad media y máxima y giro */
const MixRows: React.FC<{ rows: TypeMixRow[] }> = ({ rows }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    return (
        <ul className="space-y-0.5">
            {rows.map((row) => (
                <li key={row.type} className="flex min-h-[30px] items-center gap-2">
                    <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold">
                        {typeName(row, lang)} <span className="text-xs font-semibold text-muted">{fmtPercent(row.share, 0, lang)}</span>
                    </span>
                    {fmtMph(row.avgMph, lang) ? (
                        <span className="shrink-0 font-condensed text-base font-extrabold tabular-nums">
                            {fmtMph(row.avgMph, lang)}
                            <span className="font-sans text-[11px] font-semibold text-muted">{` ${t('pro.vivo.pitchers.max', { value: fmtMph(row.maxMph, lang) })}`}</span>
                        </span>
                    ) : (
                        <span className="shrink-0 text-xs text-muted">{t('pro.zona.pitches', { count: row.count })}</span>
                    )}
                    {row.avgSpin !== null && <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted">{Math.round(row.avgSpin)} rpm</span>}
                </li>
            ))}
        </ul>
    );
};

/** Velocidad de la recta pitcheo a pitcheo con el promedio de su primera entrada */
const SpeedTrend: React.FC<{ entry: PitcherEntry }> = ({ entry }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const trend = fastballTrend(entry.items);
    if (!trend || trend.points.length < 3) return null;
    const speeds = trend.points.map((point) => point.mph);
    const color = pitchColor({ type: trend.type, r: 'strike' }, true);
    const type = pitchTypeName({ type: trend.type, typeDesc: null }, lang);
    return (
        <div className="space-y-1.5">
            <ModuleHeader as="h3" title={t('pro.vivo.pitchers.trendTitle')} aside={<DeltaChip delta={trend.delta} inning={trend.firstInning} />} />
            <LineChart
                height={130}
                label={t('pro.vivo.pitchers.trendAria', { name: entry.name, type, first: fmtMph(speeds[0], lang), last: fmtMph(speeds[speeds.length - 1], lang) })}
                yDomain={[Math.floor(Math.min(...speeds) - 1), Math.ceil(Math.max(...speeds) + 1)]}
                xDomain={[1, Math.max(2, entry.items.length)]}
                formatY={(value) => String(value)}
                reference={typeof trend.firstAvg === 'number' ? { y: trend.firstAvg } : undefined}
                series={[{ id: trend.type, name: type, color, points: trend.points.map((point) => ({ x: point.n, y: point.mph })), endDot: true }]}
            />
            <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-muted">
                <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    {type}
                </span>
                {typeof trend.firstAvg === 'number' && (
                    <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="w-3.5 border-t-[1.5px] border-dashed border-muted" />
                        {t('pro.vivo.pitchers.firstAvg', { inning: ordinal(trend.firstInning, lang) })}
                    </span>
                )}
                <span>{t('pro.vivo.pitchers.byNumber')}</span>
            </p>
        </div>
    );
};

/** Nube de movimiento IVB vs HB por tipo (con rastreo) o la nota honesta */
const Movement: React.FC<{ entry: PitcherEntry; rows: TypeMixRow[] }> = ({ entry, rows }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const moved = rows.filter((row) => row.ivb !== null && row.hb !== null);
    const limit = Math.max(20, ...moved.map((row) => Math.ceil(Math.max(Math.abs(row.ivb as number), Math.abs(row.hb as number)) / 5) * 5 + 5));
    const inches = (value: number) => (value ? `${value < 0 ? '−' : ''}${Math.abs(value)}″` : '0');
    if (!moved.length) {
        return entry.items.some((item) => item.pitch.type) ? (
            <ProNote tone="pending" title={t('pro.zona.move.title')}>
                {t('pro.vivo.pitchers.moveNone')}
            </ProNote>
        ) : null;
    }
    const points: ScatterPoint[] = moved.map((row) => ({
        id: row.type,
        x: row.hb as number,
        y: row.ivb as number,
        color: pitchColor({ type: row.type, r: 'strike' }, true),
        name: `${typeName(row, lang)}: IVB ${fmtInches(row.ivb, lang)}, HB ${fmtInches(row.hb, lang)}`,
        label: row.type,
        r: 6,
        halo: row.spread ? Math.max(9, Math.min(30, row.spread * 3)) : undefined
    }));
    return (
        <div className="space-y-1.5">
            <ModuleHeader as="h3" title={t('pro.zona.move.title')} />
            <ScatterChart
                points={points}
                height={200}
                xDomain={[-limit, limit]}
                yDomain={[-limit, limit]}
                refX={{ value: 0 }}
                refY={{ value: 0 }}
                formatX={inches}
                formatY={inches}
                xLabel={t('pro.zona.move.x')}
                yLabel="IVB"
                label={t('pro.zona.move.aria', { name: entry.name, list: points.map((point) => point.name).join('; ') })}
            />
        </div>
    );
};

/** Tarjeta grande: el que está lanzando (o una compacta abierta) */
const FullCard: React.FC<{ game: GameDetail; entry: PitcherEntry; current: boolean; onCollapse?: () => void }> = ({ game, entry, current, onCollapse }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const team = game[entry.side];
    const mix = typeMix(entry.items);
    const typed = entry.items.some((item) => item.pitch.type);
    const line = entry.line;
    const box = entry.box;
    const { pitches, strikes } = pitchCounts(entry);
    const hand = entry.hand ? t(`pro.vivo.hand.throws.${entry.hand}`, { defaultValue: entry.hand }) : null;
    const sub = [team.abbrev, box?.number ? `#${box.number}` : null, hand, entry.innings ? t('pro.vivo.pitchers.entered', { inning: ordinal(entry.innings[0], lang) }) : null].filter(Boolean).join(' · ');
    const extras = box
        ? [
              box.bf !== null ? t('pro.vivo.pitchers.bf', { count: box.bf }) : null,
              box.go !== null && box.ao !== null ? t('pro.vivo.pitchers.goao', { go: box.go, ao: box.ao }) : null,
              box.ir ? t('pro.vivo.pitchers.inherited', { ir: box.ir, irs: box.irs }) : null,
              box.hld ? t('pro.vivo.pitchers.hold') : null,
              box.gs !== null && box.starter ? t('pro.vivo.pitchers.gameScore', { value: box.gs }) : null
          ].filter(Boolean)
        : [];

    const body = (
        <div className="space-y-3.5">
            <div className="flex items-start gap-3">
                <PlayerLink id={entry.id} decorative className="flex shrink-0">
                    <Avatar person={{ id: entry.id, name: entry.name }} team={team} size={46} />
                </PlayerLink>
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[17px] font-black leading-tight">
                        {/* Cada pelotero lleva a su página */}
                        <PlayerLink id={entry.id}>{entry.name}</PlayerLink>
                    </h3>
                    <p className="line-clamp-2 text-xs text-muted">{sub}</p>
                </div>
                {current ? (
                    <Chip tone="live" icon={<LiveDot size={6} />}>
                        {t('pro.vivo.pitchers.nowChip')}
                    </Chip>
                ) : onCollapse ? (
                    <button
                        type="button"
                        onClick={onCollapse}
                        aria-expanded
                        aria-label={t('pro.vivo.pitchers.collapse', { name: entry.name })}
                        className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised"
                    >
                        <ChevronDown aria-hidden="true" className="h-5 w-5 rotate-180" />
                    </button>
                ) : null}
            </div>
            {line && (
                <div role="img" aria-label={lineAria(t, line)} className="flex gap-1.5">
                    {STATS.map((key) => (
                        <span key={key} className="flex min-w-0 flex-1 basis-0 flex-col items-center rounded-xl bg-raised py-2">
                            <span className="font-condensed text-xl font-extrabold leading-[22px] tabular-nums">{line[key]}</span>
                            <span className="text-[10px] font-bold uppercase text-muted">{t(`pro.vivo.stat.${key}.short`)}</span>
                        </span>
                    ))}
                </div>
            )}
            {extras.length > 0 && <p className="text-center text-[11px] text-muted">{extras.join(' · ')}</p>}
            <div className="space-y-1.5">
                <p className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-extrabold">{t('pro.zona.pitches', { count: pitches })}</span>
                    <span className="text-xs font-semibold text-muted">{t('pro.vivo.pitchers.strikesPct', { count: strikes, pct: pitches ? fmtPercent(strikes / pitches, 0, lang) : '—' })}</span>
                </p>
                <GrowBar value={Math.min(1, pitches / 100)} color="rgb(var(--strike))" className="h-2" />
            </div>
            {typed && entry.items.length > 0 && (
                <div className="space-y-2">
                    <ModuleHeader as="h3" title={t('pro.vivo.pitchers.mixTitle')} />
                    <TypeStack rows={mix} total={entry.items.length} label={t('pro.vivo.pitchers.mixAria', { list: mix.map((row) => `${typeName(row, lang)} ${row.count}`).join(', ') })} />
                    <MixRows rows={mix} />
                </div>
            )}
            <SpeedTrend entry={entry} />
            <Movement entry={entry} rows={mix} />
        </div>
    );

    return current ? (
        <GradientCard role="article" aria-label={entry.name} innerClassName="p-4">
            {body}
        </GradientCard>
    ) : (
        <article aria-label={entry.name} className={`${CARD} p-4`}>
            {body}
        </article>
    );
};

/** Tarjeta compacta: línea, mezcla, recta en miniatura y cambio de velocidad. Se abre al tocarla. */
const CompactCard: React.FC<{ game: GameDetail; entry: PitcherEntry; onExpand: () => void }> = ({ game, entry, onExpand }) => {
    const { t, i18n } = useTranslation();
    const hintId = useId();
    const lang = i18n.language;
    const team = game[entry.side];
    const mix = typeMix(entry.items);
    const typed = entry.items.some((item) => item.pitch.type);
    const trend = fastballTrend(entry.items);
    const speeds = trend?.points.map((point) => point.mph) ?? [];
    const line = entry.line;
    const { pitches, strikes } = pitchCounts(entry);
    return (
        <article className={`relative ${CARD}`}>
            {/* Toda la tarjeta abre el detalle; el nombre y la foto siguen llevando a su página (encima del botón) */}
            <button
                type="button"
                onClick={onExpand}
                aria-expanded={false}
                aria-label={`${entry.name}, ${roleLine(t, entry, lang)}. ${t('pro.zona.pitches', { count: pitches })}. ${line ? lineAria(t, line) : ''}`}
                aria-describedby={hintId}
                className="absolute inset-0 rounded-[22px] transition-colors hover:bg-line/[0.03] active:bg-line/[0.06]"
            />
            <span id={hintId} className="sr-only">
                {t('pro.vivo.pitchers.expand')}
            </span>
            <div aria-hidden="true" className="pointer-events-none relative space-y-2.5 p-3.5">
                <div className="flex items-start gap-2.5">
                    <PlayerLink id={entry.id} decorative className="pointer-events-auto flex shrink-0">
                        <Avatar person={{ id: entry.id, name: entry.name }} team={team} size={40} />
                    </PlayerLink>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-black leading-tight">
                            <PlayerLink id={entry.id} decorative className="pointer-events-auto">
                                {entry.name}
                            </PlayerLink>
                        </p>
                        <p className="truncate text-xs text-muted">{roleLine(t, entry, lang)}</p>
                    </div>
                    <p className="shrink-0 text-right leading-none">
                        <span className="block font-condensed text-2xl font-extrabold leading-[26px] tabular-nums">{pitches}</span>
                        <span className="text-[10px] font-bold text-muted">{t('pro.vivo.pitchers.strikesShort', { count: strikes })}</span>
                    </p>
                </div>
                {line && <p className="line-clamp-2 font-condensed text-[15px] font-extrabold tabular-nums">{lineText(t, line)}</p>}
                {typed && entry.items.length > 0 && (
                    <>
                        <div className="flex h-2 overflow-hidden rounded bg-line/10">
                            {mix.map((row, index) => (
                                <span
                                    key={row.type}
                                    className="h-full"
                                    style={{ width: `${row.share * 100}%`, backgroundColor: pitchColor({ type: row.type, r: 'strike' }, row.type !== '??'), borderLeft: index ? '2px solid rgb(var(--surface))' : undefined }}
                                />
                            ))}
                        </div>
                        <div className="flex items-end gap-2.5">
                            <p className="flex min-w-0 flex-1 flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-semibold text-muted">
                                {mix.map((row) => (
                                    <span key={row.type} className="inline-flex items-center gap-1">
                                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: pitchColor({ type: row.type, r: 'strike' }, true) }} />
                                        {`${typeName(row, lang)} ${fmtPercent(row.share, 0, lang)}${fmtMph(row.avgMph, lang) ? ` · ${fmtMph(row.avgMph, lang)}` : ''}`}
                                    </span>
                                ))}
                            </p>
                            {trend && speeds.length > 1 && (
                                <span className="flex shrink-0 flex-col items-end">
                                    <Spark speeds={speeds} />
                                    <span className="text-[10px] font-semibold tabular-nums text-muted">
                                        {t('pro.vivo.pitchers.range', { type: pitchTypeName({ type: trend.type, typeDesc: null }, lang).toLowerCase(), min: fmtMph(Math.min(...speeds), lang), max: fmtMph(Math.max(...speeds), lang) })}
                                    </span>
                                </span>
                            )}
                        </div>
                    </>
                )}
                {trend && speeds.length > 1 && (
                    <div className="flex items-center justify-between gap-2">
                        <DeltaChip delta={trend.delta} inning={trend.firstInning} />
                        <ChevronDown className="h-[18px] w-[18px] text-muted" />
                    </div>
                )}
            </div>
        </article>
    );
};

export const LiveProPanel: React.FC<LiveProPanelProps> = ({ game, pro }) => {
    const { t } = useTranslation();
    const currentId = game.state === 'live' ? (game.matchup?.pitcher.id ?? null) : null;
    const [open, setOpen] = useState<number[]>([]);

    // Lanzadores en el orden en que entraron, con sus pitcheos del juego (y su ficha PRO si llegó)
    const entries = useMemo(() => {
        const list: PitcherEntry[] = [];
        for (const atBat of game.atBats) {
            const id = atBat.pitcher.id;
            if (!id || list.some((entry) => entry.id === id)) continue;
            const side = atBat.top ? 'home' : 'away';
            const box = pro?.box[side].pitchers.find((row) => row.id === id) ?? null;
            list.push({
                id,
                name: atBat.pitcher.name,
                hand: atBat.pitcher.hand,
                side,
                items: pitchItems(game.atBats, pro, (item) => item.pitcher.id === id),
                line: game.box[side].pitchers.find((row) => row.id === id) ?? null,
                box,
                innings: box?.inn ?? pitchedInnings(game.atBats, id)
            });
        }
        return list;
    }, [game.atBats, game.box, pro]);

    if (!entries.length) return <ProNote tone="neutral">{t('pro.vivo.pitchers.none')}</ProNote>;

    const current = entries.find((entry) => entry.id === currentId) ?? null;
    const toggle = (id: number) => setOpen((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
    // El equipo del que lanza va primero, como en el diseño
    const order: ('away' | 'home')[] = current?.side === 'home' ? ['home', 'away'] : ['away', 'home'];

    return (
        <div className="space-y-4">
            {pro && trackingLevel(pro) === 'none' && <ProNote tone="pending">{t('pro.vivo.pitchers.noTracking')}</ProNote>}
            {current && <FullCard game={game} entry={current} current />}
            {order.map((side) => {
                const list = entries.filter((entry) => entry.side === side && entry.id !== currentId).reverse();
                const all = entries.filter((entry) => entry.side === side);
                if (!list.length) return null;
                const total = all.reduce((sum, entry) => sum + pitchCounts(entry).pitches, 0);
                return (
                    <section key={side} aria-label={game[side].name} className="space-y-2.5">
                        <ModuleHeader
                            as="h3"
                            title={
                                <TeamLink id={game[side].id} className="inline-flex min-w-0 max-w-full items-center gap-2 align-middle text-sm normal-case tracking-normal text-ink">
                                    <TeamLogo team={game[side]} size={20} />
                                    <span className="truncate">{game[side].teamName || game[side].name}</span>
                                </TeamLink>
                            }
                            aside={t('pro.vivo.pitchers.teamTotal', { count: all.length, pitches: total })}
                        />
                        {list.map((entry, index) => (
                            <Enter key={entry.id} index={index}>
                                {open.includes(entry.id) ? <FullCard game={game} entry={entry} current={false} onCollapse={() => toggle(entry.id)} /> : <CompactCard game={game} entry={entry} onExpand={() => toggle(entry.id)} />}
                            </Enter>
                        ))}
                    </section>
                );
            })}
        </div>
    );
};
