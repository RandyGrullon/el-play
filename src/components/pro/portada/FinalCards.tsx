// Tarjetas PRO de los juegos terminados. La destacada lleva la pizarra con C-H-E, el vaivén de la probabilidad de
// ganar con la jugada del juego (la de mayor WPA según MLB), G/P/SV con récord y EFE, chapas de serie y compartir.
// Las compactas: marcador con C-H-E, G y P con récord y EFE, y la minigráfica del vaivén.
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Share2, Zap } from 'lucide-react';
import type { ScheduleGame, ScheduleTeam } from '../../../types';
import { eventName, finalLabel, isNotPlayed, stateName } from '../../../lib/baseball';
import { formatTime } from '../../../lib/format';
import { usePrefetchGame } from '../../../lib/queries';
import { teamDisplayName } from '../../../lib/teams';
import { gameInfoParts, joinNames, keyPlayEffect, seriesBadges, teamFill, type PortadaDecision, type PortadaGame, type SeriesBadge } from '../../../lib/pro/portada';
import { useLeague } from '../../../store/LeagueContext';
import { useShare } from '../../../share/ShareSheet';
import { resultFromSchedule } from '../../../share/subjects';
import { TeamLogo } from '../../ui/TeamLogo';
import { ProButton, fmtPercent, shortName } from '../kit';
import { Linescore } from './Linescore';
import { ProbSpark, ProbSwing } from './ProbCharts';
import { MUTED_STRONG, MoreLink, PhotoWithLogo, toneText } from './shared';

interface FinalProps {
    game: ScheduleGame;
    summary?: PortadaGame | null;
    loading?: boolean;
    /** Zona de la liga (hora del primer lanzamiento) */
    timeZone?: string;
}

const sideOf = (game: ScheduleGame) => ({
    away: { abbrev: game.away.abbrev, color: game.away.color },
    home: { abbrev: game.home.abbrev, color: game.home.color }
});

/** Chapa de serie, doble juego o «si es necesario» */
const Badge: React.FC<{ badge: SeriesBadge; game: ScheduleGame }> = ({ badge, game }) => {
    const { t } = useTranslation();
    if (badge.kind === 'series') {
        const leader = badge.leaderId === game.away.id ? game.away : badge.leaderId === game.home.id ? game.home : null;
        const high = Math.max(badge.wins, badge.losses);
        const low = Math.min(badge.wins, badge.losses);
        return (
            <span
                className="inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-extrabold"
                style={leader ? { backgroundColor: teamFill(leader.color).bg, color: teamFill(leader.color).ink } : undefined}
            >
                {leader ? t('pro.portada.final.series', { score: `${high}-${low}`, team: leader.abbrev }) : t('pro.portada.final.seriesTied', { score: `${high}-${low}` })}
            </span>
        );
    }
    return (
        <span className="inline-flex h-[26px] shrink-0 items-center whitespace-nowrap rounded-full bg-raised px-2.5 text-xs font-extrabold">
            {badge.kind === 'double' ? t('pro.portada.final.double', { n: badge.game }) : t('pro.portada.final.ifNecessary')}
        </span>
    );
};

const FinalPill: React.FC<{ game: ScheduleGame }> = ({ game }) => {
    const { i18n } = useTranslation();
    return (
        <span className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-raised px-2.5 text-[11px] font-extrabold uppercase tracking-[1px]">
            {finalLabel(game.inningsPlayed ?? 0, game.scheduledInnings, i18n.language)}
        </span>
    );
};

/** «1-0 · EFE 1.80», «1 SV · EFE 0.00» */
const decisionLine = (decision: PortadaDecision, kind: 'W' | 'L' | 'SV', t: (key: string, options?: Record<string, unknown>) => string) => {
    const parts: string[] = [];
    if (kind === 'SV' && decision.saves !== null) parts.push(t('pro.portada.final.saves', { count: decision.saves }));
    else if (kind !== 'SV' && decision.wins !== null && decision.losses !== null) parts.push(`${decision.wins}-${decision.losses}`);
    if (decision.era) parts.push(t('pro.portada.final.era', { era: decision.era }));
    return parts.join(' · ');
};

