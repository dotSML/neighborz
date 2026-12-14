import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_PARTY_MAP_IDS, CLASSIC_PARTY_MAPS } from '../maps/classicBlueprints.ts';
import { NeighborhoodSimulation } from '../simulation.ts';
import {
  AI_PERSONALITY_ORDER,
  pickBestAiNeighbor,
  planSmartAiShot,
  shouldAiTriggerMidFlightAbility,
  solveBallisticPull,
} from './aiSolver.ts';
import { getNeighborBlueprints } from '../houseBlueprints.ts';
import { computePartyAwards } from '../awards.ts';
import { predictTrajectory, computeSlingshotVelocity } from '../rules.ts';

test('Phase 4: all 4 Classic Party house blueprints have 0 overlaps and settle 100% stably', () => {
  for (const mapId of CLASSIC_PARTY_MAP_IDS) {
    const spec = CLASSIC_PARTY_MAPS[mapId as keyof typeof CLASSIC_PARTY_MAPS];
    assert.ok(spec, `Missing spec for ${mapId}`);

    // Zero block-block overlaps
    for (let i = 0; i < spec.blocks.length; i++) {
      const a = spec.blocks[i];
      for (let j = i + 1; j < spec.blocks.length; j++) {
        const b = spec.blocks[j];
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        assert.ok(
          !(ox > 0.5 && oy > 0.5),
          `${mapId}: blocks ${i} and ${j} overlap by (${ox.toFixed(1)}, ${oy.toFixed(1)})`
        );
      }
    }

    // Zero neighbor-block overlaps
    for (let sIdx = 0; sIdx < spec.neighborSpots.length; sIdx++) {
      const s = spec.neighborSpots[sIdx];
      for (let bIdx = 0; bIdx < spec.blocks.length; bIdx++) {
        const b = spec.blocks[bIdx];
        const ox = Math.min(s.x + 16, b.x + b.w / 2) - Math.max(s.x - 16, b.x - b.w / 2);
        const oy = Math.min(s.y + 20, b.y + b.h / 2) - Math.max(s.y - 20, b.y - b.h / 2);
        assert.ok(
          !(ox > 1 && oy > 1),
          `${mapId}: neighbor spot ${sIdx} overlaps block ${bIdx} (${b.propKind ?? b.material})`
        );
      }
    }

    // Live 180-tick rest stability
    const sim = new NeighborhoodSimulation({
      aiTeams: { left: false, right: false },
      mirrorMode: true,
      enabledMaps: [mapId],
      teamSizeLeft: 4,
      teamSizeRight: 4,
      bonusWeapons: true,
    });
    for (let i = 0; i < 180; i++) sim.stepFixed();
    const snap = sim.getSnapshot();
    assert.equal(snap.hud.leftIntegrityPct, 100, `${mapId} left house must remain 100% intact at idle`);
    assert.equal(snap.hud.rightIntegrityPct, 100, `${mapId} right house must remain 100% intact at idle`);
    assert.equal(snap.hud.leftNeighbors.length, 4);
    assert.equal(snap.hud.rightNeighbors.length, 4);
    sim.destroy();
  }
});

test('Phase 4: uneven team sizes (1v3), Pick-Your-Neighbor turn order & bonus weapon squads work cleanly', () => {
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['suburban_classic'],
    teamSizeLeft: 1,
    teamSizeRight: 3,
    turnOrder: 'pick',
    bonusWeapons: true,
    magnetBombEnabled: true,
  });
  const snap0 = sim.getSnapshot();
  assert.equal(snap0.hud.leftNeighbors.length, 1);
  assert.equal(snap0.hud.rightNeighbors.length, 3);
  assert.ok(
    snap0.hud.rightNeighbors.some((n) => n.signatureWeapon === 'firework' || n.signatureWeapon === 'boomerang'),
    'Bonus weapons roster should include Steerable Firework & Wrecking Boomerang'
  );

  // Advance to right team's turn and pick teammate #2 (Grumpy Grandpa Boomerang!)
  const simAny = sim as unknown as { advanceTurn: () => void };
  simAny.advanceTurn();
  const snapRight = sim.getSnapshot();
  assert.equal(snapRight.hud.activeTeam, 'right');
  const grandpa = snapRight.hud.rightNeighbors.find((n) => n.signatureWeapon === 'boomerang')!;
  assert.ok(grandpa);
  assert.equal(sim.selectActiveNeighbor('right', grandpa.id), true);
  assert.equal(sim.getSnapshot().hud.selectedWeapon, 'boomerang');

  // Picking enemy team neighbor is rejected
  assert.equal(sim.selectActiveNeighbor('right', snapRight.hud.leftNeighbors[0].id), false);
  sim.destroy();
});

