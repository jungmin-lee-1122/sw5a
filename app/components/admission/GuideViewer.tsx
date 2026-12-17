"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * 강좌안내 이미지 뷰어 (PDF 대신 페이지 이미지만 사용 → PDF 파일 다운로드 불가)
 * - 세로 스크롤로 페이지 넘김, 현재 페이지 표시
 * - 확대: 모바일 두 손가락 핀치 · 두 번 탭 / PC Ctrl(⌘)+휠 · 트랙패드 핀치 · +/- 버튼
 * - 이미지 우클릭 저장 · 끌어서 저장 · 길게 눌러 저장 막기
 */

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  pages: string[];
  pageW?: number;
  pageH?: number;
};

const MIN = 1;
const MAX = 3.5;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

export default function GuideViewer({ open, onClose, title, sub, pages, pageW = 1984, pageH = 2804 }: Props) {
  const scRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [baseW, setBaseW] = useState(0);
  const [cur, setCur] = useState(1);
  const [hint, setHint] = useState(true);
  const anchor = useRef<{ cx: number; cy: number; mx: number; my: number; il: number; it: number; r: number } | null>(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  // 닫기: 열 때 쌓아둔 기록이 있으면 뒤로가기로 닫아 기록을 깔끔하게 유지
  const requestClose = useCallback(() => {
    if (history.state?.guideViewer) history.back();
    else onClose();
  }, [onClose]);

  // 줌 변경 시, 손가락/커서 아래 지점이 그대로 있도록 스크롤 보정
  const zoomAt = useCallback((next: number, mx?: number, my?: number) => {
    const sc = scRef.current;
    const inner = innerRef.current;
    if (!sc || !inner) return;
    const z = clamp(next);
    const prev = zoomRef.current;
    if (Math.abs(z - prev) < 0.001) return;
    const px = mx ?? sc.clientWidth / 2;
    const py = my ?? sc.clientHeight / 2;
    anchor.current = {
      cx: sc.scrollLeft + px,
      cy: sc.scrollTop + py,
      mx: px,
      my: py,
      il: inner.offsetLeft,
      it: inner.offsetTop,
      r: z / prev,
    };
    zoomRef.current = z;
    setZoom(z);
  }, []);

  useLayoutEffect(() => {
    const a = anchor.current;
    const sc = scRef.current;
    const inner = innerRef.current;
    if (!a || !sc || !inner) return;
    sc.scrollLeft = inner.offsetLeft + (a.cx - a.il) * a.r - a.mx;
    sc.scrollTop = inner.offsetTop + (a.cy - a.it) * a.r - a.my;
    anchor.current = null;
  }, [zoom]);

  // 화면 폭에 맞춘 기본 너비 (PC 최대 960px)
  useEffect(() => {
    if (!open) return;
    const sc = scRef.current;
    if (!sc) return;
    const fit = () => {
      const pad = window.innerWidth < 640 ? 16 : 48;
      setBaseW(Math.min(sc.clientWidth - pad, 960));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(sc);
    return () => ro.disconnect();
  }, [open]);

  // 열릴 때: 스크롤 잠금 · ESC · 뒤로가기로 닫기 · 상태 초기화
  useEffect(() => {
    if (!open) return;
    setZoom(1);
    zoomRef.current = 1;
    setCur(1);
    setHint(true);
    scRef.current?.scrollTo(0, 0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    if (!history.state?.guideViewer) history.pushState({ guideViewer: true }, "");
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    const t = window.setTimeout(() => setHint(false), 3500);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
      window.clearTimeout(t);
    };
  }, [open, onClose, requestClose]);

  // 현재 페이지 표시 (화면 위쪽 1/3 지점에 걸친 페이지)
  useEffect(() => {
    if (!open) return;
    const sc = scRef.current;
    if (!sc) return;
    let raf = 0;
    const calc = () => {
      raf = 0;
      const y = sc.scrollTop + sc.clientHeight / 3;
      const els = sc.querySelectorAll<HTMLElement>("[data-page]");
      let n = 1;
      els.forEach((el) => {
        if (el.offsetTop <= y) n = Number(el.dataset.page);
      });
      setCur(n);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(calc);
    };
    sc.addEventListener("scroll", onScroll, { passive: true });
    calc();
    return () => {
      sc.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [open, baseW]);

  // 터치: 두 손가락 핀치 · 두 번 탭 / 휠: Ctrl(⌘)+휠 · 트랙패드 핀치
  useEffect(() => {
    if (!open) return;
    const sc = scRef.current;
    if (!sc) return;
    let pinch: { d: number; z: number } | null = null;
    let lastTap = 0;
    const rel = (x: number, y: number) => {
      const r = sc.getBoundingClientRect();
      return [x - r.left, y - r.top] as const;
    };
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinch = { d: dist(e.touches), z: zoomRef.current };
        setHint(false);
      }
    };
    const onMove = (e: TouchEvent) => {
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        const [mx, my] = rel(
          (e.touches[0].clientX + e.touches[1].clientX) / 2,
          (e.touches[0].clientY + e.touches[1].clientY) / 2,
        );
        zoomAt(pinch.z * (dist(e.touches) / pinch.d), mx, my);
      }
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
      if (e.touches.length === 0 && e.changedTouches.length === 1) {
        const now = Date.now();
        if (now - lastTap < 280) {
          const t = e.changedTouches[0];
          const [mx, my] = rel(t.clientX, t.clientY);
          zoomAt(zoomRef.current > 1.2 ? 1 : 2.2, mx, my);
          lastTap = 0;
          setHint(false);
        } else lastTap = now;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [mx, my] = rel(e.clientX, e.clientY);
      zoomAt(zoomRef.current * Math.exp(-e.deltaY * 0.01), mx, my);
    };
    sc.addEventListener("touchstart", onStart, { passive: true });
    sc.addEventListener("touchmove", onMove, { passive: false });
    sc.addEventListener("touchend", onEnd, { passive: true });
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      sc.removeEventListener("touchstart", onStart);
      sc.removeEventListener("touchmove", onMove);
      sc.removeEventListener("touchend", onEnd);
      sc.removeEventListener("wheel", onWheel);
    };
  }, [open, zoomAt]);

  if (!open) return null;

  const w = baseW * zoom;
  const block = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[300] flex flex-col bg-[#0b1020] text-white"
      onContextMenu={block}
    >
      {/* 상단 바 */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/10 px-3 sm:h-16 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold sm:text-[16px]">{title}</p>
          {sub && <p className="truncate text-[11px] text-white/55 sm:text-[12px]">{sub}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 font-mono text-[12px] tabular-nums text-white/85 sm:text-[13px]">
          {cur} / {pages.length}
        </span>
        <div className="hidden shrink-0 items-center rounded-full bg-white/10 sm:flex">
          <button type="button" aria-label="축소" onClick={() => zoomAt(zoom - 0.5)} className="h-9 w-9 text-lg leading-none hover:text-[#ffd27a] disabled:opacity-30" disabled={zoom <= MIN}>
            −
          </button>
          <button type="button" onClick={() => zoomAt(1)} className="min-w-[52px] text-[12px] font-semibold tabular-nums text-white/85 hover:text-[#ffd27a]">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" aria-label="확대" onClick={() => zoomAt(zoom + 0.5)} className="h-9 w-9 text-lg leading-none hover:text-[#ffd27a] disabled:opacity-30" disabled={zoom >= MAX}>
            +
          </button>
        </div>
        <button
          type="button"
          aria-label="닫기"
          onClick={requestClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {/* 페이지 */}
      <div ref={scRef} className="relative min-h-0 flex-1 overflow-auto overscroll-contain" style={{ touchAction: "pan-x pan-y" }}>
        <div
          ref={innerRef}
          className="mx-auto flex flex-col py-4 sm:py-8"
          style={{ width: w || undefined, gap: Math.round(10 * zoom) }}
        >
          {pages.map((src, i) => (
            <div
              key={src}
              data-page={i + 1}
              className="relative w-full overflow-hidden rounded-[6px] bg-white shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
              style={{ aspectRatio: `${pageW} / ${pageH}` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`${title} ${i + 1}쪽`}
                width={pageW}
                height={pageH}
                loading={i < 2 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                onDragStart={block}
                onContextMenu={block}
                className="pointer-events-none block h-full w-full select-none"
                style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" } as React.CSSProperties}
              />
            </div>
          ))}
        </div>
      </div>

      {/* 모바일 줌 버튼 + 안내 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 pb-[max(14px,env(safe-area-inset-bottom))] sm:hidden">
        <p
          className={`rounded-full bg-black/70 px-3.5 py-1.5 text-[12px] text-white/90 transition-opacity duration-500 ${hint ? "opacity-100" : "opacity-0"}`}
        >
          두 손가락으로 벌리거나 두 번 탭하면 확대돼요
        </p>
        <div className="pointer-events-auto flex items-center rounded-full bg-[#1b2c55]/95 shadow-lg ring-1 ring-white/10">
          <button type="button" aria-label="축소" onClick={() => zoomAt(zoom - 0.5)} disabled={zoom <= MIN} className="h-10 w-11 text-xl leading-none disabled:opacity-30">
            −
          </button>
          <button type="button" onClick={() => zoomAt(1)} className="min-w-[56px] text-[13px] font-semibold tabular-nums">
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" aria-label="확대" onClick={() => zoomAt(zoom + 0.5)} disabled={zoom >= MAX} className="h-10 w-11 text-xl leading-none disabled:opacity-30">
            +
          </button>
        </div>
      </div>
    </div>
  );
}
