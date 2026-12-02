import React, { useEffect, useRef, useState } from 'react';
import type {
  CustomerArchetype,
  FloatingFeedback,
  MenuCategory,
  OwnerSimState,
  SimCustomer,
  SimStats,
  WeatherRegime,
  WeatherState,
} from '../../types';
import { soundService } from '../../services/soundService';
import {
  computeIsoMetrics,
  drawAsRestaurantCart,
  drawCustomerAgent,
  drawDesertFloor,
  drawDesertRock,
  drawFloatingFeedbacks,
  drawMonsoonRain,
  drawOwnerAnh,
  drawPatioTable,
  drawQrStand,
  drawSaguaroCactus,
  drawSkyAndMesas,
  drawSteamParticles,
  drawStringLights,
  drawWoodenMailbox,
  isoToScreen,
  type MailboxHitBox,
  type RainStreak,
  type SteamParticle,
} from './isoDrawing';

interface PhoenixSimCanvasProps {
  weather: WeatherState;
  brbActive: boolean;
  speedMultiplier: 1 | 2;
  onStatsChange: (stats: SimStats) => void;
  onMailboxOpen: () => void;
  latestKioskOrderTicket: number | null;
}

const ARCHETYPES: Array<{
  archetype: CustomerArchetype;
  shirt: string;
  hair: string;
  skin: string;
  hat: boolean;
}> = [
  { archetype: 'ASU Student', shirt: '#8C1D40', hair: '#2B1E1A', skin: '#EAC09E', hat: false },
  { archetype: 'Downtown Tech Worker', shirt: '#3A5A78', hair: '#4A3728', skin: '#F2CCB0', hat: false },
  { archetype: 'AZ Spice Lover', shirt: '#D95D39', hair: '#1F1A17', skin: '#D49E79', hat: true },
  { archetype: 'Snowbird', shirt: '#3D6B52', hair: '#D9D6D2', skin: '#F4D5BE', hat: true },
  { archetype: 'Vietnamese Expat', shirt: '#E09F3E', hair: '#1D1816', skin: '#EDC3A3', hat: false },
];

const TABLE_SPOTS = [
  { gx: 1.85, gy: 1.45 },
  { gx: 2.75, gy: 2.35 },
];

const QUEUE_SPOTS = [
  { gx: -0.35, gy: -0.2 },
  { gx: -0.35, gy: 0.65 },
  { gx: -0.35, gy: 1.5 },
  { gx: -0.35, gy: 2.35 },
];

const QR_SPOT = { gx: 1.85, gy: -0.2 };

