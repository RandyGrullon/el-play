// ¿Empezó el juego entre una lectura y la otra? Para prender las luces del play con «¡Playball!» solo en el momento
// del primer pitcheo: no en el calentamiento (MLB ya lo da como en vivo) ni al abrir un juego que ya iba por la 3.ª.
// Igual que src/lib/playball.ts de la web (los mismos casos en scripts/probar-jugadas.js).
import type { GameDetail } from '../types';
import { delayOf } from './baseball';

type Reading = Pick<GameDetail, 'gamePk' | 'state' | 'detailedState' | 'inning'>;

const warmingUp = (detailedState: string | null | undefined) => /warmup/i.test(detailedState ?? '');

export const isPlayball = (prev: Reading | null | undefined, next: Reading) => {
    if (!prev || prev.gamePk !== next.gamePk) return false;
    const notStarted = prev.state === 'preview' || warmingUp(prev.detailedState) || delayOf(prev.detailedState)?.start === true;
    const playing = next.state === 'live' && !warmingUp(next.detailedState) && !delayOf(next.detailedState) && next.inning?.n === 1 && next.inning.isTop;
    return notStarted && playing;
};
