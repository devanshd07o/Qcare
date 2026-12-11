import React, { ButtonHTMLAttributes, ReactNode, useState, useEffect, useId, useCallback } from 'react';
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, type PanInfo, type Transition, type Variant } from 'motion/react';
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

/**
 * Word-level animated headline reveal
 * Adapted from D:\LetsCode\UI_COMPONENTS\motion-primitives\components\core\text-effect.tsx (MIT)
 */
export const QCareTextEffect: React.FC<{
  children: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  delay?: number;
}> = ({ children, className = '', as = 'h1', delay = 0 }) => {
  const reduceMotion = useReducedMotion();
  const words = children.split(' ');
  const Tag = as;

  if (reduceMotion) {
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <Tag className={className}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          className="inline-block whitespace-pre"
          initial={{ opacity: 0, y: 12, filter: 'blur(5px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.38,
            delay: delay + idx * 0.045,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {word}
          {idx < words.length - 1 ? ' ' : ''}
        </motion.span>
      ))}
    </Tag>
  );
};

/**
 * Staggered blur-fade content reveal
 * Adapted from D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\blur-fade.tsx (MIT)
 */
export const QCareBlurFade: React.FC<{
  children: ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Animated clinical eyebrow text shimmer
 * Adapted from D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\animated-shiny-text.tsx (MIT)
 */
export const QCareShinyText: React.FC<{
  children: ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <span className={`qc-shiny-text inline-block font-bold uppercase tracking-[0.14em] ${className}`}>
    {children}
  </span>
);

/**
 * Subtle animated perimeter glow card accent
 * Adapted from D:\LetsCode\UI_COMPONENTS\magicui\apps\www\registry\magicui\shine-border.tsx (MIT)
 */
export const QCareShineBorder: React.FC<{
  borderWidth?: number;
  className?: string;
}> = ({ borderWidth = 1.5, className = '' }) => (
  <div
    aria-hidden="true"
    style={{
      padding: borderWidth,
      backgroundImage:
        'radial-gradient(circle at 20% 20%, rgba(8,124,128,0.42), transparent 48%, rgba(20,184,166,0.32), transparent 80%)',
      mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
      WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
      maskComposite: 'exclude',
      WebkitMaskComposite: 'xor',
    }}
    className={`qc-shine-border pointer-events-none absolute inset-0 rounded-[inherit] ${className}`}
  />
);

export interface SlidingTabItem<T extends string> {
  id: T;
  label: string;
  sublabel?: string;
}

/**
 * Spring Sliding Pill Segmented Control
 * Adapted from D:\LetsCode\UI_COMPONENTS\kokonutui\components\kokonutui\smooth-tab.tsx (MIT)
 */
export function QCareSlidingTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  items: SlidingTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const layoutGroupId = useId();
  const reduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`grid gap-1 p-1 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-subtle)] ${className}`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`relative min-h-[42px] px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
              isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`sliding-tab-${layoutGroupId}`}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[0_2px_8px_-2px_rgba(16,42,67,0.12)]"
              />
            )}
            <span className="relative z-10 flex flex-col items-center justify-center leading-tight">
              <span className="truncate max-w-full">{item.label}</span>
              {item.sublabel && (
                <span className="text-[10px] font-medium text-[var(--text-secondary)] hidden sm:inline">
                  {item.sublabel}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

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
    <div
      className="relative z-0 isolate select-none"
      data-active-slide={`0${activeIdx + 1}`}
    >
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

                  {/* Top bar: slide counter + subtle prev/next arrows */}
                  <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-slate-950/75 border border-white/15 text-[11px] font-bold tabular-nums text-white">
                      0{idx + 1} / 0{frames.length}
                    </span>

                    {isTop && (
                      <div
                        className="pointer-events-auto inline-flex items-center rounded-lg bg-slate-950/65 backdrop-blur-sm border border-white/15 divide-x divide-white/15"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePrev();
                          }}
                          aria-label="Previous photo card"
                          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 rounded-l-lg cursor-pointer transition-colors duration-150"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNext();
                          }}
                          aria-label="Next photo card"
                          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 rounded-r-lg cursor-pointer transition-colors duration-150"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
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
    </div>
  );
};

/* Architectural Dot Pattern Backdrop (adapted from magicui/dot-pattern.tsx MIT) */
interface DotPatternProps {
  width?: number;
  height?: number;
  cr?: number;
  className?: string;
}

export const QCareDotPattern: React.FC<DotPatternProps> = ({
  width = 20,
  height = 20,
  cr = 1.15,
  className = '',
}) => {
  const patternId = useId();
  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full text-[var(--border-tint)] ${className}`}
    >
      <defs>
        <pattern
          id={patternId}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
        >
          <circle cx={width / 2} cy={height / 2} r={cr} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${patternId})`} />
    </svg>
  );
};

/* Pointer-Reactive Spotlight Surface Card (adapted from magicui/magic-card.tsx MIT) */
interface MagicCardProps {
  children: ReactNode;
  className?: string;
  spotlightColor?: string;
  borderGlow?: string;
  gradientSize?: number;
}

export const QCareMagicCard: React.FC<MagicCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(8, 124, 128, 0.065)',
  borderGlow = 'rgba(8, 124, 128, 0.42)',
  gradientSize = 240,
}) => {
  const prefersReduced = useReducedMotion();
  const mouseX = useMotionValue(-gradientSize);
  const mouseY = useMotionValue(-gradientSize);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (prefersReduced) return;
      const rect = e.currentTarget.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [mouseX, mouseY, prefersReduced]
  );

  const handlePointerLeave = useCallback(() => {
    mouseX.set(-gradientSize);
    mouseY.set(-gradientSize);
  }, [mouseX, mouseY, gradientSize]);

  const borderBg = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${borderGlow}, transparent 75%)`;
  const innerSpot = useMotionTemplate`radial-gradient(${gradientSize}px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 78%)`;

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative isolate overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-14px_rgba(16,42,67,0.16)] ${className}`}
    >
      {!prefersReduced && (
        <>
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            style={{ background: borderBg, padding: '1px', mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' }}
          />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-px rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            style={{ background: innerSpot }}
          />
        </>
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

/* Smooth State & Step Transition Container (adapted from motion-primitives/transition-panel.tsx MIT) */
interface TransitionPanelProps {
  children: ReactNode[];
  activeIndex: number;
  className?: string;
  transition?: Transition;
  variants?: { enter: Variant; center: Variant; exit: Variant };
}

export const QCareTransitionPanel: React.FC<TransitionPanelProps> = ({
  children,
  activeIndex,
  className = '',
  transition = { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
  variants,
}) => {
  const prefersReduced = useReducedMotion();
  const safeIdx = Math.min(Math.max(0, activeIndex), Math.max(0, children.length - 1));

  if (prefersReduced) {
    return <div className={`relative ${className}`}>{children[safeIdx]}</div>;
  }

  const resolvedVariants = variants ?? {
    enter: { opacity: 0, y: 10 },
    center: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
  };

  return (
    <div className={`relative ${className}`}>
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={safeIdx}
          variants={resolvedVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={transition}
        >
          {children[safeIdx]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
