import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Gem,
  Shuffle,
  Lightbulb,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { gameAudio } from '../../utils/gameAudio';
import { ControlsGuide } from './common/ArcadeControls';

interface JewelMatchQuestGameProps {
  onBackToGames?: () => void;
}

type GemColor = 0 | 1 | 2 | 3 | 4 | 5;
type SpecialType = 'none' | 'lineH' | 'lineV' | 'bomb' | 'prism';
type Phase = 'MENU' | 'PLAYING' | 'PAUSED' | 'LEVEL_COMPLETE' | 'GAME_OVER' | 'VICTORY';

interface Cell {
  id: number;
  color: GemColor;
  special: SpecialType;
  popping?: boolean;
}

interface LevelDef {
  level: number;
  target: number;
  moves: number;
  name: string;
}

const LEVELS: LevelDef[] = [
  { level: 1, target: 900, moves: 18, name: 'Crystal Dawn' },
  { level: 2, target: 1500, moves: 20, name: 'Emerald Arch' },
  { level: 3, target: 2200, moves: 21, name: 'Ruby Vault' },
  { level: 4, target: 3000, moves: 22, name: 'Sapphire Tide' },
  { level: 5, target: 3900, moves: 23, name: 'Amber Spire' },
  { level: 6, target: 4900, moves: 24, name: 'Amethyst Hall' },
  { level: 7, target: 6000, moves: 25, name: 'Prism Sanctum' },
  { level: 8, target: 7400, moves: 26, name: 'Nova Ridge' },
  { level: 9, target: 9000, moves: 27, name: 'Starlight Crown' },
  { level: 10, target: 11000, moves: 28, name: 'Grand Treasury' },
];

const ROWS = 8;
const COLS = 8;
const GEM_COLORS = 6;
const STORAGE_KEY = 'pixallab_jewel_quest_best';

const GEM_META: { name: string; fill: string; highlight: string; shadow: string; glow: string }[] = [
  { name: 'Ruby', fill: '#ef4444', highlight: '#fca5a5', shadow: '#991b1b', glow: 'rgba(239,68,68,0.5)' },
  { name: 'Sapphire', fill: '#3b82f6', highlight: '#93c5fd', shadow: '#1e3a8a', glow: 'rgba(59,130,246,0.5)' },
  { name: 'Emerald', fill: '#10b981', highlight: '#6ee7b7', shadow: '#065f46', glow: 'rgba(16,185,129,0.5)' },
  { name: 'Topaz', fill: '#f59e0b', highlight: '#fde68a', shadow: '#92400e', glow: 'rgba(245,158,11,0.5)' },
  { name: 'Amethyst', fill: '#a855f7', highlight: '#d8b4fe', shadow: '#581c87', glow: 'rgba(168,85,247,0.5)' },
  { name: 'Diamond', fill: '#06b6d4', highlight: '#cffafe', shadow: '#155e75', glow: 'rgba(6,182,212,0.5)' },
];

