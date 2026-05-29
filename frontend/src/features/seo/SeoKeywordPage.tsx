import { useMemo, useState } from 'react'
import {
  App, Button, Card, Col, Divider, Form, Input, InputNumber, Modal,
  Popconfirm, Progress, Row, Select, Skeleton, Space, Statistic, Table, Tag, Tooltip,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  DeleteOutlined, EditOutlined, FilterOutlined, PlusOutlined,
  BarChartOutlined, GlobalOutlined, ReloadOutlined, SearchOutlined,
} from '@ant-design/icons'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip as ChartTooltip, XAxis, YAxis,
} from 'recharts'
import PageHeader from '../../components/common/PageHeader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'

// ── Types ─────────────────────────────────────────────────────────────────────

type KeywordStatus = 'Active' | 'Paused' | 'Archived'
type SortValue = 'created-desc' | 'created-asc' | 'keyword-asc' | 'keyword-desc'

interface SeoCategory { id: number; name: string; slug: string }

interface SeoKeyword {
  id: number
  keyword: string
  group?: string
  searchVolume?: number
  difficulty?: number
  currentRanking?: number
  currentRank?: number
  targetUrl?: string
  domain?: string
  language?: string
  priority?: number
  status: KeywordStatus | string
  tags?: string
  note?: string
  category?: SeoCategory | null
  createdAt?: string
}

interface KeywordFormValues {
  keyword: string
  group?: string
  searchVolume?: number
  difficulty?: number
  currentRanking?: number
  targetUrl?: string
  language?: string
  priority?: number
  status?: KeywordStatus
  tags?: string
  note?: string
  categoryId?: number
}

interface AdvancedFilter {
  search: string
  status?: KeywordStatus
  categoryId?: number
  minVolume?: number
  maxVolume?: number
  minDifficulty?: number
  maxDifficulty?: number
  minRanking?: number
  maxRanking?: number
  sort?: SortValue
}

interface SeoDashboardStats {
  keywords: {
    total: number
    ranked: number
    unranked: number
    top3: number
    top4to10: number
    top11to20: number
    top21to50: number
    top51to100: number
  }
}

interface KeywordGroupSummary {
  group: string
  total: number
  ranked: number
  unranked: number
}

// ── Constants ─────────────────────────────────────────────────────────────────

const STATUS_OPTIONS = [
  { value: 'Active',   label: 'Đang chạy' },
  { value: 'Paused',  label: 'Tạm dừng' },
  { value: 'Archived', label: 'Lưu trữ' },
]

const STATUS_COLOR: Record<KeywordStatus, string> = {
  Active: 'green', Paused: 'orange', Archived: 'default',
}

const STATUS_LABEL: Record<KeywordStatus, string> = {
  Active: 'Đang chạy', Paused: 'Tạm dừng', Archived: 'Lưu trữ',
}

const SORT_OPTIONS = [
  { value: 'created-desc', label: 'Mới nhất trước' },
  { value: 'created-asc', label: 'Cũ nhất trước' },
  { value: 'keyword-asc', label: 'Từ khóa A-Z' },
  { value: 'keyword-desc', label: 'Từ khóa Z-A' },
]

const EMPTY_FILTER: AdvancedFilter = { search: '', sort: 'created-desc' }

const RANK_COLORS = ['#f59e0b', '#16a34a', '#0284c7', '#7c3aed', '#475569', '#ef4444']
const GROUP_COLORS = ['#0284c7', '#16a34a', '#f59e0b', '#7c3aed', '#ef4444', '#0f766e']

function countActiveFilters(f: AdvancedFilter) {
  const vals: unknown[] = [f.status, f.minVolume, f.maxVolume,
    f.minDifficulty, f.maxDifficulty, f.minRanking, f.maxRanking]
  return vals.filter(v => v != null && v !== '').length
    + (f.categoryId != null ? 1 : 0)
}


// ── Main component ────────────────────────────────────────────────────────────