function pickWeatherOrder(
  archetype: CustomerArchetype,
  regime: WeatherRegime
): { item: string; category: MenuCategory; price: number; bubble: string } {
  if (archetype === 'Vietnamese Expat') {
    if (regime === 'COOL_EVENING') {
      return {
        item: 'Cơm Niêu Cá Kho Tộ',
        category: 'com_nieu',
        price: 16.5,
        bubble: 'Cho 1 Cơm Niêu Cá Kho Tộ!',
      };
    }
    return {
      item: 'Bò Lá Lốt & Cà Phê Sữa Đá',
      category: 'favorites',
      price: 15.0,
      bubble: 'Bò Lá Lốt + Cà Phê Sữa Đá nha!',
    };
  }

  if (regime === 'HOT_DESERT') {
    const opts = [
      { item: 'AS Signature Combo', category: 'refreshers' as const, price: 14.5, bubble: '113°F! Bánh Mì + Iced Tea!' },
      { item: 'Bún Thịt Nướng', category: 'favorites' as const, price: 13.5, bubble: 'Chilled Bún Thịt Nướng please!' },
      { item: 'Cà Phê Muối', category: 'refreshers' as const, price: 6.0, bubble: 'Salted Cream Coffee to beat the heat!' },
    ];
    return opts[Math.floor(Math.random() * opts.length)];
  }

  if (regime === 'COOL_EVENING') {
    const opts = [
      { item: 'Shaking Beef Cơm Niêu', category: 'com_nieu' as const, price: 17.0, bubble: 'Sizzling Cơm Niêu tonight!' },
      { item: 'Thịt Kho Claypot Rice', category: 'com_nieu' as const, price: 15.5, bubble: 'Crispy claypot rice sounds cozy!' },
    ];
    return opts[Math.floor(Math.random() * opts.length)];
  }

  if (regime === 'MONSOON') {
    return {
      item: 'Saigon Classic Combo',
      category: 'banh_mi',
      price: 14.5,
      bubble: 'Quick Grab & Go Bánh Mì!',
    };
  }

  // SUNSET_GOLDEN
  if (archetype === 'AZ Spice Lover') {
    return {
      item: 'Crispy Pork Belly (AZ Hot)',
      category: 'banh_mi',
      price: 11.5,
      bubble: 'Extra Jalapeño + Saigon Fire!',
    };
  }
  if (archetype === 'Snowbird') {
    return {
      item: 'Caramelized Pork Cơm Niêu',
      category: 'com_nieu',
      price: 15.5,
      bubble: 'Love that crispy claypot crust!',
    };
  }
  if (archetype === 'Downtown Tech Worker') {
    return {
      item: 'Bún Thịt Nướng Bowl',
      category: 'favorites',
      price: 13.5,
      bubble: 'Quick Bún Thịt Nướng, no cilantro!',
    };
  }
  return {
    item: 'BBQ Pork Bánh Mì + Iced Coffee',
    category: 'refreshers',
    price: 14.5,
    bubble: 'Saigon sunset & Bánh Mì!',
  };
}

