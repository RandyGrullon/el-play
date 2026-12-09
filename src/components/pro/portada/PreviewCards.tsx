// Tarjetas PRO de los juegos por empezar: la «cara a cara» (la primera del día: récord, posición, racha, últimos 10,
// gira y casa, carreras por juego, pitagórico, último juego, abridores, serie particular y cuenta regresiva) y la
// compacta (récord, diferencia y racha de los dos). Datos: posiciones PRO y calendario de la temporada.
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, BellRing } from 'lucide-react';
import type { ScheduleGame, ScheduleTeam, StandingRow } from '../../../types';
import type { SeasonCalendar } from '../../../types/pro-liga';
import { formatTime } from '../../../lib/format';
import { isNotPlayed, stateName } from '../../../lib/baseball';
import { pythagorean } from '../../../lib/advanced';
import { useGame, usePrefetchGame } from '../../../lib/queries';
import { teamDisplayName } from '../../../lib/teams';
import { headToHead, lastGames, runDiffOf, shiftDay, teamFill } from '../../../lib/pro/portada';
import { usePreferences } from '../../../store/preferences';
import { alertsAvailable, useAlertToggle } from '../../../hooks/useAlertToggle';
import { TeamLogo } from '../../ui/TeamLogo';
import { GrowBar, ProNote, countdownParts, fmtAvg, pad2, useNow } from '../kit';
import { MoreLink, StreakChip, diffTone, ordinal, signed, teamShort, toneText } from './shared';

export type RowsById = Map<number, StandingRow & { pro?: { runDiff: number | null } }>;

interface PreviewProps {
    game: ScheduleGame;
    rows: RowsById;
    calendar?: SeasonCalendar;
    today: string;
    timeZone: string;
    /** «2026-27» */
    season: string;
}

