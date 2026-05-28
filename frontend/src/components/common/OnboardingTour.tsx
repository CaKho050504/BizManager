import { useState, useEffect } from 'react'
import { Tour, Typography, Space, Tag } from 'antd'
import type { TourProps } from 'antd'
import {
  RocketOutlined, TeamOutlined, SearchOutlined, BellOutlined,
  MoonOutlined, ProjectOutlined, CustomerServiceOutlined,
  FileProtectOutlined, BarChartOutlined,
} from '@ant-design/icons'

const { Text } = Typography

// ── Tour step definitions ─────────────────────────────────────────────────────

function buildSteps(): TourProps['steps'] {
  const $ = (selector: string): HTMLElement =>
    (document.querySelector(selector) as HTMLElement | null) ?? document.body

  return [
    {
      title: (
        <Space>
          <RocketOutlined style={{ color: '#1677ff' }} />
          <span>Chào mừng bạn đến với BizManager!</span>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Đây là hệ thống quản trị doanh nghiệp thông minh giúp bạn quản lý
            khách hàng, dự án, hợp đồng và nhiều hơn nữa.
          </Text>
          <br /><br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            Hãy cùng khám phá các chức năng chính qua hướng dẫn nhanh này!
          </Text>
        </div>
      ),
      target: null, // center of screen
      placement: 'center',
    },
    {
      title: (
        <Space>
          <TeamOutlined style={{ color: '#1677ff' }} />
          <span>Menu điều hướng chính</span>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Thanh menu ngang phía trên giúp bạn chuyển đổi nhanh giữa các phân hệ:
          </Text>
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <Tag color="blue"><TeamOutlined /> CRM</Tag>
            <Tag color="purple"><ProjectOutlined /> Dự án</Tag>
            <Tag color="orange"><CustomerServiceOutlined /> Hỗ trợ</Tag>
            <Tag color="green"><BarChartOutlined /> Báo cáo</Tag>
          </div>
        </div>
      ),
      target: () => $('.app-shell-menu'),
      placement: 'bottom',
    },
    {
      title: (
        <Space>
          <TeamOutlined style={{ color: '#52c41a' }} />
          <span>Quản lý Khách hàng (CRM)</span>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Phân hệ CRM giúp bạn quản lý toàn bộ khách hàng, hợp đồng,
            và lịch chăm sóc.
          </Text>
          <ul style={{ paddingLeft: 18, marginTop: 8, marginBottom: 0, fontSize: 13 }}>
            <li>Kéo thả Lead qua các giai đoạn trên bảng Kanban</li>
            <li>Ghi nhận hoạt động tư vấn và lịch hẹn</li>
            <li>Quản lý hợp đồng và đợt thanh toán</li>
          </ul>
        </div>
      ),
      target: () => $('.app-shell-menu'),
      placement: 'bottom',
    },
    {
      title: (
        <Space>
          <SearchOutlined style={{ color: '#722ed1' }} />
          <span>Tìm kiếm nhanh</span>
          <Tag color="purple" style={{ fontSize: 10, margin: 0 }}>Ctrl + K</Tag>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Nhấn <Text keyboard>Ctrl + K</Text> để mở hộp tìm kiếm nhanh.
            Bạn có thể tìm khách hàng, hợp đồng, từ khóa SEO hoặc điều hướng
            đến bất kỳ trang nào chỉ trong vài phím gõ.
          </Text>
        </div>
      ),
      target: () => $('[title="Tìm kiếm nhanh (Ctrl + K)"]'),
      placement: 'bottomRight',
    },
    {
      title: (
        <Space>
          <MoonOutlined style={{ color: '#faad14' }} />
          <span>Chế độ sáng / tối</span>
        </Space>
      ),
      description: (
        <Text>
          Nhấn vào biểu tượng mặt trăng/mặt trời để chuyển đổi giữa giao diện
          sáng và tối. Cài đặt sẽ được lưu lại cho lần truy cập sau.
        </Text>
      ),
      target: () => ($('[title="Chuyển sang tối"]') ?? $('[title="Chuyển sang sáng"]')) as HTMLElement,
      placement: 'bottomRight',
    },
    {
      title: (
        <Space>
          <BellOutlined style={{ color: '#eb2f96' }} />
          <span>Thông báo hệ thống</span>
        </Space>
      ),
      description: (
        <Text>
          Biểu tượng chuông hiển thị các thông báo mới nhất: hợp đồng cần ký,
          ticket hỗ trợ, nhắc lịch hẹn... Nhấn vào để xem chi tiết.
        </Text>
      ),
      target: () => $('.ant-badge'),
      placement: 'bottomRight',
    },
    {
      title: (
        <Space>
          <FileProtectOutlined style={{ color: '#13c2c2' }} />
          <span>Hồ sơ cá nhân</span>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Nhấn vào ảnh đại diện để truy cập trang cá nhân hoặc đăng xuất.
            Bạn có thể cập nhật ảnh đại diện, mật khẩu và liên kết Google tại đây.
          </Text>
        </div>
      ),
      target: () => $('.app-shell-profile'),
      placement: 'bottomRight',
    },
    {
      title: (
        <Space>
          <RocketOutlined style={{ color: '#52c41a' }} />
          <span>Hoàn tất!</span>
        </Space>
      ),
      description: (
        <div>
          <Text>
            Bạn đã sẵn sàng sử dụng BizManager! Nếu cần xem lại hướng dẫn này,
            hãy vào <Text strong>Trang cá nhân → Xem lại hướng dẫn</Text>.
          </Text>
          <br /><br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            Mẹo: Nhấn <Text keyboard>Ctrl + K</Text> bất cứ lúc nào để tìm kiếm nhanh!
          </Text>
        </div>
      ),
      target: null,
      placement: 'center',
    },
  ]
}

// ── Hook ──────────────────────────────────────────────────────────────────────

const TOUR_STORAGE_KEY = 'biz-onboarding-done'

export function useOnboardingTour() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // Auto-start tour if first visit (delay for layout to render)
    const done = localStorage.getItem(TOUR_STORAGE_KEY)
    if (!done) {
      const timer = setTimeout(() => setOpen(true), 1200)
      return () => clearTimeout(timer)
    }
  }, [])

  const startTour = () => setOpen(true)

  const closeTour = () => {
    setOpen(false)
    localStorage.setItem(TOUR_STORAGE_KEY, '1')
  }

  return { open, startTour, closeTour }
}

// ── Component ─────────────────────────────────────────────────────────────────

interface OnboardingTourProps {
  open: boolean
  onClose: () => void
}

export default function OnboardingTour({ open, onClose }: OnboardingTourProps) {
  const [steps, setSteps] = useState<TourProps['steps']>([])

  useEffect(() => {
    if (open) {
      // Rebuild steps when opened to get fresh DOM refs
      requestAnimationFrame(() => {
        setSteps(buildSteps())
      })
    }
  }, [open])

  if (!steps || steps.length === 0) return null

  return (
    <Tour
      open={open}
      onClose={onClose}
      steps={steps}
      type="primary"
      indicatorsRender={(current, total) => (
        <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>
          {current + 1} / {total}
        </span>
      )}
    />
  )
}
