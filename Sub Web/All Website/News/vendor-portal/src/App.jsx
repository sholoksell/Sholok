import { Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import VendorLayout from './layouts/VendorLayout.jsx';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/auth/Auth.jsx';
import Dashboard from './pages/vendor/Dashboard.jsx';
import MyNews from './pages/vendor/MyNews.jsx';
import SubmitNews from './pages/vendor/SubmitNews.jsx';
import PendingNews from './pages/vendor/PendingNews.jsx';
import MediaLibrary from './pages/vendor/MediaLibrary.jsx';
import Analytics from './pages/vendor/Analytics.jsx';
import Messages from './pages/vendor/Messages.jsx';
import Notifications from './pages/vendor/Notifications.jsx';
import Profile from './pages/vendor/Profile.jsx';
import Settings from './pages/vendor/Settings.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route path="/" element={<VendorLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="my-news" element={<MyNews />} />
              <Route path="submit-news" element={<SubmitNews />} />
              <Route path="submit-news/:id" element={<SubmitNews />} />
              <Route path="pending" element={<PendingNews />} />
              <Route path="media" element={<MediaLibrary />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="messages" element={<Messages />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
