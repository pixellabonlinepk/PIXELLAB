import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Smartphone, Monitor } from 'lucide-react';

export interface ControlMode {
  isTouch: boolean;
  isCompact: boolean;
  isLandscape: boolean;
}

/**
 * Automatically detects mobile, tablet, touch, and landscape orientation.
 * Updates dynamically on resize or orientation change.
 */
export function useControlMode(): ControlMode {
  const getSnapshot = (): ControlMode => {
    if (typeof window === 'undefined') {
      return { isTouch: false, isCompact: false, isLandscape: true };
    }
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const hasTouchPoints = (navigator.maxTouchPoints ?? 0) > 0;
    const width = window.innerWidth;
    const height = window.innerHeight;
    return {
      isTouch: coarse || hasTouchPoints || width < 1024,
      isCompact: width < 768,
      isLandscape: width > height,
    };
  };

  const [mode, setMode] = useState<ControlMode>(getSnapshot);

  useEffect(() => {
    const update = () => setMode(getSnapshot());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (mq?.addEventListener) mq.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      if (mq?.removeEventListener) mq.removeEventListener('change', update);
    };
  }, []);

  return mode;
}

/**
 * Smooth pointer-captured virtual joystick for touch & mouse testing.
 * Reports normalized { x: -1..1, y: -1..1 } vector with instant response.
 */
interface VirtualJoystickProps {
  onChange: (vec: { x: number; y: number }) => void;
  size?: number;
  label?: string;
  accentColor?: 'cyan' | 'rose' | 'sky';
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onChange,
  size = 112,
  label = 'Move',
  accentColor = 'cyan',
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const maxDist = size * 0.34;
  const ringClass =
    accentColor === 'rose'
      ? 'border-rose-400/50 shadow-rose-500/20'
      : accentColor === 'sky'
      ? 'border-sky-400/50 shadow-sky-500/20'
      : 'border-cyan-400/50 shadow-cyan-500/20';
  const knobClass =
    accentColor === 'rose'
      ? 'bg-gradient-to-br from-rose-400 to-orange-500'
      : accentColor === 'sky'
      ? 'bg-gradient-to-br from-sky-300 to-indigo-500'
      : 'bg-gradient-to-br from-cyan-300 to-blue-600';

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      setKnob({ x: dx, y: dy, active: true });
      onChange({
        x: Math.max(-1, Math.min(1, dx / maxDist)),
        y: Math.max(-1, Math.min(1, dy / maxDist)),
      });
    },
    [maxDist, onChange]
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange({ x: 0, y: 0 });
  }, [onChange]);

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        role="application"
        aria-label={`${label} virtual joystick`}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          resetStick();
        }}
        onPointerCancel={resetStick}
        style={{ width: size, height: size }}
        className={`relative rounded-full bg-slate-950/65 backdrop-blur-xs border-2 ${ringClass} shadow-lg flex items-center justify-center touch-none cursor-grab active:cursor-grabbing transition-colors`}
      >
        {/* Crosshair ticks */}
        <span className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-2.5 rounded-full bg-white/25" />
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-2.5 rounded-full bg-white/25" />
        <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-1 rounded-full bg-white/25" />
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 w-2.5 h-1 rounded-full bg-white/25" />

        {/* Thumbstick */}
        <div
          style={{
            width: Math.round(size * 0.42),
            height: Math.round(size * 0.42),
            transform: `translate(${knob.x}px, ${knob.y}px) scale(${knob.active ? 1.08 : 1})`,
          }}
          className={`rounded-full ${knobClass} shadow-xl border-2 border-white/60 transition-transform duration-75`}
        />
      </div>
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300/90">
        {label}
      </span>
    </div>
  );
};

/**
 * Semi-transparent gaming-style touch button with immediate press/release response.
 */
interface TouchButtonProps {
  label: string;
  onPress?: () => void;
  onRelease?: () => void;
  onTap?: () => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  children?: React.ReactNode;
}

export const TouchButton: React.FC<TouchButtonProps> = ({
  label,
  onPress,
  onRelease,
  onTap,
  disabled = false,
  className = '',
  ariaLabel,
  children,
}) => {
  const [pressed, setPressed] = useState(false);

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    setPressed(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onPress?.();
    onTap?.();
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pressed && !onRelease) return;
    e.stopPropagation();
    setPressed(false);
    onRelease?.();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel || label}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onPointerLeave={handleUp}
      className={`touch-none select-none backdrop-blur-xs font-extrabold transition-all duration-75 flex flex-col items-center justify-center ${
        pressed ? 'scale-90 brightness-125' : 'scale-100'
      } ${disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
};

/**
 * Compact dual-system Controls Guide rendered before each game starts.
 */
interface ControlsGuideProps {
  pcItems: { key: string; action: string }[];
  mobileItems: { input: string; action: string }[];
  compact?: boolean;
}

export const ControlsGuide: React.FC<ControlsGuideProps> = ({
  pcItems,
  mobileItems,
  compact = false,
}) => (
  <div
    className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full ${
      compact ? 'max-w-md text-[11px]' : 'max-w-xl text-xs'
    } bg-slate-950/75 border border-white/15 rounded-xl p-3 text-left`}
  >
    <div>
      <div className="flex items-center gap-1.5 text-cyan-300 font-bold mb-1.5 uppercase tracking-wider text-[10px]">
        <Monitor className="w-3.5 h-3.5" />
        <span>PC Controls</span>
      </div>
      <ul className="space-y-1 text-slate-300">
        {pcItems.map((it) => (
          <li key={it.key} className="flex items-center justify-between gap-2">
            <span className="font-mono font-bold text-white bg-white/10 px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap">
              {it.key}
            </span>
            <span className="text-slate-300 truncate">{it.action}</span>
          </li>
        ))}
      </ul>
    </div>

    <div className="sm:border-l sm:border-white/10 sm:pl-3 pt-2 sm:pt-0 border-t border-white/10 sm:border-t-0">
      <div className="flex items-center gap-1.5 text-amber-300 font-bold mb-1.5 uppercase tracking-wider text-[10px]">
        <Smartphone className="w-3.5 h-3.5" />
        <span>Mobile Controls</span>
      </div>
      <ul className="space-y-1 text-slate-300">
        {mobileItems.map((it) => (
          <li key={it.input} className="flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-200 whitespace-nowrap text-[10px]">
              {it.input}
            </span>
            <span className="text-slate-300 truncate">{it.action}</span>
          </li>
        ))}
      </ul>
    </div>
  </div>
);
