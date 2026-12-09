// «Ver las animaciones en acción» (Más › Preferencias PRO): cada escena con una jugada real del último juego terminado de
// la liga, el nivel de animación (Grandes, Todas, Cine, Apagadas) y la coreografía de la escena elegida con sus tiempos de
// verdad. Igual que AnimationShowcase de la web: aquí es un Modal a pantalla completa y las jugadas salen encima (arriba,
// como en el juego en vivo). «Atrás» o el botón de atrás de Android la cierran (si hay una jugada en escena, primero esa).
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
    Zap,
    type LucideIcon
} from 'lucide-react-native';
import type { GameDetail } from '../../../types';
import { useLeague } from '../../../state/league';
import { usePreferences, type AnimationMode } from '../../../state/preferences';
import { useGame, useSchedule } from '../../../lib/queries';
import { proPlayOf, useGamePro } from '../../../lib/pro/juego';
import { formatShortDate, localeFor } from '../../../lib/format';
import { useColors } from '../../../theme/theme';
import { PRO_GRADIENT, alpha, radius, shadow } from '../../../theme/tokens';
import { ProBadge, Skeleton, TeamLogo, Txt } from '../../ui';
import { LitePlayAnimation } from '../../gamecast/PlayAnimation';
import { ChoiceGroup } from '../mas/ChoiceGroup';
import { GradientCard, ModuleHeader, ProButton, ProNote, StatTile, useMotion, useProColors } from '../kit';
import { MissedCard } from './MissedCard';
import { ProPlayAnimation } from './ProPlayAnimation';
import { fieldOf } from './field';
import { CINE_SCALE, FIXED_MS, fieldScript, hasProScene, isFieldScene } from './scenes';
import { NEW_SCENES, battedWithSpot, showcaseScenes, type Scene, type SceneId } from './showcase';

