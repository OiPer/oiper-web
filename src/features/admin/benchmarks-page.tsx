'use client'

import { SectionCard, SectionHeading } from '@/components/shared/section-card'
import { ClientDataTable } from '@/components/shared/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { AccountPageHeader } from '@/features/account/components/account-page-header'
import { adminRequest } from '@/features/admin/admin-layout'
import { useAccountMutation } from '@/features/auth/web-session'
import { useIsMobile } from '@/hooks/use-mobile'
import { $api } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { env } from '@/lib/env'
import { formatDateTime } from '@/lib/format'
import { useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'

type BenchmarkRun = components['schemas']['BenchmarkRun']

const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
})

const shortDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
})

function uniqueInOrder(values: string[]) {
  return [...new Set(values)]
}

function formatChange(value: number, previous: number | undefined) {
  if (previous === undefined || previous === 0) return null

  const percent = ((value - previous) / Math.abs(previous)) * 100
  if (Math.abs(percent) < 0.05) return null

  return `${percent > 0 ? '+' : ''}${numberFormatter.format(percent)}%`
}

function UploadExample() {
  return (
    <pre className="bg-muted overflow-x-auto rounded-lg p-4 text-xs leading-relaxed">
      {`curl -X POST ${env.SERVER_URL}/v1/internal/benchmarks \\
  -H "authorization: Bearer $OIPER_BENCHMARKS_TOKEN" \\
  -H "content-type: application/json" \\
  -d '{"suite": "gateway-latency", "label": "v1.6.0",
       "ranAt": "2026-12-10T09:00:00.000Z", "metadata": {},
       "results": [{"scenario": "standard 5s", "metrics": {"totalMs": 512}}]}'`}
    </pre>
  )
}

type ScenarioRow = BenchmarkRun['results'][number] & {
  previous: Record<string, number> | undefined
}

function LatestRunTable(props: {
  latest: BenchmarkRun
  previous: BenchmarkRun | undefined
  metrics: string[]
}) {
  const rows: ScenarioRow[] = props.latest.results.map((result) => ({
    ...result,
    previous: props.previous?.results.find(
      (candidate) => candidate.scenario === result.scenario
    )?.metrics,
  }))

  const columns: ColumnDef<ScenarioRow>[] = [
    {
      accessorKey: 'scenario',
      header: 'Scenario',
      meta: {
        header: 'scenario',
        className: 'font-medium',
      },
    },
    ...props.metrics.map(
      (metric): ColumnDef<ScenarioRow> => ({
        id: metric,
        accessorFn: (row) => row.metrics[metric] ?? null,
        header: metric,
        enableGlobalFilter: false,
        meta: {
          header: metric,
          className: 'text-right tabular-nums',
        },
        cell: ({ row }) => {
          const value = row.original.metrics[metric]
          if (value === undefined) return '—'

          const change = formatChange(value, row.original.previous?.[metric])

          return (
            <>
              {numberFormatter.format(value)}
              {change && (
                <span className="text-muted-foreground ml-2 text-xs">
                  {change}
                </span>
              )}
            </>
          )
        },
      })
    ),
  ]

  return (
    <ClientDataTable
      columns={columns}
      data={rows}
      toolbarClassName="pt-0"
      searchInputClassName="sm:max-w-72"
      paginationClassName="pb-0"
      tableWrapperClassName="bg-card overflow-hidden rounded-xl"
    />
  )
}

