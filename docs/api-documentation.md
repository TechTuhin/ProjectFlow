# ProjectFlow API Documentation

Interactive OpenAPI / Swagger UI is served automatically by the backend at:
- `GET /api/v1/swagger-ui.html`
- `GET /api/v1/v3/api-docs`

All endpoints return a standard envelope:
```json
{
  "success": true,
  "message": "Success",
  "data": { },
  "timestamp": "2026-12-22T00:00:00Z"
}
```

## Authentication (`/api/v1/auth`)
- `POST /auth/register` — Register user (optionally creates an organization and assigns `ORGANIZATION_ADMIN`).
- `POST /auth/login` — Authenticate and receive JWT access token + opaque refresh token.
- `POST /auth/refresh` — Rotate refresh token (with family reuse detection).
- `POST /auth/logout` — Revoke active refresh token family.
- `GET /auth/verify-email?token=...` — Verify email address.
- `POST /auth/resend-verification` — Issue new verification link.
- `POST /auth/forgot-password` — Issue password reset link.
- `POST /auth/reset-password` — Complete password reset and revoke all sessions.

## Users (`/api/v1/users`)
- `GET /users/me` — Current user profile.
- `PUT /users/me` — Update name, job title, avatar URL, and `themePreference`.
- `PUT /users/me/password` — Change password.

## Organizations & Teams (`/api/v1/organizations`)
- `GET /organizations` / `POST /organizations`
- `GET /organizations/{orgId}` / `PUT /organizations/{orgId}`
- `GET|POST /organizations/{orgId}/members`
- `PATCH|DELETE /organizations/{orgId}/members/{userId}`
- `GET|POST /organizations/{orgId}/teams`
- `PUT|DELETE /organizations/{orgId}/teams/{teamId}`
- `POST /organizations/{orgId}/teams/{teamId}/members`
- `DELETE /organizations/{orgId}/teams/{teamId}/members/{userId}`

## Projects (`/api/v1`)
- `GET|POST /organizations/{orgId}/projects` (supports `status`, `search`, `archived`, `page`, `size`)
- `GET|PUT /projects/{projectId}`
- `PATCH /projects/{projectId}/archive?archived=true|false`
- `POST /projects/{projectId}/members` / `DELETE /projects/{projectId}/members/{userId}`
- `GET /projects/{projectId}/history`

## Tasks, Kanban, Subtasks, Comments, Attachments & Dependencies
- `GET|POST /projects/{projectId}/tasks`
- `GET /tasks/my`
- `GET|PUT|DELETE /tasks/{taskId}`
- `PATCH /tasks/{taskId}/move` — Move across Kanban columns & reorder (`{ status, position }`); auto-recalculates project progress.
- `POST /tasks/{taskId}/subtasks`, `PUT|DELETE /tasks/{taskId}/subtasks/{subtaskId}`
- `POST /tasks/{taskId}/comments` (supports `@email@domain.com` mentions)
- `POST /tasks/{taskId}/attachments` (`multipart/form-data`)
- `GET /tasks/{taskId}/attachments/{attachmentId}/download`
- `DELETE /tasks/{taskId}/attachments/{attachmentId}`
- `POST /tasks/{taskId}/dependencies` (with circular dependency detection)
- `DELETE /tasks/{taskId}/dependencies/{dependsOnTaskId}`
- `GET /tasks/{taskId}/history`

## Real-Time Chat (REST + WebSocket STOMP)
- REST:
  - `GET /organizations/{orgId}/chat/rooms`
  - `POST /organizations/{orgId}/chat/direct`
  - `POST /projects/{projectId}/chat`
  - `GET|POST /chat/rooms/{roomId}/messages`
  - `POST /chat/rooms/{roomId}/read`
  - `GET /organizations/{orgId}/chat/online`
- STOMP over SockJS endpoint: `/api/v1/ws` (send `Authorization: Bearer <token>` header in CONNECT frame)
  - Publish: `/app/rooms/{roomId}/send`, `/app/rooms/{roomId}/typing`, `/app/rooms/{roomId}/read`
  - Subscribe: `/topic/rooms/{roomId}`, `/topic/rooms/{roomId}/typing`, `/topic/rooms/{roomId}/read`

## Notifications (`/api/v1/notifications`)
- `GET /notifications?unreadOnly=false&page=0&size=25`
- `GET /notifications/unread-count`
- `PATCH /notifications/{id}/read`
- `PATCH /notifications/read-all`

## AI Assistant (`/api/v1`)
- `POST /organizations/{orgId}/ai/generate` (creates `PENDING_APPROVAL` record)
- `GET /organizations/{orgId}/ai/generations`
- `POST /ai/generations/{id}/approve` (`{ applyChanges: true }`)
- `POST /ai/generations/{id}/reject`

## Dashboards & Administration
- `GET /organizations/{orgId}/dashboard`
- `GET /admin/org/{orgId}/dashboard` (`ORGANIZATION_ADMIN` / `SUPER_ADMIN`)
- `GET /admin/org/{orgId}/audit-logs`
- `GET /admin/super/dashboard` (`SUPER_ADMIN`)
- `GET /admin/super/users` / `PATCH /admin/super/users/{userId}`
- `GET /admin/super/organizations` / `PATCH /admin/super/organizations/{orgId}/status`
- `GET /admin/super/audit-logs`
