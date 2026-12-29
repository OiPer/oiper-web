'use client'

import { Loading } from '@/components/shared/loading'
import { SectionCard } from '@/components/shared/section-card'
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
import { Calendar } from '@/components/ui/calendar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { AccountPageHeader } from '@/features/account/components/account-page-header'
import { adminRequest } from '@/features/admin/admin-layout'
import { useAccountMutation } from '@/features/auth/web-session'
import { $api } from '@/lib/api/client'
import { isAppErrorEnvelope } from '@/lib/api/error'
import type { components } from '@/lib/api/schema'
import { formatDate, formatInteger, planDisplayName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { CalendarIcon, Copy, Download, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

type AdminGift = components['schemas']['AdminGift']
type GiftState = AdminGift['state']
type Plan = AdminGift['plan']
type CreatedLink = components['schemas']['CreatedGiftLinks']['links'][number]

const STATE_LABELS: Record<GiftState, string> = {
  UNCLAIMED: 'Not claimed',
  FULL: 'All claimed',
  ACTIVE: 'In use',
  ENDED: 'Ended',
  EXPIRED: 'Expired',
  REVOKED: 'Cancelled',
}

const KIND_LABELS: Record<AdminGift['kind'], string> = {
  LINK: 'Link',
  SHARED_CLAIM: 'From a shared link',
  DIRECT: 'Given directly',
}

const MONTH_OPTIONS = Array.from({ length: 24 }, (_, index) => index + 1)

const ALL = 'all'

const giftsQueryKey = ['get', '/v1/admin/gifts'] as const

const dayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})

const claimDayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function describeGift(plan: Plan, months: number) {
  return `${planDisplayName(plan)} for ${months} month${months === 1 ? '' : 's'}`
}

function errorMessage(error: unknown, fallback: string) {
  if (!isAppErrorEnvelope(error)) return fallback

  const details = error.error.details as {
    fieldErrors?: Record<string, string[]>
  } | null

  return (
    Object.values(details?.fieldErrors ?? {}).flat()[0] ?? error.error.message
  )
}

function formatClaimDay(value: string) {
  return claimDayFormatter.format(new Date(value)).replace(/,/g, '')
}

function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)

  return next
}

function defaultClaimBy() {
  const date = new Date()
  date.setFullYear(date.getFullYear() + 1)

  return date
}

function stateDetail(gift: AdminGift) {
  if (gift.state === 'REVOKED' && gift.revokedAt) {
    return `on ${formatDate(gift.revokedAt)}`
  }

  if (gift.state === 'ACTIVE' && gift.endsAt) {
    return `until ${formatDate(gift.endsAt)}`
  }

  if (gift.state === 'ENDED' && gift.endsAt) {
    return `on ${formatDate(gift.endsAt)}`
  }

  if (gift.state === 'UNCLAIMED' && gift.claimBy) {
    return `usable until ${formatClaimDay(gift.claimBy)}`
  }

  if (gift.state === 'EXPIRED' && gift.claimBy) {
    return `on ${formatClaimDay(gift.claimBy)}`
  }

  return null
}

async function copyText(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(success)
  } catch {
    toast.error("Couldn't copy, select the text and copy it by hand")
  }
}

