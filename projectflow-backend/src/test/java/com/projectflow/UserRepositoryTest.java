package com.projectflow;

import com.projectflow.common.Enums.Role;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class UserRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void savesAndFindsUserCaseInsensitively() {
        User saved = userRepository.save(User.builder()
                .email("Taylor@ProjectFlow.dev")
                .passwordHash("encoded-hash")
                .fullName("Taylor Kim")
                .role(Role.PROJECT_MANAGER)
                .active(true)
                .build());

        assertThat(saved.getId()).isNotNull();
        assertThat(userRepository.existsByEmailIgnoreCase("taylor@projectflow.dev")).isTrue();
        assertThat(userRepository.findByEmailIgnoreCase("TAYLOR@PROJECTFLOW.DEV")).isPresent();
    }
}
