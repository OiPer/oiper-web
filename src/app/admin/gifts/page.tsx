import { AdminGiftsPage } from '@/features/admin/gifts-page'
import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Gifts' }

export default function AdminGiftsRoute() {
  return <AdminGiftsPage />
}
