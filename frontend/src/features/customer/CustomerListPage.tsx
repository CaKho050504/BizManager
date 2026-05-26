import { Table, Button, Input, Space, Tag } from 'antd'
import { PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import api from '../../lib/axios'

export default function CustomerListPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['customers'],
    queryFn: () => api.get('/customers').then(r => r.data),
  })

  const columns = [
    { title: 'Mã KH', dataIndex: 'code', width: 120 },
    { title: 'Tên khách hàng', dataIndex: 'name' },
    { title: 'Điện thoại', dataIndex: 'phone' },
    { title: 'Email', dataIndex: 'email' },
    {
      title: 'Trạng thái', dataIndex: 'status',
      render: (v: string) => <Tag color={v === 'Active' ? 'green' : 'default'}>{v}</Tag>
    },
    {
      title: '', key: 'action',
      render: () => <Space><Button size="small">Sửa</Button><Button size="small" danger>Xóa</Button></Space>
    },
  ]

  return (
    <>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input prefix={<SearchOutlined />} placeholder="Tìm kiếm khách hàng..." style={{ width: 280 }} />
        <Button type="primary" icon={<PlusOutlined />}>Thêm khách hàng</Button>
      </Space>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={data?.items ?? []}
        loading={isLoading}
        pagination={{ pageSize: 20 }}
      />
    </>
  )
}
