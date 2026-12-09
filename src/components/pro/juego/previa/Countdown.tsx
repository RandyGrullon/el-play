import React from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellRing, Clock3, MapPin } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import { isNotPlayed, stateName } from '../../../../lib/baseball';
import { formatCountdown, formatShortDate, formatTime } from '../../../../lib/format';
import { usePreferences } from '../../../../store/preferences';
import { alertsAvailable, useAlertToggle } from '../../../../hooks/useAlertToggle';
import { GradientCard, LiveDot, MOTION_EASE, MOTION_MS, Odometer, ProButton, countdownParts, pad2, useMotion, useNow } from '../../kit';

// Antesala: cuenta regresiva que corre segundo a segundo (dígitos tipo odómetro), fase o serie, fecha, estadio y
// «Avisarme». Cuando llega la hora y MLB todavía no lo pone en vivo, la cuenta se funde con «A punto de empezar»;
// el paso al marcador en vivo lo hace ProGame cuando el juego cambia de estado.

const Digits: React.FC<{ value: number; label: string }> = ({ value, label }) => (
    <span className="flex flex-col items-center gap-1">
        <span className="flex h-14 items-center rounded-2xl bg-bg px-1.5 shadow-[inset_0_-1px_0_rgb(var(--line)/0.06)] min-[360px]:px-2">
            <Odometer value={pad2(value)} className="font-condensed text-[34px] font-extrabold leading-none min-[360px]:text-[40px]" />
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[1px] text-muted">{label}</span>
    </span>
);

const Colon: React.FC = () => (
    <span aria-hidden="true" className="font-condensed text-[32px] font-extrabold leading-[56px] text-muted">
        :
    </span>
);

export const Countdown: React.FC<{ game: GameDetail; phase: string | null }> = ({ game, phase }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const now = useNow(1000);
    const { subscribedGames } = usePreferences();
    const toggleAlert = useAlertToggle();
    const gamePk = game.gamePk ?? 0;
    const subscribed = subscribedGames.includes(gamePk);
    const notPlayed = isNotPlayed(game.detailedState);
    const start = game.date ? Date.parse(game.date) : NaN;
    const left = Number.isFinite(start) ? start - now : NaN;
    const counting = !notPlayed && Number.isFinite(left) && left > 0;
    const parts = countdownParts(counting ? left : 0);
    const time = game.date ? formatTime(game.date, i18n.language) : null;
    const fade = (visible: boolean): React.CSSProperties => ({
        opacity: visible ? 1 : 0,
        visibility: visible ? 'visible' : 'hidden',
        transition: motion.animate ? `opacity ${MOTION_MS.count}ms ${MOTION_EASE}, visibility 0s linear ${visible ? 0 : MOTION_MS.count}ms` : 'none'
    });

    return (
        <GradientCard role="region" aria-label={t('pro.previa.countdown.title')} innerClassName="p-4">
            <div className="grid">
                {/* Capa 1: la cuenta regresiva */}
                <div className="flex flex-col gap-3 [grid-area:1/1]" style={fade(counting)} aria-hidden={!counting}>
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">
                            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('pro.previa.countdown.startsIn')}
                        </span>
                        {phase && <span className="max-w-full truncate rounded-full bg-raised px-2.5 py-1 text-[11px] font-bold leading-4">{phase}</span>}
                    </div>
                    <div role="timer" aria-live="off" aria-label={counting ? t('pro.previa.countdown.aria', { time: formatCountdown(left, i18n.language) }) : undefined} className="flex items-start justify-center gap-1.5 min-[360px]:gap-2">
                        {parts.days > 0 ? (
                            <>
                                <Digits value={parts.days} label={t('pro.previa.countdown.days')} />
                                <Colon />
                                <Digits value={parts.hours} label={t('pro.previa.countdown.hours')} />
                                <Colon />
                                <Digits value={parts.minutes} label={t('pro.previa.countdown.minutes')} />
                            </>
                        ) : (
                            <>
                                <Digits value={parts.hours} label={t('pro.previa.countdown.hours')} />
                                <Colon />
                                <Digits value={parts.minutes} label={t('pro.previa.countdown.minutes')} />
                                <Colon />
                                <Digits value={parts.seconds} label={t('pro.previa.countdown.seconds')} />
                            </>
                        )}
                    </div>
                </div>
                {/* Capa 2: llegó la hora (o se pospuso): lo que dice MLB */}
                <div className="flex flex-col justify-center gap-2 [grid-area:1/1]" style={fade(!counting)} aria-hidden={counting}>
                    <span className={`flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[1.4px] ${notPlayed ? 'text-[rgb(var(--pro-warn))]' : 'text-[rgb(var(--pro-live))]'}`}>
                        {!notPlayed && <LiveDot tone="live" pulse />}
                        {notPlayed ? stateName(game.detailedState, i18n.language) : t('pro.previa.countdown.soon')}
                    </span>
                    <p className="text-[22px] font-black leading-tight tracking-[-0.5px]">
                        {notPlayed
                            ? game.reason
                                ? t('pro.previa.countdown.notPlayedReason', { reason: game.reason })
                                : t('pro.previa.countdown.notPlayed')
                            : t('pro.previa.countdown.waiting', { state: stateName(game.detailedState, i18n.language) })}
                    </p>
                </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {game.date && (
                        <span className="text-[15px] font-extrabold leading-tight tracking-[-0.3px] first-letter:uppercase">
                            {formatShortDate(game.date, i18n.language)} · {time}
                        </span>
                    )}
                    {game.venue && (
                        <span className="flex min-w-0 items-center gap-1 text-xs text-muted">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{game.venue.replace(/^Estadio\s+/i, '')}</span>
                        </span>
                    )}
                </div>
                {!notPlayed && alertsAvailable() && (
                    <ProButton
                        variant={subscribed ? 'soft' : 'solid'}
                        icon={subscribed ? <BellRing className="h-4 w-4" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => toggleAlert(gamePk)}
                        aria-pressed={subscribed}
                        aria-label={subscribed ? t('preview.notifyOff') : t('preview.notifyOn')}
                        className="shrink-0"
                    >
                        {subscribed ? t('pro.previa.countdown.notified') : t('preview.notifyShort')}
                    </ProButton>
                )}
            </div>
            {counting && time && <p className="mt-3 border-t border-line/10 pt-2.5 text-xs leading-snug text-muted">{t('pro.previa.countdown.note', { time })}</p>}
        </GradientCard>
    );
};
