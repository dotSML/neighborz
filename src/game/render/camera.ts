import { GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X, WORLD_HEIGHT, WORLD_WIDTH } from '../constants.ts';
import {
  CAMERA_MAX_ZOOM_MULT,
  CAMERA_MIN_ZOOM_MULT,
  CAMERA_ZOOM_STEP,
  type CameraFocusPreset,
  clampCameraPanTarget,
  clampCameraZoomMult,
  computeCameraFocusTarget,
  computeSlingshotVelocity,
  computeZoomAroundPoint,
} from '../rules.ts';
import type { SimEvent, TeamId, TurnPhase, Vec2, WorldSnapshot } from '../types.ts';

export type CameraPhase =
  | 'title'
  | 'shooter_focus'
  | 'launch_beat'
  | 'flight_follow'
  | 'impact_hold'
  | 'final_ko_cam'
  | 'user_override';

export type CameraOverrideMode = 'auto' | 'manual_inspect' | 'overview_peek';

export type ExtendedCameraFocusPreset = CameraFocusPreset | 'enemy';

export interface CameraTargetState {
  targetCx: number;
  targetCy: number;
  targetZoom: number;
  phase?: CameraPhase;
}

export interface CameraFocusHints {
  peekMap: boolean;
  impactHoldPos: Vec2 | null;
  impactHoldTimer: number;
  finalKoPos: Vec2 | null;
  finalKoTimer: number;
  // Optional extensions used by CameraDirector (all default safely for unit tests)
  autoFocusShooter?: boolean;
  velocityLeadScale?: number;
  smoothVelLead?: Vec2 | null;
  flightZoomBias?: number;
  launchHoldPos?: Vec2 | null;
  launchHoldTimer?: number;
}

export interface CameraStatusSnapshot {
  zoomMult: number;
  effectiveZoomMult: number;
  overrideMode: CameraOverrideMode;
  phase: CameraPhase;
  autoCamEnabled: boolean;
  reducedShake: boolean;
  isPeekingMap: boolean;
}

export interface CameraDirectorState {
  // Live damped camera pose
  cx: number;
  cy: number;
  zoom: number;
  targetCx: number;
  targetCy: number;
  targetZoom: number;
  phase: CameraPhase;
  viewportW: number;
  viewportH: number;

  // Derived frame metrics
  baseZoom: number;
  overviewCy: number;
  maxHouseH: number;
  leftHouseH: number;
  rightHouseH: number;

  // Director mode & user overrides
  autoCamEnabled: boolean;
  reducedShake: boolean;
  overrideMode: CameraOverrideMode;
  peekMapHeld: boolean;
  userZoomMult: number;
  userTargetCx: number;
  userTargetCy: number;
  flightZoomBias: number;
  isPanning: boolean;

  // Event-driven cinematic timers & interest points
  launchHoldPos: Vec2 | null;
  launchHoldTimer: number;
  impactHoldPos: Vec2 | null;
  impactHoldTimer: number;
  impactChainElapsed: number;
  finalKoPos: Vec2 | null;
  finalKoTimer: number;
  warpBoostTimer: number;
  smoothVelLeadX: number;
  smoothVelLeadY: number;

  // Turn transition tracking
  lastTurnNumber: number;
  lastActiveNeighborId: string | null;
  lastSimPhase: TurnPhase | null;
  needsTurnOneGlide: boolean;

  // Upgraded trauma shake + subtle roll + directional kick (stepped with fxDt)
  trauma: number;
  shakeSeed: number;
  shakeX: number;
  shakeY: number;
  shakeAngle: number;
  kickX: number;
  kickY: number;
}

/**
 * Computes responsive base-fit zoom across 16:9 TV/desktop AND narrow/portrait phones
 * WITHOUT hard-clamping narrow screens at 0.16 (which previously clipped both houses off-screen!).
 */
export function computeResponsiveFitZoom(
  viewportW: number,
  viewportH: number,
  maxHouseH = 980
): number {
  const safeW = Math.max(160, viewportW);
  const safeH = Math.max(160, viewportH);
  const zx = safeW / (WORLD_WIDTH * 1.045);
  const padH = maxHouseH > 1820 ? 740 : maxHouseH > 1520 ? 680 : maxHouseH > 1250 ? 600 : 540;
  const requiredH = Math.max(WORLD_HEIGHT * 0.96, maxHouseH + padH);
  const zy = safeH / requiredH;
  return Math.max(0.082, Math.min(zx, zy));
}

function computeOverviewCy(viewportH: number, baseZoom: number, maxHouseH: number): number {
  const tallFrac =
    maxHouseH > 1820
      ? 0.456
      : maxHouseH > 1520
        ? 0.448
        : maxHouseH > 1360
          ? 0.42
          : maxHouseH > 1160
            ? 0.39
            : 0.34;
  const baseCy = GROUND_Y - (viewportH / Math.max(0.05, baseZoom)) * tallFrac;
  return Math.max(-360, Math.min(GROUND_Y - 380, baseCy));
}

function findActiveShooterAnchor(snap: WorldSnapshot): { x: number; y: number; team: TeamId } {
  const exact = snap.neighbors.find((n) => n.id === snap.hud.activeNeighborId && n.alive);
  if (exact) return { x: exact.x, y: exact.y, team: exact.team };

  const teamFallback = snap.neighbors.find((n) => n.team === snap.hud.activeTeam && n.alive);
  if (teamFallback) return { x: teamFallback.x, y: teamFallback.y, team: teamFallback.team };

  const team = snap.hud.activeTeam;
  return {
    x: team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X,
    y: GROUND_Y - 220,
    team,
  };
}

/**
 * Computes cinematic camera targets for every phase of gameplay:
 * 1. Title Screen: smooth panoramic sway across both houses & center landscape.
 * 2. Final Match-Winning Elimination: dramatic close-up slow-mo zoom on the final KO.
 * 3. Peek Map Toggle: full-valley overview showing both houses & center structure.
 * 4. Launch Beat: brief 0.12s recoil hold on shooter right after firing.
 * 5. Projectiles in Flight: multi-projectile AABB + dynamic spread zoom + Concrete Donkey column tracking + optional velocity lead.
 * 6. Impact / Collapse Hold: lingers smoothly on explosion/collapse/rolling boulders during settling.
 * 7. Active Shooter Focus (BOTH `aiming` AND `ai_thinking`, desktop & mobile):
 *    anchors on live shooter with rule-of-thirds forward look-ahead and smooth aim-pull zoom breathing!
 */
