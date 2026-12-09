package com.airbeats.service;

import com.airbeats.dto.request.*;
import com.airbeats.dto.response.AuthResponse;
import com.airbeats.dto.response.MessageResponse;
import com.airbeats.dto.response.UserProfileResponse;
import com.airbeats.entity.*;
import com.airbeats.exception.AccountLockedException;
import com.airbeats.exception.DuplicateResourceException;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.exception.UnauthorizedException;
import com.airbeats.repository.PasswordResetTokenRepository;
import com.airbeats.repository.RefreshTokenRepository;
import com.airbeats.repository.RoleRepository;
import com.airbeats.repository.UserRepository;
import com.airbeats.security.JwtTokenProvider;
import com.airbeats.security.UserPrincipal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final EmailService emailService;
    private final AuditService auditService;
    private final int maxFailedAttempts;
    private final int lockDurationMinutes;
    private final int passwordResetExpirationMinutes;
    private final String frontendBaseUrl;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            EmailService emailService,
            AuditService auditService,
            @Value("${app.security.max-failed-attempts:5}") int maxFailedAttempts,
            @Value("${app.security.lock-duration-minutes:15}") int lockDurationMinutes,
            @Value("${app.security.password-reset-expiration-minutes:15}") int passwordResetExpirationMinutes,
            @Value("${app.frontend.base-url:http://localhost:5173}") String frontendBaseUrl) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.emailService = emailService;
        this.auditService = auditService;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockDurationMinutes = lockDurationMinutes;
        this.passwordResetExpirationMinutes = passwordResetExpirationMinutes;
        this.frontendBaseUrl = frontendBaseUrl.replaceAll("/+$", "");
    }

    @Transactional
    public AuthResponse register(RegisterRequest request, String userAgent, String ipAddress) {
        String normalizedEmail = request.email().trim().toLowerCase();
        String normalizedUsername = request.username().trim();

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("An account with this email already exists.");
        }
        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new DuplicateResourceException("This username is already taken.");
        }

        Role standardRole = roleRepository.findByName(RoleName.ROLE_USER)
                .orElseThrow(() -> new IllegalStateException("Base role ROLE_USER is not seeded."));

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setDisplayName(request.displayName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setActive(true);
        user.getRoles().add(standardRole);

        User saved = userRepository.save(user);
        auditService.record(
                "USER_REGISTERED",
                AuditSeverity.INFO,
                saved.getPublicId(),
                saved.getPublicId(),
                ipAddress,
                userAgent,
                "New listener registered @" + saved.getUsername()
        );
        return issueTokenPair(saved, userAgent, ipAddress);
    }

    @Transactional(noRollbackFor = {BadCredentialsException.class, AccountLockedException.class})
    public AuthResponse login(LoginRequest request, String userAgent, String ipAddress) {
        String identifier = request.identifier().trim();
        User user = userRepository.findByEmailOrUsername(identifier)
                .orElseThrow(() -> {
                    auditService.record(
                            "LOGIN_FAILED",
                            AuditSeverity.WARN,
                            null,
                            null,
                            ipAddress,
                            userAgent,
                            "Failed login for unknown identifier"
                    );
                    return new BadCredentialsException("Invalid credentials");
                });

        if (user.isLocked()) {
            auditService.record(
                    "LOGIN_BLOCKED_LOCKED",
                    AuditSeverity.WARN,
                    user.getPublicId(),
                    user.getPublicId(),
                    ipAddress,
                    userAgent,
                    "Blocked login attempt on locked account @" + user.getUsername()
            );
            throw new AccountLockedException(
                    "Account is temporarily locked due to repeated failed login attempts. Please try again later.");
        }

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(identifier, request.password()));
        } catch (BadCredentialsException ex) {
            recordFailedLoginAttempt(user, ipAddress, userAgent);
            throw ex;
        }

        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.setLastLoginAt(OffsetDateTime.now());
        userRepository.save(user);

        auditService.record(
                "LOGIN_SUCCESS",
                AuditSeverity.INFO,
                user.getPublicId(),
                user.getPublicId(),
                ipAddress,
                userAgent,
                "Successful sign-in for @" + user.getUsername()
        );

        return issueTokenPair(user, userAgent, ipAddress);
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthResponse refresh(RefreshTokenRequest request, String userAgent, String ipAddress) {
        String rawToken = request.refreshToken().trim();
        String tokenHash = jwtTokenProvider.hashToken(rawToken);

        RefreshToken stored = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token."));

        if (stored.isRevoked()) {
            refreshTokenRepository.revokeAllActiveByUserId(stored.getUser().getId(), OffsetDateTime.now());
            auditService.record(
                    "REFRESH_TOKEN_REUSE_DETECTED",
                    AuditSeverity.CRITICAL,
                    stored.getUser().getPublicId(),
                    stored.getUser().getPublicId(),
                    ipAddress,
                    userAgent,
                    "Revoked refresh token replayed; all active sessions invalidated."
            );
            throw new UnauthorizedException("Refresh token reuse detected. All sessions revoked.");
        }

        if (stored.isExpired()) {
            stored.setRevokedAt(OffsetDateTime.now());
            refreshTokenRepository.save(stored);
            throw new UnauthorizedException("Refresh token has expired.");
        }

        User user = stored.getUser();
        if (!user.isActive() || user.isLocked()) {
            throw new UnauthorizedException("Account is inactive or locked.");
        }

        stored.setRevokedAt(OffsetDateTime.now());
        refreshTokenRepository.save(stored);

        return issueTokenPair(user, userAgent, ipAddress);
    }

    @Transactional
    public void logout(RefreshTokenRequest request) {
        String tokenHash = jwtTokenProvider.hashToken(request.refreshToken().trim());
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.setRevokedAt(OffsetDateTime.now());
                refreshTokenRepository.save(token);
            }
        });
    }

    @Transactional
    public MessageResponse forgotPassword(ForgotPasswordRequest request, String ipAddress) {
        String normalizedEmail = request.email().trim().toLowerCase();

        userRepository.findByEmailIgnoreCase(normalizedEmail)
                .filter(User::isActive)
                .ifPresent(user -> {
                    OffsetDateTime now = OffsetDateTime.now();
                    passwordResetTokenRepository.invalidateUnusedByUserId(user.getId(), now);

                    String rawToken = jwtTokenProvider.generateOpaqueRefreshToken();
                    PasswordResetToken resetToken = new PasswordResetToken();
                    resetToken.setUser(user);
                    resetToken.setTokenHash(jwtTokenProvider.hashToken(rawToken));
                    resetToken.setExpiresAt(now.plusMinutes(passwordResetExpirationMinutes));
                    resetToken.setRequestedIp(truncate(ipAddress, 45));
                    passwordResetTokenRepository.save(resetToken);

                    String resetLink = frontendBaseUrl + "/reset-password?token="
                            + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
                    emailService.sendPasswordResetEmail(user.getEmail(), user.getDisplayName(), resetLink);

                    auditService.record(
                            "PASSWORD_RESET_REQUESTED",
                            AuditSeverity.INFO,
                            user.getPublicId(),
                            user.getPublicId(),
                            ipAddress,
                            null,
                            "Single-use password reset token issued for @" + user.getUsername()
                    );
                });

        return new MessageResponse(
                "If an active account exists for that email, a password reset link has been sent.");
    }

    @Transactional
    public MessageResponse resetPassword(ResetPasswordRequest request) {
        String tokenHash = jwtTokenProvider.hashToken(request.token().trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired password reset token."));

        if (resetToken.isUsed() || resetToken.isExpired()) {
            throw new IllegalArgumentException("Invalid or expired password reset token.");
        }

        OffsetDateTime now = OffsetDateTime.now();
        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        userRepository.save(user);

        resetToken.setUsedAt(now);
        passwordResetTokenRepository.save(resetToken);

        refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);

        auditService.record(
                "PASSWORD_RESET_COMPLETED",
                AuditSeverity.WARN,
                user.getPublicId(),
                user.getPublicId(),
                resetToken.getRequestedIp(),
                null,
                "Password reset completed and all active sessions revoked for @" + user.getUsername()
        );

        return new MessageResponse("Your password has been reset successfully. Please sign in.");
    }

    @Transactional
    public AuthResponse continueAsGuest(String userAgent, String ipAddress) {
        Role standardRole = roleRepository.findByName(RoleName.ROLE_USER)
                .orElseThrow(() -> new IllegalStateException("Base role ROLE_USER is not seeded."));

        String shortToken = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String randomSecret = jwtTokenProvider.generateOpaqueRefreshToken();

        User guestUser = new User();
        guestUser.setUsername("guest_" + shortToken);
        guestUser.setEmail("guest_" + UUID.randomUUID() + "@guest.airbeats.local");
        guestUser.setDisplayName("Guest Listener");
        guestUser.setPasswordHash(passwordEncoder.encode(randomSecret));
        guestUser.setActive(true);
        guestUser.setGuest(true);
        guestUser.getRoles().add(standardRole);

        User saved = userRepository.save(guestUser);
        auditService.record(
                "GUEST_SESSION_CREATED",
                AuditSeverity.INFO,
                saved.getPublicId(),
                saved.getPublicId(),
                ipAddress,
                userAgent,
                "Instant guest session started @" + saved.getUsername()
        );
        return issueTokenPair(saved, userAgent, ipAddress);
    }

    @Transactional
    public AuthResponse upgradeGuestAccount(
            String publicId, RegisterRequest request, String userAgent, String ipAddress) {
        User user = userRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));

        if (!user.isGuest()) {
            throw new IllegalArgumentException("This account is already a permanent member account.");
        }

        String normalizedEmail = request.email().trim().toLowerCase();
        String normalizedUsername = request.username().trim();

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("An account with this email already exists.");
        }
        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new DuplicateResourceException("This username is already taken.");
        }

        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setDisplayName(request.displayName().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setGuest(false);

        User saved = userRepository.save(user);
        refreshTokenRepository.revokeAllActiveByUserId(saved.getId(), OffsetDateTime.now());

        auditService.record(
                "GUEST_UPGRADED_TO_MEMBER",
                AuditSeverity.INFO,
                saved.getPublicId(),
                saved.getPublicId(),
                ipAddress,
                userAgent,
                "Guest session converted to permanent account @" + saved.getUsername()
        );

        return issueTokenPair(saved, userAgent, ipAddress);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUserProfile(String publicId) {
        User user = userRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("User profile not found."));
        return UserProfileResponse.from(user);
    }

    @Transactional
    public UserProfileResponse updateCurrentUserProfile(String publicId, UpdateProfileRequest request) {
        User user = userRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("User profile not found."));
        if (request.displayName() != null && !request.displayName().isBlank()) {
            user.setDisplayName(request.displayName().trim());
        }
        if (request.avatarUrl() != null) {
            user.setAvatarUrl(request.avatarUrl().isBlank() ? null : request.avatarUrl().trim());
        }
        return UserProfileResponse.from(userRepository.save(user));
    }

    private void recordFailedLoginAttempt(User user, String ipAddress, String userAgent) {
        int attempts = user.getFailedLoginAttempts() + 1;
        user.setFailedLoginAttempts(attempts);
        if (attempts >= maxFailedAttempts) {
            user.setLockedUntil(OffsetDateTime.now().plusMinutes(lockDurationMinutes));
            auditService.record(
                    "ACCOUNT_LOCKED",
                    AuditSeverity.CRITICAL,
                    user.getPublicId(),
                    user.getPublicId(),
                    ipAddress,
                    userAgent,
                    "Account locked for " + lockDurationMinutes + " minutes after " + attempts + " failed attempts"
            );
        } else {
            auditService.record(
                    "LOGIN_FAILED",
                    AuditSeverity.WARN,
                    user.getPublicId(),
                    user.getPublicId(),
                    ipAddress,
                    userAgent,
                    "Invalid password attempt #" + attempts + " for @" + user.getUsername()
            );
        }
        userRepository.save(user);
    }

    private AuthResponse issueTokenPair(User user, String userAgent, String ipAddress) {
        UserPrincipal principal = UserPrincipal.from(user);
        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        String rawRefreshToken = jwtTokenProvider.generateOpaqueRefreshToken();

        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(jwtTokenProvider.hashToken(rawRefreshToken));
        refreshToken.setExpiresAt(OffsetDateTime.now()
                .plus(jwtTokenProvider.getRefreshTokenExpirationMs(), ChronoUnit.MILLIS));
        refreshToken.setUserAgent(truncate(userAgent, 255));
        refreshToken.setIpAddress(truncate(ipAddress, 45));
        refreshTokenRepository.save(refreshToken);

        return AuthResponse.bearer(
                accessToken,
                rawRefreshToken,
                jwtTokenProvider.getAccessTokenExpirationSeconds(),
                UserProfileResponse.from(user)
        );
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLen ? value : value.substring(0, maxLen);
    }
}
