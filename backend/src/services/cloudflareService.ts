import * as settings from './platformSettingsService.js'

const CF_API = 'https://api.cloudflare.com/client/v4'

async function getToken(): Promise<string> {
  return (await settings.get('CLOUDFLARE_API_TOKEN')) || ''
}

async function getZoneIdFromSettings(): Promise<string> {
  return (await settings.get('CLOUDFLARE_ZONE_ID')) || ''
}

async function getServerIp(): Promise<string> {
  return (await settings.get('COOLIFY_SERVER_IP')) || '46.224.238.157'
}

async function buildHeaders(): Promise<Record<string, string>> {
  const token = await getToken()
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

async function cfFetch(path: string, options: RequestInit = {}) {
  const hdrs = await buildHeaders()

  const res = await fetch(`${CF_API}${path}`, {
    ...options,
    headers: { ...hdrs, ...(options.headers as Record<string, string>) },
  })

  const data = (await res.json()) as any

  if (!data.success) {
    const errors = data.errors?.map((e: any) => e.message).join(', ') || 'Unknown error'
    throw new Error(`Cloudflare API error: ${errors}`)
  }

  return data
}

// Get zone ID for a domain (dynamic lookup)
export async function getZoneId(domain: string): Promise<string> {
  const data = await cfFetch(`/zones?name=${domain}`)
  if (!data.result?.length) {
    throw new Error(`No zone found for domain: ${domain}`)
  }
  return data.result[0].id
}

// Create an A record
// CRITICAL: proxied MUST be false - Traefik handles SSL, not Cloudflare
export async function createARecord(
  subdomain: string,
  options?: {
    ip?: string
    zoneId?: string
    proxied?: boolean
  }
) {
  const zoneId = options?.zoneId || (await getZoneIdFromSettings())
  const ip = options?.ip || (await getServerIp())

  return cfFetch(`/zones/${zoneId}/dns_records`, {
    method: 'POST',
    body: JSON.stringify({
      type: 'A',
      name: subdomain,
      content: ip,
      ttl: 1,
      proxied: options?.proxied ?? false, // MUST be false for Traefik
    }),
  })
}

// Create CNAME record
export async function createCnameRecord(
  subdomain: string,
  target: string,
  options?: {
    zoneId?: string
    proxied?: boolean
  }
) {
  const zoneId = options?.zoneId || (await getZoneIdFromSettings())

  return cfFetch(`/zones/${zoneId}/dns_records`, {
    method: 'POST',
    body: JSON.stringify({
      type: 'CNAME',
      name: subdomain,
      content: target,
      ttl: 1,
      proxied: options?.proxied ?? false,
    }),
  })
}

// List DNS records for a zone
export async function listDnsRecords(options?: {
  zoneId?: string
  type?: string
  name?: string
}) {
  const zoneId = options?.zoneId || (await getZoneIdFromSettings())
  const params = new URLSearchParams()
  if (options?.type) params.set('type', options.type)
  if (options?.name) params.set('name', options.name)

  const query = params.toString() ? `?${params.toString()}` : ''
  return cfFetch(`/zones/${zoneId}/dns_records${query}`)
}

// Delete a DNS record
export async function deleteDnsRecord(recordId: string, zoneId?: string) {
  const zone = zoneId || (await getZoneIdFromSettings())
  return cfFetch(`/zones/${zone}/dns_records/${recordId}`, {
    method: 'DELETE',
  })
}

// Find and delete DNS records by subdomain
export async function deleteRecordsByName(subdomain: string, zoneId?: string) {
  const zone = zoneId || (await getZoneIdFromSettings())
  const records = await listDnsRecords({ zoneId: zone, name: subdomain })

  for (const record of records.result || []) {
    await deleteDnsRecord(record.id, zone)
  }

  return { deleted: (records.result || []).length }
}

// Create DNS records for a project (frontend + API subdomains)
export async function createProjectDnsRecords(
  projectSlug: string,
  domain: string = 'codevier.com'
) {
  const zoneId = await getZoneIdFromSettings()

  const frontendRecord = await createARecord(`${projectSlug}.${domain}`, { zoneId })
  const apiRecord = await createARecord(`api-${projectSlug}.${domain}`, { zoneId })

  return {
    frontend: {
      recordId: frontendRecord.result.id,
      name: `${projectSlug}.${domain}`,
    },
    api: {
      recordId: apiRecord.result.id,
      name: `api-${projectSlug}.${domain}`,
    },
  }
}

// Cleanup DNS records for a project
export async function deleteProjectDnsRecords(
  projectSlug: string,
  domain: string = 'codevier.com'
) {
  await deleteRecordsByName(`${projectSlug}.${domain}`)
  await deleteRecordsByName(`api-${projectSlug}.${domain}`)
}
