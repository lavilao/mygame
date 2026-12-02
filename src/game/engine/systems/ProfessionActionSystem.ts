import { soundEngine } from '../../audio/soundEngine';
import { getItem } from '../../data/itemsAndRecipes';
import { getNPCDef } from '../../data/npcs';
import { getProfessionById } from '../../data/professions';
import { getRuneResonanceById } from '../../data/runes';
import { getKnownSpellIds } from '../../systems/runeExperimentation';
import {
  AmbientObject,
  CropPlot,
  DestructibleNode,
  EnemyEntity,
  RuneResonance,
} from '../../types';
import { TILE_SIZE } from '../worldRenderer';
import { restAtMineCamp, useMineLift } from './DungeonSystem';
import { EngineContext } from './EngineContext';

export function strikeDestructible(ctx: EngineContext, node: DestructibleNode) {
  if (!ctx.consumeActionEffort(2, 1.5, 'gather')) {
    return;
  }

  const phase = (ctx.elapsedSec * 1.4) % 1;
  const sweet = Math.abs(phase - node.sweetSpotAngle) < 0.24;
  const isWood = node.kind.startsWith('tree');
  const isOre = node.kind.startsWith('ore');

  const comboBonuses = ctx.getComboBonuses();
  const fatigueMult = ctx.player.fatigue >= 70 ? 0.8 : 1.0;
  let power = Math.round(
    (12 +
      ctx.legacyBonuses.bonusGatherPower +
      (isWood && ctx.player.professionId === 'lumberjack' ? 10 : 0) +
      (isOre && ctx.player.professionId === 'miner' ? 10 : 0)) *
      comboBonuses.dmgMult *
      fatigueMult
  );
  if (sweet) {
    power = Math.floor(power * 1.8);
    ctx.registerComboHit(1);
  }

  node.hp -= power;
  node.hitFlash = 0.14;
  ctx.shakeMag = sweet ? 5 : 2.5;
  ctx.hitstopTimer = sweet ? 0.035 : 0;

  if (isWood) soundEngine.playChop();
  else if (isOre) soundEngine.playMine();
  else soundEngine.playHit(false);

  const cx = node.x * TILE_SIZE + 21;
  const cy = node.y * TILE_SIZE + 21;
  ctx.spawnParticles(cx, cy, isWood ? '#4ade80' : isOre ? '#94a3b8' : '#60a5fa', sweet ? 10 : 6);
  ctx.spawnFloatingText(cx, cy - 10, sweet ? `SWEET -${power}!` : `-${power}`, sweet ? '#fde047' : '#e2e8f0');

  if (node.hp <= 0) {
    node.respawnDay =
      node.kind === 'tree_ancient' || node.kind === 'ore_abyssal'
        ? ctx.world.day + 6
        : ctx.world.day + 2;
    ctx.rewardDestructibleDrops(node, sweet);
  }
  ctx.emitHud();
}

export function rewardDestructibleDrops(
  ctx: EngineContext,
  node: DestructibleNode,
  sweet: boolean
) {
  const bonus = sweet ? 1 : 0;
  if (node.kind === 'tree_young' || node.kind === 'tree_mature') {
    ctx.world.treesFelledThisRun = (ctx.world.treesFelledThisRun ?? 0) + 1;
    ctx.addItem('wood_common', 2 + bonus);
    ctx.grantSkillXp('woodcutting', 13);
    ctx.pushToast(`Felled tree (+${2 + bonus} Oak Timber)`, 'good');
  } else if (node.kind === 'tree_ancient') {
    ctx.world.treesFelledThisRun = (ctx.world.treesFelledThisRun ?? 0) + 1;
    ctx.addItem('spirit_wood', 1 + bonus);
    ctx.addItem('wood_common', 2);
    ctx.grantSkillXp('woodcutting', 26);
    ctx.pushToast(`Harvested Ancient Spirit Wood!`, 'good');
    if (
      ctx.world.phase >= 2 &&
      !ctx.world.forestPactMadeThisRun &&
      !ctx.legacy.forestPactMade &&
      Math.random() < 0.45
    ) {
      ctx.spawnEnemyNear('corrupted_ent', node.zone, node.x, node.y);
      ctx.pushToast('The Old Forest stirs angrily at the felling!', 'danger');
    }
  } else if (node.kind === 'ore_iron') {
    ctx.world.oresMinedThisRun = (ctx.world.oresMinedThisRun ?? 0) + 1;
    ctx.addItem('iron_ore', 2 + bonus);
    ctx.grantSkillXp('mining', 14);
    ctx.pushToast(`Mined +${2 + bonus} Iron Ore`, 'good');
  } else if (node.kind === 'ore_coal') {
    ctx.world.oresMinedThisRun = (ctx.world.oresMinedThisRun ?? 0) + 1;
    ctx.addItem('coal', 2 + bonus);
    ctx.grantSkillXp('mining', 12);
    ctx.pushToast(`Mined +${2 + bonus} Black Coal`, 'good');
  } else if (node.kind === 'ore_abyssal') {
    ctx.world.oresMinedThisRun = (ctx.world.oresMinedThisRun ?? 0) + 1;
    ctx.addItem('abyssal_ore', 1 + bonus);
    ctx.grantSkillXp('mining', 28);
    ctx.pushToast(`Extracted whispering Abyssal Ore!`, 'good');
  } else if (node.kind === 'herb_wild') {
    ctx.addItem('wild_herb', 2 + bonus);
    ctx.grantSkillXp('alchemy', 11);
    ctx.pushToast(`Foraged +${2 + bonus} Moonleaf Herb`, 'good');
  } else if (node.kind === 'crystal_mana') {
    const eventBonus = ctx.getCurrentTownEvent().type === 'arcane_night' ? 1 : 0;
    ctx.addItem('mana_crystal', 1 + bonus + eventBonus);
    ctx.grantSkillXp('arcana', 15 + eventBonus * 8);
    ctx.pushToast(
      eventBonus > 0
        ? `Ley Convergence! Harvested +${1 + bonus + eventBonus} Mana Shard`
        : `Harvested +${1 + bonus} Mana Shard`,
      'good'
    );
  } else if (node.kind === 'crate') {
    const goldFound = 10 + Math.floor(Math.random() * 14);
    ctx.player.gold += goldFound;
    ctx.addItem('linen_cloth', 1);
    ctx.grantSkillXp('stealth', 12);
    soundEngine.playCoin();
    ctx.pushToast(`Looted crate (+${goldFound}g, +1 Woven Linen)`, 'good');
  } else if (node.kind === 'barricade') {
    ctx.addItem('wood_common', 2);
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 3);
    ctx.pushToast('Cleared frontier barricade (+3 Army Supplies)', 'good');
  }
}

export function interactCropPlot(ctx: EngineContext, plot: CropPlot) {
  if (!plot.cropType) {
    if (!ctx.consumeActionEffort(5, 4, 'plant')) return;
    const cropCycle: Array<'wheat' | 'carrot' | 'potato' | 'demon_root'> =
      ctx.world.phase >= 3 ? ['wheat', 'carrot', 'potato', 'demon_root'] : ['wheat', 'carrot', 'potato'];
    const plotIdx = Math.max(0, ctx.crops.indexOf(plot));
    const chosen = cropCycle[(plotIdx + ctx.world.day) % cropCycle.length] || 'wheat';
    const daysReq = chosen === 'carrot' ? 3 : chosen === 'wheat' ? 4 : chosen === 'potato' ? 5 : 6;
    plot.cropType = chosen;
    plot.stage = 0;
    plot.daysGrown = 0;
    plot.daysRequired = daysReq;
    plot.wateredToday = true;
    soundEngine.playSplash();
    ctx.grantSkillXp('farming', 8);
    ctx.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, `Planted ${getItem(chosen).name}`, '#86efac');
  } else if (plot.stage >= 3) {
    if (!ctx.consumeActionEffort(2, 2, 'harvest')) return;
    const qty = ctx.player.professionId === 'farmer' ? 3 : 2;
    ctx.addItem(plot.cropType, qty);
    ctx.world.cropsHarvestedThisRun = (ctx.world.cropsHarvestedThisRun ?? 0) + 1;
    if (plot.cropType === 'demon_root') {
      ctx.world.harvestedDemonRootThisRun = true;
    }
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 4);
    ctx.grantSkillXp('farming', 16);
    soundEngine.playCoin();
    ctx.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, `+${qty} ${getItem(plot.cropType).name}`, '#fde047');
    plot.cropType = null;
    plot.stage = 0;
    plot.daysGrown = 0;
    plot.wateredToday = false;
    ctx.syncActGoals();
  } else if (!plot.wateredToday) {
    if (!ctx.consumeActionEffort(3, 2, 'water crops')) return;
    plot.wateredToday = true;
    soundEngine.playSplash();
    ctx.grantSkillXp('farming', 6);
    ctx.spawnFloatingText(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE, 'Watered!', '#38bdf8');
  } else {
    ctx.pushToast(`${getItem(plot.cropType).name} watered today (${plot.daysGrown}/${plot.daysRequired}d).`, 'info');
  }
  ctx.emitHud();
}

