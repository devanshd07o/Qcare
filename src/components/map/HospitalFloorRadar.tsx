import React, { useMemo, useState, useEffect } from 'react';
import {
  MapPin,
  Clock,
  Users,
  CheckCircle2,
  Navigation,
  AlertCircle,
  Check,
  Compass,
} from 'lucide-react';
import { belongsToHospital, useHospitalStore } from '../../store/useHospitalStore';
import { getHospitalCampusMeta } from '../../data/mockHospitalData';
import {
  calculateDepartmentCurrentWait,
  formatWaitRange,
} from '../../engine/queueRouter';
import { Badge, BadgeVariant } from '../ui/badge';
import { RouteStep } from '../../types';

interface HospitalFloorRadarProps {
  onClose?: () => void;
  language?: 'en' | 'hi';
}

const FLOOR_SORT_ORDER = ['Basement 1', 'Ground Floor', '1st Floor', '2nd Floor', '3rd Floor'];

interface ChamberGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
  side: 'left' | 'right';
  doorY: number;
}

const FOUR_ROOM_SLOTS: readonly ChamberGeometry[] = [
  { x: 24, y: 36, w: 268, h: 204, side: 'left', doorY: 162 },
  { x: 24, y: 240, w: 268, h: 214, side: 'left', doorY: 370 },
  { x: 468, y: 36, w: 268, h: 204, side: 'right', doorY: 162 },
  { x: 468, y: 240, w: 268, h: 214, side: 'right', doorY: 370 },
];

const TWO_ROOM_SLOTS: readonly ChamberGeometry[] = [
  { x: 24, y: 36, w: 268, h: 268, side: 'left', doorY: 196 },
  { x: 468, y: 36, w: 268, h: 268, side: 'right', doorY: 196 },
];

function wrapSvgLines(text: string, maxChars: number): [string, string?] {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if (!line2 && (line1 ? `${line1} ${w}` : w).length <= maxChars) {
      line1 = line1 ? `${line1} ${w}` : w;
    } else {
      line2 = line2 ? `${line2} ${w}` : w;
    }
  }
  if (line2.length > maxChars) {
    line2 = `${line2.slice(0, Math.max(1, maxChars - 1))}…`;
  }
  return line2 ? [line1, line2] : [line1];
}

function getQueuePillStyle(
  waitingCount: number,
  isClosed: boolean,
  hi: boolean
): { label: string; fill: string; stroke: string; text: string; badgeVariant: BadgeVariant } {
  if (isClosed) {
    return {
      label: hi ? 'बंद' : 'Closed',
      fill: 'var(--danger-bg)',
      stroke: 'var(--danger)',
      text: 'var(--danger)',
      badgeVariant: 'error',
    };
  }
  if (waitingCount === 0) {
    return {
      label: hi ? '0 कतार में' : '0 waiting',
      fill: 'var(--status-success-bg)',
      stroke: 'var(--status-success-border)',
      text: 'var(--status-success)',
      badgeVariant: 'success',
    };
  }
  if (waitingCount <= 2) {
    return {
      label: hi ? `${waitingCount} कतार में` : `${waitingCount} waiting`,
      fill: 'var(--accent-subtle)',
      stroke: 'var(--accent-primary)',
      text: 'var(--accent-primary)',
      badgeVariant: 'default',
    };
  }
  return {
    label: hi ? `${waitingCount} कतार में` : `${waitingCount} waiting`,
    fill: 'var(--status-warning-bg)',
    stroke: 'var(--status-warning-border)',
    text: 'var(--status-warning)',
    badgeVariant: 'warning',
  };
}

