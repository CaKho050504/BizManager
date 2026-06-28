import { CameraOutlined, LockOutlined, SaveOutlined, UserOutlined } from '@ant-design/icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Input,
  Menu,
  Row,
  Space,
  Typography,
  Upload,
  theme,
} from 'antd'
import type { UploadProps } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'

const { Text, Title } = Typography

interface ProfileUser {
  id: number | string
  fullName: string
  email?: string | null
  phone?: string | null
  role: string
  avatarUrl?: string | null
  isLegacy?: boolean
}

const vietnamPhoneRegex = /^(0|\+84)(3|5|7|8|9)\d{8}$/

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự').max(120, 'Họ tên quá dài'),
  phone: z
    .string()
    .trim()
    .refine((value) => !value || vietnamPhoneRegex.test(value), 'Số điện thoại Việt Nam không hợp lệ'),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu cũ'),
    newPassword: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự'),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Mật khẩu mới không được trùng mật khẩu cũ',
    path: ['newPassword'],
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Xác nhận mật khẩu không khớp',
    path: ['confirmPassword'],
  })

type ProfileForm = z.infer<typeof profileSchema>
type PasswordForm = z.infer<typeof passwordSchema>
type ProfileTab = 'info' | 'security'

function resolveAvatarUrl(url?: string | null) {
  if (!url) return undefined
  if (/^(https?:|data:|blob:)/i.test(url)) return url

  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined
  if (!apiBaseUrl || apiBaseUrl.startsWith('/')) return url

  const apiOrigin = new URL(apiBaseUrl).origin
  return url.startsWith('/') ? `${apiOrigin}${url}` : `${apiOrigin}/${url}`
}

