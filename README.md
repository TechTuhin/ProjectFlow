# ProjectFlow — Full-Stack Multi-Tenant SaaS Project Management Platform

ProjectFlow is a production-oriented multi-tenant SaaS project management platform supporting multiple organizations, teams, external clients, role-based access control (RBAC), Kanban boards, real-time STOMP WebSocket messaging, email notifications, analytics dashboards, audit logging, and an approval-gated AI assistant.

---

## Architecture & Tech Stack

- **Frontend (`projectflow-frontend/`)**: React 18 (JavaScript), Vite, Bootstrap 5, React Router, Axios (with automatic refresh-token rotation & credentials), Context API, Recharts, React Hook Form, Three.js / React Three Fiber / Drei, Framer Motion, GSAP, `@stomp/stompjs` + `sockjs-client`, Vitest & React Testing Library.
- **Backend (`projectflow-backend/`)**: Java 17 (compiled with `<release>17</release>`), Spring Boot 3.4, Spring Security, Spring Data JPA / Hibernate, Maven, JWT (`jjwt`), Spring WebSocket + STOMP, OpenAPI/Swagger (`springdoc`), AWS SDK v2 (S3 & SES), JUnit 5 & Mockito.
- **Database (`database/`)**: PostgreSQL 17, Flyway migrations (`V1__init_schema.sql`, `V2__three_registration_systems.sql`), normalized UUID schema.
- **Cloud & DevOps**: Docker multi-stage builds, `docker-compose.yml`, Nginx SPA reverse proxy, GitHub Actions CI/CD, Vercel config (`vercel.json`), AWS EC2 / RDS / S3 / SES / CloudWatch structured logging.

## Project Structure

```text
ProjectFlow/
├── projectflow-frontend/   # React 18 + Vite + Bootstrap 5 SPA
├── projectflow-backend/    # Spring Boot 3.4 REST + WebSocket/STOMP API
├── database/
│   ├── migrations/         # Mirrored Flyway PostgreSQL schema migrations (V1, V2)
│   └── er-diagram/         # Mermaid ER diagram (projectflow-er.md)
├── docs/
│   ├── architecture.md     # System architecture & security design
│   ├── api-documentation.md# REST & WebSocket endpoint reference
│   └── deployment.md       # Local, Docker, AWS & Vercel deployment guide
├── .github/workflows/      # GitHub Actions CI/CD pipeline
├── docker-compose.yml      # Local full-stack container orchestration
└── README.md
```

---

## 1. Registration System Overview

ProjectFlow implements **three independent registration workflows** powered by one centralized Spring Security + JWT + PostgreSQL authentication architecture at `/register`:

1. **Organization Registration** — Companies create a dedicated tenant workspace and initial `ORGANIZATION_ADMIN` account.
2. **User Registration** — Employees and internal team members join an existing organization using a single-use, expiring, admin-issued invitation code or link.
3. **Client Registration** — External clients register a `CLIENT` account, optionally link with a client invitation, or request connection approval from an organization. Clients can only access projects explicitly shared with them.

Public registration **never** grants `SUPER_ADMIN` or `CEO` roles, and the backend **never** trusts frontend-supplied roles or unauthorized organization IDs.

---

## 2. Organization Registration Instructions

1. Navigate to `/register` and select **Organization** (or visit `/register?type=organization`).
2. Complete required organization details:
   - Organization Name, Organization Type, Official Business Email, Contact Phone Number
   - Country, State, City, Business Address
   - Optional: Website, Organization Logo URL
3. Complete initial Organization Admin details:
   - Full Name, Work Email, Password (12+ chars), Confirm Password
4. Submit the form (`POST /api/v1/auth/register/organization`).
   - Duplicate official business emails and duplicate account emails are rejected with `409 Conflict`.
   - The organization is created in `PENDING_VERIFICATION` state (`active = false`), and the admin account is created with role `ORGANIZATION_ADMIN` (`email_verified = false`).
   - No access tokens are issued until email verification completes.
5. Open the verification link (`/verify-email?token=<raw>&type=organization`).
   - Calls `POST /api/v1/auth/organization/verify-email`.
   - Marks the single-use verification token as used, verifies the admin email, sets the organization status to `ACTIVE` (`active = true`), issues JWT access token + HttpOnly `pf_refresh_token` cookie, and redirects to `/admin/organization`.

---

## 3. User Registration Instructions

