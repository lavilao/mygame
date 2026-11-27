import React, { useEffect, useRef } from 'react';
import { LegacyData } from '../game/types';
import { soundEngine } from '../game/audio/soundEngine';

interface TitleScreenProps {
  hasSavedRun: boolean;
  legacy: LegacyData;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenLegacyModal: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedRun,
  legacy,
  onStartNew,
  onContinue,
  onOpenLegacyModal,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: 48 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: -8 - Math.random() * 14,
      vy: -12 - Math.random() * 20,
      r: 1.2 + Math.random() * 2.4,
      warm: Math.random() > 0.35,
      phase: Math.random() * Math.PI * 2,
    }));

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;

      const w = canvas.width;
      const h = canvas.height;

      // Twilight sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0a0d14');
      sky.addColorStop(0.55, '#151c28');
      sky.addColorStop(1, '#1e171d');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Distant crescent & crimson horizon glow
      const horizonGlow = ctx.createRadialGradient(w * 0.72, h * 0.68, 20, w * 0.72, h * 0.68, w * 0.45);
      horizonGlow.addColorStop(0, 'rgba(190, 24, 93, 0.16)');
      horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, 0, w, h);

      // Slow panning mountain & village skyline silhouettes
      const pan = Math.sin(elapsed * 0.15) * 18;
      ctx.fillStyle = '#10141d';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.66);
      ctx.lineTo(w * 0.18 + pan, h * 0.52);
      ctx.lineTo(w * 0.36 + pan, h * 0.63);
      ctx.lineTo(w * 0.56 + pan, h * 0.48);
      ctx.lineTo(w * 0.78 + pan, h * 0.62);
      ctx.lineTo(w, h * 0.54);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Cozy village roofs & glowing windows along lower horizon
      const baseLine = h * 0.76;
      ctx.fillStyle = '#090b10';
      ctx.fillRect(0, baseLine, w, h - baseLine);

      const buildings = [0.12, 0.24, 0.41, 0.58, 0.73, 0.85];
      buildings.forEach((bx, idx) => {
        const x = w * bx + pan * 1.4;
        const bw = 64 + (idx % 3) * 18;
        const bh = 46 + (idx % 2) * 22;
        ctx.fillStyle = '#121620';
        ctx.fillRect(x, baseLine - bh, bw, bh);
        // Pitched roof
        ctx.beginPath();
        ctx.moveTo(x - 6, baseLine - bh);
        ctx.lineTo(x + bw / 2, baseLine - bh - 24);
        ctx.lineTo(x + bw + 6, baseLine - bh);
        ctx.closePath();
        ctx.fill();

        // Warm lit windows
        const flicker = 0.72 + Math.sin(elapsed * 4 + idx) * 0.18;
        ctx.fillStyle = `rgba(251, 191, 36, ${flicker})`;
        ctx.fillRect(x + 14, baseLine - bh + 14, 10, 12);
        if (bw > 70) {
          ctx.fillRect(x + bw - 26, baseLine - bh + 14, 10, 12);
        }
      });

      // Floating embers & fireflies
      for (const e of embers) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.y < -10) e.y = h + 10;
        if (e.x < -10) e.x = w + 10;
        const a = 0.35 + Math.sin(elapsed * 3 + e.phase) * 0.25;
        ctx.fillStyle = e.warm ? `rgba(251, 146, 60, ${a})` : `rgba(134, 239, 172, ${a})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        soundEngine.playUiClick();
        onStartNew();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKey);
    };
  }, [onStartNew]);

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Centerpiece over calm negative space */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center max-w-3xl mx-auto">
        <svg
          viewBox="0 0 540 130"
          className="w-full max-w-[520px] mb-5 drop-shadow-[0_6px_24px_rgba(0,0,0,0.75)]"
          aria-label="Walls of Hope: 16 Voices"
        >
          <defs>
            <linearGradient id="goldTitle" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="55%" stopColor="#eab308" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <line x1="80" y1="22" x2="215" y2="22" stroke="#b45309" strokeWidth="1.2" opacity="0.65" />
          <polygon points="270,12 278,22 270,32 262,22" fill="#e11d48" opacity="0.9" />
          <line x1="325" y1="22" x2="460" y2="22" stroke="#b45309" strokeWidth="1.2" opacity="0.65" />
          <text
            x="270"
            y="78"
            textAnchor="middle"
            fill="url(#goldTitle)"
            fontFamily="Cinzel, Georgia, serif"
            fontSize="44"
            fontWeight="700"
            letterSpacing="4"
          >
            WALLS OF HOPE
          </text>
          <text
            x="270"
            y="108"
            textAnchor="middle"
            fill="#cbd5e1"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="14"
            fontWeight="600"
            letterSpacing="6"
          >
            16 VOICES OF THE APOCALYPSE
          </text>
        </svg>

        <p className="text-slate-300 text-base md:text-lg max-w-xl leading-relaxed mb-8">
          365 days until the Demon King rises. Live every role in the village—from Blacksmith to Bard—where each finished life reshapes the world for the next.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={() => {
              soundEngine.playUiClick();
              onStartNew();
            }}
            className="px-8 py-3.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
          >
            Start New Life
          </button>

          {hasSavedRun && (
            <button
              onClick={() => {
                soundEngine.playUiClick();
                onContinue();
              }}
              className="px-7 py-3.5 bg-slate-800/90 hover:bg-slate-700 text-slate-100 border border-slate-600 font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue Saved Run
            </button>
          )}

          {legacy.runsCompleted > 0 && (
            <button
              onClick={() => {
                soundEngine.playUiClick();
                onOpenLegacyModal();
              }}
              className="px-6 py-3.5 bg-transparent hover:bg-slate-800/70 text-amber-300 border border-amber-500/40 font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Legacy Chronicle ({legacy.completedProfessions.length}/16)
            </button>
          )}
        </div>

        {legacy.runsCompleted > 0 && (
          <div className="mt-6 text-xs text-slate-400 flex items-center gap-2 font-mono-num">
            <span>{legacy.runsCompleted} completed lives</span>
            <span aria-hidden="true">·</span>
            <span>{legacy.completedProfessions.length} of 16 professions recorded</span>
            <span aria-hidden="true">·</span>
            <span>Food Reserves {legacy.foodReserves}%</span>
          </div>
        )}
      </div>

      {/* Single flat control hint line */}
      <div className="relative z-10 pb-6 px-6 text-center text-xs text-slate-400 tracking-wide">
        WASD / Arrows Move · Space / E Interact or Strike · F Profession Skill · T Rest · V ASCII Vision · J Journal & Map · Esc Pause
      </div>
    </div>
  );
};
