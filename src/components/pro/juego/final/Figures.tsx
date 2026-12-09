import React from 'react';
import { useTranslation } from 'react-i18next';
import { Share2 } from 'lucide-react';
import type { Decision, GameDetail, TopPerformer } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { sideOfTeam, type Side } from '../../../../lib/pro/previa-final';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { CountUp, Gauge, ProSection, shortName, withAlpha } from '../../kit';
import { deepTone } from '../previa/shared';

// Figuras del juego con el gameScore de MLB en medidor circular (sus 3 topPerformers) y la franja de decisiones
// G / P / SV con récord y EFE. Tocar una figura abre su imagen para compartir (la del Lite).

/** Línea del box del Lite como figura para compartir */
export const performerOf = (game: GameDetail, id: number, teamId: number | null, kind: 'pitcher' | 'hitter'): TopPerformer | null => {
    const side = sideOfTeam(game, teamId) ?? (game.box.away.pitchers.some((line) => line.id === id) || game.box.away.batters.some((line) => line.id === id) ? 'away' : 'home');
    const team = game[side];
    if (kind === 'pitcher') {
        const line = game.box[side].pitchers.find((item) => item.id === id);
        return line ? { kind: 'pitcher', teamId: team.id, ...line } : null;
    }
    const line = game.box[side].batters.find((item) => item.id === id);
    return line ? { kind: 'hitter', teamId: team.id, ...line } : null;
};

const statLine = (performer: TopPerformer | null, t: ReturnType<typeof useTranslation>['t']) => {
    if (!performer) return ['', ''];
    if (performer.kind === 'pitcher') return [t('pro.final.figures.pitcher1', { ip: performer.ip, k: performer.k }), t('pro.final.figures.pitcher2', { r: performer.r, bb: performer.bb })];
    const first = [`${performer.h}-${performer.ab}`, performer.hr ? (performer.hr > 1 ? `${performer.hr} HR` : 'HR') : null, performer.rbi ? t('pro.final.figures.rbi', { count: performer.rbi }) : null].filter(Boolean).join(' · ');
    const second = [performer.bb ? `${performer.bb} BB` : null, performer.r ? t('pro.final.figures.runs', { count: performer.r }) : null, performer.k ? `${performer.k} K` : null].filter(Boolean).join(' · ');
    return [first, second];
};

const TONES = {
    up: { className: 'bg-[rgb(var(--pro-up)/0.15)]', color: deepTone('pro-up') },
    down: { className: 'bg-[rgb(var(--pro-down)/0.15)]', color: deepTone('pro-down') },
    none: { className: 'bg-raised', color: undefined }
};

const DecisionSlot: React.FC<{ tag: string; tone: keyof typeof TONES; person: Decision | null; side: Side | null; game: GameDetail; extra: string; empty: string; emptySub: string }> = ({ tag, tone, person, side, game, extra, empty, emptySub }) => (
    <div className="flex min-w-0 items-center gap-2">
        {person && side ? (
            <PlayerPhoto personId={person.id} name={person.name} size={34} background={withAlpha(game[side].color, 0.2)} team={game[side]} />
        ) : (
            <span aria-hidden="true" className="h-[34px] w-[34px] shrink-0 rounded-full border-2 border-dashed border-line/25" />
        )}
        <div className="min-w-0">
            <span className={`inline-block rounded-md px-1.5 font-condensed text-xs font-extrabold ${TONES[tone].className}`} style={{ color: TONES[tone].color }}>
                {tag}
            </span>
            <p className="mt-0.5 break-words text-xs font-extrabold leading-tight">{person ? shortName(person.name) : empty}</p>
            <p className="font-condensed text-[13px] font-semibold tabular-nums text-muted">{person ? extra : emptySub}</p>
        </div>
    </div>
);

