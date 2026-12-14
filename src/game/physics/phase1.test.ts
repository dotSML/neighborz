import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_PROPS,
  MATTER_COLLISION_VEL_SCALE,
  PROP_OVERRIDES,
  computeNormalizedCollisionRelSpeed,
  getBlockInitialHp,
  getMaterialBlastOcclusion,
} from './materials.ts';
import {
  COUCH_BOUNCE,
  GAS_GRILL_BLAST,
  computeCouchBounceVelocity,
  isElectricProp,
  shouldRicochetOffSteel,
} from './props.ts';
import {
  DEFAULT_SETTLE_HARD_TIMEOUT,
  evaluateSettleStep,
  pickNextRoundRobinNeighbor,
} from './turnState.ts';
import { NeighborhoodSimulation } from '../simulation.ts';
import { evaluateCantileverOverhang, classifyLoadBearingBlocks } from './structural.ts';
import { FIRE_TURN_DAMAGE } from './elements.ts';

test('Phase 1: reinforced steel has distinct high HP, blast shielding, and ricochet rules', () => {
  assert.ok(MATERIAL_PROPS.steel.hp >= 900);
  assert.ok(MATERIAL_PROPS.steel.damageResist > MATERIAL_PROPS.brick.damageResist);
  assert.ok(getMaterialBlastOcclusion('steel') < getMaterialBlastOcclusion('brick'));
  assert.equal(getBlockInitialHp('steel'), MATERIAL_PROPS.steel.hp);
  assert.equal(shouldRicochetOffSteel('steel', 'boulder', 10), true);
  assert.equal(shouldRicochetOffSteel('wood', 'boulder', 10), false);
});

test('Phase 1: Matter 120Hz collision velocity normalization doubles raw 8.33ms displacement speed', () => {
  assert.equal(MATTER_COLLISION_VEL_SCALE, 2);
  const rel = computeNormalizedCollisionRelSpeed({ x: 3, y: 0 }, { x: 0, y: 4 });
  assert.equal(rel, 10);
});

test('Phase 1: round-robin shooter picker never skips surviving teammates after a death', () => {
  const fullRoster = [
    { id: 'n0', index: 0, alive: true },
    { id: 'n1', index: 1, alive: true },
    { id: 'n2', index: 2, alive: true },
  ];
  const first = pickNextRoundRobinNeighbor(fullRoster, null);
  assert.equal(first?.id, 'n0');

  // Suppose n0 fired (lastShooterIndex = 0) and then died before the next turn:
  const afterDeath = fullRoster.filter((n) => n.id !== 'n0');
  const next = pickNextRoundRobinNeighbor(afterDeath, 0);
  assert.equal(next?.id, 'n1', 'n1 must NOT be skipped when n0 dies');
});

test('Phase 1: settle evaluator re-enters flying on late fuses and respects hard safety timeout', () => {
  const lateFuse = evaluateSettleStep(
    {
      activeProjectiles: 0,
      activeShockwaves: 0,
      activeFuses: 1,
      maxRollingBoulderSpeed: 0,
      maxAliveNeighborSpeed: 0,
      maxStructuralBlockSpeed: 0,
      maxDebrisSpeed: 0,
    },
    1.2,
    0.3,
    1 / 120
  );
  assert.equal(lateFuse.action, 'reenter_flying');

  const rollingPebbleTimeout = evaluateSettleStep(
    {
      activeProjectiles: 0,
      activeShockwaves: 0,
      activeFuses: 0,
      maxRollingBoulderSpeed: 4.0,
      maxAliveNeighborSpeed: 3.0,
      maxStructuralBlockSpeed: 5.0,
      maxDebrisSpeed: 8.0,
    },
    DEFAULT_SETTLE_HARD_TIMEOUT,
    0.45,
    1 / 120
  );
  assert.equal(rollingPebbleTimeout.action, 'resolve', 'Hard safety timeout prevents settle softlock');
});

