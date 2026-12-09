import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, CloudSun, Footprints, Gavel, MapPin, ShieldCheck, Trophy } from 'lucide-react';
import type { GameDetail, TopPerformer } from '../../../types';
import type { GamePro, WinProb } from '../../../lib/pro/juego';
import { inningName, isNotPlayed } from '../../../lib/baseball';
import { useGamePro, useWinProb } from '../../../lib/pro/juego';
import { MOTION_EASE, MOTION_MS, motionStyle, useMotion } from '../../../lib/motion';
import { BottomSheet } from '../../ui/BottomSheet';
import { NoHitterBanner, StaleNotice } from '../../game/LiveExtras';
import { FieldButton } from '../../field/FieldView';
import { LiveProPanel } from '../LiveProPanel';
import { Chip, ChipRow, Flash, ModuleHeader, Odometer, PlusOne, ProSegmented, UpdatedAgo, segmentedPanelProps, shortName, teamInk, toCelsius, useChanged, useNow } from '../kit';
import { ProLive } from './vivo/ProLive';
import { ContactTab } from './vivo/ContactTab';
import { FieldTab } from './vivo/FieldTab';
import { CountDots } from './vivo/parts';
import { ProZone } from './zona/ProZone';
import { ProPlays } from './jugadas/ProPlays';
import { ProBox } from './box/ProBox';
import { ProPreview } from './previa/ProPreview';
import { ProFinal } from './final/ProFinal';

// Juego en modo PRO (armazón). GamePage pinta la cabecera de siempre (GameHero) y, con useIsPro(), esto debajo:
//   franja de datos del juego → bloques del estado (previa / en vivo / final) → pestañas de detalle → hojas.
// Cada estado vive en su carpeta (previa, vivo, final, jugadas, box, zona) y lo llena su parte.

export interface ProGameProps {
    game: GameDetail;
    onShare: () => void;
    onSharePerformer: (performer: TopPerformer) => void;
    /** Cuándo llegó la última lectura (dataUpdatedAt de react-query): «Actualizado hace 3 s» */
    fetchedAt?: number;
}

export type ProGameSheet = 'zone' | 'plays' | null;
export type ProGameTab = 'plays' | 'pitchers' | 'contact' | 'box' | 'field';
type PlaysView = 'plays' | 'box';

// Pestañas del detalle: en vivo con Jugadas y En el terreno; en el final la jugada a jugada está en la hoja
const TABS: Record<'live' | 'final', ProGameTab[]> = {
    live: ['plays', 'pitchers', 'contact', 'box', 'field'],
    final: ['pitchers', 'contact', 'box']
};

// Cada cuánto relee el juego en vivo (gameInterval: ~5 s): el anillo de «Actualizado» se vacía en ese tiempo
const LIVE_READ_MS = 5000;

/** Fase o serie del juego en palabras: «Serie final · juego 6 de 7 · AGU lidera 3-2», «Round Robin» */
const usePhase = (game: GameDetail) => {
    const { t } = useTranslation();
    const series = game.series;
    if (series?.name) {
        const parts = [series.game && series.total ? t('pro.kit.game.series', { name: series.name, game: series.game, total: series.total }) : series.game ? t('pro.kit.game.seriesGame', { name: series.name, game: series.game }) : series.name];
        const leader = series.leaderId === game.away.id ? game.away : series.leaderId === game.home.id ? game.home : null;
        if (series.over && leader) parts.push(t('pro.kit.game.seriesWon', { team: leader.abbrev, wins: series.wins, losses: series.losses }));
        else if (series.tied && (series.wins || series.losses)) parts.push(t('pro.kit.game.seriesTied', { wins: series.wins, losses: series.losses }));
        else if (leader) parts.push(t('pro.kit.game.seriesLead', { team: leader.abbrev, wins: series.wins, losses: series.losses }));
        return parts.join(' · ');
    }
    if (game.league === 'lidom' && game.gameType && ['R', 'L', 'W'].includes(game.gameType)) return t(`pro.kit.game.phase.${game.gameType}`);
    return null;
};

