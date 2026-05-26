import { useState } from 'react'
import {
  Layout, Menu, Avatar, Dropdown, Badge,
  Typography, Space, theme,
  Popover, Button, List, Empty, Tag,
} from 'antd'
import {
  DashboardOutlined, TeamOutlined, GlobalOutlined, BarChartOutlined,
  LogoutOutlined, UserOutlined, BellOutlined, DeleteOutlined,
  EnvironmentOutlined,
  FileTextOutlined, SearchOutlined,
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import { brand } from '../../config/brand'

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
const { Text } = Typography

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
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)

  const activeModule  = getActiveModule(pathname)
  const subMenu       = SUB_MENUS[activeModule] ?? []
  const hasSidebar    = subMenu.length > 0
  const SIDEBAR_W     = 200
  const HEADER_H      = 72

  const handleLogout = () => {
    clearAuth()
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    queryClient.removeQueries({ queryKey: ['profile'] })
    navigate('/login')
  }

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
  const avatarNode = user?.avatarUrl ? undefined : avatarLabel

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
      <Header className="app-shell-header" style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 200,
        height: HEADER_H,
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        background: '#001b31',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}>
        {/* Logo */}
        <div
          className="app-shell-logo"
          onClick={() => navigate('/dashboard')}
          role="button"
          aria-label="Về Dashboard"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            userSelect: 'none',
            marginRight: 8,
            flexShrink: 0,
            height: HEADER_H,
            width: 164,
          }}
        >
          {!logoFailed ? (
            <img
              src={brand.logoSrc}
              alt={brand.logoAlt}
              onError={() => setLogoFailed(true)}
              style={{ display: 'block', height: 58, width: 148, objectFit: 'contain' }}
            />
          ) : (
            <span style={{ color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: 0.2 }}>
              {brand.logoAlt}
            </span>
          )}
        </div>

        {/* Horizontal menu */}
        <Menu
          className="app-shell-menu"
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
            height: HEADER_H,
          }}
        />

        {/* Right: bell + avatar */}
        <Space size={16} style={{ flexShrink: 0, marginLeft: 18 }}>
          <Popover
            trigger="click"
            placement="bottomRight"
            open={notificationOpen}
            onOpenChange={setNotificationOpen}
            content={notificationContent}
          >
            <Badge count={notifications?.unread ?? 0} size="small">
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: 18, color: 'rgba(255,255,255,0.65)',
                background: 'rgba(255,255,255,0.05)',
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
                { key: 'profile', icon: <UserOutlined />, label: 'Trang ca nhan', onClick: () => navigate('/profile') },
                { type: 'divider' },
                { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: handleLogout },
              ],
            }}
          >
            <Space
              className="app-shell-profile"
              size={10}
              style={{
                cursor: 'pointer',
                minWidth: 172,
                maxWidth: 260,
                padding: '8px 12px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.06)',
              }}
            >
              <Avatar src={user?.avatarUrl} style={{ background: '#1677ff', flexShrink: 0 }} size={40}>{avatarNode}</Avatar>
              <div style={{ lineHeight: 1.25, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <Text ellipsis style={{ fontSize: 13, color: '#fff', fontWeight: 700, maxWidth: 190 }}>{user?.fullName}</Text>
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

    </Layout>
  )
}
