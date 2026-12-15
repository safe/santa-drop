// Santa's sleigh + one reindeer, drawn from flat shapes. (x, y) is the sleigh body centre.
import { roundRect } from '../util.js';

export function createSleigh(x, y) {
  return { x, y, prevX: x, prevY: y, targetY: y, vy: 0, bonkTimer: 0 };
}

export function drawSleigh(ctx, x, y, tilt, time, theme) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // reins
  ctx.strokeStyle = theme.gold; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(12, -6); ctx.quadraticCurveTo(34, -2, 52, -4); ctx.stroke();

  // reindeer (legs gallop with time)
  const g = Math.sin(time * 14) * 4;
  ctx.save(); ctx.translate(60, -4);
  ctx.fillStyle = theme.reindeerDark;
  ctx.fillRect(-12 + g * 0.5, 6, 3, 10); ctx.fillRect(-6 - g * 0.5, 6, 3, 10);
  ctx.fillRect(6 + g * 0.5, 6, 3, 10); ctx.fillRect(11 - g * 0.5, 6, 3, 10);
  ctx.fillStyle = theme.reindeer;
  roundRect(ctx, -15, -4, 32, 13, 6); ctx.fill();                 // body
  ctx.fillRect(12, -14, 7, 14);                                      // neck
  roundRect(ctx, 13, -20, 15, 10, 5); ctx.fill();                    // head
  ctx.strokeStyle = theme.antler; ctx.lineWidth = 2;                 // antlers
  ctx.beginPath(); ctx.moveTo(16, -19); ctx.lineTo(13, -28); ctx.moveTo(14, -24); ctx.lineTo(9, -26);
  ctx.moveTo(19, -19); ctx.lineTo(21, -29); ctx.moveTo(20, -25); ctx.lineTo(25, -27); ctx.stroke();
  ctx.fillStyle = theme.goldGlow; ctx.beginPath(); ctx.arc(29, -14, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.nose; ctx.beginPath(); ctx.arc(28, -14, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.windowFrame; ctx.fillRect(21, -18, 2, 2);  // eye
  ctx.restore();

  // sack behind Santa
  ctx.fillStyle = theme.sack;
  roundRect(ctx, -30, -22, 20, 20, 8); ctx.fill();

  // Santa
  ctx.fillStyle = theme.red; roundRect(ctx, -12, -22, 16, 18, 6); ctx.fill();
  ctx.fillStyle = theme.skin; ctx.beginPath(); ctx.arc(-4, -27, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = theme.beard; ctx.beginPath(); ctx.arc(-2, -23, 5, 0, Math.PI); ctx.fill();
  ctx.fillStyle = theme.red;
  ctx.beginPath(); ctx.moveTo(-10, -30); ctx.lineTo(2, -31); ctx.lineTo(-12, -40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = theme.beard; ctx.beginPath(); ctx.arc(-12, -40, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-11, -32, 13, 3);

  // sleigh body
  ctx.fillStyle = theme.redShadow; roundRect(ctx, -34, -6, 50, 16, 7); ctx.fill();
  ctx.fillStyle = theme.red; roundRect(ctx, -34, -9, 48, 14, 7); ctx.fill();
  ctx.fillStyle = theme.gold; ctx.fillRect(-30, -2, 40, 2);
  // runner
  ctx.strokeStyle = theme.gold; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-32, 15); ctx.lineTo(14, 15); ctx.quadraticCurveTo(24, 15, 22, 6); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-22, 10); ctx.lineTo(-22, 15); ctx.moveTo(4, 10); ctx.lineTo(4, 15); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
}
