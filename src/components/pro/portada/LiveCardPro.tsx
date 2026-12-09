// Tarjeta PRO de un juego en vivo: las dos mitades de color con el marcador grande (odómetro, destello y «+1» al
// anotar), la situación (entrada, bases, outs, conteo), chapas que aplican (momento clave, no-hit, demora),
// la probabilidad de ganar de MLB, la mini pizarra, el duelo con la línea de hoy y quiénes siguen.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CloudRain, ShieldCheck, Zap } from 'lucide-react';
import type { ScheduleGame, ScheduleTeam } from '../../../types';
import { inningName, stateName } from '../../../lib/baseball';
import { usePrefetchGame } from '../../../lib/queries';
import { teamDisplayName } from '../../../lib/teams';
import { teamFill, type PortadaGame } from '../../../lib/pro/portada';
import { FieldButton } from '../../field/FieldView';
import { Gauge, MOTION_MS, Odometer, PlusOne, motionStyle, shortName, useMotion } from '../kit';
import { Linescore } from './Linescore';
import { ProbBar, ProbStrip } from './ProbCharts';
import { MUTED_STRONG, MoreLink, PhotoWithLogo, toneText, useLineText } from './shared';

interface LiveCardProps {
    game: ScheduleGame;
    summary?: PortadaGame | null;
    /** El resumen PRO todavía no llega (primera lectura) */
    loading?: boolean;
}

// Mitad de un equipo: nombre y carreras; al anotar el dígito rueda, la mitad destella y salta «+1». El destello y el
// «+1» salen solo cuando el marcador pasa del más alto que ya se vio: una misma carrera nunca se celebra dos veces.
const Half: React.FC<{ team: ScheduleTeam; align: 'start' | 'end' }> = ({ team, align }) => {
    const { i18n } = useTranslation();
    const motion = useMotion();
    const score = team.score ?? 0;
    const best = useRef(score);
    const [jump, setJump] = useState({ count: 0, runs: 0 });
    useEffect(() => {
        if (score <= best.current) return;
        const runs = score - best.current;
        best.current = score;
        setJump((current) => ({ count: current.count + 1, runs }));
    }, [score]);
    const { bg, ink } = teamFill(team.color);
    return (
        <div className={`relative flex min-w-0 flex-col gap-1 overflow-hidden px-4 pb-3 pt-3.5 ${align === 'end' ? 'items-end text-right' : ''}`} style={{ backgroundColor: bg, color: ink }}>
            {jump.count > 0 && motion.animate && <span key={jump.count} aria-hidden="true" className="pro-anim-flash pointer-events-none absolute inset-0" style={{ ['--pro-flash' as string]: '255 255 255' }} />}
            <span className="relative max-w-full truncate text-[15px] font-extrabold tracking-[-0.2px]">{teamDisplayName(team, i18n.language)}</span>
            <Odometer value={score} className="relative font-condensed text-[64px] font-extrabold leading-none min-[360px]:text-[76px]" />
            <PlusOne trigger={jump.count} className={`top-12 rounded-full bg-white/25 px-2 font-condensed text-xl font-extrabold ${align === 'end' ? 'left-4' : 'right-4'}`}>
                +{jump.runs}
            </PlusOne>
        </div>
    );
};

