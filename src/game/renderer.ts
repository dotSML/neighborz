import {
  GROUND_Y,
  LEFT_HOUSE_X,
  MATERIAL_PROPS,
  MAX_PULL_DISTANCE,
  NEIGHBOR_MAX_HP,
  RIGHT_HOUSE_X,
  TEAM_META,
  WEAPONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants.ts';
import {
  getHouseBlueprint,
  getHouseMapSpec,
  getHouseWallpaperRects,
  getNeighborBlueprints,
} from './houseBlueprints.ts';
import type { ParticlePool } from './particles.ts';
import { WORLD_BIOMES } from './proceduralWorld.ts';
import {
  type CameraDirectorState,
  type CameraStatusSnapshot,
  type ExtendedCameraFocusPreset,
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
} from './render/camera.ts';
import {
  computeZoomLabelScale,
  drawAerialHaze,
  drawAmbientBiomeParticles,
  drawBlastFlashes,
  drawBlockElementalAndStressOverlays,
  drawBonusCrateProp,
  drawBonusProjectile,
  drawComicSpeechBubbles,
  drawGasGrillProp,
  drawGroundedContactShadow,
  drawHeldWeaponProp,
  drawInteractivePropGlint,
  drawKoDizzyStars,
  drawLastShotGhostArc,
  drawNeighborStatusAuras,
  drawOffscreenProjectileIndicators,
  drawPendingStormWarning,
  drawPickableNeighborRing,
  drawScreenExposureFlash,
  drawShooterNameplateAndArrow,
  drawShooterSpotlight,
  drawSlingshotSnapBack,
  drawSteelReinforcedBlock,
  drawTrampolineShield,
  drawWeaponSmartSightline,
  drawWindStreaks,
} from './render/drawExtras.ts';
import {
  type VisibleWallpaperSpan,
  computeSlingshotVelocity,
  computeStandingColumnTopY,
  computeSupportedWallpaperSpans,
  hasStructuralSupportAt,
  predictTrajectory,
} from './rules.ts';
import type {
  AimPreview,
  ArenaGadgetState,
  BlockState,
  DebrisState,
  HouseMapId,
  LandscapeFeatureId,
  MysteryBoxState,
  NeighborState,
  ProjectileState,
  ShockwaveState,
  SimEvent,
  SkySurpriseState,
  TeamId,
  Vec2,
  WeaponId,
  WorldBiomeId,
  WorldSnapshot,
} from './types.ts';

export interface CameraState {
  cx: number;
  cy: number;
  zoom: number;
  targetCx: number;
  targetCy: number;
  targetZoom: number;
  trauma: number;
  shakeX: number;
  shakeY: number;
  shakeAngle: number;
  viewportW: number;
  viewportH: number;
}

export class GameRenderer {
  public director: CameraDirectorState = createCameraDirectorState();

  public camera: CameraState = {
    cx: WORLD_WIDTH / 2,
    cy: WORLD_HEIGHT * 0.56,
    zoom: 0.42,
    targetCx: WORLD_WIDTH / 2,
    targetCy: WORLD_HEIGHT * 0.56,
    targetZoom: 0.42,
    trauma: 0,
    shakeX: 0,
    shakeY: 0,
    shakeAngle: 0,
    viewportW: 1280,
    viewportH: 720,
  };

  private cloudOffsets = [
    { x: 220, y: 130, scale: 1.35, speed: 12 },
    { x: 890, y: 95, scale: 1.0, speed: 8 },
    { x: 1620, y: 155, scale: 1.55, speed: 15 },
    { x: 2420, y: 110, scale: 1.15, speed: 10 },
    { x: 3180, y: 165, scale: 1.1, speed: 13 },
  ];

  private cachedSkyH = 0;
  private cachedSkyBiome: WorldBiomeId | null = null;
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedSunW = 0;
  private cachedSunH = 0;
  private cachedSunBiome: WorldBiomeId | null = null;
  private cachedSunGrad: CanvasGradient | null = null;
  private scorchMarks: Array<{ x: number; radius: number }> = [];

  // Screen-space & feel transient FX state
  private screenFlashAlpha = 0;
  private screenFlashColor = '#ffffff';
  private slingshotSnapTimer = 0;
  private slingshotSnapOrigin: Vec2 = { x: 0, y: 0 };
  private slingshotSnapDir: Vec2 = { x: 1, y: 0 };
  private allyCheerTeam: TeamId | null = null;
  private allyCheerTimer = 0;
  private hoveredNeighborId: string | null = null;

  // Per-house structural & offscreen wallpaper bitmap caches keyed by `snap.structureVersion` for 120fps rendering
  private wallpaperSpanCache = new Map<
    string,
    { version: number; lastComputedSec: number; spans: VisibleWallpaperSpan[] }
  >();
  private wallpaperBitmapCache = new Map<
    string,
    {
      version: number;
      lastBakeSec: number;
      canvas: HTMLCanvasElement;
      minX: number;
      minY: number;
      w: number;
      h: number;
      scale: number;
    }
  >();
  private supportCacheVersion = new Map<string, number>();
  private supportCacheTime = new Map<string, number>();
  private supportCacheValues = new Map<string, boolean>();
  private viewBounds = { minX: -2600, maxX: WORLD_WIDTH + 2600, minY: -2400, maxY: GROUND_Y + 600 };

  private syncCameraFromDirector(): void {
    const d = this.director;
    this.camera.cx = d.cx;
    this.camera.cy = d.cy;
    this.camera.zoom = d.zoom;
    this.camera.targetCx = d.targetCx;
    this.camera.targetCy = d.targetCy;
    this.camera.targetZoom = d.targetZoom;
    this.camera.trauma = d.trauma;
    this.camera.shakeX = d.shakeX;
    this.camera.shakeY = d.shakeY;
    this.camera.shakeAngle = d.shakeAngle;
    this.camera.viewportW = d.viewportW;
    this.camera.viewportH = d.viewportH;
  }

  public getUserZoomMult(): number {
    return getDirectorStatus(this.director).zoomMult;
  }

  public getCameraStatus(): CameraStatusSnapshot {
    return getDirectorStatus(this.director);
  }

  public setPanning(active: boolean): void {
    this.director.isPanning = active;
  }

  public setAutoCam(enabled: boolean): void {
    directorSetAutoCam(this.director, enabled);
    this.syncCameraFromDirector();
  }

  public setReducedShake(enabled: boolean): void {
    directorSetReducedShake(this.director, enabled);
  }

  public setPeekMap(peeking: boolean): void {
    directorSetPeekMap(this.director, peeking);
  }

  public setHoveredNeighbor(id: string | null): void {
    this.hoveredNeighborId = id;
  }

  public getHoveredNeighbor(): string | null {
    return this.hoveredNeighborId;
  }

  public resetUserCamera(): void {
    resetCameraDirector(this.director, null, undefined, false);
    this.syncCameraFromDirector();
  }

  public resetCameraImmediate(snap?: WorldSnapshot | null): void {
    let heights: { left: number; right: number } | undefined;
    if (snap) {
      const leftSpec = getHouseMapSpec(snap.hud.leftMapId, snap.hud.leftProceduralSeed, 'left');
      const rightSpec = getHouseMapSpec(snap.hud.rightMapId, snap.hud.rightProceduralSeed, 'left');
      heights = {
        left: leftSpec.footprintHeight ?? 960,
        right: rightSpec.footprintHeight ?? 960,
      };
    }
    resetCameraDirector(this.director, snap ?? null, heights, true);
    this.screenFlashAlpha = 0;
    this.slingshotSnapTimer = 0;
    this.allyCheerTeam = null;
    this.allyCheerTimer = 0;
    this.hoveredNeighborId = null;
    this.wallpaperSpanCache.clear();
    this.wallpaperBitmapCache.clear();
    this.supportCacheVersion.clear();
    this.supportCacheTime.clear();
    this.supportCacheValues.clear();
    this.syncCameraFromDirector();
  }

  public notifyCameraEvent(evt: SimEvent, snap: WorldSnapshot | null): void {
    notifyCameraEvent(this.director, evt, snap);

    if (evt.type === 'shot_fired' || evt.type === 'sniper_fire') {
      const dir = evt.team === 'right' ? -1 : 1;
      const vx = evt.vx ?? dir * 14;
      const vy = evt.vy ?? -6;
      const mag = Math.max(1, Math.hypot(vx, vy));
      this.slingshotSnapOrigin = { x: evt.x, y: evt.y };
      this.slingshotSnapDir = { x: -vx / mag, y: -vy / mag };
      this.slingshotSnapTimer = evt.weapon === 'sniper' || evt.weapon === 'babzooka' ? 0 : 0.18;
    } else if (
      evt.type === 'explosion' ||
      evt.type === 'donkey_smash' ||
      evt.type === 'magnet_burst' ||
      evt.type === 'storm_strike' ||
      evt.type === 'volcano_erupt' ||
      evt.type === 'hype_ready' ||
      evt.type === 'last_stand'
    ) {
      const power = evt.intensity ?? 1;
      const isWmd =
        evt.weapon === 'holy' ||
        evt.weapon === 'donkey' ||
        evt.type === 'storm_strike' ||
        evt.type === 'volcano_erupt' ||
        evt.type === 'hype_ready' ||
        evt.type === 'last_stand';
      if (isWmd || power >= 1.1) {
        const flashScale = this.director.reducedShake ? 0.35 : 1.0;
        const targetAlpha = (isWmd ? 0.24 : 0.16) * flashScale;
        if (targetAlpha > this.screenFlashAlpha) {
          this.screenFlashAlpha = targetAlpha;
          this.screenFlashColor =
            evt.weapon === 'holy' || evt.type === 'hype_ready'
              ? '#fef9c3'
              : evt.type === 'magnet_burst'
                ? '#e9d5ff'
                : evt.type === 'storm_strike'
                  ? '#e0f2fe'
                  : evt.type === 'volcano_erupt' || evt.type === 'last_stand'
                    ? '#fed7aa'
                    : '#fff7ed';
        }
      }
    } else if (evt.type === 'ko') {
      const flashScale = this.director.reducedShake ? 0.35 : 1.0;
      this.screenFlashAlpha = Math.max(this.screenFlashAlpha, 0.2 * flashScale);
      this.screenFlashColor = '#fef3c7';
      if (evt.team) {
        this.allyCheerTeam = evt.team === 'left' ? 'right' : 'left';
        this.allyCheerTimer = 1.05;
      }
    }
    this.syncCameraFromDirector();
  }

  public zoomAtScreenPoint(
    factor: number,
    clientX: number,
    clientY: number,
    rect: DOMRect,
    snap?: WorldSnapshot | null
  ): number {
    const next = directorZoomAtPoint(this.director, factor, clientX, clientY, rect, snap);
    this.syncCameraFromDirector();
    return next;
  }

  public zoomByStep(direction: 1 | -1, snap?: WorldSnapshot | null): number {
    const next = directorZoomByStep(this.director, direction, snap);
    this.syncCameraFromDirector();
    return next;
  }

  public focusPreset(
    preset: ExtendedCameraFocusPreset,
    snap?: WorldSnapshot | null,
    zoomOverride?: number
  ): number {
    const next = directorFocusPreset(this.director, preset, snap, zoomOverride);
    this.syncCameraFromDirector();
    return next;
  }

  public panByScreenDelta(dxScreen: number, dyScreen: number): void {
    directorPanByScreenDelta(this.director, dxScreen, dyScreen);
    this.syncCameraFromDirector();
  }

  public addTrauma(amount: number, kickX = 0, kickY = 0): void {
    directorAddTrauma(this.director, amount, kickX, kickY);
    this.camera.trauma = this.director.trauma;
  }

  public addScorchMark(x: number, y: number, radius: number): void {
    if (y < GROUND_Y - 135 || y > GROUND_Y + 90) return;
    this.scorchMarks.push({ x, radius: Math.max(36, Math.min(190, radius * 0.68)) });
    if (this.scorchMarks.length > 24) {
      this.scorchMarks.shift();
    }
  }

  public clearScorchMarks(): void {
    this.scorchMarks.length = 0;
  }

  public computeBaseFitZoom(viewportW: number, viewportH: number, maxHouseH = 980): number {
    return computeResponsiveFitZoom(viewportW, viewportH, maxHouseH);
  }

  public screenToWorld(clientX: number, clientY: number, rect: DOMRect): Vec2 {
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const rectW = Math.max(1, rect.width || this.camera.viewportW);
    const rectH = Math.max(1, rect.height || this.camera.viewportH);
    const wx = (sx - rectW / 2 - this.camera.shakeX) / Math.max(0.05, this.camera.zoom) + this.camera.cx;
    const wy = (sy - rectH / 2 - this.camera.shakeY) / Math.max(0.05, this.camera.zoom) + this.camera.cy;
    return { x: wx, y: wy };
  }

  public updateCamera(
    dt: number,
    viewportW: number,
    viewportH: number,
    snap: WorldSnapshot,
    isTitleMode: boolean,
    nowSec: number,
    fxDt = dt
  ): void {
    const leftSpec = getHouseMapSpec(snap.hud.leftMapId, snap.hud.leftProceduralSeed, 'left');
    const rightSpec = getHouseMapSpec(snap.hud.rightMapId, snap.hud.rightProceduralSeed, 'left');
    const leftHouseH = leftSpec.footprintHeight ?? 960;
    const rightHouseH = rightSpec.footprintHeight ?? 960;

    stepCameraDirector(
      this.director,
      dt,
      fxDt,
      viewportW,
      viewportH,
      snap,
      { left: leftHouseH, right: rightHouseH },
      isTitleMode,
      nowSec
    );
    this.syncCameraFromDirector();

    // Tick transient visual FX timers
    const safeFxDt = Math.max(0, Math.min(0.05, fxDt));
    if (this.screenFlashAlpha > 0) {
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - safeFxDt * 1.85);
    }
    if (this.slingshotSnapTimer > 0) {
      this.slingshotSnapTimer = Math.max(0, this.slingshotSnapTimer - safeFxDt);
    }
    if (this.allyCheerTimer > 0) {
      this.allyCheerTimer = Math.max(0, this.allyCheerTimer - safeFxDt);
      if (this.allyCheerTimer <= 0) this.allyCheerTeam = null;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    snap: WorldSnapshot,
    particles: ParticlePool,
    nowSec: number,
    isTitleMode: boolean
  ): void {
    ctx.save();

    const biomeId: WorldBiomeId = snap.hud.biomeId ?? 'suburban';
    const biome = WORLD_BIOMES[biomeId] ?? WORLD_BIOMES.suburban;

    // 1. Bright sunny cartoon sky gradient (cached by viewport height + biome for zero-GC 120fps)
    if (!this.cachedSkyGrad || this.cachedSkyH !== viewportH || this.cachedSkyBiome !== biomeId) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, viewportH);
      skyGrad.addColorStop(0, biome.skyTop);
      skyGrad.addColorStop(0.55, biome.skyMid);
      skyGrad.addColorStop(0.88, biome.skyLow);
      skyGrad.addColorStop(1, biome.soilTop);
      this.cachedSkyGrad = skyGrad;
      this.cachedSkyH = viewportH;
      this.cachedSkyBiome = biomeId;
    }
    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, viewportW, viewportH);

    // Warm cartoon sun glow upper-right
    const sunX = viewportW * 0.78;
    const sunY = viewportH * 0.16;
    if (
      !this.cachedSunGrad ||
      this.cachedSunW !== viewportW ||
      this.cachedSunH !== viewportH ||
      this.cachedSunBiome !== biomeId
    ) {
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 185);
      sunGrad.addColorStop(0, biome.sunCore);
      sunGrad.addColorStop(0.32, biome.sunHalo);
      sunGrad.addColorStop(1, 'rgba(255, 238, 173, 0)');
      this.cachedSunGrad = sunGrad;
      this.cachedSunW = viewportW;
      this.cachedSunH = viewportH;
      this.cachedSunBiome = biomeId;
    }
    ctx.fillStyle = this.cachedSunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 185, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling starfield & crisp glowing moon for Twilight biome!
    if (biomeId === 'twilight') {
      ctx.save();
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 197 + 43) % 997) / 997 * viewportW;
        const sy = ((i * 311 + 19) % 521) / 521 * (viewportH * 0.56);
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(nowSec * (1.2 + (i % 5) * 0.35) + i));
        ctx.fillStyle = `rgba(248, 250, 252, ${tw.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 4 === 0 ? 2.1 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp geometric crescent moon (no sky-color overpaint smudge over the moon halo!)
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 24, 0.28 * Math.PI, 1.56 * Math.PI, false);
      ctx.quadraticCurveTo(sunX - 10, sunY + 4, sunX + Math.cos(0.28 * Math.PI) * 24, sunY + Math.sin(0.28 * Math.PI) * 24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Subtle aerial perspective haze + brooding Sudden Death thunderheads
    drawAerialHaze(ctx, viewportW, viewportH, biomeId, Boolean(snap.hud.suddenDeathActive) && !isTitleMode, nowSec);

    // Dreamy low-gravity lavender cosmic veil & floating star motes during Moon Gravity anomaly!
    if (snap.hud.activeAnomaly?.kind === 'moon_gravity' && !isTitleMode) {
      ctx.save();
      const moonVeil = ctx.createLinearGradient(0, 0, 0, viewportH * 0.72);
      moonVeil.addColorStop(0, 'rgba(88, 28, 135, 0.28)');
      moonVeil.addColorStop(0.55, 'rgba(139, 92, 246, 0.12)');
      moonVeil.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = moonVeil;
      ctx.fillRect(0, 0, viewportW, viewportH * 0.72);
      for (let i = 0; i < 32; i++) {
        const sx = (((i * 223 + nowSec * 14) % 997) / 997) * viewportW;
        const sy = (((i * 157 - nowSec * 24) % 521 + 521) % 521) / 521 * (viewportH * 0.65);
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(nowSec * 2.4 + i));
        ctx.fillStyle = `rgba(233, 213, 255, ${(tw * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 3 === 0 ? 2.6 : 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Apply world camera transform (including subtle trauma camera roll!)
    const safeZoom = Math.max(0.05, this.camera.zoom);
    const halfVisW = viewportW / (2 * safeZoom) + 260;
    const halfVisH = viewportH / (2 * safeZoom) + 260;
    this.viewBounds.minX = this.camera.cx - halfVisW;
    this.viewBounds.maxX = this.camera.cx + halfVisW;
    this.viewBounds.minY = this.camera.cy - halfVisH;
    this.viewBounds.maxY = this.camera.cy + halfVisH;

    ctx.translate(viewportW / 2 + this.camera.shakeX, viewportH / 2 + this.camera.shakeY);
    if (this.camera.shakeAngle !== 0) {
      ctx.rotate(this.camera.shakeAngle);
    }
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.cx, -this.camera.cy);

    // 3. Parallax clouds, wind-streak ribbons & biome background landscape
    this.drawClouds(ctx, nowSec, snap.hud.wind);
    drawWindStreaks(ctx, this.camera.cx, this.camera.cy, viewportW, viewportH, this.camera.zoom, nowSec, snap.hud.wind);
    this.drawHillsAndTrees(ctx, nowSec, snap.hud.wind, biomeId);
    const landscapeFeature = snap.hud.landscapeFeature ?? 'open_meadow';
    this.drawStreetAndLawns(ctx, biomeId, landscapeFeature);
    if (landscapeFeature === 'open_meadow') {
      this.drawWeathervane(ctx, nowSec, snap.hud.wind);
    } else {
      this.drawLandscapeFeatureBackdrop(ctx, landscapeFeature, biomeId, nowSec, snap.hud.wind);
    }

    // 4. Bespoke animated per-map house backdrops, foundation slabs & street signs
    this.drawHouseFoundations(ctx, snap, nowSec);

    // 4b. Stationary Mystery Boxes (fixed positions for entire match, no bobbing, no respawn)
    if (snap.mysteryBoxes && snap.mysteryBoxes.length > 0) {
      for (const mb of snap.mysteryBoxes) {
        this.drawMysteryBox(ctx, mb);
      }
    }

    // 4c. Interactive Arena Gadgets (linked Warp Portals, Pinball Bumpers, Sky Jetstreams!)
    if (snap.arenaGadgets && snap.arenaGadgets.length > 0) {
      for (const gadget of snap.arenaGadgets) {
        this.drawArenaGadget(ctx, gadget, nowSec);
      }
    }

    // 4d. Active Power-Up Trampoline Energy Shields!
    if (snap.trampolineShields && snap.trampolineShields.length > 0) {
      for (const shield of snap.trampolineShields) {
        drawTrampolineShield(ctx, shield, nowSec);
      }
    }

    // 4e. Telegraphed Sudden Death next-turn storm column warning!
    if (!isTitleMode && typeof snap.hud.pendingStormX === 'number' && Number.isFinite(snap.hud.pendingStormX)) {
      drawPendingStormWarning(ctx, snap.hud.pendingStormX, nowSec, this.camera.zoom);
    }

    // 5. Destructible house blocks & real colliding rigid-body rubble (AABB frustum-culled for 120fps!)
    const vb = this.viewBounds;
    for (let i = 0; i < snap.blocks.length; i++) {
      const blk = snap.blocks[i];
      const pad = Math.max(blk.w, blk.h) * 0.75 + 24;
      if (blk.x + pad < vb.minX || blk.x - pad > vb.maxX || blk.y + pad < vb.minY || blk.y - pad > vb.maxY) {
        continue;
      }
      this.drawBlock(ctx, blk, nowSec);
    }
    if (landscapeFeature !== 'open_meadow') {
      this.drawLandscapeFeatureForeground(ctx, landscapeFeature, nowSec);
    }
    this.drawHouseForegroundEffects(ctx, snap, nowSec);
    if (snap.debris) {
      for (let i = 0; i < snap.debris.length; i++) {
        const deb = snap.debris[i];
        const pad = Math.max(deb.w, deb.h) + 16;
        if (deb.x + pad < vb.minX || deb.x - pad > vb.maxX || deb.y + pad < vb.minY || deb.y - pad > vb.maxY) {
          continue;
        }
        this.drawDebris(ctx, deb);
      }
    }

    // 6. Feuding Neighbors (multi-projectile panic, active spotlight, pick-mode rings, status auras & threat badges!)
    const isAiTurn = snap.hud.phase === 'ai_thinking';
    const isShooterTurnPhase = snap.hud.phase === 'aiming' || isAiTurn;
    const isPickAiming = !isTitleMode && snap.hud.turnOrder === 'pick' && snap.hud.phase === 'aiming';
    for (const nbr of snap.neighbors) {
      let nearestThreat: ProjectileState | null = null;
      let nearestDist = 230;
      for (let i = 0; i < snap.projectiles.length; i++) {
        const pr = snap.projectiles[i];
        if (pr.team === nbr.team) continue;
        const d = Math.hypot(pr.x - nbr.x, pr.y - nbr.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestThreat = pr;
        }
      }
      const isActive = !isTitleMode && nbr.id === snap.hud.activeNeighborId && isShooterTurnPhase;
      const cheering = !isTitleMode && this.allyCheerTeam === nbr.team && this.allyCheerTimer > 0;
      const isOvercharged = !isTitleMode && isActive && Boolean(snap.hud.overchargeTeam?.[nbr.team]);
      const pendingWmd = snap.hud.pendingSuperWeapon?.[nbr.team] ?? null;
      const hasWmdCrown = Boolean(!isTitleMode && isActive && pendingWmd && snap.hud.selectedWeapon === pendingWmd);
      const isEnemyOfActive = !isTitleMode && nbr.team !== snap.hud.activeTeam;

      if (isPickAiming && nbr.alive && nbr.team === snap.hud.activeTeam && !isActive) {
        drawPickableNeighborRing(ctx, nbr, this.hoveredNeighborId === nbr.id, nowSec, this.camera.zoom);
      }

      this.drawNeighbor(
        ctx,
        nbr,
        isActive,
        nearestThreat,
        nowSec,
        isActive ? snap.aim : null,
        isActive ? snap.hud.selectedWeapon : nbr.signatureWeapon,
        isAiTurn,
        cheering,
        isOvercharged,
        hasWmdCrown,
        isEnemyOfActive
      );
    }

    // 7. Last-shot memory ghost arc, slingshot snap-back recoil, & weapon-smart aiming sightline
    const gravityMult = snap.hud.activeAnomaly?.kind === 'moon_gravity' ? 0.58 : 1;
    if (!isTitleMode && snap.hud.phase === 'aiming' && snap.lastShotPull) {
      const prevShot = snap.lastShotPull[snap.hud.activeTeam];
      if (prevShot) {
        drawLastShotGhostArc(ctx, prevShot, snap.hud.wind, gravityMult, this.camera.zoom);
      }
    }
    if (!isTitleMode && this.slingshotSnapTimer > 0) {
      drawSlingshotSnapBack(ctx, this.slingshotSnapOrigin, this.slingshotSnapDir, this.slingshotSnapTimer);
    }
    if (snap.aim && snap.aim.active && !isTitleMode) {
      this.drawAimPreview(ctx, snap.aim, snap.hud.wind, gravityMult, nowSec, snap);
    }

    // 8. Drifting Sky Surprises (Hot-Air Mystery Balloons & Parachute Airdrop Crates!)
    if (snap.skySurprises && snap.skySurprises.length > 0) {
      for (const sky of snap.skySurprises) {
        this.drawSkySurprise(ctx, sky, nowSec);
      }
    }

    // 9. Active projectiles
    for (const proj of snap.projectiles) {
      this.drawProjectile(ctx, proj, nowSec);
    }

    // 9.5 Real-time propagating blast shockwave wavefronts (synced 1:1 with physics pressure wave!)
    if (snap.shockwaves && snap.shockwaves.length > 0) {
      this.drawShockwaves(ctx, snap.shockwaves);
    }

    // 10. Blast core flashes, shockwave rings, pooled particles, callouts & comic speech bubbles
    this.drawEffects(ctx, particles, snap.neighbors);

    ctx.restore();

    // 11. Screen-space overlays: ambient biome motes, off-screen projectile chevrons, & impact flash / Final-KO vignette
    drawAmbientBiomeParticles(ctx, viewportW, viewportH, biomeId, nowSec, snap.hud.wind);
    if (!isTitleMode) {
      if (snap.projectiles.length > 0) {
        drawOffscreenProjectileIndicators(ctx, snap.projectiles, this.camera, viewportW, viewportH, nowSec);
      }
      const finalKoVig = this.director.finalKoTimer > 0 ? Math.min(1, this.director.finalKoTimer / 0.45) : 0;
      drawScreenExposureFlash(ctx, viewportW, viewportH, this.screenFlashAlpha, this.screenFlashColor, finalKoVig);
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D, nowSec: number, wind: number): void {
    ctx.save();
    const windDrift = wind * 6;
    const span = WORLD_WIDTH + 3200;
    for (const c of this.cloudOffsets) {
      const shifted = (((c.x + 1400 + nowSec * (c.speed + windDrift)) % span) + span) % span;
      const x = shifted - 1600;
      const y = c.y;
      const s = c.scale;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(x, y, 36 * s, 0, Math.PI * 2);
      ctx.arc(x + 34 * s, y - 12 * s, 44 * s, 0, Math.PI * 2);
      ctx.arc(x + 76 * s, y - 4 * s, 38 * s, 0, Math.PI * 2);
      ctx.arc(x + 106 * s, y + 6 * s, 26 * s, 0, Math.PI * 2);
      ctx.fill();

      // Soft warm shadow underside
      ctx.fillStyle = 'rgba(186, 224, 245, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x + 52 * s, y + 22 * s, 72 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawHillsAndTrees(
    ctx: CanvasRenderingContext2D,
    nowSec: number,
    wind: number,
    biomeId: WorldBiomeId = 'suburban'
  ): void {
    const biome = WORLD_BIOMES[biomeId] ?? WORLD_BIOMES.suburban;

    // 1. Far horizon silhouette per biome (extended generously for ultra-wide landscape phones)
    if (biomeId === 'alpine') {
      // Crisp cartoon snow-capped mountain range behind the valley
      const peaks = [
        { cx: -1450, w: 860, h: 470 },
        { cx: -650, w: 820, h: 510 },
        { cx: 120, w: 680, h: 490 },
        { cx: 980, w: 760, h: 540 },
        { cx: 1840, w: 820, h: 560 },
        { cx: 2740, w: 760, h: 520 },
        { cx: 3560, w: 720, h: 480 },
        { cx: 4380, w: 820, h: 515 },
        { cx: 5200, w: 880, h: 465 },
      ];
      for (const pk of peaks) {
        ctx.fillStyle = biome.farHill;
        ctx.beginPath();
        ctx.moveTo(pk.cx - pk.w / 2, GROUND_Y);
        ctx.lineTo(pk.cx, GROUND_Y - pk.h);
        ctx.lineTo(pk.cx + pk.w / 2, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Bright cartoon snow cap
        const capH = pk.h * 0.34;
        const capHalfW = (pk.w / 2) * 0.34;
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(pk.cx, GROUND_Y - pk.h);
        ctx.lineTo(pk.cx + capHalfW, GROUND_Y - pk.h + capH);
        ctx.lineTo(pk.cx + capHalfW * 0.35, GROUND_Y - pk.h + capH - 18);
        ctx.lineTo(pk.cx, GROUND_Y - pk.h + capH + 10);
        ctx.lineTo(pk.cx - capHalfW * 0.4, GROUND_Y - pk.h + capH - 16);
        ctx.lineTo(pk.cx - capHalfW, GROUND_Y - pk.h + capH);
        ctx.closePath();
        ctx.fill();
      }
    } else if (biomeId === 'mesa') {
      // Stepped flat-top red-rock sandstone mesas & canyon buttes
      ctx.fillStyle = biome.farHill;
      const mesas = [
        { x: -1950, w: 740, h: 325 },
        { x: -1020, w: 680, h: 355 },
        { x: -160, w: 640, h: 340 },
        { x: 1120, w: 580, h: 310 },
        { x: 2040, w: 660, h: 355 },
        { x: 3180, w: 680, h: 330 },
        { x: 4060, w: 720, h: 350 },
        { x: 4980, w: 740, h: 315 },
      ];
      for (const m of mesas) {
        ctx.beginPath();
        ctx.moveTo(m.x, GROUND_Y);
        ctx.lineTo(m.x + 88, GROUND_Y - m.h);
        ctx.lineTo(m.x + m.w - 88, GROUND_Y - m.h);
        ctx.lineTo(m.x + m.w, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Warm ochre sunlit sandstone strata band
        ctx.fillStyle = 'rgba(255, 224, 178, 0.28)';
        ctx.fillRect(m.x + 76, GROUND_Y - m.h + 44, m.w - 152, 24);
        ctx.fillStyle = biome.farHill;
      }
    } else if (biomeId === 'coastal') {
      // Sparkling turquoise ocean horizon band + soft sea-breeze cliff headlands
      ctx.fillStyle = biome.farHill;
      ctx.fillRect(-2600, GROUND_Y - 145, WORLD_WIDTH + 5200, 145);

      // Gentle sunlit ocean wave glints
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      for (let i = 0; i < 32; i++) {
        const wx = -2200 + i * 260 + Math.sin(nowSec * 1.1 + i) * 18;
        const wy = GROUND_Y - 118 + (i % 3) * 26;
        ctx.fillRect(wx, wy, 56, 4.5);
      }

      // Distant headland bluffs flanking the bay
      ctx.fillStyle = '#6db89b';
      ctx.beginPath();
      ctx.moveTo(-2600, GROUND_Y - 120);
      ctx.quadraticCurveTo(-900, GROUND_Y - 310, 880, GROUND_Y - 120);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2820, GROUND_Y - 120);
      ctx.quadraticCurveTo(4580, GROUND_Y - 310, 6280, GROUND_Y - 120);
      ctx.closePath();
      ctx.fill();
    } else if (biomeId === 'cloudscape') {
      // Stratosphere Cloud Kingdom: billowing lower cloud sea + distant floating sky islands with waterfalls!
      ctx.fillStyle = 'rgba(240, 249, 255, 0.84)';
      for (let cx = -2400; cx <= WORLD_WIDTH + 2400; cx += 340) {
        const puffY = GROUND_Y - 120 - Math.sin(cx * 0.004) * 48;
        ctx.beginPath();
        ctx.arc(cx, puffY, 170, 0, Math.PI * 2);
        ctx.arc(cx + 120, puffY + 26, 140, 0, Math.PI * 2);
        ctx.fill();
      }
      // Distant floating sky islands drifting gently in the background sky
      const distantIslands = [
        { x: -720, y: GROUND_Y - 760, w: 220, h: 68 },
        { x: 160, y: GROUND_Y - 1020, w: 185, h: 56 },
        { x: 1580, y: GROUND_Y - 820, w: 250, h: 74 },
        { x: 2120, y: GROUND_Y - 1140, w: 200, h: 60 },
        { x: 3480, y: GROUND_Y - 980, w: 210, h: 64 },
        { x: 4320, y: GROUND_Y - 740, w: 240, h: 72 },
      ];
      for (let idx = 0; idx < distantIslands.length; idx++) {
        const isl = distantIslands[idx];
        const bob = Math.sin(nowSec * 0.75 + idx * 1.4) * 10;
        const iy = isl.y + bob;
        const hw = isl.w * 0.5;
        // Organic terraced floating cliff belly
        ctx.fillStyle = 'rgba(126, 152, 184, 0.38)';
        ctx.beginPath();
        ctx.moveTo(isl.x - hw * 0.94, iy + 2);
        ctx.lineTo(isl.x + hw * 0.94, iy + 2);
        ctx.quadraticCurveTo(isl.x + hw * 0.76, iy + isl.h * 0.52, isl.x + hw * 0.38, iy + isl.h * 0.74);
        ctx.quadraticCurveTo(isl.x + hw * 0.08, iy + isl.h * 1.04, isl.x - hw * 0.14, iy + isl.h * 0.86);
        ctx.quadraticCurveTo(isl.x - hw * 0.64, iy + isl.h * 0.68, isl.x - hw * 0.94, iy + 2);
        ctx.closePath();
        ctx.fill();
        // Sunlit cliff highlight facet
        ctx.fillStyle = 'rgba(186, 206, 232, 0.32)';
        ctx.beginPath();
        ctx.moveTo(isl.x - hw * 0.78, iy + 4);
        ctx.lineTo(isl.x + hw * 0.12, iy + 4);
        ctx.lineTo(isl.x - hw * 0.12, iy + isl.h * 0.78);
        ctx.lineTo(isl.x - hw * 0.58, iy + isl.h * 0.5);
        ctx.closePath();
        ctx.fill();
        // Soft sunlit rolling meadow cap + distant tree silhouettes
        ctx.fillStyle = 'rgba(134, 239, 172, 0.54)';
        ctx.beginPath();
        ctx.moveTo(isl.x - hw * 1.02, iy + 5);
        ctx.quadraticCurveTo(isl.x - hw * 0.4, iy - 16, isl.x + hw * 0.06, iy - 10);
        ctx.quadraticCurveTo(isl.x + hw * 0.58, iy - 15, isl.x + hw * 1.02, iy + 5);
        ctx.quadraticCurveTo(isl.x, iy + 13, isl.x - hw * 1.02, iy + 5);
        ctx.closePath();
        ctx.fill();
        // Tiny misty distant tree puffs on top of the sky islet
        ctx.fillStyle = 'rgba(110, 214, 152, 0.44)';
        ctx.beginPath();
        ctx.arc(isl.x - hw * 0.42, iy - 16, 13, 0, Math.PI * 2);
        ctx.arc(isl.x - hw * 0.28, iy - 21, 16, 0, Math.PI * 2);
        ctx.arc(isl.x + hw * 0.36, iy - 14, 11, 0, Math.PI * 2);
        ctx.fill();
        // Shimmering waterfall ribbon tapering into mist
        const wfGrad = ctx.createLinearGradient(0, iy + 4, 0, iy + isl.h + 56);
        wfGrad.addColorStop(0, 'rgba(224, 242, 254, 0.56)');
        wfGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = wfGrad;
        ctx.beginPath();
        ctx.roundRect(isl.x + hw * 0.22, iy + 4, 8, isl.h + 52, 4);
        ctx.fill();
        // Fluffy white cloud puffs cradling the floating islet's underside
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.beginPath();
        ctx.arc(isl.x - hw * 0.54, iy + isl.h * 0.62, 24, 0, Math.PI * 2);
        ctx.arc(isl.x - hw * 0.24, iy + isl.h * 0.78, 28, 0, Math.PI * 2);
        ctx.arc(isl.x + hw * 0.26, iy + isl.h * 0.74, 25, 0, Math.PI * 2);
        ctx.arc(isl.x + hw * 0.58, iy + isl.h * 0.58, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (biomeId === 'redwood_fjord') {
      // Emerald Fjord: towering snow-dusted fjord cliff walls, glacial lake & shimmering distant waterfalls!
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-2600, GROUND_Y - 125, WORLD_WIDTH + 5200, 125);
      // Shimmering lake ripples
      ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
      for (let i = 0; i < 36; i++) {
        const wx = -2200 + i * 240 + Math.sin(nowSec * 1.2 + i) * 14;
        ctx.fillRect(wx, GROUND_Y - 96 + (i % 3) * 22, 58, 4);
      }
      // Soaring fjord granite walls
      const fjordPeaks = [
        [-2400, 620, 1600],
        [-700, 740, 1450],
        [1520, 680, 1380],
        [3300, 760, 1520],
        [4900, 640, 1500],
      ];
      for (let pi = 0; pi < fjordPeaks.length; pi++) {
        const [px, ph, pw] = fjordPeaks[pi];
        ctx.fillStyle = biome.farHill;
        ctx.beginPath();
        ctx.moveTo(px - pw * 0.5, GROUND_Y - 95);
        ctx.lineTo(px - pw * 0.2, GROUND_Y - ph);
        ctx.lineTo(px + pw * 0.14, GROUND_Y - ph * 0.94);
        ctx.lineTo(px + pw * 0.5, GROUND_Y - 95);
        ctx.closePath();
        ctx.fill();
        // Snow-dusted granite crest
        ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
        ctx.beginPath();
        ctx.moveTo(px - pw * 0.2, GROUND_Y - ph);
        ctx.lineTo(px - pw * 0.08, GROUND_Y - ph * 0.78);
        ctx.lineTo(px + pw * 0.04, GROUND_Y - ph * 0.84);
        ctx.lineTo(px + pw * 0.14, GROUND_Y - ph * 0.94);
        ctx.closePath();
        ctx.fill();
        // Cascading distant mountain waterfall ribbon
        ctx.fillStyle = 'rgba(224, 242, 254, 0.58)';
        ctx.fillRect(px - pw * 0.02, GROUND_Y - ph * 0.76, 16, ph * 0.76 - 90);
      }
    } else if (biomeId === 'canyon_oasis') {
      // Grand Canyon Oasis: layered red-rock sandstone buttes, natural rock arch & shimmering emerald oasis!
      const buttes = [
        [-2200, 440, 1100],
        [-780, 520, 1020],
        [1240, 480, 960],
        [2780, 540, 1080],
        [4360, 460, 1150],
      ];
      for (const [bx, bh, bw] of buttes) {
        ctx.fillStyle = biome.farHill;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, GROUND_Y);
        ctx.lineTo(bx - bw * 0.36, GROUND_Y - bh);
        ctx.lineTo(bx + bw * 0.34, GROUND_Y - bh);
        ctx.lineTo(bx + bw * 0.5, GROUND_Y);
        ctx.closePath();
        ctx.fill();
        // Warm terracotta & ochre strata bands
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.fillRect(bx - bw * 0.36, GROUND_Y - bh * 0.74, bw * 0.7, 22);
        ctx.fillStyle = 'rgba(154, 52, 18, 0.28)';
        ctx.fillRect(bx - bw * 0.4, GROUND_Y - bh * 0.44, bw * 0.8, 28);
      }
      // Iconic distant sandstone natural bridge arch framing the canyon valley!
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 42;
      ctx.beginPath();
      ctx.arc(WORLD_WIDTH * 0.5, GROUND_Y - 120, 290, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
      // Shimmering turquoise desert oasis ribbon along horizon
      ctx.fillStyle = 'rgba(20, 184, 166, 0.55)';
      ctx.fillRect(-2600, GROUND_Y - 82, WORLD_WIDTH + 5200, 44);
    } else {
      // Classic rolling hills spanning far beyond the 3680px world for ultra-wide displays
      ctx.fillStyle = biome.farHill;
      ctx.beginPath();
      ctx.moveTo(-2600, GROUND_Y);
      ctx.quadraticCurveTo(-1650, GROUND_Y - 295, -800, GROUND_Y - 115);
      ctx.quadraticCurveTo(360, GROUND_Y - 320, 1280, GROUND_Y - 105);
      ctx.quadraticCurveTo(2120, GROUND_Y - 350, 2960, GROUND_Y - 120);
      ctx.quadraticCurveTo(3960, GROUND_Y - 305, 4880, GROUND_Y - 110);
      ctx.quadraticCurveTo(5680, GROUND_Y - 270, 6280, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Closer meadow / ridge foreground hill (continuous across ultra-wide viewports)
    ctx.fillStyle = biome.nearHill;
    ctx.beginPath();
    ctx.moveTo(-2600, GROUND_Y);
    ctx.quadraticCurveTo(-1500, GROUND_Y - 190, -500, GROUND_Y - 76);
    ctx.quadraticCurveTo(760, GROUND_Y - 180, 1840, GROUND_Y - 72);
    ctx.quadraticCurveTo(2980, GROUND_Y - 205, 4220, GROUND_Y - 78);
    ctx.quadraticCurveTo(5320, GROUND_Y - 195, 6280, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // 3. Biome-matched picket / boardwalk / ranch fence spanning continuously edge-to-edge
    ctx.fillStyle = biome.fenceColor;
    ctx.strokeStyle = biome.fenceStroke;
    ctx.lineWidth = 2;
    const fenceTop = GROUND_Y - 54;
    ctx.fillRect(-2600, fenceTop + 13, WORLD_WIDTH + 5200, 8);
    ctx.fillRect(-2600, fenceTop + 34, WORLD_WIDTH + 5200, 8);
    const picketStep = biomeId === 'mesa' ? 46 : 28;
    const minPicketX = Math.max(-2560, Math.floor(this.viewBounds.minX / picketStep) * picketStep - picketStep);
    const maxPicketX = Math.min(WORLD_WIDTH + 2560, Math.ceil(this.viewBounds.maxX / picketStep) * picketStep + picketStep);
    // Batch ALL visible fence pickets into ONE single path (zoom-LOD rect when zoomed out cuts 80% path ops!)
    ctx.beginPath();
    if (this.camera.zoom < 0.52) {
      const picketH = GROUND_Y - fenceTop - 2;
      for (let x = minPicketX; x <= maxPicketX; x += picketStep) {
        ctx.rect(x, fenceTop + 2, 16, picketH);
      }
    } else {
      for (let x = minPicketX; x <= maxPicketX; x += picketStep) {
        ctx.moveTo(x, GROUND_Y);
        ctx.lineTo(x, fenceTop + 10);
        ctx.lineTo(x + 8, fenceTop);
        ctx.lineTo(x + 16, fenceTop + 10);
        ctx.lineTo(x + 16, GROUND_Y);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.stroke();

    // 4. Swaying neighborhood trees / pines / palms / maples / cacti flanking outer yards & center meadow (strictly clear of Maple @ 960 & Oak @ 3440!)
    const sway = Math.sin(nowSec * 1.6) * (4 + Math.abs(wind) * 0.9) + wind * 1.4;
    const trees = [
      { x: -640, scale: 1.38, tint: biome.treeTints[1] },
      { x: -240, scale: 1.24, tint: biome.treeTints[2] },
      { x: 110, scale: 1.48, tint: biome.treeTints[0] },
      { x: 245, scale: 1.15, tint: biome.treeTints[1] },
      { x: 1760, scale: 0.94, tint: biome.treeTints[2] },
      { x: 2640, scale: 0.92, tint: biome.treeTints[1] },
      { x: 4155, scale: 1.18, tint: biome.treeTints[2] },
      { x: 4290, scale: 1.48, tint: biome.treeTints[0] },
      { x: 4640, scale: 1.26, tint: biome.treeTints[1] },
      { x: 5020, scale: 1.42, tint: biome.treeTints[2] },
    ];
    for (const tr of trees) {
      if (tr.x + 220 < this.viewBounds.minX || tr.x - 220 > this.viewBounds.maxX) continue;
      ctx.save();
      ctx.translate(tr.x, GROUND_Y);

      if (biome.treeStyle === 'pine') {
        // Tiered evergreen alpine spruce (with crisp frost snowcaps in Snowy biome!)
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(-8 * tr.scale, -56 * tr.scale, 16 * tr.scale, 56 * tr.scale);
        for (let tier = 0; tier < 3; tier++) {
          const baseY = (-42 - tier * 38) * tr.scale;
          const halfW = (52 - tier * 11) * tr.scale;
          const tipY = baseY - 62 * tr.scale;
          const tipSway = sway * (0.25 + tier * 0.16);
          ctx.fillStyle = tr.tint;
          ctx.beginPath();
          ctx.moveTo(-halfW + tipSway * 0.3, baseY);
          ctx.lineTo(tipSway, tipY);
          ctx.lineTo(halfW + tipSway * 0.3, baseY);
          ctx.closePath();
          ctx.fill();
          if (biomeId === 'snowy') {
            ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
            ctx.beginPath();
            ctx.moveTo(-halfW * 0.44 + tipSway * 0.65, tipY + 24 * tr.scale);
            ctx.lineTo(tipSway, tipY);
            ctx.lineTo(halfW * 0.44 + tipSway * 0.65, tipY + 24 * tr.scale);
            ctx.closePath();
            ctx.fill();
          }
        }
      } else if (biome.treeStyle === 'sakura') {
        // Blooming Japanese sakura cherry-blossom tree with dark bark & layered pink petals!
        ctx.fillStyle = '#4a2e2b';
        ctx.fillRect(-9 * tr.scale, -86 * tr.scale, 18 * tr.scale, 86 * tr.scale);
        ctx.fillStyle = tr.tint;
        ctx.beginPath();
        ctx.arc(sway * 0.5, -110 * tr.scale, 48 * tr.scale, 0, Math.PI * 2);
        ctx.arc(-32 * tr.scale + sway * 0.4, -92 * tr.scale, 36 * tr.scale, 0, Math.PI * 2);
        ctx.arc(32 * tr.scale + sway * 0.4, -90 * tr.scale, 36 * tr.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 241, 242, 0.55)';
        ctx.beginPath();
        ctx.arc(-14 * tr.scale + sway * 0.55, -122 * tr.scale, 24 * tr.scale, 0, Math.PI * 2);
        ctx.arc(18 * tr.scale + sway * 0.45, -104 * tr.scale, 18 * tr.scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (biome.treeStyle === 'palm') {
        // Sweeping coastal palm trunk + breezy tropical fronds
        const topX = sway * 0.8 + (tr.x < WORLD_WIDTH / 2 ? 14 : -14) * tr.scale;
        const topY = -132 * tr.scale;
        ctx.strokeStyle = '#9c6b3c';
        ctx.lineWidth = 14 * tr.scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(topX * 0.35, -66 * tr.scale, topX, topY);
        ctx.stroke();

        ctx.fillStyle = tr.tint;
        const frondAngles = [-2.55, -2.0, -1.25, -0.55, 0.15];
        for (const a of frondAngles) {
          ctx.save();
          ctx.translate(topX, topY);
          ctx.rotate(a + sway * 0.012);
          ctx.beginPath();
          ctx.ellipse(34 * tr.scale, 0, 38 * tr.scale, 11 * tr.scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (biome.treeStyle === 'cactus') {
        // Chunky cartoon desert saguaro cactus
        const s = tr.scale;
        ctx.fillStyle = tr.tint;
        ctx.strokeStyle = '#2d572c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-13 * s, -124 * s, 26 * s, 124 * s, 13 * s);
        ctx.fill();
        ctx.stroke();
        // Left arm
        ctx.beginPath();
        ctx.roundRect(-38 * s, -88 * s, 28 * s, 16 * s, 8 * s);
        ctx.roundRect(-38 * s, -112 * s, 16 * s, 38 * s, 8 * s);
        ctx.fill();
        // Right arm
        ctx.beginPath();
        ctx.roundRect(10 * s, -72 * s, 28 * s, 16 * s, 8 * s);
        ctx.roundRect(22 * s, -104 * s, 16 * s, 44 * s, 8 * s);
        ctx.fill();
      } else {
        // Classic round oak or vibrant autumn maple tree
        ctx.fillStyle = '#734b2c';
        ctx.fillRect(-9 * tr.scale, -85 * tr.scale, 18 * tr.scale, 85 * tr.scale);
        ctx.fillStyle = tr.tint;
        ctx.beginPath();
        ctx.arc(sway * 0.5, -108 * tr.scale, 46 * tr.scale, 0, Math.PI * 2);
        ctx.arc(-28 * tr.scale + sway * 0.4, -92 * tr.scale, 34 * tr.scale, 0, Math.PI * 2);
        ctx.arc(30 * tr.scale + sway * 0.4, -90 * tr.scale, 34 * tr.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(-10 * tr.scale + sway * 0.5, -120 * tr.scale, 26 * tr.scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawStreetAndLawns(
    ctx: CanvasRenderingContext2D,
    biomeId: WorldBiomeId = 'suburban',
    landscapeFeature: LandscapeFeatureId = 'open_meadow'
  ): void {
    const biome = WORLD_BIOMES[biomeId] ?? WORLD_BIOMES.suburban;
    // Deep earth under ground line — generous width & height so no sky edge ever peeks at sides or bottom
    ctx.fillStyle = biome.soilTop;
    ctx.fillRect(-2600, GROUND_Y + 26, WORLD_WIDTH + 5200, 1800);

    // Subtle subsoil texture band
    ctx.fillStyle = biome.soilDeep;
    ctx.fillRect(-2600, GROUND_Y + 75, WORLD_WIDTH + 5200, 1750);

    // Rich lawn turf band
    ctx.fillStyle = biome.lawnBody;
    ctx.fillRect(-2600, GROUND_Y, WORLD_WIDTH + 5200, 34);

    // Sunlit top grass highlight
    ctx.fillStyle = biome.lawnTop;
    ctx.fillRect(-2600, GROUND_Y, WORLD_WIDTH + 5200, 9);

    // Central suburban asphalt street section only on open meadow streets, safely clear of 1,380px wide estates
    if (landscapeFeature === 'open_meadow') {
      const roadLeft = LEFT_HOUSE_X + 700;
      const roadRight = RIGHT_HOUSE_X - 700;
      const roadW = roadRight - roadLeft;
      // Concrete curb
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(roadLeft - 14, GROUND_Y - 4, roadW + 28, 12);
      // Asphalt surface
      ctx.fillStyle = '#475569';
      ctx.fillRect(roadLeft, GROUND_Y, roadW, 28);
      // Dashed yellow street center line
      ctx.fillStyle = '#facc15';
      for (let x = roadLeft + 24; x < roadRight - 36; x += 62) {
        ctx.fillRect(x, GROUND_Y + 12, 34, 4);
      }
    }

    // Persistent blast scorch craters along the lawn & street
    for (let i = 0; i < this.scorchMarks.length; i++) {
      const sm = this.scorchMarks[i];
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.beginPath();
      ctx.ellipse(sm.x, GROUND_Y + 8, sm.radius, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(30, 27, 24, 0.58)';
      ctx.beginPath();
      ctx.ellipse(sm.x, GROUND_Y + 7, sm.radius * 0.62, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawWeathervane(ctx: CanvasRenderingContext2D, nowSec: number, wind: number): void {
    const x = WORLD_WIDTH / 2;
    const baseY = GROUND_Y;
    ctx.save();
    ctx.translate(x, baseY);

    // Wooden sign post
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-4, -92, 8, 92);
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(0, -94, 7, 0, Math.PI * 2);
    ctx.fill();

    // Windsock fluttering proportionally to wind speed & direction
    const dir = wind >= 0 ? 1 : -1;
    const mag = Math.min(1, Math.abs(wind) / 8.5);
    const sockLen = 22 + mag * 46;
    const flutter = Math.sin(nowSec * (5 + mag * 10)) * (3 + mag * 5);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -86);
    ctx.lineTo(dir * sockLen, -86 + (1 - mag) * 16 + flutter);
    ctx.stroke();

    // Striped windsock pennant
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(dir * 6, -93);
    ctx.lineTo(dir * sockLen, -89 + (1 - mag) * 14 + flutter);
    ctx.lineTo(dir * sockLen, -80 + (1 - mag) * 18 + flutter);
    ctx.lineTo(dir * 6, -79);
    ctx.closePath();
    ctx.fill();

    // White stripe across windsock
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(dir * (sockLen * 0.4), -91 + (1 - mag) * 5 + flutter * 0.4);
    ctx.lineTo(dir * (sockLen * 0.65), -90 + (1 - mag) * 9 + flutter * 0.65);
    ctx.lineTo(dir * (sockLen * 0.65), -80 + (1 - mag) * 11 + flutter * 0.65);
    ctx.lineTo(dir * (sockLen * 0.4), -80 + (1 - mag) * 6 + flutter * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawLandscapeFeatureBackdrop(
    ctx: CanvasRenderingContext2D,
    featureId: string,
    biomeId: WorldBiomeId,
    nowSec: number,
    wind: number
  ): void {
    const cx = WORLD_WIDTH / 2;
    const sway = Math.sin(nowSec * 1.8) * 6 + wind * 0.8;
    ctx.save();
    ctx.translate(cx, GROUND_Y);

    if (featureId === 'canyon_bridge') {
      // Sparkling turquoise gorge river flowing beneath the canyon bridge
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(-146, -24, 292, 34, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      for (let i = 0; i < 6; i++) {
        const rx = -110 + ((i * 48 + nowSec * 36) % 210);
        ctx.fillRect(rx, -14 + (i % 2) * 10, 28, 4);
      }
    } else if (featureId === 'volcano_vent') {
      // Molten glowing lava glow & drifting volcanic ember plume rising above the crater!
      const glow = ctx.createRadialGradient(0, -255, 12, 0, -265, 195);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.52)');
      glow.addColorStop(0.5, 'rgba(239, 68, 68, 0.22)');
      glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -265, 195, 0, Math.PI * 2);
      ctx.fill();
      // Rising magma embers
      for (let i = 0; i < 8; i++) {
        const phase = (nowSec * 0.7 + i * 0.37) % 1;
        const ex = Math.sin(nowSec * 2 + i * 2.1) * 42 + sway * phase * 2;
        const ey = -265 - phase * 185;
        ctx.fillStyle = `rgba(253, 186, 116, ${(1 - phase).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5 * (1 - phase * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (featureId === 'giant_redwood') {
      // Lush towering giant redwood foliage crown behind the canopy bough!
      const crownColor = biomeId === 'sakura' ? '#f48fb1' : biomeId === 'autumn' ? '#d97706' : '#166534';
      const crownHi = biomeId === 'sakura' ? '#fbcfe8' : biomeId === 'autumn' ? '#f59e0b' : '#22c55e';
      ctx.fillStyle = crownColor;
      const puffs = [
        [-112, -372, 74],
        [112, -372, 74],
        [-58, -424, 84],
        [58, -424, 84],
        [0, -458, 92],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px + sway * 0.5, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = crownHi;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(-28 + sway * 0.5, -450, 56, 0, Math.PI * 2);
      ctx.arc(54 + sway * 0.5, -412, 46, 0, Math.PI * 2);
      ctx.fill();
    } else if (featureId === 'mountain_peak') {
      // Flanking alpine evergreen pines nestled beside the rocky mountain slopes
      for (const tx of [-228, -196, 198, 232]) {
        ctx.fillStyle = '#1e5638';
        ctx.beginPath();
        ctx.moveTo(tx, -124);
        ctx.lineTo(tx - 24, -44);
        ctx.lineTo(tx + 24, -44);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(tx - 5, -44, 10, 44);
      }
    } else if (featureId === 'floating_isles') {
      // Soft misty clouds drifting beneath the valley's floating sky islands
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (const [ix, iy] of [[-160, -195], [160, -195], [0, -384]]) {
        ctx.beginPath();
        ctx.arc(ix - 38, iy, 28, 0, Math.PI * 2);
        ctx.arc(ix, iy + 8, 34, 0, Math.PI * 2);
        ctx.arc(ix + 38, iy, 28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawLandscapeFeatureForeground(
    ctx: CanvasRenderingContext2D,
    featureId: string,
    nowSec: number
  ): void {
    if (featureId !== 'waterfall_cliff' && featureId !== 'volcano_vent') return;
    const cx = WORLD_WIDTH / 2;
    ctx.save();
    ctx.translate(cx, GROUND_Y);

    if (featureId === 'waterfall_cliff') {
      // Cascading sparkling animated waterfall ribbon pouring down the mossy center cliffs into a misty pool!
      const wfGrad = ctx.createLinearGradient(0, -252, 0, 8);
      wfGrad.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
      wfGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.84)');
      wfGrad.addColorStop(1, 'rgba(224, 242, 254, 0.95)');
      ctx.fillStyle = wfGrad;
      ctx.beginPath();
      ctx.roundRect(-8, -252, 34, 258, 10);
      ctx.fill();
      // Animated white foam streaks racing down the waterfall
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (let i = 0; i < 6; i++) {
        const wy = -246 + ((nowSec * 140 + i * 44) % 240);
        ctx.fillRect(-1 + (i % 3) * 8, wy, 5, 22);
      }
      // Splash pool mist puffs at the base
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      const pulse = Math.sin(nowSec * 6) * 3;
      ctx.beginPath();
      ctx.arc(-6, -6, 18 + pulse, 0, Math.PI * 2);
      ctx.arc(12, -8, 22 - pulse, 0, Math.PI * 2);
      ctx.arc(30, -5, 16 + pulse, 0, Math.PI * 2);
      ctx.fill();
    } else if (featureId === 'volcano_vent') {
      // Glowing molten lava fissure running down the volcanic crater lip
      const pulse = 0.72 + 0.28 * Math.sin(nowSec * 5.2);
      ctx.fillStyle = `rgba(251, 146, 60, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(-24, -264, 48, 14, 6);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-14, -261, 28, 6);
    }
    ctx.restore();
  }

  private drawHouseForegroundEffects(
    ctx: CanvasRenderingContext2D,
    snap: WorldSnapshot,
    nowSec: number
  ): void {
    const sides: Array<{ mapId: HouseMapId; x: number; dir: number }> = [
      { mapId: snap.hud.leftMapId, x: LEFT_HOUSE_X, dir: 1 },
      { mapId: snap.hud.rightMapId, x: RIGHT_HOUSE_X, dir: -1 },
    ];
    for (const s of sides) {
      if (s.mapId !== 'cliffside_village') continue;
      ctx.save();
      ctx.translate(s.x, GROUND_Y);
      // Sparkling animated waterfalls cascading right down the FRONT faces of both natural rock cliffs!
      const wfGrad1 = ctx.createLinearGradient(0, -172, 0, 8);
      wfGrad1.addColorStop(0, 'rgba(186, 230, 253, 0.94)');
      wfGrad1.addColorStop(0.65, 'rgba(56, 189, 248, 0.88)');
      wfGrad1.addColorStop(1, 'rgba(224, 242, 254, 0.96)');
      ctx.fillStyle = wfGrad1;
      ctx.beginPath();
      ctx.roundRect(148 * s.dir - 15, -172, 30, 178, 9);
      ctx.fill();

      const wfGrad2 = ctx.createLinearGradient(0, -362, 0, -162);
      wfGrad2.addColorStop(0, 'rgba(186, 230, 253, 0.94)');
      wfGrad2.addColorStop(0.65, 'rgba(56, 189, 248, 0.88)');
      wfGrad2.addColorStop(1, 'rgba(224, 242, 254, 0.96)');
      ctx.fillStyle = wfGrad2;
      ctx.beginPath();
      ctx.roundRect(-162 * s.dir - 14, -362, 28, 200, 9);
      ctx.fill();

      // Animated white foam streaks racing down both cascades
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      for (let i = 0; i < 5; i++) {
        const y1 = -166 + ((nowSec * 135 + i * 36) % 158);
        ctx.fillRect(148 * s.dir - 6 + (i % 3) * 5, y1, 4.5, 20);
        const y2 = -354 + ((nowSec * 145 + i * 40) % 178);
        ctx.fillRect(-162 * s.dir - 6 + (i % 3) * 5, y2, 4.5, 22);
      }

      // Misty foaming splash pools at both cliff waterfall bases (separate paths so no chord bridges between pools!)
      const splashPulse = Math.sin(nowSec * 6.5) * 4;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
      const puffs: Array<[number, number, number]> = [
        [148 * s.dir - 12, -2, 16 + splashPulse * 0.4],
        [148 * s.dir + 8, -3, 18 - splashPulse * 0.3],
        [-162 * s.dir - 10, -168, 14 + splashPulse * 0.3],
        [-162 * s.dir + 8, -169, 15 - splashPulse * 0.3],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawHouseFoundations(ctx: CanvasRenderingContext2D, snap: WorldSnapshot, nowSec: number): void {
    const wind = snap.hud.wind;
    const leftBlocks: BlockState[] = [];
    const rightBlocks: BlockState[] = [];
    for (const blk of snap.blocks) {
      if (blk.isLandscape || blk.isNeutral) continue;
      if (blk.team === 'left') leftBlocks.push(blk);
      else rightBlocks.push(blk);
    }
    this.drawSingleHouseBackdrop(
      ctx,
      LEFT_HOUSE_X,
      'left',
      snap.hud.leftMapId,
      wind,
      nowSec,
      true,
      leftBlocks,
      snap.hud.leftProceduralSeed,
      snap.structureVersion
    );
    this.drawSingleHouseBackdrop(
      ctx,
      RIGHT_HOUSE_X,
      'right',
      snap.hud.rightMapId,
      wind,
      nowSec,
      true,
      rightBlocks,
      snap.hud.rightProceduralSeed,
      snap.structureVersion
    );
  }

  private drawSingleHouseBackdrop(
    ctx: CanvasRenderingContext2D,
    houseX: number,
    team: TeamId,
    mapId: HouseMapId,
    wind: number,
    nowSec: number,
    showSign: boolean,
    liveTeamBlocks?: ReadonlyArray<BlockState>,
    proceduralSeed?: string | null,
    structureVersion?: number
  ): void {
    const h = { x: houseX, team, mapId };
    const meta = TEAM_META[h.team];
    const spec = getHouseMapSpec(h.mapId, proceduralSeed, 'left');

    // Whole-house horizontal frustum cull during live gameplay (skips entire off-screen enemy house when zoomed!)
    if (showSign) {
      const halfFoot = Math.max((spec.footprintWidth ?? 680) * 0.5, (spec.foundationWidth ?? 0) * 0.5, 360) + 260;
      if (houseX + halfFoot < this.viewBounds.minX || houseX - halfFoot > this.viewBounds.maxX) {
        return;
      }
    }

    const rects = getHouseWallpaperRects(h.team, h.mapId, proceduralSeed);
    const dir = h.team === 'left' ? 1 : -1;
    const cachePrefix = `${team}|${mapId}|${proceduralSeed ?? ''}|${houseX}`;
    const canCacheSupport = Boolean(liveTeamBlocks && structureVersion !== undefined);
    if (canCacheSupport && this.supportCacheVersion.get(cachePrefix) !== structureVersion) {
      // Debounce ornament support cache invalidation to <= 10Hz during rapid active collapses!
      const prevTime = this.supportCacheTime.get(cachePrefix) ?? -10;
      if (nowSec - prevTime >= 0.1 || !this.supportCacheVersion.has(cachePrefix)) {
        this.supportCacheVersion.set(cachePrefix, structureVersion!);
        this.supportCacheTime.set(cachePrefix, nowSec);
        for (const k of Array.from(this.supportCacheValues.keys())) {
          if (k.startsWith(cachePrefix)) this.supportCacheValues.delete(k);
        }
      }
    }
    const hasSupport = (relX: number, relY: number, halfW: number, halfH: number, minBlocks = 1): boolean => {
      if (!liveTeamBlocks) return true;
      if (canCacheSupport) {
        const key = `${cachePrefix}|${Math.round(relX)}|${Math.round(relY)}|${Math.round(halfW)}|${Math.round(halfH)}|${minBlocks}`;
        const hit = this.supportCacheValues.get(key);
        if (hit !== undefined) return hit;
        const val = hasStructuralSupportAt(h.x, GROUND_Y, relX, relY, halfW, halfH, liveTeamBlocks, minBlocks);
        this.supportCacheValues.set(key, val);
        return val;
      }
      return hasStructuralSupportAt(h.x, GROUND_Y, relX, relY, halfW, halfH, liveTeamBlocks, minBlocks);
    };

    ctx.save();
    ctx.translate(h.x, GROUND_Y);

      // 1. Bespoke themed architectural backdrop behind each colossal 6-story house!
      //    When liveTeamBlocks is supplied (in-match), each elevated ornament vanishes as soon as its
      //    supporting structure is destroyed so destroyed houses leave clean open sky behind.
      if (h.mapId === 'treehouse') {
        const leafSway = Math.sin(nowSec * 1.8 + dir) * (6 + Math.abs(wind) * 0.7) + wind * 1.4;
        const hasCrown = hasSupport(68 * dir, -818, 130, 42, 2);
        const hasUpperLeft = hasSupport(-120 * dir, -585, 85, 36, 1);
        const hasUpperRight = hasSupport(165 * dir, -606, 85, 36, 1);
        const hasMidLeft = hasSupport(-250 * dir, -343, 95, 36, 1);
        const hasMidRight = hasSupport(270 * dir, -343, 95, 36, 1);

        // Colossal emerald oak crown foliage clouds gated per surviving canopy wing
        if (hasCrown || hasUpperLeft || hasUpperRight || hasMidLeft || hasMidRight) {
          ctx.fillStyle = '#2d6a3e';
          ctx.beginPath();
          if (hasCrown) {
            ctx.moveTo(58 * dir + leafSway * 0.5 + 225, -750);
            ctx.arc(58 * dir + leafSway * 0.5, -750, 225, 0, Math.PI * 2);
          }
          if (hasUpperLeft) {
            ctx.moveTo(-155 * dir + leafSway * 0.4 + 165, -615);
            ctx.arc(-155 * dir + leafSway * 0.4, -615, 165, 0, Math.PI * 2);
          }
          if (hasUpperRight) {
            ctx.moveTo(235 * dir + leafSway * 0.4 + 162, -625);
            ctx.arc(235 * dir + leafSway * 0.4, -625, 162, 0, Math.PI * 2);
          }
          if (hasMidLeft) {
            ctx.moveTo(-265 * dir + leafSway * 0.3 + 142, -445);
            ctx.arc(-265 * dir + leafSway * 0.3, -445, 142, 0, Math.PI * 2);
          }
          if (hasMidRight) {
            ctx.moveTo(285 * dir + leafSway * 0.3 + 138, -455);
            ctx.arc(285 * dir + leafSway * 0.3, -455, 138, 0, Math.PI * 2);
          }
          ctx.fill();

          // Sunlit warm foliage highlights
          ctx.fillStyle = '#40914f';
          ctx.beginPath();
          if (hasCrown) {
            ctx.moveTo(42 * dir + leafSway * 0.6 + 162, -782);
            ctx.arc(42 * dir + leafSway * 0.6, -782, 162, 0, Math.PI * 2);
          }
          if (hasUpperRight) {
            ctx.moveTo(195 * dir + leafSway * 0.5 + 118, -650);
            ctx.arc(195 * dir + leafSway * 0.5, -650, 118, 0, Math.PI * 2);
          }
          if (hasMidLeft) {
            ctx.moveTo(-205 * dir + leafSway * 0.4 + 98, -475);
            ctx.arc(-205 * dir + leafSway * 0.4, -475, 98, 0, Math.PI * 2);
          }
          ctx.fill();
        }

        // Central world-tree trunk height scales down with remaining central structure
        const trunkTopY = liveTeamBlocks
          ? Math.max(-660, Math.min(0, computeStandingColumnTopY(h.x, GROUND_Y, 0, 170, liveTeamBlocks) + 16))
          : -660;
        if (trunkTopY < -44) {
          const midY = trunkTopY * 0.36;
          const topHalfW = 148 - (Math.min(660, -trunkTopY) / 660) * 62;
          ctx.fillStyle = '#5c381f';
          ctx.beginPath();
          ctx.moveTo(-148 * dir, 0);
          ctx.quadraticCurveTo(-98 * dir, midY, -topHalfW * dir, trunkTopY);
          ctx.lineTo(topHalfW * dir, trunkTopY);
          ctx.quadraticCurveTo(98 * dir, midY, 156 * dir, 0);
          ctx.closePath();
          ctx.fill();

          // Spreading roots gripping the lawn
          ctx.strokeStyle = '#4a2b16';
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-104 * dir, -18);
          ctx.quadraticCurveTo(-210 * dir, -6, -290 * dir, 2);
          ctx.moveTo(104 * dir, -18);
          ctx.quadraticCurveTo(214 * dir, -6, 294 * dir, 2);
          ctx.stroke();
        }

        // Gently swinging rope tire swing hanging beneath outer Tier 3 branch (only while branch stands!)
        if (hasSupport(-312 * dir, -300, 48, 6, 1)) {
          const swingAngle = Math.sin(nowSec * 2.1 + dir) * 0.14 + wind * 0.012;
          const swingPivotX = -325 * dir;
          const swingPivotY = -286;
          const ropeLen = 112;
          const tx = swingPivotX + Math.sin(swingAngle) * ropeLen;
          const ty = swingPivotY + Math.cos(swingAngle) * ropeLen;
          ctx.strokeStyle = '#d6b37c';
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(swingPivotX, swingPivotY);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.ellipse(tx, ty + 9, 19, 12, swingAngle, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#7db974';
          ctx.beginPath();
          ctx.ellipse(tx, ty + 9, 8, 4.5, swingAngle, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.mapId === 'galleon') {
        const sailBelly = dir * 28 + wind * 5.8 + Math.sin(nowSec * 2.4) * 6;
        const hasDrydock = hasSupport(0, -64, 390, 42, 2);
        const hasBowProw = hasSupport(355 * dir, -100, 48, 62, 2);
        const hasSternCastle = hasSupport(-355 * dir, -240, 52, 110, 2);
        // Require BOTH intact mast pillars AND overhead yardarm beam strictly within each sail's deck
        // (halfH=6 stays 5px clear of vertical pillars ending at -532 / -658 / -776!)
        const hasLowerSail =
          hasSupport(0, -477, 84, 24, 2) && hasSupport(64 * dir, -543, 96, 6, 1);
        const hasUpperSail =
          hasSupport(0, -606, 84, 24, 2) && hasSupport(54 * dir, -669, 96, 6, 1);
        const hasTopmast =
          hasSupport(0, -852, 24, 24, 1) && hasSupport(0, -788, 60, 6, 1);

        // Wooden drydock cradle beams holding the 6-deck Man-O-War upright
        if (hasDrydock) {
          ctx.fillStyle = '#4a2a14';
          ctx.fillRect(-385, -16, 770, 18);
        }

        // Sweeping dark mahogany bow prow & jutting golden bowsprit pointing toward the street!
        if (hasBowProw) {
          ctx.fillStyle = '#5c2d16';
          ctx.strokeStyle = '#291208';
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(378 * dir, -8);
          ctx.quadraticCurveTo(458 * dir, -62, 482 * dir, -188);
          ctx.lineTo(378 * dir, -176);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Long jutting bowsprit spar & golden figurehead finial
          ctx.strokeStyle = '#783c1c';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(405 * dir, -168);
          ctx.lineTo(542 * dir, -258);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(542 * dir, -258, 9, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ornate curved Admiral's stern castle overhang
        if (hasSternCastle) {
          ctx.fillStyle = '#4a2310';
          ctx.strokeStyle = '#291208';
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(-380 * dir, -8);
          ctx.quadraticCurveTo(-435 * dir, -140, -412 * dir, -412);
          ctx.lineTo(-364 * dir, -412);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Rigging ropes connecting surviving masts & hull sections
        if ((hasTopmast && (hasBowProw || hasSternCastle)) || (hasUpperSail && hasBowProw)) {
          ctx.strokeStyle = 'rgba(71, 45, 25, 0.65)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          if (hasTopmast && hasBowProw) {
            ctx.moveTo(0, -895);
            ctx.lineTo(502 * dir, -232);
          }
          if (hasTopmast && hasSternCastle) {
            ctx.moveTo(0, -895);
            ctx.lineTo(-362 * dir, -544);
          }
          if (hasUpperSail && hasBowProw) {
            ctx.moveTo(0, -670);
            ctx.lineTo(360 * dir, -410);
          }
          ctx.stroke();
        }

        // Billowing LOWER mainsail behind Deck 4
        if (hasLowerSail) {
          ctx.fillStyle = 'rgba(255, 250, 238, 0.92)';
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-162 * dir, -536);
          ctx.lineTo(162 * dir, -536);
          ctx.quadraticCurveTo(162 * dir + sailBelly, -470, 148 * dir, -414);
          ctx.lineTo(-148 * dir, -414);
          ctx.quadraticCurveTo(-162 * dir + sailBelly * 0.75, -470, -162 * dir, -536);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Team emblem stripe across mainsail
          ctx.fillStyle = meta.primary;
          ctx.globalAlpha = 0.85;
          ctx.fillRect(-136 * dir, -482, 272 * dir, 22);
          ctx.globalAlpha = 1;
        }

        // Billowing UPPER topgallant sail behind Deck 5-6
        if (hasUpperSail) {
          ctx.fillStyle = 'rgba(255, 250, 238, 0.9)';
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-124 * dir, -672);
          ctx.lineTo(124 * dir, -672);
          ctx.quadraticCurveTo(124 * dir + sailBelly * 0.8, -612, 112 * dir, -556);
          ctx.lineTo(-112 * dir, -556);
          ctx.quadraticCurveTo(-124 * dir + sailBelly * 0.65, -612, -124 * dir, -672);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Fluttering pirate pennant at royal topmast peak
        if (hasTopmast) {
          const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
          const flagWave = Math.sin(nowSec * 8.5) * 7;
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.moveTo(0, -934);
          ctx.lineTo(flagDir * 88, -920 + flagWave);
          ctx.lineTo(0, -900);
          ctx.closePath();
          ctx.fill();
          // Tiny white skull dot on pirate flag
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(flagDir * 28, -916 + flagWave * 0.3, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.mapId === 'pagoda') {
        // Golden imperial temple spire needle rising above Tier 6
        if (hasSupport(0, -905, 42, 24, 2)) {
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(0, -944);
          ctx.lineTo(0, -1016);
          ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(0, -1018, 8.5, 0, Math.PI * 2);
          ctx.arc(0, -982, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Soft drifting pink sakura cherry-blossom petals floating past the standing pagoda
        if (hasSupport(0, -250, 380, 260, 2)) {
          ctx.fillStyle = 'rgba(251, 182, 206, 0.85)';
          for (let i = 0; i < 11; i++) {
            const t = (nowSec * 0.32 + i * 0.37) % 1;
            const px = -370 + ((i * 113 + nowSec * (22 + wind * 6)) % 740);
            const py = -900 + t * 860;
            ctx.beginPath();
            ctx.ellipse(px, py, 5.5, 3.2, nowSec * 2 + i, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (h.mapId === 'observatory') {
        // Giant hemispherical translucent glass & brass astro-dome framing Tier 6 rotunda
        // Strictly gated on Tier 6 crown roofs (-824..-788) AND Tier 6 glass walls (-752..-704)
        if (hasSupport(-112 * dir, -806, 90, 18, 2) && hasSupport(-112 * dir, -728, 130, 24, 1)) {
          const domeCx = -112 * dir;
          const domeCy = -668;
          const domeR = 178;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.32)';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(domeCx, domeCy, domeR, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Curved brass observatory slit ribs
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.72)';
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.ellipse(domeCx, domeCy, 58, domeR, 0, Math.PI, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(domeCx, domeCy, 122, domeR, 0, Math.PI, 0);
          ctx.stroke();
        }

        // Slowly sweeping rooftop parabolic radar dish bolted flush onto the forward Tier 4 steel roof!
        // halfH=6 keeps the roof slab check (-549..-537) strictly clear of Tier 4 walls below (-532)!
        if (hasSupport(304 * dir, -543, 36, 6, 1) && hasSupport(258 * dir, -477, 74, 24, 1)) {
          const dishX = 304 * dir;
          const roofTopY = -554;
          const dishTilt = Math.sin(nowSec * 1.1) * 0.35 + (dir > 0 ? -0.55 : -2.55);
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(dishX, roofTopY);
          ctx.lineTo(dishX, roofTopY - 28);
          ctx.stroke();
          // Bolted pedestal foot sitting flush on the steel roof deck
          ctx.fillStyle = '#334155';
          ctx.fillRect(dishX - 10, roofTopY - 5, 20, 5);
          ctx.save();
          ctx.translate(dishX, roofTopY - 30);
          ctx.rotate(dishTilt);
          ctx.fillStyle = '#e2e8f0';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(0, 0, 26, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(28, 0);
          ctx.stroke();
          // Pulsing cyan telemetry beacon
          const pulse = 0.5 + 0.5 * Math.sin(nowSec * 6);
          ctx.fillStyle = `rgba(6, 182, 212, ${0.55 + pulse * 0.45})`;
          ctx.beginPath();
          ctx.arc(29, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (h.mapId === 'citadel') {
        // Vaulted medieval gothic limestone arch behind the central Story 3-4 courtyard
        if (
          hasSupport(-252, -411, 95, 58, 2) &&
          hasSupport(252, -411, 95, 58, 2) &&
          hasSupport(0, -543, 160, 6, 1)
        ) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.48)';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(-148, -286);
          ctx.lineTo(-148, -430);
          ctx.quadraticCurveTo(0, -545, 148, -430);
          ctx.lineTo(148, -286);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Fluttering heraldic castle pennants atop both Story 5 outer battlements!
        const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
        for (const px of [-316, 316]) {
          if (!hasSupport(px, -584, 34, 28, 1)) continue;
          const wave = Math.sin(nowSec * 7.2 + px) * 6;
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(px, -614);
          ctx.lineTo(px, -698);
          ctx.stroke();

          ctx.fillStyle = meta.primary;
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px, -696);
          ctx.lineTo(px + flagDir * 68, -682 + wave);
          ctx.lineTo(px, -662);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Gold finial ball
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(px, -700, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.mapId === 'mansion') {
        // Soft cartoon smoke puffs rising gently from the twin Story 6 rooftop chimneys (only while standing!)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        for (const cx of [-146 * dir, -42 * dir]) {
          if (!hasSupport(cx, -852, 24, 24, 1)) continue;
          for (let i = 0; i < 4; i++) {
            const p = (nowSec * 0.42 + i * 0.25 + (cx > 0 ? 0.1 : 0)) % 1;
            const sx = cx + p * (26 + wind * 9) + Math.sin(nowSec * 2 + i) * 7;
            const sy = -884 - p * 96;
            const sr = 9 + p * 18;
            ctx.globalAlpha = (1 - p) * 0.65;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else if (h.mapId === 'sky_tower') {
        // 11-Story Megatower Art-Deco rooftop broadcast spire with blinking aviation beacon (support-gated!)
        if (hasSupport(0, -1218, 62, 18, 1)) {
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-22, -1230);
          ctx.lineTo(0, -1336);
          ctx.lineTo(22, -1230);
          ctx.stroke();
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-14, -1262);
          ctx.lineTo(14, -1262);
          ctx.moveTo(-8, -1294);
          ctx.lineTo(8, -1294);
          ctx.stroke();
          const pulse = 0.55 + 0.45 * Math.sin(nowSec * 6.2 + dir);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.28 + pulse * 0.35})`;
          ctx.beginPath();
          ctx.arc(0, -1338, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, -1338, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.mapId === 'titan_skyscraper') {
        // 15-Story Titan Skyscraper twin stratosphere antennas + central glowing aviation spire (support-gated!)
        if (hasSupport(0, -1608, 64, 18, 1)) {
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-26, -1620);
          ctx.lineTo(0, -1738);
          ctx.lineTo(26, -1620);
          ctx.stroke();
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-16, -1656);
          ctx.lineTo(16, -1656);
          ctx.moveTo(-9, -1692);
          ctx.lineTo(9, -1692);
          // Twin flanking side antennas
          ctx.moveTo(-54, -1620);
          ctx.lineTo(-54, -1692);
          ctx.moveTo(54, -1620);
          ctx.lineTo(54, -1692);
          ctx.stroke();
          const pulse = 0.55 + 0.45 * Math.sin(nowSec * 6.4 + dir);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.3 + pulse * 0.35})`;
          ctx.beginPath();
          ctx.arc(0, -1742, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, -1742, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (h.mapId === 'grand_palace') {
        // Grand 9-Story Estate golden royal palace cupola dome & twin waving flags (support-gated!)
        const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
        const wave = Math.sin(nowSec * 3.8 + dir) * 5;
        if (hasSupport(0, -1067, 80, 18, 1)) {
          // Royal gilded dome cupola atop the 9th story keep (top of slab = -1078)
          ctx.fillStyle = '#eab308';
          ctx.strokeStyle = '#713f12';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, -1078, 76, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Gold finial spire & pennant
          ctx.strokeStyle = '#713f12';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, -1154);
          ctx.lineTo(0, -1198);
          ctx.stroke();
          ctx.fillStyle = meta.primary;
          ctx.beginPath();
          ctx.moveTo(0, -1196);
          ctx.lineTo(flagDir * 56, -1184 + wave);
          ctx.lineTo(0, -1170);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // Twin flanking wing pennants on Floors 5 wing roofs (top = -632)
        for (const wx of [-296 * dir, 296 * dir]) {
          if (!hasSupport(wx, -621, 56, 16, 1)) continue;
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(wx, -632);
          ctx.lineTo(wx, -692);
          ctx.stroke();
          ctx.fillStyle = meta.primary;
          ctx.beginPath();
          ctx.moveTo(wx, -690);
          ctx.lineTo(wx + flagDir * 44, -678 + wave);
          ctx.lineTo(wx, -666);
          ctx.closePath();
          ctx.fill();
        }
      } else if (h.mapId === 'colossal_citadel') {
        // Colossal 1,380px-wide 12-Story Imperial Fortress gilded royal spire & 5 waving flags (support-gated!)
        const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
        const wave = Math.sin(nowSec * 3.8 + dir) * 5;
        // Central 12-story Imperial Keep summit roof is at y = -1370 (slab center -1359)
        if (hasSupport(0, -1359, 76, 18, 1)) {
          ctx.fillStyle = meta.roofColor;
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-92, -1370);
          ctx.lineTo(0, -1472);
          ctx.lineTo(92, -1370);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Gold imperial crown finial + banner
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(0, -1472);
          ctx.lineTo(0, -1516);
          ctx.stroke();
          ctx.fillStyle = meta.primary;
          ctx.beginPath();
          ctx.moveTo(0, -1514);
          ctx.lineTo(flagDir * 64, -1500 + wave);
          ctx.lineTo(0, -1484);
          ctx.closePath();
          ctx.fill();
        }
        // Twin inner guard tower peaks (y = -832) + outer bastion flags (y = -610)
        for (const [fx, fy] of [[-246 * dir, -832], [246 * dir, -832], [-568 * dir, -610], [568 * dir, -610]]) {
          if (!hasSupport(fx, fy + 11, 48, 16, 1)) continue;
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(fx, fy - 62);
          ctx.stroke();
          ctx.fillStyle = meta.primary;
          ctx.beginPath();
          ctx.moveTo(fx, fy - 60);
          ctx.lineTo(fx + flagDir * 44, fy - 48 + wave);
          ctx.lineTo(fx, fy - 36);
          ctx.closePath();
          ctx.fill();
        }
      } else if (h.mapId === 'cliffside_village') {
        // Alpine summit gable roof atop the 7th tier watchtower (-372, slab center -1145, top = -1156)
        const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
        const wave = Math.sin(nowSec * 3.6 + dir) * 4;
        if (hasSupport(-372 * dir, -1145, 70, 18, 1)) {
          ctx.fillStyle = meta.roofColor;
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-372 * dir - 102, -1156);
          ctx.lineTo(-372 * dir, -1262);
          ctx.lineTo(-372 * dir + 102, -1156);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Summit mountain flag
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-372 * dir, -1262);
          ctx.lineTo(-372 * dir, -1312);
          ctx.stroke();
          ctx.fillStyle = meta.primary;
          ctx.beginPath();
          ctx.moveTo(-372 * dir, -1310);
          ctx.lineTo(-372 * dir + flagDir * 46, -1298 + wave);
          ctx.lineTo(-372 * dir, -1286);
          ctx.closePath();
          ctx.fill();
        }
      } else if (h.mapId === 'mega_skyscraper') {
        // 18-Story Apex Tower: colossal twin stratosphere lightning spires + pulsing aviation beacon (dynamically anchored to live Floor 18 slab!)
        if (hasSupport(0, -1916, 90, 64, 1)) {
          let baseY = -1940;
          if (liveTeamBlocks) {
            let bestY = Infinity;
            for (const blk of liveTeamBlocks) {
              if (blk.material === 'prop') continue;
              if (Math.abs(Math.sin(blk.angle)) > 0.45) continue;
              const lx = blk.x - h.x;
              const ly = blk.y - GROUND_Y;
              if (Math.abs(lx) <= 115 && ly >= -1970 && ly <= -1850) {
                const topEdge = ly - blk.h * 0.5;
                if (topEdge < bestY) bestY = topEdge;
              }
            }
            if (bestY < Infinity) baseY = bestY;
          }
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 6.5;
          ctx.beginPath();
          ctx.moveTo(-40, baseY);
          ctx.lineTo(0, baseY - 178);
          ctx.lineTo(40, baseY);
          ctx.stroke();
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-26, baseY - 56);
          ctx.lineTo(26, baseY - 56);
          ctx.moveTo(-15, baseY - 108);
          ctx.lineTo(15, baseY - 108);
          // Twin flanking stratosphere lightning masts
          ctx.moveTo(-74, baseY);
          ctx.lineTo(-74, baseY - 112);
          ctx.moveTo(74, baseY);
          ctx.lineTo(74, baseY - 112);
          ctx.stroke();
          const pulse = 0.55 + 0.45 * Math.sin(nowSec * 6.8 + dir);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.38 + pulse * 0.36})`;
          ctx.beginPath();
          ctx.arc(0, baseY - 182, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, baseY - 182, 10, 0, Math.PI * 2);
          ctx.fill();
          // Twin side mast aviation lights
          ctx.fillStyle = '#f87171';
          ctx.beginPath();
          ctx.arc(-74, baseY - 115, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(74, baseY - 115, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Support-gated architectural ornaments for BOTH handcrafted showcase landmarks AND procedural houses!
      if (spec.ornaments && spec.ornaments.length > 0) {
        const flagDir = wind >= -0.4 ? (wind > 0.4 ? 1 : dir) : -1;
        const leafSway = Math.sin(nowSec * 1.8 + dir) * (5 + Math.abs(wind) * 0.6) + wind * 1.1;

        for (const orn of spec.ornaments) {
          const ox = orn.x * dir;
          const oy = orn.y;
          if (showSign) {
            const oWorldX = houseX + ox;
            const oWorldY = GROUND_Y + oy;
            const oPad = Math.max(orn.width ?? 0, orn.height ?? 0, (orn.radius ?? 0) * 2, 180);
            if (
              oWorldX + oPad < this.viewBounds.minX ||
              oWorldX - oPad > this.viewBounds.maxX ||
              oWorldY + oPad < this.viewBounds.minY ||
              oWorldY - oPad > this.viewBounds.maxY
            ) {
              continue;
            }
          }
          if (!hasSupport(orn.supportX * dir, orn.supportY, orn.supportHalfW, orn.supportHalfH, 1)) {
            continue;
          }

          if (orn.kind === 'foliage') {
            const r = orn.radius ?? 112;
            ctx.fillStyle = '#2d6a3e';
            ctx.beginPath();
            ctx.arc(ox + leafSway * 0.45, oy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#40914f';
            ctx.beginPath();
            ctx.arc(ox - 12 * dir + leafSway * 0.55, oy - r * 0.16, r * 0.72, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'dome_glass') {
            const domeR = orn.radius ?? 140;
            ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(ox, oy, domeR, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = 'rgba(217, 119, 6, 0.7)';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.ellipse(ox, oy, domeR * 0.36, domeR, 0, Math.PI, 0);
            ctx.stroke();
          } else if (orn.kind === 'spire') {
            ctx.strokeStyle = orn.accent ?? '#ca8a04';
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox, oy - 74);
            ctx.stroke();
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(ox, oy - 76, 8, 0, Math.PI * 2);
            ctx.arc(ox, oy - 44, 5.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'pennant') {
            const wave = Math.sin(nowSec * 7.5 + ox) * 6;
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 3.8;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox, oy - 76);
            ctx.stroke();

            ctx.fillStyle = orn.accent ?? meta.primary;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ox, oy - 74);
            ctx.lineTo(ox + flagDir * 64, oy - 61 + wave);
            ctx.lineTo(ox, oy - 44);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(ox, oy - 78, 4.8, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'radar') {
            const dishTilt = Math.sin(nowSec * 1.15 + ox) * 0.35 + (dir > 0 ? -0.55 : -2.55);
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox, oy - 26);
            ctx.stroke();
            ctx.fillStyle = '#334155';
            ctx.fillRect(ox - 10, oy - 5, 20, 5);

            ctx.save();
            ctx.translate(ox, oy - 28);
            ctx.rotate(dishTilt);
            ctx.fillStyle = '#e2e8f0';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, 24, -Math.PI * 0.45, Math.PI * 0.45);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(25, 0);
            ctx.stroke();
            const pulse = 0.5 + 0.5 * Math.sin(nowSec * 6);
            ctx.fillStyle = `rgba(6, 182, 212, ${0.55 + pulse * 0.45})`;
            ctx.beginPath();
            ctx.arc(26, 0, 4.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (orn.kind === 'chimney_smoke') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
            for (let i = 0; i < 4; i++) {
              const p = (nowSec * 0.42 + i * 0.25 + (ox > 0 ? 0.1 : 0)) % 1;
              const sx = ox + p * (24 + wind * 8) + Math.sin(nowSec * 2 + i) * 6;
              const sy = oy - 26 - p * 86;
              const sr = 8 + p * 16;
              ctx.globalAlpha = (1 - p) * 0.65;
              ctx.beginPath();
              ctx.arc(sx, sy, sr, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          } else if (orn.kind === 'gable_roof') {
            const gw = orn.width ?? 220;
            const gh = orn.height ?? 92;
            const halfW = gw * 0.5;
            const roofFill = orn.accent ?? (h.team === 'left' ? '#9a3412' : '#1e40af');
            const isSnowy = orn.secondaryAccent === '#f8fafc';

            // Crisp pitched triangular roof silhouette with overhanging eaves
            ctx.fillStyle = roofFill;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 3.2;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 12, oy + 4);
            ctx.lineTo(ox, oy - gh);
            ctx.lineTo(ox + halfW + 12, oy + 4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Inner lighter attic gable triangle
            ctx.fillStyle = orn.secondaryAccent && !isSnowy ? orn.secondaryAccent : 'rgba(255, 248, 235, 0.22)';
            ctx.beginPath();
            ctx.moveTo(ox - halfW + 16, oy - 2);
            ctx.lineTo(ox, oy - gh + 20);
            ctx.lineTo(ox + halfW - 16, oy - 2);
            ctx.closePath();
            ctx.fill();

            // Subtle roof tile / shingle course lines
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
            ctx.lineWidth = 1.6;
            for (let row = 1; row <= 3; row++) {
              const frac = row / 4;
              const ry = oy - gh * frac;
              const rw = halfW * (1 - frac);
              ctx.beginPath();
              ctx.moveTo(ox - rw, ry);
              ctx.lineTo(ox + rw, ry);
              ctx.stroke();
            }

            // Cute circular attic dormer window centered in gable
            if (gh >= 58 && gw >= 120) {
              const wy = oy - gh * 0.36;
              const wr = Math.min(17, gh * 0.19);
              ctx.fillStyle = '#bae6fd';
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.arc(ox, wy, wr, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.strokeStyle = '#475569';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(ox - wr, wy);
              ctx.lineTo(ox + wr, wy);
              ctx.moveTo(ox, wy - wr);
              ctx.lineTo(ox, wy + wr);
              ctx.stroke();
            }

            // Thick draped Alpine snow cap along pitched roof slopes!
            if (isSnowy) {
              ctx.strokeStyle = '#f8fafc';
              ctx.lineWidth = 10;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              ctx.beginPath();
              ctx.moveTo(ox - halfW - 10, oy + 2);
              ctx.lineTo(ox, oy - gh);
              ctx.lineTo(ox + halfW + 10, oy + 2);
              ctx.stroke();
              ctx.strokeStyle = '#94a3b8';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(ox - halfW - 12, oy - 2);
              ctx.lineTo(ox, oy - gh - 4);
              ctx.lineTo(ox + halfW + 12, oy - 2);
              ctx.stroke();
            }
          } else if (orn.kind === 'water_tower') {
            // Iconic industrial wooden rooftop water tank on cross-braced steel stilts
            const legH = 34;
            const tankW = 54;
            const tankH = 48;
            const tankBottomY = oy - legH;
            const tankTopY = tankBottomY - tankH;

            // Steel legs & X cross-bracing
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(ox - 20, oy);
            ctx.lineTo(ox - 16, tankBottomY);
            ctx.moveTo(ox + 20, oy);
            ctx.lineTo(ox + 16, tankBottomY);
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox, tankBottomY);
            ctx.stroke();
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ox - 19, oy - 4);
            ctx.lineTo(ox + 16, tankBottomY + 2);
            ctx.moveTo(ox + 19, oy - 4);
            ctx.lineTo(ox - 16, tankBottomY + 2);
            ctx.stroke();

            // Banded cedar-plank water tank cylinder
            ctx.fillStyle = '#9a6b3e';
            ctx.strokeStyle = '#291c11';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.roundRect(ox - tankW / 2, tankTopY, tankW, tankH, 5);
            ctx.fill();
            ctx.stroke();

            // Vertical stave seams & horizontal steel tension hoops
            ctx.strokeStyle = 'rgba(41, 28, 17, 0.35)';
            ctx.lineWidth = 1.4;
            for (let sx = -tankW / 2 + 10; sx < tankW / 2; sx += 10) {
              ctx.beginPath();
              ctx.moveTo(ox + sx, tankTopY + 2);
              ctx.lineTo(ox + sx, tankBottomY - 2);
              ctx.stroke();
            }
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.5;
            for (const hy of [tankTopY + 12, tankTopY + 25, tankBottomY - 10]) {
              ctx.beginPath();
              ctx.moveTo(ox - tankW / 2, hy);
              ctx.lineTo(ox + tankW / 2, hy);
              ctx.stroke();
            }

            // Sloped conical tin roof & finial
            ctx.fillStyle = '#475569';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox - tankW / 2 - 6, tankTopY + 2);
            ctx.lineTo(ox, tankTopY - 26);
            ctx.lineTo(ox + tankW / 2 + 6, tankTopY + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ox, tankTopY - 26);
            ctx.lineTo(ox, tankTopY - 38);
            ctx.stroke();
          } else if (orn.kind === 'lighthouse_lantern') {
            // Coastal lighthouse glass lantern room, copper dome & sweeping golden beacon beam!
            const beamSwing = Math.sin(nowSec * 1.25 + dir) * 0.22;
            const beamDir = dir;
            const lanternCy = oy - 30;

            // Sweeping translucent golden lighthouse light beam
            ctx.save();
            ctx.translate(ox, lanternCy);
            ctx.rotate(beamSwing);
            const grad = ctx.createLinearGradient(0, 0, beamDir * 240, 0);
            grad.addColorStop(0, 'rgba(254, 240, 138, 0.56)');
            grad.addColorStop(1, 'rgba(254, 240, 138, 0.0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(beamDir * 240, -56);
            ctx.lineTo(beamDir * 240, 44);
            ctx.lineTo(0, 10);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Cast-iron gallery deck & railing
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(ox - 38, oy - 6, 76, 8);
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.2;
            ctx.strokeRect(ox - 34, oy - 16, 68, 10);

            // Warm glowing glass lantern room
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.roundRect(ox - 24, oy - 50, 48, 44, 4);
            ctx.fill();
            ctx.stroke();
            // Mullion bars & glowing lens core
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(ox, lanternCy, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ox - 10, oy - 50);
            ctx.lineTo(ox - 10, oy - 6);
            ctx.moveTo(ox + 10, oy - 50);
            ctx.lineTo(ox + 10, oy - 6);
            ctx.stroke();

            // Domed roof cupola & gold finial
            ctx.fillStyle = orn.accent ?? (h.team === 'left' ? '#b91c1c' : '#1d4ed8');
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.arc(ox, oy - 50, 26, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(ox, oy - 80, 5.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'windmill_blades') {
            // Rotating rustic 4-blade wooden windmill sails powered by live wind!
            const bladeLen = orn.radius ?? 86;
            const spinDir = wind >= -0.2 ? 1 : -1;
            const spinAngle = nowSec * (0.75 + Math.abs(wind) * 0.14) * spinDir;
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(spinAngle);
            for (let b = 0; b < 4; b++) {
              ctx.save();
              ctx.rotate((b * Math.PI) / 2);
              // Wooden sailcloth frame
              ctx.fillStyle = 'rgba(255, 250, 235, 0.88)';
              ctx.strokeStyle = '#4a2c16';
              ctx.lineWidth = 2.2;
              ctx.fillRect(10, -4, bladeLen - 10, 17);
              ctx.strokeRect(10, -4, bladeLen - 10, 17);
              // Lattice cross-rungs
              ctx.strokeStyle = 'rgba(74, 44, 22, 0.55)';
              ctx.lineWidth = 1.4;
              for (let rx = 22; rx < bladeLen; rx += 14) {
                ctx.beginPath();
                ctx.moveTo(rx, -4);
                ctx.lineTo(rx, 13);
                ctx.stroke();
              }
              // Main oak spar
              ctx.strokeStyle = '#3b210e';
              ctx.lineWidth = 4.2;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(bladeLen, 0);
              ctx.stroke();
              ctx.restore();
            }
            // Bolted central hub
            ctx.fillStyle = '#78350f';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          } else if (orn.kind === 'wizard_cone') {
            // Tall whimsical pointed storybook wizard turret roof with curved eaves & golden stars!
            const halfW = (orn.width ?? 180) * 0.52;
            const ch = orn.height ?? 128;
            const coneColor = orn.accent ?? '#4c1d95';
            const trimColor = orn.secondaryAccent ?? '#fbbf24';
            const tipSway = Math.sin(nowSec * 1.4 + ox * 0.02) * 3;

            // Curved witch/wizard spire silhouette
            ctx.fillStyle = coneColor;
            ctx.strokeStyle = '#1e1b4b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 10, oy + 2);
            ctx.quadraticCurveTo(ox - halfW * 0.42, oy - ch * 0.36, ox + tipSway, oy - ch);
            ctx.quadraticCurveTo(ox + halfW * 0.42, oy - ch * 0.36, ox + halfW + 10, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Golden band along eaves
            ctx.fillStyle = trimColor;
            ctx.fillRect(ox - halfW - 6, oy - 7, (halfW + 6) * 2, 7);
            ctx.strokeRect(ox - halfW - 6, oy - 7, (halfW + 6) * 2, 7);

            // Twinkling golden stars & crescent moon on the cone
            const twinkle = 0.72 + 0.28 * Math.sin(nowSec * 3.1 + ox * 0.05);
            ctx.fillStyle = `rgba(253, 224, 71, ${twinkle.toFixed(2)})`;
            const starPts = [
              { sx: ox - halfW * 0.36, sy: oy - ch * 0.24, r: 4.5 },
              { sx: ox + halfW * 0.32, sy: oy - ch * 0.28, r: 4 },
              { sx: ox - halfW * 0.14, sy: oy - ch * 0.56, r: 3.6 },
              { sx: ox + halfW * 0.16, sy: oy - ch * 0.52, r: 4.5 },
            ];
            for (const sp of starPts) {
              ctx.beginPath();
              ctx.arc(sp.sx, sp.sy, sp.r, 0, Math.PI * 2);
              ctx.fill();
            }
            // Glowing golden star finial atop the wizard tip
            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            for (let k = 0; k < 10; k++) {
              const ang = -Math.PI / 2 + (k * Math.PI) / 5;
              const rad = k % 2 === 0 ? 11 : 4.8;
              const px = ox + tipSway + Math.cos(ang) * rad;
              const py = oy - ch - 6 + Math.sin(ang) * rad;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'giant_clock') {
            // Ornate Victorian steampunk brass clocktower face with animated ticking hands!
            const r = orn.radius ?? 46;
            const cy = oy - r - 12;
            const frameColor = orn.accent ?? '#92400e';

            // Brass supporting pedestal arch
            ctx.fillStyle = '#78350f';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - r - 14, oy + 2);
            ctx.lineTo(ox - r * 0.88, cy - 6);
            ctx.lineTo(ox + r * 0.88, cy - 6);
            ctx.lineTo(ox + r + 14, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Pitched bronze crown cap above clock
            ctx.fillStyle = frameColor;
            ctx.beginPath();
            ctx.moveTo(ox - r * 0.92, cy - r * 0.45);
            ctx.lineTo(ox, cy - r - 38);
            ctx.lineTo(ox + r * 0.92, cy - r * 0.45);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Ornate gold outer ring & warm ivory dial
            ctx.fillStyle = '#d97706';
            ctx.beginPath();
            ctx.arc(ox, cy, r + 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#fffbeb';
            ctx.beginPath();
            ctx.arc(ox, cy, r - 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // 12 Roman-style hour ticks
            ctx.strokeStyle = '#1e293b';
            for (let t = 0; t < 12; t++) {
              const a = (t * Math.PI) / 6;
              ctx.lineWidth = t % 3 === 0 ? 3 : 1.6;
              ctx.beginPath();
              ctx.moveTo(ox + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11));
              ctx.lineTo(ox + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
              ctx.stroke();
            }

            // Live ticking minute & hour hands
            const minAngle = nowSec * 0.65 - Math.PI / 2;
            const hrAngle = nowSec * 0.08 - Math.PI / 3;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(ox, cy);
            ctx.lineTo(ox + Math.cos(hrAngle) * (r * 0.52), cy + Math.sin(hrAngle) * (r * 0.52));
            ctx.stroke();

            ctx.strokeStyle = '#b91c1c';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox, cy);
            ctx.lineTo(ox + Math.cos(minAngle) * (r * 0.74), cy + Math.sin(minAngle) * (r * 0.74));
            ctx.stroke();

            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(ox, cy, 5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'circus_top') {
            // Sweeping concave carnival big-top tent roof with bold stripes, scalloped trim & flag!
            const halfW = (orn.width ?? 220) * 0.52;
            const th = orn.height ?? 96;
            const stripeA = orn.accent ?? '#dc2626';
            const stripeB = orn.secondaryAccent ?? '#fef9c3';

            // Clipped sweeping concave marquee silhouette
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 8, oy + 2);
            ctx.quadraticCurveTo(ox - halfW * 0.34, oy - th * 0.16, ox, oy - th);
            ctx.quadraticCurveTo(ox + halfW * 0.34, oy - th * 0.16, ox + halfW + 8, oy + 2);
            ctx.closePath();
            ctx.fillStyle = stripeB;
            ctx.fill();
            ctx.clip();

            // Bold radial tent panels
            const panels = 7;
            for (let p = 0; p < panels; p++) {
              if (p % 2 !== 0) continue;
              const x0 = ox - halfW - 10 + ((halfW * 2 + 20) * p) / panels;
              const x1 = ox - halfW - 10 + ((halfW * 2 + 20) * (p + 1)) / panels;
              ctx.fillStyle = stripeA;
              ctx.beginPath();
              ctx.moveTo(ox, oy - th - 4);
              ctx.lineTo(x0, oy + 6);
              ctx.lineTo(x1, oy + 6);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();

            // Crisp dark tent outline
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 8, oy + 2);
            ctx.quadraticCurveTo(ox - halfW * 0.34, oy - th * 0.16, ox, oy - th);
            ctx.quadraticCurveTo(ox + halfW * 0.34, oy - th * 0.16, ox + halfW + 8, oy + 2);
            ctx.closePath();
            ctx.stroke();

            // Festive golden scalloped valance along bottom eaves
            const scW = 20;
            ctx.fillStyle = '#facc15';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 1.8;
            for (let sx = ox - halfW - 4; sx < ox + halfW - 4; sx += scW) {
              ctx.beginPath();
              ctx.arc(sx + scW * 0.5, oy + 2, scW * 0.5, 0, Math.PI);
              ctx.fill();
              ctx.stroke();
            }

            // Center flagpole & fluttering carnival pennant
            const wave = Math.sin(nowSec * 5.2 + ox * 0.03) * 4;
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(ox, oy - th);
            ctx.lineTo(ox, oy - th - 36);
            ctx.stroke();
            ctx.fillStyle = stripeA;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(ox, oy - th - 35);
            ctx.lineTo(ox + dir * 32, oy - th - 26 + wave);
            ctx.lineTo(ox, oy - th - 17);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'onion_dome') {
            // Fairytale ribbed palace onion dome with lotus base & golden spire finial!
            const halfW = (orn.width ?? 150) * 0.42;
            const dh = orn.height ?? 108;
            const domeColor = orn.accent ?? '#0d9488';
            const ribColor = orn.secondaryAccent ?? '#fde047';

            // Ornate drum collar
            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.6;
            ctx.fillRect(ox - halfW * 0.68, oy - 16, halfW * 1.36, 18);
            ctx.strokeRect(ox - halfW * 0.68, oy - 16, halfW * 1.36, 18);

            // Bulbous teardrop onion silhouette
            ctx.fillStyle = domeColor;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW * 0.66, oy - 14);
            ctx.bezierCurveTo(
              ox - halfW * 1.34,
              oy - dh * 0.42,
              ox - halfW * 0.65,
              oy - dh * 0.74,
              ox,
              oy - dh
            );
            ctx.bezierCurveTo(
              ox + halfW * 0.65,
              oy - dh * 0.74,
              ox + halfW * 1.34,
              oy - dh * 0.42,
              ox + halfW * 0.66,
              oy - 14
            );
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Vertical decorative golden ribs
            ctx.strokeStyle = ribColor;
            ctx.lineWidth = 2;
            for (const mult of [-0.46, 0, 0.46]) {
              ctx.beginPath();
              ctx.moveTo(ox + halfW * mult * 0.7, oy - 16);
              ctx.quadraticCurveTo(ox + halfW * mult * 1.35, oy - dh * 0.48, ox, oy - dh + 4);
              ctx.stroke();
            }

            // Golden needle spire & orb
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(ox, oy - dh);
            ctx.lineTo(ox, oy - dh - 28);
            ctx.stroke();
            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(ox, oy - dh - 14, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'neon_beacon') {
            // Retro-future synthwave neon roof arch + pulsing cyan/magenta antennae!
            const halfW = (orn.width ?? 160) * 0.44;
            const pulse = 0.65 + 0.35 * Math.sin(nowSec * 4.5 + ox * 0.04);
            const neonA = orn.accent ?? '#22d3ee';
            const neonB = orn.secondaryAccent ?? '#f43f5e';

            // Twin dark-metal rooftop gantries
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(ox - halfW * 0.7, oy + 2);
            ctx.lineTo(ox - halfW * 0.7, oy - 68);
            ctx.moveTo(ox + halfW * 0.7, oy + 2);
            ctx.lineTo(ox + halfW * 0.7, oy - 68);
            ctx.stroke();

            // Glowing holo-sign frame
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.strokeStyle = neonA;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.roundRect(ox - halfW * 0.78, oy - 54, halfW * 1.56, 36, 8);
            ctx.fill();
            ctx.stroke();

            // Glowing neon chevron waves inside sign
            ctx.strokeStyle = neonB;
            ctx.lineWidth = 3;
            ctx.globalAlpha = pulse;
            ctx.beginPath();
            const steps = 5;
            for (let i = 0; i <= steps; i++) {
              const px = ox - halfW * 0.56 + ((halfW * 1.12) * i) / steps;
              const py = oy - 36 + (i % 2 === 0 ? -7 : 7);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.globalAlpha = 1;

            // Pulsing top antenna orbs
            for (const ax of [ox - halfW * 0.7, ox + halfW * 0.7]) {
              ctx.fillStyle = ax < ox ? neonA : neonB;
              ctx.beginPath();
              ctx.arc(ax, oy - 72, 5 + pulse * 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (orn.kind === 'radio_spire') {
            // Tall skyscraper steel lattice broadcast tower with blinking red aviation light!
            const sh = orn.height ?? 116;
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - 24, oy + 2);
            ctx.lineTo(ox, oy - sh);
            ctx.lineTo(ox + 24, oy + 2);
            ctx.stroke();

            // Cross-bracing lattice rungs
            ctx.lineWidth = 1.8;
            for (let k = 1; k <= 4; k++) {
              const frac = k / 5;
              const ly = oy - sh * frac;
              const lw = 24 * (1 - frac);
              ctx.beginPath();
              ctx.moveTo(ox - lw, ly);
              ctx.lineTo(ox + lw, ly);
              ctx.stroke();
            }

            // Needle tip & blinking red aviation strobe
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox, oy - sh);
            ctx.lineTo(ox, oy - sh - 22);
            ctx.stroke();

            const blinkOn = Math.sin(nowSec * 5.2 + ox * 0.02) > -0.15;
            if (blinkOn) {
              ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
              ctx.beginPath();
              ctx.arc(ox, oy - sh - 24, 11, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = blinkOn ? '#ef4444' : '#7f1d1d';
            ctx.beginPath();
            ctx.arc(ox, oy - sh - 24, 4.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'pyramid_cap') {
            // Gleaming Golden Pharaoh Pyramidion capstone with glowing turquoise eye emblem!
            const halfW = (orn.width ?? 180) * 0.5;
            const ph = orn.height ?? 102;
            ctx.fillStyle = orn.accent ?? '#eab308';
            ctx.strokeStyle = '#713f12';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy + 2);
            ctx.lineTo(ox, oy - ph);
            ctx.lineTo(ox + halfW, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Shimmering shaded facet
            ctx.fillStyle = 'rgba(254, 249, 195, 0.35)';
            ctx.beginPath();
            ctx.moveTo(ox - halfW + 4, oy);
            ctx.lineTo(ox, oy - ph + 4);
            ctx.lineTo(ox, oy);
            ctx.closePath();
            ctx.fill();

            // Turquoise & gold Eye medallion
            const ey = oy - ph * 0.38;
            ctx.fillStyle = orn.secondaryAccent ?? '#06b6d4';
            ctx.strokeStyle = '#713f12';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(ox, ey, Math.min(24, halfW * 0.32), 11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(ox, ey, 5.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'rocket_nose') {
            // Retro Red-and-White Spaceport Rocket Nosecone, Porthole & Swept Fins!
            const halfW = Math.min(48, (orn.width ?? 140) * 0.32);
            const rh = orn.height ?? 118;
            const accent = orn.accent ?? '#dc2626';

            // Swept stabilizer side fins
            ctx.fillStyle = accent;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy - 34);
            ctx.lineTo(ox - halfW - 22, oy + 2);
            ctx.lineTo(ox - halfW + 6, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(ox + halfW, oy - 34);
            ctx.lineTo(ox + halfW + 22, oy + 2);
            ctx.lineTo(ox + halfW - 6, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Ogive white rocket fairing
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy + 2);
            ctx.quadraticCurveTo(ox - halfW, oy - rh * 0.65, ox, oy - rh);
            ctx.quadraticCurveTo(ox + halfW, oy - rh * 0.65, ox + halfW, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Crimson nosecone tip cap
            ctx.save();
            ctx.clip();
            ctx.fillStyle = accent;
            ctx.fillRect(ox - halfW - 4, oy - rh - 2, halfW * 2 + 8, rh * 0.36);
            ctx.restore();
            ctx.stroke();

            // Circular cockpit porthole
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(ox, oy - rh * 0.42, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Antenna needle
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox, oy - rh);
            ctx.lineTo(ox, oy - rh - 22);
            ctx.stroke();
          } else if (orn.kind === 'haunted_belfry') {
            // Spooky crooked Victorian Mansard roof with glowing jack-o'-lantern dormer & orbiting tiny bats!
            const halfW = (orn.width ?? 180) * 0.52;
            const hh = orn.height ?? 98;

            // Steep mansard silhouette
            ctx.fillStyle = orn.accent ?? '#2e1065';
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 6, oy + 2);
            ctx.lineTo(ox - halfW * 0.72, oy - hh * 0.62);
            ctx.lineTo(ox, oy - hh);
            ctx.lineTo(ox + halfW * 0.72, oy - hh * 0.62);
            ctx.lineTo(ox + halfW + 6, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Spooky iron widow's-walk spikes
            ctx.strokeStyle = '#18181b';
            ctx.lineWidth = 2;
            for (let sx = ox - halfW * 0.6; sx <= ox + halfW * 0.6; sx += 16) {
              ctx.beginPath();
              ctx.moveTo(sx, oy - hh * 0.62);
              ctx.lineTo(sx, oy - hh * 0.62 - 12);
              ctx.stroke();
            }

            // Glowing golden haunted attic window
            const flicker = 0.75 + 0.25 * Math.sin(nowSec * 6.5 + ox);
            ctx.fillStyle = `rgba(251, 146, 60, ${flicker.toFixed(2)})`;
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(ox, oy - hh * 0.36, 14, Math.PI, 0);
            ctx.lineTo(ox + 14, oy - hh * 0.14);
            ctx.lineTo(ox - 14, oy - hh * 0.14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Two fluttering bat silhouettes orbiting above the eaves
            ctx.fillStyle = '#09090b';
            for (let b = 0; b < 2; b++) {
              const bx = ox + Math.sin(nowSec * 2.1 + b * 3.1) * (halfW * 0.62);
              const by = oy - hh - 16 + Math.cos(nowSec * 3.4 + b * 2.0) * 9;
              const wing = Math.sin(nowSec * 14 + b * 2) * 4;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.lineTo(bx - 10, by - 4 + wing);
              ctx.lineTo(bx - 4, by + 3);
              ctx.lineTo(bx, by + 1);
              ctx.lineTo(bx + 4, by + 3);
              ctx.lineTo(bx + 10, by - 4 + wing);
              ctx.closePath();
              ctx.fill();
            }
          } else if (orn.kind === 'tiki_thatch') {
            // Shaggy layered tropical Tiki palm-frond thatch roof with carved totem crest!
            const halfW = (orn.width ?? 200) * 0.55;
            const th = orn.height ?? 94;

            ctx.fillStyle = orn.accent ?? '#ca8a04';
            ctx.strokeStyle = '#713f12';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 10, oy + 4);
            ctx.quadraticCurveTo(ox - halfW * 0.55, oy - th * 0.65, ox, oy - th);
            ctx.quadraticCurveTo(ox + halfW * 0.55, oy - th * 0.65, ox + halfW + 10, oy + 4);
            // Jagged shaggy palm thatch bottom edge
            const teeth = 12;
            for (let k = teeth; k >= 0; k--) {
              const tx = ox - halfW - 10 + ((halfW * 2 + 20) * k) / teeth;
              const ty = oy + (k % 2 === 0 ? 6 : -4);
              ctx.lineTo(tx, ty);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Layered straw courses
            ctx.strokeStyle = 'rgba(113, 63, 18, 0.42)';
            ctx.lineWidth = 2;
            for (const frac of [0.35, 0.65]) {
              const wRow = halfW * (1 - frac * 0.72);
              ctx.beginPath();
              ctx.moveTo(ox - wRow, oy - th * frac);
              ctx.lineTo(ox + wRow, oy - th * frac);
              ctx.stroke();
            }

            // Crossed bamboo ridge crest
            ctx.strokeStyle = '#a16207';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(ox - 14, oy - th - 14);
            ctx.lineTo(ox + 14, oy - th + 8);
            ctx.moveTo(ox + 14, oy - th - 14);
            ctx.lineTo(ox - 14, oy - th + 8);
            ctx.stroke();
          } else if (orn.kind === 'ice_crown') {
            // Jagged crystalline arctic ice spires shimmering in the light!
            const halfW = (orn.width ?? 180) * 0.48;
            const ih = orn.height ?? 116;
            const shards = [
              { x: -halfW * 0.7, w: 28, h: ih * 0.62 },
              { x: -halfW * 0.28, w: 34, h: ih * 0.84 },
              { x: 0, w: 42, h: ih },
              { x: halfW * 0.28, w: 34, h: ih * 0.8 },
              { x: halfW * 0.7, w: 28, h: ih * 0.58 },
            ];
            for (const sh of shards) {
              ctx.fillStyle = 'rgba(186, 230, 253, 0.92)';
              ctx.strokeStyle = '#0369a1';
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(ox + sh.x - sh.w * 0.5, oy + 2);
              ctx.lineTo(ox + sh.x, oy - sh.h);
              ctx.lineTo(ox + sh.x + sh.w * 0.5, oy + 2);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Bright specular facet
              ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
              ctx.beginPath();
              ctx.moveTo(ox + sh.x - sh.w * 0.42, oy);
              ctx.lineTo(ox + sh.x, oy - sh.h + 4);
              ctx.lineTo(ox + sh.x, oy);
              ctx.closePath();
              ctx.fill();
            }
          } else if (orn.kind === 'lava_vent') {
            // Villain Obsidian Volcano Caldera with pulsing molten magma glow & rising ash plumes!
            const halfW = Math.min(72, (orn.width ?? 160) * 0.4);
            const vh = orn.height ?? 86;
            const glow = 0.65 + 0.35 * Math.sin(nowSec * 3.8 + ox);

            // Molten magma glow halo inside caldera mouth
            const grad = ctx.createRadialGradient(ox, oy - vh, 4, ox, oy - vh, 54);
            grad.addColorStop(0, `rgba(251, 146, 60, ${(0.85 * glow).toFixed(2)})`);
            grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(ox, oy - vh, 54, 0, Math.PI * 2);
            ctx.fill();

            // Jagged obsidian volcano cone
            ctx.fillStyle = '#18181b';
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy + 2);
            ctx.lineTo(ox - halfW * 0.44, oy - vh);
            ctx.lineTo(ox + halfW * 0.44, oy - vh);
            ctx.lineTo(ox + halfW, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Glowing molten lava lip & fissures
            ctx.fillStyle = '#f97316';
            ctx.fillRect(ox - halfW * 0.42, oy - vh - 2, halfW * 0.84, 8);
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(ox - 8, oy - vh + 4);
            ctx.lineTo(ox - 18, oy - vh * 0.45);
            ctx.lineTo(ox - 10, oy - 8);
            ctx.moveTo(ox + 10, oy - vh + 4);
            ctx.lineTo(ox + 22, oy - vh * 0.35);
            ctx.stroke();

            // Floating ember sparks
            for (let e = 0; e < 3; e++) {
              const t = (nowSec * 0.9 + e * 0.33) % 1;
              ctx.fillStyle = `rgba(253, 224, 71, ${(1 - t).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(ox + Math.sin(nowSec * 3 + e * 2) * 16, oy - vh - 8 - t * 44, 3.2 * (1 - t * 0.4), 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (orn.kind === 'periscope_tower') {
            // Yellow Submarine Conning Tower with scanning brass periscope & radar!
            const cw = Math.min(92, (orn.width ?? 150) * 0.46);
            const ch = 58;
            ctx.fillStyle = orn.accent ?? '#eab308';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.roundRect(ox - cw * 0.5, oy - ch, cw, ch + 2, [14, 14, 2, 2]);
            ctx.fill();
            ctx.stroke();

            // Brass portholes on conning tower
            for (const px of [-cw * 0.22, cw * 0.22]) {
              ctx.fillStyle = '#38bdf8';
              ctx.strokeStyle = '#78350f';
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.arc(ox + px, oy - ch * 0.5, 9, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }

            // Scanning periscope mast
            const lookDir = Math.sin(nowSec * 1.4 + ox) >= 0 ? 1 : -1;
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(ox, oy - ch);
            ctx.lineTo(ox, oy - ch - 38);
            ctx.lineTo(ox + lookDir * 18, oy - ch - 38);
            ctx.stroke();
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(ox + lookDir * 20, oy - ch - 38, 5, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'pinwheel_roof') {
            // Colorful Toy-Block Stacked Roof & Giant Spinning Rainbow Pinwheel!
            const halfW = (orn.width ?? 170) * 0.44;
            const colors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e'];
            // Stepped toy-brick blocks
            ctx.fillStyle = '#3b82f6';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.4;
            ctx.fillRect(ox - halfW * 0.85, oy - 24, halfW * 1.7, 26);
            ctx.strokeRect(ox - halfW * 0.85, oy - 24, halfW * 1.7, 26);
            ctx.fillStyle = '#facc15';
            ctx.fillRect(ox - halfW * 0.45, oy - 48, halfW * 0.9, 24);
            ctx.strokeRect(ox - halfW * 0.45, oy - 48, halfW * 0.9, 24);

            // Mast & giant spinning 4-color pinwheel!
            const hubY = oy - 90;
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(ox, oy - 48);
            ctx.lineTo(ox, hubY);
            ctx.stroke();

            ctx.save();
            ctx.translate(ox, hubY);
            ctx.rotate(nowSec * (1.5 + Math.abs(wind) * 0.25));
            for (let k = 0; k < 4; k++) {
              ctx.save();
              ctx.rotate((k * Math.PI) / 2);
              ctx.fillStyle = colors[k];
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(34, -8);
              ctx.lineTo(26, 20);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          } else if (orn.kind === 'mushroom_cap') {
            // Giant Spotted Fairy Toadstool Dome Roof!
            const halfW = (orn.width ?? 220) * 0.5;
            const capH = orn.height ?? 92;
            const primary = orn.accent ?? '#dc2626';
            const spotCol = orn.secondaryAccent ?? '#fef3c7';
            // Creamy pleated mushroom gill underside
            ctx.fillStyle = '#fde68a';
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.ellipse(ox, oy - 3, halfW * 0.94, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            // Plump domed red/violet mushroom cap
            ctx.fillStyle = primary;
            ctx.strokeStyle = '#450a0a';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy - 4);
            ctx.bezierCurveTo(ox - halfW * 1.02, oy - capH * 1.15, ox + halfW * 1.02, oy - capH * 1.15, ox + halfW, oy - 4);
            ctx.quadraticCurveTo(ox, oy + 6, ox - halfW, oy - 4);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Playful cream toadstool polka spots
            ctx.fillStyle = spotCol;
            const spots = [
              { dx: -0.48, dy: -0.34, r: 12 },
              { dx: -0.16, dy: -0.68, r: 15 },
              { dx: 0.24, dy: -0.58, r: 13 },
              { dx: 0.52, dy: -0.3, r: 10 },
              { dx: 0.02, dy: -0.32, r: 11 },
            ];
            for (const sp of spots) {
              ctx.beginPath();
              ctx.arc(ox + halfW * sp.dx, oy + capH * sp.dy, sp.r, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (orn.kind === 'pirate_mast') {
            // Towering Wooden Pirate Ship Mast, Crow's Nest & Billowing Jolly-Roger Flag!
            const mastH = orn.height ?? 116;
            const halfW = (orn.width ?? 140) * 0.45;
            const flagCol = orn.accent ?? '#1e293b';
            const skullCol = orn.secondaryAccent ?? '#f8fafc';
            // Timber mast & yardarm
            ctx.fillStyle = '#78350f';
            ctx.strokeStyle = '#291509';
            ctx.lineWidth = 2.4;
            ctx.fillRect(ox - 6, oy - mastH, 12, mastH + 2);
            ctx.strokeRect(ox - 6, oy - mastH, 12, mastH + 2);
            ctx.fillRect(ox - halfW * 0.85, oy - mastH * 0.56, halfW * 1.7, 9);
            ctx.strokeRect(ox - halfW * 0.85, oy - mastH * 0.56, halfW * 1.7, 9);
            // Crow's nest wooden basket
            ctx.fillStyle = '#92400e';
            ctx.beginPath();
            ctx.roundRect(ox - 24, oy - mastH * 0.72, 48, 20, 4);
            ctx.fill();
            ctx.stroke();
            // Billowing pirate flag with cartoon skull emblem
            const wave = Math.sin(nowSec * 3.8 + ox) * 6;
            ctx.fillStyle = flagCol;
            ctx.strokeStyle = '#09090b';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ox + flagDir * 4, oy - mastH + 2);
            ctx.quadraticCurveTo(ox + flagDir * 40, oy - mastH - 6 + wave, ox + flagDir * 78, oy - mastH + 6 + wave);
            ctx.lineTo(ox + flagDir * 72, oy - mastH + 40 + wave);
            ctx.quadraticCurveTo(ox + flagDir * 38, oy - mastH + 34, ox + flagDir * 4, oy - mastH + 42);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Skull dot & crossbones mark
            const sx = ox + flagDir * 38;
            const sy = oy - mastH + 22 + wave * 0.45;
            ctx.fillStyle = skullCol;
            ctx.beginPath();
            ctx.arc(sx, sy - 2, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(sx - 4, sy + 4, 8, 4);
          } else if (orn.kind === 'mech_crest') {
            // Giant Armored Mecha-Hangar Head Crest with Glowing Scanning Visor & Golden V-Fin!
            const cw = orn.width ?? 140;
            const ch = orn.height ?? 84;
            const primary = orn.accent ?? '#eab308';
            const darkCol = orn.secondaryAccent ?? '#18181b';
            // Armored steel helmet dome
            ctx.fillStyle = '#475569';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(ox - cw * 0.44, oy + 2);
            ctx.lineTo(ox - cw * 0.34, oy - ch * 0.68);
            ctx.lineTo(ox + cw * 0.34, oy - ch * 0.68);
            ctx.lineTo(ox + cw * 0.44, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Glowing visor slit + sweeping cyan scanner eye
            ctx.fillStyle = darkCol;
            ctx.fillRect(ox - cw * 0.3, oy - ch * 0.46, cw * 0.6, 16);
            const scanX = ox + Math.sin(nowSec * 3.1 + ox) * (cw * 0.2);
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(scanX, oy - ch * 0.46 + 8, 6, 0, Math.PI * 2);
            ctx.fill();
            // Iconic giant V-fin antenna horn!
            ctx.fillStyle = primary;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ox, oy - ch * 0.56);
            ctx.lineTo(ox - cw * 0.56, oy - ch * 1.04);
            ctx.lineTo(ox - cw * 0.46, oy - ch * 0.72);
            ctx.lineTo(ox, oy - ch * 0.44);
            ctx.lineTo(ox + cw * 0.46, oy - ch * 0.72);
            ctx.lineTo(ox + cw * 0.56, oy - ch * 1.04);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'sun_altar') {
            // Carved Emerald-Jade Mayan Temple Summit Altar & Radiant Spinning Sun Disc!
            const halfW = (orn.width ?? 180) * 0.46;
            const sh = orn.height ?? 86;
            const jade = orn.accent ?? '#047857';
            const gold = orn.secondaryAccent ?? '#facc15';
            // Stepped jade temple pedestal
            ctx.fillStyle = jade;
            ctx.strokeStyle = '#064e3b';
            ctx.lineWidth = 2.4;
            ctx.fillRect(ox - halfW * 0.9, oy - 24, halfW * 1.8, 26);
            ctx.strokeRect(ox - halfW * 0.9, oy - 24, halfW * 1.8, 26);
            ctx.fillRect(ox - halfW * 0.54, oy - 44, halfW * 1.08, 20);
            ctx.strokeRect(ox - halfW * 0.54, oy - 44, halfW * 1.08, 20);
            // Glowing rotating golden sun disc
            const discY = oy - sh * 0.8;
            ctx.save();
            ctx.translate(ox, discY);
            ctx.rotate(nowSec * 0.45);
            ctx.fillStyle = gold;
            ctx.strokeStyle = '#854d0e';
            ctx.lineWidth = 2.2;
            for (let k = 0; k < 8; k++) {
              ctx.save();
              ctx.rotate((k * Math.PI) / 4);
              ctx.beginPath();
              ctx.moveTo(-6, -18);
              ctx.lineTo(0, -34);
              ctx.lineTo(6, -18);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            ctx.beginPath();
            ctx.arc(0, 0, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#065f46';
            ctx.beginPath();
            ctx.arc(0, 0, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (orn.kind === 'flying_buttress') {
            // Sweeping Gothic limestone flying buttress arch leaning outward from stepped facade!
            const outDir = Math.sign(ox || dir) || 1;
            const bw = Math.abs(orn.width ?? 76);
            const bh = orn.height ?? 98;
            const stoneFill = orn.accent ?? '#94a3b8';
            const trimCol = orn.secondaryAccent ?? '#475569';
            const innerX = ox - outDir * bw * 0.42;
            const outerX = ox + outDir * bw * 0.48;

            // Outer vertical buttress pier + pointed Gothic pinnacle finial
            ctx.fillStyle = stoneFill;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.roundRect(outerX - 10, oy - bh * 0.56, 20, bh * 0.58, 3);
            ctx.fill();
            ctx.stroke();

            // Pointed carved stone pinnacle cap on outer pier
            ctx.fillStyle = trimCol;
            ctx.beginPath();
            ctx.moveTo(outerX - 12, oy - bh * 0.56);
            ctx.lineTo(outerX, oy - bh * 0.92);
            ctx.lineTo(outerX + 12, oy - bh * 0.56);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Sweeping arched stone flyer strut connecting upper wall down to outer pier
            ctx.fillStyle = stoneFill;
            ctx.beginPath();
            ctx.moveTo(innerX, oy - bh * 0.94);
            ctx.quadraticCurveTo((innerX + outerX) * 0.5, oy - bh * 0.88, outerX, oy - bh * 0.46);
            ctx.lineTo(outerX, oy - bh * 0.28);
            ctx.quadraticCurveTo((innerX + outerX) * 0.5, oy - bh * 0.66, innerX, oy - bh * 0.72);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'rose_window') {
            // Luminous stained-glass Gothic Rose Window medallion with stone tracery spokes!
            const r = orn.radius ?? 34;
            const glow = 0.22 + 0.08 * Math.sin(nowSec * 2.4 + ox * 0.05);

            // Warm sunlit glow behind the stained glass
            ctx.fillStyle = `rgba(253, 224, 71, ${glow.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(ox, oy, r + 9, 0, Math.PI * 2);
            ctx.fill();

            // Carved stone outer surround ring
            ctx.fillStyle = '#334155';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(ox, oy, r + 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Radiant stained-glass jewel petals (12 segments)
            const jewelPalette = ['#e11d48', '#2563eb', '#f59e0b', '#059669', '#7c3aed', '#0284c7'];
            const petals = 12;
            for (let p = 0; p < petals; p++) {
              const a0 = (p / petals) * Math.PI * 2;
              const a1 = ((p + 1) / petals) * Math.PI * 2;
              ctx.fillStyle = jewelPalette[p % jewelPalette.length];
              ctx.beginPath();
              ctx.moveTo(ox, oy);
              ctx.arc(ox, oy, r, a0, a1);
              ctx.closePath();
              ctx.fill();
            }

            // Stone wheel tracery mullions & concentric trefoil rings
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.arc(ox, oy, r, 0, Math.PI * 2);
            ctx.arc(ox, oy, r * 0.56, 0, Math.PI * 2);
            for (let p = 0; p < petals; p++) {
              const a = (p / petals) * Math.PI * 2;
              ctx.moveTo(ox, oy);
              ctx.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
            }
            ctx.stroke();

            // Glowing golden sunburst center medallion
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(ox, oy, r * 0.24, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'balcony_railing') {
            // Ornate wrought-iron / sculpted balustrade terrace railing with corner finials!
            const halfW = (orn.width ?? 120) * 0.5;
            const rh = orn.height ?? 24;
            const railCol = orn.accent ?? '#334155';
            const finialCol = orn.secondaryAccent ?? '#f59e0b';

            // Top & bottom horizontal rails
            ctx.strokeStyle = railCol;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy - rh);
            ctx.lineTo(ox + halfW, oy - rh);
            ctx.moveTo(ox - halfW, oy - 3);
            ctx.lineTo(ox + halfW, oy - 3);
            ctx.stroke();

            // Baluster spindles & filigree arches
            ctx.lineWidth = 2;
            const step = 14;
            for (let bx = ox - halfW + 7; bx <= ox + halfW - 7; bx += step) {
              ctx.beginPath();
              ctx.moveTo(bx, oy - 3);
              ctx.lineTo(bx, oy - rh);
              ctx.stroke();
            }
            // Corner stone/brass newel posts with golden urn finials
            ctx.fillStyle = railCol;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.8;
            for (const px of [ox - halfW, ox + halfW]) {
              ctx.fillRect(px - 4, oy - rh - 3, 8, rh + 3);
              ctx.strokeRect(px - 4, oy - rh - 3, 8, rh + 3);
              ctx.fillStyle = finialCol;
              ctx.beginPath();
              ctx.arc(px, oy - rh - 6, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = railCol;
            }
          } else if (orn.kind === 'deco_fin') {
            // Sleek Art-Deco stepped obsidian & brushed-gold setback pinnacle wing fin!
            const fw = orn.width ?? 42;
            const fh = orn.height ?? 68;
            const bodyCol = orn.accent ?? '#1e293b';
            const goldCol = orn.secondaryAccent ?? '#f59e0b';

            ctx.fillStyle = bodyCol;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ox - fw * 0.5, oy + 2);
            ctx.lineTo(ox - fw * 0.42, oy - fh * 0.46);
            ctx.lineTo(ox - fw * 0.22, oy - fh * 0.56);
            ctx.lineTo(ox - fw * 0.16, oy - fh * 0.82);
            ctx.lineTo(ox, oy - fh);
            ctx.lineTo(ox + fw * 0.16, oy - fh * 0.82);
            ctx.lineTo(ox + fw * 0.22, oy - fh * 0.56);
            ctx.lineTo(ox + fw * 0.42, oy - fh * 0.46);
            ctx.lineTo(ox + fw * 0.5, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Gilded Art-Deco vertical flutes
            ctx.strokeStyle = goldCol;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ox, oy - fh + 6);
            ctx.lineTo(ox, oy - 3);
            ctx.moveTo(ox - fw * 0.24, oy - fh * 0.5);
            ctx.lineTo(ox - fw * 0.24, oy - 3);
            ctx.moveTo(ox + fw * 0.24, oy - fh * 0.5);
            ctx.lineTo(ox + fw * 0.24, oy - 3);
            ctx.stroke();
          } else if (orn.kind === 'arch_portico') {
            // Monumental grand-entrance vaulted stone arch portico rising upward from floor baseline `oy`!
            const halfW = (orn.width ?? 164) * 0.5;
            const ah = orn.height ?? 92;
            const topY = oy - ah;
            const stoneCol = orn.accent ?? '#cbd5e1';
            const trimCol = orn.secondaryAccent ?? '#f59e0b';
            const archR = Math.min(halfW * 0.68, ah * 0.46);
            const springY = topY + archR + 10;

            // Recessed archway depth shadow inside portico
            ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
            ctx.beginPath();
            ctx.moveTo(ox - archR, oy);
            ctx.lineTo(ox - archR, springY);
            ctx.arc(ox, springY, archR, Math.PI, 0);
            ctx.lineTo(ox + archR, oy);
            ctx.closePath();
            ctx.fill();

            // Carved arch voussoir stone ring
            ctx.strokeStyle = stoneCol;
            ctx.lineWidth = 8.5;
            ctx.beginPath();
            ctx.arc(ox, springY, archR + 3, Math.PI, 0);
            ctx.stroke();
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(ox, springY, archR + 7.5, Math.PI, 0);
            ctx.stroke();

            // Carved central keystone crowning the arch
            ctx.fillStyle = trimCol;
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ox - 8, topY + 2);
            ctx.lineTo(ox + 8, topY + 2);
            ctx.lineTo(ox + 5, topY + 16);
            ctx.lineTo(ox - 5, topY + 16);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (orn.kind === 'hanging_waterfall') {
            // Sparkling turquoise Hanging Gardens terrace waterfall ribbon with animated foam streaks & mist!
            const ww = orn.width ?? 34;
            const wh = orn.height ?? 160;
            const wfGrad = ctx.createLinearGradient(ox, oy, ox, oy + wh);
            wfGrad.addColorStop(0, 'rgba(224, 242, 254, 0.94)');
            wfGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.82)');
            wfGrad.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
            ctx.fillStyle = wfGrad;
            ctx.beginPath();
            ctx.roundRect(ox - ww * 0.5, oy, ww, wh, 8);
            ctx.fill();

            // Racing white foam streaks
            ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
            for (let i = 0; i < 5; i++) {
              const fy = oy + ((nowSec * 125 + i * (wh / 5)) % Math.max(24, wh - 22));
              ctx.fillRect(ox - ww * 0.32 + (i % 3) * (ww * 0.26), fy, 4.5, 20);
            }
            // Foaming splash cloud at terrace basin
            const pulse = Math.sin(nowSec * 5.8 + ox) * 2.8;
            ctx.fillStyle = 'rgba(224, 242, 254, 0.88)';
            ctx.beginPath();
            ctx.arc(ox - ww * 0.3, oy + wh - 2, 12 + pulse * 0.4, 0, Math.PI * 2);
            ctx.arc(ox + ww * 0.25, oy + wh - 3, 13 - pulse * 0.4, 0, Math.PI * 2);
            ctx.fill();
          } else if (orn.kind === 'mansard_dormer') {
            // Grand Parisian Belle-Epoque oxidized verdigris-copper Mansard roof with gilded dormers & cresting!
            const halfW = (orn.width ?? 220) * 0.5;
            const mh = orn.height ?? 88;
            const roofCol = orn.accent ?? '#1f7a6e';
            const goldCol = orn.secondaryAccent ?? '#f59e0b';

            // Curved convex mansard trapezoidal silhouette
            ctx.fillStyle = roofCol;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW - 6, oy + 2);
            ctx.quadraticCurveTo(ox - halfW * 0.88, oy - mh * 0.56, ox - halfW * 0.62, oy - mh);
            ctx.lineTo(ox + halfW * 0.62, oy - mh);
            ctx.quadraticCurveTo(ox + halfW * 0.88, oy - mh * 0.56, ox + halfW + 6, oy + 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Standing copper seam ribs
            ctx.strokeStyle = 'rgba(204, 251, 241, 0.28)';
            ctx.lineWidth = 1.8;
            for (let t = -0.5; t <= 0.5; t += 0.25) {
              ctx.beginPath();
              ctx.moveTo(ox + halfW * t * 1.4, oy);
              ctx.lineTo(ox + halfW * t * 1.15, oy - mh + 3);
              ctx.stroke();
            }

            // Gilded rooftop iron cresting crown rail
            ctx.strokeStyle = goldCol;
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(ox - halfW * 0.62, oy - mh);
            ctx.lineTo(ox + halfW * 0.62, oy - mh);
            ctx.moveTo(ox - halfW * 0.62, oy - mh - 12);
            ctx.lineTo(ox + halfW * 0.62, oy - mh - 12);
            ctx.stroke();
            for (let cx = ox - halfW * 0.54; cx <= ox + halfW * 0.54; cx += 18) {
              ctx.beginPath();
              ctx.moveTo(cx, oy - mh);
              ctx.lineTo(cx, oy - mh - 14);
              ctx.stroke();
            }

            // Warm lit bullseye / arched dormer windows across the mansard face!
            const dormerXs = halfW > 110 ? [-halfW * 0.36, 0, halfW * 0.36] : [0];
            for (const dx of dormerXs) {
              const dy = oy - mh * 0.44;
              ctx.fillStyle = '#fef3c7';
              ctx.strokeStyle = goldCol;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(ox + dx, dy, Math.min(16, mh * 0.22), 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(ox + dx - 12, dy);
              ctx.lineTo(ox + dx + 12, dy);
              ctx.moveTo(ox + dx, dy - 12);
              ctx.lineTo(ox + dx, dy + 12);
              ctx.stroke();
            }
          } else if (orn.kind === 'lantern_garland') {
            // Gently swaying catenary festoon wire draped with glowing lanterns!
            const halfW = (orn.width ?? 220) * 0.5;
            const sag = 24 + Math.sin(nowSec * 2.2 + ox * 0.02) * 3;
            const lanCol = orn.accent ?? '#ef4444';
            const glowCol = orn.secondaryAccent ?? '#fde047';

            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ox - halfW, oy + 4);
            ctx.quadraticCurveTo(ox, oy + 4 + sag * 2, ox + halfW, oy + 4);
            ctx.stroke();

            const count = Math.max(4, Math.min(7, Math.round((halfW * 2) / 42)));
            for (let i = 1; i < count; i++) {
              const t = i / count;
              const lx = ox - halfW + halfW * 2 * t;
              const ly = oy + 4 + 4 * sag * t * (1 - t);
              const swayL = Math.sin(nowSec * 3.1 + i * 1.1) * 2.5;
              ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
              ctx.beginPath();
              ctx.arc(lx + swayL, ly + 10, 12, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = i % 2 === 0 ? glowCol : lanCol;
              ctx.strokeStyle = '#1e293b';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(lx + swayL, ly + 10, 6.5, 8.5, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          } else if (orn.kind === 'bell_belfry') {
            // Soaring Gothic Cathedral stone belfry arch with swaying bronze bell & golden cross spire!
            const halfW = (orn.width ?? 140) * 0.5;
            const bh = orn.height ?? 116;
            const stoneCol = orn.accent ?? '#475569';
            const goldCol = orn.secondaryAccent ?? '#f59e0b';

            // Twin stone belfry piers
            ctx.fillStyle = stoneCol;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.6;
            ctx.fillRect(ox - halfW * 0.72, oy - bh * 0.54, 18, bh * 0.56);
            ctx.strokeRect(ox - halfW * 0.72, oy - bh * 0.54, 18, bh * 0.56);
            ctx.fillRect(ox + halfW * 0.72 - 18, oy - bh * 0.54, 18, bh * 0.56);
            ctx.strokeRect(ox + halfW * 0.72 - 18, oy - bh * 0.54, 18, bh * 0.56);

            // Steep Gothic pointed gable spire above belfry arch
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.moveTo(ox - halfW * 0.84, oy - bh * 0.5);
            ctx.lineTo(ox, oy - bh);
            ctx.lineTo(ox + halfW * 0.84, oy - bh * 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Golden cross finial atop the gothic spire
            ctx.strokeStyle = goldCol;
            ctx.lineWidth = 3.4;
            ctx.beginPath();
            ctx.moveTo(ox, oy - bh);
            ctx.lineTo(ox, oy - bh - 26);
            ctx.moveTo(ox - 9, oy - bh - 17);
            ctx.lineTo(ox + 9, oy - bh - 17);
            ctx.stroke();

            // Gently swaying golden cathedral bell inside the open belfry arch!
            const swing = Math.sin(nowSec * 1.9 + ox * 0.03) * 0.14;
            ctx.save();
            ctx.translate(ox, oy - bh * 0.46);
            ctx.rotate(swing);
            ctx.fillStyle = goldCol;
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-7, 0);
            ctx.lineTo(7, 0);
            ctx.quadraticCurveTo(10, 16, 17, 26);
            ctx.lineTo(-17, 26);
            ctx.quadraticCurveTo(-10, 16, -7, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#78350f';
            ctx.beginPath();
            ctx.arc(0, 28, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // 2. Interior cozy room wallpaper silhouettes + 3D cutaway architectural detailing — ONLY drawn inside surviving enclosed bays!
      //    Prevents leaving a floating ghost outline of a house once it is destroyed.
      if (spec.wallpaperTint) {
        ctx.fillStyle = spec.wallpaperTint;
      } else if (h.mapId === 'pagoda') {
        ctx.fillStyle = h.team === 'left' ? 'rgba(254, 243, 199, 0.44)' : 'rgba(224, 242, 254, 0.44)';
      } else if (h.mapId === 'observatory') {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
      } else if (h.mapId === 'galleon') {
        ctx.fillStyle = 'rgba(120, 68, 36, 0.28)';
      } else if (h.mapId === 'citadel') {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.36)';
      } else {
        ctx.fillStyle = h.team === 'left' ? 'rgba(255, 244, 228, 0.38)' : 'rgba(232, 242, 252, 0.38)';
      }
      const baseWallpaperFill = ctx.fillStyle;
      const isGothicArch =
        h.mapId === 'grand_cathedral' ||
        h.mapId === 'citadel' ||
        h.mapId === 'colossal_citadel' ||
        spec.wallpaperPattern === 'brick_interior';
      const isClassicalArch =
        h.mapId === 'hanging_gardens' ||
        h.mapId === 'clockwork_opera' ||
        h.mapId === 'grand_palace' ||
        h.mapId === 'mansion' ||
        spec.wallpaperPattern === 'stripes';
      const isDecoArch =
        h.mapId === 'titan_skyscraper' ||
        h.mapId === 'mega_skyscraper' ||
        h.mapId === 'observatory' ||
        spec.wallpaperPattern === 'chevron' ||
        spec.wallpaperPattern === 'grid_tile';
      const isTimberArch =
        h.mapId === 'treehouse' ||
        h.mapId === 'pagoda' ||
        h.mapId === 'galleon' ||
        spec.wallpaperPattern === 'wood_paneling';

      const drawPatternedWallpaperRect = (
        targetCtx: CanvasRenderingContext2D,
        left: number,
        top: number,
        width: number,
        height: number,
        includeMicroPatterns: boolean
      ) => {
        targetCtx.fillStyle = baseWallpaperFill;
        targetCtx.fillRect(left, top, width, height);
        if (width < 22 || height < 24) return;
        const right = left + width;
        const bottom = top + height;
        const pat = spec.wallpaperPattern;

        if (includeMicroPatterns && pat && pat !== 'solid') {
          if (pat === 'stripes') {
            targetCtx.fillStyle = 'rgba(15, 23, 42, 0.055)';
            for (let sx = Math.floor(left / 20) * 20; sx < right; sx += 20) {
              const x0 = sx < left ? left : sx;
              const x1 = sx + 8 > right ? right : sx + 8;
              if (x1 > x0) targetCtx.fillRect(x0, top, x1 - x0, height);
            }
          } else if (pat === 'wood_paneling') {
            targetCtx.strokeStyle = 'rgba(120, 53, 15, 0.14)';
            targetCtx.lineWidth = 1.6;
            targetCtx.beginPath();
            for (let sx = Math.ceil(left / 22) * 22; sx < right; sx += 22) {
              targetCtx.moveTo(sx, top);
              targetCtx.lineTo(sx, bottom);
            }
            targetCtx.stroke();
            targetCtx.fillStyle = 'rgba(120, 53, 15, 0.1)';
            targetCtx.fillRect(left, top + height * 0.68, width, height * 0.32);
          } else if (pat === 'polka') {
            targetCtx.fillStyle = 'rgba(236, 72, 153, 0.13)';
            targetCtx.beginPath();
            for (let py = Math.floor(top / 24) * 24 + 10; py < bottom - 4; py += 24) {
              if (py < top + 4) continue;
              for (let px = Math.floor(left / 24) * 24 + 10; px < right - 4; px += 24) {
                if (px < left + 4) continue;
                targetCtx.moveTo(px + 3.6, py);
                targetCtx.arc(px, py, 3.6, 0, Math.PI * 2);
              }
            }
            targetCtx.fill();
          } else if (pat === 'grid_tile') {
            targetCtx.strokeStyle = 'rgba(14, 116, 144, 0.14)';
            targetCtx.lineWidth = 1.2;
            targetCtx.beginPath();
            for (let gx = Math.ceil(left / 24) * 24; gx < right; gx += 24) {
              targetCtx.moveTo(gx, top);
              targetCtx.lineTo(gx, bottom);
            }
            for (let gy = Math.ceil(top / 24) * 24; gy < bottom; gy += 24) {
              targetCtx.moveTo(left, gy);
              targetCtx.lineTo(right, gy);
            }
            targetCtx.stroke();
          } else if (pat === 'brick_interior') {
            targetCtx.strokeStyle = 'rgba(71, 85, 105, 0.14)';
            targetCtx.lineWidth = 1.2;
            targetCtx.beginPath();
            let row = 0;
            for (let by = Math.ceil(top / 16) * 16; by < bottom; by += 16) {
              targetCtx.moveTo(left, by);
              targetCtx.lineTo(right, by);
              const off = (row++ % 2) * 16;
              const yEnd = by + 16 > bottom ? bottom : by + 16;
              for (let bx = Math.ceil((left - off) / 32) * 32 + off; bx < right; bx += 32) {
                if (bx <= left) continue;
                targetCtx.moveTo(bx, by);
                targetCtx.lineTo(bx, yEnd);
              }
            }
            targetCtx.stroke();
          } else if (pat === 'starry') {
            targetCtx.fillStyle = 'rgba(124, 58, 237, 0.18)';
            targetCtx.beginPath();
            for (let py = Math.floor(top / 28) * 28 + 12; py < bottom - 4; py += 28) {
              if (py < top + 4) continue;
              const rowShift = ((Math.round((py - 12) / 28) & 1) === 1 ? 14 : 0);
              for (let px = Math.floor(left / 30) * 30 + rowShift; px < right - 4; px += 30) {
                if (px < left + 4) continue;
                targetCtx.moveTo(px, py - 4);
                targetCtx.lineTo(px + 3, py);
                targetCtx.lineTo(px, py + 4);
                targetCtx.lineTo(px - 3, py);
                targetCtx.closePath();
              }
            }
            targetCtx.fill();
          } else if (pat === 'chevron') {
            targetCtx.strokeStyle = 'rgba(180, 83, 9, 0.16)';
            targetCtx.lineWidth = 1.6;
            targetCtx.beginPath();
            for (let cy = Math.floor(top / 22) * 22 + 8; cy < bottom - 5; cy += 22) {
              if (cy < top + 5) continue;
              for (let cx = Math.floor(left / 24) * 24; cx + 24 <= right; cx += 24) {
                if (cx < left) continue;
                targetCtx.moveTo(cx, cy + 5);
                targetCtx.lineTo(cx + 12, cy - 5);
                targetCtx.lineTo(cx + 24, cy + 5);
              }
            }
            targetCtx.stroke();
          }
        }

        // 3D Dollhouse Cutaway Interior Ambient Occlusion (2 fast flat bands — ZERO per-room createLinearGradient!)
        const aoH = Math.min(28, height * 0.32);
        targetCtx.fillStyle = 'rgba(15, 23, 42, 0.17)';
        targetCtx.fillRect(left, top, width, aoH * 0.45);
        targetCtx.fillStyle = 'rgba(15, 23, 42, 0.08)';
        targetCtx.fillRect(left, top + aoH * 0.45, width, aoH * 0.55);

        targetCtx.fillStyle = 'rgba(15, 23, 42, 0.11)';
        targetCtx.fillRect(left, top, 7, height);
        targetCtx.fillRect(right - 7, top, 7, height);
        targetCtx.fillRect(left, bottom - 8, width, 8);

        // Style-matched architectural interior vaulting, arches & knee-braces!
        if (width >= 58 && height >= 54) {
          const cx = left + width * 0.5;
          if (isGothicArch) {
            targetCtx.fillStyle = 'rgba(30, 41, 59, 0.14)';
            targetCtx.beginPath();
            targetCtx.moveTo(left, top);
            targetCtx.lineTo(right, top);
            targetCtx.lineTo(right, top + 28);
            targetCtx.quadraticCurveTo(left + width * 0.72, top + 4, cx, top + 2);
            targetCtx.quadraticCurveTo(left + width * 0.28, top + 4, left, top + 28);
            targetCtx.closePath();
            targetCtx.fill();
            targetCtx.strokeStyle = 'rgba(51, 65, 85, 0.32)';
            targetCtx.lineWidth = 2;
            targetCtx.beginPath();
            targetCtx.moveTo(left + 4, top + 28);
            targetCtx.quadraticCurveTo(left + width * 0.28, top + 4, cx, top + 3);
            targetCtx.quadraticCurveTo(left + width * 0.72, top + 4, right - 4, top + 28);
            targetCtx.stroke();
          } else if (isClassicalArch) {
            const archDrop = Math.min(26, height * 0.26);
            targetCtx.fillStyle = 'rgba(120, 53, 15, 0.1)';
            targetCtx.beginPath();
            targetCtx.moveTo(left, top);
            targetCtx.lineTo(right, top);
            targetCtx.lineTo(right, top + archDrop);
            targetCtx.quadraticCurveTo(cx, top - 4, left, top + archDrop);
            targetCtx.closePath();
            targetCtx.fill();
            targetCtx.strokeStyle = 'rgba(217, 119, 6, 0.32)';
            targetCtx.lineWidth = 2;
            targetCtx.beginPath();
            targetCtx.moveTo(left + 4, top + archDrop);
            targetCtx.quadraticCurveTo(cx, top - 3, right - 4, top + archDrop);
            targetCtx.stroke();
          } else if (isDecoArch) {
            targetCtx.strokeStyle = 'rgba(217, 119, 6, 0.36)';
            targetCtx.lineWidth = 2;
            targetCtx.beginPath();
            targetCtx.moveTo(left + 4, top + 22);
            targetCtx.lineTo(left + 12, top + 22);
            targetCtx.lineTo(left + 12, top + 12);
            targetCtx.lineTo(left + 24, top + 12);
            targetCtx.lineTo(left + 24, top + 4);
            targetCtx.moveTo(right - 4, top + 22);
            targetCtx.lineTo(right - 12, top + 22);
            targetCtx.lineTo(right - 12, top + 12);
            targetCtx.lineTo(right - 24, top + 12);
            targetCtx.lineTo(right - 24, top + 4);
            targetCtx.stroke();
          } else if (isTimberArch) {
            targetCtx.strokeStyle = 'rgba(92, 52, 21, 0.36)';
            targetCtx.lineWidth = 3.5;
            targetCtx.beginPath();
            targetCtx.moveTo(left + 4, top + 24);
            targetCtx.lineTo(left + 24, top + 4);
            targetCtx.moveTo(right - 4, top + 24);
            targetCtx.lineTo(right - 24, top + 4);
            targetCtx.stroke();
          }

          // Deterministic interior storytelling details (arched backdrop windows, staircases, chandeliers, paintings)
          const bayHash = Math.abs(
            Math.imul(Math.round(left / 24) + 17, 73856093) ^ Math.imul(Math.round(top / 24) + 31, 19349663)
          );
          const featureSlot = bayHash % 5;
          if (width >= 76 && height >= 68) {
            if (featureSlot === 0 || featureSlot === 3) {
              const winW = Math.min(34, width * 0.32);
              const winH = Math.min(44, height * 0.46);
              const wy = top + height * 0.22;
              targetCtx.fillStyle =
                h.mapId === 'grand_cathedral' ? 'rgba(147, 197, 253, 0.36)' : 'rgba(254, 243, 199, 0.44)';
              targetCtx.strokeStyle = 'rgba(51, 65, 85, 0.34)';
              targetCtx.lineWidth = 1.8;
              targetCtx.beginPath();
              targetCtx.moveTo(cx - winW * 0.5, wy + winH);
              targetCtx.lineTo(cx - winW * 0.5, wy + winW * 0.45);
              targetCtx.arc(cx, wy + winW * 0.45, winW * 0.5, Math.PI, 0);
              targetCtx.lineTo(cx + winW * 0.5, wy + winH);
              targetCtx.closePath();
              targetCtx.fill();
              targetCtx.stroke();
              targetCtx.beginPath();
              targetCtx.moveTo(cx, wy + 2);
              targetCtx.lineTo(cx, wy + winH);
              targetCtx.moveTo(cx - winW * 0.5, wy + winH * 0.56);
              targetCtx.lineTo(cx + winW * 0.5, wy + winH * 0.56);
              targetCtx.stroke();
            } else if (featureSlot === 1 && width >= 92) {
              const flipS = (bayHash & 8) === 0 ? 1 : -1;
              const x0 = flipS > 0 ? left + 14 : right - 14;
              const x1 = flipS > 0 ? right - 14 : left + 14;
              const y0 = bottom - 6;
              const y1 = top + 14;
              targetCtx.strokeStyle = 'rgba(71, 52, 36, 0.28)';
              targetCtx.lineWidth = 3.2;
              targetCtx.beginPath();
              targetCtx.moveTo(x0, y0);
              targetCtx.lineTo(x1, y1);
              targetCtx.moveTo(x0, y0 - 14);
              targetCtx.lineTo(x1, y1 - 14);
              targetCtx.stroke();
              targetCtx.lineWidth = 1.4;
              targetCtx.beginPath();
              const steps = 6;
              for (let s = 1; s < steps; s++) {
                const t = s / steps;
                const sx = x0 + (x1 - x0) * t;
                const sy = y0 + (y1 - y0) * t;
                targetCtx.moveTo(sx, sy);
                targetCtx.lineTo(sx, sy - 14);
              }
              targetCtx.stroke();
            } else if (featureSlot === 2) {
              const drop = Math.min(24, height * 0.24);
              targetCtx.fillStyle = 'rgba(253, 224, 71, 0.22)';
              targetCtx.beginPath();
              targetCtx.arc(cx, top + drop + 4, 22, 0, Math.PI * 2);
              targetCtx.fill();
              targetCtx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
              targetCtx.lineWidth = 1.8;
              targetCtx.beginPath();
              targetCtx.moveTo(cx, top);
              targetCtx.lineTo(cx, top + drop);
              targetCtx.moveTo(cx - 13, top + drop);
              targetCtx.quadraticCurveTo(cx, top + drop + 6, cx + 13, top + drop);
              targetCtx.stroke();
              targetCtx.fillStyle = 'rgba(254, 240, 138, 0.85)';
              targetCtx.beginPath();
              targetCtx.arc(cx - 12, top + drop - 2, 2.5, 0, Math.PI * 2);
              targetCtx.moveTo(cx + 2.8, top + drop - 1);
              targetCtx.arc(cx, top + drop - 1, 2.8, 0, Math.PI * 2);
              targetCtx.moveTo(cx + 14.5, top + drop - 2);
              targetCtx.arc(cx + 12, top + drop - 2, 2.5, 0, Math.PI * 2);
              targetCtx.fill();
            } else if (featureSlot === 4) {
              const fw = Math.min(34, width * 0.34);
              const fh = Math.min(24, height * 0.26);
              const fy = top + height * 0.3;
              targetCtx.fillStyle = 'rgba(180, 83, 9, 0.25)';
              targetCtx.strokeStyle = 'rgba(120, 53, 15, 0.38)';
              targetCtx.lineWidth = 2;
              targetCtx.fillRect(cx - fw * 0.5, fy, fw, fh);
              targetCtx.strokeRect(cx - fw * 0.5, fy, fw, fh);
              targetCtx.fillStyle = 'rgba(56, 189, 248, 0.22)';
              targetCtx.fillRect(cx - fw * 0.5 + 3, fy + 3, fw - 6, fh - 6);
            }
          }
        }
      };

      let spansToDraw: Array<{ left: number; top: number; width: number; height: number }>;
      let effectiveVersion = structureVersion ?? 0;
      if (liveTeamBlocks) {
        if (structureVersion !== undefined) {
          const cached = this.wallpaperSpanCache.get(cachePrefix);
          if (cached && (cached.version === structureVersion || nowSec - cached.lastComputedSec < 0.1)) {
            spansToDraw = cached.spans;
            effectiveVersion = cached.version;
          } else {
            const fresh = computeSupportedWallpaperSpans(rects, h.x, GROUND_Y, liveTeamBlocks);
            this.wallpaperSpanCache.set(cachePrefix, {
              version: structureVersion,
              lastComputedSec: nowSec,
              spans: fresh,
            });
            spansToDraw = fresh;
            effectiveVersion = structureVersion;
          }
        } else {
          spansToDraw = computeSupportedWallpaperSpans(rects, h.x, GROUND_Y, liveTeamBlocks);
        }
      } else {
        spansToDraw = rects.map((r) => ({ left: r.x - r.w / 2, top: r.y, width: r.w, height: r.h }));
      }

      // Offscreen per-house cached wallpaper bitmap in browser (turns 17,025 calls/frame -> 1 drawImage()!)
      let drewFromOffscreen = false;
      if (showSign && spansToDraw.length > 0 && typeof document !== 'undefined' && typeof ctx.drawImage === 'function') {
        let bm = this.wallpaperBitmapCache.get(cachePrefix);
        const needsBake = !bm || (bm.version !== effectiveVersion && nowSec - bm.lastBakeSec >= 0.1);
        if (needsBake) {
          let minX = Infinity;
          let minY = Infinity;
          let maxX = -Infinity;
          let maxY = -Infinity;
          for (let i = 0; i < spansToDraw.length; i++) {
            const sp = spansToDraw[i];
            if (sp.left < minX) minX = sp.left;
            if (sp.top < minY) minY = sp.top;
            if (sp.left + sp.width > maxX) maxX = sp.left + sp.width;
            if (sp.top + sp.height > maxY) maxY = sp.top + sp.height;
          }
          const pad = 6;
          minX = Math.floor(minX - pad);
          minY = Math.floor(minY - pad);
          const bw = Math.max(1, Math.ceil(maxX + pad - minX));
          const bh = Math.max(1, Math.ceil(maxY + pad - minY));
          const scale = Math.min(1, Math.max(0.5, 1600 / Math.max(bw, bh)));
          const pxW = Math.max(1, Math.ceil(bw * scale));
          const pxH = Math.max(1, Math.ceil(bh * scale));

          const offCanvas = bm ? bm.canvas : document.createElement('canvas');
          if (offCanvas.width !== pxW || offCanvas.height !== pxH) {
            offCanvas.width = pxW;
            offCanvas.height = pxH;
          }
          const offCtx = offCanvas.getContext('2d');
          if (offCtx) {
            offCtx.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
            offCtx.clearRect(minX, minY, bw, bh);
            for (let i = 0; i < spansToDraw.length; i++) {
              const sp = spansToDraw[i];
              drawPatternedWallpaperRect(offCtx, sp.left, sp.top, sp.width, sp.height, true);
            }
            bm = {
              version: effectiveVersion,
              lastBakeSec: nowSec,
              canvas: offCanvas,
              minX,
              minY,
              w: bw,
              h: bh,
              scale,
            };
            this.wallpaperBitmapCache.set(cachePrefix, bm);
          }
        }
        if (bm) {
          ctx.drawImage(bm.canvas, bm.minX, bm.minY, bm.w, bm.h);
          drewFromOffscreen = true;
        }
      }

      if (!drewFromOffscreen) {
        // Direct batched fallback (Node tests / thumbnails / empty): frustum-culled + micro-pattern LOD!
        const includeMicro = !showSign || this.camera.zoom >= 0.35;
        const vb = this.viewBounds;
        for (let i = 0; i < spansToDraw.length; i++) {
          const sp = spansToDraw[i];
          if (showSign) {
            const wx0 = houseX + sp.left;
            const wy0 = GROUND_Y + sp.top;
            if (wx0 + sp.width < vb.minX || wx0 > vb.maxX || wy0 + sp.height < vb.minY || wy0 > vb.maxY) {
              continue;
            }
          }
          drawPatternedWallpaperRect(ctx, sp.left, sp.top, sp.width, sp.height, includeMicro);
        }
      }

      // 3. Concrete / stone / timber foundation plinth (skipped cleanly for floating sky-platform maps!)
      const fw = spec.foundationWidth;
      if (fw > 0) {
        ctx.fillStyle = h.mapId === 'galleon' ? '#5c3415' : h.mapId === 'treehouse' ? '#4f7a3e' : '#94a3b8';
        ctx.fillRect(-fw / 2, -2, fw, 14);
        ctx.fillStyle = h.mapId === 'galleon' ? '#3b1f0b' : h.mapId === 'treehouse' ? '#3b5c2e' : '#64748b';
        ctx.fillRect(-fw / 2, 7, fw, 5);
      }

    ctx.restore();

    if (!showSign) return;

    // 4. Cute yard mailbox / team sign plate positioned cleanly outside wide/sky house footprint (wrapped cleanly in save/restore!)
    ctx.save();
    const signOffset = Math.max(fw / 2, (spec.footprintWidth ?? 680) / 2, 340) + 56;
    const signX = h.team === 'left' ? h.x - signOffset : h.x + signOffset;
    ctx.fillStyle = '#784820';
    ctx.fillRect(signX - 4, GROUND_Y - 62, 8, 62);
    ctx.fillStyle = meta.primary;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(signX - 40, GROUND_Y - 80, 80, 26, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.shortName, signX, GROUND_Y - 67);
    ctx.restore();
  }

  private drawBlock(ctx: CanvasRenderingContext2D, blk: BlockState, nowSec: number): void {
    const mat = MATERIAL_PROPS[blk.material];
    const hpRatio = Math.max(0, blk.hp / Math.max(1, blk.maxHp));
    const hw = blk.w / 2;
    const hh = blk.h / 2;
    const style = blk.style ?? 'standard';
    const useFastRect = Math.min(blk.w, blk.h) * this.camera.zoom < 10;
    const fillStrokeBlockRect = (radius: number) => {
      if (useFastRect) {
        ctx.fillRect(-hw, -hh, blk.w, blk.h);
        ctx.strokeRect(-hw, -hh, blk.w, blk.h);
      } else {
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, radius);
        ctx.fill();
        ctx.stroke();
      }
    };

    ctx.save();
    ctx.translate(blk.x, blk.y);
    ctx.rotate(blk.angle);

    if (blk.material === 'prop') {
      this.drawPropBlock(ctx, blk, hw, hh, nowSec);
    } else if (blk.material === 'steel') {
      drawSteelReinforcedBlock(ctx, blk, hw, hh);
    } else if (style === 'canopy') {
      // Billowing layered emerald oak leaf canopy bough!
      ctx.fillStyle = '#2f8544';
      ctx.strokeStyle = '#144221';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 13);
      ctx.fill();
      ctx.stroke();

      // Organic scalloped leaf puffs along the top edge
      const puffCount = Math.max(3, Math.floor(blk.w / 32));
      ctx.fillStyle = '#40a856';
      for (let i = 0; i < puffCount; i++) {
        const px = -hw + 18 + (i * (blk.w - 36)) / Math.max(1, puffCount - 1);
        ctx.beginPath();
        ctx.arc(px, -hh + 6, 13, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sunlit dappled highlight strip
      ctx.fillStyle = 'rgba(187, 247, 208, 0.35)';
      ctx.beginPath();
      ctx.roundRect(-hw + 10, -hh + 3, blk.w - 20, 6, 3);
      ctx.fill();
    } else if (style === 'pagoda_eave') {
      // Sweeping imperial ceramic pagoda eave with upturned golden dragon-horn tips!
      const isLeft = blk.team === 'left';
      ctx.fillStyle = isLeft ? '#b91c1c' : '#1d4ed8';
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-hw - 12, -hh - 6);
      ctx.quadraticCurveTo(-hw + 14, -hh + 4, -hw + 22, -hh);
      ctx.lineTo(hw - 22, -hh);
      ctx.quadraticCurveTo(hw - 14, -hh + 4, hw + 12, -hh - 6);
      ctx.lineTo(hw + 4, hh);
      ctx.lineTo(-hw - 4, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden imperial trim & ceramic roof tile ribs (batched into 1 path!)
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-hw + 4, hh - 5, blk.w - 8, 4);
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let rx = -hw + 18; rx < hw - 14; rx += 22) {
        ctx.moveTo(rx, -hh + 2);
        ctx.lineTo(rx, hh - 5);
      }
      ctx.stroke();
      // Golden upturned corner finials
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-hw - 10, -hh - 5, 4, 0, Math.PI * 2);
      ctx.moveTo(hw + 14, -hh - 5);
      ctx.arc(hw + 10, -hh - 5, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'hull') {
      // Dark roasted mahogany galleon hull timber with golden brass rivets & portholes
      ctx.fillStyle = blk.material === 'brick' ? '#5c2d16' : '#783c1c';
      ctx.strokeStyle = '#241007';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(3);

      // Plank seams (batched into 1 path!)
      ctx.strokeStyle = 'rgba(20, 8, 2, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (blk.w > blk.h) {
        ctx.moveTo(-hw + 4, 0);
        ctx.lineTo(hw - 4, 0);
      } else {
        for (let py = -hh + 24; py < hh - 10; py += 24) {
          ctx.moveTo(-hw + 3, py);
          ctx.lineTo(hw - 3, py);
        }
      }
      ctx.stroke();
      if (blk.w <= blk.h) {
        // Gleaming brass ship porthole on tall hull walls!
        if (blk.h >= 90 && blk.w >= 26) {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(125, 211, 252, 0.65)';
          ctx.beginPath();
          ctx.arc(-1.5, -1.5, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Brass nail studs
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-hw + 6, -hh + 6, 2, 0, Math.PI * 2);
      ctx.moveTo(hw - 4, hh - 6);
      ctx.arc(hw - 6, hh - 6, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'bark') {
      // Living gnarled oak bark trunk pillar with moss patches
      ctx.fillStyle = '#6b4226';
      ctx.strokeStyle = '#331c0d';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(5);

      // Wavy organic bark grain
      ctx.strokeStyle = 'rgba(42, 22, 8, 0.5)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.35, -hh + 8);
      ctx.quadraticCurveTo(hw * 0.2, 0, -hw * 0.3, hh - 8);
      ctx.moveTo(hw * 0.3, -hh + 12);
      ctx.quadraticCurveTo(-hw * 0.1, 10, hw * 0.25, hh - 10);
      ctx.stroke();

      // Moss accents on oak bark
      ctx.fillStyle = '#4d9e48';
      ctx.beginPath();
      ctx.ellipse(-hw + 5, -hh * 0.3, 4, 9, 0.2, 0, Math.PI * 2);
      ctx.ellipse(hw - 5, hh * 0.25, 3.5, 8, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'steel') {
      // Decorative painted brushed-aluminum / slate architectural siding (visibly lighter than true dark-gunmetal `material === 'steel'` armor!)
      ctx.fillStyle = blk.material === 'roof' ? '#94a3b8' : '#cbd5e1';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.1;
      fillStrokeBlockRect(3);

      // Light trim highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(-hw + 3, -hh + 3, blk.w - 6, Math.min(5, blk.h * 0.24));

      // Subtle painted lab accent stripe
      ctx.fillStyle = blk.team === 'left' ? '#7dd3fc' : '#67e8f9';
      if (blk.w > blk.h) {
        ctx.fillRect(-hw + 12, -1.5, blk.w - 24, 3);
      } else {
        ctx.fillRect(-1.5, -hh + 14, 3, blk.h - 28);
      }
    } else if (style === 'stained_glass') {
      // Jewel-toned gothic stained glass window with golden lead muntins!
      const paneColors = ['#f59e0b', '#ec4899', '#38bdf8', '#a855f7'];
      ctx.fillStyle = '#312e81';
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(3);

      const panes = Math.max(3, Math.floor(blk.h / 24));
      const paneH = (blk.h - 8) / panes;
      for (let i = 0; i < panes; i++) {
        ctx.fillStyle = paneColors[i % paneColors.length];
        ctx.globalAlpha = 0.82;
        ctx.fillRect(-hw + 4, -hh + 4 + i * paneH, blk.w - 8, paneH - 2);
      }
      ctx.globalAlpha = 1;
      // Golden diamond lead lattice
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 4);
      ctx.lineTo(0, hh - 4);
      ctx.stroke();
    } else if (style === 'stone_arch') {
      // Weathered medieval chiseled ashlar stone masonry!
      ctx.fillStyle = blk.material === 'wood' ? '#78716c' : '#8c867e';
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(3);

      // Light chiseled stone top bevel
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(-hw + 3, -hh + 2, blk.w - 6, 4);

      // Coursed ashlar mortar joints (batched into 1 path!)
      ctx.strokeStyle = 'rgba(41, 37, 36, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (blk.w > blk.h) {
        for (let sx = -hw + 26; sx < hw - 14; sx += 28) {
          ctx.moveTo(sx, -hh + 2);
          ctx.lineTo(sx, hh - 2);
        }
      } else {
        for (let sy = -hh + 20; sy < hh - 8; sy += 20) {
          ctx.moveTo(-hw + 2, sy);
          ctx.lineTo(hw - 2, sy);
        }
      }
      ctx.stroke();
    } else if (style === 'awning') {
      // Cheerful striped neighborhood café porch awning with scalloped valance!
      const stripeA = blk.team === 'left' ? '#dc2626' : '#2563eb';
      const stripeB = '#fff8eb';
      const stripeW = 22;
      const count = Math.max(4, Math.ceil(blk.w / stripeW));
      const actualW = blk.w / count;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
        const sx = -hw + i * actualW;
        ctx.fillRect(sx, -hh, actualW + 0.5, blk.h);
        // Cute scalloped fringe arc along bottom edge
        ctx.beginPath();
        ctx.arc(sx + actualW / 2, hh, actualW / 2, 0, Math.PI);
        ctx.fill();
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
      ctx.stroke();
    } else if (style === 'half_timber') {
      // Storybook Tudor cream plaster framed in bold dark-espresso oak beams & diagonal braces!
      if (blk.material === 'roof') {
        ctx.fillStyle = blk.team === 'left' ? '#475569' : '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
        ctx.fill();
        ctx.stroke();
        // Scalloped slate shingle lines (batched into 1 path!)
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let sx = -hw + 18; sx < hw - 10; sx += 20) {
          ctx.moveTo(sx, -hh + 3);
          ctx.lineTo(sx, hh - 3);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = blk.w > blk.h ? '#52341c' : '#f4ead2';
        ctx.strokeStyle = '#2d1a0d';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
        ctx.fill();
        ctx.stroke();
        if (blk.h > blk.w) {
          // Dark Tudor framing posts & diagonal timber cross-bracing
          ctx.strokeStyle = '#4a2d18';
          ctx.lineWidth = 4;
          ctx.strokeRect(-hw + 2.5, -hh + 2.5, blk.w - 5, blk.h - 5);
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-hw + 3, -hh + 4);
          ctx.lineTo(hw - 3, 0);
          ctx.lineTo(-hw + 3, hh - 4);
          ctx.moveTo(-hw + 3, 0);
          ctx.lineTo(hw - 3, 0);
          ctx.stroke();
        } else {
          // Exposed timber joist end pegs along horizontal beam
          ctx.fillStyle = '#8c5e34';
          for (let px = -hw + 18; px < hw - 12; px += 34) {
            ctx.fillRect(px - 4, -hh + 4, 8, blk.h - 8);
          }
        }
      }
    } else if (style === 'terracotta') {
      // Sun-baked Mediterranean stucco walls & scalloped clay barrel-tile roofs!
      if (blk.material === 'roof') {
        ctx.fillStyle = '#c85a32';
        ctx.strokeStyle = '#5c210e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
        ctx.fill();
        ctx.stroke();
        // Warm clay barrel-tile ribs & scalloped overhang
        const ribStep = 18;
        ctx.fillStyle = '#e07a47';
        for (let rx = -hw + 9; rx < hw - 6; rx += ribStep) {
          ctx.beginPath();
          ctx.arc(rx, hh - 1, 7, 0, Math.PI);
          ctx.fill();
          ctx.strokeStyle = 'rgba(92, 33, 14, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(rx - 4, -hh + 3);
          ctx.lineTo(rx - 4, hh - 2);
          ctx.stroke();
        }
      } else {
        // Warm Mediterranean sun-baked stucco with ochre base band
        ctx.fillStyle = blk.w > blk.h ? '#d9a473' : '#f1d6b5';
        ctx.strokeStyle = '#7c4a26';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
        ctx.fill();
        ctx.stroke();
        if (blk.w > blk.h) {
          // Protruding desert/Mediterranean viga beam dots
          ctx.fillStyle = '#6e3f1d';
          for (let vx = -hw + 16; vx < hw - 12; vx += 28) {
            ctx.beginPath();
            ctx.arc(vx, 0, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Subtle sunlit plaster highlight strip
          ctx.fillStyle = 'rgba(255, 250, 240, 0.35)';
          ctx.fillRect(-hw + 3, -hh + 4, 5, blk.h - 8);
        }
      }
    } else if (style === 'alpine_log') {
      // Honey-cedar mountain cabin logs & thick snow-draped Alpine chalet roofs!
      if (blk.material === 'roof') {
        ctx.fillStyle = '#334e44';
        ctx.strokeStyle = '#14241e';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
        ctx.fill();
        ctx.stroke();
        // Thick bright white Alpine snow drift blanket along roof top
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(-hw - 2, -hh - 3, blk.w + 4, Math.max(9, blk.h * 0.44), 6);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-hw + 6, -hh + Math.max(5, blk.h * 0.32), blk.w - 12, 2.5);
      } else {
        ctx.fillStyle = '#b9773b';
        ctx.strokeStyle = '#4f2c10';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(79, 44, 16, 0.45)';
        ctx.lineWidth = 1.6;
        if (blk.h > blk.w) {
          for (let ly = -hh + 14; ly < hh - 6; ly += 14) {
            ctx.beginPath();
            ctx.moveTo(-hw + 2, ly);
            ctx.lineTo(hw - 2, ly);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(-hw + 4, -2);
          ctx.lineTo(hw - 4, -2);
          ctx.moveTo(-hw + 4, 5);
          ctx.lineTo(hw - 4, 5);
          ctx.stroke();
        }
      }
    } else if (style === 'brick_deco') {
      // Industrial brick loft with wrought-iron riveted girders & verdigris copper roofs!
      if (blk.material === 'roof') {
        ctx.fillStyle = '#2d7a6d';
        ctx.strokeStyle = '#133a33';
        ctx.lineWidth = 2.4;
        fillStrokeBlockRect(3);
        // Patina copper standing-seam ridges (batched into 1 path!)
        ctx.fillStyle = 'rgba(153, 246, 228, 0.28)';
        ctx.fillRect(-hw + 4, -hh + 3, blk.w - 8, 5);
        ctx.strokeStyle = 'rgba(19, 58, 51, 0.38)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let cx = -hw + 22; cx < hw - 14; cx += 24) {
          ctx.moveTo(cx, -hh + 2);
          ctx.lineTo(cx, hh - 2);
        }
        ctx.stroke();
      } else if (blk.w > blk.h) {
        // Dark wrought-iron industrial I-beam girder
        ctx.fillStyle = '#3f4b5b';
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2.3;
        fillStrokeBlockRect(2);
        ctx.fillStyle = '#27303d';
        ctx.fillRect(-hw + 4, -hh + 5, blk.w - 8, blk.h - 10);
        // Batched girder rivets (1 path + 1 fill!)
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        for (let rx = -hw + 14; rx < hw - 10; rx += 26) {
          ctx.moveTo(rx + 2.2, 0);
          ctx.arc(rx, 0, 2.2, 0, Math.PI * 2);
        }
        ctx.fill();
      } else {
        // Deep warehouse red-brick / charcoal-brick pier
        ctx.fillStyle = blk.team === 'left' ? '#9a3b2e' : '#584b68';
        ctx.strokeStyle = '#241414';
        ctx.lineWidth = 2.3;
        fillStrokeBlockRect(2);
        // Batched mortar lines (1 path + 1 stroke!)
        ctx.strokeStyle = 'rgba(255, 240, 225, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let by = -hh + 12; by < hh - 4; by += 12) {
          ctx.moveTo(-hw + 2, by);
          ctx.lineTo(hw - 2, by);
        }
        ctx.stroke();
        // Iron lintel cap bands
        ctx.fillStyle = '#334155';
        ctx.fillRect(-hw + 1, -hh + 1, blk.w - 2, 6);
        ctx.fillRect(-hw + 1, hh - 7, blk.w - 2, 6);
      }
    } else if (style === 'lighthouse_stripe') {
      // Crisp maritime horizontal red-and-white or navy-and-white coastal lighthouse masonry!
      const bandColor = blk.team === 'left' ? '#dc2626' : '#1d4ed8';
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();

      if (blk.h > blk.w) {
        const stripes = Math.max(3, Math.round(blk.h / 26));
        const sh = blk.h / stripes;
        for (let i = 0; i < stripes; i++) {
          if (i % 2 === 0) {
            ctx.fillStyle = bandColor;
            ctx.fillRect(-hw + 1, -hh + i * sh, blk.w - 2, sh);
          }
        }
      } else {
        // Crisp maritime steel-trimmed deck gallery
        ctx.fillStyle = bandColor;
        ctx.fillRect(-hw + 1, -hh + 1, blk.w - 2, blk.h * 0.45);
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.stroke();
    } else if (style === 'gingerbread') {
      // Storybook gingerbread cookie walls, candy-cane columns & frosted gumdrop roofs!
      if (blk.h > blk.w) {
        // Candy-cane swirled pillar!
        ctx.fillStyle = '#fff7ed';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
        ctx.fill();
        // Candy-cane diagonal stripes clamped cleanly inside pillar (0 ctx.clip()!)
        ctx.fillStyle = blk.team === 'left' ? '#e11d48' : '#0284c7';
        const stripeHalfH = 3.5;
        const innerL = -hw + 1.2;
        const innerR = hw - 1.2;
        const innerT = -hh + 1.2;
        const innerB = hh - 1.2;
        const dySlope = (innerR - innerL) * 0.9;
        ctx.beginPath();
        for (let sy = innerT - dySlope - stripeHalfH; sy < innerB + stripeHalfH; sy += 18) {
          const yL0 = Math.max(innerT, Math.min(innerB, sy - stripeHalfH));
          const yL1 = Math.max(innerT, Math.min(innerB, sy + stripeHalfH));
          const yR0 = Math.max(innerT, Math.min(innerB, sy + dySlope - stripeHalfH));
          const yR1 = Math.max(innerT, Math.min(innerB, sy + dySlope + stripeHalfH));
          if (yL1 <= yL0 && yR1 <= yR0) continue;
          ctx.moveTo(innerL, yL0);
          ctx.lineTo(innerR, yR0);
          ctx.lineTo(innerR, yR1);
          ctx.lineTo(innerL, yL1);
          ctx.closePath();
        }
        ctx.fill();
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
        ctx.stroke();
      } else {
        // Baked gingerbread biscuit beam with white piped icing & colorful gumdrops!
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
        ctx.fill();
        ctx.stroke();

        // White frosting piping along top edge
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-hw + 2, -hh + 1, blk.w - 4, 6);
        const dropColors = ['#f43f5e', '#22c55e', '#38bdf8', '#facc15'];
        let di = 0;
        for (let gx = -hw + 14; gx < hw - 10; gx += 26) {
          ctx.fillStyle = dropColors[di++ % dropColors.length];
          ctx.beginPath();
          ctx.arc(gx, 1, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'steampunk_brass') {
      // Burnished antique bronze & mahogany girders studded with brass rivets & tiny gear medallions!
      ctx.fillStyle = blk.material === 'roof' ? '#78350f' : '#92400e';
      ctx.strokeStyle = '#291509';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      // Golden brass trim channel
      ctx.fillStyle = '#d97706';
      if (blk.h > blk.w) {
        ctx.fillRect(-hw + 4, -hh + 2, blk.w - 8, blk.h - 4);
        ctx.fillStyle = '#fef08a';
        for (let ry = -hh + 14; ry < hh - 8; ry += 24) {
          ctx.beginPath();
          ctx.arc(0, ry, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillRect(-hw + 2, -hh + 4, blk.w - 4, blk.h - 8);
        // Brass rivets & little gear circles
        ctx.strokeStyle = '#451a03';
        ctx.fillStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        for (let rx = -hw + 18; rx < hw - 12; rx += 38) {
          ctx.beginPath();
          ctx.arc(rx, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (style === 'neon_arcade') {
      // Sleek midnight-slate synthwave architecture with glowing cyan & magenta neon edge rails!
      const glowA = blk.team === 'left' ? '#f43f5e' : '#22d3ee';
      const glowB = blk.team === 'left' ? '#f59e0b' : '#a855f7';
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Vertical glowing neon side strip
        ctx.fillStyle = glowA;
        ctx.fillRect(-2.5, -hh + 4, 5, blk.h - 8);
        ctx.fillStyle = glowB;
        for (let ny = -hh + 16; ny < hh - 10; ny += 26) {
          ctx.fillRect(-hw + 3, ny, blk.w - 6, 3);
        }
      } else {
        // Horizontal synthwave neon rail + glowing dashes
        ctx.fillStyle = glowA;
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 4);
        ctx.fillStyle = glowB;
        ctx.fillRect(-hw + 2, hh - 6, blk.w - 4, 4);
      }
    } else if (style === 'wizard_stone') {
      // Enchanted deep-amethyst castle stone with shimmering golden star-and-rune inlays!
      ctx.fillStyle = blk.material === 'roof' ? '#3b0764' : '#581c87';
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        ctx.strokeStyle = 'rgba(233, 213, 255, 0.28)';
        ctx.lineWidth = 1.4;
        for (let y = -hh + 18; y < hh - 6; y += 20) {
          ctx.beginPath();
          ctx.moveTo(-hw + 2, y);
          ctx.lineTo(hw - 2, y);
          ctx.stroke();
        }
        // Golden glowing diamond runes
        ctx.fillStyle = '#fde047';
        for (let ry = -hh + 22; ry < hh - 12; ry += 34) {
          ctx.beginPath();
          ctx.moveTo(0, ry - 4.5);
          ctx.lineTo(4, ry);
          ctx.lineTo(0, ry + 4.5);
          ctx.lineTo(-4, ry);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#7e22ce';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 6);
        ctx.fillStyle = '#fde047';
        for (let rx = -hw + 20; rx < hw - 14; rx += 32) {
          ctx.beginPath();
          ctx.arc(rx, 2, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'circus_tent') {
      // Bold festive carnival stripes with golden bunting trims!
      const cA = blk.team === 'left' ? '#dc2626' : '#0d9488';
      const cB = '#fef9c3';
      ctx.fillStyle = cB;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();

      if (blk.h > blk.w) {
        const bands = Math.max(4, Math.round(blk.h / 20));
        const bh = blk.h / bands;
        for (let i = 0; i < bands; i += 2) {
          ctx.fillStyle = cA;
          ctx.fillRect(-hw + 1, -hh + i * bh, blk.w - 2, bh);
        }
      } else {
        // Horizontal carnival fascia with gold trim & alternating pennants
        ctx.fillStyle = cA;
        ctx.fillRect(-hw + 1, -hh + 1, blk.w - 2, blk.h * 0.52);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-hw + 1, 0, blk.w - 2, 4);
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.stroke();
    } else if (style === 'crystal_iron') {
      // Ornate Victorian turquoise wrought-iron & sun-lit crystal greenhouse conservatory!
      ctx.fillStyle = blk.material === 'roof' ? '#0f766e' : '#14b8a6';
      ctx.strokeStyle = '#134e4a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
      ctx.fill();
      ctx.stroke();

      // Pale crystal glass center inlay & ornate filigree crossbars
      ctx.fillStyle = 'rgba(207, 250, 254, 0.72)';
      if (blk.h > blk.w) {
        ctx.fillRect(-hw + 5, -hh + 5, blk.w - 10, blk.h - 10);
        ctx.strokeStyle = '#115e59';
        ctx.lineWidth = 1.6;
        for (let fy = -hh + 18; fy < hh - 10; fy += 22) {
          ctx.beginPath();
          ctx.moveTo(-hw + 4, fy);
          ctx.lineTo(hw - 4, fy);
          ctx.stroke();
        }
      } else {
        ctx.fillRect(-hw + 4, -hh + 4, blk.w - 8, blk.h - 8);
        ctx.strokeStyle = '#115e59';
        ctx.lineWidth = 1.8;
        for (let fx = -hw + 22; fx < hw - 12; fx += 28) {
          ctx.beginPath();
          ctx.moveTo(fx, -hh + 3);
          ctx.lineTo(fx, hh - 3);
          ctx.stroke();
        }
      }
    } else if (style === 'sandstone_hieroglyph') {
      // Golden Egyptian sandstone ashlar blocks banded with turquoise & lapis royal hieroglyphic inlays!
      ctx.fillStyle = blk.material === 'roof' ? '#ca8a04' : '#eab308';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Turquoise lotus collar & hieroglyph dots
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(-hw + 2, -hh + 6, blk.w - 4, 8);
        ctx.fillRect(-hw + 2, hh - 14, blk.w - 4, 8);
        ctx.fillStyle = '#713f12';
        for (let hy = -hh + 26; hy < hh - 20; hy += 22) {
          ctx.fillRect(-4, hy, 8, 3);
          ctx.beginPath();
          ctx.arc(0, hy + 8, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Egyptian gold-and-turquoise frieze stripe
        ctx.fillStyle = '#0891b2';
        ctx.fillRect(-hw + 2, -hh + 3, blk.w - 4, 5);
        ctx.fillStyle = '#fef08a';
        for (let hx = -hw + 14; hx < hw - 10; hx += 22) {
          ctx.fillRect(hx, 1, 10, 4);
        }
      }
    } else if (style === 'rocket_truss') {
      // NASA-style Launch Gantry crimson steel lattice trusses & brushed spacecraft aluminum decks!
      if (blk.h > blk.w) {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 2);
        ctx.fill();
        ctx.stroke();
        // Diagonal white steel lattice cross-bracing
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.2;
        for (let ty = -hh + 6; ty < hh - 14; ty += 20) {
          ctx.beginPath();
          ctx.moveTo(-hw + 3, ty);
          ctx.lineTo(hw - 3, ty + 18);
          ctx.moveTo(hw - 3, ty);
          ctx.lineTo(-hw + 3, ty + 18);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 2);
        ctx.fill();
        ctx.stroke();
        // Hazard yellow/black launch deck stripe
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 5);
      }
    } else if (style === 'haunted_manor') {
      // Weathered charcoal-violet Victorian gothic clapboard & wrought-iron trim!
      ctx.fillStyle = blk.material === 'roof' ? '#2e1065' : '#3b3355';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(216, 180, 254, 0.22)';
      ctx.lineWidth = 1.4;
      if (blk.h > blk.w) {
        for (let y = -hh + 12; y < hh - 4; y += 14) {
          ctx.beginPath();
          ctx.moveTo(-hw + 2, y);
          ctx.lineTo(hw - 2, y);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 5);
        ctx.fillStyle = '#fb923c';
        for (let gx = -hw + 24; gx < hw - 16; gx += 48) {
          ctx.beginPath();
          ctx.arc(gx, 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'bamboo_tiki') {
      // Segmented tropical golden-green lashed bamboo poles & woven palm rafters!
      ctx.fillStyle = blk.material === 'roof' ? '#ca8a04' : '#84cc16';
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Bamboo internode rings + warm tan highlight
        ctx.fillStyle = 'rgba(254, 240, 138, 0.38)';
        ctx.fillRect(-hw + 4, -hh + 2, 5, blk.h - 4);
        ctx.strokeStyle = '#3f6212';
        ctx.lineWidth = 2.6;
        for (let by = -hh + 22; by < hh - 10; by += 26) {
          ctx.beginPath();
          ctx.moveTo(-hw + 1, by);
          ctx.lineTo(hw - 1, by);
          ctx.stroke();
        }
      } else {
        // Woven brown rope lashings along bamboo beam
        ctx.fillStyle = '#a16207';
        for (let bx = -hw + 18; bx < hw - 12; bx += 34) {
          ctx.fillRect(bx, -hh + 1, 7, blk.h - 2);
        }
      }
    } else if (style === 'glacial_ice') {
      // Faceted crystalline arctic glacial ice blocks with sparkling frost highlights!
      ctx.fillStyle = blk.material === 'roof' ? '#7dd3fc' : '#bae6fd';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
      ctx.fill();
      ctx.stroke();

      // White frost cap & diagonal crystalline shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      if (blk.h > blk.w) {
        ctx.fillRect(-hw + 3, -hh + 3, 6, blk.h - 6);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 18);
        ctx.lineTo(hw - 4, -hh + 32);
        ctx.moveTo(-hw + 4, 10);
        ctx.lineTo(hw - 4, 24);
        ctx.stroke();
      } else {
        ctx.fillRect(-hw + 2, -hh + 1, blk.w - 4, 6);
      }
    } else if (style === 'obsidian_lava') {
      // Pitch-black volcanic basalt masonry veined with glowing molten orange lava cracks!
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.2;
      if (blk.h > blk.w) {
        ctx.beginPath();
        ctx.moveTo(-3, -hh + 6);
        ctx.lineTo(4, -hh + blk.h * 0.35);
        ctx.lineTo(-4, -hh + blk.h * 0.68);
        ctx.lineTo(3, hh - 6);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(-hw + 4, -2, blk.w - 8, 4);
        ctx.fillStyle = '#fde047';
        for (let lx = -hw + 24; lx < hw - 16; lx += 44) {
          ctx.fillRect(lx, -1.5, 14, 3);
        }
      }
    } else if (style === 'riveted_sub') {
      // Bright Yellow-Submarine / Industrial Bathysphere riveted steel plates with little portholes!
      ctx.fillStyle = blk.material === 'roof' ? '#ca8a04' : '#facc15';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 4);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        ctx.fillStyle = '#713f12';
        for (let ry = -hh + 14; ry < hh - 8; ry += 20) {
          ctx.beginPath();
          ctx.arc(-hw + 6, ry, 2, 0, Math.PI * 2);
          ctx.arc(hw - 6, ry, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-hw + 2, hh - 6, blk.w - 4, 4);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 1.6;
        for (let px = -hw + 26; px < hw - 18; px += 46) {
          ctx.beginPath();
          ctx.arc(px, -1, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (style === 'toy_brick') {
      // Bright interlocking plastic toy-brick playhouse blocks with cheerful raised studs!
      const palette = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#ec4899'];
      let idHash = 0;
      for (let ci = 0; ci < blk.id.length; ci++) {
        idHash = (idHash * 31 + blk.id.charCodeAt(ci)) | 0;
      }
      const colorIdx = Math.abs(idHash) % palette.length;
      ctx.fillStyle = palette[colorIdx];
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      // Glossy top highlight & raised toy-brick studs
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      if (blk.h > blk.w) {
        ctx.fillRect(-hw + 3, -hh + 3, 5, blk.h - 6);
        for (let sy = -hh + 14; sy < hh - 8; sy += 20) {
          ctx.beginPath();
          ctx.arc(2, sy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillRect(-hw + 3, -hh + 2, blk.w - 6, 4);
        ctx.fillStyle = palette[colorIdx];
        for (let sx = -hw + 14; sx < hw - 10; sx += 22) {
          ctx.fillRect(sx - 5, -hh - 4, 10, 4);
          ctx.strokeRect(sx - 5, -hh - 4, 10, 4);
        }
      }
    } else if (style === 'sky_island') {
      // OG Floating Sky Island: lush mossy green turf cap, tapered rocky earth underbelly, vines & cloud wisps!
      // Soft cloud puffs drifting under the island
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      const puffCount = Math.max(3, Math.round(blk.w / 72));
      for (let i = 0; i < puffCount; i++) {
        const px = -hw * 0.72 + (i / Math.max(1, puffCount - 1)) * (blk.w * 0.72);
        const r = 16 + ((i * 7) % 9);
        ctx.beginPath();
        ctx.arc(px, hh + 12 + Math.sin(nowSec * 1.4 + i) * 2.5, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Tapered floating stone/earth rock belly beneath the physics deck
      ctx.fillStyle = '#8b5e3c';
      ctx.strokeStyle = '#3e2718';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, -hh + 8);
      ctx.lineTo(hw - 3, -hh + 8);
      ctx.lineTo(hw * 0.78, hh + 8);
      ctx.lineTo(hw * 0.36, hh + 24);
      ctx.lineTo(0, hh + 30);
      ctx.lineTo(-hw * 0.38, hh + 22);
      ctx.lineTo(-hw * 0.78, hh + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lighter sandstone rock facets for crisp depth
      ctx.fillStyle = '#a8764c';
      ctx.beginPath();
      ctx.moveTo(-hw * 0.62, -hh + 14);
      ctx.lineTo(-hw * 0.14, -hh + 14);
      ctx.lineTo(-hw * 0.28, hh + 16);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hw * 0.1, -hh + 14);
      ctx.lineTo(hw * 0.56, -hh + 14);
      ctx.lineTo(hw * 0.3, hh + 18);
      ctx.closePath();
      ctx.fill();

      // Lush grassy turf cap across top edge
      ctx.fillStyle = '#4caf50';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw - 3, -hh - 2, blk.w + 6, 16, [8, 8, 5, 5]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#81c784';
      ctx.fillRect(-hw + 4, -hh, blk.w - 8, 5);

      // Cute hanging emerald vines swaying slightly
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = 2.5;
      for (let vx = -hw * 0.65; vx <= hw * 0.65; vx += 68) {
        const swayV = Math.sin(nowSec * 2 + vx * 0.05) * 4;
        ctx.beginPath();
        ctx.moveTo(vx, -hh + 12);
        ctx.quadraticCurveTo(vx + swayV, hh + 10, vx + swayV * 1.4, hh + 26);
        ctx.stroke();
      }
    } else if (style === 'cloud_deck') {
      // Hovering Metallic Sky-Deck Platform with Riveted Armor Trim & Pulsing Hover-Thruster Plumes!
      const thrusterXs = blk.w >= 420 ? [-hw * 0.72, -hw * 0.24, hw * 0.24, hw * 0.72] : [-hw * 0.58, hw * 0.58];
      const pulse = 0.75 + 0.25 * Math.sin(nowSec * 14 + blk.x * 0.03);
      for (const tx of thrusterXs) {
        // Glowing cyan hover-jet flame cone underneath
        ctx.fillStyle = `rgba(56, 189, 248, ${0.42 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(tx - 15, hh + 4);
        ctx.lineTo(tx + 15, hh + 4);
        ctx.lineTo(tx, hh + 28 + pulse * 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(tx - 7, hh + 4);
        ctx.lineTo(tx + 7, hh + 4);
        ctx.lineTo(tx, hh + 17 + pulse * 6);
        ctx.closePath();
        ctx.fill();
        // Thruster nozzle housing
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.fillRect(tx - 14, hh - 2, 28, 8);
        ctx.strokeRect(tx - 14, hh - 2, 28, 8);
      }

      // Main armored titanium/brass hovering deck slab
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 6);
      ctx.fill();
      ctx.stroke();
      // Glowing cyan energy trim & riveted top landing pad
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-hw + 4, -hh + 2, blk.w - 8, 7);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-hw + 12, 1, blk.w - 24, 4);
      ctx.fillStyle = '#facc15';
      for (let rx = -hw + 18; rx < hw - 12; rx += 36) {
        ctx.beginPath();
        ctx.arc(rx, -hh + 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'fairy_moss') {
      // Enchanted Fairy-Toadstool mossy timber & warm cream-bark cottage blocks with spotted lichen!
      ctx.fillStyle = blk.material === 'roof' ? '#dc2626' : '#a16207';
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
      ctx.fill();
      ctx.stroke();

      // Lush bright emerald moss tufts & fairy spots
      if (blk.h > blk.w) {
        ctx.fillStyle = '#4ade80';
        for (let my = -hh + 14; my < hh - 10; my += 28) {
          ctx.beginPath();
          ctx.arc(-hw + 5, my, 4.5, 0, Math.PI * 2);
          ctx.arc(hw - 5, my + 10, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = blk.material === 'roof' ? '#fef3c7' : '#22c55e';
        for (let mx = -hw + 18; mx < hw - 12; mx += 32) {
          ctx.beginPath();
          ctx.arc(mx, 0, blk.material === 'roof' ? 5 : 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'pirate_plank') {
      // Weathered dark-oak buccaneer driftwood planks with iron nail studs & golden rope trim!
      ctx.fillStyle = blk.material === 'roof' ? '#3f230e' : '#5c3415';
      ctx.strokeStyle = '#1f1006';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#2e1808';
      ctx.lineWidth = 1.6;
      if (blk.h > blk.w) {
        ctx.beginPath();
        ctx.moveTo(0, -hh + 2);
        ctx.lineTo(0, hh - 2);
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        for (let ny = -hh + 14; ny < hh - 8; ny += 24) {
          ctx.beginPath();
          ctx.arc(-4, ny, 1.8, 0, Math.PI * 2);
          ctx.arc(4, ny, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#d97706';
        for (let rx = -hw + 22; rx < hw - 14; rx += 42) {
          ctx.fillRect(rx, -hh + 1, 6, blk.h - 2);
        }
      }
    } else if (style === 'hazard_steel') {
      // Heavy Mecha-Hangar Steel Armor Plates with bold industrial Yellow/Black Caution Stripes!
      ctx.fillStyle = blk.material === 'roof' ? '#334155' : '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Yellow armor edge band & steel rivets
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-hw + 3, -hh + 6, blk.w - 6, 9);
        ctx.fillRect(-hw + 3, hh - 15, blk.w - 6, 9);
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        for (let ry = -hh + 26; ry < hh - 20; ry += 22) {
          ctx.moveTo(2.2, ry);
          ctx.arc(0, ry, 2.2, 0, Math.PI * 2);
        }
        ctx.fill();
      } else {
        // Diagonal industrial caution stripes across deck edge (clamped mathematically — 0 ctx.clip()!)
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-hw + 2, hh - 8, blk.w - 4, 6);
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        const xL = -hw + 2;
        const xR = hw - 2;
        for (let sx = -hw - 10; sx < hw + 10; sx += 18) {
          const t0 = Math.max(xL, Math.min(xR, sx));
          const t1 = Math.max(xL, Math.min(xR, sx + 8));
          const b1 = Math.max(xL, Math.min(xR, sx + 2));
          const b0 = Math.max(xL, Math.min(xR, sx - 6));
          if (t1 <= t0 && b1 <= b0) continue;
          ctx.moveTo(t0, hh - 8);
          ctx.lineTo(t1, hh - 8);
          ctx.lineTo(b1, hh - 2);
          ctx.lineTo(b0, hh - 2);
          ctx.closePath();
        }
        ctx.fill();
      }
    } else if (style === 'jade_temple') {
      // Ancient Carved Emerald-Jade & Mossy Limestone Mayan Temple Blocks with Gold Glyphs!
      ctx.fillStyle = blk.material === 'roof' ? '#047857' : '#0f766e';
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Stepped Mayan gold inlay glyphs
        ctx.fillStyle = '#facc15';
        for (let gy = -hh + 16; gy < hh - 14; gy += 24) {
          ctx.fillRect(-5, gy, 10, 4);
          ctx.fillRect(-2, gy + 4, 4, 6);
        }
      } else {
        // Gold step-fret frieze along stone lintel
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-hw + 3, -hh + 3, blk.w - 6, 4);
        ctx.fillStyle = '#34d399';
        for (let gx = -hw + 16; gx < hw - 12; gx += 26) {
          ctx.fillRect(gx, 1, 10, 5);
        }
      }
    } else if (style === 'cliff_rock') {
      // Natural Layered Granite Mountain Cliff Bedrock with angular stone strata & highlight facets!
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 8);
      ctx.fill();
      ctx.stroke();
      // Faceted darker rock strata & sunlit top shelf
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-hw + 4, 0);
      ctx.lineTo(-hw * 0.2, -hh * 0.25);
      ctx.lineTo(hw * 0.45, hh * 0.15);
      ctx.lineTo(hw - 4, -hh * 0.15);
      ctx.lineTo(hw - 4, hh - 4);
      ctx.lineTo(-hw + 4, hh - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-hw + 6, -hh + 4, blk.w - 12, Math.min(18, blk.h * 0.18));
      // Natural stone seams
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = 2;
      for (let rx = -hw + 48; rx < hw - 32; rx += 68) {
        ctx.beginPath();
        ctx.moveTo(rx, -hh + 12);
        ctx.lineTo(rx - 14, 0);
        ctx.lineTo(rx + 8, hh - 10);
        ctx.stroke();
      }
    } else if (style === 'moss_cliff') {
      // Lush Mossy Mountain Cliff Terrace: stratified granite cliff topped with emerald meadow grass & hanging vines!
      ctx.fillStyle = '#6b5b4e';
      ctx.strokeStyle = '#3b2f26';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 8);
      ctx.fill();
      ctx.stroke();
      // Rock face strata shading
      ctx.fillStyle = '#524439';
      ctx.fillRect(-hw + 4, -hh + Math.min(34, blk.h * 0.35), blk.w - 8, blk.h - Math.min(38, blk.h * 0.38));
      ctx.fillStyle = '#7c6a5a';
      for (let rx = -hw + 20; rx < hw - 40; rx += 72) {
        ctx.beginPath();
        ctx.roundRect(rx, -hh + 30, 44, Math.max(18, blk.h * 0.28), 6);
        ctx.fill();
      }
      // Lush overhanging emerald turf crown along top edge!
      const capH = Math.min(24, Math.max(12, blk.h * 0.24));
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.roundRect(-hw - 2, -hh - 1, blk.w + 4, capH, 6);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-hw + 2, -hh + capH * 0.48, blk.w - 4, capH * 0.52);
      // Trailing ivy moss vines down cliff face
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 3;
      for (let vx = -hw + 28; vx < hw - 22; vx += 62) {
        const vineLen = Math.min(blk.h - 24, 28 + (Math.abs(Math.round(vx)) % 3) * 18);
        ctx.beginPath();
        ctx.moveTo(vx, -hh + capH);
        ctx.quadraticCurveTo(vx + 6, -hh + capH + vineLen * 0.5, vx - 3, -hh + capH + vineLen);
        ctx.stroke();
      }
    } else if (style === 'sandstone_mesa') {
      // Grand Canyon Red-Rock Stratified Sandstone Mesa Cliff!
      ctx.fillStyle = '#c2593a';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 7);
      ctx.fill();
      ctx.stroke();
      // Horizontal canyon geological strata bands
      const bandColors = ['#ea580c', '#d97706', '#9a3412', '#f59e0b'];
      const bandH = Math.max(16, Math.floor(blk.h / 5));
      for (let bi = 0; bi < 4; bi++) {
        const by = -hh + 10 + bi * bandH;
        if (by + 10 > hh - 6) break;
        ctx.fillStyle = bandColors[bi % bandColors.length];
        ctx.globalAlpha = 0.42;
        ctx.fillRect(-hw + 4, by, blk.w - 8, Math.min(14, hh - by - 4));
      }
      ctx.globalAlpha = 1;
      // Sunlit sandy mesa top ridge
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-hw + 4, -hh + 3, blk.w - 8, 7);
    } else if (style === 'redwood_bark') {
      // Colossal Ancient Redwood Tree Trunk with deep fluted vertical bark ridges!
      ctx.fillStyle = '#6b2e1e';
      ctx.strokeStyle = '#3b150c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
      ctx.fill();
      ctx.stroke();
      // Deep vertical fluted bark furrows
      ctx.strokeStyle = '#471a0f';
      ctx.lineWidth = 3;
      for (let bx = -hw + 14; bx < hw - 10; bx += 16) {
        ctx.beginPath();
        ctx.moveTo(bx, -hh + 4);
        ctx.quadraticCurveTo(bx + 3, 0, bx - 2, hh - 4);
        ctx.stroke();
      }
      // Warm cinnamon bark highlight stripe
      ctx.fillStyle = 'rgba(180, 83, 52, 0.35)';
      ctx.fillRect(-hw * 0.55, -hh + 4, blk.w * 0.28, blk.h - 8);
    } else if (style === 'volcanic_basalt') {
      // Dark Volcanic Basalt Rock Columns veined with glowing molten orange-gold magma cracks!
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 6);
      ctx.fill();
      ctx.stroke();
      // Basalt columnar facets
      ctx.fillStyle = '#3f3f46';
      for (let bx = -hw + 8; bx < hw - 18; bx += 34) {
        ctx.fillRect(bx, -hh + 5, 16, blk.h - 10);
      }
      // Glowing magma fissures
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.4;
      for (let lx = -hw + 32; lx < hw - 24; lx += 68) {
        ctx.beginPath();
        ctx.moveTo(lx, hh - 6);
        ctx.lineTo(lx - 10, 0);
        ctx.lineTo(lx + 8, -hh + 10);
        ctx.stroke();
      }
    } else if (style === 'marble_colonnade') {
      // Sculpted cream Carrara marble fluted colonnade pillars & classical dentil entablature slabs!
      ctx.fillStyle = '#f8f5ec';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Fluted vertical grooves
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.lineWidth = 1.6;
        for (let fx = -hw + 7; fx <= hw - 7; fx += 6) {
          ctx.beginPath();
          ctx.moveTo(fx, -hh + 12);
          ctx.lineTo(fx, hh - 12);
          ctx.stroke();
        }
        // Sculpted golden-trimmed Corinthian capital & plinth base
        ctx.fillStyle = '#e7e2d3';
        ctx.fillRect(-hw - 2, -hh, blk.w + 4, 10);
        ctx.strokeRect(-hw - 2, -hh, blk.w + 4, 10);
        ctx.fillRect(-hw - 2, hh - 10, blk.w + 4, 10);
        ctx.strokeRect(-hw - 2, hh - 10, blk.w + 4, 10);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(-hw, -hh + 9, blk.w, 2.5);
      } else {
        // Classical veined marble cornice slab with dentil frieze
        ctx.fillStyle = '#e7e2d3';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 6);
        ctx.fillStyle = '#94a3b8';
        for (let dx = -hw + 10; dx < hw - 8; dx += 14) {
          ctx.fillRect(dx, hh - 6, 7, 4);
        }
        ctx.fillStyle = 'rgba(217, 119, 6, 0.55)';
        ctx.fillRect(-hw + 2, -hh + 8, blk.w - 4, 2.2);
      }
    } else if (style === 'gothic_rib') {
      // Carved cathedral limestone ashlar with clustered vertical Gothic stone ribs & chamfered stringcourses!
      ctx.fillStyle = blk.material === 'roof' ? '#475569' : '#cbd5e1';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();

      if (blk.h > blk.w) {
        // Vertical clustered Gothic shaft ribs
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-hw + 4, -hh + 10, 4, blk.h - 20);
        ctx.fillRect(hw - 8, -hh + 10, 4, blk.h - 20);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(-2, -hh + 8, 4, blk.h - 16);
        // Carved Gothic stone impost capital & trefoil band
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-hw - 1, -hh, blk.w + 2, 9);
        ctx.strokeRect(-hw - 1, -hh, blk.w + 2, 9);
        ctx.fillRect(-hw - 1, hh - 9, blk.w + 2, 9);
        ctx.strokeRect(-hw - 1, hh - 9, blk.w + 2, 9);
      } else {
        // Chiseled gothic stringcourse cornice with dark pointed arches underneath (batched into 1 path!)
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 5);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let ax = -hw + 14; ax < hw - 14; ax += 24) {
          ctx.moveTo(ax + 2, hh - 2);
          ctx.arc(ax + 12, hh - 2, 10, Math.PI, 0);
        }
        ctx.stroke();
      }
    } else if (style === 'art_deco_gold') {
      // Sleek Metropolis obsidian-slate & brushed Art-Deco gilded brass architecture!
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(2);

      if (blk.h > blk.w) {
        // Vertical brushed gold pilasters & stepped chevron medallions (batched into 1 path!)
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-hw + 3, -hh + 4, 3.5, blk.h - 8);
        ctx.fillRect(hw - 6.5, -hh + 4, 3.5, blk.h - 8);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        for (let cy = -hh + 18; cy < hh - 12; cy += 28) {
          ctx.moveTo(0, cy - 5);
          ctx.lineTo(5, cy);
          ctx.lineTo(0, cy + 5);
          ctx.lineTo(-5, cy);
          ctx.closePath();
        }
        ctx.fill();
      } else {
        // Stepped golden Art-Deco sunburst fascia trim (batched into 1 path!)
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-hw + 2, -hh + 2, blk.w - 4, 4.5);
        ctx.fillRect(-hw + 2, hh - 6.5, blk.w - 4, 3.5);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let sx = -hw + 16; sx < hw - 16; sx += 26) {
          ctx.moveTo(sx - 8, 3);
          ctx.lineTo(sx, -3);
          ctx.lineTo(sx + 8, 3);
        }
        ctx.stroke();
      }
    } else if (style === 'copper_mansard') {
      // Rich Parisian verdigris-turquoise oxidized copper mansard decks & gilded cornice brackets!
      ctx.fillStyle = '#1f7a6e';
      ctx.strokeStyle = '#0f3d37';
      ctx.lineWidth = 2.4;
      fillStrokeBlockRect(4);

      // Sunlit aqua verdigris ridge highlight
      ctx.fillStyle = 'rgba(153, 246, 228, 0.34)';
      ctx.fillRect(-hw + 3, -hh + 2, blk.w - 6, 5);
      // Standing copper seams & gilded trim line (batched into 1 path!)
      ctx.strokeStyle = 'rgba(15, 61, 55, 0.45)';
      ctx.lineWidth = 1.8;
      if (blk.w >= blk.h) {
        ctx.beginPath();
        for (let sx = -hw + 20; sx < hw - 14; sx += 22) {
          ctx.moveTo(sx, -hh + 2);
          ctx.lineTo(sx, hh - 2);
        }
        ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-hw + 2, hh - 5, blk.w - 4, 3);
      } else {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-hw + 2, -hh + 3, blk.w - 4, 4);
        ctx.fillRect(-hw + 2, hh - 7, blk.w - 4, 4);
      }
    } else if (blk.material === 'glass') {
      ctx.fillStyle = 'rgba(155, 216, 240, 0.72)';
      ctx.strokeStyle = '#25637a';
      ctx.lineWidth = 2.5;
      fillStrokeBlockRect(3);

      // Diagonal glass shine streak
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh + 12);
      ctx.lineTo(hw - 4, -hh + 26);
      ctx.moveTo(-hw + 4, 4);
      ctx.lineTo(hw - 4, 18);
      ctx.stroke();
    } else if (blk.material === 'brick') {
      ctx.fillStyle = blk.team === 'left' ? '#bd5442' : '#5f6f87';
      ctx.strokeStyle = '#2e1d1a';
      ctx.lineWidth = 2.2;
      fillStrokeBlockRect(3);

      // Brick mortar lines (batched into 1 path!)
      ctx.strokeStyle = 'rgba(255, 245, 235, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let y = -hh + 14; y < hh - 4; y += 16) {
        ctx.moveTo(-hw + 2, y);
        ctx.lineTo(hw - 2, y);
      }
      ctx.stroke();
      // Chimney stone crown cap if brick is a chimney
      if (blk.propKind === 'chimney') {
        ctx.fillStyle = '#334155';
        ctx.fillRect(-hw - 3, -hh - 3, blk.w + 6, 7);
        ctx.strokeRect(-hw - 3, -hh - 3, blk.w + 6, 7);
      } else if (!blk.isLandscape && blk.h > blk.w * 2 && blk.h >= 68) {
        // Subtle architectural stone capital & plinth molding on tall masonry piers
        ctx.fillStyle = 'rgba(241, 245, 249, 0.25)';
        ctx.fillRect(-hw + 1, -hh + 1, blk.w - 2, 5);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.fillRect(-hw + 1, hh - 6, blk.w - 2, 5);
      }
    } else if (blk.material === 'roof') {
      ctx.fillStyle = TEAM_META[blk.team].roofColor;
      ctx.strokeStyle = '#261414';
      ctx.lineWidth = 2.5;
      fillStrokeBlockRect(5);

      // Shingle accent strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(-hw + 4, -hh + 3, blk.w - 8, 5);
    } else {
      // Warm honey wood plank
      ctx.fillStyle = mat.fill;
      ctx.strokeStyle = mat.stroke;
      ctx.lineWidth = 2.2;
      fillStrokeBlockRect(3);
      ctx.stroke();

      // Wood grain line & nail dots
      ctx.strokeStyle = 'rgba(120, 72, 32, 0.35)';
      ctx.lineWidth = 1.5;
      if (blk.w > blk.h) {
        ctx.beginPath();
        ctx.moveTo(-hw + 12, -2);
        ctx.lineTo(hw - 12, -2);
        ctx.moveTo(-hw + 26, 4);
        ctx.lineTo(hw - 20, 4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-2, -hh + 10);
        ctx.lineTo(-2, hh - 10);
        ctx.stroke();
      }
      ctx.fillStyle = '#5c3415';
      ctx.beginPath();
      ctx.arc(-hw + 6, -hh + 6, 2, 0, Math.PI * 2);
      ctx.arc(hw - 6, hh - 6, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Clear, progressive 3-stage cartoon damage cracks & chipped edges directly on block surfaces
    const stress = blk.stress ?? 0;
    const isDamaged = hpRatio < 0.88;
    if (isDamaged || stress > 0.7) {
      // Fast deterministic per-block seed so crack layout stays crisp and unique without flickering
      let seed = 2166136261;
      for (let i = 0; i < blk.id.length; i++) {
        seed = Math.imul(seed ^ blk.id.charCodeAt(i), 16777619);
      }
      const flipX = (seed & 1) === 0 ? 1 : -1;
      const flipY = (seed & 2) === 0 ? 1 : -1;
      const jitter = (((seed >>> 4) & 31) / 31 - 0.5) * 0.24;

      const stage3 = hpRatio < 0.35;
      const stage2 = hpRatio < 0.62;
      const isGlass = blk.material === 'glass';
      const isHorizontal = blk.w > blk.h * 1.35;
      const isVertical = blk.h > blk.w * 1.35;

      // Subtle darker wear wash on heavily battered masonry/timber blocks
      if (!isGlass && stage2) {
        ctx.fillStyle = stage3 ? 'rgba(15, 23, 42, 0.17)' : 'rgba(15, 23, 42, 0.08)';
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
        ctx.fill();
      }

      const drawCrackPaths = (ox: number, oy: number) => {
        ctx.beginPath();
        if (isGlass) {
          // Starburst spiderweb cracks radiating from an impact focal point
          const cx = hw * jitter * flipX + ox;
          const cy = hh * jitter * flipY + oy;
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + hw * 0.65 * flipX, cy - hh * 0.55 * flipY);
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx - hw * 0.58 * flipX, cy + hh * 0.48 * flipY);
          if (stage2) {
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + hw * 0.45 * flipX, cy + hh * 0.68 * flipY);
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx - hw * 0.62 * flipX, cy - hh * 0.42 * flipY);
          }
          if (stage3) {
            ctx.moveTo(cx + hw * 0.26 * flipX, cy - hh * 0.22 * flipY);
            ctx.lineTo(cx + hw * 0.22 * flipX, cy + hh * 0.3 * flipY);
            ctx.moveTo(cx - hw * 0.26 * flipX, cy + hh * 0.2 * flipY);
            ctx.lineTo(cx - hw * 0.28 * flipX, cy - hh * 0.26 * flipY);
          }
        } else if (isHorizontal) {
          // Horizontal beams/roofs: crisp flexural vertical/diagonal cracks across beam depth
          const x0 = hw * jitter * flipX + ox;
          ctx.moveTo(x0 - 4 * flipX, -hh + oy);
          ctx.lineTo(x0 + 3 * flipX, -hh * 0.15 + oy);
          ctx.lineTo(x0 - 2 * flipX, hh * 0.48 + oy);
          if (stage2) {
            ctx.lineTo(x0 + 4 * flipX, hh + oy);
            // Fork branch along the wood grain / mortar course
            ctx.moveTo(x0 + 3 * flipX, -hh * 0.15 + oy);
            ctx.lineTo(x0 + Math.min(hw * 0.55, 28) * flipX, -hh * 0.42 + oy);
            // Second crack further along the span
            const x1 = -hw * (0.42 + jitter * 0.35) * flipX + ox;
            ctx.moveTo(x1, hh + oy);
            ctx.lineTo(x1 + 4 * flipX, hh * 0.1 + oy);
            ctx.lineTo(x1 - 3 * flipX, -hh * 0.52 + oy);
          }
          if (stage3) {
            const x2 = hw * (0.46 - jitter * 0.25) * flipX + ox;
            ctx.moveTo(x2, -hh + oy);
            ctx.lineTo(x2 - 5 * flipX, 0 + oy);
            ctx.lineTo(x2 + 4 * flipX, hh + oy);
            // Longitudinal split connecting fractures
            ctx.moveTo(x0 - 2 * flipX, hh * 0.48 + oy);
            ctx.lineTo(x2 - 5 * flipX, 0 + oy);
          }
        } else if (isVertical) {
          // Vertical columns/walls: diagonal shear cracks across column width
          const y0 = hh * jitter * flipY + oy;
          ctx.moveTo(-hw * flipX + ox, y0 - 5 * flipY);
          ctx.lineTo(hw * 0.1 * flipX + ox, y0 + 2 * flipY);
          ctx.lineTo(hw * 0.72 * flipX + ox, y0 + 7 * flipY);
          if (stage2) {
            ctx.lineTo(hw * flipX + ox, y0 + 11 * flipY);
            // Fork crack climbing the pillar
            ctx.moveTo(hw * 0.1 * flipX + ox, y0 + 2 * flipY);
            ctx.lineTo(-hw * 0.45 * flipX + ox, y0 + Math.min(hh * 0.48, 26) * flipY);
            // Second shear crack on opposite half
            const y1 = -hh * (0.44 + jitter * 0.3) * flipY + oy;
            ctx.moveTo(hw * flipX + ox, y1 - 3 * flipY);
            ctx.lineTo(-hw * 0.2 * flipX + ox, y1 + 4 * flipY);
            ctx.lineTo(-hw * 0.75 * flipX + ox, y1 + 9 * flipY);
          }
          if (stage3) {
            const y2 = hh * (0.48 - jitter * 0.25) * flipY + oy;
            ctx.moveTo(-hw * flipX + ox, y2 + 4 * flipY);
            ctx.lineTo(hw * 0.15 * flipX + ox, y2 - 3 * flipY);
            ctx.lineTo(hw * flipX + ox, y2 + 5 * flipY);
            // Vertical core split
            ctx.moveTo(hw * 0.1 * flipX + ox, y0 + 2 * flipY);
            ctx.lineTo(hw * 0.15 * flipX + ox, y2 - 3 * flipY);
          }
        } else {
          // Square masonry/prop blocks: jagged cross fractures
          const cx = hw * jitter * flipX + ox;
          const cy = hh * jitter * flipY + oy;
          ctx.moveTo(-hw * 0.78 * flipX + ox, -hh * 0.62 * flipY + oy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(hw * 0.74 * flipX + ox, hh * 0.56 * flipY + oy);
          if (stage2) {
            ctx.moveTo(cx, cy);
            ctx.lineTo(-hw * 0.55 * flipX + ox, hh * 0.76 * flipY + oy);
            ctx.moveTo(cx, cy);
            ctx.lineTo(hw * 0.64 * flipX + ox, -hh * 0.58 * flipY + oy);
          }
          if (stage3) {
            ctx.moveTo(-hw * 0.32 * flipX + ox, -hh * 0.85 * flipY + oy);
            ctx.lineTo(cx, cy);
            ctx.lineTo(hw * 0.28 * flipX + ox, hh * 0.85 * flipY + oy);
          }
        }
        ctx.stroke();
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Crisp inner highlight bevel so cracks read sharply even on darker brick/roof surfaces
      if (!isGlass) {
        ctx.strokeStyle = 'rgba(255, 250, 235, 0.28)';
        ctx.lineWidth = stage3 ? 2.4 : stage2 ? 1.9 : 1.4;
        drawCrackPaths(1, 1);
      }

      // Main cartoon dark fracture stroke (or icy white on glass)
      ctx.strokeStyle = isGlass
        ? stage3
          ? 'rgba(255, 255, 255, 0.96)'
          : 'rgba(240, 249, 255, 0.88)'
        : stage3
          ? 'rgba(18, 12, 10, 0.92)'
          : stage2
            ? 'rgba(24, 16, 14, 0.84)'
            : 'rgba(28, 20, 16, 0.72)';
      ctx.lineWidth = isGlass ? (stage3 ? 2.0 : 1.5) : stage3 ? 2.4 : stage2 ? 1.9 : 1.45;
      drawCrackPaths(0, 0);

      // Chipped-out mortar/timber notches along block edges at stage 2 & stage 3
      if (!isGlass && stage2) {
        ctx.fillStyle = 'rgba(20, 14, 12, 0.78)';
        const chipSize = stage3 ? 5.2 : 3.8;
        ctx.beginPath();
        if (isHorizontal) {
          const cx = hw * jitter * flipX;
          ctx.moveTo(cx - chipSize, -hh);
          ctx.lineTo(cx, -hh + chipSize * 0.95);
          ctx.lineTo(cx + chipSize * 0.85, -hh);
          if (stage3) {
            const cx2 = -hw * 0.42 * flipX;
            ctx.moveTo(cx2 - chipSize, hh);
            ctx.lineTo(cx2 + chipSize * 0.2, hh - chipSize * 0.95);
            ctx.lineTo(cx2 + chipSize, hh);
          }
        } else {
          const cy = hh * jitter * flipY;
          ctx.moveTo(-hw * flipX, cy - chipSize);
          ctx.lineTo(-hw * flipX + chipSize * 0.95 * flipX, cy);
          ctx.lineTo(-hw * flipX, cy + chipSize * 0.85);
          if (stage3) {
            const cy2 = -hh * 0.44 * flipY;
            ctx.moveTo(hw * flipX, cy2 - chipSize);
            ctx.lineTo(hw * flipX - chipSize * 0.95 * flipX, cy2 + chipSize * 0.15);
            ctx.lineTo(hw * flipX, cy2 + chipSize);
          }
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // Jagged splintered/chiseled fracture teeth on dynamically snapped beams & columns!
    if (blk.fractured && blk.fractureSide) {
      const horizontal = blk.w >= blk.h;
      const sign = blk.fractureSide === 'end' ? 1 : -1;
      ctx.fillStyle = blk.material === 'wood' ? '#fde68a' : blk.material === 'brick' ? '#cbd5e1' : '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (horizontal) {
        const edgeX = sign * hw;
        ctx.moveTo(edgeX - sign * 3, -hh + 1);
        ctx.lineTo(edgeX + sign * 6, -hh * 0.45);
        ctx.lineTo(edgeX - sign * 4, 0);
        ctx.lineTo(edgeX + sign * 5, hh * 0.5);
        ctx.lineTo(edgeX - sign * 3, hh - 1);
      } else {
        const edgeY = sign * hh;
        ctx.moveTo(-hw + 1, edgeY - sign * 3);
        ctx.lineTo(-hw * 0.45, edgeY + sign * 6);
        ctx.lineTo(0, edgeY - sign * 4);
        ctx.lineTo(hw * 0.5, edgeY + sign * 5);
        ctx.lineTo(hw - 1, edgeY - sign * 3);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Brief incandescent white impact flash when a block takes direct damage or fractures!
    if ((blk.hitFlash ?? 0) > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, (blk.hitFlash ?? 0) * 5.2).toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
    }

    // Tactical elemental (fire/electric), critical load-bearing stress, overhang creak & interactive prop glints!
    if (blk.material === 'prop') {
      drawInteractivePropGlint(ctx, blk, hw, hh, nowSec);
    }
    if (blk.burning || blk.electrified || blk.criticalWeak || blk.overhangCreaking || blk.loadBearing) {
      drawBlockElementalAndStressOverlays(ctx, blk, hw, hh, nowSec);
    }

    ctx.restore();
  }

  private drawDebris(ctx: CanvasRenderingContext2D, deb: DebrisState): void {
    if (deb.alpha <= 0.02) return;
    const hw = deb.w / 2;
    const hh = deb.h / 2;
    ctx.save();
    ctx.globalAlpha = deb.alpha;
    ctx.translate(deb.x, deb.y);
    ctx.rotate(deb.angle);

    if (deb.material === 'glass') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.82)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh * 0.6);
      ctx.lineTo(hw * 0.85, -hh);
      ctx.lineTo(hw, hh * 0.75);
      ctx.lineTo(-hw * 0.7, hh);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = deb.fill;
      ctx.strokeStyle = deb.stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, deb.w, deb.h, 2);
      ctx.fill();
      ctx.stroke();

      // Splinter grain / masonry highlight
      ctx.strokeStyle = deb.material === 'wood' ? 'rgba(120, 72, 32, 0.42)' : 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, 0);
      ctx.lineTo(hw - 3, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPropBlock(
    ctx: CanvasRenderingContext2D,
    blk: BlockState,
    hw: number,
    hh: number,
    nowSec: number
  ): void {
    const kind = blk.propKind ?? 'plant';

    if (kind === 'gas_grill') {
      drawGasGrillProp(ctx, blk, hw, hh, nowSec);
      return;
    }
    if (kind === 'bonus_crate') {
      drawBonusCrateProp(ctx, blk, hw, hh, nowSec);
      return;
    }

    if (kind === 'tnt') {
      // Explosive red powder keg / TNT barrel — pulses white-hot & swells when chain-reaction fuse is sizzling!
      const isSizzling = (blk.tntFuse ?? 0) > 0;
      const sizzleFlash = isSizzling && Math.floor(nowSec * 36) % 2 === 0;
      if (isSizzling) {
        const swell = 1.07 + 0.05 * Math.sin(nowSec * 52);
        ctx.scale(swell, swell);
        ctx.fillStyle = 'rgba(251, 146, 60, 0.38)';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(hw, hh) + 12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = sizzleFlash ? '#fef08a' : '#dc2626';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -hh + 4, blk.w - 2, blk.h - 4, 6);
      ctx.fill();
      ctx.stroke();

      // Dark iron barrel hoops
      ctx.fillStyle = sizzleFlash ? '#f97316' : '#334155';
      ctx.fillRect(-hw + 1, -hh + 10, blk.w - 2, 4);
      ctx.fillRect(-hw + 1, hh - 10, blk.w - 2, 4);

      // Yellow hazard center label with crisp "TNT"
      ctx.fillStyle = sizzleFlash ? '#ffffff' : '#facc15';
      ctx.fillRect(-hw + 3, -6, blk.w - 6, 15);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, 2);

      // Fuse & flickering spark on top
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 4);
      ctx.quadraticCurveTo(4, -hh - 3, 7, -hh - 1);
      ctx.stroke();
      const spark = Math.floor(nowSec * (isSizzling ? 38 : 18)) % 2 === 0;
      ctx.fillStyle = spark ? '#ffffff' : '#f97316';
      ctx.beginPath();
      ctx.arc(8, -hh - 1, isSizzling ? (spark ? 7.5 : 5.2) : spark ? 4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'rolling_boulder') {
      // Colossal perched/rolling granite crush boulder with rotating rock facets & chiseled cracks!
      const r = Math.min(hw, hh);
      if (blk.boulderActive) {
        // Subtle kinetic dust/impact halo while actively barreling through structures
        ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer sculpted granite body
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Lower-right shadow crescent
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.arc(r * 0.14, r * 0.16, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Upper-left sunlit stone facet (rotates with boulder so spinning roll is crystal clear!)
      ctx.fillStyle = '#a8a29e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.28, r * 0.44, r * 0.3, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Crisp specular pebble highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.18, r * 0.11, -0.55, 0, Math.PI * 2);
      ctx.fill();

      // Heavy carved stone strata bands & rugged surface cracks so rotation reads vividly
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, r * 0.08);
      ctx.lineTo(-r * 0.12, -r * 0.06);
      ctx.lineTo(r * 0.32, r * 0.2);
      ctx.moveTo(-r * 0.12, -r * 0.06);
      ctx.lineTo(r * 0.18, -r * 0.46);
      ctx.moveTo(r * 0.12, r * 0.48);
      ctx.lineTo(r * 0.48, r * 0.32);
      ctx.stroke();

      // Small moss/lichen accent patch & darker stone pockmarks
      ctx.fillStyle = '#44403c';
      ctx.beginPath();
      ctx.arc(r * 0.34, -r * 0.14, r * 0.11, 0, Math.PI * 2);
      ctx.arc(-r * 0.26, r * 0.38, r * 0.09, 0, Math.PI * 2);
      ctx.fill();

      // Re-stroke outer silhouette crisp so shading stays strictly inside the circle
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'clock') {
      // Giant gilded Victorian clockface with live ticking hands!
      const r = Math.min(hw, hh) - 1;
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 12 Roman tick marks
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const inner = i % 3 === 0 ? r - 12 : r - 9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
        ctx.stroke();
      }
      // Animated ticking minute & hour hands
      const minA = nowSec * 0.65 - Math.PI / 2;
      const hrA = nowSec * 0.08 + 0.8;
      ctx.strokeStyle = '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(hrA) * (r * 0.44), Math.sin(hrA) * (r * 0.44));
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(minA) * (r * 0.65), Math.sin(minA) * (r * 0.65));
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'lantern') {
      // Glowing crimson & gold Zen temple lantern with warm halo!
      const glow = 0.25 + 0.1 * Math.sin(nowSec * 4.5 + blk.x);
      ctx.fillStyle = `rgba(253, 224, 71, ${glow})`;
      ctx.beginPath();
      ctx.arc(0, -2, hw + 12, 0, Math.PI * 2);
      ctx.fill();

      // Wooden lantern stand post
      ctx.fillStyle = '#422006';
      ctx.fillRect(-3, 6, 6, hh - 6);
      ctx.fillRect(-9, hh - 4, 18, 4);

      // Ribbed paper lantern body
      ctx.fillStyle = blk.team === 'left' ? '#ef4444' : '#f59e0b';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -6, hw * 0.82, hh * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Warm inner paper core & gold caps
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(0, -6, hw * 0.36, hh * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-7, -hh + 3, 14, 4);
      ctx.fillRect(-7, 6, 14, 4);
    } else if (kind === 'telescope') {
      // Brass refractor telescope on tripod aimed skyward!
      const aimDir = blk.team === 'left' ? 1 : -1;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(-12, hh);
      ctx.moveTo(0, -4);
      ctx.lineTo(12, hh);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, hh);
      ctx.stroke();

      ctx.save();
      ctx.translate(0, -8);
      ctx.rotate(aimDir > 0 ? -0.45 : Math.PI + 0.45);
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -5, 36, 10, 3);
      ctx.fill();
      ctx.stroke();
      // Flared brass lens barrel & cyan glass lens
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(14, -7, 7, 14);
      ctx.strokeRect(14, -7, 7, 14);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(20, -6, 3, 12);
      ctx.restore();
    } else if (kind === 'helm') {
      // 8-spoke wooden pirate ship wheel with gleaming brass hub!
      ctx.fillStyle = '#5c2d16';
      ctx.fillRect(-4, 4, 8, hh - 4);
      const r = Math.min(hw, hh * 0.65);
      ctx.strokeStyle = '#783c1c';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.sin(nowSec * 0.9) * 0.2;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(Math.cos(a) * (r + 5), -6 + Math.sin(a) * (r + 5));
        ctx.stroke();
      }
      ctx.strokeStyle = '#4a2310';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, -6, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -6, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'couch') {
      // Cozy plush living-room sofa with throw pillows!
      const fabric = blk.team === 'left' ? '#dc2626' : '#2563eb';
      const darkFabric = blk.team === 'left' ? '#991b1b' : '#1e40af';
      ctx.fillStyle = darkFabric;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      // Backrest
      ctx.beginPath();
      ctx.roundRect(-hw + 3, -hh + 2, blk.w - 6, hh + 4, 6);
      ctx.fill();
      ctx.stroke();
      // Seat cushions
      ctx.fillStyle = fabric;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, 0, blk.w - 2, hh - 3, 5);
      ctx.fill();
      ctx.stroke();
      // Armrests
      ctx.beginPath();
      ctx.roundRect(-hw, -4, 9, hh + 2, 4);
      ctx.roundRect(hw - 9, -4, 9, hh + 2, 4);
      ctx.fill();
      ctx.stroke();
      // Golden throw pillow
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(-hw + 10, -8, 12, 10, 3);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'arcade') {
      // Retro neon-screened arcade cabinet!
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -hh, blk.w - 2, blk.h, 4);
      ctx.fill();
      ctx.stroke();

      // Glowing magenta/amber top marquee
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-hw + 4, -hh + 3, blk.w - 8, 8);
      // Glowing pixel screen
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(-hw + 5, -hh + 14, blk.w - 10, 17);
      // Animated pixel dot on screen
      const px = Math.sin(nowSec * 4) * 6;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px - 2, -hh + 21, 4, 4);
      // Control deck + joystick
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw + 3, 6, blk.w - 6, 7);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-5, 5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(6, 7, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'crystal') {
      // Pulsing glowing sci-fi energy crystal on steel lab pedestal!
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5 + blk.x);
      ctx.fillStyle = `rgba(34, 211, 238, ${0.22 + pulse * 0.2})`;
      ctx.beginPath();
      ctx.arc(0, -6, hw + 10, 0, Math.PI * 2);
      ctx.fill();

      // Steel pedestal base
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-hw + 3, hh - 12, blk.w - 6, 12);
      ctx.strokeRect(-hw + 3, hh - 12, blk.w - 6, 12);

      // Faceted glowing crystal shard
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 2);
      ctx.lineTo(hw - 4, -4);
      ctx.lineTo(hw - 7, hh - 12);
      ctx.lineTo(-hw + 7, hh - 12);
      ctx.lineTo(-hw + 4, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright white inner facet highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.moveTo(0, -hh + 5);
      ctx.lineTo(4, -3);
      ctx.lineTo(-2, hh - 14);
      ctx.lineTo(-6, -4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'bell') {
      // Gleaming cast-gold temple / cathedral bell hanging from timber yoke!
      ctx.fillStyle = '#5c3415';
      ctx.fillRect(-hw, -hh + 2, blk.w, 6);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh + 2, blk.w, 6);

      // Bell body
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.moveTo(-8, -hh + 8);
      ctx.lineTo(8, -hh + 8);
      ctx.quadraticCurveTo(11, 2, hw - 2, hh - 7);
      ctx.lineTo(-hw + 2, hh - 7);
      ctx.quadraticCurveTo(-11, 2, -8, -hh + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shine highlight & bronze clapper
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -hh + 13);
      ctx.quadraticCurveTo(-6, 0, -9, hh - 11);
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(0, hh - 5, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'firework_stash') {
      // Vibrant reactive Firework Rocket Stash Crate — bursts into 3 whistling starburst rockets when hit!
      // Wooden crate box
      ctx.fillStyle = '#b45309';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-hw + 1, -2, blk.w - 2, hh + 2, 4);
      ctx.fill();
      ctx.stroke();

      // Festive magenta & gold hazard stripe across crate front
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(-hw + 3, 5, blk.w - 6, 12);
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BOOM', 0, 11);

      // 3 protruding colorful striped bottle rockets peeking out the top!
      const rocketSpecs = [
        { ox: -9, rot: -0.18, cone: '#ef4444' },
        { ox: 0, rot: 0, cone: '#ec4899' },
        { ox: 9, rot: 0.18, cone: '#38bdf8' },
      ];
      for (const rk of rocketSpecs) {
        ctx.save();
        ctx.translate(rk.ox, -2);
        ctx.rotate(rk.rot);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-4, -15, 8, 15);
        ctx.strokeRect(-4, -15, 8, 15);
        ctx.fillStyle = rk.cone;
        ctx.beginPath();
        ctx.moveTo(-6, -15);
        ctx.lineTo(0, -24);
        ctx.lineTo(6, -15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Flickering fuse spark at top
      const spark = Math.floor(nowSec * 22) % 2 === 0;
      ctx.fillStyle = spark ? '#fef08a' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(2, -hh + 3, spark ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'steam_boiler') {
      // Riveted burnished copper pressure boiler — hisses & rockets straight up through ceilings when ruptured!
      const isHot = (blk.boilerFuse ?? 0) > 0 || Boolean(blk.boilerLaunching);
      if (isHot) {
        const swell = 1.06 + 0.05 * Math.sin(nowSec * 48);
        ctx.scale(swell, swell);
        // Blazing downward rocket steam jet plume!
        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-hw * 0.6, hh - 2);
        ctx.lineTo(0, hh + 34 + Math.sin(nowSec * 42) * 8);
        ctx.lineTo(hw * 0.6, hh - 2);
        ctx.closePath();
        ctx.fill();
      }
      // Copper boiler cylinder
      ctx.fillStyle = isHot && Math.floor(nowSec * 30) % 2 === 0 ? '#f97316' : '#c2592a';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hh + 6, blk.w - 4, blk.h - 8, 10);
      ctx.fill();
      ctx.stroke();

      // Brass pressure bands
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-hw + 2, -hh + 14, blk.w - 4, 4);
      ctx.fillRect(-hw + 2, hh - 14, blk.w - 4, 4);

      // Circular white pressure gauge dial with jittering red needle
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -1, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const needleA = isHot ? -0.2 + Math.sin(nowSec * 45) * 0.35 : -1.2 + Math.sin(nowSec * 3.5 + blk.x) * 0.25;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(Math.cos(needleA) * 6.5, -1 + Math.sin(needleA) * 6.5);
      ctx.stroke();

      // Top steam valve pipe & red handwheel
      ctx.fillStyle = '#475569';
      ctx.fillRect(-3, -hh, 6, 8);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-9, -hh, 18, 3.5);
    } else if (kind === 'chandelier') {
      // Ornate tiered gilded crystal candelabrum pedestal — shatters in a sparkling shower when broken!
      const glow = 0.24 + 0.08 * Math.sin(nowSec * 6.2 + blk.x);
      ctx.fillStyle = `rgba(254, 240, 138, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, -8, hw + 10, 0, Math.PI * 2);
      ctx.fill();

      // Ornate gilded central pedestal & tripod foot
      ctx.strokeStyle = '#ca8a04';
      ctx.fillStyle = '#eab308';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 10);
      ctx.lineTo(0, hh - 4);
      ctx.stroke();
      ctx.fillRect(-11, hh - 5, 22, 5);
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-11, hh - 5, 22, 5);

      // Sweeping golden branching arms
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw + 5, -6);
      ctx.quadraticCurveTo(0, 8, hw - 5, -6);
      ctx.moveTo(-hw * 0.62, -18);
      ctx.quadraticCurveTo(0, -8, hw * 0.62, -18);
      ctx.stroke();

      // Sparkling cyan crystal teardrops dangling beneath arms
      ctx.fillStyle = '#bae6fd';
      for (const cx of [-hw + 8, -hw * 0.45, 0, hw * 0.45, hw - 8]) {
        ctx.beginPath();
        ctx.moveTo(cx, 1);
        ctx.lineTo(cx + 3, 7);
        ctx.lineTo(cx, 11);
        ctx.lineTo(cx - 3, 7);
        ctx.closePath();
        ctx.fill();
      }
      // Flickering golden candle flames along tiers
      for (const [fx, fy] of [
        [-hw + 5, -10],
        [hw - 5, -10],
        [-hw * 0.62, -22],
        [0, -hh + 7],
        [hw * 0.62, -22],
      ]) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx - 1.5, fy + 1, 3, 5);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(fx, fy - 1, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'lamp') {
      // Warm glowing standing floor lamp with pleated lampshade!
      ctx.fillStyle = 'rgba(254, 240, 138, 0.34)';
      ctx.beginPath();
      ctx.arc(0, -hh + 14, 22, 0, Math.PI * 2);
      ctx.fill();

      // Brass pole & weighted base
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 16);
      ctx.lineTo(0, hh - 3);
      ctx.stroke();
      ctx.fillStyle = '#a16207';
      ctx.fillRect(-9, hh - 4, 18, 4);

      // Lampshade trapezoid
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -hh + 2);
      ctx.lineTo(7, -hh + 2);
      ctx.lineTo(hw, -hh + 20);
      ctx.lineTo(-hw, -hh + 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'tv') {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh + 6, blk.w, blk.h - 6, 5);
      ctx.fill();
      ctx.stroke();
      // Glowing screen
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(-hw + 5, -hh + 11, blk.w - 10, blk.h - 18);
      // Rabbit-ear antennas
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-4, -hh + 6);
      ctx.lineTo(-10, -hh - 5);
      ctx.moveTo(4, -hh + 6);
      ctx.lineTo(10, -hh - 5);
      ctx.stroke();
    } else if (kind === 'bookshelf') {
      ctx.fillStyle = '#854d27';
      ctx.strokeStyle = '#422006';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
      ctx.fill();
      ctx.stroke();
      const colors = ['#ef4444', '#3b82f6', '#eab308', '#10b981'];
      for (let row = 0; row < 2; row++) {
        const y = -hh + 7 + row * 22;
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = colors[(i + row * 2) % colors.length];
          ctx.fillRect(-hw + 4 + i * 6.5, y, 5, 16);
        }
      }
    } else {
      // Potted shrub
      ctx.fillStyle = '#c2410c';
      ctx.strokeStyle = '#431407';
      ctx.lineWidth = 2;
      ctx.fillRect(-hw + 4, 2, blk.w - 8, hh - 2);
      ctx.strokeRect(-hw + 4, 2, blk.w - 8, hh - 2);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(0, -6, 13, 0, Math.PI * 2);
      ctx.arc(-8, -2, 8, 0, Math.PI * 2);
      ctx.arc(8, -2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawNeighbor(
    ctx: CanvasRenderingContext2D,
    nbr: NeighborState,
    isActiveShooter: boolean,
    incomingThreat: ProjectileState | null,
    nowSec: number,
    activeAim: AimPreview | null = null,
    activeWeapon: WeaponId = nbr.signatureWeapon,
    isAiThinking = false,
    cheering = false,
    isOvercharged = false,
    hasWmdCrown = false,
    isEnemyOfActive = false
  ): void {
    if (!nbr.alive && nbr.koTimer <= 0) return;

    const facing = nbr.team === 'left' ? 1 : -1;
    const bScale = nbr.bodyScale ?? 1;
    const cheerHop = cheering && nbr.alive ? Math.abs(Math.sin(nowSec * 14 + nbr.index)) * 9 : 0;
    const bob = nbr.alive ? Math.sin(nowSec * 3.8 + nbr.index * 1.7) * 1.8 - cheerHop : 0;
    const threatDist = incomingThreat ? Math.hypot(incomingThreat.x - nbr.x, incomingThreat.y - nbr.y) : 9999;
    const panicked = nbr.alive && threatDist < 230 && incomingThreat?.team !== nbr.team;

    // Anticipation pose while actively pulling back slingshot!
    let aimPower = 0;
    if (isActiveShooter && activeAim && activeAim.active && nbr.alive) {
      aimPower = computeSlingshotVelocity(activeAim.pull, activeAim.weapon).powerRatio;
    }
    const strainTrembleX = aimPower > 0.9 ? Math.sin(nowSec * 58) * 1.4 * ((aimPower - 0.9) / 0.1) : 0;
    const strainTrembleY = aimPower > 0.9 ? Math.cos(nowSec * 64) * 1.1 * ((aimPower - 0.9) / 0.1) : 0;
    const anticipationAngle = -facing * aimPower * 0.24;

    // Soft grounded contact shadow, active shooter pulsing spotlight & gameplay status auras behind body
    if (nbr.alive && Math.abs(nbr.angle) < 0.35) {
      drawGroundedContactShadow(ctx, nbr.x, nbr.y + 20 * bScale, 17 * bScale, 0.28);
    }
    if (isActiveShooter && nbr.alive) {
      drawShooterSpotlight(ctx, nbr, nowSec);
    }
    if (nbr.alive && (isOvercharged || nbr.lastStandActive || (nbr.bracedTurns ?? 0) > 0 || hasWmdCrown)) {
      drawNeighborStatusAuras(ctx, nbr, nowSec, isOvercharged, hasWmdCrown);
    }

    ctx.save();
    ctx.translate(nbr.x + strainTrembleX, nbr.y + bob + strainTrembleY);
    ctx.rotate(nbr.angle + anticipationAngle);
    if (!nbr.alive) {
      ctx.globalAlpha = Math.max(0, Math.min(1, nbr.koTimer));
    }

    // Dynamic landing/shockwave squash & stretch + slingshot crouch + OG family bodyScale anchored at feet
    const dynSquash = (nbr.squash ?? 0) + aimPower * 0.14;
    const scaleY = Math.max(0.68, Math.min(1.36, (1 + bob * 0.025) * (1 - dynSquash)));
    const scaleX = 1 / scaleY;
    ctx.translate(0, 20 * (1 - scaleY * bScale));
    ctx.scale(scaleX * bScale, scaleY * bScale);

    // Flailing slapstick hands when staggering, squashed, panicked, or cheering!
    if (nbr.alive && (Math.abs(nbr.angle) > 0.12 || panicked || cheering || Math.abs(dynSquash) > 0.08)) {
      const wave = Math.sin(nowSec * 22 + nbr.index) * 5;
      const liftY = cheering ? -10 : -4;
      ctx.fillStyle = nbr.hitFlash > 0.25 ? '#ffffff' : nbr.skinColor;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-19, liftY + wave, 4.2, 0, Math.PI * 2);
      ctx.arc(19, liftY - wave, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Torso / shirt
    ctx.fillStyle = nbr.hitFlash > 0.25 ? '#ffffff' : nbr.shirtColor;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-15, -2, 30, 22, 10);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.fillStyle = nbr.hitFlash > 0.25 ? '#ffffff' : nbr.skinColor;
    ctx.beginPath();
    ctx.arc(0, -11, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Expressive eyes
    const blinking = nbr.alive && Math.sin(nowSec * 1.1 + nbr.index * 3.1) > 0.96;
    const eyeX = facing * 4;
    if (!nbr.alive) {
      // X-X KO eyes
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      [-4, 5].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(eyeX + ox - 3, -15);
        ctx.lineTo(eyeX + ox + 3, -9);
        ctx.moveTo(eyeX + ox + 3, -15);
        ctx.lineTo(eyeX + ox - 3, -9);
        ctx.stroke();
      });
    } else if (blinking) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(eyeX - 6, -12);
      ctx.lineTo(eyeX - 1, -12);
      ctx.moveTo(eyeX + 2, -12);
      ctx.lineTo(eyeX + 7, -12);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eyeX - 3, -12, panicked ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.arc(eyeX + 5, -12, panicked ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeX - 3 + facing * 1, -12, 1.8, 0, Math.PI * 2);
      ctx.arc(eyeX + 5 + facing * 1, -12, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Angry feuding eyebrows when active shooter!
      if (isActiveShooter) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(eyeX - 6, -18);
        ctx.lineTo(eyeX, -15);
        ctx.moveTo(eyeX + 8, -18);
        ctx.lineTo(eyeX + 2, -15);
        ctx.stroke();
      }
    }

    // Mouth / Toddler Pacifier
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    if (nbr.hatStyle === 'pacifier') {
      ctx.fillStyle = nbr.team === 'left' ? '#f472b6' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(eyeX + 2, -4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(eyeX + 2 + facing * 3.5, -3.5, 3.2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (panicked) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(eyeX + 1, -4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (isActiveShooter && aimPower > 0.72) {
      // Gritting teeth under high slingshot tension!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.fillRect(eyeX - 3.5, -6, 9, 4.2);
      ctx.strokeRect(eyeX - 3.5, -6, 9, 4.2);
      ctx.beginPath();
      ctx.moveTo(eyeX - 0.5, -6);
      ctx.lineTo(eyeX - 0.5, -1.8);
      ctx.moveTo(eyeX + 2.5, -6);
      ctx.lineTo(eyeX + 2.5, -1.8);
      ctx.stroke();
    } else if (nbr.alive) {
      ctx.beginPath();
      ctx.arc(eyeX + 1, -5, 4, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Distinct Hat / Hair Silhouette (including OG Toddler Curl, Builder Hard Hat & Sniper Beret)
    ctx.fillStyle = nbr.hairColor;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    if (nbr.hatStyle === 'chef') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, -25, 7, 0, Math.PI * 2);
      ctx.arc(5, -25, 7, 0, Math.PI * 2);
      ctx.arc(0, -29, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (nbr.hatStyle === 'bun') {
      ctx.beginPath();
      ctx.arc(-facing * 10, -22, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (nbr.hatStyle === 'cap') {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, -17, 13, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(facing > 0 ? 0 : -18, -19, 18, 4);
    } else if (nbr.hatStyle === 'beanie') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, -17, 13, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -30, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (nbr.hatStyle === 'visor') {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-13, -22, 26, 5);
      ctx.fillRect(facing > 0 ? 4 : -18, -21, 14, 4);
    } else if (nbr.hatStyle === 'pacifier') {
      // Cute toddler hair curl on top of baby head!
      ctx.strokeStyle = nbr.hairColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -27, 4.5, 0.2 * Math.PI, 1.65 * Math.PI);
      ctx.stroke();
    } else if (nbr.hatStyle === 'hard_hat') {
      // Heavy yellow construction helmet!
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -18, 14.5, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-17, -19, 34, 4);
      ctx.strokeRect(-17, -19, 34, 4);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-3, -32, 6, 13);
    } else if (nbr.hatStyle === 'beret') {
      // Slanted commando sniper beret with gold badge!
      ctx.fillStyle = nbr.team === 'left' ? '#991b1b' : '#1e3a8a';
      ctx.beginPath();
      ctx.ellipse(-facing * 2, -24, 15, 6.5, -facing * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(facing * 5, -23, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // headband
      ctx.fillStyle = '#10b981';
      ctx.fillRect(-13, -20, 26, 5);
    }

    // Readied signature weapon held cleanly by active shooter, and miniature holstered weapon on ALL living neighbors!
    if (nbr.alive) {
      if (isActiveShooter) {
        drawHeldWeaponProp(ctx, activeWeapon, facing, aimPower);
      } else {
        ctx.save();
        ctx.globalAlpha = (nbr.cooldownTurns ?? 0) > 0 ? 0.42 : 0.72;
        ctx.scale(0.78, 0.78);
        drawHeldWeaponProp(ctx, nbr.signatureWeapon, facing, 0);
        ctx.restore();
      }
    }

    ctx.restore();

    // Spinning cartoon dizzy stars over KO'd neighbor during ragdoll topple
    if (!nbr.alive && nbr.koTimer > 0) {
      drawKoDizzyStars(ctx, nbr, nowSec);
    }

    // Non-rotated Energy Forcefield Shield Bubble (granted by Shield Sky Surprise!)
    if (nbr.alive && (nbr.shieldHp ?? 0) > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2 + nbr.index);
      const r = 34 * (nbr.bodyScale ?? 1);
      ctx.save();
      const sGrad = ctx.createRadialGradient(nbr.x, nbr.y - 4, r * 0.25, nbr.x, nbr.y - 4, r);
      sGrad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
      sGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.24)');
      sGrad.addColorStop(1, 'rgba(186, 230, 253, 0.52)');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(nbr.x, nbr.y - 4, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.68 + pulse * 0.28).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(nbr.x, nbr.y - 4, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Zoom-compensated floating HP/shield bar & pulsing critical-execute threat marker (<= 25 HP!)
    if (nbr.alive && (nbr.hp < nbr.maxHp || (nbr.shieldHp ?? 0) > 0)) {
      const barScale = computeZoomLabelScale(this.camera.zoom, 0.92, 2.1);
      const bw = 40;
      const bh = 6.5;
      const ratio = Math.max(0, nbr.hp / Math.max(1, nbr.maxHp));
      const isCritical = isEnemyOfActive && nbr.hp <= 25;

      ctx.save();
      ctx.translate(nbr.x, nbr.y - 44 * bScale);
      ctx.scale(barScale, barScale);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = isCritical ? '#ef4444' : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = isCritical ? 1.6 : 1;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(-bw / 2 + 1.2, -bh / 2 + 1.2, (bw - 2.4) * ratio, bh - 2.4);

      if ((nbr.shieldHp ?? 0) > 0) {
        const sRatio = Math.min(1, (nbr.shieldHp ?? 0) / 40);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-bw / 2 + 1.2, -bh / 2 - 4, (bw - 2.4) * sRatio, 3);
      }

      if (isCritical) {
        // Pulsing red one-shot execution alert badge!
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 12);
        ctx.fillStyle = `rgba(239, 68, 68, ${(0.75 + pulse * 0.25).toFixed(2)})`;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bw / 2 + 8, 0, 5.2 + pulse * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', bw / 2 + 8, 0.5);
      }
      ctx.restore();
    }

    if (isActiveShooter && nbr.alive) {
      drawShooterNameplateAndArrow(ctx, nbr, activeWeapon, nowSec, this.camera.zoom, isAiThinking);
    }
  }

  private drawAimPreview(
    ctx: CanvasRenderingContext2D,
    aim: AimPreview,
    wind: number,
    gravityMult = 1,
    nowSec = 0,
    snap?: WorldSnapshot
  ): void {
    const { velocity, powerRatio, valid } = computeSlingshotVelocity(aim.pull, aim.weapon);
    const pullMag = Math.min(MAX_PULL_DISTANCE, Math.hypot(aim.pull.x, aim.pull.y));
    const pullAngle = Math.atan2(aim.pull.y, aim.pull.x);
    const handleX = aim.origin.x + Math.cos(pullAngle) * pullMag;
    const handleY = aim.origin.y + Math.sin(pullAngle) * pullMag;

    ctx.save();
    // Wooden slingshot fork anchor
    ctx.strokeStyle = '#5c3415';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(aim.origin.x, aim.origin.y + 18);
    ctx.lineTo(aim.origin.x, aim.origin.y + 4);
    ctx.lineTo(aim.origin.x - 10, aim.origin.y - 10);
    ctx.moveTo(aim.origin.x, aim.origin.y + 4);
    ctx.lineTo(aim.origin.x + 10, aim.origin.y - 10);
    ctx.stroke();

    // Elastic rubber bands tapering under tension + smooth amber -> orange -> crimson ramp!
    const bandColor = powerRatio > 0.82 ? '#ef4444' : powerRatio > 0.5 ? '#f97316' : '#fbbf24';
    ctx.strokeStyle = bandColor;
    ctx.lineWidth = Math.max(2.6, 6.4 - powerRatio * 3.6);
    ctx.beginPath();
    ctx.moveTo(aim.origin.x - 10, aim.origin.y - 10);
    ctx.lineTo(handleX, handleY);
    ctx.lineTo(aim.origin.x + 10, aim.origin.y - 10);
    ctx.stroke();

    // Collision-aware weapon-smart sightline (first-hit reticle, wind drift stub, steel bounce, portal exit & blast rings!)
    if (valid) {
      if (snap) {
        drawWeaponSmartSightline(ctx, aim, velocity, wind, gravityMult, snap, nowSec);
      } else {
        const steps = aim.weapon === 'sniper' ? 54 : 45;
        const pts = predictTrajectory(aim.origin, velocity, wind, steps, 1 / 42, aim.weapon, gravityMult);
        const isMoonG = gravityMult < 0.9;
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          const alpha = Math.max(0.1, 1 - i / pts.length);
          const radius = Math.max(2.4, 6.4 * alpha);
          ctx.fillStyle = isMoonG
            ? `rgba(216, 180, 254, ${alpha * 0.96})`
            : `rgba(255, 255, 255, ${alpha * 0.92})`;
          ctx.strokeStyle = `rgba(15, 23, 42, ${alpha * 0.65})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Draw loaded projectile inside the pulled slingshot pouch using TRUE weapon radius & synced nowSec!
    const previewAngle =
      aim.weapon === 'sniper' || aim.weapon === 'babzooka' || aim.weapon === 'bird' || aim.weapon === 'mole'
        ? Math.atan2(velocity.y || 0, velocity.x || (aim.team === 'left' ? 1 : -1))
        : 0;
    const weaponRadius = WEAPONS[aim.weapon]?.radius ?? 17;
    this.drawProjectile(
      ctx,
      {
        id: 'preview',
        weapon: aim.weapon,
        team: aim.team,
        x: handleX,
        y: handleY,
        vx: velocity.x,
        vy: velocity.y,
        angle: previewAngle,
        radius: weaponRadius,
        fuseRemaining: 2,
        abilityUsed: false,
        bounces: 0,
        armedToExplode: false,
        age: 0,
      },
      nowSec
    );

    // Zoom-compensated Power % · Launch Angle° readout beside pouch
    if (valid) {
      const labelScale = computeZoomLabelScale(this.camera.zoom, 0.85, 2.0);
      const launchAngleDeg = Math.round((Math.atan2(-velocity.y, Math.abs(velocity.x) || 0.001) * 180) / Math.PI);
      const pctText = `${Math.round(powerRatio * 100)}% · ${launchAngleDeg}°`;
      ctx.save();
      ctx.translate(handleX, handleY + weaponRadius + 18 * labelScale);
      ctx.scale(labelScale, labelScale);
      ctx.font = '800 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeText(pctText, 0, 0);
      ctx.fillStyle = powerRatio > 0.85 ? '#fef08a' : '#ffffff';
      ctx.fillText(pctText, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawMysteryBox(ctx: CanvasRenderingContext2D, mb: MysteryBoxState): void {
    const r = mb.radius;
    const size = r * 2;
    ctx.save();
    // Strictly stationary at exact fixed world coordinates (zero bobbing, zero sway)
    ctx.translate(mb.x, mb.y);

    // Subtle static warm golden aura behind the crate (2 fast concentric circles — 0 createRadialGradient!)
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Subtle static dashed target ring so players can line up slingshot arcs cleanly
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cartoony golden-amber wooden Mystery Box body
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-r, -r, size, size, 8);
    ctx.fill();
    ctx.stroke();

    // Recessed inner bright gold wood panel
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-r + 6, -r + 6, size - 12, size - 12, 4);
    ctx.fill();
    ctx.stroke();

    // Subtle horizontal wood plank seams
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r + 7, -r * 0.25);
    ctx.lineTo(r - 7, -r * 0.25);
    ctx.moveTo(-r + 7, r * 0.28);
    ctx.lineTo(r - 7, r * 0.28);
    ctx.stroke();

    // Top beveled highlight strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillRect(-r + 7, -r + 7, size - 14, 5);

    // 4 brass/iron corner rivets (batched into 1 path!)
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    const inset = r - 6;
    ctx.beginPath();
    ctx.arc(-inset, -inset, 3, 0, Math.PI * 2);
    ctx.moveTo(inset + 3, -inset);
    ctx.arc(inset, -inset, 3, 0, Math.PI * 2);
    ctx.moveTo(-inset + 3, inset);
    ctx.arc(-inset, inset, 3, 0, Math.PI * 2);
    ctx.moveTo(inset + 3, inset);
    ctx.arc(inset, inset, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp bold "?" Mystery emblem in center
    ctx.font = '800 32px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#78350f';
    ctx.strokeText('?', 0, 2);
    ctx.fillStyle = '#fffbeb';
    ctx.fillText('?', 0, 2);

    // Crisp zoom-compensated label underneath
    const mScale = computeZoomLabelScale(this.camera.zoom, 0.9, 1.8);
    ctx.save();
    ctx.translate(0, r + 16 * mScale);
    ctx.scale(mScale, mScale);
    ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeText('MYSTERY', 0, 0);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('MYSTERY', 0, 0);
    ctx.restore();

    ctx.restore();
  }

  private drawArenaGadget(
    ctx: CanvasRenderingContext2D,
    g: ArenaGadgetState,
    nowSec: number
  ): void {
    const pulse = g.pulseTimer ?? 0;
    ctx.save();
    ctx.translate(g.x, g.y);

    if (g.kind === 'portal') {
      const r = g.radius;
      const col = g.color;
      const sec = g.secondaryColor ?? '#ffffff';
      const spin = nowSec * 3.4 * (g.id.endsWith('_a') ? 1 : -1);
      const scalePop = 1 + pulse * 0.28;
      ctx.scale(scalePop, scalePop);

      // Luminous vortex halo (2 concentric circles — 0 createRadialGradient!)
      ctx.fillStyle = `${col}26`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `${col}44`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // Deep dark portal event horizon core
      ctx.fillStyle = '#090d16';
      ctx.strokeStyle = col;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Swirling energy arcs inside the portal ring
      ctx.save();
      ctx.rotate(spin);
      ctx.strokeStyle = sec;
      ctx.lineWidth = 3.4;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, a0, a0 + 1.15);
        ctx.stroke();
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) {
        const a0 = (i * Math.PI * 2) / 3 + 0.55;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, a0, a0 + 1.0);
        ctx.stroke();
      }
      ctx.restore();

      const gScale = computeZoomLabelScale(this.camera.zoom, 0.9, 1.75);
      ctx.save();
      ctx.translate(0, r + 15 * gScale);
      ctx.scale(gScale, gScale);
      ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText('WARP', 0, 0);
      ctx.fillStyle = sec;
      ctx.fillText('WARP', 0, 0);
      ctx.restore();
    } else if (g.kind === 'bumper') {
      const r = g.radius;
      const col = g.color;
      const sec = g.secondaryColor ?? '#fef08a';
      const pop = 1 + pulse * 0.34;
      ctx.scale(pop, pop);

      // Expanding neon bounce flash ring
      if (pulse > 0.02) {
        ctx.strokeStyle = sec;
        ctx.globalAlpha = Math.min(1, pulse * 1.8);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r + (1 - pulse) * 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Outer glowing pinball bumper ring (2 concentric circles — 0 createRadialGradient!)
      ctx.fillStyle = `${col}28`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `${col}48`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner metallic star cap
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.rotate(nowSec * 1.8);
      ctx.fillStyle = sec;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 0.48 : r * 0.22;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const bScale = computeZoomLabelScale(this.camera.zoom, 0.9, 1.75);
      ctx.save();
      ctx.translate(0, r + 15 * bScale);
      ctx.scale(bScale, bScale);
      ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText('BOOST', 0, 0);
      ctx.fillStyle = sec;
      ctx.fillText('BOOST', 0, 0);
      ctx.restore();
    } else if (g.kind === 'jetstream') {
      const w = g.width ?? 470;
      const h = g.height ?? 82;
      const hw = w * 0.5;
      const hh = h * 0.5;
      const col = g.color;

      // Translucent aerodynamic wind tunnel corridor
      const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
      grad.addColorStop(0.2, `rgba(56, 189, 248, ${(0.22 + pulse * 0.28).toFixed(2)})`);
      grad.addColorStop(0.8, `rgba(56, 189, 248, ${(0.22 + pulse * 0.28).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.05)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, hh);
      ctx.fill();

      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.52 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, hh);
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated bi-directional speed-chevron pulses racing across the wind tunnel!
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.84)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const offset = ((nowSec * 170 + i * (w / 6)) % (w - 50)) - hw + 25;
        ctx.beginPath();
        ctx.moveTo(offset - 10, -14);
        ctx.lineTo(offset + 6, 0);
        ctx.lineTo(offset - 10, 14);
        ctx.stroke();
      }

      const jScale = computeZoomLabelScale(this.camera.zoom, 0.9, 1.75);
      ctx.save();
      ctx.translate(0, hh + 14 * jScale);
      ctx.scale(jScale, jScale);
      ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeText('TURBO JETSTREAM', 0, 0);
      ctx.fillStyle = col;
      ctx.fillText('TURBO JETSTREAM', 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSkySurprise(
    ctx: CanvasRenderingContext2D,
    s: SkySurpriseState,
    nowSec: number
  ): void {
    const sway = Math.sin(nowSec * 3.1 + s.x * 0.01) * 0.07;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(sway);

    // Subtle luminous prize aura behind the drifting surprise (2 concentric circles — 0 createRadialGradient!)
    ctx.fillStyle = `${s.color}22`;
    ctx.beginPath();
    ctx.arc(0, 6, s.radius * 2.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `${s.color}38`;
    ctx.beginPath();
    ctx.arc(0, 6, s.radius * 1.35, 0, Math.PI * 2);
    ctx.fill();

    if (s.kind === 'balloon') {
      const r = s.radius;
      // Tether ropes to dangling reward crate
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, r * 0.78);
      ctx.lineTo(-14, r + 14);
      ctx.moveTo(12, r * 0.78);
      ctx.lineTo(14, r + 14);
      ctx.stroke();

      // Warm flickering burner flame below envelope neck
      ctx.fillStyle = Math.floor(nowSec * 16) % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(0, r * 0.85, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // Plump striped Hot-Air Balloon envelope!
      ctx.fillStyle = s.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, r * 0.76);
      ctx.bezierCurveTo(-r * 1.25, r * 0.25, -r * 1.15, -r * 1.05, 0, -r * 1.05);
      ctx.bezierCurveTo(r * 1.15, -r * 1.05, r * 1.25, r * 0.25, 12, r * 0.76);
      ctx.closePath();
      ctx.fill();

      ctx.stroke();

      // Contrasting curved vertical balloon gore stripe (exact bezier — 0 ctx.clip()!)
      ctx.fillStyle = s.accentColor;
      ctx.beginPath();
      ctx.moveTo(-5, r * 0.74);
      ctx.bezierCurveTo(-r * 0.52, r * 0.22, -r * 0.48, -r * 0.96, 0, -r * 1.03);
      ctx.bezierCurveTo(r * 0.48, -r * 0.96, r * 0.52, r * 0.22, 5, r * 0.74);
      ctx.closePath();
      ctx.fill();
    } else {
      // Billowing Silk Parachute Canopy + Shroud Lines!
      const r = s.radius + 4;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (const sx of [-r * 0.88, -r * 0.35, r * 0.35, r * 0.88]) {
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx * 0.35, r + 12);
      }
      ctx.stroke();
      ctx.fillStyle = s.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 2, r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Center parachute gore panel (exact interior semi-ellipse — 0 ctx.clip()!)
      ctx.fillStyle = s.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.36, r, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 2, r, Math.PI, 0);
      ctx.closePath();
      ctx.stroke();
    }

    // Dangling glowing Mystery Reward Crate below balloon/parachute!
    const crateY = s.radius + 26;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-24, crateY - 16, 48, 32, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = s.color;
    ctx.fillRect(-20, crateY - 12, 40, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeText(s.label, 0, crateY + 1);
    ctx.fillText(s.label, 0, crateY + 1);

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileState, nowSec: number): void {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    const r = proj.radius;

    // Fiery golden Power Shot aura when projectile collected a Mystery Box blast boost!
    if (proj.boosted && proj.id !== 'preview') {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 22);
      ctx.save();
      const grad = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r + 18 + pulse * 6);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      grad.addColorStop(0.6, 'rgba(249, 115, 22, 0.32)');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r + 18 + pulse * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sleek aerodynamic velocity slipstream streak behind fast projectiles
    if (proj.id !== 'preview') {
      const speed = Math.hypot(proj.vx, proj.vy);
      if (speed > 6.5) {
        const streakLen = Math.min(proj.weapon === 'sniper' ? 115 : 68, (speed - 5) * 3.4);
        const ux = -proj.vx / speed;
        const uy = -proj.vy / speed;
        ctx.save();
        ctx.strokeStyle =
          proj.weapon === 'sniper'
            ? 'rgba(248, 113, 113, 0.65)'
            : proj.weapon === 'babzooka'
              ? 'rgba(251, 146, 60, 0.52)'
              : proj.weapon === 'firework' && proj.abilityUsed
                ? 'rgba(244, 114, 182, 0.48)'
                : proj.weapon === 'holy'
                  ? 'rgba(254, 240, 138, 0.42)'
                  : 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = Math.max(4, r * 0.62);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ux * r * 0.5, uy * r * 0.5);
        ctx.lineTo(ux * (r * 0.5 + streakLen), uy * (r * 0.5 + streakLen));
        ctx.stroke();
        ctx.restore();
      }
    }

    // World-aligned special halos / beams (non-rotated)
    if (proj.weapon === 'cow' && (proj.bounces >= 1 || proj.armedToExplode)) {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * (proj.bounces >= 2 || proj.armedToExplode ? 26 : 14));
      ctx.strokeStyle =
        proj.bounces >= 2 || proj.armedToExplode
          ? `rgba(239, 68, 68, ${0.45 + pulse * 0.45})`
          : `rgba(245, 158, 11, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (proj.weapon === 'holy' && proj.variant === 'singing') {
      // Glorious angelic golden sunburst halo while singing HALLELUJAH!
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 18);
      ctx.save();
      ctx.rotate(nowSec * 1.8);
      ctx.fillStyle = `rgba(254, 240, 138, ${0.38 + pulse * 0.25})`;
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-6, -r * 0.8);
        ctx.lineTo(0, -r * (2.6 + pulse * 0.7));
        ctx.lineTo(6, -r * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 14 + pulse * 10, 0, Math.PI * 2);
      ctx.stroke();
    } else if (proj.weapon === 'donkey' && proj.variant === 'flare' && proj.id !== 'preview') {
      // Red laser target column preview beaming skyward from the flare
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.38)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -500);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (proj.weapon === 'donkey' && proj.variant === 'donkey') {
      // Falling seismic wind streaks above the plummeting Concrete Donkey
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.7)';
      ctx.lineWidth = 3;
      for (const ox of [-28, 0, 28]) {
        ctx.beginPath();
        ctx.moveTo(ox, -r - 8);
        ctx.lineTo(ox, -r - 58 - ((nowSec * 180 + Math.abs(ox)) % 28));
        ctx.stroke();
      }
    } else if (proj.weapon === 'banana' && proj.fuseRemaining > 0 && proj.fuseRemaining < 0.85 && proj.id !== 'preview') {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 24);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.4 + pulse * 0.45})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 8 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Flap-charge dots beneath Death Bird in flight
    if (proj.weapon === 'bird' && proj.id !== 'preview' && (proj.abilityChargesLeft ?? 0) > 0) {
      const left = proj.abilityChargesLeft ?? 0;
      for (let i = 0; i < left; i++) {
        const ox = (i - (left - 1) / 2) * 8;
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ox, r + 10, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.rotate(proj.angle);
    if (proj.weapon === 'bird' && Math.cos(proj.angle) < 0) {
      // Keep leftward-flying Death Bird right-side-up while pitching along velocity vector!
      ctx.scale(1, -1);
    }

    if (drawBonusProjectile(ctx, proj, r, nowSec)) {
      ctx.restore();
      return;
    }

    if (proj.weapon === 'cow') {
      // CATACOW: Inflated bouncy dairy cow that swells & flashes hot before MEGA MOO-BOOM!
      const hotFlash = (proj.bounces >= 2 || proj.armedToExplode) && Math.floor(nowSec * 16) % 2 === 0;
      const swell = 1 + proj.bounces * 0.08 + (proj.armedToExplode ? 0.12 : 0);
      ctx.scale(swell, swell);

      ctx.fillStyle = hotFlash ? '#fecaca' : '#ffffff';
      ctx.strokeStyle = hotFlash ? '#dc2626' : '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, -r * 0.3, r * 0.35, r * 0.25, 0.5, 0, Math.PI * 2);
      ctx.ellipse(r * 0.4, r * 0.25, r * 0.28, r * 0.22, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.28, r * 0.48, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.65);
      ctx.lineTo(-r * 0.88, -r * 1.05);
      ctx.lineTo(-r * 0.2, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 0.55, -r * 0.65);
      ctx.lineTo(r * 0.88, -r * 1.05);
      ctx.lineTo(r * 0.2, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-5, -4, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.weapon === 'sniper') {
      // TODDLER SNIPER: Sleek brass & crimson armor-piercing sniper cartridge (+ supersonic shock cone!)
      if (proj.id !== 'preview') {
        ctx.strokeStyle = 'rgba(254, 202, 202, 0.72)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, -r * 1.35);
        ctx.lineTo(r * 1.65, 0);
        ctx.lineTo(-r * 0.4, r * 1.35);
        ctx.stroke();
      }
      // Brass casing
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-r * 1.35, -r * 0.55, r * 1.45, r * 1.1, 2);
      ctx.fill();
      ctx.stroke();

      // Crimson armor-piercing spitzer bullet tip pointing +X
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.52);
      ctx.quadraticCurveTo(r * 1.1, -r * 0.42, r * 1.75, 0);
      ctx.quadraticCurveTo(r * 1.1, r * 0.42, r * 0.1, r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular gleam
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(-r * 1.1, -r * 0.34, r * 1.2, r * 0.22);
    } else if (proj.weapon === 'bird') {
      // DEATH BIRD: Plump flappy Neighborhood bomber bird with flapping wings & red bandana
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const wingLift = Math.sin(nowSec * 28) * 6;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(-3, wingLift * 0.35, r * 0.62, r * 0.36, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r + 2, -r * 0.45, r * 2 - 4, 4.5);

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(r * 0.72, -3);
      ctx.lineTo(r * 1.42, 1);
      ctx.lineTo(r * 0.72, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.35, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.42, -3, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.weapon === 'cannon') {
      // TRIPLE CANNON: Heavy iron demolition cannonball with red danger band & burning fuse
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, -0.6, 1.2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.34, r * 0.26, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(8, -r - 9, 13, -r - 5);
      ctx.stroke();

      ctx.fillStyle = Math.floor(nowSec * 20) % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(13, -r - 5, 4.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.weapon === 'boulder') {
      // STONE THROWER: Craggy faceted granite boulder with moss & fracture veins!
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      const verts = 8;
      for (let i = 0; i < verts; i++) {
        const a = (Math.PI * 2 * i) / verts;
        const rad = r * (i % 2 === 0 ? 1.04 : 0.88);
        const vx = Math.cos(a) * rad;
        const vy = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lighter granite facet & moss tuft
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.45);
      ctx.lineTo(r * 0.25, -r * 0.68);
      ctx.lineTo(r * 0.15, -r * 0.05);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, r * 0.35, r * 0.28, r * 0.16, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.1);
      ctx.lineTo(r * 0.35, r * 0.28);
      ctx.stroke();
    } else if (proj.weapon === 'babzooka') {
      // BABZOOKA: Heavy fin-stabilized olive & hazard-orange RPG warhead pointing +X!
      const flicker = Math.sin(nowSec * 36) * 5;
      if (proj.id !== 'preview') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-r * 1.05, -r * 0.45);
        ctx.lineTo(-r * 2.35 - Math.abs(flicker), 0);
        ctx.lineTo(-r * 1.05, r * 0.45);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-r * 1.05, -r * 0.24);
        ctx.lineTo(-r * 1.75, 0);
        ctx.lineTo(-r * 1.05, r * 0.24);
        ctx.closePath();
        ctx.fill();
      }

      // Stabilizer tail fins
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, -r * 0.35);
      ctx.lineTo(-r * 1.45, -r * 0.95);
      ctx.lineTo(-r * 0.65, -r * 0.35);
      ctx.moveTo(-r * 1.15, r * 0.35);
      ctx.lineTo(-r * 1.45, r * 0.95);
      ctx.lineTo(-r * 0.65, r * 0.35);
      ctx.fill();
      ctx.stroke();

      // Olive drab rocket tube
      ctx.fillStyle = '#4d7c0f';
      ctx.beginPath();
      ctx.roundRect(-r * 1.05, -r * 0.46, r * 1.35, r * 0.92, 3);
      ctx.fill();
      ctx.stroke();

      // Hazard orange bulbous RPG warhead cone
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.68);
      ctx.lineTo(r * 1.38, 0);
      ctx.lineTo(r * 0.2, r * 0.68);
      ctx.lineTo(-r * 0.15, r * 0.46);
      ctx.lineTo(-r * 0.15, -r * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Yellow warning band
      ctx.fillStyle = '#facc15';
      ctx.fillRect(r * 0.12, -r * 0.56, r * 0.22, r * 1.12);
    } else if (proj.weapon === 'firework') {
      // FIREWORKS: Red & white striped bottle rocket with blazing flame cone when turbo-boosted!
      if (proj.abilityUsed) {
        const flicker = Math.sin(nowSec * 38) * 5;
        ctx.fillStyle = '#ec4899';
        ctx.beginPath();
        ctx.moveTo(-r * 0.65, r * 0.75);
        ctx.lineTo(0, r * 2.55 + flicker);
        ctx.lineTo(r * 0.65, r * 0.75);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, r * 0.75);
        ctx.lineTo(0, r * 1.85 + flicker * 0.6);
        ctx.lineTo(r * 0.34, r * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      // Wooden guide stick
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, r * 0.5);
      ctx.lineTo(4, r * 1.45);
      ctx.stroke();

      // Striped rocket cylinder
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.55, -r * 0.55, r * 1.1, r * 1.35, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-r * 0.5, -r * 0.15, r * 1.0, r * 0.32);
      ctx.fillRect(-r * 0.5, r * 0.35, r * 1.0, r * 0.25);

      // Pointed nose cone
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.5);
      ctx.lineTo(0, -r * 1.5);
      ctx.lineTo(r * 0.75, -r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (proj.weapon === 'banana') {
      // BANANA BOMB (Worms W.M.D): Iconic curved golden banana!
      const s = proj.isMini ? 0.85 : 1.15;
      ctx.scale(s, s);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -r * 0.55);
      ctx.quadraticCurveTo(0, r * 1.05, r * 0.9, -r * 0.45);
      ctx.quadraticCurveTo(r * 0.1, r * 0.22, -r * 0.85, -r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Banana stem tips
      ctx.fillStyle = '#713f12';
      ctx.beginPath();
      ctx.arc(-r * 0.85, -r * 0.55, 2.8, 0, Math.PI * 2);
      ctx.arc(r * 0.9, -r * 0.45, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Highlight arc
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.05);
      ctx.quadraticCurveTo(0, r * 0.42, r * 0.48, -r * 0.05);
      ctx.stroke();
    } else if (proj.weapon === 'holy') {
      // HOLY HAND GRENADE (Worms W.M.D): Gilded orb with crimson band & golden cross!
      const glow = proj.variant === 'singing' && Math.floor(nowSec * 16) % 2 === 0;
      ctx.fillStyle = glow ? '#fef08a' : '#eab308';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 2, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crimson royal band
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-r * 0.84, -1, r * 1.68, 5);
      ctx.strokeRect(-r * 0.84, -1, r * 1.68, 5);

      // Golden cross finial on top
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.fillRect(-2.5, -r * 1.52, 5, r * 0.8);
      ctx.strokeRect(-2.5, -r * 1.52, 5, r * 0.8);
      ctx.fillRect(-7.5, -r * 1.24, 15, 4.5);
      ctx.strokeRect(-7.5, -r * 1.24, 15, 4.5);
    } else if (proj.weapon === 'donkey' && proj.variant === 'donkey') {
      // CONCRETE DONKEY STATUE (Worms W.M.D): Massive chiseled stone donkey smashing downward!
      // Stone legs
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-26, 8, 13, 28, 3);
      ctx.roundRect(13, 8, 13, 28, 3);
      ctx.fill();
      ctx.stroke();

      // Heavy carved stone torso
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(-34, -18, 68, 32, 10);
      ctx.fill();
      ctx.stroke();

      // Stone donkey head & boxy snout
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(12, -36, 28, 24, 6);
      ctx.fill();
      ctx.stroke();

      // Long iconic stone donkey ears!
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.ellipse(16, -45, 5, 13, -0.25, 0, Math.PI * 2);
      ctx.ellipse(26, -46, 5, 13, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Angry chiseled brow & eye
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(28, -26, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(22, -31);
      ctx.lineTo(33, -28);
      ctx.stroke();

      // Carved stone cracks on flank
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, -10);
      ctx.lineTo(-8, -2);
      ctx.lineTo(-14, 7);
      ctx.moveTo(-8, -2);
      ctx.lineTo(4, 3);
      ctx.stroke();
    } else {
      // CONCRETE DONKEY TARGET FLARE (in pouch or mid-air before donkey drop)
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.55, -r * 0.9, r * 1.1, r * 1.8, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-r * 0.45, -2.5, r * 0.9, 5);

      // Glowing flare tip spark
      ctx.fillStyle = Math.floor(nowSec * 22) % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(0, -r * 1.15, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, shockwaves: ShockwaveState[]): void {
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      const progress = Math.max(0, Math.min(1, sw.radius / Math.max(1, sw.maxRadius)));
      const alpha = (1 - progress) * (1 - progress);
      if (alpha <= 0.01) continue;

      ctx.save();
      // Soft atmospheric air-compression refraction band behind the wavefront
      ctx.globalAlpha = alpha * 0.26;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 14 + (1 - progress) * 18;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(4, sw.radius - 6), 0, Math.PI * 2);
      ctx.stroke();

      // Crisp supersonic pressure leading edge synced 1:1 with physics hit radius!
      ctx.globalAlpha = alpha * 0.78;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.5 + (1 - progress) * 5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(4, sw.radius), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawEffects(
    ctx: CanvasRenderingContext2D,
    pool: ParticlePool,
    neighbors: ReadonlyArray<NeighborState> = []
  ): void {
    // Incandescent radial blast core flashes
    drawBlastFlashes(ctx, pool.flashes);

    // Crackling lightning bolts & warp portal energy tethers
    for (let i = 0; i < pool.bolts.length; i++) {
      const b = pool.bolts[i];
      if (!b.active) continue;
      const alpha = Math.max(0, b.life / b.maxLife);
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const segs = Math.max(5, Math.min(12, Math.round(len / 34)));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawJagged = (width: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        for (let s = 1; s < segs; s++) {
          const t = s / segs;
          const jag = Math.sin(b.seed + s * 13.7 + b.life * 40) * 16;
          ctx.lineTo(b.x1 + dx * t + nx * jag, b.y1 + dy * t + ny * jag);
        }
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      };
      drawJagged(9, b.color);
      drawJagged(3.4, '#ffffff');
      ctx.restore();
    }

    // Shockwave rings
    for (let i = 0; i < pool.rings.length; i++) {
      const r = pool.rings[i];
      if (!r.active) continue;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 + alpha * 6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Pooled particles
    for (let i = 0; i < pool.particles.length; i++) {
      const p = pool.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;

      if (p.shape === 'shard') {
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      } else if (p.shape === 'feather') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.2, p.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (p.shape === 'smoke' ? 1.5 - alpha * 0.5 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating damage / action callouts (elastic pop-in scale + zoom-compensated readability!)
    const baseLabelScale = computeZoomLabelScale(this.camera.zoom, 0.86, 2.15);
    for (let i = 0; i < pool.callouts.length; i++) {
      const c = pool.callouts[i];
      if (!c.active) continue;
      const age = Math.max(0, c.maxLife - c.life);
      const popT = Math.min(1, age / 0.13);
      const popBounce = popT < 1 ? 1.48 - 0.48 * (1 - Math.pow(1 - popT, 3)) : 1.0;
      const finalScale = baseLabelScale * (c.scale ?? 1) * popBounce;
      const alpha = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.45));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.scale(finalScale, finalScale);
      ctx.font = '800 21px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);
      ctx.restore();
    }

    // Pooled comic speech bubbles anchored live to speaking neighbors!
    drawComicSpeechBubbles(ctx, pool.speechBubbles, neighbors, this.camera.zoom);
  }

  /**
   * Renders a faithful 1:1 miniature diorama of any creative house map using the exact
   * in-game backdrops, architectural BlockStyles, themed Props, and Neighbour characters.
   */
  public renderHouseThumbnail(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    mapId: HouseMapId,
    team: TeamId = 'left',
    proceduralSeed?: string | null,
    biomeId: WorldBiomeId = 'suburban'
  ): void {
    const nowSec = 1.35;
    const wind = 2.2;
    const biome = WORLD_BIOMES[biomeId] ?? WORLD_BIOMES.suburban;

    ctx.save();
    // 1. Bright biome sky gradient matching live world
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, biome.skyTop);
    skyGrad.addColorStop(0.62, biome.skyMid);
    skyGrad.addColorStop(1, biome.skyLow);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle warm sun halo upper-right
    const sunGrad = ctx.createRadialGradient(width * 0.84, height * 0.2, 4, width * 0.84, height * 0.2, width * 0.28);
    sunGrad.addColorStop(0, biome.sunCore);
    sunGrad.addColorStop(0.45, biome.sunHalo);
    sunGrad.addColorStop(1, 'rgba(255, 238, 173, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width * 0.84, height * 0.2, width * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // 2. Frame the full house cleanly (use 'left' slot matching getHouseBlueprint/getHouseWallpaperRects so right procedural mirrors match!)
    const thumbSpec = getHouseMapSpec(mapId, proceduralSeed, 'left');
    const worldSpanX =
      mapId === 'galleon' ? 1180 : Math.max(1060, (thumbSpec.footprintWidth ?? 720) + 280);
    const worldSpanY = Math.max(
      mapId === 'pagoda' ? 1240 : mapId === 'treehouse' || mapId === 'galleon' ? 1170 : 1140,
      (thumbSpec.footprintHeight ?? 960) + 190
    );
    const scale = Math.min(width / worldSpanX, height / worldSpanY);
    const xNudge = mapId === 'galleon' ? -42 : 0;
    const groundScreenY = height - Math.max(10, 28 * scale);

    ctx.translate(width / 2 + xNudge * scale, groundScreenY - GROUND_Y * scale);
    ctx.scale(scale, scale);

    // Biome hill & fence behind the house
    if (biomeId === 'alpine') {
      ctx.fillStyle = biome.farHill;
      ctx.beginPath();
      ctx.moveTo(-1100, GROUND_Y);
      ctx.lineTo(-420, GROUND_Y - 460);
      ctx.lineTo(180, GROUND_Y);
      ctx.lineTo(520, GROUND_Y - 420);
      ctx.lineTo(1160, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    } else if (biomeId === 'mesa') {
      ctx.fillStyle = biome.farHill;
      ctx.beginPath();
      ctx.moveTo(-980, GROUND_Y);
      ctx.lineTo(-860, GROUND_Y - 310);
      ctx.lineTo(860, GROUND_Y - 310);
      ctx.lineTo(980, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    } else if (biomeId === 'coastal') {
      ctx.fillStyle = biome.farHill;
      ctx.fillRect(-1200, GROUND_Y - 140, 2400, 140);
    }

    ctx.fillStyle = biome.nearHill;
    ctx.beginPath();
    ctx.moveTo(-1200, GROUND_Y);
    ctx.quadraticCurveTo(0, GROUND_Y - 240, 1200, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = biome.fenceColor;
    ctx.strokeStyle = biome.fenceStroke;
    ctx.lineWidth = 2;
    const fenceTop = GROUND_Y - 50;
    ctx.fillRect(-1200, fenceTop + 12, 2400, 7);
    ctx.fillRect(-1200, fenceTop + 30, 2400, 7);
    for (let fx = -960; fx <= 960; fx += 28) {
      ctx.beginPath();
      ctx.moveTo(fx, GROUND_Y);
      ctx.lineTo(fx, fenceTop + 8);
      ctx.lineTo(fx + 8, fenceTop);
      ctx.lineTo(fx + 16, fenceTop + 8);
      ctx.lineTo(fx + 16, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Lush lawn & soil ground strip
    ctx.fillStyle = biome.soilTop;
    ctx.fillRect(-1200, GROUND_Y + 24, 2400, 320);
    ctx.fillStyle = biome.lawnBody;
    ctx.fillRect(-1200, GROUND_Y, 2400, 28);
    ctx.fillStyle = biome.lawnTop;
    ctx.fillRect(-1200, GROUND_Y, 2400, 8);

    // 3. Real in-game themed architectural backdrop clipped strictly inside blueprint rooms!
    const blueprints = getHouseBlueprint(team, mapId, proceduralSeed);
    const thumbBlocks: BlockState[] = blueprints.map((bp, i) => {
      const mat = MATERIAL_PROPS[bp.material];
      return {
        id: `thumb_blk_${i}`,
        team,
        material: bp.material,
        style: bp.style,
        propKind: bp.propKind,
        isStatic: bp.isStatic,
        x: bp.x,
        y: GROUND_Y + bp.y,
        w: bp.w,
        h: bp.h,
        angle: bp.angle ?? 0,
        hp: bp.isStatic ? 99999 : mat.hp,
        maxHp: bp.isStatic ? 99999 : mat.hp,
      };
    });
    this.drawSingleHouseBackdrop(ctx, 0, team, mapId, wind, nowSec, false, thumbBlocks, proceduralSeed);

    // 4. Real in-game styled blocks & themed props!
    for (const blk of thumbBlocks) {
      this.drawBlock(ctx, blk, nowSec);
    }

    // 5. Real in-game 6-member neighbor family!
    const neighbors = getNeighborBlueprints(team, mapId, proceduralSeed);
    for (let i = 0; i < neighbors.length; i++) {
      const nbp = neighbors[i];
      this.drawNeighbor(
        ctx,
        {
          id: `thumb_nbr_${i}`,
          team,
          index: i,
          name: nbp.name,
          x: nbp.x,
          y: GROUND_Y + nbp.y,
          angle: 0,
          hp: NEIGHBOR_MAX_HP,
          maxHp: NEIGHBOR_MAX_HP,
          alive: true,
          koTimer: 0,
          hitFlash: 0,
          shirtColor: nbp.shirtColor,
          hairColor: nbp.hairColor,
          skinColor: nbp.skinColor,
          hatStyle: nbp.hatStyle,
          bodyScale: nbp.bodyScale,
          signatureWeapon: nbp.signatureWeapon,
        },
        false,
        null,
        nowSec
      );
    }

    ctx.restore();
  }
}

let sharedThumbRenderer: GameRenderer | null = null;

export function renderHouseMapThumbnail(
  canvas: HTMLCanvasElement,
  mapId: HouseMapId,
  proceduralSeed?: string | null,
  biomeId: WorldBiomeId = 'suburban',
  team: TeamId = 'left'
): void {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(180, Math.round(rect.width || 240));
  const cssH = Math.max(100, Math.round(rect.height || 128));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!sharedThumbRenderer) {
    sharedThumbRenderer = new GameRenderer();
  }
  sharedThumbRenderer.renderHouseThumbnail(ctx, cssW, cssH, mapId, team, proceduralSeed, biomeId);
}
