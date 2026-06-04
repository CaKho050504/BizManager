import { useState, useEffect } from 'react'
import {
  Layout, Menu, Avatar, Dropdown, Badge,
  Typography, Space, theme, Grid, Drawer,
  Popover, Button, Empty, Tooltip, Select,
} from 'antd'
import {
  DashboardOutlined, TeamOutlined, GlobalOutlined, BarChartOutlined,
  LogoutOutlined, UserOutlined, BellOutlined, DeleteOutlined,
  FileProtectOutlined, FileTextOutlined, SearchOutlined, MenuOutlined,
  SafetyCertificateOutlined, MoonOutlined, SunOutlined, FieldTimeOutlined,
  HistoryOutlined, ProjectOutlined, CustomerServiceOutlined,
  BgColorsOutlined, QuestionCircleOutlined,
} from '@ant-design/icons'
import { useThemeStore } from '../../store/themeStore'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import { useProjectStore } from '../../store/projectStore'
import { brand } from '../../config/brand'
import CommandPalette from '../common/CommandPalette'
import OnboardingTour, { useOnboardingTour } from '../common/OnboardingTour'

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
  { key: 'projects',   icon: <ProjectOutlined />,           label: 'Dự án', defaultPath: '/admin/projects' },
  { key: 'tickets',    icon: <CustomerServiceOutlined />,   label: 'Hỗ trợ', defaultPath: '/admin/tickets' },
  { key: 'seo',        icon: <GlobalOutlined />,            label: 'SEO', defaultPath: '/seo/keywords' },
  { key: 'reports',    icon: <BarChartOutlined />,          label: 'Báo cáo', defaultPath: '/reports/overview' },
  { key: 'admin',      icon: <SafetyCertificateOutlined />, label: 'Quản trị', defaultPath: '/admin/permissions' },
]

const PORTAL_TOP_MODULES: TopModule[] = [
  { key: '/portal/dashboard',  icon: <DashboardOutlined />,       label: 'Tổng quan' },
  { key: '/portal/projects',   icon: <ProjectOutlined />,         label: 'Danh sách dự án' },
  { key: 'portal-seo',         icon: <SearchOutlined />,          label: 'SEO', defaultPath: '/portal/seo/keywords' },
  { key: '/portal/lead',       icon: <BarChartOutlined />,        label: 'Lead' },
  { key: '/portal/tickets',    icon: <CustomerServiceOutlined />, label: 'Hỗ trợ' },
]

