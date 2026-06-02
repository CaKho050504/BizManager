import { useState, useEffect } from 'react'
import {
  Alert, Badge, Button, Card, Col, DatePicker,
  Descriptions, Divider, Drawer, Empty, Input, InputNumber, List, Row,
  Select, Skeleton, Space, Spin, Statistic, Table, Tag, Tooltip, Typography, message
} from 'antd'
import {
  CloseOutlined, FileTextOutlined, FilterOutlined, GlobalOutlined,
  ReloadOutlined, SearchOutlined, SortAscendingOutlined, TrophyOutlined,
  CalendarOutlined, CopyOutlined, BookOutlined,

} from '@ant-design/icons'
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { RangePicker } = DatePicker
const { Text } = Typography

const COLORS      = ['#0ea5e9','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316','#ec4899']
const TIER_COLORS = ['#f59e0b','#10b981','#0ea5e9','#8b5cf6','#06b6d4','#e2e8f0']

const ARTICLE_STATUS_COLOR: Record<string, string> = {
  'Đã đăng': 'green', 'Chờ duyệt': 'orange', 'Đang làm': 'blue', 'Nháp': 'default',
}
const ARTICLE_STATUS_HEX: Record<string, string> = {
  'Đã đăng': '#10b981', 'Chờ duyệt': '#fa8c16', 'Đang làm': '#0ea5e9', 'Nháp': '#94a3b8',
}

interface KeywordItem {
  id: number; keyword?: string; group?: string
  currentRank?: number; lastRank?: number; link?: string
  status: string; createdAt?: string; lastIndexDate?: string
}

// ── Rank badge ────────────────────────────────────────────────────────────────
function rankBadge(current?: number, last?: number) {
  if (!current) return <Tag color="default" style={{ fontSize: 11 }}>Chưa có</Tag>
  const color = current <= 3 ? 'gold' : current <= 10 ? 'green' : current <= 30 ? 'blue' : 'default'
  const diff  = last != null ? last - current : 0
  const trend = diff > 0
    ? <span style={{ color: '#52c41a', fontSize: 10, marginLeft: 2 }}>▲{diff}</span>
    : diff < 0
    ? <span style={{ color: '#ef4444', fontSize: 10, marginLeft: 2 }}>▼{Math.abs(diff)}</span>
    : null
  return (
    <Space size={4}>
      <Tag color={color} style={{ fontWeight: 700, minWidth: 36, textAlign: 'center' }}>#{current}</Tag>
      {trend}
    </Space>
  )
}

