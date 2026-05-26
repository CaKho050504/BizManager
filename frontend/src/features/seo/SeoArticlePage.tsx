import { Table, Tag, Button, Space } from 'antd'
import { useQuery } from '@tanstack/react-query'
import api from '../../lib/axios'

export default function SeoArticlePage() {
  const { data, isLoading } = useQuery({
    queryKey: ['seo-articles'],
    queryFn: () => api.get('/seo/articles').then(r => r.data),
  })

  const statusColor: Record<string, string> = { Draft: 'default', Review: 'blue', Published: 'green', Archived: 'gray' }

  const columns = [
    { title: 'Tiêu đề', dataIndex: 'title' },
    { title: 'Từ khóa', dataIndex: ['keyword', 'keyword'] },
    { title: 'AI', dataIndex: 'aiGenerated', render: (v: boolean) => v ? <Tag color="purple">AI</Tag> : null },
    { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <Tag color={statusColor[v]}>{v}</Tag> },
    { title: '', key: 'action', render: () => <Space><Button size="small">Xem</Button><Button size="small">Sửa</Button></Space> },
  ]

  return <Table rowKey="id" columns={columns} dataSource={data?.items ?? []} loading={isLoading} pagination={{ pageSize: 20 }} />
}
