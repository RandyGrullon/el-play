// Fuera de temporada: en vez de «No hay juegos», una cuenta regresiva grande (días, horas y minutos) sobre el
// degradado PRO hasta el inicio que MLB publica. Si MLB todavía no tiene la fecha, se dice tal cual.
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { LeagueId } from '../../../types';
import type { SeasonOverview } from '../../../types/pro-liga';
import { seasonLabel } from '../../../lib/format';
import { zonedMidnight } from '../../../lib/pro/portada';
import { countdownParts, pad2, useNow } from '../kit';
import { dayMonth, weekdayDayMonth } from './shared';

interface OffSeasonProps {
    league: LeagueId;
    leagueName: string;
    shortName: string;
    /** Color de la liga para texto sobre blanco (inkLight: #b45309 en el WBC, 4.5:1 como en el diseño) */
    color: string;
    season?: SeasonOverview | null;
    /** El servidor no da el momento de la temporada (sin las rutas PRO): no se sabe la fecha */
    unknown?: boolean;
    timeZone: string;
}

export const OffSeason: React.FC<OffSeasonProps> = ({ league, leagueName, shortName, color, season, unknown = false, timeZone }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const dates = season?.dates ?? null;
    // Lo que viene: el inicio de la temporada o, en la pausa, la postemporada
    const target = season?.stage === 'preseason' ? dates?.seasonStart ?? null : season?.stage === 'break' ? dates?.postStart ?? null : null;
    const until = season?.stage === 'preseason' ? dates?.seasonEnd ?? null : season?.stage === 'break' ? dates?.postEnd ?? null : null;
    const now = useNow(target ? 30000 : null);
    const ms = target ? zonedMidnight(target, timeZone) - now : 0;
    const { days, hours, minutes } = countdownParts(Math.max(0, ms));
    const year = target ? target.slice(0, 4) : null;
    // «LIDOM 2027-28» o «Serie del Caribe 2027» (el año en que empieza)
    const title = season?.stage === 'preseason' ? (league === 'lidom' ? `${leagueName} ${seasonLabel(season.season, 'lidom')}` : `${leagueName} ${year ?? season.season}`) : leagueName;

    return (
        <section aria-label={target ? t('pro.portada.off.aria', { name: title }) : t('pro.portada.off.ariaNone', { name: leagueName })} className="flex flex-col gap-[18px] rounded-card bg-[image:var(--pro-gradient)] px-5 py-6 text-white">
            <div className="flex items-center gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-[15px] font-black" style={{ color }} aria-hidden="true">
                    {shortName}
                </span>
                <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1.4px]">{season?.stage === 'break' ? t('pro.portada.off.break') : t('pro.portada.off.eyebrow')}</p>
                    <h2 className="text-[26px] font-black leading-tight tracking-[-0.5px]">{season?.stage === 'break' ? t(league === 'lidom' ? 'pro.portada.off.roundRobin' : 'pro.portada.off.postseason') : title}</h2>
                </div>
            </div>
            {target ? (
                <>
                    <p className="text-[15px] font-semibold first-letter:uppercase">
                        {until ? t('pro.portada.off.fromTo', { from: weekdayDayMonth(target, lang), to: dayMonth(until, lang) }) : t('pro.portada.off.from', { from: weekdayDayMonth(target, lang) })}
                    </p>
                    <div role="timer" aria-label={t('pro.portada.off.timerAria', { days, hours, minutes })} className="grid grid-cols-3 gap-2">
                        {[
                            [String(days), t('pro.portada.off.days', { count: days })],
                            [pad2(hours), t('pro.portada.off.hours', { count: hours })],
                            [pad2(minutes), t('pro.portada.off.minutes', { count: minutes })]
                        ].map(([value, unit]) => (
                            <div key={unit} aria-hidden="true" className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-white/[0.16] px-2.5 py-3">
                                <span className="font-condensed text-[clamp(38px,13vw,52px)] font-extrabold leading-none tabular-nums">{value}</span>
                                <span className="text-[11px] font-extrabold uppercase tracking-[1px]">{unit}</span>
                            </div>
                        ))}
                    </div>
                    <p className="text-[13px] font-semibold">
                        {[season?.regularSeasonGames && season.stage === 'preseason' ? t('pro.portada.off.games', { count: season.regularSeasonGames }) : null, t('pro.portada.off.midnight', { date: dayMonth(target, lang) })]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </>
            ) : (
                <div className="flex flex-col gap-1.5 text-[15px] font-semibold">
                    {dates?.seasonEnd && season?.stage === 'offseason' && (
                        <p>{t(league === 'lidom' ? 'pro.portada.off.ended' : 'pro.portada.off.endedEdition', { season: seasonLabel(season.season, league), date: dayMonth(dates.seasonEnd, lang) })}</p>
                    )}
                    <p className="text-[13px]">{unknown ? t('pro.portada.off.noGames') : t(league === 'lidom' ? 'pro.portada.off.noDate' : 'pro.portada.off.noDateEdition')}</p>
                </div>
            )}
        </section>
    );
};