1. An `ORGANIZATION_ADMIN` signs in, navigates to **Teams & Members**, and generates a `USER` invitation (`POST /api/v1/organizations/{orgId}/invitations`), selecting an allowed role (`EMPLOYEE`, `PROJECT_MANAGER`, `CEO`, or `ORGANIZATION_ADMIN`), optional locked email, department, and designation.
2. The invited user opens the link (`/register?type=user&invite=<rawToken>`) or selects **User** on `/register` and pastes the code.
3. The frontend validates the code via `GET /api/v1/auth/invitations/preview?token=<rawToken>` and displays the organization name, assigned role, and locked email (if set).
4. The user fills in Full Name, Work Email, optional Department / Job Designation, Password (12+ chars), and Confirm Password, then submits (`POST /api/v1/auth/register/user`).
   - The backend verifies the invitation token hash is valid, unused, unrevoked, and unexpired, and strictly assigns the role stored on the invitation (ignoring any role field sent by the client).
5. The user verifies their email via `/verify-email?token=<raw>` (`GET /api/v1/auth/verify-email?token=...`) before signing in at `/login`.

Already-authenticated users can accept an invitation directly via `POST /api/v1/auth/user/accept-invitation`.

---

## 4. Client Registration Instructions

1. Navigate to `/register` and select **Client** (or open `/register?type=client&invite=<rawToken>` if invited).
2. Enter Full Name, Email Address, Country, Password (12+ chars), Confirm Password, plus optional Company / Business Name, Phone Number, and Client Invitation Code.
3. Submit (`POST /api/v1/auth/register/client`).
   - Creates a `CLIENT` account (`email_verified = false`).
   - If a valid `CLIENT` invitation token is supplied, creates an `APPROVED` `client_organization_access` record linking the client to that organization immediately.
   - If no invitation is supplied, the client verifies their email, signs in, and requests connection via `POST /api/v1/auth/client/request-organization-access` (`organizationId` or `organizationSlug`).
4. An `ORGANIZATION_ADMIN` reviews and approves, rejects, or revokes client requests in **Teams & Members** (`PATCH /api/v1/organizations/{orgId}/clients/{accessId}`).
5. Approved clients only see projects where they have been **explicitly added** in `project_members`. Unshared projects return `403 Forbidden`.

---

## 5. Registration Workflow Diagrams

```mermaid
flowchart LR
    subgraph ORG["Organization Registration"]
        O1["Fill Org + Admin Form"] --> O2["POST /auth/register/organization"]
        O2 --> O3["Org: PENDING_VERIFICATION"]
        O3 --> O4["Verify Email Link"]
        O4 --> O5["Org: ACTIVE + Admin Dashboard"]
    end

    subgraph USR["User Registration"]
        U1["Admin Creates Invitation"] --> U2["Preview Invitation Token"]
        U2 --> U3["POST /auth/register/user"]
        U3 --> U4["Verify Email"]
        U4 --> U5["Role Dashboard"]
    end

    subgraph CLI["Client Registration"]
        C1["POST /auth/register/client"] --> C2["Verify Email"]
        C2 --> C3{"Has Client Invite?"}
        C3 -- Yes --> C4["Access APPROVED"]
        C3 -- No --> C5["Request Org Access (PENDING)"]
        C5 --> C6["Admin Approves Request"]
        C4 --> C7["Explicitly Shared Projects Only"]
        C6 --> C7
    end
```

---

## 6. Supported User Roles and Permissions

| Role | Scope | Key Permissions |
| --- | --- | --- |
| `SUPER_ADMIN` | Platform | Full platform administration (`/admin/super/**`), all organizations, users, audit logs. Never assignable via public registration or invitations. |
| `ORGANIZATION_ADMIN` | Organization | Manage organization settings, invite `USER`/`CLIENT` accounts, change roles, approve/reject/revoke clients, manage teams & projects, view `/admin/org/**`. |
| `CEO` | Organization | Executive read/management access (`requireManagerOrAdmin`), `/admin/org/**` analytics, project oversight. Never assignable via public self-registration. |
| `PROJECT_MANAGER` | Organization / Project | Create/manage assigned projects, assign tasks, manage project members, view org client access list. |
| `EMPLOYEE` | Organization / Project | Collaborate on organization projects, tasks, Kanban boards, chat, comments, and notifications. |
| `TEAM_MEMBER` | Organization / Project | Legacy internal member role preserved for backward compatibility with existing accounts and workspaces. |
| `CLIENT` | Explicit Shared Projects | Cannot access internal org management. Requires `APPROVED` `client_organization_access` **and** explicit `project_members` entry per project. |

---

## 7. Invitation and Organization Approval Workflow

- Invitations store **only the SHA-256 hash** of a cryptographically secure random token (raw code/link is returned once at creation).
- Invitations support:
  - `invitationType`: `USER` or `CLIENT`
  - Optional email lock (prevents token theft/use by a different email)
  - Expiration (`AUTH_INVITATION_EXPIRY_HOURS`, default `72` hours, max `720`)
  - Single-use enforcement (`accepted_at` timestamp)
  - Admin revocation (`DELETE /api/v1/organizations/{orgId}/invitations/{invitationId}`)
