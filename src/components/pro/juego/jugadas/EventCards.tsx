import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowLeftRight, Hand, Info, Repeat, ScanLine, Shield, Users, X, Zap } from 'lucide-react';
import type { GameDetail, PitcherLine } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import type { Challenge, EventKind, NameBook, PlayEvent, PlayItem } from '../../../../lib/pro/jugadas';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { GradientCard } from '../../kit';
import type { TFunction } from 'i18next';
import { toneInk } from './parts';
import { baseText, challengeText, eventText, occupied } from './texts';

// Chips de lo que pasa entre jugadas (robo, WP/PB, visita, emergentes), la tarjeta del cambio de lanzador
// y la del reto ABS. Son informativos: no se tocan.

const ICONS: Record<EventKind, { Icon: typeof Info; tone: string }> = {
    pitching_change: { Icon: ArrowLeftRight, tone: 'text-accent-ink' },
    mound_visit: { Icon: Users, tone: 'text-muted' },
    stolen_base: { Icon: Zap, tone: 'text-[rgb(var(--pro-up))]' },
    caught_stealing: { Icon: X, tone: 'text-[rgb(var(--pro-down))]' },
    pickoff: { Icon: Hand, tone: 'text-[rgb(var(--pro-down))]' },
    wild_pitch: { Icon: AlertCircle, tone: 'text-[rgb(var(--pro-warn))]' },
    passed_ball: { Icon: AlertCircle, tone: 'text-[rgb(var(--pro-warn))]' },
    balk: { Icon: AlertCircle, tone: 'text-[rgb(var(--pro-warn))]' },
    pinch_hitter: { Icon: Repeat, tone: 'text-accent-ink' },
    pinch_runner: { Icon: Repeat, tone: 'text-accent-ink' },
    defense: { Icon: Shield, tone: 'text-muted' },
    other: { Icon: Info, tone: 'text-muted' }
};

type Game = Pick<GameDetail, 'away' | 'home' | 'state' | 'box'>;

