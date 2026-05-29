import { useState } from 'react'
import {
  Alert, Badge, Button, Card, Col, DatePicker, Descriptions, Drawer,
  Form, Grid, Image, Input, InputNumber, Modal, Popconfirm, Row, Select, Space,
  Spin, Statistic, Table, Tag, Tooltip, Typography,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  ClearOutlined, DeleteOutlined, EditOutlined, EyeOutlined, FilterOutlined,
  FileTextOutlined, PlusCircleOutlined, SafetyCertificateOutlined, SearchOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import { fmtVnd } from '../../lib/format'
import SignatureModal from './SignatureModal'

const { Text } = Typography
const { RangePicker } = DatePicker
const { useBreakpoint } = Grid

type ContractStatus = 'Draft' | 'Active' | 'Expired' | 'Cancelled'

interface ContractType { id: number; name: string }
interface CustomerOption { id: number; name: string; code: string }

interface Contract {
  id: number
  code: string
  name?: string
  customerId: number
  customerName: string
  contractTypeId?: number
  contractTypeName?: string
  startDate: string
  endDate: string
  value?: number
  taxRate?: number
  taxAmount?: number
  totalValue: number
  currency?: string
  status: ContractStatus
  signedBy?: string
  signedDate?: string
  signatureUrl?: string
  note?: string
  createdAt?: string
  modifiedAt?: string
}

const STATUS_CONFIG: Record<ContractStatus, { label: string; color: string }> = {
  Draft:     { label: 'Nháp',             color: 'default' },
  Active:    { label: 'Đang hiệu lực',    color: 'green'   },
  Expired:   { label: 'Hết hạn',          color: 'orange'  },
  Cancelled: { label: 'Đã hủy',           color: 'red'     },
}

const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([value, { label }]) => ({ value, label }))

function fmtDate(v?: string) {
  if (!v) return '—'
  return dayjs(v).format('DD/MM/YYYY')
}

function isExpiringSoon(endDate: string) {
  return dayjs(endDate).diff(dayjs(), 'day') <= 30 && dayjs(endDate).isAfter(dayjs())
}

