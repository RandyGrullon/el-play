import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import type { GameDetail, TopPerformer } from '../../../../types';
import type { GamePro, WinProb } from '../../../../lib/pro/juego';
import { useGamePro, useWinProb } from '../../../../lib/pro/juego';
import { seriesBetween, useProCalendar } from '../../../../lib/pro/liga';
import { seasonSeries } from '../../../../lib/pro/previa-final';
import { Skeleton } from '../../../ui/States';
import { ProButton, ProNote, ProSection } from '../../kit';
import { MUTED_READABLE, phaseOf } from '../previa/shared';
import { Confetti } from './Confetti';
import { Figures } from './Figures';
import { GameFacts } from './GameFacts';
import { LineScore } from './LineScore';
import { PitchingReport } from './PitchingReport';
import { Records } from './Records';
import { ScoreChart } from './ScoreChart';
import { ShareBlock } from './ShareBlock';
import { ProStory } from './Story';
import { WinProbBlock } from './WinProbBlock';

// La cabecera PRO del final (ProGame la pinta en lugar de la del Lite)
export { ProFinalHero, type ProFinalHeroProps } from './Hero';

export interface ProFinalProps {
    game: GameDetail;
    /** Extras PRO (gameScore, ritmo, récords, ficha del juego): undefined mientras llegan */
    pro?: GamePro;
    /** Probabilidad de ganar completa (WPA por jugada y las 3 clave) */
    winProb?: WinProb;
    onShare: () => void;
    onSharePerformer: (performer: TopPerformer) => void;
    /** Abre la hoja «Jugadas y box score» */
    onOpenPlays: () => void;
    /**
     * Pinta al final «Jugada a jugada» y «Compartir» (true por defecto). El diseño los pone DESPUÉS de las pestañas:
     * ProGame puede pasar false y pintar <ProFinalEnd> debajo de ProGameTabs.
     */
    withEnd?: boolean;
}

export type ProFinalEndProps = Pick<ProFinalProps, 'game' | 'pro' | 'winProb' | 'onShare' | 'onOpenPlays'>;

// Final PRO, en el orden del diseño (debajo del marcador de GamePage): serie y ficha del juego → pizarra completa →
// historia interactiva → probabilidad de ganar → gráfica del marcador → figuras → informe de pitcheo → récords →
// jugada a jugada → compartir. Lo que depende de los extras PRO espera a que lleguen (o dice que no llegaron).

const Pending: React.FC<{ title: string; failed: boolean; height: string }> = ({ title, failed, height }) => {
    const { t } = useTranslation();
    return (
        <ProSection title={title}>
            {failed ? (
                <ProNote tone="warn" title={t('pro.previa.error.title')}>
                    {t('pro.previa.error.body')}
                </ProNote>
            ) : (
                <div aria-busy="true">
                    <Skeleton className={`${height} rounded-2xl`} />
                </div>
            )}
        </ProSection>
    );
};

/** Cierre del final: «Jugada a jugada y box completo ›» y el bloque «Compartir» con la imagen PRO */
export const ProFinalEnd: React.FC<ProFinalEndProps> = ({ game, pro, winProb, onShare, onOpenPlays }) => {
    const { t } = useTranslation();
    // Las mismas consultas de ProGame (react-query las comparte): por si se monta sin los datos
    const proQuery = useGamePro(game.gamePk ?? undefined, !pro);
    const wpQuery = useWinProb(game.gamePk ?? undefined, game.currentAtBat, !winProb);
    const extras = pro ?? proQuery.data;
    const probability = winProb ?? wpQuery.data;
    const calendar = useProCalendar(game.league).data;
    const playoff = extras?.schedule?.series ?? game.series ?? null;
    const season = calendar ? seasonSeries(seriesBetween(calendar, game.away.id, game.home.id, phaseOf(game)), game.away.id, game.home.id, game.gamePk) : null;
    let seriesText: string | null = null;
    if (playoff && playoff.total && playoff.total > 1) {
        const leader = playoff.leaderId === game.away.id ? game.away : playoff.leaderId === game.home.id ? game.home : null;
        seriesText = leader ? t('pro.final.share.series', { team: leader.abbrev, wins: playoff.wins, losses: playoff.losses }) : null;
    } else if (season?.leaderId) {
        const leader = season.leaderId === game.away.id ? game.away : game.home;
        const other = leader === game.away ? game.home : game.away;
        seriesText = t('pro.final.share.series', { team: leader.abbrev, wins: season.wins[leader.id] ?? 0, losses: season.wins[other.id] ?? 0 });
    }

    return (
        <div className={`space-y-4 ${MUTED_READABLE}`}>
            <ProButton block size="lg" onClick={onOpenPlays}>
                {t('pro.kit.game.allPlays')}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </ProButton>
            <ShareBlock game={game} pro={extras} winProb={probability} series={seriesText} onShare={onShare} />
        </div>
    );
};

export const ProFinal: React.FC<ProFinalProps> = ({ game, pro, winProb, onShare, onSharePerformer, onOpenPlays, withEnd = true }) => {
    const { t } = useTranslation();
    // Mismas consultas que ProGame (react-query las comparte): aquí solo para saber si cargan o fallaron
    const proQuery = useGamePro(game.gamePk ?? undefined);
    const wpQuery = useWinProb(game.gamePk ?? undefined, game.currentAtBat, true);
    const extras = pro ?? proQuery.data;
    const probability = winProb ?? wpQuery.data;
    const calendar = useProCalendar(game.league).data;
    const proFailed = !extras && proQuery.isError;
    const wpFailed = !probability && wpQuery.isError;
    const winner = game.home.isWinner ? game.home : game.away;
    const playoff = extras?.schedule?.series ?? game.series ?? null;
    const champion = !!playoff?.championship && playoff.over && playoff.leaderId === winner.id;

    return (
        <div className={`space-y-4 ${MUTED_READABLE}`}>
            {champion && <Confetti colors={[winner.color, winner.color2 || '#ffffff', '#ffffff', '#f2b84b']} storageKey={`el-play-confeti-${game.gamePk}`} />}
            <GameFacts game={game} pro={extras} calendar={calendar} />
            <LineScore game={game} pro={extras} />
            <ProStory game={game} pro={extras} winProb={probability} />
            {probability ? <WinProbBlock game={game} pro={extras} winProb={probability} /> : <Pending title={t('pro.final.wp.title')} failed={wpFailed} height="h-[260px]" />}
            <ScoreChart game={game} pro={extras} />
            <Figures game={game} pro={extras} onSharePerformer={onSharePerformer} />
            {extras ? (
                <>
                    <PitchingReport game={game} pro={extras} />
                    <Records game={game} pro={extras} />
                </>
            ) : (
                <>
                    <Pending title={t('pro.final.report.title')} failed={proFailed} height="h-[360px]" />
                    <Pending title={t('pro.final.records.title')} failed={proFailed} height="h-[260px]" />
                </>
            )}
            {withEnd && <ProFinalEnd game={game} pro={extras} winProb={probability} onShare={onShare} onOpenPlays={onOpenPlays} />}
        </div>
    );
};
