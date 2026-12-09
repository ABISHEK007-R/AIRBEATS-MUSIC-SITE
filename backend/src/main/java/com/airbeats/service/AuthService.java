package com.airbeats.service;

import com.airbeats.dto.request.LoginRequest;
import com.airbeats.dto.request.RefreshTokenRequest;
import com.airbeats.dto.request.RegisterRequest;
import com.airbeats.dto.response.AuthResponse;
import com.airbeats.dto.response.UserProfileResponse;
import com.airbeats.entity.RefreshToken;
import com.airbeats.entity.Role;
import com.airbeats.entity.RoleName;
import com.airbeats.entity.User;
import com.airbeats.exception.AccountLockedException;
import com.airbeats.exception.DuplicateResourceException;
import com.airbeats.exception.ResourceNotFoundException;
import com.airbeats.exception.UnauthorizedException;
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

import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final int maxFailedAttempts;
    private final int lockDurationMinutes;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtTokenProvider jwtTokenProvider,
            @Value("${app.security.max-failed-attempts:5}") int maxFailedAttempts,
            @Value("${app.security.lock-duration-minutes:15}") int lockDurationMinutes) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtTokenProvider = jwtTokenProvider;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockDurationMinutes = lockDurationMinutes;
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
        return issueTokenPair(saved, userAgent, ipAddress);
    }

    @Transactional(noRollbackFor = {BadCredentialsException.class, AccountLockedException.class})
    public AuthResponse login(LoginRequest request, String userAgent, String ipAddress) {
        String identifier = request.identifier().trim();
        User user = userRepository.findByEmailOrUsername(identifier)
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        if (user.isLocked()) {
            throw new AccountLockedException(
                    "Account is temporarily locked due to repeated failed login attempts. Please try again later.");
        }

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(identifier, request.password()));
        } catch (BadCredentialsException ex) {
            recordFailedLoginAttempt(user);
            throw ex;
        }

        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
        user.setLastLoginAt(OffsetDateTime.now());
        userRepository.save(user);

        return issueTokenPair(user, userAgent, ipAddress);
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthResponse refresh(RefreshTokenRequest request, String userAgent, String ipAddress) {
        String rawToken = request.refreshToken().trim();
        String tokenHash = jwtTokenProvider.hashToken(rawToken);

        RefreshToken stored = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token."));

        if (stored.isRevoked()) {
            // Replay/reuse detection: revoke all active sessions for this user immediately.
            refreshTokenRepository.revokeAllActiveByUserId(stored.getUser().getId(), OffsetDateTime.now());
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

        // Rotate refresh token: revoke the consumed token before issuing a fresh pair.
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

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUserProfile(String publicId) {
        User user = userRepository.findByPublicId(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("User profile not found."));
        return UserProfileResponse.from(user);
    }

    private void recordFailedLoginAttempt(User user) {
        int attempts = user.getFailedLoginAttempts() + 1;
        user.setFailedLoginAttempts(attempts);
        if (attempts >= maxFailedAttempts) {
            user.setLockedUntil(OffsetDateTime.now().plusMinutes(lockDurationMinutes));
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
