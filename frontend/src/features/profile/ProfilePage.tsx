import { CameraOutlined, LockOutlined, SaveOutlined, UserOutlined } from '@ant-design/icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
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
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import api from '../../lib/axios'
import { useAuthStore } from '../../store/authStore'

const { Text, Title } = Typography

interface ProfileUser {
  id: string
  fullName: string
  email: string
  phone?: string | null
  role: string
  avatarUrl?: string | null
}

const vietnamPhoneRegex = /^(0|\+84)(3|5|7|8|9)\d{8}$/

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Ho ten phai co it nhat 2 ky tu').max(120, 'Ho ten qua dai'),
  phone: z
    .string()
    .trim()
    .refine((value) => !value || vietnamPhoneRegex.test(value), 'So dien thoai Viet Nam khong hop le'),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui long nhap mat khau cu'),
    newPassword: z
      .string()
      .min(8, 'Mat khau moi toi thieu 8 ky tu')
      .regex(/[A-Z]/, 'Can it nhat 1 chu hoa')
      .regex(/[a-z]/, 'Can it nhat 1 chu thuong')
      .regex(/\d/, 'Can it nhat 1 chu so')
      .regex(/[^A-Za-z0-9]/, 'Can it nhat 1 ky tu dac biet'),
    confirmPassword: z.string().min(1, 'Vui long xac nhan mat khau moi'),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Mat khau moi khong duoc trung mat khau cu',
    path: ['newPassword'],
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Xac nhan mat khau khong khop',
    path: ['confirmPassword'],
  })

type ProfileForm = z.infer<typeof profileSchema>
type PasswordForm = z.infer<typeof passwordSchema>
type ProfileTab = 'info' | 'security'

export default function ProfilePage() {
  const { token } = theme.useToken()
  const { message } = App.useApp()
  const queryClient = useQueryClient()
  const { user, updateUser } = useAuthStore()
  const [activeTab, setActiveTab] = useState<ProfileTab>('info')
  const profileQueryKey = ['profile', user?.id]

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
    [profile?.fullName]
  )

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: profile?.fullName ?? '', phone: profile?.phone ?? '' },
  })

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  useEffect(() => {
    profileForm.reset({ fullName: profile?.fullName ?? '', phone: profile?.phone ?? '' })
  }, [profile, profileForm])

  const updateProfileMutation = useMutation({
    mutationFn: (data: ProfileForm) => api.put('/profile', data).then((r) => r.data as ProfileUser),
    onSuccess: (updated) => {
      updateUser(updated)
      queryClient.setQueryData(profileQueryKey, updated)
      queryClient.invalidateQueries({ queryKey: profileQueryKey })
      message.success('Da luu thay doi')
    },
  })

  const changePasswordMutation = useMutation({
    mutationFn: (data: PasswordForm) =>
      api.put('/profile/password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      }),
    onSuccess: () => {
      passwordForm.reset()
      message.success('Da doi mat khau')
    },
  })

  const avatarMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      return api.post('/profile/avatar', formData).then((r) => r.data as ProfileUser)
    },
    onSuccess: (updated) => {
      updateUser(updated)
      queryClient.setQueryData(profileQueryKey, updated)
      message.success('Da cap nhat avatar')
    },
  })

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    avatarMutation.mutate(file)
    return false
  }

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <Space direction="vertical" size={4} style={{ marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0, color: '#0f172a' }}>Trang ca nhan</Title>
        <Text type="secondary">Quan ly thong tin tai khoan, avatar va bao mat dang nhap.</Text>
      </Space>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={7}>
          <Card style={{ borderRadius: 12 }}>
            <Space direction="vertical" align="center" style={{ width: '100%' }} size={12}>
              <Upload accept="image/*" showUploadList={false} beforeUpload={beforeUpload}>
                <div className="profile-avatar-upload">
                  <Avatar
                    size={112}
                    src={profile?.avatarUrl}
                    style={{ background: token.colorPrimary, fontSize: 36 }}
                  >
                    {profile?.avatarUrl ? undefined : avatarLabel}
                  </Avatar>
                  <div className="profile-avatar-overlay">
                    <CameraOutlined />
                  </div>
                </div>
              </Upload>

              <Space direction="vertical" align="center" size={0}>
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
                { key: 'info', icon: <UserOutlined />, label: 'Thong tin ca nhan' },
                { key: 'security', icon: <LockOutlined />, label: 'Bao mat & Mat khau' },
              ]}
              style={{ borderInlineEnd: 0 }}
            />
          </Card>
        </Col>

        <Col xs={24} lg={17}>
          {activeTab === 'info' ? (
            <Card title="Thong tin ca nhan" style={{ borderRadius: 12 }}>
              <form onSubmit={profileForm.handleSubmit((data) => updateProfileMutation.mutate(data))}>
                <Row gutter={[16, 8]}>
                  <Col xs={24} md={12}>
                    <Controller
                      control={profileForm.control}
                      name="fullName"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>Ho va ten</Text>
                          <Input {...field} size="large" status={fieldState.error ? 'error' : ''} />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>

                  <Col xs={24} md={12}>
                    <div className="profile-form-item">
                      <Text strong>Email</Text>
                      <Input value={profile?.email ?? ''} size="large" disabled />
                    </div>
                  </Col>

                  <Col xs={24} md={12}>
                    <Controller
                      control={profileForm.control}
                      name="phone"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>So dien thoai</Text>
                          <Input
                            {...field}
                            size="large"
                            placeholder="Chua cap nhat"
                            status={fieldState.error ? 'error' : ''}
                            className={!field.value ? 'profile-muted-placeholder' : undefined}
                          />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>
                </Row>

                <Button
                  htmlType="submit"
                  type="primary"
                  icon={<SaveOutlined />}
                  loading={updateProfileMutation.isPending}
                  style={{ marginTop: 20 }}
                >
                  Luu thay doi
                </Button>
              </form>
            </Card>
          ) : (
            <Card title="Bao mat & Mat khau" style={{ borderRadius: 12 }}>
              <form onSubmit={passwordForm.handleSubmit((data) => changePasswordMutation.mutate(data))}>
                <Row gutter={[16, 8]}>
                  <Col xs={24} md={12}>
                    <Controller
                      control={passwordForm.control}
                      name="currentPassword"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>Mat khau cu</Text>
                          <Input.Password {...field} size="large" status={fieldState.error ? 'error' : ''} />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>

                  <Col xs={24} md={12}>
                    <Controller
                      control={passwordForm.control}
                      name="newPassword"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>Mat khau moi</Text>
                          <Input.Password {...field} size="large" status={fieldState.error ? 'error' : ''} />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>

                  <Col xs={24} md={12}>
                    <Controller
                      control={passwordForm.control}
                      name="confirmPassword"
                      render={({ field, fieldState }) => (
                        <div className="profile-form-item">
                          <Text strong>Xac nhan mat khau moi</Text>
                          <Input.Password {...field} size="large" status={fieldState.error ? 'error' : ''} />
                          {fieldState.error && <Text type="danger">{fieldState.error.message}</Text>}
                        </div>
                      )}
                    />
                  </Col>
                </Row>

                <Button
                  htmlType="submit"
                  type="primary"
                  icon={<LockOutlined />}
                  loading={changePasswordMutation.isPending}
                  style={{ marginTop: 20 }}
                >
                  Doi mat khau
                </Button>
              </form>
            </Card>
          )}
        </Col>
      </Row>
    </div>
  )
}
