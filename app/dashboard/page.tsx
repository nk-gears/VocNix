'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import {
  Activity,
  Plus,
  Radio,
  Users,
  Clock,
  ExternalLink,
  Copy,
  Check,
  Globe,
  AlertCircle,
  Loader2,
  Headphones,
  Mic,
  Calendar,
  Layers,
  Edit,
  Trash2,
  Building,
  UserCheck,
  CreditCard,
  FileText,
  Sparkles,
  Settings,
  Search,
  Filter,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  Zap,
  Info,
  Calculator,
  ShieldAlert,
  Mail,
  Send,
  QrCode,

} from 'lucide-react';
import QRCodeModal from '@/components/QRCodeModal';
import { buildCommonAudiencePath, buildCommonTranslatorPath } from '@/lib/utils/event-links';

const INDIAN_LANGUAGES = [
  { code: 'as', name: 'Assamese' },
  { code: 'bn', name: 'Bengali' },
  { code: 'brx', name: 'Bodo' },
  { code: 'doi', name: 'Dogri' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'hi', name: 'Hindi' },
  { code: 'kn', name: 'Kannada' },
  { code: 'ks', name: 'Kashmiri' },
  { code: 'kok', name: 'Konkani' },
  { code: 'mai', name: 'Maithili' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'mni', name: 'Manipuri (Meitei)' },
  { code: 'mr', name: 'Marathi' },
  { code: 'ne', name: 'Nepali' },
  { code: 'or', name: 'Odia' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'sa', name: 'Sanskrit' },
  { code: 'sat', name: 'Santali' },
  { code: 'sd', name: 'Sindhi' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'ur', name: 'Urdu' },
];

const INTERNATIONAL_LANGUAGES = [
  { code: 'ar', name: 'Arabic' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh', name: 'Mandarin' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ru', name: 'Russian' },
  { code: 'es', name: 'Spanish' },
];

const COMMON_LANGUAGES = [...INDIAN_LANGUAGES, ...INTERNATIONAL_LANGUAGES];


const Upload = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" x2="12" y1="3" y2="15" />
  </svg>
);

const ImageIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </svg>
);

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [liveElapsedSec, setLiveElapsedSec] = useState<number>(0);
  const [events, setEvents] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [orgData, setOrgData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Request sequencing ref to prevent stale in-flight responses from overwriting new state
  const requestIdRef = useRef(0);
  const isFetchingRef = useRef(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'events' | 'translators' | 'billing' | 'organization'>('events');

  // Events Search & History State
  const [viewAllEvents, setViewAllEvents] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'scheduled' | 'live' | 'ended'>('all');

  

  // Create Event Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');
  const [newEventUseMono, setNewEventUseMono] = useState(true);
  const [newEventTranslatorPassword, setNewEventTranslatorPassword] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<Array<{ code: string; name: string }>>([
    { code: 'ta', name: 'Tamil' },
    { code: 'hi', name: 'Hindi' },
  ]);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Edit Event Modal State
  const [editingEvent, setEditingEvent] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStatus, setEditStatus] = useState<string>('scheduled');
  const [editUseMono, setEditUseMono] = useState(true);
  const [editTranslatorPassword, setEditTranslatorPassword] = useState('');
  const [revealedEventPasswords, setRevealedEventPasswords] = useState<Record<string, boolean>>({});
  const [commonQrModal, setCommonQrModal] = useState<{ isOpen: boolean; url: string; title: string }>({
    isOpen: false,
    url: '',
    title: '',
  });
  const [newLangCode, setNewLangCode] = useState('');
  const [newLangName, setNewLangName] = useState('');
  const [isAddingLanguage, setIsAddingLanguage] = useState(false);
  const [removingLanguageId, setRemovingLanguageId] = useState<string | null>(null);
  const [editLanguageError, setEditLanguageError] = useState<string | null>(null);
  const [editLanguageSuccess, setEditLanguageSuccess] = useState<string | null>(null);

  // Translators State
  const [translators, setTranslators] = useState<any[]>([]);
  const [isInviteTranslatorOpen, setIsInviteTranslatorOpen] = useState(false);
  const [translatorName, setTranslatorName] = useState('');
  const [translatorEmail, setTranslatorEmail] = useState('');
  const [translatorLangs, setTranslatorLangs] = useState('');
  const [deletingTranslatorId, setDeletingTranslatorId] = useState<string | null>(null);

  // Email Translator Assignment Modal State
  const [emailModal, setEmailModal] = useState<{
    isOpen: boolean;
    event: any | null;
    room: any | null;
    language: any | null;
    recipientEmail: string;
    recipientName: string;
    loading: boolean;
    successMessage: string | null;
    errorMessage: string | null;
  }>({
    isOpen: false,
    event: null,
    room: null,
    language: null,
    recipientEmail: '',
    recipientName: '',
    loading: false,
    successMessage: null,
    errorMessage: null,
  });

  // Billing & Invoices State
  const [plans, setPlans] = useState<any[]>([]);
  // Pay-as-you-Go Interactive Duration & Cost Calculator State
  const [paygSelectedMinutes, setPaygSelectedMinutes] = useState<number>(120);

  const [invoices, setInvoices] = useState<any[]>([]);

  // Organization Settings State
  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [orgLogoUrl, setOrgLogoUrl] = useState('');
  const [orgLogoFile, setOrgLogoFile] = useState<File | null>(null);
  const [orgLogoPreview, setOrgLogoPreview] = useState<string | null>(null);
  const [isUploadingOrgLogo, setIsUploadingOrgLogo] = useState(false);
  const orgLogoInputRef = useRef<HTMLInputElement>(null);

  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [impersonationData, setImpersonationData] = useState<any>(null);
  const [isExitingImpersonation, setIsExitingImpersonation] = useState(false);
  const [accessDeniedAlert, setAccessDeniedAlert] = useState(false);

  const fetchDashboardData = async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    const reqId = ++requestIdRef.current;
    try {
      setError(null);
      const [statsResult, eventsResult, orgResult] = await Promise.allSettled([
        fetch('/api/dashboard/stats', { cache: 'no-store' }),
        fetch('/api/events?all=true', { cache: 'no-store' }),
        fetch('/api/organization', { cache: 'no-store' }),
      ]);

      if (reqId !== requestIdRef.current) {
        setLoading(false);
        return;
      }

      let roomListenerMap: Record<string, number> = {};

      if (statsResult.status === 'fulfilled') {
        const statsData = await statsResult.value.json();
        if (statsData.success) {
          setStats(statsData.stats);
          setActivityLogs(statsData.activityLogs || []);
          if (statsData.stats?.roomListenerCounts) {
            roomListenerMap = statsData.stats.roomListenerCounts;
          }
        }
      }

      if (eventsResult.status === 'fulfilled') {
        const eventsData = await eventsResult.value.json();
        if (eventsData.success && eventsData.events) {
          const syncedEvents = eventsData.events.map((ev: any) => ({
            ...ev,
            rooms: ev.rooms?.map((r: any) => ({
              ...r,
              active_listener_count:
                roomListenerMap[r.id] !== undefined
                  ? roomListenerMap[r.id]
                  : (r.active_listener_count || 0),
            })),
          }));
          setEvents(syncedEvents);
        }
      }

      if (orgResult.status === 'fulfilled') {
        const orgDataRes = await orgResult.value.json();
        if (orgDataRes.success && orgDataRes.organization) {
          setOrgData(orgDataRes.organization);
          setOrgName((prev) => (prev ? prev : orgDataRes.organization.name));
          setOrgSlug((prev) => (prev ? prev : orgDataRes.organization.slug));
          if (orgDataRes.organization.logo_url) {
            setOrgLogoUrl(orgDataRes.organization.logo_url);
            setOrgLogoPreview((prev) => (prev ? prev : orgDataRes.organization.logo_url));
          }
        }
      }

      setLoading(false);
    } catch (err: any) {
      setLoading(false);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  };

  const fetchTranslators = async () => {
    try {
      const res = await fetch('/api/translators', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) setTranslators(data.translators || []);
    } catch {}
  };

  const fetchBilling = async () => {
    try {
      const [pRes, iRes] = await Promise.all([
        fetch('/api/billing/plans', { cache: 'no-store' }),
        fetch('/api/billing/invoices', { cache: 'no-store' }),
      ]);
      const pData = await pRes.json();
      const iData = await iRes.json();
      if (pData.success) setPlans(pData.plans || []);
      if (iData.success) setInvoices(iData.invoices || []);
    } catch {}
  };

  // Real-time authoritative live broadcast ticker
  useEffect(() => {
    if (!stats?.isBroadcasting || !stats?.activeBroadcastStartedAt) {
      setLiveElapsedSec(0);
      return;
    }

    const startMs = new Date(stats.activeBroadcastStartedAt).getTime();
    const updateTick = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      setLiveElapsedSec(elapsed);
    };

    updateTick();
    const ticker = setInterval(updateTick, 1000);
    return () => clearInterval(ticker);
  }, [stats?.isBroadcasting, stats?.activeBroadcastStartedAt]);

  useEffect(() => {
    let isMounted = true;
    let pollTimer: NodeJS.Timeout | null = null;

    if (typeof window !== 'undefined') {
      const search = new URLSearchParams(window.location.search);
      if (search.get('impersonate') === 'true') {
        setIsImpersonating(true);
      }
      if (search.get('error') === 'access_denied') {
        setAccessDeniedAlert(true);
      }
    }

    // Authoritative backend impersonation status check
    fetch('/api/admin/impersonate', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (data.isImpersonating) {
          setIsImpersonating(true);
          setImpersonationData(data);
        }
      })
      .catch(() => {});

    // Guard: Super Admin cannot access dashboard directly; only through impersonation
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => res.json())
      .then((authData) => {
        if (!isMounted) return;
        if (authData.success && authData.user?.role === 'super_admin') {
          const hasImpersonationQuery = typeof window !== 'undefined' && window.location.search.includes('impersonate=true');
          const hasImpersonationCookie = typeof document !== 'undefined' && document.cookie.includes('vocnix_impersonate_org');
          if (!hasImpersonationQuery && !hasImpersonationCookie) {
            window.location.href = '/admin';
          }
        }
      })
      .catch(() => {});

    const scheduleNextPoll = () => {
      if (!isMounted) return;
      pollTimer = setTimeout(async () => {
        if (!isMounted) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          await fetchDashboardData();
        }
        scheduleNextPoll();
      }, 1500);
    };

    const handleWindowFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchDashboardData();
      }
    };
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('visibilitychange', handleWindowFocus);

    // Initial load: fetch all data and dismiss loading immediately when done
    Promise.allSettled([
      fetchDashboardData(),
      fetchTranslators(),
      fetchBilling(),
    ]).finally(() => {
      if (isMounted) {
        setLoading(false);
        scheduleNextPoll();
      }
    });

    // Hard safety timeout: Under no circumstances should user wait more than 2s for console
    const safetyTimer = setTimeout(() => {
      if (isMounted) setLoading(false);
    }, 2000);

    return () => {
      isMounted = false;
      if (pollTimer) clearTimeout(pollTimer);
      clearTimeout(safetyTimer);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('visibilitychange', handleWindowFocus);
    };
  }, []);

  const handleToggleLanguage = (lang: { code: string; name: string }) => {
    if (selectedLanguages.some((l) => l.code === lang.code)) {
      setSelectedLanguages(selectedLanguages.filter((l) => l.code !== lang.code));
    } else {
      setSelectedLanguages([...selectedLanguages, lang]);
    }
  };

  // 1. CREATE EVENT
  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    if (selectedLanguages.length === 0) {
      alert('Please select at least one language for this event.');
      return;
    }

    try {
      setCreatingEvent(true);
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          title: newEventTitle.trim(),
          description: newEventDesc.trim(),
          scheduled_start: new Date().toISOString(),
          languages: selectedLanguages,
          use_mono: newEventUseMono,
          translator_password: newEventTranslatorPassword.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to create event');
        setCreatingEvent(false);
        return;
      }

      // Immediately and atomically add the returned event to state to prevent any UI blink
      if (data.event) {
        const newEventWithRooms = {
          ...data.event,
          use_mono: newEventUseMono,
          useMono: newEventUseMono,
          languages: data.event.languages || selectedLanguages.map((l) => ({ language_code: l.code, language_name: l.name })),
          rooms: data.rooms || data.event.rooms || [],
        };
        setEvents((prev) => [newEventWithRooms, ...prev.filter((ev) => ev.id !== newEventWithRooms.id)]);
        setStats((prev: any) =>
          prev
            ? {
                ...prev,
                totalEvents: (prev.totalEvents || 0) + 1,
                totalRooms: (prev.totalRooms || 0) + (newEventWithRooms.rooms?.length || 0),
              }
            : prev
        );
      }

      setNewEventTitle('');
      setNewEventDesc('');
      setNewEventUseMono(true);
      setNewEventTranslatorPassword('');
      setIsCreateModalOpen(false);
      setCreatingEvent(false);
      fetchDashboardData();
    } catch (err: any) {
      alert(err.message || 'Error creating event');
      setCreatingEvent(false);
    }
  };

  // 2. EDIT EVENT
  const openEditModal = (event: any) => {
    setEditingEvent(event);
    setEditTitle(event.title);
    setEditDesc(event.description || '');
    setEditStatus(event.status);
    setEditUseMono(event.use_mono !== false && event.useMono !== false);
    setNewLangCode('');
    setNewLangName('');
    setEditLanguageError(null);
    setEditLanguageSuccess(null);
    setEditTranslatorPassword(event.translator_password || event.translatorPassword || '');
  };

  const handleSaveEditEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;

    try {
      const res = await fetch(`/api/events/${editingEvent.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc.trim(),
          status: editStatus,
          use_mono: editUseMono,
          useMono: editUseMono,
          translator_password: editTranslatorPassword.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingEvent(null);
        fetchDashboardData();
      } else {
        alert(data.error || 'Failed to update event');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  // 3. ADD LANGUAGE TO EVENT
  const handleAddLanguageToEvent = async () => {
    if (!editingEvent) return;
    const cleanName = newLangName.trim();
    const cleanCode = newLangCode.toLowerCase().trim();
    if (!cleanName || !cleanCode) {
      setEditLanguageError('Please select a language or enter both language name and code (e.g. Malayalam / ml).');
      return;
    }

    const exists = (editingEvent.languages || []).some(
      (l: any) => l.language_code?.toLowerCase().trim() === cleanCode
    );
    if (exists) {
      setEditLanguageError(`${cleanName} (${cleanCode.toUpperCase()}) is already added to this event.`);
      return;
    }

    setIsAddingLanguage(true);
    setEditLanguageError(null);
    setEditLanguageSuccess(null);
    try {
      const res = await fetch(`/api/events/${editingEvent.id}/languages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ code: cleanCode, name: cleanName }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setEditLanguageError(data.error || 'Failed to add language. Please try again.');
        return;
      }

      const addedLang = data.language || {
        id: data.room?.event_language_id || `tmp_${Date.now()}`,
        event_id: editingEvent.id,
        language_code: cleanCode,
        language_name: cleanName,
      };
      const addedRoom = data.room;

      // Update modal & dashboard list instantly without waiting for extra GET round trips
      setEditingEvent((prev: any) => {
        if (!prev || prev.id !== editingEvent.id) return prev;
        const alreadyInList = (prev.languages || []).some((l: any) => l.id === addedLang.id);
        return {
          ...prev,
          languages: alreadyInList ? prev.languages : [...(prev.languages || []), addedLang],
          rooms: addedRoom
            ? [...(prev.rooms || []).filter((r: any) => r.id !== addedRoom.id), addedRoom]
            : (prev.rooms || []),
        };
      });

      setEvents((prev) =>
        prev.map((ev) => {
          if (ev.id !== editingEvent.id) return ev;
          const alreadyInList = (ev.languages || []).some((l: any) => l.id === addedLang.id);
          return {
            ...ev,
            languages: alreadyInList ? ev.languages : [...(ev.languages || []), addedLang],
            rooms: addedRoom
              ? [...(ev.rooms || []).filter((r: any) => r.id !== addedRoom.id), addedRoom]
              : (ev.rooms || []),
          };
        })
      );

      setNewLangCode('');
      setNewLangName('');
      setEditLanguageSuccess(`Added ${cleanName} (${cleanCode.toUpperCase()})`);
      setTimeout(() => setEditLanguageSuccess(null), 3000);
      fetchDashboardData();
    } catch (err: any) {
      setEditLanguageError(err.message || 'Network error while adding language.');
    } finally {
      setIsAddingLanguage(false);
    }
  };

  // 4. REMOVE LANGUAGE FROM EVENT
  const handleRemoveLanguageFromEvent = async (languageId: string) => {
    if (!editingEvent) return;
    if (!confirm('Remove this translation channel?')) return;
    setRemovingLanguageId(languageId);
    setEditLanguageError(null);
    setEditLanguageSuccess(null);
    try {
      const res = await fetch(`/api/events/${editingEvent.id}/languages?languageId=${encodeURIComponent(languageId)}`, {
        method: 'DELETE',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setEditLanguageError(data.error || 'Failed to remove language channel.');
        return;
      }

      setEditingEvent((prev: any) => {
        if (!prev || prev.id !== editingEvent.id) return prev;
        return {
          ...prev,
          languages: (prev.languages || []).filter((l: any) => l.id !== languageId),
          rooms: (prev.rooms || []).filter((r: any) => r.event_language_id !== languageId),
        };
      });
      setEvents((prev) =>
        prev.map((ev) => {
          if (ev.id !== editingEvent.id) return ev;
          return {
            ...ev,
            languages: (ev.languages || []).filter((l: any) => l.id !== languageId),
            rooms: (ev.rooms || []).filter((r: any) => r.event_language_id !== languageId),
          };
        })
      );
      fetchDashboardData();
    } catch (err: any) {
      setEditLanguageError(err.message || 'Network error while removing language.');
    } finally {
      setRemovingLanguageId(null);
    }
  };

  // 4b. DELETE EVENT (PERMANENT SUPABASE DELETION)
  const handleDeleteEvent = async (eventId: string, title: string) => {
    if (
      !window.confirm(
        `Are you sure you want to delete "${title}"?\n\nThis will permanently delete the event, dynamic translation channels, and all associated session logs from the Supabase PostgreSQL database.`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: 'DELETE',
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEvents((prev) => prev.filter((e) => e.id !== eventId));
        setStats((prev: any) =>
          prev
            ? {
                ...prev,
                totalEvents: Math.max(0, (prev.totalEvents || 1) - 1),
              }
            : prev
        );
        fetchDashboardData();
      } else {
        alert(data.error || 'Failed to delete event from database');
      }
    } catch (err: any) {
      alert(err.message || 'Error deleting event');
    }
  };

  // Filtered & displayed events for history and search
  const filteredEvents = events.filter((event) => {
    const matchesSearch =
      !searchQuery.trim() ||
      event.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (event.description && event.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      event.languages?.some((l: any) =>
        l.language_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.language_code?.toLowerCase().includes(searchQuery.toLowerCase())
      );

    const matchesStatus =
      statusFilter === 'all' || event.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const displayedEvents = viewAllEvents ? filteredEvents : filteredEvents.slice(0, 10);

  // 5. INVITE TRANSLATOR
  const handleInviteTranslator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!translatorName.trim() || !translatorEmail.trim()) return;
    try {
      const langs = translatorLangs.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const res = await fetch('/api/translators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: translatorName.trim(),
          email: translatorEmail.trim(),
          native_languages: langs,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTranslatorName('');
        setTranslatorEmail('');
        setTranslatorLangs('');
        setIsInviteTranslatorOpen(false);
        fetchTranslators();
      } else {
        alert(data.error || 'Failed to add translator');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  // 5b. DELETE TRANSLATOR
  const handleDeleteTranslator = async (translatorId: string, translatorName: string) => {
    if (!window.confirm(`Are you sure you want to delete translator "${translatorName}"?`)) {
      return;
    }
    try {
      setDeletingTranslatorId(translatorId);
      const res = await fetch(`/api/translators?id=${translatorId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setTranslators((prev) => prev.filter((t) => t.id !== translatorId));
        fetchTranslators();
      } else {
        alert(data.error || 'Failed to delete translator');
      }
    } catch (err: any) {
      alert(err.message || 'Error deleting translator');
    } finally {
      setDeletingTranslatorId(null);
    }
  };

  // 5c. EMAIL TRANSLATOR BOOTH ACCESS
  const openEmailTranslatorModal = (event: any, room: any, language: any) => {
    // If there is an existing translator whose native language matches this channel, pick them as default
    const matchingTranslator = translators.find((t) =>
      t.native_languages?.some((nl: string) => nl.toLowerCase() === language?.language_code?.toLowerCase())
    );

    setEmailModal({
      isOpen: true,
      event,
      room,
      language,
      recipientEmail: matchingTranslator?.email || '',
      recipientName: matchingTranslator?.full_name || '',
      loading: false,
      successMessage: null,
      errorMessage: null,
    });
  };

  const handleSendTranslatorEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailModal.recipientEmail.trim() || !emailModal.event || !emailModal.room) return;

    setEmailModal((prev) => ({ ...prev, loading: true, errorMessage: null, successMessage: null }));

    try {
      const res = await fetch('/api/translators/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: emailModal.event.id,
          roomId: emailModal.room.id,
          translatorEmail: emailModal.recipientEmail.trim(),
          translatorName: emailModal.recipientName.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to dispatch email.');
      }

      setEmailModal((prev) => ({
        ...prev,
        loading: false,
        successMessage: data.message || `Assignment email sent to ${emailModal.recipientEmail}!`,
      }));

      if (!data.simulated) {
        setTimeout(() => {
          setEmailModal((prev) => ({ ...prev, isOpen: false }));
        }, 2200);
      }
    } catch (err: any) {
      setEmailModal((prev) => ({
        ...prev,
        loading: false,
        errorMessage: err.message || 'Error sending assignment email.',
      }));
    }
  };

  // 6. UPGRADE PLAN
  const handleUpgradePlan = async (slug: string) => {
    try {
      const res = await fetch('/api/billing/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planSlug: slug }),
      });
      const data = await res.json();
      if (data.success) {
        alert(`Successfully updated subscription to ${slug.toUpperCase()}!`);
        fetchDashboardData();
        fetchBilling();
      } else {
        alert(data.error || 'Failed to update plan');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  // 7. SAVE ORGANIZATION
  const handleSaveOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/organization', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: orgName, slug: orgSlug, logo_url: orgLogoUrl }),
      });
      const data = await res.json();
      if (data.success) {
        alert('Organization updated successfully!');
        fetchDashboardData();
      } else {
        alert(data.error || 'Failed to update organization');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(id);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const handleExitImpersonation = async () => {
    setIsExitingImpersonation(true);
    try {
      await fetch('/api/admin/impersonate/exit', { method: 'POST' });
    } catch {}
    window.location.href = '/admin';
  };

  const currentLiveMinutes = liveElapsedSec > 0
    ? Number((liveElapsedSec / 60).toFixed(1))
    : (stats?.liveMinutes || 0);

  const completedRecordedMinutes = Math.max(0, (stats?.usedMinutes || 0) - (stats?.liveMinutes || 0));
  const displayUsedMinutes = stats?.isBroadcasting
    ? Number((completedRecordedMinutes + currentLiveMinutes).toFixed(1))
    : (stats?.usedMinutes || 0);

  const formatLiveDuration = (totalSec: number) => {
    if (totalSec < 60) return `${totalSec}s`;
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}m ${s.toString().padStart(2, '0')}s`;
  };

  const isUnlimitedPlanActive = Boolean(
    stats?.isUnlimited || stats?.planName?.toLowerCase().includes('always free')
  );
  const quotaPercent = isUnlimitedPlanActive
    ? 0
    : stats && stats.quotaMinutes
    ? Math.min(100, Math.round((displayUsedMinutes / stats.quotaMinutes) * 100))
    : 0;

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
        <p className="text-slate-400 text-sm">Loading multi-tenant console...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Impersonation Banner: Super Admin Mode – Viewing [Organization Name] */}
      {isImpersonating && (
        <div className="bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-emerald-500/15 border-2 border-amber-500/50 p-4 sm:p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-amber-100 shadow-xl backdrop-blur-md">
          <div className="flex items-start sm:items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/30 border border-amber-400/50 flex items-center justify-center text-amber-300 flex-shrink-0 shadow-inner">
              <UserCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                  Super Admin Mode
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                  Super Admin Mode – Viewing {impersonationData?.organization?.name || orgData?.name || 'Organization'}
                </h2>
              </div>
              <p className="text-slate-300 text-xs">
                Organization Admin:{' '}
                <span className="font-semibold text-amber-200">
                  {impersonationData?.organization?.admin_name || orgData?.admin_name || 'Admin'}
                </span>
                {(impersonationData?.organization?.admin_email || orgData?.admin_email) && (
                  <span> ({impersonationData?.organization?.admin_email || orgData?.admin_email})</span>
                )}
                {' • '}Status:{' '}
                <span className="uppercase font-mono text-[10px] font-bold text-emerald-400">
                  {impersonationData?.organization?.status || orgData?.status || 'Active'}
                </span>
                {(impersonationData?.organization?.contact_number || orgData?.contact_number) && (
                  <span> • Phone: {impersonationData?.organization?.contact_number || orgData?.contact_number}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto flex-shrink-0">
            <button
              onClick={handleExitImpersonation}
              disabled={isExitingImpersonation}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-extrabold text-xs rounded-xl border border-amber-400/60 shadow-lg shadow-amber-500/30 transition flex items-center space-x-2 disabled:opacity-60"
            >
              {isExitingImpersonation ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                  <span>Returning...</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-4 h-4 text-slate-950" />
                  <span>Return to Super Admin</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Access Denied Banner if redirected from Super Admin */}
      {accessDeniedAlert && (
        <div className="bg-red-500/15 border border-red-500/40 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-200 shadow-lg">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 flex-shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <strong className="text-red-300 font-semibold text-sm">Super Admin Access Restricted</strong>
              <p className="text-slate-300">Your account is granted Organization Admin privileges. You are not authorized to access the Super Admin Command Center.</p>
            </div>
          </div>
          <button
            onClick={() => setAccessDeniedAlert(false)}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl border border-slate-700 transition self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          {orgData?.logo_url ? (
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 p-2 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-lg">
              <img
                src={orgData.logo_url}
                alt={orgData.name || 'Organization Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-extrabold text-lg flex-shrink-0 shadow-lg">
              {orgData?.name ? orgData.name.slice(0, 2).toUpperCase() : 'VN'}
            </div>
          )}
          <div>
            <div className="flex items-center space-x-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
              <Activity className="w-4 h-4" />
              <span>Multi-Tenant Operations</span>
            </div>
            <h1 className="text-3xl font-extrabold text-white tracking-tight">
              {orgData?.name || 'Organization Console'}
            </h1>
            <p className="text-sm text-slate-400">
              Tenant: <span className="font-mono text-slate-300">/{orgData?.slug || 'acme-global'}</span> • Plan: <span className="text-emerald-400 font-semibold">{stats?.planName || 'Pro'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm flex items-center space-x-2 transition shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Event</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs for All 11 Multi-Tenant Operations */}
      <div className="flex items-center space-x-2 border-b border-slate-800 pb-3 overflow-x-auto text-sm">
        <button
          onClick={() => setActiveTab('events')}
          className={`px-4 py-2 rounded-xl font-semibold flex items-center space-x-2 transition ${
            activeTab === 'events'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Events & Channels</span>
        </button>

        <button
          onClick={() => setActiveTab('translators')}
          className={`px-4 py-2 rounded-xl font-semibold flex items-center space-x-2 transition ${
            activeTab === 'translators'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Translators Directory</span>
        </button>

        <button
          onClick={() => setActiveTab('billing')}
          className={`px-4 py-2 rounded-xl font-semibold flex items-center space-x-2 transition ${
            activeTab === 'billing'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Subscription & Invoices</span>
        </button>

        <button
          onClick={() => setActiveTab('organization')}
          className={`px-4 py-2 rounded-xl font-semibold flex items-center space-x-2 transition ${
            activeTab === 'organization'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </button>
      </div>

      {/* Metrics Row (Always Available for Monitoring Usage & Live Listeners) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Events */}
        <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Events</span>
            <Calendar className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-white">{stats?.totalEvents || 0}</div>
          <div className="text-xs text-emerald-400 font-medium">
            {stats?.activeEvents || 0} currently live
          </div>
        </div>

        {/* Translation Rooms */}
        <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Dynamic Rooms</span>
            <Layers className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-3xl font-black text-white">{stats?.totalRooms || 0}</div>
          <div className="text-xs text-blue-400 font-medium">
            {stats?.liveRooms || 0} active channels
          </div>
        </div>

        {/* Live Audience (Real Listeners) */}
        <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Connected Listeners</span>
            <Users className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-black text-white">
            {stats?.totalLiveListeners || 0}
          </div>
          <div className="text-xs text-slate-500">
            {stats?.totalLiveListeners
              ? `${stats.totalLiveListeners} active WebRTC listener${stats.totalLiveListeners > 1 ? 's' : ''}`
              : 'Real WebRTC subscribers'}
          </div>
        </div>

        {/* Usage & Quota */}
        <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center space-x-2">
              <span>Translation Minutes</span>
              {stats?.isDemo && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
                  24h Demo
                </span>
              )}
            </span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-white">
            {displayUsedMinutes}
            <span className="text-sm font-normal text-slate-400">
              {isUnlimitedPlanActive ? ' / Unlimited' : ` / ${stats?.quotaMinutes || 120}m`}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full ${isUnlimitedPlanActive ? 'bg-emerald-500' : quotaPercent > 90 ? 'bg-red-500' : 'bg-amber-400'}`}
              style={{ width: isUnlimitedPlanActive ? '100%' : `${quotaPercent}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-0.5">
            <span>
              Broadcast:{' '}
              {stats?.isBroadcasting
                ? `${formatLiveDuration(liveElapsedSec || Math.round((stats?.liveMinutes || 0) * 60))} active`
                : stats?.liveMinutes
                ? `${stats.liveMinutes}m active`
                : 'Idle'}
            </span>
            <span>{stats?.isDemo ? 'Resets every 24h' : `Audience: ${stats?.audienceListeningMinutes || 0}m`}</span>
          </div>
        </div>
      </div>


      {/* ==========================================================
          TAB 1: EVENTS, PERMANENT SUPABASE STORAGE & EXCEL TABLE
          ========================================================== */}
      {activeTab === 'events' && (
        <div className="space-y-6">
          {/* Header & Control Bar */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">Event Management & History</h2>
              </div>

              {/* View All Events / Show Recent 10 Toggle */}
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setViewAllEvents(!viewAllEvents)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center space-x-1.5 ${
                    viewAllEvents
                      ? 'bg-blue-500/20 text-blue-400 border-blue-500/40'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {viewAllEvents ? 'Show Recent 10' : `View All Events (${events.length})`}
                  </span>
                </button>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-800">
              {/* Search input */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search events by name, ID, language..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-1 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="bg-transparent text-xs text-slate-300 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">All Statuses</option>
                    <option value="scheduled" className="bg-slate-900">Scheduled</option>
                    <option value="live" className="bg-slate-900">Live Broadcasting</option>
                    <option value="ended" className="bg-slate-900">Ended</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-12 text-center space-y-4">
              <Radio className="w-12 h-12 text-slate-600 mx-auto" />
              <h3 className="text-lg font-semibold text-white">No Events Stored in Supabase</h3>
              <p className="text-sm text-slate-400 max-w-sm mx-auto">
                Create an event to automatically persist records in Supabase PostgreSQL tables.
              </p>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium rounded-xl transition"
              >
                Create Event Now
              </button>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <p className="text-sm text-slate-400">No events matched your search or status filter.</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="text-xs text-emerald-400 hover:underline"
              >
                Clear search & filters
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {displayedEvents.map((event) => {
                

                return (
                  <div
                    key={event.id}
                    className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-md"
                  >
                    {/* Event Meta */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                      <div>
                        <div className="flex items-center space-x-3">
                          <h3 className="text-lg font-bold text-white">{event.title}</h3>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                              event.status === 'live'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {event.status}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                              event.use_mono !== false && event.useMono !== false
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                            }`}
                            title={
                              event.use_mono !== false && event.useMono !== false
                                ? 'Mono Audio Mode (saves ~50% bandwidth on broadcast and receiving)'
                                : 'Stereo Audio Mode'
                            }
                          >
                            {event.use_mono !== false && event.useMono !== false ? 'Mono (Saver)' : 'Stereo'}
                          </span>
                        </div>
                        {event.description && (
                          <p className="text-xs text-slate-400 mt-1">{event.description}</p>
                        )}
                        <div className="text-[11px] font-mono text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>ID: {event.id} • Created: {new Date(event.created_at).toLocaleDateString()}</span>
                          {(event.translator_password || event.translatorPassword) && (() => {
                            const passValue = event.translator_password || event.translatorPassword;
                            const isRevealed = Boolean(revealedEventPasswords[event.id]);
                            return (
                              <span className="inline-flex items-center space-x-1.5 px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">
                                <KeyRound className="w-3 h-3 text-amber-400" />
                                <span className="text-slate-400 font-sans">Translator Pass:</span>
                                <span className="font-mono font-bold text-amber-300">
                                  {isRevealed ? passValue : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedEventPasswords((prev) => ({
                                      ...prev,
                                      [event.id]: !prev[event.id],
                                    }))
                                  }
                                  className="text-slate-400 hover:text-white transition"
                                  title={isRevealed ? 'Hide password' : 'Show password'}
                                >
                                  {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(passValue, `pass-${event.id}`)}
                                  className="text-slate-400 hover:text-emerald-400 transition"
                                  title="Copy Translator Password"
                                >
                                  {copiedToken === `pass-${event.id}` ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </span>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Action buttons: Common Audience Link, QR Code, Edit, Delete */}
                      <div className="flex flex-wrap items-center gap-2">
                        {(() => {
                          const commonPath = buildCommonAudiencePath(event);
                          const commonUrl =
                            typeof window !== 'undefined'
                              ? `${window.location.origin}${commonPath}`
                              : commonPath;
                          const commonTranslatorPath = buildCommonTranslatorPath(event);
                          const commonTranslatorUrl =
                            typeof window !== 'undefined'
                              ? `${window.location.origin}${commonTranslatorPath}`
                              : commonTranslatorPath;
                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopy(commonUrl, `common-${event.id}`)}
                                title={`Copy common audience link: ${commonUrl}`}
                                className="px-3 py-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold rounded-lg border border-emerald-500/30 flex items-center space-x-1.5 transition active:scale-95"
                              >
                                {copiedToken === `common-${event.id}` ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Copied Event Link!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Common Audience Link</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setCommonQrModal({
                                    isOpen: true,
                                    url: commonUrl,
                                    title: event.title,
                                  })
                                }
                                title="Show QR Code for Common Audience Link"
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-semibold rounded-lg border border-slate-700 flex items-center space-x-1 transition"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR</span>
                              </button>

                              <a
                                href={commonUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Preview Common Audience Language Selector"
                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>

                              {/* Common Translator Portal Link (password-protected) */}
                              <button
                                type="button"
                                onClick={() => handleCopy(commonTranslatorUrl, `common-trn-${event.id}`)}
                                title={`Copy common translator portal link (password protected): ${commonTranslatorUrl}`}
                                className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold rounded-lg border border-amber-500/30 flex items-center space-x-1.5 transition active:scale-95"
                              >
                                {copiedToken === `common-trn-${event.id}` ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-amber-400" />
                                    <span>Copied Translator Link!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                                    <span>Translator Portal Link</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setCommonQrModal({
                                    isOpen: true,
                                    url: commonTranslatorUrl,
                                    title: `${event.title} — Translator Portal`,
                                  })
                                }
                                title="Show QR Code for Common Translator Portal Link"
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-semibold rounded-lg border border-slate-700 flex items-center space-x-1 transition"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR</span>
                              </button>

                              <a
                                href={commonTranslatorUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open Password-Protected Translator Portal"
                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg border border-slate-700 transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </>
                          );
                        })()}

                        <button
                          onClick={() => openEditModal(event)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 flex items-center space-x-1.5 transition"
                        >
                          <Edit className="w-3.5 h-3.5 text-blue-400" />
                          <span>Edit</span>
                        </button>

                        

                        <button
                          onClick={() => handleDeleteEvent(event.id, event.title)}
                          title="Permanently Delete Event"
                          className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg border border-red-500/20 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Dynamic Language Channels */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        <span>Dynamically Generated Translation Channels ({event.rooms?.length || 0})</span>
                        <button
                          onClick={() => openEditModal(event)}
                          className="text-emerald-400 hover:text-emerald-300 normal-case flex items-center space-x-1 text-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Manage Languages</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {event.rooms?.map((room: any) => {
                          const lang = event.languages?.find((l: any) => l.id === room.event_language_id);
                          const isRoomActive = room.status === 'live' || room.status === 'active';
                          const translatorUrl =
                            typeof window !== 'undefined'
                              ? `${window.location.origin}/translator/room/${room.secure_room_token}`
                              : `/translator/room/${room.secure_room_token}`;

                          const targetLangCode = lang?.language_code || room.language_code || '';
                          const audienceUrl =
                            typeof window !== 'undefined' && event.public_access_token
                              ? `${window.location.origin}/listen/${event.public_access_token}${targetLangCode ? `?lang=${encodeURIComponent(targetLangCode)}` : ''}`
                              : `/listen/${event.public_access_token}${targetLangCode ? `?lang=${encodeURIComponent(targetLangCode)}` : ''}`;

                          return (
                            <div
                              key={room.id}
                              className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                  <Globe className="w-4 h-4 text-emerald-400" />
                                  <span className="text-sm font-bold text-white">
                                    {lang?.language_name || 'Language'}
                                  </span>
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded flex items-center space-x-1.5 transition-all ${
                                    isRoomActive
                                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse'
                                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${isRoomActive ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                                  <span>{isRoomActive ? 'Active' : 'Idle'}</span>
                                </span>
                              </div>

                              <div className="flex items-center justify-between text-xs text-slate-400">
                                <span>Listeners:</span>
                                <strong className={room.active_listener_count > 0 ? "text-emerald-400 font-bold" : "text-slate-200"}>
                                  {room.active_listener_count || 0}
                                </strong>
                              </div>

                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-900">
                                {/* Option 1: Copy Translator Link */}
                                <a
                                  href={translatorUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    handleCopy(translatorUrl, `trn-${room.id}`);
                                    setEvents((prev) =>
                                      prev.map((e) => ({
                                        ...e,
                                        rooms: e.rooms?.map((r: any) =>
                                          r.id === room.id ? { ...r, status: 'live' } : r
                                        ),
                                      }))
                                    );
                                  }}
                                  title={`Copy and open ${lang?.language_name || ''} Translator Link`}
                                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-xs font-semibold flex items-center justify-center space-x-1.5 transition active:scale-95 text-center"
                                >
                                  {copiedToken === `trn-${room.id}` ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                                      <span className="truncate">Copied Translator Link!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5 flex-shrink-0" />
                                      <span className="truncate">Copy Translator Link</span>
                                    </>
                                  )}
                                </a>

                                {/* Option 2: Copy Audience Link */}
                                <a
                                  href={audienceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    handleCopy(audienceUrl, `aud-${room.id}`);
                                  }}
                                  title={`Copy and open ${lang?.language_name || ''} Audience Link`}
                                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 text-xs font-semibold flex items-center justify-center space-x-1.5 transition active:scale-95 text-center"
                                >
                                  {copiedToken === `aud-${room.id}` ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                                      <span className="truncate">Copied Audience Link!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Headphones className="w-3.5 h-3.5 flex-shrink-0" />
                                      <span className="truncate">Copy Audience Link</span>
                                    </>
                                  )}
                                </a>

                                <button
                                  type="button"
                                  onClick={() => openEmailTranslatorModal(event, room, lang)}
                                  title="Email Translator Assignment"
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-400 border border-slate-700 hover:border-emerald-500/30 transition flex items-center justify-center flex-shrink-0"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==========================================================
          TAB 2: TRANSLATORS DIRECTORY & ASSIGNMENTS
          ========================================================== */}
      {activeTab === 'translators' && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">Translators Directory</h2>
              <p className="text-xs text-slate-400">Manage qualified human translators, languages, and assignments</p>
            </div>
            <button
              onClick={() => setIsInviteTranslatorOpen(true)}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Invite Translator</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {translators.map((t) => (
              <div key={t.id} className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-white text-sm">{t.full_name}</div>
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase">
                      {t.status}
                    </span>
                    <button
                      onClick={() => handleDeleteTranslator(t.id, t.full_name)}
                      disabled={deletingTranslatorId === t.id}
                      title={`Delete ${t.full_name}`}
                      className="px-2 py-0.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 border border-slate-800 hover:border-red-500/30 transition flex items-center space-x-1 text-xs disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span className="text-[11px] font-medium">Delete</span>
                    </button>
                  </div>
                </div>
                <div className="text-xs text-slate-400">{t.email}</div>
                <div className="flex items-center space-x-1 text-xs">
                  <span className="text-slate-500">Native Languages:</span>
                  <div className="flex gap-1">
                    {t.native_languages.map((l: string) => (
                      <span key={l} className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px] uppercase">
                        {l}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==========================================================
          TAB 3: SUBSCRIPTION, QUOTAS & INVOICES
          ========================================================== */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {/* Subscription Plans */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <div className="flex items-center space-x-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Subscription Tiers & Event Passes</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">Subscription Plans</h2>
                <p className="text-xs sm:text-sm text-slate-400">Choose the optimal plan for your audience scale, event duration, and translator capacity.</p>
              </div>

              {stats?.planName && (
                <div className="inline-flex items-center space-x-2.5 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs self-start sm:self-auto shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-slate-400 font-medium">Active Subscription:</span>
                  <span className="font-bold text-emerald-400">{stats.planName}</span>
                </div>
              )}
            </div>

            {/* Responsive Subscription Plans Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {plans.map((p) => {
                const activePlanLower = (stats?.planName || '').toLowerCase();
                const isAlwaysFree = p.slug === 'always-free';
                const isCurrent = isAlwaysFree
                  ? activePlanLower.includes('always free')
                  : p.slug === 'free'
                  ? activePlanLower.includes('free') && !activePlanLower.includes('always free')
                  : activePlanLower.includes(p.name.toLowerCase()) || activePlanLower.includes(p.slug.toLowerCase());

                const isFree = p.slug === 'free';
                const isPro = p.slug === 'pro';
                const isProPlus = p.slug === 'pro-plus';
                const isPayAsYouGo = p.slug === 'pay-as-you-go';

                // Pay-as-you-go cost calculation
                const paygExtraMinutes = Math.max(0, paygSelectedMinutes - 120);
                const paygBlocks = Math.ceil(paygExtraMinutes / 30);
                const paygExtraCost = paygBlocks * 250;
                const paygTotalCost = 2500 + paygExtraCost;

                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between transition-all duration-200 relative ${
                      isCurrent
                        ? 'bg-slate-900/90 border-emerald-500/50 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                        : isAlwaysFree
                        ? 'bg-slate-900/70 border-cyan-500/40 hover:border-cyan-500/60 hover:shadow-lg hover:shadow-cyan-500/5'
                        : isProPlus
                        ? 'bg-slate-900/70 border-amber-500/40 hover:border-amber-500/60 hover:shadow-lg hover:shadow-amber-500/5'
                        : isPayAsYouGo
                        ? 'bg-slate-900/70 border-purple-500/40 hover:border-purple-500/60'
                        : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {/* Top Badges */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                            isAlwaysFree
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : isFree
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : isPro
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : isProPlus
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                          }`}
                        >
                          {isAlwaysFree ? 'Unrestricted • Lifetime' : isFree ? 'Free Starter' : isPro ? 'Professional' : isProPlus ? 'Enterprise • Top Scale' : 'Flexible Pass'}
                        </span>

                        {isCurrent && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500 text-slate-950 flex items-center space-x-1 shadow-sm">
                            <Check className="w-3 h-3 stroke-[3]" />
                            <span>Active</span>
                          </span>
                        )}
                      </div>

                      {/* Plan Title & Price */}
                      <div>
                        <h3 className="text-lg font-extrabold text-white tracking-tight">{p.name}</h3>
                        <div className="mt-2 flex items-baseline space-x-1">
                          <span className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                            {isAlwaysFree ? '₹0' : isFree ? 'Free' : isPro ? '₹2,000' : isProPlus ? '₹4,000' : '₹2,500'}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">
                            {isAlwaysFree ? '/ lifetime' : isFree ? '/ 3 months' : isPro ? '/ month' : isProPlus ? '/ month' : '/ event'}
                          </span>
                        </div>
                      </div>

                      {/* Features List */}
                      <div className="border-t border-slate-800/80 pt-4 space-y-2.5 text-xs text-slate-300">
                        {/* Event Duration */}
                        <div className="flex items-start space-x-2">
                          <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-400">Duration: </span>
                            <span className="font-semibold text-white">
                              {isAlwaysFree
                                ? 'Unlimited (No restrictions)'
                                : isFree
                                ? 'Max 60 mins per event'
                                : isPro
                                ? 'Max 120 mins per event'
                                : isProPlus
                                ? 'Unlimited minutes per event'
                                : '120 mins included per event'}
                            </span>
                          </div>
                        </div>

                        {/* Audience Limit */}
                        <div className="flex items-start space-x-2">
                          <Users className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-400">Audience Limit: </span>
                            <strong className="font-bold text-white">
                              {isAlwaysFree ? 'Unlimited' : isFree ? '50 members' : isPro ? '100 members' : '1,000 members'}
                            </strong>
                            <span className="text-slate-400"> per event</span>
                          </div>
                        </div>

                        {/* Translators Limit */}
                        <div className="flex items-start space-x-2">
                          <Mic className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-400">Translators: </span>
                            <strong className="font-bold text-white">
                              {isAlwaysFree ? 'Unlimited' : isFree ? 'Max 2' : isPro ? 'Max 5' : 'Max 10'}
                            </strong>
                            <span className="text-slate-400"> translators</span>
                          </div>
                        </div>

                        {/* Languages / Event Limits */}
                        <div className="flex items-start space-x-2">
                          <Globe className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-400">Languages: </span>
                            <span className="font-semibold text-white">
                              {isAlwaysFree ? 'Unlimited languages' : isFree ? 'Max 2 languages' : 'Multiple languages'}
                            </span>
                          </div>
                        </div>

                        {/* Events Quota */}
                        <div className="flex items-start space-x-2">
                          <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-400">Events: </span>
                            <span className="font-semibold text-white">
                              {isFree ? 'Max 2 events allowed' : isPayAsYouGo ? '1 event per pass' : 'Unlimited events'}
                            </span>
                          </div>
                        </div>

                        {/* Pro Plus Support Message Callout */}
                        {isProPlus && (
                          <div className="mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] leading-relaxed flex items-start space-x-2">
                            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                            <span>Contact Support for higher audience limits.</span>
                          </div>
                        )}

                        {/* Pay-as-you-Go Additional Duration Pricing & Calculator */}
                        {isPayAsYouGo && (
                          <div className="mt-3 p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-[11px] space-y-2.5">
                            <div className="font-semibold text-purple-300 flex items-center space-x-1.5">
                              <Calculator className="w-3.5 h-3.5" />
                              <span>Additional Duration Pricing</span>
                            </div>
                            <p className="text-slate-300 text-[11px] leading-relaxed">
                              ₹250 for every additional 30 minutes beyond 120 mins.
                            </p>

                            <div className="border-t border-purple-500/20 pt-2 space-y-1.5">
                              <label className="text-slate-400 text-[10px] uppercase font-bold block">
                                Calculate Event Duration:
                              </label>
                              <select
                                value={paygSelectedMinutes}
                                onChange={(e) => setPaygSelectedMinutes(parseInt(e.target.value, 10))}
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg py-1.5 px-2 text-xs text-white focus:outline-none focus:border-purple-400"
                              >
                                <option value={120}>120 mins (2 hrs) — Included</option>
                                <option value={150}>150 mins (2.5 hrs) — +30 mins</option>
                                <option value={180}>180 mins (3 hrs) — +60 mins</option>
                                <option value={210}>210 mins (3.5 hrs) — +90 mins</option>
                                <option value={240}>240 mins (4 hrs) — +120 mins</option>
                                <option value={300}>300 mins (5 hrs) — +180 mins</option>
                                <option value={360}>360 mins (6 hrs) — +240 mins</option>
                              </select>

                              <div className="bg-slate-950/80 p-2 rounded-lg border border-purple-500/20 text-xs flex items-center justify-between font-mono">
                                <span className="text-slate-400">Total Cost:</span>
                                <span className="font-bold text-purple-300 text-sm">₹{paygTotalCost.toLocaleString('en-IN')}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-5 mt-4 border-t border-slate-800">
                      <button
                        onClick={() => handleUpgradePlan(p.slug)}
                        disabled={isCurrent || isAlwaysFree}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 ${
                          isCurrent
                            ? 'bg-slate-800/80 text-slate-400 border border-slate-700/80 cursor-default'
                            : isAlwaysFree
                            ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 cursor-not-allowed'
                            : isProPlus
                            ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-lg shadow-amber-500/20'
                            : isPayAsYouGo
                            ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20'
                            : isPro
                            ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                            : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                        }`}
                      >
                        {isCurrent ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Current Plan</span>
                          </>
                        ) : isAlwaysFree ? (
                          <span>Super Admin Assigned</span>
                        ) : isFree ? (
                          <span>Select Free Plan</span>
                        ) : isPro ? (
                          <span>Upgrade to Pro</span>
                        ) : isProPlus ? (
                          <span>Upgrade to Pro Plus</span>
                        ) : (
                          <span>Select Pay-as-you-Go</span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Invoices */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white tracking-tight flex items-center space-x-2">
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>Billing Invoices & Receipts</span>
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800 pb-2">
                  <tr>
                    <th className="py-2">Invoice ID</th>
                    <th>Date</th>
                    <th>Reason</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 font-mono text-emerald-400">{inv.id}</td>
                      <td className="text-slate-300">{new Date(inv.created_at).toLocaleDateString()}</td>
                      <td className="text-slate-200">{inv.billing_reason}</td>
                      <td className="font-bold text-white">
                        {inv.currency === 'INR' || !inv.currency ? `₹${(inv.amount_cents / 100).toLocaleString('en-IN')}` : `$${(inv.amount_cents / 100).toFixed(2)}`}
                      </td>
                      <td>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 uppercase font-mono text-[10px]">
                          {inv.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================================
          TAB 4: MANAGE ORGANIZATION
          ========================================================== */}
      {activeTab === 'organization' && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 max-w-xl space-y-6">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Organization Settings</h2>
            <p className="text-xs text-slate-400">Configure your tenant profile, branding, and access slug</p>
          </div>

          <form onSubmit={handleSaveOrganization} className="space-y-4">
            {/* Organization Logo in Settings */}
            <div className="space-y-2 p-4 rounded-xl bg-slate-950/80 border border-slate-800">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span className="flex items-center space-x-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Official Organization Logo</span>
                </span>
                <span className="text-[11px] text-slate-500">PNG, JPG, WebP (Max 5MB)</span>
              </label>

              <div className="flex items-center space-x-3 pt-1">
                {orgLogoPreview ? (
                  <div className="w-14 h-14 rounded-xl border border-emerald-500/40 bg-slate-900 p-1 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-md">
                    <img
                      src={orgLogoPreview}
                      alt="Organization logo preview"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-xl border border-dashed border-slate-700 bg-slate-900/50 flex flex-col items-center justify-center text-slate-500 flex-shrink-0">
                    <ImageIcon className="w-5 h-5 text-slate-600 mb-0.5" />
                    <span className="text-[9px]">No logo</span>
                  </div>
                )}

                <div className="space-y-1.5 flex-1">
                  <input
                    ref={orgLogoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    className="hidden"
                    id="admin-org-logo-upload"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 5 * 1024 * 1024) {
                        alert('Logo image must be under 5MB');
                        return;
                      }
                      setIsUploadingOrgLogo(true);
                      try {
                        const fd = new FormData();
                        fd.append('logo', file);
                        if (orgData?.id) fd.append('orgId', orgData.id);
                        let res = await fetch('/api/organization/logo', {
                          method: 'POST',
                          body: fd,
                        });
                        if (!res.ok) {
                          res = await fetch('/api/admin/organizations/logo', {
                            method: 'POST',
                            body: fd,
                          });
                        }
                        const data = await res.json();
                        if (data.success && data.logo_url) {
                          setOrgLogoUrl(data.logo_url);
                          setOrgLogoPreview(data.logo_url);
                          setOrgData((prev: any) => ({ ...prev, logo_url: data.logo_url }));
                          alert('Logo uploaded successfully!');
                        } else {
                          alert(data.error || 'Failed to upload logo');
                        }
                      } catch (err: any) {
                        alert(err.message || 'Error uploading logo');
                      } finally {
                        setIsUploadingOrgLogo(false);
                      }
                    }}
                  />
                  <label
                    htmlFor="admin-org-logo-upload"
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 cursor-pointer transition shadow-sm"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isUploadingOrgLogo ? 'Uploading...' : orgLogoPreview ? 'Change Logo' : 'Upload Logo'}</span>
                  </label>
                  <p className="text-[11px] text-slate-400">
                    This logo appears dynamically on the translator booth and public audience listening links.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Organization Name</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Tenant Slug</label>
              <input
                type="text"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl transition"
            >
              Save Organization
            </button>
          </form>
        </div>
      )}

      {/* Recent System Activity */}
      {activityLogs.length > 0 && (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-300 uppercase tracking-wider">
            Recent System Activity
          </h2>
          <div className="space-y-2">
            {activityLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs py-2 border-b border-slate-800/60 last:border-0"
              >
                <div className="flex items-center space-x-3">
                  <span className="font-mono text-emerald-400 font-semibold">{log.event_type}</span>
                  <span className="text-slate-300">{log.description}</span>
                </div>
                <span className="text-slate-500">{new Date(log.created_at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      

      {/* Create Event Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Create New Event</h3>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Event Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Global Innovation Summit 2026"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Description</label>
                <textarea
                  rows={2}
                  placeholder="Keynote presentations and multi-lingual technical panels"
                  value={newEventDesc}
                  onChange={(e) => setNewEventDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Audio Channel Mode Toggle (Mono Default / Stereo) */}
              <div className="flex items-center justify-between p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
                <div className="pr-4">
                  <div className="text-xs font-semibold text-slate-200 flex items-center space-x-2">
                    <span>Audio Channel Mode</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      {newEventUseMono ? 'Mono (Default · Bandwidth Saver)' : 'Stereo (Full Audio)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Mono optimizes human speech translation and saves ~50% network bandwidth across both translators and audience members. Toggle off to use regular stereo.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={newEventUseMono}
                    onChange={(e) => setNewEventUseMono(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {/* Event-Specific Translator Default Password */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Translator Access Password</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">Optional · Auto-generated if blank</span>
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to auto-generate (e.g. VNX-A1B2C3)"
                  value={newEventTranslatorPassword}
                  onChange={(e) => setNewEventTranslatorPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-500">
                  Required when translators open the booth link anonymously without an Admin session.
                </p>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Dynamic Translation Languages * (Select at least 1)</span>
                  <span className="text-[10px] font-mono text-emerald-400">{selectedLanguages.length} selected</span>
                </label>

                <select
                  defaultValue=""
                  onChange={(e) => {
                    const code = e.target.value;
                    if (!code) return;
                    const found = COMMON_LANGUAGES.find((l) => l.code === code);
                    if (found && !selectedLanguages.some((l) => l.code === found.code)) {
                      setSelectedLanguages([...selectedLanguages, found]);
                    }
                    e.target.value = '';
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 transition"
                >
                  <option value="">+ Select a language to add...</option>
                  <optgroup label="Indian Languages">
                    {INDIAN_LANGUAGES.map((lang) => (
                      <option
                        key={lang.code}
                        value={lang.code}
                        disabled={selectedLanguages.some((l) => l.code === lang.code)}
                      >
                        {lang.name} ({lang.code.toUpperCase()})
                        {selectedLanguages.some((l) => l.code === lang.code) ? ' ✓' : ''}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="International Languages">
                    {INTERNATIONAL_LANGUAGES.map((lang) => (
                      <option
                        key={lang.code}
                        value={lang.code}
                        disabled={selectedLanguages.some((l) => l.code === lang.code)}
                      >
                        {lang.name} ({lang.code.toUpperCase()})
                        {selectedLanguages.some((l) => l.code === lang.code) ? ' ✓' : ''}
                      </option>
                    ))}
                  </optgroup>
                </select>

                {/* Selected Languages Chips */}
                {selectedLanguages.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {selectedLanguages.map((lang) => (
                      <span
                        key={lang.code}
                        className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs font-medium text-emerald-200"
                      >
                        <span>{lang.name}</span>
                        <span className="text-[10px] font-mono uppercase text-emerald-400/80">{lang.code}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleLanguage(lang)}
                          className="text-emerald-300/70 hover:text-white ml-0.5 transition"
                          title={`Remove ${lang.name}`}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-400">
                    Please pick at least one language from the dropdown above.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingEvent || selectedLanguages.length === 0}
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition"
                >
                  {creatingEvent ? 'Creating Dynamic Rooms...' : 'Create Event & Rooms'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Event & Manage Languages Modal */}
      {editingEvent && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Edit Event & Manage Languages</h3>
              <button
                onClick={() => setEditingEvent(null)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEditEvent} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Event Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Event Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="live">Live</option>
                  <option value="ended">Ended</option>
                </select>
              </div>

              {/* Audio Channel Mode Toggle (Mono Default / Stereo) */}
              <div className="flex items-center justify-between p-3.5 bg-slate-950 border border-slate-800 rounded-xl">
                <div className="pr-4">
                  <div className="text-xs font-semibold text-slate-200 flex items-center space-x-2">
                    <span>Audio Channel Mode</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      {editUseMono ? 'Mono (Default · Bandwidth Saver)' : 'Stereo (Full Audio)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Mono optimizes human speech translation and cuts bandwidth by ~50% across translators and audience members. Toggle off to use regular stereo mode.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={editUseMono}
                    onChange={(e) => setEditUseMono(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {/* Event-Specific Translator Default Password */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Translator Access Password</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">Min 4 chars · Blank resets to default</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. VNX-A1B2C3"
                  value={editTranslatorPassword}
                  onChange={(e) => setEditTranslatorPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-500">
                  Used when translators access this event&apos;s broadcast link anonymously.
                </p>
              </div>

              {/* Dynamic Languages in this Event */}
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300">
                    Translation Channels ({editingEvent.languages?.length || 0})
                  </label>
                  {(() => {
                    const trnPath = buildCommonTranslatorPath(editingEvent);
                    const trnUrl = typeof window !== 'undefined' ? `${window.location.origin}${trnPath}` : trnPath;
                    return (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(trnUrl, `modal-trn-${editingEvent.id}`)}
                          title={`Copy common translator portal link (password protected): ${trnUrl}`}
                          className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[11px] font-semibold rounded-lg border border-amber-500/30 flex items-center space-x-1 transition"
                        >
                          {copiedToken === `modal-trn-${editingEvent.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-amber-400" />
                              <span>Copied Translator Link!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-amber-400" />
                              <span>Copy Translator Portal Link</span>
                            </>
                          )}
                        </button>
                        <a
                          href={trnUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open Common Translator Portal"
                          className="p-1 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg border border-slate-700 transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    );
                  })()}
                </div>
                <div className="space-y-2">
                  {editingEvent.languages?.map((lang: any) => (
                    <div
                      key={lang.id}
                      className="flex items-center justify-between bg-slate-950 p-2.5 rounded-xl border border-slate-800 text-xs"
                    >
                      <div className="flex items-center space-x-2">
                        <Globe className="w-4 h-4 text-emerald-400" />
                        <span className="text-white font-bold">{lang.language_name}</span>
                        <span className="font-mono text-slate-500 uppercase">({lang.language_code})</span>
                      </div>
                      <button
                        type="button"
                        disabled={removingLanguageId === lang.id}
                        onClick={() => handleRemoveLanguageFromEvent(lang.id)}
                        className="text-red-400 hover:text-red-300 p-1 disabled:opacity-50"
                        title="Remove language channel"
                      >
                        {removingLanguageId === lang.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add Language via Dropdown */}
                <div className="pt-2 space-y-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const code = e.target.value;
                      if (!code) return;
                      const found = COMMON_LANGUAGES.find((l) => l.code === code);
                      if (found) {
                        setNewLangName(found.name);
                        setNewLangCode(found.code);
                      }
                      e.target.value = '';
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">Quick pick a language (Indian &amp; International)...</option>
                    <optgroup label="Indian Languages">
                      {INDIAN_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.name} ({lang.code.toUpperCase()})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="International Languages">
                      {INTERNATIONAL_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.name} ({lang.code.toUpperCase()})
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  {editLanguageError && (
                    <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center space-x-2 text-red-300 text-xs">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{editLanguageError}</span>
                    </div>
                  )}
                  {editLanguageSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center space-x-2 text-emerald-300 text-xs">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{editLanguageSuccess}</span>
                    </div>
                  )}

                  {/* Add New Language Input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Lang (e.g. Malayalam)"
                      value={newLangName}
                      onChange={(e) => {
                        setNewLangName(e.target.value);
                        if (editLanguageError) setEditLanguageError(null);
                      }}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      placeholder="Code (e.g. ml)"
                      value={newLangCode}
                      onChange={(e) => {
                        setNewLangCode(e.target.value);
                        if (editLanguageError) setEditLanguageError(null);
                      }}
                      className="w-24 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={isAddingLanguage || !newLangName.trim() || !newLangCode.trim()}
                      onClick={handleAddLanguageToEvent}
                      className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center space-x-1 whitespace-nowrap"
                    >
                      {isAddingLanguage ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Adding...</span>
                        </>
                      ) : (
                        <span>+ Add</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Translator Modal */}
      {isInviteTranslatorOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Invite Human Translator</h3>
              <button
                onClick={() => setIsInviteTranslatorOpen(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleInviteTranslator} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Maria Gonzalez"
                  value={translatorName}
                  onChange={(e) => setTranslatorName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="translator@events.com"
                  value={translatorEmail}
                  onChange={(e) => setTranslatorEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Languages (comma separated)</label>
                <input
                  type="text"
                  placeholder="es, en, fr"
                  value={translatorLangs}
                  onChange={(e) => setTranslatorLangs(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsInviteTranslatorOpen(false)}
                  className="px-3 py-1.5 bg-slate-800 text-slate-300 font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl"
                >
                  Add Translator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Translator Assignment Modal */}
      {emailModal.isOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Email Translator Assignment</h3>
                  <p className="text-[11px] text-slate-400">
                    Dispatch live booth link for {emailModal.language?.language_name || 'Channel'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEmailModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {emailModal.successMessage && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{emailModal.successMessage}</span>
              </div>
            )}

            {emailModal.errorMessage && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{emailModal.errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSendTranslatorEmail} className="space-y-4 text-xs">
              <div className="p-3 bg-slate-950 border border-slate-800/80 rounded-xl space-y-1.5 text-slate-400">
                <div className="flex justify-between">
                  <span className="text-slate-500">Event:</span>
                  <span className="font-semibold text-slate-200">{emailModal.event?.title}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Language:</span>
                  <span className="font-semibold text-emerald-400">
                    {emailModal.language?.language_name} ({emailModal.language?.language_code?.toUpperCase()})
                  </span>
                </div>
                {emailModal.event?.scheduled_start && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Scheduled:</span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {new Date(emailModal.event.scheduled_start).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {/* Quick Select from Directory */}
              {translators.length > 0 && (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Choose from Translators Directory</label>
                  <select
                    onChange={(e) => {
                      const selected = translators.find((t) => t.id === e.target.value);
                      if (selected) {
                        setEmailModal((prev) => ({
                          ...prev,
                          recipientEmail: selected.email,
                          recipientName: selected.full_name,
                        }));
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                    defaultValue=""
                  >
                    <option value="" disabled>-- Select a registered translator --</option>
                    {translators.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.email}) [{t.native_languages?.join(', ')}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Translator Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Maria Gonzalez"
                  value={emailModal.recipientName}
                  onChange={(e) =>
                    setEmailModal((prev) => ({ ...prev, recipientName: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Translator Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="translator@domain.com"
                  value={emailModal.recipientEmail}
                  onChange={(e) =>
                    setEmailModal((prev) => ({ ...prev, recipientEmail: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Direct Booth Access Link */}
              {emailModal.room?.secure_room_token && (
                <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-300">Direct Booth Invite Link:</span>
                    <button
                      type="button"
                      onClick={() => {
                        const boothLink = `${window.location.origin}/translator/room/${emailModal.room?.secure_room_token}`;
                        handleCopy(boothLink, `modal-booth-${emailModal.room?.id}`);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1.5 transition text-[11px]"
                    >
                      {copiedToken === `modal-booth-${emailModal.room?.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-semibold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="font-mono text-[11px] text-slate-400 break-all bg-slate-900/90 p-2 rounded-lg border border-slate-800/80 select-all">
                    {typeof window !== 'undefined' ? `${window.location.origin}/translator/room/${emailModal.room?.secure_room_token}` : `/translator/room/${emailModal.room?.secure_room_token}`}
                  </p>
                  {(emailModal.event?.translator_password || emailModal.event?.translatorPassword) && (() => {
                    const modalPass = emailModal.event.translator_password || emailModal.event.translatorPassword;
                    return (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                        <div className="flex items-center space-x-1.5 text-[11px]">
                          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                          <span className="text-slate-400">Translator Password:</span>
                          <span className="font-mono font-bold text-amber-300 select-all">{modalPass}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(modalPass, `modal-pass-${emailModal.event?.id}`)}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1 transition text-[11px]"
                        >
                          {copiedToken === `modal-pass-${emailModal.event?.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-slate-400" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEmailModal((prev) => ({ ...prev, isOpen: false }))}
                  disabled={emailModal.loading}
                  className="px-3 py-1.5 bg-slate-800 text-slate-300 font-semibold rounded-xl hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailModal.loading || !emailModal.recipientEmail.trim()}
                  className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center space-x-1.5 transition"
                >
                  {emailModal.loading ? (
                    <span>Sending...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Assignment Email</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <QRCodeModal
        isOpen={commonQrModal.isOpen}
        onClose={() => setCommonQrModal((prev) => ({ ...prev, isOpen: false }))}
        url={commonQrModal.url}
        title={commonQrModal.title}
      />
    </div>
  );
}
