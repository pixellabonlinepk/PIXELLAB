import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Swords,
  Shield,
  Zap,
  ArrowUp,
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

interface StreetFighterArenaGameProps {
  onBackToGames?: () => void;
}

type FighterId = 'kairo' | 'vex';
type ArenaId = 'rooftop' | 'harbor' | 'courtyard';
type Phase = 'MENU' | 'FIGHTING' | 'ROUND_OVER' | 'PAUSED' | 'MATCH_OVER';
type ActionState =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'block'
  | 'punch'
  | 'kick'
  | 'special'
  | 'hit'
  | 'ko';

interface FighterConfig {
  id: FighterId;
  name: string;
  style: string;
  primary: string;
  secondary: string;
  accent: string;
  speed: number;
  power: number;
  specialName: string;
  specialDesc: string;
}

const FIGHTERS: Record<FighterId, FighterConfig> = {
  kairo: {
    id: 'kairo',
    name: 'Kairo',
    style: 'Balanced Striker',
    primary: '#dc2626',
    secondary: '#1e293b',
    accent: '#fb923c',
    speed: 320,
    power: 1.0,
    specialName: 'Ember Wave',
    specialDesc: 'Launches a blazing crescent projectile across the stage.',
  },
  vex: {
    id: 'vex',
    name: 'Vex',
    style: 'Agile Tactician',
    primary: '#2563eb',
    secondary: '#0f172a',
    accent: '#38bdf8',
    speed: 385,
    power: 0.94,
    specialName: 'Volt Dash',
    specialDesc: 'Lunges forward in an electrified high-speed strike.',
  },
};

interface ArenaConfig {
  id: ArenaId;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  glowColor: string;
  floorTop: string;
  floorBottom: string;
  railColor: string;
}

const ARENAS: Record<ArenaId, ArenaConfig> = {
  rooftop: {
    id: 'rooftop',
    name: 'Rainy Rooftop',
    skyTop: '#0b1120',
    skyMid: '#1e1b4b',
    skyBottom: '#312e81',
    glowColor: '#f43f5e',
    floorTop: '#1f2937',
    floorBottom: '#0f172a',
    railColor: '#334155',
  },
  harbor: {
    id: 'harbor',
    name: 'Sunset Pier',
    skyTop: '#1e1b4b',
    skyMid: '#7c2d12',
    skyBottom: '#ea580c',
    glowColor: '#fbbf24',
    floorTop: '#334155',
    floorBottom: '#1e293b',
    railColor: '#475569',
  },
  courtyard: {
    id: 'courtyard',
    name: 'Midnight Courtyard',
    skyTop: '#040914',
    skyMid: '#0f293a',
    skyBottom: '#164e63',
    glowColor: '#22d3ee',
    floorTop: '#1e293b',
    floorBottom: '#0b1120',
    railColor: '#38bdf8',
  },
};

