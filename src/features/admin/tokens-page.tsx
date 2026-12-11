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
import { Checkbox } from '@/components/ui/checkbox'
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
import { AccountPageHeader } from '@/features/account/components/account-page-header'
import { adminRequest } from '@/features/admin/admin-layout'
import { useAccountMutation } from '@/features/auth/web-session'
import { $api } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

type ApiToken = components['schemas']['ApiToken']
type ApiTokenScope = components['schemas']['ApiTokenScope']

const SCOPE_LABELS: Record<ApiTokenScope, string> = {
  RELEASES_WRITE: 'Save releases',
  BENCHMARKS_WRITE: 'Upload benchmarks',
}

const EXPIRY_OPTIONS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'never', label: 'Never' },
] as const

const tokensQueryKey = ['get', '/v1/admin/tokens'] as const

function tokenStatus(apiToken: ApiToken) {
  if (apiToken.revokedAt) return 'Revoked'
  if (apiToken.expiresAt && new Date(apiToken.expiresAt) <= new Date()) {
    return 'Expired'
  }

  return 'Active'
}

function CreateTokenDialog() {
  const queryClient = useQueryClient()
  const createMutation = useAccountMutation('post', '/v1/admin/tokens')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<ApiTokenScope[]>([])
  const [expiry, setExpiry] = useState<string>('365')
  const [createdToken, setCreatedToken] = useState<string | null>(null)

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen) return

    setName('')
    setScopes([])
    setExpiry('365')
    setCreatedToken(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      const created = await createMutation.mutateAsync({
        body: {
          name: name.trim(),
          scopes,
          expiresAt:
            expiry === 'never'
              ? null
              : new Date(
                  Date.now() + Number(expiry) * 24 * 60 * 60 * 1000
                ).toISOString(),
        },
      })

      setCreatedToken(created.token)
      await queryClient.invalidateQueries({ queryKey: tokensQueryKey })
    } catch {
      toast.error("Couldn't create the token")
    }
  }

  async function handleCopy(token: string) {
    try {
      await navigator.clipboard.writeText(token)
      toast.success('Token copied')
    } catch {
      toast.error("Couldn't copy, select the token and copy it by hand")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button className="w-fit">
          <Plus />
          New token
        </Button>
      </DialogTrigger>

      <DialogContent>
        {createdToken ? (
          <>
            <DialogHeader>
              <DialogTitle>Copy your token</DialogTitle>
              <DialogDescription>
                You won&apos;t be able to see it again.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={createdToken}
                className="font-mono text-xs"
                onFocus={(event) => event.target.select()}
              />
              <Button
                variant="outline"
                size="icon"
                aria-label="Copy token"
                onClick={() => handleCopy(createdToken)}
              >
                <Copy />
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => handleOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="grid gap-5 [&_[data-slot=native-select-wrapper]]:w-full"
          >
            <DialogHeader>
              <DialogTitle>New API token</DialogTitle>
              <DialogDescription>
                For CI jobs and scripts that post to OiPer.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-2">
              <Label htmlFor="token-name">Name</Label>
              <Input
                id="token-name"
                required
                maxLength={80}
                placeholder="Desktop release workflow"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>

            <fieldset className="grid gap-3">
              <legend className="mb-2 text-sm leading-none font-medium">
                Access
              </legend>
              {(Object.keys(SCOPE_LABELS) as ApiTokenScope[]).map((scope) => (
                <div key={scope} className="flex items-center gap-2">
                  <Checkbox
                    id={`token-scope-${scope}`}
                    checked={scopes.includes(scope)}
                    onCheckedChange={(checked) =>
                      setScopes(
                        checked === true
                          ? [...scopes, scope]
                          : scopes.filter((existing) => existing !== scope)
                      )
                    }
                  />
                  <Label
                    htmlFor={`token-scope-${scope}`}
                    className="font-normal"
                  >
                    {SCOPE_LABELS[scope]}
                  </Label>
                </div>
              ))}
            </fieldset>

            <div className="grid gap-2">
              <Label htmlFor="token-expiry">Expires after</Label>
              <NativeSelect
                id="token-expiry"
                value={expiry}
                onChange={(event) => setExpiry(event.target.value)}
              >
                {EXPIRY_OPTIONS.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                className="relative"
                disabled={
                  createMutation.isPending ||
                  name.trim() === '' ||
                  scopes.length === 0
                }
              >
                <Loading loading={createMutation.isPending}>
                  Create token
                </Loading>
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function RevokeTokenButton(props: { apiToken: ApiToken }) {
  const queryClient = useQueryClient()
  const revokeMutation = useAccountMutation(
    'post',
    '/v1/admin/tokens/{id}/revoke'
  )

  async function handleRevoke() {
    try {
      await revokeMutation.mutateAsync({
        params: { path: { id: props.apiToken.id } },
      })
      toast.success(`${props.apiToken.name} revoked`)
      await queryClient.invalidateQueries({ queryKey: tokensQueryKey })
    } catch {
      toast.error("Couldn't revoke the token")
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="max-md:px-2"
          aria-label={`Revoke ${props.apiToken.name}`}
          disabled={revokeMutation.isPending}
        >
          <X className="md:hidden" />
          <span className="max-md:hidden">Revoke</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {props.apiToken.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Anything using this token stops working right away. This can&apos;t
            be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleRevoke}>
            Revoke
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function AdminTokensPage() {
  const tokensQuery = $api.useQuery('get', '/v1/admin/tokens', adminRequest)

  return (
    <AccountPageHeader
      id="tokens"
      title="API tokens"
      description="Tokens let CI jobs and scripts save releases and upload benchmarks"
    >
      <CreateTokenDialog />

      {tokensQuery.isPending && <Skeleton className="h-48 w-full" />}

      {tokensQuery.error && (
        <p className="text-destructive text-sm">Couldn&apos;t load tokens</p>
      )}

      {tokensQuery.data?.length === 0 && (
        <p className="text-muted-foreground text-sm">No tokens yet</p>
      )}

      {tokensQuery.data && tokensQuery.data.length > 0 && (
        <SectionCard className="overflow-x-auto py-0 sm:py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-(--x-padding)">Name</TableHead>
                <TableHead>Access</TableHead>
                <TableHead className="max-md:hidden">Last used</TableHead>
                <TableHead className="max-md:hidden">Expires</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-(--x-padding)" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {tokensQuery.data.map((apiToken) => {
                const status = tokenStatus(apiToken)

                return (
                  <TableRow key={apiToken.id}>
                    <TableCell className="min-w-32 pl-(--x-padding) whitespace-normal md:min-w-44">
                      <div className="font-medium">{apiToken.name}</div>
                      <div className="text-muted-foreground text-xs max-md:wrap-anywhere">
                        <span className="font-mono">{apiToken.tokenHint}</span>,
                        created {formatDate(apiToken.createdAt)}
                        {apiToken.createdByEmail &&
                          ` by ${apiToken.createdByEmail}`}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {apiToken.scopes
                        .map((scope) => SCOPE_LABELS[scope])
                        .join(', ')}
                    </TableCell>
                    <TableCell className="max-md:hidden">
                      {apiToken.lastUsedAt
                        ? formatDate(apiToken.lastUsedAt)
                        : 'Never'}
                    </TableCell>
                    <TableCell className="max-md:hidden">
                      {apiToken.expiresAt
                        ? formatDate(apiToken.expiresAt)
                        : 'Never'}
                    </TableCell>
                    <TableCell
                      className={cn(
                        status !== 'Active' && 'text-muted-foreground'
                      )}
                    >
                      {status}
                    </TableCell>
                    <TableCell className="pr-(--x-padding) text-right">
                      {status !== 'Revoked' && (
                        <RevokeTokenButton apiToken={apiToken} />
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </SectionCard>
      )}
    </AccountPageHeader>
  )
}
