import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// Pestañas de Posiciones, Líderes, Estadísticas y Equipos del modo PRO (variante de layout/StatsTabs, que el Lite
// sigue usando con 3). «Equipos» es nueva: abre la vista completa de equipos de Estadísticas (?vista=equipos).
export type ProStatsTab = 'standings' | 'leaders' | 'stats' | 'teams';

export const TEAMS_PATH = '/estadisticas?vista=equipos';

export const ProStatsTabs: React.FC<{ active: ProStatsTab }> = ({ active }) => {
    const { t } = useTranslation();
    const tab = (to: string, key: ProStatsTab, label: string, isNew = false) => (
        <Link
            to={to}
            replace
            aria-current={active === key ? 'page' : undefined}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold ${active === key ? 'bg-ink text-bg' : 'bg-surface text-muted shadow-card'}`}
        >
            {label}
            {isNew && (
                <>
                    <span className="h-1.5 w-1.5 rounded-full bg-[image:var(--pro-gradient)]" aria-hidden="true" />
                    <span className="sr-only">({t('pro.estadisticas.teams.new')})</span>
                </>
            )}
        </Link>
    );
    return (
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none" aria-label={t('nav.standings')}>
            {tab('/posiciones', 'standings', t('standings.title'))}
            {tab('/lideres', 'leaders', t('leaders.title'))}
            {tab('/estadisticas', 'stats', t('statsPage.title'))}
            {tab(TEAMS_PATH, 'teams', t('pro.estadisticas.teams.title'), true)}
        </nav>
    );
};
