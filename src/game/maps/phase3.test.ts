import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEUTRAL_STRUCTURES,
  NEUTRAL_STRUCTURE_ORDER,
} from './neutralStructures.ts';
import {
  computeGustShiftWind,
  computeTrampolineDeflection,
  computeWindForMode,
  createTrampolineShield,
  pickCratePowerUp,
} from '../powerups.ts';
import { NeighborhoodSimulation } from '../simulation.ts';

test('Phase 3: all 4 Neutral Center Structures have 0 static overlaps, >=2 Golden Crates, and settle 100% stably', () => {
  for (const structId of NEUTRAL_STRUCTURE_ORDER) {
    const spec = NEUTRAL_STRUCTURES[structId];
    const crates = spec.blocks.filter((b) => b.propKind === 'bonus_crate');
    assert.ok(crates.length >= 2, `${structId} must include at least 2 Golden Bonus Crates`);

    // Check zero pairwise static overlaps
    for (let i = 0; i < spec.blocks.length; i++) {
      const a = spec.blocks[i];
      for (let j = i + 1; j < spec.blocks.length; j++) {
        const b = spec.blocks[j];
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        assert.ok(
          !(ox > 0.5 && oy > 0.5),
          `${structId}: blocks ${i} and ${j} overlap by (${ox.toFixed(1)}, ${oy.toFixed(1)})`
        );
      }
    }

    // Live 180-tick rest stability check
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      mirrorMode: true,
      enabledMaps: ['treehouse'],
      neutralStructureOverride: structId,
      powerUpsMode: 'standard',
    });
    const beforeCrates = sim.getSnapshot().blocks.filter((b) => b.propKind === 'bonus_crate').length;
    assert.equal(beforeCrates, crates.length);
    for (let i = 0; i < 180; i++) sim.stepFixed();
    const afterCrates = sim.getSnapshot().blocks.filter((b) => b.propKind === 'bonus_crate').length;
    assert.equal(afterCrates, crates.length, `${structId} crates must remain intact at idle rest`);
    sim.destroy();
  }
});

test('Phase 3: breaking a Golden Bonus Crate triggers tactical power-up and all 5 power-ups work cleanly', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mansion'],
    neutralStructureOverride: 'shed',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  // 1. Moving Trampoline Shield deflects incoming enemy projectile right back across the yard!
  const shield = createTrampolineShield('right', 760, 'test_shield');
  const deflected = computeTrampolineDeflection(
    { x: shield.x - 10, y: shield.y },
    18,
    { x: 18, y: 2 },
    'left',
    shield
  );
  assert.ok(deflected && deflected.newVel.x < -10, 'Right Trampoline Shield must bounce left-team shot leftward!');

  sim.triggerPowerUp('left', 'trampoline_shield');
  assert.equal(sim.getSnapshot().trampolineShields?.length, 1);

  // 2. Sky Bomb Rain spawns 7 chaotic mini-bombs across the battlefield
  sim.triggerPowerUp('left', 'sky_bomb_rain');
  assert.equal(sim.getSnapshot().projectiles.length, 7);

  // 3. Emergency Duct-Tape Repair restores damaged beams AND spawns protective roof canopy beam
  const blocksBefore = sim.getSnapshot().blocks.length;
  sim.triggerPowerUp('left', 'duct_tape_repair');
  assert.ok(sim.getSnapshot().blocks.length >= blocksBefore + 1, 'Duct-Tape Repair must add protective roof beam');

  // 4. Double Overcharge arms +40% boost on next shot
  sim.triggerPowerUp('left', 'double_overcharge');
  assert.equal(sim.getSnapshot().hud.overchargeTeam?.left, true);

  // 5. Gust Shifter pushes a strong tailwind strictly IN FAVOR of earningTeam (>= 7.4 magnitude)
  const leftTailwind = computeGustShiftWind(4.0, 'left', 0.5);
  assert.ok(leftTailwind >= 7.4, `Expected strong favorable tailwind >= 7.4 for left, got ${leftTailwind}`);
  const rightTailwind = computeGustShiftWind(-4.0, 'right', 0.5);
  assert.ok(rightTailwind <= -7.4, `Expected strong favorable tailwind <= -7.4 for right, got ${rightTailwind}`);
  sim.triggerPowerUp('left', 'gust_shifter');
  assert.ok(sim.getSnapshot().hud.wind >= 7.4, 'Gust Shifter for left must blow strongly rightward');

  // 6. Breaking an actual Golden Bonus Crate in the neutral shed awards a power-up!
  const simAny = sim as unknown as {
    blocks: Map<string, { id: string; propKind?: string }>;
    damageBlock: (blk: unknown, dmg: number) => void;
  };
  const crate = Array.from(simAny.blocks.values()).find((b) => b.propKind === 'bonus_crate');
  assert.ok(crate, 'Neutral shed must contain a live bonus_crate block');
  sim.drainEvents();
  simAny.damageBlock(crate, 99);
  assert.ok(
    sim.drainEvents().some((e) => e.type === 'crate_break'),
    'Breaking a Golden Bonus Crate must emit crate_break'
  );
  sim.destroy();
});