- Client connection requests create a `client_organization_access` record with status `PENDING` and send an in-app notification to all `ORGANIZATION_ADMIN` users.
- Admins update status to `APPROVED`, `REJECTED`, or `REVOKED` via `PATCH /api/v1/organizations/{orgId}/clients/{accessId}`. All membership, invitation, and role changes are recorded in `audit_logs`.

---

## 8. Email Verification Setup

- Set `EMAIL_PROVIDER=log` for local development (verification links are written to backend logs).
- Set `EMAIL_PROVIDER=brevo` with `BREVO_API_KEY`, `EMAIL_FROM` (verified sender in Brevo), and optional `EMAIL_FROM_NAME` for Brevo Transactional Email API v3 delivery (`POST https://api.brevo.com/v3/smtp/email`).
- Set `EMAIL_PROVIDER=ses` with `EMAIL_FROM` and `AWS_REGION` for production AWS SES delivery (using IAM role credentials on EC2 or standard AWS SDK environment variables).
- Verification tokens are generated securely, stored as SHA-256 hashes in `email_verification_tokens` (and synced with `users`), expire after 24 hours, and are strictly single-use.
- `POST /api/v1/auth/resend-verification` returns a generic response to avoid user email enumeration.

---

## 9. Google OAuth Configuration (Optional)

- Configure `GOOGLE_CLIENT_ID` in the backend environment (`projectflow-backend/.env`) — and optionally `VITE_GOOGLE_CLIENT_ID` in `projectflow-frontend/.env` (the frontend also auto-reads the public client ID from `GET /api/v1/auth/google/config`).
- The backend `GoogleTokenVerifier` validates the Google ID token via Google's `tokeninfo` endpoint, enforcing exact audience (`aud == GOOGLE_CLIENT_ID`), valid issuer (`accounts.google.com` / `https://accounts.google.com`), unexpired `exp`, and `email_verified == true`.
- Google account passwords are never stored; only `auth_provider = GOOGLE` and `provider_user_id = sub` are saved (plus profile avatar URL if present).
- Existing `LOCAL` password accounts are **never** silently auto-linked by matching email string — preventing account-takeover via email collision.
- When `GOOGLE_CLIENT_ID` is not set, the Login and Register pages display an honest disabled `"Continue with Google (not configured)"` button.

---

## 10. JWT and Refresh-Token Architecture

- **Access Tokens**: Short-lived signed JWT (`JWT_ACCESS_EXPIRATION_MS`, default `900000` ms / 15 min) sent via `Authorization: Bearer <token>`.
- **Refresh Tokens**: Cryptographically random opaque tokens stored **only as SHA-256 hashes** in `refresh_tokens` with a `family_id`.
- **Rotation & Reuse Detection**: Every `POST /api/v1/auth/refresh` rotates the refresh token and invalidates the previous token. Reusing a previously revoked refresh token triggers **token family revocation** and writes a `REFRESH_TOKEN_REUSE_DETECTED` audit event.
- **Browser Cookie Support**: Login, register, org verification, Google sign-in, and refresh set an `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie (`pf_refresh_token`), with `Secure` controlled by `AUTH_COOKIE_SECURE` (`true` in production). Logout clears the cookie and revokes the token family.
- **CORS**: Strict allowlist configured via `CORS_ALLOWED_ORIGINS` with `allowCredentials(true)`.

---

## 11. Password Security

- **Hashing**: `BCryptPasswordEncoder(12)` (cost factor 12).
- **Policy (`PasswordPolicyValidator`)**:
  - Minimum length: **12 characters**, maximum: **128 characters**.
  - Long passphrases and password managers are fully supported.
  - Rejects common/predictable passwords and repeated-character patterns.
  - Backend enforces `confirmPassword` equality on registration endpoints.
- Passwords, tokens, and secrets are never logged or returned in API responses.

---

## 12. API Endpoint Documentation

All backend routes are served under context path `/api/v1`. Full interactive OpenAPI/Swagger documentation is available at `http://localhost:8080/api/v1/swagger-ui.html`.

### Organization Registration
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register/organization` | Public (rate-limited) | Register organization (`PENDING_VERIFICATION`) + initial `ORGANIZATION_ADMIN` |
| `POST` | `/api/v1/auth/organization/verify-email` | Public (rate-limited) | Verify token, activate organization (`ACTIVE`), issue session |

### User Registration & Invitations
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/auth/invitations/preview?token=...` | Public (rate-limited) | Validate & preview invitation (org name, role, email lock) |
| `POST` | `/api/v1/auth/register/user` | Public (rate-limited) | Register user with valid single-use `USER` invitation |
| `POST` | `/api/v1/auth/user/accept-invitation` | Authenticated | Accept invitation for an already signed-in user |
| `POST` | `/api/v1/organizations/{orgId}/invitations` | `ORGANIZATION_ADMIN` | Create expiring single-use `USER` or `CLIENT` invitation |
| `GET` | `/api/v1/organizations/{orgId}/invitations` | `ORGANIZATION_ADMIN` | List organization invitations (hashes never returned) |
| `DELETE` | `/api/v1/organizations/{orgId}/invitations/{invitationId}` | `ORGANIZATION_ADMIN` | Revoke an active invitation |

