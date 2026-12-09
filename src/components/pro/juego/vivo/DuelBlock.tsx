import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, PersonRef } from '../../../../types';
import type { GamePro, SplitLine } from '../../../../lib/pro/juego';
import { useMatchup } from '../../../../lib/pro/juego';
import { seasonLabel } from '../../../../lib/format';
import { atBatForZone } from '../../../../lib/baseball';
import { countryShort, useSeasonContext } from '../../../../lib/pro/vivo';
import { Chip, Gauge, LiveDot, ModuleHeader, fmtPercent, lastName, shortName } from '../../kit';
import { Avatar, ordinal } from './parts';
import { batterSide, pitcherSide, queueLine, type BatterSide, type PitcherSide } from './duel';
import { PaChips } from './PaChips';
import { FatigueMeter } from '../../../game/LiveExtras';

// Duelo en vivo: dos tarjetas enfrentadas (bateador con lo de hoy, su temporada, contra zurdos y derechos y su
// historial contra este lanzador; lanzador con el medidor de pitcheos, su línea de hoy, su temporada y la vez por
// el orden) y la cola Al bate · En espera · En el hoyo.

interface DuelBlockProps {
    game: GameDetail;
    pro?: GamePro;
}

const Mini: React.FC<{ value: React.ReactNode; label: string; title?: string; small?: boolean }> = ({ value, label, title, small }) => (
    <div className="min-w-0 rounded-xl bg-bg/50 px-0.5 py-1.5 text-center">
        <p className={`font-condensed font-extrabold leading-none tabular-nums ${small ? 'text-[16px]' : 'text-[19px]'}`}>{value}</p>
        <p className="mt-0.5 truncate text-[10px] font-bold uppercase text-muted">
            {title ? (
                <abbr title={title} className="no-underline">
                    {label}
                </abbr>
            ) : (
                label
            )}
        </p>
    </div>
);

const avg = (line: SplitLine | null | undefined) => (line && line.ab ? line.avg : null);

const identity = (t: (key: string, options?: Record<string, unknown>) => string, lang: string, hand: string | null, kind: 'bats' | 'throws', age: number | null | undefined, country: string | null | undefined) =>
    [hand ? t(`pro.vivo.hand.${kind}.${hand}`, { defaultValue: hand }) : null, age ? t('pro.vivo.age', { count: age }) : null, countryShort(country, lang)].filter(Boolean).join(' · ');

const cardStyle = (color: string) => ({ backgroundImage: `linear-gradient(160deg, ${color}38 0%, ${color}10 45%, transparent 75%)` });

