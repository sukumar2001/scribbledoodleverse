import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Brush, Eraser, Redo2, Trash2, Undo2 } from 'lucide-react';
import {
  BRUSH_COLORS,
  BRUSH_SIZES,
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
  type CanvasPoint,
  type DrawingStroke,
  type DrawingTool,
} from '@doodleverse/shared';
import type { DoodleSocket } from '@/services/socket';

const CANVAS_BG = '#0F1228';

interface DrawingCanvasProps {
  socket: DoodleSocket;
  canDraw: boolean;
  initialStrokes: DrawingStroke[];
  initialCanRedo: boolean;
}

function renderStroke(ctx: CanvasRenderingContext2D, stroke: DrawingStroke) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.size;
  ctx.strokeStyle = stroke.tool === 'eraser' ? CANVAS_BG : stroke.color;
  ctx.fillStyle = stroke.tool === 'eraser' ? CANVAS_BG : stroke.color;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0]!.x, pts[0]!.y, stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i]!.x + pts[i + 1]!.x) / 2;
    const midY = (pts[i]!.y + pts[i + 1]!.y) / 2;
    ctx.quadraticCurveTo(pts[i]!.x, pts[i]!.y, midX, midY);
  }
  const last = pts[pts.length - 1]!;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function DrawingCanvas({
  socket,
  canDraw,
  initialStrokes,
  initialCanRedo,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const strokesRef = useRef<DrawingStroke[]>(initialStrokes);
  const activeStrokeRef = useRef<DrawingStroke | null>(null);
  const pendingMovePointsRef = useRef<CanvasPoint[]>([]);
  const moveFlushTimerRef = useRef<number | null>(null);

  const [tool, setTool] = useState<DrawingTool>('pencil');
  const [color, setColor] = useState<string>(BRUSH_COLORS[0]);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1]);
  const [canUndo, setCanUndo] = useState<boolean>(initialStrokes.length > 0);
  const [canRedo, setCanRedo] = useState<boolean>(initialCanRedo);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = CANVAS_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const scaleX = canvas.width / LOGICAL_CANVAS_WIDTH;
    const scaleY = canvas.height / LOGICAL_CANVAS_HEIGHT;
    ctx.scale(scaleX, scaleY);

    for (const stroke of strokesRef.current) {
      renderStroke(ctx, stroke);
    }
    ctx.restore();
  }, []);

  // Sync initial snapshot when props update (e.g. reconnect or turn change)
  useEffect(() => {
    strokesRef.current = initialStrokes.map((s) => ({ ...s, points: [...s.points] }));
    setCanUndo(initialStrokes.length > 0);
    setCanRedo(initialCanRedo);
    redrawAll();
  }, [initialStrokes, initialCanRedo, redrawAll]);

  // Responsive canvas sizing with devicePixelRatio
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(300, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(200, Math.floor((rect.width * (LOGICAL_CANVAS_HEIGHT / LOGICAL_CANVAS_WIDTH)) * dpr));

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        redrawAll();
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [redrawAll]);

  // Listen to incoming remote drawing events
  useEffect(() => {
    const onDrawStart = (payload: {
      strokeId: string;
      tool: DrawingTool;
      color: string;
      size: number;
      point: CanvasPoint;
    }) => {
      const stroke: DrawingStroke = {
        strokeId: payload.strokeId,
        tool: payload.tool,
        color: payload.color,
        size: payload.size,
        points: [payload.point],
      };
      strokesRef.current.push(stroke);
      redrawAll();
    };

    const onDrawMove = (payload: { strokeId: string; points: CanvasPoint[] }) => {
      const stroke = strokesRef.current.find((s) => s.strokeId === payload.strokeId);
      if (!stroke) return;
      stroke.points.push(...payload.points);
      redrawAll();
    };

    const onDrawSnapshot = (payload: { strokes: DrawingStroke[]; canRedo: boolean }) => {
      strokesRef.current = payload.strokes.map((s) => ({ ...s, points: [...s.points] }));
      setCanUndo(payload.strokes.length > 0);
      setCanRedo(payload.canRedo);
      redrawAll();
    };

    socket.on('draw:start', onDrawStart);
    socket.on('draw:move', onDrawMove);
    socket.on('draw:snapshot', onDrawSnapshot);

    return () => {
      socket.off('draw:start', onDrawStart);
      socket.off('draw:move', onDrawMove);
      socket.off('draw:snapshot', onDrawSnapshot);
    };
  }, [redrawAll, socket]);

  const getLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): CanvasPoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_CANVAS_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_CANVAS_HEIGHT;
    return {
      x: Math.max(0, Math.min(LOGICAL_CANVAS_WIDTH, Math.round(x * 10) / 10)),
      y: Math.max(0, Math.min(LOGICAL_CANVAS_HEIGHT, Math.round(y * 10) / 10)),
    };
  };

  const flushPendingMoves = useCallback(() => {
    if (moveFlushTimerRef.current !== null) {
      window.clearTimeout(moveFlushTimerRef.current);
      moveFlushTimerRef.current = null;
    }
    const stroke = activeStrokeRef.current;
    const pts = pendingMovePointsRef.current;
    if (!stroke || pts.length === 0) return;

    pendingMovePointsRef.current = [];
    socket.emit('draw:move', {
      strokeId: stroke.strokeId,
      points: pts,
    });
  }, [socket]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const point = getLogicalPoint(e);
    const strokeId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const stroke: DrawingStroke = {
      strokeId,
      tool,
      color,
      size: brushSize,
      points: [point],
    };

    activeStrokeRef.current = stroke;
    strokesRef.current.push(stroke);
    setCanUndo(true);
    setCanRedo(false);
    redrawAll();

    socket.emit('draw:start', {
      strokeId,
      tool,
      color,
      size: brushSize,
      point,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !activeStrokeRef.current) return;
    const point = getLogicalPoint(e);
    activeStrokeRef.current.points.push(point);
    pendingMovePointsRef.current.push(point);
    redrawAll();

    if (pendingMovePointsRef.current.length >= 4) {
      flushPendingMoves();
    } else if (moveFlushTimerRef.current === null) {
      moveFlushTimerRef.current = window.setTimeout(flushPendingMoves, 16);
    }
  };

  const finishStroke = () => {
    if (!activeStrokeRef.current) return;
    flushPendingMoves();
    socket.emit('draw:end', { strokeId: activeStrokeRef.current.strokeId });
    activeStrokeRef.current = null;
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      <div
        ref={containerRef}
        className={`relative w-full rounded-2xl overflow-hidden border ${
          canDraw ? 'border-violet-400/50 shadow-glow' : 'border-white/10'
        } bg-[#0F1228]`}
      >
        <canvas
          ref={canvasRef}
          data-testid="drawing-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full aspect-[16/10] block touch-none select-none ${
            canDraw ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />
        {!canDraw && (
          <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/50 backdrop-blur-sm text-[11px] font-semibold text-slate-300 border border-white/10">
            Viewer Mode
          </div>
        )}
      </div>

      {canDraw && (
        <div
          data-testid="drawing-toolbar"
          className="glass-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
        >
          {/* Tool buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('pencil')}
              title="Pencil"
              className={`p-2 rounded-xl border transition-all ${
                tool === 'pencil'
                  ? 'bg-violet-600 border-violet-400 text-white shadow'
                  : 'bg-surface-950/70 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Brush className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              title="Eraser"
              className={`p-2 rounded-xl border transition-all ${
                tool === 'eraser'
                  ? 'bg-cyan-600 border-cyan-400 text-white shadow'
                  : 'bg-surface-950/70 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Eraser className="w-4 h-4" />
            </button>
          </div>

          {/* Color palette */}
          <div className="flex flex-wrap items-center gap-1.5">
            {BRUSH_COLORS.map((swatch) => {
              const active = tool === 'pencil' && color === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => {
                    setTool('pencil');
                    setColor(swatch);
                  }}
                  aria-label={`Color ${swatch}`}
                  className={`w-6 h-6 rounded-full border-2 transition-transform ${
                    active ? 'border-cyan-300 scale-115 ring-2 ring-cyan-400/50' : 'border-white/20 hover:scale-110'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              );
            })}
            <input
              type="color"
              value={color}
              onChange={(e) => {
                setTool('pencil');
                setColor(e.target.value);
              }}
              aria-label="Custom color picker"
              className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0 p-0"
              title="Custom color"
            />
          </div>

          {/* Brush sizes */}
          <div className="flex items-center gap-1.5 bg-surface-950/70 rounded-xl px-2 py-1 border border-white/10">
            {BRUSH_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setBrushSize(sz)}
                aria-label={`Brush size ${sz}`}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  brushSize === sz ? 'bg-violet-600/80 ring-1 ring-violet-300' : 'hover:bg-white/10'
                }`}
              >
                <span
                  className="rounded-full bg-white block"
                  style={{ width: Math.max(4, Math.min(18, sz * 0.6)), height: Math.max(4, Math.min(18, sz * 0.6)) }}
                />
              </button>
            ))}
          </div>

          {/* Undo / Redo / Clear */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => socket.emit('draw:undo')}
              title="Undo"
              className="p-2 rounded-xl bg-surface-950/70 border border-white/10 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={() => socket.emit('draw:redo')}
              title="Redo"
              className="p-2 rounded-xl bg-surface-950/70 border border-white/10 text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => socket.emit('draw:clear')}
              title="Clear canvas"
              className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/30 text-rose-200 hover:bg-rose-900/60"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