export function triggerStation(ctx: EngineContext, kind: string, id: string) {
  soundEngine.playUiClick();
  switch (kind) {
    case 'anvil':
    case 'furnace':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('SMITHY_FORGE');
      break;
    case 'fishing_pier':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('FISHING');
      break;
    case 'rune_altar':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('MAGE_GRIMOIRE');
      break;
    case 'alchemy_bench':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('ALCHEMY_LAB');
      break;
    case 'hearth':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('COOKING_HEARTH');
      break;
    case 'tailor_loom':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('TAILOR_LOOM');
      break;
    case 'bard_stage':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('BARD_CHRONICLE');
      break;
    case 'noble_desk':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('NOBLE_DECREE');
      break;
    case 'market_ledger':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('MERCHANT_LEDGER');
      break;
    case 'meditation_shrine':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('CULTIVATOR_SHRINE');
      break;
    case 'army_banner':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('ARMY_SUPPLY');
      break;
    case 'notice_board':
      ctx.setPaused(true);
      ctx.callbacks.onOpenPanel('TASK_BOARD');
      break;
    case 'training_yard': {
      if (!ctx.consumeActionEffort(6, 5, 'run squad drills')) break;
      const isSoldier = ctx.player.professionId === 'soldier';
      ctx.grantSkillXp('combat', isSoldier ? 28 : 12);
      if (isSoldier && ctx.world.soldierSquad) {
        ctx.world.soldierSquad.readiness = Math.min(100, ctx.world.soldierSquad.readiness + 12);
      }
      ctx.pushToast(
        isSoldier
          ? 'Garrison Drill · +28 Combat XP, +12 Squad Readiness.'
          : 'Weapons Practice · +12 Combat XP.',
        'good'
      );
      ctx.saveActiveRun();
      ctx.emitHud();
      break;
    }
    case 'bed':
      ctx.sleepUntilMorning();
      break;
    case 'well': {
      const nowStamp = ctx.world.day * 24 + ctx.world.hour;
      const lastStamp = ctx.world.lastWellHourStamp ?? -99;
      if (nowStamp - lastStamp < 6) {
        const waitHrs = 6 - (nowStamp - lastStamp);
        ctx.pushToast(`The well spring is recharging (${waitHrs}h remaining).`, 'info');
        break;
      }
      ctx.world.lastWellHourStamp = nowStamp;
      ctx.advanceMinutes(15);
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 22);
      ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 10);
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 12);
      ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 15);
      soundEngine.playSplash();
      ctx.pushToast('Drank cool spring water (+22 STA, -10% Fatigue, +12 HP, +15 Focus).', 'good');
      ctx.emitHud();
      break;
    }
    case 'shipping_bin':
      ctx.deliverFarmAndForgeGoods();
      break;
    case 'bar_counter':
      if (ctx.player.gold >= 10) {
        ctx.player.gold -= 10;
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 55);
        ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 40);
        ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 25);
        ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 25);
        ctx.player.trauma = Math.max(0, ctx.player.trauma - 12);
        soundEngine.playCoin();
        ctx.pushToast('Bought hot tavern meal (-10g, +55 STA, -40% Fatigue, +Focus).', 'good');
      } else {
        ctx.pushToast('Lyra smiles: "10 gold for a full mug and hot bowl."', 'info');
      }
      ctx.emitHud();
      break;
    case 'demon_gate':
      ctx.confrontDemonGate();
      break;
    case 'abyss_seal':
      ctx.interactAbyssSeal(id);
      break;
    case 'forest_shrine':
      ctx.interactForestShrine();
      break;
    case 'dungeon_camp':
      restAtMineCamp(ctx);
      break;
    case 'dungeon_lift':
      useMineLift(ctx);
      break;
  }
}

export function deliverFarmAndForgeGoods(ctx: EngineContext): { delivered: number; earned: number } {
  let delivered = 0;
  let earned = 0;
  const shippable = [
    'wheat',
    'carrot',
    'potato',
    'demon_root',
    'river_fish',
    'hearth_stew',
    'war_feast',
    'wood_common',
    'spirit_wood',
    'iron_ore',
    'abyssal_ore',
    'steel_blade',
    'demon_slayer',
    'guard_uniform',
    'herbal_tonic',
    'plague_panacea',
  ];
  const { sellMult } = ctx.getEffectiveMarketMultiplier();
  for (const id of shippable) {
    const qty = ctx.getItemCount(id);
    if (qty <= 0) continue;
    ctx.removeItem(id, qty);
    const item = getItem(id);
    const val = Math.max(1, Math.round(item.basePrice * qty * sellMult));
    earned += val;
    delivered += qty;

    if (item.category === 'crop') {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + qty * 3);
    } else if (id === 'river_fish') {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + qty * 4);
    } else if (id === 'hearth_stew') {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + qty * 5);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 2);
    } else if (id === 'war_feast') {
      ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + qty * 8);
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 6);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 4);
    } else if (id === 'wood_common') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty);
    } else if (id === 'spirit_wood') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 5);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 2);
    } else if (id === 'iron_ore') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 2);
    } else if (id === 'abyssal_ore') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 6);
    } else if (id === 'steel_blade') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 10);
    } else if (id === 'demon_slayer') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 16);
    } else if (id === 'guard_uniform') {
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + qty * 7);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 3);
    } else if (id === 'herbal_tonic') {
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 4);
    } else if (id === 'plague_panacea') {
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + qty * 8);
    }
  }
  if (delivered > 0) {
    ctx.player.gold += earned;
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + delivered;
    soundEngine.playCoin();
    ctx.pushToast(`Shipped ${delivered} goods (+${earned}g, boosted town reserves!).`, 'good');
    ctx.syncActGoals();
  } else {
    ctx.pushToast('Carry crops, fish, stews, timber, ore, or forged gear to ship to town.', 'info');
  }
  ctx.emitHud();
  return { delivered, earned };
}

export function contributeArmySupply(
  ctx: EngineContext,
  kind:
    | 'gold'
    | 'gold_army'
    | 'gold_food'
    | 'gold_morale'
    | 'food'
    | 'wheat'
    | 'fish'
    | 'stew'
    | 'steel'
    | 'uniform'
    | 'timber'
    | 'tonic'
): { ok: boolean; message: string } {
  if (kind === 'gold' || kind === 'gold_army') {
    if (ctx.player.gold < 40) return { ok: false, message: 'Need 40 gold to equip patrols.' };
    ctx.player.gold -= 40;
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 8);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 1.5).toFixed(1)));
    soundEngine.playCoin();
    ctx.emitHud();
    return { ok: true, message: 'Funded garrison munitions (+8% Army Supplies, -1.5% Threat).' };
  }
  if (kind === 'gold_food') {
    if (ctx.player.gold < 35) return { ok: false, message: 'Need 35 gold to purchase granary rations.' };
    ctx.player.gold -= 35;
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 10);
    soundEngine.playCoin();
    ctx.emitHud();
    return { ok: true, message: 'Bought caravan grain & rations (-35g, +10% Food Reserves).' };
  }
  if (kind === 'gold_morale') {
    if (ctx.player.gold < 35) return { ok: false, message: 'Need 35 gold to sponsor civic relief.' };
    ctx.player.gold -= 35;
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 8);
    soundEngine.playCoin();
    ctx.emitHud();
    return { ok: true, message: 'Sponsored town relief & infirmary stipends (-35g, +8% Morale).' };
  }
  if (kind === 'food' || kind === 'wheat') {
    if (!ctx.removeItem('wheat', 2)) return { ok: false, message: 'Need Golden Wheat x2.' };
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 8);
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playSplash();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Delivered Golden Wheat x2 to granaries (+8% Food).' };
  }
  if (kind === 'fish') {
    if (!ctx.removeItem('river_fish', 2)) return { ok: false, message: 'Need Silver Perch x2.' };
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 9);
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playSplash();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Delivered Silver Perch x2 to barracks (+9% Food).' };
  }
  if (kind === 'stew') {
    if (!ctx.removeItem('hearth_stew', 1)) return { ok: false, message: 'Need Hearthside Stew x1.' };
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 8);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 3);
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playSplash();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Served Hearthside Stew on the wall (+8% Food, +3% Morale).' };
  }
  if (kind === 'steel') {
    if (!ctx.removeItem('steel_blade', 1)) return { ok: false, message: 'Need Tempered Steel Blade x1.' };
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 15);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 2).toFixed(1)));
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playAnvil(true);
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Armed garrison with Tempered Steel (+15% Army, -2% Threat).' };
  }
  if (kind === 'uniform') {
    if (!ctx.removeItem('guard_uniform', 1)) return { ok: false, message: 'Need Militia Brigandine x1.' };
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 12);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 2).toFixed(1)));
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playUiClick();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Outfitted squad in Militia Brigandine (+12% Army, +4% Morale).' };
  }
  if (kind === 'timber') {
    if (!ctx.removeItem('wood_common', 4)) return { ok: false, message: 'Need Oak Timber x4.' };
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 8);
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playChop();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Reinforced eastern palisades (+8% Army Supplies).' };
  }
  if (kind === 'tonic') {
    if (!ctx.removeItem('herbal_tonic', 1)) return { ok: false, message: 'Need Moonleaf Tonic x1.' };
    const sickNpc = ctx.npcs.find((n) => n.status === 'sick');
    if (sickNpc) {
      sickNpc.status = 'alive';
      ctx.world.patientsHealed += 1;
      ctx.world.plagueActiveCount = ctx.npcs.filter((n) => n.status === 'sick').length;
    }
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 6);
    ctx.world.goodsShippedThisRun = (ctx.world.goodsShippedThisRun ?? 0) + 1;
    soundEngine.playSplash();
    ctx.syncActGoals();
    ctx.emitHud();
    return {
      ok: true,
      message: sickNpc
        ? `Sent Moonleaf Tonic to infirmary: cured ${getNPCDef(sickNpc.id).name} (+6% Morale)!`
        : 'Donated Moonleaf Tonic to infirmary stores (+6% Morale).',
    };
  }
  return { ok: false, message: 'Unsupported supply action.' };
}