const BatterCard: React.FC<{ game: GameDetail; batter: BatterSide; pitcherName: string; pitcherId: number }> = ({ game, batter, pitcherName, pitcherId }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const live = game.state === 'live';
    const season = useSeasonContext(batter.ref.id, game.league, game.gamePk);
    const matchup = useMatchup(game.league, batter.ref.id, pitcherId, live).data;
    const splits = matchup?.batter?.id === batter.ref.id ? matchup.batter.splits : null;
    const vs = matchup?.batter?.id === batter.ref.id ? matchup.vs : null;
    const line = batter.line;
    const box = batter.box;
    const prev = season?.previous?.hitting;
    const number = batter.player?.number ?? box?.number;
    const pos = box?.pos ?? line?.pos;
    return (
        <article className="min-w-0 rounded-[22px] bg-surface p-3.5 shadow-card ring-1 ring-inset ring-line/[0.06]" style={cardStyle(batter.team.color)} aria-label={t('pro.vivo.duel.batterAria', { name: batter.ref.name })}>
            <div className="flex items-start gap-2.5">
                <Avatar person={batter.ref} team={batter.team} size={50} />
                <div className="min-w-0 pt-1">
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1px] text-[rgb(var(--pro-live))]">
                        {live && <LiveDot size={6} />}
                        {t('pro.vivo.atBat')}
                    </p>
                    <p className="truncate text-xs font-bold text-muted">{[number ? `#${number}` : null, pos].filter(Boolean).join(' · ')}</p>
                </div>
            </div>
            <h3 className="mt-2 text-[17px] font-black leading-tight tracking-[-0.3px]">{batter.ref.name}</h3>
            <p className="truncate text-xs text-muted">{identity(t, lang, batter.side, 'bats', batter.player?.age, batter.player?.country)}</p>

            <div className="mt-3 border-t border-line/10 pt-2.5">
                <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.vivo.today')}</span>
                    <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{line ? `${line.h}-${line.ab}` : '—'}</span>
                    {line && (line.rbi > 0 || line.r > 0) && <span className="text-xs font-semibold text-muted">{[line.rbi ? t('pro.vivo.rbi', { count: line.rbi }) : null, line.r ? t('pro.vivo.runs', { count: line.r }) : null].filter(Boolean).join(' · ')}</span>}
                </p>
                <PaChips pas={batter.pas} className="mt-1.5" />
            </div>

            {box?.season.avg && (
                <div className="mt-3 border-t border-line/10 pt-2.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{season ? t('pro.vivo.duel.seasonWithToday', { season: seasonLabel(season.season, game.league) }) : t('pro.vivo.duel.seasonWithTodayShort')}</p>
                    <div className="mt-1.5 grid grid-cols-3 gap-1">
                        <Mini value={box.season.avg} label="AVG" title={t('pro.vivo.duel.avg')} />
                        <Mini value={box.season.obp ?? '—'} label="OBP" title={t('pro.vivo.duel.obp')} />
                        <Mini value={box.season.ops ?? '—'} label="OPS" title={t('pro.vivo.duel.ops')} />
                    </div>
                    {season && season.gamesBefore === 0 && (
                        <p className="mt-1.5 text-[11px] leading-snug text-muted">
                            {t('pro.vivo.duel.firstGame')}{' '}
                            {prev ? t('pro.vivo.duel.prevBat', { season: seasonLabel(season.season - 1, game.league), avg: prev.avg, ops: prev.ops, count: prev.g }) : t('pro.vivo.duel.noPrev', { season: seasonLabel(season.season - 1, game.league) })}
                        </p>
                    )}
                </div>
            )}

            {(splits || vs) && (
                <dl className="mt-2.5 space-y-1 text-xs">
                    {splits && (['vl', 'vr'] as const).map((key) =>
                        splits[key] ? (
                            <div key={key} className="flex items-baseline justify-between gap-2">
                                <dt className="text-muted">{t(`pro.vivo.duel.${key}`)}</dt>
                                <dd className="font-condensed text-[17px] font-extrabold tabular-nums text-accent-ink">
                                    {avg(splits[key]) ?? '—'}
                                    <span className="ml-1 font-sans text-[10px] font-semibold text-muted">{t('pro.vivo.duel.pa', { count: splits[key]!.pa ?? 0 })}</span>
                                </dd>
                            </div>
                        ) : null
                    )}
                    {vs && (
                        <div className="flex items-baseline justify-between gap-2">
                            <dt className="truncate text-muted">{t('pro.vivo.duel.vs', { name: lastName(pitcherName) })}</dt>
                            <dd className="font-condensed text-[17px] font-extrabold tabular-nums text-accent-ink">
                                {vs.line.h ?? 0}-{vs.line.ab ?? 0}
                                {vs.line.bb ? <span className="ml-1 font-sans text-[10px] font-semibold text-muted">{t('pro.vivo.duel.bb', { count: vs.line.bb })}</span> : null}
                            </dd>
                        </div>
                    )}
                    {splits && <p className="text-[10px] text-faint">{t('pro.vivo.duel.splitsSeason', { season: seasonLabel(splits.season, game.league) })}</p>}
                </dl>
            )}
        </article>
    );
};

