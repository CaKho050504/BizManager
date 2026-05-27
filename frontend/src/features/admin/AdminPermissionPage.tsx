import { useMemo, useState } from 'react'
import {
  App, Button, Card, Checkbox, Col, Form, Input, Modal, Popconfirm, Row,
  Select, Space, Table, Tabs, Tag, Tooltip, Typography,
} from 'antd'
import type { ColumnsType, TablePaginationConfig } from 'antd/es/table'
import {
  DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SafetyOutlined,
  SearchOutlined, TeamOutlined, UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api from '../../lib/axios'
import PageHeader from '../../components/common/PageHeader'

const { Text } = Typography

interface PermissionAction {
  code: string
  action: string
  label: string
}

interface PermissionModule {
  code: string
  name: string
  actions: PermissionAction[]
}

interface PermissionCatalogResponse {
  modules: PermissionModule[]
  actionLabels: Record<string, string>
}

interface RoleItem {
  id: string
  name: string
  description?: string
  userCount: number
  permissions: string[]
  createdAt: string
}

interface UserItem {
  id: string
  username: string
  email: string
  fullName: string
  phone?: string
  department?: string
  position?: string
  lastLoginAt?: string
  status: string
  roleId: string
  roleName: string
  createdAt: string
}

interface UserResponse {
  total: number
  page: number
  pageSize: number
  items: UserItem[]
}

const STATUS_OPTIONS = [
  { value: 'Active',   label: 'Đang hoạt động' },
  { value: 'Inactive', label: 'Tạm khóa' },
]

function statusTag(status: string) {
  return status === 'Active'
    ? <Tag color="green">Đang hoạt động</Tag>
    : <Tag color="red">Tạm khóa</Tag>
}

function fmtDate(value?: string) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

export default function AdminPermissionPage() {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [activeTab, setActiveTab] = useState('users')

  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null)
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([])
  const [roleForm] = Form.useForm()

  const [userModalOpen, setUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<UserItem | null>(null)
  const [userForm] = Form.useForm()

  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState<string | undefined>()
  const [userStatusFilter, setUserStatusFilter] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const { data: catalog } = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: () => api.get('/admin/permissions/catalog').then(r => r.data as PermissionCatalogResponse),
  })

  const { data: roles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => api.get('/admin/roles').then(r => r.data as RoleItem[]),
  })

  const { data: users, isLoading: usersLoading, refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users', userSearch, userRoleFilter, userStatusFilter, page, pageSize],
    queryFn: () => api.get('/admin/users', {
      params: {
        search: userSearch || undefined,
        roleId: userRoleFilter,
        status: userStatusFilter,
        page,
        pageSize,
      },
    }).then(r => r.data as UserResponse),
  })

  const allPermissionCodes = useMemo(
    () => catalog?.modules.flatMap(module => module.actions.map(action => action.code)) ?? [],
    [catalog],
  )

  const roleMutation = useMutation({
    mutationFn: (values: { name: string; description?: string }) => {
      const payload = {
        name: values.name,
        description: values.description,
        permissions: selectedPermissions,
      }
      return editingRole
        ? api.put(`/admin/roles/${editingRole.id}`, payload)
        : api.post('/admin/roles', payload)
    },
    onSuccess: async () => {
      message.success(editingRole ? 'Da cap nhat role' : 'Da tao role moi')
      setRoleModalOpen(false)
      setEditingRole(null)
      setSelectedPermissions([])
      roleForm.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['admin-roles'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      message.error(err.response?.data?.message ?? 'Luu role that bai')
    },
  })

  const deleteRoleMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/roles/${id}`),
    onSuccess: async () => {
      message.success('Da xoa role')
      await queryClient.invalidateQueries({ queryKey: ['admin-roles'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      message.error(err.response?.data?.message ?? 'Khong the xoa role')
    },
  })

  const userMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => editingUser
      ? api.put(`/admin/users/${editingUser.id}`, values)
      : api.post('/admin/users', values),
    onSuccess: async () => {
      message.success(editingUser ? 'Da cap nhat user' : 'Da tao user moi')
      setUserModalOpen(false)
      setEditingUser(null)
      userForm.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      message.error(err.response?.data?.message ?? 'Luu user that bai')
    },
  })

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/users/${id}`),
    onSuccess: async () => {
      message.success('Da xoa user')
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] })
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      message.error(err.response?.data?.message ?? 'Khong the xoa user')
    },
  })

  const openCreateRole = () => {
    setEditingRole(null)
    setSelectedPermissions([])
    roleForm.resetFields()
    setRoleModalOpen(true)
  }

  const openEditRole = (role: RoleItem) => {
    setEditingRole(role)
    setSelectedPermissions(role.permissions)
    roleForm.setFieldsValue({ name: role.name, description: role.description })
    setRoleModalOpen(true)
  }

  const openCreateUser = () => {
    setEditingUser(null)
    userForm.resetFields()
    userForm.setFieldsValue({ status: 1 })
    setUserModalOpen(true)
  }

  const openEditUser = (user: UserItem) => {
    setEditingUser(user)
    userForm.setFieldsValue({
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      department: user.department,
      position: user.position,
      roleId: user.roleId,
      status: user.status === 'Active' ? 1 : 0,
    })
    setUserModalOpen(true)
  }

  const toggleModule = (module: PermissionModule, checked: boolean) => {
    const codes = module.actions.map(action => action.code)
    setSelectedPermissions(current => {
      const next = new Set(current)
      codes.forEach(code => checked ? next.add(code) : next.delete(code))
      return Array.from(next)
    })
  }

  const togglePermission = (code: string, checked: boolean) => {
    setSelectedPermissions(current => {
      const next = new Set(current)
      checked ? next.add(code) : next.delete(code)
      return Array.from(next)
    })
  }

  const setAllPermissions = (checked: boolean) => {
    setSelectedPermissions(checked ? allPermissionCodes : [])
  }

  const roleColumns: ColumnsType<RoleItem> = [
    {
      title: 'Role',
      dataIndex: 'name',
      render: (name: string, role) => (
        <Space direction="vertical" size={0}>
          <Text strong>{name}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{role.description || '-'}</Text>
        </Space>
      ),
    },
    {
      title: 'So user',
      dataIndex: 'userCount',
      width: 100,
      render: (value: number) => <Tag color="blue">{value}</Tag>,
    },
    {
      title: 'Quyen',
      dataIndex: 'permissions',
      render: (permissions: string[]) => (
        <Space wrap size={[4, 4]}>
          {permissions.slice(0, 8).map(code => <Tag key={code}>{code}</Tag>)}
          {permissions.length > 8 && <Tag>+{permissions.length - 8}</Tag>}
        </Space>
      ),
    },
    {
      title: 'Thao tac',
      width: 120,
      align: 'right',
      render: (_, role) => (
        <Space size={4}>
          <Tooltip title="Sua role va quyen">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditRole(role)} />
          </Tooltip>
          <Popconfirm
            title="Xoa role nay?"
            okText="Xoa"
            okType="danger"
            cancelText="Huy"
            onConfirm={() => deleteRoleMutation.mutate(role.id)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} disabled={role.userCount > 0} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const userColumns: ColumnsType<UserItem> = [
    {
      title: 'Tai khoan',
      render: (_, user) => (
        <Space direction="vertical" size={0}>
          <Text strong>{user.fullName}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{user.username} - {user.email}</Text>
        </Space>
      ),
    },
    {
      title: 'Role',
      dataIndex: 'roleName',
      width: 140,
      render: (roleName: string) => <Tag color="purple">{roleName}</Tag>,
    },
    {
      title: 'Phong ban',
      width: 180,
      render: (_, user) => (
        <Space direction="vertical" size={0}>
          <Text>{user.department || '-'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{user.position || '-'}</Text>
        </Space>
      ),
    },
    {
      title: 'Trang thai',
      dataIndex: 'status',
      width: 130,
      render: statusTag,
    },
    {
      title: 'Dang nhap cuoi',
      dataIndex: 'lastLoginAt',
      width: 160,
      render: fmtDate,
    },
    {
      title: 'Thao tac',
      width: 120,
      align: 'right',
      render: (_, user) => (
        <Space size={4}>
          <Tooltip title="Sua user">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditUser(user)} />
          </Tooltip>
          <Popconfirm
            title="Xoa user nay?"
            okText="Xoa"
            okType="danger"
            cancelText="Huy"
            onConfirm={() => deleteUserMutation.mutate(user.id)}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const handleUserTableChange = (pagination: TablePaginationConfig) => {
    setPage(pagination.current ?? 1)
    setPageSize(pagination.pageSize ?? 20)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Quan ly user, role va phan quyen"
        breadcrumbs={[{ title: 'Quan tri' }, { title: 'Phan quyen' }]}
        actions={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => {
              queryClient.invalidateQueries({ queryKey: ['admin-roles'] })
              refetchUsers()
            }}>
              Tai lai
            </Button>
            {activeTab === 'users' ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreateUser}>Them user</Button>
            ) : (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreateRole}>Them role</Button>
            )}
          </Space>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'users',
            label: <span><UserOutlined />User</span>,
            children: (
              <Card>
                <Space wrap style={{ marginBottom: 12 }}>
                  <Input
                    prefix={<SearchOutlined />}
                    placeholder="Tim username, ten, email, SDT..."
                    allowClear
                    value={userSearch}
                    onChange={e => { setUserSearch(e.target.value); setPage(1) }}
                    style={{ width: 300 }}
                  />
                  <Select
                    placeholder="Role"
                    allowClear
                    value={userRoleFilter}
                    onChange={v => { setUserRoleFilter(v); setPage(1) }}
                    options={roles.map(role => ({ value: role.id, label: role.name }))}
                    style={{ width: 180 }}
                  />
                  <Select
                    placeholder="Trang thai"
                    allowClear
                    value={userStatusFilter}
                    onChange={v => { setUserStatusFilter(v); setPage(1) }}
                    options={[
                      { value: 'Active', label: 'Dang hoat dong' },
                      { value: 'Inactive', label: 'Tam khoa' },
                    ]}
                    style={{ width: 170 }}
                  />
                </Space>
                <Table
                  rowKey="id"
                  columns={userColumns}
                  dataSource={users?.items ?? []}
                  loading={usersLoading || deleteUserMutation.isPending}
                  pagination={{
                    current: page,
                    pageSize,
                    total: users?.total ?? 0,
                    showSizeChanger: true,
                    showTotal: total => `Tong ${total} user`,
                  }}
                  onChange={handleUserTableChange}
                />
              </Card>
            ),
          },
          {
            key: 'roles',
            label: <span><SafetyOutlined />Role/Permission</span>,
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

      <Modal
        open={userModalOpen}
        title={editingUser ? `Sua user - ${editingUser.username}` : 'Them user moi'}
        onCancel={() => { setUserModalOpen(false); setEditingUser(null) }}
        onOk={() => userForm.submit()}
        okText={editingUser ? 'Luu thay doi' : 'Tao user'}
        cancelText="Huy"
        confirmLoading={userMutation.isPending}
        width={720}
        destroyOnClose
      >
        <Form
          form={userForm}
          layout="vertical"
          onFinish={values => userMutation.mutate(values)}
          style={{ marginTop: 12 }}
        >
          {!editingUser && (
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item label="Username" name="username" rules={[{ required: true, message: 'Nhap username' }]}>
                  <Input placeholder="VD: staff02" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="Mat khau" name="password" rules={[{ required: true, message: 'Nhap mat khau' }, { min: 6, message: 'Toi thieu 6 ky tu' }]}>
                  <Input.Password placeholder="Mat khau dang nhap" />
                </Form.Item>
              </Col>
            </Row>
          )}

          {editingUser && (
            <Form.Item label="Doi mat khau" name="password" tooltip="Bo trong neu khong doi mat khau">
              <Input.Password placeholder="Nhap mat khau moi neu can doi" />
            </Form.Item>
          )}

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Ho ten" name="fullName" rules={[{ required: true, message: 'Nhap ho ten' }]}>
                <Input placeholder="Ho ten day du" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Nhap email' }, { type: 'email', message: 'Email khong hop le' }]}>
                <Input placeholder="email@company.com" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="So dien thoai" name="phone">
                <Input placeholder="090..." />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Role" name="roleId" rules={[{ required: true, message: 'Chon role' }]}>
                <Select placeholder="Chon role" options={roles.map(role => ({ value: role.id, label: role.name }))} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Phong ban" name="department">
                <Input placeholder="Kinh doanh" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Chuc vu" name="position">
                <Input placeholder="Nhan vien" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="Trang thai" name="status" rules={[{ required: true }]}>
                <Select options={STATUS_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        open={roleModalOpen}
        title={editingRole ? `Sua role - ${editingRole.name}` : 'Them role moi'}
        onCancel={() => { setRoleModalOpen(false); setEditingRole(null); setSelectedPermissions([]) }}
        onOk={() => roleForm.submit()}
        okText="Luu role"
        cancelText="Huy"
        confirmLoading={roleMutation.isPending}
        width={980}
        destroyOnClose
      >
        <Form
          form={roleForm}
          layout="vertical"
          onFinish={values => roleMutation.mutate(values)}
          style={{ marginTop: 12 }}
        >
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="Ten role" name="name" rules={[{ required: true, message: 'Nhap ten role' }]}>
                <Input placeholder="VD: Sales Manager" />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item label="Mo ta" name="description">
                <Input placeholder="Mo ta pham vi quyen cua role" />
              </Form.Item>
            </Col>
          </Row>
        </Form>

        <Card
          size="small"
          title={<Space><TeamOutlined />Ma tran phan quyen module/action</Space>}
          extra={
            <Checkbox
              checked={allPermissionCodes.length > 0 && selectedPermissions.length === allPermissionCodes.length}
              indeterminate={selectedPermissions.length > 0 && selectedPermissions.length < allPermissionCodes.length}
              onChange={e => setAllPermissions(e.target.checked)}
            >
              Chon tat ca
            </Checkbox>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {catalog?.modules.map(module => {
              const moduleCodes = module.actions.map(action => action.code)
              const checkedCount = moduleCodes.filter(code => selectedPermissions.includes(code)).length
              return (
                <div
                  key={module.code}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '220px 1fr',
                    gap: 12,
                    alignItems: 'center',
                    padding: '10px 12px',
                    border: '1px solid #f0f0f0',
                    borderRadius: 8,
                    background: '#fff',
                  }}
                >
                  <Checkbox
                    checked={checkedCount === moduleCodes.length}
                    indeterminate={checkedCount > 0 && checkedCount < moduleCodes.length}
                    onChange={e => toggleModule(module, e.target.checked)}
                  >
                    <Text strong>{module.name}</Text>
                  </Checkbox>
                  <Space wrap>
                    {module.actions.map(action => (
                      <Checkbox
                        key={action.code}
                        checked={selectedPermissions.includes(action.code)}
                        onChange={e => togglePermission(action.code, e.target.checked)}
                      >
                        {action.label}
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
