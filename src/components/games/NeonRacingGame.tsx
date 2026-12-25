import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Gauge,
  Zap,
  Shield,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  Gamepad2,
} from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio';
import { TouchButton, ControlsGuide } from './common/ArcadeControls';

interface NeonRacingGameProps {
  onBackToGames?: () => void;
}

type CarId = 'apex' | 'pulse' | 'viper';
type TrackId = 'expressway' | 'coast' | 'canyon';
type Phase = 'MENU' | 'RACING' | 'PAUSED' | 'GAME_OVER';

interface CarConfig {
  id: CarId;
  name: string;
  body: string;
  accent: string;
  maxSpeed: number; // km/h display & internal scaling
  handling: number;
  accel: number;
  stats: { speed: number; grip: number; boost: number };
}

const CARS: Record<CarId, CarConfig> = {
  apex: {
    id: 'apex',
    name: 'Apex GT',
    body: '#e11d48',
    accent: '#fda4af',
    maxSpeed: 290,
    handling: 1.0,
    accel: 1.0,
    stats: { speed: 84, grip: 82, boost: 80 },
  },
  pulse: {
    id: 'pulse',
    name: 'Pulse R8',
    body: '#06b6d4',
    accent: '#a5f3fc',
    maxSpeed: 275,
    handling: 1.25,
    accel: 1.15,
    stats: { speed: 78, grip: 96, boost: 86 },
  },
  viper: {
    id: 'viper',
    name: 'Viper X',
    body: '#a855f7',
    accent: '#f0abfc',
    maxSpeed: 320,
    handling: 0.9,
    accel: 1.08,
    stats: { speed: 97, grip: 74, boost: 92 },
  },
};

interface TrackConfig {
  id: TrackId;
  name: string;
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  groundDark: string;
  groundLight: string;
  roadDark: string;
  roadLight: string;
  stripeA: string;
  stripeB: string;
  curveFactor: number;
}

const TRACKS: Record<TrackId, TrackConfig> = {
  expressway: {
    id: 'expressway',
    name: 'Midnight Expressway',
    skyTop: '#050814',
    skyBottom: '#1e1b4b',
    horizonGlow: '#22d3ee',
    groundDark: '#0b1020',
    groundLight: '#111830',
    roadDark: '#1e2436',
    roadLight: '#283047',
    stripeA: '#22d3ee',
    stripeB: '#111827',
    curveFactor: 1.0,
  },
  coast: {
    id: 'coast',
    name: 'Twilight Coast',
    skyTop: '#0f172a',
    skyBottom: '#9d174d',
    horizonGlow: '#fb923c',
    groundDark: '#0c2333',
    groundLight: '#133247',
    roadDark: '#1f2937',
    roadLight: '#2d3748',
    stripeA: '#f472b6',
    stripeB: '#0f172a',
    curveFactor: 1.25,
  },
  canyon: {
    id: 'canyon',
    name: 'Obsidian Canyon',
    skyTop: '#09090b',
    skyBottom: '#3b0764',
    horizonGlow: '#e879f9',
    groundDark: '#181022',
    groundLight: '#231630',
    roadDark: '#1c1917',
    roadLight: '#292524',
    stripeA: '#c084fc',
    stripeB: '#18181b',
    curveFactor: 1.55,
  },
};

interface TrafficCar {
  z: number; // 0 (camera) to DRAW_DIST
  lane: number; // -0.78 to 0.78
  speed: number;
  color: string;
  nearMissed: boolean;
  hit: boolean;
}

const W = 960;
const H = 540;
const DRAW_DIST = 140;
const STORAGE_KEY = 'pixallab_neon_racing_best';

