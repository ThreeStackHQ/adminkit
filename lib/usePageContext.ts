'use client'

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useQuintContext, QuintPageContext } from '@/lib/quint-context'

/**
 * Automatically publishes page-level context to Quint.
 * Call this in any page component to expose its state.
 * 
 * Basic usage (auto-detects page + URL params):
 *   usePageContext()
 * 
 * Rich usage (expose page-specific state):
 *   usePageContext({
 *     selectedProjectName: project.name,
 *     filters: { status: 'active', unit: 'CodeVier' },
 *   })
 */
export function usePageContext(extra?: Partial<QuintPageContext>, deps?: any[]) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { setPageContext } = useQuintContext()

  useEffect(() => {
    // Build filters from URL search params
    const urlFilters: Record<string, string> = {}
    searchParams.forEach((value, key) => {
      urlFilters[key] = value
    })

    // Full replace (not merge) — prevents stale state from previous pages
    setPageContext({
      page: pathname,
      filters: {
        ...urlFilters,
        ...extra?.filters,
      },
      ...extra,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams.toString(), ...(deps || [])])
}
