import { useState, useEffect } from 'react'
import {
  Table, Button, Input, Space, Tag, Tabs, Card, Col, Row, Modal, Form,
  Select, DatePicker, InputNumber, Timeline, Typography, Dropdown,
  Tooltip, Badge, Avatar, Divider, Empty, Spin, message, Tour, Grid,
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  UnorderedListOutlined, AppstoreOutlined,
  PhoneOutlined, MailOutlined, TeamOutlined, FilterOutlined, ClearOutlined,
  FileTextOutlined, EllipsisOutlined, GlobalOutlined, InfoCircleOutlined,
  InteractionOutlined, FieldTimeOutlined, HistoryOutlined, QuestionCircleOutlined,
  UserAddOutlined, KeyOutlined, UserDeleteOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import { fmtVnd } from '../../lib/format'
import PageHeader from '../../components/common/PageHeader'
import dayjs from 'dayjs'

const { Text, Paragraph } = Typography
const { TextArea } = Input

// ── Vietnamese encoding fix ───────────────────────────────────────────────────
// Some data is stored as UTF-8 bytes decoded as Latin-1 — re-encode correctly.
function fixVietnamese(str?: string | null): string {
  if (!str) return ''
  try {
    const bytes = Uint8Array.from(str.split('').map(c => c.charCodeAt(0)))
    const decoded = new TextDecoder('utf-8').decode(bytes)
    // If decoding produces replacement chars (invalid UTF-8) fall back to original
    return decoded.includes('�') ? str : decoded
  } catch {
    return str
  }
}

interface Customer {
  id: number
  code: string
  name: string
  loginUsername?: string
  shortName?: string
  phone?: string
  phone2?: string
  email?: string
  website?: string
  address?: string
  taxCode?: string
  representative?: string
  representativeTitle?: string
  status: string
  source?: string
  industry?: string
  annualRevenue?: number
  employeeCount?: number
  firstContactDate?: string
  note?: string
  areaId?: string
  assignedEmployeeId?: string
  customerTypeId?: string
  createdAt: string
}

interface CustomerContact {
  id: number
  fullName: string
  title?: string
  department?: string
  phone?: string
  email?: string
  isPrimary: boolean
  note?: string
}

interface CustomerActivity {
  id: number
  activityType: string
  subject: string
  content?: string
  activityDate: string
  outcome?: string
  nextFollowUpDate?: string
  createdAt: string
}

interface CustomerDetailResponse extends Customer {
  modifiedAt?: string
  contacts: CustomerContact[]
  activities: CustomerActivity[]
}

const STATUS_DEFS = [
  { value: 'Potential', label: 'Tiềm năng',       color: 'blue',    borderColor: '#0ea5e9', bg: '#e0f2fe', desc: 'Khách hàng mới tiếp cận' },
  { value: 'Active',    label: 'Đang hợp tác',    color: 'success', borderColor: '#10b981', bg: '#d1fae5', desc: 'Có hợp đồng đang hiệu lực' },
  { value: 'Inactive',  label: 'Tạm ngưng',       color: 'warning', borderColor: '#f59e0b', bg: '#fef3c7', desc: 'Ngưng giao dịch tạm thời' },
  { value: 'Lost',      label: 'Đã hủy hợp tác', color: 'error',   borderColor: '#ef4444', bg: '#fee2e2', desc: 'Thất bại, ngưng hợp tác' },
]

const SOURCE_OPTIONS = [
  { value: 'WEBSITE',   label: 'Website doanh nghiệp' },
  { value: 'SOCIAL',    label: 'Mạng xã hội (Facebook, LinkedIn)' },
  { value: 'REFERRAL',  label: 'Khách hàng giới thiệu' },
  { value: 'EVENT',     label: 'Sự kiện / Hội chợ' },
  { value: 'COLD_CALL', label: 'Cold Calling / Telesale' },
  { value: 'OTHER',     label: 'Nguồn khác' },
]

const INDUSTRY_OPTIONS = [
  { value: 'TECH',          label: 'Công nghệ / Phần mềm' },
  { value: 'AUTO',          label: 'Ô tô / Vận tải' },
  { value: 'LOGISTICS',     label: 'Logistics / Chuỗi cung ứng' },
  { value: 'RETAIL',        label: 'Bán lẻ / FMCG' },
  { value: 'FINANCE',       label: 'Tài chính / Ngân hàng' },
  { value: 'MANUFACTURING', label: 'Sản xuất / Công nghiệp' },
  { value: 'OTHER',         label: 'Khác' },
]

const ACTIVITY_TYPES = [
  { value: 'CALL',    label: 'Cuộc gọi điện',          icon: <PhoneOutlined style={{ color: '#1890ff' }} /> },
  { value: 'EMAIL',   label: 'Gửi Email',               icon: <MailOutlined  style={{ color: '#52c41a' }} /> },
  { value: 'MEETING', label: 'Họp mặt / Gặp trực tiếp', icon: <TeamOutlined  style={{ color: '#722ed1' }} /> },
  { value: 'OTHER',   label: 'Ghi chú khác',            icon: <FileTextOutlined style={{ color: '#fa8c16' }} /> },
]

function getStatusBadge(status: string) {
  const found = STATUS_DEFS.find(s => s.value === status)
  return <Tag color={found?.color ?? 'default'}>{found?.label ?? status}</Tag>
}

export default function CustomerListPage() {
  const queryClient = useQueryClient()
  const [form] = Form.useForm()
  const [activityForm] = Form.useForm()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  const [activeTab, setActiveTab]         = useState('list')
  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState<string | undefined>()
  const [sourceFilter, setSourceFilter]   = useState<string | undefined>()
  const [industryFilter, setIndustryFilter] = useState<string | undefined>()
  const [showAdvanced, setShowAdvanced]   = useState(false)
  const [page, setPage]                   = useState(1)
  const [pageSize, setPageSize]           = useState(20)
  const [upsertOpen, setUpsertOpen]       = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)
  const [detailCustomerId, setDetailCustomerId]     = useState<number | null>(null)
  const [tourOpen, setTourOpen]                     = useState(false)

  const [accountModalOpen, setAccountModalOpen]     = useState(false)
  const [accountCustomer, setAccountCustomer]       = useState<{ id: number; name: string; username?: string } | null>(null)
  const [accountForm] = Form.useForm()

  const upsertAccountMutation = useMutation({
    mutationFn: ({ id, username, password }: { id: number; username: string; password: string }) =>
      api.post(`/customers/${id}/account`, { username, password }).then(r => r.data),
    onSuccess: () => {
      message.success('Lưu tài khoản thành công')
      setAccountModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (err: any) => message.error(err?.response?.data?.message ?? 'Lỗi khi lưu tài khoản'),
  })

  const deleteAccountMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/customers/${id}/account`),
    onSuccess: () => {
      message.success('Đã xóa tài khoản')
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: () => message.error('Lỗi khi xóa tài khoản'),
  })

  function openAccountModal(record: Customer & { loginUsername?: string }) {
    setAccountCustomer({ id: record.id, name: record.name, username: record.loginUsername })
    accountForm.setFieldsValue({ username: record.loginUsername ?? '', password: '' })
    setAccountModalOpen(true)
  }

  useEffect(() => {
    const isTourDone = localStorage.getItem('biz-crm-tour-done')
    if (!isTourDone) {
      const timer = setTimeout(() => setTourOpen(true), 800)
      return () => clearTimeout(timer)
    }
  }, [])

  const tourSteps = [
    {
      title: 'Chào mừng đến với CRM!',
      description: 'Hệ thống quản lý khách hàng chuyên nghiệp giúp bạn theo dõi Sales Pipeline và lịch sử chăm sóc dễ dàng nhất.',
      target: null,
    },
    {
      title: 'Thêm khách hàng',
      description: 'Bấm vào đây để khởi tạo khách hàng mới với đầy đủ thông tin đại diện pháp lý, doanh thu và nguồn tiếp cận.',
      target: () => document.querySelector('.crm-add-btn') as HTMLElement,
    },
    {
      title: 'Tìm kiếm & Bộ lọc nhanh',
      description: 'Tìm kiếm nhanh bằng tên, SĐT hoặc lọc nâng cao theo ngành nghề, nguồn Lead để phân bổ công việc.',
      target: () => document.querySelector('.crm-filter-bar') as HTMLElement,
    },
    {
      title: 'Chuyển đổi dạng hiển thị',
      description: 'Xem khách hàng dưới dạng Bảng phân trang Server-side hoặc kéo thả thẻ trạng thái trực quan trên phễu Kanban.',
      target: () => document.querySelector('.crm-tabs-selector') as HTMLElement,
    },
  ]

  const { data: customerData, isLoading, refetch } = useQuery({
    queryKey: ['customers', search, statusFilter, sourceFilter, industryFilter, page, pageSize],
    queryFn: () => api.get('/customers', {
      params: {
        search: search || undefined,
        status: statusFilter || undefined,
        source: sourceFilter || undefined,
        industry: industryFilter || undefined,
        page,
        pageSize,
      },
    }).then(r => r.data as { total: number; page: number; pageSize: number; items: Customer[] }),
  })

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['customer-detail', detailCustomerId],
    queryFn: () => api.get(`/customers/${detailCustomerId}`).then(r => r.data as CustomerDetailResponse),
    enabled: !!detailCustomerId,
  })

  const upsertMutation = useMutation({
    mutationFn: (values: Partial<Customer>) =>
      selectedCustomerId
        ? api.put(`/customers/${selectedCustomerId}`, values)
        : api.post('/customers', values),
    onSuccess: () => {
      message.success(selectedCustomerId ? 'Cập nhật khách hàng thành công!' : 'Tạo mới khách hàng thành công!')
      setUpsertOpen(false)
      form.resetFields()
      setSelectedCustomerId(null)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      if (detailCustomerId) queryClient.invalidateQueries({ queryKey: ['customer-detail', detailCustomerId] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      message.error(err.response?.data?.message ?? 'Đã xảy ra lỗi, vui lòng kiểm tra lại.')
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.patch(`/customers/${id}/status`, { status }),
    onSuccess: (_, { id, status }) => {
      message.success(`Đã cập nhật trạng thái sang: ${STATUS_DEFS.find(s => s.value === status)?.label}`)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      if (detailCustomerId === id) queryClient.invalidateQueries({ queryKey: ['customer-detail', id] })
    },
    onError: () => { message.error('Cập nhật trạng thái thất bại!') },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/customers/${id}`),
    onSuccess: () => {
      message.success('Xóa khách hàng thành công!')
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: () => { message.error('Không thể xóa khách hàng này. Vui lòng kiểm tra lại liên kết hợp đồng.') },
  })

  const addActivityMutation = useMutation({
    mutationFn: (values: Partial<CustomerActivity>) =>
      api.post(`/customers/${detailCustomerId}/activities`, values),
    onSuccess: () => {
      message.success('Đã lưu lịch sử hoạt động!')
      activityForm.resetFields()
      queryClient.invalidateQueries({ queryKey: ['customer-detail', detailCustomerId] })
    },
    onError: () => { message.error('Ghi nhận hoạt động thất bại!') },
  })

  const handleDragStart = (e: React.DragEvent, id: number) => e.dataTransfer.setData('customerId', String(id))
  const handleDrop = (e: React.DragEvent, newStatus: string) => {
    e.preventDefault()
    const idStr = e.dataTransfer.getData('customerId')
    if (idStr) updateStatusMutation.mutate({ id: Number(idStr), status: newStatus })
  }

  const handleEditClick = (record: Customer) => {
    setSelectedCustomerId(record.id)
    form.setFieldsValue({ ...record, firstContactDate: record.firstContactDate ? dayjs(record.firstContactDate) : null })
    setUpsertOpen(true)
  }

  const handleDeleteClick = (id: number) => {
    Modal.confirm({
      title: 'Xác nhận xóa',
      content: 'Bạn có chắc chắn muốn xóa khách hàng này khỏi hệ thống? Hành động này không thể hoàn tác.',
      okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
      onOk: () => deleteMutation.mutateAsync(id),
    })
  }

  const activeFilterCount = [sourceFilter, industryFilter].filter(Boolean).length

  const handleResetFilters = () => {
    setSearch(''); setStatusFilter(undefined); setSourceFilter(undefined)
    setIndustryFilter(undefined); setPage(1)
  }

  const columns = [
    {
      title: '', key: 'avatar', width: 48,
      render: (_: unknown, record: Customer) => {
        const displayName = fixVietnamese(record.name)
        const initials = displayName.trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase() || '?'
        const colors = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4']
        const colorIndex = record.id % colors.length
        return (
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: colors[colorIndex],
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 700, fontSize: 13,
            flexShrink: 0, cursor: 'pointer',
          }} onClick={() => setDetailCustomerId(record.id)}>
            {initials}
          </div>
        )
      },
    },
    {
      title: 'Mã KH', dataIndex: 'code', width: 110,
      render: (v: string, record: Customer) => (
        <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, color: '#0ea5e9' }} onClick={() => setDetailCustomerId(record.id)}>
          {v}
        </Button>
      ),
    },
    {
      title: 'Tên khách hàng', dataIndex: 'name',
      render: (v: string, record: Customer) => (
        <div>
          <Text strong style={{ color: '#0f172a' }}>{fixVietnamese(v)}</Text>
          {record.shortName && <div style={{ fontSize: 11, color: '#94a3b8' }}>{fixVietnamese(record.shortName)}</div>}
        </div>
      ),
    },
    {
      title: 'Điện thoại', dataIndex: 'phone', width: 130,
      render: (v?: string) => v
        ? <Space size={4}><PhoneOutlined style={{ color: '#0ea5e9' }} /><span style={{ fontWeight: 500 }}>{v}</span></Space>
        : <Text style={{ color: '#e2e8f0' }}>–</Text>,
    },
    {
      title: 'Email', dataIndex: 'email',
      render: (v?: string) => v
        ? <Space size={4}><MailOutlined style={{ color: '#8b5cf6' }} />{v}</Space>
        : <Text style={{ color: '#e2e8f0' }}>–</Text>,
    },
    {
      title: 'Ngành nghề', dataIndex: 'industry', width: 150,
      render: (v?: string) => {
        const label = INDUSTRY_OPTIONS.find(o => o.value === v)?.label ?? v ?? '–'
        return v ? <Tag style={{ borderRadius: 6 }}>{label}</Tag> : <Text style={{ color: '#e2e8f0' }}>–</Text>
      },
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 140,
      render: (v: string) => {
        const found = STATUS_DEFS.find(s => s.value === v)
        return <Tag color={found?.color ?? 'default'}>{found?.label ?? v}</Tag>
      },
    },
    {
      title: 'Tài khoản', key: 'account', width: 140,
      render: (_: unknown, record: Customer) => {
        if (record.loginUsername) {
          return (
            <Space size={4}>
              <Tag color="green" icon={<KeyOutlined />} style={{ margin: 0 }}>{record.loginUsername}</Tag>
              <Tooltip title="Đổi mật khẩu">
                <Button size="small" type="text" icon={<EditOutlined />} style={{ color: '#8b5cf6' }}
                  onClick={() => openAccountModal(record)} />
              </Tooltip>
              <Tooltip title="Xóa tài khoản">
                <Button size="small" type="text" danger icon={<UserDeleteOutlined />}
                  onClick={() => Modal.confirm({
                    title: 'Xóa tài khoản?',
                    content: `Xóa tài khoản "${record.loginUsername}" của ${record.name}?`,
                    okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
                    onOk: () => deleteAccountMutation.mutate(record.id),
                  })} />
              </Tooltip>
            </Space>
          )
        }
        return (
          <Tooltip title="Tạo tài khoản đăng nhập">
            <Button size="small" icon={<UserAddOutlined />} onClick={() => openAccountModal(record)}>
              Tạo TK
            </Button>
          </Tooltip>
        )
      },
    },
    {
      title: 'Hành động', key: 'action', width: 120, align: 'right' as const,
      render: (_: unknown, record: Customer) => (
        <Space size={4}>
          <Tooltip title="Xem chi tiết">
            <Button size="small" type="text" icon={<InfoCircleOutlined />}
              style={{ color: '#0ea5e9' }}
              onClick={() => setDetailCustomerId(record.id)} />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button size="small" type="text" icon={<EditOutlined />}
              style={{ color: '#8b5cf6' }}
              onClick={() => handleEditClick(record)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleDeleteClick(record.id)} />
          </Tooltip>
        </Space>
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quản lý khách hàng (CRM)"
        breadcrumbs={[{ title: 'Khách hàng' }]}
        actions={
          <Space>
            <Button icon={<QuestionCircleOutlined />} onClick={() => setTourOpen(true)} title="Hướng dẫn sử dụng" />
            <Button className="crm-add-btn" type="primary" icon={<PlusOutlined />}
              onClick={() => { setSelectedCustomerId(null); form.resetFields(); setUpsertOpen(true) }}>
              Thêm khách hàng
            </Button>
          </Space>
        }
      />

      <Card className="crm-filter-bar" styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap style={{ marginBottom: showAdvanced ? 8 : 0 }}>
          <Input
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            placeholder="Mã, tên, SĐT, email..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear
            style={{ width: '100%', minWidth: 200, maxWidth: 260 }}
          />
          <Select
            style={{ width: 160 }} placeholder="Trạng thái" value={statusFilter}
            onChange={v => { setStatusFilter(v); setPage(1) }} allowClear
            options={STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))}
          />
          <Button
            icon={<FilterOutlined />}
            onClick={() => setShowAdvanced(v => !v)}
            type={showAdvanced || activeFilterCount > 0 ? 'primary' : 'default'}
            ghost={showAdvanced || activeFilterCount > 0}
          >
            Nâng cao {activeFilterCount > 0 && `(${activeFilterCount})`}
          </Button>
          {activeFilterCount > 0 && (
            <Button icon={<ClearOutlined />} onClick={handleResetFilters}>Xóa bộ lọc</Button>
          )}
          <Tooltip title="Tải lại dữ liệu">
            <Button icon={<InteractionOutlined />} onClick={() => refetch()} />
          </Tooltip>
        </Space>

        {showAdvanced && (
          <Card size="small" style={{ marginTop: 0, background: '#fafafa' }} styles={{ body: { padding: '12px 16px' } }}>
            <Row gutter={[12, 0]} align="bottom">
              <Col span={8}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngành nghề</div>
                <Select
                  style={{ width: '100%' }} placeholder="Tất cả ngành nghề" value={industryFilter}
                  onChange={v => { setIndustryFilter(v); setPage(1) }} allowClear
                  options={INDUSTRY_OPTIONS}
                />
              </Col>
              <Col span={8}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Nguồn khách hàng</div>
                <Select
                  style={{ width: '100%' }} placeholder="Tất cả nguồn" value={sourceFilter}
                  onChange={v => { setSourceFilter(v); setPage(1) }} allowClear
                  options={SOURCE_OPTIONS}
                />
              </Col>
            </Row>
          </Card>
        )}
      </Card>

      {/* Stats bar */}
      <Row gutter={[12, 12]}>
        {[
          { label: 'Tổng khách hàng', value: customerData?.total ?? 0, color: '#0ea5e9', bg: '#e0f2fe' },
          { label: 'Đang hợp tác',    value: customerData?.items.filter(c => c.status === 'Active').length ?? 0,    color: '#10b981', bg: '#d1fae5' },
          { label: 'Tiềm năng',       value: customerData?.items.filter(c => c.status === 'Potential').length ?? 0, color: '#8b5cf6', bg: '#ede9fe' },
          { label: 'Tạm ngưng/Hủy',  value: customerData?.items.filter(c => c.status === 'Inactive' || c.status === 'Lost').length ?? 0, color: '#f59e0b', bg: '#fef3c7' },
        ].map(stat => (
          <Col xs={12} sm={6} key={stat.label}>
            <Card bordered={false} style={{ height: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 40, height: 40, borderRadius: 10,
                  background: stat.bg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: stat.color }} />
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: stat.color, lineHeight: 1 }}>{stat.value}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{stat.label}</div>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      <Tabs
        className="crm-tabs-selector"
        activeKey={activeTab}
        onChange={setActiveTab}
        type="card"
        tabBarExtraContent={
          <Tag color="blue" style={{ marginBottom: 8, borderRadius: 20, fontWeight: 600 }}>Tổng: {customerData?.total ?? 0} khách hàng</Tag>
        }
        items={[
          {
            key: 'list',
            label: <span><UnorderedListOutlined />Dạng danh sách</span>,
            children: (
              <Card variant="borderless" styles={{ body: { padding: isMobile ? 12 : 0 } }}>
                {isMobile ? (
                  <div>
                    {isLoading
                      ? <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
                      : (customerData?.items ?? []).length === 0
                        ? <Empty description="Không có khách hàng nào" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                        : (customerData?.items ?? []).map(c => (
                          <Card key={c.id} size="small" hoverable style={{ marginBottom: 10 }}
                            styles={{ body: { padding: '12px 14px' } }}
                            onClick={() => setDetailCustomerId(c.id)}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div style={{ flex: 1 }}>
                                <Text strong style={{ fontSize: 14, color: '#0f172a' }}>{fixVietnamese(c.name)}</Text>
                                <div style={{ fontSize: 11, color: '#94a3b8' }}>{c.code}</div>
                              </div>
                              {getStatusBadge(c.status)}
                            </div>
                            <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 12, color: '#595959' }}>
                              {c.phone && <span><PhoneOutlined style={{ marginRight: 4 }} />{c.phone}</span>}
                              {c.industry && <span>{INDUSTRY_OPTIONS.find(o => o.value === c.industry)?.label ?? c.industry}</span>}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 10 }}
                              onClick={e => e.stopPropagation()}>
                              <Button size="small" icon={<EditOutlined />}
                                onClick={() => handleEditClick(c)}>Sửa</Button>
                            </div>
                          </Card>
                        ))
                    }
                    {(customerData?.total ?? 0) > pageSize && (
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12 }}>
                        <Button size="small" disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Trước</Button>
                        <span style={{ lineHeight: '24px', fontSize: 12 }}>{page} / {Math.ceil((customerData?.total ?? 0) / pageSize)}</span>
                        <Button size="small" disabled={page * pageSize >= (customerData?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Sau →</Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <Table
                    columns={columns}
                    dataSource={customerData?.items ?? []}
                    loading={isLoading}
                    rowKey="id"
                    pagination={{
                      current: page, pageSize, total: customerData?.total ?? 0,
                      showSizeChanger: true, pageSizeOptions: ['10', '20', '50'],
                      onChange: (p, ps) => { setPage(p); setPageSize(ps) },
                      showTotal: total => `Tổng cộng ${total} khách hàng`,
                    }}
                    size="middle"
                    scroll={{ x: 900 }}
                  />
                )}
              </Card>
            ),
          },
          {
            key: 'kanban',
            label: <span><AppstoreOutlined />Phễu Kanban</span>,
            children: (
              <Row gutter={[12, 12]} style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 8, minHeight: 'calc(100vh - 320px)' }}>
                {STATUS_DEFS.map(statusCol => {
                  const colCustomers = customerData?.items.filter(c => c.status === statusCol.value) ?? []
                  return (
                    <Col key={statusCol.value} style={{ minWidth: 280, maxWidth: 350, flex: 1 }}
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => handleDrop(e, statusCol.value)}>
                      <div style={{
                        background: '#f5f5f5', borderRadius: 8, padding: 12,
                        height: '100%', display: 'flex', flexDirection: 'column',
                        borderTop: `4px solid ${statusCol.borderColor}`,
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                          <div>
                            <Text strong style={{ fontSize: 14 }}>{statusCol.label}</Text>
                            <div style={{ fontSize: 11, color: '#8c8c8c' }}>{statusCol.desc}</div>
                          </div>
                          <Badge count={colCustomers.length} showZero color="#bfbfbf" />
                        </div>

                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {colCustomers.length === 0 ? (
                            <div style={{ padding: '24px 0', textAlign: 'center', background: '#fafafa', borderRadius: 6, border: '1px dashed #e8e8e8' }}>
                              <Text type="secondary" style={{ fontSize: 12 }}>Kéo thả khách hàng vào đây</Text>
                            </div>
                          ) : colCustomers.map(cust => (
                            <Card key={cust.id} size="small" variant="borderless" hoverable draggable
                              onDragStart={e => handleDragStart(e, cust.id)}
                              styles={{ body: { padding: 10 } }}
                              style={{ cursor: 'grab', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', borderRadius: 6 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, fontSize: 13, color: '#0ea5e9' }}
                                  onClick={() => setDetailCustomerId(cust.id)}>
                                  {cust.code}
                                </Button>
                                <Dropdown trigger={['click']} menu={{ items: [
                                  { key: 'view',   label: 'Xem chi tiết', icon: <InfoCircleOutlined />, onClick: () => setDetailCustomerId(cust.id) },
                                  { key: 'edit',   label: 'Sửa',          icon: <EditOutlined />,       onClick: () => handleEditClick(cust) },
                                  { key: 'delete', label: 'Xóa', danger: true, icon: <DeleteOutlined />, onClick: () => handleDeleteClick(cust.id) },
                                ]}}>
                                  <Button size="small" type="text" icon={<EllipsisOutlined />} />
                                </Dropdown>
                              </div>

                              <div style={{ margin: '4px 0 8px' }}>
                                <Text strong style={{ fontSize: 13, color: '#0f172a' }}>{fixVietnamese(cust.name)}</Text>
                                {cust.shortName && <div style={{ fontSize: 11, color: '#94a3b8' }}>{fixVietnamese(cust.shortName)}</div>}
                              </div>

                              <Divider style={{ margin: '8px 0' }} />

                              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11, color: '#595959' }}>
                                {cust.phone    && <div><PhoneOutlined   style={{ marginRight: 4, color: '#bfbfbf' }} />{cust.phone}</div>}
                                {cust.email    && <div><MailOutlined    style={{ marginRight: 4, color: '#bfbfbf' }} />{cust.email}</div>}
                                {cust.industry && <div><GlobalOutlined  style={{ marginRight: 4, color: '#bfbfbf' }} />{INDUSTRY_OPTIONS.find(o => o.value === cust.industry)?.label ?? cust.industry}</div>}
                              </div>
                            </Card>
                          ))}
                        </div>
                      </div>
                    </Col>
                  )
                })}
              </Row>
            ),
          },
        ]}
      />

      {/* Add / Edit modal */}
      <Modal
        title={selectedCustomerId ? 'Cập nhật thông tin khách hàng' : 'Thêm mới khách hàng'}
        open={upsertOpen}
        onCancel={() => setUpsertOpen(false)}
        onOk={() => form.submit()}
        width={720} okText="Lưu dữ liệu" cancelText="Hủy"
        confirmLoading={upsertMutation.isPending}
      >
        <Form form={form} layout="vertical"
          onFinish={values => upsertMutation.mutate({
            ...values,
            firstContactDate: values.firstContactDate ? values.firstContactDate.toISOString() : null,
          })}
          initialValues={{ status: 'Potential' }}
          style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Mã khách hàng" name="code" tooltip="Bỏ trống để hệ thống tự sinh mã tự động">
                <Input placeholder="Ví dụ: KH-VINAMILK" disabled={!!selectedCustomerId} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Tên khách hàng" name="name" rules={[{ required: true, message: 'Nhập tên doanh nghiệp/khách hàng' }]}>
                <Input placeholder="Công ty TNHH MTV..." />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Tên viết tắt / Thương hiệu" name="shortName">
                <Input placeholder="Ví dụ: Vinamilk" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                <Select options={STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Điện thoại chính" name="phone">
                <Input placeholder="028.xxxx.xxxx" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Điện thoại phụ / Hotline" name="phone2">
                <Input placeholder="090.xxxx.xxx" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Email" name="email" rules={[{ type: 'email', message: 'Email không đúng định dạng' }]}>
                <Input placeholder="info@doanhnghiep.com" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Website" name="website">
                <Input placeholder="https://www.doanhnghiep.com" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Ngành nghề" name="industry">
                <Select placeholder="Chọn ngành nghề" options={INDUSTRY_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Nguồn Lead" name="source">
                <Select placeholder="Chọn nguồn" options={SOURCE_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Doanh thu hàng năm (Ước lượng)" name="annualRevenue">
                <InputNumber style={{ width: '100%' }}
                  formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                  parser={v => v!.replace(/\$\s?|(,*)/g, '')}
                  placeholder="Ví dụ: 10,000,000,000" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Quy mô nhân sự" name="employeeCount">
                <InputNumber style={{ width: '100%' }} placeholder="Ví dụ: 150" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Địa chỉ trụ sở chính" name="address">
                <Input placeholder="Số 1, Đường Nguyễn Huệ, Quận 1..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Mã số thuế" name="taxCode">
                <Input placeholder="010xxxxxx" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Người đại diện liên hệ" name="representative">
                <Input placeholder="Nguyễn Văn A" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Chức danh" name="representativeTitle">
                <Input placeholder="Giám đốc kinh doanh / CEO..." />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Ngày tiếp cận đầu tiên" name="firstContactDate">
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Ghi chú chi tiết" name="note">
            <TextArea rows={3} placeholder="Ghi chú các yêu cầu đặc biệt của khách hàng..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Detail / timeline modal */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar style={{ backgroundColor: '#0ea5e9' }} icon={<TeamOutlined />} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{fixVietnamese(detailData?.name)}</div>
              <div style={{ fontSize: 12, fontWeight: 400, color: '#94a3b8' }}>Mã KH: {detailData?.code}</div>
            </div>
          </div>
        }
        open={!!detailCustomerId}
        onCancel={() => setDetailCustomerId(null)}
        footer={<Button onClick={() => setDetailCustomerId(null)}>Đóng lại</Button>}
        width={950}
        styles={{ body: { padding: '8px 24px' } }}
      >
        <Divider style={{ margin: '12px 0' }} />

        {detailLoading ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <Spin size="large" />
          </div>
        ) : detailData && (
          <Row gutter={24}>
            <Col xs={24} md={11} style={{ borderRight: '1px solid #f0f0f0', paddingRight: 20 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <Text strong style={{ fontSize: 14 }}><InfoCircleOutlined /> Thông tin chung</Text>
                  <Row gutter={[8, 8]} style={{ fontSize: 13, marginTop: 8 }}>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Tên viết tắt:</Col>
                    <Col span={14}><Text strong>{detailData.shortName ?? '–'}</Text></Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Trạng thái:</Col>
                    <Col span={14}>{getStatusBadge(detailData.status)}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Ngành nghề:</Col>
                    <Col span={14}>{INDUSTRY_OPTIONS.find(o => o.value === detailData.industry)?.label ?? detailData.industry ?? '–'}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Nguồn Lead:</Col>
                    <Col span={14}>{SOURCE_OPTIONS.find(o => o.value === detailData.source)?.label ?? detailData.source ?? '–'}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Quy mô nhân sự:</Col>
                    <Col span={14}>{detailData.employeeCount ? `${detailData.employeeCount} nhân sự` : '–'}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Doanh thu năm:</Col>
                    <Col span={14} style={{ color: '#b58900', fontWeight: 600 }}>{fmtVnd(detailData.annualRevenue, true)}</Col>
                  </Row>
                </div>

                <Divider style={{ margin: '6px 0' }} />

                <div>
                  <Text strong style={{ fontSize: 14 }}><PhoneOutlined /> Thông tin liên hệ</Text>
                  <Row gutter={[8, 8]} style={{ fontSize: 13, marginTop: 8 }}>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Điện thoại chính:</Col>
                    <Col span={14}><Text copyable={!!detailData.phone}>{detailData.phone ?? '–'}</Text></Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Điện thoại phụ:</Col>
                    <Col span={14}>{detailData.phone2 ?? '–'}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Email nhận tin:</Col>
                    <Col span={14}><Text copyable={!!detailData.email}>{detailData.email ?? '–'}</Text></Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Website công ty:</Col>
                    <Col span={14}>
                      {detailData.website
                        ? <a href={detailData.website} target="_blank" rel="noreferrer">{detailData.website}</a>
                        : '–'}
                    </Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Địa chỉ văn phòng:</Col>
                    <Col span={14}>{detailData.address ?? '–'}</Col>
                  </Row>
                </div>

                <Divider style={{ margin: '6px 0' }} />

                <div>
                  <Text strong style={{ fontSize: 14 }}><TeamOutlined /> Đại diện pháp lý</Text>
                  <Row gutter={[8, 8]} style={{ fontSize: 13, marginTop: 8 }}>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Người đại diện:</Col>
                    <Col span={14}><Text strong>{detailData.representative ?? '–'}</Text></Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Chức danh đại diện:</Col>
                    <Col span={14}>{detailData.representativeTitle ?? '–'}</Col>
                    <Col span={10} style={{ color: '#8c8c8c' }}>Mã số thuế:</Col>
                    <Col span={14}>{detailData.taxCode ?? '–'}</Col>
                  </Row>
                </div>

                {detailData.note && (
                  <>
                    <Divider style={{ margin: '6px 0' }} />
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>Ghi chú quản lý:</Text>
                      <Paragraph style={{ padding: '8px 12px', background: '#fffbe6', borderRadius: 4, fontSize: 13, borderLeft: '3px solid #ffe58f', margin: '4px 0 0 0' }}>
                        {detailData.note}
                      </Paragraph>
                    </div>
                  </>
                )}
              </div>
            </Col>

            <Col xs={24} md={13} style={{ paddingLeft: 20 }}>
              <Card size="small"
                title={<span style={{ fontSize: 13, fontWeight: 700 }}><PlusOutlined /> Ghi nhận hoạt động tư vấn mới</span>}
                style={{ marginBottom: 16, backgroundColor: '#fafafa' }}
                styles={{ body: { padding: '12px' } }}>
                <Form form={activityForm} layout="vertical"
                  onFinish={values => addActivityMutation.mutate({
                    ...values,
                    activityDate:      values.activityDate      ? values.activityDate.toISOString()      : null,
                    nextFollowUpDate:  values.nextFollowUpDate  ? values.nextFollowUpDate.toISOString()  : null,
                  })}
                  initialValues={{ activityType: 'CALL', activityDate: dayjs() }}>
                  <Row gutter={8}>
                    <Col span={8}>
                      <Form.Item name="activityType" style={{ marginBottom: 8 }}>
                        <Select size="small" options={ACTIVITY_TYPES.map(t => ({ value: t.value, label: t.label }))} />
                      </Form.Item>
                    </Col>
                    <Col span={16}>
                      <Form.Item name="subject" rules={[{ required: true, message: 'Nhập tiêu đề' }]} style={{ marginBottom: 8 }}>
                        <Input size="small" placeholder="Ví dụ: Gọi điện báo giá bản hợp đồng mới" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item name="content" style={{ marginBottom: 8 }}>
                    <TextArea rows={2} size="small" placeholder="Nội dung tóm tắt chi tiết cuộc tư vấn..." />
                  </Form.Item>
                  <Row gutter={8}>
                    <Col span={12}>
                      <Form.Item label={<span style={{ fontSize: 11 }}>Kết quả đạt được</span>} name="outcome" style={{ marginBottom: 0 }}>
                        <Input size="small" placeholder="Ví dụ: Đồng ý ký HĐ tuần sau" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label={<span style={{ fontSize: 11 }}>Hẹn gọi lại lần sau</span>} name="nextFollowUpDate" style={{ marginBottom: 0 }}>
                        <DatePicker size="small" style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="Chọn ngày hẹn" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                    <Button size="small" type="primary" htmlType="submit" loading={addActivityMutation.isPending}>
                      Lưu hoạt động
                    </Button>
                  </div>
                </Form>
              </Card>

              <Text strong style={{ fontSize: 14 }}><HistoryOutlined /> Lịch sử hoạt động ({(detailData.activities ?? []).length})</Text>
              <div style={{ maxHeight: 350, overflowY: 'auto', paddingRight: 8, marginTop: 12 }}>
                {(detailData.activities ?? []).length === 0 ? (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa ghi nhận cuộc tư vấn nào cho khách hàng này." />
                ) : (
                  <Timeline
                    mode="left"
                    style={{ marginTop: 8 }}
                    items={(detailData.activities ?? []).map(act => {
                      const typeIcon = ACTIVITY_TYPES.find(t => t.value === act.activityType)?.icon ?? <FileTextOutlined />
                      return {
                        key: act.id,
                        dot: typeIcon,
                        label: (
                          <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                            {dayjs(act.activityDate).format('DD/MM/YYYY')}
                            <div style={{ fontSize: 10 }}>{dayjs(act.activityDate).format('HH:mm')}</div>
                          </div>
                        ),
                        children: (
                          <div style={{ background: '#f9f9f9', padding: '8px 12px', borderRadius: 6, border: '1px solid #f0f0f0' }}>
                            <Text strong style={{ fontSize: 13 }}>{act.subject}</Text>
                            {act.content && (
                              <Paragraph style={{ margin: '4px 0 0 0', fontSize: 12, color: '#595959' }}>
                                {act.content}
                              </Paragraph>
                            )}
                            {act.outcome && (
                              <div style={{ marginTop: 4, fontSize: 11 }}>
                                <Badge status="success" /> <Text type="secondary">Kết quả: </Text>
                                <Text strong>{act.outcome}</Text>
                              </div>
                            )}
                            {act.nextFollowUpDate && (
                              <div style={{ marginTop: 4, fontSize: 11, color: '#fa8c16' }}>
                                <FieldTimeOutlined /> <Text type="warning">Hẹn gọi lại: </Text>
                                <Text strong>{dayjs(act.nextFollowUpDate).format('DD/MM/YYYY')}</Text>
                              </div>
                            )}
                          </div>
                        ),
                      }
                    })}
                  />
                )}
              </div>
            </Col>
          </Row>
        )}
      </Modal>

      <Tour
        open={tourOpen}
        onClose={() => {
          setTourOpen(false)
          localStorage.setItem('biz-crm-tour-done', 'true')
        }}
        steps={tourSteps}
      />

      {/* Modal tài khoản khách hàng */}
      <Modal
        title={accountCustomer?.username ? `Đổi mật khẩu — ${accountCustomer.name}` : `Tạo tài khoản — ${accountCustomer?.name}`}
        open={accountModalOpen}
        onCancel={() => setAccountModalOpen(false)}
        onOk={() => accountForm.submit()}
        okText="Lưu"
        cancelText="Hủy"
        confirmLoading={upsertAccountMutation.isPending}
        destroyOnClose
      >
        <Form
          form={accountForm}
          layout="vertical"
          onFinish={(values) => {
            if (!accountCustomer) return
            // Khi đổi mật khẩu, lấy username từ accountCustomer (không phụ thuộc form field bị disabled)
            const username = accountCustomer.username ?? values.username
            upsertAccountMutation.mutate({ id: accountCustomer.id, username, password: values.password })
          }}
        >
          {accountCustomer?.username ? (
            <div style={{ marginBottom: 16, padding: '8px 12px', background: '#f0f9ff', borderRadius: 6, border: '1px solid #bae0ff' }}>
              <KeyOutlined style={{ color: '#0ea5e9', marginRight: 8 }} />
              Tên đăng nhập: <strong>{accountCustomer.username}</strong>
            </div>
          ) : (
            <Form.Item label="Tên đăng nhập" name="username"
              rules={[{ required: true, message: 'Vui lòng nhập tên đăng nhập' }, { min: 3, message: 'Tối thiểu 3 ký tự' }]}>
              <Input prefix={<UserAddOutlined />} placeholder="username" />
            </Form.Item>
          )}
          <Form.Item label={accountCustomer?.username ? 'Mật khẩu mới' : 'Mật khẩu'}
            name="password"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}>
            <Input.Password placeholder="Nhập mật khẩu mới" autoFocus={!!accountCustomer?.username} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
