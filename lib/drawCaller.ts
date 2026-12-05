"use client";

export interface CallerState {
  kind: "officer" | "family";
  talking: boolean;
  glitch: boolean;
  waving: boolean;
  /** Reduced motion: the glitch changes a few times a second instead of on every frame. */
  calm?: boolean;
}

/*
 * Flat-vector figures: no outlines, every form lit by one key light from the top left
 * (a violet-tinted shade crescent on the far side and a soft highlight toward the light).
 */

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const TAU = Math.PI * 2;
const LIGHT = { x: -0.55, y: -0.83 };

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, k: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
}
const shd = (c: string, k = 0.3) => mix(c, "#1A0F3C", k);
const hil = (c: string, k = 0.3) => mix(c, "#FFFFFF", k);

/** Smooth path through points (Catmull-Rom). */
function spline(ctx: Ctx, pts: Pt[], closed = true) {
  const n = pts.length;
  const P = (i: number) => pts[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
  if (closed) ctx.closePath();
}

function capsulePath(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, r0: number, r1: number) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const nx = -Math.sin(a), ny = Math.cos(a);
  ctx.beginPath();
  ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
  ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
  ctx.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2, true);
  ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
  ctx.arc(x0, y0, r0, a - Math.PI / 2, a + Math.PI / 2, true);
  ctx.closePath();
}

