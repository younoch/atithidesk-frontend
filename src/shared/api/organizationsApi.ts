import { authedRequest } from '@/shared/api/authedRequest'
import {
  createdOrganizationSchema,
  organizationListSchema,
  type CreateOrganizationInput,
  type OrganizationListItem,
  type TransferAdminInput,
} from '@/shared/schemas/organization.schema'
import { messageSchema } from '@/shared/schemas/user.schema'

// Super admin only (Step 33): the backend answers 403 to everyone else.
export function fetchOrganizations(options: { page: number; pageSize: number }) {
  const query = new URLSearchParams({
    page: String(options.page),
    pageSize: String(options.pageSize),
  })
  return authedRequest({ path: `/organizations?${query.toString()}`, schema: organizationListSchema })
}

export function createOrganization(input: CreateOrganizationInput) {
  return authedRequest({
    method: 'POST',
    path: '/organizations',
    body: input,
    schema: createdOrganizationSchema,
  })
}

// The list has no read-by-id: the organization is looked for in the pages (there are few).
export async function findOrganization(id: string): Promise<OrganizationListItem | null> {
  for (let page = 1; page <= 10; page++) {
    const result = await fetchOrganizations({ page, pageSize: 100 })
    const found = result.items.find(item => item.id === id)
    if (found) return found
    if (!result.meta.hasNextPage) return null
  }
  return null
}

// Makes another user the admin of the organization; the previous admin gets `previousAdminRoleId`.
// Nobody is signed out: roles are read on every request.
export function transferAdmin(organizationId: string, input: TransferAdminInput) {
  return authedRequest({
    method: 'POST',
    path: `/organizations/${organizationId}/transfer-admin`,
    body: input,
    schema: messageSchema,
  })
}
