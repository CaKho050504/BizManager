import { Table, Button, Tag, Space, Input } from 'antd'
import { PlusOutlined, SearchOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import api from '../../lib/axios'

export default function SeoKeywordPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['seo-keywords'],
    queryFn: () => api.get('/seo/keywords').then(r => r.data),
  })

  const columns = [
    { title: 'Từ khóa', dataIndex: 'keyword' },
    { title: 'Search Volume', dataIndex: 'searchVolume', width: 140 },
    { title: 'Độ khó', dataIndex: 'difficulty', width: 100 },
    {
      title: 'Trạng thái', dataIndex: 'status',
      render: (v: string) => <Tag color={v === 'Active' ? 'green' : 'orange'}>{v}</Tag>
    },
    {
      title: '', key: 'action',
      render: (_: unknown, row: { id: string }) => (
        <Space>
          <Button size="small" icon={<ThunderboltOutlined />} type="primary">Sinh bài AI</Button>
          <Button size="small">Sửa</Button>
        </Space>
      )
    },
  ]

  return (
    <>
      <Space style={{ marginBottom: 16 }} wrap>
        <Input prefix={<SearchOutlined />} placeholder="Tìm từ khóa..." style={{ width: 280 }} />
        <Button type="primary" icon={<PlusOutlined />}>Thêm từ khóa</Button>
      </Space>
      <Table rowKey="id" columns={columns} dataSource={data?.items ?? []} loading={isLoading} pagination={{ pageSize: 20 }} />
    </>
  )
}