// Chapas G/P/SV: el verde y el rojo se mezclan con la tinta para pasar 4.5:1 sobre su chapa en los dos temas
const DECISION_TONE = {
    W: { className: 'bg-[rgb(var(--pro-up)/0.16)]', color: toneText('up') },
    L: { className: 'bg-[rgb(var(--pro-down)/0.16)]', color: toneText('down') },
    SV: { className: 'bg-accent/15 text-accent-ink', color: undefined }
} as const;

/**
 * Primer lanzamiento, duración y demora (gameInfo de MLB), lo que llegue: «1.er lanzamiento 8:13 p. m. · Duración
 * 2 h 56 min · Demora 1 h 13 min». La compacta no lleva la hora.
 */
const GameInfoLine: React.FC<{ game: ScheduleGame; timeZone?: string; compact?: boolean }> = ({ game, timeZone, compact = false }) => {
    const { t, i18n } = useTranslation();
    const { leagueConfig } = useLeague();
    const info = gameInfoParts(game.gameInfo);
    if (!info) return null;
    const span = (value: { hours: number; minutes: number }) =>
        value.hours ? t('pro.portada.final.info.hoursMinutes', { hours: value.hours, minutes: value.minutes }) : t('pro.portada.final.info.minutes', { count: value.minutes });
    const parts = [
        !compact && info.firstPitch ? t('pro.portada.final.info.firstPitch', { time: formatTime(info.firstPitch, i18n.language, timeZone ?? leagueConfig.timeZone) }) : null,
        info.duration ? t('pro.portada.final.info.duration', { value: span(info.duration) }) : null,
        info.delay ? t('pro.portada.final.info.delay', { value: span(info.delay) }) : null
    ].filter((part): part is string => !!part);
    if (!parts.length) return null;
    return (
        <p className="m-0 flex flex-wrap gap-x-1.5 text-xs font-semibold text-muted">
            {parts.map((part, index) => (
                <span key={part} className="whitespace-nowrap">
                    {index > 0 && <span aria-hidden="true">· </span>}
                    {part}
                </span>
            ))}
        </p>
    );
};

const useShareResult = (game: ScheduleGame) => {
    const { t, i18n } = useTranslation();
    const share = useShare();
    const { leagueConfig } = useLeague();
    return () =>
        share({
            data: resultFromSchedule(game, t(`leagues.${leagueConfig.id}.name`), t, i18n.language),
            fileName: `el-play-${game.away.abbrev}-${game.home.abbrev}`.toLowerCase(),
            text: `${game.away.name} ${game.away.score ?? ''} - ${game.home.score ?? ''} ${game.home.name} · El Play`,
            url: `/juego/${game.gamePk}`
        });
};