// ── Active filter tags ────────────────────────────────────────────────────────
function ActiveFilters({ filters, onRemove }: {
  filters: { key: string; label: string; value: string }[]
  onRemove: (key: string) => void
}) {
  if (filters.length === 0) return null
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 0' }}>
      <Text type="secondary" style={{ fontSize: 12, lineHeight: '22px' }}>Đang lọc:</Text>
      {filters.map(f => (
        <Tag key={f.key} closable onClose={() => onRemove(f.key)}
          style={{ borderRadius: 12, fontSize: 12 }} color="blue">
          {f.label}: {f.value}
        </Tag>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// KEYWORDS TAB
// ─────────────────────────────────────────────────────────────────────────────
function KeywordsTab({ reportData, isReportLoading }: { reportData: any; isReportLoading: boolean }) {
  const navigate = useNavigate()
  const [search, setSearch]         = useState('')
  const [tempSearch, setTempSearch] = useState('')
  const [status, setStatus]         = useState<string | undefined>()
  const [group, setGroup]           = useState<string | undefined>()
  const [tier, setTier]             = useState<string | undefined>()
  const [minRank, setMinRank]       = useState<number | null>(null)
  const [maxRank, setMaxRank]       = useState<number | null>(null)
  const [sortBy, setSortBy]         = useState<string>('rank')
  const [sortDir, setSortDir]       = useState<'asc' | 'desc'>('asc')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [page, setPage]             = useState(1)
  const [pageSize, setPageSize]     = useState(20)

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(tempSearch)
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [tempSearch])

  // Drawer xem chi tiết từ khóa + bài viết
  const [viewKw, setViewKw]         = useState<KeywordItem | null>(null)

  const params = {
    search:  search  || undefined,
    status,
    group,
    tier,
    minRank: minRank ?? undefined,
    maxRank: maxRank ?? undefined,
    sortBy,
    sortDir,
    page,
    pageSize,
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['portal-seo-keywords', params],
    queryFn:  () => api.get('/portal/seo/keywords', { params }).then(r => r.data),
    staleTime: 60_000,
  })

  // Bài viết theo keyword đang xem
  const { data: kwArticles = [], isLoading: kwArticlesLoading } = useQuery({
    queryKey: ['portal-kw-articles', viewKw?.id],
    queryFn:  () => api.get('/portal/seo/articles', { params: { keywordId: viewKw!.id, pageSize: 50 } })
                      .then(r => r.data.items as any[]),
    enabled: !!viewKw,
    staleTime: 30_000,
  })

  const stats  = data?.stats
  const items  = data?.items ?? []
  const groups: string[] = data?.groups ?? []

  function resetAll() {
    setTempSearch(''); setStatus(undefined); setGroup(undefined); setTier(undefined)
    setMinRank(null); setMaxRank(null); setSortBy('rank'); setSortDir('asc')
    setPage(1)
  }

  // Active filter tags
  const activeFilters = [
    status   && { key: 'status',  label: 'Trạng thái', value: status === 'active' ? 'Đang theo dõi' : 'Tạm dừng' },
    group    && { key: 'group',   label: 'Nhóm',       value: group },
    tier     && { key: 'tier',    label: 'Top',        value: tier === 'top3' ? 'Top 3' : tier === 'top10' ? 'Top 10' : tier === 'top30' ? 'Top 30' : 'Chưa có hạng' },
    (minRank || maxRank) && { key: 'rank', label: 'Hạng', value: `${minRank ?? '1'}–${maxRank ?? '∞'}` },
  ].filter(Boolean) as { key: string; label: string; value: string }[]

  function removeFilter(key: string) {
    if (key === 'status') setStatus(undefined)
    if (key === 'group')  setGroup(undefined)
    if (key === 'tier')   setTier(undefined)
    if (key === 'rank')   { setMinRank(null); setMaxRank(null) }
    setPage(1)
  }

  const columns: import('antd').TableProps<KeywordItem>['columns'] = [
    {
      title: 'STT', width: 52, align: 'center' as const,
      render: (_: unknown, __: unknown, i: number) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Từ khóa', dataIndex: 'keyword',
      render: (v: string, r: KeywordItem) => (
        <div>
          <Space size={4}>
            <Button
              type="link" style={{ padding: 0, fontWeight: 700, fontSize: 13, height: 'auto', textAlign: 'left' }}
              onClick={() => setViewKw(r)}
            >
              {v}
            </Button>
            <Tooltip title="Xem các bài viết gắn với từ khóa này">
              <Button
                type="text"
                size="small"
                icon={<FileTextOutlined style={{ color: '#1677ff', fontSize: 13 }} />}
                style={{ padding: '0 4px', height: 22 }}
                onClick={() => navigate(`/portal/seo/articles?keyword=${encodeURIComponent(r.keyword || '')}`)}
              />
            </Tooltip>
          </Space>
          {r.group && <Tag style={{ marginLeft: 6, fontSize: 10, borderRadius: 10 }}>{r.group}</Tag>}
          {r.link && (
            <div style={{ marginTop: 2 }}>
              <a href={r.link} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: '#0ea5e9' }}>
                <GlobalOutlined style={{ marginRight: 3 }} />
                {r.link.replace(/^https?:\/\//, '').substring(0, 55)}
              </a>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Hạng hiện tại', dataIndex: 'currentRank', width: 140,
      sorter: true,
      render: (v?: number, r?: KeywordItem) => rankBadge(v, r?.lastRank),
    },
    {
      title: 'Hạng trước', dataIndex: 'lastRank', width: 95,
      render: (v?: number) => v ? <Tag>#{v}</Tag> : <Text type="secondary" style={{ fontSize: 11 }}>—</Text>,
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 120,
      render: (v: string) => (
        <Badge
          status={v === 'active' ? 'success' : 'default'}
          text={<span style={{ fontSize: 12 }}>{v === 'active' ? 'Đang theo dõi' : 'Tạm dừng'}</span>}
        />
      ),
    },
    {
      title: 'Cập nhật', dataIndex: 'lastIndexDate', width: 110,
      render: (v?: string) => v ? <span style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</span> : '—',
    },
  ]

  if (isError) return <Alert type="error" message="Không thể tải dữ liệu từ khóa" showIcon />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Stat Cards */}
      <Row gutter={[12, 12]}>
        {[
          { title: 'Tổng từ khóa',    value: stats?.total ?? 0,     color: '#0ea5e9', icon: <SearchOutlined /> },
          { title: 'Top 3',           value: stats?.top3 ?? 0,      color: '#f59e0b', icon: <TrophyOutlined /> },
          { title: 'Top 10',          value: stats?.top10 ?? 0,     color: '#52c41a', icon: <TrophyOutlined /> },
          { title: 'Chưa có thứ hạng', value: stats?.notRanked ?? 0, color: '#94a3b8', icon: <SearchOutlined /> },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Skeleton loading={isLoading} active paragraph={{ rows: 1 }}>
              <Card
                style={{ borderTop: `3px solid ${s.color}`, borderRadius: 8, cursor: 'pointer' }}
                onClick={() => {
                  if (i === 1) { setTier('top3'); setPage(1) }
                  else if (i === 2) { setTier('top10'); setPage(1) }
                  else if (i === 3) { setTier('unranked'); setPage(1) }
                  else { setTier(undefined); setPage(1) }
                }}
              >
                <Statistic
                  title={<span style={{ fontSize: 12, color: '#64748b' }}>{s.title}</span>}
                  value={s.value}
                  prefix={<span style={{ color: s.color, marginRight: 4 }}>{s.icon}</span>}
                  valueStyle={{ color: s.color, fontWeight: 800 }}
                />
              </Card>
            </Skeleton>
          </Col>
        ))}
      </Row>

      {/* Charts */}
      <Row gutter={[14, 14]}>
        <Col xs={24} md={16}>
          <Card title={<Text strong>Xu hướng thứ hạng (12 tháng)</Text>}
            styles={{ body: { padding: '12px' } }} loading={isReportLoading}
            style={{ borderRadius: 8 }}>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={reportData?.rankingTrend ?? []} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <RTooltip />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Line type="monotone" dataKey="top3"  name="Top 3"  stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="top10" name="Top 10" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="top20" name="Top 20" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card title={<Text strong>Phân bổ thứ hạng</Text>}
            styles={{ body: { padding: '12px' } }} loading={isReportLoading}
            style={{ borderRadius: 8, height: '100%' }}>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={(reportData?.keywordTiers ?? []).filter((t: any) => t.count > 0)}
                  dataKey="count" nameKey="tier" cx="50%" cy="50%"
                  innerRadius={50} outerRadius={80} paddingAngle={3}>
                  {(reportData?.keywordTiers ?? []).map((_: any, i: number) => (
                    <Cell key={i} fill={TIER_COLORS[i % TIER_COLORS.length]} />
                  ))}
                </Pie>
                <RTooltip formatter={(v: any) => [`${v} từ khóa`]} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </Col>
      </Row>

      {/* Filter panel */}
      <Card styles={{ body: { padding: '12px 16px' } }} style={{ borderRadius: 8 }}>
        {/* Basic filters */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Input.Search
            placeholder="Tìm từ khóa..."
            allowClear value={tempSearch}
            onChange={e => { setTempSearch(e.target.value) }}
            style={{ width: 220 }}
          />
          <Select allowClear placeholder="Trạng thái" value={status}
            onChange={v => { setStatus(v); setPage(1) }} style={{ width: 150 }}
            options={[
              { value: 'active',   label: '● Đang theo dõi' },
              { value: 'inactive', label: '○ Tạm dừng' },
            ]} />
          <Select allowClear placeholder="Nhóm TK" value={group}
            onChange={v => { setGroup(v); setPage(1) }} style={{ width: 150 }}
            options={groups.map(g => ({ value: g, label: g }))}
          />
          <Button
            icon={<FilterOutlined />}
            type={showAdvanced ? 'primary' : 'default'}
            onClick={() => setShowAdvanced(v => !v)}
          >
            Lọc nâng cao {(() => {
              const advancedCount = [tier && 1, (minRank || maxRank) && 1].filter(Boolean).length;
              return advancedCount > 0 && <Tag color="red" style={{ marginLeft: 4, fontSize: 10 }}>{advancedCount}</Tag>;
            })()}
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => { resetAll(); refetch() }} />
          <div style={{ marginLeft: 'auto' }}>
            <Space size={6}>
              <Text type="secondary" style={{ fontSize: 12 }}>Sắp xếp:</Text>
              <Select value={sortBy} onChange={setSortBy} size="small" style={{ width: 120 }}
                options={[
                  { value: 'rank',    label: 'Thứ hạng' },
                  { value: 'keyword', label: 'Từ khóa' },
                  { value: 'updated', label: 'Cập nhật' },
                ]} />
              <Tooltip title={sortDir === 'asc' ? 'Tăng dần' : 'Giảm dần'}>
                <Button size="small" icon={<SortAscendingOutlined />}
                  type={sortDir === 'asc' ? 'default' : 'primary'}
                  onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')} />
              </Tooltip>
            </Space>
          </div>
        </div>

        {/* Advanced filters panel */}
        {showAdvanced && (
          <>
            <Divider style={{ margin: '12px 0' }} />
            <Row gutter={[12, 8]} align="middle">
              <Col xs={24} sm={12} md={8}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Lọc nhanh theo top
                </Text>
                <Space size={6} wrap>
                  {[
                    { value: undefined, label: 'Tất cả' },
                    { value: 'top3',    label: 'Top 3',   color: '#f59e0b' },
                    { value: 'top10',   label: 'Top 10',  color: '#10b981' },
                    { value: 'top30',   label: 'Top 30',  color: '#0ea5e9' },
                    { value: 'unranked', label: 'Chưa hạng', color: '#94a3b8' },
                  ].map(t => (
                    <Tag
                      key={t.value ?? 'all'}
                      color={tier === t.value ? (t.color ?? 'blue') : 'default'}
                      style={{ cursor: 'pointer', borderRadius: 12, fontWeight: tier === t.value ? 700 : 400 }}
                      onClick={() => { setTier(t.value); setPage(1) }}
                    >
                      {t.label}
                    </Tag>
                  ))}
                </Space>
              </Col>
              <Col xs={24} sm={12} md={8}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Khoảng thứ hạng (từ — đến)
                </Text>
                <Space size={6}>
                  <InputNumber
                    min={1} max={200} placeholder="Từ hạng"
                    value={minRank} onChange={v => { setMinRank(v); setPage(1) }}
                    style={{ width: 100 }} size="small"
                  />
                  <Text>—</Text>
                  <InputNumber
                    min={1} max={200} placeholder="Đến hạng"
                    value={maxRank} onChange={v => { setMaxRank(v); setPage(1) }}
                    style={{ width: 100 }} size="small"
                  />
                </Space>
              </Col>
              <Col xs={24} sm={12} md={8} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 20 }}>
                <Button size="small" icon={<CloseOutlined />} onClick={resetAll}>
                  Xóa tất cả bộ lọc
                </Button>
              </Col>
            </Row>
          </>
        )}

        {/* Active filter chips */}
        <ActiveFilters filters={activeFilters} onRemove={removeFilter} />
      </Card>

      {/* Table */}
      <Card
        styles={{ body: { padding: 0 } }}
        title={
          <Space>
            <Text strong>Danh sách từ khóa SEO</Text>
            <Tag color="blue">{data?.total ?? 0}</Tag>
            {tier && <Tag color="orange">{tier === 'top3' ? 'Top 3' : tier === 'top10' ? 'Top 10' : tier === 'top30' ? 'Top 30' : 'Chưa có hạng'}</Tag>}
          </Space>
        }
        style={{ borderRadius: 8 }}
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={items as KeywordItem[]}
          loading={isLoading}
          size="small"
          scroll={{ x: 750 }}
          rowClassName={(r: KeywordItem) =>
            r.currentRank && r.currentRank <= 3 ? 'row-top3' :
            r.currentRank && r.currentRank <= 10 ? 'row-top10' : ''
          }
          pagination={{
            current: page, pageSize, total: data?.total ?? 0,
            showSizeChanger: true, showTotal: t => `${t} từ khóa`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps) },
          }}
        />
      </Card>

      {/* ── Drawer chi tiết từ khóa + bài viết (read-only) ───────────────────── */}
      <Drawer
        title={
          <Space>
            <SearchOutlined style={{ color: '#0ea5e9' }} />
            <Text strong style={{ fontSize: 15 }}>{viewKw?.keyword}</Text>
            {viewKw?.group && <Tag style={{ borderRadius: 10 }}>{viewKw.group}</Tag>}
          </Space>
        }
        open={!!viewKw}
        onClose={() => setViewKw(null)}
        width={580}
        footer={null}
      >
        {viewKw && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Thông tin chi tiết từ khóa */}
            <Card size="small" style={{ borderRadius: 8, background: '#f8fafc' }}>
              <Descriptions column={2} size="small" styles={{ label: { fontSize: 12, color: '#64748b' }, content: { fontSize: 13 } }}>
                <Descriptions.Item label="Thứ hạng hiện tại">
                  {rankBadge(viewKw.currentRank, viewKw.lastRank)}
                </Descriptions.Item>
                <Descriptions.Item label="Hạng trước">
                  {viewKw.lastRank ? <Tag>#{viewKw.lastRank}</Tag> : <Text type="secondary">—</Text>}
                </Descriptions.Item>
                <Descriptions.Item label="Trạng thái">
                  <Badge
                    status={viewKw.status === 'active' ? 'success' : 'default'}
                    text={viewKw.status === 'active' ? 'Đang theo dõi' : 'Tạm dừng'}
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Cập nhật">
                  {viewKw.lastIndexDate ? dayjs(viewKw.lastIndexDate).format('DD/MM/YYYY') : '—'}
                </Descriptions.Item>
                {viewKw.link && (
                  <Descriptions.Item label="URL trang đích" span={2}>
                    <a href={viewKw.link} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#0ea5e9' }}>
                      {viewKw.link}
                    </a>
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Card>

            {/* Bài viết liên quan */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <Space size={8}>
                  <FileTextOutlined style={{ color: '#1677ff' }} />
                  <Text strong>Bài viết liên quan</Text>
                  <Tag color={kwArticles.length > 0 ? 'blue' : 'default'}>{kwArticles.length} bài</Tag>
                </Space>
                {kwArticles.length > 0 && (
                  <Button 
                    type="link" 
                    size="small" 
                    style={{ padding: 0, fontSize: 12 }}
                    onClick={() => {
                      setViewKw(null)
                      navigate(`/portal/seo/articles?keyword=${encodeURIComponent(viewKw?.keyword || '')}`)
                    }}
                  >
                    Xem tất cả trong tab Bài viết
                  </Button>
                )}
              </div>
              {kwArticlesLoading ? (
                <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
              ) : kwArticles.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có bài viết nào cho từ khóa này"
                  style={{ padding: '20px 0' }}
                />
              ) : (
                <List
                  dataSource={kwArticles}
                  renderItem={(a: any) => (
                    <List.Item style={{ padding: '10px 0', alignItems: 'flex-start' }}>
                      <div style={{ width: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                          {a.link ? (
                            <a href={a.link} target="_blank" rel="noreferrer" 
                              style={{ 
                                fontSize: 13, 
                                fontWeight: 700, 
                                flex: 1, 
                                color: '#1e293b', 
                                transition: 'color 0.15s',
                                textDecoration: 'none'
                              }}
                              onMouseEnter={e => { e.currentTarget.style.color = '#1677ff'; e.currentTarget.style.textDecoration = 'underline'; }}
                              onMouseLeave={e => { e.currentTarget.style.color = '#1e293b'; e.currentTarget.style.textDecoration = 'none'; }}
                            >
                              {a.title || '(Chưa có tiêu đề)'}
                            </a>
                          ) : (
                            <Text strong style={{ fontSize: 13, flex: 1 }}>
                              {a.title || '(Chưa có tiêu đề)'}
                            </Text>
                          )}
                          <Tag color={
                            a.statusLabel === 'Đã đăng' ? 'green' :
                            a.statusLabel === 'Chờ duyệt' ? 'orange' :
                            a.statusLabel === 'Đang làm' ? 'blue' : 'default'
                          } style={{ flexShrink: 0 }}>{a.statusLabel}</Tag>
                        </div>
                        {a.link && (
                          <a href={a.link} target="_blank" rel="noreferrer"
                            style={{ fontSize: 11, color: '#0ea5e9', display: 'block', marginTop: 3 }}>
                            <GlobalOutlined style={{ marginRight: 3 }} />
                            {a.link.replace(/^https?:\/\//, '').substring(0, 55)}
                          </a>
                        )}
                        {a.metaDesc && (
                          <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 4 }}>
                            {a.metaDesc.substring(0, 100)}{a.metaDesc.length > 100 ? '...' : ''}
                          </Text>
                        )}
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                          Tạo: {a.createdAt ? dayjs(a.createdAt).format('DD/MM/YYYY') : '—'}
                          {a.finishedAt && <span style={{ marginLeft: 8, color: '#10b981' }}>· Hoàn thành: {dayjs(a.finishedAt).format('DD/MM/YYYY')}</span>}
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
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// ARTICLES TAB
// ─────────────────────────────────────────────────────────────────────────────
function ArticlesTab({ reportData, isReportLoading }: { reportData: any; isReportLoading: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const keywordParam = searchParams.get('keyword') || ''

  const [search, setSearch]         = useState('')
  const [tempSearch, setTempSearch] = useState('')
  const [status, setStatus]         = useState<string | undefined>()
  const [keyword, setKeyword]       = useState(keywordParam)
  const [tempKeyword, setTempKeyword] = useState(keywordParam)
  const [dateRange, setDateRange]   = useState<[Dayjs, Dayjs] | null>(null)
  const [sortBy, setSortBy]         = useState<string>('created')
  const [sortDir, setSortDir]       = useState<'asc' | 'desc'>('desc')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [page, setPage]             = useState(1)
  const [pageSize, setPageSize]     = useState(20)
  const [viewArtId, setViewArtId]   = useState<number | null>(null)

  const { data: detailArt, isFetching: detailArtLoading } = useQuery({
    queryKey: ['portal-seo-article-detail', viewArtId],
    enabled: !!viewArtId,
    queryFn: () => api.get(`/portal/seo/articles/${viewArtId}`).then(r => r.data),
  })

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(tempSearch)
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [tempSearch])

  // Debounce keyword input and sync with searchParams
  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(tempKeyword)
      const newParams = new URLSearchParams(searchParams)
      if (tempKeyword) {
        newParams.set('keyword', tempKeyword)
      } else {
        newParams.delete('keyword')
      }
      setSearchParams(newParams)
      setPage(1)
    }, 400)

    return () => clearTimeout(timer)
  }, [tempKeyword])

  // Đồng bộ state tempKeyword khi searchParams bên ngoài thay đổi (ví dụ click từ tab Từ khóa)
  useEffect(() => {
    const kw = searchParams.get('keyword') || ''
    setTempKeyword(kw)
    if (kw) {
      setShowAdvanced(true)
    }
  }, [searchParams])

  const params = {
    search:   search   || undefined,
    status,
    keyword:  keyword  || undefined,
    dateFrom: dateRange?.[0].startOf('day').toISOString(),
    dateTo:   dateRange?.[1].endOf('day').toISOString(),
    sortBy,
    sortDir,
    page,
    pageSize,
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['portal-seo-articles', params],
    queryFn:  () => api.get('/portal/seo/articles', { params }).then(r => r.data),
    staleTime: 60_000,
  })

  const items  = data?.items ?? []
  const statusCounts: { status: string; count: number }[] = data?.statusCounts ?? []

  function resetAll() {
    setTempSearch(''); setStatus(undefined); setTempKeyword(''); setDateRange(null)
    setSortBy('created'); setSortDir('desc'); setPage(1)
    setSearchParams({})
  }

  const activeFilters = [
    status    && { key: 'status',  label: 'Trạng thái', value: status === '3' ? 'Đã đăng' : status === '2' ? 'Chờ duyệt' : status === '1' ? 'Đang làm' : 'Nháp' },
    keyword   && { key: 'keyword', label: 'Từ khóa',    value: keyword },
    dateRange && { key: 'date',    label: 'Ngày tạo',   value: `${dateRange[0].format('DD/MM')} – ${dateRange[1].format('DD/MM/YY')}` },
  ].filter(Boolean) as { key: string; label: string; value: string }[]

  function removeFilter(key: string) {
    if (key === 'status')  setStatus(undefined)
    if (key === 'keyword') {
      setTempKeyword('')
    }
    if (key === 'date')    setDateRange(null)
    setPage(1)
  }

  const datePresets: { label: string; value: [Dayjs, Dayjs] }[] = [
    { label: '7 ngày qua',  value: [dayjs().subtract(6, 'day'), dayjs()] },
    { label: 'Tháng này',   value: [dayjs().startOf('month'), dayjs()] },
    { label: 'Tháng trước', value: [dayjs().subtract(1,'month').startOf('month'), dayjs().subtract(1,'month').endOf('month')] },
    { label: '3 tháng',     value: [dayjs().subtract(2,'month').startOf('month'), dayjs()] },
  ]

  const columns = [
    {
      title: 'STT', width: 52, align: 'center' as const,
      render: (_: unknown, __: unknown, i: number) => (page - 1) * pageSize + i + 1,
    },
    {
      title: 'Tiêu đề bài viết',
      render: (_: unknown, r: any) => (
        <div>
          <Button
            type="link"
            style={{ padding: 0, fontWeight: 700, fontSize: 13, height: 'auto', textAlign: 'left', color: '#1e293b' }}
            onClick={() => setViewArtId(r.id)}
            onMouseEnter={e => { e.currentTarget.style.color = '#1677ff'; }}
            onMouseLeave={e => { e.currentTarget.style.color = '#1e293b'; }}
          >
            {r.title || '(Chưa có tiêu đề)'}
          </Button>
          {r.keyword && <Tag style={{ marginLeft: 6, fontSize: 10, borderRadius: 10 }}>{r.keyword}</Tag>}
          {r.link && (
            <div style={{ marginTop: 2 }}>
              <a href={r.link} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: '#0ea5e9' }}>
                <GlobalOutlined style={{ marginRight: 3 }} />
                {r.link.replace(/^https?:\/\//, '').substring(0, 55)}
              </a>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái', dataIndex: 'statusLabel', width: 120,
      render: (v: string) => <Tag color={ARTICLE_STATUS_COLOR[v] ?? 'default'}>{v}</Tag>,
    },
    {
      title: 'Ngày tạo', dataIndex: 'createdAt', width: 105, sorter: true,
      render: (v?: string) => v ? <span style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</span> : '—',
    },
    {
      title: 'Hoàn thành', dataIndex: 'finishedAt', width: 105,
      render: (v?: string) => v
        ? <span style={{ fontSize: 12, color: '#10b981' }}>{dayjs(v).format('DD/MM/YYYY')}</span>
        : <Text type="secondary" style={{ fontSize: 11 }}>Chưa xong</Text>,
    },
  ]

  if (isError) return <Alert type="error" message="Không thể tải dữ liệu bài viết" showIcon />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Status summary chips */}
      {statusCounts.length > 0 && (
        <Card size="small" style={{ borderRadius: 8 }} styles={{ body: { padding: '10px 16px' } }}>
          <Space wrap size={12}>
            <Text type="secondary" style={{ fontSize: 12 }}>Tổng quan:</Text>
            {statusCounts.map((s, i) => (
              <Space key={i} size={4} style={{ cursor: 'pointer' }}
                onClick={() => { setStatus(s.status === 'Đã đăng' ? '3' : s.status === 'Chờ duyệt' ? '2' : s.status === 'Đang làm' ? '1' : '0'); setPage(1) }}>
                <Tag color={ARTICLE_STATUS_COLOR[s.status] ?? 'default'}>{s.status}</Tag>
                <Text strong style={{ fontSize: 12, color: ARTICLE_STATUS_HEX[s.status] }}>{s.count}</Text>
              </Space>
            ))}
          </Space>
        </Card>
      )}

      {/* Charts */}
      <Row gutter={[14, 14]}>
        <Col xs={24} md={15}>
          <Card title={<Text strong>Bài viết mới theo tháng</Text>}
            styles={{ body: { padding: '12px' } }} loading={isReportLoading} style={{ borderRadius: 8 }}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={reportData?.monthlyArticles ?? []} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <RTooltip />
                <Legend iconType="rect" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="total" name="Tổng" fill="#0ea5e9" radius={[4,4,0,0]} />
                <Bar dataKey="ai"    name="AI"   fill="#8b5cf6" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} md={9}>
          <Card title={<Text strong>Theo trạng thái</Text>}
            styles={{ body: { padding: '12px' } }} loading={isReportLoading}
            style={{ borderRadius: 8, height: '100%' }}>
            <ResponsiveContainer width="100%" height={220}>
              {reportData?.articleByStatus?.length > 0 ? (
                <PieChart>
                  <Pie data={reportData.articleByStatus}
                    dataKey="count" nameKey="statusLabel"
                    cx="50%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={3}>
                    {reportData.articleByStatus.map((e: any, i: number) => (
                      <Cell key={i} fill={ARTICLE_STATUS_HEX[e.statusLabel] ?? COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <RTooltip formatter={(v: any) => [`${v} bài`]} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              ) : (
                <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />
                </div>
              )}
            </ResponsiveContainer>
          </Card>
        </Col>
      </Row>

      {/* Filter panel */}
      <Card styles={{ body: { padding: '12px 16px' } }} style={{ borderRadius: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Input.Search
            placeholder="Tìm tiêu đề bài viết..."
            allowClear value={tempSearch}
            onChange={e => { setTempSearch(e.target.value) }}
            style={{ width: 230 }}
          />
          <Select allowClear placeholder="Trạng thái" value={status}
            onChange={v => { setStatus(v); setPage(1) }} style={{ width: 140 }}
            options={[
              { value: '3', label: '✓ Đã đăng' },
              { value: '2', label: '⏳ Chờ duyệt' },
              { value: '1', label: '✎ Đang làm' },
              { value: '0', label: '○ Nháp' },
            ]} />
          <Button
            icon={<FilterOutlined />}
            type={showAdvanced ? 'primary' : 'default'}
            onClick={() => setShowAdvanced(v => !v)}
          >
            Lọc nâng cao {(() => {
              const advancedCount = [keyword && 1, dateRange && 1].filter(Boolean).length;
              return advancedCount > 0 && <Tag color="red" style={{ marginLeft: 4, fontSize: 10 }}>{advancedCount}</Tag>;
            })()}
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => { resetAll(); refetch() }} />
          <div style={{ marginLeft: 'auto' }}>
            <Space size={6}>
              <Text type="secondary" style={{ fontSize: 12 }}>Sắp xếp:</Text>
              <Select value={sortBy} onChange={setSortBy} size="small" style={{ width: 120 }}
                options={[
                  { value: 'created',  label: 'Ngày tạo' },
                  { value: 'finished', label: 'Hoàn thành' },
                  { value: 'status',   label: 'Trạng thái' },
                  { value: 'title',    label: 'Tiêu đề' },
                ]} />
              <Tooltip title={sortDir === 'asc' ? 'Tăng dần' : 'Giảm dần'}>
                <Button size="small" icon={<SortAscendingOutlined />}
                  type={sortDir === 'asc' ? 'default' : 'primary'}
                  onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')} />
              </Tooltip>
            </Space>
          </div>
        </div>

        {/* Advanced filters */}
        {showAdvanced && (
          <>
            <Divider style={{ margin: '12px 0' }} />
            <Row gutter={[12, 8]} align="middle">
              <Col xs={24} sm={12} md={8}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Tìm theo từ khóa liên quan
                </Text>
                <Input
                  prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                  placeholder="Nhập tên từ khóa..."
                  allowClear value={tempKeyword}
                  onChange={e => setTempKeyword(e.target.value)}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12} md={10}>
                <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Khoảng ngày tạo
                </Text>
                <RangePicker
                  value={dateRange}
                  presets={datePresets}
                  format="DD/MM/YYYY"
                  onChange={val => { setDateRange(val as [Dayjs, Dayjs] | null); setPage(1) }}
                  style={{ width: '100%' }}
                />
              </Col>
              <Col xs={24} sm={12} md={6} style={{ display: 'flex', alignItems: 'flex-end', paddingTop: 20 }}>
                <Button size="small" icon={<CloseOutlined />} onClick={resetAll}>
                  Xóa tất cả bộ lọc
                </Button>
              </Col>
            </Row>
          </>
        )}

        <ActiveFilters filters={activeFilters} onRemove={removeFilter} />
      </Card>

      {/* Table */}
      <Card
        styles={{ body: { padding: 0 } }}
        style={{ borderRadius: 8 }}
        title={
          <Space>
            <Text strong>Danh sách bài viết SEO</Text>
            <Tag color="blue">{data?.total ?? 0} bài</Tag>
            {status && <Tag color={ARTICLE_STATUS_COLOR[status === '3' ? 'Đã đăng' : status === '2' ? 'Chờ duyệt' : status === '1' ? 'Đang làm' : 'Nháp'] ?? 'default'}>
              {status === '3' ? 'Đã đăng' : status === '2' ? 'Chờ duyệt' : status === '1' ? 'Đang làm' : 'Nháp'}
            </Tag>}
          </Space>
        }
      >
        <Table
          rowKey="id" columns={columns} dataSource={items}
          loading={isLoading} size="small" scroll={{ x: 700 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy bài viết nào phù hợp" /> }}
          pagination={{
            current: page, pageSize, total: data?.total ?? 0,
            showSizeChanger: true, showTotal: t => `${t} bài viết`,
            onChange: (p, ps) => { setPage(p); setPageSize(ps) },
          }}
        />
      </Card>

      {/* ── Drawer chi tiết bài viết (read-only) ───────────────────── */}
      <Drawer
        title={
          <Space>
            <FileTextOutlined style={{ color: '#fa8c16' }} />
            <Text strong style={{ fontSize: 16 }}>Chi tiết bài viết SEO</Text>
            {detailArt && (
              <Tag color={ARTICLE_STATUS_COLOR[detailArt.statusLabel] ?? 'default'} style={{ borderRadius: 12, marginLeft: 8 }}>
                {detailArt.statusLabel}
              </Tag>
            )}
          </Space>
        }
        open={!!viewArtId}
        onClose={() => setViewArtId(null)}
        width={760}
        footer={null}
        destroyOnClose
      >
        {detailArtLoading ? (
          <div style={{ padding: '60px 0', textAlign: 'center' }}><Spin size="large" /></div>
        ) : detailArt ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Tiêu đề chính */}
            <div>
              <span style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Tiêu đề bài viết</span>
              <Text strong style={{ fontSize: 18, display: 'block', color: '#0f172a', lineHeight: 1.4, marginTop: 4 }}>
                {detailArt.title || '(Chưa có tiêu đề)'}
              </Text>
              {detailArt.keyword && (
                <div style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 11, color: '#64748b', marginRight: 8, fontWeight: 600 }}>Từ khóa liên quan:</span>
                  <Tag color="blue" style={{ fontSize: 12, borderRadius: 6, padding: '3px 10px', whiteSpace: 'normal', height: 'auto', wordBreak: 'break-word', display: 'inline-block', maxWidth: '100%' }}>
                    {detailArt.keyword}
                  </Tag>
                </div>
              )}
            </div>

            {/* Grid Thông tin nhanh */}
            <div style={{ 
              background: '#f8fafc', 
              borderRadius: 12, 
              padding: '16px 20px', 
              border: '1px solid #e2e8f0',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 16
            }}>
              <div>
                <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Số lượng từ</span>
                <Space size={4} style={{ color: '#0f172a', fontWeight: 600 }}>
                  <BookOutlined style={{ color: '#0ea5e9' }} />
                  <span>{detailArt.content ? detailArt.content.replace(/<[^>]*>/g, '').trim().split(/\s+/).filter(Boolean).length : 0} từ</span>
                </Space>
              </div>
              <div>
                <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Ngày tạo bài</span>
                <Space size={4} style={{ color: '#0f172a' }}>
                  <CalendarOutlined style={{ color: '#64748b' }} />
                  <span>{detailArt.createdAt ? dayjs(detailArt.createdAt).format('DD/MM/YYYY') : '—'}</span>
                </Space>
              </div>
              <div>
                <span style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 4 }}>Ngày hoàn thành</span>
                <Space size={4}>
                  <CalendarOutlined style={{ color: '#10b981' }} />
                  {detailArt.finishedAt ? (
                    <span style={{ color: '#10b981', fontWeight: 600 }}>{dayjs(detailArt.finishedAt).format('DD/MM/YYYY')}</span>
                  ) : (
                    <Text type="secondary" italic>Chưa hoàn thành</Text>
                  )}
                </Space>
              </div>
            </div>

            {/* Giả lập kết quả tìm kiếm Google (Google SERP Preview) */}
            <div>
              <span style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, display: 'block', marginBottom: 8 }}>
                Xem trước hiển thị trên Google Search
              </span>
              <div style={{
                background: '#ffffff',
                border: '1px solid #dadce0',
                borderRadius: 8,
                padding: '16px 20px',
                boxShadow: '0 1px 6px rgba(32,33,36,0.06)',
                fontFamily: 'arial, sans-serif',
                maxWidth: '650px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <div style={{ 
                    width: 26, 
                    height: 26, 
                    borderRadius: '50%', 
                    background: '#f1f3f4', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    fontSize: 12
                  }}>
                    🌐
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 12, color: '#202124', lineHeight: '16px' }}>Trang web của bạn</span>
                    <span style={{ fontSize: 11, color: '#5f6368', lineHeight: '16px', wordBreak: 'break-all' }}>
                      {detailArt.link || 'https://domain.com/bai-viet-seo'}
                    </span>
                  </div>
                </div>
                <div style={{ margin: '4px 0' }}>
                  {detailArt.link ? (
                    <a 
                      href={detailArt.link} 
                      target="_blank" 
                      rel="noreferrer" 
                      style={{ 
                        fontSize: 19, 
                        color: '#1a0dab', 
                        textDecoration: 'none', 
                        lineHeight: '24px', 
                        fontWeight: 400 
                      }}
                      onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                      onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                    >
                      {detailArt.metaTitle || detailArt.title || 'Chưa thiết lập Meta Title'}
                    </a>
                  ) : (
                    <span style={{ fontSize: 19, color: '#1a0dab', lineHeight: '24px' }}>
                      {detailArt.metaTitle || detailArt.title || 'Chưa thiết lập Meta Title'}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 14, color: '#4d5156', lineHeight: '20px', wordBreak: 'break-word', marginTop: 4 }}>
                  {detailArt.metaDesc || 'Chưa thiết lập Meta Description. Google sẽ tự động trích xuất nội dung từ bài viết của bạn để hiển thị.'}
                </div>
              </div>
            </div>

            {/* Nội dung bài viết */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <style dangerouslySetInnerHTML={{ __html: `
                .seo-article-content {
                  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
                }
                .seo-article-content img {
                  max-width: 100%;
                  height: auto;
                  border-radius: 8px;
                  margin: 16px auto;
                  display: block;
                  box-shadow: 0 4px 12px rgba(0,0,0,0.05);
                }
                .seo-article-content p {
                  margin-bottom: 1.5em;
                  line-height: 1.8;
                }
                .seo-article-content ul, .seo-article-content ol {
                  margin-bottom: 1.5em;
                  padding-left: 24px;
                }
                .seo-article-content li {
                  margin-bottom: 0.6em;
                  line-height: 1.8;
                }
                .seo-article-content h2, .seo-article-content h3 {
                  margin-top: 1.8em;
                  margin-bottom: 0.8em;
                  color: #0f172a;
                  font-weight: 700;
                }
                .seo-article-content h2 {
                  font-size: 18px;
                }
                .seo-article-content h3 {
                  font-size: 16px;
                }
              `}} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                  Nội dung chi tiết bài viết
                </span>
                <Space>
                  {detailArt.link && (
                    <Button 
                      type="link" 
                      size="small" 
                      icon={<GlobalOutlined />} 
                      href={detailArt.link} 
                      target="_blank" 
                      rel="noreferrer"
                      style={{ fontSize: 12 }}
                    >
                      Xem thực tế
                    </Button>
                  )}
                  <Button 
                    size="small" 
                    icon={<CopyOutlined />} 
                    onClick={() => {
                      const rawText = detailArt.content ? detailArt.content.replace(/<[^>]*>/g, '') : '';
                      navigator.clipboard.writeText(rawText);
                      message.success('Đã sao chép nội dung bài viết (văn bản thuần)')
                    }}
                    style={{ fontSize: 12 }}
                  >
                    Sao chép
                  </Button>
                </Space>
              </div>

              {detailArt.content ? (
                <div 
                  className="seo-article-content"
                  dangerouslySetInnerHTML={{ __html: detailArt.content }}
                  style={{
                    lineHeight: 1.8,
                    padding: '24px',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    background: '#ffffff', 
                    color: '#334155', 
                    fontSize: '14.5px',
                    maxHeight: '400px',
                    overflowY: 'auto',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                  }}
                />
              ) : (
                <div style={{ 
                  padding: '40px 0', 
                  textAlign: 'center', 
                  background: '#f8fafc', 
                  borderRadius: 12, 
                  border: '1px dashed #e2e8f0' 
                }}>
                  <Text type="secondary" italic>Bài viết này chưa được cập nhật nội dung chi tiết.</Text>
                </div>
              )}
            </div>
          </div>
        ) : (
          <Empty description="Không tìm thấy bài viết" />
        )}
      </Drawer>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function PortalSeoPage() {
  const location = useLocation()
  const isArticles = location.pathname.endsWith('/articles')
  const tab = isArticles ? 'articles' : 'keywords'

  const { data: reportData, isLoading: isReportLoading } = useQuery({
    queryKey: ['portal-seo-report'],
    queryFn:  () => api.get('/portal/seo/report').then(r => r.data),
    staleTime: 60_000,
  })

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PageHeader
        title={tab === 'keywords' ? 'Báo cáo từ khóa SEO' : 'Báo cáo bài viết SEO'}
        breadcrumbs={[
          { title: 'Portal' },
          { title: 'SEO' },
          { title: tab === 'keywords' ? 'Từ khóa' : 'Bài viết' },
        ]}
      />
      {tab === 'keywords'
        ? <KeywordsTab reportData={reportData} isReportLoading={isReportLoading} />
        : <ArticlesTab reportData={reportData} isReportLoading={isReportLoading} />
      }
    </div>
  )
}
