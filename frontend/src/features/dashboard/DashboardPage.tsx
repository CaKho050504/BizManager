import { Card, Col, Row, Table, Tag, Typography, Progress, Skeleton, Empty, Button } from 'antd'
import PageHeader from '../../components/common/PageHeader'
import {
  ArrowUpOutlined, ArrowDownOutlined,
  FileTextOutlined, GlobalOutlined, TrophyOutlined, TeamOutlined, EyeOutlined,
} from '@ant-design/icons'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import type { ColumnsType } from 'antd/es/table'
import api from '../../lib/axios'

const { Text } = Typography

// ── Types ─────────────────────────────────────────────────────────────────────

interface DashboardStats {
  keywords: { total: number; top3: number; top4to10: number; top11to20: number; top21to50: number; top51to100: number }
  articles: { total: number; pending: number; thisMonth: number; lastMonth: number }
}
interface TopKeyword    { id: string; keyword: string; position: number; volume: number }
interface TrendPoint    { month: string; top3: number; top10: number; top20: number }
interface RecentArticle { id: string; title: string; status: string; wordCount: number; createdAt: string }
interface RecentLead    { id: string; name: string; phone?: string; source?: string; industry?: string; status: string; createdAt: string }

// ── Fetchers ──────────────────────────────────────────────────────────────────

const fetchStats          = () => api.get<DashboardStats>('/dashboard/stats').then(r => r.data)
const fetchTopKeywords    = () => api.get<TopKeyword[]>('/dashboard/top-keywords').then(r => r.data)
const fetchTrend          = () => api.get<TrendPoint[]>('/dashboard/keyword-trend').then(r => r.data)
const fetchRecentArticles = () => api.get<RecentArticle[]>('/dashboard/recent-articles').then(r => r.data)
const fetchRecentLeads    = () => api.get<RecentLead[]>('/dashboard/recent-leads').then(r => r.data)

// ── Constants ─────────────────────────────────────────────────────────────────

const TIER_DEFS = [
  { label: 'Top 3',        key: 'top3'       as const, color: '#f59e0b', bg: 'linear-gradient(135deg,#fbbf24,#f59e0b)', lightBg: '#fef3c7' },
  { label: 'Top 4 → 10',  key: 'top4to10'   as const, color: '#10b981', bg: 'linear-gradient(135deg,#34d399,#10b981)', lightBg: '#d1fae5' },
  { label: 'Top 11 → 20', key: 'top11to20'  as const, color: '#3b82f6', bg: 'linear-gradient(135deg,#60a5fa,#3b82f6)', lightBg: '#dbeafe' },
  { label: 'Top 21 → 50', key: 'top21to50'  as const, color: '#f97316', bg: 'linear-gradient(135deg,#fb923c,#f97316)', lightBg: '#ffedd5' },
  { label: 'Top 51+',     key: 'top51to100' as const, color: '#94a3b8', bg: 'linear-gradient(135deg,#cbd5e1,#94a3b8)', lightBg: '#f1f5f9' },
]

const ARTICLE_STATUS: Record<string, { color: string; label: string }> = {
  Draft:     { color: 'default', label: 'Nháp' },
  Review:    { color: 'blue',    label: 'Chờ duyệt' },
  Published: { color: 'success', label: 'Đã đăng' },
  Archived:  { color: 'orange',  label: 'Lưu trữ' },
}

