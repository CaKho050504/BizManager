import { useState } from 'react'
import {
  Layout, Menu, Avatar, Dropdown, Badge, Modal,
  Form, Input, Typography, Space, Divider, theme,
  Popover, Button, List, Empty, Tag,
} from 'antd'
import {
  DashboardOutlined, TeamOutlined, GlobalOutlined, BarChartOutlined,
  LogoutOutlined, UserOutlined, BellOutlined, DeleteOutlined,
  EnvironmentOutlined, PhoneOutlined, MailOutlined, SafetyOutlined,
  FileTextOutlined, SearchOutlined,
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'

interface NotificationItem {
  id: string
  title: string
  content: string
  type: string
  isRead: boolean
  linkUrl?: string
  createdAt: string
}

interface NotificationResponse {
  total: number
  unread: number
  items: NotificationItem[]
}

const { Sider, Header, Content } = Layout
const { Text, Title } = Typography

// ── Navigation config ─────────────────────────────────────────────────────────

interface TopModule {
  key: string
  icon: React.ReactNode
  label: string
  defaultPath?: string
}

interface SubItem {
  key: string
  icon?: React.ReactNode
  label: string
}

const TOP_MODULES: TopModule[] = [
  { key: '/dashboard',   icon: <DashboardOutlined />,  label: 'Tổng quan' },
  { key: '/customers',   icon: <TeamOutlined />,        label: 'Khách hàng' },
  { key: 'seo',          icon: <GlobalOutlined />,      label: 'SEO', defaultPath: '/seo/keywords' },
  { key: '/territories', icon: <EnvironmentOutlined />, label: 'Vùng / Khu vực' },
  { key: '/reports',     icon: <BarChartOutlined />,    label: 'Báo cáo' },
]

const SUB_MENUS: Record<string, SubItem[]> = {
  seo: [
    { key: '/seo/keywords', icon: <SearchOutlined />,  label: 'Từ khóa' },
    { key: '/seo/articles', icon: <FileTextOutlined />, label: 'Bài viết' },
  ],
}

function getActiveModule(pathname: string): string {
  if (pathname.startsWith('/seo'))         return 'seo'
  if (pathname.startsWith('/customers'))   return '/customers'
  if (pathname.startsWith('/territories')) return '/territories'
  if (pathname.startsWith('/reports'))     return '/reports'
  return '/dashboard'
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AppLayout() {
  const navigate   = useNavigate()
  const { pathname } = useLocation()
  const { user, clearAuth } = useAuthStore()
  const { token } = theme.useToken()
  const queryClient = useQueryClient()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)

  const activeModule  = getActiveModule(pathname)
  const subMenu       = SUB_MENUS[activeModule] ?? []
  const hasSidebar    = subMenu.length > 0
  const SIDEBAR_W     = 200
  const HEADER_H      = 56

  const handleLogout = () => { clearAuth(); navigate('/login') }

  const { data: notifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get('/notifications', { params: { pageSize: 8 } })
      .then(r => r.data as NotificationResponse),
    refetchInterval: 30_000,
  })

  const refreshNotifications = () =>
    queryClient.invalidateQueries({ queryKey: ['notifications'] })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.put(`/notifications/${id}/read`),
    onSuccess: refreshNotifications,
  })

  const markAllReadMutation = useMutation({
    mutationFn: () => api.put('/notifications/read-all'),
    onSuccess: refreshNotifications,
  })

  const deleteNotificationMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/notifications/${id}`),
    onSuccess: refreshNotifications,
  })

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.isRead) markReadMutation.mutate(item.id)
    if (item.linkUrl) {
      setNotificationOpen(false)
      navigate(item.linkUrl)
    }
  }

  const avatarLabel = user?.fullName
    ?.split(' ')
    .slice(-2)
    .map(w => w[0])
    .join('')
    .toUpperCase() ?? 'U'

  // When clicking a top-level module
  function handleTopClick(key: string) {
    const mod = TOP_MODULES.find(m => m.key === key)
    if (mod?.defaultPath) navigate(mod.defaultPath)
    else navigate(key)
  }

  const notificationContent = (
    <div style={{ width: 360 }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
      }}>
        <Text strong>Thông báo</Text>
        <Space size={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {notifications?.unread ?? 0} chưa đọc
          </Text>
          <Button
            size="small"
            type="link"
            disabled={!notifications?.unread}
            onClick={() => markAllReadMutation.mutate()}
          >
            Đọc tất cả
          </Button>
        </Space>
      </div>

      {notifications?.items?.length ? (
        <List
          dataSource={notifications.items}
          renderItem={item => (
            <List.Item
              style={{
                padding: '10px 0',
                cursor: 'pointer',
                opacity: item.isRead ? 0.72 : 1,
              }}
              actions={[
                <Button
                  key="delete"
                  type="text"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={event => {
                    event.stopPropagation()
                    deleteNotificationMutation.mutate(item.id)
                  }}
                />,
              ]}
              onClick={() => handleNotificationClick(item)}
            >
              <List.Item.Meta
                title={
                  <Space size={6}>
                    {!item.isRead && <Badge status="processing" />}
                    <span>{item.title}</span>
                    <Tag color={item.type === 'Warning' ? 'orange' : item.type === 'Success' ? 'green' : 'blue'}>
                      {item.type}
                    </Tag>
                  </Space>
                }
                description={
                  <Space direction="vertical" size={2}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{item.content}</Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.createdAt))}
                    </Text>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" />
      )}
    </div>
  )

  return (
    <Layout style={{ minHeight: '100vh' }}>

      {/* ── Top Navbar ───────────────────────────────────────────────────── */}
      <Header style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 200,
        height: HEADER_H,
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        background: '#001529',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}>
        {/* Logo */}
        <div
          onClick={() => navigate('/dashboard')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            userSelect: 'none',
            marginRight: 32,
            flexShrink: 0,
          }}
        >
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: 'linear-gradient(135deg, #1677ff 0%, #0958d9 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontWeight: 700, color: '#fff', fontSize: 16,
          }}>
            B
          </div>
          <span style={{ color: '#fff', fontWeight: 700, fontSize: 16, letterSpacing: 0.3 }}>
            BizManager
          </span>
        </div>

        {/* Horizontal menu */}
        <Menu
          theme="dark"
          mode="horizontal"
          selectedKeys={[activeModule]}
          items={TOP_MODULES.map(m => ({ key: m.key, icon: m.icon, label: m.label }))}
          onClick={({ key }) => handleTopClick(key)}
          style={{
            flex: 1,
            borderBottom: 'none',
            background: 'transparent',
            minWidth: 0,
            lineHeight: `${HEADER_H}px`,
          }}
        />

        {/* Right: bell + avatar */}
        <Space size={12} style={{ flexShrink: 0, marginLeft: 16 }}>
          <Popover
            trigger="click"
            placement="bottomRight"
            open={notificationOpen}
            onOpenChange={setNotificationOpen}
            content={notificationContent}
          >
            <Badge count={notifications?.unread ?? 0} size="small">
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: 18, color: 'rgba(255,255,255,0.65)',
                transition: 'color 0.2s',
              }}
                onMouseEnter={e => (e.currentTarget.style.color = '#fff')}
                onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.65)')}
              >
                <BellOutlined />
              </div>
            </Badge>
          </Popover>

          <Dropdown
            placement="bottomRight"
            arrow
            menu={{
              items: [
                { key: 'profile', icon: <UserOutlined />, label: 'Trang cá nhân', onClick: () => setProfileOpen(true) },
                { type: 'divider' },
                { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: handleLogout },
              ],
            }}
          >
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: '#1677ff' }} size={34}>{avatarLabel}</Avatar>
              <div style={{ lineHeight: 1.3, display: 'flex', flexDirection: 'column' }}>
                <Text style={{ fontSize: 13, color: '#fff', fontWeight: 600 }}>{user?.fullName}</Text>
                <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{user?.role}</Text>
              </div>
            </Space>
          </Dropdown>
        </Space>
      </Header>

      {/* ── Body (below header) ───────────────────────────────────────────── */}
      <Layout style={{ marginTop: HEADER_H }}>

        {/* Left secondary sidebar (only when module has sub-items) */}
        {hasSidebar && (
          <Sider
            theme="light"
            width={SIDEBAR_W}
            style={{
              position: 'fixed',
              left: 0,
              top: HEADER_H,
              bottom: 0,
              zIndex: 100,
              borderRight: `1px solid ${token.colorBorderSecondary}`,
              background: token.colorBgContainer,
              overflow: 'auto',
            }}
          >
            {/* Module label */}
            <div style={{
              padding: '16px 20px 8px',
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 1,
              color: token.colorTextTertiary,
              textTransform: 'uppercase',
            }}>
              {TOP_MODULES.find(m => m.key === activeModule)?.label}
            </div>

            <Menu
              mode="inline"
              selectedKeys={[pathname]}
              items={subMenu.map(s => ({ key: s.key, icon: s.icon, label: s.label }))}
              onClick={({ key }) => navigate(key)}
              style={{ borderRight: 0 }}
            />
          </Sider>
        )}

        {/* Main content */}
        <Content style={{
          marginLeft: hasSidebar ? SIDEBAR_W : 0,
          transition: 'margin-left 0.2s',
          padding: 24,
          minHeight: `calc(100vh - ${HEADER_H}px)`,
          background: token.colorBgLayout,
        }}>
          <Outlet />
        </Content>
      </Layout>

      {/* ── Profile Modal ─────────────────────────────────────────────────── */}
      <Modal
        open={profileOpen}
        onCancel={() => setProfileOpen(false)}
        footer={null}
        title="Trang cá nhân"
        width={460}
      >
        <div style={{ textAlign: 'center', padding: '20px 0 16px' }}>
          <Avatar size={72} style={{ background: '#1677ff', fontSize: 28 }}>{avatarLabel}</Avatar>
          <Title level={4} style={{ margin: '12px 0 2px' }}>{user?.fullName}</Title>
          <Text type="secondary">{user?.role}</Text>
        </div>

        <Divider style={{ margin: '12px 0' }} />

        <Form layout="vertical" style={{ padding: '0 8px' }}>
          <Form.Item label="Họ và tên">
            <Input prefix={<UserOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.fullName ?? ''} readOnly variant="filled" />
          </Form.Item>
          <Form.Item label="Email">
            <Input prefix={<MailOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.email ?? ''} readOnly variant="filled" />
          </Form.Item>
          <Form.Item label="Số điện thoại">
            <Input prefix={<PhoneOutlined style={{ color: token.colorTextTertiary }} />}
              placeholder="Chưa cập nhật" readOnly variant="filled" />
          </Form.Item>
          <Form.Item label="Vai trò" style={{ marginBottom: 0 }}>
            <Input prefix={<SafetyOutlined style={{ color: token.colorTextTertiary }} />}
              value={user?.role ?? ''} readOnly variant="filled" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  )
}
