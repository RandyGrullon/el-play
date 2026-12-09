import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react';
import type { LeagueId } from '../../../types';
import type { SeasonOverview } from '../../../types/pro-liga';
import { useLeague } from '../../../store/LeagueContext';
import { useSchedule } from '../../../lib/queries';
import { useProSeasons } from '../../../lib/pro/liga';
import { dayKey, localeFor, todayKey } from '../../../lib/format';
import { BottomSheet } from '../../ui/BottomSheet';
import { ModuleHeader, teamInk } from '../kit';

// Liga: selector compacto con el estado de la temporada de cada una (regular hasta…, empieza en N días, terminó…)
// y, en la elegida, cuántos juegos hay en vivo y hoy. Abre una hoja con las tres ligas.

const SHORT: Record<LeagueId, string> = { lidom: 'LIDOM', sdc: 'SDC', wbc: 'WBC' };

const dateText = (key: string | null | undefined, lang: string, withYear = false) =>
    key ? new Date(`${key}T12:00:00Z`).toLocaleDateString(localeFor(lang), { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace('.', '') : '';

/** «Regular hasta 16 dic», «Empieza 1 feb 2027 (en 107 días)», «Terminó el 17 mar 2026»; null sin fechas de MLB */
export const seasonState = (season: SeasonOverview | undefined, t: (key: string, options?: Record<string, unknown>) => string, lang: string) => {
    if (!season?.stage || !season.dates) return null;
    const { dates } = season;
    switch (season.stage) {
        case 'regular':
            return t('pro.mas.league.regular', { date: dateText(dates.regularEnd, lang) });
        case 'break':
            return t('pro.mas.league.break', { date: dateText(dates.postStart, lang) });
        case 'postseason':
            return t('pro.mas.league.post', { date: dateText(dates.postEnd ?? dates.seasonEnd, lang) });
        case 'preseason':
            return t('pro.mas.league.pre', { date: dateText(dates.seasonStart, lang, true), count: season.daysToStart ?? 0 });
        default:
            return t('pro.mas.league.off', { date: dateText(dates.seasonEnd ?? dates.postEnd, lang, true) });
    }
};

const Badge: React.FC<{ id: LeagueId; color: string; size?: number }> = ({ id, color, size = 44 }) => (
    <span className="flex shrink-0 items-center justify-center rounded-full font-extrabold" style={{ width: size, height: size, background: color, color: teamInk(color), fontSize: id === 'lidom' ? 10 : 12 }}>
        {SHORT[id]}
    </span>
);

export const LeaguePicker: React.FC = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const { leagues, activeLeague, setActiveLeague, leagueConfig } = useLeague();
    const seasons = useProSeasons();
    const schedule = useSchedule(activeLeague);
    const [open, setOpen] = useState(false);
    const today = todayKey(leagueConfig.timeZone);
    const games = schedule.data?.games ?? [];
    const live = games.filter((game) => game.state === 'live').length;
    const todayCount = games.filter((game) => dayKey(game.date, leagueConfig.timeZone) === today).length;
    const stateOf = (id: LeagueId) => seasonState(seasons.data?.leagues.find((season) => season.league === id), t, lang);
    const activeState = [stateOf(activeLeague), schedule.data ? t('pro.mas.league.games', { live, today: todayCount }) : null].filter(Boolean).join(' · ');

    return (
        <section aria-labelledby="pro-league-title">
            <ModuleHeader id="pro-league-title" title={t('pro.mas.league.title')} className="mb-3" />
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-label={t('pro.mas.league.change', { league: t(`leagues.${activeLeague}.name`), state: activeState })}
                className="flex w-full items-center gap-3 rounded-card bg-surface p-3.5 text-left shadow-card ring-1 ring-inset ring-line/[0.06]"
            >
                <Badge id={activeLeague} color={leagueConfig.color} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate">
                        <b className="text-lg font-black">{t(`leagues.${activeLeague}.name`)}</b> <span className="hidden text-sm font-semibold text-muted min-[360px]:inline">{t(`leagues.${activeLeague}.fullName`)}</span>
                    </span>
                    {activeState && <span className="block truncate text-[13px] font-semibold text-muted">{activeState}</span>}
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
            </button>
            <BottomSheet open={open} onClose={() => setOpen(false)} title={t('leagues.choose')}>
                <ul className="space-y-2 pb-2">
                    {leagues.map((league) => {
                        const active = league.id === activeLeague;
                        const state = stateOf(league.id);
                        return (
                            <li key={league.id}>
                                <button
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                        setActiveLeague(league.id);
                                        setOpen(false);
                                    }}
                                    className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left ${active ? 'bg-accent/10 ring-1 ring-inset ring-accent/40' : 'bg-surface'}`}
                                >
                                    <Badge id={league.id} color={league.color} size={40} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-extrabold">{t(`leagues.${league.id}.name`)}</span>
                                        <span className="block truncate text-[13px] text-muted">{state ?? t(`leagues.${league.id}.fullName`)}</span>
                                    </span>
                                    {active && <Check className="h-5 w-5 text-accent-ink" aria-hidden="true" />}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </BottomSheet>
        </section>
    );
};
