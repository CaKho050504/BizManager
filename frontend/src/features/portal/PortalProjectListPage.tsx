import { useState } from 'react'
import {
  Table, Button, Tag, Card, Row, Col, Drawer, Timeline, Empty,
  Spin, Typography, Badge, Divider, Tooltip,
} from 'antd'
import {
  ProjectOutlined, ClockCircleOutlined, EyeOutlined,
  CalendarOutlined, UserOutlined, CheckCircleOutlined, SyncOutlined,
  PlayCircleOutlined, SearchOutlined, CheckOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import dayjs from 'dayjs'
import { useProjectStore } from '../../store/projectStore'

const { Text, Paragraph } = Typography

interface PortalTask {
  id: number
  title: string
  description?: string
  assignedEmployeeName?: string
  dueDate?: string
  status: string
  createdAt: string
}

interface PortalProjectDetail {
  id: number
  name: string
  description?: string
  startDate: string
  endDate: string
  progress: number
  status: string | number
  createdAt: string
  tasks: PortalTask[]
}

interface PortalProject {
  id: number
  name: string
  description?: string
  startDate: string
  endDate: string
  progress: number
  status: string | number
  createdAt: string
}

const STATUS_DEFS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  Planning:   { label: 'Lên kế hoạch', color: 'default', icon: <CalendarOutlined /> },
  InProgress: { label: 'Đang triển khai', color: 'blue',   icon: <PlayCircleOutlined /> },
  Active:     { label: 'Đang hoạt động', color: 'green', icon: <PlayCircleOutlined /> },
  Suspended:  { label: 'Tạm dừng',     color: 'orange', icon: <SyncOutlined /> },
  Completed:  { label: 'Hoàn thành',   color: 'green',  icon: <CheckCircleOutlined /> },
  1:          { label: 'Đang hoạt động', color: 'green', icon: <PlayCircleOutlined /> },
  2:          { label: 'Đang triển khai', color: 'blue', icon: <PlayCircleOutlined /> },
  3:          { label: 'Hoàn thành', color: 'green', icon: <CheckCircleOutlined /> },
  4:          { label: 'Tạm dừng', color: 'orange', icon: <SyncOutlined /> },
}

const TASK_STATUS_DEFS: Record<string, { label: string; color: string }> = {
  Todo:       { label: 'Chờ thực hiện', color: 'default' },
  InProgress: { label: 'Đang triển khai', color: 'processing' },
  Review:     { label: 'Đang kiểm tra', color: 'warning' },
  Done:       { label: 'Đã hoàn thành', color: 'success' },
}

