import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ThemeState {
  isDark: boolean
  primaryColor: string
  toggleDark: () => void
  setPrimaryColor: (color: string) => void
}

export const useThemeStore = create<ThemeState>()(
  persist(
    set => ({
      isDark: false,
      primaryColor: '#1677ff',
      toggleDark: () => set(state => ({ isDark: !state.isDark })),
      setPrimaryColor: (color) => set({ primaryColor: color }),
    }),
    { name: 'biz-theme' }
  )
)