const PitcherCard: React.FC<{ game: GameDetail; pro?: GamePro; pitcher: PitcherSide }> = ({ game, pro, pitcher }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const season = useSeasonContext(pitcher.ref.id, game.league, game.gamePk);
    const line = pitcher.line;
    const box = pitcher.box;
    const prev = season?.previous?.pitching;
    const usePrev = !!season && season.gamesBefore === 0 && !!prev;
    const number = pitcher.player?.number ?? box?.number;
    const role = box ? t(box.starter ? 'pro.vivo.duel.starter' : 'pro.vivo.duel.reliever') : null;
    // Abridor si el box PRO lo dice; si no, el primero que lanzó por su equipo
    const starter = box?.starter ?? game.box[pitcher.team.id === game.home.id ? 'home' : 'away'].pitchers[0]?.id === pitcher.ref.id;
    const tto = pro?.current && pro.current.pitcher === pitcher.ref.id ? pro.current.tto : null;
    const pct = pitcher.pitches ? fmtPercent(pitcher.strikes / pitcher.pitches, 0, lang) : null;
    return (
        <article className="min-w-0 rounded-[22px] bg-surface p-3.5 shadow-card ring-1 ring-inset ring-line/[0.06]" style={cardStyle(pitcher.team.color)} aria-label={t('pro.vivo.duel.pitcherAria', { name: pitcher.ref.name })}>
            <div className="flex items-start gap-2.5">
                <Avatar person={pitcher.ref} team={pitcher.team} size={50} />
                <div className="min-w-0 pt-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">{t('pro.vivo.pitching')}</p>
                    <p className="truncate text-xs font-bold text-muted">{[number ? `#${number}` : null, role].filter(Boolean).join(' · ')}</p>
                </div>
            </div>
            <h3 className="mt-2 text-[17px] font-black leading-tight tracking-[-0.3px]">{pitcher.ref.name}</h3>
            <p className="truncate text-xs text-muted">{identity(t, lang, pitcher.hand, 'throws', pitcher.player?.age, pitcher.player?.country)}</p>

            <div className="mt-3 flex items-center gap-2.5 border-t border-line/10 pt-2.5">
                <Gauge value={pitcher.pitches} max={100} size={54} thickness={6} color="rgb(var(--strike))" label={t('pro.zona.pitchesToday', { count: pitcher.pitches })}>
                    <span className="font-condensed text-xl font-extrabold tabular-nums">{pitcher.pitches}</span>
                </Gauge>
                <p className="min-w-0 text-xs leading-tight">
                    <b className="block text-[13px]">{t('pro.vivo.duel.pitches')}</b>
                    <span className="block whitespace-nowrap text-[11px] text-muted">{t('pro.zona.strikes', { count: pitcher.strikes })}{pct ? ` · ${pct}` : ''}</span>
                    {pitcher.since && <span className="block text-muted">{t('pro.vivo.duel.since', { inning: ordinal(pitcher.since, lang) })}</span>}
                </p>
            </div>
            {line && (
                <div className="mt-2 grid grid-cols-[1.35fr_1fr_1fr_1fr_1fr] gap-1">
                    {(['ip', 'h', 'er', 'bb', 'k'] as const).map((key) => (
                        <Mini key={key} small value={line[key]} label={t(`pro.vivo.stat.${key}.short`)} title={t(`pro.vivo.stat.${key}.name`)} />
                    ))}
                </div>
            )}
            {/* El cansancio del Lite (los pitcheos ya van en el medidor de arriba) */}
            <FatigueMeter game={game} pitcherId={pitcher.ref.id} pitches={pitcher.pitches} starter={starter} showCount={false} className="mt-2.5" />

            {(usePrev || box?.season.era) && (
                <div className="mt-3 border-t border-line/10 pt-2.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-[1px] text-muted">
                        {usePrev ? t('pro.vivo.duel.seasonPrev', { season: seasonLabel(season!.season - 1, game.league), count: prev!.g }) : season ? t('pro.vivo.duel.seasonWithToday', { season: seasonLabel(season.season, game.league) }) : t('pro.vivo.duel.seasonWithTodayShort')}
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1">
                        <Mini value={usePrev ? prev!.era : box!.season.era} label={t('pro.vivo.duel.era')} title={t('pro.vivo.duel.eraName')} />
                        <Mini value={usePrev ? prev!.whip : (box?.season.whip ?? '—')} label="WHIP" title={t('pro.vivo.duel.whip')} />
                    </div>
                    {usePrev && <p className="mt-1.5 text-[11px] leading-snug text-muted">{t('pro.vivo.duel.noInningsYet', { season: seasonLabel(season!.season, game.league) })}</p>}
                </div>
            )}
            {tto ? (
                <Chip className="mt-2.5" tone={tto >= 3 ? 'warn' : 'neutral'}>
                    {t('pro.vivo.duel.tto', { n: ordinal(tto, lang) })}
                </Chip>
            ) : null}
        </article>
    );
};