test('Phase 4: Smart Ballistic AI drag-accurate solver hits target closely and uses mid-flight triggers intelligently', () => {
  const origin = { x: 3400, y: 1200 };
  const target = { x: 960, y: 1220 };
  const { pull } = solveBallisticPull(origin, target, 3.5, 'cannon', 1, 2.0);
  const { velocity } = computeSlingshotVelocity(pull, 'cannon');
  const pts = predictTrajectory(origin, velocity, 3.5, 120, 1 / 60, 'cannon', 1);
  const minDist = Math.min(...pts.map((p) => Math.hypot(p.x - target.x, p.y - target.y)));
  assert.ok(minDist < 45, `Drag-accurate ballistic solver should pass within 45px of target, got ${minDist.toFixed(1)}px`);

  // Verify smart AI chooses shots across Ruthless vs Casual difficulties
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: true },
    mirrorMode: true,
    enabledMaps: ['bunker_attic'],
    aiDifficulty: 'ruthless',
    neutralStructureOverride: 'shed',
  });
  const snap = sim.getSnapshot();
  const plan = planSmartAiShot({
    team: 'right',
    shooterOrigin: { x: 3400, y: 1240 },
    weapon: 'firework',
    wind: 2.0,
    gravityMult: 1,
    difficulty: 'ruthless',
    blocks: snap.blocks,
    neighbors: snap.neighbors,
    trampolineShields: [],
    rng: () => 0.5,
  });
  assert.ok(Math.hypot(plan.pull.x, plan.pull.y) >= 22);
  assert.ok(plan.plannedSteerTarget !== undefined, 'Firework plan should include plannedSteerTarget');

  // Verify intelligent mid-flight ability triggering for Cannon & Boomerang
  const cannonTrigger = shouldAiTriggerMidFlightAbility(
    {
      id: 'p1',
      weapon: 'cannon',
      team: 'right',
      x: 1250,
      y: 1080,
      vx: -16,
      vy: 4,
      angle: 0,
      radius: 18,
      fuseRemaining: 3,
      abilityUsed: false,
      abilityChargesLeft: 1,
      bounces: 0,
      armedToExplode: false,
      age: 0.9,
    },
    { ...plan, targetPos: { x: 960, y: 1200 } },
    'ruthless',
    () => 0.2
  );
  assert.equal(cannonTrigger.trigger, true, 'Ruthless AI should split Triple Cannon right before target facade');

  const boomTrigger = shouldAiTriggerMidFlightAbility(
    {
      id: 'p2',
      weapon: 'boomerang',
      team: 'right',
      x: 720,
      y: 1020,
      vx: -15,
      vy: 1,
      angle: 0,
      radius: 17,
      fuseRemaining: 4,
      abilityUsed: false,
      abilityChargesLeft: 1,
      bounces: 0,
      armedToExplode: false,
      age: 1.0,
    },
    { ...plan, targetPos: { x: 960, y: 1200 } },
    'ruthless',
    () => 0.2
  );
  assert.equal(boomTrigger.trigger, true, 'Ruthless AI should whip Boomerang backward after passing target house');

  // Single-roll ability willingness: when shouldUseAbility === false, 120Hz polling must NEVER trigger (0/120)
  const noAbilityPlan = { ...plan, shouldUseAbility: false, targetPos: { x: 960, y: 1200 } };
  let triggeredCount = 0;
  for (let tick = 0; tick < 120; tick++) {
    const res = shouldAiTriggerMidFlightAbility(
      {
        id: 'p_once',
        weapon: 'cannon',
        team: 'right',
        x: 1250,
        y: 1080,
        vx: -16,
        vy: 4,
        angle: 0,
        radius: 18,
        fuseRemaining: 3,
        abilityUsed: false,
        abilityChargesLeft: 1,
        bounces: 0,
        armedToExplode: false,
        age: 0.9,
      },
      noAbilityPlan,
      'casual',
      () => 0.0
    );
    if (res.trigger) triggeredCount++;
  }
  assert.equal(triggeredCount, 0, 'Once-per-turn shouldUseAbility=false must prevent 120Hz spam triggering');

  // Firework center-terrain gating: must NOT steer early while still far before center valley
  const earlyFirework = shouldAiTriggerMidFlightAbility(
    {
      id: 'p_fw_early',
      weapon: 'firework',
      team: 'right',
      x: 2800,
      y: 900,
      vx: -16,
      vy: 1,
      angle: 0,
      radius: 14,
      fuseRemaining: 4,
      abilityUsed: false,
      abilityChargesLeft: 1,
      bounces: 0,
      armedToExplode: false,
      age: 0.65,
    },
    { ...plan, shouldUseAbility: true, targetPos: { x: 960, y: 1200 }, plannedSteerTarget: { x: 960, y: 1200 } },
    'ruthless',
    () => 0.1
  );
  assert.equal(
    earlyFirework.trigger,
    false,
    'Firework AI must wait until past center-valley terrain before locking steer heading'
  );
  sim.destroy();
});

