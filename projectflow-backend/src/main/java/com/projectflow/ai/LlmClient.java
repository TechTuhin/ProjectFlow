package com.projectflow.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.common.Enums.AiFeatureType;
import com.projectflow.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
@RequiredArgsConstructor
public class LlmClient {

    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;

    public record LlmResult(String content, String modelUsed) {}

    public LlmResult generate(AiFeatureType featureType, String systemPrompt, String userPrompt) {
        String apiKey = appProperties.getAi().getApiKey();
        if (!StringUtils.hasText(apiKey)) {
            return new LlmResult(buildLocalFallback(featureType, userPrompt), "template-fallback (set AI_API_KEY)");
        }

        try {
            HttpClient client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(appProperties.getAi().getTimeoutSeconds()))
                    .build();

            Map<String, Object> body = Map.of(
                    "model", appProperties.getAi().getModel(),
                    "temperature", 0.3,
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", userPrompt)
                    )
            );

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(appProperties.getAi().getApiUrl()))
                    .timeout(Duration.ofSeconds(appProperties.getAi().getTimeoutSeconds()))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(response.body());
                String content = root.path("choices").path(0).path("message").path("content").asText("");
                if (StringUtils.hasText(content)) {
                    return new LlmResult(content.trim(), appProperties.getAi().getModel());
                }
            }
            log.warn("LLM API returned status {} - falling back to structured template", response.statusCode());
        } catch (Exception ex) {
            log.warn("LLM API request failed: {} - using structured template fallback", ex.getMessage());
        }
        return new LlmResult(buildLocalFallback(featureType, userPrompt), "template-fallback (API unreachable)");
    }

    private String buildLocalFallback(AiFeatureType type, String context) {
        return switch (type) {
            case TASK_DESCRIPTION -> """
                    Objective:
                    Deliver the requested task cleanly with clear acceptance criteria and tests.

                    Scope & Implementation Steps:
                    - Confirm requirements and API/UI contract.
                    - Implement core functionality following ProjectFlow conventions.
                    - Add validation, error handling, and unit/integration tests.
                    - Update relevant documentation and verify in review.

                    Context Snapshot:
                    """ + trim(context, 400);
            case BREAK_INTO_SUBTASKS -> """
                    - Define acceptance criteria and technical design
                    - Implement core backend/API or schema updates
                    - Build and connect responsive frontend UI
                    - Add automated tests and edge-case validation
                    - Review, verify, and update documentation""";
            case PROJECT_SUMMARY -> "Project Summary (draft):\n"
                    + "Key metrics and active work items have been reviewed. Prioritize blocked or overdue tasks first, keep status updates current on the Kanban board, and review upcoming deadlines.\n\nSource Context:\n"
                    + trim(context, 600);
            case WEEKLY_REPORT -> "Weekly Status Report (draft):\n"
                    + "1. Progress Overview: Review completed vs. pending tasks below.\n"
                    + "2. Priorities for Next Week: Advance IN_PROGRESS and IN_REVIEW items toward completion.\n"
                    + "3. Risks & Blockers: Confirm dependencies and approaching due dates.\n\nSource Context:\n"
                    + trim(context, 600);
            case PRIORITY_SUGGESTION -> "HIGH\nRationale: Based on scope, deadline proximity, and operational impact, prioritizing this item early reduces delivery risk.";
            case DISCUSSION_SUMMARY -> "Discussion Summary (draft):\n"
                    + "- Main topics were reviewed from recent messages.\n"
                    + "- Confirm owners and due dates for open action items.\n\nSource Excerpt:\n"
                    + trim(context, 600);
        };
    }

    private String trim(String text, int max) {
        if (text == null) return "";
        return text.length() <= max ? text : text.substring(0, max) + "...";
    }
}
