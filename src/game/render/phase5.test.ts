import assert from 'node:assert/strict';
import test from 'node:test';
import { computePartyAwards } from '../awards.ts';
import { SoundEngine, computeSpatialPan } from '../audio.ts';
import { GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X, WORLD_WIDTH } from '../constants.ts';
import { HOUSE_MAP_ORDER } from '../houseBlueprints.ts';
import {
  getDailyChallengeSpec,
  getDailyDateKey,
  loadDailyBest,
  recordDailyAttempt,
} from '../modes/dailySeed.ts';
import {
  GAUNTLET_STAGES,
  computeGauntletStars,
  getTotalGauntletStars,
  loadGauntletProgress,
  saveGauntletStageResult,
  type StorageLike,
} from '../modes/gauntlet.ts';
import {
  STREET_MUTATORS,
  STREET_MUTATOR_ORDER,
  rollMutatorDraftChoices,
} from '../modes/mutators.ts';
import { ParticlePool } from '../particles.ts';
import { GameRenderer } from '../renderer.ts';
import { computeSlingshotVelocity } from '../rules.ts';
import { NeighborhoodSimulation } from '../simulation.ts';
import type { MatchStats, WorldSnapshot } from '../types.ts';
import {
  computeAimFirstHit,
  computeAimFirstHitCached,
  computeLastShotGhostTrajectory,
} from './drawExtras.ts';
import {
  computeCinematicCameraTarget,
  computeResponsiveFitZoom,
  createCameraDirectorState,
  directorAddTrauma,
  directorFocusPreset,
  directorPanByScreenDelta,
  directorSetAutoCam,
  directorSetPeekMap,
  directorSetReducedShake,
  directorZoomAtPoint,
  directorZoomByStep,
  getDirectorStatus,
  notifyCameraEvent,
  resetCameraDirector,
  stepCameraDirector,
} from './camera.ts';

function makeMockSnapshot(overrides?: Partial<WorldSnapshot>): WorldSnapshot {
  const base: WorldSnapshot = {
    tick: 1,
    time: 1.0,
    blocks: [],
    debris: [],
    neighbors: [
      {
        id: 'left_0',
        team: 'left',
        index: 0,
        name: 'Granny',
        signatureWeapon: 'cow',
        shirtColor: '#d9483b',
        hairColor: '#e2e8f0',
        skinColor: '#fde68a',
        hatStyle: 'bun',
        x: LEFT_HOUSE_X + 120,
        y: GROUND_Y - 120,
        angle: 0,
        hp: 60,
        maxHp: 60,
        alive: true,
        koTimer: 0,
        hitFlash: 0,
      },
      {
        id: 'right_0',
        team: 'right',
        index: 0,
        name: 'Uncle',
        signatureWeapon: 'cannon',
        shirtColor: '#2563eb',
        hairColor: '#475569',
        skinColor: '#fde68a',
        hatStyle: 'cap',
        x: RIGHT_HOUSE_X - 110,
        y: GROUND_Y - 140,
        angle: 0,
        hp: 60,
        maxHp: 60,
        alive: true,
        koTimer: 0,
        hitFlash: 0,
      },
    ],
    projectiles: [],
    shockwaves: [],
    mysteryBoxes: [],
    aim: null,
    hud: {
      turnNumber: 1,
      activeTeam: 'left',
      activeNeighborId: 'left_0',
      activeNeighborName: 'Granny',
      phase: 'aiming',
      wind: 1.5,
      turnTimer: 26,
      selectedWeapon: 'cow',
      ammo: {
        left: {
          cow: -1,
          sniper: -1,
          bird: -1,
          cannon: -1,
          boulder: -1,
          babzooka: -1,
          firework: 3,
          mole: 2,
          boomerang: 2,
          magnet: 2,
          banana: 2,
          holy: 1,
          donkey: 1,
        },
        right: {
          cow: -1,
          sniper: -1,
          bird: -1,
          cannon: -1,
          boulder: -1,
          babzooka: -1,
          firework: 3,
          mole: 2,
          boomerang: 2,
          magnet: 2,
          banana: 2,
          holy: 1,
          donkey: 1,
        },
      },
      leftNeighbors: [{ id: 'left_0', name: 'Granny', hp: 60, maxHp: 60, alive: true, signatureWeapon: 'cow' }],
      rightNeighbors: [{ id: 'right_0', name: 'Uncle', hp: 60, maxHp: 60, alive: true, signatureWeapon: 'cannon' }],
      leftIntegrityPct: 100,
      rightIntegrityPct: 100,
      leftMapId: 'suburban_classic',
      rightMapId: 'brownstone_towers',
      leftMapName: 'Suburban Classic',
      rightMapName: 'Brownstone Towers',
      worldMode: 'templates',
      worldSeed: null,
      biomeId: 'suburban',
      landscapeFeature: 'open_meadow',
      mirrorMode: false,
      canTriggerAbility: false,
      activeProjectileWeapon: null,
      bannerText: null,
      stats: null,
    },
  };
  return {
    ...base,
    ...overrides,
    hud: {
      ...base.hud,
      ...(overrides?.hud ?? {}),
    },
  };
}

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

