import React from 'react';
import { useTranslation } from 'react-i18next';
import { Cloud, Thermometer, Users, Wind } from 'lucide-react';
import type { GameDetail } from '../../../../types';
import type { GamePro } from '../../../../lib/pro/juego';
import { skyKey, toKmh, windKind, type PreviaVenue } from '../../../../lib/pro/previa-final';
import { DrawPath, ProNote, ProSection, toCelsius, useInView } from '../../kit';

// Estadio: diagrama del parque con las medidas de MLB (solo algunos parques de LIDOM las tienen), ciudad y de quién
// es casa; el clima en °C con el viento y su flecha cuando MLB lo publica (suele llegar en la hora antes del juego).

const HOME: [number, number] = [100, 166];

const Field: React.FC<{ field: PreviaVenue['field']; windDeg: number | null; label: string }> = ({ field, windDeg, label }) => {
    const [ref, seen] = useInView<SVGSVGElement>();
    // Flecha del viento: 0° = de home hacia el center, 90° = hacia el lado del right
    const angle = windDeg === null ? 0 : (windDeg * Math.PI) / 180;
    const dir = [Math.sin(angle), -Math.cos(angle)];
    const tip = windDeg === null ? null : [100 + dir[0] * 46, 104 + dir[1] * 46];
    const tail = windDeg === null ? null : [100 - dir[0] * 30, 104 - dir[1] * 30];
    const head = tip ? `M${tip[0] - dir[0] * 9 + dir[1] * 6} ${tip[1] - dir[1] * 9 - dir[0] * 6} L${tip[0]} ${tip[1]} L${tip[0] - dir[0] * 9 - dir[1] * 6} ${tip[1] - dir[1] * 9 + dir[0] * 6}` : '';
    const text = (x: number, y: number, value: number | null | undefined) =>
        value ? (
            <text x={x} y={y} textAnchor="middle" className="fill-ink font-condensed text-[15px] font-extrabold">
                {value}
            </text>
        ) : null;
    return (
        <svg ref={ref} role="img" aria-label={label} width="160" height="141" viewBox="0 0 200 176" className="shrink-0 overflow-visible">
            {/* Jardines (abanico) y cuadro */}
            <path d="M100 166 L22 88 Q100 2 178 88 Z" className="fill-[rgb(var(--ball)/0.16)] stroke-line/30" strokeWidth={1.5} />
            <path d="M100 166 L64 130 Q100 92 136 130 Z" className="fill-[rgb(var(--hbp)/0.2)]" />
            <path d="M100 166 L130 136 L100 106 L70 136 Z" fill="none" className="stroke-ink/60" strokeWidth={1.5} />
            <rect x={HOME[0] - 3} y={HOME[1] - 3} width={6} height={6} className="fill-ink" transform={`rotate(45 ${HOME[0]} ${HOME[1]})`} />
            {text(26, 72, field?.leftLine)}
            {text(56, 30, field?.leftCenter)}
            {text(100, 14, field?.center)}
            {text(144, 30, field?.rightCenter)}
            {text(174, 72, field?.rightLine)}
            {tip && tail && (
                <g className="stroke-[rgb(var(--inplay))]" strokeWidth={3} strokeLinecap="round" fill="none">
                    <DrawPath d={`M${tail[0]} ${tail[1]} L${tip[0]} ${tip[1]}`} seen={seen} />
                    <path d={head} strokeLinejoin="round" />
                </g>
            )}
        </svg>
    );
};

// Tile de cifra: el valor se parte en dos líneas si no cabe («Parcialmente / nublado»), nunca con «…»
const Tile: React.FC<{ icon: React.ReactNode; value: React.ReactNode; label: string; aside?: React.ReactNode; className?: string }> = ({ icon, value, label, aside, className = '' }) => (
    <div className={`flex min-w-0 flex-col gap-1 rounded-2xl bg-raised px-2.5 py-2.5 ${className}`}>
        <span className="flex items-center justify-between text-muted">
            {icon}
            {aside}
        </span>
        <span className="break-words font-condensed text-[19px] font-extrabold leading-[1.1] tabular-nums">{value}</span>
        <span className="mt-auto break-words text-[11px] font-extrabold uppercase leading-tight tracking-[0.4px] text-muted">{label}</span>
    </div>
);

interface BallparkProps {
    game: GameDetail;
    pro?: GamePro;
    venue: PreviaVenue | null;
    /** Nombres de los equipos que juegan ahí de local */
    homeOf: string[];
}

