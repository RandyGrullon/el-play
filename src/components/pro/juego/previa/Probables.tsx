import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Decision, GameDetail } from '../../../../types';
import { pitchTypeName } from '../../../../lib/baseball';
import { useProPlayer } from '../../../../lib/pro/liga';
import { PlayerPhoto } from '../../../ui/PlayerPhoto';
import { TeamLogo } from '../../../ui/TeamLogo';
import { ProNote, ProSection, withAlpha } from '../../kit';

// Abridores probables. En LIDOM MLB no los publica (0 de 374 juegos en 2025-26 y 2026-27): se dice tal cual.
// Cuando existen (Clásico, Serie del Caribe) salen con G-P, EFE, WHIP y su repertorio en una mini barra.

const Tile: React.FC<{ value: React.ReactNode; label: string }> = ({ value, label }) => (
    <div className="flex flex-col items-center gap-0.5 rounded-2xl bg-raised py-2">
        <span className="font-condensed text-base font-extrabold leading-none tabular-nums">{value}</span>
        <span className="text-[11px] font-extrabold uppercase tracking-[0.6px] text-muted">{label}</span>
    </div>
);

type PlayerDetail = ReturnType<typeof useProPlayer>['data'];

const Starter: React.FC<{ game: GameDetail; side: 'away' | 'home'; pitcher: Decision | null; detail: PlayerDetail }> = ({ game, side, pitcher, detail }) => {
    const { t, i18n } = useTranslation();
    const team = game[side];
    const line = detail?.phases.find((phase) => phase.pitching)?.pitching ?? null;
    const arsenal = (detail?.arsenal ?? []).slice(0, 3);
    return (
        <div className="flex min-w-0 flex-col gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
                {pitcher ? (
                    <PlayerPhoto personId={pitcher.id} name={pitcher.name} size={52} background={withAlpha(team.color, 0.2)} team={team} />
                ) : (
                    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: team.color }}>
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white">
                            <TeamLogo team={team} size={30} />
                        </span>
                    </span>
                )}
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[15px] font-extrabold leading-tight tracking-[-0.3px]">{pitcher?.name ?? t('preview.tbd')}</span>
                    <span className="truncate text-xs text-muted">{team.teamName}</span>
                </span>
            </div>
            {pitcher && (
                <>
                    <div className="grid grid-cols-3 gap-1">
                        <Tile value={pitcher.wins !== null ? `${pitcher.wins}-${pitcher.losses ?? 0}` : line ? `${line.w}-${line.l}` : '—'} label={t('pro.previa.probables.wl')} />
                        <Tile value={pitcher.era ?? line?.era ?? '—'} label={t('stats.era')} />
                        <Tile value={line?.whip ?? '—'} label="WHIP" />
                    </div>
                    {arsenal.length > 0 && (
                        <>
                            <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded">
                                {arsenal.map((pitch, index) => (
                                    <span key={pitch.code} style={{ flex: pitch.pct, backgroundColor: team.color, opacity: [1, 0.7, 0.45][index] }} />
                                ))}
                            </div>
                            <span className="-mt-1 text-[10px] leading-snug text-muted">
                                {t('pro.previa.probables.arsenal', { list: arsenal.map((pitch) => `${pitchTypeName({ type: pitch.code, typeDesc: pitch.name }, i18n.language)} ${Math.round(pitch.pct)} %`).join(' · ') })}
                            </span>
                        </>
                    )}
                </>
            )}
        </div>
    );
};

export const Probables: React.FC<{ game: GameDetail }> = ({ game }) => {
    const { t } = useTranslation();
    const { away, home } = game.probables;
    const none = !away && !home;
    // La ficha de cada abridor (temporada y repertorio): la nota dice «mezcla de lanzamientos» solo si alguno la trae
    const awayDetail = useProPlayer(away?.id ?? null, game.league, undefined, !!away).data;
    const homeDetail = useProPlayer(home?.id ?? null, game.league, undefined, !!home).data;
    const withMix = (!!away && !!awayDetail?.arsenal?.length) || (!!home && !!homeDetail?.arsenal?.length);
    return (
        <ProSection title={t('pro.kit.game.probables')} headerOutside>
            <div className="grid grid-cols-2 gap-3.5">
                <Starter game={game} side="away" pitcher={away} detail={away ? awayDetail : undefined} />
                <Starter game={game} side="home" pitcher={home} detail={home ? homeDetail : undefined} />
            </div>
            {none ? (
                <ProNote className="mt-3.5" title={t('pro.previa.probables.tbdTitle')}>
                    {game.league === 'lidom' ? t('pro.previa.probables.lidom') : t('pro.previa.probables.later')}
                </ProNote>
            ) : (
                <p className="mt-3 text-xs leading-snug text-muted">{t(withMix ? 'pro.previa.probables.noteMix' : 'pro.previa.probables.note')}</p>
            )}
        </ProSection>
    );
};
