import { App, Button, Card, Divider, Form, Input } from 'antd'
import {
  EyeInvisibleOutlined,
  EyeTwoTone,
  GoogleOutlined,
  LockOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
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
      navigate('/')
    },
    onError: () => message.error('Ten dang nhap hoac mat khau khong dung'),
  })

  const handleGoogleLogin = () => {
    window.location.href = '/api/auth/google/login'
  }

  return (
    <div
      className="login-page"
      style={{
        alignItems: 'center',
        background:
          'radial-gradient(circle at 20% 15%, rgba(20, 184, 166, 0.22), transparent 32%), linear-gradient(135deg, #0f172a 0%, #123b63 52%, #0e7490 100%)',
        display: 'flex',
        justifyContent: 'center',
        minHeight: '100vh',
        padding: 16,
      }}
    >
      <Card title="BizManager - Dang nhap" style={{ maxWidth: '100%', width: 400 }}>
        <Button
          block
          disabled={isPending}
          icon={<GoogleOutlined />}
          onClick={handleGoogleLogin}
          size="large"
          style={{
            background: '#dc2626',
            borderColor: '#dc2626',
            color: '#fff',
            fontWeight: 600,
            marginBottom: 16,
          }}
        >
          Dang nhap nhanh: Google
        </Button>

        <Divider plain>hoac</Divider>

        <Form layout="vertical" onFinish={(values: LoginForm) => mutate(values)}>
          <Form.Item
            name="username"
            rules={[
              { required: true, message: 'Vui long nhap ten dang nhap hoac email' },
              {
                validator: (_, value?: string) => {
                  if (!value || !value.includes('@')) return Promise.resolve()
                  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
                  return emailPattern.test(value)
                    ? Promise.resolve()
                    : Promise.reject(new Error('Email khong dung dinh dang'))
                },
              },
            ]}
          >
            <Input
              autoComplete="username"
              disabled={isPending}
              placeholder="Ten dang nhap hoac email"
              prefix={<UserOutlined />}
              size="large"
            />
          </Form.Item>

          <Form.Item name="password" rules={[{ required: true, message: 'Vui long nhap mat khau' }]}>
            <Input.Password
              autoComplete="current-password"
              disabled={isPending}
              iconRender={(visible) => (visible ? <EyeTwoTone /> : <EyeInvisibleOutlined />)}
              placeholder="Mat khau"
              prefix={<LockOutlined />}
              size="large"
            />
          </Form.Item>

          <Button block htmlType="submit" loading={isPending} size="large" type="primary">
            Dang nhap
          </Button>
        </Form>
      </Card>
    </div>
  )
}
