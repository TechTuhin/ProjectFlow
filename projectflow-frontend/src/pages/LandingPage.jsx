import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useTheme } from '../context/ThemeContext';
import { StaticSceneFallback } from '../components/landing3d/SceneKit';

gsap.registerPlugin(ScrollTrigger);

const HeroEcosystemScene = lazy(() => import('../components/landing3d/HeroEcosystemScene'));
const FeaturesWorkspaceScene = lazy(() => import('../components/landing3d/FeaturesWorkspaceScene'));
const CollaborationScene = lazy(() => import('../components/landing3d/CollaborationScene'));
const AnalyticsControlScene = lazy(() => import('../components/landing3d/AnalyticsControlScene'));

// Exact brand logo mark from uploaded header spec (gold workflow node on dark charcoal square)
function ProjectFlowLogoMark() {
  return (
    <span className="pf-arch-logo" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <rect x="3" y="3" width="7" height="7" rx="1.8" stroke="#D6A52C" strokeWidth="2.1" />
        <rect x="14" y="14" width="7" height="7" rx="1.8" stroke="#D6A52C" strokeWidth="2.1" />
        <path d="M10 6.5H14.5C16.1569 6.5 17.5 7.84315 17.5 9.5V14" stroke="#D6A52C" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M6.5 10V14.5C6.5 16.1569 7.84315 17.5 9.5 17.5H14" stroke="#D6A52C" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
      </svg>
    </span>
  );
}

const TRUST_METRICS = [
  { value: 'Multi-Org SaaS', label: 'Many Companies Can Register' },
  { value: '6 User Roles', label: 'Platform & Organization Structure' },
  { value: '11 Modules', label: 'End-to-End Project Lifecycle' },
  { value: 'Approval-Gated AI', label: 'Assistant, Planning & Risk' },
];

// From Image 2: "3. User roles"
const USER_ROLES = [
  {
    name: 'Super Admin',
    icon: 'bi-shield-lock',
    scope: 'Platform-Wide · Live',
    desc: 'Governs every registered organization, manages platform users, monitors global metrics, and reviews audit trails.',
  },
  {
    name: 'Organization Admin',
    icon: 'bi-building-gear',
    scope: 'Organization · Live',
    desc: 'Manages teams, invites members, configures workspace roles, oversees projects, and inspects organization audit logs.',
  },
  {
    name: 'CEO',
    icon: 'bi-briefcase',
    scope: 'Exactly 1 per org · Leadership',
    desc: 'Overall company leadership, executive analytics, portfolio performance, and join-request approvals.',
  },
  {
    name: 'Project Manager',
    icon: 'bi-kanban',
    scope: '1 or more · Delivery',
    desc: 'Project planning, team management, timelines, dependencies, milestone reviews, and velocity tracking.',
  },
  {
    name: 'Employee',
    icon: 'bi-person-workspace',
    scope: '1 or more · Execution',
    desc: 'Task execution on Kanban boards, subtask updates, file uploads, and real-time collaboration.',
  },
  {
    name: 'Client / Marketing Manager',
    icon: 'bi-megaphone',
    scope: '1 or more · Coordination',
    desc: 'Client coordination, proposals, deliverable tracking, and marketing management inside the Client Dashboard.',
  },
];

// From Image 1: "4. Main features" (all 11 features)
const MAIN_FEATURES = [
  { icon: 'bi-folder2-open', title: 'Project Management', status: 'Live', desc: 'Create, edit, archive, assign teams, set priorities & deadlines, and auto-track progress.' },
  { icon: 'bi-check2-square', title: 'Task Management', status: 'Live', desc: 'Drag-and-drop Kanban boards, subtasks, comments, @mentions, and smart dependencies.' },
  { icon: 'bi-chat-dots', title: 'Real-time Chat', status: 'Live', desc: 'Direct messages and project group rooms with live presence, typing indicators, and read receipts.' },
  { icon: 'bi-stars', title: 'AI Integration', status: 'Live', desc: 'Built-in project assistant generating descriptions, subtasks, summaries, and weekly reports.' },
  { icon: 'bi-bar-chart-line', title: 'Analytics & Reports', status: 'Live', desc: 'Visual dashboards, project performance charts, and complete activity audit trails.' },
  { icon: 'bi-envelope-check', title: 'Email Notifications', status: 'Live', desc: 'Welcome, verification, password reset, assignment, mention, and deadline reminder emails.' },
  { icon: 'bi-calendar3', title: 'Calendar & Timeline', status: 'Live', desc: 'Weekly deadline strips, project schedules, and visual timeline progress bars.' },
  { icon: 'bi-paperclip', title: 'File Management', status: 'Live', desc: 'Secure document and attachment uploads organized directly inside every task.' },
  { icon: 'bi-people', title: 'Team Management', status: 'Live', desc: 'Functional teams, organization invitations, and granular role-based access control.' },
];

