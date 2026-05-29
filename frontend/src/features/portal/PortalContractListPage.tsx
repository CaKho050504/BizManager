import { useState } from 'react'
import {
  Table, Button, Tag, Card, Drawer, Typography, Space,
  Spin, Empty, Descriptions, Image, Divider, Badge, Grid,
  Row, Col, Statistic,
} from 'antd'
import {
  FileTextOutlined, SafetyCertificateOutlined, EyeOutlined,
  EditOutlined, CheckCircleOutlined, ClockCircleOutlined,
  DollarOutlined, CalendarOutlined,
} from '@ant-design/icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'
import SignatureModal from '../contract/SignatureModal'
import { fmtVnd } from '../../lib/format'
import { useAuthStore } from '../../store/authStore'
import dayjs from 'dayjs'

const { Text } = Typography
const { useBreakpoint } = Grid

interface PortalContract {
  id: number
  code: string
  name?: string
  startDate: string
  endDate: string
  value?: number
  totalValue: number
  currency?: string
  status: string
  contractTypeName?: string
  signedBy?: string
  signedDate?: string
  signatureUrl?: string
  note?: string
  createdAt?: string
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  Draft:     { label: 'Chờ ký',          color: 'orange'  },
  Active:    { label: 'Đang hiệu lực',   color: 'green'   },
  Expired:   { label: 'Hết hạn',         color: 'default' },
  Cancelled: { label: 'Đã hủy',          color: 'red'     },
}

function resolveUrl(url?: string | null) {
  if (!url) return undefined
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  const base = import.meta.env.VITE_API_BASE_URL as string | undefined
  if (!base || base.startsWith('/')) return url
  return `${new URL(base).origin}${url.startsWith('/') ? '' : '/'}${url}`
}