export function burnCharcoal(ctx: EngineContext): { ok: boolean; message: string } {
  if (ctx.getItemCount('wood_common') < 2) {
    return { ok: false, message: 'Need Oak Timber x2.' };
  }
  if (!ctx.consumeActionEffort(4, 3, 'burn charcoal')) {
    return { ok: false, message: 'Too tired to tend the kiln.' };
  }
  ctx.removeItem('wood_common', 2);
  ctx.addItem('coal', 2);
  ctx.grantSkillXp('smithing', 10);
  ctx.advanceMinutes(45);
  soundEngine.playAnvil(false);
  ctx.emitHud();
  return { ok: true, message: 'Kiln burned Oak Timber x2 into Black Coal x2!' };
}

export function smeltGarrisonFittings(ctx: EngineContext): { ok: boolean; message: string } {
  if (ctx.getItemCount('iron_ore') < 1 || ctx.getItemCount('coal') < 1) {
    return { ok: false, message: 'Need Iron Ore x1 and Black Coal x1.' };
  }
  if (!ctx.consumeActionEffort(4, 3, 'smelt iron stock')) {
    return { ok: false, message: 'Too tired to work the furnace.' };
  }
  ctx.removeItem('iron_ore', 1);
  ctx.removeItem('coal', 1);
  ctx.player.gold += 24;
  ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 3);
  if (!ctx.world.forgedItemsThisRun) ctx.world.forgedItemsThisRun = [];
  ctx.world.forgedItemsThisRun.push('garrison_fittings');
  ctx.grantSkillXp('smithing', 14);
  ctx.advanceMinutes(45);
  soundEngine.playCoin();
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, message: 'Cast garrison fittings (+24g, +3 Army Supplies).' };
}

export function startForgeRecipe(
  ctx: EngineContext,
  recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza'
): boolean {
  const reqs: Record<typeof recipe, Record<string, number>> = {
    steel_blade: { iron_ore: 2, coal: 2 },
    demon_slayer: { iron_ore: 2, coal: 2, demon_ichor: 1 },
    ultima_esperanza: { abyssal_ore: 2, spirit_wood: 1, coal: 2 },
  };
  const req = reqs[recipe];
  if (!Object.entries(req).every(([id, q]) => ctx.getItemCount(id) >= q)) return false;
  if (!ctx.consumeActionEffort(12, 8, 'forge')) return false;
  Object.entries(req).forEach(([id, q]) => ctx.removeItem(id, q));
  soundEngine.playAnvil(false);
  ctx.emitHud();
  return true;
}

export function completeForgeRecipe(
  ctx: EngineContext,
  recipe: 'steel_blade' | 'demon_slayer' | 'ultima_esperanza',
  avgQuality: number
): { outId: string; message: string } {
  const avg = Math.max(0, Math.min(100, Math.round(avgQuality)));
  ctx.world.forgeOverdriveActive = false;
  const outId = avg < 30 ? 'broken_sword' : recipe;
  ctx.addItem(outId, 1);
  ctx.equipItem(outId);
  if (outId !== 'broken_sword') {
    if (!ctx.world.forgedItemsThisRun) ctx.world.forgedItemsThisRun = [];
    ctx.world.forgedItemsThisRun.push(outId);
  }
  ctx.grantSkillXp('smithing', 24 + Math.round(avg * 0.25));
  if (outId === 'demon_slayer' || outId === 'ultima_esperanza') {
    ctx.legacy.forgedWeaponId = outId;
    ctx.legacy.forgedWeaponQuality = Math.max(ctx.legacy.forgedWeaponQuality || 0, avg);
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 8);
  }
  ctx.advanceHours(3, false);
  ctx.syncActGoals();
  ctx.emitHud();
  return { outId, message: `Forged ${getItem(outId).name} (${avg}% Temper Quality)!` };
}

export function castFishingLine(ctx: EngineContext): boolean {
  return ctx.consumeActionEffort(4, 3, 'cast line');
}

export function resolveFishingCatch(
  ctx: EngineContext,
  goodCatch: boolean
): { caughtId: string | null; rare: boolean; message: string } {
  if (!goodCatch) {
    soundEngine.playSplash();
    return { caughtId: null, rare: false, message: 'The line slipped! Cast again.' };
  }
  const rareChance = ctx.player.professionId === 'fisher' ? 0.32 : 0.22;
  const rare = ctx.world.phase >= 2 && Math.random() < rareChance;
  const item = rare ? 'sleepless_fish' : 'river_fish';
  ctx.addItem(item, 1);
  ctx.world.fishCaughtThisRun = (ctx.world.fishCaughtThisRun ?? 0) + 1;
  ctx.grantSkillXp('fishing', rare ? 36 : 14);
  ctx.advanceHours(1, false);
  soundEngine.playCoin();
  if (rare) {
    ctx.world.fishRelicFoundThisRun = true;
    ctx.legacy.fishRelicFound = true;
  }
  ctx.syncActGoals();
  ctx.emitHud();
  return { caughtId: item, rare, message: `Caught ${getItem(item).name}!` };
}

export function brewAlchemyRecipe(
  ctx: EngineContext,
  outId: 'herbal_tonic' | 'plague_panacea' | 'ashen_tonic' | 'leviathan_elixir'
): { ok: boolean; message: string } {
  if (outId === 'herbal_tonic') {
    if (ctx.getItemCount('wild_herb') < 2) return { ok: false, message: 'Need Moonleaf Herb x2.' };
    if (!ctx.consumeActionEffort(8, 5, 'brew tonic')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('wild_herb', 2);
    ctx.addItem('herbal_tonic', 1);
    if (!ctx.world.potionsBrewedThisRun) ctx.world.potionsBrewedThisRun = [];
    ctx.world.potionsBrewedThisRun.push('herbal_tonic');
    ctx.grantSkillXp('alchemy', 16);
    soundEngine.playSplash();
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Brewed Moonleaf Tonic.' };
  }
  if (outId === 'ashen_tonic') {
    if (ctx.getItemCount('demon_root') < 1 || ctx.getItemCount('wild_herb') < 1) {
      return { ok: false, message: 'Need Ashen Demon-Root x1 and Moonleaf x1.' };
    }
    if (!ctx.consumeActionEffort(8, 5, 'distill antitoxin')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('demon_root', 1);
    ctx.removeItem('wild_herb', 1);
    ctx.addItem('herbal_tonic', 2);
    if (!ctx.world.potionsBrewedThisRun) ctx.world.potionsBrewedThisRun = [];
    ctx.world.potionsBrewedThisRun.push('ashen_tonic');
    ctx.grantSkillXp('alchemy', 24);
    soundEngine.playSplash();
    ctx.pushToast('Distilled Moonleaf Tonic x2 from Ashen Demon-Root!', 'good');
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Distilled Moonleaf Tonic x2!' };
  }
  if (outId === 'plague_panacea') {
    if (ctx.getItemCount('wild_herb') < 2 || ctx.getItemCount('demon_ichor') < 1) {
      return { ok: false, message: 'Need Moonleaf Herb x2 and Demon Essence x1.' };
    }
    if (!ctx.consumeActionEffort(8, 6, 'distill panacea')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('wild_herb', 2);
    ctx.removeItem('demon_ichor', 1);
    ctx.addItem('plague_panacea', 1);
    if (!ctx.world.potionsBrewedThisRun) ctx.world.potionsBrewedThisRun = [];
    ctx.world.potionsBrewedThisRun.push('plague_panacea');
    ctx.world.plagueCuredThisRun = true;
    ctx.legacy.plagueCured = true;
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 8);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 3).toFixed(1)));
    ctx.grantSkillXp('alchemy', 38);
    soundEngine.playLevelUp();
    ctx.pushToast('Distilled Sanctified Panacea (+8 Morale, -3% Threat)!', 'good');
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Distilled Sanctified Panacea!' };
  }
  if (outId === 'leviathan_elixir') {
    if (ctx.getItemCount('sleepless_fish') < 1) {
      return { ok: false, message: 'Need Sleepless Leviathan-Fry x1.' };
    }
    if (!ctx.consumeActionEffort(8, 6, 'refine abyssal elixir')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('sleepless_fish', 1);
    ctx.addItem('plague_panacea', 2);
    if (!ctx.world.potionsBrewedThisRun) ctx.world.potionsBrewedThisRun = [];
    ctx.world.potionsBrewedThisRun.push('plague_panacea');
    ctx.player.maxHp += 12;
    ctx.player.hp = ctx.player.maxHp;
    ctx.player.trauma = 0;
    ctx.grantSkillXp('alchemy', 48);
    soundEngine.playLevelUp();
    ctx.pushToast('Abyssal Catalyst refined! (+12 Max HP, Trauma cleared, Panacea x2)', 'good');
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Abyssal Catalyst refined!' };
  }
  return { ok: false, message: 'Unknown formula.' };
}