interface FighterState {
  id: FighterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  energy: number;
  state: ActionState;
  stateTimer: number;
  hasHit: boolean;
  animTime: number;
  flashTimer: number;
  wins: number;
  comboCount: number;
  comboTimer: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  owner: 'player' | 'ai';
  color: string;
  radius: number;
  damage: number;
  life: number;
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

const LOGICAL_W = 960;
const LOGICAL_H = 540;
const GROUND_Y = 448;
const GRAVITY = 1950;
const JUMP_VEL = -760;

export const StreetFighterArenaGame: React.FC<StreetFighterArenaGameProps> = ({
  onBackToGames,
}) => {
  const controlMode = useControlMode();
  const [showTouchPad, setShowTouchPad] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const [selectedFighter, setSelectedFighter] = useState<FighterId>('kairo');
  const [selectedArena, setSelectedArena] = useState<ArenaId>('rooftop');
  const [phase, setPhase] = useState<Phase>('MENU');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(gameAudio.getSoundEnabled());
  const [hud, setHud] = useState({
    pHp: 100,
    aHp: 100,
    pEnergy: 35,
    aEnergy: 35,
    pWins: 0,
    aWins: 0,
    timer: 99,
    round: 1,
    banner: '',
    winner: '' as '' | 'player' | 'ai' | 'draw',
    pCombo: 0,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const touchRef = useRef({
    jump: false,
    block: false,
  });

  const simRef = useRef<{
    player: FighterState;
    ai: FighterState;
    projectiles: Projectile[];
    particles: Particle[];
    phase: Phase;
    round: number;
    timer: number;
    roundBannerTimer: number;
    roundBannerText: string;
    shakeTime: number;
    shakeMag: number;
    arenaId: ArenaId;
    aiThinkTimer: number;
    aiDesiredAction: 'idle' | 'approach' | 'retreat' | 'block' | 'jump';
    winner: '' | 'player' | 'ai' | 'draw';
    rainDrops: { x: number; y: number; len: number; speed: number }[];
  }>({
    player: makeFighter('kairo', 240, 1),
    ai: makeFighter('vex', 720, -1),
    projectiles: [],
    particles: [],
    phase: 'MENU',
    round: 1,
    timer: 99,
    roundBannerTimer: 0,
    roundBannerText: '',
    shakeTime: 0,
    shakeMag: 0,
    arenaId: 'rooftop',
    aiThinkTimer: 0.25,
    aiDesiredAction: 'approach',
    winner: '',
    rainDrops: Array.from({ length: 65 }, () => ({
      x: Math.random() * LOGICAL_W,
      y: Math.random() * LOGICAL_H,
      len: 12 + Math.random() * 14,
      speed: 420 + Math.random() * 240,
    })),
  });

  function makeFighter(id: FighterId, x: number, facing: 1 | -1): FighterState {
    return {
      id,
      x,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing,
      hp: 100,
      maxHp: 100,
      energy: 35,
      state: 'idle',
      stateTimer: 0,
      hasHit: false,
      animTime: 0,
      flashTimer: 0,
      wins: 0,
      comboCount: 0,
      comboTimer: 0,
    };
  }

  const spawnSparks = useCallback((x: number, y: number, color: string, count = 12) => {
    const arr = simRef.current.particles;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 280;
      arr.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 60,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }, []);

  const triggerAttack = useCallback(
    (side: 'player' | 'ai', type: 'punch' | 'kick' | 'special') => {
      const sim = simRef.current;
      if (sim.phase !== 'FIGHTING') return;
      const f = side === 'player' ? sim.player : sim.ai;
      if (
        f.state === 'hit' ||
        f.state === 'ko' ||
        f.state === 'punch' ||
        f.state === 'kick' ||
        f.state === 'special'
      ) {
        return;
      }
      if (type === 'special') {
        if (f.energy < 40) return;
        f.energy = Math.max(0, f.energy - 40);
        f.state = 'special';
        f.stateTimer = f.id === 'kairo' ? 0.44 : 0.42;
        f.hasHit = false;
        gameAudio.playSpecial();
        if (f.id === 'kairo') {
          sim.projectiles.push({
            x: f.x + f.facing * 48,
            y: f.y - 84,
            vx: f.facing * 590,
            owner: side,
            color: '#fb923c',
            radius: 22,
            damage: 18,
            life: 1.6,
          });
          spawnSparks(f.x + f.facing * 46, f.y - 84, '#fdba74', 10);
        } else {
          f.vx = f.facing * 690;
          spawnSparks(f.x, f.y - 68, '#38bdf8', 12);
        }
        return;
      }

      f.state = type;
      f.stateTimer = type === 'punch' ? 0.24 : 0.34;
      f.hasHit = false;
      gameAudio.playMove();
    },
    [spawnSparks]
  );

  const resetRound = useCallback(
    (keepWins: boolean) => {
      const sim = simRef.current;
      const enemyId: FighterId = selectedFighter === 'kairo' ? 'vex' : 'kairo';
      const pWins = keepWins ? sim.player.wins : 0;
      const aWins = keepWins ? sim.ai.wins : 0;
      sim.player = makeFighter(selectedFighter, 230, 1);
      sim.ai = makeFighter(enemyId, 730, -1);
      sim.player.wins = pWins;
      sim.ai.wins = aWins;
      sim.projectiles = [];
      sim.particles = [];
      sim.timer = 99;
      sim.round = keepWins ? sim.round + 1 : 1;
      sim.roundBannerText = `Round ${sim.round}`;
      sim.roundBannerTimer = 1.25;
      sim.arenaId = selectedArena;
      sim.phase = 'FIGHTING';
      sim.winner = '';
      setPhase('FIGHTING');
      setHud({
        pHp: 100,
        aHp: 100,
        pEnergy: 35,
        aEnergy: 35,
        pWins,
        aWins,
        timer: 99,
        round: sim.round,
        banner: `Round ${sim.round}`,
        winner: '',
        pCombo: 0,
      });
    },
    [selectedFighter, selectedArena]
  );

  const startMatch = useCallback(() => {
    resetRound(false);
  }, [resetRound]);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'FIGHTING') {
      sim.phase = 'PAUSED';
      setPhase('PAUSED');
    } else if (sim.phase === 'PAUSED') {
      sim.phase = 'FIGHTING';
      lastTimeRef.current = performance.now();
      setPhase('FIGHTING');
    }
  }, []);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code) &&
        simRef.current.phase === 'FIGHTING'
      ) {
        e.preventDefault();
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (simRef.current.phase === 'FIGHTING' || simRef.current.phase === 'PAUSED') {
          togglePause();
        }
        return;
      }
      keysRef.current.add(code);
      if (simRef.current.phase === 'FIGHTING' && !e.repeat) {
        if (code === 'KeyJ') triggerAttack('player', 'punch');
        if (code === 'KeyK') triggerAttack('player', 'kick');
        if (code === 'KeyL' || code === 'Space') triggerAttack('player', 'special');
      }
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
  }, [togglePause, triggerAttack]);

  // Apply damage helper
  const applyHit = useCallback(
    (
      attackerSide: 'player' | 'ai',
      damage: number,
      knockback: number,
      heavy: boolean,
      hitX: number,
      hitY: number
    ) => {
      const sim = simRef.current;
      const attacker = attackerSide === 'player' ? sim.player : sim.ai;
      const defender = attackerSide === 'player' ? sim.ai : sim.player;
      const isBlocking =
        defender.state === 'block' &&
        ((attacker.x < defender.x && defender.facing === -1) ||
          (attacker.x >= defender.x && defender.facing === 1));

      if (isBlocking) {
        const chip = Math.max(1, Math.round(damage * 0.22));
        defender.hp = Math.max(0, defender.hp - chip);
        defender.vx = attacker.facing * (knockback * 0.35);
        defender.energy = Math.min(100, defender.energy + 12);
        attacker.energy = Math.min(100, attacker.energy + 8);
        spawnSparks(hitX, hitY, '#38bdf8', 7);
        gameAudio.playBlock();
      } else {
        defender.hp = Math.max(0, defender.hp - damage);
        defender.vx = attacker.facing * knockback;
        defender.state = 'hit';
        defender.stateTimer = heavy ? 0.32 : 0.2;
        defender.flashTimer = 0.16;
        defender.energy = Math.min(100, defender.energy + 10);
        attacker.energy = Math.min(100, attacker.energy + 16);
        attacker.comboCount += 1;
        attacker.comboTimer = 1.6;
        sim.shakeTime = heavy ? 0.18 : 0.1;
        sim.shakeMag = heavy ? 9 : 4;
        spawnSparks(hitX, hitY, heavy ? '#fbbf24' : '#fb7185', heavy ? 16 : 10);
        gameAudio.playHit(heavy);
      }

      if (defender.hp <= 0) {
        defender.state = 'ko';
        attacker.wins += 1;
        sim.phase = 'ROUND_OVER';
        sim.roundBannerTimer = 2.0;
        if (attacker.wins >= 2) {
          sim.winner = attackerSide;
          sim.roundBannerText = attackerSide === 'player' ? 'Victory!' : 'Defeated';
          if (attackerSide === 'player') gameAudio.playVictory();
          else gameAudio.playGameOver();
        } else {
          sim.roundBannerText = attackerSide === 'player' ? 'K.O. — You Win Round' : 'K.O. — Rival Wins';
          gameAudio.playExplosion();
        }
        setPhase('ROUND_OVER');
      }
    },
    [spawnSparks]
  );

  // Main render + simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawFighter = (f: FighterState, nowSec: number) => {
      const cfg = FIGHTERS[f.id];
      const bob =
        f.state === 'idle' ? Math.sin(nowSec * 5 + (f.facing > 0 ? 0 : 2)) * 3 : 0;
      const stride = f.state === 'walk' ? Math.sin(f.animTime * 14) * 14 : 0;

      ctx.save();
      ctx.translate(f.x, f.y);

      // Ground contact shadow
      const heightRatio = Math.max(0.35, 1 - (GROUND_Y - f.y) / 260);
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(0, GROUND_Y - f.y + 4, 42 * heightRatio, 10 * heightRatio, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(f.facing, 1);

      if (f.state === 'ko') {
        ctx.translate(-12, -24);
        ctx.rotate(-Math.PI / 2.2);
      } else if (f.state === 'hit') {
        ctx.rotate(-0.18);
      } else if (f.state === 'special' && f.id === 'vex') {
        ctx.rotate(0.2);
      }

      const hitFlash = f.flashTimer > 0;
      const coatColor = hitFlash ? '#ffffff' : cfg.primary;
      const pantsColor = hitFlash ? '#e2e8f0' : cfg.secondary;
      const skinColor = hitFlash ? '#ffffff' : '#f1c29b';
      const accentColor = cfg.accent;

      // Legs
      ctx.lineCap = 'round';
      ctx.strokeStyle = pantsColor;
      ctx.lineWidth = 17;

      // Back leg
      ctx.beginPath();
      ctx.moveTo(-10, -56 + bob);
      if (f.state === 'kick') {
        ctx.lineTo(-16, -24);
        ctx.lineTo(-22, -4);
      } else {
        ctx.lineTo(-14 - stride * 0.6, -28);
        ctx.lineTo(-18 - stride, -6);
      }
      ctx.stroke();

      // Front leg
      ctx.beginPath();
      ctx.moveTo(10, -56 + bob);
      if (f.state === 'kick') {
        ctx.lineTo(44, -68);
        ctx.lineTo(78, -82);
      } else if (f.state === 'jump') {
        ctx.lineTo(18, -32);
        ctx.lineTo(4, -14);
      } else {
        ctx.lineTo(14 + stride * 0.6, -28);
        ctx.lineTo(18 + stride, -6);
      }
      ctx.stroke();

      // Shoes / wraps
      ctx.fillStyle = accentColor;
      if (f.state === 'kick') {
        ctx.beginPath();
        ctx.arc(80, -82, 10, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-26 - stride, -10, 20, 10);
        ctx.fillRect(10 + stride, -10, 22, 10);
      }

      // Torso
      ctx.fillStyle = coatColor;
      ctx.beginPath();
      ctx.roundRect(-24, -118 + bob, 48, 66, 10);
      ctx.fill();

      // Sash / belt
      ctx.fillStyle = accentColor;
      ctx.fillRect(-24, -66 + bob, 48, 10);

      // Flowing scarf / headband tail
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 7;
      const tailWave = Math.sin(nowSec * 10) * 10;
      ctx.beginPath();
      ctx.moveTo(-12, -138 + bob);
      ctx.quadraticCurveTo(-36, -132 + bob + tailWave, -56, -118 + bob - tailWave * 0.4);
      ctx.stroke();

      // Head
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(2, -138 + bob, 20, 0, Math.PI * 2);
      ctx.fill();

      // Hair
      ctx.fillStyle = f.id === 'kairo' ? '#111827' : '#312e81';
      ctx.beginPath();
      ctx.arc(0, -144 + bob, 20, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();

      // Headband
      ctx.fillStyle = accentColor;
      ctx.fillRect(-18, -146 + bob, 38, 7);

      // Determined eye
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, -139 + bob, 7, 3);

      // Arms
      ctx.strokeStyle = skinColor;
      ctx.lineWidth = 14;
      ctx.beginPath();
      if (f.state === 'block') {
        ctx.moveTo(10, -106 + bob);
        ctx.lineTo(28, -120 + bob);
        ctx.lineTo(24, -144 + bob);
        ctx.stroke();

        // Guard shield arc
        ctx.strokeStyle = 'rgba(56,189,248,0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(28, -100 + bob, 44, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      } else if (f.state === 'punch') {
        ctx.moveTo(10, -104 + bob);
        ctx.lineTo(78, -104 + bob);
        ctx.stroke();
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(82, -104 + bob, 11, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.state === 'special') {
        ctx.moveTo(8, -102 + bob);
        ctx.lineTo(54, -92 + bob);
        ctx.stroke();
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(58, -92 + bob, 16, 0, Math.PI * 2);
        ctx.fill();
        if (f.id === 'vex') {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-40, -120);
          ctx.lineTo(68, -88);
          ctx.lineTo(-20, -45);
          ctx.stroke();
        }
      } else {
        ctx.moveTo(8, -104 + bob);
        ctx.lineTo(28, -88 + bob);
        ctx.lineTo(36, -102 + bob);
        ctx.stroke();
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        ctx.arc(38, -104 + bob, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawArena = (arena: ArenaConfig, nowSec: number, dt: number) => {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      skyGrad.addColorStop(0, arena.skyTop);
      skyGrad.addColorStop(0.55, arena.skyMid);
      skyGrad.addColorStop(1, arena.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, LOGICAL_W, GROUND_Y);

      // Ambient horizon glow orb / sun / moon
      const orbGrad = ctx.createRadialGradient(
        LOGICAL_W / 2,
        210,
        18,
        LOGICAL_W / 2,
        210,
        220
      );
      orbGrad.addColorStop(0, arena.glowColor + 'cc');
      orbGrad.addColorStop(0.4, arena.glowColor + '33');
      orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, 210, 220, 0, Math.PI * 2);
      ctx.fill();

      // Distant skyline silhouettes
      const buildings = [
        [20, 180, 90],
        [120, 140, 68],
        [200, 220, 110],
        [330, 170, 74],
        [430, 250, 95],
        [545, 160, 82],
        [640, 210, 100],
        [755, 130, 80],
        [850, 190, 98],
      ];
      ctx.fillStyle = 'rgba(7, 11, 22, 0.72)';
      buildings.forEach(([x, h, w]) => {
        ctx.fillRect(x, GROUND_Y - h, w, h);
        // Subtle lit windows
        ctx.fillStyle = arena.glowColor + '55';
        for (let wy = GROUND_Y - h + 16; wy < GROUND_Y - 40; wy += 24) {
          for (let wx = x + 12; wx < x + w - 16; wx += 20) {
            if ((wx + wy) % 3 !== 0) {
              ctx.fillRect(wx, wy, 7, 10);
            }
          }
        }
        ctx.fillStyle = 'rgba(7, 11, 22, 0.72)';
      });

      // Stage railing
      ctx.strokeStyle = arena.railColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y - 44);
      ctx.lineTo(LOGICAL_W, GROUND_Y - 44);
      ctx.stroke();
      for (let x = 24; x < LOGICAL_W; x += 72) {
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y - 44);
        ctx.lineTo(x, GROUND_Y);
        ctx.stroke();
      }

      // Arena floor deck with perspective lines
      const floorGrad = ctx.createLinearGradient(0, GROUND_Y, 0, LOGICAL_H);
      floorGrad.addColorStop(0, arena.floorTop);
      floorGrad.addColorStop(1, arena.floorBottom);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);

      ctx.strokeStyle = arena.glowColor + '44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(LOGICAL_W, GROUND_Y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(LOGICAL_W / 2 + i * 78, GROUND_Y);
        ctx.lineTo(LOGICAL_W / 2 + i * 165, LOGICAL_H);
        ctx.stroke();
      }

      // Soft rain streaks on rooftop arena
      if (arena.id === 'rooftop') {
        ctx.strokeStyle = 'rgba(186,230,253,0.22)';
        ctx.lineWidth = 1.5;
        simRef.current.rainDrops.forEach((drop) => {
          drop.y += drop.speed * dt;
          drop.x -= 60 * dt;
          if (drop.y > LOGICAL_H) {
            drop.y = -20;
            drop.x = Math.random() * (LOGICAL_W + 120);
          }
          ctx.beginPath();
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - 4, drop.y + drop.len);
          ctx.stroke();
        });
      }

      // Subtle glowing lanterns on harbor / courtyard
      if (arena.id === 'harbor' || arena.id === 'courtyard') {
        const pulse = 0.75 + Math.sin(nowSec * 3) * 0.25;
        [160, 800].forEach((lx) => {
          ctx.fillStyle = arena.glowColor + Math.round(pulse * 220).toString(16).padStart(2, '0');
          ctx.beginPath();
          ctx.arc(lx, GROUND_Y - 70, 9, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    };

    const tick = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - (lastTimeRef.current || nowMs)) / 1000);
      lastTimeRef.current = nowMs;
      const nowSec = nowMs / 1000;
      const sim = simRef.current;

      if (sim.phase === 'FIGHTING') {
        // Round timer
        if (sim.roundBannerTimer > 0) {
          sim.roundBannerTimer = Math.max(0, sim.roundBannerTimer - dt);
        } else {
          sim.timer = Math.max(0, sim.timer - dt);
          if (sim.timer <= 0) {
            sim.phase = 'ROUND_OVER';
            sim.roundBannerTimer = 2.0;
            if (sim.player.hp > sim.ai.hp) {
              sim.player.wins += 1;
              sim.roundBannerText = 'Time Over — You Win';
              if (sim.player.wins >= 2) {
                sim.winner = 'player';
                gameAudio.playVictory();
              }
            } else if (sim.ai.hp > sim.player.hp) {
              sim.ai.wins += 1;
              sim.roundBannerText = 'Time Over — Rival Wins';
              if (sim.ai.wins >= 2) {
                sim.winner = 'ai';
                gameAudio.playGameOver();
              }
            } else {
              sim.roundBannerText = 'Double Draw!';
            }
            setPhase('ROUND_OVER');
          }
        }

        const p = sim.player;
        const a = sim.ai;
        const keys = keysRef.current;
        const touch = touchRef.current;

        // Facing
        if (p.state !== 'special') p.facing = p.x <= a.x ? 1 : -1;
        if (a.state !== 'special') a.facing = a.x <= p.x ? 1 : -1;

        // Player input (PC Keyboard + Virtual Joystick + Touch Buttons)
        const pCanMove = ['idle', 'walk', 'jump', 'block'].includes(p.state);
        if (pCanMove) {
          const joy = joyRef.current;
          const moveLeft = keys.has('KeyA') || keys.has('ArrowLeft') || joy.x < -0.25;
          const moveRight = keys.has('KeyD') || keys.has('ArrowRight') || joy.x > 0.25;
          const wantJump =
            keys.has('KeyW') || keys.has('ArrowUp') || touch.jump || joy.y < -0.62;
          const wantBlock =
            keys.has('KeyS') || keys.has('ArrowDown') || touch.block || joy.y > 0.62;
          const pCfg = FIGHTERS[p.id];

          if (wantBlock && p.y >= GROUND_Y) {
            p.state = 'block';
            p.vx = 0;
          } else {
            if (moveLeft && !moveRight) {
              const mag = joy.x < -0.25 ? Math.min(1, Math.abs(joy.x) * 1.15) : 1;
              p.vx = -pCfg.speed * mag;
              if (p.y >= GROUND_Y) p.state = 'walk';
            } else if (moveRight && !moveLeft) {
              const mag = joy.x > 0.25 ? Math.min(1, Math.abs(joy.x) * 1.15) : 1;
              p.vx = pCfg.speed * mag;
              if (p.y >= GROUND_Y) p.state = 'walk';
            } else {
              p.vx *= 0.7;
              if (p.y >= GROUND_Y) p.state = 'idle';
            }
            if (wantJump && p.y >= GROUND_Y) {
              p.vy = JUMP_VEL;
              p.state = 'jump';
              gameAudio.playJump();
            }
          }
        }

        // Smart AI decision loop
        sim.aiThinkTimer -= dt;
        const dist = Math.abs(p.x - a.x);
        if (sim.aiThinkTimer <= 0) {
          sim.aiThinkTimer = 0.22 + Math.random() * 0.28;
          const r = Math.random();
          if (dist < 115) {
            if (p.state === 'punch' || p.state === 'kick') {
              sim.aiDesiredAction = r < 0.45 ? 'block' : 'retreat';
            } else if (r < 0.36) {
              triggerAttack('ai', 'punch');
            } else if (r < 0.65) {
              triggerAttack('ai', 'kick');
            } else if (r < 0.78 && a.energy >= 40) {
              triggerAttack('ai', 'special');
            } else {
              sim.aiDesiredAction = 'retreat';
            }
          } else if (dist < 280) {
            if (r < 0.22 && a.energy >= 40) {
              triggerAttack('ai', 'special');
            } else if (r < 0.72) {
              sim.aiDesiredAction = 'approach';
            } else if (r < 0.85) {
              sim.aiDesiredAction = 'jump';
            } else {
              sim.aiDesiredAction = 'block';
            }
          } else {
            sim.aiDesiredAction = r < 0.2 && a.energy >= 40 ? 'approach' : 'approach';
            if (r < 0.18 && a.energy >= 40 && a.id === 'kairo') {
              triggerAttack('ai', 'special');
            }
          }
        }

        const aCanMove = ['idle', 'walk', 'jump', 'block'].includes(a.state);
        if (aCanMove) {
          const aCfg = FIGHTERS[a.id];
          if (sim.aiDesiredAction === 'approach') {
            a.vx = a.facing * aCfg.speed * 0.82;
            if (a.y >= GROUND_Y) a.state = 'walk';
          } else if (sim.aiDesiredAction === 'retreat') {
            a.vx = -a.facing * aCfg.speed * 0.65;
            if (a.y >= GROUND_Y) a.state = 'walk';
          } else if (sim.aiDesiredAction === 'block' && a.y >= GROUND_Y) {
            a.vx = 0;
            a.state = 'block';
          } else if (sim.aiDesiredAction === 'jump' && a.y >= GROUND_Y) {
            a.vy = JUMP_VEL;
            a.state = 'jump';
            sim.aiDesiredAction = 'approach';
          } else {
            a.vx *= 0.7;
            if (a.y >= GROUND_Y) a.state = 'idle';
          }
        }

        // Update both fighters physics & melee hit detection
        [
          { f: p, side: 'player' as const, opp: a },
          { f: a, side: 'ai' as const, opp: p },
        ].forEach(({ f, side, opp }) => {
          f.animTime += dt;
          if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
          if (f.comboTimer > 0) {
            f.comboTimer = Math.max(0, f.comboTimer - dt);
            if (f.comboTimer === 0) f.comboCount = 0;
          }

          // Gentle energy trickle
          f.energy = Math.min(100, f.energy + dt * 5.2);

          // Integrate
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.y < GROUND_Y) {
            f.vy += GRAVITY * dt;
          } else {
            f.y = GROUND_Y;
            f.vy = 0;
            if (f.state === 'jump') f.state = 'idle';
          }

          // Arena bounds
          f.x = Math.max(58, Math.min(LOGICAL_W - 58, f.x));

          // Active attack timers
          if (f.stateTimer > 0) {
            f.stateTimer -= dt;
            if (
              !f.hasHit &&
              (f.state === 'punch' ||
                f.state === 'kick' ||
                (f.state === 'special' && f.id === 'vex'))
            ) {
              const reach = f.state === 'punch' ? 102 : f.state === 'kick' ? 118 : 112;
              const dx = (opp.x - f.x) * f.facing;
              const dy = Math.abs(opp.y - f.y);
              if (dx > 0 && dx < reach && dy < 95) {
                f.hasHit = true;
                const dmg =
                  f.state === 'punch'
                    ? 8 * FIGHTERS[f.id].power
                    : f.state === 'kick'
                    ? 13 * FIGHTERS[f.id].power
                    : 20;
                const kb = f.state === 'punch' ? 180 : f.state === 'kick' ? 280 : 420;
                applyHit(
                  side,
                  Math.round(dmg),
                  kb,
                  f.state !== 'punch',
                  opp.x - f.facing * 20,
                  opp.y - 96
                );
              }
            }
            if (f.stateTimer <= 0 && f.state !== 'ko') {
              f.state = f.y < GROUND_Y ? 'jump' : 'idle';
              f.vx *= 0.4;
            }
          }
        });

        // Prevent fighters from overlapping tightly on ground
        const gap = Math.abs(p.x - a.x);
        if (gap < 54 && Math.abs(p.y - a.y) < 70) {
          const push = (54 - gap) / 2;
          if (p.x <= a.x) {
            p.x -= push;
            a.x += push;
          } else {
            p.x += push;
            a.x -= push;
          }
        }

        // Update projectiles
        for (let i = sim.projectiles.length - 1; i >= 0; i--) {
          const pr = sim.projectiles[i];
          pr.x += pr.vx * dt;
          pr.life -= dt;
          const target = pr.owner === 'player' ? sim.ai : sim.player;
          if (
            Math.abs(pr.x - target.x) < 38 &&
            pr.y > target.y - 148 &&
            pr.y < target.y
          ) {
            applyHit(pr.owner, pr.damage, 340, true, pr.x, pr.y);
            sim.projectiles.splice(i, 1);
            continue;
          }
          if (pr.life <= 0 || pr.x < -40 || pr.x > LOGICAL_W + 40) {
            sim.projectiles.splice(i, 1);
          }
        }

        setHud({
          pHp: Math.max(0, Math.round(p.hp)),
          aHp: Math.max(0, Math.round(a.hp)),
          pEnergy: Math.round(p.energy),
          aEnergy: Math.round(a.energy),
          pWins: p.wins,
          aWins: a.wins,
          timer: Math.ceil(sim.timer),
          round: sim.round,
          banner: sim.roundBannerTimer > 0 ? sim.roundBannerText : '',
          winner: sim.winner,
          pCombo: p.comboCount,
        });
      } else if (sim.phase === 'ROUND_OVER') {
        sim.roundBannerTimer -= dt;
        if (sim.roundBannerTimer <= 0) {
          if (sim.player.wins >= 2 || sim.ai.wins >= 2) {
            sim.phase = 'MATCH_OVER';
            setPhase('MATCH_OVER');
          } else {
            resetRound(true);
          }
        }
      }

      // Particles & screen shake
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 420 * dt;
        pt.life -= dt;
        if (pt.life <= 0) sim.particles.splice(i, 1);
      }
      if (sim.shakeTime > 0) sim.shakeTime = Math.max(0, sim.shakeTime - dt);

      // Render frame
      ctx.save();
      if (sim.shakeTime > 0) {
        ctx.translate(
          (Math.random() - 0.5) * sim.shakeMag * 2,
          (Math.random() - 0.5) * sim.shakeMag * 2
        );
      }
      drawArena(ARENAS[sim.arenaId], nowSec, dt);
      drawFighter(sim.player, nowSec);
      drawFighter(sim.ai, nowSec);

      // Draw projectiles
      sim.projectiles.forEach((pr) => {
        const g = ctx.createRadialGradient(pr.x, pr.y, 4, pr.x, pr.y, pr.radius * 1.6);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, pr.color);
        g.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, pr.radius * 1.6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw sparks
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

    lastTimeRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [applyHit, resetRound, triggerAttack]);

  // Keep menu preview arena synced
  useEffect(() => {
    if (phase === 'MENU') {
      simRef.current.arenaId = selectedArena;
      simRef.current.player = makeFighter(selectedFighter, 230, 1);
      simRef.current.ai = makeFighter(selectedFighter === 'kairo' ? 'vex' : 'kairo', 730, -1);
    }
  }, [selectedFighter, selectedArena, phase]);

  const playerCfg = FIGHTERS[selectedFighter];
  const aiCfg = FIGHTERS[selectedFighter === 'kairo' ? 'vex' : 'kairo'];

  return (
    <div className="bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
      {/* Top Arcade Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
          <span className="flex items-center gap-1.5 text-rose-400">
            <Swords className="w-4 h-4" />
            <span>Round {hud.round} / Best of 3</span>
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-300 font-mono tabular-nums">
            {ARENAS[selectedArena].name}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTouchPad((v) => !v)}
            title="Toggle On-Screen Touch Controls"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
              showTouchPad
                ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                : 'bg-slate-800 text-slate-300 border-white/10'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Touch UI</span>
          </button>

          {phase === 'FIGHTING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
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
            onClick={startMatch}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Arena Stage Container */}
      <div className="relative w-full aspect-video bg-slate-950 select-none touch-none">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          className="w-full h-full block touch-none"
        />

        {/* In-Fight HUD Overlay */}
        {phase !== 'MENU' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-5 flex items-start justify-between gap-3">
            {/* Player HP & Special */}
            <div className="flex-1 max-w-[40%]">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-white mb-1">
                <span className="truncate">{playerCfg.name} (You)</span>
                <span className="font-mono tabular-nums">{hud.pHp} HP</span>
              </div>
              <div className="h-3.5 sm:h-4 rounded-full bg-slate-950/85 border border-white/20 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-100"
                  style={{ width: `${hud.pHp}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="flex-1 h-2 rounded-full bg-slate-950/80 border border-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.pEnergy >= 40 ? 'bg-cyan-400' : 'bg-sky-700'
                    }`}
                    style={{ width: `${hud.pEnergy}%` }}
                  />
                </div>
                <div className="flex gap-1">
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`w-2.5 h-2.5 rounded-full border border-white/30 ${
                        hud.pWins > i ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
              {hud.pCombo >= 2 && (
                <div className="mt-2 inline-block px-2 py-0.5 rounded bg-amber-500/90 text-slate-950 text-[11px] font-extrabold">
                  {hud.pCombo} Hit Combo
                </div>
              )}
            </div>

            {/* Center Timer */}
            <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-950/85 border border-white/20 flex items-center justify-center shadow-lg">
              <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-white">
                {hud.timer}
              </span>
            </div>

            {/* AI HP & Special */}
            <div className="flex-1 max-w-[40%]">
              <div className="flex items-center justify-between text-[11px] sm:text-xs font-bold text-white mb-1">
                <span className="font-mono tabular-nums">{hud.aHp} HP</span>
                <span className="truncate">{aiCfg.name} (AI)</span>
              </div>
              <div className="h-3.5 sm:h-4 rounded-full bg-slate-950/85 border border-white/20 overflow-hidden flex justify-end">
                <div
                  className="h-full bg-gradient-to-l from-sky-500 to-indigo-400 transition-all duration-100"
                  style={{ width: `${hud.aHp}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`w-2.5 h-2.5 rounded-full border border-white/30 ${
                        hud.aWins > i ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex-1 h-2 rounded-full bg-slate-950/80 border border-white/10 overflow-hidden flex justify-end">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.aEnergy >= 40 ? 'bg-amber-400' : 'bg-indigo-700'
                    }`}
                    style={{ width: `${hud.aEnergy}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Round Callout Banner */}
        {hud.banner && (phase === 'FIGHTING' || phase === 'ROUND_OVER') && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="px-7 py-3 rounded-xl bg-slate-950/80 border border-amber-400/50 text-white text-2xl sm:text-4xl font-black tracking-tight shadow-2xl">
              {hud.banner}
            </div>
          </div>
        )}

        {/* Character & Arena Selection Menu + Controls Guide */}
        {phase === 'MENU' && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-xs flex flex-col items-center justify-start sm:justify-center p-3 sm:p-5 overflow-y-auto gap-2.5">
            <h2 className="text-xl sm:text-3xl font-black text-white tracking-tight">
              Street Fighter Arena
            </h2>

            {/* Fighter Pickers */}
            <div className="grid grid-cols-2 gap-2.5 w-full max-w-lg">
              {(['kairo', 'vex'] as FighterId[]).map((fid) => {
                const f = FIGHTERS[fid];
                const active = selectedFighter === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setSelectedFighter(fid)}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      active
                        ? 'bg-slate-800/95 border-amber-400 shadow-lg shadow-amber-500/15'
                        : 'bg-slate-900/80 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-sm font-extrabold text-white">{f.name}</span>
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: f.primary }}
                      />
                    </div>
                    <p className="text-[11px] font-semibold text-amber-300">{f.style}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                      Special: {f.specialName}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Arena Pickers */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {(['rooftop', 'harbor', 'courtyard'] as ArenaId[]).map((aid) => (
                <button
                  key={aid}
                  type="button"
                  onClick={() => setSelectedArena(aid)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedArena === aid
                      ? 'bg-rose-600 text-white border-rose-400'
                      : 'bg-slate-900/80 text-slate-300 border-white/15 hover:border-white/35'
                  }`}
                >
                  {ARENAS[aid].name}
                </button>
              ))}
            </div>

            {/* Pre-Game Dual Controls Guide */}
            <ControlsGuide
              compact
              pcItems={[
                { key: 'A / D', action: 'Move Left / Right' },
                { key: 'W / S', action: 'Jump / Block' },
                { key: 'J / K', action: 'Punch / Kick' },
                { key: 'L', action: 'Special Attack' },
              ]}
              mobileItems={[
                { input: 'Joystick', action: 'Move Fighter' },
                { input: 'Jump / Block', action: 'Dodge & Guard' },
                { input: 'Punch / Kick', action: 'Light & Heavy' },
                { input: 'Special', action: 'Energy Attack' },
              ]}
            />

            <button
              type="button"
              onClick={startMatch}
              className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 hover:from-rose-500 hover:to-orange-400 text-white text-sm font-extrabold flex items-center gap-2 shadow-xl shadow-rose-600/30 transition-all active:scale-95 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Fight</span>
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {phase === 'PAUSED' && (
          <div className="absolute inset-0 bg-slate-950/78 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <h3 className="text-3xl font-black text-white mb-2">Paused</h3>
            <p className="text-xs sm:text-sm text-slate-300 mb-5">
              Press Resume or P to jump back into the arena.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={startMatch}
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

        {/* Match Over Overlay */}
        {phase === 'MATCH_OVER' && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
            <Trophy
              className={`w-12 h-12 mb-2 ${
                hud.winner === 'player' ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <h3 className="text-3xl sm:text-4xl font-black text-white mb-1">
              {hud.winner === 'player' ? 'Victory!' : 'Defeated'}
            </h3>
            <p className="text-sm text-slate-300 mb-5 font-mono tabular-nums">
              Final Score: {hud.pWins} – {hud.aWins}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={startMatch}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rematch</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  simRef.current.phase = 'MENU';
                  setPhase('MENU');
                }}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold cursor-pointer"
              >
                Change Fighter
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

      {/* Responsive Dual Controls Deck (Kept below stage so visuals stay completely clear) */}
      {showTouchPad && (
        <div className="px-3 sm:px-5 py-3.5 bg-slate-900/95 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 touch-none select-none">
          {/* Left Side: Virtual Joystick */}
          <VirtualJoystick
            size={controlMode.isCompact ? 104 : 112}
            label="Move"
            accentColor="rose"
            onChange={(vec) => {
              joyRef.current = vec;
            }}
          />

          {/* Center PC Keyboard Reference (Desktop) */}
          <div className="hidden lg:flex flex-col items-center gap-1 text-xs text-slate-400">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              PC Keyboard
            </span>
            <span>
              <strong className="text-white font-mono">A/D</strong> Move ·{' '}
              <strong className="text-white font-mono">W</strong> Jump ·{' '}
              <strong className="text-white font-mono">S</strong> Block
            </span>
            <span>
              <strong className="text-white font-mono">J</strong> Punch ·{' '}
              <strong className="text-white font-mono">K</strong> Kick ·{' '}
              <strong className="text-white font-mono">L</strong> Special
            </span>
          </div>

          {/* Right Side: Action Buttons Grid (Jump, Block, Punch, Kick, Special) */}
          <div className="grid grid-cols-3 gap-2">
            <TouchButton
              label="Jump"
              onPress={() => (touchRef.current.jump = true)}
              onRelease={() => (touchRef.current.jump = false)}
              className="w-16 h-13 sm:w-18 sm:h-14 rounded-xl bg-slate-800/80 border border-white/20 text-white text-[11px]"
            >
              <ArrowUp className="w-4 h-4 mb-0.5 text-emerald-300" />
            </TouchButton>
            <TouchButton
              label="Block"
              onPress={() => (touchRef.current.block = true)}
              onRelease={() => (touchRef.current.block = false)}
              className="w-16 h-13 sm:w-18 sm:h-14 rounded-xl bg-sky-900/65 border border-sky-400/40 text-sky-200 text-[11px]"
            >
              <Shield className="w-4 h-4 mb-0.5 text-sky-300" />
            </TouchButton>
            <TouchButton
              label="Special"
              disabled={hud.pEnergy < 40}
              onTap={() => triggerAttack('player', 'special')}
              className={`w-16 h-13 sm:w-18 sm:h-14 rounded-xl border text-[11px] ${
                hud.pEnergy >= 40
                  ? 'bg-cyan-500/85 border-cyan-200/60 text-slate-950 shadow-lg shadow-cyan-500/25'
                  : 'bg-slate-800/60 border-white/10 text-slate-400'
              }`}
            >
              <Zap className="w-4 h-4 mb-0.5" />
            </TouchButton>
            <TouchButton
              label="Punch"
              onTap={() => triggerAttack('player', 'punch')}
              className="col-span-1 w-16 h-13 sm:w-18 sm:h-14 rounded-xl bg-amber-500/80 border border-amber-200/50 text-slate-950 text-xs shadow-lg shadow-amber-500/15"
            />
            <TouchButton
              label="Kick"
              onTap={() => triggerAttack('player', 'kick')}
              className="col-span-2 h-13 sm:h-14 rounded-xl bg-rose-600/85 border border-rose-300/50 text-white text-xs shadow-lg shadow-rose-500/20"
            />
          </div>
        </div>
      )}

      {!showTouchPad && (
        <div className="px-4 py-2.5 bg-slate-900 border-t border-white/10 text-xs text-slate-400 text-center">
          PC: <strong className="text-white font-mono">A/D</strong> Move ·{' '}
          <strong className="text-white font-mono">W</strong> Jump ·{' '}
          <strong className="text-white font-mono">S</strong> Block ·{' '}
          <strong className="text-white font-mono">J</strong> Punch ·{' '}
          <strong className="text-white font-mono">K</strong> Kick ·{' '}
          <strong className="text-white font-mono">L</strong> Special ·{' '}
          <strong className="text-white font-mono">P</strong> Pause
        </div>
      )}
    </div>
  );
};
