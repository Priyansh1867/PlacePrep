import { requestLiveGps, qrRosterStatuses } from '../../services/qrAttendanceService';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  Save,
  Download,
  Search,
  Users,
  BookOpen,
  ShieldCheck,
  Shield,
  Check,
  Sparkles,
  TrendingUp,
  UserCheck,
  FileSpreadsheet,
  Loader2,
  Award,
  Navigation,
  Eye,
  Camera,
  MapPin,
  ArrowRight,
  ArrowLeft,
  QrCode,
  Scan,
  Timer,
  Play,
  Square,
  Radio,
  Zap
} from 'lucide-react';
import {
  SHORTAGE_THRESHOLD_PERCENT,
  ACADEMIC_YEARS,
  DEPARTMENTS,
  getAttendanceDepartments,
  CLASS_PERIODS,
  CLASS_SECTIONS,
  getSubjectsForDeptAndSemester,
  fetchClassRoster,
  findOrCreateSession,
  saveClassAttendance,
  fetchSessionRecords,
  fetchAttendanceReport,
  exportAttendanceReportToCSV
} from '../../services/attendanceStorage';
import { getCurrentUser, setCurrentUser, setPortalRole } from '../../services/storage';
import { AuthApi, StudentAttendanceApi } from '../../services/api';
import SearchBar from '../ui/SearchBar';
// Dynamic QRCode generator with SVG fallback
const QRCode = { toDataURL: async (text) => 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(text) };
const jsQR = typeof window !== 'undefined' ? window.jsQR : null;