export const Figures: React.FC<{ game: GameDetail; pro?: GamePro; onSharePerformer: (performer: TopPerformer) => void }> = ({ game, pro, onSharePerformer }) => {
    const { t } = useTranslation();
    // gameScore de MLB (sus 3); si aún no llegan los extras, las figuras del Lite sin medidor
    const list = pro?.topPerformers?.length
        ? pro.topPerformers.map((item) => ({ id: item.id, teamId: item.teamId, name: item.name, gs: item.gameScore, kind: item.type === 'hitter' ? ('hitter' as const) : ('pitcher' as const) }))
        : game.topPerformers.map((item) => ({ id: item.id, teamId: item.teamId, name: item.name, gs: null as number | null, kind: item.kind }));
    const winner = game.home.isWinner ? game.home : game.away;
    const loser = winner === game.home ? game.away : game.home;
    const { winner: win, loser: loss, save } = game.decisions;
    const sideOf = (person: Decision | null) =>
        person ? (game.box.away.pitchers.some((line) => line.id === person.id) ? 'away' : game.box.home.pitchers.some((line) => line.id === person.id) ? 'home' : null) : null;
    const record = (person: Decision | null) => (person && person.wins !== null ? `${person.wins}-${person.losses ?? 0}${person.era ? ` · ${person.era}` : ''}` : person?.era ?? '');

    if (!list.length && !win) return null;

    return (
        <ProSection title={t('pro.final.figures.title')} aside={pro?.topPerformers?.length ? <span className="hidden min-[360px]:inline">{t('pro.final.figures.aside')}</span> : undefined}>
            {list.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                    {list.slice(0, 3).map((item) => {
                        const performer = performerOf(game, item.id, item.teamId, item.kind);
                        const side = sideOfTeam(game, item.teamId) ?? 'away';
                        const team = game[side];
                        const [first, second] = statLine(performer, t);
                        const name = item.name.includes(',') ? item.name.split(',').reverse().join(' ').trim() : item.name;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                disabled={!performer}
                                onClick={() => performer && onSharePerformer(performer)}
                                aria-label={t('pro.final.figures.share', { name })}
                                className="relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-raised px-1.5 py-3 text-center"
                            >
                                <Share2 aria-hidden="true" className="absolute right-2 top-2 h-3.5 w-3.5 text-muted" />
                                <PlayerPhoto personId={item.id} name={name} size={52} background={withAlpha(team.color, 0.2)} team={team} />
                                <span className="mt-0.5 w-full break-words text-xs font-extrabold leading-tight">{name}</span>
                                <span className="min-h-7 text-[11px] font-semibold leading-tight text-muted">
                                    {first}
                                    {second && (
                                        <>
                                            <br />
                                            {second}
                                        </>
                                    )}
                                </span>
                                {item.gs !== null && (
                                    <Gauge value={item.gs} max={100} size={70} thickness={6} color={team.color} label={t('pro.final.figures.gsAria', { value: item.gs })}>
                                        <CountUp value={item.gs} className="font-condensed text-[26px] font-extrabold leading-[0.9]" />
                                        <span className="text-[10px] font-extrabold tracking-[0.8px] text-muted">GS</span>
                                    </Gauge>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
            {win && (
                <div className={`grid grid-cols-1 gap-2 min-[360px]:grid-cols-3 ${list.length ? 'mt-3 border-t border-line/10 pt-3' : ''}`}>
                    <DecisionSlot tag={t('summary.win')} tone="up" person={win} side={sideOf(win)} game={game} extra={record(win)} empty="" emptySub="" />
                    <DecisionSlot tag={t('summary.loss')} tone="down" person={loss} side={sideOf(loss)} game={game} extra={record(loss)} empty={t('pro.final.figures.none')} emptySub="" />
                    <DecisionSlot
                        tag="SV"
                        tone="none"
                        person={save}
                        side={sideOf(save)}
                        game={game}
                        extra={save?.saves !== null && save?.saves !== undefined ? t('summary.saves', { count: save.saves }) : ''}
                        empty={t('pro.final.figures.noSave')}
                        emptySub={t('pro.final.figures.wonBy', { count: winner.runs - loser.runs })}
                    />
                </div>
            )}
        </ProSection>
    );
};
