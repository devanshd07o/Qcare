import React, { ButtonHTMLAttributes, ReactNode, useState, useEffect } from 'react';
import { motion, type PanInfo } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Curated Animated QCare Controls
 * Adapted & re-themed to QCare CSS tokens (--accent-primary #087C80, --sidebar-bg #102A43) from:
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Buttons\adamgiebl_new-bird-34.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\uiverse-galaxy\Buttons\abrahamcalsin_sour-donkey-65.html (MIT)
 * - D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\interactive-hover-button.tsx (MIT)
 * - D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\shimmer-button.tsx (MIT)
 * - D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\border-beam.tsx (MIT)
 */

interface CapsuleSlideButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  icon?: ReactNode;
}

export const QCareCapsuleSlideButton: React.FC<CapsuleSlideButtonProps> = ({
  children,
  icon,
  className = '',
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={`qc-capsule-btn focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:opacity-60 ${className}`}
      {...props}
    >
      <span className="qc-capsule-label">{children}</span>
      <span className="qc-capsule-icon" aria-hidden="true">
        {icon || <ArrowRight className="w-4 h-4 stroke-[2.25]" />}
      </span>
    </button>
  );
};

interface InteractiveHoverButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  compact?: boolean;
}

export const QCareInteractiveHoverButton: React.FC<InteractiveHoverButtonProps> = ({
  children,
  compact = false,
  className = '',
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={`group relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 active:scale-[0.985] transition-transform duration-150 ${
        compact ? 'min-h-[44px] px-4 text-xs' : 'min-h-[48px] px-5 text-sm'
      } ${className}`}
      {...props}
    >
      <span className="relative z-10 flex items-center justify-center gap-2 transition-[transform,opacity] duration-200 group-hover:translate-x-8 group-hover:opacity-0">
        <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)] transition-transform duration-300 ease-out group-hover:scale-[28]" />
        <span>{children}</span>
      </span>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-1.5 bg-[var(--accent-primary)] text-white opacity-0 -translate-x-3 transition-[transform,opacity] duration-200 group-hover:translate-x-0 group-hover:opacity-100"
      >
        <span>{children}</span>
        <ArrowRight className="w-4 h-4 stroke-[2.25]" />
      </span>
    </button>
  );
};

interface SwipeButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export const QCareSwipeButton: React.FC<SwipeButtonProps> = ({
  children,
  className = '',
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={`qc-swipe-btn min-h-[44px] px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:opacity-60 ${className}`}
      {...props}
    >
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
};

interface ShimmerButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

export const QCareShimmerButton: React.FC<ShimmerButtonProps> = ({
  children,
  className = '',
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      className={`group relative z-0 inline-flex items-center justify-center min-h-[44px] px-4 sm:px-5 rounded-xl bg-[var(--sidebar-bg)] text-white text-sm font-semibold overflow-hidden cursor-pointer border border-white/15 active:scale-[0.985] transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:opacity-60 ${className}`}
      {...props}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span
          className="qc-shimmer-ring absolute -inset-[120%]"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, rgba(20, 184, 166, 0.85) 55deg, transparent 110deg)',
          }}
        />
        <span className="absolute inset-[1.5px] rounded-[calc(0.75rem-1.5px)] bg-[var(--sidebar-bg)] transition-colors duration-150 group-hover:bg-[#173654]" />
      </span>
      <span className="relative z-10 inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
};

interface BorderBeamProps {
  size?: number;
  duration?: number;
}

export const QCareBorderBeam: React.FC<BorderBeamProps> = ({
  size = 64,
  duration = 5,
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent overflow-hidden"
      style={{
        mask: 'linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0)',
        WebkitMask: 'linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0)',
        maskComposite: 'exclude',
        WebkitMaskComposite: 'xor',
      }}
    >
      <motion.div
        className="absolute aspect-square"
        style={{
          width: size,
          offsetPath: 'rect(0 auto auto 0 round 12px)',
          background: 'linear-gradient(90deg, transparent, #087C80, #14B8A6, transparent)',
        }}
        initial={{ offsetDistance: '0%' }}
        animate={{ offsetDistance: '100%' }}
        transition={{
          repeat: Infinity,
          ease: 'linear',
          duration,
        }}
      />
    </div>
  );
};

export interface GalleryFrameItem {
  src: string;
  label: { en: string; hi: string };
  caption: { en: string; hi: string };
}

/**
 * Interactive 3D Spring Stacked Photo Deck
 * Adapted & re-themed to QCare CSS tokens (--bg-surface, --accent-primary #087C80) from:
 * - D:\LetsCode\UI_COMPONENTS\kokonutui\components\kokonutui\card-stack.tsx (MIT)
 * - D:\LetsCode\UI_COMPONENTS\motion-primitives\app\docs\carousel\carousel-custom-indicator.tsx (MIT)
 *
 * Cards auto-advance continuously every 3.5s with spring 3D depth cycling,
 * support horizontal drag-flick or click navigation on desktop & mobile, and shield
 * all <img> nodes with pointer-events-none so hover-zoom extensions never open full-size overlays.
 */