function downloadLinks(links: CreatedLink[], name: string) {
  const csv = [
    'id,code,link',
    ...links.map((link) => `${link.id},${link.code},${link.url}`),
  ]
  const url = URL.createObjectURL(
    new Blob([csv.join('\n')], { type: 'text/csv' })
  )

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${name}.csv`
  anchor.click()

  URL.revokeObjectURL(url)
}

function DatePicker(props: {
  id: string
  value: Date
  onChange: (date: Date) => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={props.id}
          type="button"
          variant="outline"
          className="w-full justify-between font-normal"
        >
          {dayFormatter.format(props.value).replace(/,/g, '')}
          <CalendarIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={props.value}
          defaultMonth={props.value}
          captionLayout="dropdown"
          startMonth={new Date()}
          endMonth={addDays(new Date(), 5 * 366)}
          disabled={{ before: addDays(new Date(), 1) }}
          onSelect={(date) => {
            if (!date) return

            props.onChange(date)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function CreatedLinks(props: {
  links: CreatedLink[]
  campaign: string
  onDone: () => void
}) {
  const urls = props.links.map((link) => link.url).join('\n')
  const single = props.links.length === 1

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {single ? 'Copy your link' : `Copy your ${props.links.length} links`}
        </DialogTitle>
        <DialogDescription>
          You won&apos;t be able to see {single ? 'it' : 'them'} again.
        </DialogDescription>
      </DialogHeader>

      {single ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <Input
              readOnly
              aria-label="Link"
              value={urls}
              className="font-mono text-xs"
              onFocus={(event) => event.target.select()}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Copy link"
              onClick={() => copyText(urls, 'Link copied')}
            >
              <Copy />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Input
              readOnly
              aria-label="Gift code"
              value={props.links[0].code}
              className="font-mono text-xs"
              onFocus={(event) => event.target.select()}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Copy gift code"
              onClick={() => copyText(props.links[0].code, 'Code copied')}
            >
              <Copy />
            </Button>
          </div>
        </div>
      ) : (
        <Textarea
          readOnly
          value={urls}
          className="max-h-64 font-mono text-xs"
          onFocus={(event) => event.target.select()}
        />
      )}

      <DialogFooter>
        {!single && (
          <>
            <Button
              variant="outline"
              onClick={() =>
                downloadLinks(props.links, props.campaign || 'gift-links')
              }
            >
              <Download />
              Download CSV
            </Button>
            <Button
              variant="outline"
              onClick={() => copyText(urls, 'Links copied')}
            >
              <Copy />
              Copy all
            </Button>
          </>
        )}
        <Button onClick={props.onDone}>Done</Button>
      </DialogFooter>
    </>
  )
}

function CreateGiftDialog(props: { campaigns: string[] }) {
  const queryClient = useQueryClient()
  const createMutation = useAccountMutation('post', '/v1/admin/gifts/links')
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(1)
  const [maxClaims, setMaxClaims] = useState(1)
  const [forEmail, setForEmail] = useState('')
  const [plan, setPlan] = useState<Plan>('PRO')
  const [months, setMonths] = useState(1)
  const [message, setMessage] = useState('')
  const [campaign, setCampaign] = useState('')
  const [claimBy, setClaimBy] = useState(defaultClaimBy)
  const [links, setLinks] = useState<CreatedLink[] | null>(null)

  const singlePerson = count === 1 && maxClaims === 1

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) return

    setCount(1)
    setMaxClaims(1)
    setForEmail('')
    setPlan('PRO')
    setMonths(1)
    setMessage('')
    setCampaign('')
    setClaimBy(defaultClaimBy())
    setLinks(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      const created = await createMutation.mutateAsync({
        body: {
          plan,
          months,
          count,
          maxClaims,
          forEmail: singlePerson && forEmail.trim() ? forEmail.trim() : null,
          message: message.trim() || null,
          campaign: campaign.trim() || null,
          claimBy: claimBy.toLocaleDateString('en-CA'),
        },
      })

      setLinks(created.links)
      await queryClient.invalidateQueries({ queryKey: giftsQueryKey })
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't create the gift"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus />
          Create gift
        </Button>
      </DialogTrigger>

      <DialogContent>
        {links ? (
          <CreatedLinks
            links={links}
            campaign={campaign.trim()}
            onDone={() => handleOpenChange(false)}
          />
        ) : (
          <form onSubmit={handleSubmit} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>Create gift</DialogTitle>
              <DialogDescription>
                One link per person, or one link many people can claim.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="gift-count">Links</Label>
                <Input
                  id="gift-count"
                  type="number"
                  required
                  min={1}
                  max={1000}
                  disabled={maxClaims > 1}
                  value={count}
                  onChange={(event) => setCount(Number(event.target.value))}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="gift-max-claims">People who can claim</Label>
                <Input
                  id="gift-max-claims"
                  type="number"
                  required
                  min={1}
                  max={100000}
                  disabled={count > 1}
                  value={maxClaims}
                  onChange={(event) => setMaxClaims(Number(event.target.value))}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="gift-plan">Plan</Label>
                <Select
                  value={plan}
                  onValueChange={(value) => setPlan(value as Plan)}
                >
                  <SelectTrigger id="gift-plan" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRO">Pro</SelectItem>
                    <SelectItem value="MAX">Max</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="gift-months">For how long</Label>
                <Select
                  value={String(months)}
                  onValueChange={(value) => setMonths(Number(value))}
                >
                  <SelectTrigger id="gift-months" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {MONTH_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {option} month{option === 1 ? '' : 's'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="gift-email">Only for this email</Label>
              <Input
                id="gift-email"
                type="email"
                placeholder={singlePerson ? 'Optional' : 'Only for one person'}
                disabled={!singlePerson}
                value={singlePerson ? forEmail : ''}
                onChange={(event) => setForEmail(event.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <div className="flex items-baseline justify-between">
                <Label htmlFor="gift-message">Message</Label>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {message.length}/280
                </span>
              </div>
              <Textarea
                id="gift-message"
                maxLength={280}
                placeholder="Optional, shown on the gift"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="gift-campaign">Campaign</Label>
                <Input
                  id="gift-campaign"
                  maxLength={64}
                  placeholder="Optional"
                  list="gift-campaigns"
                  value={campaign}
                  onChange={(event) => setCampaign(event.target.value)}
                />
                <datalist id="gift-campaigns">
                  {props.campaigns.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="gift-claim-by">Usable until</Label>
                <DatePicker
                  id="gift-claim-by"
                  value={claimBy}
                  onChange={setClaimBy}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                className="relative"
                disabled={createMutation.isPending}
              >
                <Loading loading={createMutation.isPending}>
                  {count === 1
                    ? 'Create gift'
                    : `Create ${formatInteger(count)} gifts`}
                </Loading>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function CancelGiftButton(props: { gift: AdminGift }) {
  const queryClient = useQueryClient()
  const revokeMutation = useAccountMutation(
    'post',
    '/v1/admin/gifts/{id}/revoke'
  )

  async function handleCancel() {
    try {
      await revokeMutation.mutateAsync({
        params: { path: { id: props.gift.id } },
      })
      toast.success('Gift cancelled')
      await queryClient.invalidateQueries({ queryKey: giftsQueryKey })
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't cancel the gift"))
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-md:px-2"
          aria-label="Cancel gift"
          disabled={revokeMutation.isPending}
        >
          <X className="md:hidden" />
          <span className="max-md:hidden">Cancel</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this gift?</AlertDialogTitle>
          <AlertDialogDescription>
            {props.gift.state === 'ACTIVE'
              ? `${props.gift.claimedByEmail} loses ${planDisplayName(props.gift.plan)} right away.`
              : 'The link stops working right away.'}{' '}
            This can&apos;t be undone.
            {props.gift.payingPlan &&
              ' They also pay for a plan. If that payment was set to start after the gift, its date does not move.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleCancel}>
            Cancel gift
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const columns: ColumnDef<AdminGift>[] = [
  {
    id: 'gift',
    accessorFn: (gift) =>
      `${describeGift(gift.plan, gift.months)} ${gift.message ?? ''}`,
    header: 'Gift',
    meta: { header: 'gift', className: 'min-w-40 whitespace-normal' },
    cell: ({ row }) => {
      const gift = row.original

      return (
        <div className="grid gap-0.5">
          <span className="font-medium">
            {describeGift(gift.plan, gift.months)}
          </span>
          <span className="text-muted-foreground text-xs">
            {KIND_LABELS[gift.kind]}, created {formatDate(gift.createdAt)}
          </span>
          {gift.message && (
            <span
              className="text-muted-foreground line-clamp-2 max-w-72 text-xs italic"
              title={gift.message}
            >
              “{gift.message}”
            </span>
          )}
        </div>
      )
    },
  },
  {
    id: 'person',
    accessorFn: (gift) => gift.claimedByEmail ?? gift.forEmail ?? '',
    header: 'Person',
    meta: {
      header: 'email',
      className: 'max-w-64 min-w-32 whitespace-normal wrap-anywhere',
    },
    cell: ({ row }) => {
      const gift = row.original

      if (gift.claimedByEmail) return gift.claimedByEmail

      if (gift.maxClaims > 1) {
        return (
          <span className="text-muted-foreground tabular-nums">
            {gift.claimCount.toLocaleString()} of{' '}
            {gift.maxClaims.toLocaleString()} claimed
          </span>
        )
      }

      return (
        <span className="text-muted-foreground">
          {gift.forEmail ? `Only ${gift.forEmail}` : 'Anyone with the link'}
        </span>
      )
    },
  },
  {
    id: 'campaign',
    accessorFn: (gift) => gift.campaign ?? '',
    header: 'Campaign',
    meta: { header: 'campaign', className: 'max-md:hidden' },
    cell: ({ row }) =>
      row.original.campaign ?? <span className="text-muted-foreground">—</span>,
  },
  {
    id: 'status',
    accessorFn: (gift) => STATE_LABELS[gift.state],
    header: 'Status',
    enableGlobalFilter: false,
    meta: { header: 'status', className: 'max-md:whitespace-normal' },
    cell: ({ row }) => {
      const gift = row.original
      const detail = stateDetail(gift)
      const live = gift.state === 'UNCLAIMED' || gift.state === 'ACTIVE'

      return (
        <div className={cn('grid gap-0.5', !live && 'text-muted-foreground')}>
          <span>{STATE_LABELS[gift.state]}</span>
          {detail && (
            <span className="text-muted-foreground text-xs">{detail}</span>
          )}
        </div>
      )
    },
  },
  {
    id: 'paying',
    accessorFn: (gift) => gift.payingPlan ?? '',
    header: 'Now paying',
    enableGlobalFilter: false,
    meta: { header: 'now paying', className: 'max-md:hidden' },
    cell: ({ row }) =>
      row.original.payingPlan ? (
        planDisplayName(row.original.payingPlan)
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: 'actions',
    header: '',
    enableHiding: false,
    enableGlobalFilter: false,
    meta: { className: 'text-right' },
    cell: ({ row }) =>
      (row.original.state === 'UNCLAIMED' ||
        row.original.state === 'ACTIVE') && (
        <CancelGiftButton gift={row.original} />
      ),
  },
]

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

export function AdminGiftsPage() {
  const [campaign, setCampaign] = useState(ALL)
  const [state, setState] = useState<GiftState | typeof ALL>(ALL)

  const giftsQuery = $api.useQuery('get', '/v1/admin/gifts', {
    ...adminRequest,
    params: { query: campaign === ALL ? {} : { campaign } },
  })

  const data = giftsQuery.data
  const campaigns = data?.campaigns.map((item) => item.name) ?? []

  const gifts = (data?.gifts ?? []).filter(
    (gift) => state === ALL || gift.state === state
  )

  return (
    <AccountPageHeader
      id="gifts"
      title="Gifts"
      description="Gift links people claim for a free plan"
      action={<CreateGiftDialog campaigns={campaigns} />}
    >
      {giftsQuery.isPending && <Skeleton className="h-64 w-full" />}

      {giftsQuery.error && (
        <p className="text-destructive text-sm">Couldn&apos;t load gifts</p>
      )}

      {data && (
        <>
          <SectionCard className="pb-4 sm:pb-6">
            <dl className="grid grid-cols-2 gap-4 px-(--x-padding) sm:grid-cols-4">
              <Stat label="Not claimed" value={data.summary.unclaimed} />
              <Stat label="In use" value={data.summary.inUse} />
              <Stat label="Claimed, all time" value={data.summary.claimed} />
              <Stat label="Now paying" value={data.summary.paying} />
            </dl>
          </SectionCard>

          <div>
            <ClientDataTable
              columns={columns}
              data={gifts}
              toolbarClassName="flex-wrap gap-2 pt-0"
              searchInputClassName="sm:max-w-72"
              paginationClassName="pb-0"
              tableWrapperClassName="bg-card overflow-hidden rounded-xl"
              toolbar={
                <>
                  <Select
                    value={campaign}
                    onValueChange={(value) => setCampaign(value)}
                  >
                    <SelectTrigger aria-label="Campaign" className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All campaigns</SelectItem>
                      {data.campaigns.map((item) => (
                        <SelectItem key={item.name} value={item.name}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={state}
                    onValueChange={(value) =>
                      setState(value as GiftState | typeof ALL)
                    }
                  >
                    <SelectTrigger aria-label="Status" className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All statuses</SelectItem>
                      {(Object.keys(STATE_LABELS) as GiftState[]).map((key) => (
                        <SelectItem key={key} value={key}>
                          {STATE_LABELS[key]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              }
            />
          </div>
        </>
      )}
    </AccountPageHeader>
  )
}
