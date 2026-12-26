import api from './axiosClient';

const unwrap = (promise) => promise.then((r) => r.data.data);

export const authApi = {
  register: (payload) => unwrap(api.post('/auth/register', payload)),
  registerOrganization: (payload) => unwrap(api.post('/auth/register/organization', payload)),
  verifyOrganizationEmail: (token) => unwrap(api.post('/auth/organization/verify-email', { token })),
  previewInvitation: (token) =>
    unwrap(api.get(`/auth/invitations/preview?token=${encodeURIComponent(token)}`)),
  registerUser: (payload) => unwrap(api.post('/auth/register/user', payload)),
  acceptInvitation: (invitationToken) =>
    unwrap(api.post('/auth/user/accept-invitation', { invitationToken })),
  registerClient: (payload) => unwrap(api.post('/auth/register/client', payload)),
  requestOrgAccess: (payload) => unwrap(api.post('/auth/client/request-organization-access', payload)),
  login: (payload) => unwrap(api.post('/auth/login', payload)),
  googleConfig: () => unwrap(api.get('/auth/google/config')),
  googleLogin: (idToken, accountType) =>
    unwrap(api.post('/auth/google', accountType ? { idToken, accountType } : { idToken })),
  logout: (refreshToken) => api.post('/auth/logout', refreshToken ? { refreshToken } : {}),
  verifyEmail: (token) => api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`),
  resendVerification: (email) => api.post('/auth/resend-verification', { email }),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
};

export const invitationApi = {
  create: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/invitations`, payload)),
  list: (orgId) => unwrap(api.get(`/organizations/${orgId}/invitations`)),
  revoke: (orgId, invitationId) => api.delete(`/organizations/${orgId}/invitations/${invitationId}`),
  listClients: (orgId) => unwrap(api.get(`/organizations/${orgId}/clients`)),
  reviewClient: (orgId, accessId, status) =>
    unwrap(api.patch(`/organizations/${orgId}/clients/${accessId}`, { status })),
  listJoinRequests: (orgId) => unwrap(api.get(`/organizations/${orgId}/join-requests`)),
  approveJoinRequest: (orgId, requestId, payload = {}) =>
    unwrap(api.post(`/organizations/${orgId}/join-requests/${requestId}/approve`, payload)),
  rejectJoinRequest: (orgId, requestId, payload = {}) =>
    unwrap(api.post(`/organizations/${orgId}/join-requests/${requestId}/reject`, payload)),
};

export const systemApi = {
  status: () => unwrap(api.get('/system/status')),
};

export const userApi = {
  me: () => unwrap(api.get('/users/me')),
  updateMe: (payload) => unwrap(api.put('/users/me', payload)),
  changePassword: (payload) => api.put('/users/me/password', payload),
};

export const profileApi = {
  get: (organizationId) =>
    unwrap(api.get('/profile', { params: organizationId ? { organizationId } : {} })),
  update: (payload, organizationId) =>
    unwrap(api.patch('/profile', payload, { params: organizationId ? { organizationId } : {} })),
  uploadPhoto: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap(api.post('/profile/photo', formData));
  },
  photoBlob: () => api.get('/profile/photo', { responseType: 'blob' }),
  deletePhoto: () => api.delete('/profile/photo'),
  changePassword: (payload) => api.put('/profile/password', payload),
  resendVerification: () => api.post('/profile/resend-verification'),
  sessions: (refreshToken) =>
    unwrap(
      api.get('/profile/sessions', {
        headers: refreshToken ? { 'X-Refresh-Token': refreshToken } : {},
      })
    ),
  revokeSession: (sessionId) => api.delete(`/profile/sessions/${sessionId}`),
  revokeOtherSessions: (currentRefreshToken) =>
    unwrap(api.post('/profile/sessions/revoke-others', { currentRefreshToken })),
  loginHistory: () => unwrap(api.get('/profile/login-history')),
};

