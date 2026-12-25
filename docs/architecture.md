# ProjectFlow System Architecture

## Overview

ProjectFlow uses a layered, modular monolith backend (Spring Boot 3.4) paired with a React 18 SPA frontend and PostgreSQL 17 database. All tenant data is isolated at the organization level (`organization_id`) and validated on every request via `OrganizationAccessService`.

```mermaid
flowchart LR
    Browser["React 18 SPA (Vercel / Nginx)"] -->|REST JSON + Bearer JWT| API["Spring Boot 3.4 API (EC2 Docker)"]
    Browser -->|WebSocket / STOMP + SockJS| API
    API -->|JPA / Flyway| RDS[("PostgreSQL 17 (AWS RDS)")]
    API -->|FileStorageService| S3["AWS S3 / Local Storage"]
    API -->|EmailService| SES["AWS SES / Log Fallback"]
    API -->|Server-side LlmClient| LLM["OpenAI-Compatible LLM API"]
    API -->|Structured JSON Logs| CW["AWS CloudWatch"]
```

## Backend Layering

Every domain module under `com.projectflow.*` follows clean separation of concerns:
- **Controller layer**: Input validation (`@Valid`), OpenAPI annotations, returns `ApiResponse<T>` / `PageResponse<T>`. Never exposes JPA entities.
- **Service layer**: `@Transactional` business logic, multi-tenant authorization checks, audit logging, notification dispatch.
- **Repository layer**: Spring Data JPA repositories with scoped queries.
- **Entity layer**: UUID-keyed JPA entities mapped strictly to Flyway migrations.
- **DTO layer**: Explicit request/response records and classes.

## Security Design

1. **JWT Access Tokens**: Short-lived (15 min default) HMAC-SHA256 tokens signed with `JWT_SECRET`.
2. **Refresh Token Rotation & Reuse Detection**: Opaque random refresh tokens are stored strictly as SHA-256 hashes (`refresh_tokens.token_hash`). Rotating issues a new token in the same `family_id`. Presenting a previously revoked token triggers immediate revocation of the entire token family and writes a `REFRESH_TOKEN_REUSE_DETECTED` audit entry.
3. **RBAC & Tenant Isolation**: Four roles (`SUPER_ADMIN`, `ORGANIZATION_ADMIN`, `PROJECT_MANAGER`, `TEAM_MEMBER`). Global super-admin routes require `ROLE_SUPER_ADMIN`. Organization resources enforce membership and role checks via `OrganizationAccessService`.
4. **Password Security**: BCrypt (strength 12).
5. **Rate Limiting**: In-memory per-IP sliding minute window (`RateLimitFilter`), stricter on auth endpoints.
6. **File Upload Safety**: Blocks executable/script extensions, sanitizes paths against traversal, enforces Spring multipart limits.
7. **Server-Side AI Integration**: LLM API keys stay strictly on the backend (`AI_API_KEY`). All generations start in `PENDING_APPROVAL` and only mutate tasks/subtasks when explicitly approved via `/ai/generations/{id}/approve`.
8. **Audit Trail**: Every sensitive operation, admin mutation, project update, and task change logs to `audit_logs`.

## Local vs. Production Adapters

| Capability | Local / Dev Default | Production (AWS) |
|---|---|---|
| Storage | `STORAGE_PROVIDER=local` (`LocalFileStorageService`) | `STORAGE_PROVIDER=s3` (`S3FileStorageService`) |
| Email | `EMAIL_PROVIDER=log` (`LogEmailService`) | `EMAIL_PROVIDER=ses` (`SesEmailService`) |
| AI | `AI_API_KEY` empty -> deterministic draft fallback labeled `template-fallback` | Set `AI_API_KEY` & `AI_API_URL` for live LLM |
| Logging | Readable console logs | JSON structured logs (`application-prod.yml`) for CloudWatch |
