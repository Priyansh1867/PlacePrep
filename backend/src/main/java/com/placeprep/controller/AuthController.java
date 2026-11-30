package com.placeprep.controller;

import com.placeprep.model.User;
import com.placeprep.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = {"http://localhost:5173", "http://localhost:3000"})
public class AuthController {

    @Autowired
    private UserService userService;

    @Autowired(required = false)
    private com.placeprep.config.TokenService tokenService;

    public AuthController() {
    }

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    private String unavailableTokenService() {
        throw new IllegalStateException("Authentication service is unavailable.");
    }

    private Map<String, Object> buildAuthResponse(User user, String token) {
        Map<String, Object> resp = new java.util.LinkedHashMap<>();
        resp.put("token", token);
        resp.put("user", user);
        resp.put("id", user.getId());
        resp.put("name", user.getName());
        resp.put("email", user.getEmail());
        resp.put("role", user.getRole());
        resp.put("branch", user.getBranch());
        resp.put("college", user.getCollege());
        resp.put("rollNumber", user.getRollNumber());
        resp.put("graduationBatch", user.getGraduationBatch());
        resp.put("onboardingCompleted", user.isOnboardingCompleted());
        resp.put("currentOnboardingStep", user.getCurrentOnboardingStep() != null ? user.getCurrentOnboardingStep() : 1);
        resp.put("onboardingStatus", user.getOnboardingStatus() != null ? user.getOnboardingStatus() : "PENDING");
        resp.put("fullProfileJson", user.getFullProfileJson());
        resp.put("cgpa", user.getCgpa());
        resp.put("activeBacklogs", user.getActiveBacklogs());
        return resp;
    }

    @PostMapping("/verify-passphrase")
    public ResponseEntity<?> verifyPassphrase(@RequestBody Map<String, String> body) {
        String passphrase = body != null ? body.get("passphrase") : null;
        if (passphrase == null || passphrase.trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Collections.singletonMap("error", "Passphrase is required."));
        }
        String clean = passphrase.trim().toUpperCase();
        // Accepted college placement cell passphrases (campus codes e.g. PLACEPREP2026, CAMPUS2026, TPO2026, etc.)
        boolean valid = clean.equals("PLACEPREP2026") || clean.equals("CAMPUS2026") 
                     || clean.equals("TPO2026") || clean.equals("IIT2026") 
                     || clean.equals("NIT2026") || clean.equals("CAMPUS_PLACEMENT_2026")
                     || clean.startsWith("TPO-") || clean.startsWith("CAMPUS-");

        if (valid) {
            Map<String, Object> resp = new java.util.LinkedHashMap<>();
            resp.put("valid", true);
            resp.put("college", "College Placement Cell (Verified)");
            resp.put("message", "Passphrase verified successfully. Institutional placement access granted.");
            return ResponseEntity.ok(resp);
        } else {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "valid", false,
                "error", "Invalid passphrase. Please verify with your college placement cell (TPO) or select 'I am here to apply for a job' to continue."
            ));
        }
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'HOD', 'TEACHER', 'FACULTY', 'TPO')")
    @PostMapping("/bulk-cohorts")
    public ResponseEntity<?> updateCohorts(@RequestBody List<Map<String, Object>> rows) {
        return ResponseEntity.ok(userService.updateStudentCohorts(rows));
    }

    @PostMapping("/bulk-register")
    public ResponseEntity<?> bulkRegister(@RequestBody List<Map<String, Object>> rows) {
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.bulkRegisterStudents(rows));
    }

    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'HOD', 'TEACHER', 'FACULTY', 'TPO')")
    @PostMapping("/bulk-initial-passwords")
    public ResponseEntity<?> initializeImportedPasswords(@RequestBody List<String> rollNumbers) {
        return ResponseEntity.ok(userService.initializeImportedPasswords(rollNumbers));
    }

    @org.springframework.security.access.prepost.PreAuthorize("isAuthenticated()")
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String,String> body, java.security.Principal principal) {
        userService.changePassword(principal.getName(), body.get("currentPassword"), body.get("newPassword"));
        return ResponseEntity.ok(Map.of("message", "Password changed successfully"));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody User user) {
        try {
            User created = userService.register(user);
            String token = tokenService != null ? tokenService.generateToken(created.getId(), created.getEmail(), created.getRole()) : unavailableTokenService();
            return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(created, token));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Collections.singletonMap("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Collections.singletonMap("error", "Registration error: " + e.getMessage()));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> credentials) {
        String email = credentials != null ? credentials.get("email") : null;
        String password = credentials != null ? credentials.get("password") : null;
        try {
            User user = userService.login(email, password);
            String token = tokenService != null ? tokenService.generateToken(user.getId(), user.getEmail(), user.getRole()) : unavailableTokenService();
            return ResponseEntity.ok(buildAuthResponse(user, token));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Collections.singletonMap("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Collections.singletonMap("error", "Login error: " + e.getMessage()));
        }
    }

    @GetMapping("/users")
    public ResponseEntity<List<User>> getAllUsers() {
        return ResponseEntity.ok(userService.getAllUsers(null, null));
    }

    @GetMapping("/user/{id}")
    public ResponseEntity<?> getUserById(@PathVariable Long id) {
        try {
            User user = userService.getUserById(id);
            return ResponseEntity.ok(user);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Collections.singletonMap("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Collections.singletonMap("error", "Failed to retrieve user: " + e.getMessage()));
        }
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body) {
        try {
            String email = body != null ? body.get("email") : null;
            String token = userService.generatePasswordResetToken(email);
            Map<String, Object> resp = new java.util.HashMap<>();
            resp.put("message", "Password reset token generated successfully");
            resp.put("resetToken", token);
            return ResponseEntity.ok(resp);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Collections.singletonMap("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Collections.singletonMap("error", "Error: " + e.getMessage()));
        }
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        try {
            String token = body != null ? body.get("token") : null;
            String newPassword = body != null ? body.get("newPassword") : null;
            userService.resetPassword(token, newPassword);
            return ResponseEntity.ok(Collections.singletonMap("message", "Password reset successfully. You can now login."));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Collections.singletonMap("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Collections.singletonMap("error", "Error: " + e.getMessage()));
        }
    }
}
