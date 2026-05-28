import { Card, Row, Col, Statistic, Progress, Table, Tag, Typography, Button, Space, Empty } from 'antd'
import {
  ProjectOutlined, FileTextOutlined, CustomerServiceOutlined,
  PlayCircleOutlined, ArrowRightOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'

import { useAuthStore } from '../../store/authStore'
import { fmtVnd } from '../../lib/format'
import dayjs from 'dayjs'

const { Text, Title } = Typography

interface DashboardSummary {
  projectsCount: number
  contractsCount: number
  ticketsCount: number
  activeProjects: any[]
  contracts: any[]
}

export default function PortalDashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  // Tải thông tin tổng hợp cho Portal Dashboard
  const { data: summary, isLoading } = useQuery({
    queryKey: ['portal-dashboard-summary'],
    queryFn: async () => {
      // Gọi song song các API để lấy số liệu tổng hợp
      const [projectsRes, contractsRes, ticketsRes] = await Promise.all([
        api.get('/portal/projects'),
        api.get('/contracts', { params: { pageSize: 50 } }), // Hệ thống contracts controller tự động filter nếu là khách hàng (hoặc ở đây gọi api lấy danh sách)
        api.get('/portal/tickets'),
      ])
      
      const projects = (projectsRes.data ?? []) as any[]
      const tickets = (ticketsRes.data ?? []) as any[]
      
      // Ở đây contractsRes trả về { total, items }
      const contracts = (contractsRes.data?.items ?? []) as any[]

      return {
        projectsCount: projects.length,
        contractsCount: contracts.length,
        ticketsCount: tickets.filter(t => t.status !== 'Closed' && t.status !== 'Resolved').length,
        activeProjects: projects.filter(p => p.status === 'InProgress').slice(0, 5),
        contracts: contracts.slice(0, 5),
      } as DashboardSummary
    }
  })

  const projectColumns = [
    {
      title: 'Dự án',
      dataIndex: 'name',
      render: (v: string, _r: any) => (
        <Text strong style={{ color: '#1677ff', cursor: 'pointer' }} onClick={() => navigate('/portal/projects')}>
          {v}
        </Text>
      )
    },
    {
      title: 'Tiến độ',
      dataIndex: 'progress',
      render: (v: number) => <Progress percent={v} size="small" />
    },
    {
      title: 'Hạn hoàn thành',
      dataIndex: 'endDate',
      render: (v: string) => dayjs(v).format('DD/MM/YYYY')
    }
  ]

  const contractColumns = [
    {
      title: 'Mã hợp đồng',
      dataIndex: 'code',
      render: (v: string) => <Text strong>{v}</Text>
    },
    {
      title: 'Giá trị',
      dataIndex: 'totalValue',
      render: (v: number, r: any) => <Text strong style={{ color: '#52c41a' }}>{fmtVnd(v ?? r.value)}</Text>
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      render: (v: string) => <Tag color={v === 'Active' ? 'green' : 'default'}>{v}</Tag>
    }
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Welcome Banner */}
      <Card style={{
        background: 'linear-gradient(135deg, #001b31 0%, #003a6c 100%)',
        borderRadius: 12,
        border: 'none',
      }}>
        <Space direction="vertical" size={4}>
          <span style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: 13 }}>CỔNG THÔNG TIN KHÁCH HÀNG</span>
          <Title level={3} style={{ color: '#fff', margin: 0, fontWeight: 700 }}>
            Xin chào, {user?.fullName}!
          </Title>
          <span style={{ color: 'rgba(255, 255, 255, 0.8)', fontSize: 13.5 }}>
            Chào mừng bạn quay lại. Tại đây bạn có thể giám sát tiến độ thực tế của dự án, ký hợp đồng và gửi yêu cầu hỗ trợ nhanh chóng.
          </span>
        </Space>
      </Card>

      {/* Stats Cards */}
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={8}>
          <Card size="small" hoverable onClick={() => navigate('/portal/projects')} style={{ cursor: 'pointer' }}>
            <Statistic
              title="Dự án của bạn"
              value={summary?.projectsCount ?? 0}
              prefix={<ProjectOutlined />}
              valueStyle={{ color: '#1677ff' }}
              loading={isLoading}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" hoverable onClick={() => navigate('/portal/projects')} style={{ cursor: 'pointer' }}>
            <Statistic
              title="Hợp đồng ký kết"
              value={summary?.contractsCount ?? 0}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#52c41a' }}
              loading={isLoading}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" hoverable onClick={() => navigate('/portal/tickets')} style={{ cursor: 'pointer' }}>
            <Statistic
              title="Yêu cầu hỗ trợ đang mở"
              value={summary?.ticketsCount ?? 0}
              prefix={<CustomerServiceOutlined />}
              valueStyle={{ color: '#fa8c16' }}
              loading={isLoading}
            />
          </Card>
        </Col>
      </Row>

      {/* Detail grids */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card
            title={
              <Space>
                <PlayCircleOutlined style={{ color: '#1677ff' }} />
                <span style={{ fontSize: 14, fontWeight: 700 }}>Tiến độ dự án đang chạy</span>
              </Space>
            }
            extra={
              <Button type="link" size="small" onClick={() => navigate('/portal/projects')} icon={<ArrowRightOutlined />} iconPosition="end">
                Xem tất cả
              </Button>
            }
          >
            <Table
              dataSource={summary?.activeProjects ?? []}
              columns={projectColumns}
              rowKey="id"
              pagination={false}
              size="middle"
              loading={isLoading}
              locale={{ emptyText: <Empty description="Hiện không có dự án nào đang chạy." image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <Space>
                <FileTextOutlined style={{ color: '#52c41a' }} />
                <span style={{ fontSize: 14, fontWeight: 700 }}>Hợp đồng gần đây</span>
              </Space>
            }
            extra={
              <Button type="link" size="small" onClick={() => navigate('/portal/projects')}>
                Xem tất cả
              </Button>
            }
          >
            <Table
              dataSource={summary?.contracts ?? []}
              columns={contractColumns}
              rowKey="id"
              pagination={false}
              size="middle"
              loading={isLoading}
              locale={{ emptyText: <Empty description="Chưa ký kết hợp đồng nào." image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
