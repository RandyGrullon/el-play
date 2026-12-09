import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Trophy } from 'lucide-react';
import type { LeagueId } from '../../../types';
import type { LeagueHistory as History } from '../../../types/pro-liga';
import { seasonLabel } from '../../../lib/format';
import { useProHistory } from '../../../lib/pro/liga';
import { MOTION_MS, MOTION_STAGGER, motionStyle, useMotion } from '../../../lib/motion';
import { BottomSheet } from '../../ui/BottomSheet';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { HBarChart, ModuleHeader, ProButton, ProNote } from '../kit';

// Historia de la liga según MLB (/v2/pro/history): campeonatos por equipo desde 2006, los últimos campeones con su
// serie final y los premios de la última temporada. Lo anterior a 2006 no está en MLB y no se inventa.

const AWARDS = ['mvp', 'pitcher', 'rookie', 'manager', 'finalMvp'] as const;
const LATEST = 5;

/** Campeonatos por equipo, de más a menos */
export const titlesByTeam = (history: History) => {
    const counts = new Map<number, { team: History['champions'][number]['team']; titles: number; last: number }>();
    for (const champion of history.champions) {
        const entry = counts.get(champion.team.id) ?? { team: champion.team, titles: 0, last: champion.season };
        entry.titles += 1;
        entry.last = Math.max(entry.last, champion.season);
        counts.set(champion.team.id, entry);
    }
    return [...counts.values()].sort((a, b) => b.titles - a.titles || b.last - a.last);
};

export const LeagueHistory: React.FC<{ league: LeagueId }> = ({ league }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const query = useProHistory(league);
    const [open, setOpen] = useState(false);
    const data = query.data;
    if (data && !data.supported) return null;

    const ranking = data ? titlesByTeam(data) : [];
    const champions = data?.champions ?? [];
    const lastSeason = champions[0]?.season ?? null;
    // Temporadas sin campeón en MLB (2007 y 2008 hoy): se dicen, no se rellenan
    const first = data?.firstSeason ?? champions[champions.length - 1]?.season ?? null;
    const missing = first !== null && lastSeason !== null ? Array.from({ length: lastSeason - first + 1 }, (_, index) => first + index).filter((season) => !champions.some((item) => item.season === season)) : [];
    const note = [t('pro.mas.history.note', { year: first ?? '' }), missing.length ? t('pro.mas.history.missing', { seasons: missing.map((season) => seasonLabel(season, league)).join(', ') }) : null].filter(Boolean).join(' ');
    const awards = AWARDS.map((key) => ({ key, winner: (data?.awards[key] ?? []).find((item) => item.season === lastSeason) ?? null })).filter((item) => item.winner);
    const row = (champion: History['champions'][number], index: number, animate: boolean) => (
        <li key={champion.season} className={`flex items-center gap-3 py-2.5 ${animate && motion.animate ? 'pro-anim-enter' : ''}`} style={motionStyle(motion, MOTION_MS.flip, index, MOTION_STAGGER.list)}>
            <span className="w-[64px] shrink-0 whitespace-nowrap font-condensed text-[17px] font-extrabold tabular-nums">{seasonLabel(champion.season, league)}</span>
            <TeamLogo team={champion.team} size={28} />
            <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold">{champion.team.name}</span>
                {champion.opponent && (
                    <span className="block truncate text-[12px] text-muted">
                        {champion.wins !== null && champion.losses !== null
                            ? t('pro.mas.history.series', { wins: champion.wins, losses: champion.losses, team: champion.opponent.abbrev })
                            : t('pro.mas.history.against', { team: champion.opponent.abbrev })}
                    </span>
                )}
            </span>
        </li>
    );

    return (
        <section aria-labelledby="pro-history-title">
            <ModuleHeader id="pro-history-title" title={t('pro.mas.history.title')} aside={data?.firstSeason ? t('pro.mas.history.since', { year: data.firstSeason }) : undefined} className="mb-3" />
            <div className="space-y-4 rounded-card bg-surface p-4 shadow-card ring-1 ring-inset ring-line/[0.06]">
                {query.isLoading ? (
                    <Skeleton className="h-[240px] rounded-2xl" />
                ) : query.isError && !data ? (
                    <div className="space-y-2">
                        <ProNote tone="warn">{t('pro.mas.history.error')}</ProNote>
                        <ProButton onClick={() => void query.refetch()}>{t('pro.mas.retry')}</ProButton>
                    </div>
                ) : data && champions.length ? (
                    <>
                        <div>
                            <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.history.titles')}</h3>
                            <HBarChart
                                label={t('pro.mas.history.titlesAria', { year: data.firstSeason ?? champions[champions.length - 1].season })}
                                labelWidth={70}
                                rows={ranking.map((entry, index) => ({
                                    id: String(entry.team.id),
                                    name: entry.team.name,
                                    label: (
                                        <>
                                            <TeamLogo team={entry.team} size={20} />
                                            {entry.team.abbrev}
                                        </>
                                    ),
                                    value: entry.titles,
                                    display: String(entry.titles),
                                    color: entry.team.color,
                                    emphasis: index === 0
                                }))}
                            />
                        </div>
                        <div>
                            <h3 className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.history.latest')}</h3>
                            <ul className="divide-y divide-line/10">{champions.slice(0, LATEST).map((champion, index) => row(champion, index, true))}</ul>
                        </div>
                        {awards.length > 0 && lastSeason && (
                            <div>
                                <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.history.awards', { season: seasonLabel(lastSeason, league) })}</h3>
                                <ul className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                                    {awards.map(({ key, winner }) => (
                                        <li key={key} className="flex items-center gap-2.5 rounded-2xl bg-raised px-3 py-2.5">
                                            <Trophy className="h-4 w-4 shrink-0 text-[rgb(var(--pro-warn))]" aria-hidden="true" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{t(`pro.mas.history.award.${key}`)}</span>
                                                <span className="block truncate text-sm font-extrabold">{winner!.person.name}</span>
                                            </span>
                                            {winner!.team && <TeamLogo team={winner!.team} size={22} />}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        <button type="button" onClick={() => setOpen(true)} className="flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-raised text-sm font-bold">
                            {t('pro.mas.history.seeAll', { count: champions.length })}
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <p className="text-[12px] leading-snug text-muted">{note}</p>
                    </>
                ) : (
                    <p className="text-[13px] text-muted">{t('pro.mas.history.none')}</p>
                )}
            </div>
            <BottomSheet open={open} onClose={() => setOpen(false)} title={t('pro.mas.history.sheet')} tall>
                <ul className="divide-y divide-line/10 pb-2">{champions.map((champion, index) => row(champion, index, false))}</ul>
                <p className="pb-2 text-[12px] text-muted">{note}</p>
            </BottomSheet>
        </section>
    );
};