/** Shade the part of `path` the light doesn't reach, then add a soft highlight toward the light. */
function shade(ctx: Ctx, path: () => void, cx: number, cy: number, R: number, col: string, k = 0.42) {
  ctx.save();
  path();
  ctx.clip();
  ctx.beginPath();
  ctx.rect(cx - R * 4, cy - R * 4, R * 8, R * 8);
  ctx.arc(cx + LIGHT.x * R * k, cy + LIGHT.y * R * k, R * 1.02, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill("evenodd");
  const hx = cx + LIGHT.x * R * 0.45, hy = cy + LIGHT.y * R * 0.45;
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.8);
  g.addColorStop(0, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
  ctx.restore();
}

/** Filled, shaded form. */
function form(ctx: Ctx, path: () => void, col: string, cx: number, cy: number, R: number, k = 0.42) {
  path();
  ctx.fillStyle = col;
  ctx.fill();
  shade(ctx, path, cx, cy, R, shd(col), k);
}
const ball = (ctx: Ctx, x: number, y: number, r: number, col: string) =>
  form(ctx, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }, col, x, y, r);

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function glow(ctx: Ctx, x: number, y: number, r: number, col: string, a: number) {
  const [R, G, B] = rgb(col);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${R},${G},${B},${a})`);
  g.addColorStop(1, `rgba(${R},${G},${B},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------- sets ----------

function officeSet(ctx: Ctx, w: number, h: number, t: number) {
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, "#22325e");
  wall.addColorStop(1, "#111a36");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  // panelled lower wall
  ctx.fillStyle = "#18244a";
  ctx.fillRect(0, h * 0.56, w, h * 0.44);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let x = w * 0.08; x < w; x += w * 0.21) ctx.fillRect(x, h * 0.58, w * 0.17, h * 0.3);
  glow(ctx, w * 0.5, h * 0.36, w * 0.75, "#5a7bd8", 0.28);

  // emblem plate (generic, staged prop)
  const ex = w * 0.13, ey = h * 0.12, er = w * 0.08;
  ball(ctx, ex, ey, er, "#d4a640");
  ctx.beginPath();
  ctx.arc(ex, ey, er * 0.74, 0, TAU);
  ctx.fillStyle = "#1d2b55";
  ctx.fill();
  ctx.strokeStyle = "#d4a640";
  ctx.lineWidth = Math.max(1, er * 0.05);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(a) * er * 0.12, ey + Math.sin(a) * er * 0.12);
    ctx.lineTo(ex + Math.cos(a) * er * 0.6, ey + Math.sin(a) * er * 0.6);
    ctx.stroke();
  }
  ball(ctx, ex, ey, er * 0.16, "#e8c060");

  // waving flag on a pole
  const px = w * 0.92, fy = h * 0.07, fh = h * 0.11, fl = w * 0.17;
  capsulePath(ctx, px, h * 0.035, px, h * 0.5, w * 0.012, w * 0.012);
  ctx.fillStyle = "#a8925c";
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(px - w * 0.008, h * 0.04, w * 0.005, h * 0.45);
  ball(ctx, px, h * 0.035, w * 0.018, "#d9b45a");
  const bands = ["#ff9933", "#f4f1ea", "#138808"];
  bands.forEach((col, i) => {
    const y0 = fy + (fh / 3) * i, y1 = y0 + fh / 3;
    const wave = (x: number, y: number) => y + Math.sin((px - x) / (w * 0.07) - t / 380) * (px - x) * 0.06;
    ctx.beginPath();
    ctx.moveTo(px, y0);
    for (let x = px; x >= px - fl; x -= 4) ctx.lineTo(x, wave(x, y0));
    for (let x = px - fl; x <= px; x += 4) ctx.lineTo(x, wave(x, y1));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  });
  const cxF = px - fl / 2;
  const cyF = fy + fh / 2 + Math.sin(fl / 2 / (w * 0.07) - t / 380) * (fl / 2) * 0.06;
  ctx.strokeStyle = "#1d2b8a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cxF, cyF, fh * 0.13, 0, TAU);
  ctx.stroke();
  // shade on the flag's folds
  ctx.fillStyle = "rgba(26,15,60,0.18)";
  for (let x = px - fl; x < px; x += 6) {
    const k = Math.sin((px - x) / (w * 0.07) - t / 380);
    if (k < -0.3) ctx.fillRect(x, fy + (px - x) * 0.06 * k, 6, fh);
  }

  // plaque
  rrect(ctx, w * 0.1, h * 0.212, w * 0.8, h * 0.05, 8);
  ctx.fillStyle = "#0c1430";
  ctx.fill();
  ctx.fillStyle = "#e3bd5c";
  ctx.font = `800 ${Math.round(w * 0.042)}px -apple-system, "Inter", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CYBER CRIME HEADQUARTERS", w * 0.5, h * 0.237);
}

function officeDesk(ctx: Ctx, w: number, h: number) {
  const top = h * 0.865;
  ctx.fillStyle = "#5b3420";
  ctx.fillRect(0, top, w, h - top);
  ctx.fillStyle = "#7a4a2c";
  ctx.fillRect(0, top, w, h * 0.014);
  ctx.strokeStyle = "rgba(26,15,60,0.25)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const y = top + h * 0.03 + i * h * 0.018;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.3, y - 3, w * 0.6, y + 4, w, y - 1);
    ctx.stroke();
  }
  // nameplate
  ctx.beginPath();
  ctx.moveTo(w * 0.24, top + h * 0.002);
  ctx.lineTo(w * 0.62, top + h * 0.002);
  ctx.lineTo(w * 0.6, top - h * 0.042);
  ctx.lineTo(w * 0.26, top - h * 0.042);
  ctx.closePath();
  ctx.fillStyle = "#16182e";
  ctx.fill();
  ctx.fillStyle = "#e3bd5c";
  ctx.font = `700 ${Math.round(w * 0.033)}px -apple-system, "Inter", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("INSP. R. VERMA", w * 0.43, top - h * 0.02);
  // file stack
  [["#c9b37a", 0], ["#e8dcc0", 1], ["#b84a3a", 2]].forEach(([col, i]) => {
    const n = i as number;
    rrect(ctx, w * 0.7 + n * 2, top - h * 0.014 * (n + 1), w * 0.22, h * 0.014, 3);
    ctx.fillStyle = col as string;
    ctx.fill();
  });
}