export function cookHearthRecipe(
  ctx: EngineContext,
  id: 'hearth_stew' | 'root_stew' | 'war_feast' | 'demon_delicacy'
): { ok: boolean; message: string } {
  if (id === 'hearth_stew') {
    const hasGrain = ctx.getItemCount('wheat') >= 1 || ctx.getItemCount('carrot') >= 1;
    if (!hasGrain || ctx.getItemCount('wild_herb') < 1) {
      return { ok: false, message: 'Need Wheat or Carrot x1 + Moonleaf x1.' };
    }
    if (!ctx.consumeActionEffort(8, 5, 'cook stew')) return { ok: false, message: 'Exhausted.' };
    if (ctx.getItemCount('wheat') >= 1) ctx.removeItem('wheat', 1);
    else ctx.removeItem('carrot', 1);
    ctx.removeItem('wild_herb', 1);
    ctx.addItem('hearth_stew', 1);
    ctx.recordCookedDish('hearth_stew');
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 3);
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 3);
    ctx.grantSkillXp('cooking', 16);
    soundEngine.playSplash();
    ctx.emitHud();
    return { ok: true, message: 'Cooked Hearthside Stew (+3 Food, +3 Morale).' };
  }
  if (id === 'root_stew') {
    if (ctx.getItemCount('potato') < 1 || ctx.getItemCount('carrot') < 1) {
      return { ok: false, message: 'Need Potato x1 + Carrot x1.' };
    }
    if (!ctx.consumeActionEffort(8, 5, 'cook root stew')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('potato', 1);
    ctx.removeItem('carrot', 1);
    ctx.addItem('hearth_stew', 2);
    ctx.recordCookedDish('hearth_stew');
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 4);
    ctx.grantSkillXp('cooking', 22);
    soundEngine.playSplash();
    ctx.emitHud();
    return { ok: true, message: 'Cooked Root Cellar Pot (Stew x2, +4 Food, +4 Morale).' };
  }
  if (id === 'war_feast') {
    if (ctx.getItemCount('wheat') < 2 || ctx.getItemCount('river_fish') < 1) {
      return { ok: false, message: 'Need Wheat x2 + Silver Perch x1.' };
    }
    if (!ctx.consumeActionEffort(8, 5, 'cook banquet')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('wheat', 2);
    ctx.removeItem('river_fish', 1);
    ctx.addItem('war_feast', 1);
    ctx.recordCookedDish('war_feast');
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 5);
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 6);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
    ctx.grantSkillXp('cooking', 28);
    soundEngine.playLevelUp();
    ctx.emitHud();
    return { ok: true, message: 'Prepared Vanguard War Banquet (+6 Food, +5 Army, +4 Morale).' };
  }
  if (id === 'demon_delicacy') {
    if (ctx.getItemCount('demon_ichor') < 1 || ctx.getItemCount('wild_herb') < 1) {
      return { ok: false, message: 'Need Demon Essence x1 + Moonleaf x1.' };
    }
    if (!ctx.consumeActionEffort(8, 6, 'cook roast')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('demon_ichor', 1);
    ctx.removeItem('wild_herb', 1);
    ctx.addItem('demon_delicacy', 1);
    ctx.recordCookedDish('demon_delicacy');
    ctx.grantSkillXp('cooking', 34);
    soundEngine.playSpell();
    ctx.emitHud();
    return { ok: true, message: 'Cooked Forbidden Ember Roast.' };
  }
  return { ok: false, message: 'Unknown dish.' };
}

export function sewTailorRecipe(
  ctx: EngineContext,
  id: 'guard_uniform' | 'demon_disguise' | 'unbroken_mantle'
): { ok: boolean; message: string } {
  if (id === 'guard_uniform') {
    if (ctx.getItemCount('linen_cloth') < 2 || ctx.getItemCount('iron_ore') < 1) {
      return { ok: false, message: 'Need Woven Linen x2 + Iron Ore x1.' };
    }
    if (!ctx.consumeActionEffort(10, 6, 'sew uniform')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('linen_cloth', 2);
    ctx.removeItem('iron_ore', 1);
    ctx.addItem('guard_uniform', 1);
    ctx.equipItem('guard_uniform');
    if (!ctx.world.outfitsSewnThisRun) ctx.world.outfitsSewnThisRun = [];
    ctx.world.outfitsSewnThisRun.push('guard_uniform');
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 5);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 2);
    ctx.grantSkillXp('tailoring', 18);
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Sewed Militia Brigandine (+5 Army, +2 Morale).' };
  }
  if (id === 'demon_disguise') {
    if (ctx.getItemCount('linen_cloth') < 2 || ctx.getItemCount('demon_ichor') < 1) {
      return { ok: false, message: 'Need Woven Linen x2 + Demon Essence x1.' };
    }
    if (!ctx.consumeActionEffort(10, 6, 'weave cloak')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('linen_cloth', 2);
    ctx.removeItem('demon_ichor', 1);
    ctx.addItem('demon_disguise', 1);
    ctx.equipItem('demon_disguise');
    if (!ctx.world.outfitsSewnThisRun) ctx.world.outfitsSewnThisRun = [];
    ctx.world.outfitsSewnThisRun.push('demon_disguise');
    ctx.grantSkillXp('tailoring', 30);
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Wove Ashen Veil Cloak.' };
  }
  if (id === 'unbroken_mantle') {
    if (ctx.getItemCount('linen_cloth') < 3 || ctx.getItemCount('spirit_wood') < 1) {
      return { ok: false, message: 'Need Woven Linen x3 + Spirit Wood x1.' };
    }
    if (!ctx.consumeActionEffort(10, 7, 'weave mantle')) return { ok: false, message: 'Exhausted.' };
    ctx.removeItem('linen_cloth', 3);
    ctx.removeItem('spirit_wood', 1);
    ctx.addItem('unbroken_mantle', 1);
    ctx.equipItem('unbroken_mantle');
    if (!ctx.world.outfitsSewnThisRun) ctx.world.outfitsSewnThisRun = [];
    ctx.world.outfitsSewnThisRun.push('unbroken_mantle');
    ctx.recordTailorMantle();
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 8);
    ctx.grantSkillXp('tailoring', 45);
    ctx.syncActGoals();
    ctx.emitHud();
    return { ok: true, message: 'Wove The Unbroken Mantle (+8 Morale)!' };
  }
  return { ok: false, message: 'Unknown pattern.' };
}

export function performBardStage(ctx: EngineContext, advanceTime = true): { ok: boolean; message: string } {
  if ((ctx.world.lastPerformDay ?? 0) === ctx.world.day) {
    return { ok: false, message: 'Already performed today (1/day).' };
  }
  if (!ctx.consumeActionEffort(18, 12, 'perform')) {
    return { ok: false, message: 'Exhausted — rest before taking the stage.' };
  }
  ctx.world.lastPerformDay = ctx.world.day;
  ctx.world.songsPerformed += 1;
  ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 4);
  ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 1.5).toFixed(1)));
  ctx.player.gold += 16;
  ctx.grantSkillXp('lore', 18);
  if (advanceTime) ctx.advanceHours(2, false);
  soundEngine.playLevelUp();
  ctx.pushToast('Performed at The Cracked Cup (+16g, +4 Morale).', 'good');
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, message: 'Performed ballad (+16g, +4 Morale).' };
}

export function publishBardChronicle(
  ctx: EngineContext,
  canon: 'heroic_myth' | 'raw_truth' | 'propaganda'
): { ok: boolean; message: string } {
  if (ctx.world.testimoniesCollected.length < 2) {
    return { ok: false, message: 'Record at least 2 villager testimonies first.' };
  }
  const firstPublish = ctx.world.chronicleWritten === 'none';
  ctx.world.chronicleWritten = canon;
  if (firstPublish) {
    ctx.grantSkillXp('lore', 45);
  }
  soundEngine.playSpell();
  const label = canon.replace('_', ' ');
  ctx.pushToast(`Published Official Chronicle (${label})!`, 'good');
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, message: `Published Official Chronicle (${label}).` };
}

export function issueNobleDecree(
  ctx: EngineContext,
  kind: 'tax' | 'relief' | 'conscript',
  advanceTime = true
): { ok: boolean; message: string } {
  if ((ctx.world.lastDecreeDay ?? 0) === ctx.world.day) {
    return { ok: false, message: 'Already issued today’s Town Hall decree.' };
  }
  if (ctx.player.focus < 14) {
    return { ok: false, message: 'Need 14 Authority Focus to sign a decree.' };
  }
  if (kind === 'tax') {
    ctx.player.gold += 60;
    ctx.world.villageMorale = Math.max(0, ctx.world.villageMorale - 8);
    ctx.pushToast('Levied Emergency War Tax (+60g, -8 Morale).', 'warn');
  } else if (kind === 'relief') {
    if (ctx.player.gold < 50) return { ok: false, message: 'Need 50 gold to subsidize granaries.' };
    ctx.player.gold -= 50;
    ctx.world.foodReserves = Math.min(100, ctx.world.foodReserves + 12);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 10);
    ctx.pushToast('Funded Granary Relief (-50g, +12 Food, +10 Morale).', 'good');
  } else {
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 14);
    ctx.world.foodReserves = Math.max(0, ctx.world.foodReserves - 8);
    ctx.pushToast('Enlisted Farm Militia (+14 Army, -8 Food).', 'warn');
  }

  ctx.player.focus = Math.max(0, ctx.player.focus - 14);
  ctx.world.lastDecreeDay = ctx.world.day;
  ctx.world.decreesResolved += 1;
  ctx.grantSkillXp('politics', 22);
  if (advanceTime) ctx.advanceHours(2, false);
  soundEngine.playUiClick();
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, message: `Issued ${kind} decree.` };
}

export function getMarketTradeIds(): string[] {
  return [
    'wheat',
    'iron_ore',
    'coal',
    'wood_common',
    'wild_herb',
    'linen_cloth',
    'river_fish',
    'mana_crystal',
    'herbal_tonic',
  ];
}

