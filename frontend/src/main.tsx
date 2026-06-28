import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App, ConfigProvider, theme } from 'antd'
import viVN from 'antd/locale/vi_VN'
import { router } from './router'
import { brand } from './config/brand'
import { useThemeStore } from './store/themeStore'
import './style.css'

const favicon = document.querySelector<HTMLLinkElement>("link[rel='icon']")
if (favicon) favicon.href = brand.faviconSrc

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
})

function ThemeApp() {
  const { isDark, primaryColor } = useThemeStore()

  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }, [isDark])

  return (
    <ConfigProvider
      locale={viVN}
      theme={{
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: primaryColor,
          borderRadius: 8,
          colorSuccess:  '#10b981',
          colorWarning:  '#f59e0b',
          colorError:    '#ef4444',
          colorBgLayout: isDark ? '#07111f' : '#f8fafc',
          colorBgContainer: isDark ? '#0f1b2d' : '#ffffff',
          colorBgBase: isDark ? '#07111f' : '#ffffff',
          colorBorder: isDark ? '#243247' : '#d9d9d9',
          colorBorderSecondary: isDark ? '#1f2a3a' : '#f0f0f0',
          colorText: isDark ? '#dbeafe' : '#0f172a',
          colorTextSecondary: isDark ? '#94a3b8' : '#64748b',
          fontFamily: "'Inter', system-ui, 'Segoe UI', Roboto, sans-serif",
          fontSize: 14,
        },
      }}
    >
      <App>
        <RouterProvider router={router} />
      </App>
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeApp />
    </QueryClientProvider>
  </React.StrictMode>
)