// Distinct geometric silhouettes per gem type (color + shape accessibility)
const GemIcon: React.FC<{ cell: Cell }> = ({ cell }) => {
  if (cell.special === 'prism') {
    return (
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_0_10px_rgba(255,255,255,0.85)]">
        <defs>
          <radialGradient id="prismGrad" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#f472b6" />
            <stop offset="68%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#facc15" />
          </radialGradient>
        </defs>
        <polygon
          points="32,4 40,22 60,22 44,35 50,56 32,44 14,56 20,35 4,22 24,22"
          fill="url(#prismGrad)"
          stroke="#ffffff"
          strokeWidth="2.5"
        />
        <circle cx="32" cy="30" r="8" fill="#ffffff" fillOpacity="0.85" />
      </svg>
    );
  }

  const m = GEM_META[cell.color];
  const gid = `g-${cell.id}`;

  return (
    <svg viewBox="0 0 64 64" className="w-full h-full">
      <defs>
        <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={m.highlight} />
          <stop offset="48%" stopColor={m.fill} />
          <stop offset="100%" stopColor={m.shadow} />
        </linearGradient>
      </defs>

      {cell.color === 0 && (
        /* Ruby octagon */
        <polygon
          points="20,8 44,8 56,20 56,44 44,56 20,56 8,44 8,20"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}
      {cell.color === 1 && (
        /* Sapphire classic shield */
        <polygon
          points="32,6 54,20 48,50 32,58 16,50 10,20"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}
      {cell.color === 2 && (
        /* Emerald rounded cut */
        <rect
          x="11"
          y="8"
          width="42"
          height="48"
          rx="10"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}
      {cell.color === 3 && (
        /* Topaz hexagon */
        <polygon
          points="32,6 55,19 55,45 32,58 9,45 9,19"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}
      {cell.color === 4 && (
        /* Amethyst faceted circle */
        <circle
          cx="32"
          cy="32"
          r="24"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}
      {cell.color === 5 && (
        /* Diamond kite */
        <polygon
          points="32,5 57,32 32,59 7,32"
          fill={`url(#${gid})`}
          stroke={m.highlight}
          strokeWidth="1.8"
        />
      )}

      {/* Inner shine facet */}
      <polygon
        points="24,18 40,18 35,31 20,26"
        fill="#ffffff"
        fillOpacity="0.34"
      />

      {/* Special overlay markers */}
      {cell.special === 'lineH' && (
        <g stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round">
          <line x1="12" y1="32" x2="52" y2="32" />
          <polygon points="10,32 18,26 18,38" fill="#ffffff" stroke="none" />
          <polygon points="54,32 46,26 46,38" fill="#ffffff" stroke="none" />
        </g>
      )}
      {cell.special === 'lineV' && (
        <g stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round">
          <line x1="32" y1="12" x2="32" y2="52" />
          <polygon points="32,10 26,18 38,18" fill="#ffffff" stroke="none" />
          <polygon points="32,54 26,46 38,46" fill="#ffffff" stroke="none" />
        </g>
      )}
      {cell.special === 'bomb' && (
        <g>
          <circle cx="32" cy="32" r="14" fill="none" stroke="#fef08a" strokeWidth="3.5" strokeDasharray="6 4" />
          <circle cx="32" cy="32" r="6" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
};

let globalCellId = 1;
const randomColor = (): GemColor => Math.floor(Math.random() * GEM_COLORS) as GemColor;

const createFreshCell = (color?: GemColor, special: SpecialType = 'none'): Cell => ({
  id: globalCellId++,
  color: color ?? randomColor(),
  special,
});

function findMatchGroups(board: (Cell | null)[][]): { coords: [number, number][]; dir: 'h' | 'v' }[] {
  const groups: { coords: [number, number][]; dir: 'h' | 'v' }[] = [];

  // Horizontal runs
  for (let r = 0; r < ROWS; r++) {
    let c = 0;
    while (c < COLS) {
      const cell = board[r][c];
      if (!cell || cell.special === 'prism') {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < COLS && board[r][end] && board[r][end]!.special !== 'prism' && board[r][end]!.color === cell.color) {
        end++;
      }
      if (end - c >= 3) {
        const coords: [number, number][] = [];
        for (let k = c; k < end; k++) coords.push([r, k]);
        groups.push({ coords, dir: 'h' });
      }
      c = end;
    }
  }

  // Vertical runs
  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      const cell = board[r][c];
      if (!cell || cell.special === 'prism') {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < ROWS && board[end][c] && board[end][c]!.special !== 'prism' && board[end][c]!.color === cell.color) {
        end++;
      }
      if (end - r >= 3) {
        const coords: [number, number][] = [];
        for (let k = r; k < end; k++) coords.push([k, c]);
        groups.push({ coords, dir: 'v' });
      }
      r = end;
    }
  }

  return groups;
}

function findValidMove(board: (Cell | null)[][]): [[number, number], [number, number]] | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const neighbors: [number, number][] = [
        [r, c + 1],
        [r + 1, c],
      ];
      for (const [nr, nc] of neighbors) {
        if (nr >= ROWS || nc >= COLS) continue;
        const a = board[r][c];
        const b = board[nr][nc];
        if (!a || !b) continue;
        if (a.special === 'prism' || b.special === 'prism') {
          return [[r, c], [nr, nc]];
        }
        const clone = board.map((row) => row.slice());
        clone[r][c] = b;
        clone[nr][nc] = a;
        if (findMatchGroups(clone).length > 0) {
          return [[r, c], [nr, nc]];
        }
      }
    }
  }
  return null;
}

function createInitialBoard(): Cell[][] {
  for (let attempt = 0; attempt < 12; attempt++) {
    const grid: Cell[][] = [];
    for (let r = 0; r < ROWS; r++) {
      const row: Cell[] = [];
      for (let c = 0; c < COLS; c++) {
        let color = randomColor();
        while (
          (c >= 2 && row[c - 1].color === color && row[c - 2].color === color) ||
          (r >= 2 && grid[r - 1][c].color === color && grid[r - 2][c].color === color)
        ) {
          color = randomColor();
        }
        row.push(createFreshCell(color));
      }
      grid.push(row);
    }
    if (findValidMove(grid)) return grid;
  }
  // Safe fallback
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => createFreshCell())
  );
}

