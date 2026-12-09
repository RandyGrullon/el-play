import React from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { LineupPlayer } from '../../../../lib/pro/previa-final';
import { Enter, ProSection, TeamChip, shortName } from '../../kit';

// Alineaciones (9 y 9) cuando MLB las publica antes del juego; si no hay ninguna, el bloque no sale.

const Column: React.FC<{ team: GameDetail['away']; players: LineupPlayer[] | null; align: 'start' | 'end' }> = ({ team, players, align }) => {
    const { t } = useTranslation();
    return (
        <div className="flex min-w-0 flex-col gap-1.5">
            <div className={`flex ${align === 'end' ? 'justify-end' : ''}`}>
                <TeamChip team={team} logo={align} size="sm" />
            </div>
            {players?.length ? (
                <ol className="flex flex-col" aria-label={t('pro.previa.lineups.of', { team: team.name })}>
                    {players.map((player, index) => (
                        <Enter as="li" key={player.id} index={index} className="flex min-h-8 items-center gap-1.5 border-t border-line/10 py-1 text-[13px]">
                            <span className="w-4 shrink-0 font-condensed font-extrabold tabular-nums text-muted">{player.order}</span>
                            <span className="min-w-0 flex-1 break-words font-bold leading-tight">{shortName(player.name)}</span>
                            {player.pos && <span className="shrink-0 text-[11px] font-semibold text-muted">{player.pos}</span>}
                        </Enter>
                    ))}
                </ol>
            ) : (
                <p className="rounded-2xl border border-dashed border-line/20 px-3 py-2.5 text-xs text-muted">{t('pro.previa.lineups.pending')}</p>
            )}
        </div>
    );
};

export const Lineups: React.FC<{ game: GameDetail; lineups: { away: LineupPlayer[] | null; home: LineupPlayer[] | null } }> = ({ game, lineups }) => {
    const { t } = useTranslation();
    return (
        <ProSection title={t('pro.previa.lineups.title')} aside={t('pro.previa.lineups.aside')} headerOutside>
            <div className="grid grid-cols-2 gap-3">
                <Column team={game.away} players={lineups.away} align="start" />
                <Column team={game.home} players={lineups.home} align="end" />
            </div>
        </ProSection>
    );
};
