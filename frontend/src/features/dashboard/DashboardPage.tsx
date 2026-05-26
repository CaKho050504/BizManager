import { Card, Col, Row, Statistic, Table, Tag, Typography, Progress } from 'antd'
import {
  ArrowUpOutlined, ArrowDownOutlined,
  FileTextOutlined, GlobalOutlined, TrophyOutlined,
} from '@ant-design/icons'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import type { ColumnsType } from 'antd/es/table'

const { Title, Text } = Typography

// ── Mock data (sẽ thay bằng API call) ────────────────────────────────────────

const keywordStats = [
  { label: 'Tổng từ khóa', value: 584, color: '#1677ff', icon: <GlobalOutlined /> },
  { label: 'Top 3', value: 42, color: '#52c41a', suffix: 'từ khóa', trend: +5 },
  { label: 'Top 4 → 10', value: 87, color: '#73d13d', suffix: 'từ khóa', trend: +12 },
  { label: 'Top 11 → 20', value: 113, color: '#faad14', suffix: 'từ khóa', trend: -3 },
  { label: 'Top 21 → 50', value: 156, color: '#ff7a45', suffix: 'từ khóa', trend: -8 },
  { label: 'Top 51 → 100', value: 186, color: '#ff4d4f', suffix: 'từ khóa', trend: +2 },
]

const chartData = [
  { month: 'T7/24', top3: 35, top10: 68, top20: 98 },
  { month: 'T8/24', top3: 38, top10: 72, top20: 105 },
  { month: 'T9/24', top3: 37, top10: 70, top20: 110 },
  { month: 'T10/24', top3: 40, top10: 75, top20: 108 },
  { month: 'T11/24', top3: 41, top10: 79, top20: 115 },
  { month: 'T12/24', top3: 39, top10: 77, top20: 118 },
  { month: 'T1/25', top3: 42, top10: 80, top20: 120 },
  { month: 'T2/25', top3: 43, top10: 82, top20: 122 },
  { month: 'T3/25', top3: 41, top10: 81, top20: 121 },
  { month: 'T4/25', top3: 42, top10: 83, top20: 124 },
  { month: 'T5/25', top3: 44, top10: 87, top20: 127 },
]

interface Keyword { key: string; keyword: string; position: number; change: number; volume: number }

const topKeywords: Keyword[] = [
  { key: '1', keyword: 'ô tô độ', position: 1, change: 0, volume: 2400 },
  { key: '2', keyword: 'mặt calang', position: 2, change: +1, volume: 1900 },
  { key: '3', keyword: 'xpander đỏ', position: 3, change: -1, volume: 1600 },
  { key: '4', keyword: 'vô lăng xpander', position: 4, change: +2, volume: 1200 },
  { key: '5', keyword: 'tài carstream', position: 5, change: 0, volume: 980 },
  { key: '6', keyword: 'đèn hậu fortuner', position: 7, change: +3, volume: 870 },
  { key: '7', keyword: 'độ đèn ô tô', position: 8, change: -2, volume: 760 },
  { key: '8', keyword: 'calang hilux', position: 9, change: +1, volume: 640 },
  { key: '9', keyword: 'mâm xe mitsubishi', position: 10, change: 0, volume: 530 },
  { key: '10', keyword: 'phụ kiện xe bán tải', position: 10, change: +4, volume: 490 },
]

const articleStats = {
  total: 300,
  pending: 12,
  thisMonth: 24,
  lastMonth: 18,
}

// ── Columns ──────────────────────────────────────────────────────────────────