export const NeonRacingGame: React.FC<NeonRacingGameProps> = ({ onBackToGames }) => {
  const [showTouchPad, setShowTouchPad] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  const [selectedCar, setSelectedCar] = useState<CarId>('pulse');
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('expressway');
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
    speed: 0,
    score: 0,
    distance: 0,
    nitro: 100,
    shields: 3,
    combo: 1,
    nearMissText: '',
  });

  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef({
    left: false,
    right: false,
    accel: false,
    brake: false,
    boost: false,
  });

  const simRef = useRef({
    phase: 'MENU' as Phase,
    carId: 'pulse' as CarId,
    trackId: 'expressway' as TrackId,
    playerX: 0, // -1 to 1 on road
    speed: 0, // 0 to max
    distance: 0,
    score: 0,
    nitro: 100,
    shields: 3,
    combo: 1,
    comboTimer: 0,
    invulnTimer: 0,
    shakeTimer: 0,
    nearMissTimer: 0,
    roadZ: 0,
    traffic: [] as TrafficCar[],
    spawnCooldown: 0.9,
  });

  const startRace = useCallback(() => {
    const sim = simRef.current;
    sim.phase = 'RACING';
    sim.carId = selectedCar;
    sim.trackId = selectedTrack;
    sim.playerX = 0;
    sim.speed = 110;
    sim.distance = 0;
    sim.score = 0;
    sim.nitro = 100;
    sim.shields = 3;
    sim.combo = 1;
    sim.comboTimer = 0;
    sim.invulnTimer = 0.8;
    sim.shakeTimer = 0;
    sim.nearMissTimer = 0;
    sim.roadZ = 0;
    sim.traffic = [
      { z: 55, lane: -0.45, speed: 95, color: '#38bdf8', nearMissed: false, hit: false },
      { z: 92, lane: 0.42, speed: 105, color: '#fbbf24', nearMissed: false, hit: false },
      { z: 125, lane: 0, speed: 90, color: '#f43f5e', nearMissed: false, hit: false },
    ];
    sim.spawnCooldown = 0.8;
    setPhase('RACING');
    gameAudio.playMove();
  }, [selectedCar, selectedTrack]);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'RACING') {
      sim.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (sim.phase === 'PAUSED') {
      sim.phase = 'RACING';
      lastRef.current = performance.now();
      setPhase('RACING');
    }
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code) &&
        simRef.current.phase === 'RACING'
      ) {
        e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (simRef.current.phase === 'RACING' || simRef.current.phase === 'PAUSED') {
          togglePause();
        }
        return;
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
  }, [togglePause]);

  // Keep menu preview synced
  useEffect(() => {
    if (phase === 'MENU') {
      simRef.current.carId = selectedCar;
      simRef.current.trackId = selectedTrack;
    }
  }, [selectedCar, selectedTrack, phase]);

  // Main pseudo-3D rendering & physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const getCurve = (zWorld: number, curveFactor: number) =>
      (Math.sin(zWorld * 0.018) * 1.15 + Math.cos(zWorld * 0.0085) * 0.85) * curveFactor;

    const drawFrame = (dt: number) => {
      const sim = simRef.current;
      const track = TRACKS[sim.trackId];
      const car = CARS[sim.carId];
      const horizonY = H * 0.44;

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, track.skyTop);
      sky.addColorStop(1, track.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, horizonY);

      // Sun / horizon glow
      const sunX = W / 2 - getCurve(sim.roadZ, track.curveFactor) * 45;
      const sunGrad = ctx.createRadialGradient(sunX, horizonY, 10, sunX, horizonY, 190);
      sunGrad.addColorStop(0, track.horizonGlow + 'ee');
      sunGrad.addColorStop(0.35, track.horizonGlow + '55');
      sunGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, horizonY, 190, 0, Math.PI * 2);
      ctx.fill();

      // Sun stripes disc
      ctx.fillStyle = track.horizonGlow + 'cc';
      ctx.beginPath();
      ctx.arc(sunX, horizonY - 22, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = track.skyBottom;
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(sunX - 70, horizonY - 12 + i * 11, 140, 3 + i * 0.8);
      }

      // Distant city/mountain silhouette
      ctx.fillStyle = '#070b17';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= W; x += 60) {
        const offset = (x + sim.roadZ * 0.5) * 0.015;
        const height = 22 + Math.abs(Math.sin(offset) * 38) + Math.abs(Math.cos(offset * 2.1) * 18);
        ctx.lineTo(x, horizonY - height);
      }
      ctx.lineTo(W, horizonY);
      ctx.closePath();
      ctx.fill();

      // Ground backdrop
      ctx.fillStyle = track.groundDark;
      ctx.fillRect(0, horizonY, W, H - horizonY);

      // Project pseudo-3D road strips from horizon down to camera
      const segCount = 68;
      const roadScreenData: { x: number; y: number; w: number; curve: number }[] = [];

      let curveAccum = 0;
      for (let i = 0; i <= segCount; i++) {
        const p = i / segCount; // 0 = far, 1 = near
        const depth = Math.pow(p, 2.35);
        const y = horizonY + depth * (H - horizonY);
        const zWorld = sim.roadZ + (1 - p) * DRAW_DIST;
        const segCurve = getCurve(zWorld, track.curveFactor);
        curveAccum += segCurve * (1 - p) * 2.4;
        const roadWidth = 36 + depth * (W * 0.92);
        const centerX = W / 2 - sim.playerX * roadWidth * 0.42 + (1 - p) * curveAccum;
        roadScreenData.push({ x: centerX, y, w: roadWidth, curve: segCurve });
      }

      for (let i = 0; i < segCount; i++) {
        const far = roadScreenData[i];
        const near = roadScreenData[i + 1];
        const stripeIndex = Math.floor((sim.roadZ + (1 - i / segCount) * DRAW_DIST) * 0.45);
        const alt = stripeIndex % 2 === 0;

        // Ground band
        ctx.fillStyle = alt ? track.groundDark : track.groundLight;
        ctx.fillRect(0, far.y, W, Math.ceil(near.y - far.y) + 1);

        // Rumble curbs
        const curbScale = 1.07;
        ctx.fillStyle = alt ? track.stripeA : track.stripeB;
        ctx.beginPath();
        ctx.moveTo(far.x - (far.w * curbScale) / 2, far.y);
        ctx.lineTo(far.x + (far.w * curbScale) / 2, far.y);
        ctx.lineTo(near.x + (near.w * curbScale) / 2, near.y + 1);
        ctx.lineTo(near.x - (near.w * curbScale) / 2, near.y + 1);
        ctx.closePath();
        ctx.fill();

        // Asphalt surface
        ctx.fillStyle = alt ? track.roadDark : track.roadLight;
        ctx.beginPath();
        ctx.moveTo(far.x - far.w / 2, far.y);
        ctx.lineTo(far.x + far.w / 2, far.y);
        ctx.lineTo(near.x + near.w / 2, near.y + 1);
        ctx.lineTo(near.x - near.w / 2, near.y + 1);
        ctx.closePath();
        ctx.fill();

        // Lane dividers (3 lanes)
        if (alt) {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          [-1 / 6, 1 / 6].forEach((laneOffset) => {
            const lwFar = Math.max(1, far.w * 0.012);
            const lwNear = Math.max(2, near.w * 0.012);
            ctx.beginPath();
            ctx.moveTo(far.x + far.w * laneOffset - lwFar, far.y);
            ctx.lineTo(far.x + far.w * laneOffset + lwFar, far.y);
            ctx.lineTo(near.x + near.w * laneOffset + lwNear, near.y + 1);
            ctx.lineTo(near.x + near.w * laneOffset - lwNear, near.y + 1);
            ctx.closePath();
            ctx.fill();
          });
        }

        // Roadside neon light pylons every 6 stripes
        if (stripeIndex % 6 === 0 && i > 6 && i % 2 === 0) {
          const postH = 12 + Math.pow(i / segCount, 2.2) * 86;
          const postW = 2 + Math.pow(i / segCount, 2.2) * 6;
          [-1.18, 1.18].forEach((side) => {
            const px = far.x + (far.w / 2) * side;
            ctx.fillStyle = track.horizonGlow;
            ctx.fillRect(px - postW / 2, far.y - postH, postW, postH);
          });
        }
      }

      // Draw traffic cars back-to-front
      const sortedTraffic = [...sim.traffic].sort((a, b) => b.z - a.z);
      sortedTraffic.forEach((tc) => {
        if (tc.z <= 2 || tc.z >= DRAW_DIST) return;
        const p = 1 - tc.z / DRAW_DIST; // 0 far, 1 near
        const idx = Math.max(0, Math.min(segCount, Math.round(p * segCount)));
        const seg = roadScreenData[idx];
        const scale = Math.pow(p, 2.15);
        const cw = 20 + scale * 116;
        const ch = cw * 0.56;
        const cx = seg.x + tc.lane * (seg.w * 0.42);
        const cy = seg.y;

        ctx.save();
        ctx.translate(cx, cy);
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.ellipse(0, 2, cw * 0.58, ch * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        // Body
        ctx.fillStyle = tc.color;
        ctx.beginPath();
        ctx.roundRect(-cw / 2, -ch, cw, ch * 0.72, cw * 0.09);
        ctx.fill();
        // Cabin roof
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-cw * 0.34, -ch * 1.28, cw * 0.68, ch * 0.48, cw * 0.08);
        ctx.fill();
        // Tail lights
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-cw * 0.42, -ch * 0.72, cw * 0.22, ch * 0.16);
        ctx.fillRect(cw * 0.2, -ch * 0.72, cw * 0.22, ch * 0.16);
        ctx.restore();
      });

      // Player car
      const steerTilt =
        ((keysRef.current.has('ArrowRight') || keysRef.current.has('KeyD') || touchRef.current.right ? 1 : 0) -
          (keysRef.current.has('ArrowLeft') || keysRef.current.has('KeyA') || touchRef.current.left ? 1 : 0)) *
        0.07;
      const isBoosting =
        sim.phase === 'RACING' &&
        (keysRef.current.has('Space') ||
          keysRef.current.has('ShiftLeft') ||
          keysRef.current.has('ShiftRight') ||
          touchRef.current.boost) &&
        sim.nitro > 4;

      const shakeX = sim.shakeTimer > 0 ? (Math.random() - 0.5) * 14 : 0;
      const shakeY = sim.shakeTimer > 0 ? (Math.random() - 0.5) * 10 : 0;
      const blinkSkip = sim.invulnTimer > 0 && Math.floor(sim.invulnTimer * 18) % 2 === 0;

      if (!blinkSkip) {
        ctx.save();
        ctx.translate(W / 2 + shakeX, H - 56 + shakeY);
        ctx.rotate(steerTilt);

        // Underglow
        ctx.fillStyle = isBoosting ? 'rgba(34,211,238,0.45)' : 'rgba(244,63,94,0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 12, 86, 18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Exhaust nitro flames
        if (isBoosting) {
          [-34, 34].forEach((ex) => {
            const fl = 28 + Math.random() * 24;
            ctx.fillStyle = '#22d3ee';
            ctx.beginPath();
            ctx.moveTo(ex - 9, 4);
            ctx.lineTo(ex + 9, 4);
            ctx.lineTo(ex, fl);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(ex - 4, 4);
            ctx.lineTo(ex + 4, 4);
            ctx.lineTo(ex, fl * 0.6);
            ctx.closePath();
            ctx.fill();
          });
        }

        // Rear tires
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-74, -22, 22, 28);
        ctx.fillRect(52, -22, 22, 28);

        // Main chassis
        ctx.fillStyle = car.body;
        ctx.beginPath();
        ctx.roundRect(-70, -48, 140, 44, 12);
        ctx.fill();

        // Rear diffuser
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-52, -16, 104, 12);

        // Cockpit glass
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(-46, -46);
        ctx.lineTo(-32, -82);
        ctx.lineTo(32, -82);
        ctx.lineTo(46, -46);
        ctx.closePath();
        ctx.fill();

        // Windshield sheen
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(-26, -78);
        ctx.lineTo(-4, -78);
        ctx.lineTo(-14, -48);
        ctx.lineTo(-36, -48);
        ctx.closePath();
        ctx.fill();

        // Wide spoiler
        ctx.fillStyle = car.accent;
        ctx.fillRect(-74, -64, 148, 8);
        ctx.fillStyle = '#111827';
        ctx.fillRect(-48, -56, 8, 10);
        ctx.fillRect(40, -56, 8, 10);

        // Glowing brake / tail strip
        ctx.fillStyle = '#ff2a5f';
        ctx.fillRect(-60, -34, 34, 9);
        ctx.fillRect(26, -34, 34, 9);
        ctx.fillStyle = '#fff1f2';
        ctx.fillRect(-54, -31, 20, 3);
        ctx.fillRect(34, -31, 20, 3);

        ctx.restore();
      }

      // Speed lines during boost
      if (isBoosting) {
        ctx.strokeStyle = 'rgba(165,243,252,0.4)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          const sx = Math.random() * W;
          const sy = Math.random() * H;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (sx - W / 2) * 0.14, sy + 28);
          ctx.stroke();
        }
      }

      // Gentle ambient motion in menu
      if (sim.phase === 'MENU') {
        sim.roadZ += 36 * dt;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - (lastRef.current || now)) / 1000);
      lastRef.current = now;
      const sim = simRef.current;

      if (sim.phase === 'RACING') {
        const car = CARS[sim.carId];
        const track = TRACKS[sim.trackId];
        const keys = keysRef.current;
        const left = keys.has('ArrowLeft') || keys.has('KeyA') || touchRef.current.left;
        const right = keys.has('ArrowRight') || keys.has('KeyD') || touchRef.current.right;
        const accel = keys.has('ArrowUp') || keys.has('KeyW') || touchRef.current.accel;
        const brake = keys.has('ArrowDown') || keys.has('KeyS') || touchRef.current.brake;
        const boost =
          (keys.has('Space') ||
            keys.has('ShiftLeft') ||
            keys.has('ShiftRight') ||
            touchRef.current.boost) &&
          sim.nitro > 4;

        // Genuine Accelerate, Brake, Cruise, and Nitro physics
        const cruiseSpeed = 128;
        const targetMax = boost ? car.maxSpeed * 1.28 : car.maxSpeed;
        if (brake) {
          sim.speed = Math.max(45, sim.speed - 280 * dt);
        } else if (boost) {
          sim.speed = Math.min(targetMax, sim.speed + 275 * dt);
        } else if (accel) {
          sim.speed = Math.min(car.maxSpeed, sim.speed + 130 * car.accel * dt);
        } else {
          // Gentle coast toward cruising speed when no pedal is held
          if (sim.speed > cruiseSpeed) {
            sim.speed = Math.max(cruiseSpeed, sim.speed - 68 * dt);
          } else {
            sim.speed = Math.min(cruiseSpeed, sim.speed + 42 * dt);
          }
        }

        if (boost) {
          sim.nitro = Math.max(0, sim.nitro - 28 * dt);
        } else {
          sim.nitro = Math.min(100, sim.nitro + 6.5 * dt);
        }

        // Curve centrifugal push + steering
        const curvePush = getCurve(sim.roadZ, track.curveFactor) * (sim.speed / 280) * 0.42;
        const steerDir = (right ? 1 : 0) - (left ? 1 : 0);
        sim.playerX += (steerDir * 1.95 * car.handling - curvePush) * dt;
        sim.playerX = Math.max(-1.25, Math.min(1.25, sim.playerX));

        // Off-road drag
        if (Math.abs(sim.playerX) > 0.96) {
          sim.speed = Math.max(85, sim.speed - 160 * dt);
        }

        // Advance road & score
        const zDelta = sim.speed * 0.34 * dt;
        sim.roadZ += zDelta;
        sim.distance += sim.speed * 0.012 * dt;
        sim.score += Math.round(sim.speed * 0.14 * sim.combo * dt * 10);

        if (sim.invulnTimer > 0) sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
        if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
        if (sim.nearMissTimer > 0) sim.nearMissTimer = Math.max(0, sim.nearMissTimer - dt);
        if (sim.comboTimer > 0) {
          sim.comboTimer = Math.max(0, sim.comboTimer - dt);
          if (sim.comboTimer === 0) sim.combo = 1;
        }

        // Spawn rival traffic
        sim.spawnCooldown -= dt;
        if (sim.spawnCooldown <= 0 && sim.traffic.length < 6) {
          const lanes = [-0.66, 0, 0.66];
          const chosenLane = lanes[Math.floor(Math.random() * lanes.length)];
          const palette = ['#38bdf8', '#fbbf24', '#34d399', '#fb7185', '#c084fc'];
          sim.traffic.push({
            z: DRAW_DIST,
            lane: chosenLane,
            speed: 80 + Math.random() * 65,
            color: palette[Math.floor(Math.random() * palette.length)],
            nearMissed: false,
            hit: false,
          });
          sim.spawnCooldown = Math.max(0.55, 1.35 - sim.distance * 0.04);
        }

        // Move traffic & detect collisions / near misses
        for (let i = sim.traffic.length - 1; i >= 0; i--) {
          const tc = sim.traffic[i];
          tc.z -= (sim.speed - tc.speed) * 0.36 * dt;

          // Check near player camera
          if (tc.z < 11 && tc.z > 2 && !tc.hit) {
            const laneDiff = Math.abs(tc.lane - sim.playerX);
            if (laneDiff < 0.31 && sim.invulnTimer <= 0) {
              tc.hit = true;
              sim.shields -= 1;
              sim.speed = Math.max(75, sim.speed * 0.45);
              sim.invulnTimer = 1.6;
              sim.shakeTimer = 0.35;
              sim.combo = 1;
              gameAudio.playExplosion();
              if (sim.shields <= 0) {
                sim.phase = 'GAME_OVER';
                setPhase('GAME_OVER');
                gameAudio.playGameOver();
                const finalScore = Math.round(sim.score);
                setBestScore((prev) => {
                  const nextBest = Math.max(prev, finalScore);
                  try {
                    localStorage.setItem(STORAGE_KEY, String(nextBest));
                  } catch {
                    // ignore
                  }
                  return nextBest;
                });
              }
            } else if (laneDiff >= 0.31 && laneDiff < 0.62 && !tc.nearMissed && sim.speed > 180) {
              tc.nearMissed = true;
              sim.combo = Math.min(5, sim.combo + 1);
              sim.comboTimer = 4.0;
              sim.nitro = Math.min(100, sim.nitro + 18);
              sim.score += 150 * sim.combo;
              sim.nearMissTimer = 1.0;
              gameAudio.playCoin();
            }
          }

          if (tc.z <= 0 || tc.z > DRAW_DIST + 20) {
            sim.traffic.splice(i, 1);
          }
        }

        setHud({
          speed: Math.round(sim.speed),
          score: Math.round(sim.score),
          distance: Number(sim.distance.toFixed(1)),
          nitro: Math.round(sim.nitro),
          shields: sim.shields,
          combo: sim.combo,
          nearMissText: sim.nearMissTimer > 0 ? `Near Miss! x${sim.combo}` : '',
        });
      }

      drawFrame(dt);
      rafRef.current = requestAnimationFrame(tick);
    };

    lastRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
          <span className="flex items-center gap-1.5 text-cyan-400">
            <Gauge className="w-4 h-4" />
            <span>{TRACKS[selectedTrack].name}</span>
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

          {phase === 'RACING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {phase === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            onClick={startRace}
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

      {/* Canvas Stage */}
      <div className="relative w-full aspect-video bg-slate-950 select-none touch-none">
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block touch-none" />

        {/* Live Telemetry HUD */}
        {phase !== 'MENU' && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-5 flex items-start justify-between gap-4">
              <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
                <div className="text-lg sm:text-2xl font-black font-mono tabular-nums text-white leading-none">
                  {hud.score.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono text-cyan-300 mt-1">
                  {hud.distance} km · x{hud.combo}
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="bg-slate-950/75 border border-white/15 rounded-xl px-3.5 py-2 text-right">
                  <div className="flex items-center justify-end gap-1.5 mb-1">
                    {[0, 1, 2].map((i) => (
                      <Shield
                        key={i}
                        className={`w-4 h-4 ${
                          hud.shields > i ? 'text-cyan-400 fill-cyan-400/25' : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-xl sm:text-2xl font-black font-mono tabular-nums text-white leading-none">
                    {hud.speed} <span className="text-xs font-bold text-slate-400">KM/H</span>
                  </div>
                </div>
                <div className="w-32 sm:w-40 bg-slate-950/80 border border-white/15 rounded-full p-1">
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-400 transition-all duration-100"
                      style={{ width: `${hud.nitro}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {hud.nearMissText && (
              <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-sm font-black shadow-lg">
                {hud.nearMissText}
              </div>
            )}
          </>
        )}

        {/* Garage / Launch Menu + Controls Guide */}
        {phase === 'MENU' && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-start sm:justify-center p-3 sm:p-5 overflow-y-auto gap-2.5">
            <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              Neon Racing
            </h2>

            <div className="grid grid-cols-3 gap-2 w-full max-w-xl">
              {(['apex', 'pulse', 'viper'] as CarId[]).map((cid) => {
                const c = CARS[cid];
                const active = selectedCar === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setSelectedCar(cid)}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      active
                        ? 'bg-slate-800/95 border-cyan-400 shadow-lg shadow-cyan-500/20'
                        : 'bg-slate-900/80 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                        {c.name}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: c.body }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>SPD {c.stats.speed}</span>
                      <span>GRP {c.stats.grip}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {(['expressway', 'coast', 'canyon'] as TrackId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => setSelectedTrack(tid)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedTrack === tid
                      ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                      : 'bg-slate-900/80 text-slate-300 border-white/15 hover:border-white/35'
                  }`}
                >
                  {TRACKS[tid].name}
                </button>
              ))}
            </div>

            <ControlsGuide
              compact
              pcItems={[
                { key: '← / →', action: 'Steer Left / Right' },
                { key: '↑ / ↓', action: 'Accelerate / Brake' },
                { key: 'Space', action: 'Nitro Boost' },
                { key: 'P', action: 'Pause Race' },
              ]}
              mobileItems={[
                { input: 'Left / Right', action: 'Steer Car' },
                { input: 'Gas / Brake', action: 'Control Speed' },
                { input: 'Nitro', action: 'Turbo Boost' },
              ]}
            />

            <button
              type="button"
              onClick={startRace}
              className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 hover:from-cyan-400 hover:to-fuchsia-400 text-white text-sm font-extrabold flex items-center gap-2 shadow-xl shadow-cyan-500/25 active:scale-95 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Race</span>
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
                className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-extrabold cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={startRace}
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
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <Trophy className="w-12 h-12 text-amber-400 mb-2" />
            <h3 className="text-3xl sm:text-4xl font-black text-white mb-1">Race Over</h3>
            <p className="text-sm text-slate-300 font-mono tabular-nums mb-1">
              Score: {hud.score.toLocaleString()} · Distance: {hud.distance} km
            </p>
            <p className="text-xs text-cyan-300 font-mono mb-5">
              Personal Best: {bestScore.toLocaleString()}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startRace}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Race Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  simRef.current.phase = 'MENU';
                  setPhase('MENU');
                }}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold cursor-pointer"
              >
                Garage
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
          {/* Left Side: Steering Buttons */}
          <div className="flex items-center gap-2.5">
            <TouchButton
              label="Left"
              ariaLabel="Steer Left"
              onPress={() => (touchRef.current.left = true)}
              onRelease={() => (touchRef.current.left = false)}
              className="w-16 h-16 sm:w-18 sm:h-16 rounded-2xl bg-slate-800/85 border border-white/20 text-white text-[11px]"
            >
              <ChevronLeft className="w-6 h-6" />
            </TouchButton>
            <TouchButton
              label="Right"
              ariaLabel="Steer Right"
              onPress={() => (touchRef.current.right = true)}
              onRelease={() => (touchRef.current.right = false)}
              className="w-16 h-16 sm:w-18 sm:h-16 rounded-2xl bg-slate-800/85 border border-white/20 text-white text-[11px]"
            >
              <ChevronRight className="w-6 h-6" />
            </TouchButton>
          </div>

          <p className="hidden lg:block text-xs text-slate-400 text-center">
            PC: <strong className="text-white font-mono">← / →</strong> Steer ·{' '}
            <strong className="text-white font-mono">↑</strong> Accelerate ·{' '}
            <strong className="text-white font-mono">↓</strong> Brake ·{' '}
            <strong className="text-white font-mono">Space</strong> Nitro
          </p>

          {/* Right Side: Brake, Gas, Nitro */}
          <div className="flex items-center gap-2">
            <TouchButton
              label="Brake"
              onPress={() => (touchRef.current.brake = true)}
              onRelease={() => (touchRef.current.brake = false)}
              className="w-15 h-16 rounded-2xl bg-rose-900/75 border border-rose-400/40 text-rose-200 text-[11px]"
            >
              <ChevronDown className="w-5 h-5" />
            </TouchButton>
            <TouchButton
              label="Gas"
              ariaLabel="Accelerate"
              onPress={() => (touchRef.current.accel = true)}
              onRelease={() => (touchRef.current.accel = false)}
              className="w-16 h-16 rounded-2xl bg-emerald-600/85 border border-emerald-300/50 text-white text-[11px]"
            >
              <ChevronUp className="w-5 h-5" />
            </TouchButton>
            <TouchButton
              label="Nitro"
              disabled={hud.nitro < 5}
              onPress={() => (touchRef.current.boost = true)}
              onRelease={() => (touchRef.current.boost = false)}
              className="w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-fuchsia-500 border border-cyan-200/60 text-white text-[11px]"
            >
              <Zap className="w-5 h-5" />
            </TouchButton>
          </div>
        </div>
      ) : (
        <div className="px-4 py-2.5 bg-slate-900 border-t border-white/10 text-xs text-slate-400 text-center">
          PC: <strong className="text-white font-mono">← / →</strong> Steer ·{' '}
          <strong className="text-white font-mono">↑</strong> Accelerate ·{' '}
          <strong className="text-white font-mono">↓</strong> Brake ·{' '}
          <strong className="text-white font-mono">Space</strong> Nitro ·{' '}
          <strong className="text-white font-mono">P</strong> Pause
        </div>
      )}
    </div>
  );
};