function livingRoomSet(ctx: Ctx, w: number, h: number, t: number) {
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, "#f7dcbc");
  wall.addColorStop(1, "#e2b48a");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.7, h * 0.18, w * 0.7, "#fff2d6", 0.55);

  // window
  const wx = w * 0.55, wy = h * 0.06, ww = w * 0.38, wh = h * 0.24;
  rrect(ctx, wx - 6, wy - 6, ww + 12, wh + 12, 8);
  ctx.fillStyle = "#fbf6ee";
  ctx.fill();
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, "#7cc4f0");
  sky.addColorStop(1, "#d6eefb");
  rrect(ctx, wx, wy, ww, wh, 4);
  ctx.fillStyle = sky;
  ctx.fill();
  ctx.save();
  ctx.clip();
  glow(ctx, wx + ww * 0.78, wy + wh * 0.25, ww * 0.35, "#fff6c4", 0.9);
  const cx = wx + ((t / 120) % (ww + 80)) - 40;
  for (const [dx, dy, r] of [[0, 0, 14], [14, -6, 18], [30, 0, 13]]) {
    ctx.beginPath();
    ctx.arc(cx + dx, wy + wh * 0.45 + dy, r, 0, TAU);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }
  ctx.fillStyle = "#8fc79a";
  ctx.beginPath();
  ctx.ellipse(wx + ww * 0.3, wy + wh, ww * 0.5, wh * 0.18, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#fbf6ee";
  ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
  // curtain: a panel hanging at the left of the window, with soft folds
  const sw = Math.sin(t / 1400) * 3;
  const cw = ww * 0.22, cxl = wx - cw * 0.55;
  const curtain = () => {
    ctx.beginPath();
    ctx.moveTo(cxl, wy - 12);
    ctx.lineTo(cxl + cw, wy - 12);
    ctx.quadraticCurveTo(cxl + cw * 0.7 + sw, wy + wh * 0.6, cxl + cw * 0.9 + sw, wy + wh + 18);
    ctx.lineTo(cxl - 4 + sw, wy + wh + 18);
    ctx.closePath();
  };
  form(ctx, curtain, "#e0705a", cxl + cw / 2, wy + wh / 2, wh * 0.5, 0.2);
  ctx.strokeStyle = shd("#e0705a", 0.25);
  ctx.lineWidth = 2;
  for (const k of [0.33, 0.66]) {
    ctx.beginPath();
    ctx.moveTo(cxl + cw * k, wy - 8);
    ctx.quadraticCurveTo(cxl + cw * k * 0.8 + sw, wy + wh * 0.6, cxl + cw * k * 0.9 + sw, wy + wh + 14);
    ctx.stroke();
  }
  ctx.fillStyle = "#8a6a4a";
  ctx.fillRect(wx - cw * 0.7, wy - 16, ww + cw, 5);

  // framed picture
  rrect(ctx, w * 0.07, h * 0.09, w * 0.24, h * 0.13, 6);
  ctx.fillStyle = "#6b4a32";
  ctx.fill();
  rrect(ctx, w * 0.09, h * 0.1, w * 0.2, h * 0.11, 3);
  ctx.fillStyle = "#cfe7ef";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.09, h * 0.21);
  ctx.lineTo(w * 0.16, h * 0.14);
  ctx.lineTo(w * 0.21, h * 0.18);
  ctx.lineTo(w * 0.25, h * 0.15);
  ctx.lineTo(w * 0.29, h * 0.21);
  ctx.closePath();
  ctx.fillStyle = "#5c9b6e";
  ctx.fill();

  // plant
  const potX = w * 0.11, potY = h * 0.6;
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.32 + Math.sin(t / 1100 + i) * 0.04;
    const len = w * (0.13 + (i % 3) * 0.03);
    const lx = potX + Math.cos(a) * len * 0.6, ly = potY + Math.sin(a) * len * 0.6;
    const col = i % 2 ? "#3f9a5a" : "#2f7d48";
    form(ctx, () => { ctx.beginPath(); ctx.ellipse(lx, ly, len * 0.5, len * 0.16, a, 0, TAU); }, col, lx, ly, len * 0.5, 0.3);
  }
  ctx.beginPath();
  ctx.moveTo(potX - w * 0.07, potY);
  ctx.lineTo(potX + w * 0.07, potY);
  ctx.lineTo(potX + w * 0.05, potY + h * 0.07);
  ctx.lineTo(potX - w * 0.05, potY + h * 0.07);
  ctx.closePath();
  ctx.fillStyle = "#c7653f";
  ctx.fill();

  // sofa back behind the shoulders
  const sofa = () => rrect(ctx, -w * 0.05, h * 0.6, w * 1.1, h * 0.5, 36);
  form(ctx, sofa, "#5f72c4", w * 0.5, h * 0.75, w * 0.6, 0.3);
}