export function getMarketTradeQuote(
  ctx: EngineContext,
  id: string
): { buyPrice: number; sellPrice: number; craftedSellPrice: number } {
  const { buyMult, sellMult } = ctx.getEffectiveMarketMultiplier();
  const cedricTrust = ctx.npcs.find((n) => n.id === 'cedric')?.trust || 0;
  const trustDiscountMult = cedricTrust >= 50 ? 0.9 : 1;
  const skillBonus = 1 + ctx.player.skills.commerce.level * 0.04;
  const basePrice = getItem(id).basePrice;
  const buyPrice = Math.max(2, Math.round(basePrice * buyMult * trustDiscountMult));
  const rawSell = Math.max(1, Math.round(basePrice * sellMult * 0.85 * skillBonus));
  const sellPrice = Math.min(buyPrice - 1, rawSell);
  const craftedSellPrice = Math.max(2, Math.round(basePrice * sellMult * 0.9 * skillBonus));
  return { buyPrice, sellPrice, craftedSellPrice };
}

export function buyMarketItem(ctx: EngineContext, id: string, qty = 1): boolean {
  const { buyPrice } = getMarketTradeQuote(ctx, id);
  const total = buyPrice * qty;
  if (qty <= 0 || ctx.player.gold < total) return false;
  ctx.player.gold -= total;
  ctx.addItem(id, qty);
  ctx.world.marketTradesThisRun = (ctx.world.marketTradesThisRun ?? 0) + 1;
  soundEngine.playCoin();
  ctx.syncActGoals();
  ctx.emitHud();
  return true;
}

export function sellMarketItem(
  ctx: EngineContext,
  id: string,
  isCraftedOrRare = false
): { ok: boolean; earned: number } {
  if (!ctx.removeItem(id, 1)) return { ok: false, earned: 0 };
  const quote = getMarketTradeQuote(ctx, id);
  const price = isCraftedOrRare ? quote.craftedSellPrice : quote.sellPrice;
  ctx.player.gold += price;
  ctx.world.marketTradesThisRun = (ctx.world.marketTradesThisRun ?? 0) + 1;
  const curXp = ctx.world.dailyTradeXp ?? 0;
  if (curXp < 60) {
    const xpGain = Math.min(8, 60 - curXp);
    ctx.world.dailyTradeXp = curXp + xpGain;
    ctx.grantSkillXp('commerce', xpGain);
  }
  soundEngine.playCoin();
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, earned: price };
}

export function attemptQiBreakthrough(
  ctx: EngineContext,
  advanceTime = true
): { ok: boolean; message: string } {
  const stage = ctx.player.qiStage;
  if (stage >= 10) return { ok: false, message: 'Already Awakened Immortal (Stage 10).' };
  const nextStage = stage + 1;
  const reqLevel = nextStage + 1;
  const cultLv = ctx.player.skills.cultivation.level;
  if (cultLv < reqLevel) {
    return { ok: false, message: `Need Cultivation Lv.${reqLevel} (Current Lv.${cultLv}).` };
  }
  const catalysts: Array<{ id: string; qty: number }> =
    nextStage <= 3
      ? [{ id: 'wild_herb', qty: 1 }]
      : nextStage <= 6
        ? [{ id: 'mana_crystal', qty: 1 }]
        : nextStage <= 9
          ? [{ id: 'spirit_wood', qty: 1 }]
          : [{ id: 'spirit_wood', qty: 1 }, { id: 'mana_crystal', qty: 1 }];
  if (!catalysts.every((c) => ctx.getItemCount(c.id) >= c.qty)) {
    return { ok: false, message: 'Missing breakthrough catalyst.' };
  }
  if (ctx.player.focus < 25) return { ok: false, message: 'Need 25 Qi Focus.' };
  if (!ctx.consumeActionEffort(25, 14, 'breakthrough')) {
    return { ok: false, message: 'Exhausted — rest before breakthrough.' };
  }
  catalysts.forEach((c) => ctx.removeItem(c.id, c.qty));
  ctx.player.focus = Math.max(0, ctx.player.focus - 25);
  if (advanceTime) ctx.advanceHours(4, false);
  ctx.player.qiStage = Math.min(10, ctx.player.qiStage + 1);
  ctx.player.maxHp += 6;
  ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 20);
  ctx.grantSkillXp('cultivation', 18);
  soundEngine.playSpell();
  ctx.pushToast(`Breakthrough! Reached Qi Stage ${ctx.player.qiStage}/10 (+6 Max HP)!`, 'good');
  ctx.syncActGoals();
  ctx.emitHud();
  return { ok: true, message: `Reached Qi Stage ${ctx.player.qiStage}/10!` };
}

export function extractNpcSecret(ctx: EngineContext, npcId: string): boolean {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc || npc.status === 'dead' || npc.secretDiscovered) return false;
  const def = getNPCDef(npcId);
  npc.secretDiscovered = true;
  if (!ctx.world.secretsFound.includes(def.secret)) {
    ctx.world.secretsFound.push(def.secret);
  }
  ctx.grantSkillXp('stealth', 35);
  soundEngine.playSpell();
  ctx.pushToast(`Uncovered secret about ${def.name}!`, 'good');
  ctx.syncActGoals();
  ctx.emitHud();
  return true;
}

export function collectNpcTestimony(ctx: EngineContext, npcId: string): boolean {
  const npc = ctx.npcs.find((n) => n.id === npcId);
  if (!npc || npc.status === 'dead' || npc.testimonyCollected) return false;
  const def = getNPCDef(npcId);
  npc.testimonyCollected = true;
  const line = `${def.name}: ${def.testimony}`;
  if (!ctx.world.testimoniesCollected.includes(line)) {
    ctx.world.testimoniesCollected.push(line);
  }
  ctx.grantSkillXp('lore', 35);
  soundEngine.playUiClick();
  ctx.pushToast(`Recorded ${def.name}'s testimony.`, 'good');
  ctx.syncActGoals();
  ctx.emitHud();
  return true;
}

export function interactAbyssSeal(ctx: EngineContext, stationId?: string) {
  if (
    stationId !== 'mine_shrine' &&
    ctx.player.professionId === 'miner' &&
    ctx.world.phase >= 3 &&
    ctx.player.skills.mining.level >= 4
  ) {
    ctx.legacy.abyssSealed = true;
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 25).toFixed(1)));
    ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 10);
    ctx.commitVictoryLegacy(
      'VICTORY_SURVIVOR',
      'You collapsed the Abyssal Shaft, halting the subterranean tide for future generations.'
    );
    return;
  }

  const key = `${ctx.world.day}___abyss_purify`;
  if (ctx.world.claimedOpportunityKeys.includes(key)) {
    ctx.pushToast(
      ctx.player.professionId === 'miner'
        ? 'Reach Phase 3 (Day 181+) & Mining Lv.4+ to permanently seal this Abyssal Shaft.'
        : 'The Abyssal Rift hums quietly. Miners in Phase 3+ with Mining Lv.4+ can collapse it permanently.',
      'info'
    );
    return;
  }
  if (!ctx.consumeActionEffort(8, 5, 'ward the rift')) return;
  ctx.world.claimedOpportunityKeys.push(key);
  ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 6).toFixed(1)));
  ctx.grantSkillXp('mining', 15);
  ctx.grantQuestXp(25, 'Abyssal Rift Ward');
  soundEngine.playSpell();
  ctx.pushToast(
    ctx.player.professionId === 'miner'
      ? 'Anchored warning pitons (-6% Demon Threat, +25 Quest XP). Return in Phase 3+ at Mining Lv.4+ to seal it!'
      : 'Warded abyssal miasma (-6% Demon Threat, +25 Quest XP).',
    'good'
  );
  ctx.emitHud();
}

export function interactForestShrine(ctx: EngineContext) {
  const canForgePact =
    !ctx.world.forestPactMadeThisRun &&
    (ctx.player.professionId === 'lumberjack' || ctx.player.skills.woodcutting.level >= 4) &&
    (ctx.world.phase >= 2 || ctx.player.skills.woodcutting.level >= 4);

  if (canForgePact) {
    if (!ctx.consumeActionEffort(10, 6, 'forge forest pact')) return;
    ctx.world.forestPactMadeThisRun = true;
    ctx.addItem('spirit_wood', 2);
    ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 8);
    ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 8).toFixed(1)));
    ctx.enemies = ctx.enemies.filter((e) => !(e.zone === 'forest' && e.kind === 'corrupted_ent'));
    ctx.grantSkillXp('woodcutting', 28);
    ctx.grantQuestXp(60, 'Ancient Forest Pact');
    soundEngine.playLevelUp();
    ctx.spawnParticles(ctx.player.x * TILE_SIZE + 21, ctx.player.y * TILE_SIZE + 21, '#34d399', 20);
    ctx.pushToast('Ancient Forest Pact forged! Old Forest calms & Spirit Wood (+2) gifted (+60 Quest XP)!', 'good');
    ctx.syncActGoals();
    ctx.emitHud();
    return;
  }

  const key = `${ctx.world.day}___forest_commune`;
  if (ctx.world.claimedOpportunityKeys.includes(key)) {
    ctx.pushToast(
      ctx.world.forestPactMadeThisRun
        ? 'The Heartwood Spirit guards Old Forest peacefully.'
        : 'Already communed today. Lumberjacks or Woodcutting Lv.4+ can forge a Forest Pact here.',
      'info'
    );
    return;
  }
  ctx.world.claimedOpportunityKeys.push(key);
  ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 18);
  ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 10);
  ctx.world.demonThreat = Math.max(0, Number((ctx.world.demonThreat - 4).toFixed(1)));
  ctx.grantQuestXp(20, 'Heartwood Communion');
  soundEngine.playSplash();
  ctx.pushToast('Heartwood Shrine: +18 Focus, +10 HP, -4% Threat (+20 Quest XP).', 'good');
  ctx.emitHud();
}

