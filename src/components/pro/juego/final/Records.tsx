import React from 'react';
import { useTranslation } from 'react-i18next';
import { Flame, Repeat, Ruler, Timer, Zap, Target } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { eventName, pitchTypeName } from '../../../../lib/baseball';
import { ordinal, reliefStrikeouts, sideOfTeam } from '../../../../lib/pro/previa-final';
import { TeamLogo } from '../../../ui/TeamLogo';
import { CountUp, GrowBar, ProSection, lastName, shortName } from '../../kit';

// Récords del juego (calculados del feed: MLB no los manda para LIDOM): pitcheo más rápido, batazo más largo y más
// duro, turno más largo, más ponches de un relevista y el ritmo entre pitcheos de cada lanzador.

const Tile: React.FC<{ icon: React.ReactNode; value: number; digits?: number; unit: string; label: string; detail: string }> = ({ icon, value, digits = 0, unit, label, detail }) => (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl bg-raised p-3">
        <span className="text-[rgb(var(--pro-warn))]">{icon}</span>
        <span className="mt-0.5 flex items-baseline gap-1">
            <CountUp value={value} format={(n) => n.toFixed(digits)} className="font-condensed text-[32px] font-extrabold leading-[0.9] tabular-nums" />
            <span className="text-xs font-bold text-muted">{unit}</span>
        </span>
        <span className="text-[11px] font-extrabold uppercase leading-tight tracking-[1px] text-muted">{label}</span>
        <span className="text-xs font-semibold leading-snug">{detail}</span>
    </div>
);

export const Records: React.FC<{ game: GameDetail; pro: GamePro }> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const name = (id: number | null | undefined) => (id ? pro.players?.[String(id)]?.name ?? '' : '');
    const teamOf = (id: number | null | undefined) => {
        const teamId = id ? pro.players?.[String(id)]?.teamId : null;
        const side = sideOfTeam(game, teamId);
        return side ? game[side] : null;
    };
    const atBat = (i: number) => game.atBats.find((item) => item.i === i);
    const icon = 'h-[18px] w-[18px]';
    const { fastest, hardest, longest, longestPA } = pro.records;
    const relief = reliefStrikeouts(game);
    const tiles: React.ReactNode[] = [];

    if (fastest) {
        const turn = atBat(fastest.i);
        tiles.push(
            <Tile
                key="fastest"
                icon={<Zap className={icon} aria-hidden="true" />}
                value={fastest.mph}
                digits={1}
                unit="mph"
                label={t('pro.final.records.fastest')}
                detail={t('pro.final.records.fastestDetail', {
                    pitcher: name(fastest.pitcher),
                    team: teamOf(fastest.pitcher)?.abbrev ?? '',
                    pitch: pitchTypeName({ type: fastest.type, typeDesc: null }, lang).toLowerCase(),
                    batter: turn ? lastName(turn.batter.name) : '',
                    inning: turn ? ordinal(turn.inning, lang, 'f') : ''
                })}
            />
        );
    }
    if (longest) {
        const turn = atBat(longest.i);
        tiles.push(
            <Tile
                key="longest"
                icon={<Ruler className={icon} aria-hidden="true" />}
                value={longest.dist}
                unit={t('pro.final.records.feet')}
                label={t(longest.event === 'home_run' ? 'pro.final.records.longestHr' : 'pro.final.records.longest')}
                detail={t('pro.final.records.hitDetail', { batter: lastName(name(longest.batter)), event: turn ? eventName(turn, lang).toLowerCase() : '', inning: turn ? ordinal(turn.inning, lang, 'f') : '' })}
            />
        );
    }
    if (hardest) {
        const turn = atBat(hardest.i);
        tiles.push(
            <Tile
                key="hardest"
                icon={<Flame className={icon} aria-hidden="true" />}
                value={hardest.ev}
                digits={1}
                unit="mph"
                label={t('pro.final.records.hardest')}
                detail={t('pro.final.records.hitDetail', { batter: lastName(name(hardest.batter)), event: turn ? eventName(turn, lang).toLowerCase() : '', inning: turn ? ordinal(turn.inning, lang, 'f') : '' })}
            />
        );
    }
    if (longestPA) {
        const turn = atBat(longestPA.i);
        tiles.push(
            <Tile
                key="pa"
                icon={<Repeat className={icon} aria-hidden="true" />}
                value={longestPA.pitches}
                unit={t('pro.final.records.pitches')}
                label={t('pro.final.records.longestPa')}
                detail={t('pro.final.records.paDetail', {
                    batter: lastName(name(longestPA.batter)),
                    pitcher: lastName(name(longestPA.pitcher)),
                    inning: turn ? ordinal(turn.inning, lang, 'f') : '',
                    event: turn ? eventName(turn, lang).toLowerCase() : ''
                })}
            />
        );
    }
    if (relief) {
        tiles.push(
            <Tile
                key="relief"
                icon={<Target className={icon} aria-hidden="true" />}
                value={relief.k}
                unit="K"
                label={t('pro.final.records.reliefK')}
                detail={t('pro.final.records.reliefDetail', { pitcher: name(relief.id) || relief.name, team: game[relief.side].abbrev, ip: relief.ip })}
            />
        );
    }

    const pace = pro.pace.filter((item) => item.n >= 10).sort((a, b) => a.sec - b.sec);
    const slowest = Math.max(1, ...pace.map((item) => item.sec));

    if (!tiles.length && !pace.length) return null;

    return (
        <ProSection title={t('pro.final.records.title')}>
            {tiles.length > 0 && <div className="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">{tiles}</div>}
            {pace.length > 0 && (
                <div className={`rounded-2xl bg-raised p-3 ${tiles.length ? 'mt-2' : ''}`}>
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1px] text-muted">
                        <Timer className="h-4 w-4" aria-hidden="true" />
                        {t('pro.final.records.pace')}
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5" aria-label={t('pro.final.records.pace')}>
                        {pace.map((item, index) => {
                            const team = teamOf(item.id);
                            return (
                                <li key={item.id} className="grid grid-cols-[minmax(92px,112px)_minmax(0,1fr)_48px] items-center gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
                                        {team && (
                                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white">
                                                <TeamLogo team={team} size={13} />
                                            </span>
                                        )}
                                        <span className="truncate">{shortName(name(item.id))}</span>
                                    </span>
                                    <GrowBar value={item.sec / slowest} color={team?.color} index={index} className="h-2" />
                                    <span className="text-right font-condensed text-sm font-bold tabular-nums">{`${item.sec.toFixed(1)} s`}</span>
                                </li>
                            );
                        })}
                    </ul>
                    <p className="mt-2 text-[11px] leading-snug text-muted">{t('pro.final.records.paceNote')}</p>
                </div>
            )}
        </ProSection>
    );
};
