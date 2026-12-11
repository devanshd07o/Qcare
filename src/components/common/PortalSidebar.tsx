/* Solid Dark Navy (#102A43) Clinical L-Shell Sidebar shared across all QCare portals */
import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LogOut,
  type LucideIcon,
  PanelLeftClose,
  PanelLeftOpen,
  X
} from 'lucide-react';
import { useHospitalStore } from '../../store/useHospitalStore';

export interface PortalSidebarItem {
  id: string;
  label: string;
  sublabel?: string;
  Icon: LucideIcon;
  count?: number;
  highlightNew?: boolean;
  showCollapsedBadge?: boolean;
}

export interface PortalSidebarActionItem {
  id: string;
  label: string;
  Icon: LucideIcon;
  onClick: () => void;
  accent?: boolean;
}

export interface PortalSidebarProps {
  title: string;
  items: PortalSidebarItem[];
  actionItems?: PortalSidebarActionItem[];
  activeId: string;
  onSelect: (id: string) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onSignOut: () => void;
  unreadBadgeCount?: number;
  mobileDrawerLabel?: string;
  desktopAriaLabel?: string;
  navAriaLabel?: string;
}

export const PortalSidebar: React.FC<PortalSidebarProps> = ({
  title,
  items,
  actionItems = [],
  activeId,
  onSelect,
  isExpanded,
  onToggleExpand,
  onSignOut,
  unreadBadgeCount = 0,
  mobileDrawerLabel = 'Portal navigation',
  desktopAriaLabel = 'Portal sidebar',
  navAriaLabel = 'Portal sections'
}) => {
  const {
    mobileSidebarOpen,
    setMobileSidebarOpen,
    setMobileSidebarBadgeCount
  } = useHospitalStore();

  useEffect(() => {
    setMobileSidebarBadgeCount(unreadBadgeCount);
    return () => {
      setMobileSidebarBadgeCount(0);
    };
  }, [unreadBadgeCount, setMobileSidebarBadgeCount]);

  useEffect(() => {
    return () => {
      setMobileSidebarOpen(false);
    };
  }, [setMobileSidebarOpen]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen, setMobileSidebarOpen]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileSidebarOpen]);

  return (
    <>
      {/* Mobile Slide-In Drawer is opened directly from the top-left Header opener across all portals */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div
            className="md:hidden fixed inset-0 z-[60] print:hidden"
            id="portal-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={mobileDrawerLabel}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-[#102A43]/25"
              aria-hidden="true"
            />

            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 left-0 z-10 w-[264px] max-w-[82vw] bg-[#102A43] flex flex-col p-3.5 select-none"
            >
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300 truncate px-1">
                  {title}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  data-testid="mobile-sidebar-close"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-white/15 bg-white/5 text-white hover:bg-white/12 transition-colors duration-150 cursor-pointer"
                >
                  <X className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </button>
              </div>

              <nav aria-label="Mobile sections" className="flex-1 space-y-1 overflow-y-auto">
                {items.map(item => {
                  const active = activeId === item.id;
                  const NavIcon = item.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        setMobileSidebarOpen(false);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-[8px] px-3 py-2 text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'bg-white/12 text-white'
                          : 'text-slate-300 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <NavIcon className="w-[19px] h-[19px] shrink-0" strokeWidth={1.75} />
                        <span className="min-w-0 text-left">
                          <span className="block truncate">{item.label}</span>
                          {item.sublabel && (
                            <span className="block truncate text-[11px] font-normal text-slate-400">
                              {item.sublabel}
                            </span>
                          )}
                        </span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium tabular-nums shrink-0 ${
                            item.highlightNew
                              ? 'bg-[#087C80] text-white'
                              : active
                                ? 'bg-white/20 text-white'
                                : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {item.highlightNew ? `${item.count} new` : item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {actionItems.length > 0 && (
                <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
                  {actionItems.map(action => {
                    const ActionIcon = action.Icon;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        onClick={() => {
                          setMobileSidebarOpen(false);
                          action.onClick();
                        }}
                        className={`flex min-h-[42px] w-full items-center gap-3 rounded-[8px] px-3 text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                          action.accent
                            ? 'bg-[#087C80]/25 text-[#99F6E4] hover:bg-[#087C80]/40 hover:text-white'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <ActionIcon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                        <span className="truncate">{action.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 mt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSidebarOpen(false);
                    onSignOut();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 text-[13px] font-medium text-slate-300 hover:bg-rose-500/20 hover:text-white transition-colors duration-150 cursor-pointer"
                >
                  <LogOut className="w-[19px] h-[19px] shrink-0" strokeWidth={1.75} />
                  <span>Sign out</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop / Tablet Solid Dark Navy Fixed Rail (#102A43, 68px collapsed -> 224px expanded) */}
      <motion.aside
        aria-label={desktopAriaLabel}
        initial={false}
        animate={{ width: isExpanded ? 224 : 68 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="hidden md:flex fixed left-0 top-16 bottom-0 z-30 flex-col bg-[#102A43] qc-clinical-sidebar px-2.5 py-3 select-none overflow-hidden print:hidden"
      >
        {/* Expand / Collapse Control */}
        <div className="pb-2.5 mb-2.5 border-b border-white/10">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            data-tooltip={!isExpanded ? 'Expand menu' : undefined}
            className="flex h-10 w-full items-center justify-start rounded-[8px] text-slate-300 hover:bg-white/8 hover:text-white transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087C80]"
          >
            <span className="flex h-10 w-[46px] shrink-0 items-center justify-center">
              {isExpanded ? (
                <PanelLeftClose className="w-[19px] h-[19px]" strokeWidth={1.75} />
              ) : (
                <PanelLeftOpen className="w-[19px] h-[19px]" strokeWidth={1.75} />
              )}
            </span>
            <AnimatePresence initial={false}>
              {isExpanded && (
                <motion.span
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.14 }}
                  className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300 whitespace-nowrap pr-2"
                >
                  {title}
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>

        {/* Navigation Links — Uniform 1.75px Stroke & High Contrast */}
        <nav aria-label={navAriaLabel} className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden pr-0.5">
          {items.map(item => {
            const active = activeId === item.id;
            const NavIcon = item.Icon;
            const collapsedTooltip = !isExpanded
              ? typeof item.count === 'number'
                ? item.highlightNew
                  ? `${item.label} (${item.count} new)`
                  : `${item.label} (${item.count})`
                : item.sublabel
                  ? `${item.label} · ${item.sublabel}`
                  : item.label
              : undefined;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={collapsedTooltip || item.label}
                data-tooltip={collapsedTooltip}
                className={`relative flex min-h-[44px] w-full items-center justify-start rounded-[8px] text-[13px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087C80] ${
                  active
                    ? 'bg-white/12 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#38BDF8]"
                    aria-hidden="true"
                  />
                )}

                <span className="relative z-10 flex h-10 w-[46px] shrink-0 items-center justify-center">
                  <NavIcon className="w-[19px] h-[19px]" strokeWidth={1.75} />
                  {!isExpanded && (item.showCollapsedBadge ?? true) && typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums ${
                        item.highlightNew
                          ? 'bg-[#087C80] text-white border border-[#102A43]'
                          : 'bg-white text-[#102A43]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </span>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.14 }}
                      className="relative z-10 flex flex-1 items-center justify-between pr-2.5 whitespace-nowrap min-w-0 py-1.5"
                    >
                      <span className="min-w-0 text-left">
                        <span className="block truncate font-medium">{item.label}</span>
                        {item.sublabel && (
                          <span className="block truncate text-[10.5px] font-normal text-slate-400">
                            {item.sublabel}
                          </span>
                        )}
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded-[6px] text-[11px] font-medium tabular-nums shrink-0 ${
                            item.highlightNew
                              ? 'bg-[#087C80] text-white'
                              : active
                                ? 'bg-white/20 text-white'
                                : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </nav>

        {/* Utility / Secondary Sidebar Actions (e.g. Digital Health Card, QR Slip, Language) */}
        {actionItems.length > 0 && (
          <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
            {actionItems.map(action => {
              const ActionIcon = action.Icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  aria-label={action.label}
                  data-tooltip={!isExpanded ? action.label : undefined}
                  className={`flex h-10 w-full items-center justify-start rounded-[8px] text-[12.5px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087C80] ${
                    action.accent
                      ? 'bg-[#087C80]/25 text-[#99F6E4] hover:bg-[#087C80]/40 hover:text-white'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex h-10 w-[46px] shrink-0 items-center justify-center">
                    <ActionIcon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </span>
                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.span
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.14 }}
                        className="truncate pr-2.5 text-left"
                      >
                        {action.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom Docked Exit / Sign Out */}
        <div className="pt-2.5 mt-2.5 border-t border-white/10">
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            data-tooltip={!isExpanded ? 'Sign out' : undefined}
            className="flex h-11 w-full items-center justify-start rounded-[8px] text-[13px] font-medium text-slate-300 hover:bg-rose-500/20 hover:text-white transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087C80]"
          >
            <span className="flex h-10 w-[46px] shrink-0 items-center justify-center">
              <LogOut className="w-[19px] h-[19px]" strokeWidth={1.75} />
            </span>
            <AnimatePresence initial={false}>
              {isExpanded && (
                <motion.span
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.14 }}
                  className="whitespace-nowrap pr-2.5"
                >
                  Sign out
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </motion.aside>
    </>
  );
};
