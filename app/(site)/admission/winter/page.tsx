"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AdmissionTabs from "@/app/components/admission/AdmissionTabs";
import GuideViewer from "@/app/components/admission/GuideViewer";
import { W27_CSS, initWinter27 } from "./winter27";
import { W27_HTML } from "./winter27Html";

// 강좌안내(고1·고2·고3) — PDF 대신 페이지 이미지 뷰어로 열기 (PDF 파일은 사이트에 올리지 않음)
//   이미지: public/winter-guide/2027-g1 · g2 · g3 / 01.webp ~
//   PDF가 바뀌면 이미지를 다시 뽑아 같은 이름으로 덮어쓰고 GUIDE_VER 값을 바꿔주세요 (브라우저 캐시 갱신용)
const GUIDE_VER = "1217b";
const guide = (g: number, n: number, sub: string) => ({
  title: `2027 수원 윈터스쿨 강좌안내 · 고${g}`,
  sub,
  pages: Array.from({ length: n }, (_, i) => `/winter-guide/2027-g${g}/${String(i + 1).padStart(2, "0")}.webp?v=${GUIDE_VER}`),
});
const GUIDES: Record<string, ReturnType<typeof guide>> = {
  g1: guide(1, 52, "예비 고1 (현 중3)"),
  g2: guide(2, 36, "예비 고2 (현 고1)"),
  g3: guide(3, 28, "예비 고3 (현 고2)"),
};

// 본문은 pcjongro winter27 레퍼런스와 같은 UI·애니메이션(.jr-winter27)을 섀도 DOM 안에 그대로 렌더링
export default function WinterPage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<ShadowRoot | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    document.title = "2027 윈터스쿨 | 5A 아카데미 수원점";
    const host = hostRef.current;
    if (!host) return;

    let shadow = shadowRef.current;
    if (!shadow) {
      shadow = host.attachShadow({ mode: "open" });
      shadowRef.current = shadow;
    }
    shadow.innerHTML = `<style>${W27_CSS}</style>${W27_HTML}`;
    const dispose = initWinter27(shadow);

    // 강좌안내 고1·고2·고3 버튼 → 이미지 뷰어
    const onGuide = (e: Event) => {
      const el = e
        .composedPath()
        .find((n) => n instanceof HTMLElement && n.dataset.guide) as HTMLElement | undefined;
      if (!el) return;
      e.preventDefault();
      if (GUIDES[el.dataset.guide!]) setOpen(el.dataset.guide!);
    };
    shadow.addEventListener("click", onGuide);
    return () => {
      shadow?.removeEventListener("click", onGuide);
      dispose();
    };
  }, []);

  const g = open ? GUIDES[open] : null;

  return (
    <main className="flex-1">
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      <link
        href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Poppins:wght@600;700;800&display=swap"
        rel="stylesheet"
      />

      <div className="relative isolate overflow-hidden border-b border-line bg-brand-light">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-white.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-1/2 -z-10 h-[190%] -translate-y-1/2 select-none opacity-[0.7] sm:right-6"
        />
        <div className="mx-auto max-w-6xl px-5 py-10 lg:px-8">
          <p className="text-sm font-bold text-brand">모집안내</p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-ink sm:text-3xl">2027 윈터스쿨</h1>
          <p className="mt-2 text-sm text-muted">2028 대입 개편, 준비는 이번 겨울부터.</p>
        </div>
      </div>

      <AdmissionTabs contained />

      <div ref={hostRef} className="w-full" />

      {g && <GuideViewer open title={g.title} sub={g.sub} pages={g.pages} onClose={close} />}
    </main>
  );
}