// Diamante: las bases ocupadas se llenan con escala (en el color de las bases de la app)
const Diamond: React.FC<{ runners: { first: boolean; second: boolean; third: boolean } }> = ({ runners }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const occupied = [runners.first && t('pro.portada.live.first'), runners.second && t('pro.portada.live.second'), runners.third && t('pro.portada.live.third')].filter(Boolean) as string[];
    const base = (key: string, points: string, on: boolean, index: number) => (
        <polygon
            key={`${key}-${on}`}
            points={points}
            fill={on ? 'rgb(var(--gold))' : 'none'}
            stroke={on ? 'rgb(var(--gold))' : 'rgb(var(--muted))'}
            strokeWidth={1.6}
            strokeLinejoin="round"
            className={on && motion.animate ? 'pro-anim-pop' : ''}
            style={on ? motionStyle(motion, MOTION_MS.flip, index, 120) : undefined}
        />
    );
    return (
        <svg role="img" aria-label={occupied.length ? t('pro.portada.live.runners', { bases: occupied.join(', ') }) : t('pro.portada.live.empty')} width={38} height={28} viewBox="0 0 38 28" className="shrink-0">
            {base('second', '19,2 25,8 19,14 13,8', runners.second, 1)}
            {base('first', '29,12 35,18 29,24 23,18', runners.first, 0)}
            {base('third', '9,12 15,18 9,24 3,18', runners.third, 2)}
        </svg>
    );
};

const Outs: React.FC<{ outs: number }> = ({ outs }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    return (
        <span role="img" aria-label={t('pro.portada.live.outs', { count: outs })} className="flex shrink-0 gap-1">
            {[0, 1, 2].map((index) => (
                <span
                    key={`${index}-${index < outs}`}
                    className={`h-[9px] w-[9px] rounded-full ${index < outs ? `bg-ink ${motion.animate ? 'pro-anim-pop' : ''}` : 'bg-line/20'}`}
                    style={index < outs ? motionStyle(motion, MOTION_MS.flip, index, 150) : undefined}
                />
            ))}
        </span>
    );
};

