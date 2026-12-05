'use client'

import { getPaddleClient } from '@/lib/paddle'
import { useEffect } from 'react'

export function PaymentLinkCheckout() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    if (params.has('_ptxn')) void getPaddleClient()
  }, [])

  return null
}
