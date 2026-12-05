"use client";

export interface CallerState {
  kind: "officer" | "family";
  talking: boolean;
  glitch: boolean;
  waving: boolean;
}

/** Draws the simulated video caller for Demo mode on a canvas. t is time in ms. */
export function drawCaller(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, s: CallerState) {
  const officer = s.kind === "officer";

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (officer) {
    bg.addColorStop(0, "#1e3a5f");
    bg.addColorStop(1, "#0f1f33");
  } else {
    bg.addColorStop(0, "#f3d9b1");
    bg.addColorStop(1, "#c89f74");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (officer) {
    // Staged "police station" backdrop: emblem + banner + flag stripes
    ctx.fillStyle = "#ff9933";
    ctx.fillRect(w * 0.78, h * 0.06, w * 0.16, h * 0.03);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(w * 0.78, h * 0.09, w * 0.16, h * 0.03);
    ctx.fillStyle = "#138808";
    ctx.fillRect(w * 0.78, h * 0.12, w * 0.16, h * 0.03);
    ctx.beginPath();
    ctx.arc(w * 0.18, h * 0.12, w * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = "#c9a227";
    ctx.fill();
    ctx.fillStyle = "#1e3a5f";
    ctx.font = `bold ${Math.round(w * 0.06)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("CBI", w * 0.18, h * 0.135);
    ctx.fillStyle = "#e5e7eb";
    ctx.font = `bold ${Math.round(w * 0.045)}px sans-serif`;
    ctx.fillText("CYBER CRIME HEADQUARTERS", w * 0.5, h * 0.25);
  } else {
    // Living room: window and a plant
    ctx.fillStyle = "#bfe3f5";
    ctx.fillRect(w * 0.62, h * 0.08, w * 0.3, h * 0.2);
    ctx.fillStyle = "#3f7d3a";
    ctx.beginPath();
    ctx.arc(w * 0.12, h * 0.55, w * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = w / 2;
  const headY = h * 0.45;
  const headR = w * 0.15;

  // Body
  ctx.fillStyle = officer ? "#8b7d4b" : "#2563eb";
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.32, h);
  ctx.lineTo(cx - w * 0.22, headY + headR * 1.3);
  ctx.lineTo(cx + w * 0.22, headY + headR * 1.3);
  ctx.lineTo(cx + w * 0.32, h);
  ctx.fill();
  if (officer) {
    ctx.fillStyle = "#c9a227";
    ctx.fillRect(cx - w * 0.2, headY + headR * 1.6, w * 0.07, w * 0.04);
    ctx.fillRect(cx + w * 0.13, headY + headR * 1.6, w * 0.07, w * 0.04);
  }

  // Head (gently sways)
  const sway = Math.sin(t / 700) * w * 0.01;
  ctx.fillStyle = "#c68642";
  ctx.beginPath();
  ctx.arc(cx + sway, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Hair or cap
  if (officer) {
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(cx + sway - headR * 1.1, headY - headR * 1.15, headR * 2.2, headR * 0.55);
    ctx.fillStyle = "#c9a227";
    ctx.fillRect(cx + sway - headR * 0.15, headY - headR * 1.05, headR * 0.3, headR * 0.3);
  } else {
    ctx.fillStyle = "#2b1d14";
    ctx.beginPath();
    ctx.arc(cx + sway, headY - headR * 0.35, headR * 0.95, Math.PI, 0);
    ctx.fill();
  }

  // Eyes and mouth
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(cx + sway - headR * 0.38, headY - headR * 0.05, headR * 0.09, 0, Math.PI * 2);
  ctx.arc(cx + sway + headR * 0.38, headY - headR * 0.05, headR * 0.09, 0, Math.PI * 2);
  ctx.fill();
  const mouthOpen = s.talking ? Math.abs(Math.sin(t / 90)) * headR * 0.18 : headR * 0.03;
  ctx.fillStyle = "#7f1d1d";
  ctx.fillRect(cx + sway - headR * 0.3, headY + headR * 0.4, headR * 0.6, mouthOpen + 2);

  // Waving hand crossing the face
  if (s.waving) {
    const handX = cx + Math.sin(t / 300) * w * 0.25;
    ctx.fillStyle = "#c68642";
    ctx.beginPath();
    ctx.ellipse(handX, headY + headR * 0.2, headR * 0.45, headR * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deepfake-style breakdown: slices tear sideways, colour channels split
  if (s.glitch) {
    for (let i = 0; i < 7; i++) {
      const y = Math.random() * h;
      const sliceH = 6 + Math.random() * 30;
      const dx = (Math.random() - 0.5) * w * 0.25;
      ctx.drawImage(ctx.canvas, 0, y, w, sliceH, dx, y, w, sliceH);
    }
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(cx - headR + Math.random() * 10, headY - headR, headR * 2, headR * 2);
    ctx.fillStyle = "#00ffff";
    ctx.fillRect(cx - headR - Math.random() * 10, headY - headR, headR * 2, headR * 2);
    ctx.globalAlpha = 1;
  }
}
