import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore,
  initializeFirestore,
  collection, 
  doc, 
  setDoc, 
  deleteDoc,
  getDocs,
  getDocsFromServer,
  getDoc,
  getDocFromServer,
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  writeBatch,
  Firestore
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  type User as FirebaseUser,
} from 'firebase/auth';
import config from '../../firebase-applet-config.json';
import {
  Student,
  AttendanceRecord,
  ScheduleItem,
  PortfolioItem,
  ActivityEvent,
  StudentAssessment,
  PembinaCardProfile,
  ActivityRegistration,
  LearningModule,
  TaskSubmission,
  LabAnnouncement,
  StaffRoleEntry,
  ActivityPost,
  KasMeeting,
  KasPayment,
  KasExpense,
} from '../types';
import { WhatsAppGatewayConfig } from '../utils/whatsapp';
import { 
  INITIAL_STUDENTS, 
  INITIAL_ATTENDANCE, 
  INITIAL_SCHEDULE, 
  INITIAL_PORTFOLIO,
  INITIAL_ACTIVITIES,
  INITIAL_ASSESSMENTS,
  INITIAL_MODULES
} from '../data/initialData';

// Firebase Configuration with reliable fallbacks for external deployments (Vercel, Netlify)
export const FIREBASE_CONFIG = {
  apiKey: config?.apiKey || "AIzaSyDj9YZdJYNzfVQCoAbNzL4yOteSn0PWkG0",
  authDomain: config?.authDomain || "angular-bonbon-93kqt.firebaseapp.com",
  projectId: config?.projectId || "angular-bonbon-93kqt",
  storageBucket: config?.storageBucket || "angular-bonbon-93kqt.firebasestorage.app",
  messagingSenderId: config?.messagingSenderId || "59593777959",
  appId: config?.appId || "1:59593777959:web:41070e9e23b843b99dbf02",
  firestoreDatabaseId: config?.firestoreDatabaseId || "ai-studio-labkomputeritclu-830bf4bb-f7b8-46a0-ac95-dd0dd4c673e1"
};

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);

// Initialize Firestore with specific database ID & auto-detected long polling
// so school/lab networks behind proxies or firewalls never stall writes or live sync.
function createFirestoreInstance(): Firestore {
  const targetDbId =
    FIREBASE_CONFIG.firestoreDatabaseId && FIREBASE_CONFIG.firestoreDatabaseId !== '(default)'
      ? FIREBASE_CONFIG.firestoreDatabaseId
      : undefined;

  try {
    return targetDbId
      ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, targetDbId)
      : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    return targetDbId ? getFirestore(app, targetDbId) : getFirestore(app);
  }
}

export const db: Firestore = createFirestoreInstance();

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const PRIMARY_PEMBINA_EMAIL = 'dwiambalaziz@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function ensureAuthPersistence(): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch {
      // Fall back to default in-memory persistence if browser blocks storage
    }
  }
}

export function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogleFirebase(): Promise<FirebaseUser> {
  await ensureAuthPersistence();
  const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  return result.user;
}

export async function signInWithGoogleRedirectFirebase(): Promise<void> {
  await ensureAuthPersistence();
  await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function consumeGoogleRedirectResult(): Promise<FirebaseUser | null> {
  try {
    const result = await getRedirectResult(auth, browserPopupRedirectResolver);
    return result?.user || null;
  } catch (err) {
    console.warn('[Auth] Redirect result check note:', err);
    return null;
  }
}

export function subscribeToFirebaseAuth(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signOutFirebase() {
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('[Auth] Sign out note:', err);
  }
}

// Connection state checker
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('[Firestore] Connected to server successfully');
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firestore] Client is offline or checking connection:', error.message);
      return false;
    }
    return true;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function fetchCollectionServerFirst(collectionName: string) {
  try {
    return await withTimeout(
      getDocsFromServer(collection(db, collectionName)),
      12000,
      `Waktu sinkronisasi ${collectionName} habis.`
    );
  } catch (serverErr) {
    console.warn(`[Firestore] Server fetch ${collectionName} fallback to cache:`, serverErr);
    return await getDocs(collection(db, collectionName));
  }
}

async function hasSeedMeta(metaDocId: string): Promise<boolean> {
  const metaRef = doc(db, 'settings', metaDocId);
  try {
    const snap = await withTimeout(getDocFromServer(metaRef), 8000, 'Meta fetch timeout');
    return snap.exists();
  } catch {
    try {
      const snap = await getDoc(metaRef);
      return snap.exists();
    } catch {
      return false;
    }
  }
}

async function markSeedMeta(metaDocId: string, extra?: Record<string, unknown>): Promise<void> {
  try {
    await setDoc(
      doc(db, 'settings', metaDocId),
      sanitizeForFirestore({
        seeded: true,
        ...extra,
      }),
      { merge: true }
    );
  } catch (err) {
    console.warn(`[Firestore] Note marking ${metaDocId}:`, err);
  }
}

// ==========================================
// 1. STUDENTS (DATA ANGGOTA & KARTU SISWA)
// ==========================================
export async function fetchStudentsFromServer(): Promise<Student[]> {
  try {
    const snapshot = await withTimeout(
      getDocsFromServer(collection(db, 'students')),
      12000,
      'Waktu sinkronisasi data anggota habis.'
    );
    return snapshot.docs.map((d) => ({ ...(d.data() as Student), id: d.id }));
  } catch (serverErr) {
    console.warn('[Firestore] Direct students fetch failed, trying /api/students fallback:', serverErr);
    try {
      const res = await fetch('/api/students');
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.data)) {
          return json.data as Student[];
        }
      }
    } catch (apiErr) {
      console.warn('[API] /api/students fallback failed:', apiErr);
    }
    const cacheSnap = await getDocs(collection(db, 'students'));
    return cacheSnap.docs.map((d) => ({ ...(d.data() as Student), id: d.id }));
  }
}

export async function getOrSeedStudents(): Promise<Student[] | null> {
  try {
    const snapshot = await fetchCollectionServerFirst('students');

    if (!snapshot.empty) {
      markSeedMeta('students_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snapshot.docs.map((d) => ({ ...(d.data() as Student), id: d.id }));
    }

    if (await hasSeedMeta('students_meta')) {
      // Double-check via backend API before accepting an empty list so a transient client view never wipes local state
      try {
        const res = await fetch('/api/students');
        if (res.ok) {
          const json = await res.json();
          if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
            return json.data as Student[];
          }
        }
      } catch {
        // ignore and return empty array
      }
      return [];
    }

    console.log('[Firestore] Seeding initial students to Firestore server...');
    const seededList: Student[] = [];
    for (const s of INITIAL_STUDENTS) {
      await setDoc(doc(db, 'students', s.id), s);
      seededList.push(s);
    }
    await markSeedMeta('students_meta', { seededAt: new Date().toISOString() });
    return seededList;
  } catch (err) {
    console.warn('[Firestore] Error fetching students, trying /api/students:', err);
    try {
      const res = await fetch('/api/students');
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.data)) {
          return json.data as Student[];
        }
      }
    } catch {
      // ignore fallback error
    }
    return null;
  }
}

/**
 * Sanitizes any data payload for Cloud Firestore by removing `undefined` properties
 * and ensuring values conform to Firestore supported types.
 */
