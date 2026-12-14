import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateExplosionEffect,
  calculateImpactDamage,
  calculateNeighborImpactDamage,
  calculateNeighborPinCrushDamage,
  CAMERA_MAX_ZOOM_MULT,
  CAMERA_MIN_ZOOM_MULT,
  clampCameraPanTarget,
  clampCameraZoomMult,
  closestPointOnOBB,
  computeAerodynamicAngularVelocity,
  computeBeamFracture,
  computeBlastOcclusionFactor,
  computeBumperBounce,
  computeCameraFocusTarget,
  computeJointStrain,
  computeMagnusForce,
  computePortalExit,
  computeZoomAroundPoint,
  computeShockwaveStep,
  computeAiPull,
  computeScreenSpaceSlingshotPull,
  computeSlingshotVelocity,
  computeStandingColumnTopY,
  computeSupportedWallpaperSpans,
  createSkySurprise,
  evaluateVictory,
  generateArenaGadgets,
  generateMysteryBoxLayout,
  getCatacowBounceBlast,
  hasStructuralSupportAt,
  MYSTERY_BOX_LAYOUT_ORDER,
  nextWindValue,
  pickNeighborhoodAnomaly,
  predictTrajectory,
  raycastSegmentAgainstOBB,
  resolveMatchWorldConfig,
  sanitizeEnabledMaps,
  selectMatchMaps,
} from './rules';
import {
  CLASSIC_PARTY_MAP_IDS,
  EPIC_TEMPLATE_MAP_IDS,
  getHouseBlueprint,
  getHouseMapSpec,
  getHouseWallpaperRects,
  HOUSE_MAP_ORDER,
} from './houseBlueprints';
import {
  ALL_LANDSCAPE_FEATURES,
  buildLandscapeFeatureBlocks,
  createSeededRng,
  FEATURED_WORLD_SEEDS,
  generateProceduralHouseSpec,
  normalizeWorldSeed,
  selectLandscapeFeature,
  selectProceduralBiome,
} from './proceduralWorld';
import { computeSpatialPan, SoundEngine } from './audio';
import { ParticlePool } from './particles';
import { NeighborhoodSimulation } from './simulation';
import {
  GROUND_Y,
  LEFT_HOUSE_X,
  MAX_PULL_DISTANCE,
  NEIGHBOR_MAX_HP,
  RIGHT_HOUSE_X,
  WEAPONS,
  WORLD_WIDTH,
} from './constants';

test('slingshot velocity rejects tiny pulls and clamps maximum pull', () => {
  const tiny = computeSlingshotVelocity({ x: -5, y: 4 }, 'cow');
  assert.equal(tiny.valid, false);
  assert.equal(tiny.powerRatio, 0);

  const huge = computeSlingshotVelocity({ x: -400, y: 300 }, 'cannon');
  assert.equal(huge.valid, true);
  assert.equal(huge.powerRatio, 1);
  assert.ok(huge.velocity.x > 0, 'pulling left should launch right');
  assert.ok(huge.velocity.y < 0, 'pulling down should launch upward');
});

test('trajectory prediction curves downward under gravity and drifts with wind', () => {
  const origin = { x: 400, y: 600 };
  const velocity = { x: 18, y: -18 };
  const calm = predictTrajectory(origin, velocity, 0, 30, 1 / 60);
  const tailwind = predictTrajectory(origin, velocity, 8, 30, 1 / 60);

  assert.equal(calm.length, 30);
  assert.ok(calm[5].y < origin.y, 'initial arc rises upward');
  assert.ok(tailwind[29].x > calm[29].x, 'positive wind pushes shot further right');
});

test('impact damage ignores resting contacts and scales with speed & material resistance', () => {
  assert.equal(calculateImpactDamage(1.8, 5, 1.0), 0);
  const woodDmg = calculateImpactDamage(12, 6, 1.0);
  const glassDmg = calculateImpactDamage(12, 6, 0.55);
  const brickDmg = calculateImpactDamage(12, 6, 1.45);
  assert.ok(glassDmg > woodDmg && woodDmg > brickDmg, 'glass takes more damage than wood, wood more than brick');
});

test('explosion effect falls off smoothly to zero at radius boundary', () => {
  const center = calculateExplosionEffect(0, 150, 80, 0.3);
  const mid = calculateExplosionEffect(75, 150, 80, 0.3);
  const edge = calculateExplosionEffect(150, 150, 80, 0.3);

  assert.equal(center.damage, 80);
  assert.ok(mid.damage > 0 && mid.damage < 80);
  assert.equal(edge.damage, 0);
  assert.equal(edge.forceMagnitude, 0);
});

test('victory condition triggers only when all opposing neighbors are eliminated', () => {
  assert.equal(
    evaluateVictory([
      { team: 'left', alive: true },
      { team: 'right', alive: true },
    ]),
    null
  );
  assert.equal(
    evaluateVictory([
      { team: 'left', alive: true },
      { team: 'right', alive: false },
    ]),
    'left'
  );
  assert.equal(
    evaluateVictory([
      { team: 'left', alive: false },
      { team: 'right', alive: true },
    ]),
    'right'
  );
});

test('wind stays smoothly bounded within [-9, 9]', () => {
  for (let i = 0; i <= 10; i++) {
    const w = nextWindValue(8.5, i / 10);
    assert.ok(w >= -9 && w <= 9);
  }
});

test('AI pull stays clamped within slingshot max pull and fires toward target', () => {
  const pull = computeAiPull({ x: RIGHT_HOUSE_X, y: 880 }, { x: LEFT_HOUSE_X, y: 900 }, 2, 'cow', 0.5);
  assert.ok(Math.hypot(pull.x, pull.y) <= MAX_PULL_DISTANCE + 0.01);
  assert.ok(pull.x > 0, 'right shooter pulls right (+x) to fire left (-x)');
});

test('map roster sanitizer and mirror mode selector enforce roster & symmetry rules', () => {
  assert.deepEqual(sanitizeEnabledMaps([]), HOUSE_MAP_ORDER);
  assert.deepEqual(sanitizeEnabledMaps(['citadel', 'pagoda', 'citadel']), ['pagoda', 'citadel']);

  // Mirror mode ON -> both houses always match & stay inside enabled roster
  for (let i = 0; i < 20; i++) {
    const picked = selectMatchMaps(['pagoda', 'citadel'], true, () => (i * 0.17) % 1);
    assert.equal(picked.leftMapId, picked.rightMapId, 'Mirror mode must assign identical map to both houses');
    assert.ok(picked.leftMapId === 'pagoda' || picked.leftMapId === 'citadel', 'Must only select enabled maps');
  }

  // Mirror mode OFF with >= 2 enabled maps -> distinct houses from enabled roster
  for (let i = 0; i < 20; i++) {
    const picked = selectMatchMaps(['treehouse', 'galleon', 'observatory'], false, () => (i * 0.29) % 1);
    assert.notEqual(picked.leftMapId, picked.rightMapId, 'Asymmetric mode should pick two different maps when >=2 enabled');
    assert.ok(['treehouse', 'galleon', 'observatory'].includes(picked.leftMapId));
    assert.ok(['treehouse', 'galleon', 'observatory'].includes(picked.rightMapId));
  }

  // Single enabled map gracefully applies to both sides even when Mirror Mode is OFF
  const single = selectMatchMaps(['citadel'], false);
  assert.equal(single.leftMapId, 'citadel');
  assert.equal(single.rightMapId, 'citadel');
});

test('all 20 maps (4 Classic Party + 16 Epic Landmarks) remain 100% stable with 6 family neighbors after settling 180 physics ticks', () => {
  assert.equal(CLASSIC_PARTY_MAP_IDS.length, 4);
  assert.equal(EPIC_TEMPLATE_MAP_IDS.length, 16);
  assert.equal(HOUSE_MAP_ORDER.length, 20);
  assert.ok(getHouseMapSpec('grand_cathedral').footprintWidth >= 820, 'grand_cathedral should span >=820px wide');
  assert.ok(getHouseMapSpec('hanging_gardens').footprintWidth >= 860, 'hanging_gardens should span >=860px wide');
  assert.ok(getHouseMapSpec('clockwork_opera').footprintWidth >= 800, 'clockwork_opera should span >=800px wide');
  assert.ok(getHouseMapSpec('grand_palace').footprintWidth >= 900, 'grand_palace should be >=900px wide');
  assert.ok(getHouseMapSpec('titan_skyscraper').footprintHeight >= 1700, 'titan_skyscraper should tower >=1700px tall');
  assert.ok(getHouseMapSpec('colossal_citadel').footprintWidth >= 1360, 'colossal_citadel should span >=1360px wide');
  assert.ok(getHouseMapSpec('cliffside_village').footprintWidth >= 1300, 'cliffside_village should span >=1300px wide');
  assert.ok(getHouseMapSpec('mega_skyscraper').footprintHeight >= 2050, 'mega_skyscraper should tower >=2050px tall');
  for (const mapId of HOUSE_MAP_ORDER) {
    const spec = getHouseMapSpec(mapId);
    const isClassic = CLASSIC_PARTY_MAP_IDS.includes(mapId);
    if (isClassic) {
      assert.ok(spec.footprintWidth >= 400, `${mapId} Classic Party map should span >=400px, got ${spec.footprintWidth}`);
      assert.ok(spec.footprintHeight >= 440, `${mapId} Classic Party map should tower >=440px, got ${spec.footprintHeight}`);
    } else {
      assert.ok(spec.footprintWidth >= 560, `${mapId} should be a substantial structure (>=560px), got ${spec.footprintWidth}`);
      assert.ok(spec.footprintHeight >= 870, `${mapId} should be a towering structure (>=870px), got ${spec.footprintHeight}`);
    }

    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      mirrorMode: true,
      enabledMaps: [mapId],
    });
    for (let i = 0; i < 180; i++) {
      sim.stepFixed();
    }
    const snap = sim.getSnapshot();
    assert.equal(snap.hud.leftMapId, mapId);
    assert.equal(snap.hud.rightMapId, mapId);
    assert.equal(snap.hud.mirrorMode, true);
    assert.equal(snap.hud.leftIntegrityPct, 100, `Maple House (${mapId}) should stand 100% intact`);
    assert.equal(snap.hud.rightIntegrityPct, 100, `Oak House (${mapId}) should stand 100% intact`);
    assert.equal(snap.hud.leftNeighbors.filter((n) => n.alive).length, 6, `${mapId} left should have 6 alive neighbors`);
    assert.equal(snap.hud.rightNeighbors.filter((n) => n.alive).length, 6, `${mapId} right should have 6 alive neighbors`);
    sim.destroy();
  }
});

test('firing a shot transitions phase to flying and spawns projectile', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
  });
  const fired = sim.fireShot('left', { x: -120, y: 95 }, 'cannon');
  assert.equal(fired, true);
  const snap = sim.getSnapshot();
  assert.equal(snap.hud.phase, 'flying');
  assert.equal(snap.projectiles.length, 1);

  // Mid-air ability splits Triple Cannon into 3!
  const split = sim.triggerActiveAbility('left');
  assert.equal(split, true);
  const afterSplit = sim.getSnapshot();
  assert.equal(afterSplit.projectiles.length, 3);
});

test('ground-floor shot exits all 6 colossal houses cleanly without damaging own house', () => {
  for (const mapId of HOUSE_MAP_ORDER) {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      mirrorMode: true,
      enabledMaps: [mapId],
    });
    for (let i = 0; i < 120; i++) sim.stepFixed();
    const fired = sim.fireShot('left', { x: -148, y: 112 }, 'cow');
    assert.equal(fired, true);
    // Step 0.8s so projectile clears the colossal 800px house cleanly and sails over the street
    for (let i = 0; i < 96; i++) sim.stepFixed();
    const snap = sim.getSnapshot();
    assert.equal(snap.hud.leftIntegrityPct, 100, `Maple House (${mapId}) should not be damaged by its own exiting shot`);
    assert.ok(
      snap.projectiles.length > 0 && snap.projectiles[0].x > LEFT_HOUSE_X + 380,
      `Projectile from ${mapId} should sail cleanly across street`
    );
  }
});

test('Catacow triggers mini-explosions on bounce 1 (MOO-POP!) and bounce 2 (MOO-BOOM!) then blows up on 3rd impact (MEGA MOO-BOOM!)', () => {
  const b1 = getCatacowBounceBlast(1);
  const b2 = getCatacowBounceBlast(2);
  const b3 = getCatacowBounceBlast(3);
  assert.equal(b1.isFinal, false);
  assert.equal(b1.label, 'MOO-POP!');
  assert.equal(b2.isFinal, false);
  assert.equal(b2.label, 'MOO-BOOM!');
  assert.equal(b3.isFinal, true);
  assert.equal(b3.label, 'MEGA MOO-BOOM!');
  assert.ok(b3.damage > b2.damage && b2.damage > b1.damage);

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  // Medium-low lob across the open street so the cow bounces 3 times cleanly (and has no mid-air click ability)
  assert.equal(sim.fireShot('left', { x: -108, y: 58 }, 'cow'), true);
  assert.equal(sim.getSnapshot(1).hud.canTriggerAbility, false, 'Catacow must not have a mid-air click ability');
  assert.equal(sim.triggerActiveAbility('left'), false, 'Clicking mid-air with Catacow must do nothing');

  const cowBlastLabels: string[] = [];
  for (let i = 0; i < 620; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'explosion' && evt.weapon === 'cow' && evt.text) {
        cowBlastLabels.push(evt.text);
      }
    }
    if (cowBlastLabels.includes('MEGA MOO-BOOM!')) break;
  }

  assert.ok(cowBlastLabels.includes('MOO-POP!'), `Expected 1st bounce mini-boom MOO-POP!, got ${cowBlastLabels.join(', ')}`);
  assert.ok(cowBlastLabels.includes('MOO-BOOM!'), `Expected 2nd bounce mini-boom MOO-BOOM!, got ${cowBlastLabels.join(', ')}`);
  assert.ok(
    cowBlastLabels.includes('MEGA MOO-BOOM!'),
    `Expected 3rd bounce full detonation MEGA MOO-BOOM!, got ${cowBlastLabels.join(', ')}`
  );
});

test('death bird supports multiple mid-air flaps and explodes on impact', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['pagoda'],
    worldSeed: 'BIRD-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -115, y: 95 }, 'bird'), true);
  for (let i = 0; i < 45; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);
  for (let i = 0; i < 25; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  let sawBirdBoom = false;
  for (let i = 0; i < 420; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'explosion' && evt.weapon === 'bird') sawBirdBoom = true;
    }
    if (sawBirdBoom) break;
  }
  assert.equal(sawBirdBoom, true, 'Death Bird should explode on impact after flapping');
});

test('triple cannon splits into 3 explosive shells mid-air and early splits exit own house cleanly', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['observatory'],
    worldSeed: 'CANNON-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -118, y: 102 }, 'cannon'), true);
  // Split early (after just 10 ticks, while still inside Maple House!)
  for (let i = 0; i < 10; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  for (let i = 0; i < 70; i++) sim.stepFixed();
  const snap = sim.getSnapshot(1);
  assert.equal(snap.projectiles.length, 3, 'Triple Cannon should split into 3 active shells');
  assert.equal(snap.hud.leftIntegrityPct, 100, 'Early Triple Cannon split must exit own house cleanly without self-damage');
});

test('fireworks turbo boost flies straight and explodes on impact', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['observatory'],
    worldSeed: 'FIREWORK-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -118, y: 102 }, 'firework'), true);
  for (let i = 0; i < 70; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  let sawFireworkBoom = false;
  for (let i = 0; i < 360; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'explosion' && evt.weapon === 'firework') sawFireworkBoom = true;
    }
    if (sawFireworkBoom) break;
  }
  assert.equal(sawFireworkBoom, true, 'Boosted Fireworks rocket should explode on impact');
});