export default function ProfilePage() {
  const { token } = theme.useToken()
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const { user, updateUser } = useAuthStore()
  const [activeTab, setActiveTab] = useState<ProfileTab>('info')
  const [passwordValues, setPasswordValues] = useState<PasswordForm>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [passwordErrors, setPasswordErrors] = useState<Partial<Record<keyof PasswordForm, string>>>({})
  const profileQueryKey = ['profile', user?.id]
  const isCustomer = user?.role === 'Customer'

  const { data: profile } = useQuery({
    queryKey: profileQueryKey,
    queryFn: () => api.get('/profile').then((r) => r.data as ProfileUser),
    enabled: !!user?.id,
    staleTime: 0,
    refetchOnMount: 'always',
    initialData: user
      ? {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          avatarUrl: user.avatarUrl,
        }
      : undefined,
  })

  const avatarLabel = useMemo(
    () =>
      profile?.fullName
        ?.split(' ')
        .slice(-2)
        .map((word) => word[0])
        .join('')
        .toUpperCase() || 'U',
    [profile?.fullName],
  )
  const avatarSrc = resolveAvatarUrl(profile?.avatarUrl)

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: profile?.fullName ?? '', phone: profile?.phone ?? '' },
  })

  useEffect(() => {
    profileForm.reset({
      fullName: profile?.fullName ?? '',
      phone: profile?.phone ?? '',
      ...( isCustomer ? { email: profile?.email ?? '' } : {} ),
    } as ProfileForm)
  }, [profile, profileForm, isCustomer])

  const updateProfileMutation = useMutation({
    mutationFn: (data: ProfileForm) => isCustomer
      ? api.put('/portal/profile', { contactName: data.fullName, phone: data.phone ?? '', email: (data as ProfileForm & { email?: string }).email ?? '' })
           .then((r) => r.data as ProfileUser)
      : api.put('/profile', data).then((r) => r.data as ProfileUser),
    onSuccess: (updated) => {
      updateUser({ fullName: updated.fullName, phone: updated.phone, avatarUrl: updated.avatarUrl })
      queryClient.setQueryData(profileQueryKey, updated)
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
      message.success('Đã lưu thay đổi')
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Lưu thất bại'),
  })

  const changePasswordMutation = useMutation({
    mutationFn: (data: PasswordForm) =>
      api.put('/profile/password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }),
    onSuccess: () => {
      setPasswordValues({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPasswordErrors({})
      message.success('Đổi mật khẩu thành công!')
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      message.error(err.response?.data?.message ?? 'Đổi mật khẩu thất bại'),
  })

  const avatarMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      return api.post('/profile/avatar', formData).then((r) => r.data as ProfileUser)
    },
    onSuccess: (updated) => {
      updateUser({ fullName: updated.fullName, phone: updated.phone, avatarUrl: updated.avatarUrl })
      queryClient.setQueryData(profileQueryKey, updated)
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
      message.success('Đã cập nhật avatar')
    },
  })

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    avatarMutation.mutate(file)
    return false
  }

  function updatePasswordField(field: keyof PasswordForm, value: string) {
    setPasswordValues(prev => ({ ...prev, [field]: value }))
    setPasswordErrors(prev => ({ ...prev, [field]: undefined }))
  }

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = passwordSchema.safeParse(passwordValues)

    if (!result.success) {
      const nextErrors: Partial<Record<keyof PasswordForm, string>> = {}
      result.error.issues.forEach(issue => {
        const field = issue.path[0] as keyof PasswordForm | undefined
        if (field && !nextErrors[field]) nextErrors[field] = issue.message
      })
      setPasswordErrors(nextErrors)
      return
    }

    setPasswordErrors({})
    changePasswordMutation.mutate(result.data)
  }

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <Space orientation="vertical" size={4} style={{ marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0, color: '#0f172a' }}>Trang cá nhân</Title>
        <Text type="secondary">Quản lý thông tin tài khoản, avatar và bảo mật đăng nhập.</Text>
      </Space>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={7}>
          <Card style={{ borderRadius: 12 }}>
            <Space orientation="vertical" align="center" style={{ width: '100%' }} size={12}>
              <Upload accept="image/*" showUploadList={false} beforeUpload={beforeUpload}>
                <div className="profile-avatar-upload">
                  <Avatar
                    key={avatarSrc}
                    size={112}
                    src={avatarSrc}
                    style={{ background: token.colorPrimary, fontSize: 36 }}
                  >
                    {avatarSrc ? undefined : avatarLabel}
                  </Avatar>
                  <div className="profile-avatar-overlay">
                    <CameraOutlined />
                  </div>
                </div>
              </Upload>

              <Space orientation="vertical" align="center" size={0}>
                <Title level={4} style={{ margin: 0 }}>{profile?.fullName}</Title>
                <Text type="secondary">{profile?.role || 'Staff'}</Text>
              </Space>
            </Space>

            <Divider />

            <Menu
              mode="inline"
              selectedKeys={[activeTab]}
              onClick={({ key }) => setActiveTab(key as ProfileTab)}
              items={[
                { key: 'info', icon: <UserOutlined />, label: 'Thông tin cá nhân' },
                ...(!isCustomer ? [{ key: 'security', icon: <LockOutlined />, label: 'Bảo mật & Mật khẩu' }] : []),
              ]}
              style={{ borderInlineEnd: 0 }}
            />
          </Card>
        </Col>

        <Col xs={24} lg={17}>
          {activeTab === 'info' ? (
            <Card title="Thông tin cá nhân" style={{ borderRadius: 12 }}>
              <form onSubmit={profileForm.handleSubmit((data) => updateProfileMutation.mutate(data))}>
                <Row gutter={[16, 12]}>
                  <Col xs={24} md={12}>
                    <Controller
                      control={profileForm.control}
                      name="fullName"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>{isCustomer ? 'Người liên hệ' : 'Họ và tên'}</Text>
                          <Input {...field} size="large" status={fieldState.error ? 'error' : ''} />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>

                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Email</Text>
                      {isCustomer ? (
                        <Controller
                          control={profileForm.control}
                          name={'email' as keyof ProfileForm}
                          defaultValue={profile?.email ?? ''}
                          render={({ field }) => (
                            <Input
                              {...field}
                              value={(field.value as string) ?? ''}
                              size="large"
                              placeholder="Nhập email liên hệ"
                            />
                          )}
                        />
                      ) : (
                        <Input
                          value={profile?.email ?? ''}
                          size="large"
                          disabled
                          placeholder={profile?.isLegacy ? 'Tài khoản nội bộ không có email' : 'Chưa cập nhật'}
                        />
                      )}
                    </div>
                  </Col>

                  <Col xs={24} md={12}>
                    <Controller
                      control={profileForm.control}
                      name="phone"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>Số điện thoại</Text>
                          <Input
                            {...field}
                            value={field.value ?? ''}
                            size="large"
                            placeholder="Chưa cập nhật"
                            status={fieldState.error ? 'error' : ''}
                          />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>

                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Vai trò</Text>
                      <Input value={profile?.role ?? ''} size="large" disabled />
                    </div>
                  </Col>
                </Row>

                <Button
                  htmlType="submit"
                  type="primary"
                  icon={<SaveOutlined />}
                  loading={updateProfileMutation.isPending}
                  style={{ marginTop: 20 }}
                >
                  Lưu thay đổi
                </Button>
              </form>
            </Card>
          ) : (
            <Card title="Bảo mật & Mật khẩu" style={{ borderRadius: 12 }}>
              {profile?.isLegacy && (
                <Alert
                  type="info"
                  showIcon
                  message="Tài khoản nội bộ (AppClean)"
                  description="Mật khẩu được lưu trong hệ thống AppClean. Nhập đúng mật khẩu hiện tại để đổi."
                  style={{ marginBottom: 20, borderRadius: 8 }}
                />
              )}

              <form onSubmit={submitPassword}>
                <Row gutter={[16, 12]}>
                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Mật khẩu hiện tại</Text>
                      <Input.Password
                        value={passwordValues.currentPassword}
                        onChange={(event) => updatePasswordField('currentPassword', event.target.value)}
                        size="large"
                        placeholder="Nhập mật khẩu hiện tại"
                        autoComplete="current-password"
                        status={passwordErrors.currentPassword ? 'error' : ''}
                      />
                      {passwordErrors.currentPassword && <Text type="danger">{passwordErrors.currentPassword}</Text>}
                    </div>
                  </Col>

                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Mật khẩu mới</Text>
                      <Input.Password
                        value={passwordValues.newPassword}
                        onChange={(event) => updatePasswordField('newPassword', event.target.value)}
                        size="large"
                        placeholder="Tối thiểu 6 ký tự"
                        autoComplete="new-password"
                        status={passwordErrors.newPassword ? 'error' : ''}
                      />
                      {passwordErrors.newPassword && <Text type="danger">{passwordErrors.newPassword}</Text>}
                    </div>
                  </Col>

                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Xác nhận mật khẩu mới</Text>
                      <Input.Password
                        value={passwordValues.confirmPassword}
                        onChange={(event) => updatePasswordField('confirmPassword', event.target.value)}
                        size="large"
                        placeholder="Nhập lại mật khẩu mới"
                        autoComplete="new-password"
                        status={passwordErrors.confirmPassword ? 'error' : ''}
                      />
                      {passwordErrors.confirmPassword && <Text type="danger">{passwordErrors.confirmPassword}</Text>}
                    </div>
                  </Col>
                </Row>

                <Button
                  htmlType="submit"
                  type="primary"
                  icon={<LockOutlined />}
                  loading={changePasswordMutation.isPending}
                  style={{ marginTop: 20 }}
                >
                  Đổi mật khẩu
                </Button>
              </form>
            </Card>
          )}
        </Col>
      </Row>
    </div>
  )
}