function RunRow(props: { run: BenchmarkRun }) {
  const queryClient = useQueryClient()
  const deleteMutation = useAccountMutation(
    'delete',
    '/v1/admin/benchmarks/runs/{id}'
  )

  async function handleDelete() {
    try {
      await deleteMutation.mutateAsync({
        params: { path: { id: props.run.id } },
      })
      toast.success('Run deleted')
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['get', '/v1/admin/benchmarks/suites'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['get', '/v1/admin/benchmarks/suites/{suite}/runs'],
        }),
      ])
    } catch {
      toast.error("Couldn't delete the run")
    }
  }

  return (
    <details className="group">
      <summary className="hover:bg-accent/50 flex cursor-pointer list-none items-center gap-3 px-(--x-padding) py-3 text-sm [&::-webkit-details-marker]:hidden">
        <ChevronRight className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-90" />
        <span className="font-medium">{formatDateTime(props.run.ranAt)}</span>
        {props.run.label && (
          <span className="text-muted-foreground truncate">
            {props.run.label}
          </span>
        )}
        <span className="text-muted-foreground ml-auto whitespace-nowrap">
          {props.run.results.length} scenarios
        </span>
      </summary>

      <div className="grid gap-4 px-(--x-padding) pt-1 pb-5 sm:pl-[calc(var(--x-padding)+1.75rem)]">
        <pre className="bg-muted max-h-72 overflow-auto rounded-lg p-4 text-xs">
          {JSON.stringify(props.run.metadata, null, 2)}
        </pre>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" className="w-fit">
              Delete run
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this run?</AlertDialogTitle>
              <AlertDialogDescription>
                The run from {formatDateTime(props.run.ranAt)} will be removed
                from the charts for good.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={handleDelete}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </details>
  )
}

function SuiteRuns(props: { suite: string; suitePicker: React.ReactNode }) {
  const runsQuery = $api.useQuery(
    'get',
    '/v1/admin/benchmarks/suites/{suite}/runs',
    { ...adminRequest, params: { path: { suite: props.suite } } }
  )
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null)
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null)
  const isMobile = useIsMobile()

  if (runsQuery.isPending) {
    return (
      <>
        {props.suitePicker}
        <Skeleton className="h-96 w-full" />
      </>
    )
  }

  if (runsQuery.error) {
    return (
      <>
        {props.suitePicker}
        <p className="text-destructive text-sm">Couldn&apos;t load the runs</p>
      </>
    )
  }

  const runs = runsQuery.data
  const latest = runs[0]

  if (!latest) {
    return (
      <>
        {props.suitePicker}
        <p className="text-muted-foreground text-sm">No runs yet</p>
      </>
    )
  }

  const metrics = uniqueInOrder(
    runs.flatMap((run) =>
      run.results.flatMap((result) => Object.keys(result.metrics))
    )
  )
  const scenarios = uniqueInOrder(
    runs.flatMap((run) => run.results.map((result) => result.scenario))
  )
  const metric =
    selectedMetric && metrics.includes(selectedMetric)
      ? selectedMetric
      : metrics[0]
  const scenario =
    selectedScenario && scenarios.includes(selectedScenario)
      ? selectedScenario
      : scenarios[0]

  const trend = runs.toReversed().map((run) => ({
    ranAt: run.ranAt,
    value:
      run.results.find((result) => result.scenario === scenario)?.metrics[
        metric
      ] ?? null,
  }))

  const latestValues = latest.results.flatMap((result) =>
    result.metrics[metric] === undefined
      ? []
      : [{ scenario: result.scenario, value: result.metrics[metric] }]
  )

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {props.suitePicker}
        <div className="grid gap-1.5">
          <Label htmlFor="benchmark-metric">Metric</Label>
          <Select value={metric} onValueChange={setSelectedMetric}>
            <SelectTrigger id="benchmark-metric" className="min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {metrics.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <SectionCard className="pb-4 sm:pb-6">
        <SectionHeading
          title="Latest run"
          description={`${metric} per scenario, ${formatDateTime(latest.ranAt)}${latest.label ? `, ${latest.label}` : ''}`}
        />
        <div className="px-(--x-padding)">
          <ChartContainer
            config={{ value: { label: metric, color: 'var(--chart-1)' } }}
            className="aspect-auto w-full"
            style={{ height: latestValues.length * (isMobile ? 40 : 28) + 40 }}
          >
            <BarChart data={latestValues} layout="vertical">
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => numberFormatter.format(value)}
              />
              <YAxis
                type="category"
                dataKey="scenario"
                tickLine={false}
                axisLine={false}
                width={isMobile ? 140 : 320}
                interval={0}
                tickFormatter={(value: string) =>
                  isMobile && value.length > 22
                    ? `${value.slice(0, 21)}…`
                    : value
                }
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="value"
                fill="var(--color-value)"
                radius={[0, 3, 3, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </div>
      </SectionCard>

      <SectionCard className="pb-4 sm:pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            title="Trend"
            description={`${metric} across the last ${runs.length === 1 ? 'run' : `${runs.length} runs`}`}
          />
          <div className="grid gap-1.5 px-(--x-padding)">
            <Label htmlFor="benchmark-scenario">Scenario</Label>
            <Select value={scenario} onValueChange={setSelectedScenario}>
              <SelectTrigger
                id="benchmark-scenario"
                size="sm"
                className="max-w-72"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scenarios.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="px-(--x-padding)">
          <ChartContainer
            config={{ value: { label: metric, color: 'var(--chart-1)' } }}
            className="aspect-auto h-72 w-full"
          >
            <LineChart data={trend}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="ranAt"
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tickFormatter={(ranAt: string) =>
                  shortDateFormatter.format(new Date(ranAt))
                }
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                domain={['auto', 'auto']}
                tickFormatter={(value: number) => numberFormatter.format(value)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(ranAt: string) => formatDateTime(ranAt)}
                  />
                }
              />
              <Line
                dataKey="value"
                type="monotone"
                stroke="var(--color-value)"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </div>
      </SectionCard>

      <div className="grid gap-4">
        <div className="grid gap-0.5">
          <h2 className="text-base font-medium">All metrics</h2>
          <p className="text-muted-foreground text-sm">
            {runs[1]
              ? 'Latest run, with the change since the previous run'
              : 'Latest run'}
          </p>
        </div>
        <LatestRunTable latest={latest} previous={runs[1]} metrics={metrics} />
      </div>

      <SectionCard className="gap-0 py-0 sm:py-0">
        <div className="py-4 sm:py-6">
          <SectionHeading
            title="Runs"
            description="Open a run to see its details or delete it"
          />
        </div>
        <div className="divide-y border-t">
          {runs.map((run) => (
            <RunRow key={run.id} run={run} />
          ))}
        </div>
      </SectionCard>
    </>
  )
}

