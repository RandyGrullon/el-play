import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail, Pitch } from '../../../../types';
import type { NameBook, PlayItem } from '../../../../lib/pro/jugadas';
import { battedBall, finalCount, narrate, playDetail, scorebook } from '../../../../lib/pro/jugadas';
import { RESULT_COLORS } from '../../../../lib/baseball';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { Enter } from '../../kit';
import { Collapse, EventBadge, OutDots, PitchPill, PressureChip, ScorePill, WpaPill, toneOf } from './parts';
import { detailJoiner, detailText, playLine } from './texts';
import { ReplayButton, useReplayPress } from '../../../gamecast/replay';

type Game = Pick<GameDetail, 'away' | 'home' | 'state' | 'box'>;

// ------------------------------------------------------------------ Zona chica del turno

const PX = 30; // píxeles por pie
const X_FT = 2; // pies a cada lado del centro del plato
const Z_MIN = 0.6;
const Z_MAX = 4.4;
const HALF_PLATE = 17 / 12 / 2;
const W = X_FT * 2 * PX;
const H = (Z_MAX - Z_MIN) * PX;
const sx = (x: number) => W / 2 + Math.min(X_FT - 0.2, Math.max(-X_FT + 0.2, x)) * PX;
const sy = (z: number) => (Z_MAX - Math.min(Z_MAX - 0.2, Math.max(Z_MIN + 0.2, z))) * PX;

const median = (values: (number | null)[], fallback: number) => {
    const list = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
    return list.length ? list[Math.floor(list.length / 2)] : fallback;
};

// Zona de strike chica (vista del receptor) con cada pitcheo numerado y del color de su resultado.
// Si hubo reto ABS, la zona va punteada (la del reto se mide con la estatura del bateador).
export const MiniZone: React.FC<{ pitches: Pitch[]; challenged: number[]; label: string }> = ({ pitches, challenged, label }) => {
    const { t } = useTranslation();
    const top = median(pitches.map((pitch) => pitch.top), 3.4);
    const bot = median(pitches.map((pitch) => pitch.bot), 1.6);
    const left = sx(-HALF_PLATE);
    const right = sx(HALF_PLATE);
    const width = right - left;
    const height = sy(bot) - sy(top);
    const abs = challenged.length > 0;
    return (
        <figure className="m-0 shrink-0">
            <div className="rounded-2xl bg-raised p-1.5">
                <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block">
                    {[1, 2].map((n) => (
                        <g key={n} className="stroke-line/20" strokeWidth={1}>
                            <line x1={left + (width * n) / 3} x2={left + (width * n) / 3} y1={sy(top)} y2={sy(bot)} />
                            <line x1={left} x2={right} y1={sy(top) + (height * n) / 3} y2={sy(top) + (height * n) / 3} />
                        </g>
                    ))}
                    <rect x={left} y={sy(top)} width={width} height={height} rx={3} fill="none" className="stroke-ink/60" strokeWidth={1.5} strokeDasharray={abs ? '4 3' : undefined} />
                    {pitches.map((pitch, index) =>
                        pitch.x === null || pitch.z === null ? null : (
                            <g key={index}>
                                {challenged.includes(index) && <circle cx={sx(pitch.x)} cy={sy(pitch.z)} r={11} fill="none" stroke="rgb(var(--pro-grad-2))" strokeWidth={2} strokeDasharray="3 2" />}
                                <circle cx={sx(pitch.x)} cy={sy(pitch.z)} r={8} fill={RESULT_COLORS[pitch.r]} className="stroke-raised" strokeWidth={1.5} />
                                <text x={sx(pitch.x)} y={sy(pitch.z)} dy="0.35em" textAnchor="middle" className="fill-white text-[9px] font-extrabold">
                                    {pitch.n ?? index + 1}
                                </text>
                            </g>
                        )
                    )}
                </svg>
            </div>
            {abs && (
                <figcaption className="mt-1 flex items-center justify-center gap-1 text-[10.5px] text-muted">
                    <span aria-hidden="true" className="inline-block w-3 border-t border-dashed border-ink/60" />
                    {t('pro.jugadas.abs.zone')}
                </figcaption>
            )}
        </figure>
    );
};

// ------------------------------------------------------------------ Lo que se abre al tocar una jugada

