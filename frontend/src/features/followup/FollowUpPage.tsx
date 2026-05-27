import { useState } from 'react'
import {
  Badge, Button, Card, Col, Empty, Row, Space,
  Table, Tag, Tooltip, Typography, Popconfirm, message,
} from 'antd'
import {
  CheckOutlined, ClockCircleOutlined, ExclamationCircleOutlined,
  PhoneOutlined, CalendarOutlined, TeamOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import 'dayjs/locale/vi'

dayjs.extend(relativeTime)
dayjs.locale('vi')

const { Text } = Typography

interface FollowUpItem {
  activityId: string
  customerId: string
  customerName: string
  customerCode: string
  activityType: string
  note: string
  nextFollowUpDate: string
  daysUntilDue: number
}

interface FollowUpResponse {
  items: FollowUpItem[]
  overdueCount: number
  todayCount: number
  weekCount: number
}

type FilterType = 'all' | 'overdue' | 'today' | 'week'

function overdueColor(daysUntilDue: number): string {
  if (daysUntilDue < 0) return '#ff4d4f'
  if (daysUntilDue === 0) return '#fa8c16'
  return '#1677ff'
}

export default function FollowUpPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<FilterType>('all')

  const { data, isLoading } = useQuery<FollowUpResponse>({
    queryKey: ['follow-ups', filter],
    queryFn: () => api.get('/follow-ups', { params: { filter } }).then(r => r.data),
    refetchInterval: 60_000,
  })

  const dismissMutation = useMutation({
    mutationFn: (activityId: string) => api.delete(`/follow-ups/${activityId}/dismiss`),
    onSuccess: () => {
      message.success('Đã đánh dấu hoàn thành')
      queryClient.invalidateQueries({ queryKey: ['follow-ups'] })
    },
    onError: () => message.error('Không thể cập nhật'),
  })

  const statCards = [
    {
      key: 'overdue' as FilterType,
      label: 'Quá hạn',
      count: data?.overdueCount ?? 0,
      color: '#ff4d4f',
      icon: <ExclamationCircleOutlined />,
    },
    {
      key: 'today' as FilterType,
      label: 'Hôm nay',
      count: data?.todayCount ?? 0,
      color: '#fa8c16',
      icon: <ClockCircleOutlined />,
    },
    {
      key: 'week' as FilterType,
      label: 'Tuần này',
      count: data?.weekCount ?? 0,
      color: '#1677ff',
      icon: <CalendarOutlined />,
    },
  ]

  const columns = [
    {
      title: 'Khách hàng',
      key: 'customer',
      render: (_: unknown, row: FollowUpItem) => (
        <div>
          <Text strong style={{ fontSize: 13, display: 'block' }}>{row.customerName}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>{row.customerCode}</Text>
        </div>
      ),
    },
    {
      title: 'Hoạt động',
      dataIndex: 'note',
      render: (v: string) => <Text style={{ fontSize: 13 }}>{v || '—'}</Text>,
    },
    {
      title: 'Loại',
      dataIndex: 'activityType',
      width: 120,
      render: (v: string) => <Tag icon={<PhoneOutlined />}>{v}</Tag>,
    },
    {
      title: 'Cần liên hệ',
      dataIndex: 'nextFollowUpDate',
      width: 160,
      render: (v: string, row: FollowUpItem) => (
        <div>
          <Text style={{ color: overdueColor(row.daysUntilDue), fontWeight: 600, fontSize: 13, display: 'block' }}>
            {dayjs(v).fromNow()}
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {dayjs(v).format('DD/MM/YYYY')}
          </Text>
        </div>
      ),
    },
    {
      title: 'Hành động',
      key: 'actions',
      width: 100,
      render: (_: unknown, row: FollowUpItem) => (
        <Popconfirm
          title="Đánh dấu đã liên hệ xong?"
          onConfirm={() => dismissMutation.mutate(row.activityId)}
        >
          <Tooltip title="Hoàn thành">
            <Button
              type="primary"
              size="small"
              icon={<CheckOutlined />}
              loading={dismissMutation.isPending}
            />
          </Tooltip>
        </Popconfirm>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title="Công việc cần làm"
        breadcrumbs={[{ title: 'CRM' }, { title: 'Công việc' }]}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {statCards.map(card => (
          <Col xs={24} sm={8} key={card.key}>
            <Card
              hoverable
              onClick={() => setFilter(f => f === card.key ? 'all' : card.key)}
              style={{
                borderTop: `3px solid ${card.color}`,
                cursor: 'pointer',
                opacity: filter !== 'all' && filter !== card.key ? 0.6 : 1,
              }}
            >
              <Space>
                <Badge count={card.count} color={card.color} overflowCount={99}>
                  <span style={{ color: card.color, fontSize: 22 }}>{card.icon}</span>
                </Badge>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: card.color, lineHeight: 1 }}>
                    {card.count}
                  </div>
                  <Text type="secondary" style={{ fontSize: 12 }}>{card.label}</Text>
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>

      <Card
        title={
          <Space>
            <TeamOutlined style={{ color: '#1677ff' }} />
            <Text strong>Danh sách theo dõi</Text>
            {filter !== 'all' && (
              <Tag
                color="blue"
                closable
                onClose={() => setFilter('all')}
              >
                {statCards.find(c => c.key === filter)?.label}
              </Tag>
            )}
          </Space>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="activityId"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          size="small"
          scroll={{ x: 700 }}
          locale={{ emptyText: <Empty description="Không có công việc nào" /> }}
          pagination={{ pageSize: 20, showTotal: t => `${t} công việc` }}
        />
      </Card>
    </>
  )
}