// Chip de evento con borde punteado: «Robo de base · González se roba la 3.ª (1)»
export const EventChip: React.FC<{ event: PlayEvent; item: PlayItem; names: NameBook; game: Game }> = ({ event, item, names, game }) => {
    const { t, i18n } = useTranslation();
    const { title, text } = eventText(t, event, item, names, game, i18n.language);
    const { Icon, tone } = ICONS[event.kind];
    return (
        <div className="flex items-center gap-2.5 rounded-2xl border border-dashed border-line/20 px-3 py-2 text-[13px] leading-[18px]">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-raised ${tone}`} aria-hidden="true">
                <Icon className="h-4 w-4" />
            </span>
            <p className="min-w-0">
                <b className="font-bold">{title}</b>
                {text && <span className="text-muted"> · {text}</span>}
            </p>
        </div>
    );
};

/** Línea del lanzador en el box: «2.1 IP · 6 H · 6 C (5 CL) · 1 BB · 2 K · 59 P» */
export const pitcherLineText = (t: TFunction, line: PitcherLine) => {
    const base = t(line.er !== line.r ? 'pro.jugadas.change.lineEr' : 'pro.jugadas.change.line', { ip: line.ip, h: line.h, r: line.r, er: line.er, bb: line.bb, k: line.k });
    return line.np !== null ? `${base} · ${t('pro.jugadas.change.pitches', { count: line.np })}` : base;
};

const PitcherSide: React.FC<{ id: number | null; names: NameBook; team: GameDetail['away']; kind: 'out' | 'in'; children?: React.ReactNode }> = ({ id, names, team, kind, children }) => {
    const { t } = useTranslation();
    const name = names.full(id) || names.label(id);
    return (
        <div className="flex items-start gap-2.5">
            <PlayerPhoto personId={id} name={name} size={36} team={team} />
            <div className="min-w-0 pt-0.5">
                <p className="text-[14px] leading-5">
                    <span className={`mr-1.5 text-[11px] font-extrabold uppercase tracking-[0.6px] ${kind === 'out' ? 'text-[rgb(var(--pro-down))]' : 'text-[rgb(var(--pro-up))]'}`}>
                        {t(kind === 'out' ? 'pro.jugadas.change.out' : 'pro.jugadas.change.in')}
                    </span>
                    <b className="font-extrabold">{name}</b>
                </p>
                {children}
            </div>
        </div>
    );
};

// Cambio de lanzador: el que sale con su línea y el que entra con la suya y los corredores que hereda
export const PitchingChangeCard: React.FC<{ event: PlayEvent; names: NameBook; game: Game; pro?: GamePro }> = ({ event, names, game, pro }) => {
    const { t } = useTranslation();
    const team = game[event.fielding];
    const lines = game.box[event.fielding].pitchers;
    const outLine = lines.find((line) => line.id === event.replaced);
    const inLine = lines.find((line) => line.id === event.player);
    const proLine = pro?.box[event.fielding].pitchers.find((line) => line.id === event.player);
    const bases = occupied(event.bases);
    const inherited = proLine?.ir ?? bases.length;
    const scored = proLine?.irs ?? null;
    const who = bases.length === 3 ? t('pro.jugadas.bases.loaded') : bases.map((base) => t('pro.jugadas.change.at', { name: names.label(event.bases?.[base]), base: baseText(t, base) })).join(', ');
    const final = game.state === 'final';
    return (
        <div className="rounded-[20px] bg-surface p-3.5 shadow-card ring-1 ring-inset ring-line/10">
            <p className="mb-2.5 flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-accent-ink">
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                {t('pro.jugadas.change.title', { team: team.abbrev })}
            </p>
            <div className="space-y-2.5">
                {event.replaced && (
                    <PitcherSide id={event.replaced} names={names} team={team} kind="out">
                        {outLine && <p className="text-xs text-muted">{pitcherLineText(t, outLine)}</p>}
                    </PitcherSide>
                )}
                <PitcherSide id={event.player} names={names} team={team} kind="in">
                    {inLine && <p className="text-xs text-muted">{t(final ? 'pro.jugadas.change.final' : 'pro.jugadas.change.today', { line: pitcherLineText(t, inLine) })}</p>}
                    {inherited > 0 && (
                        <p className="text-xs text-muted">
                            {t('pro.jugadas.change.inherits', { count: inherited, who: who || '' })}
                            {scored !== null && ` · ${scored === 0 ? t('pro.jugadas.change.noneScored', { count: inherited }) : t('pro.jugadas.change.scored', { count: scored })}`}
                        </p>
                    )}
                </PitcherSide>
            </div>
        </div>
    );
};

// Reto ABS (o revisión de video): quién retó, qué se cantó y cómo quedó, con los retos que le quedan
export const ChallengeCard: React.FC<{ challenge: Challenge; names: NameBook; game: Game }> = ({ challenge, names, game }) => {
    const { t, i18n } = useTranslation();
    const { who, what, left } = challengeText(t, challenge, names, game, i18n.language);
    // Como el Chip del kit, con la tinta un poco más fuerte (4.5:1 en claro con 12 px)
    const tone = challenge.over ? 'pro-up' : 'pro-down';
    const verdict = (
        <span
            className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold uppercase tracking-[0.5px]"
            style={{ backgroundColor: `rgb(var(--${tone}) / 0.15)`, color: toneInk(tone) }}
        >
            {t(challenge.over ? 'pro.jugadas.abs.over' : 'pro.jugadas.abs.upheld')}
        </span>
    );
    const body = (
        <>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-raised text-accent-ink" aria-hidden="true">
                <ScanLine className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-[18px]">
                <p>
                    <b className="font-bold">{t(challenge.abs ? 'pro.jugadas.abs.title' : 'pro.jugadas.review.title')}</b> · {who} · {what}
                </p>
                {left && <p className="text-muted">{left}</p>}
            </div>
            {verdict}
        </>
    );
    return challenge.abs ? (
        <GradientCard innerClassName="flex items-center gap-2.5 px-3 py-2.5">{body}</GradientCard>
    ) : (
        <div className="flex items-center gap-2.5 rounded-card bg-surface px-3 py-2.5 ring-1 ring-inset ring-line/10">{body}</div>
    );
};
