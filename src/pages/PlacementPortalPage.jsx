import ProfilePopover from '../components/profile/ProfilePopover';
import { getProfileMetrics, displayValue } from '../services/profileMetrics';
import { DriveApi, WorkflowApi, CompanyApi, ApplicationApi, UserApi, request } from '../services/api';
import React, { useRef, useState, useMemo, useEffect } from 'react';
import {
  Briefcase,
  Building2,
  Users,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  ArrowLeft,
  Search,
  Filter,
  FileText,
  Sparkles,
  Award,
  Layers,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  Upload,
  Download,
  ExternalLink,
  Code2,
  Video,
  Bell,
  Send,
  MessageSquare,
  ShieldCheck,
  CheckSquare,
  Plus,
  FileSpreadsheet,
  Lock,
  Eye,
  GraduationCap,
  Sliders,
  HelpCircle,
  BookmarkCheck,
  PhoneCall,
  UserCheck,
  UserX,
  FileCheck,
  Building,
  Target,
  User,
  ChevronDown,
  LogOut,
  Compass,
  Mail,
  School,
  Trash2,
  Star,
  X,
  Info
} from 'lucide-react';
import {
  getCurrentUser,
  setCurrentUser,
  setPortalRole,
  getGraduationBatch,
  getUpcomingDrives,
  addDrive,
  updateDriveRoundsConfig,
  getDriveRoundsConfig,
  getEligibilityMatrix,
  getLiveSessions,
  getLiveSessionsForStudent,
  addLiveSession,
  rsvpLiveSession,
  getOffCampusCompanies,
  addOffCampusCompany,
  getPushNotifications,
  broadcastPushNotification,
  markNotificationAsRead,
  getFeedbackLoop,
  addFeedbackLoopEntry,
  getInternships,
  addInternship
} from '../services/storage';
import { INITIAL_CANDIDATES_PIPELINE } from '../data/selectionWorkflowData';
import SearchBar from '../components/ui/SearchBar';
import PortalModuleCards from '../components/PortalModuleCards';
import ReportsExporterPage from './ReportsExporterPage';
import UserProfileModal from '../components/profile/UserProfileModal';
import DirectorPlacementAnalytics from '../components/placement/DirectorPlacementAnalytics';
import DirectorLiveSessionsView from '../components/placement/DirectorLiveSessionsView';
import OpportunitiesHubView from '../components/opportunities/OpportunitiesHubView';
import placementWorkflowHero from '../assets/images/placement-workflow-hero.png';

// Standard Role Metadata for labels
const ROLE_METAS = {
  tpo: { label: 'TPO Officer', icon: Building2, desc: 'Full placement operations & drive governance' },
  coordinator: { label: 'Coordinator', icon: Users, desc: 'Manage assigned drives & logistics' },
  hr: { label: 'Recruiter', icon: Briefcase, desc: 'Assigned company hiring & candidate shortlists' },
  recruiter: { label: 'Recruiter', icon: Briefcase, desc: 'Assigned company hiring & candidate shortlists' },
  director: { label: 'Director', icon: ShieldCheck, desc: 'Executive intelligence & aggregate statistics' },
  student: { label: 'Student', icon: GraduationCap, desc: 'Eligible drives, self-eligibility & applications' }
};

