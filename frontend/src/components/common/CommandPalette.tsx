import { useState, useEffect, useRef } from 'react'
import { Modal, Input, List, Typography, Tag, theme, Spin, Divider, Avatar } from 'antd'
import {
  SearchOutlined, DashboardOutlined, TeamOutlined,
  FileProtectOutlined, GlobalOutlined, FileTextOutlined,
  BarChartOutlined, UserOutlined, LogoutOutlined,
  FieldTimeOutlined, LoadingOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useQuery } from '@tanstack/react-query'
import api from '../../lib/axios'

const { Text } = Typography

// ── Types ─────────────────────────────────────────────────────────────────────

interface CommandItem {
  key: string
  title: string
  description?: string
  icon: React.ReactNode
  category: 'navigation' | 'action' | 'system' | 'result'
  shortcut?: string
  tag?: string
  tagColor?: string
  action: () => void
}

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
}

// ── Live search result types ──────────────────────────────────────────────────

interface CustomerResult { id: string; code: string; name: string; phone?: string; status: string }
interface ContractResult { id: string; code: string; name: string; status: string }
interface KeywordResult  { id: string; keyword: string; ranking?: number; currentRank?: number; status: string }

const STATUS_COLOR: Record<string, string> = {
  Active: 'green', Potential: 'blue', Inactive: 'orange', Lost: 'red',
  Draft: 'default', Review: 'blue', Published: 'green',
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate    = useNavigate()
  const { user, clearAuth } = useAuthStore()
  const { token }   = theme.useToken()
  const [search, setSearch]     = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<any>(null)

  const isSearching = search.trim().length >= 2
  const isPortal = !!user?.customerId

  // ── Live search queries ────────────────────────────────────────────────────

  const { data: customerData, isFetching: fetchingCustomers } = useQuery({
    queryKey: ['cmd-customers', search],
    queryFn: () => api.get('/customers', { params: { search: search.trim(), pageSize: 5 } }).then(r => r.data),
    enabled: isSearching && open && !isPortal,
    staleTime: 10_000,
  })

  const { data: contractData, isFetching: fetchingContracts } = useQuery({
    queryKey: ['cmd-contracts', search],
    queryFn: () => api.get('/contracts', { params: { search: search.trim(), pageSize: 5 } }).then(r => r.data),
    enabled: isSearching && open && !isPortal,
    staleTime: 10_000,
  })

  const { data: keywordData, isFetching: fetchingKeywords } = useQuery({
    queryKey: ['cmd-keywords', search, isPortal],
    queryFn: () => api.get(isPortal ? '/portal/seo/keywords' : '/seo/keywords', { params: { search: search.trim(), pageSize: 5 } }).then(r => r.data),
    enabled: isSearching && open,
    staleTime: 10_000,
  })

  const { data: articleData, isFetching: fetchingArticles } = useQuery({
    queryKey: ['cmd-portal-articles', search],
    queryFn: () => api.get('/portal/seo/articles', { params: { search: search.trim(), pageSize: 5 } }).then(r => r.data),
    enabled: isSearching && open && isPortal,
    staleTime: 10_000,
  })

  const isFetching = fetchingCustomers || fetchingContracts || fetchingKeywords || fetchingArticles

  // ── Static commands ────────────────────────────────────────────────────────

  const handleLogout = () => {
    clearAuth()
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    navigate('/login')
    onClose()
  }

  const adminStaticCommands: CommandItem[] = [
    {
      key: 'nav-dashboard',
      title: 'Đi tới Tổng quan',
      description: 'Xem biểu đồ báo cáo và thống kê doanh thu',
      icon: <DashboardOutlined />, category: 'navigation', shortcut: 'G D',
      action: () => { navigate('/dashboard'); onClose() },
    },
    {
      key: 'nav-customers',
      title: 'Quản lý Khách hàng (CRM)',
      description: 'Danh sách khách hàng, Kanban phễu và hoạt động tư vấn',
      icon: <TeamOutlined />, category: 'navigation', shortcut: 'G C',
      action: () => { navigate('/customers'); onClose() },
    },
    {
      key: 'nav-contracts',
      title: 'Quản lý Hợp đồng',
      description: 'Lập hợp đồng, quản lý đợt thanh toán, chữ ký số',
      icon: <FileProtectOutlined />, category: 'navigation', shortcut: 'G H',
      action: () => { navigate('/contracts'); onClose() },
    },
    {
      key: 'nav-followups',
      title: 'Quản lý Công việc & Hẹn gặp',
      description: 'Lịch gọi lại chăm sóc và follow-up khách hàng',
      icon: <FieldTimeOutlined />, category: 'navigation', shortcut: 'G F',
      action: () => { navigate('/follow-ups'); onClose() },
    },
    {
      key: 'nav-seo-keywords',
      title: 'Quản lý Từ khóa SEO',
      description: 'Quản trị từ khóa và theo dõi thứ hạng Google',
      icon: <SearchOutlined />, category: 'navigation', shortcut: 'S K',
      action: () => { navigate('/seo/keywords'); onClose() },
    },
    {
      key: 'nav-seo-articles',
      title: 'Quản lý Bài viết SEO',
      description: 'Viết bài chuẩn SEO và tích hợp trợ lý AI',
      icon: <FileTextOutlined />, category: 'navigation', shortcut: 'S A',
      action: () => { navigate('/seo/articles'); onClose() },
    },
    {
      key: 'nav-reports',
      title: 'Xem Báo cáo Tổng hợp',
      description: 'BI Báo cáo tài chính, biểu đồ marketing, xuất QuestPDF',
      icon: <BarChartOutlined />, category: 'navigation', shortcut: 'G R',
      action: () => { navigate('/reports/overview'); onClose() },
    },
    {
      key: 'nav-profile',
      title: 'Trang cá nhân',
      description: 'Cấu hình thông tin cá nhân và tích hợp tài khoản Google',
      icon: <UserOutlined />, category: 'navigation', shortcut: 'G P',
      action: () => { navigate('/profile'); onClose() },
    },
    {
      key: 'sys-logout',
      title: 'Đăng xuất khỏi hệ thống',
      description: 'Thoát phiên làm việc hiện tại an toàn',
      icon: <LogoutOutlined />, category: 'system', shortcut: '⌥ L',
      action: handleLogout,
    },
  ]

  const portalStaticCommands: CommandItem[] = [
    {
      key: 'nav-portal-lead',
      title: 'Xem Traffic / Leads',
      description: 'Thống kê lượng truy cập và lead từ website của bạn',
      icon: <BarChartOutlined />, category: 'navigation', shortcut: 'G T',
      action: () => { navigate('/portal/lead'); onClose() },
    },
    {
      key: 'nav-portal-keywords',
      title: 'Xem Từ khóa SEO',
      description: 'Theo dõi thứ hạng từ khóa Google của dự án',
      icon: <SearchOutlined />, category: 'navigation', shortcut: 'G K',
      action: () => { navigate('/portal/seo/keywords'); onClose() },
    },
    {
      key: 'nav-portal-articles',
      title: 'Xem Bài viết SEO',
      description: 'Duyệt bài viết chuẩn SEO và nội dung do AI hỗ trợ',
      icon: <FileTextOutlined />, category: 'navigation', shortcut: 'G A',
      action: () => { navigate('/portal/seo/articles'); onClose() },
    },
    {
      key: 'nav-portal-tickets',
      title: 'Xem Yêu cầu Hỗ trợ (Tickets)',
      description: 'Gửi yêu cầu hỗ trợ kỹ thuật và theo dõi phản hồi',
      icon: <TeamOutlined />, category: 'navigation', shortcut: 'G H',
      action: () => { navigate('/portal/tickets'); onClose() },
    },
    {
      key: 'nav-profile',
      title: 'Trang cá nhân',
      description: 'Xem thông tin tài khoản cá nhân của bạn',
      icon: <UserOutlined />, category: 'navigation', shortcut: 'G P',
      action: () => { navigate('/profile'); onClose() },
    },
    {
      key: 'sys-logout',
      title: 'Đăng xuất khỏi hệ thống',
      description: 'Thoát phiên làm việc hiện tại an toàn',
      icon: <LogoutOutlined />, category: 'system', shortcut: '⌥ L',
      action: handleLogout,
    },
  ]

  const staticCommands = isPortal ? portalStaticCommands : adminStaticCommands

  // ── Build filtered + live results ─────────────────────────────────────────

  const filteredStatic = staticCommands.filter(cmd => {
    if (!search.trim()) return true
    const term = search.toLowerCase()
    return (
      cmd.title.toLowerCase().includes(term) ||
      (cmd.description?.toLowerCase().includes(term))
    )
  })

  // Build live result items from API
  const liveResults: CommandItem[] = isSearching ? [
    ...(!isPortal ? (customerData?.items ?? []).map((c: CustomerResult) => ({
      key: `customer-${c.id}`,
      title: c.name,
      description: `${c.code}${c.phone ? ' · ' + c.phone : ''}`,
      icon: <Avatar size={20} style={{ background: '#1677ff', fontSize: 10 }}>{c.name[0]}</Avatar>,
      category: 'result' as const,
      tag: c.status,
      tagColor: STATUS_COLOR[c.status],
      action: () => { navigate('/customers'); onClose() },
    })) : []),
    ...(!isPortal ? (contractData?.items ?? []).map((c: ContractResult) => ({
      key: `contract-${c.id}`,
      title: c.name || c.code,
      description: `Hợp đồng · ${c.code}`,
      icon: <FileProtectOutlined style={{ color: '#722ed1' }} />,
      category: 'result' as const,
      tag: c.status,
      tagColor: STATUS_COLOR[c.status],
      action: () => { navigate('/contracts'); onClose() },
    })) : []),
    ...(keywordData?.items ?? []).map((k: KeywordResult) => {
      const rank = isPortal ? k.currentRank : k.ranking;
      const statusLabel = isPortal 
        ? (k.status === 'active' ? 'Đang SEO' : 'Tạm dừng')
        : k.status;
      const tagColor = isPortal
        ? (k.status === 'active' ? 'green' : 'orange')
        : STATUS_COLOR[k.status];
      return {
        key: `keyword-${k.id}`,
        title: k.keyword,
        description: `Từ khóa SEO${rank ? ' · #' + rank : ''}`,
        icon: <GlobalOutlined style={{ color: '#52c41a' }} />,
        category: 'result' as const,
        tag: statusLabel,
        tagColor: tagColor,
        action: () => { navigate(isPortal ? '/portal/seo/keywords' : '/seo/keywords'); onClose() },
      }
    }),
    ...(isPortal ? (articleData?.items ?? []).map((a: any) => ({
      key: `article-${a.id}`,
      title: a.title,
      description: `Bài viết${a.keyword ? ' · ' + a.keyword : ''}`,
      icon: <FileTextOutlined style={{ color: '#fa8c16' }} />,
      category: 'result' as const,
      tag: a.statusLabel,
      tagColor: a.status === 3 ? 'green' : a.status === 2 ? 'blue' : 'orange',
      action: () => { navigate('/portal/seo/articles'); onClose() },
    })) : []),
  ] : []

  const allItems = isSearching
    ? [...liveResults, ...filteredStatic]
    : filteredStatic

  // ── Keyboard navigation ────────────────────────────────────────────────────

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex(prev => (prev + 1) % Math.max(allItems.length, 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex(prev => (prev - 1 + Math.max(allItems.length, 1)) % Math.max(allItems.length, 1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        allItems[activeIndex]?.action()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, activeIndex, allItems])

  useEffect(() => {
    if (open) {
      setSearch('')
      setActiveIndex(0)
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [open])

  // Reset activeIndex on search change
  useEffect(() => { setActiveIndex(0) }, [search])

  // ── Render helpers ─────────────────────────────────────────────────────────

  const renderItem = (item: CommandItem, index: number) => {
    const isActive = index === activeIndex
    return (
      <div
        key={item.key}
        onClick={item.action}
        onMouseEnter={() => setActiveIndex(index)}
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '9px 16px',
          borderRadius: 8,
          cursor: 'pointer',
          background: isActive ? token.colorPrimaryBg : 'transparent',
          transition: 'background 0.1s',
        }}
      >
        {/* Icon */}
        <div style={{
          fontSize: 16,
          color: isActive ? token.colorPrimary : token.colorTextSecondary,
          marginRight: 14,
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
        }}>
          {item.icon}
        </div>

        {/* Title & Desc */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text strong style={{
            color: isActive ? token.colorPrimaryText : token.colorText,
            fontSize: 13,
            display: 'block',
          }}>
            {item.title}
          </Text>
          {item.description && (
            <Text type="secondary" ellipsis style={{ fontSize: 11.5 }}>
              {item.description}
            </Text>
          )}
        </div>

        {/* Tag or shortcut */}
        {item.tag ? (
          <Tag color={item.tagColor} style={{ margin: 0, flexShrink: 0, fontSize: 11 }}>
            {item.tag}
          </Tag>
        ) : item.shortcut ? (
          <Text style={{
            fontSize: 10.5,
            fontFamily: 'monospace',
            color: isActive ? token.colorPrimary : token.colorTextTertiary,
            background: isActive ? 'rgba(22,119,255,0.08)' : token.colorBgContainer,
            padding: '2px 6px',
            borderRadius: 4,
            border: `1px solid ${token.colorBorder}`,
            flexShrink: 0,
          }}>
            {item.shortcut}
          </Text>
        ) : null}
      </div>
    )
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const hasLive    = liveResults.length > 0
  const hasStatic  = filteredStatic.length > 0
  const hasNothing = allItems.length === 0 && !isFetching

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      closable={false}
      width={600}
      centered
      style={{
        padding: 0,
        borderRadius: 16,
        overflow: 'hidden',
      }}
      styles={{ body: { padding: 0 } }}
    >
      {/* Search Input */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '14px 20px',
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
      }}>
        {isFetching
          ? <Spin indicator={<LoadingOutlined style={{ fontSize: 18, color: token.colorTextTertiary }} spin />} style={{ marginRight: 12 }} />
          : <SearchOutlined style={{ fontSize: 18, color: token.colorTextTertiary, marginRight: 12 }} />
        }
        <Input
          ref={inputRef}
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={isPortal ? "Nhập lệnh nhanh hoặc tìm kiếm từ khóa, bài viết..." : "Nhập lệnh nhanh hoặc tìm kiếm khách hàng, hợp đồng, từ khóa..."}
          variant="borderless"
          style={{ fontSize: 15, padding: 0, flex: 1 }}
        />
        <Tag style={{ borderRadius: 4, margin: 0, userSelect: 'none', background: token.colorBgContainer }}>ESC</Tag>
      </div>

      {/* Results */}
      <div style={{ maxHeight: 360, overflowY: 'auto', padding: 8 }}>
        {hasNothing && (
          <div style={{ padding: '32px 0', textAlign: 'center', color: token.colorTextTertiary }}>
            Không tìm thấy kết quả nào phù hợp.
          </div>
        )}

        {isFetching && !hasLive && (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>
            <Spin size="small" />
            <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>Đang tìm kiếm...</Text>
          </div>
        )}

        {/* Live results section */}
        {hasLive && (
          <>
            <List
              dataSource={liveResults}
              renderItem={(item, index) => renderItem(item, index)}
              split={false}
            />
            {hasStatic && (
              <Divider style={{ margin: '6px 0' }}>
                <Text type="secondary" style={{ fontSize: 11 }}>Lệnh nhanh</Text>
              </Divider>
            )}
          </>
        )}

        {/* Static commands */}
        {hasStatic && (
          <List
            dataSource={filteredStatic}
            renderItem={(item, index) => renderItem(item, index + liveResults.length)}
            split={false}
          />
        )}
      </div>

      {/* Footer */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '8px 20px',
        background: token.colorBgLayout,
        borderTop: `1px solid ${token.colorBorderSecondary}`,
        fontSize: 11,
        color: token.colorTextTertiary,
        gap: 16,
        userSelect: 'none',
      }}>
        <span>Di chuyển: <Text code style={{ fontSize: 10 }}>↑↓</Text></span>
        <span>Chọn: <Text code style={{ fontSize: 10 }}>↵</Text></span>
        <span>Đóng: <Text code style={{ fontSize: 10 }}>ESC</Text></span>
        {isSearching && (
          <span style={{ marginLeft: 'auto' }}>
            {isPortal ? 'Tìm kiếm: Từ khóa · Bài viết' : 'Tìm kiếm: KH · HĐ · Từ khóa'}
          </span>
        )}
      </div>
    </Modal>
  )
}
