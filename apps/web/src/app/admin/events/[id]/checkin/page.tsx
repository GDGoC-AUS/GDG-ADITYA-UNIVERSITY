'use client';

import { use, useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import GlideSelect from '@/components/react-bits/GlideSelect';
import {
  fetchCheckInStats,
  fetchCheckInAttendees,
  fetchCheckInRecent,
  scanCheckInTicket,
  manualCheckInTicket,
  getSessionToken
} from '@/lib/api';

interface CheckInStats {
  eventId: string;
  eventTitle: string;
  capacity: number | null;
  totalRegistrations: number;
  confirmedRegistrations: number;
  totalTicketsIssued: number;
  totalCheckedIn: number;
  pendingCheckIns: number;
  checkInRate: number;
  capacityOccupancyRate: number | null;
  scansInLastHour: number;
}

interface AttendeeItem {
  registrationId: string;
  registrationNumber: string;
  registrationStatus: string;
  user: {
    id: string;
    name: string;
    email: string;
    profilePhoto: string | null;
  };
  team: {
    id: string;
    name: string;
  } | null;
  ticket: {
    id: string;
    ticketNumber: string;
    status: string;
    issuedAt: string;
  } | null;
  checkIn: {
    id: string;
    scannedAt: string;
    deviceInfo: string | null;
    scannedBy: {
      id: string;
      name: string;
      email: string;
    };
  } | null;
  isCheckedIn: boolean;
}

interface RecentScanItem {
  id: string;
  scannedAt: string;
  deviceInfo: string | null;
  sessionInfo: string | null;
  scannedBy: {
    id: string;
    name: string;
    email: string;
  };
  ticket: {
    id: string;
    ticketNumber: string;
    status: string;
    registrationNumber: string;
    attendee: {
      id: string;
      name: string;
      email: string;
    };
    team: {
      id: string;
      name: string;
    } | null;
  };
}

export default function EventCheckInPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  // Active Tab: 'scanner' | 'attendees' | 'recent'
  const [activeTab, setActiveTab] = useState<'scanner' | 'attendees' | 'recent'>('scanner');

  // Stats
  const [stats, setStats] = useState<CheckInStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  // Scanner & Input State
  const [inputCode, setInputCode] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [lastScanResult, setLastScanResult] = useState<{
    status: 'SUCCESS' | 'DUPLICATE' | 'ERROR';
    message: string;
    attendeeName?: string;
    attendeeEmail?: string;
    ticketNumber?: string;
    teamName?: string;
    scannedAt?: string;
    scannedBy?: string;
  } | null>(null);

  // Camera State
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanningRef = useRef(false);
  const processingRef = useRef(false);

  // Attendees State
  const [attendees, setAttendees] = useState<AttendeeItem[]>([]);
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Manual Check-in Modal State
  const [selectedAttendeeForCheckIn, setSelectedAttendeeForCheckIn] = useState<AttendeeItem | null>(
    null
  );
  const [manualReason, setManualReason] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);

  // Recent Scans State
  const [recentScans, setRecentScans] = useState<RecentScanItem[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentError, setRecentError] = useState('');

  // Notifications
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const data = await fetchCheckInStats(id, getSessionToken());
      setStats(data as CheckInStats);
      setStatsError('');
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Failed to load event statistics.');
    } finally {
      setStatsLoading(false);
    }
  }, [id]);

  const loadAttendees = useCallback(async () => {
    setAttendeesLoading(true);
    try {
      const data = await fetchCheckInAttendees(
        id,
        { search: searchQuery, status: statusFilter, page, limit: 50 },
        getSessionToken()
      );
      setAttendees((data as { attendees: AttendeeItem[] }).attendees || []);
      setTotalPages((data as { totalPages: number }).totalPages || 1);
    } catch (err) {
      setNotification({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to load attendees.'
      });
    } finally {
      setAttendeesLoading(false);
    }
  }, [id, searchQuery, statusFilter, page]);

  const loadRecentScans = useCallback(async () => {
    setRecentLoading(true);
    try {
      const data = await fetchCheckInRecent(id, 25, getSessionToken());
      setRecentScans((data as RecentScanItem[]) || []);
      setRecentError('');
    } catch (err) {
      setRecentError(err instanceof Error ? err.message : 'Failed to load recent check-ins.');
    } finally {
      setRecentLoading(false);
    }
  }, [id]);

  // Initial load + auto-refresh stats every 30 seconds
  useEffect(() => {
    void loadStats();
    const interval = setInterval(() => void loadStats(), 30000);
    return () => clearInterval(interval);
  }, [loadStats]);

  useEffect(() => {
    if (activeTab === 'attendees') {
      void loadAttendees();
    } else if (activeTab === 'recent') {
      void loadRecentScans();
    }
  }, [activeTab, loadAttendees, loadRecentScans]);

  // Auto-refresh recent scans every 15s when on live feed tab
  useEffect(() => {
    if (activeTab !== 'recent') return;
    const interval = setInterval(() => void loadRecentScans(), 15000);
    return () => clearInterval(interval);
  }, [activeTab, loadRecentScans]);

  useEffect(() => {
    if (activeTab !== 'scanner' && streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      scanningRef.current = false;
      setCameraActive(false);
    }
  }, [activeTab]);

  // Handle Camera Scanning
  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Unable to access camera. Please allow camera permissions.'
      );
      setCameraActive(false);
    }
  };

  // The video element is mounted only after cameraActive becomes true.
  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video
      .play()
      .then(() => {
        if (streamRef.current) {
          scanningRef.current = true;
          initiateBarcodeDetection();
        }
      })
      .catch(() => setCameraError('Camera playback failed. Use ticket number input instead.'));
  }, [cameraActive]);

  const stopCamera = () => {
    scanningRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const initiateBarcodeDetection = () => {
    if (!('BarcodeDetector' in window)) {
      setCameraError(
        'This browser does not support QR scanning. Enter the ticket number or paste a token below.'
      );
      return; // Fallback to manual entry if browser doesn't have native BarcodeDetector
    }

    const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });

    const checkFrame = async () => {
      if (!scanningRef.current || !videoRef.current || videoRef.current.readyState < 2) {
        if (scanningRef.current) requestAnimationFrame(checkFrame);
        return;
      }

      try {
        const barcodes = await detector.detect(videoRef.current);
        if (barcodes.length > 0 && barcodes[0].rawValue) {
          const rawValue = barcodes[0].rawValue.trim();
          handleProcessCode(rawValue);
          // Pause detection momentarily to prevent double triggers
          await new Promise((r) => setTimeout(r, 1800));
        }
      } catch {
        // Continue loop
      }

      if (scanningRef.current) {
        requestAnimationFrame(checkFrame);
      }
    };

    requestAnimationFrame(checkFrame);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Process code from QR scan or text input
  const handleProcessCode = async (code: string) => {
    if (!code || processingRef.current) return;
    processingRef.current = true;
    setScanLoading(true);
    setLastScanResult(null);
    setNotification(null);

    const isQrToken = /^[a-f0-9]{64}$/i.test(code); // 32-byte hex token
    const payload = isQrToken
      ? { qrToken: code, deviceInfo: 'Web QR Scanner' }
      : { ticketNumber: code, deviceInfo: 'Web Ticket Input' };

    try {
      const res = (await scanCheckInTicket(id, payload, getSessionToken())) as any;
      setLastScanResult({
        status: 'SUCCESS',
        message: res.message || 'Check-in confirmed!',
        attendeeName: res.ticket?.registration?.user?.name || 'Attendee',
        attendeeEmail: res.ticket?.registration?.user?.email,
        ticketNumber: res.ticket?.ticketNumber,
        teamName: res.ticket?.registration?.team?.name,
        scannedAt: new Date().toLocaleTimeString()
      });
      setInputCode('');
      void loadStats();
      if (activeTab === 'recent') void loadRecentScans();
    } catch (cause: any) {
      if (cause?.code === 'ALREADY_CHECKED_IN' || cause?.message?.includes('already checked in')) {
        const checkInInfo = cause.checkIn;
        const scannedAt = checkInInfo?.scannedAt
          ? new Date(checkInInfo.scannedAt).toLocaleString()
          : 'earlier';
        const scannerName = checkInInfo?.scannedBy?.name || 'Organizer';

        setLastScanResult({
          status: 'DUPLICATE',
          message: cause.message || 'Ticket is already checked in.',
          ticketNumber: cause.ticketNumber,
          scannedAt,
          scannedBy: scannerName
        });
      } else {
        setLastScanResult({
          status: 'ERROR',
          message: cause instanceof Error ? cause.message : 'Invalid ticket or check-in error.'
        });
      }
    } finally {
      processingRef.current = false;
      setScanLoading(false);
    }
  };

  // Process Manual Check-in
  const handleManualCheckInSubmit = async () => {
    if (!selectedAttendeeForCheckIn?.ticket?.id) return;
    setManualSubmitting(true);
    try {
      await manualCheckInTicket(
        id,
        {
          ticketId: selectedAttendeeForCheckIn.ticket.id,
          reason: manualReason || 'Manual organizer check-in',
          deviceInfo: 'Admin Directory'
        },
        getSessionToken()
      );

      setNotification({
        type: 'success',
        message: `Successfully checked in ${selectedAttendeeForCheckIn.user.name} (${selectedAttendeeForCheckIn.ticket.ticketNumber})`
      });
      setSelectedAttendeeForCheckIn(null);
      setManualReason('');
      void loadStats();
      void loadAttendees();
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err instanceof Error ? err.message : 'Manual check-in failed.'
      });
    } finally {
      setManualSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <Link
            href={`/admin/events/${id}`}
            className="text-xs text-zinc-400 hover:text-white transition flex items-center gap-1 mb-1"
          >
            ← Back to Event Details
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Event-Day Check-In & Operations
            </h1>
            <span className="bg-emerald-500/10 text-emerald-400 text-xs px-2.5 py-0.5 rounded-full font-medium border border-emerald-500/20">
              Live Operations
            </span>
          </div>
          {stats?.eventTitle && <p className="text-sm text-zinc-400 mt-0.5">{stats.eventTitle}</p>}
        </div>

        {/* Action Tabs */}
        <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('scanner')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
              activeTab === 'scanner'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            📷 QR Scanner & Scan
          </button>
          <button
            onClick={() => setActiveTab('attendees')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
              activeTab === 'attendees'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            👥 Attendee Directory
          </button>
          <button
            onClick={() => setActiveTab('recent')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition ${
              activeTab === 'recent'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            ⚡ Live Activity Feed
          </button>
        </div>
      </div>

      {/* Global Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-lg text-sm flex items-center justify-between border ${
            notification.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-800/50 text-emerald-300'
              : 'bg-red-950/40 border-red-800/50 text-red-300'
          }`}
        >
          <span>{notification.message}</span>
          <button
            onClick={() => setNotification(null)}
            className="text-zinc-400 hover:text-white text-xs ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {statsError && (
        <div
          role="alert"
          className="rounded-lg border border-red-800 bg-red-950/40 p-3 text-sm text-red-200"
        >
          Statistics unavailable: {statsError}{' '}
          <button onClick={() => void loadStats()} className="underline">
            Retry
          </button>
        </div>
      )}

      {/* Operations Statistics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-zinc-400 block font-medium">Tickets Issued</span>
          <span className="text-2xl font-bold text-white mt-1 block">
            {statsLoading ? '—' : (stats?.totalTicketsIssued ?? 0)}
          </span>
          <span className="text-[10px] text-zinc-500">All passes issued, including cancelled</span>
        </div>

        <div className="bg-zinc-900/80 border border-emerald-800/30 rounded-xl p-4">
          <span className="text-xs text-emerald-400 block font-medium">Checked In</span>
          <span className="text-2xl font-bold text-emerald-300 mt-1 block">
            {statsLoading ? '—' : (stats?.totalCheckedIn ?? 0)}
          </span>
          <span className="text-[10px] text-zinc-500">Verified at venue</span>
        </div>

        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-amber-400 block font-medium">Pending Entry</span>
          <span className="text-2xl font-bold text-amber-300 mt-1 block">
            {statsLoading ? '—' : (stats?.pendingCheckIns ?? 0)}
          </span>
          <span className="text-[10px] text-zinc-500">Awaiting arrival</span>
        </div>

        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4">
          <span className="text-xs text-blue-400 block font-medium">Check-In Rate</span>
          <span className="text-2xl font-bold text-blue-300 mt-1 block">
            {statsLoading ? '—' : `${stats?.checkInRate ?? 0}%`}
          </span>
          <span className="text-[10px] text-zinc-500">Of issued tickets</span>
        </div>

        <div className="bg-zinc-900/80 border border-zinc-800 rounded-xl p-4 col-span-2 md:col-span-1">
          <span className="text-xs text-purple-400 block font-medium">Scans in Last Hour</span>
          <span className="text-2xl font-bold text-purple-300 mt-1 block">
            {statsLoading ? '—' : (stats?.scansInLastHour ?? 0)}
          </span>
          <span className="text-[10px] text-zinc-500">Live gate throughput</span>
        </div>
      </div>

      {/* TAB 1: SCANNER & INSTANT CHECK-IN */}
      {activeTab === 'scanner' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Column: Scanner Viewfinder & Input */}
          <div className="md:col-span-7 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-white text-base">QR Scanner & Manual Entry</h2>
                {!cameraActive ? (
                  <button
                    onClick={() => void startCamera()}
                    className="bg-blue-600 hover:bg-blue-500 text-white text-xs px-3 py-1.5 rounded-lg transition font-medium"
                  >
                    Start Camera Scanner
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="bg-red-600/20 text-red-400 border border-red-500/30 text-xs px-3 py-1.5 rounded-lg transition font-medium hover:bg-red-600/30"
                  >
                    Stop Camera
                  </button>
                )}
              </div>

              {/* Camera Video Viewfinder */}
              {cameraActive && (
                <div className="relative rounded-lg overflow-hidden bg-black aspect-video border border-zinc-700 flex items-center justify-center">
                  <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
                  <div className="absolute inset-0 border-2 border-emerald-500/50 m-12 rounded-xl pointer-events-none animate-pulse flex items-center justify-center">
                    <span className="bg-black/60 text-emerald-400 text-[10px] px-2 py-1 rounded">
                      Align QR code within frame
                    </span>
                  </div>
                </div>
              )}

              {cameraError && (
                <div className="p-3 rounded-lg bg-red-950/40 border border-red-800 text-xs text-red-300">
                  {cameraError}
                </div>
              )}

              {/* Barcode Gun / Manual Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleProcessCode(inputCode.trim());
                }}
                className="space-y-3 pt-2"
              >
                <label className="text-xs text-zinc-400 block font-medium">
                  Barcode Scanner Gun / Ticket Number / Token Paste
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    placeholder="Scan barcode or enter e.g. TKT-HACK-XXXX..."
                    className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={scanLoading || !inputCode.trim()}
                    className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm px-5 py-2 rounded-lg font-medium transition"
                  >
                    {scanLoading ? 'Checking…' : 'Check In'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Column: Scan Result Card Feedback */}
          <div className="md:col-span-5 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 min-h-[320px] flex flex-col justify-center">
              {!lastScanResult ? (
                <div className="text-center py-10 space-y-2 text-zinc-500">
                  <span className="text-4xl block">🎟️</span>
                  <p className="text-sm font-medium text-zinc-400">Ready to Scan</p>
                  <p className="text-xs max-w-xs mx-auto">
                    Point the camera at an attendee&apos;s ticket QR code or type their ticket
                    number to verify entry.
                  </p>
                </div>
              ) : lastScanResult.status === 'SUCCESS' ? (
                <div className="space-y-4 bg-emerald-950/30 border border-emerald-800/60 p-5 rounded-xl text-emerald-200">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">✅</span>
                    <div>
                      <h3 className="font-bold text-lg text-emerald-300">
                        Checked In Successfully
                      </h3>
                      <p className="text-xs text-emerald-400/80">{lastScanResult.scannedAt}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-emerald-800/40 pt-3 text-sm">
                    <div>
                      <span className="text-xs text-emerald-400/70 block">Attendee Name</span>
                      <span className="font-semibold text-white text-base">
                        {lastScanResult.attendeeName}
                      </span>
                    </div>
                    {lastScanResult.attendeeEmail && (
                      <div>
                        <span className="text-xs text-emerald-400/70 block">Email</span>
                        <span className="text-zinc-300">{lastScanResult.attendeeEmail}</span>
                      </div>
                    )}
                    {lastScanResult.ticketNumber && (
                      <div>
                        <span className="text-xs text-emerald-400/70 block">Ticket Number</span>
                        <span className="font-mono text-xs bg-emerald-900/60 px-2 py-0.5 rounded text-emerald-200">
                          {lastScanResult.ticketNumber}
                        </span>
                      </div>
                    )}
                    {lastScanResult.teamName && (
                      <div>
                        <span className="text-xs text-emerald-400/70 block">Team</span>
                        <span className="text-zinc-200 font-medium">{lastScanResult.teamName}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : lastScanResult.status === 'DUPLICATE' ? (
                <div className="space-y-4 bg-amber-950/40 border border-amber-800/70 p-5 rounded-xl text-amber-200">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">⚠️</span>
                    <div>
                      <h3 className="font-bold text-lg text-amber-300">Already Checked In</h3>
                      <p className="text-xs text-amber-400/80">Duplicate Scan Prevented</p>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-amber-800/40 pt-3 text-sm">
                    <p className="text-xs leading-relaxed text-amber-200">
                      {lastScanResult.message}
                    </p>
                    {lastScanResult.ticketNumber && (
                      <div>
                        <span className="text-xs text-amber-400/70 block">Ticket</span>
                        <span className="font-mono text-xs bg-amber-900/60 px-2 py-0.5 rounded text-amber-200">
                          {lastScanResult.ticketNumber}
                        </span>
                      </div>
                    )}
                    {lastScanResult.scannedAt && (
                      <div>
                        <span className="text-xs text-amber-400/70 block">Original Scan Time</span>
                        <span className="text-zinc-300">{lastScanResult.scannedAt}</span>
                      </div>
                    )}
                    {lastScanResult.scannedBy && (
                      <div>
                        <span className="text-xs text-amber-400/70 block">Scanned By</span>
                        <span className="text-zinc-300">{lastScanResult.scannedBy}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-red-950/40 border border-red-800/70 p-5 rounded-xl text-red-200">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl">❌</span>
                    <div>
                      <h3 className="font-bold text-lg text-red-300">Check-In Denied</h3>
                      <p className="text-xs text-red-400/80">Invalid or unverified pass</p>
                    </div>
                  </div>
                  <p className="text-xs border-t border-red-800/40 pt-3 leading-relaxed">
                    {lastScanResult.message}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDEE DIRECTORY & MANUAL OVERRIDE */}
      {activeTab === 'attendees' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
            <div className="flex-1 min-w-[260px]">
              <input
                type="text"
                placeholder="Search attendee by name, email, reg # or ticket #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <GlideSelect
                options={[
                  { value: 'ALL', label: 'All Registrations' },
                  { value: 'PENDING', label: 'Pending Entry' },
                  { value: 'CHECKED_IN', label: 'Checked In' },
                  { value: 'CANCELLED', label: 'Cancelled' }
                ]}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                placeholder="Filter status"
                ariaLabel="Filter registrations by check-in status"
                surfaceColor="#141821"
                highlightColor="#1f2937"
                textColor="#f3f4f6"
                accentColor="#4285f4"
                size="sm"
              />

              <button
                onClick={() => void loadAttendees()}
                disabled={attendeesLoading}
                className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs px-3 py-2 rounded-lg transition"
              >
                Refresh
              </button>
            </div>
          </div>

          {/* Attendees Table */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            {attendeesLoading ? (
              <div className="p-8 text-center text-zinc-400 text-sm">
                Loading attendees directory…
              </div>
            ) : attendees.length === 0 ? (
              <div className="p-12 text-center space-y-2 text-zinc-500">
                <p className="text-base font-medium text-zinc-400">No attendees found</p>
                <p className="text-xs">Try adjusting your search query or filter.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-zinc-950/80 border-b border-zinc-800 text-zinc-400 uppercase tracking-wider">
                      <th className="py-3 px-4">Attendee</th>
                      <th className="py-3 px-4">Reg # & Team</th>
                      <th className="py-3 px-4">Ticket Number</th>
                      <th className="py-3 px-4">Check-In Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {attendees.map((item) => (
                      <tr key={item.registrationId} className="hover:bg-zinc-800/30 transition">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-white">{item.user.name}</div>
                          <div className="text-zinc-400 text-[11px]">{item.user.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-zinc-300">{item.registrationNumber}</div>
                          {item.team ? (
                            <span className="text-zinc-400 text-[11px]">
                              Team: {item.team.name}
                            </span>
                          ) : (
                            <span className="text-zinc-600 text-[11px]">Individual</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {item.ticket ? (
                            <span className="font-mono bg-zinc-800 px-2 py-0.5 rounded text-zinc-300">
                              {item.ticket.ticketNumber}
                            </span>
                          ) : (
                            <span className="text-zinc-600">No pass issued</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {item.isCheckedIn ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-medium">
                                Checked In
                              </span>
                              {item.checkIn?.scannedAt && (
                                <div className="text-[10px] text-zinc-500">
                                  {new Date(item.checkIn.scannedAt).toLocaleTimeString()}
                                </div>
                              )}
                            </div>
                          ) : item.registrationStatus === 'CANCELLED' ? (
                            <span className="text-[11px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded-full">
                              Cancelled
                            </span>
                          ) : (
                            <span className="text-[11px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full font-medium">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!item.isCheckedIn &&
                            item.ticket &&
                            item.registrationStatus !== 'CANCELLED' && (
                              <button
                                onClick={() => {
                                  setSelectedAttendeeForCheckIn(item);
                                  setManualReason('');
                                }}
                                className="bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-xs px-2.5 py-1 rounded transition font-medium"
                              >
                                Check In
                              </button>
                            )}
                          {item.isCheckedIn && (
                            <span className="text-xs text-zinc-500">Checked In</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800 bg-zinc-950/40 text-xs">
                <span className="text-zinc-400">
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white rounded transition"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white rounded transition"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE ACTIVITY FEED */}
      {activeTab === 'recent' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h2 className="font-semibold text-white text-base">
              Live Activity Feed (Recent Scans)
            </h2>
            <button
              onClick={() => void loadRecentScans()}
              disabled={recentLoading}
              className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs px-3 py-1.5 rounded-lg transition"
            >
              {recentLoading ? 'Refreshing…' : 'Refresh Feed'}
            </button>
          </div>

          {recentError ? (
            <div role="alert" className="p-8 text-red-300 text-sm">
              {recentError}
            </div>
          ) : recentLoading ? (
            <div className="p-8 text-center text-zinc-400 text-sm">Loading activity feed…</div>
          ) : recentScans.length === 0 ? (
            <div className="p-12 text-center text-zinc-500 space-y-1">
              <p className="text-base text-zinc-400 font-medium">No check-ins yet</p>
              <p className="text-xs">Scanned passes will appear here in real time.</p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/60">
              {recentScans.map((scan) => (
                <div key={scan.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white text-sm">
                        {scan.ticket.attendee.name}
                      </span>
                      <span className="font-mono text-xs bg-zinc-800 px-1.5 py-0.5 rounded text-zinc-300">
                        {scan.ticket.ticketNumber}
                      </span>
                      {scan.ticket.team && (
                        <span className="text-[11px] bg-blue-900/30 text-blue-400 px-2 py-0.5 rounded">
                          Team: {scan.ticket.team.name}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400">{scan.ticket.attendee.email}</div>
                  </div>

                  <div className="text-right space-y-0.5 text-xs">
                    <div className="text-emerald-400 font-medium">
                      {new Date(scan.scannedAt).toLocaleTimeString()}
                    </div>
                    <div className="text-zinc-500 text-[10px]">
                      By {scan.scannedBy.name} • {scan.deviceInfo || 'Gate'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual Check-in Confirmation Modal */}
      {selectedAttendeeForCheckIn && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-white">Confirm Manual Attendee Check-In</h3>

            <div className="bg-zinc-950 p-4 rounded-xl space-y-2 border border-zinc-800 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Attendee:</span>
                <span className="font-semibold text-white">
                  {selectedAttendeeForCheckIn.user.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Email:</span>
                <span className="text-zinc-300">{selectedAttendeeForCheckIn.user.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Ticket Number:</span>
                <span className="font-mono text-emerald-400">
                  {selectedAttendeeForCheckIn.ticket?.ticketNumber}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-zinc-300 font-medium block">
                Verification Note / Reason (recorded in audit log):
              </label>
              <input
                type="text"
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="e.g. Verified university student ID card"
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                onClick={() => setSelectedAttendeeForCheckIn(null)}
                disabled={manualSubmitting}
                className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleManualCheckInSubmit()}
                disabled={manualSubmitting}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-4 py-2 rounded-lg font-medium transition"
              >
                {manualSubmitting ? 'Recording…' : 'Confirm Check-In'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
