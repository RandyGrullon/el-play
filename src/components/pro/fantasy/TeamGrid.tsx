import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Crown, Plus } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { Chip, Enter, Flash, ModuleHeader, readableInk, useMotion } from '../kit';
import { formatTime } from '../../../lib/format';
import { inningName } from '../../../lib/baseball';
import { RULES, gameStarted, lineText, playerScore, setCaptain, type DayEntry, type FantasyDay, type FantasyGame, type FantasyPlayer } from '../../../lib/fantasy';
import { headlinePart, partsDelta, partsTotal, pointParts, surname, type PointPart, type Projection, type RecentGame } from '../../../lib/pro/fantasy';
import type { PlayerRow } from '../../../lib/stats';
import { FloatChip, LockMark, MiniDiamond, Num, PartChips, diamondLabel, fmtPts, fmtSignedPts, usePointsChange, type T } from './bits';

/** Un juego de los últimos 5 de un pelotero (sus puntos de fantasy) */
export type FormItem = RecentGame;

interface TeamGridProps {
    league: LeagueId;
    day: FantasyDay;
    entry: DayEntry;
    /** El día anterior (para «Ayer +5» o «Ayer: no jugó») */
    prevDay?: FantasyDay;
    projection: Projection;
    scout: Map<number, PlayerRow>;
    form: Record<string, FormItem[]> | undefined;
    now: number;
    onPick: (role: 'B' | 'P') => void;
    onChange: (player: FantasyPlayer) => void;
    onInfo: (player: FantasyPlayer) => void;
}

const gameOf = (day: FantasyDay, player: Pick<FantasyPlayer, 'gamePk'>) => day.games.find((game) => game.gamePk === player.gamePk);

/** «6:00 p. m. · en AGU» o «7:30 p. m. · vs ESC» (en = de visitante, vs = en casa) */
const matchText = (game: FantasyGame, teamId: number, t: T) => {
    const home = game.home.id === teamId;
    const rival = home ? game.away : game.home;
    return t(home ? 'pro.fantasy.card.vs' : 'pro.fantasy.card.at', { team: rival.abbrev });
};

// Mi equipo: tarjetas en 2 columnas con banda del color del equipo (hora y rival antes del juego, «AL BATE» o
// «LANZANDO» en vivo con el mini diamante), proyección o puntos reales con su desglose, capitán y «Cambiar».
export const TeamGrid: React.FC<TeamGridProps> = ({ day, entry, prevDay, projection, scout, form, now, onPick, onChange, onInfo }) => {
    const { t } = useTranslation();
    const chosen = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player);
    const batters = chosen.filter((player) => player.role === 'B');
    const pitchers = chosen.filter((player) => player.role === 'P');
    const slots: (FantasyPlayer | 'B' | 'P')[] = [
        ...batters,
        ...Array.from({ length: Math.max(0, RULES.batters - batters.length) }, () => 'B' as const),
        ...pitchers,
        ...Array.from({ length: Math.max(0, RULES.pitchers - pitchers.length) }, () => 'P' as const)
    ];
    const [announce, setAnnounce] = useState('');

    return (
        <section aria-labelledby="fantasy-pro-team" className="flex flex-col gap-3">
            <ModuleHeader id="fantasy-pro-team" title={t('pro.fantasy.team.title')} aside={projection.known ? t('pro.fantasy.team.proj', { pts: fmtPts(projection.total) }) : undefined} />
            <div className="flex flex-wrap gap-1.5">
                <Chip className="h-6 bg-surface text-[11px] text-muted">{t('pro.fantasy.team.rule1', { batters: RULES.batters })}</Chip>
                <Chip className="h-6 bg-surface text-[11px] text-muted">{t('pro.fantasy.team.rule2', { n: RULES.perTeam })}</Chip>
                <Chip className="h-6 bg-surface text-[11px] text-[rgb(var(--pro-warn))]" icon={<Crown className="h-3 w-3" aria-hidden="true" />}>
                    {t('pro.fantasy.team.rule3', { x: RULES.captain })}
                </Chip>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
                {slots.map((slot, index) =>
                    typeof slot === 'string' ? (
                        <Enter key={`empty-${index}`} index={index} className="h-full">
                            <button
                                type="button"
                                onClick={() => onPick(slot)}
                                className="flex h-full min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line/20 px-3 text-center text-[13px] font-bold text-muted hover:bg-surface"
                            >
                                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-raised">
                                    <Plus className="h-5 w-5" aria-hidden="true" />
                                </span>
                                {slot === 'P' ? t('fantasy.addPitcher') : t('fantasy.addBatter')}
                            </button>
                        </Enter>
                    ) : (
                        <Enter key={slot.id} index={index} className="h-full">
                            <PlayerCard
                                day={day}
                                entry={entry}
                                player={slot}
                                prevDay={prevDay}
                                projected={projection.byId[slot.id] ?? null}
                                row={scout.get(slot.id)}
                                form={form?.[slot.id]}
                                now={now}
                                onChange={onChange}
                                onInfo={onInfo}
                                onAnnounce={setAnnounce}
                            />
                        </Enter>
                    )
                )}
            </div>
            <p className="sr-only" aria-live="polite">
                {announce}
            </p>
        </section>
    );
};

