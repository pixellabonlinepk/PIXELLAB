import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Zap,
  Shield,
  Magnet,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  Gamepad2,
} from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio';
import { TouchButton, ControlsGuide } from './common/ArcadeControls';

interface CyberRunnerGameProps {
  onBackToGames?: () => void;
}

type Phase = 'MENU' | 'RUNNING' | 'PAUSED' | 'GAME_OVER';
type ObstacleKind = 'barrier' | 'drone';
type PowerUpKind = 'shield' | 'magnet' | 'double';

interface Obstacle {
  lane: 0 | 1 | 2;
  z: number; // 1 (horizon) -> 0 (player)
  kind: ObstacleKind;
  hit: boolean;
}

interface Coin {
  lane: 0 | 1 | 2;
  z: number;
  high: boolean;
  collected: boolean;
}

interface PowerUp {
  lane: 0 | 1 | 2;
  z: number;
  kind: PowerUpKind;
  collected: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const W = 960;
const H = 540;
const HORIZON_Y = 192;
const GROUND_BOTTOM_Y = 500;
const STORAGE_KEY = 'pixallab_cyber_runner_best';

function projectLane(lanePos: number, z: number) {
  // z: 1 far horizon -> 0 near camera
  const depth = Math.pow(1 - z, 2.05);
  const y = HORIZON_Y + depth * (GROUND_BOTTOM_Y - HORIZON_Y);
  const roadHalfW = 46 + depth * 355;
  const x = W / 2 + (lanePos - 1) * (roadHalfW * 0.64);
  const scale = 0.16 + depth * 1.1;
  return { x, y, roadHalfW, scale };
}

export const CyberRunnerGame: React.FC<CyberRunnerGameProps> = ({ onBackToGames }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  const [showButtons, setShowButtons] = useState<boolean>(true);
  const [phase, setPhase] = useState<Phase>('MENU');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(gameAudio.getSoundEnabled());
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STORAGE_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [hud, setHud] = useState({
    score: 0,
    coins: 0,
    speedKmh: 0,
    lane: 1,
    hasShield: false,
    magnetSec: 0,
    doubleSec: 0,
  });

  const simRef = useRef({
    phase: 'MENU' as Phase,
    targetLane: 1 as 0 | 1 | 2,
    laneVisual: 1, // smooth interpolated 0..2
    jumpHeight: 0,
    jumpVel: 0,
    jumpsUsed: 0,
    sliding: false,
    slideTimer: 0,
    speed: 0.42, // z units / second
    scrollZ: 0,
    score: 0,
    coins: 0,
    hasShield: false,
    magnetTimer: 0,
    doubleTimer: 0,
    shakeTimer: 0,
    animTime: 0,
    obstacles: [] as Obstacle[],
    coinList: [] as Coin[],
    powerUps: [] as PowerUp[],
    particles: [] as Particle[],
    spawnTimer: 0.8,
    coinTimer: 0.55,
    powerTimer: 8.0,
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 12) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 230;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        life: 0.35 + Math.random() * 0.22,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }, []);

  const changeLane = useCallback((dir: -1 | 1) => {
    const sim = simRef.current;
    if (sim.phase !== 'RUNNING') return;
    const next = Math.max(0, Math.min(2, sim.targetLane + dir)) as 0 | 1 | 2;
    if (next !== sim.targetLane) {
      sim.targetLane = next;
      gameAudio.playMove();
    }
  }, []);

