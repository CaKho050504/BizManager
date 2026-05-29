import { useMemo, useState } from 'react'
import {
  App, Badge, Button, Card, Col, DatePicker, Descriptions, Divider, Drawer, Dropdown,
  Form, Image, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Table, Tabs,
  Tag, Tooltip, Typography, Upload,
} from 'antd'
import PageHeader from '../../components/common/PageHeader'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  AppstoreOutlined, ClearOutlined, DeleteOutlined, EditOutlined, EllipsisOutlined,
  EyeOutlined, FileTextOutlined, FilterOutlined, PlusCircleOutlined, PlusOutlined,
  RobotOutlined, SearchOutlined, UnorderedListOutlined, UploadOutlined, UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import api from '../../lib/axios'

type ArticleStatus = 'Draft' | 'Review' | 'Published' | 'Archived'
type SortValue = 'created-desc' | 'created-asc' | 'title-asc' | 'title-desc'
const { Paragraph, Text, Title } = Typography

interface SeoCategory {
  id: string
  name: string
}

interface SeoKeyword {
  id: string
  keyword: string
}

interface SeoArticle {
  id: string
  title: string
  content?: string
  metaDescription?: string
  metaKeywords?: string
  slug?: string
  featuredImageUrl?: string
  wordCount: number
  readTimeMinutes?: number
  status: ArticleStatus
  aiGenerated: boolean
  aiModel?: string
  aiPrompt?: string
  viewCount?: number
  publishedAt?: string
  reviewNote?: string
  keywordId?: string
  categoryId?: string
  keyword: SeoKeyword
  category?: SeoCategory | null
  createdAt: string
  createdBy?: string
  modifiedAt?: string
  modifiedBy?: string
}

interface ArticleFormValues {
  title: string
  content: string
  metaDescription?: string
  metaKeywords?: string
  slug?: string
  featuredImageUrl?: string
  status?: ArticleStatus
  reviewNote?: string
  keywordId: string
  categoryId?: string
}

interface GenerateFormValues {
  keywordId: string
  categoryId?: string
  title?: string
  instructions?: string
}

const statusOptions = [
  { value: 'Draft', label: 'Nháp' },
  { value: 'Review', label: 'Chờ duyệt' },
  { value: 'Published', label: 'Đã xuất bản' },
  { value: 'Archived', label: 'Lưu trữ' },
]

const sortOptions = [
  { value: 'created-desc', label: 'Mới nhất trước' },
  { value: 'created-asc', label: 'Cũ nhất trước' },
  { value: 'title-asc', label: 'Tiêu đề A-Z' },
  { value: 'title-desc', label: 'Tiêu đề Z-A' },
]

const statusColor: Record<ArticleStatus, string> = {
  Draft:     'default',
  Review:    'processing',
  Published: 'success',
  Archived:  'warning',
}

