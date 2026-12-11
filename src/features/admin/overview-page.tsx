'use client'

import { SectionCard, SectionHeading } from '@/components/shared/section-card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { AccountPageHeader } from '@/features/account/components/account-page-header'
import { adminRequest } from '@/features/admin/admin-layout'
import { $api } from '@/lib/api/client'
import { formatDate, formatInteger } from '@/lib/format'
import Link from 'next/link'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

const usageChartConfig = {
  minutes: { label: 'Cloud minutes', color: 'var(--chart-1)' },
} satisfies ChartConfig

const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

function Stat(props: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-muted-foreground text-sm">{props.label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">
        {formatInteger(props.value)}
      </dd>
    </div>
  )
}

function StatGroup(props: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 px-(--x-padding) md:grid-cols-[140px_1fr]">
      <h2 className="text-sm font-medium md:pt-1">{props.title}</h2>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {props.children}
      </dl>
    </div>
  )
}

export function AdminOverviewPage() {
  const overview = $api.useQuery('get', '/v1/admin/overview', adminRequest).data

  if (!overview) return null

  const release = overview.latestRelease

  return (
    <AccountPageHeader
      id="overview"
      title="Overview"
      description={
        release ? (
          <>
            Latest release{' '}
            <Link href="/admin/releases" className="text-foreground underline">
              {release.version}
            </Link>
            , published {formatDate(release.publishedAt)}
          </>
        ) : (
          'No releases saved yet'
        )
      }
    >
      <SectionCard className="divide-y pb-4 sm:pb-6 [&>*:not(:first-child)]:pt-6 [&>*:not(:last-child)]:pb-6">
        <StatGroup title="Users">
          <Stat label="Total" value={overview.users.total} />
          <Stat label="Verified" value={overview.users.verified} />
          <Stat label="New, last 7 days" value={overview.users.newLast7Days} />
          <Stat
            label="New, last 30 days"
            value={overview.users.newLast30Days}
          />
        </StatGroup>

        <StatGroup title="Subscriptions">
          <Stat label="Pro" value={overview.subscriptions.pro} />
          <Stat label="Max" value={overview.subscriptions.max} />
          <Stat label="Trialing" value={overview.subscriptions.trialing} />
          <Stat label="Past due" value={overview.subscriptions.pastDue} />
        </StatGroup>

        <StatGroup title="Desktop">
          <Stat
            label="Signed-in devices"
            value={overview.desktop.activeSessions}
          />
          <Stat
            label="Active, last 7 days"
            value={overview.desktop.seenLast7Days}
          />
        </StatGroup>
      </SectionCard>

      <SectionCard className="pb-4 sm:pb-6">
        <SectionHeading
          title="Cloud usage"
          description="Transcription minutes per day, last 30 days (UTC)"
        />
        <div className="px-(--x-padding)">
          <ChartContainer
            config={usageChartConfig}
            className="aspect-auto h-64 w-full"
          >
            <BarChart
              data={overview.usageByDay.map((day) => ({
                date: day.date,
                minutes: Math.round(day.cloudSeconds / 60),
                requests: day.requests,
              }))}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tickFormatter={(date: string) =>
                  shortDateFormatter.format(new Date(date))
                }
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={40}
                allowDecimals={false}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(date: string) =>
                      shortDateFormatter.format(new Date(date))
                    }
                  />
                }
              />
              <Bar
                dataKey="minutes"
                fill="var(--color-minutes)"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </div>
      </SectionCard>
    </AccountPageHeader>
  )
}
