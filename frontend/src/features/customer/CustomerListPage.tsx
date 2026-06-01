import { useState, useEffect } from 'react'
import {
  Table, Button, Input, Space, Tag, Tabs, Card, Col, Row, Modal, Form,
  Select, Segmented, Typography, Dropdown, Tooltip, Badge, Avatar, Divider, Empty, Spin,
  message, Tour, Grid,
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  UnorderedListOutlined, AppstoreOutlined,
  PhoneOutlined, MailOutlined, TeamOutlined, FilterOutlined, ClearOutlined,
  EllipsisOutlined, InfoCircleOutlined, InteractionOutlined, QuestionCircleOutlined,
  KeyOutlined, UserAddOutlined, UserDeleteOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { Text, Paragraph } = Typography
const { TextArea } = Input

// ── Interfaces ─────────────────────────────────────────────────────────────────

interface Customer {
  id: number          // CustomerID (long từ TCustomer)
  code?: string
  name: string
  phone?: string
  phone2?: string
  email?: string
  address?: string
  taxCode?: string
  representative?: string
  contactName?: string
  contactEmail?: string
  contactPhone?: string
  source?: string
  note?: string
  industry?: string
  isCompany?: boolean
  regDate?: string
  status: string
  loginUsername?: string
}

// ── Lookups ────────────────────────────────────────────────────────────────────

const STATUS_DEFS = [
  { value: 'Potential', label: 'Tiềm năng',       color: 'blue',    borderColor: '#0ea5e9', bg: '#e0f2fe', desc: 'Khách hàng mới tiếp cận' },
  { value: 'Active',    label: 'Đang hợp tác',    color: 'success', borderColor: '#10b981', bg: '#d1fae5', desc: 'Có hợp đồng đang hiệu lực' },
  { value: 'Inactive',  label: 'Tạm ngưng',       color: 'warning', borderColor: '#f59e0b', bg: '#fef3c7', desc: 'Ngưng giao dịch tạm thời' },
  { value: 'Lost',      label: 'Đã hủy hợp tác', color: 'error',   borderColor: '#ef4444', bg: '#fee2e2', desc: 'Thất bại, ngưng hợp tác' },
]

const SOURCE_OPTIONS = [
  { value: 'WEBSITE',   label: 'Website doanh nghiệp' },
  { value: 'SOCIAL',    label: 'Mạng xã hội' },
  { value: 'REFERRAL',  label: 'Khách hàng giới thiệu' },
  { value: 'EVENT',     label: 'Sự kiện / Hội chợ' },
  { value: 'COLD_CALL', label: 'Cold Calling / Telesale' },
  { value: 'OTHER',     label: 'Nguồn khác' },
]

function getStatusTag(status: string) {
  const s = STATUS_DEFS.find(x => x.value === status)
  return <Tag color={s?.color ?? 'default'}>{s?.label ?? status}</Tag>
}

// ── Vietnamese fix ─────────────────────────────────────────────────────────────
function fixViet(str?: string | null): string {
  if (!str) return ''
  try {
    const bytes = Uint8Array.from(str.split('').map(c => c.charCodeAt(0)))
    const decoded = new TextDecoder('utf-8').decode(bytes)
    return decoded.includes('�') ? str : decoded
  } catch { return str }
}

// ── Main Component ─────────────────────────────────────────────────────────────

export default function CustomerListPage() {
  const queryClient = useQueryClient()
  const [form] = Form.useForm()
  const [accountForm] = Form.useForm()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  const [activeTab, setActiveTab]   = useState('list')
  const [search, setSearch]         = useState('')
  const [statusFilter, setStatusFilter]   = useState<string | undefined>()
  const [sourceFilter, setSourceFilter]   = useState<string | undefined>()
  const [showAdvanced, setShowAdvanced]   = useState(false)
  const [page, setPage]             = useState(1)
  const [pageSize, setPageSize]     = useState(20)
  const [upsertOpen, setUpsertOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detailId, setDetailId]     = useState<number | null>(null)
  const [tourOpen, setTourOpen]     = useState(false)

  const [accountModalOpen, setAccountModalOpen] = useState(false)
  const [accountCustomer, setAccountCustomer]   = useState<{ id: number; name: string; username?: string } | null>(null)

  useEffect(() => {
    if (!localStorage.getItem('biz-crm-tour-done')) {
      const t = setTimeout(() => setTourOpen(true), 800)
      return () => clearTimeout(t)
    }
  }, [])

  // ── Queries ────────────────────────────────────────────────────────────────

  const { data: listData, isLoading, refetch } = useQuery({
    queryKey: ['customers', search, statusFilter, sourceFilter, page, pageSize],
    queryFn: () => api.get('/customers', {
      params: { search: search || undefined, status: statusFilter || undefined, source: sourceFilter || undefined, page, pageSize },
    }).then(r => r.data as { total: number; page: number; pageSize: number; items: Customer[] }),
  })

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['customer-detail', detailId],
    queryFn: () => api.get(`/customers/${detailId}`).then(r => r.data as Customer & { contacts: unknown[]; activities: unknown[] }),
    enabled: !!detailId,
  })

  // ── Mutations ──────────────────────────────────────────────────────────────

  const upsertMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      selectedId
        ? api.put(`/customers/${selectedId}`, values)
        : api.post('/customers', values),
    onSuccess: () => {
      message.success(selectedId ? 'Cập nhật khách hàng thành công!' : 'Tạo mới khách hàng thành công!')
      setUpsertOpen(false); form.resetFields(); setSelectedId(null)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Đã xảy ra lỗi.'),
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.patch(`/customers/${id}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/customers/${id}`),
    onSuccess: () => {
      message.success('Xóa khách hàng thành công!')
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: () => message.error('Không thể xóa khách hàng này.'),
  })

  const upsertAccountMutation = useMutation({
    mutationFn: ({ id, username, password }: { id: number; username: string; password: string }) =>
      api.post(`/customers/${id}/account`, { username, password }).then(r => r.data),
    onSuccess: () => {
      message.success('Lưu tài khoản thành công')
      setAccountModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err?.response?.data?.message ?? 'Lỗi khi lưu tài khoản'),
  })

  const deleteAccountMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/customers/${id}/account`),
    onSuccess: () => {
      message.success('Đã xóa tài khoản')
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: () => message.error('Lỗi khi xóa tài khoản'),
  })

  // ── Handlers ──────────────────────────────────────────────────────────────

  function openEdit(record: Customer) {
    setSelectedId(record.id)
    form.setFieldsValue({
      code:          record.code,
      name:          record.name,
      isCompany:     record.isCompany ?? false,
      status:        record.status,
      phone:         record.phone,
      phone2:        record.phone2,
      email:         record.email,
      address:       record.address,
      taxCode:       record.taxCode,
      representative: record.representative,
      industry:      record.industry,
      source:        record.source,
      contactName:   record.contactName,
      contactPhone:  record.contactPhone,
      contactEmail:  record.contactEmail,
      note:          record.note,
    })
    setUpsertOpen(true)
  }

  function openCreate() {
    setSelectedId(null); form.resetFields()
    form.setFieldsValue({ status: 'Potential' })
    setUpsertOpen(true)
  }

  function openDetail(id: number) { setDetailId(id); setDetailOpen(true) }

  function openAccountModal(record: Customer) {
    setAccountCustomer({ id: record.id, name: record.name, username: record.loginUsername })
    accountForm.setFieldsValue({ username: record.loginUsername ?? '', password: '' })
    setAccountModalOpen(true)
  }

  function confirmDelete(id: number) {
    Modal.confirm({
      title: 'Xác nhận xóa',
      content: 'Bạn có chắc muốn xóa khách hàng này? Hành động không thể hoàn tác.',
      okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
      onOk: () => deleteMutation.mutateAsync(id),
    })
  }

  const handleDragStart = (e: React.DragEvent, id: number) => e.dataTransfer.setData('cid', String(id))
  const handleDrop = (e: React.DragEvent, newStatus: string) => {
    e.preventDefault()
    const id = Number(e.dataTransfer.getData('cid'))
    if (id) updateStatusMutation.mutate({ id, status: newStatus })
  }

  const activeFilterCount = [sourceFilter].filter(Boolean).length

  // ── Table columns ──────────────────────────────────────────────────────────

  const columns = [
    {
      title: '', key: 'av', width: 48,
      render: (_: unknown, r: Customer) => {
        const name   = fixViet(r.name)
        const init   = name.trim().split(/\s+/).slice(-2).map(w => w[0]).join('').toUpperCase() || '?'
        const colors = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444']
        return (
          <div style={{ width: 36, height: 36, borderRadius: '50%', background: colors[r.id % colors.length],
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
            onClick={() => openDetail(r.id)}>
            {init}
          </div>
        )
      },
    },
    {
      title: 'Mã KH', dataIndex: 'code', width: 110,
      render: (v: string, r: Customer) => (
        <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, color: '#0ea5e9' }}
          onClick={() => openDetail(r.id)}>
          {v || `KH-${r.id}`}
        </Button>
      ),
    },
    {
      title: 'Tên khách hàng', dataIndex: 'name',
      render: (v: string) => <Text strong style={{ color: '#0f172a' }}>{fixViet(v)}</Text>,
    },
    {
      title: 'Điện thoại', dataIndex: 'phone', width: 130,
      render: (v?: string) => v
        ? <Space size={4}><PhoneOutlined style={{ color: '#0ea5e9' }} /><span>{v}</span></Space>
        : <Text style={{ color: '#e2e8f0' }}>–</Text>,
    },
    {
      title: 'Email', dataIndex: 'email',
      render: (v?: string) => v
        ? <Space size={4}><MailOutlined style={{ color: '#8b5cf6' }} />{v}</Space>
        : <Text style={{ color: '#e2e8f0' }}>–</Text>,
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 140,
      render: (v: string) => getStatusTag(v),
    },
    {
      title: 'Tài khoản', key: 'acc', width: 150,
      render: (_: unknown, r: Customer) => r.loginUsername ? (
        <Space size={4}>
          <Tag color="green" icon={<KeyOutlined />} style={{ margin: 0 }}>{r.loginUsername}</Tag>
          <Tooltip title="Đổi mật khẩu">
            <Button size="small" type="text" icon={<EditOutlined />} style={{ color: '#8b5cf6' }}
              onClick={() => openAccountModal(r)} />
          </Tooltip>
          <Tooltip title="Xóa tài khoản">
            <Button size="small" type="text" danger icon={<UserDeleteOutlined />}
              onClick={() => Modal.confirm({
                title: 'Xóa tài khoản?',
                content: `Xóa tài khoản "${r.loginUsername}" của ${r.name}?`,
                okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
                onOk: () => deleteAccountMutation.mutate(r.id),
              })} />
          </Tooltip>
        </Space>
      ) : (
        <Tooltip title="Tạo tài khoản đăng nhập Portal">
          <Button size="small" icon={<UserAddOutlined />} onClick={() => openAccountModal(r)}>Tạo TK</Button>
        </Tooltip>
      ),
    },
    {
      title: 'Hành động', key: 'action', width: 100, align: 'right' as const,
      render: (_: unknown, r: Customer) => (
        <Space size={4}>
          <Tooltip title="Xem chi tiết">
            <Button size="small" type="text" icon={<InfoCircleOutlined />} style={{ color: '#0ea5e9' }}
              onClick={() => openDetail(r.id)} />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button size="small" type="text" icon={<EditOutlined />} style={{ color: '#8b5cf6' }}
              onClick={() => openEdit(r)} />
          </Tooltip>
          <Tooltip title="Xóa">
            <Button size="small" type="text" danger icon={<DeleteOutlined />}
              onClick={() => confirmDelete(r.id)} />
          </Tooltip>
        </Space>
      ),
    },
  ]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quản lý khách hàng (CRM)"
        breadcrumbs={[{ title: 'Khách hàng' }]}
        actions={
          <Space>
            <Button icon={<QuestionCircleOutlined />} onClick={() => setTourOpen(true)} />
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Thêm khách hàng
            </Button>
          </Space>
        }
      />

      {/* Filter bar */}
      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap>
          <Input
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            placeholder="Mã, tên, SĐT, email..."
            value={search} onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear style={{ width: 260 }}
          />
          <Select style={{ width: 160 }} placeholder="Trạng thái" value={statusFilter}
            onChange={v => { setStatusFilter(v); setPage(1) }} allowClear
            options={STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))}
          />
          <Button icon={<FilterOutlined />} onClick={() => setShowAdvanced(v => !v)}
            type={showAdvanced || activeFilterCount > 0 ? 'primary' : 'default'}
            ghost={showAdvanced || activeFilterCount > 0}>
            Nâng cao {activeFilterCount > 0 && `(${activeFilterCount})`}
          </Button>
          {(search || statusFilter || sourceFilter) && (
            <Button icon={<ClearOutlined />} onClick={() => { setSearch(''); setStatusFilter(undefined); setSourceFilter(undefined); setPage(1) }}>
              Xóa bộ lọc
            </Button>
          )}
          <Tooltip title="Tải lại dữ liệu">
            <Button icon={<InteractionOutlined />} onClick={() => refetch()} />
          </Tooltip>
        </Space>
        {showAdvanced && (
          <Card size="small" style={{ marginTop: 8, background: '#fafafa' }} styles={{ body: { padding: '12px 16px' } }}>
            <Row gutter={[12, 0]}>
              <Col span={10}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Nguồn khách hàng</div>
                <Select style={{ width: '100%' }} placeholder="Tất cả nguồn" value={sourceFilter}
                  onChange={v => { setSourceFilter(v); setPage(1) }} allowClear options={SOURCE_OPTIONS} />
              </Col>
            </Row>
          </Card>
        )}
      </Card>

      {/* Stats */}
      <Row gutter={[12, 12]}>
        {[
          { label: 'Tổng khách hàng', value: listData?.total ?? 0,                                              color: '#0ea5e9', bg: '#e0f2fe' },
          { label: 'Đang hợp tác',    value: listData?.items.filter(c => c.status === 'Active').length ?? 0,    color: '#10b981', bg: '#d1fae5' },
          { label: 'Tiềm năng',       value: listData?.items.filter(c => c.status === 'Potential').length ?? 0, color: '#8b5cf6', bg: '#ede9fe' },
          { label: 'Tạm ngưng/Hủy',  value: listData?.items.filter(c => c.status === 'Inactive' || c.status === 'Lost').length ?? 0, color: '#f59e0b', bg: '#fef3c7' },
        ].map(s => (
          <Col xs={12} sm={6} key={s.label}>
            <Card bordered={false}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: s.bg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: s.color }} />
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{s.label}</div>
                </div>
              </div>
            </Card>
          </Col>
        ))}
      </Row>

      {/* List / Kanban */}
      <Tabs activeKey={activeTab} onChange={setActiveTab} type="card"
        tabBarExtraContent={<Tag color="blue" style={{ borderRadius: 20, fontWeight: 600 }}>Tổng: {listData?.total ?? 0}</Tag>}
        items={[
          {
            key: 'list',
            label: <span><UnorderedListOutlined />Dạng danh sách</span>,
            children: (
              <Card variant="borderless" styles={{ body: { padding: isMobile ? 12 : 0 } }}>
                {isMobile ? (
                  <div>
                    {isLoading ? <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
                      : (listData?.items ?? []).length === 0
                        ? <Empty description="Không có khách hàng nào" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                        : (listData?.items ?? []).map(c => (
                          <Card key={c.id} size="small" hoverable style={{ marginBottom: 10 }}
                            styles={{ body: { padding: '12px 14px' } }}
                            onClick={() => openDetail(c.id)}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <div>
                                <Text strong>{fixViet(c.name)}</Text>
                                <div style={{ fontSize: 11, color: '#94a3b8' }}>{c.code}</div>
                              </div>
                              {getStatusTag(c.status)}
                            </div>
                            {c.phone && <div style={{ fontSize: 12, marginTop: 6 }}><PhoneOutlined style={{ marginRight: 4 }} />{c.phone}</div>}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }} onClick={e => e.stopPropagation()}>
                              <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(c)}>Sửa</Button>
                            </div>
                          </Card>
                        ))
                    }
                  </div>
                ) : (
                  <Table
                    columns={columns} dataSource={listData?.items ?? []}
                    loading={isLoading} rowKey="id" size="middle" scroll={{ x: 1000 }}
                    pagination={{
                      current: page, pageSize, total: listData?.total ?? 0,
                      showSizeChanger: true, pageSizeOptions: ['10', '20', '50'],
                      onChange: (p, ps) => { setPage(p); setPageSize(ps) },
                      showTotal: t => `Tổng cộng ${t} khách hàng`,
                    }}
                  />
                )}
              </Card>
            ),
          },
          {
            key: 'kanban',
            label: <span><AppstoreOutlined />Phễu Kanban</span>,
            children: (
              <Row gutter={[12, 12]} style={{ overflowX: 'auto', flexWrap: 'nowrap', minHeight: 'calc(100vh - 320px)' }}>
                {STATUS_DEFS.map(col => {
                  const colItems = listData?.items.filter(c => c.status === col.value) ?? []
                  return (
                    <Col key={col.value} style={{ minWidth: 280, flex: 1 }}
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => handleDrop(e, col.value)}>
                      <div style={{ background: '#f5f5f5', borderRadius: 8, padding: 12, borderTop: `4px solid ${col.borderColor}`, height: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                          <div>
                            <Text strong>{col.label}</Text>
                            <div style={{ fontSize: 11, color: '#8c8c8c' }}>{col.desc}</div>
                          </div>
                          <Badge count={colItems.length} showZero color="#bfbfbf" />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {colItems.length === 0
                            ? <div style={{ padding: '24px 0', textAlign: 'center', background: '#fafafa', borderRadius: 6, border: '1px dashed #e8e8e8' }}>
                                <Text type="secondary" style={{ fontSize: 12 }}>Kéo thả vào đây</Text>
                              </div>
                            : colItems.map(cust => (
                              <Card key={cust.id} size="small" variant="borderless" hoverable draggable
                                onDragStart={e => handleDragStart(e, cust.id)}
                                styles={{ body: { padding: 10 } }}
                                style={{ cursor: 'grab', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', borderRadius: 6 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                  <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, color: '#0ea5e9' }}
                                    onClick={() => openDetail(cust.id)}>
                                    {cust.code || `KH-${cust.id}`}
                                  </Button>
                                  <Dropdown trigger={['click']} menu={{ items: [
                                    { key: 'view',   label: 'Xem chi tiết', icon: <InfoCircleOutlined />, onClick: () => openDetail(cust.id) },
                                    { key: 'edit',   label: 'Sửa',          icon: <EditOutlined />,       onClick: () => openEdit(cust) },
                                    { key: 'del',    label: 'Xóa', danger: true, icon: <DeleteOutlined />, onClick: () => confirmDelete(cust.id) },
                                  ]}}>
                                    <Button size="small" type="text" icon={<EllipsisOutlined />} />
                                  </Dropdown>
                                </div>
                                <Text strong style={{ fontSize: 13 }}>{fixViet(cust.name)}</Text>
                                <Divider style={{ margin: '6px 0' }} />
                                <div style={{ fontSize: 11, color: '#595959' }}>
                                  {cust.phone && <div><PhoneOutlined style={{ marginRight: 4 }} />{cust.phone}</div>}
                                  {cust.email && <div><MailOutlined  style={{ marginRight: 4 }} />{cust.email}</div>}
                                </div>
                              </Card>
                            ))
                          }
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

      {/* ── Add / Edit Modal ────────────────────────────────────────────────── */}
      <Modal
        title={selectedId ? 'Cập nhật thông tin khách hàng' : 'Thêm mới khách hàng'}
        open={upsertOpen}
        onCancel={() => setUpsertOpen(false)}
        onOk={() => form.submit()}
        width={720} okText="Lưu dữ liệu" cancelText="Hủy"
        confirmLoading={upsertMutation.isPending}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={values => upsertMutation.mutate(values)}
          initialValues={{ status: 'Potential', isCompany: false }} style={{ marginTop: 8 }}>

          {/* Loại & mã KH */}
          <Row gutter={16} align="middle" style={{ marginBottom: 4 }}>
            <Col span={12}>
              <Form.Item label="Loại khách hàng" name="isCompany" style={{ marginBottom: 0 }}>
                <Segmented
                  options={[{ label: 'Cá nhân', value: false }, { label: 'Công ty / Tổ chức', value: true }]}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Mã khách hàng" name="code" tooltip="Bỏ trống để tự sinh mã">
                <Input placeholder="KH-001" disabled={!!selectedId} />
              </Form.Item>
            </Col>
          </Row>

          {/* Tên & trạng thái */}
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item label="Tên khách hàng" name="name" rules={[{ required: true, message: 'Nhập tên khách hàng' }]}>
                <Input placeholder="Công ty TNHH... / Nguyễn Văn A" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                <Select options={STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))} />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientationMargin={0} plain style={{ fontSize: 12, color: '#8c8c8c', margin: '4px 0 12px' }}>Thông tin liên lạc</Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Điện thoại chính" name="phone">
                <Input placeholder="028.xxxx.xxxx" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Điện thoại phụ" name="phone2">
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
              <Form.Item label="Địa chỉ" name="address">
                <Input placeholder="Số 1, Đường Nguyễn Huệ..." />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientationMargin={0} plain style={{ fontSize: 12, color: '#8c8c8c', margin: '4px 0 12px' }}>Thông tin doanh nghiệp</Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Mã số thuế" name="taxCode">
                <Input placeholder="010xxxxxx" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Người đại diện pháp lý" name="representative">
                <Input placeholder="Nguyễn Văn A" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Ngành nghề" name="industry">
                <Input placeholder="Công nghệ thông tin, Thương mại..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Nguồn Lead" name="source">
                <Select placeholder="Chọn nguồn" allowClear options={SOURCE_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientationMargin={0} plain style={{ fontSize: 12, color: '#8c8c8c', margin: '4px 0 12px' }}>Người liên hệ</Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Tên người liên hệ" name="contactName">
                <Input placeholder="Nguyễn Thị B" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="SĐT người liên hệ" name="contactPhone">
                <Input placeholder="090.xxxx.xxx" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Email người liên hệ" name="contactEmail" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
                <Input placeholder="contact@doanhnghiep.com" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="Ghi chú" name="note">
            <TextArea rows={2} placeholder="Ghi chú thêm..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ── Detail Modal ────────────────────────────────────────────────────── */}
      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar style={{ backgroundColor: '#0ea5e9' }} icon={<TeamOutlined />} />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{fixViet(detailData?.name)}</div>
              <div style={{ fontSize: 12, color: '#94a3b8' }}>Mã KH: {detailData?.code}</div>
            </div>
          </div>
        }
        open={detailOpen}
        onCancel={() => { setDetailOpen(false); setDetailId(null) }}
        footer={<Button onClick={() => { setDetailOpen(false); setDetailId(null) }}>Đóng lại</Button>}
        width={700}
      >
        {detailLoading ? <div style={{ padding: 40, textAlign: 'center' }}><Spin size="large" /></div>
          : detailData && (
          <Row gutter={[8, 8]} style={{ fontSize: 13, marginTop: 8 }}>
            <Col span={8} style={{ color: '#8c8c8c' }}>Trạng thái:</Col>
            <Col span={16}>{getStatusTag(detailData.status)}</Col>
            <Col span={8} style={{ color: '#8c8c8c' }}>Nguồn Lead:</Col>
            <Col span={16}>{SOURCE_OPTIONS.find(o => o.value === detailData.source)?.label ?? detailData.source ?? '–'}</Col>
            <Divider style={{ margin: '6px 0' }} />
            <Col span={8} style={{ color: '#8c8c8c' }}>Điện thoại chính:</Col>
            <Col span={16}>{detailData.phone ?? '–'}</Col>
            <Col span={8} style={{ color: '#8c8c8c' }}>Điện thoại phụ:</Col>
            <Col span={16}>{detailData.phone2 ?? '–'}</Col>
            <Col span={8} style={{ color: '#8c8c8c' }}>Email:</Col>
            <Col span={16}>{detailData.email ?? '–'}</Col>
            <Col span={8} style={{ color: '#8c8c8c' }}>Địa chỉ:</Col>
            <Col span={16}>{detailData.address ?? '–'}</Col>
            <Divider style={{ margin: '6px 0' }} />
            <Col span={8} style={{ color: '#8c8c8c' }}>Mã số thuế:</Col>
            <Col span={16}>{detailData.taxCode ?? '–'}</Col>
            <Col span={8} style={{ color: '#8c8c8c' }}>Người đại diện:</Col>
            <Col span={16}>{detailData.representative ?? '–'}</Col>
            {(detailData.contactName || detailData.contactPhone || detailData.contactEmail) && (
              <>
                <Divider style={{ margin: '6px 0' }} />
                <Col span={8} style={{ color: '#8c8c8c' }}>Người liên hệ:</Col>
                <Col span={16}>{detailData.contactName ?? '–'}</Col>
                <Col span={8} style={{ color: '#8c8c8c' }}>SĐT liên hệ:</Col>
                <Col span={16}>{detailData.contactPhone ?? '–'}</Col>
                <Col span={8} style={{ color: '#8c8c8c' }}>Email liên hệ:</Col>
                <Col span={16}>{detailData.contactEmail ?? '–'}</Col>
              </>
            )}
            {detailData.note && (
              <>
                <Divider style={{ margin: '6px 0' }} />
                <Col span={24}>
                  <Paragraph style={{ padding: '8px 12px', background: '#fffbe6', borderRadius: 4, fontSize: 13, borderLeft: '3px solid #ffe58f', margin: 0 }}>
                    {detailData.note}
                  </Paragraph>
                </Col>
              </>
            )}
          </Row>
        )}
      </Modal>

      {/* ── Account Modal ───────────────────────────────────────────────────── */}
      <Modal
        title={accountCustomer?.username ? `Đổi mật khẩu — ${accountCustomer.name}` : `Tạo tài khoản — ${accountCustomer?.name}`}
        open={accountModalOpen}
        onCancel={() => setAccountModalOpen(false)}
        onOk={() => accountForm.submit()}
        okText="Lưu" cancelText="Hủy"
        confirmLoading={upsertAccountMutation.isPending}
        destroyOnClose
      >
        <Form form={accountForm} layout="vertical"
          onFinish={values => {
            if (!accountCustomer) return
            const username = accountCustomer.username ?? values.username
            upsertAccountMutation.mutate({ id: accountCustomer.id, username, password: values.password })
          }}>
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
            <Input.Password placeholder="Nhập mật khẩu" autoFocus={!!accountCustomer?.username} />
          </Form.Item>
        </Form>
      </Modal>

      <Tour open={tourOpen} onClose={() => { setTourOpen(false); localStorage.setItem('biz-crm-tour-done', 'true') }}
        steps={[
          { title: 'Chào mừng CRM!', description: 'Quản lý khách hàng chuyên nghiệp.', target: null },
          { title: 'Thêm khách hàng', description: 'Bấm nút này để tạo khách hàng mới.', target: () => document.querySelector('.ant-btn-primary') as HTMLElement },
        ]}
      />
    </div>
  )
}