export const orgApi = {
  list: () => unwrap(api.get('/organizations')),
  create: (payload) => unwrap(api.post('/organizations', payload)),
  get: (orgId) => unwrap(api.get(`/organizations/${orgId}`)),
  update: (orgId, payload) => unwrap(api.put(`/organizations/${orgId}`, payload)),
  members: (orgId) => unwrap(api.get(`/organizations/${orgId}/members`)),
  inviteMember: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/members`, payload)),
  updateMemberRole: (orgId, userId, role) =>
    unwrap(api.patch(`/organizations/${orgId}/members/${userId}`, { role })),
  removeMember: (orgId, userId) => api.delete(`/organizations/${orgId}/members/${userId}`),
  teams: (orgId) => unwrap(api.get(`/organizations/${orgId}/teams`)),
  createTeam: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/teams`, payload)),
  deleteTeam: (orgId, teamId) => api.delete(`/organizations/${orgId}/teams/${teamId}`),
  addTeamMember: (orgId, teamId, userId) =>
    unwrap(api.post(`/organizations/${orgId}/teams/${teamId}/members`, { userId })),
  removeTeamMember: (orgId, teamId, userId) =>
    unwrap(api.delete(`/organizations/${orgId}/teams/${teamId}/members/${userId}`)),
};

export const orgGovernanceApi = {
  myPermissions: (orgId) => unwrap(api.get(`/organizations/${orgId}/permissions/me`)),
  overview: (orgId) => unwrap(api.get(`/organizations/${orgId}/overview`)),
  departments: (orgId, includeArchived = false) =>
    unwrap(api.get(`/organizations/${orgId}/departments`, { params: { includeArchived } })),
  createDepartment: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/departments`, payload)),
  updateDepartment: (departmentId, payload) => unwrap(api.put(`/departments/${departmentId}`, payload)),
  archiveDepartment: (departmentId, archived = true) =>
    unwrap(api.patch(`/departments/${departmentId}/archive`, null, { params: { archived } })),
  announcements: (orgId) => unwrap(api.get(`/organizations/${orgId}/announcements`)),
  createAnnouncement: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/announcements`, payload)),
  archiveAnnouncement: (announcementId) => api.patch(`/announcements/${announcementId}/archive`),
};

export const projectApi = {
  list: (orgId, params = {}) => unwrap(api.get(`/organizations/${orgId}/projects`, { params })),
  create: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/projects`, payload)),
  get: (projectId) => unwrap(api.get(`/projects/${projectId}`)),
  update: (projectId, payload) => unwrap(api.put(`/projects/${projectId}`, payload)),
  archive: (projectId, archived = true) =>
    unwrap(api.patch(`/projects/${projectId}/archive?archived=${archived}`)),
  addMember: (projectId, payload) => unwrap(api.post(`/projects/${projectId}/members`, payload)),
  removeMember: (projectId, userId) => unwrap(api.delete(`/projects/${projectId}/members/${userId}`)),
  history: (projectId) => unwrap(api.get(`/projects/${projectId}/history`)),
};

export const taskApi = {
  listByProject: (projectId) => unwrap(api.get(`/projects/${projectId}/tasks`)),
  myTasks: () => unwrap(api.get('/tasks/my')),
  create: (projectId, payload) => unwrap(api.post(`/projects/${projectId}/tasks`, payload)),
  get: (taskId) => unwrap(api.get(`/tasks/${taskId}`)),
  update: (taskId, payload) => unwrap(api.put(`/tasks/${taskId}`, payload)),
  move: (taskId, payload) => unwrap(api.patch(`/tasks/${taskId}/move`, payload)),
  remove: (taskId) => api.delete(`/tasks/${taskId}`),
  addSubtask: (taskId, payload) => unwrap(api.post(`/tasks/${taskId}/subtasks`, payload)),
  updateSubtask: (taskId, subtaskId, payload) =>
    unwrap(api.put(`/tasks/${taskId}/subtasks/${subtaskId}`, payload)),
  deleteSubtask: (taskId, subtaskId) => api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`),
  addComment: (taskId, content) => unwrap(api.post(`/tasks/${taskId}/comments`, { content })),
  uploadAttachment: (taskId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap(api.post(`/tasks/${taskId}/attachments`, formData));
  },
  downloadAttachment: (taskId, attachmentId) =>
    api.get(`/tasks/${taskId}/attachments/${attachmentId}/download`, { responseType: 'blob' }),
  deleteAttachment: (taskId, attachmentId) =>
    api.delete(`/tasks/${taskId}/attachments/${attachmentId}`),
  addDependency: (taskId, payload) => unwrap(api.post(`/tasks/${taskId}/dependencies`, payload)),
  removeDependency: (taskId, dependsOnTaskId) =>
    api.delete(`/tasks/${taskId}/dependencies/${dependsOnTaskId}`),
  history: (taskId) => unwrap(api.get(`/tasks/${taskId}/history`)),
};