test('Phase 5: CameraDirector auto-focuses shooter on Turn 1 & AI turns, breathes on aim pull, holds settling impact, and handles manual overrides', () => {
  const dir = createCameraDirectorState();
  const heights = { left: 960, right: 960 };
  const turn1Snap = makeMockSnapshot();

  resetCameraDirector(dir, turn1Snap, heights, true);
  // Step Turn 1 aiming on desktop 1280x720
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 1.0);
  assert.equal(dir.phase, 'shooter_focus');
  assert.ok(dir.targetZoom >= 0.45, `Expected desktop shooter focus zoom >= 0.45, got ${dir.targetZoom}`);
  assert.ok(dir.targetCx < WORLD_WIDTH / 2 - 400, `Expected focus on left shooter, got targetCx=${dir.targetCx}`);

  // Dynamic aim-pull breathing: pulling full power widens zoom & shifts forward toward valley!
  const idleZoom = dir.targetZoom;
  const idleCx = dir.targetCx;
  const pullingSnap = makeMockSnapshot({
    aim: {
      team: 'left',
      shooterId: 'left_0',
      origin: { x: LEFT_HOUSE_X + 148, y: GROUND_Y - 154 },
      pull: { x: -180, y: 120 },
      weapon: 'cow',
      active: true,
    },
  });
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, pullingSnap, heights, false, 1.05);
  assert.ok(dir.targetZoom < idleZoom, `Expected aim pull to breathe zoom wider (${dir.targetZoom} < ${idleZoom})`);
  assert.ok(dir.targetCx > idleCx, `Expected aim pull to shift sightline forward (${dir.targetCx} > ${idleCx})`);

  // AI thinking turn ALSO focuses on the active right-team AI shooter!
  const aiSnap = makeMockSnapshot({
    hud: {
      ...turn1Snap.hud,
      turnNumber: 2,
      activeTeam: 'right',
      activeNeighborId: 'right_0',
      activeNeighborName: 'Uncle',
      phase: 'ai_thinking',
    },
  });
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, aiSnap, heights, false, 1.2);
  assert.equal(dir.phase, 'shooter_focus');
  assert.ok(dir.targetCx > WORLD_WIDTH / 2 + 400, `Expected AI shooter focus on right house, got ${dir.targetCx}`);

  // Switch back to Turn 1 aiming before inspecting Enemy House
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 1.25);
  assert.equal(dir.phase, 'shooter_focus');

  // Manual inspect Enemy House -> firing shot cleanly hands back to launch_beat -> flight_follow -> impact_hold (ZERO settling whiplash!)
  directorFocusPreset(dir, 'enemy', turn1Snap);
  assert.equal(dir.overrideMode, 'manual_inspect');
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 1.3);
  assert.equal(dir.phase, 'user_override');
  assert.ok(dir.targetCx > WORLD_WIDTH / 2 + 400, `Enemy preset should inspect Oak House, got ${dir.targetCx}`);

  // Firing clears manual_inspect and triggers launch_beat + directional recoil kick
  notifyCameraEvent(dir, { type: 'shot_fired', x: LEFT_HOUSE_X + 148, y: GROUND_Y - 154, vx: 20, vy: -10, team: 'left', weapon: 'cannon' }, turn1Snap);
  assert.equal(dir.overrideMode, 'auto');
  assert.ok(dir.launchHoldTimer > 0.05);
  assert.ok(dir.kickX < 0, 'Left shot should impart negative X recoil kick');

  const flightSnap = makeMockSnapshot({
    hud: { ...turn1Snap.hud, phase: 'flying' },
    projectiles: [
      {
        id: 'p1',
        weapon: 'cannon',
        team: 'left',
        x: 2300,
        y: 780,
        vx: 18,
        vy: 3,
        angle: 0,
        radius: 18,
        fuseRemaining: 3,
        abilityUsed: false,
        bounces: 0,
        armedToExplode: false,
        age: 0.6,
      },
    ],
  });
  // Immediately after firing, launch_beat holds briefly so shooter recoil + muzzle flash read clearly
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, flightSnap, heights, false, 1.45);
  assert.equal(dir.phase, 'launch_beat');
  // After 0.12s recoil beat expires, seamlessly hands off to flight_follow
  for (let i = 0; i < 8; i++) {
    stepCameraDirector(dir, 0.02, 0.02, 1280, 720, flightSnap, heights, false, 1.47 + i * 0.02);
  }
  assert.equal(dir.phase, 'flight_follow');

  // Wheel scroll during flight adjusts flightZoomBias without switching to manual_inspect
  const prevUserCx = dir.userTargetCx;
  directorZoomAtPoint(dir, 1.2, 640, 360, { left: 0, top: 0, width: 1280, height: 720 }, flightSnap);
  assert.ok(dir.flightZoomBias > 1.1);
  assert.equal(dir.overrideMode, 'auto');
  assert.equal(dir.userTargetCx, prevUserCx);

  // Portal warp boosts tracking & clears velocity lead
  notifyCameraEvent(dir, { type: 'portal_warp', x: 2000, y: 800, targetX: 2800, targetY: 500 }, flightSnap);
  assert.ok(dir.warpBoostTimer > 0.2);
  assert.equal(dir.smoothVelLeadX, 0);

  // Explosion at Oak House followed by settling phase: MUST hold on Oak House, NOT snap back to left shooter!
  notifyCameraEvent(dir, { type: 'explosion', x: RIGHT_HOUSE_X - 80, y: GROUND_Y - 160, radius: 180, intensity: 1.2, weapon: 'cannon' }, flightSnap);
  const settleSnap = makeMockSnapshot({
    hud: { ...turn1Snap.hud, phase: 'settling' },
    projectiles: [],
  });
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, settleSnap, heights, false, 1.8);
  assert.equal(dir.phase, 'impact_hold');
  assert.ok(dir.targetCx > WORLD_WIDTH / 2 + 250, `Expected settling impact_hold to stay on Oak House, got ${dir.targetCx}`);

  // Final match-winning KO triggers dramatic close-up final_ko_cam
  const finalKoSnap = makeMockSnapshot({
    neighbors: [
      turn1Snap.neighbors[0],
      { ...turn1Snap.neighbors[1], alive: false, hp: 0, koTimer: 1.2 },
    ],
    hud: { ...turn1Snap.hud, phase: 'settling' },
  });
  notifyCameraEvent(dir, { type: 'ko', x: RIGHT_HOUSE_X - 110, y: GROUND_Y - 140, team: 'right' }, finalKoSnap);
  assert.ok(dir.finalKoTimer >= 1.1, 'Final team elimination must trigger finalKoTimer');
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, finalKoSnap, heights, false, 1.9);
  assert.equal(dir.phase, 'final_ko_cam');
  assert.ok(dir.targetZoom >= 0.68);
  assert.equal(dir.targetCx, RIGHT_HOUSE_X - 110);

  // Peek Map override + Auto-Cam toggle + Panning + Hitstop-frozen shake
  dir.finalKoTimer = 0;
  dir.finalKoPos = null;
  directorSetPeekMap(dir, true);
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 2.0);
  assert.equal(dir.targetCx, WORLD_WIDTH / 2);
  assert.equal(getDirectorStatus(dir).isPeekingMap, true);
  directorSetPeekMap(dir, false);

  directorSetAutoCam(dir, false);
  directorFocusPreset(dir, 'left', turn1Snap, 2.0);
  const beforePanX = dir.userTargetCx;
  directorPanByScreenDelta(dir, -60, 0);
  assert.ok(dir.userTargetCx > beforePanX, 'Panning left drag should move camera center right');

  // Hitstop freeze (fxDt === 0) freezes trauma decay cleanly
  directorSetReducedShake(dir, false);
  directorAddTrauma(dir, 0.8);
  const traumaBeforeFreeze = dir.trauma;
  stepCameraDirector(dir, 0.016, 0, 1280, 720, turn1Snap, heights, false, 2.1);
  assert.equal(dir.trauma, traumaBeforeFreeze, 'Trauma must NOT decay during hitstop (fxDt = 0)');
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 2.12);
  assert.ok(dir.trauma < traumaBeforeFreeze, 'Trauma must decay when fxDt > 0');

  // Regression checks: overview_peek does NOT block flight_follow and resets on turn_change when autoCamEnabled
  directorSetAutoCam(dir, true);
  directorFocusPreset(dir, 'overview', turn1Snap);
  assert.equal(dir.overrideMode, 'overview_peek');
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, flightSnap, heights, false, 2.2);
  assert.equal(dir.phase, 'flight_follow', 'overview_peek must not block flight_follow');

  // Regression check: directorZoomByStep(+1) during wide flight adjusts flightZoomBias instead of entering manual_inspect
  dir.zoom = dir.baseZoom;
  dir.targetZoom = dir.baseZoom;
  dir.flightZoomBias = 1.0;
  directorZoomByStep(dir, 1, flightSnap);
  assert.ok(dir.flightZoomBias > 1.1, 'Zooming + during wide flight must adjust flightZoomBias');
  assert.notEqual(dir.overrideMode, 'manual_inspect');

  // Turn transition resets overview_peek back to auto shooter_focus when autoCamEnabled is true
  directorFocusPreset(dir, 'overview', turn1Snap);
  assert.equal(dir.overrideMode, 'overview_peek');
  stepCameraDirector(dir, 0.016, 0.016, 1280, 720, aiSnap, heights, false, 2.25);
  assert.equal(dir.overrideMode, 'auto', 'Turn change must clear overview_peek back to auto');
  assert.equal(dir.phase, 'shooter_focus');

  // Regression check: reducedShake preserves full trauma duration (unscaled trauma, attenuated once on output)
  const dirFull = createCameraDirectorState();
  const dirCalm = createCameraDirectorState();
  directorSetReducedShake(dirCalm, true);
  directorAddTrauma(dirFull, 0.8, 12, 0);
  directorAddTrauma(dirCalm, 0.8, 12, 0);
  assert.equal(dirCalm.trauma, dirFull.trauma, 'reducedShake must not pre-scale trauma');
  stepCameraDirector(dirFull, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 2.3);
  stepCameraDirector(dirCalm, 0.016, 0.016, 1280, 720, turn1Snap, heights, false, 2.3);
  assert.ok(
    Math.abs(dirCalm.shakeX - dirFull.shakeX * 0.3) < 1e-4,
    `Expected single 0.3x output attenuation (calm=${dirCalm.shakeX}, full=${dirFull.shakeX})`
  );

  // GameRenderer public wrapper API verification (for Step 3 App.tsx wiring)
  const renderer = new GameRenderer();
  renderer.resetCameraImmediate(turn1Snap);
  renderer.setAutoCam(true);
  renderer.setReducedShake(true);
  renderer.updateCamera(0.016, 1280, 720, turn1Snap, false, 1.0, 0.016);
  assert.equal(renderer.getCameraStatus().phase, 'shooter_focus');
  assert.equal(renderer.getCameraStatus().reducedShake, true);
  renderer.focusPreset('enemy', turn1Snap);
  assert.equal(renderer.getCameraStatus().overrideMode, 'manual_inspect');
  renderer.notifyCameraEvent(
    { type: 'shot_fired', x: LEFT_HOUSE_X + 148, y: GROUND_Y - 154, vx: 18, vy: -9, team: 'left', weapon: 'cow' },
    turn1Snap
  );
  assert.equal(renderer.getCameraStatus().overrideMode, 'auto');
  renderer.setPeekMap(true);
  assert.equal(renderer.getCameraStatus().isPeekingMap, true);
  renderer.setPeekMap(false);
});

