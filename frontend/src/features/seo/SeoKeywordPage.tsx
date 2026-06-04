import { useState } from 'react'
import {
  App, Button, Card, Col, Divider, Drawer, Empty, Form,
  Input, InputNumber, List, Modal, Popconfirm, Row, Select,
  Space, Spin, Table, Tag, Tooltip, Typography,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  DeleteOutlined, EditOutlined, FileTextOutlined, FilterOutlined,
  GlobalOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, UserOutlined,
} from '@ant-design/icons'
import PageHeader from '../../components/common/PageHeader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import api from '../../lib/axios'

const { Text } = Typography

// ── Types ─────────────────────────────────────────────────────────────────────

interface CustomerOption  { id: number; name: string; code: string }
interface ProjectOption   { id: number; name: string; domain?: string; customerId?: number }

interface SeoKeyword {
  id: number
  keyword: string
  group?: string
  status: string
  currentRank?: number
  lastRank?: number
  link?: string
  cost?: number
  seoId?: number         // = TProject.ProjectID
  projectName?: string
  domain?: string
  customerId?: number
  customerName?: string
  customerCode?: string
  createdAt?: string
  lastIndexAt?: string
}

interface KeywordForm {
  customerId: number
  seoId: number         // projectId
  keyword: string
  group?: string
  status: string
  link?: string
  cost?: number
  currentRanking?: number
}

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_OPTS = [
  { value: 'Top',         label: '★ Đã lên top' },
  { value: 'Active',      label: '● Đang làm' },
  { value: 'Maintenance', label: '⚙ Bảo trì' },
  { value: 'Inactive',    label: '○ Tạm dừng' },
]

const STATUS_COLOR: Record<string, string> = {
  Top: 'gold', Active: 'processing', Maintenance: 'cyan', Inactive: 'default',
}

const STATUS_LABEL: Record<string, string> = {
  Top: 'Đã lên top', Active: 'Đang làm', Maintenance: 'Bảo trì', Inactive: 'Tạm dừng',
}

const SORT_OPTS = [
  { value: 'created-desc', label: 'Mới nhất' },
  { value: 'created-asc',  label: 'Cũ nhất' },
  { value: 'keyword-asc',  label: 'A → Z' },
  { value: 'rank-asc',     label: 'Hạng tốt nhất' },
]

// ── Main ──────────────────────────────────────────────────────────────────────

