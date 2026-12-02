import React, { useEffect, useRef, useState } from 'react';
import { DoorOpen, Flame, Flower2, Orbit, ReceiptText, RotateCcw } from 'lucide-react';
import type {
  CustomerArchetype,
  FloatingFeedback,
  MenuCategory,
  OpeningStage,
  OwnerSimState,
  SimCustomer,
  SimStats,
  WeatherRegime,
  WeatherState,
} from '../../types/index.ts';
import { soundService } from '../../services/soundService.ts';
import {
  PhoenixDioramaController,
  type ProjectedFeedback,
  type ProjectedOverlayBubble,
} from './threeScene.ts';
import type { InteractiveTarget } from './threeProps.ts';

interface PhoenixSimCanvasProps {
  weather: WeatherState;
  openingStage: OpeningStage;
  burnerCount: number;
  rehearsalBrbActive: boolean;
  speedMultiplier: 1 | 2;
  onOpenShop: () => void;
  onServeFirstGuest: () => void;
  onOpenFirstTicket: () => void;
  onMailboxOpen: () => void;
  onSkipToOpen?: () => void;
  onReplayOpening?: () => void;
  onStatsChange: (stats: SimStats) => void;
}

const ARCHETYPES: Array<{
  archetype: CustomerArchetype;
  shirt: string;
  hair: string;
  skin: string;
  hat: boolean;
}> = [
  { archetype: 'ASU Student', shirt: '#8C1D40', hair: '#241916', skin: '#EAC09E', hat: false },
  { archetype: 'Downtown Tech Worker', shirt: '#3A5A78', hair: '#4A3728', skin: '#F2CCB0', hat: false },
  { archetype: 'AZ Spice Lover', shirt: '#C24522', hair: '#1F1A17', skin: '#D49E79', hat: true },
  { archetype: 'Snowbird', shirt: '#2F5E45', hair: '#D9D6D2', skin: '#F4D5BE', hat: true },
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
      { item: 'AS Signature Combo', category: 'refreshers' as const, price: 14.5, bubble: 'Bánh Mì + Iced Tea!' },
      { item: 'Bún Thịt Nướng', category: 'favorites' as const, price: 13.5, bubble: 'Chilled Bún Thịt Nướng!' },
      { item: 'Cà Phê Muối', category: 'refreshers' as const, price: 6.0, bubble: 'Salted Cream Coffee!' },
    ];
    return opts[Math.floor(Math.random() * opts.length)];
  }

  if (regime === 'COOL_EVENING') {
    return {
      item: 'Shaking Beef Cơm Niêu',
      category: 'com_nieu',
      price: 17.0,
      bubble: 'Sizzling Cơm Niêu!',
    };
  }

  if (regime === 'MONSOON') {
    return {
      item: 'Saigon Classic Combo',
      category: 'banh_mi',
      price: 14.5,
      bubble: 'Grab & Go Bánh Mì!',
    };
  }

  return {
    item: 'BBQ Pork Bánh Mì + Iced Coffee',
    category: 'refreshers',
    price: 14.5,
    bubble: 'Saigon sunset & Bánh Mì!',
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

const HOVER_LABELS: Record<InteractiveTarget, string> = {
  sign: 'Biển hiệu Closed / Open — bấm để mở tiệm',
  claypot: 'Nồi cơm niêu — bấm để mở nắp phục vụ #001',
  ticket001: 'Đơn đầu tiên · #001 — bấm để xem lại',
  mailbox: 'Hòm thư & hoa cẩm chướng — bấm để đọc thư',
};

export const PhoenixSimCanvas: React.FC<PhoenixSimCanvasProps> = ({
  weather,
  openingStage,
  burnerCount,
  rehearsalBrbActive,
  speedMultiplier,
  onOpenShop,
  onServeFirstGuest,
  onOpenFirstTicket,
  onMailboxOpen,
  onSkipToOpen,
  onReplayOpening,
  onStatsChange,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dioramaRef = useRef<PhoenixDioramaController | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  const [hoveredTarget, setHoveredTarget] = useState<InteractiveTarget | null>(null);
  const [bubbles, setBubbles] = useState<ProjectedOverlayBubble[]>([]);
  const [floatingTexts, setFloatingTexts] = useState<ProjectedFeedback[]>([]);

  const liveStatusAnnouncement =
    openingStage === 'closed'
      ? 'AS restaurant storefront is Closed. Tap Mở cửa to flip the sign and turn on the lights.'
      : openingStage === 'first_guest'
        ? 'Lights are on! Your first guest asks for cơm niêu with a crispy rice crust. Lift the lid on the claypot to serve #001.'
        : 'Đơn đầu tiên · #001 served! Simulator controls and Lunch Rush Rehearsal are now ready.';

  const weatherRef = useRef(weather);
  const stageRef = useRef(openingStage);
  const burnerRef = useRef(burnerCount);
  const brbRef = useRef(rehearsalBrbActive);
  const speedRef = useRef(speedMultiplier);
  const reducedMotionRef = useRef(reducedMotion);
  const callbacksRef = useRef({
    onOpenShop,
    onServeFirstGuest,
    onOpenFirstTicket,
    onMailboxOpen,
    onStatsChange,
  });

  useEffect(() => {
    weatherRef.current = weather;
    stageRef.current = openingStage;
    burnerRef.current = burnerCount;
    brbRef.current = rehearsalBrbActive;
    speedRef.current = speedMultiplier;
    reducedMotionRef.current = reducedMotion;
    callbacksRef.current = {
      onOpenShop,
      onServeFirstGuest,
      onOpenFirstTicket,
      onMailboxOpen,
      onStatsChange,
    };
  }, [
    weather,
    openingStage,
    burnerCount,
    rehearsalBrbActive,
    speedMultiplier,
    reducedMotion,
    onOpenShop,
    onServeFirstGuest,
    onOpenFirstTicket,
    onMailboxOpen,
    onStatsChange,
  ]);

  const customersRef = useRef<SimCustomer[]>([]);
  const feedbacksRef = useRef<FloatingFeedback[]>([]);
  const ownerStateRef = useRef<OwnerSimState>('CLOSED');
  const ownerWorkTimerRef = useRef(0);
  const spawnTimerRef = useRef(0.5);
  const statsRef = useRef<SimStats>({
    revenue: 15.5,
    ordersServed: 1,
    happyRate: 100,
    qrOrdersCaptured: 0,
  });

  useEffect(() => {
    if (openingStage === 'closed') {
      customersRef.current = [];
      feedbacksRef.current = [];
      ownerStateRef.current = 'CLOSED';
    } else if (openingStage === 'first_guest') {
      ownerStateRef.current = 'FIRST_GUEST_WAIT';
      customersRef.current = [
        {
          id: 'first-guest-001',
          archetype: 'Vietnamese Expat',
          state: 'WAITING_IN_QUEUE',
          gx: QUEUE_SPOTS[0].gx,
          gy: QUEUE_SPOTS[0].gy,
          targetGx: QUEUE_SPOTS[0].gx,
          targetGy: QUEUE_SPOTS[0].gy,
          shirtColor: '#E09F3E',
          hairColor: '#1D1816',
          skinColor: '#EDC3A3',
          hasHat: false,
          orderedItemName: 'Cơm Niêu cháy giòn',
          orderedCategory: 'com_nieu',
          orderPrice: 15.5,
          bubbleText: 'Cho 1 cơm niêu cháy giòn nhé!',
          bubbleTimer: 999,
          stateTimer: 0,
          tableIndex: null,
          queueIndex: 0,
          paid: false,
        },
      ];
    } else {
      const firstGuest = customersRef.current.find((c) => c.id === 'first-guest-001');
      if (firstGuest && firstGuest.state === 'WAITING_IN_QUEUE') {
        firstGuest.paid = true;
        firstGuest.queueIndex = null;
        firstGuest.tableIndex = 0;
        firstGuest.state = 'WALKING_TO_TABLE';
        firstGuest.targetGx = TABLE_SPOTS[0].gx;
        firstGuest.targetGy = TABLE_SPOTS[0].gy;
        firstGuest.bubbleText = 'Cơm niêu giòn ngon quá!';
        firstGuest.bubbleTimer = 3.2;
        feedbacksRef.current.push({
          id: `first-fb-${Date.now()}`,
          gx: 0.05,
          gy: -0.74,
          text: 'Đơn đầu tiên · #001 ★',
          color: '#C24522',
          age: 0,
          duration: 2.6,
        });
      }
    }
  }, [openingStage]);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const controller = new PhoenixDioramaController(container);
    dioramaRef.current = controller;
    const dom = controller.getDomElement();

    const ro = new ResizeObserver(() => controller.resize());
    ro.observe(container);

    let pointerDownPos: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const hit = controller.hitTest(e.clientX, e.clientY);
      controller.setHovered(hit);
      setHoveredTarget((prev) => (prev === hit ? prev : hit));
    };

    const onPointerLeave = () => {
      controller.setHovered(null);
      setHoveredTarget(null);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (moved > 6) return; // Ignore orbit drags

      soundService.unlock();
      const target = controller.hitTest(e.clientX, e.clientY);
      if (target === 'mailbox') {
        soundService.playLetterChime();
        callbacksRef.current.onMailboxOpen();
      } else if (target === 'sign' && stageRef.current === 'closed') {
        soundService.playTapChime();
        callbacksRef.current.onOpenShop();
      } else if (target === 'claypot' && stageRef.current === 'first_guest') {
        soundService.playSizzle();
        callbacksRef.current.onServeFirstGuest();
      } else if (target === 'ticket001' && stageRef.current === 'open') {
        soundService.playTapChime();
        callbacksRef.current.onOpenFirstTicket();
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('pointerup', onPointerUp);

    let animId = 0;
    let lastTime = performance.now();
    let totalSec = 0;
    let uiSyncAccum = 0;

    const spawnCustomer = () => {
      if (customersRef.current.length >= 5) return;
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
      const target = goingToQr ? QR_SPOT : QUEUE_SPOTS[queueIdx ?? 0];

      customersRef.current.push({
        id,
        archetype: arch.archetype,
        state: goingToQr ? 'WALKING_TO_QR' : 'WALKING_TO_QUEUE',
        gx: -0.4 + (Math.random() - 0.5) * 0.5,
        gy: 4.1,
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
        bubbleTimer: 3.2,
        stateTimer: 0,
        tableIndex: null,
        queueIndex: queueIdx,
        paid: false,
      });
    };

    const stepSimulation = (dt: number) => {
      const stage = stageRef.current;
      const regime = weatherRef.current.regime;

      if (stage === 'closed') {
        ownerStateRef.current = 'CLOSED';
        return;
      }
      if (stage === 'first_guest') {
        ownerStateRef.current = 'FIRST_GUEST_WAIT';
        return;
      }

      const isBrb = brbRef.current;
      const speedFactor = regime === 'MONSOON' ? 1.3 : 1.0;

      spawnTimerRef.current -= dt;
      if (spawnTimerRef.current <= 0) {
        spawnCustomer();
        spawnTimerRef.current = 3.4 + Math.random() * 2.2;
      }

      if (isBrb) {
        ownerStateRef.current = 'BRB_AWAY';
      } else {
        if (ownerStateRef.current === 'BRB_AWAY' || ownerStateRef.current === 'FIRST_GUEST_WAIT') {
          ownerStateRef.current = 'IDLE';
        }
        if (ownerWorkTimerRef.current > 0) {
          ownerWorkTimerRef.current -= dt;
          if (ownerWorkTimerRef.current <= 0) {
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
              callbacksRef.current.onStatsChange({ ...statsRef.current });
              soundService.playDing();

              feedbacksRef.current.push({
                id: `fb-${Date.now()}-${Math.random()}`,
                gx: front.gx,
                gy: front.gy,
                text: `+$${front.orderPrice.toFixed(2)}`,
                color: '#2F5E45',
                age: 0,
                duration: 1.8,
              });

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
                front.bubbleText = 'Ngon quá!';
                front.bubbleTimer = 2.4;
              } else {
                front.state = 'LEAVING';
                front.targetGx = -0.5;
                front.targetGy = 4.5;
                front.bubbleText = 'Thank you, Anh!';
                front.bubbleTimer = 2.2;
              }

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
              front.orderedCategory === 'com_nieu' ? 'COOKING_CLAYPOT' : 'MAKING_BANH_MI';
            ownerWorkTimerRef.current = front.orderedCategory === 'com_nieu' ? 2.3 : 1.7;
            if (front.orderedCategory === 'com_nieu') {
              soundService.playSizzle();
            }
          } else {
            ownerStateRef.current = 'IDLE';
          }
        }
      }

      if (isBrb) {
        customersRef.current.forEach((c) => {
          if (c.state === 'WALKING_TO_QUEUE' || c.state === 'WAITING_IN_QUEUE') {
            c.queueIndex = null;
            c.state = 'WALKING_TO_QR';
            c.targetGx = QR_SPOT.gx + (Math.random() - 0.5) * 0.2;
            c.targetGy = QR_SPOT.gy + (Math.random() - 0.5) * 0.2;
            c.bubbleText = "Anh's BRB — scanning QR!";
            c.bubbleTimer = 2.5;
          }
        });
      }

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
            c.bubbleText = 'QR order sent!';
            c.bubbleTimer = 2.8;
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
                callbacksRef.current.onStatsChange({ ...statsRef.current });
                soundService.playDing();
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
            c.stateTimer = 4.0;
          } else if (c.state === 'EATING') {
            c.stateTimer -= dt;
            if (c.stateTimer <= 0) {
              c.tableIndex = null;
              c.state = 'LEAVING';
              c.targetGx = -0.3 + (Math.random() - 0.5) * 0.5;
              c.targetGy = 4.6;
              c.bubbleText = '5★ Sonoran Saigon!';
              c.bubbleTimer = 2.2;
            }
          }
        }
      });

      customersRef.current = customersRef.current.filter(
        (c) => !(c.state === 'LEAVING' && Math.hypot(c.gx - c.targetGx, c.gy - c.targetGy) < 0.08)
      );

      feedbacksRef.current.forEach((f) => {
        f.age += dt;
      });
      feedbacksRef.current = feedbacksRef.current.filter((f) => f.age < f.duration);
    };

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const dt = rawDt * (reducedMotionRef.current ? 1 : speedRef.current);
      totalSec += dt;

      stepSimulation(dt);

      const projected = controller.updateAndRender({
        dt,
        totalSec,
        regime: weatherRef.current.regime,
        daylight: weatherRef.current.phoenixDaylight,
        openingStage: stageRef.current,
        ownerState: ownerStateRef.current,
        burnerCount: burnerRef.current,
        brbActive: brbRef.current,
        reducedMotion: reducedMotionRef.current,
        customers: customersRef.current,
        feedbacks: feedbacksRef.current,
      });

      uiSyncAccum += rawDt;
      if (uiSyncAccum >= 0.045) {
        uiSyncAccum = 0;
        setBubbles(projected.bubbles);
        setFloatingTexts(projected.feedbacks);
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('pointerup', onPointerUp);
      controller.dispose();
      dioramaRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-3">
      <div
        className={`relative w-full h-[360px] sm:h-[440px] lg:h-[500px] rounded-2xl overflow-hidden border border-[#E5D9CC] shadow-cozy bg-[#F3EAE0] ${
          hoveredTarget ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div ref={viewportRef} className="w-full h-full" />

        {/* Projected 3D Speech Bubbles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {bubbles.map((b) => (
            <div
              key={b.id}
              style={{
                left: `${b.x}px`,
                top: `${b.y}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className="absolute px-2.5 py-1 rounded-xl bg-[#FFFDF9]/95 border border-[#C24522]/35 text-[#241916] text-[11px] font-bold shadow-sm whitespace-nowrap"
            >
              {b.text}
            </div>
          ))}

          {floatingTexts.map((f) => (
            <div
              key={f.id}
              style={{
                left: `${f.x}px`,
                top: `${f.y}px`,
                color: f.color,
                opacity: f.opacity,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute font-display font-extrabold text-xs drop-shadow-sm whitespace-nowrap"
            >
              {f.text}
            </div>
          ))}
        </div>

        {/* Top-left Phoenix Time + Weather Pill */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span className="px-2.5 py-1 rounded-full bg-[#241916]/75 backdrop-blur-sm text-[#FFFDF9] text-[11px] font-semibold">
            {weather.phoenixLocalTime} • {weather.tempF !== null ? `${weather.tempF}°F` : 'Weather offline'}
          </span>
          {reducedMotion && (
            <span className="px-2.5 py-1 rounded-full bg-[#2F5E45]/90 text-[#FFFDF9] text-[11px] font-semibold">
              Reduced motion
            </span>
          )}
        </div>

        {/* Top-right Reset 3D Camera + Hover Tooltip */}
        <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => dioramaRef.current?.resetCamera()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFFDF9]/90 hover:bg-[#FFFDF9] text-[#241916] text-[11px] font-bold border border-[#E5D9CC] shadow-sm"
            title="Reset 3D camera angle"
          >
            <Orbit className="w-3.5 h-3.5 text-[#C24522]" />
            <span>Reset 3D</span>
          </button>

          {hoveredTarget && (
            <div className="pointer-events-none px-2.5 py-1 rounded-full bg-[#241916]/85 text-[#FFFDF9] text-[11px] font-semibold shadow-sm">
              {HOVER_LABELS[hoveredTarget]}
            </div>
          )}
        </div>

        {/* Bottom-left 3D Orbit & Scene Hint */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 px-2.5 py-1 rounded-full bg-[#241916]/75 backdrop-blur-sm text-[#FFFDF9] text-[11px] font-medium">
          {openingStage === 'closed'
            ? '3D Diorama • Drag to rotate • Tap Mở cửa to open'
            : openingStage === 'first_guest'
              ? 'First Guest Waiting • Tap claypot lid to serve #001'
              : rehearsalBrbActive
                ? 'Rehearsal BRB • Drag/zoom 3D view'
                : '3D Live • Drag to orbit, scroll to zoom'}
        </div>
      </div>

      {/* Screen-reader live announcement */}
      <div className="sr-only" aria-live="polite">
        {liveStatusAnnouncement}
      </div>

      {/* Ordinary Labeled Controls for Every Interactive Scene Object */}
      <div className="rounded-2xl bg-[#FFFDF9] border border-[#E5D9CC] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        {openingStage === 'closed' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-open-shop"
              type="button"
              onClick={() => {
                soundService.unlock();
                soundService.playTapChime();
                onOpenShop();
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C24522] hover:bg-[#A23618] text-[#FFFDF9] text-sm font-bold shadow-sm transition-colors"
            >
              <DoorOpen className="w-4 h-4" />
              <span>Mở cửa</span>
            </button>

            {onSkipToOpen && (
              <button
                id="btn-skip-to-shop"
                type="button"
                onClick={onSkipToOpen}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F3EAE0] hover:bg-[#E5D9CC] text-[#241916] text-xs font-bold transition-colors"
              >
                Vào thẳng quán
              </button>
            )}
          </div>
        )}

        {openingStage === 'first_guest' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-serve-first-guest"
              type="button"
              onClick={() => {
                soundService.unlock();
                soundService.playSizzle();
                onServeFirstGuest();
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C24522] hover:bg-[#A23618] text-[#FFFDF9] text-sm font-bold shadow-sm transition-colors"
            >
              <Flame className="w-4 h-4" />
              <span>Mở nắp &amp; phục vụ Cơm Niêu #001</span>
            </button>
            <span className="text-xs text-[#5E463E]">
              Khách đầu tiên đang đợi cơm niêu cháy giòn.
            </span>
          </div>
        )}

        {openingStage === 'open' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E6F0EA] text-[#2F5E45] text-xs font-bold">
              <DoorOpen className="w-3.5 h-3.5" />
              Biển hiệu: Open
            </span>

            <button
              id="btn-first-ticket-001"
              type="button"
              onClick={() => {
                soundService.unlock();
                soundService.playTapChime();
                onOpenFirstTicket();
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF5EE] border border-[#C24522]/35 hover:border-[#C24522] text-[#241916] text-xs font-bold transition-colors"
            >
              <ReceiptText className="w-4 h-4 text-[#C24522]" />
              <span>Đơn đầu tiên · #001</span>
            </button>

            {onReplayOpening && (
              <button
                type="button"
                onClick={onReplayOpening}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3EAE0] hover:bg-[#E5D9CC] text-[#5E463E] text-xs font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đóng cửa lại</span>
              </button>
            )}
          </div>
        )}

        <button
          id="btn-mailbox-carnation"
          type="button"
          onClick={() => {
            soundService.unlock();
            soundService.playLetterChime();
            onMailboxOpen();
          }}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FAF5EE] border border-[#E5D9CC] hover:border-[#C24522]/50 text-[#241916] text-xs font-semibold transition-colors ml-auto"
        >
          <Flower2 className="w-4 h-4 text-[#D95C84]" />
          <span>Hòm thư &amp; hoa cẩm chướng</span>
        </button>
      </div>
    </div>
  );
};
