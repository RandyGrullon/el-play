import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AtBat, GameDetail } from '../../../../types';
import { biggestLead, cumulativeRuns, inningLabel, ordinal } from '../../../../lib/pro/previa-final';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { Enter, MarkerBadge, ProSection, StepChart, withAlpha } from '../../kit';
import type { GamePro } from '../../../../lib/pro/juego';
import { resultText } from './text';

// Gráfica del marcador: escalones por entrada en los dos colores con un «HR» en cada entrada con jonrón.
// Al tocarlo se abre la jugada (foto, entrada, distancia, velocidad y ángulo). Debajo, la mayor ventaja.

export const ScoreChart: React.FC<{ game: GameDetail; pro?: GamePro }> = ({ game, pro }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const [open, setOpen] = useState<string | null>(null);
    const innings = Math.max(game.scheduledInnings || 9, game.linescore.length);
    const away = cumulativeRuns(game.linescore, 'away');
    const home = cumulativeRuns(game.linescore, 'home');
    const lead = biggestLead(game.linescore);
    const homers = game.atBats.filter((atBat) => atBat.event === 'home_run');
    // Un marcador por equipo y entrada (si hubo dos jonrones en la misma entrada, se ven los dos al tocarlo)
    const groups = new Map<string, AtBat[]>();
    for (const atBat of homers) {
        const key = `${atBat.top ? 'away' : 'home'}-${atBat.inning}`;
        groups.set(key, [...(groups.get(key) ?? []), atBat]);
    }
    const markers = [...groups.entries()].map(([key, list]) => ({
        seriesId: key.split('-')[0],
        inning: list[0].inning,
        badge: 'HR',
        name: t('pro.final.score.hrMarker', { names: list.map((atBat) => atBat.batter.name).join(', '), inning: inningLabel(list[0].inning, list[0].top, lang) }),
        onSelect: () => setOpen((value) => (value === key ? null : key))
    }));
    const shown = open ? groups.get(open) ?? [] : [];

    return (
        <ProSection title={t('pro.final.score.title')} aside={<span className="hidden min-[360px]:inline">{t('pro.final.score.aside')}</span>}>
            <div className="mb-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-bold">
                {(['away', 'home'] as const).map((side) => (
                    <span key={side} className="inline-flex items-center gap-1.5">
                        <span className="h-[3px] w-4 rounded-sm" style={{ background: game[side].color }} />
                        {`${game[side].abbrev} ${game[side].runs}`}
                    </span>
                ))}
                {markers.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-muted">
                        <MarkerBadge color="rgb(var(--gold))">HR</MarkerBadge>
                        {t('pro.final.score.tapHr')}
                    </span>
                )}
            </div>
            <StepChart
                innings={innings}
                height={180}
                series={[
                    { id: 'away', name: game.away.abbrev, color: game.away.color, values: away },
                    { id: 'home', name: game.home.abbrev, color: game.home.color, values: home }
                ]}
                markers={markers}
                label={t('pro.final.score.aria', { away: game.away.abbrev, awayList: away.join(', '), home: game.home.abbrev, homeList: home.join(', ') })}
            />
            <div className="mt-2.5 min-h-16" aria-live="polite">
                {shown.length ? (
                    <div className="flex flex-col gap-2">
                        {shown.map((atBat) => {
                            const side = atBat.top ? 'away' : 'home';
                            const hit = atBat.pitches.find((pitch) => pitch.hit)?.hit;
                            const result = resultText(game, pro, atBat, t);
                            return (
                                <Enter key={atBat.i} className="flex items-center gap-2.5 rounded-2xl border-l-[3px] border-[rgb(var(--gold))] bg-raised px-3 py-2.5">
                                    <PlayerPhoto personId={atBat.batter.id} name={atBat.batter.name} size={40} background={withAlpha(game[side].color, 0.2)} team={game[side]} />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[10px] font-extrabold uppercase tracking-[1px] text-muted">{inningLabel(atBat.inning, atBat.top, lang)}</p>
                                        <p className="text-[13px] font-extrabold leading-snug">
                                            {t('pro.final.score.hrOf', { batter: atBat.batter.name })}
                                            {result && <span className="font-semibold text-muted"> · {result}</span>}
                                        </p>
                                        {hit && (hit.dist || hit.ev) && (
                                            <p className="font-condensed text-sm font-bold tabular-nums">
                                                {[hit.dist ? t('pro.final.score.feet', { value: hit.dist }) : null, hit.ev ? `${hit.ev} mph` : null, hit.la !== null && hit.la !== undefined ? `${hit.la}°` : null].filter(Boolean).join(' · ')}
                                            </p>
                                        )}
                                    </div>
                                </Enter>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex min-h-16 items-center justify-between gap-2.5 rounded-2xl border border-line/10 px-3 py-2.5">
                        <span className="text-xs font-semibold leading-snug text-muted">{markers.length ? t('pro.final.score.hint') : t('pro.final.score.noHr')}</span>
                        {lead && (
                            <span className="shrink-0 text-right">
                                <span className="block text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.final.score.biggest')}</span>
                                <span className="inline-flex items-center gap-1 font-condensed text-xl font-extrabold tabular-nums">
                                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: game[lead.side].color }} />
                                    {`+${lead.lead}`}
                                </span>
                                <span className="text-[11px] font-semibold text-muted"> {t('pro.final.score.inInning', { team: game[lead.side].abbrev, inning: ordinal(lead.inning, lang, 'f') })}</span>
                            </span>
                        )}
                    </div>
                )}
            </div>
        </ProSection>
    );
};