export const dashboardApi = {
  user: (orgId) => unwrap(api.get(`/organizations/${orgId}/dashboard`)),
  orgAdmin: (orgId) => unwrap(api.get(`/admin/org/${orgId}/dashboard`)),
  orgAuditLogs: (orgId, page = 0) =>
    unwrap(api.get(`/admin/org/${orgId}/audit-logs`, { params: { page, size: 25 } })),
  superAdmin: () => unwrap(api.get('/admin/super/dashboard')),
  superUsers: (search = '', page = 0) =>
    unwrap(api.get('/admin/super/users', { params: { search, page, size: 30 } })),
  updateUser: (userId, payload) => unwrap(api.patch(`/admin/super/users/${userId}`, payload)),
  deleteUser: (userId) => api.delete(`/admin/super/users/${userId}`),
  superOrgs: () => unwrap(api.get('/admin/super/organizations')),
  superOrgDetail: (orgId) => unwrap(api.get(`/admin/super/organizations/${orgId}`)),
  superAnalytics: () => unwrap(api.get('/admin/super/analytics')),
  superUserDetail: (userId) => unwrap(api.get(`/admin/super/users/${userId}`)),
  superUserPhotoBlob: (userId) => api.get(`/admin/super/users/${userId}/photo`, { responseType: 'blob' }),
  superOrgRequests: () => unwrap(api.get('/admin/super/organization-requests')),
  approveOrgRequest: (orgId, note = '') =>
    unwrap(api.post(`/admin/super/organization-requests/${orgId}/approve`, { note })),
  rejectOrgRequest: (orgId, note = '') =>
    unwrap(api.post(`/admin/super/organization-requests/${orgId}/reject`, { note })),
  superClientApprovals: () => unwrap(api.get('/admin/super/client-approvals')),
  approveClientAccount: (profileId, note = '') =>
    unwrap(api.post(`/admin/super/client-approvals/${profileId}/approve`, { note })),
  rejectClientAccount: (profileId, note = '') =>
    unwrap(api.post(`/admin/super/client-approvals/${profileId}/reject`, { note })),
  superProjects: (params = {}) => unwrap(api.get('/admin/super/projects', { params })),
  superSettings: () => unwrap(api.get('/admin/super/settings')),
  updateSuperSettings: (payload) => unwrap(api.patch('/admin/super/settings', payload)),
  toggleOrg: (orgId, active) =>
    unwrap(api.patch(`/admin/super/organizations/${orgId}/status?active=${active}`)),
  superAuditLogs: (page = 0) =>
    unwrap(api.get('/admin/super/audit-logs', { params: { page, size: 30 } })),
  clearSuperAuditLogs: () => unwrap(api.delete('/admin/super/audit-logs')),
};

export const chatApi = {
  rooms: (orgId) => unwrap(api.get(`/organizations/${orgId}/chat/rooms`)),
  directRoom: (orgId, otherUserId) =>
    unwrap(api.post(`/organizations/${orgId}/chat/direct`, { otherUserId })),
  projectRoom: (projectId) => unwrap(api.post(`/projects/${projectId}/chat`)),
  messages: (roomId, page = 0) =>
    unwrap(api.get(`/chat/rooms/${roomId}/messages`, { params: { page, size: 50 } })),
  send: (roomId, content) => unwrap(api.post(`/chat/rooms/${roomId}/messages`, { content })),
  markRead: (roomId) => api.post(`/chat/rooms/${roomId}/read`),
  online: (orgId) => unwrap(api.get(`/organizations/${orgId}/chat/online`)),
};

export const notificationApi = {
  list: (unreadOnly = false, page = 0) =>
    unwrap(api.get('/notifications', { params: { unreadOnly, page, size: 25 } })),
  unreadCount: () => unwrap(api.get('/notifications/unread-count')),
  markRead: (id) => unwrap(api.patch(`/notifications/${id}/read`)),
  markAllRead: () => unwrap(api.patch('/notifications/read-all')),
};

export const aiApi = {
  generate: (orgId, payload) => unwrap(api.post(`/organizations/${orgId}/ai/generate`, payload)),
  list: (orgId, page = 0) =>
    unwrap(api.get(`/organizations/${orgId}/ai/generations`, { params: { page, size: 20 } })),
  approve: (id, applyChanges = true) =>
    unwrap(api.post(`/ai/generations/${id}/approve`, { applyChanges })),
  reject: (id) => unwrap(api.post(`/ai/generations/${id}/reject`)),
};