const QueueItem: React.FC<{ game: GameDetail; person: PersonRef; label: string; team: GameDetail['away']; tone?: 'live' }> = ({ game, person, label, team, tone }) => {
    const { t } = useTranslation();
    const line = queueLine(game, person.id);
    return (
        <li className="flex min-w-0 items-center gap-2">
            <Avatar person={person} team={team} size={34} />
            <span className="min-w-0 leading-tight">
                <span className={`block truncate text-[10px] font-extrabold uppercase ${tone === 'live' ? 'text-[rgb(var(--pro-live))]' : 'text-accent-ink'}`}>{label}</span>
                <span className="block truncate text-[13px] font-extrabold">{shortName(person.name)}</span>
                {line && <span className="block text-[11px] text-muted">{t('pro.vivo.todayLine', { line: `${line.h}-${line.ab}` })}</span>}
            </span>
        </li>
    );
};

export const DuelBlock: React.FC<DuelBlockProps> = ({ game, pro }) => {
    const { t } = useTranslation();
    const { atBat } = atBatForZone(game);
    const between = game.inning?.state === 'Middle' || game.inning?.state === 'End';
    if (!atBat || between) return null;
    const batting = atBat.top ? game.away : game.home;
    const fielding = atBat.top ? game.home : game.away;
    const batter = batterSide(game, pro, atBat.batter, batting, t('pro.vivo.hbpCode'));
    const pitcher = pitcherSide(game, pro, atBat.pitcher, fielding);
    // La cola del PRO solo vale si es la de este bateador (las dos lecturas pueden ir desfasadas un turno)
    const offense = pro?.offense && pro.offense.batter?.id === atBat.batter.id ? pro.offense : null;
    const onDeck = offense?.onDeck ?? game.matchup?.onDeck ?? null;
    const inHole = offense?.inHole ?? null;

    return (
        <section aria-labelledby="pro-duel-title" className="space-y-3">
            <ModuleHeader id="pro-duel-title" title={t('pro.zona.duel')} />
            <div className="grid grid-cols-1 gap-2.5 min-[370px]:grid-cols-2">
                <BatterCard game={game} batter={batter} pitcherName={pitcher.ref.name} pitcherId={pitcher.ref.id} />
                <PitcherCard game={game} pro={pro} pitcher={pitcher} />
            </div>
            <ol className="grid grid-cols-1 gap-2 rounded-[22px] bg-surface p-3 shadow-card ring-1 ring-inset ring-line/[0.06] min-[370px]:grid-cols-3" aria-label={t('pro.vivo.queue')}>
                <QueueItem game={game} person={atBat.batter} label={t('pro.vivo.atBat')} team={batting} tone="live" />
                {onDeck && <QueueItem game={game} person={onDeck} label={t('pro.vivo.onDeck')} team={batting} />}
                {inHole && <QueueItem game={game} person={inHole} label={t('pro.vivo.inHole')} team={batting} />}
            </ol>
        </section>
    );
};