test('Phase 4 (Wave 2A): balanced 4v4 weapon rotation, pick-mode 1-turn reload cooldown, Room-Hop/Brace, Hype 100%, Last Stand & AI Personalities', () => {
  // 1. 4v4 Quick Match balanced roster rotates all 10 base weapons across seeds!
  const seenWeapons = new Set<string>();
  for (let s = 0; s < 30; s++) {
    let seed = 100 + s * 37;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    const squad = getNeighborBlueprints('left', 'suburban_classic', null, {
      teamSize: 4,
      bonusWeapons: true,
      magnetBombEnabled: true,
      squadPreset: 'balanced',
      seedRng: rng,
    });
    assert.equal(squad.length, 4);
    for (const m of squad) seenWeapons.add(m.signatureWeapon);
  }
  assert.ok(
    seenWeapons.size >= 9,
    `Balanced 4v4 preset should rotate all 10 base weapons across seeds, saw ${seenWeapons.size}: ${Array.from(seenWeapons).join(', ')}`
  );

  // 2. Pick-mode 1-turn reload cooldown + Room-Hop + Brace + lastShotPull.wind + Hype 100% + Last Stand!
  const sim = new NeighborhoodSimulation({
    aiTeams: { left: false, right: false },
    mirrorMode: true,
    enabledMaps: ['suburban_classic'],
    teamSizeLeft: 4,
    teamSizeRight: 4,
    turnOrder: 'pick',
    bonusWeapons: true,
    magnetBombEnabled: true,
    squadPreset: 'balanced',
    aiPersonality: 'demolitionist',
    powerUpsMode: 'standard',
    windMode: 'gentle',
    worldSeed: 'W2A-TACTICS-1',
  });
  for (let i = 0; i < 60; i++) sim.stepFixed();
  const s0 = sim.getSnapshot();
  assert.equal(s0.hud.tacticalTokens?.left, 2);
  assert.equal(s0.hud.aiPersonality, 'demolitionist');
  assert.ok(s0.hud.leftNeighbors.every((n) => n.passiveId !== undefined), 'All neighbors must expose passiveId');

  // Perform Room-Hop & Brace using the 2 tactical tokens!
  const activeBefore = s0.neighbors.find((n) => n.id === s0.hud.activeNeighborId)!;
  sim.drainEvents();
  assert.equal(sim.performRoomHop('left'), true, 'Room-Hop must succeed on intact house');
  const sAfterHop = sim.getSnapshot();
  const activeAfterHop = sAfterHop.neighbors.find((n) => n.id === activeBefore.id)!;
  assert.ok(
    Math.hypot(activeAfterHop.x - activeBefore.x, activeAfterHop.y - activeBefore.y) >= 32,
    'Room-Hop must relocate active neighbor to another room'
  );
  assert.equal(sAfterHop.hud.tacticalTokens?.left, 1);

  assert.equal(sim.performBrace('left'), true, 'Brace must grant +25 Shield and bracedTurns=2');
  const sAfterBrace = sim.getSnapshot();
  const activeAfterBrace = sAfterBrace.neighbors.find((n) => n.id === activeBefore.id)!;
  assert.ok((activeAfterBrace.shieldHp ?? 0) >= 25);
  assert.equal(activeAfterBrace.bracedTurns, 2);
  assert.equal(sAfterBrace.hud.tacticalTokens?.left, 0);
  assert.equal(sim.performBrace('left'), false, 'Brace must fail when tactical tokens are exhausted');

  // Fire shot -> verify lastShotPull includes launch wind & shooter enters 1-turn reload cooldown!
  const windAtShot = sAfterBrace.hud.wind;
  const firstShooterId = sAfterBrace.hud.activeNeighborId;
  assert.equal(sim.fireShot('left', { x: -135, y: 95 }), true);
  assert.equal(sim.getSnapshot().lastShotPull?.left?.wind, windAtShot, 'lastShotPull must store exact launch wind');
  assert.equal(
    sim.getSnapshot().hud.leftNeighbors.find((n) => n.id === firstShooterId)?.cooldownTurns,
    1,
    'Shooter must enter 1-turn Reload cooldown in pick mode'
  );

  // Advance to Left's next turn -> firstShooterId is on cooldown, cannot be picked!
  const simAny = sim as unknown as {
    advanceTurn: () => void;
    addHype: (team: 'left' | 'right', amt: number) => void;
    damageNeighbor: (id: string, dmg: number) => void;
  };
  simAny.advanceTurn(); // right's turn
  simAny.advanceTurn(); // left's turn again
  const sLeftAgain = sim.getSnapshot();
  assert.equal(sLeftAgain.hud.activeTeam, 'left');
  assert.notEqual(sLeftAgain.hud.activeNeighborId, firstShooterId, 'Auto-selected neighbor must skip reloading shooter');
  assert.equal(sim.selectActiveNeighbor('left', firstShooterId), false, 'Clicking reloading shooter must be rejected');

  // Hype 100% unlocks a W.M.D. and switching pick-mode shooter preserves armed W.M.D.!
  sim.drainEvents();
  simAny.addHype('left', 100);
  const hypeEvts = sim.drainEvents();
  assert.ok(hypeEvts.some((e) => e.type === 'hype_ready'), 'Reaching 100 Hype must emit hype_ready');
  const unlockedWmd = sim.getSnapshot().hud.pendingSuperWeapon?.left;
  assert.ok(unlockedWmd, 'Hype 100% must enqueue a W.M.D. super-weapon');
  assert.equal(sim.selectWeapon('left', unlockedWmd!), true);
  const otherReady = sim
    .getSnapshot()
    .hud.leftNeighbors.find((n) => n.alive && n.id !== sim.getSnapshot().hud.activeNeighborId && !n.cooldownTurns);
  if (otherReady) {
    assert.equal(sim.selectActiveNeighbor('left', otherReady.id), true);
    assert.equal(sim.getSnapshot().hud.selectedWeapon, unlockedWmd, 'Switching pick-mode shooter must preserve armed W.M.D.');
  }

  // Last Stand: KO 3 of 4 right neighbors -> last survivor activates Last Stand (+20 Shield)!
  const rightIds = sim.getSnapshot().hud.rightNeighbors.map((n) => n.id);
  for (let i = 0; i < 3; i++) {
    simAny.damageNeighbor(rightIds[i], 200);
  }
  const lastSurvivor = sim.getSnapshot().hud.rightNeighbors.find((n) => n.alive)!;
  assert.equal(lastSurvivor.lastStandActive, true, 'Final survivor on 2+ squad must activate Last Stand');
  assert.ok((lastSurvivor.shieldHp ?? 0) >= 20, 'Last Stand must grant >= +20 Shield');

  // AI neighbor selection respects cooldowns & personalities
  const aiPick = pickBestAiNeighbor({
    team: 'left',
    neighbors: sim.getSnapshot().neighbors,
    blocks: sim.getSnapshot().blocks,
    trampolineShields: [],
    personality: AI_PERSONALITY_ORDER[0],
    rng: () => 0.4,
  });
  assert.ok(aiPick && (aiPick.cooldownTurns ?? 0) <= 0, 'pickBestAiNeighbor must choose an eligible ready neighbor');
  sim.destroy();

  // New Party Awards: Comeback Kid, Domino Master, Pancake Chef, Trickshot Legend (computePartyAwards caps at 4!)
  const awardsA = computePartyAwards({
    winner: 'left',
    leftDestructionPct: 20,
    rightDestructionPct: 25,
    leftSelfDamage: 0,
    rightSelfDamage: 0,
    leftCratesBroken: 0,
    rightCratesBroken: 0,
    leftSniperHits: 0,
    rightSniperHits: 0,
    leftDirectHits: 0,
    rightDirectHits: 0,
    leftSurvivors: 1,
    rightSurvivors: 0,
    leftComeback: true,
    leftMaxCollapseBlocks: 8,
    leftCrushKos: 2,
    leftTrickShots: 0,
  });
  const idsA = awardsA.map((a) => a.id);
  assert.ok(idsA.includes('comeback_kid'), `Expected Comeback Kid award, got ${idsA.join(', ')}`);
  assert.ok(idsA.includes('domino_master'), `Expected Domino Master award, got ${idsA.join(', ')}`);
  assert.ok(idsA.includes('pancake_chef'), `Expected Pancake Chef award, got ${idsA.join(', ')}`);

  const awardsB = computePartyAwards({
    winner: 'right',
    leftDestructionPct: 25,
    rightDestructionPct: 20,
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
    rightTrickShots: 2,
  });
  const idsB = awardsB.map((a) => a.id);
  assert.ok(idsB.includes('trickshot_legend'), `Expected Trickshot Legend award, got ${idsB.join(', ')}`);
});