export default function PortalContractListPage() {
  const { user } = useAuthStore()
  const screens = useBreakpoint()
  const isMobile = !screens.md
  const queryClient = useQueryClient()

  const [detailId, setDetailId]       = useState<number | null>(null)
  const [signContractId, setSignId]   = useState<number | null>(null)
  const [signCode, setSignCode]       = useState('')

  const { data: contracts = [], isLoading } = useQuery({
    queryKey: ['portal-contracts'],
    queryFn: () => api.get('/portal/contracts').then(r => r.data as PortalContract[]),
  })

  const detailContract = contracts.find(c => c.id === detailId)

  const signMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { base64Image: string; signedBy: string; signedDate: string } }) =>
      api.post(`/portal/contracts/${id}/signature`, {
        Base64Image: data.base64Image,
        SignedBy: data.signedBy,
        SignedDate: data.signedDate,
      }).then(r => r.data),
    onSuccess: () => {
      setSignId(null)
      queryClient.invalidateQueries({ queryKey: ['portal-contracts'] })
    },
  })

  // ── Summary stats ─────────────────────────────────────────────────────────

  const stats = {
    total:   contracts.length,
    active:  contracts.filter(c => c.status === 'Active').length,
    pending: contracts.filter(c => c.status === 'Draft').length,
    totalValue: contracts
      .filter(c => c.status === 'Active')
      .reduce((sum, c) => sum + (c.totalValue ?? c.value ?? 0), 0),
  }

  // ── Table columns ─────────────────────────────────────────────────────────

  const columns = [
    {
      title: 'Hợp đồng',
      dataIndex: 'code',
      render: (v: string, r: PortalContract) => (
        <div>
          <Button type="link" style={{ padding: 0, fontWeight: 700, fontSize: 13.5 }}
            onClick={() => setDetailId(r.id)}>
            {v}
          </Button>
          {r.name && <div style={{ fontSize: 11.5, color: '#595959' }}>{r.name}</div>}
        </div>
      ),
    },
    {
      title: 'Loại HĐ',
      dataIndex: 'contractTypeName',
      width: 140,
      render: (v?: string) => v ? <Tag>{v}</Tag> : <Text type="secondary">—</Text>,
    },
    {
      title: 'Giá trị',
      dataIndex: 'totalValue',
      width: 160,
      render: (v: number, r: PortalContract) => (
        <Text strong style={{ color: '#52c41a' }}>{fmtVnd(v ?? r.value ?? 0)}</Text>
      ),
    },
    {
      title: 'Thời hạn',
      width: 200,
      render: (_: unknown, r: PortalContract) => (
        <span style={{ fontSize: 12 }}>
          {dayjs(r.startDate).format('DD/MM/YYYY')} – {dayjs(r.endDate).format('DD/MM/YYYY')}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (v: string) => {
        const cfg = STATUS_CONFIG[v] ?? { label: v, color: 'default' }
        return <Tag color={cfg.color}>{cfg.label}</Tag>
      },
    },
    {
      title: 'Thao tác',
      width: 130,
      align: 'right' as const,
      render: (_: unknown, r: PortalContract) => (
        <Space size={4}>
          <Button size="small" type="text" icon={<EyeOutlined />}
            onClick={() => setDetailId(r.id)} title="Xem chi tiết" />
          {r.status === 'Draft' && (
            <Button size="small" type="primary" icon={<EditOutlined />}
              onClick={() => { setSignId(r.id); setSignCode(r.code) }}>
              Ký ngay
            </Button>
          )}
        </Space>
      ),
    },
  ]

  // ── Mobile card render ─────────────────────────────────────────────────────

  const renderMobileCard = (r: PortalContract) => {
    const cfg = STATUS_CONFIG[r.status] ?? { label: r.status, color: 'default' }
    return (
      <Card key={r.id} size="small" style={{ marginBottom: 10 }}
        styles={{ body: { padding: '12px 14px' } }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
          <div style={{ flex: 1 }}>
            <Button type="link" style={{ padding: 0, fontWeight: 700, fontSize: 14, height: 'auto' }}
              onClick={() => setDetailId(r.id)}>
              {r.code}
            </Button>
            {r.name && <div style={{ fontSize: 12, color: '#595959', marginTop: 2 }}>{r.name}</div>}
          </div>
          <Tag color={cfg.color}>{cfg.label}</Tag>
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#595959', marginBottom: 10 }}>
          <span><DollarOutlined style={{ marginRight: 4 }} />
            <Text strong style={{ color: '#52c41a' }}>{fmtVnd(r.totalValue ?? r.value ?? 0)}</Text>
          </span>
          <span><CalendarOutlined style={{ marginRight: 4 }} />
            {dayjs(r.endDate).format('DD/MM/YYYY')}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button size="small" icon={<EyeOutlined />} onClick={() => setDetailId(r.id)}>Xem</Button>
          {r.status === 'Draft' && (
            <Button size="small" type="primary" icon={<EditOutlined />}
              onClick={() => { setSignId(r.id); setSignCode(r.code) }}>
              Ký hợp đồng
            </Button>
          )}
        </div>
      </Card>
    )
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Hợp đồng của tôi"
        breadcrumbs={[{ title: 'Portal Khách hàng' }, { title: 'Hợp đồng' }]}
      />

      {/* Stats */}
      <Row gutter={[12, 12]}>
        {[
          { title: 'Tổng hợp đồng',      value: stats.total,      color: '#1677ff', icon: <FileTextOutlined /> },
          { title: 'Đang hiệu lực',       value: stats.active,     color: '#52c41a', icon: <CheckCircleOutlined /> },
          { title: 'Chờ ký',             value: stats.pending,    color: '#fa8c16', icon: <ClockCircleOutlined /> },
          { title: 'Tổng giá trị HĐ HLực', value: fmtVnd(stats.totalValue), color: '#722ed1', icon: <DollarOutlined />, isString: true },
        ].map((s, i) => (
          <Col xs={12} sm={6} key={i}>
            <Card size="small">
              <Statistic
                title={s.title}
                value={s.isString ? (s.value as string) : (s.value as number)}
                prefix={<span style={{ color: s.color, marginRight: 4 }}>{s.icon}</span>}
                valueStyle={{ color: s.color, fontSize: s.isString ? 15 : 24, fontWeight: 700 }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      {/* Pending sign notice */}
      {stats.pending > 0 && (
        <Card size="small" style={{ borderLeft: '4px solid #fa8c16', background: '#fffbe6' }}>
          <Space>
            <ClockCircleOutlined style={{ color: '#fa8c16' }} />
            <Text>Bạn có <Text strong style={{ color: '#fa8c16' }}>{stats.pending} hợp đồng</Text> chờ ký. Vui lòng ký để hợp đồng có hiệu lực.</Text>
          </Space>
        </Card>
      )}

      {/* List */}
      <Card styles={{ body: { padding: isMobile ? 12 : 0 } }}>
        {isLoading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>
        ) : contracts.length === 0 ? (
          <Empty description="Chưa có hợp đồng nào." image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: 40 }} />
        ) : isMobile ? (
          <div>{contracts.map(renderMobileCard)}</div>
        ) : (
          <Table
            rowKey="id"
            dataSource={contracts}
            columns={columns}
            pagination={{ showTotal: t => `${t} hợp đồng` }}
            scroll={{ x: 800 }}
          />
        )}
      </Card>

      {/* Detail Drawer */}
      <Drawer
        open={!!detailId}
        onClose={() => setDetailId(null)}
        width={isMobile ? '100%' : 520}
        title={
          detailContract && (
            <Space>
              <FileTextOutlined style={{ color: '#1677ff' }} />
              <div>
                <div style={{ fontWeight: 700 }}>{detailContract.code}</div>
                <div style={{ fontSize: 11, fontWeight: 400, color: '#8c8c8c' }}>{detailContract.contractTypeName}</div>
              </div>
            </Space>
          )
        }
        destroyOnHidden
        extra={
          detailContract?.status === 'Draft' && (
            <Button type="primary" size="small" icon={<EditOutlined />}
              onClick={() => { setSignId(detailContract.id); setSignCode(detailContract.code); setDetailId(null) }}>
              Ký hợp đồng
            </Button>
          )
        }
      >
        {detailContract && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ textAlign: 'center' }}>
              <Tag color={STATUS_CONFIG[detailContract.status]?.color ?? 'default'} style={{ fontSize: 13, padding: '4px 12px' }}>
                {STATUS_CONFIG[detailContract.status]?.label ?? detailContract.status}
              </Tag>
            </div>

            <Descriptions column={1} size="small" bordered labelStyle={{ width: 140 }}>
              <Descriptions.Item label="Mã hợp đồng">{detailContract.code}</Descriptions.Item>
              {detailContract.name && <Descriptions.Item label="Tên hợp đồng">{detailContract.name}</Descriptions.Item>}
              <Descriptions.Item label="Loại hợp đồng">{detailContract.contractTypeName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="Ngày bắt đầu">{dayjs(detailContract.startDate).format('DD/MM/YYYY')}</Descriptions.Item>
              <Descriptions.Item label="Ngày kết thúc">{dayjs(detailContract.endDate).format('DD/MM/YYYY')}</Descriptions.Item>
              <Descriptions.Item label="Giá trị">
                <Text strong style={{ color: '#52c41a' }}>{fmtVnd(detailContract.totalValue ?? detailContract.value)}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="Đơn vị tiền">{detailContract.currency}</Descriptions.Item>
              {detailContract.signedBy && <Descriptions.Item label="Người ký">{detailContract.signedBy}</Descriptions.Item>}
              {detailContract.signedDate && (
                <Descriptions.Item label="Ngày ký">{dayjs(detailContract.signedDate).format('DD/MM/YYYY')}</Descriptions.Item>
              )}
              {detailContract.note && <Descriptions.Item label="Ghi chú">{detailContract.note}</Descriptions.Item>}
            </Descriptions>

            {detailContract.signatureUrl && (
              <>
                <Divider style={{ margin: '8px 0' }}>
                  <Space size={4}>
                    <SafetyCertificateOutlined style={{ color: '#52c41a' }} />
                    <Text type="secondary" style={{ fontSize: 12 }}>Chữ ký số</Text>
                  </Space>
                </Divider>
                <div style={{ textAlign: 'center', background: '#fafafa', padding: 16, borderRadius: 8, border: '1px solid #f0f0f0' }}>
                  <Image
                    src={resolveUrl(detailContract.signatureUrl)}
                    alt="Chữ ký"
                    style={{ maxHeight: 120, objectFit: 'contain' }}
                    preview={{ mask: 'Xem chữ ký' }}
                  />
                  <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 6 }}>
                    Ký bởi: <strong>{detailContract.signedBy}</strong>
                    {detailContract.signedDate && ` · ${dayjs(detailContract.signedDate).format('DD/MM/YYYY HH:mm')}`}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <Badge status="success" text={<Text style={{ color: '#52c41a', fontSize: 13 }}>Hợp đồng đã được ký số hợp lệ</Text>} />
                </div>
              </>
            )}

            {detailContract.status === 'Draft' && (
              <Button type="primary" block icon={<EditOutlined />}
                onClick={() => { setSignId(detailContract.id); setSignCode(detailContract.code); setDetailId(null) }}>
                Ký hợp đồng ngay
              </Button>
            )}
          </div>
        )}
      </Drawer>

      {/* Signature Modal */}
      <SignatureModal
        open={!!signContractId}
        contractCode={signCode}
        defaultSignedBy={user?.fullName}
        onClose={() => setSignId(null)}
        loading={signMutation.isPending}
        onSave={data => signMutation.mutate({ id: signContractId!, data })}
      />
    </div>
  )
}
