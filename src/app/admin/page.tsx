import { AdminOverviewPage } from '@/features/admin/overview-page'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Overview' }

export default function AdminOverviewRoute() {
  return <AdminOverviewPage />
}