/** La final destacada del día */
export const FinalCardFull: React.FC<FinalProps> = ({ game, summary, loading = false, timeZone }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const shareResult = useShareResult(game);
    const lang = i18n.language;
    const sides = sideOf(game);
    const winProb = summary?.winProb ?? null;
    const keyPlay = summary?.keyPlay ?? null;
    const decisions = summary?.decisions ?? null;
    const teamOf = (id: number | null | undefined) => (id === game.away.id ? game.away : id === game.home.id ? game.home : null);
    const awayName = teamDisplayName(game.away, lang);
    const homeName = teamDisplayName(game.home, lang);
    const winner = game.away.isWinner ? game.away : game.home.isWinner ? game.home : null;
    const loserTeam = winner === game.away ? game.home : game.away;
    const label = winner
        ? t('pro.portada.final.aria', { winner: teamDisplayName(winner, lang), winnerRuns: winner.score ?? 0, loser: teamDisplayName(loserTeam, lang), loserRuns: loserTeam.score ?? 0 })
        : t('pro.portada.final.ariaTie', { away: awayName, home: homeName, awayRuns: game.away.score ?? 0, homeRuns: game.home.score ?? 0 });

    let swingLabel = '';
    if (winProb) {
        const maxAway = Math.max(...winProb.home.map((home) => 100 - home));
        const maxHome = Math.max(...winProb.home);
        swingLabel = t('pro.portada.final.swingAria', {
            away: awayName,
            home: homeName,
            maxAway: fmtPercent(maxAway, 0, lang, true),
            maxHome: fmtPercent(maxHome, 0, lang, true),
            winner: winner ? teamDisplayName(winner, lang) : '—'
        });
    }

    let play: { title: string; headline: string; detail: React.ReactNode; color: string } | null = null;
    if (keyPlay) {
        const { effect, batting, score, helped } = keyPlayEffect(keyPlay);
        const event = eventName({ eventLabel: keyPlay.label, event: keyPlay.event }, lang) || t('pro.portada.final.play');
        const eventText = event.toLowerCase();
        const battingTeam = game[batting];
        const helpedTeam = game[helped];
        const name = keyPlay.batter?.name ?? '';
        const scored = keyPlay.scored.length
            ? t('pro.portada.final.scored', { count: keyPlay.scored.length, names: joinNames(keyPlay.scored, lang) })
            : null;
        play = {
            title: t('pro.portada.final.keyPlay', { half: t(keyPlay.top ? 'pro.portada.final.top' : 'pro.portada.final.bottom', { n: keyPlay.inning ?? '' }) }),
            headline: t(`pro.portada.final.effect.${effect}`, { name, event: eventText, score, team: battingTeam.abbrev }),
            color: helpedTeam.color,
            detail: (
                <>
                    {scored && <>{scored} · </>}
                    <span className="font-extrabold" style={{ color: toneText('up') }}>
                        +{Math.abs(keyPlay.wpa).toFixed(1)}
                        {lang.startsWith('en') ? '%' : ' %'} {helpedTeam.abbrev}
                    </span>
                    {keyPlay.li !== null && <> · {t('pro.portada.final.pressure', { li: keyPlay.li.toFixed(2) })}</>}
                </>
            )
        };
    }

    const rows = decisions
        ? ([
              ['W', decisions.winner],
              ['L', decisions.loser],
              ['SV', decisions.save]
          ] as const).filter((entry): entry is readonly ['W' | 'L' | 'SV', PortadaDecision] => !!entry[1])
        : [];
    const badges = seriesBadges(game);

    return (
        <article aria-label={label} className="flex flex-col gap-3.5 rounded-card bg-surface px-4 pb-3 pt-3.5 shadow-card">
            <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                    <FinalPill game={game} />
                    <span className="min-w-0 truncate text-xs font-semibold text-muted">{game.venue}</span>
                </span>
                {badges.length > 0 && (
                    <span className="flex shrink-0 gap-1.5">
                        {badges.map((badge, index) => (
                            <Badge key={index} badge={badge} game={game} />
                        ))}
                    </span>
                )}
            </div>
            {(game.innings?.length ?? 0) > 0 ? (
                <Linescore game={game} variant="final" label={t('pro.portada.linescore.label', { away: awayName, home: homeName })} />
            ) : (
                <CompactScore game={game} />
            )}
            <GameInfoLine game={game} timeZone={timeZone} />
            {winProb ? (
                <figure className="m-0 flex flex-col gap-1.5">
                    <figcaption className="flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.portada.final.swing')}</span>
                        <span className="text-[11px] font-bold text-muted">{t('pro.portada.final.swingSource')}</span>
                    </figcaption>
                    <ProbSwing winProb={winProb} away={{ ...sides.away, name: awayName }} home={{ ...sides.home, name: homeName }} keyAt={keyPlay?.at ?? null} markerColor={play?.color} ariaLabel={swingLabel} />
                </figure>
            ) : loading ? (
                <div className="skeleton h-[96px] rounded-2xl" aria-hidden="true" />
            ) : null}
            {play && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-raised px-3 py-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[image:var(--pro-gradient)] text-white" aria-hidden="true">
                        <Zap className="h-4 w-4" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-[1.4px]" style={{ color: MUTED_STRONG }}>
                            {play.title}
                        </span>
                        <span className="text-sm font-bold leading-[1.35]">{play.headline}</span>
                        <span className="text-xs font-semibold" style={{ color: MUTED_STRONG }}>
                            {play.detail}
                        </span>
                    </div>
                </div>
            )}
            {rows.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                    {rows.map(([kind, decision]) => {
                        const team = teamOf(decision.teamId);
                        return (
                            <div key={kind} className="flex min-w-0 flex-col items-start gap-[7px] rounded-2xl bg-raised p-2.5">
                                <div className="flex items-center gap-2">
                                    <PhotoWithLogo id={decision.id} name={decision.name} team={team} size={36} logo={15} />
                                    <span className={`inline-flex h-5 items-center rounded-full px-1.5 text-[11px] font-extrabold ${DECISION_TONE[kind].className}`} style={{ color: DECISION_TONE[kind].color }}>
                                        <span aria-hidden="true">{t(`pro.portada.final.${kind}`)}</span>
                                        <span className="sr-only">{t(`pro.portada.final.${kind}Long`)}</span>
                                    </span>
                                </div>
                                <span className="line-clamp-2 text-[13px] font-extrabold leading-tight">{decision.name}</span>
                                <span className="text-[11.5px] font-semibold" style={{ color: MUTED_STRONG }}>
                                    {decisionLine(decision, kind, t)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
            <div className="flex items-center justify-between gap-2">
                <Link to={`/juego/${game.gamePk}`} onMouseEnter={() => prefetch(game.gamePk)} onFocus={() => prefetch(game.gamePk)} aria-label={t('pro.portada.final.openAria', { away: awayName, home: homeName })}>
                    <MoreLink>{t('pro.portada.final.open')}</MoreLink>
                </Link>
                <ProButton icon={<Share2 className="h-4 w-4" aria-hidden="true" />} onClick={shareResult}>
                    {t('pro.portada.final.share')}
                </ProButton>
            </div>
        </article>
    );
};

const CompactScore: React.FC<{ game: ScheduleGame; showScore?: boolean }> = ({ game, showScore = true }) => {
    const { t, i18n } = useTranslation();
    const notPlayed = isNotPlayed(game.detailedState);
    const row = (team: ScheduleTeam) => {
        const dim = game.state === 'final' && !team.isWinner && !notPlayed;
        return (
            <div key={team.id} className="grid grid-cols-[minmax(0,1fr)_34px_26px_26px] items-center gap-1">
                <span className="flex min-w-0 items-center gap-2">
                    <TeamLogo team={team} size={28} />
                    <span className={`truncate text-[15px] font-extrabold ${dim ? 'text-muted' : 'text-ink'}`}>{teamDisplayName(team, i18n.language)}</span>
                </span>
                {showScore && !notPlayed ? (
                    <>
                        <span className={`text-right font-condensed text-2xl font-extrabold tabular-nums ${dim ? 'text-muted' : 'text-ink'}`}>{team.score ?? 0}</span>
                        <span className="text-right font-condensed text-[15px] font-semibold tabular-nums text-muted">{game.totals?.[team === game.away ? 'away' : 'home'].h ?? '—'}</span>
                        <span className="text-right font-condensed text-[15px] font-semibold tabular-nums text-muted">{game.totals?.[team === game.away ? 'away' : 'home'].e ?? '—'}</span>
                    </>
                ) : (
                    <span className="col-span-3" />
                )}
            </div>
        );
    };
    return (
        <div className="flex flex-col gap-2" aria-label={notPlayed ? stateName(game.detailedState, i18n.language) : undefined}>
            {notPlayed ? null : (
                <span className="sr-only">
                    {t('pro.portada.final.scoreAria', { away: teamDisplayName(game.away, i18n.language), awayRuns: game.away.score ?? 0, home: teamDisplayName(game.home, i18n.language), homeRuns: game.home.score ?? 0 })}
                </span>
            )}
            <div aria-hidden={notPlayed ? undefined : true} className="flex flex-col gap-2">
                {row(game.away)}
                {row(game.home)}
            </div>
        </div>
    );
};

/** Final compacta (las demás del día) y los juegos pospuestos o cancelados */
export const FinalCardCompact: React.FC<FinalProps> = ({ game, summary, timeZone }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const lang = i18n.language;
    const notPlayed = isNotPlayed(game.detailedState);
    const awayName = teamDisplayName(game.away, lang);
    const homeName = teamDisplayName(game.home, lang);
    const decisions = summary?.decisions ?? null;
    const winProb = summary?.winProb ?? null;
    const reason = game.reason ? (/rain/i.test(game.reason) ? t('pro.portada.reason.rain') : game.reason) : null;
    const decisionText = (decision: PortadaDecision | null, kind: 'W' | 'L' | 'SV') => {
        if (!decision) return null;
        const stats = [decision.wins !== null && decision.losses !== null && kind !== 'SV' ? `${decision.wins}-${decision.losses}` : kind === 'SV' && decision.saves !== null ? t('pro.portada.final.saves', { count: decision.saves }) : null, decision.era]
            .filter(Boolean)
            .join(', ');
        return (
            <span>
                {t(`pro.portada.final.${kind}`)}: <span className="text-ink">{shortName(decision.name)}{stats ? ` (${stats})` : ''}</span>
            </span>
        );
    };
    const swingAria = winProb
        ? t('pro.portada.final.sparkAria', { away: awayName, home: homeName, winner: game.away.isWinner ? awayName : game.home.isWinner ? homeName : '—' })
        : '';
    const sides = sideOf(game);
    return (
        <article
            aria-label={
                notPlayed
                    ? t('pro.portada.final.notPlayedAria', { away: awayName, home: homeName, state: stateName(game.detailedState, lang) })
                    : t('pro.portada.final.ariaTie', { away: awayName, home: homeName, awayRuns: game.away.score ?? 0, homeRuns: game.home.score ?? 0 })
            }
            className="flex flex-col gap-2 rounded-card bg-surface px-4 pb-3.5 pt-3 shadow-card"
        >
            <div className="grid grid-cols-[minmax(0,1fr)_34px_26px_26px] gap-1 text-[11px] font-extrabold text-muted">
                <span className="flex min-w-0 items-center gap-2">
                    {notPlayed ? (
                        <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-live/15 px-2.5 text-[11px] font-extrabold" style={{ color: toneText('live') }}>
                            {stateName(game.detailedState, lang)}
                            {reason ? ` · ${reason}` : ''}
                        </span>
                    ) : (
                        <span className="uppercase tracking-[1px]">{finalLabel(game.inningsPlayed ?? 0, game.scheduledInnings, lang)}</span>
                    )}
                    <span className="min-w-0 truncate font-semibold">· {game.venue}</span>
                </span>
                {!notPlayed && (
                    <>
                        <span className="text-right" aria-hidden="true">{t('pro.portada.linescore.r')}</span>
                        <span className="text-right" aria-hidden="true">{t('pro.portada.linescore.h')}</span>
                        <span className="text-right" aria-hidden="true">{t('pro.portada.linescore.e')}</span>
                    </>
                )}
            </div>
            <CompactScore game={game} />
            {!notPlayed && <GameInfoLine game={game} timeZone={timeZone} compact />}
            {!notPlayed && (decisions || winProb) && (
                <div className="flex items-center justify-between gap-2.5 border-t border-line/10 pt-2">
                    <span className="flex min-w-0 flex-col gap-0.5 text-xs font-semibold leading-[1.35] text-muted">
                        {decisionText(decisions?.winner ?? null, 'W')}
                        {decisionText(decisions?.loser ?? null, 'L')}
                        {decisionText(decisions?.save ?? null, 'SV')}
                    </span>
                    {winProb && <ProbSpark winProb={winProb} away={{ ...sides.away, name: awayName }} home={{ ...sides.home, name: homeName }} ariaLabel={swingAria} />}
                </div>
            )}
            <Link to={`/juego/${game.gamePk}`} onMouseEnter={() => prefetch(game.gamePk)} onFocus={() => prefetch(game.gamePk)} className="-mb-2.5 self-start" aria-label={t('pro.portada.final.openAria', { away: awayName, home: homeName })}>
                <MoreLink>{t('pro.portada.final.open')}</MoreLink>
            </Link>
        </article>
    );
};