export const PhoenixSimCanvas: React.FC<PhoenixSimCanvasProps> = ({
  weather,
  brbActive,
  speedMultiplier,
  onStatsChange,
  onMailboxOpen,
  latestKioskOrderTicket,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mailboxHovered, setMailboxHovered] = useState(false);

  // Mutable simulation refs for smooth 60fps rAF loop
  const weatherRef = useRef(weather);
  const brbRef = useRef(brbActive);
  const speedRef = useRef(speedMultiplier);
  const mailboxHoverRef = useRef(false);
  const mailboxHitRef = useRef<MailboxHitBox>({ x: 0, y: 0, radius: 24 });

  useEffect(() => {
    weatherRef.current = weather;
    brbRef.current = brbActive;
    speedRef.current = speedMultiplier;
    mailboxHoverRef.current = mailboxHovered;
  }, [weather, brbActive, speedMultiplier, mailboxHovered]);

  const customersRef = useRef<SimCustomer[]>([]);
  const feedbacksRef = useRef<FloatingFeedback[]>([]);
  const steamRef = useRef<SteamParticle[]>([]);
  const rainRef = useRef<RainStreak[]>(
    Array.from({ length: 48 }, (_, idx) => ({
      x: ((idx * 173) % 980) + 10,
      y: ((idx * 97) % 680) + 10,
      len: 14 + (idx % 5) * 3,
      speed: 280 + (idx % 7) * 20,
    }))
  );
  const ownerStateRef = useRef<OwnerSimState>('IDLE');
  const ownerWorkTimerRef = useRef(0);
  const spawnTimerRef = useRef(0.4);
  const statsRef = useRef<SimStats>({
    revenue: 148.5,
    ordersServed: 11,
    happyRate: 98,
    qrOrdersCaptured: 2,
  });
  const lastTicketCelebratedRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      latestKioskOrderTicket !== null &&
      latestKioskOrderTicket !== lastTicketCelebratedRef.current
    ) {
      lastTicketCelebratedRef.current = latestKioskOrderTicket;
      feedbacksRef.current.push({
        id: `kiosk-${Date.now()}`,
        gx: -0.2,
        gy: -1.6,
        text: `Real Order #${latestKioskOrderTicket}!`,
        color: '#3D6B52',
        age: 0,
        duration: 2.8,
      });
    }
  }, [latestKioskOrderTicket]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;
    let lastTime = performance.now();
    let totalSec = 0;
    let steamAccum = 0;

    const spawnCustomer = () => {
      if (customersRef.current.length >= 6) return;
      const arch = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
      const order = pickWeatherOrder(arch.archetype, weatherRef.current.regime);
      const id = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const goingToQr = brbRef.current;
      const queueIdx = goingToQr
        ? null
        : Math.min(
            QUEUE_SPOTS.length - 1,
            customersRef.current.filter((c) => c.queueIndex !== null).length
          );
      const target = goingToQr
        ? QR_SPOT
        : QUEUE_SPOTS[queueIdx ?? 0];

      customersRef.current.push({
        id,
        archetype: arch.archetype,
        state: goingToQr ? 'WALKING_TO_QR' : 'WALKING_TO_QUEUE',
        gx: -0.4 + (Math.random() - 0.5) * 0.6,
        gy: 4.3,
        targetGx: target.gx,
        targetGy: target.gy,
        shirtColor: arch.shirt,
        hairColor: arch.hair,
        skinColor: arch.skin,
        hasHat: arch.hat,
        orderedItemName: order.item,
        orderedCategory: order.category,
        orderPrice: order.price,
        bubbleText: order.bubble,
        bubbleTimer: 3.4,
        stateTimer: 0,
        tableIndex: null,
        queueIndex: queueIdx,
        paid: false,
      });
    };

    // Seed 2 friendly starting customers so the world feels alive immediately
    if (customersRef.current.length === 0) {
      spawnCustomer();
      spawnCustomer();
    }

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(260, Math.floor(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const stepSimulation = (dt: number, m: ReturnType<typeof computeIsoMetrics>) => {
      const regime = weatherRef.current.regime;
      const isBrb = brbRef.current;
      const speedFactor = regime === 'MONSOON' ? 1.35 : 1.0;

      // Spawn timer
      spawnTimerRef.current -= dt;
      if (spawnTimerRef.current <= 0) {
        spawnCustomer();
        spawnTimerRef.current = 3.2 + Math.random() * 2.4;
      }

      // Owner state machine
      if (isBrb) {
        ownerStateRef.current = 'BRB_AWAY';
      } else {
        if (ownerStateRef.current === 'BRB_AWAY') {
          ownerStateRef.current = 'IDLE';
        }
        if (ownerWorkTimerRef.current > 0) {
          ownerWorkTimerRef.current -= dt;
          if (ownerWorkTimerRef.current <= 0) {
            // Finish serving front-most waiting customer
            const front = customersRef.current.find(
              (c) => c.state === 'WAITING_IN_QUEUE' && c.queueIndex === 0
            );
            if (front) {
              front.paid = true;
              statsRef.current = {
                ...statsRef.current,
                revenue: Number((statsRef.current.revenue + front.orderPrice).toFixed(2)),
                ordersServed: statsRef.current.ordersServed + 1,
              };
              onStatsChange({ ...statsRef.current });
              soundService.playDing();

              feedbacksRef.current.push({
                id: `fb-${Date.now()}-${Math.random()}`,
                gx: front.gx,
                gy: front.gy - 0.3,
                text: `+$${front.orderPrice.toFixed(2)} ★`,
                color: '#3D6B52',
                age: 0,
                duration: 1.9,
              });

              // Assign table if free, else leave happily
              const takenTables = new Set(
                customersRef.current
                  .map((c) => c.tableIndex)
                  .filter((idx): idx is number => idx !== null)
              );
              const freeTable = TABLE_SPOTS.findIndex((_, idx) => !takenTables.has(idx));
              front.queueIndex = null;
              if (freeTable !== -1) {
                front.tableIndex = freeTable;
                front.state = 'WALKING_TO_TABLE';
                front.targetGx = TABLE_SPOTS[freeTable].gx;
                front.targetGy = TABLE_SPOTS[freeTable].gy;
                front.bubbleText = 'Ngon quá! Delicious!';
                front.bubbleTimer = 2.6;
              } else {
                front.state = 'LEAVING';
                front.targetGx = -0.5;
                front.targetGy = 4.6;
                front.bubbleText = 'Thank you, Anh! ♥';
                front.bubbleTimer = 2.4;
              }

              // Advance queue
              customersRef.current
                .filter((c) => c.queueIndex !== null && c.queueIndex > 0)
                .forEach((c) => {
                  c.queueIndex = (c.queueIndex ?? 1) - 1;
                  const spot = QUEUE_SPOTS[c.queueIndex];
                  c.targetGx = spot.gx;
                  c.targetGy = spot.gy;
                  if (c.state === 'WAITING_IN_QUEUE') {
                    c.state = 'WALKING_TO_QUEUE';
                  }
                });
            }
            ownerStateRef.current = 'IDLE';
          }
        } else {
          const front = customersRef.current.find(
            (c) => c.state === 'WAITING_IN_QUEUE' && c.queueIndex === 0
          );
          if (front) {
            ownerStateRef.current =
              front.orderedCategory === 'com_nieu'
                ? 'COOKING_CLAYPOT'
                : 'MAKING_BANH_MI';
            ownerWorkTimerRef.current = front.orderedCategory === 'com_nieu' ? 2.4 : 1.7;
            if (front.orderedCategory === 'com_nieu') {
              soundService.playSizzle();
            }
          } else {
            ownerStateRef.current = 'IDLE';
          }
        }
      }

      // Redirect queue walkers to QR stand if BRB just turned ON
      if (isBrb) {
        customersRef.current.forEach((c) => {
          if (c.state === 'WALKING_TO_QUEUE' || c.state === 'WAITING_IN_QUEUE') {
            c.queueIndex = null;
            c.state = 'WALKING_TO_QR';
            c.targetGx = QR_SPOT.gx + (Math.random() - 0.5) * 0.25;
            c.targetGy = QR_SPOT.gy + (Math.random() - 0.5) * 0.25;
            c.bubbleText = "Anh's BRB — scanning QR!";
            c.bubbleTimer = 2.6;
          }
        });
      }

      // Update each customer
      customersRef.current.forEach((c) => {
        if (c.bubbleTimer > 0) c.bubbleTimer -= dt;

        const dx = c.targetGx - c.gx;
        const dy = c.targetGy - c.gy;
        const dist = Math.hypot(dx, dy);
        const moveSpeed = 1.45 * speedFactor;

        if (dist > 0.05) {
          const step = Math.min(dist, moveSpeed * dt);
          c.gx += (dx / dist) * step;
          c.gy += (dy / dist) * step;
        } else {
          c.gx = c.targetGx;
          c.gy = c.targetGy;

          if (c.state === 'WALKING_TO_QUEUE') {
            c.state = 'WAITING_IN_QUEUE';
          } else if (c.state === 'WALKING_TO_QR') {
            c.state = 'USING_QR';
            c.stateTimer = 2.0;
            c.bubbleText = "QR order sent! I'll chill here";
            c.bubbleTimer = 3.2;
            soundService.playTapChime();
          } else if (c.state === 'USING_QR') {
            c.stateTimer -= dt;
            if (c.stateTimer <= 0) {
              if (!c.paid) {
                c.paid = true;
                statsRef.current = {
                  ...statsRef.current,
                  revenue: Number((statsRef.current.revenue + c.orderPrice).toFixed(2)),
                  ordersServed: statsRef.current.ordersServed + 1,
                  qrOrdersCaptured: statsRef.current.qrOrdersCaptured + 1,
                };
                onStatsChange({ ...statsRef.current });
                soundService.playDing();
                feedbacksRef.current.push({
                  id: `qr-${Date.now()}-${Math.random()}`,
                  gx: c.gx,
                  gy: c.gy - 0.3,
                  text: `+$${c.orderPrice.toFixed(2)} QR ♥`,
                  color: '#D95D39',
                  age: 0,
                  duration: 2.1,
                });
              }
              const takenTables = new Set(
                customersRef.current
                  .map((other) => other.tableIndex)
                  .filter((idx): idx is number => idx !== null)
              );
              const freeTable = TABLE_SPOTS.findIndex((_, idx) => !takenTables.has(idx));
              if (freeTable !== -1) {
                c.tableIndex = freeTable;
                c.state = 'WALKING_TO_TABLE';
                c.targetGx = TABLE_SPOTS[freeTable].gx;
                c.targetGy = TABLE_SPOTS[freeTable].gy;
              } else {
                c.state = 'EATING';
                c.stateTimer = 2.2;
              }
            }
          } else if (c.state === 'WALKING_TO_TABLE') {
            c.state = 'EATING';
            c.stateTimer = 4.2;
          } else if (c.state === 'EATING') {
            c.stateTimer -= dt;
            if (c.stateTimer <= 0) {
              c.tableIndex = null;
              c.state = 'LEAVING';
              c.targetGx = -0.3 + (Math.random() - 0.5) * 0.6;
              c.targetGy = 4.7;
              c.bubbleText = '5★ Phoenix Vietnamese!';
              c.bubbleTimer = 2.4;
            }
          }
        }
      });

      // Remove customers who finished leaving
      customersRef.current = customersRef.current.filter(
        (c) => !(c.state === 'LEAVING' && Math.hypot(c.gx - c.targetGx, c.gy - c.targetGy) < 0.08)
      );

      // Update floating feedbacks
      feedbacksRef.current.forEach((f) => {
        f.age += dt;
      });
      feedbacksRef.current = feedbacksRef.current.filter((f) => f.age < f.duration);

      // Spawn claypot steam particles
      const heavySteam =
        ownerStateRef.current === 'COOKING_CLAYPOT' || regime === 'COOL_EVENING';
      steamAccum += dt * (heavySteam ? 9 : 3.2);
      while (steamAccum >= 1) {
        steamAccum -= 1;
        const stove = isoToScreen(0.55, -1.05, m);
        steamRef.current.push({
          x: stove.x + (Math.random() - 0.5) * 10 * m.scale,
          y: stove.y - 34 * m.scale,
          vx: (Math.random() - 0.5) * 8 * m.scale,
          vy: -(16 + Math.random() * 14) * m.scale,
          age: 0,
          maxAge: 1.4 + Math.random() * 0.6,
          size: 2.2 + Math.random() * 2.2,
        });
      }

      steamRef.current.forEach((pt) => {
        pt.age += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.size += dt * 1.4;
      });
      steamRef.current = steamRef.current.filter((pt) => pt.age < pt.maxAge);

      // Update monsoon rain
      if (regime === 'MONSOON') {
        rainRef.current.forEach((r) => {
          r.x -= r.speed * 0.45 * dt;
          r.y += r.speed * dt;
          if (r.y > m.height + 30) {
            r.y = -20;
            r.x = Math.random() * (m.width + 200);
          }
          if (r.x < -40) {
            r.x = m.width + Math.random() * 80;
          }
        });
      }
    };

    const renderFrame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dt = rawDt * speedRef.current;
      totalSec += dt;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const rect = container.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        const m = computeIsoMetrics(width, height);
        const regime = weatherRef.current.regime;

        stepSimulation(dt, m);

        ctx.clearRect(0, 0, width, height);

        // 1. Dynamic Phoenix Sky & Mesas
        drawSkyAndMesas(ctx, m, regime, totalSec);

        // 2. Desert Floor Tiles
        drawDesertFloor(ctx, m, regime);

        // 3. Back Cacti & Desert Rocks
        drawSaguaroCactus(ctx, -3.5, -2.8, m, 1.08);
        drawSaguaroCactus(ctx, 3.4, -2.4, m, 0.96);
        drawDesertRock(ctx, -3.4, -0.8, m, 1.0);
        drawDesertRock(ctx, 3.5, 0.3, m, 0.85);

        // 4. AS restaurant Cart + Owner Anh
        drawAsRestaurantCart(ctx, m, ownerStateRef.current, regime, totalSec, () => {
          drawOwnerAnh(ctx, m, ownerStateRef.current, totalSec);
        });

        // 5. Claypot Steam
        drawSteamParticles(ctx, steamRef.current, m.scale);

        // 6. Side QR Self-Order Stand
        drawQrStand(ctx, QR_SPOT.gx, QR_SPOT.gy, m, brbRef.current, totalSec);

        // 7. Hidden Wooden Mailbox Easter Egg near corner of AS restaurant
        mailboxHitRef.current = drawWoodenMailbox(
          ctx,
          2.35,
          -2.05,
          m,
          totalSec,
          mailboxHoverRef.current
        );

        // 8. Patio Umbrella Tables
        drawPatioTable(ctx, TABLE_SPOTS[0].gx, TABLE_SPOTS[0].gy, m, '#D95D39', regime);
        drawPatioTable(ctx, TABLE_SPOTS[1].gx, TABLE_SPOTS[1].gy, m, '#3D6B52', regime);

        // 9. String lights overhead
        drawStringLights(ctx, m, regime, totalSec);

        // 10. Depth-sorted Customer Agents
        const sortedCustomers = [...customersRef.current].sort(
          (a, b) => a.gx + a.gy - (b.gx + b.gy)
        );
        sortedCustomers.forEach((c) => drawCustomerAgent(ctx, c, m, totalSec));

        // 11. Foreground cactus accent
        drawSaguaroCactus(ctx, -3.3, 2.8, m, 0.88);

        // 12. Floating Feedback ($ & hearts)
        drawFloatingFeedbacks(ctx, feedbacksRef.current, m);

        // 13. Monsoon Rain Overlay
        if (regime === 'MONSOON') {
          drawMonsoonRain(ctx, rainRef.current, width, height);
        }
      }

      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [onStatsChange]);

  const getLocalCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: -1, y: -1 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const isInsideMailbox = (x: number, y: number) => {
    const box = mailboxHitRef.current;
    return Math.hypot(x - box.x, y - box.y) <= box.radius * 1.25;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(e.clientX, e.clientY);
    const hit = isInsideMailbox(x, y);
    if (hit !== mailboxHovered) {
      setMailboxHovered(hit);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    soundService.unlock();
    const { x, y } = getLocalCoords(e.clientX, e.clientY);
    if (isInsideMailbox(x, y)) {
      soundService.playLetterChime();
      onMailboxOpen();
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[350px] sm:h-[420px] lg:h-[500px] rounded-3xl overflow-hidden border border-[#2B1E1A]/10 shadow-cozy bg-[#F6EBDC]"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setMailboxHovered(false)}
        onClick={handleCanvasClick}
        className={`w-full h-full block touch-manipulation ${
          mailboxHovered ? 'cursor-pointer' : 'cursor-default'
        }`}
        aria-label="Interactive 2D isometric simulation of AS restaurant in Phoenix, Arizona"
      />

      {mailboxHovered && (
        <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#FFF8F0]/95 text-[#2B1E1A] text-xs font-semibold shadow-sm border border-[#D95D39]/30">
          Mailbox for Anh — tap to read
        </div>
      )}

      {/* Subtle corner caption */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-full bg-[#2B1E1A]/65 backdrop-blur-sm text-[#FFF8F0] text-[11px] font-medium">
        {brbActive
          ? 'BRB Active • Customers auto-order at the QR Stand'
          : 'Live Phoenix Patio • Look closely around the cart corner'}
      </div>
    </div>
  );
};