export const Ballpark: React.FC<BallparkProps> = ({ game, pro, venue, homeOf }) => {
    const { t, i18n } = useTranslation();
    const field = venue?.field ?? pro?.game.venue.field ?? null;
    const name = venue?.name ?? pro?.game.venue.name ?? game.venue;
    const weather = pro?.game.weather ?? null;
    const celsius = weather?.tempC ?? toCelsius(game.weather?.temp);
    const condition = weather?.condition ?? game.weather?.condition ?? null;
    const sky = skyKey(condition);
    const wind = weather?.wind ?? null;
    const kind = windKind(wind?.text);
    const kmh = toKmh(wind?.mph);
    const hasMeasures = !!(field?.leftLine || field?.center || field?.rightLine);
    const windText = kind.kind ? t(`pro.previa.park.wind.${kind.kind}`, { field: kind.field ? t(`pro.previa.park.field.${kind.field}`) : '' }) : wind?.text ?? null;
    const measures = [field?.leftLine, field?.center, field?.rightLine].filter(Boolean).join(', ');
    const aria = [
        hasMeasures ? t('pro.previa.park.aria', { left: field?.leftLine ?? '—', center: field?.center ?? '—', right: field?.rightLine ?? '—' }) : t('pro.previa.park.ariaNone'),
        windText ? t('pro.previa.park.ariaWind', { wind: windText }) : ''
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <ProSection title={t('pro.previa.park.title')} headerOutside>
            <div className="flex flex-col items-center gap-3 min-[360px]:flex-row">
                <Field field={field} windDeg={wind?.deg ?? null} label={aria} />
                <div className="flex w-full min-w-0 flex-col gap-1.5 min-[360px]:w-auto">
                    <span className="text-lg font-black leading-tight tracking-[-0.5px]">{name}</span>
                    {(venue?.city || homeOf.length > 0) && (
                        <span className="text-xs leading-snug text-muted">
                            {[venue?.city, homeOf.length ? t('pro.previa.park.homeOf', { teams: homeOf.length > 1 ? `${homeOf.slice(0, -1).join(', ')} ${t('pro.previa.park.and')} ${homeOf[homeOf.length - 1]}` : homeOf[0] }) : null]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                    )}
                    <span className="text-xs leading-snug text-muted">{hasMeasures ? t('pro.previa.park.measures', { list: measures }) : t('pro.previa.park.noMeasures')}</span>
                </div>
            </div>

            {weather || game.weather ? (
                <>
                    {/* A 320 px el cielo va arriba a todo lo ancho; desde 360 px, los tres en fila con el cielo más ancho */}
                    <div className="mt-3.5 grid grid-cols-2 gap-2 min-[360px]:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
                        <Tile icon={<Thermometer className="h-4 w-4" aria-hidden="true" />} value={celsius !== null && celsius !== undefined ? `${celsius} °C` : '—'} label={t('pro.previa.park.temp')} />
                        <Tile
                            icon={<Cloud className="h-4 w-4" aria-hidden="true" />}
                            value={sky ? t(`pro.previa.park.sky.${sky}`) : condition ?? '—'}
                            label={t('pro.previa.park.skyLabel')}
                            className="order-first col-span-2 min-[360px]:order-none min-[360px]:col-span-1"
                        />
                        <Tile
                            icon={<Wind className="h-4 w-4" aria-hidden="true" />}
                            aside={
                                wind?.deg !== null && wind?.deg !== undefined ? (
                                    <span aria-hidden="true" className="inline-flex text-[rgb(var(--inplay))]" style={{ transform: `rotate(${wind.deg}deg)` }}>
                                        ↑
                                    </span>
                                ) : undefined
                            }
                            value={kmh !== null ? `${kmh} km/h` : '—'}
                            label={t('pro.previa.park.windLabel')}
                        />
                    </div>
                    {windText && <p className="mt-3 text-xs leading-snug text-muted">{t('pro.previa.park.windNote', { wind: windText })}</p>}
                </>
            ) : (
                <>
                    {field?.capacity && (
                        <div className="mt-3.5 grid grid-cols-2 gap-2">
                            <Tile icon={<Users className="h-4 w-4" aria-hidden="true" />} value={field.capacity.toLocaleString(i18n.language.startsWith('en') ? 'en-US' : 'es-DO')} label={t('pro.previa.park.capacity')} />
                            {field.turf && <Tile icon={<span className="h-4 w-4 rounded-sm bg-[rgb(var(--ball)/0.5)]" aria-hidden="true" />} value={t(`pro.previa.park.turf.${field.turf === 'Grass' ? 'grass' : 'artificial'}`)} label={t('pro.previa.park.turfLabel')} />}
                        </div>
                    )}
                    <ProNote tone="pending" className="mt-3">
                        {t('pro.previa.park.weatherLater')}
                    </ProNote>
                </>
            )}
        </ProSection>
    );
};