export function normalizeDocId(rawId: string | undefined, prefix: string): string {
  const cleaned = (rawId || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  return cleaned || `${prefix}-${Date.now()}`;
}

export function sanitizeForFirestore<T extends Record<string, any>>(obj: T): Record<string, any> {
  if (obj === null || obj === undefined) return {};
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) {
      continue;
    }
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      cleaned[key] = sanitizeForFirestore(value);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export async function saveStudentToFirestore(student: Student): Promise<void> {
  try {
    const cleanId = normalizeDocId(student.id, 'std');
    const cleanAvatar = student.avatarUrl ? student.avatarUrl.trim() : undefined;
    if (cleanAvatar && cleanAvatar.length > 900_000) {
      throw new Error('Ukuran foto profil terlalu besar untuk Cloud Firestore. Gunakan foto berukuran lebih kecil.');
    }
    const cleanStatus: Student['status'] =
      student.status === 'Alumni' || student.status === 'Pengurus' ? student.status : 'Aktif';

    const payload = sanitizeForFirestore({
      id: cleanId,
      nisn: (student.nisn || '').trim().slice(0, 60),
      name: ((student.name || '').trim().slice(0, 160)) || 'Anggota IT Club',
      class: (student.class || '').trim().slice(0, 80),
      division: (student.division || '').trim().slice(0, 80),
      rfidUid: (student.rfidUid || '').trim().slice(0, 80),
      qrCodeData: (student.qrCodeData || '').trim().slice(0, 300),
      avatarUrl: cleanAvatar,
      email: student.email ? student.email.trim().slice(0, 160) : undefined,
      phone: student.phone ? student.phone.trim().slice(0, 40) : undefined,
      parentName: student.parentName ? student.parentName.trim().slice(0, 160) : undefined,
      parentPhone: student.parentPhone ? student.parentPhone.trim().slice(0, 40) : undefined,
      joinedDate: student.joinedDate ? student.joinedDate.trim().slice(0, 40) : undefined,
      status: cleanStatus,
      position: student.position ? student.position.trim().slice(0, 120) : undefined,
    });
    await markSeedMeta('students_meta');
    await setDoc(doc(db, 'students', cleanId), payload, { merge: true });
    console.log('[Firestore] Student saved successfully to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save student to server:', err);
    throw err;
  }
}

export async function deleteStudentFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('students_meta');
    await withTimeout(
      deleteDoc(doc(db, 'students', id)),
      15000,
      'Gagal menghapus data anggota di Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Student deleted from server:', id);
  } catch (err) {
    console.error('[Firestore] Failed to delete student:', err);
    throw err;
  }
}

export function subscribeToStudents(callback: (students: Student[]) => void): () => void {
  try {
    const col = collection(db, 'students');
    const unsubscribe = onSnapshot(
      col,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as Student), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Students subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Students subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 2. ATTENDANCE (REKAMAN PRESENSI LAB)
// ==========================================
export async function getOrSeedAttendance(): Promise<AttendanceRecord[] | null> {
  try {
    const attCol = collection(db, 'attendance');
    const q = query(attCol, orderBy('timestamp', 'desc'), limit(1000));
    let snapshot;
    try {
      snapshot = await withTimeout(getDocsFromServer(q), 12000, 'Attendance fetch timeout');
    } catch {
      snapshot = await getDocs(q);
    }

    if (!snapshot.empty) {
      return snapshot.docs.map((d) => ({ ...(d.data() as AttendanceRecord), id: d.id }));
    }

    if (await hasSeedMeta('attendance_meta')) {
      console.log('[Firestore] Attendance is empty (already seeded/reset), skipping dummy seed.');
      return [];
    }

    console.log('[Firestore] Seeding initial attendance to Firestore server...');
    const seeded: AttendanceRecord[] = [];
    for (const a of INITIAL_ATTENDANCE) {
      await setDoc(doc(db, 'attendance', a.id), a);
      seeded.push(a);
    }
    await markSeedMeta('attendance_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching attendance:', err);
    return null;
  }
}

export async function addAttendanceRecord(record: AttendanceRecord): Promise<void> {
  try {
    const cleanId = normalizeDocId(record.id, 'att');
    const cleanMethod: AttendanceRecord['method'] =
      record.method === 'QR Code' || record.method === 'Manual' ? record.method : 'RFID';
    const cleanStatus: AttendanceRecord['status'] =
      record.status === 'Terlambat' || record.status === 'Izin' ? record.status : 'Hadir';
    const cleanTapType =
      record.tapType === 'Masuk' || record.tapType === 'Pulang' ? record.tapType : undefined;

    const payload = sanitizeForFirestore({
      id: cleanId,
      timestamp: (record.timestamp || new Date().toISOString()).trim().slice(0, 64),
      studentId: normalizeDocId(record.studentId, 'std'),
      studentName: ((record.studentName || '').trim().slice(0, 160)) || 'Anggota IT Club',
      class: record.class ? record.class.trim().slice(0, 80) : undefined,
      nisn: record.nisn ? record.nisn.trim().slice(0, 60) : undefined,
      division: record.division ? record.division.trim().slice(0, 80) : undefined,
      method: cleanMethod,
      status: cleanStatus,
      tapType: cleanTapType,
      sessionTitle: record.sessionTitle ? record.sessionTitle.trim().slice(0, 200) : undefined,
      notes: record.notes ? record.notes.trim().slice(0, 500) : undefined,
      parentPhone: record.parentPhone ? record.parentPhone.trim().slice(0, 40) : undefined,
      waSent: record.waSent !== undefined ? Boolean(record.waSent) : undefined,
      isPembina: record.isPembina !== undefined ? Boolean(record.isPembina) : undefined,
    });
    const recordDoc = doc(db, 'attendance', cleanId);
    await setDoc(recordDoc, payload);
    console.log('[Firestore] Successfully saved record to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save attendance record:', err);
    throw err;
  }
}

export async function resetAttendanceInFirestore(): Promise<number> {
  try {
    const snapshot = await fetchCollectionServerFirst('attendance');

    const docs = snapshot.docs;
    const chunkSize = 400;
    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + chunkSize);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    // Record reset flag so INITIAL_ATTENDANCE is never re-seeded automatically
    await setDoc(
      doc(db, 'settings', 'attendance_meta'),
      {
        seeded: true,
        lastResetAt: new Date().toISOString(),
        deletedCount: docs.length,
      },
      { merge: true }
    );

    console.log(`[Firestore] Reset attendance completed. Deleted ${docs.length} records (students preserved).`);
    return docs.length;
  } catch (err) {
    console.error('[Firestore] Failed to reset attendance records:', err);
    throw err;
  }
}

export function subscribeToAttendanceRecords(
  callback: (records: AttendanceRecord[]) => void
): () => void {
  try {
    const attCol = collection(db, 'attendance');
    const q = query(attCol, orderBy('timestamp', 'desc'), limit(1000));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          const records: AttendanceRecord[] = snapshot.docs.map((d) => ({
            ...(d.data() as AttendanceRecord),
            id: d.id,
          }));
          callback(records);
        }
      },
      (error) => console.warn('[Firestore] Attendance onSnapshot error:', error)
    );

    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Attendance subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 3. SCHEDULES (JADWAL LAB & IT CLUB)
// ==========================================
export async function getOrSeedSchedules(): Promise<ScheduleItem[] | null> {
  try {
    const snapshot = await fetchCollectionServerFirst('schedules');

    if (!snapshot.empty) {
      markSeedMeta('schedules_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snapshot.docs.map((d) => ({ ...(d.data() as ScheduleItem), id: d.id }));
    }

    if (await hasSeedMeta('schedules_meta')) {
      console.log('[Firestore] Schedules empty (already seeded/reset), skipping demo seed.');
      return [];
    }

    console.log('[Firestore] Seeding initial schedules to Firestore server...');
    const seeded: ScheduleItem[] = [];
    for (const s of INITIAL_SCHEDULE) {
      await setDoc(doc(db, 'schedules', s.id), s);
      seeded.push(s);
    }
    await markSeedMeta('schedules_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching schedules:', err);
    return null;
  }
}

export async function saveScheduleToFirestore(schedule: ScheduleItem): Promise<void> {
  try {
    const cleanId = normalizeDocId(schedule.id, 'sch');
    const payload = sanitizeForFirestore({
      id: cleanId,
      day: ((schedule.day || '').trim().slice(0, 20)) || 'Senin',
      startTime: (schedule.startTime || '').trim().slice(0, 20),
      endTime: (schedule.endTime || '').trim().slice(0, 20),
      title: ((schedule.title || '').trim().slice(0, 180)) || 'Sesi Lab Komputer',
      category: schedule.category ? schedule.category.trim().slice(0, 60) : undefined,
      instructor: schedule.instructor ? schedule.instructor.trim().slice(0, 160) : undefined,
      room: schedule.room ? schedule.room.trim().slice(0, 80) : undefined,
      capacity:
        schedule.capacity !== undefined
          ? Math.max(0, Math.min(500, Math.round(Number(schedule.capacity) || 0)))
          : undefined,
      description: schedule.description ? schedule.description.trim().slice(0, 1000) : undefined,
    });
    await markSeedMeta('schedules_meta');
    await withTimeout(
      setDoc(doc(db, 'schedules', cleanId), payload, { merge: true }),
      15000,
      'Gagal menyimpan jadwal ke Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Schedule saved to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save schedule:', err);
    throw err;
  }
}

export async function deleteScheduleFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('schedules_meta');
    await withTimeout(
      deleteDoc(doc(db, 'schedules', id)),
      15000,
      'Gagal menghapus jadwal dari Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Schedule deleted from server:', id);
  } catch (err) {
    console.error('[Firestore] Failed to delete schedule:', err);
    throw err;
  }
}

