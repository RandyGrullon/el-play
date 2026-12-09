import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellRing, CalendarDays, Star } from 'lucide-react';
import type { ProStandingRow, SeasonCalendar } from '../../../types/pro-liga';
import { formatTime, formatWeekday, dayKey, formatDayNumber, todayKey } from '../../../lib/format';
import { teamCardOf } from '../../../lib/pro/mas';
import { MOTION_EASE, motionStyle, useMotion } from '../../../lib/motion';
import { usePreferences } from '../../../store/preferences';
import { useAlertToggle } from '../../../hooks/useAlertToggle';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { ModuleHeader, ProNote, fmtSigned, teamInk, useInView } from '../kit';

// Mi equipo: carrusel con los 6 logos en el orden de la tabla para elegir el favorito y, debajo, su tarjeta en el
// color del equipo: récord, lugar, juegos detrás, diferencia, racha, casa/visita, récord esperado, últimos 10 y el
// próximo juego (con su campana).

const SPRING = 'cubic-bezier(.3,1.35,.5,1)';

interface MyTeamProps {
    /** Tabla de la regular (los 6 en el carrusel) */
    rows: ProStandingRow[] | undefined;
    /** Tabla de la fase en curso si el favorito está en ella (Round Robin, final): la tarjeta va con esos números */
    cardRows?: ProStandingRow[];
    calendar: SeasonCalendar | undefined;
    loading: boolean;
    error: boolean;
}