test('banana bomb splits into 5 hyper-bouncy mini-bananas that chain-explode', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mansion'],
    worldSeed: 'BANANA-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -120, y: 105 }, 'banana'), true);
  for (let i = 0; i < 80; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  const afterSplit = sim.getSnapshot(1);
  assert.equal(afterSplit.projectiles.length, 5, 'Banana Bomb should burst into 5 mini-bananas');

  let miniExplosions = 0;
  for (let i = 0; i < 340; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'explosion' && evt.weapon === 'banana') miniExplosions++;
    }
  }
  assert.ok(miniExplosions >= 3, `Expected mini-bananas to detonate, got ${miniExplosions}`);
});

test('holy hand grenade settles, sings Hallelujah, then unleashes a colossal explosion', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['galleon'],
    worldSeed: 'HOLY-1001',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -116, y: 105 }, 'holy'), true);
  let sawChoir = false;
  let sawHolyBoom = false;
  for (let i = 0; i < 680; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'hallelujah') sawChoir = true;
      if (evt.type === 'explosion' && evt.weapon === 'holy') sawHolyBoom = true;
    }
    if (sawChoir && sawHolyBoom) break;
  }
  assert.equal(sawChoir, true, 'Holy Hand Grenade should sing Hallelujah before detonating');
  assert.equal(sawHolyBoom, true, 'Holy Hand Grenade should explode after singing Hallelujah');
});

test('concrete donkey target flare summons giant stone donkey that smashes through creative house floors and detonates TNT kegs', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['galleon'],
    worldSeed: 'DONKEY-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  const donkeyPull = computeAiPull(
    sim.getActiveShooterOrigin(),
    { x: RIGHT_HOUSE_X - 80, y: 820 },
    sim.getSnapshot(1).hud.wind,
    'donkey',
    0.5
  );
  assert.equal(sim.fireShot('left', donkeyPull, 'donkey'), true);
  let sawDonkeyCall = false;
  let smashCount = 0;
  let sawFinalQuake = false;
  let postQuakeTicks = 0;
  for (let i = 0; i < 940; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'donkey_call') sawDonkeyCall = true;
      if (evt.type === 'donkey_smash') smashCount++;
      if (evt.type === 'explosion' && evt.weapon === 'donkey' && evt.text === 'DONKEY QUAKE!') {
        sawFinalQuake = true;
      }
    }
    if (sawFinalQuake) {
      postQuakeTicks++;
      // Let propagating shockwave + sizzling TNT fuses finish resolving
      if (postQuakeTicks >= 60) break;
    }
  }
  const snap = sim.getSnapshot(1);
  assert.equal(sawDonkeyCall, true, 'Target flare should summon Concrete Donkey');
  assert.ok(smashCount >= 2, `Concrete Donkey should smash floors multiple times, got ${smashCount}`);
  assert.equal(sawFinalQuake, true, 'Concrete Donkey should end in a final Donkey Quake');
  assert.ok(snap.hud.rightIntegrityPct < 94, `Expected heavy house destruction from Concrete Donkey, got ${snap.hud.rightIntegrityPct}%`);
});

test('destroying a TNT barrel prop triggers a secondary TNT KABOOM chain explosion', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['galleon'],
    worldSeed: 'GALL-1001',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  // Aim a Holy Hand Grenade straight into Oak Galleon's front gun-deck TNT powder keg!
  const holyPull = computeAiPull(
    sim.getActiveShooterOrigin(),
    { x: RIGHT_HOUSE_X - 285, y: 1290 },
    sim.getSnapshot(1).hud.wind,
    'holy',
    0.5
  );
  assert.equal(sim.fireShot('left', holyPull, 'holy'), true);

  let igniteTick = -1;
  let kaboomTick = -1;
  for (let i = 0; i < 900; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'tnt_ignite' && igniteTick === -1) {
        igniteTick = i;
      }
      if (evt.type === 'explosion' && evt.text === 'TNT KABOOM!' && kaboomTick === -1) {
        kaboomTick = i;
      }
    }
    if (kaboomTick !== -1) break;
  }
  assert.ok(igniteTick >= 0, 'Expected TNT barrel to ignite a sizzling fuse (tnt_ignite) before detonating');
  assert.ok(kaboomTick > igniteTick, `Expected staggered TNT KABOOM! (${kaboomTick}) after tnt_ignite (${igniteTick})`);
});

test('neighbor crush & fall-slam rules ignore gentle bumps but deal lethal crush & fall damage', () => {
  // Resting / gentle jostle deals 0 damage
  assert.equal(calculateNeighborImpactDamage(1.8, 6, false, false), 0);
  assert.equal(calculateNeighborImpactDamage(2.0, 6, true, false), 0);
  assert.equal(calculateNeighborImpactDamage(3.2, 6, false, true), 0);

  // Overhead falling beam crush deals heavy lethal damage (> normal side bump)
  const sideBump = calculateNeighborImpactDamage(5.5, 8, false, false);
  const overheadCrush = calculateNeighborImpactDamage(5.5, 8, true, false);
  assert.ok(overheadCrush > sideBump * 1.4, 'Overhead falling beam crush should be far deadlier than side bump');
  assert.ok(overheadCrush >= NEIGHBOR_MAX_HP, `Heavy beam falling at speed 5.5 should 1-hit crush a ${NEIGHBOR_MAX_HP} HP neighbor, got ${overheadCrush}`);

  // High-story fall slam onto the ground deals solid fall damage
  const fallSlam = calculateNeighborImpactDamage(7.8, 10, false, true);
  assert.ok(fallSlam >= 25, `Multi-story fall slam should deal >= 25 HP, got ${fallSlam}`);
});

test('neighbors have punchy 60 HP and die fast to direct blasts while colossal houses keep substantial standing structure', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['galleon'],
    worldSeed: 'GALLEON-KO-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  const initial = sim.getSnapshot(1);
  assert.equal(initial.hud.rightNeighbors[0].maxHp, NEIGHBOR_MAX_HP);
  assert.equal(initial.hud.rightNeighbors[0].hp, NEIGHBOR_MAX_HP);
  sim.drainEvents();

  // Lob a wind-compensated Holy Hand Grenade directly into Oak House — should rapidly KO at least one neighbor while leaving plenty of hull intact
  const rightTarget = initial.neighbors.find((n) => n.team === 'right' && n.alive)!;
  const pull = computeAiPull(
    sim.getActiveShooterOrigin(),
    { x: rightTarget.x, y: rightTarget.y - 16 },
    initial.hud.wind,
    'holy',
    0.5
  );
  assert.equal(sim.fireShot('left', pull, 'holy'), true);
  let koEvents = 0;
  for (let i = 0; i < 900; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'ko') koEvents++;
    }
  }
  const after = sim.getSnapshot(1);
  assert.ok(koEvents >= 1, `Expected at least 1 neighbor KO from a direct blast + TNT, got ${koEvents}`);
  assert.ok(
    after.hud.rightIntegrityPct >= 45,
    `Expected colossal house to keep substantial standing structure rather than vaporizing, got ${after.hud.rightIntegrityPct}%`
  );
});

test('OBB closest-point math and structural blast shielding attenuate blasts behind brick walls more than wood or glass', () => {
  const cp = closestPointOnOBB({ x: 200, y: 500 }, { x: 100, y: 500 }, 80, 20, 0);
  assert.equal(cp.x, 140);
  assert.equal(cp.y, 500);

  const origin = { x: 100, y: 500 };
  const target = { x: 300, y: 500 };

  const clearFactor = computeBlastOcclusionFactor(origin, target, []);
  assert.equal(clearFactor, 1.0);

  const behindGlass = computeBlastOcclusionFactor(origin, target, [
    { id: 'g1', x: 200, y: 500, w: 14, h: 90, angle: 0, material: 'glass' },
  ]);
  const behindWood = computeBlastOcclusionFactor(origin, target, [
    { id: 'w1', x: 200, y: 500, w: 22, h: 90, angle: 0, material: 'wood' },
  ]);
  const behindBrick = computeBlastOcclusionFactor(origin, target, [
    { id: 'b1', x: 200, y: 500, w: 26, h: 90, angle: 0, material: 'brick' },
  ]);

  assert.ok(behindGlass < 1.0 && behindGlass > behindWood, 'Glass should slightly attenuate less than wood');
  assert.ok(behindWood > behindBrick, 'Brick wall should shield blasts much better than wood');
});

test('computeBeamFracture splits long beams cleanly into two rigid sub-beams with buckle spin and rejects short blocks', () => {
  assert.equal(
    computeBeamFracture(
      { x: 500, y: 600, w: 48, h: 24, angle: 0, vx: 0, vy: 0, angularVelocity: 0 },
      { x: 505, y: 600 }
    ),
    null,
    'Short blocks should not fracture into sub-beams'
  );

  const split = computeBeamFracture(
    { x: 500, y: 600, w: 180, h: 20, angle: 0, vx: 0, vy: 0, angularVelocity: 0 },
    { x: 520, y: 600 }
  );
  assert.ok(split !== null, 'Long 180x20 beam should fracture into two rigid sub-beams');
  const [first, second] = split;
  assert.ok(first.w >= 34 && second.w >= 34);
  assert.ok(Math.abs(first.w + second.w + 4 - 180) < 0.01, 'Sub-beams + 4px kerf should equal original length');
  assert.equal(first.fractureSide, 'end');
  assert.equal(second.fractureSide, 'start');
  assert.ok(first.angularVelocity * second.angularVelocity < 0, 'Sub-beams should buckle with opposite angular velocity');
});

test('Magnus spin lift and aerodynamic weathercocking steer spinning & fin-stabilized projectiles realistically', () => {
  // Moving right (+vx) with backspin (negative angularVel in screen Y-down coords) produces upward lift (-fy)
  const lift = computeMagnusForce(18, 0, -0.35, 18, 4);
  assert.ok(lift.y < 0, `Backspin moving right should generate upward Magnus lift (-y), got ${lift.y}`);

  // Rocket nose (-y in local space => noseOffset = +PI/2) moving diagonally down-right should pitch toward flight angle
  const nextAngVel = computeAerodynamicAngularVelocity(16, 8, 0, 0, Math.PI / 2);
  assert.ok(nextAngVel > 0, 'Rocket pitched straight up while moving down-right should pitch clockwise (+angularVel) toward velocity');
});

test('dynamic physics destruction cleaves glass windows, snaps structural beams, and spawns colliding rigid-body rubble', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  // Fire Babzooka directly into Oak Treehouse's glass window & timber beams!
  const shotPull = computeAiPull(
    sim.getActiveShooterOrigin(),
    { x: RIGHT_HOUSE_X - 210, y: 1260 },
    sim.getSnapshot(1).hud.wind,
    'babzooka',
    0.5
  );
  assert.equal(sim.fireShot('left', shotPull, 'babzooka'), true);

  let sawBeamOrBreak = false;
  let sawGlassCleaveOrShatter = false;
  let maxDebrisSeen = 0;
  for (let i = 0; i < 420; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'beam_snap' || evt.type === 'wood_break' || evt.type === 'brick_break') {
        sawBeamOrBreak = true;
      }
      if (evt.type === 'glass_cleave' || evt.type === 'shatter') {
        sawGlassCleaveOrShatter = true;
      }
    }
    const curDebris = sim.getSnapshot(1).debris.length;
    if (curDebris > maxDebrisSeen) {
      maxDebrisSeen = curDebris;
    }
  }

  assert.equal(sawBeamOrBreak, true, 'Expected structural beam fracture or break on multi-shell impact');
  assert.ok(
    sawGlassCleaveOrShatter || maxDebrisSeen > 0,
    'Expected glass cleave/shatter or active colliding rigid-body rubble'
  );
  assert.ok(maxDebrisSeen > 0, `Expected colliding rigid-body debris chunks during destruction, got ${maxDebrisSeen}`);
});

test('Toddler Sniper flies along a near-flat laser line and pierces wooden house walls across the street', () => {
  const origin = { x: 800, y: 1200 };
  const vel = { x: 42, y: -3 };
  const standardArc = predictTrajectory(origin, vel, 4, 28, 1 / 60, 'cow');
  const sniperArc = predictTrajectory(origin, vel, 4, 28, 1 / 60, 'sniper');
  assert.ok(
    sniperArc[27].y < standardArc[27].y - 120,
    'Sniper round with 0.06 gravityScale should stay dramatically flatter than standard arc'
  );

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  // Aim a crisp near-horizontal sniper shot straight across into Oak House's wooden walls
  assert.equal(sim.fireShot('left', { x: -175, y: 16 }, 'sniper'), true);
  assert.equal(sim.getSnapshot(1).hud.canTriggerAbility, false, 'Toddler Sniper is pure-aim and has no click ability');
  for (let i = 0; i < 20; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), false, 'Clicking mid-air with Toddler Sniper must do nothing');

  let sawSniperPierce = false;
  let sawOakDamage = false;
  for (let i = 0; i < 220; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'sniper_pierce' || evt.type === 'glass_cleave') {
        sawSniperPierce = true;
      }
    }
    if (sim.getSnapshot(1).hud.rightIntegrityPct < 100) {
      sawOakDamage = true;
    }
  }
  assert.equal(sawSniperPierce, true, 'Toddler Sniper should pierce wood/glass walls on impact');
  assert.equal(sawOakDamage, true, 'Toddler Sniper should damage Oak House across the street');
});

test('Stone Boulder and Babzooka fire, trigger mid-air specials, and smash rival structures', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['pagoda'],
    forceRollingBoulders: false,
    worldSeed: 'BOULDER-TEST-1',
    landscapeFeatureOverride: 'open_meadow',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  // 1. Stone Boulder
  assert.equal(sim.fireShot('left', { x: -162, y: 108 }, 'boulder'), true);
  for (let i = 0; i < 95; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true, 'Boulder Meteor Slam should trigger mid-air');
  let sawBoulderCrush = false;
  for (let i = 0; i < 720; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'boulder_crush' || evt.type === 'wood_break') sawBoulderCrush = true;
    }
    if (sim.getSnapshot(1).hud.phase === 'aiming') break;
  }
  assert.equal(sawBoulderCrush, true, 'Boulder should crush blocks on impact');

  // 2. Babzooka (pure-aim low-drop rocket, no click ability)
  const nextTeam = sim.getSnapshot(1).hud.activeTeam;
  const pullDir = nextTeam === 'left' ? -1 : 1;
  assert.equal(sim.fireShot(nextTeam, { x: pullDir * 168, y: 48 }, 'babzooka'), true);
  assert.equal(sim.getSnapshot(1).hud.canTriggerAbility, false, 'Babzooka has no mid-air click ability');
  for (let i = 0; i < 24; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility(nextTeam), false, 'Clicking mid-air with Babzooka must do nothing');
  let sawBabzookaBoom = false;
  for (let i = 0; i < 360; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'explosion' && evt.weapon === 'babzooka') sawBabzookaBoom = true;
    }
    if (sawBabzookaBoom) break;
  }
  assert.equal(sawBabzookaBoom, true, 'Babzooka warhead should detonate with a heavy blast');
});

test('CCD raycastSegmentAgainstOBB detects thin & rotated walls accurately with entry fraction and normal', () => {
  // Fast bullet sweeping across a thin 12px glass pane at x=500
  const hit = raycastSegmentAgainstOBB(
    { x: 400, y: 500 },
    { x: 600, y: 500 },
    { x: 500, y: 500 },
    12,
    90,
    0,
    4
  );
  assert.ok(hit !== null, 'Supersonic segment must not tunnel through 12px thin wall');
  assert.ok(Math.abs(hit.point.x - 490) < 0.01, `Expected entry at x=490 (500 - 6 - 4), got ${hit.point.x}`);
  assert.ok(hit.normal.x < -0.99 && Math.abs(hit.normal.y) < 0.01, 'Outward normal should point left (-1, 0)');

  // 45-degree rotated roof beam hit
  const rotHit = raycastSegmentAgainstOBB(
    { x: 300, y: 200 },
    { x: 500, y: 400 },
    { x: 400, y: 300 },
    120,
    18,
    -Math.PI / 4,
    2
  );
  assert.ok(rotHit !== null, 'Segment should intersect 45-degree rotated beam');
  assert.ok(rotHit.t > 0.3 && rotHit.t < 0.6, `Expected mid-segment entry t, got ${rotHit.t}`);

  // Clear miss above the wall
  const miss = raycastSegmentAgainstOBB(
    { x: 400, y: 300 },
    { x: 600, y: 300 },
    { x: 500, y: 500 },
    12,
    90,
    0,
    4
  );
  assert.equal(miss, null, 'Segment well above wall should return null');
});