export async function resetSchedulesInFirestore(): Promise<number> {
  try {
    const snapshot = await fetchCollectionServerFirst('schedules');
    const docs = snapshot.docs;
    const chunkSize = 400;
    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + chunkSize);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await withTimeout(
        batch.commit(),
        15000,
        'Gagal menghapus daftar jadwal dari Cloud Firestore (timeout).'
      );
    }

    await markSeedMeta('schedules_meta', {
      lastResetAt: new Date().toISOString(),
      deletedCount: docs.length,
    });

    console.log(`[Firestore] Reset schedules completed. Deleted ${docs.length} records.`);
    return docs.length;
  } catch (err) {
    console.error('[Firestore] Failed to reset schedules:', err);
    throw err;
  }
}

export function subscribeToSchedules(callback: (schedules: ScheduleItem[]) => void): () => void {
  try {
    const col = collection(db, 'schedules');
    const unsubscribe = onSnapshot(
      col,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as ScheduleItem), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Schedules subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Schedules subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 4. PORTFOLIOS (PORTOFOLIO KARYA SISWA)
// ==========================================
export async function getOrSeedPortfolios(): Promise<PortfolioItem[] | null> {
  try {
    const snapshot = await fetchCollectionServerFirst('portfolios');

    if (!snapshot.empty) {
      markSeedMeta('portfolios_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snapshot.docs.map((d) => ({ ...(d.data() as PortfolioItem), id: d.id }));
    }

    if (await hasSeedMeta('portfolios_meta')) {
      return [];
    }

    console.log('[Firestore] Seeding initial portfolios to Firestore server...');
    const seeded: PortfolioItem[] = [];
    for (const p of INITIAL_PORTFOLIO) {
      await setDoc(doc(db, 'portfolios', p.id), p);
      seeded.push(p);
    }
    await markSeedMeta('portfolios_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching portfolios:', err);
    return null;
  }
}

export async function savePortfolioToFirestore(portfolio: PortfolioItem): Promise<void> {
  try {
    const cleanId = normalizeDocId(portfolio.id, 'port');
    const cleanImage = portfolio.imageUrl ? portfolio.imageUrl.trim() : undefined;
    if (cleanImage && cleanImage.length > 900_000) {
      throw new Error('Ukuran gambar pratinjau portofolio terlalu besar untuk Cloud Firestore.');
    }
    const cleanAuthors = Array.isArray(portfolio.studentAuthors)
      ? portfolio.studentAuthors.map((a) => String(a).trim()).filter(Boolean).slice(0, 15)
      : [];
    const cleanTags = Array.isArray(portfolio.techTags)
      ? portfolio.techTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 20)
      : undefined;

    const payload = sanitizeForFirestore({
      id: cleanId,
      title: ((portfolio.title || '').trim().slice(0, 180)) || 'Karya Siswa IT Club',
      category: portfolio.category ? portfolio.category.trim().slice(0, 80) : undefined,
      description: (portfolio.description || '').trim().slice(0, 2000),
      studentAuthors: cleanAuthors,
      gradeClass: portfolio.gradeClass ? portfolio.gradeClass.trim().slice(0, 80) : undefined,
      imageUrl: cleanImage,
      demoUrl: portfolio.demoUrl ? portfolio.demoUrl.trim().slice(0, 500) : undefined,
      githubUrl: portfolio.githubUrl ? portfolio.githubUrl.trim().slice(0, 500) : undefined,
      featured: portfolio.featured !== undefined ? Boolean(portfolio.featured) : undefined,
      date: portfolio.date ? portfolio.date.trim().slice(0, 60) : undefined,
      techTags: cleanTags,
    });
    await markSeedMeta('portfolios_meta');
    await setDoc(doc(db, 'portfolios', cleanId), payload, { merge: true });
    console.log('[Firestore] Portfolio saved to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save portfolio:', err);
    throw err;
  }
}

export async function deletePortfolioFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('portfolios_meta');
    await withTimeout(
      deleteDoc(doc(db, 'portfolios', id)),
      15000,
      'Gagal menghapus portofolio di Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Portfolio deleted from server:', id);
  } catch (err) {
    console.error('[Firestore] Failed to delete portfolio:', err);
    throw err;
  }
}

