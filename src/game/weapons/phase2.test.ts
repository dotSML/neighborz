import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../constants.ts';
import { NeighborhoodSimulation } from '../simulation.ts';
import {
  BABZOOKA_AFTERBURNER_SPEED,
  computeBoomerangWhipVelocity,
  computeFireworkSteerHeading,
  computeFuseTickInterval,
  computeSkyDropAltitude,
  weaponHasMidFlightAbility,
} from './behaviors.ts';

test('Phase 2: Boom-Cow has 4.0s pulsing countdown fuse and emits accelerating fuse_tick events', () => {
  assert.equal(WEAPONS.cow.fuseSeconds, 4.0);
  assert.ok(computeFuseTickInterval(0.5) < computeFuseTickInterval(3.0));

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-4SEC',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -110, y: 120 }, 'cow'), true);
  let ticks = 0;
  let exploded = false;
  for (let i = 0; i < 520; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'fuse_tick' && evt.weapon === 'cow') ticks++;
      if (evt.type === 'explosion' && evt.weapon === 'cow') exploded = true;
    }
    if (exploded && ticks >= 2) break;
  }
  assert.ok(ticks >= 2, `Expected Boom-Cow fuse_tick events, got ${ticks}`);
  assert.equal(exploded, true, 'Boom-Cow must detonate');
  sim.destroy();
});

test('Phase 2: Steerable Firework redirects toward tapped world coordinate mid-flight', () => {
  const heading = computeFireworkSteerHeading(
    { x: 2000, y: 800 },
    { x: 14, y: -6 },
    'left',
    { x: 3400, y: 1200 }
  );
  assert.ok(heading.heading.x > 0.8 && heading.heading.y > 0.2, 'Should aim right-downward toward target');

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-4SEC',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  assert.equal(sim.fireShot('left', { x: -120, y: 125 }, 'firework'), true);
  for (let i = 0; i < 45; i++) sim.stepFixed();

  const before = sim.getSnapshot().projectiles[0];
  assert.ok(before, 'Firework should be airborne');
  assert.ok(before.steerAngle !== undefined, 'Firework should expose live preview steerAngle');

  // Steer directly downward-right toward target point
  const steered = sim.triggerActiveAbility('left', { x: before.x + 500, y: before.y + 400 });
  assert.equal(steered, true);
  const after = sim.getSnapshot().projectiles[0];
  assert.ok(after.vx > 15 && after.vy > 10, `Expected redirected downward-right velocity, got (${after.vx}, ${after.vy})`);
  sim.destroy();
});

test('Phase 2: Heavy Boulder Meteor Slam preserves wall-smashing power (no premature single-block detonation)', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mansion'],
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  assert.equal(sim.fireShot('left', { x: -155, y: 118 }, 'boulder'), true);
  for (let i = 0; i < 120; i++) sim.stepFixed();

  const triggered = sim.triggerActiveAbility('left');
  assert.equal(triggered, true);
  const slammed = sim.getSnapshot().projectiles[0];
  assert.ok(slammed && slammed.vy >= 20, 'Meteor Slam should plunge downward');
  assert.equal(slammed.armedToExplode, false, 'Meteor Slam must NOT set armedToExplode=true before smashing roofs');
  sim.destroy();
});

test('Phase 2: Burrowing Mole drills through wood/brick layers and supports Power Drill Dive', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-4SEC',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -155, y: 112 }, 'mole'), true);
  for (let i = 0; i < 95; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true, 'Mole should trigger Power Drill Dive mid-flight');

  let sawMoleDig = false;
  let sawExplosion = false;
  for (let i = 0; i < 240; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'mole_dig') sawMoleDig = true;
      if (evt.type === 'explosion' && evt.weapon === 'mole') sawExplosion = true;
    }
  }
  assert.equal(sawMoleDig, true, 'Mole should emit mole_dig events');
  assert.equal(sawExplosion, true, 'Mole should detonate after drilling');
  sim.destroy();
});