test('computeJointStrain preserves resting deadzone and ruptures under pure bending or combined shear', () => {
  // Within resting deadzone -> 0 strain
  const resting = computeJointStrain(0.45, 0.012, 8.0, 0.24);
  assert.equal(resting.totalStrain, 0);
  assert.equal(resting.ruptured, false);

  // Pure rotational bending past maxAngleRad -> ruptures even with zero tensile stretch
  const bent = computeJointStrain(0.2, 0.28, 8.0, 0.24);
  assert.equal(bent.ruptured, true, 'Excessive bending angle should rupture torque-carrying joint');
  assert.ok(bent.bendingStrain > 1.0);

  // Combined moderate stretch + moderate tilt -> ruptures via Euclidean strain envelope
  const combined = computeJointStrain(6.8, 0.21, 8.0, 0.24);
  assert.equal(combined.ruptured, true, 'Combined shear/tension + bending should snap overloaded joint');
});

test('2-stage computeBeamFracture cascades long beams twice (depth 0 -> 1 -> 2) and stops at depth 2', () => {
  const stage1 = computeBeamFracture(
    { x: 500, y: 600, w: 220, h: 20, angle: 0, vx: 0, vy: 0, angularVelocity: 0 },
    { x: 500, y: 600 },
    0
  );
  assert.ok(stage1 !== null, '220px beam at depth 0 should split into two ~108px pieces');
  const [pieceA] = stage1;
  assert.ok(pieceA.w >= 100 && pieceA.w <= 112);

  const stage2 = computeBeamFracture(
    { x: pieceA.x, y: pieceA.y, w: pieceA.w, h: pieceA.h, angle: pieceA.angle, vx: 0, vy: 0, angularVelocity: 0 },
    { x: pieceA.x, y: pieceA.y },
    1
  );
  assert.ok(stage2 !== null, '108px sub-beam at depth 1 should cascade-split into two ~52px pieces');
  assert.ok(stage2[0].w >= 45 && stage2[1].w >= 45);

  const stage3 = computeBeamFracture(
    { x: stage2[0].x, y: stage2[0].y, w: 120, h: 18, angle: 0, vx: 0, vy: 0, angularVelocity: 0 },
    { x: stage2[0].x, y: stage2[0].y },
    2
  );
  assert.equal(stage3, null, 'Fracture depth 2 must cap further cascading splits');
});

test('computeShockwaveStep and live explosions emit expanding finite-speed pressure shockwaves', () => {
  const s1 = computeShockwaveStep(100, 320, 1850, 0.05);
  assert.equal(s1.prevRadius, 100);
  assert.ok(Math.abs(s1.nextRadius - 192.5) < 0.01);
  assert.equal(s1.finished, false);

  const s2 = computeShockwaveStep(280, 320, 1850, 0.05);
  assert.equal(s2.nextRadius, 320);
  assert.equal(s2.finished, true);

  // Live simulation check: Babzooka detonation emits a propagating shockwave in snapshot that expands over ticks
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['galleon'],
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -158, y: 84 }, 'babzooka'), true);
  let sawShockwave = false;
  let initialRadius = 0;
  let expandedRadius = 0;
  for (let i = 0; i < 420; i++) {
    sim.stepFixed();
    const snap = sim.getSnapshot(1);
    if (snap.shockwaves.length > 0) {
      const r = snap.shockwaves[0].radius;
      if (!sawShockwave) {
        sawShockwave = true;
        initialRadius = r;
      } else if (r > expandedRadius) {
        expandedRadius = r;
      }
    }
    if (sawShockwave && expandedRadius > initialRadius + 30) break;
  }
  assert.equal(sawShockwave, true, 'Detonation should spawn an active propagating blast shockwave');
  assert.ok(
    expandedRadius > initialRadius + 30,
    `Shockwave wavefront should expand outward over ticks (initial ${initialRadius}, expanded ${expandedRadius})`
  );
});

test('audio engine: stereo world-X spatial panning, mute toggling, and safe playback across all sound events', () => {
  // 1. World-X stereo panning maps left, center, and right symmetrically and clamps safely
  assert.ok(computeSpatialPan(0) < -0.7, 'Far left of street should pan firmly left');
  assert.ok(computeSpatialPan(0) >= -0.76, 'Panning should stay within comfortable [-0.76, 0.76] range');
  assert.ok(Math.abs(computeSpatialPan(1840, 3680)) < 0.001, 'Street center should pan dead-center');
  assert.ok(computeSpatialPan(3680, 3680) > 0.7 && computeSpatialPan(3680, 3680) <= 0.76, 'Far right should pan firmly right');
  assert.equal(computeSpatialPan(Number.NaN), 0, 'Non-finite coordinates must safely center pan');

  // 2. Mute toggle state management
  const sound = new SoundEngine();
  assert.equal(sound.isMuted(), false);
  assert.equal(sound.toggleMute(), true);
  assert.equal(sound.isMuted(), true);
  sound.setMuted(false);
  assert.equal(sound.isMuted(), false);

  // 3. Headless playback across stretch + all SimEvent sound triggers never throws
  sound.playStretch(0.65);
  const sampleEvents = [
    { type: 'shot_fired', x: 600, y: 800, weapon: 'cow' },
    { type: 'shot_fired', x: 600, y: 800, weapon: 'sniper' },
    { type: 'shot_fired', x: 600, y: 800, weapon: 'cannon' },
    { type: 'shot_fired', x: 600, y: 800, weapon: 'boulder' },
    { type: 'shot_fired', x: 600, y: 800, weapon: 'babzooka' },
    { type: 'shot_fired', x: 600, y: 800, weapon: 'bird' },
    { type: 'explosion', x: 2800, y: 900, intensity: 1.2, weapon: 'cannon' },
    { type: 'moo', x: 2600, y: 850 },
    { type: 'sniper_fire', x: 700, y: 780 },
    { type: 'sniper_pierce', x: 2500, y: 800 },
    { type: 'shatter', x: 2700, y: 820 },
    { type: 'glass_cleave', x: 2750, y: 820 },
    { type: 'wood_break', x: 2750, y: 860 },
    { type: 'beam_snap', x: 2750, y: 860 },
    { type: 'brick_break', x: 2750, y: 900 },
    { type: 'boulder_crush', x: 2750, y: 940 },
    { type: 'damage_text', x: 2800, y: 850, text: '-35' },
    { type: 'ko', x: 2800, y: 850 },
    { type: 'turn_change', x: 1840, y: 600 },
    { type: 'mystery_box_pickup', x: 1840, y: 900 },
    { type: 'victory', x: 1840, y: 600 },
  ] as const;

  assert.doesNotThrow(() => {
    for (const evt of sampleEvents) {
      sound.playEvent(evt);
    }
  });
});

test('destroyed house rooms leave zero floating white wallpaper outline while intact houses retain cozy interior walls', () => {
  for (const mapId of HOUSE_MAP_ORDER) {
    for (const team of ['left', 'right'] as const) {
      const houseX = team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
      const rects = getHouseWallpaperRects(team, mapId);
      const bpBlocks = getHouseBlueprint(team, mapId).map((b) => ({
        x: houseX + b.x,
        y: GROUND_Y + b.y,
        w: b.w,
        h: b.h,
        angle: b.angle ?? 0,
        material: b.material,
      }));

      // 1. Intact house keeps substantial interior wallpaper coverage across enclosed rooms
      //    (wallpaper is tightly clipped strictly inside the walls/floor/ceiling cavity, excluding slab thickness)
      const intactSpans = computeSupportedWallpaperSpans(rects, houseX, GROUND_Y, bpBlocks);
      const totalRectArea = rects.reduce((sum, r) => sum + r.w * r.h, 0);
      const intactArea = intactSpans.reduce((sum, s) => sum + s.width * s.height, 0);
      assert.ok(
        intactArea >= totalRectArea * 0.72,
        `Intact ${mapId} (${team}) should retain >= 72% interior cavity wallpaper area, got ${Math.round((intactArea / totalRectArea) * 100)}%`
      );

      // 2. Completely destroyed house leaves ZERO floating wallpaper spans (no white ghost outline!)
      const emptySpans = computeSupportedWallpaperSpans(rects, houseX, GROUND_Y, []);
      assert.equal(emptySpans.length, 0, `Destroyed ${mapId} (${team}) must produce 0 wallpaper spans`);

      // 3. Flattened rubble lying on the ground (horizontal beams near GROUND_Y) leaves ZERO wallpaper spans
      const groundRubble = bpBlocks.slice(0, 8).map((b, i) => ({
        x: houseX - 240 + i * 68,
        y: GROUND_Y - 12,
        w: 90,
        h: 22,
        angle: 0,
        material: 'wood' as const,
      }));
      const rubbleSpans = computeSupportedWallpaperSpans(rects, houseX, GROUND_Y, groundRubble);
      assert.equal(rubbleSpans.length, 0, `Ground rubble on ${mapId} (${team}) must leave 0 floating wallpaper spans`);
    }
  }

  // 4. Partial upper-story destruction clears ONLY the demolished top floors while lower stories keep wallpaper
  const mansionRects = getHouseWallpaperRects('left', 'mansion');
  const mansionBlocks = getHouseBlueprint('left', 'mansion').map((b) => ({
    x: LEFT_HOUSE_X + b.x,
    y: GROUND_Y + b.y,
    w: b.w,
    h: b.h,
    angle: b.angle ?? 0,
    material: b.material,
  }));
  // Remove Stories 4-6 (everything above y = -422)
  const lowerOnlyBlocks = mansionBlocks.filter((b) => b.y - GROUND_Y > -425);
  const partialSpans = computeSupportedWallpaperSpans(mansionRects, LEFT_HOUSE_X, GROUND_Y, lowerOnlyBlocks);
  assert.ok(partialSpans.length >= 3, 'Surviving lower stories 1-3 should keep interior wallpaper');
  for (const span of partialSpans) {
    assert.ok(
      span.top >= -425,
      `Demolished upper stories above y=-425 must have 0 floating wallpaper spans, found span at top=${span.top}`
    );
  }

  // 5. Elevated backdrop ornament support & dynamic tree trunk height respond accurately to destruction
  assert.equal(
    hasStructuralSupportAt(LEFT_HOUSE_X, GROUND_Y, -146, -852, 42, 52, mansionBlocks),
    true,
    'Intact mansion rooftop chimney should support chimney smoke'
  );
  assert.equal(
    hasStructuralSupportAt(LEFT_HOUSE_X, GROUND_Y, -146, -852, 42, 52, lowerOnlyBlocks),
    false,
    'Demolished mansion rooftop must not render floating chimney smoke'
  );
  assert.ok(
    computeStandingColumnTopY(LEFT_HOUSE_X, GROUND_Y, 0, 170, lowerOnlyBlocks) > -440,
    'Standing column height should drop down to match surviving floors'
  );
  assert.equal(
    computeStandingColumnTopY(LEFT_HOUSE_X, GROUND_Y, 0, 170, []),
    0,
    'Empty lot should report standing column top Y of 0'
  );

  // 6. Breaking an outer wall under an overhanging beam (e.g., Right Observatory Tier 4) must NOT leave
  //    any pale wallpaper rectangle sticking out past the next surviving inner pillar or above/below beams
  const obsRects = getHouseWallpaperRects('right', 'observatory');
  const obsBlocks = getHouseBlueprint('right', 'observatory').map((b) => ({
    x: RIGHT_HOUSE_X + b.x,
    y: GROUND_Y + b.y,
    w: b.w,
    h: b.h,
    angle: b.angle ?? 0,
    material: b.material,
  }));
  // Remove the outer left glass wall of Tier 4 (x = -116, y = -477) AND the Deck 3 floor on the left
  const breachedObsBlocks = obsBlocks.filter(
    (b) => !(Math.abs(b.x - RIGHT_HOUSE_X - -116) < 12 && Math.abs(b.y - GROUND_Y - -477) < 20)
  );
  const breachedSpans = computeSupportedWallpaperSpans(obsRects, RIGHT_HOUSE_X, GROUND_Y, breachedObsBlocks);
  // Check every Tier 4 span on the main wing (top around -543..-520)
  const tier4MainSpans = breachedSpans.filter((s) => s.top <= -510 && s.top >= -560 && s.left > -180);
  assert.ok(tier4MainSpans.length >= 2, 'Remaining enclosed Tier 4 rooms (+36..+176 and +176..+318) should keep wallpaper');
  for (const s of tier4MainSpans) {
    assert.ok(
      s.left >= 34,
      `No wallpaper may protrude left of surviving inner steel pillar at x=+36 under overhang; got left=${s.left}`
    );
    assert.ok(
      s.top >= -544,
      `Wallpaper top must stay tucked inside ceiling girder (cy=-543), never poking above beam top (-554); got top=${s.top}`
    );
    assert.ok(
      s.top + s.height <= -410,
      `Wallpaper bottom must stay tucked inside floor girder (cy=-411), never hanging into air; got bottom=${s.top + s.height}`
    );
  }
});

test('Mystery Boxes spawn once at fixed stationary positions, grant benefits when shot through, and never respawn on turns', () => {
  // 1. Title screen ambient preview stays clean with 0 mystery boxes
  const previewSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    ambientPreview: true,
    leftMapOverride: 'treehouse',
    rightMapOverride: 'galleon',
  });
  assert.equal(previewSim.getSnapshot().mysteryBoxes.length, 0, 'Ambient title preview should spawn 0 Mystery Boxes');

  // 2. Live match spawns 3-4 stationary Mystery Boxes in a varied street formation
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'treehouse',
    rightMapOverride: 'galleon',
  });
  const initialSnap = sim.getSnapshot();
  const initialCount = initialSnap.mysteryBoxes.length;
  assert.ok(initialCount >= 3 && initialCount <= 4, `Expected 3-4 Mystery Boxes, got ${initialCount}`);
  const initialPositions = new Map(initialSnap.mysteryBoxes.map((mb) => [mb.id, { x: mb.x, y: mb.y }]));
  for (const mb of initialSnap.mysteryBoxes) {
    assert.ok(mb.x >= 1300 && mb.x <= WORLD_WIDTH - 1300, `Mystery Box ${mb.id} x=${mb.x} must stay in open street`);
    assert.ok(mb.y >= GROUND_Y - 760 && mb.y <= GROUND_Y - 130, `Mystery Box ${mb.id} y=${mb.y} must stay in street airspace`);
  }
  const rewardSet = new Set(initialSnap.mysteryBoxes.map((mb) => mb.reward));
  assert.deepEqual(
    [...rewardSet].sort(),
    ['blast_boost', 'extra_turn', 'heal'],
    'All 3 Mystery Box benefit types should be present in the match'
  );

  // 3. Stepping 180 physics ticks (1.5s) must NOT move or bob any Mystery Box
  for (let i = 0; i < 180; i++) {
    sim.stepFixed();
  }
  const afterIdleSnap = sim.getSnapshot();
  assert.equal(afterIdleSnap.mysteryBoxes.length, initialCount);
  for (const mb of afterIdleSnap.mysteryBoxes) {
    const orig = initialPositions.get(mb.id)!;
    assert.equal(mb.x, orig.x, `Mystery Box ${mb.id} must stay strictly stationary on X`);
    assert.equal(mb.y, orig.y, `Mystery Box ${mb.id} must stay strictly stationary on Y (no bobbing)`);
  }

  // 4. Fire a flat Toddler Sniper test shot aimed straight through a Mystery Box
  const origin = sim.getActiveShooterOrigin();
  const targetBox = afterIdleSnap.mysteryBoxes[0];
  const dx = targetBox.x - origin.x;
  const dy = targetBox.y - origin.y;
  const dist = Math.hypot(dx, dy);
  const pull = { x: -(dx / dist) * 165, y: -(dy / dist) * 165 };
  assert.equal(sim.fireShot('left', pull, 'sniper'), true);

  let pickedUpEvent = false;
  let projectileStillFlyingAfterPickup = false;
  for (let i = 0; i < 240; i++) {
    sim.stepFixed();
    const events = sim.drainEvents();
    if (events.some((e) => e.type === 'mystery_box_pickup')) {
      pickedUpEvent = true;
      if (sim.getSnapshot().projectiles.length > 0) {
        projectileStillFlyingAfterPickup = true;
      }
      break;
    }
  }
  assert.equal(pickedUpEvent, true, 'Shooting through a Mystery Box must trigger mystery_box_pickup');
  assert.equal(
    projectileStillFlyingAfterPickup,
    true,
    'Collecting a Mystery Box must NOT stop the flying projectile'
  );
  const afterPickupSnap = sim.getSnapshot();
  assert.equal(
    afterPickupSnap.mysteryBoxes.length,
    initialCount - 1,
    'Collected Mystery Box must be removed immediately'
  );
  assert.equal(
    afterPickupSnap.mysteryBoxes.some((mb) => mb.id === targetBox.id),
    false,
    'Collected Mystery Box ID must no longer exist'
  );

  // 5. Advance through 4+ full turns and confirm remaining Mystery Boxes never move AND collected box NEVER respawns!
  const remainingCountAfterPickup = afterPickupSnap.mysteryBoxes.length;
  const startTurn = afterPickupSnap.hud.turnNumber;
  let ticks = 0;
  while (sim.getSnapshot().hud.turnNumber < startTurn + 4 && ticks < 18000) {
    sim.stepFixed();
    ticks++;
  }
  const laterSnap = sim.getSnapshot();
  assert.ok(
    laterSnap.hud.turnNumber >= startTurn + 4,
    `Expected turn to advance by >= 4 turns, got ${laterSnap.hud.turnNumber}`
  );
  assert.equal(
    laterSnap.mysteryBoxes.length,
    remainingCountAfterPickup,
    'Mystery Boxes must NEVER respawn across turns'
  );
  assert.equal(
    laterSnap.mysteryBoxes.some((mb) => mb.id === targetBox.id),
    false,
    'Previously collected Mystery Box must stay permanently gone across turns'
  );
  for (const mb of laterSnap.mysteryBoxes) {
    const orig = initialPositions.get(mb.id)!;
    assert.equal(mb.x, orig.x, `Remaining Mystery Box ${mb.id} must stay at its exact original X across turns`);
    assert.equal(mb.y, orig.y, `Remaining Mystery Box ${mb.id} must stay at its exact original Y across turns`);
  }
});