test('Phase 1: bouncy couch rebound & interactive room hazards (gas_grill, tv short-circuit)', () => {
  const rebound = computeCouchBounceVelocity(12, 8, { x: 1000, y: 1200 }, { x: 1012, y: 1185 });
  assert.ok(rebound.y <= -8.5, 'Couch must bounce projectiles strongly upward');
  assert.equal(isElectricProp('tv'), true);
  assert.equal(isElectricProp('arcade'), true);
  assert.equal(isElectricProp('couch'), false);
  assert.ok(COUCH_BOUNCE.neighborFallReduction <= 0.3);

  // Trigger gas_grill and tv directly on mansion_courtyard (which includes BBQ gas_grill, couch, tv & arcade!)
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mansion_courtyard'],
  });
  for (let i = 0; i < 70; i++) sim.stepFixed();
  sim.drainEvents();

  const simAny = sim as unknown as {
    blocks: Map<string, { id: string; team: string; propKind?: string; hp: number }>;
    damageBlock: (blk: unknown, dmg: number) => void;
  };
  const grill = Array.from(simAny.blocks.values()).find(
    (b) => b.team === 'right' && b.propKind === 'gas_grill'
  );
  assert.ok(grill, 'mansion_courtyard must include an interactive gas_grill prop');
  simAny.damageBlock(grill, 60);

  let sawGrillIgnite = false;
  let sawPropaneBoom = false;
  for (let i = 0; i < 60; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'grill_ignite') sawGrillIgnite = true;
      if (evt.type === 'explosion' && evt.text === GAS_GRILL_BLAST.label) sawPropaneBoom = true;
    }
  }
  assert.equal(sawGrillIgnite, true, 'gas_grill should hiss with grill_ignite event');
  assert.equal(sawPropaneBoom, true, 'gas_grill should detonate with PROPANE BOOM!');

  const tv = Array.from(simAny.blocks.values()).find(
    (b) => b.team === 'left' && b.propKind === 'tv'
  );
  assert.ok(tv, 'mansion must include an interactive tv prop');
  simAny.damageBlock(tv, 25);
  const tvEvents = sim.drainEvents();
  assert.ok(
    tvEvents.some((e) => e.type === 'tv_zap'),
    'Damaged TV should trigger tv_zap short circuit!'
  );
  sim.destroy();
});

test('Phase 1: KO neighbor corpses are removed from collision world and strictWeaponLock blocks weapon bypass', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    strictWeaponLock: true,
  });

  // Strict weapon lock ignores unauthorized weapon override ('donkey' when Granny Hazel holds 'cow')
  const fired = sim.fireShot('left', { x: -135, y: 100 }, 'donkey');
  assert.equal(fired, true);
  const proj = sim.getSnapshot().projectiles[0];
  assert.equal(proj.weapon, 'cow', 'strictWeaponLock must enforce active neighbor weapon');

  // KO a neighbor and verify body is stripped of projectile mask immediately and removed after koTimer
  const simAny = sim as unknown as {
    neighbors: Map<string, { id: string; alive: boolean; corpseRemoved: boolean; body: { collisionFilter: { mask: number } } }>;
    damageNeighbor: (id: string, dmg: number) => void;
  };
  const victim = Array.from(simAny.neighbors.values()).find((n) => n.id === 'nbr_right_0')!;
  simAny.damageNeighbor(victim.id, 999);
  assert.equal(victim.alive, false);
  assert.equal(victim.body.collisionFilter.mask, 0x0001, 'KO corpse must only collide with ground');
  for (let i = 0; i < 180; i++) sim.stepFixed();
  assert.equal(victim.corpseRemoved, true, 'KO corpse must be removed from Matter world once faded');
  sim.destroy();
});

test('Phase 1: seeded matches stay 100% deterministic through destruction and turn transitions', () => {
  const runSeeded = () => {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      worldMode: 'procedural',
      worldSeed: 'DET-4242',
      mirrorMode: true,
    });
    for (let i = 0; i < 40; i++) sim.stepFixed();
    sim.fireShot('left', { x: -155, y: 105 });
    for (let i = 0; i < 420; i++) sim.stepFixed();
    const snap = sim.getSnapshot();
    sim.destroy();
    return {
      turn: snap.hud.turnNumber,
      wind: snap.hud.wind,
      leftPct: snap.hud.leftIntegrityPct,
      rightPct: snap.hud.rightIntegrityPct,
      blockCount: snap.blocks.length,
    };
  };

  const runA = runSeeded();
  const runB = runSeeded();
  assert.deepEqual(runA, runB, 'Identical seed + inputs must produce bit-identical outcomes');
});

