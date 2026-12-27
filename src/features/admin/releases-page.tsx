'use client'

import { SectionCard } from '@/components/shared/section-card'
import { Skeleton } from '@/components/ui/skeleton'
import { AccountPageHeader } from '@/features/account/components/account-page-header'
import { adminRequest } from '@/features/admin/admin-layout'
import { ReleaseNotes } from '@/features/changelog/release-notes'
import { $api } from '@/lib/api/client'
import { formatDate } from '@/lib/format'
import { ChevronRight, ExternalLink } from 'lucide-react'

export function AdminReleasesPage() {
  const releasesQuery = $api.useQuery('get', '/v1/admin/releases', adminRequest)

  return (
    <AccountPageHeader
      id="releases"
      title="Releases"
      description="Every desktop release saved by the release workflow"
    >
      {releasesQuery.isPending && <Skeleton className="h-64 w-full" />}

      {releasesQuery.error && (
        <p className="text-destructive text-sm">Couldn&apos;t load releases</p>
      )}

      {releasesQuery.data?.length === 0 && (
        <p className="text-muted-foreground text-sm">No releases saved yet</p>
      )}

      {releasesQuery.data && releasesQuery.data.length > 0 && (
        <SectionCard className="gap-0 divide-y py-0 sm:py-0">
          {releasesQuery.data.map((release) => (
            <details key={release.id} className="group">
              <summary className="hover:bg-accent/50 flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-(--x-padding) py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-90" />
                <span className="font-medium whitespace-nowrap">
                  {release.version}
                </span>
                {release.prerelease && (
                  <span className="text-muted-foreground text-sm whitespace-nowrap">
                    Pre-release
                  </span>
                )}
                <span className="text-muted-foreground ml-auto text-sm whitespace-nowrap">
                  {formatDate(release.publishedAt)}
                </span>
              </summary>

              <div className="grid gap-4 px-(--x-padding) pt-1 pb-5 sm:pl-[calc(var(--x-padding)+1.75rem)]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  {release.name && (
                    <span className="font-medium">{release.name}</span>
                  )}
                  <a
                    href={release.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    View on GitHub
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>

                {release.notes.trim() ? (
                  <div className="prose max-w-none text-sm [&>*:first-child]:mt-0">
                    <ReleaseNotes notes={release.notes} />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">No notes</p>
                )}
              </div>
            </details>
          ))}
        </SectionCard>
      )}
    </AccountPageHeader>
  )
}