test('elevated sails, astro-dome, and radar dish vanish immediately when their own tier breaks or topples', () => {
  for (const team of ['left', 'right'] as const) {
    const dir = team === 'left' ? 1 : -1;
    const houseX = team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;

    // --- 1. GALLEON: White sails & topmast ---
    const galleonBlocks = getHouseBlueprint(team, 'galleon').map((b) => ({
      x: houseX + b.x,
      y: GROUND_Y + b.y,
      w: b.w,
      h: b.h,
      angle: b.angle ?? 0,
      material: b.material,
    }));
    const checkLowerSail = (blks: typeof galleonBlocks) =>
      hasStructuralSupportAt(houseX, GROUND_Y, 0, -477, 84, 24, blks, 2) &&
      hasStructuralSupportAt(houseX, GROUND_Y, 64 * dir, -543, 96, 6, blks, 1);
    const checkUpperSail = (blks: typeof galleonBlocks) =>
      hasStructuralSupportAt(houseX, GROUND_Y, 0, -606, 84, 24, blks, 2) &&
      hasStructuralSupportAt(houseX, GROUND_Y, 54 * dir, -669, 96, 6, blks, 1);
    const checkTopmast = (blks: typeof galleonBlocks) =>
      hasStructuralSupportAt(houseX, GROUND_Y, 0, -852, 24, 24, blks, 1) &&
      hasStructuralSupportAt(houseX, GROUND_Y, 0, -788, 60, 6, blks, 1);

    assert.equal(checkLowerSail(galleonBlocks), true, `Intact ${team} galleon must show lower sail`);
    assert.equal(checkUpperSail(galleonBlocks), true, `Intact ${team} galleon must show upper sail`);
    assert.equal(checkTopmast(galleonBlocks), true, `Intact ${team} galleon must show topmast`);

    // Removing Deck 4 mast pillars leaves Deck 3 floor (-411) intact, yet lower sail MUST vanish!
    const noDeck4Mast = galleonBlocks.filter((b) => !(Math.abs(b.y - GROUND_Y - -477) < 20 && Math.abs(b.x - houseX) < 90));
    assert.equal(checkLowerSail(noDeck4Mast), false, `Lower sail on ${team} galleon must vanish without Deck 4 mast pillars`);

    // Removing Deck 4 yardarm beam (-543) drops lower sail immediately even if pillars stand
    const noDeck4Yardarm = galleonBlocks.filter((b) => !(Math.abs(b.y - GROUND_Y - -543) < 12 && Math.abs(b.x - houseX - 64 * dir) < 40));
    assert.equal(checkLowerSail(noDeck4Yardarm), false, `Lower sail on ${team} galleon must vanish without Deck 4 yardarm`);

    // Removing Deck 5 mast pillars leaves Deck 4 ceiling (-543) intact, yet upper sail MUST vanish!
    const noDeck5Mast = galleonBlocks.filter((b) => !(Math.abs(b.y - GROUND_Y - -606) < 20 && Math.abs(b.x - houseX) < 90));
    assert.equal(checkUpperSail(noDeck5Mast), false, `Upper sail on ${team} galleon must vanish without Deck 5 mast pillars`);

    // --- 2. OBSERVATORY: Giant glass astro-dome & rooftop parabolic radar dish ---
    const obsBlocks = getHouseBlueprint(team, 'observatory').map((b) => ({
      x: houseX + b.x,
      y: GROUND_Y + b.y,
      w: b.w,
      h: b.h,
      angle: b.angle ?? 0,
      material: b.material,
    }));
    const checkAstroDome = (blks: typeof obsBlocks) =>
      hasStructuralSupportAt(houseX, GROUND_Y, -112 * dir, -806, 90, 18, blks, 2) &&
      hasStructuralSupportAt(houseX, GROUND_Y, -112 * dir, -728, 130, 24, blks, 1);
    const checkRadarDish = (blks: typeof obsBlocks) =>
      hasStructuralSupportAt(houseX, GROUND_Y, 304 * dir, -543, 36, 6, blks, 1) &&
      hasStructuralSupportAt(houseX, GROUND_Y, 258 * dir, -477, 74, 24, blks, 1);

    assert.equal(checkAstroDome(obsBlocks), true, `Intact ${team} observatory must show astro-dome`);
    assert.equal(checkRadarDish(obsBlocks), true, `Intact ${team} observatory must show radar dish`);

    // Destroying Tier 6 (above -680) leaves Tier 5 (-669) intact, yet astro-dome MUST vanish!
    const noTier6 = obsBlocks.filter((b) => b.y - GROUND_Y > -680);
    assert.equal(checkAstroDome(noTier6), false, `Astro-dome on ${team} observatory must vanish when Tier 6 collapses`);

    // Destroying Tier 4 radar roof slab (-543) leaves Tier 4 walls (-477) intact, yet radar dish MUST vanish!
    const noRadarRoof = obsBlocks.filter((b) => !(Math.abs(b.y - GROUND_Y - -543) < 12 && Math.abs(b.x - houseX - 258 * dir) < 30));
    assert.equal(checkRadarDish(noRadarRoof), false, `Radar dish on ${team} observatory must vanish when its roof slab breaks`);

    // --- 3. Tilted / toppled wreckage cannot prop up elevated ornaments ---
    const toppledRoof = obsBlocks.map((b) =>
      Math.abs(b.y - GROUND_Y - -543) < 12 && Math.abs(b.x - houseX - 258 * dir) < 30
        ? { ...b, angle: 0.8 }
        : b
    );
    assert.equal(
      checkRadarDish(toppledRoof),
      false,
      `Heavily tilted (~46 deg) roof slab on ${team} observatory must NOT keep radar dish hovering`
    );
  }
});

test('each neighbor is strictly locked to their own signature weapon with no weapon choice for players or AI', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
  });

  // Turn 1: Left team starts with Granny Hazel (signatureWeapon: 'cow')
  const turn1 = sim.getSnapshot();
  assert.equal(turn1.hud.activeTeam, 'left');
  assert.equal(turn1.hud.activeNeighborName, 'Granny Hazel');
  assert.equal(turn1.hud.selectedWeapon, 'cow');

  // Attempting to switch weapons must fail and keep Granny Hazel locked to 'cow'
  for (const otherWeapon of ['sniper', 'cannon', 'boulder', 'babzooka', 'bird', 'holy', 'donkey'] as const) {
    assert.equal(
      sim.selectWeapon('left', otherWeapon),
      false,
      `Switching Granny Hazel to ${otherWeapon} must be rejected`
    );
    assert.equal(sim.getSnapshot().hud.selectedWeapon, 'cow');
  }
  assert.equal(sim.selectWeapon('left', 'cow'), true, 'Selecting the active neighbor own signature weapon is a no-op true');

  // Firing without weapon override spawns Granny Hazel's locked Catacow
  assert.equal(sim.fireShot('left', { x: -120, y: 95 }), true);
  assert.equal(sim.getSnapshot().projectiles[0]?.weapon, 'cow');

  // Step through AI's turn until Left's next turn (verifying AI always fires the active neighbor's locked weapon)
  let sawRightAiLockedWeapon = false;
  let reachedNextLeftTurn = false;
  for (let i = 0; i < 6000; i++) {
    sim.stepFixed();
    const s = sim.getSnapshot();
    if (s.hud.activeTeam === 'right' && s.hud.phase === 'flying') {
      const mainProj = s.projectiles.find((p) => !p.isMini);
      if (mainProj) {
        const activeRight = s.hud.rightNeighbors.find((n) => n.id === s.hud.activeNeighborId);
        assert.ok(activeRight, 'Active right neighbor must exist');
        assert.equal(
          mainProj.weapon,
          activeRight.signatureWeapon,
          `AI ${activeRight.name} must fire locked signature weapon ${activeRight.signatureWeapon}, got ${mainProj.weapon}`
        );
        sawRightAiLockedWeapon = true;
      }
    }
    if (s.hud.turnNumber >= 2 && s.hud.activeTeam === 'left' && s.hud.phase === 'aiming') {
      reachedNextLeftTurn = true;
      break;
    }
  }
  assert.equal(reachedNextLeftTurn, true, 'Expected game to advance to Left team next turn');
  assert.equal(sawRightAiLockedWeapon || sim.getSnapshot().hud.turnNumber === 2, true, 'Expected AI turn or extra turn');

  const nextLeft = sim.getSnapshot();
  const activeLeft = nextLeft.hud.leftNeighbors.find((n) => n.id === nextLeft.hud.activeNeighborId);
  assert.ok(activeLeft, 'Active left neighbor must exist');
  assert.equal(activeLeft.alive, true, 'Active left neighbor on next turn must be alive');
  assert.notEqual(activeLeft.name, 'Granny Hazel', 'Next turn should rotate to another alive neighbor');
  assert.equal(
    nextLeft.hud.selectedWeapon,
    activeLeft.signatureWeapon,
    `${activeLeft.name} must be strictly locked to their signature weapon ${activeLeft.signatureWeapon}`
  );
  const forbiddenWeapon = activeLeft.signatureWeapon === 'cow' ? 'sniper' : 'cow';
  assert.equal(
    sim.selectWeapon('left', forbiddenWeapon),
    false,
    `${activeLeft.name} must NOT be allowed to switch to ${forbiddenWeapon}`
  );
  assert.equal(sim.fireShot('left', { x: -120, y: 40 }), true);
  assert.equal(
    sim.getSnapshot().projectiles[0]?.weapon,
    activeLeft.signatureWeapon,
    `${activeLeft.name} must fire their locked signature weapon ${activeLeft.signatureWeapon}`
  );
});

test('seeded procedural worlds are 100% deterministic, support Mirror Mode twins & asymmetric streets, and respect Templates/Mixed modes', () => {
  assert.equal(normalizeWorldSeed('  sky-4829!! '), 'SKY-4829');

  // 1. Same seed always yields identical biome, house specs, blocks, and neighbor spots
  const specA1 = generateProceduralHouseSpec('SKY-4829-A', 'left');
  const specA2 = generateProceduralHouseSpec('SKY-4829-A', 'left');
  assert.equal(specA1.name, specA2.name);
  assert.deepEqual(specA1.blocks, specA2.blocks);
  assert.deepEqual(specA1.wallpaperRects, specA2.wallpaperRects);
  assert.deepEqual(specA1.neighborSpots, specA2.neighborSpots);
  assert.equal(selectProceduralBiome('SKY-4829'), selectProceduralBiome('SKY-4829'));

  // 2. Asymmetric procedural world produces distinct Left & Right house seeds; Mirror Mode produces identical twin seeds
  const asym = resolveMatchWorldConfig({
    worldMode: 'procedural',
    worldSeed: 'SKY-4829',
    mirrorMode: false,
    enabledMaps: HOUSE_MAP_ORDER,
  });
  assert.equal(asym.leftMapId, 'procedural');
  assert.equal(asym.rightMapId, 'procedural');
  assert.equal(asym.worldSeed, 'SKY-4829');
  assert.equal(asym.leftProceduralSeed, 'SKY-4829-A');
  assert.equal(asym.rightProceduralSeed, 'SKY-4829-B');
  const leftSpec = getHouseMapSpec('procedural', asym.leftProceduralSeed);
  const rightSpec = getHouseMapSpec('procedural', asym.rightProceduralSeed);
  assert.notDeepEqual(leftSpec.blocks, rightSpec.blocks, 'Asymmetric procedural world should build two distinct houses');

  const mirrored = resolveMatchWorldConfig({
    worldMode: 'procedural',
    worldSeed: 'SKY-4829',
    mirrorMode: true,
    enabledMaps: HOUSE_MAP_ORDER,
  });
  assert.equal(mirrored.leftProceduralSeed, 'SKY-4829-A');
  assert.equal(mirrored.rightProceduralSeed, 'SKY-4829-A');
  const mLeftBp = getHouseBlueprint('left', 'procedural', mirrored.leftProceduralSeed);
  const mRightBp = getHouseBlueprint('right', 'procedural', mirrored.rightProceduralSeed);
  assert.equal(mLeftBp.length, mRightBp.length);
  for (let i = 0; i < mLeftBp.length; i++) {
    assert.equal(mLeftBp[i].x, -mRightBp[i].x, 'Mirror procedural blocks must be exact horizontal reflections');
    assert.equal(mLeftBp[i].y, mRightBp[i].y, 'Mirror procedural blocks must share exact elevation');
  }

  // 3. Templates mode always spawns handcrafted templates with suburban biome
  const tmpl = resolveMatchWorldConfig({
    worldMode: 'templates',
    worldSeed: 'SKY-4829',
    mirrorMode: false,
    enabledMaps: ['citadel', 'galleon'],
  });
  assert.equal(tmpl.biomeId, 'suburban');
  assert.equal(tmpl.worldSeed, null);
  assert.ok(['citadel', 'galleon'].includes(tmpl.leftMapId));
  assert.ok(['citadel', 'galleon'].includes(tmpl.rightMapId));

  // 4. Two simulations initialized with the same procedural seed start with identical wind, Mystery Boxes, and block counts
  const sim1 = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    worldMode: 'procedural',
    worldSeed: 'TNT-9042',
    mirrorMode: false,
  });
  const sim2 = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    worldMode: 'procedural',
    worldSeed: 'TNT-9042',
    mirrorMode: false,
  });
  const snap1 = sim1.getSnapshot();
  const snap2 = sim2.getSnapshot();
  assert.equal(snap1.hud.biomeId, snap2.hud.biomeId);
  assert.equal(snap1.hud.wind, snap2.hud.wind);
  assert.equal(snap1.hud.leftMapName, snap2.hud.leftMapName);
  assert.equal(snap1.hud.rightMapName, snap2.hud.rightMapName);
  assert.equal(snap1.blocks.length, snap2.blocks.length);
  assert.deepEqual(
    snap1.mysteryBoxes.map((m) => m.reward),
    snap2.mysteryBoxes.map((m) => m.reward)
  );
});

