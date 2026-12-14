import { GROUND_Y, TEAM_META, WEAPONS } from '../constants.ts';
import type { FlashSlot, SpeechBubbleSlot } from '../particles.ts';
import {
  computePortalExit,
  computeSlingshotVelocity,
  predictTrajectory,
  raycastSegmentAgainstOBB,
} from '../rules.ts';
import type {
  AimPreview,
  ArenaGadgetState,
  BlockState,
  LastShotMemory,
  NeighborState,
  ProjectileState,
  TeamId,
  TrampolineShieldState,
  Vec2,
  WeaponId,
  WorldBiomeId,
  WorldSnapshot,
} from '../types.ts';

/**
 * Computes clean screen-space-compensated font scale so world labels remain crisp
 * whether zoomed out to 0.25x valley overview or zoomed in to 1.0x close-up.
 */
export function computeZoomLabelScale(zoom: number, minScale = 0.72, maxScale = 2.35): number {
  const safeZoom = Math.max(0.08, zoom);
  return Math.max(minScale, Math.min(maxScale, 0.56 / Math.sqrt(safeZoom)));
}

interface AerialHazeGradCache {
  viewportH: number;
  biomeId: WorldBiomeId;
  hazeGrad: CanvasGradient;
  stormH: number;
  stormGrad: CanvasGradient | null;
}

const aerialHazeGradCache = new WeakMap<CanvasRenderingContext2D, AerialHazeGradCache>();

/**
 * Subtle screen-space aerial perspective haze separating background hills from foreground houses,
 * plus brooding storm overcast clouds when Sudden Death activates.
 */
