import { AdminBenchmarksPage } from '@/features/admin/benchmarks-page'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Benchmarks' }

export default function AdminBenchmarksRoute() {
  return <AdminBenchmarksPage />
}