test('seeded procedural fortresses across all featured seeds settle stably, fire cleanly, and leave 0 floating wallpaper when demolished', () => {
  const testSeeds = [...FEATURED_WORLD_SEEDS.map((s) => s.seed), 'ALPHA-1111', 'FORT-5555'];
  const seenBiomes = new Set<string>();

  for (const seed of testSeeds) {
    seenBiomes.add(selectProceduralBiome(seed));

    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      worldMode: 'procedural',
      worldSeed: seed,
      mirrorMode: false,
    });

    // 1. Settle 180 physics ticks (1.5s at 120Hz) — both 6-story procedural fortresses must stand rock-solid!
    for (let i = 0; i < 180; i++) {
      sim.stepFixed();
    }
    const settled = sim.getSnapshot();
    assert.equal(settled.hud.worldSeed, seed);
    assert.equal(
      settled.hud.leftNeighbors.filter((n) => n.alive).length,
      6,
      `Seed ${seed}: all 6 left neighbors must survive resting settle`
    );
    assert.equal(
      settled.hud.rightNeighbors.filter((n) => n.alive).length,
      6,
      `Seed ${seed}: all 6 right neighbors must survive resting settle`
    );
    assert.ok(
      settled.hud.leftIntegrityPct >= 92,
      `Seed ${seed}: left procedural house integrity dropped to ${settled.hud.leftIntegrityPct}% at rest`
    );
    assert.ok(
      settled.hud.rightIntegrityPct >= 92,
      `Seed ${seed}: right procedural house integrity dropped to ${settled.hud.rightIntegrityPct}% at rest`
    );

    // 2. Wallpaper integrity intact vs demolished (zero ghost outlines on procedural houses!)
    for (const team of ['left', 'right'] as const) {
      const houseX = team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
      const pSeed = team === 'left' ? settled.hud.leftProceduralSeed : settled.hud.rightProceduralSeed;
      const rects = getHouseWallpaperRects(team, 'procedural', pSeed);
      const teamBlocks = settled.blocks.filter((b) => b.team === team);
      const intactSpans = computeSupportedWallpaperSpans(rects, houseX, GROUND_Y, teamBlocks);
      assert.ok(
        intactSpans.length >= Math.max(2, Math.floor(rects.length * 0.65)),
        `Seed ${seed} (${team}): intact procedural house should keep interior wallpaper (${intactSpans.length}/${rects.length})`
      );
      const emptySpans = computeSupportedWallpaperSpans(rects, houseX, GROUND_Y, []);
      assert.equal(emptySpans.length, 0, `Seed ${seed} (${team}): demolished procedural house must leave 0 floating wallpaper`);
    }

    // 3. Ground-floor street-front shooter fires cleanly out of their procedural house without self-destructing!
    assert.equal(sim.fireShot('left', { x: -135, y: 110 }), true);
    let exitedOwnHouse = false;
    for (let i = 0; i < 120; i++) {
      sim.stepFixed();
      const proj = sim.getSnapshot().projectiles[0];
      if (!proj) break;
      if (proj.x > LEFT_HOUSE_X + 430) {
        exitedOwnHouse = true;
        break;
      }
    }
    assert.equal(exitedOwnHouse, true, `Seed ${seed}: ground-floor shot must exit procedural Maple House cleanly`);
  }

  assert.equal(seenBiomes.size, 12, `Featured + test seeds should cover all 12 biomes (saw ${seenBiomes.size})`);
});

test('Mystery Box layouts vary across seeds and stay symmetrically spaced in open street airspace', () => {
  const seenLayouts = new Set<string>();
  const seenSignatures = new Set<string>();

  for (let i = 0; i < 30; i++) {
    const rng = createSeededRng(`layout_seed_${i}`);
    const { layoutId, boxes } = generateMysteryBoxLayout(rng);
    seenLayouts.add(layoutId);
    seenSignatures.add(boxes.map((b) => `${b.x},${b.y}`).join('|'));

    assert.ok(boxes.length >= 3 && boxes.length <= 4, `Layout ${layoutId} must have 3-4 boxes`);
    const rewards = new Set(boxes.map((b) => b.reward));
    assert.deepEqual([...rewards].sort(), ['blast_boost', 'extra_turn', 'heal']);

    for (let a = 0; a < boxes.length; a++) {
      const box = boxes[a];
      assert.ok(box.x >= 1340 && box.x <= WORLD_WIDTH - 1340, `Box x=${box.x} out of safe street lane`);
      assert.ok(box.y >= GROUND_Y - 750 && box.y <= GROUND_Y - 140, `Box y=${box.y} out of safe airspace`);
      for (let b = a + 1; b < boxes.length; b++) {
        const dist = Math.hypot(box.x - boxes[b].x, box.y - boxes[b].y);
        assert.ok(dist >= 110, `Layout ${layoutId} boxes ${a} and ${b} are too close (${dist.toFixed(1)}px)`);
      }
    }
  }

  assert.ok(
    seenLayouts.size >= Math.min(5, MYSTERY_BOX_LAYOUT_ORDER.length),
    `Expected diverse Mystery Box formations across 30 seeds, saw ${seenLayouts.size}`
  );
  assert.ok(seenSignatures.size >= 20, `Expected fresh varied coordinates across seeds, saw ${seenSignatures.size}`);

  // Confirm live match uses deterministic layout per seed and differs between different seeds
  const simA1 = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'procedural',
    worldSeed: 'OAK-1003',
  });
  const simA2 = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'procedural',
    worldSeed: 'OAK-1003',
  });
  const simB = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'procedural',
    worldSeed: 'MESA-1002',
  });
  assert.deepEqual(simA1.getSnapshot().mysteryBoxes, simA2.getSnapshot().mysteryBoxes);
  assert.notDeepEqual(
    simA1.getSnapshot().mysteryBoxes.map((m) => ({ x: m.x, y: m.y })),
    simB.getSnapshot().mysteryBoxes.map((m) => ({ x: m.x, y: m.y })),
    'Different world seeds should produce different Mystery Box layouts'
  );
});

test('Giant Rolling Boulders rest stably across all templates and procedural seeds, appear sometimes, and roll & crush when support breaks', () => {
  // 1. All 6 handcrafted templates with forced rolling boulders remain 100% stable at rest for 2.0s (240 ticks)
  for (const mapId of HOUSE_MAP_ORDER) {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      leftMapOverride: mapId,
      rightMapOverride: mapId,
      forceRollingBoulders: true,
    });
    const startSnap = sim.getSnapshot();
    const startBoulders = startSnap.blocks.filter((b) => b.propKind === 'rolling_boulder' && !b.isLandscape);
    assert.equal(startBoulders.length, 2, `${mapId} should spawn 1 perched boulder per house when forced`);

    for (let i = 0; i < 240; i++) {
      sim.stepFixed();
    }
    const settled = sim.getSnapshot();
    const settledBoulders = settled.blocks.filter((b) => b.propKind === 'rolling_boulder' && !b.isLandscape);
    assert.equal(settledBoulders.length, 2, `${mapId}: boulders must remain intact at rest`);
    for (const b of settledBoulders) {
      assert.equal(Boolean(b.boulderActive), false, `${mapId}: boulder (${b.team}) must stay dormant at rest`);
    }
    assert.equal(
      settled.hud.leftIntegrityPct,
      100,
      `${mapId}: left house integrity must stay 100% with resting boulder (got ${settled.hud.leftIntegrityPct}%)`
    );
    assert.equal(
      settled.hud.rightIntegrityPct,
      100,
      `${mapId}: right house integrity must stay 100% with resting boulder (got ${settled.hud.rightIntegrityPct}%)`
    );
  }

  // 2. Procedural houses spawn Giant Rolling Boulders SOMETIMES (not 0%, not 100%)
  let procWithBoulders = 0;
  let procWithoutBoulders = 0;
  for (let i = 0; i < 24; i++) {
    const spec = generateProceduralHouseSpec(`ROLL-${1000 + i}`, 'left');
    const count = spec.blocks.filter((b) => b.propKind === 'rolling_boulder').length;
    if (count > 0) procWithBoulders++;
    else procWithoutBoulders++;
  }
  assert.ok(procWithBoulders >= 6, `Expected some procedural houses to have rolling boulders, got ${procWithBoulders}/24`);
  assert.ok(procWithoutBoulders >= 3, `Expected some procedural houses without boulders ("sometimes"), got ${procWithoutBoulders}/24`);

  // 3. Destroying supporting blocks under a perched Giant Rolling Boulder (Mansion greenhouse roof)
  //    awakens it, drops/rolls it downward, and crushes blocks below with boulder_crush events!
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
    forceRollingBoulders: true,
  });
  for (let i = 0; i < 120; i++) sim.stepFixed();

  const beforeSnap = sim.getSnapshot();
  const rightBoulderBefore = beforeSnap.blocks.find((b) => b.team === 'right' && b.propKind === 'rolling_boulder')!;
  assert.ok(rightBoulderBefore, 'Expected right Mansion to have a perched rolling boulder');
  const rightBlocksBefore = beforeSnap.blocks.filter((b) => b.team === 'right').length;

  // Fire a heavy Babzooka rocket directly into the glass greenhouse supporting the right Mansion boulder!
  const shooter = sim.getActiveShooterOrigin();
  const supportTarget = { x: rightBoulderBefore.x, y: rightBoulderBefore.y + 88 };
  const pull = computeAiPull(shooter, supportTarget, beforeSnap.hud.wind, 'babzooka', 0.5);
  assert.equal(sim.fireShot('left', pull, 'babzooka'), true);

  let sawBoulderCrush = false;
  let sawBoulderAwakened = false;
  for (let i = 0; i < 660; i++) {
    sim.stepFixed();
    const events = sim.drainEvents();
    if (events.some((e) => e.type === 'boulder_crush')) {
      sawBoulderCrush = true;
    }
    const curBoulder = sim.getSnapshot().blocks.find((b) => b.id === rightBoulderBefore.id);
    if (curBoulder?.boulderActive) {
      sawBoulderAwakened = true;
    }
  }

  const afterSnap = sim.getSnapshot();
  const rightBoulderAfter = afterSnap.blocks.find((b) => b.id === rightBoulderBefore.id);
  const rightBlocksAfter = afterSnap.blocks.filter((b) => b.team === 'right').length;
  assert.equal(sawBoulderAwakened, true, 'Destroying greenhouse support must awaken the Giant Rolling Boulder');
  assert.equal(sawBoulderCrush, true, 'Rolling boulder must emit boulder_crush events as it drops & crushes');
  assert.ok(
    !rightBoulderAfter || rightBoulderAfter.y > rightBoulderBefore.y + 90,
    `Giant Rolling Boulder should plummet/roll down through floors (start y=${Math.round(rightBoulderBefore.y)}, end y=${Math.round(rightBoulderAfter?.y ?? 0)})`
  );
  assert.ok(
    rightBlocksAfter < rightBlocksBefore - 4,
    `Rolling boulder avalanche should crush multiple blocks (before=${rightBlocksBefore}, after=${rightBlocksAfter})`
  );
});

test('OG fast-crush & pin-crush physics: short ceiling drops and pinned beams rapidly KO neighbors while resting houses stay 100% safe', () => {
  // Pure pin-crush curve ignores tiny light objects but crushes heavily under fallen beams
  assert.equal(calculateNeighborPinCrushDamage(1.0, 0.2, true), 0);
  const pinnedBeam = calculateNeighborPinCrushDamage(6.5, 0.4, true);
  const unpinnedBeam = calculateNeighborPinCrushDamage(6.5, 0.4, false);
  assert.ok(pinnedBeam > unpinnedBeam, 'Pinning a neighbor against floor/ground should crush harder');
  assert.ok(pinnedBeam >= 30, `Pinned structural beam should deal >= 30 HP per crush tick (2 ticks = KO), got ${pinnedBeam}`);

  // Short 1-story beam drop (speed 3.3, mass 6) should 1-hit or near-1-hit KO a 60 HP neighbor
  const shortDropDmg = calculateNeighborImpactDamage(3.3, 6.0, true, false);
  assert.ok(
    shortDropDmg >= NEIGHBOR_MAX_HP,
    `Even a short 1-story ceiling beam drop (speed 3.3, mass 6) should 1-shot KO a ${NEIGHBOR_MAX_HP} HP neighbor, got ${shortDropDmg}`
  );

  // Live simulation: resting house keeps all 12 neighbors at 100% HP, then removing a ground-floor
  // room's supporting pillars collapses the ceiling onto the neighbor inside and rapidly KOs them!
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'templates',
    mirrorMode: true,
    enabledMaps: ['mansion'],
    forceRollingBoulders: false,
  });
  for (let i = 0; i < 160; i++) sim.stepFixed();
  const settled = sim.getSnapshot();
  assert.equal(settled.hud.leftIntegrityPct, 100);
  assert.equal(settled.hud.rightIntegrityPct, 100);
  for (const n of settled.neighbors) {
    assert.equal(n.hp, NEIGHBOR_MAX_HP, `Resting neighbor ${n.name} must stay at full HP`);
  }

  // Pick a ground-floor right neighbor and remove the supporting columns directly beside them
  const targetNbr = settled.neighbors
    .filter((n) => n.team === 'right' && n.alive)
    .sort((a, b) => b.y - a.y)[0]!;

  const simAny = sim as unknown as {
    blocks: Map<string, { id: string; team: string; body: { position: { x: number; y: number } }; w: number; h: number }>;
    removeBlock: (id: string) => void;
  };
  for (const blk of Array.from(simAny.blocks.values())) {
    if (
      blk.team === 'right' &&
      blk.h > blk.w &&
      Math.abs(blk.body.position.x - targetNbr.x) < 165 &&
      Math.abs(blk.body.position.y - targetNbr.y) < 80
    ) {
      simAny.removeBlock(blk.id);
    }
  }

  // Step 2.5 seconds (300 ticks) — the unsupported upper floor crashes onto targetNbr and KOs them fast!
  for (let i = 0; i < 300; i++) sim.stepFixed();
  const after = sim.getSnapshot();
  const updatedNbr = after.neighbors.find((n) => n.id === targetNbr.id)!;
  assert.equal(
    updatedNbr.alive,
    false,
    `Collapsing ceiling onto ${targetNbr.name} should rapidly KO them (remaining HP=${updatedNbr.hp})`
  );
});

test('balanced Turn-1 destruction: opening shots breach local rooms without collapsing whole 6-story houses or wiping all 6 neighbors', () => {
  const cases: Array<{ label: string; opts: ConstructorParameters<typeof NeighborhoodSimulation>[0]; weapon: 'cow' | 'babzooka'; relX: number; relY: number }> = [
    {
      label: 'Treehouse Low Babzooka',
      opts: { aiTeams: { left: false, right: false }, leftMapOverride: 'treehouse', rightMapOverride: 'treehouse', forceRollingBoulders: true, worldSeed: 'TREE-1001' },
      weapon: 'babzooka',
      relX: -120,
      relY: -150,
    },
    {
      label: 'Pagoda Low Catacow',
      opts: { aiTeams: { left: false, right: false }, leftMapOverride: 'pagoda', rightMapOverride: 'pagoda', forceRollingBoulders: true, worldSeed: 'PAGO-1001' },
      weapon: 'cow',
      relX: -60,
      relY: -140,
    },
    {
      label: 'Procedural MAPLE-1001 Mid Catacow',
      opts: { aiTeams: { left: false, right: false }, worldMode: 'procedural', worldSeed: 'MAPLE-1001' },
      weapon: 'cow',
      relX: 0,
      relY: -320,
    },
  ];

  for (const c of cases) {
    const sim = new NeighborhoodSimulation(c.opts);
    for (let i = 0; i < 140; i++) sim.stepFixed();
    const before = sim.getSnapshot();
    assert.equal(before.hud.rightIntegrityPct, 100, `${c.label}: house must start at 100% integrity`);

    const pull = computeAiPull(
      sim.getActiveShooterOrigin(),
      { x: RIGHT_HOUSE_X + c.relX, y: GROUND_Y + c.relY },
      before.hud.wind,
      c.weapon,
      0.5
    );
    assert.equal(sim.fireShot('left', pull, c.weapon), true);

    for (let i = 0; i < 660; i++) sim.stepFixed();
    const after = sim.getSnapshot();
    const rightAlive = after.hud.rightNeighbors.filter((n) => n.alive).length;

    assert.ok(
      after.hud.rightIntegrityPct < 100,
      `${c.label}: opening shot should visibly breach enemy house (got ${after.hud.rightIntegrityPct}%)`
    );
    assert.ok(
      after.hud.rightIntegrityPct >= 75,
      `${c.label}: a single opening shot must NOT collapse the whole 6-story house (got ${after.hud.rightIntegrityPct}%)`
    );
    assert.ok(
      rightAlive >= 3,
      `${c.label}: a single opening shot must NOT wipe out the enemy team (only ${rightAlive}/6 alive)`
    );
  }
});

