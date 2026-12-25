package com.projectflow.common;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.projectflow.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
@RequiredArgsConstructor
public class RateLimitFilter extends OncePerRequestFilter {

    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if (!appProperties.getRateLimit().isEnabled()) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        boolean isAuthPath = path.contains("/auth/login")
                || path.contains("/auth/register")
                || path.contains("/auth/verify-email")
                || path.contains("/auth/resend-verification")
                || path.contains("/auth/forgot-password")
                || path.contains("/auth/reset-password")
                || path.contains("/auth/invitations/preview")
                || path.contains("/auth/google");

        int limit = isAuthPath
                ? appProperties.getRateLimit().getAuthRequestsPerMinute()
                : appProperties.getRateLimit().getRequestsPerMinute();

        String clientKey = extractClientIp(request) + ":" + (isAuthPath ? "auth" : "api");
        long currentMinute = Instant.now().getEpochSecond() / 60;

        WindowCounter counter = counters.compute(clientKey, (k, existing) -> {
            if (existing == null || existing.minuteWindow != currentMinute) {
                return new WindowCounter(currentMinute, new AtomicInteger(1));
            }
            existing.count.incrementAndGet();
            return existing;
        });

        // Opportunistic cleanup to keep memory bounded
        if (counters.size() > 5000) {
            counters.entrySet().removeIf(e -> e.getValue().minuteWindow < currentMinute - 2);
        }

        if (counter.count.get() > limit) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(response.getWriter(),
                    ApiResponse.error("Rate limit exceeded. Please wait a moment and try again."));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private record WindowCounter(long minuteWindow, AtomicInteger count) {}
}
