import { useState } from 'react'
import {
  Table, Button, Input, Space, Tag, Card, Col, Row, Modal, Form,
  Select, DatePicker, Progress, Tooltip, message, Popconfirm,
  Statistic, Typography, Grid, Slider, Divider, Badge, Spin, Empty,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  ProjectOutlined, CheckCircleOutlined, SyncOutlined, PlayCircleOutlined,
  CalendarOutlined, UserOutlined, EyeOutlined, WarningOutlined,
  FileTextOutlined, ClockCircleOutlined, PauseCircleOutlined, GlobalOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

import dayjs from 'dayjs'

const { Text } = Typography
const { useBreakpoint } = Grid

// ── Types ─────────────────────────────────────────────────────────────────────

interface CustomerOption { id: number; name: string; code: string }
interface ContractOption { id: number; code: string; name?: string; customerId: number; totalValue?: number }

interface Project {
  id: number
  name: string
  description?: string
  customerId: number
  customerName: string
  contractId?: number
  contractCode?: string
  domain?: string
  startDate: string
  endDate: string
  progress: number
  status: string | number
  createdAt?: string
}

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_DEFS = [
  { value: 'Planning',   numValue: 1, label: 'Lên kế hoạch',     color: 'default', bg: '#f5f5f5', icon: <CalendarOutlined /> },
  { value: 'InProgress', numValue: 2, label: 'Đang thực hiện',    color: 'blue',    bg: '#e6f4ff', icon: <PlayCircleOutlined /> },
  { value: 'Suspended',  numValue: 3, label: 'Tạm ngưng',         color: 'orange',  bg: '#fff7e6', icon: <PauseCircleOutlined /> },
  { value: 'Completed',  numValue: 4, label: 'Hoàn thành',        color: 'green',   bg: '#f6ffed', icon: <CheckCircleOutlined /> },
]

function getDef(status: string | number) {
  if (typeof status === 'number') {
    return STATUS_DEFS.find(s => s.numValue === status) ?? STATUS_DEFS[0]
  }
  return STATUS_DEFS.find(s => s.value === status) ?? STATUS_DEFS[0]
}

function getStatusStr(status: string | number): string {
  if (typeof status === 'string') return status
  return STATUS_DEFS.find(s => s.numValue === status)?.value ?? 'Planning'
}

function daysUntil(date: string) {
  return dayjs(date).diff(dayjs(), 'day')
}

function progressColor(pct: number) {
  if (pct >= 80) return '#52c41a'
  if (pct >= 50) return '#1677ff'
  if (pct >= 30) return '#fa8c16'
  return '#ff4d4f'
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ProjectListPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [form] = Form.useForm()
  const screens = useBreakpoint()
  const isMobile = !screens.md

  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState<string | undefined>()
  const [customerFilter, setCustomerFilter] = useState<string | undefined>()
  const [page, setPage]                   = useState(1)
  const [pageSize, setPageSize]           = useState(20)
  const [upsertOpen, setUpsertOpen]       = useState(false)
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null)
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)
  const [formProgress, setFormProgress]   = useState(0)

  // ── Queries ───────────────────────────────────────────────────────────────

  const { data: customers } = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => api.get('/customers', { params: { pageSize: 300 } })
      .then(r => r.data.items as CustomerOption[]),
  })

  const { data: contracts } = useQuery({
    queryKey: ['contracts-options'],
    queryFn: () => api.get('/contracts', { params: { pageSize: 300 } })
      .then(r => r.data.items as ContractOption[]),
  })

  const { data: projectData, isLoading } = useQuery({
    queryKey: ['projects', search, statusFilter, customerFilter, page, pageSize],
    queryFn: () => api.get('/projects', {
      params: {
        search:     search || undefined,
        status:     statusFilter || undefined,
        customerId: customerFilter || undefined,
        page,
        pageSize,
      },
    }).then(r => r.data as { total: number; items: Project[] }),
  })

  // ── Mutations ─────────────────────────────────────────────────────────────

  const upsertMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      selectedProjectId
        ? api.put(`/projects/${selectedProjectId}`, values)
        : api.post('/projects', values),
    onSuccess: () => {
      message.success(selectedProjectId ? 'Cập nhật dự án thành công!' : 'Tạo dự án mới thành công!')
      setUpsertOpen(false); form.resetFields(); setSelectedProjectId(null)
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

  // ── Helpers ───────────────────────────────────────────────────────────────

  function openCreate() {
    setSelectedProjectId(null); setSelectedCustomerId(null); setFormProgress(0)
    form.resetFields(); form.setFieldsValue({ status: 'Planning', progress: 0 })
    setUpsertOpen(true)
  }

  function openEdit(record: Project) {
    setSelectedProjectId(record.id)
    setSelectedCustomerId(record.customerId)
    setFormProgress(record.progress)
    form.setFieldsValue({
      ...record,
      startDate: dayjs(record.startDate),
      endDate:   dayjs(record.endDate),
    })
    setUpsertOpen(true)
  }

  const filteredContracts = contracts?.filter(c => c.customerId === selectedCustomerId) ?? []

  // ── Stats ─────────────────────────────────────────────────────────────────

  const items = projectData?.items ?? []
  const stats = {
    total:       projectData?.total ?? 0,
    inProgress:  items.filter(p => getStatusStr(p.status) === 'InProgress').length,
    completed:   items.filter(p => getStatusStr(p.status) === 'Completed').length,
    overdue:     items.filter(p => getStatusStr(p.status) !== 'Completed' && getStatusStr(p.status) !== 'Suspended' && daysUntil(p.endDate) < 0).length,
  }

  // ── Table Columns ─────────────────────────────────────────────────────────

  const columns: ColumnsType<Project> = [
    {
      title: 'Dự án',
      render: (_, r) => (
        <div>
          <Button type="link" style={{ padding: 0, fontWeight: 700, fontSize: 14, height: 'auto' }}
            onClick={() => navigate(`/admin/projects/${r.id}`)}>
            {r.name}
          </Button>
          {r.description && (
            <div style={{ fontSize: 11.5, color: '#8c8c8c', marginTop: 2, maxWidth: 280 }}
              className="ellipsis-2">{r.description}</div>
          )}
          {r.contractCode && (
            <Tag icon={<FileTextOutlined />} color="geekblue" style={{ fontSize: 11, marginTop: 4 }}>
              {r.contractCode}
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Khách hàng',
      dataIndex: 'customerName',
      width: 180,
      render: (v: string, r: Project) => (
        <div>
          <Space size={4}>
            <UserOutlined style={{ color: '#1677ff' }} />
            <Text strong style={{ fontSize: 13 }}>{v}</Text>
          </Space>
          {r.domain && (
            <div style={{ fontSize: 11, color: '#0ea5e9', marginTop: 2 }}>
              <GlobalOutlined style={{ marginRight: 3 }} />
              <a href={r.domain.startsWith('http') ? r.domain : `https://${r.domain}`}
                target="_blank" rel="noreferrer" style={{ color: '#0ea5e9' }}>
                {r.domain.replace(/^https?:\/\//, '')}
              </a>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Thời gian',
      width: 200,
      render: (_, r) => {
        const days = daysUntil(r.endDate)
        const isLate = days < 0 && getStatusStr(r.status) !== 'Completed'
        const isSoon = days >= 0 && days <= 7 && getStatusStr(r.status) === 'InProgress'
        return (
          <div>
            <div style={{ fontSize: 12 }}>
              {dayjs(r.startDate).format('DD/MM/YYYY')} → {dayjs(r.endDate).format('DD/MM/YYYY')}
            </div>
            {isLate && (
              <Tag color="red" icon={<WarningOutlined />} style={{ fontSize: 11, marginTop: 3 }}>
                Quá hạn {Math.abs(days)} ngày
              </Tag>
            )}
            {isSoon && (
              <Tag color="orange" icon={<ClockCircleOutlined />} style={{ fontSize: 11, marginTop: 3 }}>
                Còn {days} ngày
              </Tag>
            )}
          </div>
        )
      },
    },
    {
      title: 'Tiến độ',
      dataIndex: 'progress',
      width: 160,
      render: (v: number) => (
        <div>
          <Progress
            percent={v}
            size="small"
            status={v === 100 ? 'success' : 'active'}
            strokeColor={progressColor(v)}
          />
          <Text style={{ fontSize: 11, color: '#8c8c8c' }}>{v}% hoàn thành</Text>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 150,
      render: (v: string) => {
        const def = getDef(v)
        return <Tag icon={def.icon} color={def.color}>{def.label}</Tag>
      },
    },
    {
      title: '',
      width: 120,
      align: 'right',
      render: (_, r) => (
        <Space size={4}>
          <Tooltip title="Bảng Kanban">
            <Button size="small" type="text" icon={<EyeOutlined />}
              onClick={() => navigate(`/admin/projects/${r.id}`)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(r)} />
          </Tooltip>
          <Popconfirm
            title="Xóa dự án này?"
            description="Tất cả task thuộc dự án cũng bị xóa và không thể khôi phục."
            okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteMutation.mutate(r.id)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Mobile Card ───────────────────────────────────────────────────────────

  function renderMobileCard(r: Project) {
    const def = getDef(r.status)
    const days = daysUntil(r.endDate)
    const isLate = days < 0 && getStatusStr(r.status) !== 'Completed'
    return (
      <Card key={r.id} size="small" style={{ marginBottom: 10 }}
        styles={{ body: { padding: '12px 14px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <Button type="link" style={{ padding: 0, fontWeight: 700, fontSize: 14, height: 'auto', textAlign: 'left', flex: 1 }}
            onClick={() => navigate(`/admin/projects/${r.id}`)}>
            {r.name}
          </Button>
          <Tag icon={def.icon} color={def.color}>{def.label}</Tag>
        </div>
        <div style={{ fontSize: 12, color: '#595959', marginBottom: 8 }}>
          <UserOutlined style={{ marginRight: 4 }} /><Text strong>{r.customerName}</Text>
          {r.contractCode && <Tag icon={<FileTextOutlined />} color="geekblue" style={{ marginLeft: 8, fontSize: 11 }}>{r.contractCode}</Tag>}
        </div>
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#8c8c8c', marginBottom: 4 }}>
            <span>{dayjs(r.startDate).format('DD/MM/YY')} → {dayjs(r.endDate).format('DD/MM/YY')}</span>
            {isLate && <Tag color="red" style={{ fontSize: 10 }}>Quá hạn {Math.abs(days)}N</Tag>}
          </div>
          <Progress percent={r.progress} size="small" strokeColor={progressColor(r.progress)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button size="small" icon={<EyeOutlined />} onClick={() => navigate(`/admin/projects/${r.id}`)}>Kanban</Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Sửa</Button>
          <Popconfirm title="Xóa dự án?" okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteMutation.mutate(r.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </div>
      </Card>
    )
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quản lý Dự án"
        breadcrumbs={[{ title: 'Dự án & Hỗ trợ' }, { title: 'Dự án' }]}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Tạo dự án mới
          </Button>
        }
      />

      {/* Stats Cards */}
      <Row gutter={[12, 12]}>
        {[
          { title: 'Tổng dự án',         value: stats.total,      color: '#1677ff', icon: <ProjectOutlined /> },
          { title: 'Đang thực hiện',     value: stats.inProgress, color: '#0958d9', icon: <SyncOutlined spin={stats.inProgress > 0} /> },
          { title: 'Hoàn thành',         value: stats.completed,  color: '#52c41a', icon: <CheckCircleOutlined /> },
          { title: 'Quá hạn cần xử lý', value: stats.overdue,   color: stats.overdue > 0 ? '#ff4d4f' : '#8c8c8c', icon: <WarningOutlined /> },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Card size="small">
              <Statistic
                title={s.title}
                value={s.value}
                prefix={<span style={{ color: s.color }}>{s.icon}</span>}
                valueStyle={{ color: s.color, fontWeight: 700 }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      {/* Filters */}
      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap>
          <Input
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            placeholder="Tìm tên dự án, khách hàng..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear style={{ width: 260 }}
          />
          <Select
            placeholder="Trạng thái"
            value={statusFilter}
            onChange={v => { setStatusFilter(v); setPage(1) }}
            allowClear style={{ width: 170 }}
            options={STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))}
          />
          <Select
            placeholder="Khách hàng"
            value={customerFilter}
            onChange={v => { setCustomerFilter(v); setPage(1) }}
            allowClear showSearch optionFilterProp="label"
            style={{ width: 220 }}
            options={customers?.map(c => ({ value: c.id, label: c.name }))}
          />
        </Space>
      </Card>

      {/* Data List */}
      <Card styles={{ body: { padding: isMobile ? 12 : 0 } }}>
        {isLoading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
        ) : isMobile ? (
          <div>
            {items.length === 0
              ? <Empty description="Không có dự án nào." image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: 40 }} />
              : items.map(renderMobileCard)
            }
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</Button>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, projectData?.total ?? 0)} / {projectData?.total ?? 0}
              </Text>
              <Button size="small" disabled={page * pageSize >= (projectData?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Sau →</Button>
            </div>
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={items}
            loading={false}
            rowKey="id"
            pagination={{
              current: page, pageSize,
              total: projectData?.total ?? 0,
              showSizeChanger: true,
              onChange: (p, ps) => { setPage(p); setPageSize(ps) },
              showTotal: total => `Tổng: ${total} dự án`,
            }}
            scroll={{ x: 960 }}
            rowClassName={r => {
              if (getStatusStr(r.status) === 'Completed') return ''
              return daysUntil(r.endDate) < 0 ? 'row-overdue' : ''
            }}
          />
        )}
      </Card>

      {/* ── Create / Edit Modal ─────────────────────────────────────────────── */}
      <Modal
        title={
          <Space>
            <ProjectOutlined style={{ color: '#1677ff' }} />
            {selectedProjectId ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}
          </Space>
        }
        open={upsertOpen}
        onCancel={() => { setUpsertOpen(false); setSelectedProjectId(null) }}
        onOk={() => form.submit()}
        width={720}
        okText={selectedProjectId ? 'Lưu thay đổi' : 'Tạo dự án'}
        cancelText="Hủy"
        confirmLoading={upsertMutation.isPending}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ status: 'Planning', progress: 0 }}
          onFinish={values => upsertMutation.mutate({
            ...values,
            startDate: (values.startDate as dayjs.Dayjs).toISOString(),
            endDate:   (values.endDate   as dayjs.Dayjs).toISOString(),
          })}
          style={{ marginTop: 8 }}
        >

          {/* Thông tin cơ bản */}
          <Divider style={{ fontSize: 13, color: '#595959', marginTop: 0, marginBottom: 8 }}>
            Thông tin cơ bản
          </Divider>
          <Form.Item label="Tên dự án" name="name"
            rules={[{ required: true, message: 'Vui lòng nhập tên dự án' }]}>
            <Input placeholder="VD: Triển khai website thương mại điện tử" size="large" />
          </Form.Item>
          <Form.Item label="Mô tả dự án" name="description">
            <Input.TextArea
              rows={2}
              placeholder="Mô tả mục tiêu, phạm vi hoặc ghi chú quan trọng của dự án..."
              showCount maxLength={500}
            />
          </Form.Item>

          {/* Khách hàng & Hợp đồng */}
          <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
            Khách hàng & Hợp đồng
          </Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Khách hàng" name="customerId"
                rules={[{ required: true, message: 'Vui lòng chọn khách hàng' }]}>
                <Select
                  showSearch optionFilterProp="label"
                  placeholder="Chọn khách hàng..."
                  onChange={(v: number) => {
                    setSelectedCustomerId(v)
                    form.setFieldsValue({ contractId: undefined })
                  }}
                  options={customers?.map(c => ({ value: c.id, label: `${c.name}` }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={
                  <Space size={4}>
                    <FileTextOutlined />
                    <span>Hợp đồng liên quan</span>
                    <Text type="secondary" style={{ fontSize: 11 }}>(tùy chọn)</Text>
                  </Space>
                }
                name="contractId"
              >
                <Select
                  placeholder={selectedCustomerId ? 'Chọn hợp đồng...' : 'Chọn khách hàng trước'}
                  allowClear
                  disabled={!selectedCustomerId || filteredContracts.length === 0}
                  options={filteredContracts.map(c => ({
                    value: c.id,
                    label: c.name ? `${c.code} — ${c.name}` : c.code,
                  }))}
                  notFoundContent={
                    selectedCustomerId
                      ? <Text type="secondary">Khách hàng này chưa có hợp đồng nào</Text>
                      : null
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Domain website */}
          <Form.Item
            label={
              <Space size={4}>
                <GlobalOutlined style={{ color: '#0ea5e9' }} />
                <span>Domain website khách hàng</span>
                <Text type="secondary" style={{ fontSize: 11 }}>(dùng để theo dõi traffic lead)</Text>
              </Space>
            }
            name="domain"
            rules={[{
              pattern: /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/.*)?$/i,
              message: 'Domain không hợp lệ (VD: example.com hoặc https://example.com)',
            }]}
          >
            <Input
              prefix={<GlobalOutlined style={{ color: '#bfbfbf' }} />}
              placeholder="VD: example.com hoặc https://example.com"
              allowClear
            />
          </Form.Item>

          {/* Thời gian */}
          <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
            Thời gian &amp; Trạng thái
          </Divider>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Ngày bắt đầu" name="startDate"
                rules={[{ required: true, message: 'Chọn ngày bắt đầu' }]}>
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Bắt đầu" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Ngày kết thúc" name="endDate"
                rules={[{ required: true, message: 'Chọn ngày kết thúc' }]}>
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Kết thúc" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                <Select
                  options={STATUS_DEFS.map(s => ({
                    value: s.value,
                    label: (
                      <Space size={6}>
                        {s.icon}
                        <span>{s.label}</span>
                      </Space>
                    ),
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Tiến độ */}
          <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
            <Space>
              Tiến độ hoàn thành
              <Badge
                count={`${formProgress}%`}
                style={{ background: progressColor(formProgress), fontSize: 12, padding: '0 8px' }}
              />
            </Space>
          </Divider>
          <Form.Item name="progress" style={{ marginBottom: 0 }}>
            <Slider
              min={0} max={100} step={5}
              marks={{ 0: '0%', 25: '25%', 50: '50%', 75: '75%', 100: '100%' }}
              tooltip={{ formatter: (v?: number) => `${v}%` }}
              onChange={v => setFormProgress(v ?? 0)}
              trackStyle={{ background: progressColor(formProgress) }}
            />
          </Form.Item>
          <div style={{ marginTop: 8 }}>
            <Progress
              percent={formProgress}
              status={formProgress === 100 ? 'success' : 'active'}
              strokeColor={progressColor(formProgress)}
            />
          </div>

        </Form>
      </Modal>
    </div>
  )
}
