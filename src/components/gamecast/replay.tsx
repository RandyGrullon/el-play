import React, { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from 'lucide-react';

// Repetir la animación de una jugada desde la pestaña «Jugadas» del PRO (y su hoja). La página del juego tiene el
// candado (una a la vez y con pausa entre repeticiones: replayGate en lib/playEvents) y lo pasa por este contexto a
// las filas. El Lite sigue con sus props de siempre (Timeline y PlayByPlay).

export interface ReplayApi {
    /** ¿La jugada (su `i`) tiene animación para repetir? Nunca con las animaciones apagadas ni con «reducir movimiento» */
    can: (atBatIndex: number) => boolean;
    /** Sale una repetición o una animación en vivo, o corre la pausa: el ▶ se ve apagado y los toques se ignoran */
    locked: boolean;
    /** La repite si se puede; si no, no hace nada (ni la reinicia ni la pone en cola) */
    replay: (atBatIndex: number) => void;
}

export const ReplayContext = createContext<ReplayApi | null>(null);

/** El candado de la página del juego (null fuera de ella: las filas no ofrecen repetir) */
export const useReplay = () => useContext(ReplayContext);

/**
 * Tocar la fila hace lo de siempre (abrir los pitcheos) y, si la jugada se puede repetir, la repite: devuelve el
 * `onClick` de la fila y si se puede repetir.
 */
export const useReplayPress = (atBatIndex: number, onPress: () => void) => {
    const replay = useReplay();
    const can = !!replay?.can(atBatIndex);
    return {
        can,
        press: () => {
            onPress();
            if (can) replay?.replay(atBatIndex);
        }
    };
};

/** El ▶ a la derecha de cada jugada que se puede repetir; apagado (y sin efecto) mientras dura el candado */
export const ReplayButton: React.FC<{ atBatIndex: number; size?: number; className?: string }> = ({ atBatIndex, size = 36, className = '' }) => {
    const { t } = useTranslation();
    const replay = useReplay();
    if (!replay?.can(atBatIndex)) return null;
    const { locked } = replay;
    return (
        <button
            type="button"
            onClick={() => replay.replay(atBatIndex)}
            aria-label={t('plays.replay')}
            aria-disabled={locked}
            title={t('plays.replay')}
            className={`flex shrink-0 items-center justify-center rounded-full bg-raised text-ink transition-opacity active:opacity-70 ${locked ? 'cursor-default opacity-40' : ''} ${className}`}
            style={{ width: size, height: size }}
        >
            <Play className="ml-0.5 fill-current" style={{ width: Math.round(size * 0.38), height: Math.round(size * 0.38) }} aria-hidden="true" />
        </button>
    );
};
