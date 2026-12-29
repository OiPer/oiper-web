import { AdminTokensPage } from '@/features/admin/tokens-page'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'API tokens' }

export default function AdminTokensRoute() {
  return <AdminTokensPage />
}
