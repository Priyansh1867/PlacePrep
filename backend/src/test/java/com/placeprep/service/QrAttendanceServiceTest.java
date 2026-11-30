package com.placeprep.service;

import com.placeprep.model.ClassAttendanceRecord;
import com.placeprep.model.ClassAttendanceSession;
import com.placeprep.repository.ClassAttendanceRecordRepository;
import com.placeprep.repository.ClassAttendanceSessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class QrAttendanceServiceTest {
    private ClassAttendanceSession session;
    private final Map<String, ClassAttendanceRecord> records = new LinkedHashMap<>();
    private AttendanceService service;
    private final List<Map<String, Object>> roster = List.of(
            Map.of("studentId", "priyansh@example.edu", "email", "priyansh@example.edu", "name", "Priyansh", "rollNumber", "R01", "section", "A"),
            Map.of("studentId", "ananya@example.edu", "email", "ananya@example.edu", "name", "Ananya", "rollNumber", "R02", "section", "A"));

    @BeforeEach void setup() {
        records.clear();
        session = ClassAttendanceSession.builder().id(10L).department("CSE").semester("6").subjectCode("CS306").sessionDate("2026-11-30").build();
        service = new AttendanceService() {
            @Override public List<Map<String,Object>> getClassRoster(String department, String semester) { return roster; }
        };
        ClassAttendanceSessionRepository sessions = (ClassAttendanceSessionRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class[]{ClassAttendanceSessionRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findByIdForUpdate", "findById" -> Optional.of(session);
                    case "save" -> args[0];
                    case "findByIsQrActiveTrue" -> Boolean.TRUE.equals(session.getIsQrActive()) ? List.of(session) : List.of();
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        ClassAttendanceRecordRepository recs = (ClassAttendanceRecordRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class[]{ClassAttendanceRecordRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findBySessionId" -> new ArrayList<>(records.values());
                    case "findBySessionIdAndStudentId" -> Optional.ofNullable(records.get((String) args[1]));
                    case "save" -> { ClassAttendanceRecord row = (ClassAttendanceRecord) args[0]; records.put(row.getStudentId(), row); yield row; }
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        ReflectionTestUtils.setField(service, "classSessionRepo", sessions);
        ReflectionTestUtils.setField(service, "classRecordRepo", recs);
    }
    private Map<String,Object> start() { return service.startQrAttendanceSession(10L, "teacher@example.edu", 10, 28.6, 77.2, 10.0); }
    private void scan(String email) { service.markStudentLectureAttendanceViaQr(10L, email, session.getQrToken(), 28.6, 77.2, 8.0); }
    @SuppressWarnings("unchecked") private List<Map<String,Object>> rows(Map<String,Object> status, String key) { return (List<Map<String,Object>>) status.get(key); }

    @Test void oldManualRecordsAreNotDisplayedAsQrScans() {
        records.put("priyansh@example.edu", ClassAttendanceRecord.builder().sessionId(10L).studentId("priyansh@example.edu").status("PRESENT").markedBy("FACULTY").build());
        Map<String,Object> status = start();
        assertEquals(0, status.get("totalScans"));
        assertTrue(rows(status,"recentScans").isEmpty());
        assertEquals(2, rows(status,"pendingStudents").size());
    }
    @Test void onlySuccessfulScanMarksPresentAndTokenRotates() {
        start(); String token = session.getQrToken(); scan("priyansh@example.edu");
        assertNotEquals(token, session.getQrToken());
        Map<String,Object> status = service.getQrSessionStatus(10L);
        assertEquals(1,status.get("totalScans")); assertEquals(1,records.size());
        assertEquals("priyansh@example.edu",rows(status,"recentScans").get(0).get("studentId"));
        assertEquals("ananya@example.edu",rows(status,"pendingStudents").get(0).get("studentId"));
        assertEquals("PRESENT",records.get("priyansh@example.edu").getStatus());
        assertThrows(IllegalArgumentException.class,()->scan("priyansh@example.edu"));
    }
    @Test void expiredWindowPersistsAbsenteesAndPreservesVerifiedPresence() {
        start(); scan("priyansh@example.edu"); session.setQrExpiresAt(Instant.now().minusSeconds(1).toString());
        service.finalizeExpiredQrSessions(); Map<String,Object> status=service.getQrSessionStatus(10L);
        assertFalse((Boolean) status.get("isQrActive")); assertNull(session.getQrToken());
        assertEquals("PRESENT",records.get("priyansh@example.edu").getStatus());
        assertEquals("ABSENT",records.get("ananya@example.edu").getStatus());
        assertEquals("Ananya",rows(status,"absentStudents").get(0).get("name"));
        assertEquals(1,status.get("totalScans"));
        assertThrows(IllegalArgumentException.class,()->scan("ananya@example.edu"));
    }
    @Test void closeWithoutScansMakesBothStudentsAbsentAndIsIdempotent() {
        start(); service.stopQrAttendanceSession(10L,"teacher@example.edu");
        Map<String,Object> status=service.stopQrAttendanceSession(10L,"teacher@example.edu");
        assertEquals(2,records.size()); assertEquals(0,status.get("totalScans"));
        assertEquals(2,rows(status,"absentStudents").size());
        assertTrue(records.values().stream().allMatch(row->"ABSENT".equals(row.getStatus())));
    }
    @Test void repeatedStartDoesNotEraseScansButNewWindowDoesNotReuseOldScans() {
        start(); scan("priyansh@example.edu"); String window=session.getQrWindowId();
        assertEquals(1,start().get("totalScans")); assertEquals(window,session.getQrWindowId());
        service.stopQrAttendanceSession(10L,"teacher@example.edu");
        assertEquals(0,start().get("totalScans")); assertNotEquals(window,session.getQrWindowId());
        scan("priyansh@example.edu"); assertEquals(2,records.size());
        assertEquals(1,service.getQrSessionStatus(10L).get("totalScans"));
    }
    @Test void liveTeacherCenterWorksWithoutConfiguredCampusLocation() {
        start(); assertEquals(28.6,session.getQrLatitude()); assertEquals(77.2,session.getQrLongitude());
        assertTrue((Boolean) service.verifyQrLocation(10L,28.6,77.2,5.0).get("withinGeofence"));
        assertThrows(IllegalArgumentException.class,()->service.verifyQrLocation(10L,28.602,77.2,5.0));
        assertThrows(IllegalArgumentException.class,()->service.startQrAttendanceSession(10L,"teacher",10,null,null,null));
        assertThrows(IllegalArgumentException.class,()->service.verifyQrLocation(10L,28.6,77.2,101.0));
        assertThrows(IllegalArgumentException.class,()->service.verifyQrLocation(10L,Double.NaN,77.2,5.0));
    }
    @Test void staleQrAndNonRosterStudentsCannotMarkAttendance() {
        start(); assertThrows(IllegalArgumentException.class,()->service.markStudentLectureAttendanceViaQr(10L,"ananya@example.edu","wrong",28.6,77.2,5.0));
        assertThrows(IllegalArgumentException.class,()->scan("outsider@example.edu")); assertTrue(records.isEmpty());
    }
    @Test void manualMarkingCannotOverrideQrSession() {
        start(); assertThrows(IllegalArgumentException.class,()->service.markClassAttendance(10L,List.of(ClassAttendanceRecord.builder().studentId("ananya@example.edu").status("PRESENT").build())));
        service.stopQrAttendanceSession(10L,"teacher@example.edu");
        service.markClassAttendance(10L,List.of(ClassAttendanceRecord.builder().studentId("ananya@example.edu").status("PRESENT").remarks("Teacher verified attendance").build()));
        assertEquals("PRESENT", service.getSessionRecords(10L).stream().filter(r -> r.getStudentId().equals("ananya@example.edu")).findFirst().orElseThrow().getStatus());
        assertEquals("FACULTY_CORRECTION", records.get("ananya@example.edu").getMarkedBy());
        assertEquals(0, service.getQrSessionStatus(10L).get("totalScans"));
        start(); assertEquals(0, service.getQrSessionStatus(10L).get("totalScans"));
    }
    @Test void oneHundredMeterBoundaryIsEnforced() {
        start(); double degreesPerMeter=180.0/(Math.PI*6371000.0);
        assertTrue((Boolean)service.verifyQrLocation(10L,28.6+99.9*degreesPerMeter,77.2,5.0).get("withinGeofence"));
        assertThrows(IllegalArgumentException.class,()->service.verifyQrLocation(10L,28.6+100.1*degreesPerMeter,77.2,5.0));
    }
}