const ICONS: Record<SceneId, LucideIcon> = {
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

const GAP = 8;

const seconds = (ms: number, lang: string) => `${(ms / 1000).toLocaleString(localeFor(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

const available = (item: Scene) => !!item.event || !!item.missed;

type PillTone = 'up' | 'warn' | 'none';

export const AnimationShowcase: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const { t, i18n } = useTranslation();
    const lang = i18n.language;
    const colors = useColors();
    const pro = useProColors();
    const motion = useMotion();
    const insets = useSafeAreaInsets();
    const { activeLeague } = useLeague();
    const { animationMode, setAnimationMode } = usePreferences();
    const schedule = useSchedule(activeLeague);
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
    // Los extras PRO quedan en la caché: de ahí los leen las escenas (useCachedPro)
    const proQuery = useGamePro(latest?.gamePk, !!latest);
    const scenes = useMemo(() => (game ? showcaseScenes(game) : []), [game]);
    const [picked, setSelected] = useState<SceneId>('hr');
    const [playing, setPlaying] = useState<{ scene: Scene; n: number } | null>(null);
    const [gridWidth, setGridWidth] = useState(0);
    // Si la elegida no pasó en este juego, la primera que sí
    const pickedScene = scenes.find((item) => item.id === picked);
    const scene = (pickedScene && available(pickedScene) ? pickedScene : scenes.find(available)) ?? pickedScene ?? null;
    const selected = scene?.id ?? picked;
    const cine = motion.mode === 'cine' && motion.animate;
    const scale = cine ? CINE_SCALE : 1;
    const { size, real } = fieldOf(proQuery.data?.game.venue.field);

    const durationOf = (item: Scene) => {
        if (item.missed) return 8300;
        const event = item.event;
        if (!event) return null;
        if (isFieldScene(event.kind)) return fieldScript(event, event.atBat ? proPlayOf(proQuery.data, event.atBat.i) : undefined, scale, size).total;
        if (hasProScene(event)) return Math.round((FIXED_MS[event.kind] ?? 2500) * scale);
        return null;
    };
    const durationText = (item: Scene) => {
        const ms = durationOf(item);
        return ms === null ? t('pro.animaciones.showcase.liteScene') : seconds(ms, lang);
    };

    const play = () => {
        if (scene && available(scene)) setPlaying((current) => ({ scene, n: (current?.n ?? 0) + 1 }));
    };
    const stop = () => setPlaying(null);
    const batted = game ? battedWithSpot(game) : null;
    const usable = scenes.filter(available).length;
    const play0 = scene?.event?.atBat ? proPlayOf(proQuery.data, scene.event.atBat.i) : undefined;
    const script = scene?.event && isFieldScene(scene.event.kind) ? fieldScript(scene.event, play0, scale, size) : null;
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
              scene?.event?.runs?.count ? { label: t('pro.animaciones.showcase.phase.score', { count: scene.event.runs.count }), from: script.scoreAt, to: script.scoreAt + 700 } : null
          ].filter((item): item is { label: string; from: number; to: number } => !!item)
        : [];
    const phaseColors = [PRO_GRADIENT[0], PRO_GRADIENT[1], PRO_GRADIENT[2], pro.warn, pro.up, colors.accent];
    const phaseColor = (index: number) => phaseColors[index % phaseColors.length];
    // Dos columnas en pantallas angostas (menos de 380 de ancho), tres en las demás
    const columns = gridWidth > 0 && gridWidth < 348 ? 2 : 3;
    const cell = gridWidth > 0 ? (gridWidth - GAP * (columns - 1)) / columns : undefined;

    const pill = (text: string, tone: PillTone) => {
        const ink = tone === 'up' ? pro.up : tone === 'warn' ? pro.warn : colors.muted;
        const bg = tone === 'up' ? alpha(pro.up, 0.15) : tone === 'warn' ? alpha(pro.warn, 0.15) : colors.raised;
        return (
            <View style={{ flexShrink: 0, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: bg }}>
                <Txt size={11} weight="bold" color={ink}>
                    {text}
                </Txt>
            </View>
        );
    };
    const source = (title: string, hint: string, badge: React.ReactNode) => (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Txt size={13} weight="bold">
                    {title}
                </Txt>
                <Txt size={12} tone="muted">
                    {hint}
                </Txt>
            </View>
            {badge}
        </View>
    );

    let body: React.ReactNode;
    if (schedule.isLoading || (latest && gameQuery.isLoading))
        body = (
            <View style={{ gap: 12, marginTop: 20 }}>
                <Skeleton height={48} round={radius.tile} />
                <Skeleton height={300} />
            </View>
        );
    else if (!latest || !game)
        body = (
            <ProNote tone="neutral" style={{ marginTop: 20 }}>
                {gameQuery.isError ? t('pro.animaciones.showcase.error') : t('pro.animaciones.showcase.noGame')}
            </ProNote>
        );
    else
        body = (
            <View style={{ gap: 24, marginTop: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ flexDirection: 'row', flexShrink: 0 }}>
                        {[game.away, game.home].map((team, index) => (
                            <View
                                key={team.id}
                                style={{ width: 36, height: 36, borderRadius: 18, marginLeft: index ? -8 : 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderWidth: 2, borderColor: colors.bg }}
                            >
                                <TeamLogo team={team} size={24} />
                            </View>
                        ))}
                    </View>
                    <Txt size={13} tone="muted" style={{ flex: 1, minWidth: 0, lineHeight: 18 }}>
                        {t('pro.animaciones.showcase.source')}{' '}
                        <Txt size={13} weight="extrabold">
                            {game.away.name} {game.away.runs}-{game.home.runs} {game.home.name}
                        </Txt>
                        {game.date ? ` · ${formatShortDate(game.date, lang)}` : ''} · {game.venue}
                    </Txt>
                </View>

                <View style={{ flexDirection: 'row', gap: GAP }}>
                    <StatTile size="sm" countTo={usable} format={(n) => String(Math.round(n))} label={t('pro.animaciones.showcase.scenes')} style={{ flex: 1 }} />
                    <StatTile size="sm" value={`≤${seconds(Math.round(3500 * scale), lang)}`} label={t('pro.animaciones.showcase.perPlay')} style={{ flex: 1 }} />
                    {batted && <StatTile size="sm" value={`${batted.withSpot}/${batted.total}`} label={t('pro.animaciones.showcase.batted')} style={{ flex: 1 }} />}
                </View>

                <View>
                    <ModuleHeader title={t('pro.animaciones.showcase.pick')} style={{ marginBottom: 12 }} />
                    <View
                        role="radiogroup"
                        accessibilityLabel={t('pro.animaciones.showcase.pick')}
                        onLayout={(event) => setGridWidth(Math.floor(event.nativeEvent.layout.width))}
                        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}
                    >
                        {scenes.map((item) => {
                            const Icon = ICONS[item.id] ?? Circle;
                            const on = item.id === selected;
                            const ok = available(item);
                            const name = t(`pro.animaciones.showcase.scene.${item.id}`);
                            const detail = ok ? [durationText(item), BIG.includes(item.id) ? t('pro.animaciones.showcase.big') : null].filter(Boolean).join(' · ') : t('pro.animaciones.showcase.notInGame');
                            return (
                                <Pressable
                                    key={item.id}
                                    role="radio"
                                    aria-checked={on}
                                    disabled={!ok}
                                    accessibilityState={{ disabled: !ok, checked: on }}
                                    accessibilityLabel={`${name}, ${detail}`}
                                    onPress={() => setSelected(item.id)}
                                    style={({ pressed }) => [
                                        {
                                            width: cell ?? '31%',
                                            minHeight: 84,
                                            gap: 4,
                                            borderRadius: radius.tile,
                                            padding: 12,
                                            backgroundColor: colors.surface,
                                            borderWidth: on ? 2 : 1,
                                            borderColor: on ? PRO_GRADIENT[1] : alpha(colors.line, 0.08),
                                            opacity: !ok ? 0.45 : pressed ? 0.85 : 1
                                        },
                                        shadow(on ? 'float' : 'card')
                                    ]}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4 }}>
                                        <Icon size={20} color={colors.ink} />
                                        {NEW_SCENES.includes(item.id) && (
                                            <View style={{ borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: alpha(colors.accent, 0.15) }}>
                                                <Txt size={9} weight="extrabold" tone="accentInk" style={{ letterSpacing: 0.7 }}>
                                                    {t('pro.animaciones.showcase.new')}
                                                </Txt>
                                            </View>
                                        )}
                                    </View>
                                    <Txt size={14} weight="extrabold" style={{ lineHeight: 17 }}>
                                        {name}
                                    </Txt>
                                    <Txt size={11} tone="muted">
                                        {detail}
                                    </Txt>
                                </Pressable>
                            );
                        })}
                    </View>
                    <Txt size={12} tone="muted" style={{ marginTop: 8, lineHeight: 16 }}>
                        {t('pro.animaciones.showcase.legend')}
                    </Txt>
                </View>

                {scene && available(scene) && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                        <ProButton
                            variant="gradient"
                            size="lg"
                            label={t('pro.animaciones.showcase.play', { scene: t(`pro.animaciones.showcase.scene.${scene.id}`) })}
                            icon={(color) => (playing ? <RotateCcw size={20} color={color} /> : <Play size={20} color={color} />)}
                            onPress={play}
                            disabled={animationMode === 'off' && !scene.missed}
                        />
                        <Txt size={13} tone="muted" accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
                            {animationMode === 'off' && !scene.missed
                                ? t('pro.animaciones.showcase.offNote')
                                : playing
                                  ? t('pro.animaciones.showcase.playing', { time: durationText(scene) })
                                  : t('pro.animaciones.showcase.ready', { time: durationText(scene) })}
                        </Txt>
                    </View>
                )}

                <View style={{ gap: 8 }}>
                    <Txt weight="extrabold" accessibilityRole="header">
                        {t('pro.mas.prefs.animation')}
                    </Txt>
                    <ChoiceGroup<AnimationMode>
                        grid
                        label={t('pro.mas.prefs.animation')}
                        value={animationMode}
                        onChange={setAnimationMode}
                        options={LEVELS.map((mode) => ({ value: mode, label: mode === 'cine' ? t('pro.mas.prefs.cine') : t(`more.animationMode.${mode}`), special: mode === 'cine' }))}
                    />
                    <Txt size={13} style={{ lineHeight: 18, opacity: 0.85 }}>
                        {t(`pro.mas.prefs.animationHint.${animationMode}`)}
                    </Txt>
                </View>

                {script && scene && (
                    <GradientCard>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                                <Txt eyebrow>{t('pro.animaciones.showcase.choreo')}</Txt>
                                <Txt size={18} weight="black" accessibilityRole="header">
                                    {t(`pro.animaciones.showcase.scene.${scene.id}`)}
                                </Txt>
                            </View>
                            <Txt condensed size={24} tabular>
                                {seconds(script.total, lang)}
                            </Txt>
                        </View>
                        <View
                            accessible
                            accessibilityRole="image"
                            accessibilityLabel={phases.map((phase) => `${phase.label}: ${seconds(phase.from, lang)} – ${seconds(phase.to, lang)}`).join('; ')}
                            style={{ height: 28, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.raised }}
                        >
                            {phases.map((phase, index) => (
                                <View
                                    key={phase.label}
                                    style={{
                                        position: 'absolute',
                                        top: 4 + (index % 2) * 11,
                                        height: 8,
                                        borderRadius: 4,
                                        left: `${(phase.from / script.total) * 100}%`,
                                        width: `${Math.max(1.5, ((Math.min(script.total, phase.to) - phase.from) / script.total) * 100)}%`,
                                        backgroundColor: phaseColor(index)
                                    }}
                                />
                            ))}
                        </View>
                        <View style={{ marginTop: 12, gap: 6 }}>
                            {phases.map((phase, index) => (
                                <View key={phase.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: phaseColor(index) }} />
                                    <Txt size={13} style={{ flex: 1, minWidth: 0 }}>
                                        {phase.label}
                                    </Txt>
                                    <Txt size={13} tone="muted" tabular>
                                        {(phase.from / 1000).toFixed(2)}–{(Math.min(script.total, phase.to) / 1000).toFixed(2)} s
                                    </Txt>
                                </View>
                            ))}
                        </View>
                        <Txt eyebrow style={{ marginTop: 16 }}>
                            {t('pro.animaciones.showcase.sources')}
                        </Txt>
                        <View style={{ marginTop: 8, gap: 8 }}>
                            {source(
                                t('pro.animaciones.showcase.data.batted'),
                                script.flight
                                    ? t('pro.animaciones.showcase.data.battedHint', { ev: script.flight.ev ?? '—', la: script.flight.la ?? '—', ft: script.flight.measured ?? '—' })
                                    : t('pro.animaciones.showcase.data.noBatted'),
                                pill(script.flight ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.na'), script.flight ? 'up' : 'none')
                            )}
                            {source(
                                t('pro.animaciones.showcase.data.park', { park: proQuery.data?.game.venue.name ?? game.venue }),
                                t(`pro.animaciones.showcase.data.park_${real}`, { lf: size.leftLine, cf: size.center, rf: size.rightLine }),
                                pill(real === 'real' ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.partial'), real === 'real' ? 'up' : 'warn')
                            )}
                            {source(
                                t('pro.animaciones.showcase.data.runners'),
                                play0?.runners.length ? t('pro.animaciones.showcase.data.runnersHint', { count: play0.runners.length }) : t('pro.animaciones.showcase.data.noRunners'),
                                pill(play0?.runners.length ? t('pro.animaciones.showcase.data.arrives') : t('pro.animaciones.showcase.data.na'), play0?.runners.length ? 'up' : 'none')
                            )}
                        </View>
                    </GradientCard>
                )}
                <Txt size={12} tone="muted" style={{ lineHeight: 16 }}>
                    {t('pro.animaciones.showcase.footer')}
                </Txt>
            </View>
        );

    return (
        <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent onRequestClose={() => (playing ? stop() : onClose())} supportedOrientations={['portrait']}>
            <View style={{ flex: 1, backgroundColor: colors.bg }}>
                <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32, paddingHorizontal: 16, width: '100%', maxWidth: 768, alignSelf: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <Pressable
                            onPress={onClose}
                            accessibilityRole="button"
                            accessibilityLabel={t('pro.animaciones.showcase.back')}
                            hitSlop={4}
                            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, opacity: pressed ? 0.8 : 1 })}
                        >
                            <ArrowLeft size={20} color={colors.ink} />
                        </Pressable>
                        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Txt size={24} weight="black" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1, letterSpacing: -0.4 }}>
                                {t('pro.animaciones.showcase.title')}
                            </Txt>
                            <ProBadge />
                        </View>
                    </View>
                    {body}
                </ScrollView>

                {playing &&
                    game &&
                    playing.scene.event &&
                    (hasProScene(playing.scene.event) ? (
                        <ProPlayAnimation key={playing.n} event={playing.scene.event} game={game} onDone={stop} />
                    ) : (
                        <LitePlayAnimation key={playing.n} event={playing.scene.event} onDone={stop} />
                    ))}
                {playing && game && playing.scene.missed && <MissedCard key={playing.n} summary={playing.scene.missed} away={game.away} home={game.home} onClose={stop} />}
            </View>
        </Modal>
    );
};
