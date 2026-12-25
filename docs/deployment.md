# ProjectFlow Deployment Guide

## 1. Local Docker Compose
1. Ensure Docker Engine / Docker Desktop is installed.
2. Copy `projectflow-backend/.env.example` or export environment variables (`JWT_SECRET`, `POSTGRES_PASSWORD`, optional `AI_API_KEY`).
3. Run:
   ```bash
   docker compose up --build
   ```
4. Access the app at `http://localhost:3000` and API/Swagger at `http://localhost:8080/api/v1/swagger-ui.html`.

## 2. AWS Production Architecture

### Database — AWS RDS (PostgreSQL 17)
- Provision an RDS PostgreSQL 17 instance inside a private subnet (or VPC attached to your backend).
- Allow inbound TCP `5432` only from the AWS backend security group.
- Set `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` via EC2/App Runner environment variables or AWS Secrets Manager:
  ```env
  DB_URL=jdbc:postgresql://<your-rds-endpoint>.rds.amazonaws.com:5432/projectflow?sslmode=require
  DB_USERNAME=projectflow
  DB_PASSWORD=<strong-password>
  ```
- Flyway automatically executes `V1`–`V9` migrations on startup (`spring.flyway.baseline-on-migrate=false` in `prod`).

### Files — AWS S3
- Create a private S3 bucket (block public access enabled).
- Grant the EC2 IAM role `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on the bucket ARN.
- Configure `STORAGE_PROVIDER=s3`, `AWS_S3_BUCKET=<bucket>`, `AWS_REGION=<region>`.

### Email — AWS SES
- Verify your sending domain or sender email in SES (and exit sandbox mode for arbitrary recipients).
- Grant the EC2 IAM role `ses:SendEmail` permission.
- Configure `EMAIL_PROVIDER=ses`, `EMAIL_FROM=<verified-email>`, `AWS_REGION=<region>`.

### Backend — AWS (EC2 Docker / App Runner / ECS)
- Build and run the multi-stage image from `projectflow-backend/Dockerfile`:
  ```bash
  docker build -t projectflow-backend:latest ./projectflow-backend
  docker run -d --name projectflow-backend -p 8080:8080 --env-file .env projectflow-backend:latest
  ```
- Place an Application Load Balancer (HTTPS via ACM) or Nginx+Certbot in front of port `8080`, forwarding WebSocket upgrade headers for `/api/v1/ws`.
- Required production environment variables:
  ```env
  SPRING_PROFILES_ACTIVE=prod
  DB_URL=jdbc:postgresql://<your-rds-endpoint>.rds.amazonaws.com:5432/projectflow?sslmode=require
  DB_USERNAME=projectflow
  DB_PASSWORD=<strong-password>
  JWT_SECRET=<at-least-64-random-characters>
  FRONTEND_URL=https://<your-app>.vercel.app
  CORS_ALLOWED_ORIGINS=https://<your-app>.vercel.app,https://*.vercel.app
  AUTH_COOKIE_SECURE=true
  AUTH_COOKIE_SAMESITE=None
  EMAIL_PROVIDER=brevo
  BREVO_API_KEY=<your-brevo-api-key>
  EMAIL_FROM=<verified-sender-email>
  GOOGLE_CLIENT_ID=<your-google-client-id>
  GOOGLE_CLIENT_SECRET=<your-google-client-secret>
  SUPER_ADMIN_EMAIL=<your-super-admin-email>
  SUPER_ADMIN_PASSWORD=<strong-super-admin-password>
  ```
- `SecurityConfig` and `WebSocketConfig` use `setAllowedOriginPatterns`, so both exact Vercel domains and `https://*.vercel.app` preview URLs work cleanly.

### Monitoring — AWS CloudWatch
- The `prod` profile emits structured JSON logs to `stdout` (including `traceId` / `X-Request-Id`).
- Attach the CloudWatch Logs agent or Docker `awslogs` driver to stream container logs to a CloudWatch log group.
- Probe `/api/v1/actuator/health` for ALB/EC2 health checks.

### Frontend — Vercel
- Import the GitHub repository in Vercel with **Root Directory** set to `projectflow-frontend`.
- Framework preset: **Vite** (`npm run build`, output directory `dist`).
- `projectflow-frontend/vercel.json` is already configured for React Router SPA route rewrites (`/login`, `/verify-email`, `/organization/dashboard`, `/admin/super/...`, etc.).
- Set environment variables in Vercel Project Settings:
  - `VITE_API_BASE_URL=https://<your-aws-backend-domain>/api/v1`
  - `VITE_WS_URL=https://<your-aws-backend-domain>/api/v1/ws`
  - `VITE_GOOGLE_CLIENT_ID=<your-google-client-id>` (optional, if using Google Sign-In)
- Add `https://<your-app>.vercel.app` to **Google Cloud OAuth Authorized JavaScript origins** (if using Google Sign-In) and to backend `FRONTEND_URL` / `CORS_ALLOWED_ORIGINS`.

## 3. GitHub Actions CI/CD
[ci-cd.yml](file:///d:/PROJECT/ProjectFlow/.github/workflows/ci-cd.yml) runs on push/PR to `main` and `develop`:
1. Runs Maven unit and integration tests (`mvn -B test`) on JDK 17 and packages the JAR.
2. Installs frontend dependencies (`npm ci`), runs Vitest component tests (`npm test`), and builds Vite (`npm run build`).
3. Verifies both Docker images build on pushes to `main`.
