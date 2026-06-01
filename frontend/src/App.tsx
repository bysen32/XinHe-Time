import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import ResponsiveLayout from './components/Layout/ResponsiveLayout';
import CalendarPage from './pages/Calendar/CalendarPage';
import GoalsPage from './pages/Goals/GoalsPage';
import ProfilePage from './pages/Profile/ProfilePage';
import LoginPage from './pages/Login/LoginPage';
import AdminDashboard from './pages/Admin/AdminDashboard';
import MarketplacePage from './pages/Marketplace/MarketplacePage';
import StatsPage from './pages/Stats/StatsPage';
import HabitsPage from './pages/Habits/HabitsPage';
import TestPage from './pages/Test/TestPage';
import TodayPage from './pages/Today/TodayPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const isLoggedIn = !!token || !!localStorage.getItem('token');
  
  if (!token && localStorage.getItem('token')) {
    try {
      const user = JSON.parse(localStorage.getItem('user') || 'null');
      const savedToken = localStorage.getItem('token');
      if (user && savedToken) {
        useAuthStore.getState().setAuth(user, savedToken);
      }
    } catch (e) {
      // ignore parse errors
    }
  }

  if (!isLoggedIn) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <PrivateRoute>
            <ResponsiveLayout />
          </PrivateRoute>
        }
      >
        {/* 默认首页 = 滴答清单风格 Today 视图 */}
        <Route index element={<TodayPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="marketplace" element={<MarketplacePage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="habits" element={<HabitsPage />} />
        <Route path="admin" element={<AdminDashboard />} />
        <Route path="test" element={<TestPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
