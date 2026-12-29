/**
 * Google Apps Script — SiAbsen MSQ (MI Muhammadiyah Sains Qur'an)
 * ----------------------------------------------------------------
 * Cara Pasang:
 * 1. Buka Google Sheets baru untuk backup & log SiAbsen MSQ.
 * 2. Klik menu Extensions -> Apps Script, tempel seluruh kode ini.
 * 3. Buka Project Settings -> Script Properties, tambahkan:
 *    - SHARED_TOKEN      : Token rahasia (samakan dengan VITE_GAS_SHARED_TOKEN)
 *    - WA_GATEWAY_URL    : (opsional) Endpoint Fonnte / Wablas / WA Cloud API
 *    - WA_GATEWAY_TOKEN  : (opsional) API Token gateway WhatsApp
 *    - WA_PROVIDER       : (opsional) "fonnte" | "wablas" | "cloud"
 *    - PRINCIPAL_PHONE   : (opsional) Nomor WA Kepala Madrasah (format 628xxx)
 * 4. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin Web App URL ke Pengaturan SiAbsen MSQ / VITE_GAS_WEBAPP_URL.
 * 6. (Opsional) Buat Time-Driven Trigger untuk:
 *    - scheduledDailyAbsentSummary (setiap hari jam 09:00 WIB)
 *    - scheduledMonthlySummary (tanggal 1 setiap bulan jam 07:30 WIB)
 */

var SHEET_NAMES = {
  ATTENDANCE: 'Rekap_Absensi',
  STUDENTS: 'Data_Siswa',
  TEACHERS: 'Data_Guru',
  LEAVES: 'Pengajuan_Izin',
  NOTES: 'Catatan_Pembinaan',
  EARLY_WARNING: 'Log_Early_Warning',
  SYNC_LOGS: 'Log_Sinkronisasi'
};

function normalizeToken_(val) {
  return String(val || '').trim().replace(/^["']|["']$/g, '').trim();
}

function getProp_(key, fallback) {
  var val = PropertiesService.getScriptProperties().getProperty(key);
  return val ? String(val).trim() : (fallback || '');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    return jsonResponse_({ ok: false, version: '2.5', error: 'Gagal membuka Spreadsheet: ' + String(err) });
  }
  var expectedToken = normalizeToken_(getProp_('SHARED_TOKEN', ''));
  return jsonResponse_({
    ok: true,
    service: 'SiAbsen MSQ GAS',
    version: '2.5',
    hasSpreadsheet: Boolean(ss),
    spreadsheetName: ss ? ss.getName() : null,
    hasSharedToken: Boolean(expectedToken),
    sharedTokenLength: expectedToken.length
  });
}

function checkSetup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var expectedToken = normalizeToken_(getProp_('SHARED_TOKEN', ''));
  var info = {
    version: '2.5',
    hasSpreadsheet: Boolean(ss),
    spreadsheetName: ss ? ss.getName() : null,
    hasSharedToken: Boolean(expectedToken),
    sharedTokenLength: expectedToken.length,
    hasWaGateway: Boolean(getProp_('WA_GATEWAY_URL', '') && getProp_('WA_GATEWAY_TOKEN', ''))
  };
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}

function getOrCreateSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers && headers.length > 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.getRange(1, 1, 1, headers.length)
        .setBackground('#004aad')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function appendSyncLog_(ss, action, status, detail) {
  if (!ss) return;
  try {
    var sh = getOrCreateSheet_(ss, SHEET_NAMES.SYNC_LOGS, [
      'Waktu', 'Aksi', 'Status', 'Detail'
    ]);
    sh.appendRow([new Date(), action, status, String(detail || '').slice(0, 500)]);
  } catch (logErr) {
    Logger.log('appendSyncLog_ error: ' + String(logErr));
  }
}

