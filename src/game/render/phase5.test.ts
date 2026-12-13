import assert from 'node:assert/strict';
import test from 'node:test';
import { computePartyAwards } from '../awards.ts';
import { SoundEngine, computeSpatialPan } from '../audio.ts';
import { LEFT_HOUSE_X, WORLD_WIDTH } from '../constants.ts';
import { NeighborhoodSimulation } from '../simulation.ts';
import { computeCinematicCameraTarget, computeResponsiveFitZoom } from './camera.ts';

test('Phase 5: Responsive mobile portrait zoom avoids clipping & frames active shooter', () => {
  const portraitZoom = computeResponsiveFitZoom(390, 844, 980);
  const desktopZoom = computeResponsiveFitZoom(1280, 720, 980);
  assert.ok(portraitZoom >= 0.082 && portraitZoom < 0.14, `Expected mobile portrait fit zoom < 0.14, got ${portraitZoom}`);
  assert.ok(desktopZoom > 0.25 && desktopZoom < 0.5, `Expected desktop 16:9 fit zoom, got ${desktopZoom}`);

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'templates',
    leftMapOverride: 'suburban_classic',
    rightMapOverride: 'brownstone_towers',
  });
  const snap = sim.getSnapshot(1);

  const mobileAimCam = computeCinematicCameraTarget(390, 844, snap, 980, false, 1.0, {
    peekMap: false,
    impactHoldPos: null,
    impactHoldTimer: 0,
    finalKoPos: null,
    finalKoTimer: 0,
  });
  assert.ok(mobileAimCam.targetZoom >= 0.24, `Expected zoomed-in shooter framing on mobile portrait, got ${mobileAimCam.targetZoom}`);
  assert.ok(
    Math.abs(mobileAimCam.targetCx - (LEFT_HOUSE_X + 340)) < 420,
    `Expected mobile aiming camera focused near left house, got cx=${mobileAimCam.targetCx}`
  );

  // Peek Map returns full valley overview centered at WORLD_WIDTH / 2
  const peekCam = computeCinematicCameraTarget(390, 844, snap, 980, false, 1.0, {
    peekMap: true,
    impactHoldPos: null,
    impactHoldTimer: 0,
    finalKoPos: null,
    finalKoTimer: 0,
  });
  assert.equal(peekCam.targetCx, WORLD_WIDTH / 2);
  assert.equal(peekCam.targetZoom, portraitZoom);

  sim.destroy();
});

test('Phase 5: Cinematic camera tracks multi-projectile centroid, impact hold & final-KO slow-mo zoom', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    worldMode: 'templates',
    leftMapOverride: 'suburban_classic',
    rightMapOverride: 'suburban_classic',
  });
  const baseSnap = sim.getSnapshot(1);

  // Multi-projectile centroid tracking
  const multiSnap = {
    ...baseSnap,
    projectiles: [
      {
        id: 'p1',
        weapon: 'cannon' as const,
        team: 'left' as const,
        x: 1800,
        y: 620,
        vx: 14,
        vy: -2,
        angle: 0,
        radius: 14,
        fuseRemaining: 0,
        abilityUsed: true,
        bounces: 0,
        armedToExplode: false,
        isMini: true,
        boosted: false,
        age: 0.5,
      },
      {
        id: 'p2',
        weapon: 'cannon' as const,
        team: 'left' as const,
        x: 2400,
        y: 700,
        vx: 16,
        vy: 1,
        angle: 0,
        radius: 14,
        fuseRemaining: 0,
        abilityUsed: true,
        bounces: 0,
        armedToExplode: false,
        isMini: true,
        boosted: false,
        age: 0.5,
      },
    ],
  };

  const projCam = computeCinematicCameraTarget(1280, 720, multiSnap, 980, false, 2.0, {
    peekMap: false,
    impactHoldPos: null,
    impactHoldTimer: 0,
    finalKoPos: null,
    finalKoTimer: 0,
  });
  assert.ok(Math.abs(projCam.targetCx - 2100) < 60, `Expected centroid cx ~2100, got ${projCam.targetCx}`);

  // Impact hold during settling
  const settleSnap = { ...baseSnap, hud: { ...baseSnap.hud, phase: 'settling' as const } };
  const holdCam = computeCinematicCameraTarget(1280, 720, settleSnap, 980, false, 2.5, {
    peekMap: false,
    impactHoldPos: { x: 3550, y: 1120 },
    impactHoldTimer: 0.9,
    finalKoPos: null,
    finalKoTimer: 0,
  });
  assert.ok(
    holdCam.targetCx > WORLD_WIDTH / 2 + 150 && holdCam.targetZoom > computeResponsiveFitZoom(1280, 720, 980),
    `Expected settling impact hold camera to zoom in and pan right toward impact, got cx=${holdCam.targetCx} zoom=${holdCam.targetZoom}`
  );

  // Final match-winning KO dramatic zoom
  const koCam = computeCinematicCameraTarget(1280, 720, settleSnap, 980, false, 3.0, {
    peekMap: false,
    impactHoldPos: null,
    impactHoldTimer: 0,
    finalKoPos: { x: 3480, y: 1210 },
    finalKoTimer: 1.1,
  });
  assert.ok(koCam.targetZoom >= 0.62, `Expected dramatic close-up KO zoom >= 0.62, got ${koCam.targetZoom}`);
  assert.equal(koCam.targetCx, 3480);

  sim.destroy();
});