export default function SeoKeywordPage() {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<KeywordFormValues>()
  const [filterForm] = Form.useForm<AdvancedFilter>()

  const [filter, setFilter]         = useState<AdvancedFilter>(EMPTY_FILTER)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [page, setPage]             = useState(1)
  const [pageSize, setPageSize]     = useState(20)
  const [editing, setEditing]       = useState<SeoKeyword | null>(null)
  const [modalOpen, setModalOpen]   = useState(false)

  // Extra categories created inline (not yet refetched)
  const [extraCats, setExtraCats]   = useState<SeoCategory[]>([])

  const activeFilterCount = countActiveFilters(filter)
  const [sortBy, sortDir] = (filter.sort ?? 'created-desc').split('-')

  // ── Queries ────────────────────────────────────────────────────────────────

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['seo-keywords', filter, page, pageSize],
    queryFn: () => api.get('/seo/keywords', {
      params: {
        search:        filter.search || undefined,
        status:        filter.status,
        categoryId:    filter.categoryId,
        minVolume:     filter.minVolume,
        maxVolume:     filter.maxVolume,
        minDifficulty: filter.minDifficulty,
        maxDifficulty: filter.maxDifficulty,
        minRanking:    filter.minRanking,
         maxRanking:    filter.maxRanking,
         sortBy,
         sortDir,
         page, pageSize,
      },
    }).then(r => r.data as { total: number; items: SeoKeyword[] }),
  })

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['seo-keyword-overview'],
    queryFn: () => api.get<SeoDashboardStats>('/dashboard/stats').then(r => r.data),
    staleTime: 60_000,
  })

  const { data: keywordGroups = [], isLoading: groupLoading } = useQuery({
    queryKey: ['seo-keyword-groups-summary'],
    queryFn: () => api.get<KeywordGroupSummary[]>('/dashboard/keyword-groups').then(r => r.data),
    staleTime: 60_000,
  })

  const { data: fetchedCats = [], refetch: refetchCats } = useQuery({
    queryKey: ['seo-categories'],
    queryFn: () => api.get('/seo/keywords/categories').then(r => r.data as SeoCategory[]),
    staleTime: 300_000,
  })

  const categories = useMemo(() => {
    const ids = new Set(fetchedCats.map(c => c.id))
    return [...fetchedCats, ...extraCats.filter(c => !ids.has(c.id))]
  }, [fetchedCats, extraCats])

  const keywordStats = overview?.keywords
  const totalKeywords = keywordStats?.total ?? data?.total ?? 0
  const percentOfTotal = (value: number) => totalKeywords > 0 ? Math.round((value / totalKeywords) * 100) : 0
  const rankChartData = keywordStats
    ? [
        { label: 'Top 3', value: keywordStats.top3 },
        { label: 'Top 4-10', value: keywordStats.top4to10 },
        { label: 'Top 11-20', value: keywordStats.top11to20 },
        { label: 'Top 21-50', value: keywordStats.top21to50 },
        { label: 'Top 51-100', value: keywordStats.top51to100 },
        { label: 'Chưa hạng', value: keywordStats.unranked },
      ]
    : []
  const groupChartData = keywordGroups.map((item, index) => ({
    ...item,
    fill: GROUP_COLORS[index % GROUP_COLORS.length],
  }))

  // ── Mutations ──────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (values: KeywordFormValues) => {
      const selectedCategory = categories.find(c => c.id === values.categoryId)
      const payload = {
        keyword: values.keyword.trim(),
        group: values.group?.trim() || selectedCategory?.name || null,
        status: values.status ?? 'Active',
        link: values.targetUrl || null,
        cost: undefined,
        seoId: undefined,
      }
      return editing
        ? api.put(`/seo/keywords/${editing.id}`, payload)
        : api.post('/seo/keywords', payload)
    },
    onSuccess: async () => {
      message.success(editing ? 'Đã cập nhật từ khóa' : 'Đã thêm từ khóa')
      setModalOpen(false)
      setEditing(null)
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['seo-keywords'] })
      refetchCats()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/seo/keywords/${id}`),
    onSuccess: async () => {
      message.success('Đã xóa từ khóa')
      await queryClient.invalidateQueries({ queryKey: ['seo-keywords'] })
    },
  })

  // ── Handlers ──────────────────────────────────────────────────────────────

  function applyFilter(vals: AdvancedFilter) {
    setFilter(vals)
    setPage(1)
  }

  function resetFilter() {
    filterForm.resetFields()
    setFilter(EMPTY_FILTER)
    setPage(1)
  }

  function openCreate() {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 'Active', language: 'vi', priority: 0 })
    setModalOpen(true)
  }

  function openEdit(record: SeoKeyword) {
    setEditing(record)
    const normalized = (record.status.charAt(0).toUpperCase() + record.status.slice(1).toLowerCase()) as KeywordStatus
    form.setFieldsValue({
      keyword:        record.keyword,
      searchVolume:   record.searchVolume,
      difficulty:     record.difficulty,
      currentRanking: record.currentRanking ?? record.currentRank,
      targetUrl:      record.targetUrl ?? record.domain,
      language:       record.language ?? 'vi',
      priority:       record.priority ?? 0,
      status:         normalized,
      tags:           record.tags,
      note:           record.note,
      group:          record.group ?? record.category?.name,
      categoryId:     record.category?.id,
    })
    setModalOpen(true)
  }

  // ── Columns ────────────────────────────────────────────────────────────────

  const columns: ColumnsType<SeoKeyword> = [
    {
      title: 'STT', width: 56, align: 'center',
      render: (_v, _r, index) => (page - 1) * pageSize + index + 1,
    },
    {
      title: 'Từ khóa', dataIndex: 'keyword',
      render: (value, record) => (
        <Space direction="vertical" size={0}>
          <strong style={{ color: '#0f172a' }}>{value}</strong>
          {record.targetUrl && (
            <span style={{ color: '#94a3b8', fontSize: 11 }}>
              {record.targetUrl}
            </span>
          )}
        </Space>
      ),
    },    {
      title: 'Nhóm', width: 160,
      render: (_v, record) => {
        const group = record.group ?? record.category?.name
        return group
          ? <Tag color="purple" style={{ borderRadius: 20 }}>{group}</Tag>
          : <span style={{ color: '#cbd5e1' }}>-</span>
      },
    },
    {
      title: 'Volume', dataIndex: 'searchVolume', width: 100, align: 'right',
      render: v => v != null
        ? <span style={{ fontWeight: 600, color: '#0f172a' }}>{v.toLocaleString('vi')}</span>
        : <span style={{ color: '#cbd5e1' }}>–</span>,
    },
    {
      title: 'Độ khó', dataIndex: 'difficulty', width: 80, align: 'right',
      render: v => {
        if (v == null) return <span style={{ color: '#cbd5e1' }}>–</span>
        const color = v <= 30 ? '#10b981' : v <= 60 ? '#f59e0b' : '#ef4444'
        return <span style={{ fontWeight: 700, color }}>{v}</span>
      },
    },
    {
      title: 'Thứ hạng', width: 90, align: 'center',
      render: (_v: unknown, record: SeoKeyword) => {
        const v = record.currentRanking ?? record.currentRank
        if (v == null) return <span style={{ color: '#cbd5e1' }}>–</span>
        let className = 'rank-default'
        if (v <= 3)  className = 'rank-top3'
        else if (v <= 10) className = 'rank-top10'
        else if (v <= 20) className = 'rank-top20'
        else if (v <= 50) className = 'rank-top50'
        return (
          <Tag className={className} style={{ minWidth: 40, textAlign: 'center', fontWeight: 700, fontSize: 12 }}>
            #{v}
          </Tag>
        )
      },
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 120,
      render: (v: string) => {
        const normalized = (v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()) as KeywordStatus
        return <Tag color={STATUS_COLOR[normalized] ?? 'default'} style={{ borderRadius: 20 }}>{STATUS_LABEL[normalized] ?? v}</Tag>
      },
    },
    {
      title: '', key: 'action', width: 100,
      render: (_, record) => (
        <Space>
          <Tooltip title="Sửa">
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)} />
          </Tooltip>
          <Popconfirm
            title="Xóa từ khóa?"
            description="Dữ liệu liên quan có thể bị ảnh hưởng."
            okText="Xóa" cancelText="Hủy" okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(record.id)}
          >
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
        {/* ── Search + Advanced filter ── */}
        <Form
          form={filterForm}
          initialValues={EMPTY_FILTER}
          onFinish={applyFilter}
        >
          {/* Row 1: quick search */}
          <Space wrap style={{ marginBottom: showAdvanced ? 12 : 0 }}>
            <Form.Item name="search" noStyle>
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="Tìm từ khóa..."
                style={{ width: '100%', minWidth: 200, maxWidth: 280 }}
                onPressEnter={() => filterForm.submit()}
                onChange={e => { if (!e.target.value) filterForm.submit() }}
              />
            </Form.Item>
            <Form.Item name="status" noStyle>
              <Select
                allowClear
                placeholder="Trạng thái"
                options={STATUS_OPTIONS}
                style={{ width: 150 }}
                onChange={() => filterForm.submit()}
              />
            </Form.Item>
            <Form.Item name="sort" noStyle>
              <Select
                options={SORT_OPTIONS}
                style={{ width: 170 }}
                onChange={() => filterForm.submit()}
              />
            </Form.Item>
            <Button
              icon={<FilterOutlined />}
              onClick={() => setShowAdvanced(v => !v)}
              type={showAdvanced || activeFilterCount > 0 ? 'primary' : 'default'}
              ghost={showAdvanced || activeFilterCount > 0}
            >
              Nâng cao {activeFilterCount > 0 && `(${activeFilterCount})`}
            </Button>
            {activeFilterCount > 0 && (
              <Button onClick={resetFilter}>Xóa bộ lọc</Button>
            )}
          </Space>

          {/* Row 2: advanced filters (collapsible) */}
          {showAdvanced && (
            <Card
              size="small"
              style={{ marginTop: 0, background: '#fafafa' }}
              styles={{ body: { padding: '12px 16px' } }}
            >
              <Row gutter={[12, 12]} align="bottom">
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item name="categoryId" label="Nhóm" style={{ marginBottom: 0 }}>
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      placeholder="Tất cả nhóm"
                      options={categories.map(c => ({ value: c.id, label: c.name }))}
                      onChange={() => filterForm.submit()}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item label="Search Volume" style={{ marginBottom: 0 }}>
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item name="minVolume" noStyle>
                        <InputNumber placeholder="Từ" min={0} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                      <Form.Item name="maxVolume" noStyle>
                        <InputNumber placeholder="Đến" min={0} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                    </Space.Compact>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item label="Độ khó (0–100)" style={{ marginBottom: 0 }}>
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item name="minDifficulty" noStyle>
                        <InputNumber placeholder="Từ" min={0} max={100} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                      <Form.Item name="maxDifficulty" noStyle>
                        <InputNumber placeholder="Đến" min={0} max={100} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                    </Space.Compact>
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                  <Form.Item label="Thứ hạng (Top)" style={{ marginBottom: 0 }}>
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item name="minRanking" noStyle>
                        <InputNumber placeholder="Từ" min={1} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                      <Form.Item name="maxRanking" noStyle>
                        <InputNumber placeholder="Đến" min={1} style={{ width: '50%' }} onChange={() => filterForm.submit()} />
                      </Form.Item>
                    </Space.Compact>
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          )}
        </Form>
      </PageHeader>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} lg={6}>
          <Card className="seo-total-card" bordered={false}>
            {overviewLoading ? <Skeleton active paragraph={{ rows: 2 }} /> : (
              <>
                <span style={{ color: 'rgba(255,255,255,.78)', fontWeight: 600 }}>Tổng từ khóa</span>
                <div style={{ color: '#fff', fontSize: 46, fontWeight: 900, lineHeight: 1, marginTop: 12 }}>
                  {totalKeywords.toLocaleString('vi-VN')}
                </div>
                <span style={{ color: 'rgba(255,255,255,.74)' }}>
                  {(keywordStats?.ranked ?? 0).toLocaleString('vi-VN')} đã có hạng, {(keywordStats?.unranked ?? 0).toLocaleString('vi-VN')} chưa có hạng
                </span>
              </>
            )}
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card bordered={false} style={{ height: '100%' }}>
            <Statistic title="Top 10" value={(keywordStats?.top3 ?? 0) + (keywordStats?.top4to10 ?? 0)} valueStyle={{ color: '#16a34a', fontWeight: 800 }} prefix={<GlobalOutlined />} />
            <Progress percent={percentOfTotal((keywordStats?.top3 ?? 0) + (keywordStats?.top4to10 ?? 0))} strokeColor="#16a34a" showInfo={false} />
          </Card>
        </Col>
        <Col xs={12} lg={6}>
          <Card bordered={false} style={{ height: '100%' }}>
            <Statistic title="Top 20" value={(keywordStats?.top3 ?? 0) + (keywordStats?.top4to10 ?? 0) + (keywordStats?.top11to20 ?? 0)} valueStyle={{ color: '#0284c7', fontWeight: 800 }} prefix={<BarChartOutlined />} />
            <Progress percent={percentOfTotal((keywordStats?.top3 ?? 0) + (keywordStats?.top4to10 ?? 0) + (keywordStats?.top11to20 ?? 0))} strokeColor="#0284c7" showInfo={false} />
          </Card>
        </Col>
        <Col xs={24} lg={6}>
          <Card bordered={false} style={{ height: '100%' }}>
            <Statistic title="Chưa có thứ hạng" value={keywordStats?.unranked ?? 0} valueStyle={{ color: '#ef4444', fontWeight: 800 }} />
            <Progress percent={percentOfTotal(keywordStats?.unranked ?? 0)} strokeColor="#ef4444" showInfo={false} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} xl={15}>
          <Card title="Phân bổ thứ hạng từ khóa" bordered={false}>
            {overviewLoading ? <Skeleton active paragraph={{ rows: 6 }} /> : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={rankChartData} margin={{ top: 10, right: 18, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#e5edf5" strokeDasharray="4 4" />
                  <XAxis dataKey="label" tick={{ fill: '#475569', fontSize: 12 }} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                  <ChartTooltip cursor={{ fill: 'rgba(2,132,199,.08)' }} />
                  <Bar dataKey="value" name="Số từ khóa" radius={[6, 6, 0, 0]} barSize={46}>
                    {rankChartData.map((entry, index) => <Cell key={entry.label} fill={RANK_COLORS[index]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} xl={9}>
          <Card title="Nhóm SEO" bordered={false}>
            {groupLoading ? <Skeleton active paragraph={{ rows: 6 }} /> : groupChartData.length === 0 ? (
              <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
                Chưa có nhóm SEO
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={groupChartData} dataKey="total" nameKey="group" outerRadius={104} innerRadius={58} paddingAngle={2}>
                    {groupChartData.map((entry) => <Cell key={entry.group} fill={entry.fill} />)}
                  </Pie>
                  <ChartTooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      {/* ── Table ── */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading || deleteMutation.isPending}
          pagination={{
            current: page, pageSize, total: data?.total ?? 0,
            showSizeChanger: true,
            showTotal: t => `${t} từ khóa`,
          }}
          onChange={(p: TablePaginationConfig) => {
            setPage(p.current ?? 1)
            setPageSize(p.pageSize ?? 20)
          }}
        />
      </Card>

      {/* ── Add / Edit Modal ── */}
      <Modal
        title={editing ? 'Sửa từ khóa' : 'Thêm từ khóa'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText={editing ? 'Cập nhật' : 'Thêm'}
        confirmLoading={saveMutation.isPending}
        width={700}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={values => saveMutation.mutate(values)} style={{ marginTop: 8 }}>
          <Form.Item name="keyword" label="Từ khóa" rules={[{ required: true, message: 'Nhập từ khóa' }]}>
            <Input maxLength={500} placeholder="vd: đèn led ô tô" />
          </Form.Item>

          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item name="categoryId" label="Nhóm">
                <CategorySelectField
                  categories={categories}
                  onCreated={cat => {
                    setExtraCats(prev => [...prev, cat])
                    form.setFieldValue('categoryId', cat.id)
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="status" label="Trạng thái">
                <Select options={STATUS_OPTIONS} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="language" label="Ngôn ngữ">
                <Input placeholder="vi" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={12} sm={6}>
              <Form.Item name="searchVolume" label="Volume">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="vd: 5000" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="difficulty" label="Độ khó (0–100)">
                <InputNumber min={0} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="currentRanking" label="Thứ hạng">
                <InputNumber min={1} style={{ width: '100%' }} placeholder="vd: 7" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={6}>
              <Form.Item name="priority" label="Ưu tiên">
                <InputNumber min={0} max={10} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="targetUrl" label="URL mục tiêu">
            <Input placeholder="https://..." />
          </Form.Item>
          <Form.Item name="tags" label="Tags">
            <Input placeholder="seo, oto, phu kien" />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú" style={{ marginBottom: 0 }}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

// ── CategorySelectField: Form.Item compatible wrapper ─────────────────────────

function CategorySelectField({
  value, onChange, categories, onCreated,
}: {
  value?: number
  onChange?: (v?: number) => void
  categories: SeoCategory[]
  onCreated: (cat: SeoCategory) => void
}) {
  const { message } = App.useApp()
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  async function handleCreate() {
    const name = newName.trim()
    if (!name) return
    setCreating(true)
    try {
      const { data } = await api.post<SeoCategory>('/seo/keywords/categories', { name })
      onCreated(data)
      onChange?.(data.id)
      setNewName('')
      message.success(`Đã tạo nhóm "${data.name}"`)
    } catch {
      message.error('Tạo nhóm thất bại')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Select
      allowClear
      showSearch
      optionFilterProp="label"
      placeholder="Chọn hoặc tạo nhóm mới..."
      value={value}
      onChange={onChange}
      options={categories.map(c => ({ value: c.id, label: c.name }))}
      dropdownRender={menu => (
        <>
          {menu}
          <Divider style={{ margin: '4px 0' }} />
          <div style={{ padding: '4px 8px 8px', display: 'flex', gap: 8 }}>
            <Input
              size="small"
              placeholder="Nhập tên nhóm mới..."
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleCreate() } }}
              style={{ flex: 1 }}
            />
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              loading={creating}
              disabled={!newName.trim()}
              onClick={handleCreate}
            >
              Tạo
            </Button>
          </div>
        </>
      )}
    />
  )
}