test('Phase 1: symmetric CCD on neutral structures, destroy() safety, and double-KO tiebreaker', () => {
  // Neutral shed sits at WORLD_WIDTH/2 with CAT_GROUND; BOTH Left and Right fast Sniper rounds must hit it via CCD!
  const checkSniperHitsNeutral = (team: 'left' | 'right') => {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      mirrorMode: true,
      enabledMaps: ['suburban_classic'],
      neutralStructureOverride: 'shed',
      powerUpsMode: 'standard',
      windMode: 'off',
    });
    for (let i = 0; i < 40; i++) sim.stepFixed();
    if (team === 'right') {
      const simAny = sim as unknown as { advanceTurn: () => void };
      simAny.advanceTurn();
    }
    const neutralBefore = sim
      .getSnapshot()
      .blocks.filter((b) => b.isNeutral)
      .reduce((acc, b) => acc + b.hp, 0);
    assert.ok(neutralBefore > 0, 'Neutral shed must have positive total HP');

    // Aim flat toward center shed from shooter origin
    const origin = sim.getActiveShooterOrigin();
    const target = sim.getSnapshot().blocks.find((b) => b.isNeutral && !b.isStatic)!;
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const len = Math.hypot(dx, dy);
    const pull = { x: -(dx / len) * 185, y: -(dy / len) * 185 };
    assert.equal(sim.fireShot(team, pull, 'sniper'), true);
    for (let i = 0; i < 90; i++) sim.stepFixed();

    const neutralAfter = sim
      .getSnapshot()
      .blocks.filter((b) => b.isNeutral)
      .reduce((acc, b) => acc + b.hp, 0);
    sim.destroy();
    const tickAfterDestroy = sim.getSnapshot().tick;
    sim.stepFixed();
    assert.equal(sim.getSnapshot().tick, tickAfterDestroy, 'destroy() must prevent subsequent stepFixed ticks');
    return neutralAfter < neutralBefore;
  };

  assert.equal(checkSniperHitsNeutral('left'), true, 'Left Sniper CCD must hit neutral center structure');
  assert.equal(checkSniperHitsNeutral('right'), true, 'Right Sniper CCD must hit neutral center structure');
});

