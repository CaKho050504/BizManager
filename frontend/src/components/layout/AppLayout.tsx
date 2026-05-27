import { useState } from 'react'
import {
  Layout, Menu, Avatar, Dropdown, Badge,
  Typography, Space, theme, Grid, Drawer,
  Popover, Button, List, Empty, Tag,
} from 'antd'
import {
  DashboardOutlined, TeamOutlined, GlobalOutlined, BarChartOutlined,
  LogoutOutlined, UserOutlined, BellOutlined, DeleteOutlined,
  FileProtectOutlined, FileTextOutlined, SearchOutlined, MenuOutlined,
  SafetyCertificateOutlined, MoonOutlined, SunOutlined, FieldTimeOutlined,
  HistoryOutlined,
} from '@ant-design/icons'
import { useThemeStore } from '../../store/themeStore'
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
  { key: '/dashboard', icon: <DashboardOutlined />,        label: 'Tổng quan' },
  { key: 'crm',        icon: <TeamOutlined />,              label: 'CRM', defaultPath: '/customers' },
  { key: 'seo',        icon: <GlobalOutlined />,            label: 'SEO', defaultPath: '/seo/keywords' },
  { key: 'reports',    icon: <BarChartOutlined />,          label: 'Báo cáo', defaultPath: '/reports/overview' },
  { key: 'admin',      icon: <SafetyCertificateOutlined />, label: 'Quản trị', defaultPath: '/admin/permissions' },
]

const SUB_MENUS: Record<string, SubItem[]> = {
  crm: [
    { key: '/customers',  icon: <TeamOutlined />,        label: 'Khách hàng' },
    { key: '/contracts',  icon: <FileProtectOutlined />, label: 'Hợp đồng' },
    { key: '/follow-ups', icon: <FieldTimeOutlined />,   label: 'Công việc' },
  ],
  seo: [
    { key: '/seo/keywords', icon: <SearchOutlined />,    label: 'Từ khóa' },
    { key: '/seo/articles', icon: <FileTextOutlined />,  label: 'Bài viết' },
  ],
  reports: [
    { key: '/reports/overview',  icon: <BarChartOutlined />,    label: 'Tổng quan' },
    { key: '/reports/customers', icon: <TeamOutlined />,        label: 'Khách hàng' },
    { key: '/reports/contracts', icon: <FileProtectOutlined />, label: 'Hợp đồng' },
    { key: '/reports/seo',       icon: <GlobalOutlined />,      label: 'SEO' },
    { key: '/reports/leads',     icon: <TeamOutlined />,        label: 'Lead / CRM' },
    { key: '/reports/history',   icon: <HistoryOutlined />,     label: 'Lịch sử gửi' },
  ],
  admin: [
    { key: '/admin/permissions', icon: <SafetyCertificateOutlined />, label: 'User / Role / Quyền' },
  ],
}

function getActiveModule(pathname: string): string {
  if (pathname.startsWith('/seo'))        return 'seo'
  if (pathname.startsWith('/customers'))  return 'crm'
  if (pathname.startsWith('/contracts'))  return 'crm'
  if (pathname.startsWith('/follow-ups')) return 'crm'
  if (pathname.startsWith('/reports'))    return 'reports'
  if (pathname.startsWith('/admin'))      return 'admin'
  return '/dashboard'
}

