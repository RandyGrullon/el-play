import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { GameDetail } from '../../../types';
import { useGame } from '../../../lib/queries';
import { enqueuePlays, forMode, missedSummary, newPlayEvents, type MissedSummary, type PlayEvent } from '../../../lib/playEvents';
import { usePreferences } from '../../../store/preferences';
import { LitePlayAnimation } from '../../gamecast/PlayAnimation';
import { MissedCard } from './MissedCard';
import { ProPlayAnimation } from './ProPlayAnimation';
import { hasProScene } from './scenes';
import { setProStage, useProStage } from './stageState';

// Animaciones de jugada del modo PRO (vive en AppShell, solo en PRO). Mira el juego abierto (/juego/:pk) con la misma
// consulta que GamePage, saca lo nuevo entre lecturas con los eventos PRO y lo pone en una cola que nunca corta la
// animación en curso. Al volver del segundo plano no repite jugadas viejas: muestra «Te lo perdiste».
// En PRO, PlayAnimation de GamePage solo pasa su cola (ver components/gamecast/PlayAnimation.tsx). Las repeticiones
// pedidas desde «Jugadas» las saca GamePage (ProReplayAnimation, abajo); mientras sale una, la cola espera.

/** Fuera menos de esto no cuenta como «no mirabas» (cambiar de app un momento) */
const AWAY_MS = 20 * 1000;
/** La primera lectura al volver tiene que llegar en este rato para tomarse como «lo que te perdiste» */
const RETURN_WINDOW_MS = 15 * 1000;

interface Trip {
    /** Cuándo se fue y la última lectura que se vio */
    leftAt: number;
    seen: GameDetail | null;
    /** Cuándo volvió (null mientras sigue fuera) */
    backAt: number | null;
}

export const ProPlayDirector: React.FC = () => {
    const location = useLocation();
    const gamePk = /^\/juego\/(\d+)/.exec(location.pathname)?.[1];
    const query = useGame(gamePk);
    const game = gamePk && query.data && String(query.data.gamePk) === gamePk ? query.data : undefined;
    const { animationMode, favoriteTeamId } = usePreferences();
    const previous = useRef<GameDetail | null>(null);
    const shown = useRef(new Set<string>());
    const trip = useRef<Trip | null>(null);
    const [queue, setQueue] = useState<PlayEvent[]>([]);
    const [missed, setMissed] = useState<MissedSummary | null>(null);

    // Otro juego: se empieza de cero (al abrir un juego no se repite nada de lo que ya pasó)
    useEffect(() => {
        previous.current = null;
        trip.current = null;
        setQueue([]);
        setMissed(null);
    }, [gamePk]);

    useEffect(() => {
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') trip.current = { leftAt: Date.now(), seen: previous.current, backAt: null };
            else if (trip.current && trip.current.backAt === null) trip.current = { ...trip.current, backAt: Date.now() };
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    useEffect(() => {
        if (!game) return;
        const prev = previous.current;
        previous.current = game;
        const fresh = newPlayEvents(prev, game, { pro: true });
        const away = trip.current;
        if (away?.backAt) {
            trip.current = null;
            const wasAway = away.backAt - away.leftAt >= AWAY_MS && Date.now() - away.backAt <= RETURN_WINDOW_MS;
            if (wasAway) {
                // Lo que pasó mientras no se miraba va en la tarjeta, no en animaciones
                fresh.forEach((event) => shown.current.add(event.key));
                const summary = missedSummary(away.seen ?? prev, game);
                if (summary) setMissed(summary);
                return;
            }
        }
        const playable = forMode(fresh, animationMode, favoriteTeamId, [game.away.id, game.home.id]).filter((event) => !shown.current.has(event.key));
        if (!playable.length) return;
        playable.forEach((event) => shown.current.add(event.key));
        setQueue((current) => enqueuePlays(current, playable));
    }, [game]); // eslint-disable-line react-hooks/exhaustive-deps

    const current = queue[0];
    const next = () => setQueue((list) => list.slice(1));
    // Con una en vivo saliendo (o «Te lo perdiste» abierto) no se puede pedir una repetición
    const busy = !!current || !!missed;
    useEffect(() => setProStage('live', busy), [busy]);
    useEffect(() => () => setProStage('live', false), []);
    // Lo que llegue en vivo mientras sale una repetición espera en su cola
    const replaying = useProStage().replay;
    return (
        <>
            {current &&
                !replaying &&
                (hasProScene(current) ? (
                    <ProPlayAnimation key={current.key} event={current} gamePk={gamePk ?? null} game={game} onDone={next} />
                ) : (
                    <LitePlayAnimation key={current.key} event={current} onDone={next} timed />
                ))}
            {missed && game && <MissedCard key={`${missed.gamePk}-${missed.plays.length}`} summary={missed} game={game} onClose={() => setMissed(null)} />}
        </>
    );
};

/**
 * Repetición de una jugada pedida desde «Jugadas» (la saca GamePage, con su candado): la escena PRO si la jugada tiene
 * una, si no la del Lite (como en vivo). Mientras está en pantalla, el director deja esperando lo que llegue en vivo.
 */
export const ProReplayAnimation: React.FC<{ event: PlayEvent; game: GameDetail; onDone: () => void }> = ({ event, game, onDone }) => {
    useEffect(() => {
        setProStage('replay', true);
        return () => setProStage('replay', false);
    }, []);
    return hasProScene(event) ? <ProPlayAnimation event={event} gamePk={game.gamePk} game={game} onDone={onDone} /> : <LitePlayAnimation event={event} onDone={onDone} timed />;
};