### Client Registration & Approval
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register/client` | Public (rate-limited) | Register `CLIENT` account (with optional `CLIENT` invitation) |
| `POST` | `/api/v1/auth/client/request-organization-access` | Authenticated `CLIENT` | Submit `PENDING` access request for an organization |
| `GET` | `/api/v1/organizations/{orgId}/clients` | Org Admin / CEO / PM | List client access requests and approved clients |
| `PATCH` | `/api/v1/organizations/{orgId}/clients/{accessId}` | `ORGANIZATION_ADMIN` | Set status to `APPROVED`, `REJECTED`, or `REVOKED` |

### Shared / Organization Admin & CEO Dashboard
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/organizations/{orgId}/permissions/me` | Org Member | Resolve effective role & permission codes |
| `GET` | `/api/v1/organizations/{orgId}/overview` | `ORGANIZATION_ADMIN` / `CEO` | Real backend overview metrics, portfolio status, deadlines & setup checklist |
| `GET` | `/api/v1/admin/org/{orgId}/dashboard` | `ORGANIZATION_ADMIN` / `CEO` | Backward-compatible overview alias |
| `GET` | `/api/v1/admin/org/{orgId}/audit-logs` | `ORGANIZATION_ADMIN` / `CEO` | Tenant-scoped security audit logs |
| `GET` | `/api/v1/organizations/{orgId}/departments` | Org Member | List departments (`?includeArchived=true`) |
| `POST` | `/api/v1/organizations/{orgId}/departments` | `ORGANIZATION_ADMIN` | Create department (lead validated as org member) |
| `PUT` | `/api/v1/departments/{departmentId}` | `ORGANIZATION_ADMIN` | Update department details & lead |
| `PATCH` | `/api/v1/departments/{departmentId}/archive` | `ORGANIZATION_ADMIN` | Archive or restore department |
| `GET` | `/api/v1/organizations/{orgId}/announcements` | Org Member | List active organization announcements |
| `POST` | `/api/v1/organizations/{orgId}/announcements` | `ORGANIZATION_ADMIN` | Publish announcement (`ALL` / `DEPARTMENT` / `TEAM`) |
| `PATCH` | `/api/v1/announcements/{announcementId}/archive` | `ORGANIZATION_ADMIN` | Archive announcement |

Frontend routes: `/organization/:section` (`ORGANIZATION_ADMIN` default) and `/executive/:section` (`CEO` default, read-oriented) share the same role-aware `OrganizationDashboardPage` shell (plus `/admin/organization` backward compatibility).

### Employee Dashboard (`/employee/:section`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/employee/dashboard` | Authenticated | Assigned projects/tasks KPIs, today's tasks, deadlines, activity, notifications & announcements |
| `GET` | `/api/v1/employee/projects` | Authenticated | Projects where current user is an assigned `ProjectMember` |
| `GET` | `/api/v1/employee/projects/{projectId}` | Project Member / Admin | Project detail with PM info, team members, my tasks, and authorized files |
| `GET` | `/api/v1/employee/tasks` | Authenticated | Assigned tasks with status/priority/project/search/dueBucket filters |
| `GET` | `/api/v1/employee/tasks/{taskId}` | Assignee / Project Member / Admin | Task detail with comments and attachments |
| `PATCH` | `/api/v1/employee/tasks/{taskId}/status` | Assignee / PM / Admin | Update status/progress/blocker (employees cannot directly self-mark `COMPLETED`/`DONE`) |
| `POST` | `/api/v1/employee/tasks/{taskId}/submit` | Assignee / PM / Admin | Submit completed deliverable (`SUBMITTED`) and notify managers |
| `POST` | `/api/v1/employee/tasks/{taskId}/comments` | Assignee / Project Member / Admin | Post comment on authorized task |
| `GET` | `/api/v1/employee/calendar` | Authenticated | Assigned task schedule (`start`, `end` filters) |
| `GET` | `/api/v1/employee/files` | Authenticated | List authorized files across assigned project tasks |
| `POST` | `/api/v1/employee/files/upload` | Assignee / Project Member / Admin | Upload file (<= 10 MB, strict extension allowlist) |
| `GET` | `/api/v1/employee/files/{taskId}/{attachmentId}/download` | Assignee / Project Member / Admin | Download authorized attachment |
| `GET` | `/api/v1/employee/performance` | Authenticated | Factual task counts, on-time completion rate, activity & project history |
| `GET` | `/api/v1/employee/notifications` | Authenticated | Recipient-scoped notifications |
| `PATCH` | `/api/v1/employee/notifications/{id}/read` | Recipient | Mark notification as read |
| `GET` / `PATCH` | `/api/v1/employee/profile` | Authenticated | View/update safe employee profile fields (`role`, `email`, and orgs are read-only) |
| `GET` | `/api/v1/employee/organizations` | Authenticated | Browse all active public organizations (safe projection — no private emails/phones) |
| `GET` / `POST` | `/api/v1/employee/join-requests` | Authenticated | List or submit join request (`EMPLOYEE`, `PROJECT_MANAGER`, or `TEAM_MEMBER` only) |
| `POST` | `/api/v1/employee/join-requests/{id}/cancel` | Requester | Cancel a pending join-organization request |
| `GET` / `POST .../approve\|reject` | `/api/v1/organizations/{orgId}/join-requests` | `ORGANIZATION_ADMIN` / `CEO` | Review incoming join requests, approve & assign **CEO**, **Project Manager**, or **Employee**, notify & email applicant |
| `GET` | `/api/v1/admin/super/organizations/{orgId}` | `SUPER_ADMIN` | View complete organization details, CEO, location, members, projects & pending requests |

