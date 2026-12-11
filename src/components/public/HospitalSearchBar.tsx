import React, { useState, useRef, useEffect, useMemo, KeyboardEvent } from 'react';
import { Building2, ChevronDown, MapPin, Search, X, Check } from 'lucide-react';
import { Hospital } from '../../types';
import { REGISTERED_HOSPITALS, searchHospitalsDirectory } from '../../data/mockHospitalData';

/**
 * Scalable Instant Hospital Finder Combobox
 * Adapted & re-themed to QCare tokens from:
 * - D:\LetsCode\UI_COMPONENTS\kokonutui\components\kokonutui\action-search-bar.tsx (MIT)
 * Handles 6 to 1,800+ hospitals smoothly via scored search + capped result window.
 */

export interface QCareHospitalSearchBarProps {
  selectedHospital: Hospital | null;
  onSelectHospital: (hospital: Hospital) => void;
  onClear?: () => void;
  hospitals?: Hospital[];
  cityFilter?: string;
  lang: 'en' | 'hi';
  maxResults?: number;
  placeholder?: string;
  compact?: boolean;
  showDropdown?: boolean;
  showQuickChips?: boolean;
  recentHospital?: Hospital | null;
  onQueryChange?: (q: string) => void;
  controlledQuery?: string;
}

export const QCareHospitalSearchBar: React.FC<QCareHospitalSearchBarProps> = ({
  selectedHospital,
  onSelectHospital,
  onClear,
  hospitals = REGISTERED_HOSPITALS,
  cityFilter = 'all',
  lang,
  maxResults = 6,
  placeholder,
  compact = false,
  showDropdown = true,
  showQuickChips = false,
  recentHospital = null,
  onQueryChange,
  controlledQuery,
}) => {
  const [internalQuery, setInternalQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = controlledQuery !== undefined ? controlledQuery : internalQuery;

  const setQuery = (val: string) => {
    if (controlledQuery === undefined) {
      setInternalQuery(val);
    }
    onQueryChange?.(val);
  };

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const searchResult = useMemo(
    () =>
      searchHospitalsDirectory(query, {
        city: cityFilter,
        limit: maxResults,
        hospitals,
      }),
    [query, cityFilter, maxResults, hospitals]
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, cityFilter]);

  const handleSelect = (hosp: Hospital) => {
    onSelectHospital(hosp);
    setQuery(hosp.code);
    setIsOpen(false);
  };

  const handleClear = () => {
    setQuery('');
    onClear?.();
    setIsOpen(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        searchResult.items.length > 0 ? (prev + 1) % searchResult.items.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        searchResult.items.length > 0
          ? (prev - 1 + searchResult.items.length) % searchResult.items.length
          : 0
      );
    } else if (e.key === 'Enter' && isOpen && searchResult.items[highlightedIdx]) {
      e.preventDefault();
      handleSelect(searchResult.items[highlightedIdx]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const resolvedPlaceholder =
    placeholder ||
    (lang === 'hi'
      ? 'अस्पताल नाम, शहर, विभाग या कोड खोजें (जैसे Max, MAX-01, Cardiology)...'
      : 'Search hospital name, area, speciality, or code (e.g. Max, AIIMS, MAX-01)...');

  const quickPickHospitals = useMemo(() => {
    const out: Hospital[] = [];
    if (recentHospital) out.push(recentHospital);
    for (const h of hospitals) {
      if (out.length >= 2) break;
      if (!out.some((x) => x.id === h.id)) {
        out.push(h);
      }
    }
    return out;
  }, [hospitals, recentHospital]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`qc-underline-wrap relative flex items-center gap-2 rounded-xl border bg-[var(--bg-surface)] px-3 transition-[border-color,box-shadow] duration-150 overflow-hidden ${
          isOpen
            ? 'border-[var(--accent-primary)] shadow-[0_6px_20px_-10px_rgba(8,124,128,0.28)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-tint)]'
        } ${compact ? 'min-h-[42px]' : 'min-h-[48px]'}`}
      >
        <Search className="w-4 h-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label={lang === 'hi' ? 'अस्पताल खोजें' : 'Search hospital'}
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          className="w-full min-h-[42px] bg-transparent text-base md:text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] outline-none"
        />

        {(query || selectedHospital) && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={lang === 'hi' ? 'साफ करें' : 'Clear search'}
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {showDropdown && (
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={lang === 'hi' ? 'अस्पताल सूची खोलें' : 'Browse hospitals list'}
            aria-expanded={isOpen}
            className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors shrink-0"
          >
            <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${isOpen ? 'rotate-180 text-[var(--accent-primary)]' : ''}`} />
          </button>
        )}
        <span className="qc-underline-bar" />
      </div>

      {/* Single-Row Scrollable Quick Pick Chips (Compact so Sign-In CTA stays comfortably above desktop fold) */}
      {showQuickChips && !selectedHospital && quickPickHospitals.length > 0 && (
        <div className="flex items-center gap-1.5 mt-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {quickPickHospitals.map((h) => {
            const isRecent = recentHospital?.id === h.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => handleSelect(h)}
                className="min-h-[28px] px-2.5 py-0.5 rounded-full bg-[var(--bg-canvas)] hover:bg-[var(--bg-canvas-tinted)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/45 text-[11px] font-semibold text-[var(--sidebar-bg)] inline-flex items-center gap-1 cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                {isRecent && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] shrink-0" />
                )}
                <span>{h.shortName}</span>
                <span className="text-[10px] text-[var(--accent-primary)] tabular-nums">{h.code}</span>
              </button>
            );
          })}
          {hospitals.length > quickPickHospitals.length && (
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="min-h-[28px] px-2.5 py-0.5 rounded-full border border-dashed border-[var(--border-tint)] text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--bg-canvas-tinted)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? `सभी (${hospitals.length})` : `All (${hospitals.length})`}
            </button>
          )}
        </div>
      )}

      {/* Dropdown Search Overlay (Strict Capped Slice for Instant 1,800-Hospital Scale) */}
      {showDropdown && isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_18px_40px_-16px_rgba(16,42,67,0.22)] overflow-hidden z-[80]"
        >
          <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
            <span>
              {searchResult.totalMatched === 0
                ? lang === 'hi'
                  ? 'कोई अस्पताल नहीं मिला'
                  : 'No matching hospitals'
                : lang === 'hi'
                  ? `${searchResult.totalMatched} में से ${searchResult.items.length} प्रदर्शित`
                  : `Showing ${searchResult.items.length} of ${searchResult.totalMatched} matches`}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
              {searchResult.totalCatalog} {lang === 'hi' ? 'पंजीकृत' : 'Registered'}
            </span>
          </div>

          {searchResult.items.length > 0 ? (
            <div className="divide-y divide-[var(--border-subtle)]/70 max-h-72 overflow-y-auto">
              {searchResult.items.map((hosp, idx) => {
                const isSelected = selectedHospital?.id === hosp.id;
                const isHighlighted = idx === highlightedIdx;
                const deptCount = hosp.departmentsList?.length || 0;
                const topDepts = (hosp.departmentsList || []).slice(0, 3).join(' · ');

                return (
                  <button
                    key={hosp.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleSelect(hosp)}
                    className={`w-full px-3.5 py-3 text-left flex items-start justify-between gap-3 cursor-pointer transition-colors duration-150 ${
                      isHighlighted || isSelected
                        ? 'bg-[var(--bg-canvas-tinted)]/75'
                        : 'hover:bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5 w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-tint)] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4 text-[var(--accent-primary)]" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[var(--sidebar-bg)] truncate">
                            {hosp.shortName}
                          </span>
                          <span className="text-[11px] font-bold tracking-wider uppercase text-[var(--accent-primary)] tabular-nums">
                            {hosp.code}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                          <span className="truncate">
                            {hosp.locality ? `${hosp.locality}, ${hosp.city}` : hosp.city}
                            {deptCount > 0 ? ` · ${deptCount} Depts` : ''}
                          </span>
                        </div>
                        {topDepts && (
                          <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                            {topDepts}
                          </div>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-4 text-center text-xs text-[var(--text-secondary)]">
              {lang === 'hi'
                ? 'किसी अन्य शहर, विभाग या अस्पताल कोड से खोज कर देखें।'
                : 'Try searching by hospital short name, area, speciality, or code.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
