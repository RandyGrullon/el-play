import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Crown, Plus } from 'lucide-react';
import type { LeagueId } from '../../../types';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { Chip, Enter, Flash, GrowBar, ModuleHeader, readableInk, useMotion } from '../kit';
import { formatTime } from '../../../lib/format';
import { inningName } from '../../../lib/baseball';
import {
    creditsLeft,
    entryCost,
    gameStarted,
    isPostponed,
    lineText,
    lockTime,
    occupying,
    playerScore,
    rulesOf,
    setCaptain,
    slotsLeft,
    type DayEntry,
    type FantasyDay,
    type FantasyGame,
    type FantasyPlayer,
    type NotCounting
} from '../../../lib/fantasy';
import { statusOf } from '../../../lib/fantasyPicker';
import { headlinePart, partsDelta, partsTotal, pointParts, surname, type PointPart, type Projection, type RecentGame } from '../../../lib/pro/fantasy';
import type { PlayerRow } from '../../../lib/stats';
import { HelpButton, StatusBadge, credits } from '../../fantasy/fantasyUi';
import { MissingSlot } from '../../fantasy/TeamTab';
import { FloatChip, LockMark, MiniDiamond, Num, PartChips, diamondLabel, fmtPts, fmtSignedPts, usePointsChange, type T } from './bits';

/** Un juego de los últimos 5 de un pelotero (sus puntos de fantasy) */
export type FormItem = RecentGame;

interface TeamGridProps {
    league: LeagueId;
    day: FantasyDay;
    entry: DayEntry;
    /** El equipo que cuenta (el mismo de la tabla) y por qué no cuenta cada uno de los que sobran */
    counted: DayEntry;
    notCounted: Map<number, NotCounting>;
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

/** «Cierra 7:30 p. m.» (o «Cierra al empezar su juego» con la hora por definir); null si ya se cerró o es pospuesto */
export const lockText = (day: FantasyDay, player: FantasyPlayer, t: T, lang: string, now = Date.now()) => {
    const game = gameOf(day, player);
    if (!game || isPostponed(day, player) || gameStarted(game, now)) return null;
    const at = lockTime(game);
    return Number.isFinite(at) ? t('fantasyHelp.card.locksAt', { time: formatTime(new Date(at).toISOString(), lang) }) : t('fantasyHelp.card.locksTbd');
};

// Mi equipo: tarjetas en 2 columnas con banda del color del equipo (hora de cierre y rival antes del juego, «AL BATE»
// o «LANZANDO» en vivo con el mini diamante), proyección o puntos que cuentan con su desglose, capitán, «Cambiar» y,
// los días con créditos, el precio de cada uno y la barra de créditos. Como el Lite: un pospuesto no ocupa cupo (su
// lugar queda libre y va al final con «Pospuesto: cámbialo»), el que ya no sale en el día se puede quitar y el que no
// cuenta lo dice.
export const TeamGrid: React.FC<TeamGridProps> = ({ day, entry, counted, notCounted, prevDay, projection, scout, form, now, onPick, onChange, onInfo }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const rules = rulesOf(day);
    // Los pospuestos no ocupan cupo (agregar al que lo reemplaza lo saca): su lugar se ve libre y ellos van al final
    const chosen = occupying(day, entry);
    const postponed = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player && isPostponed(day, player));
    // Uno que ya no sale en el día: se ve para poder quitarlo
    const missing = entry.lineup.filter((id) => !day.players.some((player) => player.id === id));
    const batters = chosen.filter((player) => player.role === 'B');
    const pitchers = chosen.filter((player) => player.role === 'P');
    const slots: (FantasyPlayer | 'B' | 'P')[] = [
        ...batters,
        ...Array.from({ length: Math.max(0, rules.batters - batters.length) }, () => 'B' as const),
        ...pitchers,
        ...Array.from({ length: Math.max(0, rules.pitchers - pitchers.length) }, () => 'P' as const),
        ...postponed
    ];
    const [announce, setAnnounce] = useState('');

    return (
        <section aria-labelledby="fantasy-pro-team" className="flex flex-col gap-3">
            <ModuleHeader id="fantasy-pro-team" title={t('pro.fantasy.team.title')} aside={projection.known ? t('pro.fantasy.team.proj', { pts: fmtPts(projection.total) }) : undefined} />
            <div className="flex flex-wrap items-center gap-1.5">
                <Chip className="h-6 bg-surface text-[11px] text-muted">{t('pro.fantasy.team.rule1', { batters: rules.batters })}</Chip>
                <Chip className="h-6 bg-surface text-[11px] text-muted">{t('pro.fantasy.team.rule2', { n: rules.perTeam })}</Chip>
                {rules.budget !== null && (
                    <Chip tone="accent" className="h-6 text-[11px]">
                        {t('pro.fantasy.credits.chip', { budget: credits(rules.budget, lang) })}
                    </Chip>
                )}
                <span className="inline-flex items-center gap-0.5">
                    <Chip className="h-6 bg-surface text-[11px] text-[rgb(var(--pro-warn))]" icon={<Crown className="h-3 w-3" aria-hidden="true" />}>
                        {t('pro.fantasy.team.rule3', { x: credits(rules.captain, lang) })}
                    </Chip>
                    <HelpButton topic="captain" />
                </span>
            </div>
            {rules.budget !== null && <CreditsBar day={day} entry={entry} />}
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
                                counted={counted}
                                notCounted={notCounted.get(slot.id)}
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
            {missing.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5">
                    {missing.map((id) => (
                        <MissingSlot key={id} day={day} id={id} />
                    ))}
                </div>
            )}
            <p className="sr-only" aria-live="polite">
                {announce}
            </p>
        </section>
    );
};

