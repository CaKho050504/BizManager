import { useState } from 'react'
import {
  Card, Col, Row, Select, Statistic, Table, Tabs, Tag, Typography,
} from 'antd'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { useQuery } from '@tanstack/react-query'
import {
  TeamOutlined, FileTextOutlined, GlobalOutlined, TrophyOutlined,
  RiseOutlined, DollarOutlined,
} from '@ant-design/icons'
import PageHeader from '../../components/common/PageHeader'
import api from '../../lib/axios'

const { Text } = Typography

// ── Palette ───────────────────────────────────────────────────────────────────

const COLORS = ['#1677ff', '#52c41a', '#faad14', '#f5222d', '#722ed1', '#13c2c2', '#fa8c16', '#eb2f96']

const STATUS_COLOR: Record<string, string> = {
  Active: 'green', Potential: 'blue', Inactive: 'orange', Lost: 'red',
  Draft: 'default', Review: 'blue', Published: 'green', Archived: 'gray',
  Paused: 'orange', Archived2: 'gray',
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtVnd(v: number) {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)} tỷ`
  if (v >= 1_000_000)     return `${(v / 1_000_000).toFixed(0)} triệu`
  return v.toLocaleString('vi')
}

const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => {
  const y = new Date().getFullYear() - i
  return { value: y, label: `Năm ${y}` }
})

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ title, value, suffix, icon, color }: {
  title: string; value: string | number; suffix?: string
  icon: React.ReactNode; color: string
}) {
  return (
    <Card style={{ borderTop: `3px solid ${color}` }}>
      <Statistic
        title={title}
        value={value}
        suffix={suffix}
        prefix={<span style={{ color, marginRight: 4 }}>{icon}</span>}
        valueStyle={{ fontSize: 24, fontWeight: 700 }}
      />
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

// ── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ year }: { year: number }) {
  const { data } = useQuery({
    queryKey: ['report-overview', year],
    queryFn: () => api.get('/reports/overview', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
  })
  if (!data) return null

  return (
    <Row gutter={[16, 16]}>
      <Col span={6}><StatCard title="Tổng khách hàng" value={data.customers.total} icon={<TeamOutlined />} color="#1677ff" /></Col>
      <Col span={6}><StatCard title="Khách đang hoạt động" value={data.customers.active} icon={<TeamOutlined />} color="#52c41a" /></Col>
      <Col span={6}><StatCard title="Hợp đồng đang hiệu lực" value={data.contracts.active} icon={<FileTextOutlined />} color="#722ed1" /></Col>
      <Col span={6}><StatCard title="Giá trị HĐ đang hiệu lực" value={fmtVnd(data.contracts.totalValue)} icon={<DollarOutlined />} color="#fa8c16" /></Col>
      <Col span={6}><StatCard title={`KH mới năm ${year}`} value={data.customers.newThisYear} icon={<RiseOutlined />} color="#13c2c2" /></Col>
      <Col span={6}><StatCard title={`Doanh thu năm ${year}`} value={fmtVnd(data.contracts.yearValue)} icon={<DollarOutlined />} color="#f5222d" /></Col>
      <Col span={6}><StatCard title="Tổng từ khóa SEO" value={data.seo.totalKeywords} icon={<GlobalOutlined />} color="#1677ff" /></Col>
      <Col span={6}><StatCard title="Từ khóa Top 10" value={data.seo.top10Keywords} icon={<TrophyOutlined />} color="#faad14" /></Col>
    </Row>
  )
}

// ── Customers Tab ─────────────────────────────────────────────────────────────

function CustomersTab({ year }: { year: number }) {
  const { data } = useQuery({
    queryKey: ['report-customers', year],
    queryFn: () => api.get('/reports/customers', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
  })
  if (!data) return null

  return (
    <Row gutter={[16, 16]}>
      {/* Monthly new customers */}
      <SectionCard title={`Khách hàng mới theo tháng — ${year}`} span={24}>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data.monthlyNew} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="count" name="Khách mới" fill="#1677ff" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* By status (pie) */}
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

      {/* By source */}
      <SectionCard title="Theo nguồn" span={8}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.bySource} layout="vertical" margin={{ left: 20, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
            <YAxis type="category" dataKey="source" tick={{ fontSize: 11 }} width={80} />
            <Tooltip />
            <Bar dataKey="count" name="Số KH" fill="#13c2c2" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* By industry */}
      <SectionCard title="Theo ngành nghề" span={8}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.byIndustry} layout="vertical" margin={{ left: 20, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
            <YAxis type="category" dataKey="industry" tick={{ fontSize: 11 }} width={80} />
            <Tooltip />
            <Bar dataKey="count" name="Số KH" fill="#722ed1" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* Activity types */}
      <SectionCard title="Hoạt động theo loại" span={12}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.byActivity} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="type" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="count" name="Số lần" fill="#fa8c16" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* Status table */}
      <SectionCard title="Chi tiết theo trạng thái" span={12}>
        <Table
          size="small"
          rowKey="status"
          pagination={false}
          dataSource={data.byStatus}
          columns={[
            {
              title: 'Trạng thái', dataIndex: 'status',
              render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag>,
            },
            { title: 'Số lượng', dataIndex: 'count', align: 'right' as const },
            {
              title: 'Tỉ lệ', render: (_: unknown, row: { count: number }) => {
                const total = data.byStatus.reduce((s: number, x: { count: number }) => s + x.count, 0)
                return `${total > 0 ? ((row.count / total) * 100).toFixed(1) : 0}%`
              },
              align: 'right' as const,
            },
          ]}
        />
      </SectionCard>
    </Row>
  )
}

// ── Contracts Tab ─────────────────────────────────────────────────────────────

function ContractsTab({ year }: { year: number }) {
  const { data } = useQuery({
    queryKey: ['report-contracts', year],
    queryFn: () => api.get('/reports/contracts', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
  })
  if (!data) return null

  return (
    <Row gutter={[16, 16]}>
      {/* Monthly value */}
      <SectionCard title={`Giá trị hợp đồng theo tháng — ${year}`} span={24}>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data.monthly} margin={{ top: 4, right: 16, left: 40, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} tickFormatter={v => fmtVnd(v)} />
            <Tooltip formatter={(v: unknown) => fmtVnd(Number(v))} />
            <Legend />
            <Bar dataKey="value" name="Giá trị (VND)" fill="#1677ff" radius={[4, 4, 0, 0]} />
            <Bar dataKey="count" name="Số HĐ" fill="#52c41a" radius={[4, 4, 0, 0]} yAxisId="count" />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* By status */}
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

      {/* By type */}
      <SectionCard title="Theo loại hợp đồng" span={8}>
        <Table
          size="small" rowKey="type" pagination={false}
          dataSource={data.byType}
          columns={[
            { title: 'Loại HĐ', dataIndex: 'type' },
            { title: 'Số HĐ', dataIndex: 'count', align: 'right' as const },
            { title: 'Giá trị', dataIndex: 'value', align: 'right' as const, render: (v: number) => fmtVnd(v) },
          ]}
        />
      </SectionCard>

      {/* Status value table */}
      <SectionCard title="Giá trị theo trạng thái" span={8}>
        <Table
          size="small" rowKey="status" pagination={false}
          dataSource={data.byStatus}
          columns={[
            {
              title: 'Trạng thái', dataIndex: 'status',
              render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag>,
            },
            { title: 'Số HĐ', dataIndex: 'count', align: 'right' as const },
            { title: 'Giá trị', dataIndex: 'value', align: 'right' as const, render: (v: number) => fmtVnd(v) },
          ]}
        />
      </SectionCard>

      {/* Top customers */}
      <SectionCard title="Top khách hàng theo giá trị hợp đồng" span={24}>
        <Table
          size="small"
          rowKey="customerId"
          pagination={false}
          dataSource={data.topCustomers}
          columns={[
            { title: '#', render: (_: unknown, __: unknown, i: number) => i + 1, width: 40 },
            { title: 'Khách hàng', dataIndex: 'customerName' },
            { title: 'Số HĐ', dataIndex: 'contractCount', align: 'right' as const, width: 80 },
            {
              title: 'Tổng giá trị', dataIndex: 'totalValue', align: 'right' as const,
              render: (v: number) => <Text strong style={{ color: '#1677ff' }}>{fmtVnd(v)}</Text>,
            },
          ]}
        />
      </SectionCard>
    </Row>
  )
}

// ── SEO Tab ───────────────────────────────────────────────────────────────────

function SeoTab({ year }: { year: number }) {
  const { data } = useQuery({
    queryKey: ['report-seo', year],
    queryFn: () => api.get('/reports/seo', { params: { year } }).then(r => r.data),
    staleTime: 60_000,
  })
  if (!data) return null

  const tierColors = ['#faad14', '#52c41a', '#1677ff', '#722ed1', '#13c2c2', '#d9d9d9']

  return (
    <Row gutter={[16, 16]}>
      {/* Ranking trend */}
      <SectionCard title="Xu hướng thứ hạng từ khóa (12 tháng gần nhất)" span={16}>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data.rankingTrend} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="top3"  name="Top 3"  stroke="#faad14" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="top10" name="Top 10" stroke="#52c41a" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="top20" name="Top 20" stroke="#1677ff" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* Keyword tiers (pie) */}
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

      {/* Monthly articles */}
      <SectionCard title={`Bài viết mới theo tháng — ${year}`} span={16}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.monthlyArticles} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="month" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="total" name="Tổng bài" fill="#1677ff" radius={[4, 4, 0, 0]} />
            <Bar dataKey="ai"    name="Bài AI"   fill="#722ed1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>

      {/* Article by status */}
      <SectionCard title="Bài viết theo trạng thái" span={8}>
        <Table
          size="small" rowKey="status" pagination={false}
          dataSource={data.articleByStatus}
          columns={[
            {
              title: 'Trạng thái', dataIndex: 'status',
              render: (v: string) => <Tag color={STATUS_COLOR[v] ?? 'default'}>{v}</Tag>,
            },
            { title: 'Số bài', dataIndex: 'count', align: 'right' as const },
          ]}
        />
      </SectionCard>

      {/* Top keywords by volume */}
      <SectionCard title="Top 10 từ khóa theo Search Volume" span={24}>
        <Table
          size="small" rowKey="keyword" pagination={false}
          dataSource={data.topKeywords}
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
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ReportPage() {
  const [year, setYear] = useState(new Date().getFullYear())
  const [activeTab, setActiveTab] = useState('overview')

  const yearPicker = (
    <Select
      value={year}
      options={YEAR_OPTIONS}
      onChange={setYear}
      style={{ width: 120 }}
    />
  )

  return (
    <>
      <PageHeader
        title="Báo cáo & Thống kê"
        breadcrumbs={[{ title: 'Báo cáo' }]}
        actions={yearPicker}
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        style={{ marginBottom: 0 }}
        items={[
          { key: 'overview',   label: 'Tổng quan',  children: <OverviewTab  year={year} /> },
          { key: 'customers',  label: 'Khách hàng', children: <CustomersTab year={year} /> },
          { key: 'contracts',  label: 'Hợp đồng',   children: <ContractsTab year={year} /> },
          { key: 'seo',        label: 'SEO',         children: <SeoTab       year={year} /> },
        ]}
      />
    </>
  )
}
