import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Rocket,
  Heart,
  Sparkles,
  Zap,
  Crosshair,
  ArrowLeft,
  Gamepad2,
} from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio';
import {
  VirtualJoystick,
  TouchButton,
  ControlsGuide,
  useControlMode,
} from './common/ArcadeControls';

interface SpaceShooterGameProps {
  onBackToGames?: () => void;
}

type Phase = 'MENU' | 'PLAYING' | 'PAUSED' | 'STAGE_CLEAR' | 'VICTORY' | 'GAME_OVER';
type EnemyKind = 'scout' | 'raider' | 'gunship' | 'boss';
type DropKind = 'spread' | 'rapid' | 'repair';

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  enemy: boolean;
  damage: number;
  color: string;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  kind: EnemyKind;
  fireTimer: number;
  phaseTime: number;
  flash: number;
}

interface Drop {
  x: number;
  y: number;
  vy: number;
  kind: DropKind;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const W = 960;
const H = 580;
const MAX_STAGES = 5;
const STORAGE_KEY = 'pixallab_space_shooter_best';

export const SpaceShooterGame: React.FC<SpaceShooterGameProps> = ({ onBackToGames }) => {
  const controlMode = useControlMode();
  const [showTouchPad, setShowTouchPad] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  const [phase, setPhase] = useState<Phase>('MENU');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(gameAudio.getSoundEnabled());
  const [autoFire, setAutoFire] = useState<boolean>(true);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STORAGE_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [hud, setHud] = useState({
    hp: 100,
    score: 0,
    stage: 1,
    enemiesLeft: 10,
    bossHpPct: 0,
    weaponLevel: 1,
    specialCharge: 100,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const touchFireRef = useRef<boolean>(false);
  const pointerTargetRef = useRef<{ x: number; y: number } | null>(null);
  const autoFireRef = useRef<boolean>(true);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  const simRef = useRef({
    phase: 'MENU' as Phase,
    px: W / 2,
    py: H - 90,
    hp: 100,
    maxHp: 100,
    score: 0,
    stage: 1,
    weaponLevel: 1, // 1 = twin, 2 = triple spread, 3 = plasma quad
    rapidTimer: 0,
    fireCooldown: 0,
    specialCharge: 100,
    empWaveRadius: 0,
    invulnTimer: 0,
    shakeTimer: 0,
    enemiesToSpawn: 10,
    spawnTimer: 0.7,
    bossSpawned: false,
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    drops: [] as Drop[],
    particles: [] as Particle[],
    stars: Array.from({ length: 110 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 0.8 + Math.random() * 2.2,
      spd: 28 + Math.random() * 110,
    })),
    stageBannerTimer: 0,
  });

  const spawnExplosion = useCallback((x: number, y: number, color: string, count = 16) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 260;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        color,
        size: 2.5 + Math.random() * 4,
      });
    }
  }, []);

  const triggerSpecialWeapon = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'PLAYING' || sim.specialCharge < 100) return;
    sim.specialCharge = 0;
    sim.empWaveRadius = 24;
    sim.shakeTimer = 0.32;
    gameAudio.playSpecial();
    // Clear enemy bullets
    sim.bullets = sim.bullets.filter((b) => !b.enemy);
    // Heavy EMP blast damage to all enemies on screen
    for (let i = sim.enemies.length - 1; i >= 0; i--) {
      const e = sim.enemies[i];
      e.hp -= e.kind === 'boss' ? 140 : 999;
      e.flash = 0.25;
      spawnExplosion(e.x, e.y, '#22d3ee', 18);
      if (e.hp <= 0) {
        const pts = e.kind === 'boss' ? 1200 * sim.stage : 180;
        sim.score += pts;
        const wasBoss = e.kind === 'boss';
        sim.enemies.splice(i, 1);
        if (wasBoss) {
          gameAudio.playVictory();
          if (sim.stage >= MAX_STAGES) {
            sim.phase = 'VICTORY';
            setPhase('VICTORY');
          } else {
            sim.phase = 'STAGE_CLEAR';
            setPhase('STAGE_CLEAR');
          }
        }
      }
    }
  }, [spawnExplosion]);

  const beginStage = useCallback((stageNum: number, resetAll: boolean) => {
    const sim = simRef.current;
    if (resetAll) {
      sim.px = W / 2;
      sim.py = H - 90;
      sim.hp = 100;
      sim.score = 0;
      sim.weaponLevel = 1;
      sim.rapidTimer = 0;
      sim.specialCharge = 100;
    }
    sim.stage = stageNum;
    sim.enemiesToSpawn = 8 + stageNum * 3;
    sim.bossSpawned = false;
    sim.spawnTimer = 0.7;
    sim.bullets = [];
    sim.enemies = [];
    sim.drops = [];
    sim.empWaveRadius = 0;
    sim.invulnTimer = 1.0;
    sim.phase = 'PLAYING';
    sim.stageBannerTimer = 1.8;
    setPhase('PLAYING');
    gameAudio.playMove();
  }, []);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'PLAYING') {
      sim.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (sim.phase === 'PAUSED') {
      sim.phase = 'PLAYING';
      lastRef.current = performance.now();
      setPhase('PLAYING');
    }
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  const updateBestScore = useCallback((val: number) => {
    setBestScore((prev) => {
      const nb = Math.max(prev, Math.round(val));
      try {
        localStorage.setItem(STORAGE_KEY, String(nb));
      } catch {
        // ignore
      }
      return nb;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code) &&
        simRef.current.phase === 'PLAYING'
      ) {
        e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (simRef.current.phase === 'PLAYING' || simRef.current.phase === 'PAUSED') togglePause();
        return;
      }
      if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
        triggerSpecialWeapon();
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause, triggerSpecialWeapon]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (simRef.current.phase !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    pointerTargetRef.current = { x, y };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const spawnEnemy = (stage: number, forceBoss = false) => {
      const sim = simRef.current;
      if (forceBoss) {
        sim.enemies.push({
          x: W / 2,
          y: -90,
          vx: 115 + stage * 18,
          vy: 70,
          w: 152,
          h: 82,
          hp: 260 + stage * 140,
          maxHp: 260 + stage * 140,
          kind: 'boss',
          fireTimer: 1.0,
          phaseTime: 0,
          flash: 0,
        });
        return;
      }
      const r = Math.random();
      const x = 60 + Math.random() * (W - 120);
      if (r < 0.45) {
        sim.enemies.push({
          x,
          y: -36,
          vx: 0,
          vy: 120 + stage * 14,
          w: 42,
          h: 34,
          hp: 22 + stage * 6,
          maxHp: 22 + stage * 6,
          kind: 'scout',
          fireTimer: 1.4 + Math.random() * 1.2,
          phaseTime: Math.random() * 6,
          flash: 0,
        });
      } else if (r < 0.8) {
        sim.enemies.push({
          x,
          y: -40,
          vx: 95 + stage * 10,
          vy: 96 + stage * 10,
          w: 48,
          h: 38,
          hp: 34 + stage * 10,
          maxHp: 34 + stage * 10,
          kind: 'raider',
          fireTimer: 1.2 + Math.random() * 0.9,
          phaseTime: Math.random() * 6,
          flash: 0,
        });
      } else {
        sim.enemies.push({
          x,
          y: -52,
          vx: 45,
          vy: 66 + stage * 6,
          w: 72,
          h: 54,
          hp: 75 + stage * 22,
          maxHp: 75 + stage * 22,
          kind: 'gunship',
          fireTimer: 1.1,
          phaseTime: 0,
          flash: 0,
        });
      }
    };

    const drawShip = (x: number, y: number, tilt: number, invuln: boolean, nowSec: number) => {
      if (invuln && Math.floor(nowSec * 18) % 2 === 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      // Engine thruster plume
      const flame = 18 + Math.random() * 14;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-12, 22);
      ctx.lineTo(12, 22);
      ctx.lineTo(0, 22 + flame);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(-6, 22);
      ctx.lineTo(6, 22);
      ctx.lineTo(0, 22 + flame * 0.6);
      ctx.closePath();
      ctx.fill();

      // Wings
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(34, 22);
      ctx.lineTo(12, 16);
      ctx.lineTo(0, 26);
      ctx.lineTo(-12, 16);
      ctx.lineTo(-34, 22);
      ctx.closePath();
      ctx.fill();

      // Hull highlight
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(14, 18);
      ctx.lineTo(0, 12);
      ctx.lineTo(-14, 18);
      ctx.closePath();
      ctx.fill();

      // Cockpit canopy
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.ellipse(0, -6, 6, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wingtip lights
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-34, 16, 6, 6);
      ctx.fillRect(28, 16, 6, 6);

      ctx.restore();
    };

    const drawEnemy = (e: Enemy) => {
      ctx.save();
      ctx.translate(e.x, e.y);
      const hit = e.flash > 0;

      if (e.kind === 'boss') {
        ctx.fillStyle = hit ? '#ffffff' : '#4c1d95';
        ctx.beginPath();
        ctx.moveTo(0, 42);
        ctx.lineTo(74, 8);
        ctx.lineTo(62, -38);
        ctx.lineTo(-62, -38);
        ctx.lineTo(-74, 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Core reactor
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'gunship') {
        ctx.fillStyle = hit ? '#ffffff' : '#b45309';
        ctx.beginPath();
        ctx.roundRect(-e.w / 2, -e.h / 2, e.w, e.h, 10);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-20, 6, 12, 16);
        ctx.fillRect(8, 6, 12, 16);
      } else if (e.kind === 'raider') {
        ctx.fillStyle = hit ? '#ffffff' : '#be123c';
        ctx.beginPath();
        ctx.moveTo(0, 20);
        ctx.lineTo(24, -14);
        ctx.lineTo(0, -6);
        ctx.lineTo(-24, -14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(0, -2, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = hit ? '#ffffff' : '#0f766e';
        ctx.beginPath();
        ctx.moveTo(0, 18);
        ctx.lineTo(20, -14);
        ctx.lineTo(-20, -14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5eead4';
        ctx.fillRect(-5, -10, 10, 10);
      }
      ctx.restore();
    };

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - (lastRef.current || nowMs)) / 1000);
      lastRef.current = nowMs;
      const nowSec = nowMs / 1000;
      const sim = simRef.current;

      // Deep space background
      ctx.fillStyle = '#030712';
      ctx.fillRect(0, 0, W, H);

      // Nebula glow accents
      const n1 = ctx.createRadialGradient(220, 150, 20, 220, 150, 260);
      n1.addColorStop(0, 'rgba(37,99,235,0.22)');
      n1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = n1;
      ctx.fillRect(0, 0, W, H);

      const n2 = ctx.createRadialGradient(740, 420, 20, 740, 420, 240);
      n2.addColorStop(0, 'rgba(192,38,211,0.16)');
      n2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = n2;
      ctx.fillRect(0, 0, W, H);

      // Scrolling stars
      sim.stars.forEach((st) => {
        st.y += st.spd * dt * (sim.phase === 'PLAYING' ? 1.3 : 0.55);
        if (st.y > H) {
          st.y = -4;
          st.x = Math.random() * W;
        }
        ctx.fillStyle = `rgba(226,232,240,${0.35 + st.s * 0.25})`;
        ctx.fillRect(st.x, st.y, st.s, st.s);
      });

      let tilt = 0;

      if (sim.phase === 'PLAYING') {
        if (sim.stageBannerTimer > 0) sim.stageBannerTimer = Math.max(0, sim.stageBannerTimer - dt);
        if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
        if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
        if (sim.rapidTimer > 0) sim.rapidTimer = Math.max(0, sim.rapidTimer - dt);

        // Passive Special EMP recharge
        sim.specialCharge = Math.min(100, sim.specialCharge + dt * 6.5);
        if (sim.empWaveRadius > 0) {
          sim.empWaveRadius += 1350 * dt;
          if (sim.empWaveRadius > W * 1.15) sim.empWaveRadius = 0;
        }

        const keys = keysRef.current;
        const joy = joyRef.current;
        const speed = 420;
        let dx = 0;
        let dy = 0;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
        if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
        if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
        if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;

        if (Math.hypot(joy.x, joy.y) > 0.14) {
          dx = joy.x;
          dy = joy.y;
          pointerTargetRef.current = null;
        }

        if (dx !== 0 || dy !== 0) {
          pointerTargetRef.current = null;
          sim.px += dx * speed * dt;
          sim.py += dy * speed * dt;
          tilt = Math.max(-0.28, Math.min(0.28, dx * 0.24));
        } else if (pointerTargetRef.current) {
          const pdx = pointerTargetRef.current.x - sim.px;
          const pdy = pointerTargetRef.current.y - sim.py;
          sim.px += pdx * Math.min(1, dt * 11);
          sim.py += pdy * Math.min(1, dt * 11);
          tilt = Math.max(-0.25, Math.min(0.25, pdx * 0.008));
        }

        sim.px = Math.max(38, Math.min(W - 38, sim.px));
        sim.py = Math.max(70, Math.min(H - 42, sim.py));

        // Player firing (Space, Touch Fire Button, or Auto-Fire)
        sim.fireCooldown -= dt;
        const shouldFire = autoFireRef.current || keys.has('Space') || touchFireRef.current;
        if (shouldFire && sim.fireCooldown <= 0) {
          sim.fireCooldown = sim.rapidTimer > 0 ? 0.1 : 0.16;
          if (sim.weaponLevel === 1) {
            sim.bullets.push(
              { x: sim.px - 14, y: sim.py - 20, vx: 0, vy: -760, enemy: false, damage: 18, color: '#38bdf8' },
              { x: sim.px + 14, y: sim.py - 20, vx: 0, vy: -760, enemy: false, damage: 18, color: '#38bdf8' }
            );
          } else if (sim.weaponLevel === 2) {
            sim.bullets.push(
              { x: sim.px, y: sim.py - 28, vx: 0, vy: -820, enemy: false, damage: 20, color: '#22d3ee' },
              { x: sim.px - 16, y: sim.py - 18, vx: -110, vy: -770, enemy: false, damage: 16, color: '#38bdf8' },
              { x: sim.px + 16, y: sim.py - 18, vx: 110, vy: -770, enemy: false, damage: 16, color: '#38bdf8' }
            );
          } else {
            sim.bullets.push(
              { x: sim.px - 10, y: sim.py - 28, vx: 0, vy: -840, enemy: false, damage: 22, color: '#a855f7' },
              { x: sim.px + 10, y: sim.py - 28, vx: 0, vy: -840, enemy: false, damage: 22, color: '#a855f7' },
              { x: sim.px - 22, y: sim.py - 14, vx: -160, vy: -760, enemy: false, damage: 17, color: '#38bdf8' },
              { x: sim.px + 22, y: sim.py - 14, vx: 160, vy: -760, enemy: false, damage: 17, color: '#38bdf8' }
            );
          }
          gameAudio.playLaser();
        }

        // Wave / Boss spawning
        if (sim.enemiesToSpawn > 0) {
          sim.spawnTimer -= dt;
          if (sim.spawnTimer <= 0) {
            spawnEnemy(sim.stage, false);
            sim.enemiesToSpawn -= 1;
            sim.spawnTimer = Math.max(0.45, 1.15 - sim.stage * 0.11);
          }
        } else if (!sim.bossSpawned && sim.enemies.length === 0) {
          sim.bossSpawned = true;
          spawnEnemy(sim.stage, true);
          gameAudio.playSpecial();
        }

        // Update enemies
        for (let i = sim.enemies.length - 1; i >= 0; i--) {
          const e = sim.enemies[i];
          e.phaseTime += dt;
          if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);

          if (e.kind === 'boss') {
            if (e.y < 110) e.y += e.vy * dt;
            else {
              e.x += e.vx * dt;
              if (e.x < 105 || e.x > W - 105) e.vx *= -1;
            }
            e.fireTimer -= dt;
            if (e.fireTimer <= 0) {
              e.fireTimer = Math.max(0.6, 1.25 - sim.stage * 0.1);
              [-180, -80, 0, 80, 180].forEach((bvx) => {
                sim.bullets.push({
                  x: e.x,
                  y: e.y + 34,
                  vx: bvx,
                  vy: 280 + sim.stage * 24,
                  enemy: true,
                  damage: 14,
                  color: '#fb7185',
                });
              });
            }
          } else if (e.kind === 'raider') {
            e.y += e.vy * dt;
            e.x += Math.sin(e.phaseTime * 3.5) * e.vx * dt;
            e.x = Math.max(36, Math.min(W - 36, e.x));
          } else {
            e.y += e.vy * dt;
          }

          if (e.kind !== 'boss') {
            e.fireTimer -= dt;
            if (e.fireTimer <= 0 && e.y > 20 && e.y < H - 150) {
              e.fireTimer = e.kind === 'gunship' ? 1.55 : 2.2;
              if (e.kind === 'gunship') {
                [-90, 90].forEach((bvx) =>
                  sim.bullets.push({
                    x: e.x,
                    y: e.y + 24,
                    vx: bvx,
                    vy: 290,
                    enemy: true,
                    damage: 12,
                    color: '#fbbf24',
                  })
                );
              } else {
                sim.bullets.push({
                  x: e.x,
                  y: e.y + 18,
                  vx: 0,
                  vy: 295,
                  enemy: true,
                  damage: 10,
                  color: '#f43f5e',
                });
              }
            }
          }

          // Ship body collision
          if (
            sim.invulnTimer <= 0 &&
            Math.abs(e.x - sim.px) < e.w * 0.45 + 18 &&
            Math.abs(e.y - sim.py) < e.h * 0.45 + 18
          ) {
            sim.hp = Math.max(0, sim.hp - 22);
            sim.invulnTimer = 1.2;
            sim.shakeTimer = 0.25;
            spawnExplosion(sim.px, sim.py, '#fb7185', 14);
            gameAudio.playHit(true);
            if (sim.hp <= 0) {
              sim.phase = 'GAME_OVER';
              updateBestScore(sim.score);
              gameAudio.playGameOver();
              setPhase('GAME_OVER');
            }
          }

          if (e.y > H + 70) {
            sim.enemies.splice(i, 1);
          }
        }

        // Update bullets
        for (let i = sim.bullets.length - 1; i >= 0; i--) {
          const b = sim.bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;

          if (b.enemy) {
            if (sim.invulnTimer <= 0 && Math.hypot(b.x - sim.px, b.y - sim.py) < 22) {
              sim.hp = Math.max(0, sim.hp - b.damage);
              sim.invulnTimer = 0.7;
              sim.shakeTimer = 0.16;
              spawnExplosion(b.x, b.y, '#fb7185', 8);
              gameAudio.playHit(false);
              sim.bullets.splice(i, 1);
              if (sim.hp <= 0) {
                sim.phase = 'GAME_OVER';
                updateBestScore(sim.score);
                gameAudio.playGameOver();
                setPhase('GAME_OVER');
              }
              continue;
            }
          } else {
            let hit = false;
            for (let j = sim.enemies.length - 1; j >= 0; j--) {
              const e = sim.enemies[j];
              if (Math.abs(b.x - e.x) < e.w * 0.55 && Math.abs(b.y - e.y) < e.h * 0.55) {
                e.hp -= b.damage;
                e.flash = 0.08;
                spawnExplosion(b.x, b.y, b.color, 4);
                hit = true;
                if (e.hp <= 0) {
                  const pts =
                    e.kind === 'boss'
                      ? 1200 * sim.stage
                      : e.kind === 'gunship'
                      ? 250
                      : e.kind === 'raider'
                      ? 150
                      : 100;
                  sim.score += pts;
                  sim.specialCharge = Math.min(100, sim.specialCharge + 10);
                  spawnExplosion(
                    e.x,
                    e.y,
                    e.kind === 'boss' ? '#f472b6' : '#fbbf24',
                    e.kind === 'boss' ? 42 : 16
                  );
                  gameAudio.playExplosion();

                  // Occasional power-up drop
                  if (e.kind !== 'boss' && Math.random() < 0.18) {
                    const kinds: DropKind[] = ['spread', 'rapid', 'repair'];
                    sim.drops.push({
                      x: e.x,
                      y: e.y,
                      vy: 135,
                      kind: kinds[Math.floor(Math.random() * kinds.length)],
                    });
                  }

                  const wasBoss = e.kind === 'boss';
                  sim.enemies.splice(j, 1);

                  if (wasBoss) {
                    updateBestScore(sim.score);
                    gameAudio.playVictory();
                    if (sim.stage >= MAX_STAGES) {
                      sim.phase = 'VICTORY';
                      setPhase('VICTORY');
                    } else {
                      sim.phase = 'STAGE_CLEAR';
                      setPhase('STAGE_CLEAR');
                    }
                  }
                }
                break;
              }
            }
            if (hit) {
              sim.bullets.splice(i, 1);
              continue;
            }
          }

          if (b.y < -30 || b.y > H + 30 || b.x < -30 || b.x > W + 30) {
            sim.bullets.splice(i, 1);
          }
        }

        // Update drops
        for (let i = sim.drops.length - 1; i >= 0; i--) {
          const d = sim.drops[i];
          d.y += d.vy * dt;
          if (Math.hypot(d.x - sim.px, d.y - sim.py) < 34) {
            if (d.kind === 'spread') sim.weaponLevel = Math.min(3, sim.weaponLevel + 1);
            if (d.kind === 'rapid') sim.rapidTimer = 8;
            if (d.kind === 'repair') sim.hp = Math.min(sim.maxHp, sim.hp + 30);
            spawnExplosion(d.x, d.y, '#34d399', 10);
            gameAudio.playPowerUp();
            sim.drops.splice(i, 1);
            continue;
          }
          if (d.y > H + 30) sim.drops.splice(i, 1);
        }

        const boss = sim.enemies.find((e) => e.kind === 'boss');
        setHud({
          hp: Math.round(sim.hp),
          score: Math.round(sim.score),
          stage: sim.stage,
          enemiesLeft: sim.enemiesToSpawn + sim.enemies.filter((e) => e.kind !== 'boss').length,
          bossHpPct: boss ? Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) : 0,
          weaponLevel: sim.weaponLevel,
          specialCharge: Math.round(sim.specialCharge),
        });
      }

      // Particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) sim.particles.splice(i, 1);
      }

      // Render stage entities
      ctx.save();
      if (sim.shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
      }

      sim.drops.forEach((d) => {
        const col = d.kind === 'spread' ? '#a855f7' : d.kind === 'rapid' ? '#38bdf8' : '#34d399';
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.kind === 'spread' ? 'W' : d.kind === 'rapid' ? 'R' : '+', d.x, d.y + 1);
      });

      sim.enemies.forEach(drawEnemy);

      sim.bullets.forEach((b) => {
        ctx.fillStyle = b.color;
        if (b.enemy) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(b.x - 2.5, b.y - 10, 5, 18);
        }
      });

      if (sim.phase !== 'MENU') {
        drawShip(sim.px, sim.py, tilt, sim.invulnTimer > 0, nowSec);
      } else {
        drawShip(W / 2, H - 105 + Math.sin(nowSec * 3) * 8, 0, false, nowSec);
      }

      if (sim.empWaveRadius > 0) {
        ctx.strokeStyle = 'rgba(34,211,238,0.85)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(sim.px, sim.py, sim.empWaveRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      sim.particles.forEach((pt) => {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      rafRef.current = requestAnimationFrame(tick);
    };

    lastRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [spawnExplosion, updateBestScore]);

  return (
    <div className="bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
          <span className="flex items-center gap-1.5 text-cyan-400">
            <Rocket className="w-4 h-4" />
            <span>
              Stage {hud.stage} / {MAX_STAGES}
            </span>
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-300 font-mono tabular-nums">
            Best: {bestScore.toLocaleString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTouchPad((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border cursor-pointer ${
              showTouchPad
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                : 'bg-slate-800 text-slate-300 border-white/10'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Touch UI</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoFire((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              autoFire
                ? 'bg-blue-500/20 text-blue-300 border-blue-400/40'
                : 'bg-slate-800 text-slate-400 border-white/10'
            }`}
          >
            Auto: {autoFire ? 'On' : 'Off'}
          </button>
          {phase === 'PLAYING' || phase === 'PAUSED' ? (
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
            onClick={() => beginStage(1, true)}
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

      {/* Arena Canvas */}
      <div className="relative w-full aspect-[960/580] bg-slate-950 select-none touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointerMove}
          onPointerMove={handlePointerMove}
          onPointerUp={() => (pointerTargetRef.current = null)}
          onPointerLeave={() => (pointerTargetRef.current = null)}
          className="w-full h-full block touch-none cursor-crosshair"
        />

        {/* In-Combat HUD */}
        {phase !== 'MENU' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-5 flex items-start justify-between gap-3">
            <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
              <div className="text-lg sm:text-2xl font-black font-mono tabular-nums text-white leading-none">
                {hud.score.toLocaleString()}
              </div>
              <div className="text-[11px] text-cyan-300 mt-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Laser Lv.{hud.weaponLevel}
              </div>
            </div>

            {hud.bossHpPct > 0 && (
              <div className="flex-1 max-w-xs mx-auto bg-slate-950/80 border border-fuchsia-400/40 rounded-xl px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 text-center mb-1">
                  Sector Dreadnought
                </div>
                <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-fuchsia-400 transition-all duration-100"
                    style={{ width: `${hud.bossHpPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2 text-right">
              <div className="flex items-center justify-end gap-1.5 text-xs font-bold text-rose-400 mb-1">
                <Heart className="w-3.5 h-3.5 fill-current" />
                <span className="font-mono tabular-nums">{hud.hp} HP</span>
              </div>
              <div className="w-24 sm:w-28 h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-emerald-400 transition-all duration-100"
                  style={{ width: `${hud.hp}%` }}
                />
              </div>
              <div className="w-24 sm:w-28 h-1.5 mt-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.specialCharge >= 100 ? 'bg-cyan-300' : 'bg-indigo-500'
                  }`}
                  style={{ width: `${hud.specialCharge}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Menu + Pre-Game Controls Guide */}
        {phase === 'MENU' && (
          <div className="absolute inset-0 bg-slate-950/78 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3 overflow-y-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-white">Space Shooter</h2>
            <ControlsGuide
              compact
              pcItems={[
                { key: 'Arrows / WASD', action: 'Move Ship' },
                { key: 'Space', action: 'Fire Lasers' },
                { key: 'Shift', action: 'EMP Special' },
                { key: 'P / Esc', action: 'Pause Game' },
              ]}
              mobileItems={[
                { input: 'Joystick', action: 'Pilot Ship' },
                { input: 'Fire Button', action: 'Shoot Lasers' },
                { input: 'Special', action: 'EMP Blast' },
              ]}
            />
            <button
              type="button"
              onClick={() => beginStage(1, true)}
              className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-400 hover:from-blue-500 hover:to-cyan-300 text-slate-950 text-sm font-extrabold flex items-center gap-2 shadow-xl active:scale-95 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Launch Mission</span>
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
                className="px-6 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-extrabold cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => beginStage(1, true)}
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

        {/* Stage Clear */}
        {phase === 'STAGE_CLEAR' && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <Trophy className="w-12 h-12 text-amber-400 mb-2" />
            <h3 className="text-3xl font-black text-white mb-1">Stage {hud.stage} Cleared!</h3>
            <p className="text-sm text-slate-300 font-mono mb-5">
              Score: {hud.score.toLocaleString()}
            </p>
            <button
              type="button"
              onClick={() => beginStage(hud.stage + 1, false)}
              className="px-7 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 text-sm font-extrabold cursor-pointer"
            >
              Next Stage
            </button>
          </div>
        )}

        {/* Victory / Game Over */}
        {(phase === 'VICTORY' || phase === 'GAME_OVER') && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <Trophy
              className={`w-12 h-12 mb-2 ${
                phase === 'VICTORY' ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <h3 className="text-3xl sm:text-4xl font-black text-white mb-1">
              {phase === 'VICTORY' ? 'Galaxy Secured!' : 'Hull Destroyed'}
            </h3>
            <p className="text-sm text-slate-300 font-mono mb-1">
              Score: {hud.score.toLocaleString()} · Stage {hud.stage}
            </p>
            <p className="text-xs text-cyan-300 font-mono mb-5">
              Personal Best: {bestScore.toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => beginStage(1, true)}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-400 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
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

      {/* Responsive Dual Controls Deck */}
      {showTouchPad ? (
        <div className="px-3 sm:px-5 py-3.5 bg-slate-900/95 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 touch-none select-none">
          <VirtualJoystick
            size={controlMode.isCompact ? 104 : 112}
            label="Pilot"
            accentColor="cyan"
            onChange={(vec) => {
              joyRef.current = vec;
            }}
          />

          <div className="hidden lg:flex flex-col items-center gap-1 text-xs text-slate-400">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              PC Keyboard
            </span>
            <span>
              <strong className="text-white font-mono">Arrows / WASD</strong> Move ·{' '}
              <strong className="text-white font-mono">Space</strong> Fire
            </span>
            <span>
              <strong className="text-white font-mono">Shift</strong> EMP Special ·{' '}
              <strong className="text-white font-mono">P</strong> Pause
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <TouchButton
              label={hud.specialCharge >= 100 ? 'Special' : `${hud.specialCharge}%`}
              ariaLabel="Fire Special EMP Weapon"
              disabled={hud.specialCharge < 100}
              onTap={triggerSpecialWeapon}
              className={`w-18 h-16 rounded-2xl border text-[11px] ${
                hud.specialCharge >= 100
                  ? 'bg-gradient-to-br from-fuchsia-500 to-cyan-400 border-white/50 text-slate-950 shadow-lg shadow-cyan-500/25'
                  : 'bg-slate-800/60 border-white/10 text-slate-400'
              }`}
            >
              <Zap className="w-5 h-5 mb-0.5" />
            </TouchButton>
            <TouchButton
              label="Fire"
              ariaLabel="Fire Laser Cannon"
              onPress={() => (touchFireRef.current = true)}
              onRelease={() => (touchFireRef.current = false)}
              className="w-20 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 border border-cyan-200/50 text-white text-xs shadow-lg shadow-blue-500/25"
            >
              <Crosshair className="w-5 h-5 mb-0.5" />
            </TouchButton>
          </div>
        </div>
      ) : (
        <div className="px-4 py-2.5 bg-slate-900 border-t border-white/10 text-xs text-slate-400 text-center">
          PC: <strong className="text-white font-mono">Arrows / WASD</strong> Move ·{' '}
          <strong className="text-white font-mono">Space</strong> Fire ·{' '}
          <strong className="text-white font-mono">Shift</strong> Special Weapon ·{' '}
          <strong className="text-white font-mono">P</strong> Pause
        </div>
      )}
    </div>
  );
};