Migration `V7__employee_join_requests.sql` adds `employee_join_requests` so employees can browse active organizations after login and request to join as `EMPLOYEE`, `PROJECT_MANAGER`, or `TEAM_MEMBER`. Privileged roles (`SUPER_ADMIN`, `ORGANIZATION_ADMIN`, `CEO`) cannot be requested. Organization invitations sent via email explicitly include the invited role (`Employee`, `Project Manager`, `CEO`, `Team Member`, or `Client`).

Migration `V4__employee_dashboard_and_task_workflow.sql` adds `start_date`, `progress_percent`, `blocker_reason`, `submission_note`, `submitted_at`, `completed_at`, and `revision_note` on `tasks` and expands `chk_tasks_status` to support `ASSIGNED`, `BLOCKED`, `SUBMITTED`, `REVISION_REQUIRED`, and `COMPLETED` alongside legacy `TODO`/`IN_PROGRESS`/`IN_REVIEW`/`DONE`.

### Project Manager Dashboard (`/project-manager/:section`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/project-manager/dashboard?organizationId=...` | PM / CEO / Org Admin | Portfolio KPIs, progress chart, pending requests, reviews, workload & deadlines |
| `GET` / `POST` | `/api/v1/project-manager/projects?organizationId=...` | PM / CEO / Org Admin | List & create projects (with budget, objectives, partner org / client) |
| `GET` / `PUT` | `/api/v1/project-manager/projects/{projectId}` | PM / CEO / Org Admin | View/update project (blocks `COMPLETED` if mandatory milestones incomplete) |
| `GET` | `/api/v1/project-manager/requests/sent` & `/received` | PM / CEO / Org Admin | External Org-to-Org & Org-to-Client proposals |
| `POST` | `/api/v1/project-manager/requests?organizationId=...` | PM / CEO / Org Admin | Send external proposal |
| `POST` | `/api/v1/project-manager/requests/{id}/accept\|reject\|request-changes` | Recipient PM/Admin/Client | Accept automatically creates the project workspace |
| `GET` | `/api/v1/project-manager/team?organizationId=...` | PM / CEO / Org Admin | Org employees with live workload counts |
| `POST` / `DELETE` | `/api/v1/project-manager/projects/{projectId}/members` | PM / CEO / Org Admin | Assign/remove project members |
| `GET` / `POST` / `PATCH` | `/api/v1/project-manager/tasks` | PM / CEO / Org Admin | List, create, assign, and update tasks |
| `POST` | `/api/v1/project-manager/tasks/{taskId}/review` | PM / CEO / Org Admin | Approve (`COMPLETED`), request revision, or reject employee submissions |
| `GET` / `POST` / `PATCH` | `/api/v1/project-manager/projects/{projectId}/milestones` | PM / CEO / Org Admin | Manage mandatory/optional project milestones |
| `GET` / `POST` | `/api/v1/project-manager/projects/{projectId}/deliverables` | PM / CEO / Org Admin | Manage deliverables, submit & record review history |
| `GET` | `/api/v1/project-manager/reports` & `/calendar` | PM / CEO / Org Admin | Factual analytics & unified schedule |

Migration `V5__project_manager_requests_milestones_deliverables.sql` adds `project_requests`, `project_milestones`, `project_deliverables`, `project_reviews`, and extended `projects` columns (`budget`, `objectives`, `partner_organization_id`, `client_user_id`) and status lifecycles.

