import { useState } from 'react'
import {
  Button, Card, Col, DatePicker, Form, InputNumber, Modal, Row, Select,
  Skeleton, Space, Spin, Statistic, Table, Tabs, Tag,
  Typography, Alert, Checkbox, TimePicker, Switch, Badge, Progress,
} from 'antd'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area,
} from 'recharts'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  TeamOutlined, FileTextOutlined, GlobalOutlined, TrophyOutlined,
  RiseOutlined, DollarOutlined, MailOutlined, SendOutlined, ReloadOutlined,
  DownloadOutlined, SyncOutlined, FireOutlined, UserSwitchOutlined,
  CalendarOutlined, CheckCircleOutlined, CloseCircleOutlined,
} from '@ant-design/icons'
import PageHeader from '../../components/common/PageHeader'
import api from '../../lib/axios'
import { fmtVnd } from '../../lib/format'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { useParams } from 'react-router-dom'

const { RangePicker } = DatePicker

const { Text } = Typography

const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899']

const STATUS_COLOR: Record<string, string> = {
  Active: 'success', Potential: 'processing', Inactive: 'warning', Lost: 'error',
  Draft: 'default', Review: 'processing', Published: 'success', Archived: 'warning',
  Paused: 'warning',
}

const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => {
  const y = new Date().getFullYear() - i
  return { value: y, label: `Năm ${y}` }
})

const REFETCH_MS = 5 * 60_000  // auto-refresh every 5 minutes

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ title, value, suffix, icon, color }: {
  title: string; value: string | number; suffix?: string
  icon: React.ReactNode; color: string
}) {
  // Derive light background from color
  const bgMap: Record<string, string> = {
    '#0ea5e9': '#e0f2fe', '#10b981': '#d1fae5', '#f59e0b': '#fef3c7',
    '#ef4444': '#fee2e2', '#8b5cf6': '#ede9fe', '#06b6d4': '#cffafe',
    '#f97316': '#ffedd5', '#ec4899': '#fce7f3',
    '#722ed1': '#ede9fe', '#fa8c16': '#ffedd5', '#f5222d': '#fee2e2',
    '#13c2c2': '#cffafe', '#1677ff': '#dbeafe', '#52c41a': '#d1fae5',
  }
  const lightBg = bgMap[color] ?? '#f8fafc'
  return (
    <Card style={{ height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
        <div style={{
          width: 48, height: 48, borderRadius: 12, flexShrink: 0,
          background: lightBg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: color, fontSize: 22,
        }}>
          {icon}
        </div>
        <Statistic
          title={<span style={{ color: '#64748b', fontSize: 12, fontWeight: 500 }}>{title}</span>}
          value={value}
          suffix={suffix}
          valueStyle={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}
        />
      </div>
    </Card>
  )
}

function SectionCard({ title, children, span = 12 }: {
  title: string; children: React.ReactNode; span?: number
}) {
  return (
    <Col span={span}>
      <Card title={<Text strong>{title}</Text>} styles={{ body: { padding: '12px 16px' } }}>
        {children}
      </Card>
    </Col>
  )
}

function TabPane({ loading, error, children }: {
  loading: boolean; error: boolean; children: React.ReactNode
}) {
  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
      <Spin size="large" />
    </div>
  )
  if (error) return (
    <Alert
      type="error"
      message="Không thể tải dữ liệu báo cáo. Vui lòng thử lại."
      style={{ margin: '24px 0' }}
    />
  )
  return <>{children}</>
}

// ── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ year }: { year: number }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['report-overview', year],
    queryFn: () => api.get('/reports/overview', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
    refetchInterval: REFETCH_MS,
  })

  return (
    <TabPane loading={isLoading} error={isError}>
      {data && (
        <Row gutter={[16, 16]}>
          <Col span={6}><StatCard title="Tổng khách hàng" value={data.customers.total} icon={<TeamOutlined />} color="#0ea5e9" /></Col>
          <Col span={6}><StatCard title="Khách đang hoạt động" value={data.customers.active} icon={<TeamOutlined />} color="#10b981" /></Col>
          <Col span={6}><StatCard title="Hợp đồng đang hiệu lực" value={data.contracts.active} icon={<FileTextOutlined />} color="#8b5cf6" /></Col>
          <Col span={6}><StatCard title="Giá trị HĐ đang hiệu lực" value={fmtVnd(data.contracts.totalValue)} icon={<DollarOutlined />} color="#f97316" /></Col>
          <Col span={6}><StatCard title={`KH mới năm ${year}`} value={data.customers.newThisYear} icon={<RiseOutlined />} color="#06b6d4" /></Col>
          <Col span={6}><StatCard title={`Doanh thu năm ${year}`} value={fmtVnd(data.contracts.yearValue)} icon={<DollarOutlined />} color="#ef4444" /></Col>
          <Col span={6}><StatCard title="Tổng từ khóa SEO" value={data.seo.totalKeywords} icon={<GlobalOutlined />} color="#0ea5e9" /></Col>
          <Col span={6}><StatCard title="Từ khóa Top 10" value={data.seo.top10Keywords} icon={<TrophyOutlined />} color="#f59e0b" /></Col>
        </Row>
      )}
    </TabPane>
  )
}