const keywordColumns: ColumnsType<Keyword> = [
  {
    title: '#',
    dataIndex: 'position',
    width: 52,
    render: (pos) => (
      <div style={{
        width: 28, height: 28, borderRadius: '50%',
        background: pos <= 3 ? '#f6ffed' : pos <= 10 ? '#e6f4ff' : '#fafafa',
        border: `1px solid ${pos <= 3 ? '#b7eb8f' : pos <= 10 ? '#91caff' : '#d9d9d9'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 600, fontSize: 12,
        color: pos <= 3 ? '#52c41a' : pos <= 10 ? '#1677ff' : '#595959',
      }}>
        {pos}
      </div>
    ),
  },
  { title: 'Từ khóa', dataIndex: 'keyword', render: (kw) => <Text strong>{kw}</Text> },
  {
    title: 'Thay đổi', dataIndex: 'change', width: 90, align: 'center',
    render: (v) => v === 0
      ? <Tag color="default">–</Tag>
      : v > 0
        ? <Tag color="success" icon={<ArrowUpOutlined />}>+{v}</Tag>
        : <Tag color="error" icon={<ArrowDownOutlined />}>{v}</Tag>,
  },
  {
    title: 'Lượt tìm', dataIndex: 'volume', width: 100, align: 'right',
    render: (v) => <Text type="secondary">{v.toLocaleString()}</Text>,
  },
]

// ── Component ─────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const total = keywordStats[0].value

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ── Title ── */}
      <div>
        <Title level={4} style={{ margin: 0 }}>Tổng quan</Title>
        <Text type="secondary">Cập nhật lần cuối: hôm nay</Text>
      </div>

      {/* ── Summary cards ── */}
      <Row gutter={[16, 16]}>
        {/* Total */}
        <Col xs={24} sm={12} lg={4}>
          <Card bordered={false} style={{ background: '#1677ff', color: '#fff', height: '100%' }}>
            <Statistic
              title={<Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }}>Tổng từ khóa</Text>}
              value={584}
              valueStyle={{ color: '#fff', fontSize: 32, fontWeight: 700 }}
              prefix={<GlobalOutlined />}
            />
            <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>organic keywords</Text>
          </Card>
        </Col>

        {/* Ranking tiers */}
        {keywordStats.slice(1).map((s) => (
          <Col xs={12} sm={6} lg={4} key={s.label}>
            <Card bordered={false} style={{ height: '100%' }}>
              <div style={{ marginBottom: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>{s.label}</Text>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 28, fontWeight: 700, color: s.color, lineHeight: 1.1 }}>
                  {s.value}
                </span>
                {s.trend !== undefined && (
                  <span style={{
                    fontSize: 12, fontWeight: 600,
                    color: s.trend >= 0 ? '#52c41a' : '#ff4d4f',
                  }}>
                    {s.trend >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                    {Math.abs(s.trend)}
                  </span>
                )}
              </div>
              <Progress
                percent={Math.round((s.value / total) * 100)}
                strokeColor={s.color}
                showInfo={false}
                size="small"
                style={{ marginTop: 8 }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      {/* ── Chart + Articles ── */}
      <Row gutter={[16, 16]}>
        {/* Keyword trend chart */}
        <Col xs={24} lg={16}>
          <Card
            title={<><GlobalOutlined style={{ marginRight: 8, color: '#1677ff' }} />Biểu đồ từ khóa theo tháng</>}
            bordered={false}
          >
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="top3" name="Top 3" stroke="#52c41a" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="top10" name="Top 10" stroke="#1677ff" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="top20" name="Top 20" stroke="#faad14" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>

        {/* Articles stats */}
        <Col xs={24} lg={8}>
          <Card
            title={<><FileTextOutlined style={{ marginRight: 8, color: '#722ed1' }} />Bài viết</>}
            bordered={false}
            style={{ height: '100%' }}
          >
            <Row gutter={[0, 16]}>
              <Col span={24}>
                <Statistic
                  title="Tổng bài viết"
                  value={articleStats.total}
                  suffix={
                    <Tag color="warning" style={{ marginLeft: 8 }}>
                      {articleStats.pending} chưa duyệt
                    </Tag>
                  }
                />
              </Col>
              <Col span={24}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Text type="secondary">Tháng này</Text>
                  <Text strong style={{ color: '#1677ff' }}>{articleStats.thisMonth} bài</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Text type="secondary">Tháng trước</Text>
                  <Text strong>{articleStats.lastMonth} bài</Text>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                  <Text type="secondary">So sánh</Text>
                  <Text strong style={{ color: articleStats.thisMonth >= articleStats.lastMonth ? '#52c41a' : '#ff4d4f' }}>
                    {articleStats.thisMonth >= articleStats.lastMonth ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                    {' '}{Math.abs(articleStats.thisMonth - articleStats.lastMonth)} bài
                    ({Math.round(Math.abs(articleStats.thisMonth - articleStats.lastMonth) / articleStats.lastMonth * 100)}%)
                  </Text>
                </div>
              </Col>
              <Col span={24} style={{ marginTop: 8 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>Tỷ lệ duyệt</Text>
                <Progress
                  percent={Math.round((articleStats.total - articleStats.pending) / articleStats.total * 100)}
                  strokeColor="#722ed1"
                  size="small"
                />
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

      {/* ── Top keywords table ── */}
      <Card
        title={<><TrophyOutlined style={{ marginRight: 8, color: '#faad14' }} />Top Organic Keywords</>}
        extra={<Text type="secondary">10 từ khóa xếp hạng tốt nhất</Text>}
        bordered={false}
      >
        <Table
          dataSource={topKeywords}
          columns={keywordColumns}
          pagination={false}
          size="small"
          rowHoverable
        />
      </Card>
    </div>
  )
}