export function canConfrontDemonGate(ctx: EngineContext): { allowed: boolean; reason: string } {
  if (ctx.world.runEnded) {
    return { allowed: false, reason: 'This life has already ended.' };
  }
  if (ctx.world.phase < 4) {
    return {
      allowed: false,
      reason:
        'The Frontier Gate is sealed until the Crimson Eclipse (Day 271+). Malakor answers only the final call.',
    };
  }
  return { allowed: true, reason: 'The Gate yawns open. Malakor awaits within.' };
}

export function confrontDemonGate(ctx: EngineContext) {
  if (ctx.world.runEnded) return;
  const availability = canConfrontDemonGate(ctx);
  if (!availability.allowed) {
    ctx.pushToast(availability.reason, 'warn');
    ctx.emitHud();
    return;
  }
  const existingBoss = ctx.enemies.find((e) => e.zone === 'battlefield' && e.kind === 'demon_king' && e.hp > 0);
  if (!existingBoss) {
    const synergyCount = (ctx.legacy.completedJobClimaxes || []).length;
    const hpMult = Math.max(0.65, 1 - synergyCount * 0.025);
    const bossMaxHp = Math.round(460 * hpMult);
    const boss: EnemyEntity = {
      id: 'demon_king_boss',
      bestiaryId: 'demon_king',
      zone: 'battlefield',
      kind: 'demon_king',
      name: 'Malakor, the Demon King',
      x: 35,
      y: 13,
      vx: 0,
      vy: 0,
      hp: bossMaxHp,
      maxHp: bossMaxHp,
      damage: 22,
      speed: 2.55,
      color: '#be123c',
      accentColor: '#fbbf24',
      state: 'chase',
      stateTimer: 0,
      hitFlash: 0,
      attackAngle: 0,
      bossPhase: 1,
      bossActionTimer: 2.0,
      shielded: false,
      shieldHitsRemaining: 0,
      abilityKind: 'summon',
    };
    ctx.enemies.push(boss);
    ctx.recordEnemyEncounter(boss);
    soundEngine.playHit(true);
    ctx.shakeMag = 10;
    ctx.pushToast(
      synergyCount > 0
        ? `Malakor steps forth! (${synergyCount}/16 Voices lowered his HP to ${bossMaxHp})`
        : 'Malakor, the Demon King steps through the Frontier Gate!',
      'danger'
    );
  } else {
    ctx.pushToast('Defeat Malakor right here at the Frontier Gate!', 'warn');
  }
}

