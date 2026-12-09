import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { CountUp, Enter, GrowBar, ModuleHeader, shortName } from '../kit';
import { countedEntry, pickPoints, playerScore, rulesOf, teamPoints, type DayEntry, type FantasyDay, type FantasyPlayer } from '../../../lib/fantasy';
import { idealTeam, pointParts, round1, surname } from '../../../lib/pro/fantasy';
import { credits } from '../../fantasy/fantasyUi';
import { Num, PartChips, fmtPts } from './bits';

interface IdealDayProps {
    day: FantasyDay;
    entry: DayEntry;
    /** «Ayer · día terminado» o «Día terminado» */
    title: string;
    dateName: string;
    onInfo: (player: FantasyPlayer) => void;
}

const Column: React.FC<{ title: string; players: FantasyPlayer[]; entry: { lineup: number[]; captain: number | null }; common: Set<number>; day: FantasyDay; onInfo: (player: FantasyPlayer) => void; offset: number }> = ({
    title,
    players,
    entry,
    common,
    day,
    onInfo,
    offset
}) => {
    const { t } = useTranslation();
    const times = rulesOf(day).captain;
    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{title}</p>
            <ul className="flex flex-col gap-1.5">
                {players.map((player, index) => {
                    const team = day.teams[player.teamId];
                    const captain = entry.captain === player.id;
                    const score = playerScore(entry as DayEntry, player, times);
                    return (
                        <Enter as="li" key={player.id} index={offset + index * 2} step={40}>
                            <button
                                type="button"
                                onClick={() => onInfo(player)}
                                aria-label={`${player.name}${captain ? `, ${t('fantasy.captain')}` : ''}: ${fmtPts(score)} ${t('pro.fantasy.pts')}${common.has(player.id) ? `, ${t('pro.fantasy.ideal.both')}` : ''}`}
                                className={`flex h-12 w-full min-w-0 items-center gap-2 rounded-2xl px-1.5 text-left ${common.has(player.id) ? 'bg-[rgb(var(--pro-up)/0.12)]' : ''}`}
                            >
                                <span className="relative shrink-0">
                                    <PlayerPhoto personId={player.id} name={player.name} size={36} team={team ? { id: team.id, logo: team.logo, color: team.color } : null} />
                                    {captain && <Crown className="absolute -left-1 -top-1.5 h-3.5 w-3.5 text-[rgb(var(--gold))]" aria-hidden="true" />}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-[12px] font-bold min-[360px]:text-[13px]">{shortName(player.name)}</span>
                                <Num className={`shrink-0 text-lg ${score < 0 ? 'text-[rgb(var(--pro-down))]' : ''}`}>{fmtPts(score)}</Num>
                            </button>
                        </Enter>
                    );
                })}
            </ul>
        </div>
    );
};