### Client Dashboard (`/client/:section`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/client/dashboard` | Authenticated Client | Client KPIs, recent projects, pending proposals, deliverables, meetings & notifications |
| `GET` | `/api/v1/client/organizations` & `/{id}` | Authenticated Client | Public safe organization discovery (no private emails/phones/employee lists) |
| `GET` / `POST` / `POST .../cancel` | `/api/v1/client/requests` | Authenticated Client | Submit & manage `CLIENT_TO_ORG` project requests |
| `GET` / `POST .../accept\|reject\|request-changes` | `/api/v1/client/proposals` | Recipient Client | Respond to `ORG_TO_CLIENT` proposals (accept creates linked project) |
| `GET` | `/api/v1/client/projects` & `/{id}` & `/{id}/progress` | Linked Client | Shared project progress, milestones, deliverables & documents |
| `GET` / `POST .../approve\|request-revision` | `/api/v1/client/deliverables` | Linked Client | Review deliverables with full review history |
| `GET` / `POST` | `/api/v1/client/projects/{id}/messages` | Linked Client | Project conversation messages |
| `GET` | `/api/v1/client/files` & `/meetings` | Linked Client | Authorized file downloads & scheduled meetings |
| `GET` / `PATCH` | `/api/v1/client/profile` | Authenticated Client | Safe client profile editor (`role`/`email` read-only) |

Migration `V6__client_dashboard_meetings.sql` adds `project_meetings` and optional `category`, `expected_deliverables`, and `expected_start_date` columns on `project_requests`.

### Super Admin Dashboard (`/admin/super/:section`, `/admin/super/organizations/:orgId`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/admin/super/dashboard` & `/analytics` | `SUPER_ADMIN` | Platform KPIs, 6-month org/user/project growth, status distributions |
| `GET` | `/api/v1/admin/super/organizations` & `/{orgId}` | `SUPER_ADMIN` | Searchable org list & 8-tab details (Overview, CEO, Members, Projects, Clients, Reports, Activity Logs, Settings) |
| `PATCH` | `/api/v1/admin/super/organizations/{orgId}/status` | `SUPER_ADMIN` | Suspend or reactivate an organization |
| `GET` / `POST .../approve\|reject` | `/api/v1/admin/super/organization-requests` | `SUPER_ADMIN` | Review pending/suspended organization registration requests |
| `GET` / `PATCH` | `/api/v1/admin/super/users` & `/{userId}` | `SUPER_ADMIN` | Safe user profiles (zero credentials/hashes/tokens) & suspend/reactivate |
| `GET` | `/api/v1/admin/super/projects` | `SUPER_ADMIN` | Platform-wide project metadata (excludes private files & discussions) |
| `GET` / `PATCH` | `/api/v1/admin/super/settings` | `SUPER_ADMIN` | Non-secret platform configuration & read-only integration statuses |
| `GET` | `/api/v1/admin/super/audit-logs` | `SUPER_ADMIN` | Global immutable audit trail |

Migration `V8__platform_settings.sql` adds `platform_settings` with default non-secret configuration keys (`maintenance_mode`, `allow_public_registration`, `require_email_verification`, `platform_support_email`).

### Organization Member Structure (`V9__marketing_manager_and_single_ceo.sql`)
- **CEO:** Exactly **1** per organization (enforced by partial unique index `uq_one_ceo_per_org` and backend checks across join-request approval, invitations, adding members, and role updates).
- **Project Manager (`PROJECT_MANAGER`):** 1 or more — project planning and team management.
- **Employee (`EMPLOYEE`):** 1 or more — task execution.
- **Client / Marketing Manager (`MARKETING_MANAGER`):** 1 or more — client coordination and marketing management (uses the **Client Dashboard** at `/client/dashboard`).

All 5 dashboards remain active: **Client Dashboard**, **Employee Dashboard**, **Project Manager Dashboard**, **Organization Admin Dashboard** (CEO + Org Admin), and **Super Admin Dashboard**.

### Three-Portal Architecture (`V10__client_profiles_and_monthly_reports.sql`)
- **`client_profiles`:** Tracks first-time **Super Admin approval** (`PENDING` | `APPROVED` | `REJECTED` | `SUSPENDED`) for self-registered clients before connecting with organizations.
- **`monthly_reports`:** Published monthly project progress summaries (`YYYY-MM`) with live task completion counts, highlights, and next steps.
- **Client Portal Entry:** All-in-one `/client-portal` (Login + Register + Google + direct `/client/dashboard` redirect).
- **New Endpoints:**
  - `GET /api/v1/admin/super/client-approvals`, `POST .../approve`, `POST .../reject` (`SUPER_ADMIN`)
  - `GET /api/v1/client/approval-status`, `GET/POST /api/v1/client/connections`, `GET /api/v1/client/monthly-reports`
  - `GET/POST /api/v1/organizations/{orgId}/projects/{projectId}/monthly-reports` (`ORGANIZATION_ADMIN` / `PROJECT_MANAGER`)