test('Phase 5: Post-match Party Awards compute Demolition Expert, Self-Saboteur, Sniper Ace & Crate Goblin', () => {
  const awards = computePartyAwards({
    winner: 'left',
    leftDestructionPct: 35,
    rightDestructionPct: 82,
    leftSelfDamage: 42,
    rightSelfDamage: 8,
    leftCratesBroken: 1,
    rightCratesBroken: 3,
    leftSniperHits: 2,
    rightSniperHits: 0,
    leftDirectHits: 4,
    rightDirectHits: 1,
    leftSurvivors: 3,
    rightSurvivors: 0,
  });

  const ids = awards.map((a) => a.id);
  assert.deepEqual(ids, ['demolition_expert', 'self_saboteur', 'sniper_ace', 'crate_goblin']);
  assert.equal(awards[0].team, 'left');
  assert.equal(awards[1].team, 'left');
  assert.equal(awards[2].team, 'left');
  assert.equal(awards[3].team, 'right');

  // Fast-match fallback includes Block Champions when secondary awards are empty
  const quickAwards = computePartyAwards({
    winner: 'right',
    leftDestructionPct: 12,
    rightDestructionPct: 0,
    leftSelfDamage: 0,
    rightSelfDamage: 0,
    leftCratesBroken: 0,
    rightCratesBroken: 0,
    leftSniperHits: 0,
    rightSniperHits: 0,
    leftDirectHits: 0,
    rightDirectHits: 0,
    leftSurvivors: 0,
    rightSurvivors: 2,
  });
  assert.ok(quickAwards.some((a) => a.id === 'survivor_squad' && a.team === 'right'));
});

test('Phase 5: SoundEngine headless safety, volume clamping, mute toggle & spatial pan', () => {
  const audio = new SoundEngine();
  audio.unlock(); // Safe no-op in Node headless
  audio.setVolume(0.45);
  assert.equal(audio.getVolume(), 0.45);
  audio.setVolume(5.0);
  assert.equal(audio.getVolume(), 1.0);
  audio.setVolume(-1.0);
  assert.equal(audio.getVolume(), 0.0);

  const mutedAfter = audio.toggleMute();
  assert.equal(mutedAfter, true);
  assert.equal(audio.isMuted(), true);

  // Play UI click & material impact_clack events safely without AudioContext
  audio.playUiClick();
  audio.playEvent({ type: 'impact_clack', x: 900, y: 1200, text: 'steel', intensity: 1.1 });
  audio.playEvent({ type: 'impact_clack', x: 3500, y: 1200, text: 'glass', intensity: 0.9 });

  assert.ok(computeSpatialPan(400) < -0.5);
  assert.ok(computeSpatialPan(WORLD_WIDTH - 400) > 0.5);
  assert.equal(computeSpatialPan(WORLD_WIDTH / 2), 0);
});
