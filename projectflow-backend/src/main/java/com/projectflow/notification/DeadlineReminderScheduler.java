package com.projectflow.notification;

import com.projectflow.common.Enums.NotificationType;
import com.projectflow.common.Enums.TaskStatus;
import com.projectflow.config.AppProperties;
import com.projectflow.task.Task;
import com.projectflow.task.TaskRepository;
import com.projectflow.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "app.reminders.enabled", havingValue = "true", matchIfMissing = true)
public class DeadlineReminderScheduler {

    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final EmailService emailService;
    private final AppProperties appProperties;

    @Scheduled(cron = "${app.reminders.cron:0 0 8 * * *}")
    public void sendUpcomingDeadlineReminders() {
        LocalDate today = LocalDate.now();
        LocalDate soon = today.plusDays(2);
        List<Task> dueSoon = taskRepository.findByDueDateBetweenAndStatusNot(today, soon, TaskStatus.DONE);
        log.info("Deadline reminder job found {} tasks due between {} and {}", dueSoon.size(), today, soon);

        for (Task task : dueSoon) {
            if (task.getAssigneeId() == null) continue;
            userRepository.findById(task.getAssigneeId()).ifPresent(user -> {
                String link = appProperties.getFrontendUrl() + "/tasks/" + task.getId();
                notificationService.notify(task.getOrganizationId(), user.getId(), null,
                        NotificationType.DEADLINE_REMINDER,
                        "Upcoming deadline: " + task.getTitle(),
                        "Task is due on " + task.getDueDate(),
                        "TASK", task.getId());
                emailService.sendDeadlineReminderEmail(user.getEmail(), user.getFullName(),
                        task.getTitle(), task.getDueDate().toString(), link);
            });
        }
    }
}