### Shared Authentication
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public (rate-limited) | Legacy combined registration (enforces 12-char password policy) |
| `POST` | `/api/v1/auth/login` | Public (rate-limited) | Sign in with email/password; sets refresh cookie |
| `GET` | `/api/v1/auth/google/config` | Public | Returns `{ enabled, clientId }` for frontend Google Sign-In |
| `POST` | `/api/v1/auth/google` | Public (rate-limited) | Verify Google ID token on backend & sign in |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token (body or HttpOnly cookie) |
| `POST` | `/api/v1/auth/logout` | Optional Auth | Revoke refresh token family & clear cookie |
| `GET` | `/api/v1/auth/verify-email?token=...` | Public (rate-limited) | Verify user email (single-use) |
| `POST` | `/api/v1/auth/resend-verification` | Public (rate-limited) | Resend verification link (enumeration-safe) |
| `POST` | `/api/v1/auth/forgot-password` | Public (rate-limited) | Issue password reset link (enumeration-safe) |
| `POST` | `/api/v1/auth/reset-password` | Public (rate-limited) | Reset password (12+ chars) and revoke all sessions |

---

## 13. Database Entities and Relationships

Core schema (`V1__init_schema.sql`), registration extension (`V2__three_registration_systems.sql`), and organization governance (`V3__organization_departments_and_settings.sql`) use UUID primary keys, foreign keys, indexes, and unique constraints:

- **`departments`**: Organization departments with unique case-insensitive name per org, optional `lead_user_id`, and safe `archived` flag (`teams.department_id` optional FK).
- **`announcements`**: Tenant-scoped announcements (`ALL`, `DEPARTMENT`, `TEAM`) with archive support.
- **`organizations.timezone`**: Configurable workspace timezone (`UTC` default).

- **`users`**: Accounts including `role`, `auth_provider`, `provider_user_id` (unique partial index), `phone_number`, `country`, `department`, `company_name`, `email_verified`.
- **`organizations`**: Multi-tenant workspaces including `organization_type`, `official_email` (unique case-insensitive partial index), `phone_number`, `country`, `state`, `city`, `business_address`, `website`, `verification_status`.
- **`organization_members`**: Many-to-many join between `organizations` and `users` storing org-scoped `role` (`ORGANIZATION_ADMIN`, `CEO`, `PROJECT_MANAGER`, `EMPLOYEE`, `TEAM_MEMBER`).
- **`organization_invitations`**: Single-use expiring `USER` / `CLIENT` invitations storing `token_hash` (unique), `invited_role`, optional `email`, `department`, `job_designation`, `revoked`, `accepted_at`, `expires_at`.
- **`client_organization_access`**: Explicit client-to-organization relationship (`PENDING`, `APPROVED`, `REJECTED`, `REVOKED`), unique per `(organization_id, client_user_id)`.
- **`email_verification_tokens`**: Single-use SHA-256 hashed tokens linked to `user_id` and optional `organization_id`.
- **`password_reset_tokens`**: Single-use SHA-256 hashed reset tokens linked to `user_id`.
- **`refresh_tokens`**: Hashed refresh tokens grouped by `family_id` with revocation and reuse tracking.
- **`audit_logs`**: Immutable security and business audit trail.
- **Project/Task/Chat/AI tables**: `teams`, `team_members`, `projects`, `project_members`, `tasks`, `subtasks`, `task_comments`, `task_attachments`, `task_dependencies`, `chat_rooms`, `chat_room_members`, `chat_messages`, `notifications`, `ai_generations`.

---

## 14. Environment Variables

Copy `.env.example` to `.env` (never commit `.env` or real secrets).

