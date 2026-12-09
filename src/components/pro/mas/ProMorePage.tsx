import React, { Suspense, lazy, useState } from 'react';
import { useLeague } from '../../../store/LeagueContext';
import { usePreferences } from '../../../store/preferences';
import { useSchedule } from '../../../lib/queries';
import { useProCalendar, useProStandings } from '../../../lib/pro/liga';
import { alertGamesOf } from '../../../lib/pro/mas';
import type { ProStandingRow } from '../../../types/pro-liga';
import { Skeleton } from '../../ui/States';
import { About } from './About';
import { Appearance } from './Appearance';
import { LeagueHistory } from './LeagueHistory';
import { LeagueMoves } from './LeagueMoves';
import { LeaguePicker } from './LeaguePicker';
import { MyAlerts } from './MyAlerts';
import { MyTeam } from './MyTeam';
import { ProCenter } from './ProCenter';
import { ProGlossary } from './ProGlossary';
import { ProPreferences } from './ProPreferences';

// «Más» en el modo PRO: Centro PRO, Mi equipo, Mis avisos, Preferencias PRO, Glosario, Liga, Apariencia,
// Movimientos de la liga, Historia (campeones y premios de MLB) y Acerca de. El Lite de «Más» no cambia (MorePage lo pinta igual que antes).
// `children` (de MorePage) va después de Mis avisos: instalar, qué avisos llegan (y con la app cerrada) e invitar.

const AnimationShowcase = lazy(() => import('../animaciones/AnimationShowcase').then((module) => ({ default: module.AnimationShowcase })));

export const ProMorePage: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    const { activeLeague } = useLeague();
    const { favoriteTeamId, subscribedGames } = usePreferences();
    const lidom = activeLeague === 'lidom';
    const standings = useProStandings(activeLeague);
    const calendar = useProCalendar(activeLeague, undefined, lidom);
    const schedule = useSchedule(activeLeague);
    const [showcase, setShowcase] = useState(false);

    const data = standings.data;
    const regular: ProStandingRow[] | undefined = data?.type === 'lidom' ? data.regular : data?.type === 'sdc' ? data.teams : undefined;
    const phase: ProStandingRow[] | undefined = data?.type === 'lidom' ? data[data.activePhase] : regular;
    const cardRows = phase?.some((row) => row.team.id === favoriteTeamId) ? phase : regular;
    const favoriteRow = (regular ?? []).find((row) => row.team.id === favoriteTeamId);
    const favorite = favoriteRow ? { id: favoriteRow.team.id, abbrev: favoriteRow.team.abbrev, name: favoriteRow.team.name, color: favoriteRow.team.color, logo: favoriteRow.team.logo } : null;
    const alertCount = alertGamesOf(schedule.data?.games ?? [], subscribedGames).on.length;

    return (
        <div className="space-y-7 pb-2">
            <ProCenter favorite={favorite} alertCount={alertCount} />
            <div className="space-y-7 px-4">
                {lidom && (
                    <MyTeam
                        rows={regular}
                        cardRows={cardRows}
                        calendar={calendar.data}
                        loading={standings.isLoading}
                        error={standings.isError}
                    />
                )}
                <MyAlerts games={schedule.data?.games} loading={schedule.isLoading} />
                {children}
                <ProPreferences rows={regular} onShowAnimations={() => setShowcase(true)} />
                <ProGlossary league={activeLeague} />
                <LeaguePicker />
                <Appearance />
                {lidom && <LeagueMoves league={activeLeague} favorite={favorite} />}
                {lidom && <LeagueHistory league={activeLeague} />}
                <About league={activeLeague} season={data?.season ?? null} />
            </div>
            {showcase && (
                <Suspense fallback={<Skeleton className="fixed inset-0 z-[44] rounded-none" />}>
                    <AnimationShowcase onClose={() => setShowcase(false)} />
                </Suspense>
            )}
        </div>
    );
};