export function drawAerialHaze(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  biomeId: WorldBiomeId,
  suddenDeathActive: boolean,
  nowSec: number
): void {
  ctx.save();
  let cached = aerialHazeGradCache.get(ctx);
  if (!cached || cached.viewportH !== viewportH || cached.biomeId !== biomeId) {
    const hazeColor =
      biomeId === 'twilight'
        ? 'rgba(30, 27, 75, 0.16)'
        : biomeId === 'sunset'
          ? 'rgba(251, 146, 60, 0.12)'
          : biomeId === 'snowy' || biomeId === 'alpine'
            ? 'rgba(224, 242, 254, 0.16)'
            : biomeId === 'sakura'
              ? 'rgba(252, 231, 243, 0.14)'
              : 'rgba(241, 245, 249, 0.11)';
    const hazeGrad = ctx.createLinearGradient(0, viewportH * 0.48, 0, viewportH * 0.92);
    hazeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    hazeGrad.addColorStop(0.65, hazeColor);
    hazeGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cached = {
      viewportH,
      biomeId,
      hazeGrad,
      stormH: cached?.stormH === viewportH ? cached.stormH : -1,
      stormGrad: cached?.stormH === viewportH ? cached.stormGrad : null,
    };
    aerialHazeGradCache.set(ctx, cached);
  }
  ctx.fillStyle = cached.hazeGrad;
  ctx.fillRect(0, viewportH * 0.48, viewportW, viewportH * 0.44);

  if (suddenDeathActive) {
    // Dramatic brooding Sudden Death thunderhead veil at upper sky (cached by viewportH!)
    if (!cached.stormGrad || cached.stormH !== viewportH) {
      const storm = ctx.createLinearGradient(0, 0, 0, viewportH * 0.42);
      storm.addColorStop(0, 'rgba(15, 23, 42, 0.54)');
      storm.addColorStop(0.55, 'rgba(30, 41, 59, 0.24)');
      storm.addColorStop(1, 'rgba(30, 41, 59, 0)');
      cached.stormGrad = storm;
      cached.stormH = viewportH;
    }
    ctx.fillStyle = cached.stormGrad;
    ctx.fillRect(0, 0, viewportW, viewportH * 0.42);

    // Rolling dark anvil clouds across the top edge
    ctx.fillStyle = 'rgba(30, 41, 59, 0.48)';
    const cloudCount = 8;
    for (let i = 0; i < cloudCount; i++) {
      const cx = (((i * 260 + nowSec * 22) % (viewportW + 320)) + (viewportW + 320)) % (viewportW + 320) - 160;
      const cy = 18 + (i % 3) * 16;
      const r = 56 + (i % 4) * 18;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.72, cy + 8, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Lightweight zero-GC deterministic ambient biome life (cherry blossoms, snow, autumn leaves, fireflies, sun motes).
 */
export function drawAmbientBiomeParticles(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  biomeId: WorldBiomeId,
  nowSec: number,
  wind: number
): void {
  const count = biomeId === 'snowy' || biomeId === 'sakura' || biomeId === 'autumn' ? 28 : 16;
  ctx.save();
  const windPush = wind * 18;

  for (let i = 0; i < count; i++) {
    const seed = i * 137.5;
    const speedY = biomeId === 'twilight' ? -10 : biomeId === 'snowy' ? 28 + (i % 4) * 8 : 22 + (i % 3) * 9;
    const rawX = (seed * 19 + nowSec * (14 + windPush + (i % 5) * 4) + Math.sin(nowSec * 1.4 + i) * 24) % (viewportW + 60);
    const x = rawX < -30 ? rawX + viewportW + 60 : rawX - 30;
    const rawY = (seed * 31 + nowSec * speedY) % (viewportH + 40);
    const y = rawY < -20 ? rawY + viewportH + 40 : rawY - 20;

    if (biomeId === 'sakura') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(nowSec * 1.8 + i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 168, 212, 0.78)' : 'rgba(252, 231, 243, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (biomeId === 'snowy' || biomeId === 'alpine') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 2.6 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (biomeId === 'autumn') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(nowSec * 2.1 + i * 0.9);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(234, 88, 12, 0.72)' : i % 2 === 0 ? 'rgba(245, 158, 11, 0.74)' : 'rgba(185, 28, 28, 0.68)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (biomeId === 'twilight') {
      const glow = 0.25 + 0.75 * Math.abs(Math.sin(nowSec * 2.6 + i * 1.7));
      ctx.fillStyle = `rgba(253, 224, 71, ${(glow * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Gentle sunlit drifting pollen / dandelion motes
      const alpha = 0.22 + 0.24 * Math.abs(Math.sin(nowSec * 1.5 + i));
      ctx.fillStyle = `rgba(255, 252, 235, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Drifting aerodynamic sky wind-streak ribbons so windy turns visibly telegraph direction & strength!
 */
export function drawWindStreaks(
  ctx: CanvasRenderingContext2D,
  cameraCx: number,
  cameraCy: number,
  viewportW: number,
  viewportH: number,
  zoom: number,
  nowSec: number,
  wind: number
): void {
  const mag = Math.abs(wind);
  if (mag < 1.2) return;
  const dir = wind >= 0 ? 1 : -1;
  const safeZoom = Math.max(0.08, zoom);
  const visW = viewportW / safeZoom;
  const visH = viewportH / safeZoom;
  const left = cameraCx - visW * 0.55;
  const top = cameraCy - visH * 0.5;
  const streakCount = Math.min(12, Math.round(3 + mag * 1.1));
  const speed = (160 + mag * 55) * dir;
  const len = 70 + mag * 22;

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${(Math.min(0.32, 0.08 + mag * 0.024)).toFixed(2)})`;
  ctx.lineWidth = Math.max(2, 2.4 / Math.sqrt(safeZoom));
  ctx.lineCap = 'round';

  for (let i = 0; i < streakCount; i++) {
    const spanX = visW * 1.2;
    const rawX = ((i * 397 + nowSec * speed) % spanX + spanX) % spanX;
    const x = left + rawX;
    const y = top + ((i * 193) % Math.max(120, Math.round(visH * 0.68)));
    const wave = Math.sin(nowSec * 3.5 + i) * 7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dir * len * 0.5, y + wave, x + dir * len, y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Brief screen-space exposure flash on heavy explosions/W.M.D./KOs + dramatic radial spotlight vignette during Final KO.
 */
export function drawScreenExposureFlash(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  flashAlpha: number,
  flashColor: string,
  finalKoVignette: number
): void {
  if (finalKoVignette > 0.01) {
    ctx.save();
    const rOuter = Math.hypot(viewportW, viewportH) * 0.65;
    const rInner = Math.min(viewportW, viewportH) * 0.24;
    const vig = ctx.createRadialGradient(
      viewportW * 0.5,
      viewportH * 0.5,
      rInner,
      viewportW * 0.5,
      viewportH * 0.5,
      rOuter
    );
    vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
    vig.addColorStop(0.65, `rgba(15, 23, 42, ${(finalKoVignette * 0.26).toFixed(2)})`);
    vig.addColorStop(1, `rgba(15, 23, 42, ${(finalKoVignette * 0.62).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewportW, viewportH);
    ctx.restore();
  }

  if (flashAlpha > 0.008) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.28, flashAlpha);
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, viewportW, viewportH);
    ctx.restore();
  }
}

/**
 * Soft grounded contact shadow underneath standing neighbors so they never look pasted/floating.
 */
export function drawGroundedContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfW: number,
  alpha = 0.28
): void {
  ctx.save();
  ctx.fillStyle = `rgba(15, 23, 42, ${alpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(x, y, halfW, Math.max(3.5, halfW * 0.26), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Pulsing team-colored warm spotlight + floor halo beneath the active shooter (visible in BOTH aiming & ai_thinking!).
 */
export function drawShooterSpotlight(
  ctx: CanvasRenderingContext2D,
  nbr: NeighborState,
  nowSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
  const bScale = nbr.bodyScale ?? 1;
  const col = TEAM_META[nbr.team].primary;
  const radius = (52 + pulse * 12) * Math.max(0.85, bScale);

  ctx.save();
  // Soft warm layered concentric aura behind active shooter (0 createRadialGradient allocs/frame!)
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.14 + pulse * 0.04;
  ctx.beginPath();
  ctx.arc(nbr.x, nbr.y - 6, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.22 + pulse * 0.06;
  ctx.beginPath();
  ctx.arc(nbr.x, nbr.y - 6, radius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing ground/floor beacon ring
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.55 + pulse * 0.35;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(nbr.x, nbr.y + 19 * bScale, 24 + pulse * 5, 7 + pulse * 1.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Zoom-compensated floating active-shooter badge ([Weapon · Name]) + crisp chevron positioned strictly
 * above hat clearance (`nbr.y - 42 * bScale - hatClearance`) so tall hats / bodyScales never overlap.
 */
export function drawShooterNameplateAndArrow(
  ctx: CanvasRenderingContext2D,
  nbr: NeighborState,
  weapon: WeaponId,
  nowSec: number,
  zoom: number,
  isAiThinking: boolean
): void {
  const bScale = nbr.bodyScale ?? 1;
  const hatClearance =
    nbr.hatStyle === 'chef' || nbr.hatStyle === 'beanie' || nbr.hatStyle === 'hard_hat' ? 18 : 10;
  const bounceY = Math.sin(nowSec * 6.5) * 4.5;
  const labelScale = computeZoomLabelScale(zoom, 0.85, 2.05);
  const anchorY = nbr.y - (44 * bScale + hatClearance) + bounceY;
  const teamCol = TEAM_META[nbr.team].primary;

  ctx.save();
  ctx.translate(nbr.x, anchorY);
  ctx.scale(labelScale, labelScale);

  // Crisp bouncing downward pointer arrow
  ctx.fillStyle = teamCol;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(-9, -7);
  ctx.lineTo(9, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Compact high-contrast pill badge above arrow
  const weaponShort = WEAPONS[weapon]?.shortName ?? weapon;
  const tag = isAiThinking ? `AI · ${nbr.name} (${weaponShort})` : `${nbr.name} · ${weaponShort}`;
  ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
  const tw = ctx.measureText(tag).width;
  const pw = tw + 16;
  const ph = 20;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = teamCol;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5, -11 - ph, pw, ph, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff8eb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, 0, -11 - ph * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Stylized miniature readied signature weapon tucked in front of the active shooter's hand!
 */
export function drawHeldWeaponProp(
  ctx: CanvasRenderingContext2D,
  weapon: WeaponId,
  facing: number,
  aimPower: number
): void {
  ctx.save();
  ctx.translate(facing * 16, 1);
  ctx.scale(facing, 1);
  ctx.rotate(-0.18 - aimPower * 0.25);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;

  if (weapon === 'sniper') {
    // Sleek scoped rifle barrel
    ctx.fillStyle = '#475569';
    ctx.fillRect(-4, -3, 24, 5);
    ctx.strokeRect(-4, -3, 24, 5);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-10, -2, 8, 6);
    ctx.strokeRect(-10, -2, 8, 6);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(4, -7, 8, 3);
  } else if (weapon === 'babzooka') {
    // Olive bazooka launcher tube on shoulder
    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.roundRect(-14, -8, 28, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(15, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (weapon === 'cannon') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(4, -2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(9, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (weapon === 'boulder') {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(4, -4, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (weapon === 'boomerang') {
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.quadraticCurveTo(10, -2, 0, 8);
    ctx.stroke();
  } else if (weapon === 'magnet') {
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(4, -2, 6, Math.PI * 0.5, Math.PI * 1.5, true);
    ctx.stroke();
  } else if (weapon === 'holy') {
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(4, -2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(3, -12, 2, 5);
    ctx.fillRect(1.5, -10.5, 5, 2);
  } else if (weapon === 'firework') {
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, -10, 6, 12);
    ctx.strokeRect(0, -10, 6, 12);
  } else if (weapon === 'banana') {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, -2, 6, -0.4, 1.8);
    ctx.stroke();
  } else {
    // Classic wooden slingshot held ready
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(2, -2);
    ctx.lineTo(-3, -8);
    ctx.moveTo(2, -2);
    ctx.lineTo(7, -8);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Spinning cartoon golden dizzy stars above KO'd neighbors during ragdoll topple.
 */
export function drawKoDizzyStars(
  ctx: CanvasRenderingContext2D,
  nbr: NeighborState,
  nowSec: number
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, nbr.koTimer * 1.2));
  ctx.translate(nbr.x, nbr.y - 26);
  for (let i = 0; i < 3; i++) {
    const a = nowSec * 5.2 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * 18;
    const sy = Math.sin(a) * 6;
    ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export interface LastShotGhostTrajectory {
  valid: boolean;
  launchWind: number;
  powerPct: number;
  angleDeg: number;
  points: Vec2[];
}

/**
 * Pure helper computing the exact launch-wind-faithful ghost trajectory and power/angle readout
 * for a team's previous shot memory.
 */
export function computeLastShotGhostTrajectory(
  lastShot: LastShotMemory,
  currentWind: number,
  gravityMult: number
): LastShotGhostTrajectory {
  const launchWind = typeof lastShot.wind === 'number' && Number.isFinite(lastShot.wind) ? lastShot.wind : currentWind;
  const { velocity, powerRatio, valid } = computeSlingshotVelocity(lastShot.pull, lastShot.weapon);
  if (!valid) {
    return { valid: false, launchWind, powerPct: 0, angleDeg: 0, points: [] };
  }
  const points = predictTrajectory(lastShot.origin, velocity, launchWind, 40, 1 / 42, lastShot.weapon, gravityMult);
  const angleDeg = Math.round((Math.atan2(-velocity.y, Math.abs(velocity.x) || 0.001) * 180) / Math.PI);
  return {
    valid: true,
    launchWind,
    powerPct: Math.round(powerRatio * 100),
    angleDeg,
    points,
  };
}

let cachedGhostKey = '';
let cachedGhostVal: LastShotGhostTrajectory | null = null;

/**
 * Faint dashed memory curve of the active team's previous shot trajectory (using its original launch wind!)
 * plus a subtle zoom-compensated `% · °` badge for tactile adjustment.
 */
export function drawLastShotGhostArc(
  ctx: CanvasRenderingContext2D,
  lastShot: LastShotMemory,
  currentWind: number,
  gravityMult: number,
  zoom = 0.45
): void {
  const launchWind = typeof lastShot.wind === 'number' && Number.isFinite(lastShot.wind) ? lastShot.wind : currentWind;
  const gKey = `${Math.round(lastShot.origin.x)}:${Math.round(lastShot.origin.y)}:${Math.round(lastShot.pull.x * 2)}:${Math.round(lastShot.pull.y * 2)}:${lastShot.weapon}:${Math.round(launchWind * 10)}:${Math.round(gravityMult * 100)}`;
  let ghost: LastShotGhostTrajectory;
  if (cachedGhostVal && cachedGhostKey === gKey) {
    ghost = cachedGhostVal;
  } else {
    ghost = computeLastShotGhostTrajectory(lastShot, currentWind, gravityMult);
    cachedGhostKey = gKey;
    cachedGhostVal = ghost;
  }
  if (!ghost.valid || ghost.points.length < 2) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.34)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lastShot.origin.x, lastShot.origin.y);
  for (let i = 0; i < ghost.points.length; i++) {
    ctx.lineTo(ghost.points[i].x, ghost.points[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Subtle previous-shot % · ° anchor badge near launch shoulder
  const anchor = ghost.points[Math.min(3, ghost.points.length - 1)];
  const labelScale = computeZoomLabelScale(zoom, 0.76, 1.7);
  const tag = `PREV ${ghost.powerPct}% · ${ghost.angleDeg}°`;
  ctx.translate(anchor.x, anchor.y - 16 * labelScale);
  ctx.scale(labelScale, labelScale);
  ctx.font = '700 10px "JetBrains Mono", monospace';
  const tw = ctx.measureText(tag).width;
  const pw = tw + 10;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5, -8, pw, 16, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 248, 235, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, 0, 0.5);
  ctx.restore();
}

/**
 * Brief 0.18s vibrating rubber-band snap-back animation right after launching a shot!
 */
export function drawSlingshotSnapBack(
  ctx: CanvasRenderingContext2D,
  origin: Vec2,
  pullDir: Vec2,
  timer: number
): void {
  if (timer <= 0) return;
  const progress = 1 - Math.max(0, Math.min(1, timer / 0.18));
  const amp = (1 - progress) * 26 * Math.sin(progress * Math.PI * 4.5);
  const px = origin.x + pullDir.x * amp;
  const py = origin.y + pullDir.y * amp;

  ctx.save();
  ctx.globalAlpha = 1 - progress * 0.85;
  ctx.strokeStyle = '#5c3415';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y + 16);
  ctx.lineTo(origin.x, origin.y + 4);
  ctx.lineTo(origin.x - 10, origin.y - 10);
  ctx.moveTo(origin.x, origin.y + 4);
  ctx.lineTo(origin.x + 10, origin.y - 10);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(origin.x - 10, origin.y - 10);
  ctx.quadraticCurveTo(px, py, origin.x + 10, origin.y - 10);
  ctx.stroke();
  ctx.restore();
}

/**
 * Backyard Propane Gas Grill prop (`propKind === 'gas_grill'`) with sizzling propane flash!
 */
export function drawGasGrillProp(
  ctx: CanvasRenderingContext2D,
  blk: BlockState,
  hw: number,
  hh: number,
  nowSec: number
): void {
  const sizzling = (blk.grillFuse ?? 0) > 0;
  const flash = sizzling && Math.floor(nowSec * 22) % 2 === 0;

  // Cart legs & wheels
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-hw + 5, 2);
  ctx.lineTo(-hw + 5, hh - 2);
  ctx.moveTo(hw - 5, 2);
  ctx.lineTo(hw - 5, hh - 2);
  ctx.stroke();

  // Red propane cylinder tucked underneath
  ctx.fillStyle = flash ? '#fef08a' : '#ef4444';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-8, 3, 16, hh - 6, 4);
  ctx.fill();
  ctx.stroke();

  // Domed glossy black BBQ kettle lid
  ctx.fillStyle = flash ? '#f97316' : '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-hw + 1, -hh + 4, blk.w - 2, hh + 2, [10, 10, 3, 3]);
  ctx.fill();
  ctx.stroke();

  // Chrome handle & flame badge
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-7, -hh + 8, 14, 3);
  ctx.fillStyle = sizzling ? '#38bdf8' : '#fb923c';
  ctx.beginPath();
  ctx.arc(0, -4, sizzling ? 5.2 : 3.6, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Gleaming Golden Bonus Power-Up Crate (`propKind === 'bonus_crate'`)!
 */
export function drawBonusCrateProp(
  ctx: CanvasRenderingContext2D,
  blk: BlockState,
  hw: number,
  hh: number,
  nowSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.6 + blk.x * 0.02);

  // Subtle golden sparkle halo
  ctx.fillStyle = `rgba(250, 204, 21, ${(0.18 + pulse * 0.16).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(hw, hh) * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, blk.w, blk.h, 5);
  ctx.fill();
  ctx.stroke();

  // Diagonal gold hazard strap + bright star emblem
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-hw + 4, -hh + 4, blk.w - 8, 5);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 8.5 : 4;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad + 2);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad + 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/**
 * Floating neon Trampoline Energy Shield spawned by Power-Ups!
 */
export function drawTrampolineShield(
  ctx: CanvasRenderingContext2D,
  shield: TrampolineShieldState,
  nowSec: number
): void {
  const hw = shield.width * 0.5;
  const hh = shield.height * 0.5;
  const flash = Math.max(0, Math.min(1, shield.flashTimer));
  const teamCol = TEAM_META[shield.team].primary;
  const glowCol = flash > 0.05 ? '#ffffff' : '#22d3ee';
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 6 + shield.phase);

  ctx.save();
  ctx.translate(shield.x, shield.y);

  // Outer energy aura
  ctx.fillStyle = `rgba(34, 211, 238, ${(0.18 + pulse * 0.14 + flash * 0.35).toFixed(2)})`;
  ctx.beginPath();
  ctx.roundRect(-hw - 8, -hh - 8, shield.width + 16, shield.height + 16, 14);
  ctx.fill();

  // Core bumper frame
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = glowCol;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, shield.width, shield.height, 10);
  ctx.fill();
  ctx.stroke();

  // Inner team color stripe + springy chevrons
  ctx.fillStyle = teamCol;
  ctx.fillRect(-hw + 4, -hh + 8, shield.width - 8, shield.height - 16);

  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  const dir = shield.team === 'left' ? 1 : -1;
  for (let y = -hh + 22; y <= hh - 22; y += 26) {
    ctx.beginPath();
    ctx.moveTo(-4 * dir, y - 6);
    ctx.lineTo(5 * dir, y);
    ctx.lineTo(-4 * dir, y + 6);
    ctx.stroke();
  }

  // Remaining turns pips at top
  const turns = Math.max(1, Math.min(4, shield.turnsLeft));
  for (let i = 0; i < turns; i++) {
    const ox = (i - (turns - 1) * 0.5) * 9;
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(ox, -hh - 10, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders bespoke sprites for the 3 bonus weapons ('mole', 'boomerang', 'magnet').
 * Returns true if handled, false for the 10 core/W.M.D. weapons.
 */
export function drawBonusProjectile(
  ctx: CanvasRenderingContext2D,
  proj: ProjectileState,
  r: number,
  nowSec: number
): boolean {
  if (proj.weapon === 'mole') {
    // Burrowing Mole / Lawnmower Drill: chubby brown mole wearing a yellow headlamp + spinning steel drill!
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-r * 0.25, 0, r * 0.85, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Yellow miner hard hat + glowing lamp
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.45, r * 0.52, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(r * 0.22, -r * 0.55, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Spinning serrated steel drill cone pointing +X
    const spinStripe = Math.sin(nowSec * 42) * 3;
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(r * 0.35, -r * 0.58);
    ctx.lineTo(r * 1.55, 0);
    ctx.lineTo(r * 0.35, r * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r * 0.65, -r * 0.36 + spinStripe * 0.2);
    ctx.lineTo(r * 0.85, r * 0.32);
    ctx.moveTo(r * 1.0, -r * 0.22 - spinStripe * 0.2);
    ctx.lineTo(r * 1.15, r * 0.18);
    ctx.stroke();
    return true;
  }

  if (proj.weapon === 'boomerang') {
    // Wrecking Boomerang: emerald & gold curved heavy wing + speed blur ring
    const returning = proj.variant === 'returning';
    ctx.strokeStyle = returning ? 'rgba(52, 211, 153, 0.55)' : 'rgba(167, 243, 208, 0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 1.35);
    ctx.stroke();

    ctx.fillStyle = returning ? '#10b981' : '#059669';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 0.65);
    ctx.quadraticCurveTo(r * 0.25, -r * 0.95, r * 1.0, r * 0.55);
    ctx.quadraticCurveTo(r * 0.65, r * 0.85, r * 0.35, r * 0.45);
    ctx.quadraticCurveTo(0, -r * 0.22, -r * 0.72, -r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold tip bands
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-r * 0.78, -r * 0.42, 3.2, 0, Math.PI * 2);
    ctx.arc(r * 0.76, r * 0.48, 3.2, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }

  if (proj.weapon === 'magnet') {
    // Tactical Magnet Bomb: pulsing purple-cyan vortex rings + classic U-shaped electromagnet!
    const isVortex = proj.variant === 'vortex';
    if (isVortex) {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 16);
      ctx.strokeStyle = `rgba(168, 85, 247, ${(0.45 + pulse * 0.35).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * (2.2 + pulse * 0.8), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#7c3aed';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, Math.PI, 0);
    ctx.lineTo(r * 0.92, r * 0.65);
    ctx.lineTo(r * 0.42, r * 0.65);
    ctx.lineTo(r * 0.42, 0);
    ctx.arc(0, 0, r * 0.42, 0, Math.PI, true);
    ctx.lineTo(-r * 0.42, r * 0.65);
    ctx.lineTo(-r * 0.92, r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver magnetized tips
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-r * 0.9, r * 0.32, r * 0.46, r * 0.33);
    ctx.fillRect(r * 0.44, r * 0.32, r * 0.46, r * 0.33);
    ctx.strokeRect(-r * 0.9, r * 0.32, r * 0.46, r * 0.33);
    ctx.strokeRect(r * 0.44, r * 0.32, r * 0.46, r * 0.33);
    return true;
  }

  return false;
}

/**
 * Incandescent radial white→gold→orange explosion core flashes rendered in world space.
 */
export function drawBlastFlashes(
  ctx: CanvasRenderingContext2D,
  flashes: ReadonlyArray<FlashSlot>
): void {
  for (let i = 0; i < flashes.length; i++) {
    const f = flashes[i];
    if (!f.active) continue;
    const t = Math.max(0, f.life / Math.max(0.01, f.maxLife));
    const curR = f.radius * (0.45 + (1 - t) * 0.65);
    ctx.save();
    ctx.globalAlpha = t * 0.9;
    const grad = ctx.createRadialGradient(f.x, f.y, curR * 0.08, f.x, f.y, curR);
    grad.addColorStop(0, f.coreColor);
    grad.addColorStop(0.42, f.rimColor);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(f.x, f.y, curR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Crisp screen-space top/side edge chevron markers whenever live projectiles soar above or outside the viewport!
 */
export function drawOffscreenProjectileIndicators(
  ctx: CanvasRenderingContext2D,
  projectiles: ReadonlyArray<ProjectileState>,
  camera: { cx: number; cy: number; zoom: number },
  viewportW: number,
  viewportH: number,
  nowSec: number
): void {
  if (projectiles.length === 0) return;
  const safeZoom = Math.max(0.08, camera.zoom);
  const padX = 46;
  const padTop = 64;
  const padBot = 36;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 14);

  for (let i = 0; i < projectiles.length; i++) {
    const pr = projectiles[i];
    const sx = (pr.x - camera.cx) * safeZoom + viewportW * 0.5;
    const sy = (pr.y - camera.cy) * safeZoom + viewportH * 0.5;

    const offTop = sy < 14;
    const offLeft = sx < 12;
    const offRight = sx > viewportW - 12;
    if (!offTop && !offLeft && !offRight) continue;

    const ix = Math.max(padX, Math.min(viewportW - padX, sx));
    const iy = offTop ? padTop : Math.max(padTop, Math.min(viewportH - padBot, sy));
    const accent = WEAPONS[pr.weapon]?.accentColor ?? '#f59e0b';
    const label = WEAPONS[pr.weapon]?.shortName ?? pr.weapon;
    const altMeters = Math.max(1, Math.round((Math.max(0, camera.cy - viewportH / (2 * safeZoom) - pr.y)) / 26));

    ctx.save();
    ctx.translate(ix, iy);

    // Directional chevron arrow pointing toward the off-screen projectile
    const angle = Math.atan2(sy - iy, sx - ix);
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = accent;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(22 + pulse * 3, 0);
    ctx.lineTo(10, -8);
    ctx.lineTo(10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compact badge pill
    const text = offTop ? `${label} ↑${altMeters}m` : label;
    ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 14;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-bw * 0.5, -11, bw, 22, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff8eb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }
}

export type AimFirstHitKind =
  | 'block'
  | 'steel'
  | 'explosive_prop'
  | 'neighbor'
  | 'shield'
  | 'portal'
  | 'ground';

export interface AimFirstHit {
  kind: AimFirstHitKind;
  point: Vec2;
  stepIndex: number;
  normalX?: number;
  normalY?: number;
  block?: BlockState;
  neighbor?: NeighborState;
  shield?: TrampolineShieldState;
  portalExitPoints?: Vec2[];
}

export interface AimSightlineAnalysis {
  points: Vec2[];
  truncatedPoints: Vec2[];
  hit: AimFirstHit | null;
  nearbyExplosiveProps: BlockState[];
}

export function isExplosivePropKind(kind?: BlockState['propKind']): boolean {
  return (
    kind === 'tnt' ||
    kind === 'gas_grill' ||
    kind === 'firework_stash' ||
    kind === 'steam_boiler' ||
    kind === 'lantern'
  );
}

export function getExplosivePropPreviewRadius(kind?: BlockState['propKind']): number {
  if (kind === 'gas_grill') return 148;
  if (kind === 'tnt') return 132;
  if (kind === 'steam_boiler') return 128;
  if (kind === 'firework_stash') return 118;
  if (kind === 'lantern') return 96;
  return 110;
}

function segmentCircleHitT(
  p0: Vec2,
  p1: Vec2,
  cx: number,
  cy: number,
  radius: number
): { t: number; point: Vec2 } | null {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const fx = p0.x - cx;
  const fy = p0.y - cy;
  const a = dx * dx + dy * dy;
  if (a <= 1e-6) {
    return fx * fx + fy * fy <= radius * radius ? { t: 0, point: { x: p0.x, y: p0.y } } : null;
  }
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / (2 * a);
  if (t1 >= 0 && t1 <= 1) {
    return { t: t1, point: { x: p0.x + dx * t1, y: p0.y + dy * t1 } };
  }
  const t2 = (-b + sqrtD) / (2 * a);
  if (t1 < 0 && t2 >= 0) {
    return { t: 0, point: { x: p0.x, y: p0.y } };
  }
  return null;
}

/**
 * Pure continuous-swept sightline analyzer: stops the ballistic preview cleanly at the exact
 * earliest obstacle along each step segment (block, steel armor, explosive prop, enemy neighbor,
 * Trampoline Shield, Warp Portal, or ground) and identifies nearby explosive props for blast pulsing.
 */
export function computeAimFirstHit(
  origin: Vec2,
  velocity: Vec2,
  wind: number,
  weapon: WeaponId,
  gravityMult: number,
  team: TeamId,
  world: Pick<WorldSnapshot, 'blocks' | 'neighbors' | 'trampolineShields' | 'arenaGadgets'>
): AimSightlineAnalysis {
  const steps = weapon === 'sniper' ? 56 : 48;
  const stepDt = 1 / 42;
  const points = predictTrajectory(origin, velocity, wind, steps, stepDt, weapon, gravityMult);
  const truncatedPoints: Vec2[] = [];
  let hit: AimFirstHit | null = null;

  const blocks = world.blocks ?? [];
  const neighbors = world.neighbors ?? [];
  const shields = world.trampolineShields ?? [];
  const gadgets = world.arenaGadgets ?? [];
  const portals: ArenaGadgetState[] = gadgets.filter((g) => g.kind === 'portal');

  // Pre-filter explosive props & precompute scalar AABB reach ONCE before the 48-56 step loop!
  const explosiveBlocks: BlockState[] = [];
  const blockReaches = new Float32Array(blocks.length);
  for (let b = 0; b < blocks.length; b++) {
    const blk = blocks[b];
    blockReaches[b] = (blk.w + blk.h) * 0.52 + 6;
    if (isExplosivePropKind(blk.propKind)) {
      explosiveBlocks.push(blk);
    }
  }

  const nearbyPropIds = new Set<string>();
  const nearbyExplosiveProps: BlockState[] = [];

  const scanNearbyExplosives = (pt: Vec2, scanRadius = 112) => {
    const rSq = scanRadius * scanRadius;
    for (let b = 0; b < explosiveBlocks.length; b++) {
      const blk = explosiveBlocks[b];
      if (nearbyPropIds.has(blk.id)) continue;
      const dx = blk.x - pt.x;
      const dy = blk.y - pt.y;
      if (dx * dx + dy * dy <= rSq) {
        nearbyPropIds.add(blk.id);
        nearbyExplosiveProps.push(blk);
      }
    }
  };

  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    const prev = i === 0 ? origin : points[i - 1];
    const segMinX = prev.x < pt.x ? prev.x : pt.x;
    const segMaxX = prev.x > pt.x ? prev.x : pt.x;
    const segMinY = prev.y < pt.y ? prev.y : pt.y;
    const segMaxY = prev.y > pt.y ? prev.y : pt.y;
    let bestT = Infinity;
    let bestHit: AimFirstHit | null = null;

    // 1. Ground plane stop
    if (pt.y >= GROUND_Y) {
      const t =
        prev.y < GROUND_Y
          ? Math.max(0, Math.min(1, (GROUND_Y - prev.y) / Math.max(0.001, pt.y - prev.y)))
          : 0;
      if (t < bestT) {
        bestT = t;
        bestHit = {
          kind: 'ground',
          point: { x: prev.x + (pt.x - prev.x) * t, y: GROUND_Y },
          stepIndex: i,
          normalX: 0,
          normalY: -1,
        };
      }
    }

    // 2. Enemy Trampoline Shield swept OBB deflection (zero tunneling even at Sniper speed!)
    for (let s = 0; s < shields.length; s++) {
      const sh = shields[s];
      if (sh.team === team) continue;
      const shHalfW = sh.width * 0.5 + 8;
      const shHalfH = sh.height * 0.5 + 8;
      if (
        sh.x + shHalfW < segMinX ||
        sh.x - shHalfW > segMaxX ||
        sh.y + shHalfH < segMinY ||
        sh.y - shHalfH > segMaxY
      ) {
        continue;
      }
      const shHit = raycastSegmentAgainstOBB(prev, pt, { x: sh.x, y: sh.y }, sh.width, sh.height, 0, 8);
      if (shHit && shHit.t < bestT) {
        bestT = shHit.t;
        bestHit = {
          kind: 'shield',
          point: shHit.point,
          stepIndex: i,
          normalX: shHit.normal.x || (sh.team === 'left' ? 1 : -1),
          normalY: shHit.normal.y,
          shield: sh,
        };
      }
    }

    // 3. Linked Warp Portal continuous circle sweep + exit arc preview!
    for (let p = 0; p < portals.length; p++) {
      const portal = portals[p];
      const pr = portal.radius + 8;
      if (
        portal.x + pr < segMinX ||
        portal.x - pr > segMaxX ||
        portal.y + pr < segMinY ||
        portal.y - pr > segMaxY
      ) {
        continue;
      }
      const pHit = segmentCircleHitT(prev, pt, portal.x, portal.y, pr);
      if (pHit && pHit.t < bestT) {
        bestT = pHit.t;
        const exitPortal = portals.find((other) => other.id === portal.pairId);
        let portalExitPoints: Vec2[] | undefined;
        if (exitPortal) {
          const segVx = (pt.x - prev.x) / (stepDt * 60);
          const segVy = (pt.y - prev.y) / (stepDt * 60);
          const exit = computePortalExit({ x: segVx, y: segVy }, exitPortal);
          portalExitPoints = predictTrajectory(
            { x: exit.x, y: exit.y },
            { x: exit.vx, y: exit.vy },
            wind,
            16,
            stepDt,
            weapon,
            gravityMult
          );
        }
        bestHit = {
          kind: 'portal',
          point: { x: portal.x, y: portal.y },
          stepIndex: i,
          portalExitPoints,
        };
      }
    }

    // 4. Alive enemy neighbor swept circle hit
    for (let n = 0; n < neighbors.length; n++) {
      const nbr = neighbors[n];
      if (!nbr.alive || nbr.team === team) continue;
      if (
        nbr.x + 26 < segMinX ||
        nbr.x - 26 > segMaxX ||
        nbr.y + 26 < segMinY ||
        nbr.y - 26 > segMaxY
      ) {
        continue;
      }
      const nHit = segmentCircleHitT(prev, pt, nbr.x, nbr.y, 26);
      if (nHit && nHit.t < bestT) {
        bestT = nHit.t;
        bestHit = { kind: 'neighbor', point: nHit.point, stepIndex: i, neighbor: nbr };
      }
    }

    // 5. Blocks swept OBB hit with scalar AABB broadphase reject (skips 98%+ of cos/sin raycasts!)
    const ox = pt.x - origin.x;
    const oy = pt.y - origin.y;
    const inOwnLaunchZone = i < 6 || ox * ox + oy * oy < 15625;
    for (let b = 0; b < blocks.length; b++) {
      const blk = blocks[b];
      if (inOwnLaunchZone && !blk.isNeutral && !blk.isLandscape && blk.team === team) {
        continue;
      }
      const reach = blockReaches[b];
      if (
        blk.x + reach < segMinX ||
        blk.x - reach > segMaxX ||
        blk.y + reach < segMinY ||
        blk.y - reach > segMaxY
      ) {
        continue;
      }
      const bHit = raycastSegmentAgainstOBB(prev, pt, { x: blk.x, y: blk.y }, blk.w, blk.h, blk.angle, 5);
      if (bHit && bHit.t < bestT) {
        bestT = bHit.t;
        const kind: AimFirstHitKind =
          blk.material === 'steel' || blk.isStatic
            ? 'steel'
            : isExplosivePropKind(blk.propKind)
              ? 'explosive_prop'
              : 'block';
        bestHit = {
          kind,
          point: bHit.point,
          stepIndex: i,
          normalX: bHit.normal.x,
          normalY: bHit.normal.y,
          block: blk,
        };
      }
    }

    if (bestHit) {
      truncatedPoints.push(bestHit.point);
      scanNearbyExplosives(bestHit.point, 112);
      if (bestHit.kind === 'explosive_prop' && bestHit.block && !nearbyPropIds.has(bestHit.block.id)) {
        nearbyPropIds.add(bestHit.block.id);
        nearbyExplosiveProps.push(bestHit.block);
      }
      hit = bestHit;
      break;
    }

    truncatedPoints.push(pt);
    scanNearbyExplosives(pt, 108);
  }

  return { points, truncatedPoints, hit, nearbyExplosiveProps };
}

/**
 * Unmistakable dark-gunmetal cross-braced riveted armor plates rendered STRICTLY for `material === 'steel'`.
 */
export function drawSteelReinforcedBlock(
  ctx: CanvasRenderingContext2D,
  blk: BlockState,
  hw: number,
  hh: number
): void {
  // Deep dark gunmetal core + heavy chamfered steel border
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, blk.w, blk.h, 3);
  ctx.fill();
  ctx.stroke();

  // Inner armored flange inset
  if (blk.w > 14 && blk.h > 14) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-hw + 4, -hh + 4, blk.w - 8, blk.h - 8);
  }

  // Cross-braced X-truss ribs for instant armor silhouette
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (blk.w >= blk.h * 1.45) {
    const segs = Math.max(2, Math.floor(blk.w / 34));
    const step = (blk.w - 10) / segs;
    for (let i = 0; i < segs; i++) {
      const x0 = -hw + 5 + i * step;
      const x1 = x0 + step;
      ctx.moveTo(x0, -hh + 4);
      ctx.lineTo(x1, hh - 4);
      ctx.moveTo(x1, -hh + 4);
      ctx.lineTo(x0, hh - 4);
    }
  } else if (blk.h >= blk.w * 1.45) {
    const segs = Math.max(2, Math.floor(blk.h / 34));
    const step = (blk.h - 10) / segs;
    for (let i = 0; i < segs; i++) {
      const y0 = -hh + 5 + i * step;
      const y1 = y0 + step;
      ctx.moveTo(-hw + 4, y0);
      ctx.lineTo(hw - 4, y1);
      ctx.moveTo(hw - 4, y0);
      ctx.lineTo(-hw + 4, y1);
    }
  } else {
    ctx.moveTo(-hw + 5, -hh + 5);
    ctx.lineTo(hw - 5, hh - 5);
    ctx.moveTo(hw - 5, -hh + 5);
    ctx.lineTo(-hw + 5, hh - 5);
  }
  ctx.stroke();

  // Crisp metallic diagonal specular glint computed directly inside armor interior (ZERO ctx.clip() calls!)
  if (blk.w > 12 && blk.h > 8) {
    const xL = -hw + 2;
    const xR = hw - 2;
    const yT = -hh + 2;
    const yB = hh - 2;
    const x0Top = Math.max(xL, Math.min(xR, -hw + blk.w * 0.16));
    const x1Top = Math.max(xL, Math.min(xR, -hw + blk.w * 0.34));
    const x1Bot = Math.max(xL, Math.min(xR, -hw + blk.w * 0.14));
    const x0Bot = Math.max(xL, Math.min(xR, -hw + blk.w * 0.02));
    ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.beginPath();
    ctx.moveTo(x0Top, yT);
    ctx.lineTo(x1Top, yT);
    ctx.lineTo(x1Bot, yB);
    ctx.lineTo(x0Bot, yB);
    ctx.closePath();
    ctx.fill();
  }

  // Bright industrial bolts along all 4 corners (and midpoints on long beams) batched into ONE path!
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const addBolt = (bx: number, by: number) => {
    ctx.moveTo(bx + 2.2, by);
    ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
  };
  addBolt(-hw + 5, -hh + 5);
  addBolt(hw - 5, -hh + 5);
  addBolt(-hw + 5, hh - 5);
  addBolt(hw - 5, hh - 5);
  if (blk.w >= 90) {
    addBolt(0, -hh + 5);
    addBolt(0, hh - 5);
  } else if (blk.h >= 90) {
    addBolt(-hw + 5, 0);
    addBolt(hw - 5, 0);
  }
  ctx.fill();
  ctx.stroke();
}

/**
 * Animated elemental fire/electricity states + amber structural stress & overhang creak cues on blocks.
 */
export function drawBlockElementalAndStressOverlays(
  ctx: CanvasRenderingContext2D,
  blk: BlockState,
  hw: number,
  hh: number,
  nowSec: number
): void {
  const seed = (blk.x * 0.13 + blk.y * 0.07) % 10;

  // 1. Structural critical-weak / cantilever overhang creak warning
  if (blk.criticalWeak || blk.overhangCreaking) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * (blk.overhangCreaking ? 14 : 7.5) + seed);
    ctx.save();
    ctx.strokeStyle = blk.overhangCreaking
      ? `rgba(249, 115, 22, ${(0.55 + pulse * 0.4).toFixed(2)})`
      : `rgba(245, 158, 11, ${(0.42 + pulse * 0.36).toFixed(2)})`;
    ctx.lineWidth = blk.overhangCreaking ? 2.8 : 2.2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-hw + 1, -hh + 1, Math.max(2, blk.w - 2), Math.max(2, blk.h - 2));
    ctx.setLineDash([]);

    // Animated falling creak-dust flecks from strained underside
    const fleckCount = blk.overhangCreaking ? 4 : 2;
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.55 + pulse * 0.35).toFixed(2)})`;
    for (let i = 0; i < fleckCount; i++) {
      const cycle = ((nowSec * 1.9 + i * 0.37 + seed) % 1 + 1) % 1;
      const fx = -hw * 0.6 + ((i + 0.5) / fleckCount) * blk.w * 0.65;
      const fy = hh + cycle * 16;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8 * (1 - cycle * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (blk.loadBearing && blk.hp / Math.max(1, blk.maxHp) < 0.72) {
    // Subtle amber stress corner accent on damaged load-bearing columns
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4.5 + seed);
    ctx.strokeStyle = `rgba(251, 191, 36, ${(0.35 + pulse * 0.25).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-hw + 1, -hh + 1, Math.max(2, blk.w - 2), Math.max(2, blk.h - 2));
  }

  // 2. Burning wood/roof/prop animated flame tongues!
  if (blk.burning) {
    const flicker = 0.5 + 0.5 * Math.sin(nowSec * 22 + seed * 3);
    ctx.save();
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.22 + flicker * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.roundRect(-hw - 2, -hh - 2, blk.w + 4, blk.h + 4, 4);
    ctx.fill();

    const tongues = Math.max(2, Math.min(7, Math.floor(blk.w / 24) + 1));
    for (let i = 0; i < tongues; i++) {
      const tx = tongues === 1 ? 0 : -hw + 8 + (i / (tongues - 1)) * Math.max(8, blk.w - 16);
      const wave = Math.sin(nowSec * 18 + i * 2.1 + seed);
      const fh = 11 + Math.abs(wave) * 10;
      const fw = 6 + (i % 2) * 2.5;
      // Outer orange flame
      ctx.fillStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.beginPath();
      ctx.moveTo(tx - fw, -hh + 3);
      ctx.quadraticCurveTo(tx - fw * 0.3 + wave * 3, -hh - fh * 0.65, tx + wave * 4, -hh - fh);
      ctx.quadraticCurveTo(tx + fw * 0.6, -hh - fh * 0.55, tx + fw, -hh + 3);
      ctx.closePath();
      ctx.fill();
      // Inner hot yellow core
      ctx.fillStyle = 'rgba(254, 240, 138, 0.94)';
      ctx.beginPath();
      ctx.moveTo(tx - fw * 0.45, -hh + 2);
      ctx.quadraticCurveTo(tx + wave * 2, -hh - fh * 0.48, tx + wave * 2.5, -hh - fh * 0.62);
      ctx.quadraticCurveTo(tx + fw * 0.35, -hh - fh * 0.35, tx + fw * 0.45, -hh + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Electrified conductive steel crackling cyan arcs!
  if (blk.electrified) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 32 + seed);
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.65 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 3.2;
    ctx.strokeRect(-hw - 1, -hh - 1, blk.w + 2, blk.h + 2);

    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    const isWide = blk.w >= blk.h;
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jag = Math.sin(nowSec * 48 + i * 7.3 + seed) * 5.5;
      const px = isWide ? -hw + t * blk.w : jag;
      const py = isWide ? jag : -hh + t * blk.h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * 3-color tactical idle glints separating interactive props from decorative furniture:
 * - Crimson/Orange ember/steam wisps for explosives (`tnt`, `gas_grill`, `firework_stash`, `steam_boiler`, `lantern`)
 * - Cyan electric/sonic spark glint for `tv`, `arcade`, `bell`, `crystal`
 * - Emerald spring chevrons for `couch` (Golden `bonus_crate` already shines!)
 */
export function drawInteractivePropGlint(
  ctx: CanvasRenderingContext2D,
  blk: BlockState,
  hw: number,
  hh: number,
  nowSec: number
): void {
  const kind = blk.propKind;
  if (!kind) return;
  const phase = nowSec * 4.2 + (blk.x * 0.03 + blk.y * 0.02);

  if (isExplosivePropKind(kind)) {
    const pulse = 0.5 + 0.5 * Math.sin(phase * 1.4);
    ctx.save();
    // Subtle crimson-amber hazard rim pulse
    ctx.strokeStyle = `rgba(249, 115, 22, ${(0.22 + pulse * 0.28).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-hw - 2, -hh - 2, blk.w + 4, blk.h + 4, 6);
    ctx.stroke();

    // Rising ember / steam wisp above prop
    const rise = ((nowSec * 0.9 + blk.x * 0.01) % 1 + 1) % 1;
    ctx.fillStyle =
      kind === 'steam_boiler'
        ? `rgba(224, 242, 254, ${(0.65 * (1 - rise)).toFixed(2)})`
        : `rgba(253, 224, 71, ${(0.82 * (1 - rise)).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(Math.sin(phase + rise * 4) * 4, -hh - 3 - rise * 14, kind === 'steam_boiler' ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Upward rocket chevron hint on Steam Boilers!
    if (kind === 'steam_boiler') {
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, -hh - 5);
      ctx.lineTo(0, -hh - 10);
      ctx.lineTo(5, -hh - 5);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'tv' || kind === 'arcade' || kind === 'bell' || kind === 'crystal') {
    // Periodic crisp cyan voltage / sonic shimmer
    const glint = Math.max(0, Math.sin(phase * 1.6));
    if (glint < 0.25) return;
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${(glint * 0.72).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    if (kind === 'bell') {
      // Subtle sonic resonance arcs
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(hw, hh) + 5 + glint * 4, -0.5, 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(hw, hh) + 5 + glint * 4, Math.PI - 0.5, Math.PI + 0.5);
      ctx.stroke();
    } else {
      // Miniature cyan electric spark zig-zag near top edge
      ctx.beginPath();
      ctx.moveTo(-6, -hh - 4);
      ctx.lineTo(-1, -hh - 10);
      ctx.lineTo(2, -hh - 5);
      ctx.lineTo(7, -hh - 12);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'couch') {
    const bounce = Math.sin(phase * 1.2) * 2.2;
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -hh - 5 + bounce);
    ctx.lineTo(0, -hh - 10 + bounce);
    ctx.lineTo(6, -hh - 5 + bounce);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Pulses faint predicted blast-radius warning rings around explosive props near the active aim trajectory!
 */
export function drawExplosiveBlastPreviewRings(
  ctx: CanvasRenderingContext2D,
  props: ReadonlyArray<BlockState>,
  nowSec: number
): void {
  if (props.length === 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 9.5);
  ctx.save();
  for (let i = 0; i < props.length; i++) {
    const prop = props[i];
    const r = getExplosivePropPreviewRadius(prop.propKind);
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.06 + pulse * 0.05).toFixed(2)})`;
    ctx.strokeStyle = `rgba(251, 146, 60, ${(0.42 + pulse * 0.34).toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(prop.x, prop.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Vertical pulsing Sudden Death storm-strike warning column telegraphed 1 turn ahead!
 */
export function drawPendingStormWarning(
  ctx: CanvasRenderingContext2D,
  stormX: number,
  nowSec: number,
  zoom: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 8.5);
  const colW = 54 + pulse * 10;
  const topY = -280;

  ctx.save();
  const grad = ctx.createLinearGradient(stormX, topY, stormX, GROUND_Y);
  grad.addColorStop(0, `rgba(239, 68, 68, ${(0.34 + pulse * 0.16).toFixed(2)})`);
  grad.addColorStop(0.5, `rgba(250, 204, 21, ${(0.14 + pulse * 0.1).toFixed(2)})`);
  grad.addColorStop(1, `rgba(239, 68, 68, ${(0.28 + pulse * 0.16).toFixed(2)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(stormX - colW * 0.5, topY, colW, GROUND_Y - topY);

  // Dashed crimson warning rails
  ctx.strokeStyle = `rgba(248, 113, 113, ${(0.55 + pulse * 0.35).toFixed(2)})`;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(stormX - colW * 0.5, topY);
  ctx.lineTo(stormX - colW * 0.5, GROUND_Y);
  ctx.moveTo(stormX + colW * 0.5, topY);
  ctx.lineTo(stormX + colW * 0.5, GROUND_Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ground impact danger ring
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(stormX, GROUND_Y - 4, 34 + pulse * 6, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Zoom-compensated warning tag above target column
  const labelScale = computeZoomLabelScale(zoom, 0.85, 2.0);
  ctx.translate(stormX, GROUND_Y - 520);
  ctx.scale(labelScale, labelScale);
  const tag = '⚡ STORM NEXT';
  ctx.font = '900 12px "Bricolage Grotesque", sans-serif';
  const tw = ctx.measureText(tag).width;
  const pw = tw + 16;
  ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-pw * 0.5, -11, pw, 22, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, 0, 0.5);
  ctx.restore();
}

/**
 * Dashed selectable ground ring + hover weapon tooltip on eligible friendly neighbors in `pick` mode,
 * plus a dim `RELOAD` badge when a teammate is cooling down for 1 turn.
 */
export function drawPickableNeighborRing(
  ctx: CanvasRenderingContext2D,
  nbr: NeighborState,
  isHovered: boolean,
  nowSec: number,
  zoom: number
): void {
  if (!nbr.alive) return;
  const bScale = nbr.bodyScale ?? 1;
  const cooling = (nbr.cooldownTurns ?? 0) > 0;
  const teamCol = TEAM_META[nbr.team].primary;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5 + nbr.index);

  ctx.save();
  if (cooling) {
    // Dim cooldown badge over reloading neighbor
    const labelScale = computeZoomLabelScale(zoom, 0.8, 1.85);
    ctx.translate(nbr.x, nbr.y - 46 * bScale);
    ctx.scale(labelScale, labelScale);
    ctx.font = '800 10px "JetBrains Mono", monospace';
    const text = 'RELOAD';
    const pw = ctx.measureText(text).width + 12;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -8, pw, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
    return;
  }

  // Selectable dashed ground ring (solid bright glow on hover!)
  ctx.strokeStyle = isHovered ? '#fde047' : teamCol;
  ctx.globalAlpha = isHovered ? 0.96 : 0.48 + pulse * 0.28;
  ctx.lineWidth = isHovered ? 3.4 : 2.4;
  if (!isHovered) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.ellipse(nbr.x, nbr.y + 19 * bScale, (isHovered ? 29 : 23) + pulse * 2, isHovered ? 8.5 : 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Hover floating tooltip pill showing teammate name & weapon!
  if (isHovered) {
    const labelScale = computeZoomLabelScale(zoom, 0.85, 1.95);
    const wepName = WEAPONS[nbr.signatureWeapon]?.shortName ?? nbr.signatureWeapon;
    const tag = `PICK · ${nbr.name} (${wepName})`;
    ctx.globalAlpha = 1;
    ctx.translate(nbr.x, nbr.y - 54 * bScale);
    ctx.scale(labelScale, labelScale);
    ctx.font = '800 11px "Bricolage Grotesque", sans-serif';
    const pw = ctx.measureText(tag).width + 14;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -10, pw, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, 0.5);
  }
  ctx.restore();
}

/**
 * Fiery Overcharge aura, Clutch Last-Stand adrenaline sparks, Braced cyan guard shield,
 * and floating golden W.M.D. crown rendered around living neighbors!
 */
export function drawNeighborStatusAuras(
  ctx: CanvasRenderingContext2D,
  nbr: NeighborState,
  nowSec: number,
  isOvercharged: boolean,
  hasWmdCrown: boolean
): void {
  if (!nbr.alive) return;
  const bScale = nbr.bodyScale ?? 1;

  // Fiery Overcharge halo (concentric translucent circles — 0 createRadialGradient allocs/frame!)
  if (isOvercharged) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 12 + nbr.index);
    const r = (40 + pulse * 8) * Math.max(0.85, bScale);
    ctx.save();
    ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
    ctx.beginPath();
    ctx.arc(nbr.x, nbr.y - 4, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.34)';
    ctx.beginPath();
    ctx.arc(nbr.x, nbr.y - 4, r * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Clutch Last Neighbor Standing adrenaline spark aura!
  if (nbr.lastStandActive) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 10);
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${(0.55 + pulse * 0.35).toFixed(2)})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(nbr.x, nbr.y - 4, (36 + pulse * 5) * Math.max(0.85, bScale), 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const cycle = ((nowSec * 1.6 + i * 0.25) % 1 + 1) % 1;
      const sx = nbr.x + Math.sin(nowSec * 5 + i * 1.8) * 20;
      const sy = nbr.y + 14 - cycle * 48;
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#ef4444';
      ctx.globalAlpha = 1 - cycle;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8 * (1 - cycle * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Braced tactical guard hexagonal cyan shimmer
  if ((nbr.bracedTurns ?? 0) > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 7 + nbr.index);
    const r = 30 * Math.max(0.85, bScale);
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.68 + pulse * 0.28).toFixed(2)})`;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = nbr.x + Math.cos(a) * r;
      const py = nbr.y - 4 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Floating golden W.M.D. crown above whoever holds an armed super-weapon!
  if (hasWmdCrown) {
    const bob = Math.sin(nowSec * 6.5) * 3;
    const cy = nbr.y - 36 * bScale - 14 + bob;
    ctx.save();
    ctx.translate(nbr.x, cy);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-9, 4);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-4, -1);
    ctx.lineTo(0, -7);
    ctx.lineTo(4, -1);
    ctx.lineTo(10, -5);
    ctx.lineTo(9, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Pooled comic speech bubbles anchored dynamically to speaking neighbors!
 */
export function drawComicSpeechBubbles(
  ctx: CanvasRenderingContext2D,
  bubbles: ReadonlyArray<SpeechBubbleSlot>,
  neighbors: ReadonlyArray<NeighborState>,
  zoom: number
): void {
  const labelScale = computeZoomLabelScale(zoom, 0.84, 1.95);
  for (let i = 0; i < bubbles.length; i++) {
    const sb = bubbles[i];
    if (!sb.active || !sb.text) continue;

    let ax = sb.x;
    let ay = sb.y - 54;
    if (sb.neighborId) {
      const speaker = neighbors.find((n) => n.id === sb.neighborId);
      if (speaker) {
        const bScale = speaker.bodyScale ?? 1;
        ax = speaker.x;
        ay = speaker.y - (52 * bScale + 18);
      }
    }

    const age = Math.max(0, sb.maxLife - sb.life);
    const popT = Math.min(1, age / 0.14);
    const popScale = popT < 1 ? 0.6 + 0.48 * Math.sin(popT * Math.PI * 0.65) : 1.0;
    const fadeAlpha = Math.max(0, Math.min(1, sb.life / 0.28));
    const accent = sb.team ? TEAM_META[sb.team].primary : '#1e293b';

    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    ctx.translate(ax, ay);
    ctx.scale(labelScale * popScale, labelScale * popScale);

    ctx.font = '800 12px "Bricolage Grotesque", sans-serif';
    const tw = ctx.measureText(sb.text).width;
    const pw = Math.max(44, tw + 18);
    const ph = 24;

    // Crisp comic bubble with pointer tail
    ctx.fillStyle = sb.color || '#fff8eb';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -ph - 6, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    // Pointer tail
    ctx.beginPath();
    ctx.moveTo(-5, -7);
    ctx.lineTo(0, 1);
    ctx.lineTo(6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-5, -6);
    ctx.lineTo(0, 1);
    ctx.lineTo(6, -6);
    ctx.stroke();

    // Subtle team accent underline inside bubble
    ctx.fillStyle = accent;
    ctx.fillRect(-pw * 0.5 + 8, -10, pw - 16, 2);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sb.text, 0, -ph * 0.5 - 6);
    ctx.restore();
  }
}

let cachedSightlineKey = '';
let cachedSightlineVal: AimSightlineAnalysis | null = null;

/**
 * Quantized memoized wrapper around `computeAimFirstHit` so stationary aiming does 0 raycasts/frame!
 */
export function computeAimFirstHitCached(
  origin: Vec2,
  velocity: Vec2,
  wind: number,
  weapon: WeaponId,
  gravityMult: number,
  team: TeamId,
  snap: WorldSnapshot
): AimSightlineAnalysis {
  const shields = snap.trampolineShields;
  let shKey = '';
  if (shields && shields.length > 0) {
    for (let i = 0; i < shields.length; i++) {
      const sh = shields[i];
      if (sh.team !== team) {
        shKey += `${sh.id}:${Math.round(sh.x)}:${Math.round(sh.y * 0.25)},`;
      }
    }
  }
  const gadgets = snap.arenaGadgets;
  let portalKey = '';
  if (gadgets && gadgets.length > 0) {
    for (let i = 0; i < gadgets.length; i++) {
      const g = gadgets[i];
      if (g.kind === 'portal') {
        portalKey += `${g.id}:${Math.round(g.x)}:${Math.round(g.y)}:${Math.round(g.radius)},`;
      }
    }
  }
  const neighbors = snap.neighbors;
  let enemyKey = '';
  for (let i = 0; i < neighbors.length; i++) {
    const n = neighbors[i];
    if (n.alive && n.team !== team) {
      enemyKey += `${n.id}:${Math.round(n.x * 0.5)}:${Math.round(n.y * 0.5)},`;
    }
  }
  const key = `${Math.round(origin.x)}:${Math.round(origin.y)}:${Math.round(velocity.x * 4)}:${Math.round(velocity.y * 4)}:${Math.round(wind * 10)}:${weapon}:${Math.round(gravityMult * 100)}:${team}:${snap.structureVersion ?? 0}:${snap.blocks.length}:${portalKey}|${enemyKey}|${shKey}`;
  if (cachedSightlineVal && cachedSightlineKey === key) {
    return cachedSightlineVal;
  }
  const res = computeAimFirstHit(origin, velocity, wind, weapon, gravityMult, team, snap);
  cachedSightlineKey = key;
  cachedSightlineVal = res;
  return res;
}

/**
 * Collision-aware weapon-smart sightline:
 * - Faint 18-step calm-wind reference stub when `|wind| >= 2.0`
 * - Truncated dotted/laser trajectory stopping at first solid collision
 * - First-Hit Reticle: crimson crosshair, cyan Steel/Shield bounce chevron, Portal exit preview,
 *   explosive blast-radius ghost ring, Mole 2-wall arrow, Cannon 3-dot fan cue, & Magnet vortex ring!
 */
export function drawWeaponSmartSightline(
  ctx: CanvasRenderingContext2D,
  aim: AimPreview,
  velocity: Vec2,
  wind: number,
  gravityMult: number,
  snap: WorldSnapshot,
  nowSec: number
): void {
  const analysis = computeAimFirstHitCached(
    aim.origin,
    velocity,
    wind,
    aim.weapon,
    gravityMult,
    aim.team,
    snap
  );
  const pts = analysis.truncatedPoints;
  const isMoonG = gravityMult < 0.9;

  // 1. Faint 18-step no-wind reference stub so strong crosswind bend is unmistakable!
  if (Math.abs(wind) >= 2.0 && aim.weapon !== 'sniper') {
    const calmPts = predictTrajectory(aim.origin, velocity, 0, 18, 1 / 42, aim.weapon, gravityMult);
    ctx.save();
    for (let i = 0; i < calmPts.length; i++) {
      const a = Math.max(0.08, (1 - i / calmPts.length) * 0.34);
      ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(calmPts[i].x, calmPts[i].y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Pulse blast-radius preview rings on explosive props approached by the sightline!
  if (analysis.nearbyExplosiveProps.length > 0) {
    drawExplosiveBlastPreviewRings(ctx, analysis.nearbyExplosiveProps, nowSec);
  }

  // 3. Draw main trajectory line (Sniper crimson laser vs ballistic fading dots)
  if (aim.weapon === 'sniper' && pts.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.32)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(aim.origin.x, aim.origin.y);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.moveTo(aim.origin.x, aim.origin.y);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else {
    const fullCount = Math.max(1, analysis.points.length);
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const alpha = Math.max(0.14, 1 - i / fullCount);
      const radius = Math.max(2.6, 6.2 * alpha);
      ctx.fillStyle = isMoonG
        ? `rgba(216, 180, 254, ${(alpha * 0.96).toFixed(2)})`
        : `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(2)})`;
      ctx.strokeStyle = `rgba(15, 23, 42, ${(alpha * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 4. Weapon-specific mid-arc micro cues (Cannon 3-way fan / Boomerang return whip)
  if (aim.weapon === 'cannon' && pts.length >= 10) {
    const pivot = pts[Math.min(10, pts.length - 1)];
    const prev = pts[Math.max(0, Math.min(9, pts.length - 2))];
    const dirA = Math.atan2(pivot.y - prev.y, pivot.x - prev.x);
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
    ctx.fillStyle = '#fde047';
    ctx.lineWidth = 2;
    [-0.24, 0, 0.24].forEach((off) => {
      const a = dirA + off;
      const ex = pivot.x + Math.cos(a) * 34;
      const ey = pivot.y + Math.sin(a) * 34;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (aim.weapon === 'boomerang' && pts.length >= 12) {
    const mid = pts[Math.min(12, pts.length - 1)];
    const dir = aim.team === 'left' ? 1 : -1;
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.82)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(mid.x, mid.y + 12, 16, dir > 0 ? -Math.PI * 0.65 : Math.PI * 0.2, dir > 0 ? Math.PI * 0.7 : Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Predicted First-Hit Reticle & Portal Exit / Blast Ghost!
  const hit = analysis.hit;
  const tip = hit ? hit.point : pts[pts.length - 1];
  if (!tip) return;

  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 10);
  ctx.save();

  if (hit && (hit.kind === 'steel' || hit.kind === 'shield')) {
    // Bouncing cyan ricochet / deflect chevron!
    const bounceAngle = Math.atan2(hit.normalY ?? -0.4, hit.normalX ?? (aim.team === 'left' ? -1 : 1));
    ctx.translate(tip.x, tip.y);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(bounceAngle);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.lineTo(16, 0);
    ctx.lineTo(4, 9);
    ctx.moveTo(14, -9);
    ctx.lineTo(26, 0);
    ctx.lineTo(14, 9);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (hit && hit.kind === 'portal') {
    // Portal lock ring + predicted Warp Exit preview curve!
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 18 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();

    if (hit.portalExitPoints && hit.portalExitPoints.length > 1) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(hit.portalExitPoints[0].x, hit.portalExitPoints[0].y);
      for (let i = 1; i < hit.portalExitPoints.length; i++) {
        ctx.lineTo(hit.portalExitPoints[i].x, hit.portalExitPoints[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    return;
  }

  // Explosive blast-radius / Magnet vortex ghost ring at predicted impact point
  const spec = WEAPONS[aim.weapon];
  if (hit && spec && spec.explosionRadius >= 110 && aim.weapon !== 'sniper' && aim.weapon !== 'boulder') {
    const ghostR = aim.weapon === 'magnet' ? 215 : spec.explosionRadius * 0.72;
    ctx.strokeStyle =
      aim.weapon === 'magnet'
        ? `rgba(168, 85, 247, ${(0.38 + pulse * 0.25).toFixed(2)})`
        : `rgba(251, 146, 60, ${(0.34 + pulse * 0.22).toFixed(2)})`;
    ctx.fillStyle =
      aim.weapon === 'magnet' ? 'rgba(168, 85, 247, 0.08)' : 'rgba(251, 146, 60, 0.06)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, ghostR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Mole 2-wall burrow arrow cue through impact surface!
  if (hit && aim.weapon === 'mole' && pts.length >= 2) {
    const prev = pts[Math.max(0, pts.length - 2)];
    const penA = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    ctx.save();
    ctx.translate(tip.x, tip.y);
    ctx.rotate(penA);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(42, 0);
    ctx.moveTo(16, -8);
    ctx.lineTo(26, 0);
    ctx.lineTo(16, 8);
    ctx.moveTo(32, -8);
    ctx.lineTo(42, 0);
    ctx.lineTo(32, 8);
    ctx.stroke();
    ctx.restore();
  }

  // Crisp impact crosshair reticle
  const reticleCol = hit?.kind === 'neighbor' || hit?.kind === 'explosive_prop' ? '#ef4444' : '#facc15';
  ctx.strokeStyle = reticleCol;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 12 + pulse * 2, 0, Math.PI * 2);
  ctx.moveTo(tip.x - 18, tip.y);
  ctx.lineTo(tip.x + 18, tip.y);
  ctx.moveTo(tip.x, tip.y - 18);
  ctx.lineTo(tip.x, tip.y + 18);
  ctx.stroke();
  ctx.restore();
}