/** Anillo que se vacía hasta la próxima lectura (cada ~5 s en vivo). Decorativo: el texto de al lado dice la hora. */
const ReadRing: React.FC<{ at: number | undefined }> = ({ at }) => {
    const now = useNow(1000);
    const left = at ? Math.max(0, 1 - (now - at) / LIVE_READ_MS) : 0;
    return (
        <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" className="-rotate-90">
            <circle cx={6} cy={6} r={4.5} fill="none" className="stroke-line/20" strokeWidth={2} />
            <circle cx={6} cy={6} r={4.5} fill="none" className="stroke-ball" strokeWidth={2} pathLength={1} strokeDasharray={`${left} 1`} />
        </svg>
    );
};

/** Viento de MLB en palabras: «9 km/h hacia el jardín derecho», con la flecha hacia donde sopla */
const useWind = (pro?: GamePro) => {
    const { t } = useTranslation();
    const wind = pro?.game.weather?.wind;
    if (!wind || wind.mph === null) return null;
    const kmh = Math.round(wind.mph * 1.609);
    const field = wind.field ? t(`pro.vivo.strip.field.${wind.field}`) : null;
    const text =
        wind.dir === 'calm' || wind.mph === 0
            ? t('pro.vivo.strip.windCalm')
            : wind.dir === 'out' && field
              ? t('pro.vivo.strip.windOut', { kmh, field })
              : wind.dir === 'in' && field
                ? t('pro.vivo.strip.windIn', { kmh, field })
                : wind.dir === 'cross'
                  ? t('pro.vivo.strip.windCross', { kmh })
                  : t('pro.vivo.strip.windOther', { kmh });
    return { text, deg: wind.dir === 'calm' || wind.mph === 0 ? null : wind.deg };
};

