import React from 'react';
import { GameEngine } from '../../game/engine/GameEngine';

export interface PanelBodyProps {
  engine: GameEngine;
  onRefresh: () => void;
}

export function getFatigueAdjustedCost(fatigue: number, baseCost: number): number {
  return fatigue >= 70 ? Math.ceil(baseCost * 1.25) : baseCost;
}

export function hasEffortForCost(
  engine: GameEngine,
  baseCost: number
): { cost: number; canAct: boolean; exhausted: boolean } {
  const cost = getFatigueAdjustedCost(engine.player.fatigue, baseCost);
  const exhausted = engine.player.fatigue >= 95;
  const canAct = !exhausted && engine.player.stamina >= cost;
  return { cost, canAct, exhausted };
}

export const EffortReadout: React.FC<{
  engine: GameEngine;
  note?: string;
  className?: string;
}> = ({ engine, note, className = 'text-slate-400' }) => (
  <span className={`font-mono tabular-nums ${className}`}>
    STA {Math.round(engine.player.stamina)}/{engine.player.maxStamina} · FAT{' '}
    {Math.round(engine.player.fatigue)}%{note ? ` ${note}` : ''}
  </span>
);

export const PanelRecipeCard: React.FC<{
  title: string;
  titleClassName?: string;
  summary: string;
  actionLabel: string;
  disabled: boolean;
  onAction: () => void;
  buttonClassName?: string;
}> = ({
  title,
  titleClassName = 'text-amber-300',
  summary,
  actionLabel,
  disabled,
  onAction,
  buttonClassName = 'bg-amber-600 text-slate-950',
}) => (
  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
    <div className={`font-semibold ${titleClassName}`}>{title}</div>
    <div className="text-slate-400">{summary}</div>
    <button
      disabled={disabled}
      onClick={onAction}
      className={`px-3.5 py-1.5 rounded ${buttonClassName} disabled:bg-slate-800 disabled:text-slate-500 font-semibold cursor-pointer disabled:cursor-not-allowed`}
    >
      {actionLabel}
    </button>
  </div>
);

export const StatMetricTile: React.FC<{
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
}> = ({ label, value, valueClassName = 'text-slate-100 font-semibold' }) => (
  <div>
    <div className="text-[10px] text-slate-400 uppercase">{label}</div>
    <div className={valueClassName}>{value}</div>
  </div>
);

export const PanelFeedbackBanner: React.FC<{
  message: string | null;
  className?: string;
}> = ({ message, className = 'text-emerald-300 font-medium' }) =>
  message ? <div className={`text-xs ${className}`}>{message}</div> : null;
