import { useState } from 'react'
import {
  Button, Card, Col, DatePicker, Descriptions, Drawer, Empty,
  Form, Input, Popconfirm, Row, Select, Space, Spin, Statistic,
  Table, Tag, Tooltip, Typography, message, Badge,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  CalendarOutlined, CheckCircleOutlined, DeleteOutlined, EditOutlined,
  EyeOutlined, GlobalOutlined, PauseCircleOutlined, PlayCircleOutlined,
  PlusOutlined, ProjectOutlined, SearchOutlined, StopOutlined,
  TeamOutlined, WarningOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { Text, Title } = Typography

// ── Types ─────────────────────────────────────────────────────────────────────

interface CustomerOption { id: number; name: string }

interface Project {
  id: number
  name: string
  customerId?: number
  customerName?: string
  domain?: string
  startDate?: string
  endDate?: string
  note?: string
  regDate?: string
  status: string
}

// ── Status config ─────────────────────────────────────────────────────────────

const STATUS: Record<string, { label: string; color: string; badge: 'success' | 'processing' | 'warning' | 'error' | 'default'; icon: React.ReactNode }> = {
  Planning:   { label: 'Lên kế hoạch',  color: 'default',  badge: 'default',    icon: <CalendarOutlined /> },
  InProgress: { label: 'Đang thực hiện', color: 'blue',     badge: 'processing', icon: <PlayCircleOutlined /> },
  OnHold:     { label: 'Tạm ngưng',     color: 'orange',   badge: 'warning',    icon: <PauseCircleOutlined /> },
  Completed:  { label: 'Hoàn thành',    color: 'green',    badge: 'success',    icon: <CheckCircleOutlined /> },
  Cancelled:  { label: 'Đã hủy',        color: 'red',      badge: 'error',      icon: <StopOutlined /> },
}

const STATUS_OPTIONS = Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))

function getS(status: string) {
  return STATUS[status] ?? STATUS.Planning
}

function fmtDate(v?: string | null) {
  if (!v) return null
  const d = dayjs(v)
  return d.isValid() ? d.format('DD/MM/YYYY') : null
}

function fixViet(s?: string | null) {
  if (!s) return ''
  try {
    const b = Uint8Array.from(s.split('').map(c => c.charCodeAt(0)))
    const d = new TextDecoder('utf-8').decode(b)
    return d.includes('�') ? s : d
  } catch { return s }
}

