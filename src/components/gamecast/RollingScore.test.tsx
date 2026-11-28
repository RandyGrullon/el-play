import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { PreferencesProvider } from '../../store/preferences';
import { RollingScore, ScoreFlash } from './RollingScore';

const show = (value: number, teamId = 7) => (
    <PreferencesProvider>
        <RollingScore value={value} teamId={teamId} className="n" />
        <ScoreFlash value={value} teamId={teamId} />
    </PreferencesProvider>
);

describe('RollingScore', () => {
    it('al abrir el juego, el número quieto', () => {
        const { container } = render(show(3));
        expect(container.querySelector('.score-roll')).toBeNull();
        expect(container.querySelector('.score-flash')).toBeNull();
        expect(container.textContent).toBe('3');
    });

    it('cuando anota, el viejo sale, el nuevo entra y la mitad destella', () => {
        const { container, rerender } = render(show(3));
        rerender(show(4));
        expect(container.querySelector('.score-roll-out')?.textContent).toBe('3');
        expect(container.querySelector('.score-roll-in')?.textContent).toBe('4');
        expect(container.querySelector('.score-roll')?.getAttribute('aria-label')).toBe('4');
        expect(container.querySelector('.score-flash')).not.toBeNull();
    });

    it('al pasar a otro juego (otro equipo) no rueda', () => {
        const { container, rerender } = render(show(3, 7));
        rerender(show(9, 8));
        expect(container.querySelector('.score-roll')).toBeNull();
        expect(container.querySelector('.score-flash')).toBeNull();
    });
});