export default function SeoKeywordPage() {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [form] = Form.useForm<KeywordForm>()

  const [search, setSearch]               = useState('')
  const [filterCustomer, setFilterCustomer] = useState<number | undefined>()
  const [filterStatus, setFilterStatus]   = useState<string | undefined>()
  const [sort, setSort]                   = useState('created-desc')
  const [showAdv, setShowAdv]             = useState(false)
  const [minRank, setMinRank]             = useState<number | undefined>()
  const [maxRank, setMaxRank]             = useState<number | undefined>()
  const [page, setPage]                   = useState(1)
  const [pageSize, setPageSize]           = useState(20)

  // Form state
  const [modalOpen, setModalOpen]         = useState(false)
  const [editing, setEditing]             = useState<SeoKeyword | null>(null)
  const [formCustomer, setFormCustomer]   = useState<number | undefined>()

  // Drawer xem bài viết
  const [viewKw, setViewKw]               = useState<SeoKeyword | null>(null)

  const [sortBy, sortDir] = sort.split('-')

  // ── Queries ────────────────────────────────────────────────────────────────

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['seo-keywords', search, filterCustomer, filterStatus, sortBy, sortDir, minRank, maxRank, page, pageSize],
    queryFn: () => api.get('/seo/keywords', {
      params: {
        search:    search || undefined,
        customerId: filterCustomer,
        status:    filterStatus,
        sortBy, sortDir,
        minRanking: minRank,
        maxRanking: maxRank,
        page, pageSize,
      },
    }).then(r => r.data as { total: number; items: SeoKeyword[] }),
  })

  const { data: customers = [] } = useQuery<CustomerOption[]>({
    queryKey: ['customers-slim'],
    queryFn:  () => api.get('/customers', { params: { pageSize: 500 } }).then(r => r.data.items),
    staleTime: 300_000,
  })

  // Bài viết theo keyword đang xem trong Drawer
  const { data: drawerArticles = [], isLoading: drawerLoading } = useQuery({
    queryKey: ['admin-kw-articles', viewKw?.id],
    queryFn:  () => api.get('/seo/articles', { params: { keywordId: viewKw!.id, pageSize: 50 } })
                      .then(r => r.data.items as any[]),
    enabled: !!viewKw,
    staleTime: 30_000,
  })

  // Projects của customer đang được chọn trong form
  const { data: formProjects = [] } = useQuery<ProjectOption[]>({
    queryKey: ['projects-for-customer', formCustomer],
    queryFn:  () => api.get('/projects', { params: { customerId: formCustomer, pageSize: 100 } })
                      .then(r => (r.data.items ?? []).map((p: any) => ({ id: p.id, name: p.name, domain: p.domain, customerId: p.customerId }))),
    enabled:  !!formCustomer,
    staleTime: 60_000,
  })

  // ── Mutations ──────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (v: KeywordForm) => {
      const payload = { keyword: v.keyword.trim(), group: v.group, status: v.status, link: v.link, cost: v.cost, seoId: v.seoId }
      return editing
        ? api.put(`/seo/keywords/${editing.id}`, payload)
        : api.post('/seo/keywords', payload)
    },
    onSuccess: () => {
      message.success(editing ? 'Đã cập nhật từ khóa' : 'Đã thêm từ khóa')
      setModalOpen(false); setEditing(null); form.resetFields(); setFormCustomer(undefined)
      qc.invalidateQueries({ queryKey: ['seo-keywords'] })
    },
    onError: () => message.error('Lưu thất bại'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/seo/keywords/${id}`),
    onSuccess: () => {
      message.success('Đã xóa từ khóa')
      qc.invalidateQueries({ queryKey: ['seo-keywords'] })
    },
  })

  // ── Helpers ────────────────────────────────────────────────────────────────

  function openCreate() {
    setEditing(null); form.resetFields(); setFormCustomer(undefined)
    form.setFieldsValue({ status: 'Active' })
    setModalOpen(true)
  }

  function openEdit(r: SeoKeyword) {
    setEditing(r)
    if (r.customerId) setFormCustomer(r.customerId)
    form.setFieldsValue({
      customerId: r.customerId,
      seoId:      r.seoId,
      keyword:    r.keyword,
      group:      r.group,
      status:     r.status,
      link:       r.link,
      cost:       r.cost,
    })
    setModalOpen(true)
  }

  // ── Columns ────────────────────────────────────────────────────────────────

  const columns: ColumnsType<SeoKeyword> = [
    {
      title: 'STT', width: 52, align: 'center',
      render: (_v, _r, i) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Từ khóa', dataIndex: 'keyword',
      render: (v, r) => (
        <div>
          <Button
            type="link" style={{ padding: 0, fontWeight: 700, fontSize: 13, height: 'auto' }}
            onClick={() => setViewKw(r)}
          >
            {v}
          </Button>
          {r.group && <Tag style={{ marginLeft: 6, fontSize: 10, borderRadius: 10 }}>{r.group}</Tag>}
          {r.link && (
            <div style={{ fontSize: 11, color: '#0ea5e9', marginTop: 2 }}>
              <GlobalOutlined style={{ marginRight: 3 }} />
              <a href={r.link} target="_blank" rel="noreferrer" style={{ color: '#0ea5e9' }}>
                {r.link.replace(/^https?:\/\//, '').substring(0, 50)}
              </a>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Khách hàng / Dự án',
      render: (_v, r) => r.customerName ? (
        <div>
          <div style={{ fontSize: 13, fontWeight: 500 }}>
            <UserOutlined style={{ color: '#1677ff', marginRight: 4 }} />{r.customerName}
          </div>
          {r.projectName && (
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
              {r.projectName}
              {r.domain && <span style={{ color: '#0ea5e9', marginLeft: 6 }}>{r.domain.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>}
            </div>
          )}
        </div>
      ) : <Text type="secondary" style={{ fontSize: 12 }}>Chưa gán KH</Text>,
    },
    {
      title: 'Thứ hạng', dataIndex: 'currentRank', width: 100, align: 'center',
      render: (v?: number) => {
        if (!v) return <Text type="secondary">—</Text>
        const color = v <= 3 ? 'gold' : v <= 10 ? 'green' : v <= 30 ? 'blue' : 'default'
        return <Tag color={color} style={{ fontWeight: 700 }}>#{v}</Tag>
      },
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 130,
      render: (v: string) => (
        <Tag color={STATUS_COLOR[v] ?? 'default'}>
          {STATUS_LABEL[v] ?? v}
        </Tag>
      ),
    },
    {
      title: 'Cập nhật', dataIndex: 'lastIndexAt', width: 110,
      render: (v?: string) => v
        ? <span style={{ fontSize: 12 }}>{new Date(v).toLocaleDateString('vi-VN')}</span>
        : <Text type="secondary" style={{ fontSize: 11 }}>—</Text>,
    },
    {
      title: '', key: 'actions', width: 80,
      render: (_, r) => (
        <Space>
          <Tooltip title="Sửa">
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />
          </Tooltip>
          <Popconfirm title="Xóa từ khóa này?" okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(r.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      <PageHeader
        title="Từ khóa SEO"
        breadcrumbs={[{ title: 'SEO' }, { title: 'Từ khóa' }]}
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Thêm từ khóa
            </Button>
          </>
        }
      >
        {/* Filter bar */}
        <Space wrap size={8}>
          <Input
            prefix={<SearchOutlined />}
            placeholder="Tìm từ khóa..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear style={{ width: 220 }}
          />
          <Select
            allowClear placeholder="Khách hàng"
            value={filterCustomer}
            onChange={v => { setFilterCustomer(v); setPage(1) }}
            showSearch optionFilterProp="label"
            style={{ width: 200 }}
            options={customers.map(c => ({ value: c.id, label: c.name }))}
          />
          <Select
            allowClear placeholder="Trạng thái"
            value={filterStatus}
            onChange={v => { setFilterStatus(v); setPage(1) }}
            style={{ width: 150 }}
            options={STATUS_OPTS}
          />
          <Select
            value={sort}
            onChange={setSort}
            style={{ width: 150 }}
            options={SORT_OPTS}
          />
          <Button
            icon={<FilterOutlined />}
            type={showAdv ? 'primary' : 'default'}
            onClick={() => setShowAdv(v => !v)}
          >
            Nâng cao
          </Button>
        </Space>

        {showAdv && (
          <Card size="small" style={{ marginTop: 8, background: '#fafafa' }} styles={{ body: { padding: '10px 16px' } }}>
            <Row gutter={[12, 0]} align="middle">
              <Col>
                <span style={{ fontSize: 12, color: '#64748b' }}>Khoảng thứ hạng:</span>
              </Col>
              <Col>
                <InputNumber placeholder="Từ hạng" min={1} max={200} value={minRank}
                  onChange={v => { setMinRank(v ?? undefined); setPage(1) }}
                  style={{ width: 100 }} size="small" />
              </Col>
              <Col><Text type="secondary">—</Text></Col>
              <Col>
                <InputNumber placeholder="Đến hạng" min={1} max={200} value={maxRank}
                  onChange={v => { setMaxRank(v ?? undefined); setPage(1) }}
                  style={{ width: 100 }} size="small" />
              </Col>
              <Col>
                <Button size="small" onClick={() => { setMinRank(undefined); setMaxRank(undefined) }}>Xóa</Button>
              </Col>
            </Row>
          </Card>
        )}
      </PageHeader>

      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          pagination={{
            current: page, pageSize, total: data?.total ?? 0,
            showSizeChanger: true, showTotal: t => `${t} từ khóa`,
          }}
          onChange={(p: TablePaginationConfig) => { setPage(p.current ?? 1); setPageSize(p.pageSize ?? 20) }}
          scroll={{ x: 900 }}
        />
      </Card>

      {/* ── Modal tạo / sửa từ khóa ──────────────────────────────────────────── */}
      <Modal
        title={
          <Space>
            <SearchOutlined style={{ color: '#1677ff' }} />
            {editing ? 'Sửa từ khóa SEO' : 'Thêm từ khóa SEO'}
          </Space>
        }
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); setFormCustomer(undefined) }}
        onOk={() => form.submit()}
        okText={editing ? 'Lưu thay đổi' : 'Thêm từ khóa'}
        confirmLoading={saveMutation.isPending}
        width={680}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={v => saveMutation.mutate(v)} style={{ marginTop: 8 }}>

          {/* Khách hàng & Dự án — bắt buộc */}
          <Divider orientationMargin={0} style={{ fontSize: 13, color: '#64748b', marginTop: 0 }}>
            Gán cho Khách hàng
          </Divider>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label="Khách hàng"
                name="customerId"
                rules={[{ required: true, message: 'Chọn khách hàng' }]}
              >
                <Select
                  showSearch optionFilterProp="label"
                  placeholder="Tìm tên khách hàng..."
                  onChange={(v: number) => {
                    setFormCustomer(v)
                    form.setFieldValue('seoId', undefined)
                  }}
                  options={customers.map(c => ({
                    value: c.id,
                    label: `${c.name}${c.code ? ` (${c.code})` : ''}`,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label={
                  <Space size={4}>
                    <GlobalOutlined />
                    <span>Dự án / Website</span>
                    <Text type="secondary" style={{ fontSize: 11 }}>(SEO_ID)</Text>
                  </Space>
                }
                name="seoId"
                rules={[{ required: true, message: 'Chọn dự án' }]}
              >
                <Select
                  placeholder={formCustomer ? 'Chọn dự án...' : 'Chọn khách hàng trước'}
                  disabled={!formCustomer}
                  showSearch optionFilterProp="label"
                  options={formProjects.map(p => ({
                    value: p.id,
                    label: p.domain
                      ? `${p.name} (${p.domain.replace(/^https?:\/\//, '').replace(/\/$/, '')})`
                      : p.name,
                  }))}
                  notFoundContent={
                    formCustomer
                      ? <Text type="secondary">KH này chưa có dự án nào</Text>
                      : null
                  }
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Từ khóa */}
          <Divider orientationMargin={0} style={{ fontSize: 13, color: '#64748b', margin: '8px 0' }}>
            Thông tin từ khóa
          </Divider>
          <Form.Item
            label="Từ khóa"
            name="keyword"
            rules={[{ required: true, message: 'Nhập từ khóa' }]}
          >
            <Input placeholder="vd: thiết kế website chuyên nghiệp" maxLength={500} />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item label="Nhóm từ khóa" name="group">
                <Input placeholder="vd: Dịch vụ, Sản phẩm..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Trạng thái" name="status">
                <Select options={STATUS_OPTS} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col span={16}>
              <Form.Item label="URL trang đích" name="link">
                <Input placeholder="https://example.com/trang-dich" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Chi phí (vnđ/tháng)" name="cost">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="0" />
              </Form.Item>
            </Col>
          </Row>

        </Form>
      </Modal>

      {/* ── Drawer xem bài viết theo từ khóa ─────────────────────────────────── */}
      <Drawer
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            <span>Bài viết cho từ khóa:</span>
            <Tag color="blue" style={{ fontWeight: 700, fontSize: 13 }}>{viewKw?.keyword}</Tag>
          </Space>
        }
        open={!!viewKw}
        onClose={() => setViewKw(null)}
        width={620}
        extra={
          <Button
            type="primary" icon={<PlusOutlined />}
            onClick={() => {
              setViewKw(null)
              window.location.href = `/seo/articles`
            }}
          >
            Thêm bài viết
          </Button>
        }
      >
        {viewKw && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Keyword info */}
            <Card size="small" style={{ background: '#f8fafc' }}>
              <Space wrap size={12}>
                <span style={{ fontSize: 12, color: '#64748b' }}>Thứ hạng:</span>
                {viewKw.currentRank
                  ? <Tag color={viewKw.currentRank <= 3 ? 'gold' : viewKw.currentRank <= 10 ? 'green' : 'blue'} style={{ fontWeight: 700 }}>#{viewKw.currentRank}</Tag>
                  : <Tag>Chưa có</Tag>}
                {viewKw.group && <><span style={{ fontSize: 12, color: '#64748b' }}>Nhóm:</span><Tag>{viewKw.group}</Tag></>}
                {viewKw.customerName && <><span style={{ fontSize: 12, color: '#64748b' }}>KH:</span><Text strong style={{ fontSize: 12 }}>{viewKw.customerName}</Text></>}
                {viewKw.projectName && <><span style={{ fontSize: 12, color: '#64748b' }}>Dự án:</span><Text style={{ fontSize: 12 }}>{viewKw.projectName}</Text></>}
              </Space>
            </Card>

            {/* Articles list */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text strong>Bài viết liên quan</Text>
                <Tag color={drawerArticles.length > 0 ? 'blue' : 'default'}>{drawerArticles.length} bài</Tag>
              </div>
              {drawerLoading ? <Spin /> : drawerArticles.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bài viết nào cho từ khóa này" />
              ) : (
                <List
                  dataSource={drawerArticles}
                  renderItem={(a: any) => (
                    <List.Item style={{ padding: '10px 0' }}>
                      <div style={{ width: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <Text strong style={{ fontSize: 13, flex: 1, marginRight: 8 }}>
                            {a.title || '(Chưa có tiêu đề)'}
                          </Text>
                          <Tag color={
                            a.statusLabel === 'Đã đăng' ? 'green' :
                            a.statusLabel === 'Chờ duyệt' ? 'orange' :
                            a.statusLabel === 'Đang làm' ? 'blue' : 'default'
                          }>{a.statusLabel ?? a.status}</Tag>
                        </div>
                        {a.url && (
                          <a href={a.url} target="_blank" rel="noreferrer"
                            style={{ fontSize: 11, color: '#0ea5e9', display: 'block', marginTop: 3 }}>
                            <GlobalOutlined style={{ marginRight: 3 }} />
                            {a.url.replace(/^https?:\/\//, '').substring(0, 60)}
                          </a>
                        )}
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 3 }}>
                          Tạo: {a.createdAt ? dayjs(a.createdAt).format('DD/MM/YYYY') : '—'}
                          {a.publishedAt && ` · Đăng: ${dayjs(a.publishedAt).format('DD/MM/YYYY')}`}
                        </div>
                      </div>
                    </List.Item>
                  )}
                />
              )}
            </div>
          </div>
        )}
      </Drawer>
    </>
  )
}
