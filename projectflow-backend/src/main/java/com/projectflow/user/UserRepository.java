package com.projectflow.user;

import com.projectflow.common.Enums.Role;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByUsernameIgnoreCaseAndIdNot(String username, UUID id);
    Optional<User> findByEmailVerificationTokenHash(String tokenHash);
    Optional<User> findByPasswordResetTokenHash(String tokenHash);
    long countByRole(Role role);
    long countByActiveTrue();
    Page<User> findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCase(String name, String email, Pageable pageable);
}