test('Phase 5: ParticlePool handles all new events, blast flashes, callout staggering, and dt-safe damping', () => {
  const pool = new ParticlePool();
  assert.ok(pool.particles.length >= 900);
  assert.ok(pool.rings.length >= 48);
  assert.ok(pool.callouts.length >= 40);
  assert.ok(pool.flashes.length >= 20);

  // Callout vertical staggering prevents overlapping text at identical coords
  pool.spawnCallout(1000, 900, '-30', '#ef4444');
  pool.spawnCallout(1000, 900, 'KO!', '#f59e0b', 1.5, 2, 1.3);
  const activeCallouts = pool.callouts.filter((c) => c.active);
  assert.equal(activeCallouts.length, 2);
  assert.notEqual(activeCallouts[0].y, activeCallouts[1].y, 'Simultaneous callouts must stagger vertically');

  // impact_clack with material tag must NOT spawn a floating text callout
  pool.clear();
  pool.emitFromEvent({ type: 'impact_clack', x: 1200, y: 1100, text: 'steel', intensity: 0.9 });
  assert.equal(pool.callouts.filter((c) => c.active).length, 0);

  // All 12 new SimEventTypes + weapon muzzle blasts emit cleanly without throwing
  const newEvents = [
    'grill_ignite',
    'tv_zap',
    'couch_bounce',
    'steel_ricochet',
    'fuse_tick',
    'mole_dig',
    'boomerang_whip',
    'magnet_pull',
    'magnet_burst',
    'crate_break',
    'trampoline_deflect',
    'duct_tape_repair',
    'storm_strike',
  ] as const;
  for (const type of newEvents) {
    pool.emitFromEvent({ type, x: 2200, y: 900, intensity: 1.0 });
  }
  assert.ok(pool.particles.some((p) => p.active));
  assert.ok(pool.flashes.some((f) => f.active));
  assert.ok(pool.bolts.some((b) => b.active), 'tv_zap / storm_strike / magnet_burst must spawn lightning bolts');

  // Frame-rate independent damping check (1× 1/60s step matches 2× 1/120s steps!)
  const pool60 = new ParticlePool();
  const pool120 = new ParticlePool();
  pool60.spawnParticle(100, 100, 200, 0, 6, 1.0, '#ffffff', 'smoke', 0);
  pool120.spawnParticle(100, 100, 200, 0, 6, 1.0, '#ffffff', 'smoke', 0);
  pool60.update(1 / 60);
  pool120.update(1 / 120);
  pool120.update(1 / 120);
  const vx60 = pool60.particles.find((p) => p.active)!.vx;
  const vx120 = pool120.particles.find((p) => p.active)!.vx;
  assert.ok(Math.abs(vx60 - vx120) < 1e-6, `Expected dt-independent smoke damping (60Hz=${vx60} vs 120Hz=${vx120})`);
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

test('Phase 5: SoundEngine headless safety, volume clamping, mute toggle, new synths, dispose & spatial pan', () => {
  const audio = new SoundEngine();
  audio.unlock(); // Safe no-op in Node headless
  audio.setVolume(0.45);
  assert.equal(audio.getVolume(), 0.45);
  audio.setVolume(5.0);
  assert.equal(audio.getVolume(), 1.0);
  audio.setVolume(-1.0);
  assert.equal(audio.getVolume(), 0.0);
  audio.setVolume(0.8);

  const mutedAfter = audio.toggleMute();
  assert.equal(mutedAfter, true);
  assert.equal(audio.isMuted(), true);
  audio.setMuted(false);

  // Play UI click, timer tick, wind ambience, panned stretch, material clacks & new events safely headless
  audio.playUiClick();
  audio.playTimerTick(3);
  audio.setWindAmbience(5.5);
  audio.playStretch(0.7, LEFT_HOUSE_X);
  audio.playEvent({ type: 'impact_clack', x: 900, y: 1200, text: 'steel', intensity: 1.1 });
  audio.playEvent({ type: 'impact_clack', x: 3500, y: 1200, text: 'glass', intensity: 0.9 });
  audio.playEvent({ type: 'storm_strike', x: 2200, y: 1100, intensity: 1.3 });
  audio.playEvent({ type: 'grill_ignite', x: 1000, y: 1200 });
  audio.playEvent({ type: 'magnet_burst', x: 3300, y: 1000 });
  audio.dispose();

  assert.ok(computeSpatialPan(400) < -0.5);
  assert.ok(computeSpatialPan(WORLD_WIDTH - 400) > 0.5);
  assert.equal(computeSpatialPan(WORLD_WIDTH / 2), 0);
});

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
  };
}

