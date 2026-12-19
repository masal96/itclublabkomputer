import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  FolderGit2,
  Home,
  Newspaper,
  Plus,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { AbsensiSection } from './components/AbsensiSection';
import { CardStudioSection } from './components/CardStudioSection';
import { DataAnggotaSection } from './components/DataAnggotaSection';
import { JadwalSection } from './components/JadwalSection';
import { PortofolioSection } from './components/PortofolioSection';
import { PembelajaranSection } from './components/PembelajaranSection';
import { KegiatanSection } from './components/KegiatanSection';
import { KegiatanPostsPanel } from './components/KegiatanPostsPanel';
import { AdminLoginModal } from './components/AdminLoginModal';
import { JoinClubModal } from './components/JoinClubModal';
import { Footer } from './components/Footer';
import { PenilaianSection } from './components/PenilaianSection';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { AnalyticsSection } from './components/AnalyticsSection';
import { CertificateVerifyModal } from './components/CertificateVerifyModal';
import { OfflineIndicator } from './components/PWAControls';
import { UangKasSection } from './components/UangKasSection';

import { 
  INITIAL_STUDENTS, 
  INITIAL_ATTENDANCE, 
  INITIAL_SCHEDULE, 
  INITIAL_PORTFOLIO, 
  INITIAL_MODULES, 
  INITIAL_ACTIVITIES,
  INITIAL_ASSESSMENTS
} from './data/initialData';

import { 
  Student, 
  AttendanceRecord, 
  ScheduleItem, 
  PortfolioItem, 
  ActivityEvent,
  StudentAssessment,
  AdminUser,
  LearningModule,
  TaskSubmission,
  LabAnnouncement,
  StaffRoleEntry,
  PembinaCardProfile,
  ActivityPost,
  KasMeeting,
  KasPayment,
  KasExpense,
} from './types';

import {
  validateFirestoreConnection,
  fetchStudentsFromServer,
  getOrSeedStudents,
  saveStudentToFirestore,
  deleteStudentFromFirestore,
  subscribeToStudents,
  getOrSeedAttendance,
  addAttendanceRecord,
  resetAttendanceInFirestore,
  subscribeToAttendanceRecords,
  getOrSeedSchedules,
  saveScheduleToFirestore,
  deleteScheduleFromFirestore,
  resetSchedulesInFirestore,
  subscribeToSchedules,
  getOrSeedPortfolios,
  savePortfolioToFirestore,
  deletePortfolioFromFirestore,
  subscribeToPortfolios,
  getOrSeedActivities,
  saveActivityToFirestore,
  deleteActivityFromFirestore,
  subscribeToActivities,
  getWhatsAppConfigFromFirestore,
  saveWhatsAppConfigToFirestore,
  subscribeToWhatsAppConfig,
  getOrSeedAssessments,
  saveAssessmentToFirestore,
  deleteAssessmentFromFirestore,
  resetAssessmentsInFirestore,
  subscribeToAssessments,
  getPembinaCardFromFirestore,
  subscribeToPembinaCard,
  getCoachContactFromFirestore,
  subscribeToCoachContact,
  type CoachContactConfig,
  getOrSeedLearningModules,
  saveLearningModuleToFirestore,
  deleteLearningModuleFromFirestore,
  subscribeToLearningModules,
  saveTaskSubmissionToFirestore,
  deleteTaskSubmissionFromFirestore,
  subscribeToTaskSubmissions,
  getOrSeedAnnouncements,
  saveAnnouncementToFirestore,
  deleteAnnouncementFromFirestore,
  subscribeToAnnouncements,
  getOrSeedActivityPosts,
  fetchActivityPostsFromServer,
  saveActivityPostToFirestore,
  deleteActivityPostFromFirestore,
  subscribeToActivityPosts,
  subscribeToStaffRoles,
  saveStaffRoleToFirestore,
  deleteStaffRoleFromFirestore,
  getStaffRoleByEmail,
  consumeGoogleRedirectResult,
  subscribeToFirebaseAuth,
  signOutFirebase,
  fetchKasMeetingsFromServer,
  saveKasMeetingToFirestore,
  deleteKasMeetingWithPaymentsFromFirestore,
  subscribeToKasMeetings,
  fetchKasPaymentsFromServer,
  saveKasPaymentToFirestore,
  batchSaveKasPaymentsToFirestore,
  subscribeToKasPayments,
  fetchKasExpensesFromServer,
  saveKasExpenseToFirestore,
  deleteKasExpenseFromFirestore,
  subscribeToKasExpenses,
} from './services/firebase';
import { getWhatsAppConfig, saveWhatsAppConfig } from './utils/whatsapp';

function safeSetLocalStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    // Ignore QuotaExceededError or private-mode storage limits
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('beranda');
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('itclub_theme');
      if (saved === 'light') return false;
    } catch {}
    return true;
  });
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(false);
  const [joinModalOpen, setJoinModalOpen] = useState<boolean>(false);
  const [verifyCertModalOpen, setVerifyCertModalOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return Boolean(params.get('verify'));
    } catch {
      return false;
    }
  });
  const [verifyCertInitialCode, setVerifyCertInitialCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('verify') || '';
    } catch {
      return '';
    }
  });

  // Teacher Authentication state
  const [admin, setAdmin] = useState<AdminUser>(() => {
    try {
      const saved = localStorage.getItem('itclub_admin');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {
      isAuthenticated: false,
      name: '',
      nip: '',
      role: 'guru_admin',
      email: '',
      avatar: '',
    };
  });

  // Students Data with localStorage persistence (validated as array)
  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_students');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_STUDENTS;
  });

  // Attendance Records
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_attendance');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_ATTENDANCE;
  });

  // Schedule List
  const [scheduleList, setScheduleList] = useState<ScheduleItem[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_schedule');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_SCHEDULE;
  });

  // Portfolio List
  const [portfolioList, setPortfolioList] = useState<PortfolioItem[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_portfolio');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_PORTFOLIO;
  });

  // Activities List
  const [activityList, setActivityList] = useState<ActivityEvent[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_activities');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_ACTIVITIES;
  });

  // Student Assessments List
  const [assessments, setAssessments] = useState<StudentAssessment[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_assessments');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_ASSESSMENTS;
  });

  // Learning Modules (Firestore CRUD)
  const [learningModules, setLearningModules] = useState<LearningModule[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_modules');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_MODULES;
  });

  // Task Submissions
  const [taskSubmissions, setTaskSubmissions] = useState<TaskSubmission[]>([]);

  // Lab Announcements (loaded from cache or live Cloud Firestore)
  const [announcements, setAnnouncements] = useState<LabAnnouncement[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_announcements');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [];
  });

  // Activity Posts & IT Club Information Feed (loaded live from Cloud Firestore, never masked by demo data on fresh devices)
  const [activityPosts, setActivityPosts] = useState<ActivityPost[]>(() => {
    try {
      const saved = localStorage.getItem('itclub_activity_posts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid cache
    }
    return [];
  });
  const [isLoadingActivityPosts, setIsLoadingActivityPosts] = useState<boolean>(true);
  const [isRefreshingHomePosts, setIsRefreshingHomePosts] = useState<boolean>(false);
  const [homePostComposerSignal, setHomePostComposerSignal] = useState(0);

  // Staff Roles (Multi-Role RBAC)
  const [staffRoles, setStaffRoles] = useState<StaffRoleEntry[]>([]);

  // Weekly Kas Mingguan (Strictly Private — Guru Pembina Only, never persisted to public localStorage)
  const [kasMeetings, setKasMeetings] = useState<KasMeeting[]>([]);
  const [kasPayments, setKasPayments] = useState<KasPayment[]>([]);
  const [kasExpenses, setKasExpenses] = useState<KasExpense[]>([]);
  const [isLoadingKas, setIsLoadingKas] = useState<boolean>(false);
  const [kasSyncError, setKasSyncError] = useState<string | null>(null);

  // Synced Pembina Profile & Coach Contact
  const [pembinaProfile, setPembinaProfile] = useState<PembinaCardProfile>({
    id: 'pembina_card',
    name: 'Dwi Ambal Aziz, S.Kom., Gr.',
    nip: '321072605960009',
    roleTitle: 'Pembina Lab & IT Club',
    unit: 'Lab Komputer Terpadu',
    rfidUid: '2694914354',
    qrCodeData: 'ITCLUB:PEMBINA:321072605960009:Dwi Ambal Aziz, S.Kom., Gr.',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
    email: 'dwiambalaziz@gmail.com',
    phone: '085731731051',
  });

  const [coachContact, setCoachContact] = useState<CoachContactConfig>({
    coachName: 'Dwi Ambal Aziz, S.Kom., Gr.',
    coachWhatsapp: '6285731731051',
    coachEmail: 'dwiambalaziz@gmail.com',
  });

  // Save changes to localStorage safely (never crashes on QuotaExceededError)
  useEffect(() => {
    safeSetLocalStorage('itclub_admin', admin);
  }, [admin]);

  useEffect(() => {
    safeSetLocalStorage('itclub_students', students);
  }, [students]);

  useEffect(() => {
    safeSetLocalStorage('itclub_attendance', attendanceRecords);
  }, [attendanceRecords]);

  useEffect(() => {
    safeSetLocalStorage('itclub_schedule', scheduleList);
  }, [scheduleList]);

  useEffect(() => {
    safeSetLocalStorage('itclub_portfolio', portfolioList);
  }, [portfolioList]);

  useEffect(() => {
    safeSetLocalStorage('itclub_activities', activityList);
  }, [activityList]);

  useEffect(() => {
    safeSetLocalStorage('itclub_assessments', assessments);
  }, [assessments]);

  useEffect(() => {
    safeSetLocalStorage('itclub_modules', learningModules);
  }, [learningModules]);

  useEffect(() => {
    safeSetLocalStorage('itclub_announcements', announcements);
  }, [announcements]);

  useEffect(() => {
    safeSetLocalStorage('itclub_activity_posts', activityPosts);
  }, [activityPosts]);

  // Synchronize with Firebase Firestore Server
  useEffect(() => {
    // 1. Check server connection
    validateFirestoreConnection().catch((err) => {
      console.warn('Firestore connection check note:', err);
    });

    // 2. Fetch or seed students & subscribe in real-time
    getOrSeedStudents().then((serverStudents) => {
      if (Array.isArray(serverStudents)) {
        setStudents(serverStudents);
      }
    }).catch((err) => {
      console.warn('Firestore getOrSeedStudents error:', err);
    });

    const unsubStudents = subscribeToStudents((liveStudents) => {
      if (Array.isArray(liveStudents)) {
        setStudents(liveStudents);
      }
    });

    // 3. Fetch or seed attendance logs & subscribe in real-time
    getOrSeedAttendance().then((serverAttendance) => {
      if (Array.isArray(serverAttendance)) {
        setAttendanceRecords(serverAttendance);
      }
    }).catch((err) => {
      console.warn('Firestore getOrSeedAttendance error:', err);
    });

    const unsubAttendance = subscribeToAttendanceRecords((liveRecords) => {
      if (Array.isArray(liveRecords)) {
        setAttendanceRecords(liveRecords);
      }
    });

    // 4. Fetch or seed schedules & subscribe in real-time
    getOrSeedSchedules().then((serverSchedules) => {
      if (Array.isArray(serverSchedules)) {
        setScheduleList(serverSchedules);
      }
    }).catch((err) => {
      console.warn('Firestore getOrSeedSchedules error:', err);
    });

    const unsubSchedules = subscribeToSchedules((liveSchedules) => {
      if (Array.isArray(liveSchedules)) {
        setScheduleList(liveSchedules);
      }
    });

    // 5. Fetch or seed portfolios & subscribe in real-time
    getOrSeedPortfolios().then((serverPortfolios) => {
      if (Array.isArray(serverPortfolios)) {
        setPortfolioList(serverPortfolios);
      }
    }).catch((err) => {
      console.warn('Firestore getOrSeedPortfolios error:', err);
    });

    const unsubPortfolios = subscribeToPortfolios((livePortfolios) => {
      if (Array.isArray(livePortfolios)) {
        setPortfolioList(livePortfolios);
      }
    });

    // 6. Fetch or seed activities & subscribe in real-time
    getOrSeedActivities().then((serverActivities) => {
      if (Array.isArray(serverActivities)) {
        setActivityList(serverActivities);
      }
    }).catch((err) => {
      console.warn('Firestore getOrSeedActivities error:', err);
    });

    const unsubActivities = subscribeToActivities((liveActivities) => {
      if (Array.isArray(liveActivities)) {
        setActivityList(liveActivities);
      }
    });

    // 7. Fetch or seed student assessments & subscribe in real-time
    getOrSeedAssessments()
      .then((serverAssessments) => {
        if (Array.isArray(serverAssessments)) {
          setAssessments(serverAssessments);
        }
      })
      .catch((err) => {
        console.warn('Firestore getOrSeedAssessments error:', err);
      });

    const unsubAssessments = subscribeToAssessments((liveAssessments) => {
      if (Array.isArray(liveAssessments)) {
        setAssessments(liveAssessments);
      }
    });

    // 8. Learning Modules & Task Submissions
    getOrSeedLearningModules()
      .then((mods) => {
        if (Array.isArray(mods)) setLearningModules(mods);
      })
      .catch((err) => console.warn('Firestore getOrSeedLearningModules error:', err));
    const unsubModules = subscribeToLearningModules((liveMods) => {
      if (Array.isArray(liveMods)) setLearningModules(liveMods);
    });
    const unsubSubmissions = subscribeToTaskSubmissions((liveSubs) => {
      if (Array.isArray(liveSubs)) setTaskSubmissions(liveSubs);
    });

    // 9. Announcements
    getOrSeedAnnouncements()
      .then((list) => {
        if (Array.isArray(list)) setAnnouncements(list);
      })
      .catch((err) => console.warn('Firestore getOrSeedAnnouncements error:', err));
    const unsubAnnouncements = subscribeToAnnouncements((liveList) => {
      if (Array.isArray(liveList)) setAnnouncements(liveList);
    });

    // 9b. Activity Posts & IT Club Information Feed (server-first + real-time + focus/online sync)
    getOrSeedActivityPosts()
      .then((list) => {
        if (Array.isArray(list)) {
          setActivityPosts(list);
        }
      })
      .catch((err) => console.warn('Firestore getOrSeedActivityPosts error:', err))
      .finally(() => {
        setIsLoadingActivityPosts(false);
      });
    const unsubActivityPosts = subscribeToActivityPosts((livePosts) => {
      if (Array.isArray(livePosts)) {
        setActivityPosts(livePosts);
        setIsLoadingActivityPosts(false);
      }
    });

    const syncPostsFromCloud = () => {
      fetchActivityPostsFromServer()
        .then((fresh) => {
          setActivityPosts(fresh);
          setIsLoadingActivityPosts(false);
        })
        .catch(() => {
          // keep current state quietly if temporarily offline
        });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncPostsFromCloud();
      }
    };

    window.addEventListener('online', syncPostsFromCloud);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 10. Sync Pembina Profile & Coach Contact across Navbar, Login, Footer, Reports
    getPembinaCardFromFirestore()
      .then((p) => {
        if (p) setPembinaProfile((prev) => ({ ...prev, ...p }));
      })
      .catch((err) => console.warn('Firestore getPembinaCard error:', err));
    const unsubPembina = subscribeToPembinaCard((liveP) => {
      if (liveP) setPembinaProfile((prev) => ({ ...prev, ...liveP }));
    });

    getCoachContactFromFirestore()
      .then((c) => {
        if (c) setCoachContact(c);
      })
      .catch((err) => console.warn('Firestore getCoachContact error:', err));
    const unsubCoachContact = subscribeToCoachContact((liveC) => {
      if (liveC) setCoachContact(liveC);
    });

    return () => {
      unsubStudents();
      unsubAttendance();
      unsubSchedules();
      unsubPortfolios();
      unsubActivities();
      unsubAssessments();
      unsubModules();
      unsubSubmissions();
      unsubAnnouncements();
      unsubActivityPosts();
      unsubPembina();
      unsubCoachContact();
      window.removeEventListener('online', syncPostsFromCloud);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Sensitive Admin-Only Subscriptions (WhatsApp API Config & Google Staff Roles)
  useEffect(() => {
    if (!admin.isAuthenticated) {
      setStaffRoles([]);
      setKasMeetings([]);
      setKasPayments([]);
      setKasExpenses([]);
      setIsLoadingKas(false);
      setKasSyncError(null);
      return;
    }

    // Load WhatsApp Gateway config only for authenticated Pembina/Pengurus sessions
    getWhatsAppConfigFromFirestore()
      .then((serverConfig) => {
        if (serverConfig && (serverConfig.apiKey || serverConfig.mode)) {
          saveWhatsAppConfig(serverConfig);
        } else {
          const local = getWhatsAppConfig();
          if (local && local.apiKey) {
            saveWhatsAppConfigToFirestore(local).catch(console.warn);
          }
        }
      })
      .catch((err) => console.warn('Firestore getWhatsAppConfig error:', err));

    const unsubWaConfig = subscribeToWhatsAppConfig((liveWaConfig) => {
      if (liveWaConfig) {
        saveWhatsAppConfig(liveWaConfig);
      }
    });

    // Subscribe to staff_roles & private weekly kas ONLY when signed in as Guru Pembina
    let unsubStaffRoles = () => {};
    let unsubKasMeetings = () => {};
    let unsubKasPayments = () => {};
    let unsubKasExpenses = () => {};

    if (admin.role === 'guru_admin' && admin.authProvider === 'google') {
      unsubStaffRoles = subscribeToStaffRoles((liveRoles) => {
        if (Array.isArray(liveRoles)) setStaffRoles(liveRoles);
      });

      setIsLoadingKas(true);
      setKasSyncError(null);

      Promise.all([
        fetchKasMeetingsFromServer(),
        fetchKasPaymentsFromServer(),
        fetchKasExpensesFromServer(),
      ])
        .then(([mtgs, pays, exps]) => {
          setKasMeetings(mtgs);
          setKasPayments(pays);
          setKasExpenses(exps);
          setKasSyncError(null);
        })
        .catch((err) => {
          console.warn('Firestore kas initial fetch note:', err);
          setKasSyncError(
            'Gagal memuat data kas dari Cloud Firestore. Pastikan Anda login menggunakan Akun Google Pembina.'
          );
        })
        .finally(() => {
          setIsLoadingKas(false);
        });

      const handleKasSubError = () => {
        setKasSyncError(
          'Akses database kas memerlukan sesi Login Google Pembina yang aktif.'
        );
      };

      unsubKasMeetings = subscribeToKasMeetings((list) => {
        setKasMeetings(list);
        setKasSyncError(null);
      }, handleKasSubError);

      unsubKasPayments = subscribeToKasPayments((list) => {
        setKasPayments(list);
      }, handleKasSubError);

      unsubKasExpenses = subscribeToKasExpenses((list) => {
        setKasExpenses(list);
      }, handleKasSubError);
    } else {
      setKasMeetings([]);
      setKasPayments([]);
      setKasExpenses([]);
      setIsLoadingKas(false);
      setKasSyncError(null);
    }

    return () => {
      unsubWaConfig();
      unsubStaffRoles();
      unsubKasMeetings();
      unsubKasPayments();
      unsubKasExpenses();
    };
  }, [admin.isAuthenticated, admin.role, admin.authProvider]);

  // Sync Firebase Google Auth session (supports reload persistence & redirect fallback)
  useEffect(() => {
    let active = true;
    let redirectChecked = false;
    let latestAuthUser: { email?: string | null; displayName?: string | null; photoURL?: string | null } | null = null;

    const clearExpiredGoogleSession = () => {
      if (!active) return;
      setAdmin((prev) => {
        if (!prev.isAuthenticated || prev.authProvider !== 'google') {
          return prev;
        }
        return {
          isAuthenticated: false,
          name: '',
          nip: '',
          role: 'guru_admin',
          email: '',
          avatar: '',
        };
      });
    };

    const applyFirebaseUser = async (fbUser: { email?: string | null; displayName?: string | null; photoURL?: string | null } | null) => {
      if (!active || !fbUser?.email) return;
      const email = fbUser.email.trim().toLowerCase();
      const roleEntry = await getStaffRoleByEmail(email, pembinaProfile.email);
      if (!active) return;
      if (!roleEntry) {
        await signOutFirebase();
        clearExpiredGoogleSession();
        return;
      }
      const isPembina = roleEntry.role === 'guru_admin';
      setAdmin({
        isAuthenticated: true,
        name: isPembina
          ? pembinaProfile.name || fbUser.displayName || roleEntry.name
          : roleEntry.name || fbUser.displayName || 'Pengurus IT Club',
        nip: isPembina ? pembinaProfile.nip || '' : '',
        role: roleEntry.role,
        email,
        avatar:
          (isPembina ? pembinaProfile.avatarUrl : '') ||
          fbUser.photoURL ||
          'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
        authProvider: 'google',
      });
    };

    consumeGoogleRedirectResult()
      .then((redirectUser) => {
        redirectChecked = true;
        if (redirectUser) {
          latestAuthUser = redirectUser;
          applyFirebaseUser(redirectUser).catch(console.warn);
        } else if (!latestAuthUser) {
          clearExpiredGoogleSession();
        }
      })
      .catch((err) => {
        redirectChecked = true;
        console.warn(err);
      });

    const unsubAuth = subscribeToFirebaseAuth((fbUser) => {
      latestAuthUser = fbUser;
      if (fbUser) {
        applyFirebaseUser(fbUser).catch(console.warn);
      } else if (redirectChecked) {
        clearExpiredGoogleSession();
      }
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, [pembinaProfile.email, pembinaProfile.name, pembinaProfile.nip, pembinaProfile.avatarUrl]);

  // Handlers
  const handleLoginSuccess = (user: AdminUser) => {
    setAdmin(user);
    if (activeTab === 'beranda') {
      setActiveTab('absensi');
    }
  };

  const handleLogoutAdmin = () => {
    signOutFirebase().catch(() => {});
    setAdmin({
      isAuthenticated: false,
      name: '',
      nip: '',
      role: 'guru_admin',
      email: '',
      avatar: '',
    });
    setKasMeetings([]);
    setKasPayments([]);
    setKasExpenses([]);
    setKasSyncError(null);
    if (activeTab === 'absensi' || activeTab === 'kartu' || activeTab === 'anggota' || activeTab === 'kas') {
      setActiveTab('beranda');
    }
  };

  const handleAddAttendance = async (record: AttendanceRecord) => {
    setAttendanceRecords((prev) => [record, ...prev]);
    try {
      await addAttendanceRecord(record);
    } catch (err) {
      setAttendanceRecords((prev) => prev.filter((r) => r.id !== record.id));
      console.error('Failed saving attendance to Cloud Firestore:', err);
      throw err;
    }
  };

  const handleRefreshStudents = async () => {
    const fresh = await fetchStudentsFromServer();
    if (Array.isArray(fresh)) {
      setStudents(fresh);
    }
  };

  const handleAddStudent = async (newStudent: Student) => {
    setStudents((prev) => [newStudent, ...prev]);
    try {
      await saveStudentToFirestore(newStudent);
    } catch (err) {
      setStudents((prev) => prev.filter((s) => s.id !== newStudent.id));
      console.error('Error saving student to Firestore:', err);
      throw err;
    }
  };

  const handleUpdateStudent = async (updatedStudent: Student) => {
    const previous = students.find((s) => s.id === updatedStudent.id);
    setStudents((prev) => prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s)));
    try {
      await saveStudentToFirestore(updatedStudent);
    } catch (err) {
      if (previous) {
        setStudents((prev) => prev.map((s) => (s.id === previous.id ? previous : s)));
      }
      console.error('Error updating student to Firestore:', err);
      throw err;
    }
  };

  const handleDeleteStudent = async (id: string) => {
    const snapshot = students;
    setStudents((prev) => prev.filter((s) => s.id !== id));
    try {
      await deleteStudentFromFirestore(id);
    } catch (err) {
      setStudents(snapshot);
      console.error('Error deleting student from Firestore:', err);
      throw err;
    }
  };

  const handleResetAttendance = async (): Promise<number> => {
    if (admin.role !== 'guru_admin') {
      throw new Error('Hanya Pembina Utama yang diizinkan mereset riwayat absensi.');
    }
    const deletedCount = await resetAttendanceInFirestore();
    setAttendanceRecords([]);
    safeSetLocalStorage('itclub_attendance', []);
    return deletedCount;
  };

  const handleAddSchedule = async (item: ScheduleItem) => {
    setScheduleList((prev) => [item, ...prev]);
    try {
      await saveScheduleToFirestore(item);
    } catch (err) {
      setScheduleList((prev) => prev.filter((s) => s.id !== item.id));
      console.error('Error saving schedule to Firestore:', err);
      throw err;
    }
  };

  const handleUpdateSchedule = async (updated: ScheduleItem) => {
    const previous = scheduleList.find((s) => s.id === updated.id);
    setScheduleList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    try {
      await saveScheduleToFirestore(updated);
    } catch (err) {
      if (previous) {
        setScheduleList((prev) => prev.map((s) => (s.id === previous.id ? previous : s)));
      }
      console.error('Error updating schedule to Firestore:', err);
      throw err;
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    const snapshot = scheduleList;
    const nextList = scheduleList.filter((s) => s.id !== id);
    setScheduleList(nextList);
    try {
      await deleteScheduleFromFirestore(id);
      safeSetLocalStorage('itclub_schedule', nextList);
    } catch (err) {
      setScheduleList(snapshot);
      console.error('Error deleting schedule from Firestore:', err);
      throw err;
    }
  };

  const handleResetSchedules = async (): Promise<number> => {
    if (admin.role !== 'guru_admin') {
      throw new Error('Hanya Pembina Utama yang diizinkan menghapus seluruh jadwal.');
    }
    const deletedCount = await resetSchedulesInFirestore();
    setScheduleList([]);
    safeSetLocalStorage('itclub_schedule', []);
    return deletedCount;
  };

  const handleAddPortfolio = async (item: PortfolioItem) => {
    setPortfolioList((prev) => [item, ...prev]);
    try {
      await savePortfolioToFirestore(item);
    } catch (err) {
      setPortfolioList((prev) => prev.filter((p) => p.id !== item.id));
      console.error('Error saving portfolio to Firestore:', err);
      throw err;
    }
  };

  const handleUpdatePortfolio = async (updated: PortfolioItem) => {
    const previous = portfolioList.find((p) => p.id === updated.id);
    setPortfolioList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    try {
      await savePortfolioToFirestore(updated);
    } catch (err) {
      if (previous) {
        setPortfolioList((prev) => prev.map((p) => (p.id === previous.id ? previous : p)));
      }
      console.error('Error updating portfolio to Firestore:', err);
      throw err;
    }
  };

  const handleDeletePortfolio = async (id: string) => {
    const snapshot = portfolioList;
    setPortfolioList((prev) => prev.filter((p) => p.id !== id));
    try {
      await deletePortfolioFromFirestore(id);
    } catch (err) {
      setPortfolioList(snapshot);
      console.error('Error deleting portfolio from Firestore:', err);
      throw err;
    }
  };

  const handleAddActivity = async (item: ActivityEvent) => {
    setActivityList((prev) => [item, ...prev]);
    try {
      await saveActivityToFirestore(item);
    } catch (err) {
      setActivityList((prev) => prev.filter((a) => a.id !== item.id));
      console.error('Error saving activity to Firestore:', err);
      throw err;
    }
  };

  const handleUpdateActivity = async (updated: ActivityEvent) => {
    const previous = activityList.find((a) => a.id === updated.id);
    setActivityList((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    try {
      await saveActivityToFirestore(updated);
    } catch (err) {
      if (previous) {
        setActivityList((prev) => prev.map((a) => (a.id === previous.id ? previous : a)));
      }
      console.error('Error updating activity to Firestore:', err);
      throw err;
    }
  };

  const handleDeleteActivity = async (id: string) => {
    const snapshot = activityList;
    setActivityList((prev) => prev.filter((a) => a.id !== id));
    try {
      await deleteActivityFromFirestore(id);
    } catch (err) {
      setActivityList(snapshot);
      console.error('Error deleting activity from Firestore:', err);
      throw err;
    }
  };

  const handleAddAssessment = async (item: StudentAssessment) => {
    setAssessments((prev) => [item, ...prev]);
    try {
      await saveAssessmentToFirestore(item);
    } catch (err) {
      setAssessments((prev) => prev.filter((a) => a.id !== item.id));
      console.error('Error saving assessment to Firestore:', err);
      throw err;
    }
  };

  const handleUpdateAssessment = async (updated: StudentAssessment) => {
    const previous = assessments.find((a) => a.id === updated.id);
    setAssessments((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    try {
      await saveAssessmentToFirestore(updated);
    } catch (err) {
      if (previous) {
        setAssessments((prev) => prev.map((a) => (a.id === previous.id ? previous : a)));
      }
      console.error('Error updating assessment to Firestore:', err);
      throw err;
    }
  };

  const handleDeleteAssessment = async (id: string) => {
    const snapshot = assessments;
    const nextList = assessments.filter((a) => a.id !== id);
    setAssessments(nextList);
    try {
      await deleteAssessmentFromFirestore(id);
      safeSetLocalStorage('itclub_assessments', nextList);
    } catch (err) {
      setAssessments(snapshot);
      console.error('Error deleting assessment from Firestore:', err);
      throw err;
    }
  };

  const handleResetAssessments = async (): Promise<number> => {
    if (admin.role !== 'guru_admin') {
      throw new Error('Hanya Pembina Utama yang diizinkan menghapus seluruh data penilaian.');
    }
    const deletedCount = await resetAssessmentsInFirestore();
    setAssessments([]);
    safeSetLocalStorage('itclub_assessments', []);
    return deletedCount;
  };

  // Learning Modules & Task Submissions Handlers
  const handleSaveLearningModule = async (mod: LearningModule) => {
    await saveLearningModuleToFirestore(mod);
    setLearningModules((prev) => {
      const exists = prev.some((m) => m.id === mod.id);
      return exists ? prev.map((m) => (m.id === mod.id ? mod : m)) : [mod, ...prev];
    });
  };

  const handleDeleteLearningModule = async (id: string) => {
    await deleteLearningModuleFromFirestore(id);
    setLearningModules((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveTaskSubmission = async (sub: TaskSubmission) => {
    await saveTaskSubmissionToFirestore(sub);
    setTaskSubmissions((prev) => {
      const exists = prev.some((s) => s.id === sub.id);
      return exists ? prev.map((s) => (s.id === sub.id ? sub : s)) : [sub, ...prev];
    });
  };

  const handleDeleteTaskSubmission = async (id: string) => {
    await deleteTaskSubmissionFromFirestore(id);
    setTaskSubmissions((prev) => prev.filter((s) => s.id !== id));
  };

  // Announcements Handlers
  const handleSaveAnnouncement = async (ann: LabAnnouncement) => {
    await saveAnnouncementToFirestore(ann);
    setAnnouncements((prev) => {
      const exists = prev.some((a) => a.id === ann.id);
      return exists ? prev.map((a) => (a.id === ann.id ? ann : a)) : [ann, ...prev];
    });
  };

  const handleDeleteAnnouncement = async (id: string) => {
    await deleteAnnouncementFromFirestore(id);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
  };

  // Activity Posts Handlers
  const handleRefreshActivityPosts = async () => {
    const fresh = await fetchActivityPostsFromServer();
    setActivityPosts(fresh);
    setIsLoadingActivityPosts(false);
  };

  const handleSaveActivityPost = async (post: ActivityPost) => {
    const confirmedPost = await saveActivityPostToFirestore(post);
    setActivityPosts((prev) => {
      const exists = prev.some((p) => p.id === confirmedPost.id);
      const next = exists
        ? prev.map((p) => (p.id === confirmedPost.id ? confirmedPost : p))
        : [confirmedPost, ...prev];
      return [...next].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    });
  };

  const handleDeleteActivityPost = async (id: string) => {
    await deleteActivityPostFromFirestore(id);
    setActivityPosts((prev) => prev.filter((p) => p.id !== id));
  };

  // Staff Roles Handlers
  const handleSaveStaffRole = async (entry: StaffRoleEntry) => {
    await saveStaffRoleToFirestore(entry);
    setStaffRoles((prev) => {
      const exists = prev.some((r) => r.email.toLowerCase() === entry.email.toLowerCase());
      return exists
        ? prev.map((r) => (r.email.toLowerCase() === entry.email.toLowerCase() ? entry : r))
        : [entry, ...prev];
    });
  };

  const handleDeleteStaffRole = async (email: string) => {
    await deleteStaffRoleFromFirestore(email);
    setStaffRoles((prev) => prev.filter((r) => r.email.toLowerCase() !== email.toLowerCase()));
  };

  // Weekly Kas Mingguan Handlers (Strictly Guru Pembina Only)
  const handleRefreshKas = async () => {
    if (!admin.isAuthenticated || admin.role !== 'guru_admin') return;
    const [mtgs, pays, exps] = await Promise.all([
      fetchKasMeetingsFromServer(),
      fetchKasPaymentsFromServer(),
      fetchKasExpensesFromServer(),
    ]);
    setKasMeetings(mtgs);
    setKasPayments(pays);
    setKasExpenses(exps);
    setKasSyncError(null);
  };

  const handleSaveKasMeeting = async (meeting: KasMeeting) => {
    const saved = await saveKasMeetingToFirestore(meeting);
    setKasMeetings((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      const next = exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev];
      return [...next].sort((a, b) => {
        const d = (b.date || '').localeCompare(a.date || '');
        return d !== 0 ? d : (b.weekNumber || 0) - (a.weekNumber || 0);
      });
    });
  };

  const handleDeleteKasMeeting = async (meetingId: string) => {
    const relatedIds = kasPayments.filter((p) => p.meetingId === meetingId).map((p) => p.id);
    await deleteKasMeetingWithPaymentsFromFirestore(meetingId, relatedIds);
    setKasMeetings((prev) => prev.filter((m) => m.id !== meetingId));
    setKasPayments((prev) => prev.filter((p) => p.meetingId !== meetingId));
  };

  const handleSaveKasPayment = async (payment: KasPayment) => {
    const saved = await saveKasPaymentToFirestore(payment);
    setKasPayments((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
  };

  const handleBatchSaveKasPayments = async (paymentsList: KasPayment[]) => {
    const savedList = await batchSaveKasPaymentsToFirestore(paymentsList);
    setKasPayments((prev) => {
      const map = new Map(prev.map((p) => [p.id, p]));
      for (const s of savedList) {
        map.set(s.id, s);
      }
      return Array.from(map.values());
    });
  };

  const handleSaveKasExpense = async (expense: KasExpense) => {
    const saved = await saveKasExpenseToFirestore(expense);
    setKasExpenses((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      const next = exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
      return [...next].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    });
  };

  const handleDeleteKasExpense = async (expenseId: string) => {
    await deleteKasExpenseFromFirestore(expenseId);
    setKasExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  useEffect(() => {
    try {
      localStorage.setItem('itclub_theme', isDarkMode ? 'dark' : 'light');
    } catch {}
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light-theme');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light-theme');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  const isStaffAuthorized =
    admin.isAuthenticated && (admin.role === 'guru_admin' || admin.role === 'pengurus');
  const isPembinaAuthorized = admin.isAuthenticated && admin.role === 'guru_admin';

  // Ensure protected tabs never render blank if an auth session expires or role changes
  useEffect(() => {
    const isStaffTab = activeTab === 'absensi' || activeTab === 'kartu' || activeTab === 'anggota';
    if ((isStaffTab && !isStaffAuthorized) || (activeTab === 'kas' && !isPembinaAuthorized)) {
      setActiveTab('beranda');
    }
  }, [activeTab, isStaffAuthorized, isPembinaAuthorized]);

  const handleNavigateTab = (tab: string) => {
    if ((tab === 'absensi' || tab === 'kartu' || tab === 'anggota') && !isStaffAuthorized) {
      setAdminModalOpen(true);
      return;
    }
    if (tab === 'kas' && !isPembinaAuthorized) {
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (tab === 'beranda' || tab === 'kegiatan') {
      fetchActivityPostsFromServer()
        .then((fresh) => {
          setActivityPosts(fresh);
          setIsLoadingActivityPosts(false);
        })
        .catch(() => {
          // ignore silent background refresh failure
        });
    }
    if (tab === 'anggota' || tab === 'kartu' || tab === 'absensi' || tab === 'kas') {
      fetchStudentsFromServer()
        .then((fresh) => {
          if (Array.isArray(fresh) && fresh.length > 0) {
            setStudents(fresh);
          }
        })
        .catch(() => {
          // ignore silent background refresh failure
        });
    }
  };

  const isProgramPage =
    activeTab === 'kegiatan' ||
    activeTab === 'pembelajaran' ||
    activeTab === 'portofolio';

  const programPageTitle =
    activeTab === 'kegiatan'
      ? 'Agenda Kegiatan'
      : activeTab === 'pembelajaran'
      ? 'Materi Pembelajaran & Tugas'
      : 'Portofolio Karya Siswa';

  return (
    <div
      className={`min-h-screen ${
        isDarkMode
          ? 'dark bg-[#080c16] text-slate-100'
          : 'light-theme bg-slate-50 text-slate-900'
      } flex flex-col font-sans transition-colors duration-200`}
    >
      
      {/* Navigation Bar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleNavigateTab}
        admin={admin}
        onOpenAdminModal={() => setAdminModalOpen(true)}
        onLogoutAdmin={handleLogoutAdmin}
        onOpenJoinModal={() => setJoinModalOpen(true)}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />

      {/* Main Content View Switcher */}
      <main className="flex-1">
        {/* Dedicated Sub-Page Header Bar for Kegiatan, Pembelajaran, & Portofolio */}
        {isProgramPage && (
          <div className="border-b border-cyan-900/30 bg-[#0b1120]/90">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Breadcrumb */}
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={() => handleNavigateTab('beranda')}
                  className="hover:text-cyan-300 flex items-center gap-1 transition-colors"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Beranda</span>
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-slate-300">Kegiatan</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <span className="text-cyan-300 font-semibold">{programPageTitle}</span>
              </div>

              {/* Quick Tab Switcher between the 3 Dedicated Pages */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-slate-950 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('kegiatan')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      activeTab === 'kegiatan'
                        ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Kegiatan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('pembelajaran')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      activeTab === 'pembelajaran'
                        ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Pembelajaran</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('portofolio')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      activeTab === 'portofolio'
                        ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FolderGit2 className="w-3.5 h-3.5" />
                    <span>Portofolio</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleNavigateTab('beranda')}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Beranda</span>
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* BERANDA */}
        {activeTab === 'beranda' && (
          <>
            {/* Papan Pengumuman Cepat Lab */}
            <AnnouncementBanner
              admin={admin}
              announcements={announcements}
              onSaveAnnouncement={handleSaveAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
            />

            <HeroSection
              onExplorePortfolio={() => handleNavigateTab('portofolio')}
              onExploreModules={() => handleNavigateTab('pembelajaran')}
              onOpenJoinModal={() => setJoinModalOpen(true)}
            />

            {/* Public IT Club Activity Posts & Latest Information on Beranda */}
            <section className="border-t border-cyan-900/20 bg-[#080c16] py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-cyan-400 mb-1.5">
                      <Newspaper className="w-4 h-4" />
                      <span>Kabar &amp; Dokumentasi Terbaru</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight text-balance">
                      Postingan Kegiatan &amp; Informasi IT Club
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                      Dokumentasi aktivitas lab, informasi kegiatan, prestasi anggota, dan pengumuman terbaru untuk publik dan wali murid.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={isRefreshingHomePosts}
                      onClick={async () => {
                        setIsRefreshingHomePosts(true);
                        try {
                          await handleRefreshActivityPosts();
                        } catch {
                          // ignore silently
                        } finally {
                          setIsRefreshingHomePosts(false);
                        }
                      }}
                      title="Muat ulang postingan terbaru dari Cloud Firestore"
                      className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 hover:text-cyan-300 flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingHomePosts ? 'animate-spin text-cyan-400' : ''}`} />
                      <span>Sinkronkan</span>
                    </button>
                    {admin.isAuthenticated && (
                      <button
                        type="button"
                        onClick={() => setHomePostComposerSignal((n) => n + 1)}
                        className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Buat Postingan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleNavigateTab('kegiatan')}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <span>Lihat Semua ({activityPosts.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <KegiatanPostsPanel
                  compact
                  maxItems={6}
                  admin={admin}
                  posts={activityPosts}
                  isLoading={isLoadingActivityPosts}
                  onRefresh={handleRefreshActivityPosts}
                  onSavePost={handleSaveActivityPost}
                  onDeletePost={handleDeleteActivityPost}
                  openComposerSignal={homePostComposerSignal}
                  onViewAll={() => handleNavigateTab('kegiatan')}
                />
              </div>
            </section>

            {/* Compact Hub Directory linking to Dedicated Pages (Kegiatan, Pembelajaran, Portofolio) */}
            <section className="border-t border-cyan-900/20 bg-[#070b14]/80 py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                  <div>
                    <span className="text-xs font-mono uppercase tracking-wider text-cyan-400">
                      Direktori Halaman Program IT Club
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                      Kegiatan, Pembelajaran &amp; Portofolio
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1">
                      Pilih halaman di bawah ini atau gunakan daftar menu <strong className="text-cyan-300">Kegiatan</strong> di bilah atas.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Card 1: Agenda Kegiatan */}
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('kegiatan')}
                    className="group text-left p-5 rounded-2xl bg-[#0b1120] border border-slate-800 hover:border-cyan-500/50 transition-all shadow-xl flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                          <Trophy className="w-5 h-5" />
                        </div>
                        <span className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/30">
                          {activityPosts.length} Post · {activityList.length} Agenda
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white group-hover:text-cyan-300 transition-colors">
                        Agenda &amp; Event Kegiatan
                      </h3>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        Jadwal workshop, lomba internal, bootcamp, serta formulir pendaftaran kegiatan ke WhatsApp &amp; Email Pembina.
                      </p>
                    </div>
                    <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-cyan-400">
                      <span>Buka Kegiatan</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>

                  {/* Card 2: Pembelajaran */}
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('pembelajaran')}
                    className="group text-left p-5 rounded-2xl bg-[#0b1120] border border-slate-800 hover:border-teal-500/50 transition-all shadow-xl flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
                          <BookOpen className="w-5 h-5" />
                        </div>
                        <span className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold bg-teal-950 text-teal-300 border border-teal-500/30">
                          {learningModules.length} Modul
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white group-hover:text-teal-300 transition-colors">
                        Pembelajaran &amp; Tugas
                      </h3>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        Modul praktikum C# .NET, Python, Scratch, Desain, Robotika &amp; IoT beserta ruang pengumpulan tugas siswa.
                      </p>
                    </div>
                    <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-teal-400">
                      <span>Buka Pembelajaran</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>

                  {/* Card 3: Portofolio */}
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('portofolio')}
                    className="group text-left p-5 rounded-2xl bg-[#0b1120] border border-slate-800 hover:border-violet-500/50 transition-all shadow-xl flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
                          <FolderGit2 className="w-5 h-5" />
                        </div>
                        <span className="px-2.5 py-0.5 rounded text-[11px] font-mono font-bold bg-violet-950 text-violet-300 border border-violet-500/30">
                          {portfolioList.length} Karya
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-white group-hover:text-violet-300 transition-colors">
                        Galeri Portofolio Siswa
                      </h3>
                      <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                        Etalase karya aplikasi, game, desain, dan proyek IoT siswa lengkap dengan tautan langsung hasil proyek.
                      </p>
                    </div>
                    <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs font-bold text-violet-400">
                      <span>Buka Portofolio</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>
                </div>

                {/* Compact Live Attendance & Division Statistics on Beranda */}
                <div className="mt-10">
                  <AnalyticsSection
                    students={students}
                    attendanceRecords={attendanceRecords}
                    compact
                  />
                </div>
              </div>
            </section>
          </>
        )}

        {/* KEGIATAN (HALAMAN KHUSUS) */}
        {activeTab === 'kegiatan' && (
          <KegiatanSection
            admin={admin}
            activities={activityList}
            activityPosts={activityPosts}
            onAddActivity={handleAddActivity}
            onUpdateActivity={handleUpdateActivity}
            onDeleteActivity={handleDeleteActivity}
            onSavePost={handleSaveActivityPost}
            onDeletePost={handleDeleteActivityPost}
            onRefreshPosts={handleRefreshActivityPosts}
            isLoadingPosts={isLoadingActivityPosts}
            onOpenAdminModal={() => setAdminModalOpen(true)}
            onOpenJoinModal={() => setJoinModalOpen(true)}
          />
        )}

        {/* PEMBELAJARAN & PENGUMPULAN TUGAS (HALAMAN KHUSUS) */}
        {activeTab === 'pembelajaran' && (
          <PembelajaranSection
            admin={admin}
            modules={learningModules}
            submissions={taskSubmissions}
            onSaveModule={handleSaveLearningModule}
            onDeleteModule={handleDeleteLearningModule}
            onSaveSubmission={handleSaveTaskSubmission}
            onDeleteSubmission={handleDeleteTaskSubmission}
            onNavigateToPenilaian={() => handleNavigateTab('penilaian')}
          />
        )}

        {/* PORTOFOLIO (HALAMAN KHUSUS) */}
        {activeTab === 'portofolio' && (
          <PortofolioSection
            admin={admin}
            portfolioList={portfolioList}
            onAddPortfolio={handleAddPortfolio}
            onUpdatePortfolio={handleUpdatePortfolio}
            onDeletePortfolio={handleDeletePortfolio}
            onOpenAdminModal={() => setAdminModalOpen(true)}
          />
        )}

        {/* JADWAL */}
        {activeTab === 'jadwal' && (
          <JadwalSection
            admin={admin}
            scheduleList={scheduleList}
            onAddSchedule={handleAddSchedule}
            onUpdateSchedule={handleUpdateSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onResetSchedules={handleResetSchedules}
            onOpenAdminModal={() => setAdminModalOpen(true)}
          />
        )}

        {/* PENILAIAN & RAPOR WALI MURID (PUBLIC READ + GURU CRUD) */}
        {activeTab === 'penilaian' && (
          <PenilaianSection
            admin={admin}
            students={students}
            attendanceRecords={attendanceRecords}
            assessments={assessments}
            onAddAssessment={handleAddAssessment}
            onUpdateAssessment={handleUpdateAssessment}
            onDeleteAssessment={handleDeleteAssessment}
            onResetAssessments={handleResetAssessments}
            onOpenAdminModal={() => setAdminModalOpen(true)}
            onOpenVerifyCert={() => {
              setVerifyCertInitialCode('');
              setVerifyCertModalOpen(true);
            }}
          />
        )}

        {/* ABSENSI QR & RFID (HIDDEN FROM PUBLIC — GURU PEMBINA & PENGURUS ONLY) */}
        {activeTab === 'absensi' && isStaffAuthorized && (
          <AbsensiSection
            admin={admin}
            students={students}
            attendanceRecords={attendanceRecords}
            onAddAttendance={handleAddAttendance}
            onResetAttendance={handleResetAttendance}
            onOpenAdminModal={() => setAdminModalOpen(true)}
          />
        )}

        {/* CETAK KARTU ANGGOTA (HIDDEN FROM PUBLIC — GURU PEMBINA & PENGURUS ONLY) */}
        {activeTab === 'kartu' && isStaffAuthorized && (
          <CardStudioSection
            admin={admin}
            students={students}
            onAddStudent={handleAddStudent}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onOpenAdminModal={() => setAdminModalOpen(true)}
          />
        )}

        {/* DATA ANGGOTA (HIDDEN FROM PUBLIC — GURU PEMBINA & PENGURUS ONLY) */}
        {activeTab === 'anggota' && isStaffAuthorized && (
          <DataAnggotaSection
            admin={admin}
            students={students}
            onAddStudent={handleAddStudent}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onRefreshStudents={handleRefreshStudents}
            onOpenAdminModal={() => setAdminModalOpen(true)}
            onNavigateToCardStudio={() => {
              setActiveTab('kartu');
            }}
          />
        )}

        {/* UANG KAS MINGGUAN (STRICTLY PRIVATE: GURU PEMBINA ONLY, INVISIBLE TO PUBLIC) */}
        {activeTab === 'kas' && isPembinaAuthorized && (
          <UangKasSection
            admin={admin}
            students={students}
            attendanceRecords={attendanceRecords}
            meetings={kasMeetings}
            payments={kasPayments}
            expenses={kasExpenses}
            isLoading={isLoadingKas}
            syncError={kasSyncError}
            onSaveMeeting={handleSaveKasMeeting}
            onDeleteMeeting={handleDeleteKasMeeting}
            onSavePayment={handleSaveKasPayment}
            onBatchSavePayments={handleBatchSaveKasPayments}
            onSaveExpense={handleSaveKasExpense}
            onDeleteExpense={handleDeleteKasExpense}
            onRefresh={handleRefreshKas}
          />
        )}

      </main>

      {/* Footer */}
      <Footer
        admin={admin}
        setActiveTab={handleNavigateTab}
        onOpenAdminModal={() => setAdminModalOpen(true)}
        onOpenJoinModal={() => setJoinModalOpen(true)}
        coachEmail={coachContact.coachEmail || pembinaProfile.email}
        coachPhone={coachContact.coachWhatsapp || pembinaProfile.phone}
      />

      {/* Admin Login & Multi-Role Manager Modal */}
      <AdminLoginModal
        isOpen={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        pembinaProfile={pembinaProfile}
        currentAdmin={admin}
        staffRoles={staffRoles}
        onSaveStaffRole={handleSaveStaffRole}
        onDeleteStaffRole={handleDeleteStaffRole}
      />

      {/* Join Club Registration Modal */}
      <JoinClubModal
        isOpen={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onStudentRegistered={(newStd) => handleAddStudent(newStd)}
      />

      {/* QR E-Sertifikat Verification Modal */}
      <CertificateVerifyModal
        isOpen={verifyCertModalOpen}
        initialCode={verifyCertInitialCode}
        assessments={assessments}
        onClose={() => {
          setVerifyCertModalOpen(false);
          if (window.location.search.includes('verify=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />

      {/* PWA Offline Status Indicator */}
      <OfflineIndicator />

    </div>
  );
}
