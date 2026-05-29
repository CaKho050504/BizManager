import { useState } from 'react'
import {
  Table, Button, Input, Tag, Card, Drawer, Form,
  Select, Avatar, Typography, message, Empty, Spin,
  Divider, Modal,
} from 'antd'
import {
  PlusOutlined, EyeOutlined, SendOutlined,
  CommentOutlined, ClockCircleOutlined,
  UserOutlined, ExclamationCircleOutlined, SyncOutlined, CheckCircleOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import dayjs from 'dayjs'

const { Text, Paragraph } = Typography
const { TextArea } = Input

interface PortalTicket {
  id: number
  subject: string
  priority: string
  status: string
  createdAt: string
}

interface TicketComment {
  id: number
  content: string
  isCustomerReply: boolean
  authorName: string
  createdAt: string
}

interface PortalTicketDetail extends PortalTicket {
  description: string
  comments: TicketComment[]
}

const PRIORITY_DEFS: Record<string, { label: string; color: string }> = {
  Low:    { label: 'Thấp',    color: 'default' },
  Medium: { label: 'Trung bình', color: 'blue' },
  High:   { label: 'Cao',     color: 'orange' },
  Urgent: { label: 'Khẩn cấp', color: 'red' },
}

const STATUS_DEFS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  Open:       { label: 'Đang chờ xử lý', color: 'blue',    icon: <ClockCircleOutlined /> },
  InProgress: { label: 'Đang giải quyết', color: 'processing', icon: <SyncOutlined spin /> },
  Resolved:   { label: 'Đã hoàn thành',  color: 'success',  icon: <CheckCircleOutlined /> },
  Closed:     { label: 'Đã đóng',        color: 'default',   icon: <ExclamationCircleOutlined /> },
}