### Backend (`projectflow-backend/.env.example`)
| Variable | Purpose |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | `dev` or `prod` |
| `PORT` | HTTP port (default `8080`) |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | PostgreSQL connection settings |
| `JWT_SECRET` | Cryptographically random 64-byte+ signing secret |
| `JWT_ACCESS_EXPIRATION_MS` | Access token lifetime (default `900000` = 15 min) |
| `JWT_REFRESH_EXPIRATION_MS` | Refresh token lifetime (default `604800000` = 7 days) |
| `AUTH_COOKIE_SECURE` | Set `true` in HTTPS production environments |
| `AUTH_REQUIRE_EMAIL_VERIFICATION` | Enforce email verification policy |
| `AUTH_INVITATION_EXPIRY_HOURS` | Default invitation TTL (default `72`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google OAuth2 client ID (ID-token verification) and backend-only client secret (never exposed to frontend) |
| `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` | Allowed browser origins & email link base URL |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_FROM_NAME` | `log` (dev), `brevo`, or `ses` (production) |
| `BREVO_API_KEY`, `BREVO_API_URL`, `BREVO_TIMEOUT_SECONDS` | Brevo Transactional Email REST API v3 settings (required when `EMAIL_PROVIDER=brevo`) |
| `STORAGE_PROVIDER`, `STORAGE_LOCAL_DIR`, `AWS_S3_BUCKET`, `AWS_REGION` | Attachment storage |
| `AI_PROVIDER`, `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` | Backend-controlled LLM config |
| `RATE_LIMIT_ENABLED`, `RATE_LIMIT_RPM`, `RATE_LIMIT_AUTH_RPM` | Per-IP rate limiting |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD` | Optional bootstrap super-admin |

### Frontend (`projectflow-frontend/.env.example`)
- `VITE_API_BASE_URL` (defaults to `/api/v1`)
- `VITE_GOOGLE_CLIENT_ID` (optional public Google OAuth2 Web Client ID; backend `GOOGLE_CLIENT_ID` is authoritative)

---

## 15. Frontend Setup

```bash
cd projectflow-frontend
cp .env.example .env
npm install
npm run dev
```
- App URL: `http://localhost:5173` (proxies `/api` and WebSocket `/api/v1/ws` to `localhost:8080`).

---

## 16. Backend Setup

### Prerequisites
- JDK 17+ (JDK 21 supported; Maven targets Java 17 release)
- Maven 3.9+
- PostgreSQL 15+ (native local install or Docker)

### Database
```sql
CREATE DATABASE projectflow;
```
Flyway automatically applies `V1__init_schema.sql`, `V2__three_registration_systems.sql`, and `V3__organization_departments_and_settings.sql` on startup.

### Run
```bash
cd projectflow-backend
cp .env.example .env   # Configure DB_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET
mvn spring-boot:run
```
- API Base URL: `http://localhost:8080/api/v1`
- Swagger UI: `http://localhost:8080/api/v1/swagger-ui.html`
- Health Check: `http://localhost:8080/api/v1/actuator/health`

### Docker Compose (optional)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080/api/v1`

---

## 17. Testing Instructions

### Backend (JUnit 5, Mockito, Spring Boot MockMvc Integration, DataJpa)
```bash
cd projectflow-backend
mvn test
```
Key test suites:
- `AuthServiceTest` — Registration, duplicate email, refresh token reuse revocation.
- `RegistrationIntegrationTest` — Organization registration/duplicates/activation/single-use token, password policy, user invitation lifecycle/expired/reused/strict role enforcement, client registration/request/approval/project-level isolation, cross-organization isolation, refresh rotation & family revocation.
- `RateLimitFilterTest` — Auth endpoint rate limit returning `429 Too Many Requests`.
- `ProjectFlowIntegrationTest`, `JwtTokenProviderTest`, `UserRepositoryTest`.

### Frontend (Vitest + React Testing Library)
```bash
cd projectflow-frontend
npm test
npm run build
```
Includes `RegisterPage.test.jsx` covering the three registration cards, form navigation, password strength meter, 12-character validation, and URL invitation preview.

---

## 18. Production Security Checklist

- [ ] Serve frontend and backend exclusively over **HTTPS** and set `AUTH_COOKIE_SECURE=true`.
- [ ] Generate a unique 64-byte+ `JWT_SECRET` and store secrets in **AWS Secrets Manager** (never in git).
- [ ] Verify `.env` files are gitignored and rotate any placeholder credentials before launch.
- [ ] Restrict `CORS_ALLOWED_ORIGINS` strictly to your deployed frontend origin(s).
- [ ] Enable `EMAIL_PROVIDER=ses` with a verified sender domain and SPF/DKIM/DMARC records.
- [ ] Keep `RATE_LIMIT_ENABLED=true` and place behind a reverse proxy/WAF with accurate `X-Forwarded-For` handling.
- [ ] Configure `STORAGE_PROVIDER=s3` with private bucket permissions and presigned/authorized downloads.
- [ ] Enforce CSRF protection or strict SameSite cookie policy if migrating fully away from bearer headers for state-changing requests.
- [ ] Monitor `audit_logs` for `REFRESH_TOKEN_REUSE_DETECTED`, repeated auth failures, and role/invitation changes via CloudWatch.

---

## Documentation
- [System Architecture](docs/architecture.md)
- [ER Diagram](database/er-diagram/projectflow-er.md)
- [API Documentation](docs/api-documentation.md)
- [Deployment Guide](docs/deployment.md)
