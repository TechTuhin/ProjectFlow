package com.projectflow.common;

import com.projectflow.common.MaintenanceModeService.SystemStatusResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/system")
@RequiredArgsConstructor
@Tag(name = "System Status", description = "Public platform health and maintenance mode status")
public class SystemStatusController {

    private final MaintenanceModeService maintenanceModeService;

    @GetMapping("/status")
    @Operation(summary = "Check whether ProjectFlow is currently in maintenance mode")
    public ApiResponse<SystemStatusResponse> status() {
        return ApiResponse.ok(maintenanceModeService.getStatus());
    }
}
