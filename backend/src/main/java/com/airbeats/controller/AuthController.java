package com.airbeats.controller;

import com.airbeats.dto.request.*;
import com.airbeats.dto.response.AuthResponse;
import com.airbeats.dto.response.MessageResponse;
import com.airbeats.dto.response.UserProfileResponse;
import com.airbeats.security.UserPrincipal;
import com.airbeats.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest servletRequest) {
        AuthResponse response = authService.register(
                request,
                servletRequest.getHeader(HttpHeaders.USER_AGENT),
                extractClientIp(servletRequest)
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest) {
        AuthResponse response = authService.login(
                request,
                servletRequest.getHeader(HttpHeaders.USER_AGENT),
                extractClientIp(servletRequest)
        );
        return ResponseEntity.ok(response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
            @Valid @RequestBody RefreshTokenRequest request,
            HttpServletRequest servletRequest) {
        AuthResponse response = authService.refresh(
                request,
                servletRequest.getHeader(HttpHeaders.USER_AGENT),
                extractClientIp(servletRequest)
        );
        return ResponseEntity.ok(response);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody RefreshTokenRequest request) {
        authService.logout(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<MessageResponse> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest servletRequest) {
        return ResponseEntity.ok(authService.forgotPassword(request, extractClientIp(servletRequest)));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<MessageResponse> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        return ResponseEntity.ok(authService.resetPassword(request));
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfileResponse> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(authService.getCurrentUserProfile(principal.getPublicId()));
    }

    @PostMapping("/guest")
    public ResponseEntity<AuthResponse> continueAsGuest(HttpServletRequest servletRequest) {
        AuthResponse response = authService.continueAsGuest(
                servletRequest.getHeader(HttpHeaders.USER_AGENT),
                extractClientIp(servletRequest)
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/upgrade-guest")
    public ResponseEntity<AuthResponse> upgradeGuest(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody RegisterRequest request,
            HttpServletRequest servletRequest) {
        AuthResponse response = authService.upgradeGuestAccount(
                principal.getPublicId(),
                request,
                servletRequest.getHeader(HttpHeaders.USER_AGENT),
                extractClientIp(servletRequest)
        );
        return ResponseEntity.ok(response);
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
