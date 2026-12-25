package com.projectflow.client;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProjectMeetingRepository extends JpaRepository<ProjectMeeting, UUID> {
    List<ProjectMeeting> findByClientUserIdOrderByScheduledAtAsc(UUID clientUserId);
    List<ProjectMeeting> findByProjectIdInOrderByScheduledAtAsc(List<UUID> projectIds);
}
