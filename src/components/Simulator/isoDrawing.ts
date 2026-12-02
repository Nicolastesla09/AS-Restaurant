import type {
  FloatingFeedback,
  OwnerSimState,
  SimCustomer,
  WeatherRegime,
} from '../../types';

export interface IsoMetrics {
  width: number;
  height: number;
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  scale: number;
}

export interface SteamParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  size: number;
}

export interface RainStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
}

export function computeIsoMetrics(width: number, height: number): IsoMetrics {
  // Fit an ~11-tile wide isometric world comfortably on iPhone (390px) up to desktop
  const minDim = Math.min(width / 1.05, height * 1.18);
  const scale = Math.max(0.62, Math.min(1.45, minDim / 430));
  const tileW = 54 * scale;
  const tileH = 27 * scale;
  const originX = width * 0.5;
  const originY = height * 0.44;
  return { width, height, originX, originY, tileW, tileH, scale };
}

export function isoToScreen(
  gx: number,
  gy: number,
  m: IsoMetrics
): { x: number; y: number } {
  return {
    x: m.originX + (gx - gy) * (m.tileW / 2),
    y: m.originY + (gx + gy) * (m.tileH / 2),
  };
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gw: number,
  gd: number,
  heightPx: number,
  m: IsoMetrics,
  topColor: string,
  leftColor: string,
  rightColor: string,
  outlineColor = 'rgba(43,30,26,0.18)'
) {
  const p0 = isoToScreen(gx, gy, m);
  const p1 = isoToScreen(gx + gw, gy, m);
  const p2 = isoToScreen(gx + gw, gy + gd, m);
  const p3 = isoToScreen(gx, gy + gd, m);

  // Left face (p3 -> p2)
  ctx.beginPath();
  ctx.moveTo(p3.x, p3.y - heightPx);
  ctx.lineTo(p2.x, p2.y - heightPx);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Right face (p1 -> p2)
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y - heightPx);
  ctx.lineTo(p2.x, p2.y - heightPx);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  ctx.stroke();

  // Top face
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y - heightPx);
  ctx.lineTo(p1.x, p1.y - heightPx);
  ctx.lineTo(p2.x, p2.y - heightPx);
  ctx.lineTo(p3.x, p3.y - heightPx);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.stroke();
}