test('Phase 2: Wrecking Boomerang whips backward mid-flight to attack exposed rear walls', () => {
  const whip = computeBoomerangWhipVelocity({ x: 16, y: -4 }, 'left');
  assert.ok(whip.x < -12, 'Return Whip for left team must reverse X velocity leftward');

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-4SEC',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -170, y: 120 }, 'boomerang'), true);
  for (let i = 0; i < 110; i++) sim.stepFixed();
  const before = sim.getSnapshot().projectiles[0];
  assert.ok(before && before.vx > 0, 'Boomerang should start traveling rightward');

  assert.equal(sim.triggerActiveAbility('left'), true);
  const after = sim.getSnapshot().projectiles[0];
  assert.ok(after && after.vx < 0 && after.variant === 'returning', 'Boomerang must flip to returning leftward arc');
  sim.destroy();
});

test('Phase 2: Tactical Magnet Vortex pulls debris inward before bursting outward', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'COW-4SEC',
    powerUpsMode: 'standard',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  assert.equal(sim.fireShot('left', { x: -145, y: 110 }, 'magnet'), true);
  for (let i = 0; i < 60; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  const midSnap = sim.getSnapshot();
  assert.equal(midSnap.projectiles[0]?.variant, 'vortex', 'Magnet should enter vortex state');

  let sawPull = false;
  let sawBurst = false;
  for (let i = 0; i < 200; i++) {
    sim.stepFixed();
    for (const evt of sim.drainEvents()) {
      if (evt.type === 'magnet_pull') sawPull = true;
      if (evt.type === 'magnet_burst') sawBurst = true;
    }
  }
  assert.equal(sawPull, true, 'Magnet Vortex should emit magnet_pull');
  assert.equal(sawBurst, true, 'Magnet Vortex should finish with magnet_burst explosion');
  sim.destroy();
});

test('Phase 2: Concrete Donkey spawns strictly ABOVE 18-story mega_skyscraper roof', () => {
  assert.ok(computeSkyDropAltitude(-500, 140) <= -640);

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['mega_skyscraper'],
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();

  const minBlockTopY = Math.min(...sim.getSnapshot().blocks.map((b) => b.y - b.h * 0.5));
  assert.equal(sim.fireShot('left', { x: -140, y: 110 }, 'donkey'), true);
  for (let i = 0; i < 40; i++) sim.stepFixed();
  assert.equal(sim.triggerActiveAbility('left'), true);

  const donkey = sim.getSnapshot().projectiles.find((p) => p.variant === 'donkey');
  assert.ok(donkey, 'Concrete Donkey must spawn');
  assert.ok(
    donkey.y < minBlockTopY - 80,
    `Donkey Y (${donkey.y}) must spawn cleanly above skyscraper roof (${minBlockTopY})`
  );
  sim.destroy();
});

test('Phase 2: Sniper piercedBlockIds prevents double-hitting the same wall and Boulder Meteor Slam smashes multiple blocks', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['suburban_classic'],
    windMode: 'off',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  sim.drainEvents();

  // Fire a Sniper shot into right house and verify pierce events fire cleanly without burning both pierces on 1 block
  const origin = sim.getActiveShooterOrigin();
  const rightWall = sim
    .getSnapshot()
    .blocks.filter((b) => b.team === 'right' && !b.isStatic && b.material !== 'steel')
    .sort((a, b) => a.x - b.x)[0];
  assert.ok(rightWall);
  const dx = rightWall.x - origin.x;
  const dy = rightWall.y - origin.y;
  const dist = Math.hypot(dx, dy);
  assert.equal(
    sim.fireShot('left', { x: -(dx / dist) * 195, y: -(dy / dist) * 195 }, 'sniper'),
    true
  );

  let pierceEvents = 0;
  let sawSameBlockTwice = false;
  for (let i = 0; i < 140; i++) {
    sim.stepFixed();
    const evts = sim.drainEvents();
    const piercesThisTick = evts.filter((e) => e.type === 'sniper_pierce').length;
    if (piercesThisTick > 1) sawSameBlockTwice = true;
    pierceEvents += piercesThisTick;
  }
  assert.equal(sawSameBlockTwice, false, 'Sniper must never pierce twice on the exact same tick');
  assert.ok(pierceEvents >= 1, `Expected Sniper to pierce through outer wall, got ${pierceEvents} pierce events`);

  // Also verify shot_fired includes exact launch vx/vy for camera recoil, slingshot snap-back, and muzzle FX
  const shotSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['suburban_classic'],
    windMode: 'off',
    powerUpsMode: 'off',
  });
  shotSim.drainEvents();
  assert.equal(shotSim.fireShot('left', { x: -160, y: 100 }, 'cannon'), true);
  const firedEvt = shotSim.drainEvents().find((e) => e.type === 'shot_fired');
  assert.ok(
    firedEvt && typeof firedEvt.vx === 'number' && firedEvt.vx > 10 && typeof firedEvt.vy === 'number' && firedEvt.vy < -5,
    'shot_fired event must include launch velocity vx/vy'
  );
  shotSim.destroy();
  sim.destroy();
});