function doPost(e) {
  var ss = null;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      return jsonResponse_({
        ok: false,
        error: 'Apps Script tidak terhubung ke Google Sheets. Buat skrip dari Google Sheets melalui Extensions → Apps Script.'
      });
    }

    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);

    var expectedToken = normalizeToken_(getProp_('SHARED_TOKEN', ''));
    var incomingToken = normalizeToken_(body.token);
    if (!expectedToken) {
      appendSyncLog_(ss, body.action || 'unknown', 'DENIED', 'SHARED_TOKEN belum diatur di Script Properties');
      return jsonResponse_({
        ok: false,
        version: '2.5',
        error: 'Unauthorized: Script Property SHARED_TOKEN belum diatur di Google Apps Script (Project Settings → Script Properties).'
      });
    }
    if (!incomingToken || incomingToken !== expectedToken) {
      appendSyncLog_(ss, body.action || 'unknown', 'DENIED', 'Token tidak cocok (len kirim=' + incomingToken.length + ', len server=' + expectedToken.length + ')');
      return jsonResponse_({
        ok: false,
        version: '2.5',
        error: 'Unauthorized: Shared Token tidak cocok dengan Script Property SHARED_TOKEN (panjang token dikirim: ' + incomingToken.length + ', tersimpan di server: ' + expectedToken.length + ').'
      });
    }

    var action = body.action || 'testPing';

    if (action === 'testPing') {
      appendSyncLog_(ss, 'testPing', 'OK', 'Koneksi berhasil diverifikasi');
      return jsonResponse_({
        ok: true,
        message: 'Koneksi SiAbsen MSQ ke Google Apps Script aktif.',
        spreadsheetName: ss.getName(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'syncAttendance') {
      var rows = body.records || [];
      var mergeMode = body.mode === 'merge';
      var attHeaders = ['ID', 'Tanggal', 'Bulan', 'Kelas', 'NIS', 'Nama Siswa', 'Status', 'Jam Masuk', 'Catatan', 'Sumber', 'Petugas', 'Diperbarui'];
      var shAtt = getOrCreateSheet_(ss, SHEET_NAMES.ATTENDANCE, attHeaders);

      var finalAttValues = [];
      if (mergeMode) {
        var existingAttMap = {};
        var existingAttOrder = [];
        var lastRowAtt = shAtt.getLastRow();
        if (lastRowAtt > 1) {
          var existingAttData = shAtt.getRange(2, 1, lastRowAtt - 1, 12).getValues();
          for (var ea = 0; ea < existingAttData.length; ea++) {
            var eKey = String(existingAttData[ea][0] || '').trim();
            if (!eKey) continue;
            if (!Object.prototype.hasOwnProperty.call(existingAttMap, eKey)) {
              existingAttOrder.push(eKey);
            }
            existingAttMap[eKey] = existingAttData[ea];
          }
        }
        for (var ra = 0; ra < rows.length; ra++) {
          var rItem = rows[ra];
          var rKey = String(rItem.id || '').trim();
          if (!rKey) continue;
          if (!Object.prototype.hasOwnProperty.call(existingAttMap, rKey)) {
            existingAttOrder.push(rKey);
          }
          existingAttMap[rKey] = [
            rItem.id || '', rItem.date || '', rItem.monthKey || '', rItem.classId || '',
            rItem.nis || '', rItem.studentName || '', rItem.status || '', rItem.checkInTime || '',
            rItem.note || '', rItem.source || '', rItem.recordedByName || '', rItem.updatedAt || ''
          ];
        }
        for (var oa = 0; oa < existingAttOrder.length; oa++) {
          finalAttValues.push(existingAttMap[existingAttOrder[oa]]);
        }
        finalAttValues.sort(function (a, b) {
          var dCmp = String(b[1] || '').localeCompare(String(a[1] || ''));
          if (dCmp !== 0) return dCmp;
          var cCmp = String(a[3] || '').localeCompare(String(b[3] || ''));
          if (cCmp !== 0) return cCmp;
          return String(a[5] || '').localeCompare(String(b[5] || ''));
        });
      } else {
        finalAttValues = rows.map(function (r) {
          return [
            r.id || '', r.date || '', r.monthKey || '', r.classId || '',
            r.nis || '', r.studentName || '', r.status || '', r.checkInTime || '',
            r.note || '', r.source || '', r.recordedByName || '', r.updatedAt || ''
          ];
        });
      }

      shAtt.clearContents();
      shAtt.getRange(1, 1, 1, 12).setValues([attHeaders]);
      shAtt.getRange(1, 1, 1, 12).setBackground('#004aad').setFontColor('#ffffff').setFontWeight('bold');
      shAtt.setFrozenRows(1);
      if (finalAttValues.length > 0) {
        shAtt.getRange(2, 1, finalAttValues.length, 12).setValues(finalAttValues);
      }
      SpreadsheetApp.flush();
      appendSyncLog_(ss, mergeMode ? 'syncAttendance:merge' : 'syncAttendance', 'OK', 'Tersinkron ' + rows.length + ' baris absensi' + (mergeMode ? ' (total sheet=' + finalAttValues.length + ')' : '') + '.');
      return jsonResponse_({ ok: true, version: '2.5', synced: rows.length, totalRows: finalAttValues.length, mode: mergeMode ? 'merge' : 'replace' });
    }

    if (action === 'backupAll') {
      var data = body.payload || {};
      var backupMerge = body.mode === 'merge';
      var studentRows = data.students || [];
      var stuHeaders = ['ID', 'NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Kelas', 'Wali Murid', 'WA Wali', 'QR Token', 'Status'];
      var shStu = getOrCreateSheet_(ss, SHEET_NAMES.STUDENTS, stuHeaders);

      var finalStuValues = [];
      if (backupMerge) {
        var stuMap = {};
        var stuOrder = [];
        var lastRowStu = shStu.getLastRow();
        if (lastRowStu > 1) {
          var existingStuData = shStu.getRange(2, 1, lastRowStu - 1, 10).getValues();
          for (var es = 0; es < existingStuData.length; es++) {
            var sKey = String(existingStuData[es][0] || '').trim();
            if (!sKey) continue;
            if (!Object.prototype.hasOwnProperty.call(stuMap, sKey)) stuOrder.push(sKey);
            stuMap[sKey] = existingStuData[es];
          }
        }
        for (var rs = 0; rs < studentRows.length; rs++) {
          var sItem = studentRows[rs];
          var nsKey = String(sItem.id || '').trim();
          if (!nsKey) continue;
          if (!Object.prototype.hasOwnProperty.call(stuMap, nsKey)) stuOrder.push(nsKey);
          stuMap[nsKey] = [sItem.id, sItem.nis, sItem.nisn || '', sItem.fullName, sItem.gender, sItem.classId, sItem.parentName, sItem.parentPhone, sItem.qrToken, sItem.status];
        }
        for (var os = 0; os < stuOrder.length; os++) {
          finalStuValues.push(stuMap[stuOrder[os]]);
        }
        finalStuValues.sort(function (a, b) {
          var cCmp = String(a[5] || '').localeCompare(String(b[5] || ''));
          if (cCmp !== 0) return cCmp;
          return String(a[3] || '').localeCompare(String(b[3] || ''));
        });
      } else {
        finalStuValues = studentRows.map(function (s) {
          return [s.id, s.nis, s.nisn || '', s.fullName, s.gender, s.classId, s.parentName, s.parentPhone, s.qrToken, s.status];
        });
      }

      shStu.clearContents();
      shStu.getRange(1, 1, 1, 10).setValues([stuHeaders]);
      shStu.getRange(1, 1, 1, 10).setBackground('#004aad').setFontColor('#ffffff').setFontWeight('bold');
      shStu.setFrozenRows(1);
      if (finalStuValues.length > 0) {
        shStu.getRange(2, 1, finalStuValues.length, 10).setValues(finalStuValues);
      }

      var teacherRows = data.teachers || [];
      var tchHeaders = ['ID', 'NIP/NBM', 'Nama Lengkap', 'Email Login', 'WA', 'Jabatan', 'Kelas Binaan', 'Aktif'];
      var shTch = getOrCreateSheet_(ss, SHEET_NAMES.TEACHERS, tchHeaders);

      var finalTchValues = [];
      if (backupMerge) {
        var tchMap = {};
        var tchOrder = [];
        var lastRowTch = shTch.getLastRow();
        if (lastRowTch > 1) {
          var existingCols = Math.min(shTch.getLastColumn() || 8, 8);
          var existingTchData = shTch.getRange(2, 1, lastRowTch - 1, existingCols).getValues();
          for (var et = 0; et < existingTchData.length; et++) {
            var eRow = existingTchData[et];
            var tKey = String(eRow[0] || '').trim();
            if (!tKey) continue;
            if (!Object.prototype.hasOwnProperty.call(tchMap, tKey)) tchOrder.push(tKey);
            if (existingCols === 7) {
              tchMap[tKey] = [eRow[0], eRow[1], eRow[2], '', eRow[3], eRow[4], eRow[5], eRow[6]];
            } else {
              tchMap[tKey] = [eRow[0], eRow[1], eRow[2], eRow[3] || '', eRow[4] || '', eRow[5] || '', eRow[6] || '', eRow[7] || ''];
            }
          }
        }
        for (var rt = 0; rt < teacherRows.length; rt++) {
          var tItem = teacherRows[rt];
          var ntKey = String(tItem.id || '').trim();
          if (!ntKey) continue;
          if (!Object.prototype.hasOwnProperty.call(tchMap, ntKey)) tchOrder.push(ntKey);
          tchMap[ntKey] = [tItem.id, tItem.nip || '', tItem.fullName, tItem.email || '', tItem.phone || '', tItem.position || 'Wali Kelas', tItem.assignedClassId || '', tItem.active ? 'Aktif' : 'Nonaktif'];
        }
        for (var ot = 0; ot < tchOrder.length; ot++) {
          finalTchValues.push(tchMap[tchOrder[ot]]);
        }
      } else {
        finalTchValues = teacherRows.map(function (t) {
          return [t.id, t.nip || '', t.fullName, t.email || '', t.phone || '', t.position || 'Wali Kelas', t.assignedClassId || '', t.active ? 'Aktif' : 'Nonaktif'];
        });
      }

      shTch.clearContents();
      shTch.getRange(1, 1, 1, 8).setValues([tchHeaders]);
      shTch.getRange(1, 1, 1, 8).setBackground('#004aad').setFontColor('#ffffff').setFontWeight('bold');
      shTch.setFrozenRows(1);
      if (finalTchValues.length > 0) {
        shTch.getRange(2, 1, finalTchValues.length, 8).setValues(finalTchValues);
      }
      SpreadsheetApp.flush();

      appendSyncLog_(ss, backupMerge ? 'backupAll:merge' : 'backupAll', 'OK', 'Backup siswa=' + studentRows.length + ', guru=' + teacherRows.length);
      return jsonResponse_({ ok: true, version: '2.5', students: studentRows.length, teachers: teacherRows.length, mode: backupMerge ? 'merge' : 'replace' });
    }

    if (action === 'sendWaSummary') {
      var target = body.phone || '';
      var message = body.message || '';
      var res = sendWhatsAppMessage_(target, message);
      appendSyncLog_(ss, 'sendWaSummary', res.ok ? 'OK' : 'WARN', target + ' -> ' + res.info);
      return jsonResponse_(res);
    }

    if (action === 'sendWaBatch') {
      var items = body.items || [];
      var sentCount = 0;
      var failedCount = 0;
      var skippedCount = 0;
      var lastInfo = '';
      for (var k = 0; k < items.length; k++) {
        var it = items[k] || {};
        var cleanTarget = String(it.phone || '').replace(/[^0-9]/g, '');
        if (!cleanTarget || cleanTarget.length < 10 || !it.message) {
          skippedCount++;
          continue;
        }
        var batchRes = sendWhatsAppMessage_(cleanTarget, String(it.message));
        if (batchRes.ok) {
          sentCount++;
        } else {
          failedCount++;
          lastInfo = batchRes.info || '';
        }
      }
      appendSyncLog_(
        ss,
        'sendWaBatch',
        failedCount === 0 ? 'OK' : (sentCount > 0 ? 'PARTIAL' : 'WARN'),
        'Terkirim=' + sentCount + ', gagal=' + failedCount + ', dilewati=' + skippedCount + (lastInfo ? ' | ' + lastInfo : '')
      );
      return jsonResponse_({
        ok: true,
        version: '2.5',
        sent: sentCount,
        failed: failedCount,
        skipped: skippedCount,
        info: lastInfo
      });
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenali: ' + action });
  } catch (err) {
    appendSyncLog_(ss, 'error', 'FAIL', String(err));
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function sendWhatsAppMessage_(phone, message) {
  var gatewayUrl = getProp_('WA_GATEWAY_URL', '');
  var gatewayToken = getProp_('WA_GATEWAY_TOKEN', '');
  var provider = getProp_('WA_PROVIDER', 'fonnte').toLowerCase();
  if (!gatewayUrl || !gatewayToken) {
    return { ok: false, info: 'Gateway WA belum dikonfigurasi pada Script Properties.' };
  }
  var cleanPhone = String(phone).replace(/[^0-9]/g, '');
  if (cleanPhone.indexOf('0') === 0) cleanPhone = '62' + cleanPhone.slice(1);

  var options = {
    method: 'post',
    muteHttpExceptions: true,
    headers: { Authorization: gatewayToken }
  };

  if (provider === 'wablas') {
    options.contentType = 'application/json';
    options.payload = JSON.stringify({ phone: cleanPhone, message: message });
  } else {
    // Default Fonnte format
    options.payload = { target: cleanPhone, message: message };
  }

  var resp = UrlFetchApp.fetch(gatewayUrl, options);
  return { ok: resp.getResponseCode() >= 200 && resp.getResponseCode() < 300, info: resp.getContentText().slice(0, 200) };
}

/**
 * Trigger Terjadwal Harian (setiap hari efektif pukul 09:00 WIB)
 * Membaca sheet Rekap_Absensi untuk hari ini & mengirim notifikasi A/S/I ke wali murid.
 */
function scheduledDailyAbsentSummary() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  var shAtt = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
  var shStu = ss.getSheetByName(SHEET_NAMES.STUDENTS);
  if (!shAtt || !shStu) return;

  var today = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
  var stuData = shStu.getDataRange().getValues();
  var phoneMap = {};
  for (var i = 1; i < stuData.length; i++) {
    phoneMap[stuData[i][1]] = stuData[i][7]; // NIS -> WA Wali
  }

  var attData = shAtt.getDataRange().getValues();
  var notified = 0;
  for (var j = 1; j < attData.length; j++) {
    var rowDate = String(attData[j][1]).slice(0, 10);
    var status = attData[j][6];
    if (rowDate === today && (status === 'A' || status === 'S' || status === 'I')) {
      var nis = attData[j][4];
      var name = attData[j][5];
      var classId = attData[j][3];
      var wa = phoneMap[nis];
      if (wa) {
        var label = status === 'A' ? 'ALPHA (Tanpa Keterangan)' : status === 'S' ? 'SAKIT' : 'IZIN';
        var msg = 'Assalamu\'alaikum Wr. Wb.\n' +
          'Info Kehadiran MI Muhammadiyah Sains Qur\'an\n' +
          'Tanggal: ' + today + '\n' +
          'Ananda: ' + name + ' (Kelas ' + classId + ')\n' +
          'Status: ' + label + '\n\n' +
          'Mohon konfirmasi kepada wali kelas apabila terdapat kekeliruan. Terima kasih.';
        sendWhatsAppMessage_(wa, msg);
        notified++;
      }
    }
  }
  appendSyncLog_(ss, 'scheduledDailyAbsentSummary', 'OK', 'Notifikasi terkirim: ' + notified + ' siswa.');
}

/**
 * Trigger Terjadwal Akhir Bulan (tanggal 1 pukul 07:30 WIB)
 * Mengirim ringkasan bulanan ke nomor WA Kepala Madrasah.
 */
function scheduledMonthlySummary() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;
  var principalPhone = getProp_('PRINCIPAL_PHONE', '');
  var shAtt = ss.getSheetByName(SHEET_NAMES.ATTENDANCE);
  if (!shAtt || !principalPhone) return;

  var now = new Date();
  now.setMonth(now.getMonth() - 1);
  var prevMonth = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyy-MM');
  var rows = shAtt.getDataRange().getValues();
  var counts = { H: 0, T: 0, S: 0, I: 0, A: 0 };

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][2]) === prevMonth) {
      var s = rows[i][6];
      if (counts[s] !== undefined) counts[s]++;
    }
  }

  var msg = 'Assalamu\'alaikum Wr. Wb.\n' +
    'Rekap Kehadiran Bulanan SiAbsen MSQ (' + prevMonth + ')\n' +
    '- Hadir: ' + counts.H + '\n' +
    '- Terlambat: ' + counts.T + '\n' +
    '- Sakit: ' + counts.S + '\n' +
    '- Izin: ' + counts.I + '\n' +
    '- Alpha: ' + counts.A + '\n\n' +
    'Silakan lakukan verifikasi dan Kunci Rekap di dashboard Admin.';
  sendWhatsAppMessage_(principalPhone, msg);
  appendSyncLog_(ss, 'scheduledMonthlySummary', 'OK', 'Rekap ' + prevMonth + ' dikirim ke Kepala Madrasah.');
}