export const employeeApi = {
  dashboard: (organizationId) =>
    unwrap(api.get('/employee/dashboard', { params: organizationId ? { organizationId } : {} })),
  projects: (params = {}) => unwrap(api.get('/employee/projects', { params })),
  projectDetail: (projectId) => unwrap(api.get(`/employee/projects/${projectId}`)),
  tasks: (params = {}) => unwrap(api.get('/employee/tasks', { params })),
  taskDetail: (taskId) => unwrap(api.get(`/employee/tasks/${taskId}`)),
  updateTaskStatus: (taskId, payload) =>
    unwrap(api.patch(`/employee/tasks/${taskId}/status`, payload)),
  submitTask: (taskId, submissionNote) =>
    unwrap(api.post(`/employee/tasks/${taskId}/submit`, { submissionNote })),
  addComment: (taskId, content) =>
    unwrap(api.post(`/employee/tasks/${taskId}/comments`, { content })),
  calendar: (params = {}) => unwrap(api.get('/employee/calendar', { params })),
  files: (params = {}) => unwrap(api.get('/employee/files', { params })),
  uploadFile: (taskId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap(api.post('/employee/files/upload', formData, { params: { taskId } }));
  },
  downloadFile: (taskId, attachmentId) =>
    api.get(`/employee/files/${taskId}/${attachmentId}/download`, { responseType: 'blob' }),
  performance: (organizationId) =>
    unwrap(api.get('/employee/performance', { params: organizationId ? { organizationId } : {} })),
  notifications: (unreadOnly = false, page = 0) =>
    unwrap(api.get('/employee/notifications', { params: { unreadOnly, page, size: 25 } })),
  markNotificationRead: (id) => unwrap(api.patch(`/employee/notifications/${id}/read`)),
  profile: () => unwrap(api.get('/employee/profile')),
  updateProfile: (payload) => unwrap(api.patch('/employee/profile', payload)),
  organizations: (search = '') =>
    unwrap(api.get('/employee/organizations', { params: search ? { search } : {} })),
  joinRequests: () => unwrap(api.get('/employee/join-requests')),
  createJoinRequest: (payload) => unwrap(api.post('/employee/join-requests', payload)),
  cancelJoinRequest: (requestId) => unwrap(api.post(`/employee/join-requests/${requestId}/cancel`)),
};

export const pmApi = {
  dashboard: (organizationId) =>
    unwrap(api.get('/project-manager/dashboard', { params: { organizationId } })),
  projects: (organizationId, params = {}) =>
    unwrap(api.get('/project-manager/projects', { params: { organizationId, ...params } })),
  createProject: (organizationId, payload) =>
    unwrap(api.post('/project-manager/projects', payload, { params: { organizationId } })),
  updateProject: (projectId, payload) =>
    unwrap(api.put(`/project-manager/projects/${projectId}`, payload)),
  sentRequests: (organizationId) =>
    unwrap(api.get('/project-manager/requests/sent', { params: { organizationId } })),
  receivedRequests: (organizationId) =>
    unwrap(api.get('/project-manager/requests/received', { params: { organizationId } })),
  sendRequest: (organizationId, payload) =>
    unwrap(api.post('/project-manager/requests', payload, { params: { organizationId } })),
  acceptRequest: (requestId, note = '') =>
    unwrap(api.post(`/project-manager/requests/${requestId}/accept`, { note })),
  rejectRequest: (requestId, note = '') =>
    unwrap(api.post(`/project-manager/requests/${requestId}/reject`, { note })),
  requestChanges: (requestId, note = '') =>
    unwrap(api.post(`/project-manager/requests/${requestId}/request-changes`, { note })),
  team: (organizationId) =>
    unwrap(api.get('/project-manager/team', { params: { organizationId } })),
  addMember: (projectId, payload) =>
    unwrap(api.post(`/project-manager/projects/${projectId}/members`, payload)),
  removeMember: (projectId, userId) =>
    unwrap(api.delete(`/project-manager/projects/${projectId}/members/${userId}`)),
  tasks: (organizationId, params = {}) =>
    unwrap(api.get('/project-manager/tasks', { params: { organizationId, ...params } })),
  createTask: (payload) => unwrap(api.post('/project-manager/tasks', payload)),
  updateTask: (taskId, payload) => unwrap(api.patch(`/project-manager/tasks/${taskId}`, payload)),
  reviewTask: (taskId, payload) => unwrap(api.post(`/project-manager/tasks/${taskId}/review`, payload)),
  milestones: (projectId) => unwrap(api.get(`/project-manager/projects/${projectId}/milestones`)),
  createMilestone: (projectId, payload) =>
    unwrap(api.post(`/project-manager/projects/${projectId}/milestones`, payload)),
  updateMilestone: (milestoneId, payload) =>
    unwrap(api.patch(`/project-manager/milestones/${milestoneId}`, payload)),
  deliverables: (projectId) => unwrap(api.get(`/project-manager/projects/${projectId}/deliverables`)),
  createDeliverable: (projectId, payload) =>
    unwrap(api.post(`/project-manager/projects/${projectId}/deliverables`, payload)),
  submitDeliverable: (deliverableId, submissionNote = '') =>
    unwrap(api.post(`/project-manager/deliverables/${deliverableId}/submit`, { submissionNote })),
  reviewDeliverable: (deliverableId, payload) =>
    unwrap(api.post(`/project-manager/deliverables/${deliverableId}/review`, payload)),
  reports: (organizationId) =>
    unwrap(api.get('/project-manager/reports', { params: { organizationId } })),
  calendar: (organizationId) =>
    unwrap(api.get('/project-manager/calendar', { params: { organizationId } })),
  partnerOrgs: (organizationId) =>
    unwrap(api.get('/project-manager/organizations/lookup', { params: { organizationId } })),
  approvedClients: (organizationId) =>
    unwrap(api.get('/project-manager/clients/lookup', { params: { organizationId } })),
};

