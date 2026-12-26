package com.projectflow.common;

import com.projectflow.admin.PlatformSetting;
import com.projectflow.admin.PlatformSettingRepository;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

@Slf4j
@Service
@RequiredArgsConstructor
public class MaintenanceModeService {

    private static final long CACHE_TTL_MS = 2_000L;

    private final PlatformSettingRepository settingRepository;
    private final AtomicReference<CachedStatus> cache = new AtomicReference<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SystemStatusResponse {
        private boolean maintenanceMode;
        private boolean allowPublicRegistration;
        private String platformSupportEmail;
    }

    private record CachedStatus(SystemStatusResponse status, long expiresAtMs) {}

    public SystemStatusResponse getStatus() {
        long now = System.currentTimeMillis();
        CachedStatus cached = cache.get();
        if (cached != null && now < cached.expiresAtMs()) {
            return cached.status();
        }
        SystemStatusResponse loaded = loadFromDb();
        cache.set(new CachedStatus(loaded, now + CACHE_TTL_MS));
        return loaded;
    }

    public boolean isMaintenanceModeEnabled() {
        return getStatus().isMaintenanceMode();
    }

    public void invalidateCache() {
        cache.set(null);
    }

    private SystemStatusResponse loadFromDb() {
        try {
            boolean maint = settingRepository.findBySettingKey("maintenance_mode")
                    .map(PlatformSetting::getSettingValue)
                    .map(Boolean::parseBoolean)
                    .orElse(false);
            boolean allowReg = settingRepository.findBySettingKey("allow_public_registration")
                    .map(PlatformSetting::getSettingValue)
                    .map(Boolean::parseBoolean)
                    .orElse(true);
            String supportEmail = settingRepository.findBySettingKey("platform_support_email")
                    .map(PlatformSetting::getSettingValue)
                    .orElse("support@projectflow.local");
            return SystemStatusResponse.builder()
                    .maintenanceMode(maint)
                    .allowPublicRegistration(allowReg)
                    .platformSupportEmail(supportEmail)
                    .build();
        } catch (Exception ex) {
            log.warn("Could not read platform_settings for maintenance check: {}", ex.getMessage());
            return SystemStatusResponse.builder()
                    .maintenanceMode(false)
                    .allowPublicRegistration(true)
                    .platformSupportEmail("support@projectflow.local")
                    .build();
        }
    }

    public Map<String, Object> maintenancePayload() {
        SystemStatusResponse s = getStatus();
        return Map.of(
                "maintenanceMode", true,
                "supportEmail", s.getPlatformSupportEmail() == null ? "support@projectflow.local" : s.getPlatformSupportEmail(),
                "timestamp", Instant.now().toString()
        );
    }
}
