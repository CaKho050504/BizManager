import { createBrowserRouter, Navigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import AppLayout from '../components/layout'
import LoginPage from '../features/auth/LoginPage'
import GoogleCallbackPage from '../features/auth/GoogleCallbackPage'
import DashboardPage from '../features/dashboard/DashboardPage'
import CustomerListPage from '../features/customer/CustomerListPage'
import SeoKeywordPage from '../features/seo/SeoKeywordPage'
import SeoArticlePage from '../features/seo/SeoArticlePage'
import TerritoryPage from '../features/territory/TerritoryPage'
import ReportPage from '../features/report/ReportPage'
import ProfilePage from '../features/profile/ProfilePage'
import ContractPage from '../features/contract/ContractPage'
import AdminPermissionPage from '../features/admin/AdminPermissionPage'
import FollowUpPage from '../features/followup/FollowUpPage'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated() ? <>{children}</> : <Navigate to="/login" replace />
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/auth/google/callback', element: <GoogleCallbackPage /> },
  {
    path: '/',
    element: <PrivateRoute><AppLayout /></PrivateRoute>,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'customers', element: <CustomerListPage /> },
      { path: 'contracts', element: <ContractPage /> },
      { path: 'seo/keywords', element: <SeoKeywordPage /> },
      { path: 'seo/articles', element: <SeoArticlePage /> },
      { path: 'territories', element: <TerritoryPage /> },
      { path: 'reports', element: <Navigate to="/reports/overview" replace /> },
      { path: 'reports/:section', element: <ReportPage /> },
      { path: 'admin/permissions', element: <AdminPermissionPage /> },
      { path: 'follow-ups', element: <FollowUpPage /> },
      { path: 'profile', element: <ProfilePage /> },
    ],
  },
])
