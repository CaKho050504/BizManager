import {
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Skeleton,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd'
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BarChartOutlined,
  FileTextOutlined,
  GlobalOutlined,
  ProjectOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ColumnsType } from 'antd/es/table'
import PageHeader from '../../components/common/PageHeader'
import api from '../../lib/axios'

const { Text } = Typography

interface DashboardStats {
  keywords: {
    total: number
    ranked: number
    unranked: number
    top3: number
    top4to10: number
    top11to20: number
    top21to50: number
    top51to100: number
  }
  articles: { total: number; pending: number; thisMonth: number; lastMonth: number }
  customers: { total: number; active: number; thisMonth: number }
  contracts: { total: number; active: number }
  projects: { total: number; active: number }
}

interface TopKeyword {
  id: number
  keyword?: string
  position?: number | null
  domain?: string | null
  group?: string | null
  status?: number | null
}

interface KeywordGroup {
  group: string
  total: number
  ranked: number
  unranked: number
}

interface RecentArticle {
  id: number
  title?: string
  status: string
  wordCount?: number | null
  createdAt?: string | null
}

interface RecentLead {
  id: number
  name?: string
  phone?: string
  source?: string
  status: string
  createdAt?: string | null
}

const fetchStats = () => api.get<DashboardStats>('/dashboard/stats').then((r) => r.data)
const fetchTopKeywords = () => api.get<TopKeyword[]>('/dashboard/top-keywords').then((r) => r.data)
const fetchKeywordGroups = () => api.get<KeywordGroup[]>('/dashboard/keyword-groups').then((r) => r.data)
const fetchRecentArticles = () => api.get<RecentArticle[]>('/dashboard/recent-articles').then((r) => r.data)
const fetchRecentLeads = () => api.get<RecentLead[]>('/dashboard/recent-leads').then((r) => r.data)

const RANK_COLORS = {
  top3: '#f59e0b',
  top10: '#16a34a',
  top20: '#0284c7',
  top50: '#7c3aed',
  top100: '#475569',
  unranked: '#ef4444',
}

const GROUP_COLORS = ['#0284c7', '#16a34a', '#f59e0b', '#7c3aed', '#ef4444', '#0f766e']

function formatDate(value?: string | null) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function rankTag(position?: number | null) {
  if (!position || position <= 0) return <Tag color="red">Chua co hang</Tag>
  if (position <= 3) return <Tag color="gold">Top {position}</Tag>
  if (position <= 10) return <Tag color="green">Top {position}</Tag>
  if (position <= 20) return <Tag color="blue">Top {position}</Tag>
  if (position <= 50) return <Tag color="purple">Top {position}</Tag>
  return <Tag>#{position}</Tag>
}

function SeoMetricCard({
  title,
  value,
  color,
  percent,
}: {
  title: string
  value: number
  color: string
  percent: number
}) {
  return (
    <Card bordered={false} className="dash-stat-card" style={{ height: '100%' }}>
      <Text style={{ color: '#64748b', fontSize: 12, fontWeight: 600 }}>{title}</Text>
      <div style={{ marginTop: 8, color, fontSize: 30, fontWeight: 800, lineHeight: 1 }}>
        {value.toLocaleString()}
      </div>
      <Progress
        percent={percent}
        strokeColor={color}
        trailColor="#eef2f7"
        showInfo={false}
        size="small"
        style={{ marginTop: 12 }}
      />
      <Text style={{ color: '#94a3b8', fontSize: 12 }}>{percent}% tong tu khoa</Text>
    </Card>
  )
}