export function subscribeToPortfolios(callback: (portfolios: PortfolioItem[]) => void): () => void {
  try {
    const col = collection(db, 'portfolios');
    const unsubscribe = onSnapshot(
      col,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as PortfolioItem), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Portfolios subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Portfolios subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 5. ACTIVITIES (AGENDA KEGIATAN & WORKSHOP)
// ==========================================
export async function getOrSeedActivities(): Promise<ActivityEvent[] | null> {
  try {
    const snapshot = await fetchCollectionServerFirst('activities');

    if (!snapshot.empty) {
      markSeedMeta('activities_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snapshot.docs.map((d) => ({ ...(d.data() as ActivityEvent), id: d.id }));
    }

    if (await hasSeedMeta('activities_meta')) {
      return [];
    }

    console.log('[Firestore] Seeding initial activities to Firestore server...');
    const seeded: ActivityEvent[] = [];
    for (const a of INITIAL_ACTIVITIES) {
      await setDoc(doc(db, 'activities', a.id), a);
      seeded.push(a);
    }
    await markSeedMeta('activities_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching activities:', err);
    return null;
  }
}

export async function saveActivityToFirestore(activity: ActivityEvent): Promise<void> {
  try {
    const cleanId = normalizeDocId(activity.id, 'act');
    const cleanStatus: ActivityEvent['status'] =
      activity.status === 'Sedang Berlangsung' || activity.status === 'Selesai'
        ? activity.status
        : 'Mendatang';

    const payload = sanitizeForFirestore({
      id: cleanId,
      title: ((activity.title || '').trim().slice(0, 180)) || 'Agenda Kegiatan IT Club',
      date: activity.date ? activity.date.trim().slice(0, 60) : undefined,
      time: activity.time ? activity.time.trim().slice(0, 60) : undefined,
      location: activity.location ? activity.location.trim().slice(0, 160) : undefined,
      description: (activity.description || '').trim().slice(0, 2000),
      speaker: activity.speaker ? activity.speaker.trim().slice(0, 160) : undefined,
      category: activity.category ? activity.category.trim().slice(0, 80) : undefined,
      status: cleanStatus,
      registeredCount:
        activity.registeredCount !== undefined
          ? Math.max(0, Math.min(10000, Math.round(Number(activity.registeredCount) || 0)))
          : undefined,
      maxParticipants:
        activity.maxParticipants !== undefined
          ? Math.max(1, Math.min(10000, Math.round(Number(activity.maxParticipants) || 1)))
          : undefined,
    });
    await markSeedMeta('activities_meta');
    await setDoc(doc(db, 'activities', cleanId), payload, { merge: true });
    console.log('[Firestore] Activity saved to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save activity:', err);
    throw err;
  }
}

export async function deleteActivityFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('activities_meta');
    await withTimeout(
      deleteDoc(doc(db, 'activities', id)),
      15000,
      'Gagal menghapus agenda kegiatan di Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Activity deleted from server:', id);
  } catch (err) {
    console.error('[Firestore] Failed to delete activity:', err);
    throw err;
  }
}

export function subscribeToActivities(callback: (activities: ActivityEvent[]) => void): () => void {
  try {
    const col = collection(db, 'activities');
    const unsubscribe = onSnapshot(
      col,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as ActivityEvent), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Activities subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Activities subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 6. WHATSAPP GATEWAY & TOKEN SETTINGS
// ==========================================
export async function getWhatsAppConfigFromFirestore(): Promise<WhatsAppGatewayConfig | null> {
  try {
    const docRef = doc(db, 'settings', 'whatsapp');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        mode: data.mode || 'gateway',
        provider: data.provider || 'fonnte',
        apiKey: data.apiKey || '',
        customEndpoint: data.customEndpoint || '',
        enabled: data.enabled !== undefined ? Boolean(data.enabled) : true,
      };
    }
  } catch (err) {
    console.warn('[Firestore] Error fetching whatsapp config from server:', err);
  }
  return null;
}

export async function saveWhatsAppConfigToFirestore(config: WhatsAppGatewayConfig): Promise<void> {
  try {
    const docRef = doc(db, 'settings', 'whatsapp');
    const cleanMode: WhatsAppGatewayConfig['mode'] = config.mode === 'direct' ? 'direct' : 'gateway';
    const cleanProvider: WhatsAppGatewayConfig['provider'] =
      config.provider === 'custom' || config.provider === 'demo' ? config.provider : 'fonnte';
    const payload = sanitizeForFirestore({
      id: 'whatsapp',
      mode: cleanMode,
      provider: cleanProvider,
      apiKey: (config.apiKey || '').trim().slice(0, 300),
      customEndpoint: (config.customEndpoint || '').trim().slice(0, 500),
      enabled: Boolean(config.enabled),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(docRef, payload, { merge: true });
    console.log('[Firestore] WhatsApp gateway configuration synced to cloud server');
  } catch (err) {
    console.error('[Firestore] Failed to save whatsapp config to server:', err);
    throw err;
  }
}

export function subscribeToWhatsAppConfig(
  callback: (config: WhatsAppGatewayConfig) => void
): () => void {
  try {
    const docRef = doc(db, 'settings', 'whatsapp');
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const parsed: WhatsAppGatewayConfig = {
            mode: data.mode || 'gateway',
            provider: data.provider || 'fonnte',
            apiKey: data.apiKey || '',
            customEndpoint: data.customEndpoint || '',
            enabled: data.enabled !== undefined ? Boolean(data.enabled) : true,
          };
          callback(parsed);
        }
      },
      (error) => console.warn('[Firestore] WhatsApp config subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] WhatsApp config subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 7. STUDENT ASSESSMENTS (PENILAIAN & RAPOR IT CLUB)
// ==========================================
export async function getOrSeedAssessments(): Promise<StudentAssessment[] | null> {
  try {
    const snapshot = await fetchCollectionServerFirst('assessments');

    if (!snapshot.empty) {
      markSeedMeta('assessments_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snapshot.docs.map((d) => ({ ...(d.data() as StudentAssessment), id: d.id }));
    }

    if (await hasSeedMeta('assessments_meta')) {
      console.log('[Firestore] Assessments empty (already seeded/reset), skipping demo seed.');
      return [];
    }

    console.log('[Firestore] Seeding initial assessments to Firestore server...');
    const seeded: StudentAssessment[] = [];
    for (const a of INITIAL_ASSESSMENTS) {
      await setDoc(doc(db, 'assessments', a.id), sanitizeForFirestore(a));
      seeded.push(a);
    }
    await markSeedMeta('assessments_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching assessments:', err);
    return null;
  }
}

export async function saveAssessmentToFirestore(assessment: StudentAssessment): Promise<void> {
  try {
    const cleanId = normalizeDocId(assessment.id, 'asmt');
    const cleanGrade: StudentAssessment['grade'] =
      assessment.grade === 'B' || assessment.grade === 'C' || assessment.grade === 'D'
        ? assessment.grade
        : 'A';
    const clampScore = (val: unknown) => Math.max(0, Math.min(100, Math.round(Number(val) || 0)));

    const payload = sanitizeForFirestore({
      id: cleanId,
      studentId: normalizeDocId(assessment.studentId, 'std'),
      studentName: ((assessment.studentName || '').trim().slice(0, 160)) || 'Anggota IT Club',
      nisn: (assessment.nisn || '').trim().slice(0, 60),
      class: assessment.class ? assessment.class.trim().slice(0, 80) : undefined,
      division: assessment.division ? assessment.division.trim().slice(0, 80) : undefined,
      period: assessment.period ? assessment.period.trim().slice(0, 80) : undefined,
      assessmentDate: assessment.assessmentDate ? assessment.assessmentDate.trim().slice(0, 40) : undefined,
      attendanceScore:
        assessment.attendanceScore !== undefined ? clampScore(assessment.attendanceScore) : undefined,
      materialScore:
        assessment.materialScore !== undefined ? clampScore(assessment.materialScore) : undefined,
      practiceScore:
        assessment.practiceScore !== undefined ? clampScore(assessment.practiceScore) : undefined,
      creativityScore:
        assessment.creativityScore !== undefined ? clampScore(assessment.creativityScore) : undefined,
      finalScore: clampScore(assessment.finalScore),
      grade: cleanGrade,
      predicate: assessment.predicate ? assessment.predicate.trim().slice(0, 80) : undefined,
      projectTitle: assessment.projectTitle ? assessment.projectTitle.trim().slice(0, 240) : undefined,
      coachNotes: assessment.coachNotes ? assessment.coachNotes.trim().slice(0, 1500) : undefined,
      recommendation: assessment.recommendation
        ? assessment.recommendation.trim().slice(0, 1000)
        : undefined,
      instructorName: assessment.instructorName
        ? assessment.instructorName.trim().slice(0, 160)
        : undefined,
      published: Boolean(assessment.published),
      waSent: assessment.waSent !== undefined ? Boolean(assessment.waSent) : undefined,
      waSentAt: assessment.waSentAt ? assessment.waSentAt.trim().slice(0, 64) : undefined,
      updatedAt: (assessment.updatedAt || new Date().toISOString()).trim().slice(0, 64),
    });
    await markSeedMeta('assessments_meta');
    await withTimeout(
      setDoc(doc(db, 'assessments', cleanId), payload, { merge: true }),
      15000,
      'Gagal menyimpan penilaian ke Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Assessment saved to server:', cleanId);
  } catch (err) {
    console.error('[Firestore] Failed to save assessment to server:', err);
    throw err;
  }
}

export async function deleteAssessmentFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('assessments_meta');
    await withTimeout(
      deleteDoc(doc(db, 'assessments', id)),
      15000,
      'Gagal menghapus penilaian dari Cloud Firestore (timeout).'
    );
    console.log('[Firestore] Assessment deleted from server:', id);
  } catch (err) {
    console.error('[Firestore] Failed to delete assessment:', err);
    throw err;
  }
}

export async function resetAssessmentsInFirestore(): Promise<number> {
  try {
    const snapshot = await fetchCollectionServerFirst('assessments');
    const docs = snapshot.docs;
    const chunkSize = 400;
    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + chunkSize);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await withTimeout(
        batch.commit(),
        15000,
        'Gagal menghapus data penilaian dari Cloud Firestore (timeout).'
      );
    }

    await markSeedMeta('assessments_meta', {
      lastResetAt: new Date().toISOString(),
      deletedCount: docs.length,
    });

    console.log(`[Firestore] Reset assessments completed. Deleted ${docs.length} records.`);
    return docs.length;
  } catch (err) {
    console.error('[Firestore] Failed to reset assessments:', err);
    throw err;
  }
}

export function subscribeToAssessments(
  callback: (assessments: StudentAssessment[]) => void
): () => void {
  try {
    const col = collection(db, 'assessments');
    const unsubscribe = onSnapshot(
      col,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as StudentAssessment), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Assessments subscription error:', error)
    );
    return unsubscribe;
  } catch (err) {
    console.warn('[Firestore] Assessments subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 8. KARTU KHUSUS PEMBINA (TERPISAH DARI DATA ANGGOTA)
// ==========================================
export async function getPembinaCardFromFirestore(): Promise<PembinaCardProfile | null> {
  try {
    const docRef = doc(db, 'settings', 'pembina_card');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as PembinaCardProfile;
    }
  } catch (err) {
    console.warn('[Firestore] Error fetching pembina card profile:', err);
  }
  return null;
}

export async function savePembinaCardToFirestore(profile: PembinaCardProfile): Promise<void> {
  try {
    const docRef = doc(db, 'settings', 'pembina_card');
    const cleanAvatar = profile.avatarUrl ? profile.avatarUrl.trim() : undefined;
    if (cleanAvatar && cleanAvatar.length > 900_000) {
      throw new Error('Ukuran foto profil pembina terlalu besar untuk Cloud Firestore.');
    }
    const payload = sanitizeForFirestore({
      id: 'pembina_card',
      name: ((profile.name || '').trim().slice(0, 160)) || 'Pembina IT Club',
      nip: (profile.nip || '').trim().slice(0, 60),
      roleTitle: profile.roleTitle ? profile.roleTitle.trim().slice(0, 120) : undefined,
      unit: profile.unit ? profile.unit.trim().slice(0, 120) : undefined,
      rfidUid: profile.rfidUid ? profile.rfidUid.trim().slice(0, 80) : undefined,
      qrCodeData: profile.qrCodeData ? profile.qrCodeData.trim().slice(0, 300) : undefined,
      avatarUrl: cleanAvatar,
      email: profile.email ? profile.email.trim().slice(0, 160) : undefined,
      phone: profile.phone ? profile.phone.trim().slice(0, 40) : undefined,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(docRef, payload, { merge: true });
    console.log('[Firestore] Pembina card profile saved to server (without modifying students).');
  } catch (err) {
    console.error('[Firestore] Failed to save pembina card profile:', err);
    throw err;
  }
}

export function subscribeToPembinaCard(
  callback: (profile: PembinaCardProfile | null) => void
): () => void {
  try {
    const docRef = doc(db, 'settings', 'pembina_card');
    return onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          callback(snap.data() as PembinaCardProfile);
        }
      },
      (error) => console.warn('[Firestore] Pembina card subscription error:', error)
    );
  } catch (err) {
    console.warn('[Firestore] Pembina card subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 9. ACTIVITY REGISTRATIONS & COACH CONTACT
// ==========================================
export interface CoachContactConfig {
  coachName: string;
  coachWhatsapp: string;
  coachEmail: string;
  updatedAt?: string;
}

export async function getCoachContactFromFirestore(): Promise<CoachContactConfig | null> {
  try {
    const docRef = doc(db, 'settings', 'coach_contact');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        coachName: data.coachName || 'Dwi Ambal Aziz, S.Kom',
        coachWhatsapp: data.coachWhatsapp || '085731731051',
        coachEmail: data.coachEmail || 'dwiambalaziz@gmail.com',
        updatedAt: data.updatedAt,
      };
    }
    const cardSnap = await getDoc(doc(db, 'settings', 'pembina_card'));
    if (cardSnap.exists()) {
      const cardData = cardSnap.data();
      return {
        coachName: cardData.name || 'Dwi Ambal Aziz, S.Kom',
        coachWhatsapp: cardData.phone || '085731731051',
        coachEmail: cardData.email || 'dwiambalaziz@gmail.com',
        updatedAt: cardData.updatedAt,
      };
    }
  } catch (err) {
    console.warn('[Firestore] Error fetching coach contact config:', err);
  }
  return null;
}

export async function saveCoachContactToFirestore(configPayload: CoachContactConfig): Promise<void> {
  try {
    const docRef = doc(db, 'settings', 'coach_contact');
    const payload = sanitizeForFirestore({
      id: 'coach_contact',
      coachName: ((configPayload.coachName || '').trim().slice(0, 160)) || 'Pembina IT Club',
      coachWhatsapp: (configPayload.coachWhatsapp || '').trim().slice(0, 40),
      coachEmail: (configPayload.coachEmail || '').trim().slice(0, 160),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(docRef, payload, { merge: true });
  } catch (err) {
    console.error('[Firestore] Failed to save coach contact config:', err);
    throw err;
  }
}

export async function getActivityRegistrationsFromFirestore(): Promise<ActivityRegistration[]> {
  try {
    const q = query(collection(db, 'activity_registrations'), orderBy('createdAt', 'desc'), limit(200));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ ...(d.data() as ActivityRegistration), id: d.id }));
  } catch (err) {
    console.warn('[Firestore] Error fetching activity registrations:', err);
    return [];
  }
}

export async function saveActivityRegistrationToFirestore(reg: ActivityRegistration): Promise<void> {
  try {
    const cleanId = normalizeDocId(reg.id, 'actreg');
    const payload = sanitizeForFirestore({
      id: cleanId,
      activityId: normalizeDocId(reg.activityId, 'act'),
      activityTitle: ((reg.activityTitle || '').trim().slice(0, 200)) || 'Kegiatan IT Club',
      participantName: ((reg.participantName || '').trim().slice(0, 120)) || 'Peserta',
      participantClass: ((reg.participantClass || '').trim().slice(0, 80)) || '-',
      participantWhatsapp: reg.participantWhatsapp.trim().slice(0, 30),
      reason: ((reg.reason || '').trim().slice(0, 1000)) || '-',
      preferredChannel: reg.preferredChannel === 'email' ? 'email' : 'whatsapp',
      createdAt: (reg.createdAt || new Date().toISOString()).trim().slice(0, 64),
    });
    await setDoc(doc(db, 'activity_registrations', cleanId), payload);
  } catch (err) {
    console.error('[Firestore] Failed to save activity registration:', err);
    throw err;
  }
}

export async function deleteActivityRegistrationFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activity_registrations', id));
  } catch (err) {
    console.error('[Firestore] Failed to delete activity registration:', err);
    throw err;
  }
}