export const JewelMatchQuestGame: React.FC<JewelMatchQuestGameProps> = ({
  onBackToGames,
}) => {
  const [phase, setPhase] = useState<Phase>('MENU');
  const [levelIdx, setLevelIdx] = useState<number>(0);
  const [board, setBoard] = useState<Cell[][]>(() => createInitialBoard());
  const [score, setScore] = useState<number>(0);
  const [movesLeft, setMovesLeft] = useState<number>(LEVELS[0].moves);
  const [combo, setCombo] = useState<number>(0);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [cursor, setCursor] = useState<[number, number]>([3, 3]);
  const [keyboardActive, setKeyboardActive] = useState<boolean>(false);
  const [hintPair, setHintPair] = useState<[[number, number], [number, number]] | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(gameAudio.getSoundEnabled());
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(STORAGE_KEY) || 0);
    } catch {
      return 0;
    }
  });

  const dragStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef<boolean>(true);
  const idleTimerRef = useRef<number | null>(null);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, [clearTimers]);

  const currentLevel = LEVELS[levelIdx];

  const startLevel = useCallback(
    (idx: number, keepScore = false) => {
      clearTimers();
      const lvl = LEVELS[idx];
      setLevelIdx(idx);
      setBoard(createInitialBoard());
      setMovesLeft(lvl.moves);
      if (!keepScore) setScore(0);
      setCombo(0);
      setSelected(null);
      setHintPair(null);
      setIsBusy(false);
      setStatusBanner('');
      setPhase('PLAYING');
      gameAudio.playMove();
    },
    [clearTimers]
  );

  // Save best score
  useEffect(() => {
    if (score > bestScore) {
      setBestScore(score);
      try {
        localStorage.setItem(STORAGE_KEY, String(score));
      } catch {
        // ignore
      }
    }
  }, [score, bestScore]);

  // Idle hint pulse after 5s
  useEffect(() => {
    if (phase !== 'PLAYING' || isBusy) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }
    idleTimerRef.current = window.setTimeout(() => {
      const move = findValidMove(board);
      if (move && mountedRef.current) setHintPair(move);
    }, 5000);
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [phase, isBusy, board]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    gameAudio.setSoundEnabled(next);
  };

  const shuffleBoard = useCallback(() => {
    if (isBusy || phase !== 'PLAYING') return;
    setBoard(createInitialBoard());
    setSelected(null);
    setHintPair(null);
    setStatusBanner('Board Shuffled!');
    gameAudio.playPowerUp();
    schedule(() => setStatusBanner(''), 1100);
  }, [isBusy, phase, schedule]);

  const showHint = useCallback(() => {
    if (isBusy || phase !== 'PLAYING') return;
    const move = findValidMove(board);
    if (move) {
      setHintPair(move);
      gameAudio.playMove();
    } else {
      shuffleBoard();
    }
  }, [board, isBusy, phase, shuffleBoard]);

  const resolveBoard = useCallback(
    (
      initialGrid: Cell[][],
      swappedCoords: [[number, number], [number, number]],
      nextMovesLeft: number,
      baseScore: number
    ) => {
      let currentGrid: (Cell | null)[][] = initialGrid.map((r) => r.slice());
      let totalAdded = 0;
      let chainStep = 0;

      const stepResolve = () => {
        const groups = findMatchGroups(currentGrid);
        if (groups.length === 0) {
          // Ensure board has valid moves
          let finalBoard = currentGrid as Cell[][];
          if (!findValidMove(finalBoard)) {
            finalBoard = createInitialBoard();
            setStatusBanner('No moves — Auto Shuffled!');
            schedule(() => setStatusBanner(''), 1200);
          }
          setBoard(finalBoard);
          setIsBusy(false);
          setCombo(0);

          const finalScore = baseScore + totalAdded;
          if (finalScore >= LEVELS[levelIdx].target) {
            gameAudio.playVictory();
            if (levelIdx + 1 >= LEVELS.length) {
              setPhase('VICTORY');
            } else {
              setPhase('LEVEL_COMPLETE');
            }
          } else if (nextMovesLeft <= 0) {
            gameAudio.playGameOver();
            setPhase('GAME_OVER');
          }
          return;
        }

        chainStep += 1;
        setCombo(chainStep);
        gameAudio.playCombo(chainStep);

        const toClear = new Set<string>();
        const spawns: { r: number; c: number; color: GemColor; special: SpecialType }[] = [];
        const coordHits: Record<string, number> = {};

        groups.forEach((g) => {
          g.coords.forEach(([r, c]) => {
            const key = `${r},${c}`;
            toClear.add(key);
            coordHits[key] = (coordHits[key] || 0) + 1;
          });

          if (g.coords.length >= 4) {
            // Prefer spawning special where player swapped if applicable
            const anchor =
              g.coords.find(
                ([r, c]) =>
                  (r === swappedCoords[0][0] && c === swappedCoords[0][1]) ||
                  (r === swappedCoords[1][0] && c === swappedCoords[1][1])
              ) || g.coords[1];
            const sourceCell = currentGrid[anchor[0]][anchor[1]];
            if (sourceCell) {
              spawns.push({
                r: anchor[0],
                c: anchor[1],
                color: sourceCell.color,
                special:
                  g.coords.length >= 5
                    ? 'prism'
                    : g.dir === 'h'
                    ? 'lineH'
                    : 'lineV',
              });
            }
          }
        });

        // L or T intersection => Nova Bomb
        Object.entries(coordHits).forEach(([key, count]) => {
          if (count >= 2) {
            const [r, c] = key.split(',').map(Number);
            const cell = currentGrid[r][c];
            if (cell) {
              spawns.push({ r, c, color: cell.color, special: 'bomb' });
            }
          }
        });

        // Trigger cascading special gem effects
        const queue = Array.from(toClear);
        const processedSpecials = new Set<string>();
        while (queue.length > 0) {
          const key = queue.shift()!;
          if (processedSpecials.has(key)) continue;
          processedSpecials.add(key);
          const [r, c] = key.split(',').map(Number);
          const cell = currentGrid[r][c];
          if (!cell || cell.special === 'none') continue;
          if (cell.special === 'lineH') {
            for (let cc = 0; cc < COLS; cc++) {
              const nk = `${r},${cc}`;
              if (!toClear.has(nk)) {
                toClear.add(nk);
                queue.push(nk);
              }
            }
          } else if (cell.special === 'lineV') {
            for (let rr = 0; rr < ROWS; rr++) {
              const nk = `${rr},${c}`;
              if (!toClear.has(nk)) {
                toClear.add(nk);
                queue.push(nk);
              }
            }
          } else if (cell.special === 'bomb') {
            for (let rr = Math.max(0, r - 1); rr <= Math.min(ROWS - 1, r + 1); rr++) {
              for (let cc = Math.max(0, c - 1); cc <= Math.min(COLS - 1, c + 1); cc++) {
                const nk = `${rr},${cc}`;
                if (!toClear.has(nk)) {
                  toClear.add(nk);
                  queue.push(nk);
                }
              }
            }
          }
        }

        // Visual pop state
        const poppedGrid = currentGrid.map((row, r) =>
          row.map((cell, c) =>
            cell && toClear.has(`${r},${c}`) ? { ...cell, popping: true } : cell
          )
        ) as Cell[][];
        setBoard(poppedGrid);

        const gained = toClear.size * 50 * chainStep;
        totalAdded += gained;
        setScore(baseScore + totalAdded);
        if (chainStep >= 2) {
          setStatusBanner(`${chainStep}× Combo! +${gained}`);
        } else {
          setStatusBanner(`+${gained}`);
        }

        schedule(() => {
          // Clear cells and place newly forged specials
          toClear.forEach((key) => {
            const [r, c] = key.split(',').map(Number);
            currentGrid[r][c] = null;
          });
          spawns.forEach((sp) => {
            currentGrid[sp.r][sp.c] = createFreshCell(sp.color, sp.special);
          });

          // Gravity drop & refill from top
          for (let c = 0; c < COLS; c++) {
            const colItems: Cell[] = [];
            for (let r = ROWS - 1; r >= 0; r--) {
              if (currentGrid[r][c]) colItems.push(currentGrid[r][c]!);
            }
            while (colItems.length < ROWS) {
              colItems.push(createFreshCell());
            }
            for (let r = ROWS - 1; r >= 0; r--) {
              currentGrid[r][c] = colItems[ROWS - 1 - r];
            }
          }

          setBoard(currentGrid.map((r) => r.slice()) as Cell[][]);
          schedule(() => {
            setStatusBanner('');
            stepResolve();
          }, 210);
        }, 210);
      };

      stepResolve();
    },
    [levelIdx, schedule]
  );

  const attemptSwap = useCallback(
    (r1: number, c1: number, r2: number, c2: number) => {
      if (phase !== 'PLAYING' || isBusy) return;
      if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) return;
      if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

      setSelected(null);
      setHintPair(null);
      const a = board[r1][c1];
      const b = board[r2][c2];
      if (!a || !b) return;

      // Special Prism Star swap clears all gems of the other color!
      if (a.special === 'prism' || b.special === 'prism') {
        setIsBusy(true);
        const targetColor = a.special === 'prism' ? b.color : a.color;
        const nextMoves = movesLeft - 1;
        setMovesLeft(nextMoves);
        gameAudio.playSpecial();

        const working: (Cell | null)[][] = board.map((row) => row.slice());
        let cleared = 0;
        const popped = working.map((row, r) =>
          row.map((cell, c) => {
            if (
              cell &&
              (cell.color === targetColor ||
                (r === r1 && c === c1) ||
                (r === r2 && c === c2))
            ) {
              cleared++;
              return { ...cell, popping: true };
            }
            return cell;
          })
        ) as Cell[][];
        setBoard(popped);
        const gained = cleared * 95;
        const nextScore = score + gained;
        setScore(nextScore);
        setStatusBanner(`Prism Burst! +${gained}`);

        schedule(() => {
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const cell = working[r][c];
              if (
                cell &&
                (cell.color === targetColor ||
                  (r === r1 && c === c1) ||
                  (r === r2 && c === c2))
              ) {
                working[r][c] = null;
              }
            }
          }
          for (let c = 0; c < COLS; c++) {
            const colItems: Cell[] = [];
            for (let r = ROWS - 1; r >= 0; r--) {
              if (working[r][c]) colItems.push(working[r][c]!);
            }
            while (colItems.length < ROWS) colItems.push(createFreshCell());
            for (let r = ROWS - 1; r >= 0; r--) working[r][c] = colItems[ROWS - 1 - r];
          }
          const refilled = working as Cell[][];
          setBoard(refilled);
          schedule(() => {
            resolveBoard(refilled, [[r1, c1], [r2, c2]], nextMoves, nextScore);
          }, 180);
        }, 260);
        return;
      }

      const swapped = board.map((row) => row.slice());
      swapped[r1][c1] = b;
      swapped[r2][c2] = a;

      if (findMatchGroups(swapped).length === 0) {
        gameAudio.playError();
        setStatusBanner('No match there');
        schedule(() => setStatusBanner(''), 700);
        return;
      }

      setIsBusy(true);
      const nextMoves = movesLeft - 1;
      setMovesLeft(nextMoves);
      setBoard(swapped);
      schedule(() => {
        resolveBoard(swapped, [[r1, c1], [r2, c2]], nextMoves, score);
      }, 120);
    },
    [board, isBusy, movesLeft, phase, resolveBoard, schedule, score]
  );

  const handlePointerDown = (r: number, c: number, e: React.PointerEvent) => {
    if (phase !== 'PLAYING' || isBusy) return;
    setKeyboardActive(false);
    setCursor([r, c]);
    dragStartRef.current = { r, c, x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (r: number, c: number, e: React.PointerEvent) => {
    if (phase !== 'PLAYING' || isBusy) return;
    const start = dragStartRef.current;
    dragStartRef.current = null;

    if (start) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 18) {
        if (Math.abs(dx) > Math.abs(dy)) {
          attemptSwap(start.r, start.c, start.r, start.c + (dx > 0 ? 1 : -1));
        } else {
          attemptSwap(start.r, start.c, start.r + (dy > 0 ? 1 : -1), start.c);
        }
        return;
      }
    }

    // Tap/click-to-swap fallback
    if (!selected) {
      setSelected([r, c]);
      gameAudio.playMove();
    } else if (selected[0] === r && selected[1] === c) {
      setSelected(null);
    } else if (Math.abs(selected[0] - r) + Math.abs(selected[1] - c) === 1) {
      attemptSwap(selected[0], selected[1], r, c);
    } else {
      setSelected([r, c]);
      gameAudio.playMove();
    }
  };

  // PC Keyboard Navigation: Arrow keys move cursor, Enter/Space select or swap adjacent gems
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phase === 'PLAYING') {
          e.preventDefault();
          setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          e.preventDefault();
          setPhase('PLAYING');
        }
        return;
      }
      if (phase !== 'PLAYING' || isBusy) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) {
        e.preventDefault();
        setKeyboardActive(true);
      }

      if (e.code === 'ArrowUp') {
        setCursor(([r, c]) => [Math.max(0, r - 1), c]);
      } else if (e.code === 'ArrowDown') {
        setCursor(([r, c]) => [Math.min(ROWS - 1, r + 1), c]);
      } else if (e.code === 'ArrowLeft') {
        setCursor(([r, c]) => [r, Math.max(0, c - 1)]);
      } else if (e.code === 'ArrowRight') {
        setCursor(([r, c]) => [r, Math.min(COLS - 1, c + 1)]);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        const [r, c] = cursor;
        if (!selected) {
          setSelected([r, c]);
          gameAudio.playMove();
        } else if (selected[0] === r && selected[1] === c) {
          setSelected(null);
        } else if (Math.abs(selected[0] - r) + Math.abs(selected[1] - c) === 1) {
          attemptSwap(selected[0], selected[1], r, c);
        } else {
          setSelected([r, c]);
          gameAudio.playMove();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, isBusy, cursor, selected, attemptSwap]);

  const progressPct = Math.min(100, Math.round((score / currentLevel.target) * 100));

  const isHinted = (r: number, c: number) =>
    hintPair !== null &&
    ((hintPair[0][0] === r && hintPair[0][1] === c) ||
      (hintPair[1][0] === r && hintPair[1][1] === c));

  return (
    <div className="bg-slate-950 rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-900/90 border-b border-white/10">
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-200">
          <span className="flex items-center gap-1.5 text-amber-400">
            <Gem className="w-4 h-4" />
            <span>
              Level {currentLevel.level}: {currentLevel.name}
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
            onClick={showHint}
            title="Show Hint"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hint</span>
          </button>
          <button
            type="button"
            onClick={shuffleBoard}
            title="Shuffle Gems"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Shuffle</span>
          </button>
          {phase === 'PLAYING' || phase === 'PAUSED' ? (
            <button
              type="button"
              onClick={() => setPhase(phase === 'PAUSED' ? 'PLAYING' : 'PAUSED')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{phase === 'PAUSED' ? 'Resume' : 'Pause'}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => startLevel(levelIdx, false)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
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

      {/* Main Layout */}
      <div className="relative p-4 sm:p-6 bg-gradient-to-b from-slate-950 via-[#130d24] to-slate-950 flex flex-col items-center">
        {/* HUD Row */}
        <div className="w-full max-w-[520px] grid grid-cols-3 gap-3 mb-4">
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
            <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-white">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Target</div>
            <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-amber-300">
              {currentLevel.target.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Moves</div>
            <div
              className={`text-lg sm:text-xl font-black font-mono tabular-nums ${
                movesLeft <= 5 ? 'text-rose-400' : 'text-cyan-300'
              }`}
            >
              {movesLeft}
            </div>
          </div>
        </div>

        {/* Target Progress Bar */}
        <div className="w-full max-w-[520px] mb-4">
          <div className="h-2.5 rounded-full bg-slate-900 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="h-6 mt-1.5 flex items-center justify-center">
            {statusBanner ? (
              <span className="text-xs font-extrabold text-amber-300 tracking-wide">
                {statusBanner}
              </span>
            ) : combo >= 2 ? (
              <span className="text-xs font-extrabold text-fuchsia-300">
                {combo}× Cascade Active
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Drag/swipe or tap two adjacent gems to match
              </span>
            )}
          </div>
        </div>

        {/* 8x8 Gem Grid */}
        <div className="relative w-full max-w-[520px] aspect-square rounded-2xl bg-slate-900/80 border border-violet-400/25 p-2 sm:p-2.5 shadow-2xl touch-none select-none">
          <div className="grid grid-cols-8 grid-rows-8 gap-1 sm:gap-1.5 w-full h-full">
            {board.map((row, r) =>
              row.map((cell, c) => {
                const isSel = selected?.[0] === r && selected?.[1] === c;
                const isCur = keyboardActive && cursor[0] === r && cursor[1] === c;
                const hinted = isHinted(r, c);
                return (
                  <button
                    key={cell.id}
                    type="button"
                    aria-label={`${GEM_META[cell.color].name} gem at row ${r + 1}, column ${c + 1}`}
                    onPointerDown={(e) => handlePointerDown(r, c, e)}
                    onPointerUp={(e) => handlePointerUp(r, c, e)}
                    className={`relative rounded-xl p-1 sm:p-1.5 transition-all duration-150 flex items-center justify-center cursor-pointer touch-none ${
                      cell.popping
                        ? 'scale-125 opacity-0'
                        : isSel
                        ? 'bg-amber-400/25 ring-2 ring-amber-300 scale-105'
                        : isCur
                        ? 'bg-cyan-400/20 ring-2 ring-cyan-300 scale-[1.03]'
                        : hinted
                        ? 'bg-amber-400/20 ring-2 ring-amber-400 animate-pulse'
                        : 'bg-slate-950/60 hover:bg-slate-800/70'
                    }`}
                  >
                    <GemIcon cell={cell} />
                  </button>
                );
              })
            )}
          </div>

          {/* Menu Overlay + Pre-Game Controls Guide */}
          {phase === 'MENU' && (
            <div className="absolute inset-0 rounded-2xl bg-slate-950/88 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-6 text-center gap-3">
              <Gem className="w-10 h-10 text-amber-400" />
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Jewel Match Quest
              </h2>
              <ControlsGuide
                compact
                pcItems={[
                  { key: 'Click', action: 'Select & Swap' },
                  { key: 'Arrows', action: 'Move Cursor' },
                  { key: 'Enter/Space', action: 'Select / Swap' },
                  { key: 'P / Esc', action: 'Pause Game' },
                ]}
                mobileItems={[
                  { input: 'Tap Gem', action: 'Select & Swap' },
                  { input: 'Swipe', action: 'Swap Neighbor' },
                ]}
              />
              <button
                type="button"
                onClick={() => startLevel(0, false)}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-500 text-white text-sm font-extrabold flex items-center gap-2 shadow-xl active:scale-95 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Level 1</span>
              </button>
            </div>
          )}

          {/* Pause Overlay */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 rounded-2xl bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <h3 className="text-3xl font-black text-white mb-4">Paused</h3>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPhase('PLAYING')}
                  className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => startLevel(levelIdx, false)}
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

          {/* Level Complete Overlay */}
          {phase === 'LEVEL_COMPLETE' && (
            <div className="absolute inset-0 rounded-2xl bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <Trophy className="w-12 h-12 text-amber-400 mb-2" />
              <h3 className="text-2xl sm:text-3xl font-black text-white mb-1">
                Level {currentLevel.level} Complete!
              </h3>
              <p className="text-sm text-slate-300 font-mono mb-5">
                Score: {score.toLocaleString()}
              </p>
              <button
                type="button"
                onClick={() => startLevel(levelIdx + 1, true)}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <span>Next Level</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Game Over / Campaign Victory */}
          {(phase === 'GAME_OVER' || phase === 'VICTORY') && (
            <div className="absolute inset-0 rounded-2xl bg-slate-950/86 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <Trophy
                className={`w-12 h-12 mb-2 ${
                  phase === 'VICTORY' ? 'text-amber-400' : 'text-rose-400'
                }`}
              />
              <h3 className="text-2xl sm:text-3xl font-black text-white mb-1">
                {phase === 'VICTORY' ? 'Quest Complete!' : 'Out of Moves'}
              </h3>
              <p className="text-sm text-slate-300 font-mono mb-5">
                Final Score: {score.toLocaleString()} · Target: {currentLevel.target.toLocaleString()}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startLevel(phase === 'VICTORY' ? 0 : levelIdx, false)}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-amber-500 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{phase === 'VICTORY' ? 'Play Again' : 'Retry Level'}</span>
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

        {/* Special Gems Legend */}
        <div className="w-full max-w-[520px] mt-4 grid grid-cols-3 gap-2 text-[11px] text-slate-300 text-center">
          <div className="rounded-lg bg-slate-900/70 border border-white/10 py-1.5 px-2">
            Match 4: <span className="text-cyan-300 font-semibold">Line Beam</span>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-white/10 py-1.5 px-2">
            L / T Shape: <span className="text-amber-300 font-semibold">Nova Bomb</span>
          </div>
          <div className="rounded-lg bg-slate-900/70 border border-white/10 py-1.5 px-2">
            Match 5: <span className="text-fuchsia-300 font-semibold">Prism Star</span>
          </div>
        </div>
      </div>
    </div>
  );
};
