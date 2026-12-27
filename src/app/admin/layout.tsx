import { AdminLayout } from '@/features/admin/admin-layout'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { template: '%s | OiPer Admin', default: 'Admin' },
  robots: { index: false, follow: false },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminLayout>{children}</AdminLayout>
}