// From Image 4: "5. What should AI do?" — All of these
const AI_CAPABILITIES = [
  {
    icon: 'bi-file-earmark-text',
    badge: 'Live · Approval-Gated',
    title: 'Project Assistant, Summaries & Reports',
    desc: 'Generate executive project summaries, weekly status reports, task descriptions, and concise chat discussion summaries.',
  },
  {
    icon: 'bi-diagram-3',
    badge: 'Live · Approval-Gated',
    title: 'Task Assignment & Planning',
    desc: 'Automatically break complex tasks into actionable subtasks and suggest optimal task priorities before applying changes.',
  },
  {
    icon: 'bi-exclamation-triangle',
    badge: 'Planned Expansion',
    title: 'Risk Detection & Predictions',
    desc: 'Flag blocked dependencies, overdue milestones, and workload bottlenecks early to keep delivery on schedule.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Register Your Organization',
    desc: 'Built as a multi-organization SaaS platform—any company can register, isolate its tenant data, and configure internal teams.',
  },
  {
    step: '02',
    title: 'Plan & Execute Together',
    desc: 'Coordinate work through Kanban boards, task timelines, calendars, secure file management, email alerts, and real-time messaging.',
  },
  {
    step: '03',
    title: 'Accelerate With AI & Analytics',
    desc: 'Use approval-gated AI for summaries, planning, and reports while executives monitor KPIs and audit logs in real time.',
  },
];

const SECURITY_HIGHLIGHTS = [
  { name: 'Data Isolation', category: 'Dedicated workspace per company', icon: 'bi-building-lock' },
  { name: 'Encrypted Access', category: 'Protected sign-in & active sessions', icon: 'bi-shield-lock' },
  { name: 'Secure Storage', category: 'Safe file & document handling', icon: 'bi-cloud-check' },
  { name: 'Instant Alerts', category: 'Email & in-app notifications', icon: 'bi-envelope-check' },
  { name: 'Activity History', category: 'Full timeline of workspace actions', icon: 'bi-clock-history' },
  { name: 'Role Permissions', category: 'Access tailored to every member', icon: 'bi-person-check' },
  { name: 'Human-Approved AI', category: 'Review before applying changes', icon: 'bi-stars' },
  { name: 'Always Responsive', category: 'Desktop, tablet & mobile ready', icon: 'bi-laptop' },
];