export function computeCinematicCameraTarget(
  viewportW: number,
  viewportH: number,
  snap: WorldSnapshot,
  maxHouseH: number,
  isTitleMode: boolean,
  nowSec: number,
  hints: CameraFocusHints
): CameraTargetState {
  const baseZoom = computeResponsiveFitZoom(viewportW, viewportH, maxHouseH);
  const tallFrac =
    maxHouseH > 1820
      ? 0.456
      : maxHouseH > 1520
        ? 0.448
        : maxHouseH > 1360
          ? 0.42
          : maxHouseH > 1160
            ? 0.39
            : 0.34;
  const overviewCy = computeOverviewCy(viewportH, baseZoom, maxHouseH);
  const isNarrowScreen = viewportW < 760;

  if (isTitleMode) {
    const titleZoom = isNarrowScreen
      ? Math.max(baseZoom, viewportW / 2400)
      : baseZoom * (maxHouseH > 1160 ? 1.01 : 1.03);
    return {
      targetZoom: titleZoom,
      targetCx: WORLD_WIDTH / 2 + Math.sin(nowSec * 0.25) * (isNarrowScreen ? 320 : 75),
      targetCy: GROUND_Y - (viewportH / Math.max(0.05, titleZoom)) * tallFrac,
      phase: 'title',
    };
  }

  // 2. Dramatic final match-winning KO zoom!
  if (hints.finalKoPos && hints.finalKoTimer > 0) {
    const koZoom = Math.min(1.08, Math.max(baseZoom * 2.1, 0.68));
    return {
      targetZoom: koZoom,
      targetCx: Math.max(320, Math.min(WORLD_WIDTH - 320, hints.finalKoPos.x)),
      targetCy: Math.max(-520, Math.min(GROUND_Y - 160, hints.finalKoPos.y - 20)),
      phase: 'final_ko_cam',
    };
  }

  // 3. Explicit "Peek Full Map" overview mode
  if (hints.peekMap) {
    return {
      targetZoom: baseZoom,
      targetCx: WORLD_WIDTH / 2,
      targetCy: overviewCy,
      phase: 'user_override',
    };
  }

  // 4. Brief launch recoil beat (0.12s hold on shooter so recoil + muzzle blast read cleanly)
  if (hints.launchHoldPos && (hints.launchHoldTimer ?? 0) > 0) {
    const beatZoom = isNarrowScreen
      ? Math.min(0.46, Math.max(0.28, viewportW / 1380))
      : Math.min(0.68, Math.max(baseZoom * 1.55, 0.44));
    const clampedBeat = clampCameraPanTarget(
      hints.launchHoldPos.x,
      hints.launchHoldPos.y,
      beatZoom,
      viewportW,
      viewportH,
      maxHouseH
    );
    return {
      targetZoom: beatZoom,
      targetCx: clampedBeat.x,
      targetCy: clampedBeat.y,
      phase: 'launch_beat',
    };
  }

  // 5. Multi-projectile AABB + dynamic spread zoom + optional velocity lead during flight
  if (snap.projectiles.length > 0) {
    const zoomBias = Math.max(0.75, Math.min(1.6, hints.flightZoomBias ?? 1));
    const donkey = snap.projectiles.find((p) => p.weapon === 'donkey' && p.variant === 'donkey');

    if (donkey) {
      const donkeyZoom = isNarrowScreen
        ? Math.min(0.44, Math.max(baseZoom * 1.7, 0.25))
        : Math.min(0.62, Math.max(baseZoom * 1.32, 0.44)) * zoomBias;
      const safeZoom = Math.max(baseZoom, Math.min(0.82, donkeyZoom));
      const clamped = clampCameraPanTarget(
        donkey.x,
        Math.min(GROUND_Y - 260, donkey.y + 140),
        safeZoom,
        viewportW,
        viewportH,
        maxHouseH
      );
      return {
        targetZoom: safeZoom,
        targetCx: clamped.x,
        targetCy: clamped.y,
        phase: 'flight_follow',
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumVx = 0;
    let sumVy = 0;
    for (let i = 0; i < snap.projectiles.length; i++) {
      const pr = snap.projectiles[i];
      if (pr.x < minX) minX = pr.x;
      if (pr.x > maxX) maxX = pr.x;
      if (pr.y < minY) minY = pr.y;
      if (pr.y > maxY) maxY = pr.y;
      sumVx += pr.vx;
      sumVy += pr.vy;
    }

    const count = snap.projectiles.length;
    const avgVx = sumVx / count;
    const avgVy = sumVy / count;
    const leadScale = hints.velocityLeadScale ?? 0;
    const leadX =
      leadScale > 0
        ? (hints.smoothVelLead ? hints.smoothVelLead.x : Math.max(-240, Math.min(240, avgVx * 8))) * leadScale
        : 0;
    const leadY =
      leadScale > 0
        ? (hints.smoothVelLead ? hints.smoothVelLead.y : Math.max(-140, Math.min(140, avgVy * 5))) * leadScale
        : 0;

    const cx = (minX + maxX) * 0.5 + leadX;
    const cy = (minY + maxY) * 0.5 + leadY;
    const spreadX = maxX - minX;
    const spreadY = maxY - minY;

    const desiredFollowZoom =
      (isNarrowScreen
        ? Math.min(0.48, Math.max(baseZoom * 1.85, 0.28))
        : Math.min(0.76, Math.max(baseZoom * 1.45, 0.52))) * zoomBias;
    const spreadZoomX = spreadX > 260 ? viewportW / (spreadX + 950) : desiredFollowZoom;
    const spreadZoomY = spreadY > 220 ? viewportH / (spreadY + 620) : desiredFollowZoom;
    const followZoom = Math.max(baseZoom, Math.min(0.84, Math.min(desiredFollowZoom, spreadZoomX, spreadZoomY)));

    const clamped = clampCameraPanTarget(
      cx,
      Math.min(overviewCy, cy + 95),
      followZoom,
      viewportW,
      viewportH,
      maxHouseH
    );
    return {
      targetZoom: followZoom,
      targetCx: clamped.x,
      targetCy: clamped.y,
      phase: 'flight_follow',
    };
  }

  // 6. Hold camera smoothly on recent explosion / collapse / rolling boulder during settling
  if (hints.impactHoldPos && hints.impactHoldTimer > 0 && snap.hud.phase === 'settling') {
    const holdZoom = isNarrowScreen
      ? Math.max(baseZoom * 1.75, 0.3)
      : Math.min(0.72, Math.max(baseZoom * 1.38, 0.48));
    const clamped = clampCameraPanTarget(
      hints.impactHoldPos.x,
      Math.min(overviewCy, hints.impactHoldPos.y - 35),
      holdZoom,
      viewportW,
      viewportH,
      maxHouseH
    );
    return {
      targetZoom: holdZoom,
      targetCx: clamped.x,
      targetCy: clamped.y,
      phase: 'impact_hold',
    };
  }

  // 7. Active Shooter Focus (DEFAULT on EVERY turn — both `aiming` AND `ai_thinking`, desktop & mobile!)
  const autoFocus = hints.autoFocusShooter ?? true;
  if (autoFocus && (snap.hud.phase === 'aiming' || snap.hud.phase === 'ai_thinking')) {
    const shooter = findActiveShooterAnchor(snap);
    const dir = shooter.team === 'left' ? 1 : -1;

    const baseShooterZoom = isNarrowScreen
      ? Math.min(0.46, Math.max(0.28, viewportW / 1380))
      : Math.min(0.68, Math.max(baseZoom * 1.65, 0.46));

    // Smooth dynamic aim-pull breathing: widens FOV and shifts sightline toward valley as player/AI pulls back!
    let powerRatio = 0;
    let pullY = 0;
    if (snap.aim && snap.aim.active) {
      const calc = computeSlingshotVelocity(snap.aim.pull, snap.aim.weapon);
      powerRatio = calc.powerRatio;
      pullY = snap.aim.pull.y;
    }
    const breathe = Math.pow(Math.max(0, Math.min(1, powerRatio)), 1.4);
    const wideAimZoom = Math.max(baseZoom * 1.14, baseShooterZoom * 0.72);
    const aimZoom = baseShooterZoom + (wideAimZoom - baseShooterZoom) * breathe;

    const halfVisW = viewportW / (2 * Math.max(0.05, aimZoom));
    const idleForwardBias = Math.min(360, halfVisW * 0.36);
    const idleFocusX = shooter.x + dir * idleForwardBias;
    const valleyFocusX = idleFocusX + (WORLD_WIDTH * 0.5 - idleFocusX) * (breathe * 0.44);
    // Keep shooter safely inside viewport with at least 18% horizontal edge margin
    const maxOffsetFromShooter = halfVisW * 0.64;
    const clampedForwardDelta = Math.max(
      -maxOffsetFromShooter,
      Math.min(maxOffsetFromShooter, valleyFocusX - shooter.x)
    );
    const focusX = shooter.x + clampedForwardDelta;

    const baseFocusY = shooter.y < GROUND_Y - 680 ? shooter.y + 30 : shooter.y - 80;
    const aimLiftY = Math.max(0, Math.min(130, Math.max(0, pullY) * 0.45 * breathe));
    const focusY = baseFocusY - aimLiftY;

    const clamped = clampCameraPanTarget(focusX, focusY, aimZoom, viewportW, viewportH, maxHouseH);
    return {
      targetZoom: aimZoom,
      targetCx: clamped.x,
      targetCy: clamped.y,
      phase: 'shooter_focus',
    };
  }

  // 8. Clean full-valley overview fallback
  return {
    targetZoom: baseZoom,
    targetCx: WORLD_WIDTH / 2,
    targetCy: overviewCy,
    phase: 'user_override',
  };
}

export function createCameraDirectorState(): CameraDirectorState {
  return {
    cx: WORLD_WIDTH / 2,
    cy: WORLD_HEIGHT * 0.56,
    zoom: 0.42,
    targetCx: WORLD_WIDTH / 2,
    targetCy: WORLD_HEIGHT * 0.56,
    targetZoom: 0.42,
    phase: 'title',
    viewportW: 1280,
    viewportH: 720,

    baseZoom: 0.42,
    overviewCy: GROUND_Y - 380,
    maxHouseH: 980,
    leftHouseH: 960,
    rightHouseH: 960,

    autoCamEnabled: true,
    reducedShake: false,
    overrideMode: 'auto',
    peekMapHeld: false,
    userZoomMult: CAMERA_MIN_ZOOM_MULT,
    userTargetCx: WORLD_WIDTH / 2,
    userTargetCy: GROUND_Y - 380,
    flightZoomBias: 1.0,
    isPanning: false,

    launchHoldPos: null,
    launchHoldTimer: 0,
    impactHoldPos: null,
    impactHoldTimer: 0,
    impactChainElapsed: 0,
    finalKoPos: null,
    finalKoTimer: 0,
    warpBoostTimer: 0,
    smoothVelLeadX: 0,
    smoothVelLeadY: 0,

    lastTurnNumber: -1,
    lastActiveNeighborId: null,
    lastSimPhase: null,
    needsTurnOneGlide: false,

    trauma: 0,
    shakeSeed: 0,
    shakeX: 0,
    shakeY: 0,
    shakeAngle: 0,
    kickX: 0,
    kickY: 0,
  };
}

export function resetCameraDirector(
  state: CameraDirectorState,
  snap?: WorldSnapshot | null,
  houseHeights?: { left: number; right: number },
  snapPoseImmediately = false
): void {
  if (houseHeights) {
    state.leftHouseH = houseHeights.left;
    state.rightHouseH = houseHeights.right;
    state.maxHouseH = Math.max(houseHeights.left, houseHeights.right, 980);
  }
  state.baseZoom = computeResponsiveFitZoom(state.viewportW, state.viewportH, state.maxHouseH);
  state.overviewCy = computeOverviewCy(state.viewportH, state.baseZoom, state.maxHouseH);

  state.overrideMode = 'auto';
  state.peekMapHeld = false;
  state.userZoomMult = CAMERA_MIN_ZOOM_MULT;
  state.userTargetCx = WORLD_WIDTH / 2;
  state.userTargetCy = state.overviewCy;
  state.flightZoomBias = 1.0;
  state.isPanning = false;

  state.launchHoldPos = null;
  state.launchHoldTimer = 0;
  state.impactHoldPos = null;
  state.impactHoldTimer = 0;
  state.impactChainElapsed = 0;
  state.finalKoPos = null;
  state.finalKoTimer = 0;
  state.warpBoostTimer = 0;
  state.smoothVelLeadX = 0;
  state.smoothVelLeadY = 0;

  state.trauma = 0;
  state.shakeX = 0;
  state.shakeY = 0;
  state.shakeAngle = 0;
  state.kickX = 0;
  state.kickY = 0;

  state.lastTurnNumber = snap ? snap.hud.turnNumber : -1;
  state.lastActiveNeighborId = snap ? snap.hud.activeNeighborId : null;
  state.lastSimPhase = snap ? snap.hud.phase : null;
  state.needsTurnOneGlide = Boolean(snap && snap.hud.turnNumber === 1);

  if (snapPoseImmediately) {
    // Establish wide overview frame at match start so Turn 1 glides cinematically onto the opening shooter
    if (snap && snap.projectiles.length > 0) {
      const target = computeCinematicCameraTarget(
        state.viewportW,
        state.viewportH,
        snap,
        state.maxHouseH,
        false,
        0,
        {
          peekMap: false,
          impactHoldPos: null,
          impactHoldTimer: 0,
          finalKoPos: null,
          finalKoTimer: 0,
          autoFocusShooter: state.autoCamEnabled,
          velocityLeadScale: 0,
        }
      );
      state.cx = target.targetCx;
      state.cy = target.targetCy;
      state.zoom = target.targetZoom;
      state.targetCx = target.targetCx;
      state.targetCy = target.targetCy;
      state.targetZoom = target.targetZoom;
      state.phase = target.phase ?? 'flight_follow';
    } else {
      state.cx = WORLD_WIDTH / 2;
      state.cy = state.overviewCy;
      state.zoom = state.baseZoom;
      state.targetCx = WORLD_WIDTH / 2;
      state.targetCy = state.overviewCy;
      state.targetZoom = state.baseZoom;
      state.phase = snap ? 'shooter_focus' : 'title';
    }
  }
}

export function directorAddTrauma(
  state: CameraDirectorState,
  amount: number,
  kickX = 0,
  kickY = 0
): void {
  if (!Number.isFinite(amount)) return;
  // Keep trauma unscaled so reducedShake preserves full impact duration; attenuate once on output!
  state.trauma = Math.min(1, state.trauma + Math.max(0, amount));
  if (Number.isFinite(kickX) && Number.isFinite(kickY)) {
    state.kickX = Math.max(-32, Math.min(32, state.kickX + kickX));
    state.kickY = Math.max(-28, Math.min(28, state.kickY + kickY));
  }
}

export function notifyCameraEvent(
  state: CameraDirectorState,
  evt: SimEvent,
  snap: WorldSnapshot | null
): void {
  const pushImpactInterest = (x: number, y: number, duration: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (state.impactHoldPos && state.impactHoldTimer > 0.1) {
      // Blend toward latest chain-reaction event smoothly
      state.impactHoldPos = {
        x: state.impactHoldPos.x * 0.35 + x * 0.65,
        y: state.impactHoldPos.y * 0.35 + y * 0.65,
      };
    } else {
      state.impactHoldPos = { x, y };
    }
    const maxRemaining = Math.max(0.35, 2.4 - state.impactChainElapsed);
    state.impactHoldTimer = Math.min(maxRemaining, Math.max(state.impactHoldTimer, duration));
  };

  switch (evt.type) {
    case 'shot_fired':
    case 'sniper_fire': {
      // Firing cleanly hands off from manual_inspect / overview_peek back to dynamic action tracking
      if (state.autoCamEnabled) {
        state.overrideMode = 'auto';
      } else if (state.overrideMode === 'manual_inspect') {
        state.overrideMode = 'auto';
      }
      state.impactHoldPos = null;
      state.impactHoldTimer = 0;
      state.impactChainElapsed = 0;

      const shooter = snap ? findActiveShooterAnchor(snap) : { x: evt.x, y: evt.y, team: evt.team ?? 'left' };
      const dir = shooter.team === 'left' ? 1 : -1;
      state.launchHoldPos = {
        x: shooter.x + dir * 210,
        y: shooter.y - 55,
      };
      // Supersonic Sniper skips long launch beat so bullet is tracked immediately
      state.launchHoldTimer = evt.weapon === 'sniper' || evt.type === 'sniper_fire' ? 0.05 : 0.12;

      const recoilMag =
        evt.weapon === 'babzooka'
          ? 14
          : evt.weapon === 'sniper' || evt.weapon === 'cannon' || evt.weapon === 'boulder'
            ? 10
            : 6;
      const vx = evt.vx ?? dir * 16;
      const vy = evt.vy ?? -8;
      const vLen = Math.max(1, Math.hypot(vx, vy));
      directorAddTrauma(
        state,
        evt.weapon === 'sniper' || evt.weapon === 'babzooka' ? 0.22 : 0.1,
        -(vx / vLen) * recoilMag,
        -(vy / vLen) * recoilMag * 0.75
      );
      break;
    }

    case 'portal_warp': {
      state.warpBoostTimer = 0.38;
      state.smoothVelLeadX = 0;
      state.smoothVelLeadY = 0;
      if (evt.targetX !== undefined && evt.targetY !== undefined) {
        pushImpactInterest(evt.targetX, evt.targetY, 0.7);
      }
      break;
    }

    case 'explosion':
    case 'donkey_smash':
    case 'magnet_burst':
    case 'storm_strike': {
      const power = evt.intensity ?? 1;
      pushImpactInterest(evt.x, evt.y, evt.weapon === 'holy' || evt.weapon === 'donkey' ? 1.55 : 1.25);
      // Directional camera kick away from blast center relative to camera center
      const dx = state.cx - evt.x;
      const dy = state.cy - evt.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const kick = Math.min(20, 8 * power);
      directorAddTrauma(state, 0, (dx / dist) * kick, (dy / dist) * kick * 0.7);
      break;
    }

    case 'boulder_crush':
    case 'beam_snap':
    case 'tnt_ignite':
    case 'grill_ignite':
    case 'boiler_launch':
    case 'firework_stash_burst':
    case 'bell_gong':
    case 'crate_break':
    case 'meteor_call':
    case 'quake_rumble': {
      pushImpactInterest(evt.x, evt.y, 1.2);
      break;
    }

    case 'ko': {
      pushImpactInterest(evt.x, evt.y, 1.35);
      // Detect match-winning final elimination!
      if (snap && evt.team) {
        const teamAlive = snap.neighbors.filter((n) => n.team === evt.team && n.alive).length;
        if (teamAlive === 0) {
          state.finalKoPos = { x: evt.x, y: evt.y };
          state.finalKoTimer = Math.max(state.finalKoTimer, 1.15);
        }
      }
      break;
    }

    case 'turn_change': {
      state.launchHoldTimer = 0;
      state.launchHoldPos = null;
      state.impactHoldTimer = 0;
      state.impactHoldPos = null;
      state.impactChainElapsed = 0;
      state.flightZoomBias = 1.0;
      if (state.autoCamEnabled && state.overrideMode !== 'auto') {
        state.overrideMode = 'auto';
      }
      break;
    }

    default:
      break;
  }
}

export function stepCameraDirector(
  state: CameraDirectorState,
  dt: number,
  fxDt: number,
  viewportW: number,
  viewportH: number,
  snap: WorldSnapshot,
  houseHeights: { left: number; right: number },
  isTitleMode: boolean,
  nowSec: number
): void {
  const safeDt = Math.max(0.0001, Math.min(0.05, dt));
  const safeFxDt = Math.max(0, Math.min(0.05, fxDt));

  state.viewportW = Math.max(160, viewportW);
  state.viewportH = Math.max(160, viewportH);
  state.leftHouseH = houseHeights.left;
  state.rightHouseH = houseHeights.right;
  state.maxHouseH = Math.max(houseHeights.left, houseHeights.right, 980);

  const baseZoom = computeResponsiveFitZoom(state.viewportW, state.viewportH, state.maxHouseH);
  const overviewCy = computeOverviewCy(state.viewportH, baseZoom, state.maxHouseH);
  state.baseZoom = baseZoom;
  state.overviewCy = overviewCy;

  // Tick cinematic timers
  if (state.launchHoldTimer > 0) {
    state.launchHoldTimer = Math.max(0, state.launchHoldTimer - safeDt);
    // Fast-shot guard: if projectile outruns the viewport quickly, immediately hand off to flight_follow
    if (state.launchHoldPos && snap.projectiles.length > 0) {
      const halfVisW = state.viewportW / (2 * Math.max(0.05, state.zoom));
      const p0 = snap.projectiles[0];
      if (Math.hypot(p0.x - state.launchHoldPos.x, p0.y - state.launchHoldPos.y) > halfVisW * 0.65) {
        state.launchHoldTimer = 0;
      }
    }
    if (state.launchHoldTimer <= 0) state.launchHoldPos = null;
  }

  if (state.warpBoostTimer > 0) {
    state.warpBoostTimer = Math.max(0, state.warpBoostTimer - safeDt);
  }

  if (state.finalKoTimer > 0) {
    state.finalKoTimer = Math.max(0, state.finalKoTimer - safeDt);
    if (state.finalKoTimer <= 0) state.finalKoPos = null;
  }

  // Detect turn transitions (also works cleanly in Online mode where turn_change event might arrive with snapshot)
  const turnChanged =
    !isTitleMode &&
    (snap.hud.turnNumber !== state.lastTurnNumber || snap.hud.activeNeighborId !== state.lastActiveNeighborId);
  if (turnChanged && state.lastTurnNumber !== -1) {
    state.impactHoldTimer = 0;
    state.impactHoldPos = null;
    state.impactChainElapsed = 0;
    state.launchHoldTimer = 0;
    state.launchHoldPos = null;
    state.flightZoomBias = 1.0;
    if (state.autoCamEnabled && state.overrideMode !== 'auto') {
      state.overrideMode = 'auto';
    }
  }

  // Transition from flying -> settling without explicit explosion event (e.g. out-of-bounds or quiet bounce)
  if (
    !isTitleMode &&
    state.lastSimPhase === 'flying' &&
    snap.hud.phase === 'settling' &&
    state.impactHoldTimer <= 0
  ) {
    state.impactHoldPos = { x: state.cx, y: state.cy };
    state.impactHoldTimer = 0.85;
  }

  // While settling, smoothly track active rolling boulders, launching steam boilers, or tumbling KO'd neighbors
  if (!isTitleMode && snap.hud.phase === 'settling') {
    state.impactChainElapsed += safeDt;
    if (state.impactHoldTimer > 0) {
      state.impactHoldTimer = Math.max(0, state.impactHoldTimer - safeDt);
    }

    let dynamicFocus: Vec2 | null = null;
    for (let i = 0; i < snap.blocks.length; i++) {
      const blk = snap.blocks[i];
      if (blk.boilerLaunching || (blk.propKind === 'rolling_boulder' && blk.boulderActive)) {
        dynamicFocus = { x: blk.x, y: blk.y };
        break;
      }
    }
    if (!dynamicFocus) {
      for (let i = 0; i < snap.neighbors.length; i++) {
        const nbr = snap.neighbors[i];
        if (!nbr.alive && nbr.koTimer > 0.15) {
          dynamicFocus = { x: nbr.x, y: nbr.y };
          break;
        }
      }
    }
    if (dynamicFocus) {
      if (state.impactHoldPos) {
        state.impactHoldPos = {
          x: state.impactHoldPos.x * 0.82 + dynamicFocus.x * 0.18,
          y: state.impactHoldPos.y * 0.82 + dynamicFocus.y * 0.18,
        };
      } else {
        state.impactHoldPos = dynamicFocus;
      }
      if (state.impactChainElapsed < 2.4) {
        state.impactHoldTimer = Math.max(state.impactHoldTimer, 0.35);
      }
    } else if (state.impactHoldPos && state.impactChainElapsed < 2.2) {
      // Never whiplash back to old shooter while settling is still active!
      state.impactHoldTimer = Math.max(state.impactHoldTimer, 0.18);
    }
  } else if (state.impactHoldTimer > 0) {
    state.impactHoldTimer = Math.max(0, state.impactHoldTimer - safeDt);
    if (state.impactHoldTimer <= 0) state.impactHoldPos = null;
  }

  // Update smooth damped flight velocity look-ahead
  if (snap.projectiles.length > 0 && state.warpBoostTimer <= 0) {
    let avgVx = 0;
    let avgVy = 0;
    for (let i = 0; i < snap.projectiles.length; i++) {
      avgVx += snap.projectiles[i].vx;
      avgVy += snap.projectiles[i].vy;
    }
    avgVx /= snap.projectiles.length;
    avgVy /= snap.projectiles.length;
    const desiredLeadX = Math.max(-240, Math.min(240, avgVx * 8));
    const desiredLeadY = Math.max(-140, Math.min(140, avgVy * 5));
    const leadAlpha = 1 - Math.exp(-6.5 * safeDt);
    state.smoothVelLeadX += (desiredLeadX - state.smoothVelLeadX) * leadAlpha;
    state.smoothVelLeadY += (desiredLeadY - state.smoothVelLeadY) * leadAlpha;
  } else {
    const decay = Math.exp(-8 * safeDt);
    state.smoothVelLeadX *= decay;
    state.smoothVelLeadY *= decay;
  }

  // Determine target camera pose
  if (isTitleMode) {
    const titleTarget = computeCinematicCameraTarget(
      state.viewportW,
      state.viewportH,
      snap,
      state.maxHouseH,
      true,
      nowSec,
      {
        peekMap: false,
        impactHoldPos: null,
        impactHoldTimer: 0,
        finalKoPos: null,
        finalKoTimer: 0,
      }
    );
    state.targetCx = titleTarget.targetCx;
    state.targetCy = titleTarget.targetCy;
    state.targetZoom = titleTarget.targetZoom;
    state.phase = 'title';
    state.lastTurnNumber = -1;
    state.lastActiveNeighborId = null;
    state.lastSimPhase = null;
  } else if (state.finalKoPos && state.finalKoTimer > 0) {
    const koTarget = computeCinematicCameraTarget(
      state.viewportW,
      state.viewportH,
      snap,
      state.maxHouseH,
      false,
      nowSec,
      {
        peekMap: false,
        impactHoldPos: null,
        impactHoldTimer: 0,
        finalKoPos: state.finalKoPos,
        finalKoTimer: state.finalKoTimer,
      }
    );
    state.targetCx = koTarget.targetCx;
    state.targetCy = koTarget.targetCy;
    state.targetZoom = koTarget.targetZoom;
    state.phase = 'final_ko_cam';
  } else if (
    state.peekMapHeld ||
    (state.overrideMode === 'overview_peek' && snap.projectiles.length === 0 && snap.hud.phase !== 'settling')
  ) {
    state.targetCx = WORLD_WIDTH / 2;
    state.targetCy = overviewCy;
    state.targetZoom = baseZoom;
    state.phase = 'user_override';
  } else if (
    state.overrideMode === 'manual_inspect' &&
    snap.projectiles.length === 0 &&
    snap.hud.phase !== 'settling'
  ) {
    const targetZoom = baseZoom * state.userZoomMult;
    const clamped = clampCameraPanTarget(
      state.userTargetCx,
      state.userTargetCy,
      targetZoom,
      state.viewportW,
      state.viewportH,
      state.maxHouseH
    );
    state.userTargetCx = clamped.x;
    state.userTargetCy = clamped.y;
    state.targetCx = clamped.x;
    state.targetCy = clamped.y;
    state.targetZoom = targetZoom;
    state.phase = 'user_override';
  } else {
    // Cinematic auto-director
    const cinematic = computeCinematicCameraTarget(
      state.viewportW,
      state.viewportH,
      snap,
      state.maxHouseH,
      false,
      nowSec,
      {
        peekMap: !state.autoCamEnabled && snap.projectiles.length === 0 && snap.hud.phase !== 'settling',
        impactHoldPos: state.impactHoldPos,
        impactHoldTimer: state.impactHoldTimer,
        finalKoPos: state.finalKoPos,
        finalKoTimer: state.finalKoTimer,
        autoFocusShooter: state.autoCamEnabled,
        velocityLeadScale: 1,
        smoothVelLead: { x: state.smoothVelLeadX, y: state.smoothVelLeadY },
        flightZoomBias: state.flightZoomBias,
        launchHoldPos: state.launchHoldPos,
        launchHoldTimer: state.launchHoldTimer,
      }
    );
    state.targetCx = cinematic.targetCx;
    state.targetCy = cinematic.targetCy;
    state.targetZoom = cinematic.targetZoom;
    state.phase = cinematic.phase ?? 'shooter_focus';
  }

  if (!isTitleMode) {
    state.lastTurnNumber = snap.hud.turnNumber;
    state.lastActiveNeighborId = snap.hud.activeNeighborId;
    state.lastSimPhase = snap.hud.phase;
  }

  // Frame-rate independent exponential spring damping tuned per camera phase
  const posSpeed = state.isPanning
    ? 26
    : state.warpBoostTimer > 0
      ? 12.5
      : state.phase === 'user_override'
        ? 11.5
        : state.phase === 'final_ko_cam'
          ? 8.5
          : state.phase === 'flight_follow'
            ? 8.8
            : state.phase === 'shooter_focus'
              ? state.needsTurnOneGlide
                ? 5.2
                : 6.8
              : 6.2;

  const zoomSpeed = state.isPanning
    ? 14
    : state.phase === 'user_override'
      ? 12
      : state.phase === 'final_ko_cam'
        ? 7.5
        : state.phase === 'flight_follow'
          ? 5.4
          : 5.8;

  if (state.needsTurnOneGlide && Math.abs(state.cx - state.targetCx) < 40) {
    state.needsTurnOneGlide = false;
  }

  const posAlpha = 1 - Math.exp(-posSpeed * safeDt);
  const zoomAlpha = 1 - Math.exp(-zoomSpeed * safeDt);
  state.cx += (state.targetCx - state.cx) * posAlpha;
  state.cy += (state.targetCy - state.cy) * posAlpha;
  state.zoom += (state.targetZoom - state.zoom) * zoomAlpha;

  // Multi-frequency deterministic harmonic trauma shake + subtle roll + decaying directional kick (frozen during hitstop via safeFxDt!)
  if (safeFxDt > 0) {
    state.shakeSeed += safeFxDt;
    const kickDecay = Math.exp(-14 * safeFxDt);
    state.kickX *= kickDecay;
    state.kickY *= kickDecay;
    if (Math.abs(state.kickX) < 0.08) state.kickX = 0;
    if (Math.abs(state.kickY) < 0.08) state.kickY = 0;

    const shakeMult = state.reducedShake ? 0.3 : 1.0;
    if (state.trauma > 0) {
      state.trauma = Math.max(0, state.trauma - safeFxDt * 1.9);
      const sq = state.trauma * state.trauma;
      const t = state.shakeSeed;
      const hx = Math.sin(t * 43.0) * 0.65 + Math.sin(t * 97.0 + 1.1) * 0.35;
      const hy = Math.cos(t * 39.0 + 0.7) * 0.65 + Math.sin(t * 89.0 + 2.3) * 0.35;
      const hr = Math.sin(t * 31.0 + 0.4) * 0.7 + Math.cos(t * 71.0) * 0.3;
      state.shakeX = (hx * 20 * sq + state.kickX) * shakeMult;
      state.shakeY = (hy * 16 * sq + state.kickY) * shakeMult;
      state.shakeAngle = hr * 0.026 * sq * shakeMult;
    } else {
      state.shakeX = state.kickX * shakeMult;
      state.shakeY = state.kickY * shakeMult;
      state.shakeAngle = 0;
    }
  }
}

export function directorZoomAtPoint(
  state: CameraDirectorState,
  factor: number,
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  snap?: WorldSnapshot | null
): number {
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;

  // During active flight / settling, wheel/pinch adjusts smooth flight zoom bias instead of corrupting stale userTargetCx/Cy
  if (snap && (snap.projectiles.length > 0 || snap.hud.phase === 'settling')) {
    state.flightZoomBias = Math.max(0.75, Math.min(1.6, state.flightZoomBias * safeFactor));
    return Math.round((state.zoom / Math.max(0.05, state.baseZoom)) * 100) / 100;
  }

  const rectW = Math.max(1, rect.width || state.viewportW);
  const rectH = Math.max(1, rect.height || state.viewportH);
  const prevEffectiveZoom =
    state.overrideMode === 'manual_inspect'
      ? Math.max(0.05, state.baseZoom * state.userZoomMult)
      : Math.max(0.05, state.targetZoom || state.zoom);
  const prevCx = state.overrideMode === 'manual_inspect' ? state.userTargetCx : state.targetCx;
  const prevCy = state.overrideMode === 'manual_inspect' ? state.userTargetCy : state.targetCy;

  const currentMult = prevEffectiveZoom / Math.max(0.05, state.baseZoom);
  const nextMult = clampCameraZoomMult(currentMult * safeFactor);

  if (nextMult <= CAMERA_MIN_ZOOM_MULT) {
    state.userZoomMult = CAMERA_MIN_ZOOM_MULT;
    state.userTargetCx = WORLD_WIDTH / 2;
    state.userTargetCy = state.overviewCy;
    state.overrideMode = 'overview_peek';
    return state.userZoomMult;
  }

  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const anchorWorldX = (sx - rectW / 2) / prevEffectiveZoom + prevCx;
  const anchorWorldY = (sy - rectH / 2) / prevEffectiveZoom + prevCy;

  const nextZoom = Math.max(0.05, state.baseZoom * nextMult);
  const rawCenter = computeZoomAroundPoint(prevEffectiveZoom, nextZoom, prevCx, prevCy, anchorWorldX, anchorWorldY);
  const clamped = clampCameraPanTarget(
    rawCenter.x,
    rawCenter.y,
    nextZoom,
    rectW,
    rectH,
    state.maxHouseH
  );

  state.userZoomMult = nextMult;
  state.userTargetCx = clamped.x;
  state.userTargetCy = clamped.y;
  state.overrideMode = 'manual_inspect';
  return state.userZoomMult;
}

export function directorZoomByStep(
  state: CameraDirectorState,
  direction: 1 | -1,
  snap?: WorldSnapshot | null
): number {
  if (snap && (snap.projectiles.length > 0 || snap.hud.phase === 'settling')) {
    const step = direction > 0 ? 1.16 : 1 / 1.16;
    state.flightZoomBias = Math.max(0.75, Math.min(1.6, state.flightZoomBias * step));
    return Math.round((state.zoom / Math.max(0.05, state.baseZoom)) * 100) / 100;
  }

  const effectiveMult =
    state.overrideMode === 'manual_inspect'
      ? state.userZoomMult
      : state.targetZoom / Math.max(0.05, state.baseZoom);

  if (direction > 0 && effectiveMult <= 1.03) {
    return directorFocusPreset(state, 'shooter', snap, 1.65);
  }

  const factor = direction > 0 ? CAMERA_ZOOM_STEP : 1 / CAMERA_ZOOM_STEP;
  const nextMult = clampCameraZoomMult(effectiveMult * factor);
  if (nextMult <= CAMERA_MIN_ZOOM_MULT) {
    state.userZoomMult = CAMERA_MIN_ZOOM_MULT;
    state.userTargetCx = WORLD_WIDTH / 2;
    state.userTargetCy = state.overviewCy;
    state.overrideMode = 'overview_peek';
    return state.userZoomMult;
  }

  const focusCx = state.overrideMode === 'manual_inspect' ? state.userTargetCx : state.targetCx;
  const focusCy = state.overrideMode === 'manual_inspect' ? state.userTargetCy : state.targetCy;
  const nextZoom = Math.max(0.05, state.baseZoom * nextMult);
  const clamped = clampCameraPanTarget(
    focusCx,
    focusCy,
    nextZoom,
    state.viewportW,
    state.viewportH,
    state.maxHouseH
  );

  state.userZoomMult = nextMult;
  state.userTargetCx = clamped.x;
  state.userTargetCy = clamped.y;
  state.overrideMode = 'manual_inspect';
  return state.userZoomMult;
}

export function directorPanByScreenDelta(
  state: CameraDirectorState,
  dxScreen: number,
  dyScreen: number
): void {
  if (!Number.isFinite(dxScreen) || !Number.isFinite(dyScreen)) return;
  const effectiveMult =
    state.overrideMode === 'manual_inspect'
      ? state.userZoomMult
      : state.targetZoom / Math.max(0.05, state.baseZoom);
  if (effectiveMult <= CAMERA_MIN_ZOOM_MULT) return;

  if (state.overrideMode !== 'manual_inspect') {
    state.userZoomMult = clampCameraZoomMult(effectiveMult);
    state.userTargetCx = state.targetCx;
    state.userTargetCy = state.targetCy;
    state.overrideMode = 'manual_inspect';
  }

  const targetZoom = Math.max(0.05, state.baseZoom * state.userZoomMult);
  const rawX = state.userTargetCx - dxScreen / targetZoom;
  const rawY = state.userTargetCy - dyScreen / targetZoom;
  const clamped = clampCameraPanTarget(
    rawX,
    rawY,
    targetZoom,
    state.viewportW,
    state.viewportH,
    state.maxHouseH
  );
  state.userTargetCx = clamped.x;
  state.userTargetCy = clamped.y;
}

export function directorFocusPreset(
  state: CameraDirectorState,
  preset: ExtendedCameraFocusPreset,
  snap?: WorldSnapshot | null,
  zoomOverride?: number
): number {
  const activeTeam: TeamId = snap?.hud.activeTeam ?? 'left';

  if (preset === 'overview') {
    state.userZoomMult = CAMERA_MIN_ZOOM_MULT;
    state.userTargetCx = WORLD_WIDTH / 2;
    state.userTargetCy = state.overviewCy;
    state.overrideMode = 'overview_peek';
    return CAMERA_MIN_ZOOM_MULT;
  }

  if (preset === 'shooter') {
    if (zoomOverride === undefined && state.autoCamEnabled) {
      state.overrideMode = 'auto';
      state.peekMapHeld = false;
      const shooterZoom =
        state.viewportW < 760
          ? Math.min(0.46, Math.max(0.28, state.viewportW / 1380))
          : Math.min(0.68, Math.max(state.baseZoom * 1.65, 0.46));
      return clampCameraZoomMult(shooterZoom / Math.max(0.05, state.baseZoom));
    }
    const shooterAnchor = snap ? findActiveShooterAnchor(snap) : null;
    const focus = computeCameraFocusTarget('shooter', {
      activeTeam,
      activeShooterPos: shooterAnchor ? { x: shooterAnchor.x, y: shooterAnchor.y } : null,
      leftHouseH: state.leftHouseH,
      rightHouseH: state.rightHouseH,
      baseCy: state.overviewCy,
      defaultZoomMult: zoomOverride ?? (state.userZoomMult > 1.55 ? state.userZoomMult : 2.1),
    });
    const nextZoom = Math.max(0.05, state.baseZoom * focus.zoomMult);
    const clamped = clampCameraPanTarget(
      focus.cx,
      focus.cy,
      nextZoom,
      state.viewportW,
      state.viewportH,
      state.maxHouseH
    );
    state.userZoomMult = focus.zoomMult;
    state.userTargetCx = clamped.x;
    state.userTargetCy = clamped.y;
    state.overrideMode = 'manual_inspect';
    return state.userZoomMult;
  }

  const resolvedPreset: CameraFocusPreset =
    preset === 'enemy' ? (activeTeam === 'left' ? 'right' : 'left') : preset;

  const focus = computeCameraFocusTarget(resolvedPreset, {
    activeTeam,
    leftHouseH: state.leftHouseH,
    rightHouseH: state.rightHouseH,
    baseCy: state.overviewCy,
    defaultZoomMult: zoomOverride ?? Math.max(1.85, Math.min(CAMERA_MAX_ZOOM_MULT, state.userZoomMult > 1.55 ? state.userZoomMult : 1.95)),
  });
  const nextZoom = Math.max(0.05, state.baseZoom * focus.zoomMult);
  const clamped = clampCameraPanTarget(
    focus.cx,
    focus.cy,
    nextZoom,
    state.viewportW,
    state.viewportH,
    state.maxHouseH
  );
  state.userZoomMult = focus.zoomMult;
  state.userTargetCx = clamped.x;
  state.userTargetCy = clamped.y;
  state.overrideMode = 'manual_inspect';
  if (snap) {
    state.lastTurnNumber = snap.hud.turnNumber;
    state.lastActiveNeighborId = snap.hud.activeNeighborId;
  }
  return state.userZoomMult;
}

export function directorSetAutoCam(state: CameraDirectorState, enabled: boolean): void {
  state.autoCamEnabled = enabled;
  if (enabled) {
    state.overrideMode = 'auto';
  }
}

export function directorSetPeekMap(state: CameraDirectorState, peeking: boolean): void {
  state.peekMapHeld = peeking;
}

export function directorSetReducedShake(state: CameraDirectorState, reduced: boolean): void {
  state.reducedShake = reduced;
}

export function getDirectorStatus(state: CameraDirectorState): CameraStatusSnapshot {
  const effectiveZoomMult = Math.max(1, Math.round((state.zoom / Math.max(0.05, state.baseZoom)) * 100) / 100);
  const zoomMult =
    state.overrideMode === 'overview_peek' || state.peekMapHeld
      ? CAMERA_MIN_ZOOM_MULT
      : state.overrideMode === 'manual_inspect'
        ? state.userZoomMult
        : effectiveZoomMult;
  return {
    zoomMult,
    effectiveZoomMult,
    overrideMode: state.overrideMode,
    phase: state.phase,
    autoCamEnabled: state.autoCamEnabled,
    reducedShake: state.reducedShake,
    isPeekingMap: state.peekMapHeld || state.overrideMode === 'overview_peek',
  };
}