export function AdminBenchmarksPage() {
  const suitesQuery = $api.useQuery(
    'get',
    '/v1/admin/benchmarks/suites',
    adminRequest
  )
  const [selectedSuite, setSelectedSuite] = useState<string | null>(null)

  const suites = suitesQuery.data ?? []
  const suite =
    suites.find((candidate) => candidate.suite === selectedSuite)?.suite ??
    suites[0]?.suite

  return (
    <AccountPageHeader
      id="benchmarks"
      title="Benchmarks"
      description="Uploaded benchmark runs, grouped by suite"
    >
      {suitesQuery.isPending && <Skeleton className="h-96 w-full" />}

      {suitesQuery.error && (
        <p className="text-destructive text-sm">
          Couldn&apos;t load benchmarks
        </p>
      )}

      {suitesQuery.data && !suite && (
        <SectionCard className="pb-4 sm:pb-6">
          <SectionHeading
            title="No benchmarks yet"
            description="Upload a run with an API token that can upload benchmarks"
          />
          <div className="px-(--x-padding)">
            <UploadExample />
          </div>
        </SectionCard>
      )}

      {suite && (
        <SuiteRuns
          key={suite}
          suite={suite}
          suitePicker={
            <div className="grid gap-1.5">
              <Label htmlFor="benchmark-suite">Suite</Label>
              <Select value={suite} onValueChange={setSelectedSuite}>
                <SelectTrigger id="benchmark-suite" className="min-w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {suites.map((option) => (
                    <SelectItem key={option.suite} value={option.suite}>
                      {option.suite} ({option.runCount}{' '}
                      {option.runCount === 1 ? 'run' : 'runs'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
        />
      )}
    </AccountPageHeader>
  )
}
