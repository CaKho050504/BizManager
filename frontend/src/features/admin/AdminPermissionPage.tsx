import { useMemo, useState } from 'react'
import {
  App, Avatar, Badge, Button, Card, Checkbox, Col, Divider, Form, Input,
  Modal, Popconfirm, Row, Select, Space, Table, Tabs, Tag, Tooltip, Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SafetyOutlined,
  SearchOutlined, TeamOutlined, UserOutlined, CustomerServiceOutlined,
  LinkOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { Text } = Typography

// ── Types ────────────────────────────────────────────────────────────────────

interface PermissionAction  { code: string; action: string; label: string }
interface PermissionModule  { code: string; name: string; actions: PermissionAction[] }
interface PermissionCatalogResponse {
  modules: PermissionModule[]
  actionLabels: Record<string, string>
}

interface RoleItem {
  id: string; name: string; description?: string
  userCount: number; permissions: string[]; createdAt: string
}

interface CustomerOption { id: number; name: string; code: string }

interface UserItem {
  id: string; username: string; email: string; fullName: string
  phone?: string; department?: string; position?: string
  lastLoginAt?: string; status: string; roleId: string; roleName: string
  customerId?: number; customerName?: string; createdAt: string
}

interface UserResponse { total: number; page: number; pageSize: number; items: UserItem[] }

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_OPTIONS = [
  { value: 'Active',   label: 'Đang hoạt động' },
  { value: 'Inactive', label: 'Tạm khóa' },
]

function fmtDate(value?: string) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

function avatarColor(name: string) {
  const hue = name.charCodeAt(0) * 37 % 360
  return `hsl(${hue},60%,48%)`
}

function fixVietnamese(str?: string | null): string {
  if (!str) return ''
  try {
    const bytes = Uint8Array.from(str.split('').map(c => c.charCodeAt(0)))
    const decoded = new TextDecoder('utf-8').decode(bytes)
    return decoded.includes('�') ? str : decoded
  } catch {
    return str
  }
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function AdminPermissionPage() {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [activeTab, setActiveTab] = useState('staff')

  // Role modal
  const [roleModalOpen, setRoleModalOpen]     = useState(false)
  const [editingRole, setEditingRole]         = useState<RoleItem | null>(null)
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([])
  const [roleForm] = Form.useForm()

  // User modal
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [editingUser, setEditingUser]     = useState<UserItem | null>(null)
  const [userForm] = Form.useForm()
  const [userIsPortal, setUserIsPortal]   = useState(false)

  // Filters — staff
  const [staffSearch,  setStaffSearch]   = useState('')
  const [staffRole,    setStaffRole]     = useState<string | undefined>()
  const [staffStatus,  setStaffStatus]   = useState<string | undefined>()
  const [staffPage,    setStaffPage]     = useState(1)
  const [staffPageSize,setStaffPageSize] = useState(20)

  // Filters — portal
  const [portalSearch, setPortalSearch]  = useState('')
  const [portalStatus, setPortalStatus]  = useState<string | undefined>()
  const [portalPage,   setPortalPage]    = useState(1)
  const [portalPageSize, setPortalPageSize] = useState(20)

  // ── Queries ───────────────────────────────────────────────────────────────

  const { data: catalog } = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: () => api.get('/admin/permissions/catalog').then(r => r.data as PermissionCatalogResponse),
  })

  const { data: roles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => api.get('/admin/roles').then(r => r.data as RoleItem[]),
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => api.get('/customers', { params: { pageSize: 300 } })
      .then(r => (r.data.items ?? []) as CustomerOption[]),
  })

  const { data: staffData, isLoading: staffLoading, refetch: refetchStaff } = useQuery({
    queryKey: ['admin-users-staff', staffSearch, staffRole, staffStatus, staffPage, staffPageSize],
    queryFn: () => api.get('/admin/users', {
      params: {
        search:     staffSearch || undefined,
        roleId:     staffRole,
        status:     staffStatus,
        portalOnly: false,
        page:       staffPage,
        pageSize:   staffPageSize,
      },
    }).then(r => r.data as UserResponse),
  })

  const { data: portalData, isLoading: portalLoading, refetch: refetchPortal } = useQuery({
    queryKey: ['admin-users-portal', portalSearch, portalStatus, portalPage, portalPageSize],
    queryFn: () => api.get('/admin/users', {
      params: {
        search:     portalSearch || undefined,
        status:     portalStatus,
        portalOnly: true,
        page:       portalPage,
        pageSize:   portalPageSize,
      },
    }).then(r => r.data as UserResponse),
  })

  const allPermissionCodes = useMemo(
    () => catalog?.modules.flatMap(m => m.actions.map(a => a.code)) ?? [],
    [catalog],
  )

  // ── Mutations ─────────────────────────────────────────────────────────────

  const roleMutation = useMutation({
    mutationFn: (values: { name: string; description?: string }) => {
      const payload = { name: values.name, description: values.description, permissions: selectedPermissions }
      return editingRole
        ? api.put(`/admin/roles/${editingRole.id}`, payload)
        : api.post('/admin/roles', payload)
    },
    onSuccess: async () => {
      message.success(editingRole ? 'Đã cập nhật role' : 'Đã tạo role mới')
      setRoleModalOpen(false); setEditingRole(null); setSelectedPermissions([]); roleForm.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['admin-roles'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Lưu role thất bại'),
  })

  const deleteRoleMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/roles/${id}`),
    onSuccess: async () => {
      message.success('Đã xóa role')
      await queryClient.invalidateQueries({ queryKey: ['admin-roles'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Không thể xóa role'),
  })

  const userMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => editingUser
      ? api.put(`/admin/users/${editingUser.id}`, values)
      : api.post('/admin/users', values),
    onSuccess: async () => {
      message.success(editingUser ? 'Đã cập nhật tài khoản' : 'Đã tạo tài khoản mới')
      setUserModalOpen(false); setEditingUser(null); userForm.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['admin-users-staff'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-users-portal'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Lưu tài khoản thất bại'),
  })

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/users/${id}`),
    onSuccess: async () => {
      message.success('Đã xóa tài khoản')
      await queryClient.invalidateQueries({ queryKey: ['admin-users-staff'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-users-portal'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Không thể xóa tài khoản'),
  })

  // ── Handlers ──────────────────────────────────────────────────────────────

  function openCreateUser(isPortal = false) {
    setEditingUser(null); setUserIsPortal(isPortal)
    userForm.resetFields()
    const defaultRole = roles.find(r => r.name === (isPortal ? 'Portal' : 'Staff'))?.id
    userForm.setFieldsValue({ status: 'Active', roleId: defaultRole })
    setUserModalOpen(true)
  }

  function openEditUser(user: UserItem) {
    setEditingUser(user); setUserIsPortal(!!user.customerId)
    userForm.setFieldsValue({
      email: user.email, fullName: fixVietnamese(user.fullName), phone: user.phone,
      department: user.department, position: user.position,
      roleId: user.roleId, status: user.status,
      customerId: user.customerId ?? undefined,
    })
    setUserModalOpen(true)
  }

  const toggleModule = (mod: PermissionModule, checked: boolean) => {
    const codes = mod.actions.map(a => a.code)
    setSelectedPermissions(cur => {
      const s = new Set(cur)
      codes.forEach(c => checked ? s.add(c) : s.delete(c))
      return Array.from(s)
    })
  }

  // ── Column definitions ────────────────────────────────────────────────────

  const userActionCol = (cols: ColumnsType<UserItem>): ColumnsType<UserItem> => [
    ...cols,
    {
      title: 'Thao tác',
      width: 100,
      align: 'right',
      render: (_, user) => (
        <Space size={4}>
          <Tooltip title="Chỉnh sửa">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditUser(user)} />
          </Tooltip>
          <Popconfirm title="Xóa tài khoản này?" okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteUserMutation.mutate(user.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const staffColumns = userActionCol([
    {
      title: 'Tài khoản',
      render: (_, u) => (
        <Space>
          <Avatar size={32} style={{ background: avatarColor(u.fullName), flexShrink: 0 }}>
            {fixVietnamese(u.fullName).charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <Text strong style={{ display: 'block' }}>{fixVietnamese(u.fullName)}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>{u.username} · {u.email}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Role',
      dataIndex: 'roleName',
      width: 150,
      render: (v: string) => <Tag color="purple">{v}</Tag>,
    },
    {
      title: 'Phòng ban / Chức vụ',
      width: 200,
      render: (_, u) => (
        <div>
          <Text>{u.department || '—'}</Text>
          {u.position && <div style={{ fontSize: 11, color: '#8c8c8c' }}>{u.position}</div>}
        </div>
      ),
    },
    {
      title: 'Điện thoại',
      dataIndex: 'phone',
      width: 130,
      render: (v?: string) => v ?? <Text type="secondary">—</Text>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (v: string) => v === 'Active'
        ? <Badge status="success" text="Hoạt động" />
        : <Badge status="error" text="Tạm khóa" />,
    },
    {
      title: 'Đăng nhập cuối',
      dataIndex: 'lastLoginAt',
      width: 160,
      render: fmtDate,
    },
  ])

  const portalColumns = userActionCol([
    {
      title: 'Tài khoản Portal',
      render: (_, u) => (
        <Space>
          <Avatar size={32} style={{ background: avatarColor(u.fullName), flexShrink: 0 }}>
            {fixVietnamese(u.fullName).charAt(0).toUpperCase()}
          </Avatar>
          <div>
            <Text strong style={{ display: 'block' }}>{fixVietnamese(u.fullName)}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>{u.username} · {u.email}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Khách hàng liên kết',
      width: 220,
      render: (_, u) => u.customerName
        ? (
          <Space size={4}>
            <LinkOutlined style={{ color: '#1677ff' }} />
            <div>
              <Text strong style={{ fontSize: 13 }}>{u.customerName}</Text>
            </div>
          </Space>
        )
        : <Tag color="warning">Chưa liên kết</Tag>,
    },
    {
      title: 'Điện thoại',
      dataIndex: 'phone',
      width: 130,
      render: (v?: string) => v ?? <Text type="secondary">—</Text>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (v: string) => v === 'Active'
        ? <Badge status="success" text="Hoạt động" />
        : <Badge status="error" text="Tạm khóa" />,
    },
    {
      title: 'Đăng nhập cuối',
      dataIndex: 'lastLoginAt',
      width: 160,
      render: fmtDate,
    },
  ])

  const roleColumns: ColumnsType<RoleItem> = [
    {
      title: 'Tên Role',
      render: (_, role) => (
        <div>
          <Text strong>{role.name}</Text>
          {role.description && <div style={{ fontSize: 12, color: '#8c8c8c' }}>{role.description}</div>}
        </div>
      ),
    },
    {
      title: 'Số tài khoản',
      dataIndex: 'userCount',
      width: 120,
      render: (v: number) => <Tag color="blue" icon={<UserOutlined />}>{v} user</Tag>,
    },
    {
      title: 'Quyền được cấp',
      dataIndex: 'permissions',
      render: (permissions: string[]) => (
        <Space wrap size={[4, 4]}>
          {permissions.slice(0, 6).map(code => <Tag key={code} style={{ fontSize: 11 }}>{code}</Tag>)}
          {permissions.length > 6 && <Tag color="default">+{permissions.length - 6} quyền</Tag>}
          {permissions.length === 0 && <Text type="secondary">Chưa có quyền</Text>}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      width: 120,
      align: 'right',
      render: (_, role) => (
        <Space size={4}>
          <Tooltip title="Chỉnh sửa role và quyền">
            <Button size="small" type="text" icon={<EditOutlined />} disabled />
          </Tooltip>
          <Popconfirm title="Xóa role này?" description="Role không thể xóa nếu đang có user sử dụng."
            okText="Xóa" okType="danger" cancelText="Hủy"
            onConfirm={() => deleteRoleMutation.mutate(role.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} disabled />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quản lý tài khoản & phân quyền"
        breadcrumbs={[{ title: 'Quản trị' }, { title: 'Tài khoản & Phân quyền' }]}
        actions={
          <Space>
            <Button icon={<ReloadOutlined />}
              onClick={() => { refetchStaff(); refetchPortal(); queryClient.invalidateQueries({ queryKey: ['admin-roles'] }) }}>
              Làm mới
            </Button>
            <Tooltip title="Fix lỗi font tiếng Việt trong dữ liệu khách hàng (chạy 1 lần)">
              <Button icon={<SafetyOutlined />}
                onClick={() => Modal.confirm({
                  title: 'Fix encoding dữ liệu khách hàng?',
                  content: 'Thao tác này sẽ sửa lỗi font tiếng Việt trong database. Không thể hoàn tác. Tiếp tục?',
                  okText: 'Fix ngay', cancelText: 'Hủy',
                  onOk: () => api.post('/admin/fix-customer-encoding')
                    .then((r: any) => message.success(r.data.message))
                    .catch(() => message.error('Lỗi khi fix encoding')),
                })}>
                Fix Font DB
              </Button>
            </Tooltip>
            {activeTab === 'staff' && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreateUser(false)}>Thêm nhân viên</Button>
            )}
            {activeTab === 'portal' && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreateUser(true)}>Thêm tài khoản KH</Button>
            )}
            {activeTab === 'roles' && (
              <Tooltip title="AppClean phân quyền bằng USERS.IS_ADMIN và tài khoản portal trong TCustomer">
                <Button type="primary" icon={<PlusOutlined />} disabled>Thêm role</Button>
              </Tooltip>
            )}
          </Space>
        }
      />

      {/* Stats Row */}
      <Row gutter={12}>
        {[
          { label: 'Nhân viên nội bộ', value: staffData?.total ?? 0,  color: '#1677ff', icon: <UserOutlined /> },
          { label: 'Tài khoản khách hàng', value: portalData?.total ?? 0, color: '#52c41a', icon: <CustomerServiceOutlined /> },
          { label: 'Roles hệ thống',    value: roles.length,           color: '#722ed1', icon: <SafetyOutlined /> },
        ].map((s, i) => (
          <Col xs={8} key={i}>
            <Card size="small">
              <Space>
                <Avatar style={{ background: s.color }} icon={s.icon} size={36} />
                <div>
                  <div style={{ fontSize: 11, color: '#8c8c8c' }}>{s.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{s.value}</div>
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          // ── Tab 1: Nhân viên nội bộ ───────────────────────────────────────
          {
            key: 'staff',
            label: <span><UserOutlined />Nhân viên nội bộ</span>,
            children: (
              <Card>
                <Space wrap style={{ marginBottom: 12 }}>
                  <Input
                    prefix={<SearchOutlined />}
                    placeholder="Tìm tên, username, email, SĐT..."
                    allowClear
                    value={staffSearch}
                    onChange={e => { setStaffSearch(e.target.value); setStaffPage(1) }}
                    style={{ width: 280 }}
                  />
                  <Select
                    placeholder="Lọc theo role"
                    allowClear value={staffRole}
                    onChange={v => { setStaffRole(v); setStaffPage(1) }}
                    options={roles.map(r => ({ value: r.id, label: r.name }))}
                    style={{ width: 180 }}
                  />
                  <Select
                    placeholder="Trạng thái"
                    allowClear value={staffStatus}
                    onChange={v => { setStaffStatus(v); setStaffPage(1) }}
                    options={STATUS_OPTIONS}
                    style={{ width: 160 }}
                  />
                </Space>
                <Table
                  rowKey="id"
                  columns={staffColumns}
                  dataSource={staffData?.items ?? []}
                  loading={staffLoading || deleteUserMutation.isPending}
                  pagination={{
                    current: staffPage, pageSize: staffPageSize,
                    total: staffData?.total ?? 0, showSizeChanger: true,
                    showTotal: t => `${t} nhân viên`,
                    onChange: (p, ps) => { setStaffPage(p); setStaffPageSize(ps) },
                  }}
                  scroll={{ x: 900 }}
                />
              </Card>
            ),
          },

          // ── Tab 2: Khách hàng Portal ──────────────────────────────────────
          {
            key: 'portal',
            label: <span><CustomerServiceOutlined />Khách hàng Portal</span>,
            children: (
              <Card>
                <div style={{ background: '#e6f4ff', border: '1px solid #91caff', borderRadius: 8, padding: '10px 14px', marginBottom: 14 }}>
                  <Text style={{ fontSize: 13 }}>
                    <CustomerServiceOutlined style={{ marginRight: 6, color: '#1677ff' }} />
                    Tài khoản <strong>Khách hàng Portal</strong> được liên kết với một khách hàng trong hệ thống.
                    Khi đăng nhập, họ chỉ thấy hợp đồng, dự án và yêu cầu hỗ trợ của riêng họ.
                  </Text>
                </div>
                <Space wrap style={{ marginBottom: 12 }}>
                  <Input
                    prefix={<SearchOutlined />}
                    placeholder="Tìm tên, email, khách hàng..."
                    allowClear value={portalSearch}
                    onChange={e => { setPortalSearch(e.target.value); setPortalPage(1) }}
                    style={{ width: 280 }}
                  />
                  <Select
                    placeholder="Trạng thái"
                    allowClear value={portalStatus}
                    onChange={v => { setPortalStatus(v); setPortalPage(1) }}
                    options={STATUS_OPTIONS}
                    style={{ width: 160 }}
                  />
                </Space>
                <Table
                  rowKey="id"
                  columns={portalColumns}
                  dataSource={portalData?.items ?? []}
                  loading={portalLoading || deleteUserMutation.isPending}
                  pagination={{
                    current: portalPage, pageSize: portalPageSize,
                    total: portalData?.total ?? 0, showSizeChanger: true,
                    showTotal: t => `${t} tài khoản khách hàng`,
                    onChange: (p, ps) => { setPortalPage(p); setPortalPageSize(ps) },
                  }}
                  scroll={{ x: 860 }}
                />
              </Card>
            ),
          },

          // ── Tab 3: Role & Phân quyền ──────────────────────────────────────
          {
            key: 'roles',
            label: <span><SafetyOutlined />Role & Phân quyền</span>,
            children: (
              <Card>
                <Table
                  rowKey="id"
                  columns={roleColumns}
                  dataSource={roles}
                  loading={rolesLoading || deleteRoleMutation.isPending}
                  pagination={false}
                />
              </Card>
            ),
          },
        ]}
      />

      {/* ── User Create/Edit Modal ──────────────────────────────────────────── */}
      <Modal
        open={userModalOpen}
        title={
          <Space>
            <Avatar style={{ background: userIsPortal ? '#52c41a' : '#1677ff' }}
              icon={userIsPortal ? <CustomerServiceOutlined /> : <UserOutlined />} size={28} />
            {editingUser
              ? `Sửa tài khoản — ${fixVietnamese(editingUser.fullName)}`
              : userIsPortal ? 'Thêm tài khoản Khách hàng Portal' : 'Thêm nhân viên nội bộ'}
          </Space>
        }
        onCancel={() => { setUserModalOpen(false); setEditingUser(null) }}
        onOk={() => userForm.submit()}
        okText={editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}
        cancelText="Hủy"
        confirmLoading={userMutation.isPending}
        width={740}
        destroyOnHidden
      >
        <Form
          form={userForm}
          layout="vertical"
          onFinish={values => userMutation.mutate(values)}
          style={{ marginTop: 8 }}
        >
          {/* Thông tin đăng nhập */}
          {!editingUser && (
            <>
              <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
                Thông tin đăng nhập
              </Divider>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item label="Tên đăng nhập (Username)" name="username"
                    rules={[{ required: true, message: 'Nhập username' }, { min: 3, message: 'Tối thiểu 3 ký tự' }]}>
                    <Input prefix={<UserOutlined />} placeholder="VD: nguyenvana" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item label="Mật khẩu" name="password"
                    rules={[{ required: true, message: 'Nhập mật khẩu' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}>
                    <Input.Password placeholder="Mật khẩu đăng nhập" />
                  </Form.Item>
                </Col>
              </Row>
            </>
          )}
          {editingUser && (
            <Row gutter={16}>
              {editingUser.customerId && (
                <Col span={12}>
                  <Form.Item
                    label="Mật khẩu cũ"
                    name="oldPassword"
                    tooltip="Bắt buộc nhập khi muốn đổi mật khẩu"
                    dependencies={['password']}
                    rules={[
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          if (!getFieldValue('password') || value) return Promise.resolve()
                          return Promise.reject(new Error('Vui lòng nhập mật khẩu cũ để xác nhận'))
                        },
                      }),
                    ]}
                  >
                    <Input.Password placeholder="Nhập mật khẩu hiện tại" />
                  </Form.Item>
                </Col>
              )}
              <Col span={editingUser.customerId ? 12 : 24}>
                <Form.Item
                  label="Mật khẩu mới"
                  name="password"
                  tooltip="Bỏ trống nếu không muốn thay đổi mật khẩu"
                  rules={[{
                    validator(_, value) {
                      if (!value || value.length >= 6) return Promise.resolve()
                      return Promise.reject(new Error('Mật khẩu tối thiểu 6 ký tự'))
                    },
                  }]}
                >
                  <Input.Password placeholder="Nhập mật khẩu mới (bỏ trống = giữ nguyên)" />
                </Form.Item>
              </Col>
            </Row>
          )}

          {/* Thông tin cá nhân */}
          <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
            Thông tin cá nhân
          </Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Họ và tên" name="fullName"
                rules={[{ required: true, message: 'Nhập họ tên' }]}>
                <Input placeholder="Họ tên đầy đủ" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Email" name="email"
                rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
                <Input placeholder="email@company.com" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Số điện thoại" name="phone">
                <Input placeholder="090..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Trạng thái tài khoản" name="status" rules={[{ required: true }]}>
                <Select options={STATUS_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>

          {/* Phân quyền */}
          <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
            Phân quyền & Chức năng
          </Divider>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Role (nhóm quyền)" name="roleId"
                rules={[{ required: true, message: 'Chọn role cho tài khoản' }]}>
                <Select placeholder="Chọn role"
                  options={roles.map(r => ({ value: r.id, label: r.name }))} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="Liên kết Khách hàng Portal"
                name="customerId"
                tooltip="Liên kết tài khoản với một khách hàng để họ truy cập Customer Portal. Bỏ trống cho nhân viên nội bộ."
              >
                <Select
                  allowClear showSearch optionFilterProp="label"
                  placeholder="Chọn khách hàng (nếu là tài khoản portal)..."
                  options={customers.map(c => ({ value: c.id, label: `${fixVietnamese(c.name)} (${c.code})` }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Thông tin công việc (chỉ hiển thị cho nhân viên) */}
          {!userIsPortal && (
            <>
              <Divider style={{ fontSize: 13, color: '#595959', margin: '12px 0 8px' }}>
                Thông tin công việc <Text type="secondary" style={{ fontSize: 11 }}>(tùy chọn)</Text>
              </Divider>
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item label="Phòng ban" name="department">
                    <Input placeholder="VD: Kinh doanh, IT, Marketing..." />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item label="Chức vụ" name="position">
                    <Input placeholder="VD: Nhân viên, Trưởng phòng..." />
                  </Form.Item>
                </Col>
              </Row>
            </>
          )}
        </Form>
      </Modal>

      {/* ── Role Modal ─────────────────────────────────────────────────────── */}
      <Modal
        open={roleModalOpen}
        title={
          <Space>
            <SafetyOutlined style={{ color: '#722ed1' }} />
            {editingRole ? `Chỉnh sửa role — ${editingRole.name}` : 'Tạo role mới'}
          </Space>
        }
        onCancel={() => { setRoleModalOpen(false); setEditingRole(null); setSelectedPermissions([]) }}
        onOk={() => roleForm.submit()}
        okText="Lưu role"
        cancelText="Hủy"
        confirmLoading={roleMutation.isPending}
        width={1000}
        destroyOnHidden
      >
        <Form
          form={roleForm}
          layout="vertical"
          onFinish={values => roleMutation.mutate(values)}
          style={{ marginTop: 8 }}
        >
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Tên role" name="name"
                rules={[{ required: true, message: 'Nhập tên role' }]}>
                <Input placeholder="VD: Sales Manager" />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item label="Mô tả" name="description">
                <Input placeholder="Mô tả phạm vi quyền của role này" />
              </Form.Item>
            </Col>
          </Row>
        </Form>

        <Card
          size="small"
          title={
            <Space>
              <TeamOutlined />
              <span>Ma trận phân quyền</span>
              <Tag color="blue">{selectedPermissions.length} / {allPermissionCodes.length} quyền</Tag>
            </Space>
          }
          extra={
            <Checkbox
              checked={allPermissionCodes.length > 0 && selectedPermissions.length === allPermissionCodes.length}
              indeterminate={selectedPermissions.length > 0 && selectedPermissions.length < allPermissionCodes.length}
              onChange={e => setSelectedPermissions(e.target.checked ? allPermissionCodes : [])}
            >
              Chọn tất cả
            </Checkbox>
          }
          style={{ marginTop: 4 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {catalog?.modules.map(mod => {
              const codes = mod.actions.map(a => a.code)
              const checked = codes.filter(c => selectedPermissions.includes(c)).length
              return (
                <div key={mod.code} style={{
                  display: 'grid',
                  gridTemplateColumns: '220px 1fr',
                  gap: 12,
                  alignItems: 'center',
                  padding: '10px 12px',
                  border: '1px solid #f0f0f0',
                  borderRadius: 8,
                  background: checked > 0 ? '#f6ffed' : '#fafafa',
                  transition: 'background 0.2s',
                }}>
                  <Checkbox
                    checked={checked === codes.length}
                    indeterminate={checked > 0 && checked < codes.length}
                    onChange={e => toggleModule(mod, e.target.checked)}
                  >
                    <Text strong>{mod.name}</Text>
                    {checked > 0 && (
                      <Tag style={{ marginLeft: 6, fontSize: 10 }} color="green">{checked}/{codes.length}</Tag>
                    )}
                  </Checkbox>
                  <Space wrap size={[8, 4]}>
                    {mod.actions.map(a => (
                      <Checkbox
                        key={a.code}
                        checked={selectedPermissions.includes(a.code)}
                        onChange={e => {
                          const s = new Set(selectedPermissions)
                          e.target.checked ? s.add(a.code) : s.delete(a.code)
                          setSelectedPermissions(Array.from(s))
                        }}
                      >
                        <Text style={{ fontSize: 12 }}>{a.label}</Text>
                      </Checkbox>
                    ))}
                  </Space>
                </div>
              )
            })}
          </div>
        </Card>
      </Modal>
    </div>
  )
}