  const triggerJump = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'RUNNING') return;
    if (sim.jumpsUsed < 2) {
      sim.jumpVel = sim.jumpsUsed === 0 ? 520 : 470;
      sim.jumpsUsed += 1;
      sim.sliding = false;
      sim.slideTimer = 0;
      const pt = projectLane(sim.laneVisual, 0.08);
      spawnBurst(pt.x, pt.y - 20, '#38bdf8', 8);
      gameAudio.playJump();
    }
  }, [spawnBurst]);

  const triggerSlide = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'RUNNING') return;
    if (sim.jumpHeight > 0) {
      sim.jumpVel = Math.min(sim.jumpVel, -680); // fast drop
    }
    sim.sliding = true;
    sim.slideTimer = 0.65;
    gameAudio.playMove();
  }, []);

  const startRun = useCallback(() => {
    const sim = simRef.current;
    sim.phase = 'RUNNING';
    sim.targetLane = 1;
    sim.laneVisual = 1;
    sim.jumpHeight = 0;
    sim.jumpVel = 0;
    sim.jumpsUsed = 0;
    sim.sliding = false;
    sim.slideTimer = 0;
    sim.speed = 0.44;
    sim.scrollZ = 0;
    sim.score = 0;
    sim.coins = 0;
    sim.hasShield = false;
    sim.magnetTimer = 0;
    sim.doubleTimer = 0;
    sim.shakeTimer = 0;
    sim.obstacles = [];
    sim.coinList = [];
    sim.powerUps = [];
    sim.particles = [];
    sim.spawnTimer = 0.75;
    sim.coinTimer = 0.5;
    sim.powerTimer = 7.5;
    setPhase('RUNNING');
    gameAudio.playMove();
  }, []);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'RUNNING') {
      sim.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (sim.phase === 'PAUSED') {
      sim.phase = 'RUNNING';
      lastRef.current = performance.now();
      setPhase('RUNNING');
    }
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  // PC Keyboard Controls: Arrows L/R = lanes, Up/W = jump, Down/S = slide, Space = pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyW', 'KeyS'].includes(
          e.code
        ) &&
        (simRef.current.phase === 'RUNNING' || simRef.current.phase === 'PAUSED')
      ) {
        e.preventDefault();
      }
      if (e.code === 'Space' || e.code === 'KeyP' || e.code === 'Escape') {
        if (simRef.current.phase === 'RUNNING' || simRef.current.phase === 'PAUSED') {
          if (!e.repeat) togglePause();
        }
        return;
      }
      if (simRef.current.phase !== 'RUNNING') return;
      if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && !e.repeat) changeLane(-1);
      if ((e.code === 'ArrowRight' || e.code === 'KeyD') && !e.repeat) changeLane(1);
      if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) triggerJump();
      if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat) triggerSlide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [changeLane, togglePause, triggerJump, triggerSlide]);

  // 3-Lane Perspective Render & Simulation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const skyline = Array.from({ length: 18 }, (_, i) => ({
      x: i * 62 - 40,
      w: 44 + (i % 3) * 14,
      h: 48 + ((i * 37) % 105),
    }));

    const drawScene = (nowSec: number) => {
      const sim = simRef.current;

      // Dusk sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
      sky.addColorStop(0, '#050814');
      sky.addColorStop(0.65, '#132044');
      sky.addColorStop(1, '#0284c7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, HORIZON_Y);

      // Horizon energy glow
      const glow = ctx.createRadialGradient(W / 2, HORIZON_Y, 12, W / 2, HORIZON_Y, 260);
      glow.addColorStop(0, 'rgba(56,189,248,0.65)');
      glow.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(W / 2, HORIZON_Y, 260, 0, Math.PI * 2);
      ctx.fill();

      // City skyline silhouettes
      skyline.forEach((b) => {
        ctx.fillStyle = '#091022';
        ctx.fillRect(b.x, HORIZON_Y - b.h, b.w, b.h);
        ctx.fillStyle = 'rgba(56,189,248,0.28)';
        ctx.fillRect(b.x, HORIZON_Y - b.h, b.w, 2);
      });

      // Lower void background
      ctx.fillStyle = '#050914';
      ctx.fillRect(0, HORIZON_Y, W, H - HORIZON_Y);

      // Elevated 3-lane skybridge deck
      const farLeft = projectLane(-0.5, 1);
      const farRight = projectLane(2.5, 1);
      const nearLeft = projectLane(-0.5, 0);
      const nearRight = projectLane(2.5, 0);

      const deckGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, GROUND_BOTTOM_Y);
      deckGrad.addColorStop(0, '#0f172a');
      deckGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = deckGrad;
      ctx.beginPath();
      ctx.moveTo(farLeft.x, HORIZON_Y);
      ctx.lineTo(farRight.x, HORIZON_Y);
      ctx.lineTo(nearRight.x, GROUND_BOTTOM_Y + 40);
      ctx.lineTo(nearLeft.x, GROUND_BOTTOM_Y + 40);
      ctx.closePath();
      ctx.fill();

      // Scrolling horizontal deck ribs
      for (let i = 0; i < 16; i++) {
        const z = ((i / 16) + sim.scrollZ) % 1;
        const p = projectLane(1, z);
        ctx.strokeStyle = `rgba(56,189,248,${0.08 + (1 - z) * 0.25})`;
        ctx.lineWidth = 1.5 + (1 - z) * 2.5;
        ctx.beginPath();
        ctx.moveTo(W / 2 - p.roadHalfW, p.y);
        ctx.lineTo(W / 2 + p.roadHalfW, p.y);
        ctx.stroke();
      }

      // Outer glowing deck rails
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(farLeft.x, HORIZON_Y);
      ctx.lineTo(nearLeft.x, GROUND_BOTTOM_Y + 40);
      ctx.moveTo(farRight.x, HORIZON_Y);
      ctx.lineTo(nearRight.x, GROUND_BOTTOM_Y + 40);
      ctx.stroke();

      // Two inner lane divider rails (creates 3 crystal-clear lanes)
      [0.5, 1.5].forEach((divider) => {
        const top = projectLane(divider, 1);
        const bot = projectLane(divider, 0);
        ctx.strokeStyle = 'rgba(244,114,182,0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([14, 14]);
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bot.x, bot.y + 40);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Highlight player's active target lane softly near feet
      const hlFar = projectLane(sim.targetLane, 0.55);
      const hlNear = projectLane(sim.targetLane, 0);
      const hlWFar = hlFar.roadHalfW * 0.28;
      const hlWNear = hlNear.roadHalfW * 0.28;
      ctx.fillStyle = 'rgba(56,189,248,0.11)';
      ctx.beginPath();
      ctx.moveTo(hlFar.x - hlWFar, hlFar.y);
      ctx.lineTo(hlFar.x + hlWFar, hlFar.y);
      ctx.lineTo(hlNear.x + hlWNear, hlNear.y + 40);
      ctx.lineTo(hlNear.x - hlWNear, hlNear.y + 40);
      ctx.closePath();
      ctx.fill();

      // Gather renderables sorted far-to-near (painter's algorithm)
      type DrawItem = { z: number; draw: () => void };
      const items: DrawItem[] = [];

      sim.coinList.forEach((c) => {
        if (c.collected) return;
        items.push({
          z: c.z,
          draw: () => {
            const p = projectLane(c.lane, c.z);
            const r = Math.max(4, 16 * p.scale);
            const y = p.y - (c.high ? 82 * p.scale : 30 * p.scale) + Math.sin(nowSec * 6 + c.z * 10) * 3;
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(p.x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fef3c7';
            ctx.beginPath();
            ctx.arc(p.x - r * 0.28, y - r * 0.28, r * 0.35, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      });

      sim.powerUps.forEach((pu) => {
        if (pu.collected) return;
        items.push({
          z: pu.z,
          draw: () => {
            const p = projectLane(pu.lane, pu.z);
            const r = Math.max(6, 22 * p.scale);
            const y = p.y - 46 * p.scale;
            const col = pu.kind === 'shield' ? '#38bdf8' : pu.kind === 'magnet' ? '#a855f7' : '#34d399';
            ctx.fillStyle = col + '44';
            ctx.beginPath();
            ctx.arc(p.x, y, r * 1.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(p.x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0f172a';
            ctx.font = `bold ${Math.max(9, Math.round(14 * p.scale))}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pu.kind === 'shield' ? 'S' : pu.kind === 'magnet' ? 'M' : '2x', p.x, y + 1);
          },
        });
      });

      sim.obstacles.forEach((o) => {
        items.push({
          z: o.z,
          draw: () => {
            const p = projectLane(o.lane, o.z);
            const w = Math.max(14, 118 * p.scale);
            if (o.kind === 'drone') {
              const h = Math.max(10, 48 * p.scale);
              const droneY = p.y - 102 * p.scale + Math.sin(nowSec * 9 + o.lane) * 4;
              // Side support struts
              ctx.strokeStyle = 'rgba(244,63,94,0.45)';
              ctx.lineWidth = Math.max(1.5, 3 * p.scale);
              ctx.beginPath();
              ctx.moveTo(p.x - w * 0.48, droneY + h);
              ctx.lineTo(p.x - w * 0.48, p.y);
              ctx.moveTo(p.x + w * 0.48, droneY + h);
              ctx.lineTo(p.x + w * 0.48, p.y);
              ctx.stroke();

              ctx.fillStyle = '#e11d48';
              ctx.beginPath();
              ctx.roundRect(p.x - w / 2, droneY, w, h, 8 * p.scale);
              ctx.fill();
              ctx.fillStyle = '#fef08a';
              ctx.fillRect(p.x - w * 0.38, droneY + h * 0.42, w * 0.76, h * 0.24);
            } else {
              const h = Math.max(12, 62 * p.scale);
              const g = ctx.createLinearGradient(p.x, p.y - h, p.x, p.y);
              g.addColorStop(0, '#fb7185');
              g.addColorStop(1, '#881337');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.roundRect(p.x - w / 2, p.y - h, w, h, 6 * p.scale);
              ctx.fill();
              ctx.strokeStyle = '#fecdd3';
              ctx.lineWidth = Math.max(1.5, 2.5 * p.scale);
              ctx.strokeRect(p.x - w / 2 + 4, p.y - h + 4, Math.max(2, w - 8), Math.max(2, h - 8));
            }
          },
        });
      });

      items.sort((a, b) => b.z - a.z);
      items.forEach((it) => it.draw());

      // Draw Player Runner in 3-lane perspective
      const pp = projectLane(sim.laneVisual, 0.08);
      const footY = pp.y - sim.jumpHeight * 0.75;
      const bodyH = sim.sliding ? 34 : 74;
      const bodyW = sim.sliding ? 58 : 38;

      // Ground contact shadow
      const shScale = Math.max(0.35, 1 - sim.jumpHeight / 200);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.ellipse(pp.x, pp.y + 4, 32 * shScale, 10 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shield bubble
      if (sim.hasShield) {
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56,189,248,0.16)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(pp.x, footY - bodyH * 0.55, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(pp.x, footY);
      const stride = sim.jumpHeight === 0 ? Math.sin(sim.animTime * 18) * 10 : 6;
      if (sim.sliding) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-bodyW / 2, -bodyH, bodyW, bodyH, 12);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-bodyW * 0.35, -bodyH + 8, bodyW * 0.7, 10);
      } else {
        // Legs
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, -28);
        ctx.lineTo(-10, -6 + stride * 0.5);
        ctx.moveTo(9, -28);
        ctx.lineTo(10, -6 - stride * 0.5);
        ctx.stroke();

        // Neon boots
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-16, -8 + stride * 0.5, 13, 8);
        ctx.fillRect(3, -8 - stride * 0.5, 13, 8);

        // Jacket torso
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-bodyW / 2, -64, bodyW, 38, 9);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-11, -56, 22, 18);

        // Helmet & visor glow
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(0, -76, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.roundRect(-10, -82, 20, 9, 4);
        ctx.fill();
      }
      ctx.restore();

      // Particles
      sim.particles.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life * 2.4);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - (lastRef.current || nowMs)) / 1000);
      lastRef.current = nowMs;
      const sim = simRef.current;

      if (sim.phase === 'MENU') {
        sim.scrollZ = (sim.scrollZ + 0.25 * dt) % 1;
        sim.animTime += dt;
      }

      if (sim.phase === 'RUNNING') {
        sim.animTime += dt;
        sim.speed = Math.min(0.88, sim.speed + 0.014 * dt);
        sim.scrollZ = (sim.scrollZ + sim.speed * dt * 2.1) % 1;
        const mult = sim.doubleTimer > 0 ? 2 : 1;
        sim.score += sim.speed * 165 * mult * dt;

        // Smooth lane glide
        sim.laneVisual += (sim.targetLane - sim.laneVisual) * Math.min(1, dt * 15);

        // Jump physics
        if (sim.jumpHeight > 0 || sim.jumpVel > 0) {
          sim.jumpHeight += sim.jumpVel * dt;
          sim.jumpVel -= 1480 * dt;
          if (sim.jumpHeight <= 0) {
            sim.jumpHeight = 0;
            sim.jumpVel = 0;
            sim.jumpsUsed = 0;
          }
        }

        // Slide timer
        if (sim.sliding) {
          sim.slideTimer -= dt;
          if (sim.slideTimer <= 0) sim.sliding = false;
        }

        if (sim.magnetTimer > 0) sim.magnetTimer = Math.max(0, sim.magnetTimer - dt);
        if (sim.doubleTimer > 0) sim.doubleTimer = Math.max(0, sim.doubleTimer - dt);
        if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);

        // Spawn obstacles
        sim.spawnTimer -= dt;
        if (sim.spawnTimer <= 0) {
          const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
          const kind: ObstacleKind = Math.random() < 0.36 ? 'drone' : 'barrier';
          sim.obstacles.push({ lane, z: 1.0, kind, hit: false });
          // Occasionally spawn a second barrier leaving at least 1 lane open
          if (Math.random() < 0.38 && sim.speed > 0.5) {
            const other = ((lane + 1 + Math.floor(Math.random() * 2)) % 3) as 0 | 1 | 2;
            sim.obstacles.push({ lane: other, z: 1.0, kind: 'barrier', hit: false });
          }
          sim.spawnTimer = Math.max(0.62, 1.32 - sim.speed * 0.72);
        }

        // Spawn coin line
        sim.coinTimer -= dt;
        if (sim.coinTimer <= 0) {
          const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
          const high = Math.random() < 0.3;
          for (let i = 0; i < 4; i++) {
            sim.coinList.push({ lane, z: Math.min(1, 0.92 + i * 0.06), high, collected: false });
          }
          sim.coinTimer = 1.6 + Math.random() * 0.9;
        }

        // Spawn power-ups
        sim.powerTimer -= dt;
        if (sim.powerTimer <= 0) {
          const lane = Math.floor(Math.random() * 3) as 0 | 1 | 2;
          const kinds: PowerUpKind[] = ['shield', 'magnet', 'double'];
          sim.powerUps.push({
            lane,
            z: 1.0,
            kind: kinds[Math.floor(Math.random() * kinds.length)],
            collected: false,
          });
          sim.powerTimer = 9 + Math.random() * 5;
        }

        // Update coins
        for (let i = sim.coinList.length - 1; i >= 0; i--) {
          const c = sim.coinList[i];
          c.z -= sim.speed * dt;
          const sameLane = Math.abs(c.lane - sim.laneVisual) < 0.45 || sim.magnetTimer > 0;
          if (!c.collected && c.z < 0.14 && c.z > 0.02 && sameLane) {
            c.collected = true;
            sim.coins += 1;
            sim.score += 25 * mult;
            const pt = projectLane(c.lane, c.z);
            spawnBurst(pt.x, pt.y - 30, '#fbbf24', 6);
            gameAudio.playCoin();
          }
          if (c.collected || c.z <= -0.05) sim.coinList.splice(i, 1);
        }

        // Update power-ups
        for (let i = sim.powerUps.length - 1; i >= 0; i--) {
          const pu = sim.powerUps[i];
          pu.z -= sim.speed * dt;
          if (
            !pu.collected &&
            pu.z < 0.15 &&
            pu.z > 0.02 &&
            Math.abs(pu.lane - sim.laneVisual) < 0.48
          ) {
            pu.collected = true;
            if (pu.kind === 'shield') sim.hasShield = true;
            if (pu.kind === 'magnet') sim.magnetTimer = 8;
            if (pu.kind === 'double') sim.doubleTimer = 9;
            const pt = projectLane(pu.lane, pu.z);
            spawnBurst(pt.x, pt.y - 40, '#38bdf8', 14);
            gameAudio.playPowerUp();
          }
          if (pu.collected || pu.z <= -0.05) sim.powerUps.splice(i, 1);
        }

        // Update obstacles & collision
        for (let i = sim.obstacles.length - 1; i >= 0; i--) {
          const o = sim.obstacles[i];
          o.z -= sim.speed * dt;
          if (!o.hit && o.z < 0.13 && o.z > 0.03 && Math.abs(o.lane - sim.laneVisual) < 0.42) {
            const avoided =
              (o.kind === 'barrier' && sim.jumpHeight > 46) ||
              (o.kind === 'drone' && sim.sliding);
            if (!avoided) {
              o.hit = true;
              const pt = projectLane(o.lane, o.z);
              if (sim.hasShield) {
                sim.hasShield = false;
                sim.shakeTimer = 0.25;
                spawnBurst(pt.x, pt.y - 45, '#38bdf8', 18);
                gameAudio.playBlock();
                sim.obstacles.splice(i, 1);
                continue;
              } else {
                sim.phase = 'GAME_OVER';
                sim.shakeTimer = 0.36;
                spawnBurst(pt.x, pt.y - 45, '#fb7185', 26);
                gameAudio.playExplosion();
                gameAudio.playGameOver();
                const finalScore = Math.round(sim.score);
                setBestScore((prev) => {
                  const nb = Math.max(prev, finalScore);
                  try {
                    localStorage.setItem(STORAGE_KEY, String(nb));
                  } catch {
                    // ignore
                  }
                  return nb;
                });
                setPhase('GAME_OVER');
                break;
              }
            }
          }
          if (o.z <= -0.06) sim.obstacles.splice(i, 1);
        }

        setHud({
          score: Math.round(sim.score),
          coins: sim.coins,
          speedKmh: Math.round(sim.speed * 185),
          lane: sim.targetLane,
          hasShield: sim.hasShield,
          magnetSec: Math.ceil(sim.magnetTimer),
          doubleSec: Math.ceil(sim.doubleTimer),
        });
      }

      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 380 * dt;
        pt.life -= dt;
        if (pt.life <= 0) sim.particles.splice(i, 1);
      }

      ctx.save();
      if (sim.shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10);
      }
      drawScene(nowMs / 1000);
      ctx.restore();

      rafRef.current = requestAnimationFrame(tick);
    };

    lastRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [spawnBurst]);

  return (
    <div className="bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
          <span className="flex items-center gap-1.5 text-sky-400">
            <Zap className="w-4 h-4" />
            <span>Cyber Runner · 3-Lane</span>
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-300 font-mono tabular-nums">
            Best: {bestScore.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowButtons((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border cursor-pointer ${
              showButtons
                ? 'bg-sky-500/20 text-sky-300 border-sky-400/40'
                : 'bg-slate-800 text-slate-300 border-white/10'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Buttons</span>
          </button>

          {phase === 'RUNNING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{phase === 'PAUSED' ? 'Resume' : 'Pause'}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={startRun}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Stage with Full 4-Way Swipe Detection */}
      <div
        className="relative w-full aspect-video bg-slate-950 select-none touch-none"
        onPointerDown={(e) => {
          swipeRef.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!swipeRef.current || phase !== 'RUNNING') return;
          const dx = e.clientX - swipeRef.current.x;
          const dy = e.clientY - swipeRef.current.y;
          swipeRef.current = null;
          if (Math.hypot(dx, dy) < 22) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            changeLane(dx < 0 ? -1 : 1);
          } else {
            if (dy < 0) triggerJump();
            else triggerSlide();
          }
        }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block touch-none" />

        {/* Active HUD */}
        {phase !== 'MENU' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-5 flex items-start justify-between gap-3">
            <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
              <div className="text-lg sm:text-2xl font-black font-mono tabular-nums text-white leading-none">
                {hud.score.toLocaleString()}
              </div>
              <div className="text-[11px] font-mono text-amber-300 mt-1">
                Coins: {hud.coins} · {hud.speedKmh} km/h
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-1.5">
              {hud.hasShield && (
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/90 text-slate-950 text-[11px] font-extrabold flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5" /> Shield
                </span>
              )}
              {hud.magnetSec > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-purple-500/90 text-white text-[11px] font-extrabold flex items-center gap-1">
                  <Magnet className="w-3.5 h-3.5" /> {hud.magnetSec}s
                </span>
              )}
              {hud.doubleSec > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/90 text-slate-950 text-[11px] font-extrabold">
                  2x {hud.doubleSec}s
                </span>
              )}
            </div>
          </div>
        )}

        {/* Menu + Pre-Game Controls Guide */}
        {phase === 'MENU' && (
          <div className="absolute inset-0 bg-slate-950/78 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3 overflow-y-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-white">Cyber Runner</h2>
            <ControlsGuide
              compact
              pcItems={[
                { key: '← / →', action: 'Switch Lanes' },
                { key: '↑ / W', action: 'Jump / Double' },
                { key: '↓ / S', action: 'Power Slide' },
                { key: 'Space', action: 'Pause Game' },
              ]}
              mobileItems={[
                { input: 'Swipe ← / →', action: 'Change Lanes' },
                { input: 'Swipe ↑ / ↓', action: 'Jump / Slide' },
                { input: 'Buttons', action: 'Optional Touch Pad' },
              ]}
            />
            <button
              type="button"
              onClick={startRun}
              className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white text-sm font-extrabold flex items-center gap-2 shadow-xl active:scale-95 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Run</span>
            </button>
          </div>
        )}

        {/* Pause */}
        {phase === 'PAUSED' && (
          <div className="absolute inset-0 bg-slate-950/78 backdrop-blur-xs flex flex-col items-center justify-center p-6">
            <h3 className="text-3xl font-black text-white mb-4">Paused</h3>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="px-6 py-2.5 rounded-xl bg-sky-500 text-slate-950 text-sm font-extrabold cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startRun}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold cursor-pointer"
              >
                Restart
              </button>
              {onBackToGames && (
                <button
                  type="button"
                  onClick={onBackToGames}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Games Menu</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Game Over */}
        {phase === 'GAME_OVER' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <Trophy className="w-12 h-12 text-amber-400 mb-2" />
            <h3 className="text-3xl sm:text-4xl font-black text-white mb-1">Run Ended</h3>
            <p className="text-sm text-slate-300 font-mono tabular-nums mb-1">
              Score: {hud.score.toLocaleString()} · Coins: {hud.coins}
            </p>
            <p className="text-xs text-sky-300 font-mono mb-5">
              Personal Best: {bestScore.toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startRun}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Run Again</span>
              </button>
              {onBackToGames && (
                <button
                  type="button"
                  onClick={onBackToGames}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Games Menu</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Optional On-Screen Buttons Deck (Lanes + Jump + Slide) */}
      {showButtons ? (
        <div className="px-3 sm:px-5 py-3.5 bg-slate-900/95 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 touch-none select-none">
          <div className="flex items-center gap-2.5">
            <TouchButton
              label="Left"
              ariaLabel="Lane Left"
              onTap={() => changeLane(-1)}
              className="w-16 h-15 rounded-2xl bg-slate-800/85 border border-white/20 text-white text-[11px]"
            >
              <ChevronLeft className="w-6 h-6" />
            </TouchButton>
            <TouchButton
              label="Right"
              ariaLabel="Lane Right"
              onTap={() => changeLane(1)}
              className="w-16 h-15 rounded-2xl bg-slate-800/85 border border-white/20 text-white text-[11px]"
            >
              <ChevronRight className="w-6 h-6" />
            </TouchButton>
          </div>

          <p className="hidden lg:block text-xs text-slate-400">
            PC: <strong className="text-white font-mono">← / →</strong> Lanes ·{' '}
            <strong className="text-white font-mono">↑ / W</strong> Jump ·{' '}
            <strong className="text-white font-mono">↓ / S</strong> Slide ·{' '}
            <strong className="text-white font-mono">Space</strong> Pause
          </p>

          <div className="flex items-center gap-2.5">
            <TouchButton
              label="Slide"
              onTap={triggerSlide}
              className="w-16 h-15 rounded-2xl bg-rose-900/70 border border-rose-400/40 text-rose-100 text-[11px]"
            >
              <ChevronDown className="w-6 h-6" />
            </TouchButton>
            <TouchButton
              label="Jump"
              onTap={triggerJump}
              className="w-16 h-15 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 border border-sky-200/50 text-white text-[11px]"
            >
              <ChevronUp className="w-6 h-6" />
            </TouchButton>
          </div>
        </div>
      ) : (
        <div className="px-4 py-2.5 bg-slate-900 border-t border-white/10 text-xs text-slate-400 text-center">
          Swipe directly on screen or use <strong className="text-white font-mono">← / →</strong> Lanes ·{' '}
          <strong className="text-white font-mono">↑ / W</strong> Jump ·{' '}
          <strong className="text-white font-mono">↓ / S</strong> Slide ·{' '}
          <strong className="text-white font-mono">Space</strong> Pause
        </div>
      )}
    </div>
  );
};
