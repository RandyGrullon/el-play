import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { LeagueId } from '../../../types';
import type { Transaction } from '../../../types/pro-liga';
import type { StatsTeam } from '../../../lib/stats';
import { localeFor } from '../../../lib/format';
import { moveKind, movePosition, moveTeam, movesOf } from '../../../lib/pro/mas';
import { useProTransactions } from '../../../lib/pro/liga';
import { MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../../lib/motion';
import { BottomSheet } from '../../ui/BottomSheet';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { CountUp, ModuleHeader, ProButton, ProNote } from '../kit';

// Movimientos de la liga (MLB /transactions de los 6 equipos): línea de tiempo con el logo, el pelotero, su posición,
// el tipo (asignado, activado…) y la fecha; filtrable por el equipo favorito. «Ver los N» abre la lista completa.

const SHOWN = 7;

const dateText = (key: string | null, lang: string) =>
    key ? new Date(`${key}T12:00:00Z`).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '') : '';

const KIND_TONE: Record<string, string> = {
    assigned: 'bg-accent/[0.15] text-accent-ink',
    activated: 'bg-[rgb(var(--pro-fantasy)/0.16)] text-[rgb(var(--pro-fantasy))]',
    status: 'bg-[rgb(var(--pro-fantasy)/0.16)] text-[rgb(var(--pro-fantasy))]',
    signed: 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]',
    released: 'bg-[rgb(var(--pro-down)/0.14)] text-[rgb(var(--pro-down))]'
};

const MoveRow: React.FC<{ move: Transaction; index: number; last: boolean; animate: boolean }> = ({ move, index, last, animate }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const team = moveTeam(move);
    const kind = moveKind(move);
    const position = movePosition(move);
    const label = kind ? t(`pro.mas.moves.kind.${kind}`) : move.typeDesc ?? '';
    return (
        <li className={`relative flex items-center gap-3 py-2.5 ${animate && motion.animate ? 'pro-anim-enter' : ''}`} style={motionStyle(motion, MOTION_MS.flip, index, MOTION_STAGGER.list)}>
            {!last && <span aria-hidden="true" className="absolute bottom-0 left-[15px] top-1/2 w-0.5 bg-line/15" />}
            <span className="relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface ring-2 ring-line/10">{team && <TeamLogo team={team} size={22} />}</span>
            <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold">{move.person?.name ?? move.description}</span>
                <span className="block truncate text-[12px] text-muted">
                    {team?.name}
                    {position && (
                        <>
                            {' · '}
                            <abbr title={t(`pro.mas.moves.position.${position}`)} className="no-underline">
                                {t(`pro.mas.moves.short.${position}`)}
                            </abbr>
                        </>
                    )}
                </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1 min-[380px]:flex-row min-[380px]:items-center min-[380px]:gap-3">
                {label && <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${KIND_TONE[kind ?? ''] ?? 'bg-raised text-ink/80'}`}>{label}</span>}
                <span className="text-right text-[12px] font-semibold text-muted min-[380px]:w-[46px]">{dateText(move.date, i18n.language)}</span>
            </span>
        </li>
    );
};

export const LeagueMoves: React.FC<{ league: LeagueId; favorite: StatsTeam | null }> = ({ league, favorite }) => {
    const { t, i18n } = useTranslation();
    const query = useProTransactions(league, 30);
    const [onlyMine, setOnlyMine] = useState(false);
    const [open, setOpen] = useState(false);
    const data = query.data;
    const filter = onlyMine && favorite ? favorite.id : null;
    const moves = useMemo(() => movesOf(data?.transactions ?? [], filter), [data, filter]);
    const range = data ? `${dateText(data.startDate, i18n.language)}–${dateText(data.endDate, i18n.language)}` : null;

    if (data && !data.supported) return null;

    // La lista completa, agrupada por fecha
    const byDate = moves.reduce<{ date: string; moves: Transaction[] }[]>((groups, move) => {
        const date = move.date ?? '';
        const group = groups[groups.length - 1];
        if (group && group.date === date) group.moves.push(move);
        else groups.push({ date, moves: [move] });
        return groups;
    }, []);

    return (
        <section aria-labelledby="pro-moves-title">
            <ModuleHeader id="pro-moves-title" title={t('pro.mas.moves.title')} aside={range} className="mb-3" />
            <div className="rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                {query.isLoading ? (
                    <div className="space-y-3">
                        <Skeleton className="h-10 w-40" />
                        <Skeleton className="h-[260px] rounded-2xl" />
                    </div>
                ) : query.isError && !data ? (
                    <div className="space-y-2">
                        <ProNote tone="warn">{t('pro.mas.moves.error')}</ProNote>
                        <ProButton onClick={() => void query.refetch()}>{t('pro.mas.retry')}</ProButton>
                    </div>
                ) : data ? (
                    <>
                        <p className="flex items-baseline gap-2">
                            <span className="font-condensed text-[40px] font-extrabold leading-none tabular-nums">
                                <CountUp value={moves.length} format={(n) => String(Math.round(n))} />
                            </span>
                            <span className="text-[13px] font-semibold text-muted">
                                {filter ? t('pro.mas.moves.ofTeam', { count: moves.length, team: favorite?.name }) : t('pro.mas.moves.ofAll', { count: moves.length })}
                            </span>
                        </p>
                        {favorite && (
                            <div role="group" aria-label={t('pro.mas.moves.filter')} className="mt-3 flex gap-2">
                                <button
                                    type="button"
                                    aria-pressed={!onlyMine}
                                    onClick={() => setOnlyMine(false)}
                                    className={`h-11 rounded-full px-5 text-sm font-extrabold ring-1 ring-inset ${!onlyMine ? 'bg-ink text-bg ring-ink' : 'text-ink/80 ring-line/20'}`}
                                >
                                    {t('pro.mas.moves.all')}
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={onlyMine}
                                    onClick={() => setOnlyMine(true)}
                                    className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-extrabold ring-1 ring-inset ${onlyMine ? 'bg-ink text-bg ring-ink' : 'text-ink/80 ring-line/20'}`}
                                >
                                    <TeamLogo team={favorite} size={20} />
                                    {t('pro.mas.moves.only', { team: favorite.abbrev })}
                                </button>
                            </div>
                        )}
                        {moves.length ? (
                            <ul key={filter ?? 'all'} className="mt-2">
                                {moves.slice(0, SHOWN).map((move, index) => (
                                    <MoveRow key={move.id} move={move} index={index} last={index === Math.min(SHOWN, moves.length) - 1} animate />
                                ))}
                            </ul>
                        ) : (
                            <p className="py-4 text-[13px] text-muted">{t('pro.mas.moves.none')}</p>
                        )}
                        {moves.length > SHOWN && (
                            <button type="button" onClick={() => setOpen(true)} className="mt-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-raised text-sm font-bold">
                                {t('pro.mas.moves.seeAll', { count: moves.length })}
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        )}
                    </>
                ) : null}
            </div>
            <BottomSheet open={open} onClose={() => setOpen(false)} title={t('pro.mas.moves.sheet', { count: moves.length })} tall>
                <div className="space-y-4 pb-2">
                    {byDate.map((group) => (
                        <div key={group.date}>
                            <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{dateText(group.date, i18n.language)}</h3>
                            <ul>
                                {group.moves.map((move, index) => (
                                    <MoveRow key={move.id} move={move} index={index} last={index === group.moves.length - 1} animate={false} />
                                ))}
                            </ul>
                        </div>
                    ))}
                    <p className="text-[12px] text-muted">{t('pro.mas.moves.source')}</p>
                </div>
            </BottomSheet>
        </section>
    );
};
