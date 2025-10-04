import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './stores/auth.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PartnersPage from './pages/PartnersPage.jsx';
import LoansPage from './pages/LoansPage.jsx';
import ReportsDividendsPage from './pages/ReportsDividendsPage.jsx';
import ReportsLoansPage from './pages/ReportsLoansPage.jsx';
import AppShell from './layouts/AppShell.jsx';
import SplashScreen from './components/SplashScreen.jsx';
import { ToastProvider } from './components/ToastProvider.jsx';

const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <SplashScreen />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
};

const AppLayout = () => (
  <AppShell>
    <Outlet />
  </AppShell>
);

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <PrivateRoute>
              <AppLayout />
            </PrivateRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="partners" element={<PartnersPage />} />
          <Route path="loans" element={<LoansPage />} />
          <Route path="reports">
            <Route path="dividends" element={<ReportsDividendsPage />} />
            <Route path="loans" element={<ReportsLoansPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </ToastProvider>
  );
}
