package com.projectflow.user;

import com.projectflow.audit.AuditService;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.UserDtos.ChangePasswordRequest;
import com.projectflow.user.UserDtos.UpdateProfileRequest;
import com.projectflow.user.UserDtos.UserResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public UserResponse getCurrentProfile() {
        return UserResponse.from(findEntity(SecurityUtils.currentUserId()));
    }

    @Transactional
    public UserResponse updateProfile(UpdateProfileRequest request) {
        User user = findEntity(SecurityUtils.currentUserId());
        user.setFullName(request.getFullName().trim());
        user.setJobTitle(request.getJobTitle());
        user.setAvatarUrl(request.getAvatarUrl());
        if (request.getThemePreference() != null) {
            user.setThemePreference(request.getThemePreference());
        }
        User saved = userRepository.save(user);
        auditService.log(null, saved.getId(), saved.getEmail(),
                "PROFILE_UPDATED", "USER", saved.getId(), "User updated profile settings", null);
        return UserResponse.from(saved);
    }

    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        User user = findEntity(SecurityUtils.currentUserId());
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        auditService.log(null, user.getId(), user.getEmail(),
                "PASSWORD_CHANGED", "USER", user.getId(), "User changed password", null);
    }

    @Transactional(readOnly = true)
    public User findEntity(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found"));
    }
}
