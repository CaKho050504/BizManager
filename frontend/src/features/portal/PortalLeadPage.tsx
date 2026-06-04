import { useState } from 'react'
import {
  Alert, Button, Card, Col, Empty, Progress, Row,
  Skeleton, Space, Statistic, Table, Typography,
} from 'antd'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList,
} from 'recharts'
import {
  CalendarOutlined, EyeOutlined, FireOutlined,
  GlobalOutlined, ReloadOutlined, UserOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { DatePicker } from 'antd'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { RangePicker } = DatePicker
const { Text } = Typography
const COLORS = ['#0ea5e9','#10b981','#8b5cf6','#f97316','#ef4444']

interface DomainStat {
  domain: string
  projectName: string
  totalVisits: number
  uniqueIp: number
  lastVisit?: string
}

export default function PortalLeadPage() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(30, 'day'), dayjs(),
  ])

  const datePresets: { label: string; value: [Dayjs, Dayjs] }[] = [
    { label: 'Hôm nay',      value: [dayjs().startOf('day'), dayjs()] },
    { label: '7 ngày qua',   value: [dayjs().subtract(6, 'day').startOf('day'), dayjs()] },
    { label: '30 ngày qua',  value: [dayjs().subtract(29, 'day').startOf('day'), dayjs()] },
    { label: 'Tháng này',    value: [dayjs().startOf('month'), dayjs()] },
    { label: 'Tháng trước',  value: [dayjs().subtract(1,'month').startOf('month'), dayjs().subtract(1,'month').endOf('month')] },
  ]

  const params = {
    from: dateRange[0].startOf('day').toISOString(),
    to:   dateRange[1].endOf('day').toISOString(),
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['portal-lead', params],
    queryFn:  () => api.get('/portal/lead', { params }).then(r => r.data),
    staleTime: 60_000,
  })

  const domains: DomainStat[]                             = data?.domains ?? []
  const lineData: { date: string; count: number }[]       = data?.visitsByDay ?? []
  const topPages: { url: string; count: number }[]        = data?.topPages ?? []
  const totalVisits: number = data?.totalVisits ?? 0
  const uniqueIp: number    = data?.uniqueIp ?? 0

  const domainColumns = [
    { title: 'STT', width: 52, align: 'center' as const, render: (_: unknown, __: unknown, i: number) => i + 1 },
    {
      title: 'Website / Dự án',
      render: (_: unknown, r: DomainStat) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>{r.projectName}</Text>
          <div style={{ marginTop: 2 }}>
            <GlobalOutlined style={{ color: '#0ea5e9', fontSize: 11, marginRight: 4 }} />
            <a href={r.domain?.startsWith('http') ? r.domain : `https://${r.domain}`}
              target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#0ea5e9' }}>
              {r.domain?.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </a>
          </div>
        </div>
      ),
    },
    {
      title: 'Lượt truy cập', dataIndex: 'totalVisits', width: 130, align: 'right' as const,
      render: (v: number) => (
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: v > 0 ? '#0ea5e9' : '#d1d5db' }}>
            {v.toLocaleString('vi-VN')}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8' }}>lượt</div>
        </div>
      ),
    },
    {
      title: 'IP duy nhất', dataIndex: 'uniqueIp', width: 100, align: 'right' as const,
      render: (v: number) => (
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#8b5cf6' }}>{v.toLocaleString('vi-VN')}</div>
          <div style={{ fontSize: 10, color: '#94a3b8' }}>IP</div>
        </div>
      ),
    },
    {
      title: 'Truy cập cuối', dataIndex: 'lastVisit', width: 130,
      render: (v?: string) => v
        ? <div><div style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</div><div style={{ fontSize: 10, color: '#94a3b8' }}>{dayjs(v).format('HH:mm')}</div></div>
        : <Text type="secondary">Chưa có</Text>,
    },
  ]

  if (isError) return (
    <Alert type="error" showIcon
      message="Không thể tải dữ liệu traffic"
      description="Vui lòng thử lại sau."
      style={{ margin: '24px 0' }} />
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Thống kê Traffic"
        breadcrumbs={[{ title: 'Portal' }, { title: 'Traffic' }]}
        actions={
          <Space size={8}>
            <RangePicker
              value={dateRange}
              presets={datePresets}
              format="DD/MM/YYYY"
              onChange={val => { if (val?.[0] && val?.[1]) setDateRange([val[0], val[1]]) }}
            />
            <Button icon={<ReloadOutlined />} onClick={() => refetch()}>Làm mới</Button>
          </Space>
        }
      />

      {/* Stat Cards */}
      <Row gutter={[12, 12]}>
        {[
          { title: 'Tổng lượt truy cập', value: totalVisits, color: '#0ea5e9', icon: <EyeOutlined /> },
          { title: 'IP khách truy cập', value: uniqueIp, color: '#10b981', icon: <UserOutlined /> },
          { title: 'Số website', value: domains.length, color: '#8b5cf6', icon: <GlobalOutlined /> },
          {
            title: 'Kỳ báo cáo',
            value: `${dateRange[0].format('DD/MM')} – ${dateRange[1].format('DD/MM/YY')}`,
            color: '#f97316', icon: <CalendarOutlined />,
          },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Skeleton loading={isLoading} active paragraph={{ rows: 1 }}>
              <Card style={{ borderTop: `3px solid ${s.color}` }}>
                <Statistic
                  title={<span style={{ fontSize: 12, color: '#64748b' }}>{s.title}</span>}
                  value={s.value}
                  prefix={<span style={{ color: s.color, marginRight: 4 }}>{s.icon}</span>}
                  valueStyle={{ color: s.color, fontWeight: 800, fontSize: typeof s.value === 'string' ? 15 : 28 }}
                />
              </Card>
            </Skeleton>
          </Col>
        ))}
      </Row>

      {/* Charts */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={16}>
          <Card
            title={<Space><EyeOutlined style={{ color: '#0ea5e9' }} /><Text strong>Lượt truy cập theo ngày</Text></Space>}
            styles={{ body: { padding: '12px 16px' } }}
          >
            {isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : lineData.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có dữ liệu traffic trong kỳ này"
                style={{ padding: '32px 0' }} />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={lineData} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date"
                    tickFormatter={(v: string) => dayjs(v).isValid() ? dayjs(v).format('DD/MM') : v}
                    tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    formatter={(v: unknown) => [(v as number).toLocaleString('vi-VN') + ' lượt', 'Truy cập']}
                    labelFormatter={(l: any) => dayjs(String(l)).isValid() ? dayjs(String(l)).format('DD/MM/YYYY') : String(l)}
                  />
                  <Line type="monotone" dataKey="count"
                    stroke="#0ea5e9" strokeWidth={2} activeDot={{ r: 5 }} dot={{ r: 3, strokeWidth: 2 }}>
                    <LabelList dataKey="count" position="top" offset={10} style={{ fontSize: 10, fill: '#0ea5e9', fontWeight: 600 }} />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            title={<Space><FireOutlined style={{ color: '#f97316' }} /><Text strong>Trang được xem nhiều nhất</Text></Space>}
            styles={{ body: { padding: '12px 16px' } }}
            style={{ height: '100%' }}
          >
            {isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : topPages.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {topPages.slice(0, 7).map((p, i) => {
                  const max = topPages[0]?.count || 1
                  const pct = Math.round(p.count / max * 100)
                  const urlClean = p.url.replace(/^https?:\/\/[^/]+/, '').substring(0, 40) || '/'
                  return (
                    <div key={i}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <Text style={{ fontSize: 11 }} ellipsis={{ tooltip: p.url }}>{urlClean}</Text>
                        <Text strong style={{ fontSize: 11, color: COLORS[i % COLORS.length], flexShrink: 0, marginLeft: 8 }}>
                          {p.count.toLocaleString('vi-VN')}
                        </Text>
                      </div>
                      <Progress percent={pct} showInfo={false}
                        strokeColor={COLORS[i % COLORS.length]} size="small" />
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      {/* Domain table */}
      <Card
        title={<Space><GlobalOutlined style={{ color: '#0ea5e9' }} /><Text strong>Chi tiết theo Website</Text></Space>}
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="domain"
          columns={domainColumns}
          dataSource={domains}
          loading={isLoading}
          size="small"
          pagination={false}
          locale={{ emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <span>
                  Chưa có dữ liệu traffic.<br />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Liên hệ nhân viên để được hỗ trợ cài đặt theo dõi website.
                  </Text>
                </span>
              } />
          )}}
        />
      </Card>
    </div>
  )
}
