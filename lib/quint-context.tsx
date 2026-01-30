'use client'

import { createContext, useContext, useState, useCallback, ReactNode } from 'react'

export interface QuintPageContext {
  page?: string
  // Filters
  filters?: Record<string, string>
  // Selected items
  selectedTaskId?: string
  selectedTaskTitle?: string
  selectedProjectId?: string
  selectedProjectName?: string
  selectedEpicId?: string
  // View state
  viewMode?: string
  // Any extra info pages want to expose
  extra?: Record<string, string>
}

interface QuintContextValue {
  pageContext: QuintPageContext
  setPageContext: (ctx: QuintPageContext) => void
  updatePageContext: (partial: Partial<QuintPageContext>) => void
  isOpen: boolean
  setIsOpen: (open: boolean) => void
}

const QuintContext = createContext<QuintContextValue>({
  pageContext: {},
  setPageContext: () => {},
  updatePageContext: () => {},
  isOpen: true,
  setIsOpen: () => {},
})

export function QuintContextProvider({ children }: { children: ReactNode }) {
  const [pageContext, setPageContext] = useState<QuintPageContext>({})
  const [isOpen, setIsOpen] = useState(true)

  const updatePageContext = useCallback((partial: Partial<QuintPageContext>) => {
    setPageContext((prev) => ({ ...prev, ...partial }))
  }, [])

  return (
    <QuintContext.Provider value={{ pageContext, setPageContext, updatePageContext, isOpen, setIsOpen }}>
      {children}
    </QuintContext.Provider>
  )
}

export function useQuintContext() {
  return useContext(QuintContext)
}