// ── Customers Tab ─────────────────────────────────────────────────────────────

function CustomersTab({ year }: { year: number }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['report-customers', year],
    queryFn: () => api.get('/reports/customers', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
    refetchInterval: REFETCH_MS,
  })

  return (
    <TabPane loading={isLoading} error={isError}>
      {data && (
        <Row gutter={[16, 16]}>
          <SectionCard title={`Khách hàng mới theo tháng — ${year}`} span={24}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={data.monthlyNew} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Khách mới" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Theo trạng thái" span={8}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={data.byStatus} dataKey="count" nameKey="status" cx="50%" cy="50%"
                  outerRadius={80} label={(p: any) => `${p.status} ${((Number(p.percent) || 0) * 100).toFixed(0)}%`}
                  labelLine={false}>
                  {data.byStatus.map((_: unknown, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Theo nguồn" span={8}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.bySource} layout="vertical" margin={{ left: 20, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="source" tick={{ fontSize: 11 }} width={80} />
                <Tooltip />
                <Bar dataKey="count" name="Số KH" fill="#06b6d4" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Theo ngành nghề" span={8}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.byIndustry} layout="vertical" margin={{ left: 20, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="industry" tick={{ fontSize: 11 }} width={80} />
                <Tooltip />
                <Bar dataKey="count" name="Số KH" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Hoạt động theo loại" span={12}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.byActivity} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="type" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Số lần" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Chi tiết theo trạng thái" span={12}>
            <Table size="small" rowKey="status" pagination={false} dataSource={data.byStatus}
              columns={[
                { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag> },
                { title: 'Số lượng', dataIndex: 'count', align: 'right' as const },
                {
                  title: 'Tỉ lệ', align: 'right' as const,
                  render: (_: unknown, row: { count: number }) => {
                    const total = data.byStatus.reduce((s: number, x: { count: number }) => s + x.count, 0)
                    return `${total > 0 ? ((row.count / total) * 100).toFixed(1) : 0}%`
                  },
                },
              ]}
            />
          </SectionCard>
        </Row>
      )}
    </TabPane>
  )
}

// ── Contracts Tab ─────────────────────────────────────────────────────────────

function ContractsTab({ year }: { year: number }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['report-contracts', year],
    queryFn: () => api.get('/reports/contracts', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
    refetchInterval: REFETCH_MS,
  })

  return (
    <TabPane loading={isLoading} error={isError}>
      {data && (
        <Row gutter={[16, 16]}>
          <SectionCard title={`Giá trị hợp đồng theo tháng — ${year}`} span={24}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.monthly} margin={{ top: 4, right: 16, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={v => fmtVnd(v)} />
                <Tooltip formatter={(v: unknown) => fmtVnd(Number(v))} />
                <Legend />
                <Bar dataKey="value" name="Giá trị (VND)" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Theo trạng thái" span={8}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={data.byStatus} dataKey="count" nameKey="status" cx="50%" cy="50%"
                  outerRadius={80} label={(p: any) => `${p.status} ${((Number(p.percent) || 0) * 100).toFixed(0)}%`}
                  labelLine={false}>
                  {data.byStatus.map((_: unknown, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Theo loại hợp đồng" span={8}>
            <Table size="small" rowKey="type" pagination={false} dataSource={data.byType}
              columns={[
                { title: 'Loại HĐ', dataIndex: 'type' },
                { title: 'Số HĐ', dataIndex: 'count', align: 'right' as const },
                { title: 'Giá trị', dataIndex: 'value', align: 'right' as const, render: (v: number) => fmtVnd(v) },
              ]}
            />
          </SectionCard>

          <SectionCard title="Giá trị theo trạng thái" span={8}>
            <Table size="small" rowKey="status" pagination={false} dataSource={data.byStatus}
              columns={[
                { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag> },
                { title: 'Số HĐ', dataIndex: 'count', align: 'right' as const },
                { title: 'Giá trị', dataIndex: 'value', align: 'right' as const, render: (v: number) => fmtVnd(v) },
              ]}
            />
          </SectionCard>

          <SectionCard title="Top khách hàng theo giá trị hợp đồng" span={24}>
            <Table size="small" rowKey="customerId" pagination={false} dataSource={data.topCustomers}
              columns={[
                { title: '#', render: (_: unknown, __: unknown, i: number) => i + 1, width: 40 },
                { title: 'Khách hàng', dataIndex: 'customerName' },
                { title: 'Số HĐ', dataIndex: 'contractCount', align: 'right' as const, width: 80 },
                {
                  title: 'Tổng giá trị', dataIndex: 'totalValue', align: 'right' as const,
                  render: (v: number) => <Text strong style={{ color: '#0ea5e9' }}>{fmtVnd(v)}</Text>,
                },
              ]}
            />
          </SectionCard>
        </Row>
      )}
    </TabPane>
  )
}

// ── SEO Tab ───────────────────────────────────────────────────────────────────

function SeoTab({ year }: { year: number }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['report-seo', year],
    queryFn: () => api.get('/reports/seo', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
    refetchInterval: REFETCH_MS,
  })

  const tierColors = ['#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#06b6d4', '#e2e8f0']

  return (
    <TabPane loading={isLoading} error={isError}>
      {data && (
        <Row gutter={[16, 16]}>
          <SectionCard title="Xu hướng thứ hạng từ khóa (12 tháng gần nhất)" span={16}>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data.rankingTrend} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="top3"  name="Top 3"  stroke="#f59e0b" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="top10" name="Top 10" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="top20" name="Top 20" stroke="#0ea5e9" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Phân bổ thứ hạng từ khóa" span={8}>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={data.keywordTiers.filter((t: { count: number }) => t.count > 0)}
                  dataKey="count" nameKey="tier"
                  cx="50%" cy="50%" innerRadius={50} outerRadius={90}
                  label={(p: any) => `${p.tier}: ${p.count}`}
                  labelLine={false}
                >
                  {data.keywordTiers.map((_: unknown, i: number) => (
                    <Cell key={i} fill={tierColors[i % tierColors.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title={`Bài viết mới theo tháng — ${year}`} span={16}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.monthlyArticles} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Tổng bài" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ai"    name="Bài AI"   fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </SectionCard>

          <SectionCard title="Bài viết theo trạng thái" span={8}>
            <Table size="small" rowKey="status" pagination={false} dataSource={data.articleByStatus}
              columns={[
                { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag> },
                { title: 'Số bài', dataIndex: 'count', align: 'right' as const },
              ]}
            />
          </SectionCard>

          <SectionCard title="Top 10 từ khóa theo Search Volume" span={24}>
            <Table size="small" rowKey="keyword" pagination={false} dataSource={data.topKeywords}
              columns={[
                { title: '#', render: (_: unknown, __: unknown, i: number) => i + 1, width: 40 },
                { title: 'Từ khóa', dataIndex: 'keyword' },
                { title: 'Search Volume', dataIndex: 'volume', align: 'right' as const, render: (v: number) => v?.toLocaleString('vi') ?? '-' },
                {
                  title: 'Thứ hạng', dataIndex: 'ranking', align: 'right' as const,
                  render: (v?: number) => {
                    if (!v) return <Tag>—</Tag>
                    const color = v <= 3 ? 'gold' : v <= 10 ? 'green' : v <= 20 ? 'blue' : 'default'
                    return <Tag color={color}>#{v}</Tag>
                  },
                },
                {
                  title: 'Trạng thái', dataIndex: 'status',
                  render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag>,
                },
              ]}
            />
          </SectionCard>
        </Row>
      )}
    </TabPane>
  )
}

// ── Lead Analytics Tab ────────────────────────────────────────────────────────

const LEAD_SOURCE_LABEL: Record<string, string> = {
  WEBSITE: 'Website', SOCIAL: 'Mạng XH', REFERRAL: 'Giới thiệu',
  EVENT: 'Sự kiện', COLD_CALL: 'Cold Call', OTHER: 'Khác', 'Khác': 'Khác',
}
const LEAD_STATUS_LABEL: Record<string, string> = {
  Potential: 'Tiềm năng', Active: 'Đang HT', Inactive: 'Tạm ngưng', Lost: 'Đã hủy HT',
}
const LEAD_STATUS_COLOR: Record<string, string> = {
  Potential: 'blue', Active: 'green', Inactive: 'orange', Lost: 'red',
}
const LEAD_SOURCE_OPTS = [
  { value: 'WEBSITE', label: 'Website' },
  { value: 'SOCIAL', label: 'Mạng xã hội' },
  { value: 'REFERRAL', label: 'Giới thiệu' },
  { value: 'EVENT', label: 'Sự kiện' },
  { value: 'COLD_CALL', label: 'Cold Call' },
  { value: 'OTHER', label: 'Khác' },
]
const LEAD_STATUS_OPTS = [
  { value: 'Potential', label: 'Tiềm năng' },
  { value: 'Active', label: 'Đang hợp tác' },
  { value: 'Inactive', label: 'Tạm ngưng' },
  { value: 'Lost', label: 'Đã hủy hợp tác' },
]
const FUNNEL_COLORS: Record<string, string> = {
  Potential: '#0ea5e9', Active: '#10b981', Inactive: '#f59e0b', Lost: '#ef4444',
}

interface LeadItem {
  id: string; code: string; name: string
  phone?: string; email?: string
  source?: string; industry?: string
  status: string; createdAt: string
}
interface LeadStat { status: string; count: number }
interface LeadSource { source: string; count: number }

function LeadTab() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().startOf('month'), dayjs(),
  ])
  const [filterSource, setFilterSource] = useState<string | undefined>()
  const [filterStatus, setFilterStatus] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [exporting, setExporting] = useState(false)

  const params = {
    from: dateRange[0].startOf('day').toISOString(),
    to: dateRange[1].endOf('day').toISOString(),
    source: filterSource,
    status: filterStatus,
    page,
    pageSize,
  }

  const { data, isLoading, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['report-leads', params],
    queryFn: () => api.get('/reports/leads', { params }).then(r => r.data),
    refetchInterval: 60_000,
  })

  const datePresets: { label: string; value: [Dayjs, Dayjs] }[] = [
    { label: 'Hôm nay', value: [dayjs().startOf('day'), dayjs()] },
    { label: 'Tuần này', value: [dayjs().startOf('week'), dayjs()] },
    { label: 'Tháng này', value: [dayjs().startOf('month'), dayjs()] },
    { label: 'Tháng trước', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
    { label: '3 tháng', value: [dayjs().subtract(2, 'month').startOf('month'), dayjs()] },
  ]

  async function exportCsv() {
    setExporting(true)
    try {
      const res = await api.get('/reports/leads', { params: { ...params, page: 1, pageSize: 2000 } })
      const leads: LeadItem[] = res.data.items ?? []
      const headers = ['STT', 'Mã KH', 'Tên khách hàng', 'SĐT', 'Email', 'Nguồn', 'Ngành nghề', 'Trạng thái', 'Ngày tạo']
      const rows = leads.map((item, i) => [
        i + 1, item.code, item.name, item.phone ?? '', item.email ?? '',
        LEAD_SOURCE_LABEL[item.source ?? ''] ?? item.source ?? '',
        item.industry ?? '',
        LEAD_STATUS_LABEL[item.status] ?? item.status,
        dayjs(item.createdAt).format('DD/MM/YYYY HH:mm'),
      ])
      const csv = [headers, ...rows]
        .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n')
      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `leads_${dayjs().format('YYYYMMDD_HHmm')}.csv`
      a.click(); URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  const byStatus: LeadStat[] = data?.byStatus ?? []
  const bySource: LeadSource[] = data?.bySource ?? []
  const funnelTotal = data?.total ?? 0
  const activeCount = byStatus.find(s => s.status === 'Active')?.count ?? 0
  const convRate = funnelTotal > 0 ? Math.round(activeCount / funnelTotal * 100) : 0
  const topSourceLabel = LEAD_SOURCE_LABEL[data?.topSource ?? ''] ?? data?.topSource ?? '—'
  const pieData = byStatus.map(s => ({ ...s, name: LEAD_STATUS_LABEL[s.status] ?? s.status }))
  const barData = bySource.map(s => ({ ...s, name: LEAD_SOURCE_LABEL[s.source] ?? s.source }))
  const lineData: { date: string; count: number }[] = data?.byDay ?? []

  const columns = [
    { title: 'STT', width: 52, align: 'center' as const, render: (_: unknown, __: unknown, i: number) => (page - 1) * pageSize + i + 1 },
    {
      title: 'Tên khách hàng', dataIndex: 'name',
      render: (v: string, r: LeadItem) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>{v}</Text>
          <div style={{ fontSize: 11, color: '#8c8c8c' }}>{r.code}</div>
        </div>
      ),
    },
    { title: 'SĐT', dataIndex: 'phone', width: 120, render: (v?: string) => v ?? '—' },
    {
      title: 'Nguồn', dataIndex: 'source', width: 120,
      render: (v?: string) => <Tag>{LEAD_SOURCE_LABEL[v ?? ''] ?? v ?? 'Khác'}</Tag>,
    },
    { title: 'Ngành nghề', dataIndex: 'industry', width: 140, render: (v?: string) => v ?? '—' },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 130,
      render: (v: string) => <Tag color={LEAD_STATUS_COLOR[v] ?? 'default'}>{LEAD_STATUS_LABEL[v] ?? v}</Tag>,
    },
    {
      title: 'Ngày tạo', dataIndex: 'createdAt', width: 140,
      render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm'),
    },
  ]

  if (isError) return (
    <Alert type="error" message="Không thể tải dữ liệu lead. Vui lòng thử lại." style={{ margin: '24px 0' }} />
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Filter bar */}
      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap size={8}>
          <RangePicker
            value={dateRange}
            presets={datePresets}
            format="DD/MM/YYYY"
            onChange={val => { if (val?.[0] && val?.[1]) { setDateRange([val[0], val[1]]); setPage(1) } }}
          />
          <Select allowClear placeholder="Nguồn KH" value={filterSource} options={LEAD_SOURCE_OPTS}
            onChange={v => { setFilterSource(v); setPage(1) }} style={{ width: 150 }} />
          <Select allowClear placeholder="Trạng thái" value={filterStatus} options={LEAD_STATUS_OPTS}
            onChange={v => { setFilterStatus(v); setPage(1) }} style={{ width: 150 }} />
          <Button icon={<ReloadOutlined />} onClick={() => refetch()}>Làm mới</Button>
          <Button icon={<DownloadOutlined />} loading={exporting} onClick={exportCsv}>Xuất CSV</Button>
          <Space size={4} style={{ color: '#8c8c8c', fontSize: 12 }}>
            <Badge status="processing" color="green" />
            Real-time · cập nhật {dataUpdatedAt ? dayjs(dataUpdatedAt).format('HH:mm:ss') : '—'}
          </Space>
        </Space>
      </Card>

      {/* Stat cards */}
      <Row gutter={[16, 16]}>
        {[
          {
            title: <Space size={4}><CalendarOutlined />Tổng lead kỳ này</Space>,
            value: data?.total ?? 0, color: '#0ea5e9', icon: <TeamOutlined />,
          },
          {
            title: <Space size={4}><SyncOutlined spin={isLoading} />Lead hôm nay</Space>,
            value: data?.today ?? 0, color: '#10b981', icon: <RiseOutlined />,
          },
          {
            title: <Space size={4}><UserSwitchOutlined />Tỉ lệ chuyển đổi</Space>,
            value: data?.conversionRate ?? 0, suffix: '%', color: '#8b5cf6',
            extra: <Progress percent={data?.conversionRate ?? 0} showInfo={false} strokeColor="#8b5cf6" size="small" style={{ marginTop: 8 }} />,
          },
          {
            title: <Space size={4}><FireOutlined />Nguồn dẫn đầu</Space>,
            value: topSourceLabel, color: '#f97316',
            extra: bySource[0] && <Text type="secondary" style={{ fontSize: 12 }}>{bySource[0].count} lead · {funnelTotal > 0 ? Math.round(bySource[0].count / funnelTotal * 100) : 0}%</Text>,
          },
        ].map((card, i) => (
          <Col xs={24} sm={12} lg={6} key={i}>
            <Skeleton loading={isLoading} active paragraph={{ rows: 2 }}>
              <Card style={{ borderTop: `3px solid ${card.color}` }}>
                <Statistic
                  title={card.title}
                  value={card.value}
                  suffix={card.suffix}
                  prefix={card.icon && <span style={{ color: card.color, marginRight: 4 }}>{card.icon}</span>}
                  valueStyle={{ color: card.color, fontSize: typeof card.value === 'string' ? 20 : 28, fontWeight: 800 }}
                />
                {card.extra}
              </Card>
            </Skeleton>
          </Col>
        ))}
      </Row>

      {/* Charts row 1: area + pie */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16}>
          <Card title={<Text strong><RiseOutlined style={{ color: '#1677ff', marginRight: 6 }} />Lead theo ngày</Text>}
            styles={{ body: { padding: '12px 16px' } }}>
            {isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={lineData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="leadGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" name="Lead" stroke="#0ea5e9"
                    fill="url(#leadGrad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title={<Text strong>Theo trạng thái</Text>} styles={{ body: { padding: '12px 16px' } }}
            style={{ height: '100%' }}>
            {isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={pieData} dataKey="count" nameKey="name" cx="50%" cy="50%"
                      innerRadius={45} outerRadius={72} paddingAngle={3}>
                      {pieData.map((_: unknown, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend iconSize={10} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ marginTop: 8 }}>
                  {pieData.map((item: { name: string; count: number }, i: number) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span style={{ color: COLORS[i % COLORS.length] }}>■ {item.name}</span>
                      <span>{item.count} <Text type="secondary">({funnelTotal > 0 ? Math.round(item.count / funnelTotal * 100) : 0}%)</Text></span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        </Col>
      </Row>

      {/* Charts row 2: source bar + funnel */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card title={<Text strong>Lead theo nguồn</Text>} styles={{ body: { padding: '12px 16px' } }}>
            {isLoading ? <Skeleton active paragraph={{ rows: 4 }} /> : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={barData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Số lead" radius={[4, 4, 0, 0]}>
                    {barData.map((_: unknown, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title={<Text strong>Phễu chuyển đổi</Text>} styles={{ body: { padding: '16px' } }}>
            {isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {LEAD_STATUS_OPTS.map(opt => {
                  const count = byStatus.find(s => s.status === opt.value)?.count ?? 0
                  const pct = funnelTotal > 0 ? Math.round(count / funnelTotal * 100) : 0
                  return (
                    <div key={opt.value}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13 }}>
                        <Text>{opt.label}</Text>
                        <Space size={8}>
                          <Text strong>{count}</Text>
                          <Text type="secondary">{pct}%</Text>
                        </Space>
                      </div>
                      <Progress percent={pct} showInfo={false} strokeColor={FUNNEL_COLORS[opt.value]} size="small" />
                    </div>
                  )
                })}
                <div style={{ marginTop: 4, paddingTop: 10, borderTop: '1px solid #f0f0f0', fontSize: 12 }}>
                  <Text type="secondary">
                    Chuyển đổi (Tiềm năng → HT): <Text strong style={{ color: '#52c41a' }}>{convRate}%</Text>
                  </Text>
                </div>
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Lead list */}
      <Card
        title={<Space><Text strong>Danh sách lead</Text><Tag color="blue">{data?.total ?? 0} tổng</Tag></Space>}
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          scroll={{ x: 850 }}
          size="small"
          pagination={{
            current: page, pageSize, total: data?.total ?? 0,
            showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'],
            showTotal: t => `${t} lead`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps) },
          }}
        />
      </Card>
    </div>
  )
}

// ── Send Report Modal ─────────────────────────────────────────────────────────

interface HistoryItem {
  id: string
  recipients: string
  sections: string
  periodType: string
  reportDate: string | null
  success: boolean
  errorMessage: string | null
  sentBy: string
  createdAt: string
}

const SECTION_LABELS: Record<string, string> = {
  overview: 'Tổng quan',
  customers: 'Khách hàng',
  contracts: 'Hợp đồng',
  seo: 'SEO',
  leads: 'Lead / CRM',
}

function parseJsonList(value: string) {
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map(String) : [String(value)]
  } catch {
    return value ? [value] : []
  }
}

function HistoryTab() {
  const [page, setPage] = useState(1)
  const pageSize = 20

  const { data, isLoading } = useQuery({
    queryKey: ['report-history', page],
    queryFn: () => api.get('/reports/history', { params: { page, pageSize } }).then(r => r.data),
    staleTime: 30_000,
  })

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <Table
        rowKey="id"
        loading={isLoading}
        dataSource={data?.items ?? []}
        size="small"
        scroll={{ x: 920 }}
        columns={[
          {
            title: 'Trạng thái',
            dataIndex: 'success',
            width: 130,
            render: (ok: boolean) => ok
              ? <Tag icon={<CheckCircleOutlined />} color="success">Thành công</Tag>
              : <Tag icon={<CloseCircleOutlined />} color="error">Thất bại</Tag>,
          },
          {
            title: 'Thời gian gửi',
            dataIndex: 'createdAt',
            width: 150,
            render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm'),
          },
          { title: 'Người gửi', dataIndex: 'sentBy', width: 140 },
          {
            title: 'Kỳ báo cáo',
            key: 'period',
            width: 150,
            render: (_: unknown, row: HistoryItem) => (
              <Space direction="vertical" size={0}>
                <Tag color="blue">{row.periodType}</Tag>
                {row.reportDate && <Text type="secondary" style={{ fontSize: 12 }}>{row.reportDate}</Text>}
              </Space>
            ),
          },
          {
            title: 'Người nhận',
            dataIndex: 'recipients',
            render: (value: string) => <Text style={{ fontSize: 12 }}>{parseJsonList(value).join(', ')}</Text>,
          },
          {
            title: 'Phần báo cáo',
            dataIndex: 'sections',
            render: (value: string) => (
              <Space size={4} wrap>
                {parseJsonList(value).map(section => (
                  <Tag key={section}>{SECTION_LABELS[section] ?? section}</Tag>
                ))}
              </Space>
            ),
          },
          {
            title: 'Lỗi',
            dataIndex: 'errorMessage',
            render: (value: string | null) => value
              ? <Text type="danger" style={{ fontSize: 12 }}>{value}</Text>
              : <Text type="secondary">-</Text>,
          },
        ]}
        pagination={{
          current: page,
          pageSize,
          total: data?.total ?? 0,
          showTotal: total => `${total} bản ghi`,
          onChange: nextPage => setPage(nextPage),
        }}
      />
    </Card>
  )
}

const SECTION_OPTIONS = [
  { label: 'Tổng quan', value: 'overview' },
  { label: 'Khách hàng', value: 'customers' },
  { label: 'Hợp đồng', value: 'contracts' },
  { label: 'SEO', value: 'seo' },
  { label: 'Lead / CRM', value: 'leads' },
]

const PERIOD_OPTIONS = [
  { label: 'Theo năm', value: 'year' },
  { label: 'Theo tháng', value: 'month' },
  { label: 'Theo ngày', value: 'day' },
  { label: 'Theo giờ', value: 'hour' },
]

const FREQUENCY_OPTIONS = [
  { label: 'Hàng ngày', value: 'daily' },
  { label: 'Hàng tháng', value: 'monthly' },
  { label: 'Hàng năm', value: 'yearly' },
]

function normalizeEmails(values?: string[]) {
  return Array.from(new Set(
    (values ?? [])
      .flatMap(value => value.split(/[;,\n\r\s]+/))
      .map(value => value.trim().replace(/[;,]+$/g, ''))
      .filter(Boolean)
  ))
}

function SendReportModal({ open, year, onClose }: { open: boolean; year: number; onClose: () => void }) {
  const [form] = Form.useForm()
  const [scheduleForm] = Form.useForm()
  const periodType = Form.useWatch('periodType', form) ?? 'year'
  const frequency = Form.useWatch('frequency', scheduleForm) ?? 'monthly'

  const mutation = useMutation({
    mutationFn: (values: {
      emails: string[]
      sections: string[]
      periodType: string
      reportDate?: dayjs.Dayjs
      reportHour?: dayjs.Dayjs
      includePdf?: boolean
    }) => {
      const reportDate = values.reportDate ?? dayjs()
      const reportHour = values.reportHour ?? dayjs()
      return api.post('/reports/send-email', {
        emails: values.emails,
        year: reportDate.year(),
        month: reportDate.month() + 1,
        day: reportDate.date(),
        hour: reportHour.hour(),
        periodType: values.periodType,
        sections: values.sections,
        includePdf: values.includePdf,
      }).then(r => r.data)
    },
    onSuccess: (res) => {
      Modal.success({ content: res.message ?? 'Báo cáo đã được gửi thành công!' })
      form.resetFields()
      onClose()
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      Modal.error({ content: err?.response?.data?.message ?? 'Gửi email thất bại. Vui lòng kiểm tra cấu hình SMTP.' })
    },
  })

  const scheduleMutation = useMutation({
    mutationFn: (values: {
      enabled?: boolean
      emails: string[]
      frequency: string
      sendTime?: dayjs.Dayjs
      dayOfMonth?: number
      month?: number
      sections: string[]
      includePdf?: boolean
    }) => api.post('/reports/email-schedule', {
      enabled: values.enabled,
      emails: values.emails,
      frequency: values.frequency,
      sendTime: (values.sendTime ?? dayjs().hour(8).minute(0)).format('HH:mm'),
      dayOfMonth: values.dayOfMonth,
      month: values.month,
      sections: values.sections,
      includePdf: values.includePdf,
    }).then(r => r.data),
    onSuccess: (res) => {
      Modal.success({ content: res.message ?? 'Đã lưu cấu hình gửi tự động' })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      Modal.error({ content: err?.response?.data?.message ?? 'Lưu cấu hình tự động thất bại.' })
    },
  })

  const renderPeriodPicker = () => {
    if (periodType === 'year') return <DatePicker picker="year" format="YYYY" style={{ width: '100%' }} />
    if (periodType === 'month') return <DatePicker picker="month" format="MM/YYYY" style={{ width: '100%' }} />
    return <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={<><MailOutlined style={{ marginRight: 8, color: '#1677ff' }} />Gửi báo cáo qua email</>}
      footer={null}
      width={720}
      destroyOnHidden
    >
      <Tabs
        items={[
          {
            key: 'send',
            label: 'Gửi ngay',
            children: (
              <Form
                form={form}
                layout="vertical"
                initialValues={{
                  emails: [],
                  sections: ['overview', 'customers', 'contracts', 'seo'],
                  periodType: 'year',
                  reportDate: dayjs().year(year),
                  reportHour: dayjs().minute(0),
                  includePdf: true,
                }}
                onFinish={values => mutation.mutate(values)}
              >
                <Alert
                  type="info"
                  showIcon
                  message="Có thể nhập nhiều email, phân tách bằng dấu phẩy, dấu chấm phẩy hoặc xuống dòng."
                  style={{ marginBottom: 16 }}
                />
                <Form.Item
                  label="Email nhận báo cáo"
                  name="emails"
                  rules={[{ required: true, message: 'Vui lòng nhập ít nhất 1 email' }]}
                >
                  <Select
                    mode="tags"
                    tokenSeparators={[',', ';', ' ', '\n']}
                    open={false}
                    placeholder="Nhập email rồi nhấn Enter hoặc dấu phẩy"
                    onChange={value => form.setFieldValue('emails', normalizeEmails(value))}
                    style={{ width: '100%' }}
                  />
                </Form.Item>

                <Row gutter={12}>
                  <Col span={8}>
                    <Form.Item label="Kỳ báo cáo" name="periodType">
                      <Select options={PERIOD_OPTIONS} />
                    </Form.Item>
                  </Col>
                  <Col span={periodType === 'hour' ? 8 : 16}>
                    <Form.Item label="Mốc thời gian" name="reportDate">
                      {renderPeriodPicker()}
                    </Form.Item>
                  </Col>
                  {periodType === 'hour' && (
                    <Col span={8}>
                      <Form.Item label="Giờ báo cáo" name="reportHour">
                        <TimePicker format="HH:mm" style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  )}
                </Row>

                <Form.Item label="Nội dung báo cáo" name="sections"
                  rules={[{ required: true, message: 'Chọn ít nhất 1 phần' }]}>
                  <Checkbox.Group options={SECTION_OPTIONS} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }} />
                </Form.Item>

                <Form.Item name="includePdf" valuePropName="checked">
                  <Checkbox>Đính kèm file PDF</Checkbox>
                </Form.Item>

                <Row justify="end" gutter={8}>
                  <Col><Button onClick={onClose}>Hủy</Button></Col>
                  <Col>
                    <Button type="primary" icon={<SendOutlined />} loading={mutation.isPending} onClick={() => form.submit()}>
                      Gửi báo cáo
                    </Button>
                  </Col>
                </Row>
              </Form>
            ),
          },
          {
            key: 'auto',
            label: 'Gửi tự động',
            children: (
              <Form
                form={scheduleForm}
                layout="vertical"
                initialValues={{
                  enabled: true,
                  emails: [],
                  frequency: 'monthly',
                  sendTime: dayjs().hour(8).minute(0),
                  dayOfMonth: 1,
                  month: 1,
                  sections: ['overview', 'customers', 'contracts', 'seo'],
                  includePdf: true,
                }}
                onFinish={values => scheduleMutation.mutate(values)}
              >
                <Form.Item name="enabled" valuePropName="checked" label="Trạng thái">
                  <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                </Form.Item>

                <Form.Item
                  label="Email đăng ký nhận tự động"
                  name="emails"
                  rules={[{ required: true, message: 'Vui lòng nhập ít nhất 1 email' }]}
                >
                  <Select
                    mode="tags"
                    tokenSeparators={[',', ';', ' ', '\n']}
                    open={false}
                    placeholder="Nhập email rồi nhấn Enter hoặc dấu phẩy"
                    onChange={value => scheduleForm.setFieldValue('emails', normalizeEmails(value))}
                    style={{ width: '100%' }}
                  />
                </Form.Item>

                <Row gutter={12}>
                  <Col span={8}>
                    <Form.Item label="Tần suất" name="frequency">
                      <Select options={FREQUENCY_OPTIONS} />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item label="Giờ gửi" name="sendTime">
                      <TimePicker format="HH:mm" style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  {frequency !== 'daily' && (
                    <Col span={8}>
                      <Form.Item label="Ngày gửi" name="dayOfMonth">
                        <InputNumber min={1} max={31} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  )}
                  {frequency === 'yearly' && (
                    <Col span={8}>
                      <Form.Item label="Tháng gửi" name="month">
                        <InputNumber min={1} max={12} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  )}
                </Row>

                <Form.Item label="Nội dung tự động" name="sections">
                  <Checkbox.Group options={SECTION_OPTIONS} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }} />
                </Form.Item>

                <Form.Item name="includePdf" valuePropName="checked">
                  <Checkbox>Gửi kèm file PDF</Checkbox>
                </Form.Item>

                <Alert type="warning" showIcon message="Cấu hình tự động đã được lưu để backend dùng cho tác vụ gửi định kỳ." style={{ marginBottom: 16 }} />

                <Row justify="end">
                  <Button type="primary" loading={scheduleMutation.isPending} onClick={() => scheduleForm.submit()}>
                    Lưu cấu hình
                  </Button>
                </Row>
              </Form>
            ),
          },
        ]}
      />
    </Modal>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ReportPage() {
  const { section = 'overview' } = useParams()
  const [year, setYear]           = useState(new Date().getFullYear())
  const [sendOpen, setSendOpen]   = useState(false)

  const headerActions = (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <Select value={year} options={YEAR_OPTIONS} onChange={setYear} style={{ width: 120 }} />
      <Button icon={<ReloadOutlined />} onClick={() => window.location.reload()} title="Làm mới dữ liệu" />
      <Button type="primary" icon={<MailOutlined />} onClick={() => setSendOpen(true)}>
        Gửi báo cáo
      </Button>
    </div>
  )

  const reportContent: Record<string, React.ReactNode> = {
    overview: <OverviewTab year={year} />,
    customers: <CustomersTab year={year} />,
    contracts: <ContractsTab year={year} />,
    seo: <SeoTab year={year} />,
    leads: <LeadTab />,
    history: <HistoryTab />,
  }

  return (
    <>
      <PageHeader
        title="Báo cáo & Thống kê"
        breadcrumbs={[{ title: 'Báo cáo' }]}
        actions={headerActions}
      />

      {reportContent[section] ?? reportContent.overview}

      <SendReportModal open={sendOpen} year={year} onClose={() => setSendOpen(false)} />
    </>
  )
}