test('Phase 3: Wind modes (off / gentle / chaotic) and Sudden Death escalation trigger earthquakes & lightning', () => {
  assert.equal(computeWindForMode(5, 'off', 2, 0.9), 0);
  assert.equal(computeWindForMode(2.5, 'gentle', 2, 0.9), 2.5, 'Gentle wind holds steady on even turns');
  assert.ok(Math.abs(computeWindForMode(0, 'gentle', 3, 1.0)) <= 5.0);

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    windMode: 'off',
    suddenDeathTurn: 3,
    powerUpsMode: 'off',
  });
  assert.equal(sim.getSnapshot().hud.wind, 0, 'WindMode off starts at 0.0');
  assert.equal(sim.getSnapshot().mysteryBoxes.length, 0, 'PowerUpsMode off spawns 0 mystery boxes');

  const simAny = sim as unknown as { advanceTurn: () => void };
  sim.drainEvents();
  simAny.advanceTurn(); // Turn 2
  assert.equal(sim.getSnapshot().hud.suddenDeathActive, false);
  simAny.advanceTurn(); // Turn 3 -> triggers Sudden Death Lv.1!
  const sdSnap = sim.getSnapshot();
  assert.equal(sdSnap.hud.suddenDeathActive, true);
  assert.equal(sdSnap.hud.suddenDeathLevel, 1);
  const evts = sim.drainEvents();
  assert.ok(evts.some((e) => e.type === 'quake_rumble'), 'Sudden Death must trigger quake_rumble');
  assert.ok(evts.some((e) => e.type === 'storm_strike'), 'Sudden Death must trigger storm_strike');
  sim.destroy();
});

test('Phase 3: Swept Trampoline Shield blocks supersonic Sniper rounds and stays outside colossal 1440px houses', () => {
  // Colossal 1440px compound must NOT cap shield inside the house wall at LEFT_HOUSE_X + 540
  const colossalShield = createTrampolineShield('left', 1440, 'shield_big', 920 + 720);
  assert.ok(
    colossalShield.x > 920 + 720,
    `Shield X (${colossalShield.x}) must sit outside 1440px compound right wall (${920 + 720})`
  );

  // Supersonic Sniper bullet (step crosses shield from left to right in 1 tick without landing inside AABB)
  const rightShield = createTrampolineShield('right', 760, 'shield_swept');
  const swept = computeTrampolineDeflection(
    { x: rightShield.x + 36, y: rightShield.y },
    10,
    { x: 38, y: 0 },
    'left',
    rightShield,
    { x: rightShield.x - 36, y: rightShield.y }
  );
  assert.ok(swept && swept.hit && swept.newVel.x < -10, 'Swept segment check must deflect fast Sniper shots');
});

