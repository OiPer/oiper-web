import { AdminReleasesPage } from '@/features/admin/releases-page'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Releases' }

export default function AdminReleasesRoute() {
  return <AdminReleasesPage />
}
