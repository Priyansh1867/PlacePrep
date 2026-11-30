package com.placeprep.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import static org.junit.jupiter.api.Assertions.*;

class QrAttendanceAuthenticationTest {
    @Test void unknownTokenNeverRecoversAsManagement() {
        TokenService service = new TokenService();
        assertNull(service.validateToken("pp_expired_session"));
        String token = service.generateToken(3L, "teacher@example.edu", "TEACHER");
        assertEquals("TEACHER", service.validateToken(token).getRole());
        service.revokeToken(token);
        assertNull(service.validateToken(token));
    }
    @Test void manualSaveRequiresAuthenticatedSession() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/attendance/class/sessions/10/mark");
        request.addHeader("X-User-Role", "TEACHER");
        MockHttpServletResponse response = new MockHttpServletResponse();
        new AuthTokenFilter().doFilter(request, response, (req, res) -> fail("Unauthenticated save must be rejected"));
        assertEquals(401, response.getStatus());
    }
    @Test void roleAndEmailHeadersCannotImpersonateQrUsers() throws Exception {
        for (String path : new String[]{"start", "scan", "stop", "status", "verify-location", "active-sessions"}) {
            SecurityContextHolder.clearContext();
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/student/attendance/qr/" + path);
            request.addHeader("X-User-Role", "TEACHER"); request.addHeader("X-User-Email", "someone@example.edu");
            MockHttpServletResponse response = new MockHttpServletResponse();
            new AuthTokenFilter().doFilter(request, response, (req, res) -> fail("Must not reach protected attendance endpoint"));
            assertEquals(401, response.getStatus());
            assertNull(SecurityContextHolder.getContext().getAuthentication());
        }
        SecurityContextHolder.clearContext();
    }
}
