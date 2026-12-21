package com.placeprep.controller;

import com.placeprep.config.TokenService;
import com.placeprep.service.UserService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/management/hod-accounts")
public class HodAccountManagementController {
    private final UserService userService;
    private final TokenService tokenService;

    public HodAccountManagementController(UserService userService, TokenService tokenService) {
        this.userService = userService;
        this.tokenService = tokenService;
    }

    @GetMapping
    public List<HodAccount> list() {
        return userService.getAllUsers("HOD", null).stream()
                .map(user -> new HodAccount(user.getId(), user.getName(), user.getEmail()))
                .toList();
    }

    @PutMapping("/{id}/password")
    public ResponseEntity<?> resetPassword(@PathVariable Long id, @RequestBody PasswordReset request) {
        try {
            userService.resetHodPassword(id, request.password());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
        tokenService.revokeUserTokens(id);
        return ResponseEntity.noContent().build();
    }

    public record HodAccount(Long id, String name, String email) {}
    public record PasswordReset(String password) {}
}