const SUB_MENUS: Record<string, SubItem[]> = {
  'portal-seo': [
    { key: '/portal/seo/keywords', icon: <SearchOutlined />,   label: 'Từ khóa' },
    { key: '/portal/seo/articles', icon: <FileTextOutlined />, label: 'Bài viết' },
  ],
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

function getActiveModule(pathname: string, isPortal: boolean): string {
  if (isPortal) {
    if (pathname.startsWith('/portal/dashboard')) return '/portal/dashboard'
    if (pathname.startsWith('/portal/projects'))  return '/portal/projects'
    if (pathname.startsWith('/portal/tickets'))   return '/portal/tickets'
    if (pathname.startsWith('/portal/seo'))       return 'portal-seo'
    if (pathname.startsWith('/portal/lead'))      return '/portal/lead'
    return '/portal/dashboard'
  }
  if (pathname.startsWith('/seo'))        return 'seo'
  if (pathname.startsWith('/customers'))  return 'crm'
  if (pathname.startsWith('/contracts'))  return 'crm'
  if (pathname.startsWith('/follow-ups')) return 'crm'
  if (pathname.startsWith('/reports'))    return 'reports'
  if (pathname.startsWith('/admin/projects')) return 'projects'
  if (pathname.startsWith('/admin/tickets'))  return 'tickets'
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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const { isDark, toggleDark, primaryColor, setPrimaryColor } = useThemeStore()
  const { open: tourOpen, startTour, closeTour } = useOnboardingTour()
  const [colorPickerOpen, setColorPickerOpen] = useState(false)

  const COLOR_PRESETS = [
    { color: '#1677ff', label: 'Xanh dương (mặc định)' },
    { color: '#52c41a', label: 'Xanh lá' },
    { color: '#722ed1', label: 'Tím' },
    { color: '#eb2f96', label: 'Hồng' },
    { color: '#fa8c16', label: 'Cam' },
    { color: '#f5222d', label: 'Đỏ' },
    { color: '#13c2c2', label: 'Ngọc lam' },
    { color: '#001b31', label: 'Navy' },
  ]

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const isMobile = !screens.md   // xs, sm
  const isTablet = screens.md && !screens.lg

  const isPortal = !!user?.customerId
  const topModules = isPortal ? PORTAL_TOP_MODULES : TOP_MODULES

  const { projects, currentProjectId, setProjects, switchProject } = useProjectStore()

  // Load danh sách dự án cho portal users
  useQuery({
    queryKey: ['portal-projects-switcher'],
    queryFn: () => api.get('/portal/projects').then(r => {
      const list = (r.data as any[]).map((p: any) => ({
        id: p.id, name: p.name, domain: p.domain, status: p.status,
      }))
      setProjects(list)
      return list
    }),
    enabled: isPortal,
    staleTime: 120_000,
  })

  const activeModule  = getActiveModule(pathname, isPortal)
  const subMenu       = SUB_MENUS[activeModule] ?? []
  const hasSidebar    = (isPortal || subMenu.length > 0) && !isMobile
  const SIDEBAR_W     = isPortal ? 220 : 200
  const HEADER_H      = isMobile ? 56 : 72

  const handleLogout = () => {
    clearAuth()
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    queryClient.removeQueries({ queryKey: ['profile'] })
    navigate('/login')
  }

  const notifQueryKey = isPortal ? ['portal-notifications'] : ['notifications']

  const { data: notifications } = useQuery({
    queryKey: notifQueryKey,
    queryFn: () => isPortal
      ? api.get('/portal/notifications').then(r => r.data as NotificationResponse)
      : api.get('/notifications', { params: { pageSize: 8 } }).then(r => r.data as NotificationResponse),
    refetchInterval: 60_000,
  })

  const refreshNotifications = () =>
    queryClient.invalidateQueries({ queryKey: notifQueryKey })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => isPortal ? Promise.resolve() as any : api.put(`/notifications/${id}/read`),
    onSuccess: refreshNotifications,
  })

  const markAllReadMutation = useMutation({
    mutationFn: () => isPortal ? Promise.resolve() as any : api.put('/notifications/read-all'),
    onSuccess: refreshNotifications,
  })

  const deleteNotificationMutation = useMutation({
    mutationFn: (id: string) => isPortal ? Promise.resolve() as any : api.delete(`/notifications/${id}`),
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
    const mod = topModules.find(m => m.key === key)
    if (mod?.defaultPath) navigate(mod.defaultPath)
    else navigate(key)
  }

  function handleMobileMenuClick({ key }: { key: string }) {
    // sub-items start with '/', top modules may not
    const mod = topModules.find(m => m.key === key)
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
  const mobileMenuItems = topModules.map(m => {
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

  const typeConfig: Record<string, { color: string; bg: string }> = {
    contract_expired: { color: '#ff4d4f', bg: '#fff1f0' },
    warning:          { color: '#fa8c16', bg: '#fff7e6' },
    project_overdue:  { color: '#fa8c16', bg: '#fff7e6' },
    new_customer:     { color: '#1677ff', bg: '#e6f4ff' },
    new_contract:     { color: '#52c41a', bg: '#f6ffed' },
    new_article:      { color: '#8b5cf6', bg: '#ede9fe' },
    info:             { color: '#1677ff', bg: '#e6f4ff' },
  }

  function fmtRelative(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime()
    const m = Math.floor(diff / 60000)
    if (m < 1)  return 'Vừa xong'
    if (m < 60) return `${m} phút trước`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h} giờ trước`
    const d = Math.floor(h / 24)
    if (d < 7)  return `${d} ngày trước`
    return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(dateStr))
  }

  const notificationContent = (
    <div style={{ width: isMobile ? 300 : 380 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <Space size={6}>
          <Text strong style={{ fontSize: 14 }}>Thông báo</Text>
          {(notifications?.unread ?? 0) > 0 && (
            <Badge count={notifications?.unread} style={{ backgroundColor: '#ff4d4f' }} />
          )}
        </Space>
        <Button size="small" type="link" style={{ padding: 0, fontSize: 12 }}
          disabled={!notifications?.unread}
          onClick={() => markAllReadMutation.mutate()}>
          Đọc tất cả
        </Button>
      </div>

      {/* List */}
      {notifications?.items?.length ? (
        <div style={{ maxHeight: 420, overflowY: 'auto', margin: '0 -12px' }}>
          {notifications.items.map(item => {
            const cfg = typeConfig[item.type] ?? typeConfig.info
            return (
              <div key={item.id}
                style={{
                  display: 'flex', gap: 10, padding: '10px 12px',
                  cursor: 'pointer', position: 'relative',
                  background: item.isRead ? 'transparent' : '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  transition: 'background 0.15s',
                }}
                onClick={() => handleNotificationClick(item)}
              >
                {/* Dot chưa đọc */}
                {!item.isRead && (
                  <div style={{
                    position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)',
                    width: 6, height: 6, borderRadius: '50%', background: '#1677ff',
                  }} />
                )}

                {/* Icon */}
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  background: cfg.bg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 16,
                }}>
                  {item.type === 'contract_expired' ? '🔴'
                    : item.type === 'warning' || item.type === 'project_overdue' ? '⚠️'
                    : item.type === 'new_customer' ? '👤'
                    : item.type === 'new_contract' ? '📄'
                    : item.type === 'new_article' ? '📝'
                    : '🔔'}
                </div>

                {/* Nội dung */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontWeight: item.isRead ? 400 : 600,
                    fontSize: 13, color: '#0f172a',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2, lineHeight: 1.4 }}>
                    {item.content}
                  </div>
                  <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 3 }}>
                    {fmtRelative(item.createdAt)}
                  </div>
                </div>

                {/* Nút dismiss */}
                <Button type="text" size="small" danger icon={<DeleteOutlined />}
                  style={{ flexShrink: 0, opacity: 0.6 }}
                  onClick={e => { e.stopPropagation(); deleteNotificationMutation.mutate(item.id) }}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={<Text type="secondary" style={{ fontSize: 13 }}>Không có thông báo mới</Text>}
          style={{ padding: '24px 0' }}
        />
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
          onClick={() => navigate(isPortal ? '/portal/dashboard' : '/dashboard')}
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
        {!isMobile && !isPortal && (
          <Menu
            className="app-shell-menu"
            theme="dark"
            mode="horizontal"
            selectedKeys={[activeModule]}
            items={topModules.map(m => ({ key: m.key, icon: m.icon, label: isTablet ? undefined : m.label }))}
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

        {/* Spacer on mobile, or on desktop for Portal since horizontal menu is hidden */}
        {(isMobile || isPortal) && <div style={{ flex: 1 }} />}

        {/* Right: dark mode + bell + avatar */}
        <Space size={isMobile ? 8 : 16} style={{ flexShrink: 0, marginLeft: isMobile ? 0 : 18 }}>
          <Button
            type="text"
            icon={<SearchOutlined style={{ color: 'rgba(255,255,255,0.65)', fontSize: 17 }} />}
            onClick={() => setCommandPaletteOpen(true)}
            title="Tìm kiếm nhanh (Ctrl + K)"
            style={{ padding: '4px 8px', height: 36 }}
          />
          {/* Color picker */}
          <Popover
            trigger="click"
            placement="bottomRight"
            open={colorPickerOpen}
            onOpenChange={setColorPickerOpen}
            title={<span style={{ fontSize: 13 }}>Màu chủ đạo</span>}
            content={
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 28px)', gap: 8, padding: '4px 0' }}>
                {COLOR_PRESETS.map(p => (
                  <Tooltip key={p.color} title={p.label} placement="top">
                    <div
                      onClick={() => { setPrimaryColor(p.color); setColorPickerOpen(false) }}
                      style={{
                        width: 28, height: 28,
                        borderRadius: 6,
                        background: p.color,
                        cursor: 'pointer',
                        border: primaryColor === p.color ? '2px solid #fff' : '2px solid transparent',
                        boxShadow: primaryColor === p.color ? `0 0 0 2px ${p.color}` : 'none',
                        transition: 'transform 0.15s',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.15)')}
                      onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
                    />
                  </Tooltip>
                ))}
              </div>
            }
          >
            <Button
              type="text"
              icon={<BgColorsOutlined style={{ color: 'rgba(255,255,255,0.65)', fontSize: 17 }} />}
              title="Đổi màu chủ đạo"
              style={{ padding: '4px 8px', height: 36 }}
            />
          </Popover>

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
                { key: 'tour', icon: <QuestionCircleOutlined />, label: 'Xem lại hướng dẫn', onClick: startTour },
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
        styles={{ header: { background: '#001b31', color: '#fff' }, body: { padding: 0, background: '#001b31' }, wrapper: { width: 240 } }}
        title={<span style={{ color: '#fff', fontWeight: 700 }}>{brand.logoAlt}</span>}
      >
        {/* Project Switcher trong mobile drawer */}
        {isPortal && projects.length > 0 && (
          <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginBottom: 6, letterSpacing: 0.5 }}>
              DỰ ÁN
            </div>
            <Select
              value={currentProjectId}
              placeholder="Chọn dự án"
              onChange={(v) => { switchProject(v); setMobileMenuOpen(false) }}
              style={{ width: '100%' }}
              options={projects.map(p => ({ value: p.id, label: `Dự án: ${p.name}` }))}
              variant="filled"
            />
          </div>
        )}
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

        {/* Left secondary sidebar (desktop/tablet only, when module has sub-items or is Portal) */}
        {hasSidebar && (
          <Sider
            theme={isDark ? "dark" : "light"}
            width={SIDEBAR_W}
            style={{
              position: 'fixed',
              left: 0,
              top: HEADER_H,
              bottom: 0,
              zIndex: 100,
              borderRight: `1px solid ${token.colorBorderSecondary}`,
              background: isDark ? '#111827' : '#ffffff',
              overflow: 'auto',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Nếu là Portal, hiển thị bộ chọn dự án ở đầu Sidebar */}
              {isPortal && projects.length > 0 && (
                <div style={{
                  padding: '16px 12px',
                  borderBottom: `1px solid ${token.colorBorderSecondary}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}>
                  <span style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    color: isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)',
                    textTransform: 'uppercase',
                    paddingLeft: 4,
                  }}>
                    Dự án đang xem
                  </span>
                  <Select
                    value={currentProjectId}
                    placeholder="Chọn dự án"
                    onChange={(v) => switchProject(v)}
                    style={{ width: '100%' }}
                    options={projects.map(p => ({
                      value: p.id,
                      label: p.name,
                    }))}
                    popupClassName="portal-project-select-popup"
                    variant="filled"
                    styles={{ popup: { root: { minWidth: 260 } } }}
                  />
                </div>
              )}

              {isPortal ? (
                // Menu dọc cho Portal
                <Menu
                  theme={isDark ? "dark" : "light"}
                  mode="inline"
                  selectedKeys={[pathname]}
                  items={[
                    { key: '/portal/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan' },
                    { key: '/portal/projects', icon: <ProjectOutlined />, label: 'Danh sách dự án' },
                    { key: '/portal/seo/keywords', icon: <SearchOutlined />, label: 'SEO Từ khóa' },
                    { key: '/portal/seo/articles', icon: <FileTextOutlined />, label: 'SEO Bài viết' },
                    { key: '/portal/lead', icon: <BarChartOutlined />, label: 'Lead / Lượt truy cập' },
                    { key: '/portal/tickets', icon: <CustomerServiceOutlined />, label: 'Yêu cầu hỗ trợ' },
                  ]}
                  onClick={({ key }) => navigate(key)}
                  style={{ borderRight: 0, marginTop: 8 }}
                />
              ) : (
                // Menu phụ cho Admin như cũ
                <>
                  <div style={{
                    padding: '16px 20px 8px',
                    fontSize: 11, fontWeight: 700,
                    letterSpacing: 1,
                    color: token.colorTextTertiary,
                    textTransform: 'uppercase',
                  }}>
                    {topModules.find(m => m.key === activeModule)?.label}
                  </div>
                  <Menu
                    theme="light"
                    mode="inline"
                    selectedKeys={[pathname]}
                    items={subMenu.map(s => ({
                      key: s.key,
                      icon: s.icon,
                      label: s.label,
                    }))}
                    onClick={({ key }) => navigate(key)}
                    style={{ borderRight: 0 }}
                  />
                </>
              )}
            </div>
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

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
      />
      <OnboardingTour open={tourOpen} onClose={closeTour} />
    </Layout>
  )
}
