import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { RotateCcw } from 'lucide-react';
import type { GameDetail } from '../../../types';
import { sameName, type PlayEvent } from '../../../lib/playEvents';
import { proPlayOf, useGamePro, useWinProb, type GamePro, type ProPlay, type WinProb } from '../../../lib/pro/juego';
import { useMotion } from '../../../lib/motion';
import { describePlay, pitchTypeName } from '../../../lib/baseball';
import { inkOn } from '../../gamecast/GameHero';
import { PlayerPhoto } from '../../ui/PlayerPhoto';
import { TeamLogo } from '../../ui/TeamLogo';
import { CountUp, Odometer, PlusOne, teamInk } from '../kit';
import { BASES_FT, FIELDERS_FT, fieldOf, flightAt, polarFeet, projector, viewportFor, wallAt, wallPoints, type FeetPoint } from './field';
import { CINE_SCALE, FIXED_MS, fieldScript, isFieldScene, runnerAt, type FieldScript } from './scenes';

// Jugadas del modo PRO con datos reales: el batazo vuela a su punto (hit.x/y) la distancia medida y con la altura del
// ángulo de salida, se ilumina quien fildeó, los corredores van base a base según su recorrido, y el marcador rueda
// con «+1». También base por bolas, error, robo, WP/PB, cambio de lanzador, carrera y el aviso de sin hit.
// Encima de todo va el marcador (nunca queda tapado). Tocar la escena la cierra en 150 ms. Con «Apagadas» no sale
// ninguna (lo filtra forMode); con «reducir movimiento» se ve el estado final con un fundido.

const STAGE_BG = '#0b0c10';
const INK = '#f1f2f6';
const MUTED = '#a7aabb';
const BALL = '#fbf4dc';
const TRAIL = '#f3e2b0';

interface ProPlayAnimationProps {
    event: PlayEvent;
    /** Juego de la jugada: con él llegan el recorrido de los corredores, quién fildeó y las medidas del parque */
    gamePk: number | string | null;
    /** El detalle del juego (box del Lite: la línea del lanzador que sale) */
    game?: GameDetail | null;
    onDone: () => void;
}

const ordinal = (n: number, lang: string) => (lang.startsWith('en') ? `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}` : `${n}.ª`);

