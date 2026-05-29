import { useState } from 'react'
import {
  Table, Button, Input, Space, Tag, Card, Drawer, Form,
  Grid, Select, Avatar, Typography, message, Empty,
  Spin, Divider,
} from 'antd'
import {
  SearchOutlined, EyeOutlined, CheckCircleOutlined, SendOutlined,
  CommentOutlined, ClockCircleOutlined,
  UserOutlined, ExclamationCircleOutlined, SyncOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import dayjs from 'dayjs'

const { Text, Paragraph } = Typography
const { TextArea } = Input
const { useBreakpoint } = Grid

interface Ticket {
  id: number
  subject: string
  customerId: number
  customerName: string
  priority: string
  status: string
  createdAt: string
}

interface TicketComment {
  id: number
  content: string
  isCustomerReply: boolean
  authorName: string
  avatarUrl?: string
  createdAt: string
}

interface TicketDetail extends Ticket {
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
  Open:       { label: 'Đang mở',      color: 'blue',    icon: <ClockCircleOutlined /> },
  InProgress: { label: 'Đang xử lý',    color: 'processing', icon: <SyncOutlined spin /> },
  Resolved:   { label: 'Đã giải quyết', color: 'success', icon: <CheckCircleOutlined /> },
  Closed:     { label: 'Đã đóng',      color: 'default',  icon: <ExclamationCircleOutlined /> },
}

export default function TicketListPage() {
  const queryClient = useQueryClient()
  const [commentForm] = Form.useForm()
  const screens = useBreakpoint()
  const isMobile = !screens.md

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  
  // Drawer chi tiết ticket
  const [detailTicketId, setDetailTicketId] = useState<number | null>(null)

  // Tải danh sách ticket
  const { data: ticketData, isLoading } = useQuery({
    queryKey: ['tickets', search, statusFilter, page, pageSize],
    queryFn: () => api.get('/tickets', {
      params: {
        search: search || undefined,
        status: statusFilter || undefined,
        page,
        pageSize,
      }
    }).then(r => r.data as { total: number; items: Ticket[] }),
  })

  // Tải chi tiết ticket & bình luận
  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['ticket-detail', detailTicketId],
    queryFn: () => api.get(`/tickets/${detailTicketId}`).then(r => r.data as TicketDetail),
    enabled: !!detailTicketId,
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.patch(`/tickets/${id}/status`, { status }),
    onSuccess: () => {
      message.success('Đã cập nhật trạng thái yêu cầu!')
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
      if (detailTicketId) queryClient.invalidateQueries({ queryKey: ['ticket-detail', detailTicketId] })
    },
    onError: () => message.error('Cập nhật trạng thái thất bại!')
  })

  const addCommentMutation = useMutation({
    mutationFn: (content: string) =>
      api.post(`/tickets/${detailTicketId}/comments`, { content }),
    onSuccess: () => {
      commentForm.resetFields()
      queryClient.invalidateQueries({ queryKey: ['ticket-detail', detailTicketId] })
    },
    onError: () => message.error('Gửi bình luận thất bại!')
  })

  // ── Mobile card ─────────────────────────────────────────────────────────────

  function renderMobileCard(r: Ticket) {
    const prio = PRIORITY_DEFS[r.priority]
    const stat = STATUS_DEFS[r.status]
    return (
      <Card key={r.id} size="small" style={{ marginBottom: 10 }}
        styles={{ body: { padding: '12px 14px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <Button type="link" style={{ padding: 0, fontWeight: 700, fontSize: 14, height: 'auto', textAlign: 'left', flex: 1 }}
            onClick={() => setDetailTicketId(r.id)}>
            {r.subject}
          </Button>
          <Tag icon={stat?.icon} color={stat?.color} style={{ marginLeft: 8, flexShrink: 0 }}>
            {stat?.label ?? r.status}
          </Tag>
        </div>
        <div style={{ fontSize: 12, color: '#595959', marginBottom: 8 }}>
          <Text strong>{r.customerName}</Text>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Tag color={prio?.color}>{prio?.label ?? r.priority}</Tag>
            <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(r.createdAt).format('DD/MM/YYYY')}</Text>
          </div>
          <Button size="small" icon={<EyeOutlined />} onClick={() => setDetailTicketId(r.id)}>Xem</Button>
        </div>
      </Card>
    )
  }

  const columns = [
    {
      title: 'Chủ đề yêu cầu',
      dataIndex: 'subject',
      render: (v: string, record: Ticket) => (
        <Button type="link" size="small" style={{ padding: 0, fontWeight: 600, fontSize: 13.5 }}
          onClick={() => setDetailTicketId(record.id)}>
          {v}
        </Button>
      ),
    },
    {
      title: 'Khách hàng gửi',
      dataIndex: 'customerName',
      render: (v: string) => <Text strong>{v}</Text>,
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
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (v: string) => {
        const def = STATUS_DEFS[v]
        return <Tag icon={def?.icon} color={def?.color}>{def?.label ?? v}</Tag>
      },
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'createdAt',
      width: 150,
      render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm'),
    },
    {
      title: 'Hành động',
      key: 'action',
      width: 100,
      align: 'right' as const,
      render: (_: any, record: Ticket) => (
        <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => setDetailTicketId(record.id)} />
      ),
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Yêu cầu hỗ trợ (Support Tickets)"
        breadcrumbs={[{ title: 'Hỗ trợ khách hàng' }]}
      />

      {/* Filter Card */}
      <Card styles={{ body: { padding: '12px 16px' } }}>
        <Space wrap>
          <Input
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            placeholder="Tìm chủ đề, khách hàng..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            allowClear
            style={{ width: 260 }}
          />
          <Select
            placeholder="Trạng thái"
            value={statusFilter}
            onChange={v => { setStatusFilter(v); setPage(1) }}
            allowClear
            style={{ width: 180 }}
            options={Object.entries(STATUS_DEFS).map(([key, value]) => ({ value: key, label: value.label }))}
          />
        </Space>
      </Card>

      {/* Grid Table */}
      <Card styles={{ body: { padding: isMobile ? 12 : 0 } }}>
        {isLoading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
        ) : isMobile ? (
          <div>
            {(ticketData?.items ?? []).length === 0
              ? <Empty description="Không có yêu cầu nào." image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: 40 }} />
              : (ticketData?.items ?? []).map(renderMobileCard)
            }
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Trước</Button>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, ticketData?.total ?? 0)} / {ticketData?.total ?? 0}
              </Text>
              <Button size="small" disabled={page * pageSize >= (ticketData?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Sau →</Button>
            </div>
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={ticketData?.items ?? []}
            loading={false}
            rowKey="id"
            pagination={{
              current: page,
              pageSize,
              total: ticketData?.total ?? 0,
              showSizeChanger: true,
              onChange: (p, ps) => { setPage(p); setPageSize(ps) },
              showTotal: total => `Tổng số: ${total} yêu cầu`,
            }}
            scroll={{ x: 800 }}
          />
        )}
      </Card>

      {/* Ticket Details Drawer with Chat Timline */}
      <Drawer
        title={
          detailData && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CommentOutlined style={{ color: '#1677ff' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{detailData.subject}</div>
                <div style={{ fontSize: 11, fontWeight: 400, color: '#8c8c8c' }}>Khách hàng: {detailData.customerName}</div>
              </div>
            </div>
          )
        }
        open={!!detailTicketId}
        onClose={() => setDetailTicketId(null)}
        width={600}
        destroyOnHidden
        extra={
          detailData && (
            <Select
              value={detailData.status}
              size="small"
              style={{ width: 140 }}
              options={Object.entries(STATUS_DEFS).map(([key, value]) => ({ value: key, label: value.label }))}
              onChange={status => updateStatusMutation.mutate({ id: detailData.id, status })}
            />
          )
        }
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

            <Divider style={{ margin: '8px 0' }}><Text type="secondary" style={{ fontSize: 12 }}>Thảo luận hỗ trợ</Text></Divider>

            {/* Comments Area (Chat Timeline) */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: 8, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {detailData.comments.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bình luận nào. Hãy gửi phản hồi đầu tiên." />
              ) : (
                detailData.comments.map(c => {
                  const isCustomer = c.isCustomerReply
                  return (
                    <div key={c.id} style={{
                      display: 'flex',
                      justifyContent: isCustomer ? 'flex-start' : 'flex-end',
                      marginBottom: 8,
                    }}>
                      <div style={{
                        display: 'flex',
                        flexDirection: isCustomer ? 'row' : 'row-reverse',
                        gap: 8,
                        maxWidth: '85%',
                      }}>
                        <Avatar size={28} icon={<UserOutlined />} style={{ backgroundColor: isCustomer ? '#87d068' : '#1677ff', flexShrink: 0 }} />
                        <div>
                          {/* Author info */}
                          <div style={{
                            fontSize: 10.5,
                            color: '#8c8c8c',
                            textAlign: isCustomer ? 'left' as const : 'right' as const,
                            marginBottom: 2,
                          }}>
                            {c.authorName} · {dayjs(c.createdAt).format('HH:mm DD/MM')}
                          </div>
                          {/* Chat bubble */}
                          <div style={{
                            background: isCustomer ? '#f5f5f5' : '#1677ff',
                            color: isCustomer ? '#000' : '#fff',
                            padding: '8px 12px',
                            borderRadius: isCustomer ? '0 12px 12px 12px' : '12px 0 12px 12px',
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
            <Card size="small" styles={{ body: { padding: 8 } }}>
              <Form
                form={commentForm}
                onFinish={values => addCommentMutation.mutate(values.content)}
              >
                <Form.Item name="content" rules={[{ required: true, message: 'Nhập phản hồi' }]} style={{ marginBottom: 8 }}>
                  <TextArea rows={2} placeholder="Nhập câu trả lời cho khách hàng..." style={{ resize: 'none' }} />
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
