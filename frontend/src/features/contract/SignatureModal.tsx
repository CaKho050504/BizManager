import { useRef, useState, useEffect, useCallback } from 'react'
import {
  Button, DatePicker, Form, Input, Modal, Space, Tabs,
  Typography, Upload, message,
} from 'antd'
import {
  ClearOutlined, EditOutlined, SaveOutlined, UploadOutlined,
} from '@ant-design/icons'
import type { UploadProps } from 'antd'
import dayjs from 'dayjs'

const { Text } = Typography

interface Props {
  open: boolean
  contractCode: string
  defaultSignedBy?: string
  onClose: () => void
  onSave: (data: { base64Image: string; signedBy: string; signedDate: string }) => void
  loading?: boolean
}

export default function SignatureModal({ open, contractCode, defaultSignedBy, onClose, onSave, loading }: Props) {
  const canvasRef   = useRef<HTMLCanvasElement>(null)
  const isDrawing   = useRef(false)
  const lastPos     = useRef<{ x: number; y: number } | null>(null)
  const [hasDrawn, setHasDrawn]     = useState(false)
  const [uploadedImg, setUploadedImg] = useState<string | null>(null)
  const [activeTab, setActiveTab]   = useState<'draw' | 'upload'>('draw')
  const [form]                      = Form.useForm()

  // ── Canvas helpers ───────────────────────────────────────────────────────

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#1677ff'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    setHasDrawn(false)
  }, [])

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        signedBy:   defaultSignedBy ?? '',
        signedDate: dayjs(),
      })
      setTimeout(initCanvas, 50)
    }
  }, [open, defaultSignedBy, form, initCanvas])

  function getPos(e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width  / rect.width
    const scaleY = canvas.height / rect.height
    if ('touches' in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top)  * scaleY,
      }
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top)  * scaleY,
    }
  }

  function startDraw(e: React.MouseEvent | React.TouchEvent) {
    const canvas = canvasRef.current
    if (!canvas) return
    isDrawing.current = true
    lastPos.current = getPos(e, canvas)
  }

  function draw(e: React.MouseEvent | React.TouchEvent) {
    if (!isDrawing.current) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !lastPos.current) return

    e.preventDefault()
    const pos = getPos(e, canvas)
    ctx.beginPath()
    ctx.moveTo(lastPos.current.x, lastPos.current.y)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    lastPos.current = pos
    setHasDrawn(true)
  }

  function stopDraw() {
    isDrawing.current = false
    lastPos.current = null
  }

  // ── Upload helpers ────────────────────────────────────────────────────────

  const uploadProps: UploadProps = {
    accept: 'image/*',
    maxCount: 1,
    showUploadList: false,
    beforeUpload: file => {
      const reader = new FileReader()
      reader.onload = e => {
        setUploadedImg(e.target?.result as string)
      }
      reader.readAsDataURL(file)
      return false
    },
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  function handleSubmit() {
    form.validateFields().then(values => {
      let base64Image: string | null = null

      if (activeTab === 'draw') {
        if (!hasDrawn) { message.warning('Vui lòng ký tên trước'); return }
        base64Image = canvasRef.current?.toDataURL('image/png') ?? null
      } else {
        if (!uploadedImg) { message.warning('Vui lòng upload ảnh chữ ký'); return }
        base64Image = uploadedImg
      }

      if (!base64Image) return

      onSave({
        base64Image,
        signedBy:   values.signedBy,
        signedDate: (values.signedDate as dayjs.Dayjs).toISOString(),
      })
    })
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={<><EditOutlined style={{ marginRight: 8, color: '#1677ff' }} />Chữ ký — {contractCode}</>}
      footer={
        <Space>
          <Button onClick={onClose}>Hủy</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={loading} onClick={handleSubmit}>
            Xác nhận chữ ký
          </Button>
        </Space>
      }
      width={560}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
        <div style={{ display: 'flex', gap: 12 }}>
          <Form.Item label="Người ký" name="signedBy" style={{ flex: 1, marginBottom: 12 }}
            rules={[{ required: true, message: 'Nhập tên người ký' }]}>
            <Input placeholder="Họ và tên người ký" />
          </Form.Item>
          <Form.Item label="Ngày ký" name="signedDate" style={{ flex: 1, marginBottom: 12 }}
            rules={[{ required: true }]}>
            <DatePicker format="DD/MM/YYYY" style={{ width: '100%' }} />
          </Form.Item>
        </div>
      </Form>

      <Tabs
        activeKey={activeTab}
        onChange={v => setActiveTab(v as 'draw' | 'upload')}
        items={[
          {
            key: 'draw',
            label: 'Vẽ chữ ký',
            children: (
              <div>
                <div style={{
                  border: '1.5px dashed #d9d9d9',
                  borderRadius: 8,
                  background: '#fafafa',
                  overflow: 'hidden',
                  touchAction: 'none',
                }}>
                  <canvas
                    ref={canvasRef}
                    width={496}
                    height={180}
                    style={{ display: 'block', width: '100%', cursor: 'crosshair' }}
                    onMouseDown={startDraw}
                    onMouseMove={draw}
                    onMouseUp={stopDraw}
                    onMouseLeave={stopDraw}
                    onTouchStart={startDraw}
                    onTouchMove={draw}
                    onTouchEnd={stopDraw}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Dùng chuột hoặc ngón tay để ký
                  </Text>
                  <Button size="small" icon={<ClearOutlined />} onClick={initCanvas}>
                    Xóa
                  </Button>
                </div>
              </div>
            ),
          },
          {
            key: 'upload',
            label: 'Upload ảnh',
            children: (
              <div style={{ textAlign: 'center' }}>
                <Upload {...uploadProps}>
                  <Button icon={<UploadOutlined />}>Chọn ảnh chữ ký (PNG / JPG)</Button>
                </Upload>
                {uploadedImg && (
                  <div style={{ marginTop: 12 }}>
                    <img
                      src={uploadedImg}
                      alt="Chữ ký"
                      style={{
                        maxWidth: '100%',
                        maxHeight: 180,
                        border: '1px solid #f0f0f0',
                        borderRadius: 8,
                        objectFit: 'contain',
                        background: '#fafafa',
                        padding: 8,
                      }}
                    />
                    <div style={{ marginTop: 6 }}>
                      <Button size="small" danger onClick={() => setUploadedImg(null)}>Xóa ảnh</Button>
                    </div>
                  </div>
                )}
                {!uploadedImg && (
                  <div style={{
                    marginTop: 12, padding: '28px 0',
                    border: '1.5px dashed #d9d9d9', borderRadius: 8,
                    color: '#bfbfbf', fontSize: 13,
                  }}>
                    Chưa có ảnh chữ ký
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </Modal>
  )
}