test('multi-shot structural toughness: buildings endure 3 consecutive heavy hits with cracked surviving walls instead of collapsing easily', () => {
  const maps: Array<{ label: string; map: 'mansion' | 'citadel' | 'treehouse' | 'pagoda' }> = [
    { label: 'Mansion', map: 'mansion' },
    { label: 'Citadel', map: 'citadel' },
    { label: 'Treehouse', map: 'treehouse' },
    { label: 'Pagoda', map: 'pagoda' },
  ];

  for (const m of maps) {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      leftMapOverride: m.map,
      rightMapOverride: m.map,
      worldSeed: `TOUGH-${m.map.toUpperCase()}`,
      forceRollingBoulders: false,
    });
    for (let i = 0; i < 140; i++) sim.stepFixed();
    sim.drainEvents();

    const shots: Array<{ weapon: 'cow' | 'babzooka' | 'cannon'; targetOffset: { x: number; y: number } }> = [
      { weapon: 'cow', targetOffset: { x: -150, y: -340 } },
      { weapon: 'babzooka', targetOffset: { x: -40, y: -440 } },
      { weapon: 'cannon', targetOffset: { x: 20, y: -240 } },
    ];

    for (let s = 0; s < shots.length; s++) {
      // Wait for aiming phase and skip any right-team turn cleanly so left fires 3 consecutive salvos
      for (let guard = 0; guard < 2; guard++) {
        for (let i = 0; i < 900; i++) {
          const cur = sim.getSnapshot();
          if (cur.hud.phase === 'aiming' || cur.hud.phase === 'gameover') break;
          sim.stepFixed();
        }
        const cur = sim.getSnapshot();
        if (cur.hud.activeTeam === 'right' && cur.hud.phase === 'aiming') {
          // Lob right off-screen (east) so right's turn resolves fast without hitting left house
          sim.fireShot('right', { x: -120, y: 80 }, 'sniper');
          for (let i = 0; i < 900; i++) {
            sim.stepFixed();
            if (sim.getSnapshot().hud.phase === 'aiming') break;
          }
        }
      }

      const leftSnap = sim.getSnapshot();
      assert.equal(leftSnap.hud.activeTeam, 'left', `${m.label} shot ${s + 1} should be left's turn`);
      assert.equal(leftSnap.hud.phase, 'aiming', `${m.label} shot ${s + 1} should be in aiming phase`);
      const gravityMult = leftSnap.hud.activeAnomaly?.kind === 'moon_gravity' ? 0.58 : 1;
      const pull = computeAiPull(
        sim.getActiveShooterOrigin(),
        { x: RIGHT_HOUSE_X + shots[s].targetOffset.x, y: GROUND_Y + shots[s].targetOffset.y },
        leftSnap.hud.wind,
        shots[s].weapon,
        0.5,
        gravityMult
      );
      assert.equal(sim.fireShot('left', pull, shots[s].weapon), true, `${m.label} shot ${s + 1} should fire`);

      for (let i = 0; i < 900; i++) {
        sim.stepFixed();
        const cur = sim.getSnapshot();
        if (cur.hud.phase === 'aiming' || cur.hud.phase === 'gameover') break;
      }
      sim.drainEvents();
    }

    const after = sim.getSnapshot();
    const rightBlocks = after.blocks.filter((b) => b.team === 'right' && b.propKind === undefined);
    const crackedSurviving = rightBlocks.filter((b) => b.hp < b.maxHp * 0.88 && b.hp > 0);
    const standingBlocks = rightBlocks.filter((b) => Math.abs(b.angle) < 0.45);
    const rightAlive = after.neighbors.filter((n) => n.team === 'right' && n.alive).length;

    assert.ok(
      after.hud.rightIntegrityPct <= 98,
      `${m.label}: 3 heavy shots should noticeably damage the house (got ${after.hud.rightIntegrityPct}%)`
    );
    assert.ok(
      after.hud.rightIntegrityPct >= 52,
      `${m.label}: 3 heavy shots must NOT flatten the 6-story house (got ${after.hud.rightIntegrityPct}%)`
    );
    assert.ok(
      crackedSurviving.length >= 2,
      `${m.label}: damaged standing house should retain visibly cracked surviving walls (<88% HP), got ${crackedSurviving.length}`
    );
    assert.ok(
      standingBlocks.length >= Math.floor(rightBlocks.length * 0.65),
      `${m.label}: majority of remaining structural walls should still be standing upright (${standingBlocks.length}/${rightBlocks.length})`
    );
    assert.ok(
      rightAlive >= 2,
      `${m.label}: enemy team should not be wiped out effortlessly by 3 untargeted body shots (${rightAlive}/6 alive)`
    );
  }
});

test('self-standing structural stability: zero static overlaps across all templates & 150 procedural seeds, and zero drift/collapse over extended idle on Title Screen and live matches', () => {
  // 1. Static geometry invariant: ZERO solid block-vs-block or neighbor-vs-block overlaps
  const assertNoOverlaps = (
    label: string,
    blocks: Array<{ x: number; y: number; w: number; h: number; propKind?: string }>,
    neighbors: Array<{ x: number; y: number }>
  ) => {
    for (let i = 0; i < blocks.length; i++) {
      const a = blocks[i];
      if (a.propKind === 'rolling_boulder') continue;
      for (let j = i + 1; j < blocks.length; j++) {
        const b = blocks[j];
        if (b.propKind === 'rolling_boulder') continue;
        const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        assert.ok(
          !(ox > 1.5 && oy > 1.5),
          `${label}: block overlap (${ox.toFixed(1)}x${oy.toFixed(1)}px) between blocks #${i} and #${j}`
        );
      }
    }
    for (let i = 0; i < neighbors.length; i++) {
      const n = neighbors[i];
      for (const b of blocks) {
        if (b.propKind === 'rolling_boulder') continue;
        const ox = (28 + b.w) / 2 - Math.abs(n.x - b.x);
        const oy = (44 + b.h) / 2 - Math.abs(n.y - b.y);
        assert.ok(
          !(ox > 4 && oy > 4),
          `${label}: neighbor #${i} overlaps block at (${b.x}, ${b.y})`
        );
      }
    }
  };

  for (const mapId of HOUSE_MAP_ORDER) {
    const spec = getHouseMapSpec(mapId);
    for (const includeBoulder of [false, true]) {
      const bp = getHouseBlueprint('left', mapId, undefined, includeBoulder);
      assertNoOverlaps(`${mapId}${includeBoulder ? '+boulder' : ''}`, bp, spec.neighborSpots);
    }
  }

  for (let i = 1000; i < 1150; i++) {
    const seed = `TEST-${i}`;
    const spec = generateProceduralHouseSpec(seed, 'left');
    assertNoOverlaps(seed, spec.blocks, spec.neighborSpots);
  }

  // 2. Dynamic extended idle stability (10 seconds = 1200 ticks at 120Hz) in BOTH Title Screen (ambientPreview: true) and live matches
  const dynamicCases: Array<{
    label: string;
    opts: ConstructorParameters<typeof NeighborhoodSimulation>[0];
  }> = [
    ...HOUSE_MAP_ORDER.map((id) => ({
      label: `template:${id}:title`,
      opts: {
        aiTeams: { left: false, right: false },
        leftMapOverride: id,
        rightMapOverride: id,
        forceRollingBoulders: true,
        ambientPreview: true,
      },
    })),
    {
      label: 'template:treehouse:live',
      opts: {
        aiTeams: { left: false, right: false },
        leftMapOverride: 'treehouse',
        rightMapOverride: 'treehouse',
        forceRollingBoulders: true,
        ambientPreview: false,
      },
    },
    {
      label: 'mixed:MIX-2261:title',
      opts: {
        aiTeams: { left: false, right: false },
        worldMode: 'mixed',
        worldSeed: 'MIX-2261',
        ambientPreview: true,
      },
    },
    {
      label: 'mixed:MIX-2261:live',
      opts: {
        aiTeams: { left: false, right: false },
        worldMode: 'mixed',
        worldSeed: 'MIX-2261',
        ambientPreview: false,
      },
    },
    {
      label: 'procedural:TEST-1009:title',
      opts: {
        aiTeams: { left: false, right: false },
        worldMode: 'procedural',
        worldSeed: 'TEST-1009',
        ambientPreview: true,
      },
    },
  ];

  for (const c of dynamicCases) {
    const sim = new NeighborhoodSimulation(c.opts);
    const startSnap = sim.getSnapshot();
    const initBlocks = new Map(startSnap.blocks.map((b) => [b.id, b]));

    for (let t = 0; t < 1200; t++) {
      sim.stepFixed();
    }

    const endSnap = sim.getSnapshot();
    assert.equal(endSnap.blocks.length, startSnap.blocks.length, `${c.label}: no blocks may break or vanish at idle`);
    assert.equal(endSnap.hud.leftIntegrityPct, 100, `${c.label}: left integrity must stay 100% at idle`);
    assert.equal(endSnap.hud.rightIntegrityPct, 100, `${c.label}: right integrity must stay 100% at idle`);
    assert.equal(
      endSnap.neighbors.filter((n) => !n.alive).length,
      0,
      `${c.label}: zero neighbors may be KO'd at idle`
    );

    let maxStructDx = 0;
    let maxStructDy = 0;
    let maxStructAng = 0;
    let maxBoulderDx = 0;
    let maxBoulderDy = 0;
    for (const blk of endSnap.blocks) {
      const init = initBlocks.get(blk.id)!;
      const dx = Math.abs(blk.x - init.x);
      const dy = Math.abs(blk.y - init.y);
      const ang = Math.abs(blk.angle - init.angle);
      assert.equal(blk.hp, init.hp, `${c.label}: block ${blk.id} must not take idle damage`);
      if (blk.propKind === 'rolling_boulder') {
        if (dx > maxBoulderDx) maxBoulderDx = dx;
        if (dy > maxBoulderDy) maxBoulderDy = dy;
      } else {
        if (dx > maxStructDx) maxStructDx = dx;
        if (dy > maxStructDy) maxStructDy = dy;
        if (ang > maxStructAng) maxStructAng = ang;
      }
    }

    assert.ok(
      maxStructDx < 5.0 && maxStructDy < 15.5,
      `${c.label}: structural blocks must stay virtually motionless at idle (maxDx=${maxStructDx.toFixed(2)}px, maxDy=${maxStructDy.toFixed(2)}px)`
    );
    assert.ok(
      maxStructAng < 0.05,
      `${c.label}: structural blocks must not tilt at idle (maxAng=${maxStructAng.toFixed(3)}rad)`
    );
    assert.ok(
      maxBoulderDx < 4.0 && maxBoulderDy < 13.0,
      `${c.label}: perched rolling boulders must remain settled on ledges (maxDx=${maxBoulderDx.toFixed(2)}px, maxDy=${maxBoulderDy.toFixed(2)}px)`
    );
  }
});