/** Botón «Avisarme»: completo (con texto) o solo campana de 44 px */
export const AlertButton: React.FC<{ game: ScheduleGame; compact?: boolean }> = ({ game, compact = false }) => {
    const { t, i18n } = useTranslation();
    const { subscribedGames } = usePreferences();
    const toggle = useAlertToggle();
    if (!alertsAvailable() || isNotPlayed(game.detailedState)) return null;
    const on = subscribedGames.includes(game.gamePk);
    const Icon = on ? BellRing : Bell;
    const label = t('pro.portada.preview.alertFor', { away: teamDisplayName(game.away, i18n.language), home: teamDisplayName(game.home, i18n.language) });
    if (compact) {
        return (
            <button
                type="button"
                onClick={() => toggle(game.gamePk)}
                aria-pressed={on}
                aria-label={label}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${on ? 'bg-[rgb(var(--pro-up)/0.18)]' : 'bg-raised text-ink'}`}
                style={on ? { color: toneText('up') } : undefined}
            >
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
        );
    }
    return (
        <button
            type="button"
            onClick={() => toggle(game.gamePk)}
            aria-pressed={on}
            aria-label={on ? undefined : label}
            className={`inline-flex h-11 shrink-0 items-center gap-[7px] rounded-full px-4 text-sm font-extrabold transition-colors ${on ? 'bg-[rgb(var(--pro-up)/0.18)]' : 'bg-ink text-bg'}`}
            style={on ? { color: toneText('up') } : undefined}
        >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            {on ? t('pro.portada.preview.alertOn') : t('pro.portada.preview.alert')}
        </button>
    );
};

const TimePill: React.FC<{ game: ScheduleGame; timeZone: string }> = ({ game, timeZone }) => {
    const { t, i18n } = useTranslation();
    const notPlayed = isNotPlayed(game.detailedState);
    return (
        <span
            className={`inline-flex h-[30px] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-extrabold ${notPlayed ? 'bg-live/15' : 'bg-raised'}`}
            style={notPlayed ? { color: toneText('live') } : undefined}
        >
            {notPlayed ? stateName(game.detailedState, i18n.language) : game.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(game.date, i18n.language, timeZone)}
        </span>
    );
};

// Cuenta regresiva por segundo hasta la hora del juego (H:MM:SS; con días, «2 d 4 h»)
const Countdown: React.FC<{ date: string }> = ({ date }) => {
    const { t } = useTranslation();
    const now = useNow(1000);
    const ms = Date.parse(date) - now;
    if (!Number.isFinite(ms)) return null;
    if (ms <= 0) {
        return <span className="text-sm font-extrabold text-[rgb(var(--pro-live))]">{t('pro.portada.preview.aboutToStart')}</span>;
    }
    const { days, hours, minutes, seconds } = countdownParts(ms);
    const text = days > 0 ? t('pro.portada.preview.daysHours', { days, hours }) : `${hours}:${pad2(minutes)}:${pad2(seconds)}`;
    return (
        <span role="timer" aria-label={t('pro.portada.preview.startsInAria', { hours: hours + days * 24, minutes })} className="font-condensed text-4xl font-extrabold leading-none tabular-nums">
            <span aria-hidden="true">{text}</span>
        </span>
    );
};

interface MirrorProps {
    label: React.ReactNode;
    left: React.ReactNode;
    right: React.ReactNode;
    bars?: { left: number; right: number; leftColor: string; rightColor: string };
    index: number;
}

// Fila en espejo: valor del visitante, qué se compara, valor del local; las barras crecen desde el centro
const Mirror: React.FC<MirrorProps> = ({ label, left, right, bars, index }) => (
    <div className="grid min-h-9 grid-cols-[minmax(0,1fr)_minmax(76px,96px)_minmax(0,1fr)] items-center gap-2 border-b border-line/10 py-1">
        <div className="flex min-w-0 items-center gap-2">
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1 font-condensed text-[17px] font-bold tabular-nums">{left}</span>
            {bars && <GrowBar value={bars.left} color={bars.leftColor} origin="right" index={index} className="h-1.5 min-w-0 flex-1" />}
        </div>
        <span className="text-center text-[10.5px] font-extrabold uppercase leading-tight tracking-[0.5px] text-muted">{label}</span>
        <div className="flex min-w-0 flex-row-reverse items-center gap-2">
            <span className="flex min-w-0 flex-wrap items-baseline justify-end gap-x-1 text-right font-condensed text-[17px] font-bold tabular-nums">{right}</span>
            {bars && <GrowBar value={bars.right} color={bars.rightColor} origin="left" index={index} className="h-1.5 min-w-0 flex-1" />}
        </div>
    </div>
);

const Small: React.FC<{ children: React.ReactNode }> = ({ children }) => <span className="font-sans text-xs font-semibold text-muted">{children}</span>;

const record = (row: StandingRow | undefined, team: ScheduleTeam) => (row ? `${row.wins}-${row.losses}` : team.record ? `${team.record.wins}-${team.record.losses}` : '—');

/** Tarjeta cara a cara del primer juego por empezar */
export const PreviewCardFull: React.FC<PreviewProps> = ({ game, rows, calendar, today, timeZone, season }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const lang = i18n.language;
    const away = rows.get(game.away.id);
    const home = rows.get(game.home.id);
    const name = (team: ScheduleTeam) => teamShort(team, game.league, lang);
    const perGame = (value: number | null | undefined, row?: StandingRow) => (row && typeof value === 'number' && row.gamesPlayed > 0 ? value / row.gamesPlayed : null);
    const rsA = perGame(away?.runsScored, away);
    const rsH = perGame(home?.runsScored, home);
    const raA = perGame(away?.runsAllowed, away);
    const raH = perGame(home?.runsAllowed, home);
    const pyA = away ? pythagorean(away.runsScored, away.runsAllowed, away.gamesPlayed) : null;
    const pyH = home ? pythagorean(home.runsScored, home.runsAllowed, home.gamesPlayed) : null;
    const lastA = lastGames(calendar, game.away.id, 1)[0];
    const lastH = lastGames(calendar, game.home.id, 1)[0];
    const abbrevOf = (id: number) => calendar?.teams[id]?.abbrev ?? '';
    const lastText = (form: typeof lastA) =>
        form ? (
            <>
                {`${form.isWin ? t('pro.portada.streak.win') : t('pro.portada.streak.loss')} ${form.runs}-${form.runsAllowed}`}
                <Small>{t(form.isHome ? 'pro.portada.vs' : 'pro.portada.at', { team: abbrevOf(form.opponentId) })}</Small>
            </>
        ) : (
            '—'
        );
    const yesterday = shiftDay(today, -1);
    const lastLabel = lastA?.day === yesterday && lastH?.day === yesterday ? t('pro.portada.preview.yesterday') : t('pro.portada.preview.lastGame');
    const h2h = calendar ? headToHead(calendar, game.away.id, game.home.id) : null;
    const max = (a: number | null, b: number | null) => Math.max(a ?? 0, b ?? 0) || 1;
    const colors = { leftColor: game.away.color, rightColor: game.home.color };
    const candidates: (Omit<MirrorProps, 'index'> | null)[] = [
        { label: t('pro.portada.preview.record'), left: record(away, game.away), right: record(home, game.home) },
        away && home ? { label: t('pro.portada.preview.position'), left: ordinal(away.rank, lang), right: ordinal(home.rank, lang) } : null,
        away?.streak || home?.streak ? { label: t('pro.portada.preview.streak'), left: <StreakChip code={away?.streak} />, right: <StreakChip code={home?.streak} /> } : null,
        away?.lastTen || home?.lastTen
            ? { label: t('pro.portada.preview.lastTen'), left: away?.lastTen ? `${away.lastTen.wins}-${away.lastTen.losses}` : '—', right: home?.lastTen ? `${home.lastTen.wins}-${home.lastTen.losses}` : '—' }
            : null,
        away?.away || home?.home
            ? {
                  label: t('pro.portada.preview.awayHome'),
                  left: away?.away ? (
                      <>
                          {`${away.away.wins}-${away.away.losses}`}
                          <Small>{t('pro.portada.preview.road')}</Small>
                      </>
                  ) : (
                      '—'
                  ),
                  right: home?.home ? (
                      <>
                          <Small>{t('pro.portada.preview.home')}</Small>
                          {`${home.home.wins}-${home.home.losses}`}
                      </>
                  ) : (
                      '—'
                  )
              }
            : null,
        rsA !== null && rsH !== null ? { label: t('pro.portada.preview.runsFor'), left: rsA.toFixed(1), right: rsH.toFixed(1), bars: { left: rsA / max(rsA, rsH), right: rsH / max(rsA, rsH), ...colors } } : null,
        raA !== null && raH !== null ? { label: t('pro.portada.preview.runsAgainst'), left: raA.toFixed(1), right: raH.toFixed(1), bars: { left: raA / max(raA, raH), right: raH / max(raA, raH), ...colors } } : null,
        pyA && pyH
            ? {
                  label: t('pro.portada.preview.pythagorean'),
                  left: (
                      <>
                          {fmtAvg(pyA.pct)}
                          <Small>{`${pyA.wins}-${pyA.losses}`}</Small>
                      </>
                  ),
                  right: (
                      <>
                          <Small>{`${pyH.wins}-${pyH.losses}`}</Small>
                          {fmtAvg(pyH.pct)}
                      </>
                  ),
                  bars: { left: pyA.pct, right: pyH.pct, ...colors }
              }
            : null,
        lastA || lastH ? { label: lastLabel, left: lastText(lastA), right: lastText(lastH) } : null
    ];
    const mirrors = candidates.filter((row): row is Omit<MirrorProps, 'index'> => !!row);
    // Abridores: MLB los publica en el Clásico y la Serie del Caribe (en LIDOM, 0 de 374); con G-P y EFE del detalle del juego
    const probable = game.away.probable || game.home.probable;
    const detail = useGame(probable ? String(game.gamePk) : undefined);
    const starter = (side: 'away' | 'home') => {
        const person = detail.data?.probables[side] ?? null;
        const name = person?.name ?? game[side].probable?.name;
        if (!name) return t('pro.portada.preview.tbdShort');
        const stats = [person && person.wins !== null && person.losses !== null ? `${person.wins}-${person.losses}` : null, person?.era ? t('pro.portada.final.era', { era: person.era }) : null].filter(Boolean).join(', ');
        return stats ? `${name} (${stats})` : name;
    };
    const venue = game.venue;
    const label = t('pro.portada.preview.aria', {
        away: teamDisplayName(game.away, lang),
        home: teamDisplayName(game.home, lang),
        time: game.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(game.date, lang, timeZone),
        venue
    });

    return (
        <article aria-label={label} className="overflow-hidden rounded-card bg-surface shadow-card">
            <div className="flex items-center justify-between gap-2.5 px-4 pb-2.5 pt-3.5">
                <div className="flex min-w-0 items-center gap-2">
                    <TimePill game={game} timeZone={timeZone} />
                    <span className="min-w-0 truncate text-xs font-semibold text-muted">{venue}</span>
                </div>
                <AlertButton game={game} />
            </div>
            {!game.startTimeTBD && !isNotPlayed(game.detailedState) && (
                <div className="flex items-baseline gap-2.5 px-4 pb-3.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.preview.startsIn')}</span>
                    <Countdown date={game.date} />
                </div>
            )}
            <div className="grid grid-cols-2">
                {(['away', 'home'] as const).map((side) => {
                    const team = game[side];
                    const fill = teamFill(team.color);
                    return (
                        <div key={side} className={`flex min-w-0 items-center gap-2 px-3 py-3 min-[360px]:gap-2.5 min-[360px]:px-4 ${side === 'home' ? 'flex-row-reverse text-right' : ''}`} style={{ backgroundColor: fill.bg, color: fill.ink }}>
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_0_0_2px_rgba(255,255,255,0.9)] min-[360px]:h-11 min-[360px]:w-11">
                                <TeamLogo team={team} size={36} className="!h-[82%] !w-[82%]" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-[11px] font-extrabold uppercase tracking-[0.6px] min-[360px]:text-[13px]">{side === 'away' ? t('pro.portada.preview.visitor') : t('pro.portada.preview.local')}</p>
                                <p className="truncate text-base font-black tracking-[-0.3px] min-[360px]:text-[19px]">{name(team)}</p>
                            </div>
                        </div>
                    );
                })}
            </div>
            {mirrors.length > 0 && (
                <div className="px-4 pt-1">
                    {mirrors.map((mirror, index) => (
                        <Mirror key={index} index={index} {...mirror} />
                    ))}
                </div>
            )}
            <div className="flex flex-col gap-3 px-4 pb-1.5 pt-3">
                {probable ? (
                    <ProNote tone="neutral" title={t('pro.portada.preview.probables')}>
                        {`${starter('away')} vs ${starter('home')}`}
                    </ProNote>
                ) : (
                    <ProNote tone="neutral" title={t('pro.portada.preview.noProbables')}>
                        {game.league === 'lidom' ? t('pro.portada.preview.noProbablesLidom') : t('pro.portada.preview.noProbablesYet')}
                    </ProNote>
                )}
                {h2h && (
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.preview.h2h', { season })}</span>
                        <span className="whitespace-nowrap text-[13px] font-bold">
                            {h2h.played === 0
                                ? t('pro.portada.preview.h2hFirst')
                                : h2h.aWins === h2h.bWins
                                  ? t('pro.portada.preview.h2hTied')
                                  : h2h.aWins > h2h.bWins
                                    ? game.away.abbrev
                                    : game.home.abbrev}{' '}
                            · <span className="font-condensed text-base tabular-nums">{h2h.aWins > h2h.bWins ? `${h2h.aWins}-${h2h.bWins}` : `${h2h.bWins}-${h2h.aWins}`}</span>
                        </span>
                    </div>
                )}
                <Link to={`/juego/${game.gamePk}`} onMouseEnter={() => prefetch(game.gamePk)} onFocus={() => prefetch(game.gamePk)} className="self-start" aria-label={t('pro.portada.preview.openAria', { away: teamDisplayName(game.away, lang), home: teamDisplayName(game.home, lang) })}>
                    <MoreLink>{t('pro.portada.preview.open')}</MoreLink>
                </Link>
            </div>
        </article>
    );
};

/** Tarjeta compacta de un juego por empezar: récord, diferencia de carreras y racha de cada uno */
export const PreviewCardCompact: React.FC<Omit<PreviewProps, 'calendar' | 'today' | 'season'>> = ({ game, rows, timeZone }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const lang = i18n.language;
    const label = t('pro.portada.preview.aria', {
        away: teamDisplayName(game.away, lang),
        home: teamDisplayName(game.home, lang),
        time: game.startTimeTBD ? t('pro.portada.preview.tbd') : formatTime(game.date, lang, timeZone),
        venue: game.venue
    });
    const summary = (team: ScheduleTeam) => {
        const row = rows.get(team.id);
        const diff = row ? runDiffOf(row) : null;
        return [teamDisplayName(team, lang), record(row, team), diff === null ? null : t('pro.portada.preview.diffAria', { diff: signed(diff) })].filter(Boolean).join(', ');
    };
    const line = (team: ScheduleTeam) => {
        const row = rows.get(team.id);
        const diff = row ? runDiffOf(row) : null;
        return (
            <div key={team.id} className="grid min-h-[34px] grid-cols-[minmax(0,1fr)_40px_40px_44px] items-center gap-1">
                <span className="flex min-w-0 items-center gap-2">
                    <TeamLogo team={team} size={28} />
                    <span className="truncate text-[15px] font-extrabold">{teamDisplayName(team, lang)}</span>
                </span>
                <span className="text-right font-condensed text-[17px] font-bold tabular-nums">{record(row, team)}</span>
                <span className={`text-right font-condensed text-[17px] font-bold tabular-nums ${diffTone(diff)}`}>{diff === null ? '—' : signed(diff)}</span>
                <span className="flex justify-end">{row?.streak ? <StreakChip code={row.streak} /> : <span className="text-muted">—</span>}</span>
            </div>
        );
    };
    return (
        <article aria-label={label} className="overflow-hidden rounded-card bg-surface shadow-card">
            <div className="flex items-center justify-between gap-2.5 px-4 pb-1 pt-3">
                <div className="flex min-w-0 items-center gap-2">
                    <TimePill game={game} timeZone={timeZone} />
                    <span className="min-w-0 truncate text-xs font-semibold text-muted">{game.venue}</span>
                </div>
                <AlertButton game={game} compact />
            </div>
            <Link to={`/juego/${game.gamePk}`} onMouseEnter={() => prefetch(game.gamePk)} onFocus={() => prefetch(game.gamePk)} className="block px-4 pb-3.5" aria-label={t('pro.portada.preview.openAria', { away: summary(game.away), home: summary(game.home) })}>
                <div className="grid grid-cols-[minmax(0,1fr)_40px_40px_44px] gap-1 pb-1 text-[11px] font-extrabold uppercase tracking-[0.5px] text-muted" aria-hidden="true">
                    <span>{t('pro.portada.preview.upcoming')}</span>
                    <span className="text-right">{t('pro.portada.preview.recShort')}</span>
                    <span className="text-right">{t('pro.portada.preview.diffShort')}</span>
                    <span className="text-right">{t('pro.portada.preview.streakShort')}</span>
                </div>
                {line(game.away)}
                {line(game.home)}
            </Link>
        </article>
    );
};