export function subscribeToActivityRegistrations(
  callback: (list: ActivityRegistration[]) => void
): () => void {
  try {
    const q = query(collection(db, 'activity_registrations'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty || !snapshot.metadata.fromCache) {
          callback(snapshot.docs.map((d) => ({ ...(d.data() as ActivityRegistration), id: d.id })));
        }
      },
      (error) => console.warn('[Firestore] Activity registrations subscription error:', error)
    );
  } catch (err) {
    console.warn('[Firestore] Activity registrations subscription failed:', err);
    return () => {};
  }
}

// ==========================================
// 10. LEARNING MODULES & TASK SUBMISSIONS
// ==========================================
export async function getOrSeedLearningModules(): Promise<LearningModule[] | null> {
  try {
    const snap = await fetchCollectionServerFirst('learning_modules');
    if (!snap.empty) {
      markSeedMeta('learning_modules_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snap.docs.map((d) => ({ ...(d.data() as LearningModule), id: d.id }));
    }
    if (await hasSeedMeta('learning_modules_meta')) {
      return [];
    }
    const seeded: LearningModule[] = [];
    for (const m of INITIAL_MODULES) {
      const payload = sanitizeForFirestore({
        ...m,
        pdfUrl: 'https://sfl.gl/eXMZXIfr',
        updatedAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'learning_modules', m.id), payload);
      seeded.push(payload as LearningModule);
    }
    await markSeedMeta('learning_modules_meta', { seededAt: new Date().toISOString() });
    return seeded;
  } catch (err) {
    console.warn('[Firestore] Error fetching learning modules:', err);
    return null;
  }
}

export async function saveLearningModuleToFirestore(mod: LearningModule): Promise<void> {
  const cleanId = normalizeDocId(mod.id, 'mod');
  const cleanLevel: LearningModule['level'] =
    mod.level === 'Menengah' || mod.level === 'Lanjutan' ? mod.level : 'Dasar';
  try {
    const payload = sanitizeForFirestore({
      id: cleanId,
      title: ((mod.title || '').trim().slice(0, 180)) || 'Modul IT Club',
      track: (mod.track || '').trim().slice(0, 80),
      level: cleanLevel,
      duration: mod.duration ? mod.duration.trim().slice(0, 60) : undefined,
      lessons: Math.max(1, Math.min(200, Math.round(Number(mod.lessons) || 1))),
      description: (mod.description || '').trim().slice(0, 2000),
      syllabus: (mod.syllabus || []).map((s) => String(s).trim()).filter(Boolean).slice(0, 30),
      starterCode: mod.starterCode ? mod.starterCode.trim().slice(0, 12000) : undefined,
      starterLanguage: mod.starterLanguage ? mod.starterLanguage.trim().slice(0, 40) : undefined,
      pdfUrl: mod.pdfUrl ? mod.pdfUrl.trim().slice(0, 500) : undefined,
      videoUrl: mod.videoUrl ? mod.videoUrl.trim().slice(0, 500) : undefined,
      updatedAt: new Date().toISOString(),
    });
    await markSeedMeta('learning_modules_meta');
    await setDoc(doc(db, 'learning_modules', cleanId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `learning_modules/${cleanId}`);
  }
}

export async function deleteLearningModuleFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('learning_modules_meta');
    await deleteDoc(doc(db, 'learning_modules', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `learning_modules/${id}`);
  }
}

export function subscribeToLearningModules(callback: (list: LearningModule[]) => void): () => void {
  try {
    return onSnapshot(
      collection(db, 'learning_modules'),
      (snap) => {
        if (!snap.empty || !snap.metadata.fromCache) {
          callback(snap.docs.map((d) => ({ ...(d.data() as LearningModule), id: d.id })));
        }
      },
      (err) => console.warn('[Firestore] Learning modules subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

export async function saveTaskSubmissionToFirestore(sub: TaskSubmission): Promise<void> {
  const cleanId = normalizeDocId(sub.id, 'sub');
  const cleanStatus: TaskSubmission['status'] =
    sub.status === 'Dinilai' || sub.status === 'Perlu Revisi' ? sub.status : 'Menunggu';
  try {
    const payload = sanitizeForFirestore({
      id: cleanId,
      moduleId: normalizeDocId(sub.moduleId, 'mod'),
      moduleTitle: sub.moduleTitle ? sub.moduleTitle.trim().slice(0, 200) : undefined,
      studentName: ((sub.studentName || '').trim().slice(0, 120)) || 'Siswa',
      nisn: ((sub.nisn || '').trim().slice(0, 40)) || '-',
      studentClass: sub.studentClass ? sub.studentClass.trim().slice(0, 60) : undefined,
      division: sub.division ? sub.division.trim().slice(0, 80) : undefined,
      projectUrl: sub.projectUrl.trim().slice(0, 500),
      notes: sub.notes ? sub.notes.trim().slice(0, 1000) : undefined,
      status: cleanStatus,
      feedback: sub.feedback ? sub.feedback.trim().slice(0, 1000) : undefined,
      score:
        sub.score !== undefined
          ? Math.max(0, Math.min(100, Math.round(Number(sub.score) || 0)))
          : undefined,
      submittedAt: (sub.submittedAt || new Date().toISOString()).trim().slice(0, 64),
    });
    await setDoc(doc(db, 'task_submissions', cleanId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `task_submissions/${cleanId}`);
  }
}

export async function deleteTaskSubmissionFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'task_submissions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `task_submissions/${id}`);
  }
}

export function subscribeToTaskSubmissions(callback: (list: TaskSubmission[]) => void): () => void {
  try {
    const q = query(collection(db, 'task_submissions'), orderBy('submittedAt', 'desc'), limit(200));
    return onSnapshot(
      q,
      (snap) => {
        if (!snap.empty || !snap.metadata.fromCache) {
          callback(snap.docs.map((d) => ({ ...(d.data() as TaskSubmission), id: d.id })));
        }
      },
      (err) => console.warn('[Firestore] Task submissions subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

// ==========================================
// 11. LAB ANNOUNCEMENTS (PAPAN PENGUMUMAN)
// ==========================================
export const INITIAL_ANNOUNCEMENTS: LabAnnouncement[] = [
  {
    id: 'ann-welcome-2026',
    title: 'Presensi RFID & Kartu Pembina Aktif · Wajib Bawa Kartu Anggota',
    content:
      'Seluruh anggota IT Club wajib melakukan Tap Masuk (11:15 WIB) dan Tap Pulang (13:40 WIB) menggunakan kartu RFID/QR masing-masing di terminal Lab Komputer.',
    priority: 'Info',
    active: true,
    authorName: 'Pembina IT Club',
    createdAt: '2026-02-01T08:00:00.000Z',
  },
];

export async function getOrSeedAnnouncements(): Promise<LabAnnouncement[] | null> {
  try {
    const snap = await fetchCollectionServerFirst('announcements');
    if (!snap.empty) {
      markSeedMeta('announcements_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return snap.docs
        .map((d) => ({ ...(d.data() as LabAnnouncement), id: d.id }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }
    if (await hasSeedMeta('announcements_meta')) return [];

    for (const ann of INITIAL_ANNOUNCEMENTS) {
      await setDoc(doc(db, 'announcements', ann.id), sanitizeForFirestore(ann));
    }
    await markSeedMeta('announcements_meta', { seededAt: new Date().toISOString() });
    return INITIAL_ANNOUNCEMENTS;
  } catch (err) {
    console.warn('[Firestore] Error fetching announcements:', err);
    return null;
  }
}

export async function saveAnnouncementToFirestore(ann: LabAnnouncement): Promise<void> {
  const cleanId = normalizeDocId(ann.id, 'ann');
  const cleanPriority: LabAnnouncement['priority'] =
    ann.priority === 'Penting' || ann.priority === 'Lomba' || ann.priority === 'Libur'
      ? ann.priority
      : 'Info';
  try {
    const payload = sanitizeForFirestore({
      id: cleanId,
      title: ((ann.title || '').trim().slice(0, 160)) || 'Pengumuman IT Club',
      content: ((ann.content || '').trim().slice(0, 800)) || '-',
      priority: cleanPriority,
      active: Boolean(ann.active),
      authorName: ann.authorName ? ann.authorName.trim().slice(0, 120) : undefined,
      createdAt: (ann.createdAt || new Date().toISOString()).trim().slice(0, 64),
    });
    await markSeedMeta('announcements_meta');
    await setDoc(doc(db, 'announcements', cleanId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `announcements/${cleanId}`);
  }
}

export async function deleteAnnouncementFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('announcements_meta');
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

export function subscribeToAnnouncements(callback: (list: LabAnnouncement[]) => void): () => void {
  try {
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(20));
    return onSnapshot(
      q,
      (snap) => {
        if (!snap.empty || !snap.metadata.fromCache) {
          callback(snap.docs.map((d) => ({ ...(d.data() as LabAnnouncement), id: d.id })));
        }
      },
      (err) => console.warn('[Firestore] Announcements subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

// ==========================================
// 13. MULTI-ROLE STAFF ACCESS (PEMBINA & PENGURUS)
// ==========================================
export function emailToDocKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export async function getStaffRoleByEmail(
  email: string,
  extraPembinaEmail?: string
): Promise<StaffRoleEntry | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;
  const altPembinaEmail = (extraPembinaEmail || '').trim().toLowerCase();
  if (cleanEmail === PRIMARY_PEMBINA_EMAIL || (altPembinaEmail && cleanEmail === altPembinaEmail)) {
    return {
      email: cleanEmail,
      name: 'Dwi Ambal Aziz, S.Kom., Gr.',
      role: 'guru_admin',
      addedBy: 'system',
      createdAt: new Date().toISOString(),
    };
  }
  try {
    const key = emailToDocKey(cleanEmail);
    const snap = await getDoc(doc(db, 'staff_roles', key));
    if (snap.exists()) {
      return snap.data() as StaffRoleEntry;
    }
  } catch (err) {
    console.warn('[Firestore] Error checking staff role:', err);
  }
  return null;
}

export async function saveStaffRoleToFirestore(entry: StaffRoleEntry): Promise<void> {
  const cleanEmail = entry.email.trim().toLowerCase().slice(0, 160);
  const key = emailToDocKey(cleanEmail);
  const cleanRole: StaffRoleEntry['role'] = entry.role === 'guru_admin' ? 'guru_admin' : 'pengurus';
  try {
    await setDoc(
      doc(db, 'staff_roles', key),
      sanitizeForFirestore({
        email: cleanEmail,
        name: ((entry.name || '').trim().slice(0, 120)) || 'Pengurus IT Club',
        role: cleanRole,
        addedBy: entry.addedBy ? entry.addedBy.trim().slice(0, 160) : undefined,
        createdAt: (entry.createdAt || new Date().toISOString()).trim().slice(0, 64),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staff_roles/${key}`);
  }
}

export async function deleteStaffRoleFromFirestore(email: string): Promise<void> {
  const key = emailToDocKey(email);
  try {
    await deleteDoc(doc(db, 'staff_roles', key));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staff_roles/${key}`);
  }
}

export function subscribeToStaffRoles(callback: (list: StaffRoleEntry[]) => void): () => void {
  try {
    return onSnapshot(
      collection(db, 'staff_roles'),
      (snap) => {
        callback(snap.docs.map((d) => d.data() as StaffRoleEntry));
      },
      (err) => console.warn('[Firestore] Staff roles subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

export function subscribeToCoachContact(
  callback: (config: CoachContactConfig | null) => void
): () => void {
  try {
    return onSnapshot(
      doc(db, 'settings', 'coach_contact'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          callback({
            coachName: data.coachName || 'Dwi Ambal Aziz, S.Kom',
            coachWhatsapp: data.coachWhatsapp || '085731731051',
            coachEmail: data.coachEmail || 'dwiambalaziz@gmail.com',
            updatedAt: data.updatedAt,
          });
        }
      },
      (err) => console.warn('[Firestore] Coach contact subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

// ==========================================
// 14. ACTIVITY POSTS (POSTINGAN KEGIATAN & INFO IT CLUB)
// ==========================================
export const INITIAL_ACTIVITY_POSTS: ActivityPost[] = [
  {
    id: 'post-open-lab-2026',
    title: 'Dokumentasi Latihan Rutin Coding & Robotika Lab Komputer',
    category: 'Dokumentasi Kegiatan',
    content:
      'Kegiatan latihan rutin IT Club pekan ini berjalan sangat antusias. Anggota divisi Pemrograman dan Robotika berkolaborasi merakit prototipe lengan robot mini sekaligus mempraktikkan kontrol logika melalui komputer lab.\n\nBagi seluruh anggota yang ingin mengunggah karya atau mempersiapkan proyek untuk pameran akhir semester, pastikan hadir tepat waktu pada sesi berikutnya (Tap Masuk 11:15 WIB) dengan membawa kartu anggota RFID.',
    imageUrl: 'seed:workshop',
    tags: ['Dokumentasi', 'Latihan Rutin', 'Robotika'],
    pinned: true,
    likesCount: 12,
    authorName: 'Dwi Ambal Aziz, S.Kom., Gr.',
    createdAt: '2026-02-18T09:00:00.000Z',
  },
  {
    id: 'post-rfid-esp32-info',
    title: 'Informasi Sistem Presensi Kartu RFID & Portal Informasi IT Club',
    category: 'Informasi IT Club',
    content:
      'Laboratorium Komputer & IT Club kini resmi mengaktifkan portal informasi terpadu beserta perangkat presensi RFID berbasis mikrokontroler ESP32.\n\nMelalui halaman Kegiatan ini, pembina dan pengurus akan rutin membagikan dokumentasi foto kegiatan, jadwal lomba terbaru, pengumuman internal, serta tips belajar pemrograman agar seluruh anggota dan wali murid selalu mendapatkan informasi terkini.',
    imageUrl: 'seed:robotics',
    tags: ['Informasi', 'RFID', 'ESP32', 'Lab Komputer'],
    pinned: false,
    likesCount: 9,
    authorName: 'Dwi Ambal Aziz, S.Kom., Gr.',
    createdAt: '2026-02-10T08:30:00.000Z',
  },
];

function sortActivityPosts(list: ActivityPost[]): ActivityPost[] {
  return [...list].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export async function fetchActivityPostsFromServer(): Promise<ActivityPost[]> {
  const snap = await withTimeout(
    getDocsFromServer(collection(db, 'activity_posts')),
    12000,
    'Waktu sinkronisasi Cloud Firestore habis. Periksa koneksi internet Anda.'
  );
  return sortActivityPosts(snap.docs.map((d) => ({ ...(d.data() as ActivityPost), id: d.id })));
}

export async function getOrSeedActivityPosts(): Promise<ActivityPost[] | null> {
  try {
    const snap = await fetchCollectionServerFirst('activity_posts');

    if (!snap.empty) {
      markSeedMeta('activity_posts_meta', { seededAt: new Date().toISOString() }).catch(() => {});
      return sortActivityPosts(snap.docs.map((d) => ({ ...(d.data() as ActivityPost), id: d.id })));
    }

    if (await hasSeedMeta('activity_posts_meta')) return [];

    for (const post of INITIAL_ACTIVITY_POSTS) {
      await setDoc(doc(db, 'activity_posts', post.id), sanitizeForFirestore(post));
    }
    await markSeedMeta('activity_posts_meta', { seededAt: new Date().toISOString() });
    return sortActivityPosts(INITIAL_ACTIVITY_POSTS);
  } catch (err) {
    console.warn('[Firestore] Error fetching activity posts:', err);
    return null;
  }
}

export async function saveActivityPostToFirestore(post: ActivityPost): Promise<ActivityPost> {
  const cleanId = post.id.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  const cleanTitle = post.title.trim().slice(0, 180);
  const cleanContent = post.content.trim().slice(0, 4000);
  const cleanAuthor = (post.authorName || '').trim().slice(0, 120) || 'Pembina IT Club';
  const cleanCreatedAt = (post.createdAt || new Date().toISOString()).trim().slice(0, 64);
  const cleanUpdatedAt = new Date().toISOString();
  const cleanImage = post.imageUrl ? post.imageUrl.trim() : '';
  const cleanAttachUrl = post.attachmentUrl ? post.attachmentUrl.trim().slice(0, 500) : '';
  const cleanAttachLabel = cleanAttachUrl
    ? (post.attachmentLabel || '').trim().slice(0, 80) || 'Buka Tautan Terkait'
    : '';
  const cleanTags = Array.isArray(post.tags)
    ? post.tags
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 10)
    : [];

  if (cleanImage.length > 850_000) {
    throw new Error(
      'Ukuran foto terlalu besar untuk disimpan di Cloud Firestore. Gunakan foto lain atau ukuran lebih kecil.'
    );
  }

  // Strictly build only allowed schema keys so Firestore rules never reject unexpected fields,
  // and write without { merge: true } so removing an image/link/tags cleanly removes them on server.
  const payload = sanitizeForFirestore({
    id: cleanId,
    title: cleanTitle,
    category: post.category,
    content: cleanContent,
    imageUrl: cleanImage || undefined,
    attachmentUrl: cleanAttachUrl || undefined,
    attachmentLabel: cleanAttachLabel || undefined,
    tags: cleanTags.length > 0 ? cleanTags : undefined,
    pinned: Boolean(post.pinned),
    likesCount: Math.max(0, Math.min(100000, Number(post.likesCount || 0))),
    authorName: cleanAuthor,
    createdAt: cleanCreatedAt,
    updatedAt: cleanUpdatedAt,
  });

  const docRef = doc(db, 'activity_posts', cleanId);

  try {
    await markSeedMeta('activity_posts_meta');
    await withTimeout(
      setDoc(docRef, payload),
      15000,
      'Gagal terhubung ke server Cloud Firestore (timeout). Pastikan koneksi internet stabil lalu coba lagi.'
    );

    // Confirm the write actually reached Cloud Firestore server (not only local offline cache)
    const serverCheck = await withTimeout(
      getDocFromServer(docRef),
      10000,
      'Postingan belum terkonfirmasi di server Cloud Firestore. Periksa koneksi internet Anda.'
    );

    if (!serverCheck.exists()) {
      throw new Error('Dokumen tidak ditemukan di server Cloud Firestore setelah disimpan.');
    }

    return { ...(serverCheck.data() as ActivityPost), id: serverCheck.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `activity_posts/${cleanId}`);
  }
}

export async function deleteActivityPostFromFirestore(id: string): Promise<void> {
  try {
    await markSeedMeta('activity_posts_meta');
    await withTimeout(
      deleteDoc(doc(db, 'activity_posts', id)),
      15000,
      'Gagal menghapus postingan di server Cloud Firestore (timeout).'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `activity_posts/${id}`);
  }
}

export function subscribeToActivityPosts(
  callback: (list: ActivityPost[]) => void
): () => void {
  try {
    const col = collection(db, 'activity_posts');
    return onSnapshot(
      col,
      (snap) => {
        if (!snap.metadata.fromCache || !snap.empty) {
          callback(sortActivityPosts(snap.docs.map((d) => ({ ...(d.data() as ActivityPost), id: d.id }))));
        }
      },
      (err) => console.warn('[Firestore] Activity posts subscription error:', err)
    );
  } catch {
    return () => {};
  }
}

// ==========================================
// 15. UANG KAS MINGGUAN (KHUSUS GURU PEMBINA)
// ==========================================
function sortKasMeetings(list: KasMeeting[]): KasMeeting[] {
  return [...list].sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.weekNumber || 0) - (a.weekNumber || 0);
  });
}

function sortKasExpenses(list: KasExpense[]): KasExpense[] {
  return [...list].sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export async function fetchKasMeetingsFromServer(): Promise<KasMeeting[]> {
  try {
    const snap = await withTimeout(
      getDocsFromServer(collection(db, 'kas_meetings')),
      12000,
      'Waktu sinkronisasi data pertemuan kas habis.'
    );
    return sortKasMeetings(snap.docs.map((d) => ({ ...(d.data() as KasMeeting), id: d.id })));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'kas_meetings');
  }
}

export async function saveKasMeetingToFirestore(meeting: KasMeeting): Promise<KasMeeting> {
  const cleanId = meeting.id.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  const payload = sanitizeForFirestore({
    id: cleanId,
    weekNumber: Math.max(1, Math.min(500, Math.round(Number(meeting.weekNumber) || 1))),
    date: meeting.date.trim().slice(0, 20),
    title: meeting.title.trim().slice(0, 180),
    nominal: Math.max(0, Math.min(10000000, Math.round(Number(meeting.nominal) || 0))),
    notes: meeting.notes ? meeting.notes.trim().slice(0, 500) : undefined,
    createdBy: (meeting.createdBy || '').trim().slice(0, 120) || 'Guru Pembina',
    createdAt: (meeting.createdAt || new Date().toISOString()).trim().slice(0, 64),
    updatedAt: new Date().toISOString(),
  });

  const docRef = doc(db, 'kas_meetings', cleanId);
  try {
    await withTimeout(
      setDoc(docRef, payload),
      15000,
      'Gagal menyimpan pertemuan kas ke Cloud Firestore (timeout).'
    );
    return payload as KasMeeting;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `kas_meetings/${cleanId}`);
  }
}

export async function deleteKasMeetingWithPaymentsFromFirestore(
  meetingId: string,
  relatedPaymentIds: string[]
): Promise<void> {
  try {
    const chunkSize = 400;
    for (let i = 0; i < relatedPaymentIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = relatedPaymentIds.slice(i, i + chunkSize);
      for (const pid of chunk) {
        batch.delete(doc(db, 'kas_payments', pid));
      }
      await withTimeout(
        batch.commit(),
        15000,
        'Gagal menghapus rincian pembayaran pertemuan kas (timeout).'
      );
    }
    await withTimeout(
      deleteDoc(doc(db, 'kas_meetings', meetingId)),
      15000,
      'Gagal menghapus pertemuan kas di Cloud Firestore (timeout).'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `kas_meetings/${meetingId}`);
  }
}

export function subscribeToKasMeetings(
  callback: (list: KasMeeting[]) => void,
  onError?: (err: unknown) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, 'kas_meetings'),
      (snap) => {
        if (!snap.metadata.fromCache || !snap.empty) {
          callback(sortKasMeetings(snap.docs.map((d) => ({ ...(d.data() as KasMeeting), id: d.id }))));
        }
      },
      (err) => {
        console.warn('[Firestore] Kas meetings subscription error:', err);
        onError?.(err);
      }
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export async function fetchKasPaymentsFromServer(): Promise<KasPayment[]> {
  try {
    const snap = await withTimeout(
      getDocsFromServer(collection(db, 'kas_payments')),
      12000,
      'Waktu sinkronisasi pembayaran kas habis.'
    );
    return snap.docs.map((d) => ({ ...(d.data() as KasPayment), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'kas_payments');
  }
}

export async function saveKasPaymentToFirestore(payment: KasPayment): Promise<KasPayment> {
  const cleanMeetingId = payment.meetingId.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 60);
  const cleanStudentId = payment.studentId.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 60);
  const cleanId = (payment.id || `${cleanMeetingId}__${cleanStudentId}`)
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128);

  const payload = sanitizeForFirestore({
    id: cleanId,
    meetingId: cleanMeetingId,
    studentId: cleanStudentId,
    studentName: payment.studentName.trim().slice(0, 160),
    studentClass: (payment.studentClass || '').trim().slice(0, 80),
    division: (payment.division || '').trim().slice(0, 80),
    status: payment.status,
    amount: Math.max(0, Math.min(10000000, Math.round(Number(payment.amount) || 0))),
    paidAt: payment.status === 'Lunas' ? (payment.paidAt || new Date().toISOString()).slice(0, 64) : undefined,
    notes: payment.notes ? payment.notes.trim().slice(0, 300) : undefined,
    recordedBy: (payment.recordedBy || '').trim().slice(0, 120) || 'Guru Pembina',
    updatedAt: new Date().toISOString(),
  });

  try {
    await withTimeout(
      setDoc(doc(db, 'kas_payments', cleanId), payload),
      15000,
      'Gagal menyimpan status kas siswa ke Cloud Firestore (timeout).'
    );
    return payload as KasPayment;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `kas_payments/${cleanId}`);
  }
}

export async function batchSaveKasPaymentsToFirestore(payments: KasPayment[]): Promise<KasPayment[]> {
  if (payments.length === 0) return [];
  const saved: KasPayment[] = [];
  const now = new Date().toISOString();
  const chunkSize = 400;

  try {
    for (let i = 0; i < payments.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = payments.slice(i, i + chunkSize);
      for (const payment of chunk) {
        const cleanMeetingId = payment.meetingId.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 60);
        const cleanStudentId = payment.studentId.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 60);
        const cleanId = (payment.id || `${cleanMeetingId}__${cleanStudentId}`)
          .trim()
          .replace(/[^a-zA-Z0-9_\-]/g, '-')
          .slice(0, 128);

        const payload = sanitizeForFirestore({
          id: cleanId,
          meetingId: cleanMeetingId,
          studentId: cleanStudentId,
          studentName: payment.studentName.trim().slice(0, 160),
          studentClass: (payment.studentClass || '').trim().slice(0, 80),
          division: (payment.division || '').trim().slice(0, 80),
          status: payment.status,
          amount: Math.max(0, Math.min(10000000, Math.round(Number(payment.amount) || 0))),
          paidAt: payment.status === 'Lunas' ? (payment.paidAt || now).slice(0, 64) : undefined,
          notes: payment.notes ? payment.notes.trim().slice(0, 300) : undefined,
          recordedBy: (payment.recordedBy || '').trim().slice(0, 120) || 'Guru Pembina',
          updatedAt: now,
        });
        batch.set(doc(db, 'kas_payments', cleanId), payload);
        saved.push(payload as KasPayment);
      }
      await withTimeout(
        batch.commit(),
        15000,
        'Gagal menyimpan pembayaran massal ke Cloud Firestore (timeout).'
      );
    }
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'kas_payments/batch');
  }
}

export function subscribeToKasPayments(
  callback: (list: KasPayment[]) => void,
  onError?: (err: unknown) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, 'kas_payments'),
      (snap) => {
        if (!snap.metadata.fromCache || !snap.empty) {
          callback(snap.docs.map((d) => ({ ...(d.data() as KasPayment), id: d.id })));
        }
      },
      (err) => {
        console.warn('[Firestore] Kas payments subscription error:', err);
        onError?.(err);
      }
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export async function fetchKasExpensesFromServer(): Promise<KasExpense[]> {
  try {
    const snap = await withTimeout(
      getDocsFromServer(collection(db, 'kas_expenses')),
      12000,
      'Waktu sinkronisasi pengeluaran kas habis.'
    );
    return sortKasExpenses(snap.docs.map((d) => ({ ...(d.data() as KasExpense), id: d.id })));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'kas_expenses');
  }
}

export async function saveKasExpenseToFirestore(expense: KasExpense): Promise<KasExpense> {
  const cleanId = expense.id.trim().replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  const payload = sanitizeForFirestore({
    id: cleanId,
    date: expense.date.trim().slice(0, 20),
    title: expense.title.trim().slice(0, 180),
    category: expense.category,
    amount: Math.max(1, Math.min(100000000, Math.round(Number(expense.amount) || 1))),
    notes: expense.notes ? expense.notes.trim().slice(0, 500) : undefined,
    recordedBy: (expense.recordedBy || '').trim().slice(0, 120) || 'Guru Pembina',
    createdAt: (expense.createdAt || new Date().toISOString()).trim().slice(0, 64),
    updatedAt: new Date().toISOString(),
  });

  try {
    await withTimeout(
      setDoc(doc(db, 'kas_expenses', cleanId), payload),
      15000,
      'Gagal menyimpan pengeluaran kas ke Cloud Firestore (timeout).'
    );
    return payload as KasExpense;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `kas_expenses/${cleanId}`);
  }
}

export async function deleteKasExpenseFromFirestore(id: string): Promise<void> {
  try {
    await withTimeout(
      deleteDoc(doc(db, 'kas_expenses', id)),
      15000,
      'Gagal menghapus catatan pengeluaran kas di Cloud Firestore (timeout).'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `kas_expenses/${id}`);
  }
}

export function subscribeToKasExpenses(
  callback: (list: KasExpense[]) => void,
  onError?: (err: unknown) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, 'kas_expenses'),
      (snap) => {
        if (!snap.metadata.fromCache || !snap.empty) {
          callback(sortKasExpenses(snap.docs.map((d) => ({ ...(d.data() as KasExpense), id: d.id }))));
        }
      },
      (err) => {
        console.warn('[Firestore] Kas expenses subscription error:', err);
        onError?.(err);
      }
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}