interface PlayerCardProps {
    day: FantasyDay;
    entry: DayEntry;
    player: FantasyPlayer;
    prevDay?: FantasyDay;
    projected: number | null;
    row?: PlayerRow;
    form?: FormItem[];
    now: number;
    onChange: (player: FantasyPlayer) => void;
    onInfo: (player: FantasyPlayer) => void;
    onAnnounce: (text: string) => void;
    /** Equipo de otro (perfil de un fanático): sin corona ni «Cambiar» */
    readOnly?: boolean;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({ day, entry, player, prevDay, projected, row, form, now, onChange, onInfo, onAnnounce, readOnly = false }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const team = day.teams[player.teamId];
    const game = gameOf(day, player);
    const started = !!game && gameStarted(game, now);
    const captain = entry.captain === player.id;
    const score = playerScore(entry, player);
    const parts = useMemo(() => pointParts(player, day.scoring), [player, day.scoring]);
    const line = lineText(player, t);
    const color = team?.color ?? '#64748b';
    // Texto de la banda: el de mejor contraste sobre el color del equipo (en blanco, TOR y EST no llegan a 4.5:1)
    const ink = readableInk(color);
    const live = game?.state === 'live' ? game.live : null;
    const batting = !!live && live.batter?.id === player.id;
    const pitching = !!live && live.pitcher?.id === player.id;

    // Chip flotante cuando suben (o bajan) sus puntos entre lecturas. El desglose de la lectura anterior se guarda en
    // el mismo efecto que los puntos (change.before): así se sabe qué jugada fue («+14 HR Morillo»)
    const change = usePointsChange<PointPart[]>(score, day.date, parts);
    const [chipText, setChipText] = useState('');
    useEffect(() => {
        if (!change) return;
        const changes = partsDelta(change.before ?? [], parts);
        const head = headlinePart(changes, change.delta);
        const name = surname(player.name);
        const abbr = (key: string) => t(`pro.fantasy.parts.${key}`);
        setChipText(`${fmtSignedPts(change.delta)}${head ? ` ${abbr(head.key)}` : ''} ${name}`);
        const what = changes.map((item) => (item.count > 1 ? `${item.count} ${abbr(item.key)}` : abbr(item.key))).join(', ');
        onAnnounce(what ? t('pro.fantasy.card.announcePlay', { name, pts: fmtSignedPts(change.delta), what }) : t('pro.fantasy.card.announce', { name, pts: fmtSignedPts(change.delta) }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [change?.key]);

    // Banda: hora y rival antes del juego; en vivo, al bate, lanzando o la entrada; al final, el marcador
    let band: React.ReactNode = null;
    let bandLabel = '';
    if (game && !started) {
        band = `${formatTime(game.date, lang)} · ${matchText(game, player.teamId, t)}`;
        bandLabel = t('pro.fantasy.card.openUntil', { time: formatTime(game.date, lang) });
    } else if (game && live) {
        band = batting ? t('pro.fantasy.card.batting', { balls: `${live.balls}-${live.strikes}` }) : pitching ? t('pro.fantasy.card.pitching') : inningName({ n: live.inning, isTop: live.isTop, state: live.inningState }, lang, true);
        bandLabel = t('pro.fantasy.card.lockedLive');
    } else if (game) {
        const mine = game.home.id === player.teamId ? game.home : game.away;
        const rival = game.home.id === player.teamId ? game.away : game.home;
        band = game.state === 'final' ? t('pro.fantasy.card.final', { score: `${mine.score ?? 0}-${rival.score ?? 0}` }) : `${t('pro.fantasy.card.closed')} · ${matchText(game, player.teamId, t)}`;
        bandLabel = t('pro.fantasy.card.locked');
    }

    // Lo de ayer: sus puntos si jugó, «no jugó» si su equipo jugó sin él
    const yesterday = prevDay?.players.find((item) => item.id === player.id);
    const last = form?.[0];
    const yesterdayText =
        yesterday && prevDay?.games.some((g) => g.gamePk === yesterday.gamePk && g.state === 'final')
            ? yesterday.played
                ? { text: t('pro.fantasy.card.yesterday', { pts: fmtSignedPts(yesterday.points) }), tone: yesterday.points >= 0 ? 'up' : 'down' }
                : { text: player.role === 'P' ? t('pro.fantasy.card.yesterdayNoPitch') : t('pro.fantasy.card.yesterdayNoPlay'), tone: 'muted' }
            : last
              ? { text: t('pro.fantasy.card.lastGame', { pts: fmtSignedPts(last.pts) }), tone: last.pts >= 0 ? 'up' : 'down' }
              : null;

    return (
        <article
            aria-label={captain ? t('pro.fantasy.card.captainLabel', { name: player.name }) : player.name}
            className="relative flex h-full flex-col rounded-2xl bg-surface shadow-card"
            // El capitán lleva un borde dorado por dentro (sin cambiar la sombra de la tarjeta)
            style={captain ? { boxShadow: 'inset 0 0 0 2px rgb(var(--gold)), 0 1px 3px rgb(20 21 26 / 0.08)' } : undefined}
        >
            {change && chipText && <FloatChip key={change.key} value={change.delta} text={chipText} className="-top-3 right-2" />}
            <div className="overflow-hidden rounded-t-2xl">
                <div className="relative flex h-7 items-center justify-between gap-1.5 px-2.5 text-[10px] font-extrabold min-[360px]:text-[11px] min-[360px]:tracking-[0.3px]" style={{ backgroundColor: color, color: ink }}>
                    {batting && motion.animate && <span aria-hidden="true" className="pro-anim-pulse pointer-events-none absolute inset-0 shadow-[inset_0_0_0_2px_currentColor]" />}
                    <span className="relative min-w-0 truncate">{band}</span>
                    {live ? (
                        <MiniDiamond runners={live.runners} outs={live.outs} label={diamondLabel(live.runners, live.outs, t)} className="relative" />
                    ) : (
                        <LockMark locked={started} label={bandLabel} className="relative" />
                    )}
                </div>
            </div>

            <button type="button" onClick={() => onInfo(player)} className="flex items-center gap-2.5 px-2.5 pt-2.5 text-left" aria-label={t('statsPage.viewPlayer', { name: player.name })}>
                <PlayerPhoto personId={player.id} name={player.name} size={48} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-bold leading-[1.15] tracking-[-0.2px] [overflow-wrap:anywhere]">{player.name}</span>
                    <span className="text-[11px] font-semibold text-muted">
                        {player.role === 'P' ? t('pro.fantasy.card.posP') : player.pos || t('fantasy.batter')} · {team?.abbrev}
                    </span>
                </span>
            </button>

            {started ? (
                <>
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 px-2.5 pt-2.5">
                        <Flash value={score} tone={score >= 0 ? 'up' : 'down'} className="px-0.5">
                            <Num className="text-[28px]">{fmtPts(score)}</Num>
                        </Flash>
                        <span className="text-[10px] font-extrabold tracking-[0.8px] text-muted">{t('pro.fantasy.card.pts')}</span>
                        {captain && <span className="text-[10px] font-extrabold text-[rgb(var(--pro-warn))]">×{RULES.captain}</span>}
                    </div>
                    <p className="mx-2.5 mt-1 text-[11px] text-muted">{line ?? (game?.state === 'final' ? (player.role === 'P' ? t('pro.fantasy.card.noPitch') : t('pro.fantasy.card.noPlay')) : t('pro.fantasy.card.waiting'))}</p>
                    <div className="flex-1 px-2.5 pb-3 pt-2">
                        {parts.length ? (
                            <PartChips parts={parts} />
                        ) : (
                            <span className="inline-flex h-[22px] items-center rounded-full bg-bg px-2 text-[10px] font-bold text-muted">{t('pro.fantasy.card.noPoints')}</span>
                        )}
                        {captain && parts.length > 0 && partsTotal(parts) !== score && (
                            <p className="mt-1 text-[10px] font-semibold text-[rgb(var(--pro-warn))]">{t('pro.fantasy.card.captainMath', { base: fmtPts(player.points), x: RULES.captain, total: fmtPts(score) })}</p>
                        )}
                    </div>
                </>
            ) : readOnly ? (
                <p className="mx-2.5 mb-3 mt-2 text-[11px] text-muted">{game ? t('pro.fantasy.card.startsAt', { time: formatTime(game.date, lang) }) : ''}</p>
            ) : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 pt-2.5">
                        <span className="flex items-baseline gap-1">
                            <Num className="text-[28px]">{projected !== null ? fmtPts(projected) : '—'}</Num>
                            <span className={`flex flex-col text-[10px] font-extrabold leading-[1.15] tracking-[0.8px] ${captain ? 'text-[rgb(var(--pro-warn))]' : 'text-muted'}`}>
                                <span>{t('pro.fantasy.card.proj')}</span>
                                {captain && <span>×{RULES.captain}</span>}
                            </span>
                        </span>
                        {yesterdayText && (
                            <span
                                className={`inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2 text-[10px] font-bold ${
                                    yesterdayText.tone === 'up' ? 'bg-[rgb(var(--pro-up)/0.07)] text-[rgb(var(--pro-up))]' : yesterdayText.tone === 'down' ? 'bg-[rgb(var(--pro-down)/0.07)] text-[rgb(var(--pro-down))]' : 'bg-raised text-muted'
                                }`}
                            >
                                {yesterdayText.text}
                            </span>
                        )}
                    </div>
                    <p className="mx-2.5 mt-1 text-[11px] text-muted">{row ? t('pro.fantasy.card.avg', { ppg: fmtPts(row.ppg), g: row.g }) : t('pro.fantasy.card.noAvg')}</p>
                    <div className="mt-auto grid grid-cols-[44px_minmax(0,1fr)] gap-1.5 p-2.5">
                        <button
                            type="button"
                            aria-pressed={captain}
                            aria-label={captain ? t('pro.fantasy.card.isCaptain', { name: player.name }) : t('pro.fantasy.card.makeCaptain', { name: player.name })}
                            onClick={() => setCaptain(day, entry, player)}
                            className={`flex h-11 items-center justify-center rounded-full transition-colors ${captain ? 'bg-[rgb(var(--gold)/0.18)] text-[rgb(var(--pro-warn))]' : 'bg-raised text-muted hover:text-ink'}`}
                        >
                            <Crown className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onChange(player)}
                            aria-label={t('pro.fantasy.card.changeLabel', { name: player.name })}
                            className="flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl bg-raised px-2 text-xs font-bold hover:bg-line/10"
                        >
                            <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="hidden truncate min-[360px]:inline">{t('pro.fantasy.card.change')}</span>
                        </button>
                    </div>
                </>
            )}
        </article>
    );
};
