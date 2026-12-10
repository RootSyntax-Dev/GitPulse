import type { AuditReport, AuditStatus, User } from '../types/github';

const STATUS_COLORS: Record<AuditStatus, string> = {
  high: '#10b981',
  warning: '#f59e0b',
  critical: '#ec4899',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function downloadScorecardPng(
  user: User,
  report: AuditReport
): Promise<void> {
  const width = 1200;
  const height = 630;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.scale(scale, scale);

  // 1. Deep cosmic dark canvas (#080A10)
  ctx.fillStyle = '#080A10';
  ctx.fillRect(0, 0, width, height);

  const cyanGlow = ctx.createRadialGradient(180, 90, 20, 180, 90, 560);
  cyanGlow.addColorStop(0, 'rgba(6, 182, 212, 0.22)');
  cyanGlow.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, width, height);

  const violetGlow = ctx.createRadialGradient(620, 120, 20, 620, 120, 520);
  violetGlow.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
  violetGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = violetGlow;
  ctx.fillRect(0, 0, width, height);

  const pinkGlow = ctx.createRadialGradient(1040, 520, 20, 1040, 520, 480);
  pinkGlow.addColorStop(0, 'rgba(236, 72, 153, 0.16)');
  pinkGlow.addColorStop(1, 'rgba(236, 72, 153, 0)');
  ctx.fillStyle = pinkGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle starfield dots
  for (let i = 0; i < 65; i += 1) {
    const sx = ((i * 193 + 41) % (width - 40)) + 20;
    const sy = ((i * 317 + 29) % (height - 40)) + 20;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(6, 182, 212, 0.4)'
        : i % 7 === 0
          ? 'rgba(139, 92, 246, 0.35)'
          : 'rgba(148, 163, 184, 0.22)';
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 2) + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Main Glassmorphic Frame
  drawRoundedRect(ctx, 42, 42, width - 84, height - 84, 28);
  ctx.fillStyle = 'rgba(16, 19, 28, 0.82)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.35)';
  ctx.stroke();

  // Brand top-left with gradient
  const brandGrad = ctx.createLinearGradient(84, 70, 210, 95);
  brandGrad.addColorStop(0, '#06b6d4');
  brandGrad.addColorStop(0.55, '#8b5cf6');
  brandGrad.addColorStop(1, '#ec4899');
  ctx.fillStyle = brandGrad;
  ctx.font = '700 18px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('GITPULSE', 84, 92);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText('GITHUB CONSTELLATION & RECRUITER READINESS AUDITOR', 182, 91);

  // 3. User Avatar + Name + Archetype (Left Side)
  const avatarX = 84;
  const avatarY = 132;
  const avatarSize = 92;

  const avatarImg = await loadCorsImage(user.avatar_url);
  ctx.save();
  drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 20);
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, avatarX, avatarY, avatarSize, avatarSize);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 34px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      (user.name || user.login).slice(0, 2).toUpperCase(),
      avatarX + avatarSize / 2,
      avatarY + 57
    );
    ctx.textAlign = 'left';
  }
  ctx.restore();

  drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 20);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.stroke();

  const textX = 198;
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 34px "Space Grotesk", system-ui, sans-serif';
  const displayName = (user.name || user.login).slice(0, 26);
  ctx.fillText(displayName, textX, 168);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText(`@${user.login}`, textX, 196);

  // Archetype Pill (Violet)
  const badgeText = report.archetype.badge.toUpperCase();
  ctx.font = '600 13px "JetBrains Mono", monospace';
  const badgeWidth = ctx.measureText(badgeText).width + 32;
  drawRoundedRect(ctx, textX, 212, badgeWidth, 30, 15);
  ctx.fillStyle = 'rgba(139, 92, 246, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(139, 92, 246, 0.48)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#ddd6fe';
  ctx.fillText(badgeText, textX + 16, 232);

  // 4. Key Stats Grid (Distinct Colorful Accents)
  const statBoxes = [
    {
      label: 'ORIGINAL REPOS',
      value: String(report.metrics.originalRepoCount),
      accent: '#38bdf8',
      border: 'rgba(56, 189, 248, 0.32)',
    },
    {
      label: 'TOTAL STARS',
      value: report.metrics.totalStars.toLocaleString(),
      accent: '#f59e0b',
      border: 'rgba(245, 158, 11, 0.32)',
    },
    {
      label: 'ACTIVE (90D)',
      value: `${report.metrics.activeReposLast90Days} repos`,
      accent: '#10b981',
      border: 'rgba(16, 185, 129, 0.32)',
    },
    {
      label: 'FOLLOWERS',
      value: user.followers.toLocaleString(),
      accent: '#d946ef',
      border: 'rgba(217, 70, 239, 0.32)',
    },
  ];

  statBoxes.forEach((box, idx) => {
    const bx = 84 + idx * 172;
    const by = 282;
    drawRoundedRect(ctx, bx, by, 156, 86, 14);
    ctx.fillStyle = 'rgba(6, 9, 19, 0.72)';
    ctx.fill();
    ctx.strokeStyle = box.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = box.accent;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(box.label, bx + 16, by + 30);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(box.value, bx + 16, by + 63);
  });

  // 5. Top Languages Stacked Bar (Bottom Left)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('TOP TECH STACK', 84, 412);

  const barX = 84;
  const barY = 426;
  const barW = 672;
  const barH = 16;

  drawRoundedRect(ctx, barX, barY, barW, barH, 8);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  const topLangs = report.languages.slice(0, 5);
  let cursorX = barX;
  ctx.save();
  drawRoundedRect(ctx, barX, barY, barW, barH, 8);
  ctx.clip();
  topLangs.forEach((lang, idx) => {
    const segW =
      idx === topLangs.length - 1
        ? barX + barW - cursorX
        : Math.max(12, Math.round((lang.percentage / 100) * barW));
    ctx.fillStyle = lang.color;
    ctx.fillRect(cursorX, barY, segW, barH);
    cursorX += segW;
  });
  ctx.restore();

  let pillX = 84;
  topLangs.forEach((lang) => {
    ctx.fillStyle = lang.color;
    ctx.beginPath();
    ctx.arc(pillX + 6, 472, 5, 0, Math.PI * 2);
    ctx.fill();

    const label = `${lang.name} ${lang.percentage}%`;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText(label, pillX + 18, 477);
    pillX += ctx.measureText(label).width + 38;
  });

  // 6. Right-Side Readiness Radial Gauge Card
  const cardX = 804;
  const cardY = 122;
  const cardW = 312;
  const cardH = 386;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const cx = cardX + cardW / 2;
  const cy = cardY + 148;
  const r = 82;
  const scoreColor = STATUS_COLORS[report.status];

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 14;
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (report.overallScore / 100) * Math.PI * 2;
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, '#06B6D4');
  ringGrad.addColorStop(0.35, '#8B5CF6');
  ringGrad.addColorStop(0.7, '#EC4899');
  ringGrad.addColorStop(1, '#10B981');

  ctx.save();
  ctx.shadowColor = 'rgba(139, 92, 246, 0.45)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.strokeStyle = ringGrad;
  ctx.lineCap = 'round';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 54px "JetBrains Mono", monospace';
  ctx.fillText(String(report.overallScore), cx, cy + 14);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('/ 100 READINESS', cx, cy + 38);

  ctx.fillStyle = scoreColor;
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  ctx.fillText(
    `Grade ${report.grade} • ${report.readinessLabel}`,
    cx,
    cardY + 286
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(
    `Docs ${report.metrics.descriptionRatio}% • Demos ${report.metrics.homepageRatio}%`,
    cx,
    cardY + 320
  );
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText(
    `Generated via GitPulse • ${new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })}`,
    84,
    552
  );

  // Trigger Download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `gitpulse-${user.login}-scorecard.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
