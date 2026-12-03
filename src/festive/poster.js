import { C, ledgeDiyaURL, loadImage } from './diya';

export const TAGLINE = 'LIGHT UP YOUR LOOK. CELEBRATE YOUR VISION.';
const SERIF = '"Bodoni Moda", Didot, Georgia, serif';
const SANS = 'Manrope, "Helvetica Neue", Arial, sans-serif';

/**
 * Step 1 – the photo: exactly what the user sees on the stage, minus the UI.
 * Mirrored camera frame + the rendered Three.js glasses + fireworks + diyas,
 * at up to 2.5x screen resolution.
 */
export async function composePhoto({ stage, video, glCanvas, fx, diyas }) {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const P = Math.max(1, Math.min(2.5, 1600 / Math.max(W, H)));
  const out = document.createElement('canvas');
  out.width = Math.round(W * P);
  out.height = Math.round(H * P);
  const ctx = out.getContext('2d');

  // object-fit: cover, mirrored — identical to the CSS of .stage-media
  const s = Math.max(W / video.videoWidth, H / video.videoHeight);
  const dw = video.videoWidth * s;
  const dh = video.videoHeight * s;
  const ox = (W - dw) / 2;
  const oy = (H - dh) / 2;
  ctx.save();
  ctx.scale(P, P);
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, ox, oy, dw, dh);
  ctx.drawImage(glCanvas, ox, oy, dw, dh); // the rendered 3D glasses
  ctx.restore();

  const sr = stage.getBoundingClientRect();
  const imgs = await Promise.all(diyas.map((d) => loadImage(ledgeDiyaURL(d.lit))));
  ctx.save();
  ctx.scale(P, P);
  diyas.forEach((d, i) => {
    const art = (d.el.querySelector('.diya-art') ?? d.el).getBoundingClientRect();
    const x = art.left - sr.left;
    const y = art.top - sr.top;
    if (d.lit) {
      const cx = x + art.width / 2;
      const cy = y + art.height * 0.4;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, art.width);
      g.addColorStop(0, 'rgba(242, 181, 74, 0.45)');
      g.addColorStop(1, 'rgba(242, 181, 74, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - art.width, cy - art.width, art.width * 2, art.width * 2);
    }
    ctx.drawImage(imgs[i], x, y, art.width, art.height);
  });
  ctx.restore();

  fx?.draw(ctx, P); // fireworks currently in the sky
  return out;
}

function spaced(ctx, text, x, y, spacing) {
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = `${spacing}px`;
    ctx.fillText(text, x, y);
    ctx.letterSpacing = '0px';
  } else ctx.fillText(text, x, y);
}

function sparkle(ctx, cx, cy, r) {
  const k = r * 0.18;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy);
  ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r);
  ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy);
  ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r);
  ctx.fill();
}

/**
 * Step 2 – a clean campaign poster: black card, LAWRENCE & MAYO wordmark,
 * "Festive Vision" in gold, the photo in a hairline gold frame, the tagline.
 */
export async function composePoster(photo, { styleName }) {
  try {
    await Promise.all([document.fonts.load(`italic 80px "Bodoni Moda"`), document.fonts.load(`700 20px Manrope`)]);
  } catch {
    /* system fonts */
  }
  const diya = await loadImage(ledgeDiyaURL(true));

  const aspect = photo.width / photo.height;
  const PW = aspect >= 1 ? 1500 : 1200;
  const m = Math.round(PW * 0.06);
  let FW = PW - 2 * m;
  let FH = FW / aspect;
  if (FH > PW * 1.3) {
    FH = PW * 1.3;
    FW = FH * aspect;
  }
  const headH = Math.round(PW * 0.17);
  const footH = Math.round(PW * 0.16);
  const PH = Math.round(m + headH + FH + footH + m * 0.6);

  const cv = document.createElement('canvas');
  cv.width = PW;
  cv.height = PH;
  const ctx = cv.getContext('2d');
  const cx = PW / 2;

  // background with a faint warm glow
  ctx.fillStyle = C.black;
  ctx.fillRect(0, 0, PW, PH);
  const glow = ctx.createRadialGradient(cx, PH * 0.35, 0, cx, PH * 0.35, PW * 0.9);
  glow.addColorStop(0, 'rgba(201, 164, 92, 0.10)');
  glow.addColorStop(1, 'rgba(201, 164, 92, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, PW, PH);

  // hairline outer frame
  ctx.strokeStyle = 'rgba(201, 164, 92, 0.55)';
  ctx.lineWidth = Math.max(1.5, PW * 0.0013);
  ctx.strokeRect(m * 0.4, m * 0.4, PW - m * 0.8, PH - m * 0.8);

  // masthead
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.ivory;
  ctx.font = `700 ${Math.round(PW * 0.02)}px ${SANS}`;
  spaced(ctx, 'LAWRENCE & MAYO', cx, m + headH * 0.3, PW * 0.012);
  ctx.fillStyle = C.gold;
  ctx.font = `italic 400 ${Math.round(PW * 0.07)}px ${SERIF}`;
  ctx.fillText('Festive Vision', cx, m + headH * 0.78);
  ctx.globalAlpha = 0.8;
  sparkle(ctx, cx - PW * 0.25, m + headH * 0.6, PW * 0.012);
  sparkle(ctx, cx + PW * 0.25, m + headH * 0.6, PW * 0.012);
  ctx.globalAlpha = 1;

  // photo in a thin gold frame
  const fx0 = (PW - FW) / 2;
  const fy0 = m + headH;
  ctx.drawImage(photo, fx0, fy0, FW, FH);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = Math.max(2, PW * 0.002);
  ctx.strokeRect(fx0 - PW * 0.008, fy0 - PW * 0.008, FW + PW * 0.016, FH + PW * 0.016);

  // footer
  const fy = fy0 + FH + PW * 0.008;
  const ds = PW * 0.045;
  ctx.drawImage(diya, cx - ds / 2, fy + footH * 0.12, ds, ds * (165 / 180));
  ctx.fillStyle = C.ivory;
  let ts = Math.round(PW * 0.022);
  ctx.font = `700 ${ts}px ${SANS}`;
  while (ctx.measureText(TAGLINE).width + TAGLINE.length * PW * 0.006 > FW && ts > 10) {
    ts -= 1;
    ctx.font = `700 ${ts}px ${SANS}`;
  }
  spaced(ctx, TAGLINE, cx, fy + footH * 0.62, PW * 0.006);

  ctx.fillStyle = 'rgba(245, 239, 228, 0.55)';
  ctx.font = `600 ${Math.round(PW * 0.012)}px ${SANS}`;
  ctx.textAlign = 'left';
  spaced(ctx, `STYLE · ${(styleName || '').toUpperCase()}`, fx0, fy + footH * 0.9, PW * 0.004);
  ctx.textAlign = 'right';
  spaced(ctx, 'DIWALI EDITION', fx0 + FW, fy + footH * 0.9, PW * 0.004);

  return cv;
}
