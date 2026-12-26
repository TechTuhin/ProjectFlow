# ProjectFlow System Architecture

## 1. Three-Portal Multi-Tenant Architecture

ProjectFlow uses a layered modular monolith backend (**Java 17 + Spring Boot 3.4**) paired with a **React 18 + Vite** frontend and **PostgreSQL 17.7 (AWS RDS)** database. All tenant data is isolated by `organization_id` and enforced on the backend via `OrganizationAccessService`, Spring Security, and JWT authentication.

```mermaid
flowchart TB
    SA["SUPER ADMIN PORTAL\nPlatform control · Org approvals · Client access approvals · Audit logs"]
    subgraph ORGS["Multi-Tenant Organizations"]
        direction LR
        ORGA["Organization A\nOrg Admin · CEO (1) · PMs · Employees"]
        ORGB["Organization B\nOrg Admin · CEO (1) · PMs · Employees"]
    end
    CP["CLIENT PORTAL\nFirst-time Super Admin approval -> Multiple org connections -> Authorized projects & monthly reports"]

    SA --> ORGA
    SA --> ORGB
    ORGA <--> CP
    ORGB <--> CP
```

## 2. Deployment Architecture (AWS EC2 + RDS + Vercel)

```mermaid
flowchart LR
    Browser["React 18 + Vite SPA\n(Vercel or Nginx)"] -->|REST JSON + Bearer JWT| Nginx["Nginx Reverse Proxy\n(nginx/nginx.prod.conf)"]
    Browser -->|WebSocket / STOMP + SockJS| Nginx
    Nginx -->|Internal HTTP :8080| API["Spring Boot 3.4 API\n(AWS EC2 Docker · Java 17)"]
    API -->|JDBC SSL + Flyway V1-V10| RDS[("PostgreSQL 17.7\n(AWS RDS)")]
    API -->|FileStorageService| S3["AWS S3 / Persistent Volume"]
    API -->|EmailService| Brevo["Brevo REST API v3 / SES"]
    API -->|Server-side LlmClient| LLM["OpenAI-Compatible LLM API"]
    API -->|JSON stdout logs| CW["AWS CloudWatch"]
```

## 3. Workflow E — Client Connects With Multiple Organizations

```mermaid
flowchart TD
    A["Client Registers via /client-portal/register"] --> B["Super Admin Approves Client Profile"]
    B --> C["Approved Client Logs In"]
    C --> D["Browse Organizations & Select One"]
    D --> E["Request Connection (POST /api/v1/client/connections)"]
    E --> F{"Organization Admin Reviews"}
    F -->|Approve| G["Connection Approved"]
    F -->|Reject| H["Connection Rejected"]
    G --> I["Client Submits Project Request"]
    I --> J{"Organization Reviews Project"}
    J -->|Accept| K["Project Created / Activated"]
    J -->|Reject or Changes| L["Client Notified"]
```

## 4. Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : joins
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : contains
    USERS ||--o| CLIENT_PROFILES : has
    CLIENT_PROFILES ||--o{ CLIENT_ORGANIZATION_ACCESS : connects
    ORGANIZATIONS ||--o{ CLIENT_ORGANIZATION_ACCESS : receives
    ORGANIZATIONS ||--o{ PROJECTS : owns
    CLIENT_PROFILES ||--o{ PROJECTS : requests
    PROJECTS ||--o{ MONTHLY_REPORTS : reports
    PROJECTS ||--o{ PROJECT_REVIEWS : reviewed
    PROJECTS ||--o{ PROJECT_MEMBERS : assigns
    USERS ||--o{ PROJECT_MEMBERS : participates
    PROJECTS ||--o{ TASKS : contains
    USERS ||--o{ TASKS : assigned
```

## 5. RBAC & Tenant Isolation Matrix

| Role | Scope | Key Capabilities |
|---|---|---|
| `SUPER_ADMIN` | Platform | Approve/suspend organizations & client accounts, platform analytics, system settings, global audit logs (no automatic access to private files/chats) |
| `ORGANIZATION_ADMIN` | Organization | Manage workspace settings, departments, teams, invitations, employee join requests, client connections |
| `CEO` | Organization (exactly 1 per org) | Executive oversight, reports, analytics, review & approve employee join requests (`CEO` / `PM` / `Employee` / `Client / Marketing Manager`) |
| `PROJECT_MANAGER` | Organization / Project | Create projects, assign tasks & milestones, review submissions, publish monthly reports |
| `MARKETING_MANAGER` | Organization | Client coordination and marketing management (Client Dashboard) |
| `EMPLOYEE` / `TEAM_MEMBER` | Organization / Project | Work on assigned projects/tasks, submit deliverables, request to join active organizations |
| `CLIENT` | Multi-Org (approved only) | First-time Super Admin approval → connect with multiple approved organizations → submit project requests → track progress & monthly reports |

## 6. Security Design

1. **JWT Access & Rotating Refresh Tokens**: Short-lived HMAC-SHA256 access JWT + SHA-256 hashed refresh tokens with reuse detection (`family_id` revocation).
2. **Passwords & Email Confirmation**: BCrypt (strength 12), 12+ character policy, email verification required before activating new organizations.
3. **Rate Limiting & CORS**: Per-IP sliding window (`RateLimitFilter`), wildcard-safe `setAllowedOriginPatterns` for Vercel + AWS, `SameSite=None` + `Secure` cookies in production.
4. **File Safety & Audit Trail**: Strict extension allowlist, size limit (`10MB` / `12MB` Nginx), path traversal defense, immutable `audit_logs`.
