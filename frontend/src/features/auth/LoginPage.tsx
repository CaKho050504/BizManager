import { App, Button, Form, Input } from 'antd'
import {
  EyeInvisibleOutlined,
  EyeTwoTone,
  GoogleOutlined,
  LockOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { brand } from '../../config/brand'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'

interface LoginForm {
  username: string
  password: string
}

export default function LoginPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setAuth = useAuthStore((s) => s.setAuth)
  const { message } = App.useApp()

  const { mutate, isPending } = useMutation({
    mutationFn: (data: LoginForm) =>
      api.post('/auth/login', { username: data.username, password: data.password }).then((r) => r.data),
    onSuccess: (data) => {
      queryClient.removeQueries({ queryKey: ['profile'] })
      setAuth(data.user, data.accessToken, data.refreshToken)
      localStorage.setItem('accessToken', data.accessToken)
      localStorage.setItem('refreshToken', data.refreshToken)
      if (data.user?.customerId) {
        navigate('/portal/dashboard', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    },
    onError: () => message.error('Tên đăng nhập hoặc mật khẩu không đúng'),
  })

  const handleGoogleLogin = () => {
    const base = import.meta.env.VITE_API_BASE_URL ?? '/api'
    window.location.href = `${base}/auth/google/login`
  }

  return (
    <div className="login-page">
      <div className="login-panel">
        <h1 className="login-title">XCare - Đăng nhập</h1>
        <img className="login-logo" src={brand.logoSrc} alt={brand.logoAlt} />

        <Form layout="vertical" onFinish={(values: LoginForm) => mutate(values)}>
          <Form.Item
            name="username"
            rules={[
              { required: true, message: 'Vui lòng nhập tên đăng nhập hoặc email' },
              {
                validator: (_, value?: string) => {
                  if (!value || !value.includes('@')) return Promise.resolve()
                  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                  return emailPattern.test(value)
                    ? Promise.resolve()
                    : Promise.reject(new Error('Email không đúng định dạng'))
                },
              },
            ]}
          >
            <Input
              autoComplete="username"
              className="login-input"
              disabled={isPending}
              placeholder="Tên đăng nhập hoặc email"
              prefix={<UserOutlined />}
              size="large"
            />
          </Form.Item>

          <Form.Item name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
            <Input.Password
              autoComplete="current-password"
              className="login-input"
              disabled={isPending}
              iconRender={(visible) => (visible ? <EyeTwoTone /> : <EyeInvisibleOutlined />)}
              placeholder="Mật khẩu"
              prefix={<LockOutlined />}
              size="large"
            />
          </Form.Item>

          <Button block className="login-submit" htmlType="submit" loading={isPending} size="large" type="primary">
            Đăng nhập
          </Button>
        </Form>

        <div className="login-divider">
          <span />
          <strong>Hoặc</strong>
          <span />
        </div>

        <Button
          block
          className="login-google"
          disabled={isPending}
          icon={<GoogleOutlined />}
          onClick={handleGoogleLogin}
          size="large"
        >
          Đăng Nhập Google
        </Button>
      </div>
    </div>
  )
}