test('Phase 1 (Wave 2A): Hybrid Fire burn/extinguish, Conductive Steel Grid, Chandelier hook drop & Cantilever overhang', () => {
  // 1. Cantilever overhang creak & snap thresholds + Load-Bearing classification
  let ticks = 0;
  let sawCreak = false;
  let sawSnap = false;
  for (let i = 0; i < 60; i++) {
    const res = evaluateCantileverOverhang(
      {
        w: 220,
        h: 22,
        angle: 0.18,
        fractureDepth: 0,
        material: 'wood',
        activeBelowJoints: 1,
        overhangTicks: ticks,
      },
      1 / 120
    );
    ticks = res.nextTicks;
    if (res.emitCreak) sawCreak = true;
    if (res.shouldSnap) {
      sawSnap = true;
      break;
    }
  }
  assert.equal(sawCreak, true, 'Overhanging slab must emit creak at 0.18s');
  assert.equal(sawSnap, true, 'Overhanging slab must snap at 0.36s');

  const lbMap = classifyLoadBearingBlocks([
    { id: 'col', team: 'left', x: 100, y: 200, w: 24, h: 120, material: 'brick', hp: 80, maxHp: 220 },
    { id: 'slab', team: 'left', x: 100, y: 129, w: 200, h: 22, material: 'wood', hp: 120, maxHp: 120 },
  ]);
  assert.equal(lbMap.get('col')?.loadBearing, true);
  assert.equal(lbMap.get('col')?.criticalWeak, true);

  // 2. Live Chandelier stays steady at idle, then drops & shatters when ceiling breaks!
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mansion_courtyard'],
    worldSeed: 'ELEM-TEST-1',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  const ch0 = sim.getSnapshot().blocks.find((b) => b.team === 'right' && b.propKind === 'chandelier');
  assert.ok(ch0, 'mansion_courtyard must have a ceiling-hung chandelier');

  // Verify loadBearing tags are populated in WorldSnapshot
  assert.ok(
    sim.getSnapshot().blocks.some((b) => b.loadBearing === true),
    'WorldSnapshot must expose loadBearing block classification'
  );

  // 3. Hybrid Fire: ignite a wood block, verify turn burn tick deals FIRE_TURN_DAMAGE, and duct_tape_repair extinguishes fires!
  const simAny = sim as unknown as {
    blocks: Map<string, { id: string; team: string; material: string; propKind?: string; hp: number; burning?: boolean }>;
    igniteBlock: (blk: unknown) => void;
    advanceTurn: () => void;
    releaseChandelierHook: (id: string) => void;
    triggerSteelElectricGrid: (origin: { x: number; y: number }, r: number) => void;
  };
  const rightWood = Array.from(simAny.blocks.values()).find(
    (b) => b.team === 'right' && b.material === 'wood' && b.propKind === undefined
  )!;
  assert.ok(rightWood);
  const hpBeforeFire = rightWood.hp;
  sim.drainEvents();
  simAny.igniteBlock(rightWood);
  assert.equal(sim.getSnapshot().blocks.find((b) => b.id === rightWood.id)?.burning, true);
  simAny.advanceTurn();
  assert.ok(
    rightWood.hp <= hpBeforeFire - FIRE_TURN_DAMAGE,
    `Burning block must lose >= ${FIRE_TURN_DAMAGE} HP on turn burn tick`
  );
  sim.triggerPowerUp('right', 'duct_tape_repair');
  assert.equal(
    sim.getSnapshot().blocks.find((b) => b.id === rightWood.id)?.burning,
    undefined,
    'Duct-Tape Repair must extinguish active fires on repaired house'
  );

  // Release chandelier hook -> drops under gravity!
  simAny.releaseChandelierHook(ch0.id);
  for (let i = 0; i < 40; i++) sim.stepFixed();
  const chAfter = sim.getSnapshot().blocks.find((b) => b.id === ch0.id);
  assert.ok(!chAfter || chAfter.y > ch0.y + 8, 'Released chandelier must plummet downward under gravity');
  sim.destroy();

  // 4. Conductive Steel Grid on steel fortress (bunker_attic has steel girders!)
  const steelSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['bunker_attic'],
    worldSeed: 'STEEL-GRID-1',
    powerUpsMode: 'off',
  });
  const steelBlk = steelSim.getSnapshot().blocks.find((b) => b.team === 'right' && b.material === 'steel');
  assert.ok(steelBlk, 'bunker_attic must contain steel girders');
  steelSim.drainEvents();
  (steelSim as unknown as { triggerSteelElectricGrid: (o: { x: number; y: number }, r: number) => void })
    .triggerSteelElectricGrid({ x: steelBlk.x, y: steelBlk.y }, 110);
  const gridEvts = steelSim.drainEvents();
  assert.ok(gridEvts.some((e) => e.type === 'steel_conduct'), 'Conductive Steel Grid must emit steel_conduct arc events');
  assert.ok(
    steelSim.getSnapshot().blocks.some((b) => b.electrified === true),
    'Shocked steel girders must set electrified=true in WorldSnapshot'
  );
  steelSim.destroy();
});