function daysLeft(v?: string | null) {
  if (!v) return null
  return dayjs(v).diff(dayjs(), 'day')
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ProjectListPage() {
  const queryClient = useQueryClient()
  const [form] = Form.useForm()

  const [search, setSearch]           = useState('')
  const [filterStatus, setFilterStatus] = useState<string | undefined>()
  const [filterCustomer, setFilterCustomer] = useState<number | undefined>()
  const [page, setPage]               = useState(1)
  const [pageSize, setPageSize]       = useState(20)
  const [modalOpen, setModalOpen]     = useState(false)
  const [editingId, setEditingId]     = useState<number | null>(null)
  const [drawer, setDrawer]           = useState<Project | null>(null)

  // ── Queries ───────────────────────────────────────────────────────────────

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => api.get('/customers', { params: { pageSize: 500 } })
      .then(r => (r.data.items ?? []) as CustomerOption[]),
  })

  const { data: projectData, isLoading } = useQuery({
    queryKey: ['projects', search, filterStatus, filterCustomer, page, pageSize],
    queryFn: () => api.get('/projects', {
      params: { search: search || undefined, status: filterStatus, customerId: filterCustomer, page, pageSize },
    }).then(r => r.data as { total: number; items: Project[] }),
  })

  const items = projectData?.items ?? []

  // ── Stats ─────────────────────────────────────────────────────────────────

  const stats = [
    { label: 'Tổng dự án',         value: projectData?.total ?? 0,                                              color: '#1677ff' },
    { label: 'Đang thực hiện',     value: items.filter(p => p.status === 'InProgress').length,                   color: '#0958d9' },
    { label: 'Hoàn thành',         value: items.filter(p => p.status === 'Completed').length,                    color: '#52c41a' },
    {
      label: 'Quá hạn',
      value: items.filter(p => {
        const d = daysLeft(p.endDate)
        return p.status !== 'Completed' && p.status !== 'Cancelled' && d !== null && d < 0
      }).length,
      color: '#ff4d4f',
    },
  ]

  // ── Mutations ─────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const payload = {
        ...values,
        startDate: values.startDate ? (values.startDate as dayjs.Dayjs).toISOString() : null,
        endDate:   values.endDate   ? (values.endDate   as dayjs.Dayjs).toISOString() : null,
      }
      return editingId ? api.put(`/projects/${editingId}`, payload) : api.post('/projects', payload)
    },
    onSuccess: () => {
      message.success(editingId ? 'Đã cập nhật dự án' : 'Tạo dự án thành công!')
      setModalOpen(false); form.resetFields(); setEditingId(null)
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Lưu dự án thất bại.'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/projects/${id}`),
    onSuccess: () => {
      message.success('Đã xóa dự án!')
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
    onError: () => message.error('Không thể xóa dự án này.'),
  })

  // ── Handlers ─────────────────────────────────────────────────────────────

  function openCreate() {
    setEditingId(null); form.resetFields()
    form.setFieldsValue({ status: 'Planning' })
    setModalOpen(true)
  }

  function openEdit(r: Project) {
    setEditingId(r.id)
    form.setFieldsValue({
      name:       r.name,
      customerId: r.customerId,
      domain:     r.domain,
      startDate:  r.startDate && dayjs(r.startDate).isValid() ? dayjs(r.startDate) : null,
      endDate:    r.endDate   && dayjs(r.endDate).isValid()   ? dayjs(r.endDate)   : null,
      status:     r.status,
      note:       r.note,
    })
    setModalOpen(true)
  }

  // ── Columns ───────────────────────────────────────────────────────────────

  const columns: ColumnsType<Project> = [
    {
      title: 'Dự án',
      render: (_, r) => (
        <div>
          <Button type="link" style={{ padding: 0, fontWeight: 600, height: 'auto', textAlign: 'left', color: '#1677ff' }}
            onClick={() => setDrawer(r)}>
            {fixViet(r.name)}
          </Button>
          {r.domain && (
            <div style={{ marginTop: 2 }}>
              <a href={r.domain.startsWith('http') ? r.domain : `https://${r.domain}`}
                target="_blank" rel="noreferrer"
                style={{ fontSize: 11, color: '#0ea5e9' }}
                onClick={e => e.stopPropagation()}>
                <GlobalOutlined style={{ marginRight: 3 }} />
                {r.domain.replace(/^https?:\/\//, '')}
              </a>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Khách hàng',
      width: 200,
      render: (_, r) => (
        <Space size={4}>
          <TeamOutlined style={{ color: '#8b5cf6', fontSize: 13 }} />
          <Text style={{ fontSize: 13 }}>{fixViet(r.customerName) || <Text type="secondary">—</Text>}</Text>
        </Space>
      ),
    },
    {
      title: 'Thời gian',
      width: 195,
      render: (_, r) => {
        const start = fmtDate(r.startDate)
        const end   = fmtDate(r.endDate)
        const days  = daysLeft(r.endDate)
        const late  = days !== null && days < 0 && r.status !== 'Completed' && r.status !== 'Cancelled'
        const soon  = days !== null && days >= 0 && days <= 7 && r.status === 'InProgress'
        return (
          <div>
            <div style={{ fontSize: 12, color: '#374151' }}>
              {start ?? '—'} → {end ?? '—'}
            </div>
            {late && <Tag color="red" icon={<WarningOutlined />} style={{ fontSize: 11, marginTop: 3 }}>Quá hạn {Math.abs(days!)} ngày</Tag>}
            {soon && <Tag color="orange" icon={<CalendarOutlined />} style={{ fontSize: 11, marginTop: 3 }}>Còn {days} ngày</Tag>}
          </div>
        )
      },
    },
    {
      title: 'Trạng thái',
      width: 155,
      render: (_, r) => {
        const s = getS(r.status)
        return (
          <Badge status={s.badge} text={
            <Tag icon={s.icon} color={s.color} style={{ margin: 0 }}>{s.label}</Tag>
          } />
        )
      },
    },
    {
      title: '',
      width: 100,
      align: 'right',
      render: (_, r) => (
        <Space size={2}>
          <Tooltip title="Xem chi tiết">
            <Button size="small" type="text" icon={<EyeOutlined />} style={{ color: '#0ea5e9' }}
              onClick={() => setDrawer(r)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button size="small" type="text" icon={<EditOutlined />} style={{ color: '#8b5cf6' }}
              onClick={() => openEdit(r)} />
          </Tooltip>
          <Popconfirm title="Xóa dự án này?" description="Thao tác không thể hoàn tác."
            okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteMutation.mutate(r.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quản lý Dự án"
        breadcrumbs={[{ title: 'Dự án & Hỗ trợ' }, { title: 'Dự án' }]}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Tạo dự án mới</Button>
        }
      />

      {/* Stats */}
      <Row gutter={[12, 12]}>
        {stats.map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Card size="small" bordered={false}
              style={{ borderRadius: 12, boxShadow: '0 1px 4px rgba(0,0,0,.06)', borderTop: `3px solid ${s.color}` }}>
              <Statistic title={<Text style={{ fontSize: 12, color: '#6b7280' }}>{s.label}</Text>}
                value={s.value} valueStyle={{ color: s.color, fontWeight: 800, fontSize: 28 }}
                prefix={<ProjectOutlined style={{ marginRight: 6, fontSize: 16 }} />} />
            </Card>
          </Col>
        ))}
      </Row>

      {/* Filter bar */}
      <Card size="small" styles={{ body: { padding: '10px 16px' } }}>
        <Space wrap>
          <Input prefix={<SearchOutlined style={{ color: '#d1d5db' }} />}
            placeholder="Tìm tên dự án, domain..."
            value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear style={{ width: 260 }} />
          <Select placeholder="Trạng thái" value={filterStatus} allowClear style={{ width: 180 }}
            options={STATUS_OPTIONS}
            onChange={v => { setFilterStatus(v); setPage(1) }} />
          <Select placeholder="Khách hàng" value={filterCustomer} allowClear showSearch
            optionFilterProp="label" style={{ width: 220 }}
            options={customers.map(c => ({ value: c.id, label: fixViet(c.name) }))}
            onChange={v => { setFilterCustomer(v); setPage(1) }} />
          {(search || filterStatus || filterCustomer) && (
            <Button onClick={() => { setSearch(''); setFilterStatus(undefined); setFilterCustomer(undefined); setPage(1) }}>
              Xóa bộ lọc
            </Button>
          )}
        </Space>
      </Card>

      {/* Table */}
      <Card styles={{ body: { padding: 0 } }}>
        {isLoading
          ? <div style={{ padding: 80, textAlign: 'center' }}><Spin size="large" /></div>
          : items.length === 0
            ? <Empty description="Không có dự án nào" image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ padding: '40px 0' }} />
            : <Table
                rowKey="id"
                columns={columns}
                dataSource={items}
                size="middle"
                scroll={{ x: 860 }}
                loading={deleteMutation.isPending}
                pagination={{
                  current: page, pageSize, total: projectData?.total ?? 0,
                  showSizeChanger: true, pageSizeOptions: ['10', '20', '50'],
                  onChange: (p, ps) => { setPage(p); setPageSize(ps) },
                  showTotal: t => `Tổng ${t} dự án`,
                }}
                onRow={r => ({ onClick: () => setDrawer(r), style: { cursor: 'pointer' } })}
              />
        }
      </Card>

      {/* ── Detail Drawer ─────────────────────────────────────────────────── */}
      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        width={480}
        title={
          <Space>
            <ProjectOutlined style={{ color: '#1677ff' }} />
            <Text strong style={{ fontSize: 15 }}>{fixViet(drawer?.name)}</Text>
          </Space>
        }
        extra={
          <Button icon={<EditOutlined />} type="primary" size="small"
            onClick={() => { if (drawer) { setDrawer(null); openEdit(drawer) } }}>
            Chỉnh sửa
          </Button>
        }
      >
        {drawer && (() => {
          const s = getS(drawer.status)
          const days = daysLeft(drawer.endDate)
          const isLate = days !== null && days < 0 && drawer.status !== 'Completed' && drawer.status !== 'Cancelled'
          const isSoon = days !== null && days >= 0 && days <= 7 && drawer.status === 'InProgress'

          const row = (label: string, content: React.ReactNode) => (
            <div style={{ display: 'flex', padding: '11px 0', borderBottom: '1px solid #f0f0f0' }}>
              <Text type="secondary" style={{ width: 130, flexShrink: 0, fontSize: 13 }}>{label}</Text>
              <div style={{ flex: 1, fontSize: 13 }}>{content}</div>
            </div>
          )

          return (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Status bar */}
              <div style={{ marginBottom: 20 }}>
                <Tag icon={s.icon} color={s.color} style={{ fontSize: 13, padding: '3px 10px' }}>
                  {s.label}
                </Tag>
                {isLate && <Tag color="error" icon={<WarningOutlined />}>Quá hạn {Math.abs(days!)} ngày</Tag>}
                {isSoon && <Tag color="warning" icon={<CalendarOutlined />}>Còn {days} ngày</Tag>}
              </div>

              {/* Info rows */}
              <div style={{ flex: 1 }}>
                {row('Tên dự án', <Text strong>{fixViet(drawer.name)}</Text>)}
                {row('Khách hàng',
                  drawer.customerName
                    ? <Space size={6}><TeamOutlined style={{ color: '#8b5cf6' }} /><Text strong>{fixViet(drawer.customerName)}</Text></Space>
                    : <Text type="secondary">—</Text>
                )}
                {row('Ngày bắt đầu',
                  fmtDate(drawer.startDate)
                    ? <Text><CalendarOutlined style={{ marginRight: 6, color: '#10b981' }} />{fmtDate(drawer.startDate)}</Text>
                    : <Text type="secondary">—</Text>
                )}
                {row('Ngày kết thúc',
                  <Space>
                    {fmtDate(drawer.endDate)
                      ? <Text style={{ color: isLate ? '#ef4444' : undefined }}>
                          <CalendarOutlined style={{ marginRight: 6, color: isLate ? '#ef4444' : '#f59e0b' }} />
                          {fmtDate(drawer.endDate)}
                        </Text>
                      : <Text type="secondary">—</Text>
                    }
                    {isLate && <Tag color="error" style={{ fontSize: 11 }}>Quá hạn</Tag>}
                  </Space>
                )}
                {drawer.domain && row('Domain',
                  <a href={drawer.domain.startsWith('http') ? drawer.domain : `https://${drawer.domain}`}
                    target="_blank" rel="noreferrer" style={{ color: '#1677ff' }}>
                    <GlobalOutlined style={{ marginRight: 5 }} />{drawer.domain}
                  </a>
                )}
                {row('Ngày tạo',
                  fmtDate(drawer.regDate)
                    ? <Text type="secondary">{fmtDate(drawer.regDate)}</Text>
                    : <Text type="secondary">—</Text>
                )}
                {row('Mã dự án', <Text type="secondary">#{drawer.id}</Text>)}
                {drawer.note && row('Ghi chú',
                  <div style={{ background: '#fafafa', borderRadius: 6, padding: '8px 10px', border: '1px solid #f0f0f0' }}>
                    <Text style={{ whiteSpace: 'pre-wrap', fontSize: 13, color: '#374151' }}>{drawer.note}</Text>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, paddingTop: 20, borderTop: '1px solid #f0f0f0', marginTop: 8 }}>
                <Button type="primary" icon={<EditOutlined />} style={{ flex: 1 }}
                  onClick={() => { setDrawer(null); openEdit(drawer) }}>
                  Chỉnh sửa dự án
                </Button>
                <Popconfirm title="Xóa dự án này?" okText="Xóa" okType="danger" cancelText="Hủy"
                  onConfirm={() => { deleteMutation.mutate(drawer.id); setDrawer(null) }}>
                  <Button danger icon={<DeleteOutlined />}>Xóa</Button>
                </Popconfirm>
              </div>
            </div>
          )
        })()}
      </Drawer>

      {/* ── Create / Edit Modal ───────────────────────────────────────────── */}
      <div style={{
        display: modalOpen ? 'flex' : 'none',
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.45)',
        alignItems: 'center', justifyContent: 'center',
      }}
        onClick={e => { if (e.target === e.currentTarget) { setModalOpen(false); setEditingId(null) } }}>
        <Card
          style={{ width: 620, maxHeight: '90vh', overflowY: 'auto', borderRadius: 12 }}
          styles={{ body: { padding: '20px 24px' } }}
          title={
            <Space>
              <ProjectOutlined style={{ color: '#1677ff' }} />
              <Title level={5} style={{ margin: 0 }}>{editingId ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}</Title>
            </Space>
          }
          extra={
            <Space>
              <Button onClick={() => { setModalOpen(false); setEditingId(null) }}>Hủy</Button>
              <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
                {editingId ? 'Lưu thay đổi' : 'Tạo dự án'}
              </Button>
            </Space>
          }
        >
          <Form form={form} layout="vertical" onFinish={v => saveMutation.mutate(v)}>
            <Form.Item label="Tên dự án" name="name" rules={[{ required: true, message: 'Nhập tên dự án' }]}>
              <Input placeholder="VD: Triển khai website thương mại..." size="large" />
            </Form.Item>

            <Row gutter={16}>
              <Col span={14}>
                <Form.Item label="Khách hàng" name="customerId" rules={[{ required: true, message: 'Chọn khách hàng' }]}>
                  <Select showSearch optionFilterProp="label" placeholder="Tìm và chọn khách hàng..."
                    options={customers.map(c => ({ value: c.id, label: fixViet(c.name) }))} />
                </Form.Item>
              </Col>
              <Col span={10}>
                <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                  <Select options={STATUS_OPTIONS.map(s => ({
                    value: s.value,
                    label: <Space size={4}>{getS(s.value).icon} {s.label}</Space>,
                  }))} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label="Ngày bắt đầu" name="startDate">
                  <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Chọn ngày" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="Ngày kết thúc" name="endDate">
                  <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Chọn ngày" />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item label="Domain website" name="domain"
              rules={[{ pattern: /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/.*)?$/i, message: 'Domain không hợp lệ' }]}>
              <Input prefix={<GlobalOutlined style={{ color: '#d1d5db' }} />}
                placeholder="mangxuyenviet.vn hoặc https://..." allowClear />
            </Form.Item>

            <Form.Item label="Ghi chú" name="note" style={{ marginBottom: 0 }}>
              <Input.TextArea rows={3} placeholder="Mô tả nội dung, mục tiêu dự án..." />
            </Form.Item>
          </Form>
        </Card>
      </div>
    </div>
  )
}
