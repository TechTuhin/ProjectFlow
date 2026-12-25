package com.projectflow;

import com.projectflow.common.Enums.Role;
import com.projectflow.config.AppProperties;
import com.projectflow.security.CustomUserDetails;
import com.projectflow.security.JwtTokenProvider;
import com.projectflow.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class JwtTokenProviderTest {

    private JwtTokenProvider jwtTokenProvider;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties();
        props.getJwt().setSecret("unit-test-secret-key-at-least-64-bytes-long-for-hs256-validation-ok");
        props.getJwt().setAccessTokenExpirationMs(60_000L);
        jwtTokenProvider = new JwtTokenProvider(props);
    }

    @Test
    void generatesAndValidatesAccessToken() {
        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .id(userId)
                .email("alex@projectflow.dev")
                .passwordHash("hashed")
                .fullName("Alex Rivera")
                .role(Role.ORGANIZATION_ADMIN)
                .active(true)
                .build();

        String token = jwtTokenProvider.generateAccessToken(new CustomUserDetails(user));
        assertThat(jwtTokenProvider.validateToken(token)).isTrue();
        assertThat(jwtTokenProvider.getUserIdFromToken(token)).isEqualTo(userId);
    }

    @Test
    void rejectsTamperedToken() {
        assertThat(jwtTokenProvider.validateToken("not.a.valid.jwt")).isFalse();
    }
}
