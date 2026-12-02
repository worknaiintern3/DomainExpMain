import React, { useEffect, useRef } from 'react';

interface TldTile {
  label: string;
  xRatio: number;
  yRatio: number;
  w: number;
  h: number;
  phase: number;
  speed: number;
  tilt: number;
}

const TLD_TILES: TldTile[] = [
  { label: '.com', xRatio: 0.14, yRatio: 0.22, w: 126, h: 64, phase: 0.0, speed: 0.9, tilt: -0.06 },
  { label: '.io', xRatio: 0.84, yRatio: 0.18, w: 108, h: 58, phase: 1.4, speed: 1.1, tilt: 0.05 },
  { label: '.ai', xRatio: 0.11, yRatio: 0.74, w: 104, h: 56, phase: 2.3, speed: 0.85, tilt: 0.04 },
  { label: '.net', xRatio: 0.86, yRatio: 0.76, w: 118, h: 60, phase: 3.1, speed: 1.0, tilt: -0.05 },
  { label: '.org', xRatio: 0.22, yRatio: 0.48, w: 112, h: 56, phase: 4.2, speed: 0.75, tilt: -0.03 },
  { label: '.dev', xRatio: 0.78, yRatio: 0.47, w: 112, h: 56, phase: 5.0, speed: 0.95, tilt: 0.04 },
  { label: '.biz', xRatio: 0.48, yRatio: 0.11, w: 100, h: 50, phase: 2.8, speed: 0.8, tilt: -0.02 },
  { label: '.info', xRatio: 0.52, yRatio: 0.88, w: 114, h: 52, phase: 0.7, speed: 0.9, tilt: 0.02 },
];

const HUD_NODES = [
  { label: 'DNS', angleOffset: 0 },
  { label: 'SSL', angleOffset: Math.PI / 3 },
  { label: 'WHOIS', angleOffset: (2 * Math.PI) / 3 },
  { label: 'VPS', angleOffset: Math.PI },
  { label: 'RENEW', angleOffset: (4 * Math.PI) / 3 },
  { label: 'CLOUD', angleOffset: (5 * Math.PI) / 3 },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export const DomainAnimatedBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Precompute binary matrix columns for subtle cyber-map texture
    const cols = Math.max(18, Math.floor(width / 64));
    const streams = Array.from({ length: cols }, (_, i) => ({
      xRatio: (i + 0.5) / cols,
      y: Math.random() * 1000,
      speed: 22 + Math.random() * 30,
      bits: Array.from({ length: 8 }, () => (Math.random() > 0.5 ? '1' : '0')).join(''),
    }));

    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) / 1000;

      // 1. Deep #321E48 -> #43637E atmospheric backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, '#321E48');
      bgGrad.addColorStop(0.55, '#392a58');
      bgGrad.addColorStop(1, '#43637E');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Ambient #65DCD5 & #D9FFF4 radial glows
      const glow1 = ctx.createRadialGradient(
        width * (0.2 + 0.04 * Math.sin(t * 0.4)),
        height * (0.25 + 0.04 * Math.cos(t * 0.35)),
        10,
        width * 0.2,
        height * 0.25,
        Math.max(width, height) * 0.45,
      );
      glow1.addColorStop(0, 'rgba(101, 220, 213, 0.24)');
      glow1.addColorStop(1, 'rgba(50, 30, 72, 0)');
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, width, height);

      const glow2 = ctx.createRadialGradient(
        width * (0.82 + 0.03 * Math.cos(t * 0.3)),
        height * (0.78 + 0.03 * Math.sin(t * 0.45)),
        10,
        width * 0.82,
        height * 0.78,
        Math.max(width, height) * 0.42,
      );
      glow2.addColorStop(0, 'rgba(217, 255, 244, 0.16)');
      glow2.addColorStop(1, 'rgba(67, 99, 126, 0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, width, height);

      // 3. Subtle binary stream texture (inspired by Image 1)
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      for (const st of streams) {
        const x = st.xRatio * width;
        const yPos = ((st.y + t * st.speed) % (height + 120)) - 60;
        ctx.fillStyle = 'rgba(101, 220, 213, 0.11)';
        ctx.fillText(st.bits, x, yPos);
      }

      // 4. Dotted world-grid horizon lines
      ctx.fillStyle = 'rgba(217, 255, 244, 0.12)';
      const step = 42;
      for (let gx = 20; gx < width; gx += step) {
        for (let gy = 20; gy < height; gy += step) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }

      // 5. Futuristic DOMAIN HUD Orbital Rings (inspired by Image 2)
      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseR = Math.min(width, height) * 0.34;

      // Outer dashed rotating ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.12);
      ctx.strokeStyle = 'rgba(101, 220, 213, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.18, 0, Math.PI * 2);
      ctx.stroke();

      // Inner counter-rotating tick ring
      ctx.rotate(-t * 0.28);
      ctx.strokeStyle = 'rgba(217, 255, 244, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Orbiting Domain Tech Nodes (DNS, SSL, WHOIS, VPS, RENEW, CLOUD)
      for (const node of HUD_NODES) {
        const angle = node.angleOffset + t * 0.22;
        const nx = cx + Math.cos(angle) * (baseR * 1.18);
        const ny = cy + Math.sin(angle) * (baseR * 1.18);

        // Connector beam to center
        ctx.strokeStyle = 'rgba(101, 220, 213, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Node circle
        ctx.fillStyle = 'rgba(50, 30, 72, 0.82)';
        ctx.strokeStyle = 'rgba(101, 220, 213, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(nx, ny, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#D9FFF4';
        ctx.font = '700 9px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.label, nx, ny);
      }

      // 6. Floating Animated Domain Extension Tiles (.com, .io, .ai, .net, .org, .dev, .biz, .info)
      for (const tile of TLD_TILES) {
        const floatY = Math.sin(t * tile.speed + tile.phase) * 12;
        const floatX = Math.cos(t * (tile.speed * 0.7) + tile.phase) * 7;
        const pulse = 0.72 + 0.28 * Math.sin(t * 1.8 + tile.phase);

        const tx = tile.xRatio * width + floatX;
        const ty = tile.yRatio * height + floatY;

        // Horizontal circuit lines connecting tiles (inspired by Image 1)
        ctx.strokeStyle = `rgba(101, 220, 213, ${0.14 * pulse})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(cx, cy);
        ctx.stroke();

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(tile.tilt + Math.sin(t * 0.5 + tile.phase) * 0.02);

        // Card fill & glowing border
        drawRoundedRect(ctx, -tile.w / 2, -tile.h / 2, tile.w, tile.h, 14);
        ctx.fillStyle = 'rgba(50, 30, 72, 0.72)';
        ctx.fill();
        ctx.strokeStyle = `rgba(101, 220, 213, ${0.42 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Inner top highlight bar
        ctx.fillStyle = 'rgba(217, 255, 244, 0.12)';
        drawRoundedRect(ctx, -tile.w / 2 + 6, -tile.h / 2 + 5, tile.w - 12, 4, 2);
        ctx.fill();

        // TLD Label
        ctx.fillStyle = '#D9FFF4';
        ctx.font = '800 22px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tile.label, 0, 2);

        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-[#321E48]">
      <img
        src="/images/video-scene-tlds.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-screen scale-110 animate-[floatSlow_18s_ease-in-out_infinite]"
      />
      <canvas ref={canvasRef} className="relative z-10 block h-full w-full opacity-90" />
    </div>
  );
};
