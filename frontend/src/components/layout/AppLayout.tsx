import { useState } from 'react'
import {
  Layout, Menu, Avatar, Dropdown, Badge, Modal,
  Form, Input, Typography, Space, Divider, theme,
} from 'antd'
import {
  DashboardOutlined, TeamOutlined, GlobalOutlined, BarChartOutlined,
  LogoutOutlined, UserOutlined, BellOutlined,
  EnvironmentOutlined, PhoneOutlined, MailOutlined, SafetyOutlined,
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'

const { Sider, Header, Content } = Layout
const { Text, Title } = Typography

const menuItems = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan' },
  { key: '/customers', icon: <TeamOutlined />, label: 'Khách hàng' },
  {
    key: 'seo', icon: <GlobalOutlined />, label: 'SEO',
    children: [
      { key: '/seo/keywords', label: 'Từ khóa' },
      { key: '/seo/articles', label: 'Bài viết' },
    ],
  },
  { key: '/territories', icon: <EnvironmentOutlined />, label: 'Vùng / Khu vực' },
  { key: '/reports', icon: <BarChartOutlined />, label: 'Báo cáo' },
]

export default function AppLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, clearAuth } = useAuthStore()
  const { token } = theme.useToken()
  const [profileOpen, setProfileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  const handleLogout = () => { clearAuth(); navigate('/login') }

  const selectedKeys = [pathname]
  const openKeys = pathname.startsWith('/seo') ? ['seo'] : []

  const avatarLabel = user?.fullName
    ?.split(' ')
    .slice(-2)
    .map(w => w[0])
    .join('')
    .toUpperCase() ?? 'U'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* ── Sidebar ── */}
      <Sider
        theme="dark"
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        style={{ position: 'fixed', left: 0, top: 0, bottom: 0, zIndex: 100 }}
      >
        {/* Logo */}
        <div
          onClick={() => navigate('/dashboard')}
          style={{
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: collapsed ? '18px 0' : '16px 20px',
            justifyContent: collapsed ? 'center' : 'flex-start',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            marginBottom: 4,
            userSelect: 'none',
          }}
        >
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: 'linear-gradient(135deg, #1677ff 0%, #0958d9 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, color: '#fff', fontSize: 16, flexShrink: 0,
          }}>
            B
          </div>
          {!collapsed && (
            <span style={{ color: '#fff', fontWeight: 700, fontSize: 16, letterSpacing: 0.3 }}>
              BizManager
            </span>
          )}
        </div>

        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={selectedKeys}
          defaultOpenKeys={openKeys}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0 }}
        />
      </Sider>

      {/* ── Main layout ── */}
      <Layout style={{ marginLeft: collapsed ? 80 : 200, transition: 'margin-left 0.2s' }}>
        {/* Header */}
        <Header style={{
          background: token.colorBgContainer,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          position: 'sticky',
          top: 0,
          zIndex: 99,
          boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
        }}>
          {/* Breadcrumb / page title placeholder */}
          <div />

          {/* Right actions */}
          <Space size={16}>
            {/* Notification bell */}
            <Badge count={3} size="small">
              <div
                onClick={() => navigate('/notifications')}
                style={{
                  width: 36, height: 36, borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', fontSize: 18, color: token.colorTextSecondary,
                  transition: 'background 0.2s',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = token.colorFillSecondary)}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                <BellOutlined />
              </div>
            </Badge>

            {/* Avatar dropdown */}
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'profile',
                    icon: <UserOutlined />,
                    label: 'Trang cá nhân',
                    onClick: () => setProfileOpen(true),
                  },
                  { type: 'divider' },
                  {
                    key: 'logout',
                    icon: <LogoutOutlined />,
                    label: 'Đăng xuất',
                    danger: true,
                    onClick: handleLogout,
                  },
                ],
              }}
              placement="bottomRight"
              arrow
            >
              <Space style={{ cursor: 'pointer' }}>
                <Avatar
                  style={{ background: '#1677ff', verticalAlign: 'middle' }}
                  size={36}
                >
                  {avatarLabel}
                </Avatar>
                <div style={{ lineHeight: 1.3, display: 'flex', flexDirection: 'column' }}>
                  <Text strong style={{ fontSize: 13 }}>{user?.fullName}</Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>{user?.role}</Text>
                </div>
              </Space>
            </Dropdown>
          </Space>
        </Header>

        {/* Content */}
        <Content style={{
          margin: 24,
          padding: 0,
          minHeight: 'calc(100vh - 64px - 48px)',
        }}>
          <Outlet />
        </Content>
      </Layout>

      {/* Profile Modal */}
      <Modal
        open={profileOpen}
        onCancel={() => setProfileOpen(false)}
        footer={null}
        title="Trang cá nhân"
        width={460}
      >
        <div style={{ textAlign: 'center', padding: '20px 0 16px' }}>
          <Avatar size={72} style={{ background: '#1677ff', fontSize: 28 }}>
            {avatarLabel}
          </Avatar>
          <Title level={4} style={{ margin: '12px 0 2px' }}>{user?.fullName}</Title>
          <Text type="secondary">{user?.role}</Text>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        <Form layout="vertical" style={{ padding: '0 8px' }}>
          <Form.Item label="Họ và tên">
            <Input
              prefix={<UserOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.fullName ?? ''}
              readOnly
              variant="filled"
            />
          </Form.Item>
          <Form.Item label="Email">
            <Input
              prefix={<MailOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.email ?? ''}
              readOnly
              variant="filled"
            />
          </Form.Item>
          <Form.Item label="Số điện thoại">
            <Input
              prefix={<PhoneOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder="Chưa cập nhật"
              readOnly
              variant="filled"
            />
          </Form.Item>
          <Form.Item label="Vai trò">
            <Input
              prefix={<SafetyOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.role ?? ''}
              readOnly
              variant="filled"
            />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  )
}
