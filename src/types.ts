export type UserRole = 'admin' | 'teacher' | 'parent';

export type AttendanceStatus = 'H' | 'T' | 'S' | 'I' | 'A';

export type AttendanceSource = 'manual' | 'qr' | 'leave_approved';

export type StudentStatus = 'aktif' | 'lulus' | 'pindah';

export type CalendarEventType =
  | 'libur_nasional'
  | 'cuti_bersama'
  | 'libur_madrasah'
  | 'ujian_efektif';

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export type BehaviorCategory = 'adab' | 'hafalan' | 'kedisiplinan' | 'apresiasi';

export type EscalationStatus =
  | 'Belum Ditindaklanjuti'
  | 'Sudah Dihubungi'
  | 'Dijadwalkan Home Visit'
  | 'Selesai';

export type AppView =
  | 'dashboard'
  | 'attendance'
  | 'leaves'
  | 'early-warning'
  | 'qr'
  | 'notes'
  | 'reports'
  | 'master'
  | 'excel'
  | 'accounts'
  | 'calendar'
  | 'spreadsheet'
  | 'settings';

export type DataMode = 'demo' | 'firebase';

export interface SchoolProfile {
  name: string;
  nsm: string;
  npsn: string;
  address: string;
  phone: string;
  email: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  principalName: string;
  principalNip: string;
  logoUrl: string;
  lateCutoffTime: string;
  earlyWarningAlphaThreshold: number;
  earlyWarningLateThreshold: number;
  updatedAt: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedClassId?: string;
  linkedStudentIds?: string[];
  phone?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountInvite {
  id: string; // emailToInviteId(email)
  email: string; // lowercase email
  displayName: string;
  role: 'teacher' | 'parent';
  assignedClassId?: string;
  linkedStudentIds?: string[];
  phone?: string;
  active: boolean;
  claimedUid?: string;
  claimedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn?: string;
  fullName: string;
  birthDate?: string; // YYYY-MM-DD
  gender: 'L' | 'P';
  classId: string;
  parentName: string;
  parentPhone: string;
  qrToken: string;
  status: StudentStatus;
  updatedAt: string;
}

export interface RegistrationRequest {
  uid: string;
  email: string;
  displayName: string;
  requestedRole: 'teacher' | 'parent';
  phone: string;
  requestedClassId?: string;
  teacherNote?: string;
  studentName?: string;
  studentNis?: string;
  studentNisn?: string;
  studentBirthDate?: string; // YYYY-MM-DD
  matchedStudentId?: string;
  status: RegistrationStatus;
  reviewerName?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentParentKey {
  id: string; // sha256 hex of normalized fullName|nis|nisn|birthDate
  studentId: string;
  classId: string;
  studentName: string;
  parentName: string;
  active: boolean;
  updatedAt: string;
}

export interface Teacher {
  id: string;
  nip?: string;
  fullName: string;
  phone: string;
  position: string;
  assignedClassId?: string;
  active: boolean;
  updatedAt: string;
}

export interface AcademicCalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  type: CalendarEventType;
  countsAsHoliday: boolean;
  description?: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string; // YYYY-MM-DD_studentId
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  studentId: string;
  classId: string;
  status: AttendanceStatus;
  checkInTime?: string;
  note?: string;
  source: AttendanceSource;
  recordedBy: string;
  recordedByName?: string;
  updatedAt: string;
}

export interface LeaveRequest {
  id: string;
  studentId: string;
  studentName?: string;
  classId: string;
  parentUid: string;
  parentName?: string;
  type: 'S' | 'I';
  startDate: string;
  endDate: string;
  reason: string;
  evidenceDataUrl?: string;
  evidenceUrl?: string;
  status: LeaveStatus;
  reviewerName?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BehaviorNote {
  id: string;
  studentId: string;
  classId: string;
  date: string;
  category: BehaviorCategory;
  content: string;
  authorUid: string;
  authorName: string;
  createdAt: string;
}

export interface EarlyWarningLog {
  id: string; // YYYY-MM_studentId
  monthKey: string;
  studentId: string;
  classId: string;
  status: EscalationStatus;
  note?: string;
  officerName: string;
  updatedAt: string;
}

export interface MonthLock {
  monthKey: string;
  locked: boolean;
  lockedByName: string;
  lockedAt: string;
  reason?: string;
}

export interface GasConfig {
  webAppUrl: string;
  sharedToken: string;
  autoSendWa?: boolean;
  autoSendStatuses?: AttendanceStatus[];
  autoSyncClass?: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: string;
}

export interface TeacherGasConfig extends GasConfig {
  uid: string;
  classId?: string;
  updatedAt?: string;
}

export interface AppDataset {
  schoolProfile: SchoolProfile;
  students: Student[];
  teachers: Teacher[];
  academicCalendar: AcademicCalendarEvent[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  behaviorNotes: BehaviorNote[];
  earlyWarningLogs: EarlyWarningLog[];
  monthLocks: MonthLock[];
  gasConfig: GasConfig;
}
