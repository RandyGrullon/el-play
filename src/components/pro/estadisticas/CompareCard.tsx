import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, ImageDown, RotateCcw } from 'lucide-react';
import type { StatContext, StatsTeam } from '../../../lib/stats';
import { columnOf, columnStandings, duelOf, sortPool, type Role, type Standing } from '../../../lib/pro/estadisticas';
import type { ProPlayerRow } from '../../../types/pro-liga';
import { showToast } from '../../../lib/toast';
import { ChipButton, CountUp, GrowBar, ModuleHeader, ProButton, ProSegmented, teamInk, useInView } from '../kit';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { shareCompareImage } from './compareImage';

/** Métricas del cara a cara (las del diseño): ganan por percentil contra el grupo */
export const COMPARE_KEYS: Record<Role, string[]> = {
    B: ['avg', 'obp', 'slg', 'opsPlus', 'hr', 'sb', 'bbPct', 'kPct', 'pts'],
    P: ['era', 'eraPlus', 'whip', 'kPct', 'bbPct', 'k9', 'fip', 'ip', 'pts']
};

interface CompareCardProps {
    role: Role;
    pool: ProPlayerRow[];
    teams: Record<string, StatsTeam>;
    names: Map<number, string>;
    match: ProPlayerRow | null;
    ctx: StatContext | null;
    season: string;
    league: string;
}