function resolveAvatarUrl(url?: string | null) {
  if (!url) return undefined
  if (/^(https?:|data:|blob:)/i.test(url)) return url

  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined
  if (!apiBaseUrl || apiBaseUrl.startsWith('/')) return url

  const apiOrigin = new URL(apiBaseUrl).origin
  return url.startsWith('/') ? `${apiOrigin}${url}` : `${apiOrigin}/${url}`
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AppLayout() {
  const navigate   = useNavigate()
  const { pathname } = useLocation()
  const { user, clearAuth } = useAuthStore()
  const { token } = theme.useToken()
  const screens = Grid.useBreakpoint()
  const queryClient = useQueryClient()
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const { isDark, toggleDark } = useThemeStore()

  const isMobile = !screens.md   // xs, sm
  const isTablet = screens.md && !screens.lg

  const activeModule  = getActiveModule(pathname)
  const subMenu       = SUB_MENUS[activeModule] ?? []
  const hasSidebar    = subMenu.length > 0 && !isMobile
  const SIDEBAR_W     = 200
  const HEADER_H      = isMobile ? 56 : 72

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
  const avatarSrc = resolveAvatarUrl(user?.avatarUrl)
  const avatarNode = avatarSrc ? undefined : avatarLabel

  function handleTopClick(key: string) {
    const mod = TOP_MODULES.find(m => m.key === key)
    if (mod?.defaultPath) navigate(mod.defaultPath)
    else navigate(key)
  }

  function handleMobileMenuClick({ key }: { key: string }) {
    // sub-items start with '/', top modules may not
    const mod = TOP_MODULES.find(m => m.key === key)
    if (mod?.defaultPath) {
      navigate(mod.defaultPath)
      setMobileMenuOpen(false)
    } else if (key.startsWith('/')) {
      navigate(key)
      setMobileMenuOpen(false)
    }
    // if it's a parent with children (e.g. 'seo'), let the inline menu expand it
  }

  // Build mobile menu tree (flattened with sub-items as children)
  const mobileMenuItems = TOP_MODULES.map(m => {
    const subs = SUB_MENUS[m.key]
    if (subs) {
      return {
        key: m.key,
        icon: m.icon,
        label: m.label,
        children: subs.map(s => ({ key: s.key, icon: s.icon, label: s.label })),
      }
    }
    return { key: m.key, icon: m.icon, label: m.label }
  })

  const notificationContent = (
    <div style={{ width: isMobile ? 300 : 360 }}>
      <div style={{
        display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', marginBottom: 8,
      }}>
        <Text strong>Thông báo</Text>
        <Space size={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {notifications?.unread ?? 0} chưa đọc
          </Text>
          <Button size="small" type="link"
            disabled={!notifications?.unread}
            onClick={() => markAllReadMutation.mutate()}>
            Đọc tất cả
          </Button>
        </Space>
      </div>

      {notifications?.items?.length ? (
        <List
          dataSource={notifications.items}
          renderItem={item => (
            <List.Item
              style={{ padding: '10px 0', cursor: 'pointer', opacity: item.isRead ? 0.72 : 1 }}
              actions={[
                <Button key="delete" type="text" size="small" danger icon={<DeleteOutlined />}
                  onClick={e => { e.stopPropagation(); deleteNotificationMutation.mutate(item.id) }}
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
        top: 0, left: 0, right: 0,
        zIndex: 200,
        height: HEADER_H,
        padding: isMobile ? '0 12px' : '0 24px',
        display: 'flex',
        alignItems: 'center',
        gap: isMobile ? 8 : 12,
        background: '#001b31',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}>

        {/* Mobile: hamburger button */}
        {isMobile && (
          <Button
            type="text"
            icon={<MenuOutlined style={{ color: 'rgba(255,255,255,0.85)', fontSize: 18 }} />}
            onClick={() => setMobileMenuOpen(true)}
            style={{ padding: '4px 8px', height: 40, flexShrink: 0 }}
          />
        )}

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
            marginRight: isMobile ? 0 : 8,
            flexShrink: 0,
            height: HEADER_H,
            width: isMobile ? 'auto' : 164,
          }}
        >
          {!logoFailed ? (
            <img
              src={brand.logoSrc}
              alt={brand.logoAlt}
              onError={() => setLogoFailed(true)}
              draggable={false}
              style={{
                display: 'block',
                height: isMobile ? 36 : 58,
                width: isMobile ? 'auto' : 148,
                objectFit: 'contain',
              }}
            />
          ) : (
            <span style={{ color: '#fff', fontSize: isMobile ? 15 : 18, fontWeight: 800, letterSpacing: 0.2 }}>
              {brand.logoAlt}
            </span>
          )}
        </div>

        {/* Desktop/Tablet: Horizontal menu */}
        {!isMobile && (
          <Menu
            className="app-shell-menu"
            theme="dark"
            mode="horizontal"
            selectedKeys={[activeModule]}
            items={TOP_MODULES.map(m => ({ key: m.key, icon: m.icon, label: isTablet ? undefined : m.label }))}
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
        )}

        {/* Spacer on mobile */}
        {isMobile && <div style={{ flex: 1 }} />}

        {/* Right: dark mode + bell + avatar */}
        <Space size={isMobile ? 8 : 16} style={{ flexShrink: 0, marginLeft: isMobile ? 0 : 18 }}>
          <Button
            type="text"
            icon={isDark
              ? <SunOutlined style={{ color: '#faad14', fontSize: 17 }} />
              : <MoonOutlined style={{ color: 'rgba(255,255,255,0.65)', fontSize: 17 }} />
            }
            onClick={toggleDark}
            title={isDark ? 'Chuyển sang sáng' : 'Chuyển sang tối'}
            style={{ padding: '4px 8px', height: 36 }}
          />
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
                cursor: 'pointer', fontSize: 17, color: 'rgba(255,255,255,0.65)',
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
                { key: 'profile', icon: <UserOutlined />, label: 'Trang cá nhân', onClick: () => navigate('/profile') },
                { type: 'divider' },
                { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: handleLogout },
              ],
            }}
          >
            <Space
              className="app-shell-profile"
              size={8}
              style={{
                cursor: 'pointer',
                padding: isMobile ? '6px' : '8px 12px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.06)',
                minWidth: isMobile ? 'unset' : 140,
                maxWidth: isMobile ? 'unset' : 260,
              }}
            >
              <Avatar key={avatarSrc} src={avatarSrc} style={{ background: '#1677ff', flexShrink: 0 }} size={isMobile ? 32 : 40}>
                {avatarNode}
              </Avatar>
              {!isMobile && (
                <div style={{ lineHeight: 1.25, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <Text ellipsis style={{ fontSize: 13, color: '#fff', fontWeight: 700, maxWidth: 190 }}>{user?.fullName}</Text>
                  <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{user?.role}</Text>
                </div>
              )}
            </Space>
          </Dropdown>
        </Space>
      </Header>

      {/* ── Mobile nav Drawer ─────────────────────────────────────────────── */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        placement="left"
        width={240}
        styles={{ header: { background: '#001b31', color: '#fff' }, body: { padding: 0, background: '#001b31' } }}
        title={<span style={{ color: '#fff', fontWeight: 700 }}>{brand.logoAlt}</span>}
      >
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[pathname]}
          defaultOpenKeys={[activeModule]}
          items={mobileMenuItems}
          onClick={handleMobileMenuClick}
          style={{ background: '#001b31', borderRight: 0 }}
        />
      </Drawer>

      {/* ── Body (below header) ───────────────────────────────────────────── */}
      <Layout style={{ marginTop: HEADER_H }}>

        {/* Left secondary sidebar (desktop/tablet only, when module has sub-items) */}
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
            <div style={{
              padding: '16px 20px 8px',
              fontSize: 11, fontWeight: 700,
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
          padding: isMobile ? 12 : 24,
          minHeight: `calc(100vh - ${HEADER_H}px)`,
          background: token.colorBgLayout,
        }}>
          <Outlet />
        </Content>
      </Layout>

    </Layout>
  )
}
