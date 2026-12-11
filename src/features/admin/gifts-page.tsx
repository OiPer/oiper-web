'use client'

import { Loading } from '@/components/shared/loading'
import { SectionCard } from '@/components/shared/section-card'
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { Copy, Download, Gift, Link2, Search, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

type AdminGift = components['schemas']['AdminGift']
type GiftState = AdminGift['state']
type Plan = AdminGift['plan']

const STATE_LABELS: Record<GiftState, string> = {
  UNCLAIMED: 'Not claimed',
  ACTIVE: 'In use',
  ENDED: 'Ended',
  EXPIRED: 'Expired',
  REVOKED: 'Cancelled',
}

const MONTH_OPTIONS = Array.from({ length: 24 }, (_, index) => index + 1)

const giftsQueryKey = ['get', '/v1/admin/gifts'] as const

const PAGE_SIZE = 50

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

const claimDayFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatClaimDay(value: string) {
  return claimDayFormatter.format(new Date(value)).replace(/,/g, '')
}

function dateInputValue(date: Date) {
  return date.toLocaleDateString('en-CA')
}

function defaultClaimBy() {
  const date = new Date()
  date.setFullYear(date.getFullYear() + 1)

  return dateInputValue(date)
}

function tomorrow() {
  return dateInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000))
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