function makeStats(overrides: Partial<MatchStats> = {}): MatchStats {
  return {
    winner: 'left',
    turnsPlayed: 8,
    leftShots: 4,
    rightShots: 4,
    leftHits: 3,
    rightHits: 2,
    leftDestructionPct: 22,
    rightDestructionPct: 68,
    leftSurvivors: 3,
    rightSurvivors: 0,
    ...overrides,
  };
}

test('Phase G5: Gauntlet stages, 3-star scoring, and storage persistence', () => {
  assert.equal(GAUNTLET_STAGES.length, 6);
  const ids = new Set(GAUNTLET_STAGES.map((s) => s.id));
  assert.equal(ids.size, 6, 'All 6 Gauntlet stages must have unique IDs');
  for (let i = 0; i < GAUNTLET_STAGES.length; i++) {
    const s = GAUNTLET_STAGES[i];
    assert.equal(s.stageNumber, i + 1);
    assert.ok(HOUSE_MAP_ORDER.includes(s.leftMapId), `Valid leftMapId: ${s.leftMapId}`);
    assert.ok(HOUSE_MAP_ORDER.includes(s.rightMapId), `Valid rightMapId: ${s.rightMapId}`);
  }
  assert.equal(GAUNTLET_STAGES[5].bossTag, 'BOSS FORTRESS');
  assert.equal(GAUNTLET_STAGES[5].rules.teamSizeRight, 5);

  // 3-star mastery rules
  assert.equal(computeGauntletStars(makeStats({ winner: 'right' }), 'left'), 0);
  assert.equal(computeGauntletStars(makeStats({ turnsPlayed: 14, leftSurvivors: 1 }), 'left'), 1);
  assert.equal(computeGauntletStars(makeStats({ turnsPlayed: 9, leftSurvivors: 1 }), 'left'), 2);
  assert.equal(computeGauntletStars(makeStats({ turnsPlayed: 14, leftSurvivors: 2 }), 'left'), 2);
  assert.equal(computeGauntletStars(makeStats({ turnsPlayed: 10, leftSurvivors: 2 }), 'left'), 3);

  // Storage persistence keeps best stars & fewest turns
  const store = createMemoryStorage();
  assert.deepEqual(loadGauntletProgress(store), {});
  const r1 = saveGauntletStageResult(GAUNTLET_STAGES[0].id, makeStats({ turnsPlayed: 12, leftSurvivors: 1 }), 'left', store);
  assert.equal(r1.starsEarned, 1);
  assert.equal(r1.record.bestTurns, 12);

  const r2 = saveGauntletStageResult(GAUNTLET_STAGES[0].id, makeStats({ turnsPlayed: 7, leftSurvivors: 3 }), 'left', store);
  assert.equal(r2.starsEarned, 3);
  assert.equal(r2.record.stars, 3);
  assert.equal(r2.record.bestTurns, 7);

  // Later loss never wipes existing best stars
  const r3 = saveGauntletStageResult(GAUNTLET_STAGES[0].id, makeStats({ winner: 'right', turnsPlayed: 5 }), 'left', store);
  assert.equal(r3.starsEarned, 0);
  assert.equal(r3.record.stars, 3);
  assert.equal(r3.record.bestTurns, 7);
  assert.deepEqual(getTotalGauntletStars(loadGauntletProgress(store)), { earned: 3, max: 18 });
});

