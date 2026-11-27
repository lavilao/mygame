import React, { useEffect, useRef, useState } from 'react';
import {
  Anvil,
  Axe,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Hammer,
  Music,
  Pickaxe,
  Scissors,
  Shield,
  Sparkles,
  Sprout,
  Sword,
  Utensils,
  Waves,
} from 'lucide-react';
import { PROFESSIONS } from '../game/data/professions';
import { getItem } from '../game/data/itemsAndRecipes';
import { WORLD_MAPS } from '../game/data/maps';
import { drawProfessionCharacter } from '../game/engine/spriteRenderer';
import { describeActiveLegacyModifiers } from '../game/systems/legacy';
import { soundEngine } from '../game/audio/soundEngine';
import {
  CharacterAppearance,
  LegacyData,
  ProfessionCategory,
  ProfessionDef,
  ProfessionId,
} from '../game/types';

interface CharacterCreatorModalProps {
  legacy: LegacyData;
  onBack: () => void;
  onConfirm: (professionId: ProfessionId, appearance: CharacterAppearance) => void;
}

const HAIR_COLORS = ['#1e293b', '#78350f', '#b45309', '#f59e0b', '#e2e8f0', '#9f1239'];
const SKIN_COLORS = ['#f8d9c0', '#f1c27d', '#c68642', '#8d5524'];
const HAIR_STYLES: CharacterAppearance['hairStyle'][] = ['short', 'long', 'hood', 'ponytail', 'crown'];

const CLASS_VISUAL_META: Record<
  ProfessionId,
  { gear: string; combat: string; Icon: React.FC<{ className?: string }> }
> = {
  hero: { gear: 'Plumed Helm · Valor Cape · Greatsword', combat: 'Wide Heavy Cleave', Icon: Sword },
  blacksmith: { gear: 'Forge Bandana · Leather Apron · Hammer', combat: 'Spark Slam & Knockback', Icon: Anvil },
  farmer: { gear: 'Golden Straw Hat · Overalls · Iron Hoe', combat: 'Harvest Swing', Icon: Sprout },
  mage: { gear: 'Pointed Wizard Hat · Arcane Staff', combat: 'Ranged Arcane Bolts', Icon: Sparkles },
  cultivator: { gear: 'Daoist Topknot · Orbiting Qi Orbs', combat: 'Piercing Qi Crescents', Icon: Flame },
  merchant: { gear: 'Velvet Vest · Gold Pouch · Ledger', combat: 'Market Strike', Icon: Compass },
  rogue: { gear: 'Shadow Cowl · Crimson Scarf · Twin Dagger', combat: 'Throwing Knives & Stealth Crit', Icon: Hammer },
  alchemist: { gear: 'Brass Goggles · Vial Bandolier', combat: 'Splash Acid Flasks', Icon: FlaskConical },
  cook: { gear: 'Tall Chef Toque · Crisp Apron · Skillet', combat: 'Skillet Bash', Icon: Utensils },
  tailor: { gear: 'Artisan Beret · Tape Scarf', combat: 'Precision Cut', Icon: Scissors },
  fisher: { gear: 'Angler Hat · Fishing Rod', combat: 'Splash Strike', Icon: Waves },
  lumberjack: { gear: 'Flannel Suspenders · Broad Axe', combat: 'Wide Timber Cleave', Icon: Axe },
  miner: { gear: 'Headlamp Helmet (Light Cone) · Pickaxe', combat: 'Orebreaker Strike', Icon: Pickaxe },
  bard: { gear: 'Feathered Cap · Back Lute', combat: 'Ranged Sonic Notes', Icon: Music },
  noble: { gear: 'Golden Crown · Ermine Cape · Royal Scroll', combat: 'Command Strike', Icon: Crown },
  soldier: { gear: 'Nasal Steel Cap · Pauldrons · Long Pike', combat: 'Long-Reach Pike Thrust', Icon: Shield },
};