function GiftFields(props: {
  idPrefix: string
  plan: Plan
  months: number
  message: string
  campaign: string
  campaigns: string[]
  onPlanChange: (plan: Plan) => void
  onMonthsChange: (months: number) => void
  onMessageChange: (message: string) => void
  onCampaignChange: (campaign: string) => void
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor={`${props.idPrefix}-plan`}>Plan</Label>
          <NativeSelect
            id={`${props.idPrefix}-plan`}
            value={props.plan}
            onChange={(event) => props.onPlanChange(event.target.value as Plan)}
          >
            <NativeSelectOption value="PRO">Pro</NativeSelectOption>
            <NativeSelectOption value="MAX">Max</NativeSelectOption>
          </NativeSelect>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={`${props.idPrefix}-months`}>For how long</Label>
          <NativeSelect
            id={`${props.idPrefix}-months`}
            value={props.months}
            onChange={(event) =>
              props.onMonthsChange(Number(event.target.value))
            }
          >
            {MONTH_OPTIONS.map((months) => (
              <NativeSelectOption key={months} value={months}>
                {months} month{months === 1 ? '' : 's'}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="grid gap-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor={`${props.idPrefix}-message`}>Message</Label>
          <span className="text-muted-foreground text-xs tabular-nums">
            {props.message.length}/280
          </span>
        </div>
        <Textarea
          id={`${props.idPrefix}-message`}
          maxLength={280}
          placeholder="Optional, shown on the gift"
          value={props.message}
          onChange={(event) => props.onMessageChange(event.target.value)}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${props.idPrefix}-campaign`}>Campaign</Label>
        <Input
          id={`${props.idPrefix}-campaign`}
          maxLength={64}
          placeholder="Optional, e.g. beta-testers"
          list={`${props.idPrefix}-campaigns`}
          value={props.campaign}
          onChange={(event) => props.onCampaignChange(event.target.value)}
        />
        <datalist id={`${props.idPrefix}-campaigns`}>
          {props.campaigns.map((campaign) => (
            <option key={campaign} value={campaign} />
          ))}
        </datalist>
      </div>
    </>
  )
}

async function copyText(text: string, success: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(success)
  } catch {
    toast.error("Couldn't copy, select the text and copy it by hand")
  }
}

function downloadLinks(links: { id: string; url: string }[], name: string) {
  const csv = ['id,link', ...links.map((link) => `${link.id},${link.url}`)]
  const url = URL.createObjectURL(
    new Blob([csv.join('\n')], { type: 'text/csv' })
  )

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${name}.csv`
  anchor.click()

  URL.revokeObjectURL(url)
}

function CreatedLinks(props: {
  links: { id: string; url: string }[]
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
        <div className="flex items-center gap-2">
          <Input
            readOnly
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

function MakeLinksDialog(props: { campaigns: string[] }) {
  const queryClient = useQueryClient()
  const createMutation = useAccountMutation('post', '/v1/admin/gifts/links')
  const [open, setOpen] = useState(false)
  const [audience, setAudience] = useState<'one' | 'many'>('one')
  const [forEmail, setForEmail] = useState('')
  const [count, setCount] = useState(10)
  const [plan, setPlan] = useState<Plan>('PRO')
  const [months, setMonths] = useState(1)
  const [message, setMessage] = useState('')
  const [campaign, setCampaign] = useState('')
  const [claimBy, setClaimBy] = useState(defaultClaimBy)
  const [links, setLinks] = useState<{ id: string; url: string }[] | null>(null)

  const linkCount = audience === 'one' ? 1 : count

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) return

    setAudience('one')
    setForEmail('')
    setCount(10)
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
          count: linkCount,
          forEmail:
            audience === 'one' && forEmail.trim() ? forEmail.trim() : null,
          message: message.trim() || null,
          campaign: campaign.trim() || null,
          claimBy,
        },
      })

      setLinks(created.links)
      await queryClient.invalidateQueries({ queryKey: giftsQueryKey })
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't make the links"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Link2 />
          Make links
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
          <form
            onSubmit={handleSubmit}
            className="grid gap-5 [&_[data-slot=native-select-wrapper]]:w-full"
          >
            <DialogHeader>
              <DialogTitle>Make gift links</DialogTitle>
              <DialogDescription>
                Each link can be claimed by one account.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="links-audience">Who is it for</Label>
                <NativeSelect
                  id="links-audience"
                  value={audience}
                  onChange={(event) =>
                    setAudience(event.target.value as 'one' | 'many')
                  }
                >
                  <NativeSelectOption value="one">
                    One person
                  </NativeSelectOption>
                  <NativeSelectOption value="many">
                    Many people
                  </NativeSelectOption>
                </NativeSelect>
              </div>

              {audience === 'one' ? (
                <div className="grid gap-2">
                  <Label htmlFor="links-email">Only for this email</Label>
                  <Input
                    id="links-email"
                    type="email"
                    placeholder="Optional"
                    value={forEmail}
                    onChange={(event) => setForEmail(event.target.value)}
                  />
                </div>
              ) : (
                <div className="grid gap-2">
                  <Label htmlFor="links-count">How many links</Label>
                  <Input
                    id="links-count"
                    type="number"
                    required
                    min={2}
                    max={1000}
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value))}
                  />
                </div>
              )}
            </div>

            <GiftFields
              idPrefix="links"
              plan={plan}
              months={months}
              message={message}
              campaign={campaign}
              campaigns={props.campaigns}
              onPlanChange={setPlan}
              onMonthsChange={setMonths}
              onMessageChange={setMessage}
              onCampaignChange={setCampaign}
            />

            <div className="grid gap-2">
              <Label htmlFor="links-claim-by">Usable until</Label>
              <Input
                id="links-claim-by"
                type="date"
                required
                min={tomorrow()}
                value={claimBy}
                onChange={(event) => setClaimBy(event.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="submit"
                className="relative"
                disabled={createMutation.isPending}
              >
                <Loading loading={createMutation.isPending}>
                  {linkCount === 1
                    ? `Make 1 link, ${describeGift(plan, months)}`
                    : `Make ${formatInteger(linkCount)} links, ${describeGift(plan, months)}`}
                </Loading>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function GiveGiftDialog(props: { campaigns: string[] }) {
  const queryClient = useQueryClient()
  const giveMutation = useAccountMutation('post', '/v1/admin/gifts/give')
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [plan, setPlan] = useState<Plan>('PRO')
  const [months, setMonths] = useState(1)
  const [message, setMessage] = useState('')
  const [campaign, setCampaign] = useState('')

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) return

    setEmail('')
    setPlan('PRO')
    setMonths(1)
    setMessage('')
    setCampaign('')
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      const given = await giveMutation.mutateAsync({
        body: {
          email: email.trim(),
          plan,
          months,
          message: message.trim() || null,
          campaign: campaign.trim() || null,
        },
      })

      toast.success(
        `${given.email} has ${planDisplayName(given.plan)} until ${formatDate(given.endsAt)}`
      )
      handleOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: giftsQueryKey })
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't give the gift"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Gift />
          Give to an account
        </Button>
      </DialogTrigger>

      <DialogContent>
        <form
          onSubmit={handleSubmit}
          className="grid gap-5 [&_[data-slot=native-select-wrapper]]:w-full"
        >
          <DialogHeader>
            <DialogTitle>Give a gift</DialogTitle>
            <DialogDescription>
              Starts right away on an existing account with a verified email and
              no plan.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="give-email">Account email</Label>
            <Input
              id="give-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <GiftFields
            idPrefix="give"
            plan={plan}
            months={months}
            message={message}
            campaign={campaign}
            campaigns={props.campaigns}
            onPlanChange={setPlan}
            onMonthsChange={setMonths}
            onMessageChange={setMessage}
            onCampaignChange={setCampaign}
          />

          <DialogFooter>
            <Button
              type="submit"
              className="relative"
              disabled={giveMutation.isPending || email.trim() === ''}
            >
              <Loading loading={giveMutation.isPending}>
                Give {describeGift(plan, months)}
              </Loading>
            </Button>
          </DialogFooter>
        </form>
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

  const inUse = props.gift.state === 'ACTIVE'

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
            {inUse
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

function GiftRow(props: { gift: AdminGift }) {
  const gift = props.gift
  const detail = stateDetail(gift)
  const live = gift.state === 'UNCLAIMED' || gift.state === 'ACTIVE'

  return (
    <TableRow>
      <TableCell className="min-w-28 pl-(--x-padding) whitespace-normal md:min-w-48">
        <div className="font-medium">
          {describeGift(gift.plan, gift.months)}
        </div>
        <div className="text-muted-foreground text-xs">
          {gift.kind === 'LINK' ? 'Link' : 'Given directly'}, created{' '}
          {formatDate(gift.createdAt)}
        </div>
        {gift.message && (
          <div
            className="text-muted-foreground mt-1 line-clamp-2 max-w-72 text-xs italic"
            title={gift.message}
          >
            “{gift.message}”
          </div>
        )}
      </TableCell>
      <TableCell className="max-w-64 min-w-28 wrap-anywhere whitespace-normal md:min-w-40">
        {gift.claimedByEmail ?? (
          <span className="text-muted-foreground">
            {gift.forEmail ? `Only ${gift.forEmail}` : 'Anyone with the link'}
          </span>
        )}
      </TableCell>
      <TableCell className="max-md:hidden">
        {gift.campaign ?? <span className="text-muted-foreground">—</span>}
      </TableCell>
      <TableCell
        className={cn(
          'max-md:whitespace-normal',
          !live && 'text-muted-foreground'
        )}
      >
        <div>{STATE_LABELS[gift.state]}</div>
        {detail && (
          <div className="text-muted-foreground text-xs">{detail}</div>
        )}
      </TableCell>
      <TableCell className="max-md:hidden">
        {gift.payingPlan ? (
          planDisplayName(gift.payingPlan)
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="pr-(--x-padding) text-right">
        {live && <CancelGiftButton gift={gift} />}
      </TableCell>
    </TableRow>
  )
}

export function AdminGiftsPage() {
  const [campaign, setCampaign] = useState('')
  const [state, setState] = useState<GiftState | ''>('')
  const [search, setSearch] = useState('')
  const [shown, setShown] = useState(PAGE_SIZE)

  const giftsQuery = $api.useQuery('get', '/v1/admin/gifts', {
    ...adminRequest,
    params: { query: campaign ? { campaign } : {} },
  })

  const data = giftsQuery.data
  const campaigns = data?.campaigns.map((item) => item.name) ?? []
  const term = search.trim().toLowerCase()

  const gifts = (data?.gifts ?? []).filter((gift) => {
    if (state && gift.state !== state) return false
    if (!term) return true

    return [gift.claimedByEmail, gift.forEmail, gift.campaign, gift.message]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(term))
  })

  return (
    <AccountPageHeader
      id="gifts"
      title="Gifts"
      description="Make links, give gifts and cancel them"
    >
      <div className="flex flex-wrap gap-2">
        <MakeLinksDialog campaigns={campaigns} />
        <GiveGiftDialog campaigns={campaigns} />
      </div>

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

          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr] [&_[data-slot=native-select-wrapper]]:w-full">
            <NativeSelect
              aria-label="Campaign"
              value={campaign}
              onChange={(event) => {
                setCampaign(event.target.value)
                setShown(PAGE_SIZE)
              }}
            >
              <NativeSelectOption value="">All campaigns</NativeSelectOption>
              {data.campaigns.map((item) => (
                <NativeSelectOption key={item.name} value={item.name}>
                  {item.name} ({formatInteger(item.count)})
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <NativeSelect
              aria-label="Status"
              value={state}
              onChange={(event) => {
                setState(event.target.value as GiftState | '')
                setShown(PAGE_SIZE)
              }}
            >
              <NativeSelectOption value="">All statuses</NativeSelectOption>
              {(Object.keys(STATE_LABELS) as GiftState[]).map((key) => (
                <NativeSelectOption key={key} value={key}>
                  {STATE_LABELS[key]}
                </NativeSelectOption>
              ))}
            </NativeSelect>

            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
              <Input
                aria-label="Search"
                placeholder="Search email, campaign or message"
                className="pl-8"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setShown(PAGE_SIZE)
                }}
              />
            </div>
          </div>

          {gifts.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {data.gifts.length === 0 ? 'No gifts yet' : 'No gifts match'}
            </p>
          ) : (
            <SectionCard className="overflow-x-auto py-0 sm:py-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-(--x-padding)">Gift</TableHead>
                    <TableHead>Person</TableHead>
                    <TableHead className="max-md:hidden">Campaign</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="max-md:hidden">Now paying</TableHead>
                    <TableHead className="pr-(--x-padding)" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gifts.slice(0, shown).map((gift) => (
                    <GiftRow key={gift.id} gift={gift} />
                  ))}
                </TableBody>
              </Table>
            </SectionCard>
          )}

          {(gifts.length > shown || data.total > data.gifts.length) && (
            <div className="flex flex-wrap items-center gap-3">
              {gifts.length > shown && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShown(shown + PAGE_SIZE)}
                >
                  Show more
                </Button>
              )}
              <span className="text-muted-foreground text-sm">
                Showing {formatInteger(Math.min(shown, gifts.length))} of{' '}
                {formatInteger(
                  gifts.length === data.gifts.length ? data.total : gifts.length
                )}
                {data.total > data.gifts.length &&
                  (campaign
                    ? '. Only the newest 500 are listed'
                    : '. Only the newest 500 are listed, pick a campaign to see older ones')}
              </span>
            </div>
          )}
        </>
      )}
    </AccountPageHeader>
  )
}
