import { useEffect, useRef, useState, useCallback } from "react";

const GRID_SIZE = 20;
const CELL_SIZE = 24;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const SPEED_INCREMENT = 5;

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Point = { x: number; y: number };

type GameState = "idle" | "playing" | "paused" | "gameover";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

function randomBetween(a: number, b: number) {
  return a + Math.random() * (b - a);
}

function getRandomFood(snake: Point[]): Point {
  let pos: Point;
  do {
    pos = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (snake.some((s) => s.x === pos.x && s.y === pos.y));
  return pos;
}

const FOOD_COLORS = [
  "#ff4757",
  "#ffa502",
  "#2ed573",
  "#1e90ff",
  "#ff6b81",
  "#eccc68",
];

function pickFoodColor() {
  return FOOD_COLORS[Math.floor(Math.random() * FOOD_COLORS.length)];
}

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameLoopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const pulseRef = useRef(0);

  const [gameState, setGameState] = useState<GameState>("idle");
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    try {
      return parseInt(localStorage.getItem("snakeHighScore") || "0", 10);
    } catch {
      return 0;
    }
  });
  const [level, setLevel] = useState(1);

  const snakeRef = useRef<Point[]>([{ x: 10, y: 10 }]);
  const directionRef = useRef<Direction>("RIGHT");
  const nextDirectionRef = useRef<Direction>("RIGHT");
  const foodRef = useRef<Point>({ x: 5, y: 5 });
  const foodColorRef = useRef(pickFoodColor());
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const gameStateRef = useRef<GameState>("idle");

  const spawnParticles = useCallback((x: number, y: number, color: string) => {
    const cx = x * CELL_SIZE + CELL_SIZE / 2;
    const cy = y * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + randomBetween(-0.2, 0.2);
      const speed = randomBetween(1.5, 4);
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color,
      });
    }
  }, []);

  const drawGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    pulseRef.current += 0.05;
    const pulse = Math.sin(pulseRef.current) * 0.5 + 0.5;

    // Background
    ctx.fillStyle = "#0a0a1a";
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.03)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE);
      ctx.stroke();
    }

    const snake = snakeRef.current;
    const food = foodRef.current;
    const foodColor = foodColorRef.current;

    // Draw food with glow
    const foodCx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const foodCy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const foodGlowRadius = 10 + pulse * 6;

    // Outer glow
    const foodGlow = ctx.createRadialGradient(
      foodCx, foodCy, 2,
      foodCx, foodCy, foodGlowRadius + 8
    );
    foodGlow.addColorStop(0, foodColor + "cc");
    foodGlow.addColorStop(1, "transparent");
    ctx.fillStyle = foodGlow;
    ctx.beginPath();
    ctx.arc(foodCx, foodCy, foodGlowRadius + 8, 0, Math.PI * 2);
    ctx.fill();

    // Food orb
    const foodOrbGrad = ctx.createRadialGradient(
      foodCx - 2, foodCy - 2, 1,
      foodCx, foodCy, CELL_SIZE / 2 - 2
    );
    foodOrbGrad.addColorStop(0, "#ffffff");
    foodOrbGrad.addColorStop(0.3, foodColor);
    foodOrbGrad.addColorStop(1, foodColor + "88");
    ctx.fillStyle = foodOrbGrad;
    ctx.beginPath();
    ctx.arc(foodCx, foodCy, CELL_SIZE / 2 - 2, 0, Math.PI * 2);
    ctx.fill();

    // Draw snake
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const isHead = i === 0;
      const t = 1 - i / snake.length;

      const x = seg.x * CELL_SIZE;
      const y = seg.y * CELL_SIZE;
      const pad = isHead ? 1 : 2;
      const r = isHead ? 5 : 4;

      // Segment glow
      if (isHead || i < 5) {
        const glowAlpha = isHead ? 0.6 : 0.2 * (1 - i / 5);
        ctx.shadowColor = `rgba(57, 255, 20, ${glowAlpha})`;
        ctx.shadowBlur = isHead ? 16 : 8;
      } else {
        ctx.shadowBlur = 0;
      }

      // Color gradient along body
      const green1 = Math.round(180 + t * 75);
      const green2 = Math.round(120 + t * 135);
      const bodyColor = `rgb(0, ${green1}, ${Math.round(t * 80)})`;
      const bodyColorDark = `rgb(0, ${green2 - 60}, 0)`;

      const grad = ctx.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
      grad.addColorStop(0, bodyColor);
      grad.addColorStop(1, bodyColorDark);

      ctx.fillStyle = grad;

      // Rounded rect
      ctx.beginPath();
      ctx.roundRect(x + pad, y + pad, CELL_SIZE - pad * 2, CELL_SIZE - pad * 2, r);
      ctx.fill();

      ctx.shadowBlur = 0;

      // Head details (eyes)
      if (isHead) {
        const dir = directionRef.current;
        let eye1 = { x: 0, y: 0 };
        let eye2 = { x: 0, y: 0 };

        if (dir === "RIGHT") {
          eye1 = { x: x + CELL_SIZE - 7, y: y + 6 };
          eye2 = { x: x + CELL_SIZE - 7, y: y + CELL_SIZE - 9 };
        } else if (dir === "LEFT") {
          eye1 = { x: x + 5, y: y + 6 };
          eye2 = { x: x + 5, y: y + CELL_SIZE - 9 };
        } else if (dir === "UP") {
          eye1 = { x: x + 6, y: y + 5 };
          eye2 = { x: x + CELL_SIZE - 9, y: y + 5 };
        } else {
          eye1 = { x: x + 6, y: y + CELL_SIZE - 7 };
          eye2 = { x: x + CELL_SIZE - 9, y: y + CELL_SIZE - 7 };
        }

        // Eye whites
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(eye1.x, eye1.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eye2.x, eye2.y, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Pupils
        ctx.fillStyle = "#1a1a2e";
        ctx.beginPath();
        ctx.arc(eye1.x + 0.5, eye1.y + 0.5, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eye2.x + 0.5, eye2.y + 0.5, 2, 0, Math.PI * 2);
        ctx.fill();

        // Eye shine
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath();
        ctx.arc(eye1.x - 0.5, eye1.y - 0.5, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(eye2.x - 0.5, eye2.y - 0.5, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Update and draw particles
    particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
    for (const p of particlesRef.current) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= 0.04;

      const alpha = p.life;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0, 3 * p.life), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    animFrameRef.current = requestAnimationFrame(drawGame);
  }, []);

  const stopLoop = useCallback(() => {
    if (gameLoopRef.current) {
      clearTimeout(gameLoopRef.current);
      gameLoopRef.current = null;
    }
  }, []);

  const step = useCallback(() => {
    if (gameStateRef.current !== "playing") return;

    directionRef.current = nextDirectionRef.current;
    const head = snakeRef.current[0];
    const dir = directionRef.current;

    const newHead: Point = {
      x: head.x + (dir === "RIGHT" ? 1 : dir === "LEFT" ? -1 : 0),
      y: head.y + (dir === "DOWN" ? 1 : dir === "UP" ? -1 : 0),
    };

    // Wall collision
    if (
      newHead.x < 0 ||
      newHead.x >= GRID_SIZE ||
      newHead.y < 0 ||
      newHead.y >= GRID_SIZE
    ) {
      gameStateRef.current = "gameover";
      setGameState("gameover");
      const finalScore = scoreRef.current;
      if (finalScore > parseInt(localStorage.getItem("snakeHighScore") || "0", 10)) {
        localStorage.setItem("snakeHighScore", String(finalScore));
        setHighScore(finalScore);
      }
      stopLoop();
      return;
    }

    // Self collision
    if (snakeRef.current.some((s) => s.x === newHead.x && s.y === newHead.y)) {
      gameStateRef.current = "gameover";
      setGameState("gameover");
      const finalScore = scoreRef.current;
      if (finalScore > parseInt(localStorage.getItem("snakeHighScore") || "0", 10)) {
        localStorage.setItem("snakeHighScore", String(finalScore));
        setHighScore(finalScore);
      }
      stopLoop();
      return;
    }

    const food = foodRef.current;
    const ateFood = newHead.x === food.x && newHead.y === food.y;

    const newSnake = [newHead, ...snakeRef.current];
    if (!ateFood) newSnake.pop();

    snakeRef.current = newSnake;

    if (ateFood) {
      spawnParticles(food.x, food.y, foodColorRef.current);
      const newScore = scoreRef.current + 10 * levelRef.current;
      scoreRef.current = newScore;
      setScore(newScore);

      const newLevel = Math.floor(newScore / 100) + 1;
      levelRef.current = newLevel;
      setLevel(newLevel);

      foodRef.current = getRandomFood(newSnake);
      foodColorRef.current = pickFoodColor();
    }

    const speed = Math.max(60, INITIAL_SPEED - (levelRef.current - 1) * SPEED_INCREMENT);
    gameLoopRef.current = setTimeout(step, speed);
  }, [spawnParticles, stopLoop]);

  const startGame = useCallback(() => {
    snakeRef.current = [{ x: 10, y: 10 }];
    directionRef.current = "RIGHT";
    nextDirectionRef.current = "RIGHT";
    foodRef.current = getRandomFood([{ x: 10, y: 10 }]);
    foodColorRef.current = pickFoodColor();
    scoreRef.current = 0;
    levelRef.current = 1;
    particlesRef.current = [];
    setScore(0);
    setLevel(1);
    gameStateRef.current = "playing";
    setGameState("playing");

    if (gameLoopRef.current) clearTimeout(gameLoopRef.current);
    gameLoopRef.current = setTimeout(step, INITIAL_SPEED);
  }, [step]);

  const togglePause = useCallback(() => {
    if (gameStateRef.current === "playing") {
      gameStateRef.current = "paused";
      setGameState("paused");
      if (gameLoopRef.current) clearTimeout(gameLoopRef.current);
    } else if (gameStateRef.current === "paused") {
      gameStateRef.current = "playing";
      setGameState("playing");
      gameLoopRef.current = setTimeout(step, INITIAL_SPEED);
    }
  }, [step]);

  // Keyboard controls
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const dir = directionRef.current;

      if (e.key === " " || e.key === "Escape") {
        e.preventDefault();
        if (gameStateRef.current === "idle" || gameStateRef.current === "gameover") {
          startGame();
        } else {
          togglePause();
        }
        return;
      }

      if (gameStateRef.current !== "playing") return;

      if ((e.key === "ArrowUp" || e.key === "w" || e.key === "W") && dir !== "DOWN") {
        e.preventDefault();
        nextDirectionRef.current = "UP";
      } else if ((e.key === "ArrowDown" || e.key === "s" || e.key === "S") && dir !== "UP") {
        e.preventDefault();
        nextDirectionRef.current = "DOWN";
      } else if ((e.key === "ArrowLeft" || e.key === "a" || e.key === "A") && dir !== "RIGHT") {
        e.preventDefault();
        nextDirectionRef.current = "LEFT";
      } else if ((e.key === "ArrowRight" || e.key === "d" || e.key === "D") && dir !== "LEFT") {
        e.preventDefault();
        nextDirectionRef.current = "RIGHT";
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, togglePause]);

  // Start render loop - only cancel RAF on unmount, not on game over
  useEffect(() => {
    animFrameRef.current = requestAnimationFrame(drawGame);
    return () => {
      stopLoop();
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [drawGame, stopLoop]);

  // Touch / swipe support
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const dir = directionRef.current;

    if (absDx < 10 && absDy < 10) {
      if (gameStateRef.current === "idle" || gameStateRef.current === "gameover") {
        startGame();
      } else {
        togglePause();
      }
      return;
    }

    if (gameStateRef.current !== "playing") return;

    if (absDx > absDy) {
      if (dx > 0 && dir !== "LEFT") nextDirectionRef.current = "RIGHT";
      else if (dx < 0 && dir !== "RIGHT") nextDirectionRef.current = "LEFT";
    } else {
      if (dy > 0 && dir !== "UP") nextDirectionRef.current = "DOWN";
      else if (dy < 0 && dir !== "DOWN") nextDirectionRef.current = "UP";
    }
    touchStartRef.current = null;
  };

  const handleArrowBtn = (dir: Direction) => {
    const current = directionRef.current;
    if (gameStateRef.current !== "playing") return;
    const opposite: Record<Direction, Direction> = {
      UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT"
    };
    if (dir !== opposite[current]) nextDirectionRef.current = dir;
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center select-none"
      style={{ background: "linear-gradient(135deg, #0a0a1a 0%, #0d1b2a 50%, #0a0a1a 100%)" }}
    >
      {/* Title */}
      <div className="mb-4 text-center">
        <h1
          className="text-5xl font-black tracking-widest uppercase mb-1"
          style={{
            color: "#39ff14",
            textShadow: "0 0 10px #39ff14, 0 0 20px #39ff14, 0 0 40px #39ff1488",
            fontFamily: "'Courier New', monospace",
          }}
        >
          SNAKE
        </h1>
        <p className="text-xs tracking-widest" style={{ color: "#39ff1466" }}>
          NEON EDITION
        </p>
      </div>

      {/* Score bar */}
      <div className="flex gap-8 mb-4">
        <div className="text-center">
          <div className="text-xs tracking-widest mb-1" style={{ color: "#ffffff44" }}>SCORE</div>
          <div
            className="text-2xl font-bold font-mono"
            style={{ color: "#39ff14", textShadow: "0 0 8px #39ff1488" }}
          >
            {score}
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs tracking-widest mb-1" style={{ color: "#ffffff44" }}>BEST</div>
          <div
            className="text-2xl font-bold font-mono"
            style={{ color: "#ffd700", textShadow: "0 0 8px #ffd70088" }}
          >
            {highScore}
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs tracking-widest mb-1" style={{ color: "#ffffff44" }}>LEVEL</div>
          <div
            className="text-2xl font-bold font-mono"
            style={{ color: "#1e90ff", textShadow: "0 0 8px #1e90ff88" }}
          >
            {level}
          </div>
        </div>
      </div>

      {/* Game canvas */}
      <div
        className="relative"
        style={{
          borderRadius: 12,
          overflow: "hidden",
          border: "2px solid rgba(57,255,20,0.3)",
          boxShadow: "0 0 30px rgba(57,255,20,0.15), 0 0 60px rgba(57,255,20,0.05)",
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          style={{ display: "block" }}
        />

        {/* Overlays */}
        {gameState === "idle" && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center"
            style={{ background: "rgba(10,10,26,0.88)" }}
          >
            <div className="text-center px-8">
              <div
                className="text-4xl font-black mb-3 tracking-wider"
                style={{ color: "#39ff14", textShadow: "0 0 15px #39ff14" }}
              >
                READY?
              </div>
              <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>
                Guide the snake to eat glowing orbs.<br />
                Don't hit the walls or yourself!
              </p>
              <button
                onClick={startGame}
                className="px-8 py-3 text-sm font-bold tracking-widest uppercase rounded-lg transition-all duration-200 cursor-pointer"
                style={{
                  background: "rgba(57,255,20,0.15)",
                  border: "2px solid #39ff14",
                  color: "#39ff14",
                  boxShadow: "0 0 20px rgba(57,255,20,0.3)",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(57,255,20,0.25)";
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 30px rgba(57,255,20,0.5)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(57,255,20,0.15)";
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 20px rgba(57,255,20,0.3)";
                }}
              >
                Start Game
              </button>
              <p className="mt-4 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                WASD / Arrow Keys · Space to pause
              </p>
            </div>
          </div>
        )}

        {gameState === "paused" && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center"
            style={{ background: "rgba(10,10,26,0.85)" }}
          >
            <div
              className="text-3xl font-black tracking-widest mb-4"
              style={{ color: "#1e90ff", textShadow: "0 0 15px #1e90ff" }}
            >
              PAUSED
            </div>
            <button
              onClick={togglePause}
              className="px-6 py-2 text-sm font-bold tracking-widest uppercase rounded-lg cursor-pointer"
              style={{
                background: "rgba(30,144,255,0.15)",
                border: "2px solid #1e90ff",
                color: "#1e90ff",
                boxShadow: "0 0 20px rgba(30,144,255,0.3)",
              }}
            >
              Resume
            </button>
          </div>
        )}

        {gameState === "gameover" && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center"
            style={{ background: "rgba(10,10,26,0.9)" }}
          >
            <div className="text-center px-8">
              <div
                className="text-3xl font-black mb-1 tracking-wider"
                style={{ color: "#ff4757", textShadow: "0 0 15px #ff4757" }}
              >
                GAME OVER
              </div>
              <div className="text-sm mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                Score
              </div>
              <div
                className="text-4xl font-black font-mono mb-4"
                style={{ color: "#39ff14", textShadow: "0 0 10px #39ff14" }}
              >
                {score}
              </div>
              {score >= highScore && score > 0 && (
                <div
                  className="text-sm mb-4 tracking-widest"
                  style={{ color: "#ffd700", textShadow: "0 0 8px #ffd700" }}
                >
                  NEW HIGH SCORE!
                </div>
              )}
              <button
                onClick={startGame}
                className="px-8 py-3 text-sm font-bold tracking-widest uppercase rounded-lg cursor-pointer transition-all duration-200"
                style={{
                  background: "rgba(57,255,20,0.15)",
                  border: "2px solid #39ff14",
                  color: "#39ff14",
                  boxShadow: "0 0 20px rgba(57,255,20,0.3)",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(57,255,20,0.25)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.background = "rgba(57,255,20,0.15)";
                }}
              >
                Play Again
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Touch controls */}
      <div className="mt-6 flex flex-col items-center gap-1 sm:hidden">
        <button
          className="w-14 h-14 rounded-xl flex items-center justify-center text-xl cursor-pointer"
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "rgba(255,255,255,0.7)",
          }}
          onTouchStart={() => handleArrowBtn("UP")}
        >
          ▲
        </button>
        <div className="flex gap-1">
          <button
            className="w-14 h-14 rounded-xl flex items-center justify-center text-xl cursor-pointer"
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.12)",
              color: "rgba(255,255,255,0.7)",
            }}
            onTouchStart={() => handleArrowBtn("LEFT")}
          >
            ◄
          </button>
          <button
            className="w-14 h-14 rounded-xl flex items-center justify-center text-xl cursor-pointer"
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.12)",
              color: "rgba(255,255,255,0.7)",
            }}
            onTouchStart={() => handleArrowBtn("DOWN")}
          >
            ▼
          </button>
          <button
            className="w-14 h-14 rounded-xl flex items-center justify-center text-xl cursor-pointer"
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.12)",
              color: "rgba(255,255,255,0.7)",
            }}
            onTouchStart={() => handleArrowBtn("RIGHT")}
          >
            ►
          </button>
        </div>
      </div>

      {/* Keyboard hint (desktop) */}
      <div className="mt-4 hidden sm:flex gap-4 text-xs" style={{ color: "rgba(255,255,255,0.2)" }}>
        <span>WASD / Arrow Keys</span>
        <span>·</span>
        <span>Space to Pause</span>
      </div>
    </div>
  );
}
