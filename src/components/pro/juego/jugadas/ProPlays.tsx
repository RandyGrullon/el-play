import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameDetail } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { useGamePro } from '../../../../lib/pro/juego';
import { buildHalves, fillChallengesLeft, nameBook } from '../../../../lib/pro/jugadas';
import { ProNote } from '../../kit';
import { PlaysSheet } from './PlaysSheet';
import { PlaysTab } from './PlaysTab';

export interface ProPlaysProps {
    game: GameDetail;
    /** Extras PRO por jugada (pro.plays por AtBat.i: corredores, acciones, retos): undefined mientras llegan */
    pro?: GamePro;
    /** Cambio de probabilidad y presión por jugada */
    winProb?: WinProb;
    /** tab: pestaña «Jugadas» del juego en vivo; sheet: hoja «Jugadas y box score» (en vivo y final) */
    place: 'tab' | 'sheet';
    /** Abre la hoja completa (desde la pestaña) */
    onOpenAll?: () => void;
}

// Jugada a jugada PRO. Con lo del Lite (atBats) ya se ve la cronología; los extras PRO agregan los corredores,
// los chips de eventos y los retos, y la probabilidad agrega el cambio por jugada, la presión y el filtro «Clave».
export const ProPlays: React.FC<ProPlaysProps> = ({ game, pro, winProb, place, onOpenAll }) => {
    const { t } = useTranslation();
    // Misma consulta que ya hace ProGame (react-query no la repite): solo para saber si cargan o fallaron
    const status = useGamePro(game.gamePk ?? undefined, !pro);
    const halves = useMemo(() => fillChallengesLeft(buildHalves(game, pro, winProb), pro, game.scheduledInnings), [game, pro, winProb]);
    const names = useMemo(() => nameBook(game, pro), [game, pro]);

    const note = !pro && (status.isError || status.isPending) && halves.length > 0 && (
        <ProNote tone={status.isError ? 'warn' : 'pending'} className="mb-3">
            {t(status.isError ? 'pro.jugadas.proError' : 'pro.jugadas.proLoading')}
        </ProNote>
    );

    return (
        <div className="min-w-0">
            {note}
            {place === 'tab' ? <PlaysTab game={game} pro={pro} halves={halves} names={names} onOpenAll={onOpenAll} /> : <PlaysSheet game={game} pro={pro} winProb={winProb} halves={halves} names={names} />}
        </div>
    );
};
