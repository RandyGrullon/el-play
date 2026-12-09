import { describe, it, expect, beforeAll } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import i18n, { loadProTexts } from '../../../i18n';
import { inkOn } from '../../gamecast/GameHero';
import { motionFor, MOTION_MS } from '../../../lib/motion';
import { clamp, extent, linearScale, niceDomain, niceStep, niceTicks } from './scale';
import { arcPath, areaPath, linePath, polar, stepPath } from './paths';
import { contrastRatio, fraction, heatColor, HEAT_SCALES, hexToRgb, mix, readableInk, rgbToHex, teamInk, withAlpha } from './color';
import { agoParts, countdownParts, fmtAvg, fmtPercent, fmtSigned, initials, lastName, pad2, shortName, toCelsius, toTime } from './format';
import { decimalsOf, easeOutCubic, tween } from './tween';
import { ProTable, sortRows, type ProColumn } from './ProTable';
import { ProSegmented } from './ProSegmented';
import { FormDots } from './FormDots';
import { Delta } from './StatTile';

describe('escalas', () => {
    it('linearScale lleva el dominio al rango y vuelve con invert', () => {
        const x = linearScale([0, 9], [0, 324]);
        expect(x(0)).toBe(0);
        expect(x(4.5)).toBe(162);
        expect(x(9)).toBe(324);
        expect(x.invert(162)).toBe(4.5);
        // Eje y al revés (arriba es más)
        const y = linearScale([0, 100], [150, 0]);
        expect(y(50)).toBe(75);
        expect(y(100)).toBe(0);
    });

    it('un dominio sin ancho cae en el centro del rango', () => {
        expect(linearScale([5, 5], [0, 100])(5)).toBe(50);
    });

    it('extent ignora nulos y NaN', () => {
        expect(extent([3, null, 7, undefined, NaN, -2])).toEqual([-2, 7]);
        expect(extent([], [0, 1])).toEqual([0, 1]);
        expect(extent([null], [1, 2])).toEqual([1, 2]);
    });

    it('marcas redondas', () => {
        expect(niceStep(10, 4)).toBe(2);
        expect(niceStep(44, 4)).toBe(10);
        expect(niceStep(0.5, 5)).toBe(0.1);
        expect(niceTicks(0, 12, 3)).toEqual([0, 5, 10]);
        expect(niceTicks(0.2, 0.7, 5)).toEqual([0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
        expect(niceDomain(3, 47, 4)).toEqual([0, 50]);
        expect(niceDomain(-2, 1, 3)).toEqual([-2, 1]);
        expect(niceDomain(4, 4)).toEqual([0, 4]);
        expect(clamp(12, 0, 10)).toBe(10);
    });
});

describe('caminos SVG', () => {
    it('linePath con un decimal y huecos que cortan la línea', () => {
        expect(linePath([[0, 66], [4.53, 68.61]])).toBe('M0 66 L4.5 68.6');
        expect(linePath([[0, 0], null, [10, 10], [20, 5]])).toBe('M0 0 M10 10 L20 5');
        expect(linePath([])).toBe('');
    });

    it('areaPath cierra contra la base (el 50 %)', () => {
        expect(areaPath([[0, 60], [10, 40]], 66)).toBe('M0 66 L0 60 L10 40 L10 66 Z');
        expect(areaPath([], 66)).toBe('');
    });

    it('stepPath sube al empezar la entrada en que se anotó', () => {
        const x = (inning: number) => inning * 10;
        const y = (runs: number) => 100 - runs * 10;
        // LIC 12-2 ESC: 1, 3, 6 al terminar la 1.ª, 2.ª y 3.ª
        expect(stepPath([1, 3, 6], x, y)).toBe('M0 100 V90 H10 V70 H20 V40 H30');
        expect(stepPath([], x, y)).toBe('');
    });

    it('polar y arcos cuentan desde las 12 en sentido del reloj', () => {
        expect(polar(50, 50, 10, 0).map(Math.round)).toEqual([50, 40]);
        expect(polar(50, 50, 10, 90).map(Math.round)).toEqual([60, 50]);
        expect(arcPath(50, 50, 10, 0, 90)).toBe('M50 40 A10 10 0 0 1 60 50');
        expect(arcPath(50, 50, 10, 0, 270)).toContain(' 0 1 1 ');
        // Anillo completo: dos arcos seguidos, un solo M
        const ring = arcPath(28, 28, 25, 0, 360);
        expect(ring.match(/M/g)).toHaveLength(1);
        expect(ring.match(/A/g)).toHaveLength(2);
        expect(arcPath(0, 0, 10, 30, 30)).toBe('');
    });
});

describe('colores', () => {
    it('hex de ida y vuelta, mezcla y alfa', () => {
        expect(hexToRgb('#0069e0')).toEqual([0, 105, 224]);
        expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
        expect(hexToRgb('azul')).toBeNull();
        expect(rgbToHex([0, 105, 224])).toBe('#0069e0');
        expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
        expect(withAlpha('#E31837', 0.35)).toBe('rgba(227, 24, 55, 0.35)');
    });

    it('teamInk sigue la regla de la cabecera: texto oscuro solo en fondos claros como AGU', () => {
        for (const color of ['#FDB927', '#FA4616', '#00be66', '#aa1141', '#E31837', '#0069e0']) expect(teamInk(color)).toBe(inkOn(color));
        expect(teamInk('#FDB927')).toBe('#14151a');
        expect(teamInk('#0069e0')).toBe('#ffffff');
    });

    it('contraste WCAG', () => {
        expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
        expect(readableInk('#FDB927')).toBe('#14151a');
        expect(readableInk('#2563eb')).toBe('#ffffff');
    });

    it('las escalas de calor llevan texto blanco legible (4.5:1) de punta a punta', () => {
        for (const scale of Object.keys(HEAT_SCALES) as (keyof typeof HEAT_SCALES)[]) {
            for (let t = 0; t <= 1.0001; t += 0.05) expect(contrastRatio(heatColor(t, scale), '#ffffff')).toBeGreaterThanOrEqual(4.5);
        }
        expect(heatColor(0, 'heat')).toBe('#2563eb');
        expect(heatColor(1, 'heat')).toBe('#e11d48');
        expect(heatColor(-3, 'zone')).toBe('#0f766e');
        expect(fraction(5, 0, 10)).toBe(0.5);
        expect(fraction(5, 5, 5)).toBe(0.5);
    });
});

describe('formatos', () => {
    it('signo tipográfico y cero sin signo', () => {
        expect(fmtSigned(12.4, 1)).toBe('+12.4');
        expect(fmtSigned(-3)).toBe('−3');
        expect(fmtSigned(-0.04, 1)).toBe('0.0');
        expect(fmtSigned(0)).toBe('0');
        expect(fmtSigned(NaN)).toBe('—');
    });

    it('promedios sin el cero y porcentajes por idioma', () => {
        expect(fmtAvg(0.316)).toBe('.316');
        expect(fmtAvg(1.039)).toBe('1.039');
        expect(fmtAvg(null)).toBe('—');
        expect(fmtPercent(0.999)).toBe('99.9 %');
        expect(fmtPercent(55.8, 1, 'en', true)).toBe('55.8%');
        expect(fmtPercent(undefined)).toBe('—');
    });

    it('°F de MLB a °C', () => {
        expect(toCelsius('84')).toBe(29);
        expect(toCelsius(32)).toBe(0);
        expect(toCelsius('')).toBeNull();
        expect(toCelsius(null)).toBeNull();
    });

    it('nombres cortos', () => {
        expect(initials('Estevan Florial')).toBe('EF');
        expect(shortName('Cristhian Adames')).toBe('C. Adames');
        expect(shortName('Mel Rojas Jr.')).toBe('M. Rojas Jr.');
        expect(shortName('Mel Rojas Jr.', true)).toBe('M. Rojas');
        expect(lastName('Mel Rojas Jr.')).toBe('Rojas Jr.');
        expect(lastName('Mel Rojas Jr.', true)).toBe('Rojas');
        expect(lastName('Made')).toBe('Made');
    });

    it('tiempo transcurrido y cuenta regresiva', () => {
        expect(agoParts(7_400)).toEqual({ count: 7, unit: 's' });
        expect(agoParts(3 * 60_000)).toEqual({ count: 3, unit: 'min' });
        expect(agoParts(2 * 3_600_000 + 5)).toEqual({ count: 2, unit: 'h' });
        expect(agoParts(-50)).toEqual({ count: 0, unit: 's' });
        expect(countdownParts((7 * 3600 + 47 * 60 + 10) * 1000)).toEqual({ days: 0, hours: 7, minutes: 47, seconds: 10 });
        expect(pad2(7)).toBe('07');
    });

    it('la hora de MLB (timecode en UTC) se entiende igual que una ISO', () => {
        expect(toTime('20261017_030702')).toBe(Date.parse('2026-10-17T03:07:02Z'));
        expect(toTime('2026-10-17T03:07:02Z')).toBe(Date.parse('2026-10-17T03:07:02Z'));
        expect(toTime(1234)).toBe(1234);
        expect(Number.isNaN(toTime(null))).toBe(true);
        expect(Number.isNaN(toTime('ayer'))).toBe(true);
    });
});

describe('animación por tiempo', () => {
    it('tween llega exacto al final y la curva sale rápido', () => {
        expect(tween(0, 600, 0, 600)).toBe(0);
        expect(tween(0, 600, 600, 600)).toBe(600);
        expect(tween(0, 600, 9999, 600)).toBe(600);
        expect(tween(10, 20, 100, 0)).toBe(20);
        expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
        expect(decimalsOf(0.316)).toBe(3);
        expect(decimalsOf(12)).toBe(0);
        expect(decimalsOf(99.9)).toBe(1);
    });

    it('motionFor: Apagadas y reducir movimiento dejan todo quieto', () => {
        const smart = motionFor('smart', false);
        expect(smart.animate).toBe(true);
        expect(smart.ms(MOTION_MS.count)).toBe(600);
        expect(smart.delay(3)).toBe(120);
        expect(smart.delay(3, 30)).toBe(90);
        // En listas largas el retraso tiene tope
        expect(smart.delay(40, 30)).toBe(360);
        const off = motionFor('off', false);
        expect(off.animate).toBe(false);
        expect(off.reason).toBe('off');
        expect(off.ms(600)).toBe(0);
        expect(off.delay(5)).toBe(0);
        const reduced = motionFor('all', true);
        expect(reduced.animate).toBe(false);
        expect(reduced.reason).toBe('reduced');
        // «Cine» alarga las jugadas un 30 %, no la interfaz
        const cine = motionFor('cine', false);
        expect(cine.playMs(2500)).toBe(3250);
        expect(cine.ms(200)).toBe(200);
        expect(smart.playMs(2500)).toBe(2500);
    });
});

describe('tabla PRO', () => {
    interface Row {
        team: string;
        pct: number | null;
    }
    const rows: Row[] = [
        { team: 'AGU', pct: 0 },
        { team: 'EST', pct: 1 },
        { team: 'ESC', pct: null },
        { team: 'LIC', pct: 1 },
        { team: 'GIG', pct: 0.5 }
    ];

    it('sortRows: vacíos al final, empates en el orden de antes', () => {
        expect(sortRows(rows, (row) => row.pct, 'desc').map((row) => row.team)).toEqual(['EST', 'LIC', 'GIG', 'AGU', 'ESC']);
        expect(sortRows(rows, (row) => row.pct, 'asc').map((row) => row.team)).toEqual(['AGU', 'GIG', 'EST', 'LIC', 'ESC']);
        expect(sortRows(rows, (row) => row.team, 'asc').map((row) => row.team)).toEqual(['AGU', 'ESC', 'EST', 'GIG', 'LIC']);
        // No muta la lista original
        expect(rows[0].team).toBe('AGU');
    });

    beforeAll(async () => {
        // Los textos del PRO se bajan aparte (no van en la primera carga)
        await loadProTexts();
        await i18n.changeLanguage('es');
    });

    it('ordena al tocar el encabezado y lo anuncia con aria-sort', () => {
        const columns: ProColumn<Row>[] = [
            { id: 'team', header: 'Equipo', sticky: true, cell: (row) => row.team },
            { id: 'pct', header: 'PCT', title: 'Porcentaje de victorias', cell: (row) => (row.pct === null ? '—' : row.pct.toFixed(3)), sortValue: (row) => row.pct }
        ];
        render(React.createElement(ProTable<Row>, { columns, rows, rowKey: (row: Row) => row.team, label: 'Posiciones' }));
        const button = screen.getByRole('button', { name: 'Ordenar por Porcentaje de victorias' });
        fireEvent.click(button);
        expect(screen.getByRole('columnheader', { name: /PCT/ }).getAttribute('aria-sort')).toBe('descending');
        const cells = screen.getAllByRole('row').slice(1).map((row) => row.textContent);
        expect(cells[0]).toContain('EST');
        expect(cells[cells.length - 1]).toContain('ESC');
        fireEvent.click(button);
        expect(screen.getByRole('columnheader', { name: /PCT/ }).getAttribute('aria-sort')).toBe('ascending');
    });
});

describe('piezas accesibles', () => {
    it('el segmentado es un tablist y las flechas cambian de pestaña', () => {
        const calls: string[] = [];
        render(
            React.createElement(ProSegmented<'a' | 'b' | 'c'>, {
                value: 'a',
                label: 'Vista',
                onChange: (value: string) => calls.push(value),
                options: [
                    { value: 'a', label: 'Resumen' },
                    { value: 'b', label: 'Carreras' },
                    { value: 'c', label: 'Situaciones' }
                ]
            })
        );
        const tabs = screen.getAllByRole('tab');
        expect(tabs[0].getAttribute('aria-selected')).toBe('true');
        expect(tabs[1].tabIndex).toBe(-1);
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' });
        fireEvent.keyDown(screen.getByRole('tablist'), { key: 'End' });
        fireEvent.click(tabs[1]);
        expect(calls).toEqual(['c', 'c', 'b']);
    });

    it('los últimos 10 dicen cuántos ganó y perdió', () => {
        render(React.createElement(FormDots, { results: ['W', 'L', 'W'] }));
        expect(screen.getByRole('img', { name: 'Últimos 10: 2 ganados y 1 perdidos' })).toBeTruthy();
    });

    it('la variación se lee con palabras y respeta «menos es mejor»', () => {
        const { container } = render(React.createElement(Delta, { value: 0.5, display: '0.50', better: 'lower' }));
        expect(screen.getByText('sube 0.50')).toBeTruthy();
        // Subir es malo aquí: va en rojo
        expect((container.firstElementChild as HTMLElement).className).toContain('--pro-down');
    });
});
