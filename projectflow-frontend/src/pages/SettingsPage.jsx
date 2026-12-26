import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/AuthContext';
import { useOrg } from '../context/OrgContext';
import { useTheme } from '../context/ThemeContext';
import { userApi } from '../api/services';
import { extractErrorMessage } from '../api/axiosClient';
import ProfileAccountSettings, { PROFILE_ELIGIBLE_ROLES } from '../components/profile/ProfileAccountSettings';

export default function SettingsPage() {
  const { user, refreshProfile } = useAuth();
  const { activeOrg } = useOrg() || {};
  const { theme, setTheme } = useTheme();
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });

  const effectiveRole = user?.role === 'CLIENT' ? 'CLIENT' : (activeOrg?.myRole || user?.role);
  const isExcludedAdmin = user?.role === 'SUPER_ADMIN'
    || user?.role === 'ORGANIZATION_ADMIN'
    || (user?.role !== 'CLIENT' && activeOrg?.myRole === 'ORGANIZATION_ADMIN');
  const useCommonProfile = !isExcludedAdmin && PROFILE_ELIGIBLE_ROLES.includes(effectiveRole);

  const profileForm = useForm({
    defaultValues: {
      fullName: user?.fullName || '',
      jobTitle: user?.jobTitle || '',
      avatarUrl: user?.avatarUrl || '',
      themePreference: user?.themePreference || theme,
    },
  });
  const pwdForm = useForm();

  if (useCommonProfile) {
    return <ProfileAccountSettings />;
  }

  const onSaveProfile = async (values) => {
    setProfileMsg({ type: '', text: '' });
    try {
      await userApi.updateMe(values);
      setTheme(values.themePreference);
      await refreshProfile();
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'danger', text: extractErrorMessage(err) });
    }
  };

  const onChangePassword = async (values) => {
    setPwdMsg({ type: '', text: '' });
    try {
      await userApi.changePassword(values);
      pwdForm.reset();
      setPwdMsg({ type: 'success', text: 'Password changed successfully.' });
    } catch (err) {
      setPwdMsg({ type: 'danger', text: extractErrorMessage(err) });
    }
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <h3 className="fw-bold mb-1">User Settings</h3>
      <p className="text-muted small mb-4">Manage your profile, theme preference, and password.</p>

      <div className="pf-card p-4 mb-4">
        <h6 className="fw-semibold mb-3">Profile &amp; Preferences</h6>
        {profileMsg.text && <div className={`alert alert-${profileMsg.type} py-2 small`}>{profileMsg.text}</div>}
        <form onSubmit={profileForm.handleSubmit(onSaveProfile)}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label small fw-medium">Full Name</label>
              <input className="form-control" {...profileForm.register('fullName', { required: true })} />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">Email</label>
              <input className="form-control" value={user?.email || ''} disabled />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">Job Title</label>
              <input className="form-control" placeholder="Senior Software Engineer" {...profileForm.register('jobTitle')} />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">Theme</label>
              <select className="form-select" {...profileForm.register('themePreference')}>
                <option value="light">Light Mode</option>
                <option value="dark">Dark Mode</option>
              </select>
            </div>
          </div>
          <button type="submit" className="btn pf-btn-primary btn-sm mt-3">Save Profile</button>
        </form>
      </div>

      <div className="pf-card p-4">
        <h6 className="fw-semibold mb-3">Change Password</h6>
        {pwdMsg.text && <div className={`alert alert-${pwdMsg.type} py-2 small`}>{pwdMsg.text}</div>}
        <form onSubmit={pwdForm.handleSubmit(onChangePassword)}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label small fw-medium">Current Password</label>
              <input type="password" className="form-control" {...pwdForm.register('currentPassword', { required: true })} />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-medium">New Password</label>
              <input type="password" className="form-control" {...pwdForm.register('newPassword', { required: true, minLength: 8 })} />
            </div>
          </div>
          <button type="submit" className="btn btn-outline-primary btn-sm mt-3">Update Password</button>
        </form>
      </div>
    </div>
  );
}
