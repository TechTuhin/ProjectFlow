package com.projectflow.organization;

import com.projectflow.audit.AuditService;
import com.projectflow.exception.ApiException;
import com.projectflow.security.SecurityUtils;
import com.projectflow.user.User;
import com.projectflow.user.UserRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AnnouncementService {

    private final AnnouncementRepository announcementRepository;
    private final DepartmentRepository departmentRepository;
    private final TeamRepository teamRepository;
    private final OrganizationAccessService accessService;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<AnnouncementResponse> listAnnouncements(UUID orgId) {
        accessService.requireMembership(orgId);
        List<Announcement> list = announcementRepository.findByOrganizationIdAndArchivedFalseOrderByPublishedAtDesc(orgId);
        Map<UUID, User> authors = userRepository.findAllById(
                        list.stream().map(Announcement::getCreatedBy).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(User::getId, Function.identity()));
        return list.stream().map(a -> toResponse(a, authors.get(a.getCreatedBy()))).toList();
    }

    @Transactional
    public AnnouncementResponse createAnnouncement(UUID orgId, AnnouncementRequest req) {
        accessService.requireOrgAdmin(orgId);
        accessService.requireActiveOrganization(orgId);
        String audience = (req.getAudience() == null || req.getAudience().isBlank()) ? "ALL" : req.getAudience().trim().toUpperCase();
        if (!Set.of("ALL", "DEPARTMENT", "TEAM").contains(audience)) {
            throw ApiException.badRequest("Audience must be ALL, DEPARTMENT, or TEAM");
        }
        if ("DEPARTMENT".equals(audience) && req.getDepartmentId() != null) {
            Department dept = departmentRepository.findById(req.getDepartmentId())
                    .orElseThrow(() -> ApiException.notFound("Department not found"));
            if (!dept.getOrganizationId().equals(orgId)) {
                throw ApiException.forbidden("Department does not belong to this organization");
            }
        }
        if ("TEAM".equals(audience) && req.getTeamId() != null) {
            Team team = teamRepository.findById(req.getTeamId())
                    .orElseThrow(() -> ApiException.notFound("Team not found"));
            if (!team.getOrganizationId().equals(orgId)) {
                throw ApiException.forbidden("Team does not belong to this organization");
            }
        }
        Announcement a = announcementRepository.save(Announcement.builder()
                .organizationId(orgId)
                .title(req.getTitle().trim())
                .content(req.getContent().trim())
                .audience(audience)
                .departmentId(req.getDepartmentId())
                .teamId(req.getTeamId())
                .publishedAt(Instant.now())
                .createdBy(SecurityUtils.currentUserId())
                .build());
        auditService.log(orgId, SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ANNOUNCEMENT_PUBLISHED", "ANNOUNCEMENT", a.getId(), "Published: " + a.getTitle(), null);
        User author = userRepository.findById(a.getCreatedBy()).orElse(null);
        return toResponse(a, author);
    }

    @Transactional
    public void archiveAnnouncement(UUID announcementId) {
        Announcement a = announcementRepository.findById(announcementId)
                .orElseThrow(() -> ApiException.notFound("Announcement not found"));
        accessService.requireOrgAdmin(a.getOrganizationId());
        a.setArchived(true);
        announcementRepository.save(a);
        auditService.log(a.getOrganizationId(), SecurityUtils.currentUserId(), SecurityUtils.currentUser().getEmail(),
                "ANNOUNCEMENT_ARCHIVED", "ANNOUNCEMENT", a.getId(), "Archived: " + a.getTitle(), null);
    }

    private AnnouncementResponse toResponse(Announcement a, User author) {
        return AnnouncementResponse.builder()
                .id(a.getId())
                .organizationId(a.getOrganizationId())
                .title(a.getTitle())
                .content(a.getContent())
                .audience(a.getAudience())
                .departmentId(a.getDepartmentId())
                .teamId(a.getTeamId())
                .authorName(author != null ? author.getFullName() : "Admin")
                .publishedAt(a.getPublishedAt())
                .createdAt(a.getCreatedAt())
                .build();
    }

    @Data
    public static class AnnouncementRequest {
        @NotBlank(message = "Title is required")
        @Size(max = 200)
        private String title;

        @NotBlank(message = "Content is required")
        @Size(max = 4000)
        private String content;

        private String audience = "ALL";
        private UUID departmentId;
        private UUID teamId;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AnnouncementResponse {
        private UUID id;
        private UUID organizationId;
        private String title;
        private String content;
        private String audience;
        private UUID departmentId;
        private UUID teamId;
        private String authorName;
        private Instant publishedAt;
        private Instant createdAt;
    }
}
