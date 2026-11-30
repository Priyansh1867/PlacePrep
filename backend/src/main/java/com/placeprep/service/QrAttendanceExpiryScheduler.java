package com.placeprep.service;

import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "placeprep.attendance.qr-expiry-enabled", havingValue = "true", matchIfMissing = true)
public class QrAttendanceExpiryScheduler {
    private static final Logger log = LoggerFactory.getLogger(QrAttendanceExpiryScheduler.class);
    private final AttendanceService attendanceService;
    public QrAttendanceExpiryScheduler(AttendanceService attendanceService) { this.attendanceService = attendanceService; }
    @Scheduled(fixedDelay = 5000, initialDelay = 10000)
    public void closeExpiredWindows() {
        try { attendanceService.finalizeExpiredQrSessions(); }
        catch (Exception error) { log.warn("QR attendance expiry sweep failed: {}", error.getClass().getSimpleName()); }
    }
}