test('Phase 3 (Wave 2A): state-weighted crates, perched landscape crates, Turn-5 supply drop, mutators & Sudden Death 2.0 telegraph', () => {
  // 1. State-weighted pickCratePowerUp prevents leader back-to-back double_overcharge and favors repair/shield when trailing
  let leaderDoubleCount = 0;
  let trailingDefenseCount = 0;
  for (let i = 0; i < 40; i++) {
    const r = (i + 0.5) / 40;
    const leaderPick = pickCratePowerUp(() => r, {
      aliveDiff: 2,
      houseIntegrityPct: 95,
      lastPowerUp: 'double_overcharge',
    });
    if (leaderPick === 'double_overcharge') leaderDoubleCount++;

    const trailPick = pickCratePowerUp(() => r, {
      aliveDiff: -2,
      houseIntegrityPct: 50,
    });
    if (trailPick === 'duct_tape_repair' || trailPick === 'trampoline_shield') trailingDefenseCount++;
  }
  assert.equal(leaderDoubleCount, 0, 'Leading team with previous double_overcharge must never roll back-to-back double_overcharge');
  assert.ok(trailingDefenseCount >= 18, `Trailing damaged team should roll repair/shield frequently, got ${trailingDefenseCount}/40`);

  // 2. Non-meadow landscapes spawn perched Golden Bonus Crates in Quick Match!
  const volcanoSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    landscapeFeatureOverride: 'volcano_vent',
    powerUpsMode: 'standard',
    worldSeed: 'VOLCANO-CRATE-1',
  });
  const landCrates = volcanoSim.getSnapshot().blocks.filter((b) => b.propKind === 'bonus_crate');
  assert.ok(landCrates.length >= 2, `Expected perched Golden Crates on volcano_vent, got ${landCrates.length}`);
  volcanoSim.destroy();

  // 3. Mutators (fast_sudden_death, glass_facades, gale_winds, double_crates, pinball_sky, moon_gravity) + Turn-5 Supply Drop + SD 2.0 pendingStormX telegraph!
  const mutSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['suburban_classic'],
    powerUpsMode: 'standard',
    windMode: 'chaotic',
    suddenDeathTurn: 12,
    mutators: ['fast_sudden_death', 'glass_facades', 'gale_winds', 'double_crates', 'pinball_sky', 'moon_gravity'],
    worldSeed: 'MUT-TEST-1',
  });
  const initSnap = mutSim.getSnapshot();
  assert.equal(
    initSnap.hud.activeAnomaly?.kind,
    'moon_gravity',
    'moon_gravity mutator must expose activeAnomaly=moon_gravity from Turn 1 so sightlines stay synced'
  );
  assert.ok((initSnap.arenaGadgets?.length ?? 0) > 0, 'pinball_sky mutator must spawn arena gadgets even in standard mode');
  assert.ok(initSnap.mysteryBoxes.length >= 4, 'double_crates mutator must spawn extra mystery boxes');
  assert.ok(Math.abs(initSnap.hud.wind) >= 6.5, `gale_winds must start strong, got ${initSnap.hud.wind}`);

  const simAny = mutSim as unknown as { advanceTurn: () => void };
  let sawSupplyDrop = false;
  let sawTelegraphBeforeSd = false;
  let sawSdWmdDrop = false;
  // Advance turns 2..7 (fast_sudden_death shifts SD from 12 -> 7; Turn 6 telegraphs pendingStormX, Turn 7 triggers SD + W.M.D. drop!)
  for (let t = 2; t <= 7; t++) {
    mutSim.drainEvents();
    simAny.advanceTurn();
    const s = mutSim.getSnapshot();
    const evts = mutSim.drainEvents();
    assert.equal(s.hud.activeAnomaly?.kind, 'moon_gravity', 'moon_gravity mutator must persist across turns');
    if (t === 5 && evts.some((e) => e.type === 'supply_drop')) sawSupplyDrop = true;
    if (t === 6 && s.hud.pendingStormX !== null && s.hud.pendingStormX !== undefined) {
      sawTelegraphBeforeSd = true;
    }
    if (t === 7 && s.hud.suddenDeathActive && evts.some((e) => e.type === 'supply_drop')) {
      sawSdWmdDrop = true;
    }
  }
  assert.equal(sawSupplyDrop, true, 'Turn 5 must trigger a contested center Supply Drop in standard mode');
  assert.equal(sawTelegraphBeforeSd, true, 'Sudden Death 2.0 must telegraph pendingStormX 1 turn before striking');
  assert.equal(sawSdWmdDrop, true, 'First Sudden Death turn must drop a contested center W.M.D. Parachute');
  mutSim.destroy();
});