const CUSTOMER_STATUS: Record<string, { color: string; label: string }> = {
  Potential: { color: 'blue',    label: 'Tiềm năng' },
  Active:    { color: 'success', label: 'Đang hợp tác' },
  Inactive:  { color: 'warning', label: 'Không hoạt động' },
  Lost:      { color: 'error',   label: 'Đã hủy hợp tác' },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function rankBadge(pos: number) {
  if (pos <= 3)  return { bg: 'linear-gradient(135deg,#fbbf24,#f59e0b)', color: '#fff', border: '#f59e0b' }
  if (pos <= 10) return { bg: 'linear-gradient(135deg,#34d399,#10b981)', color: '#fff', border: '#10b981' }
  if (pos <= 20) return { bg: 'linear-gradient(135deg,#60a5fa,#3b82f6)', color: '#fff', border: '#3b82f6' }
  if (pos <= 50) return { bg: 'linear-gradient(135deg,#fb923c,#f97316)', color: '#fff', border: '#f97316' }
  return           { bg: '#f1f5f9', color: '#64748b', border: '#e2e8f0' }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// ── Table columns ─────────────────────────────────────────────────────────────

const kwColumns: ColumnsType<TopKeyword> = [
  {
    title: '#', dataIndex: 'position', width: 60,
    render: (pos: number) => {
      const { bg, color } = rankBadge(pos)
      return (
        <div style={{
          width: 32, height: 32, borderRadius: '50%', background: bg,
          display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontWeight: 700, fontSize: 12, color,
          boxShadow: '0 2px 6px rgba(0,0,0,.15)',
        }}>
          {pos}
        </div>
      )
    },
  },
  {
    title: 'Từ khóa', dataIndex: 'keyword',
    render: (kw: string) => <Text strong style={{ color: '#0f172a' }}>{kw}</Text>,
  },
  {
    title: 'Lượt tìm', dataIndex: 'volume', width: 100, align: 'right',
    render: (v: number) => (
      <Text style={{ color: '#64748b', fontWeight: 500 }}>{v > 0 ? v.toLocaleString() : '–'}</Text>
    ),
  },
]

const articleColumns: ColumnsType<RecentArticle> = [
  {
    title: 'Tiêu đề', dataIndex: 'title',
    render: (t: string) => <Text ellipsis style={{ maxWidth: 320, color: '#0f172a' }}>{t}</Text>,
  },
  {
    title: 'Số từ', dataIndex: 'wordCount', width: 80, align: 'right',
    render: (v: number) => <Text style={{ color: '#64748b' }}>{v > 0 ? v.toLocaleString() : '–'}</Text>,
  },
  {
    title: 'Trạng thái', dataIndex: 'status', width: 120,
    render: (s: string) => {
      const st = ARTICLE_STATUS[s] ?? { color: 'default', label: s }
      return <Tag color={st.color}>{st.label}</Tag>
    },
  },
  {
    title: 'Ngày tạo', dataIndex: 'createdAt', width: 110,
    render: (d: string) => <Text style={{ color: '#94a3b8', fontSize: 12 }}>{formatDate(d)}</Text>,
  },
]

const leadColumns: ColumnsType<RecentLead> = [
  {
    title: 'Tên khách hàng', dataIndex: 'name',
    render: (n: string) => <Text strong style={{ color: '#0f172a' }}>{n}</Text>,
  },
  {
    title: 'Điện thoại', dataIndex: 'phone', width: 130,
    render: (v?: string) => v ?? <Text style={{ color: '#cbd5e1' }}>–</Text>,
  },
  {
    title: 'Nguồn', dataIndex: 'source', width: 120,
    render: (v?: string) => v ? <Tag color="blue">{v}</Tag> : <Text style={{ color: '#cbd5e1' }}>–</Text>,
  },
  {
    title: 'Ngành nghề', dataIndex: 'industry', width: 140,
    render: (v?: string) => v ?? <Text style={{ color: '#cbd5e1' }}>–</Text>,
  },
  {
    title: 'Trạng thái', dataIndex: 'status', width: 140,
    render: (s: string) => {
      const st = CUSTOMER_STATUS[s] ?? { color: 'default', label: s }
      return <Tag color={st.color}>{st.label}</Tag>
    },
  },
  {
    title: 'Ngày tạo', dataIndex: 'createdAt', width: 110,
    render: (d: string) => <Text style={{ color: '#94a3b8', fontSize: 12 }}>{formatDate(d)}</Text>,
  },
]

// ── Gradient icon box ─────────────────────────────────────────────────────────

function GradientIcon({ icon, gradient }: { icon: React.ReactNode; gradient: string }) {
  return (
    <div style={{
      width: 48, height: 48, borderRadius: 12,
      background: gradient,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#fff', fontSize: 22,
      boxShadow: '0 4px 12px rgba(0,0,0,.15)',
      flexShrink: 0,
    }}>
      {icon}
    </div>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()

  const { data: stats, isLoading: statsLoading } = useQuery({ queryKey: ['dashboard-stats'],     queryFn: fetchStats,          staleTime: 60_000 })
  const { data: topKw = [],   isLoading: kwLoading }   = useQuery({ queryKey: ['dashboard-top-kw'],   queryFn: fetchTopKeywords,    staleTime: 60_000 })
  const { data: trend = [],   isLoading: trendLoading } = useQuery({ queryKey: ['dashboard-trend'],    queryFn: fetchTrend,          staleTime: 5 * 60_000 })
  const { data: articles = [], isLoading: artLoading }  = useQuery({ queryKey: ['dashboard-articles'], queryFn: fetchRecentArticles, staleTime: 60_000 })
  const { data: leads = [],   isLoading: leadsLoading } = useQuery({ queryKey: ['dashboard-leads'],    queryFn: fetchRecentLeads,    staleTime: 60_000 })

  const total = stats?.keywords.total ?? 0
  const art   = stats?.articles

  // Donut chart data
  const donutData = art
    ? [
        { name: 'Đã duyệt',   value: art.total - art.pending, fill: '#10b981' },
        { name: 'Chưa duyệt', value: art.pending,              fill: '#f59e0b' },
      ]
    : []
  const pendingPct = art && art.total > 0 ? Math.round((art.pending / art.total) * 100) : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader title="Tổng quan" />

      {/* ── Hero stat: total keywords + tier breakdown ── */}
      <Row gutter={[16, 16]}>
        {/* Total keywords hero card */}
        <Col xs={24} sm={12} lg={4}>
          <Card
            className="dash-stat-card"
            bordered={false}
            style={{
              background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
              height: '100%',
              borderColor: 'transparent',
            }}
          >
            {statsLoading ? <Skeleton active paragraph={{ rows: 2 }} /> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: 500 }}>Tổng từ khóa</Text>
                  <div style={{
                    width: 36, height: 36, borderRadius: 10,
                    background: 'rgba(255,255,255,0.2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontSize: 18,
                  }}>
                    <GlobalOutlined />
                  </div>
                </div>
                <div style={{ fontSize: 38, fontWeight: 800, color: '#fff', lineHeight: 1 }}>
                  {total.toLocaleString()}
                </div>
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11 }}>organic keywords</Text>
              </div>
            )}
          </Card>
        </Col>

        {/* Tier cards */}
        {TIER_DEFS.map(t => (
          <Col xs={12} sm={6} lg={4} key={t.label}>
            <Card bordered={false} className="dash-stat-card" style={{ height: '100%' }}>
              {statsLoading ? <Skeleton active paragraph={{ rows: 1 }} /> : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: '#64748b', fontSize: 12, fontWeight: 500 }}>{t.label}</Text>
                    <div style={{
                      width: 28, height: 28, borderRadius: 8,
                      background: t.lightBg,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.color }} />
                    </div>
                  </div>
                  <div style={{ fontSize: 30, fontWeight: 800, color: t.color, lineHeight: 1 }}>
                    {stats?.keywords[t.key] ?? 0}
                  </div>
                  <Progress
                    percent={total > 0 ? Math.round(((stats?.keywords[t.key] ?? 0) / total) * 100) : 0}
                    strokeColor={t.color}
                    trailColor={t.lightBg}
                    showInfo={false}
                    size="small"
                    style={{ marginBottom: 0 }}
                  />
                </div>
              )}
            </Card>
          </Col>
        ))}
      </Row>

      {/* ── Chart + Articles stats ── */}
      <Row gutter={[16, 16]}>
        {/* Trend chart - area style */}
        <Col xs={24} lg={16}>
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <GradientIcon icon={<GlobalOutlined />} gradient="linear-gradient(135deg,#0ea5e9,#0284c7)" />
                <span>Biểu đồ thứ hạng theo tháng</span>
              </div>
            }
            bordered={false}
          >
            {trendLoading ? <Skeleton active /> : trend.length === 0 ? (
              <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Empty description="Chưa có dữ liệu ranking" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={trend} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="gradTop3" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradTop10" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradTop20" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,.1)' }} />
                  <Legend />
                  <Area type="monotone" dataKey="top3"  name="Top 3"  stroke="#f59e0b" strokeWidth={2} fill="url(#gradTop3)"  dot={false} />
                  <Area type="monotone" dataKey="top10" name="Top 10" stroke="#10b981" strokeWidth={2} fill="url(#gradTop10)" dot={false} />
                  <Area type="monotone" dataKey="top20" name="Top 20" stroke="#0ea5e9" strokeWidth={2} fill="url(#gradTop20)" dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>

        {/* Articles stats + donut */}
        <Col xs={24} lg={8}>
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <GradientIcon icon={<FileTextOutlined />} gradient="linear-gradient(135deg,#8b5cf6,#7c3aed)" />
                <span>Bài viết</span>
              </div>
            }
            bordered={false}
            style={{ height: '100%' }}
          >
            {statsLoading ? <Skeleton active paragraph={{ rows: 4 }} /> : art && (
              <Row gutter={[0, 0]} align="middle">
                {/* Donut chart */}
                <Col span={10}>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <PieChart width={110} height={110}>
                      <Pie
                        data={donutData.every(d => d.value === 0) ? [{ name: 'empty', value: 1, fill: '#f1f5f9' }] : donutData}
                        cx={50} cy={50} innerRadius={32} outerRadius={50}
                        dataKey="value" strokeWidth={0}
                      >
                        {donutData.every(d => d.value === 0)
                          ? <Cell fill="#f1f5f9" />
                          : donutData.map((d, i) => <Cell key={i} fill={d.fill} />)
                        }
                      </Pie>
                    </PieChart>
                    <div style={{
                      position: 'absolute', textAlign: 'center', lineHeight: 1.2,
                      top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                    }}>
                      <div style={{ fontSize: 16, fontWeight: 800, color: pendingPct > 0 ? '#f59e0b' : '#10b981' }}>
                        {pendingPct}%
                      </div>
                      <div style={{ fontSize: 10, color: '#94a3b8' }}>chưa duyệt</div>
                    </div>
                  </div>
                </Col>

                {/* Stats */}
                <Col span={14}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ padding: '8px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                      <Text style={{ color: '#64748b', fontSize: 12 }}>Tổng bài viết</Text>
                      <div style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                        {art.total}
                        {art.pending > 0 && (
                          <span style={{ fontSize: 12, color: '#f59e0b', marginLeft: 6, fontWeight: 500 }}>
                            ({art.pending} chờ)
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <div style={{ flex: 1, padding: '6px 10px', borderRadius: 8, background: '#e0f2fe', textAlign: 'center' }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#0284c7' }}>{art.thisMonth}</div>
                        <div style={{ fontSize: 10, color: '#0ea5e9' }}>tháng này</div>
                      </div>
                      <div style={{ flex: 1, padding: '6px 10px', borderRadius: 8, background: '#f8fafc', textAlign: 'center' }}>
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#64748b' }}>{art.lastMonth}</div>
                        <div style={{ fontSize: 10, color: '#94a3b8' }}>tháng trước</div>
                      </div>
                    </div>
                    {art.lastMonth > 0 && (
                      <div style={{
                        padding: '6px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                        background: art.thisMonth >= art.lastMonth ? '#d1fae5' : '#fee2e2',
                        color: art.thisMonth >= art.lastMonth ? '#10b981' : '#ef4444',
                        display: 'flex', alignItems: 'center', gap: 4,
                      }}>
                        {art.thisMonth >= art.lastMonth ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                        {Math.abs(art.thisMonth - art.lastMonth)} bài so với tháng trước
                      </div>
                    )}
                  </div>
                </Col>
              </Row>
            )}
          </Card>
        </Col>
      </Row>

      {/* ── Recent articles ── */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GradientIcon icon={<FileTextOutlined />} gradient="linear-gradient(135deg,#8b5cf6,#7c3aed)" />
            <span>Bài viết gần đây</span>
          </div>
        }
        extra={
          <Button type="link" icon={<EyeOutlined />} onClick={() => navigate('/seo/articles')}
            style={{ color: '#0ea5e9', fontWeight: 500 }}>
            Xem tất cả
          </Button>
        }
        bordered={false}
      >
        {artLoading ? <Skeleton active /> : articles.length === 0 ? (
          <Empty description="Chưa có bài viết nào" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Table
            dataSource={articles}
            columns={articleColumns}
            rowKey="id"
            pagination={false}
            size="small"
            scroll={{ x: 600 }}
            style={{ marginTop: 4 }}
          />
        )}
      </Card>

      {/* ── Top keywords ── */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GradientIcon icon={<TrophyOutlined />} gradient="linear-gradient(135deg,#fbbf24,#f59e0b)" />
            <span>Top Organic Keywords</span>
          </div>
        }
        extra={<Text style={{ color: '#94a3b8', fontSize: 13 }}>10 từ khóa xếp hạng tốt nhất</Text>}
        bordered={false}
      >
        {kwLoading ? <Skeleton active /> : topKw.length === 0 ? (
          <Empty description="Chưa có dữ liệu từ khóa" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Table dataSource={topKw} columns={kwColumns} rowKey="id" pagination={false} size="small" />
        )}
      </Card>

      {/* ── Recent leads ── */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GradientIcon icon={<TeamOutlined />} gradient="linear-gradient(135deg,#34d399,#10b981)" />
            <span>Lead tháng này</span>
          </div>
        }
        extra={<Text style={{ color: '#94a3b8', fontSize: 13 }}>Khách hàng mới trong tháng</Text>}
        bordered={false}
      >
        {leadsLoading ? <Skeleton active /> : leads.length === 0 ? (
          <Empty description="Chưa có lead nào trong tháng này" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Table
            dataSource={leads}
            columns={leadColumns}
            rowKey="id"
            pagination={false}
            size="small"
            scroll={{ x: 700 }}
          />
        )}
      </Card>
    </div>
  )
}
