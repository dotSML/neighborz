import { generateProceduralHouseSpec } from './proceduralWorld.ts';
import type {
  BlockBlueprint,
  HouseMapId,
  HouseMapSpec,
  NeighborBlueprint,
  ProceduralOrnament,
  TeamId,
  TemplateMapId,
  WallpaperRect,
} from './types.ts';

/**
 * Sixteen colossal, architecturally intricate handcrafted template fortresses
 * plus deterministic seeded procedural houses via `generateProceduralHouseSpec`.
 * Coordinates are relative to house anchor X and GROUND_Y (negative Y is up).
 * Street-facing side is +X for left house (Maple), automatically mirrored (-X) for right house (Oak).
 * Every wall, floor slab, prop, turret, and 6-member family spot is mathematically flush for 100% rest stability.
 */
export const HOUSE_MAPS: Record<TemplateMapId, HouseMapSpec> = {
  /**
   * 1. NOTRE-SKY CATHEDRAL — Soaring 8-tier Gothic cathedral with twin bell-towers,
   * giant luminous stained-glass rose window, external flying buttresses, chandeliers & fireworks vault!
   */
  grand_cathedral: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const ornaments: ProceduralOrnament[] = [];
    const slabH = 22;

    // Story 1 — Grand Vaulted Nave & Cloister (y: 0..-152)
    const h1 = 130;
    const f1 = 0;
    const c1 = f1 - h1 - slabH; // -152
    const sc1 = f1 - h1 - slabH * 0.5; // -141
    wallpaperRects.push({ x: 0, y: c1, w: 820, h: h1 + slabH });
    for (const cx of [-410, -274, -138, 0, 138, 274, 410]) {
      const isFront = cx === 410;
      blocks.push({
        x: cx,
        y: f1 - h1 * 0.5,
        w: isFront ? 20 : 24,
        h: h1,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'stained_glass' : 'gothic_rib',
      });
    }
    blocks.push({ x: -286, y: sc1, w: 292, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 0, y: sc1, w: 272, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 286, y: sc1, w: 292, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: -342, y: f1 - 26, w: 36, h: 52, material: 'prop', propKind: 'steam_boiler' });
    blocks.push({ x: -206, y: f1 - 28, w: 38, h: 56, material: 'prop', propKind: 'bell' });
    blocks.push({ x: -69, y: f1 - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
    blocks.push({ x: 69, y: f1 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: 206, y: f1 - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
    ornaments.push({
      kind: 'arch_portico',
      x: 0,
      y: f1,
      supportX: 0,
      supportY: sc1,
      supportHalfW: 110,
      supportHalfH: 14,
      width: 248,
      height: h1,
      accent: '#475569',
      secondaryAccent: '#fde047',
    });

    // Story 2 — Triforium Gallery & Grand Nave Span (y: -152..-290)
    const h2 = 116;
    const f2 = c1; // -152
    const c2 = f2 - h2 - slabH; // -290
    const sc2 = f2 - h2 - slabH * 0.5; // -279
    wallpaperRects.push({ x: 0, y: c2, w: 796, h: h2 + slabH });
    for (const cx of [-398, -268, -138, 138, 268, 398]) {
      const isFront = cx === 398;
      blocks.push({
        x: cx,
        y: f2 - h2 * 0.5,
        w: isFront ? 20 : 24,
        h: h2,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'stained_glass' : 'gothic_rib',
      });
    }
    blocks.push({ x: -280, y: sc2, w: 280, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 0, y: sc2, w: 272, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 280, y: sc2, w: 280, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: -333, y: f2 - 28, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' });
    blocks.push({ x: 0, y: f2 - 28, w: 38, h: 56, material: 'prop', propKind: 'bell' });
    blocks.push({ x: 333, y: f2 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });

    // Story 3 — Luminous Rose-Window Clerestory (y: -290..-430)
    const h3 = 118;
    const f3 = c2; // -290
    const c3 = f3 - h3 - slabH; // -430
    const sc3 = f3 - h3 - slabH * 0.5; // -419
    wallpaperRects.push({ x: 0, y: c3, w: 768, h: h3 + slabH });
    for (const cx of [-384, -242, -124, 124, 242, 384]) {
      const isFront = cx === 384;
      blocks.push({
        x: cx,
        y: f3 - h3 * 0.5,
        w: isFront ? 20 : 24,
        h: h3,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'stained_glass' : 'gothic_rib',
      });
    }
    blocks.push({ x: -265, y: sc3, w: 278, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 0, y: sc3, w: 244, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: 265, y: sc3, w: 278, h: slabH, material: 'wood', style: 'gothic_rib' });
    blocks.push({ x: -313, y: f3 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: -183, y: f3 - 26, w: 28, h: 52, material: 'prop', propKind: 'lantern' });
    blocks.push({ x: 0, y: f3 - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
    blocks.push({ x: 183, y: f3 - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
    ornaments.push({
      kind: 'rose_window',
      x: 0,
      y: f3 - h3 * 0.54,
      supportX: 0,
      supportY: sc3,
      supportHalfW: 96,
      supportHalfH: 14,
      radius: 48,
      accent: '#f59e0b',
      secondaryAccent: '#ec4899',
    });

    // Twin Gothic Bell-Towers (Stories 4-6: y = -430..-796) + External Flying Buttresses!
    const towerH = [104, 100, 96];
    let rightTowerF5Y = -556;
    for (const side of [-1, 1] as const) {
      let ty = c3; // -430
      for (let st = 0; st < towerH.length; st++) {
        const h = towerH[st];
        const ceilY = ty - h - slabH;
        const scy = ty - h - slabH * 0.5;
        if (side === 1 && st === 1) rightTowerF5Y = ty;
        wallpaperRects.push({ x: side * 298, y: ceilY, w: 148, h: h + slabH });
        const innerX = side * 224;
        const outerX = side * 372;
        const frontGlass = side === 1 && st >= 1;
        blocks.push({ x: innerX, y: ty - h * 0.5, w: 24, h, material: 'brick', style: 'gothic_rib' });
        blocks.push({
          x: outerX,
          y: ty - h * 0.5,
          w: frontGlass ? 20 : 24,
          h,
          material: frontGlass ? 'glass' : 'brick',
          style: frontGlass ? 'stained_glass' : 'gothic_rib',
        });
        blocks.push({
          x: side * 298,
          y: scy,
          w: 182,
          h: slabH,
          material: st === towerH.length - 1 ? 'roof' : 'wood',
          style: 'gothic_rib',
        });
        if (st === 0) {
          blocks.push({ x: side * 298, y: ty - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        } else if (st === 2) {
          blocks.push({ x: side * 298, y: ty - 28, w: 38, h: 56, material: 'prop', propKind: 'bell' });
        }
        ty = ceilY;
      }
      // Gothic Bell-Tower Lancet Spire Crown
      ornaments.push({
        kind: 'bell_belfry',
        x: side * 298,
        y: ty,
        supportX: side * 298,
        supportY: ty + slabH * 0.5,
        supportHalfW: 68,
        supportHalfH: 14,
        width: 164,
        height: 128,
        accent: '#334155',
        secondaryAccent: '#facc15',
      });
      // Sweeping External Gothic Flying Buttresses connecting towers & central sanctuary!
      ornaments.push({
        kind: 'flying_buttress',
        x: side * 172,
        y: c3,
        supportX: side * 224,
        supportY: c3 - 52,
        supportHalfW: 32,
        supportHalfH: 36,
        width: side * 96,
        height: 112,
        accent: '#64748b',
        secondaryAccent: '#cbd5e1',
      });
      // Outer Buttress Pier flanking Story 1-3 walls
      ornaments.push({
        kind: 'flying_buttress',
        x: side * 428,
        y: c1,
        supportX: side * 398,
        supportY: c1 - 58,
        supportHalfW: 28,
        supportHalfH: 40,
        width: -side * 58,
        height: 126,
        accent: '#64748b',
        secondaryAccent: '#cbd5e1',
      });
    }

    // Central Vaulted Crossing Tower (Stories 4-5: y = -430..-674) + Soaring Gothic Flèche Spire!
    let cy = c3;
    const crossF4Y = cy;
    const crossH = [104, 96];
    const crossHW = [114, 98];
    let crossF5Y = cy - 126;
    for (let ct = 0; ct < crossH.length; ct++) {
      const h = crossH[ct];
      const hw = crossHW[ct];
      const ceilY = cy - h - slabH;
      const scy = cy - h - slabH * 0.5;
      if (ct === 1) crossF5Y = cy;
      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      blocks.push({ x: -hw, y: cy - h * 0.5, w: 24, h, material: 'brick', style: 'gothic_rib' });
      blocks.push({
        x: hw,
        y: cy - h * 0.5,
        w: ct === 1 ? 20 : 24,
        h,
        material: ct === 1 ? 'glass' : 'brick',
        style: ct === 1 ? 'stained_glass' : 'gothic_rib',
      });
      blocks.push({
        x: 0,
        y: scy,
        w: hw * 2 + 34,
        h: slabH,
        material: ct === 1 ? 'roof' : 'wood',
        style: 'gothic_rib',
      });
      if (ct === 0) {
        blocks.push({ x: 0, y: crossF4Y - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
      }
      cy = ceilY;
    }
    ornaments.push({
      kind: 'bell_belfry',
      x: 0,
      y: cy,
      supportX: 0,
      supportY: cy + slabH * 0.5,
      supportHalfW: 72,
      supportHalfH: 14,
      width: 192,
      height: 162,
      accent: '#1e293b',
      secondaryAccent: '#fde047',
    });

    return {
      id: 'grand_cathedral' as const,
      name: 'Notre-Sky Cathedral',
      tagline: 'Gothic cathedral with twin bell-towers, flying buttresses, giant rose window & fireworks vault',
      stories: '6-Tier Cathedral',
      foundationWidth: 868,
      footprintWidth: 910,
      footprintHeight: 960,
      wallpaperTint: 'rgba(226, 232, 240, 0.46)',
      wallpaperPattern: 'brick_interior' as const,
      wallpaperRects,
      blocks,
      ornaments,
      neighborSpots: [
        { x: 342, y: f1 - 24 },
        { x: 313, y: f3 - 24 },
        { x: 203, y: f2 - 24 },
        { x: -203, y: f2 - 24 },
        { x: 298, y: rightTowerF5Y - 24 },
        { x: 0, y: crossF5Y - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  /**
   * 2. BABYLON HANGING GARDENS — Monumental 6-tier marble colonnade ziggurat overflowing
   * with animated cascading waterfalls, emerald botanical canopies, arcane crystals & gilded lotus dome!
   */
  hanging_gardens: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const ornaments: ProceduralOrnament[] = [];
    const slabH = 22;
    let curY = 0;

    // Tier 1 (y: 0..-142, cols: -432..+432)
    const f1 = curY;
    const h1 = 120;
    const c1 = f1 - h1 - slabH;
    const sc1 = f1 - h1 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c1, w: 864, h: h1 + slabH });
    for (const cx of [-432, -288, -144, 0, 144, 288, 432]) {
      const isFront = cx === 432;
      blocks.push({
        x: cx,
        y: f1 - h1 * 0.5,
        w: isFront ? 20 : 24,
        h: h1,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'standard' : 'marble_colonnade',
      });
    }
    blocks.push({ x: -300, y: sc1, w: 308, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: 0, y: sc1, w: 284, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: 300, y: sc1, w: 308, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: -360, y: f1 - 26, w: 36, h: 52, material: 'prop', propKind: 'steam_boiler' });
    blocks.push({ x: -216, y: f1 - 26, w: 28, h: 52, material: 'prop', propKind: 'plant' });
    blocks.push({ x: -72, y: f1 - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
    blocks.push({ x: 72, y: f1 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: 216, y: f1 - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
    ornaments.push({
      kind: 'arch_portico',
      x: 0,
      y: f1,
      supportX: 0,
      supportY: sc1,
      supportHalfW: 110,
      supportHalfH: 14,
      width: 264,
      height: h1,
      accent: '#eab308',
      secondaryAccent: '#fef9c3',
    });
    // Cascading waterfalls & lush botanical railings from Tier 1 terraces
    for (const side of [-1, 1] as const) {
      ornaments.push({
        kind: 'balcony_railing',
        x: side * 408,
        y: c1,
        supportX: side * 408,
        supportY: sc1,
        supportHalfW: 36,
        supportHalfH: 12,
        width: 82,
        height: 24,
        accent: '#eab308',
      });
      ornaments.push({
        kind: 'hanging_waterfall',
        x: side * 432,
        y: c1,
        supportX: side * 408,
        supportY: sc1,
        supportHalfW: 40,
        supportHalfH: 12,
        width: 22,
        height: 144,
      });
    }
    curY = c1;

    // Tier 2 (y: -142..-278, cols: -348..+348)
    const f2 = curY;
    const h2 = 114;
    const c2 = f2 - h2 - slabH;
    const sc2 = f2 - h2 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c2, w: 696, h: h2 + slabH });
    for (const cx of [-348, -232, -116, 0, 116, 232, 348]) {
      const isFront = cx === 348;
      blocks.push({
        x: cx,
        y: f2 - h2 * 0.5,
        w: isFront ? 20 : 24,
        h: h2,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'standard' : 'marble_colonnade',
      });
    }
    blocks.push({ x: -244, y: sc2, w: 252, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: 0, y: sc2, w: 228, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: 244, y: sc2, w: 252, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: -290, y: f2 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: -58, y: f2 - 26, w: 30, h: 52, material: 'prop', propKind: 'crystal' });
    blocks.push({ x: 58, y: f2 - 26, w: 28, h: 52, material: 'prop', propKind: 'plant' });
    for (const side of [-1, 1] as const) {
      ornaments.push({
        kind: 'balcony_railing',
        x: side * 326,
        y: c2,
        supportX: side * 326,
        supportY: sc2,
        supportHalfW: 36,
        supportHalfH: 12,
        width: 82,
        height: 24,
        accent: '#eab308',
      });
      ornaments.push({
        kind: 'hanging_waterfall',
        x: side * 352,
        y: c2,
        supportX: side * 326,
        supportY: sc2,
        supportHalfW: 36,
        supportHalfH: 12,
        width: 20,
        height: 138,
      });
    }
    curY = c2;

    // Tier 3 (y: -278..-408, cols: -268..+268)
    const f3 = curY;
    const h3 = 108;
    const c3 = f3 - h3 - slabH;
    const sc3 = f3 - h3 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c3, w: 536, h: h3 + slabH });
    for (const cx of [-268, -134, 0, 134, 268]) {
      const isFront = cx === 268;
      blocks.push({
        x: cx,
        y: f3 - h3 * 0.5,
        w: isFront ? 20 : 24,
        h: h3,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'stained_glass' : 'marble_colonnade',
      });
    }
    blocks.push({ x: -146, y: sc3, w: 288, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: 146, y: sc3, w: 288, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: -201, y: f3 - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
    blocks.push({ x: -67, y: f3 - 28, w: 38, h: 56, material: 'prop', propKind: 'bell' });
    blocks.push({ x: 67, y: f3 - 26, w: 28, h: 52, material: 'prop', propKind: 'plant' });
    for (const side of [-1, 1] as const) {
      ornaments.push({
        kind: 'foliage',
        x: side * 268,
        y: c3 - 10,
        supportX: side * 244,
        supportY: sc3,
        supportHalfW: 36,
        supportHalfH: 12,
        radius: 56,
      });
      ornaments.push({
        kind: 'hanging_waterfall',
        x: side * 276,
        y: c3,
        supportX: side * 244,
        supportY: sc3,
        supportHalfW: 36,
        supportHalfH: 12,
        width: 18,
        height: 132,
      });
    }
    curY = c3;

    // Tier 4 (y: -408..-532, cols: -204, -68, 68, 204)
    const f4 = curY;
    const h4 = 102;
    const c4 = f4 - h4 - slabH;
    const sc4 = f4 - h4 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c4, w: 408, h: h4 + slabH });
    for (const cx of [-204, -68, 68, 204]) {
      const isFront = cx === 204;
      blocks.push({
        x: cx,
        y: f4 - h4 * 0.5,
        w: isFront ? 20 : 24,
        h: h4,
        material: isFront ? 'glass' : 'wood',
        style: isFront ? 'standard' : 'marble_colonnade',
      });
    }
    blocks.push({ x: 0, y: sc4, w: 448, h: slabH, material: 'wood', style: 'canopy' });
    blocks.push({ x: -136, y: f4 - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
    blocks.push({ x: 0, y: f4 - 26, w: 30, h: 52, material: 'prop', propKind: 'crystal' });
    curY = c4;

    // Tier 5 (y: -532..-652, cols: -140, 0, 140)
    const f5 = curY;
    const h5 = 98;
    const c5 = f5 - h5 - slabH;
    const sc5 = f5 - h5 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c5, w: 280, h: h5 + slabH });
    for (const cx of [-140, 0, 140]) {
      const isFront = cx === 140;
      blocks.push({
        x: cx,
        y: f5 - h5 * 0.5,
        w: isFront ? 20 : 24,
        h: h5,
        material: isFront ? 'glass' : 'brick',
        style: isFront ? 'stained_glass' : 'marble_colonnade',
      });
    }
    blocks.push({ x: 0, y: sc5, w: 316, h: slabH, material: 'wood', style: 'marble_colonnade' });
    blocks.push({ x: -70, y: f5 - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
    blocks.push({ x: 70, y: f5 - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
    curY = c5;

    // Tier 6 — Summit Lotus Pavilion (y: -652..-766)
    const f6 = curY;
    const h6 = 92;
    const c6 = f6 - h6 - slabH;
    const sc6 = f6 - h6 - slabH * 0.5;
    wallpaperRects.push({ x: 0, y: c6, w: 184, h: h6 + slabH });
    blocks.push({ x: -92, y: f6 - h6 * 0.5, w: 24, h: h6, material: 'brick', style: 'marble_colonnade' });
    blocks.push({ x: 92, y: f6 - h6 * 0.5, w: 20, h: h6, material: 'glass', style: 'stained_glass' });
    blocks.push({ x: 0, y: sc6, w: 224, h: slabH, material: 'roof', style: 'marble_colonnade' });
    ornaments.push({
      kind: 'onion_dome',
      x: 0,
      y: c6,
      supportX: 0,
      supportY: sc6,
      supportHalfW: 84,
      supportHalfH: 14,
      width: 206,
      height: 138,
      accent: '#0d9488',
      secondaryAccent: '#fde047',
    });

    return {
      id: 'hanging_gardens' as const,
      name: 'Babylon Hanging Gardens',
      tagline: 'Terraced marble ziggurat with cascading waterfalls, hanging canopies, crystals & golden dome',
      stories: '6-Tier Wonder',
      foundationWidth: 912,
      footprintWidth: 940,
      footprintHeight: 940,
      wallpaperTint: 'rgba(254, 249, 231, 0.5)',
      wallpaperPattern: 'chevron' as const,
      wallpaperRects,
      blocks,
      ornaments,
      neighborSpots: [
        { x: 360, y: f1 - 24 },
        { x: 201, y: f3 - 24 },
        { x: 290, y: f2 - 24 },
        { x: -174, y: f2 - 24 },
        { x: 136, y: f4 - 24 },
        { x: 0, y: f6 - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  /**
   * 3. GRAND BELLE-ÉPOQUE OPERA — Opulent Beaux-Arts marble & verdigris-copper opera palace
   * with colonnaded portico, grand chandelier ballroom, twin mansard clock-turrets & gilded dome!
   */
  clockwork_opera: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const ornaments: ProceduralOrnament[] = [];
    const slabH = 22;

    // Stories 1-3 (Grand 768px-wide Beaux-Arts Opera Palace)
    const baseH = [124, 114, 108];
    let curY = 0;
    const floorYs: number[] = [];
    for (let t = 0; t < baseH.length; t++) {
      const h = baseH[t];
      const fY = curY;
      const cY = fY - h - slabH;
      const scY = fY - h - slabH * 0.5;
      floorYs.push(fY);
      wallpaperRects.push({ x: 0, y: cY, w: 768, h: h + slabH });
      // Story 3 omits center column x=0 to create a sweeping 256px Grand Ballroom!
      const cols = t === 2 ? [-384, -256, -128, 128, 256, 384] : [-384, -256, -128, 0, 128, 256, 384];
      for (const cx of cols) {
        const isFront = cx === 384;
        blocks.push({
          x: cx,
          y: fY - h * 0.5,
          w: isFront ? 20 : 24,
          h,
          material: isFront ? 'glass' : t === 0 || Math.abs(cx) === 384 ? 'brick' : 'wood',
          style: isFront ? 'stained_glass' : t === 0 ? 'marble_colonnade' : 'copper_mansard',
        });
      }
      blocks.push({ x: -268, y: scY, w: 276, h: slabH, material: 'wood', style: 'copper_mansard' });
      blocks.push({ x: 0, y: scY, w: 252, h: slabH, material: 'wood', style: 'copper_mansard' });
      blocks.push({ x: 268, y: scY, w: 276, h: slabH, material: 'wood', style: 'copper_mansard' });

      if (t === 0) {
        blocks.push({ x: -320, y: fY - 26, w: 36, h: 52, material: 'prop', propKind: 'steam_boiler' });
        blocks.push({ x: -64, y: fY - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
        blocks.push({ x: 64, y: fY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: 192, y: fY - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
        ornaments.push({
          kind: 'arch_portico',
          x: 0,
          y: fY,
          supportX: 0,
          supportY: scY,
          supportHalfW: 100,
          supportHalfH: 14,
          width: 244,
          height: h,
          accent: '#0f766e',
          secondaryAccent: '#fde047',
        });
      } else if (t === 1) {
        blocks.push({ x: -320, y: fY - 20, w: 52, h: 40, material: 'prop', propKind: 'couch' });
        blocks.push({ x: -64, y: fY - 28, w: 38, h: 56, material: 'prop', propKind: 'bell' });
        blocks.push({ x: 64, y: fY - 28, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' });
      } else {
        blocks.push({ x: -320, y: fY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: -192, y: fY - 26, w: 28, h: 52, material: 'prop', propKind: 'lantern' });
        blocks.push({ x: 0, y: fY - 27, w: 44, h: 54, material: 'prop', propKind: 'chandelier' });
        blocks.push({ x: 192, y: fY - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
      }
      curY = cY;
    }

    // Stories 4-5: Twin Corner Copper Mansard Turrets (x = ±296)
    const f4Base = curY; // -412
    for (const side of [-1, 1] as const) {
      let ty = f4Base;
      for (let st = 0; st < 2; st++) {
        const h = st === 0 ? 102 : 96;
        const cY = ty - h - slabH;
        const scY = ty - h - slabH * 0.5;
        wallpaperRects.push({ x: side * 296, y: cY, w: 144, h: h + slabH });
        const frontGlass = side === 1 && st === 1;
        blocks.push({ x: side * 224, y: ty - h * 0.5, w: 24, h, material: 'brick', style: 'copper_mansard' });
        blocks.push({
          x: side * 368,
          y: ty - h * 0.5,
          w: frontGlass ? 20 : 24,
          h,
          material: frontGlass ? 'glass' : 'brick',
          style: frontGlass ? 'stained_glass' : 'copper_mansard',
        });
        blocks.push({
          x: side * 296,
          y: scY,
          w: 178,
          h: slabH,
          material: st === 1 ? 'roof' : 'wood',
          style: 'copper_mansard',
        });
        if (st === 0 && side === -1) {
          blocks.push({ x: -296, y: ty - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        }
        if (st === 1) {
          blocks.push({ x: side * 296, y: ty - 26, w: 28, h: 52, material: 'prop', propKind: 'lantern' });
        }
        ty = cY;
      }
      ornaments.push({
        kind: 'mansard_dormer',
        x: side * 296,
        y: ty,
        supportX: side * 296,
        supportY: ty + slabH * 0.5,
        supportHalfW: 66,
        supportHalfH: 14,
        width: 174,
        height: 92,
        accent: '#0f766e',
        secondaryAccent: '#fde047',
      });
      // Ornate Balcony Railings framing the upper opera terraces!
      ornaments.push({
        kind: 'balcony_railing',
        x: side * 170,
        y: f4Base,
        supportX: side * 170,
        supportY: f4Base + slabH * 0.5,
        supportHalfW: 38,
        supportHalfH: 12,
        width: 72,
        height: 24,
        accent: '#facc15',
      });
    }

    // Stories 4-6: Soaring Central Opera Rotunda & Apollo Copper Dome (y = -412..-770)
    let ry = f4Base;
    const rotH = [102, 96, 94];
    const rotHW = [116, 106, 94];
    let f6Y = ry;
    for (let rt = 0; rt < rotH.length; rt++) {
      const h = rotH[rt];
      const hw = rotHW[rt];
      const cY = ry - h - slabH;
      const scY = ry - h - slabH * 0.5;
      if (rt === 2) f6Y = ry;
      wallpaperRects.push({ x: 0, y: cY, w: hw * 2, h: h + slabH });
      blocks.push({ x: -hw, y: ry - h * 0.5, w: 24, h, material: 'brick', style: 'marble_colonnade' });
      blocks.push({
        x: hw,
        y: ry - h * 0.5,
        w: rt >= 1 ? 20 : 24,
        h,
        material: rt >= 1 ? 'glass' : 'brick',
        style: rt >= 1 ? 'stained_glass' : 'marble_colonnade',
      });
      blocks.push({
        x: 0,
        y: scY,
        w: hw * 2 + 34,
        h: slabH,
        material: rt === 2 ? 'roof' : 'wood',
        style: 'copper_mansard',
      });
      if (rt === 0) {
        blocks.push({ x: 0, y: ry - 25, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' });
      } else if (rt === 1) {
        blocks.push({ x: 0, y: ry - 30, w: 60, h: 60, material: 'prop', propKind: 'clock' });
      }
      ry = cY;
    }
    ornaments.push({
      kind: 'giant_clock',
      x: 0,
      y: ry,
      supportX: 0,
      supportY: ry + slabH * 0.5,
      supportHalfW: 72,
      supportHalfH: 14,
      radius: 48,
      accent: '#0f766e',
      secondaryAccent: '#fde047',
    });

    return {
      id: 'clockwork_opera' as const,
      name: 'Grand Belle-Époque Opera',
      tagline: 'Parisian marble & copper mansard opera palace with chandelier ballroom, clock crown & turrets',
      stories: '6-Story Opera',
      foundationWidth: 820,
      footprintWidth: 850,
      footprintHeight: 930,
      wallpaperTint: 'rgba(255, 241, 242, 0.46)',
      wallpaperPattern: 'stripes' as const,
      wallpaperRects,
      blocks,
      ornaments,
      neighborSpots: [
        { x: 320, y: floorYs[0] - 24 },
        { x: 320, y: floorYs[2] - 24 },
        { x: 192, y: floorYs[1] - 24 },
        { x: -192, y: floorYs[1] - 24 },
        { x: 296, y: f4Base - 24 },
        { x: 0, y: f6Y - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  treehouse: {
    id: 'treehouse',
    name: 'Colossal World-Tree',
    tagline: '6-tier giant oak fortress with sprawling branch wings, sniper boughs, arcade den & TNT stash',
    stories: '6 Tiers',
    foundationWidth: 760,
    footprintWidth: 790,
    footprintHeight: 892,
    wallpaperRects: [
      { x: 0, y: -146, w: 712, h: 146 },
      { x: 0, y: -286, w: 692, h: 140 },
      { x: 58, y: -422, w: 556, h: 136 },
      { x: 58, y: -554, w: 508, h: 132 },
      { x: -131, y: -680, w: 126, h: 126 },
      { x: 123, y: -680, w: 382, h: 126 },
      { x: 68, y: -788, w: 228, h: 108 },
    ],
    blocks: [
      // === TIER 1 — GIANT GNARLED ROOTS & TRUNK HALL (y: 0..-124) ===
      { x: -356, y: -62, w: 26, h: 124, material: 'wood', style: 'bark' },
      { x: -220, y: -62, w: 24, h: 124, material: 'wood', style: 'bark' },
      { x: -74, y: -62, w: 38, h: 124, material: 'brick', style: 'bark' },
      { x: 74, y: -62, w: 38, h: 124, material: 'brick', style: 'bark' },
      { x: 220, y: -62, w: 24, h: 124, material: 'wood', style: 'bark' },
      { x: 356, y: -62, w: 22, h: 124, material: 'glass' },
      { x: -288, y: -26, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      { x: -147, y: -28, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -20, w: 54, h: 40, material: 'prop', propKind: 'couch' },
      { x: 148, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Deck 1 wide branch platforms (y: -124..-146)
      { x: -192, y: -135, w: 372, h: 22, material: 'wood' },
      { x: 192, y: -135, w: 372, h: 22, material: 'wood' },

      // === TIER 2 — LOWER BRANCH ARCADE & STUDY WINGS (y: -146..-264) ===
      { x: -346, y: -205, w: 24, h: 118, material: 'wood', style: 'bark' },
      { x: -210, y: -205, w: 20, h: 118, material: 'glass' },
      { x: -74, y: -205, w: 34, h: 118, material: 'brick', style: 'bark' },
      { x: 74, y: -205, w: 34, h: 118, material: 'brick', style: 'bark' },
      { x: 210, y: -205, w: 24, h: 118, material: 'wood' },
      { x: 346, y: -205, w: 20, h: 118, material: 'glass' },
      { x: -278, y: -174, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      { x: 0, y: -172, w: 24, h: 52, material: 'prop', propKind: 'lamp' },
      { x: 278, y: -174, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      // Deck 2 branch platforms (y: -264..-286)
      { x: -190, y: -275, w: 368, h: 22, material: 'wood' },
      { x: 190, y: -275, w: 368, h: 22, material: 'wood' },

      // === TIER 3 — MID-CANOPY LOUNGE & SNIPER BOUGH (y: -286..-400) ===
      { x: -312, y: -300, w: 120, h: 28, material: 'roof', style: 'canopy' },
      { x: -218, y: -343, w: 24, h: 114, material: 'wood', style: 'bark' },
      { x: -74, y: -343, w: 32, h: 114, material: 'brick', style: 'bark' },
      { x: 74, y: -343, w: 32, h: 114, material: 'brick', style: 'bark' },
      { x: 218, y: -343, w: 22, h: 114, material: 'wood' },
      { x: 342, y: -343, w: 20, h: 114, material: 'glass' },
      { x: -146, y: -310, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 0, y: -308, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      { x: 146, y: -312, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      // Deck 3 canopy platforms (y: -400..-422)
      { x: -132, y: -411, w: 248, h: 22, material: 'wood' },
      { x: 184, y: -411, w: 352, h: 22, material: 'wood' },

      // === TIER 4 — UPPER BOUGH TERRACE & LANTERN DECK (y: -422..-532) ===
      { x: -196, y: -477, w: 22, h: 110, material: 'wood', style: 'bark' },
      { x: -68, y: -477, w: 28, h: 110, material: 'brick', style: 'bark' },
      { x: 68, y: -477, w: 28, h: 110, material: 'brick', style: 'bark' },
      { x: 196, y: -477, w: 22, h: 110, material: 'wood' },
      { x: 318, y: -477, w: 20, h: 110, material: 'glass' },
      { x: -132, y: -450, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -448, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 132, y: -450, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      // Deck 4 wide upper bough (y: -532..-554)
      { x: 58, y: -543, w: 556, h: 22, material: 'wood' },

      // === TIER 5 — SKY-CROWN GALLERY & REAR WATCH-TURRET (y: -554..-658) ===
      { x: -194, y: -606, w: 22, h: 104, material: 'wood', style: 'bark' },
      { x: -131, y: -580, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -68, y: -606, w: 26, h: 104, material: 'brick', style: 'bark' },
      { x: 68, y: -606, w: 26, h: 104, material: 'brick', style: 'bark' },
      { x: 204, y: -606, w: 20, h: 104, material: 'glass' },
      { x: 314, y: -606, w: 20, h: 104, material: 'glass' },
      { x: 0, y: -578, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 136, y: -580, w: 24, h: 52, material: 'prop', propKind: 'lamp' },
      { x: 259, y: -580, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      // Secondary rear bough turret canopy roof (y: -658..-714) — flush left half of -68 brick pillar, 4px seam from Deck 5
      { x: -141, y: -669, w: 142, h: 22, material: 'roof', style: 'canopy' },
      { x: -141, y: -694, w: 100, h: 28, material: 'roof', style: 'canopy' },
      // Deck 5 wide treetop crow's nest & lookout veranda (y: -658..-680) — spans [-66..+330] cleanly over -68, +68, +204, +314
      { x: 132, y: -669, w: 396, h: 22, material: 'wood' },

      // === TIER 6 — TREETOP CROW'S NEST, VERANDA & EMERALD OAK CROWN (y: -680..-888) ===
      { x: -40, y: -728, w: 22, h: 96, material: 'wood' },
      { x: 182, y: -728, w: 20, h: 96, material: 'glass' },
      { x: 268, y: -706, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 71, y: -790, w: 302, h: 28, material: 'roof', style: 'canopy' },
      { x: 71, y: -818, w: 220, h: 28, material: 'roof', style: 'canopy' },
      { x: 71, y: -846, w: 138, h: 28, material: 'roof', style: 'canopy' },
      { x: 71, y: -874, w: 72, h: 28, material: 'roof', style: 'canopy' },
    ],
    neighborSpots: [
      { x: 288, y: -24 },
      { x: 280, y: -310 },
      { x: 142, y: -170 },
      { x: -142, y: -170 },
      { x: 256, y: -446 },
      { x: 68, y: -704 },
    ],
  },

  galleon: {
    id: 'galleon',
    name: 'Imperial Man-O-War',
    tagline: '6-deck mahogany dreadnought with twin gun decks, stern castle, crow’s nest & powder kegs',
    stories: '6 Decks',
    foundationWidth: 790,
    footprintWidth: 820,
    footprintHeight: 912,
    wallpaperRects: [
      { x: 0, y: -146, w: 736, h: 146 },
      { x: 0, y: -286, w: 736, h: 140 },
      { x: 0, y: -422, w: 696, h: 136 },
      { x: -246, y: -554, w: 196, h: 132 },
      { x: -254, y: -680, w: 164, h: 126 },
      { x: 46, y: -554, w: 248, h: 132 },
      { x: 0, y: -776, w: 156, h: 222 },
    ],
    blocks: [
      // === DECK 1 — ORLOP BILGE & POWDER MAGAZINE (y: 0..-124) ===
      { x: -366, y: -62, w: 30, h: 124, material: 'brick', style: 'hull' },
      { x: -222, y: -62, w: 26, h: 124, material: 'brick', style: 'hull' },
      { x: -78, y: -62, w: 30, h: 124, material: 'brick', style: 'hull' },
      { x: 78, y: -62, w: 30, h: 124, material: 'brick', style: 'hull' },
      { x: 222, y: -62, w: 26, h: 124, material: 'brick', style: 'hull' },
      { x: 366, y: -62, w: 28, h: 124, material: 'brick', style: 'hull' },
      { x: -294, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -150, y: -26, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 0, y: -28, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 150, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Lower gun deck planks (y: -124..-146)
      { x: -196, y: -135, w: 380, h: 22, material: 'wood', style: 'hull' },
      { x: 196, y: -135, w: 380, h: 22, material: 'wood', style: 'hull' },

      // === DECK 2 — MAIN GUN DECK & GALLEY (y: -146..-264) ===
      { x: -366, y: -205, w: 28, h: 118, material: 'brick', style: 'hull' },
      { x: -222, y: -205, w: 22, h: 118, material: 'glass', style: 'stained_glass' },
      { x: -78, y: -205, w: 28, h: 118, material: 'wood', style: 'bark' },
      { x: 78, y: -205, w: 28, h: 118, material: 'wood', style: 'bark' },
      { x: 222, y: -205, w: 26, h: 118, material: 'brick', style: 'hull' },
      { x: 366, y: -205, w: 22, h: 118, material: 'glass' },
      { x: -294, y: -166, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: 0, y: -170, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 294, y: -170, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Upper weather deck planks (y: -264..-286)
      { x: -196, y: -275, w: 380, h: 22, material: 'wood', style: 'hull' },
      { x: 196, y: -275, w: 380, h: 22, material: 'wood', style: 'hull' },

      // === DECK 3 — ADMIRAL'S CABIN, QUARTERDECK & FORECASTLE (y: -286..-400) ===
      { x: -352, y: -343, w: 28, h: 114, material: 'brick', style: 'hull' },
      { x: -214, y: -343, w: 22, h: 114, material: 'glass', style: 'stained_glass' },
      { x: -74, y: -343, w: 28, h: 114, material: 'wood', style: 'bark' },
      { x: 74, y: -343, w: 28, h: 114, material: 'wood', style: 'bark' },
      { x: 214, y: -343, w: 24, h: 114, material: 'brick', style: 'hull' },
      { x: 348, y: -343, w: 20, h: 114, material: 'glass' },
      { x: -282, y: -314, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: -144, y: -314, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 0, y: -312, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 144, y: -312, w: 38, h: 52, material: 'prop', propKind: 'helm' },
      // Poop deck & forecastle planks (y: -400..-422)
      { x: -190, y: -411, w: 368, h: 22, material: 'wood', style: 'hull' },
      { x: 186, y: -411, w: 360, h: 22, material: 'wood', style: 'hull' },

      // === DECK 4 — HIGH STERN CASTLE, FORECASTLE BASTION & MAINMAST (y: -422..-532) ===
      { x: -338, y: -477, w: 26, h: 110, material: 'brick', style: 'hull' },
      { x: -164, y: -477, w: 22, h: 110, material: 'glass', style: 'stained_glass' },
      { x: -251, y: -543, w: 214, h: 22, material: 'roof', style: 'hull' },
      // Central mast rigging & forward sniper top
      { x: -72, y: -477, w: 24, h: 110, material: 'wood', style: 'bark' },
      { x: 72, y: -477, w: 24, h: 110, material: 'wood', style: 'bark' },
      { x: 198, y: -477, w: 20, h: 110, material: 'glass' },
      { x: 64, y: -543, w: 308, h: 22, material: 'wood', style: 'hull' },
      // Forward forecastle bow parapet & powder stash
      { x: 264, y: -446, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 336, y: -452, w: 28, h: 60, material: 'brick', style: 'hull' },

      // === DECK 5 — ADMIRAL'S STERN LANTERN TOWER & TOPGALLANT PLATFORM (y: -554..-658) ===
      { x: -336, y: -606, w: 24, h: 104, material: 'brick', style: 'hull' },
      { x: -172, y: -606, w: 22, h: 104, material: 'glass', style: 'stained_glass' },
      { x: -254, y: -580, w: 38, h: 52, material: 'prop', propKind: 'helm' },
      { x: -254, y: -669, w: 204, h: 22, material: 'roof', style: 'hull' },
      { x: -324, y: -706, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -242, y: -692, w: 108, h: 24, material: 'roof', style: 'hull' },
      // Mainmast topgallant deck
      { x: -72, y: -606, w: 22, h: 104, material: 'wood' },
      { x: 72, y: -606, w: 22, h: 104, material: 'wood' },
      { x: 182, y: -606, w: 18, h: 104, material: 'glass' },
      { x: 0, y: -582, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 127, y: -580, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 54, y: -669, w: 292, h: 22, material: 'wood', style: 'hull' },

      // === DECK 6 — SKY CROW'S NEST, PARAPET & ROYAL TOPMAST (y: -680..-908) ===
      { x: -64, y: -728, w: 20, h: 96, material: 'wood' },
      { x: 64, y: -728, w: 20, h: 96, material: 'wood' },
      { x: 138, y: -706, w: 26, h: 52, material: 'brick', style: 'hull' },
      { x: 0, y: -788, w: 176, h: 24, material: 'roof', style: 'hull' },
      { x: 0, y: -852, w: 28, h: 104, material: 'wood', style: 'bark' },
    ],
    neighborSpots: [
      { x: 294, y: -24 },
      { x: 282, y: -310 },
      { x: 150, y: -170 },
      { x: -150, y: -170 },
      { x: -250, y: -446 },
      { x: 0, y: -704 },
    ],
  },

  pagoda: {
    id: 'pagoda',
    name: 'Grand Celestial Pagoda',
    tagline: '6-tier soaring imperial Zen temple with upturned dragon eaves, lanterns, bells & spire',
    stories: '6 Tiers',
    foundationWidth: 770,
    footprintWidth: 800,
    footprintHeight: 948,
    wallpaperRects: [
      { x: 0, y: -148, w: 720, h: 148 },
      { x: 0, y: -290, w: 632, h: 142 },
      { x: 0, y: -428, w: 536, h: 138 },
      { x: 0, y: -562, w: 436, h: 134 },
      { x: 0, y: -690, w: 332, h: 128 },
      { x: 0, y: -810, w: 212, h: 120 },
    ],
    blocks: [
      // === TIER 1 — GRAND TEMPLE SANCTUARY (y: 0..-122) ===
      { x: -354, y: -61, w: 28, h: 122, material: 'brick' },
      { x: -216, y: -61, w: 24, h: 122, material: 'wood' },
      { x: -74, y: -61, w: 30, h: 122, material: 'brick' },
      { x: 74, y: -61, w: 30, h: 122, material: 'brick' },
      { x: 216, y: -61, w: 24, h: 122, material: 'wood' },
      { x: 354, y: -61, w: 26, h: 122, material: 'brick' },
      { x: -285, y: -26, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 0, y: -28, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 145, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Tier 1 sweeping pagoda eaves (y: -122..-148)
      { x: -196, y: -135, w: 380, h: 26, material: 'roof', style: 'pagoda_eave' },
      { x: 196, y: -135, w: 380, h: 26, material: 'roof', style: 'pagoda_eave' },

      // === TIER 2 — CRIMSON LANTERN PAVILION & CORNER SHRINES (y: -148..-264) ===
      { x: -356, y: -174, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -312, y: -206, w: 24, h: 116, material: 'brick' },
      { x: -182, y: -206, w: 22, h: 116, material: 'glass' },
      { x: -64, y: -206, w: 26, h: 116, material: 'wood' },
      { x: 64, y: -206, w: 26, h: 116, material: 'wood' },
      { x: 182, y: -206, w: 24, h: 116, material: 'wood' },
      { x: 312, y: -206, w: 22, h: 116, material: 'glass' },
      { x: 356, y: -174, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -246, y: -176, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -174, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      // Tier 2 upturned eaves (y: -264..-290)
      { x: -172, y: -277, w: 332, h: 26, material: 'roof', style: 'pagoda_eave' },
      { x: 172, y: -277, w: 332, h: 26, material: 'roof', style: 'pagoda_eave' },

      // === TIER 3 — SHOJI TEA GALLERY & TERRACE LANTERNS (y: -290..-402) ===
      { x: -306, y: -316, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -264, y: -346, w: 24, h: 112, material: 'brick' },
      { x: -132, y: -346, w: 22, h: 112, material: 'wood' },
      { x: 0, y: -346, w: 28, h: 112, material: 'brick' },
      { x: 132, y: -346, w: 22, h: 112, material: 'wood' },
      { x: 264, y: -346, w: 20, h: 112, material: 'glass' },
      { x: 306, y: -316, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -198, y: -318, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: -66, y: -316, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      { x: 66, y: -314, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 198, y: -316, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      // Tier 3 sweeping pagoda eave (y: -402..-428)
      { x: 0, y: -415, w: 588, h: 26, material: 'roof', style: 'pagoda_eave' },

      // === TIER 4 — CLOUD MEDITATION HALL & WINGED CORNER SHRINES (y: -428..-536) ===
      { x: -258, y: -460, w: 24, h: 64, material: 'brick' },
      { x: -258, y: -504, w: 64, h: 24, material: 'roof', style: 'pagoda_eave' },
      { x: -214, y: -482, w: 24, h: 108, material: 'brick' },
      { x: -74, y: -482, w: 22, h: 108, material: 'wood' },
      { x: 74, y: -482, w: 22, h: 108, material: 'wood' },
      { x: 214, y: -482, w: 20, h: 108, material: 'glass' },
      { x: 258, y: -460, w: 24, h: 64, material: 'brick' },
      { x: 258, y: -504, w: 64, h: 24, material: 'roof', style: 'pagoda_eave' },
      { x: -144, y: -452, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 0, y: -454, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      // Tier 4 sweeping pagoda eave (y: -536..-562)
      { x: 0, y: -549, w: 488, h: 26, material: 'roof', style: 'pagoda_eave' },

      // === TIER 5 — CELESTIAL ARCHIVE & FLANKING TEMPLE BELLS (y: -562..-664) ===
      { x: -206, y: -590, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: -162, y: -613, w: 22, h: 102, material: 'brick' },
      { x: 0, y: -613, w: 24, h: 102, material: 'wood' },
      { x: 162, y: -613, w: 20, h: 102, material: 'glass' },
      { x: 206, y: -590, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: -81, y: -590, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 81, y: -588, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      // Tier 5 sweeping pagoda eave (y: -664..-690)
      { x: 0, y: -677, w: 384, h: 26, material: 'roof', style: 'pagoda_eave' },

      // === TIER 6 — GOLDEN DRAGON BELFRY & IMPERIAL SPIRE (y: -690..-946) ===
      { x: -152, y: -716, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: -104, y: -738, w: 22, h: 96, material: 'brick' },
      { x: 104, y: -738, w: 20, h: 96, material: 'glass' },
      { x: 152, y: -716, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 0, y: -799, w: 268, h: 26, material: 'roof', style: 'pagoda_eave' },
      { x: -48, y: -842, w: 20, h: 60, material: 'brick' },
      { x: 48, y: -842, w: 20, h: 60, material: 'brick' },
      { x: 0, y: -885, w: 164, h: 26, material: 'roof', style: 'pagoda_eave' },
      { x: 0, y: -922, w: 36, h: 48, material: 'roof', style: 'pagoda_eave' },
    ],
    neighborSpots: [
      { x: 285, y: -24 },
      { x: 246, y: -172 },
      { x: 122, y: -172 },
      { x: -122, y: -172 },
      { x: 144, y: -452 },
      { x: 0, y: -714 },
    ],
  },

  observatory: {
    id: 'observatory',
    name: 'Orbital Sky-Lab',
    tagline: '6-tier steel & glass sci-fi complex with plasma reactors, radar tower & giant astro dome',
    stories: '6 Tiers',
    foundationWidth: 800,
    footprintWidth: 816,
    footprintHeight: 878,
    wallpaperRects: [
      { x: 0, y: -146, w: 752, h: 146 },
      { x: 0, y: -286, w: 724, h: 140 },
      { x: 0, y: -422, w: 692, h: 136 },
      { x: -84, y: -554, w: 468, h: 132 },
      { x: 258, y: -532, w: 148, h: 110 },
      { x: -112, y: -788, w: 312, h: 234 },
    ],
    blocks: [
      // === TIER 1 — CRYO REACTOR BAY & PLASMA VAULT (y: 0..-124) ===
      { x: -372, y: -62, w: 28, h: 124, material: 'brick', style: 'steel' },
      { x: -226, y: -62, w: 26, h: 124, material: 'brick', style: 'steel' },
      { x: -78, y: -62, w: 30, h: 124, material: 'brick', style: 'steel' },
      { x: 78, y: -62, w: 30, h: 124, material: 'brick', style: 'steel' },
      { x: 226, y: -62, w: 26, h: 124, material: 'brick', style: 'steel' },
      { x: 372, y: -62, w: 22, h: 124, material: 'glass' },
      { x: -299, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -152, y: -26, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: 0, y: -26, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: 152, y: -28, w: 38, h: 56, material: 'prop', propKind: 'arcade' },
      // Deck 1 steel girders (y: -124..-146)
      { x: -198, y: -135, w: 384, h: 22, material: 'wood', style: 'steel' },
      { x: 198, y: -135, w: 384, h: 22, material: 'wood', style: 'steel' },

      // === TIER 2 — TELEMETRY BRIDGE & CYBER DECK (y: -146..-264) ===
      { x: -358, y: -205, w: 26, h: 118, material: 'brick', style: 'steel' },
      { x: -216, y: -205, w: 22, h: 118, material: 'glass' },
      { x: -76, y: -205, w: 28, h: 118, material: 'brick', style: 'steel' },
      { x: 76, y: -205, w: 28, h: 118, material: 'brick', style: 'steel' },
      { x: 216, y: -205, w: 22, h: 118, material: 'glass' },
      { x: 358, y: -205, w: 24, h: 118, material: 'brick', style: 'steel' },
      { x: -287, y: -168, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      { x: 0, y: -170, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 287, y: -172, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      // Deck 2 steel girders (y: -264..-286)
      { x: -192, y: -275, w: 372, h: 22, material: 'wood', style: 'steel' },
      { x: 192, y: -275, w: 372, h: 22, material: 'wood', style: 'steel' },

      // === TIER 3 — ZERO-G LAB & LASER OPTICS WING (y: -286..-400) ===
      { x: -342, y: -343, w: 26, h: 114, material: 'brick', style: 'steel' },
      { x: -198, y: -343, w: 22, h: 114, material: 'glass' },
      { x: -64, y: -343, w: 28, h: 114, material: 'brick', style: 'steel' },
      { x: 64, y: -343, w: 28, h: 114, material: 'brick', style: 'steel' },
      { x: 198, y: -343, w: 22, h: 114, material: 'wood', style: 'steel' },
      { x: 342, y: -343, w: 20, h: 114, material: 'glass' },
      { x: -270, y: -312, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: -131, y: -314, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -312, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: 131, y: -314, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      // Deck 3 girders (y: -400..-422)
      { x: -184, y: -411, w: 356, h: 22, material: 'wood', style: 'steel' },
      { x: 184, y: -411, w: 356, h: 22, material: 'wood', style: 'steel' },

      // === TIER 4 — STAR-CHART COMMAND & FORWARD RADAR POD (y: -422..-532) ===
      { x: -318, y: -477, w: 26, h: 110, material: 'brick', style: 'steel' },
      { x: -176, y: -477, w: 22, h: 110, material: 'glass' },
      { x: -36, y: -477, w: 26, h: 110, material: 'brick', style: 'steel' },
      { x: 116, y: -477, w: 22, h: 110, material: 'glass' },
      { x: -247, y: -446, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -106, y: -448, w: 42, h: 52, material: 'prop', propKind: 'telescope' },
      { x: 40, y: -446, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -101, y: -543, w: 472, h: 22, material: 'wood', style: 'steel' },
      // Forward satellite radar tower on street wing!
      { x: 196, y: -477, w: 22, h: 110, material: 'wood', style: 'steel' },
      { x: 320, y: -477, w: 20, h: 110, material: 'glass' },
      { x: 258, y: -543, w: 168, h: 22, material: 'roof', style: 'steel' },
      { x: 244, y: -580, w: 30, h: 52, material: 'prop', propKind: 'crystal' },

      // === TIER 5 — REFRACTOR TELESCOPE ROTUNDA & OPTICS PYLONS (y: -554..-658) ===
      { x: -308, y: -584, w: 32, h: 60, material: 'brick', style: 'steel' },
      { x: -272, y: -606, w: 26, h: 104, material: 'brick', style: 'steel' },
      { x: -112, y: -606, w: 24, h: 104, material: 'wood', style: 'steel' },
      { x: 48, y: -606, w: 22, h: 104, material: 'glass' },
      { x: 96, y: -584, w: 28, h: 60, material: 'brick', style: 'steel' },
      { x: 96, y: -640, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: -192, y: -580, w: 42, h: 52, material: 'prop', propKind: 'telescope' },
      { x: -32, y: -580, w: 30, h: 52, material: 'prop', propKind: 'crystal' },
      { x: -112, y: -669, w: 356, h: 22, material: 'roof', style: 'steel' },

      // === TIER 6 — GIANT GLASS ASTRO-DOME CROWN & BUTTRESS COLLARS (y: -680..-856) ===
      { x: -264, y: -706, w: 26, h: 52, material: 'brick', style: 'steel' },
      { x: -236, y: -728, w: 22, h: 96, material: 'glass' },
      { x: 12, y: -728, w: 22, h: 96, material: 'glass' },
      { x: 40, y: -706, w: 26, h: 52, material: 'brick', style: 'steel' },
      { x: -112, y: -788, w: 288, h: 24, material: 'roof', style: 'steel' },
      { x: -112, y: -812, w: 196, h: 24, material: 'roof', style: 'steel' },
      { x: -112, y: -838, w: 104, h: 28, material: 'roof', style: 'steel' },
    ],
    neighborSpots: [
      { x: 299, y: -24 },
      { x: 270, y: -310 },
      { x: 146, y: -170 },
      { x: -146, y: -170 },
      { x: 258, y: -446 },
      { x: -112, y: -704 },
    ],
  },

  citadel: {
    id: 'citadel',
    name: 'Clockwork Bastion',
    tagline: '6-story gothic stone castle with twin keep towers, stained glass, skybridge & giant clock',
    stories: '6 Stories',
    foundationWidth: 790,
    footprintWidth: 808,
    footprintHeight: 924,
    wallpaperRects: [
      { x: 0, y: -146, w: 744, h: 146 },
      { x: 0, y: -286, w: 724, h: 140 },
      { x: -252, y: -554, w: 196, h: 268 },
      { x: 252, y: -554, w: 196, h: 268 },
      { x: 0, y: -680, w: 580, h: 126 },
      { x: 0, y: -812, w: 292, h: 132 },
    ],
    blocks: [
      // === STORY 1 — ARMORED GATEHOUSE & POWDER DUNGEON (y: 0..-124) ===
      { x: -366, y: -62, w: 30, h: 124, material: 'brick', style: 'stone_arch' },
      { x: -222, y: -62, w: 28, h: 124, material: 'brick', style: 'stone_arch' },
      { x: -78, y: -62, w: 28, h: 124, material: 'brick', style: 'stone_arch' },
      { x: 78, y: -62, w: 28, h: 124, material: 'brick', style: 'stone_arch' },
      { x: 222, y: -62, w: 28, h: 124, material: 'brick', style: 'stone_arch' },
      { x: 366, y: -62, w: 30, h: 124, material: 'brick', style: 'stone_arch' },
      { x: -294, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 0, y: -20, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: 150, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Story 1 ashlar stone decks (y: -124..-146)
      { x: -196, y: -135, w: 380, h: 22, material: 'wood', style: 'stone_arch' },
      { x: 196, y: -135, w: 380, h: 22, material: 'wood', style: 'stone_arch' },

      // === STORY 2 — GREAT BANQUET HALL & STAINED GLASS GALLERY (y: -146..-264) ===
      { x: -356, y: -205, w: 28, h: 118, material: 'brick', style: 'stone_arch' },
      { x: -214, y: -205, w: 24, h: 118, material: 'glass', style: 'stained_glass' },
      { x: -74, y: -205, w: 28, h: 118, material: 'brick', style: 'stone_arch' },
      { x: 74, y: -205, w: 28, h: 118, material: 'brick', style: 'stone_arch' },
      { x: 214, y: -205, w: 24, h: 118, material: 'glass', style: 'stained_glass' },
      { x: 356, y: -205, w: 28, h: 118, material: 'brick', style: 'stone_arch' },
      { x: -285, y: -174, w: 38, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -172, w: 26, h: 52, material: 'prop', propKind: 'lamp' },
      { x: 285, y: -170, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Story 2 stone decks (y: -264..-286)
      { x: -192, y: -275, w: 372, h: 22, material: 'wood', style: 'stone_arch' },
      { x: 192, y: -275, w: 372, h: 22, material: 'wood', style: 'stone_arch' },

      // === STORY 3 — TWIN BASTION TOWERS & VAULTED COURTYARD (y: -286..-400) ===
      { x: -346, y: -343, w: 28, h: 114, material: 'brick', style: 'stone_arch' },
      { x: -158, y: -343, w: 26, h: 114, material: 'brick', style: 'stone_arch' },
      { x: -84, y: -316, w: 24, h: 60, material: 'brick', style: 'stone_arch' },
      { x: 84, y: -316, w: 24, h: 60, material: 'brick', style: 'stone_arch' },
      { x: 158, y: -343, w: 26, h: 114, material: 'brick', style: 'stone_arch' },
      { x: 346, y: -343, w: 28, h: 114, material: 'brick', style: 'stone_arch' },
      { x: -252, y: -314, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 0, y: -310, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Twin tower decks (y: -400..-422)
      { x: -252, y: -411, w: 228, h: 22, material: 'wood', style: 'stone_arch' },
      { x: 252, y: -411, w: 228, h: 22, material: 'wood', style: 'stone_arch' },

      // === STORY 4 — BELFRY TURRETS & GRAND SKYBRIDGE (y: -422..-532) ===
      { x: -338, y: -477, w: 26, h: 110, material: 'brick', style: 'stone_arch' },
      { x: -166, y: -477, w: 26, h: 110, material: 'brick', style: 'stone_arch' },
      { x: 166, y: -477, w: 26, h: 110, material: 'brick', style: 'stone_arch' },
      { x: 338, y: -477, w: 26, h: 110, material: 'brick', style: 'stone_arch' },
      { x: -252, y: -446, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Colossal spanning stone skybridge (y: -532..-554)
      { x: 0, y: -543, w: 716, h: 22, material: 'wood', style: 'stone_arch' },

      // === STORY 5 — ROYAL KEEP & CRENELLATED OUTER BATTLEMENTS (y: -554..-658) ===
      { x: -316, y: -584, w: 52, h: 60, material: 'brick', style: 'stone_arch' },
      { x: -252, y: -578, w: 36, h: 48, material: 'brick', style: 'stone_arch' },
      { x: 252, y: -578, w: 36, h: 48, material: 'brick', style: 'stone_arch' },
      { x: 316, y: -584, w: 52, h: 60, material: 'brick', style: 'stone_arch' },
      { x: -192, y: -606, w: 26, h: 104, material: 'brick', style: 'stone_arch' },
      { x: -58, y: -606, w: 24, h: 104, material: 'wood' },
      { x: 58, y: -606, w: 24, h: 104, material: 'wood' },
      { x: 192, y: -606, w: 22, h: 104, material: 'glass', style: 'stained_glass' },
      { x: -125, y: -582, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 0, y: -582, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: 125, y: -580, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      // Story 5 upper keep slab (y: -658..-680)
      { x: 0, y: -669, w: 428, h: 22, material: 'wood', style: 'stone_arch' },

      // === STORY 6 — TRI-SPIRE GOTHIC CLOCKWORK KEEP (y: -680..-918) ===
      { x: -184, y: -712, w: 26, h: 64, material: 'brick', style: 'stone_arch' },
      { x: -184, y: -756, w: 44, h: 24, material: 'roof' },
      { x: -142, y: -728, w: 26, h: 96, material: 'brick', style: 'stone_arch' },
      { x: 142, y: -728, w: 26, h: 96, material: 'brick', style: 'stone_arch' },
      { x: 184, y: -712, w: 26, h: 64, material: 'brick', style: 'stone_arch' },
      { x: 184, y: -756, w: 44, h: 24, material: 'roof' },
      { x: 48, y: -712, w: 64, h: 64, material: 'prop', propKind: 'clock' },
      { x: 0, y: -788, w: 332, h: 24, material: 'roof' },
      { x: 0, y: -812, w: 224, h: 24, material: 'roof' },
      { x: 0, y: -836, w: 132, h: 24, material: 'roof' },
      { x: 0, y: -880, w: 56, h: 64, material: 'roof' },
    ],
    ornaments: [
      { kind: 'flying_buttress', x: -378, y: -146, supportX: -356, supportY: -205, supportHalfW: 24, supportHalfH: 38, width: 54, height: 118, accent: '#78716c', secondaryAccent: '#d6d3d1' },
      { kind: 'flying_buttress', x: 378, y: -146, supportX: 356, supportY: -205, supportHalfW: 24, supportHalfH: 38, width: -54, height: 118, accent: '#78716c', secondaryAccent: '#d6d3d1' },
      { kind: 'rose_window', x: 0, y: -608, supportX: 0, supportY: -669, supportHalfW: 72, supportHalfH: 12, radius: 34, accent: '#f59e0b', secondaryAccent: '#a855f7' },
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: -135, supportHalfW: 80, supportHalfH: 14, width: 152, height: 122, accent: '#57534e', secondaryAccent: '#facc15' },
    ],
    neighborSpots: [
      { x: 294, y: -24 },
      { x: 252, y: -310 },
      { x: 144, y: -170 },
      { x: -144, y: -170 },
      { x: 252, y: -446 },
      { x: -58, y: -704 },
    ],
  },

  mansion: {
    id: 'mansion',
    name: 'Eccentric Mega-Manor',
    tagline: '6-story suburban mega-villa with café porch, arcade loft, conservatory, penthouse & chimneys',
    stories: '6 Stories',
    foundationWidth: 790,
    footprintWidth: 816,
    footprintHeight: 896,
    wallpaperRects: [
      { x: 0, y: -146, w: 744, h: 146 },
      { x: 0, y: -286, w: 716, h: 140 },
      { x: 0, y: -422, w: 668, h: 136 },
      { x: 0, y: -554, w: 588, h: 132 },
      { x: -46, y: -680, w: 432, h: 126 },
      { x: -84, y: -800, w: 268, h: 120 },
    ],
    blocks: [
      // === STORY 1 — GRAND PARLOR & STRIPED CAFÉ AWNING PORCH (y: 0..-124) ===
      { x: -366, y: -62, w: 28, h: 124, material: 'brick' },
      { x: -222, y: -62, w: 24, h: 124, material: 'wood' },
      { x: -76, y: -62, w: 30, h: 124, material: 'brick' },
      { x: 76, y: -62, w: 30, h: 124, material: 'brick' },
      { x: 222, y: -62, w: 24, h: 124, material: 'wood' },
      { x: 366, y: -62, w: 22, h: 124, material: 'glass' },
      { x: -294, y: -26, w: 36, h: 52, material: 'prop', propKind: 'steam_boiler' },
      { x: 0, y: -22, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      { x: 149, y: -24, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      // Story 1 floor + cheerful striped café awning (y: -124..-146)
      { x: -196, y: -135, w: 380, h: 22, material: 'wood' },
      { x: 202, y: -135, w: 392, h: 22, material: 'roof', style: 'awning' },

      // === STORY 2 — RETRO ARCADE LOFT & LIBRARY (y: -146..-264) ===
      { x: -352, y: -205, w: 26, h: 118, material: 'brick' },
      { x: -212, y: -205, w: 22, h: 118, material: 'wood' },
      { x: -72, y: -205, w: 26, h: 118, material: 'brick' },
      { x: 72, y: -205, w: 26, h: 118, material: 'brick' },
      { x: 212, y: -205, w: 22, h: 118, material: 'wood' },
      { x: 352, y: -205, w: 20, h: 118, material: 'glass' },
      { x: -282, y: -174, w: 38, h: 56, material: 'prop', propKind: 'arcade' },
      { x: 0, y: -174, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      { x: 282, y: -166, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      // Story 2 decks (y: -264..-286)
      { x: -190, y: -275, w: 368, h: 22, material: 'wood' },
      { x: 190, y: -275, w: 368, h: 22, material: 'wood' },

      // === STORY 3 — SUNLIT CONSERVATORY & LOUNGE (y: -286..-400) ===
      { x: -328, y: -343, w: 26, h: 114, material: 'brick' },
      { x: -192, y: -343, w: 22, h: 114, material: 'glass' },
      { x: -64, y: -343, w: 26, h: 114, material: 'wood' },
      { x: 64, y: -343, w: 26, h: 114, material: 'wood' },
      { x: 192, y: -343, w: 20, h: 114, material: 'glass' },
      { x: 328, y: -343, w: 20, h: 114, material: 'glass' },
      { x: -260, y: -310, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -128, y: -308, w: 40, h: 44, material: 'prop', propKind: 'tv' },
      { x: 0, y: -312, w: 24, h: 52, material: 'prop', propKind: 'lamp' },
      { x: 128, y: -313, w: 44, h: 54, material: 'prop', propKind: 'chandelier' },
      // Story 3 decks (y: -400..-422)
      { x: -176, y: -411, w: 340, h: 22, material: 'wood' },
      { x: 176, y: -411, w: 340, h: 22, material: 'wood' },

      // === STORY 4 — BBQ TERRACE, BALCONY & BILLIARD GALLERY (y: -422..-532) ===
      { x: -320, y: -448, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      { x: -288, y: -477, w: 24, h: 110, material: 'brick' },
      { x: -148, y: -477, w: 22, h: 110, material: 'wood' },
      { x: 0, y: -477, w: 26, h: 110, material: 'brick' },
      { x: 148, y: -477, w: 20, h: 110, material: 'glass' },
      { x: 288, y: -477, w: 20, h: 110, material: 'glass' },
      { x: -218, y: -450, w: 38, h: 56, material: 'prop', propKind: 'arcade' },
      { x: -74, y: -446, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: 74, y: -450, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' },
      // Story 4 wide terrace slab (y: -532..-554)
      { x: 0, y: -543, w: 620, h: 22, material: 'wood' },

      // === STORY 5 — SKY PENTHOUSE & GLASS GREENHOUSE CUPOLA (y: -554..-658) ===
      { x: -282, y: -580, w: 24, h: 52, material: 'prop', propKind: 'lamp' },
      { x: -252, y: -606, w: 24, h: 104, material: 'brick' },
      { x: -96, y: -606, w: 22, h: 104, material: 'wood' },
      { x: 64, y: -606, w: 22, h: 104, material: 'glass' },
      { x: -174, y: -574, w: 52, h: 40, material: 'prop', propKind: 'couch' },
      { x: -16, y: -580, w: 24, h: 52, material: 'prop', propKind: 'lamp' },
      { x: 106, y: -578, w: 34, h: 48, material: 'prop', propKind: 'tnt' },
      { x: -94, y: -669, w: 360, h: 22, material: 'wood' },
      // Rooftop glass greenhouse sunroom & peaked awning cupola on street side!
      { x: 148, y: -606, w: 18, h: 104, material: 'glass' },
      { x: 256, y: -606, w: 18, h: 104, material: 'glass' },
      { x: 202, y: -580, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      { x: 202, y: -669, w: 146, h: 22, material: 'roof', style: 'awning' },
      { x: 202, y: -692, w: 88, h: 24, material: 'roof', style: 'awning' },

      // === STORY 6 — ATTIC BELVEDERE, BELL CUPOLA & TWIN SMOKING CHIMNEYS (y: -680..-888) ===
      { x: -248, y: -706, w: 24, h: 52, material: 'brick' },
      { x: -216, y: -728, w: 24, h: 96, material: 'brick' },
      { x: 28, y: -728, w: 20, h: 96, material: 'glass' },
      { x: 58, y: -705, w: 38, h: 50, material: 'prop', propKind: 'firework_stash' },
      { x: -94, y: -788, w: 288, h: 24, material: 'roof' },
      { x: -94, y: -812, w: 192, h: 24, material: 'roof' },
      { x: -146, y: -852, w: 30, h: 56, material: 'brick', propKind: 'chimney' },
      { x: -94, y: -852, w: 38, h: 56, material: 'prop', propKind: 'bell' },
      { x: -42, y: -852, w: 30, h: 56, material: 'brick', propKind: 'chimney' },
    ],
    ornaments: [
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: -135, supportHalfW: 80, supportHalfH: 14, width: 148, height: 120, accent: '#b45309', secondaryAccent: '#fef3c7' },
      { kind: 'balcony_railing', x: -322, y: -422, supportX: -322, supportY: -411, supportHalfW: 36, supportHalfH: 12, width: 64, height: 22, accent: '#334155' },
      { kind: 'balcony_railing', x: 102, y: -554, supportX: 102, supportY: -543, supportHalfW: 36, supportHalfH: 12, width: 72, height: 22, accent: '#334155' },
      { kind: 'mansard_dormer', x: -94, y: -824, supportX: -94, supportY: -812, supportHalfW: 72, supportHalfH: 14, width: 184, height: 66, accent: '#991b1b', secondaryAccent: '#fde047' },
    ],
    neighborSpots: [
      { x: 294, y: -24 },
      { x: 260, y: -310 },
      { x: 142, y: -170 },
      { x: -142, y: -170 },
      { x: 218, y: -446 },
      { x: -94, y: -704 },
    ],
  },
  sky_platforms: {
    id: 'sky_platforms',
    name: 'Sky Islands',
    tagline: 'OG floating platforms in the sky — blast foes off cloud islands & watch them plummet!',
    stories: '6 Sky Islands',
    foundationWidth: 0,
    footprintWidth: 760,
    footprintHeight: 1290,
    isSkyMap: true,
    wallpaperTint: 'rgba(240, 249, 255, 0.56)',
    wallpaperPattern: 'starry',
    wallpaperRects: [
      { x: 230, y: -338, w: 196, h: 138 },
      { x: -245, y: -448, w: 202, h: 138 },
      { x: 0, y: -666, w: 216, h: 136 },
      { x: 0, y: -788, w: 164, h: 122 },
      { x: -242, y: -1034, w: 192, h: 134 },
      { x: 42, y: -1232, w: 176, h: 132 },
    ],
    blocks: [
      // === ISLAND 1 (Low Front Street-Facing Platform, top = -200) ===
      { x: 230, y: -182, w: 256, h: 36, material: 'brick', style: 'sky_island', isStatic: true },
      { x: 132, y: -258, w: 24, h: 116, material: 'brick', style: 'half_timber' },
      { x: 328, y: -258, w: 20, h: 116, material: 'glass' },
      { x: 230, y: -327, w: 236, h: 22, material: 'roof', style: 'canopy' },
      { x: 184, y: -224, w: 34, h: 48, material: 'prop', propKind: 'tnt' },

      // === ISLAND 2 (Low Rear Stone Bunker Island, top = -310) ===
      { x: -245, y: -292, w: 268, h: 36, material: 'brick', style: 'sky_island', isStatic: true },
      { x: -346, y: -368, w: 26, h: 116, material: 'brick', style: 'stone_arch' },
      { x: -144, y: -368, w: 26, h: 116, material: 'brick', style: 'stone_arch' },
      { x: -245, y: -437, w: 244, h: 22, material: 'roof', style: 'stone_arch' },
      { x: -330, y: -470, w: 34, h: 44, material: 'brick', style: 'stone_arch' },
      { x: -160, y: -470, w: 34, h: 44, material: 'brick', style: 'stone_arch' },
      { x: -292, y: -334, w: 34, h: 48, material: 'prop', propKind: 'tnt' },

      // === ISLAND 3 (Mid Center 2-Story Floating Watch-House, top = -530) ===
      { x: 0, y: -512, w: 280, h: 36, material: 'brick', style: 'sky_island', isStatic: true },
      { x: -108, y: -587, w: 24, h: 114, material: 'wood', style: 'half_timber' },
      { x: 108, y: -587, w: 20, h: 114, material: 'glass' },
      { x: -52, y: -558, w: 36, h: 56, material: 'prop', propKind: 'arcade' },
      { x: 0, y: -655, w: 258, h: 22, material: 'wood', style: 'half_timber' },
      { x: -82, y: -716, w: 22, h: 100, material: 'wood', style: 'half_timber' },
      { x: 82, y: -716, w: 22, h: 100, material: 'wood', style: 'half_timber' },
      { x: 0, y: -692, w: 28, h: 52, material: 'prop', propKind: 'lantern' },
      { x: 0, y: -777, w: 208, h: 22, material: 'roof', style: 'half_timber' },

      // === ISLAND 4 (Mid-High Open-Air Sky Sniper Platform! top = -719) ===
      { x: 256, y: -702, w: 210, h: 34, material: 'brick', style: 'sky_island', isStatic: true },
      { x: 174, y: -771, w: 22, h: 104, material: 'wood' },
      { x: 332, y: -769, w: 20, h: 100, material: 'glass' },
      { x: 218, y: -743, w: 34, h: 48, material: 'prop', propKind: 'tnt' },

      // === ISLAND 5 (High Rear Cloud Bastion, top = -900) ===
      { x: -242, y: -882, w: 256, h: 36, material: 'brick', style: 'sky_island', isStatic: true },
      { x: -338, y: -956, w: 24, h: 112, material: 'brick', style: 'stone_arch' },
      { x: -146, y: -956, w: 20, h: 112, material: 'glass' },
      { x: -242, y: -1023, w: 236, h: 22, material: 'roof', style: 'stone_arch' },
      { x: -288, y: -926, w: 42, h: 52, material: 'prop', propKind: 'telescope' },

      // === ISLAND 6 (Stratosphere Summit Cloud Peak, top = -1100) ===
      { x: 42, y: -1082, w: 232, h: 36, material: 'brick', style: 'sky_island', isStatic: true },
      { x: -46, y: -1152, w: 22, h: 104, material: 'wood', style: 'bark' },
      { x: 130, y: -1152, w: 20, h: 104, material: 'glass' },
      { x: -2, y: -1126, w: 28, h: 52, material: 'prop', propKind: 'plant' },
      { x: 42, y: -1218, w: 224, h: 28, material: 'roof', style: 'canopy' },
      { x: 42, y: -1246, w: 142, h: 28, material: 'roof', style: 'canopy' },
    ],
    neighborSpots: [
      { x: 266, y: -224 },
      { x: 278, y: -743 },
      { x: 44, y: -554 },
      { x: -206, y: -334 },
      { x: -206, y: -924 },
      { x: 76, y: -1124 },
    ],
  },
  sky_tower: (() => {
    // Mathematically flush 11-story Art-Deco Steel & Glass Megatower reaching 1,310px into the clouds!
    const wallHeights = [108, 102, 98, 94, 90, 88, 86, 84, 82, 78, 76];
    const halfWidths = [260, 252, 244, 232, 216, 198, 168, 152, 136, 104, 86];
    const slabH = 20;
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    let cursorY = 0;
    const floorYs: number[] = [];

    for (let t = 0; t < wallHeights.length; t++) {
      const h = wallHeights[t];
      const hw = halfWidths[t];
      const floorY = cursorY;
      const ceilY = floorY - h - slabH;
      const wallCy = floorY - h * 0.5;
      const slabCy = floorY - h - slabH * 0.5;
      floorYs.push(floorY);

      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      const cols =
        t <= 5
          ? [-hw, -Math.round(hw / 3), Math.round(hw / 3), hw]
          : t <= 8
            ? [-hw, 0, hw]
            : [-hw, hw];

      for (let ci = 0; ci < cols.length; ci++) {
        const cx = cols[ci];
        const isRightOuter = ci === cols.length - 1;
        const isLeftOuter = ci === 0;
        const useGlass = isRightOuter && t >= 6;
        blocks.push({
          x: cx,
          y: wallCy,
          w: useGlass ? 20 : isLeftOuter || isRightOuter ? (t <= 4 ? 26 : 24) : 22,
          h,
          material: useGlass ? 'glass' : t <= 5 || isLeftOuter || isRightOuter ? 'brick' : 'wood',
          style: useGlass ? 'standard' : 'steel',
        });
      }

      // Interior props & TNT on select floors
      if (t === 1) blocks.push({ x: 0, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (t === 3) blocks.push({ x: 0, y: floorY - 28, w: 36, h: 56, material: 'prop', propKind: 'arcade' });
      if (t === 5) blocks.push({ x: 0, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (t === 7) blocks.push({ x: -76, y: floorY - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
      if (t === 8) blocks.push({ x: 68, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });

      blocks.push({
        x: 0,
        y: slabCy,
        w: hw * 2 + 40,
        h: slabH,
        material: t === wallHeights.length - 1 ? 'roof' : 'wood',
        style: 'steel',
      });
      cursorY = ceilY;
    }

    // Art-Deco stepped steel rooftop crown (top = cursorY - 24 = -1230)
    blocks.push({ x: 0, y: cursorY - 12, w: 148, h: 24, material: 'roof', style: 'steel' });

    return {
      id: 'sky_tower' as const,
      name: '11-Story Megatower',
      tagline: 'Colossal 11-story steel & glass cloud-piercing skyscraper with summit broadcast spire',
      stories: '11 Stories',
      foundationWidth: 560,
      footprintWidth: 590,
      footprintHeight: Math.round(-cursorY + 135),
      wallpaperTint: 'rgba(224, 242, 254, 0.45)',
      wallpaperPattern: 'grid_tile' as const,
      wallpaperRects,
      blocks,
      neighborSpots: [
        { x: 174, y: floorYs[0] - 24 },
        { x: 144, y: floorYs[4] - 24 },
        { x: 162, y: floorYs[2] - 24 },
        { x: -162, y: floorYs[2] - 24 },
        { x: 84, y: floorYs[6] - 24 },
        { x: 0, y: floorYs[10] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),
  titan_skyscraper: (() => {
    // Colossal 15-Story Cloud-Piercing Titan Skyscraper reaching ~1,740px into the stratosphere!
    const wallHeights = [104, 100, 96, 94, 92, 90, 88, 86, 84, 82, 80, 78, 76, 74, 72];
    const halfWidths = [310, 304, 298, 286, 274, 252, 240, 228, 214, 182, 168, 152, 122, 106, 90];
    const slabH = 20;
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    let cursorY = 0;
    const floorYs: number[] = [];

    for (let t = 0; t < wallHeights.length; t++) {
      const h = wallHeights[t];
      const hw = halfWidths[t];
      const floorY = cursorY;
      const ceilY = floorY - h - slabH;
      const wallCy = floorY - h * 0.5;
      const slabCy = floorY - h - slabH * 0.5;
      floorYs.push(floorY);

      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      const cols =
        t <= 4
          ? [-hw, -Math.round(hw * 0.5), 0, Math.round(hw * 0.5), hw]
          : t <= 8
            ? [-hw, -Math.round(hw / 3), Math.round(hw / 3), hw]
            : t <= 11
              ? [-hw, 0, hw]
              : [-hw, hw];

      for (let ci = 0; ci < cols.length; ci++) {
        const cx = cols[ci];
        const isOuter = ci === 0 || ci === cols.length - 1;
        const isRightOuter = ci === cols.length - 1;
        const useGlass = isRightOuter && t >= 9;
        blocks.push({
          x: cx,
          y: wallCy,
          w: useGlass ? 20 : isOuter ? (t <= 6 ? 26 : 24) : 22,
          h,
          material: useGlass ? 'glass' : t <= 7 || isOuter ? 'brick' : 'wood',
          style: useGlass ? 'standard' : t % 3 === 0 ? 'brick_deco' : 'steel',
        });
      }

      // Interior props & TNT vaults across the 15 stories
      if (t === 1) blocks.push({ x: -74, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (t === 3) blocks.push({ x: 70, y: floorY - 28, w: 36, h: 56, material: 'prop', propKind: 'firework_stash' });
      if (t === 5) blocks.push({ x: 0, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (t === 7) blocks.push({ x: 0, y: floorY - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
      if (t === 9) blocks.push({ x: -90, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (t === 11) blocks.push({ x: -76, y: floorY - 26, w: 28, h: 52, material: 'prop', propKind: 'crystal' });
      if (t === 13) blocks.push({ x: -46, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });

      // Split wide lower decks (t <= 4) over central column x=0 for crisp structural joints
      if (t <= 4) {
        const segW = hw + 22;
        blocks.push({
          x: -segW * 0.5 - 1,
          y: slabCy,
          w: segW - 2,
          h: slabH,
          material: 'wood',
          style: 'steel',
        });
        blocks.push({
          x: segW * 0.5 + 1,
          y: slabCy,
          w: segW - 2,
          h: slabH,
          material: 'wood',
          style: 'steel',
        });
      } else {
        blocks.push({
          x: 0,
          y: slabCy,
          w: hw * 2 + 40,
          h: slabH,
          material: t === wallHeights.length - 1 ? 'roof' : 'wood',
          style: 'steel',
        });
      }
      cursorY = ceilY;
    }

    // Art-Deco stepped steel rooftop crown (top = cursorY - 24 = -1620)
    blocks.push({ x: 0, y: cursorY - 12, w: 152, h: 24, material: 'roof', style: 'art_deco_gold' });
    const titanOrnaments: ProceduralOrnament[] = [
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: floorYs[1] + 10, supportHalfW: 110, supportHalfH: 14, width: 220, height: 102, accent: '#ca8a04', secondaryAccent: '#fef08a' },
      { kind: 'deco_fin', x: -272, y: floorYs[5], supportX: -272, supportY: floorYs[5] + 10, supportHalfW: 38, supportHalfH: 12, width: 42, height: 74, accent: '#eab308', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: 272, y: floorYs[5], supportX: 272, supportY: floorYs[5] + 10, supportHalfW: 38, supportHalfH: 12, width: 42, height: 74, accent: '#eab308', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: -214, y: floorYs[9], supportX: -214, supportY: floorYs[9] + 10, supportHalfW: 34, supportHalfH: 12, width: 38, height: 68, accent: '#eab308', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: 214, y: floorYs[9], supportX: 214, supportY: floorYs[9] + 10, supportHalfW: 34, supportHalfH: 12, width: 38, height: 68, accent: '#eab308', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: -152, y: floorYs[12], supportX: -152, supportY: floorYs[12] + 10, supportHalfW: 30, supportHalfH: 12, width: 34, height: 62, accent: '#eab308', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: 152, y: floorYs[12], supportX: 152, supportY: floorYs[12] + 10, supportHalfW: 30, supportHalfH: 12, width: 34, height: 62, accent: '#eab308', secondaryAccent: '#1e293b' },
    ];

    return {
      id: 'titan_skyscraper' as const,
      name: '15-Story Titan Spire',
      tagline: 'Colossal 15-story stratosphere skyscraper towering 1,740px into the high clouds',
      stories: '15 Stories',
      foundationWidth: 672,
      footprintWidth: 700,
      footprintHeight: Math.round(-cursorY + 150),
      wallpaperTint: 'rgba(224, 242, 254, 0.45)',
      wallpaperPattern: 'grid_tile' as const,
      wallpaperRects,
      blocks,
      ornaments: titanOrnaments,
      neighborSpots: [
        { x: 230, y: floorYs[0] - 24 },
        { x: 184, y: floorYs[5] - 24 },
        { x: 224, y: floorYs[2] - 24 },
        { x: -224, y: floorYs[2] - 24 },
        { x: 92, y: floorYs[9] - 24 },
        { x: 0, y: floorYs[14] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),
  grand_palace: (() => {
    // MASSIVE 880px-Wide, 9-Story Colossal Grand Estate with twin 5-story flanking towers & soaring 9-story central keep!
    const slabH = 22;
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const baseHeights = [118, 110, 104]; // Floors 1-3 span full 840px width (-420..+420)
    const floorYs: number[] = [];
    let cursorY = 0;

    // Floors 1-3: Colossal 6-bay 840px-wide Grand Palace Hall (-420..+420)
    for (let t = 0; t < baseHeights.length; t++) {
      const h = baseHeights[t];
      const floorY = cursorY;
      const ceilY = floorY - h - slabH;
      const wallCy = floorY - h * 0.5;
      const slabCy = floorY - h - slabH * 0.5;
      floorYs.push(floorY);

      const hw = t === 0 ? 420 : t === 1 ? 412 : 404;
      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      const cols = [-hw, -Math.round(hw * 0.66), -Math.round(hw * 0.33), 0, Math.round(hw * 0.33), Math.round(hw * 0.66), hw];
      for (let ci = 0; ci < cols.length; ci++) {
        const cx = cols[ci];
        const isOuter = ci === 0 || ci === cols.length - 1;
        const isRightOuter = ci === cols.length - 1;
        const useGlass = isRightOuter && t === 2;
        blocks.push({
          x: cx,
          y: wallCy,
          w: useGlass ? 20 : isOuter ? 26 : 22,
          h,
          material: useGlass ? 'glass' : t <= 1 || isOuter ? 'brick' : 'wood',
          style: useGlass ? 'stained_glass' : 'stone_arch',
        });
      }

      // Three-segment continuous floor deck split cleanly over inner columns (-c1, +c1)
      const c1 = Math.round(hw * 0.33);
      blocks.push({
        x: 0,
        y: slabCy,
        w: c1 * 2 - 4,
        h: slabH,
        material: 'wood',
        style: 'stone_arch',
      });
      const outerEdge = hw + 20;
      const innerSeam = c1 + 2;
      const sideW = outerEdge - innerSeam;
      const sideCx = (outerEdge + innerSeam) * 0.5;
      blocks.push({ x: -sideCx, y: slabCy, w: sideW, h: slabH, material: 'wood', style: 'stone_arch' });
      blocks.push({ x: sideCx, y: slabCy, w: sideW, h: slabH, material: 'wood', style: 'stone_arch' });

      if (t === 0) {
        blocks.push({ x: -206, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: 70, y: floorY - 28, w: 36, h: 56, material: 'prop', propKind: 'bookshelf' });
      } else if (t === 1) {
        blocks.push({ x: 204, y: floorY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: -68, y: floorY - 24, w: 56, h: 48, material: 'prop', propKind: 'couch' });
      } else {
        blocks.push({ x: -68, y: floorY - 26, w: 28, h: 52, material: 'prop', propKind: 'lantern' });
      }
      cursorY = ceilY;
    }

    // Floors 4-5: Twin flanking royal wings (-392..-200 and +200..+392)
    const wingHeights = [98, 92];
    const wingFloor4Y = cursorY;
    for (const side of [-1, 1] as const) {
      let wy = wingFloor4Y;
      for (let wt = 0; wt < wingHeights.length; wt++) {
        const h = wingHeights[wt];
        const ceilY = wy - h - slabH;
        const innerX = side * 212;
        const outerX = side * (wt === 0 ? 396 : 380);
        const cx = Math.round((innerX + outerX) * 0.5);
        const spanW = Math.abs(outerX - innerX);
        wallpaperRects.push({ x: cx, y: ceilY, w: spanW, h: h + slabH });
        blocks.push({
          x: innerX,
          y: wy - h * 0.5,
          w: 24,
          h,
          material: 'brick',
          style: 'stone_arch',
        });
        const useGlass = side === 1 && wt === 1;
        blocks.push({
          x: outerX,
          y: wy - h * 0.5,
          w: useGlass ? 20 : 24,
          h,
          material: useGlass ? 'glass' : 'brick',
          style: useGlass ? 'stained_glass' : 'stone_arch',
        });
        blocks.push({
          x: cx,
          y: wy - h - slabH * 0.5,
          w: spanW + 34,
          h: slabH,
          material: wt === 1 ? 'roof' : 'wood',
          style: 'stone_arch',
        });
        if (wt === 0) {
          blocks.push({ x: cx, y: wy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        }
        wy = ceilY;
      }
      // Twin wing rooftop merlons (top of wing = wy)
      const cx = side * 296;
      blocks.push({ x: cx - 64, y: wy - 18, w: 32, h: 36, material: 'brick', style: 'stone_arch' });
      blocks.push({ x: cx + 64, y: wy - 18, w: 32, h: 36, material: 'brick', style: 'stone_arch' });
    }

    // Floors 4-9: Soaring 6-tier Central Grand Palace Keep (-166..+166 rising to 9 full stories!)
    const keepHeights = [100, 96, 94, 90, 86, 82];
    const keepHalfWidths = [166, 158, 148, 134, 118, 96];
    let ky = cursorY;
    for (let kt = 0; kt < keepHeights.length; kt++) {
      const h = keepHeights[kt];
      const hw = keepHalfWidths[kt];
      const ceilY = ky - h - slabH;
      floorYs.push(ky);
      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      const cols = kt <= 3 ? [-hw, 0, hw] : [-hw, hw];
      for (let ci = 0; ci < cols.length; ci++) {
        const cx = cols[ci];
        const isRightOuter = ci === cols.length - 1;
        const useGlass = isRightOuter && kt >= 4;
        blocks.push({
          x: cx,
          y: ky - h * 0.5,
          w: useGlass ? 20 : 24,
          h,
          material: useGlass ? 'glass' : kt <= 3 ? 'brick' : 'wood',
          style: useGlass ? 'stained_glass' : 'stone_arch',
        });
      }
      blocks.push({
        x: 0,
        y: ky - h - slabH * 0.5,
        w: hw * 2 + 40,
        h: slabH,
        material: kt === keepHeights.length - 1 ? 'roof' : 'wood',
        style: 'stone_arch',
      });
      if (kt === 1) blocks.push({ x: -78, y: ky - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (kt === 3) blocks.push({ x: -64, y: ky - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
      ky = ceilY;
    }

    const palaceOrnaments: ProceduralOrnament[] = [
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: floorYs[1] + 11, supportHalfW: 110, supportHalfH: 14, width: 256, height: 118, accent: '#eab308', secondaryAccent: '#fef08a' },
      { kind: 'flying_buttress', x: -188, y: wingFloor4Y, supportX: -166, supportY: wingFloor4Y - 50, supportHalfW: 24, supportHalfH: 36, width: -62, height: 108, accent: '#78716c', secondaryAccent: '#fef08a' },
      { kind: 'flying_buttress', x: 188, y: wingFloor4Y, supportX: 166, supportY: wingFloor4Y - 50, supportHalfW: 24, supportHalfH: 36, width: 62, height: 108, accent: '#78716c', secondaryAccent: '#fef08a' },
      { kind: 'rose_window', x: 0, y: floorYs[7] - 46, supportX: 0, supportY: floorYs[8] + 11, supportHalfW: 84, supportHalfH: 14, radius: 34, accent: '#eab308', secondaryAccent: '#dc2626' },
      { kind: 'balcony_railing', x: -296, y: wingFloor4Y - 234, supportX: -296, supportY: wingFloor4Y - 223, supportHalfW: 64, supportHalfH: 14, width: 108, height: 22, accent: '#eab308' },
      { kind: 'balcony_railing', x: 296, y: wingFloor4Y - 234, supportX: 296, supportY: wingFloor4Y - 223, supportHalfW: 64, supportHalfH: 14, width: 108, height: 22, accent: '#eab308' },
    ];

    return {
      id: 'grand_palace' as const,
      name: 'Grand 9-Story Estate',
      tagline: 'Colossal 880px-wide 9-story grand palace with twin wings, royal keep & golden cupola',
      stories: '9 Stories (XL)',
      foundationWidth: 888,
      footprintWidth: 910,
      footprintHeight: Math.round(-ky + 128),
      wallpaperTint: 'rgba(254, 243, 199, 0.44)',
      wallpaperPattern: 'chevron' as const,
      wallpaperRects,
      blocks,
      ornaments: palaceOrnaments,
      neighborSpots: [
        { x: 346, y: floorYs[0] - 24 },
        { x: 290, y: wingFloor4Y - 98 - slabH - 24 },
        { x: 336, y: floorYs[2] - 24 },
        { x: -336, y: floorYs[0] - 24 },
        { x: 76, y: floorYs[4] - 24 },
        { x: 0, y: floorYs[8] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  /**
   * 11. COLOSSAL FORTRESS — Massive 1,380px-wide × 12-story sprawling imperial castle
   * with outer flanking bastions, inner mid-towers, courtyard vaults & soaring 12-story central keep!
   */
  colossal_citadel: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const slabH = 22;
    const baseHeights = [110, 104, 100];
    let curY = 0;
    const floorYs: number[] = [];

    // Floors 1-3: Colossal 1,350px-wide compound (Left Wing + Grand Central Hall + Right Wing)
    for (let t = 0; t < baseHeights.length; t++) {
      const h = baseHeights[t];
      const ceilY = curY - h - slabH;
      floorYs.push(curY);
      wallpaperRects.push({ x: -498, y: ceilY, w: 320, h: h + slabH });
      wallpaperRects.push({ x: 0, y: ceilY, w: 592, h: h + slabH });
      wallpaperRects.push({ x: 498, y: ceilY, w: 320, h: h + slabH });

      const leftCols = [-656, -496, -340];
      const midCols = [-296, -152, 0, 152, 296];
      const rightCols = [340, 496, 656];
      for (const cx of [...leftCols, ...midCols, ...rightCols]) {
        const isFront = cx === 656 && t >= 1;
        blocks.push({
          x: cx,
          y: curY - h * 0.5,
          w: isFront ? 20 : 24,
          h,
          material: isFront ? 'glass' : t === 0 || Math.abs(cx) >= 340 ? 'brick' : 'wood',
          style: isFront ? 'stained_glass' : 'stone_arch',
        });
      }
      // 3 crisp non-overlapping floor decks (10px courtyard seam between ±324 and ±314)
      blocks.push({ x: -498, y: curY - h - slabH * 0.5, w: 348, h: slabH, material: 'wood', style: 'stone_arch' });
      blocks.push({ x: 0, y: curY - h - slabH * 0.5, w: 628, h: slabH, material: 'wood', style: 'stone_arch' });
      blocks.push({ x: 498, y: curY - h - slabH * 0.5, w: 348, h: slabH, material: 'wood', style: 'stone_arch' });

      if (t === 0) {
        blocks.push({ x: -418, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: 418, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: -76, y: curY - 29, w: 40, h: 58, material: 'prop', propKind: 'bookshelf' });
      } else if (t === 1) {
        blocks.push({ x: -576, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: 76, y: curY - 22, w: 58, h: 44, material: 'prop', propKind: 'couch' });
        blocks.push({ x: 576, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      } else {
        blocks.push({ x: -224, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        blocks.push({ x: 224, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      }
      curY = ceilY;
    }

    // Floors 4-5: Twin Outer Corner Bastions at ±568 (-664..-472 & +472..+664)
    let outerTopY = curY;
    for (const side of [-1, 1] as const) {
      let oy = curY;
      for (let st = 0; st < 2; st++) {
        const h = st === 0 ? 96 : 90;
        const ceilY = oy - h - slabH;
        wallpaperRects.push({ x: side * 568, y: ceilY, w: 160, h: h + slabH });
        blocks.push({ x: side * 648, y: oy - h * 0.5, w: 24, h, material: 'brick', style: 'stone_arch' });
        blocks.push({ x: side * 488, y: oy - h * 0.5, w: 24, h, material: 'brick', style: 'stone_arch' });
        blocks.push({
          x: side * 568,
          y: oy - h - slabH * 0.5,
          w: 192,
          h: slabH,
          material: st === 1 ? 'roof' : 'wood',
          style: 'stone_arch',
        });
        if (st === 0) {
          blocks.push({ x: side * 568, y: oy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        }
        oy = ceilY;
      }
      // Corner merlons framing a flat center perch at side * 568
      blocks.push({ x: side * 644, y: oy - 14, w: 30, h: 28, material: 'brick', style: 'stone_arch' });
      blocks.push({ x: side * 492, y: oy - 14, w: 30, h: 28, material: 'brick', style: 'stone_arch' });
      outerTopY = oy;
    }

    // Floors 4-7: Twin Inner Guard Towers on center deck outer bays (±246: cols ±296 & ±196)
    let innerTopY = curY;
    for (const side of [-1, 1] as const) {
      let iy = curY;
      for (let st = 0; st < 4; st++) {
        const h = st < 2 ? 94 : 88;
        const ceilY = iy - h - slabH;
        wallpaperRects.push({ x: side * 246, y: ceilY, w: 100, h: h + slabH });
        blocks.push({ x: side * 296, y: iy - h * 0.5, w: 22, h, material: st < 2 ? 'brick' : 'wood', style: 'stone_arch' });
        blocks.push({ x: side * 196, y: iy - h * 0.5, w: 22, h, material: st < 2 ? 'brick' : 'wood', style: 'stone_arch' });
        blocks.push({
          x: side * 246,
          y: iy - h - slabH * 0.5,
          w: 130,
          h: slabH,
          material: st === 3 ? 'roof' : 'wood',
          style: 'stone_arch',
        });
        if (st === 1) {
          blocks.push({ x: side * 246, y: iy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
        }
        iy = ceilY;
      }
      innerTopY = iy;
    }

    // Floors 4-12: Soaring 9-tier Central Imperial Keep (-152..+152 -> 12 total stories!)
    const keepHeights = [96, 94, 92, 90, 88, 86, 84, 82, 80];
    const keepHalfW = [148, 144, 140, 134, 126, 118, 108, 96, 84];
    let ky = curY;
    for (let kt = 0; kt < keepHeights.length; kt++) {
      const h = keepHeights[kt];
      const hw = keepHalfW[kt];
      const ceilY = ky - h - slabH;
      floorYs.push(ky);
      wallpaperRects.push({ x: 0, y: ceilY, w: hw * 2, h: h + slabH });
      const cols = kt <= 4 ? [-hw, 0, hw] : [-hw, hw];
      for (let ci = 0; ci < cols.length; ci++) {
        const cx = cols[ci];
        const useGlass = ci === cols.length - 1 && kt >= 5;
        blocks.push({
          x: cx,
          y: ky - h * 0.5,
          w: useGlass ? 20 : 24,
          h,
          material: useGlass ? 'glass' : kt <= 4 ? 'brick' : 'wood',
          style: useGlass ? 'stained_glass' : 'stone_arch',
        });
      }
      blocks.push({
        x: 0,
        y: ky - h - slabH * 0.5,
        w: hw * 2 + 34,
        h: slabH,
        material: kt === keepHeights.length - 1 ? 'roof' : 'wood',
        style: 'stone_arch',
      });
      if (kt === 2) blocks.push({ x: -64, y: ky - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (kt === 5) blocks.push({ x: -46, y: ky - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
      ky = ceilY;
    }

    const colossalOrnaments: ProceduralOrnament[] = [
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: floorYs[1] + 11, supportHalfW: 120, supportHalfH: 14, width: 280, height: 110, accent: '#64748b', secondaryAccent: '#facc15' },
      { kind: 'flying_buttress', x: -396, y: curY, supportX: -488, supportY: curY - 48, supportHalfW: 36, supportHalfH: 36, width: -120, height: 104, accent: '#78716c', secondaryAccent: '#e2e8f0' },
      { kind: 'flying_buttress', x: 396, y: curY, supportX: 488, supportY: curY - 48, supportHalfW: 36, supportHalfH: 36, width: 120, height: 104, accent: '#78716c', secondaryAccent: '#e2e8f0' },
      { kind: 'rose_window', x: 0, y: floorYs[9] - 44, supportX: 0, supportY: floorYs[10] + 11, supportHalfW: 84, supportHalfH: 14, radius: 36, accent: '#f59e0b', secondaryAccent: '#38bdf8' },
      { kind: 'balcony_railing', x: -568, y: outerTopY, supportX: -568, supportY: outerTopY + 11, supportHalfW: 54, supportHalfH: 14, width: 112, height: 22, accent: '#94a3b8' },
      { kind: 'balcony_railing', x: 568, y: outerTopY, supportX: 568, supportY: outerTopY + 11, supportHalfW: 54, supportHalfH: 14, width: 112, height: 22, accent: '#94a3b8' },
    ];

    return {
      id: 'colossal_citadel' as const,
      name: 'Colossal Fortress',
      tagline: 'Massive 1,380px-wide 12-story imperial citadel with outer bastions, guard towers & soaring keep',
      stories: '12 Stories (XXL)',
      foundationWidth: 1348,
      footprintWidth: 1380,
      footprintHeight: Math.round(-ky + 148),
      wallpaperTint: 'rgba(241, 245, 249, 0.44)',
      wallpaperPattern: 'brick_interior' as const,
      wallpaperRects,
      blocks,
      ornaments: colossalOrnaments,
      neighborSpots: [
        { x: 576, y: floorYs[0] - 24 },
        { x: 568, y: outerTopY + 90 + slabH - 24 },
        { x: 246, y: innerTopY + 88 + slabH - 24 },
        { x: -576, y: floorYs[0] - 24 },
        { x: 68, y: floorYs[5] - 24 },
        { x: 0, y: floorYs[11] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  /**
   * 12. WATERFALL CLIFFS — Sprawling 1,320px-wide natural mountain cliffside village built
   * across 3 stepped static mossy bedrock terraces with cascading waterfalls & summit watchtower!
   */
  cliffside_village: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const slabH = 22;

    // Natural Bedrock Cliff Terrace 1 (Middle elevation, topY = -170, x = -110..+250)
    blocks.push({
      x: 70,
      y: -85,
      w: 360,
      h: 170,
      material: 'brick',
      style: 'moss_cliff',
      isStatic: true,
    });
    // Natural Bedrock Cliff Terrace 2 (High Rear Mountain Bluff, topY = -360, x = -620..-126)
    blocks.push({
      x: -373,
      y: -180,
      w: 494,
      h: 360,
      material: 'brick',
      style: 'cliff_rock',
      isStatic: true,
    });
    // Grassy mossy crest cap integrated seamlessly at top of Bluff 2 (wait: top slab is drawn on cliff_rock/moss_cliff, zero overlap!)

    // A) Ground-Level Front Boathouse (2 stories, x = +290..+618, ground y = 0)
    let gy = 0;
    const boatFloors: number[] = [];
    for (let st = 0; st < 2; st++) {
      const h = st === 0 ? 108 : 96;
      const ceilY = gy - h - slabH;
      boatFloors.push(gy);
      wallpaperRects.push({ x: 454, y: ceilY, w: 300, h: h + slabH });
      for (const cx of [304, 454, 604]) {
        const isFront = cx === 604;
        blocks.push({
          x: cx,
          y: gy - h * 0.5,
          w: isFront ? 20 : 24,
          h,
          material: isFront ? 'glass' : 'wood',
          style: isFront ? 'standard' : 'alpine_log',
        });
      }
      blocks.push({
        x: 454,
        y: gy - h - slabH * 0.5,
        w: 334,
        h: slabH,
        material: st === 1 ? 'roof' : 'wood',
        style: 'alpine_log',
      });
      if (st === 0) blocks.push({ x: 378, y: gy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      gy = ceilY;
    }

    // B) Mid-Cliff Terrace Lodge (3 stories atop Moss Cliff 1 at y = -170, x = -74..+214)
    let my = -170;
    const midFloors: number[] = [];
    for (let st = 0; st < 3; st++) {
      const h = st === 0 ? 106 : 96;
      const ceilY = my - h - slabH;
      midFloors.push(my);
      wallpaperRects.push({ x: 70, y: ceilY, w: 280, h: h + slabH });
      for (const cx of [-70, 70, 210]) {
        const isFront = cx === 210 && st >= 1;
        blocks.push({
          x: cx,
          y: my - h * 0.5,
          w: isFront ? 20 : 24,
          h,
          material: isFront ? 'glass' : st === 0 ? 'brick' : 'wood',
          style: isFront ? 'standard' : 'half_timber',
        });
      }
      blocks.push({
        x: 70,
        y: my - h - slabH * 0.5,
        w: 316,
        h: slabH,
        material: st === 2 ? 'roof' : 'wood',
        style: 'half_timber',
      });
      if (st === 0) blocks.push({ x: 0, y: my - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (st === 1) blocks.push({ x: 140, y: my - 26, w: 38, h: 52, material: 'prop', propKind: 'lantern' });
      my = ceilY;
    }

    // C) High Summit Cliff Manor & 6-Story Watchtower atop Cliff Bluff 2 at y = -360 (x = -584..-160)
    let hy = -360;
    const highFloors: number[] = [];
    for (let st = 0; st < 3; st++) {
      const h = st === 0 ? 106 : 98;
      const ceilY = hy - h - slabH;
      highFloors.push(hy);
      wallpaperRects.push({ x: -372, y: ceilY, w: 400, h: h + slabH });
      for (const cx of [-572, -438, -306, -172]) {
        const isFront = cx === -172 && st >= 1;
        blocks.push({
          x: cx,
          y: hy - h * 0.5,
          w: isFront ? 20 : 24,
          h,
          material: isFront ? 'glass' : st === 0 ? 'brick' : 'wood',
          style: isFront ? 'stained_glass' : 'alpine_log',
        });
      }
      blocks.push({
        x: -372,
        y: hy - h - slabH * 0.5,
        w: 438,
        h: slabH,
        material: st === 2 ? 'roof' : 'wood',
        style: 'alpine_log',
      });
      if (st === 0) blocks.push({ x: -504, y: hy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      if (st === 1) blocks.push({ x: -238, y: hy - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      hy = ceilY;
    }
    // Summit Stone Spire (4 more floors atop the high manor -> reaches y = -1,196!)
    const spireHalfW = [128, 114, 98, 82];
    for (let kt = 0; kt < spireHalfW.length; kt++) {
      const h = 88 - kt * 2;
      const hw = spireHalfW[kt];
      const ceilY = hy - h - slabH;
      highFloors.push(hy);
      wallpaperRects.push({ x: -372, y: ceilY, w: hw * 2, h: h + slabH });
      blocks.push({ x: -372 - hw, y: hy - h * 0.5, w: 24, h, material: 'brick', style: 'stone_arch' });
      blocks.push({ x: -372 + hw, y: hy - h * 0.5, w: kt >= 2 ? 20 : 24, h, material: kt >= 2 ? 'glass' : 'brick', style: kt >= 2 ? 'stained_glass' : 'stone_arch' });
      blocks.push({
        x: -372,
        y: hy - h - slabH * 0.5,
        w: hw * 2 + 34,
        h: slabH,
        material: kt === spireHalfW.length - 1 ? 'roof' : 'wood',
        style: 'stone_arch',
      });
      if (kt === 1) blocks.push({ x: -372, y: hy - 26, w: 42, h: 52, material: 'prop', propKind: 'telescope' });
      hy = ceilY;
    }

    return {
      id: 'cliffside_village' as const,
      name: 'Waterfall Cliffs',
      tagline: '1,320px-wide terraced mountain cliff village with natural bedrock ledges, waterfalls & summit spire',
      stories: '3 Cliff Tiers',
      foundationWidth: 0,
      footprintWidth: 1320,
      footprintHeight: Math.round(-hy + 130),
      wallpaperTint: 'rgba(236, 253, 245, 0.44)',
      wallpaperPattern: 'wood_paneling' as const,
      wallpaperRects,
      blocks,
      neighborSpots: [
        { x: 528, y: boatFloors[0] - 24 },
        { x: 528, y: boatFloors[1] - 24 },
        { x: 140, y: midFloors[0] - 24 },
        { x: 0, y: midFloors[2] - 24 },
        { x: -238, y: highFloors[0] - 24 },
        { x: -372, y: highFloors[6] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),

  /**
   * 13. 18-STORY APEX TOWER — Colossal 860px-wide × 2,050px-tall 18-story stratosphere
   * super-skyscraper with wide 6-bay podium, 4 architectural setbacks & twin lightning spires!
   */
  mega_skyscraper: (() => {
    const blocks: BlockBlueprint[] = [];
    const wallpaperRects: WallpaperRect[] = [];
    const slabH = 20;
    const tiers: Array<{ h: number; cols: number[]; slabW: number; mat: 'brick' | 'wood'; tntX?: number; prop?: 'arcade' | 'telescope' | 'lantern' | 'clock'; propX?: number }> = [
      // Podium Floors 1-4 (840px wide, 6 bays!)
      { h: 102, cols: [-396, -264, -132, 0, 132, 264, 396], slabW: 824, mat: 'brick', tntX: -198 },
      { h: 98, cols: [-396, -264, -132, 0, 132, 264, 396], slabW: 824, mat: 'brick', prop: 'arcade', propX: 66 },
      { h: 96, cols: [-396, -264, -132, 0, 132, 264, 396], slabW: 824, mat: 'brick', tntX: 198 },
      { h: 94, cols: [-396, -264, -132, 0, 132, 264, 396], slabW: 824, mat: 'brick', prop: 'lantern', propX: -330 },
      // Mid-Shaft Floors 5-9 (564px wide, 4 bays)
      { h: 92, cols: [-264, -132, 0, 132, 264], slabW: 564, mat: 'brick', tntX: -198 },
      { h: 90, cols: [-264, -132, 0, 132, 264], slabW: 564, mat: 'brick', prop: 'clock', propX: 66 },
      { h: 90, cols: [-264, -132, 0, 132, 264], slabW: 564, mat: 'brick', tntX: 198 },
      { h: 88, cols: [-264, -132, 0, 132, 264], slabW: 564, mat: 'wood', prop: 'lantern', propX: -66 },
      { h: 88, cols: [-264, -132, 0, 132, 264], slabW: 564, mat: 'wood', tntX: -198 },
      // Upper Shaft Floors 10-14 (316px wide, 2 bays directly aligned over [-132, 0, 132]!)
      { h: 86, cols: [-132, 0, 132], slabW: 316, mat: 'wood', prop: 'telescope', propX: 66 },
      { h: 86, cols: [-132, 0, 132], slabW: 316, mat: 'wood', tntX: -66 },
      { h: 84, cols: [-132, 0, 132], slabW: 316, mat: 'wood', prop: 'lantern', propX: 66 },
      { h: 84, cols: [-132, 0, 132], slabW: 316, mat: 'wood', tntX: -66 },
      { h: 82, cols: [-132, 0, 132], slabW: 316, mat: 'wood' },
      // Stratosphere Crown Floors 15-18 (continuous center core spine at x = 0 for laser-straight 18-story balance!)
      { h: 82, cols: [-112, 0, 112], slabW: 268, mat: 'wood', tntX: -56 },
      { h: 80, cols: [-112, 0, 112], slabW: 268, mat: 'wood', prop: 'telescope', propX: 56 },
      { h: 80, cols: [-92, 0, 92], slabW: 224, mat: 'wood', tntX: -46 },
      { h: 78, cols: [-92, 0, 92], slabW: 224, mat: 'wood' },
    ];

    let curY = 0;
    const floorYs: number[] = [];
    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      const ceilY = curY - tier.h - slabH;
      floorYs.push(curY);
      const innerW = tier.cols[tier.cols.length - 1] - tier.cols[0];
      wallpaperRects.push({ x: 0, y: ceilY, w: innerW, h: tier.h + slabH });
      for (let ci = 0; ci < tier.cols.length; ci++) {
        const cx = tier.cols[ci];
        const isEdge = ci === 0 || ci === tier.cols.length - 1;
        const useGlass = isEdge && t >= 13 && t % 2 === 1;
        blocks.push({
          x: cx,
          y: curY - tier.h * 0.5,
          w: useGlass ? 20 : isEdge ? 24 : 20,
          h: tier.h,
          material: useGlass ? 'glass' : tier.mat,
          style: useGlass ? 'standard' : isEdge ? 'brick_deco' : 'steel',
        });
      }
      blocks.push({
        x: 0,
        y: curY - tier.h - slabH * 0.5,
        w: tier.slabW,
        h: slabH,
        material: t === tiers.length - 1 ? 'roof' : 'wood',
        style: 'steel',
      });
      if (tier.tntX !== undefined) {
        blocks.push({ x: tier.tntX, y: curY - 24, w: 34, h: 48, material: 'prop', propKind: 'tnt' });
      }
      if (tier.prop && tier.propX !== undefined) {
        const ph = tier.prop === 'arcade' ? 56 : tier.prop === 'clock' ? 54 : 52;
        const pw = tier.prop === 'arcade' ? 38 : tier.prop === 'telescope' ? 42 : 34;
        blocks.push({ x: tier.propX, y: curY - ph * 0.5, w: pw, h: ph, material: 'prop', propKind: tier.prop });
      }
      curY = ceilY;
    }

    const megaOrnaments: ProceduralOrnament[] = [
      { kind: 'arch_portico', x: 0, y: 0, supportX: 0, supportY: floorYs[1] + 10, supportHalfW: 120, supportHalfH: 14, width: 256, height: 100, accent: '#eab308', secondaryAccent: '#fef08a' },
      { kind: 'deco_fin', x: -340, y: floorYs[4], supportX: -340, supportY: floorYs[4] + 10, supportHalfW: 48, supportHalfH: 12, width: 48, height: 86, accent: '#f59e0b', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: 340, y: floorYs[4], supportX: 340, supportY: floorYs[4] + 10, supportHalfW: 48, supportHalfH: 12, width: 48, height: 86, accent: '#f59e0b', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: -210, y: floorYs[9], supportX: -210, supportY: floorYs[9] + 10, supportHalfW: 40, supportHalfH: 12, width: 42, height: 78, accent: '#f59e0b', secondaryAccent: '#1e293b' },
      { kind: 'deco_fin', x: 210, y: floorYs[9], supportX: 210, supportY: floorYs[9] + 10, supportHalfW: 40, supportHalfH: 12, width: 42, height: 78, accent: '#f59e0b', secondaryAccent: '#1e293b' },
      { kind: 'balcony_railing', x: -340, y: floorYs[4], supportX: -340, supportY: floorYs[4] + 10, supportHalfW: 48, supportHalfH: 12, width: 112, height: 22, accent: '#facc15' },
      { kind: 'balcony_railing', x: 340, y: floorYs[4], supportX: 340, supportY: floorYs[4] + 10, supportHalfW: 48, supportHalfH: 12, width: 112, height: 22, accent: '#facc15' },
    ];

    return {
      id: 'mega_skyscraper' as const,
      name: '18-Story Apex Tower',
      tagline: 'Colossal 860px-wide × 18-story stratosphere megatower with 6-bay podium & twin spires',
      stories: '18 Stories (MAX)',
      foundationWidth: 850,
      footprintWidth: 860,
      footprintHeight: Math.round(-curY + 175),
      wallpaperTint: 'rgba(224, 242, 254, 0.42)',
      wallpaperPattern: 'grid_tile' as const,
      wallpaperRects,
      blocks,
      ornaments: megaOrnaments,
      neighborSpots: [
        { x: 330, y: floorYs[0] - 24 },
        { x: -330, y: floorYs[2] - 24 },
        { x: 198, y: floorYs[5] - 24 },
        { x: -66, y: floorYs[9] - 24 },
        { x: 66, y: floorYs[13] - 24 },
        { x: 46, y: floorYs[17] - 24 },
      ] as [
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
        { x: number; y: number },
      ],
    };
  })(),
};

export const HOUSE_MAP_ORDER: TemplateMapId[] = [
  'grand_cathedral',
  'hanging_gardens',
  'clockwork_opera',
  'treehouse',
  'sky_platforms',
  'colossal_citadel',
  'cliffside_village',
  'mega_skyscraper',
  'titan_skyscraper',
  'grand_palace',
  'sky_tower',
  'galleon',
  'pagoda',
  'observatory',
  'citadel',
  'mansion',
];

export function getHouseMapSpec(
  mapId: HouseMapId,
  proceduralSeed?: string | null,
  slot: 'left' | 'right' = 'left'
): HouseMapSpec {
  if (mapId === 'procedural') {
    return generateProceduralHouseSpec(proceduralSeed || 'DEFAULT', slot);
  }
  return HOUSE_MAPS[mapId] ?? HOUSE_MAPS.treehouse;
}

/**
 * Optional perched Giant Rolling Crush Stones for each handcrafted template fortress.
 * Every perch sits dead-center and mathematically flush atop a flat structural deck/tower
 * so it stays 100% motionless at rest and rolls/crushes through floors when support is destroyed!
 */
export const TEMPLATE_BOULDER_PERCHES: Record<TemplateMapId, BlockBlueprint[]> = {
  grand_cathedral: [{ x: -298, y: -826, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  hanging_gardens: [{ x: -326, y: -308, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  clockwork_opera: [{ x: -296, y: -684, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  treehouse: [{ x: -312, y: -344, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  sky_platforms: [{ x: -190, y: -1064, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  colossal_citadel: [{ x: -568, y: -640, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  cliffside_village: [{ x: 70, y: -564, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  mega_skyscraper: [{ x: -330, y: -500, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  titan_skyscraper: [{ x: 0, y: -1648, w: 56, h: 56, material: 'prop', propKind: 'rolling_boulder' }],
  grand_palace: [{ x: -296, y: -662, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  sky_tower: [{ x: 0, y: -1258, w: 56, h: 56, material: 'prop', propKind: 'rolling_boulder' }],
  galleon: [{ x: -242, y: -734, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  pagoda: [{ x: 0, y: -840, w: 56, h: 56, material: 'prop', propKind: 'rolling_boulder' }],
  observatory: [{ x: -112, y: -882, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  citadel: [{ x: 316, y: -644, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
  mansion: [{ x: 202, y: -734, w: 60, h: 60, material: 'prop', propKind: 'rolling_boulder' }],
};

export function getHouseBlueprint(
  team: TeamId,
  mapId: HouseMapId = 'treehouse',
  proceduralSeed?: string | null,
  includeTemplateBoulder = false
): BlockBlueprint[] {
  const dir = team === 'left' ? 1 : -1;
  const spec = getHouseMapSpec(mapId, proceduralSeed, 'left');
  const baseBlocks =
    includeTemplateBoulder && mapId !== 'procedural'
      ? [...spec.blocks, ...(TEMPLATE_BOULDER_PERCHES[mapId] ?? [])]
      : spec.blocks;
  return baseBlocks.map((b) => ({
    ...b,
    x: b.x * dir,
  }));
}

export function getHouseWallpaperRects(
  team: TeamId,
  mapId: HouseMapId = 'treehouse',
  proceduralSeed?: string | null
): WallpaperRect[] {
  const dir = team === 'left' ? 1 : -1;
  const spec = getHouseMapSpec(mapId, proceduralSeed, 'left');
  return spec.wallpaperRects.map((r) => ({
    ...r,
    x: r.x * dir,
  }));
}

export function getNeighborBlueprints(
  team: TeamId,
  mapId: HouseMapId = 'treehouse',
  proceduralSeed?: string | null
): NeighborBlueprint[] {
  const dir = team === 'left' ? 1 : -1;
  const [s0, s1, s2, s3, s4, s5] = getHouseMapSpec(mapId, proceduralSeed, 'left').neighborSpots;

  if (team === 'left') {
    return [
      {
        name: 'Granny Hazel',
        role: 'Catacow',
        signatureWeapon: 'cow',
        x: s0.x * dir,
        y: s0.y,
        shirtColor: '#dc493a',
        hairColor: '#e2e8f0',
        skinColor: '#f6cfa6',
        hatStyle: 'bun',
        bodyScale: 1.0,
      },
      {
        name: 'Baby Pip',
        role: 'Toddler Sniper',
        signatureWeapon: 'sniper',
        x: s1.x * dir,
        y: s1.y,
        shirtColor: '#ef4444',
        hairColor: '#fbbf24',
        skinColor: '#fde0c4',
        hatStyle: 'pacifier',
        bodyScale: 0.78,
      },
      {
        name: 'Uncle Gus',
        role: 'Triple Cannon',
        signatureWeapon: 'cannon',
        x: s2.x * dir,
        y: s2.y,
        shirtColor: '#e67e22',
        hairColor: '#5c4033',
        skinColor: '#eab68a',
        hatStyle: 'cap',
        bodyScale: 1.04,
      },
      {
        name: 'Big Hank',
        role: 'Stone Thrower',
        signatureWeapon: 'boulder',
        x: s3.x * dir,
        y: s3.y,
        shirtColor: '#b45309',
        hairColor: '#3f2718',
        skinColor: '#e5ad81',
        hatStyle: 'hard_hat',
        bodyScale: 1.15,
      },
      {
        name: 'Sgt. Roxie',
        role: 'Babzooka',
        signatureWeapon: 'babzooka',
        x: s4.x * dir,
        y: s4.y,
        shirtColor: '#be123c',
        hairColor: '#1e1b4b',
        skinColor: '#d99b72',
        hatStyle: 'beret',
        bodyScale: 1.0,
      },
      {
        name: 'Kid Leo',
        role: 'Death Bird',
        signatureWeapon: 'bird',
        x: s5.x * dir,
        y: s5.y,
        shirtColor: '#f59e0b',
        hairColor: '#3b2417',
        skinColor: '#f5c79e',
        hatStyle: 'beanie',
        bodyScale: 0.92,
      },
    ];
  }

  return [
    {
      name: 'Chef Bruno',
      role: 'Catacow',
      signatureWeapon: 'cow',
      x: s0.x * dir,
      y: s0.y,
      shirtColor: '#2563eb',
      hairColor: '#2c1e16',
      skinColor: '#e0a97e',
      hatStyle: 'chef',
      bodyScale: 1.02,
    },
    {
      name: 'Toddler Mimi',
      role: 'Toddler Sniper',
      signatureWeapon: 'sniper',
      x: s1.x * dir,
      y: s1.y,
      shirtColor: '#3b82f6',
      hairColor: '#f472b6',
      skinColor: '#f8d2b0',
      hatStyle: 'pacifier',
      bodyScale: 0.78,
    },
    {
      name: 'Aunt Marge',
      role: 'Triple Cannon',
      signatureWeapon: 'cannon',
      x: s2.x * dir,
      y: s2.y,
      shirtColor: '#0284c7',
      hairColor: '#b45309',
      skinColor: '#f4c7a1',
      hatStyle: 'visor',
      bodyScale: 1.0,
    },
    {
      name: 'Crusher Tiny',
      role: 'Stone Thrower',
      signatureWeapon: 'boulder',
      x: s3.x * dir,
      y: s3.y,
      shirtColor: '#1d4ed8',
      hairColor: '#0f172a',
      skinColor: '#c6865c',
      hatStyle: 'hard_hat',
      bodyScale: 1.15,
    },
    {
      name: 'Major Vance',
      role: 'Babzooka',
      signatureWeapon: 'babzooka',
      x: s4.x * dir,
      y: s4.y,
      shirtColor: '#4338ca',
      hairColor: '#475569',
      skinColor: '#eab68a',
      hatStyle: 'beret',
      bodyScale: 1.02,
    },
    {
      name: 'Skater Zoe',
      role: 'Death Bird',
      signatureWeapon: 'bird',
      x: s5.x * dir,
      y: s5.y,
      shirtColor: '#0d9488',
      hairColor: '#1e1b4b',
      skinColor: '#c6865c',
      hatStyle: 'headband',
      bodyScale: 0.94,
    },
  ];
}
