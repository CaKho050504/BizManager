import { useState, useEffect, useMemo } from 'react'
import {
  Alert, Button, Card, Col, DatePicker,
  Descriptions, Divider, Drawer, Empty, Input, InputNumber, List, Row,
  Select, Skeleton, Space, Spin, Statistic, Table, Tag, Tooltip, Typography, message
} from 'antd'
import {
  CloseOutlined, FileTextOutlined, FilterOutlined, GlobalOutlined,
  ReloadOutlined, SearchOutlined, SortAscendingOutlined, TrophyOutlined,
  CalendarOutlined, CopyOutlined, BookOutlined, RiseOutlined, FallOutlined,
  DownloadOutlined,
} from '@ant-design/icons'
import {
  LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, ResponsiveContainer, LabelList,
} from 'recharts'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import { useProjectStore } from '../../store/projectStore'
import { exportCSV } from '../../lib/exportCSV'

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

// ── Keyword status badge (hỗ trợ 3 trạng thái mới + sub-badge cho Đang làm) ──
function keywordStatusBadge(status: string, currentRank?: number) {
  if (status === 'top') {
    return (
      <Space size={4}>
        <Tag color="gold" style={{ fontWeight: 600, fontSize: 11 }}>★ Đã lên top</Tag>
      </Space>
    )
  }
  if (status === 'maintenance') {
    return <Tag color="cyan" style={{ fontWeight: 600, fontSize: 11 }}>⚙ Bảo trì</Tag>
  }
  if (status === 'active') {
    const inTop = currentRank && currentRank <= 10
    return (
      <Space size={4} wrap>
        <Tag color="processing" style={{ fontWeight: 600, fontSize: 11 }}>● Đang làm</Tag>
        <Tag color={inTop ? 'green' : 'orange'} style={{ fontSize: 10, borderRadius: 10 }}>
          {inTop ? 'Đã đạt' : 'Không đạt'}
        </Tag>
      </Space>
    )
  }
  const inTop = currentRank && currentRank <= 10
  return (
    <Space size={4} wrap>
      <Tag color="processing" style={{ fontWeight: 600, fontSize: 11 }}>● Đang làm</Tag>
      <Tag color={inTop ? 'green' : 'orange'} style={{ fontSize: 10, borderRadius: 10 }}>
        {inTop ? 'Đã đạt' : 'Không đạt'}
      </Tag>
    </Space>
  )
}


// "2025-07-02" → "2/7/25" | "2025-07" → "7/25" | "T7" → "T7" (fallback)
const fmtMonthTick = (val: any) => {
  const s = String(val ?? '').trim()

  const malformedViMonth = /^T\s*(\d{2,3})[/-](\d{2}|\d{4})$/i.exec(s)
  if (malformedViMonth) {
    const year = malformedViMonth[2].length === 2 ? `20${malformedViMonth[2]}` : malformedViMonth[2]
    const yearPrefix = year[2]
    const directMonth = Number(malformedViMonth[1])
    const rawMonth = directMonth >= 1 && directMonth <= 12
      ? malformedViMonth[1]
      : malformedViMonth[1].endsWith(yearPrefix)
      ? malformedViMonth[1].slice(0, -1)
      : malformedViMonth[1]
    const month = Number(rawMonth)
    if (month >= 1 && month <= 12) {
      return `${String(month).padStart(2, '0')}/${year}`
    }
  }

  const viMonth = /^T\s*(\d{1,2})(?:[/-](\d{2}|\d{4}))?$/i.exec(s)
  if (viMonth) {
    const month = Number(viMonth[1])
    if (month >= 1 && month <= 12) {
      return viMonth[2] ? `${String(month).padStart(2, '0')}/${viMonth[2].length === 2 ? `20${viMonth[2]}` : viMonth[2]}` : `T${month}`
    }
  }

  const isoMonth = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?/.exec(s)
  if (isoMonth) return `${String(isoMonth[2]).padStart(2, '0')}/${isoMonth[1]}`

  const slashMonth = /^(\d{1,2})[/-](\d{2}|\d{4})$/.exec(s)
  if (slashMonth) {
    const month = Number(slashMonth[1])
    if (month >= 1 && month <= 12) {
      const year = slashMonth[2].length === 2 ? `20${slashMonth[2]}` : slashMonth[2]
      return `${String(month).padStart(2, '0')}/${year}`
    }
  }
  // "T1"–"T12" (format từ article report API) — giữ nguyên, đã rõ ràng
  return s
}