export default function DailyAttendancePortalView({ onNavigate: _onNavigate }) {
  // Current logged in user & role
  const [currentUser, setCurrentUserState] = useState(() => getCurrentUser() || {});
  const [activeRole, setActiveRole] = useState(() => (getCurrentUser()?.role || ''));

  // Check if current user is authorized to manage/mark attendance (declared early to avoid TDZ)
  const isAuthorized = activeRole === 'teacher' || activeRole === 'hod' || activeRole === 'admin' || activeRole === 'faculty';

  // View Mode: 'marking' (speed marking) vs 'report' (cumulative shortage report)
  const [viewMode, setViewMode] = useState('marking');

  // Cascading Selection State
  const [selectedDept, setSelectedDept] = useState('CSE');
  const [selectedYear, setSelectedYear] = useState('3'); // 3rd Year
  const [selectedSemester, setSelectedSemester] = useState('6'); // Sem 6
  const [selectedSubjectCode, setSelectedSubjectCode] = useState('CS306');
  const [selectedSection, setSelectedSection] = useState('A');
  const [selectedPeriod, setSelectedPeriod] = useState(2);
  const [sessionDate, setSessionDate] = useState('2026-10-22');

  // Unsaved changes dirty tracking
  const [isDirty, setIsDirty] = useState(false);
  const [pendingClassChange, setPendingClassChange] = useState(null);
  const [showDirtyModal, setShowDirtyModal] = useState(false);

  // Loaded data
  const [roster, setRoster] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState({}); // { studentId: { status, remarks } }
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [cumulativeReport, setCumulativeReport] = useState(null);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState('ALL'); // 'ALL', 'SHORTAGE', 'ELIGIBLE'

  // --- Dynamic Student Enrolled Subjects & Live Geofence Attendance Marking State ---
  const [studentSubjects, setStudentSubjects] = useState([]);
  const [loadingStudentSubjects, setLoadingStudentSubjects] = useState(false);
  const [activeMarkingModal, setActiveMarkingModal] = useState(null); // subject object
  const [markingLectureSession, setMarkingLectureSession] = useState(null);
  const [markingStep, setMarkingStep] = useState(1);
  const [isVerifyingGps, setIsVerifyingGps] = useState(false);
  const [gpsResult, setGpsResult] = useState(null);
  const [gpsError, setGpsError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [markSuccessMsg, setMarkSuccessMsg] = useState(null);
  const [viewingSubjectLectures, setViewingSubjectLectures] = useState(null);
  const [subjectLecturesList, setSubjectLecturesList] = useState([]);
  const [loadingLectures, setLoadingLectures] = useState(false);

  // --- Dynamic QR Attendance & Real-Time Faculty Controls ---
  const [facultyQrActive, setFacultyQrActive] = useState(false);
  const [facultyQrToken, setFacultyQrToken] = useState(null);
  const [facultyQrDataUrl, setFacultyQrDataUrl] = useState(null);
  const [facultyQrRemainingSeconds, setFacultyQrRemainingSeconds] = useState(0);
  const [facultyQrDuration, setFacultyQrDuration] = useState(10); // minutes
  const facultyQrGeofenceRequired = true;
  const [facultyQrSnapshot, setFacultyQrSnapshot] = useState(null);
  const qrSessionManaged = facultyQrSnapshot?.qrManaged && String(facultyQrSnapshot.sessionId) === String(currentSessionId);
  const qrMarkingLocked = qrSessionManaged && facultyQrSnapshot.isQrActive;
  const [qrCorrections, setQrCorrections] = useState({});
  useEffect(() => { setQrCorrections({}); }, [currentSessionId, facultyQrSnapshot?.qrWindowId]);
  const displayAttendanceRecords = useMemo(() => qrSessionManaged ? { ...qrRosterStatuses(roster, facultyQrSnapshot), ...(!qrMarkingLocked ? qrCorrections : {}) } : attendanceRecords, [roster, qrSessionManaged, qrMarkingLocked, qrCorrections, facultyQrSnapshot, attendanceRecords]);
  const updateEditableRecords = (update) => qrSessionManaged
    ? setQrCorrections(prev => update({ ...qrRosterStatuses(roster, facultyQrSnapshot), ...prev }))
    : setAttendanceRecords(update);
  const [facultyQrTotalScans, setFacultyQrTotalScans] = useState(0);
  const [facultyQrRecentScans, setFacultyQrRecentScans] = useState([]);
  const [isStartingQr, setIsStartingQr] = useState(false);
  const [isStoppingQr, setIsStoppingQr] = useState(false);

  // Student QR Scanner State
  const [isScanningQr, setIsScanningQr] = useState(false);
  const [isSubmittingQr, setIsSubmittingQr] = useState(false);
  const [qrError, setQrError] = useState('');
  const [manualQrInput, setManualQrInput] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const isScanningRef = useRef(false);
  const qrAnimFrameRef = useRef(null);

  const modalVideoRef = useRef(null);
  const modalCanvasRef = useRef(null);
  const modalStreamRef = useRef(null);

  const defaultSemester6Subjects = [];

  const fetchStudentSubjectsFromBackend = useCallback(async () => {
    setLoadingStudentSubjects(true);
    try {
      const res = await StudentAttendanceApi.getEnrolledSubjects(currentUser.email);
      if (Array.isArray(res)) {
        setStudentSubjects(res);
      }
    } catch (err) {
      console.warn('Failed to load student subjects from backend:', err);
    } finally {
      setLoadingStudentSubjects(false);
    }
  }, [currentUser.email]);

  useEffect(() => {
    fetchStudentSubjectsFromBackend();
    const handleAttendanceUpdate = () => {
      fetchStudentSubjectsFromBackend();
    };
    window.addEventListener('student-attendance-marked', handleAttendanceUpdate);
    return () => window.removeEventListener('student-attendance-marked', handleAttendanceUpdate);
  }, [fetchStudentSubjectsFromBackend]);

  const displaySubjects = useMemo(() => studentSubjects.map(subject => ({ ...subject, code: subject.subjectCode || subject.code, name: subject.subjectName || subject.name, faculty: subject.facultyName || '', attended: subject.lecturesAttended ?? 0, total: subject.totalApplicableLectures ?? 0, percent: subject.attendancePercentage ?? null })), [studentSubjects]);

  const studentOverallStats = useMemo(() => {
    let totAtt = 0;
    let totHeld = 0;
    let shortages = 0;
    displaySubjects.forEach(s => {
      totAtt += (s.attended || s.lecturesAttended || 0);
      totHeld += (s.total || s.totalApplicableLectures || 0);
      if ((s.percent || s.attendancePercentage) < 75.0) shortages++;
    });
    const pct = totHeld > 0 ? Math.round((totAtt * 100.0 / totHeld) * 10.0) / 10.0 : 85.4;
    return {
      totAtt,
      totHeld,
      pct,
      shortages,
      eligible: pct >= 75.0 && shortages === 0
    };
  }, [displaySubjects]);

  // Stop Student QR Camera & Scanner
  const stopModalCamera = () => {
    isScanningRef.current = false;
    if (qrAnimFrameRef.current) {
      cancelAnimationFrame(qrAnimFrameRef.current);
      qrAnimFrameRef.current = null;
    }
    if (modalStreamRef.current) {
      modalStreamRef.current.getTracks().forEach((track) => track.stop());
      modalStreamRef.current = null;
    }
    setCameraActive(false);
    setIsScanningQr(false);
  };

  // Start Student QR Camera & Scanner
  const startModalQrScanner = async () => {
    setQrError('');
    setIsSubmittingQr(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      modalStreamRef.current = stream;
      if (modalVideoRef.current) {
        modalVideoRef.current.srcObject = stream;
        modalVideoRef.current.setAttribute('playsinline', 'true');
        await modalVideoRef.current.play();
      }
      setCameraActive(true);
      setIsScanningQr(true);
      isScanningRef.current = true;
      runQrScanLoop();
    } catch (err) {
      console.warn('Camera stream error for QR scanner:', err);
      setQrError('Camera access unavailable. You can enter the unique session code manually below.');
      setShowManualInput(true);
    }
  };

  // Continuous Frame-by-Frame QR Scanner Loop using jsQR
  const runQrScanLoop = () => {
    if (!isScanningRef.current) return;
    const video = modalVideoRef.current;
    const canvas = modalCanvasRef.current;
    if (video && video.readyState >= 2 && canvas) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert'
        });
        if (code && code.data && code.data.trim().length > 0) {
          isScanningRef.current = false;
          handleProcessQrScan(code.data.trim());
          return;
        }
      }
    }
    qrAnimFrameRef.current = requestAnimationFrame(runQrScanLoop);
  };

  // Process Student Scanned QR Code Token with Server
  const handleProcessQrScan = async (qrToken) => {
    setIsSubmittingQr(true);
    setQrError('');
    try {
      const liveGps = await requestLiveGps();
      const payload = {
        ...liveGps,
        sessionId: markingLectureSession?.sessionId,
        qrToken: qrToken,
        studentEmail: currentUser?.email || '',
      };

      const record = await StudentAttendanceApi.scanQrAttendance(payload);
      stopModalCamera();
      setMarkSuccessMsg(record.message || 'Attendance successfully saved to database via Dynamic QR Verification!');
      setMarkingStep(3);

      fetchStudentSubjectsFromBackend();
      window.dispatchEvent(new CustomEvent('student-attendance-marked', { detail: record }));
    } catch (err) {
      setQrError(err.message || 'QR code verification failed. Code may have rotated. Please scan the current code.');
      // Auto-resume camera scanning after 1.8 seconds so student can scan rotated QR code seamlessly
      setTimeout(() => {
        if (isScanningQr || !isScanningRef.current) {
          isScanningRef.current = true;
          runQrScanLoop();
        }
      }, 1800);
    } finally {
      setIsSubmittingQr(false);
    }
  };

  // --- Faculty Dynamic QR Session Controls ---
  const handleStartFacultyQr = async () => {
    const targetSessionId = currentSessionId;
    setIsStartingQr(true);
    try {
      if (!targetSessionId) throw new Error('Load a saved lecture session before starting QR attendance.');
      const liveGps = await requestLiveGps();
      const res = await StudentAttendanceApi.startQrAttendance({
        sessionId: targetSessionId,
        ...liveGps,
        durationMinutes: facultyQrDuration,
        geofenceRequired: facultyQrGeofenceRequired,
        facultyEmail: currentUser?.email || ''
      });

      setFacultyQrSnapshot(res);
      setFacultyQrRecentScans(res.recentScans || []);
      setIsDirty(false);
      setFacultyQrActive(true);
      setFacultyQrToken(res.qrToken);
      setFacultyQrRemainingSeconds(res.remainingSeconds || (facultyQrDuration * 60));
      setFacultyQrTotalScans(res.totalScans || 0);

      if (res.qrToken) {
        try {
          const url = await QRCode.toDataURL(res.qrToken, {
            width: 320,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' }
          });
          setFacultyQrDataUrl(url);
        } catch (e) {
          console.warn('QR render error:', e);
        }
      }
      showToast('⚡ Attendance turned ON! Dynamic QR code is active on screen.', 'success');
    } catch (err) {
      console.error('Failed to turn on QR attendance:', err);
      showToast('Failed to turn on QR attendance: ' + (err.message || 'Error'), 'error');
    } finally {
      setIsStartingQr(false);
    }
  };

  const handleStopFacultyQr = async () => {
    const targetSessionId = currentSessionId;
    setIsStoppingQr(true);
    try {
      const res = await StudentAttendanceApi.stopQrAttendance({
        sessionId: targetSessionId,
        facultyEmail: currentUser?.email || ''
      });
      setFacultyQrSnapshot(res);
      setFacultyQrActive(false);
      setFacultyQrToken(null);
      setFacultyQrDataUrl(null);
      setFacultyQrRemainingSeconds(0);
      showToast(res?.message || 'Attendance turned OFF.', 'info');

      if (targetSessionId) {
        try {
          const savedRecs = await fetchSessionRecords(targetSessionId);
          const updatedMap = { ...attendanceRecords };
          savedRecs.forEach(r => {
            if (r.studentId) {
              updatedMap[r.studentId] = { status: r.status || 'UNMARKED', remarks: r.remarks || '' };
            }
          });
          setAttendanceRecords(updatedMap);
        } catch {}
      }
    } catch (err) {
      showToast('Failed to stop attendance: ' + (err.message || 'Error'), 'error');
    } finally {
      setIsStoppingQr(false);
    }
  };

  // Real-Time Polling for Faculty QR Session (Syncs Rotated QR Codes & Scans)
  useEffect(() => {
    let interval = null;
    let cancelled = false;
    if (facultyQrActive && currentSessionId) {
      interval = setInterval(async () => {
        try {
          const status = await StudentAttendanceApi.getQrStatus(currentSessionId);
          if (cancelled) return;
          if (status) {
            setFacultyQrSnapshot(status);
            setFacultyQrTotalScans(status.totalScans || 0);
            setFacultyQrRecentScans(status.recentScans || []);
            if (status.isQrActive) {
              setFacultyQrRemainingSeconds(status.remainingSeconds || 0);
              setFacultyQrTotalScans(status.totalScans || 0);
              setFacultyQrRecentScans(status.recentScans || []);

              // Check if token rotated!
              if (status.qrToken && status.qrToken !== facultyQrToken) {
                setFacultyQrToken(status.qrToken);
                const url = await QRCode.toDataURL(status.qrToken, {
                  width: 320,
                  margin: 2,
                  color: { dark: '#0f172a', light: '#ffffff' }
                });
                setFacultyQrDataUrl(url);
              }
            } else {
              // Session expired or completed
              setFacultyQrActive(false);
              setFacultyQrDataUrl(null);
              setFacultyQrToken(null);
            }
          }
        } catch (err) {
          console.warn('QR polling sync error:', err);
        }
      }, 2000);
    }
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [facultyQrActive, currentSessionId, facultyQrToken]);

  // Sync initial QR status when faculty changes class session
  useEffect(() => {
    let cancelled = false;
    setFacultyQrSnapshot(null); setFacultyQrRecentScans([]); setFacultyQrTotalScans(0);
    setFacultyQrActive(false); setFacultyQrToken(null); setFacultyQrDataUrl(null);
    if (currentSessionId && isAuthorized) {
      StudentAttendanceApi.getQrStatus(currentSessionId).then(async (status) => {
        if (cancelled) return;
        if (status) setFacultyQrSnapshot(status);
        if (status && status.isQrActive) {
          setFacultyQrActive(true);
          setFacultyQrToken(status.qrToken);
          setFacultyQrRemainingSeconds(status.remainingSeconds || 0);
          setFacultyQrTotalScans(status.totalScans || 0);
          setFacultyQrRecentScans(status.recentScans || []);
          if (status.qrToken) {
            const url = await QRCode.toDataURL(status.qrToken, { width: 320, margin: 2 });
            setFacultyQrDataUrl(url);
          }
        } else {
          setFacultyQrActive(false);
          setFacultyQrDataUrl(null);
          setFacultyQrToken(null);
        }
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [currentSessionId, isAuthorized]);



  const handleOpenMarkingModal = async (subject) => {
    setActiveMarkingModal(subject);
    setMarkingStep(1);
    setGpsResult(null);
    setGpsError('');
    setQrError('');
    setMarkSuccessMsg(null);

    try {
      const details = await StudentAttendanceApi.getSubjectDetails(subject.subjectCode || subject.code, currentUser.email);
      const lectures = details.lectures || [];
      const openLec = lectures.find((l) => l.canMark);
      setMarkingLectureSession(openLec || null);
      if (!openLec) setGpsError('No open lecture is available. Ask your teacher to start QR attendance.');
    } catch {
      setMarkingLectureSession(subject.nextOpenSession || null);
      setGpsError('Could not load the current lecture. Please retry.');
    }
  };

  const handleModalVerifyGeofence = async () => {
    setIsVerifyingGps(true); setGpsError(''); setGpsResult(null);
    try {
      if (!markingLectureSession?.sessionId) throw new Error('No open lecture session is selected.');
      const gps = await requestLiveGps();
      const result = await StudentAttendanceApi.verifyQrLocation({ sessionId: markingLectureSession.sessionId, ...gps });
      setGpsResult({ ...result, studentLat: gps.latitude, studentLon: gps.longitude, gpsAccuracy: gps.gpsAccuracy });
      setMarkingStep(2); startModalQrScanner();
    } catch (error) { setGpsError(error.message || 'Live geofence verification failed.'); }
    finally { setIsVerifyingGps(false); }
  };

  const handleOpenLecturesDrawer = async (sub) => {
    setViewingSubjectLectures(sub);
    setLoadingLectures(true);
    try {
      const details = await StudentAttendanceApi.getSubjectDetails(sub.subjectCode || sub.code, currentUser.email);
      setSubjectLecturesList(details.lectures || []);
    } catch (err) {
      console.warn('Could not load lectures:', err);
    } finally {
      setLoadingLectures(false);
    }
  };


  // Available Semesters for selected year
  const availableSemesters = useMemo(() => {
    const yr = ACADEMIC_YEARS.find(y => y.id === selectedYear);
    return yr ? yr.semesters : [1, 2];
  }, [selectedYear]);

  // Available Subjects for selected department & semester (cascading)
  const availableSubjects = useMemo(() => {
    return getSubjectsForDeptAndSemester(selectedDept, selectedSemester);
  }, [selectedDept, selectedSemester]);

  // Current Subject Object
  const currentSubject = useMemo(() => {
    return availableSubjects.find(s => s.code === selectedSubjectCode) || availableSubjects[0] || {
      code: selectedSubjectCode,
      name: 'Select a subject'
    };
  }, [availableSubjects, selectedSubjectCode]);



  // Quick Demo Role Switcher


  // Toast notification helper
  const showToast = (message, type = 'success') => {
    setToastMsg({ message, type });
    setTimeout(() => {
      setToastMsg(null);
    }, 4000);
  };

  // Handle Cascading Changes with Dirty-check
  const requestClassChange = (changeCallback) => {
    if (isDirty) {
      setPendingClassChange(() => changeCallback);
      setShowDirtyModal(true);
    } else {
      changeCallback();
    }
  };

  const confirmDiscardChanges = () => {
    setShowDirtyModal(false);
    setIsDirty(false);
    if (pendingClassChange) {
      pendingClassChange();
      setPendingClassChange(null);
    }
  };

  const cancelDiscardChanges = () => {
    setShowDirtyModal(false);
    setPendingClassChange(null);
  };

  // Update Year & auto-select its first semester
  const handleYearChange = (newYear) => {
    requestClassChange(() => {
      setSelectedYear(newYear);
      const yr = ACADEMIC_YEARS.find(y => y.id === newYear);
      if (yr && yr.semesters && yr.semesters.length > 0) {
        setSelectedSemester(String(yr.semesters[0]));
      }
    });
  };

  // Update Department
  const handleDeptChange = (newDept) => {
    requestClassChange(() => {
      setSelectedDept(newDept);
    });
  };

  // Update Semester
  const handleSemesterChange = (newSem) => {
    requestClassChange(() => {
      setSelectedSemester(newSem);
    });
  };

  // Keep selected subject code in sync with available subjects
  useEffect(() => {
    if (availableSubjects.length > 0) {
      const match = availableSubjects.find(s => s.code === selectedSubjectCode);
      if (!match) {
        setSelectedSubjectCode(availableSubjects[0].code);
      }
    }
  }, [availableSubjects, selectedSubjectCode]);

  // Load Roster & Existing Session Attendance
  const rosterLoadSequence = useRef(0);
  const loadClassData = useCallback(async () => {
    const loadId = ++rosterLoadSequence.current;
    setRoster([]); setCurrentSessionId(null);
    setIsLoading(true);
    try {
      // 1. Fetch Roster
      const loadedRoster = await fetchClassRoster(selectedDept, selectedSemester, selectedSection);
      if (loadId !== rosterLoadSequence.current) return;
      setRoster(loadedRoster);

      // 2. Find or create session
      const session = await findOrCreateSession({
        department: selectedDept,
        semester: selectedSemester,
        subjectCode: currentSubject?.code || selectedSubjectCode,
        subjectName: currentSubject?.name || 'Class Subject',
        section: selectedSection,
        periodNumber: selectedPeriod,
        sessionDate: sessionDate,
        facultyName: currentUser?.name || '',
        facultyId: currentUser?.email || ''
      });

      if (loadId !== rosterLoadSequence.current) return;
      setCurrentSessionId(session?.id || null);

      // 3. Fetch records for this session
      const initialMap = {};
      // Default state: UNMARKED (so students are not silently recorded as present)
      loadedRoster.forEach(s => {
        initialMap[s.studentId] = {
          status: 'UNMARKED',
          remarks: ''
        };
      });

      if (session?.id) {
        const savedRecs = await fetchSessionRecords(session.id);
        savedRecs.forEach(r => {
          if (r.studentId) {
            initialMap[r.studentId] = {
              status: r.status || 'UNMARKED',
              remarks: r.remarks || ''
            };
          }
        });
      }

      if (loadId !== rosterLoadSequence.current) return;
      setAttendanceRecords(initialMap);
      setIsDirty(false);

      // 4. Fetch cumulative report for this class
      const report = await fetchAttendanceReport({
        department: selectedDept,
        semester: selectedSemester,
        subjectCode: currentSubject?.code || selectedSubjectCode,
        targetDate: sessionDate,
        section: selectedSection
      });
      if (loadId !== rosterLoadSequence.current) return;
      setCumulativeReport(report);
    } catch (e) {
      console.error('Error loading attendance data:', e);
      showToast('Error loading roster records. Using offline data.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [selectedDept, selectedSemester, selectedSubjectCode, currentSubject, selectedSection, selectedPeriod, sessionDate, currentUser]);

  // Re-load when class selection or date changes
  useEffect(() => {
    loadClassData();
  }, [loadClassData]);

  // One-Click Status Toggle for a student
  const handleToggleStatus = (studentId, newStatus) => {
    if (qrMarkingLocked) return;
    if (!isAuthorized) {
      showToast('Attendance marking is restricted to Teachers and HODs. Switch role to test.', 'error');
      return;
    }
    updateEditableRecords(prev => {
      const current = prev[studentId] || { status: 'UNMARKED', remarks: '' };
      // If clicking the already selected status, toggle to UNMARKED
      const updatedStatus = current.status === newStatus ? 'UNMARKED' : newStatus;
      return {
        ...prev,
        [studentId]: {
          ...current,
          status: updatedStatus
        }
      };
    });
    setIsDirty(true);
  };

  // Row-level remark change
  const handleRemarkChange = (studentId, remarks) => {
    updateEditableRecords(prev => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { status: 'UNMARKED' }),
        remarks
      }
    }));
    setIsDirty(true);
  };

  // Bulk: Mark All Present
  const handleMarkAllPresent = () => {
    if (qrMarkingLocked) return;
    if (!isAuthorized) return;
    updateEditableRecords(prev => {
      const next = { ...prev };
      roster.forEach(stu => {
        next[stu.studentId] = {
          ...(next[stu.studentId] || {}),
          status: 'PRESENT'
        };
      });
      return next;
    });
    setIsDirty(true);
    showToast(`Marked all ${roster.length} students as PRESENT`, 'info');
  };

  // Bulk: Reset All (Unmark)
  const handleResetAll = () => {
    if (qrMarkingLocked) return;
    if (!isAuthorized) return;
    if (window.confirm('Reset all attendance statuses in this session to UNMARKED? Previously saved records will not be deleted until you click Save.')) {
      updateEditableRecords(prev => {
        const next = { ...prev };
        roster.forEach(stu => {
          next[stu.studentId] = {
            ...(next[stu.studentId] || {}),
            status: 'UNMARKED'
          };
        });
        return next;
      });
      setIsDirty(true);
    }
  };

  // Save Attendance Action
  const handleSaveAttendance = async () => {
    if (qrMarkingLocked) { showToast('Wait until QR attendance closes before making corrections.', 'info'); return; }
    if (!isAuthorized) {
      showToast('Unauthorized: Only Teachers and HODs can save attendance.', 'error');
      return;
    }

    if (!currentSessionId) {
      showToast('Invalid class session. Please re-select parameters.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const recordsToSave = roster.map(stu => {
        const entry = displayAttendanceRecords[stu.studentId] || { status: 'UNMARKED', remarks: '' };
        return {
          sessionId: currentSessionId,
          studentId: stu.studentId,
          studentRollNumber: stu.rollNumber,
          studentName: stu.name,
          status: entry.status || 'UNMARKED',
          remarks: entry.remarks || ''
        };
      });

      const savedRecords = await saveClassAttendance(currentSessionId, recordsToSave);
      if (qrSessionManaged) {
        setFacultyQrSnapshot(prev => ({ ...prev, attendanceRecords: savedRecords }));
        setQrCorrections({});
      }
      setIsDirty(false);
      showToast(`Daily class attendance successfully recorded for ${roster.length} students!`, 'success');

      // Refresh report without changing the committed save result.
      try {
      const updatedReport = await fetchAttendanceReport({
        department: selectedDept,
        semester: selectedSemester,
        subjectCode: currentSubject?.code || selectedSubjectCode,
        targetDate: sessionDate,
        section: selectedSection
      });
      setCumulativeReport(updatedReport);
      } catch (refreshError) { console.warn('Attendance saved; report refresh failed:', refreshError); }
    } catch (e) {
      console.error('Failed to save attendance:', e);
      showToast(e.message || 'Failed to save attendance records. Please try again.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Real-time Counts for the current session
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let unmarked = 0;

    roster.forEach(stu => {
      const st = displayAttendanceRecords[stu.studentId]?.status || 'UNMARKED';
      if (st === 'PRESENT') present++;
      else if (st === 'ABSENT') absent++;
      else if (st === 'LATE') late++;
      else unmarked++;
    });

    const markedTotal = present + absent + late;
    const rate = markedTotal > 0 ? Math.round(((present + late) / markedTotal) * 100) : 0;

    return {
      total: roster.length,
      present,
      absent,
      late,
      unmarked,
      rate
    };
  }, [roster, displayAttendanceRecords]);

  // Filtered Roster for Speed Marking Table
  const filteredRoster = useMemo(() => {
    if (!searchFilter.trim()) return roster;
    const q = searchFilter.toLowerCase();
    return roster.filter(s =>
      s.name.toLowerCase().includes(q) ||
      s.rollNumber.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q)
    );
  }, [roster, searchFilter]);

  // Filtered Report Rows for Roster Report
  const filteredReportRows = useMemo(() => {
    if (!cumulativeReport || !cumulativeReport.roster) return [];
    let rows = cumulativeReport.roster;

    if (reportStatusFilter === 'SHORTAGE') {
      rows = rows.filter(r => r.shortageWarning);
    } else if (reportStatusFilter === 'ELIGIBLE') {
      rows = rows.filter(r => !r.shortageWarning);
    }

    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      rows = rows.filter(r =>
        r.name.toLowerCase().includes(q) ||
        r.rollNumber.toLowerCase().includes(q)
      );
    }

    return rows;
  }, [cumulativeReport, reportStatusFilter, searchFilter]);

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Notification Banner */}
      {toastMsg && (() => {
        const msg = typeof toastMsg === 'string' ? toastMsg : (toastMsg.message || 'Notification');
        const type = typeof toastMsg === 'string' ? 'info' : (toastMsg.type || 'info');
        return (
          <div className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 text-sm font-semibold transition-all transform animate-bounce ${
            type === 'error'
              ? 'bg-rose-900 text-rose-100 border border-rose-700'
              : type === 'info'
              ? 'bg-sky-900 text-sky-100 border border-sky-700'
              : 'bg-emerald-900 text-emerald-100 border border-emerald-700'
          }`}>
            {type === 'error' ? <AlertCircle className="w-5 h-5 text-rose-300" /> : <CheckCircle2 className="w-5 h-5 text-emerald-300" />}
            <span>{msg}</span>
          </div>
        );
      })()}
      {/* Dirty-Check Warning Modal */}
      {showDirtyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h4 className="text-xl font-black text-slate-900 mb-2">Unsaved Attendance Changes</h4>
            <p className="text-sm text-slate-600 mb-6">
              You have marked attendance changes that have not yet been saved. Switching classes will discard these changes. Do you want to proceed?
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={cancelDiscardChanges}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer transition-colors"
              >
                Keep Editing
              </button>
              <button
                onClick={confirmDiscardChanges}
                className="px-4 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 cursor-pointer shadow-md transition-colors"
              >
                Discard & Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header with Title & Demo Role Switcher */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-black tracking-wide flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              <span>FACULTY ACADEMIC WORKSPACE</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              Mandatory Shortage Threshold: {SHORTAGE_THRESHOLD_PERCENT}%
            </span>
            {isDirty && (
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold animate-pulse flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                <span>Unsaved Edits</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Daily Class Attendance Portal
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Speed attendance marking, cascading syllabus roster selectors, and real-time attendance shortage radar for Teachers & HODs.
          </p>
        </div>

        {/* Active Role Badge (Static - No Switching) */}
        <div className="bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-2xl flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
              Active Role
            </span>
            <span className="text-xs font-black text-slate-900 capitalize">
              {currentUser?.name || 'Faculty'} ({activeRole})
            </span>
          </div>
        </div>
      </div>

      {/* ─── CONDITIONAL VIEW: STUDENT VS FACULTY/HOD ─── */}
      {!isAuthorized ? (
        /* ─── STUDENT VIEW (Strictly No Manual Marking, View Personal Attendance & Shortage Only) ─── */
        <div className="space-y-6">
          {/* Advisory Notice */}
          <div className="bg-indigo-50 border border-indigo-200 rounded-3xl p-5 sm:p-6 flex items-start gap-4 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-200 text-indigo-900 text-[10px] font-black uppercase tracking-wider">
                  Student Attendance View
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                  Mandatory 100m Geofencing
                </span>
              </div>
              <h3 className="text-base font-black text-indigo-950">
                Academic Class Attendance & Shortage Radar
              </h3>
              <p className="text-xs text-indigo-800 mt-1 leading-relaxed">
                Manual roster marking is <strong>exclusively restricted to designated Faculty and HODs</strong>. Students can mark daily classroom attendance only through the <strong>Campus GPS Geofencing (100m) & Real-Time Dynamic QR Scanner</strong> tool above. Below is your official semester attendance record.
              </p>
            </div>
          </div>

          {/* Student Overview Cards (Connected to Database) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Overall Attendance</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-3xl font-black text-slate-900">{studentOverallStats.pct}%</div>
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
                studentOverallStats.pct >= 75.0 ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50'
              }`}>
                {studentOverallStats.pct >= 75.0 ? '✓ Above 75% Requirement' : '⚠ Attendance Shortage'}
              </span>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Classes Attended</span>
                <CheckCircle2 className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-3xl font-black text-indigo-600">
                {studentOverallStats.totAtt} / {studentOverallStats.totHeld}
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Lectures & practical labs attended</p>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Mandatory Mandate</span>
                <Clock className="w-4 h-4 text-slate-500" />
              </div>
              <div className="text-3xl font-black text-slate-900">75.0%</div>
              <p className="text-[11px] text-slate-500 font-medium">UGC / AICTE College Minimum</p>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Exam Eligibility</span>
                <Award className="w-4 h-4 text-emerald-600" />
              </div>
              <div className={`text-lg font-black mt-1 ${
                studentOverallStats.eligible ? 'text-emerald-700' : 'text-rose-700'
              }`}>
                {studentOverallStats.eligible ? 'ELIGIBLE' : 'SHORTAGE ALERT'}
              </div>
              <p className={`text-[11px] font-bold ${
                studentOverallStats.eligible ? 'text-emerald-600' : 'text-rose-600'
              }`}>
                {studentOverallStats.eligible ? 'Clear for all End-Sem Exams' : 'Shortage in one or more subjects'}
              </p>
            </div>
          </div>

          {/* Enrolled Subjects Attendance Breakdown Table (Live & Connected) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Semester 6 Enrolled Subjects & Attendance Breakdown
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Synchronized with Faculty lecture records & GPS Geofence verified database markings
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                  studentOverallStats.shortages > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {studentOverallStats.shortages} Shortage Subjects
                </span>
                <button
                  type="button"
                  onClick={fetchStudentSubjectsFromBackend}
                  title="Synchronize from database"
                  className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${loadingStudentSubjects ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-12 text-center">#</th>
                    <th className="py-3.5 px-4">Subject Code & Name</th>
                    <th className="py-3.5 px-4">Faculty In-Charge</th>
                    <th className="py-3.5 px-4 text-center">Attended / Total</th>
                    <th className="py-3.5 px-4 text-center">Attendance %</th>
                    <th className="py-3.5 px-4 text-center">Shortage Status</th>
                    <th className="py-3.5 px-4 text-center">Action / Mark Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {displaySubjects.map((sub, idx) => {
                    const isShortage = (sub.percent || sub.attendancePercentage) < 75.0;
                    const subCode = sub.code || sub.subjectCode;
                    const subName = sub.name || sub.subjectName;
                    const subFaculty = sub.faculty || sub.facultyName;
                    const attCount = sub.attended !== undefined ? sub.attended : sub.lecturesAttended;
                    const totCount = sub.total !== undefined ? sub.total : sub.totalApplicableLectures;
                    const pctVal = sub.percent !== undefined ? sub.percent : sub.attendancePercentage;

                    return (
                      <tr key={subCode || idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold mr-2">
                            {subCode}
                          </span>
                          <span className="font-extrabold text-slate-900">{subName}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 font-medium">{subFaculty}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                          {attCount} / {totCount}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className={`font-black text-xs ${isShortage ? 'text-rose-600' : 'text-emerald-700'}`}>
                              {pctVal}%
                            </span>
                            <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isShortage ? 'bg-rose-500' : 'bg-emerald-500'}`}
                                style={{ width: `${Math.min(100, Math.max(5, pctVal))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {isShortage ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-black">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Shortage (&lt;75%)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Eligible</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenMarkingModal(sub)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-xs transition cursor-pointer"
                              title="Mark attendance using 100m Geofencing & Dynamic QR Scan"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Mark Attendance</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenLecturesDrawer(sub)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                              title="View all lectures for this subject"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>Lectures</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                College Mandate: <strong className="text-slate-700">Strictly ≥ 75.0% cumulative attendance required for end-semester admit card generation.</strong>
              </div>
              <div className="text-[11px] text-slate-400">
                Attendance marks synchronized daily with GPS Geofence & Dynamic Rotating QR Verification logs.
              </div>
            </div>
          </div>

          {/* ─── MODAL 1: GEOFENCE & DYNAMIC QR ATTENDANCE MARKING FOR SELECTED CLASS ─── */}
          {activeMarkingModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-black uppercase tracking-wider">
                      100m Geofence Attendance
                    </span>
                    <h3 className="text-lg font-black text-slate-900 mt-1">
                      {activeMarkingModal.name || activeMarkingModal.subjectName} ({activeMarkingModal.code || activeMarkingModal.subjectCode})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Faculty: <strong>{activeMarkingModal.faculty || activeMarkingModal.facultyName}</strong>
                      {markingLectureSession?.lectureTitle && (
                        <span> • Lecture: {markingLectureSession.lectureTitle}</span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      stopModalCamera();
                      setActiveMarkingModal(null);
                    }}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                {/* Steps Wizard */}
                <div className="flex items-center justify-center gap-3 text-xs">
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold ${
                    markingStep === 1 ? 'bg-teal-50 text-teal-700 border border-teal-200' : gpsResult?.withinGeofence ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
                  }`}>
                    {gpsResult?.withinGeofence ? <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" /> : <MapPin className="w-3.5 h-3.5" />}
                    <span>1. 100m GPS</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300" />
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold ${
                    markingStep === 2 ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : markingStep === 3 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
                  }`}>
                    {markingStep === 3 ? <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" /> : <QrCode className="w-3.5 h-3.5" />}
                    <span>2. Dynamic QR Scan</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-300" />
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold ${
                    markingStep === 3 ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>3. Database Saved</span>
                  </div>
                </div>

                {/* Step 1: Geofence Verification */}
                {markingStep === 1 && (
                  <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="w-6 h-6 text-teal-600 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-extrabold text-slate-900 text-sm">
                          Live QR Location Rule (Fixed 100m)
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Attendance is authoritatively validated server-side. You must be within 100 meters of the teacher’s location where this QR window was opened.
                        </p>
                      </div>
                    </div>

                    {gpsError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{gpsError}</span>
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400">Haversine GPS calculation</span>
                      <button
                        type="button"
                        onClick={handleModalVerifyGeofence}
                        disabled={isVerifyingGps}
                        className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-md transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
                      >
                        {isVerifyingGps ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Verifying Location...</span>
                          </>
                        ) : (
                          <>
                            <Navigation className="w-4 h-4" />
                            <span>Verify 100m Location</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Dynamic QR Code Scanner (Anti-Screenshot) */}
                {markingStep === 2 && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span><strong>Geofence Verified:</strong> {gpsResult?.distanceMeters}m from the teacher’s QR location (&le; 100m).</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase">
                        Within 100m
                      </span>
                    </div>

                    {/* Camera Video Scanner View */}
                    <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-950 border-2 border-indigo-400 shadow-lg flex items-center justify-center">
                      <video
                        ref={modalVideoRef}
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />

                      {/* Animated QR Reticle Overlay */}
                      {isScanningQr && (
                        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                          <div className="relative w-52 h-52 border-2 border-indigo-400/90 rounded-2xl flex items-center justify-center shadow-[0_0_25px_rgba(99,102,241,0.35)]">
                            {/* Scanning laser line */}
                            <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-bounce" />
                            {/* Corner brackets */}
                            <div className="absolute -top-1 -left-1 w-5 h-5 border-t-3 border-l-3 border-teal-400 rounded-tl-lg" />
                            <div className="absolute -top-1 -right-1 w-5 h-5 border-t-3 border-r-3 border-teal-400 rounded-tr-lg" />
                            <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-3 border-l-3 border-teal-400 rounded-bl-lg" />
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-3 border-r-3 border-teal-400 rounded-br-lg" />
                            <span className="text-[10px] font-black text-white bg-slate-900/80 px-2.5 py-1 rounded-full uppercase tracking-wider backdrop-blur-xs">
                              Scan Live QR
                            </span>
                          </div>
                        </div>
                      )}

                      {!cameraActive && (
                        <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center p-4 text-center">
                          <QrCode className="w-10 h-10 text-indigo-400 mb-2" />
                          <p className="text-xs text-white font-bold">Camera is paused</p>
                          <button
                            type="button"
                            onClick={startModalQrScanner}
                            className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition"
                          >
                            Enable Scanner Camera
                          </button>
                        </div>
                      )}

                      <canvas ref={modalCanvasRef} className="hidden" />
                    </div>

                    {isSubmittingQr && (
                      <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold flex items-center gap-2 animate-pulse">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
                        <span>Verifying dynamic QR token with database and saving attendance...</span>
                      </div>
                    )}

                    {qrError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <span>{qrError}</span>
                          <span className="block text-[11px] text-rose-600 font-normal">
                            Keep your camera pointed at the faculty screen. The scanner will automatically retry!
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Manual Code Input Fallback */}
                    <div className="pt-2 border-t border-slate-100">
                      {!showManualInput ? (
                        <button
                          type="button"
                          onClick={() => setShowManualInput(true)}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer flex items-center gap-1.5"
                        >
                          <Scan className="w-3.5 h-3.5" />
                          <span>Having camera trouble? Enter code manually</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <label className="block text-xs font-bold text-slate-700">
                            Enter QR Token displayed on Faculty Screen:
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={manualQrInput}
                              onChange={(e) => setManualQrInput(e.target.value)}
                              placeholder="e.g. PP-ATT-1-..."
                              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (manualQrInput.trim()) {
                                  handleProcessQrScan(manualQrInput.trim());
                                }
                              }}
                              disabled={isSubmittingQr || !manualQrInput.trim()}
                              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                            >
                              Submit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Step 3: Success Confirmation */}
                {markingStep === 3 && (
                  <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
                    <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                    <h4 className="text-base font-black text-slate-900">Attendance Recorded in Database!</h4>
                    <p className="text-xs text-slate-600">
                      {markSuccessMsg || 'Your presence has been confirmed and saved to the backend.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMarkingModal(null);
                      }}
                      className="mt-3 px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-md transition cursor-pointer"
                    >
                      Close & View Updated Breakdown
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── MODAL 2: VIEW ALL LECTURES SCHEDULE FOR SUBJECT ─── */}
          {viewingSubjectLectures && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-black">
                      {viewingSubjectLectures.code || viewingSubjectLectures.subjectCode}
                    </span>
                    <h3 className="text-base font-black text-slate-900 mt-1">
                      {viewingSubjectLectures.name || viewingSubjectLectures.subjectName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Instructor: <strong>{viewingSubjectLectures.faculty || viewingSubjectLectures.facultyName}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingSubjectLectures(null)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                {loadingLectures ? (
                  <div className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-teal-600 mb-2" />
                    <p className="text-xs font-semibold">Loading lecture sessions from database...</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {subjectLecturesList.map((lec) => {
                      const isPres = lec.studentStatus === 'PRESENT' || lec.studentStatus === 'LATE';
                      const isAbs = lec.studentStatus === 'ABSENT';
                      return (
                        <div
                          key={lec.sessionId}
                          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                            isPres ? 'bg-emerald-50/40 border-emerald-200' : isAbs ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black ${
                              isPres ? 'bg-emerald-100 text-emerald-800' : isAbs ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-700'
                            }`}>
                              L{lec.lectureNumber || lec.periodNumber}
                            </span>
                            <div>
                              <h5 className="font-bold text-slate-900 text-xs">{lec.lectureTitle}</h5>
                              <p className="text-[11px] text-slate-500">
                                {lec.sessionDate} • {lec.startTime} - {lec.endTime}
                              </p>
                            </div>
                          </div>

                          <div>
                            {isPres ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Present</span>
                              </span>
                            ) : isAbs ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800">
                                Absent
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setViewingSubjectLectures(null);
                                  handleOpenMarkingModal(viewingSubjectLectures);
                                }}
                                className="px-3 py-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition cursor-pointer"
                              >
                                Mark Now
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ─── FACULTY & HOD WORKSPACE (Class Roster Selector & Manual Marking Roster) ─── */
        <div className="space-y-6">
          {/* A. CLASS ROSTER SELECTOR (Cascading dropdowns) */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-sm">
              1
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Class Roster Selector</h2>
              <p className="text-xs text-slate-500">Configure department, academic year, semester, and cascading subject roster</p>
            </div>
          </div>

          {/* View Mode Switcher: Speed Marking vs Shortage Report */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
            <button
              onClick={() => setViewMode('marking')}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                viewMode === 'marking'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4 text-indigo-600" />
              <span>Speed Attendance Marking</span>
            </button>
            <button
              onClick={() => setViewMode('report')}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                viewMode === 'report'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Attendance Roster Report</span>
              {cumulativeReport?.shortageCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-bold">
                  {cumulativeReport.shortageCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Cascading Selector Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Department */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Department / Branch <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedDept}
              onChange={(e) => handleDeptChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {getAttendanceDepartments().map(dept => (
                <option key={dept.code} value={dept.code}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </select>
          </div>

          {/* Academic Year */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Academic Year <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedYear}
              onChange={(e) => handleYearChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {ACADEMIC_YEARS.map(yr => (
                <option key={yr.id} value={yr.id}>
                  {yr.label}
                </option>
              ))}
            </select>
          </div>

          {/* Semester (Cascades from Year) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Semester <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => handleSemesterChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {availableSemesters.map(sem => (
                <option key={sem} value={String(sem)}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          {/* Subject (Cascades from Department & Semester) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Subject <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedSubjectCode}
              onChange={(e) => {
                const code = e.target.value;
                requestClassChange(() => setSelectedSubjectCode(code));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {availableSubjects.map(sub => (
                <option key={sub.code} value={sub.code}>
                  {sub.code}: {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Secondary Parameters: Date, Section, Period */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>Session Date <span className="text-rose-500">*</span></span>
            </label>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => {
                const d = e.target.value;
                requestClassChange(() => setSessionDate(d));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Section
            </label>
            <select
              value={selectedSection}
              onChange={(e) => {
                const sec = e.target.value;
                requestClassChange(() => setSelectedSection(sec));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {CLASS_SECTIONS.map(sec => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>Period Band</span>
            </label>
            <select
              value={selectedPeriod}
              onChange={(e) => {
                const p = parseInt(e.target.value, 10);
                requestClassChange(() => setSelectedPeriod(p));
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              {CLASS_PERIODS.map(p => (
                <option key={p.period} value={p.period}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Class Clear Information Badge */}
        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white font-black text-xs">
              {selectedDept} • Sem {selectedSemester} • Sec {selectedSection}
            </span>
            <span className="font-bold text-slate-900 text-xs sm:text-sm">
              {currentSubject.code}: {currentSubject.name}
            </span>
            <span className="text-slate-400 text-xs hidden sm:inline">•</span>
            <span className="text-xs text-slate-600 font-medium">
              Period {selectedPeriod} ({CLASS_PERIODS.find(p => p.period === selectedPeriod)?.time})
            </span>
            <span className="text-slate-400 text-xs hidden sm:inline">•</span>
            <span className="text-xs text-slate-600 font-medium">
              Date: <strong className="text-slate-900">{sessionDate}</strong>
            </span>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Enrolled: <strong className="text-slate-900 font-bold">{roster.length} students</strong>
          </div>
        </div>
      </div>

      {/* VIEW MODE 1: SPEED ATTENDANCE MARKING */}
      {viewMode === 'marking' && (
        <div className="space-y-6">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm text-center">
              <span className="text-xs text-slate-500 block font-semibold mb-1">Total Enrolled</span>
              <span className="text-2xl font-black text-slate-900">{stats.total}</span>
            </div>
            <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200 shadow-sm text-center">
              <span className="text-xs text-emerald-700 block font-bold mb-1">Present</span>
              <span className="text-2xl font-black text-emerald-700">{stats.present}</span>
            </div>
            <div className="bg-rose-50/70 rounded-2xl p-4 border border-rose-200 shadow-sm text-center">
              <span className="text-xs text-rose-700 block font-bold mb-1">Absent</span>
              <span className="text-2xl font-black text-rose-700">{stats.absent}</span>
            </div>
            <div className="bg-amber-50/70 rounded-2xl p-4 border border-amber-200 shadow-sm text-center">
              <span className="text-xs text-amber-800 block font-bold mb-1">Late</span>
              <span className="text-2xl font-black text-amber-700">{stats.late}</span>
            </div>
            <div className="bg-slate-100/70 rounded-2xl p-4 border border-slate-200 shadow-sm text-center">
              <span className="text-xs text-slate-600 block font-bold mb-1">Unmarked</span>
              <span className="text-2xl font-black text-slate-700">{stats.unmarked}</span>
            </div>
            <div className="bg-indigo-50/70 rounded-2xl p-4 border border-indigo-200 shadow-sm text-center">
              <span className="text-xs text-indigo-700 block font-bold mb-1">Session Rate</span>
              <span className="text-2xl font-black text-indigo-700">{stats.rate}%</span>
            </div>
          </div>

          {/* ─── LIVE DYNAMIC QR ATTENDANCE STATION (FACULTY REAL-TIME CONTROL) ─── */}
          <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white border border-indigo-800/50 shadow-2xl relative overflow-hidden">
            {/* Background Decorative Rings */}
            <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-64 h-64 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

            <div className="relative z-10 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-indigo-900/60 pb-5">
                <div>
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-black uppercase tracking-wider">
                      Faculty Control Panel
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                      <Zap className="w-3 h-3 text-teal-300" />
                      Dynamic Anti-Cheat QR
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-white flex items-center gap-2">
                    <QrCode className="w-6 h-6 text-teal-400" />
                    <span>Real-Time Geofenced QR Attendance</span>
                  </h3>
                  <p className="text-xs text-indigo-200/80 mt-1">
                    Class: <strong className="text-white">{selectedDept} Sem {selectedSemester} Sec {selectedSection} • {currentSubject.code} ({currentSubject.name})</strong>
                  </p>
                </div>

                {/* Status Indicator */}
                <div className="flex items-center gap-3">
                  <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-black ${
                    facultyQrActive
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 animate-pulse'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}>
                    <span className={`w-2.5 h-2.5 rounded-full ${facultyQrActive ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                    <span>{facultyQrActive ? 'ATTENDANCE IS ON' : 'ATTENDANCE IS OFF'}</span>
                  </div>
                </div>
              </div>

              {/* Main Console Content: Ready vs Live ON */}
              {!facultyQrActive ? (
                /* Ready State: Pre-Attendance Settings */
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-8 space-y-4">
                    <p className="text-xs text-indigo-100 leading-relaxed">
                      Turn attendance ON when you are ready for students in your lecture to mark their presence.
                      Students must be physically located within <strong>100 meters of the campus</strong> and scan the unique QR code.
                      Each scan <strong>automatically changes the QR code</strong> to prevent screenshot sharing.
                    </p>

                    {/* Pre-flight Options */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      {/* Duration Selector */}
                      <div className="bg-slate-800/80 rounded-2xl p-4 border border-slate-700/80 space-y-2">
                        <label className="block text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                          <Timer className="w-4 h-4 text-teal-400" />
                          <span>QR Attendance Window Duration:</span>
                        </label>
                        <select
                          value={facultyQrDuration}
                          onChange={(e) => setFacultyQrDuration(parseInt(e.target.value, 10))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-teal-400 cursor-pointer"
                        >
                          <option value={5}>5 Minutes (Quick marking)</option>
                          <option value={10}>10 Minutes (Standard lecture)</option>
                          <option value={15}>15 Minutes (Extended window)</option>
                          <option value={30}>30 Minutes (Full period)</option>
                        </select>
                      </div>

                      {/* Geofence Enforcement Toggle */}
                      <div className="bg-slate-800/80 rounded-2xl p-4 border border-slate-700/80 space-y-2">
                        <label className="block text-xs font-bold text-indigo-200 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-teal-400" />
                          <span>Teacher live location (100m):</span>
                        </label>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs text-slate-300">
                            {facultyQrGeofenceRequired ? 'Auto GPS center · fixed 100m radius' : 'Geofence Disabled'}
                          </span>
                          <button
                            type="button"
                            disabled title="100m live geofence is always required"
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                              facultyQrGeofenceRequired ? 'bg-teal-500' : 'bg-slate-700'
                            }`}
                          >
                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              facultyQrGeofenceRequired ? 'translate-x-6' : 'translate-x-1'
                            }`} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Start Attendance Button */}
                  <div className="md:col-span-4 flex flex-col items-center justify-center p-4 bg-slate-800/40 rounded-2xl border border-indigo-900/40 text-center space-y-3">
                    <button
                      type="button"
                      onClick={handleStartFacultyQr}
                      disabled={isStartingQr}
                      className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-black text-sm shadow-xl hover:shadow-teal-500/25 transition-all transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {isStartingQr ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Generating Dynamic QR...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5 fill-current" />
                          <span>TURN ATTENDANCE ON</span>
                        </>
                      )}
                    </button>
                    <span className="text-[11px] text-indigo-300/70">
                      Activates live QR and begins accepting student scans
                    </span>
                  </div>
                </div>
              ) : (
                /* LIVE ACTIVE STATE: Interactive QR Display + Live Stats */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* Left: Large Live QR Code Display */}
                  <div className="lg:col-span-5 flex flex-col items-center justify-center space-y-3 bg-white p-6 rounded-3xl shadow-2xl border-4 border-teal-400">
                    <div className="text-center">
                      <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-900 text-[11px] font-black uppercase tracking-wider">
                        Scan with PlacePrep App
                      </span>
                    </div>

                    {facultyQrDataUrl ? (
                      <div className="relative group">
                        <img
                          src={facultyQrDataUrl}
                          alt="Live Attendance QR Code"
                          className="w-64 h-64 sm:w-72 sm:h-72 object-contain rounded-xl"
                        />
                        <div className="absolute inset-0 rounded-xl border-2 border-dashed border-teal-500/50 pointer-events-none animate-pulse" />
                      </div>
                    ) : (
                      <div className="w-64 h-64 flex items-center justify-center">
                        <Loader2 className="w-10 h-10 animate-spin text-teal-600" />
                      </div>
                    )}

                    <div className="text-center space-y-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-[11px] font-mono font-bold">
                        <RotateCcw className="w-3 h-3 text-teal-600 animate-spin" />
                        <span>Dynamic: Rotates after every scan</span>
                      </span>
                      <p className="text-[10px] text-slate-400 font-mono">
                        Session Token: {facultyQrToken ? facultyQrToken.slice(0, 24) + '...' : 'Generating...'}
                      </p>
                    </div>
                  </div>

                  {/* Right: Live Session Dashboard, Countdown Timer & Scanned List */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Live Stats Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {/* Timer */}
                      <div className="bg-slate-800/80 rounded-2xl p-4 border border-indigo-800/60 text-center">
                        <span className="text-[11px] text-indigo-300 uppercase font-black block mb-1">Time Remaining</span>
                        <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono flex items-center justify-center gap-1">
                          <Timer className="w-5 h-5 text-amber-400" />
                          <span>
                            {Math.floor(facultyQrRemainingSeconds / 60)}:
                            {(facultyQrRemainingSeconds % 60).toString().padStart(2, '0')}
                          </span>
                        </div>
                      </div>

                      {/* Scanned Counter */}
                      <div className="bg-slate-800/80 rounded-2xl p-4 border border-indigo-800/60 text-center">
                        <span className="text-[11px] text-indigo-300 uppercase font-black block mb-1">Students Verified</span>
                        <div className="text-2xl sm:text-3xl font-black text-teal-400 font-mono">
                          {facultyQrTotalScans}
                        </div>
                      </div>

                      {/* Geofence Status */}
                      <div className="col-span-2 sm:col-span-1 bg-slate-800/80 rounded-2xl p-4 border border-indigo-800/60 text-center">
                        <span className="text-[11px] text-indigo-300 uppercase font-black block mb-1">Geofence Check</span>
                        <div className="text-sm font-black text-emerald-400 mt-1.5 flex items-center justify-center gap-1">
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          <span>100m Active</span>
                        </div>
                      </div>
                    </div>

                    {/* Live Activity Feed */}
                    <div className="bg-slate-800/60 rounded-2xl p-4 border border-indigo-900/60 space-y-2">
                      <div className="flex items-center justify-between text-xs text-indigo-200 font-bold border-b border-slate-700/60 pb-2">
                        <span>Recent Real-Time Scans</span>
                        <span className="text-[11px] text-teal-300 flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
                          Live Database Stream
                        </span>
                      </div>

                      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                        {facultyQrRecentScans.length === 0 ? (
                          <div className="py-4 text-center text-xs text-slate-400">
                            Waiting for students to scan the live QR code...
                          </div>
                        ) : (
                          facultyQrRecentScans.map((scan, idx) => (
                            <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-slate-900/70 border border-slate-700/40 text-xs">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                <div>
                                  <strong className="text-white block">{scan.studentName || scan.studentId}</strong>
                                  <span className="text-[10px] text-slate-400 font-mono">Roll: {scan.studentRollNumber || 'N/A'}</span>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                  PRESENT
                                </span>
                                <span className="text-[10px] text-slate-400 block font-mono mt-0.5">
                                  {scan.recordedAt ? new Date(scan.recordedAt).toLocaleTimeString() : ''}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Turn Attendance OFF Button */}
                    <div className="pt-2 flex items-center justify-between gap-4">
                      <span className="text-xs text-indigo-200/80">
                        Closing the session stops new scans and saves final attendance.
                      </span>
                      <button
                        type="button"
                        onClick={handleStopFacultyQr}
                        disabled={isStoppingQr}
                        className="py-3 px-6 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-lg hover:shadow-rose-500/25 transition cursor-pointer flex items-center gap-2 disabled:opacity-50"
                      >
                        <Square className="w-4 h-4 fill-current" />
                        <span>TURN ATTENDANCE OFF</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {qrSessionManaged && <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-label="QR attendance result">
            <h3 className="font-bold text-slate-900">{facultyQrSnapshot.isQrActive ? 'Waiting for QR scans' : 'QR window closed · Absent students'}</h3>
            <p className="mt-1 text-xs text-slate-500">{facultyQrSnapshot.isQrActive ? 'Only students who scan successfully are marked Present. Others stay Unmarked until the window closes.' : 'These students did not submit a verified QR scan before closing. Attendance was saved automatically. You can now correct statuses and remarks below, then Save Attendance.'}</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">{(facultyQrSnapshot.isQrActive ? facultyQrSnapshot.pendingStudents : facultyQrSnapshot.absentStudents)?.map(student => <li key={student.studentId} className="flex justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm"><span className="font-semibold text-slate-700">{student.name || student.studentId}<span className="ml-2 text-xs font-normal text-slate-400">{student.rollNumber || ''}</span></span><span className={facultyQrSnapshot.isQrActive ? 'text-slate-400' : 'font-semibold text-rose-600'}>{facultyQrSnapshot.isQrActive ? 'Pending' : 'Absent'}</span></li>)}</ul>
            {!facultyQrSnapshot.isQrActive && facultyQrSnapshot.absentStudents?.length === 0 && <p className="mt-3 text-sm text-emerald-700">No students are awaiting a QR attendance result.</p>}
          </section>}

          {/* Speed Attendance Table Card */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Table Actions Header */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <div className="w-full sm:w-64">
                  <SearchBar
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    onClear={() => setSearchFilter('')}
                    placeholder="Search student name or roll #..."
                    size="sm"
                    resultCount={filteredRoster.length}
                    totalCount={roster.length}
                  />
                </div>
                {isLoading && (
                  <span className="flex items-center gap-1.5 text-xs text-indigo-600 font-semibold animate-pulse">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading roster...</span>
                  </span>
                )}
              </div>

              {/* Bulk Actions & Save Button */}
              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end">
                <button
                  onClick={handleMarkAllPresent}
                  disabled={!isAuthorized || qrMarkingLocked}
                  className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Mark All Present
                </button>
                <button
                  onClick={handleResetAll}
                  disabled={!isAuthorized || qrMarkingLocked}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All</span>
                </button>
                <button
                  onClick={handleSaveAttendance}
                  disabled={!isAuthorized || isSaving || qrMarkingLocked}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer shadow-md hover:shadow-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving Records...' : 'Save Attendance'}</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-12 text-center">#</th>
                    <th className="py-3.5 px-4">Roll Number</th>
                    <th className="py-3.5 px-4">Student Name</th>
                    <th className="py-3.5 px-4 text-center">One-Click Status Toggle</th>
                    <th className="py-3.5 px-4">Feedback / Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRoster.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400 font-medium">
                        No students found matching your search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredRoster.map((student, idx) => {
                      const entry = displayAttendanceRecords[student.studentId] || { status: 'UNMARKED', remarks: '' };
                      const currentStatus = entry.status || 'UNMARKED';

                      return (
                        <tr
                          key={student.studentId}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            currentStatus === 'PRESENT'
                              ? 'bg-emerald-50/20'
                              : currentStatus === 'ABSENT'
                              ? 'bg-rose-50/20'
                              : currentStatus === 'LATE'
                              ? 'bg-amber-50/20'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                            <span className="font-mono bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200">
                              {student.rollNumber}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{student.name}</div>
                            <div className="text-[11px] text-slate-400">{student.email}</div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {/* One-Click Status Controls: Present (Green), Absent (Red), Late (Yellow), Unmarked */}
                            <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                              {/* Present (Green) */}
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(student.studentId, 'PRESENT')}
                                disabled={!isAuthorized || qrMarkingLocked}
                                title="Mark Present (Green)"
                                className={`px-3 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-all flex items-center gap-1 ${
                                  currentStatus === 'PRESENT'
                                    ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/30'
                                    : 'text-emerald-700 hover:bg-emerald-100/70'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Present</span>
                              </button>

                              {/* Absent (Red) */}
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(student.studentId, 'ABSENT')}
                                disabled={!isAuthorized || qrMarkingLocked}
                                title="Mark Absent (Red)"
                                className={`px-3 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-all flex items-center gap-1 ${
                                  currentStatus === 'ABSENT'
                                    ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-500/30'
                                    : 'text-rose-700 hover:bg-rose-100/70'
                                }`}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Absent</span>
                              </button>

                              {/* Late (Yellow) */}
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(student.studentId, 'LATE')}
                                disabled={!isAuthorized || qrMarkingLocked}
                                title="Mark Late (Yellow)"
                                className={`px-3 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-all flex items-center gap-1 ${
                                  currentStatus === 'LATE'
                                    ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-400/30'
                                    : 'text-amber-800 hover:bg-amber-100/70'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Late</span>
                              </button>

                              {/* Default / Unmarked indicator */}
                              {currentStatus === 'UNMARKED' && (
                                <span className="px-2 py-1 text-[11px] font-bold text-slate-500 bg-white rounded-lg border border-slate-200">
                                  Unmarked
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              value={entry.remarks || ''}
                              onChange={(e) => handleRemarkChange(student.studentId, e.target.value)}
                              disabled={!isAuthorized || qrMarkingLocked}
                              placeholder="Optional remarks (e.g. 10m late, sports leave)"
                              className="w-full max-w-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-white"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Table Toolbar */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-4">
                <span>Showing {filteredRoster.length} of {roster.length} students</span>
                <span className="text-slate-300">•</span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Present
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 ml-2"></span> Absent
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ml-2"></span> Late
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400 ml-2"></span> Unmarked
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveAttendance}
                  disabled={!isAuthorized || isSaving || qrMarkingLocked}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Attendance'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 2: ATTENDANCE ROSTER REPORT (<75% SHORTAGE RADAR) */}
      {viewMode === 'report' && (
        <div className="space-y-6">
          {/* Shortage Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500 block mb-1">Classes Held</span>
                <span className="text-3xl font-black text-slate-900">{cumulativeReport?.classesHeld || 0}</span>
                <span className="text-[11px] text-slate-400 block mt-1">Recorded class sessions</span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500 block mb-1">Enrolled Students</span>
                <span className="text-3xl font-black text-slate-900">{cumulativeReport?.totalStudents || roster.length}</span>
                <span className="text-[11px] text-slate-400 block mt-1">In {selectedDept} Sem {selectedSemester}</span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-rose-50/70 rounded-2xl p-5 border border-rose-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-rose-700 block mb-1">Shortage Flagged (&lt;75%)</span>
                <span className="text-3xl font-black text-rose-700">{cumulativeReport?.shortageCount || 0}</span>
                <span className="text-[11px] text-rose-600 block mt-1">Require academic notice</span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-emerald-50/70 rounded-2xl p-5 border border-emerald-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-emerald-800 block mb-1">Average Attendance</span>
                <span className="text-3xl font-black text-emerald-700">{cumulativeReport?.averageAttendance ?? 'Not available'}%</span>
                <span className="text-[11px] text-emerald-600 block mt-1">Across all enrolled students</span>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Shortage Warning Banner */}
          {cumulativeReport?.shortageCount > 0 && (
            <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 sm:p-5 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-black text-rose-900">
                  Attendance Shortage Warning: {cumulativeReport.shortageCount} Student(s) Strictly Below 75%
                </h4>
                <p className="text-xs text-rose-700 mt-1">
                  University and AICTE regulations require a minimum 75.0% cumulative attendance for semester exam and campus placement drive eligibility. Students marked at exactly 75.0% meet the threshold; students strictly below 75% are highlighted below for immediate remedial counseling.
                </p>
              </div>
            </div>
          )}

          {/* Roster Report Table Card */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Report Toolbar */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-64">
                  <SearchBar
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    onClear={() => setSearchFilter('')}
                    placeholder="Search report by name or roll..."
                    size="sm"
                    resultCount={filteredReportRows.length}
                    totalCount={cumulativeReport?.roster?.length || 0}
                  />
                </div>

                {/* Filter buttons: All vs Shortage vs Eligible */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() => setReportStatusFilter('ALL')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      reportStatusFilter === 'ALL'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All Students
                  </button>
                  <button
                    onClick={() => setReportStatusFilter('SHORTAGE')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      reportStatusFilter === 'SHORTAGE'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-rose-700 hover:bg-rose-100/50'
                    }`}
                  >
                    Shortage (&lt;75%)
                  </button>
                  <button
                    onClick={() => setReportStatusFilter('ELIGIBLE')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                      reportStatusFilter === 'ELIGIBLE'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-emerald-700 hover:bg-emerald-100/50'
                    }`}
                  >
                    Eligible (≥75%)
                  </button>
                </div>
              </div>

              {/* Export to CSV */}
              <button
                onClick={() => exportAttendanceReportToCSV(cumulativeReport, currentSubject?.name)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs cursor-pointer shadow-sm transition-all flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>Export Report to CSV</span>
              </button>
            </div>

            {/* Report Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-12 text-center">#</th>
                    <th className="py-3.5 px-4">Roll Number</th>
                    <th className="py-3.5 px-4">Student Name</th>
                    <th className="py-3.5 px-4 text-center">Classes Attended</th>
                    <th className="py-3.5 px-4 text-center">Classes Held</th>
                    <th className="py-3.5 px-4 text-center">Attendance %</th>
                    <th className="py-3.5 px-4 text-center">Current Status ({sessionDate})</th>
                    <th className="py-3.5 px-4 text-center">Eligibility / Alert</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredReportRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                        No report rows matching the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredReportRows.map((row, idx) => {
                      const isShortage = row.shortageWarning;
                      const isExact75 = row.attendancePercentage === 75.0 && row.classesHeld > 0;

                      return (
                        <tr
                          key={row.studentId}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            isShortage ? 'bg-rose-50/20' : ''
                          }`}
                        >
                          <td className="py-3 px-4 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200">
                              {row.rollNumber}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{row.name}</div>
                            <div className="text-[11px] text-slate-400">{row.email}</div>
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-800">
                            {row.classesAttended}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-slate-600">
                            {row.classesHeld}
                          </td>
                          <td className="py-3 px-4 text-center font-black">
                            <span className={`px-2.5 py-1 rounded-lg text-xs ${
                              row.classesHeld === 0
                                ? 'bg-slate-100 text-slate-600'
                                : isShortage
                                ? 'bg-rose-100 text-rose-800 font-black'
                                : isExact75
                                ? 'bg-amber-100 text-amber-900 font-black'
                                : 'bg-emerald-100 text-emerald-800 font-black'
                            }`}>
                              {row.classesHeld === 0 ? 'N/A (0 held)' : `${row.attendancePercentage}%`}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              row.currentStatus === 'PRESENT'
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.currentStatus === 'ABSENT'
                                ? 'bg-rose-100 text-rose-800'
                                : row.currentStatus === 'LATE'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}>
                              {row.currentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {row.classesHeld === 0 ? (
                              <span className="text-slate-400 font-medium text-xs">
                                No sessions recorded
                              </span>
                            ) : isShortage ? (
                              /* Visible alert for strictly below 75% per requirement */
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-black text-xs">
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                <span>Shortage (&lt;75%)</span>
                              </span>
                            ) : isExact75 ? (
                              /* Boundary test: Exactly 75.0% is NOT flagged as shortage */
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-black text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" />
                                <span>75.0% Minimum Met</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Eligible</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Report Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                Formula: <code className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-[11px] text-slate-700">Attendance % = (Classes Attended / Classes Held) × 100</code>
              </div>
              <div>
                * Both <strong className="text-emerald-700">Present</strong> and <strong className="text-amber-700">Late</strong> count towards Attended Classes.
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      )}
    </div>
  );
}
