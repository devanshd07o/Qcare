import React, { useState, useRef, useEffect } from 'react';
import {
  useHospitalStore,
  hydrateHospitalWorkspaceAction,
  upsertPublicPatientPassAction,
  registerPublicPatientAction,
} from '../../store/useHospitalStore';
import { ContactHospitalModal } from '../public/ContactHospitalModal';
import { PublicInfoRoute } from '../public/PublicInfoPages';
import {
  QCareBlurFade,
  QCareCapsuleSlideButton,
  QCareDotPattern,
  QCareMagicCard,
  QCareProgressiveImage,
  QCareShineBorder,
  QCareShinyText,
  QCareSlidingTabs,
  QCareTextEffect,
  QCareTransitionPanel,
} from '../public/AnimatedControls';
import { QCareHospitalSearchBar } from '../public/HospitalSearchBar';
import { authenticateStationBackend, fetchHospitalSnapshotFromBackend } from '../../api/syncBridge';
import { workspaceApi } from '../../api/client';
import { askQBiePublicAI, getPublicClinicalFallback } from '../../engine/groqService';
import { REGISTERED_HOSPITALS, findHospitalByQuery } from '../../data/mockHospitalData';
import { Hospital } from '../../types';
import { useGlobalShortcuts, isEditableEventTarget, focusFirstVisibleSearchInput } from '../../utils/keyboardShortcuts';
import {
  ArrowLeft,
  Globe,
  Lock,
  Eye,
  EyeOff,
  ChevronDown,
  Check,
  Sparkles,
  HelpCircle,
  FileText,
  X,
  Send,
  Move,
  Building2,
  UserPlus,
  MapPin,
  Clock
} from 'lucide-react';

// ==========================================
// QCare Official Tagline
// ==========================================
export const QCARE_TAGLINE = {
  en: "Hospital Visit, Queue & Diagnostic Flow Portal",
  hi: "अस्पताल ओपीडी, कतार और जाँच रिपोर्ट पोर्टल"
};

// ==========================================
// 4-Box PIN Input
// ==========================================
interface PinInputProps {
  pin: string[];
  onChange: (pin: string[]) => void;
  showPin: boolean;
  onToggleShow: () => void;
  disabled?: boolean;
  lang: 'en' | 'hi';
  autoFocusFirst?: boolean;
}

