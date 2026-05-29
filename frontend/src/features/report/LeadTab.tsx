// ── Báo cáo Lead: Khách hàng → Dự án (Domain) → TLog_Web ─────────────────────

import { useState } from 'react'
import {
  Alert, Button, Card, Col, Empty, Input, Progress, Row,
  Select, Skeleton, Space, Statistic, Table, Tag, Typography,
} from 'antd'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from 'recharts'
import {
  DownloadOutlined, FireOutlined, GlobalOutlined,
  ProjectOutlined, ReloadOutlined, RiseOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { DatePicker } from 'antd'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import api from '../../lib/axios'

const { RangePicker } = DatePicker
const { Text } = Typography

const COLORS = ['#0ea5e9','#10b981','#8b5cf6','#f97316','#ef4444','#06b6d4']

interface LeadItem {
  projectId: number
  projectName: string
  domain: string
  projectStatus: number
  customerId: number
  customerName: string
  customerCode: string
  phone: string
  email: string
  customerStatus: number
  totalVisits: number
  uniqueIp: number
  lastVisit?: string
}

const CUST_STATUS: Record<number, { label: string; color: string }> = {
  0: { label: 'Tiềm năng', color: 'blue' },
  1: { label: 'Đang HT',   color: 'green' },
  2: { label: 'Tạm ngưng', color: 'orange' },
  3: { label: 'Đã hủy',    color: 'red' },
}

export default function LeadTab() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(30, 'day'), dayjs(),
  ])
  const [search, setSearch]           = useState('')
  const [filterDomain, setFilterDomain] = useState('')
  const [filterStatus, setFilterStatus] = useState<number | undefined>()
  const [page, setPage]               = useState(1)
  const [pageSize, setPageSize]       = useState(20)
  const [exporting, setExporting]     = useState(false)
  const [expandedRow, setExpandedRow] = useState<number | null>(null)

  const params = {
    from:   dateRange[0].startOf('day').toISOString(),
    to:     dateRange[1].endOf('day').toISOString(),
    search:       search       || undefined,
    domain:       filterDomain || undefined,
    page,
    pageSize,
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['report-leads', params],
    queryFn:  () => api.get('/reports/leads', { params }).then(r => r.data),
    staleTime: 30_000,
  })

  const datePresets: { label: string; value: [Dayjs, Dayjs] }[] = [
    { label: 'Hôm nay',      value: [dayjs().startOf('day'), dayjs()] },
    { label: '7 ngày qua',   value: [dayjs().subtract(6, 'day').startOf('day'), dayjs()] },
    { label: '30 ngày qua',  value: [dayjs().subtract(29, 'day').startOf('day'), dayjs()] },
    { label: 'Tháng này',    value: [dayjs().startOf('month'), dayjs()] },
    { label: 'Tháng trước',  value: [dayjs().subtract(1,'month').startOf('month'), dayjs().subtract(1,'month').endOf('month')] },
    { label: 'Quý này',      value: [dayjs().startOf('month').subtract(2, 'month'), dayjs()] },
  ]

  async function exportCsv() {
    setExporting(true)
    try {
      const res    = await api.get('/reports/leads', { params: { ...params, page: 1, pageSize: 5000 } })
      const items: LeadItem[] = res.data.items ?? []
      const headers = ['STT','Mã KH','Tên khách hàng','SĐT','Email','Tên dự án','Domain','Trạng thái KH','Lượt truy cập','IP duy nhất','Lần truy cập cuối']
      const rows = items.map((r, i) => [
        i + 1, r.customerCode, r.customerName, r.phone, r.email,
        r.projectName, r.domain,
        CUST_STATUS[r.customerStatus]?.label ?? r.customerStatus,
        r.totalVisits, r.uniqueIp,
        r.lastVisit ? dayjs(r.lastVisit).format('DD/MM/YYYY HH:mm') : '',
      ])
      const csv  = [headers, ...rows].map(r => r.map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',')).join('\n')
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url; a.download = `lead_traffic_${dayjs().format('YYYYMMDD_HHmm')}.csv`
      a.click(); URL.revokeObjectURL(url)
    } finally { setExporting(false) }
  }

  const allItems: LeadItem[]   = data?.items ?? []
  const items = filterStatus !== undefined
    ? allItems.filter(r => r.customerStatus === filterStatus)
    : allItems

  const lineData: { date: string; count: number }[]      = data?.visitsByDay ?? []
  const topDomains: { domain: string; count: number }[]  = data?.topDomains ?? []
  const totalVisits: number  = data?.totalVisits ?? 0
  const totalProjects: number = data?.total ?? 0

  const columns = [
    {
      title: 'STT', width: 52, align: 'center' as const,
      render: (_: unknown, __: unknown, i: number) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Khách hàng',
      render: (_: unknown, r: LeadItem) => (
        <div>
          <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{r.customerName}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            {r.customerCode && <span style={{ marginRight: 8 }}>#{r.customerCode}</span>}
            {r.phone && <span>{r.phone}</span>}
          </div>
          {r.email && <div style={{ fontSize: 11, color: '#94a3b8' }}>{r.email}</div>}
        </div>
      ),
    },
    {
      title: 'Dự án & Domain',
      render: (_: unknown, r: LeadItem) => (
        <div>
          <div style={{ fontWeight: 500, fontSize: 13, color: '#1e293b' }}>{r.projectName}</div>
          {r.domain ? (
            <div style={{ marginTop: 3 }}>
              <GlobalOutlined style={{ color: '#0ea5e9', fontSize: 11, marginRight: 4 }} />
              <a href={r.domain.startsWith('http') ? r.domain : `https://${r.domain}`}
                target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#0ea5e9' }}>
                {r.domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}
              </a>
            </div>
          ) : (
            <div style={{ fontSize: 11, color: '#ef4444', marginTop: 2 }}>⚠ Chưa có domain</div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'customerStatus', width: 110,
      render: (v: number) => {
        const s = CUST_STATUS[v] ?? { label: String(v), color: 'default' }
        return <Tag color={s.color} style={{ borderRadius: 4 }}>{s.label}</Tag>
      },
    },
    {
      title: 'Lượt truy cập', dataIndex: 'totalVisits', width: 130, align: 'right' as const,
      sorter: (a: LeadItem, b: LeadItem) => a.totalVisits - b.totalVisits,
      defaultSortOrder: 'descend' as const,
      render: (v: number) => (
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: v > 0 ? '#0ea5e9' : '#d1d5db', lineHeight: 1 }}>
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
          <div style={{ fontSize: 16, fontWeight: 600, color: '#8b5cf6', lineHeight: 1 }}>
            {v.toLocaleString('vi-VN')}
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8' }}>IP</div>
        </div>
      ),
    },
    {
      title: 'Truy cập cuối', dataIndex: 'lastVisit', width: 130,
      render: (v?: string) => v
        ? <div>
            <div style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>{dayjs(v).format('HH:mm')}</div>
          </div>
        : <Text type="secondary" style={{ fontSize: 12 }}>Chưa có</Text>,
    },
  ]

  if (isError) return (
    <Alert type="error" showIcon
      message="Không thể tải dữ liệu báo cáo Lead"
      description="Vui lòng kiểm tra kết nối backend và thử lại."
      style={{ margin: '24px 0' }} />
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Bộ lọc ─────────────────────────────────────────────────── */}
      <Card styles={{ body: { padding: '12px 16px' } }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
          <Space wrap size={8}>
            <RangePicker
              value={dateRange}
              presets={datePresets}
              format="DD/MM/YYYY"
              onChange={val => { if (val?.[0] && val?.[1]) { setDateRange([val[0], val[1]]); setPage(1) } }}
              style={{ width: 260 }}
            />
            <Input.Search
              placeholder="Tìm khách hàng, dự án, domain..."
              allowClear value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}
              style={{ width: 240 }}
            />
            <Input
              prefix={<GlobalOutlined style={{ color: '#bfbfbf' }} />}
              placeholder="Lọc domain..."
              allowClear value={filterDomain}
              onChange={e => { setFilterDomain(e.target.value); setPage(1) }}
              style={{ width: 170 }}
            />
            <Select
              allowClear placeholder="Trạng thái KH"
              value={filterStatus}
              onChange={v => setFilterStatus(v)}
              style={{ width: 140 }}
              options={Object.entries(CUST_STATUS).map(([k, v]) => ({ value: Number(k), label: v.label }))}
            />
          </Space>
          <Space size={8}>
            <Button icon={<ReloadOutlined />} onClick={() => refetch()}>Làm mới</Button>
            <Button icon={<DownloadOutlined />} loading={exporting} onClick={exportCsv}>
              Xuất CSV
            </Button>
          </Space>
        </div>
      </Card>

      {/* ── Stat Cards ─────────────────────────────────────────────── */}
      <Row gutter={[12, 12]}>
        {[
          {
            title: 'Tổng dự án có domain',
            value: totalProjects,
            color: '#0ea5e9',
            icon: <ProjectOutlined />,
          },
          {
            title: 'Tổng lượt truy cập',
            value: totalVisits,
            color: '#10b981',
            icon: <RiseOutlined />,
          },
          {
            title: 'Dự án có traffic',
            value: allItems.filter(r => r.totalVisits > 0).length,
            color: '#8b5cf6',
            icon: <FireOutlined />,
            suffix: <span style={{ fontSize: 14, color: '#94a3b8' }}>/ {totalProjects}</span>,
          },
          {
            title: 'Domain dẫn đầu',
            value: topDomains[0]?.domain?.replace(/^https?:\/\//,'').replace(/\/$/,'') ?? '—',
            color: '#f97316',
            icon: <GlobalOutlined />,
            extra: topDomains[0] && (
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                {topDomains[0].count.toLocaleString('vi-VN')} lượt
              </div>
            ),
          },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Skeleton loading={isLoading} active paragraph={{ rows: 1 }}>
              <Card style={{ borderTop: `3px solid ${s.color}`, borderRadius: 8 }}>
                <Statistic
                  title={<span style={{ fontSize: 12, color: '#64748b' }}>{s.title}</span>}
                  value={s.value}
                  suffix={s.suffix}
                  prefix={<span style={{ color: s.color, marginRight: 4 }}>{s.icon}</span>}
                  valueStyle={{
                    color: s.color, fontWeight: 800,
                    fontSize: typeof s.value === 'string' ? 15 : 28,
                  }}
                />
                {s.extra}
              </Card>
            </Skeleton>
          </Col>
        ))}
      </Row>

      {/* ── Biểu đồ ────────────────────────────────────────────────── */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={16}>
          <Card
            title={
              <Space>
                <RiseOutlined style={{ color: '#0ea5e9' }} />
                <Text strong>Lượt truy cập theo ngày</Text>
              </Space>
            }
            styles={{ body: { padding: '12px 16px' } }}
          >
            {isLoading ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : lineData.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <span>
                    Chưa có dữ liệu traffic trong kỳ này.<br />
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Kiểm tra bảng TLog_Web hoặc mở rộng khoảng thời gian.
                    </Text>
                  </span>
                }
                style={{ padding: '32px 0' }}
              />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={lineData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="leadAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#0ea5e9" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}   />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0' }}
                    formatter={(v: unknown) => [(v as number).toLocaleString('vi-VN') + ' lượt', 'Truy cập']}
                  />
                  <Area type="monotone" dataKey="count"
                    stroke="#0ea5e9" fill="url(#leadAreaGrad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card
            title={
              <Space>
                <FireOutlined style={{ color: '#f97316' }} />
                <Text strong>Top 5 Domain nhiều nhất</Text>
              </Space>
            }
            styles={{ body: { padding: '16px' } }}
            style={{ height: '100%' }}
          >
            {isLoading ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : topDomains.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có dữ liệu" style={{ padding: '24px 0' }} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {topDomains.map((d, i) => {
                  const max        = topDomains[0]?.count || 1
                  const pct        = Math.round(d.count / max * 100)
                  const clean      = d.domain?.replace(/^https?:\/\//,'').replace(/\/$/,'') ?? ''
                  return (
                    <div key={i}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span style={{
                            width: 22, height: 22, borderRadius: '50%', fontSize: 11, fontWeight: 700,
                            background: COLORS[i % COLORS.length], color: '#fff', flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}>{i + 1}</span>
                          <Text style={{ fontSize: 12 }} ellipsis={{ tooltip: clean }}>{clean}</Text>
                        </div>
                        <Text strong style={{ fontSize: 12, color: COLORS[i % COLORS.length], flexShrink: 0 }}>
                          {d.count.toLocaleString('vi-VN')}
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

      {/* ── Bảng chi tiết ──────────────────────────────────────────── */}
      <Card
        title={
          <Space>
            <Text strong>Chi tiết Traffic theo Khách hàng / Dự án / Domain</Text>
            <Tag color="blue">{totalProjects} dự án</Tag>
            <Tag color={totalVisits > 0 ? 'green' : 'default'}>
              {totalVisits.toLocaleString('vi-VN')} lượt
            </Tag>
          </Space>
        }
        extra={
          <Text type="secondary" style={{ fontSize: 11 }}>
            TCustomer → TProject (Domain) → TLog_Web
          </Text>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="projectId"
          columns={columns}
          dataSource={items}
          loading={isLoading}
          scroll={{ x: 900 }}
          size="small"
          rowClassName={(r: LeadItem) => r.totalVisits === 0 ? '' : ''}
          expandable={{
            expandedRowKeys: expandedRow ? [expandedRow] : [],
            onExpand: (expanded, record: LeadItem) =>
              setExpandedRow(expanded ? record.projectId : null),
            expandedRowRender: (r: LeadItem) => (
              <div style={{ padding: '10px 16px', background: '#f8fafc', borderRadius: 6 }}>
                <Row gutter={[24, 8]}>
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 11 }}>Domain đầy đủ</Text>
                    <div style={{ fontWeight: 500, marginTop: 2 }}>
                      <a href={r.domain?.startsWith('http') ? r.domain : `https://${r.domain}`}
                        target="_blank" rel="noreferrer" style={{ color: '#0ea5e9' }}>
                        {r.domain || '—'}
                      </a>
                    </div>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 11 }}>Tổng lượt / IP duy nhất</Text>
                    <div style={{ fontWeight: 600, marginTop: 2, color: '#0ea5e9' }}>
                      {r.totalVisits.toLocaleString('vi-VN')} lượt &nbsp;/&nbsp; {r.uniqueIp.toLocaleString('vi-VN')} IP
                    </div>
                  </Col>
                  <Col xs={24} sm={8}>
                    <Text type="secondary" style={{ fontSize: 11 }}>Lần truy cập gần nhất</Text>
                    <div style={{ fontWeight: 500, marginTop: 2 }}>
                      {r.lastVisit
                        ? dayjs(r.lastVisit).format('DD/MM/YYYY HH:mm:ss')
                        : 'Chưa có dữ liệu traffic'}
                    </div>
                  </Col>
                </Row>
              </div>
            ),
          }}
          pagination={{
            current: page, pageSize, total: totalProjects,
            showSizeChanger: true,
            pageSizeOptions: ['10','20','50','100'],
            showTotal: t => `${t} dự án`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps) },
          }}
        />
      </Card>
    </div>
  )
}
