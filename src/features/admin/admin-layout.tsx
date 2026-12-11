'use client'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Wrapper } from '@/components/wrapper'
import { Header } from '@/features/account/components/layout/header'
import { useAuth } from '@/features/auth/auth-context'
import { buildAuthUrl } from '@/features/auth/auth-form-utils'
import { $api } from '@/lib/api/client'
import { isAppErrorEnvelope } from '@/lib/api/error'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'

export const adminRequest = { cache: 'no-store' } as const

const ADMIN_NAV = [
  { label: 'Overview', href: '/admin' },
  { label: 'Releases', href: '/admin/releases' },
  { label: 'Benchmarks', href: '/admin/benchmarks' },
  { label: 'Gifts', href: '/admin/gifts' },
  { label: 'API tokens', href: '/admin/tokens' },
] as const

export function AdminLayout({ children }: React.PropsWithChildren) {
  const { currentUser, isLoading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  const overviewQuery = $api.useQuery(
    'get',
    '/v1/admin/overview',
    adminRequest,
    { enabled: currentUser != null, retry: false }
  )

  useEffect(() => {
    if (isLoading || currentUser) return

    router.replace(buildAuthUrl('signin', { callbackUrl: pathname }))
  }, [currentUser, isLoading, pathname, router])

  if (isLoading || !currentUser || overviewQuery.isPending) {
    return (
      <div className="bg-background flex min-h-screen justify-center pt-[28vh]">
        <Spinner className="text-muted-foreground size-5" />
      </div>
    )
  }

  if (overviewQuery.error) {
    const isForbidden =
      isAppErrorEnvelope(overviewQuery.error) &&
      overviewQuery.error.error.code === 'CORE_FORBIDDEN'

    return (
      <div className="bg-background flex min-h-screen flex-col items-center gap-4 pt-[28vh] text-center">
        <p className="text-sm">
          {isForbidden
            ? "This page isn't available for your account."
            : "Couldn't load the admin panel."}
        </p>
        {isForbidden ? (
          <Button variant="outline" size="sm" asChild>
            <Link href="/account/settings">Go to your account</Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => overviewQuery.refetch()}
          >
            Try again
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="bg-background flex min-h-screen w-full flex-col">
      <Header />

      <Wrapper className="pt-6 pb-12 max-md:pt-3">
        <div className="grid w-full items-start gap-x-6 gap-y-6 md:grid-cols-[180px_1fr] lg:grid-cols-[220px_1fr]">
          <nav className="text-muted-foreground flex [scrollbar-width:none] gap-1 overflow-x-auto text-sm md:sticky md:top-22 md:mt-2 md:grid">
            {ADMIN_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'hover:bg-accent shrink-0 rounded-sm p-2.5 transition-colors duration-150',
                  pathname === item.href && 'text-foreground font-medium'
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <main className="min-w-0">{children}</main>
        </div>
      </Wrapper>
    </div>
  )
}
