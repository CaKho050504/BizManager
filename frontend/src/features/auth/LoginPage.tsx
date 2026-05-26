import { App, Button, Card, Divider, Form, Input } from 'antd'
import {
  EyeInvisibleOutlined,
  EyeTwoTone,
  GoogleOutlined,
  LockOutlined,
  MailOutlined,
} from '@ant-design/icons'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'

interface LoginForm {
  email: string
  password: string
}

export default function LoginPage() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const { message } = App.useApp()

  const { mutate, isPending } = useMutation({
    mutationFn: (data: LoginForm) =>
      api.post('/auth/login', { username: data.email, password: data.password }).then((r) => r.data),
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken, data.refreshToken)
      localStorage.setItem('accessToken', data.accessToken)
      localStorage.setItem('refreshToken', data.refreshToken)
      navigate('/')
    },
    onError: () => message.error('Email hoặc mật khẩu không đúng'),
  })

  const handleGoogleLogin = () => {
    window.location.href = '/api/auth/google/login'
  }

  return (
    <div
      className="login-page"
      style={{
        alignItems: 'center',
        background: '#f0f2f5',
        display: 'flex',
        justifyContent: 'center',
        minHeight: '100vh',
        padding: 16,
      }}
    >
      <Card title="BizManager - Đăng nhập" style={{ maxWidth: '100%', width: 400 }}>
        <Button
          block
          disabled={isPending}
          icon={<GoogleOutlined />}
          onClick={handleGoogleLogin}
          size="large"
          style={{ marginBottom: 16 }}
        >
          Đăng nhập nhanh: Google
        </Button>

        <Divider plain>hoặc</Divider>

        <Form layout="vertical" onFinish={(values: LoginForm) => mutate(values)}>
          <Form.Item
            name="email"
            rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email không đúng định dạng' },
            ]}
          >
            <Input
              autoComplete="email"
              disabled={isPending}
              placeholder="Email"
              prefix={<MailOutlined />}
              size="large"
            />
          </Form.Item>

          <Form.Item name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
            <Input.Password
              autoComplete="current-password"
              disabled={isPending}
              iconRender={(visible) => (visible ? <EyeTwoTone /> : <EyeInvisibleOutlined />)}
              placeholder="Mật khẩu"
              prefix={<LockOutlined />}
              size="large"
            />
          </Form.Item>

          <Button block htmlType="submit" loading={isPending} size="large" type="primary">
            Đăng nhập
          </Button>
        </Form>
      </Card>
    </div>
  )
}