export function drawSkyAndMesas(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  regime: WeatherRegime,
  timeSec: number
) {
  const { width, height, scale } = m;
  const grad = ctx.createLinearGradient(0, 0, 0, height);

  if (regime === 'HOT_DESERT') {
    grad.addColorStop(0, '#FFB259');
    grad.addColorStop(0.45, '#FFE0A3');
    grad.addColorStop(1, '#FFF3DE');
  } else if (regime === 'SUNSET_GOLDEN') {
    grad.addColorStop(0, '#E86F52');
    grad.addColorStop(0.35, '#F4A261');
    grad.addColorStop(0.68, '#FBD2A0');
    grad.addColorStop(1, '#FFF6EA');
  } else if (regime === 'COOL_EVENING') {
    grad.addColorStop(0, '#221C3D');
    grad.addColorStop(0.45, '#46376B');
    grad.addColorStop(0.75, '#996A79');
    grad.addColorStop(1, '#E9C5A8');
  } else {
    // MONSOON
    grad.addColorStop(0, '#5F616E');
    grad.addColorStop(0.5, '#8E847E');
    grad.addColorStop(1, '#D5C3B0');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Stars in cool evening
  if (regime === 'COOL_EVENING') {
    ctx.fillStyle = 'rgba(255, 248, 220, 0.78)';
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 73 + 29) % 100) * 0.01 * width;
      const sy = ((i * 41 + 13) % 34) * 0.01 * height;
      const twinkle = 0.4 + 0.6 * Math.sin(timeSec * 2 + i);
      ctx.globalAlpha = twinkle * 0.85;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 1.6 : 1.0) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Sun or Moon
  if (regime === 'HOT_DESERT' || regime === 'SUNSET_GOLDEN') {
    const sunX = width * 0.82;
    const sunY = regime === 'HOT_DESERT' ? height * 0.14 : height * 0.21;
    const sunRadius = (regime === 'HOT_DESERT' ? 30 : 26) * scale;
    const sunGlow = ctx.createRadialGradient(
      sunX,
      sunY,
      sunRadius * 0.2,
      sunX,
      sunY,
      sunRadius * 2.8
    );
    sunGlow.addColorStop(0, regime === 'HOT_DESERT' ? '#FFFCE6' : '#FFE4A1');
    sunGlow.addColorStop(0.4, regime === 'HOT_DESERT' ? 'rgba(255,212,102,0.55)' : 'rgba(244,162,97,0.45)');
    sunGlow.addColorStop(1, 'rgba(255,212,102,0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = regime === 'HOT_DESERT' ? '#FFF8D6' : '#FFD166';
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
  } else if (regime === 'COOL_EVENING') {
    const moonX = width * 0.83;
    const moonY = height * 0.15;
    ctx.fillStyle = '#FFF5D6';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 15 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332853';
    ctx.beginPath();
    ctx.arc(moonX + 5 * scale, moonY - 3 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant Camelback / Sonoran Mesa silhouettes
  const horizonY = height * 0.36;
  ctx.fillStyle =
    regime === 'COOL_EVENING'
      ? 'rgba(42, 31, 61, 0.55)'
      : regime === 'MONSOON'
        ? 'rgba(92, 82, 78, 0.42)'
        : 'rgba(181, 101, 71, 0.28)';
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 40);
  ctx.lineTo(width * 0.12, horizonY - 12 * scale);
  ctx.lineTo(width * 0.24, horizonY - 10 * scale);
  ctx.lineTo(width * 0.36, horizonY + 14 * scale);
  ctx.lineTo(width * 0.55, horizonY - 6 * scale);
  ctx.lineTo(width * 0.68, horizonY - 18 * scale);
  ctx.lineTo(width * 0.78, horizonY - 16 * scale);
  ctx.lineTo(width * 0.9, horizonY + 8 * scale);
  ctx.lineTo(width, horizonY - 4 * scale);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Heat shimmer lines for HOT_DESERT
  if (regime === 'HOT_DESERT') {
    ctx.strokeStyle = 'rgba(255, 245, 214, 0.32)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const baseY = horizonY + (10 + i * 16) * scale;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 18) {
        const y = baseY + Math.sin(x * 0.04 + timeSec * 3.5 + i) * 2.2 * scale;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

export function drawDesertFloor(ctx: CanvasRenderingContext2D, m: IsoMetrics, regime: WeatherRegime) {
  const gridMin = -4;
  const gridMax = 4;

  const isNight = regime === 'COOL_EVENING';
  const isStorm = regime === 'MONSOON';

  for (let gx = gridMin; gx <= gridMax; gx++) {
    for (let gy = gridMin; gy <= gridMax; gy++) {
      const p = isoToScreen(gx + 0.5, gy + 0.5, m);
      const isWalkway =
        (gx >= -1 && gx <= 1 && gy >= 0 && gy <= 4) ||
        (gy === 0 && gx >= -2 && gx <= 2);
      const isPatio = gx >= 1 && gx <= 3 && gy >= 1 && gy <= 3;

      let fill = isNight ? '#B89B82' : isStorm ? '#C9B39B' : '#EDD4B4';
      if ((gx + gy) % 2 === 0) {
        fill = isNight ? '#AE9178' : isStorm ? '#BFA990' : '#E5C9A6';
      }

      if (isWalkway) {
        fill = isNight ? '#9C5C47' : isStorm ? '#AD6F58' : '#D98664';
      } else if (isPatio) {
        fill = isNight ? '#A8866B' : isStorm ? '#B89D83' : '#DFC09A';
      }

      drawIsoDiamond(
        ctx,
        p.x,
        p.y,
        m.tileW + 0.8,
        m.tileH + 0.5,
        fill,
        'rgba(122,92,82,0.12)'
      );
    }
  }
}

export function drawSaguaroCactus(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  m: IsoMetrics,
  tall = 1
) {
  const base = isoToScreen(gx, gy, m);
  const s = m.scale * tall;

  // Ground shadow
  ctx.fillStyle = 'rgba(43,30,26,0.16)';
  ctx.beginPath();
  ctx.ellipse(base.x + 6 * s, base.y + 2 * s, 12 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const trunkW = 10 * s;
  const trunkH = 44 * s;
  ctx.fillStyle = '#3D6B52';
  drawRoundedRect(ctx, base.x - trunkW / 2, base.y - trunkH, trunkW, trunkH, 5 * s);
  ctx.fill();

  // Left arm
  ctx.fillStyle = '#355F48';
  drawRoundedRect(ctx, base.x - 14 * s, base.y - 31 * s, 11 * s, 6 * s, 3 * s);
  ctx.fill();
  drawRoundedRect(ctx, base.x - 14 * s, base.y - 40 * s, 6 * s, 14 * s, 3 * s);
  ctx.fill();

  // Right arm
  ctx.fillStyle = '#477B5E';
  drawRoundedRect(ctx, base.x + 3 * s, base.y - 25 * s, 11 * s, 6 * s, 3 * s);
  ctx.fill();
  drawRoundedRect(ctx, base.x + 8 * s, base.y - 37 * s, 6 * s, 16 * s, 3 * s);
  ctx.fill();

  // Subtle vertical rib highlight
  ctx.strokeStyle = 'rgba(230, 240, 234, 0.35)';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(base.x - 1 * s, base.y - trunkH + 5 * s);
  ctx.lineTo(base.x - 1 * s, base.y - 4 * s);
  ctx.stroke();
}

export function drawDesertRock(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  m: IsoMetrics,
  size = 1
) {
  const p = isoToScreen(gx, gy, m);
  const s = m.scale * size;
  ctx.fillStyle = '#B58D76';
  ctx.beginPath();
  ctx.moveTo(p.x - 11 * s, p.y);
  ctx.lineTo(p.x - 6 * s, p.y - 9 * s);
  ctx.lineTo(p.x + 4 * s, p.y - 11 * s);
  ctx.lineTo(p.x + 12 * s, p.y - 2 * s);
  ctx.lineTo(p.x + 7 * s, p.y + 4 * s);
  ctx.lineTo(p.x - 7 * s, p.y + 4 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#C9A189';
  ctx.beginPath();
  ctx.moveTo(p.x - 6 * s, p.y - 9 * s);
  ctx.lineTo(p.x + 4 * s, p.y - 11 * s);
  ctx.lineTo(p.x + 2 * s, p.y - 3 * s);
  ctx.lineTo(p.x - 6 * s, p.y - 2 * s);
  ctx.closePath();
  ctx.fill();
}

export function drawPatioTable(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  m: IsoMetrics,
  umbrellaColor: string,
  regime: WeatherRegime
) {
  const p = isoToScreen(gx, gy, m);
  const s = m.scale;

  // Umbrella shade on ground
  ctx.fillStyle =
    regime === 'HOT_DESERT' ? 'rgba(43, 30, 26, 0.22)' : 'rgba(43, 30, 26, 0.14)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3 * s, p.y + 3 * s, 21 * s, 10.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stools
  for (const offset of [
    { dx: -14, dy: 4 },
    { dx: 14, dy: 4 },
  ]) {
    ctx.fillStyle = '#7A5C52';
    ctx.fillRect(p.x + offset.dx * s - 2 * s, p.y + offset.dy * s - 7 * s, 4 * s, 7 * s);
    ctx.fillStyle = '#C98A5B';
    ctx.beginPath();
    ctx.ellipse(p.x + offset.dx * s, p.y + offset.dy * s - 8 * s, 5.5 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Table post & top
  ctx.fillStyle = '#4A342D';
  ctx.fillRect(p.x - 2 * s, p.y - 14 * s, 4 * s, 14 * s);
  ctx.fillStyle = '#FFF3E4';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 14 * s, 13 * s, 6.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#B88968';
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  // Umbrella pole
  ctx.fillStyle = '#5C4036';
  ctx.fillRect(p.x - 1.3 * s, p.y - 45 * s, 2.6 * s, 31 * s);

  // Umbrella canopy
  ctx.beginPath();
  ctx.moveTo(p.x - 22 * s, p.y - 36 * s);
  ctx.quadraticCurveTo(p.x, p.y - 54 * s, p.x + 22 * s, p.y - 36 * s);
  ctx.quadraticCurveTo(p.x, p.y - 30 * s, p.x - 22 * s, p.y - 36 * s);
  ctx.closePath();
  ctx.fillStyle = umbrellaColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(43,30,26,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cream stripe on umbrella
  ctx.beginPath();
  ctx.moveTo(p.x - 7 * s, p.y - 35 * s);
  ctx.quadraticCurveTo(p.x, p.y - 48 * s, p.x + 7 * s, p.y - 35 * s);
  ctx.closePath();
  ctx.fillStyle = '#FFF8F0';
  ctx.fill();
}

export function drawQrStand(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  m: IsoMetrics,
  brbActive: boolean,
  timeSec: number
) {
  const p = isoToScreen(gx, gy, m);
  const s = m.scale;

  // Soft pulsing glow when BRB mode is active
  if (brbActive) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 4.2);
    const glow = ctx.createRadialGradient(p.x, p.y - 16 * s, 2, p.x, p.y - 16 * s, 26 * s);
    glow.addColorStop(0, `rgba(255, 209, 102, ${pulse})`);
    glow.addColorStop(1, 'rgba(244, 162, 97, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 16 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Post
  ctx.fillStyle = '#4A342D';
  ctx.fillRect(p.x - 2 * s, p.y - 24 * s, 4 * s, 24 * s);

  // Stand board
  ctx.fillStyle = brbActive ? '#D95D39' : '#3D6B52';
  drawRoundedRect(ctx, p.x - 10 * s, p.y - 38 * s, 20 * s, 18 * s, 3 * s);
  ctx.fill();

  // Mini QR card
  ctx.fillStyle = '#FFF8F0';
  drawRoundedRect(ctx, p.x - 6.5 * s, p.y - 34.5 * s, 13 * s, 11 * s, 1.5 * s);
  ctx.fill();

  ctx.fillStyle = '#2B1E1A';
  ctx.fillRect(p.x - 4.5 * s, p.y - 32.5 * s, 3.5 * s, 3.5 * s);
  ctx.fillRect(p.x + 1 * s, p.y - 32.5 * s, 3.5 * s, 3.5 * s);
  ctx.fillRect(p.x - 4.5 * s, p.y - 27.5 * s, 3.5 * s, 3.5 * s);
  ctx.fillRect(p.x + 1 * s, p.y - 27.5 * s, 2 * s, 2 * s);
}

export interface MailboxHitBox {
  x: number;
  y: number;
  radius: number;
}

export function drawWoodenMailbox(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  m: IsoMetrics,
  timeSec: number,
  hovered: boolean
): MailboxHitBox {
  const p = isoToScreen(gx, gy, m);
  const s = m.scale;
  const bob = hovered ? Math.sin(timeSec * 6) * 2.5 * s : Math.sin(timeSec * 2.4) * 0.8 * s;

  // Shadow
  ctx.fillStyle = 'rgba(43,30,26,0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 1 * s, 7.5 * s, 3.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle warm highlight on hover
  if (hovered) {
    ctx.fillStyle = 'rgba(255, 209, 102, 0.45)';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 18 * s + bob, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wooden post
  ctx.fillStyle = '#6E4735';
  ctx.fillRect(p.x - 2 * s, p.y - 16 * s, 4 * s, 16 * s);

  // Wooden mailbox body
  const boxY = p.y - 25 * s + bob;
  ctx.fillStyle = '#A86B46';
  drawRoundedRect(ctx, p.x - 8 * s, boxY, 16 * s, 10 * s, 3.5 * s);
  ctx.fill();
  ctx.strokeStyle = '#5B3726';
  ctx.lineWidth = 1.1 * s;
  ctx.stroke();

  // Rounded mailbox roof
  ctx.fillStyle = '#8C5434';
  ctx.beginPath();
  ctx.arc(p.x - 4 * s, boxY + 4 * s, 4.2 * s, Math.PI, 0);
  ctx.fill();

  // Little slot
  ctx.fillStyle = '#3B2318';
  ctx.fillRect(p.x - 5.5 * s, boxY + 4 * s, 5 * s, 1.8 * s);

  // Tiny red flag (raised slightly)
  ctx.strokeStyle = '#2B1E1A';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(p.x + 6 * s, boxY + 5 * s);
  ctx.lineTo(p.x + 6 * s, boxY - 6 * s);
  ctx.stroke();

  ctx.fillStyle = '#E63946';
  drawRoundedRect(ctx, p.x + 6 * s, boxY - 6.5 * s, 5.5 * s, 4 * s, 1 * s);
  ctx.fill();

  // Tiny periodic glint dot
  const glint = Math.max(0, Math.sin(timeSec * 2.2));
  if (glint > 0.72 || hovered) {
    ctx.fillStyle = `rgba(255, 248, 220, ${hovered ? 0.95 : (glint - 0.72) * 3.2})`;
    ctx.beginPath();
    ctx.arc(p.x - 3 * s, boxY - 1 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    x: p.x,
    y: p.y - 16 * s,
    radius: Math.max(22, 22 * s),
  };
}

export function drawAsRestaurantCart(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  ownerState: OwnerSimState,
  regime: WeatherRegime,
  timeSec: number,
  drawOwnerCallback: () => void
) {
  const s = m.scale;

  // Back wall & base counter of AS restaurant (-1.9..1.3, -2.3..-0.7)
  drawIsoBox(
    ctx,
    -1.9,
    -2.3,
    3.2,
    1.4,
    24 * s,
    m,
    '#F6EBDC',
    '#D9B89C',
    '#C49B7B'
  );

  // Draw Owner inside behind counter before front awning/roof!
  drawOwnerCallback();

  // Countertop front lip accent
  drawIsoBox(
    ctx,
    -1.9,
    -1.1,
    3.2,
    0.28,
    26 * s,
    m,
    '#FFF8F0',
    '#D95D39',
    '#B84725'
  );

  // Bread Toaster / Oven on left side of counter (glows orange when making Bánh Mì)
  const ovenPos = isoToScreen(-1.35, -1.05, m);
  ctx.fillStyle = '#594A44';
  drawRoundedRect(ctx, ovenPos.x - 10 * s, ovenPos.y - 34 * s, 18 * s, 12 * s, 2 * s);
  ctx.fill();
  const ovenLit = ownerState === 'MAKING_BANH_MI';
  ctx.fillStyle = ovenLit ? '#FF9F1C' : '#332824';
  drawRoundedRect(ctx, ovenPos.x - 7 * s, ovenPos.y - 31 * s, 12 * s, 6 * s, 1.2 * s);
  ctx.fill();
  if (ovenLit) {
    const glow = ctx.createRadialGradient(
      ovenPos.x - 1 * s,
      ovenPos.y - 28 * s,
      1,
      ovenPos.x - 1 * s,
      ovenPos.y - 28 * s,
      16 * s
    );
    glow.addColorStop(0, 'rgba(255, 166, 43, 0.55)');
    glow.addColorStop(1, 'rgba(255, 166, 43, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ovenPos.x - 1 * s, ovenPos.y - 28 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Claypot Stove on right side of counter
  const stovePos = isoToScreen(0.55, -1.05, m);
  ctx.fillStyle = '#3B302C';
  drawRoundedRect(ctx, stovePos.x - 9 * s, stovePos.y - 31 * s, 18 * s, 8 * s, 2 * s);
  ctx.fill();
  // Two claypots
  for (const dx of [-4.5, 4.5]) {
    ctx.fillStyle = '#9C4221';
    ctx.beginPath();
    ctx.ellipse(stovePos.x + dx * s, stovePos.y - 32 * s, 4.2 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2B1E1A';
    ctx.beginPath();
    ctx.ellipse(stovePos.x + dx * s, stovePos.y - 34 * s, 3.2 * s, 1.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Support posts for awning
  const pBackLeft = isoToScreen(-1.85, -2.25, m);
  const pBackRight = isoToScreen(1.25, -2.25, m);
  const pFrontLeft = isoToScreen(-1.85, -0.95, m);
  const pFrontRight = isoToScreen(1.25, -0.95, m);

  ctx.strokeStyle = '#5C3A2B';
  ctx.lineWidth = 3 * s;
  for (const pt of [pBackLeft, pBackRight, pFrontLeft, pFrontRight]) {
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 22 * s);
    ctx.lineTo(pt.x, pt.y - 68 * s);
    ctx.stroke();
  }

  // Striped Terracotta & Cream Roof / Awning
  const roofLift = 68 * s;
  const r0 = { x: pBackLeft.x, y: pBackLeft.y - roofLift };
  const r1 = { x: pBackRight.x, y: pBackRight.y - roofLift };
  const r2 = { x: pFrontRight.x, y: pFrontRight.y - roofLift + 4 * s };
  const r3 = { x: pFrontLeft.x, y: pFrontLeft.y - roofLift + 4 * s };

  ctx.beginPath();
  ctx.moveTo(r0.x, r0.y);
  ctx.lineTo(r1.x, r1.y);
  ctx.lineTo(r2.x, r2.y);
  ctx.lineTo(r3.x, r3.y);
  ctx.closePath();
  ctx.fillStyle = '#D95D39';
  ctx.fill();
  ctx.strokeStyle = '#8C331A';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Cream stripes across roof
  const stripes = 5;
  for (let i = 0; i < stripes; i += 2) {
    const t0 = i / stripes;
    const t1 = (i + 1) / stripes;
    ctx.beginPath();
    ctx.moveTo(r0.x + (r1.x - r0.x) * t0, r0.y + (r1.y - r0.y) * t0);
    ctx.lineTo(r0.x + (r1.x - r0.x) * t1, r0.y + (r1.y - r0.y) * t1);
    ctx.lineTo(r3.x + (r2.x - r3.x) * t1, r3.y + (r2.y - r3.y) * t1);
    ctx.lineTo(r3.x + (r2.x - r3.x) * t0, r3.y + (r2.y - r3.y) * t0);
    ctx.closePath();
    ctx.fillStyle = '#FFF8F0';
    ctx.fill();
  }

  // Signboard displaying "AS restaurant"
  const signCenterX = (r3.x + r2.x) * 0.5;
  const signCenterY = (r3.y + r2.y) * 0.5 - 12 * s;
  ctx.save();
  ctx.translate(signCenterX, signCenterY);
  ctx.rotate(Math.atan2(r2.y - r3.y, r2.x - r3.x) * 0.55);

  ctx.fillStyle = '#2B1E1A';
  drawRoundedRect(ctx, -48 * s, -11 * s, 96 * s, 21 * s, 4 * s);
  ctx.fill();
  ctx.strokeStyle = '#F4A261';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  ctx.fillStyle = '#FFF8F0';
  ctx.font = `700 ${Math.round(11.5 * s)}px Fraunces, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AS restaurant', 0, 0);
  ctx.restore();

  // Glowing Vietnamese Lanterns along front eaves
  const lanternPositions = [0.18, 0.5, 0.82];
  const lanternGlowStrength =
    regime === 'COOL_EVENING' ? 0.95 : regime === 'SUNSET_GOLDEN' ? 0.72 : 0.45;

  lanternPositions.forEach((t, idx) => {
    const sway =
      regime === 'MONSOON'
        ? Math.sin(timeSec * 5 + idx) * 3 * s
        : Math.sin(timeSec * 1.8 + idx) * 1 * s;
    const lx = r3.x + (r2.x - r3.x) * t + sway;
    const ly = r3.y + (r2.y - r3.y) * t + 8 * s;

    const halo = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18 * s);
    halo.addColorStop(0, `rgba(255, 209, 102, ${lanternGlowStrength})`);
    halo.addColorStop(1, 'rgba(244, 162, 97, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lx, ly, 18 * s, 0, Math.PI * 2);
    ctx.fill();

    // String
    ctx.strokeStyle = '#2B1E1A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r3.x + (r2.x - r3.x) * t, r3.y + (r2.y - r3.y) * t);
    ctx.lineTo(lx, ly - 4 * s);
    ctx.stroke();

    // Lantern body
    ctx.fillStyle = idx === 1 ? '#D95D39' : '#FFD166';
    ctx.beginPath();
    ctx.ellipse(lx, ly, 4.8 * s, 5.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7A3E1D';
    ctx.lineWidth = 0.8 * s;
    ctx.stroke();
  });

  // Menu Chalkboard A-frame on left front corner
  const boardPos = isoToScreen(-2.25, -0.55, m);
  ctx.fillStyle = '#6E4735';
  drawRoundedRect(ctx, boardPos.x - 14 * s, boardPos.y - 28 * s, 28 * s, 24 * s, 2.5 * s);
  ctx.fill();
  ctx.fillStyle = '#25322D';
  drawRoundedRect(ctx, boardPos.x - 12 * s, boardPos.y - 26 * s, 24 * s, 20 * s, 1.5 * s);
  ctx.fill();
  ctx.fillStyle = '#FFF8F0';
  ctx.font = `700 ${Math.max(5.5, Math.round(5.4 * s))}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('BÁNH MÌ', boardPos.x, boardPos.y - 20 * s);
  ctx.fillStyle = '#F4A261';
  ctx.fillText('CƠM NIÊU', boardPos.x, boardPos.y - 14 * s);
  ctx.fillStyle = '#A8D5BA';
  ctx.fillText('BÚN • CÀ PHÊ', boardPos.x, boardPos.y - 8 * s);
}

export function drawOwnerAnh(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  ownerState: OwnerSimState,
  timeSec: number
) {
  const s = m.scale;
  // Position Anh behind counter depending on state
  let gx = -0.35;
  let gy = -1.65;
  if (ownerState === 'MAKING_BANH_MI') {
    gx = -1.1;
  } else if (ownerState === 'COOKING_CLAYPOT') {
    gx = 0.45;
  } else if (ownerState === 'BRB_AWAY') {
    gx = -1.55;
    gy = -1.95;
  }

  const p = isoToScreen(gx, gy, m);
  const bob = ownerState === 'IDLE' ? Math.sin(timeSec * 2.5) * 1 * s : Math.sin(timeSec * 8) * 1.5 * s;

  if (ownerState !== 'BRB_AWAY') {
    // Body + Terracotta apron
    ctx.fillStyle = '#FFF8F0';
    drawRoundedRect(ctx, p.x - 6.5 * s, p.y - 36 * s + bob, 13 * s, 14 * s, 4 * s);
    ctx.fill();

    ctx.fillStyle = '#D95D39';
    drawRoundedRect(ctx, p.x - 5.2 * s, p.y - 33 * s + bob, 10.4 * s, 11 * s, 2 * s);
    ctx.fill();

    // Head
    ctx.fillStyle = '#F3C9A8';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 42 * s + bob, 6.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Dark hair & cute bun
    ctx.fillStyle = '#2B1E1A';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 44 * s + bob, 6.4 * s, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x, p.y - 50 * s + bob, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();

    // Name tag pill above Anh
    ctx.fillStyle = 'rgba(43,30,26,0.82)';
    drawRoundedRect(ctx, p.x - 13 * s, p.y - 62 * s, 26 * s, 9 * s, 4.5 * s);
    ctx.fill();
    ctx.fillStyle = '#FFF8F0';
    ctx.font = `700 ${Math.max(6, Math.round(6.5 * s))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Anh', p.x, p.y - 57.5 * s);
  } else {
    // Friendly "BRB 5m" mini sign on the counter
    const signP = isoToScreen(-0.35, -1.12, m);
    ctx.fillStyle = '#FFF8F0';
    drawRoundedRect(ctx, signP.x - 17 * s, signP.y - 39 * s, 34 * s, 14 * s, 3 * s);
    ctx.fill();
    ctx.strokeStyle = '#D95D39';
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = '#D95D39';
    ctx.font = `800 ${Math.max(6.5, Math.round(7.2 * s))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BRB 5m • QR', signP.x, signP.y - 32 * s);
  }
}

export function drawCustomerAgent(
  ctx: CanvasRenderingContext2D,
  c: SimCustomer,
  m: IsoMetrics,
  timeSec: number
) {
  const p = isoToScreen(c.gx, c.gy, m);
  const s = m.scale;
  const isWalking =
    c.state === 'WALKING_TO_QUEUE' ||
    c.state === 'WALKING_TO_QR' ||
    c.state === 'WALKING_TO_TABLE' ||
    c.state === 'LEAVING';
  const isSitting = c.state === 'SITTING_WAITING' || c.state === 'EATING';

  const walkBob = isWalking ? Math.abs(Math.sin(timeSec * 9 + c.gx * 2)) * 2.5 * s : 0;
  const sitOffset = isSitting ? 4 * s : 0;

  // Shadow
  ctx.fillStyle = 'rgba(43,30,26,0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 1 * s, 6.5 * s, 3.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  if (!isSitting) {
    ctx.fillStyle = '#3B302C';
    ctx.fillRect(p.x - 3.2 * s, p.y - 9 * s, 2.4 * s, 9 * s);
    ctx.fillRect(p.x + 0.8 * s, p.y - 9 * s, 2.4 * s, 9 * s);
  }

  // Torso
  ctx.fillStyle = c.shirtColor;
  drawRoundedRect(ctx, p.x - 5.8 * s, p.y - 21 * s + sitOffset - walkBob, 11.6 * s, 13 * s, 4 * s);
  ctx.fill();

  // Head
  ctx.fillStyle = c.skinColor;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 26 * s + sitOffset - walkBob, 5.2 * s, 0, Math.PI * 2);
  ctx.fill();

  // Hair or Desert Hat
  if (c.hasHat) {
    ctx.fillStyle = '#E6C28B';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 29 * s + sitOffset - walkBob, 7.8 * s, 2.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x, p.y - 30 * s + sitOffset - walkBob, 4.4 * s, Math.PI, 0);
    ctx.fill();
  } else {
    ctx.fillStyle = c.hairColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 27.5 * s + sitOffset - walkBob, 5.4 * s, Math.PI, 0);
    ctx.fill();
  }

  // Holding phone if USING_QR
  if (c.state === 'USING_QR') {
    ctx.fillStyle = '#2B1E1A';
    drawRoundedRect(ctx, p.x + 5 * s, p.y - 18 * s, 4 * s, 6.5 * s, 1 * s);
    ctx.fill();
    ctx.fillStyle = '#FFD166';
    ctx.fillRect(p.x + 5.7 * s, p.y - 17 * s, 2.6 * s, 4.2 * s);
  }

  // Speech bubble
  if (c.bubbleText && c.bubbleTimer > 0) {
    ctx.font = `600 ${Math.max(8, Math.round(8.2 * s))}px "Plus Jakarta Sans", sans-serif`;
    const metrics = ctx.measureText(c.bubbleText);
    const padX = 7 * s;
    const bw = Math.min(180 * s, metrics.width + padX * 2);
    const bh = 16 * s;
    const bx = Math.max(8, Math.min(m.width - bw - 8, p.x - bw / 2));
    const by = p.y - 49 * s + sitOffset - walkBob;

    ctx.fillStyle = 'rgba(255, 248, 240, 0.96)';
    drawRoundedRect(ctx, bx, by, bw, bh, 6 * s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 93, 57, 0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#2B1E1A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.bubbleText, bx + bw / 2, by + bh / 2, bw - 8 * s);
  }
}

export function drawStringLights(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  regime: WeatherRegime,
  timeSec: number
) {
  const s = m.scale;
  const pLeft = isoToScreen(-1.8, -0.9, m);
  const pPatio = isoToScreen(3.1, 1.0, m);

  const startX = pLeft.x;
  const startY = pLeft.y - 58 * s;
  const endX = pPatio.x;
  const endY = pPatio.y - 46 * s;

  // Pole at patio corner
  ctx.strokeStyle = '#5C3A2B';
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.moveTo(pPatio.x, pPatio.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Catenary wire
  const ctrlX = (startX + endX) * 0.5;
  const ctrlY = (startY + endY) * 0.5 + 18 * s;
  ctx.strokeStyle = 'rgba(43, 30, 26, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();

  // Warm bulbs
  const bulbs = 6;
  const glowAlpha = regime === 'COOL_EVENING' ? 0.85 : 0.45;
  for (let i = 1; i < bulbs; i++) {
    const t = i / bulbs;
    const x = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * ctrlX + t * t * endX;
    const y = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * ctrlY + t * t * endY;
    const flicker = 0.85 + 0.15 * Math.sin(timeSec * 3.5 + i * 1.4);

    ctx.fillStyle = `rgba(255, 209, 102, ${glowAlpha * flicker})`;
    ctx.beginPath();
    ctx.arc(x, y + 2 * s, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF6CC';
    ctx.beginPath();
    ctx.arc(x, y + 2 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawFloatingFeedbacks(
  ctx: CanvasRenderingContext2D,
  feedbacks: FloatingFeedback[],
  m: IsoMetrics
) {
  const s = m.scale;
  feedbacks.forEach((f) => {
    const progress = f.age / f.duration;
    const alpha = Math.max(0, 1 - Math.pow(progress, 1.5));
    const p = isoToScreen(f.gx, f.gy, m);
    const fy = p.y - 36 * s - progress * 28 * s;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${Math.round(11 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF8F0';
    ctx.fillText(f.text, p.x + 1, fy + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, fy);
    ctx.restore();
  });
}

export function drawSteamParticles(
  ctx: CanvasRenderingContext2D,
  particles: SteamParticle[],
  scale: number
) {
  particles.forEach((pt) => {
    const alpha = (1 - pt.age / pt.maxAge) * 0.55;
    ctx.fillStyle = `rgba(255, 250, 244, ${alpha})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * scale, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function drawMonsoonRain(
  ctx: CanvasRenderingContext2D,
  streaks: RainStreak[],
  width: number,
  height: number
) {
  ctx.strokeStyle = 'rgba(230, 240, 246, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  streaks.forEach((r) => {
    const x = r.x % width;
    const y = r.y % height;
    ctx.moveTo(x, y);
    ctx.lineTo(x - r.len * 0.45, y + r.len);
  });
  ctx.stroke();
}
