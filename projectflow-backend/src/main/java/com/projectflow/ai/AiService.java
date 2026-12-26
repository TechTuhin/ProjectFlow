package com.projectflow.ai;

import com.projectflow.ai.LlmClient.LlmResult;
import com.projectflow.audit.AuditService;
import com.projectflow.chat.ChatMessage;
import com.projectflow.chat.ChatService;
import com.projectflow.common.Enums.*;
import com.projectflow.common.PageResponse;
import com.projectflow.exception.ApiException;
import com.projectflow.organization.OrganizationAccessService;
import com.projectflow.project.Project;
import com.projectflow.project.ProjectService;
import com.projectflow.security.SecurityUtils;
import com.projectflow.task.*;
import jakarta.validation.constraints.NotNull;
import lombok.*;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AiService {

    private final AiGenerationRepository generationRepository;
    private final LlmClient llmClient;
    private final OrganizationAccessService orgAccessService;
    private final ProjectService projectService;
    private final TaskRepository taskRepository;
    private final SubtaskRepository subtaskRepository;
    private final ChatService chatService;
    private final AuditService auditService;

    @Transactional
    public AiGenerationResponse generate(UUID orgId, AiGenerateRequest request) {
        orgAccessService.requireMembership(orgId);

        StringBuilder context = new StringBuilder();
        if (request.getProjectId() != null) {
            Project project = projectService.findAndVerifyAccess(request.getProjectId());
            if (!project.getOrganizationId().equals(orgId)) {
                throw ApiException.badRequest("Project does not belong to this organization");
            }
            List<Task> tasks = taskRepository.findByProjectIdOrderByStatusAscPositionAscCreatedAtAsc(project.getId());
            long done = tasks.stream().filter(t -> t.getStatus() == TaskStatus.DONE).count();
            context.append("Project: ").append(project.getName())
                    .append(" (status=").append(project.getStatus())
                    .append(", progress=").append(project.getProgressPercent())
                    .append("%, tasks=").append(tasks.size())
                    .append(", done=").append(done)
                    .append(", deadline=").append(project.getDeadline())
                    .append(")\nDescription: ").append(project.getDescription() == null ? "N/A" : project.getDescription())
                    .append("\nTasks:\n");
            tasks.stream().limit(25).forEach(t ->
                    context.append("- [").append(t.getStatus()).append(" / ").append(t.getPriority()).append("] ").append(t.getTitle()).append("\n"));
        }

        if (request.getTaskId() != null) {
            Task task = taskRepository.findById(request.getTaskId())
                    .orElseThrow(() -> ApiException.notFound("Task not found"));
            if (!task.getOrganizationId().equals(orgId)) {
                throw ApiException.badRequest("Task does not belong to this organization");
            }
            context.append("Task: ").append(task.getTitle())
                    .append(" (status=").append(task.getStatus())
                    .append(", priority=").append(task.getPriority())
                    .append(", dueDate=").append(task.getDueDate())
                    .append(")\nDescription: ").append(task.getDescription() == null ? "N/A" : task.getDescription())
                    .append("\n");
        }

        if (request.getChatRoomId() != null && request.getFeatureType() == AiFeatureType.DISCUSSION_SUMMARY) {
            List<ChatMessage> msgs = chatService.getRecentMessagesForAi(request.getChatRoomId());
            context.append("Recent discussion:\n");
            msgs.stream().limit(30).forEach(m -> context.append("- ").append(m.getContent()).append("\n"));
        }

        if (request.getAdditionalInstructions() != null && !request.getAdditionalInstructions().isBlank()) {
            context.append("\nUser Instructions: ").append(request.getAdditionalInstructions().trim());
        }

        String systemPrompt = systemPromptFor(request.getFeatureType());
        boolean isGeneralChat = request.getFeatureType() == AiFeatureType.GENERAL_CHAT;
        String storedPrompt = isGeneralChat
                ? (request.getAdditionalInstructions() != null ? request.getAdditionalInstructions().trim() : "")
                : context.toString();

        LlmResult result;
        if (isGeneralChat) {
            String effectiveSystem = systemPrompt;
            if (!context.isEmpty()) {
                effectiveSystem = systemPrompt + "\n\nOptional Workspace Context:\n" + context;
            }
            List<Map<String, String>> turns = new ArrayList<>();
            if (request.getConversationHistory() != null) {
                request.getConversationHistory().stream()
                        .filter(t -> t != null && t.getContent() != null && !t.getContent().isBlank())
                        .skip(Math.max(0, request.getConversationHistory().size() - 16))
                        .forEach(t -> {
                            String role = "assistant".equalsIgnoreCase(t.getRole()) ? "assistant" : "user";
                            turns.add(Map.of("role", role, "content", t.getContent().trim()));
                        });
            }
            String userMessage = request.getAdditionalInstructions() != null && !request.getAdditionalInstructions().isBlank()
                    ? request.getAdditionalInstructions().trim()
                    : context.toString();
            turns.add(Map.of("role", "user", "content", userMessage));
            result = llmClient.chat(effectiveSystem, turns);
        } else {
            result = llmClient.generate(request.getFeatureType(), systemPrompt, context.toString());
        }

        AiGeneration gen = AiGeneration.builder()
                .organizationId(orgId)
                .projectId(request.getProjectId())
                .taskId(request.getTaskId())
                .requestedBy(SecurityUtils.currentUserId())
                .featureType(request.getFeatureType())
                .prompt(storedPrompt)
                .responseText(result.content())
                .structuredOutput(result.content())
                .status(isGeneralChat ? AiGenerationStatus.APPROVED : AiGenerationStatus.PENDING_APPROVAL)
                .modelUsed(result.modelUsed())
                .build();
        gen = generationRepository.save(gen);

        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "AI_GENERATION_CREATED", "AI_GENERATION", gen.getId(),
                "Generated " + gen.getFeatureType() + " using " + gen.getModelUsed(), null);

        return AiGenerationResponse.from(gen);
    }

    @Transactional(readOnly = true)
    public PageResponse<AiGenerationResponse> list(UUID orgId, Pageable pageable) {
        orgAccessService.requireMembership(orgId);
        return PageResponse.from(generationRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId, pageable)
                .map(AiGenerationResponse::from));
    }

    @Transactional
    public AiGenerationResponse approve(UUID generationId, boolean applyChanges) {
        AiGeneration gen = findAndVerifyAccess(generationId);
        if (gen.getStatus() != AiGenerationStatus.PENDING_APPROVAL) {
            throw ApiException.badRequest("Generation has already been reviewed (" + gen.getStatus() + ")");
        }

        final String responseText = gen.getResponseText();
        UUID actorId = SecurityUtils.currentUserId();
        boolean applied = false;

        if (applyChanges) {
            if (gen.getFeatureType() == AiFeatureType.TASK_DESCRIPTION && gen.getTaskId() != null) {
                taskRepository.findById(gen.getTaskId()).ifPresent(task -> {
                    task.setDescription(responseText);
                    taskRepository.save(task);
                });
                applied = true;
            } else if (gen.getFeatureType() == AiFeatureType.BREAK_INTO_SUBTASKS && gen.getTaskId() != null) {
                List<String> lines = Arrays.stream(responseText.split("\\R"))
                        .map(l -> l.replaceFirst("^[-*•0-9.)\\s]+", "").trim())
                        .filter(l -> !l.isBlank())
                        .limit(12)
                        .collect(Collectors.toList());
                int pos = (int) subtaskRepository.countByTaskId(gen.getTaskId());
                for (String title : lines) {
                    subtaskRepository.save(Subtask.builder()
                            .taskId(gen.getTaskId())
                            .title(title.length() > 200 ? title.substring(0, 200) : title)
                            .position(pos++)
                            .completed(false)
                            .build());
                }
                applied = !lines.isEmpty();
            } else if (gen.getFeatureType() == AiFeatureType.PRIORITY_SUGGESTION && gen.getTaskId() != null) {
                Priority suggested = parsePriority(responseText);
                if (suggested != null) {
                    taskRepository.findById(gen.getTaskId()).ifPresent(task -> {
                        task.setPriority(suggested);
                        taskRepository.save(task);
                    });
                    applied = true;
                }
            }
        }

        gen.setStatus(applied ? AiGenerationStatus.APPLIED : AiGenerationStatus.APPROVED);
        gen.setAppliedBy(actorId);
        gen.setAppliedAt(Instant.now());
        gen = generationRepository.save(gen);

        auditService.log(gen.getOrganizationId(), actorId, SecurityUtils.currentUser().getEmail(),
                applied ? "AI_GENERATION_APPLIED" : "AI_GENERATION_APPROVED",
                "AI_GENERATION", gen.getId(), "Reviewed AI suggestion (" + gen.getFeatureType() + ")", null);

        return AiGenerationResponse.from(gen);
    }

    @Transactional
    public AiGenerationResponse reject(UUID generationId) {
        AiGeneration gen = findAndVerifyAccess(generationId);
        if (gen.getStatus() != AiGenerationStatus.PENDING_APPROVAL) {
            throw ApiException.badRequest("Generation has already been reviewed");
        }
        gen.setStatus(AiGenerationStatus.REJECTED);
        gen.setAppliedBy(SecurityUtils.currentUserId());
        gen.setAppliedAt(Instant.now());
        gen = generationRepository.save(gen);
        return AiGenerationResponse.from(gen);
    }

    private AiGeneration findAndVerifyAccess(UUID id) {
        AiGeneration gen = generationRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("AI generation not found"));
        orgAccessService.requireMembership(gen.getOrganizationId());
        return gen;
    }

    private String systemPromptFor(AiFeatureType type) {
        return switch (type) {
            case GENERAL_CHAT -> "You are ProjectFlow AI, a versatile, helpful assistant inside the ProjectFlow workspace. "
                    + "Help the user with ANY question or task — coding, debugging, writing emails, drafting documents, "
                    + "planning, brainstorming, math, research, explanations, career help, and ProjectFlow workflows. "
                    + "Be clear, structured, accurate, and concise. When workspace context is included, use it accurately.";
            case TASK_DESCRIPTION -> "You are a senior software project manager. Write a crisp, actionable task description with objectives, steps, and acceptance criteria.";
            case BREAK_INTO_SUBTASKS -> "Return a concise bulleted list of 4 to 8 concrete subtasks, one per line starting with '- '.";
            case PROJECT_SUMMARY -> "Write a clear executive summary of the project status, progress, risks, and recommended next steps.";
            case WEEKLY_REPORT -> "Generate a structured weekly report covering highlights, progress metrics, upcoming priorities, and blockers.";
            case PRIORITY_SUGGESTION -> "Start the first line with exactly one of: LOW, MEDIUM, HIGH, CRITICAL. Then provide a brief rationale.";
            case DISCUSSION_SUMMARY -> "Summarize the team discussion into key decisions, open questions, and action items.";
        };
    }

    private Priority parsePriority(String text) {
        if (text == null) return null;
        String upper = text.trim().toUpperCase();
        if (upper.startsWith("CRITICAL")) return Priority.CRITICAL;
        if (upper.startsWith("HIGH")) return Priority.HIGH;
        if (upper.startsWith("MEDIUM")) return Priority.MEDIUM;
        if (upper.startsWith("LOW")) return Priority.LOW;
        return null;
    }

    // --- DTOs ---

    @Data
    public static class ChatTurn {
        private String role; // user | assistant
        private String content;
    }

    @Data
    public static class AiGenerateRequest {
        @NotNull(message = "Feature type is required")
        private AiFeatureType featureType;
        private UUID projectId;
        private UUID taskId;
        private UUID chatRoomId;
        private String additionalInstructions;
        private List<ChatTurn> conversationHistory;
    }

    @Data
    public static class AiApproveRequest {
        private boolean applyChanges = true;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AiGenerationResponse {
        private UUID id;
        private UUID organizationId;
        private UUID projectId;
        private UUID taskId;
        private UUID requestedBy;
        private AiFeatureType featureType;
        private String prompt;
        private String responseText;
        private AiGenerationStatus status;
        private String modelUsed;
        private Instant appliedAt;
        private Instant createdAt;

        public static AiGenerationResponse from(AiGeneration g) {
            return AiGenerationResponse.builder()
                    .id(g.getId())
                    .organizationId(g.getOrganizationId())
                    .projectId(g.getProjectId())
                    .taskId(g.getTaskId())
                    .requestedBy(g.getRequestedBy())
                    .featureType(g.getFeatureType())
                    .prompt(g.getFeatureType() == AiFeatureType.GENERAL_CHAT ? g.getPrompt() : null)
                    .responseText(g.getResponseText())
                    .status(g.getStatus())
                    .modelUsed(g.getModelUsed())
                    .appliedAt(g.getAppliedAt())
                    .createdAt(g.getCreatedAt())
                    .build();
        }
    }
}