test('Phase 1 (Stability): zero idle self-destruction over 10-30s on procedural/tall/glass_facades seeds, calm couches & safe sleep-wake collapse', () => {
  assert.ok(
    (PROP_OVERRIDES.couch?.restitution ?? 1) <= 0.25,
    'Idle couch restitution must stay low (<=0.25) so couches never spontaneously jump/flip'
  );

  const stressCases = [
    {
      label: 'PROC-STRESS-11 (1200t, 0 mutators)',
      ticks: 1200,
      opts: {
        aiTeams: { left: false, right: false },
        worldMode: 'procedural' as const,
        worldSeed: 'PROC-STRESS-11',
      },
    },
    {
      label: 'PROC-STRESS-30 (1200t, glass_facades)',
      ticks: 1200,
      opts: {
        aiTeams: { left: false, right: false },
        worldMode: 'procedural' as const,
        worldSeed: 'PROC-STRESS-30',
        mutators: ['glass_facades' as const],
      },
    },
    {
      label: 'titan_skyscraper (3600t, plain)',
      ticks: 3600,
      opts: {
        aiTeams: { left: false, right: false },
        leftMapOverride: 'titan_skyscraper' as const,
        rightMapOverride: 'titan_skyscraper' as const,
        worldSeed: 'REGR-TITAN-PLAIN',
      },
    },
    {
      label: 'titan_skyscraper (3600t, glass_facades)',
      ticks: 3600,
      opts: {
        aiTeams: { left: false, right: false },
        leftMapOverride: 'titan_skyscraper' as const,
        rightMapOverride: 'titan_skyscraper' as const,
        worldSeed: 'REGR-TITAN-GF',
        mutators: ['glass_facades' as const],
      },
    },
    {
      label: 'mega_skyscraper (3600t, glass_facades)',
      ticks: 3600,
      opts: {
        aiTeams: { left: false, right: false },
        leftMapOverride: 'mega_skyscraper' as const,
        rightMapOverride: 'mega_skyscraper' as const,
        worldSeed: 'REGR-MEGA-GF',
        mutators: ['glass_facades' as const],
      },
    },
  ];

  for (const c of stressCases) {
    const sim = new NeighborhoodSimulation(c.opts);
    const start = sim.getSnapshot();
    let jointSnaps = 0;
    for (let t = 0; t < c.ticks; t++) {
      sim.stepFixed();
      for (const evt of sim.drainEvents()) {
        if (evt.type === 'joint_snap') jointSnaps += 1;
      }
    }
    const end = sim.getSnapshot();
    assert.equal(end.hud.leftIntegrityPct, 100, `${c.label}: left integrity must remain 100%`);
    assert.equal(end.hud.rightIntegrityPct, 100, `${c.label}: right integrity must remain 100%`);
    assert.equal(end.blocks.length, start.blocks.length, `${c.label}: zero blocks may break or vanish at idle`);
    assert.equal(
      end.neighbors.filter((n) => !n.alive).length,
      0,
      `${c.label}: zero neighbors may die at idle`
    );
    assert.equal(jointSnaps, 0, `${c.label}: zero idle joint_snap events allowed`);

    for (const blk of end.blocks) {
      if (blk.propKind === 'couch') {
        assert.ok(
          Math.abs(blk.angle) < 0.15,
          `${c.label}: couch ${blk.id} must not flip at idle (angle=${blk.angle.toFixed(3)})`
        );
      }
    }

    const simBlocks = Array.from(
      (sim as unknown as { blocks: Map<string, { isStatic?: boolean; body: { isSleeping: boolean } }> }).blocks.values()
    ).filter((b) => !b.isStatic);
    const sleepingCount = simBlocks.filter((b) => b.body.isSleeping).length;
    assert.ok(
      sleepingCount >= Math.floor(simBlocks.length * 0.75),
      `${c.label}: settled idle house must enter Matter.js sleep (${sleepingCount}/${simBlocks.length})`
    );
    sim.destroy();
  }

  // Sleep-wake collapse safety: breaking support under a sleeping house must wake its team while keeping the rival house asleep!
  const wakeSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mega_skyscraper',
    rightMapOverride: 'mega_skyscraper',
    worldSeed: 'WAKE-SAFETY-1',
    powerUpsMode: 'off',
  });
  for (let t = 0; t < 360; t++) wakeSim.stepFixed();
  const wakeAny = wakeSim as unknown as {
    blocks: Map<
      string,
      { id: string; team: string; isStatic?: boolean; propKind?: string; hp: number; body: { isSleeping: boolean; position: { x: number; y: number } } }
    >;
    damageBlock: (blk: unknown, dmg: number, pt?: { x: number; y: number }) => void;
  };
  const leftBefore = Array.from(wakeAny.blocks.values()).filter((b) => b.team === 'left' && !b.isStatic);
  const rightBefore = Array.from(wakeAny.blocks.values()).filter((b) => b.team === 'right' && !b.isStatic);
  assert.ok(rightBefore.every((b) => b.body.isSleeping), 'Right house must be fully asleep before hit');
  assert.ok(leftBefore.every((b) => b.body.isSleeping), 'Left house must be fully asleep before hit');

  // Destroy a right-house ground-floor column directly
  const rightGroundCol = rightBefore
    .filter((b) => b.propKind === undefined)
    .sort((a, b) => b.body.position.y - a.body.position.y)[0];
  assert.ok(rightGroundCol);
  wakeAny.damageBlock(rightGroundCol, rightGroundCol.hp + 999, rightGroundCol.body.position);

  const rightAwakeNow = Array.from(wakeAny.blocks.values()).filter(
    (b) => b.team === 'right' && !b.isStatic && !b.body.isSleeping
  ).length;
  const leftStillSleeping = Array.from(wakeAny.blocks.values()).filter(
    (b) => b.team === 'left' && !b.isStatic && b.body.isSleeping
  ).length;
  assert.ok(rightAwakeNow > 0, 'Destroying a right support column must immediately wake right-house blocks');
  assert.equal(
    leftStillSleeping,
    leftBefore.length,
    'Untouched opposite house must stay asleep when rival house is hit'
  );
  wakeSim.destroy();
});
