import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, PitcherLine } from '../../../../types';
import type { GamePro, ProPitcher } from '../../../../lib/pro/juego';
import { pitcherSpans, situationBefore, strikePct, type PitcherSpan, type Side } from '../../../../lib/pro/previa-final';
import { TeamLogo } from '../../../ui/TeamLogo';
import { GrowBar, MOTION_MS, ProSection, motionStyle, shortName, useInView, useMotion } from '../../kit';
import { basesText } from './text';

// Informe de pitcheo: Game Score de cada abridor, el bullpen como barras por las entradas que lanzó cada uno
// (desde el out en que entró), pitcheos-strikes de cada lanzador y los corredores heredados que anotaron.

const pitcherName = (pro: GamePro | undefined, line: PitcherLine | undefined, id: number) => shortName(pro?.players?.[String(id)]?.name ?? line?.name ?? '');

const StarterCard: React.FC<{ game: GameDetail; pro: GamePro; side: Side; pitcher: ProPitcher }> = ({ game, pro, side, pitcher }) => {
    const { t } = useTranslation();
    const team = game[side];
    const line = game.box[side].pitchers.find((item) => item.id === pitcher.id);
    const full = pro.players?.[String(pitcher.id)]?.name ?? line?.name ?? '';
    const runs = line ? (line.r !== line.er ? t('pro.final.report.runsEarned', { r: line.r, er: line.er }) : t('pro.final.report.runs', { r: line.r })) : null;
    const pct = strikePct(pitcher.np, pitcher.st);
    return (
        <div className="flex min-w-0 flex-col gap-1.5 rounded-2xl bg-raised p-3">
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[1px] text-muted">
                <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-white">
                    <TeamLogo team={team} size={14} />
                </span>
                {t('pro.final.report.starter', { team: team.abbrev })}
            </span>
            <p className="text-sm font-extrabold leading-tight">{full}</p>
            {pitcher.gs !== null && (
                <>
                    <span className="flex items-baseline gap-1.5">
                        <span className="font-condensed text-[32px] font-extrabold leading-[0.9] tabular-nums">{pitcher.gs}</span>
                        <span className="text-[11px] font-extrabold tracking-[0.8px] text-muted">GAME SCORE</span>
                    </span>
                    <GrowBar value={Math.max(0, pitcher.gs) / 100} color={team.color} className="h-1.5" />
                </>
            )}
            {line && (
                <p className="font-condensed text-sm font-semibold leading-snug tabular-nums">
                    {[`${line.ip} IP`, `${line.h} H`, runs, `${line.bb} BB`, `${line.k} K`, line.hr ? `${line.hr} HR` : null].filter(Boolean).join(' · ')}
                </p>
            )}
            <p className="text-xs leading-snug text-muted">
                {[
                    pitcher.np !== null ? t('pro.final.report.pitches', { count: pitcher.np }) : null,
                    pitcher.st !== null && pct !== null ? t('pro.final.report.strikes', { count: pitcher.st, pct }) : null,
                    pitcher.bf !== null ? t('pro.final.report.faced', { count: pitcher.bf }) : null
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
        </div>
    );
};

const SpanRow: React.FC<{ span: PitcherSpan; name: string; ip: string; ps: string; innings: number; color: string; index: number; seen: boolean }> = ({ span, name, ip, ps, innings, color, index, seen }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const left = (span.start / innings) * 100;
    const width = Math.max(1.5, (span.length / innings) * 100);
    return (
        <li className="grid h-[34px] grid-cols-[minmax(72px,86px)_minmax(0,1fr)_44px] items-center gap-2">
            <div className="min-w-0">
                <p className="truncate text-xs font-bold">{name}</p>
                <p className="truncate text-[10px] font-semibold text-muted">
                    {ip}
                    {span.ir > 0 && ` · ${t('pro.final.report.inherited', { ir: span.ir, irs: span.irs })}`}
                </p>
            </div>
            <div className="relative h-[34px]" style={{ background: `repeating-linear-gradient(90deg, rgb(var(--line) / 0.07) 0, rgb(var(--line) / 0.07) 1px, transparent 1px, transparent ${100 / innings}%)` }} aria-hidden="true">
                <span
                    className={`absolute top-2.5 h-3.5 rounded-full ${motion.animate && seen ? 'pro-anim-grow-x' : ''}`}
                    style={{ left: `${left}%`, width: `${width}%`, background: color, transform: motion.animate && !seen ? 'scaleX(0)' : undefined, ...motionStyle(motion, MOTION_MS.bar, index) }}
                />
            </div>
            <p className="text-right font-condensed text-sm font-bold tabular-nums">{ps}</p>
        </li>
    );
};

export const PitchingReport: React.FC<{ game: GameDetail; pro: GamePro }> = ({ game, pro }) => {
    const { t } = useTranslation();
    const [ref, seen] = useInView<HTMLDivElement>();
    const innings = Math.max(game.scheduledInnings || 9, game.linescore.length);
    const starters = (['away', 'home'] as const).map((side) => ({ side, pitcher: pro.box[side].pitchers.find((item) => item.starter) ?? pro.box[side].pitchers[0] })).filter((item) => item.pitcher);
    const inherited = (['away', 'home'] as const).flatMap((side) => pitcherSpans(side, pro.box[side].pitchers, game.atBats).filter((span) => !span.starter && span.ir > 0));
    let order = 0;

    const group = (side: Side) => {
        const spans = pitcherSpans(side, pro.box[side].pitchers, game.atBats);
        if (!spans.length) return null;
        const team = game[side];
        return (
            <div key={side}>
                <p className="mb-0.5 mt-2.5 flex items-center gap-1.5 text-xs font-extrabold">
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white">
                        <TeamLogo team={team} size={13} />
                    </span>
                    {t(side === 'away' ? 'pro.final.report.awayHalves' : 'pro.final.report.homeHalves', { team: team.abbrev })}
                </p>
                <ul aria-label={t('pro.final.report.groupAria', { team: team.name })}>
                    {spans.map((span) => {
                        const line = game.box[side].pitchers.find((item) => item.id === span.id);
                        const pitcher = pro.box[side].pitchers.find((item) => item.id === span.id);
                        return (
                            <SpanRow
                                key={span.id}
                                span={span}
                                name={pitcherName(pro, line, span.id)}
                                ip={`${line?.ip ?? '—'} IP`}
                                ps={pitcher?.np !== null && pitcher?.np !== undefined ? `${pitcher.np}-${pitcher.st ?? 0}` : '—'}
                                innings={innings}
                                color={team.color}
                                index={order++}
                                seen={seen}
                            />
                        );
                    })}
                </ul>
            </div>
        );
    };

    // Cómo estaba el juego cuando entró el relevista: «bases llenas, 2 outs»
    const entry = (id: number) => {
        const first = game.atBats.find((atBat) => atBat.pitcher.id === id);
        const situation = first ? situationBefore(game.atBats, pro.plays, first.i) : null;
        if (!situation) return null;
        return [basesText(situation.bases, t), t('pro.kit.game.outs', { count: situation.outs })].filter(Boolean).join(', ');
    };
    const opened = (side: Side) => pitcherSpans(side, pro.box[side].pitchers, game.atBats).filter((span) => !span.starter);

    return (
        <ProSection title={t('pro.final.report.title')}>
            {starters.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                    {starters.map(({ side, pitcher }) => (
                        <StarterCard key={side} game={game} pro={pro} side={side} pitcher={pitcher!} />
                    ))}
                </div>
            )}
            <div ref={ref} role="group" aria-label={t('pro.final.report.bullpenAria')}>
                <div className="mt-3.5 grid grid-cols-[minmax(72px,86px)_minmax(0,1fr)_44px] items-center gap-2 text-[10px] font-extrabold text-muted" aria-hidden="true">
                    <span>{t('pro.final.report.pitcher')}</span>
                    <div className="grid text-center" style={{ gridTemplateColumns: `repeat(${innings}, minmax(0, 1fr))` }}>
                        {Array.from({ length: innings }, (_, index) => (
                            <span key={index}>{index + 1}</span>
                        ))}
                    </div>
                    <span className="text-right">P-S</span>
                </div>
                {group('away')}
                {group('home')}
            </div>
            <div className="mt-3 border-t border-line/10 pt-3">
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[1.2px] text-muted">{t('pro.final.report.inheritedTitle')}</p>
                <div className="flex flex-wrap gap-1.5">
                    {inherited.map((span) => (
                        <span key={span.id} className="rounded-full bg-raised px-2.5 py-1.5 text-xs font-semibold">
                            {pitcherName(pro, game.box[span.side].pitchers.find((item) => item.id === span.id), span.id)}{' '}
                            <strong className="font-condensed text-sm font-extrabold tabular-nums">{`${span.ir} · ${span.irs}`}</strong>
                            {entry(span.id) && <span className="text-muted"> ({entry(span.id)})</span>}
                        </span>
                    ))}
                    {(['away', 'home'] as const)
                        .filter((side) => opened(side).length > 0 && opened(side).every((span) => span.openedInning))
                        .map((side) => (
                            <span key={side} className="rounded-full bg-raised px-2.5 py-1.5 text-xs font-semibold text-muted">
                                {t('pro.final.report.opened', { team: game[side].abbrev })}
                            </span>
                        ))}
                    {!inherited.length && opened('away').length + opened('home').length === 0 && <span className="text-xs text-muted">{t('pro.final.report.noRelief')}</span>}
                </div>
            </div>
        </ProSection>
    );
};
