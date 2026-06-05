import { createBrowserRouter, Navigate } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import AppLayout from '../components/layout'
import LoginPage from '../features/auth/LoginPage'
import GoogleCallbackPage from '../features/auth/GoogleCallbackPage'
import CustomerListPage from '../features/customer/CustomerListPage'
import SeoKeywordPage from '../features/seo/SeoKeywordPage'
import SeoArticlePage from '../features/seo/SeoArticlePage'
import TerritoryPage from '../features/territory/TerritoryPage'
import ReportPage from '../features/report/ReportPage'
import ProfilePage from '../features/profile/ProfilePage'
import ContractPage from '../features/contract/ContractPage'
import AdminPermissionPage from '../features/admin/AdminPermissionPage'
import FollowUpPage from '../features/followup/FollowUpPage'
import ProjectListPage from '../features/project/ProjectListPage'
import ProjectBoardPage from '../features/project/ProjectBoardPage'
import TicketListPage from '../features/ticket/TicketListPage'
import PortalTicketListPage from '../features/portal/PortalTicketListPage'
import PortalSeoPage from '../features/portal/PortalSeoPage'
import PortalLeadPage from '../features/portal/PortalLeadPage'
import PortalDashboardPage from '../features/portal/PortalDashboardPage'
import PortalProjectListPage from '../features/portal/PortalProjectListPage'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated() ? <>{children}</> : <Navigate to="/login" replace />
}

function DashboardRedirect() {
  const user = useAuthStore((s) => s.user)
  if (user?.customerId) {
    return <Navigate to="/portal/dashboard" replace />
  }
  return <Navigate to="/seo/keywords" replace />
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/auth/google/callback', element: <GoogleCallbackPage /> },
  {
    path: '/',
    element: <PrivateRoute><AppLayout /></PrivateRoute>,
    children: [
      { index: true, element: <DashboardRedirect /> },
      { path: 'dashboard', element: <Navigate to="/seo/keywords" replace /> },
      { path: 'customers', element: <CustomerListPage /> },
      { path: 'contracts', element: <ContractPage /> },
      { path: 'seo', element: <Navigate to="/seo/keywords" replace /> },
      { path: 'seo/overview', element: <Navigate to="/seo/keywords" replace /> },
      { path: 'seo/keywords', element: <SeoKeywordPage /> },
      { path: 'seo/articles', element: <SeoArticlePage /> },
      { path: 'territories', element: <TerritoryPage /> },
      { path: 'reports', element: <Navigate to="/reports/overview" replace /> },
      { path: 'reports/:section', element: <ReportPage /> },
      { path: 'admin/permissions', element: <AdminPermissionPage /> },
      { path: 'follow-ups', element: <FollowUpPage /> },
      { path: 'profile', element: <ProfilePage /> },
      
      // Dự án & Hỗ trợ nội bộ
      { path: 'admin/projects', element: <ProjectListPage /> },
      { path: 'admin/projects/:id', element: <ProjectBoardPage /> },
      { path: 'admin/tickets', element: <TicketListPage /> },

      // Cổng thông tin khách hàng (Customer Portal)
      { path: 'portal/dashboard',        element: <PortalDashboardPage /> },
      { path: 'portal/projects',         element: <PortalProjectListPage /> },
      { path: 'portal/tickets',          element: <PortalTicketListPage /> },
      { path: 'portal/seo/keywords',    element: <PortalSeoPage /> },
      { path: 'portal/seo/articles',    element: <PortalSeoPage /> },
      { path: 'portal/lead',            element: <PortalLeadPage /> },
    ],
  },
])
