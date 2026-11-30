import test from 'node:test';
import assert from 'node:assert/strict';
import { AttendanceApi } from '../services/api.js';
import { saveClassAttendance, getLocalRecords } from '../services/attendanceStorage.js';

const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,String(value)), removeItem: key => values.delete(key) };

test('failed backend save preserves the server error and never caches a fake success', async () => {
  values.clear();
  const original = AttendanceApi.markClassAttendance;
  AttendanceApi.markClassAttendance = async () => { throw new Error('Your login session expired. Sign in again.'); };
  try {
    await assert.rejects(saveClassAttendance(10, [{ studentId: 'student@example.edu', status: 'PRESENT' }]), /session expired/);
    assert.deepEqual(getLocalRecords(), []);
  } finally { AttendanceApi.markClassAttendance = original; }
});

test('successful backend save returns persisted rows and updates the local cache', async () => {
  values.clear();
  const original = AttendanceApi.markClassAttendance;
  const rows = [{ id: 42, sessionId: 10, studentId: 'student@example.edu', status: 'LATE', markedBy: 'FACULTY_CORRECTION' }];
  AttendanceApi.markClassAttendance = async () => rows;
  try {
    assert.deepEqual(await saveClassAttendance(10, rows), rows);
    assert.equal(getLocalRecords()[0].status, 'LATE');
  } finally { AttendanceApi.markClassAttendance = original; }
});
