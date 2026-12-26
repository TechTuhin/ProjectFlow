import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { OrgProvider } from './context/OrgContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/AppLayout';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';
import ProjectDetailsPage from './pages/ProjectDetailsPage';
import KanbanBoardPage from './pages/KanbanBoardPage';
import TaskDetailsPage from './pages/TaskDetailsPage';
import TeamManagementPage from './pages/TeamManagementPage';
import ChatPage from './pages/ChatPage';
import AiAssistantPage from './pages/AiAssistantPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';
import ProfileSettingsPage from './pages/ProfileSettingsPage';
import OrganizationDashboardPage from './features/organization/OrganizationDashboardPage';
import EmployeeDashboardPage from './features/employee/EmployeeDashboardPage';
import ProjectManagerDashboardPage from './features/projectManager/ProjectManagerDashboardPage';
import ClientDashboardPage from './features/client/ClientDashboardPage';
import ClientPortalPage from './pages/ClientPortalPage';
import SuperAdminDashboardPage from './pages/SuperAdminDashboardPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <OrgProvider>
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/client/register" element={<ClientPortalPage />} />
              <Route path="/client-portal" element={<Navigate to="/client/register" replace />} />
              <Route path="/client-portal/login" element={<Navigate to="/login" replace />} />
              <Route path="/client-portal/register" element={<Navigate to="/client/register" replace />} />

              {/* Authenticated Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
                  <Route path="/projects/:projectId/board" element={<KanbanBoardPage />} />
                  <Route path="/tasks/:taskId" element={<TaskDetailsPage />} />
                  <Route path="/teams" element={<TeamManagementPage />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/ai" element={<AiAssistantPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/profile" element={<ProfileSettingsPage />} />
                  <Route path="/admin/organization" element={<OrganizationDashboardPage />} />
                  <Route path="/employee" element={<Navigate to="/employee/dashboard" replace />} />
                  <Route path="/employee/:section" element={<EmployeeDashboardPage />} />
                  <Route path="/project-manager" element={<Navigate to="/project-manager/dashboard" replace />} />
                  <Route path="/project-manager/:section" element={<ProjectManagerDashboardPage />} />
                  <Route path="/client" element={<Navigate to="/client/dashboard" replace />} />
                  <Route path="/client/:section" element={<ClientDashboardPage />} />
                  <Route path="/organization" element={<Navigate to="/organization/dashboard" replace />} />
                  <Route path="/organization/:section" element={<OrganizationDashboardPage defaultMode="admin" />} />
                  <Route path="/executive" element={<Navigate to="/executive/dashboard" replace />} />
                  <Route path="/executive/:section" element={<OrganizationDashboardPage defaultMode="executive" />} />
                  <Route element={<ProtectedRoute roles={['SUPER_ADMIN']} />}>
                    <Route path="/admin/super" element={<SuperAdminDashboardPage />} />
                    <Route path="/admin/super/:section" element={<SuperAdminDashboardPage />} />
                    <Route path="/admin/super/organizations/:orgId" element={<SuperAdminDashboardPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </OrgProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
