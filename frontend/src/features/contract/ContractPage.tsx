import { useState } from 'react'
import {
  Alert, Badge, Button, Card, Col, DatePicker, Descriptions, Drawer,
  Form, Grid, Input, InputNumber, Modal, Popconfirm, Row, Select, Space,
  Spin, Statistic, Table, Tag, Tooltip, Typography,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  ClearOutlined, DeleteOutlined, EditOutlined, EyeOutlined, FilterOutlined,
  FileTextOutlined, PlusCircleOutlined, SearchOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import { fmtVnd } from '../../lib/format'

const { Text } = Typography
const { RangePicker } = DatePicker
const { useBreakpoint } = Grid

type ContractStatus = 'Draft' | 'Active' | 'Expired' | 'Cancelled'

// Contract types từ AppClean: trả về distinct ContactTypeID
interface ContractType { id: string; name: string }

// Customer từ legacy TCustomer (id là number — CustomerID long)
interface CustomerOption { id: number; name: string; code: string }

interface Contract {
  id: string           // ContractID.toString()
  code: string
  name?: string        // Domain field dùng làm tên HĐ
  customerId: string   // CustomerID.toString()
  customerName: string
  contractTypeId?: string
  contractTypeName?: string
  startDate?: string
  endDate?: string
  value: number
  taxRate?: number
  taxAmount?: number
  totalValue: number
  currency?: string
  status: ContractStatus
  signedDate?: string
  note?: string
  createdAt?: string
}

const STATUS_CONFIG: Record<ContractStatus, { label: string; color: string }> = {
  Draft:     { label: 'Nháp',          color: 'default' },
  Active:    { label: 'Đang hiệu lực', color: 'green'   },
  Expired:   { label: 'Hết hạn',       color: 'orange'  },
  Cancelled: { label: 'Đã hủy',        color: 'red'     },
}
const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([value, { label }]) => ({ value, label }))

function fmtDate(v?: string) { return v ? dayjs(v).format('DD/MM/YYYY') : '—' }

function isExpiringSoon(endDate?: string) {
  if (!endDate) return false
  return dayjs(endDate).diff(dayjs(), 'day') <= 30 && dayjs(endDate).isAfter(dayjs())
}

// ── Vietnamese fix ─────────────────────────────────────────────────────────────
function fixViet(s?: string | null) {
  if (!s) return ''
  try {
    const b = Uint8Array.from(s.split('').map(c => c.charCodeAt(0)))
    const d = new TextDecoder('utf-8').decode(b)
    return d.includes('�') ? s : d
  } catch { return s }
}