export function activateCheatSkill(ctx: EngineContext) {
  const prof = getProfessionById(ctx.player.professionId);

  if (ctx.player.professionId === 'rogue' && ctx.player.isStealthed) {
    ctx.player.isStealthed = false;
    soundEngine.playUiClick();
    ctx.pushToast('Stepped out of Veil of Cracks.', 'info');
    ctx.emitHud();
    return;
  }

  const maxUses = ctx.getMaxSkillUsesForLevel();
  const usedToday = ctx.world.skillUsesToday || 0;
  if (usedToday >= maxUses) {
    ctx.pushToast(
      `Daily skill limit reached (${usedToday}/${maxUses} at Lv.${ctx.player.level}). Complete quests to raise cap or sleep in a Bed.`,
      'warn'
    );
    return;
  }

  const cd = Math.ceil(ctx.player.cheatCooldownSec ?? 0);
  if (cd > 0) {
    ctx.pushToast(`Signature Skill ready in ${cd}s.`, 'warn');
    return;
  }

  const usesFocus =
    prof.id === 'cultivator' ||
    prof.id === 'alchemist' ||
    prof.id === 'bard' ||
    prof.id === 'noble';

  if (usesFocus && ctx.player.focus < 14) {
    ctx.pushToast(`Need 14 ${prof.baseStats.focusLabel} to use ${prof.cheatSkillName}.`, 'warn');
    return;
  }

  if (prof.id === 'alchemist') {
    if (ctx.player.fatigue >= 95) {
      ctx.pushToast('Exhausted! Use [T] Rest or sleep in a Bed first.', 'warn');
      return;
    }
  } else if (prof.id === 'cook') {
    if (!ctx.consumeActionEffort(5, 3, prof.cheatSkillName)) {
      return;
    }
  } else {
    if (!ctx.consumeActionEffort(15, 10, prof.cheatSkillName)) {
      return;
    }
  }

  if (usesFocus) {
    ctx.player.focus = Math.max(0, ctx.player.focus - 14);
  }

  ctx.world.skillUsesToday = usedToday + 1;
  ctx.player.cheatCooldownSec = 16;
  soundEngine.playSpell();
  const px = ctx.player.x * TILE_SIZE + 21;
  const py = ctx.player.y * TILE_SIZE + 21;
  ctx.spawnParticles(px, py, prof.accentColor, 18);
  ctx.spawnFloatingText(px, py - 14, prof.cheatSkillName, prof.accentColor);

  switch (ctx.player.professionId) {
    case 'hero': {
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 15);
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 4.2) {
          e.hp -= 28 + Math.round(ctx.player.skills.combat.level * 1.5);
          e.hitFlash = 0.22;
          const kAng = Math.atan2(e.y - ctx.player.y, e.x - ctx.player.x);
          e.x += Math.cos(kAng) * 0.7;
          e.y += Math.sin(kAng) * 0.7;
          if (e.state !== 'recover') {
            e.state = 'recover';
            e.stateTimer = 1.0;
          }
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('combat', 12);
      ctx.pushToast('Vow of the Vanguard (+15 HP, staggered nearby fiends)!', 'good');
      break;
    }
    case 'soldier': {
      const sqMods = ctx.getActiveSoldierSquadModifiers();
      const squadCount = ctx.world.soldierSquad?.members.length ?? 0;
      const atkHold = 4 + Math.min(6, Math.floor(sqMods.atkBonus / 2));
      const defHold = 10 + Math.min(8, sqMods.defBonus);
      ctx.player.activeBuff = {
        name: 'Hold the Line',
        attackBonus: atkHold,
        defenseBonus: defHold,
        hoursLeft: 6,
      };
      ctx.player.trauma = Math.max(0, ctx.player.trauma - 14);
      if (ctx.world.soldierSquad) {
        ctx.world.soldierSquad.readiness = Math.min(100, ctx.world.soldierSquad.readiness + 20);
      }
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 4.0) {
          e.hp -= 26 + squadCount * 4 + Math.round(ctx.player.skills.combat.level * 1.4);
          e.hitFlash = 0.2;
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('combat', 12);
      ctx.pushToast(`Hold the Line (+${defHold} DEF for 6h, -14 Trauma, +20 Readiness)!`, 'good');
      break;
    }
    case 'farmer': {
      let affected = 0;
      let grown = 0;
      for (const plot of ctx.crops) {
        if (plot.zone === ctx.player.zone && Math.hypot(plot.x - ctx.player.x, plot.y - ctx.player.y) < 6.5) {
          affected += 1;
          if (plot.cropType) {
            plot.wateredToday = true;
            if (plot.stage < 3) {
              plot.stage += 1;
              plot.daysGrown = Math.max(
                plot.daysGrown + 1,
                Math.ceil((plot.stage / 3) * plot.daysRequired)
              );
              grown += 1;
              ctx.spawnParticles(plot.x * TILE_SIZE + 21, plot.y * TILE_SIZE + 21, '#86efac', 8);
            }
          }
        }
      }
      ctx.grantSkillXp('farming', 12 + grown * 2);
      ctx.pushToast(
        grown > 0
          ? `Fertile Blessing: Watered ${affected} plots & grew ${grown} crops +1 stage!`
          : `Fertile Blessing: Watered ${affected} plots!`,
        'good'
      );
      break;
    }
    case 'blacksmith':
      ctx.addItem('coal', 1);
      ctx.world.forgeOverdriveActive = true;
      ctx.player.activeBuff = { name: 'Appraisal Eye', attackBonus: 5, defenseBonus: 3, hoursLeft: 8 };
      ctx.grantSkillXp('smithing', 12);
      ctx.pushToast('Appraisal Eye active (+1 Coal, next Forge sweet spot doubled)!', 'good');
      break;
    case 'mage': {
      ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 35);
      let blasted = 0;
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 5.0) {
          blasted += 1;
          e.hp -= 32 + Math.round(ctx.player.skills.arcana.level * 2.5);
          e.hitFlash = 0.25;
          const kAng = Math.atan2(e.y - ctx.player.y, e.x - ctx.player.x);
          e.x += Math.cos(kAng) * 0.65;
          e.y += Math.sin(kAng) * 0.65;
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('arcana', 14);
      ctx.pushToast(
        blasted > 0
          ? `Arcane Clarity (+35 Sanity, nova struck ${blasted} foes)!`
          : 'Arcane Clarity (+35 Sanity restored)!',
        'good'
      );
      break;
    }
    case 'cultivator':
      ctx.player.activeBuff = { name: 'Qi Meridian Guard', attackBonus: 5, defenseBonus: 6, hoursLeft: 6 };
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 15);
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 4.5) {
          e.hp -= 24 + Math.round(ctx.player.qiStage * 3.5);
          e.hitFlash = 0.22;
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('cultivation', 14);
      ctx.pushToast('Daoist Stillness (+5 ATK / +6 DEF, +15 HP, Qi pulse)!', 'good');
      break;
    case 'merchant': {
      const gain = 18 + ctx.player.skills.commerce.level * 2;
      ctx.player.gold += gain;
      ctx.player.activeBuff = { name: 'Golden Ledger', attackBonus: 3, defenseBonus: 4, hoursLeft: 14 };
      ctx.grantSkillXp('commerce', 12);
      soundEngine.playCoin();
      ctx.pushToast(`Golden Ledger (+${gain}g, +25% Sell Bonus for 14h)!`, 'good');
      break;
    }
    case 'rogue': {
      ctx.player.isStealthed = true;
      ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 12);
      let cratesPinged = 0;
      for (const node of ctx.destructibles) {
        if (node.zone === ctx.player.zone && node.respawnDay === 0 && node.kind === 'crate') {
          cratesPinged += 1;
          ctx.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#fde047', 10);
          ctx.spawnFloatingText(node.x * TILE_SIZE + 21, node.y * TILE_SIZE - 8, 'CACHE', '#fde047');
        }
      }
      ctx.grantSkillXp('stealth', 12);
      ctx.pushToast(
        cratesPinged > 0
          ? `Veil of Cracks active! ${cratesPinged} hidden caches revealed.`
          : 'Veil of Cracks active (+Speed, Backstab Crit ready).',
        'good'
      );
      break;
    }
    case 'alchemist':
      ctx.addItem('herbal_tonic', 1);
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 24);
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 18);
      ctx.grantSkillXp('alchemy', 12);
      ctx.pushToast('Instant Diagnosis: Synthesized Moonleaf Tonic (+24 HP, +18 STA, 0 STA cost)!', 'good');
      break;
    case 'cook':
      ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 20);
      ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 40);
      ctx.player.fatigue = Math.max(0, ctx.player.fatigue - 12);
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 5);
      ctx.grantSkillXp('cooking', 12);
      ctx.pushToast('Divine Flavor (+20 HP, +40 STA, +5 Village Morale)!', 'good');
      break;
    case 'tailor':
      ctx.player.activeBuff = { name: 'Silken Ward', attackBonus: 3, defenseBonus: 10, hoursLeft: 6 };
      ctx.grantSkillXp('tailoring', 12);
      ctx.pushToast('Dancing Needle (+10 Defense for 6h)!', 'good');
      break;
    case 'fisher': {
      const atWater =
        (ctx.player.zone === 'plaza' && ctx.player.y >= 17) ||
        (ctx.player.zone === 'forest' && ctx.player.y >= 14) ||
        (ctx.player.zone === 'harbor' && ctx.player.y >= 17);
      if (atWater) {
        ctx.addItem('river_fish', 2);
        ctx.world.fishCaughtThisRun = (ctx.world.fishCaughtThisRun ?? 0) + 2;
        const gotRelic = ctx.world.phase >= 2 && Math.random() < 0.35;
        if (gotRelic) {
          ctx.addItem('sleepless_fish', 1);
          ctx.world.fishRelicFoundThisRun = true;
          ctx.legacy.fishRelicFound = true;
          ctx.pushToast('Tidal Call: Hauled Silver Perch x2 & The Sleepless Leviathan-Fry!', 'good');
        } else {
          ctx.pushToast('Tidal Call: Reeled in Silver Perch x2 from deep currents!', 'good');
        }
        soundEngine.playCoin();
        ctx.grantSkillXp('fishing', gotRelic ? 24 : 14);
      } else {
        ctx.addItem('river_fish', 1);
        ctx.world.fishCaughtThisRun = (ctx.world.fishCaughtThisRun ?? 0) + 1;
        ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 10);
        ctx.grantSkillXp('fishing', 10);
        ctx.pushToast('Tidal Call: Hooked Silver Perch x1 (+10 Patience). Cast at water for 2x!', 'good');
      }
      ctx.syncActGoals();
      break;
    }
    case 'lumberjack': {
      let felled = 0;
      for (const node of ctx.destructibles) {
        if (
          node.zone === ctx.player.zone &&
          node.respawnDay === 0 &&
          node.kind.startsWith('tree') &&
          Math.hypot(node.x - ctx.player.x, node.y - ctx.player.y) < 3.6
        ) {
          felled += 1;
          const dmg = 45 + ctx.legacyBonuses.bonusGatherPower * 2;
          node.hp -= dmg;
          node.hitFlash = 0.2;
          ctx.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#4ade80', 12);
          if (node.hp <= 0) {
            node.respawnDay = node.kind === 'tree_ancient' ? ctx.world.day + 6 : ctx.world.day + 2;
            ctx.rewardDestructibleDrops(node, true);
            ctx.addItem('wild_herb', 1);
          }
        }
      }
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 3.6) {
          e.hp -= 30 + ctx.player.skills.woodcutting.level;
          e.hitFlash = 0.2;
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('woodcutting', 12);
      if (felled > 0) ctx.pushToast(`Heartwood Strike cleaved ${felled} trees with bonus resin!`, 'good');
      break;
    }
    case 'miner': {
      let shattered = 0;
      for (const node of ctx.destructibles) {
        if (
          node.zone === ctx.player.zone &&
          node.respawnDay === 0 &&
          node.kind.startsWith('ore') &&
          Math.hypot(node.x - ctx.player.x, node.y - ctx.player.y) < 3.6
        ) {
          shattered += 1;
          const dmg = 45 + ctx.legacyBonuses.bonusGatherPower * 2;
          node.hp -= dmg;
          node.hitFlash = 0.2;
          ctx.spawnParticles(node.x * TILE_SIZE + 21, node.y * TILE_SIZE + 21, '#cbd5e1', 12);
          if (node.hp <= 0) {
            node.respawnDay = node.kind === 'ore_abyssal' ? ctx.world.day + 6 : ctx.world.day + 2;
            ctx.rewardDestructibleDrops(node, true);
          }
        }
      }
      for (const e of ctx.enemies) {
        if (e.zone === ctx.player.zone && e.hp > 0 && Math.hypot(e.x - ctx.player.x, e.y - ctx.player.y) < 3.8) {
          e.hp -= 28 + ctx.player.skills.mining.level;
          e.hitFlash = 0.25;
          e.state = 'recover';
          e.stateTimer = 2.0;
          if (e.hp <= 0) ctx.onEnemyDefeated(e);
        }
      }
      ctx.grantSkillXp('mining', 12);
      if (shattered > 0) ctx.pushToast(`Seismic Sense cracked ${shattered} veins & stunned foes!`, 'good');
      break;
    }
    case 'bard':
      ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 5);
      ctx.player.gold += 18;
      ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 12);
      ctx.grantSkillXp('lore', 12);
      soundEngine.playCoin();
      ctx.pushToast('Ballad of Memory (+5 Morale, +18g, +12 Inspiration)!', 'good');
      break;
    case 'noble':
      ctx.world.armySupplies = Math.min(100, ctx.world.armySupplies + 6);
      ctx.player.gold += 20;
      ctx.grantSkillXp('politics', 12);
      soundEngine.playCoin();
      ctx.pushToast('Sovereign Decree (+6 Army Supplies, +20g)!', 'good');
      break;
  }

  for (const obj of ctx.ambientObjects) {
    if (obj.zone === ctx.player.zone && Math.hypot(obj.x - ctx.player.x, obj.y - ctx.player.y) < 5.0) {
      ctx.reactAmbientObject(obj, 'cheat');
    }
  }
  ctx.emitHud();
}

export function getAmbientActionLabel(ctx: EngineContext, obj: AmbientObject): string {
  const prof = ctx.player.professionId;
  if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
    if (prof === 'rogue' && obj.lit) return `Snuff ${obj.label} (Shadow Cover)`;
    if (prof === 'mage') return `Infuse ${obj.label} with Arcane Flame`;
    if (prof === 'blacksmith' && obj.kind === 'forge_brazier') return `Stoke ${obj.label}`;
    return obj.lit ? `Warm Hands at ${obj.label}` : `Relight ${obj.label}`;
  }
  if (obj.kind === 'swaying_tree') {
    if (prof === 'farmer' || prof === 'cultivator' || prof === 'lumberjack') {
      return `Channel ${prof === 'cultivator' ? 'Qi' : 'Nature'} at ${obj.label}`;
    }
    return `Shake ${obj.label}`;
  }
  if (obj.kind === 'flower_patch') {
    if (prof === 'alchemist' || prof === 'farmer' || prof === 'tailor') {
      return `Gather Pollen from ${obj.label}`;
    }
    return `Admire ${obj.label}`;
  }
  if (obj.kind === 'wind_chime') {
    return prof === 'bard' ? `Harmonize ${obj.label}` : `Ring ${obj.label}`;
  }
  if (obj.kind === 'prayer_banner') {
    return prof === 'hero' || prof === 'soldier' || prof === 'noble'
      ? `Rally ${obj.label}`
      : `Touch ${obj.label}`;
  }
  if (obj.kind === 'ley_fissure') {
    return obj.cooldownHours >= 999 ? `Inspect ${obj.label}` : `Study ${obj.label}`;
  }
  if (obj.kind === 'rune_ward') {
    return obj.cooldownHours >= 999 ? `Inspect ${obj.label}` : `Probe ${obj.label}`;
  }
  return prof === 'mage' || prof === 'cultivator'
    ? `Attune ${obj.label}`
    : `Inspect ${obj.label}`;
}