/** Créditos del equipo en PRO: barra que crece, lo gastado y lo que queda (o por cuánto se pasó), con su «?» */
export const CreditsBar: React.FC<{ day: FantasyDay; entry: DayEntry }> = ({ day, entry }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const rules = rulesOf(day);
    if (rules.budget === null) return null;
    const budget = rules.budget;
    const spent = entryCost(day, entry);
    const left = creditsLeft(day, entry) ?? 0;
    const over = left < -1e-9;
    // Le faltan peloteros y lo que queda no alcanza ni para los más baratos: tiene que cambiar a alguien caro
    const slots = slotsLeft(day, entry);
    const missing = slots.batters + slots.pitchers;
    const short = !over && missing > 0 && left + 1e-9 < missing * rules.prices.min;
    const spentText = t('fantasy.credits.spent', { spent: credits(spent, lang), budget: credits(budget, lang) });
    const message = over
        ? t('fantasy.credits.over', { over: credits(-left, lang) })
        : short
          ? t('fantasy.credits.short', { left: credits(left, lang), count: missing, min: credits(rules.prices.min, lang) })
          : t('fantasy.credits.left', { left: credits(left, lang) });
    return (
        <div className="flex flex-col gap-2 rounded-2xl bg-surface px-3.5 py-3 shadow-card">
            <div className="flex items-center justify-between gap-3">
                <p className="m-0 flex items-center gap-0.5 text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">
                    {t('fantasy.credits.label')}
                    <HelpButton topic="credits" className="-my-1.5" />
                </p>
                <p className="m-0 text-sm font-bold tabular-nums">{spentText}</p>
            </div>
            <div role="meter" aria-label={t('fantasy.credits.label')} aria-valuemin={0} aria-valuemax={budget} aria-valuenow={Math.min(budget, spent)} aria-valuetext={spentText}>
                <GrowBar value={budget > 0 ? Math.min(1, spent / budget) : 0} color={over ? 'rgb(var(--live))' : 'rgb(var(--accent))'} className="h-2" />
            </div>
            <p className={`m-0 text-xs font-semibold ${over || short ? 'text-[rgb(var(--pro-down))]' : 'text-muted'}`}>{message}</p>
        </div>
    );
};

interface PlayerCardProps {
    day: FantasyDay;
    entry: DayEntry;
    /** El equipo que cuenta (sin él, el mismo equipo) y por qué este no cuenta */
    counted?: DayEntry;
    notCounted?: NotCounting;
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

export const PlayerCard: React.FC<PlayerCardProps> = ({ day, entry, counted = entry, notCounted, player, prevDay, projected, row, form, now, onChange, onInfo, onAnnounce, readOnly = false }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const rules = rulesOf(day);
    const team = day.teams[player.teamId];
    const game = gameOf(day, player);
    const started = !!game && gameStarted(game, now);
    const captain = entry.captain === player.id;
    const postponed = isPostponed(day, player);
    const status = statusOf(day, player, now);
    // Sus puntos en el equipo que cuenta (con la corona que cuenta); si no cuenta, sus puntos tachados
    const counts = counted.lineup.includes(player.id);
    const score = counts ? playerScore(counted, player, rules.captain) : player.points;
    const warning = postponed
        ? { text: t('fantasyHelp.card.postponed'), tone: 'down' as const }
        : notCounted
          ? { text: t(notCounted === 'late' ? 'fantasyHelp.card.notCountingLate' : 'fantasyHelp.card.notCountingOver'), tone: 'down' as const }
          : status === 'dnp'
            ? { text: t('fantasyHelp.card.dnp'), tone: 'muted' as const }
            : null;
    // Cómo llega a su juego, hasta que empieza (después se ven sus puntos)
    const badge = !started && status && status !== 'dnp' && status !== 'postponed' ? status : null;
    const parts = useMemo(() => pointParts(player, rules.scoring), [player, rules.scoring]);
    const line = lineText(player, t);
    const color = team?.color ?? '#64748b';
    // Texto de la banda: el de mejor contraste sobre el color del equipo (en blanco, TOR y EST no llegan a 4.5:1)
    const ink = readableInk(color);
    const live = game?.state === 'live' ? game.live : null;
    const batting = !!live && live.batter?.id === player.id;
    const pitching = !!live && live.pitcher?.id === player.id;
    const price = rules.budget !== null && player.price !== undefined ? credits(player.price, lang) : null;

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
        onAnnounce(what ? t('pro.fantasy.card.announcePlay', { name, pts: fmtSignedPts(change.delta), what }) : t('pro.fantasy.card.announce', { name, pts: fmtSignedPts(change.delta), what: '' }).trim());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [change?.key]);

