import { Layout, Menu, Avatar, Dropdown, Button, theme } from 'antd'
import {
  UserOutlined, TeamOutlined, GlobalOutlined,
  BarChartOutlined, LogoutOutlined, FileTextOutlined,
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'

const { Sider, Header, Content } = Layout

const menuItems = [
  { key: '/customers', icon: <TeamOutlined />, label: 'Khách hàng' },
  {
    key: 'seo', icon: <GlobalOutlined />, label: 'SEO',
    children: [
      { key: '/seo/keywords', label: 'Từ khóa' },
      { key: '/seo/articles', label: 'Bài viết' },
    ],
  },
  { key: '/territories', icon: <UserOutlined />, label: 'Vùng / Khu vực' },
  { key: '/reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
]

export default function AppLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, clearAuth } = useAuthStore()
  const { token } = theme.useToken()

  const handleLogout = () => { clearAuth(); navigate('/login') }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="dark" collapsible>
        <div style={{ color: '#fff', padding: '16px', fontSize: 18, fontWeight: 700 }}>
          BizManager
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[pathname]}
          defaultOpenKeys={['seo']}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header style={{ background: token.colorBgContainer, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 24px' }}>
          <Dropdown menu={{
            items: [{ key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', onClick: handleLogout }]
          }}>
            <Button type="text" icon={<Avatar size="small" icon={<UserOutlined />} />}>
              {user?.fullName}
            </Button>
          </Dropdown>
        </Header>
        <Content style={{ margin: '24px', background: token.colorBgContainer, borderRadius: token.borderRadius, padding: 24 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