const FAQS = [
  {
    q: 'Who is ProjectFlow built for?',
    a: 'ProjectFlow serves company leadership and internal teams inside a multi-organization SaaS platform where many companies can register and operate securely with isolated data.',
  },
  {
    q: 'Which roles and features are live today versus planned?',
    a: 'Live right now: Super Admin, Organization Admin, CEO (exactly 1 per org), Project Manager, Employee, and Client / Marketing Manager roles across all five dashboards (Client, Employee, Project Manager, Organization Admin, and Super Admin).',
  },
  {
    q: 'Are AI-generated suggestions applied automatically?',
    a: 'No. Every AI suggestion starts in review mode and only updates task descriptions, subtasks, or priorities after you explicitly approve it.',
  },
  {
    q: 'Can multiple companies register and use their own workspace?',
    a: 'Yes. Each company creates its own isolated organization workspace with its own teams, projects, members, files, conversations, and reports.',
  },
  {
    q: 'How is team communication kept private?',
    a: 'Every direct conversation and project group chat room is restricted strictly to authorized workspace members so external users and unrelated teams never see private threads.',
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const pageRef = useRef(null);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced || !pageRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.utils.toArray('.pf-scroll-reveal').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      });
    }, pageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={pageRef} className="pf-arch-page min-vh-100 d-flex flex-column">
      {/* 1. Updated Premium Header (exact match to uploaded header image) */}
      <header className="pf-arch-navbar sticky-top">
        <div className="container-fluid px-3 px-md-5 d-flex align-items-center justify-content-between py-3 gap-3">
          <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none fw-bold" style={{ color: 'var(--pf-text)' }}>
            <ProjectFlowLogoMark />
            <span style={{ letterSpacing: '-0.02em', fontSize: '1.05rem' }}>ProjectFlow</span>
            <span className="pf-pill-saas d-none d-sm-inline-block ms-1">Premium SaaS</span>
          </Link>

          <nav className="d-none d-lg-flex align-items-center gap-3 small fw-medium">
            <a href="#home" className="pf-arch-nav-link">Home</a>
            <span style={{ color: 'var(--pf-border-strong)' }}>·</span>
            <a href="#features" className="pf-arch-nav-link">Features</a>
            <span style={{ color: 'var(--pf-border-strong)' }}>·</span>
            <a href="#solutions" className="pf-arch-nav-link">Solutions</a>
            <span style={{ color: 'var(--pf-border-strong)' }}>·</span>
            <a href="#how-it-works" className="pf-arch-nav-link">How It Works</a>
            <span style={{ color: 'var(--pf-border-strong)' }}>·</span>
            <a href="#about" className="pf-arch-nav-link">About Us</a>
          </nav>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="pf-hdr-icon-btn"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title="Toggle theme"
            >
              <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} />
            </button>
            <Link to="/client/register" className="pf-hdr-login">
              Client Register
            </Link>
            <Link to="/login" className="pf-hdr-login">
              Login
            </Link>
            <Link to="/register" className="pf-hdr-cta">
              <span>Get Started</span>
              <span className="pf-hdr-arrow" aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero — Full-Screen Transparent Responsive 3D Ecosystem (Scene 1) */}
      <section id="home" className="pf-hero-fullscreen position-relative">
        <div className="pf-hero-3d-layer">
          <Suspense
            fallback={
              <StaticSceneFallback
                title="ProjectFlow Corporate Ecosystem"
                subtitle="Loading interactive 3D campus..."
              />
            }
          >
            <HeroEcosystemScene />
          </Suspense>
        </div>

        <div className="container-fluid px-3 px-md-5 position-relative my-auto py-4 py-lg-5" style={{ zIndex: 5, pointerEvents: 'none' }}>
          <div className="row align-items-center g-3">
            <div className="col-lg-5">
              <span className="pf-pill-gold d-inline-block mb-3">
                Multi-Organization SaaS · Internal Teams &amp; Leadership
              </span>
              <h1
                className="fw-bold mb-2"
                style={{
                  fontSize: 'clamp(2.25rem, 5vw, 4.1rem)',
                  letterSpacing: '-0.04em',
                  lineHeight: 1.04,
                }}
              >
                Bring Every Project{' '}
                <span style={{ color: '#C99A2E' }}>Into Focus.</span>
              </h1>
              <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', maxWidth: 540, lineHeight: 1.6 }}>
                Connect your CEO, Organization Admins, Project Managers, and Employees inside one secure multi-tenant workspace.
              </p>
              <div className="d-flex gap-2 flex-wrap" style={{ pointerEvents: 'auto' }}>
                <Link to="/register" className="btn pf-btn-primary px-4 py-2">
                  Get Started →
                </Link>
                <a href="#features" className="btn pf-btn-ghost px-4 py-2">
                  Explore Platform
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Trust Indicators */}
      <section className="pf-band-grey border-top border-bottom py-4" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5">
          <div className="row g-3 text-center text-md-start">
            {TRUST_METRICS.map((m) => (
              <div key={m.label} className="col-6 col-md-3">
                <div className="fw-bold fs-4" style={{ letterSpacing: '-0.03em' }}>{m.value}</div>
                <div className="small" style={{ color: 'var(--pf-text-muted)' }}>{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Solutions — All 6 User Roles (Image 2) */}
      <section id="solutions" className="pf-band-white py-5 pf-scroll-reveal">
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="mb-4" style={{ maxWidth: 680 }}>
            <div className="pf-pill-gold d-inline-block mb-2">Solutions · 6 User Roles</div>
            <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>
              Designed for every stakeholder in your organization
            </h2>
            <p className="small mb-0" style={{ color: 'var(--pf-text-muted)' }}>
              Multi-organization SaaS access control tailored for company teams and leadership.
            </p>
          </div>
          <div className="row g-3">
            {USER_ROLES.map((role) => (
              <div key={role.name} className="col-md-6 col-lg-4">
                <div className="pf-arch-card p-4 h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div
                      className="rounded-3 d-inline-flex align-items-center justify-content-center"
                      style={{ width: 40, height: 40, background: '#171717', color: '#D6A52C' }}
                    >
                      <i className={`bi ${role.icon} fs-5`} />
                    </div>
                    <span className={role.scope.includes('Roadmap') ? 'pf-pill-muted' : 'pf-pill-gold'}>
                      {role.scope}
                    </span>
                  </div>
                  <h6 className="fw-bold mb-1">{role.name}</h6>
                  <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.6 }}>
                    {role.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section id="how-it-works" className="pf-band-grey py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="mb-4" style={{ maxWidth: 620 }}>
            <div className="pf-pill-muted d-inline-block mb-2">How It Works</div>
            <h2 className="fw-bold" style={{ letterSpacing: '-0.03em' }}>
              Structured clarity from registration to delivery
            </h2>
          </div>
          <div className="row g-4">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="col-md-4">
                <div className="pf-arch-card p-4 h-100">
                  <div className="fw-bold mb-3" style={{ color: '#C99A2E', fontSize: '0.88rem', letterSpacing: '0.08em' }}>
                    {item.step}
                  </div>
                  <h5 className="fw-semibold mb-2">{item.title}</h5>
                  <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Features — All 11 Main Features + Scene 2 (Image 1) */}
      <section id="features" className="pf-band-white py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="mb-4" style={{ maxWidth: 680 }}>
            <div className="pf-pill-gold d-inline-block mb-2">Main Features · 11 Core Modules</div>
            <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>
              Interactive project management workspace
            </h2>
            <p className="small mb-0" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
              Every essential module from Kanban delivery and real-time chat to organization collaboration—explore the interactive 3D PM workspace below.
            </p>
          </div>

          <div className="row g-3 mb-4">
            {MAIN_FEATURES.map((f) => (
              <div key={f.title} className="col-sm-6 col-lg-4">
                <div className="pf-arch-card p-3 h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <i className={`bi ${f.icon} fs-5`} style={{ color: '#C99A2E' }} />
                    <span className={f.status === 'Live' ? 'pf-pill-saas' : 'pf-pill-muted'}>
                      {f.status}
                    </span>
                  </div>
                  <div className="fw-semibold small mb-1">{f.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--pf-text-muted)' }}>{f.desc}</div>
                </div>
              </div>
            ))}
          </div>

          <Suspense
            fallback={
              <StaticSceneFallback
                title="Interactive 3D PM Workspace"
                subtitle="Loading Kanban and timeline studio..."
              />
            }
          >
            <FeaturesWorkspaceScene />
          </Suspense>
        </div>
      </section>

      {/* 7. Team Collaboration & AI Capabilities (Image 4) + Scene 3 */}
      <section id="collaboration" className="pf-band-grey py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="row g-4 align-items-center">
            <div className="col-lg-7">
              <Suspense
                fallback={
                  <StaticSceneFallback
                    title="3D Team Collaboration Workspace"
                    subtitle="Loading studio desks and meeting room..."
                  />
                }
              >
                <CollaborationScene />
              </Suspense>
            </div>
            <div className="col-lg-5">
              <div className="pf-pill-gold d-inline-block mb-2">AI &amp; Collaboration · Scene 03</div>
              <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>
                Real-time chat paired with intelligent AI
              </h2>
              <p className="small mb-4" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Your AI workspace covers all three pillars—project summaries &amp; reports, task assignment &amp; planning, and risk detection—backed by approval-gated execution and live real-time chat.
              </p>
              <div className="d-flex flex-column gap-3">
                {AI_CAPABILITIES.map((ai) => (
                  <div key={ai.title} className="pf-arch-card p-3">
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <span className="fw-semibold small d-flex align-items-center gap-2">
                        <i className={`bi ${ai.icon}`} style={{ color: '#C99A2E' }} />
                        {ai.title}
                      </span>
                      <span className={ai.badge.startsWith('Live') ? 'pf-pill-gold' : 'pf-pill-muted'} style={{ fontSize: '0.65rem' }}>
                        {ai.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--pf-text-muted)' }}>{ai.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Analytics — 3D CEO Control Center (Scene 4) */}
      <section id="analytics" className="pf-band-white py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="row g-4 align-items-center">
            <div className="col-lg-5 order-2 order-lg-1">
              <div className="pf-pill-gold d-inline-block mb-2">CEO Control Center · Scene 04</div>
              <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>
                Executive analytics &amp; audit telemetry
              </h2>
              <p className="small mb-4" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                Give CEOs, Organization Admins, and Super Admins complete visibility across every registered company, project milestone, workload metric, and security event.
              </p>
              <div className="d-flex flex-column gap-2 small">
                {['Total users & active organizations', 'Completed vs. pending tasks & progress charts', 'Complete timestamped activity & audit logs', 'Role-scoped visibility for every leader'].map((line) => (
                  <div key={line} className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill" style={{ color: '#C99A2E' }} />
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="col-lg-7 order-1 order-lg-2">
              <Suspense
                fallback={
                  <StaticSceneFallback
                    title="3D CEO Control Center"
                    subtitle="Loading executive analytics suite..."
                  />
                }
              >
                <AnalyticsControlScene />
              </Suspense>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Security & Reliability */}
      <section id="security" className="pf-band-grey py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="text-center mb-4">
            <div className="pf-pill-muted d-inline-block mb-2">Security &amp; Reliability</div>
            <h2 className="fw-bold" style={{ letterSpacing: '-0.03em' }}>
              Enterprise-grade protection built in
            </h2>
          </div>
          <div className="row g-3">
            {SECURITY_HIGHLIGHTS.map((item) => (
              <div key={item.name} className="col-6 col-md-3">
                <div className="pf-arch-card p-3 h-100 d-flex align-items-center gap-3">
                  <div
                    className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: 38, height: 38, background: 'var(--pf-surface-muted)', color: '#171717' }}
                  >
                    <i className={`bi ${item.icon}`} />
                  </div>
                  <div className="text-truncate">
                    <div className="fw-semibold small text-truncate">{item.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--pf-text-muted)' }}>{item.category}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. About Us + FAQ */}
      <section id="about" className="pf-band-white py-5 border-top pf-scroll-reveal" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-3">
          <div className="row g-4 align-items-start">
            <div className="col-lg-5">
              <div className="pf-pill-muted d-inline-block mb-2">About Us</div>
              <h2 className="fw-bold mb-3" style={{ letterSpacing: '-0.03em' }}>
                Built as a real full-stack SaaS platform
              </h2>
              <p className="small mb-3" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.7 }}>
                ProjectFlow brings multi-organization management, strict role-based security, real-time messaging, analytics, and approval-gated AI into one clean workspace—built for internal teams and organizations.
              </p>
              <div className="pf-arch-card p-3 small">
                <div className="fw-semibold mb-1">Our Promise</div>
                <div style={{ color: 'var(--pf-text-muted)' }}>
                  Fast, reliable, and secure collaboration designed so every team member stays aligned from kickoff to delivery.
                </div>
              </div>
            </div>

            <div id="faq" className="col-lg-7">
              <div className="d-flex flex-column gap-2">
                {FAQS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q} className="pf-arch-card overflow-hidden">
                      <button
                        type="button"
                        className="w-100 p-3 px-4 border-0 bg-transparent d-flex justify-content-between align-items-center text-start fw-semibold small"
                        style={{ color: 'var(--pf-text)' }}
                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                        aria-expanded={isOpen}
                      >
                        <span>{item.q}</span>
                        <i className={`bi ${isOpen ? 'bi-dash-lg' : 'bi-plus-lg'} ms-3`} style={{ color: '#C99A2E' }} />
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3 small" style={{ color: 'var(--pf-text-muted)', lineHeight: 1.65 }}>
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="pf-band-grey py-5 border-top" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5 py-2">
          <div
            className="p-4 p-md-5 rounded-4 d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-4"
            style={{ background: '#171717', color: '#FFFFFF' }}
          >
            <div>
              <span className="pf-pill-gold mb-2 d-inline-block">Multi-Organization SaaS</span>
              <h2 className="fw-bold mb-2" style={{ letterSpacing: '-0.03em' }}>
                Bring your teams and projects into one platform.
              </h2>
              <p className="small mb-0" style={{ color: '#A3A3A3' }}>
                Register your organization today and start executing with Kanban boards, real-time chat, analytics, and AI.
              </p>
            </div>
            <div className="d-flex gap-2 flex-wrap flex-shrink-0">
              <Link to="/register" className="btn pf-btn-accent px-4 py-2">
                Get Started →
              </Link>
              <Link to="/login" className="btn btn-outline-light rounded-pill px-4 py-2">
                Login
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="pf-band-white border-top py-5 mt-auto" style={{ borderColor: 'var(--pf-border)' }}>
        <div className="container-fluid px-3 px-md-5">
          <div className="row g-4 small">
            <div className="col-lg-4">
              <div className="d-flex align-items-center gap-2 fw-bold mb-2">
                <ProjectFlowLogoMark />
                <span>ProjectFlow</span>
              </div>
              <p style={{ color: 'var(--pf-text-muted)', maxWidth: 280 }}>
                Multi-organization SaaS platform connecting organizations and internal teams.
              </p>
            </div>
            <div className="col-6 col-lg-2">
              <div className="fw-semibold mb-2">Navigation</div>
              <ul className="list-unstyled d-flex flex-column gap-1 mb-0">
                <li><a href="#home" className="pf-arch-nav-link">Home</a></li>
                <li><a href="#features" className="pf-arch-nav-link">Features</a></li>
                <li><a href="#solutions" className="pf-arch-nav-link">Solutions</a></li>
                <li><a href="#how-it-works" className="pf-arch-nav-link">How It Works</a></li>
                <li><a href="#about" className="pf-arch-nav-link">About Us</a></li>
              </ul>
            </div>
            <div className="col-6 col-lg-2">
              <div className="fw-semibold mb-2">Platform</div>
              <ul className="list-unstyled d-flex flex-column gap-1 mb-0">
                <li><a href="#collaboration" className="pf-arch-nav-link">AI &amp; Chat</a></li>
                <li><a href="#analytics" className="pf-arch-nav-link">Analytics</a></li>
                <li><a href="#security" className="pf-arch-nav-link">Security</a></li>
              </ul>
            </div>
            <div className="col-6 col-lg-2">
              <div className="fw-semibold mb-2">Account</div>
              <ul className="list-unstyled d-flex flex-column gap-1 mb-0">
                <li><Link to="/login" className="pf-arch-nav-link">Login</Link></li>
                <li><Link to="/register" className="pf-arch-nav-link">Get Started</Link></li>
                <li><Link to="/forgot-password" className="pf-arch-nav-link">Forgot Password</Link></li>
              </ul>
            </div>
            <div className="col-6 col-lg-2">
              <div className="fw-semibold mb-2">Roles</div>
              <div style={{ color: 'var(--pf-text-muted)' }}>Super Admin · Org Admin</div>
              <div style={{ color: 'var(--pf-text-muted)' }}>CEO · Project Manager</div>
              <div style={{ color: 'var(--pf-text-muted)' }}>Employee · Client / Marketing Manager</div>
            </div>
          </div>
          <div className="border-top mt-4 pt-3 d-flex justify-content-between flex-wrap gap-2 small" style={{ borderColor: 'var(--pf-border)', color: 'var(--pf-text-muted)' }}>
            <span>© {new Date().getFullYear()} ProjectFlow</span>
            <span>Premium Multi-Organization SaaS Platform</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