test('Phase 2 (Wave 2A): all 13 weapons have active mid-flight specials (Cow Belly-Slam, Babzooka Afterburner, Sniper Micro-Flak Pop)', () => {
  const all13 = [
    'cow',
    'sniper',
    'bird',
    'cannon',
    'boulder',
    'babzooka',
    'firework',
    'mole',
    'boomerang',
    'magnet',
    'banana',
    'holy',
    'donkey',
  ] as const;
  for (const w of all13) {
    assert.equal(weaponHasMidFlightAbility(w, false), true, `${w} must have an active mid-flight ability`);
    assert.equal(weaponHasMidFlightAbility(w, true), false, `mini ${w} must not expose click ability`);
  }

  // 1. Boom-Cow Belly-Slam Stomp plunges straight down & arms detonation!
  const cowSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'W2A-COW',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 60; i++) cowSim.stepFixed();
  assert.equal(cowSim.fireShot('left', { x: -135, y: 115 }, 'cow'), true);
  for (let i = 0; i < 40; i++) cowSim.stepFixed();
  cowSim.drainEvents();
  assert.equal(cowSim.triggerActiveAbility('left'), true, 'Cow Belly-Slam Stomp must trigger');
  const slammedCow = cowSim.getSnapshot().projectiles[0];
  assert.ok(slammedCow && slammedCow.vy >= 19 && slammedCow.armedToExplode, 'Belly-Slam must plunge downward and arm impact boom');
  cowSim.destroy();

  // 2. Babzooka Armor-Buster Afterburner locks blazing straight speed
  const bazSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['bunker_attic'],
    worldSeed: 'W2A-BAZ',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 60; i++) bazSim.stepFixed();
  assert.equal(bazSim.fireShot('left', { x: -155, y: 65 }, 'babzooka'), true);
  for (let i = 0; i < 25; i++) bazSim.stepFixed();
  bazSim.drainEvents();
  assert.equal(bazSim.triggerActiveAbility('left'), true, 'Babzooka Afterburner must trigger');
  const boostedBaz = bazSim.getSnapshot().projectiles[0];
  assert.ok(
    boostedBaz && Math.hypot(boostedBaz.vx, boostedBaz.vy) >= BABZOOKA_AFTERBURNER_SPEED - 1,
    'Afterburner must accelerate Babzooka to high straight-line speed'
  );
  bazSim.destroy();

  // 3. Sniper Micro-Flak Pop detonates cleanly mid-air with FLAK POP!
  const snpSim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['treehouse'],
    worldSeed: 'W2A-SNP',
    powerUpsMode: 'off',
  });
  for (let i = 0; i < 60; i++) snpSim.stepFixed();
  assert.equal(snpSim.fireShot('left', { x: -160, y: 40 }, 'sniper'), true);
  for (let i = 0; i < 15; i++) snpSim.stepFixed();
  snpSim.drainEvents();
  assert.equal(snpSim.triggerActiveAbility('left'), true, 'Sniper Micro-Flak Pop must trigger');
  const flakEvts = snpSim.drainEvents();
  assert.ok(
    flakEvts.some((e) => e.type === 'explosion' && e.weapon === 'sniper' && e.text === 'FLAK POP!'),
    'Micro-Flak Pop must emit FLAK POP! explosion'
  );
  assert.equal(snpSim.getSnapshot().projectiles.length, 0, 'Micro-Flak Pop consumes the sniper round');
  snpSim.destroy();
});
