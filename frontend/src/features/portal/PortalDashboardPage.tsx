import { Card, Row, Col, Statistic, Progress, Table, Tag, Typography, Button, Space, Empty, Skeleton } from 'antd'
import {
  ProjectOutlined, CustomerServiceOutlined,
  PlayCircleOutlined, ArrowRightOutlined,
  SearchOutlined, BarChartOutlined, EyeOutlined, TrophyOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'
import dayjs from 'dayjs'

const { Text, Title } = Typography

export default function PortalDashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['portal-dashboard-projects'],
    queryFn: () => api.get('/portal/projects').then(r => r.data ?? []),
  })

  const { data: tickets = [], isLoading: loadingTickets } = useQuery({
    queryKey: ['portal-dashboard-tickets'],
    queryFn: () => api.get('/portal/tickets').then(r => r.data ?? []),
  })

  const { data: seoData, isLoading: loadingSeo } = useQuery({
    queryKey: ['portal-dashboard-seo'],
    queryFn: () => api.get('/portal/seo/keywords', { params: { pageSize: 1 } }).then(r => r.data),
  })

  const { data: leadData, isLoading: loadingLead } = useQuery({
    queryKey: ['portal-dashboard-lead'],
    queryFn: () => api.get('/portal/lead').then(r => r.data),
  })

  const activeProjects = (projects as any[]).filter((p: any) => p.status === 'InProgress' || p.status === 2)
  const openTickets    = (tickets  as any[]).filter((t: any) => t.status !== 'Closed' && t.status !== 'Resolved')

  const projectColumns = [
    {
      title: 'Dự án', dataIndex: 'name',
      render: (v: string) => (
        <Text strong style={{ color: '#1677ff', cursor: 'pointer' }}
          onClick={() => navigate('/portal/projects')}>{v}</Text>
      ),
    },
    {
      title: 'Tiến độ', dataIndex: 'progress', width: 140,
      render: (v: number) => <Progress percent={v ?? 0} size="small" />,
    },
    {
      title: 'Hạn', dataIndex: 'endDate', width: 110,
      render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
    },
  ]

  const ticketColumns = [
    {
      title: 'Tiêu đề', dataIndex: 'title',
      render: (v: string) => <Text style={{ fontSize: 13 }}>{v}</Text>,
    },
    {
      title: 'Trạng thái', dataIndex: 'status', width: 110,
      render: (v: string) => {
        const color = v === 'Open' ? 'orange' : v === 'InProgress' ? 'blue' : 'default'
        const label = v === 'Open' ? 'Mở' : v === 'InProgress' ? 'Đang xử lý' : v
        return <Tag color={color}>{label}</Tag>
      },
    },
    {
      title: 'Ngày tạo', dataIndex: 'createdAt', width: 110,
      render: (v: string) => v ? dayjs(v).format('DD/MM/YYYY') : '—',
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Welcome Banner */}
      <Card style={{
        background: 'linear-gradient(135deg, #001b31 0%, #0ea5e9 100%)',
        borderRadius: 12, border: 'none',
      }}>
        <Space direction="vertical" size={4}>
          <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, letterSpacing: 1 }}>
            CỔNG THÔNG TIN KHÁCH HÀNG
          </span>
          <Title level={3} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
            Xin chào, {user?.fullName}!
          </Title>
          <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13.5 }}>
            Theo dõi tiến độ SEO, lưu lượng truy cập website và gửi yêu cầu hỗ trợ của bạn.
          </span>
        </Space>
      </Card>

      {/* Stat Cards */}
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={6}>
          <Card size="small" hoverable onClick={() => navigate('/portal/seo/keywords')}
            style={{ cursor: 'pointer', borderTop: '3px solid #0ea5e9' }}>
            <Skeleton loading={loadingSeo} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Từ khóa SEO</span>}
                value={seoData?.stats?.total ?? 0}
                prefix={<SearchOutlined style={{ color: '#0ea5e9' }} />}
                valueStyle={{ color: '#0ea5e9', fontWeight: 800 }}
              />
              {(seoData?.stats?.top10 ?? 0) > 0 && (
                <div style={{ fontSize: 11, color: '#52c41a', marginTop: 4 }}>
                  <TrophyOutlined /> {seoData.stats.top10} từ khóa Top 10
                </div>
              )}
            </Skeleton>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" hoverable onClick={() => navigate('/portal/lead')}
            style={{ cursor: 'pointer', borderTop: '3px solid #10b981' }}>
            <Skeleton loading={loadingLead} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Lượt truy cập</span>}
                value={leadData?.totalVisits ?? 0}
                prefix={<EyeOutlined style={{ color: '#10b981' }} />}
                valueStyle={{ color: '#10b981', fontWeight: 800 }}
              />
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>30 ngày qua</div>
            </Skeleton>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" hoverable onClick={() => navigate('/portal/projects')}
            style={{ cursor: 'pointer', borderTop: '3px solid #1677ff' }}>
            <Skeleton loading={loadingProjects} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Dự án đang chạy</span>}
                value={activeProjects.length}
                prefix={<PlayCircleOutlined style={{ color: '#1677ff' }} />}
                valueStyle={{ color: '#1677ff', fontWeight: 800 }}
              />
            </Skeleton>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small" hoverable onClick={() => navigate('/portal/tickets')}
            style={{ cursor: 'pointer', borderTop: '3px solid #fa8c16' }}>
            <Skeleton loading={loadingTickets} active paragraph={{ rows: 1 }}>
              <Statistic
                title={<span style={{ fontSize: 12 }}>Yêu cầu đang mở</span>}
                value={openTickets.length}
                prefix={<CustomerServiceOutlined style={{ color: '#fa8c16' }} />}
                valueStyle={{ color: '#fa8c16', fontWeight: 800 }}
              />
            </Skeleton>
          </Card>
        </Col>
      </Row>

      {/* Quick actions */}
      <Row gutter={[12, 12]}>
        {[
          { icon: <SearchOutlined />, label: 'Xem từ khóa SEO', sub: 'Theo dõi thứ hạng từ khóa', color: '#0ea5e9', path: '/portal/seo/keywords' },
          { icon: <BarChartOutlined />, label: 'Thống kê traffic', sub: 'Lượt truy cập website', color: '#10b981', path: '/portal/lead' },
          { icon: <ProjectOutlined />, label: 'Dự án của tôi', sub: 'Xem tiến độ các dự án', color: '#1677ff', path: '/portal/projects' },
          { icon: <CustomerServiceOutlined />, label: 'Hỗ trợ kỹ thuật', sub: 'Gửi yêu cầu hỗ trợ', color: '#fa8c16', path: '/portal/tickets' },
        ].map((item, i) => (
          <Col xs={12} sm={6} key={i}>
            <Card hoverable onClick={() => navigate(item.path)}
              style={{ cursor: 'pointer', textAlign: 'center', borderRadius: 8 }}
              styles={{ body: { padding: '16px 12px' } }}>
              <div style={{
                width: 44, height: 44, borderRadius: '50%',
                background: item.color + '18', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 10px',
                fontSize: 20, color: item.color,
              }}>
                {item.icon}
              </div>
              <Text strong style={{ fontSize: 13, display: 'block' }}>{item.label}</Text>
              <Text type="secondary" style={{ fontSize: 11 }}>{item.sub}</Text>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Detail tables */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={14}>
          <Card
            title={<Space><PlayCircleOutlined style={{ color: '#1677ff' }} /><span style={{ fontWeight: 700 }}>Dự án đang thực hiện</span></Space>}
            extra={<Button type="link" size="small" onClick={() => navigate('/portal/projects')} icon={<ArrowRightOutlined />} iconPosition="end">Xem tất cả</Button>}
          >
            <Table
              dataSource={activeProjects.slice(0, 5)}
              columns={projectColumns}
              rowKey="id"
              pagination={false}
              size="small"
              loading={loadingProjects}
              locale={{ emptyText: <Empty description="Không có dự án nào đang chạy" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            title={<Space><CustomerServiceOutlined style={{ color: '#fa8c16' }} /><span style={{ fontWeight: 700 }}>Yêu cầu hỗ trợ đang mở</span></Space>}
            extra={<Button type="link" size="small" onClick={() => navigate('/portal/tickets')} icon={<ArrowRightOutlined />} iconPosition="end">Xem tất cả</Button>}
          >
            <Table
              dataSource={openTickets.slice(0, 5)}
              columns={ticketColumns}
              rowKey="id"
              pagination={false}
              size="small"
              loading={loadingTickets}
              locale={{ emptyText: <Empty description="Không có yêu cầu nào đang mở" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