// ---------- figure ----------

interface Look {
  skin: string;
  top: string;
  width: number; // shoulder half-width in head radii
}

function figure(ctx: Ctx, w: number, h: number, t: number, s: CallerState) {
  const officer = s.kind === "officer";
  const look: Look = officer
    ? { skin: "#b9804f", top: "#b49a5c", width: 2.1 }
    : { skin: "#c98f62", top: "#2b7de9", width: 1.85 };
  const R = w * 0.165;
  const breathe = Math.sin(t / 900) * R * 0.025;
  const sway = Math.sin(t / 1300) * R * 0.06;
  const cx = w / 2;
  const headY = h * 0.4 + breathe;
  const hx = cx + sway;
  const shY = headY + R * 1.55;
  const { skin, top } = look;
  const W_ = look.width;

  // torso: one silhouette through neck base, shoulders and sides
  const torso: Pt[] = [
    [cx - R * 0.38, shY - R * 0.36], [cx + R * 0.38, shY - R * 0.36],
    [cx + R * (W_ - 0.5), shY - R * 0.12], [cx + R * W_, shY + R * 0.55],
    [cx + R * (W_ + 0.1), h * 0.85], [cx + R * (W_ + 0.15), h + 40],
    [cx - R * (W_ + 0.15), h + 40], [cx - R * (W_ + 0.1), h * 0.85],
    [cx - R * W_, shY + R * 0.55], [cx - R * (W_ - 0.5), shY - R * 0.12],
  ];
  const torsoPath = () => spline(ctx, torso);
  torsoPath();
  ctx.fillStyle = top;
  ctx.fill();
  // shade crescent down the side away from the light (the torso is taller than wide, so use an ellipse)
  ctx.save();
  torsoPath();
  ctx.clip();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.ellipse(cx - R * 0.5, shY + R * 3.6, R * (W_ + 0.05), R * 4.5, 0, 0, TAU);
  ctx.fillStyle = shd(top, 0.3);
  ctx.fill("evenodd");
  ctx.restore();

  // neck + chin occlusion
  const neck = () => capsulePath(ctx, hx * 0.6 + cx * 0.4, headY + R * 0.6, cx, shY - R * 0.1, R * 0.32, R * 0.36);
  form(ctx, neck, skin, cx, shY - R * 0.4, R * 0.5, 0.5);

  if (officer) {
    // open collar
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.34, shY - R * 0.32);
    ctx.lineTo(cx + R * 0.34, shY - R * 0.32);
    ctx.lineTo(cx, shY + R * 0.55);
    ctx.closePath();
    ctx.fillStyle = shd(skin, 0.12);
    ctx.fill();
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sd * R * 0.42, shY - R * 0.4);
      ctx.lineTo(cx + sd * R * 0.04, shY + R * 0.62);
      ctx.lineTo(cx + sd * R * 0.8, shY + R * 0.32);
      ctx.closePath();
      ctx.fillStyle = sd < 0 ? hil(top, 0.1) : shd(top, 0.12);
      ctx.fill();
    }
    // placket + brass buttons
    ctx.fillStyle = shd(top, 0.18);
    ctx.fillRect(cx - 1.5, shY + R * 0.6, 3, h);
    for (const k of [0.9, 1.4, 1.9]) ball(ctx, cx, shY + R * k, R * 0.06, "#d9b45a");
    // pockets with flaps
    for (const sd of [-1, 1]) {
      const px = cx + sd * R * 1.05, py = shY + R * 0.85;
      rrect(ctx, px - R * 0.4, py, R * 0.8, R * 0.72, R * 0.1);
      ctx.fillStyle = shd(top, 0.07);
      ctx.fill();
      rrect(ctx, px - R * 0.43, py - R * 0.04, R * 0.86, R * 0.22, R * 0.08);
      ctx.fillStyle = shd(top, 0.2);
      ctx.fill();
      ball(ctx, px, py + R * 0.1, R * 0.045, "#d9b45a");
    }
    // name tag and badge
    rrect(ctx, cx + R * 0.72, shY + R * 0.55, R * 0.66, R * 0.18, 2);
    ctx.fillStyle = "#1b1f3a";
    ctx.fill();
    ctx.fillStyle = "#f4f1ea";
    ctx.font = `700 ${Math.round(R * 0.12)}px -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("R. VERMA", cx + R * 1.05, shY + R * 0.645);
    ball(ctx, cx - R * 1.05, shY + R * 0.6, R * 0.13, "#d9b45a");
    // lanyard
    ctx.strokeStyle = "#8a2533";
    ctx.lineWidth = R * 0.06;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - R * 1.55, shY + R * 0.05);
    ctx.quadraticCurveTo(cx - R * 1.6, shY + R * 0.7, cx - R * 1.32, shY + R * 0.95);
    ctx.stroke();
    // epaulettes with pips
    for (const sd of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + sd * R * 1.45, shY + R * 0.02);
      ctx.rotate(sd * 0.22);
      rrect(ctx, -R * 0.42, -R * 0.11, R * 0.84, R * 0.22, R * 0.1);
      ctx.fillStyle = shd(top, 0.22);
      ctx.fill();
      for (const k of [-0.2, 0.05, 0.3]) ball(ctx, sd * k * R, 0, R * 0.05, "#e3bd5c");
      ctx.restore();
    }
  } else {
    // crew neck and a small print
    ctx.beginPath();
    ctx.ellipse(cx, shY - R * 0.3, R * 0.45, R * 0.24, 0, 0, Math.PI);
    ctx.fillStyle = shd(skin, 0.1);
    ctx.fill();
    ctx.strokeStyle = shd(top, 0.25);
    ctx.lineWidth = R * 0.08;
    ctx.beginPath();
    ctx.ellipse(cx, shY - R * 0.3, R * 0.48, R * 0.27, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ball(ctx, cx + R * 0.75, shY + R * 0.75, R * 0.2, "#ffd244");
    // sleeve seams
    ctx.strokeStyle = shd(top, 0.2);
    ctx.lineWidth = R * 0.04;
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sd * R * 1.35, shY - R * 0.1);
      ctx.quadraticCurveTo(cx + sd * R * 1.2, shY + R * 0.6, cx + sd * R * 1.45, shY + R * 1.3);
      ctx.stroke();
    }
  }

  // ears, head, chin occlusion
  for (const sd of [-1, 1]) ball(ctx, hx + sd * R * 0.97, headY + R * 0.1, R * 0.2, skin);
  const head = () => { ctx.beginPath(); ctx.ellipse(hx, headY, R * 0.95, R * 1.04, 0, 0, TAU); };
  form(ctx, head, skin, hx, headY, R, 0.4);

  // hair
  const hair = officer ? "#1e1530" : "#2a1a14";
  if (officer) {
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(hx + sd * R * 0.86, headY - R * 0.28, R * 0.14, R * 0.3, sd * 0.15, 0, TAU);
      ctx.fillStyle = hair;
      ctx.fill();
    }
  } else {
    const hairPath = () => {
      ctx.beginPath();
      ctx.arc(hx, headY - R * 0.05, R * 1.04, Math.PI * 1.02, Math.PI * 1.98);
      const pts: Pt[] = [
        [hx + R * 1.03, headY - R * 0.12], [hx + R * 0.72, headY - R * 0.42],
        [hx + R * 0.28, headY - R * 0.5], [hx - R * 0.16, headY - R * 0.4],
        [hx - R * 0.6, headY - R * 0.56], [hx - R * 1.03, headY - R * 0.1],
      ];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + R * 0.12, x1, y1);
      }
      ctx.closePath();
    };
    form(ctx, hairPath, hair, hx, headY - R * 0.4, R, 0.35);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = R * 0.06;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(hx, headY - R * 0.05, R * 0.86, Math.PI * 1.25, Math.PI * 1.45);
    ctx.stroke();
  }

  // face
  const period = officer ? 3.9 : 3.3;
  const ph = (t / 1000) % period;
  const blink = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
  const eyeY = headY + R * 0.04;
  for (const sd of [-1, 1]) {
    const ex = hx + sd * R * 0.36;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, R * 0.1, R * 0.125 * (1 - blink * 0.9), 0, 0, TAU);
    ctx.fillStyle = "#1b1440";
    ctx.fill();
    if (blink < 0.5) {
      ctx.beginPath();
      ctx.arc(ex - R * 0.035, eyeY - R * 0.045, R * 0.032, 0, TAU);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    // brows: officer stern (angled down to the middle), son relaxed and raised
    ctx.strokeStyle = shd(hair, 0.05);
    ctx.lineCap = "round";
    ctx.lineWidth = R * (officer ? 0.1 : 0.07);
    ctx.beginPath();
    if (officer) {
      ctx.moveTo(ex + sd * R * 0.17, eyeY - R * 0.3);
      ctx.lineTo(ex - sd * R * 0.16, eyeY - R * 0.19);
    } else {
      ctx.arc(ex, eyeY - R * 0.12, R * 0.17, Math.PI * 1.2, Math.PI * 1.8);
    }
    ctx.stroke();
  }
  // nose
  ctx.beginPath();
  ctx.ellipse(hx + R * 0.04, headY + R * 0.3, R * 0.1, R * 0.075, 0, 0, TAU);
  ctx.fillStyle = shd(skin, 0.2);
  ctx.fill();
  // blush (son)
  if (!officer) {
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(hx + sd * R * 0.55, headY + R * 0.38, R * 0.14, R * 0.07, 0, 0, TAU);
      ctx.fillStyle = "rgba(237,75,164,0.18)";
      ctx.fill();
    }
  }
  // mouth
  const my = headY + R * 0.58;
  const open = s.talking ? Math.abs(Math.sin(t / 95)) * (0.6 + 0.4 * Math.abs(Math.sin(t / 233))) : 0;
  if (open > 0.12) {
    ctx.beginPath();
    ctx.ellipse(hx, my, R * (officer ? 0.2 : 0.22), R * (0.03 + 0.13 * open), 0, 0, TAU);
    ctx.fillStyle = "#5a1e3a";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx, my + R * 0.07 * open, R * 0.11, R * 0.04 * open, 0, 0, TAU);
    ctx.fillStyle = "#f27a9a";
    ctx.fill();
  } else {
    ctx.strokeStyle = "#5a1e3a";
    ctx.lineWidth = R * 0.06;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hx - R * 0.2, my);
    ctx.quadraticCurveTo(hx, my + (officer ? -R * 0.05 : R * 0.16), hx + R * 0.2, my);
    ctx.stroke();
  }
  if (officer) {
    // thick moustache over the lip
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(hx + sd * R * 0.16, headY + R * 0.45, R * 0.2, R * 0.08, sd * -0.22, 0, TAU);
      ctx.fillStyle = hair;
      ctx.fill();
    }
    officerCap(ctx, hx, headY, R);
  }
}

function officerCap(ctx: Ctx, hx: number, headY: number, R: number) {
  const crown = () => spline(ctx, [
    [hx - R * 1.04, headY - R * 0.55], [hx - R * 1.28, headY - R * 1.12],
    [hx - R * 0.5, headY - R * 1.42], [hx + R * 0.5, headY - R * 1.42],
    [hx + R * 1.28, headY - R * 1.12], [hx + R * 1.04, headY - R * 0.55],
    [hx, headY - R * 0.5],
  ]);
  form(ctx, crown, "#8f7744", hx, headY - R * 0.95, R * 1.2, 0.35);
  rrect(ctx, hx - R * 1.06, headY - R * 0.8, R * 2.12, R * 0.3, R * 0.1);
  ctx.fillStyle = "#26243c";
  ctx.fill();
  ball(ctx, hx, headY - R * 0.82, R * 0.2, "#d9b45a");
  ctx.fillStyle = "#26243c";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 ? R * 0.05 : R * 0.12;
    ctx.lineTo(hx + Math.cos(a) * r, headY - R * 0.82 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  // glossy visor
  ctx.beginPath();
  ctx.ellipse(hx, headY - R * 0.48, R * 1.0, R * 0.17, 0, 0, Math.PI);
  ctx.fillStyle = "#17152a";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = R * 0.035;
  ctx.beginPath();
  ctx.ellipse(hx, headY - R * 0.47, R * 0.78, R * 0.1, 0, Math.PI * 0.6, Math.PI * 0.9);
  ctx.stroke();
}

/** A raised forearm with an open hand, waving across the face. */
function wavingHand(ctx: Ctx, w: number, h: number, t: number, s: CallerState) {
  const officer = s.kind === "officer";
  const skin = officer ? "#b9804f" : "#c98f62";
  const sleeve = officer ? "#b49a5c" : skin;
  const R = w * 0.165;
  const hx = w / 2 + Math.sin(t / 300) * w * 0.25;
  const hy = h * 0.4 + R * 0.25;
  const tilt = Math.sin(t / 300) * 0.25;
  const ex = hx + R * 0.9, ey = h * 0.78;
  form(ctx, () => capsulePath(ctx, ex, ey, hx + R * 0.05, hy + R * 0.7, R * 0.34, R * 0.25), sleeve, (ex + hx) / 2, (ey + hy) / 2, R * 1.2, 0.3);
  if (officer) {
    form(ctx, () => capsulePath(ctx, hx + R * 0.1, hy + R * 0.72, hx + R * 0.05, hy + R * 0.55, R * 0.22, R * 0.2), skin, hx, hy + R * 0.6, R * 0.3);
  }
  ctx.save();
  ctx.translate(hx, hy + R * 0.15);
  ctx.rotate(tilt);
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * R * 0.17;
    const a = (i - 1.5) * 0.12;
    const len = R * (i === 0 || i === 3 ? 0.42 : 0.5);
    form(ctx, () => capsulePath(ctx, fx, -R * 0.1, fx + Math.sin(a) * len, -R * 0.1 - Math.cos(a) * len, R * 0.085, R * 0.075), skin, fx, -R * 0.35, R * 0.3, 0.3);
  }
  form(ctx, () => capsulePath(ctx, -R * 0.28, R * 0.22, -R * 0.55, -R * 0.08, R * 0.1, R * 0.085), skin, -R * 0.4, R * 0.1, R * 0.3, 0.3);
  const palm = () => rrect(ctx, -R * 0.34, -R * 0.18, R * 0.68, R * 0.62, [R * 0.15, R * 0.15, R * 0.28, R * 0.28]);
  form(ctx, palm, skin, 0, R * 0.12, R * 0.45, 0.35);
  ctx.restore();
}

/** Draws the simulated video caller for Demo mode on a canvas. t is time in ms. */
export function drawCaller(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, s: CallerState) {
  ctx.save();
  if (s.kind === "officer") officeSet(ctx, w, h, t);
  else livingRoomSet(ctx, w, h, t);
  figure(ctx, w, h, t, s);
  if (s.kind === "officer") officeDesk(ctx, w, h);
  if (s.waving) wavingHand(ctx, w, h, t, s);

  // camera vignette
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  v.addColorStop(0, "rgba(4,2,20,0)");
  v.addColorStop(1, "rgba(4,2,20,0.45)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Deepfake-style breakdown: slices tear sideways, colour channels split
  if (s.glitch) {
    const rand = s.calm ? seededRandom(Math.floor(t / 400)) : Math.random;
    const headY = h * 0.4, headR = w * 0.165, cx = w / 2;
    for (let i = 0; i < 7; i++) {
      const y = rand() * h;
      const sliceH = 6 + rand() * 30;
      const dx = (rand() - 0.5) * w * 0.25;
      ctx.drawImage(ctx.canvas, 0, y, w, sliceH, dx, y, w, sliceH);
    }
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(cx - headR + rand() * 10, headY - headR, headR * 2, headR * 2);
    ctx.fillStyle = "#00ffff";
    ctx.fillRect(cx - headR - rand() * 10, headY - headR, headR * 2, headR * 2);
    ctx.globalAlpha = 1;
  }
}

/** Small deterministic PRNG (mulberry32): the same seed gives the same glitch pattern. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
