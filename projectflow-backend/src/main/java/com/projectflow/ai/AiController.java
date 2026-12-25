package com.projectflow.ai;

import com.projectflow.ai.AiService.*;
import com.projectflow.common.ApiResponse;
import com.projectflow.common.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequiredArgsConstructor
@Tag(name = "AI Assistant", description = "Backend-controlled LLM suggestions with mandatory user approval")
public class AiController {

    private final AiService aiService;

    @PostMapping("/organizations/{orgId}/ai/generate")
    @Operation(summary = "Generate an AI draft (stored as PENDING_APPROVAL)")
    public ResponseEntity<ApiResponse<AiGenerationResponse>> generate(
            @PathVariable UUID orgId, @Valid @RequestBody AiGenerateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("AI draft generated for review", aiService.generate(orgId, request)));
    }

    @GetMapping("/organizations/{orgId}/ai/generations")
    @Operation(summary = "List AI generation history for an organization")
    public ApiResponse<PageResponse<AiGenerationResponse>> list(
            @PathVariable UUID orgId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(aiService.list(orgId, PageRequest.of(page, Math.min(size, 100))));
    }

    @PostMapping("/ai/generations/{id}/approve")
    @Operation(summary = "Approve and optionally apply an AI-generated suggestion")
    public ApiResponse<AiGenerationResponse> approve(
            @PathVariable UUID id, @RequestBody(required = false) AiApproveRequest request) {
        boolean apply = request == null || request.isApplyChanges();
        return ApiResponse.ok("AI suggestion approved", aiService.approve(id, apply));
    }

    @PostMapping("/ai/generations/{id}/reject")
    @Operation(summary = "Reject an AI-generated suggestion without applying changes")
    public ApiResponse<AiGenerationResponse> reject(@PathVariable UUID id) {
        return ApiResponse.ok("AI suggestion rejected", aiService.reject(id));
    }
}
