import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestLiveGps, qrRosterStatuses } from '../services/qrAttendanceService.js';
const roster=[{studentId:'s1',email:'priyansh@example.edu'},{studentId:'s2',email:'ananya@example.edu'}];

test('only verified students from the current QR status appear present',()=>{
  const snapshot={qrManaged:true,isQrActive:true,verifiedStudents:[{studentId:'priyansh@example.edu'}],recentScans:[{studentId:'ananya@example.edu',status:'PRESENT'}]};
  const result=qrRosterStatuses(roster,snapshot);
  assert.equal(result.s1.status,'PRESENT');assert.equal(result.s2.status,'UNMARKED');
  const closed=qrRosterStatuses(roster,{...snapshot,isQrActive:false});
  assert.equal(closed.s1.status,'PRESENT');assert.equal(closed.s2.status,'ABSENT');
});
test('manual records cannot be promoted to QR present and a new empty window begins unmarked',()=>{
  assert.equal(qrRosterStatuses(roster,{qrManaged:true,isQrActive:true,verifiedStudents:[]}).s1.status,'UNMARKED');
  assert.equal(qrRosterStatuses(roster,{qrManaged:false}),null);
});
test('live GPS always requests precise uncached position and returns measured accuracy',async()=>{
  let options;
  const gps=await requestLiveGps({getCurrentPosition(success,failure,config){options=config;success({coords:{latitude:28.6,longitude:77.2,accuracy:12}});}});
  assert.deepEqual(gps,{latitude:28.6,longitude:77.2,gpsAccuracy:12});
  assert.equal(options.enableHighAccuracy,true);assert.equal(options.maximumAge,0);
});
test('permission denial, unavailable GPS and coarse coordinates do not bypass geofencing',async()=>{
  await assert.rejects(requestLiveGps(null),/Live location/);
  await assert.rejects(requestLiveGps({getCurrentPosition(ok,fail){fail({code:1});}}),/Allow location access/);
  await assert.rejects(requestLiveGps({getCurrentPosition(ok){ok({coords:{latitude:28.6,longitude:77.2,accuracy:150}});}}),/accuracy/);
});

// Saved teacher corrections apply after closing, never during the scan window.
test('closed QR roster preserves saved manual corrections', () => {
  const roster = [{ studentId: 'student@example.edu' }];
  const snapshot = { qrManaged: true, isQrActive: false, verifiedStudents: [], attendanceRecords: [{ studentId: 'student@example.edu', status: 'LATE', remarks: 'Teacher confirmed' }] };
  assert.deepEqual(qrRosterStatuses(roster, snapshot)['student@example.edu'], { status: 'LATE', remarks: 'Teacher confirmed' });
  assert.equal(qrRosterStatuses(roster, { ...snapshot, isQrActive: true })['student@example.edu'].status, 'UNMARKED');
});
