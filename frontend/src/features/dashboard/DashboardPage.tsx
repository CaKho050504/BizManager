import { Card, Col, Row, Statistic, Table, Tag, Typography, Progress, Skeleton, Empty, Button } from 'antd'
import {
  ArrowUpOutlined, ArrowDownOutlined,
  FileTextOutlined, GlobalOutlined, TrophyOutlined, TeamOutlined, EyeOutlined,
} from '@ant-design/icons'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import type { ColumnsType } from 'antd/es/table'
import api from '../../lib/axios'

const { Title, Text } = Typography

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
  { label: 'Top 3',        key: 'top3'       as const, color: '#52c41a' },
  { label: 'Top 4 → 10',   key: 'top4to10'   as const, color: '#73d13d' },
  { label: 'Top 11 → 20',  key: 'top11to20'  as const, color: '#faad14' },
  { label: 'Top 21 → 50',  key: 'top21to50'  as const, color: '#ff7a45' },
  { label: 'Top 51 → 100', key: 'top51to100' as const, color: '#ff4d4f' },
]

const ARTICLE_STATUS: Record<string, { color: string; label: string }> = {
  Draft:     { color: 'default',  label: 'Nháp' },
  Review:    { color: 'warning',  label: 'Chờ duyệt' },
  Published: { color: 'success',  label: 'Đã đăng' },
  Archived:  { color: 'error',    label: 'Lưu trữ' },
}

