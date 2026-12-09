import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft,
    ArrowLeftRight,
    Ban,
    Circle,
    CircleSlash,
    Diamond,
    Flag,
    Footprints,
    Hand,
    History,
    MoveUpRight,
    Play,
    RotateCcw,
    Shuffle,
    Sparkles,
    Trophy,
    UserPlus,
    Zap
} from 'lucide-react';
import type { GameDetail } from '../../../types';
import { useLeague } from '../../../store/LeagueContext';
import { usePreferences, type AnimationMode } from '../../../store/preferences';
import { useGame, useSchedule } from '../../../lib/queries';
import { proPlayOf, useGamePro } from '../../../lib/pro/juego';
import { formatShortDate } from '../../../lib/format';
import { useMotion } from '../../../lib/motion';
import { TeamLogo } from '../../ui/TeamLogo';
import { Skeleton } from '../../ui/States';
import { LitePlayAnimation } from '../../gamecast/PlayAnimation';
import { ChoiceGroup } from '../mas/ChoiceGroup';
import { GradientCard, ModuleHeader, ProButton, ProNote, StatTile } from '../kit';
import { MissedCard } from './MissedCard';
import { ProPlayAnimation } from './ProPlayAnimation';
import { fieldOf } from './field';
import { CINE_SCALE, FIXED_MS, fieldScript, hasProScene, isFieldScene } from './scenes';
import { NEW_SCENES, battedWithSpot, showcaseScenes, type Scene, type SceneId } from './showcase';

// «Ver las animaciones en acción»: cada escena con una jugada real del último juego terminado de la liga, el nivel
// de animación (Grandes, Todas, Cine, Apagadas) y la coreografía de la escena elegida con sus tiempos de verdad.
// Es una vista a pantalla completa (las jugadas salen encima). Escape o «Atrás» la cierran.

const ICONS: Record<SceneId, typeof Play> = {
    hr: MoveUpRight,
    double: Diamond,
    single: Diamond,
    out: CircleSlash,
    k: Ban,
    run: Footprints,
    inning: Flag,
    steal: Zap,
    wildPitch: Shuffle,
    walk: Footprints,
    error: Hand,
    pitchingChange: ArrowLeftRight,
    pinchHitter: UserPlus,
    noHitter: Sparkles,
    final: Trophy,
    missed: History
};

/** Las que salen también con «Grandes» en los juegos que no son de tu equipo */
const BIG: SceneId[] = ['hr', 'k', 'inning', 'noHitter', 'final'];

const LEVELS: AnimationMode[] = ['cine', 'all', 'smart', 'off'];

