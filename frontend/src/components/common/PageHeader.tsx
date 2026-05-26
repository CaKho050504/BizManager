import { Breadcrumb, Typography } from 'antd'
import type { ReactNode } from 'react'

interface BreadcrumbItem {
  title: string
  href?: string
}

interface PageHeaderProps {
  title: string
  breadcrumbs?: BreadcrumbItem[]
  actions?: ReactNode
  children?: ReactNode
}

const { Title } = Typography

export default function PageHeader({ title, breadcrumbs, actions, children }: PageHeaderProps) {
  return (
    <div style={{ marginBottom: 20 }}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumb
          style={{ marginBottom: 6, fontSize: 13 }}
          items={breadcrumbs.map(b => ({ title: b.href ? <a href={b.href}>{b.title}</a> : b.title }))}
        />
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Title level={4} style={{ margin: 0 }}>{title}</Title>
        {actions && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{actions}</div>}
      </div>
      {children && <div style={{ marginTop: 14 }}>{children}</div>}
    </div>
  )
}
