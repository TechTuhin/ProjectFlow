package com.projectflow.config;

import com.projectflow.common.Enums.Role;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties appProperties;

    @Override
    public void run(String... args) {
        String email = appProperties.getBootstrap().getSuperAdminEmail();
        String password = appProperties.getBootstrap().getSuperAdminPassword();
        if (!StringUtils.hasText(email) || !StringUtils.hasText(password)) {
            return;
        }
        String normalized = email.trim().toLowerCase();
        if (!userRepository.existsByEmailIgnoreCase(normalized)) {
            User admin = User.builder()
                    .email(normalized)
                    .passwordHash(passwordEncoder.encode(password))
                    .fullName("Platform Super Admin")
                    .role(Role.SUPER_ADMIN)
                    .active(true)
                    .emailVerified(true)
                    .build();
            userRepository.save(admin);
            log.info("Bootstrapped SUPER_ADMIN account from environment configuration: {}", normalized);
        }
    }
}
