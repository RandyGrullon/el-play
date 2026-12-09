import React from 'react';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import type { StatsTeam } from '../../../lib/stats';
import type { ProPlayerRow } from '../../../types/pro-liga';
import { histogram, joinList, marginOverSecond, tripleCrown, type LeaderBoard, type LeaderContext } from '../../../lib/pro/posiciones';
import { Chip, CountUp, GradientCard, ModuleHeader, fmtSigned, shortName, useInView, useMotion, MOTION_MS, motionStyle } from '../kit';
import { LeaderPhoto } from './LeaderPhoto';

interface TripleCrownProps {
    /** AVG, HR y CI de la temporada regular */
    hitting: [LeaderBoard, LeaderBoard, LeaderBoard];
    /** G, K y EFE */
    pitching: [LeaderBoard, LeaderBoard, LeaderBoard];
    /** Bateadores calificados (para las barritas de cada tile) */
    qualified: ProPlayerRow[];
    context: LeaderContext;
    teams: Record<string, StatsTeam>;
    /** «Regular 2025-26» */
    aside: string;
    onOpen: (row: ProPlayerRow) => void;
    /** Rótulo corto sin confusiones («Sanó», «B. De La Cruz») */
    label: (row: ProPlayerRow) => string;
}

/** «Corbett y Guduan», «Corbett, Guduan y 1 más» */
const names = (rows: ProPlayerRow[], label: (row: ProPlayerRow) => string, t: (key: string, options?: Record<string, unknown>) => string) => {
    const list = rows.map(label);
    if (list.length <= 2) return joinList(list, t('pro.lideres.crown.and'));
    return t('pro.lideres.crown.more', { names: list.slice(0, 2).join(', '), count: list.length - 2 });
};

// Barritas de la distribución: en color el tramo donde está el N.º 1
const Spread: React.FC<{ values: number[]; leader: number; color: string; label: string }> = ({ values, leader, color, label }) => {
    const motion = useMotion();
    const [ref, seen] = useInView<HTMLSpanElement>();
    const { counts, binOf } = histogram(values, 8);
    const top = Math.max(1, ...counts);
    const mine = binOf(leader);
    return (
        <span ref={ref} role="img" aria-label={label} className="mt-2 flex h-7 items-end gap-[2px]">
            {counts.map((count, index) => (
                <span
                    key={index}
                    className={`flex-1 rounded-t-[2px] ${index === mine ? '' : 'bg-line/25'} ${motion.animate && seen ? 'pro-anim-grow-y' : ''}`}
                    style={{
                        height: `${Math.max(count ? 12 : 4, (count / top) * 100)}%`,
                        backgroundColor: index === mine ? color : undefined,
                        transformOrigin: 'bottom',
                        transform: motion.animate && !seen ? 'scaleY(0)' : undefined,
                        ...motionStyle(motion, MOTION_MS.bar, index, 40)
                    }}
                />
            ))}
        </span>
    );
};