// Franja bajo la cabecera: fase o serie, demora, estadio, clima en °C con el viento, árbitro de home, retos ABS,
// visitas al montículo y «Actualizado hace…» (solo datos reales: lo que MLB no manda no sale)
const ProGameStrip: React.FC<{ game: GameDetail; pro?: GamePro; fetchedAt?: number }> = ({ game, pro, fetchedAt }) => {
    const { t } = useTranslation();
    const phase = usePhase(game);
    const celsius = pro?.game.weather?.tempC ?? toCelsius(game.weather?.temp);
    const condition = game.weather?.condition ? t(`pro.vivo.strip.sky.${game.weather.condition.replace(/[^A-Za-z]/g, '')}`, { defaultValue: game.weather.condition }) : null;
    const wind = useWind(pro);
    const home = pro?.game.officials.find((official) => official.type === 'Home Plate');
    const abs = pro?.abs;
    const visits = pro?.moundVisits;
    const pair = (side: 'away' | 'home', used: number, left: number | null) => `${game[side].abbrev} ${used}/${left === null ? '—' : used + left}`;
    const weather = [celsius !== null && celsius !== undefined ? `${celsius} °C` : null, condition].filter(Boolean).join(' · ');
    return (
        <ChipRow label={t('pro.kit.game.info')} bleed={false} className="px-4 pt-3">
            {phase && (
                <Chip tone="accent" icon={game.series?.championship ? <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> : undefined}>
                    {phase}
                </Chip>
            )}
            {game.reason && <Chip tone="warn">{t('pro.kit.game.delay', { reason: game.reason })}</Chip>}
            {game.venue && <Chip icon={<MapPin className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}>{game.venue}</Chip>}
            {(weather || wind) && (
                <Chip icon={<CloudSun className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}>
                    {weather}
                    {wind && (
                        <span className="inline-flex items-center gap-1 text-accent-ink">
                            {weather ? <span className="text-ink"> · </span> : null}
                            {typeof wind.deg === 'number' && <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" style={{ transform: `rotate(${wind.deg}deg)` }} />}
                            {wind.text}
                        </span>
                    )}
                </Chip>
            )}
            {home && <Chip icon={<Gavel className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}>{t('pro.vivo.strip.umpire', { name: shortName(home.name) })}</Chip>}
            {/* relative: el texto para el lector (sr-only) queda dentro de la franja que se desliza */}
            {abs && (
                <Chip className="relative" icon={<ShieldCheck className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}>
                    <span aria-hidden="true">{t('pro.vivo.strip.abs', { away: `${game.away.abbrev} ${abs.away.ok}/${abs.away.fail}`, home: `${game.home.abbrev} ${abs.home.ok}/${abs.home.fail}` })}</span>
                    <span className="sr-only">{t('pro.vivo.strip.absAria', { away: game.away.abbrev, awayOk: abs.away.ok, awayFail: abs.away.fail, home: game.home.abbrev, homeOk: abs.home.ok, homeFail: abs.home.fail })}</span>
                </Chip>
            )}
            {visits && (visits.away.used > 0 || visits.home.used > 0) && (
                <Chip icon={<Footprints className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}>
                    {t('pro.vivo.strip.visits', { away: pair('away', visits.away.used, visits.away.left), home: pair('home', visits.home.used, visits.home.left) })}
                </Chip>
            )}
            {game.state === 'live' && (
                <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-raised px-2.5">
                    <ReadRing at={fetchedAt} />
                    <UpdatedAgo at={fetchedAt || game.updatedAt} />
                </span>
            )}
        </ChipRow>
    );
};

// Barra de mando: al bajar, la cabecera se va y esto queda fijo arriba (las dos franjas de color con el marcador
// tipo odómetro y el «+1» al anotar, el mini diamante, la entrada, el conteo y los puntos de bolas, strikes y outs).
// Repite lo que dice la cabecera, así que es solo visual (aria-hidden); solo el mini diamante se toca (abre el terreno)
// y no entra con el tabulador (el diamante grande de la situación hace lo mismo).
const ScoreSide: React.FC<{ team: GameDetail['away']; align: 'start' | 'end' }> = ({ team, align }) => {
    const scored = useChanged(team.runs);
    return (
        <span className={`relative flex h-full min-w-0 items-center gap-2 px-3 ${align === 'end' ? 'flex-row-reverse' : ''}`} style={{ backgroundColor: team.color, color: teamInk(team.color) }}>
            <span className="text-[13px] font-extrabold">{team.abbrev}</span>
            <Flash value={team.runs} tone="up" className="px-0.5">
                <Odometer value={team.runs} className="font-condensed text-[26px] font-extrabold leading-none" />
            </Flash>
            <PlusOne trigger={scored} className={`top-0.5 text-xs font-extrabold ${align === 'end' ? 'left-1' : 'right-1'}`}>
                +1
            </PlusOne>
        </span>
    );
};

const ProScoreBar: React.FC<{ game: GameDetail; visible: boolean; fetchedAt?: number }> = ({ game, visible, fetchedAt }) => {
    const { i18n } = useTranslation();
    const motion = useMotion();
    const batting = game.inning?.isTop ? game.away : game.home;
    const between = game.inning?.state === 'Middle' || game.inning?.state === 'End';
    return (
        <div
            aria-hidden="true"
            className="fixed inset-x-0 top-0 z-30 mx-auto max-w-3xl px-3 pt-[calc(env(safe-area-inset-top)+8px)]"
            style={{
                transform: visible ? 'none' : 'translateY(-120%)',
                opacity: visible ? 1 : 0,
                pointerEvents: 'none',
                transition: motion.animate ? `transform ${MOTION_MS.tab}ms ${MOTION_EASE}, opacity ${MOTION_MS.tab}ms ease` : 'none'
            }}
        >
            <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-surface shadow-float ring-1 ring-line/10">
                <ScoreSide team={game.away} align="start" />
                <ScoreSide team={game.home} align="end" />
                <span className="flex min-w-0 flex-1 items-center justify-center gap-2 px-2">
                    <span className="flex shrink-0" style={{ pointerEvents: visible ? 'auto' : 'none' }}>
                        <FieldButton gamePk={game.gamePk} runners={between ? { first: null, second: null, third: null } : game.runners} size={30} color={batting.color} focusable={false} />
                    </span>
                    <span className="text-center leading-tight">
                        <span className="block whitespace-nowrap text-xs font-extrabold">{game.inning ? inningName(game.inning, i18n.language, true) : ''}</span>
                        <span className="block font-condensed text-base font-extrabold tabular-nums">{between ? '—' : `${game.count.balls}-${game.count.strikes}`}</span>
                    </span>
                    {!between && <CountDots balls={game.count.balls} strikes={game.count.strikes} outs={game.count.outs} className="hidden min-[350px]:flex" />}
                </span>
                <span className="hidden pr-3 min-[380px]:block">
                    <UpdatedAgo at={fetchedAt || game.updatedAt} variant="short" />
                </span>
            </div>
        </div>
    );
};

// Sobre la cabecera (GameHero, la misma del Lite): al anotar, la mitad del equipo destella y un «+1» salta junto a
// su marcador. Va en una capa de alto cero justo debajo de la cabecera, así el Lite no cambia. Solo visual.
const HERO_H = 204;
const HeroHalfPulse: React.FC<{ team: GameDetail['away']; align: 'start' | 'end' }> = ({ team, align }) => {
    const motion = useMotion();
    const scored = useChanged(team.runs);
    // El marcador del Lite mide unos 46 px por dígito a 76 px: el «+1» va justo después
    const offset = 22 + String(team.runs).length * 46;
    return (
        <div className="relative h-full w-1/2">
            {motion.animate && scored > 0 && (
                <>
                    <div key={scored} className="pro-anim-flash absolute inset-0" style={{ ['--pro-flash' as string]: '255 255 255' }} />
                    <div className="absolute bottom-[112px]" style={align === 'end' ? { right: offset + 30 } : { left: offset }}>
                        <PlusOne trigger={scored} className="text-2xl font-extrabold">
                            <span style={{ color: teamInk(team.color) }}>+1</span>
                        </PlusOne>
                    </div>
                </>
            )}
        </div>
    );
};

const HeroPulse: React.FC<{ game: GameDetail }> = ({ game }) => (
    <div className="relative h-0" aria-hidden="true">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex overflow-hidden sm:mx-4 sm:rounded-card" style={{ height: HERO_H }}>
            <HeroHalfPulse team={game.away} align="start" />
            <HeroHalfPulse team={game.home} align="end" />
        </div>
    </div>
);

// La barra aparece cuando el principio del contenido PRO (justo bajo la cabecera) se fue por arriba
const usePassedTop = (enabled: boolean) => {
    const ref = useRef<HTMLDivElement>(null);
    const [passed, setPassed] = useState(false);
    useEffect(() => {
        const node = ref.current;
        if (!enabled || !node) return;
        if (typeof window.IntersectionObserver !== 'function') return;
        const observer = new IntersectionObserver(([entry]) => setPassed(!entry.isIntersecting && entry.boundingClientRect.top < 0));
        observer.observe(node);
        return () => observer.disconnect();
    }, [enabled]);
    return [ref, enabled && passed] as const;
};

// Pestañas de detalle (segmentado PRO pegado arriba): Jugadas | Lanzadores | Contacto | Box | En el terreno.
// El indicador se desliza y el contenido entra con un fundido (sin movimiento, cambia de una vez).
const ProGameTabs: React.FC<{ game: GameDetail; pro?: GamePro; winProb?: WinProb; tabs: ProGameTab[]; stickyTop: number; onOpenPlays: () => void }> = ({ game, pro, winProb, tabs, stickyTop, onOpenPlays }) => {
    const { t } = useTranslation();
    const motion = useMotion();
    const [tab, setTab] = useState<ProGameTab>(tabs[0]);
    const current = tabs.includes(tab) ? tab : tabs[0];
    return (
        <section aria-label={t('pro.kit.game.detail')} className="space-y-3">
            <ModuleHeader title={t('pro.kit.game.detail')} aside={game.state === 'final' ? t('pro.kit.game.sameAsLive') : undefined} />
            <div className="sticky z-20 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur" style={{ top: stickyTop }}>
                <ProSegmented
                    value={current}
                    onChange={setTab}
                    label={t('pro.kit.game.detail')}
                    idPrefix="pro-game"
                    track="surface"
                    fill={tabs.length <= 4}
                    options={tabs.map((value) => ({ value, label: t(`pro.kit.game.tabs.${value}`) }))}
                />
            </div>
            <div {...segmentedPanelProps('pro-game', current)} className="min-w-0">
                <div key={current} className={motion.animate ? 'pro-anim-fade' : ''} style={motionStyle(motion, MOTION_MS.tab)}>
                    {current === 'plays' && <ProPlays game={game} pro={pro} winProb={winProb} place="tab" onOpenAll={onOpenPlays} />}
                    {current === 'pitchers' && <LiveProPanel game={game} pro={pro} />}
                    {current === 'contact' && <ContactTab game={game} pro={pro} />}
                    {current === 'box' && <ProBox game={game} pro={pro} place="tab" />}
                    {current === 'field' && <FieldTab game={game} pro={pro} />}
                </div>
            </div>
        </section>
    );
};

export const ProGame: React.FC<ProGameProps> = ({ game, onShare, onSharePerformer, fetchedAt }) => {
    const { t } = useTranslation();
    const [sheet, setSheet] = useState<ProGameSheet>(null);
    const [playsView, setPlaysView] = useState<PlaysView>('plays');
    // Pospuesto o cancelado: MLB lo da como «final», pero va con la previa (sin resumen ni marcador 0 - 0)
    const phase: 'preview' | 'live' | 'final' = game.state === 'live' ? 'live' : game.state === 'final' && !isNotPlayed(game.detailedState) ? 'final' : 'preview';
    const live = phase === 'live';
    const [topRef, passedTop] = usePassedTop(live);
    // Extras PRO del juego (una sola consulta para todas las secciones); undefined mientras llegan o si fallan
    const pro = useGamePro(game.gamePk ?? undefined).data;
    const winProb = useWinProb(game.gamePk ?? undefined, game.currentAtBat, phase !== 'preview').data;
    const openPlays = () => {
        setPlaysView('plays');
        setSheet('plays');
    };

    return (
        <>
            {live && <HeroPulse game={game} />}
            <div ref={topRef} aria-hidden="true" />
            <ProGameStrip game={game} pro={pro} fetchedAt={fetchedAt} />
            {live && <ProScoreBar game={game} visible={passedTop} fetchedAt={fetchedAt} />}

            <div className="space-y-4 px-4 pt-4">
                {/* Los avisos del Lite: datos que pueden estar viejos (solo en vivo) y juego sin hit (en vivo y al final) */}
                {phase !== 'preview' && (
                    <>
                        <StaleNotice game={game} />
                        <NoHitterBanner game={game} />
                    </>
                )}
                {phase === 'preview' && <ProPreview game={game} pro={pro} onShare={onShare} />}
                {live && <ProLive game={game} pro={pro} winProb={winProb} onOpenZone={() => setSheet('zone')} />}
                {phase === 'final' && <ProFinal game={game} pro={pro} winProb={winProb} onShare={onShare} onSharePerformer={onSharePerformer} onOpenPlays={openPlays} />}
                {phase !== 'preview' && <ProGameTabs game={game} pro={pro} winProb={winProb} tabs={TABS[phase]} stickyTop={live ? 72 : 0} onOpenPlays={openPlays} />}
            </div>

            <BottomSheet open={sheet === 'zone'} onClose={() => setSheet(null)} title={t('pro.kit.game.zoneSheet')} tall>
                <ProZone game={game} pro={pro} />
            </BottomSheet>
            <BottomSheet open={sheet === 'plays'} onClose={() => setSheet(null)} title={t('pro.kit.game.playsSheet')} tall>
                <div className="space-y-3">
                    <ProSegmented
                        value={playsView}
                        onChange={setPlaysView}
                        label={t('pro.kit.game.playsSwitch')}
                        idPrefix="pro-plays"
                        track="surface"
                        options={[
                            { value: 'plays', label: t('pro.kit.game.playsView') },
                            { value: 'box', label: t('pro.kit.game.boxView') }
                        ]}
                    />
                    <div {...segmentedPanelProps('pro-plays', playsView)}>{playsView === 'plays' ? <ProPlays game={game} pro={pro} winProb={winProb} place="sheet" /> : <ProBox game={game} pro={pro} place="sheet" />}</div>
                </div>
            </BottomSheet>
        </>
    );
};
