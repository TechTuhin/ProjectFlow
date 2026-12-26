package com.projectflow.client;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MonthlyReportRepository extends JpaRepository<MonthlyReport, UUID> {
    List<MonthlyReport> findByProjectIdOrderByReportMonthDesc(UUID projectId);
    List<MonthlyReport> findByProjectIdInAndPublishedTrueOrderByReportMonthDesc(List<UUID> projectIds);
    Optional<MonthlyReport> findByProjectIdAndReportMonth(UUID projectId, String reportMonth);
}
