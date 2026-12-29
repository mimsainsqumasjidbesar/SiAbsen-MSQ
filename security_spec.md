# Security Specification — SiAbsen MSQ

## 1. Data Invariants
1. Hanya Admin terverifikasi (`admins/{uid}` atau email admin terverifikasi `mimsainsqumasjidbesar@gmail.com`) yang dapat mengubah `schoolProfile`, `teachers`, `academicCalendar`, `monthLocks`, dan data master `students`.
2. Pengguna tidak boleh menetapkan atau menaikkan `role` sendiri pada dokumen `users/{uid}`.
3. Guru / Wali Kelas hanya dapat membaca siswa, mencatat absensi, menyetujui izin, mencatat adab/hafalan, dan memperbarui log Early Warning untuk kelas binaannya (`assignedClassId`).
4. Guru / Wali Kelas tidak dapat menambah atau mengubah `attendanceRecords` pada bulan yang berstatus terkunci (`monthLocks/{monthKey}.locked == true`).
5. Orang Tua / Wali Murid hanya dapat membaca data siswa yang terdaftar pada `linkedStudentIds` miliknya dan hanya dapat membuat `leaveRequests` berstatus awal `pending` untuk anaknya sendiri.
6. Semua string dibatasi panjang maksimum (`size()`), ID dokumen wajib memenuhi `^[a-zA-Z0-9_\-]+$`, dan tidak ada field tersembunyi (*shadow fields*).
7. Semua timestamp pembuatan/pembaruan diverifikasi menggunakan `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation (users)**: Pengguna baru membuat `users/{uid}` dengan `role: "admin"`. → `PERMISSION_DENIED`
2. **Email Spoofing (admins/schoolProfile)**: Token dengan email admin tetapi `email_verified: false` mencoba menulis `schoolProfile/main`. → `PERMISSION_DENIED`
3. **Shadow Field Injection (students)**: Payload siswa valid ditambah `isSuperAdmin: true`. → `PERMISSION_DENIED`
4. **Cross-Class Attendance Write (attendanceRecords)**: Wali Kelas `1A` menulis absensi untuk siswa kelas `2A`. → `PERMISSION_DENIED`
5. **Locked Month Tampering (attendanceRecords)**: Wali Kelas mengubah absensi bulan `2026-11` saat `monthLocks/2026-11.locked == true`. → `PERMISSION_DENIED`
6. **Parent Auto-Approval (leaveRequests)**: Orang Tua mengirim `leaveRequests` dengan `status: "approved"`. → `PERMISSION_DENIED`
7. **Parent Cross-Student Read (students)**: Orang Tua mencoba `get` siswa yang tidak ada dalam `linkedStudentIds`. → `PERMISSION_DENIED`
8. **ID Poisoning (students)**: `create` dengan document ID sepanjang 500 karakter berisi karakter spesial `$@!`. → `PERMISSION_DENIED`
9. **Oversized String / DoW (leaveRequests)**: `reason` sepanjang 50.000 karakter. → `PERMISSION_DENIED`
10. **Invalid Enum Value (attendanceRecords)**: `status: "BOLOS"` di luar `['H','T','S','I','A']`. → `PERMISSION_DENIED`
11. **Timestamp Forgery (behaviorNotes)**: `createdAt` dikirim sebagai timestamp masa lalu atau string klien, bukan `request.time`. → `PERMISSION_DENIED`
12. **Blanket List Query (users)**: Wali Kelas atau Orang Tua menjalankan `list` seluruh koleksi `users`. → `PERMISSION_DENIED`
