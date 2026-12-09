import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, History, X } from 'lucide-react';
import type { GameDetail } from '../../../types';
import type { MissedSummary } from '../../../lib/playEvents';
import { describePlay } from '../../../lib/baseball';
import { useMotion } from '../../../lib/motion';
import { TeamLogo } from '../../ui/TeamLogo';
import { teamInk } from '../kit';

// «Te lo perdiste»: al volver del segundo plano, una tarjeta desde arriba con lo que pasó mientras no se miraba
// (carreras, jonrones, cambios de lanzador, el final) en vez de repetir las animaciones viejas. Se va sola en 8 s;
// «Ver jugadas» la abre con cada jugada y la deja quieta hasta cerrarla.

const STAY_MS = 8000;

const lastName = (name: string) => name.split(' ').slice(-1)[0];

export const MissedCard: React.FC<{ summary: MissedSummary; game: GameDetail; onClose: () => void; layer?: number }> = ({ summary, game, onClose, layer }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const card = useRef<HTMLDivElement>(null);
    const bar = useRef<HTMLSpanElement>(null);
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [held, setHeld] = useState(false);
    const closing = useRef(false);
    const done = useRef(onClose);
    done.current = onClose;

    const close = () => {
        if (closing.current) return;
        closing.current = true;
        const node = card.current;
        const ms = motion.animate ? 300 : 150;
        node?.animate?.(motion.animate ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-115%)', opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
        window.setTimeout(() => done.current(), ms + 20);
    };

    useEffect(() => {
        card.current?.animate?.(motion.animate ? [{ transform: 'translateY(-115%)' }, { transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], {
            duration: motion.animate ? 300 : 150,
            easing: 'cubic-bezier(.2,.8,.2,1)'
        });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Se va sola a los 8 s, salvo si está abierta o con el foco / el dedo encima
    useEffect(() => {
        if (open || held) return;
        const animation = motion.animate ? bar.current?.animate?.([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: STAY_MS, easing: 'linear', fill: 'forwards' }) : undefined;
        const timer = window.setTimeout(close, STAY_MS);
        return () => {
            window.clearTimeout(timer);
            animation?.cancel();
        };
    }, [open, held]); // eslint-disable-line react-hooks/exhaustive-deps

    const items: React.ReactNode[] = [];
    (['away', 'home'] as const).forEach((side) => {
        const runs = summary.runs[side];
        if (!runs) return;
        const team = game[side];
        items.push(
            <span key={side} className="inline-flex h-7 items-center gap-1.5 rounded-full pl-1 pr-2.5 text-[13px] font-extrabold" style={{ background: team.color, color: teamInk(team.color) }}>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white p-0.5">
                    <TeamLogo team={team} size={16} />
                </span>
                {t('pro.animaciones.missed.runs', { count: runs, team: team.abbrev })}
            </span>
        );
    });
    summary.homers.forEach((homer, index) => {
        items.push(
            <span key={`hr${index}`} className="inline-flex h-7 items-center rounded-full bg-raised px-2.5 text-[13px] font-bold">
                {homer.dist ? t('pro.animaciones.missed.homerFt', { name: lastName(homer.batter), ft: homer.dist }) : t('pro.animaciones.missed.homer', { name: lastName(homer.batter) })}
            </span>
        );
    });
    if (summary.pitchingChanges) {
        items.push(
            <span key="change" className="inline-flex h-7 items-center rounded-full bg-raised px-2.5 text-[13px] font-bold">
                {t('pro.animaciones.missed.changes', { count: summary.pitchingChanges })}
            </span>
        );
    }
    if (summary.final) {
        items.push(
            <span key="final" className="inline-flex h-7 items-center rounded-full bg-live/15 px-2.5 text-[13px] font-bold text-[rgb(var(--pro-live))]">
                {t('pro.animaciones.missed.final', { away: game.away.abbrev, home: game.home.abbrev, a: game.away.runs, h: game.home.runs })}
            </span>
        );
    }
    if (!items.length) {
        items.push(
            <span key="plays" className="inline-flex h-7 items-center rounded-full bg-raised px-2.5 text-[13px] font-bold">
                {t('pro.animaciones.missed.plays', { count: summary.plays.length })}
            </span>
        );
    }

    return (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)]" style={layer ? { zIndex: layer } : undefined}>
            <section
                ref={card}
                aria-label={t('pro.animaciones.missed.title')}
                className="pointer-events-auto w-full max-w-md overflow-hidden rounded-card bg-surface shadow-float ring-1 ring-inset ring-line/10"
                onPointerEnter={() => setHeld(true)}
                onPointerLeave={() => setHeld(false)}
                onFocus={() => setHeld(true)}
                onBlur={(event) => !event.currentTarget.contains(event.relatedTarget as Node) && setHeld(false)}
            >
                <div className="flex items-start gap-3 p-3 pb-2">
                    <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[image:var(--pro-gradient)] text-white">
                        <History className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1" role="status">
                        <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.animaciones.missed.title')}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">{items}</div>
                    </div>
                    <button type="button" onClick={close} aria-label={t('pro.animaciones.missed.close')} className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-raised">
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                {summary.plays.length > 0 && (
                    <div className="px-3 pb-3">
                        <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={listId}
                            onClick={() => setOpen((value) => !value)}
                            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-raised text-sm font-bold"
                        >
                            {open ? t('pro.animaciones.missed.hide') : t('pro.animaciones.missed.see', { count: summary.plays.length })}
                            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                        </button>
                        {open && (
                            <ol id={listId} className="mt-2 max-h-[45vh] space-y-1.5 overflow-y-auto">
                                {summary.plays.map((play) => {
                                    const team = play.top ? game.away : game.home;
                                    return (
                                        <li key={play.i} className="flex items-start gap-2 rounded-2xl bg-raised px-3 py-2 text-[13px] leading-snug">
                                            <span className="mt-0.5 shrink-0 font-bold tabular-nums text-muted">
                                                {play.top ? '▲' : '▼'}
                                                {play.inning}
                                            </span>
                                            <span className="min-w-0 flex-1">{describePlay(play.desc, i18n.language) || play.eventLabel}</span>
                                            <span className="mt-0.5 shrink-0 text-[11px] font-extrabold text-muted">{team.abbrev}</span>
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </div>
                )}
                {!open && !held && <span ref={bar} aria-hidden="true" className="block h-[3px] origin-left bg-[image:var(--pro-gradient-line)]" />}
            </section>
        </div>
    );
};