export const CharacterCreatorModal: React.FC<CharacterCreatorModalProps> = ({
  legacy,
  onBack,
  onConfirm,
}) => {
  const [filter, setFilter] = useState<'All' | ProfessionCategory>('All');
  const [selectedId, setSelectedId] = useState<ProfessionId>('blacksmith');
  const [previewFacing, setPreviewFacing] = useState<'down' | 'right' | 'up' | 'left'>('down');
  const [previewSwing, setPreviewSwing] = useState(0);

  const selectedProf: ProfessionDef =
    PROFESSIONS.find((p) => p.id === selectedId) || PROFESSIONS[0];

  const [appearance, setAppearance] = useState<CharacterAppearance>({
    name: 'Alden',
    hairStyle: 'short',
    hairColor: '#78350f',
    cloakColor: selectedProf.color,
    skinColor: '#f1c27d',
  });

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const swingRef = useRef(0);

  useEffect(() => {
    swingRef.current = previewSwing;
  }, [previewSwing]);

  const handleSelectProfession = (prof: ProfessionDef) => {
    soundEngine.playUiClick();
    setSelectedId(prof.id);
    setAppearance((prev) => ({
      ...prev,
      cloakColor: prof.color,
      hairStyle: prof.id === 'rogue' ? 'hood' : prof.id === 'noble' ? 'crown' : prev.hairStyle,
    }));
    swingRef.current = 1;
    setPreviewSwing(1);
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let timeSec = 0;
    let walkFrame = 0;
    let last = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeSec += dt;
      walkFrame += dt * 7;

      if (swingRef.current > 0) {
        swingRef.current = Math.max(0, swingRef.current - dt * 2.6);
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Rich miniature tile diorama backdrop
      ctx.fillStyle = '#1b2620';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#34613b';
      ctx.fillRect(0, 0, w, 58);
      ctx.fillStyle = '#53915a';
      ctx.fillRect(18, 22, 3, 7);
      ctx.fillRect(23, 25, 3, 5);
      ctx.fillRect(126, 30, 3, 6);
      ctx.fillStyle = '#5f6775';
      ctx.fillRect(0, 58, w, h - 58);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      for (let rx = 0; rx < w; rx += 32) {
        for (let ry = 58; ry < h; ry += 26) {
          ctx.strokeRect(rx + ((ry / 26) % 2) * 10, ry, 30, 24);
        }
      }

      // Soft profession aura spotlight
      const grad = ctx.createRadialGradient(w / 2, h * 0.6, 8, w / 2, h * 0.6, 74);
      grad.addColorStop(0, `${selectedProf.accentColor}44`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const swingAngle =
        previewFacing === 'right' ? 0 :
        previewFacing === 'left' ? Math.PI :
        previewFacing === 'up' ? -Math.PI / 2 : Math.PI / 2;

      drawProfessionCharacter(ctx, w / 2, h * 0.62, {
        professionId: selectedProf.id,
        cloakColor: appearance.cloakColor,
        hairColor: appearance.hairColor,
        skinColor: appearance.skinColor,
        hairStyle: appearance.hairStyle,
        facing: previewFacing,
        walkFrame,
        equippedWeaponId: selectedProf.startingToolId,
        swingProgress: swingRef.current,
        attackAngle: swingAngle,
        timeSec,
        scale: 2.75,
      });

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [appearance, selectedProf, previewFacing]);

  const filteredProfs =
    filter === 'All' ? PROFESSIONS : PROFESSIONS.filter((p) => p.category === filter);

  const legacyNotes = describeActiveLegacyModifiers(legacy);
  const visualMeta = CLASS_VISUAL_META[selectedProf.id];

  return (
    <div className="w-full h-full bg-[#0e1116] text-[#f3efe6] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
        <div>
          <h1 className="font-display text-xl md:text-2xl font-bold text-amber-100">
            Choose Your Role in Walls of Hope
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            16 distinct professions · Unique gear, attacks & 365-day legacy
          </p>
        </div>
        <button
          onClick={onBack}
          className="px-4 py-2 text-sm text-slate-300 hover:text-white border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Back
        </button>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: 16 Professions List */}
        <div className="lg:col-span-5 border-r border-slate-800 flex flex-col min-h-0">
          <div className="flex items-center gap-1 p-3 border-b border-slate-800/80 overflow-x-auto shrink-0">
            {(['All', 'Combat', 'Gathering', 'Crafting', 'Power & Lore'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  soundEngine.playUiClick();
                  setFilter(cat);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === cat
                    ? 'bg-amber-600 text-slate-950'
                    : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
            {filteredProfs.map((prof) => {
              const isSelected = prof.id === selectedId;
              const isCompleted = legacy.completedProfessions.includes(prof.id);
              const meta = CLASS_VISUAL_META[prof.id];
              const IconComp = meta.Icon;
              return (
                <button
                  key={prof.id}
                  onClick={() => handleSelectProfession(prof)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 border-amber-500'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: prof.color }}
                      >
                        <IconComp className="w-4 h-4" />
                      </span>
                      <span className="font-semibold text-sm text-slate-100 truncate">
                        {prof.name}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] text-amber-300/90 mt-1.5 truncate">
                    {meta.combat}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <span>{prof.category}</span>
                    {isCompleted && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400">Completed</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Character Preview, Customization & Profession Dossier */}
        <div className="lg:col-span-7 flex flex-col min-h-0 overflow-y-auto p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center pb-5 border-b border-slate-800">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <canvas
                ref={previewCanvasRef}
                width={156}
                height={156}
                className="rounded-xl border border-slate-700 shadow-lg"
              />
              <div className="flex items-center gap-1.5 w-full">
                <button
                  onClick={() => {
                    const order: Array<'down' | 'right' | 'up' | 'left'> = ['down', 'right', 'up', 'left'];
                    const next = order[(order.indexOf(previewFacing) + 1) % order.length];
                    setPreviewFacing(next);
                  }}
                  className="flex-1 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-slate-200 cursor-pointer"
                >
                  Rotate
                </button>
                <button
                  onClick={() => {
                    soundEngine.playSlash();
                    swingRef.current = 1;
                    setPreviewSwing((s) => s + 0.001);
                  }}
                  className="flex-1 py-1 text-[11px] bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 rounded text-amber-200 cursor-pointer"
                >
                  Swing Tool
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-3 w-full">
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-xs text-slate-400 block">
                  Character Name
                  <input
                    type="text"
                    maxLength={18}
                    value={appearance.name}
                    onChange={(e) => setAppearance({ ...appearance, name: e.target.value })}
                    className="mt-1 block w-44 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-md text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </label>
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Hair Style</span>
                  <div className="flex gap-1">
                    {HAIR_STYLES.map((st) => (
                      <button
                        key={st}
                        onClick={() => setAppearance({ ...appearance, hairStyle: st })}
                        className={`px-2 py-1 text-xs rounded border capitalize cursor-pointer ${
                          appearance.hairStyle === st
                            ? 'bg-slate-700 border-amber-500 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Hair Color</span>
                  <div className="flex gap-1.5">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c}
                        aria-label={`Hair color ${c}`}
                        onClick={() => setAppearance({ ...appearance, hairColor: c })}
                        className={`w-5 h-5 rounded border cursor-pointer ${
                          appearance.hairColor === c ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Skin Tone</span>
                  <div className="flex gap-1.5">
                    {SKIN_COLORS.map((c) => (
                      <button
                        key={c}
                        aria-label={`Skin tone ${c}`}
                        onClick={() => setAppearance({ ...appearance, skinColor: c })}
                        className={`w-5 h-5 rounded border cursor-pointer ${
                          appearance.skinColor === c ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 text-xs flex flex-wrap gap-x-5 gap-y-1">
                <div>
                  <span className="text-slate-400">Silhouette & Gear: </span>
                  <span className="text-slate-100 font-medium">{visualMeta.gear}</span>
                </div>
                <div>
                  <span className="text-slate-400">Attack Style: </span>
                  <span className="text-amber-300 font-medium">{visualMeta.combat}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Profession Dossier */}
          <div className="space-y-4">
            <div>
              <div className="text-xs text-amber-400 font-medium">
                {selectedProf.spanishName} · {selectedProf.category} · Starts in {WORLD_MAPS[selectedProf.startZone].name}
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                {selectedProf.name}
              </h2>
              <p className="text-sm text-slate-300 italic mt-1">
                "{selectedProf.intention}"
              </p>
              <p className="text-sm text-slate-200 mt-2 leading-relaxed">
                {selectedProf.summary}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-800 text-xs font-mono-num">
              <div>
                <div className="text-slate-400">Starting HP</div>
                <div className="text-sm font-semibold text-white">{selectedProf.baseStats.maxHp}</div>
              </div>
              <div>
                <div className="text-slate-400">Stamina</div>
                <div className="text-sm font-semibold text-white">{selectedProf.baseStats.maxStamina}</div>
              </div>
              <div>
                <div className="text-slate-400">Starting Tool</div>
                <div className="text-sm font-semibold text-amber-300 truncate">
                  {getItem(selectedProf.startingToolId).name}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Primary Skill</div>
                <div className="text-sm font-semibold text-emerald-300 capitalize">
                  {selectedProf.primarySkill}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800">
                <div className="text-xs font-semibold text-amber-300">
                  Signature Skill (F): {selectedProf.cheatSkillName}
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  {selectedProf.cheatSkillDesc}
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-900/70 border border-slate-800">
                <div className="text-xs font-semibold text-sky-300">
                  Cross-Run Legacy Impact
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  {selectedProf.legacyEffectDesc}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-400 mb-2">Three-Act Progression</h3>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {selectedProf.actGoals.map((goal, idx) => (
                  <li key={idx}>{goal}</li>
                ))}
              </ul>
            </div>

            {legacyNotes.length > 0 && (
              <div className="p-3.5 rounded-lg bg-amber-950/25 border border-amber-700/40">
                <div className="text-xs font-semibold text-amber-200 mb-1">
                  Active World Legacy From Past Runs
                </div>
                <ul className="space-y-1 text-xs text-amber-100/80">
                  {legacyNotes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer CTA */}
      <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between shrink-0 bg-[#0b0e13]">
        <div className="text-xs text-slate-400">
          Playing as <span className="text-slate-200 font-medium">{appearance.name.trim() || 'Alden'}</span> the {selectedProf.name}
        </div>
        <button
          onClick={() => {
            soundEngine.playLevelUp();
            onConfirm(selectedId, {
              ...appearance,
              name: appearance.name.trim() || 'Alden',
            });
          }}
          className="px-8 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Begin Life
        </button>
      </div>
    </div>
  );
};