function InfoTile({
  icon,
  title,
  value,
  suffix,
  color,
}: {
  icon: ReactNode
  title: string
  value: number
  suffix?: string
  color: string
}) {
  return (
    <Card bordered={false} style={{ height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div
          style={{
            alignItems: 'center',
            background: `${color}18`,
            borderRadius: 10,
            color,
            display: 'flex',
            flexShrink: 0,
            fontSize: 22,
            height: 44,
            justifyContent: 'center',
            width: 44,
          }}
        >
          {icon}
        </div>
        <Statistic
          title={<span style={{ color: '#64748b', fontSize: 12 }}>{title}</span>}
          value={value}
          suffix={suffix}
          valueStyle={{ color: '#0f172a', fontSize: 26, fontWeight: 800 }}
        />
      </div>
    </Card>
  )
}

export default function DashboardPage() {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: fetchStats,
    staleTime: 60_000,
  })
  const { data: topKeywords = [], isLoading: keywordLoading } = useQuery({
    queryKey: ['dashboard-top-keywords'],
    queryFn: fetchTopKeywords,
    staleTime: 60_000,
  })
  const { data: keywordGroups = [], isLoading: groupLoading } = useQuery({
    queryKey: ['dashboard-keyword-groups'],
    queryFn: fetchKeywordGroups,
    staleTime: 60_000,
  })
  const { data: articles = [], isLoading: articleLoading } = useQuery({
    queryKey: ['dashboard-recent-articles'],
    queryFn: fetchRecentArticles,
    staleTime: 60_000,
  })
  const { data: leads = [], isLoading: leadLoading } = useQuery({
    queryKey: ['dashboard-recent-leads'],
    queryFn: fetchRecentLeads,
    staleTime: 60_000,
  })

  const keywordTotal = stats?.keywords.total ?? 0
  const pct = (value: number) => (keywordTotal > 0 ? Math.round((value / keywordTotal) * 100) : 0)

  const rankData = stats
    ? [
        { label: 'Top 3', value: stats.keywords.top3, fill: RANK_COLORS.top3 },
        { label: 'Top 4-10', value: stats.keywords.top4to10, fill: RANK_COLORS.top10 },
        { label: 'Top 11-20', value: stats.keywords.top11to20, fill: RANK_COLORS.top20 },
        { label: 'Top 21-50', value: stats.keywords.top21to50, fill: RANK_COLORS.top50 },
        { label: 'Top 51-100', value: stats.keywords.top51to100, fill: RANK_COLORS.top100 },
        { label: 'Chua co hang', value: stats.keywords.unranked, fill: RANK_COLORS.unranked },
      ]
    : []

  const groupChartData = keywordGroups.map((item, index) => ({
    ...item,
    fill: GROUP_COLORS[index % GROUP_COLORS.length],
  }))

  const keywordColumns: ColumnsType<TopKeyword> = [
    {
      title: 'Tu khoa',
      dataIndex: 'keyword',
      render: (value?: string) => <Text strong>{value || '-'}</Text>,
    },
    {
      title: 'Hang',
      dataIndex: 'position',
      width: 130,
      render: rankTag,
    },
    {
      title: 'Nhom SEO',
      dataIndex: 'group',
      width: 150,
      render: (value?: string) => value ? <Tag color="blue">{value}</Tag> : <Text type="secondary">-</Text>,
    },
    {
      title: 'Link',
      dataIndex: 'domain',
      width: 260,
      render: (value?: string) => <Text ellipsis style={{ maxWidth: 240 }}>{value || '-'}</Text>,
    },
  ]

  const articleColumns: ColumnsType<RecentArticle> = [
    {
      title: 'Bai viet',
      dataIndex: 'title',
      render: (value?: string) => <Text strong>{value || '-'}</Text>,
    },
    {
      title: 'Trang thai',
      dataIndex: 'status',
      width: 140,
      render: (value: string) => <Tag color={value === 'Published' ? 'green' : value === 'Review' ? 'blue' : 'default'}>{value}</Tag>,
    },
    {
      title: 'Ngay tao',
      dataIndex: 'createdAt',
      width: 130,
      render: formatDate,
    },
  ]

  const leadColumns: ColumnsType<RecentLead> = [
    {
      title: 'Khach hang',
      dataIndex: 'name',
      render: (value?: string) => <Text strong>{value || '-'}</Text>,
    },
    {
      title: 'Dien thoai',
      dataIndex: 'phone',
      width: 150,
      render: (value?: string) => value || '-',
    },
    {
      title: 'Nguon',
      dataIndex: 'source',
      width: 130,
      render: (value?: string) => value ? <Tag>{value}</Tag> : '-',
    },
    {
      title: 'Ngay tao',
      dataIndex: 'createdAt',
      width: 130,
      render: formatDate,
    },
  ]

  return (
    <div className="dashboard-page">
      <PageHeader title="Tong quan SEO" />

      <Card
        bordered={false}
        className="seo-overview-panel"
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <GlobalOutlined style={{ color: '#0284c7', fontSize: 22 }} />
            <span>Du lieu SEO tu AppClean</span>
          </div>
        }
      >
        {statsLoading ? (
          <Skeleton active paragraph={{ rows: 6 }} />
        ) : (
          <>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={6}>
                <Card bordered={false} className="seo-total-card">
                  <Text style={{ color: 'rgba(255,255,255,.78)', fontWeight: 600 }}>Tong tu khoa</Text>
                  <div style={{ color: '#fff', fontSize: 52, fontWeight: 900, lineHeight: 1, marginTop: 12 }}>
                    {keywordTotal.toLocaleString()}
                  </div>
                  <Text style={{ color: 'rgba(255,255,255,.72)' }}>
                    {stats?.keywords.ranked ?? 0} da co hang, {stats?.keywords.unranked ?? 0} chua co hang
                  </Text>
                </Card>
              </Col>
              <Col xs={12} md={6}>
                <SeoMetricCard title="Top 10" value={(stats?.keywords.top3 ?? 0) + (stats?.keywords.top4to10 ?? 0)} color="#16a34a" percent={pct((stats?.keywords.top3 ?? 0) + (stats?.keywords.top4to10 ?? 0))} />
              </Col>
              <Col xs={12} md={6}>
                <SeoMetricCard title="Top 20" value={(stats?.keywords.top3 ?? 0) + (stats?.keywords.top4to10 ?? 0) + (stats?.keywords.top11to20 ?? 0)} color="#0284c7" percent={pct((stats?.keywords.top3 ?? 0) + (stats?.keywords.top4to10 ?? 0) + (stats?.keywords.top11to20 ?? 0))} />
              </Col>
              <Col xs={12} md={6}>
                <SeoMetricCard title="Chua co hang" value={stats?.keywords.unranked ?? 0} color="#ef4444" percent={pct(stats?.keywords.unranked ?? 0)} />
              </Col>
            </Row>

            <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
              <Col xs={24} lg={15}>
                <Card bordered={false} title="Phan bo thu hang" style={{ height: '100%' }}>
                  <ResponsiveContainer width="100%" height={320}>
                    <BarChart data={rankData} margin={{ top: 12, right: 18, left: 0, bottom: 8 }}>
                      <CartesianGrid stroke="#e5edf5" strokeDasharray="4 4" />
                      <XAxis dataKey="label" tick={{ fill: '#475569', fontSize: 12 }} interval={0} />
                      <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                      <Tooltip
                        cursor={{ fill: 'rgba(2,132,199,.08)' }}
                        contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 8px 24px rgba(15,23,42,.12)' }}
                      />
                      <Bar dataKey="value" name="So tu khoa" radius={[6, 6, 0, 0]} barSize={48}>
                        {rankData.map((entry) => <Cell key={entry.label} fill={entry.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </Card>
              </Col>
              <Col xs={24} lg={9}>
                <Card bordered={false} title="Nhom tu khoa" style={{ height: '100%' }}>
                  {groupLoading ? (
                    <Skeleton active paragraph={{ rows: 5 }} />
                  ) : groupChartData.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chua co nhom tu khoa" />
                  ) : (
                    <ResponsiveContainer width="100%" height={320}>
                      <PieChart>
                        <Pie data={groupChartData} dataKey="total" nameKey="group" outerRadius={104} innerRadius={58} paddingAngle={2}>
                          {groupChartData.map((entry) => <Cell key={entry.group} fill={entry.fill} />)}
                        </Pie>
                        <Tooltip />
                        <Legend verticalAlign="bottom" height={42} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </Card>
              </Col>
            </Row>
          </>
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={12} lg={6}>
          <InfoTile icon={<FileTextOutlined />} title="Bai viet SEO" value={stats?.articles.total ?? 0} color="#7c3aed" />
        </Col>
        <Col xs={12} lg={6}>
          <InfoTile icon={<TeamOutlined />} title="Khach hang" value={stats?.customers.total ?? 0} suffix={`${stats?.customers.active ?? 0} active`} color="#0284c7" />
        </Col>
        <Col xs={12} lg={6}>
          <InfoTile icon={<SafetyCertificateOutlined />} title="Hop dong" value={stats?.contracts.total ?? 0} suffix={`${stats?.contracts.active ?? 0} active`} color="#16a34a" />
        </Col>
        <Col xs={12} lg={6}>
          <InfoTile icon={<ProjectOutlined />} title="Du an" value={stats?.projects.total ?? 0} suffix={`${stats?.projects.active ?? 0} active`} color="#f59e0b" />
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card
            bordered={false}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <TrophyOutlined style={{ color: '#f59e0b' }} />
                <span>Tu khoa SEO</span>
              </div>
            }
          >
            {keywordLoading ? (
              <Skeleton active paragraph={{ rows: 8 }} />
            ) : topKeywords.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chua co du lieu tu khoa" />
            ) : (
              <Table dataSource={topKeywords} columns={keywordColumns} rowKey="id" pagination={false} size="small" scroll={{ x: 760 }} />
            )}
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card
            bordered={false}
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <BarChartOutlined style={{ color: '#0284c7' }} />
                <span>Khach hang gan day</span>
              </div>
            }
          >
            {leadLoading ? (
              <Skeleton active paragraph={{ rows: 8 }} />
            ) : leads.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chua co khach hang" />
            ) : (
              <Table dataSource={leads} columns={leadColumns} rowKey="id" pagination={false} size="small" scroll={{ x: 600 }} />
            )}
          </Card>
        </Col>
      </Row>

      <Card bordered={false} title="Bai viet SEO gan day">
        {articleLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : articles.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Bang TSEO_BaiViet chua co du lieu" />
        ) : (
          <Table dataSource={articles} columns={articleColumns} rowKey="id" pagination={false} size="small" scroll={{ x: 600 }} />
        )}
      </Card>
    </div>
  )
}