// Cara a cara de dos peloteros del grupo: cabeceras en el color de cada equipo, barras en espejo con su percentil,
// el ganador de cada métrica resaltado, el marcador de métricas ganadas y la imagen para compartir.
export const CompareCard: React.FC<CompareCardProps> = ({ role, pool, teams, names, match, ctx, season, league }) => {
    const { t, i18n } = useTranslation();
    const keys = COMPARE_KEYS[role];
    const ranking = useMemo(() => sortPool(pool, columnOf(role, role === 'B' ? 'ops' : 'eraPlus'), false, ctx), [pool, role, ctx]);
    const [pair, setPair] = useState<[number, number] | null>(null);
    const [slot, setSlot] = useState<'a' | 'b'>('a');
    const [picking, setPicking] = useState(false);
    const [replay, setReplay] = useState(0);
    const [sharing, setSharing] = useState(false);

    // Por defecto: el buscado (o el mejor) contra el mejor de su misma posición
    const fallback = useMemo((): [number, number] | null => {
        if (ranking.length < 2) return null;
        const a = match && ranking.some((row) => row.id === match.id) ? match : ranking[0];
        const b = ranking.find((row) => row.id !== a.id && row.pos === a.pos && role === 'B') ?? ranking.find((row) => row.id !== a.id)!;
        return [a.id, b.id];
    }, [ranking, match, role]);
    useEffect(() => setPair(null), [role]);
    useEffect(() => {
        if (match && pair && ranking.some((row) => row.id === match.id) && pair[0] !== match.id) setPair([match.id, pair[1] === match.id ? pair[0] : pair[1]]);
    }, [match]); // eslint-disable-line react-hooks/exhaustive-deps

    const ids = pair && pair.every((id) => pool.some((row) => row.id === id)) ? pair : fallback;
    const standings = useMemo(() => {
        const out: Record<string, Map<number, Standing>> = {};
        for (const key of keys) out[key] = columnStandings(pool, columnOf(role, key), ctx);
        return out;
    }, [pool, keys, role, ctx]);
    if (!ids) return null;
    const a = pool.find((row) => row.id === ids[0])!;
    const b = pool.find((row) => row.id === ids[1])!;
    // Las métricas sin cifra para ninguno de los dos (OPS+ sin los promedios de la liga) no se comparan
    const shownKeys = keys.filter((key) => standings[key].has(a.id) || standings[key].has(b.id));
    const sideMap = (row: ProPlayerRow) => new Map(shownKeys.map((key) => [key, standings[key].get(row.id) ?? null]));
    const duel = duelOf(shownKeys, sideMap(a), sideMap(b));
    const teamA = a.teamId ? teams[a.teamId] : undefined;
    const teamB = b.teamId ? teams[b.teamId] : undefined;
    const colorA = teamA?.color || '#2563eb';
    const colorB = teamB?.color || '#e11d48';
    const nameA = names.get(a.id) ?? a.name;
    const nameB = names.get(b.id) ?? b.name;
    const label = (key: string) => (key === 'pts' ? t('pro.estadisticas.compare.fantasy') : t(`pro.estadisticas.cols.${key}.short`));
    const verdict = duel.winsA === duel.winsB ? t('pro.estadisticas.compare.tie', { count: duel.winsA }) : t('pro.estadisticas.compare.wins', { name: duel.winsA > duel.winsB ? nameA : nameB, count: Math.max(duel.winsA, duel.winsB), total: shownKeys.length });

    const choose = (id: number) => {
        const next: [number, number] = slot === 'a' ? [id, ids[1] === id ? ids[0] : ids[1]] : [ids[0] === id ? ids[1] : ids[0], id];
        setPair(next);
        setReplay((now) => now + 1);
    };
    const candidates = [...(match && pool.some((row) => row.id === match.id) ? [match] : []), ...ranking].filter((row, index, list) => list.indexOf(row) === index && row.id !== a.id && row.id !== b.id).slice(0, 8);

    const share = async () => {
        setSharing(true);
        try {
            const result = await shareCompareImage({
                league,
                season,
                title: t('pro.estadisticas.compare.imageTitle'),
                verdict,
                score: `${duel.winsA} – ${duel.winsB}`,
                a: { id: a.id, name: a.name, short: nameA, sub: [teamA?.abbrev, a.pos].filter(Boolean).join(' · '), color: colorA, teamId: a.teamId },
                b: { id: b.id, name: b.name, short: nameB, sub: [teamB?.abbrev, b.pos].filter(Boolean).join(' · '), color: colorB, teamId: b.teamId },
                rows: duel.rows.map((row) => ({
                    label: label(row.key),
                    a: columnOf(role, row.key).show(a, ctx),
                    b: columnOf(role, row.key).show(b, ctx),
                    pa: row.a?.pct ?? null,
                    pb: row.b?.pct ?? null,
                    winner: row.winner
                })),
                footer: t('pro.estadisticas.compare.imageFooter'),
                lang: i18n.language
            });
            if (result === 'downloaded') showToast(t('pro.estadisticas.compare.downloaded'));
        } catch {
            showToast(t('pro.estadisticas.compare.shareError'));
        } finally {
            setSharing(false);
        }
    };

    return (
        <section aria-labelledby="pro-compare" className="space-y-3 px-4">
            <ModuleHeader id="pro-compare" title={t('pro.estadisticas.compare.title')} aside={t('pro.estadisticas.compare.aside')} />
            <div className="rounded-[25px] bg-[image:var(--pro-gradient)] p-px">
                <div className="overflow-hidden rounded-card bg-surface">
                    <div className="relative grid grid-cols-2" aria-label={t('pro.estadisticas.compare.aria', { a: a.name, b: b.name })} role="group">
                        <Side row={a} team={teamA} color={colorA} name={nameA} />
                        <Side row={b} team={teamB} color={colorB} name={nameB} />
                        <span className="absolute left-1/2 top-[52px] flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full bg-bg text-[13px] font-black text-ink ring-2 ring-surface" aria-hidden="true">
                            VS
                        </span>
                    </div>
                    <div className="flex items-center gap-3 border-b border-line/[0.08] px-4 py-3">
                        <p className="font-condensed text-[30px] font-extrabold leading-none tabular-nums">
                            {duel.winsA} – {duel.winsB}
                            {duel.ties > 0 && <span className="ml-1.5 font-sans text-[12px] font-semibold text-muted">· {t('pro.estadisticas.compare.ties', { count: duel.ties })}</span>}
                        </p>
                        <p className="min-w-0 flex-1 text-[12px] leading-snug text-muted">{verdict}</p>
                        <button type="button" onClick={() => setReplay((now) => now + 1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised" aria-label={t('pro.estadisticas.compare.replay')}>
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                    <ul key={`${ids.join('-')}-${replay}`}>
                        {duel.rows.map((row, index) => (
                            <DuelRow
                                key={row.key}
                                index={index}
                                count={row.key !== 'ip'}
                                label={label(row.key)}
                                long={t(`pro.estadisticas.cols.${row.key}.long`)}
                                a={columnOf(role, row.key).show(a, ctx)}
                                b={columnOf(role, row.key).show(b, ctx)}
                                pa={row.a?.pct ?? null}
                                pb={row.b?.pct ?? null}
                                winner={row.winner}
                                colorA={colorA}
                                colorB={colorB}
                                nameA={nameA}
                                nameB={nameB}
                            />
                        ))}
                    </ul>
                    <div className="grid grid-cols-1 gap-2 p-3 min-[360px]:grid-cols-2">
                        <ProButton onClick={() => setPicking((now) => !now)} aria-expanded={picking} icon={<ArrowLeftRight className="h-4 w-4" />}>
                            {t('pro.estadisticas.compare.change')}
                        </ProButton>
                        <ProButton variant="gradient" onClick={share} disabled={sharing} icon={<ImageDown className="h-4 w-4" />}>
                            {t('pro.estadisticas.compare.share')}
                        </ProButton>
                    </div>
                    {picking && (
                        <div className="space-y-3 border-t border-line/[0.08] p-3">
                            <ProSegmented
                                value={slot}
                                onChange={setSlot}
                                label={t('pro.estadisticas.compare.slot')}
                                size="md"
                                options={[
                                    { value: 'a', label: nameA },
                                    { value: 'b', label: nameB }
                                ]}
                            />
                            <p className="text-[12px] text-muted">{t('pro.estadisticas.compare.pickHint', { name: slot === 'a' ? nameA : nameB })}</p>
                            <div className="flex flex-wrap gap-2">
                                {candidates.map((row) => (
                                    <ChipButton key={row.id} active={false} onClick={() => choose(row.id)} ariaLabel={t('pro.estadisticas.compare.pickAria', { name: row.name, other: slot === 'a' ? nameA : nameB })}>
                                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (row.teamId && teams[row.teamId]?.color) || '#64748b' }} aria-hidden="true" />
                                        {names.get(row.id) ?? row.name}
                                    </ChipButton>
                                ))}
                            </div>
                            <ProButton variant="ghost" block onClick={() => setPicking(false)}>
                                {t('pro.estadisticas.compare.done')}
                            </ProButton>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
};

const Side: React.FC<{ row: ProPlayerRow; team?: StatsTeam; color: string; name: string }> = ({ row, team, color, name }) => {
    const ink = teamInk(color);
    return (
        <div className="flex flex-col items-center px-2 pb-3 pt-4 text-center" style={{ background: `linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,${ink === '#ffffff' ? 0.35 : 0}) 100%), ${color}`, color: ink }}>
            <PlayerPhoto personId={row.id} name={row.name} size={72} background="rgba(255,255,255,0.22)" team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
            <span className="mt-2 w-full truncate text-[17px] font-black leading-tight">{name}</span>
            <span className="text-[12px] font-bold opacity-85">{[team?.abbrev, row.pos].filter(Boolean).join(' · ')}</span>
        </div>
    );
};

interface DuelRowProps {
    index: number;
    /** Las entradas (49.2) no cuentan: no son decimales */
    count: boolean;
    label: string;
    long: string;
    a: string;
    b: string;
    pa: number | null;
    pb: number | null;
    winner: 'a' | 'b' | null;
    colorA: string;
    colorB: string;
    nameA: string;
    nameB: string;
}

/** Cifra que cuenta si es un número («.316», «15.3%», «136»); si no, tal cual */
const Counted: React.FC<{ text: string; count: boolean }> = ({ text, count }) => {
    const clean = text.replace('%', '');
    const value = parseFloat(clean);
    if (!count || !Number.isFinite(value) || !/^-?\d*\.?\d+%?$/.test(text)) return <>{text}</>;
    const decimals = (clean.split('.')[1] ?? '').length;
    return <CountUp value={value} format={(n) => `${text.startsWith('.') ? n.toFixed(decimals).replace(/^0/, '') : n.toFixed(decimals)}${text.endsWith('%') ? '%' : ''}`} />;
};

const DuelRow: React.FC<DuelRowProps> = ({ index, count, label, long, a, b, pa, pb, winner, colorA, colorB, nameA, nameB }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLLIElement>();
    const chip = (pct: number | null, wins: boolean) => (
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${wins ? 'bg-ink text-bg' : 'bg-raised text-muted'}`}>{pct === null ? 'P—' : `P${pct}`}</span>
    );
    const aria = `${long}: ${nameA} ${a} (${t('pro.estadisticas.compare.percentile', { pct: pa ?? '—' })}), ${nameB} ${b} (${t('pro.estadisticas.compare.percentile', { pct: pb ?? '—' })})${winner ? `, ${t('pro.estadisticas.compare.winner', { name: winner === 'a' ? nameA : nameB })}` : `, ${t('pro.estadisticas.compare.even')}`}`;
    return (
        <li ref={ref} className="border-b border-line/[0.08] px-4 py-2.5 last:border-b-0">
            <span className="sr-only">{aria}</span>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2" aria-hidden="true">
                <span className="flex min-w-0 items-center gap-1.5">
                    <span className={`font-condensed text-[22px] leading-none tabular-nums ${winner === 'a' ? 'font-extrabold text-ink' : 'font-semibold text-muted'}`}>
                        <Counted text={a} count={count} />
                    </span>
                    {chip(pa, winner === 'a')}
                </span>
                <span className="text-[11px] font-extrabold uppercase tracking-[0.6px] text-muted">{label}</span>
                <span className="flex min-w-0 items-center justify-end gap-1.5">
                    {chip(pb, winner === 'b')}
                    <span className={`font-condensed text-[22px] leading-none tabular-nums ${winner === 'b' ? 'font-extrabold text-ink' : 'font-semibold text-muted'}`}>
                        <Counted text={b} count={count} />
                    </span>
                </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1" aria-hidden="true">
                <span style={{ opacity: winner === 'a' ? 1 : 0.38 }}>
                    <GrowBar value={Math.max(0.04, (pa ?? 0) / 100)} color={colorA} origin="right" index={index} seen={seen} className="h-1.5" />
                </span>
                <span style={{ opacity: winner === 'b' ? 1 : 0.38 }}>
                    <GrowBar value={Math.max(0.04, (pb ?? 0) / 100)} color={colorB} origin="left" index={index} seen={seen} className="h-1.5" />
                </span>
            </div>
        </li>
    );
};