export const PlayPanel: React.FC<{ item: PlayItem; names: NameBook; showDesc: boolean }> = ({ item, names, showDesc }) => {
    const { t, i18n } = useTranslation();
    const { atBat } = item;
    const located = atBat.pitches.some((pitch) => pitch.x !== null && pitch.z !== null);
    const challenged = item.challenges.map((challenge) => challenge.k);
    return (
        <div className="space-y-2 px-1 pb-1 pt-2">
            <p className="text-xs leading-[17px] text-muted">{playLine(t, atBat, names, atBat.complete ? finalCount(atBat) : null)}</p>
            {showDesc && atBat.desc && <p className="text-[13.5px] leading-5">{narrate(atBat.desc, i18n.language)}</p>}
            {atBat.pitches.length > 0 && (
                <div className="flex items-start gap-3">
                    {located && <MiniZone pitches={atBat.pitches} challenged={challenged} label={t('pro.jugadas.zone', { count: atBat.pitches.length, batter: names.full(atBat.batter.id, atBat.batter.name) })} />}
                    <ol className="m-0 flex min-w-0 flex-1 list-none flex-col items-end gap-1 p-0">
                        {atBat.pitches.map((pitch, index) => (
                            <li key={index} className="max-w-full">
                                <PitchPill pitch={pitch} index={index} last={index === atBat.pitches.length - 1} challenged={challenged.includes(index)} />
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </div>
    );
};

// ------------------------------------------------------------------ Fila de jugada (corta o grande)

interface PlayRowProps {
    item: PlayItem;
    game: Game;
    names: NameBook;
    open: boolean;
    onToggle: () => void;
    /** Posición en la lista (entrada escalonada) */
    index: number;
    /** id del elemento (para ir a la jugada desde la gráfica) */
    anchorId?: string;
    /** Siempre la tarjeta grande (cronología en vivo) */
    big?: boolean;
}

/** Datos del batazo en texto: «106.8 mph, 408 pies» */
export const useBattedText = () => {
    const { t } = useTranslation();
    return (item: PlayItem) => {
        const ball = battedBall(item.atBat);
        if (!ball) return null;
        const parts = [ball.ev != null ? t('pro.jugadas.batted.ev', { value: ball.ev.toFixed(1) }) : null, ball.dist != null ? t('pro.jugadas.batted.dist', { value: ball.dist }) : null];
        return parts.filter(Boolean).join(', ') || null;
    };
};

// Jugada de la cronología: corta (chip + nombre + detalle + cambio de probabilidad) o grande (las anotadoras y las
// clave: la narración completa, el batazo, los outs y el marcador). Al tocarla se abre con los pitcheos. Las que tienen
// animación se pueden repetir: el ▶ de la derecha o tocar la fila (que además la abre).
export const PlayRow: React.FC<PlayRowProps> = ({ item, game, names, open, onToggle, index, anchorId, big = false }) => {
    const { t, i18n } = useTranslation();
    const battedText = useBattedText();
    const { atBat } = item;
    const team = atBat.top ? game.away : game.home;
    const panelId = anchorId ? `${anchorId}-panel` : undefined;
    const large = big || item.scoring || item.key || item.pressure !== null;
    const { can: canReplay, press } = useReplayPress(atBat.i, onToggle);

    if (!large) {
        const detail = playDetail(item);
        const text = detailText(t, detail, item, names);
        return (
            <Enter index={index} id={anchorId} className="flex scroll-mt-20 flex-col">
                <div className="flex min-h-[46px] min-w-[88%] max-w-full items-center self-start rounded-[24px] bg-surface shadow-card ring-1 ring-inset ring-line/[0.06]">
                    <button
                        type="button"
                        onClick={press}
                        aria-expanded={open}
                        aria-controls={open ? panelId : undefined}
                        className={`flex min-w-0 flex-1 items-center gap-1.5 self-stretch rounded-[24px] py-2 pl-3 text-left ${canReplay ? 'pr-1.5' : 'pr-2.5'}`}
                    >
                        <EventBadge atBat={atBat} inProgress={!atBat.complete} />
                        <span className="min-w-0 flex-1 text-[13px] leading-[18px]">
                            {names.label(atBat.batter.id, atBat.batter.name)}
                            {text && (
                                <span className="text-muted">
                                    {detailJoiner(detail)}
                                    {text}
                                </span>
                            )}
                        </span>
                        <WpaPill swing={item.swing} game={game} />
                    </button>
                    <ReplayButton atBatIndex={atBat.i} size={32} className="mr-[7px]" />
                </div>
                <Collapse open={open} id={panelId}>
                    <PlayPanel item={item} names={names} showDesc />
                </Collapse>
            </Enter>
        );
    }

    const batted = battedText(item);
    return (
        <Enter index={index} id={anchorId} className="flex scroll-mt-20 flex-col">
            <div className="flex w-[94%] max-w-full items-center self-start rounded-[24px] bg-surface ring-1 ring-inset ring-line/[0.06]" style={{ boxShadow: `inset 3px 0 0 ${team.color}, 0 1px 3px rgb(20 21 26 / 0.08)` }}>
                <button
                    type="button"
                    onClick={press}
                    aria-expanded={open}
                    aria-controls={open ? panelId : undefined}
                    className={`flex min-w-0 flex-1 flex-col gap-2 self-stretch rounded-[24px] py-3 pl-3.5 text-left ${canReplay ? 'pr-2' : 'pr-3.5'}`}
                >
                    <span className="flex w-full flex-wrap items-center gap-1.5">
                        <EventBadge atBat={atBat} inProgress={!atBat.complete} />
                        {item.pressure !== null && <PressureChip li={item.pressure} />}
                        <span className="flex-1" />
                        <WpaPill swing={item.swing} game={game} strong={item.scoring || item.key} />
                    </span>
                    <span className="text-[14.5px] font-medium leading-5">{atBat.complete ? narrate(atBat.desc, i18n.language) : t('pro.jugadas.atBatNow', { batter: atBat.batter.name, pitcher: atBat.pitcher.name })}</span>
                    <span className="flex min-h-[22px] w-full items-center gap-2 text-[11.5px] text-muted">
                        <PlayerPhoto personId={atBat.batter.id} name={atBat.batter.name} size={22} team={team} />
                        <span className="min-w-0 flex-1 truncate">{batted ?? scorebookWords(t, item)}</span>
                        {atBat.outs !== null && <OutDots outs={atBat.outs} />}
                        {atBat.scoring && <ScorePill atBat={atBat} game={game} />}
                    </span>
                </button>
                <ReplayButton atBatIndex={atBat.i} size={34} className="mr-2.5" />
            </div>
            <Collapse open={open} id={panelId}>
                <PlayPanel item={item} names={names} showDesc={false} />
            </Collapse>
        </Enter>
    );
};

/** Sin datos del batazo: la anotación y los pitcheos («K · 5 pitcheos») */
const scorebookWords = (t: ReturnType<typeof useTranslation>['t'], item: PlayItem) => {
    const code = scorebook(item.atBat, item.pro);
    const pitches = t('pro.jugadas.line.pitches', { count: item.atBat.pitches.length });
    return code ? `${code} · ${pitches}` : pitches;
};

// ------------------------------------------------------------------ Fila del anotador (pestaña en vivo)

const CODE_TONE = { hr: 'text-[rgb(var(--pro-warn))]', hit: 'text-accent-ink', walk: 'text-[rgb(var(--pro-up))]', k: 'text-[rgb(var(--pro-down))]', out: 'text-ink', other: 'text-[rgb(var(--pro-warn))]' } as const;

// «F9 · Erik González, elevado al derecho · 89.2 mph»: fila compacta con la anotación del anotador
export const ScorebookRow: React.FC<{ item: PlayItem; names: NameBook; open: boolean; onToggle: () => void; anchorId?: string }> = ({ item, names, open, onToggle, anchorId }) => {
    const { t } = useTranslation();
    const { atBat } = item;
    const detail = playDetail(item);
    const text = detailText(t, detail, item, names, true);
    const code = scorebook(atBat, item.pro);
    const ball = battedBall(atBat);
    const panelId = anchorId ? `${anchorId}-panel` : undefined;
    // Las jugadas con animación se pueden repetir: el ▶ de la derecha o tocar la fila (que además la abre)
    const { press } = useReplayPress(atBat.i, onToggle);
    return (
        <div id={anchorId}>
            <div className="flex items-center gap-1.5">
                <button
                    type="button"
                    onClick={press}
                    aria-expanded={open}
                    aria-controls={open ? panelId : undefined}
                    className="grid min-h-[44px] min-w-0 flex-1 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 text-left"
                >
                    <span className={`font-condensed text-base font-extrabold tabular-nums ${CODE_TONE[toneOf(atBat)]}`}>{code ?? '·'}</span>
                    <span className="min-w-0 text-[13px] leading-[18px]">
                        <b className="font-semibold">{names.full(atBat.batter.id, atBat.batter.name)}</b>
                        {text && (
                            <span className="text-muted">
                                {detailJoiner(detail)}
                                {text}
                            </span>
                        )}
                    </span>
                    <span className="whitespace-nowrap text-right font-condensed text-[13px] font-bold tabular-nums text-muted">
                        {ball?.ev != null ? t('pro.jugadas.batted.ev', { value: ball.ev.toFixed(1) }) : t('pro.jugadas.batted.pitches', { count: atBat.pitches.length })}
                    </span>
                </button>
                <ReplayButton atBatIndex={atBat.i} size={32} />
            </div>
            <Collapse open={open} id={panelId}>
                <PlayPanel item={item} names={names} showDesc />
            </Collapse>
        </div>
    );
};