export const LiveCardPro: React.FC<LiveCardProps> = ({ game, summary, loading = false }) => {
    const { t, i18n } = useTranslation();
    const prefetch = usePrefetchGame();
    const lineText = useLineText();
    const motion = useMotion();
    const live = game.live!;
    const between = live.inningState === 'Middle' || live.inningState === 'End';
    const lang = i18n.language;
    const winProb = summary?.winProb ?? null;
    const duel = summary?.duel ?? null;
    const away = { abbrev: game.away.abbrev, name: teamDisplayName(game.away, lang), color: game.away.color };
    const home = { abbrev: game.home.abbrev, name: teamDisplayName(game.home, lang), color: game.home.color };
    const teamOf = (id: number | null | undefined) => (id === game.away.id ? game.away : id === game.home.id ? game.home : null);
    const li = winProb?.last?.li ?? null;
    const delayed = /delay/i.test(game.detailedState);
    const pitcher = duel?.pitcher ?? (live.pitcher ? { ...live.pitcher, teamId: live.isTop ? game.home.id : game.away.id, hand: null, line: null } : null);
    const batter = duel?.batter ?? (live.batter ? { ...live.batter, teamId: live.isTop ? game.away.id : game.home.id, side: null, line: null } : null);
    const onDeck = duel?.onDeck ?? live.onDeck ?? null;
    const inHole = duel?.inHole ?? live.inHole ?? null;
    const inning = live.inning
        ? between
            ? inningName({ n: live.inning, isTop: live.isTop, state: live.inningState }, lang)
            : `${live.isTop ? '▲' : '▼'} ${t('pro.portada.live.inningShort', { n: live.inning })}`
        : stateName(game.detailedState, lang);
    const handlers = { onMouseEnter: () => prefetch(game.gamePk), onTouchStart: () => prefetch(game.gamePk), onFocus: () => prefetch(game.gamePk) };
    const chips = [
        li !== null && li > 2 && (
            <span key="li" className="inline-flex shrink-0 rounded-full bg-[image:var(--pro-gradient)] p-px">
                <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-[11px] text-xs font-extrabold">
                    <Zap className="h-3.5 w-3.5 text-[rgb(var(--pro-warn))]" aria-hidden="true" />
                    {t('pro.portada.live.keyMoment')}
                    <span className="font-condensed text-sm font-extrabold tabular-nums" style={{ color: toneText('warn') }}>×{li.toFixed(2)}</span>
                </span>
            </span>
        ),
        game.flags?.perfectGame ? (
            <span key="perfect" className="inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[rgb(var(--pro-warn)/0.16)] px-[11px] text-xs font-extrabold" style={{ color: toneText('warn') }}>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('pro.portada.live.perfect')}
            </span>
        ) : game.flags?.noHitter ? (
            <span key="nohit" className="inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[rgb(var(--pro-warn)/0.16)] px-[11px] text-xs font-extrabold" style={{ color: toneText('warn') }}>
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t('pro.portada.live.noHitter')}
            </span>
        ) : null,
        delayed && (
            <span key="delay" className="inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-inplay/15 px-[11px] text-xs font-extrabold" style={{ color: toneText('inplay') }}>
                <CloudRain className="h-3.5 w-3.5" aria-hidden="true" />
                {game.reason ? t('pro.portada.live.delayReason', { reason: /rain/i.test(game.reason) ? t('pro.portada.reason.rain') : game.reason }) : stateName(game.detailedState, lang)}
            </span>
        )
    ].filter(Boolean);
    const score = `${away.name} ${game.away.score ?? 0}, ${home.name} ${game.home.score ?? 0}`;

    return (
        <article aria-label={t('pro.portada.live.aria', { score, inning })} className="overflow-hidden rounded-card bg-surface shadow-float">
            <Link to={`/juego/${game.gamePk}`} {...handlers} tabIndex={-1} aria-hidden="true" className="grid grid-cols-2">
                <Half team={game.away} align="start" />
                <Half team={game.home} align="end" />
            </Link>
            <div className="flex min-w-0 items-center gap-3 border-b border-line/10 px-4 py-3">
                <span className="inline-flex h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-live/15 px-[11px] text-[13px] font-extrabold" style={{ color: toneText('live') }}>
                    <span className={`h-2 w-2 rounded-full bg-live ${motion.animate ? 'pro-anim-pulse' : ''}`} aria-hidden="true" />
                    {inning}
                </span>
                {!between && live.inning ? (
                    <>
                        {/* Las bases abren el terreno con las caras de los que están en juego (el toque no abre el juego) */}
                        <FieldButton gamePk={game.gamePk} runners={live.runners} size={38}>
                            <Diamond runners={live.runners} />
                        </FieldButton>
                        <Outs outs={live.outs} />
                        <span role="img" aria-label={t('pro.portada.live.count', { balls: live.balls, strikes: live.strikes })} className="shrink-0 font-condensed text-xl font-bold tabular-nums">
                            {live.balls}-{live.strikes}
                        </span>
                        {batter && <span className="ml-auto min-w-0 truncate text-[13px] font-semibold text-muted">{t('pro.portada.live.batting', { name: shortName(batter.name) })}</span>}
                    </>
                ) : (
                    <span className="min-w-0 truncate text-[13px] font-semibold text-muted">{t('game.betweenInnings')}</span>
                )}
            </div>
            {chips.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto border-b border-line/10 px-4 py-3 scrollbar-none" role="group" aria-label={t('pro.portada.live.badges')}>
                    {chips}
                </div>
            )}
            <div className="flex flex-col gap-3.5 px-4 pb-1.5 pt-3.5">
                {winProb?.last ? (
                    <div className="flex flex-col gap-[7px]">
                        <ProbBar winProb={winProb} away={away} home={home} />
                        <ProbStrip winProb={winProb} away={away} home={home} scheduled={game.scheduledInnings || 9} />
                    </div>
                ) : loading ? (
                    <div className="skeleton h-[74px] rounded-2xl" aria-hidden="true" />
                ) : null}
                {(game.innings?.length ?? 0) > 0 && <Linescore game={game} variant="live" label={t('pro.portada.linescore.label', { away: away.name, home: home.name })} />}
                {(pitcher || batter) && (
                    <div className="grid grid-cols-[minmax(0,1.1fr)_auto_minmax(0,1fr)] items-center gap-1.5 rounded-2xl bg-raised px-3 py-2.5" style={{ ['--duel-muted' as string]: MUTED_STRONG }}>
                        {pitcher ? (
                            <div className="flex min-w-0 items-center gap-[7px]">
                                <Gauge
                                    value={pitcher.line?.np ?? 0}
                                    max={100}
                                    size={42}
                                    thickness={3}
                                    color="rgb(var(--hbp))"
                                    label={pitcher.line?.np !== null && pitcher.line?.np !== undefined ? t('pro.portada.live.pitchesAria', { count: pitcher.line.np }) : t('pro.portada.live.pitcher')}
                                >
                                    <PhotoWithLogo id={pitcher.id} name={pitcher.name} team={teamOf(pitcher.teamId)} size={32} />
                                </Gauge>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-extrabold uppercase tracking-[0.8px] text-[color:var(--duel-muted)]">{t('pro.portada.live.pitcherShort')}</p>
                                    <p className="truncate text-sm font-extrabold">{shortName(pitcher.name, true)}</p>
                                    {pitcher.line && (
                                        <p className="text-xs font-semibold leading-snug text-[color:var(--duel-muted)]">
                                            {pitcher.line.np !== null && (
                                                <>
                                                    <span className="font-condensed text-sm font-bold tabular-nums" style={{ color: toneText('warn') }}>
                                                        {pitcher.line.np}
                                                    </span> {t('pro.portada.live.pitches', { count: pitcher.line.np })} ·{' '}
                                                </>
                                            )}
                                            {t('pro.portada.line.ip', { value: pitcher.line.ip })}
                                        </p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <span />
                        )}
                        <span className="text-[11px] font-extrabold text-[color:var(--duel-muted)]">vs</span>
                        {batter ? (
                            <div className="flex min-w-0 items-center justify-end gap-[7px] text-right">
                                <div className="min-w-0">
                                    <p className="text-[11px] font-extrabold uppercase tracking-[0.8px] text-[color:var(--duel-muted)]">{t('pro.portada.live.batterShort')}</p>
                                    <p className="truncate text-sm font-extrabold">{shortName(batter.name, true)}</p>
                                    <p className="text-xs font-semibold leading-snug text-[color:var(--duel-muted)]">
                                        {batter.line && batter.line.ab + batter.line.bb > 0 ? t('pro.portada.live.today', { line: lineText({ hitting: batter.line, pitching: null }) }) : duel ? t('pro.portada.live.firstToday') : ''}
                                    </p>
                                </div>
                                <PhotoWithLogo id={batter.id} name={batter.name} team={teamOf(batter.teamId)} size={36} />
                            </div>
                        ) : (
                            <span />
                        )}
                    </div>
                )}
                {(onDeck || inHole) && (
                    <p className="text-[13px] font-semibold text-muted">
                        {t('pro.portada.live.next')}{' '}
                        {[onDeck, inHole]
                            .filter((person): person is NonNullable<typeof person> => !!person)
                            .map((person, index) => (
                                <React.Fragment key={person.id}>
                                    {index > 0 && ', '}
                                    <span className="font-bold text-ink">{shortName(person.name)}</span>
                                </React.Fragment>
                            ))}
                    </p>
                )}
            </div>
            <div className="flex items-center justify-between gap-2 px-4 pb-1">
                <span className="min-w-0 truncate text-xs font-semibold text-muted">
                    {[game.venue, summary?.weather?.tempC !== null && summary?.weather?.tempC !== undefined ? `${summary.weather.tempC} °C` : null].filter(Boolean).join(' · ')}
                </span>
                <Link to={`/juego/${game.gamePk}`} {...handlers} aria-label={t('pro.portada.live.open', { score })}>
                    <MoreLink>{t('pro.portada.live.see')}</MoreLink>
                </Link>
            </div>
        </article>
    );
};