// Triple corona: quién va primero en AVG, HR y CI (con su lugar en la distribución de los calificados) y en G, K y EFE.
export const TripleCrown: React.FC<TripleCrownProps> = ({ hitting, pitching, qualified, context, teams, aside, onOpen, label }) => {
    const { t } = useTranslation();
    const crown = tripleCrown(hitting);
    const teamOf = (row: ProPlayerRow) => (row.teamId !== null ? teams[row.teamId] : undefined);
    const abbrs = ['avg', 'hr', 'rbi'];

    const headline = crown.leadsAll.length
        ? t('pro.lideres.crown.sweep', { name: crown.leadsAll[0].name })
        : t('pro.lideres.crown.none');
    // «están Sanó, De Los Santos y B. De La Cruz» (con «y» antes del último, como se dice)
    const inAll = crown.inAll.length ? t('pro.lideres.crown.inAll', { names: joinList(crown.inAll.slice(0, 4).map(label), t('pro.lideres.crown.and')) }) : t('pro.lideres.crown.inAllNone');

    return (
        <GradientCard aria-label={t('pro.lideres.crown.title')}>
            <ModuleHeader
                title={
                    <span className="flex items-center gap-1.5">
                        <Crown className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                        {t('pro.lideres.crown.title')}
                    </span>
                }
                aside={aside}
                className="mb-2.5"
            />
            <p className="mb-3 text-sm leading-snug">
                <b className="font-extrabold">{headline}</b> <span className="text-muted">{inAll}</span>
            </p>
            <div className="grid grid-cols-3 gap-2">
                {hitting.map((board, index) => {
                    const first = board.leaders[0];
                    const id = abbrs[index];
                    if (!first) {
                        return (
                            <div key={id} className="rounded-2xl bg-raised p-2.5 text-xs text-muted">
                                <span className="block text-[11px] font-extrabold uppercase text-muted">{t(`pro.lideres.categories.${board.category.id}.abbr`)}</span>
                                —
                            </div>
                        );
                    }
                    const team = teamOf(first.row);
                    const firsts = board.leaders.filter((item) => item.rank === 1);
                    const margin = marginOverSecond(board);
                    const values = qualified.map((row) => board.category.value(row, context)).filter((value): value is number => value !== null && Number.isFinite(value));
                    return (
                        <button
                            key={id}
                            type="button"
                            onClick={() => onOpen(first.row)}
                            aria-label={t('pro.lideres.crown.tileAria', { stat: t(`pro.lideres.categories.${board.category.id}.abbr`), name: firsts.map((item) => item.row.name).join(', '), team: team?.abbrev ?? '', value: first.display })}
                            className="flex min-w-0 flex-col rounded-2xl bg-raised p-2.5 text-left"
                        >
                            <span className="flex items-start justify-between gap-1" aria-hidden="true">
                                <span className="text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{t(`pro.lideres.categories.${board.category.id}.abbr`)}</span>
                                <LeaderPhoto personId={first.row.id} name={first.row.name} size={30} color={team?.color ?? '#64748b'} teamId={first.row.teamId} logo={team?.logo} />
                            </span>
                            <span aria-hidden="true" className="mt-1 font-condensed text-[28px] font-extrabold leading-none tabular-nums">
                                <CountUp value={first.value} format={board.category.format} />
                            </span>
                            <span aria-hidden="true" className="mt-1 line-clamp-2 break-words text-[13px] font-extrabold leading-tight">
                                {firsts.length > 1 ? names(firsts.map((item) => item.row), label, t) : label(first.row)}
                            </span>
                            <span aria-hidden="true" className="text-[11px] font-bold text-muted">
                                {team?.abbrev ?? ''}
                            </span>
                            <Spread values={values} leader={first.value} color={team?.color ?? 'rgb(var(--accent))'} label={t('pro.lideres.crown.spreadAria', { stat: t(`pro.lideres.categories.${board.category.id}.abbr`), count: values.length })} />
                            <span aria-hidden="true" className="mt-1.5 text-[10px] font-bold leading-tight text-[rgb(var(--pro-up))]">
                                {margin === null ? '' : margin === 0 ? t('pro.lideres.crown.tied') : t('pro.lideres.crown.overSecond', { value: board.category.kind === 'rate' ? fmtSigned(margin, 3).replace(/^([+−])0\./, '$1.') : fmtSigned(margin) })}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-muted">{t('pro.lideres.crown.bars', { count: qualified.length })}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
                {pitching.map((board) => {
                    const first = board.leaders[0];
                    const abbr = t(`pro.lideres.categories.${board.category.id}.abbr`);
                    if (!first) {
                        return (
                            <div key={board.category.id} className="rounded-2xl bg-raised p-2.5">
                                <span className="block text-[11px] font-extrabold uppercase text-muted">{abbr}</span>
                                <span className="text-sm text-muted">—</span>
                            </div>
                        );
                    }
                    const firsts = board.leaders.filter((item) => item.rank === 1);
                    const spoken = joinList(firsts.map((item) => `${item.row.name} (${teamOf(item.row)?.abbrev ?? '—'})`), t('pro.lideres.crown.and'));
                    return (
                        <button
                            key={board.category.id}
                            type="button"
                            onClick={() => onOpen(first.row)}
                            aria-label={t('pro.lideres.crown.pitchAria', { stat: abbr, value: first.display, names: spoken })}
                            className="flex min-w-0 flex-col rounded-2xl bg-raised p-2.5 text-left"
                        >
                            <span aria-hidden="true" className="flex items-center gap-1.5">
                                <span className="text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{abbr}</span>
                                {firsts.length > 1 && (
                                    <Chip tone="accent" className="h-5 !px-1.5 text-[10px]">
                                        T-1
                                    </Chip>
                                )}
                            </span>
                            <span aria-hidden="true" className="mt-1 font-condensed text-[26px] font-extrabold leading-none tabular-nums">
                                <CountUp value={first.value} format={board.category.format} />
                            </span>
                            <span aria-hidden="true" className="mt-1 line-clamp-2 text-xs font-extrabold leading-tight">
                                {firsts.length > 1 ? names(firsts.map((item) => item.row), label, t) : shortName(first.row.name)}
                            </span>
                        </button>
                    );
                })}
            </div>
        </GradientCard>
    );
};