/** Puntos de la cerca suavizados (Catmull-Rom a Bézier) */
const smoothPath = (points: { x: number; y: number }[]) => {
    if (points.length < 2) return '';
    let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let index = 0; index < points.length - 1; index++) {
        const p0 = points[index - 1] ?? points[index];
        const p1 = points[index];
        const p2 = points[index + 1];
        const p3 = points[index + 2] ?? p2;
        const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
        const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
        d += ` C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
};

/** Marcador antes de la jugada (lo de después menos las carreras que entraron) */
const scoreBefore = (event: PlayEvent) => {
    const after = { away: event.proRuns?.away ?? event.away.runs, home: event.proRuns?.home ?? event.home.runs };
    if (!event.proRuns) return { before: after, after };
    const side = event.team.id === event.away.id ? 'away' : 'home';
    return { before: { ...after, [side]: Math.max(0, after[side] - event.proRuns.count) }, after };
};

/** Ciclo de vida de la escena: entra, se va sola al terminar (300 ms) o al tocarla (150 ms) */
const useStage = (total: number, reduce: boolean, onDone: () => void) => {
    const ref = useRef<HTMLDivElement>(null);
    const done = useRef(onDone);
    done.current = onDone;
    const started = useRef(performance.now());
    const closing = useRef(false);

    const close = (fast: boolean) => {
        if (closing.current) return;
        closing.current = true;
        const node = ref.current;
        const ms = fast || reduce ? 150 : 300;
        const frames: Keyframe[] = reduce ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: fast ? 'none' : 'translateY(-10px)' }];
        node?.animate?.(frames, { duration: ms, easing: 'ease-in', fill: 'forwards' });
        window.setTimeout(() => done.current(), ms + 20);
    };

    useEffect(() => {
        ref.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    }, []);

    // La escena puede alargarse si los datos PRO llegan después de empezar: se cuenta desde el inicio
    useEffect(() => {
        const hold = reduce ? Math.min(total, 2000) : total;
        const left = Math.max(0, hold - (performance.now() - started.current));
        const timer = window.setTimeout(() => close(false), left);
        return () => window.clearTimeout(timer);
    }, [total, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

    return { ref, close, started };
};

// ---------------------------------------------------------------- repetición

/** Repetición pedida desde «Jugadas»: va encima de la hoja abierta (como la del Lite) */
const stageRoot = (event: PlayEvent) => `pa-root${event.replay ? ' pa-root-replay' : ''}`;

/** Lo que oye el lector al tocar la escena: en una repetición, «Repetición» primero */
const stageLabel = (event: PlayEvent, replay: string, close: string) => (event.replay ? `${replay}. ${close}` : close);

/** Etiqueta «Repetición» (bajo el marcador, a la izquierda) para que no parezca que está pasando ahora */
const ReplayTag: React.FC<{ event: PlayEvent }> = ({ event }) => {
    const { t } = useTranslation();
    if (!event.replay) return null;
    return (
        <span className="pa-replay" aria-hidden="true" style={{ left: 10, right: 'auto', marginInline: 0, top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}>
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {t('anim.replay')}
        </span>
    );
};

// ---------------------------------------------------------------- marcador de arriba

const ScoreStrip: React.FC<{ event: PlayEvent; scored: boolean; outs: number; count: string | null; height?: number }> = ({ event, scored, outs, count, height = 56 }) => {
    const { before, after } = scoreBefore(event);
    const score = scored ? after : before;
    const scoringSide = event.proRuns ? (event.team.id === event.away.id ? 'away' : 'home') : null;
    const inning = event.atBat ? { n: event.atBat.inning, top: event.atBat.top } : event.inning ? { n: event.inning.n, top: event.inning.isTop } : null;
    const side = (key: 'away' | 'home') => {
        const team = event[key];
        const ink = inkOn(team.color);
        const logo = (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white p-1">
                <TeamLogo team={team} size={24} loading="eager" />
            </span>
        );
        const number = (
            <span className="relative font-condensed text-[34px] font-extrabold leading-none">
                <Odometer value={score[key]} />
                {scoringSide === key && scored && (
                    <PlusOne trigger={1} className="-top-3 left-full ml-0.5 text-base font-extrabold">
                        +{event.proRuns!.count}
                    </PlusOne>
                )}
            </span>
        );
        return (
            <div className={`flex min-w-0 items-center gap-1.5 px-2.5 ${key === 'away' ? 'justify-start' : 'flex-row-reverse justify-start'}`} style={{ color: ink }}>
                {logo}
                <span className="hidden truncate text-[13px] font-extrabold min-[350px]:inline">{team.abbrev}</span>
                <span className="flex-1" />
                {number}
            </div>
        );
    };
    return (
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center" style={{ height, background: `linear-gradient(90deg, ${event.away.color} 50%, ${event.home.color} 50%)` }}>
            {side('away')}
            <div className="mx-1 flex h-9 items-center gap-2 rounded-full px-2.5 text-[12px] font-bold" style={{ background: 'rgb(11 12 16 / 0.82)', color: INK }}>
                {inning && (
                    <span className="tabular-nums">
                        {inning.top ? '▲' : '▼'} {inning.n}
                    </span>
                )}
                <span className="flex gap-[3px]">
                    {[1, 2, 3].map((n) => (
                        <span key={n} className="h-2 w-2 rounded-full transition-colors duration-200" style={{ background: n <= outs ? '#ff5a5f' : 'rgb(255 255 255 / 0.25)' }} />
                    ))}
                </span>
                {count && <span className="tabular-nums text-[#34c778]">{count}</span>}
            </div>
            {side('home')}
        </div>
    );
};

// ---------------------------------------------------------------- piezas comunes

const Title: React.FC<{ text: string; color?: string; show: boolean; size?: number }> = ({ text, color = INK, show, size = 40 }) => {
    const ref = useRef<HTMLDivElement>(null);
    const motion = useMotion();
    useEffect(() => {
        if (!show || !motion.animate) return;
        ref.current?.animate?.([{ opacity: 0, transform: 'translateY(40%) scale(1.15)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'both' });
    }, [show, motion.animate]);
    return (
        <div ref={ref} className="truncate font-condensed font-extrabold uppercase leading-[0.9]" style={{ fontSize: size, color, opacity: show ? 1 : 0 }}>
            {text}
        </div>
    );
};

const StatChip: React.FC<{ value: number; decimals?: number; unit?: string; label: string }> = ({ value, decimals = 0, unit, label }) => (
    <div className="min-w-0 rounded-2xl px-2.5 py-2" style={{ background: 'rgb(255 255 255 / 0.08)' }}>
        <div className="flex items-baseline gap-0.5 font-condensed text-[24px] font-extrabold leading-none" style={{ color: INK }}>
            <CountUp value={value} format={(n) => n.toFixed(decimals)} />
            {unit && <span className="text-[13px] font-bold">{unit}</span>}
        </div>
        <div className="mt-1 truncate text-[10px] font-extrabold uppercase tracking-[0.5px]" style={{ color: MUTED }}>
            {label}
        </div>
    </div>
);

/** Hacia qué parte del terreno fue el batazo, por su ángulo (los cortos se quedan en el cuadro) */
const directionKey = (deg: number, dist: number) =>
    dist < 150 ? 'infield' : deg < -27 ? 'left' : deg < -9 ? 'leftCenter' : deg <= 9 ? 'center' : deg <= 27 ? 'rightCenter' : 'right';

// ---------------------------------------------------------------- escena en el campo

interface FieldSceneProps {
    event: PlayEvent;
    play: ProPlay | undefined;
    pro: GamePro | undefined;
    winProb: WinProb | undefined;
    scale: number;
    cine: boolean;
    reduce: boolean;
    onDone: () => void;
}

const FIELD_HEIGHT = 216;
const FIELD_HEIGHT_CINE = 214;

const FieldScene: React.FC<FieldSceneProps> = ({ event, play, pro, winProb, scale, cine, reduce, onDone }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const venueField = pro?.game.venue.field;
    const { size, real } = useMemo(() => fieldOf(venueField), [venueField]);
    const script: FieldScript = useMemo(() => fieldScript(event, play, scale, size), [event, play, scale, size]);
    const { ref, close, started } = useStage(script.total, reduce, onDone);
    const [width, setWidth] = useState(390);
    const [titled, setTitled] = useState(reduce);
    const [scored, setScored] = useState(reduce);
    const boxRef = useRef<HTMLDivElement>(null);
    const ball = useRef<SVGCircleElement>(null);
    const shadow = useRef<SVGEllipseElement>(null);
    const trail = useRef<SVGPathElement>(null);
    const sparks = useRef<SVGGElement>(null);
    const glove = useRef<SVGGElement>(null);
    const runners = useRef<(SVGGElement | null)[]>([]);
    const sparked = useRef(false);

    const height = cine ? FIELD_HEIGHT_CINE : FIELD_HEIGHT;
    useEffect(() => {
        const node = boxRef.current;
        if (node?.clientWidth) setWidth(node.clientWidth);
    }, []);

    const view = useMemo(() => viewportFor(size, script.flight, width / height), [size, script.flight, width, height]);
    const proj = useMemo(() => projector(view, width, height), [view, width, height]);
    const px = (point: FeetPoint) => ({ x: proj.x(point.x), y: proj.y(point.y) });
    const lift = proj.scale * 0.55;

    const batting = event.atBat ? (event.atBat.top ? event.away : event.home) : event.team;
    const fielding = batting.id === event.away.id ? event.home : event.away;
    const fielderSpot = (pos: number, ms: number): FeetPoint => {
        const spot = FIELDERS_FT[pos];
        const land = script.flight?.land;
        if (!spot || !land || !script.fielder || script.fielder.pos !== pos) return spot;
        // Va hacia la bola (como mucho 90 pies) mientras vuela
        const progress = Math.max(0, Math.min(1, (ms - script.contactAt) / Math.max(1, script.flightMs)));
        const dx = land.x - spot.x;
        const dy = land.y - spot.y;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = Math.min(dist, 90) * progress;
        return { x: spot.x + (dx / dist) * reach, y: spot.y + (dy / dist) * reach };
    };

    // Todo lo que se mueve, por tiempo (ms desde que empezó la escena)
    useEffect(() => {
        let raf = 0;
        const draw = () => {
            const ms = reduce ? Number.POSITIVE_INFINITY : performance.now() - started.current;
            const flight = script.flight;
            if (flight && ball.current && shadow.current && trail.current) {
                const progress = Math.max(0, Math.min(1, (ms - script.contactAt) / Math.max(1, script.flightMs)));
                const now = flightAt(flight, progress);
                const ground = px(now);
                ball.current.setAttribute('cx', ground.x.toFixed(1));
                ball.current.setAttribute('cy', (ground.y - now.height * lift).toFixed(1));
                ball.current.setAttribute('opacity', ms >= script.contactAt ? '1' : '0');
                shadow.current.setAttribute('cx', ground.x.toFixed(1));
                shadow.current.setAttribute('cy', ground.y.toFixed(1));
                shadow.current.setAttribute('opacity', ms >= script.contactAt ? String(0.25 + 0.2 * (1 - Math.min(1, now.height / 120))) : '0');
                const steps = 28;
                let d = '';
                for (let index = 0; index <= steps; index++) {
                    const point = flightAt(flight, (progress * index) / steps);
                    const at = px(point);
                    d += `${index ? 'L' : 'M'}${at.x.toFixed(1)} ${(at.y - point.height * lift).toFixed(1)}`;
                }
                trail.current.setAttribute('d', d);
                const fade = ms - (script.contactAt + script.flightMs);
                trail.current.setAttribute('opacity', reduce ? '0.55' : String(fade > 500 ? Math.max(0, 0.75 - (fade - 500) / 600) : 0.75));
                if (script.crossAt !== null && ms >= script.crossAt && !sparked.current && sparks.current && !reduce) {
                    sparked.current = true;
                    sparks.current.animate?.([{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.1)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 700, easing: 'ease-out', fill: 'both' });
                }
            }
            script.runners.forEach((track, index) => {
                const node = runners.current[index];
                if (!node) return;
                const at = px(runnerAt(track, ms));
                node.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
                const arrived = ms >= track.start + Math.max(0, track.path.length - 1) * track.legMs;
                node.setAttribute('data-state', arrived ? (track.out ? 'out' : track.scored ? 'scored' : 'safe') : 'running');
            });
            if (script.fielder && glove.current) {
                const at = px(fielderSpot(script.fielder.pos, ms));
                glove.current.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
                const lit = ms >= script.contactAt + script.flightMs * 0.6;
                glove.current.setAttribute('data-lit', lit ? 'on' : 'off');
            }
            if (ms >= script.titleAt) setTitled(true);
            if (ms >= script.scoreAt) setScored(true);
            if (ms < script.total) raf = requestAnimationFrame(draw);
        };
        draw();
        return () => cancelAnimationFrame(raf);
    }, [script, proj, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

    // Textos
    const atBat = event.atBat;
    const flight = script.flight;
    const lastPitch = atBat?.pitches[atBat.pitches.length - 1];
    const title = (() => {
        switch (event.kind) {
            case 'hr':
                return t('anim.hr');
            case 'single':
            case 'double':
            case 'triple':
                return t(`anim.${event.kind}`);
            case 'out':
                return event.out?.variant === 'dp' ? t('anim.doublePlay') : event.out?.variant === 'tp' ? t('anim.triplePlay') : t('anim.outWord');
            case 'walk':
                return t(`pro.animaciones.title.walk_${event.walk ?? 'bb'}`);
            case 'error':
                return t('pro.animaciones.title.error');
            case 'steal':
                return t(event.steal?.caught ? 'pro.animaciones.title.caught' : 'pro.animaciones.title.steal');
            case 'wildPitch':
                return t(event.wild === 'pb' ? 'pro.animaciones.title.pb' : 'pro.animaciones.title.wp');
            default:
                return t('pro.animaciones.title.run', { count: event.proRuns?.count ?? 1 });
        }
    })();
    const playerName = (id: number | null | undefined) => (id ? pro?.players?.[String(id)]?.name ?? null : null);
    const scorers = script.runners
        .filter((track) => track.scored)
        .map((track) => playerName(track.id) ?? (track.batter ? atBat?.batter.name : null))
        .filter((name): name is string => !!name);
    const sub = (() => {
        if (event.kind === 'steal') return event.steal?.runner?.name ?? '';
        if (event.kind === 'wildPitch' || (event.kind === 'run' && !atBat?.complete)) return scorers.length ? t('pro.animaciones.scores', { names: scorers.join(', ') }) : '';
        const parts: string[] = [];
        if (atBat?.batter.name) parts.push(atBat.batter.name);
        if (flight && (event.kind === 'hr' || event.kind === 'double' || event.kind === 'triple' || event.kind === 'single' || event.kind === 'out')) {
            parts.push(t(`pro.animaciones.direction.${directionKey(flight.deg, flight.dist)}`));
        }
        if (event.kind === 'hr') {
            const nth = /\((\d+)\)/.exec(atBat?.desc ?? '')?.[1];
            if (nth) parts.push(t('pro.animaciones.seasonHr', { n: Number(nth), nth: ordinal(Number(nth), 'en') }));
        }
        if (event.kind === 'error' && script.fielder) parts.push(t('pro.animaciones.errorBy', { pos: script.fielder.pos, name: t(`pro.animaciones.position.${script.fielder.pos}`) }));
        if ((atBat?.rbi ?? 0) > 0 && event.kind !== 'hr') parts.push(t('anim.rbi', { count: atBat!.rbi }));
        else if (event.kind === 'hr' && atBat) parts.push(atBat.rbi >= 4 ? t('anim.grandSlam') : atBat.rbi <= 1 ? t('anim.solo') : t('anim.hrRuns', { count: atBat.rbi }));
        return parts.join(' · ');
    })();
    const pitchLine =
        cine && atBat && lastPitch
            ? [
                  `${atBat.top ? '▲' : '▼'} ${ordinal(atBat.inning, lang)}`,
                  t('pro.animaciones.against', { pitcher: atBat.pitcher.name }),
                  lastPitch.type || lastPitch.typeDesc ? `${pitchTypeName(lastPitch, lang).toLowerCase()}${lastPitch.mph ? ` ${lastPitch.mph.toFixed(1)} mph` : ''}` : null
              ]
                  .filter(Boolean)
                  .join(' · ')
            : null;
    const wp = cine && atBat ? winProb?.plays.find((item) => item.i === atBat.i) : undefined;
    const chips = flight && (flight.ev !== null || flight.la !== null || flight.measured !== null) && event.kind !== 'walk';
    const outsAfter = atBat?.outs ?? 0;
    const outsBefore = Math.max(0, outsAfter - (event.kind === 'out' ? (event.out?.variant === 'dp' ? 2 : event.out?.variant === 'tp' ? 3 : 1) : 0));
    const counted = lastPitch && lastPitch.b !== null && lastPitch.s !== null ? `${lastPitch.b}-${lastPitch.s}` : null;
    const count = atBat?.complete ? (titled ? '0-0' : counted) : null;
    const land = flight ? px(flight.land) : null;
    const wall = wallPoints(size).map(px);
    const fan = `M${px(BASES_FT.home).x} ${px(BASES_FT.home).y} L${wall[0].x} ${wall[0].y} ${smoothPath(wall).replace(/^M[^C]+/, '')} Z`;
    const fieldLabel = real === 'real' ? null : real === 'partial' ? t('pro.animaciones.fieldPartial') : t('pro.animaciones.fieldGeneric');
    const summary = [title, sub, flight?.measured ? t('anim.feet', { ft: flight.measured }) : null, `${event.away.abbrev} ${scoreBefore(event).after.away}, ${event.home.abbrev} ${scoreBefore(event).after.home}`]
        .filter(Boolean)
        .join('. ');

    return createPortal(
        <div className={stageRoot(event)} aria-live="polite">
            <div className="pa-stage" role="button" tabIndex={-1} aria-label={stageLabel(event, t('anim.replay'), t('anim.close'))} onClick={() => close(true)} style={{ height: `calc(${cine ? 492 : 440}px + env(safe-area-inset-top, 0px))` }}>
                <div ref={ref} className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: STAGE_BG, color: INK, paddingTop: 'env(safe-area-inset-top, 0px)', boxShadow: '0 18px 40px rgb(0 0 0 / 0.35)' }}>
                    <ReplayTag event={event} />
                    <span className="sr-only">{summary}</span>
                    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
                        <ScoreStrip event={event} scored={scored} outs={titled ? outsAfter : outsBefore} count={count} />
                        <div ref={boxRef} className="relative shrink-0" style={{ height }}>
                            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
                                <defs>
                                    <clipPath id={`pa-fan-${event.key}`}>
                                        <path d={fan} />
                                    </clipPath>
                                </defs>
                                <path d={fan} fill="rgb(52 120 70 / 0.22)" />
                                <g clipPath={`url(#pa-fan-${event.key})`}>
                                    <circle cx={px(FIELDERS_FT[1]).x} cy={px(FIELDERS_FT[1]).y} r={95 * proj.scale} fill="rgb(176 128 82 / 0.28)" />
                                </g>
                                <path d={smoothPath(wall)} fill="none" stroke="#d8c08d" strokeWidth={3} strokeLinecap="round" />
                                <path d={`M${wall[0].x} ${wall[0].y} L${px(BASES_FT.home).x} ${px(BASES_FT.home).y} L${wall[4].x} ${wall[4].y}`} fill="none" stroke="rgb(255 255 255 / 0.5)" strokeWidth={1.2} />
                                {(['1B', '2B', '3B'] as const).map((base) => {
                                    const at = px(BASES_FT[base]);
                                    return <rect key={base} x={at.x - 3.5} y={at.y - 3.5} width={7} height={7} transform={`rotate(45 ${at.x} ${at.y})`} fill="#ffffff" />;
                                })}
                                <path d={`M${px(BASES_FT.home).x - 4} ${px(BASES_FT.home).y - 3} h8 v3 l-4 4 l-4 -4 z`} fill="#ffffff" />
                                {Object.keys(FIELDERS_FT)
                                    .map(Number)
                                    .filter((pos) => pos !== script.fielder?.pos)
                                    .map((pos) => {
                                        const at = px(FIELDERS_FT[pos]);
                                        return <circle key={pos} cx={at.x} cy={at.y} r={4.5} fill={fielding.color} stroke="#ffffff" strokeWidth={1.2} opacity={0.85} />;
                                    })}
                                {script.fielder && (
                                    <g ref={glove} data-lit="off" className="group">
                                        <circle r={11} fill="none" stroke={script.fielder.error ? '#ff5a5f' : '#ffffff'} strokeWidth={2} className="opacity-0 transition-opacity duration-200 group-data-[lit=on]:opacity-100" />
                                        <circle r={6} fill={script.fielder.error ? '#ff5a5f' : fielding.color} stroke="#ffffff" strokeWidth={1.6} />
                                        {script.fielder.error && (
                                            <text y={-14} textAnchor="middle" className="font-condensed" fontSize={13} fontWeight={800} fill="#ff8a8d">
                                                E{script.fielder.pos}
                                            </text>
                                        )}
                                    </g>
                                )}
                                {script.runners.map((track, index) => (
                                    <g
                                        key={index}
                                        ref={(node) => {
                                            runners.current[index] = node;
                                        }}
                                        className="group"
                                    >
                                        <circle r={6} fill={batting.color} stroke="#ffffff" strokeWidth={1.8} className="transition-opacity duration-300 group-data-[state=scored]:opacity-0" />
                                        {track.out && <path d="M-5 -5 L5 5 M5 -5 L-5 5" stroke="#ff5a5f" strokeWidth={2.6} strokeLinecap="round" className="opacity-0 group-data-[state=out]:opacity-100" />}
                                    </g>
                                ))}
                                {script.escape && <EscapeBall at={px(BASES_FT.home)} side={event.atBat?.batter.side === 'L' ? -1 : 1} start={script.escape.at} ms={script.escape.ms} reduce={reduce} started={started.current} />}
                                {flight && (
                                    <>
                                        <path ref={trail} fill="none" stroke={TRAIL} strokeWidth={2.2} strokeLinecap="round" strokeDasharray="2 5" opacity={0} />
                                        <ellipse ref={shadow} rx={4} ry={2} fill="#000000" opacity={0} />
                                        <circle ref={ball} r={4.2} fill={BALL} stroke="#c9a96a" strokeWidth={1} opacity={0} />
                                    </>
                                )}
                                {flight && script.crossAt !== null && (
                                    <g ref={sparks} opacity={0} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                                        {Array.from({ length: 8 }, (_, index) => {
                                            const crossing = px(polarFeet(flight.deg, wallAt(size, flight.deg)));
                                            const angle = (index / 8) * Math.PI * 2;
                                            return <line key={index} x1={crossing.x + Math.cos(angle) * 4} y1={crossing.y + Math.sin(angle) * 4} x2={crossing.x + Math.cos(angle) * 11} y2={crossing.y + Math.sin(angle) * 11} stroke="#ffd56b" strokeWidth={2} strokeLinecap="round" />;
                                        })}
                                    </g>
                                )}
                                {land && flight?.measured && titled && (event.kind === 'hr' || flight.measured >= 250) && (
                                    <text x={Math.min(width - 6, Math.max(6, land.x))} y={Math.max(14, land.y - 10)} textAnchor={land.x > width * 0.7 ? 'end' : land.x < width * 0.3 ? 'start' : 'middle'} fontSize={12} fontWeight={800} fill="#ffd56b">
                                        {t('anim.feet', { ft: flight.measured })}
                                    </text>
                                )}
                            </svg>
                            {fieldLabel && (
                                <span className="absolute right-2 top-1.5 max-w-[45%] text-right text-[10px] font-semibold leading-tight" style={{ color: MUTED }}>
                                    {fieldLabel}
                                </span>
                            )}
                        </div>
                        <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5 px-4 pb-3 pt-2" style={{ borderTop: `3px solid ${batting.color}` }}>
                            <div className="flex items-end gap-3">
                                {cine && atBat?.complete && (
                                    <PlayerPhoto personId={atBat.batter.id} name={atBat.batter.name} size={46} background="rgba(255,255,255,0.92)" team={{ id: batting.id, logo: batting.logo, color: batting.color }} />
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                                        {[batting.abbrev, atBat?.complete ? atBat.batter.name : null].filter(Boolean).join(' · ')}
                                    </p>
                                    <Title text={title} show={titled} size={event.kind === 'wildPitch' || (event.kind === 'walk' && event.walk === 'ibb') || event.kind === 'steal' ? 30 : 40} />
                                    {sub && (
                                        <p className="line-clamp-2 text-[13px] font-semibold leading-snug" style={{ color: INK, opacity: titled ? 0.92 : 0 }}>
                                            {sub}
                                        </p>
                                    )}
                                    {pitchLine && (
                                        <p className="truncate text-[12px]" style={{ color: MUTED }}>
                                            {pitchLine}
                                        </p>
                                    )}
                                </div>
                            </div>
                            {chips && titled && (
                                <div className="grid grid-cols-3 gap-2">
                                    {flight!.ev !== null && <StatChip value={flight!.ev} decimals={1} label={t('pro.animaciones.chips.ev')} />}
                                    {flight!.la !== null && <StatChip value={flight!.la} unit="°" label={t('pro.animaciones.chips.la')} />}
                                    {flight!.measured !== null && <StatChip value={flight!.measured} unit={t('pro.animaciones.chips.ft')} label={t('pro.animaciones.chips.dist')} />}
                                </div>
                            )}
                            {wp && titled && (
                                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                                    <span className="rounded-full px-2 py-1" style={{ background: 'rgb(255 255 255 / 0.1)' }}>
                                        {t('pro.animaciones.winProb', {
                                            team: batting.abbrev,
                                            pct: (batting.id === event.home.id ? wp.home : 100 - wp.home).toFixed(1),
                                            delta: `${(batting.id === event.home.id ? wp.wpa : -wp.wpa) >= 0 ? '+' : '−'}${Math.abs(wp.wpa).toFixed(1)}`
                                        })}
                                    </span>
                                    {wp.li !== null && wp.li >= 1.5 && (
                                        <span className="rounded-full px-2 py-1" style={{ background: 'rgb(242 184 75 / 0.18)', color: '#f2b84b' }}>
                                            {t('pro.animaciones.leverage', { li: wp.li.toFixed(2) })}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

/** WP/PB: la bola se le escapa al receptor hacia el backstop */
const EscapeBall: React.FC<{ at: { x: number; y: number }; side: number; start: number; ms: number; reduce: boolean; started: number }> = ({ at, side, start, ms, reduce, started }) => {
    const ref = useRef<SVGCircleElement>(null);
    useEffect(() => {
        let raf = 0;
        const draw = () => {
            const elapsed = reduce ? Number.POSITIVE_INFINITY : performance.now() - started;
            const p = Math.max(0, Math.min(1, (elapsed - start) / ms));
            const eased = 1 - (1 - p) * (1 - p);
            ref.current?.setAttribute('cx', (at.x + side * 34 * eased).toFixed(1));
            ref.current?.setAttribute('cy', (at.y + 6 + 18 * eased - Math.sin(p * Math.PI * 2) * 4 * (1 - p)).toFixed(1));
            if (p < 1) raf = requestAnimationFrame(draw);
        };
        draw();
        return () => cancelAnimationFrame(raf);
    }, [at.x, at.y, side, start, ms, reduce, started]);
    return <circle ref={ref} r={4} fill={BALL} stroke="#c9a96a" strokeWidth={1} cx={at.x} cy={at.y + 6} />;
};

// ---------------------------------------------------------------- ponche

const StrikeoutScene: React.FC<{ event: PlayEvent; scale: number; reduce: boolean; onDone: () => void }> = ({ event, scale, reduce, onDone }) => {
    const { t, i18n } = useTranslation();
    const total = Math.round((FIXED_MS.k ?? 2100) * scale);
    const { ref, close } = useStage(total, reduce, onDone);
    const [stamped, setStamped] = useState(reduce);
    const k = useRef<HTMLDivElement>(null);
    const atBat = event.atBat;
    const pitches = atBat?.pitches.filter((pitch) => pitch.x !== null && pitch.z !== null) ?? [];
    const last = atBat?.pitches[atBat.pitches.length - 1];
    const looking = last?.code === 'C';
    const fielding = event.team;

    useEffect(() => {
        if (reduce) return;
        const timer = window.setTimeout(() => {
            setStamped(true);
            k.current?.animate?.([{ transform: 'scale(2.6) rotate(-12deg)', opacity: 0 }, { transform: 'scale(.94) rotate(2deg)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], {
                duration: 420,
                easing: 'cubic-bezier(.5,0,.75,0)',
                fill: 'both'
            });
        }, Math.round(550 * scale));
        return () => window.clearTimeout(timer);
    }, [reduce, scale]);

    // Zona: 1.5 pies a cada lado del centro del plato y de 0.5 a 4.5 pies de alto
    const W = 132;
    const H = 168;
    const zx = (x: number) => W / 2 + (x / 1.5) * (W / 2);
    const zy = (z: number) => H - ((z - 0.5) / 4) * H;
    const top = atBat?.pitches.find((pitch) => pitch.top)?.top ?? 3.4;
    const bot = atBat?.pitches.find((pitch) => pitch.bot)?.bot ?? 1.6;
    const sub = t('anim.kSub', { pitcher: atBat?.pitcher.name ?? '', batter: (atBat?.batter.name ?? '').split(' ').slice(-1)[0], count: event.strikeouts ?? 1 });
    const pitchText = last && (last.type || last.typeDesc) ? `${pitchTypeName(last, i18n.language)}${last.mph ? ` · ${last.mph.toFixed(1)} mph` : ''}` : null;

    return createPortal(
        <div className={stageRoot(event)} aria-live="polite">
            <div className="pa-stage" role="button" tabIndex={-1} aria-label={stageLabel(event, t('anim.replay'), t('anim.close'))} onClick={() => close(true)} style={{ height: 'calc(440px + env(safe-area-inset-top, 0px))' }}>
                <div ref={ref} className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: STAGE_BG, color: INK, paddingTop: 'env(safe-area-inset-top, 0px)' }}>
                    <ReplayTag event={event} />
                    <span className="sr-only">{`${looking ? t('anim.kLooking') : t('anim.k')}. ${sub}. ${pitchText ?? ''}`}</span>
                    <div aria-hidden="true" className="flex flex-1 flex-col">
                        <ScoreStrip event={event} scored outs={stamped ? atBat?.outs ?? 0 : Math.max(0, (atBat?.outs ?? 1) - 1)} count={last && last.b !== null && last.s !== null ? `${last.b}-${last.s}` : null} />
                        <div className="flex flex-1 items-center justify-center gap-5 px-4">
                            <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0 overflow-visible">
                                <rect x={zx(-0.708)} y={zy(top)} width={zx(0.708) - zx(-0.708)} height={zy(bot) - zy(top)} fill="rgb(255 255 255 / 0.06)" stroke="rgb(255 255 255 / 0.55)" strokeWidth={1.5} />
                                {[1, 2].map((n) => (
                                    <React.Fragment key={n}>
                                        <line x1={zx(-0.708 + (1.416 * n) / 3)} x2={zx(-0.708 + (1.416 * n) / 3)} y1={zy(top)} y2={zy(bot)} stroke="rgb(255 255 255 / 0.2)" />
                                        <line x1={zx(-0.708)} x2={zx(0.708)} y1={zy(top - ((top - bot) * n) / 3)} y2={zy(top - ((top - bot) * n) / 3)} stroke="rgb(255 255 255 / 0.2)" />
                                    </React.Fragment>
                                ))}
                                {pitches.map((pitch, index) => {
                                    const isLast = index === pitches.length - 1;
                                    const color = pitch.r === 'ball' ? '#34c778' : pitch.r === 'inplay' ? '#6098ff' : '#ff5a5f';
                                    return (
                                        <g key={index} opacity={isLast || stamped ? 1 : 0.55}>
                                            <circle cx={zx(pitch.x!)} cy={zy(pitch.z!)} r={isLast ? 9 : 6.5} fill={color} stroke={isLast ? '#ffffff' : 'none'} strokeWidth={2} />
                                            <text x={zx(pitch.x!)} y={zy(pitch.z!) + 3.5} textAnchor="middle" fontSize={isLast ? 10 : 8} fontWeight={800} fill="#ffffff">
                                                {index + 1}
                                            </text>
                                        </g>
                                    );
                                })}
                            </svg>
                            <div className="min-w-0 text-center">
                                <div ref={k} style={{ opacity: stamped ? 1 : 0 }}>
                                    <div className="font-condensed text-[120px] font-extrabold leading-[0.8]" style={{ color: fielding.color === '#14151a' ? INK : fielding.color, transform: looking ? 'scaleX(-1)' : undefined, textShadow: '0 0 30px rgb(0 0 0 / 0.6)' }}>
                                        K
                                    </div>
                                </div>
                                <div className="mt-2 font-condensed text-[24px] font-extrabold tracking-[0.06em]">{looking ? t('anim.kLooking') : t('anim.k')}</div>
                            </div>
                        </div>
                        <div className="px-4 pb-4 text-center">
                            <p className="truncate text-[13px] font-semibold">{sub}</p>
                            {pitchText && (
                                <p className="truncate text-[12px]" style={{ color: MUTED }}>
                                    {pitchText}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

// ---------------------------------------------------------------- cambio de lanzador

const ChangeScene: React.FC<{ event: PlayEvent; pro: GamePro | undefined; game: GameDetail | null | undefined; scale: number; reduce: boolean; onDone: () => void }> = ({ event, pro, game, scale, reduce, onDone }) => {
    const { t } = useTranslation();
    const total = Math.round((FIXED_MS.pitchingChange ?? 2500) * scale);
    const { ref, close } = useStage(total, reduce, onDone);
    const card = useRef<HTMLDivElement>(null);
    const incoming = useRef<HTMLDivElement>(null);
    const team = event.team;
    const ink = teamInk(team.color);
    const side = team.id === event.away.id ? 'away' : 'home';

    useEffect(() => {
        if (reduce) return;
        card.current?.animate?.([{ transform: 'translateY(110%)' }, { transform: 'translateY(-3%)', offset: 0.75 }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'both' });
        incoming.current?.animate?.([{ opacity: 0, transform: 'translateX(40px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: Math.round(900 * scale), easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'both' });
    }, [reduce, scale]);

    // Si la narración no dio los ids, los da la acción PRO del turno (quién entra y a quién reemplaza)
    const action = event.atBat ? proPlayOf(pro, event.atBat.i)?.actions.find((item) => item.type === 'pitching_substitution') : undefined;
    const person = (who: { id: number | null; name: string } | null | undefined, id: number | null | undefined) =>
        who?.id ? who : id ? { id, name: pro?.players?.[String(id)]?.name ?? who?.name ?? '' } : who ?? null;
    const outgoing = person(event.change?.out, action?.replaced);
    const entering = person(event.change?.in, action?.player);
    // Línea del que sale (box del juego) y temporada del que entra (box PRO), si MLB las manda
    const line = game?.box?.[side]?.pitchers.find((pitcher) => (outgoing?.id ? pitcher.id === outgoing.id : !!outgoing && sameName(pitcher.name, outgoing.name)));
    const season = entering?.id ? pro?.box?.[side]?.pitchers.find((pitcher) => pitcher.id === entering.id)?.season ?? pro?.box?.[side]?.bullpen.find((pitcher) => pitcher.id === entering.id)?.season : undefined;
    const outLine = line ? t('pro.animaciones.change.line', { ip: line.ip, h: line.h, r: line.r, bb: line.bb, k: line.k }) + (line.np ? ` · ${t('pro.animaciones.change.pitches', { count: line.np })}` : '') : null;
    const inLine = season && season.era ? t('pro.animaciones.change.season', { era: season.era, ip: season.ip ?? '0.0' }) : null;
    const card2 = (who: { id: number | null; name: string } | null, label: string, text: string | null, dim: boolean) =>
        who && (
            <div className="flex min-w-0 flex-col items-center gap-1 text-center" style={{ opacity: dim ? 0.7 : 1, filter: dim ? 'grayscale(0.7)' : undefined }}>
                <PlayerPhoto personId={who.id} name={who.name} size={64} background="rgba(255,255,255,0.92)" team={{ id: team.id, logo: team.logo, color: team.color }} />
                <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] opacity-80">{label}</span>
                <span className="max-w-[130px] truncate text-sm font-bold leading-tight">{who.name}</span>
                {text && <span className="max-w-[140px] text-[11px] font-semibold leading-tight opacity-85">{text}</span>}
            </div>
        );

    return createPortal(
        <div className={stageRoot(event)} aria-live="polite">
            <div className="pa-stage" role="button" tabIndex={-1} aria-label={stageLabel(event, t('anim.replay'), t('anim.close'))} onClick={() => close(true)} style={{ height: 'calc(440px + env(safe-area-inset-top, 0px))' }}>
                <div ref={ref} className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: STAGE_BG, color: INK, paddingTop: 'env(safe-area-inset-top, 0px)' }}>
                    <ReplayTag event={event} />
                    <span className="sr-only">{t('pro.animaciones.change.aria', { team: team.name, in: entering?.name ?? '', out: outgoing?.name ?? '' })}</span>
                    <div aria-hidden="true" className="flex flex-1 flex-col">
                        <ScoreStrip event={event} scored outs={event.atBat?.outs !== null && event.atBat?.complete ? event.atBat.outs ?? 0 : 0} count={null} />
                        <div className="flex flex-1 items-end px-3 pb-4">
                            <div ref={card} className="relative w-full overflow-hidden rounded-[26px] p-4" style={{ background: team.color, color: ink, boxShadow: '0 18px 40px rgb(0 0 0 / 0.4)' }}>
                                <div className="pa-stripes" style={{ ['--pa-on' as string]: ink }} />
                                <div className="relative mb-3 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] opacity-85">{team.abbrev} · {t('pro.animaciones.change.kicker')}</div>
                                        <div className="font-condensed text-[40px] font-extrabold leading-[0.9]">{t('pro.animaciones.change.title')}</div>
                                    </div>
                                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white p-1.5">
                                        <TeamLogo team={team} size={36} loading="eager" />
                                    </span>
                                </div>
                                <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                                    {card2(outgoing, t('anim.out'), outLine, true) ?? <span />}
                                    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                        <path d="M4 9h14l-4-4M20 15H6l4 4" />
                                    </svg>
                                    <div ref={incoming}>{card2(entering, t('anim.in'), inLine, false)}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

// ---------------------------------------------------------------- sin hit

const NoHitScene: React.FC<{ event: PlayEvent; pro: GamePro | undefined; scale: number; reduce: boolean; onDone: () => void }> = ({ event, pro, scale, reduce, onDone }) => {
    const { t, i18n } = useTranslation();
    const total = Math.round((FIXED_MS.noHitter ?? 2200) * scale);
    const { ref, close } = useStage(total, reduce, onDone);
    const banner = useRef<HTMLDivElement>(null);
    const shine = useRef<HTMLSpanElement>(null);
    const innings = event.noHit?.innings ?? event.inning?.n ?? 0;
    const side = event.team.id === event.away.id ? 'away' : 'home';
    const pitchers = (pro?.box?.[side]?.pitchers ?? []).filter((pitcher) => (pitcher.outs ?? 0) > 0);
    const names = pitchers.map((pitcher) => pro?.players?.[String(pitcher.id)]?.short ?? pro?.players?.[String(pitcher.id)]?.name).filter(Boolean) as string[];

    useEffect(() => {
        if (reduce) return;
        banner.current?.animate?.([{ transform: 'translateY(-120%)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
        shine.current?.animate?.([{ transform: 'translateX(-120%)' }, { transform: 'translateX(220%)' }], { duration: 1100, delay: 350, easing: 'ease-in-out', fill: 'both' });
    }, [reduce]);

    const text = t('pro.animaciones.noHit.text', { team: event.team.name, rival: event.rival.name, n: ordinal(innings, i18n.language) });
    return createPortal(
        <div className={stageRoot(event)} aria-live="polite">
            <div className="pa-stage" role="button" tabIndex={-1} aria-label={stageLabel(event, t('anim.replay'), t('anim.close'))} onClick={() => close(true)} style={{ height: 'calc(300px + env(safe-area-inset-top, 0px))' }}>
                <div ref={ref} className="absolute inset-0 flex flex-col overflow-hidden" style={{ background: STAGE_BG, color: INK, paddingTop: 'env(safe-area-inset-top, 0px)' }}>
                    <ReplayTag event={event} />
                    <span className="sr-only">{`${t('pro.animaciones.noHit.title', { n: ordinal(innings, i18n.language) })}. ${text}`}</span>
                    <div aria-hidden="true" className="flex flex-1 flex-col">
                        <ScoreStrip event={event} scored outs={3} count={null} />
                        <div className="flex flex-1 items-center px-3">
                            <div ref={banner} className="relative w-full overflow-hidden rounded-[26px] px-5 py-4" style={{ background: 'linear-gradient(135deg, #fff3c4 0%, #f2c14e 45%, #c8901f 100%)', color: '#2a1d00' }}>
                                <span ref={shine} className="pointer-events-none absolute inset-y-0 w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgb(255 255 255 / 0.65), transparent)', transform: 'translateX(-120%)' }} />
                                <div className="relative flex items-center gap-3">
                                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white p-1.5">
                                        <TeamLogo team={event.team} size={36} loading="eager" />
                                    </span>
                                    <div className="min-w-0">
                                        <div className="font-condensed text-[38px] font-extrabold uppercase leading-[0.9]">{t('pro.animaciones.noHit.title', { n: ordinal(innings, i18n.language) })}</div>
                                        <div className="text-[13px] font-semibold">{text}</div>
                                        {names.length > 0 && <div className="truncate text-[12px] font-bold opacity-80">{names.join(' · ')}</div>}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};

// ---------------------------------------------------------------- entrada

/** Escena PRO de una jugada. La elige según el tipo; las que no tienen escena propia las pinta el Lite. */
export const ProPlayAnimation: React.FC<ProPlayAnimationProps> = ({ event, gamePk, game, onDone }) => {
    const motion = useMotion();
    const reduce = !motion.animate;
    const cine = motion.mode === 'cine' && motion.animate;
    const scale = cine ? CINE_SCALE : 1;
    const pro = useGamePro(gamePk ?? undefined, !!gamePk);
    const winProb = useWinProb(gamePk ?? undefined, undefined, cine && !!gamePk);
    const play = event.atBat ? proPlayOf(pro.data, event.atBat.i) : undefined;

    if (isFieldScene(event.kind)) return <FieldScene event={event} play={play} pro={pro.data} winProb={winProb.data} scale={scale} cine={cine} reduce={reduce} onDone={onDone} />;
    if (event.kind === 'k') return <StrikeoutScene event={event} scale={scale} reduce={reduce} onDone={onDone} />;
    if (event.kind === 'pitchingChange') return <ChangeScene event={event} pro={pro.data} game={game} scale={scale} reduce={reduce} onDone={onDone} />;
    if (event.kind === 'noHitter') return <NoHitScene event={event} pro={pro.data} scale={scale} reduce={reduce} onDone={onDone} />;
    return null;
};

/** Texto corto de una jugada para listas («Te lo perdiste»): la narración de MLB en el idioma de la app */
export const playText = (desc: string, lang: string) => describePlay(desc, lang);
