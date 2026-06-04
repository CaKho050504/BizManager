import { Card, Row, Col, Statistic, Table, Tag, Typography, Button, Space, Empty, Skeleton } from 'antd'
import {
  ProjectOutlined, CustomerServiceOutlined,
  PlayCircleOutlined, ArrowRightOutlined,
  SearchOutlined, BarChartOutlined, FileTextOutlined, TrophyOutlined,
  EyeOutlined, RiseOutlined, SwapOutlined, FallOutlined, BellOutlined,
  CheckCircleFilled,
} from '@ant-design/icons'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip as RTooltip, ResponsiveContainer, LabelList,
  PieChart, Pie, Cell,
} from 'recharts'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'
import { useProjectStore } from '../../store/projectStore'
import dayjs from 'dayjs'

const { Text, Title } = Typography

export default function PortalDashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { currentProjectId, currentProject, projects } = useProjectStore()
  const tone = {
    text: '#1f2937',
    muted: '#6b7280',
    accent: '#2563eb',
    accentSoft: '#eff6ff',
    green: '#059669',
    greenSoft: '#ecfdf5',
    purpleSoft: '#f5f3ff',
    orangeSoft: '#fff7ed',
    border: '#e5e7eb',
  }
  const statValueStyle = { color: tone.text, fontWeight: 800 }

  const { data: allProjects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['portal-dashboard-projects'],
    queryFn: () => api.get('/portal/projects').then(r => r.data ?? []),
  })

  const { data: tickets = [], isLoading: loadingTickets } = useQuery({
    queryKey: ['portal-dashboard-tickets'],
    queryFn: () => api.get('/portal/tickets').then(r => r.data ?? []),
  })

  const { data: seoData, isLoading: loadingSeo } = useQuery({
    queryKey: ['portal-dashboard-seo', currentProjectId],
    queryFn: () => api.get('/portal/seo/keywords', {
      params: { pageSize: 1, projectId: currentProjectId || undefined },
    }).then(r => r.data),
  })

  const { data: leadData, isLoading: loadingLead } = useQuery({
    queryKey: ['portal-dashboard-lead', currentProjectId],
    queryFn: () => api.get('/portal/lead', {
      params: {
        from: dayjs().subtract(6, 'day').startOf('day').toISOString(),
        to:   dayjs().endOf('day').toISOString(),
        ...(currentProjectId ? { projectId: currentProjectId } : {}),
      },
    }).then(r => r.data),
  })

  const { data: reportData, isLoading: loadingReport } = useQuery({
    queryKey: ['portal-dashboard-report', currentProjectId],
    queryFn: () => api.get('/portal/seo/report', {
      params: currentProjectId ? { projectId: currentProjectId } : undefined,
    }).then(r => r.data),
  })

  const { data: articleData, isLoading: loadingArticles } = useQuery({
    queryKey: ['portal-dashboard-articles', currentProjectId],
    queryFn: () => api.get('/portal/seo/articles', {
      params: {
        page: 1,
        pageSize: 5,
        sortBy: 'created',
        sortDir: 'desc',
        projectId: currentProjectId || undefined,
      },
    }).then(r => r.data),
  })

  // Từ khóa biến động lớn (|diff| >= 5)
  const { data: kwChangeData } = useQuery({
    queryKey: ['portal-dashboard-kw-changes', currentProjectId],
    queryFn: () => api.get('/portal/seo/keywords', {
      params: { projectId: currentProjectId || undefined, pageSize: 100, sortBy: 'updated', sortDir: 'desc' },
    }).then(r => r.data),
    staleTime: 120_000,
  })

  const bigChanges: any[] = (kwChangeData?.items ?? [])
    .map((kw: any) => ({
      ...kw,
      diff: kw.lastRank != null && kw.currentRank != null ? kw.lastRank - kw.currentRank : 0,
    }))
    .filter((kw: any) => Math.abs(kw.diff) >= 5)
    .sort((a: any, b: any) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, 5)

  const activeProjects = (allProjects as any[]).filter((p: any) =>
    p.status === 'InProgress' || p.status === 2 || p.status === 'Active' || p.status === 1
  )
  const openTickets = (tickets as any[]).filter((t: any) =>
    t.status !== 'Closed' && t.status !== 'Resolved' && t.status !== 4 && t.status !== 5
  )

  const articleStatusRows: any[] = reportData?.articleByStatus ?? []
  const totalArticles = articleStatusRows.reduce((sum: number, s: any) => sum + (s.count ?? 0), 0)
  const publishedArticles = articleStatusRows.find((s: any) => s.statusLabel === 'Đã đăng')?.count ?? 0
  const reviewingArticles = articleStatusRows.find((s: any) => s.statusLabel === 'Chờ duyệt')?.count ?? 0
  const workingArticles = articleStatusRows.find((s: any) => s.statusLabel === 'Đang làm')?.count ?? 0
  const draftArticles = articleStatusRows.find((s: any) => s.statusLabel === 'Nháp')?.count ?? 0
  const articleChartData = [
    { name: 'Đã đăng', value: publishedArticles, color: '#059669' },
    { name: 'Chờ duyệt', value: reviewingArticles, color: '#d97706' },
    { name: 'Đang làm', value: workingArticles, color: '#2563eb' },
    { name: 'Nháp', value: draftArticles, color: '#94a3b8' },
  ].filter(item => item.value > 0)
  const latestArticles: any[] = articleData?.items ?? []

  // Project Summary Card — chỉ hiện khi đang chọn 1 dự án cụ thể
  const selectedProject = currentProject()
  const projectInList = selectedProject
    ? (allProjects as any[]).find((p: any) => p.id === selectedProject.id)
    : null

  const { switchProject } = useProjectStore()

  const goToKeyword = (keyword?: string) => {
    const query = keyword ? `?keyword=${encodeURIComponent(keyword)}` : ''
    navigate(`/portal/seo/keywords${query}`)
  }

  const goToArticle = (article: any) => {
    const params = new URLSearchParams()
    if (article?.keyword) params.set('keyword', article.keyword)
    if (article?.id) params.set('articleId', String(article.id))
    const query = params.toString()
    navigate(`/portal/seo/articles${query ? `?${query}` : ''}`)
  }

  const getProjectStatusMeta = (status: any) => {
    if (status === 'InProgress' || status === 2) return { label: 'Đang thực hiện', color: 'blue' }
    if (status === 'Active' || status === 1) return { label: 'Đang hoạt động', color: 'green' }
    if (status === 'Completed' || status === 3) return { label: 'Hoàn thành', color: 'default' }
    if (status === 'Paused' || status === 4) return { label: 'Tạm dừng', color: 'gold' }
    if (status === 'Cancelled' || status === 5) return { label: 'Đã hủy', color: 'red' }
    return { label: status ? String(status) : 'Chưa cập nhật', color: 'default' }
  }

  const projectColumns = [
    {
      title: 'Dự án', dataIndex: 'name',
      render: (v: string, r: any) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {currentProjectId === r.id && (
            <CheckCircleFilled style={{ color: tone.accent, fontSize: 13, flexShrink: 0 }} />
          )}
          <Text
            strong
            style={{ color: tone.accent, cursor: 'pointer' }}
            onClick={() => { switchProject(r.id); navigate('/portal/seo/keywords') }}
          >
            {v}
          </Text>
        </div>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 140,
      render: (v: any) => {
        const meta = getProjectStatusMeta(v)
        return <Tag color={meta.color}>{meta.label}</Tag>
      },
    },
    {
      title: 'Hạn', dataIndex: 'endDate', width: 110,
      render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
    },
  ]

  const ticketColumns = [
    {
      title: 'Tiêu đề', dataIndex: 'title',
      render: (v: string) => <Text style={{ fontSize: 13 }}>{v}</Text>,
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 110,
      render: (v: string) => {
        const color = v === 'Open' ? 'orange' : v === 'InProgress' ? 'blue' : 'default'
        const label = v === 'Open' ? 'Mở' : v === 'InProgress' ? 'Đang xử lý' : v
        return <Tag color={color}>{label}</Tag>
      },
    },
    {
      title: 'Ngày tạo', dataIndex: 'createdAt', width: 110,
      render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
    },
  ]

  const articleColumns = [
    {
      title: 'Bài viết', dataIndex: 'title',
      render: (v: string, r: any) => (
        <div style={{ minWidth: 0 }}>
          <Text
            strong
            style={{ fontSize: 13, color: tone.text, cursor: 'pointer' }}
            ellipsis
            onClick={() => goToArticle(r)}
          >
            {v}
          </Text>
          {r.keyword && (
            <Text
              type="secondary"
              style={{ display: 'block', fontSize: 11, cursor: 'pointer' }}
              ellipsis
              onClick={() => goToArticle(r)}
            >
              Từ khóa: {r.keyword}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'statusLabel', width: 110,
      render: (v: string) => {
        const color = v === 'Đã đăng' ? 'green' : v === 'Chờ duyệt' ? 'gold' : v === 'Đang làm' ? 'blue' : 'default'
        return <Tag color={color}>{v || 'Nháp'}</Tag>
      },
    },
    {
      title: 'Ngày tạo', dataIndex: 'createdAt', width: 110,
      render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
    },
  ]

  const topPages: any[] = leadData?.topPages ?? []
  const visitsByDay: any[] = (leadData?.visitsByDay ?? []).slice(-7)

  const topPagesColumns = [
    {
      title: 'Trang', dataIndex: 'url',
      render: (v: string, r: any) => (
        <div>
          <Text strong style={{ fontSize: 12 }}>{r.pageTitle || v?.replace(/^https?:\/\/[^/]+/, '').substring(0, 50) || v}</Text>
          <Text type="secondary" style={{ display: 'block', fontSize: 11 }}>
            {v?.length > 55 ? v.substring(0, 55) + '…' : v}
          </Text>
        </div>
      ),
    },
    {
      title: 'Lượt xem', dataIndex: 'count', width: 90, align: 'right' as const,
      render: (v: number) => (
        <Text strong style={{ color: tone.text }}>{(v ?? 0).toLocaleString('vi-VN')}</Text>
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Welcome Banner */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)',
        borderRadius: 12, padding: '20px 24px',
      }}>
        <Space direction="vertical" size={4}>
          <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, letterSpacing: 1 }}>
            CỔNG THÔNG TIN KHÁCH HÀNG
          </span>
          <Title level={3} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
            Xin chào, {user?.fullName}!
          </Title>
          <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13.5 }}>
            Theo dõi tiến độ SEO, lưu lượng truy cập website và gửi yêu cầu hỗ trợ của bạn.
          </span>
        </Space>
      </div>

      {/* Project Summary Card — hiện khi chọn dự án cụ thể */}
      {selectedProject && projectInList && (
        <Card
          style={{ borderLeft: `4px solid ${tone.accent}`, borderRadius: 10 }}
          styles={{ body: { padding: '14px 20px' } }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <ProjectOutlined style={{ color: tone.accent, fontSize: 16 }} />
                <Text strong style={{ fontSize: 15, color: tone.accent }}>{selectedProject.name}</Text>
                {projectInList?.domain && (
                  <Text type="secondary" style={{ fontSize: 12, color: tone.muted }}>
                    — {projectInList.domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </Text>
                )}
              </div>
              <Row gutter={[24, 0]}>
                <Col>
                  <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>Từ khóa</Text>
                  <div style={{ fontWeight: 700, fontSize: 18, color: tone.text }}>{seoData?.stats?.total ?? '—'}</div>
                </Col>
                <Col>
                  <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>Top 10</Text>
                  <div style={{ fontWeight: 700, fontSize: 18, color: tone.text }}>{seoData?.stats?.top10 ?? '—'}</div>
                </Col>
                <Col>
                  <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>Bài viết</Text>
                  <div style={{ fontWeight: 700, fontSize: 18, color: tone.text }}>{totalArticles || '—'}</div>
                </Col>
                <Col>
                  <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>Lead (30 ngày)</Text>
                  <div style={{ fontWeight: 700, fontSize: 18, color: tone.text }}>{(leadData?.totalVisits ?? 0).toLocaleString('vi-VN')}</div>
                </Col>
                <Col>
                  <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>Trạng thái</Text>
                  <div style={{ marginTop: 3 }}>
                    {(() => {
                      const meta = getProjectStatusMeta(projectInList?.status)
                      return <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
                    })()}
                  </div>
                </Col>
              </Row>
            </div>
            {projects.length > 1 && (
              <Button
                icon={<SwapOutlined />}
                size="small"
                onClick={() => navigate('/portal/projects')}
                style={{ flexShrink: 0 }}
              >
                Xem dự án
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Stat Cards */}
      <Row gutter={[12, 12]} wrap>
        <Col xs={24} sm={12} md={8} flex="1 1 210px">
          <Card size="small" hoverable onClick={() => navigate('/portal/seo/keywords')}
            style={{ cursor: 'pointer', borderTop: `3px solid ${tone.border}`, height: '100%' }}>
            <Skeleton loading={loadingSeo} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Từ khóa SEO</span>}
                value={loadingSeo ? '—' : (seoData?.stats?.total ?? 0)}
                prefix={<SearchOutlined style={{ color: tone.accent }} />}
                valueStyle={statValueStyle}
              />
              {(seoData?.stats?.top10 ?? 0) > 0 && (
                <div style={{ fontSize: 11, color: tone.green, marginTop: 4 }}>
                  <TrophyOutlined /> {seoData.stats.top10} Top 10
                </div>
              )}
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} flex="1 1 210px">
          <Card size="small" hoverable onClick={() => navigate('/portal/lead')}
            style={{ cursor: 'pointer', borderTop: `3px solid ${tone.border}`, height: '100%' }}>
            <Skeleton loading={loadingLead} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Lead (lượt truy cập)</span>}
                value={loadingLead ? '—' : (leadData?.totalVisits ?? 0)}
                prefix={<EyeOutlined style={{ color: tone.accent }} />}
                valueStyle={statValueStyle}
              />
              <div style={{ fontSize: 11, color: tone.muted, marginTop: 4 }}>30 ngày qua</div>
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} flex="1 1 210px">
          <Card size="small" hoverable onClick={() => navigate('/portal/seo/articles')}
            style={{ cursor: 'pointer', borderTop: `3px solid ${tone.border}`, height: '100%' }}>
            <Skeleton loading={loadingReport} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Bài viết SEO</span>}
                value={loadingReport ? '—' : totalArticles}
                prefix={<FileTextOutlined style={{ color: tone.accent }} />}
                valueStyle={statValueStyle}
              />
              {publishedArticles > 0 && (
                <div style={{ fontSize: 11, color: tone.green, marginTop: 4 }}>
                  <RiseOutlined /> {publishedArticles} đã đăng
                </div>
              )}
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} flex="1 1 210px">
          <Card size="small" hoverable onClick={() => navigate('/portal/projects')}
            style={{ cursor: 'pointer', borderTop: `3px solid ${tone.border}`, height: '100%' }}>
            <Skeleton loading={loadingProjects} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Dự án đang chạy</span>}
                value={loadingProjects ? '—' : activeProjects.length}
                prefix={<PlayCircleOutlined style={{ color: tone.accent }} />}
                valueStyle={statValueStyle}
              />
            </Skeleton>
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} flex="1 1 210px">
          <Card size="small" hoverable onClick={() => navigate('/portal/tickets')}
            style={{ cursor: 'pointer', borderTop: `3px solid ${tone.border}`, height: '100%' }}>
            <Skeleton loading={loadingTickets} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Yêu cầu đang mở</span>}
                value={loadingTickets ? '—' : openTickets.length}
                prefix={<CustomerServiceOutlined style={{ color: tone.accent }} />}
                valueStyle={statValueStyle}
              />
            </Skeleton>
          </Card>
        </Col>
      </Row>

      {/* Quick actions */}
      <Row gutter={[12, 12]}>
        {[
          { icon: <SearchOutlined />, label: 'Xem từ khóa SEO', sub: 'Theo dõi thứ hạng từ khóa', path: '/portal/seo/keywords' },
          { icon: <BarChartOutlined />, label: 'Thống kê Lead', sub: 'Lượt truy cập website', path: '/portal/lead' },
          { icon: <FileTextOutlined />, label: 'Bài viết SEO', sub: 'Tiến độ sản xuất nội dung', path: '/portal/seo/articles' },
          { icon: <ProjectOutlined />, label: 'Dự án của tôi', sub: 'Xem tiến độ các dự án', path: '/portal/projects' },
          { icon: <CustomerServiceOutlined />, label: 'Hỗ trợ kỹ thuật', sub: 'Gửi yêu cầu hỗ trợ', path: '/portal/tickets' },
        ].map((item, i) => (
          <Col xs={12} sm={12} md={8} lg={4} key={i}>
            <Card hoverable onClick={() => navigate(item.path)}
              style={{ cursor: 'pointer', textAlign: 'center', borderRadius: 8 }}
              styles={{ body: { padding: '16px 12px' } }}>
              <div style={{
                width: 44, height: 44, borderRadius: '50%',
                background: tone.accentSoft, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 10px',
                fontSize: 20, color: tone.accent,
              }}>
                {item.icon}
              </div>
              <Text strong style={{ fontSize: 13, display: 'block', color: tone.text }}>{item.label}</Text>
              <Text type="secondary" style={{ fontSize: 11, color: tone.muted }}>{item.sub}</Text>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Lead Stats — Chart + Top Pages */}
      <Card
        title={
          <Space>
            <BarChartOutlined style={{ color: tone.accent }} />
            <span style={{ fontWeight: 700 }}>Thống kê Lead (7 ngày gần nhất)</span>
          </Space>
        }
        extra={
          <Button type="link" size="small" onClick={() => navigate('/portal/lead')} icon={<ArrowRightOutlined />} iconPosition="end">
            Xem chi tiết
          </Button>
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={24} lg={14}>
            <Skeleton loading={loadingLead} active paragraph={{ rows: 4 }}>
              {visitsByDay.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={visitsByDay} margin={{ top: 14, right: 16, left: -20, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="date"
                      tickFormatter={(v: string) => dayjs(v).isValid() ? dayjs(v).format('DD/MM') : v}
                      tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <RTooltip
                      formatter={(v: any) => [Number(v).toLocaleString('vi-VN'), 'Lượt truy cập']}
                      labelFormatter={(l: any) => dayjs(String(l)).isValid() ? dayjs(String(l)).format('DD/MM/YYYY') : String(l)}
                    />
                    <Line type="monotone" dataKey="count" stroke="#10b981" strokeWidth={2}
                      activeDot={{ r: 5 }} dot={{ r: 3, strokeWidth: 2 }}>
                      <LabelList dataKey="count" position="top" offset={10} style={{ fontSize: 10, fill: '#10b981', fontWeight: 600 }} />
                    </Line>
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu lượt truy cập" style={{ padding: '20px 0' }} />
              )}
            </Skeleton>
          </Col>
          <Col xs={24} lg={10}>
            <Row gutter={[0, 16]}>
              <Col span={24}>
                <div style={{ marginBottom: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Top trang được truy cập nhiều nhất</Text>
                </div>
                <Skeleton loading={loadingLead} active paragraph={{ rows: 3 }}>
                  <Table
                    dataSource={topPages.slice(0, 5)}
                    columns={topPagesColumns}
                    rowKey={(r: any, i?: number) => r.url ?? r.page ?? String(i)}
                    pagination={false}
                    size="small"
                    locale={{ emptyText: <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
                  />
                </Skeleton>
              </Col>
              <Col span={24}>
                <div style={{ marginBottom: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Lượt truy cập theo ngày gần nhất</Text>
                </div>
                <Skeleton loading={loadingLead} active paragraph={{ rows: 3 }}>
                  <Table
                    dataSource={[...visitsByDay].reverse().slice(0, 5)}
                    columns={[
                      {
                        title: 'Ngày',
                        dataIndex: 'date',
                        render: (v: string) => {
                          const dateObj = dayjs(v, 'DD/MM')
                          return dateObj.isValid() ? dateObj.format('DD/MM/YYYY') : v
                        }
                      },
                      {
                        title: 'Lượt truy cập',
                        dataIndex: 'count',
                        align: 'right' as const,
                        render: (v: number) => <Text strong style={{ color: tone.text }}>{v.toLocaleString('vi-VN')}</Text>
                      }
                    ]}
                    rowKey="date"
                    pagination={false}
                    size="small"
                    locale={{ emptyText: <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
                  />
                </Skeleton>
              </Col>
            </Row>
          </Col>
        </Row>
      </Card>

      {/* SEO Articles */}
      <Card
        title={
          <Space>
            <FileTextOutlined style={{ color: tone.accent }} />
            <span style={{ fontWeight: 700 }}>SEO Bài viết</span>
          </Space>
        }
        extra={
          <Button type="link" size="small" onClick={() => navigate('/portal/seo/articles')} icon={<ArrowRightOutlined />} iconPosition="end">
            Xem tất cả
          </Button>
        }
      >
        <Row gutter={[16, 16]} align="stretch">
          <Col xs={24} lg={8}>
            <Skeleton loading={loadingReport} active paragraph={{ rows: 3 }}>
              {totalArticles > 0 ? (
                <div style={{ border: `1px solid ${tone.border}`, borderRadius: 8, padding: 14, background: '#fff' }}>
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <Pie
                        data={articleChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={58}
                        outerRadius={82}
                        paddingAngle={2}
                        stroke="#fff"
                        strokeWidth={3}
                      >
                        {articleChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <RTooltip
                        formatter={(value: any, name: any) => [
                          Number(value).toLocaleString('vi-VN'),
                          String(name),
                        ]}
                      />
                      <text x="50%" y="46%" textAnchor="middle" dominantBaseline="central" style={{ fill: tone.text, fontSize: 26, fontWeight: 800 }}>
                        {totalArticles.toLocaleString('vi-VN')}
                      </text>
                      <text x="50%" y="58%" textAnchor="middle" dominantBaseline="central" style={{ fill: tone.muted, fontSize: 12 }}>
                        Tổng bài viết
                      </text>
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                    {articleChartData.map(item => (
                      <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span style={{ width: 9, height: 9, borderRadius: 999, background: item.color, flexShrink: 0 }} />
                        <Text style={{ fontSize: 12, color: tone.muted }} ellipsis>{item.name}</Text>
                        <Text strong style={{ marginLeft: 'auto', color: tone.text, fontSize: 12 }}>{item.value.toLocaleString('vi-VN')}</Text>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <Empty description="Chưa có dữ liệu bài viết" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '32px 0' }} />
              )}
            </Skeleton>
          </Col>
          <Col xs={24} lg={16}>
            <Table
              dataSource={latestArticles}
              columns={articleColumns}
              rowKey="id"
              pagination={false}
              size="small"
              loading={loadingArticles}
              scroll={{ x: 560 }}
              onRow={(record: any) => ({
                onClick: () => goToArticle(record),
                style: { cursor: 'pointer' },
              })}
              locale={{ emptyText: <Empty description="Chưa có bài viết SEO" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Col>
        </Row>
      </Card>

      {/* Detail tables */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12} style={{ display: 'flex' }}>
          <Card
            style={{ width: '100%', height: '100%' }}
            title={<Space><PlayCircleOutlined style={{ color: tone.accent }} /><span style={{ fontWeight: 700 }}>Dự án đang thực hiện</span></Space>}
            extra={<Button type="link" size="small" onClick={() => navigate('/portal/projects')} icon={<ArrowRightOutlined />} iconPosition="end">Xem tất cả</Button>}
          >
            <Table
              dataSource={activeProjects.slice(0, 5)}
              columns={projectColumns}
              rowKey="id"
              pagination={false}
              size="small"
              loading={loadingProjects}
              locale={{ emptyText: <Empty description="Không có dự án nào đang chạy" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12} style={{ display: 'flex' }}>
          <Card
            style={{ width: '100%', height: '100%' }}
            title={<Space><CustomerServiceOutlined style={{ color: tone.accent }} /><span style={{ fontWeight: 700 }}>Yêu cầu hỗ trợ đang mở</span></Space>}
            extra={<Button type="link" size="small" onClick={() => navigate('/portal/tickets')} icon={<ArrowRightOutlined />} iconPosition="end">Xem tất cả</Button>}
          >
            <Table
              dataSource={openTickets.slice(0, 5)}
              columns={ticketColumns}
              rowKey="id"
              pagination={false}
              size="small"
              loading={loadingTickets}
              locale={{ emptyText: <Empty description="Không có yêu cầu nào đang mở" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>
      </Row>

      {/* Biến động từ khóa nổi bật — cuối trang */}
      {bigChanges.length > 0 && (
        <Card
          size="small"
          style={{ borderLeft: '4px solid #f59e0b', borderRadius: 10 }}
          styles={{ body: { padding: '12px 16px' } }}
          title={
            <Space size={6}>
              <BellOutlined style={{ color: '#f59e0b' }} />
              <Text strong style={{ fontSize: 13 }}>Biến động từ khóa nổi bật</Text>
              <Tag color="orange">{bigChanges.length} từ khóa</Tag>
            </Space>
          }
          extra={
            <Button type="link" size="small" onClick={() => navigate('/portal/seo/keywords')} icon={<ArrowRightOutlined />}>
              Xem tất cả
            </Button>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {bigChanges.map((kw: any) => (
              <div
                key={kw.id}
                onClick={() => goToKeyword(kw.keyword)}
                title="Xem từ khóa này"
                style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '6px 10px', borderRadius: 8,
                background: kw.diff > 0 ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${kw.diff > 0 ? '#bbf7d0' : '#fecaca'}`,
                cursor: 'pointer',
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text strong style={{ fontSize: 13 }} ellipsis>{kw.keyword}</Text>
                  {kw.group && <Tag style={{ marginLeft: 6, fontSize: 10, borderRadius: 10 }}>{kw.group}</Tag>}
                </div>
                <Space size={8}>
                  <Tag style={{ fontSize: 12 }}>#{kw.lastRank}</Tag>
                  <span style={{ color: '#94a3b8', fontSize: 12 }}>→</span>
                  <Tag color={kw.currentRank <= 3 ? 'gold' : kw.currentRank <= 10 ? 'green' : 'default'}
                    style={{ fontWeight: 700 }}>#{kw.currentRank}</Tag>
                  <Space size={2}>
                    {kw.diff > 0
                      ? <><RiseOutlined style={{ color: '#16a34a' }} /><Text strong style={{ color: '#16a34a', fontSize: 12 }}>+{kw.diff}</Text></>
                      : <><FallOutlined style={{ color: '#dc2626' }} /><Text strong style={{ color: '#dc2626', fontSize: 12 }}>{kw.diff}</Text></>
                    }
                  </Space>
                </Space>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
