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
      primaryColor: '#0ea5e9',
      toggleDark: () => set(state => ({ isDark: !state.isDark })),
      setPrimaryColor: (color) => set({ primaryColor: color }),
    }),
    {
      name: 'biz-theme',
      version: 2, // reset stored dark mode state
      migrate: (state) => ({ ...(state as ThemeState), isDark: false }),
    }
  )
)