test('architectural & landscape variance: procedural houses span 2-18 stories, >=1300px mega-wide compounds, 12 biomes, 30 block styles, 22 ornaments, 7 wallpaper patterns & all 9 natural center-valley landmarks with 100% idle stability', () => {
  const seenStories = new Set<string>();
  const seenBiomes = new Set<string>();
  const seenStyles = new Set<string>();
  const seenOrnaments = new Set<string>();
  const seenPatterns = new Set<string>();
  const seenLandscapes = new Set<string>();
  const seenArchetypes = new Map<string, string>();
  let minWidth = Infinity;
  let maxWidth = 0;
  let minHeight = Infinity;
  let maxHeight = 0;

  const targetArchetypes = [
    'two story megabunker',
    'nine story megaspire',
    'ten story babel tower',
    'eleven story cloud spire',
    'twelve story megalith',
    'fourteen story titan',
    'fifteen story citadel spire',
    'eighteen story apex',
    'sixteen story twin towers',
    'colossal mega estate',
    'sprawling mega compound',
    'grand five village',
    'great wall citadel',
    'waterfall cliff citadel',
    'twin mesa bridge fort',
    'giant redwood canopy city',
    'skybridge twin towers high',
    'staircase colosseum',
    'triple stilt treehouse',
    'asymmetric bridge canyon',
    'chess castle crenellation',
    'stepped cantilever loft',
    'needle skyscraper',
    'twin bunker compound',
    'three cottage village',
    'stilt canopy palace',
    'hollow o donut',
    'cathedral grand hall',
    'sky island archipelago',
    'floating cloud fortress',
    'orbital hover platforms',
    'sky citadel metropolis',
    'grand sky archipelago',
  ];

  for (let i = 0; i < 820; i++) {
    const baseSeed = `VAR-${1000 + i * 37}`;
    const biomeId = selectProceduralBiome(baseSeed);
    seenBiomes.add(biomeId);
    seenLandscapes.add(selectLandscapeFeature(baseSeed, biomeId));
    const leftSpec = generateProceduralHouseSpec(`${baseSeed}-A`, 'left');
    const rightSpec = generateProceduralHouseSpec(`${baseSeed}-B`, 'left');

    // Asymmetric paired houses across the street must NEVER share identical silhouette + theme
    assert.notEqual(
      leftSpec.tagline.replace(`(${baseSeed}-A)`, ''),
      rightSpec.tagline.replace(`(${baseSeed}-B)`, ''),
      `Seed ${baseSeed}: asymmetric left & right houses should differ in style & silhouette`
    );

    for (const [spec, pSeed] of [
      [leftSpec, baseSeed],
      [rightSpec, baseSeed],
    ] as const) {
      seenStories.add(spec.stories);
      if (spec.wallpaperPattern) seenPatterns.add(spec.wallpaperPattern);
      if (spec.foundationWidth > 0) {
        minWidth = Math.min(minWidth, spec.foundationWidth);
        maxWidth = Math.max(maxWidth, spec.foundationWidth);
      }
      maxWidth = Math.max(maxWidth, spec.footprintWidth);
      minHeight = Math.min(minHeight, spec.footprintHeight);
      maxHeight = Math.max(maxHeight, spec.footprintHeight);
      for (const b of spec.blocks) {
        if (b.style) seenStyles.add(b.style);
      }
      for (const orn of spec.ornaments ?? []) {
        seenOrnaments.add(orn.kind);
      }
      for (const arch of targetArchetypes) {
        if (spec.tagline.includes(arch) && !seenArchetypes.has(arch)) {
          seenArchetypes.set(arch, pSeed);
        }
      }
    }
  }

  for (const expectedStory of [
    '2 Stories',
    '3 Stories',
    '4 Stories',
    '5 Stories',
    '6 Stories',
    '7 Stories',
    '8 Stories',
    '9 Stories',
    '10 Stories',
    '11 Stories',
    '12 Stories',
    '14 Stories',
    '15 Stories',
    '16 Stories',
    '18 Stories',
  ]) {
    assert.ok(seenStories.has(expectedStory), `Expected procedural variance to include ${expectedStory}`);
  }
  for (const expectedBiome of [
    'suburban',
    'alpine',
    'coastal',
    'autumn',
    'mesa',
    'sunset',
    'snowy',
    'twilight',
    'sakura',
    'cloudscape',
    'redwood_fjord',
    'canyon_oasis',
  ]) {
    assert.ok(seenBiomes.has(expectedBiome), `Expected procedural variance to include biome '${expectedBiome}'`);
  }
  for (const feat of ALL_LANDSCAPE_FEATURES) {
    assert.ok(seenLandscapes.has(feat), `Expected procedural worlds to include natural landscape feature '${feat}'`);
  }
  assert.ok(
    maxWidth >= 1300 && maxWidth - minWidth >= 900,
    `House footprint widths should vary dramatically (needle towers vs >=1300px ultra-wide compounds), got ${minWidth}..${maxWidth}`
  );
  assert.ok(
    maxHeight >= 1950 && maxHeight - minHeight >= 1500,
    `House heights should vary dramatically (2-story megabunkers vs 18-story stratosphere spires), got ${minHeight}..${maxHeight}`
  );
  for (const style of [
    'half_timber',
    'terracotta',
    'alpine_log',
    'brick_deco',
    'lighthouse_stripe',
    'gingerbread',
    'steampunk_brass',
    'neon_arcade',
    'wizard_stone',
    'circus_tent',
    'crystal_iron',
    'sandstone_hieroglyph',
    'rocket_truss',
    'haunted_manor',
    'bamboo_tiki',
    'glacial_ice',
    'obsidian_lava',
    'riveted_sub',
    'toy_brick',
    'sky_island',
    'cloud_deck',
    'fairy_moss',
    'pirate_plank',
    'hazard_steel',
    'jade_temple',
    'cliff_rock',
    'moss_cliff',
    'sandstone_mesa',
    'redwood_bark',
  ]) {
    assert.ok(seenStyles.has(style), `Expected architectural BlockStyle '${style}' across seeded worlds`);
  }
  // Verify volcanic_basalt appears in volcano_vent landscape feature
  const volcanoSpec = buildLandscapeFeatureBlocks('volcano_vent', 'canyon_oasis');
  assert.ok(
    volcanoSpec.blocks.some((b) => b.style === 'volcanic_basalt'),
    'volcano_vent natural landmark should use volcanic_basalt blocks'
  );
  for (const orn of [
    'gable_roof',
    'water_tower',
    'lighthouse_lantern',
    'windmill_blades',
    'wizard_cone',
    'giant_clock',
    'circus_top',
    'onion_dome',
    'neon_beacon',
    'radio_spire',
    'pyramid_cap',
    'rocket_nose',
    'haunted_belfry',
    'tiki_thatch',
    'ice_crown',
    'lava_vent',
    'periscope_tower',
    'pinwheel_roof',
    'mushroom_cap',
    'pirate_mast',
    'mech_crest',
    'sun_altar',
  ]) {
    assert.ok(seenOrnaments.has(orn), `Expected roof ornament '${orn}' across seeded worlds`);
  }
  for (const pat of ['stripes', 'polka', 'grid_tile', 'brick_interior', 'starry', 'wood_paneling', 'chevron']) {
    assert.ok(seenPatterns.has(pat), `Expected interior wallpaperPattern '${pat}' across seeded worlds`);
  }

  // Verify ALL 9 natural center-valley landmarks have zero static block overlaps, clear Mystery Box airspaces,
  // don't alter either team's 100% house integrity, and stand 100% rock-solid over 4s live Matter.js idle!
  for (const feat of ALL_LANDSCAPE_FEATURES) {
    const lSpec = buildLandscapeFeatureBlocks(feat, 'redwood_fjord');
    for (let i = 0; i < lSpec.blocks.length; i++) {
      const a = lSpec.blocks[i];
      if (a.propKind === 'rolling_boulder') continue;
      for (let j = i + 1; j < lSpec.blocks.length; j++) {
        const b = lSpec.blocks[j];
        if (b.propKind === 'rolling_boulder') continue;
        const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        assert.ok(
          !(ox > 1.5 && oy > 1.5),
          `landscape:${feat}: block overlap (${ox.toFixed(1)}x${oy.toFixed(1)}px) between blocks #${i} and #${j}`
        );
      }
    }

    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      leftMapOverride: 'mansion',
      rightMapOverride: 'mansion',
      landscapeFeatureOverride: feat,
      worldSeed: `LAND-${feat.toUpperCase()}`,
      ambientPreview: false,
    });
    const startSnap = sim.getSnapshot();
    assert.equal(startSnap.hud.landscapeFeature, feat);
    // Mystery Boxes must clear center-valley landscape blocks without overlapping
    const landBlocks = startSnap.blocks.filter((b) => b.isLandscape);
    for (const mb of startSnap.mysteryBoxes) {
      for (const lb of landBlocks) {
        const ox = (60 + lb.w) / 2 - Math.abs(mb.x - lb.x);
        const oy = (60 + lb.h) / 2 - Math.abs(mb.y - lb.y);
        assert.ok(
          !(ox > 2 && oy > 2),
          `landscape:${feat}: Mystery Box ${mb.id} at (${mb.x},${mb.y}) overlaps landscape block at (${lb.x},${lb.y})`
        );
      }
    }
    const initPos = new Map(startSnap.blocks.map((b) => [b.id, { x: b.x, y: b.y, angle: b.angle, hp: b.hp }]));
    for (let f = 0; f < 480; f++) sim.stepFixed();
    const endSnap = sim.getSnapshot();
    assert.equal(endSnap.blocks.length, startSnap.blocks.length, `landscape:${feat}: no blocks may break at idle`);
    assert.equal(endSnap.hud.leftIntegrityPct, 100, `landscape:${feat}: left integrity stays 100%`);
    assert.equal(endSnap.hud.rightIntegrityPct, 100, `landscape:${feat}: right integrity stays 100%`);
    for (const blk of endSnap.blocks) {
      if (blk.propKind === 'rolling_boulder') continue;
      const init = initPos.get(blk.id)!;
      assert.ok(
        Math.abs(blk.x - init.x) < 3.0 && Math.abs(blk.y - init.y) < 12.5 && Math.abs(blk.angle - init.angle) < 0.04,
        `landscape:${feat}: block ${blk.id} drifted at idle`
      );
    }
  }

  // Live Matter.js 4-second idle stability check across EVERY radical silhouette archetype (including 18-story spires, 1,400px mega-compounds, cliff/redwood/mesa forts & sky islands)!
  assert.equal(
    seenArchetypes.size,
    targetArchetypes.length,
    `Expected all ${targetArchetypes.length} radical silhouettes to spawn, got missing: ${targetArchetypes
      .filter((a) => !seenArchetypes.has(a))
      .join(', ')}`
  );
  for (const [arch, seed] of seenArchetypes.entries()) {
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      worldMode: 'procedural',
      worldSeed: seed,
      mirrorMode: false,
      ambientPreview: false,
    });
    const startSnap = sim.getSnapshot();
    const initialPos = new Map(startSnap.blocks.map((b) => [b.id, { x: b.x, y: b.y, angle: b.angle, hp: b.hp }]));
    for (let f = 0; f < 480; f++) {
      sim.stepFixed();
    }
    const endSnap = sim.getSnapshot();
    assert.equal(endSnap.blocks.length, startSnap.blocks.length, `${arch} (${seed}): no blocks may break at idle`);
    let maxDx = 0;
    let maxDy = 0;
    let maxAng = 0;
    for (const blk of endSnap.blocks) {
      if (blk.propKind === 'rolling_boulder') continue;
      const init = initialPos.get(blk.id)!;
      const dx = Math.abs(blk.x - init.x);
      const dy = Math.abs(blk.y - init.y);
      const ang = Math.abs(blk.angle - init.angle);
      if (dx > maxDx) maxDx = dx;
      if (dy > maxDy) maxDy = dy;
      if (ang > maxAng) maxAng = ang;
    }
    assert.ok(
      maxDx < 5.0 && maxAng < 0.05 && maxDy < 19.0,
      `${arch} (${seed}): must stand rock-solid at idle (dx=${maxDx.toFixed(2)}px, dy=${maxDy.toFixed(2)}px, ang=${maxAng.toFixed(4)}rad)`
    );
  }
});

test('monumental architectural landmarks & new procedural themes expose rich block styles, support-gated ornaments & reactive props', () => {
  // 1. Check all 3 new handcrafted landmarks
  const cath = getHouseMapSpec('grand_cathedral');
  const gard = getHouseMapSpec('hanging_gardens');
  const opera = getHouseMapSpec('clockwork_opera');

  assert.ok(cath.blocks.some((b) => b.style === 'gothic_rib'), 'grand_cathedral must use gothic_rib blocks');
  assert.ok((cath.ornaments ?? []).some((o) => o.kind === 'flying_buttress'), 'grand_cathedral must have flying buttresses');
  assert.ok((cath.ornaments ?? []).some((o) => o.kind === 'rose_window'), 'grand_cathedral must have a stained-glass rose window');
  assert.ok((cath.ornaments ?? []).some((o) => o.kind === 'bell_belfry'), 'grand_cathedral must have a bell belfry');
  assert.ok(cath.blocks.some((b) => b.propKind === 'firework_stash'), 'grand_cathedral must include firework_stash');
  assert.ok(cath.blocks.some((b) => b.propKind === 'steam_boiler'), 'grand_cathedral must include steam_boiler');
  assert.ok(cath.blocks.some((b) => b.propKind === 'chandelier'), 'grand_cathedral must include chandelier');

  assert.ok(gard.blocks.some((b) => b.style === 'marble_colonnade'), 'hanging_gardens must use marble_colonnade blocks');
  assert.ok((gard.ornaments ?? []).some((o) => o.kind === 'hanging_waterfall'), 'hanging_gardens must have hanging waterfalls');
  assert.ok((gard.ornaments ?? []).some((o) => o.kind === 'balcony_railing'), 'hanging_gardens must have terrace railings');

  assert.ok(opera.blocks.some((b) => b.style === 'copper_mansard'), 'clockwork_opera must use copper_mansard roofs');
  assert.ok((opera.ornaments ?? []).some((o) => o.kind === 'mansard_dormer'), 'clockwork_opera must have mansard dormers');

  // 2. Check procedural houses emit the 4 new architectural block styles & mid-tier ornaments
  const seenNewStyles = new Set<string>();
  const seenMidOrnaments = new Set<string>();
  const seenReactiveProps = new Set<string>();
  for (let i = 0; i < 160; i++) {
    const spec = generateProceduralHouseSpec(`ARCH-${3000 + i}-A`, 'left');
    for (const blk of spec.blocks) {
      if (blk.style) seenNewStyles.add(blk.style);
      if (blk.propKind) seenReactiveProps.add(blk.propKind);
    }
    for (const orn of spec.ornaments ?? []) {
      seenMidOrnaments.add(orn.kind);
    }
  }
  for (const st of ['marble_colonnade', 'gothic_rib', 'art_deco_gold', 'copper_mansard']) {
    assert.ok(seenNewStyles.has(st), `Expected procedural worlds to emit architectural block style '${st}'`);
  }
  for (const orn of ['arch_portico', 'rose_window', 'balcony_railing', 'flying_buttress', 'deco_fin', 'bell_belfry', 'mansard_dormer']) {
    assert.ok(seenMidOrnaments.has(orn), `Expected procedural worlds to emit architectural ornament '${orn}'`);
  }
  for (const prop of ['firework_stash', 'steam_boiler', 'chandelier']) {
    assert.ok(seenReactiveProps.has(prop), `Expected procedural worlds to spawn reactive prop '${prop}'`);
  }
});

test('interactive Arena Gadgets (Warp Portals, Pinball Bumpers, Sky Jetstreams) transform projectile trajectories cleanly', () => {
  const rng = createSeededRng('GADGET-TEST');
  const portals = generateArenaGadgets(rng, -320, [], 'portal_surge');
  assert.equal(portals.length, 2);
  assert.equal(portals[0].kind, 'portal');
  assert.equal(portals[0].pairId, portals[1].id);
  assert.equal(portals[1].pairId, portals[0].id);

  const bumpers = generateArenaGadgets(rng, -320, [], 'bumper_frenzy');
  assert.equal(bumpers.length, 3);
  assert.ok(bumpers.every((b) => b.kind === 'bumper'));

  const jets = generateArenaGadgets(rng, -320, [], 'jetstream_gust');
  assert.equal(jets.length, 1);
  assert.equal(jets[0].kind, 'jetstream');

  // Pure portal exit boosts speed & clears exit rim
  const exit = computePortalExit({ x: 14, y: 2 }, portals[1]);
  assert.ok(Math.hypot(exit.vx, exit.vy) > Math.hypot(14, 2), 'Portal warp should boost projectile velocity');
  assert.ok(Math.hypot(exit.x - portals[1].x, exit.y - portals[1].y) >= portals[1].radius + 15);

  // Pure bumper bounce banks front hits steeply up-and-forward (sky-ramp trick shot) with supercharged speed!
  const bounce = computeBumperBounce({ x: 2150, y: 500 }, { x: 16, y: 0 }, { x: 2200, y: 500 });
  assert.ok(bounce.vx > 10 && bounce.vy < -8, `Expected bumper to bank shot forward-and-up, got (${bounce.vx.toFixed(2)}, ${bounce.vy.toFixed(2)})`);
  assert.ok(Math.hypot(bounce.vx, bounce.vy) > 16, 'Bumper bounce should supercharge projectile speed');

  // Live simulation check: ambientPreview has 0 gadgets/skySurprises, live match spawns both!
  const previewSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    ambientPreview: true,
    leftMapOverride: 'grand_cathedral',
    rightMapOverride: 'hanging_gardens',
  });
  assert.equal(previewSim.getSnapshot().arenaGadgets?.length ?? 0, 0);
  assert.equal(previewSim.getSnapshot().skySurprises?.length ?? 0, 0);

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'grand_cathedral',
    rightMapOverride: 'hanging_gardens',
    worldSeed: 'PORTAL-101',
  });
  const snap0 = sim.getSnapshot();
  assert.ok((snap0.arenaGadgets?.length ?? 0) >= 1, 'Live match should spawn active arena gadgets');
  assert.equal(snap0.skySurprises?.length ?? 0, 1, 'Live match should spawn an initial drifting Sky Surprise balloon');

  // Force a portal pair directly in front of left shooter & verify live portal warp + cooldown!
  const simAny = sim as unknown as {
    arenaGadgets: Array<{ id: string; kind: 'portal' | 'bumper' | 'jetstream'; x: number; y: number; radius: number; width?: number; height?: number; pairId?: string; color: string; secondaryColor?: string; pulseTimer?: number }>;
  };
  const shooter = sim.getActiveShooterOrigin();
  simAny.arenaGadgets = [
    { id: 'p_a', kind: 'portal', x: shooter.x + 140, y: shooter.y - 40, radius: 44, pairId: 'p_b', color: '#f97316', pulseTimer: 0 },
    { id: 'p_b', kind: 'portal', x: 2450, y: 420, radius: 44, pairId: 'p_a', color: '#06b6d4', pulseTimer: 0 },
  ];
  assert.equal(sim.fireShot('left', { x: -135, y: 42 }, 'sniper'), true);
  let sawWarp = false;
  for (let i = 0; i < 45; i++) {
    sim.stepFixed();
    const evs = sim.drainEvents();
    if (evs.some((e) => e.type === 'portal_warp')) sawWarp = true;
  }
  assert.equal(sawWarp, true, 'Firing through an entrance warp portal should emit portal_warp and teleport projectile');
  const afterWarp = sim.getSnapshot();
  if (afterWarp.projectiles.length > 0) {
    assert.ok(afterWarp.projectiles[0].x > 2400, 'Warped projectile should emerge from partner portal across valley');
  }

  // Verify bumper ricochet + boosted power shot in live simulation
  const simB = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
  });
  const simBAny = simB as unknown as typeof simAny;
  const sB = simB.getActiveShooterOrigin();
  simBAny.arenaGadgets = [
    { id: 'bmp_1', kind: 'bumper', x: sB.x + 150, y: sB.y - 36, radius: 44, color: '#ec4899', pulseTimer: 0 },
  ];
  assert.equal(simB.fireShot('left', { x: -135, y: 38 }, 'sniper'), true);
  let sawBumper = false;
  let sawBoosted = false;
  for (let i = 0; i < 40; i++) {
    simB.stepFixed();
    if (simB.drainEvents().some((e) => e.type === 'bumper_bounce')) sawBumper = true;
    if (simB.getSnapshot().projectiles.some((p) => p.boosted)) sawBoosted = true;
  }
  assert.equal(sawBumper, true, 'Hitting a sky bumper should emit bumper_bounce');
  assert.equal(sawBoosted, true, 'Hitting a sky bumper should supercharge projectile boosted=true');
});