export const HospitalFloorRadar: React.FC<HospitalFloorRadarProps> = ({
  language: propLanguage,
}) => {
  const {
    currentHospital,
    departments,
    counters,
    queueTokens: allTokens,
    selectedPatient,
    currentRoutingPlan,
    tests,
    language: storeLanguage,
    markTestCompletedByPatient,
  } = useHospitalStore();

  const hi = (propLanguage ?? storeLanguage) === 'hi';

  const hospitalTokens = useMemo(
    () => allTokens.filter(t => belongsToHospital(t, currentHospital)),
    [allTokens, currentHospital]
  );

  const upNextStep = useMemo(() => {
    return currentRoutingPlan.smartRouteSteps.find(
      (s: RouteStep) => !selectedPatient?.completedTests.includes(s.testId)
    );
  }, [currentRoutingPlan.smartRouteSteps, selectedPatient?.completedTests]);

  const availableFloors = useMemo(() => {
    const distinct = Array.from(new Set(departments.map(d => d.location.floor).filter(Boolean)));
    return distinct.sort((a, b) => {
      const ia = FLOOR_SORT_ORDER.indexOf(a);
      const ib = FLOOR_SORT_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [departments]);

  const defaultFloor = upNextStep?.location.floor || availableFloors[0] || 'Ground Floor';
  const [activeFloor, setActiveFloor] = useState<string>(defaultFloor);
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    () => upNextStep?.departmentId || departments[0]?.id || ''
  );

  useEffect(() => {
    if (upNextStep?.location.floor) {
      setActiveFloor(upNextStep.location.floor);
    }
    if (upNextStep?.departmentId) {
      setSelectedDeptId(upNextStep.departmentId);
    }
  }, [upNextStep?.departmentId, upNextStep?.location.floor]);

  const deptStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateDepartmentCurrentWait>>();
    for (const dept of departments) {
      map.set(
        dept.id,
        calculateDepartmentCurrentWait(
          dept.id,
          hospitalTokens,
          counters,
          selectedPatient?.id,
          departments
        )
      );
    }
    return map;
  }, [departments, hospitalTokens, counters, selectedPatient?.id]);

  const floorDepartments = useMemo(
    () => departments.filter(d => d.location.floor === activeFloor),
    [departments, activeFloor]
  );

  // Pair real departments on this floor to architectural chamber polygons sharing corridor walls
  const roomPlacements = useMemo(() => {
    const slots = floorDepartments.length <= 2 ? TWO_ROOM_SLOTS : FOUR_ROOM_SLOTS;
    return floorDepartments.slice(0, slots.length).map((dept, idx) => ({
      dept,
      box: slots[idx],
    }));
  }, [floorDepartments]);

  const selectedDept =
    departments.find(d => d.id === selectedDeptId) ||
    floorDepartments[0] ||
    departments[0];

  const selectedStats = selectedDept ? deptStatsMap.get(selectedDept.id) : undefined;

  const matchingPatientStep = currentRoutingPlan.smartRouteSteps.find(
    (s: RouteStep) => s.departmentId === selectedDept?.id
  );
  const isSelectedStepDone = matchingPatientStep
    ? Boolean(selectedPatient?.completedTests.includes(matchingPatientStep.testId))
    : false;

  const matchingTest = tests.find(
    t => t.id === matchingPatientStep?.testId || t.departmentId === selectedDept?.id
  );

  const patientPendingDepts = useMemo(() => {
    const map = new Map<string, RouteStep>();
    for (const step of currentRoutingPlan.smartRouteSteps) {
      if (!selectedPatient?.completedTests.includes(step.testId) && !map.has(step.departmentId)) {
        map.set(step.departmentId, step);
      }
    }
    return map;
  }, [currentRoutingPlan.smartRouteSteps, selectedPatient?.completedTests]);

  const patientDoneDepts = useMemo(() => {
    const set = new Set<string>();
    for (const step of currentRoutingPlan.smartRouteSteps) {
      if (selectedPatient?.completedTests.includes(step.testId)) {
        set.add(step.departmentId);
      }
    }
    return set;
  }, [currentRoutingPlan.smartRouteSteps, selectedPatient?.completedTests]);

  const handleSelectFloor = (floor: string) => {
    setActiveFloor(floor);
    const nextOnFloor = departments.find(
      d => d.location.floor === floor && d.id === upNextStep?.departmentId
    );
    const firstOnFloor = nextOnFloor || departments.find(d => d.location.floor === floor);
    if (firstOnFloor) setSelectedDeptId(firstOnFloor.id);
  };

  // Compute walking route polyline from Entrance/Lifts along Central Corridor to Next Stop / Selected Room doorway
  const routeTargetPlacement = useMemo(() => {
    if (upNextStep) {
      const nextOnFloor = roomPlacements.find(r => r.dept.id === upNextStep.departmentId);
      if (nextOnFloor) return nextOnFloor;
    }
    return roomPlacements.find(r => r.dept.id === selectedDept?.id) || null;
  }, [roomPlacements, upNextStep, selectedDept?.id]);

  const isGroundFloor = activeFloor === 'Ground Floor';
  const campusMeta = useMemo(() => getHospitalCampusMeta(currentHospital), [currentHospital]);
  const startPointY = isGroundFloor ? 348 : 144;
  const corridorAxisX = 380;
  const cleanBlockTitle = (raw?: string) => (raw || '').replace(/\s*\([^)]*\)/g, '').trim();
  const leftBuildings = Array.from(
    new Set(
      roomPlacements
        .filter(r => r.box.side === 'left')
        .map(r => cleanBlockTitle(r.dept.location.building) || r.dept.location.wing)
        .filter(Boolean)
    )
  );
  const rightBuildings = Array.from(
    new Set(
      roomPlacements
        .filter(r => r.box.side === 'right')
        .map(r => cleanBlockTitle(r.dept.location.building) || r.dept.location.wing)
        .filter(Boolean)
    )
  );
  const leftWingRaw = leftBuildings.join(' & ') || (hi ? 'बायाँ विंग' : 'LEFT CORRIDOR');
  const rightWingRaw = rightBuildings.join(' & ') || (hi ? 'दायाँ विंग' : 'RIGHT CORRIDOR');
  const leftWingHeading = (leftWingRaw.length > 26 ? `${leftWingRaw.slice(0, 25)}…` : leftWingRaw).toUpperCase();
  const rightWingHeading = (rightWingRaw.length > 26 ? `${rightWingRaw.slice(0, 25)}…` : rightWingRaw).toUpperCase();

  const selectedWaitRange = selectedStats
    ? selectedStats.isClosed
      ? hi
        ? 'बंद'
        : 'Closed'
      : formatWaitRange(selectedStats.waitMinutes)
    : 'Immediate (< 3 min)';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. ARCHITECTURAL 2D FLOOR PLAN CONTAINER */}
      <section
        aria-label="2D hospital architectural floor map"
        className="bg-[var(--bg-surface)] rounded-[10px] border border-[var(--border-default)] shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-4"
      >
        {/* Top Floor Title & Floor Selector Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              <h2 className="text-[18px] sm:text-[20px] font-bold text-[var(--text-primary)] tracking-[-0.015em] leading-[1.2] text-balance">
                {hi ? '2D अस्पताल फ्लोर प्लान मैप' : '2D Hospital Floor Plan'}
              </h2>
            </div>
            <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-[1.5] max-w-prose">
              {currentHospital.name} · {currentHospital.address}
            </p>
            <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-[1.45] max-w-prose">
              {campusMeta.campusOverview} {currentHospital.opdTimings ? `(${currentHospital.opdTimings})` : ''}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={hi ? 'फ्लोर चुनें' : 'Select floor'}
            className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1.5 p-1 rounded-[10px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] w-full lg:w-auto"
          >
            {availableFloors.map(floor => {
              const roomCount = departments.filter(d => d.location.floor === floor).length;
              const isSelectedFloor = activeFloor === floor;
              const hasNextStopOnFloor = upNextStep?.location.floor === floor;

              return (
                <button
                  key={floor}
                  type="button"
                  role="tab"
                  aria-selected={isSelectedFloor}
                  onClick={() => handleSelectFloor(floor)}
                  className={`min-h-[44px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-[8px] text-xs font-semibold whitespace-nowrap inline-flex items-center justify-between sm:justify-start gap-1.5 transition-colors duration-150 cursor-pointer ${
                    isSelectedFloor
                      ? 'bg-[var(--sidebar-bg)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{floor}</span>
                    {hasNextStopOnFloor && (
                      <span
                        aria-label={hi ? 'अगला कमरा इस फ्लोर पर है' : 'Next step on this floor'}
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSelectedFloor ? 'bg-[var(--footer-accent)]' : 'bg-[var(--accent-primary)]'
                        }`}
                      />
                    )}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold tabular-nums shrink-0 ${
                      isSelectedFloor
                        ? 'bg-white/15 text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {roomCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Walking Route Shortcut Bar */}
        {upNextStep && (
          <div className="rounded-[8px] bg-[var(--accent-subtle)]/55 border border-[var(--accent-primary)]/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Navigation className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={1.75} />
              <span className="text-[var(--text-primary)] font-medium leading-[1.4]">
                {hi ? 'आपका अगला कमरा:' : 'Walking route to:'}{' '}
                <strong className="font-semibold text-[var(--accent-primary)]">
                  {upNextStep.location.room} · {upNextStep.location.floor}
                </strong>{' '}
                <span className="text-[var(--text-secondary)]">({upNextStep.testName})</span>
              </span>
            </div>
            {upNextStep.location.floor !== activeFloor && (
              <button
                type="button"
                onClick={() => handleSelectFloor(upNextStep.location.floor)}
                className="min-h-[36px] px-3 py-1 rounded-[6px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold transition-colors duration-150 cursor-pointer shrink-0"
              >
                {hi ? 'मेरे कमरे वाले फ्लोर पर जाएं' : 'Go to my room floor'}
              </button>
            )}
          </div>
        )}

        {/* GENUINE 2D ARCHITECTURAL CAD FLOOR PLAN SVG (Daylight Blueprint Paper · Structural Walls · Corridor · Doors · Walking Path) */}
        <div className="sm:hidden flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span>{hi ? 'पूरा 2D नक्शा देखने के लिए दाएं-बाएं स्क्रॉल करें' : 'Swipe sideways to inspect both wings'}</span>
          <span>↔</span>
        </div>
        <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2 sm:p-3 overflow-x-auto">
          <div className="min-w-[540px] sm:min-w-0">
            <svg
              viewBox="0 0 760 480"
              className="w-full h-auto block select-none"
              role="img"
              aria-label={`${currentHospital.shortName} ${activeFloor} 2D architectural floor plan`}
            >
              <defs>
                <pattern id="cadGridFine" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path
                    d="M 20 0 L 0 0 0 20"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="0.6"
                    opacity="0.55"
                  />
                </pattern>
                <pattern id="cadGridMajor" width="80" height="80" patternUnits="userSpaceOnUse">
                  <rect width="80" height="80" fill="url(#cadGridFine)" />
                  <path
                    d="M 80 0 L 0 0 0 80"
                    fill="none"
                    stroke="var(--border-default)"
                    strokeWidth="1"
                    opacity="0.7"
                  />
                </pattern>
                <marker
                  id="routeArrowHead"
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--accent-primary)" />
                </marker>
                {roomPlacements.map(({ dept, box }) => (
                  <clipPath key={`clip-${dept.id}`} id={`clip-${dept.id}`}>
                    <rect x={box.x + 8} y={box.y + 8} width={box.w - 16} height={box.h - 16} />
                  </clipPath>
                ))}
              </defs>

              {/* Paper Sheet Backdrop */}
              <rect x="0" y="0" width="760" height="480" fill="var(--bg-surface)" />
              <rect x="16" y="16" width="728" height="448" fill="url(#cadGridMajor)" />

              {/* Wing / Blueprint Architectural Header Labels */}
              <text
                x="158"
                y="26"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="700"
                textAnchor="middle"
                letterSpacing="1.4"
              >
                {leftWingHeading}
              </text>
              <text
                x="380"
                y="26"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="700"
                textAnchor="middle"
                letterSpacing="1.4"
              >
                {hi ? 'मुख्य गलियारा' : 'MAIN CORRIDOR'}
              </text>
              <text
                x="602"
                y="26"
                fill="var(--text-secondary)"
                fontSize="11"
                fontWeight="700"
                textAnchor="middle"
                letterSpacing="1.4"
              >
                {rightWingHeading}
              </text>

              {/* North Compass Symbol (Top Right Corner) */}
              <g transform="translate(718, 22)" aria-hidden="true">
                <circle cx="0" cy="0" r="10" fill="var(--bg-surface)" stroke="var(--border-input)" strokeWidth="1.2" />
                <path d="M 0 -6 L 3 2 L 0 0 L -3 2 Z" fill="var(--sidebar-bg)" />
                <text x="0" y="9" fill="var(--text-secondary)" fontSize="7" fontWeight="700" textAnchor="middle">
                  N
                </text>
              </g>

              {/* Central Public Hallway / Corridor Slab */}
              <rect
                x="292"
                y="36"
                width="176"
                height="418"
                fill="var(--bg-surface-subtle)"
              />
              {/* Subtle corridor centerline guide */}
              <line
                x1="380"
                y1="145"
                x2="380"
                y2="345"
                stroke="var(--border-input)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              {/* Central Elevator Shaft & Stairwell Architectural Block (Top of Central Corridor) */}
              <g transform="translate(310, 48)">
                {/* Two Elevator Cabins with Architectural Cross-Bracing */}
                <rect
                  x="0"
                  y="0"
                  width="46"
                  height="42"
                  fill="var(--bg-surface)"
                  stroke="var(--sidebar-bg)"
                  strokeWidth="2"
                />
                <line x1="0" y1="0" x2="46" y2="42" stroke="var(--border-input)" strokeWidth="1" />
                <line x1="46" y1="0" x2="0" y2="42" stroke="var(--border-input)" strokeWidth="1" />
                <text x="23" y="25" fill="var(--sidebar-bg)" fontSize="9" fontWeight="700" textAnchor="middle">
                  LIFT 1
                </text>

                <rect
                  x="50"
                  y="0"
                  width="46"
                  height="42"
                  fill="var(--bg-surface)"
                  stroke="var(--sidebar-bg)"
                  strokeWidth="2"
                />
                <line x1="50" y1="0" x2="96" y2="42" stroke="var(--border-input)" strokeWidth="1" />
                <line x1="96" y1="0" x2="50" y2="42" stroke="var(--border-input)" strokeWidth="1" />
                <text x="73" y="25" fill="var(--sidebar-bg)" fontSize="9" fontWeight="700" textAnchor="middle">
                  LIFT 2
                </text>

                {/* Architectural Staircase Treads */}
                <rect
                  x="102"
                  y="0"
                  width="38"
                  height="42"
                  fill="var(--bg-surface)"
                  stroke="var(--sidebar-bg)"
                  strokeWidth="2"
                />
                <line x1="102" y1="8" x2="140" y2="8" stroke="var(--border-input)" strokeWidth="1" />
                <line x1="102" y1="16" x2="140" y2="16" stroke="var(--border-input)" strokeWidth="1" />
                <line x1="102" y1="24" x2="140" y2="24" stroke="var(--border-input)" strokeWidth="1" />
                <line x1="102" y1="32" x2="140" y2="32" stroke="var(--border-input)" strokeWidth="1" />
                <text x="121" y="39" fill="var(--text-secondary)" fontSize="7" fontWeight="700" textAnchor="middle">
                  STAIRS
                </text>

                <text x="70" y="58" fill="var(--text-primary)" fontSize="11" fontWeight="700" textAnchor="middle">
                  {hi ? 'सेंट्रल लिफ्ट व सीढ़ियाँ' : 'Central Lifts & Stairs'}
                </text>
                {!isGroundFloor && (
                  <g transform="translate(28, 66)">
                    <rect width="84" height="18" rx="4" fill="var(--sidebar-bg)" />
                    <text x="42" y="12" fill="#FFFFFF" fontSize="9" fontWeight="700" textAnchor="middle">
                      {hi ? 'यहाँ से बाहर आएं' : 'EXIT LIFT HERE'}
                    </text>
                  </g>
                )}
              </g>

              {/* Ancillary Hallway Bench / Nurse Station Block on Floors with <= 2 rooms */}
              {roomPlacements.length <= 2 && (
                <>
                  {/* Left Bottom Waiting Bench Zone */}
                  <g transform="translate(24, 304)">
                    <rect
                      x="0"
                      y="0"
                      width="268"
                      height="150"
                      fill="var(--bg-surface-subtle)"
                      stroke="var(--sidebar-bg)"
                      strokeWidth="2"
                    />
                    {/* Corridor doorway cutout */}
                    <rect x="264" y="54" width="8" height="36" fill="var(--bg-surface-subtle)" />
                    <path
                      d="M 268 54 A 34 34 0 0 0 234 88"
                      fill="none"
                      stroke="var(--border-input-hover)"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <line x1="268" y1="54" x2="234" y2="54" stroke="var(--sidebar-bg)" strokeWidth="1.5" />
                    {/* Architectural seating lines */}
                    <rect x="34" y="42" width="180" height="16" rx="2" fill="var(--bg-surface)" stroke="var(--border-input)" strokeWidth="1.2" />
                    <rect x="34" y="66" width="180" height="16" rx="2" fill="var(--bg-surface)" stroke="var(--border-input)" strokeWidth="1.2" />
                    <text x="34" y="106" fill="var(--text-primary)" fontSize="13" fontWeight="700">
                      {hi ? 'मरीज प्रतीक्षा क्षेत्र' : 'Patient Waiting Seating'}
                    </text>
                    <text x="34" y="124" fill="var(--text-secondary)" fontSize="11">
                      {hi ? 'डिजिटल टोकन स्क्रीन के सामने' : 'Near audio announcement & display'}
                    </text>
                  </g>

                  {/* Right Bottom Floor Nurse & Desk Zone */}
                  <g transform="translate(468, 304)">
                    <rect
                      x="0"
                      y="0"
                      width="268"
                      height="150"
                      fill="var(--bg-surface-subtle)"
                      stroke="var(--sidebar-bg)"
                      strokeWidth="2"
                    />
                    <rect x="-4" y="54" width="8" height="36" fill="var(--bg-surface-subtle)" />
                    <path
                      d="M 0 54 A 34 34 0 0 1 34 88"
                      fill="none"
                      stroke="var(--border-input-hover)"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <line x1="0" y1="54" x2="34" y2="54" stroke="var(--sidebar-bg)" strokeWidth="1.5" />
                    {/* L-shaped Desk Counter Plan */}
                    <path
                      d="M 44 40 L 188 40 L 188 64 L 68 64 L 68 88 L 44 88 Z"
                      fill="var(--bg-surface)"
                      stroke="var(--sidebar-bg)"
                      strokeWidth="1.5"
                    />
                    <text x="44" y="112" fill="var(--text-primary)" fontSize="13" fontWeight="700">
                      {hi ? `${activeFloor} सहायता डेस्क` : `${activeFloor} Care Desk`}
                    </text>
                    <text x="44" y="130" fill="var(--text-secondary)" fontSize="11">
                      {hi ? 'मदद व दिशा पूछने का काउंटर' : 'Nursing station & token help'}
                    </text>
                  </g>
                </>
              )}

              {/* Bottom Reception / Main Entry Counter in Central Corridor */}
              <g transform="translate(310, 354)">
                <rect
                  x="0"
                  y="0"
                  width="140"
                  height="88"
                  rx="4"
                  fill={isGroundFloor ? 'var(--accent-subtle)' : 'var(--bg-surface)'}
                  stroke={isGroundFloor ? 'var(--accent-primary)' : 'var(--sidebar-bg)'}
                  strokeWidth="2"
                />
                {/* Desk Counter Arc */}
                <path
                  d="M 22 24 L 118 24 L 118 38 L 22 38 Z"
                  fill="var(--bg-surface)"
                  stroke="var(--sidebar-bg)"
                  strokeWidth="1.4"
                />
                <text x="70" y="56" fill="var(--sidebar-bg)" fontSize="11.5" fontWeight="700" textAnchor="middle">
                  {isGroundFloor ? campusMeta.entryGateLabel : hi ? 'फ्लोर रिसेप्शन' : 'Floor Help Desk'}
                </text>
                {isGroundFloor && (
                  <g transform="translate(18, 64)">
                    <rect width="104" height="18" rx="4" fill="var(--accent-primary)" />
                    <text x="52" y="12" fill="#FFFFFF" fontSize="8.5" fontWeight="700" textAnchor="middle">
                      {hi ? 'प्रवेश द्वार · यहाँ से चलें' : 'OPD ENTRY · START'}
                    </text>
                  </g>
                )}
              </g>

              {/* REAL DATA-DRIVEN ROOM CHAMBERS WITH SHARED WALLS & DOOR SWINGS */}
              {roomPlacements.map(({ dept, box }) => {
                const stats = deptStatsMap.get(dept.id);
                const waitingCount = stats?.waitingCount ?? 0;
                const isClosed = stats?.isClosed ?? false;
                const waitShort = isClosed
                  ? hi
                    ? 'बंद'
                    : 'Closed'
                  : waitingCount === 0
                    ? hi
                      ? 'तुरंत'
                      : 'Immediate'
                    : formatWaitRange(stats?.waitMinutes ?? 0).replace('Approx. ', '');

                const pillStyle = getQueuePillStyle(waitingCount, isClosed, hi);
                const isSelected = selectedDept?.id === dept.id;
                const isTargetNext = upNextStep?.departmentId === dept.id;
                const pendingStep = patientPendingDepts.get(dept.id);
                const isDone = !pendingStep && patientDoneDepts.has(dept.id);

                const [titleLine1, titleLine2] = wrapSvgLines(dept.name, 22);
                const doorGapX = box.side === 'left' ? box.x + box.w - 3 : box.x - 3;
                const doorWallX = box.side === 'left' ? box.x + box.w : box.x;

                const chamberFill = isTargetNext
                  ? 'var(--accent-subtle)'
                  : isDone
                    ? 'var(--status-success-bg)'
                    : 'var(--bg-surface)';

                return (
                  <g
                    key={dept.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${dept.location.room} ${dept.name}, ${pillStyle.label}`}
                    onClick={() => setSelectedDeptId(dept.id)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDeptId(dept.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {/* Structural Chamber Floor & Shared Walls */}
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.w}
                      height={box.h}
                      fill={chamberFill}
                      stroke={isSelected ? 'var(--accent-primary)' : 'var(--sidebar-bg)'}
                      strokeWidth={isSelected ? 3.5 : 2}
                    />

                    {/* Selection Accent Border Highlight Inset */}
                    {isSelected && (
                      <rect
                        x={box.x + 3}
                        y={box.y + 3}
                        width={box.w - 6}
                        height={box.h - 6}
                        fill="none"
                        stroke="var(--accent-primary)"
                        strokeWidth="1.5"
                        opacity="0.55"
                      />
                    )}

                    {/* Architectural Door Opening Cutout along Corridor Wall */}
                    <rect
                      x={doorGapX}
                      y={box.doorY - 20}
                      width="6"
                      height="40"
                      fill={chamberFill}
                    />
                    {/* Hinged Door Leaf & Quarter-Circle Architectural Swing Arc */}
                    {box.side === 'left' ? (
                      <>
                        <line
                          x1={doorWallX}
                          y1={box.doorY - 20}
                          x2={doorWallX - 32}
                          y2={box.doorY - 20}
                          stroke="var(--sidebar-bg)"
                          strokeWidth="1.8"
                        />
                        <path
                          d={`M ${doorWallX - 32} ${box.doorY - 20} A 32 32 0 0 0 ${doorWallX} ${box.doorY + 12}`}
                          fill="none"
                          stroke="var(--border-input-hover)"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                        />
                      </>
                    ) : (
                      <>
                        <line
                          x1={doorWallX}
                          y1={box.doorY - 20}
                          x2={doorWallX + 32}
                          y2={box.doorY - 20}
                          stroke="var(--sidebar-bg)"
                          strokeWidth="1.8"
                        />
                        <path
                          d={`M ${doorWallX + 32} ${box.doorY - 20} A 32 32 0 0 1 ${doorWallX} ${box.doorY + 12}`}
                          fill="none"
                          stroke="var(--border-input-hover)"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                        />
                      </>
                    )}

                    {/* Chamber Content Safely Clipped Inside Room Walls */}
                    <g clipPath={`url(#clip-${dept.id})`}>
                      {/* Room Number Tag */}
                      <text
                        x={box.x + 16}
                        y={box.y + 34}
                        fill="var(--sidebar-bg)"
                        fontSize="18"
                        fontWeight="800"
                      >
                        {dept.location.room}
                      </text>

                      {/* Target / Completed Status Badge in Corner */}
                      {isTargetNext ? (
                        <g transform={`translate(${box.x + box.w - 104}, ${box.y + 16})`}>
                          <rect
                            width="88"
                            height="24"
                            rx="4"
                            fill="var(--accent-primary)"
                          />
                          <text
                            x="44"
                            y="16"
                            fill="#FFFFFF"
                            fontSize="10.5"
                            fontWeight="700"
                            textAnchor="middle"
                          >
                            {hi ? 'अगला कदम' : 'NEXT STOP'}
                          </text>
                        </g>
                      ) : isDone ? (
                        <g transform={`translate(${box.x + box.w - 76}, ${box.y + 16})`}>
                          <rect
                            width="60"
                            height="24"
                            rx="4"
                            fill="var(--status-success)"
                          />
                          <text
                            x="30"
                            y="16"
                            fill="#FFFFFF"
                            fontSize="10.5"
                            fontWeight="700"
                            textAnchor="middle"
                          >
                            {hi ? 'पूर्ण' : 'DONE'}
                          </text>
                        </g>
                      ) : null}

                      {/* Room Department Name (2 wrapped lines max) */}
                      <text
                        x={box.x + 16}
                        y={box.y + 68}
                        fill="var(--text-primary)"
                        fontSize="15.5"
                        fontWeight="700"
                      >
                        {titleLine1}
                      </text>
                      {titleLine2 && (
                        <text
                          x={box.x + 16}
                          y={box.y + 88}
                          fill="var(--text-primary)"
                          fontSize="15.5"
                          fontWeight="700"
                        >
                          {titleLine2}
                        </text>
                      )}

                      {/* Wing & Block Label (Safely bounded to fit clean inside chamber wall & doorway) */}
                      <text
                        x={box.x + 16}
                        y={box.y + (titleLine2 ? 110 : 92)}
                        fill="var(--text-secondary)"
                        fontSize="11"
                        fontWeight="500"
                      >
                        {(() => {
                          const rawSub = dept.location.wing || dept.location.building || '';
                          return rawSub.length > 32 ? `${rawSub.slice(0, 31)}…` : rawSub;
                        })()}
                      </text>

                      {/* Patient's Test Indicator if Prescribed Here */}
                      {pendingStep && (
                        <text
                          x={box.x + 16}
                          y={box.y + (titleLine2 ? 132 : 114)}
                          fill="var(--accent-primary)"
                          fontSize="12"
                          fontWeight="700"
                        >
                          {hi ? `जांच: ${pendingStep.testName}` : `Your test: ${pendingStep.testName}`}
                        </text>
                      )}

                      {/* Bottom Architectural Live Queue Strip */}
                      <g transform={`translate(${box.x + 16}, ${box.y + box.h - 46})`}>
                        <rect
                          width={box.w - 32}
                          height="32"
                          rx="6"
                          fill={pillStyle.fill}
                          stroke={pillStyle.stroke}
                          strokeWidth="1.2"
                        />
                        <text
                          x="12"
                          y="20"
                          fill={pillStyle.text}
                          fontSize="13"
                          fontWeight="700"
                        >
                          {pillStyle.label}
                        </text>
                        <text
                          x={box.w - 44}
                          y="20"
                          fill="var(--sidebar-bg)"
                          fontSize="12.5"
                          fontWeight="700"
                          textAnchor="end"
                        >
                          {waitShort}
                        </text>
                      </g>
                    </g>
                  </g>
                );
              })}

              {/* Outer Thick Building Perimeter Structural Wall Outline (Drawn on top of partition seams) */}
              <rect
                x="24"
                y="36"
                width="712"
                height="418"
                fill="none"
                stroke="var(--sidebar-bg)"
                strokeWidth="3.5"
                pointerEvents="none"
              />
              {/* Bottom Ground Entrance Gap */}
              {isGroundFloor && (
                <g pointerEvents="none">
                  <rect x="348" y="450" width="64" height="8" fill="var(--bg-surface-subtle)" />
                  <text
                    x="380"
                    y="472"
                    fill="var(--sidebar-bg)"
                    fontSize="10"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {hi ? '▲ मुख्य प्रवेश द्वार' : '▲ MAIN ENTRANCE'}
                  </text>
                </g>
              )}

              {/* Live Dashed Walking Wayfinding Path from Hub through Exact Corridor Doorway */}
              {routeTargetPlacement && (() => {
                const { box } = routeTargetPlacement;
                const enterX = box.side === 'left' ? box.x + box.w - 14 : box.x + 14;
                const d = `M ${corridorAxisX} ${startPointY} L ${corridorAxisX} ${box.doorY} L ${enterX} ${box.doorY}`;
                return (
                  <g pointerEvents="none">
                    <path
                      d={d}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="4"
                      strokeDasharray="7 5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      markerEnd="url(#routeArrowHead)"
                    />
                    <circle
                      cx={corridorAxisX}
                      cy={startPointY}
                      r="6"
                      fill="var(--accent-primary)"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                  </g>
                );
              })()}
            </svg>
          </div>
        </div>

        {/* Crisp Minimal Architectural Key */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--accent-subtle)] border-2 border-[var(--accent-primary)] inline-block" />
            <span>{hi ? 'आपका अगला कदम / रास्ता' : 'Next stop & walking route'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--bg-surface)] border-2 border-[var(--sidebar-bg)] inline-block" />
            <span>{hi ? 'दीवार व प्रवेश द्वार' : 'Room walls & corridor doorway'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[var(--status-success-bg)] border border-[var(--status-success-border)] inline-block" />
            <span>{hi ? 'पूर्ण जांच' : 'Completed'}</span>
          </span>
        </div>
      </section>

      {/* 2. SELECTED ROOM DETAILS & WALKING DIRECTIONS */}
      {selectedDept && (
        <section
          aria-label="Selected room directions and queue details"
          className="bg-[var(--bg-surface)] rounded-[10px] border border-[var(--border-default)] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[8px] bg-[var(--accent-subtle)] border border-[var(--accent-primary)]/20 text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[var(--accent-primary)] uppercase tracking-[0.04em] tabular-nums">
                    {selectedDept.location.room}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    · {selectedDept.location.building ? `${selectedDept.location.building} · ` : ''}{selectedDept.location.floor} · {selectedDept.location.wing}
                  </span>
                  {selectedStats && (
                    <Badge variant={getQueuePillStyle(selectedStats.waitingCount, selectedStats.isClosed, hi).badgeVariant}>
                      {getQueuePillStyle(selectedStats.waitingCount, selectedStats.isClosed, hi).label}
                    </Badge>
                  )}
                </div>
                <h3 className="text-base font-bold text-[var(--text-primary)] leading-[1.3] mt-0.5 break-words">
                  {selectedDept.name}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  {hi ? 'कतार में' : 'In line'}
                </div>
                <div className="text-sm font-bold text-[var(--text-primary)] inline-flex items-center gap-1 mt-0.5">
                  <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{selectedStats?.waitingCount ?? 0}</span>
                </div>
              </div>

              <div className="h-7 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  {hi ? 'इंतजार' : 'Est. wait'}
                </div>
                <div className="text-sm font-bold text-[var(--accent-primary)] inline-flex items-center gap-1 mt-0.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{selectedWaitRange}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-[8px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{hi ? 'वहाँ कैसे पहुँचें' : 'Walking Directions'}</span>
              </div>
              <p className="text-[var(--text-secondary)] leading-[1.55] max-w-prose">
                {selectedDept.location.directions ||
                  (selectedDept.location.floor === 'Ground Floor'
                    ? `From Main Reception, walk through the Ground Floor corridor toward ${selectedDept.location.wing} to ${selectedDept.location.room}.`
                    : `Take Central Lifts to ${selectedDept.location.floor}, then follow corridor signage toward ${selectedDept.location.wing} to ${selectedDept.location.room}.`)}
              </p>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-[var(--status-warning)]" />
                <span>{hi ? 'जांच से पहले ध्यान रखें' : 'Before You Enter'}</span>
              </div>
              <p className="text-[var(--text-secondary)] leading-[1.55] max-w-prose">
                {matchingTest?.preparationNotes ||
                  (hi
                    ? 'अनाउंसमेंट पर अपना टोकन नंबर सुनने तक कमरे के बाहर प्रतीक्षा करें।'
                    : 'Wait near the room entrance until your token number is called. Keep your Health Card or OPD slip ready.')}
              </p>
            </div>
          </div>

          {matchingPatientStep && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <div className="text-[var(--text-secondary)]">
                {isSelectedStepDone ? (
                  <span className="text-[var(--status-success)] font-semibold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {hi
                        ? 'इस जांच का कार्य पूरा हो चुका है।'
                        : 'This investigation is already marked completed.'}
                    </span>
                  </span>
                ) : (
                  <span>
                    {hi
                      ? 'क्या आप यह जांच पहले ही पूरी कर चुके हैं?'
                      : 'Already completed this test outside or finished here?'}
                  </span>
                )}
              </div>

              {!isSelectedStepDone && selectedPatient && (
                <button
                  type="button"
                  onClick={() => {
                    markTestCompletedByPatient(
                      selectedPatient.id,
                      matchingPatientStep.testId,
                      'Patient marked done from Hospital Map'
                    );
                  }}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-[8px] bg-[var(--status-success)] hover:opacity-95 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-opacity duration-150 shrink-0 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  <span>{hi ? 'पूर्ण के रूप में दर्ज करें' : 'I Have This Report · Mark Done'}</span>
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
