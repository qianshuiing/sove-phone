export function drawCircularUserAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  pulsePhase = 0
): void {
  ctx.save();
  ctx.translate(x, y);

  // Subtle ambient shadow beneath circular avatar badge
  ctx.fillStyle = 'rgba(30, 40, 50, 0.28)';
  ctx.beginPath();
  ctx.arc(1.5, 2.5, radius + 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Gentle breathing outer halo ring
  const ringAlpha = 0.25 + 0.15 * Math.sin(pulsePhase * 3);
  ctx.strokeStyle = `rgba(75, 98, 119, ${ringAlpha})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 3.5, 0, Math.PI * 2);
  ctx.stroke();

  // Outer ivory frame + slate ring
  ctx.fillStyle = '#FBF8F2';
  ctx.strokeStyle = '#4B6277';
  ctx.lineWidth = Math.max(1.6, radius * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner pale slate-blue avatar backdrop clipped to circle
  const innerR = radius * 0.82;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.fillStyle = '#E6EDF3';
  ctx.fill();
  ctx.clip();

  // Minimalist blank demo user silhouette (head + shoulders)
  ctx.fillStyle = '#6E859B';
  ctx.beginPath();
  ctx.arc(0, -innerR * 0.2, innerR * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(0, innerR * 0.68, innerR * 0.66, innerR * 0.52, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}
