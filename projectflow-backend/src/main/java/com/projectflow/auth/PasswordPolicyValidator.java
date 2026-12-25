package com.projectflow.auth;

import com.projectflow.exception.ApiException;

import java.util.Set;

public final class PasswordPolicyValidator {

    private static final int MIN_LENGTH = 12;
    private static final int MAX_LENGTH = 128;

    private static final Set<String> COMMON_WEAK = Set.of(
            "password1234", "password12345", "password123456",
            "123456789012", "1234567890123", "qwerty123456",
            "admin1234567", "welcome12345", "letmein12345",
            "projectflow1", "projectflow123", "iloveyou1234"
    );

    private PasswordPolicyValidator() {}

    public static void validate(String password, String confirmPassword) {
        if (password == null || password.isBlank()) {
            throw ApiException.badRequest("Password is required");
        }
        if (password.length() < MIN_LENGTH || password.length() > MAX_LENGTH) {
            throw ApiException.badRequest("Password must be between 12 and 128 characters");
        }
        if (confirmPassword != null && !password.equals(confirmPassword)) {
            throw ApiException.badRequest("Password and confirmation password do not match");
        }
        String normalized = password.trim().toLowerCase();
        if (COMMON_WEAK.contains(normalized) || normalized.chars().distinct().count() <= 2) {
            throw ApiException.badRequest("Password is too common or predictable. Please choose a stronger passphrase.");
        }
    }

    public static void validateConfirmationRequired(String password, String confirmPassword) {
        if (confirmPassword == null || confirmPassword.isBlank()) {
            throw ApiException.badRequest("Password confirmation is required");
        }
        validate(password, confirmPassword);
    }
}
