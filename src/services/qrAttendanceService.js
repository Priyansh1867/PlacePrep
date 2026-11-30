export function requestLiveGps(geolocation = globalThis.navigator?.geolocation) {
  return new Promise((resolve, reject) => {
    if (!geolocation) return reject(new Error('Live location is unavailable. Use HTTPS and allow precise location access.'));
    geolocation.getCurrentPosition(position => {
      const { latitude, longitude, accuracy } = position.coords;
      if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0 || accuracy > 100) {
        reject(new Error('GPS accuracy must be within 100m. Enable precise location and retry.')); return;
      }
      resolve({ latitude, longitude, gpsAccuracy: accuracy });
    }, error => reject(new Error(error.code === 1 ? 'Allow location access to start or scan QR attendance. Manual location entry is not required.' : 'Could not obtain live location. Enable precise GPS and retry.')),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
export function qrRosterStatuses(roster, snapshot) {
  if (!snapshot?.qrManaged) return null;
  const saved = new Map((snapshot.attendanceRecords || []).map(row => [String(row.studentId).toLowerCase(), row]));
  const verified = new Set((snapshot.verifiedStudents || []).map(row => String(row.studentId).toLowerCase()));
  return Object.fromEntries(roster.map(student => {
    const record = !snapshot.isQrActive && [student.studentId, student.email].filter(Boolean).map(id => saved.get(String(id).toLowerCase())).find(Boolean);
    if (record) return [student.studentId, { status: record.status, remarks: record.remarks || '' }];
    const scanned = [student.email, student.studentId].filter(Boolean).some(id => verified.has(String(id).toLowerCase()));
    return [student.studentId, { status: scanned ? 'PRESENT' : snapshot.isQrActive ? 'UNMARKED' : 'ABSENT', remarks: scanned ? 'Verified QR scan' : snapshot.isQrActive ? 'Waiting for QR scan' : 'No QR scan before closing' }];
  }));
}
