import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface ProjectItem {
  id: number
  name: string
  domain?: string
  status?: string | number
}

interface ProjectState {
  projects: ProjectItem[]
  currentProjectId: number | undefined
  setProjects: (projects: ProjectItem[]) => void
  switchProject: (id: number | undefined) => void
  currentProject: () => ProjectItem | undefined
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: [],
      currentProjectId: undefined,
      setProjects: (projects) => {
        const savedId = get().currentProjectId
        const exists = projects.some(p => p.id === savedId)
        set({
          projects,
          currentProjectId: exists
            ? savedId
            : (projects.length > 0 ? projects[0].id : undefined),
        })
      },
      switchProject: (id) => set({ currentProjectId: id }),
      currentProject: () => {
        const { projects, currentProjectId } = get()
        return projects.find(p => p.id === currentProjectId)
      },
    }),
    {
      name: 'biz-project-store',
      partialize: (state) => ({ currentProjectId: state.currentProjectId }),
    }
  )
)