// Pill badge styles for article status
const statusPillStyle: Record<ArticleStatus, React.CSSProperties> = {
  Draft:     { background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' },
  Review:    { background: '#dbeafe', color: '#1d4ed8', border: '1px solid #bfdbfe' },
  Published: { background: '#d1fae5', color: '#065f46', border: '1px solid #a7f3d0' },
  Archived:  { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a' },
}

const statusLabel: Record<ArticleStatus, string> = {
  Draft: 'Nháp',
  Review: 'Chờ duyệt',
  Published: 'Đã xuất bản',
  Archived: 'Lưu trữ',
}

const STATUS_COLS: { value: ArticleStatus; label: string; borderColor: string; desc: string }[] = [
  { value: 'Draft',     label: 'Nháp',        borderColor: '#d9d9d9', desc: 'Đang soạn thảo' },
  { value: 'Review',    label: 'Chờ duyệt',   borderColor: '#1677ff', desc: 'Đang chờ phê duyệt' },
  { value: 'Published', label: 'Đã xuất bản', borderColor: '#52c41a', desc: 'Công khai trên website' },
  { value: 'Archived',  label: 'Lưu trữ',     borderColor: '#8c8c8c', desc: 'Đã ngừng hiển thị' },
]

function formatDate(value?: string) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function resolveMediaUrl(value?: string) {
  if (!value) return ''
  if (/^(https?:)?\/\//i.test(value) || value.startsWith('data:') || value.startsWith('blob:')) {
    return value
  }
  return value.startsWith('/') ? value : `/${value}`
}

function isVideoUrl(value?: string) {
  return /\.(mp4|webm|mov)(\?.*)?$/i.test(value ?? '')
}

export default function SeoArticlePage() {
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<ArticleFormValues>()
  const [generateForm] = Form.useForm<GenerateFormValues>()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ArticleStatus | undefined>()
  const [filterCustomerId, setFilterCustomerId] = useState<number | undefined>()
  const [formCustomerId, setFormCustomerId]     = useState<number | undefined>()
  const [filterKeywordId, setFilterKeywordId] = useState<string | undefined>()
  const [filterCategoryId, setFilterCategoryId] = useState<string | undefined>()
  const [filterAiGenerated, setFilterAiGenerated] = useState<boolean | undefined>()
  const [createdFrom, setCreatedFrom] = useState<string | undefined>()
  const [createdTo, setCreatedTo] = useState<string | undefined>()
  const [minWords, setMinWords] = useState<number | undefined>()
  const [maxWords, setMaxWords] = useState<number | undefined>()
  const [sort, setSort] = useState<SortValue>('created-desc')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [editing, setEditing] = useState<SeoArticle | null>(null)
  const [viewing, setViewing] = useState<SeoArticle | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [newKeywordName, setNewKeywordName] = useState('')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [activeView, setActiveView] = useState<'list' | 'kanban'>('list')
  const [sortBy, sortDir] = sort.split('-')

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['seo-articles', {
      search, status, filterCustomerId, filterKeywordId, filterCategoryId, filterAiGenerated,
      createdFrom, createdTo, minWords, maxWords, sort, page, pageSize,
    }],
    queryFn: () => api.get('/seo/articles', {
      params: {
        search:     search || undefined,
        status,
        customerId: filterCustomerId,
        keywordId:  filterKeywordId,
        categoryId: filterCategoryId,
        aiGenerated: filterAiGenerated,
        createdFrom,
        createdTo,
        minWords,
        maxWords,
        sortBy,
        sortDir,
        page,
        pageSize,
      },
    }).then(r => r.data as { total: number; items: SeoArticle[] }),
  })

  const { data: detail, isFetching: detailLoading } = useQuery({
    queryKey: ['seo-article-detail', viewing?.id],
    enabled: !!viewing?.id,
    queryFn: () => api.get(`/seo/articles/${viewing!.id}`).then(r => r.data as SeoArticle),
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['seo-categories'],
    queryFn: () => api.get('/seo/keywords/categories').then(r => r.data as SeoCategory[]),
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-slim-article'],
    queryFn:  () => api.get('/customers', { params: { pageSize: 500 } }).then(r => r.data.items as { id: number; name: string; code: string }[]),
    staleTime: 300_000,
  })

  // Keywords theo customer đang chọn trong form (ưu tiên); fallback toàn bộ
  const { data: customerKeywords = [] } = useQuery({
    queryKey: ['keywords-by-customer', formCustomerId],
    queryFn:  () => api.get(`/seo/keywords/by-customer/${formCustomerId}`).then(r => r.data as { id: number; keyword: string; projectName?: string }[]),
    enabled:  !!formCustomerId,
    staleTime: 60_000,
  })

  const { data: keywordsData } = useQuery({
    queryKey: ['seo-keywords-options'],
    queryFn: () => api.get('/seo/keywords', { params: { pageSize: 100 } })
      .then(r => r.data as { items: SeoKeyword[] }),
  })

  const categoryOptions = useMemo(
    () => categories.map(c => ({ value: c.id, label: c.name })),
    [categories],
  )

  const keywordOptions = useMemo(() => {
    if (formCustomerId && customerKeywords.length > 0) {
      return customerKeywords.map(k => ({
        value: String(k.id),
        label: k.projectName ? `${k.keyword} [${k.projectName}]` : k.keyword,
      }))
    }
    return (keywordsData?.items ?? []).map(k => ({ value: k.id, label: k.keyword }))
  }, [formCustomerId, customerKeywords, keywordsData])

  const createCategoryQuick = async () => {
    const name = newCategoryName.trim()
    if (!name) return

    const { data: category } = await api.post<SeoCategory>('/seo/keywords/categories', { name })
    form.setFieldValue('categoryId', category.id)
    setNewCategoryName('')
    message.success('Đã thêm nhóm mới')
    await queryClient.invalidateQueries({ queryKey: ['seo-categories'] })
  }

  const createKeywordQuick = async () => {
    const keyword = newKeywordName.trim()
    if (!keyword) return

    const { data } = await api.post<{ id: string }>('/seo/keywords', {
      keyword,
      language: 'vi',
      priority: 0,
      status: 'Active',
      categoryId: form.getFieldValue('categoryId') || null,
    })
    form.setFieldValue('keywordId', data.id)
    setNewKeywordName('')
    message.success('Đã thêm từ khóa mới')
    await queryClient.invalidateQueries({ queryKey: ['seo-keywords-options'] })
    await queryClient.invalidateQueries({ queryKey: ['seo-keywords'] })
  }

  const uploadMedia = async (options: { file: unknown; onSuccess?: (body: unknown) => void; onError?: (error: Error) => void }) => {
    const file = options.file as File
    const formData = new FormData()
    formData.append('file', file)

    try {
      setUploadingMedia(true)
      const { data } = await api.post<{ url: string }>('/seo/articles/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      form.setFieldValue('featuredImageUrl', data.url)
      message.success('Đã tải file lên')
      options.onSuccess?.(data)
    } catch (error) {
      options.onError?.(error as Error)
      message.error('Tải file thất bại')
    } finally {
      setUploadingMedia(false)
    }
  }

  const activeFilterCount = [
    filterKeywordId, filterCategoryId,
    filterAiGenerated !== undefined ? filterAiGenerated : undefined,
    createdFrom, createdTo,
    minWords !== undefined ? minWords : undefined,
    maxWords !== undefined ? maxWords : undefined,
  ].filter(v => v !== undefined && v !== null).length

  const resetFilters = () => {
    setSearch('')
    setStatus(undefined)
    setFilterKeywordId(undefined)
    setFilterCategoryId(undefined)
    setFilterAiGenerated(undefined)
    setCreatedFrom(undefined)
    setCreatedTo(undefined)
    setMinWords(undefined)
    setMaxWords(undefined)
    setSort('created-desc')
    setPage(1)
  }

  const saveMutation = useMutation({
    mutationFn: (values: ArticleFormValues) => {
      const payload = {
        ...values,
        title: values.title.trim(),
        content: values.content.trim(),
        status: values.status ?? 'Draft',
        categoryId: values.categoryId || null,
      }
      return editing
        ? api.put(`/seo/articles/${editing.id}`, payload)
        : api.post('/seo/articles', payload)
    },
    onSuccess: async () => {
      message.success(editing ? 'Đã cập nhật bài viết' : 'Đã thêm bài viết')
      setModalOpen(false)
      setEditing(null)
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['seo-articles'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/seo/articles/${id}`),
    onSuccess: async () => {
      message.success('Đã xóa bài viết')
      await queryClient.invalidateQueries({ queryKey: ['seo-articles'] })
    },
  })

  const generateMutation = useMutation({
    mutationFn: (values: GenerateFormValues) => api.post('/seo/articles/generate', {
      ...values,
      categoryId: values.categoryId || null,
    }),
    onSuccess: async () => {
      message.success('Đã sinh bài viết AI')
      setGenerateOpen(false)
      generateForm.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['seo-articles'] })
    },
  })

  const openCreate = () => {
    setEditing(null)
    form.setFieldsValue({ status: 'Draft' })
    setModalOpen(true)
  }

  const openEdit = async (record: SeoArticle) => {
    const { data: full } = await api.get<SeoArticle>(`/seo/articles/${record.id}`)
    setEditing(full)
    form.setFieldsValue({
      title: full.title,
      content: full.content ?? '',
      metaDescription: full.metaDescription,
      metaKeywords: full.metaKeywords,
      slug: full.slug,
      featuredImageUrl: full.featuredImageUrl,
      status: full.status,
      reviewNote: full.reviewNote,
      keywordId: full.keywordId ?? full.keyword?.id,
      categoryId: full.categoryId ?? full.category?.id,
    })
    setModalOpen(true)
  }

  const columns: ColumnsType<SeoArticle> = [
    {
      title: 'STT', width: 56, align: 'center',
      render: (_v, _r, index) => (
        <span style={{ color: '#94a3b8', fontWeight: 500 }}>{(page - 1) * pageSize + index + 1}</span>
      ),
    },
    {
      title: 'Tiêu đề',
      dataIndex: 'title',
      render: (value, record) => (
        <Space direction="vertical" size={2}>
          <strong style={{ color: '#0f172a', lineHeight: 1.4 }}>{value}</strong>
          {record.slug && (
            <span style={{ color: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}>/{record.slug}</span>
          )}
          {record.metaDescription && (
            <span style={{ color: '#64748b', fontSize: 12, display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {record.metaDescription}
            </span>
          )}
        </Space>
      ),
    },
    {
      title: 'Từ khóa', dataIndex: ['keyword', 'keyword'], width: 180,
      render: v => v ? <Tag color="blue" style={{ borderRadius: 20 }}>{v}</Tag> : <span style={{ color: '#cbd5e1' }}>–</span>,
    },
    {
      title: 'Nhóm', dataIndex: ['category', 'name'], width: 150,
      render: v => v ? <Tag color="purple" style={{ borderRadius: 20 }}>{v}</Tag> : <span style={{ color: '#cbd5e1' }}>–</span>,
    },
    {
      title: 'Số từ', dataIndex: 'wordCount', width: 90, align: 'right',
      render: v => <span style={{ fontWeight: 600, color: '#0f172a' }}>{v > 0 ? v.toLocaleString() : '–'}</span>,
    },
    {
      title: 'AI',
      dataIndex: 'aiGenerated',
      width: 70, align: 'center',
      render: (v: boolean) => v
        ? <Tag color="purple" style={{ borderRadius: 20, fontSize: 10, fontWeight: 700 }}>AI</Tag>
        : null,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 130,
      render: (v: ArticleStatus) => (
        <span style={{
          ...statusPillStyle[v],
          padding: '3px 12px',
          borderRadius: 20,
          fontSize: 12,
          fontWeight: 600,
          display: 'inline-block',
        }}>
          {statusLabel[v]}
        </span>
      ),
    },
    {
      title: '',
      key: 'action',
      width: 140,
      render: (_, record) => (
        <Space>
          <Tooltip title="Xem">
            <Button size="small" icon={<EyeOutlined />} onClick={() => setViewing(record)} />
          </Tooltip>
          <Tooltip title="Sửa">
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)} />
          </Tooltip>
          <Popconfirm
            title="Xóa bài viết?"
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(record.id)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const handleTableChange = (pagination: TablePaginationConfig) => {
    setPage(pagination.current ?? 1)
    setPageSize(pagination.pageSize ?? 20)
  }

  return (
    <>
      <PageHeader
        title="Bài viết SEO"
        breadcrumbs={[{ title: 'SEO' }, { title: 'Bài viết' }]}
        actions={
          <>
            <Button onClick={() => refetch()}>Tải lại</Button>
            <Button icon={<RobotOutlined />} onClick={() => setGenerateOpen(true)}>Sinh bài AI</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Thêm bài viết</Button>
          </>
        }
      >
        <Space wrap style={{ marginBottom: showAdvanced ? 8 : 0 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm bài viết..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            style={{ width: '100%', minWidth: 200, maxWidth: 280 }}
          />
          <Select
            allowClear
            placeholder="Khách hàng"
            value={filterCustomerId}
            showSearch optionFilterProp="label"
            onChange={(v: number) => { setFilterCustomerId(v); setFilterKeywordId(undefined); setPage(1) }}
            style={{ width: 200 }}
            options={customers.map(c => ({ value: c.id, label: c.name }))}
          />
          <Select
            allowClear
            placeholder="Trạng thái"
            value={status}
            options={statusOptions}
            onChange={value => { setStatus(value); setPage(1) }}
            style={{ width: 160 }}
          />
          <Select
            value={sort}
            options={sortOptions}
            onChange={value => { setSort(value); setPage(1) }}
            style={{ width: 170 }}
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
            <Row gutter={[12, 12]} align="bottom">
              <Col xs={24} sm={12} lg={6}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Từ khóa</div>
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder="Tất cả từ khóa"
                  value={filterKeywordId}
                  options={keywordOptions}
                  onChange={value => { setFilterKeywordId(value); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12} lg={5}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Nhóm</div>
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder="Tất cả nhóm"
                  value={filterCategoryId}
                  options={categoryOptions}
                  onChange={value => { setFilterCategoryId(value); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12} lg={4}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Nguồn</div>
                <Select
                  allowClear
                  placeholder="Tất cả"
                  value={filterAiGenerated}
                  options={[{ value: true, label: 'AI tạo' }, { value: false, label: 'Thủ công' }]}
                  onChange={value => { setFilterAiGenerated(value); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12} lg={5}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Ngày tạo</div>
                <Space.Compact style={{ width: '100%' }}>
                  <DatePicker
                    allowClear format="DD/MM/YYYY" placeholder="Từ ngày"
                    value={createdFrom ? dayjs(createdFrom) : null}
                    maxDate={createdTo ? dayjs(createdTo) : undefined}
                    onChange={value => { setCreatedFrom(value?.format('YYYY-MM-DD')); setPage(1) }}
                    style={{ width: '50%' }}
                  />
                  <DatePicker
                    allowClear format="DD/MM/YYYY" placeholder="Đến ngày"
                    value={createdTo ? dayjs(createdTo) : null}
                    minDate={createdFrom ? dayjs(createdFrom) : undefined}
                    onChange={value => { setCreatedTo(value?.format('YYYY-MM-DD')); setPage(1) }}
                    style={{ width: '50%' }}
                  />
                </Space.Compact>
              </Col>
              <Col xs={24} sm={12} lg={4}>
                <div style={{ marginBottom: 4, fontSize: 12, color: '#595959' }}>Số từ</div>
                <Space.Compact style={{ width: '100%' }}>
                  <InputNumber
                    min={0} placeholder="Từ"
                    value={minWords}
                    onChange={value => { setMinWords(value ?? undefined); setPage(1) }}
                    style={{ width: '50%' }}
                  />
                  <InputNumber
                    min={0} placeholder="Đến"
                    value={maxWords}
                    onChange={value => { setMaxWords(value ?? undefined); setPage(1) }}
                    style={{ width: '50%' }}
                  />
                </Space.Compact>
              </Col>
            </Row>
          </Card>
        )}
      </PageHeader>

      <Tabs
        activeKey={activeView}
        onChange={v => setActiveView(v as 'list' | 'kanban')}
        type="card"
        tabBarExtraContent={
          <Tag color="blue" style={{ marginBottom: 8 }}>
            Tổng: {data?.total ?? 0} bài viết
          </Tag>
        }
        items={[
          {
            key: 'list',
            label: <span><UnorderedListOutlined /> Dạng danh sách</span>,
            children: (
              <Card styles={{ body: { padding: 0 } }}>
                <Table
                  rowKey="id"
                  columns={columns}
                  dataSource={data?.items ?? []}
                  loading={isLoading || deleteMutation.isPending}
                  pagination={{ current: page, pageSize, total: data?.total ?? 0, showSizeChanger: true }}
                  onChange={handleTableChange}
                />
              </Card>
            ),
          },
          {
            key: 'kanban',
            label: <span><AppstoreOutlined /> Phễu Kanban</span>,
            children: (
              <Row gutter={[12, 12]} style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 8, minHeight: 'calc(100vh - 340px)' }}>
                {STATUS_COLS.map(col => {
                  const colItems = (data?.items ?? []).filter(a => a.status === col.value)
                  return (
                    <Col key={col.value} style={{ minWidth: 280, maxWidth: 360, flex: 1 }}>
                      <div style={{
                        background: '#f5f5f5',
                        borderRadius: 8,
                        padding: 12,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        borderTop: `4px solid ${col.borderColor}`,
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                          <div>
                            <Tag color={statusColor[col.value]} style={{ marginBottom: 2 }}>{col.label}</Tag>
                            <div style={{ fontSize: 11, color: '#8c8c8c' }}>{col.desc}</div>
                          </div>
                          <Badge count={colItems.length} showZero color="#bfbfbf" />
                        </div>

                        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {colItems.length === 0 ? (
                            <div style={{ padding: '24px 0', textAlign: 'center', background: '#fafafa', borderRadius: 6, border: '1px dashed #e8e8e8' }}>
                              <FileTextOutlined style={{ color: '#d9d9d9', fontSize: 20 }} />
                              <div style={{ fontSize: 12, color: '#bfbfbf', marginTop: 4 }}>Không có bài viết</div>
                            </div>
                          ) : colItems.map(article => (
                            <Card key={article.id} size="small" hoverable
                              styles={{ body: { padding: '10px 12px' } }}
                              style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.06)', borderRadius: 6 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div
                                    style={{ fontWeight: 600, fontSize: 13, cursor: 'pointer', color: '#1677ff', marginBottom: 4, lineHeight: 1.4 }}
                                    onClick={() => setViewing(article)}
                                  >
                                    {article.title}
                                  </div>
                                  {article.keyword?.keyword && (
                                    <Tag color="blue" style={{ fontSize: 11, marginBottom: 4 }}>{article.keyword.keyword}</Tag>
                                  )}
                                  {article.aiGenerated && (
                                    <Tag color="purple" style={{ fontSize: 11 }}>AI</Tag>
                                  )}
                                  <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 4 }}>
                                    {article.wordCount} từ
                                    {article.category?.name && ` · ${article.category.name}`}
                                    {article.readTimeMinutes && ` · ${article.readTimeMinutes} phút đọc`}
                                  </div>
                                </div>
                                <Dropdown trigger={['click']} menu={{
                                  items: [
                                    { key: 'view',   label: 'Xem chi tiết', icon: <EyeOutlined />,    onClick: () => setViewing(article) },
                                    { key: 'edit',   label: 'Sửa',          icon: <EditOutlined />,   onClick: () => openEdit(article) },
                                    { key: 'delete', label: 'Xóa', danger: true, icon: <DeleteOutlined />,
                                      onClick: () => Modal.confirm({
                                        title: 'Xóa bài viết?',
                                        okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
                                        onOk: () => deleteMutation.mutate(article.id),
                                      })
                                    },
                                  ],
                                }}>
                                  <Button size="small" type="text" icon={<EllipsisOutlined />} />
                                </Dropdown>
                              </div>

                              {article.featuredImageUrl && !isVideoUrl(article.featuredImageUrl) && (
                                <div style={{ marginTop: 8 }}>
                                  <Image
                                    src={resolveMediaUrl(article.featuredImageUrl)}
                                    alt={article.title}
                                    style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 4 }}
                                    fallback="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='260' height='120'><rect width='100%25' height='100%25' fill='%23f5f5f5'/></svg>"
                                  />
                                </div>
                              )}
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

      <Modal
        title={editing ? 'Sửa bài viết' : 'Thêm bài viết'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText={editing ? 'Cập nhật' : 'Thêm'}
        confirmLoading={saveMutation.isPending}
        width={900}
      >
        <Form form={form} layout="vertical" onFinish={values => saveMutation.mutate(values)}>
          {/* Gán khách hàng — chọn để lọc keyword */}
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label={<span style={{ fontWeight: 600 }}><UserOutlined style={{ marginRight: 4, color: '#1677ff' }} />Khách hàng</span>}
              >
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder="Chọn KH để lọc từ khóa..."
                  value={formCustomerId}
                  onChange={(v: number | undefined) => {
                    setFormCustomerId(v)
                    form.setFieldValue('keywordId', undefined)
                  }}
                  options={customers.map(c => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="title" label={<span style={{ fontWeight: 600 }}>Tiêu đề bài viết</span>}
                rules={[{ required: true, message: 'Nhập tiêu đề' }]}>
                <Input maxLength={500} />
              </Form.Item>
            </Col>
          </Row>

          <Space.Compact style={{ width: '100%', gap: 12 }}>
            <Form.Item name="keywordId" label={
              <span>
                Từ khóa{' '}
                {formCustomerId
                  ? <Tag color="blue" style={{ fontSize: 10, marginLeft: 4 }}>Theo khách hàng</Tag>
                  : <Tag style={{ fontSize: 10, marginLeft: 4 }}>Tất cả</Tag>}
              </span>
            } rules={[{ required: true, message: 'Chọn từ khóa' }]} style={{ flex: 1 }}>
              <Select
                showSearch
                optionFilterProp="label"
                options={keywordOptions}
                popupRender={menu => (
                  <>
                    {menu}
                    <Divider style={{ margin: '8px 0' }} />
                    <Space.Compact style={{ width: '100%' }}>
                      <Input
                        placeholder="Thêm từ khóa mới"
                        value={newKeywordName}
                        onChange={e => setNewKeywordName(e.target.value)}
                        onKeyDown={e => e.stopPropagation()}
                      />
                      <Button icon={<PlusCircleOutlined />} onClick={createKeywordQuick}>Thêm</Button>
                    </Space.Compact>
                  </>
                )}
              />
            </Form.Item>
            <Form.Item name="categoryId" label="Nhóm" style={{ flex: 1 }}>
              <Select
                allowClear
                options={categoryOptions}
                popupRender={menu => (
                  <>
                    {menu}
                    <Divider style={{ margin: '8px 0' }} />
                    <Space.Compact style={{ width: '100%' }}>
                      <Input
                        placeholder="Thêm nhóm mới"
                        value={newCategoryName}
                        onChange={e => setNewCategoryName(e.target.value)}
                        onKeyDown={e => e.stopPropagation()}
                      />
                      <Button icon={<PlusCircleOutlined />} onClick={createCategoryQuick}>Thêm</Button>
                    </Space.Compact>
                  </>
                )}
              />
            </Form.Item>
            <Form.Item name="status" label="Trạng thái" style={{ width: 160 }}>
              <Select options={statusOptions} />
            </Form.Item>
          </Space.Compact>

          <Form.Item name="slug" label="Slug">
            <Input placeholder="Tự tạo từ tiêu đề nếu bỏ trống" />
          </Form.Item>
          <Form.Item name="metaDescription" label="Meta description">
            <Input.TextArea rows={2} maxLength={300} showCount />
          </Form.Item>
          <Form.Item name="metaKeywords" label="Meta keywords">
            <Input />
          </Form.Item>
          <Form.Item label="Ảnh/video đại diện">
            <Space.Compact style={{ width: '100%' }}>
              <Form.Item name="featuredImageUrl" noStyle>
                <Input placeholder="Dán URL ảnh/video hoặc tải file từ máy" />
              </Form.Item>
              <Upload
                accept="image/*,video/*"
                showUploadList={false}
                customRequest={uploadMedia}
              >
                <Button loading={uploadingMedia} icon={<UploadOutlined />}>Tải lên</Button>
              </Upload>
            </Space.Compact>
          </Form.Item>
          <Form.Item shouldUpdate noStyle>
            {({ getFieldValue }) => {
              const mediaUrl = getFieldValue('featuredImageUrl') as string | undefined
              if (!mediaUrl) return null
              const previewUrl = resolveMediaUrl(mediaUrl)
              const isVideo = isVideoUrl(previewUrl)
              return (
                <div style={{ marginTop: -12, marginBottom: 16 }}>
                  {isVideo ? (
                    <video src={previewUrl} controls style={{ width: '100%', maxHeight: 260, borderRadius: 8, background: '#000' }} />
                  ) : (
                    <Image
                      src={previewUrl}
                      alt="Ảnh đại diện"
                      style={{ maxHeight: 260, objectFit: 'cover', borderRadius: 8 }}
                      fallback="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='640' height='260'><rect width='100%25' height='100%25' fill='%23f5f5f5'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23999' font-family='Arial' font-size='18'>Không tải được ảnh</text></svg>"
                    />
                  )}
                </div>
              )
            }}
          </Form.Item>
          <Form.Item name="content" label="Nội dung" rules={[{ required: true, message: 'Nhập nội dung' }]}>
            <Input.TextArea rows={12} />
          </Form.Item>
          <Form.Item name="reviewNote" label="Ghi chú duyệt">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Sinh bài viết AI"
        open={generateOpen}
        onCancel={() => setGenerateOpen(false)}
        onOk={() => generateForm.submit()}
        okText="Sinh bài"
        confirmLoading={generateMutation.isPending}
      >
        <Form form={generateForm} layout="vertical" onFinish={values => generateMutation.mutate(values)}>
          <Form.Item name="keywordId" label="Từ khóa" rules={[{ required: true, message: 'Chọn từ khóa' }]}>
            <Select showSearch optionFilterProp="label" options={keywordOptions} />
          </Form.Item>
          <Form.Item name="categoryId" label="Nhóm">
            <Select allowClear options={categoryOptions} />
          </Form.Item>
          <Form.Item name="title" label="Tiêu đề">
            <Input placeholder="Bỏ trống để dùng từ khóa làm tiêu đề" />
          </Form.Item>
          <Form.Item name="instructions" label="Yêu cầu thêm">
            <Input.TextArea rows={4} placeholder="Tone, cấu trúc, sản phẩm cần nhấn mạnh..." />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title="Chi tiết bài viết"
        open={!!viewing}
        onClose={() => setViewing(null)}
        width={900}
        loading={detailLoading}
        extra={detail && (
          <Button icon={<EditOutlined />} onClick={() => openEdit(detail)}>
            Sửa
          </Button>
        )}
      >
        {detail && (
          <Space direction="vertical" size={18} style={{ width: '100%' }}>
            <div>
              <Title level={4} style={{ marginTop: 0, marginBottom: 8 }}>{detail.title}</Title>
              <Space wrap>
                <Tag color={statusColor[detail.status]}>{statusLabel[detail.status]}</Tag>
                {detail.aiGenerated && <Tag color="purple">AI{detail.aiModel ? ` - ${detail.aiModel}` : ''}</Tag>}
                <Tag>{detail.wordCount} từ</Tag>
                {detail.readTimeMinutes && <Tag>{detail.readTimeMinutes} phút đọc</Tag>}
              </Space>
            </div>

            {detail.featuredImageUrl && (
              isVideoUrl(detail.featuredImageUrl) ? (
                <video
                  src={resolveMediaUrl(detail.featuredImageUrl)}
                  controls
                  style={{ width: '100%', maxHeight: 360, borderRadius: 8, background: '#000' }}
                />
              ) : (
                <Image
                  src={resolveMediaUrl(detail.featuredImageUrl)}
                  alt={detail.title}
                  width="100%"
                  style={{ maxHeight: 360, objectFit: 'cover', borderRadius: 8 }}
                  fallback="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='900' height='320'><rect width='100%25' height='100%25' fill='%23f5f5f5'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23999' font-family='Arial' font-size='20'>Không tải được ảnh</text></svg>"
                />
              )
            )}

            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Từ khóa">
                {detail.keyword?.keyword ? <Tag color="blue">{detail.keyword.keyword}</Tag> : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Nhóm">
                {detail.category?.name ?? '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Slug" span={2}>
                <Text copyable>{detail.slug ?? '-'}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Meta keywords" span={2}>
                {detail.metaKeywords ?? '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày tạo">
                {formatDate(detail.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Người tạo">
                {detail.createdBy || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày sửa">
                {formatDate(detail.modifiedAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Người sửa">
                {detail.modifiedBy || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Ngày xuất bản">
                {formatDate(detail.publishedAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Lượt xem">
                {detail.viewCount ?? 0}
              </Descriptions.Item>
            </Descriptions>

            {detail.metaDescription && (
              <div>
                <Text strong>Meta description</Text>
                <Paragraph style={{ marginTop: 6, marginBottom: 0 }}>
                  {detail.metaDescription}
                </Paragraph>
              </div>
            )}

            {detail.reviewNote && (
              <div>
                <Text strong>Ghi chú duyệt</Text>
                <Paragraph style={{ marginTop: 6, marginBottom: 0 }}>
                  {detail.reviewNote}
                </Paragraph>
              </div>
            )}

            {detail.aiPrompt && (
              <div>
                <Text strong>Prompt AI</Text>
                <Paragraph style={{ marginTop: 6, marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                  {detail.aiPrompt}
                </Paragraph>
              </div>
            )}

            <Divider plain>Nội dung</Divider>
            <Space wrap>
              <Button onClick={() => navigator.clipboard.writeText(detail.content ?? '')}>
                Sao chép nội dung
              </Button>
            </Space>
            <div
              style={{
                whiteSpace: 'pre-wrap',
                lineHeight: 1.75,
                padding: 16,
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                background: '#fff',
              }}
            >
              {detail.content}
            </div>
          </Space>
        )}
      </Drawer>
    </>
  )
}
