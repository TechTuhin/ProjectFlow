package com.projectflow.user;

import com.projectflow.common.ApiResponse;
import com.projectflow.user.UserDtos.ChangePasswordRequest;
import com.projectflow.user.UserDtos.UpdateProfileRequest;
import com.projectflow.user.UserDtos.UserResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@Tag(name = "Users", description = "Current user profile and settings")
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    @Operation(summary = "Get current authenticated user profile")
    public ApiResponse<UserResponse> getMe() {
        return ApiResponse.ok(userService.getCurrentProfile());
    }

    @PutMapping("/me")
    @Operation(summary = "Update current user profile and theme preference")
    public ApiResponse<UserResponse> updateMe(@Valid @RequestBody UpdateProfileRequest request) {
        return ApiResponse.ok("Profile updated", userService.updateProfile(request));
    }

    @PutMapping("/me/password")
    @Operation(summary = "Change current user password")
    public ApiResponse<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(request);
        return ApiResponse.message("Password changed successfully");
    }
}
