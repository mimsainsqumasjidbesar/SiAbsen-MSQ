import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
  type UserCredential,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AcademicCalendarEvent,
  AccountInvite,
  AppDataset,
  AppView,
  AttendanceRecord,
  BehaviorNote,
  DataMode,
  EarlyWarningLog,
  GasConfig,
  LeaveRequest,
  MonthLock,
  RegistrationRequest,
  SchoolProfile,
  Student,
  StudentParentKey,
  Teacher,
  TeacherGasConfig,
  UserAccount,
  UserRole,
} from '../types';
import {
  auth,
  db,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import { BOOTSTRAP_ADMIN_EMAIL, createSeedDataset, DEMO_USERS } from '../lib/seedData';
import {
  buildAttendanceWaMessage,
  computeStudentParentKeyId,
  emailToInviteId,
  expandDateRange,
  generateQrToken,
  getHolidayForDate,
  isSunday,
  normalizeIdentityText,
  normalizePhoneWa,
  slugId,
} from '../lib/utils';
import { sendWaBatchViaGas, syncAttendanceToGas } from '../lib/gasClient';

const DEMO_STORAGE_KEY = 'siabsen_msq_demo_dataset_v1';
const DEMO_INVITES_KEY = 'siabsen_msq_demo_invites_v1';
const DEMO_ACCOUNTS_KEY = 'siabsen_msq_demo_accounts_v1';
const DEMO_REGISTRATIONS_KEY = 'siabsen_msq_demo_registrations_v1';
const MODE_STORAGE_KEY = 'siabsen_msq_mode_v1';
const GAS_STORAGE_KEY = 'siabsen_msq_gas_v1';
const TEACHER_GAS_STORAGE_KEY = 'siabsen_msq_teacher_gas_v1';
const SCHOOL_PROFILE_CACHE_KEY = 'siabsen_msq_school_profile_v1';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  currentUser: UserAccount | null;
  authLoading: boolean;
  authError: string;
  clearAuthError: () => void;
  dataLoading: boolean;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  dataset: AppDataset;
  toasts: ToastItem[];
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;

  // Auth actions
  loginDemo: (user: UserAccount) => void;
  loginFirebaseEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginFirebaseGoogle: () => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Data queries helpers
  visibleStudents: Student[];
  availableClasses: string[];
  isMonthLocked: (monthKey: string) => boolean;
  getMonthLock: (monthKey: string) => MonthLock | undefined;

  // Mutations
  saveSchoolProfile: (profile: SchoolProfile) => Promise<void>;
  saveGasConfig: (config: GasConfig) => void;
  teacherGasConfigs: Record<string, TeacherGasConfig>;
  getTeacherGasConfig: (uid: string) => TeacherGasConfig;
  getEffectiveGasConfig: (uid?: string) => GasConfig;
  getEnrichedTeachersForGas: () => Array<Teacher & { email?: string }>;
  saveTeacherGasConfig: (
    uid: string,
    config: Partial<TeacherGasConfig> & { webAppUrl: string; sharedToken: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  saveAttendanceBatch: (records: AttendanceRecord[]) => Promise<{ ok: boolean; error?: string }>;
  saveSingleAttendance: (record: AttendanceRecord) => Promise<{ ok: boolean; error?: string }>;
  saveStudent: (student: Student) => Promise<void>;
  importStudentsBatch: (students: Student[]) => Promise<void>;
  deleteStudent: (studentId: string) => Promise<void>;
  saveTeacher: (teacher: Teacher) => Promise<void>;
  importTeachersBatch: (teachers: Teacher[]) => Promise<void>;
  deleteTeacher: (teacherId: string) => Promise<void>;
  saveCalendarEvent: (event: AcademicCalendarEvent) => Promise<void>;
  deleteCalendarEvent: (eventId: string) => Promise<void>;
  submitLeaveRequest: (
    payload: Omit<LeaveRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  reviewLeaveRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    reviewNote: string
  ) => Promise<void>;
  saveBehaviorNote: (
    payload: Omit<BehaviorNote, 'id' | 'createdAt' | 'authorUid' | 'authorName'>
  ) => Promise<void>;
  deleteBehaviorNote: (noteId: string) => Promise<void>;
  saveEarlyWarningLog: (log: Omit<EarlyWarningLog, 'updatedAt'>) => Promise<void>;
  toggleMonthLock: (monthKey: string, locked: boolean, reason: string) => Promise<void>;
  userAccounts: UserAccount[];
  accountInvites: AccountInvite[];
  registrationRequests: RegistrationRequest[];
  authNotice: string;
  clearAuthNotice: () => void;
  submitRegistrationWithGoogle: (payload: {
    displayName: string;
    requestedRole: 'teacher' | 'parent';
    phone: string;
    requestedClassId?: string;
    teacherNote?: string;
    studentName?: string;
    studentNis?: string;
    studentNisn?: string;
    studentBirthDate?: string;
    matchedStudentId?: string;
  }) => Promise<{ ok: boolean; error?: string; message?: string }>;
  verifyParentByStudentIdentity: (params: {
    fullName: string;
    nis: string;
    nisn: string;
    birthDate: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    match?: StudentParentKey;
    demoStudent?: Student;
  }>;
  loginDemoParentForStudent: (student: Student) => void;
  approveRegistrationRequest: (
    uid: string,
    overrides: {
      assignedClassId?: string;
      linkedStudentIds?: string[];
      reviewNote?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  rejectRegistrationRequest: (
    uid: string,
    reviewNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
  syncStudentParentKeys: () => Promise<{ ok: boolean; count: number; error?: string }>;
  syncAccountsToMaster: () => Promise<{
    ok: boolean;
    teachersSynced: number;
    studentsUpdated: number;
    error?: string;
  }>;
  saveAccountInvite: (
    payload: Omit<AccountInvite, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteAccountInvite: (inviteId: string) => Promise<void>;
  saveUserAccount: (
    payload: Omit<UserAccount, 'createdAt' | 'updatedAt'>
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteUserAccount: (uid: string) => Promise<void>;
  resetDemoData: () => void;
  seedDemoToFirestore: () => Promise<{ ok: boolean; error?: string }>;
  refreshFirestoreData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

async function resolveGoogleEmail(
  fbUser: User,
  cred?: UserCredential
): Promise<{ email: string; emailVerified: boolean }> {
  let tokenEmail = '';
  let tokenVerified = false;
  try {
    const tokenResult = await fbUser.getIdTokenResult(true);
    if (typeof tokenResult.claims.email === 'string') {
      tokenEmail = tokenResult.claims.email;
    }
    if (tokenResult.claims.email_verified === true) {
      tokenVerified = true;
    }
  } catch {
    // fallback to user object & provider profile
  }

  let profileEmail = '';
  let profileVerified = false;
  if (cred) {
    try {
      const info = getAdditionalUserInfo(cred);
      const profile = info?.profile as Record<string, unknown> | null | undefined;
      if (profile && typeof profile.email === 'string') {
        profileEmail = profile.email;
      }
      if (profile && (profile.verified_email === true || profile.email_verified === true)) {
        profileVerified = true;
      }
    } catch {
      // ignore
    }
  }

  let providerEmail =
    fbUser.providerData.find((p) => p.providerId === 'google.com' && p.email)?.email ||
    fbUser.providerData.find((p) => Boolean(p.email))?.email ||
    '';
  let directEmail = fbUser.email || '';

  if (!tokenEmail && !directEmail && !providerEmail && !profileEmail) {
    try {
      await fbUser.reload();
      const reloaded = auth.currentUser || fbUser;
      directEmail = reloaded.email || '';
      providerEmail =
        reloaded.providerData.find((p) => p.providerId === 'google.com' && p.email)?.email ||
        reloaded.providerData.find((p) => Boolean(p.email))?.email ||
        '';
    } catch {
      // ignore
    }
  }

  const email = (tokenEmail || directEmail || providerEmail || profileEmail)
    .trim()
    .toLowerCase()
    .slice(0, 160);
  const emailVerified = Boolean(fbUser.emailVerified || tokenVerified || profileVerified);
  return { email, emailVerified };
}

function toFirestoreStudentPayload(st: Student): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: st.id,
    nis: st.nis.slice(0, 40),
    fullName: st.fullName.slice(0, 140),
    gender: st.gender,
    classId: st.classId.slice(0, 40),
    parentName: (st.parentName || 'Wali Murid').slice(0, 120),
    parentPhone: (st.parentPhone || '').slice(0, 30),
    qrToken: st.qrToken.slice(0, 80),
    status: st.status,
    updatedAt: serverTimestamp(),
  };
  if (st.nisn && st.nisn.trim()) payload.nisn = st.nisn.trim().slice(0, 40);
  if (st.birthDate && st.birthDate.trim()) payload.birthDate = st.birthDate.trim().slice(0, 12);
  return payload;
}

function buildSyncedTeacherFromAccount(
  input: {
    idSeed: string;
    displayName: string;
    phone?: string;
    role: UserRole;
    assignedClassId?: string;
    positionHint?: string;
    active: boolean;
  },
  existingTeachers: Teacher[],
  nowIso: string
): Teacher | null {
  if (input.role !== 'teacher') return null;
  const fullName = input.displayName.trim().slice(0, 140);
  if (!fullName) return null;

  const normName = normalizeIdentityText(fullName);
  const safeSeed = input.idSeed.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110) || 'user';
  const deterministicId = `tch-acc-${safeSeed}`;

  const existing =
    existingTeachers.find((t) => normalizeIdentityText(t.fullName) === normName) ||
    existingTeachers.find((t) => t.id === deterministicId);

  const rawIncomingPhone = (input.phone || '').trim();
  const normalizedIncomingPhone = rawIncomingPhone
    ? normalizePhoneWa(rawIncomingPhone).slice(0, 30)
    : '';
  const nextPhone = (normalizedIncomingPhone || existing?.phone || '').slice(0, 30);

  const incomingClass = (input.assignedClassId || '').trim().slice(0, 40);
  const nextClassId = incomingClass || existing?.assignedClassId?.trim().slice(0, 40) || undefined;

  const nextPosition = (
    existing?.position?.trim() ||
    input.positionHint?.trim() ||
    'Wali Kelas'
  ).slice(0, 80);

  if (
    existing &&
    existing.fullName === fullName &&
    existing.phone === nextPhone &&
    (existing.assignedClassId || '') === (nextClassId || '') &&
    existing.active === input.active
  ) {
    return null;
  }

  return {
    id: existing?.id || deterministicId,
    ...(existing?.nip ? { nip: existing.nip.slice(0, 50) } : {}),
    fullName,
    phone: nextPhone,
    position: nextPosition,
    ...(nextClassId ? { assignedClassId: nextClassId } : {}),
    active: input.active,
    updatedAt: nowIso,
  };
}

function buildSyncedStudentsFromParent(
  input: {
    displayName: string;
    phone?: string;
    role: UserRole;
    linkedStudentIds?: string[];
  },
  existingStudents: Student[],
  nowIso: string
): Student[] {
  if (input.role !== 'parent' || !input.linkedStudentIds?.length) return [];

  const incomingName = input.displayName.trim().slice(0, 120);
  const rawIncomingPhone = (input.phone || '').trim();
  const normIncomingPhone = rawIncomingPhone
    ? normalizePhoneWa(rawIncomingPhone).slice(0, 30)
    : '';
  const hasValidIncomingPhone =
    normIncomingPhone.startsWith('628') && normIncomingPhone.length >= 10;

  const linkedSet = new Set(input.linkedStudentIds);
  const changed: Student[] = [];

  for (const st of existingStudents) {
    if (!linkedSet.has(st.id)) continue;

    const existingNormPhone = st.parentPhone ? normalizePhoneWa(st.parentPhone) : '';
    const phoneMissingOrPlaceholder =
      !existingNormPhone || existingNormPhone === '628' || existingNormPhone.length < 10;

    const existingNameTrimmed = (st.parentName || '').trim();
    const nameMissingOrPlaceholder =
      !existingNameTrimmed || existingNameTrimmed.toLowerCase() === 'wali murid';

    const nextParentPhone =
      phoneMissingOrPlaceholder && hasValidIncomingPhone ? normIncomingPhone : st.parentPhone;
    const nextParentName =
      nameMissingOrPlaceholder && incomingName ? incomingName : st.parentName;

    if (nextParentPhone !== st.parentPhone || nextParentName !== st.parentName) {
      changed.push({
        ...st,
        parentName: nextParentName.slice(0, 120),
        parentPhone: nextParentPhone.slice(0, 30),
        updatedAt: nowIso,
      });
    }
  }

  return changed;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function loadDemoDataset(): AppDataset {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppDataset;
      if (parsed && parsed.schoolProfile && Array.isArray(parsed.students)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt cache
  }
  return createSeedDataset();
}

function saveCachedSchoolProfile(profile: SchoolProfile): void {
  try {
    localStorage.setItem(SCHOOL_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

function loadCachedSchoolProfile(fallback: SchoolProfile): SchoolProfile {
  try {
    const raw = localStorage.getItem(SCHOOL_PROFILE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SchoolProfile>;
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim().length >= 2) {
        return { ...fallback, ...parsed };
      }
    }
  } catch {
    // ignore corrupt cache
  }
  return fallback;
}

function loadGasConfig(fallback: GasConfig): GasConfig {
  try {
    const raw = localStorage.getItem(GAS_STORAGE_KEY);
    if (raw) {
      return { ...fallback, ...(JSON.parse(raw) as Partial<GasConfig>) };
    }
  } catch {
    // ignore
  }
  return fallback;
}

function loadTeacherGasConfigsMap(): Record<string, TeacherGasConfig> {
  try {
    const raw = localStorage.getItem(TEACHER_GAS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, TeacherGasConfig>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function saveTeacherGasConfigsMap(map: Record<string, TeacherGasConfig>): void {
  try {
    localStorage.setItem(TEACHER_GAS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<DataMode>(() => {
    try {
      const stored = localStorage.getItem(MODE_STORAGE_KEY);
      return stored === 'firebase' ? 'firebase' : 'demo';
    } catch {
      return 'demo';
    }
  });
  const [dataset, setDataset] = useState<AppDataset>(() => {
    const seed = loadDemoDataset();
    return {
      ...seed,
      schoolProfile: loadCachedSchoolProfile(seed.schoolProfile),
      gasConfig: loadGasConfig(seed.gasConfig),
    };
  });
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>(() => {
    try {
      const raw = localStorage.getItem(DEMO_ACCOUNTS_KEY);
      if (raw) return JSON.parse(raw) as UserAccount[];
    } catch {
      // ignore
    }
    return DEMO_USERS;
  });
  const [accountInvites, setAccountInvites] = useState<AccountInvite[]>(() => {
    try {
      const raw = localStorage.getItem(DEMO_INVITES_KEY);
      if (raw) return JSON.parse(raw) as AccountInvite[];
    } catch {
      // ignore
    }
    return [];
  });
  const [registrationRequests, setRegistrationRequests] = useState<RegistrationRequest[]>(() => {
    try {
      const raw = localStorage.getItem(DEMO_REGISTRATIONS_KEY);
      if (raw) return JSON.parse(raw) as RegistrationRequest[];
    } catch {
      // ignore
    }
    return [];
  });
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');
  const [authNotice, setAuthNotice] = useState<string>('');
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [teacherGasConfigs, setTeacherGasConfigs] = useState<Record<string, TeacherGasConfig>>(
    () => loadTeacherGasConfigsMap()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const registeringRef = useRef(false);

  const clearAuthError = useCallback(() => setAuthError(''), []);
  const clearAuthNotice = useCallback(() => setAuthNotice(''), []);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = slugId('t');
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Persist demo dataset safely to localStorage
  useEffect(() => {
    if (mode !== 'demo') return;
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(dataset));
      localStorage.setItem(DEMO_ACCOUNTS_KEY, JSON.stringify(userAccounts));
      localStorage.setItem(DEMO_INVITES_KEY, JSON.stringify(accountInvites));
      localStorage.setItem(DEMO_REGISTRATIONS_KEY, JSON.stringify(registrationRequests));
    } catch {
      // Storage quota full (e.g. large images) — ignore silently
    }
  }, [accountInvites, dataset, mode, registrationRequests, userAccounts]);

  const setMode = useCallback((nextMode: DataMode) => {
    setModeState(nextMode);
    setCurrentUser(null);
    setActiveView('dashboard');
    try {
      localStorage.setItem(MODE_STORAGE_KEY, nextMode);
    } catch {
      // ignore
    }
    if (nextMode === 'demo') {
      const demo = loadDemoDataset();
      setDataset({ ...demo, gasConfig: loadGasConfig(demo.gasConfig) });
    }
  }, []);

  const loadFirestoreForUser = useCallback(async (user: UserAccount) => {
    setDataLoading(true);
    try {
      // School profile
      let schoolProfile = dataset.schoolProfile;
      try {
        const spSnap = await getDoc(doc(db, 'schoolProfile', 'main'));
        if (spSnap.exists()) {
          const d = spSnap.data();
          schoolProfile = {
            ...dataset.schoolProfile,
            ...(d as SchoolProfile),
            updatedAt: tsToIso(d.updatedAt),
          };
          saveCachedSchoolProfile(schoolProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'schoolProfile/main');
      }

      // Academic calendar
      let academicCalendar: AcademicCalendarEvent[] = [];
      try {
        const calSnap = await getDocs(query(collection(db, 'academicCalendar'), limit(200)));
        academicCalendar = calSnap.docs.map((d) => ({
          ...(d.data() as AcademicCalendarEvent),
          updatedAt: tsToIso(d.data().updatedAt),
        }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'academicCalendar');
      }

      // Month locks (admin & teacher)
      let monthLocks: MonthLock[] = [];
      if (user.role === 'admin' || user.role === 'teacher') {
        try {
          const lockSnap = await getDocs(query(collection(db, 'monthLocks'), limit(60)));
          monthLocks = lockSnap.docs.map((d) => ({
            ...(d.data() as MonthLock),
            lockedAt: tsToIso(d.data().lockedAt),
          }));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'monthLocks');
        }
      }

      // Students (scoped per role)
      let students: Student[] = [];
      try {
        const q =
          user.role === 'admin'
            ? query(collection(db, 'students'), limit(400))
            : user.role === 'teacher' && user.assignedClassId
              ? query(
                  collection(db, 'students'),
                  where('classId', '==', user.assignedClassId),
                  limit(120)
                )
              : user.role === 'parent' && user.linkedStudentIds?.length
                ? query(
                    collection(db, 'students'),
                    where('id', 'in', user.linkedStudentIds.slice(0, 10)),
                    limit(10)
                  )
                : null;
        if (q) {
          const stuSnap = await getDocs(q);
          students = stuSnap.docs.map((d) => ({
            ...(d.data() as Student),
            updatedAt: tsToIso(d.data().updatedAt),
          }));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'students');
      }

      // Teachers (admin & teacher)
      let teachers: Teacher[] = [];
      if (user.role === 'admin' || user.role === 'teacher') {
        try {
          const tchSnap = await getDocs(query(collection(db, 'teachers'), limit(100)));
          teachers = tchSnap.docs.map((d) => ({
            ...(d.data() as Teacher),
            updatedAt: tsToIso(d.data().updatedAt),
          }));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'teachers');
        }
      }

      // Attendance records (scoped)
      let attendanceRecords: AttendanceRecord[] = [];
      try {
        const q =
          user.role === 'admin'
            ? query(collection(db, 'attendanceRecords'), limit(1500))
            : user.role === 'teacher' && user.assignedClassId
              ? query(
                  collection(db, 'attendanceRecords'),
                  where('classId', '==', user.assignedClassId),
                  limit(800)
                )
              : user.role === 'parent' && user.linkedStudentIds?.length
                ? query(
                    collection(db, 'attendanceRecords'),
                    where('studentId', 'in', user.linkedStudentIds.slice(0, 10)),
                    limit(300)
                  )
                : null;
        if (q) {
          const attSnap = await getDocs(q);
          attendanceRecords = attSnap.docs.map((d) => ({
            ...(d.data() as AttendanceRecord),
            updatedAt: tsToIso(d.data().updatedAt),
          }));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'attendanceRecords');
      }

      // Leave requests
      let leaveRequests: LeaveRequest[] = [];
      try {
        const q =
          user.role === 'admin'
            ? query(collection(db, 'leaveRequests'), limit(200))
            : user.role === 'teacher' && user.assignedClassId
              ? query(
                  collection(db, 'leaveRequests'),
                  where('classId', '==', user.assignedClassId),
                  limit(120)
                )
              : query(
                  collection(db, 'leaveRequests'),
                  where('parentUid', '==', user.uid),
                  limit(60)
                );
        const lvSnap = await getDocs(q);
        leaveRequests = lvSnap.docs.map((d) => ({
          ...(d.data() as LeaveRequest),
          createdAt: tsToIso(d.data().createdAt),
          updatedAt: tsToIso(d.data().updatedAt),
        }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'leaveRequests');
      }

      // Behavior notes
      let behaviorNotes: BehaviorNote[] = [];
      try {
        const q =
          user.role === 'admin'
            ? query(collection(db, 'behaviorNotes'), limit(300))
            : user.role === 'teacher' && user.assignedClassId
              ? query(
                  collection(db, 'behaviorNotes'),
                  where('classId', '==', user.assignedClassId),
                  limit(150)
                )
              : user.role === 'parent' && user.linkedStudentIds?.length
                ? query(
                    collection(db, 'behaviorNotes'),
                    where('studentId', 'in', user.linkedStudentIds.slice(0, 10)),
                    limit(100)
                  )
                : null;
        if (q) {
          const noteSnap = await getDocs(q);
          behaviorNotes = noteSnap.docs.map((d) => ({
            ...(d.data() as BehaviorNote),
            createdAt: tsToIso(d.data().createdAt),
          }));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'behaviorNotes');
      }

      // Early warning logs (admin & teacher)
      let earlyWarningLogs: EarlyWarningLog[] = [];
      if (user.role === 'admin' || user.role === 'teacher') {
        try {
          const q =
            user.role === 'admin'
              ? query(collection(db, 'earlyWarningLogs'), limit(200))
              : query(
                  collection(db, 'earlyWarningLogs'),
                  where('classId', '==', user.assignedClassId || ''),
                  limit(100)
                );
          const ewSnap = await getDocs(q);
          earlyWarningLogs = ewSnap.docs.map((d) => ({
            ...(d.data() as EarlyWarningLog),
            updatedAt: tsToIso(d.data().updatedAt),
          }));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'earlyWarningLogs');
        }
      }

      // Admin-only: users and pre-registered account invites
      if (user.role === 'admin') {
        try {
          const usersSnap = await getDocs(query(collection(db, 'users'), limit(300)));
          const loadedUsers: UserAccount[] = usersSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as UserAccount),
              uid: raw.uid || d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          });
          setUserAccounts(loadedUsers);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }
        try {
          const invSnap = await getDocs(query(collection(db, 'accountInvites'), limit(300)));
          const loadedInvites: AccountInvite[] = invSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as AccountInvite),
              id: raw.id || d.id,
              claimedAt: raw.claimedAt ? tsToIso(raw.claimedAt) : undefined,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          });
          setAccountInvites(loadedInvites);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'accountInvites');
        }
        try {
          const regSnap = await getDocs(
            query(collection(db, 'registrationRequests'), limit(300))
          );
          const loadedRegs: RegistrationRequest[] = regSnap.docs.map((d) => {
            const raw = d.data();
            return {
              ...(raw as RegistrationRequest),
              uid: raw.uid || d.id,
              createdAt: tsToIso(raw.createdAt),
              updatedAt: tsToIso(raw.updatedAt),
            };
          });
          setRegistrationRequests(loadedRegs);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'registrationRequests');
        }
        try {
          const tGasSnap = await getDocs(
            query(collection(db, 'teacherGasConfigs'), limit(200))
          );
          const nextMap: Record<string, TeacherGasConfig> = { ...loadTeacherGasConfigsMap() };
          tGasSnap.docs.forEach((d) => {
            const raw = d.data();
            nextMap[d.id] = {
              uid: typeof raw.uid === 'string' ? raw.uid : d.id,
              classId: typeof raw.classId === 'string' ? raw.classId : undefined,
              webAppUrl: typeof raw.webAppUrl === 'string' ? raw.webAppUrl : '',
              sharedToken: typeof raw.sharedToken === 'string' ? raw.sharedToken : '',
              autoSendWa: typeof raw.autoSendWa === 'boolean' ? raw.autoSendWa : true,
              autoSendStatuses: Array.isArray(raw.autoSendStatuses)
                ? (raw.autoSendStatuses as TeacherGasConfig['autoSendStatuses'])
                : undefined,
              autoSyncClass: typeof raw.autoSyncClass === 'boolean' ? raw.autoSyncClass : false,
              lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : undefined,
              lastSyncStatus:
                typeof raw.lastSyncStatus === 'string' ? raw.lastSyncStatus : undefined,
              updatedAt: tsToIso(raw.updatedAt),
            };
          });
          saveTeacherGasConfigsMap(nextMap);
          setTeacherGasConfigs(nextMap);
        } catch (err) {
          console.warn('Skipping teacherGasConfigs list:', err);
        }
      } else if (user.role === 'teacher') {
        try {
          const selfGasSnap = await getDoc(doc(db, 'teacherGasConfigs', user.uid));
          if (selfGasSnap.exists()) {
            const raw = selfGasSnap.data();
            const parsedCfg: TeacherGasConfig = {
              uid: typeof raw.uid === 'string' ? raw.uid : user.uid,
              classId:
                typeof raw.classId === 'string' ? raw.classId : user.assignedClassId || undefined,
              webAppUrl: typeof raw.webAppUrl === 'string' ? raw.webAppUrl : '',
              sharedToken: typeof raw.sharedToken === 'string' ? raw.sharedToken : '',
              autoSendWa: typeof raw.autoSendWa === 'boolean' ? raw.autoSendWa : true,
              autoSendStatuses: Array.isArray(raw.autoSendStatuses)
                ? (raw.autoSendStatuses as TeacherGasConfig['autoSendStatuses'])
                : undefined,
              autoSyncClass: typeof raw.autoSyncClass === 'boolean' ? raw.autoSyncClass : false,
              lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : undefined,
              lastSyncStatus:
                typeof raw.lastSyncStatus === 'string' ? raw.lastSyncStatus : undefined,
              updatedAt: tsToIso(raw.updatedAt),
            };
            setTeacherGasConfigs((prev) => {
              const next = { ...prev, [user.uid]: parsedCfg };
              saveTeacherGasConfigsMap(next);
              return next;
            });
          }
        } catch (err) {
          console.warn('Skipping self teacherGasConfig load:', err);
        }
      }

      // Shared madrasah Google Spreadsheet config (admin & teacher)
      let sharedGasConfig = loadGasConfig(dataset.gasConfig);
      if (user.role === 'admin' || user.role === 'teacher') {
        try {
          const sharedGasSnap = await getDoc(doc(db, 'schoolGasConfig', 'main'));
          if (sharedGasSnap.exists()) {
            const raw = sharedGasSnap.data();
            sharedGasConfig = {
              webAppUrl: typeof raw.webAppUrl === 'string' ? raw.webAppUrl : '',
              sharedToken: typeof raw.sharedToken === 'string' ? raw.sharedToken : '',
              autoSendWa: typeof raw.autoSendWa === 'boolean' ? raw.autoSendWa : true,
              autoSendStatuses: Array.isArray(raw.autoSendStatuses)
                ? (raw.autoSendStatuses as GasConfig['autoSendStatuses'])
                : ['H', 'T', 'S', 'I', 'A'],
              autoSyncClass: typeof raw.autoSyncClass === 'boolean' ? raw.autoSyncClass : false,
              lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : undefined,
              lastSyncStatus:
                typeof raw.lastSyncStatus === 'string' ? raw.lastSyncStatus : undefined,
            };
            try {
              localStorage.setItem(GAS_STORAGE_KEY, JSON.stringify(sharedGasConfig));
            } catch {
              // ignore
            }
          }
        } catch (err) {
          console.warn('Skipping schoolGasConfig/main load:', err);
        }
      }

      setDataset(() => ({
        schoolProfile,
        students,
        teachers,
        academicCalendar,
        attendanceRecords,
        leaveRequests,
        behaviorNotes,
        earlyWarningLogs,
        monthLocks,
        gasConfig: sharedGasConfig,
      }));
    } catch (err) {
      notify(
        err instanceof Error ? 'Gagal memuat data Firestore. Periksa izin akses.' : 'Gagal memuat data.',
        'error'
      );
    } finally {
      setDataLoading(false);
    }
  }, [dataset.schoolProfile, notify]);

  // Listen to Firebase Auth only when mode === 'firebase'
  useEffect(() => {
    if (mode !== 'firebase') {
      setAuthLoading(false);
      return;
    }
    let mounted = true;

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted || registeringRef.current) return;
      if (!fbUser) {
        setCurrentUser(null);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      setAuthError('');
      let step = 'membaca profil users/{uid}';
      try {
        // Wait for auth state & ID token propagation before hitting Firestore
        await auth.authStateReady();
        const idToken = await fbUser.getIdToken();

        const userRef = doc(db, 'users', fbUser.uid);
        let snap;
        try {
          snap = await getDocFromServer(userRef);
        } catch (firstErr) {
          const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
          if (!firstMsg.toLowerCase().includes('permission')) {
            throw firstErr;
          }
          // Retry once after forcing a fresh ID token (guards against WebChannel token propagation race)
          await new Promise((resolve) => window.setTimeout(resolve, 400));
          const refreshedToken = await fbUser.getIdToken(true);
          try {
            snap = await getDocFromServer(userRef);
          } catch (retryErr) {
            // Read-only diagnostic check to distinguish SDK auth race vs server rule/DB denial
            try {
              const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
                FIREBASE_PROJECT_ID
              )}/databases/${encodeURIComponent(
                FIRESTORE_DATABASE_ID
              )}/documents/users/${encodeURIComponent(fbUser.uid)}`;
              const restRes = await fetch(restUrl, {
                headers: { Authorization: `Bearer ${refreshedToken || idToken}` },
              });
              const restBody = await restRes.text();
              console.error('Firestore users/{uid} REST diagnostic:', {
                status: restRes.status,
                projectId: FIREBASE_PROJECT_ID,
                databaseId: FIRESTORE_DATABASE_ID,
                uid: fbUser.uid,
                email: fbUser.email,
                emailVerified: fbUser.emailVerified,
                body: restBody.slice(0, 400),
              });
              if (restRes.status === 404) {
                // Server rules allowed the read and confirmed the doc does not exist yet
                snap = null;
              } else if (restRes.status === 200) {
                throw new Error(
                  `REST HTTP 200 (db=${FIRESTORE_DATABASE_ID}): Aturan Firestore mengizinkan baca, tetapi SDK WebChannel menolak sinkronisasi token. Silakan muat ulang halaman.`
                );
              } else {
                const detail = new Error(
                  `Missing or insufficient permissions (REST HTTP ${restRes.status}, db=${FIRESTORE_DATABASE_ID}): ${restBody.slice(0, 220)}`
                );
                throw detail;
              }
            } catch (diagErr) {
              if (
                diagErr instanceof Error &&
                diagErr.message.includes('REST HTTP')
              ) {
                throw diagErr;
              }
              throw retryErr;
            }
          }
        }

        let mapped: UserAccount;
        const resolvedIdentity = await resolveGoogleEmail(fbUser);
        const emailLower = resolvedIdentity.email;
        const isEmailVerified = resolvedIdentity.emailVerified;

        if (snap && snap.exists()) {
          const d = snap.data();
          mapped = {
            ...(d as UserAccount),
            createdAt: tsToIso(d.createdAt),
            updatedAt: tsToIso(d.updatedAt),
          };
        } else if (isEmailVerified && emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
          step = 'membuat profil admin users/{uid}';
          const safeDisplayName = (fbUser.displayName || "Admin MI Muhammadiyah Sains Qur'an")
            .trim()
            .slice(0, 120);
          const safeEmail = emailLower.slice(0, 160);
          mapped = {
            uid: fbUser.uid,
            email: safeEmail,
            displayName: safeDisplayName,
            role: 'admin',
            active: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await setDoc(userRef, {
            uid: mapped.uid,
            email: safeEmail,
            displayName: safeDisplayName,
            role: 'admin',
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          // Check if Admin has pre-registered this verified Google email in accountInvites
          let claimedAccount: UserAccount | null = null;
          if (isEmailVerified && emailLower) {
            step = 'memeriksa pemetaan email accountInvites';
            const inviteId = emailToInviteId(emailLower);
            const inviteRef = doc(db, 'accountInvites', inviteId);
            const inviteSnap = await getDocFromServer(inviteRef);
            if (inviteSnap.exists()) {
              const inv = inviteSnap.data() as Record<string, unknown>;
              const isActive = inv.active === true;
              const invRole = inv.role;
              if (isActive && (invRole === 'teacher' || invRole === 'parent')) {
                step = 'mengaktifkan profil users/{uid} dari undangan';
                const safeDisplayName = String(
                  inv.displayName || fbUser.displayName || emailLower
                )
                  .trim()
                  .slice(0, 120);
                const safeEmail = emailLower.slice(0, 160);
                const userPayload: Record<string, unknown> = {
                  uid: fbUser.uid,
                  email: safeEmail,
                  displayName: safeDisplayName,
                  role: invRole,
                  active: true,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                };
                const mappedBuild: UserAccount = {
                  uid: fbUser.uid,
                  email: safeEmail,
                  displayName: safeDisplayName,
                  role: invRole,
                  active: true,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                };
                if (typeof inv.assignedClassId === 'string' && inv.assignedClassId) {
                  userPayload.assignedClassId = inv.assignedClassId;
                  mappedBuild.assignedClassId = inv.assignedClassId;
                }
                if (Array.isArray(inv.linkedStudentIds)) {
                  const ids = (inv.linkedStudentIds as unknown[])
                    .filter((x): x is string => typeof x === 'string' && x.length > 0)
                    .slice(0, 10);
                  userPayload.linkedStudentIds = ids;
                  mappedBuild.linkedStudentIds = ids;
                }
                if (typeof inv.phone === 'string' && inv.phone) {
                  userPayload.phone = inv.phone.slice(0, 30);
                  mappedBuild.phone = inv.phone.slice(0, 30);
                }
                const batch = writeBatch(db);
                batch.set(userRef, userPayload);
                batch.update(inviteRef, {
                  claimedUid: fbUser.uid,
                  claimedAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                await batch.commit();
                claimedAccount = mappedBuild;
              }
            }
          }

          if (claimedAccount) {
            mapped = claimedAccount;
          } else {
            // Check if this Google account already has a registration request
            let regStatusMsg = '';
            try {
              step = 'memeriksa status pendaftaran registrationRequests/{uid}';
              const regSnap = await getDocFromServer(doc(db, 'registrationRequests', fbUser.uid));
              if (regSnap.exists()) {
                const reg = regSnap.data() as Record<string, unknown>;
                const roleLabel = reg.requestedRole === 'teacher' ? 'Wali Kelas' : 'Wali Murid';
                if (reg.status === 'pending') {
                  regStatusMsg = `Pendaftaran Anda sebagai ${roleLabel} (${fbUser.email || ''}) masih menunggu persetujuan Admin. Silakan coba masuk kembali setelah disetujui.`;
                } else if (reg.status === 'rejected') {
                  const note = typeof reg.reviewNote === 'string' && reg.reviewNote ? ` Alasan: ${reg.reviewNote}` : '';
                  regStatusMsg = `Pendaftaran Anda sebagai ${roleLabel} sebelumnya ditolak Admin.${note} Anda dapat mengajukan ulang lewat tab Daftar Akun.`;
                }
              }
            } catch {
              // ignore lookup failure, fall back to default message
            }

            if (regStatusMsg) {
              setAuthNotice(regStatusMsg);
              notify(regStatusMsg, 'info');
            } else {
              const msg = `Akun Google (${fbUser.email || 'tanpa email'}) berhasil diverifikasi, tetapi belum terdaftar di aplikasi. Silakan ajukan pendaftaran lewat tab Daftar Akun atau hubungi Admin madrasah.`;
              setAuthError(msg);
              notify(msg, 'error');
            }
            await signOut(auth);
            setCurrentUser(null);
            setAuthLoading(false);
            return;
          }
        }

        if (!mounted) return;
        setCurrentUser(mapped);
        setAuthLoading(false);
        void testFirestoreConnection();
        await loadFirestoreForUser(mapped);
      } catch (err) {
        console.error('Firebase Auth/Profile mapping error:', step, err);
        const raw = err instanceof Error ? err.message : String(err);
        const msg = raw.toLowerCase().includes('permission')
          ? `Izin Firestore ditolak di project "${FIREBASE_PROJECT_ID}" (database "${FIRESTORE_DATABASE_ID}") saat ${step} untuk akun ${fbUser.email || ''} (UID: ${fbUser.uid}). Pastikan firestore.rules sudah dipublikasikan dan akun sudah terdaftar atau gunakan email admin terverifikasi ${BOOTSTRAP_ADMIN_EMAIL}.`
          : `Gagal menyiapkan sesi Firebase saat ${step}: ${raw}`;
        setAuthError(msg);
        notify(msg, 'error');
        setCurrentUser(null);
        setAuthLoading(false);
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Realtime listener for Admin so newly submitted registrations appear instantly
  useEffect(() => {
    if (mode !== 'firebase' || currentUser?.role !== 'admin') return;
    const q = query(collection(db, 'registrationRequests'), limit(300));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const loadedRegs: RegistrationRequest[] = snap.docs.map((d) => {
          const raw = d.data();
          return {
            ...(raw as RegistrationRequest),
            uid: raw.uid || d.id,
            createdAt: tsToIso(raw.createdAt),
            updatedAt: tsToIso(raw.updatedAt),
          };
        });
        setRegistrationRequests(loadedRegs);
      },
      (err) => {
        console.error('Realtime registrationRequests listener error:', err);
        const raw = err instanceof Error ? err.message : String(err);
        if (raw.toLowerCase().includes('permission')) {
          notify(
            'Gagal memuat antrean pendaftaran (registrationRequests). Pastikan firestore.rules terbaru sudah dipublikasikan.',
            'error'
          );
        }
      }
    );
    return () => unsubscribe();
  }, [currentUser?.role, mode, notify]);

  // Realtime listener for Admin and Teacher so added/imported students sync instantly
  useEffect(() => {
    if (mode !== 'firebase' || !currentUser) return;
    if (currentUser.role !== 'admin' && currentUser.role !== 'teacher') return;
    if (currentUser.role === 'teacher' && !currentUser.assignedClassId) return;

    const q =
      currentUser.role === 'admin'
        ? query(collection(db, 'students'), limit(600))
        : query(
            collection(db, 'students'),
            where('classId', '==', currentUser.assignedClassId),
            limit(150)
          );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const loadedStudents: Student[] = snap.docs.map((d) => ({
          ...(d.data() as Student),
          updatedAt: tsToIso(d.data().updatedAt),
        }));
        setDataset((prev) => ({ ...prev, students: loadedStudents }));
      },
      (err) => {
        console.error('Realtime students listener error:', err);
      }
    );
    return () => unsubscribe();
  }, [currentUser?.role, currentUser?.assignedClassId, mode]);

  const mapFirebaseAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : String(err);
    const host = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return `Domain "${host}" belum diizinkan di Firebase Console. Buka Firebase Console → Authentication → Settings → Authorized domains lalu tambahkan "${host}".`;
    }
    if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return 'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini atau buka aplikasi langsung di tab browser baru (bukan pratinjau sempit).';
    }
    if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
      return 'Jendela login Google ditutup sebelum proses selesai. Silakan coba klik kembali.';
    }
    if (code === 'auth/cancelled-popup-request' || msg.includes('cancelled-popup-request')) {
      return 'Permintaan login sebelumnya dibatalkan. Silakan klik tombol Masuk dengan Google sekali saja.';
    }
    if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
      return 'Metode login ini belum diaktifkan di Firebase Console → Authentication → Sign-in method.';
    }
    if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
      return 'Koneksi ke server Google gagal. Periksa internet Anda atau coba nonaktifkan pemblokir iklan/ekstensi privasi sementara.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Email atau password tidak sesuai.';
    }
    return `Gagal masuk ke Firebase (${code || 'error'}): ${msg}`;
  };

  const loginDemo = useCallback(
    (user: UserAccount) => {
      setAuthError('');
      setModeState('demo');
      setCurrentUser(user);
      setActiveView('dashboard');
      notify(`Masuk sebagai ${user.displayName} (Mode Demo)`, 'info');
    },
    [notify]
  );

  const loginFirebaseEmail = useCallback(
    async (email: string, password: string) => {
      try {
        setAuthError('');
        setModeState('firebase');
        localStorage.setItem(MODE_STORAGE_KEY, 'firebase');
        await signInWithEmailAndPassword(auth, email.trim(), password);
        return { ok: true };
      } catch (err: unknown) {
        const error = mapFirebaseAuthError(err);
        setAuthError(error);
        return { ok: false, error };
      }
    },
    []
  );

  const loginFirebaseGoogle = useCallback(async () => {
    try {
      setAuthError('');
      const provider = createGoogleProvider();
      // Do not flip mode before popup completes, so React does not unmount LoginScreen mid-auth
      await signInWithPopup(auth, provider);
      localStorage.setItem(MODE_STORAGE_KEY, 'firebase');
      setModeState('firebase');
      return { ok: true };
    } catch (err: unknown) {
      const error = mapFirebaseAuthError(err);
      setAuthError(error);
      return { ok: false, error };
    }
  }, []);

  const logout = useCallback(async () => {
    if (mode === 'firebase') {
      await signOut(auth);
    }
    setCurrentUser(null);
    setActiveView('dashboard');
  }, [mode]);

  const visibleStudents = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'admin') return dataset.students;
    if (currentUser.role === 'teacher') {
      return dataset.students.filter((s) => s.classId === currentUser.assignedClassId);
    }
    const linked = new Set(currentUser.linkedStudentIds || []);
    return dataset.students.filter((s) => linked.has(s.id));
  }, [currentUser, dataset.students]);

  const availableClasses = useMemo(() => {
    if (currentUser?.role === 'teacher' && currentUser.assignedClassId) {
      return [currentUser.assignedClassId];
    }
    const set = new Set<string>(['1A', '2A', '3A']);
    dataset.students.forEach((s) => {
      if (s.classId) set.add(s.classId);
    });
    dataset.teachers.forEach((t) => {
      if (t.assignedClassId) set.add(t.assignedClassId);
    });
    return Array.from(set).sort();
  }, [currentUser, dataset.students, dataset.teachers]);

  const getMonthLock = useCallback(
    (monthKey: string) => dataset.monthLocks.find((m) => m.monthKey === monthKey),
    [dataset.monthLocks]
  );

  const isMonthLocked = useCallback(
    (monthKey: string) => Boolean(getMonthLock(monthKey)?.locked),
    [getMonthLock]
  );

  const saveSchoolProfile = useCallback(
    async (profile: SchoolProfile) => {
      const alphaRaw = Number(profile.earlyWarningAlphaThreshold);
      const lateRaw = Number(profile.earlyWarningLateThreshold);
      const safeProfile: SchoolProfile = {
        name: String(profile.name || '').trim().slice(0, 150),
        nsm: String(profile.nsm || '').trim().slice(0, 40),
        npsn: String(profile.npsn || '').trim().slice(0, 40),
        address: String(profile.address || '').trim().slice(0, 300),
        phone: String(profile.phone || '').trim().slice(0, 30),
        email: String(profile.email || '').trim().slice(0, 120),
        academicYear: String(profile.academicYear || '').trim().slice(0, 30),
        semester: profile.semester === 'Genap' ? 'Genap' : 'Ganjil',
        principalName: String(profile.principalName || '').trim().slice(0, 120),
        principalNip: String(profile.principalNip || '').trim().slice(0, 60),
        logoUrl: String(profile.logoUrl || ''),
        lateCutoffTime: String(profile.lateCutoffTime || '07:00').trim().slice(0, 10),
        earlyWarningAlphaThreshold: Number.isFinite(alphaRaw)
          ? Math.min(31, Math.max(1, Math.round(alphaRaw)))
          : 3,
        earlyWarningLateThreshold: Number.isFinite(lateRaw)
          ? Math.min(31, Math.max(1, Math.round(lateRaw)))
          : 3,
        updatedAt: new Date().toISOString(),
      };

      if (safeProfile.name.length < 2) {
        notify('Nama madrasah minimal 2 karakter.', 'error');
        return;
      }
      if (safeProfile.academicYear.length < 4) {
        notify('Tahun ajaran wajib diisi (minimal 4 karakter).', 'error');
        return;
      }
      if (safeProfile.logoUrl.length > 250000) {
        notify('Ukuran logo terlalu besar. Gunakan gambar beresolusi lebih kecil.', 'error');
        return;
      }

      if (mode === 'firebase') {
        try {
          const firestorePayload: Record<string, unknown> = {
            name: safeProfile.name,
            nsm: safeProfile.nsm,
            npsn: safeProfile.npsn,
            address: safeProfile.address,
            phone: safeProfile.phone,
            email: safeProfile.email,
            academicYear: safeProfile.academicYear,
            semester: safeProfile.semester,
            principalName: safeProfile.principalName,
            principalNip: safeProfile.principalNip,
            lateCutoffTime: safeProfile.lateCutoffTime,
            earlyWarningAlphaThreshold: safeProfile.earlyWarningAlphaThreshold,
            earlyWarningLateThreshold: safeProfile.earlyWarningLateThreshold,
            updatedAt: serverTimestamp(),
          };
          if (safeProfile.logoUrl) {
            firestorePayload.logoUrl = safeProfile.logoUrl;
          }
          await setDoc(doc(db, 'schoolProfile', 'main'), firestorePayload);
        } catch (err) {
          console.error('Failed to save schoolProfile/main:', err);
          const raw = err instanceof Error ? err.message : String(err);
          notify(
            raw.toLowerCase().includes('permission')
              ? 'Gagal menyimpan profil madrasah ke Firestore (izin ditolak). Pastikan Anda login sebagai Admin.'
              : `Gagal menyimpan profil madrasah: ${raw}`,
            'error'
          );
          return;
        }
      }

      saveCachedSchoolProfile(safeProfile);
      setDataset((prev) => ({ ...prev, schoolProfile: safeProfile }));
      notify('Profil madrasah berhasil disimpan dan langsung diperbarui.');
    },
    [mode, notify]
  );

  const saveGasConfig = useCallback(
    (config: GasConfig) => {
      const cleanConfig: GasConfig = {
        ...config,
        webAppUrl: config.webAppUrl.trim().slice(0, 500),
        sharedToken: config.sharedToken.trim().replace(/^["']|["']$/g, '').trim().slice(0, 200),
        autoSendWa: config.autoSendWa !== false,
        autoSendStatuses:
          config.autoSendStatuses && config.autoSendStatuses.length > 0
            ? config.autoSendStatuses.slice(0, 5)
            : ['H', 'T', 'S', 'I', 'A'],
        autoSyncClass: Boolean(config.autoSyncClass),
      };
      try {
        localStorage.setItem(GAS_STORAGE_KEY, JSON.stringify(cleanConfig));
      } catch {
        // ignore
      }
      setDataset((prev) => ({ ...prev, gasConfig: cleanConfig }));

      if (mode === 'firebase' && currentUser?.role === 'admin') {
        const payload: Record<string, unknown> = {
          webAppUrl: cleanConfig.webAppUrl,
          sharedToken: cleanConfig.sharedToken,
          autoSendWa: Boolean(cleanConfig.autoSendWa),
          autoSendStatuses: cleanConfig.autoSendStatuses || ['H', 'T', 'S', 'I', 'A'],
          autoSyncClass: Boolean(cleanConfig.autoSyncClass),
          updatedAt: serverTimestamp(),
        };
        if (cleanConfig.lastSyncAt) payload.lastSyncAt = cleanConfig.lastSyncAt.slice(0, 64);
        if (cleanConfig.lastSyncStatus) {
          payload.lastSyncStatus = cleanConfig.lastSyncStatus.slice(0, 240);
        }
        void setDoc(doc(db, 'schoolGasConfig', 'main'), payload).catch((err) => {
          console.error('Failed saving shared schoolGasConfig/main:', err);
          notify('Konfigurasi tersimpan lokal, namun gagal disinkronkan ke Firestore.', 'error');
        });
      }
    },
    [currentUser?.role, mode, notify]
  );

  const getEffectiveGasConfig = useCallback(
    (uid?: string): GasConfig => {
      const targetUid = uid || currentUser?.uid;
      const own = targetUid ? teacherGasConfigs[targetUid] : undefined;
      if (own && own.webAppUrl?.trim() && own.sharedToken?.trim()) {
        return own;
      }
      return {
        ...dataset.gasConfig,
        autoSendWa: own?.autoSendWa ?? dataset.gasConfig.autoSendWa ?? true,
        autoSendStatuses:
          own?.autoSendStatuses && own.autoSendStatuses.length > 0
            ? own.autoSendStatuses
            : dataset.gasConfig.autoSendStatuses,
        autoSyncClass: own?.autoSyncClass ?? dataset.gasConfig.autoSyncClass ?? false,
        lastSyncAt: own?.lastSyncAt || dataset.gasConfig.lastSyncAt,
        lastSyncStatus: own?.lastSyncStatus || dataset.gasConfig.lastSyncStatus,
      };
    },
    [currentUser?.uid, dataset.gasConfig, teacherGasConfigs]
  );

  const getEnrichedTeachersForGas = useCallback((): Array<Teacher & { email?: string }> => {
    const teacherUsers = userAccounts.filter((u) => u.role === 'teacher');
    const teacherInvites = accountInvites.filter((i) => i.role === 'teacher');
    const result: Array<Teacher & { email?: string }> = [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();

    for (const t of dataset.teachers) {
      const normName = normalizeIdentityText(t.fullName);
      const matchedUser = teacherUsers.find(
        (u) =>
          normalizeIdentityText(u.displayName) === normName ||
          t.id === `tch-acc-${u.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`
      );
      const matchedInvite = teacherInvites.find(
        (i) =>
          normalizeIdentityText(i.displayName) === normName ||
          t.id === `tch-acc-${(i.claimedUid || i.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`
      );
      seenIds.add(t.id);
      if (normName) seenNames.add(normName);
      result.push({
        ...t,
        email: matchedUser?.email || matchedInvite?.email || '',
      });
    }

    const nowIso = new Date().toISOString();
    for (const u of teacherUsers) {
      const normName = normalizeIdentityText(u.displayName);
      const synthId = `tch-acc-${u.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`;
      if (seenIds.has(synthId) || (normName && seenNames.has(normName))) continue;
      seenIds.add(synthId);
      if (normName) seenNames.add(normName);
      result.push({
        id: synthId,
        fullName: u.displayName,
        email: u.email,
        phone: u.phone || '',
        position: 'Wali Kelas',
        assignedClassId: u.assignedClassId,
        active: u.active,
        updatedAt: u.updatedAt || nowIso,
      });
    }

    for (const inv of teacherInvites) {
      if (inv.claimedUid) continue;
      const normName = normalizeIdentityText(inv.displayName);
      const synthId = `tch-acc-${inv.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`;
      if (seenIds.has(synthId) || (normName && seenNames.has(normName))) continue;
      seenIds.add(synthId);
      if (normName) seenNames.add(normName);
      result.push({
        id: synthId,
        fullName: inv.displayName,
        email: inv.email,
        phone: inv.phone || '',
        position: 'Wali Kelas',
        assignedClassId: inv.assignedClassId,
        active: inv.active,
        updatedAt: inv.updatedAt || nowIso,
      });
    }

    return result;
  }, [accountInvites, dataset.teachers, userAccounts]);

  const getTeacherGasConfig = useCallback(
    (uid: string): TeacherGasConfig => {
      const existing = teacherGasConfigs[uid];
      if (existing) return existing;
      const teacherAcc = userAccounts.find((u) => u.uid === uid);
      return {
        uid,
        classId:
          teacherAcc?.assignedClassId ||
          (currentUser?.uid === uid ? currentUser.assignedClassId : undefined),
        webAppUrl: '',
        sharedToken: '',
        autoSendWa: true,
        autoSendStatuses: ['H', 'T', 'S', 'I', 'A'],
        autoSyncClass: false,
      };
    },
    [currentUser?.assignedClassId, currentUser?.uid, teacherGasConfigs, userAccounts]
  );

  const saveTeacherGasConfig = useCallback(
    async (
      uid: string,
      config: Partial<TeacherGasConfig> & { webAppUrl: string; sharedToken: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = teacherGasConfigs[uid];
      const nowIso = new Date().toISOString();
      const safeStatuses =
        config.autoSendStatuses && config.autoSendStatuses.length > 0
          ? config.autoSendStatuses.slice(0, 5)
          : existing?.autoSendStatuses && existing.autoSendStatuses.length > 0
            ? existing.autoSendStatuses.slice(0, 5)
            : (['H', 'T', 'S', 'I', 'A'] as TeacherGasConfig['autoSendStatuses']);

      const cleanUrl = config.webAppUrl.trim().slice(0, 500);
      const cleanToken = config.sharedToken.trim().replace(/^["']|["']$/g, '').trim().slice(0, 200);
      const cleanClassId = (config.classId ?? existing?.classId ?? '').trim().slice(0, 40);
      const lastSyncAt = (config.lastSyncAt ?? existing?.lastSyncAt ?? '').slice(0, 64);
      const lastSyncStatus = (config.lastSyncStatus ?? existing?.lastSyncStatus ?? '').slice(0, 240);

      const nextRecord: TeacherGasConfig = {
        uid,
        ...(cleanClassId ? { classId: cleanClassId } : {}),
        webAppUrl: cleanUrl,
        sharedToken: cleanToken,
        autoSendWa: config.autoSendWa ?? existing?.autoSendWa ?? true,
        autoSendStatuses: safeStatuses,
        autoSyncClass: config.autoSyncClass ?? existing?.autoSyncClass ?? false,
        ...(lastSyncAt ? { lastSyncAt } : {}),
        ...(lastSyncStatus ? { lastSyncStatus } : {}),
        updatedAt: nowIso,
      };

      if (mode === 'firebase') {
        try {
          const payload: Record<string, unknown> = {
            uid: nextRecord.uid,
            webAppUrl: nextRecord.webAppUrl,
            sharedToken: nextRecord.sharedToken,
            autoSendWa: Boolean(nextRecord.autoSendWa),
            autoSendStatuses: nextRecord.autoSendStatuses || ['H', 'T', 'S', 'I', 'A'],
            autoSyncClass: Boolean(nextRecord.autoSyncClass),
            updatedAt: serverTimestamp(),
          };
          if (cleanClassId) payload.classId = cleanClassId;
          if (lastSyncAt) payload.lastSyncAt = lastSyncAt;
          if (lastSyncStatus) payload.lastSyncStatus = lastSyncStatus;
          await setDoc(doc(db, 'teacherGasConfigs', uid), payload);
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Gagal menyimpan konfigurasi spreadsheet guru ke Firestore.';
          notify(msg, 'error');
          return { ok: false, error: msg };
        }
      }

      setTeacherGasConfigs((prev) => {
        const next = { ...prev, [uid]: nextRecord };
        saveTeacherGasConfigsMap(next);
        return next;
      });
      return { ok: true };
    },
    [mode, notify, teacherGasConfigs]
  );

  const saveAttendanceBatch = useCallback(
    async (records: AttendanceRecord[]) => {
      if (!records.length) return { ok: true };
      const monthKey = records[0].monthKey;
      if (currentUser?.role !== 'admin' && isMonthLocked(monthKey)) {
        const msg = `Bulan ${monthKey} sudah dikunci oleh Admin. Perubahan absensi ditolak.`;
        notify(msg, 'error');
        return { ok: false, error: msg };
      }

      const nowIso = new Date().toISOString();
      const stamped = records.map((r) => ({ ...r, updatedAt: nowIso }));

      if (mode === 'firebase') {
        try {
          const batch = writeBatch(db);
          stamped.forEach((r) => {
            batch.set(doc(db, 'attendanceRecords', r.id), {
              ...r,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'attendanceRecords');
        }
      }

      const prevMap = new Map(dataset.attendanceRecords.map((r) => [r.id, r]));
      const studentMap = new Map(dataset.students.map((s) => [s.id, s]));

      setDataset((prev) => {
        const map = new Map(prev.attendanceRecords.map((r) => [r.id, r]));
        stamped.forEach((r) => map.set(r.id, r));
        return { ...prev, attendanceRecords: Array.from(map.values()) };
      });
      notify(`Absensi ${stamped.length} siswa berhasil disimpan.`);

      // Auto-sync into the single shared madrasah Spreadsheet (or teacher's optional override)
      const teacherOwnCfg =
        currentUser?.role === 'teacher' ? teacherGasConfigs[currentUser.uid] : undefined;
      const effectiveGasCfg =
        currentUser?.role === 'teacher'
          ? getEffectiveGasConfig(currentUser.uid)
          : dataset.gasConfig;
      const hasEffectiveEndpoint =
        Boolean(effectiveGasCfg.webAppUrl?.trim()) && Boolean(effectiveGasCfg.sharedToken?.trim());
      const shouldAutoSync =
        hasEffectiveEndpoint &&
        (currentUser?.role === 'teacher'
          ? Boolean(teacherOwnCfg?.autoSyncClass ?? dataset.gasConfig.autoSyncClass)
          : Boolean(dataset.gasConfig.autoSyncClass));

      if (shouldAutoSync) {
        void syncAttendanceToGas(effectiveGasCfg, stamped, dataset.students, 'merge').then(
          (syncRes) => {
            if (syncRes.ok) {
              const stamp = new Date().toISOString();
              const statusMsg = `Auto-sinkron ${syncRes.synced ?? stamped.length} baris (${stamped[0].classId}).`;
              if (currentUser?.role === 'teacher') {
                void saveTeacherGasConfig(currentUser.uid, {
                  classId: currentUser.assignedClassId,
                  webAppUrl: teacherOwnCfg?.webAppUrl || '',
                  sharedToken: teacherOwnCfg?.sharedToken || '',
                  autoSyncClass: Boolean(teacherOwnCfg?.autoSyncClass ?? true),
                  autoSendWa: teacherOwnCfg?.autoSendWa ?? dataset.gasConfig.autoSendWa ?? true,
                  lastSyncAt: stamp,
                  lastSyncStatus: statusMsg,
                });
              } else if (currentUser?.role === 'admin') {
                saveGasConfig({
                  ...dataset.gasConfig,
                  lastSyncAt: stamp,
                  lastSyncStatus: statusMsg,
                });
              }
              notify(`Rekap kelas ${stamped[0].classId} otomatis tersinkron ke Spreadsheet.`, 'info');
            } else if (syncRes.error) {
              notify(`Auto-sinkron Spreadsheet: ${syncRes.error}`, 'error');
            }
          }
        );
      }

      // Auto-send WhatsApp notifications to parents when GAS is configured and enabled
      const gasCfg = effectiveGasCfg;
      const canAutoSend =
        Boolean(gasCfg.webAppUrl?.trim()) &&
        Boolean(gasCfg.sharedToken?.trim()) &&
        gasCfg.autoSendWa !== false;

      if (canAutoSend) {
        const allowedStatuses = new Set(
          gasCfg.autoSendStatuses && gasCfg.autoSendStatuses.length > 0
            ? gasCfg.autoSendStatuses
            : ['H', 'T', 'S', 'I', 'A']
        );

        const waItems = stamped
          .filter((rec) => {
            if (!allowedStatuses.has(rec.status)) return false;
            const prev = prevMap.get(rec.id);
            if (!prev) return true;
            if (prev.status !== rec.status) return true;
            if (rec.source === 'qr' && prev.checkInTime !== rec.checkInTime) return true;
            if ((prev.note || '') !== (rec.note || '')) return true;
            return false;
          })
          .map((rec) => {
            const student = studentMap.get(rec.studentId);
            if (!student) return null;
            const phone = normalizePhoneWa(student.parentPhone);
            if (!phone || !phone.startsWith('628') || phone.length < 10) return null;
            const noteParts: string[] = [];
            if (rec.checkInTime) noteParts.push(`Jam masuk: ${rec.checkInTime} WIB`);
            if (rec.note?.trim()) noteParts.push(rec.note.trim());
            const message = buildAttendanceWaMessage(
              dataset.schoolProfile,
              student,
              rec.date,
              rec.status,
              noteParts.join(' · ')
            );
            return { phone, message, studentName: student.fullName };
          })
          .filter((item): item is { phone: string; message: string; studentName: string } =>
            Boolean(item)
          );

        if (waItems.length > 0) {
          void sendWaBatchViaGas(gasCfg, waItems).then((waRes) => {
            if (waRes.ok) {
              const sent = waRes.sent ?? 0;
              const failed = waRes.failed ?? 0;
              if (sent > 0) {
                notify(
                  `Notifikasi WA otomatis terkirim ke ${sent} wali murid.${failed > 0 ? ` (${failed} gagal)` : ''}`,
                  failed > 0 ? 'info' : 'success'
                );
              } else if (failed > 0) {
                notify(
                  waRes.info
                    ? `WA gagal terkirim: ${waRes.info}`
                    : 'WA gagal terkirim. Periksa WA_GATEWAY_URL & WA_GATEWAY_TOKEN di Script Properties.',
                  'error'
                );
              }
            } else if (waRes.error) {
              notify(`WA otomatis: ${waRes.error}`, 'error');
            }
          });
        }
      }

      return { ok: true };
    },
    [
      currentUser?.assignedClassId,
      currentUser?.role,
      currentUser?.uid,
      dataset.attendanceRecords,
      dataset.gasConfig,
      dataset.schoolProfile,
      dataset.students,
      getEffectiveGasConfig,
      isMonthLocked,
      mode,
      notify,
      saveGasConfig,
      saveTeacherGasConfig,
      teacherGasConfigs,
    ]
  );

  const saveSingleAttendance = useCallback(
    async (record: AttendanceRecord) => saveAttendanceBatch([record]),
    [saveAttendanceBatch]
  );

  const saveStudent = useCallback(
    async (student: Student) => {
      if (currentUser?.role === 'parent') {
        notify('Akun wali murid tidak memiliki izin mengubah data siswa.', 'error');
        return;
      }
      let effectiveClassId = student.classId.trim().slice(0, 40);
      if (currentUser?.role === 'teacher') {
        const teacherClass = (currentUser.assignedClassId || '').trim().slice(0, 40);
        if (!teacherClass) {
          notify('Kelas binaan akun guru Anda belum diatur oleh Admin.', 'error');
          return;
        }
        effectiveClassId = teacherClass;
      }
      if (!effectiveClassId) {
        notify('Kelas siswa wajib diisi.', 'error');
        return;
      }
      const updated: Student = {
        ...student,
        nis: student.nis.trim().slice(0, 40),
        nisn: student.nisn ? student.nisn.trim().slice(0, 40) : '',
        fullName: student.fullName.trim().slice(0, 140),
        birthDate: student.birthDate ? student.birthDate.trim().slice(0, 12) : undefined,
        classId: effectiveClassId,
        parentName: (student.parentName || 'Wali Murid').trim().slice(0, 120),
        parentPhone: (student.parentPhone || '').trim().slice(0, 30),
        qrToken: (student.qrToken || generateQrToken(student.nis, effectiveClassId)).trim().slice(0, 80),
        updatedAt: new Date().toISOString(),
      };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'students', updated.id), toFirestoreStudentPayload(updated));

          // Maintain exact-hash lookup key for parent verification by Nama + NIS + NISN + Tanggal Lahir
          if (updated.nis && updated.nisn && updated.birthDate && updated.fullName) {
            const keyId = await computeStudentParentKeyId(
              updated.fullName,
              updated.nis,
              updated.nisn,
              updated.birthDate
            );
            await setDoc(doc(db, 'studentParentKeys', keyId), {
              id: keyId,
              studentId: updated.id,
              classId: updated.classId,
              studentName: updated.fullName.slice(0, 140),
              parentName: updated.parentName.slice(0, 120),
              active: updated.status === 'aktif',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `students/${updated.id}`);
        }
      }
      setDataset((prev) => {
        const exists = prev.students.some((s) => s.id === updated.id);
        return {
          ...prev,
          students: exists
            ? prev.students.map((s) => (s.id === updated.id ? updated : s))
            : [...prev.students, updated],
        };
      });
      notify(
        currentUser?.role === 'teacher'
          ? `Data siswa ${updated.fullName} disimpan & disinkronkan ke Admin.`
          : `Data siswa ${updated.fullName} disimpan.`
      );
    },
    [currentUser, mode, notify]
  );

  const importStudentsBatch = useCallback(
    async (incomingStudents: Student[]) => {
      if (currentUser?.role === 'parent') {
        notify('Akun wali murid tidak memiliki izin mengimpor data siswa.', 'error');
        return;
      }
      const forcedTeacherClass =
        currentUser?.role === 'teacher'
          ? (currentUser.assignedClassId || '').trim().slice(0, 40)
          : '';
      if (currentUser?.role === 'teacher' && !forcedTeacherClass) {
        notify('Kelas binaan akun guru Anda belum diatur oleh Admin.', 'error');
        return;
      }
      const nowIso = new Date().toISOString();
      const stamped: Student[] = incomingStudents.map((s) => {
        const classId = forcedTeacherClass || s.classId.trim().slice(0, 40);
        return {
          ...s,
          nis: s.nis.trim().slice(0, 40),
          nisn: s.nisn ? s.nisn.trim().slice(0, 40) : '',
          fullName: s.fullName.trim().slice(0, 140),
          birthDate: s.birthDate ? s.birthDate.trim().slice(0, 12) : undefined,
          classId,
          parentName: (s.parentName || 'Wali Murid').trim().slice(0, 120),
          parentPhone: (s.parentPhone || '').trim().slice(0, 30),
          qrToken: (s.qrToken || generateQrToken(s.nis, classId)).trim().slice(0, 80),
          updatedAt: nowIso,
        };
      });
      if (mode === 'firebase') {
        try {
          for (let i = 0; i < stamped.length; i += 200) {
            const chunk = stamped.slice(i, i + 200);
            const batch = writeBatch(db);
            for (const s of chunk) {
              batch.set(doc(db, 'students', s.id), toFirestoreStudentPayload(s));
              if (s.nis && s.nisn && s.birthDate && s.fullName) {
                const keyId = await computeStudentParentKeyId(
                  s.fullName,
                  s.nis,
                  s.nisn,
                  s.birthDate
                );
                batch.set(doc(db, 'studentParentKeys', keyId), {
                  id: keyId,
                  studentId: s.id,
                  classId: s.classId,
                  studentName: s.fullName.slice(0, 140),
                  parentName: s.parentName.slice(0, 120),
                  active: s.status === 'aktif',
                  updatedAt: serverTimestamp(),
                });
              }
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'students');
        }
      }
      setDataset((prev) => {
        const map = new Map(prev.students.map((s) => [s.id, s]));
        stamped.forEach((s) => map.set(s.id, s));
        return { ...prev, students: Array.from(map.values()) };
      });
      notify(
        currentUser?.role === 'teacher'
          ? `${stamped.length} data siswa berhasil diimpor & disinkronkan ke Admin.`
          : `${stamped.length} data siswa berhasil disimpan dari Excel.`
      );
    },
    [currentUser, mode, notify]
  );

  const deleteStudent = useCallback(
    async (studentId: string) => {
      if (currentUser?.role !== 'admin') {
        notify('Hanya Admin yang dapat menghapus data siswa. Ubah status ke Pindah/Lulus bila diperlukan.', 'error');
        return;
      }
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'students', studentId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
        }
      }
      setDataset((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== studentId),
      }));
      notify('Data siswa dihapus.', 'info');
    },
    [currentUser?.role, mode, notify]
  );

  const saveTeacher = useCallback(
    async (teacher: Teacher) => {
      const updated = { ...teacher, updatedAt: new Date().toISOString() };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'teachers', updated.id), {
            ...updated,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `teachers/${updated.id}`);
        }
      }
      setDataset((prev) => {
        const exists = prev.teachers.some((t) => t.id === updated.id);
        return {
          ...prev,
          teachers: exists
            ? prev.teachers.map((t) => (t.id === updated.id ? updated : t))
            : [...prev.teachers, updated],
        };
      });
      notify(`Data guru ${updated.fullName} disimpan.`);
    },
    [mode, notify]
  );

  const importTeachersBatch = useCallback(
    async (incomingTeachers: Teacher[]) => {
      const nowIso = new Date().toISOString();
      const stamped = incomingTeachers.map((t) => ({ ...t, updatedAt: nowIso }));
      if (mode === 'firebase') {
        try {
          for (let i = 0; i < stamped.length; i += 400) {
            const chunk = stamped.slice(i, i + 400);
            const batch = writeBatch(db);
            chunk.forEach((t) => {
              batch.set(doc(db, 'teachers', t.id), { ...t, updatedAt: serverTimestamp() });
            });
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'teachers');
        }
      }
      setDataset((prev) => {
        const map = new Map(prev.teachers.map((t) => [t.id, t]));
        stamped.forEach((t) => map.set(t.id, t));
        return { ...prev, teachers: Array.from(map.values()) };
      });
      notify(`${stamped.length} data guru berhasil disimpan dari Excel.`);
    },
    [mode, notify]
  );

  const deleteTeacher = useCallback(
    async (teacherId: string) => {
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'teachers', teacherId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `teachers/${teacherId}`);
        }
      }
      setDataset((prev) => ({
        ...prev,
        teachers: prev.teachers.filter((t) => t.id !== teacherId),
      }));
      notify('Data guru dihapus.', 'info');
    },
    [mode, notify]
  );

  const saveCalendarEvent = useCallback(
    async (event: AcademicCalendarEvent) => {
      const updated = { ...event, updatedAt: new Date().toISOString() };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'academicCalendar', updated.id), {
            ...updated,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `academicCalendar/${updated.id}`);
        }
      }
      setDataset((prev) => {
        const exists = prev.academicCalendar.some((c) => c.id === updated.id);
        return {
          ...prev,
          academicCalendar: exists
            ? prev.academicCalendar.map((c) => (c.id === updated.id ? updated : c))
            : [...prev.academicCalendar, updated],
        };
      });
      notify('Agenda kalender akademik disimpan.');
    },
    [mode, notify]
  );

  const deleteCalendarEvent = useCallback(
    async (eventId: string) => {
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'academicCalendar', eventId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `academicCalendar/${eventId}`);
        }
      }
      setDataset((prev) => ({
        ...prev,
        academicCalendar: prev.academicCalendar.filter((c) => c.id !== eventId),
      }));
      notify('Agenda kalender dihapus.', 'info');
    },
    [mode, notify]
  );

  const submitLeaveRequest = useCallback(
    async (payload: Omit<LeaveRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const newReq: LeaveRequest = {
        ...payload,
        id: slugId('lv'),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'leaveRequests', newReq.id), {
            ...newReq,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `leaveRequests/${newReq.id}`);
        }
      }
      setDataset((prev) => ({ ...prev, leaveRequests: [newReq, ...prev.leaveRequests] }));
      notify('Pengajuan izin berhasil dikirim ke wali kelas.');
    },
    [mode, notify]
  );

  const reviewLeaveRequest = useCallback(
    async (requestId: string, decision: 'approved' | 'rejected', reviewNote: string) => {
      const target = dataset.leaveRequests.find((r) => r.id === requestId);
      if (!target || !currentUser) return;
      const nowIso = new Date().toISOString();

      const updatedReq: LeaveRequest = {
        ...target,
        status: decision,
        reviewerName: currentUser.displayName,
        reviewNote,
        updatedAt: nowIso,
      };

      const generatedRecords: AttendanceRecord[] = [];
      if (decision === 'approved') {
        const days = expandDateRange(target.startDate, target.endDate);
        days.forEach((date) => {
          if (isSunday(date) || getHolidayForDate(date, dataset.academicCalendar)) return;
          const monthKey = date.slice(0, 7);
          if (currentUser.role !== 'admin' && isMonthLocked(monthKey)) return;
          generatedRecords.push({
            id: `${date}_${target.studentId}`,
            date,
            monthKey,
            studentId: target.studentId,
            classId: target.classId,
            status: target.type,
            checkInTime: '',
            note: `Izin disetujui: ${target.reason}`,
            source: 'leave_approved',
            recordedBy: currentUser.uid,
            recordedByName: currentUser.displayName,
            updatedAt: nowIso,
          });
        });
      }

      if (mode === 'firebase') {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'leaveRequests', requestId), {
            status: decision,
            reviewerName: currentUser.displayName,
            reviewNote,
            updatedAt: serverTimestamp(),
          });
          generatedRecords.forEach((rec) => {
            batch.set(doc(db, 'attendanceRecords', rec.id), {
              ...rec,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `leaveRequests/${requestId}`);
        }
      }

      setDataset((prev) => {
        const attMap = new Map(prev.attendanceRecords.map((r) => [r.id, r]));
        generatedRecords.forEach((r) => attMap.set(r.id, r));
        return {
          ...prev,
          leaveRequests: prev.leaveRequests.map((r) => (r.id === requestId ? updatedReq : r)),
          attendanceRecords: Array.from(attMap.values()),
        };
      });

      notify(
        decision === 'approved'
          ? `Pengajuan disetujui & ${generatedRecords.length} hari absensi terisi otomatis.`
          : 'Pengajuan izin ditolak.',
        decision === 'approved' ? 'success' : 'info'
      );
    },
    [currentUser, dataset.academicCalendar, dataset.leaveRequests, isMonthLocked, mode, notify]
  );

  const saveBehaviorNote = useCallback(
    async (payload: Omit<BehaviorNote, 'id' | 'createdAt' | 'authorUid' | 'authorName'>) => {
      if (!currentUser) return;
      const newNote: BehaviorNote = {
        ...payload,
        id: slugId('note'),
        authorUid: currentUser.uid,
        authorName: currentUser.displayName,
        createdAt: new Date().toISOString(),
      };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'behaviorNotes', newNote.id), {
            ...newNote,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `behaviorNotes/${newNote.id}`);
        }
      }
      setDataset((prev) => ({ ...prev, behaviorNotes: [newNote, ...prev.behaviorNotes] }));
      notify('Catatan pembinaan berhasil ditambahkan.');
    },
    [currentUser, mode, notify]
  );

  const deleteBehaviorNote = useCallback(
    async (noteId: string) => {
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'behaviorNotes', noteId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `behaviorNotes/${noteId}`);
        }
      }
      setDataset((prev) => ({
        ...prev,
        behaviorNotes: prev.behaviorNotes.filter((n) => n.id !== noteId),
      }));
      notify('Catatan pembinaan dihapus.', 'info');
    },
    [mode, notify]
  );

  const saveEarlyWarningLog = useCallback(
    async (log: Omit<EarlyWarningLog, 'updatedAt'>) => {
      const updated: EarlyWarningLog = { ...log, updatedAt: new Date().toISOString() };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'earlyWarningLogs', updated.id), {
            ...updated,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `earlyWarningLogs/${updated.id}`);
        }
      }
      setDataset((prev) => {
        const exists = prev.earlyWarningLogs.some((l) => l.id === updated.id);
        return {
          ...prev,
          earlyWarningLogs: exists
            ? prev.earlyWarningLogs.map((l) => (l.id === updated.id ? updated : l))
            : [...prev.earlyWarningLogs, updated],
        };
      });
      notify('Status tindak lanjut Early Warning diperbarui.');
    },
    [mode, notify]
  );

  const toggleMonthLock = useCallback(
    async (monthKey: string, locked: boolean, reason: string) => {
      if (!currentUser) return;
      const entry: MonthLock = {
        monthKey,
        locked,
        lockedByName: currentUser.displayName,
        lockedAt: new Date().toISOString(),
        reason: reason.trim(),
      };
      if (mode === 'firebase') {
        try {
          await setDoc(doc(db, 'monthLocks', monthKey), {
            ...entry,
            lockedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `monthLocks/${monthKey}`);
        }
      }
      setDataset((prev) => {
        const exists = prev.monthLocks.some((m) => m.monthKey === monthKey);
        return {
          ...prev,
          monthLocks: exists
            ? prev.monthLocks.map((m) => (m.monthKey === monthKey ? entry : m))
            : [...prev.monthLocks, entry],
        };
      });
      notify(
        locked
          ? `Periode ${monthKey} dikunci. Wali kelas tidak dapat mengubah absensi.`
          : `Kunci periode ${monthKey} dibuka oleh Admin.`,
        locked ? 'success' : 'info'
      );
    },
    [currentUser, mode, notify]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createSeedDataset();
    setDataset({ ...fresh, gasConfig: loadGasConfig(fresh.gasConfig) });
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    notify('Data demo berhasil diatur ulang ke kondisi awal.', 'info');
  }, [notify]);

  const seedDemoToFirestore = useCallback(async () => {
    try {
      const seed = createSeedDataset();
      const batch = writeBatch(db);
      batch.set(doc(db, 'schoolProfile', 'main'), {
        ...seed.schoolProfile,
        updatedAt: serverTimestamp(),
      });
      seed.students.slice(0, 6).forEach((s) => {
        batch.set(doc(db, 'students', s.id), { ...s, updatedAt: serverTimestamp() });
      });
      seed.teachers.slice(0, 3).forEach((t) => {
        batch.set(doc(db, 'teachers', t.id), { ...t, updatedAt: serverTimestamp() });
      });
      seed.academicCalendar.slice(0, 2).forEach((c) => {
        batch.set(doc(db, 'academicCalendar', c.id), { ...c, updatedAt: serverTimestamp() });
      });
      await batch.commit();
      notify('Data awal contoh berhasil dikirim ke Firestore.');
      if (currentUser) await loadFirestoreForUser(currentUser);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal seed data ke Firestore.';
      notify(msg, 'error');
      return { ok: false, error: msg };
    }
  }, [currentUser, loadFirestoreForUser, notify]);

  const refreshFirestoreData = useCallback(async () => {
    if (mode === 'firebase' && currentUser) {
      await loadFirestoreForUser(currentUser);
      notify('Data Firestore diperbarui.', 'info');
    }
  }, [currentUser, loadFirestoreForUser, mode, notify]);

  const saveAccountInvite = useCallback(
    async (payload: Omit<AccountInvite, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const cleanEmail = payload.email.trim().toLowerCase().slice(0, 160);
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return { ok: false, error: 'Alamat email Google tidak valid.' };
      }
      const inviteId = payload.id || emailToInviteId(cleanEmail);
      if (inviteId.length > 128) {
        return { ok: false, error: 'Alamat email terlalu panjang untuk dipetakan.' };
      }
      const existingInv = accountInvites.find((i) => i.id === inviteId);
      const nowIso = new Date().toISOString();
      const record: AccountInvite = {
        id: inviteId,
        email: cleanEmail,
        displayName: payload.displayName.trim().slice(0, 120),
        role: payload.role,
        active: payload.active,
        claimedUid: payload.claimedUid ?? existingInv?.claimedUid,
        claimedAt: payload.claimedAt ?? existingInv?.claimedAt,
        createdAt: existingInv?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      if (payload.role === 'teacher' && payload.assignedClassId?.trim()) {
        record.assignedClassId = payload.assignedClassId.trim().slice(0, 40);
      }
      if (payload.role === 'parent') {
        record.linkedStudentIds = Array.from(new Set(payload.linkedStudentIds || [])).slice(0, 10);
      }
      if (payload.phone?.trim()) {
        record.phone = payload.phone.trim().slice(0, 30);
      }

      if (mode === 'firebase') {
        try {
          if (existingInv) {
            const updatePayload: Record<string, unknown> = {
              displayName: record.displayName,
              role: record.role,
              active: record.active,
              assignedClassId: record.assignedClassId ? record.assignedClassId : deleteField(),
              linkedStudentIds: record.linkedStudentIds ? record.linkedStudentIds : deleteField(),
              phone: record.phone ? record.phone : deleteField(),
              updatedAt: serverTimestamp(),
            };
            await updateDoc(doc(db, 'accountInvites', record.id), updatePayload);
          } else {
            const fsData: Record<string, unknown> = {
              id: record.id,
              email: record.email,
              displayName: record.displayName,
              role: record.role,
              active: record.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (record.assignedClassId) fsData.assignedClassId = record.assignedClassId;
            if (record.linkedStudentIds) fsData.linkedStudentIds = record.linkedStudentIds;
            if (record.phone) fsData.phone = record.phone;
            await setDoc(doc(db, 'accountInvites', record.id), fsData);
          }

          // Keep already-claimed users/{uid} document synchronized
          if (record.claimedUid) {
            const existingUser = userAccounts.find((u) => u.uid === record.claimedUid);
            if (existingUser) {
              await updateDoc(doc(db, 'users', existingUser.uid), {
                displayName: record.displayName,
                role: record.role,
                active: record.active,
                assignedClassId: record.assignedClassId ? record.assignedClassId : deleteField(),
                linkedStudentIds: record.linkedStudentIds ? record.linkedStudentIds : deleteField(),
                phone: record.phone ? record.phone : deleteField(),
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menyimpan pemetaan akun.';
          notify(msg, 'error');
          return { ok: false, error: msg };
        }
      }

      const syncedTeacher = buildSyncedTeacherFromAccount(
        {
          idSeed: record.claimedUid || record.id,
          displayName: record.displayName,
          phone: record.phone,
          role: record.role,
          assignedClassId: record.assignedClassId,
          active: record.active,
        },
        dataset.teachers,
        nowIso
      );
      const syncedStudents = buildSyncedStudentsFromParent(
        {
          displayName: record.displayName,
          phone: record.phone,
          role: record.role,
          linkedStudentIds: record.linkedStudentIds,
        },
        dataset.students,
        nowIso
      );

      if (mode === 'firebase') {
        try {
          if (syncedTeacher) {
            const tPayload: Record<string, unknown> = {
              id: syncedTeacher.id,
              fullName: syncedTeacher.fullName,
              phone: syncedTeacher.phone,
              position: syncedTeacher.position,
              active: syncedTeacher.active,
              updatedAt: serverTimestamp(),
            };
            if (syncedTeacher.nip) tPayload.nip = syncedTeacher.nip;
            if (syncedTeacher.assignedClassId)
              tPayload.assignedClassId = syncedTeacher.assignedClassId;
            await setDoc(doc(db, 'teachers', syncedTeacher.id), tPayload);
          }
          for (const st of syncedStudents) {
            await setDoc(doc(db, 'students', st.id), toFirestoreStudentPayload(st));
          }
        } catch (err) {
          console.error('Failed syncing invite to master data:', err);
        }
      }

      if (syncedTeacher || syncedStudents.length > 0) {
        setDataset((prev) => {
          const nextTeachers = syncedTeacher
            ? prev.teachers.some((t) => t.id === syncedTeacher.id)
              ? prev.teachers.map((t) => (t.id === syncedTeacher.id ? syncedTeacher : t))
              : [...prev.teachers, syncedTeacher]
            : prev.teachers;
          const stuUpdateMap = new Map(syncedStudents.map((s) => [s.id, s]));
          const nextStudents =
            syncedStudents.length > 0
              ? prev.students.map((s) => stuUpdateMap.get(s.id) || s)
              : prev.students;
          return { ...prev, teachers: nextTeachers, students: nextStudents };
        });
      }

      setAccountInvites((prev) => {
        const exists = prev.some((i) => i.id === record.id);
        return exists ? prev.map((i) => (i.id === record.id ? record : i)) : [record, ...prev];
      });
      if (record.claimedUid) {
        setUserAccounts((prev) =>
          prev.map((u) =>
            u.uid === record.claimedUid
              ? {
                  ...u,
                  displayName: record.displayName,
                  role: record.role,
                  assignedClassId: record.assignedClassId,
                  linkedStudentIds: record.linkedStudentIds,
                  phone: record.phone,
                  active: record.active,
                  updatedAt: nowIso,
                }
              : u
          )
        );
      }
      notify(`Pemetaan email ${record.email} berhasil disimpan & disinkronkan ke Data Master.`);
      return { ok: true };
    },
    [accountInvites, dataset.students, dataset.teachers, mode, notify, userAccounts]
  );

  const deleteAccountInvite = useCallback(
    async (inviteId: string) => {
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'accountInvites', inviteId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `accountInvites/${inviteId}`);
        }
      }
      setAccountInvites((prev) => prev.filter((i) => i.id !== inviteId));
      notify('Pemetaan email dihapus.', 'info');
    },
    [mode, notify]
  );

  const saveUserAccount = useCallback(
    async (payload: Omit<UserAccount, 'createdAt' | 'updatedAt'>) => {
      const cleanUid = payload.uid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        return { ok: false, error: 'UID hanya boleh berisi huruf, angka, "_" atau "-".' };
      }
      const cleanEmail = payload.email.trim().toLowerCase().slice(0, 160);
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return { ok: false, error: 'Email tidak valid.' };
      }
      const existingUser = userAccounts.find((u) => u.uid === cleanUid);
      const nowIso = new Date().toISOString();
      const record: UserAccount = {
        uid: cleanUid,
        email: cleanEmail,
        displayName: payload.displayName.trim().slice(0, 120),
        role: payload.role,
        active: payload.active,
        createdAt: existingUser?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      if (payload.role === 'teacher' && payload.assignedClassId?.trim()) {
        record.assignedClassId = payload.assignedClassId.trim().slice(0, 40);
      }
      if (payload.role === 'parent') {
        record.linkedStudentIds = Array.from(new Set(payload.linkedStudentIds || [])).slice(0, 10);
      }
      if (payload.phone?.trim()) {
        record.phone = payload.phone.trim().slice(0, 30);
      }

      if (mode === 'firebase') {
        try {
          if (existingUser) {
            await updateDoc(doc(db, 'users', record.uid), {
              email: record.email,
              displayName: record.displayName,
              role: record.role,
              active: record.active,
              assignedClassId: record.assignedClassId ? record.assignedClassId : deleteField(),
              linkedStudentIds: record.linkedStudentIds ? record.linkedStudentIds : deleteField(),
              phone: record.phone ? record.phone : deleteField(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const fsData: Record<string, unknown> = {
              uid: record.uid,
              email: record.email,
              displayName: record.displayName,
              role: record.role,
              active: record.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (record.assignedClassId) fsData.assignedClassId = record.assignedClassId;
            if (record.linkedStudentIds) fsData.linkedStudentIds = record.linkedStudentIds;
            if (record.phone) fsData.phone = record.phone;
            await setDoc(doc(db, 'users', record.uid), fsData);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menyimpan dokumen users/{uid}.';
          notify(msg, 'error');
          return { ok: false, error: msg };
        }
      }

      const syncedTeacher = buildSyncedTeacherFromAccount(
        {
          idSeed: record.uid,
          displayName: record.displayName,
          phone: record.phone,
          role: record.role,
          assignedClassId: record.assignedClassId,
          active: record.active,
        },
        dataset.teachers,
        nowIso
      );
      const syncedStudents = buildSyncedStudentsFromParent(
        {
          displayName: record.displayName,
          phone: record.phone,
          role: record.role,
          linkedStudentIds: record.linkedStudentIds,
        },
        dataset.students,
        nowIso
      );

      if (mode === 'firebase') {
        try {
          if (syncedTeacher) {
            const tPayload: Record<string, unknown> = {
              id: syncedTeacher.id,
              fullName: syncedTeacher.fullName,
              phone: syncedTeacher.phone,
              position: syncedTeacher.position,
              active: syncedTeacher.active,
              updatedAt: serverTimestamp(),
            };
            if (syncedTeacher.nip) tPayload.nip = syncedTeacher.nip;
            if (syncedTeacher.assignedClassId)
              tPayload.assignedClassId = syncedTeacher.assignedClassId;
            await setDoc(doc(db, 'teachers', syncedTeacher.id), tPayload);
          }
          for (const st of syncedStudents) {
            await setDoc(doc(db, 'students', st.id), toFirestoreStudentPayload(st));
          }
        } catch (err) {
          console.error('Failed syncing userAccount to master data:', err);
        }
      }

      if (syncedTeacher || syncedStudents.length > 0) {
        setDataset((prev) => {
          const nextTeachers = syncedTeacher
            ? prev.teachers.some((t) => t.id === syncedTeacher.id)
              ? prev.teachers.map((t) => (t.id === syncedTeacher.id ? syncedTeacher : t))
              : [...prev.teachers, syncedTeacher]
            : prev.teachers;
          const stuUpdateMap = new Map(syncedStudents.map((s) => [s.id, s]));
          const nextStudents =
            syncedStudents.length > 0
              ? prev.students.map((s) => stuUpdateMap.get(s.id) || s)
              : prev.students;
          return { ...prev, teachers: nextTeachers, students: nextStudents };
        });
      }

      setUserAccounts((prev) => {
        const exists = prev.some((u) => u.uid === record.uid);
        return exists ? prev.map((u) => (u.uid === record.uid ? record : u)) : [record, ...prev];
      });
      notify(`Akun users/${record.uid} berhasil disimpan & disinkronkan ke Data Master.`);
      return { ok: true };
    },
    [dataset.students, dataset.teachers, mode, notify, userAccounts]
  );

  const deleteUserAccount = useCallback(
    async (uid: string) => {
      if (currentUser?.uid === uid) {
        notify('Tidak dapat menghapus akun Admin yang sedang digunakan.', 'error');
        return;
      }
      if (mode === 'firebase') {
        try {
          await deleteDoc(doc(db, 'users', uid));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
        }
      }
      setUserAccounts((prev) => prev.filter((u) => u.uid !== uid));
      notify('Dokumen akun users/{uid} dihapus.', 'info');
    },
    [currentUser?.uid, mode, notify]
  );

  const submitRegistrationWithGoogle = useCallback(
    async (payload: {
      displayName: string;
      requestedRole: 'teacher' | 'parent';
      phone: string;
      requestedClassId?: string;
      teacherNote?: string;
      studentName?: string;
      studentNis?: string;
      studentNisn?: string;
      studentBirthDate?: string;
      matchedStudentId?: string;
    }) => {
      setAuthError('');
      setAuthNotice('');
      registeringRef.current = true;
      let signedIn = false;
      try {
        const provider = createGoogleProvider();
        const cred = await signInWithPopup(auth, provider);
        signedIn = true;
        const fbUser = cred.user;
        await auth.authStateReady();
        const resolved = await resolveGoogleEmail(fbUser, cred);
        const emailLower = resolved.email;
        if (!emailLower) {
          console.error('Google sign-in returned no email:', {
            uid: fbUser.uid,
            email: fbUser.email,
            providerData: fbUser.providerData,
            additionalInfo: getAdditionalUserInfo(cred),
          });
          await signOut(auth);
          signedIn = false;
          const msg =
            'Email Google tidak dikirim oleh penyedia autentikasi. Pastikan akun Google mengizinkan berbagi email dan coba lagi (atau gunakan akun @gmail.com lainnya).';
          setAuthError(msg);
          return { ok: false, error: msg };
        }

        // Check if already approved in users/{uid}
        const existingUserSnap = await getDocFromServer(doc(db, 'users', fbUser.uid));
        if (existingUserSnap.exists()) {
          const rawUser = existingUserSnap.data() as Record<string, unknown>;
          const mappedUser: UserAccount = {
            uid: fbUser.uid,
            email: typeof rawUser.email === 'string' ? rawUser.email : emailLower,
            displayName:
              typeof rawUser.displayName === 'string'
                ? rawUser.displayName
                : fbUser.displayName || emailLower,
            role:
              rawUser.role === 'admin' || rawUser.role === 'teacher' || rawUser.role === 'parent'
                ? rawUser.role
                : 'parent',
            assignedClassId:
              typeof rawUser.assignedClassId === 'string' ? rawUser.assignedClassId : undefined,
            linkedStudentIds: Array.isArray(rawUser.linkedStudentIds)
              ? (rawUser.linkedStudentIds as string[])
              : undefined,
            phone: typeof rawUser.phone === 'string' ? rawUser.phone : undefined,
            active: rawUser.active !== false,
            createdAt: tsToIso(rawUser.createdAt),
            updatedAt: tsToIso(rawUser.updatedAt),
          };
          registeringRef.current = false;
          localStorage.setItem(MODE_STORAGE_KEY, 'firebase');
          const wasFirebase = mode === 'firebase';
          setModeState('firebase');
          setCurrentUser(mappedUser);
          setAuthLoading(false);
          if (wasFirebase) {
            void loadFirestoreForUser(mappedUser);
          }
          return { ok: true, message: 'Akun Anda sudah aktif. Mengalihkan ke beranda...' };
        }

        const safeName = (payload.displayName || fbUser.displayName || emailLower)
          .trim()
          .slice(0, 120);
        const safePhone = payload.phone.trim().slice(0, 30);

        const regRef = doc(db, 'registrationRequests', fbUser.uid);
        const existingRegSnap = await getDocFromServer(regRef);
        const roleLabel = payload.requestedRole === 'teacher' ? 'Wali Kelas' : 'Wali Murid';

        if (existingRegSnap.exists() && existingRegSnap.data().status === 'pending') {
          const msg = `Pendaftaran akun ${emailLower} sebagai ${roleLabel} sudah masuk antrean dan menunggu persetujuan Admin.`;
          setAuthNotice(msg);
          await signOut(auth);
          signedIn = false;
          return { ok: true, message: msg };
        }

        if (existingRegSnap.exists() && existingRegSnap.data().status === 'approved') {
          const msg = `Pendaftaran ${emailLower} sebelumnya sudah berstatus disetujui, namun akun aktifnya belum tersedia. Silakan hubungi Admin madrasah.`;
          setAuthError(msg);
          await signOut(auth);
          signedIn = false;
          return { ok: false, error: msg };
        }

        const writeData: Record<string, unknown> = {
          displayName: safeName,
          requestedRole: payload.requestedRole,
          phone: safePhone,
          status: 'pending',
          updatedAt: serverTimestamp(),
        };
        if (payload.requestedClassId?.trim()) {
          writeData.requestedClassId = payload.requestedClassId.trim().slice(0, 40);
        }
        if (payload.teacherNote?.trim()) {
          writeData.teacherNote = payload.teacherNote.trim().slice(0, 240);
        }
        if (payload.studentName?.trim()) {
          writeData.studentName = payload.studentName.trim().slice(0, 140);
        }
        if (payload.studentNis?.trim()) {
          writeData.studentNis = payload.studentNis.trim().slice(0, 40);
        }
        if (payload.studentNisn?.trim()) {
          writeData.studentNisn = payload.studentNisn.trim().slice(0, 40);
        }
        if (payload.studentBirthDate?.trim()) {
          writeData.studentBirthDate = payload.studentBirthDate.trim().slice(0, 12);
        }
        if (payload.matchedStudentId?.trim()) {
          writeData.matchedStudentId = payload.matchedStudentId.trim().slice(0, 128);
        }

        if (existingRegSnap.exists() && existingRegSnap.data().status === 'rejected') {
          await updateDoc(regRef, writeData);
        } else {
          await setDoc(regRef, {
            uid: fbUser.uid,
            email: emailLower,
            ...writeData,
            createdAt: serverTimestamp(),
          });
        }

        await signOut(auth);
        signedIn = false;
        const msg = `Pendaftaran ${roleLabel} untuk ${emailLower} berhasil dikirim. Silakan tunggu persetujuan Admin, lalu masuk kembali dengan Akun Google tersebut.`;
        setAuthNotice(msg);
        notify('Pendaftaran terkirim. Menunggu persetujuan Admin.', 'info');
        return { ok: true, message: msg };
      } catch (err) {
        if (signedIn) {
          try {
            await signOut(auth);
          } catch {
            // ignore signOut failure during rollback
          }
        }
        const raw = err instanceof Error ? err.message : String(err);
        const msg = raw.toLowerCase().includes('permission')
          ? `Gagal menyimpan pendaftaran karena izin Firestore ditolak di project "${FIREBASE_PROJECT_ID}" (database "${FIRESTORE_DATABASE_ID}"). Pastikan kode firestore.rules terbaru sudah dipublikasikan.`
          : mapFirebaseAuthError(err);
        setAuthError(msg);
        return { ok: false, error: msg };
      } finally {
        registeringRef.current = false;
      }
    },
    [loadFirestoreForUser, mode, notify]
  );

  const verifyParentByStudentIdentity = useCallback(
    async (params: { fullName: string; nis: string; nisn: string; birthDate: string }) => {
      const nName = normalizeIdentityText(params.fullName);
      const nNis = params.nis.trim().toLowerCase().replace(/\s+/g, '');
      const nNisn = params.nisn.trim().toLowerCase().replace(/\s+/g, '');
      const nDob = params.birthDate.trim();
      if (!nName || !nNis || !nNisn || !nDob) {
        return {
          ok: false,
          error: 'Lengkapi Nama Lengkap Siswa, NIS, NISN, dan Tanggal Lahir.',
        };
      }

      if (mode === 'demo') {
        const matched = dataset.students.find(
          (s) =>
            s.status === 'aktif' &&
            normalizeIdentityText(s.fullName) === nName &&
            s.nis.trim().toLowerCase().replace(/\s+/g, '') === nNis &&
            (s.nisn || '').trim().toLowerCase().replace(/\s+/g, '') === nNisn &&
            (s.birthDate || '').trim() === nDob
        );
        if (!matched) {
          return {
            ok: false,
            error:
              'Data siswa tidak ditemukan atau tidak cocok. Periksa kembali ejaan Nama, NIS, NISN, dan Tanggal Lahir.',
          };
        }
        return {
          ok: true,
          demoStudent: matched,
          match: {
            id: matched.id,
            studentId: matched.id,
            classId: matched.classId,
            studentName: matched.fullName,
            parentName: matched.parentName,
            active: true,
            updatedAt: matched.updatedAt,
          },
        };
      }

      try {
        const keyId = await computeStudentParentKeyId(nName, nNis, nNisn, nDob);
        const snap = await getDocFromServer(doc(db, 'studentParentKeys', keyId));
        if (!snap.exists()) {
          return {
            ok: false,
            error:
              'Data siswa tidak ditemukan atau tanggal lahir belum disinkronkan oleh Admin. Periksa kembali isian atau ajukan pendaftaran melalui tab Daftar Akun.',
          };
        }
        const d = snap.data() as StudentParentKey;
        if (!d.active) {
          return { ok: false, error: 'Status siswa tidak aktif. Hubungi Admin madrasah.' };
        }
        return {
          ok: true,
          match: {
            ...d,
            id: keyId,
            updatedAt: tsToIso(d.updatedAt),
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memverifikasi data siswa.';
        return { ok: false, error: msg };
      }
    },
    [dataset.students, mode]
  );

  const loginDemoParentForStudent = useCallback(
    (student: Student) => {
      setAuthError('');
      setAuthNotice('');
      setModeState('demo');
      setCurrentUser({
        uid: `demo-parent-${student.id}`,
        email: `wali.${student.nis}@demo.msq`,
        displayName: student.parentName,
        role: 'parent',
        linkedStudentIds: [student.id],
        phone: student.parentPhone,
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setActiveView('dashboard');
      notify(`Masuk sebagai Wali Murid ${student.fullName} (Mode Demo)`, 'info');
    },
    [notify]
  );

  const approveRegistrationRequest = useCallback(
    async (
      uid: string,
      overrides: { assignedClassId?: string; linkedStudentIds?: string[]; reviewNote?: string }
    ) => {
      const reg = registrationRequests.find((r) => r.uid === uid);
      if (!reg) return { ok: false, error: 'Data pendaftaran tidak ditemukan.' };
      if (reg.requestedRole === 'teacher' && !overrides.assignedClassId?.trim()) {
        return { ok: false, error: 'Pilih kelas binaan untuk menyetujui wali kelas.' };
      }
      if (
        reg.requestedRole === 'parent' &&
        (!overrides.linkedStudentIds || overrides.linkedStudentIds.length === 0)
      ) {
        return { ok: false, error: 'Tautkan minimal satu siswa untuk akun wali murid.' };
      }

      const nowIso = new Date().toISOString();
      const reviewerName = currentUser?.displayName || 'Admin';
      const newAccount: UserAccount = {
        uid: reg.uid,
        email: reg.email.toLowerCase(),
        displayName: reg.displayName,
        role: reg.requestedRole,
        phone: reg.phone || undefined,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (reg.requestedRole === 'teacher' && overrides.assignedClassId?.trim()) {
        newAccount.assignedClassId = overrides.assignedClassId.trim().slice(0, 40);
      }
      if (reg.requestedRole === 'parent') {
        newAccount.linkedStudentIds = Array.from(new Set(overrides.linkedStudentIds || [])).slice(
          0,
          10
        );
      }

      const syncedTeacher = buildSyncedTeacherFromAccount(
        {
          idSeed: newAccount.uid,
          displayName: newAccount.displayName,
          phone: newAccount.phone,
          role: newAccount.role,
          assignedClassId: newAccount.assignedClassId,
          positionHint: reg.teacherNote,
          active: true,
        },
        dataset.teachers,
        nowIso
      );
      const syncedStudents = buildSyncedStudentsFromParent(
        {
          displayName: newAccount.displayName,
          phone: newAccount.phone,
          role: newAccount.role,
          linkedStudentIds: newAccount.linkedStudentIds,
        },
        dataset.students,
        nowIso
      );

      if (mode === 'firebase') {
        try {
          const userPayload: Record<string, unknown> = {
            uid: newAccount.uid,
            email: newAccount.email,
            displayName: newAccount.displayName,
            role: newAccount.role,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (newAccount.assignedClassId) userPayload.assignedClassId = newAccount.assignedClassId;
          if (newAccount.linkedStudentIds)
            userPayload.linkedStudentIds = newAccount.linkedStudentIds;
          if (newAccount.phone) userPayload.phone = newAccount.phone;

          const regUpdate: Record<string, unknown> = {
            status: 'approved',
            reviewerName: reviewerName.slice(0, 120),
            reviewNote: (overrides.reviewNote || 'Disetujui Admin').slice(0, 300),
            updatedAt: serverTimestamp(),
          };
          if (newAccount.linkedStudentIds?.[0]) {
            regUpdate.matchedStudentId = newAccount.linkedStudentIds[0];
          }
          if (newAccount.assignedClassId) {
            regUpdate.requestedClassId = newAccount.assignedClassId;
          }

          const batch = writeBatch(db);
          batch.set(doc(db, 'users', newAccount.uid), userPayload);
          batch.update(doc(db, 'registrationRequests', reg.uid), regUpdate);
          if (syncedTeacher) {
            const tPayload: Record<string, unknown> = {
              id: syncedTeacher.id,
              fullName: syncedTeacher.fullName,
              phone: syncedTeacher.phone,
              position: syncedTeacher.position,
              active: syncedTeacher.active,
              updatedAt: serverTimestamp(),
            };
            if (syncedTeacher.nip) tPayload.nip = syncedTeacher.nip;
            if (syncedTeacher.assignedClassId)
              tPayload.assignedClassId = syncedTeacher.assignedClassId;
            batch.set(doc(db, 'teachers', syncedTeacher.id), tPayload);
          }
          syncedStudents.forEach((st) => {
            batch.set(doc(db, 'students', st.id), toFirestoreStudentPayload(st));
          });
          await batch.commit();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menyetujui pendaftaran.';
          notify(msg, 'error');
          return { ok: false, error: msg };
        }
      }

      if (syncedTeacher || syncedStudents.length > 0) {
        setDataset((prev) => {
          const nextTeachers = syncedTeacher
            ? prev.teachers.some((t) => t.id === syncedTeacher.id)
              ? prev.teachers.map((t) => (t.id === syncedTeacher.id ? syncedTeacher : t))
              : [...prev.teachers, syncedTeacher]
            : prev.teachers;
          const stuUpdateMap = new Map(syncedStudents.map((s) => [s.id, s]));
          const nextStudents =
            syncedStudents.length > 0
              ? prev.students.map((s) => stuUpdateMap.get(s.id) || s)
              : prev.students;
          return { ...prev, teachers: nextTeachers, students: nextStudents };
        });
      }

      setUserAccounts((prev) => {
        const exists = prev.some((u) => u.uid === newAccount.uid);
        return exists
          ? prev.map((u) => (u.uid === newAccount.uid ? newAccount : u))
          : [newAccount, ...prev];
      });
      setRegistrationRequests((prev) =>
        prev.map((r) =>
          r.uid === reg.uid
            ? {
                ...r,
                status: 'approved',
                reviewerName,
                reviewNote: overrides.reviewNote || 'Disetujui Admin',
                updatedAt: nowIso,
              }
            : r
        )
      );
      notify(
        syncedTeacher
          ? `Pendaftaran ${reg.displayName} disetujui dan otomatis ditambahkan ke Data Guru & Wali Kelas.`
          : `Pendaftaran ${reg.displayName} disetujui dan data wali murid disinkronkan.`
      );
      return { ok: true };
    },
    [currentUser?.displayName, dataset.students, dataset.teachers, mode, notify, registrationRequests]
  );

  const rejectRegistrationRequest = useCallback(
    async (uid: string, reviewNote: string) => {
      const reg = registrationRequests.find((r) => r.uid === uid);
      if (!reg) return { ok: false, error: 'Data pendaftaran tidak ditemukan.' };
      const reviewerName = currentUser?.displayName || 'Admin';
      const safeNote = (reviewNote.trim() || 'Data belum sesuai. Silakan hubungi Admin.').slice(
        0,
        300
      );
      if (mode === 'firebase') {
        try {
          await updateDoc(doc(db, 'registrationRequests', uid), {
            status: 'rejected',
            reviewerName: reviewerName.slice(0, 120),
            reviewNote: safeNote,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal menolak pendaftaran.';
          notify(msg, 'error');
          return { ok: false, error: msg };
        }
      }
      setRegistrationRequests((prev) =>
        prev.map((r) =>
          r.uid === uid
            ? {
                ...r,
                status: 'rejected',
                reviewerName,
                reviewNote: safeNote,
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      notify(`Pendaftaran ${reg.displayName} ditolak.`, 'info');
      return { ok: true };
    },
    [currentUser?.displayName, mode, notify, registrationRequests]
  );

  const syncStudentParentKeys = useCallback(async () => {
    const eligible = dataset.students.filter(
      (s) => s.fullName && s.nis && s.nisn && s.birthDate
    );
    if (eligible.length === 0) {
      return {
        ok: false,
        count: 0,
        error: 'Belum ada siswa dengan data lengkap (Nama, NIS, NISN, dan Tanggal Lahir).',
      };
    }
    if (mode === 'firebase') {
      try {
        for (let i = 0; i < eligible.length; i += 350) {
          const chunk = eligible.slice(i, i + 350);
          const batch = writeBatch(db);
          for (const s of chunk) {
            const keyId = await computeStudentParentKeyId(
              s.fullName,
              s.nis,
              s.nisn || '',
              s.birthDate || ''
            );
            batch.set(doc(db, 'studentParentKeys', keyId), {
              id: keyId,
              studentId: s.id,
              classId: s.classId,
              studentName: s.fullName.slice(0, 140),
              parentName: s.parentName.slice(0, 120),
              active: s.status === 'aktif',
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan kunci orang tua.';
        notify(msg, 'error');
        return { ok: false, count: 0, error: msg };
      }
    }
    notify(`${eligible.length} kunci verifikasi orang tua berhasil disinkronkan.`);
    return { ok: true, count: eligible.length };
  }, [dataset.students, mode, notify]);

  const syncAccountsToMaster = useCallback(async () => {
    const nowIso = new Date().toISOString();
    const workingTeachers = [...dataset.teachers];
    const workingStudents = [...dataset.students];
    const changedTeachers = new Map<string, Teacher>();
    const changedStudents = new Map<string, Student>();

    const sources = [
      ...userAccounts.map((u) => ({
        idSeed: u.uid,
        displayName: u.displayName,
        phone: u.phone,
        role: u.role,
        assignedClassId: u.assignedClassId,
        linkedStudentIds: u.linkedStudentIds,
        active: u.active,
      })),
      ...accountInvites.map((inv) => ({
        idSeed: inv.claimedUid || inv.id,
        displayName: inv.displayName,
        phone: inv.phone,
        role: inv.role,
        assignedClassId: inv.assignedClassId,
        linkedStudentIds: inv.linkedStudentIds,
        active: inv.active,
      })),
    ];

    for (const src of sources) {
      const t = buildSyncedTeacherFromAccount(src, workingTeachers, nowIso);
      if (t) {
        const idx = workingTeachers.findIndex((x) => x.id === t.id);
        if (idx >= 0) workingTeachers[idx] = t;
        else workingTeachers.push(t);
        changedTeachers.set(t.id, t);
      }
      const stList = buildSyncedStudentsFromParent(src, workingStudents, nowIso);
      for (const st of stList) {
        const idx = workingStudents.findIndex((x) => x.id === st.id);
        if (idx >= 0) workingStudents[idx] = st;
        changedStudents.set(st.id, st);
      }
    }

    const teachersToWrite = Array.from(changedTeachers.values());
    const studentsToWrite = Array.from(changedStudents.values());

    if (teachersToWrite.length === 0 && studentsToWrite.length === 0) {
      notify('Belum ada akun guru/wali murid baru untuk disinkronkan ke Data Master.', 'info');
      return { ok: true, teachersSynced: 0, studentsUpdated: 0 };
    }

    if (mode === 'firebase') {
      try {
        const batch = writeBatch(db);
        teachersToWrite.forEach((t) => {
          const tPayload: Record<string, unknown> = {
            id: t.id,
            fullName: t.fullName,
            phone: t.phone,
            position: t.position,
            active: t.active,
            updatedAt: serverTimestamp(),
          };
          if (t.nip) tPayload.nip = t.nip;
          if (t.assignedClassId) tPayload.assignedClassId = t.assignedClassId;
          batch.set(doc(db, 'teachers', t.id), tPayload);
        });
        studentsToWrite.forEach((st) => {
          batch.set(doc(db, 'students', st.id), toFirestoreStudentPayload(st));
        });
        await batch.commit();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan akun ke Data Master.';
        notify(msg, 'error');
        return { ok: false, teachersSynced: 0, studentsUpdated: 0, error: msg };
      }
    }

    setDataset((prev) => ({
      ...prev,
      teachers: workingTeachers,
      students: workingStudents,
    }));
    notify(
      `Sinkronisasi selesai: ${teachersToWrite.length} guru/wali kelas & ${studentsToWrite.length} data wali siswa diperbarui.`
    );
    return {
      ok: true,
      teachersSynced: teachersToWrite.length,
      studentsUpdated: studentsToWrite.length,
    };
  }, [accountInvites, dataset.students, dataset.teachers, mode, notify, userAccounts]);

  return (
    <AppContext.Provider
      value={{
        mode,
        setMode,
        currentUser,
        authLoading,
        authError,
        clearAuthError,
        dataLoading,
        activeView,
        setActiveView,
        dataset,
        toasts,
        notify,
        dismissToast,
        loginDemo,
        loginFirebaseEmail,
        loginFirebaseGoogle,
        logout,
        visibleStudents,
        availableClasses,
        isMonthLocked,
        getMonthLock,
        saveSchoolProfile,
        saveGasConfig,
        teacherGasConfigs,
        getTeacherGasConfig,
        getEffectiveGasConfig,
        getEnrichedTeachersForGas,
        saveTeacherGasConfig,
        saveAttendanceBatch,
        saveSingleAttendance,
        saveStudent,
        importStudentsBatch,
        deleteStudent,
        saveTeacher,
        importTeachersBatch,
        deleteTeacher,
        saveCalendarEvent,
        deleteCalendarEvent,
        submitLeaveRequest,
        reviewLeaveRequest,
        saveBehaviorNote,
        deleteBehaviorNote,
        saveEarlyWarningLog,
        toggleMonthLock,
        userAccounts,
        accountInvites,
        registrationRequests,
        authNotice,
        clearAuthNotice,
        submitRegistrationWithGoogle,
        verifyParentByStudentIdentity,
        loginDemoParentForStudent,
        approveRegistrationRequest,
        rejectRegistrationRequest,
        syncStudentParentKeys,
        syncAccountsToMaster,
        saveAccountInvite,
        deleteAccountInvite,
        saveUserAccount,
        deleteUserAccount,
        resetDemoData,
        seedDemoToFirestore,
        refreshFirestoreData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export { DEMO_USERS };