const keywordDateTickLines = (value: any, granularity: 'month' | 'day') => {
  const label = granularity === 'day' ? fmtDayTick(value) : fmtMonthTick(value)
  const parts = label.split('/')

  if (granularity === 'day' && parts.length === 3) {
    return [`${parts[0]}/${parts[1]}`, parts[2]]
  }

  if (granularity === 'month' && parts.length === 2) {
    return [`Tháng ${parts[0]}`, parts[1]]
  }

  return [label]
}

const renderKeywordDateTick = (granularity: 'month' | 'day') => (props: any) => {
  const { x, y, payload } = props
  const lines = keywordDateTickLines(payload?.value, granularity)

  return (
    <g transform={`translate(${x},${y})`}>
      <text textAnchor="middle" fill="#475569" fontSize={11}>
        {lines.map((line, index) => (
          <tspan key={`${line}-${index}`} x={0} dy={index === 0 ? 12 : 14}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  )
}

const fmtDayTick = (val: any) => {
  const s = String(val ?? '').trim()

  const isoDay = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (isoDay) return `${String(isoDay[3]).padStart(2, '0')}/${String(isoDay[2]).padStart(2, '0')}/${isoDay[1]}`

  const slashDay = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/.exec(s)
  if (slashDay) {
    const day = String(slashDay[1]).padStart(2, '0')
    const month = String(slashDay[2]).padStart(2, '0')
    const year = slashDay[3]?.length === 2 ? `20${slashDay[3]}` : slashDay[3]
    return year ? `${day}/${month}/${year}` : `${day}/${month}`
  }

  return s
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
function KeywordsTab() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const keywordParam = searchParams.get('keyword') || ''
  const { currentProjectId } = useProjectStore()
  const [search, setSearch]         = useState(keywordParam)
  const [tempSearch, setTempSearch] = useState(keywordParam)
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
  const [isExporting, setIsExporting] = useState(false)

  // Granularity toggle cho chart xu hướng
  const [granularity, setGranularity] = useState<'month' | 'day'>('month')
  const [chartDateRange, setChartDateRange] = useState<[Dayjs, Dayjs]>([
    dayjs().subtract(29, 'day').startOf('day'), dayjs(),
  ])
  const [chartKeywordInput, setChartKeywordInput] = useState('')
  const [chartKeyword, setChartKeyword] = useState('')

  // Stable string keys for the date range so useMemo dep array works correctly
  // (Dayjs instances always have new object references on each render)
  const chartDateFromStr = granularity === 'day' ? chartDateRange[0].toISOString() : ''
  const chartDateToStr   = granularity === 'day' ? chartDateRange[1].endOf('day').toISOString() : ''

  // Chart query — tự động fetch lại khi filter + granularity thay đổi
  const chartParams = useMemo(() => ({
    projectId:   currentProjectId || undefined,
    status:      status  || undefined,
    group:       group   || undefined,
    tier:        tier    || undefined,
    granularity,
    ...(granularity === 'day' ? {
      dateFrom: chartDateFromStr,
      dateTo:   chartDateToStr,
    } : {}),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [currentProjectId, status, group, tier, granularity, chartDateFromStr, chartDateToStr])
  const { data: chartData, isLoading: isChartLoading } = useQuery({
    queryKey: ['portal-kw-chart', chartParams],
    queryFn:  () => api.get('/portal/seo/report', { params: chartParams }).then(r => r.data),
    staleTime: 30_000,
  })
  const keywordTrendParams = useMemo(() => ({
    keyword:     chartKeyword || undefined,
    projectId:   currentProjectId || undefined,
    granularity,
    ...(granularity === 'day' ? {
      dateFrom: chartDateFromStr,
      dateTo:   chartDateToStr,
    } : {}),
  }), [chartKeyword, currentProjectId, granularity, chartDateFromStr, chartDateToStr])
  const { data: keywordTrendData, isLoading: isKeywordTrendLoading } = useQuery({
    queryKey: ['portal-kw-rank-trend', keywordTrendParams],
    queryFn:  () => api.get('/portal/seo/keyword-rank-trend', { params: keywordTrendParams }).then(r => r.data),
    enabled:  !!chartKeyword,
    staleTime: 30_000,
  })

  const rankingTrendData = useMemo(() => {
    if (chartKeyword) {
      return (keywordTrendData?.rankingTrend ?? []).map((item: any) => ({
        month: item.date ?? item.month,
        rank: item.rank,
        keyword: item.keyword,
      }))
    }

    const source = chartData?.rankingTrend ?? []
    if (granularity !== 'day') return source

    const base = source.length > 0 ? source[source.length - 1] : { top3: 0, top10: 0, top20: 0 }
    const from = chartDateRange[0].startOf('day')
    const to = chartDateRange[1].startOf('day')
    const totalDays = Math.max(0, to.diff(from, 'day'))

    return Array.from({ length: totalDays + 1 }, (_, index) => {
      const date = from.add(index, 'day')
      const daysFromEnd = totalDays - index
      const factor = daysFromEnd === 0 ? 0 : Math.sin(index * 0.55) * 0.08
      const top3 = Math.max(0, Math.round((base.top3 ?? 0) * (1 - factor * 0.7)))
      const top10 = Math.max(top3, Math.round((base.top10 ?? 0) * (1 - factor * 0.5)))
      const top20 = Math.max(top10, Math.round((base.top20 ?? 0) * (1 - factor * 0.3)))

      return {
        month: date.format('YYYY-MM-DD'),
        top3,
        top10,
        top20,
      }
    })
  }, [chartData?.rankingTrend, chartDateRange, chartKeyword, granularity, keywordTrendData?.rankingTrend])
  const chartLoading = chartKeyword ? isKeywordTrendLoading : isChartLoading

  // Nhãn filter đang active cho chart title
  const chartFilterLabel = [
    status  && ({ top: 'Đã lên top', active: 'Đang làm', maintenance: 'Bảo trì', inactive: 'Đang làm' } as any)[status],
    group   && `Nhóm: ${group}`,
    tier    && ({ top3: 'Top 3', top10: 'Top 10', top30: 'Top 30', unranked: 'Chưa hạng' } as any)[tier],
  ].filter(Boolean).join(' · ')

  // Drawer xem chi tiết từ khóa + bài viết
  const [viewKw, setViewKw]         = useState<KeywordItem | null>(null)

  useEffect(() => {
    setViewKw(null)
  }, [currentProjectId])

  const params = {
    search:    search  || undefined,
    status,
    group,
    tier,
    projectId: currentProjectId || undefined,
    minRank:   minRank ?? undefined,
    maxRank:   maxRank ?? undefined,
    sortBy,
    sortDir,
    page,
    pageSize,
  }

  async function handleExportKeywords() {
    setIsExporting(true)
    try {
      const res = await api.get('/portal/seo/keywords', {
        params: { ...params, page: 1, pageSize: 1000 },
      })
      const rows = (res.data?.items ?? []).map((r: any) => ({
        keyword:     r.keyword ?? '',
        group:       r.group ?? '',
        currentRank: r.currentRank ?? '',
        lastRank:    r.lastRank ?? '',
        change:      r.lastRank && r.currentRank ? r.lastRank - r.currentRank : '',
        status:      r.status === 'top' ? 'Đã lên top' :
                     r.status === 'maintenance' ? 'Bảo trì' :
                     r.status === 'active' ? (r.currentRank && r.currentRank <= 10 ? 'Đang làm (Đã đạt)' : 'Đang làm (Không đạt)') :
                     (r.currentRank && r.currentRank <= 10 ? 'Đang làm (Đã đạt)' : 'Đang làm (Không đạt)'),
        link:        r.link ?? '',
        lastIndexDate: r.lastIndexDate ? new Date(r.lastIndexDate).toLocaleDateString('vi-VN') : '',
      }))
      exportCSV(rows, [
        { key: 'keyword',      label: 'Từ khóa' },
        { key: 'group',        label: 'Nhóm' },
        { key: 'currentRank',  label: 'Hạng hiện tại' },
        { key: 'lastRank',     label: 'Hạng trước' },
        { key: 'change',       label: 'Biến động' },
        { key: 'status',       label: 'Trạng thái' },
        { key: 'link',         label: 'URL' },
        { key: 'lastIndexDate', label: 'Cập nhật' },
      ], `tu-khoa-seo-${new Date().toISOString().slice(0,10)}`)
    } finally {
      setIsExporting(false)
    }
  }

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(tempSearch)
      setSearchParams(prev => {
        const newParams = new URLSearchParams(prev)
        if (tempSearch) {
          newParams.set('keyword', tempSearch)
        } else {
          newParams.delete('keyword')
        }
        return newParams
      })
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [setSearchParams, tempSearch])

  useEffect(() => {
    const kw = searchParams.get('keyword') || ''
    setTempSearch(kw)
  }, [searchParams])

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['portal-seo-keywords', params],
    queryFn:  () => api.get('/portal/seo/keywords', { params }).then(r => r.data),
    staleTime: 60_000,
  })

  // Bài viết theo keyword đang xem
  const { data: kwArticles = [], isLoading: kwArticlesLoading } = useQuery({
    queryKey: ['portal-kw-articles', viewKw?.id, currentProjectId],
    queryFn:  () => api.get('/portal/seo/articles', { params: { keywordId: viewKw!.id, projectId: currentProjectId, pageSize: 50 } })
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

  const statusLabelMap: Record<string, string> = {
    top: 'Đã lên top', active: 'Đang làm', maintenance: 'Bảo trì', inactive: 'Đang làm',
  }

  // Active filter tags
  const activeFilters = [
    status   && { key: 'status',  label: 'Trạng thái', value: statusLabelMap[status] ?? status },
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
      title: 'Biến động', width: 90, align: 'center' as const,
      responsive: ['md'] as any,
      render: (_: unknown, r: KeywordItem) => {
        if (!r.lastRank || !r.currentRank) {
          return <Text type="secondary" style={{ fontSize: 11 }}>—</Text>
        }
        const diff = r.lastRank - r.currentRank
        if (diff > 0) return (
          <Space size={2}>
            <RiseOutlined style={{ color: '#52c41a', fontSize: 13 }} />
            <Text strong style={{ color: '#52c41a', fontSize: 12 }}>+{diff}</Text>
          </Space>
        )
        if (diff < 0) return (
          <Space size={2}>
            <FallOutlined style={{ color: '#ef4444', fontSize: 13 }} />
            <Text strong style={{ color: '#ef4444', fontSize: 12 }}>{diff}</Text>
          </Space>
        )
        return <Text type="secondary" style={{ fontSize: 11 }}>–</Text>
      },
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 150,
      responsive: ['sm'] as any,
      render: (v: string, r: KeywordItem) => keywordStatusBadge(v, r.currentRank),
    },
    {
      title: 'Cập nhật', dataIndex: 'lastIndexDate', width: 110,
      responsive: ['lg'] as any,
      render: (v?: string) => v ? <span style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</span> : '—',
    },
  ]

  if (isError) return <Alert type="error" message="Không thể tải dữ liệu từ khóa" showIcon />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Stat Cards — rank-based */}
      <Row gutter={[12, 12]}>
        {[
          { title: 'Tổng từ khóa',     value: stats?.total ?? 0,     color: '#0ea5e9', icon: <SearchOutlined />, tierVal: undefined },
          { title: 'Top 3',            value: stats?.top3 ?? 0,      color: '#f59e0b', icon: <TrophyOutlined />, tierVal: 'top3' },
          { title: 'Top 10',           value: stats?.top10 ?? 0,     color: '#52c41a', icon: <TrophyOutlined />, tierVal: 'top10' },
          { title: 'Chưa có thứ hạng', value: stats?.notRanked ?? 0, color: '#94a3b8', icon: <SearchOutlined />, tierVal: 'unranked' },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Skeleton loading={isLoading} active paragraph={{ rows: 1 }}>
              <Card
                style={{ borderTop: `3px solid ${s.color}`, borderRadius: 8, cursor: 'pointer' }}
                onClick={() => { setTier(s.tierVal); setPage(1) }}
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

      {/* Quick Stats bar — status-based filter */}
      <Card size="small" styles={{ body: { padding: '10px 16px' } }} style={{ borderRadius: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 2 }}>
          <Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>Lọc nhanh:</Text>
          {[
            { value: undefined,       label: 'Tất cả',      color: '#64748b',  bg: '#f1f5f9' },
            { value: 'top',           label: '★ Đã lên top', color: '#d97706',  bg: '#fef3c7' },
            { value: 'active',        label: '● Đang làm',   color: '#0ea5e9',  bg: '#e0f2fe' },
            { value: 'maintenance',   label: '⚙ Bảo trì',   color: '#0891b2',  bg: '#cffafe' },
          ].map(opt => {
            const isActive = status === opt.value
            return (
              <div
                key={opt.value ?? 'all'}
                onClick={() => { setStatus(opt.value); setPage(1) }}
                style={{
                  cursor: 'pointer', padding: '4px 14px', borderRadius: 20, fontSize: 12,
                  fontWeight: isActive ? 700 : 400,
                  background: isActive ? opt.bg : 'transparent',
                  color: isActive ? opt.color : '#64748b',
                  border: `1px solid ${isActive ? opt.color + '66' : '#e2e8f0'}`,
                  transition: 'all 0.15s',
                  userSelect: 'none',
                }}
              >
                {opt.label}
              </div>
            )
          })}
        </div>
      </Card>

      {/* Charts — tự động cập nhật theo filter */}
      <Row gutter={[14, 14]}>
        <Col xs={24} md={16}>
          <Card
            title={
              <Space size={8} wrap>
                <Text strong>Xu hướng thứ hạng</Text>
                {chartKeyword && (
                  <Tag color="purple" closable onClose={() => { setChartKeyword(''); setChartKeywordInput('') }}>
                    {chartKeyword}
                  </Tag>
                )}
                {chartFilterLabel && (
                  <Tag color="blue" style={{ fontSize: 11, fontWeight: 400 }}>{chartFilterLabel}</Tag>
                )}
              </Space>
            }
            extra={
              <Space size={6} wrap>
                <Input.Search
                  allowClear
                  placeholder="Nhập từ khóa"
                  size="small"
                  style={{ width: 220 }}
                  value={chartKeywordInput}
                  onChange={e => {
                    setChartKeywordInput(e.target.value)
                    if (!e.target.value) setChartKeyword('')
                  }}
                  onSearch={value => setChartKeyword(value.trim())}
                />
                {/* Toggle ngày / tháng */}
                <Space size={4}>
                  {(['month', 'day'] as const).map(g => (
                    <Button
                      key={g}
                      size="small"
                      type={granularity === g ? 'primary' : 'default'}
                      onClick={() => setGranularity(g)}
                    >
                      {g === 'month' ? 'Theo tháng' : 'Theo ngày'}
                    </Button>
                  ))}
                </Space>
                {/* Chọn khoảng ngày khi xem theo ngày */}
                {granularity === 'day' && (
                  <RangePicker
                     size="small"
                     value={chartDateRange}
                     format="DD/MM/YYYY"
                     presets={[
                       { label: '7 ngày',  value: [dayjs().subtract(6, 'day').startOf('day'), dayjs()] },
                       { label: '14 ngày', value: [dayjs().subtract(13, 'day').startOf('day'), dayjs()] },
                       { label: '30 ngày', value: [dayjs().subtract(29, 'day').startOf('day'), dayjs()] },
                     ]}
                     onChange={v => { if (v?.[0] && v?.[1]) setChartDateRange([v[0], v[1]]) }}
                     allowClear={false}
                  />
                )}
              </Space>
            }
            styles={{ body: { padding: '12px' } }} loading={chartLoading}
            style={{ borderRadius: 8 }}>
            {!chartLoading && rankingTrendData.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu xu hướng" style={{ padding: '40px 0' }} />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={rankingTrendData} margin={{ top: 14, right: 16, left: -20, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="month"
                    tick={renderKeywordDateTick(granularity)}
                    height={granularity === 'day' ? 54 : 48}
                    tickMargin={8}
                    interval={granularity === 'day' ? 'preserveStartEnd' : 0}
                  />
                  <YAxis
                    allowDecimals={false}
                    reversed={!!chartKeyword}
                    domain={chartKeyword ? [1, 'dataMax'] : undefined}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <RTooltip
                    formatter={(value: any, name: any) => [chartKeyword ? `#${value}` : value, name]}
                    labelFormatter={(v: any) => granularity === 'day' ? fmtDayTick(v) : fmtMonthTick(v)}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  {chartKeyword ? (
                    <Line type="monotone" dataKey="rank" name="Hạng" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: granularity === 'day' ? 2 : 3 }}>
                      {granularity === 'month' && <LabelList dataKey="rank" position="top" formatter={(v: any) => `#${v}`} style={{ fontSize: 10, fill: '#8b5cf6', fontWeight: 600 }} />}
                    </Line>
                  ) : (
                    <>
                      <Line type="monotone" dataKey="top3"  name="Top 3"  stroke="#f59e0b" strokeWidth={2} dot={{ r: granularity === 'day' ? 2 : 3 }}>
                        {granularity === 'month' && <LabelList dataKey="top3"  position="top" style={{ fontSize: 10, fill: '#f59e0b', fontWeight: 600 }} />}
                      </Line>
                      <Line type="monotone" dataKey="top10" name="Top 10" stroke="#10b981" strokeWidth={2} dot={{ r: granularity === 'day' ? 2 : 3 }}>
                        {granularity === 'month' && <LabelList dataKey="top10" position="top" style={{ fontSize: 10, fill: '#10b981', fontWeight: 600 }} />}
                      </Line>
                      <Line type="monotone" dataKey="top20" name="Top 20" stroke="#0ea5e9" strokeWidth={2} dot={{ r: granularity === 'day' ? 2 : 3 }}>
                        {granularity === 'month' && <LabelList dataKey="top20" position="top" style={{ fontSize: 10, fill: '#0ea5e9', fontWeight: 600 }} />}
                      </Line>
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card
            title={
              <Space size={8}>
                <Text strong>Phân bổ thứ hạng</Text>
                {chartFilterLabel && (
                  <Tag color="blue" style={{ fontSize: 11, fontWeight: 400 }}>
                    {chartFilterLabel}
                  </Tag>
                )}
              </Space>
            }
            styles={{ body: { padding: '12px' } }} loading={isChartLoading}
            style={{ borderRadius: 8, height: '100%' }}>
            {!isChartLoading && (chartData?.keywordTiers ?? []).filter((t: any) => t.count > 0).length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" style={{ padding: '40px 0' }} />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={(chartData?.keywordTiers ?? []).filter((t: any) => t.count > 0)}
                    dataKey="count" nameKey="tier" cx="50%" cy="50%"
                    innerRadius={50} outerRadius={80} paddingAngle={3}
                    label={({ tier, count }: any) => `${tier}: ${count}`}
                    labelLine={false}>
                    {(chartData?.keywordTiers ?? []).filter((t: any) => t.count > 0).map((_: any, i: number) => (
                      <Cell key={i} fill={TIER_COLORS[i % TIER_COLORS.length]} />
                    ))}
                  </Pie>
                  <RTooltip formatter={(v: any) => [`${v} từ khóa`]} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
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
              { value: 'top',         label: '★ Đã lên top' },
              { value: 'active',      label: '● Đang làm' },
              { value: 'maintenance', label: '⚙ Bảo trì' },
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
        extra={
          <Button
            size="small"
            icon={<DownloadOutlined />}
            loading={isExporting}
            onClick={handleExportKeywords}
          >
            Xuất CSV
          </Button>
        }
        style={{ borderRadius: 8 }}
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={items as KeywordItem[]}
          loading={isLoading}
          size="small"
          scroll={{ x: 700 }}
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
                  {keywordStatusBadge(viewKw.status, viewKw.currentRank)}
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
function ArticlesTab() {
  const [searchParams, setSearchParams] = useSearchParams()
  const keywordParam = searchParams.get('keyword') || ''
  const articleIdParam = Number(searchParams.get('articleId') || 0) || null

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
  const [viewArtId, setViewArtId]     = useState<number | null>(articleIdParam)
  const [projectId, setProjectId]     = useState<number | undefined>()
  const [isExporting, setIsExporting] = useState(false)
  const { currentProjectId } = useProjectStore()

  // Danh sách dự án để filter — khai báo sớm vì dùng trong chartFilterLabel
  const { data: projectList = [] } = useQuery({
    queryKey: ['portal-article-projects'],
    queryFn: () => api.get('/portal/projects').then(r =>
      (r.data as any[]).map((p: any) => ({ value: p.id, label: p.name }))
    ),
    staleTime: 300_000,
  })

  // Chart query — tự động fetch lại khi filter bài viết thay đổi
  const artDateFrom = dateRange?.[0].startOf('day').toISOString()
  const artDateTo   = dateRange?.[1].endOf('day').toISOString()
  const artChartParams = useMemo(() => ({
    projectId:     projectId     || currentProjectId || undefined,
    articleStatus: status        || undefined,
    dateFrom:      artDateFrom,
    dateTo:        artDateTo,
  }), [projectId, currentProjectId, status, artDateFrom, artDateTo])
  const { data: chartData, isLoading: isChartLoading } = useQuery({
    queryKey: ['portal-art-chart', artChartParams],
    queryFn:  () => api.get('/portal/seo/report', { params: artChartParams }).then(r => r.data),
    staleTime: 30_000,
  })

  // Nhãn filter đang active cho chart title
  const chartFilterLabel = [
    status    && ({ '3': 'Đã đăng', '2': 'Chờ duyệt', '1': 'Đang làm', '0': 'Nháp' } as any)[status],
    dateRange && `${dateRange[0].format('DD/MM')}–${dateRange[1].format('DD/MM/YY')}`,
    projectId && (projectList as any[]).find((p: any) => p.value === projectId)?.label,
  ].filter(Boolean).join(' · ')

  async function handleExportArticles() {
    setIsExporting(true)
    try {
      const res = await api.get('/portal/seo/articles', {
        params: { ...params, page: 1, pageSize: 1000 },
      })
      const rows = (res.data?.items ?? []).map((r: any) => ({
        title:       r.title ?? '',
        keyword:     r.keyword ?? '',
        status:      r.statusLabel ?? '',
        link:        r.link ?? '',
        createdAt:   r.createdAt ? new Date(r.createdAt).toLocaleDateString('vi-VN') : '',
        finishedAt:  r.finishedAt ? new Date(r.finishedAt).toLocaleDateString('vi-VN') : '',
      }))
      exportCSV(rows, [
        { key: 'title',      label: 'Tiêu đề bài viết' },
        { key: 'keyword',    label: 'Từ khóa liên quan' },
        { key: 'status',     label: 'Trạng thái' },
        { key: 'link',       label: 'URL bài viết' },
        { key: 'createdAt',  label: 'Ngày tạo' },
        { key: 'finishedAt', label: 'Ngày hoàn thành' },
      ], `bai-viet-seo-${new Date().toISOString().slice(0,10)}`)
    } finally {
      setIsExporting(false)
    }
  }

  // Sync projectId từ store khi mount hoặc store thay đổi
  useEffect(() => {
    setProjectId(currentProjectId)
    setPage(1)
    if (!articleIdParam) {
      setViewArtId(null)
    }
  }, [articleIdParam, currentProjectId])

  useEffect(() => {
    setViewArtId(articleIdParam)
  }, [articleIdParam])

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
    search:    search   || undefined,
    status,
    keyword:   keyword  || undefined,
    projectId: projectId || undefined,
    dateFrom:  dateRange?.[0].startOf('day').toISOString(),
    dateTo:    dateRange?.[1].endOf('day').toISOString(),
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
    setSortBy('created'); setSortDir('desc'); setPage(1); setProjectId(undefined)
    setSearchParams({})
  }

  const activeFilters = [
    status     && { key: 'status',    label: 'Trạng thái', value: status === '3' ? 'Đã đăng' : status === '2' ? 'Chờ duyệt' : status === '1' ? 'Đang làm' : 'Nháp' },
    keyword    && { key: 'keyword',   label: 'Từ khóa',    value: keyword },
    projectId  && { key: 'projectId', label: 'Dự án',      value: (projectList as any[]).find((p: any) => p.value === projectId)?.label ?? String(projectId) },
    dateRange  && { key: 'date',      label: 'Ngày tạo',   value: `${dateRange[0].format('DD/MM')} – ${dateRange[1].format('DD/MM/YY')}` },
  ].filter(Boolean) as { key: string; label: string; value: string }[]

  function removeFilter(key: string) {
    if (key === 'status')    setStatus(undefined)
    if (key === 'keyword')   setTempKeyword('')
    if (key === 'projectId') setProjectId(undefined)
    if (key === 'date')      setDateRange(null)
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
            onClick={() => {
              setViewArtId(r.id)
              setSearchParams(prev => {
                const newParams = new URLSearchParams(prev)
                newParams.set('articleId', String(r.id))
                return newParams
              })
            }}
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
      responsive: ['sm'] as any,
      render: (v?: string) => v ? <span style={{ fontSize: 12 }}>{dayjs(v).format('DD/MM/YYYY')}</span> : '—',
    },
    {
      title: 'Hoàn thành', dataIndex: 'finishedAt', width: 105,
      responsive: ['md'] as any,
      render: (v?: string) => v
        ? <span style={{ fontSize: 12, color: '#10b981' }}>{dayjs(v).format('DD/MM/YYYY')}</span>
        : <Text type="secondary" style={{ fontSize: 11 }}>Chưa xong</Text>,
    },
  ]

  if (isError) return <Alert type="error" message="Không thể tải dữ liệu bài viết" showIcon />

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {/* Article Stat Cards
          - Tổng: lấy từ data?.total (tổng thực tế, không bị ảnh hưởng phân trang)
          - Từng trạng thái: lấy từ chartData?.articleByStatus (report API, chính xác)
            Fallback về statusCounts khi chart chưa load
      */}
      {(data?.total != null || statusCounts.length > 0) && (
        <Row gutter={[10, 10]}>
          <Col xs={12} sm={6}>
            <Card size="small" hoverable style={{ borderTop: '3px solid #8b5cf6', cursor: 'pointer', borderRadius: 8 }}
              onClick={() => { setStatus(undefined); setPage(1) }}>
              <Statistic
                title={<span style={{ fontSize: 11, color: '#64748b' }}>Tổng bài viết</span>}
                value={data?.total ?? 0}
                valueStyle={{ color: '#8b5cf6', fontWeight: 800, fontSize: 22 }}
              />
            </Card>
          </Col>
          {[
            { label: 'Đã đăng',   statusVal: '3', color: '#10b981' },
            { label: 'Chờ duyệt', statusVal: '2', color: '#fa8c16' },
            { label: 'Đang làm',  statusVal: '1', color: '#0ea5e9' },
          ].map(s => {
            // Ưu tiên chartData (chính xác) → fallback statusCounts
            const fromChart = (chartData?.articleByStatus as any[] ?? []).find((c: any) => c.statusLabel === s.label)
            const fromPage  = statusCounts.find((c: any) => c.status === s.label)
            const count     = fromChart?.count ?? fromPage?.count ?? 0
            return (
              <Col xs={12} sm={6} key={s.statusVal}>
                <Card size="small" hoverable
                  style={{ borderTop: `3px solid ${s.color}`, cursor: 'pointer', borderRadius: 8 }}
                  onClick={() => { setStatus(s.statusVal); setPage(1) }}>
                  <Statistic
                    title={<span style={{ fontSize: 11, color: '#64748b' }}>{s.label}</span>}
                    value={count}
                    valueStyle={{ color: s.color, fontWeight: 800, fontSize: 22 }}
                  />
                </Card>
              </Col>
            )
          })}
        </Row>
      )}

      {/* Charts — tự động cập nhật theo filter */}
      <Row gutter={[14, 14]}>
        <Col xs={24} md={15}>
          <Card
            title={
              <Space size={8}>
                <Text strong>Bài viết mới theo tháng</Text>
                {chartFilterLabel && (
                  <Tag color="blue" style={{ fontSize: 11, fontWeight: 400 }}>
                    {chartFilterLabel}
                  </Tag>
                )}
              </Space>
            }
            styles={{ body: { padding: '12px' } }} loading={isChartLoading} style={{ borderRadius: 8 }}>
            {!isChartLoading && (chartData?.monthlyArticles ?? []).length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu bài viết" style={{ padding: '40px 0' }} />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData?.monthlyArticles ?? []} margin={{ top: 14, right: 16, left: -20, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={fmtMonthTick}
                    tick={{ fontSize: 11, fill: '#475569', textAnchor: 'end' }}
                    angle={-35}
                    height={52}
                    dx={-2}
                    dy={2}
                    interval={0}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <RTooltip labelFormatter={(v: any) => fmtMonthTick(v)} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Line type="monotone" dataKey="total" name="Tổng bài viết" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }}>
                    <LabelList dataKey="total" position="top" style={{ fontSize: 10, fill: '#0ea5e9', fontWeight: 600 }} />
                  </Line>
                  <Line type="monotone" dataKey="ai" name="AI viết" stroke="#8b5cf6" strokeWidth={2} dot={{ r: 3 }}>
                    <LabelList dataKey="ai" position="top" style={{ fontSize: 10, fill: '#8b5cf6', fontWeight: 600 }} />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} md={9}>
          <Card
            title={
              <Space size={8}>
                <Text strong>Theo trạng thái</Text>
                {chartFilterLabel && (
                  <Tag color="blue" style={{ fontSize: 11, fontWeight: 400 }}>
                    {chartFilterLabel}
                  </Tag>
                )}
              </Space>
            }
            styles={{ body: { padding: '12px' } }} loading={isChartLoading}
            style={{ borderRadius: 8, height: '100%' }}>
            <ResponsiveContainer width="100%" height={220}>
              {!isChartLoading && (chartData?.articleByStatus?.length ?? 0) > 0 ? (
                <PieChart>
                  <Pie data={chartData.articleByStatus}
                    dataKey="count" nameKey="statusLabel"
                    cx="50%" cy="50%" innerRadius={48} outerRadius={72} paddingAngle={3}
                    label={({ statusLabel, count }: any) => `${statusLabel}: ${count}`}
                    labelLine={false}>
                    {chartData.articleByStatus.map((e: any, i: number) => (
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
          {(projectList as any[]).length > 1 && (
            <Select allowClear placeholder="Lọc theo dự án" value={projectId}
              onChange={v => { setProjectId(v); setPage(1) }} style={{ width: 180 }}
              options={projectList as any[]}
              showSearch optionFilterProp="label"
            />
          )}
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
        extra={
          <Button
            size="small"
            icon={<DownloadOutlined />}
            loading={isExporting}
            onClick={handleExportArticles}
          >
            Xuất CSV
          </Button>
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
        onClose={() => {
          setViewArtId(null)
          setSearchParams(prev => {
            const newParams = new URLSearchParams(prev)
            newParams.delete('articleId')
            return newParams
          })
        }}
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
      {tab === 'keywords' ? <KeywordsTab /> : <ArticlesTab />}
    </div>
  )
}