export default function ContractPage() {
  const queryClient = useQueryClient()

  const [search, setSearch]                 = useState('')
  const [filterStatus, setFilterStatus]     = useState<string | undefined>()
  const [filterCustomer, setFilterCustomer] = useState<string | undefined>()
  const [startRange, setStartRange]         = useState<[string, string] | undefined>()
  const [endRange, setEndRange]             = useState<[string, string] | undefined>()
  const [showAdvanced, setShowAdvanced]     = useState(false)
  const [page, setPage]                     = useState(1)
  const [pageSize, setPageSize]             = useState(20)
  const [modalOpen, setModalOpen]           = useState(false)
  const [editing, setEditing]               = useState<Contract | null>(null)
  const [viewing, setViewing]               = useState<Contract | null>(null)
  const [form]                              = Form.useForm()
  const screens                             = useBreakpoint()
  const isMobile                            = !screens.md

  // ── Queries ────────────────────────────────────────────────────────────────

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['contracts', { search, filterStatus, filterCustomer, startRange, endRange, page, pageSize }],
    queryFn: () => api.get('/contracts', {
      params: {
        search:     search || undefined,
        status:     filterStatus,
        customerId: filterCustomer,
        startFrom:  startRange?.[0],
        startTo:    startRange?.[1],
        endFrom:    endRange?.[0],
        endTo:      endRange?.[1],
        page, pageSize,
      },
    }).then(r => r.data as { total: number; items: Contract[] }),
  })

  const { data: contractTypes = [] } = useQuery({
    queryKey: ['contract-types'],
    queryFn: () => api.get('/contracts/types').then(r => r.data as ContractType[]),
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => api.get('/customers', { params: { pageSize: 300 } })
      .then(r => (r.data.items ?? []) as CustomerOption[]),
  })

  // ── Stats ──────────────────────────────────────────────────────────────────

  const activeContracts  = (data?.items ?? []).filter(c => c.status === 'Active')
  const totalActiveValue = activeContracts.reduce((s, c) => s + (c.totalValue ?? c.value ?? 0), 0)
  const expiringSoon     = activeContracts.filter(c => isExpiringSoon(c.endDate)).length

  // ── Mutations ──────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const payload = {
        ...values,
        // Convert customer ID number → string for DTO
        customerId: String(values.customerId ?? ''),
        startDate: (values.startDate as dayjs.Dayjs).toISOString(),
        endDate:   (values.endDate   as dayjs.Dayjs).toISOString(),
        signedDate: values.signedDate ? (values.signedDate as dayjs.Dayjs).toISOString() : undefined,
      }
      return editing
        ? api.put(`/contracts/${Number(editing.id)}`, payload)
        : api.post('/contracts', payload)
    },
    onSuccess: async () => {
      Modal.success({ content: editing ? 'Đã cập nhật hợp đồng' : 'Đã tạo hợp đồng mới' })
      setModalOpen(false); setEditing(null); form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['contracts'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      Modal.error({ content: err?.response?.data?.message ?? 'Lưu thất bại' }),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/contracts/${Number(id)}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/contracts/${Number(id)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })

  // ── Helpers ────────────────────────────────────────────────────────────────

  function openCreate() {
    setEditing(null); form.resetFields()
    form.setFieldsValue({ status: 'Draft', taxRate: 10 })
    setModalOpen(true)
  }

  function openEdit(r: Contract) {
    setEditing(r)
    form.setFieldsValue({
      ...r,
      // customer Select expects number value
      customerId: Number(r.customerId),
      startDate:  r.startDate  ? dayjs(r.startDate)  : undefined,
      endDate:    r.endDate    ? dayjs(r.endDate)     : undefined,
      signedDate: r.signedDate ? dayjs(r.signedDate)  : undefined,
    })
    setModalOpen(true)
  }

  function resetFilters() {
    setSearch(''); setFilterStatus(undefined); setFilterCustomer(undefined)
    setStartRange(undefined); setEndRange(undefined); setPage(1)
  }

  const activeFilterCount = [filterCustomer, startRange, endRange].filter(Boolean).length

  function handleTableChange(p: TablePaginationConfig) {
    setPage(p.current ?? 1); setPageSize(p.pageSize ?? 20)
  }

  // ── Mobile card ────────────────────────────────────────────────────────────

  function renderCard(r: Contract) {
    const cfg = STATUS_CONFIG[r.status] ?? { label: r.status, color: 'default' }
    return (
      <Card key={r.id} size="small" style={{ marginBottom: 10 }} styles={{ body: { padding: '12px 14px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <Text strong style={{ color: '#1677ff', cursor: 'pointer' }} onClick={() => setViewing(r)}>
            {r.code}
          </Text>
          <Tag color={cfg.color}>{cfg.label}</Tag>
        </div>
        <Text strong>{fixViet(r.customerName)}</Text>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#595959', marginTop: 4, marginBottom: 10 }}>
          <Text strong style={{ color: '#52c41a' }}>{fmtVnd(r.totalValue ?? r.value ?? 0)}</Text>
          <span>{fmtDate(r.startDate)} → {fmtDate(r.endDate)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button size="small" icon={<EyeOutlined />} onClick={() => setViewing(r)}>Xem</Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Sửa</Button>
        </div>
      </Card>
    )
  }

  // ── Columns ────────────────────────────────────────────────────────────────

  const columns: ColumnsType<Contract> = [
    {
      title: 'STT', width: 56, align: 'center',
      render: (_v, _r, i) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Mã / Tên hợp đồng',
      render: (_v, r) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ color: '#1677ff', cursor: 'pointer' }} onClick={() => setViewing(r)}>{r.code}</Text>
          {r.name && <Text type="secondary" style={{ fontSize: 12 }}>{r.name}</Text>}
        </Space>
      ),
    },
    {
      title: 'Khách hàng', dataIndex: 'customerName',
      render: (v: string) => <Text>{fixViet(v)}</Text>,
    },
    {
      title: 'Hiệu lực', width: 180,
      render: (_v, r) => (
        <Space direction="vertical" size={0}>
          <Text style={{ fontSize: 12 }}>{fmtDate(r.startDate)} → {fmtDate(r.endDate)}</Text>
          {r.status === 'Active' && isExpiringSoon(r.endDate) && (
            <Tag color="warning" style={{ fontSize: 11 }}>Sắp hết hạn</Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Giá trị', width: 140, align: 'right',
      render: (_v, r) => (
        <Space direction="vertical" size={0} style={{ textAlign: 'right' }}>
          <Text strong>{fmtVnd(r.totalValue ?? r.value ?? 0)}</Text>
          {r.taxRate ? <Text type="secondary" style={{ fontSize: 11 }}>VAT {r.taxRate}%</Text> : null}
        </Space>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 150,
      render: (v: ContractStatus, r) => (
        <Select value={v} size="small" style={{ width: 140 }} options={STATUS_OPTIONS}
          onChange={status => statusMutation.mutate({ id: r.id, status })}
          onClick={e => e.stopPropagation()} />
      ),
    },
    {
      title: '', width: 90, align: 'right',
      render: (_v, r) => (
        <Space size={4}>
          <Tooltip title="Xem"><Button size="small" type="text" icon={<EyeOutlined />} onClick={() => setViewing(r)} /></Tooltip>
          <Tooltip title="Sửa"><Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(r)} /></Tooltip>
          <Popconfirm title="Xóa hợp đồng này?" okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteMutation.mutate(r.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="Tổng hợp đồng" value={data?.total ?? 0}
              prefix={<FileTextOutlined />} valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="Đang hiệu lực" value={activeContracts.length}
              suffix={<Text type="secondary" style={{ fontSize: 12 }}>/ {fmtVnd(totalActiveValue)} VND</Text>}
              valueStyle={{ color: '#52c41a' }} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="Sắp hết hạn (≤30 ngày)" value={expiringSoon}
              valueStyle={{ color: expiringSoon > 0 ? '#fa8c16' : '#8c8c8c' }} />
          </Card>
        </Col>
      </Row>

      <PageHeader
        title="Quản lý Hợp đồng"
        actions={
          <Space>
            <Button icon={<SearchOutlined />} onClick={() => refetch()}>Làm mới</Button>
            <Button type="primary" icon={<PlusCircleOutlined />} onClick={openCreate}>Thêm hợp đồng</Button>
          </Space>
        }
      >
        <Space wrap size={8}>
          <Input.Search
            placeholder="Mã, tên HĐ, khách hàng..." allowClear value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            onSearch={() => setPage(1)} style={{ width: 240 }}
          />
          <Select placeholder="Trạng thái" allowClear value={filterStatus}
            options={STATUS_OPTIONS}
            onChange={v => { setFilterStatus(v); setPage(1) }}
            style={{ width: 160 }}
          />
          <Button icon={<FilterOutlined />} onClick={() => setShowAdvanced(v => !v)}
            type={showAdvanced || activeFilterCount > 0 ? 'primary' : 'default'}
            ghost={showAdvanced || activeFilterCount > 0}>
            Nâng cao {activeFilterCount > 0 && `(${activeFilterCount})`}
          </Button>
          {activeFilterCount > 0 && <Button icon={<ClearOutlined />} onClick={resetFilters}>Xóa bộ lọc</Button>}
        </Space>

        {showAdvanced && (
          <Card size="small" style={{ marginTop: 0, background: '#fafafa' }} styles={{ body: { padding: '12px 16px' } }}>
            <Row gutter={[12, 0]}>
              <Col span={7}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Khách hàng</div>
                <Select allowClear showSearch optionFilterProp="label"
                  placeholder="Tất cả khách hàng" value={filterCustomer}
                  options={customers.map(c => ({ value: String(c.id), label: fixViet(c.name) }))}
                  onChange={v => { setFilterCustomer(v); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngày bắt đầu</div>
                <RangePicker placeholder={['Từ', 'Đến']} format="DD/MM/YYYY"
                  onChange={(_d, str) => { setStartRange(str[0] && str[1] ? [str[0], str[1]] : undefined); setPage(1) }}
                  style={{ width: '100%' }} />
              </Col>
              <Col span={5}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngày kết thúc</div>
                <RangePicker placeholder={['Từ', 'Đến']} format="DD/MM/YYYY"
                  onChange={(_d, str) => { setEndRange(str[0] && str[1] ? [str[0], str[1]] : undefined); setPage(1) }}
                  style={{ width: '100%' }} />
              </Col>
            </Row>
          </Card>
        )}
      </PageHeader>

      {expiringSoon > 0 && (
        <Alert type="warning" showIcon
          message={`Có ${expiringSoon} hợp đồng sắp hết hạn trong 30 ngày tới.`} />
      )}

      <Card styles={{ body: { padding: isMobile ? 12 : 0 } }}>
        {isLoading || deleteMutation.isPending
          ? <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
          : isMobile
            ? (data?.items ?? []).length === 0
                ? <div style={{ padding: 40, textAlign: 'center', color: '#8c8c8c' }}>Không có hợp đồng nào.</div>
                : <div>
                    {(data?.items ?? []).map(renderCard)}
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
                      <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</Button>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {(page-1)*pageSize+1}–{Math.min(page*pageSize, data?.total ?? 0)} / {data?.total ?? 0}
                      </Text>
                      <Button size="small" disabled={page*pageSize >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Sau →</Button>
                    </div>
                  </div>
            : <Table rowKey="id" columns={columns} dataSource={data?.items ?? []}
                pagination={{ current: page, pageSize, total: data?.total ?? 0, showSizeChanger: true }}
                onChange={handleTableChange} scroll={{ x: 1050 }} />
        }
      </Card>

      {/* ── Add/Edit Modal ────────────────────────────────────────────────── */}
      <Modal
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null) }}
        title={editing ? `Sửa — ${editing.code}` : 'Thêm hợp đồng mới'}
        onOk={() => form.submit()}
        okText={editing ? 'Lưu thay đổi' : 'Tạo hợp đồng'}
        okButtonProps={{ loading: saveMutation.isPending }}
        cancelText="Hủy"
        width={720}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={v => saveMutation.mutate(v)} style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item label="Mã hợp đồng" name="code" rules={[{ required: true, message: 'Nhập mã HĐ' }]}>
                <Input placeholder="VD: HD-001" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={16}>
              <Form.Item label="Tên / Mô tả hợp đồng" name="name">
                <Input placeholder="Tên hoặc mô tả ngắn" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Khách hàng" name="customerId" rules={[{ required: true, message: 'Chọn khách hàng' }]}>
                <Select showSearch optionFilterProp="label" placeholder="Chọn khách hàng"
                  options={customers.map(c => ({ value: c.id, label: `${fixViet(c.name)} (${c.code ?? c.id})` }))} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Loại hợp đồng" name="contractTypeId">
                <Select allowClear placeholder="Chọn loại (tùy chọn)"
                  options={contractTypes.map(t => ({ value: t.id, label: t.name }))} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày bắt đầu" name="startDate" rules={[{ required: true, message: 'Chọn ngày bắt đầu' }]}>
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày kết thúc" name="endDate" rules={[{ required: true, message: 'Chọn ngày kết thúc' }]}>
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item label="Giá trị HĐ (VND)" name="value" rules={[{ required: true, message: 'Nhập giá trị' }]}>
                <InputNumber min={0} style={{ width: '100%' }}
                  formatter={v => v ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''}
                  parser={v => Number(v?.replace(/,/g, '') ?? 0) as 0}
                  placeholder="0" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item label="Thuế VAT (%)" name="taxRate">
                <InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="10" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item label="Trạng thái" name="status">
                <Select options={STATUS_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày ký" name="signedDate">
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Ghi chú" name="note">
            <Input.TextArea rows={3} placeholder="Ghi chú..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ── Detail Drawer ────────────────────────────────────────────────── */}
      <Drawer
        open={!!viewing} onClose={() => setViewing(null)}
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            <span>{viewing?.code}</span>
            {viewing && <Tag color={STATUS_CONFIG[viewing.status]?.color ?? 'default'}>{STATUS_CONFIG[viewing.status]?.label ?? viewing.status}</Tag>}
          </Space>
        }
        width={typeof window !== 'undefined' && window.innerWidth < 768 ? '100%' : 520}
        extra={<Button icon={<EditOutlined />} onClick={() => { setViewing(null); openEdit(viewing!) }}>Chỉnh sửa</Button>}
      >
        {viewing && (
          <Descriptions column={1} bordered size="small" labelStyle={{ width: 160 }}>
            <Descriptions.Item label="Mã hợp đồng">{viewing.code}</Descriptions.Item>
            <Descriptions.Item label="Tên hợp đồng">{viewing.name ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Khách hàng"><Text strong>{fixViet(viewing.customerName)}</Text></Descriptions.Item>
            <Descriptions.Item label="Ngày bắt đầu">{fmtDate(viewing.startDate)}</Descriptions.Item>
            <Descriptions.Item label="Ngày kết thúc">
              <Space>
                {fmtDate(viewing.endDate)}
                {viewing.status === 'Active' && isExpiringSoon(viewing.endDate) && <Badge status="warning" text="Sắp hết hạn" />}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="Giá trị HĐ"><Text strong style={{ color: '#1677ff' }}>{fmtVnd(viewing.value)} VND</Text></Descriptions.Item>
            {viewing.taxRate ? (
              <Descriptions.Item label="Thuế VAT">{viewing.taxRate}%</Descriptions.Item>
            ) : null}
            <Descriptions.Item label="Tổng giá trị">
              <Text strong style={{ fontSize: 16, color: '#52c41a' }}>{fmtVnd(viewing.totalValue ?? viewing.value ?? 0)} VND</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Ngày ký">{fmtDate(viewing.signedDate)}</Descriptions.Item>
            <Descriptions.Item label="Ghi chú">{viewing.note ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Ngày tạo">{fmtDate(viewing.createdAt)}</Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </div>
  )
}
