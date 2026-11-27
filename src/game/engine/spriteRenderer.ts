import { EnemyEntity, ProfessionId } from '../types';

export interface CharacterSpriteOptions {
  professionId: ProfessionId;
  cloakColor: string;
  hairColor: string;
  skinColor: string;
  hairStyle: 'short' | 'long' | 'hood' | 'crown' | 'ponytail';
  facing: 'down' | 'up' | 'left' | 'right';
  walkFrame: number;
  hitFlash?: boolean;
  isStealthed?: boolean;
  equippedWeaponId?: string;
  equippedOutfitId?: string;
  swingProgress?: number; // 0..1 when swinging
  attackAngle?: number;
  timeSec: number;
  scale?: number;
}

export function drawProfessionCharacter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  opts: CharacterSpriteOptions
) {
  const s = opts.scale ?? 1;
  const walk = Math.sin(opts.walkFrame * 0.45);
  const bob = Math.abs(walk) * 1.8;
  const legSwing = walk * 2.5;
  const flash = !!opts.hitFlash;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (opts.isStealthed) {
    ctx.globalAlpha = 0.45;
  }

  // Class Ambient Aura (Cultivator Qi orbs, Mage arcane sparks, Hero valor rim)
  if (opts.professionId === 'cultivator') {
    for (let i = 0; i < 3; i++) {
      const a = opts.timeSec * 2.5 + (i * Math.PI * 2) / 3;
      const ox = Math.cos(a) * 16;
      const oy = Math.sin(a) * 7 + 2;
      ctx.fillStyle = 'rgba(192, 132, 252, 0.75)';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (opts.professionId === 'mage') {
    const pulse = 0.22 + Math.sin(opts.timeSec * 4) * 0.1;
    ctx.strokeStyle = `rgba(96, 165, 250, ${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 13, 14, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (opts.professionId === 'miner' && opts.facing !== 'up') {
    // Subtle headlamp cone
    const dirAng =
      opts.facing === 'right' ? 0 : opts.facing === 'left' ? Math.PI : Math.PI / 2;
    ctx.save();
    ctx.translate(0, -11 - bob);
    ctx.rotate(dirAng);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
    grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 42, -0.45, 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Ground Drop Shadow
  ctx.fillStyle = 'rgba(6, 9, 14, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 15, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back-cape / backpack / lute (drawn behind torso when facing down)
  if (opts.facing !== 'up') {
    if (opts.professionId === 'hero' || opts.professionId === 'noble') {
      ctx.fillStyle = flash ? '#fff' : opts.professionId === 'hero' ? '#9f1239' : '#4c1d95';
      ctx.beginPath();
      ctx.moveTo(-9, -2 - bob);
      ctx.lineTo(9, -2 - bob);
      ctx.lineTo(12, 13 - bob * 0.4);
      ctx.lineTo(-12, 13 - bob * 0.4);
      ctx.closePath();
      ctx.fill();
    } else if (opts.professionId === 'bard') {
      // Lute neck sticking over left shoulder
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-5, 2 - bob);
      ctx.lineTo(-12, -13 - bob);
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(-6, 4 - bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Boots / Legs
  ctx.fillStyle = flash ? '#fff' : '#1e293b';
  ctx.fillRect(-6, 9 + legSwing * 0.4, 4.5, 6);
  ctx.fillRect(1.5, 9 - legSwing * 0.4, 4.5, 6);
  ctx.fillStyle = flash ? '#fff' : '#451a03';
  ctx.fillRect(-6.5, 13 + legSwing * 0.4, 5, 3);
  ctx.fillRect(1.5, 13 - legSwing * 0.4, 5, 3);

  // Torso Base
  const outfitColor = getEffectiveOutfitColor(opts.professionId, opts.cloakColor, opts.equippedOutfitId);
  ctx.fillStyle = flash ? '#fff' : outfitColor;
  ctx.beginPath();
  ctx.roundRect(-8.5, -3 - bob, 17, 14, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Profession-Specific Torso Details
  if (!flash) {
    drawTorsoDetails(ctx, opts.professionId, bob);
  }

  // Head
  ctx.fillStyle = flash ? '#fff' : opts.skinColor;
  ctx.beginPath();
  ctx.arc(0, -9 - bob, 8.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Hair
  if (!flash) {
    drawHair(ctx, opts.hairStyle, opts.hairColor, opts.facing, bob);
  }

  // Eyes (when not facing up)
  if (opts.facing !== 'up' && !flash) {
    const dx = opts.facing === 'left' ? -2.4 : opts.facing === 'right' ? 2.4 : 0;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.6 + dx, -9.5 - bob, 2, 2.5);
    ctx.fillRect(1.6 + dx, -9.5 - bob, 2, 2.5);
  }

  // Profession-Specific Headgear (Hats, Helms, Crowns, Toques, Hoods)
  if (!flash) {
    drawProfessionHeadgear(ctx, opts.professionId, opts.facing, bob);
  }

  // Held Weapon / Tool in Hand
  if (!flash) {
    drawHeldTool(
      ctx,
      opts.professionId,
      opts.equippedWeaponId,
      opts.facing,
      bob,
      opts.swingProgress,
      opts.attackAngle
    );
  }

  ctx.restore();
}

function getEffectiveOutfitColor(
  profId: ProfessionId,
  baseColor: string,
  outfitId?: string
): string {
  if (outfitId === 'guard_uniform') return '#b91c1c';
  if (outfitId === 'demon_disguise') return '#3b0764';
  if (outfitId === 'unbroken_mantle') return '#b45309';
  switch (profId) {
    case 'cook':
      return '#f8fafc';
    case 'alchemist':
      return '#0e7490';
    case 'mage':
      return '#1d4ed8';
    case 'cultivator':
      return '#6b21a8';
    case 'blacksmith':
      return '#44403c';
    case 'lumberjack':
      return '#991b1b';
    case 'farmer':
      return '#3f6212';
    case 'merchant':
      return '#92400e';
    case 'noble':
      return '#581c87';
    case 'soldier':
      return '#7f1d1d';
    case 'hero':
      return '#be123c';
    case 'tailor':
      return '#7e22ce';
    case 'fisher':
      return '#0369a1';
    case 'miner':
      return '#3f3f46';
    case 'rogue':
      return '#1e293b';
    case 'bard':
      return '#be185d';
    default:
      return baseColor;
  }
}

function drawTorsoDetails(ctx: CanvasRenderingContext2D, profId: ProfessionId, bob: number) {
  switch (profId) {
    case 'blacksmith':
      // Heavy brown leather forge apron + buckle
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-6, -2 - bob, 12, 13);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-2, 3 - bob, 4, 2);
      break;
    case 'cook':
      // Crisp white chef apron & red neckerchief
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-5, -3 - bob, 10, 3);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-5.5, 0 - bob, 11, 11);
      break;
    case 'farmer':
      // Denim/brown overalls straps
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-6, -2 - bob, 2.5, 12);
      ctx.fillRect(3.5, -2 - bob, 2.5, 12);
      ctx.fillRect(-6, 4 - bob, 12, 6);
      break;
    case 'hero':
    case 'soldier':
      // Steel breastplate + gold/iron pauldrons
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6, -2 - bob, 12, 9);
      ctx.fillStyle = profId === 'hero' ? '#fbbf24' : '#94a3b8';
      ctx.fillRect(-10, -4 - bob, 4, 5);
      ctx.fillRect(6, -4 - bob, 4, 5);
      break;
    case 'mage':
      // Gold arcane sash & rune emblem
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-1.5, -2 - bob, 3, 12);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(-2, 2 - bob, 4, 4);
      break;
    case 'cultivator':
      // Crossed Daoist lapel & jade belt
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -3 - bob);
      ctx.lineTo(4, 6 - bob);
      ctx.moveTo(6, -3 - bob);
      ctx.lineTo(-4, 6 - bob);
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.fillRect(-7, 5 - bob, 14, 2.5);
      break;
    case 'alchemist':
      // Leather bandolier with glowing cyan & green vials
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -2 - bob);
      ctx.lineTo(7, 8 - bob);
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(-3, 1 - bob, 3, 4);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(2, 4 - bob, 3, 4);
      break;
    case 'noble':
      // White ermine collar + gold chain
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-8, -3 - bob, 16, 3.5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-4, 1 - bob, 8, 2);
      break;
    case 'merchant':
      // Gold coin pouch + green velvet vest
      ctx.fillStyle = '#15803d';
      ctx.fillRect(-6, -2 - bob, 12, 11);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(5, 7 - bob, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'lumberjack':
      // Checkered flannel + suspenders
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(-7, 1 - bob, 14, 2);
      ctx.fillRect(-2, -2 - bob, 2, 12);
      ctx.fillRect(3, -2 - bob, 2, 12);
      break;
    case 'tailor':
      // Measuring tape scarf draped over shoulders
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-7, -3 - bob, 3, 10);
      ctx.fillRect(4, -3 - bob, 3, 10);
      break;
    case 'rogue':
      // Crimson scarf across lower face/collar
      ctx.fillStyle = '#9f1239';
      ctx.fillRect(-7, -4 - bob, 14, 4);
      break;
    case 'bard':
      // Ruffled collar + diagonal lute strap
      ctx.fillStyle = '#fce7f3';
      ctx.fillRect(-6, -3 - bob, 12, 3);
      break;
    default:
      // Belt
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-8, 5 - bob, 16, 2);
  }
}

function drawHair(
  ctx: CanvasRenderingContext2D,
  style: string,
  color: string,
  facing: string,
  bob: number
) {
  ctx.fillStyle = color;
  if (style === 'hood') {
    ctx.beginPath();
    ctx.arc(0, -9.5 - bob, 9.2, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
  } else if (style === 'long') {
    ctx.fillRect(-8.5, -10 - bob, 3, 12);
    ctx.fillRect(5.5, -10 - bob, 3, 12);
    ctx.beginPath();
    ctx.arc(0, -11.5 - bob, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (style === 'ponytail') {
    ctx.beginPath();
    ctx.arc(0, -11.5 - bob, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    if (facing !== 'down') {
      ctx.fillRect(-2, -9 - bob, 4, 10);
    } else {
      ctx.fillRect(6.5, -10 - bob, 3, 9);
    }
  } else {
    ctx.beginPath();
    ctx.arc(0, -11.5 - bob, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

function drawProfessionHeadgear(
  ctx: CanvasRenderingContext2D,
  profId: ProfessionId,
  _facing: string,
  bob: number
) {
  switch (profId) {
    case 'mage':
      // Tall pointed Wizard Hat
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.ellipse(0, -15 - bob, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7, -15 - bob);
      ctx.lineTo(2, -31 - bob);
      ctx.lineTo(7, -15 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-6, -17 - bob, 12, 2);
      break;
    case 'farmer':
      // Wide golden Straw Hat
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.ellipse(0, -15 - bob, 13.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(-7, -20 - bob, 14, 5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-7, -16 - bob, 14, 1.5);
      break;
    case 'cook':
      // Tall puffy Chef Toque
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -21 - bob, 12, 7);
      ctx.beginPath();
      ctx.arc(-3, -22 - bob, 4.5, 0, Math.PI * 2);
      ctx.arc(3, -22 - bob, 4.5, 0, Math.PI * 2);
      ctx.arc(0, -24 - bob, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'miner':
      // Iron Helmet with bright brass Headlamp
      ctx.fillStyle = '#52525b';
      ctx.beginPath();
      ctx.arc(0, -12 - bob, 9.2, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, -15.5 - bob, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'hero':
      // Winged/Plumed Valor Helm
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, -12 - bob, 9, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.ellipse(0, -21 - bob, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'soldier':
      // Steel Nasal Cap
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(0, -12 - bob, 9.2, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-1.2, -13 - bob, 2.4, 6);
      break;
    case 'noble':
      // Golden Crown
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-6, -19 - bob, 12, 3.5);
      ctx.fillRect(-6, -22 - bob, 2.5, 3);
      ctx.fillRect(-1.2, -23 - bob, 2.5, 4);
      ctx.fillRect(3.5, -22 - bob, 2.5, 3);
      break;
    case 'bard':
      // Jaunty Feathered Cap
      ctx.fillStyle = '#be185d';
      ctx.beginPath();
      ctx.ellipse(0, -16 - bob, 9.5, 4, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -17 - bob);
      ctx.quadraticCurveTo(11, -24 - bob, 13, -21 - bob);
      ctx.stroke();
      break;
    case 'rogue':
      // Shadow Cowl
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, -11.5 - bob, 9.8, Math.PI * 0.88, Math.PI * 2.12);
      ctx.fill();
      break;
    case 'fisher':
      // Angler Brim Hat
      ctx.fillStyle = '#075985';
      ctx.beginPath();
      ctx.ellipse(0, -15 - bob, 11.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-6, -19 - bob, 12, 4);
      break;
    case 'cultivator':
      // Daoist Topknot + Jade Pin
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(0, -19 - bob, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -19 - bob);
      ctx.lineTo(6, -19 - bob);
      ctx.stroke();
      break;
    case 'blacksmith':
      // Forge Bandana
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(-8.5, -16 - bob, 17, 3.5);
      break;
    case 'tailor':
      // Artisan Beret
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.ellipse(-1, -17 - bob, 9, 4, -0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'alchemist':
      // Brass Goggles pushed up on forehead
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-8.5, -16 - bob, 17, 2.5);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-3.5, -15 - bob, 2.8, 0, Math.PI * 2);
      ctx.arc(3.5, -15 - bob, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
}

function drawHeldTool(
  ctx: CanvasRenderingContext2D,
  profId: ProfessionId,
  weaponId: string | undefined,
  facing: string,
  bob: number,
  swingProgress?: number,
  attackAngle?: number
) {
  const side = facing === 'left' ? -11 : 11;
  ctx.save();
  if (swingProgress && swingProgress > 0 && attackAngle !== undefined) {
    ctx.rotate(attackAngle + (0.5 - swingProgress) * 1.4);
    ctx.translate(14, 0);
  } else {
    ctx.translate(side, 2 - bob);
  }

  // Determine visual prop by equipped weapon or profession
  if (weaponId === 'ultima_esperanza' || weaponId === 'demon_slayer' || profId === 'hero') {
    const isLeg = weaponId === 'ultima_esperanza';
    ctx.strokeStyle = isLeg ? '#fda4af' : '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -16);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-4, 2, 8, 2.5);
  } else if (profId === 'blacksmith') {
    // Forge Hammer
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(0, -9);
    ctx.stroke();
    ctx.fillStyle = '#a1a1aa';
    ctx.fillRect(-5, -13, 10, 5);
  } else if (profId === 'mage') {
    // Glowing Orb Staff
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.arc(0, -16, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (profId === 'soldier') {
    // Long Garrison Pike
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.lineTo(0, -19);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-3, -18);
    ctx.lineTo(0, -24);
    ctx.lineTo(3, -18);
    ctx.closePath();
    ctx.fill();
  } else if (profId === 'lumberjack') {
    // Broad Felling Axe
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -11);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(7, -14);
    ctx.lineTo(7, -6);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
  } else if (profId === 'miner') {
    // Pickaxe
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.quadraticCurveTo(0, -13, 6, -8);
    ctx.stroke();
  } else if (profId === 'farmer') {
    // Hoe
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -11);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-5, -12, 6, 3);
  } else if (profId === 'fisher') {
    // Fishing Rod
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(5, -16);
    ctx.stroke();
  } else if (profId === 'rogue') {
    // Twin Dagger
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-1, 2);
    ctx.lineTo(2, -9);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();
  } else if (profId === 'cook') {
    // Skillet
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -5);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -9, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (profId === 'alchemist') {
    // Glowing Flask
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, -2, 3.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (profId === 'merchant' || profId === 'noble') {
    // Golden Scroll / Scales
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-2, -6, 5, 8);
  }

  ctx.restore();
}

export function drawDetailedNPC(
  ctx: CanvasRenderingContext2D,
  npcId: string,
  cx: number,
  cy: number,
  facing: 'down' | 'up' | 'left' | 'right',
  walkFrame: number,
  timeSec: number
) {
  const npcToProf: Record<string, { prof: ProfessionId; hair: string; skin: string; style: 'short' | 'long' }> = {
    bob: { prof: 'blacksmith', hair: '#78716c', skin: '#f1c27d', style: 'short' },
    maria: { prof: 'farmer', hair: '#92400e', skin: '#f8d9c0', style: 'long' },
    elara: { prof: 'tailor', hair: '#1e1b4b', skin: '#f8d9c0', style: 'long' },
    kael: { prof: 'soldier', hair: '#334155', skin: '#c68642', style: 'short' },
    orin: { prof: 'mage', hair: '#e2e8f0', skin: '#f1c27d', style: 'long' },
    lyra: { prof: 'cook', hair: '#f59e0b', skin: '#f8d9c0', style: 'long' },
    cedric: { prof: 'merchant', hair: '#451a03', skin: '#f1c27d', style: 'short' },
    vance: { prof: 'noble', hair: '#cbd5e1', skin: '#f1c27d', style: 'short' },
  };
  const cfg = npcToProf[npcId] || { prof: 'farmer' as ProfessionId, hair: '#451a03', skin: '#f1c27d', style: 'short' as const };
  drawProfessionCharacter(ctx, cx, cy, {
    professionId: cfg.prof,
    cloakColor: '#475569',
    hairColor: cfg.hair,
    skinColor: cfg.skin,
    hairStyle: cfg.style,
    facing,
    walkFrame,
    timeSec,
  });
}

export function drawDetailedEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyEntity,
  cx: number,
  cy: number,
  timeSec: number
) {
  const isBoss = enemy.kind === 'demon_king';
  const r = isBoss ? 21 : enemy.kind === 'demon_vanguard' || enemy.kind === 'abyss_golem' ? 15 : 12;
  const hover = Math.sin(timeSec * 5 + enemy.x) * 2;
  const flash = enemy.hitFlash > 0;

  ctx.save();
  ctx.translate(cx, cy);

  // Windup Attack Telegraph!
  if (enemy.state === 'windup') {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = 'bold 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fda4af';
    ctx.fillText('!', 0, -r - 14);
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, r + 2, r * 0.9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bat Wings for Imps & Demon King
  if (enemy.kind === 'imp' || enemy.kind === 'demon_king' || enemy.kind === 'demon_vanguard') {
    const flap = Math.sin(timeSec * 9) * 3;
    ctx.fillStyle = flash ? '#fff' : '#4c0519';
    ctx.beginPath();
    ctx.moveTo(-4, -2 + hover);
    ctx.lineTo(-r - 10, -10 + flap + hover);
    ctx.lineTo(-r - 4, 5 + hover);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(4, -2 + hover);
    ctx.lineTo(r + 10, -10 + flap + hover);
    ctx.lineTo(r + 4, 5 + hover);
    ctx.closePath();
    ctx.fill();
  }

  // Body
  ctx.fillStyle = flash ? '#ffffff' : enemy.color;
  if (enemy.kind === 'abyss_golem') {
    ctx.fillRect(-r, -r + hover, r * 2, r * 2);
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.strokeRect(-r + 3, -r + 3 + hover, r * 2 - 6, r * 2 - 6);
  } else {
    ctx.beginPath();
    ctx.arc(0, hover, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horns / Crown
  if (enemy.kind !== 'corrupted_ent') {
    ctx.fillStyle = flash ? '#fff' : isBoss ? '#fbbf24' : '#fef2f2';
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.5 + hover);
    ctx.lineTo(-r * 0.95, -r * 1.3 + hover);
    ctx.lineTo(-r * 0.15, -r * 0.7 + hover);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(r * 0.55, -r * 0.5 + hover);
    ctx.lineTo(r * 0.95, -r * 1.3 + hover);
    ctx.lineTo(r * 0.15, -r * 0.7 + hover);
    ctx.fill();
  }

  // Glowing Eyes
  ctx.fillStyle = isBoss ? '#fde047' : '#fef08a';
  ctx.fillRect(-5, -3 + hover, 3.5, 3.5);
  ctx.fillRect(1.5, -3 + hover, 3.5, 3.5);

  // HP Bar
  if (enemy.hp < enemy.maxHp || isBoss) {
    const pct = Math.max(0, enemy.hp / enemy.maxHp);
    const bw = isBoss ? 48 : 30;
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(-bw / 2, -r - 12, bw, 5);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-bw / 2, -r - 12, bw * pct, 5);
  }

  ctx.restore();
}