export default function PortalProjectListPage() {
  const navigate = useNavigate()
  const { currentProjectId, switchProject } = useProjectStore()
  const [detailProjectId, setDetailProjectId] = useState<number | null>(null)

  function handleSelectProject(id: number) {
    switchProject(id)
    navigate('/portal/seo/keywords')
  }

  function getProjectStatusDef(status: string | number) {
    return STATUS_DEFS[String(status)] ?? {
      label: status ? String(status) : 'Chưa cập nhật',
      color: 'default',
      icon: undefined,
    }
  }

  // Lấy danh sách dự án của riêng khách hàng
  const { data: projects, isLoading } = useQuery({
    queryKey: ['portal-projects'],
    queryFn: () => api.get('/portal/projects').then(r => r.data as PortalProject[]),
  })

  // Lấy chi tiết dự án & tasks được cho phép nhìn thấy
  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['portal-project-detail', detailProjectId],
    queryFn: () => api.get(`/portal/projects/${detailProjectId}`).then(r => r.data as PortalProjectDetail),
    enabled: !!detailProjectId,
  })

  const columns = [
    {
      title: 'Tên dự án',
      dataIndex: 'name',
      render: (v: string, record: PortalProject) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, fontSize: 13.5 }}
            onClick={() => setDetailProjectId(record.id)}>
            {v}
          </Button>
          {currentProjectId === record.id && (
            <Tag color="blue" style={{ fontSize: 10, borderRadius: 10 }}>
              <CheckOutlined /> Đang xem
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Thời gian',
      render: (_: any, r: PortalProject) => (
        <span style={{ fontSize: 12 }}>
          {dayjs(r.startDate).format('DD/MM/YYYY')} — {dayjs(r.endDate).format('DD/MM/YYYY')}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 150,
      render: (v: string) => {
        const def = getProjectStatusDef(v)
        return <Tag icon={def?.icon} color={def?.color}>{def?.label ?? v}</Tag>
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 220,
      align: 'right' as const,
      render: (_: any, record: PortalProject) => (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <Button size="small" icon={<EyeOutlined />}
            onClick={() => setDetailProjectId(record.id)}>
            Chi tiết
          </Button>
          <Tooltip title="Lọc toàn bộ báo cáo SEO, Lead theo dự án này">
            <Button
              size="small"
              type={currentProjectId === record.id ? 'primary' : 'default'}
              icon={currentProjectId === record.id ? <CheckOutlined /> : <SearchOutlined />}
              onClick={() => handleSelectProject(record.id)}
            >
              {currentProjectId === record.id ? 'Đang xem' : 'Xem báo cáo'}
            </Button>
          </Tooltip>
        </div>
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Dự án của bạn"
        breadcrumbs={[{ title: 'Portal Khách hàng' }, { title: 'Dự án' }]}
      />

      {/* Projects Grid Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          columns={columns}
          dataSource={projects ?? []}
          loading={isLoading}
          rowKey="id"
          rowClassName={(r: PortalProject) =>
            currentProjectId === r.id ? 'ant-table-row-selected' : ''
          }
          pagination={{ showSizeChanger: true, showTotal: total => `Tổng số: ${total} dự án` }}
          scroll={{ x: 800 }}
        />
      </Card>

      {/* Project Detail Drawer */}
      <Drawer
        title={
          detailData && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ProjectOutlined style={{ color: '#1677ff' }} />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{detailData.name}</div>
                <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                  Thời hạn: {dayjs(detailData.startDate).format('DD/MM/YYYY')} - {dayjs(detailData.endDate).format('DD/MM/YYYY')}
                </div>
              </div>
            </div>
          )
        }
        open={!!detailProjectId}
        onClose={() => setDetailProjectId(null)}
        width={560}
        destroyOnHidden
      >
        {detailLoading ? (
          <div style={{ padding: 40, textAlign: 'center' }}><Spin size="large" /></div>
        ) : detailData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>
            {/* Overview */}
            <Card size="small" style={{ background: '#fafafa' }}>
              <Row gutter={16}>
                <Col span={12}>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>Trạng thái</div>
                  {(() => {
                    const def = getProjectStatusDef(detailData.status)
                    return <Tag icon={def.icon} color={def.color}>{def.label}</Tag>
                  })()}
                </Col>
                <Col span={12}>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>Thời gian</div>
                  <Text style={{ fontSize: 12 }}>
                    {dayjs(detailData.startDate).format('DD/MM/YYYY')} - {dayjs(detailData.endDate).format('DD/MM/YYYY')}
                  </Text>
                </Col>
              </Row>
              {detailData.description && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>Mô tả dự án</div>
                  <Paragraph style={{ margin: 0, fontSize: 12.5 }}>{detailData.description}</Paragraph>
                </div>
              )}
            </Card>

            <Divider style={{ margin: '6px 0' }}><Text type="secondary" style={{ fontSize: 12 }}>Tiến trình công việc</Text></Divider>

            {/* Project Tasks Timeline */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8 }}>
              {(detailData.tasks ?? []).length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Dự án chưa khởi tạo các công việc bàn giao công khai." />
              ) : (
                <Timeline
                  mode="left"
                  items={(detailData.tasks ?? []).map(t => {
                    const statusConfig = TASK_STATUS_DEFS[t.status]
                    return {
                      key: t.id,
                      dot: t.status === 'Done' ? <CheckCircleOutlined style={{ color: '#52c41a' }} /> : <ClockCircleOutlined />,
                      label: (
                        <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                          {t.dueDate ? `Hạn: ${dayjs(t.dueDate).format('DD/MM/YYYY')}` : 'Không có hạn'}
                        </div>
                      ),
                      children: (
                        <div style={{
                          background: '#f9f9f9',
                          padding: '8px 12px',
                          borderRadius: 6,
                          border: '1px solid #f0f0f0',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <Text strong style={{ fontSize: 13 }}>{t.title}</Text>
                            <Badge status={statusConfig?.color as any} text={statusConfig?.label} />
                          </div>
                          
                          {t.description && (
                            <Paragraph style={{ margin: '4px 0 0 0', fontSize: 11.5, color: '#595959' }}>
                              {t.description}
                            </Paragraph>
                          )}
                          
                          {t.assignedEmployeeName && (
                            <div style={{ marginTop: 6, fontSize: 11, color: '#8c8c8c' }}>
                              <UserOutlined style={{ marginRight: 4 }} />
                              Phụ trách: {t.assignedEmployeeName}
                            </div>
                          )}
                        </div>
                      ),
                    }
                  })}
                />
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
