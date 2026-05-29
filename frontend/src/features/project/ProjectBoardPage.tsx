import { useState } from 'react'
import {
  Card, Col, Row, Button, Space, Tag, Modal, Form, Input, Select,
  DatePicker, Checkbox, Avatar, Tooltip, Empty, Spin, message, Divider,
  Typography, Progress, Badge, Dropdown,
} from 'antd'
import {
  ArrowLeftOutlined, PlusOutlined, EditOutlined, DeleteOutlined,
  CalendarOutlined, UserOutlined, EyeOutlined, EyeInvisibleOutlined,
  EllipsisOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import api from '../../lib/axios'

import dayjs from 'dayjs'

const { Text, Paragraph } = Typography
const { TextArea } = Input

interface EmployeeOption { id: number; fullName: string }

interface ProjectTask {
  id: string
  title: string
  description?: string
  assignedEmployeeId?: number
  assignedEmployeeName?: string
  dueDate?: string
  status: string
  visibleToCustomer: boolean
  createdAt: string
}

interface ProjectDetail {
  id: number
  name: string
  description?: string
  customerId: number
  customerName: string
  contractId?: number
  startDate: string
  endDate: string
  progress: number
  status: string | number
  createdAt?: string
  tasks: ProjectTask[]
}

const TASK_STATUS_DEFS = [
  { value: 'Todo',       label: 'Cần làm',     color: '#bfbfbf', borderColor: '#d9d9d9', desc: 'Công việc mới được giao' },
  { value: 'InProgress', label: 'Đang làm',     color: '#1890ff', borderColor: '#91d5ff', desc: 'Đang triển khai thực hiện' },
  { value: 'Review',     label: 'Kiểm tra',    color: '#fa8c16', borderColor: '#ffd591', desc: 'Đang được review đánh giá' },
  { value: 'Done',       label: 'Hoàn thành',  color: '#52c41a', borderColor: '#b7eb8f', desc: 'Đã nghiệm thu hoàn thành' },
]

export default function ProjectBoardPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [form] = Form.useForm()

  const [upsertOpen, setUpsertOpen] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)

  // Tải chi tiết dự án & tasks
  const { data: project, isLoading } = useQuery({
    queryKey: ['project-detail', id],
    queryFn: () => api.get(`/projects/${id}`).then(r => r.data as ProjectDetail),
    enabled: !!id,
  })

  // Tải danh sách nhân viên để phân công
  const { data: employees } = useQuery({
    queryKey: ['employees-options'],
    queryFn: () => api.get('/projects/employees').then(r => (r.data ?? []) as EmployeeOption[]),
  })

  const taskUpsertMutation = useMutation({
    mutationFn: (values: any) =>
      selectedTaskId
        ? api.put(`/projects/${id}/tasks/${selectedTaskId}`, values)
        : api.post(`/projects/${id}/tasks`, values),
    onSuccess: () => {
      message.success(selectedTaskId ? 'Đã sửa công việc!' : 'Đã giao công việc mới!')
      setUpsertOpen(false)
      form.resetFields()
      setSelectedTaskId(null)
      queryClient.invalidateQueries({ queryKey: ['project-detail', id] })
    },
    onError: () => message.error('Lưu công việc thất bại.')
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: string }) =>
      api.patch(`/projects/${id}/tasks/${taskId}/status`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-detail', id] })
    },
    onError: () => message.error('Cập nhật trạng thái thất bại!')
  })

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => api.delete(`/projects/${id}/tasks/${taskId}`),
    onSuccess: () => {
      message.success('Đã xóa công việc.')
      queryClient.invalidateQueries({ queryKey: ['project-detail', id] })
    },
    onError: () => message.error('Không thể xóa công việc này.')
  })

  // Drag and Drop
  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('taskId', String(taskId))
  }

  const handleDrop = (e: React.DragEvent, newStatus: string) => {
    e.preventDefault()
    const taskIdStr = e.dataTransfer.getData('taskId')
    if (taskIdStr) {
      updateStatusMutation.mutate({ taskId: taskIdStr, status: newStatus })
    }
  }

  const handleEditClick = (task: ProjectTask) => {
    setSelectedTaskId(task.id)
    form.setFieldsValue({
      ...task,
      dueDate: task.dueDate ? dayjs(task.dueDate) : null,
    })
    setUpsertOpen(true)
  }

  const handleDeleteClick = (taskId: string) => {
    Modal.confirm({
      title: 'Xác nhận xóa',
      content: 'Bạn có chắc muốn xóa công việc này? Thân nhân/Khách hàng sẽ không thể thấy công việc này nữa.',
      okText: 'Xóa', okType: 'danger', cancelText: 'Hủy',
      onOk: () => deleteTaskMutation.mutateAsync(taskId),
    })
  }

  if (isLoading) {
    return <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
  }

  if (!project) {
    return <div style={{ padding: 40 }}><Empty description="Không tìm thấy dự án này." /></div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header with back button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/admin/projects')} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: '#8c8c8c' }}>Dự án nội bộ</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{project.name}</div>
        </div>
        <Button type="primary" icon={<PlusOutlined />}
          onClick={() => { setSelectedTaskId(null); form.resetFields(); setUpsertOpen(true) }}>
          Giao công việc
        </Button>
      </div>

      {/* Project Overview Bar */}
      <Card size="small" styles={{ body: { padding: '12px 20px' } }}>
        <Row gutter={[16, 12]} align="middle">
          <Col xs={24} sm={6}>
            <div style={{ fontSize: 12, color: '#8c8c8c' }}>Khách hàng sở hữu</div>
            <Text strong style={{ fontSize: 14 }}>{project.customerName}</Text>
          </Col>
          <Col xs={12} sm={6}>
            <div style={{ fontSize: 12, color: '#8c8c8c' }}>Thời gian thực hiện</div>
            <Text style={{ fontSize: 13 }}>
              {dayjs(project.startDate).format('DD/MM/YYYY')} - {dayjs(project.endDate).format('DD/MM/YYYY')}
            </Text>
          </Col>
          <Col xs={12} sm={6}>
            <div style={{ fontSize: 12, color: '#8c8c8c' }}>Trạng thái dự án</div>
            <Tag color={project.status === 'Completed' ? 'green' : 'blue'}>{project.status}</Tag>
          </Col>
          <Col xs={24} sm={6}>
            <div style={{ fontSize: 12, color: '#8c8c8c' }}>Tiến độ chung</div>
            <Progress percent={project.progress ?? 0} size="small" />
          </Col>
        </Row>
      </Card>

      {/* Kanban Board Row */}
      <Row gutter={[12, 12]} style={{ overflowX: 'auto', flexWrap: 'nowrap', paddingBottom: 10, minHeight: 'calc(100vh - 290px)' }}>
        {TASK_STATUS_DEFS.map(statusCol => {
          const colTasks = (project.tasks ?? []).filter(t => t.status === statusCol.value)
          return (
            <Col key={statusCol.value} style={{ minWidth: 280, maxWidth: 350, flex: 1 }}
              onDragOver={e => e.preventDefault()}
              onDrop={e => handleDrop(e, statusCol.value)}>
              <div style={{
                background: '#f5f5f5', borderRadius: 8, padding: 12,
                height: '100%', display: 'flex', flexDirection: 'column',
                borderTop: `4px solid ${statusCol.color}`,
              }}>
                {/* Column Title */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <Text strong style={{ fontSize: 14 }}>{statusCol.label}</Text>
                    <div style={{ fontSize: 11, color: '#8c8c8c' }}>{statusCol.desc}</div>
                  </div>
                  <Badge count={colTasks.length} showZero color="#bfbfbf" />
                </div>

                {/* Column Cards Container */}
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {colTasks.length === 0 ? (
                    <div style={{ padding: '32px 0', textAlign: 'center', background: '#fafafa', borderRadius: 6, border: '1px dashed #e8e8e8' }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>Kéo thả công việc vào đây</Text>
                    </div>
                  ) : colTasks.map(task => (
                    <Card key={task.id} size="small" variant="borderless" hoverable draggable
                      onDragStart={e => handleDragStart(e, task.id)}
                      styles={{ body: { padding: 10 } }}
                      style={{ cursor: 'grab', boxShadow: '0 1px 2px rgba(0,0,0,0.04)', borderRadius: 6 }}>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <Text strong style={{ fontSize: 13, flex: 1 }}>{task.title}</Text>
                        <Dropdown trigger={['click']} menu={{ items: [
                          { key: 'edit',   label: 'Chỉnh sửa', icon: <EditOutlined />, onClick: () => handleEditClick(task) },
                          { key: 'delete', label: 'Xóa', danger: true, icon: <DeleteOutlined />, onClick: () => handleDeleteClick(task.id) },
                        ]}}>
                          <Button size="small" type="text" icon={<EllipsisOutlined />} style={{ marginTop: -4 }} />
                        </Dropdown>
                      </div>

                      {task.description && (
                        <Paragraph ellipsis={{ rows: 2 }} style={{ fontSize: 11.5, color: '#595959', margin: '4px 0 8px 0' }}>
                          {task.description}
                        </Paragraph>
                      )}

                      <Divider style={{ margin: '8px 0' }} />

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        {/* Assigned Employee */}
                        <Tooltip title={task.assignedEmployeeName ? `Phân công: ${task.assignedEmployeeName}` : 'Chưa phân công'}>
                          <Space size={4}>
                            <Avatar size={20} icon={<UserOutlined />} style={{ backgroundColor: task.assignedEmployeeName ? '#1890ff' : '#bfbfbf' }} />
                            <span style={{ fontSize: 11, color: '#595959' }}>
                              {task.assignedEmployeeName ? task.assignedEmployeeName.split(' ').slice(-1)[0] : '—'}
                            </span>
                          </Space>
                        </Tooltip>

                        {/* Customer visibility and Due date */}
                        <Space size={6}>
                          {task.visibleToCustomer ? (
                            <Tooltip title="Khách hàng có thể thấy"><EyeOutlined style={{ color: '#52c41a', fontSize: 12 }} /></Tooltip>
                          ) : (
                            <Tooltip title="Chỉ xem nội bộ"><EyeInvisibleOutlined style={{ color: '#bfbfbf', fontSize: 12 }} /></Tooltip>
                          )}
                          {task.dueDate && (
                            <span style={{ fontSize: 11, color: dayjs(task.dueDate).isBefore(dayjs(), 'day') ? '#ff4d4f' : '#8c8c8c' }}>
                              <CalendarOutlined style={{ marginRight: 2 }} />
                              {dayjs(task.dueDate).format('DD/MM')}
                            </span>
                          )}
                        </Space>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            </Col>
          )
        })}
      </Row>

      {/* Task Upsert Modal */}
      <Modal
        title={selectedTaskId ? 'Chỉnh sửa công việc' : 'Giao công việc mới'}
        open={upsertOpen}
        onCancel={() => setUpsertOpen(false)}
        onOk={() => form.submit()}
        okText="Lưu công việc"
        cancelText="Hủy"
        confirmLoading={taskUpsertMutation.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ status: 'Todo', visibleToCustomer: true }}
          onFinish={values => taskUpsertMutation.mutate({
            ...values,
            dueDate: values.dueDate ? values.dueDate.toISOString() : null,
          })}
          style={{ marginTop: 16 }}
        >
          <Form.Item label="Tiêu đề công việc" name="title" rules={[{ required: true, message: 'Nhập tiêu đề công việc' }]}>
            <Input placeholder="Ví dụ: Lập trình màn hình Dashboard" />
          </Form.Item>
          <Form.Item label="Mô tả chi tiết" name="description">
            <TextArea rows={3} placeholder="Mô tả các công đoạn cần thực hiện..." />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Phân công thực hiện" name="assignedEmployeeId">
                <Select
                  placeholder="Chọn nhân viên"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={employees?.map(e => ({ value: e.id, label: e.fullName }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Hạn hoàn thành" name="dueDate">
                <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                <Select options={TASK_STATUS_DEFS.map(s => ({ value: s.value, label: s.label }))} />
              </Form.Item>
            </Col>
            <Col span={12} style={{ display: 'flex', alignItems: 'center', paddingTop: 30 }}>
              <Form.Item name="visibleToCustomer" valuePropName="checked">
                <Checkbox>Cho phép khách hàng xem trên Portal</Checkbox>
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  )
}