test('Phase G5: Daily Seed determinism, streak tracking, and Street Mutator draft', () => {
  assert.equal(getDailyDateKey(new Date(2026, 4, 9)), '2026-05-09');
  const specA = getDailyChallengeSpec('2026-05-09');
  const specB = getDailyChallengeSpec('2026-05-09');
  const specC = getDailyChallengeSpec('2026-05-10');
  assert.deepEqual(specA, specB, 'Same dateKey must produce identical DailyChallengeSpec');
  assert.equal(specA.worldSeed, 'DAY-2026-05-09');
  assert.notEqual(specA.worldSeed, specC.worldSeed);
  assert.notEqual(specA.leftMapId, specA.rightMapId);
  assert.ok(STREET_MUTATOR_ORDER.includes(specA.mutator));

  // Streak tracking across consecutive days
  const store = createMemoryStorage();
  assert.equal(loadDailyBest('2026-05-09', store).streak, 0);
  const day1 = recordDailyAttempt(makeStats({ turnsPlayed: 9, leftShots: 4, leftHits: 3, leftSurvivors: 2 }), '2026-05-09', 'left', store);
  assert.equal(day1.wins, 1);
  assert.equal(day1.streak, 1);
  assert.equal(day1.bestTurns, 9);
  assert.equal(day1.bestAccuracy, 75);

  const day2 = recordDailyAttempt(makeStats({ turnsPlayed: 7, leftShots: 5, leftHits: 5, leftSurvivors: 4 }), '2026-05-10', 'left', store);
  assert.equal(day2.streak, 2);
  assert.equal(day2.bestTurns, 7);
  assert.equal(day2.bestAccuracy, 100);

  // Gap of 2 days resets streak to 1 on next win
  const day4 = recordDailyAttempt(makeStats({ turnsPlayed: 8 }), '2026-05-12', 'left', store);
  assert.equal(day4.streak, 1);

  // Street Mutators catalog & deterministic draft exclusion
  assert.equal(STREET_MUTATOR_ORDER.length, 7);
  for (const id of STREET_MUTATOR_ORDER) {
    assert.equal(STREET_MUTATORS[id].id, id);
    assert.ok(STREET_MUTATORS[id].name.length > 0);
  }
  const draft1 = rollMutatorDraftChoices('series-r2', ['moon_gravity', 'gale_winds'], 3);
  const draft2 = rollMutatorDraftChoices('series-r2', ['moon_gravity', 'gale_winds'], 3);
  assert.deepEqual(draft1, draft2);
  assert.equal(draft1.length, 3);
  assert.equal(new Set(draft1).size, 3);
  assert.ok(!draft1.includes('moon_gravity'));
  assert.ok(!draft1.includes('gale_winds'));
});

