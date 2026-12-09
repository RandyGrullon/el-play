// Kit del modo PRO: piezas comunes de todas las pantallas PRO. Catálogo con ejemplos en kit.md (scratchpad/pro-web/base).

// Estructura
export { ModuleHeader, ProSection, ScreenTitle } from './ModuleHeader';
export { StatTile, Delta, GradientCard, type StatTileProps, type DeltaProps, type TileTone } from './StatTile';
export { Chip, ChipButton, ChipRow, TeamChip, type ChipTone } from './Chip';
export { ProSegmented, segmentedPanelProps, type SegmentedOption, type ProSegmentedProps } from './ProSegmented';
export { ProTable, sortRows, type ProColumn, type ProSort, type ProTableProps, type RowTone, type SortDir } from './ProTable';
export { GlossaryButton, GlossarySheet, type GlossaryEntry } from './GlossarySheet';
export { ProNote, MirrorRow, type NoteTone } from './ProNote';
export { ProButton } from './ProButton';

// Gráficas SVG
export { LineChart, type LineChartProps, type LinePoint, type LineSeries } from './LineChart';
export { WinProbChart, type WinProbChartProps, type WinProbMarker, type WinProbPoint } from './WinProbChart';
export { HBarChart, DivergingBar, MirrorBar, type HBarChartProps, type HBarRow } from './Bars';
export { HeatGrid, type HeatCell, type HeatGridProps } from './HeatGrid';
export { Gauge } from './Gauge';
export { FormDots, type GameResult } from './FormDots';
export { StepChart, type StepChartProps, type StepMarker, type StepSeries } from './StepChart';
export { ScatterChart, type ScatterChartProps, type ScatterPoint } from './ScatterChart';
export { ChartHotspot, MarkerBadge, useSvgId, AXIS_TEXT } from './chart';

// Movimiento
export { CountUp } from './CountUp';
export { Odometer } from './Odometer';
export { LiveDot, UpdatedAgo, type LiveTone } from './LiveDot';
export { GrowBar } from './GrowBar';
export { DrawPath } from './DrawPath';
export { Enter, Flash, PlusOne, type FlashTone } from './Enter';
export { useFlip } from './useFlip';
export { useInView, useElementWidth, useChartBox, useNow, useChanged, useTrend } from './hooks';
export { useMotion, useReducedMotion, motionFor, motionStyle, MOTION_MS, MOTION_STAGGER, MOTION_EASE, type Motion } from '../../../lib/motion';

// Lógica pura
export { linearScale, extent, niceStep, niceDomain, niceTicks, clamp, type Domain, type LinearScale } from './scale';
export { linePath, areaPath, stepPath, arcPath, polar, type Point } from './paths';
export { hexToRgb, rgbToHex, mix, withAlpha, luminance, contrastRatio, teamInk, readableInk, heatColor, fraction, HEAT_SCALES, type HeatScale } from './color';
export { fmtSigned, fmtAvg, fmtPercent, toCelsius, toTime, initials, shortName, lastName, agoParts, countdownParts, pad2 } from './format';
export { easeOutCubic, tween, decimalsOf } from './tween';
