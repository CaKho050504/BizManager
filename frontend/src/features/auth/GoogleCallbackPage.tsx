import { App, Card, Spin } from 'antd'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'

interface GoogleUserPayload {
  id: number
  fullName: string
  email: string
  role: string
  avatarUrl?: string | null
  customerId?: number | null
}

function decodeBase64Url(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  return decodeURIComponent(
    atob(padded)
      .split('')
      .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)
      .join('')
  )
}

export default function GoogleCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setAuth = useAuthStore((s) => s.setAuth)
  const { message } = App.useApp()

  useEffect(() => {
    const error = params.get('error')
    const accessToken = params.get('accessToken')
    const refreshToken = params.get('refreshToken')
    const encodedUser = params.get('user')

    if (error) {
      message.error(`Đăng nhập Google không thành công: ${error}`)
      navigate('/login', { replace: true })
      return
    }

    if (!accessToken || !refreshToken || !encodedUser) {
      message.error('Thiếu dữ liệu đăng nhập Google')
      navigate('/login', { replace: true })
      return
    }

    try {
      const user = JSON.parse(decodeBase64Url(encodedUser)) as GoogleUserPayload
      queryClient.removeQueries({ queryKey: ['profile'] })
      setAuth(user, accessToken, refreshToken)
      localStorage.setItem('accessToken', accessToken)
      localStorage.setItem('refreshToken', refreshToken)
      if (user?.customerId) {
        navigate('/portal/dashboard', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch {
      message.error('Không đọc được dữ liệu đăng nhập Google')
      navigate('/login', { replace: true })
    }
  }, [navigate, params, queryClient, setAuth])

  return (
    <div
      style={{
        alignItems: 'center',
        background: '#f0f2f5',
        display: 'flex',
        justifyContent: 'center',
        minHeight: '100vh',
        padding: 16,
      }}
    >
      <Card style={{ textAlign: 'center', width: 320 }}>
        <Spin />
      </Card>
    </div>
  )
}