test('drifting Sky Surprises unlock W.M.D. weapons, triple clones, meteor showers, energy shields & foundation quakes', () => {
  const rng = createSeededRng('SKY-REWARD-TEST');
  const sBalloon = createSkySurprise(rng, 'test_b', 'balloon', -200);
  const sChute = createSkySurprise(rng, 'test_p', 'parachute', -200);
  assert.equal(sBalloon.kind, 'balloon');
  assert.equal(sChute.kind, 'parachute');

  // 1. W.M.D. Sky Surprise unlocks Concrete Donkey for team's next turn, then reverts after firing!
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
  });
  const simAny = sim as unknown as {
    skySurprises: Array<{ id: string; kind: 'balloon' | 'parachute'; x: number; y: number; vx: number; vy: number; radius: number; reward: string; color: string; accentColor: string; label: string }>;
    arenaGadgets: unknown[];
    mysteryBoxes: Map<string, unknown>;
    advanceTurn: () => void;
    damageNeighbor: (id: string, amount: number, label?: string) => void;
  };
  simAny.arenaGadgets = [];
  simAny.mysteryBoxes.clear();
  const shooter = sim.getActiveShooterOrigin();
  simAny.skySurprises = [
    {
      id: 'sky_wmd',
      kind: 'balloon',
      x: shooter.x + 145,
      y: shooter.y - 40,
      vx: 0,
      vy: 0,
      radius: 42,
      reward: 'wmd_donkey',
      color: '#f59e0b',
      accentColor: '#fef08a',
      label: 'DONKEY',
    },
  ];
  assert.equal(sim.fireShot('left', { x: -135, y: 40 }, 'sniper'), true);
  let sawUnlock = false;
  for (let i = 0; i < 35; i++) {
    sim.stepFixed();
    if (sim.drainEvents().some((e) => e.type === 'wmd_unlock')) sawUnlock = true;
  }
  assert.equal(sawUnlock, true, 'Popping a W.M.D. Sky Surprise should emit wmd_unlock');
  assert.equal(sim.getSnapshot().hud.pendingSuperWeapon?.left, 'donkey');

  // Advance two turns so Left gets its next turn armed with Concrete Donkey!
  simAny.advanceTurn(); // right
  simAny.advanceTurn(); // left
  assert.equal(sim.getSnapshot().hud.selectedWeapon, 'donkey', 'Team next turn should arm the unlocked W.M.D. weapon');
  assert.equal(sim.fireShot('left', { x: -120, y: 80 }), true);
  assert.equal(sim.getSnapshot().hud.pendingSuperWeapon?.left, null, 'W.M.D. charge must be consumed after firing');

  // 2. Triple Clone Split spawns 2 extra mid-air clones (3 total)
  const simClone = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
  });
  const scAny = simClone as unknown as typeof simAny;
  scAny.arenaGadgets = [];
  const scOrigin = simClone.getActiveShooterOrigin();
  scAny.skySurprises = [
    {
      id: 'sky_clone',
      kind: 'balloon',
      x: scOrigin.x + 140,
      y: scOrigin.y - 36,
      vx: 0,
      vy: 0,
      radius: 42,
      reward: 'multishot_split',
      color: '#a855f7',
      accentColor: '#e9d5ff',
      label: '3X SPLIT',
    },
  ];
  assert.equal(simClone.fireShot('left', { x: -135, y: 38 }, 'sniper'), true);
  let peakProjs = 0;
  for (let i = 0; i < 28; i++) {
    simClone.stepFixed();
    peakProjs = Math.max(peakProjs, simClone.getSnapshot().projectiles.length);
  }
  assert.ok(peakProjs >= 3, `multishot_split should clone shot into 3 projectiles, saw peak=${peakProjs}`);

  // 3. Shield Bubble grants shieldHp and absorbs incoming damage before HP!
  const simShield = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'mansion',
    rightMapOverride: 'mansion',
  });
  const shAny = simShield as unknown as typeof simAny;
  shAny.arenaGadgets = [];
  const shOrigin = simShield.getActiveShooterOrigin();
  shAny.skySurprises = [
    {
      id: 'sky_shield',
      kind: 'balloon',
      x: shOrigin.x + 140,
      y: shOrigin.y - 36,
      vx: 0,
      vy: 0,
      radius: 42,
      reward: 'shield_bubble',
      color: '#06b6d4',
      accentColor: '#cffafe',
      label: 'SHIELD',
    },
  ];
  assert.equal(simShield.fireShot('left', { x: -135, y: 38 }, 'sniper'), true);
  for (let i = 0; i < 30; i++) simShield.stepFixed();
  const shieldedNbr = simShield.getSnapshot().neighbors.find((n) => n.team === 'left' && (n.shieldHp ?? 0) > 0);
  assert.ok(shieldedNbr, 'shield_bubble reward must grant shieldHp to a left ally');
  const hpBefore = shieldedNbr.hp;
  simShield.drainEvents();
  shAny.damageNeighbor(shieldedNbr.id, 25);
  const blockEvents = simShield.drainEvents();
  assert.ok(blockEvents.some((e) => e.type === 'shield_block'), 'Shield must absorb incoming damage and emit shield_block');
  const shieldedAfter = simShield.getSnapshot().neighbors.find((n) => n.id === shieldedNbr.id)!;
  assert.equal(shieldedAfter.hp, hpBefore, 'Shield should protect HP completely when damage <= shieldHp');
  assert.equal(shieldedAfter.shieldHp, 15, 'Shield HP should decrease from 40 to 15 after blocking 25 damage');
});

test('reactive house surprises (firework stash, steam boiler, bell gong, crystal zap) and turn anomalies trigger cleanly', () => {
  // 1. Moon Gravity prediction curves significantly higher than 1.0x gravity
  const normalPts = predictTrajectory({ x: 600, y: 600 }, { x: 18, y: -16 }, 0, 24, 1 / 42, 'cannon', 1.0);
  const moonPts = predictTrajectory({ x: 600, y: 600 }, { x: 18, y: -16 }, 0, 24, 1 / 42, 'cannon', 0.58);
  assert.ok(
    moonPts[moonPts.length - 1].y < normalPts[normalPts.length - 1].y - 30,
    'Moon Gravity (0.58x) trajectory should stay much higher than standard gravity'
  );

  // 2. Anomaly picker rotates cleanly without immediate repeat
  const a1 = pickNeighborhoodAnomaly(createSeededRng('ANOM-1'));
  const a2 = pickNeighborhoodAnomaly(createSeededRng('ANOM-2'), a1.kind);
  assert.notEqual(a1.kind, a2.kind);

  // 3. Live simulation reactive house props in grand_cathedral (contains firework_stash, steam_boiler, bell, crystal!)
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    leftMapOverride: 'grand_cathedral',
    rightMapOverride: 'grand_cathedral',
    worldSeed: 'CATH-TEST',
  });
  for (let i = 0; i < 130; i++) sim.stepFixed();
  sim.drainEvents();

  const simAny = sim as unknown as {
    blocks: Map<string, { id: string; team: string; propKind?: string; hp: number; body: { position: { x: number; y: number } } }>;
    damageBlock: (blk: unknown, amt: number) => void;
    advanceTurn: () => void;
  };

  // Trigger Firework Stash -> spawns 3 mini firework rockets!
  const fwBlk = Array.from(simAny.blocks.values()).find((b) => b.team === 'right' && b.propKind === 'firework_stash')!;
  assert.ok(fwBlk, 'grand_cathedral should contain a firework_stash prop');
  simAny.damageBlock(fwBlk, 999);
  const fwEvs = sim.drainEvents();
  assert.ok(fwEvs.some((e) => e.type === 'firework_stash_burst'), 'Breaking firework_stash must emit firework_stash_burst');
  assert.ok(sim.getSnapshot().projectiles.length >= 3, 'Breaking firework_stash must launch 3 mini fireworks');

  // Trigger Steam Boiler -> hisses, launches upward, and rockets up!
  const boilerBlk = Array.from(simAny.blocks.values()).find((b) => b.team === 'right' && b.propKind === 'steam_boiler')!;
  assert.ok(boilerBlk, 'grand_cathedral should contain a steam_boiler prop');
  const startBoilerY = boilerBlk.body.position.y;
  simAny.damageBlock(boilerBlk, 999);
  let sawBoilerLaunch = sim.drainEvents().some((e) => e.type === 'boiler_launch');
  let minBoilerY = startBoilerY;
  for (let i = 0; i < 55; i++) {
    sim.stepFixed();
    if (sim.drainEvents().some((e) => e.type === 'boiler_launch')) sawBoilerLaunch = true;
    const cur = sim.getSnapshot().blocks.find((b) => b.id === boilerBlk.id);
    if (cur && cur.y < minBoilerY) minBoilerY = cur.y;
  }
  assert.equal(sawBoilerLaunch, true, 'Damaging steam_boiler must emit boiler_launch');
  assert.ok(minBoilerY < startBoilerY - 40, `Steam boiler should rocket vertically upward (startY=${startBoilerY}, minY=${minBoilerY})`);

  // Trigger Cathedral Bell -> emits bell_gong resonance shockwave!
  const bellBlk = Array.from(simAny.blocks.values()).find((b) => b.team === 'left' && b.propKind === 'bell')!;
  assert.ok(bellBlk, 'grand_cathedral should contain a bell prop');
  simAny.damageBlock(bellBlk, 999);
  assert.ok(sim.drainEvents().some((e) => e.type === 'bell_gong'), 'Breaking bell must emit bell_gong shockwave');

  // Turn 3 activates a dynamic Neighborhood Anomaly!
  simAny.advanceTurn(); // Turn 2
  simAny.advanceTurn(); // Turn 3
  const turn3Evs = sim.drainEvents();
  const turn3Snap = sim.getSnapshot();
  assert.ok(turn3Snap.hud.activeAnomaly, 'Turn 3 must activate a dynamic Neighborhood Anomaly');
  assert.ok(turn3Evs.some((e) => e.type === 'anomaly_start'), 'Activating anomaly must emit anomaly_start event');
});

test('camera zoom & pan pure math clamps zoom cleanly, preserves cursor anchor, and bounds panning', () => {
  // 1. Zoom multiplier clamping & snap-to-1.0 behavior
  assert.equal(clampCameraZoomMult(0.5), CAMERA_MIN_ZOOM_MULT);
  assert.equal(clampCameraZoomMult(1.02), CAMERA_MIN_ZOOM_MULT);
  assert.equal(clampCameraZoomMult(2.25), 2.25);
  assert.equal(clampCameraZoomMult(9.0), CAMERA_MAX_ZOOM_MULT);
  assert.equal(clampCameraZoomMult(Number.NaN), CAMERA_MIN_ZOOM_MULT);

  // 2. Cursor-anchored zoom keeps exact world point under the same screen offset
  const curZoom = 0.35;
  const nextZoom = 0.7;
  const curCx = 2200;
  const curCy = 860;
  const anchorX = 3300;
  const anchorY = 1120;
  const nextCenter = computeZoomAroundPoint(curZoom, nextZoom, curCx, curCy, anchorX, anchorY);
  const screenOffsetBeforeX = (anchorX - curCx) * curZoom;
  const screenOffsetAfterX = (anchorX - nextCenter.x) * nextZoom;
  const screenOffsetBeforeY = (anchorY - curCy) * curZoom;
  const screenOffsetAfterY = (anchorY - nextCenter.y) * nextZoom;
  assert.ok(Math.abs(screenOffsetAfterX - screenOffsetBeforeX) < 1e-6, 'Anchor X must stay pinned on screen');
  assert.ok(Math.abs(screenOffsetAfterY - screenOffsetBeforeY) < 1e-6, 'Anchor Y must stay pinned on screen');

  // 3. Pan clamping keeps zoomed camera inside playable world horizontally and vertically
  const clampedLeft = clampCameraPanTarget(-5000, 900, 0.85, 1440, 900, 980);
  assert.ok(clampedLeft.x > 0 && clampedLeft.x < 1000, `Left pan should clamp cleanly inside world, got ${clampedLeft.x}`);
  const clampedRight = clampCameraPanTarget(9000, 900, 0.85, 1440, 900, 980);
  assert.ok(clampedRight.x < 4400 && clampedRight.x > 3400, `Right pan should clamp cleanly inside world, got ${clampedRight.x}`);
  const clampedLow = clampCameraPanTarget(2200, 5000, 0.85, 1440, 900, 980);
  assert.ok(clampedLow.y <= GROUND_Y + 260, 'Vertical pan should not go far underground');
  const clampedHigh = clampCameraPanTarget(2200, -5000, 0.85, 1440, 900, 1850);
  assert.ok(clampedHigh.y >= GROUND_Y - 1850 - 420, 'Vertical pan should allow viewing 18-story spire tops without flying into void');

  // 4. Quick-focus presets target overview, left house, right house, and active shooter cleanly
  const ov = computeCameraFocusTarget('overview', { activeTeam: 'left', baseCy: 780 });
  assert.equal(ov.zoomMult, 1.0);
  assert.equal(ov.cx, 2200);

  const leftFocus = computeCameraFocusTarget('left', { activeTeam: 'left', baseCy: 780, leftHouseH: 960 });
  assert.ok(leftFocus.zoomMult > 1.5);
  assert.ok(leftFocus.cx < 1500, 'Left focus should center near Maple House');

  const rightFocus = computeCameraFocusTarget('right', { activeTeam: 'left', baseCy: 780, rightHouseH: 960 });
  assert.ok(rightFocus.zoomMult > 1.5);
  assert.ok(rightFocus.cx > 2900, 'Right focus should center near Oak House');

  const shooterFocus = computeCameraFocusTarget('shooter', {
    activeTeam: 'left',
    activeShooterPos: { x: 1100, y: 1200 },
    baseCy: 780,
  });
  assert.ok(shooterFocus.cx > 1100 && shooterFocus.cx < 1600, 'Shooter focus should frame shooter biased slightly toward street');
});

test('slingshot validation rejects NaN/Infinity/invalid weapons, screen-space pull is zoom-invariant, and double-KO tiebreaker uses integrity', () => {
  assert.equal(computeSlingshotVelocity({ x: Number.NaN, y: 80 }, 'cannon').valid, false);
  assert.equal(computeSlingshotVelocity({ x: 80, y: Number.POSITIVE_INFINITY }, 'cannon').valid, false);
  assert.equal(computeSlingshotVelocity({ x: -120, y: 80 }, 'bogus_weapon' as never).valid, false);

  const zeroPull = computeScreenSpaceSlingshotPull({ x: 400, y: 300 }, { x: 400, y: 300 }, 160);
  assert.deepEqual(zeroPull, { x: 0, y: 0 });
  const halfPull = computeScreenSpaceSlingshotPull({ x: 400, y: 300 }, { x: 320, y: 300 }, 160);
  assert.ok(Math.abs(halfPull.x - -MAX_PULL_DISTANCE * 0.5) < 1e-6);
  const clampedPull = computeScreenSpaceSlingshotPull({ x: 400, y: 300 }, { x: 0, y: 300 }, 160);
  assert.ok(Math.abs(Math.hypot(clampedPull.x, clampedPull.y) - MAX_PULL_DISTANCE) < 1e-6);

  const allDead = [
    { team: 'left' as const, alive: false },
    { team: 'right' as const, alive: false },
  ];
  assert.equal(
    evaluateVictory(allDead, { leftIntegrityPct: 40, rightIntegrityPct: 75, activeTeam: 'left' }),
    'right',
    'Double-KO tiebreaker must award victory to team with higher house integrity'
  );
  assert.equal(
    evaluateVictory(allDead, { leftIntegrityPct: 60, rightIntegrityPct: 60, activeTeam: 'left' }),
    'right',
    'Tied integrity double-KO tiebreaker must favor non-active defender'
  );
});
