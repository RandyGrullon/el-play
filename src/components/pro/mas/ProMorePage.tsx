import React, { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StatsTeam } from '../../../lib/stats';
import { useSchedule, useStandings } from '../../../lib/queries';
import { useProCalendar, useProStandings } from '../../../lib/pro/liga';
import { useLeague } from '../../../state/league';
import { usePreferences } from '../../../state/preferences';
import { useColors } from '../../../theme/theme';
import { AnimationShowcase } from '../animaciones/AnimationShowcase';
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
import { alertGamesOf, type TableRow } from './logic';

// «Más» en el modo PRO (como ProMorePage de la web): Centro PRO, Mi equipo, Mis avisos, Preferencias PRO, Glosario,
// Liga, Apariencia, Movimientos de la liga, Historia (campeones y premios) y Acerca de. El Lite de «Más» no cambia.
// `children` (de la pantalla «Más») va después de Mis avisos: qué avisos llegan (y con la app cerrada) e invitar.
// Sin la ruta PRO de posiciones, Mi equipo y la vista previa de las tablas salen con las posiciones del Lite.

export const ProMorePage: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    const insets = useSafeAreaInsets();
    const colors = useColors();
    const { activeLeague } = useLeague();
    const { favoriteTeamId, subscribedGames } = usePreferences();
    const lidom = activeLeague === 'lidom';
    const standings = useProStandings(activeLeague);
    const lite = useStandings(activeLeague);
    const calendar = useProCalendar(activeLeague, undefined, lidom);
    const schedule = useSchedule(activeLeague);
    const [showcase, setShowcase] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const data = standings.data ?? lite.data;
    const regular: TableRow[] | undefined = data?.type === 'lidom' ? data.regular : data?.type === 'sdc' ? data.teams : undefined;
    const phase: TableRow[] | undefined = data?.type === 'lidom' ? data[data.activePhase] : regular;
    const cardRows = phase?.some((row) => row.team.id === favoriteTeamId) ? phase : regular;
    const favoriteRow = (regular ?? []).find((row) => row.team.id === favoriteTeamId);
    const favorite: StatsTeam | null = favoriteRow ? { id: favoriteRow.team.id, abbrev: favoriteRow.team.abbrev, name: favoriteRow.team.name, color: favoriteRow.team.color, logo: favoriteRow.team.logo } : null;
    const games = schedule.data?.games;
    const alertCount = alertGamesOf(games ?? [], subscribedGames).on.length;

    const refresh = async () => {
        setRefreshing(true);
        await Promise.all([standings.refetch(), lite.refetch(), schedule.refetch(), lidom ? calendar.refetch() : null]).catch(() => undefined);
        setRefreshing(false);
    };

    return (
        <>
            <ScrollView
                style={{ flex: 1, backgroundColor: colors.bg }}
                contentContainerStyle={{ paddingBottom: insets.bottom + 120, gap: 28 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} progressViewOffset={insets.top} />}
            >
                <ProCenter favorite={favorite} alertCount={alertCount} />
                <View style={{ gap: 28, paddingHorizontal: 16, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
                    {lidom && <MyTeam rows={regular} cardRows={cardRows} calendar={calendar.data} schedule={games ?? []} loading={!data && (standings.isLoading || lite.isLoading)} error={!data && standings.isError && lite.isError} />}
                    <MyAlerts games={games} loading={schedule.isLoading} />
                    {children}
                    <ProPreferences rows={regular} onShowAnimations={() => setShowcase(true)} />
                    <ProGlossary league={activeLeague} />
                    <LeaguePicker />
                    <Appearance />
                    {lidom && <LeagueMoves league={activeLeague} favorite={favorite} />}
                    {lidom && <LeagueHistory league={activeLeague} />}
                    <About league={activeLeague} season={data?.season ?? null} />
                </View>
            </ScrollView>
            {showcase && <AnimationShowcase onClose={() => setShowcase(false)} />}
        </>
    );
};
