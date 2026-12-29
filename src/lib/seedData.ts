import type {
  AcademicCalendarEvent,
  AppDataset,
  AttendanceRecord,
  AttendanceStatus,
  BehaviorNote,
  EarlyWarningLog,
  LeaveRequest,
  MonthLock,
  SchoolProfile,
  Student,
  Teacher,
  UserAccount,
} from '../types';
import {
  DEFAULT_LOGO_PATH,
  currentMonthKey,
  getDaysInMonth,
  isSunday,
  shiftMonthKey,
  todayIso,
} from './utils';

export const BOOTSTRAP_ADMIN_EMAIL = 'mimsainsqumasjidbesar@gmail.com';

export const DEMO_USERS: UserAccount[] = [
  {
    uid: 'demo-admin-01',
    email: 'admin@mimsainsqu.sch.id',
    displayName: 'H. Ahmad Fauzi, M.Pd.I',
    role: 'admin',
    phone: '6281223344551',
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    uid: 'demo-teacher-1a',
    email: 'wali1a@mimsainsqu.sch.id',
    displayName: 'Ustadzah Siti Rahmawati, S.Pd',
    role: 'teacher',
    assignedClassId: '1A',
    phone: '6281234567801',
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    uid: 'demo-teacher-2a',
    email: 'wali2a@mimsainsqu.sch.id',
    displayName: 'Ustadz Muhammad Yusuf, S.Pd.I',
    role: 'teacher',
    assignedClassId: '2A',
    phone: '6281234567802',
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    uid: 'demo-parent-01',
    email: 'wali.murid@gmail.com',
    displayName: 'Bpk. Hendra Pratama',
    role: 'parent',
    linkedStudentIds: ['stu-01', 'stu-07'],
    phone: '6281390001101',
    active: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
];

export function createSeedDataset(): AppDataset {
  const nowIso = new Date().toISOString();
  const thisMonth = currentMonthKey();
  const prevMonth = shiftMonthKey(thisMonth, -1);
  const today = todayIso();

  const schoolProfile: SchoolProfile = {
    name: "MI Muhammadiyah Sains Qur'an",
    nsm: '111233010048',
    npsn: '69984210',
    address: 'Jl. Masjid Besar No. 14, Kec. Kroya, Kab. Cilacap, Jawa Tengah 53282',
    phone: '6281223344551',
    email: 'mimsainsqumasjidbesar@gmail.com',
    academicYear: '2026/2027',
    semester: 'Ganjil',
    principalName: 'H. Ahmad Fauzi, M.Pd.I',
    principalNip: 'NBM. 1048291',
    logoUrl: DEFAULT_LOGO_PATH,
    lateCutoffTime: '07:15',
    earlyWarningAlphaThreshold: 3,
    earlyWarningLateThreshold: 3,
    updatedAt: nowIso,
  };

  const teachers: Teacher[] = [
    {
      id: 'tch-01',
      nip: 'NBM. 1184210',
      fullName: 'Ustadzah Siti Rahmawati, S.Pd',
      phone: '6281234567801',
      position: 'Wali Kelas 1A',
      assignedClassId: '1A',
      active: true,
      updatedAt: nowIso,
    },
    {
      id: 'tch-02',
      nip: 'NBM. 1190042',
      fullName: 'Ustadz Muhammad Yusuf, S.Pd.I',
      phone: '6281234567802',
      position: 'Wali Kelas 2A',
      assignedClassId: '2A',
      active: true,
      updatedAt: nowIso,
    },
    {
      id: 'tch-03',
      nip: 'NBM. 1201188',
      fullName: 'Ustadzah Nurul Hidayah, S.Pd',
      phone: '6281234567803',
      position: 'Wali Kelas 3A',
      assignedClassId: '3A',
      active: true,
      updatedAt: nowIso,
    },
    {
      id: 'tch-04',
      nip: 'NBM. 1048291',
      fullName: 'H. Ahmad Fauzi, M.Pd.I',
      phone: '6281223344551',
      position: 'Kepala Madrasah',
      assignedClassId: '',
      active: true,
      updatedAt: nowIso,
    },
  ];

  const students: Student[] = [
    // Kelas 1A
    {
      id: 'stu-01',
      nis: '260101',
      nisn: '318400101',
      fullName: 'Aisyah Azzahra Pratama',
      birthDate: '2019-04-12',
      gender: 'P',
      classId: '1A',
      parentName: 'Hendra Pratama',
      parentPhone: '6281390001101',
      qrToken: 'MSQ-1A-260101-A1',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-02',
      nis: '260102',
      nisn: '318400102',
      fullName: 'Rayyan Alfarizi Hakim',
      birthDate: '2019-07-23',
      gender: 'L',
      classId: '1A',
      parentName: 'Lukman Hakim',
      parentPhone: '6281390001102',
      qrToken: 'MSQ-1A-260102-B2',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-03',
      nis: '260103',
      nisn: '318400103',
      fullName: 'Nadia Khairunnisa',
      birthDate: '2019-02-18',
      gender: 'P',
      classId: '1A',
      parentName: 'Rina Marlina',
      parentPhone: '6281390001103',
      qrToken: 'MSQ-1A-260103-C3',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-04',
      nis: '260104',
      nisn: '318400104',
      fullName: 'Zidan Ramadhan Putra',
      birthDate: '2019-09-05',
      gender: 'L',
      classId: '1A',
      parentName: 'Dedi Kurniawan',
      parentPhone: '6281390001104',
      qrToken: 'MSQ-1A-260104-D4',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-05',
      nis: '260105',
      nisn: '318400105',
      fullName: 'Hafizah Salsabila',
      birthDate: '2019-11-14',
      gender: 'P',
      classId: '1A',
      parentName: 'Siti Aminah',
      parentPhone: '6281390001105',
      qrToken: 'MSQ-1A-260105-E5',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-06',
      nis: '260106',
      nisn: '318400106',
      fullName: 'Fatih Maulana Ihsan',
      birthDate: '2019-06-30',
      gender: 'L',
      classId: '1A',
      parentName: 'Agus Santoso',
      parentPhone: '6281390001106',
      qrToken: 'MSQ-1A-260106-F6',
      status: 'aktif',
      updatedAt: nowIso,
    },
    // Kelas 2A
    {
      id: 'stu-07',
      nis: '250201',
      nisn: '317400201',
      fullName: 'Umar Al-Faruq Pratama',
      birthDate: '2018-03-09',
      gender: 'L',
      classId: '2A',
      parentName: 'Hendra Pratama',
      parentPhone: '6281390001101',
      qrToken: 'MSQ-2A-250201-G7',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-08',
      nis: '250202',
      nisn: '317400202',
      fullName: 'Syifa Maryam Fauziah',
      gender: 'P',
      classId: '2A',
      parentName: 'Yusuf Mansyur',
      parentPhone: '6281390001202',
      qrToken: 'MSQ-2A-250202-H8',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-09',
      nis: '250203',
      nisn: '317400203',
      fullName: 'Bilal Ahmad Nugroho',
      gender: 'L',
      classId: '2A',
      parentName: 'Bambang Nugroho',
      parentPhone: '6281390001203',
      qrToken: 'MSQ-2A-250203-J9',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-10',
      nis: '250204',
      nisn: '317400204',
      fullName: 'Qonita Zahra Aliyah',
      gender: 'P',
      classId: '2A',
      parentName: 'Dewi Lestari',
      parentPhone: '6281390001204',
      qrToken: 'MSQ-2A-250204-K1',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-11',
      nis: '250205',
      nisn: '317400205',
      fullName: 'Arkan Dzaki Saputra',
      gender: 'L',
      classId: '2A',
      parentName: 'Wahyu Saputra',
      parentPhone: '6281390001205',
      qrToken: 'MSQ-2A-250205-L2',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-12',
      nis: '250206',
      nisn: '317400206',
      fullName: 'Kayla Humaira',
      gender: 'P',
      classId: '2A',
      parentName: 'Eka Wulandari',
      parentPhone: '6281390001206',
      qrToken: 'MSQ-2A-250206-M3',
      status: 'aktif',
      updatedAt: nowIso,
    },
    // Kelas 3A
    {
      id: 'stu-13',
      nis: '240301',
      nisn: '316400301',
      fullName: 'Hafidz Abdurrahman',
      gender: 'L',
      classId: '3A',
      parentName: 'Salman Al-Farisi',
      parentPhone: '6281390001301',
      qrToken: 'MSQ-3A-240301-N4',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-14',
      nis: '240302',
      nisn: '316400302',
      fullName: 'Naila Safira Azzah',
      gender: 'P',
      classId: '3A',
      parentName: 'Sri Hartati',
      parentPhone: '6281390001302',
      qrToken: 'MSQ-3A-240302-P5',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-15',
      nis: '240303',
      nisn: '316400303',
      fullName: 'Rafka Ibrahim Wijaya',
      gender: 'L',
      classId: '3A',
      parentName: 'Arif Wijaya',
      parentPhone: '6281390001303',
      qrToken: 'MSQ-3A-240303-Q6',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-16',
      nis: '240304',
      nisn: '316400304',
      fullName: 'Salma Aulia Rahma',
      gender: 'P',
      classId: '3A',
      parentName: 'Fajar Ramadhan',
      parentPhone: '6281390001304',
      qrToken: 'MSQ-3A-240304-R7',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-17',
      nis: '240305',
      nisn: '316400305',
      fullName: 'Gibran Malik Aziz',
      gender: 'L',
      classId: '3A',
      parentName: 'Hadi Susanto',
      parentPhone: '6281390001305',
      qrToken: 'MSQ-3A-240305-S8',
      status: 'aktif',
      updatedAt: nowIso,
    },
    {
      id: 'stu-18',
      nis: '240306',
      nisn: '316400306',
      fullName: 'Alya Nadhifa Putri',
      gender: 'P',
      classId: '3A',
      parentName: 'Nurhayati',
      parentPhone: '6281390001306',
      qrToken: 'MSQ-3A-240306-T9',
      status: 'aktif',
      updatedAt: nowIso,
    },
  ];

  const [ty, tm] = thisMonth.split('-').map(Number);
  const academicCalendar: AcademicCalendarEvent[] = [
    {
      id: 'cal-01',
      date: `${thisMonth}-09`,
      title: 'Libur Milad Muhammadiyah (Agenda Madrasah)',
      type: 'libur_madrasah',
      countsAsHoliday: true,
      description: 'Kegiatan internal guru & evaluasi kurikulum.',
      updatedAt: nowIso,
    },
    {
      id: 'cal-02',
      date: `${thisMonth}-16`,
      title: 'Sumatif Akhir Semester (SAS) Hari ke-1',
      type: 'ujian_efektif',
      countsAsHoliday: false,
      description: 'Hari efektif ujian, absensi wajib diisi pukul 07:00.',
      updatedAt: nowIso,
    },
    {
      id: 'cal-03',
      date: `${thisMonth}-25`,
      title: 'Libur Nasional',
      type: 'libur_nasional',
      countsAsHoliday: true,
      description: 'Tanggal merah nasional.',
      updatedAt: nowIso,
    },
    {
      id: 'cal-04',
      date: `${prevMonth}-17`,
      title: 'Rapat Kerja Guru Madrasah',
      type: 'libur_madrasah',
      countsAsHoliday: true,
      description: 'Siswa belajar mandiri di rumah.',
      updatedAt: nowIso,
    },
  ];
  // Avoid placing holiday on a Sunday accidentally
  if (isSunday(`${ty}-${String(tm).padStart(2, '0')}-09`)) {
    academicCalendar[0].date = `${thisMonth}-10`;
  }

  const holidayDates = new Set(
    academicCalendar.filter((e) => e.countsAsHoliday).map((e) => e.date)
  );

  const attendanceRecords: AttendanceRecord[] = [];
  const fillMonth = (monthKey: string, upToDate: string) => {
    const days = getDaysInMonth(monthKey).filter((d) => d <= upToDate);
    days.forEach((date, dayIdx) => {
      if (isSunday(date) || holidayDates.has(date)) return;
      students.forEach((stu, sIdx) => {
        let status: AttendanceStatus = 'H';
        let checkInTime = '06:58';
        let note = '';

        // Create realistic Early Warning patterns for specific students
        if (stu.id === 'stu-04' && (dayIdx === 2 || dayIdx === 5 || dayIdx === 8 || dayIdx === 12)) {
          status = 'A';
          checkInTime = '';
          note = 'Belum ada konfirmasi dari rumah.';
        } else if (
          stu.id === 'stu-09' &&
          (dayIdx === 1 || dayIdx === 4 || dayIdx === 7 || dayIdx === 10)
        ) {
          status = 'T';
          checkInTime = '07:32';
          note = 'Datang terlambat setelah bel masuk.';
        } else if (stu.id === 'stu-15' && (dayIdx === 3 || dayIdx === 6 || dayIdx === 11)) {
          status = 'A';
          checkInTime = '';
          note = 'Tanpa keterangan.';
        } else if (stu.id === 'stu-01' && dayIdx === 6) {
          status = 'S';
          checkInTime = '';
          note = 'Surat izin dokter terlampir.';
        } else if ((sIdx + dayIdx) % 19 === 0) {
          status = 'I';
          checkInTime = '';
          note = 'Keperluan keluarga.';
        } else if ((sIdx + dayIdx) % 17 === 0) {
          status = 'T';
          checkInTime = '07:22';
        }

        attendanceRecords.push({
          id: `${date}_${stu.id}`,
          date,
          monthKey,
          studentId: stu.id,
          classId: stu.classId,
          status,
          checkInTime,
          note,
          source: status === 'S' && stu.id === 'stu-01' ? 'leave_approved' : 'manual',
          recordedBy: stu.classId === '1A' ? 'demo-teacher-1a' : 'demo-teacher-2a',
          recordedByName:
            stu.classId === '1A'
              ? 'Ustadzah Siti Rahmawati, S.Pd'
              : stu.classId === '2A'
                ? 'Ustadz Muhammad Yusuf, S.Pd.I'
                : 'Ustadzah Nurul Hidayah, S.Pd',
          updatedAt: nowIso,
        });
      });
    });
  };

  fillMonth(prevMonth, `${prevMonth}-28`);
  fillMonth(thisMonth, today);

  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lv-01',
      studentId: 'stu-01',
      studentName: 'Aisyah Azzahra Pratama',
      classId: '1A',
      parentUid: 'demo-parent-01',
      parentName: 'Bpk. Hendra Pratama',
      type: 'S',
      startDate: today,
      endDate: today,
      reason: 'Ananda demam ringan sejak tadi malam, perlu istirahat di rumah.',
      evidenceUrl: '',
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'lv-02',
      studentId: 'stu-07',
      studentName: 'Umar Al-Faruq Pratama',
      classId: '2A',
      parentUid: 'demo-parent-01',
      parentName: 'Bpk. Hendra Pratama',
      type: 'I',
      startDate: `${thisMonth}-05`,
      endDate: `${thisMonth}-05`,
      reason: 'Mengikuti acara khitanan keluarga di luar kota.',
      status: 'approved',
      reviewerName: 'Ustadz Muhammad Yusuf, S.Pd.I',
      reviewNote: 'Izin diterima, semoga lancar acaranya.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'lv-03',
      studentId: 'stu-11',
      studentName: 'Arkan Dzaki Saputra',
      classId: '2A',
      parentUid: 'demo-parent-02',
      parentName: 'Bpk. Wahyu Saputra',
      type: 'S',
      startDate: today,
      endDate: today,
      reason: 'Kontrol kesehatan gigi di puskesmas pagi hari.',
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const behaviorNotes: BehaviorNote[] = [
    {
      id: 'note-01',
      studentId: 'stu-01',
      classId: '1A',
      date: today,
      category: 'hafalan',
      content: 'Alhamdulillah setoran Surah An-Naba ayat 1–20 lancar dengan tajwid baik.',
      authorUid: 'demo-teacher-1a',
      authorName: 'Ustadzah Siti Rahmawati, S.Pd',
      createdAt: nowIso,
    },
    {
      id: 'note-02',
      studentId: 'stu-04',
      classId: '1A',
      date: today,
      category: 'kedisiplinan',
      content: 'Perlu pendampingan komunikasi bersama wali murid terkait ketidakhadiran tanpa kabar.',
      authorUid: 'demo-teacher-1a',
      authorName: 'Ustadzah Siti Rahmawati, S.Pd',
      createdAt: nowIso,
    },
    {
      id: 'note-03',
      studentId: 'stu-07',
      classId: '2A',
      date: today,
      category: 'adab',
      content: 'Rajin membantu merapikan mushola setelah shalat Dhuha bersama teman sekelas.',
      authorUid: 'demo-teacher-2a',
      authorName: 'Ustadz Muhammad Yusuf, S.Pd.I',
      createdAt: nowIso,
    },
    {
      id: 'note-04',
      studentId: 'stu-02',
      classId: '1A',
      date: today,
      category: 'apresiasi',
      content: 'Apresiasi kehadiran penuh dan datang lebih awal selama dua pekan berturut-turut.',
      authorUid: 'demo-teacher-1a',
      authorName: 'Ustadzah Siti Rahmawati, S.Pd',
      createdAt: nowIso,
    },
  ];

  const earlyWarningLogs: EarlyWarningLog[] = [
    {
      id: `${thisMonth}_stu-04`,
      monthKey: thisMonth,
      studentId: 'stu-04',
      classId: '1A',
      status: 'Sudah Dihubungi',
      note: 'Orang tua telah dihubungi via WA, menunggu balasan sore ini.',
      officerName: 'Ustadzah Siti Rahmawati, S.Pd',
      updatedAt: nowIso,
    },
    {
      id: `${thisMonth}_stu-09`,
      monthKey: thisMonth,
      studentId: 'stu-09',
      classId: '2A',
      status: 'Belum Ditindaklanjuti',
      note: '',
      officerName: 'Ustadz Muhammad Yusuf, S.Pd.I',
      updatedAt: nowIso,
    },
  ];

  const monthLocks: MonthLock[] = [
    {
      monthKey: prevMonth,
      locked: true,
      lockedByName: 'H. Ahmad Fauzi, M.Pd.I',
      lockedAt: nowIso,
      reason: 'Rekap bulanan telah diverifikasi dan dicetak untuk arsip madrasah.',
    },
  ];

  return {
    schoolProfile,
    students,
    teachers,
    academicCalendar,
    attendanceRecords,
    leaveRequests,
    behaviorNotes,
    earlyWarningLogs,
    monthLocks,
    gasConfig: {
      webAppUrl: import.meta.env.VITE_GAS_WEBAPP_URL || '',
      sharedToken: import.meta.env.VITE_GAS_SHARED_TOKEN || '',
    },
  };
}
