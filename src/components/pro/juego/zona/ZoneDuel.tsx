import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AtBat, GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { seasonLabel } from '../../../../lib/format';
import { useSeasonContext } from '../../../../lib/pro/vivo';
import { Chip, Gauge, GradientCard, LiveDot, ModuleHeader, shortName, lastName } from '../../kit';
import { Avatar, CountDots, sidesOf } from '../vivo/parts';
import { batterSide, pitcherSide, queueLine } from '../vivo/duel';
import { PaChips } from '../vivo/PaChips';

// Duelo arriba de la hoja de zona: lanzador contra bateador con lo de hoy (pitcheos, H-VB, turnos), la línea del
// lanzador, el conteo con los corredores y quién viene en espera.

interface ZoneDuelProps {
    game: GameDetail;
    pro?: GamePro;
    atBat: AtBat;
}

export const ZoneDuel: React.FC<ZoneDuelProps> = ({ game, pro, atBat }) => {
    const { t } = useTranslation();
    const live = game.state === 'live' && !atBat.complete;
    const { batting, fielding } = sidesOf(game, atBat.top);
    const batter = batterSide(game, pro, atBat.batter, batting, t('pro.vivo.hbpCode'));
    const pitcher = pitcherSide(game, pro, atBat.pitcher, fielding);
    const pitcherSeason = useSeasonContext(pitcher.ref.id, game.league, game.gamePk);
    const hand = (value: string | null, kind: 'bats' | 'throws') => (value ? t(`pro.vivo.hand.${kind}.${value}`, { defaultValue: value }) : null);
    // La cola del PRO solo vale si es la de este bateador (las dos lecturas pueden ir desfasadas un turno)
    const offense = pro?.offense && pro.offense.batter?.id === atBat.batter.id ? pro.offense : null;
    const onDeck = live ? (offense?.onDeck ?? game.matchup?.onDeck ?? null) : null;
    const onDeckPlayer = onDeck ? pro?.players?.[String(onDeck.id)] : null;
    const onDeckLine = onDeck ? queueLine(game, onDeck.id) : null;
    const line = pitcher.line;
    const prev = pitcherSeason?.previous?.pitching;
    // Sin entradas esta temporada antes de hoy se muestra la anterior; si no, la de ahora con hoy (box de MLB)
    const seasonText = !pitcherSeason
        ? null
        : pitcherSeason.gamesBefore === 0 && prev
          ? t('pro.zona.seasonPrev', { name: lastName(pitcher.ref.name), season: seasonLabel(pitcherSeason.season - 1, game.league), era: prev.era, whip: prev.whip, ip: prev.ip })
          : pitcher.box?.season.era
            ? t('pro.zona.seasonNow', { name: lastName(pitcher.ref.name), season: seasonLabel(pitcherSeason.season, game.league), era: pitcher.box.season.era, whip: pitcher.box.season.whip ?? '—', ip: pitcher.box.season.ip ?? '—' })
            : null;
    const runners = (['first', 'second', 'third'] as const).filter((base) => game.runners[base] && live);

    const person = (who: 'pitcher' | 'batter') => {
        const data = who === 'pitcher' ? pitcher : batter;
        const number = data.player?.number ?? (who === 'batter' ? batter.box?.number : pitcher.box?.number) ?? null;
        const parts = [
            number ? `#${number}` : null,
            who === 'pitcher' ? hand(pitcher.hand, 'throws') : hand(batter.side, 'bats'),
            who === 'batter' ? (batter.box?.pos ?? batter.line?.pos ?? null) : null,
            data.team.abbrev
        ].filter(Boolean);
        return (
            <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${who === 'batter' ? 'items-end text-right' : ''}`}>
                <Avatar person={data.ref} team={data.team} size={56} />
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1px] text-muted">
                    {who === 'batter' && live && <LiveDot size={6} />}
                    {t(who === 'pitcher' ? 'pro.vivo.pitching' : 'pro.vivo.atBat')}
                </p>
                <p className="w-full text-[17px] font-black leading-tight tracking-[-0.3px] [overflow-wrap:anywhere]">{data.ref.name}</p>
                <p className="w-full truncate text-xs font-semibold text-muted">{parts.join(' · ')}</p>
            </div>
        );
    };

    return (
        <GradientCard aria-label={t('pro.zona.duel')} innerClassName="p-4 space-y-3">
            <ModuleHeader title={t('pro.zona.duel')} aside={live ? <Chip tone="live" icon={<LiveDot size={6} />}>{t('pro.zona.liveTurn')}</Chip> : <Chip>{t('pro.zona.lastTurn')}</Chip>} />
            <div className="flex items-start gap-2">
                {person('pitcher')}
                <span aria-hidden="true" className="mt-4 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-extrabold text-muted">
                    vs
                </span>
                {person('batter')}
            </div>

            <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2.5 rounded-2xl bg-raised p-2.5">
                    <Gauge value={pitcher.pitches} max={100} size={48} thickness={5} color="rgb(var(--strike))" label={t('pro.zona.pitchesToday', { count: pitcher.pitches })}>
                        <span className="font-condensed text-lg font-extrabold tabular-nums">{pitcher.pitches}</span>
                    </Gauge>
                    <span className="min-w-0 text-xs leading-tight">
                        <b className="block text-[13px]">{t('pro.zona.pitchesTodayShort')}</b>
                        <span className="text-muted">{t('pro.zona.strikes', { count: pitcher.strikes })}</span>
                    </span>
                </div>
                <div className="min-w-0 rounded-2xl bg-raised p-2.5">
                    <p className="flex items-baseline gap-1.5">
                        <span className="font-condensed text-[26px] font-extrabold leading-none tabular-nums">{batter.line ? `${batter.line.h}-${batter.line.ab}` : '—'}</span>
                        <span className="text-xs font-bold text-muted">{t('pro.vivo.today')}</span>
                    </p>
                    <PaChips pas={batter.pas} className="mt-1.5" />
                </div>
            </div>

            {line && (
                <div className="rounded-2xl bg-raised px-3 py-2">
                    <table className="w-full text-center tabular-nums">
                        <caption className="sr-only">{t('pro.zona.pitcherToday', { name: pitcher.ref.name })}</caption>
                        <thead>
                            <tr className="text-[11px] font-bold uppercase text-muted">
                                <th scope="col" className="w-[30%] text-left font-bold normal-case">
                                    {t('pro.zona.todayOf', { name: lastName(pitcher.ref.name) })}
                                </th>
                                {['ip', 'h', 'r', 'er', 'bb', 'k'].map((key) => (
                                    <th key={key} scope="col" className="font-bold">
                                        <abbr title={t(`pro.vivo.stat.${key}.name`)} className="no-underline">
                                            {t(`pro.vivo.stat.${key}.short`)}
                                        </abbr>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="font-condensed text-xl font-extrabold">
                                <td aria-hidden="true" />
                                <td>{line.ip}</td>
                                <td>{line.h}</td>
                                <td>{line.r}</td>
                                <td>{line.er}</td>
                                <td>{line.bb}</td>
                                <td>{line.k}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            )}
            {seasonText && <p className="text-xs text-muted">{seasonText}</p>}

            {live && (
                <div className="space-y-3 rounded-2xl bg-raised p-3">
                    <div className="flex items-center gap-3">
                        <span className="font-condensed text-[34px] font-extrabold leading-none tabular-nums">
                            {game.count.balls}-{game.count.strikes}
                        </span>
                        <CountDots balls={game.count.balls} strikes={game.count.strikes} outs={game.count.outs} />
                        <ul className="ml-auto min-w-0 space-y-0.5 text-right text-xs font-bold">
                            {runners.length ? (
                                runners.map((base) => (
                                    <li key={base} className="truncate">
                                        {t(`pro.vivo.base.${base}`)} <span className="font-extrabold">{shortName(game.runners[base]!.name, true)}</span>
                                    </li>
                                ))
                            ) : (
                                <li className="text-muted">{t('pro.vivo.basesEmpty')}</li>
                            )}
                        </ul>
                    </div>
                    {onDeck && (
                        <div className="flex items-center gap-2.5 border-t border-line/10 pt-3">
                            <Avatar person={onDeck} team={batting} size={36} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-[11px] font-extrabold uppercase tracking-[1px] text-accent-ink">{t('pro.vivo.onDeck')}</span>
                                <span className="block truncate text-sm font-extrabold">
                                    {onDeck.name}
                                    {onDeckPlayer?.pos ? <span className="font-semibold text-muted"> · {onDeckPlayer.pos}</span> : null}
                                </span>
                            </span>
                            {onDeckLine && (
                                <span className="text-right leading-none">
                                    <span className="block font-condensed text-xl font-extrabold tabular-nums">
                                        {onDeckLine.h}-{onDeckLine.ab}
                                    </span>
                                    <span className="text-[11px] text-muted">{t('pro.vivo.today')}</span>
                                </span>
                            )}
                        </div>
                    )}
                </div>
            )}
        </GradientCard>
    );
};