export const MyTeam: React.FC<MyTeamProps> = ({ rows, cardRows, calendar, loading, error }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const { favoriteTeamId, toggleFavoriteTeam, subscribedGames } = usePreferences();
    const toggleAlert = useAlertToggle();
    const strip = useRef<HTMLDivElement>(null);
    const buttons = useRef(new Map<number, HTMLButtonElement>());
    const [barsRef, barsSeen] = useInView<HTMLDivElement>();
    const ordered = [...(rows ?? [])].sort((a, b) => a.rank - b.rank);
    const card = favoriteTeamId !== null && rows ? teamCardOf(cardRows ?? rows, calendar, favoriteTeamId) : null;

    // El elegido queda al centro del carrusel
    useEffect(() => {
        if (favoriteTeamId === null) return;
        const node = buttons.current.get(favoriteTeamId);
        const box = strip.current;
        if (!node || !box || box.scrollWidth <= box.clientWidth) return;
        box.scrollTo?.({ left: node.offsetLeft - (box.clientWidth - node.offsetWidth) / 2, behavior: motion.animate ? 'smooth' : 'auto' });
    }, [favoriteTeamId, rows?.length, motion.animate]);

    const choose = (teamId: number) => {
        if (teamId !== favoriteTeamId) toggleFavoriteTeam(teamId);
    };

    const header = <ModuleHeader title={t('pro.mas.team.title')} aside={t('pro.mas.team.order')} className="mb-3" />;
    if (loading && !rows) {
        return (
            <section aria-label={t('pro.mas.team.title')}>
                {header}
                <Skeleton className="h-[72px] rounded-2xl" />
                <Skeleton className="mt-3 h-[420px] rounded-card" />
            </section>
        );
    }
    if (error && !rows) {
        return (
            <section aria-label={t('pro.mas.team.title')}>
                {header}
                <ProNote tone="warn">{t('pro.mas.team.error')}</ProNote>
            </section>
        );
    }
    if (!ordered.length) return null;

    const team = card?.team;
    const ink = team ? teamInk(team.color) : undefined;
    const light = ink === '#14151a';
    const last = card?.form[0];
    const opponent = (id: number) => calendar?.teams[String(id)];
    const next = card?.next;
    const nextOpponent = next ? opponent(next.away.id === card!.team.id ? next.home.id : next.away.id) : undefined;
    const nextHome = next ? next.home.id === card!.team.id : false;
    const nextDay = next ? dayKey(next.date) : null;
    const subscribed = next ? subscribedGames.includes(next.gamePk) : false;
    const record = (value: { wins: number; losses: number } | null | undefined) => (value ? `${value.wins}-${value.losses}` : '—');
    const games = card ? card.wins + card.losses : 0;

    return (
        <section aria-labelledby="pro-team-title">
            <ModuleHeader id="pro-team-title" title={t('pro.mas.team.title')} aside={t('pro.mas.team.order')} className="mb-3" />
            <div ref={strip} role="group" aria-label={t('pro.mas.team.pick')} className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-3 pt-1 scrollbar-none">
                {ordered.map((row) => {
                    const selected = row.team.id === favoriteTeamId;
                    return (
                        <button
                            key={row.team.id}
                            ref={(node) => {
                                if (node) buttons.current.set(row.team.id, node);
                                else buttons.current.delete(row.team.id);
                            }}
                            type="button"
                            aria-pressed={selected}
                            aria-label={selected ? t('pro.mas.team.yours', { team: row.team.name }) : row.team.name}
                            onClick={() => choose(row.team.id)}
                            className="relative flex h-[66px] w-[52px] shrink-0 snap-center flex-col items-center justify-start"
                        >
                            <span
                                className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-surface ring-2"
                                style={{
                                    transform: `scale(${selected ? 1.12 : 0.9})`,
                                    opacity: selected || favoriteTeamId === null ? 1 : 0.6,
                                    boxShadow: selected ? '0 6px 20px rgb(0 0 0 / 0.3)' : 'none',
                                    ['--tw-ring-color' as string]: selected ? row.team.color : 'rgb(var(--line) / 0.12)',
                                    transition: motion.animate ? `transform 380ms ${SPRING}, opacity 200ms ${MOTION_EASE}` : 'none'
                                }}
                            >
                                <TeamLogo team={row.team} size={36} />
                            </span>
                            <span
                                aria-hidden="true"
                                className="mt-1.5 h-1 rounded-full"
                                style={{ width: selected ? 22 : 0, background: row.team.color, transition: motion.animate ? `width 300ms ${MOTION_EASE}` : 'none' }}
                            />
                        </button>
                    );
                })}
            </div>

            {!card || !team ? (
                <div className="rounded-card bg-surface p-5 text-center shadow-card ring-1 ring-inset ring-line/[0.06]">
                    <Star className="mx-auto mb-2 h-6 w-6 text-muted" aria-hidden="true" />
                    <p className="font-bold">{t('pro.mas.team.none')}</p>
                    <p className="text-sm text-muted">{t('pro.mas.team.noneHint')}</p>
                </div>
            ) : (
                <article
                    aria-label={t('pro.mas.team.aria', { team: team.name, record: `${card.wins}-${card.losses}`, rank: card.rank })}
                    className="overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]"
                >
                    <div
                        className="px-4 pb-4 pt-4"
                        style={{
                            color: ink,
                            background: light
                                ? `linear-gradient(160deg, rgb(255 255 255 / 0.22) 0%, rgb(255 255 255 / 0) 55%), ${team.color}`
                                : `linear-gradient(160deg, rgb(0 0 0 / 0.08) 0%, rgb(0 0 0 / 0.34) 100%), ${team.color}`
                        }}
                    >
                        <div className="flex items-center gap-3">
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white p-1.5 shadow-card">
                                <TeamLogo team={team} size={42} />
                            </span>
                            <h3 className="min-w-0 flex-1 text-[22px] font-black leading-tight tracking-[-0.3px]">{team.name}</h3>
                            <button
                                type="button"
                                onClick={() => toggleFavoriteTeam(team.id)}
                                aria-label={t('pro.mas.team.unfavorite', { team: team.name })}
                                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-extrabold"
                                style={{ background: light ? 'rgb(20 21 26 / 0.12)' : 'rgb(11 12 16 / 0.3)' }}
                            >
                                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                                {t('pro.mas.team.favorite')}
                            </button>
                        </div>
                        <div className="mt-2 flex items-end justify-between gap-3">
                            <span className="font-condensed text-[76px] font-extrabold leading-[0.85] tabular-nums">
                                {card.wins}-{card.losses}
                            </span>
                            <span className="flex flex-col items-end gap-1.5 pb-1">
                                <span className="rounded-full px-3 py-1 text-[13px] font-extrabold" style={{ background: light ? 'rgb(20 21 26 / 0.12)' : 'rgb(11 12 16 / 0.3)' }}>
                                    PCT {card.pct}
                                </span>
                                {card.runsScored !== null && card.runsAllowed !== null && (
                                    <span className="rounded-full px-3 py-1 text-[13px] font-extrabold" style={{ background: light ? 'rgb(20 21 26 / 0.12)' : 'rgb(11 12 16 / 0.3)' }}>
                                        {t('pro.mas.team.runs', { scored: card.runsScored, allowed: card.runsAllowed })}
                                    </span>
                                )}
                            </span>
                        </div>
                    </div>

                    <div className="space-y-4 p-4">
                        <div className="grid grid-cols-4 gap-2">
                            {[
                                { label: t('pro.mas.team.rank'), value: t('pro.mas.team.rankValue', { n: card.rank }), tone: '' },
                                { label: t('pro.mas.team.gb'), value: card.gamesBack === '-' ? '—' : card.gamesBack, tone: '' },
                                {
                                    label: t('pro.mas.team.diff'),
                                    value: card.runDiff === null ? '—' : fmtSigned(card.runDiff),
                                    tone: card.runDiff === null || card.runDiff === 0 ? '' : card.runDiff > 0 ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]'
                                },
                                {
                                    label: t('pro.mas.team.streak'),
                                    value: card.streak ? `${card.streak.won ? t('pro.kit.form.win') : t('pro.kit.form.loss')}${card.streak.n}` : '—',
                                    tone: card.streak ? (card.streak.won ? 'text-[rgb(var(--pro-up))]' : 'text-[rgb(var(--pro-down))]') : ''
                                }
                            ].map((tile) => (
                                <div key={tile.label} className="min-w-0 rounded-2xl bg-raised px-2 py-2.5 min-[360px]:px-3">
                                    <div className={`font-condensed text-[26px] font-extrabold leading-none tabular-nums ${tile.tone}`}>{tile.value}</div>
                                    <div className="mt-1 truncate text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted">{tile.label}</div>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { key: 'home', value: record(card.home), accent: false },
                                { key: 'away', value: record(card.away), accent: false },
                                { key: 'expected', value: record(card.expected), accent: true }
                            ].map((split) => (
                                <div
                                    key={split.key}
                                    className={`flex min-w-0 flex-col items-start gap-0.5 rounded-2xl px-3 py-2 min-[360px]:flex-row min-[360px]:items-center min-[360px]:justify-between min-[360px]:gap-1 min-[360px]:rounded-full ${
                                        split.accent ? 'bg-accent/[0.12] ring-1 ring-inset ring-accent/40' : 'bg-raised'
                                    }`}
                                >
                                    <span className={`truncate text-[11px] font-extrabold uppercase tracking-[0.4px] ${split.accent ? 'text-accent-ink' : 'text-muted'}`}>{t(`pro.mas.team.split.${split.key}`)}</span>
                                    <span className="font-condensed text-lg font-extrabold tabular-nums">{split.value}</span>
                                </div>
                            ))}
                        </div>
                        {card.expected && card.runsScored !== null && card.runsAllowed !== null && (
                            <p className="text-[13px] leading-snug text-muted">{t('pro.mas.team.expectedNote', { scored: card.runsScored, allowed: card.runsAllowed })}</p>
                        )}

                        <div>
                            <div className="mb-2 flex items-baseline justify-between gap-2">
                                <h4 className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.mas.team.last10')}</h4>
                                {last && (
                                    <span className="min-w-0 truncate text-[12px] text-muted">
                                        {t('pro.mas.team.lastGame', {
                                            result: last.isWin ? t('pro.kit.form.win') : t('pro.kit.form.loss'),
                                            score: `${last.runs}-${last.runsAllowed}`,
                                            where: last.isHome ? t('pro.mas.team.vs') : t('pro.mas.team.at'),
                                            team: opponent(last.opponentId)?.abbrev ?? '',
                                            count: card.form.length
                                        })}
                                    </span>
                                )}
                            </div>
                            <div
                                ref={barsRef}
                                role="img"
                                aria-label={t('pro.kit.form.aria', { count: 10, wins: card.form.filter((game) => game.isWin).length, losses: card.form.filter((game) => !game.isWin).length })}
                                className="flex h-8 items-end gap-1"
                            >
                                {Array.from({ length: 10 }, (_, index) => {
                                    // El más reciente a la izquierda; lo que falta por jugar, en gris
                                    const game = card.form[index];
                                    if (!game) return <span key={index} className="h-1.5 flex-1 rounded-sm bg-line/15" />;
                                    return (
                                        <span
                                            key={index}
                                            className={`flex h-7 flex-1 items-center justify-center rounded-md text-[11px] font-extrabold text-white ${motion.animate && barsSeen ? 'pro-anim-grow-y' : ''}`}
                                            style={{ background: game.isWin ? '#16a34a' : '#dc2626', opacity: motion.animate && !barsSeen ? 0 : 1, ...motionStyle(motion, 500, index, 40) }}
                                        >
                                            {game.isWin ? t('pro.kit.form.win') : t('pro.kit.form.loss')}
                                        </span>
                                    );
                                })}
                            </div>
                            {games === 0 && <p className="mt-2 text-[13px] text-muted">{t('pro.mas.team.noGames')}</p>}
                        </div>

                        {next && nextOpponent && nextDay && (
                            <div className="flex items-center gap-3 rounded-2xl bg-raised p-3">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-muted">
                                    <CalendarDays className="h-5 w-5" aria-hidden="true" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">
                                        {t('pro.mas.team.next')} · {nextDay === todayKey() ? t('pro.mas.alerts.today') : `${formatWeekday(nextDay, lang)} ${formatDayNumber(nextDay)}`}
                                    </p>
                                    <p className="text-base font-extrabold leading-snug">
                                        {nextHome ? t('pro.mas.team.vs') : t('pro.mas.team.at')} {nextOpponent.abbrev} · <span className="whitespace-nowrap">{formatTime(next.date, lang)}</span>
                                    </p>
                                    <p className="truncate text-[13px] text-muted">
                                        {nextHome ? t('pro.mas.team.atHome') : t('pro.mas.team.away')} · {next.venue}
                                    </p>
                                </div>
                                {next.state === 'preview' && (
                                    <button
                                        type="button"
                                        aria-pressed={subscribed}
                                        aria-label={subscribed ? t('pro.mas.alerts.remove') : t('pro.mas.alerts.add')}
                                        onClick={() => void toggleAlert(next.gamePk)}
                                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${subscribed ? 'bg-[rgb(var(--pro-warn)/0.18)] text-[rgb(var(--pro-warn))]' : 'bg-surface text-muted'}`}
                                    >
                                        {subscribed ? <BellRing className="h-5 w-5" aria-hidden="true" /> : <Bell className="h-5 w-5" aria-hidden="true" />}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </article>
            )}
        </section>
    );
};
