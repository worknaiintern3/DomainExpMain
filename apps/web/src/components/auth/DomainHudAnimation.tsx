import React, { useEffect, useRef } from 'react';

type HudIconKind = 'globe' | 'wallet' | 'renew' | 'server' | 'web' | 'shield';

const ORBIT_NODES: { kind: HudIconKind; label: string; angle: number }[] = [
  { kind: 'globe', label: 'Domains', angle: -Math.PI / 2 },
  { kind: 'wallet', label: 'Billing', angle: -Math.PI / 6 },
  { kind: 'renew', label: 'Renew', angle: Math.PI / 6 },
  { kind: 'server', label: 'Servers', angle: Math.PI / 2 },
  { kind: 'web', label: 'Web', angle: (5 * Math.PI) / 6 },
  { kind: 'shield', label: 'SSL', angle: -(5 * Math.PI) / 6 },
];

function drawNodeIcon(ctx: CanvasRenderingContext2D, kind: HudIconKind, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#D9FFF4';
  ctx.fillStyle = '#D9FFF4';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const s = r * 0.48;
  if (kind === 'globe') {
    ctx.beginPath();
    ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.45, s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s, 0);
    ctx.lineTo(s, 0);
    ctx.stroke();
  } else if (kind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.85, -s * 0.55);
    ctx.lineTo(s * 0.85, s * 0.15);
    ctx.quadraticCurveTo(s * 0.85, s * 0.75, 0, s);
    ctx.quadraticCurveTo(-s * 0.85, s * 0.75, -s * 0.85, s * 0.15);
    ctx.lineTo(-s * 0.85, -s * 0.55);
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'server') {
    ctx.strokeRect(-s * 0.85, -s * 0.75, s * 1.7, s * 0.6);
    ctx.strokeRect(-s * 0.85, s * 0.15, s * 1.7, s * 0.6);
    ctx.beginPath();
    ctx.arc(-s * 0.45, -s * 0.45, 1.3, 0, Math.PI * 2);
    ctx.arc(-s * 0.45, s * 0.45, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'renew') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.78, 0.35, Math.PI * 1.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.45, -s * 0.75);
    ctx.lineTo(s * 0.8, -s * 0.4);
    ctx.lineTo(s * 0.35, -s * 0.3);
    ctx.stroke();
  } else if (kind === 'wallet') {
    ctx.strokeRect(-s * 0.85, -s * 0.6, s * 1.7, s * 1.2);
    ctx.beginPath();
    ctx.arc(s * 0.35, 0, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // web/laptop
    ctx.strokeRect(-s * 0.8, -s * 0.65, s * 1.6, s * 1.0);
    ctx.beginPath();
    ctx.moveTo(-s * 1.05, s * 0.65);
    ctx.lineTo(s * 1.05, s * 0.65);
    ctx.stroke();
  }
  ctx.restore();
}

export const DomainHudAnimation: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const width = 320;
    const height = 210;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;

      // Soft ambient #65DCD5 radial glow (no box/frame edges)
      const coreGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 98);
      coreGlow.addColorStop(0, 'rgba(101, 220, 213, 0.32)');
      coreGlow.addColorStop(0.55, 'rgba(67, 99, 126, 0.14)');
      coreGlow.addColorStop(1, 'rgba(50, 30, 72, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, 0, width, height);

      // Outer segmented HUD ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.18);
      ctx.strokeStyle = 'rgba(101, 220, 213, 0.32)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([12, 8, 3, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 90, 0, Math.PI * 2);
      ctx.stroke();

      // Tick marks around outer ring
      ctx.setLineDash([]);
      for (let i = 0; i < 36; i++) {
        const a = (i * Math.PI * 2) / 36;
        const inner = i % 3 === 0 ? 77 : 80;
        const outer = 84;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(217, 255, 244, 0.45)' : 'rgba(101, 220, 213, 0.22)';
        ctx.lineWidth = i % 3 === 0 ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();

      // Inner counter-rotating ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.35);
      ctx.strokeStyle = 'rgba(217, 255, 244, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([18, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Orbiting circular nodes (Globe, Billing, Renew, Servers, Web, SSL)
      const orbitR = 72;
      for (let idx = 0; idx < ORBIT_NODES.length; idx++) {
        const node = ORBIT_NODES[idx];
        const a = node.angle + t * 0.28;
        const nx = cx + Math.cos(a) * orbitR;
        const ny = cy + Math.sin(a) * orbitR;
        const pulse = 0.72 + 0.28 * Math.sin(t * 2.4 + idx);

        // Energy beam to core
        ctx.strokeStyle = `rgba(101, 220, 213, ${0.22 * pulse})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Node circle
        ctx.fillStyle = 'rgba(50, 30, 72, 0.85)';
        ctx.strokeStyle = `rgba(101, 220, 213, ${0.7 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(nx, ny, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        drawNodeIcon(ctx, node.kind, nx, ny, 14);
      }

      // Central DOMAIN Globe Core
      const corePulse = 1 + 0.03 * Math.sin(t * 2.5);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(corePulse, corePulse);

      ctx.fillStyle = 'rgba(50, 30, 72, 0.92)';
      ctx.strokeStyle = '#65DCD5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Wireframe globe inside core
      ctx.strokeStyle = 'rgba(101, 220, 213, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();

      // DOMAIN center text
      ctx.fillStyle = '#D9FFF4';
      ctx.font = '800 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DOMAIN', 0, 0.5);

      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="my-4 flex items-center justify-center">
      <canvas
        ref={canvasRef}
        aria-label="Animated domain ecosystem HUD"
        className="h-[210px] w-[320px] max-w-full"
      />
    </div>
  );
};