test('Phase G4: SpeechBubbleSlot pooling, 12 new gameplay FX & audio synths, ghost-arc launch wind, and first-hit sightline', () => {
  // 1. SpeechBubbleSlot pooling (max 3, same-neighbor update, oldest eviction, update expiry)
  const pool = new ParticlePool();
  assert.equal(pool.speechBubbles.length, 3);
  pool.emitFromEvent({ type: 'speech_bark', x: 900, y: 1200, neighborId: 'left_0', team: 'left', text: 'MOO-VE IT!' });
  pool.emitFromEvent({ type: 'speech_bark', x: 950, y: 1200, neighborId: 'left_0', team: 'left', text: 'EAT COW!' });
  assert.equal(pool.speechBubbles.filter((b) => b.active).length, 1, 'Same neighborId must update bubble in-place');
  assert.equal(pool.speechBubbles.find((b) => b.active)?.text, 'EAT COW!');
  assert.equal(pool.callouts.filter((c) => c.active).length, 0, 'speech_bark must NOT spawn duplicate floating callout');

  pool.update(0.4);
  pool.emitFromEvent({ type: 'speech_bark', x: 1000, y: 1200, neighborId: 'left_1', text: 'BARK 2' });
  pool.emitFromEvent({ type: 'speech_bark', x: 1050, y: 1200, neighborId: 'left_2', text: 'BARK 3' });
  pool.emitFromEvent({ type: 'speech_bark', x: 1100, y: 1200, neighborId: 'right_0', text: 'BARK 4' });
  const activeTexts = pool.speechBubbles.filter((b) => b.active).map((b) => b.text);
  assert.equal(activeTexts.length, 3, 'Speech bubble pool must stay capped at 3');
  assert.ok(!activeTexts.includes('EAT COW!'), 'Oldest bubble must be evicted on 4th distinct speaker');
  assert.ok(activeTexts.includes('BARK 4'));
  pool.update(2.0);
  assert.equal(pool.speechBubbles.filter((b) => b.active).length, 0, 'Bubbles must expire after maxLife');

  // 2. All 12 new SimEventTypes in ParticlePool & SoundEngine
  pool.clear();
  const audio = new SoundEngine();
  const wave1Events = [
    'fire_ignite',
    'fire_spread',
    'steel_conduct',
    'volcano_erupt',
    'neighbor_glass_crash',
    'room_hop',
    'neighbor_brace',
    'hype_ready',
    'last_stand',
    'trick_shot',
    'speech_bark',
    'supply_drop',
  ] as const;

  for (const type of wave1Events) {
    const evt = {
      type,
      x: 2200,
      y: 1000,
      fromX: 2050,
      fromY: 980,
      vx: 14,
      vy: -2,
      intensity: 1.2,
      team: 'left' as const,
      neighborId: 'left_0',
      text: type === 'speech_bark' ? 'BOOM!' : type.toUpperCase(),
    };
    pool.emitFromEvent(evt);
    audio.playEvent(evt);
  }
  assert.ok(pool.particles.some((p) => p.active));
  assert.ok(pool.bolts.some((b) => b.active), 'steel_conduct must emit an electric arc bolt');
  assert.ok(pool.callouts.some((c) => c.active && c.priority === 2 && c.scale >= 1.3), 'High-tier events must emit priority 2 callouts');
  audio.dispose();

  // 3. Launch-wind-faithful LastShotGhostTrajectory
  const prevShot = {
    origin: { x: LEFT_HOUSE_X + 120, y: GROUND_Y - 160 },
    pull: { x: -160, y: 110 },
    weapon: 'cow' as const,
    wind: 7.5,
  };
  const ghostWithSavedWind = computeLastShotGhostTrajectory(prevShot, -8.0, 1);
  const ghostWithoutSavedWind = computeLastShotGhostTrajectory(
    { origin: prevShot.origin, pull: prevShot.pull, weapon: prevShot.weapon },
    -8.0,
    1
  );
  assert.equal(ghostWithSavedWind.valid, true);
  assert.equal(ghostWithSavedWind.launchWind, 7.5);
  assert.ok(ghostWithSavedWind.powerPct > 80);
  assert.ok(
    ghostWithSavedWind.points[35].x > ghostWithoutSavedWind.points[35].x + 25,
    'Saved positive launch wind must keep ghost arc east of negative current turn wind'
  );

  // 4. First-hit collision-aware sightline helper (steel, shield, portal, explosive prop)
  const origin = { x: LEFT_HOUSE_X + 140, y: GROUND_Y - 180 };
  const pull = { x: -190, y: 35 };
  const { velocity } = computeSlingshotVelocity(pull, 'sniper');

  const steelHit = computeAimFirstHit(origin, velocity, 0, 'sniper', 1, 'left', {
    blocks: [
      {
        id: 'steel_wall',
        team: 'right',
        material: 'steel',
        x: origin.x + 320,
        y: origin.y - 45,
        w: 40,
        h: 180,
        angle: 0,
        hp: 900,
        maxHp: 900,
      },
    ],
    neighbors: [],
  });
  assert.equal(steelHit.hit?.kind, 'steel');
  assert.ok(steelHit.truncatedPoints.length < steelHit.points.length, 'Sightline must stop at steel wall');

  const shieldHit = computeAimFirstHit(origin, velocity, 0, 'sniper', 1, 'left', {
    blocks: [],
    neighbors: [],
    trampolineShields: [
      {
        id: 'sh_right',
        team: 'right',
        x: origin.x + 360,
        y: origin.y - 50,
        baseY: origin.y - 50,
        amplitude: 160,
        width: 24,
        height: 156,
        turnsLeft: 2,
        phase: 0,
        flashTimer: 0,
      },
    ],
  });
  assert.equal(shieldHit.hit?.kind, 'shield');

  const portalHit = computeAimFirstHit(origin, velocity, 0, 'sniper', 1, 'left', {
    blocks: [],
    neighbors: [],
    arenaGadgets: [
      { id: 'p_a', kind: 'portal', x: origin.x + 340, y: origin.y - 52, radius: 42, pairId: 'p_b', color: '#f97316' },
      { id: 'p_b', kind: 'portal', x: 2600, y: 800, radius: 42, pairId: 'p_a', color: '#06b6d4' },
    ],
  });
  assert.equal(portalHit.hit?.kind, 'portal');
  assert.ok((portalHit.hit?.portalExitPoints?.length ?? 0) >= 10, 'Portal hit must compute predicted exit points');

  const tntHit = computeAimFirstHit(origin, velocity, 0, 'sniper', 1, 'left', {
    blocks: [
      {
        id: 'tnt_1',
        team: 'right',
        material: 'prop',
        propKind: 'tnt',
        x: origin.x + 340,
        y: origin.y - 50,
        w: 36,
        h: 44,
        angle: 0,
        hp: 30,
        maxHp: 30,
      },
    ],
    neighbors: [],
  });
  assert.equal(tntHit.hit?.kind, 'explosive_prop');
  assert.equal(tntHit.nearbyExplosiveProps.length, 1);

  // 5. GameRenderer hover API for pick-mode canvas selection
  const renderer = new GameRenderer();
  assert.equal(renderer.getHoveredNeighbor(), null);
  renderer.setHoveredNeighbor('left_2');
  assert.equal(renderer.getHoveredNeighbor(), 'left_2');
  renderer.resetCameraImmediate(makeMockSnapshot());
  assert.equal(renderer.getHoveredNeighbor(), null);
});