export default function PlacementPortalPage({ onNavigate, onSelectCompany, onSelectQuestion }) {
  // User profile strictly fixed based on authentic logged in session
  const [currentUser, setCurrentUserState] = useState(() => getCurrentUser() || {});
  const rawRole = (currentUser?.role || 'student').toLowerCase();
  const activeRole = ['hr', 'recruiter'].includes(rawRole) ? 'hr' :
                     ['coordinator', 'student', 'director'].includes(rawRole) ? rawRole : 'tpo';

  const roleMeta = ROLE_METAS[activeRole] || ROLE_METAS.tpo;
  const isTPO = activeRole === 'tpo';
  const isCoordinator = activeRole === 'coordinator';
  const isRecruiter = activeRole === 'hr';
  const isDirector = activeRole === 'director';
  const isStudent = activeRole === 'student';

  const [activeTab, setActiveTab] = useState(() => {
    if (['hr', 'recruiter'].includes(rawRole)) return 'live-sessions';
    return 'drives';
  });

  useEffect(() => {
    if (isRecruiter && ['drives', 'reports-exporter', 'eligibility-criteria', 'internships', 'off-campus'].includes(activeTab)) {
      setActiveTab('live-sessions');
    }
  }, [isRecruiter, activeTab]);

  // Reset scroll to top on portal tab change so SearchBar and top content stay in view
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
    if (typeof document !== 'undefined') {
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  }, [activeTab]);
  const profileTriggerRef = useRef(null);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const [isFullProfileModalOpen, setIsFullProfileModalOpen] = useState(false);

  // Keep currentUser synced when profile is saved or updated remotely
  useEffect(() => {
    const handleProfileUpdate = () => {
      setCurrentUserState(getCurrentUser());
    };
    window.addEventListener('profile-updated', handleProfileUpdate);

    // Fetch freshest student profile from backend database
    const user = getCurrentUser();
    if (user?.email && user?.role === 'student') {
      UserApi.getStudentFullProfile(user.email).then((remoteData) => {
        if (!remoteData) return;
        let parsed = remoteData;
        if (typeof remoteData === 'string') {
          try { parsed = JSON.parse(remoteData); } catch {}
        }
        if (parsed?.user) {
          const merged = { ...user, ...parsed.user };
          setCurrentUserState(merged);
          setCurrentUser(merged);
        } else if (parsed?.basicDetails) {
          const merged = {
            ...user,
            name: parsed.basicDetails.fullName || user.name,
            phone: parsed.basicDetails.phone || user.phone,
            branch: parsed.educationDetails?.branch || user.branch,
            college: parsed.educationDetails?.college || user.college,
            rollNumber: parsed.educationDetails?.rollNumber || user.rollNumber,
            graduationBatch: parsed.educationDetails?.graduationBatch || user.graduationBatch,
            cgpa: parsed.educationDetails?.cgpa !== undefined ? parsed.educationDetails.cgpa : user.cgpa,
          };
          setCurrentUserState(merged);
          setCurrentUser(merged);
        }
      }).catch(() => {});
    }

    return () => window.removeEventListener('profile-updated', handleProfileUpdate);
  }, []);

  // State collections
  const [drives, setDrives] = useState(() => getUpcomingDrives());
  const [eligibilityMatrix, setEligibilityMatrix] = useState(() => getEligibilityMatrix());
  const [liveSessions, setLiveSessions] = useState(() => getLiveSessions());
  const [offCampus, setOffCampus] = useState(() => getOffCampusCompanies());
  const [notifications, setNotifications] = useState(() => getPushNotifications());
  const [feedbackLoop, setFeedbackLoop] = useState(() => getFeedbackLoop());
  const [internships, setInternships] = useState(() => getInternships());
  const [candidates, setCandidates] = useState(() => JSON.parse(localStorage.getItem('placeprep_candidates_pipeline') || '[]'));
  const [myApplications, setMyApplications] = useState([]);
  const [registeredCompanies, setRegisteredCompanies] = useState([]);
  const [dataError, setDataError] = useState('');
  const academicMetrics = getProfileMetrics(currentUser || {});
  useEffect(() => {
    let cancelled = false;
    const sources = [[() => DriveApi.getAll(), setDrives], [() => WorkflowApi.getCandidates(), setCandidates], [() => CompanyApi.getAll(), setRegisteredCompanies], [() => ApplicationApi.getMyApplications(), setMyApplications], [() => request('/opportunities/internships'), setInternships], [() => request('/notifications'), setNotifications]];
    Promise.allSettled(sources.map(async ([fetcher, setter]) => { const data = await fetcher(); if (!cancelled && Array.isArray(data)) setter(data); })).then(results => { if (!cancelled && results.some(result => result.status === 'rejected')) setDataError('Some live records could not be loaded. Only previously saved records are shown.'); });
    return () => { cancelled = true; };
  }, []);

  // Student specific mock applications / tracking
  const [appliedDrives, setAppliedDrives] = useState({});
  const [portalDriveSearch, setPortalDriveSearch] = useState('');
  const [portalCriteriaSearch, setPortalCriteriaSearch] = useState('');
  const [portalCandidateSearch, setPortalCandidateSearch] = useState('');
  const [portalInternshipSearch, setPortalInternshipSearch] = useState('');
  const [portalOffCampusSearch, setPortalOffCampusSearch] = useState('');
  const [appliedInternships, setAppliedInternships] = useState({});
  const [studentOffCampusList, setStudentOffCampusList] = useState(() => JSON.parse(localStorage.getItem('placeprep_my_off_campus') || '[]'));

  // Student self-eligibility tester state
  const studentProfile = { name: currentUser?.name || '', rollNumber: currentUser?.rollNumber || '', branch: currentUser?.branch || '', batch: currentUser?.graduationBatch || '', cgpa: academicMetrics.cgpa, backlogs: academicMetrics.backlogs, tenthPercent: academicMetrics.tenthPercentage, twelfthPercent: academicMetrics.twelfthPercentage };

  // Modals & Feedback form states
  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);
  const [driveForm, setDriveForm] = useState({
    companyName: '',
    role: '',
    ctc: '',
    driveDate: '',
    venue: '',
    minCgpa: 6.5,
    maxBacklogs: 0,
    eligibleBatches: '',
    allowedBranches: ''
  });

  // Dynamic Interview Round Configuration State
  const [numberOfRounds, setNumberOfRounds] = useState(4);
  const [configuredRounds, setConfiguredRounds] = useState([
    { roundNumber: 1, name: 'Online Assessment', description: 'Aptitude, Core CS & Coding Evaluation' },
    { roundNumber: 2, name: 'Technical Interview – Round 1', description: 'Data Structures & Problem Solving' },
    { roundNumber: 3, name: 'Technical Interview – Round 2', description: 'System Design & In-Depth Discussion' },
    { roundNumber: 4, name: 'HR & Final Selection', description: 'Culture Fit, Behavioral & Offer Formalities' }
  ]);

  const handleNumberOfRoundsChange = (val) => {
    const count = Math.max(1, Math.min(10, parseInt(val, 10) || 1));
    setNumberOfRounds(count);
    setConfiguredRounds((prev) => {
      if (prev.length === count) return prev;
      if (prev.length < count) {
        const defaultNames = [
          'Online Assessment',
          'Technical Interview – Round 1',
          'Technical Interview – Round 2',
          'Technical Interview – Round 3',
          'Managerial Interview',
          'HR Interview',
          'Executive Fitment',
          'Final Selection',
          'Onboarding & Offer Rollout',
          'Specialist Evaluation'
        ];
        const updated = [...prev];
        for (let i = prev.length; i < count; i++) {
          updated.push({
            roundNumber: i + 1,
            name: defaultNames[i] || `Interview Round ${i + 1}`,
            description: ''
          });
        }
        return updated;
      } else {
        return prev.slice(0, count);
      }
    });
  };

  const handleAddRound = () => {
    if (configuredRounds.length >= 10) {
      showToast('Maximum 10 interview rounds allowed per drive.');
      return;
    }
    const nextNum = configuredRounds.length + 1;
    const updated = [
      ...configuredRounds,
      {
        roundNumber: nextNum,
        name: `Interview Round ${nextNum}`,
        description: ''
      }
    ];
    setConfiguredRounds(updated);
    setNumberOfRounds(updated.length);
  };

  const handleRemoveRound = (idxToRemove) => {
    if (configuredRounds.length <= 1) {
      showToast('A hiring drive must have at least 1 interview round.');
      return;
    }
    const updated = configuredRounds
      .filter((_, idx) => idx !== idxToRemove)
      .map((r, idx) => ({ ...r, roundNumber: idx + 1 }));
    setConfiguredRounds(updated);
    setNumberOfRounds(updated.length);
  };

  const handleRoundFieldChange = (index, field, value) => {
    setConfiguredRounds((prev) =>
      prev.map((r, idx) => (idx === index ? { ...r, [field]: value } : r))
    );
  };

  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    category: 'Drive Update',
    priority: 'High',
    targetAudience: isRecruiter ? 'Assigned Company Candidates' : isCoordinator ? 'Assigned Student Cohort' : 'All Final & Pre-Final Students'
  });

  const [isLiveModalOpen, setIsLiveModalOpen] = useState(false);
  const [liveForm, setLiveForm] = useState({
    companyName: '',
    title: '',
    speaker: '',
    date: '',
    time: '',
    platform: 'Google Meet',
    joinUrl: '',
    agenda: ''
  });

  const [isInternModalOpen, setIsInternModalOpen] = useState(false);
  const [internForm, setInternForm] = useState({
    companyName: '',
    role: '',
    stipend: '',
    duration: '',
    location: '',
    minCgpa: 7.0,
    deadline: ''
  });

  const [isOffCampusModalOpen, setIsOffCampusModalOpen] = useState(false);
  const [offCampusForm, setOffCampusForm] = useState({
    companyName: '',
    role: '',
    ctc: '',
    appliedDate: new Date().toISOString().split('T')[0],
    status: 'Application Submitted',
    link: ''
  });

  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackForm, setFeedbackForm] = useState({
    companyName: '',
    driveId: '',
    rating: 5,
    difficulty: 'Moderate',
    comments: '',
    categoryFeedback: {},
    category: isStudent ? 'Student Feedback' : 'Recruiter Assessment'
  });

  useEffect(() => {
    if (!isFeedbackModalOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleFeedbackKeys = (event) => {
      if (event.key === 'Escape') setIsFeedbackModalOpen(false);
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector('[aria-labelledby="placement-feedback-title"]');
      const controls = dialog?.querySelectorAll('button:not(:disabled), select, textarea, input:checked');
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleFeedbackKeys);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleFeedbackKeys);
      previousFocus?.focus();
    };
  }, [isFeedbackModalOpen]);

  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  const getInitials = (name = 'User') => {
    return name
      .split(' ')
      .filter(Boolean)
      .map(part => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U';
  };

  const handleSignOut = () => {
    localStorage.removeItem('placeprep_current_user');
    localStorage.removeItem('placeprep_portal_role');
    onNavigate('auth-portal');
  };

  // Tab definitions strictly mapped to user's RBAC matrix table:
  // - Student has âŒ on Reports Exporter -> Filtered out for student
  // - Recruiter has âŒ on Off-Campus Finder -> Filtered out for recruiter
  // Authenticated Recruiter Organization & Company Association
  const recruiterCompany = useMemo(() => {
    if (!isRecruiter) return '';
    return (currentUser?.company || currentUser?.badge || currentUser?.organization || currentUser?.branch || '').trim();
  }, [isRecruiter, currentUser]);

  const recruiterFeedbackDrives = useMemo(() => {
    if (!isRecruiter) return drives;
    if (!recruiterCompany) return [];
    const target = recruiterCompany.toLowerCase();
    return drives.filter(d => {
      const cName = (d.companyName || '').toLowerCase().trim();
      const cId = (d.companyId || '').toLowerCase().trim();
      return cName === target || cId === target || cName.includes(target) || target.includes(cName);
    });
  }, [drives, isRecruiter, recruiterCompany]);

  const recruiterFeedbackList = useMemo(() => {
    if (!isRecruiter) return feedbackLoop;
    if (!recruiterCompany) return [];
    const target = recruiterCompany.toLowerCase();
    return feedbackLoop.filter(item => {
      const cName = (item.companyName || '').toLowerCase().trim();
      const cId = (item.companyId || '').toLowerCase().trim();
      return cName === target || cId === target || cName.includes(target) || target.includes(cName);
    });
  }, [feedbackLoop, isRecruiter, recruiterCompany]);

  const allNavTabs = [
    {
      id: 'drives',
      label: '1. Upcoming Drives',
      icon: Briefcase,
      badge: `${drives.length} Drives`,
      description: isStudent ? 'Eligible corporate hiring drives & active applications' : 'Schedule, packages, parameters and company drives',
      excludedRoles: ['hr', 'recruiter']
    },
    {
      id: 'reports-exporter',
      label: '2. Reports Exporter',
      icon: FileSpreadsheet,
      badge: 'Excel / CSV',
      description: 'Audit logs, placement census & eligible candidates report',
      roles: ['tpo', 'coordinator', 'director']
    },
    {
      id: 'eligibility-criteria',
      label: isStudent ? '3. My Eligibility Check' : '3. Company Eligibility',
      icon: CheckSquare,
      badge: isStudent ? 'Live Validator' : `${eligibilityMatrix.length} Cutoffs`,
      description: isStudent ? 'Real-time CGPA, 10th/12th & backlog cutoff check' : 'Cutoff criteria thresholds, bonds and academic criteria',
      excludedRoles: ['hr', 'recruiter']
    },
    {
      id: 'live-sessions',
      label: isDirector ? '4. Live Sessions & Webinars' : isRecruiter ? '1. Live Sessions' : '4. Live Sessions',
      icon: Video,
      badge: `${liveSessions.length} Webinars`,
      description: isDirector
        ? 'Executive scheduling of PPTs & webinars with smart student notifications'
        : isStudent
        ? 'Attend corporate pre-placement talks & live webinars'
        : 'Schedule interactive pre-placement talks and video rooms'
    },
    {
      id: 'shortlisted',
      label: isStudent ? '5. My Shortlist Status' : isDirector ? '5. Placement Round Analytics' : isRecruiter ? '2. Shortlisted Students' : '5. Shortlisted Students',
      icon: Users,
      badge: isStudent ? 'Pipeline' : isDirector ? '8 Drives Analytics' : `${candidates.length} Candidates`,
      description: isStudent
        ? 'Round-wise interview progress and evaluation scores'
        : isDirector
        ? 'Company-wise & round-wise student selection analytics'
        : 'Multi-round candidate evaluation and advancement funnel'
    },
    {
      id: 'internships',
      label: '6. Internship Details',
      icon: Award,
      badge: `${internships.length} Openings`,
      description: isStudent ? 'Apply for verified summer internships & PPO tracks' : 'Manage corporate internships, stipends and PPO conversions',
      excludedRoles: ['hr', 'recruiter']
    },
    {
      id: 'feedback-loop',
      label: isRecruiter ? '3. Feedback' : '7. Feedback (TPO)',
      icon: MessageSquare,
      badge: isRecruiter ? `${recruiterFeedbackList.length} Reviews` : `${feedbackLoop.length} Reviews`,
      description: isStudent ? 'Share your interview and recruitment drive experience' : isRecruiter ? 'Recruitment drive quality evaluation & ratings' : '3-way continuous quality feedback loop & ratings'
    },
    {
      id: 'off-campus',
      label: isStudent ? '8. My Off-Campus' : '8. Off-Campus Finder',
      icon: ExternalLink,
      badge: isStudent ? `${studentOffCampusList.length} Tracked` : `${offCampus.length} National`,
      description: isStudent ? 'Track your external applications and verify offers' : 'National corporate drives and external job opportunities',
      roles: ['tpo', 'coordinator', 'director', 'student']
    },
    {
      id: 'push-notifications',
      label: isRecruiter ? '4. Push Notifications' : '9. Push Notifications',
      icon: Bell,
      badge: `${notifications.length} Alerts`,
      description: isStudent ? 'Real-time drive announcements and emergency alerts' : 'Broadcast priority notifications across student portals'
    }
  ];

  // Strictly filter tabs based on active role
  const visibleNavTabs = allNavTabs.filter(tab => {
    if (isRecruiter && (tab.excludedRoles?.includes('hr') || tab.excludedRoles?.includes('recruiter') || ['drives', 'reports-exporter', 'eligibility-criteria', 'internships', 'off-campus'].includes(tab.id))) {
      return false;
    }
    if (tab.excludedRoles && tab.excludedRoles.includes(activeRole)) {
      return false;
    }
    if (tab.roles && !tab.roles.includes(activeRole)) {
      return false;
    }
    return true;
  });

  // Smooth scroll handler on card selection
  const handleCardSelect = (tabId) => {
    setActiveTab(tabId);
    setTimeout(() => {
      const target = document.getElementById('placement-feature-content');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  // Action handlers
  const handleBroadcast = (e) => {
    e.preventDefault();
    if (!broadcastForm.title || !broadcastForm.message) return;
    const updated = broadcastPushNotification(broadcastForm);
    setNotifications(updated);
    setIsBroadcastModalOpen(false);
    setBroadcastForm({
      title: '',
      message: '',
      category: 'Drive Update',
      priority: 'High',
      targetAudience: isRecruiter ? 'Assigned Company Candidates' : 'All Final & Pre-Final Students'
    });
    showToast('Push alert dispatched successfully!');
  };

  const handleCreateLiveSession = (e) => {
    e.preventDefault();
    if (!liveForm.title || !liveForm.speaker) return;
    const newSession = {
      id: `live-${Date.now()}`,
      ...liveForm,
      rsvpsCount: 0,
      isLiveNow: false,
      status: 'Scheduled'
    };
    const updated = addLiveSession(newSession);
    setLiveSessions(updated);
    setIsLiveModalOpen(false);
    showToast(`Live session "${liveForm.title}" published!`);
  };

  const handleCreateDrive = async (e) => {
    e.preventDefault();
    if (!driveForm.companyName?.trim() || !driveForm.role?.trim()) {
      showToast('Please specify both Company Name and Role Title.');
      return;
    }

    // Check duplicate drive submissions
    const isDuplicate = drives.some(
      (d) =>
        d.companyName?.trim().toLowerCase() === driveForm.companyName.trim().toLowerCase() &&
        d.role?.trim().toLowerCase() === driveForm.role.trim().toLowerCase()
    );

    if (isDuplicate) {
      showToast(`Drive for "${driveForm.companyName.trim()}" (${driveForm.role.trim()}) already exists.`);
      return;
    }

    // Validate interview rounds
    if (!configuredRounds || configuredRounds.length === 0) {
      showToast('Please configure at least 1 interview round.');
      return;
    }

    const roundNamesSeen = new Set();
    for (let i = 0; i < configuredRounds.length; i++) {
      const r = configuredRounds[i];
      const name = r.name?.trim();
      if (!name) {
        showToast(`Round ${i + 1} must have a valid name.`);
        return;
      }
      const lower = name.toLowerCase();
      if (roundNamesSeen.has(lower)) {
        showToast(`Duplicate round name "${name}" detected. Round names must be distinct.`);
        return;
      }
      roundNamesSeen.add(lower);
    }

    const finalRoundConfigs = configuredRounds.map((r, idx) => ({
      roundNumber: idx + 1,
      name: r.name.trim(),
      description: r.description?.trim() || ''
    }));
    const finalRoundsList = finalRoundConfigs.map((r) => r.name);
    const roundConfigsJson = JSON.stringify(finalRoundConfigs);

    const newDrive = {
      id: `drv-${Date.now()}`,
      driveId: `drv-${Date.now()}`,
      companyId: driveForm.companyName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      companyName: driveForm.companyName.trim(),
      role: driveForm.role.trim(),
      ctc: driveForm.ctc?.trim() || '₹6.00 LPA - ₹10.00 LPA',
      driveDate: driveForm.driveDate || new Date().toISOString().split('T')[0],
      venue: driveForm.venue?.trim() || 'Auditorium Hall A & Tech Labs',
      status: 'Verified Upcoming Drive',
      minCgpa: parseFloat(driveForm.minCgpa) || 6.5,
      maxBacklogs: parseInt(driveForm.maxBacklogs, 10) || 0,
      eligibleBatches: (driveForm.eligibleBatches || '2024, 2025, 2026')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      allowedBranches: (driveForm.allowedBranches || 'CSE, IT, ECE, EE')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isRegistered: false,
      totalRounds: finalRoundConfigs.length,
      rounds: finalRoundsList,
      roundConfigs: finalRoundConfigs,
      roundConfigsJson: roundConfigsJson
    };

    // Save locally via storage helper
    try {
      addDrive(newDrive);
      updateDriveRoundsConfig(newDrive.id, finalRoundsList, finalRoundConfigs);
      updateDriveRoundsConfig(newDrive.companyId, finalRoundsList, finalRoundConfigs);
    } catch (err) {
      console.warn('Local storage addDrive error:', err);
    }

    // Update local state immediately
    setDrives((prev) => [newDrive, ...prev]);

    // Save to remote backend database
    try {
      await DriveApi.create(newDrive);
    } catch (err) {
      console.warn('Backend DriveApi.create sync warning (persisted locally):', err);
    }

    // Reset form and close modal
    setDriveForm({
      companyName: '',
      role: '',
      ctc: '',
      driveDate: '',
      venue: '',
      minCgpa: 6.5,
      maxBacklogs: 0,
      eligibleBatches: '',
      allowedBranches: ''
    });
    setNumberOfRounds(4);
    setConfiguredRounds([
      { roundNumber: 1, name: 'Online Assessment', description: 'Aptitude, Core CS & Coding Evaluation' },
      { roundNumber: 2, name: 'Technical Interview – Round 1', description: 'Data Structures & Problem Solving' },
      { roundNumber: 3, name: 'Technical Interview – Round 2', description: 'System Design & In-Depth Discussion' },
      { roundNumber: 4, name: 'HR & Final Selection', description: 'Culture Fit, Behavioral & Offer Formalities' }
    ]);
    setIsDriveModalOpen(false);
    showToast(`Campus hiring drive for ${newDrive.companyName} with ${finalRoundConfigs.length} interview rounds created successfully!`);
  };

  const handleCreateInternship = (e) => {
    e.preventDefault();
    if (!internForm.companyName || !internForm.role) return;
    const newIntern = {
      id: `intern-${Date.now()}`,
      ...internForm,
      eligibleBatches: [],
      branches: [],
      status: 'Actively Hiring',
      applicationUrl: ''
    };
    const updated = addInternship(newIntern);
    setInternships(updated);
    setIsInternModalOpen(false);
    showToast(`Internship opportunity for ${internForm.companyName} added!`);
  };

  const handleAddOffCampus = (e) => {
    e.preventDefault();
    if (!offCampusForm.companyName || !offCampusForm.role) return;
    const newEntry = {
      id: `soc-${Date.now()}`,
      ...offCampusForm
    };
    setStudentOffCampusList([newEntry, ...studentOffCampusList]);
    setIsOffCampusModalOpen(false);
    showToast(`Logged off-campus application for ${offCampusForm.companyName}!`);
  };

  const handleSubmitFeedback = (e) => {
    e.preventDefault();
    setFeedbackError('');

    const compName = (feedbackForm.companyName || '').trim();
    if (!compName) {
      setFeedbackError('Please select a company placement drive.');
      return;
    }

    if (isRecruiter) {
      if (!recruiterCompany) {
        setFeedbackError('No verified company organization is linked to your recruiter profile.');
        return;
      }
      const target = recruiterCompany.toLowerCase();
      const formComp = compName.toLowerCase();
      if (!formComp.includes(target) && !target.includes(formComp)) {
        setFeedbackError(`Unauthorized: You are only permitted to submit assessments for ${recruiterCompany} drives.`);
        return;
      }
    }

    const categoryFeedback = Object.fromEntries(['Interview', 'HR', 'Technical', 'Company', 'Management'].map(category => [category, (feedbackForm.categoryFeedback?.[category] || '').trim()]));
    const commentsTrimmed = Object.entries(categoryFeedback).filter(([, value]) => value).map(([category, value]) => `${category}: ${value}`).join('\n\n') || (feedbackForm.comments || '').trim();
    if (commentsTrimmed.length < 10) {
      setFeedbackError('Detailed Remarks must be at least 10 characters long.');
      return;
    }
    if (commentsTrimmed.length > (isRecruiter ? 2000 : 5200)) {
      setFeedbackError('Detailed Remarks cannot exceed 2000 characters.');
      return;
    }

    const ratingVal = Math.min(5, Math.max(1, parseInt(feedbackForm.rating, 10) || 5));

    const newEntry = {
      companyName: compName,
      driveId: feedbackForm.driveId || '',
      driveDate: new Date().toISOString().split('T')[0],
      status: 'Feedback Logged',
      categoryFeedback,
      studentRatingAvg: isStudent ? ratingVal : 4.8,
      studentFeedbackSummary: isStudent ? commentsTrimmed : 'Candidate appreciated smooth coordination.',
      tpoAssessment: 'Acknowledged by TPO cell. Logged for quarterly placement review.',
      companyRecruiterRating: isRecruiter ? ratingVal : 4.5,
      companyRecruiterComments: isRecruiter ? commentsTrimmed : 'Candidate aptitude was strong.',
      recruiterName: currentUser?.name || 'Recruiter',
      recruiterEmail: currentUser?.email || 'recruiter@company.com'
    };

    if (isRecruiter) {
      FeedbackApi.submitRecruiterFeedback({
        driveId: feedbackForm.driveId || compName,
        companyName: compName,
        overallRating: ratingVal,
        hiringRemarks: commentsTrimmed,
        recruiterName: currentUser?.name || 'Recruiter',
        recruiterEmail: currentUser?.email || 'recruiter@company.com'
      }).catch(() => {});
    }

    const updated = addFeedbackLoopEntry(newEntry);
    setFeedbackLoop(updated);
    setIsFeedbackModalOpen(false);
    setFeedbackForm({ companyName: '', driveId: '', rating: 5, difficulty: 'Moderate', comments: '', categoryFeedback: {}, category: isStudent ? 'Student Feedback' : 'Recruiter Assessment' });
    showToast(isRecruiter ? 'Recruiter assessment submitted successfully!' : 'Feedback submitted and recorded into TPO intelligence loop!');
  };

  const handleRsvpSession = (sessionId) => {
    const updated = rsvpLiveSession(sessionId);
    setLiveSessions(updated);
    showToast('RSVP confirmed! Added to your student schedule.');
  };

  const handleApplyDrive = (driveId, companyName) => {
    setAppliedDrives(prev => ({ ...prev, [driveId]: true }));
    showToast(`Application successfully registered for ${companyName}!`);
  };

  const handleApplyInternship = (internId, companyName) => {
    setAppliedInternships(prev => ({ ...prev, [internId]: true }));
    showToast(`Applied for ${companyName} internship! Status: Under Review`);
  };

  const handleCandidateStatusChange = (candId, newStatus) => {
    setCandidates(prev => prev.map(c => c.id === candId ? { ...c, status: newStatus } : c));
    showToast(`Updated candidate status to: ${newStatus}`);
  };

  // Filter drives for specific roles
  const displayedDrives = useMemo(() => {
    if (isRecruiter) {
      if (!recruiterCompany) return [];
      const target = recruiterCompany.toLowerCase();
      return drives.filter(d => {
        const driveComp = (d.companyName || '').toLowerCase().trim();
        const driveCompId = (d.companyId || '').toLowerCase().trim();
        return driveComp === target || driveCompId === target || driveComp.includes(target) || target.includes(driveComp);
      });
    }
    if (isStudent) {
      return drives.filter(d => !d.eligibleBatches || d.eligibleBatches.includes(currentUser.graduationBatch) || d.eligibleBatches.includes('all'));
    }
    return drives;
  }, [drives, isRecruiter, isStudent, recruiterCompany, currentUser]);

  const DRIVES_PER_PAGE = 5;
  const [drivesPage, setDrivesPage] = useState(1);

  // Filter and sort drives for specific roles (latest drive first)
  const sortedDrives = useMemo(() => {
    const list = [...displayedDrives];
    list.sort((a, b) => {
      const dateA = new Date(a.driveDate || 0).getTime();
      const dateB = new Date(b.driveDate || 0).getTime();
      if (!isNaN(dateA) && !isNaN(dateB) && dateB !== dateA) {
        return dateB - dateA; // latest date first
      }
      return (b.id || 0) - (a.id || 0);
    });
    return list;
  }, [displayedDrives]);

  const totalDrivesPages = Math.ceil(sortedDrives.length / DRIVES_PER_PAGE) || 1;
  const paginatedDrives = useMemo(() => {
    const startIndex = (drivesPage - 1) * DRIVES_PER_PAGE;
    return sortedDrives.slice(startIndex, startIndex + DRIVES_PER_PAGE);
  }, [sortedDrives, drivesPage]);

  const studentEligibleLiveSessions = useMemo(() => {
    if (!isStudent) return liveSessions;
    return getLiveSessionsForStudent(currentUser, drives);
  }, [liveSessions, isStudent, currentUser, drives]);

  const [liveSessionsPage, setLiveSessionsPage] = useState(1);
  const totalLiveSessionsPages = Math.ceil(studentEligibleLiveSessions.length / DRIVES_PER_PAGE) || 1;
  const paginatedLiveSessions = useMemo(() => {
    const startIndex = (liveSessionsPage - 1) * DRIVES_PER_PAGE;
    return studentEligibleLiveSessions.slice(startIndex, startIndex + DRIVES_PER_PAGE);
  }, [studentEligibleLiveSessions, liveSessionsPage]);

  // Recruiter candidate list (masked sensitive data)
  const displayedCandidates = useMemo(() => {
    if (isRecruiter) {
      const recruiterCompany = (currentUser?.company || '').toLowerCase();
      const matched = candidates.filter(c => (c.companyName || '').toLowerCase().includes(recruiterCompany));
      return matched.length > 0 ? matched : candidates.slice(0, 2);
    }
    if (isStudent) {
      return candidates.filter(c => currentUser.email && c.email?.toLowerCase() === currentUser.email.toLowerCase());
    }
    return candidates;
  }, [candidates, isRecruiter, isStudent, currentUser]);

  return (
    <div className="min-h-screen bg-[#F8F8F9] text-[#111439] py-8 px-4 sm:px-6 lg:px-8">

      {/* 0. UPPER LEFT BACK BUTTON */}
      <div className="max-w-7xl mx-auto mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('gateway')}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-emerald-900 font-bold text-xs shadow-xs transition cursor-pointer group"
        >
          <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:text-emerald-600 transition-transform group-hover:-translate-x-0.5" />
          <span>Back to Portals</span>
        </button>

        {/* Workspace Mode Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Placement workspace</span>
        </div>
      </div>

      {/* 1. TOP HEADER BANNER WITH RIGHT-HAND PROFILE CARD (Dark + Light + Enhanced Triad Palette) */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="bg-gradient-to-r from-[#111439] via-[#0E2829] to-[#162740] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative z-30">
          <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
            <div className="absolute right-0 top-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl" />
          </div>

          {/* Top Row: Workspace Heading & Right-side User Profile */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-40">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-3 shadow-xs backdrop-blur-md">
                <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                <span>Placement Portal • {roleMeta.label} Workspace</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight drop-shadow-sm">
                Corporate Hiring & Placement Control Center
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl font-medium">
                Logged in as <strong className="text-white font-extrabold">{currentUser.name}</strong> • Role: <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-bold uppercase text-[11px]">{roleMeta.label}</span> • Placement workspace
              </p>
            </div>

            {/* Right Side: Quick Action & Profile Component */}
            <div className="flex items-center gap-3 shrink-0">
              {isStudent && (
                <button
                  type="button"
                  onClick={() => setIsFeedbackModalOpen(true)}
                  className="hidden sm:flex px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/35 transition cursor-pointer items-center gap-1.5 border border-emerald-300/40 active:scale-95"
                >
                  <MessageSquare className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Submit Drive Feedback</span>
                </button>
              )}

              {(isTPO || isCoordinator || isDirector) && (
                <button
                  type="button"
                  onClick={() => setIsDriveModalOpen(true)}
                  className="hidden sm:flex px-4 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white font-black text-xs shadow-lg shadow-indigo-500/25 transition cursor-pointer items-center gap-1.5 border border-indigo-300/40 active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>New Campus Drive</span>
                </button>
              )}

              {/* Dedicated Top-Right Profile Pill & Dropdown */}
              <div className="relative z-50">
                <button
                  type="button"
                  ref={profileTriggerRef}
                  aria-expanded={isProfileDropdownOpen}
                  onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                  className="flex items-center gap-3 p-1.5 pl-2 pr-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 backdrop-blur-md transition shadow-md group text-left cursor-pointer"
                  aria-label="User profile menu"
                >
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-400 via-emerald-500 to-indigo-600 flex items-center justify-center text-white font-black text-xs shadow-inner shrink-0 border border-white/25">
                    {getInitials(currentUser.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white truncate max-w-[130px]">{currentUser.name}</span>
                    </div>
                    <span className="text-[10px] text-emerald-300 font-semibold block truncate">
                      {roleMeta.label}
                    </span>
                  </div>
                  <ChevronDown className={`w-3.5 h-3.5 text-emerald-300 group-hover:text-white transition-transform duration-200 ${isProfileDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Profile Dropdown Popup */}
                {isProfileDropdownOpen && (
                  <ProfilePopover anchorRef={profileTriggerRef} onClose={() => setIsProfileDropdownOpen(false)}>
                    <div className="fixed inset-0 z-40" onClick={() => setIsProfileDropdownOpen(false)} />
                    <div className="absolute right-0 top-full mt-2 w-72 sm:w-84 max-w-[calc(100vw-2rem)] rounded-3xl bg-white border border-slate-200/90 shadow-2xl p-4 z-50 text-slate-900 text-xs max-h-[min(540px,calc(100vh-140px))] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
                      {/* Header info */}
                      <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-400 via-emerald-500 to-indigo-600 flex items-center justify-center text-white font-black text-sm shadow-md shrink-0">
                          {getInitials(currentUser.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-slate-900 text-sm truncate">{currentUser.name}</h4>
                          <p className="text-[11px] text-slate-500 truncate font-mono">{currentUser.email}</p>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wide">
                            {roleMeta.label}
                          </span>
                        </div>
                      </div>

                      {/* Profile details */}
                      <div className="py-3 space-y-2 text-[11px] border-b border-slate-100">
                        <div className="flex justify-between text-slate-500">
                          <span>Institute:</span>
                          <span className="font-semibold text-slate-800 truncate max-w-[160px]">{currentUser.college || ''}</span>
                        </div>
                        {isStudent && (
                          <>
                            <div className="flex justify-between text-slate-500">
                              <span>Roll Number:</span>
                              <span className="font-bold text-slate-800 font-mono">{currentUser.rollNumber || ''}</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Branch & Batch:</span>
                              <span className="font-semibold text-slate-800">{currentUser.branch || 'CSE'} ({currentUser.graduationBatch || ''})</span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Academic Standing:</span>
                              <span className="font-bold text-emerald-600">CGPA {displayValue(academicMetrics.cgpa)} • Backlogs {displayValue(academicMetrics.backlogs)}</span>
                            </div>
                          </>
                        )}
                        {isRecruiter && (
                          <div className="flex justify-between text-slate-500">
                            <span>Organization:</span>
                            <span className="font-bold text-slate-800">{currentUser.company || ''}</span>
                          </div>
                        )}
                        {(isTPO || isCoordinator || isDirector) && (
                          <div className="flex justify-between text-slate-500">
                            <span>Designation:</span>
                            <span className="font-semibold text-slate-800">{currentUser.designation || 'Placement Operations Lead'}</span>
                          </div>
                        )}
                      </div>

                      {/* Quick Actions */}
                      <div className="pt-2 space-y-1">
                        <button
                          type="button"
                          onClick={() => { setIsProfileDropdownOpen(false); setIsFullProfileModalOpen(true); }}
                          className="w-full flex items-center gap-2 p-2 rounded-xl text-slate-700 hover:bg-slate-50 font-bold transition text-left cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4 text-emerald-600" />
                          <span>View Complete Profile</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsProfileDropdownOpen(false); onNavigate('gateway'); }}
                          className="w-full flex items-center gap-2 p-2 rounded-xl text-slate-700 hover:bg-slate-50 font-semibold transition text-left cursor-pointer"
                        >
                          <Compass className="w-4 h-4 text-indigo-600" />
                          <span>Switch Portal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setIsProfileDropdownOpen(false); handleSignOut(); }}
                          className="w-full flex items-center gap-2 p-2 rounded-xl text-rose-600 hover:bg-rose-50 font-bold transition text-left cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  </ProfilePopover>
                )}
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar Adapting to Active User Role */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-emerald-800/60 text-xs relative z-0">
            {isStudent ? (
              <>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                  <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider block">Eligible Drives</span>
                  <span className="font-black text-base sm:text-lg text-white mt-0.5 block">{displayedDrives.length} Ready to Apply</span>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">Active verified cutoffs</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 backdrop-blur-md">
                  <span className="text-emerald-300 text-[11px] font-bold uppercase tracking-wider block">My Shortlists</span>
                  <span className="font-black text-base sm:text-lg text-emerald-300 mt-0.5 block">{myApplications.filter(item => /SHORTLISTED|INTERVIEW_SCHEDULED|OFFERED/.test(item.status || '')).length} shortlisted</span>
                  <span className="text-[11px] text-emerald-400/80 mt-0.5 block">Based on saved application status</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 backdrop-blur-md">
                  <span className="text-amber-300 text-[11px] font-bold uppercase tracking-wider block">Off-Campus Tracked</span>
                  <span className="font-black text-base sm:text-lg text-amber-300 mt-0.5 block">{studentOffCampusList.length} In Progress</span>
                  <span className="text-[11px] text-amber-400/80 mt-0.5 block">External applications</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 backdrop-blur-md">
                  <span className="text-indigo-300 text-[11px] font-bold uppercase tracking-wider block">Verified Status</span>
                  <span className="font-black text-base sm:text-lg text-indigo-200 mt-0.5 block">CGPA {displayValue(academicMetrics.cgpa)} • Backlogs {displayValue(academicMetrics.backlogs)}</span>
                  <span className="text-[11px] text-indigo-300/80 mt-0.5 block">Eligibility depends on each drive</span>
                </div>
              </>
            ) : isDirector ? (
              <>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                  <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider block">Placement Rate</span>
                  <span className="font-black text-base sm:text-lg text-white mt-0.5 block">Not reported</span>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">No verified cohort summary</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 backdrop-blur-md">
                  <span className="text-emerald-300 text-[11px] font-bold uppercase tracking-wider block">Average Package</span>
                  <span className="font-black text-base sm:text-lg text-emerald-300 mt-0.5 block">Not reported</span>
                  <span className="text-[11px] text-emerald-400/80 mt-0.5 block">Across all branches</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 backdrop-blur-md">
                  <span className="text-amber-300 text-[11px] font-bold uppercase tracking-wider block">Highest Package</span>
                  <span className="font-black text-base sm:text-lg text-amber-300 mt-0.5 block">Not reported</span>
                  <span className="text-[11px] text-amber-400/80 mt-0.5 block">No verified package summary</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 backdrop-blur-md">
                  <span className="text-indigo-300 text-[11px] font-bold uppercase tracking-wider block">Corporate Partners</span>
                  <span className="font-black text-base sm:text-lg text-indigo-200 mt-0.5 block">{registeredCompanies.length} Companies</span>
                  <span className="text-[11px] text-indigo-300/80 mt-0.5 block">Registered employers</span>
                </div>
              </>
            ) : isRecruiter ? (
              <>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                  <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider block">Assigned Drives</span>
                  <span className="font-black text-base sm:text-lg text-white mt-0.5 block">{displayedDrives.length} Company Drives</span>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">Active on campus</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 backdrop-blur-md">
                  <span className="text-emerald-300 text-[11px] font-bold uppercase tracking-wider block">Candidates</span>
                  <span className="font-black text-base sm:text-lg text-emerald-300 mt-0.5 block">{displayedCandidates.length} Shortlisted</span>
                  <span className="text-[11px] text-emerald-400/80 mt-0.5 block">Advancing to next stage</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 backdrop-blur-md">
                  <span className="text-amber-300 text-[11px] font-bold uppercase tracking-wider block">Data Privacy</span>
                  <span className="font-black text-base sm:text-lg text-amber-300 mt-0.5 block">PII Masked</span>
                  <span className="text-[11px] text-amber-400/80 mt-0.5 block">Compliance enforced</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 backdrop-blur-md">
                  <span className="text-indigo-300 text-[11px] font-bold uppercase tracking-wider block">Interviews</span>
                  <span className="font-black text-base sm:text-lg text-indigo-200 mt-0.5 block">{myApplications.filter(item => item.status === 'INTERVIEW_SCHEDULED').length} scheduled</span>
                  <span className="text-[11px] text-indigo-300/80 mt-0.5 block">Recorded interview schedules</span>
                </div>
              </>
            ) : (
              <>
                <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                  <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider block">Upcoming Drives</span>
                  <span className="font-black text-base sm:text-lg text-white mt-0.5 block">{drives.length} Companies</span>
                  <span className="text-[11px] text-slate-400 mt-0.5 block">Scheduled drives</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 backdrop-blur-md">
                  <span className="text-emerald-300 text-[11px] font-bold uppercase tracking-wider block">Live Webinars</span>
                  <span className="font-black text-base sm:text-lg text-emerald-300 mt-0.5 block">{liveSessions.length} PPT Sessions</span>
                  <span className="text-[11px] text-emerald-400/80 mt-0.5 block">Interactive talks</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 backdrop-blur-md">
                  <span className="text-amber-300 text-[11px] font-bold uppercase tracking-wider block">Candidates</span>
                  <span className="font-black text-base sm:text-lg text-amber-300 mt-0.5 block">{candidates.length} In Pipeline</span>
                  <span className="text-[11px] text-amber-400/80 mt-0.5 block">Shortlist funnel</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 backdrop-blur-md">
                  <span className="text-indigo-300 text-[11px] font-bold uppercase tracking-wider block">TPO-Company Loops</span>
                  <span className="font-black text-base sm:text-lg text-indigo-200 mt-0.5 block">{feedbackLoop.length} Reviews</span>
                  <span className="text-[11px] text-indigo-300/80 mt-0.5 block">Continuous feedback</span>
                </div>
              </>
            )}
          </div>
        </div>

      {/* Toast / Notification feedback */}
        {toastMessage && (
          <div className="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between shadow-sm animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button onClick={() => setToastMessage('')} className="text-emerald-600 font-bold hover:underline">Dismiss</button>
          </div>
        )}
      </div>

      {dataError && <p role="status" className="max-w-7xl mx-auto mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{dataError}</p>}
      {/* 2. ROLE-FILTERED MODULE CARDS NAVIGATION */}
      <div className="max-w-7xl mx-auto mb-8">
        <PortalModuleCards items={visibleNavTabs} activeId={activeTab} onSelect={handleCardSelect} tone="emerald" />
      </div>

      {/* 3. TAB CONTENTS CORRESPONDING TO THE 9 MATRIX FEATURES */}
      <div id="placement-feature-content" className="max-w-7xl mx-auto scroll-mt-24">

        {/* ========================================================================= */}
        {/* FEATURE 1: UPCOMING DRIVES (HIDDEN FOR RECRUITER)                         */}
        {/* ========================================================================= */}
        {!isRecruiter && activeTab === 'drives' && (
          <div className="space-y-6">
            {/* Header Bar with Attractive Dark Texture Background */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-6 sm:p-7 rounded-3xl border border-slate-800/90 shadow-xl shadow-slate-950/25 relative overflow-hidden">
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-black text-white text-lg sm:text-xl tracking-tight">
                    {isStudent ? 'Eligible Campus Recruitment Drives' :
                     isRecruiter ? 'Assigned Company Recruitment Drives' :
                     isDirector ? 'Institutional Recruitment Drives Executive Overview' :
                     'Campus Recruitment Drives Management'}
                  </h3>
                  {/* Red badge with white text */}
                  <span className="px-3 py-1 rounded-full text-[11px] font-black bg-red-600 text-white shadow-xs tracking-wide">
                    {isTPO ? 'Full Edit Access' : isCoordinator ? 'Logistics Managed' : isRecruiter ? 'Recruiter Scoped' : isDirector ? 'Executive Access' : 'Student Eligible'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed max-w-2xl">
                  {isStudent ? 'Drives verified by TPO where your CGPA, batch, and academic profile meet mandatory cutoffs.' :
                   isRecruiter ? 'Drives specifically associated with your recruiting organization.' :
                   'Track verified corporate schedules, packages, eligibility cutoffs, and application stages.'}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 relative z-10">
                {(isTPO || isCoordinator || isDirector) && (
                  <button
                    onClick={() => setIsDriveModalOpen(true)}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Drive</span>
                  </button>
                )}
                {/* Red button with white text and white arrow */}
                <button
                  onClick={() => {
                    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); }
                    if (typeof document !== 'undefined') {
                      if (document.documentElement) document.documentElement.scrollTop = 0;
                      if (document.body) document.body.scrollTop = 0;
                    }
                    onNavigate('drives');
                  }}
                  className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm hover:shadow-md cursor-pointer group"
                >
                  <span>All Campus Drives</span>
                  <ArrowRight className="w-4 h-4 text-white group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            {/* Drives Stack (Line / Row Layout) */}
            <div className="space-y-4">
              {paginatedDrives.map(drive => {
                const isApplied = appliedDrives[drive.id];
                return (
                  <div
                    key={drive.id}
                    className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 hover:border-emerald-500 hover:shadow-lg transition-all duration-200 flex flex-col lg:flex-row lg:items-center justify-between gap-5 group"
                  >
                    {/* Left: Company, Role & Package */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5 mb-2">
                        <span className="font-black text-base text-slate-900 tracking-tight group-hover:text-emerald-700 transition-colors">
                          {drive.companyName}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {drive.status || 'Verified Upcoming Drive'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900">
                          Package: {drive.ctc}
                        </span>
                        {drive.rounds && drive.rounds.length > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {drive.rounds.length} Interview Rounds
                          </span>
                        )}
                      </div>

                      <h4 className="font-extrabold text-slate-800 text-sm sm:text-base mb-3">
                        {drive.role}
                      </h4>

                      {/* Line metadata items */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Drive Date</span>
                          <span className="font-bold text-slate-800 truncate">{drive.driveDate}</span>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Venue</span>
                          <span className="font-bold text-slate-800 truncate" title={drive.venue || 'Campus Auditorium & Labs'}>
                            {drive.venue || 'Campus Auditorium & Labs'}
                          </span>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Eligible Batches</span>
                          <span className="font-bold text-slate-800 truncate">
                            {drive.eligibleBatches?.join(', ') || 'All Batches'}
                          </span>
                        </div>
                        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Min CGPA</span>
                          <span className="font-bold text-emerald-600 truncate">
                            {drive.minCgpa || '6.0'} CGPA
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions */}
                    <div className="flex items-center gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                      {isStudent ? (
                        <>
                          <button
                            disabled={isApplied}
                            onClick={() => handleApplyDrive(drive.id, drive.companyName)}
                            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                              isApplied
                                ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs hover:shadow'
                            }`}
                          >
                            {isApplied ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Applied & Tracked</span>
                              </>
                            ) : (
                              <>
                                <BookmarkCheck className="w-3.5 h-3.5" />
                                <span>Apply for Drive</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => onSelectCompany && onSelectCompany({ id: drive.companyId, name: drive.companyName })}
                            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition shrink-0 cursor-pointer"
                          >
                            Prep Hub
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => onSelectCompany && onSelectCompany({ id: drive.companyId, name: drive.companyName })}
                            className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-bold text-xs transition shrink-0 cursor-pointer"
                          >
                            Company Hub
                          </button>
                          <button
                            onClick={() => onNavigate('workflow')}
                            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition shrink-0 cursor-pointer"
                          >
                            {isRecruiter ? 'Candidate Pool' : isCoordinator ? 'Manage Logistics' : 'Shortlists'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {paginatedDrives.length === 0 && (
                <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-sm">
                  No upcoming drives found matching your profile.
                </div>
              )}
            </div>

            {/* Pagination Controls Bar */}
            {sortedDrives.length > DRIVES_PER_PAGE && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 pb-1 border-t border-slate-200/80">
                <span className="text-xs font-semibold text-slate-500">
                  Page <span className="font-bold text-slate-800">{drivesPage}</span> of <span className="font-bold text-slate-800">{totalDrivesPages}</span>{' '}
                  <span className="text-slate-400">
                    (Showing {(drivesPage - 1) * DRIVES_PER_PAGE + 1}–{Math.min(drivesPage * DRIVES_PER_PAGE, sortedDrives.length)} of {sortedDrives.length} Drives)
                  </span>
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={drivesPage === 1}
                    onClick={() => {
                      setDrivesPage(prev => Math.max(prev - 1, 1));
                      const el = document.getElementById('placement-feature-content');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-slate-700 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span>← Previous</span>
                  </button>

                  <button
                    type="button"
                    disabled={drivesPage === totalDrivesPages}
                    onClick={() => {
                      setDrivesPage(prev => Math.min(prev + 1, totalDrivesPages));
                      const el = document.getElementById('placement-feature-content');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <span>Next Drives →</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 2: REPORTS EXPORTER (HIDDEN FROM STUDENTS & RECRUITERS)           */}
        {/* ========================================================================= */}
        {!isRecruiter && activeTab === 'reports-exporter' && (
          <div>
            {isStudent ? (
              <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm text-center max-w-2xl mx-auto my-6">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto mb-4 text-rose-600">
                  <Lock className="w-7 h-7" />
                </div>
                <h3 className="text-xl font-black text-slate-900 mb-2">Restricted Access (RBAC Governance)</h3>
                <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto mb-6">
                  Per the institutional placement matrix, <strong>Student</strong> accounts do not have authorization to export college-wide placement or candidate reports.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    onClick={() => setActiveTab('drives')}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition"
                  >
                    View Eligible Drives
                  </button>
                </div>
              </div>
            ) : (
              <ReportsExporterPage onNavigate={onNavigate} />
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 3: COMPANY ELIGIBILITY CRITERIA (HIDDEN FOR RECRUITER)            */}
        {/* ========================================================================= */}
        {!isRecruiter && activeTab === 'eligibility-criteria' && (
          <div className="space-y-6">

            {/* Student Self-Eligibility Check Workspace */}
            {isStudent && (
              <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white shadow-lg border border-emerald-500/20">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold uppercase tracking-wider mb-2">
                      <Target className="w-3.5 h-3.5" />
                      <span>Live Academic Eligibility Validator</span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-white">Your Placement Profile & Eligibility Status</h3>
                    <p className="text-xs text-emerald-200 mt-0.5">Automated verification against current corporate cutoff mandates.</p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10 text-xs">
                    <span className="text-emerald-300 block">Candidate Verification:</span>
                    <span className="font-bold text-white">{studentProfile.name} • {studentProfile.rollNumber}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-6">
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-emerald-300 block">Current CGPA:</span>
                    <span className="font-black text-lg text-white">{studentProfile.cgpa} / 10.0</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-emerald-300 block">Active Backlogs:</span>
                    <span className="font-black text-lg text-emerald-400">{displayValue(studentProfile.backlogs)}</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-emerald-300 block">10th / 12th Marks:</span>
                    <span className="font-black text-lg text-white">{studentProfile.tenthPercent}% / {studentProfile.twelfthPercent}%</span>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                    <span className="text-emerald-300 block">Degree / Cohort:</span>
                    <span className="font-bold text-xs text-white truncate">{studentProfile.branch} ({studentProfile.batch})</span>
                  </div>
                </div>
              </div>
            )}

            {/* Eligibility Criteria Matrix Table */}
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-black text-slate-900 mb-1">Company-Wise Eligibility Criteria Matrix</h3>
                  <p className="text-xs text-slate-500">Official threshold cutoffs mandated by visiting corporate recruiting partners.</p>
                </div>
                {isTPO && (
                  <button
                    onClick={() => showToast('Eligibility parameter update modal enabled for TPO Officer.')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Manage Criteria</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                    <tr>
                      <th className="p-3">Company Name</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Min 10th %</th>
                      <th className="p-3">Min 12th %</th>
                      <th className="p-3">Min CGPA</th>
                      <th className="p-3">Backlogs</th>
                      <th className="p-3">Bond</th>
                      {isStudent && <th className="p-3 text-right">Your Status</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eligibilityMatrix.filter(item => {
                      const q = portalCriteriaSearch.trim().toLowerCase();
                      return !q || (item.companyName || '').toLowerCase().includes(q) || (item.role || '').toLowerCase().includes(q);
                    }).map((item, idx) => {
                      const isEligible = studentProfile.cgpa != null && studentProfile.backlogs != null && studentProfile.cgpa >= item.minCgpa && studentProfile.backlogs <= item.maxActiveBacklogs;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/70 transition">
                          <td className="p-3 font-bold text-slate-900">{item.companyName}</td>
                          <td className="p-3 font-semibold text-slate-700">{item.role}</td>
                          <td className="p-3">{item.min10th}%</td>
                          <td className="p-3">{item.min12th}%</td>
                          <td className="p-3 font-bold text-emerald-600">{item.minCgpa} CGPA</td>
                          <td className="p-3 font-semibold text-slate-700">{item.maxActiveBacklogs === 0 ? 'Zero Backlogs' : `${item.maxActiveBacklogs} max`}</td>
                          <td className="p-3 text-slate-500">{item.bondPeriod || 'No Bond'}</td>
                          {isStudent && (
                            <td className="p-3 text-right">
                              {isEligible ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Eligible</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold">
                                  <XCircle className="w-3 h-3 text-rose-600" />
                                  <span>Cutoff Mismatch</span>
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 4: LIVE SESSIONS (PPTS & WEBINARS)                                */}
        {/* ========================================================================= */}
        {activeTab === 'live-sessions' && (
          isDirector ? (
            <DirectorLiveSessionsView onNavigate={onNavigate} showToast={showToast} />
          ) : (
            <div className="space-y-6">
            {/* Header Bar with Attractive Dark Texture Background */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-6 sm:p-7 rounded-3xl border border-slate-800/90 shadow-xl shadow-slate-950/25 relative overflow-hidden">
              <div className="absolute -top-12 -right-12 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-red-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-black text-white text-lg sm:text-xl tracking-tight">
                    Pre-Placement Talks (PPT) & Corporate Webinars
                  </h3>
                  <span className="px-3 py-1 rounded-full text-[11px] font-black bg-red-600 text-white shadow-xs tracking-wide">
                    Live Tech Talks
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed max-w-2xl">
                  Direct interactive sessions hosted by company tech leads, engineering heads, and campus recruiters.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 relative z-10">
                {(isTPO || isCoordinator || isRecruiter) ? (
                  <button
                    onClick={() => setIsLiveModalOpen(true)}
                    className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm hover:shadow-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isRecruiter ? 'Schedule Company Webinar' : 'Schedule Live Session'}</span>
                  </button>
                ) : (
                  <span className="px-3.5 py-1.5 bg-slate-800/90 text-slate-200 border border-slate-700/80 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs">
                    <Video className="w-4 h-4 text-rose-400" />
                    <span>{liveSessions.length} Scheduled Sessions</span>
                  </span>
                )}
              </div>
            </div>

            {/* Live Sessions Stack (Line / Row Layout) */}
            <div className="space-y-4">
              {paginatedLiveSessions.map(session => (
                <div
                  key={session.id}
                  className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 hover:border-indigo-500 hover:shadow-lg transition-all duration-200 flex flex-col lg:flex-row lg:items-center justify-between gap-5 group"
                >
                  {/* Left: Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5 mb-2">
                      <span className="font-black text-base text-slate-900 tracking-tight group-hover:text-indigo-700 transition-colors">
                        {session.companyName}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {session.platform}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-900">
                        {session.date} • {session.time}
                      </span>
                    </div>

                    <h4 className="font-extrabold text-slate-800 text-sm sm:text-base mb-1.5">
                      {session.title}
                    </h4>

                    <p className="text-xs text-slate-500 mb-3 italic leading-relaxed line-clamp-2">
                      "{session.agenda}"
                    </p>

                    {/* Line metadata items */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Speaker</span>
                        <span className="font-bold text-slate-800 truncate">{session.speaker}</span>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">RSVP Status</span>
                        <span className="font-bold text-emerald-600 truncate">{session.rsvpsCount ?? 0} Attending</span>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex flex-col">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Platform</span>
                        <span className="font-bold text-indigo-700 truncate">{session.platform}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                    {isStudent && (
                      <button
                        onClick={() => handleRsvpSession(session.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                          session.hasRsvp
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        }`}
                      >
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        <span>{session.hasRsvp ? 'RSVP Confirmed' : 'RSVP / Count Me In'}</span>
                      </button>
                    )}
                    <a
                      href={session.joinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs text-center transition flex items-center justify-center gap-1.5 shadow-xs hover:shadow cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{isRecruiter ? 'Join as Presenter' : 'Join Live Video Room'}</span>
                    </a>
                  </div>
                </div>
              ))}

              {paginatedLiveSessions.length === 0 && (
                <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 text-sm">
                  No upcoming webinars scheduled.
                </div>
              )}
            </div>

            {/* Pagination Controls Bar */}
            {liveSessions.length > DRIVES_PER_PAGE && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 pb-1 border-t border-slate-200/80">
                <span className="text-xs font-semibold text-slate-500">
                  Page <span className="font-bold text-slate-800">{liveSessionsPage}</span> of <span className="font-bold text-slate-800">{totalLiveSessionsPages}</span>{' '}
                  <span className="text-slate-400">
                    (Showing {(liveSessionsPage - 1) * DRIVES_PER_PAGE + 1}–{Math.min(liveSessionsPage * DRIVES_PER_PAGE, liveSessions.length)} of {liveSessions.length} Sessions)
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setLiveSessionsPage(prev => Math.max(prev - 1, 1))}
                    disabled={liveSessionsPage === 1}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    onClick={() => setLiveSessionsPage(prev => Math.min(prev + 1, totalLiveSessionsPages))}
                    disabled={liveSessionsPage === totalLiveSessionsPages}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                  >
                    <span>Next Sessions</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
          )
        )}

        {/* ========================================================================= */}
        {/* FEATURE 5: SHORTLISTED STUDENTS / DIRECTOR PLACEMENT ROUND ANALYTICS      */}
        {/* ========================================================================= */}
        {activeTab === 'shortlisted' && (
          isDirector ? (
            <DirectorPlacementAnalytics onNavigate={onNavigate} />
          ) : (
            <div className="space-y-6">
              {/* Header info */}
              <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-black text-slate-900">
                      {isStudent ? 'My Interview Rounds & Shortlist Status' :
                       isRecruiter ? 'Assigned Company Shortlist Management' :
                       'Candidate Shortlisting & Selection Workflow Engine'}
                    </h3>
                    {isRecruiter && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        Sensitive PII Masked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {isStudent ? 'Live status of your progress across aptitude, technical, managerial, and HR rounds.' :
                     isRecruiter ? 'Review candidates registered for your corporate recruitment drive.' :
                     'Multi-round candidate advancement, evaluator ratings, and stage transitions.'}
                  </p>
                </div>

                <button
                  onClick={() => onNavigate('workflow')}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shrink-0"
                >
                  <span>Full Workflow Center</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Candidates Pipeline Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayedCandidates.map(cand => (
                  <div key={cand.id} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-black text-xs text-slate-900">{cand.companyName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          cand.status === 'Selected' ? 'bg-emerald-100 text-emerald-800' :
                          cand.status === 'Advanced' ? 'bg-indigo-100 text-indigo-800' :
                          cand.status === 'Eliminated' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-800'
                        }`}>
                          {cand.status}
                        </span>
                      </div>

                      <h4 className="font-bold text-slate-900 text-base mb-0.5">{cand.name}</h4>
                      <p className="text-xs text-slate-500 mb-3">{cand.branch} • {cand.college}</p>

                      <div className="p-3 bg-slate-50 rounded-2xl text-xs space-y-1.5 mb-4 border border-slate-100">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Current Round:</span>
                          <span className="font-bold text-slate-800 uppercase">{cand.currentRound} Round</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Aptitude Score:</span>
                          <span className="font-bold text-indigo-600">{cand.scores?.aptitude || 'N/A'}/100</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Technical Score:</span>
                          <span className="font-bold text-emerald-600">{cand.scores?.technical || 'Under Review'}/100</span>
                        </div>
                        {isRecruiter ? (
                          <div className="flex justify-between text-amber-700 bg-amber-50 p-1.5 rounded-lg text-[11px]">
                            <span>Student Contact:</span>
                            <span className="font-mono">*** Masked for Privacy ***</span>
                          </div>
                        ) : (
                          <div className="flex justify-between text-slate-500">
                            <span>Email:</span>
                            <span className="font-mono text-slate-700 truncate max-w-[170px]">{cand.email}</span>
                          </div>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 italic mb-4 leading-relaxed">"{cand.notes}"</p>
                    </div>

                    {/* Actions depending on role */}
                    <div className="flex gap-2">
                      {isRecruiter ? (
                        <>
                          <button
                            onClick={() => handleCandidateStatusChange(cand.id, 'Advanced')}
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition"
                          >
                            Advance Candidate
                          </button>
                          <button
                            onClick={() => handleCandidateStatusChange(cand.id, 'Eliminated')}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition"
                          >
                            Reject
                          </button>
                        </>
                      ) : (isTPO || isCoordinator) ? (
                        <>
                          <button
                            onClick={() => handleCandidateStatusChange(cand.id, 'Selected')}
                            className="flex-1 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-bold text-xs transition"
                          >
                            Select
                          </button>
                          <button
                            onClick={() => handleCandidateStatusChange(cand.id, 'Advanced')}
                            className="flex-1 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-xs transition"
                          >
                            Advance
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => onNavigate('workflow')}
                          className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition"
                        >
                          View Round Evaluation Sheet
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        )}

        {/* ========================================================================= */}
        {/* FEATURE 6: INTERNSHIP DETAILS (HIDDEN FOR RECRUITER)                      */}
        {/* ========================================================================= */}
        {!isRecruiter && activeTab === 'internships' && (
          <div className="space-y-6">
            <OpportunitiesHubView
              initialTab="internships"
              userRole={activeRole}
              showToast={showToast}
              onNavigate={onNavigate}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 7: FEEDBACK                                                       */}
        {/* ========================================================================= */}
        {activeTab === 'feedback-loop' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-3 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold uppercase">
                      {isRecruiter ? 'Recruiter Feedback' : 'Quality Intelligence Loop'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {isRecruiter ? `${recruiterCompany || 'Corporate Recruiter'} • Campus Recruitment Evaluation` : 'Student ↔ TPO Cell ↔ Company Recruiter'}
                    </span>
                  </div>
                  <h3 className="text-2xl font-black text-slate-900">
                    {isRecruiter ? 'Company Placement Feedback' : '3-Way Campus Recruitment Feedback System'}
                  </h3>
                </div>

                <button
                  onClick={() => {
                    setFeedbackError('');
                    setIsFeedbackModalOpen(true);
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{isStudent ? 'Submit Student Feedback' : isRecruiter ? 'Submit Recruiter Assessment' : 'Add TPO Note'}</span>
                </button>
              </div>

              {/* Feedback cards */}
              <div className="space-y-6">
                {isRecruiter && recruiterFeedbackList.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-3xl border border-slate-200">
                    <MessageSquare className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <h4 className="font-bold text-slate-800 text-sm">No feedback records found for {recruiterCompany || 'your company'}</h4>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      You haven&apos;t submitted any candidate assessments yet. Click &quot;Submit Recruiter Assessment&quot; above to log evaluations for {recruiterCompany || 'your'} campus drives.
                    </p>
                  </div>
                ) : (
                  (isRecruiter ? recruiterFeedbackList : feedbackLoop).map((item, idx) => (
                    <div key={idx} className="p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                        <div>
                          <h4 className="font-black text-slate-900 text-base">{item.companyName} Campus Drive Review</h4>
                          <span className="text-xs text-slate-500">Date: {item.driveDate}</span>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                          {item.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div className="p-4 bg-white rounded-2xl border border-slate-100">
                          <span className="font-bold text-indigo-600 block mb-1">1. Student Feedback (Rating: {item.studentRatingAvg}/5)</span>
                          <p className="text-slate-600 leading-relaxed italic">&quot;{item.studentFeedbackSummary}&quot;</p>
                        </div>

                        <div className="p-4 bg-white rounded-2xl border border-slate-100">
                          <span className="font-bold text-emerald-600 block mb-1">2. TPO Cell Assessment</span>
                          <p className="text-slate-600 leading-relaxed italic">&quot;{item.tpoAssessment}&quot;</p>
                        </div>

                        <div className="p-4 bg-white rounded-2xl border border-slate-100">
                          <span className="font-bold text-amber-600 block mb-1">
                            {isRecruiter ? '3. Your Recruiter Assessment' : '3. Company Recruiter Rating'} ({item.companyRecruiterRating}/5)
                          </span>
                          <p className="text-slate-600 leading-relaxed italic">&quot;{item.companyRecruiterComments}&quot;</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 8: OFF-CAMPUS FINDER (RESTRICTED FOR RECRUITERS)                  */}
        {/* ========================================================================= */}
        {activeTab === 'off-campus' && (
          <div className="space-y-6">
            <OpportunitiesHubView
              initialTab="jobs"
              userRole={activeRole}
              showToast={showToast}
              onNavigate={onNavigate}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* FEATURE 9: PUSH NOTIFICATIONS                                             */}
        {/* ========================================================================= */}
        {activeTab === 'push-notifications' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-black text-slate-900">Push Notifications & Alert Center</h3>
                  <p className="text-xs text-slate-500 mt-1">High-priority announcements, test links, schedule updates, and urgent alerts.</p>
                </div>
                {(isTPO || isCoordinator || isRecruiter) && (
                  <button
                    onClick={() => setIsBroadcastModalOpen(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                    <span>{isRecruiter ? 'Send Candidate Update' : 'New Broadcast'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {notifications.map(notif => (
                  <div key={notif.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-4 hover:border-emerald-300 transition">
                    <div className="flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        notif.priority === 'Urgent' ? 'bg-rose-100 text-rose-700' :
                        notif.priority === 'High' ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
                      }`}>
                        <Bell className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{notif.title}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            notif.priority === 'Urgent' ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {notif.priority}
                          </span>
                          <span className="text-[10px] text-slate-400">Audience: {notif.targetAudience}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{notif.message}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">{notif.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* MODAL: COMPLETE USER PROFILE MANAGEMENT (11 SECTIONS)                     */}
      {/* ========================================================================= */}
      <UserProfileModal
        isOpen={isFullProfileModalOpen}
        onClose={() => setIsFullProfileModalOpen(false)}
        onProfileUpdated={() => setCurrentUserState(getCurrentUser())}
      />

      {/* ========================================================================= */}
      {/* MODAL: CREATE CAMPUS DRIVE (TPO / COORDINATOR / DIRECTOR)                  */}
      {/* ========================================================================= */}
      {isDriveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-slate-200 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-black text-slate-900 mb-1">Create New Campus Hiring Drive</h3>
            <p className="text-xs text-slate-500 mb-4">Publish a verified recruitment drive with packages, cutoffs, and customizable interview rounds.</p>

            <form onSubmit={handleCreateDrive} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={driveForm.companyName}
                    onChange={(e) => setDriveForm({ ...driveForm, companyName: e.target.value })}
                    placeholder="e.g. Adobe"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role Title *</label>
                  <input
                    type="text"
                    required
                    value={driveForm.role}
                    onChange={(e) => setDriveForm({ ...driveForm, role: e.target.value })}
                    placeholder="e.g. Member of Technical Staff"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CTC Package</label>
                  <input
                    type="text"
                    value={driveForm.ctc}
                    onChange={(e) => setDriveForm({ ...driveForm, ctc: e.target.value })}
                    placeholder="e.g. ₹18.00 LPA"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Drive Date</label>
                  <input
                    type="date"
                    value={driveForm.driveDate}
                    onChange={(e) => setDriveForm({ ...driveForm, driveDate: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Venue / Format</label>
                <input
                  type="text"
                  value={driveForm.venue}
                  onChange={(e) => setDriveForm({ ...driveForm, venue: e.target.value })}
                  placeholder="Auditorium Hall A & Tech Labs"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Min CGPA</label>
                  <input
                    type="number"
                    step="0.1"
                    value={driveForm.minCgpa}
                    onChange={(e) => setDriveForm({ ...driveForm, minCgpa: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Active Backlogs</label>
                  <input
                    type="number"
                    value={driveForm.maxBacklogs}
                    onChange={(e) => setDriveForm({ ...driveForm, maxBacklogs: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* ========================================================================= */}
              {/* NEW SECTION: INTERVIEW ROUND CONFIGURATION                                */}
              {/* ========================================================================= */}
              <div className="pt-3 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                  <div>
                    <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Interview Round Configuration</span>
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Configure recruitment rounds with custom names and optional evaluation descriptions.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                    <label htmlFor="num-rounds-input" className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                      Number of Rounds:
                    </label>
                    <input
                      id="num-rounds-input"
                      type="number"
                      min={1}
                      max={10}
                      value={numberOfRounds}
                      onChange={(e) => handleNumberOfRoundsChange(e.target.value)}
                      className="w-14 bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-xs font-black text-slate-800 text-center focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {/* Dynamically Generated Round Fields */}
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {configuredRounds.map((round, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50/90 rounded-2xl border border-slate-200 hover:border-emerald-300 transition"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800">
                          Round {round.roundNumber}
                        </span>

                        {configuredRounds.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRound(idx)}
                            className="text-slate-400 hover:text-rose-600 transition p-1 rounded-md text-[11px] flex items-center gap-1 cursor-pointer"
                            title="Remove this round"
                            aria-label={`Remove Round ${round.roundNumber}`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span className="text-[10px] font-semibold hidden sm:inline">Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Round Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={round.name}
                            onChange={(e) => handleRoundFieldChange(idx, 'name', e.target.value)}
                            placeholder="e.g. Technical Interview – Round 1"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            Description / Focus (Optional)
                          </label>
                          <input
                            type="text"
                            value={round.description || ''}
                            onChange={(e) => handleRoundFieldChange(idx, 'description', e.target.value)}
                            placeholder="e.g. DSA, System Design & Live Coding"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-2.5 flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleAddRound}
                    disabled={configuredRounds.length >= 10}
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-700 disabled:opacity-40 transition flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Round</span>
                  </button>
                  <span className="text-[10px] font-medium text-slate-400">
                    {configuredRounds.length} rounds configured
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsDriveModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md"
                >
                  Publish Campus Drive
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: BROADCAST NOTIFICATION                                             */}
      {/* ========================================================================= */}
      {isBroadcastModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl relative">
            <h3 className="text-xl font-black text-slate-900 mb-1">
              {isRecruiter ? 'Send Recruitment Update to Candidates' : 'Broadcast Push Alert'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {isRecruiter ? 'Send test timings and interview schedules directly to registered candidates.' : 'Dispatch real-time announcements across the placement ecosystem.'}
            </p>

            <form onSubmit={handleBroadcast} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={broadcastForm.title}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                  placeholder="e.g. TCS Digital Coding Round Instructions"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message Body *</label>
                <textarea
                  rows="3"
                  required
                  value={broadcastForm.message}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
                  placeholder="Provide schedule details, venue instructions, or test links..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={broadcastForm.priority}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, priority: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Audience</label>
                  <select
                    value={broadcastForm.targetAudience}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, targetAudience: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="All Final & Pre-Final Students">All Final & Pre-Final Students</option>
                    <option value="Shortlisted Candidates">Shortlisted Candidates Only</option>
                    <option value="Assigned Company Candidates">Assigned Company Candidates</option>
                    <option value="Placement Coordinators">Coordinators & Staff</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsBroadcastModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md"
                >
                  Send Push Alert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SCHEDULE LIVE SESSION                                              */}
      {/* ========================================================================= */}
      {isLiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-black text-slate-900 mb-1">Schedule Pre-Placement Talk / Webinar</h3>
            <p className="text-xs text-slate-500 mb-4">Set up an interactive video webinar session for campus students.</p>

            <form onSubmit={handleCreateLiveSession} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company *</label>
                  <input
                    type="text"
                    required
                    value={liveForm.companyName}
                    onChange={(e) => setLiveForm({ ...liveForm, companyName: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Speaker & Title *</label>
                  <input
                    type="text"
                    required
                    value={liveForm.speaker}
                    onChange={(e) => setLiveForm({ ...liveForm, speaker: e.target.value })}
                    placeholder="e.g. SDE-3 Tech Lead"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Session Topic *</label>
                <input
                  type="text"
                  required
                  value={liveForm.title}
                  onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })}
                  placeholder="e.g. System Design Expectations & Engineering Culture"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={liveForm.date}
                    onChange={(e) => setLiveForm({ ...liveForm, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Time Slot</label>
                  <input
                    type="text"
                    value={liveForm.time}
                    onChange={(e) => setLiveForm({ ...liveForm, time: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Meeting URL</label>
                <input
                  type="url"
                  value={liveForm.joinUrl}
                  onChange={(e) => setLiveForm({ ...liveForm, joinUrl: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsLiveModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md"
                >
                  Publish Webinar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SUBMIT PLACEMENT FEEDBACK                                          */}
      {/* ========================================================================= */}
      {isFeedbackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-6">
          <div role="dialog" aria-modal="true" aria-labelledby="placement-feedback-title" aria-describedby="placement-feedback-description" className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <button type="button" onClick={() => setIsFeedbackModalOpen(false)} aria-label="Close feedback form" className="absolute right-4 top-4 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-emerald-600">
              <X size={22} />
            </button>
            <header className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 pr-14 sm:px-7 sm:pr-14">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><MessageSquare size={22} /></div>
              <div>
                <h3 id="placement-feedback-title" className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">Placement feedback</h3>
                <p id="placement-feedback-description" className="mt-0.5 text-xs leading-relaxed text-slate-500">Share your experience with your placement team.</p>
              </div>
            </header>

            <form onSubmit={handleSubmitFeedback} className="px-5 py-4 sm:px-7">
              {feedbackError && <p role="alert" className="mb-3 text-sm text-rose-600">{feedbackError}</p>}
              <label htmlFor="feedback-company" className="mb-2 block text-sm font-semibold text-slate-900">Company drive <span className="text-red-600">*</span></label>
              <div className="relative">
                <Building2 aria-hidden="true" size={19} className="pointer-events-none absolute left-3.5 top-2.5 text-slate-500" />
                <select id="feedback-company" autoFocus required value={feedbackForm.companyName} onChange={(e) => { const drive = recruiterFeedbackDrives.find(item => item.companyName === e.target.value); setFeedbackForm({ ...feedbackForm, companyName: e.target.value, driveId: drive?.driveId || drive?.id || '' }); setFeedbackError(''); }} className="h-10 w-full appearance-none rounded-xl border border-slate-300 bg-white pl-11 pr-10 text-sm text-slate-700 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100">
                  <option value="" disabled>Select a company drive</option>
                  {[...new Set((isRecruiter ? recruiterFeedbackDrives : drives).map(drive => drive.companyName).filter(Boolean))].map(company => <option key={company} value={company}>{company}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-3.5 top-3 text-slate-500" />
              </div>
              {drives.length === 0 && <p className="mt-2 text-xs text-slate-500">No company drives are available for feedback yet.</p>}

              <fieldset className="mt-4">
                <legend className="text-sm font-semibold text-slate-900">Overall experience <span className="text-red-600">*</span></legend>
                <div className="mt-2 grid grid-cols-5 gap-1.5 sm:gap-3">
                  {['Poor', 'Fair', 'Good', 'Very good', 'Excellent'].map((label, index) => {
                    const rating = index + 1;
                    const selected = feedbackForm.rating === rating;
                    return (
                      <label key={rating} className="relative cursor-pointer">
                        <input type="radio" name="placement-rating" value={rating} checked={selected} onChange={() => setFeedbackForm({ ...feedbackForm, rating })} className="peer sr-only" />
                        <span className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-600 peer-focus-visible:ring-offset-2 sm:min-h-16 ${selected ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600' : 'border-slate-300 bg-white hover:border-emerald-400 hover:bg-slate-50'}`}>
                          <Star aria-hidden="true" size={16} className={selected ? 'fill-emerald-600 text-emerald-600' : 'text-slate-500'} />
                          <span className="text-base font-bold text-slate-900">{rating}</span>
                          <span className="text-center text-[10px] leading-tight text-slate-600 sm:text-xs">{label}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="mt-4">
                <legend className="text-sm font-semibold text-slate-900">Feedback by category</legend>
                <p id="feedback-category-help" className="mt-1 text-xs text-slate-500">Fill in at least one category that applies to your experience.</p>
                <div className="mt-3 space-y-2.5">
                  {[
                    ['Interview', 'Interview process, questions, and overall experience...'],
                    ['HR', 'HR interaction, communication, and role clarity...'],
                    ['Technical', 'Technical questions, coding tasks, and difficulty...'],
                    ['Company', 'Company information, role expectations, and recruitment experience...'],
                    ['Management', 'Scheduling, coordination, facilities, and support...']
                  ].map(([category, placeholder]) => (
                    <div key={category} className="grid gap-1.5 sm:grid-cols-[100px_minmax(0,1fr)] sm:items-start sm:gap-4">
                      <label htmlFor={`feedback-${category.toLowerCase()}`} className="text-sm font-semibold text-slate-700 sm:pt-3">{category}</label>
                      <div className="relative">
                        <textarea id={`feedback-${category.toLowerCase()}`} aria-describedby="feedback-category-help" rows={2} maxLength={1000} value={feedbackForm.categoryFeedback[category] || ''} onChange={(e) => setFeedbackForm(prev => ({ ...prev, categoryFeedback: { ...prev.categoryFeedback, [category]: e.target.value } }))} placeholder={placeholder} className="block min-h-[76px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-3 pb-6 pt-2.5 text-sm leading-relaxed text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100" />
                        <span className="pointer-events-none absolute bottom-1.5 right-3 text-[10px] tabular-nums text-slate-400">{(feedbackForm.categoryFeedback[category] || '').length} / 1000</span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><Info aria-hidden="true" size={14} className="shrink-0" />Please avoid sharing passwords or sensitive personal details.</p>
              </fieldset>

              <footer className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck aria-hidden="true" size={21} className="shrink-0 text-emerald-700" />Shared with your placement team</p>
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={() => setIsFeedbackModalOpen(false)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-emerald-600">Cancel</button>
                  <button type="submit" disabled={!feedbackForm.companyName || !Object.values(feedbackForm.categoryFeedback).some(value => value.trim())} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-emerald-600 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50">Submit feedback <ArrowRight aria-hidden="true" size={18} /></button>
                </div>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: LOG OFF-CAMPUS APPLICATION (STUDENT)                               */}
      {/* ========================================================================= */}
      {isOffCampusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl relative">
            <h3 className="text-xl font-black text-slate-900 mb-1">Log Off-Campus Opportunity & Milestone</h3>
            <p className="text-xs text-slate-500 mb-4">Track non-college recruitment drives and update outcomes for TPO records.</p>

            <form onSubmit={handleAddOffCampus} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={offCampusForm.companyName}
                    onChange={(e) => setOffCampusForm({ ...offCampusForm, companyName: e.target.value })}
                    placeholder="e.g. Uber / Amazon"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role Title *</label>
                  <input
                    type="text"
                    required
                    value={offCampusForm.role}
                    onChange={(e) => setOffCampusForm({ ...offCampusForm, role: e.target.value })}
                    placeholder="e.g. SDE-1 (Graduate)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Offered CTC / Band</label>
                  <input
                    type="text"
                    value={offCampusForm.ctc}
                    onChange={(e) => setOffCampusForm({ ...offCampusForm, ctc: e.target.value })}
                    placeholder="e.g. ₹16.0 LPA"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Milestone</label>
                  <select
                    value={offCampusForm.status}
                    onChange={(e) => setOffCampusForm({ ...offCampusForm, status: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Application Submitted">Application Submitted</option>
                    <option value="Online Assessment Cleared">Online Assessment Cleared</option>
                    <option value="Interview Scheduled">Interview Scheduled</option>
                    <option value="Offer Received">Offer Received ðŸŽ‰</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Application / Job Link</label>
                <input
                  type="url"
                  value={offCampusForm.link}
                  onChange={(e) => setOffCampusForm({ ...offCampusForm, link: e.target.value })}
                  placeholder="https://..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsOffCampusModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md"
                >
                  Save Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: POST INTERNSHIP                                                    */}
      {/* ========================================================================= */}
      {isInternModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-slate-200 shadow-2xl relative">
            <h3 className="text-xl font-black text-slate-900 mb-1">Post New Corporate Internship Opportunity</h3>
            <p className="text-xs text-slate-500 mb-4">Add a verified summer or winter internship opening for students.</p>

            <form onSubmit={handleCreateInternship} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={internForm.companyName}
                    onChange={(e) => setInternForm({ ...internForm, companyName: e.target.value })}
                    placeholder="e.g. Cisco"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Internship Role *</label>
                  <input
                    type="text"
                    required
                    value={internForm.role}
                    onChange={(e) => setInternForm({ ...internForm, role: e.target.value })}
                    placeholder="e.g. Cloud Security Intern"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Stipend</label>
                  <input
                    type="text"
                    value={internForm.stipend}
                    onChange={(e) => setInternForm({ ...internForm, stipend: e.target.value })}
                    placeholder="₹60,000 / month"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Application Deadline</label>
                  <input
                    type="date"
                    value={internForm.deadline}
                    onChange={(e) => setInternForm({ ...internForm, deadline: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setIsInternModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md"
                >
                  Post Internship
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