const PinInput: React.FC<PinInputProps> = ({
  pin,
  onChange,
  showPin,
  onToggleShow,
  disabled = false,
  lang,
  autoFocusFirst = true
}) => {
  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null)
  ];

  useEffect(() => {
    if (autoFocusFirst) {
      inputRefs[0].current?.focus();
    }
  }, [autoFocusFirst]);

  const handleInputChange = (index: number, val: string) => {
    const cleaned = val.replace(/\D/g, '');
    const char = cleaned.slice(-1);
    const nextPin = [...pin];
    nextPin[index] = char;
    onChange(nextPin);

    if (char && index < 3) {
      inputRefs[index + 1].current?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (pin[index] === '' && index > 0) {
        inputRefs[index - 1].current?.focus();
        const nextPin = [...pin];
        nextPin[index - 1] = '';
        onChange(nextPin);
      } else {
        const nextPin = [...pin];
        nextPin[index] = '';
        onChange(nextPin);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) return;
    const nextPin = ['', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      nextPin[i] = pasted[i];
    }
    onChange(nextPin);
    const focusIdx = Math.min(pasted.length, 3);
    inputRefs[focusIdx].current?.focus();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
          {lang === 'hi' ? '4-अंकों का पिन' : '4-digit PIN'}
        </label>
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={showPin ? (lang === 'hi' ? 'पिन छुपाएं' : 'Hide PIN') : (lang === 'hi' ? 'पिन दिखाएं' : 'Show PIN')}
          className="min-h-[32px] px-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600 transition-colors"
        >
          {showPin ? <EyeOff className="w-3.5 h-3.5 text-slate-500" /> : <Eye className="w-3.5 h-3.5 text-slate-500" />}
          <span>{showPin ? (lang === 'hi' ? 'छुपाएं' : 'Hide') : (lang === 'hi' ? 'दिखाएं' : 'Show')}</span>
        </button>
      </div>
      <div className="flex items-center gap-3">
        {pin.map((digit, idx) => (
          <input
            key={idx}
            ref={inputRefs[idx]}
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            value={digit}
            disabled={disabled}
            onChange={e => handleInputChange(idx, e.target.value)}
            onKeyDown={e => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            placeholder=""
            className="w-11 h-11 sm:w-12 sm:h-12 text-center text-base sm:text-lg font-bold rounded-xl border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-slate-900 bg-white shadow-xs outline-none disabled:bg-slate-100 disabled:cursor-not-allowed transition-[border-color,box-shadow,background-color] duration-150"
          />
        ))}
      </div>
    </div>
  );
};

// ==========================================
// Custom One-Line Bay Select
// ==========================================
interface BayOption {
  id: string;
  name: string;
  room: string;
  displayName: string;
}

interface BaySelectProps {
  bays: BayOption[];
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  lang: 'en' | 'hi';
}

const BaySelect: React.FC<BaySelectProps> = ({ bays, value, onChange, disabled = false, lang }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedBay = bays.find(b => b.id === value);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider block mb-1.5">
        {lang === 'hi' ? 'जाँच कक्ष' : 'Test Room'}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full h-11 px-3.5 bg-white rounded-xl border text-left flex items-center justify-between text-sm transition-[border-color,box-shadow] duration-150 cursor-pointer focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 shadow-xs ${
          isOpen ? 'border-teal-600 ring-2 ring-teal-500/20' : 'border-slate-300 hover:border-slate-400'
        } ${disabled ? 'bg-slate-100 cursor-not-allowed' : ''}`}
      >
        <span className={`truncate ${selectedBay ? 'text-slate-900 font-medium' : 'text-slate-500'}`}>
          {selectedBay ? selectedBay.displayName : (lang === 'hi' ? 'जाँच कक्ष चुनें' : 'Select test room')}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto py-1 divide-y divide-slate-100 animate-fadeIn"
        >
          {bays.map(bay => (
            <button
              key={bay.id}
              type="button"
              role="option"
              aria-selected={bay.id === value}
              onClick={() => {
                onChange(bay.id);
                setIsOpen(false);
              }}
              className={`w-full px-3.5 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between transition-colors cursor-pointer ${
                bay.id === value
                  ? 'bg-teal-50 text-teal-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800">{bay.displayName.split('·')[0].trim()}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500">{bay.room}</span>
              </div>
              {bay.id === value && <Check className="w-4 h-4 text-teal-700 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ==========================================
// MAIN AUTH SCREEN COMPONENT
// ==========================================
export interface AuthScreenProps {
  customImage?: string;
  initialTab?: 'staff' | 'lab' | 'pharmacy' | 'patient';
  initialPatientMode?: 'lookup' | 'register';
  initialHospitalCode?: string;
  onBackToHome?: () => void;
  onNavigateInfo?: (page: PublicInfoRoute) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  customImage,
  initialTab = 'staff',
  initialPatientMode = 'lookup',
  initialHospitalCode,
  onBackToHome,
  onNavigateInfo,
}) => {
  const {
    departments,
    activeLanguage: lang,
    setLanguage,
    loginDoctor,
    loginLabTech,
    loginPharmacist,
    loginPatientLookup,
    selectAndLoginPatient
  } = useHospitalStore();

  // Active Tab
  const [activeTab, setActiveTab] = useState<'staff' | 'lab' | 'pharmacy' | 'patient'>(initialTab);
  const [patientSubMode, setPatientSubMode] = useState<'lookup' | 'register'>(initialPatientMode);

  // Minimal Doctor & OPD Sign In State (Hospital + ID or Mobile + 4-digit PIN)
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [staffPin, setStaffPin] = useState(['', '', '', '']);
  const [staffShowPin, setStaffShowPin] = useState(false);
  const [staffRemember, setStaffRemember] = useState(false);

  // Lab Form State (Hospital + Diagnostic Room + 4-digit PIN)
  const [labBayId, setLabBayId] = useState('');
  const [labPin, setLabPin] = useState(['', '', '', '']);
  const [labShowPin, setLabShowPin] = useState(false);

  // Pharmacy Form State (Hospital + Counter/Staff ID + 4-digit PIN)
  const [pharmName, setPharmName] = useState('');
  const [pharmPin, setPharmPin] = useState(['', '', '', '']);
  const [pharmShowPin, setPharmShowPin] = useState(false);

  // Patient Unified Lookup State (Single smart field: Pass Token / UHID or Registered Mobile)
  const [patientLookupQuery, setPatientLookupQuery] = useState('');
  const [patientMatches, setPatientMatches] = useState<Array<{ id: string; name: string; uhid: string; opdTokenNumber: string; hospitalCode?: string; qrSessionId?: string }>>([]);

  // New Patient Self-Registration State
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAge, setRegAge] = useState('');
  const [regGender, setRegGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [regComplaint, setRegComplaint] = useState('');

  // UI State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);

  // Translation Menu State
  const [showLangMenu, setShowLangMenu] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  // Hospital Multi-Tenant Selection State (Scalable multi-path search + recent memory)
  const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
  const [hospitalCodeInput, setHospitalCodeInput] = useState('');
  const [recentHospital, setRecentHospital] = useState<Hospital | null>(null);

  const persistRecentHospital = (hosp: Hospital) => {
    setRecentHospital(hosp);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('qcare_last_hospital', hosp.code);
      }
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  };

  // URL query parameter & initial prop detection (e.g. ?hospital=MAX-01 or LandingPage navigation)
  useEffect(() => {
    setActiveTab(initialTab);
    setPatientSubMode(initialPatientMode);
    if (initialHospitalCode) {
      const matched = findHospitalByQuery(initialHospitalCode);
      if (matched) {
        setSelectedHospital(matched);
        setHospitalCodeInput(matched.code);
        setRecentHospital(matched);
      }
    }
  }, [initialTab, initialPatientMode, initialHospitalCode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('hospital') || params.get('code');
    const tabParam = params.get('tab');
    const modeParam = params.get('mode');

    if (tabParam === 'staff' || tabParam === 'lab' || tabParam === 'pharmacy' || tabParam === 'patient') {
      setActiveTab(tabParam);
    }
    if (modeParam === 'register' || modeParam === 'lookup') {
      setPatientSubMode(modeParam);
    }
    if (codeParam) {
      const found = findHospitalByQuery(codeParam);
      if (found) {
        setSelectedHospital(found);
        setHospitalCodeInput(found.code);
        setRecentHospital(found);
      }
    }

    try {
      const lastCode = localStorage.getItem('qcare_last_hospital');
      if (lastCode) {
        const recent = findHospitalByQuery(lastCode);
        if (recent) setRecentHospital(recent);
      }
      const savedStaffRaw = localStorage.getItem('qcare_staff_profile');
      if (savedStaffRaw) {
        const saved = JSON.parse(savedStaffRaw) as {
          hospitalCode?: string;
          identifier?: string;
          mobile?: string;
          doctorName?: string;
        };
        if (!codeParam && !initialHospitalCode && saved.hospitalCode) {
          const savedHosp = findHospitalByQuery(saved.hospitalCode);
          if (savedHosp) {
            setSelectedHospital(savedHosp);
            setHospitalCodeInput(savedHosp.code);
          }
        }
        const rememberedId = saved.identifier || saved.mobile || saved.doctorName;
        if (rememberedId) setStaffIdentifier(rememberedId);
        setStaffRemember(true);
      }
    } catch {
      // Ignore malformed stored preferences
    }
  }, [initialHospitalCode]);

  const clearEnteredFormFields = () => {
    setStaffIdentifier('');
    setStaffPin(['', '', '', '']);
    setLabBayId('');
    setLabPin(['', '', '', '']);
    setPharmName('');
    setPharmPin(['', '', '', '']);
    setPatientLookupQuery('');
    setPatientMatches([]);
    setRegName('');
    setRegEmail('');
    setRegPhone('');
    setRegAge('');
    setRegGender('Male');
    setRegComplaint('');
    setError('');
  };

  const handleHospitalCodeChange = (val: string) => {
    setHospitalCodeInput(val);
    setError('');
    if (!val.trim()) {
      if (selectedHospital) clearEnteredFormFields();
      setSelectedHospital(null);
      return;
    }
    const matched = findHospitalByQuery(val);
    if (matched) {
      if (selectedHospital && selectedHospital.id !== matched.id) {
        clearEnteredFormFields();
      }
      setSelectedHospital(matched);
      persistRecentHospital(matched);
    }
  };

  const handleSelectHospital = (hosp: Hospital) => {
    if (selectedHospital && selectedHospital.id !== hosp.id) {
      clearEnteredFormFields();
    }
    setSelectedHospital(hosp);
    setHospitalCodeInput(hosp.code);
    persistRecentHospital(hosp);
    setError('');
  };

  const handleClearHospital = () => {
    clearEnteredFormFields();
    setSelectedHospital(null);
    setHospitalCodeInput('');
  };

  // Qbie Assistant & Notification Prompt State (start collapsed so bottom card/footer stay unobstructed)
  const [showQbieChat, setShowQbieChat] = useState(false);
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false);
  const [qbieFrameIndex, setQbieFrameIndex] = useState(1);
  const [qbieImgFailed, setQbieImgFailed] = useState(false);
  const loadedQbieFramesRef = useRef<Set<number>>(new Set());
  const [qbieChatMessages, setQbieChatMessages] = useState<Array<{ sender: 'qbie' | 'user'; text: string; time: string }>>([
    {
      sender: 'qbie',
      text: lang === 'hi'
        ? 'नमस्ते! मैं Qbie हूँ, QCare अस्पताल गाइड। आप मुझसे ओपीडी समय, खाली पेट जांच (Fasting), लाइव टोकन या जांच काउंटर के बारे में कुछ भी पूछ सकते हैं!'
        : 'Hello! I am Qbie, your QCare hospital and queue guide. Ask me anything about OPD timings, test rules (fasting/water), live QR pass, or how QCare manages patient flow!',
      time: 'Just now'
    }
  ]);
  const [qbieInputValue, setQbieInputValue] = useState('');
  const [qbieIsTyping, setQbieIsTyping] = useState(false);
  const qbieMessagesEndRef = useRef<HTMLDivElement>(null);
  const qbieInputRef = useRef<HTMLInputElement>(null);

  useGlobalShortcuts((e) => {
    if ((e.altKey && e.key.toLowerCase() === 'q') || ((e.ctrlKey || e.metaKey) && e.key === '/')) {
      e.preventDefault();
      setShowQbieChat(prev => {
        const next = !prev;
        if (next) setTimeout(() => qbieInputRef.current?.focus(), 80);
        return next;
      });
      return;
    }
    if (e.key === 'Escape') {
      if (showQbieChat) {
        e.preventDefault();
        setShowQbieChat(false);
      } else if (showHelpModal) {
        e.preventDefault();
        setShowHelpModal(false);
      } else if (showHowItWorks) {
        e.preventDefault();
        setShowHowItWorks(false);
      } else if (showContactModal) {
        e.preventDefault();
        setShowContactModal(false);
      }
      return;
    }
    if (e.key === '/' && !isEditableEventTarget(e.target)) {
      e.preventDefault();
      focusFirstVisibleSearchInput();
    }
  });

  // Moveable / Draggable Qbie Mascot State
  // When null, CSS fixed positioning (bottom-3 right-3 sm:bottom-6 sm:right-6) keeps it locked to the bottom right on any device
  const [qbieCustomPosition, setQbieCustomPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingQbie, setIsDraggingQbie] = useState(false);
  const mascotRef = useRef<HTMLDivElement>(null);
  const qbieDragStartRef = useRef<{
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    moved: boolean;
  }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
    moved: false
  });

  // Dynamic mascot dimensions based on viewport
  const getMascotDimensions = () => {
    if (typeof window === 'undefined') return { width: 80, height: 80 };
    const isMobile = window.innerWidth < 640;
    return isMobile ? { width: 44, height: 44 } : { width: 80, height: 80 };
  };

  // Clamping on resize only if custom position was set
  useEffect(() => {
    const handleResize = () => {
      setQbieCustomPosition(prev => {
        if (!prev) return null;
        const isMobile = window.innerWidth < 640;
        const w = isMobile ? 44 : 80;
        const h = isMobile ? 44 : 80;
        const margin = isMobile ? 12 : 24;
        return {
          x: Math.max(margin, Math.min(window.innerWidth - w - margin, prev.x)),
          y: Math.max(56, Math.min(window.innerHeight - h - margin, prev.y))
        };
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Global mousemove and mouseup listeners for desktop drag
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingQbie) return;
      const dx = e.clientX - qbieDragStartRef.current.startX;
      const dy = e.clientY - qbieDragStartRef.current.startY;

      if (Math.hypot(dx, dy) > 5) {
        qbieDragStartRef.current.moved = true;
      }

      const { width, height } = getMascotDimensions();
      const minX = 8;
      const maxX = window.innerWidth - width - 8;
      const minY = 56; // below the top header
      const maxY = window.innerHeight - height - 8;

      setQbieCustomPosition({
        x: Math.max(minX, Math.min(maxX, qbieDragStartRef.current.initialX + dx)),
        y: Math.max(minY, Math.min(maxY, qbieDragStartRef.current.initialY + dy))
      });
    };

    const handleMouseUp = () => {
      if (isDraggingQbie) {
        setIsDraggingQbie(false);
      }
    };

    if (isDraggingQbie) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingQbie]);

  // Touch drag event listeners for mobile devices
  const handleTouchStartQbie = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const rect = mascotRef.current?.getBoundingClientRect();
    const currentX = qbieCustomPosition ? qbieCustomPosition.x : (rect ? rect.left : window.innerWidth - 56);
    const currentY = qbieCustomPosition ? qbieCustomPosition.y : (rect ? rect.top : window.innerHeight - 56);

    qbieDragStartRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      initialX: currentX,
      initialY: currentY,
      moved: false
    };
    setIsDraggingQbie(true);
  };

  const handleTouchMoveQbie = (e: React.TouchEvent) => {
    if (!isDraggingQbie || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - qbieDragStartRef.current.startX;
    const dy = touch.clientY - qbieDragStartRef.current.startY;

    if (Math.hypot(dx, dy) > 5) {
      qbieDragStartRef.current.moved = true;
    }

    const { width, height } = getMascotDimensions();
    const minX = 8;
    const maxX = window.innerWidth - width - 8;
    const minY = 56;
    const maxY = window.innerHeight - height - 8;

    setQbieCustomPosition({
      x: Math.max(minX, Math.min(maxX, qbieDragStartRef.current.initialX + dx)),
      y: Math.max(minY, Math.min(maxY, qbieDragStartRef.current.initialY + dy))
    });
  };

  const handleTouchEndQbie = () => {
    if (isDraggingQbie) {
      setIsDraggingQbie(false);
      if (!qbieDragStartRef.current.moved) {
        setShowQbieChat(true);
      }
    }
  };

  const handleMouseDownQbie = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const rect = mascotRef.current?.getBoundingClientRect();
    const currentX = qbieCustomPosition ? qbieCustomPosition.x : (rect ? rect.left : window.innerWidth - 88);
    const currentY = qbieCustomPosition ? qbieCustomPosition.y : (rect ? rect.top : window.innerHeight - 88);

    qbieDragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: currentX,
      initialY: currentY,
      moved: false
    };
    setIsDraggingQbie(true);
  };

  const handleClickQbie = () => {
    if (!qbieDragStartRef.current.moved) {
      setShowQbieChat(true);
    }
  };

  // Load primary QBie icon first; defer extra mascot frames cleanly after initial paint so landing stays snappy
  useEffect(() => {
    let active = true;
    const primary = new Image();
    primary.onload = () => {
      if (!active) return;
      loadedQbieFramesRef.current.add(1);
      setQbieImgFailed(false);
    };
    primary.onerror = () => {
      if (!active) return;
      setQbieImgFailed(true);
    };
    primary.src = '/robot_frames/robot_1.png';

    const timer = window.setTimeout(() => {
      if (!active) return;
      for (let i = 2; i <= 6; i++) {
        const img = new Image();
        img.onload = () => {
          if (active) loadedQbieFramesRef.current.add(i);
        };
        img.src = `/robot_frames/robot_${i}.png`;
      }
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  // Outside click for language dropdown
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Gentle animation loop restricted to confirmed preloaded frames
  useEffect(() => {
    const interval = setInterval(() => {
      const ready = Array.from(loadedQbieFramesRef.current).sort((a, b) => a - b);
      if (ready.length <= 1) {
        setQbieFrameIndex(1);
        return;
      }
      setQbieFrameIndex(prev => {
        const idx = ready.indexOf(prev);
        return idx === -1 ? ready[0] : ready[(idx + 1) % ready.length];
      });
    }, 1200);
    return () => clearInterval(interval);
  }, []);

  // Auto-scroll Qbie chat to latest message
  useEffect(() => {
    if (showQbieChat) {
      qbieMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [qbieChatMessages, qbieIsTyping, showQbieChat]);

  // Handle Qbie message submit (uses Groq multi-key pool with automatic rotation & local clinical fallback)
  const handleSendQbieMessage = async (customText?: string) => {
    const textToSend = (customText || qbieInputValue).trim();
    if (!textToSend || qbieIsTyping) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setQbieChatMessages(prev => [...prev, { sender: 'user', text: textToSend, time: timeStr }]);
    if (!customText) {
      setQbieInputValue('');
    }
    setQbieIsTyping(true);

    try {
      const response = await askQBiePublicAI(textToSend, lang);
      setQbieChatMessages(prev => [
        ...prev,
        {
          sender: 'qbie',
          text: response,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch {
      // Deterministic local clinical fallback if network exception occurs
      const fallback = getPublicClinicalFallback(textToSend, lang);
      setQbieChatMessages(prev => [
        ...prev,
        {
          sender: 'qbie',
          text: fallback,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setQbieIsTyping(false);
    }
  };

  // Language switch
  const handleLanguageChange = (newLang: 'en' | 'hi') => {
    setLanguage(newLang);
    setShowLangMenu(false);
  };

  // Demo auto-fill (minimal realistic sample values — fills ONLY one identifier per Track click)
  const handleDemoFill = () => {
    setError('');
    const demoHosp = selectedHospital || REGISTERED_HOSPITALS[0]; // MAX-01
    if (!selectedHospital) {
      setSelectedHospital(demoHosp);
      setHospitalCodeInput(demoHosp.code);
    }
    if (activeTab === 'staff') {
      setStaffIdentifier(prev => (prev.trim() === '9821473620' ? 'DR-204' : '9821473620'));
      setStaffPin(['1', '2', '3', '4']);
    } else if (activeTab === 'lab') {
      setLabBayId(departments[0]?.id || 'dept-pathology');
      setLabPin(['1', '2', '3', '4']);
    } else if (activeTab === 'pharmacy') {
      setPharmName('PHARM-01');
      setPharmPin(['1', '2', '3', '4']);
    } else if (activeTab === 'patient') {
      if (patientSubMode === 'register') {
        setRegName('Karan Verma');
        setRegEmail('karan.verma@example.com');
        setRegPhone('9847192503');
        setRegAge('34');
        setRegGender('Male');
        setRegComplaint('General OPD consultation & fever evaluation');
      } else {
        setPatientLookupQuery(prev => (prev.trim().toUpperCase() === 'QC-9411' ? '9821473620' : 'QC-9411'));
        setPatientMatches([]);
      }
    }
  };

  // Staff Submit (Minimal Hospital + Doctor ID or Mobile + PIN)
  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedHospital) {
      setError(
        lang === 'hi'
          ? 'कृपया आगे बढ़ने के लिए अपना अस्पताल चुनें या कोड (उदा. MAX-01) दर्ज करें।'
          : 'Please select your hospital or enter a valid hospital code (e.g. MAX-01).'
      );
      return;
    }

    const rawIdentifier = staffIdentifier.trim();
    if (!rawIdentifier) {
      setError(
        lang === 'hi'
          ? 'कृपया डॉक्टर आईडी या पंजीकृत मोबाइल नंबर दर्ज करें।'
          : 'Please enter your Doctor ID or registered mobile number.'
      );
      return;
    }
    const joinedPin = staffPin.join('');
    if (joinedPin.length < 4) {
      setError(lang === 'hi' ? 'कृपया 4-अंकों का पिन दर्ज करें।' : 'Please enter 4-digit PIN.');
      return;
    }

    const digitsOnly = rawIdentifier.replace(/\D/g, '');
    const looksLikeMobile = digitsOnly.length >= 10 && digitsOnly.length <= 12 && !/[a-zA-Z]/.test(rawIdentifier);
    const resolvedDocName = looksLikeMobile
      ? (selectedHospital.doctorName || `Duty Doctor · ${digitsOnly.slice(-4)}`)
      : rawIdentifier;
    const resolvedMobile = looksLikeMobile ? digitsOnly : '';
    const resolvedDoctorRoom = selectedHospital.doctorRoom || 'OPD Room 101';

    setLoading(true);
    try {
      const authRes = await authenticateStationBackend(selectedHospital.code, 'doctor', joinedPin);
      if (!authRes.ok && !authRes.unreachable) {
        setError(authRes.error);
        return;
      }
      const res = loginDoctor(
        resolvedDocName,
        selectedHospital.name,
        resolvedDoctorRoom,
        resolvedMobile,
        undefined,
        joinedPin,
        selectedHospital.id,
        { preserveBackendSession: authRes.ok }
      );
      if (!res.success) {
        setError(res.error || 'Authentication failed.');
        return;
      }
      persistRecentHospital(selectedHospital);
      try {
        if (typeof localStorage !== 'undefined') {
          if (staffRemember) {
            localStorage.setItem(
              'qcare_staff_profile',
              JSON.stringify({
                hospitalCode: selectedHospital.code,
                identifier: rawIdentifier,
              })
            );
          } else {
            localStorage.removeItem('qcare_staff_profile');
          }
        }
      } catch {
        // Ignore storage errors
      }
      if (authRes.ok) {
        const snap = await fetchHospitalSnapshotFromBackend(selectedHospital.code);
        if (snap) hydrateHospitalWorkspaceAction(snap);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to hospital workspace.');
    } finally {
      setLoading(false);
    }
  };

  // Lab Submit (Minimal Hospital + Diagnostic Room + PIN)
  const handleLabSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedHospital) {
      setError(
        lang === 'hi'
          ? 'कृपया आगे बढ़ने के लिए अपना अस्पताल चुनें या कोड (उदा. MAX-01) दर्ज करें।'
          : 'Please select your hospital or enter a valid hospital code (e.g. MAX-01).'
      );
      return;
    }

    const joinedPin = labPin.join('');
    if (joinedPin.length < 4) {
      setError(lang === 'hi' ? 'कृपया 4-अंकों का पिन दर्ज करें।' : 'Please enter any 4-digit PIN.');
      return;
    }

    const targetBay = labBayId || departments[0]?.id || 'dept-pathology';
    const targetStaff = 'TECH-01';

    setLoading(true);
    try {
      const authRes = await authenticateStationBackend(selectedHospital.code, 'lab_tech', joinedPin);
      if (!authRes.ok && !authRes.unreachable) {
        setError(authRes.error);
        return;
      }
      const res = loginLabTech(targetStaff, targetBay, joinedPin, selectedHospital.id, {
        preserveBackendSession: authRes.ok,
      });
      if (!res.success) {
        setError(res.error || 'Authentication failed.');
        return;
      }
      persistRecentHospital(selectedHospital);
      if (authRes.ok) {
        const snap = await fetchHospitalSnapshotFromBackend(selectedHospital.code);
        if (snap) hydrateHospitalWorkspaceAction(snap);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to laboratory station.');
    } finally {
      setLoading(false);
    }
  };

  // Pharmacy Submit (Minimal Hospital + Counter/ID + PIN)
  const handlePharmacySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedHospital) {
      setError(
        lang === 'hi'
          ? 'कृपया आगे बढ़ने के लिए अपना अस्पताल चुनें या कोड (उदा. MAX-01) दर्ज करें।'
          : 'Please select your hospital or enter a valid hospital code (e.g. MAX-01).'
      );
      return;
    }

    const joinedPin = pharmPin.join('');
    if (joinedPin.length < 4) {
      setError(lang === 'hi' ? 'कृपया 4-अंकों का पिन दर्ज करें।' : 'Please enter 4-digit PIN.');
      return;
    }

    const targetPharmacist = pharmName.trim() || 'PHARM-01';
    const targetDispensary = `${selectedHospital.shortName} Pharmacy`;
    setLoading(true);
    try {
      const authRes = await authenticateStationBackend(selectedHospital.code, 'pharmacist', joinedPin);
      if (!authRes.ok && !authRes.unreachable) {
        setError(authRes.error);
        return;
      }
      const res = loginPharmacist(targetPharmacist, targetDispensary, joinedPin, selectedHospital.id, {
        preserveBackendSession: authRes.ok,
      });
      if (!res.success) {
        setError(res.error || 'Authentication failed.');
        return;
      }
      persistRecentHospital(selectedHospital);
      if (authRes.ok) {
        const snap = await fetchHospitalSnapshotFromBackend(selectedHospital.code);
        if (snap) hydrateHospitalWorkspaceAction(snap);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to pharmacy dispensary.');
    } finally {
      setLoading(false);
    }
  };

  // Patient Submit (Single unified input: Receipt Token / Pass ID or Registered Mobile)
  const handlePatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPatientMatches([]);
    const query = patientLookupQuery.trim();
    if (!query) {
      setError(
        lang === 'hi'
          ? 'कृपया पर्ची टोकन नंबर, UHID या मोबाइल नंबर दर्ज करें।'
          : 'Please enter a valid Pass ID, UHID, Name, or Mobile number.'
      );
      return;
    }

    setLoading(true);
    try {
      const remote = await workspaceApi.publicPassLookup(query, undefined);
      if (remote.matches && remote.matches.length > 1) {
        setPatientMatches(remote.matches);
        return;
      }
      if (remote.patient) {
        upsertPublicPatientPassAction({
          hospitalCode: remote.hospital?.code,
          fetchedAt: remote.fetchedAt,
          patient: remote.patient,
          tokens: remote.tokens || [],
          hospitalActiveTokens: remote.hospitalActiveTokens || [],
          reports: remote.reports || [],
          prescriptions: remote.prescriptions || [],
          dispenses: remote.dispenses || [],
          archivedVisits: remote.archivedVisits || [],
        });
        return;
      }
    } catch {
      // Fall back to local store lookup (name search or offline store)
    } finally {
      setLoading(false);
    }

    const res = loginPatientLookup(query);
    if (!res.success) {
      setError(res.error || 'Patient record not found. Verify your Token, UHID, Name, or Mobile number.');
    } else if (res.patients && res.patients.length > 1) {
      setPatientMatches(
        res.patients.map(p => ({
          id: p.id,
          name: p.name,
          uhid: p.uhid,
          opdTokenNumber: p.opdTokenNumber,
          hospitalCode: p.hospitalCode,
          qrSessionId: p.qrSessionId,
        }))
      );
    }
  };

  const handleSelectMatchedPass = async (match: { id: string; name: string; uhid: string; opdTokenNumber: string; hospitalCode?: string; qrSessionId?: string }) => {
    setError('');
    setLoading(true);
    try {
      const remote = await workspaceApi.publicPassLookup(match.qrSessionId || match.uhid || match.opdTokenNumber, match.hospitalCode);
      if (remote.patient) {
        upsertPublicPatientPassAction({
          hospitalCode: remote.hospital?.code,
          fetchedAt: remote.fetchedAt,
          patient: remote.patient,
          tokens: remote.tokens || [],
          hospitalActiveTokens: remote.hospitalActiveTokens || [],
          reports: remote.reports || [],
          prescriptions: remote.prescriptions || [],
          dispenses: remote.dispenses || [],
          archivedVisits: remote.archivedVisits || [],
        });
        return;
      }
    } catch {
      // Offline store switch fallback
    } finally {
      setLoading(false);
    }
    selectAndLoginPatient(match.id);
  };

  // New Patient Self-Registration Submit
  const handlePatientRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedHospital) {
      setError(
        lang === 'hi'
          ? 'कृपया ऊपर अपना अस्पताल चुनें (उदा. MAX-01 या APOLLO-02)।'
          : 'Select a hospital above before registering (e.g. MAX-01 or APOLLO-02).'
      );
      return;
    }

    const cleanName = regName.trim();
    const cleanEmail = regEmail.trim().toLowerCase();
    const digits = regPhone.replace(/\D/g, '');
    const numericAge = Number(regAge);

    if (cleanName.length < 2) {
      setError(lang === 'hi' ? 'कृपया मरीज का पूरा नाम दर्ज करें।' : 'Enter patient full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(lang === 'hi' ? 'कृपया मान्य ईमेल पता दर्ज करें।' : 'Enter a valid email address.');
      return;
    }
    if (digits.length !== 10) {
      setError(lang === 'hi' ? 'कृपया 10 अंकों का मोबाइल नंबर दर्ज करें।' : 'Enter a valid 10-digit mobile number.');
      return;
    }
    if (!regAge.trim() || !Number.isInteger(numericAge) || numericAge < 0 || numericAge > 125) {
      setError(lang === 'hi' ? 'कृपया सही उम्र (0–125) दर्ज करें।' : 'Enter a valid age between 0 and 125.');
      return;
    }

    setLoading(true);
    try {
      const remote = await workspaceApi.publicRegisterPatient({
        hospitalCode: selectedHospital.code,
        name: cleanName,
        email: cleanEmail,
        contact: digits,
        age: numericAge,
        gender: regGender,
        chiefComplaint: regComplaint.trim() || 'OPD Consultation',
      });
      if (remote.patient) {
        upsertPublicPatientPassAction({
          hospitalCode: remote.hospital?.code || selectedHospital.code,
          fetchedAt: remote.fetchedAt,
          patient: remote.patient,
          tokens: remote.tokens || [],
          hospitalActiveTokens: remote.hospitalActiveTokens || [],
          reports: remote.reports || [],
          prescriptions: remote.prescriptions || [],
          dispenses: remote.dispenses || [],
          archivedVisits: remote.archivedVisits || [],
        });
        return;
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : '';
      // If backend is unreachable or non-JSON static host fallback applies, register cleanly in client store
      if (!/Failed to fetch|NetworkError|non-JSON|404/i.test(errMsg)) {
        setError(errMsg || 'Unable to complete patient registration right now.');
        setLoading(false);
        return;
      }
    } finally {
      setLoading(false);
    }

    try {
      registerPublicPatientAction({
        hospitalCode: selectedHospital.code,
        name: cleanName,
        email: cleanEmail,
        contact: digits,
        age: numericAge,
        gender: regGender,
        chiefComplaint: regComplaint.trim() || 'OPD Consultation',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register patient locally.');
    }
  };

  // Diagnostic Bay Options
  const bayOptions: BayOption[] = departments.map(d => ({
    id: d.id,
    name: d.name,
    room: d.location.room,
    displayName: `${d.name.split('(')[0].trim()} · ${d.location.room}`
  }));

  const isPatientTrack = activeTab === 'patient';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas-tinted)] text-[var(--text-primary)] font-sans selection:bg-[var(--accent-primary)] selection:text-white relative overflow-x-clip">

      {/* ==========================================
          1. STICKY FADED-BLUR HEADER (Shared with LandingPage)
      ========================================== */}
      <header className="qc-sticky-header sticky top-0 z-[70]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[58px] flex items-center justify-between gap-2">
          {/* Top Left: Back to Home + QCare Brand Mark */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                aria-label={lang === 'hi' ? 'होम पर वापस जाएं' : 'Back to Home'}
                className="qc-header-pill !px-2 sm:!px-3.5 !py-1.5 !min-h-[36px] !text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'hi' ? 'होम' : 'Home'}</span>
              </button>
            )}
            <img
              src="/logo-glossy.png"
              alt="QCare"
              className="h-8 sm:h-10 w-auto object-contain select-none shrink-0"
            />
          </div>

          {/* Top Right: Clean Track Switcher, Hospital Onboarding & Language */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab(isPatientTrack ? 'staff' : 'patient');
                setError('');
                setPatientMatches([]);
              }}
              className="qc-header-pill !px-2.5 sm:!px-4 !py-1.5 sm:!py-2 !min-h-[38px] sm:!min-h-[40px] !text-[11px] sm:!text-xs !border-[var(--border-tint)] !bg-[var(--bg-canvas-tinted)]/70 !text-[var(--accent-primary)]"
            >
              {isPatientTrack
                ? (lang === 'hi' ? 'स्टाफ लॉगिन' : 'Staff Login')
                : (lang === 'hi' ? 'मरीज़ पोर्टल' : 'Patient Portal')}
            </button>

            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              aria-label={lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
              className="hidden md:inline-flex qc-header-pill !px-3.5 !py-2 !min-h-[40px] !text-xs items-center gap-1.5"
            >
              <Building2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{lang === 'hi' ? 'अस्पताल जोड़ें' : 'Add Hospital'}</span>
            </button>

            {/* Translation Dropdown Trigger */}
            <div className="relative" ref={langMenuRef}>
              <button
                type="button"
                onClick={() => setShowLangMenu(prev => !prev)}
                aria-label="Change language"
                className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 flex items-center gap-1 sm:gap-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/25"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span className="sm:hidden">{lang === 'hi' ? 'हिं' : 'EN'}</span>
                <span className="hidden sm:inline">{lang === 'hi' ? 'हिंदी' : 'EN'}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${showLangMenu ? 'rotate-180' : ''}`} />
              </button>

              {showLangMenu && (
                <div className="absolute right-0 mt-1.5 w-44 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-50 animate-fadeIn">
                  <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {lang === 'hi' ? 'भाषा चुनें' : 'Select Language'}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('en')}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                      lang === 'en' ? 'text-teal-800 font-bold bg-teal-50/60' : 'text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>English</span>
                      <span className="text-[10px] text-slate-400">(Default)</span>
                    </span>
                    {lang === 'en' && <Check className="w-3.5 h-3.5 text-teal-700" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('hi')}
                    className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                      lang === 'hi' ? 'text-teal-800 font-bold bg-teal-50/60' : 'text-slate-700'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>हिंदी</span>
                      <span className="text-[10px] text-slate-400">(Hindi)</span>
                    </span>
                    {lang === 'hi' && <Check className="w-3.5 h-3.5 text-teal-700" />}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(true)}
              aria-label={lang === 'hi' ? 'सहायता' : 'Help'}
              className="hidden sm:inline-flex min-h-[40px] min-w-[40px] px-2 items-center justify-center text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-primary)] cursor-pointer transition-colors duration-150 rounded-full hover:bg-[var(--bg-canvas)]"
            >
              <HelpCircle className="w-4 h-4 text-[var(--accent-primary)]" />
              <span className="hidden lg:inline ml-1.5">{lang === 'hi' ? 'सहायता' : 'Help'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==========================================
          2. TOP-ALIGNED TWO-COLUMN STAGE (Zero Vertical Push So Login Button Is Visible Immediately)
      ========================================== */}
      <main className="flex-1 relative px-4 sm:px-6 lg:px-8 pt-2 sm:pt-3 pb-4">
        {/* Decorative Rounded White Canopy Backing (Tinted Clinical Surface Below) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-36 sm:h-40 bg-[var(--bg-surface)] rounded-b-[2rem] sm:rounded-b-[2.5rem] border-b border-[var(--border-tint)] shadow-[0_14px_34px_-26px_rgba(16,42,67,0.12)] overflow-hidden"
        >
          <QCareDotPattern
            width={22}
            height={22}
            cr={1.05}
            className="opacity-60 [mask-image:radial-gradient(ellipse_at_70%_35%,white_15%,transparent_76%)]"
          />
        </div>

        <div className="relative z-20 w-full max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-7 items-start">

          {/* ==========================================
              LEFT PANEL: COMPACT HEADLINE + HOSPITAL SELECTION ABOVE FULL VISIBLE PHOTO
          ========================================== */}
          <div className="lg:col-span-6 order-2 lg:order-1 space-y-2.5">
            {/* Compact Desktop Canopy Title (Hidden above mobile form so mobile lands directly on inputs) */}
            <div className="hidden lg:block max-w-xl pb-0">
              <QCareShinyText className="text-[10.5px] font-bold tracking-[0.18em] uppercase">
                {isPatientTrack
                  ? (lang === 'hi' ? 'मरीज़ स्वयं-सेवा पोर्टल' : 'Patient OPD & Reports')
                  : (lang === 'hi' ? 'अस्पताल क्लिनिकल डेस्क' : 'Hospital Clinical Staff')}
              </QCareShinyText>

              <QCareTextEffect
                key={`${activeTab}-${patientSubMode}-${lang}`}
                as="h1"
                className="text-[1.55rem] sm:text-[1.72rem] font-extrabold text-[var(--sidebar-bg)] tracking-tight leading-[1.12] mt-0.5 text-balance"
              >
                {isPatientTrack
                  ? (patientSubMode === 'register'
                      ? (lang === 'hi' ? 'नया ओपीडी पंजीकरण और पास बनाएं' : 'Register for your OPD visit & pass.')
                      : (lang === 'hi' ? 'अपना लाइव टोकन और रिपोर्ट देखें' : 'Track your OPD token & test reports.'))
                  : activeTab === 'lab'
                    ? (lang === 'hi' ? 'लैब जाँच काउंटर साइन इन' : 'Lab test counter & report entry.')
                    : activeTab === 'pharmacy'
                      ? (lang === 'hi' ? 'फार्मेसी काउंटर साइन इन' : 'Hospital pharmacy & medicine issue.')
                      : (lang === 'hi' ? 'डॉक्टर ओपीडी एवं रिसेप्शन लॉगिन' : 'Doctor OPD & consultation sign in.')}
              </QCareTextEffect>

              <p className="text-[13px] text-[var(--text-secondary)] leading-[1.4] max-w-prose mt-1">
                {isPatientTrack
                  ? (lang === 'hi'
                      ? 'अस्पताल चुनें, ओपीडी पास बनाएं या अपना मौजूदा टोकन खोलें।'
                      : 'Choose your hospital to register or track your live OPD token and lab reports.')
                  : (lang === 'hi'
                      ? 'अपना अस्पताल और क्लिनिकल डेस्क चुनकर तुरंत लॉगिन करें।'
                      : 'Select your hospital and enter your workstation details to get started.')}
              </p>
            </div>

            {/* Interactive Hospital Selector ABOVE Photo Frame so dropdowns open cleanly without footer overlap or scrolling */}
            <QCareBlurFade delay={0.05}>
              <QCareMagicCard
                allowOverflow
                className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-tint)] p-3 sm:p-3.5 space-y-2 shadow-[0_10px_28px_-20px_rgba(16,42,67,0.12)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                      {lang === 'hi' ? 'अस्पताल चयन' : 'Hospital Selection'}
                    </div>
                    <h3 className="text-sm font-bold text-[var(--sidebar-bg)] leading-snug truncate">
                      {selectedHospital
                        ? selectedHospital.name
                        : (lang === 'hi' ? 'नाम, शहर या कोड से अस्पताल चुनें' : 'Find or pick your hospital below')}
                    </h3>
                  </div>
                  {selectedHospital && (
                    <button
                      type="button"
                      onClick={handleClearHospital}
                      className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--accent-primary)] px-2 py-1 rounded-lg hover:bg-[var(--bg-canvas)] transition-colors cursor-pointer shrink-0"
                    >
                      {lang === 'hi' ? 'बदलें' : 'Switch'}
                    </button>
                  )}
                </div>

                <QCareHospitalSearchBar
                  compact
                  showQuickChips
                  recentHospital={recentHospital}
                  selectedHospital={selectedHospital}
                  controlledQuery={hospitalCodeInput}
                  onQueryChange={handleHospitalCodeChange}
                  onSelectHospital={handleSelectHospital}
                  onClear={handleClearHospital}
                  lang={lang}
                />

                {selectedHospital && (
                  <div className="pt-1.5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-x-2.5 gap-y-1 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span className="text-[var(--text-secondary)] truncate">{selectedHospital.address}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span className="text-[var(--text-primary)] font-medium tabular-nums truncate">
                        {selectedHospital.opdTimings || 'Mon – Sat · 08:30 AM – 04:30 PM'}
                      </span>
                    </div>
                    {(selectedHospital.departmentsList?.length || 0) > 0 && (
                      <div className="sm:col-span-2 text-[10.5px] text-[var(--text-secondary)] truncate">
                        <span className="font-semibold text-[var(--sidebar-bg)]">
                          {selectedHospital.departmentsList?.length} {lang === 'hi' ? 'विभाग:' : 'Departments:'}
                        </span>{' '}
                        {selectedHospital.departmentsList?.slice(0, 3).join(' · ')}
                        {(selectedHospital.departmentsList?.length || 0) > 3
                          ? ` +${(selectedHospital.departmentsList?.length || 0) - 3}`
                          : ''}
                      </div>
                    )}
                  </div>
                )}
              </QCareMagicCard>
            </QCareBlurFade>

            {/* Progressive Hospital Photography Frame below Selector — compacted height so full photo + caption remain visible above fold */}
            {customImage ? (
              <div className="w-full aspect-[16/7.6] rounded-2xl border border-[var(--border-tint)] bg-[var(--bg-surface)] shadow-sm overflow-hidden">
                <QCareProgressiveImage
                  src={customImage}
                  alt="Hospital Operations"
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-tint)] bg-[var(--bg-surface)] shadow-[0_12px_30px_-20px_rgba(16,42,67,0.16)] overflow-hidden">
                <QCareTransitionPanel
                  activeIndex={
                    isPatientTrack
                      ? (patientSubMode === 'register' ? 0 : 1)
                      : activeTab === 'lab'
                        ? 2
                        : activeTab === 'pharmacy'
                          ? 3
                          : 0
                  }
                >
                  {[
                    {
                      src: '/carousel/carousel_1.jpg',
                      title: isPatientTrack
                        ? (lang === 'hi' ? 'OPD पंजीकरण एवं मरीज़ पास' : 'OPD Registration & Patient Pass')
                        : (lang === 'hi' ? 'डॉक्टर परामर्श एवं OPD कतार' : 'Outpatient Doctor Consultation'),
                    },
                    {
                      src: '/carousel/carousel_2.jpg',
                      title: lang === 'hi' ? 'लाइव जाँच कतार व कमरा मार्गदर्शन' : 'Diagnostic Queue & Test Rooms',
                    },
                    {
                      src: '/carousel/carousel_3.jpg',
                      title: lang === 'hi' ? 'लैब सैंपल एवं रिपोर्ट प्रविष्टि' : 'Diagnostic Lab Counter & Reports',
                    },
                    {
                      src: '/carousel/carousel_4.jpg',
                      title: lang === 'hi' ? 'अस्पताल फार्मेसी दवा वितरण' : 'Hospital Pharmacy Dispensing',
                    },
                  ].map((slide) => (
                    <div key={slide.src} className="relative aspect-[16/7.4] bg-slate-900">
                      <QCareProgressiveImage
                        src={slide.src}
                        alt={slide.title}
                        className="w-full h-full object-cover select-none"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent" />
                      <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between gap-2 text-white">
                        <span className="text-xs font-semibold tracking-tight truncate">{slide.title}</span>
                        {selectedHospital && (
                          <span className="text-[11px] font-bold tracking-wider uppercase text-teal-300 tabular-nums shrink-0">
                            {selectedHospital.code}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </QCareTransitionPanel>
              </div>
            )}
          </div>

          {/* ==========================================
              RIGHT PANEL: TOP-ALIGNED SYSTEMATIZED AUTH CARD (Immediate CTA Above Fold)
          ========================================== */}
          <div className="w-full lg:col-span-6 order-1 lg:order-2">
            {/* Compact Mobile Title above card */}
            <div className="lg:hidden mb-3">
              <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-[var(--accent-primary)]">
                {isPatientTrack
                  ? (lang === 'hi' ? 'मरीज़ पोर्टल' : 'Patient OPD & Reports')
                  : (lang === 'hi' ? 'स्टाफ वर्कस्टेशन' : 'Hospital Clinical Staff')}
              </div>
              <p className="text-xl font-extrabold text-[var(--sidebar-bg)] tracking-tight leading-tight mt-0.5">
                {isPatientTrack
                  ? (patientSubMode === 'register'
                      ? (lang === 'hi' ? 'नया ओपीडी पंजीकरण' : 'Register for your OPD visit.')
                      : (lang === 'hi' ? 'अपना लाइव पास देखें' : 'Track your OPD token & reports.'))
                  : activeTab === 'lab'
                    ? (lang === 'hi' ? 'लैब काउंटर लॉगिन' : 'Lab test counter sign in.')
                    : activeTab === 'pharmacy'
                      ? (lang === 'hi' ? 'फार्मेसी काउंटर लॉगिन' : 'Pharmacy workstation sign in.')
                      : (lang === 'hi' ? 'डॉक्टर ओपीडी लॉगिन' : 'Doctor OPD sign in.')}
              </p>
            </div>

            <div className="relative w-full max-w-[490px] mx-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl shadow-[0_18px_40px_-20px_rgba(16,42,67,0.16)] p-3.5 sm:p-4 flex flex-col">
                <QCareShineBorder borderWidth={1.5} className="rounded-3xl" />

                {/* Track-Scoped Smooth Spring Tabs (Never mix Patient & Staff in the same tab strip) */}
                {isPatientTrack ? (
                  <QCareSlidingTabs<'lookup' | 'register'>
                    ariaLabel={lang === 'hi' ? 'मरीज़ पोर्टल विकल्प' : 'Patient Portal Mode'}
                    value={patientSubMode}
                    onChange={(nextMode) => {
                      setPatientSubMode(nextMode);
                      setError('');
                    }}
                    className="mb-2.5"
                    items={[
                      { id: 'lookup', label: lang === 'hi' ? 'मेरा पास देखें' : 'Track My Pass' },
                      { id: 'register', label: lang === 'hi' ? 'नया पंजीकरण' : 'New Patient' },
                    ]}
                  />
                ) : (
                  <QCareSlidingTabs<'staff' | 'lab' | 'pharmacy'>
                    ariaLabel={lang === 'hi' ? 'अस्पताल स्टाफ कार्यक्षेत्र' : 'Staff Workstation'}
                    value={activeTab === 'lab' || activeTab === 'pharmacy' ? activeTab : 'staff'}
                    onChange={(nextRole) => {
                      setActiveTab(nextRole);
                      setError('');
                    }}
                    className="mb-2.5"
                    items={[
                      { id: 'staff', label: lang === 'hi' ? 'डॉक्टर ओपीडी' : 'Doctor OPD' },
                      { id: 'lab', label: lang === 'hi' ? 'लैब काउंटर' : 'Lab Counter' },
                      { id: 'pharmacy', label: lang === 'hi' ? 'फार्मेसी' : 'Pharmacy' },
                    ]}
                  />
                )}

                {/* Compact Card Heading */}
                <div className="mb-2 space-y-0.5">
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--sidebar-bg)] tracking-tight text-balance leading-tight">
                    {activeTab === 'staff' && (lang === 'hi' ? 'डॉक्टर ओपीडी लॉगिन' : 'Doctor OPD Sign In')}
                    {activeTab === 'lab' && (lang === 'hi' ? 'लैब काउंटर खोलें' : 'Open Lab Counter')}
                    {activeTab === 'pharmacy' && (lang === 'hi' ? 'फार्मेसी खोलें' : 'Open Pharmacy')}
                    {activeTab === 'patient' && (patientSubMode === 'register'
                      ? (lang === 'hi' ? 'नया मरीज़ पंजीकरण' : 'New Patient Registration')
                      : (lang === 'hi' ? 'अपना मरीज़ पास खोलें' : 'Track My Pass'))}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-prose">
                    {activeTab === 'staff' && (lang === 'hi' ? 'अस्पताल, डॉक्टर आईडी/मोबाइल और 4-अंकों का पिन डालें।' : 'Select hospital, enter your Doctor ID or mobile, and 4-digit PIN.')}
                    {activeTab === 'lab' && (lang === 'hi' ? 'अस्पताल, जाँच कक्ष और 4-अंकों का पिन चुनें।' : 'Select hospital, diagnostic room, and 4-digit PIN.')}
                    {activeTab === 'pharmacy' && (lang === 'hi' ? 'अस्पताल, काउंटर/स्टाफ आईडी और पिन डालें।' : 'Select hospital, enter counter ID, and 4-digit PIN.')}
                    {activeTab === 'patient' && (patientSubMode === 'register'
                      ? (lang === 'hi' ? 'अस्पताल चुनकर अपनी बेसिक जानकारी भरें।' : 'Choose your hospital and fill in your visit details.')
                      : (lang === 'hi' ? 'अपना टोकन नंबर, UHID या मोबाइल दर्ज करें।' : 'Enter your token number, UHID, or registered mobile.'))}
                  </p>
                </div>

              {/* Inline Error */}
              {error && (
                <div className="mb-2.5 p-2.5 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {/* ==========================================
                  SCALABLE HOSPITAL SEARCH SELECTOR (Handles 6 to 1,800+ Hospitals)
              ========================================== */}
              {(activeTab !== 'patient' || patientSubMode === 'register') && (
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>{lang === 'hi' ? 'अस्पताल / केंद्र' : 'Hospital / Center'}</span>
                    </label>
                    {selectedHospital ? (
                      <span className="text-[11px] font-bold text-[var(--accent-primary)] tabular-nums">
                        {selectedHospital.shortName} · {selectedHospital.code}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {lang === 'hi' ? 'नाम या कोड खोजें' : 'Search name, city, or code'}
                      </span>
                    )}
                  </div>

                  <QCareHospitalSearchBar
                    compact
                    showQuickChips
                    recentHospital={recentHospital}
                    selectedHospital={selectedHospital}
                    controlledQuery={hospitalCodeInput}
                    onQueryChange={handleHospitalCodeChange}
                    onSelectHospital={handleSelectHospital}
                    onClear={handleClearHospital}
                    lang={lang}
                  />
                </div>
              )}

              {/* Form Content: Minimal Doctor Sign In (Hospital + ID/Mobile + PIN) */}
              {activeTab === 'staff' && (
                <form onSubmit={handleStaffSubmit} className="space-y-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'डॉक्टर आईडी या मोबाइल नंबर *' : 'Doctor ID or Mobile Number *'}
                    </label>
                    <div className="qc-underline-wrap relative rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs">
                      <input
                        type="text"
                        value={staffIdentifier}
                        onChange={e => setStaffIdentifier(e.target.value)}
                        placeholder={lang === 'hi' ? 'उदा. DR-204 या 9821473620' : 'e.g. DR-204 or 9821473620'}
                        className="w-full h-10 px-3 text-base md:text-sm tabular-nums text-slate-900 bg-transparent outline-none font-medium"
                      />
                      <span className="qc-underline-bar" />
                    </div>
                  </div>

                  <PinInput
                    pin={staffPin}
                    onChange={setStaffPin}
                    showPin={staffShowPin}
                    onToggleShow={() => setStaffShowPin(prev => !prev)}
                    disabled={loading}
                    lang={lang}
                    autoFocusFirst={false}
                  />

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={staffRemember}
                        onChange={e => setStaffRemember(e.target.checked)}
                        className="w-4 h-4 rounded text-teal-700 border-slate-300 focus:ring-teal-600 cursor-pointer"
                      />
                      <span className="text-xs text-slate-600 font-medium">
                        {lang === 'hi' ? 'याद रखें' : 'Remember me'}
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={handleDemoFill}
                      className="min-h-[36px] text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{lang === 'hi' ? 'डेमो भरें' : 'Demo fill'}</span>
                    </button>
                  </div>

                  <QCareCapsuleSlideButton type="submit" disabled={loading} className="w-full mt-1">
                    {loading ? (lang === 'hi' ? 'साइन इन हो रहा है...' : 'Signing in...') : (lang === 'hi' ? 'साइन इन करें' : 'Sign In')}
                  </QCareCapsuleSlideButton>
                </form>
              )}

              {/* Form Content: Minimal Lab (Hospital + Diagnostic Room + PIN) */}
              {activeTab === 'lab' && (
                <form onSubmit={handleLabSubmit} className="space-y-3">
                  <BaySelect
                    bays={bayOptions}
                    value={labBayId}
                    onChange={setLabBayId}
                    disabled={loading}
                    lang={lang}
                  />

                  <PinInput
                    pin={labPin}
                    onChange={setLabPin}
                    showPin={labShowPin}
                    onToggleShow={() => setLabShowPin(prev => !prev)}
                    disabled={loading}
                    lang={lang}
                    autoFocusFirst={false}
                  />

                  <div className="flex items-center justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={handleDemoFill}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{lang === 'hi' ? 'डेमो भरें' : 'Demo fill'}</span>
                    </button>
                  </div>

                  <QCareCapsuleSlideButton type="submit" disabled={loading} className="w-full mt-1">
                    {loading ? (lang === 'hi' ? 'खुल रहा है...' : 'Opening...') : (lang === 'hi' ? 'लैब काउंटर खोलें' : 'Open Lab Counter')}
                  </QCareCapsuleSlideButton>
                </form>
              )}

              {/* Form Content: Minimal Pharmacy (Hospital + Counter/Staff ID + PIN) */}
              {activeTab === 'pharmacy' && (
                <form onSubmit={handlePharmacySubmit} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                      {lang === 'hi' ? 'फार्मेसी काउंटर या स्टाफ आईडी' : 'Counter or Pharmacist ID'}
                    </label>
                    <input
                      type="text"
                      value={pharmName}
                      onChange={e => setPharmName(e.target.value)}
                      placeholder="PHARM-01"
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-base md:text-sm text-slate-900 bg-white outline-none shadow-xs font-medium"
                    />
                  </div>

                  <PinInput
                    pin={pharmPin}
                    onChange={setPharmPin}
                    showPin={pharmShowPin}
                    onToggleShow={() => setPharmShowPin(prev => !prev)}
                    disabled={loading}
                    lang={lang}
                    autoFocusFirst={false}
                  />

                  <div className="flex items-center justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={handleDemoFill}
                      className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{lang === 'hi' ? 'डेमो भरें' : 'Demo fill'}</span>
                    </button>
                  </div>

                  <QCareCapsuleSlideButton type="submit" disabled={loading} className="w-full mt-1">
                    {loading ? (lang === 'hi' ? 'खुल रहा है...' : 'Opening...') : (lang === 'hi' ? 'फार्मेसी खोलें' : 'Open Pharmacy')}
                  </QCareCapsuleSlideButton>
                </form>
              )}

              {/* Form Content: Patient (Single Unified Lookup + Compact New Registration) */}
              {activeTab === 'patient' && (
                <div className="space-y-3">
                  {patientSubMode === 'lookup' ? (
                    <form onSubmit={handlePatientSubmit} className="space-y-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1.5">
                          {lang === 'hi' ? 'टोकन नंबर, UHID या मोबाइल नंबर' : 'Pass ID, UHID or Registered Mobile'}
                        </label>
                        <div className="qc-underline-wrap relative rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs">
                          <input
                            type="text"
                            value={patientLookupQuery}
                            onChange={e => setPatientLookupQuery(e.target.value)}
                            placeholder={lang === 'hi' ? 'जैसे QC-9411 या 9821473620' : 'e.g. QC-9411 or 9821473620'}
                            className="w-full h-11 px-3.5 text-base md:text-sm tabular-nums text-slate-900 bg-transparent outline-none font-medium"
                          />
                          <span className="qc-underline-bar" />
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          {lang === 'hi'
                            ? 'केवल टोकन नंबर या केवल 10 अंकों का मोबाइल दर्ज करें।'
                            : 'Enter just one — either your receipt token or your mobile number.'}
                        </p>
                      </div>

                      {patientMatches.length > 1 && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-600">
                            Select your profile ({patientMatches.length} matches):
                          </p>
                          <div className="space-y-1 max-h-32 overflow-y-auto">
                            {patientMatches.map(m => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectMatchedPass(m)}
                                className="w-full px-2.5 py-2 rounded-lg bg-white hover:bg-teal-50 border border-slate-200 text-left text-xs font-semibold text-slate-800 flex items-center justify-between cursor-pointer"
                              >
                                <span>{m.name}</span>
                                <span className="text-[11px] text-teal-700 tabular-nums">{m.hospitalCode ? `${m.hospitalCode} · ` : ''}{m.uhid} · {m.opdTokenNumber}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPatientSubMode('register');
                            setError('');
                          }}
                          className="text-xs font-semibold text-slate-600 hover:text-teal-800 underline cursor-pointer"
                        >
                          {lang === 'hi' ? 'नए मरीज हैं? पंजीकरण करें' : 'First time visiting? Register'}
                        </button>
                        <button
                          type="button"
                          onClick={handleDemoFill}
                          className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{lang === 'hi' ? 'डेमो भरें' : 'Demo fill'}</span>
                        </button>
                      </div>

                      <QCareCapsuleSlideButton type="submit" disabled={loading} className="w-full mt-1">
                        {loading ? (lang === 'hi' ? 'खोज रहे हैं...' : 'Loading Pass...') : (lang === 'hi' ? 'अपना पास देखें' : 'Track My Pass')}
                      </QCareCapsuleSlideButton>
                    </form>
                  ) : (
                    <form onSubmit={handlePatientRegisterSubmit} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                            {lang === 'hi' ? 'मरीज का पूरा नाम *' : 'Patient Full Name *'}
                          </label>
                          <div className="qc-underline-wrap relative rounded-xl border border-slate-300 bg-white overflow-hidden">
                            <input
                              type="text"
                              required
                              value={regName}
                              onChange={e => setRegName(e.target.value)}
                              placeholder={lang === 'hi' ? 'उदा. करण वर्मा' : 'e.g. Karan Verma'}
                              className="w-full h-10 px-3 text-base md:text-sm text-slate-900 bg-transparent outline-none font-medium"
                            />
                            <span className="qc-underline-bar" />
                          </div>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                            {lang === 'hi' ? 'ईमेल पता *' : 'Email Address *'}
                          </label>
                          <div className="qc-underline-wrap relative rounded-xl border border-slate-300 bg-white overflow-hidden">
                            <input
                              type="email"
                              required
                              value={regEmail}
                              onChange={e => setRegEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="w-full h-10 px-3 text-base md:text-sm text-slate-900 bg-transparent outline-none font-medium"
                            />
                            <span className="qc-underline-bar" />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-6">
                          <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                            {lang === 'hi' ? 'मोबाइल नंबर *' : 'Mobile Number *'}
                          </label>
                          <div className="flex rounded-xl border border-slate-300 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/20 bg-white overflow-hidden">
                            <span className="inline-flex items-center px-2.5 bg-slate-50 text-slate-600 font-semibold text-xs border-r border-slate-300">
                              +91
                            </span>
                            <input
                              type="tel"
                              maxLength={10}
                              required
                              value={regPhone}
                              onChange={e => setRegPhone(e.target.value.replace(/\D/g, ''))}
                              placeholder="9847192503"
                              className="w-full h-10 px-2.5 text-base md:text-sm tabular-nums text-slate-900 bg-white outline-none font-medium"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                            {lang === 'hi' ? 'उम्र *' : 'Age *'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={125}
                            required
                            value={regAge}
                            onChange={e => setRegAge(e.target.value)}
                            placeholder="34"
                            className="w-full h-10 px-2.5 rounded-xl border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-base md:text-sm tabular-nums text-slate-900 bg-white outline-none font-medium"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                            {lang === 'hi' ? 'लिंग *' : 'Gender *'}
                          </label>
                          <select
                            value={regGender}
                            onChange={e => setRegGender(e.target.value as 'Male' | 'Female' | 'Other')}
                            className="w-full h-10 px-2 rounded-xl border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-base md:text-sm text-slate-900 bg-white outline-none font-medium cursor-pointer"
                          >
                            <option value="Male">{lang === 'hi' ? 'पुरुष' : 'Male'}</option>
                            <option value="Female">{lang === 'hi' ? 'महिला' : 'Female'}</option>
                            <option value="Other">{lang === 'hi' ? 'अन्य' : 'Other'}</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider block mb-1">
                          {lang === 'hi' ? 'लक्षण या परामर्श कारण' : 'Complaint / Visit Reason'}
                        </label>
                        <input
                          type="text"
                          value={regComplaint}
                          onChange={e => setRegComplaint(e.target.value)}
                          placeholder={lang === 'hi' ? 'वैकल्पिक — जैसे बुखार, रूटीन जांच' : 'Optional — e.g. Fever, routine follow-up'}
                          className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 text-base md:text-sm text-slate-900 bg-white outline-none"
                        />
                      </div>

                      <div className="flex items-center justify-end pt-0.5">
                        <button
                          type="button"
                          onClick={handleDemoFill}
                          className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{lang === 'hi' ? 'डेमो भरें' : 'Demo fill'}</span>
                        </button>
                      </div>

                      <QCareCapsuleSlideButton
                        type="submit"
                        disabled={loading}
                        icon={<UserPlus className="w-4 h-4" />}
                        className="w-full"
                      >
                        {loading ? (lang === 'hi' ? 'पंजीकरण हो रहा है...' : 'Registering...') : (lang === 'hi' ? 'पंजीकरण करें और पास खोलें' : 'Register & Open Patient Pass')}
                      </QCareCapsuleSlideButton>
                    </form>
                  )}
                </div>
              )}

              {/* Security Footnote */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <Lock className="w-3.5 h-3.5 text-teal-700" />
                <span>{lang === 'hi' ? 'सुरक्षित 256-बिट एन्क्रिप्टेड कतार सत्र' : 'Protected 256-bit encrypted clinical session'}</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ==========================================
          3. CLEAN TINTED FOOTER BAR
      ========================================== */}
      <footer className="relative z-0 flex-none min-h-[48px] px-4 sm:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-secondary)] bg-transparent border-t border-[var(--border-tint)]/70 select-none">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--sidebar-bg)]">© 2026 QCare</span>
          <span className="text-[var(--text-muted)]">•</span>
          <span className="text-[var(--text-secondary)] hidden sm:inline">Hospital OPD & Diagnostic Queue Portal</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 font-medium">
          <button
            type="button"
            onClick={() => setShowContactModal(true)}
            className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
          >
            {lang === 'hi' ? 'अपना अस्पताल जोड़ें' : 'Add Your Hospital'}
          </button>
          <span className="text-[var(--text-muted)]">·</span>
          <button
            type="button"
            onClick={() => setShowHowItWorks(true)}
            className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
          >
            {lang === 'hi' ? 'यह कैसे काम करता है' : 'How It Works'}
          </button>
          <span className="text-[var(--text-muted)]">·</span>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
          >
            {lang === 'hi' ? 'सहायता' : 'Help'}
          </button>
          {onNavigateInfo && (
            <>
              <span className="text-[var(--text-muted)]">·</span>
              <button
                type="button"
                onClick={() => onNavigateInfo('contact')}
                className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
              >
                {lang === 'hi' ? 'संपर्क करें' : 'Contact'}
              </button>
              <span className="text-[var(--text-muted)]">·</span>
              <button
                type="button"
                onClick={() => onNavigateInfo('privacy')}
                className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
              >
                {lang === 'hi' ? 'गोपनीयता' : 'Privacy'}
              </button>
              <span className="text-[var(--text-muted)]">·</span>
              <button
                type="button"
                onClick={() => onNavigateInfo('terms')}
                className="hover:text-[var(--sidebar-bg)] cursor-pointer transition-colors"
              >
                {lang === 'hi' ? 'शर्तें' : 'Terms'}
              </button>
            </>
          )}
        </div>
      </footer>

      {/* ==========================================
          4. QBIE ASSISTANT (Freestanding Moveable Mascot + Crisp Fallback + Responsive Notification)
      ========================================== */}
      {!showQbieChat && (
        <div
          ref={mascotRef}
          style={
            qbieCustomPosition
              ? {
                  position: 'fixed',
                  left: `${qbieCustomPosition.x}px`,
                  top: `${qbieCustomPosition.y}px`,
                  touchAction: 'none'
                }
              : {
                  position: 'fixed',
                  touchAction: 'none'
                }
          }
          className={`${
            qbieCustomPosition ? '' : 'flex bottom-24 right-3 sm:bottom-24 sm:right-5'
          } z-40 items-center select-none`}
        >
          {/* Floating Notification Balloon — hidden on small phones so it never occludes carousel content */}
          {showNotificationPrompt && (
            <div
              onClick={() => setShowQbieChat(true)}
              className={`hidden sm:block absolute cursor-pointer bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/90 p-3 pr-8 hover:shadow-2xl hover:border-teal-300 transition-[box-shadow,border-color] duration-150 group animate-fadeIn ${
                typeof window !== 'undefined' && window.innerWidth < 640
                  ? 'bottom-full mb-1.5 right-0 max-w-[190px]'
                  : qbieCustomPosition && qbieCustomPosition.x <= (typeof window !== 'undefined' ? window.innerWidth / 2 : 400)
                    ? 'left-full ml-3 bottom-0 w-[260px]'
                    : 'right-full mr-3 bottom-0 w-[260px]'
              }`}
            >
              {/* Cut / Dismiss Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowNotificationPrompt(false);
                }}
                aria-label="Dismiss notification"
                className="absolute top-1.5 right-1.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>

              <div className="flex items-start gap-1.5 sm:gap-2.5">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 mt-1 shrink-0 animate-pulse" />
                <div>
                  <div className="text-[10px] sm:text-xs font-semibold text-slate-900 group-hover:text-teal-800 transition-colors">
                    {lang === 'hi' ? 'सहायता चाहिए? Qbie से पूछें' : 'Need guidance? Ask Qbie'}
                  </div>
                  <p className="text-[9px] sm:text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {lang === 'hi' ? 'चैट के लिए टैप करें' : 'Tap to chat with AI guide'}
                  </p>
                </div>
              </div>

              {/* Speech pointer towards Qbie */}
              {typeof window !== 'undefined' && window.innerWidth < 640 ? (
                <div className="absolute -bottom-1.5 right-3 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-white/95" />
              ) : qbieCustomPosition && qbieCustomPosition.x <= (typeof window !== 'undefined' ? window.innerWidth / 2 : 400) ? (
                <div className="absolute -left-2 bottom-4 w-0 h-0 border-t-[6px] border-t-transparent border-b-[6px] border-b-transparent border-r-[8px] border-r-white/95" />
              ) : (
                <div className="absolute -right-2 bottom-4 w-0 h-0 border-t-[6px] border-t-transparent border-b-[6px] border-b-transparent border-l-[8px] border-l-white/95" />
              )}
            </div>
          )}

          {/* Freestanding Moveable Qbie Mascot (Touch & Mouse Drag + Tap to Open) */}
          <div
            role="button"
            tabIndex={0}
            onMouseDown={handleMouseDownQbie}
            onTouchStart={handleTouchStartQbie}
            onTouchMove={handleTouchMoveQbie}
            onTouchEnd={handleTouchEndQbie}
            onClick={handleClickQbie}
            className={`w-11 h-11 sm:w-16 sm:h-16 md:w-20 md:h-20 select-none touch-none ${
              isDraggingQbie ? 'cursor-grabbing scale-105' : 'cursor-grab hover:scale-105 active:scale-95'
            } transition-transform flex items-center justify-center relative drop-shadow-xl hover:drop-shadow-2xl group`}
            aria-label="Qbie Assistant - Drag to move or click to chat"
          >
            <div className="relative w-full h-full flex items-center justify-center">
              {!qbieImgFailed ? (
                <img
                  src={`/robot_frames/robot_${qbieFrameIndex}.png`}
                  alt="Qbie"
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/robot_frames/robot_1.png')) {
                      e.currentTarget.src = '/robot_frames/robot_1.png';
                    } else {
                      setQbieImgFailed(true);
                    }
                  }}
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
              ) : (
                <div className="w-full h-full rounded-full bg-gradient-to-br from-[#087C80] to-[#102A43] text-white border-2 border-white shadow-lg flex flex-col items-center justify-center">
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="text-[9px] font-bold tracking-tight mt-0.5">Qbie</span>
                </div>
              )}
            </div>
            {/* Move indicator badge */}
            <div
              title={lang === 'hi' ? 'घसीट कर ले जाएँ' : 'Drag to move'}
              className="absolute -top-1 -right-1 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-400 group-hover:text-teal-700 transition-colors pointer-events-none"
            >
              <Move className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          QBIE INTERACTIVE CHAT WINDOW (Open State)
      ========================================== */}
      {showQbieChat && (
        <div className="fixed inset-x-2 bottom-[90px] top-16 sm:inset-auto sm:bottom-[84px] sm:right-6 sm:w-[380px] sm:h-[490px] bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden animate-slideUp z-[120]">
            
            {/* Chat Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-teal-800 to-teal-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/15 p-1 flex items-center justify-center border border-white/20 shrink-0">
                  <img
                    src={`/robot_frames/robot_${qbieFrameIndex}.png`}
                    alt="Qbie"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/robot_frames/robot_1.png';
                    }}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm leading-tight font-sans">Q-Bie</h3>
                    <span className="text-[10px] bg-emerald-400 text-slate-950 font-bold px-1.5 py-0.2 rounded-full">
                      Guide
                    </span>
                  </div>
                  <p className="text-[10px] text-teal-200 mt-0.5">
                    {lang === 'hi' ? 'अस्पताल एवं कतार मार्गदर्शक' : 'Hospital & Queue Guide'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-mono text-teal-100 border border-white/20">
                  Alt+Q
                </kbd>
                <button
                  type="button"
                  onClick={() => setShowQbieChat(false)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                  aria-label="Close Q-Bie Chat (Esc)"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto text-[11px] shrink-0 no-scrollbar">
              <button
                type="button"
                onClick={() => handleSendQbieMessage(lang === 'hi' ? 'खाली पेट जांच के क्या नियम हैं?' : 'What are the fasting rules for blood tests?')}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap transition-colors cursor-pointer shrink-0 font-medium"
              >
                {lang === 'hi' ? 'खाली पेट जांच नियम' : 'Fasting rules'}
              </button>
              <button
                type="button"
                onClick={() => handleSendQbieMessage(lang === 'hi' ? 'पर्ची का क्यूआर कोड कैसे स्कैन करें?' : 'How to scan receipt QR code for live pass?')}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap transition-colors cursor-pointer shrink-0 font-medium"
              >
                {lang === 'hi' ? 'टोकन कैसे ट्रैक करें?' : 'Track QR token'}
              </button>
              <button
                type="button"
                onClick={() => handleSendQbieMessage(lang === 'hi' ? 'अस्पताल ओपीडी का समय क्या है?' : 'What are OPD and diagnostic timings?')}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap transition-colors cursor-pointer shrink-0 font-medium"
              >
                {lang === 'hi' ? 'ओपीडी का समय' : 'OPD timings'}
              </button>
              <button
                type="button"
                onClick={() => handleSendQbieMessage(lang === 'hi' ? 'इमरजेंसी हेल्पलाइन नंबर क्या है?' : 'What is the emergency helpline number?')}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap transition-colors cursor-pointer shrink-0 font-medium"
              >
                {lang === 'hi' ? 'इमरजेंसी' : 'Emergency'}
              </button>
            </div>

            {/* Chat Messages Body */}
            <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#F8FAFC]">
              {qbieChatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.sender === 'qbie' && (
                    <div className="w-7 h-7 rounded-lg bg-teal-100 border border-teal-200 p-0.5 shrink-0 self-end">
                      <img
                        src={`/robot_frames/robot_${qbieFrameIndex}.png`}
                        alt="Qbie"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/robot_frames/robot_1.png';
                        }}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] p-3 rounded-2xl text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                      msg.sender === 'user'
                        ? 'bg-teal-700 text-white rounded-br-xs font-medium shadow-xs'
                        : 'bg-white text-slate-800 border border-slate-200/90 rounded-bl-xs font-normal shadow-xs'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <span
                      className={`text-[9px] block mt-1 font-medium ${
                        msg.sender === 'user' ? 'text-teal-200' : 'text-slate-400'
                      }`}
                    >
                      {msg.time}
                    </span>
                  </div>
                </div>
              ))}

              {qbieIsTyping && (
                <div className="flex items-center gap-1.5 text-slate-400 text-xs pl-8">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-bounce [animation-delay:300ms]" />
                  <span className="text-[11px] ml-1 text-slate-500 italic">Q-Bie is typing...</span>
                </div>
              )}
              <div ref={qbieMessagesEndRef} />
            </div>

            {/* Chat Input */}
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSendQbieMessage();
              }}
              className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                ref={qbieInputRef}
                type="text"
                value={qbieInputValue}
                onChange={e => setQbieInputValue(e.target.value)}
                placeholder={lang === 'hi' ? 'सवाल पूछें (उदा. खाली पेट नियम)...' : 'Ask a question (e.g. fasting rules)...'}
                className="flex-1 h-9 px-3 text-base md:text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600 focus:bg-white text-slate-900"
              />
              <button
                type="submit"
                disabled={!qbieInputValue.trim() || qbieIsTyping}
                className="w-9 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

      {/* ==========================================
          MODALS: HOW IT WORKS & HELP
      ========================================== */}
      {showHowItWorks && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-[#102A43]/40 flex items-center justify-center p-4 pt-16 sm:p-6 overflow-y-auto"
          onClick={() => setShowHowItWorks(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-700" />
                <span>{lang === 'hi' ? 'यह कैसे काम करता है' : 'How it works'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowHowItWorks(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3.5 text-xs text-slate-600">
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center shrink-0">1</div>
                <div>
                  <div className="font-semibold text-slate-900">{lang === 'hi' ? 'पर्ची प्राप्त करें' : 'Receive printed receipt'}</div>
                  <p className="mt-0.5">{lang === 'hi' ? 'ओपीडी या रिसेप्शन से टेस्ट और क्यूआर कोड वाली पर्ची लें।' : 'Get your OPD receipt containing registered tests and official QR code.'}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center shrink-0">2</div>
                <div>
                  <div className="font-semibold text-slate-900">{lang === 'hi' ? 'क्यूआर स्कैन करें' : 'Scan live QR pass'}</div>
                  <p className="mt-0.5">{lang === 'hi' ? 'बिना किसी ऐप डाउनलोड के फोन कैमरे से तुरंत लाइव बोर्डिंग पास खोलें।' : 'Scan using any smartphone camera to open your live queue boarding pass without app install.'}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-teal-50 text-teal-700 font-bold flex items-center justify-center shrink-0">3</div>
                <div>
                  <div className="font-semibold text-slate-900">{lang === 'hi' ? 'न्यूनतम प्रतीक्षा में जांच पूरी करें' : 'Auto-routed tests'}</div>
                  <p className="mt-0.5">{lang === 'hi' ? 'सिस्टम आपको सबसे खाली काउंटर पर निर्देशित करता है।' : 'Smart routing directs you to the lowest-wait diagnostic counter dynamically.'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-[#102A43]/40 flex items-center justify-center p-4 pt-16 sm:p-6 overflow-y-auto"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-teal-700" />
                <span>{lang === 'hi' ? 'तकनीकी एवं प्रशासनिक सहायता' : 'Hospital Help & Support'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs text-slate-600">
              <p>
                {lang === 'hi'
                  ? 'यदि आपको लॉगिन या लाइव कतार संचालन में कोई समस्या है, तो अस्पताल आईटी हेल्पडेस्क से संपर्क करें:'
                  : 'For assistance with sign-in, queue tokens, or counter operations, reach the clinical IT helpdesk:'}
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">QCare Central Clinical Helpdesk</div>
                <div className="text-teal-700 font-semibold">+91 11 4100 2200</div>
                <div className="text-slate-500 text-[11px]">support@qcare.health • Mon–Sat: 08:00 AM – 06:00 PM</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ContactHospitalModal
        isOpen={showContactModal}
        onClose={() => setShowContactModal(false)}
        lang={lang}
      />
    </div>
  );
};