export const clientApi = {
  dashboard: () => unwrap(api.get('/client/dashboard')),
  organizations: (search = '') =>
    unwrap(api.get('/client/organizations', { params: search ? { search } : {} })),
  requests: () => unwrap(api.get('/client/requests')),
  createRequest: (payload) => unwrap(api.post('/client/requests', payload)),
  cancelRequest: (requestId) => unwrap(api.post(`/client/requests/${requestId}/cancel`)),
  proposals: () => unwrap(api.get('/client/proposals')),
  acceptProposal: (id, note = '') => unwrap(api.post(`/client/proposals/${id}/accept`, { note })),
  rejectProposal: (id, note = '') => unwrap(api.post(`/client/proposals/${id}/reject`, { note })),
  requestProposalChanges: (id, note = '') =>
    unwrap(api.post(`/client/proposals/${id}/request-changes`, { note })),
  projects: () => unwrap(api.get('/client/projects')),
  projectDetail: (projectId) => unwrap(api.get(`/client/projects/${projectId}`)),
  deliverables: () => unwrap(api.get('/client/deliverables')),
  approveDeliverable: (id, note = '') =>
    unwrap(api.post(`/client/deliverables/${id}/approve`, { note })),
  requestDeliverableRevision: (id, note = '') =>
    unwrap(api.post(`/client/deliverables/${id}/request-revision`, { note })),
  files: () => unwrap(api.get('/client/files')),
  downloadFile: (taskId, attachmentId) =>
    api.get(`/client/files/${taskId}/${attachmentId}/download`, { responseType: 'blob' }),
  meetings: () => unwrap(api.get('/client/meetings')),
  messages: (projectId) => unwrap(api.get(`/client/projects/${projectId}/messages`)),
  sendMessage: (projectId, content) =>
    unwrap(api.post(`/client/projects/${projectId}/messages`, { content })),
  notifications: (unreadOnly = false, page = 0) =>
    unwrap(api.get('/client/notifications', { params: { unreadOnly, page, size: 25 } })),
  markNotificationRead: (id) => unwrap(api.patch(`/client/notifications/${id}/read`)),
  profile: () => unwrap(api.get('/client/profile')),
  updateProfile: (payload) => unwrap(api.patch('/client/profile', payload)),
  approvalStatus: () => unwrap(api.get('/client/approval-status')),
  connections: () => unwrap(api.get('/client/connections')),
  requestConnection: (organizationId, note = '') =>
    unwrap(api.post('/client/connections', { organizationId, note })),
  monthlyReports: () => unwrap(api.get('/client/monthly-reports')),
};