    // Banda: hora de cierre y rival antes del juego; en vivo, al bate, lanzando o la entrada; al final, el marcador
    let band: React.ReactNode = null;
    let bandLabel = '';
    if (game && postponed) {
        band = `${t('fantasyHelp.status.postponed')} · ${matchText(game, player.teamId, t)}`;
        bandLabel = t('fantasyHelp.card.postponed');
    } else if (game && !started) {
        band = `${lockText(day, player, t, lang, now) ?? formatTime(game.date, lang)} · ${matchText(game, player.teamId, t)}`;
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

    // Lo de ayer: sus puntos si jugó, «no jugó» si su equipo jugó sin él; si no, su último juego del fantasy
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

            <button
                type="button"
                onClick={() => onInfo(player)}
                className="flex items-center gap-2.5 px-2.5 pt-2.5 text-left"
                aria-label={price === null ? t('statsPage.viewPlayer', { name: player.name }) : `${t('statsPage.viewPlayer', { name: player.name })}, ${t('fantasy.credits.priceLong', { price })}`}
            >
                <PlayerPhoto personId={player.id} name={player.name} size={48} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-bold leading-[1.15] tracking-[-0.2px] [overflow-wrap:anywhere]">{player.name}</span>
                    <span className="text-[11px] font-semibold text-muted">
                        {player.role === 'P' ? t('pro.fantasy.card.posP') : player.pos || t('fantasy.batter')} · {team?.abbrev}
                        {price !== null ? ` · ${t('fantasy.credits.price', { price })}` : ''}
                    </span>
                </span>
            </button>
            {(badge || warning) && (
                <div className="flex flex-wrap items-center gap-1 px-2.5 pt-2">
                    {badge && <StatusBadge status={badge} />}
                    {warning && (
                        <span className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${warning.tone === 'down' ? 'bg-[rgb(var(--pro-down)/0.12)] text-[rgb(var(--pro-down))]' : 'bg-raised text-muted'}`}>
                            {warning.text}
                        </span>
                    )}
                </div>
            )}

            {started ? (
                <>
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 px-2.5 pt-2.5">
                        <Flash value={score} tone={score >= 0 ? 'up' : 'down'} className="px-0.5">
                            <Num className={`text-[28px] ${counts ? '' : 'text-faint line-through'}`}>{fmtPts(score)}</Num>
                        </Flash>
                        <span className="text-[10px] font-extrabold tracking-[0.8px] text-muted">{t('pro.fantasy.card.pts')}</span>
                        {captain && <span className="text-[10px] font-extrabold text-[rgb(var(--pro-warn))]">×{credits(rules.captain, lang)}</span>}
                    </div>
                    <p className="mx-2.5 mt-1 text-[11px] text-muted">{line ?? (game?.state === 'final' ? (player.role === 'P' ? t('pro.fantasy.card.noPitch') : t('pro.fantasy.card.noPlay')) : t('pro.fantasy.card.waiting'))}</p>
                    <div className="flex-1 px-2.5 pb-3 pt-2">
                        {parts.length ? (
                            <PartChips parts={parts} />
                        ) : (
                            <span className="inline-flex h-[22px] items-center rounded-full bg-bg px-2 text-[10px] font-bold text-muted">{t('pro.fantasy.card.noPoints')}</span>
                        )}
                        {captain && parts.length > 0 && partsTotal(parts) !== score && (
                            <p className="mt-1 text-[10px] font-semibold text-[rgb(var(--pro-warn))]">{t('pro.fantasy.card.captainMath', { base: fmtPts(player.points), x: credits(rules.captain, lang), total: fmtPts(score) })}</p>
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
                                {captain && <span>×{credits(rules.captain, lang)}</span>}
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
                    <div className={`mt-auto grid gap-1.5 p-2.5 ${postponed ? 'grid-cols-1' : 'grid-cols-[44px_minmax(0,1fr)]'}`}>
                        {!postponed && (
                            <button
                                type="button"
                                aria-pressed={captain}
                                aria-label={captain ? t('pro.fantasy.card.isCaptain', { name: player.name }) : t('pro.fantasy.card.makeCaptain', { name: player.name })}
                                onClick={() => setCaptain(day, entry, player)}
                                className={`flex h-11 items-center justify-center rounded-full transition-colors ${captain ? 'bg-[rgb(var(--gold)/0.18)] text-[rgb(var(--pro-warn))]' : 'bg-raised text-muted hover:text-ink'}`}
                            >
                                <Crown className="h-5 w-5" aria-hidden="true" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => onChange(player)}
                            aria-label={t('pro.fantasy.card.changeLabel', { name: player.name })}
                            className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-2xl px-2 text-xs font-bold ${postponed ? 'bg-[rgb(var(--pro-down)/0.12)] text-[rgb(var(--pro-down))]' : 'bg-raised hover:bg-line/10'}`}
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