export function updateAmbientObjects(ctx: EngineContext, dt: number) {
  const profId = ctx.player.professionId;
  const isMoving =
    ctx.heldKeys.has('w') ||
    ctx.heldKeys.has('a') ||
    ctx.heldKeys.has('s') ||
    ctx.heldKeys.has('d') ||
    ctx.heldKeys.has('arrowup') ||
    ctx.heldKeys.has('arrowdown') ||
    ctx.heldKeys.has('arrowleft') ||
    ctx.heldKeys.has('arrowright');

  for (const obj of ctx.ambientObjects) {
    if (obj.resonanceTimer > 0) {
      obj.resonanceTimer = Math.max(0, obj.resonanceTimer - dt);
    }
    if (obj.zone !== ctx.player.zone) continue;

    const dist = Math.hypot(obj.x - ctx.player.x, obj.y - ctx.player.y);
    let targetEnergy = 0.12;

    if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
      if (!obj.lit) {
        targetEnergy = 0;
      } else if (dist < 3.6) {
        const nearFactor = 1 - dist / 3.6;
        if (profId === 'rogue' && ctx.player.isStealthed) {
          targetEnergy = 0.08;
        } else if (profId === 'miner' || profId === 'blacksmith' || profId === 'mage') {
          targetEnergy = 0.5 + nearFactor * 0.7;
        } else {
          targetEnergy = 0.35 + nearFactor * 0.55;
        }
      }
    } else if (obj.kind === 'swaying_tree' || obj.kind === 'flower_patch') {
      if (dist < 2.2) {
        const brush = (1 - dist / 2.2) * (isMoving ? 1.0 : 0.45);
        targetEnergy = 0.25 + brush * 0.85;
        if (isMoving && Math.random() < dt * 2.8) {
          const cx = obj.x * TILE_SIZE + 21;
          const cy = obj.y * TILE_SIZE + 14;
          ctx.particles.push({
            x: cx + (Math.random() - 0.5) * 18,
            y: cy + (Math.random() - 0.5) * 10,
            vx: (obj.x - ctx.player.x) * 18 + (Math.random() - 0.5) * 12,
            vy: 14 + Math.random() * 14,
            size: 3.5,
            color:
              obj.kind === 'flower_patch'
                ? profId === 'alchemist' || profId === 'farmer' ? '#fde047' : '#f472b6'
                : profId === 'cultivator' ? '#34d399' : '#4ade80',
            life: 0.9,
            maxLife: 0.9,
          });
        }
      }
    } else if (obj.kind === 'mana_obelisk') {
      if (dist < 3.8) {
        const boost = profId === 'mage' || profId === 'cultivator' ? 0.95 : 0.55;
        targetEnergy = 0.2 + (1 - dist / 3.8) * boost;
      }
    } else if (obj.kind === 'wind_chime' || obj.kind === 'prayer_banner') {
      if (dist < 2.8) {
        const boost =
          obj.kind === 'wind_chime' && profId === 'bard' ? 0.95 :
          obj.kind === 'prayer_banner' && (profId === 'hero' || profId === 'soldier' || profId === 'noble') ? 0.95 :
          0.6;
        targetEnergy = 0.2 + (1 - dist / 2.8) * boost;
      }
    }

    if (obj.resonanceTimer > 0) {
      targetEnergy = Math.max(targetEnergy, 1.15);
    }

    obj.energy += (targetEnergy - obj.energy) * Math.min(1, dt * 6);
  }
}

export function reactAmbientObject(
  ctx: EngineContext,
  obj: AmbientObject,
  mode: 'direct' | 'skill' | 'cheat'
) {
  const prof = getProfessionById(ctx.player.professionId);
  const profId = prof.id;
  const cx = obj.x * TILE_SIZE + 21;
  const cy = obj.y * TILE_SIZE + 21;

  obj.resonanceTimer = mode === 'cheat' ? 7 : 4.5;
  obj.resonanceTone = prof.accentColor;
  obj.energy = 1.25;

  let msg = `${obj.label} resonates!`;
  let pColor = prof.accentColor;
  let xpReward = 0;

  if (obj.kind === 'street_lamp' || obj.kind === 'forge_brazier') {
    if (profId === 'rogue') {
      if (obj.lit) {
        obj.lit = false;
        ctx.player.isStealthed = true;
        pColor = '#94a3b8';
        msg = 'Shadowed Flame (+Stealth)';
        soundEngine.playSlash();
      } else {
        obj.lit = true;
        pColor = '#fbbf24';
        msg = 'Sparked Lamp';
        soundEngine.playUiClick();
      }
    } else {
      obj.lit = true;
      if (profId === 'mage') {
        obj.resonanceTone = '#60a5fa';
        pColor = '#60a5fa';
        msg = 'Arcane Lantern (+Focus)';
        soundEngine.playSpell();
        if (obj.cooldownHours <= 0) {
          ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 6);
          xpReward = 8;
        }
      } else if (profId === 'blacksmith' || profId === 'cook' || profId === 'miner') {
        obj.resonanceTone = '#fb923c';
        pColor = '#fb923c';
        msg = obj.kind === 'forge_brazier' ? 'Roaring Embers!' : 'Warm Hearthglow (+Stamina)';
        soundEngine.playHit(false);
        if (obj.cooldownHours <= 0) {
          ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 8);
          xpReward = 8;
        }
      } else {
        msg = 'Warm Light!';
        soundEngine.playUiClick();
      }
    }
  } else if (obj.kind === 'swaying_tree' || obj.kind === 'flower_patch') {
    pColor = obj.kind === 'flower_patch' ? '#f472b6' : '#4ade80';
    if (profId === 'farmer' || profId === 'alchemist' || profId === 'cultivator' || profId === 'lumberjack' || profId === 'tailor') {
      obj.resonanceTone = '#34d399';
      pColor = '#34d399';
      msg = obj.kind === 'flower_patch' ? 'Pollen Bloom (+Stamina)' : 'Verdant Rustle (+Focus)';
      soundEngine.playSplash();
      if (obj.cooldownHours <= 0) {
        ctx.player.stamina = Math.min(ctx.player.maxStamina, ctx.player.stamina + 6);
        ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 5);
        xpReward = 8;
      }
    } else {
      soundEngine.playChop();
      msg = obj.kind === 'flower_patch' ? 'Petals Scatter!' : 'Leaves Rustle!';
    }
  } else if (obj.kind === 'wind_chime') {
    pColor = '#f472b6';
    soundEngine.playLevelUp();
    if (profId === 'bard') {
      msg = 'Harmonic Resonance (+Morale)';
      if (obj.cooldownHours <= 0) {
        ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 2);
        xpReward = 10;
      }
    } else {
      msg = 'Chimes Ring Softly';
      if (obj.cooldownHours <= 0) {
        ctx.player.trauma = Math.max(0, ctx.player.trauma - 3);
        xpReward = 5;
      }
    }
  } else if (obj.kind === 'prayer_banner') {
    pColor = '#fbbf24';
    soundEngine.playUiClick();
    if (profId === 'hero' || profId === 'soldier' || profId === 'noble') {
      msg = 'Banner Rallied (+Morale)';
      if (obj.cooldownHours <= 0) {
        ctx.world.villageMorale = Math.min(100, ctx.world.villageMorale + 2);
        ctx.player.hp = Math.min(ctx.player.maxHp, ctx.player.hp + 5);
        xpReward = 10;
      }
    } else {
      msg = 'Banner Ripples';
    }
  } else if (obj.kind === 'mana_obelisk') {
    pColor = profId === 'cultivator' ? '#c084fc' : '#60a5fa';
    obj.resonanceTone = pColor;
    soundEngine.playSpell();
    if (profId === 'mage' || profId === 'cultivator') {
      const knownResonances = getKnownSpellIds(ctx.player.runeKnowledge)
        .map((id) => getRuneResonanceById(id))
        .filter((r): r is RuneResonance => Boolean(r));
      const attuned = knownResonances.some(
        (r) => r.runes.includes('time') || r.runes.includes('air')
      );
      msg =
        profId === 'cultivator'
          ? 'Qi Surge (+Focus)'
          : attuned
            ? 'Attuned Ley Resonance (+Focus, +Insight)'
            : 'Ley Resonance (+Focus)';
      if (obj.cooldownHours <= 0) {
        ctx.player.focus = Math.min(ctx.player.maxFocus, ctx.player.focus + 10);
        if (attuned) ctx.player.runeKnowledge.insight += 1;
        xpReward = 10;
      }
    } else {
      msg = 'Runes Hum';
    }
  } else if (obj.kind === 'ley_fissure') {
    pColor = '#eab308';
    if (obj.cooldownHours >= 999) {
      msg = 'Sealed Ley Fissure';
    } else if (profId === 'mage') {
      msg = 'The fissure hums. Cast a Time or slowing spell nearby to seal it.';
      ctx.pushToast(msg, 'info');
    } else {
      msg = 'A cold seam in the world';
    }
  } else if (obj.kind === 'rune_ward') {
    pColor = '#a855f7';
    if (obj.cooldownHours >= 999) {
      msg = 'Broken Rune Ward';
    } else if (profId === 'mage') {
      msg = 'The ward resists. Cast a force or shielding spell nearby to break it.';
      ctx.pushToast(msg, 'info');
    } else {
      msg = 'A sealed rune ward';
    }
  }

  if (xpReward > 0) {
    obj.cooldownHours = 6;
    ctx.grantSkillXp(prof.primarySkill, xpReward);
    ctx.emitHud();
  }

  ctx.spawnParticles(cx, cy - 8, pColor, mode === 'cheat' ? 14 : 9);
  ctx.spawnFloatingText(cx, cy - 18, msg, pColor);
}