export default function PortalTicketListPage() {
  const queryClient = useQueryClient()
  const [createForm] = Form.useForm()
  const [commentForm] = Form.useForm()

  const [createOpen, setCreateOpen] = useState(false)
  const [detailTicketId, setDetailTicketId] = useState<number | null>(null)

  // Lấy danh sách ticket của khách hàng
  const { data: tickets, isLoading } = useQuery({
    queryKey: ['portal-tickets'],
    queryFn: () => api.get('/portal/tickets').then(r => r.data as PortalTicket[]),
  })

  // Lấy chi tiết ticket & bình luận
  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['portal-ticket-detail', detailTicketId],
    queryFn: () => api.get(`/tickets/${detailTicketId}`).then(r => r.data as PortalTicketDetail),
    enabled: !!detailTicketId,
  })

  const createMutation = useMutation({
    mutationFn: (values: any) => api.post('/portal/tickets', values),
    onSuccess: () => {
      message.success('Gửi yêu cầu hỗ trợ thành công! Nhân viên sẽ phản hồi bạn sớm nhất.')
      setCreateOpen(false)
      createForm.resetFields()
      queryClient.invalidateQueries({ queryKey: ['portal-tickets'] })
    },
    onError: () => message.error('Gửi yêu cầu thất bại.')
  })

  const addCommentMutation = useMutation({
    mutationFn: (content: string) =>
      api.post(`/tickets/${detailTicketId}/comments`, { content }),
    onSuccess: () => {
      commentForm.resetFields()
      queryClient.invalidateQueries({ queryKey: ['portal-ticket-detail', detailTicketId] })
    },
    onError: () => message.error('Gửi phản hồi thất bại!')
  })

  const columns = [
    {
      title: 'Chủ đề yêu cầu hỗ trợ',
      dataIndex: 'subject',
      render: (v: string, record: PortalTicket) => (
        <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, fontSize: 13.5 }}
          onClick={() => setDetailTicketId(record.id)}>
          {v}
        </Button>
      ),
    },
    {
      title: 'Mức độ ưu tiên',
      dataIndex: 'priority',
      width: 140,
      render: (v: string) => {
        const def = PRIORITY_DEFS[v]
        return <Tag color={def?.color}>{def?.label ?? v}</Tag>
      },
    },
    {
      title: 'Trạng thái xử lý',
      dataIndex: 'status',
      width: 160,
      render: (v: string) => {
        const def = STATUS_DEFS[v]
        return <Tag icon={def?.icon} color={def?.color}>{def?.label ?? v}</Tag>
      },
    },
    {
      title: 'Ngày gửi',
      dataIndex: 'createdAt',
      width: 150,
      render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm'),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 100,
      align: 'right' as const,
      render: (_: any, record: PortalTicket) => (
        <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => setDetailTicketId(record.id)}>
          Xem chi tiết
        </Button>
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Yêu cầu hỗ trợ (Support Tickets)"
        breadcrumbs={[{ title: 'Portal Khách hàng' }, { title: 'Yêu cầu hỗ trợ' }]}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
            Gửi yêu cầu mới
          </Button>
        }
      />

      {/* Tickets List Table */}
      <Card styles={{ body: { padding: 0 } }}>
        <Table
          columns={columns}
          dataSource={tickets ?? []}
          loading={isLoading}
          rowKey="id"
          pagination={{ showSizeChanger: true, showTotal: total => `Tổng số: ${total} yêu cầu` }}
          scroll={{ x: 800 }}
        />
      </Card>

      {/* Create Ticket Modal */}
      <Modal
        title="Gửi yêu cầu hỗ trợ mới"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => createForm.submit()}
        okText="Gửi yêu cầu"
        cancelText="Hủy"
        confirmLoading={createMutation.isPending}
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{ priority: 'Medium' }}
          onFinish={values => createMutation.mutate(values)}
          style={{ marginTop: 16 }}
        >
          <Form.Item label="Chủ đề / Vấn đề cần hỗ trợ" name="subject" rules={[{ required: true, message: 'Nhập tiêu đề yêu cầu' }]}>
            <Input placeholder="Ví dụ: Lỗi không ký số được hợp đồng HD006" />
          </Form.Item>
          <Form.Item label="Mức độ ưu tiên" name="priority" rules={[{ required: true }]}>
            <Select options={Object.entries(PRIORITY_DEFS).map(([k, v]) => ({ value: k, label: v.label }))} />
          </Form.Item>
          <Form.Item label="Mô tả chi tiết vấn đề" name="description" rules={[{ required: true, message: 'Nhập mô tả vấn đề' }]}>
            <TextArea rows={4} placeholder="Vui lòng mô tả chi tiết sự cố hoặc yêu cầu để nhân viên hỗ trợ bạn tốt nhất..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* Ticket Details & Chat Timeline Drawer */}
      <Drawer
        title={
          detailData && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CommentOutlined style={{ color: '#1677ff' }} />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{detailData.subject}</div>
                <div style={{ fontSize: 11, color: '#8c8c8c' }}>
                  Trạng thái: <Tag color={STATUS_DEFS[detailData.status]?.color}>{STATUS_DEFS[detailData.status]?.label}</Tag>
                </div>
              </div>
            </div>
          )
        }
        open={!!detailTicketId}
        onClose={() => setDetailTicketId(null)}
        width={560}
        destroyOnHidden
      >
        {detailLoading ? (
          <div style={{ padding: 40, textAlign: 'center' }}><Spin size="large" /></div>
        ) : detailData && (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 16 }}>
            {/* Description Card */}
            <Card size="small" style={{ background: '#fafafa', border: '1px solid #f0f0f0' }}>
              <div style={{ fontSize: 11, color: '#8c8c8c', marginBottom: 4 }}>
                Nội dung yêu cầu ban đầu — {dayjs(detailData.createdAt).format('DD/MM/YYYY HH:mm')}
              </div>
              <Paragraph style={{ margin: 0, fontSize: 13, whiteSpace: 'pre-wrap' }}>
                {detailData.description}
              </Paragraph>
              <div style={{ marginTop: 8 }}>
                <Tag color={PRIORITY_DEFS[detailData.priority]?.color}>Ưu tiên: {PRIORITY_DEFS[detailData.priority]?.label}</Tag>
              </div>
            </Card>

            <Divider style={{ margin: '6px 0' }}><Text type="secondary" style={{ fontSize: 12 }}>Trao đổi hỗ trợ</Text></Divider>

            {/* Comments Area (Chat bubbles) */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(detailData.comments ?? []).length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Yêu cầu đang chờ nhân viên tiếp nhận phản hồi." />
              ) : (
                (detailData.comments ?? []).map(c => {
                  const isCustomer = c.isCustomerReply
                  return (
                    <div key={c.id} style={{
                      display: 'flex',
                      justifyContent: isCustomer ? 'flex-end' : 'flex-start',
                      marginBottom: 8,
                    }}>
                      <div style={{
                        display: 'flex',
                        flexDirection: isCustomer ? 'row-reverse' : 'row',
                        gap: 8,
                        maxWidth: '85%',
                      }}>
                        <Avatar size={28} icon={<UserOutlined />} style={{ backgroundColor: isCustomer ? '#87d068' : '#1677ff', flexShrink: 0 }} />
                        <div>
                          {/* Author info */}
                          <div style={{
                            fontSize: 10.5,
                            color: '#8c8c8c',
                            textAlign: isCustomer ? 'right' as const : 'left' as const,
                            marginBottom: 2,
                          }}>
                            {c.authorName ?? (isCustomer ? 'Bạn' : 'Hỗ trợ')} · {dayjs(c.createdAt).format('HH:mm DD/MM')}
                          </div>
                          {/* Chat bubble */}
                          <div style={{
                            background: isCustomer ? '#87d068' : '#f5f5f5',
                            color: isCustomer ? '#fff' : '#000',
                            padding: '8px 12px',
                            borderRadius: isCustomer ? '12px 0 12px 12px' : '0 12px 12px 12px',
                            fontSize: 12.5,
                            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                          }}>
                            {c.content}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Input Comment Box */}
            <Card size="small" styles={{ body: { padding: 8 } }} style={{ borderTop: '1px solid #f0f0f0' }}>
              <Form
                form={commentForm}
                onFinish={values => addCommentMutation.mutate(values.content)}
              >
                <Form.Item name="content" rules={[{ required: true, message: 'Nhập nội dung phản hồi' }]} style={{ marginBottom: 8 }}>
                  <TextArea rows={2} placeholder="Nhập câu trả lời hoặc gửi phản hồi bổ sung..." style={{ resize: 'none' }} />
                </Form.Item>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button type="primary" htmlType="submit" size="small" icon={<SendOutlined />} loading={addCommentMutation.isPending}>
                    Gửi phản hồi
                  </Button>
                </div>
              </Form>
            </Card>
          </div>
        )}
      </Drawer>
    </div>
  )
}
