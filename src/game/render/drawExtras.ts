import { TEAM_META, WEAPONS } from '../constants.ts';
import type { FlashSlot } from '../particles.ts';
import { computeSlingshotVelocity, predictTrajectory } from '../rules.ts';
import type {
  BlockState,
  NeighborState,
  ProjectileState,
  TrampolineShieldState,
  Vec2,
  WeaponId,
  WorldBiomeId,
} from '../types.ts';

/**
 * Computes clean screen-space-compensated font scale so world labels remain crisp
 * whether zoomed out to 0.25x valley overview or zoomed in to 1.0x close-up.
 */
export function computeZoomLabelScale(zoom: number, minScale = 0.72, maxScale = 2.35): number {
  const safeZoom = Math.max(0.08, zoom);
  return Math.max(minScale, Math.min(maxScale, 0.56 / Math.sqrt(safeZoom)));
}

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
  const haze = ctx.createLinearGradient(0, viewportH * 0.48, 0, viewportH * 0.92);
  haze.addColorStop(0, 'rgba(255, 255, 255, 0)');
  haze.addColorStop(0.65, hazeColor);
  haze.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, viewportH * 0.48, viewportW, viewportH * 0.44);

  if (suddenDeathActive) {
    // Dramatic brooding Sudden Death thunderhead veil at upper sky
    const storm = ctx.createLinearGradient(0, 0, 0, viewportH * 0.42);
    storm.addColorStop(0, 'rgba(15, 23, 42, 0.54)');
    storm.addColorStop(0.55, 'rgba(30, 41, 59, 0.24)');
    storm.addColorStop(1, 'rgba(30, 41, 59, 0)');
    ctx.fillStyle = storm;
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
  // Soft warm radial aura behind active shooter
  const grad = ctx.createRadialGradient(nbr.x, nbr.y - 6, 8, nbr.x, nbr.y - 6, radius);
  grad.addColorStop(0, `${col}48`);
  grad.addColorStop(0.55, `${col}1f`);
  grad.addColorStop(1, `${col}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(nbr.x, nbr.y - 6, radius, 0, Math.PI * 2);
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

/**
 * Faint dashed memory curve of the active team's previous shot trajectory for tactile wind/power adjustment.
 */
export function drawLastShotGhostArc(
  ctx: CanvasRenderingContext2D,
  lastShot: { origin: Vec2; pull: Vec2; weapon: WeaponId },
  wind: number,
  gravityMult: number
): void {
  const { velocity, valid } = computeSlingshotVelocity(lastShot.pull, lastShot.weapon);
  if (!valid) return;
  const pts = predictTrajectory(lastShot.origin, velocity, wind, 40, 1 / 42, lastShot.weapon, gravityMult);
  if (pts.length < 2) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 248, 235, 0.34)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(lastShot.origin.x, lastShot.origin.y);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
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