// «Tu equipo vs el ideal»: con el día terminado, tus puntos (los del equipo que cuenta, el mismo número de la tabla)
// contra el mejor equipo posible con las mismas reglas (máximo por equipo, créditos del día si los hay y la corona),
// tu mejor bateador con su desglose y lo que te faltó por la corona.
export const IdealDay: React.FC<IdealDayProps> = ({ day, entry, title, dateName, onInfo }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const ideal = useMemo(() => idealTeam(day), [day]);
    const mine = entry.lineup.map((id) => day.players.find((player) => player.id === id)).filter((player): player is FantasyPlayer => !!player);
    if (!ideal || !mine.length) return null;
    const rules = rulesOf(day);
    const counted = countedEntry(day, entry);
    const team = teamPoints(day, counted);
    const picks = pickPoints(day, counted);
    const share = ideal.total > 0 ? Math.max(0, Math.min(1, team / ideal.total)) : 0;
    const idealEntry = { lineup: ideal.players.map((player) => player.id), captain: ideal.captain?.id ?? null };
    const common = new Set(mine.filter((player) => idealEntry.lineup.includes(player.id)).map((player) => player.id));
    const ordered = [...mine].sort((a, b) => playerScore(entry, b, rules.captain) - playerScore(entry, a, rules.captain) || a.id - b.id);
    const bestBatter = mine.filter((player) => player.role === 'B').sort((a, b) => b.points - a.points)[0];
    const best = [...mine].sort((a, b) => b.points - a.points)[0];
    const captain = mine.find((player) => player.id === entry.captain) ?? null;
    const lost = best && (!captain || best.points > captain.points) ? round1((best.points - (captain?.points ?? 0)) * (rules.captain - 1)) : 0;
    const parts = bestBatter ? pointParts(bestBatter, rules.scoring) : [];
    const x = credits(rules.captain, lang);
    const how =
        rules.budget !== null
            ? t('pro.fantasy.credits.idealHow', { count: ideal.pool, n: rules.perTeam, budget: credits(rules.budget, lang), x })
            : t('pro.fantasy.ideal.how', { count: ideal.pool, n: rules.perTeam, x });

    return (
        <section aria-labelledby="fantasy-pro-ideal" className="flex flex-col gap-3">
            <ModuleHeader id="fantasy-pro-ideal" title={title} aside={dateName} />
            <div className="flex flex-col gap-3.5 rounded-card bg-surface p-4 shadow-card">
                <div className="flex flex-col gap-1">
                    <h3 className="m-0 text-[22px] font-black leading-tight tracking-[-0.5px]">{t('pro.fantasy.ideal.title')}</h3>
                    <p className="m-0 text-[13px] leading-snug text-muted">{how}</p>
                </div>
                <div className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="flex items-baseline gap-1.5">
                            <Num className="text-[34px]">
                                <CountUp value={team} format={(value) => fmtPts(value)} />
                            </Num>
                            <span className="text-sm text-muted">{t('pro.fantasy.ideal.of')}</span>
                            <Num className="text-[26px] text-muted">{fmtPts(ideal.total)}</Num>
                        </span>
                        <Num className="text-xl text-muted">{Math.round(share * 100)}%</Num>
                    </div>
                    <GrowBar value={share} color="var(--pro-gradient)" className="h-2.5" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                    <Column title={t('pro.fantasy.ideal.yours', { pts: fmtPts(team) })} players={ordered} entry={entry} common={common} day={day} onInfo={onInfo} offset={0} />
                    <Column title={t('pro.fantasy.ideal.ideal', { pts: fmtPts(ideal.total) })} players={ideal.players} entry={idealEntry} common={common} day={day} onInfo={onInfo} offset={1} />
                </div>
                {bestBatter && parts.length > 0 && (
                    <div className="flex flex-col gap-2 rounded-2xl bg-raised p-3">
                        <p className="m-0 text-[13px] font-bold">{t('pro.fantasy.ideal.bestBatter', { name: surname(bestBatter.name) })}</p>
                        <PartChips
                            parts={parts}
                            extra={
                                <li className="inline-flex h-[22px] items-center rounded-full bg-[rgb(var(--pro-up)/0.14)] px-2 text-[10px] font-bold text-[rgb(var(--pro-up))]">= {fmtPts(bestBatter.points)}</li>
                            }
                        />
                    </div>
                )}
                <p className="m-0 text-[13px] leading-snug text-muted">
                    {best && lost > 0 ? (
                        captain ? (
                            <>
                                {t('pro.fantasy.ideal.captainSwap', { best: surname(best.name), captain: surname(captain.name) })} <b className="text-[rgb(var(--pro-warn))]">{t('pro.fantasy.ideal.more', { pts: fmtPts(lost) })}</b>.
                            </>
                        ) : (
                            <>
                                {t('pro.fantasy.ideal.noCaptain', { best: surname(best.name) })} <b className="text-[rgb(var(--pro-warn))]">{t('pro.fantasy.ideal.more', { pts: fmtPts(lost) })}</b>.
                            </>
                        )
                    ) : captain ? (
                        t('pro.fantasy.ideal.captainBest', { captain: surname(captain.name) })
                    ) : null}{' '}
                    {t('pro.fantasy.ideal.picks', { pts: fmtPts(picks) })} {t('pro.fantasy.ideal.day')} <b className="text-ink">{fmtPts(team + picks)} {t('pro.fantasy.pts')}</b>.
                </p>
            </div>
        </section>
    );
};
