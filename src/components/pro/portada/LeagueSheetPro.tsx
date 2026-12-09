// Hoja de ligas PRO: cada liga con su momento («2 en vivo · 3 hoy», «Regular hasta 16 dic», «Empieza 1 feb 2027 ·
// faltan 107 días», «Terminó el 17 mar 2026») y una chapa roja que late si tiene juegos en vivo. Solo pide datos abierta.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { formatTime } from '../../../lib/format';
import { leagueStatus, type LeagueStatus } from '../../../lib/pro/portada';
import { useLiveSlate } from '../../../lib/pro/juego';
import { useProSeasons } from '../../../lib/pro/liga';
import { useLeague } from '../../../store/LeagueContext';
import { BottomSheet } from '../../ui/BottomSheet';
import { LiveDot, readableInk } from '../kit';
import { shortDate, shortDateYear, toneText } from './shared';

const useStatusText = () => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    return (status: LeagueStatus, timeZone: string) => {
        const date = status.date ? (status.stage === 'preseason' || status.stage === 'offseason' ? shortDateYear(status.date, lang) : shortDate(status.date, lang)) : null;
        const parts: string[] = [];
        if (status.stage === 'regular' && date) parts.push(t('pro.portada.leagues.regularUntil', { date }));
        else if (status.stage === 'postseason' && date) parts.push(t('pro.portada.leagues.postUntil', { date }));
        else if (status.stage === 'break' && date) parts.push(t('pro.portada.leagues.postFrom', { date }));
        else if (status.stage === 'preseason' && date) {
            parts.push(t('pro.portada.leagues.startsOn', { date }));
            if (status.daysToStart !== null) parts.push(t('pro.portada.leagues.daysLeft', { count: status.daysToStart }));
        } else if (status.stage === 'offseason' && date) parts.push(t('pro.portada.leagues.ended', { date }));
        if (status.today > 0) parts.push(t('pro.portada.leagues.today', { count: status.today }));
        if (status.firstAt) parts.push(t('pro.portada.leagues.firstAt', { time: formatTime(status.firstAt, lang, timeZone) }));
        return parts.join(' · ');
    };
};

export const LeagueSheetPro: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
    const { t } = useTranslation();
    const { leagues, activeLeague, setActiveLeague } = useLeague();
    const seasons = useProSeasons(open);
    const slates: Record<LeagueId, ReturnType<typeof useLiveSlate>> = {
        lidom: useLiveSlate('lidom', open),
        wbc: useLiveSlate('wbc', open),
        sdc: useLiveSlate('sdc', open)
    };
    const statusText = useStatusText();
    const now = Date.now();

    return (
        <BottomSheet open={open} onClose={onClose} title={t('leagues.choose')}>
            <ul className="flex flex-col gap-2 pb-2">
                {leagues.map((league) => {
                    const season = seasons.data?.leagues.find((item) => item.league === league.id);
                    const status = leagueStatus(season, slates[league.id]?.data, now);
                    const text = statusText(status, league.timeZone);
                    const active = league.id === activeLeague;
                    return (
                        <li key={league.id}>
                            <button
                                type="button"
                                aria-current={active ? 'true' : undefined}
                                onClick={() => {
                                    setActiveLeague(league.id);
                                    onClose();
                                }}
                                className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl bg-surface p-3.5 text-left shadow-card"
                            >
                                {/* La sigla en el color de la liga con la tinta que más contrasta (oscura sobre el ámbar del WBC, como en el diseño) */}
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[11px] font-black" style={{ backgroundColor: league.color, color: readableInk(league.color) }} aria-hidden="true">
                                    {league.shortName}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-extrabold">{t(`leagues.${league.id}.name`)}</span>
                                        {status.live > 0 && (
                                            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-live/15 px-2 text-[11px] font-extrabold" style={{ color: toneText('live') }}>
                                                <LiveDot size={6} />
                                                {t('pro.portada.leagues.live', { count: status.live })}
                                            </span>
                                        )}
                                    </span>
                                    <span className="block text-sm text-muted">{text || t(`leagues.${league.id}.fullName`)}</span>
                                </span>
                                {active && <Check className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </BottomSheet>
    );
};