const seconds = (ms: number, lang: string) => `${(ms / 1000).toLocaleString(lang.startsWith('en') ? 'en-US' : 'es-DO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

export const AnimationShowcase: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const motion = useMotion();
    const { activeLeague } = useLeague();
    const { animationMode, setAnimationMode } = usePreferences();
    const schedule = useSchedule(activeLeague);
    const panel = useRef<HTMLDivElement>(null);
    const back = useRef<HTMLButtonElement>(null);
    // El último juego terminado (con jugadas) de la liga
    const latest = useMemo(
        () =>
            [...(schedule.data?.games ?? [])]
                .filter((game) => game.state === 'final' && !/postponed|cancel/i.test(game.detailedState))
                .sort((a, b) => b.date.localeCompare(a.date))[0],
        [schedule.data]
    );
    const gameQuery = useGame(latest ? String(latest.gamePk) : undefined);
    const game: GameDetail | undefined = gameQuery.data;
    const pro = useGamePro(latest?.gamePk, !!latest);
    const scenes = useMemo(() => (game ? showcaseScenes(game) : []), [game]);
    const [selected, setSelected] = useState<SceneId>('hr');
    const [playing, setPlaying] = useState<{ scene: Scene; n: number } | null>(null);
    const scene = scenes.find((item) => item.id === selected) ?? null;
    const available = (item: Scene) => !!item.event || !!item.missed;
    const cine = motion.mode === 'cine' && motion.animate;
    const scale = cine ? CINE_SCALE : 1;
    const { size, real } = fieldOf(pro.data?.game.venue.field);

    // Escape cierra; el foco entra a «Atrás» y vuelve al botón que la abrió
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        back.current?.focus();
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !playing && onClose();
        document.addEventListener('keydown', onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
            previous?.focus?.();
        };
    }, [onClose, playing]);

    // Si la elegida no pasó en este juego, la primera que sí
    useEffect(() => {
        if (scenes.length && scene && !available(scene)) setSelected(scenes.find(available)?.id ?? 'hr');
    }, [scenes]); // eslint-disable-line react-hooks/exhaustive-deps

    const durationOf = (item: Scene) => {
        if (item.missed) return 8300;
        const event = item.event;
        if (!event) return null;
        if (isFieldScene(event.kind)) return fieldScript(event, event.atBat ? proPlayOf(pro.data, event.atBat.i) : undefined, scale, size).total;
        if (hasProScene(event)) return Math.round((FIXED_MS[event.kind] ?? 2500) * scale);
        return null;
    };
    const durationText = (item: Scene) => {
        const ms = durationOf(item);
        return ms === null ? t('pro.animaciones.showcase.liteScene') : seconds(ms, lang);
    };

    const play = () => scene && available(scene) && setPlaying({ scene, n: (playing?.n ?? 0) + 1 });
    const batted = game ? battedWithSpot(game) : null;
    const usable = scenes.filter(available).length;
    const script = scene?.event && isFieldScene(scene.event.kind) ? fieldScript(scene.event, scene.event.atBat ? proPlayOf(pro.data, scene.event.atBat.i) : undefined, scale, size) : null;
    const play0 = scene?.event?.atBat ? proPlayOf(pro.data, scene.event.atBat.i) : undefined;
    const phases = script
        ? [
              { label: t('pro.animaciones.showcase.phase.contact'), from: 0, to: script.contactAt },
              script.flight ? { label: t('pro.animaciones.showcase.phase.flight', { ft: Math.round(script.flight.measured ?? script.flight.dist) }), from: script.contactAt, to: script.contactAt + script.flightMs } : null,
              script.crossAt !== null ? { label: t('pro.animaciones.showcase.phase.wall'), from: script.crossAt, to: script.crossAt + 700 * scale } : null,
              script.runners.length
                  ? {
                        label: t('pro.animaciones.showcase.phase.runners', { count: script.runners.length }),
                        from: Math.min(...script.runners.map((track) => track.start)),
                        to: Math.max(...script.runners.map((track) => track.start + Math.max(0, track.path.length - 1) * track.legMs))
                    }
                  : null,
              { label: t('pro.animaciones.showcase.phase.title'), from: script.titleAt, to: script.titleAt + 600 * scale },
              scene?.event?.proRuns ? { label: t('pro.animaciones.showcase.phase.score', { count: scene.event.proRuns.count }), from: script.scoreAt, to: script.scoreAt + 700 } : null
          ].filter((item): item is { label: string; from: number; to: number } => !!item)
        : [];
    const PHASE_COLORS = ['rgb(var(--pro-grad-1))', 'rgb(var(--pro-grad-2))', 'rgb(var(--pro-grad-3))', 'rgb(var(--pro-warn))', 'rgb(var(--pro-up))', 'rgb(var(--accent))'];

    return createPortal(
        <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="pro-showcase-title" className="fixed inset-0 z-[44] overflow-y-auto overscroll-contain bg-bg">
            <div className="mx-auto max-w-3xl px-4 pb-[calc(32px+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top,0px)+12px)]">
                <header className="flex items-center gap-3">
                    <button ref={back} type="button" onClick={onClose} aria-label={t('pro.animaciones.showcase.back')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-raised">
                        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <h2 id="pro-showcase-title" className="flex min-w-0 flex-1 items-center gap-2 text-2xl font-black tracking-[-0.4px]">
                        <span className="truncate">{t('pro.animaciones.showcase.title')}</span>
                        <span className="inline-flex shrink-0 items-center rounded-full bg-[image:var(--pro-gradient)] px-2 py-0.5 text-[10px] font-extrabold tracking-[0.14em] text-white">PRO</span>
                    </h2>
                </header>

                {schedule.isLoading || (latest && gameQuery.isLoading) ? (
                    <div className="mt-5 space-y-3">
                        <Skeleton className="h-12 rounded-2xl" />
                        <Skeleton className="h-[300px] rounded-card" />
                    </div>
                ) : !latest || !game ? (
                    <ProNote className="mt-5" tone="neutral">
                        {gameQuery.isError ? t('pro.animaciones.showcase.error') : t('pro.animaciones.showcase.noGame')}
                    </ProNote>
                ) : (
                    <div className="mt-4 space-y-6">
                        <div className="flex items-center gap-3">
                            <span className="flex shrink-0 -space-x-2">
                                {[game.away, game.home].map((team) => (
                                    <span key={team.id} className="flex h-9 w-9 items-center justify-center rounded-full bg-white p-1 ring-2 ring-bg">
                                        <TeamLogo team={team} size={26} />
                                    </span>
                                ))}
                            </span>
                            <p className="min-w-0 text-[13px] leading-snug text-muted">
                                {t('pro.animaciones.showcase.source')}{' '}
                                <b className="font-extrabold text-ink">
                                    {game.away.name} {game.away.runs}-{game.home.runs} {game.home.name}
                                </b>
                                {game.date ? ` · ${formatShortDate(game.date, lang)}` : ''} · {game.venue}
                            </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <StatTile size="sm" countTo={usable} format={(n) => String(Math.round(n))} label={t('pro.animaciones.showcase.scenes')} />
                            <StatTile size="sm" value={`≤${seconds(Math.round(3500 * scale), lang)}`} label={t('pro.animaciones.showcase.perPlay')} />
                            {batted && <StatTile size="sm" value={`${batted.withSpot}/${batted.total}`} label={t('pro.animaciones.showcase.batted')} />}
                        </div>

                        <section aria-labelledby="pro-showcase-pick">
                            <ModuleHeader id="pro-showcase-pick" title={t('pro.animaciones.showcase.pick')} className="mb-3" />
                            <div role="radiogroup" aria-labelledby="pro-showcase-pick" className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
                                {scenes.map((item) => {
                                    const Icon = ICONS[item.id] ?? Circle;
                                    const on = item.id === selected;
                                    const ok = available(item);
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            disabled={!ok}
                                            onClick={() => setSelected(item.id)}
                                            className={`relative flex min-h-[84px] flex-col items-start gap-1 rounded-2xl p-3 text-left transition-colors disabled:opacity-45 ${
                                                on ? 'bg-surface shadow-float ring-2 ring-[rgb(var(--pro-grad-2))]' : 'bg-surface shadow-card ring-1 ring-inset ring-line/[0.08]'
                                            }`}
                                        >
                                            <span className="flex w-full items-start justify-between gap-1">
                                                <Icon className="h-5 w-5" aria-hidden="true" />
                                                {NEW_SCENES.includes(item.id) && <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-extrabold tracking-[0.08em] text-accent-ink">{t('pro.animaciones.showcase.new')}</span>}
                                            </span>
                                            <span className="text-[14px] font-extrabold leading-tight">{t(`pro.animaciones.showcase.scene.${item.id}`)}</span>
                                            <span className="text-[11px] text-muted">
                                                {ok ? [durationText(item), BIG.includes(item.id) ? t('pro.animaciones.showcase.big') : null].filter(Boolean).join(' · ') : t('pro.animaciones.showcase.notInGame')}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="mt-2 text-[12px] text-muted">{t('pro.animaciones.showcase.legend')}</p>
                        </section>

                        {scene && available(scene) && (
                            <div className="flex flex-wrap items-center gap-3">
                                <ProButton variant="gradient" size="lg" icon={playing ? <RotateCcw className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />} onClick={play} disabled={animationMode === 'off' && !scene.missed}>
                                    {t('pro.animaciones.showcase.play', { scene: t(`pro.animaciones.showcase.scene.${scene.id}`) })}
                                </ProButton>
                                <span className="text-[13px] text-muted" aria-live="polite">
                                    {animationMode === 'off' && !scene.missed
                                        ? t('pro.animaciones.showcase.offNote')
                                        : playing
                                          ? t('pro.animaciones.showcase.playing', { time: durationText(scene) })
                                          : t('pro.animaciones.showcase.ready', { time: durationText(scene) })}
                                </span>
                            </div>
                        )}

                        <section aria-labelledby="pro-showcase-level" className="space-y-2">
                            <h3 id="pro-showcase-level" className="font-extrabold">
                                {t('pro.mas.prefs.animation')}
                            </h3>
                            <ChoiceGroup<AnimationMode>
                                grid
                                label={t('pro.mas.prefs.animation')}
                                value={animationMode}
                                onChange={setAnimationMode}
                                options={LEVELS.map((mode) => ({ value: mode, label: mode === 'cine' ? t('pro.mas.prefs.cine') : t(`more.animationMode.${mode}`), special: mode === 'cine' }))}
                            />
                            <p className="text-[13px] text-ink/85">{t(`pro.mas.prefs.animationHint.${animationMode}`)}</p>
                        </section>

                        {script && scene && (
                            <GradientCard aria-labelledby="pro-showcase-steps">
                                <div className="mb-3 flex items-baseline justify-between gap-3">
                                    <div>
                                        <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.animaciones.showcase.choreo')}</p>
                                        <h3 id="pro-showcase-steps" className="text-lg font-black">
                                            {t(`pro.animaciones.showcase.scene.${scene.id}`)}
                                        </h3>
                                    </div>
                                    <span className="font-condensed text-2xl font-extrabold">{seconds(script.total, lang)}</span>
                                </div>
                                <div role="img" aria-label={phases.map((phase) => `${phase.label}: ${seconds(phase.from, lang)} – ${seconds(phase.to, lang)}`).join('; ')} className="relative h-7 overflow-hidden rounded-full bg-raised">
                                    {phases.map((phase, index) => (
                                        <span
                                            key={phase.label}
                                            aria-hidden="true"
                                            className="absolute h-2 rounded-full"
                                            style={{
                                                top: 4 + (index % 2) * 11,
                                                left: `${(phase.from / script.total) * 100}%`,
                                                width: `${Math.max(1.5, ((Math.min(script.total, phase.to) - phase.from) / script.total) * 100)}%`,
                                                background: PHASE_COLORS[index % PHASE_COLORS.length]
                                            }}
                                        />
                                    ))}
                                </div>
                                <ul className="mt-3 space-y-1.5">
                                    {phases.map((phase, index) => (
                                        <li key={phase.label} className="flex items-center gap-2 text-[13px]">
                                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: PHASE_COLORS[index % PHASE_COLORS.length] }} aria-hidden="true" />
                                            <span className="min-w-0 flex-1">{phase.label}</span>
                                            <span className="shrink-0 tabular-nums text-muted">
                                                {(phase.from / 1000).toFixed(2)}–{(Math.min(script.total, phase.to) / 1000).toFixed(2)} s
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <h4 className="mt-4 text-[11px] font-extrabold uppercase tracking-[1.4px] text-muted">{t('pro.animaciones.showcase.sources')}</h4>
                                <ul className="mt-2 space-y-2 text-[13px]">
                                    <li className="flex items-start justify-between gap-3">
                                        <span>
                                            <b className="font-bold">{t('pro.animaciones.showcase.data.batted')}</b>
                                            <span className="block text-[12px] text-muted">{script.flight ? t('pro.animaciones.showcase.data.battedHint', { ev: script.flight.ev ?? '—', la: script.flight.la ?? '—', ft: script.flight.measured ?? '—' }) : t('pro.animaciones.showcase.data.noBatted')}</span>
                                        </span>
                                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${script.flight ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : 'bg-raised text-muted'}`}>{script.flight ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.na')}</span>
                                    </li>
                                    <li className="flex items-start justify-between gap-3">
                                        <span>
                                            <b className="font-bold">{t('pro.animaciones.showcase.data.park', { park: pro.data?.game.venue.name ?? game.venue })}</b>
                                            <span className="block text-[12px] text-muted">{t(`pro.animaciones.showcase.data.park_${real}`, { lf: size.leftLine, cf: size.center, rf: size.rightLine })}</span>
                                        </span>
                                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${real === 'real' ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : 'bg-[rgb(var(--pro-warn)/0.15)] text-[rgb(var(--pro-warn))]'}`}>
                                            {real === 'real' ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.partial')}
                                        </span>
                                    </li>
                                    <li className="flex items-start justify-between gap-3">
                                        <span>
                                            <b className="font-bold">{t('pro.animaciones.showcase.data.runners')}</b>
                                            <span className="block text-[12px] text-muted">{play0?.runners.length ? t('pro.animaciones.showcase.data.runnersHint', { count: play0.runners.length }) : t('pro.animaciones.showcase.data.noRunners')}</span>
                                        </span>
                                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${play0?.runners.length ? 'bg-[rgb(var(--pro-up)/0.15)] text-[rgb(var(--pro-up))]' : 'bg-raised text-muted'}`}>
                                            {play0?.runners.length ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.na')}
                                        </span>
                                    </li>
                                </ul>
                            </GradientCard>
                        )}
                        <p className="text-[12px] leading-snug text-muted">{t('pro.animaciones.showcase.footer')}</p>
                    </div>
                )}
            </div>

            {playing && game && playing.scene.event && (hasProScene(playing.scene.event) ? (
                <ProPlayAnimation key={playing.n} event={playing.scene.event} gamePk={game.gamePk} game={game} onDone={() => setPlaying(null)} />
            ) : (
                <LitePlayAnimation key={playing.n} event={playing.scene.event} onDone={() => setPlaying(null)} timed />
            ))}
            {playing && game && playing.scene.missed && <MissedCard key={playing.n} summary={playing.scene.missed} game={game} layer={46} onClose={() => setPlaying(null)} />}
        </div>,
        document.body
    );
};