test('Perf: Canvas2D draw-call budget, offscreen wallpaper cache, sightline memoization, and WebAudio zero-leak bus pool', () => {
  // 1. Counting Canvas2D proxy verifying drastic reduction in clips, gradients, and total draw calls on Epic 244-block maps
  const makeMockCtx = () => {
    const counts: Record<string, number> = {};
    const inc = (k: string) => {
      counts[k] = (counts[k] ?? 0) + 1;
    };
    const fakeGrad = { addColorStop: () => {} };
    const noop = (k: string) => () => inc(k);
    const ctx = {
      save: noop('save'),
      restore: noop('restore'),
      translate: noop('translate'),
      rotate: noop('rotate'),
      scale: noop('scale'),
      beginPath: noop('beginPath'),
      closePath: noop('closePath'),
      moveTo: noop('moveTo'),
      lineTo: noop('lineTo'),
      quadraticCurveTo: noop('qCurve'),
      bezierCurveTo: noop('bCurve'),
      arc: noop('arc'),
      ellipse: noop('ellipse'),
      rect: noop('rect'),
      roundRect: noop('roundRect'),
      fill: noop('fill'),
      stroke: noop('stroke'),
      fillRect: noop('fillRect'),
      strokeRect: noop('strokeRect'),
      clearRect: noop('clearRect'),
      drawImage: noop('drawImage'),
      clip: noop('clip'),
      setLineDash: noop('setLineDash'),
      fillText: noop('fillText'),
      strokeText: noop('strokeText'),
      createLinearGradient: () => {
        inc('linGrad');
        return fakeGrad;
      },
      createRadialGradient: () => {
        inc('radGrad');
        return fakeGrad;
      },
      measureText: (t: string) => {
        inc('measureText');
        return { width: (t?.length ?? 0) * 7 };
      },
      setTransform: noop('setTransform'),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    };
    const reset = () => {
      for (const k of Object.keys(counts)) delete counts[k];
    };
    return { ctx: ctx as unknown as CanvasRenderingContext2D, counts, reset };
  };

  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    worldMode: 'templates',
    leftMapOverride: 'mega_skyscraper',
    rightMapOverride: 'colossal_citadel',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  const snap = sim.getSnapshot(1);
  const origin = sim.getActiveShooterOrigin();
  const aimSnap: WorldSnapshot = {
    ...snap,
    aim: {
      team: 'left',
      shooterId: snap.hud.activeNeighborId,
      origin,
      pull: { x: -175, y: 105 },
      weapon: 'cow',
      active: true,
    },
  };

  const renderer = new GameRenderer();
  const pool = new ParticlePool();
  renderer.resetCameraImmediate(aimSnap);
  renderer.focusPreset('overview', aimSnap);
  renderer.updateCamera(0.016, 1920, 1080, aimSnap, false, 1.0, 0.016);
  const { ctx, counts, reset } = makeMockCtx();

  // Warmup sky/haze/span caches, then measure steady aiming frame
  renderer.render(ctx, 1920, 1080, aimSnap, pool, 1.0, false);
  reset();
  renderer.render(ctx, 1920, 1080, aimSnap, pool, 1.016, false);

  const totalCalls = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(counts.clip ?? 0, 0, `Expected 0 ctx.clip() calls on Epic render, got ${counts.clip ?? 0}`);
  assert.ok((counts.linGrad ?? 0) <= 2, `Expected <= 2 createLinearGradient calls/frame, got ${counts.linGrad ?? 0}`);
  assert.ok((counts.radGrad ?? 0) <= 3, `Expected <= 3 createRadialGradient calls/frame, got ${counts.radGrad ?? 0}`);
  assert.ok(totalCalls < 12000, `Expected batched direct Epic frame < 12,000 calls (was 27,248), got ${totalCalls}`);

  // 1b. Browser Offscreen Wallpaper Bitmap Cache: verifies 2 house blits via drawImage + huge further call reduction
  const prevDocument = (globalThis as { document?: unknown }).document;
  let offscreenCanvasesCreated = 0;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        offscreenCanvasesCreated += 1;
        const off = makeMockCtx();
        return {
          width: 0,
          height: 0,
          getContext: () => off.ctx,
        };
      }
      return {};
    },
  };
  try {
    const browserRenderer = new GameRenderer();
    browserRenderer.resetCameraImmediate(aimSnap);
    browserRenderer.focusPreset('overview', aimSnap);
    browserRenderer.updateCamera(0.016, 1920, 1080, aimSnap, false, 1.0, 0.016);
    const bCtx = makeMockCtx();
    // Frame 1 bakes left & right offscreen house bitmaps
    browserRenderer.render(bCtx.ctx, 1920, 1080, aimSnap, pool, 1.0, false);
    assert.ok(offscreenCanvasesCreated >= 2, `Expected >= 2 offscreen wallpaper canvases baked, got ${offscreenCanvasesCreated}`);
    const bakedCountAfterFrame1 = offscreenCanvasesCreated;
    // Frame 2 reuses cached offscreen bitmaps with 0 rebakes and >= 2 drawImage blits
    bCtx.reset();
    browserRenderer.render(bCtx.ctx, 1920, 1080, aimSnap, pool, 1.016, false);
    const cachedTotalCalls = Object.values(bCtx.counts).reduce((a, b) => a + b, 0);
    assert.equal(offscreenCanvasesCreated, bakedCountAfterFrame1, 'Steady frame must not rebake offscreen wallpaper canvases');
    assert.ok((bCtx.counts.drawImage ?? 0) >= 2, `Expected >= 2 offscreen wallpaper drawImage blits, got ${bCtx.counts.drawImage ?? 0}`);
    assert.equal(bCtx.counts.clip ?? 0, 0, `Expected 0 ctx.clip() on offscreen-cached Epic frame`);
    assert.ok(
      (bCtx.counts.linGrad ?? 0) <= 2,
      `Expected <= 2 createLinearGradient on steady offscreen-cached Epic frame (was 113), got ${bCtx.counts.linGrad ?? 0}`,
    );
    assert.ok(
      (bCtx.counts.radGrad ?? 0) <= 3,
      `Expected <= 3 createRadialGradient on steady offscreen-cached Epic frame (was 9), got ${bCtx.counts.radGrad ?? 0}`,
    );
    assert.ok(
      cachedTotalCalls < 7800,
      `Expected offscreen-cached Epic frame < 7,800 calls (was 27,248), got ${cachedTotalCalls}`,
    );
    assert.ok(
      cachedTotalCalls < totalCalls,
      `Expected offscreen-cached Epic frame (${cachedTotalCalls}) to use fewer calls than direct fallback (${totalCalls})`,
    );
  } finally {
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDocument;
    }
  }

  // 2. Sightline memoization: identical inputs reuse cached object; changing pull/structureVersion recomputes
  const { velocity } = computeSlingshotVelocity(aimSnap.aim!.pull, 'cow');
  const m1 = computeAimFirstHitCached(origin, velocity, 2.5, 'cow', 1, 'left', aimSnap);
  const m2 = computeAimFirstHitCached(origin, velocity, 2.5, 'cow', 1, 'left', aimSnap);
  assert.strictEqual(m1, m2, 'Stationary aiming must reuse memoized sightline result');
  const m3 = computeAimFirstHitCached(origin, velocity, 2.5, 'cow', 1, 'left', {
    ...aimSnap,
    structureVersion: (aimSnap.structureVersion ?? 1) + 1,
  });
  assert.notStrictEqual(m1, m3, 'Structure version change must invalidate sightline memo');
  // Enemy Room-Hop displacement must invalidate sightline memo even without structureVersion change
  const m4 = computeAimFirstHitCached(origin, velocity, 2.5, 'cow', 1, 'left', {
    ...aimSnap,
    neighbors: aimSnap.neighbors.map((n) => (n.team === 'right' ? { ...n, x: n.x + 120, y: n.y - 80 } : n)),
  });
  assert.notStrictEqual(m1, m4, 'Enemy neighbor movement (e.g. Room-Hop) must invalidate sightline memo');
  // Warp portal coordinate change must invalidate sightline memo
  const m5 = computeAimFirstHitCached(origin, velocity, 2.5, 'cow', 1, 'left', {
    ...aimSnap,
    arenaGadgets: [
      {
        id: 'portal_a',
        kind: 'portal',
        x: 1850,
        y: 820,
        radius: 42,
        color: '#a855f7',
        pairId: 'portal_b',
      },
      {
        id: 'portal_b',
        kind: 'portal',
        x: 2450,
        y: 620,
        radius: 42,
        color: '#22d3ee',
        pairId: 'portal_a',
      },
    ],
  });
  assert.notStrictEqual(m1, m5, 'Portal placement/coordinate change must invalidate sightline memo');
  sim.destroy();

  // 3. WebAudio zero-leak bus pool & shared WaveShaperNode verification
  let pannersCreated = 0;
  let shapersCreated = 0;
  const makeParam = () => ({
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: () => {},
  });
  const makeNode = () => ({
    connect: () => {},
    disconnect: () => {},
    gain: makeParam(),
    pan: makeParam(),
    frequency: makeParam(),
    Q: makeParam(),
    threshold: makeParam(),
    knee: makeParam(),
    ratio: makeParam(),
    attack: makeParam(),
    release: makeParam(),
    start: () => {},
    stop: () => {},
    onended: null as null | (() => void),
    type: 'sine',
    curve: null,
    oversample: 'none',
    buffer: null,
    loop: false,
  });

  class MockAudioContext {
    public state = 'running';
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = makeNode();
    public resume() {
      return Promise.resolve();
    }
    public close() {
      return Promise.resolve();
    }
    public createDynamicsCompressor() {
      return makeNode();
    }
    public createGain() {
      return makeNode();
    }
    public createConvolver() {
      return makeNode();
    }
    public createBiquadFilter() {
      return makeNode();
    }
    public createStereoPanner() {
      pannersCreated += 1;
      return makeNode();
    }
    public createWaveShaper() {
      shapersCreated += 1;
      return makeNode();
    }
    public createOscillator() {
      return makeNode();
    }
    public createBufferSource() {
      return makeNode();
    }
    public createBuffer(_ch: number, len: number) {
      return {
        duration: len / this.sampleRate,
        getChannelData: () => new Float32Array(len),
      };
    }
  }

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { AudioContext: MockAudioContext };
  try {
    const audio = new SoundEngine();
    audio.unlock();
    assert.equal(pannersCreated, 9, 'initAudioGraph must pre-build fixed 9-slot stereo panner pool');
    assert.equal(shapersCreated, 1, 'initAudioGraph must pre-build 1 shared WaveShaperNode');

    for (let i = 0; i < 30; i++) {
      audio.playEvent({ type: 'explosion', x: 400 + i * 110, y: 1000, radius: 160, intensity: 1.1 });
      audio.playEvent({ type: 'wood_break', x: 600 + i * 90, y: 1100 });
      audio.playEvent({ type: 'steel_conduct', x: 2200, y: 1000 });
      audio.playUiClick();
      audio.playStretch(0.5, 1000);
    }
    assert.equal(pannersCreated, 9, 'Playing 150 sounds must allocate 0 additional StereoPannerNodes');
    assert.equal(shapersCreated, 1, 'Playing 30 explosions must allocate 0 additional WaveShaperNodes');
    audio.dispose();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
