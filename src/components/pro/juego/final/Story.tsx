import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Hand, Pause, Play } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { TeamLogo } from '../../../ui/TeamLogo';
import { MOTION_EASE, ModuleHeader, contrastRatio, mix, teamInk, useInView, useMotion, withAlpha } from '../../kit';
import { buildSlides, type StoryTheme } from './StorySlides';

// Historia PRO del juego: diapositivas que avanzan solas cada 5 s (barras de progreso por tiempo, no por cuadros),
// con deslizar, toques en los lados y los botones de abajo (anterior, pausa, siguiente). Se pausa sola si no está
// en pantalla; con «menos movimiento» o animaciones apagadas empieza en pausa y cambia sin deslizarse.

const SLIDE_MS = 5000;
const GOLD = '#f2b84b';

/** El color del ganador, oscurecido (o aclarado) lo justo para que el texto pase 4.5:1 encima */
const readableBase = (color: string, ink: string) => {
    const toward = ink === '#ffffff' ? '#000000' : '#ffffff';
    let base = color;
    for (let step = 1; step <= 12 && contrastRatio(base, ink) < 4.5; step++) base = mix(color, toward, step * 0.05);
    return base;
};

export const ProStory: React.FC<{ game: GameDetail; pro?: GamePro; winProb?: WinProb }> = ({ game, pro, winProb }) => {
    const { t, i18n } = useTranslation();
    const motion = useMotion();
    const winner = game.home.isWinner ? game.home : game.away;
    const ink = teamInk(winner.color);
    const base = useMemo(() => readableBase(winner.color, ink), [winner.color, ink]);
    const end = ink === '#ffffff' ? mix(base, '#000000', 0.38) : mix(base, '#ffffff', 0.25);
    const theme: StoryTheme = useMemo(() => {
        const accent = contrastRatio(GOLD, base) >= 3 && contrastRatio(GOLD, end) >= 3 ? GOLD : ink;
        return { bg: base, ink, soft: ink === '#ffffff' ? 'rgba(8, 20, 60, 0.32)' : 'rgba(20, 21, 26, 0.1)', accent };
    }, [base, end, ink]);
    const slides = useMemo(() => buildSlides(game, pro, winProb, theme, t, i18n.language), [game, pro, winProb, theme, t, i18n.language]);
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(!motion.animate);
    const [announce, setAnnounce] = useState(false);
    const [viewRef, inView] = useInView<HTMLDivElement>({ once: false, rootMargin: '0px' });
    const bars = useRef<(HTMLSpanElement | null)[]>([]);
    const elapsed = useRef(0);
    const pointer = useRef<{ x: number; y: number } | null>(null);
    const swiped = useRef(false);
    const count = slides.length;
    const current = Math.min(index, Math.max(0, count - 1));

    // Sin movimiento no hay avance solo (se puede dar a «reproducir»)
    useEffect(() => {
        if (!motion.animate) setPaused(true);
    }, [motion.animate]);

    const go = useCallback(
        (step: number, user = true) => {
            elapsed.current = 0;
            if (user) setAnnounce(true);
            setIndex((value) => Math.max(0, Math.min(count - 1, value + step)));
        },
        [count]
    );

    // Reloj de la diapositiva: avanza con el tiempo real solo mientras se ve y no está en pausa
    useEffect(() => {
        bars.current.forEach((bar, position) => {
            if (bar) bar.style.transform = `scaleX(${position < current ? 1 : position === current ? Math.min(1, elapsed.current / SLIDE_MS) : 0})`;
        });
        if (paused || !inView || count < 2) return;
        let frame = 0;
        let last = performance.now();
        const tick = (now: number) => {
            if (document.visibilityState === 'visible') elapsed.current += now - last;
            last = now;
            const progress = Math.min(1, elapsed.current / SLIDE_MS);
            const bar = bars.current[current];
            if (bar) bar.style.transform = `scaleX(${progress})`;
            if (progress >= 1) {
                if (current < count - 1) go(1, false);
                else setPaused(true);
                return;
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [paused, inView, current, count, go]);

    if (!count) return null;

    const restart = () => {
        if (current === count - 1 && elapsed.current >= SLIDE_MS) {
            elapsed.current = 0;
            setIndex(0);
        }
        setPaused((value) => !value);
    };

    const onPointerDown = (event: React.PointerEvent) => {
        pointer.current = { x: event.clientX, y: event.clientY };
        swiped.current = false;
    };
    const onPointerUp = (event: React.PointerEvent) => {
        const start = pointer.current;
        pointer.current = null;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            swiped.current = true;
            go(dx < 0 ? 1 : -1);
        }
    };
    const tap = (step: number) => () => {
        if (swiped.current) {
            swiped.current = false;
            return;
        }
        go(step);
    };

    const label = `${game.away.abbrev} ${game.away.runs} · ${game.home.abbrev} ${game.home.runs} · ${t('pro.final.story.final')}`;

    return (
        <section aria-roledescription={t('recap.story')} aria-label={t('pro.final.story.title')} className="flex flex-col gap-2.5">
            <ModuleHeader title={t('pro.final.story.title')} aside={t('pro.final.story.slides', { count })} />
            <div
                ref={viewRef}
                className="relative overflow-hidden rounded-card shadow-float"
                style={{ background: `linear-gradient(165deg, ${base} 0%, ${mix(base, end, 0.6)} 55%, ${end} 100%)`, color: ink, touchAction: 'pan-y' }}
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onPointerCancel={() => (pointer.current = null)}
            >
                <div className="grid gap-1 px-4 pt-3.5" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} aria-hidden="true">
                    {slides.map((slide, position) => (
                        <span key={slide.id} className="relative h-1 overflow-hidden rounded-full" style={{ background: withAlpha(ink, 0.32) }}>
                            <span
                                ref={(node) => {
                                    bars.current[position] = node;
                                }}
                                className="absolute inset-0 origin-left rounded-full"
                                style={{ background: ink, transform: `scaleX(${position < current ? 1 : 0})` }}
                            />
                        </span>
                    ))}
                </div>
                <div className="flex items-center justify-between px-5 pt-3 text-xs font-bold">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white">
                            <TeamLogo team={winner} size={16} />
                        </span>
                        <span className="truncate">{label}</span>
                    </span>
                    <span className="font-condensed text-sm font-bold tabular-nums">{`${current + 1} / ${count}`}</span>
                </div>

                <div className="relative grid px-5 pb-5 pt-4">
                    {slides.map((slide, position) => {
                        const active = position === current;
                        const offset = position < current ? -24 : position > current ? 24 : 0;
                        return (
                            <div
                                key={slide.id}
                                role="group"
                                aria-roledescription={t('pro.final.story.slide')}
                                aria-label={t('pro.final.story.slideLabel', { n: position + 1, total: count, name: slide.pill })}
                                aria-hidden={!active}
                                className="flex min-w-0 flex-col gap-2.5 [grid-area:1/1]"
                                style={{
                                    opacity: active ? 1 : 0,
                                    visibility: active ? 'visible' : 'hidden',
                                    transform: motion.animate ? `translateX(${offset}px)` : undefined,
                                    transition: motion.animate ? `opacity 350ms ${MOTION_EASE}, transform 350ms ${MOTION_EASE}, visibility 0s linear ${active ? 0 : 350}ms` : 'none'
                                }}
                            >
                                {slide.content}
                            </div>
                        );
                    })}
                </div>

                {/* Toques en los lados (los botones de abajo hacen lo mismo con teclado y lector) */}
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={tap(-1)} className="absolute bottom-0 left-0 top-14 w-[35%] cursor-pointer" />
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={tap(1)} className="absolute bottom-0 right-0 top-14 w-[65%] cursor-pointer" />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
                <span className="inline-flex min-w-0 items-center gap-1.5 leading-tight">
                    <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{motion.animate ? t('pro.final.story.help') : t('pro.final.story.helpStill')}</span>
                </span>
                <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => go(-1)} disabled={current === 0} aria-label={t('recap.previous')} className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-ink disabled:opacity-40">
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={restart} aria-label={paused ? t('pro.final.story.play') : t('pro.final.story.pause')} className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-bg">
                        {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
                    </button>
                    <button type="button" onClick={() => go(1)} disabled={current >= count - 1} aria-label={t('recap.next')} className="flex h-11 w-11 items-center justify-center rounded-full bg-raised text-ink disabled:opacity-40">
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <p className="sr-only" aria-live="polite">
                {announce ? t('pro.final.story.slideLabel', { n: current + 1, total: count, name: slides[current].pill }) : ''}
            </p>
        </section>
    );
};