const CUSTOMER_STATUS: Record<string, { color: string; label: string }> = {
  Potential: { color: 'blue',    label: 'Tiềm năng' },
  Active:    { color: 'success', label: 'Đang hợp tác' },
  Inactive:  { color: 'default', label: 'Không hoạt động' },
  Lost:      { color: 'error',   label: 'Đã mất' },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function rankStyle(pos: number) {
  if (pos <= 3)  return { bg: '#f6ffed', border: '#b7eb8f', color: '#52c41a' }
  if (pos <= 10) return { bg: '#e6f4ff', border: '#91caff', color: '#1677ff' }
  return           { bg: '#fafafa',  border: '#d9d9d9', color: '#595959' }
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// ── Table columns ─────────────────────────────────────────────────────────────

const kwColumns: ColumnsType<TopKeyword> = [
  {
    title: '#', dataIndex: 'position', width: 52,
    render: (pos: number) => {
      const { bg, border, color } = rankStyle(pos)
      return (
        <div style={{
          width: 28, height: 28, borderRadius: '50%', background: bg,
          border: `1px solid ${border}`, display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontWeight: 600, fontSize: 12, color,
        }}>
          {pos}
        </div>
      )
    },
  },
  { title: 'Từ khóa', dataIndex: 'keyword', render: (kw: string) => <Text strong>{kw}</Text> },
  {
    title: 'Lượt tìm', dataIndex: 'volume', width: 100, align: 'right',
    render: (v: number) => <Text type="secondary">{v > 0 ? v.toLocaleString() : '–'}</Text>,
  },
]

const articleColumns: ColumnsType<RecentArticle> = [
  {
    title: 'Tiêu đề', dataIndex: 'title',
    render: (t: string) => <Text ellipsis style={{ maxWidth: 320 }}>{t}</Text>,
  },
  {
    title: 'Số từ', dataIndex: 'wordCount', width: 80, align: 'right',
    render: (v: number) => <Text type="secondary">{v > 0 ? v.toLocaleString() : '–'}</Text>,
  },
  {
    title: 'Trạng thái', dataIndex: 'status', width: 110,
    render: (s: string) => {
      const st = ARTICLE_STATUS[s] ?? { color: 'default', label: s }
      return <Tag color={st.color}>{st.label}</Tag>
    },
  },
  {
    title: 'Ngày tạo', dataIndex: 'createdAt', width: 100,
    render: (d: string) => <Text type="secondary">{formatDate(d)}</Text>,
  },
]

const leadColumns: ColumnsType<RecentLead> = [
  { title: 'Tên khách hàng', dataIndex: 'name', render: (n: string) => <Text strong>{n}</Text> },
  { title: 'Điện thoại', dataIndex: 'phone', width: 120, render: (v?: string) => v ?? <Text type="secondary">–</Text> },
  { title: 'Nguồn', dataIndex: 'source', width: 110, render: (v?: string) => v ? <Tag>{v}</Tag> : <Text type="secondary">–</Text> },
  { title: 'Ngành nghề', dataIndex: 'industry', width: 130, render: (v?: string) => v ?? <Text type="secondary">–</Text> },
  {
    title: 'Trạng thái', dataIndex: 'status', width: 130,
    render: (s: string) => {
      const st = CUSTOMER_STATUS[s] ?? { color: 'default', label: s }
      return <Tag color={st.color}>{st.label}</Tag>
    },
  },
  {
    title: 'Ngày tạo', dataIndex: 'createdAt', width: 100,
    render: (d: string) => <Text type="secondary">{formatDate(d)}</Text>,
  },
]

// ── Component ─────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const navigate = useNavigate()

  const { data: stats, isLoading: statsLoading } = useQuery({ queryKey: ['dashboard-stats'],          queryFn: fetchStats,          staleTime: 60_000 })
  const { data: topKw = [],   isLoading: kwLoading }    = useQuery({ queryKey: ['dashboard-top-kw'],        queryFn: fetchTopKeywords,    staleTime: 60_000 })
  const { data: trend = [],   isLoading: trendLoading }  = useQuery({ queryKey: ['dashboard-trend'],         queryFn: fetchTrend,          staleTime: 5 * 60_000 })
  const { data: articles = [], isLoading: artLoading }   = useQuery({ queryKey: ['dashboard-articles'],      queryFn: fetchRecentArticles, staleTime: 60_000 })
  const { data: leads = [],   isLoading: leadsLoading }  = useQuery({ queryKey: ['dashboard-leads'],         queryFn: fetchRecentLeads,    staleTime: 60_000 })

  const total = stats?.keywords.total ?? 0
  const art   = stats?.articles

  // Donut chart data
  const donutData = art
    ? [
        { name: 'Đã duyệt',  value: art.total - art.pending, fill: '#52c41a' },
        { name: 'Chưa duyệt', value: art.pending,             fill: '#faad14' },
      ]
    : []
  const pendingPct = art && art.total > 0 ? Math.round((art.pending / art.total) * 100) : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <Title level={4} style={{ margin: 0 }}>Tổng quan</Title>
        <Text type="secondary">Dữ liệu thực từ hệ thống</Text>
      </div>

      {/* ── Keyword tier cards ── */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={4}>
          <Card bordered={false} style={{ background: '#1677ff', height: '100%' }}>
            {statsLoading ? <Skeleton active paragraph={{ rows: 1 }} /> : (
              <>
                <Statistic
                  title={<Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }}>Tổng từ khóa</Text>}
                  value={total}
                  valueStyle={{ color: '#fff', fontSize: 32, fontWeight: 700 }}
                  prefix={<GlobalOutlined />}
                />
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>organic keywords</Text>
              </>
            )}
          </Card>
        </Col>
        {TIER_DEFS.map(t => (
          <Col xs={12} sm={6} lg={4} key={t.label}>
            <Card bordered={false} style={{ height: '100%' }}>
              {statsLoading ? <Skeleton active paragraph={{ rows: 1 }} /> : (
                <>
                  <Text type="secondary" style={{ fontSize: 12 }}>{t.label}</Text>
                  <div style={{ fontSize: 28, fontWeight: 700, color: t.color, lineHeight: 1.2, margin: '4px 0' }}>
                    {stats?.keywords[t.key] ?? 0}
                  </div>
                  <Progress
                    percent={total > 0 ? Math.round(((stats?.keywords[t.key] ?? 0) / total) * 100) : 0}
                    strokeColor={t.color} showInfo={false} size="small"
                  />
                </>
              )}
            </Card>
          </Col>
        ))}
      </Row>

      {/* ── Chart + Articles ── */}
      <Row gutter={[16, 16]}>
        {/* Trend chart */}
        <Col xs={24} lg={16}>
          <Card title={<><GlobalOutlined style={{ marginRight: 8, color: '#1677ff' }} />Biểu đồ thứ hạng theo tháng</>} bordered={false}>
            {trendLoading ? <Skeleton active /> : trend.length === 0 ? (
              <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Empty description="Chưa có dữ liệu ranking" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={trend} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="top3"  name="Top 3"  stroke="#52c41a" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="top10" name="Top 10" stroke="#1677ff" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="top20" name="Top 20" stroke="#faad14" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>

        {/* Articles stats + donut */}
        <Col xs={24} lg={8}>
          <Card
            title={<><FileTextOutlined style={{ marginRight: 8, color: '#722ed1' }} />Bài viết</>}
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
                        data={donutData.every(d => d.value === 0) ? [{ name: 'empty', value: 1, fill: '#f0f0f0' }] : donutData}
                        cx={50} cy={50} innerRadius={32} outerRadius={50}
                        dataKey="value" strokeWidth={0}
                      >
                        {donutData.every(d => d.value === 0)
                          ? <Cell fill="#f0f0f0" />
                          : donutData.map((d, i) => <Cell key={i} fill={d.fill} />)
                        }
                      </Pie>
                    </PieChart>
                    <div style={{
                      position: 'absolute', textAlign: 'center', lineHeight: 1.2,
                      top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                    }}>
                      <div style={{ fontSize: 16, fontWeight: 700, color: pendingPct > 0 ? '#faad14' : '#52c41a' }}>
                        {pendingPct}%
                      </div>
                      <div style={{ fontSize: 10, color: '#8c8c8c' }}>chưa duyệt</div>
                    </div>
                  </div>
                </Col>

                {/* Stats */}
                <Col span={14}>
                  <div style={{ fontSize: 13, lineHeight: 2 }}>
                    <div>
                      <Text type="secondary">Tổng: </Text>
                      <Text strong>{art.total} bài </Text>
                      {art.pending > 0 && <Text type="warning">(chưa duyệt {art.pending})</Text>}
                    </div>
                    <div>
                      <Text type="secondary">Tháng này: </Text>
                      <Text strong style={{ color: '#1677ff' }}>{art.thisMonth} bài</Text>
                    </div>
                    <div>
                      <Text type="secondary">Tháng trước: </Text>
                      <Text strong>{art.lastMonth} bài</Text>
                    </div>
                    {art.lastMonth > 0 && (
                      <div>
                        <Text type="secondary">So sánh: </Text>
                        <Text strong style={{ color: art.thisMonth >= art.lastMonth ? '#52c41a' : '#ff4d4f' }}>
                          {art.thisMonth >= art.lastMonth ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                          {' '}{Math.abs(art.thisMonth - art.lastMonth)} bài
                        </Text>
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
        title={<><FileTextOutlined style={{ marginRight: 8, color: '#722ed1' }} />Bài viết gần đây</>}
        extra={
          <Button type="link" icon={<EyeOutlined />} onClick={() => navigate('/seo/articles')}>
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
          />
        )}
      </Card>

      {/* ── Top keywords ── */}
      <Card
        title={<><TrophyOutlined style={{ marginRight: 8, color: '#faad14' }} />Top Organic Keywords</>}
        extra={<Text type="secondary">10 từ khóa xếp hạng tốt nhất</Text>}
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
        title={<><TeamOutlined style={{ marginRight: 8, color: '#13c2c2' }} />Lead tháng này</>}
        extra={<Text type="secondary">Khách hàng mới trong tháng</Text>}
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