export default function ContractPage() {
  const queryClient = useQueryClient()

  const [search, setSearch]               = useState('')
  const [filterStatus, setFilterStatus]   = useState<string | undefined>()
  const [filterCustomer, setFilterCustomer] = useState<string | undefined>()
  const [filterType, setFilterType]       = useState<string | undefined>()
  const [startRange, setStartRange]       = useState<[string, string] | undefined>()
  const [endRange, setEndRange]           = useState<[string, string] | undefined>()
  const [showAdvanced, setShowAdvanced]   = useState(false)
  const [page, setPage]                   = useState(1)
  const [pageSize, setPageSize]           = useState(20)
  const [modalOpen, setModalOpen]         = useState(false)
  const [editing, setEditing]             = useState<Contract | null>(null)
  const [viewing, setViewing]             = useState<Contract | null>(null)
  const [sigTarget, setSigTarget]         = useState<Contract | null>(null)
  const [form]                            = Form.useForm()
  const screens                           = useBreakpoint()
  const isMobile                          = !screens.md

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['contracts', { search, filterStatus, filterCustomer, filterType, startRange, endRange, page, pageSize }],
    queryFn: () => api.get('/contracts', {
      params: {
        search:      search || undefined,
        status:      filterStatus,
        customerId:  filterCustomer,
        contractTypeId: filterType,
        startFrom:   startRange?.[0],
        startTo:     startRange?.[1],
        endFrom:     endRange?.[0],
        endTo:       endRange?.[1],
        page,
        pageSize,
      },
    }).then(r => r.data as { total: number; items: Contract[] }),
  })

  const { data: contractTypes } = useQuery({
    queryKey: ['contract-types'],
    queryFn: () => api.get('/contracts/types').then(r => r.data as ContractType[]),
  })

  const { data: customers } = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => api.get('/customers', { params: { pageSize: 200 } })
      .then(r => (r.data.items ?? []) as CustomerOption[]),
  })

  // ── Summary stats ──────────────────────────────────────────────────────────

  const activeContracts = (data?.items ?? []).filter(c => c.status === 'Active')
  const totalActiveValue = activeContracts.reduce((sum, c) => sum + (c.totalValue ?? c.value ?? 0), 0)
  const expiringSoon = activeContracts.filter(c => isExpiringSoon(c.endDate)).length

  // ── Mutations ──────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const payload = {
        ...values,
        startDate: (values.startDate as dayjs.Dayjs).toISOString(),
        endDate:   (values.endDate as dayjs.Dayjs).toISOString(),
        signedDate: values.signedDate ? (values.signedDate as dayjs.Dayjs).toISOString() : undefined,
      }
      return editing
        ? api.put(`/contracts/${editing.id}`, payload)
        : api.post('/contracts', payload)
    },
    onSuccess: async () => {
      Modal.success({ content: editing ? 'Đã cập nhật hợp đồng' : 'Đã tạo hợp đồng mới' })
      setModalOpen(false)
      setEditing(null)
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['contracts'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      Modal.error({ content: err?.response?.data?.message ?? 'Lưu thất bại' })
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.patch(`/contracts/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/contracts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })

  const signatureMutation = useMutation({
    mutationFn: ({ id, ...body }: { id: number; base64Image: string; signedBy: string; signedDate: string }) =>
      api.post(`/contracts/${id}/signature`, body).then(r => r.data),
    onSuccess: () => {
      Modal.success({ content: 'Đã lưu chữ ký thành công! Hợp đồng chuyển sang trạng thái Đang hiệu lực.' })
      setSigTarget(null)
      queryClient.invalidateQueries({ queryKey: ['contracts'] })
    },
    onError: () => Modal.error({ content: 'Lưu chữ ký thất bại' }),
  })

  const clearSignatureMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/contracts/${id}/signature`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })

  // ── Helpers ────────────────────────────────────────────────────────────────

  function openCreate() {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 'Draft', currency: 'VND', taxRate: 10 })
    setModalOpen(true)
  }

  function openEdit(record: Contract) {
    setEditing(record)
    form.setFieldsValue({
      ...record,
      startDate:  dayjs(record.startDate),
      endDate:    dayjs(record.endDate),
      signedDate: record.signedDate ? dayjs(record.signedDate) : undefined,
    })
    setModalOpen(true)
  }

  const activeFilterCount = [filterCustomer, filterType, startRange, endRange].filter(Boolean).length

  function resetFilters() {
    setSearch('')
    setFilterStatus(undefined)
    setFilterCustomer(undefined)
    setFilterType(undefined)
    setStartRange(undefined)
    setEndRange(undefined)
    setPage(1)
  }

  function handleTableChange(pagination: TablePaginationConfig) {
    setPage(pagination.current ?? 1)
    setPageSize(pagination.pageSize ?? 20)
  }

  // ── Mobile card ────────────────────────────────────────────────────────────

  function renderMobileCard(r: Contract) {
    const cfg = STATUS_CONFIG[r.status] ?? { label: r.status, color: 'default' }
    return (
      <Card key={r.id} size="small" style={{ marginBottom: 10 }}
        styles={{ body: { padding: '12px 14px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <div style={{ flex: 1 }}>
            <Text strong style={{ color: '#1677ff', cursor: 'pointer', fontSize: 14 }}
              onClick={() => setViewing(r)}>
              {r.code}
            </Text>
            {r.name && <div style={{ fontSize: 12, color: '#595959', marginTop: 2 }}>{r.name}</div>}
          </div>
          <Tag color={cfg.color}>{cfg.label}</Tag>
        </div>
        <div style={{ fontSize: 12, color: '#595959', marginBottom: 4 }}>
          <Text strong>{r.customerName}</Text>
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#595959', marginBottom: 10 }}>
          <Text strong style={{ color: '#52c41a' }}>{fmtVnd(r.totalValue ?? r.value ?? 0)}</Text>
          <span>{fmtDate(r.startDate)} → {fmtDate(r.endDate)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button size="small" icon={<EyeOutlined />} onClick={() => setViewing(r)}>Xem</Button>
          <Button size="small" icon={<SafetyCertificateOutlined />} onClick={() => setSigTarget(r)}>Ký số</Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>Sửa</Button>
        </div>
      </Card>
    )
  }

  // ── Table columns ──────────────────────────────────────────────────────────

  const columns: ColumnsType<Contract> = [
    {
      title: 'STT', width: 56, align: 'center',
      render: (_v, _r, i) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Mã / Tên hợp đồng',
      render: (_v, r) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ color: '#1677ff', cursor: 'pointer' }} onClick={() => setViewing(r)}>
            {r.code}
          </Text>
          {r.name && <Text type="secondary" style={{ fontSize: 12 }}>{r.name}</Text>}
        </Space>
      ),
    },
    {
      title: 'Khách hàng', dataIndex: 'customerName',
      render: v => <Text>{v}</Text>,
    },
    {
      title: 'Loại HĐ', dataIndex: 'contractTypeName', width: 140,
      render: v => <Tag>{v}</Tag>,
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
          {r.taxRate && <Text type="secondary" style={{ fontSize: 11 }}>VAT {r.taxRate}%</Text>}
        </Space>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 140,
      render: (v: ContractStatus, r) => (
        <Select
          value={v}
          size="small"
          style={{ width: 140 }}
          options={STATUS_OPTIONS}
          onChange={status => statusMutation.mutate({ id: r.id, status })}
          onClick={e => e.stopPropagation()}
        />
      ),
    },
    {
      title: '', width: 110, align: 'right',
      render: (_v, r) => (
        <Space size={4}>
          <Tooltip title="Xem">
            <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => setViewing(r)} />
          </Tooltip>
          <Tooltip title={r.signatureUrl ? 'Đã ký' : 'Ký số'}>
            <Button
              size="small" type="text"
              icon={<SafetyCertificateOutlined style={{ color: r.signatureUrl ? '#52c41a' : undefined }} />}
              onClick={() => setSigTarget(r)}
            />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEdit(r)} />
          </Tooltip>
          <Popconfirm
            title="Xóa hợp đồng này?"
            okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteMutation.mutate(r.id)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Summary cards */}
      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Tổng hợp đồng"
              value={data?.total ?? 0}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Đang hiệu lực"
              value={activeContracts.length}
              suffix={<Text type="secondary" style={{ fontSize: 13 }}>/ {fmtVnd(totalActiveValue)} VND</Text>}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Sắp hết hạn (≤30 ngày)"
              value={expiringSoon}
              valueStyle={{ color: expiringSoon > 0 ? '#fa8c16' : '#8c8c8c' }}
            />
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
        <Space wrap size={8} style={{ marginBottom: showAdvanced ? 8 : 0 }}>
          <Input.Search
            placeholder="Mã, tên HĐ, khách hàng..."
            allowClear
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            onSearch={() => setPage(1)}
            style={{ width: 240 }}
          />
          <Select
            placeholder="Trạng thái"
            allowClear
            value={filterStatus}
            options={STATUS_OPTIONS}
            onChange={v => { setFilterStatus(v); setPage(1) }}
            style={{ width: 160 }}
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
            <Button icon={<ClearOutlined />} onClick={resetFilters}>Xóa bộ lọc</Button>
          )}
        </Space>

        {showAdvanced && (
          <Card size="small" style={{ marginTop: 0, background: '#fafafa' }} styles={{ body: { padding: '12px 16px' } }}>
            <Row gutter={[12, 0]} align="bottom">
              <Col span={7}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Khách hàng</div>
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder="Tất cả khách hàng"
                  value={filterCustomer}
                  options={customers?.map(c => ({ value: c.id, label: c.name }))}
                  onChange={v => { setFilterCustomer(v); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Loại hợp đồng</div>
                <Select
                  allowClear
                  placeholder="Tất cả loại"
                  value={filterType}
                  options={contractTypes?.map(t => ({ value: t.id, label: t.name }))}
                  onChange={v => { setFilterType(v); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col span={6}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngày bắt đầu</div>
                <RangePicker
                  placeholder={['Từ ngày', 'Đến ngày']}
                  format="DD/MM/YYYY"
                  onChange={(_d, str) => {
                    setStartRange(str[0] && str[1] ? [str[0], str[1]] : undefined)
                    setPage(1)
                  }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col span={5}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngày kết thúc</div>
                <RangePicker
                  placeholder={['Từ ngày', 'Đến ngày']}
                  format="DD/MM/YYYY"
                  onChange={(_d, str) => {
                    setEndRange(str[0] && str[1] ? [str[0], str[1]] : undefined)
                    setPage(1)
                  }}
                  style={{ width: '100%' }}
                />
              </Col>
            </Row>
          </Card>
        )}
      </PageHeader>

      {expiringSoon > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Có ${expiringSoon} hợp đồng sắp hết hạn trong 30 ngày tới. Hãy kiểm tra và gia hạn kịp thời.`}
        />
      )}

      <Card styles={{ body: { padding: isMobile ? 12 : 0 } }}>
        {isLoading || deleteMutation.isPending ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
        ) : isMobile ? (
          <div>
            {(data?.items ?? []).length === 0
              ? <div style={{ padding: 40, textAlign: 'center', color: '#8c8c8c' }}>Không có hợp đồng nào.</div>
              : (data?.items ?? []).map(renderMobileCard)
            }
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</Button>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data?.total ?? 0)} / {data?.total ?? 0}
              </Text>
              <Button size="small" disabled={page * pageSize >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Sau →</Button>
            </div>
          </div>
        ) : (
          <Table
            rowKey="id"
            columns={columns}
            dataSource={data?.items ?? []}
            loading={false}
            pagination={{ current: page, pageSize, total: data?.total ?? 0, showSizeChanger: true }}
            onChange={handleTableChange}
            scroll={{ x: 1100 }}
          />
        )}
      </Card>

      {/* ── Add / Edit Modal ───────────────────────────────────────────────── */}
      <Modal
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null) }}
        title={editing ? `Sửa hợp đồng — ${editing.code}` : 'Thêm hợp đồng mới'}
        onOk={() => form.submit()}
        okText={editing ? 'Lưu thay đổi' : 'Tạo hợp đồng'}
        okButtonProps={{ loading: saveMutation.isPending }}
        cancelText="Hủy"
        width={720}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={values => saveMutation.mutate(values)}
          style={{ marginTop: 8 }}
        >
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item label="Mã hợp đồng" name="code"
                rules={[{ required: true, message: 'Nhập mã hợp đồng' }]}>
                <Input placeholder="VD: HD006" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={16}>
              <Form.Item label="Tên hợp đồng" name="name">
                <Input placeholder="Tên mô tả hợp đồng" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Khách hàng" name="customerId"
                rules={[{ required: true, message: 'Chọn khách hàng' }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Chọn khách hàng"
                  options={customers?.map(c => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Loại hợp đồng" name="contractTypeId"
                rules={[{ required: true, message: 'Chọn loại hợp đồng' }]}>
                <Select
                  placeholder="Chọn loại"
                  options={contractTypes?.map(t => ({ value: t.id, label: t.name }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày bắt đầu" name="startDate"
                rules={[{ required: true, message: 'Chọn ngày bắt đầu' }]}>
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày kết thúc" name="endDate"
                rules={[{ required: true, message: 'Chọn ngày kết thúc' }]}>
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item label="Giá trị HĐ (VND)" name="value"
                rules={[{ required: true, message: 'Nhập giá trị' }]}>
                <InputNumber
                  min={0} style={{ width: '100%' }}
                  formatter={(v: number | undefined) => v ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : ''}
                  parser={(v: string | undefined) => (Number(v?.replace(/,/g, '') ?? 0)) as 0}
                  placeholder="0"
                />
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
              <Form.Item label="Người ký" name="signedBy">
                <Input placeholder="Họ tên người ký" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Ngày ký" name="signedDate">
                <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="Ghi chú" name="note">
            <Input.TextArea rows={3} placeholder="Ghi chú thêm về hợp đồng..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* ── Detail Drawer ──────────────────────────────────────────────────── */}
      <Drawer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            <span>{viewing?.code}</span>
            {viewing && (
              <Tag color={STATUS_CONFIG[viewing.status]?.color ?? 'default'}>
                {STATUS_CONFIG[viewing.status]?.label ?? viewing.status}
              </Tag>
            )}
          </Space>
        }
        width={typeof window !== 'undefined' && window.innerWidth < 768 ? '100%' : 560}
        extra={
          <Button icon={<EditOutlined />} onClick={() => { setViewing(null); openEdit(viewing!) }}>
            Chỉnh sửa
          </Button>
        }
      >
        {viewing && (
          <Spin spinning={false}>
            <Descriptions column={1} bordered size="small" labelStyle={{ width: 160 }}>
              <Descriptions.Item label="Mã hợp đồng">{viewing.code}</Descriptions.Item>
              <Descriptions.Item label="Tên hợp đồng">{viewing.name ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Khách hàng">
                <Text strong>{viewing.customerName}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Loại hợp đồng">
                <Tag>{viewing.contractTypeName}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Ngày bắt đầu">{fmtDate(viewing.startDate)}</Descriptions.Item>
              <Descriptions.Item label="Ngày kết thúc">
                <Space>
                  {fmtDate(viewing.endDate)}
                  {viewing.status === 'Active' && isExpiringSoon(viewing.endDate) && (
                    <Badge status="warning" text="Sắp hết hạn" />
                  )}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Giá trị HĐ">
                <Text strong style={{ color: '#1677ff' }}>{fmtVnd(viewing.value ?? viewing.totalValue)} VND</Text>
              </Descriptions.Item>
              {viewing.taxRate && (
                <Descriptions.Item label="Thuế VAT">{viewing.taxRate}% ({fmtVnd(viewing.taxAmount)} VND)</Descriptions.Item>
              )}
              <Descriptions.Item label="Tổng giá trị">
                <Text strong style={{ fontSize: 16, color: '#52c41a' }}>
                  {fmtVnd(viewing.totalValue ?? viewing.value ?? 0)} VND
                </Text>
              </Descriptions.Item>
              <Descriptions.Item label="Người ký">{viewing.signedBy ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Ngày ký">{fmtDate(viewing.signedDate)}</Descriptions.Item>
              <Descriptions.Item label="Ghi chú">{viewing.note ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Chữ ký">
                {viewing.signatureUrl ? (
                  <Space direction="vertical" size={4}>
                    <Image
                      src={viewing.signatureUrl}
                      alt="Chữ ký"
                      style={{ maxHeight: 80, maxWidth: 240, objectFit: 'contain', border: '1px solid #f0f0f0', borderRadius: 4, background: '#fafafa', padding: 4 }}
                    />
                    <Popconfirm
                      title="Xóa chữ ký này?"
                      okText="Xóa" okType="danger" cancelText="Hủy"
                      onConfirm={() => clearSignatureMutation.mutate(viewing.id)}
                    >
                      <Button size="small" danger>Xóa chữ ký</Button>
                    </Popconfirm>
                  </Space>
                ) : (
                  <Button size="small" icon={<SafetyCertificateOutlined />} onClick={() => { setViewing(null); setSigTarget(viewing) }}>
                    Thêm chữ ký
                  </Button>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày tạo">{fmtDate(viewing.createdAt)}</Descriptions.Item>
            </Descriptions>
          </Spin>
        )}
      </Drawer>

      {/* ── Signature Modal ────────────────────────────────────────────────── */}
      {sigTarget && (
        <SignatureModal
          open={!!sigTarget}
          contractCode={sigTarget.code}
          defaultSignedBy={sigTarget.signedBy}
          onClose={() => setSigTarget(null)}
          loading={signatureMutation.isPending}
          onSave={data => signatureMutation.mutate({ id: sigTarget.id, ...data })}
        />
      )}
    </div>
  )
}