const DECK_POSES = [
  { scale: 1, y: 0, x: 0, rotate: 0, opacity: 1, zIndex: 40 },
  { scale: 0.955, y: 12, x: 10, rotate: 2, opacity: 0.95, zIndex: 30 },
  { scale: 0.91, y: 22, x: -10, rotate: -2.2, opacity: 0.85, zIndex: 20 },
  { scale: 0.865, y: 31, x: 6, rotate: 1.4, opacity: 0.72, zIndex: 10 },
];

export const QCarePhotoGallery: React.FC<{
  frames: GalleryFrameItem[];
  lang: 'en' | 'hi';
}> = ({ frames, lang }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (isDragging || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % frames.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isDragging, frames.length, activeIdx]);

  const handleNext = () => setActiveIdx((prev) => (prev + 1) % frames.length);
  const handlePrev = () => setActiveIdx((prev) => (prev - 1 + frames.length) % frames.length);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    if (info.offset.x < -50 || info.velocity.x < -300) {
      handleNext();
    } else if (info.offset.x > 50 || info.velocity.x > 300) {
      handlePrev();
    }
  };

  return (
    <div className="space-y-4 select-none">
      {/* 3D Spring Stacked Card Deck Stage */}
      <div className="relative mx-auto w-full pb-8 px-1 sm:px-3">
        <div className="relative aspect-[16/10] w-full">
          {frames.map((frame, idx) => {
            const depth = (idx - activeIdx + frames.length) % frames.length;
            const pose = DECK_POSES[Math.min(depth, DECK_POSES.length - 1)];
            const isTop = depth === 0;

            return (
              <motion.div
                key={frame.src}
                style={{
                  zIndex: pose.zIndex,
                  originX: 0.5,
                  originY: 0.85,
                }}
                initial={false}
                animate={{
                  scale: pose.scale,
                  y: pose.y,
                  x: pose.x,
                  rotate: pose.rotate,
                  opacity: pose.opacity,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 260,
                  damping: 24,
                  mass: 0.85,
                }}
                drag={isTop ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.35}
                onDragStart={() => setIsDragging(true)}
                onDragEnd={handleDragEnd}
                whileDrag={{ scale: 0.985, rotate: -1.5, cursor: 'grabbing' }}
                onClick={() => {
                  if (!isTop) {
                    setActiveIdx(idx);
                  }
                }}
                className={`absolute inset-0 rounded-2xl border bg-[var(--bg-surface)] p-1.5 shadow-[0_8px_28px_-8px_rgba(16,42,67,0.22)] ${
                  isTop
                    ? 'border-[var(--accent-primary)] cursor-grab'
                    : 'border-[var(--border-subtle)] cursor-pointer'
                }`}
              >
                <div className="relative h-full w-full overflow-hidden rounded-xl bg-slate-900">
                  <img
                    src={frame.src}
                    alt={frame.label[lang]}
                    draggable={false}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    className="pointer-events-none select-none h-full w-full object-cover"
                  />

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />

                  {/* Top badge */}
                  <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-slate-950/75 border border-white/15 text-[11px] font-bold tabular-nums text-white">
                      0{idx + 1} / 0{frames.length}
                    </span>
                  </div>

                  {/* Card caption */}
                  {isTop && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                        {frame.label[lang]}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-100 mt-1 max-w-prose leading-relaxed">
                        {frame.caption[lang]}
                      </p>
                      <div className="mt-2.5 h-0.5 w-full rounded-full bg-white/20 overflow-hidden">
                        <motion.div
                          key={`deck-timer-${activeIdx}`}
                          className="h-full w-full origin-left bg-teal-400"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: isDragging ? 0 : 1 }}
                          transition={{ duration: 3.5, ease: 'linear' }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Bottom Interactive Deck Controls (motion-primitives indicator strip) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Gallery slides">
          {frames.map((frame, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={frame.src}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIdx(idx)}
                aria-label={frame.label[lang]}
                className={`relative min-h-[38px] min-w-[44px] px-2.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors duration-150 ${
                  isActive
                    ? 'text-white'
                    : 'text-[var(--text-secondary)] bg-[var(--bg-page)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="qcare-deck-pill"
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-lg bg-[var(--accent-primary)]"
                  />
                )}
                <span className="relative z-10">0{idx + 1}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo card"
            className="min-h-[38px] min-w-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors duration-150 active:scale-95"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo card"
            className="min-h-[38px] min-w-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors duration-150 active:scale-95"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
