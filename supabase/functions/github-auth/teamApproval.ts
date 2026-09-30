// Pure decision layer for "is this card hidden behind Show Team Reviewed?".
// Dependency-free so vitest (Node) and the edge function (Deno) share it.

interface RequestedReviewer {
  __typename?: string
  login?: string | null
  slug?: string | null
  organization?: { login?: string | null } | null
}

export interface TeamApprovalGraph {
  reviewRequests?: { nodes?: ({ requestedReviewer?: RequestedReviewer | null } | null)[] | null } | null
  latestReviews?: {
    nodes?: ({
      state?: string | null
      onBehalfOf?: { nodes?: ({ slug?: string | null; organization?: { login?: string | null } | null } | null)[] | null } | null
    } | null)[] | null
  } | null
  timelineItems?: {
    nodes?: ({ createdAt?: string | null; requestedReviewer?: RequestedReviewer | null } | null)[] | null
  } | null
}

export interface TeamApprovalVerdict {
  team_approval_required: boolean
  latest_personal_request_at: string | null
}

function teamKey(rev: RequestedReviewer | { slug?: string | null; organization?: { login?: string | null } | null } | null | undefined): string | null {
  if (!rev?.slug || !rev.organization?.login) return null
  return `${rev.organization.login.toLowerCase()}/${rev.slug.toLowerCase()}`
}

export function decideTeamApproval(
  pr: TeamApprovalGraph | null | undefined,
  viewerLogin: string,
  viewerTeamKeys: ReadonlySet<string>,
): TeamApprovalVerdict {
  if (!pr) return { team_approval_required: true, latest_personal_request_at: null }

  const loginLower = viewerLogin.toLowerCase()

  let latestPersonalRequestAt: string | null = null
  const everRequestedTeamKeys = new Set<string>()
  for (const ev of pr.timelineItems?.nodes || []) {
    const rev = ev?.requestedReviewer
    if (!rev) continue
    if (rev.__typename === 'User' && (rev.login || '').toLowerCase() === loginLower) {
      const ts = ev?.createdAt
      if (ts && !Number.isNaN(Date.parse(ts)) &&
          (!latestPersonalRequestAt || Date.parse(ts) > Date.parse(latestPersonalRequestAt))) {
        latestPersonalRequestAt = ts
      }
    } else if (rev.__typename === 'Team') {
      const key = teamKey(rev)
      if (key) everRequestedTeamKeys.add(key)
    }
  }

  let individuallyRequested = false
  const pendingTeamKeys = new Set<string>()
  for (const rr of pr.reviewRequests?.nodes || []) {
    const rev = rr?.requestedReviewer
    if (rev?.__typename === 'User' && (rev.login || '').toLowerCase() === loginLower) {
      individuallyRequested = true
    } else if (rev?.__typename === 'Team') {
      const key = teamKey(rev)
      if (key) {
        pendingTeamKeys.add(key)
        everRequestedTeamKeys.add(key)
      }
    }
  }

  const verdict = (required: boolean): TeamApprovalVerdict => ({
    team_approval_required: required,
    latest_personal_request_at: latestPersonalRequestAt,
  })

  // A pending personal request always wins: earlier approvals made on behalf
  // of a team must never hide a card GitHub is directly asking the viewer for.
  if (individuallyRequested) return verdict(true)

  const relevantTeams = [...everRequestedTeamKeys].filter((key) => viewerTeamKeys.has(key))
  const hasPendingViewerTeam = relevantTeams.some((key) => pendingTeamKeys.has(key))

  const hasChangesRequested = (pr.latestReviews?.nodes || []).some(
    (review) => review?.state === 'CHANGES_REQUESTED',
  )
  if (hasChangesRequested && !hasPendingViewerTeam) return verdict(false)

  if (relevantTeams.length === 0) return verdict(true)

  const approvedTeamKeys = new Set<string>()
  for (const review of pr.latestReviews?.nodes || []) {
    if (review?.state !== 'APPROVED') continue
    for (const behalf of review.onBehalfOf?.nodes || []) {
      const key = teamKey(behalf)
      if (key) approvedTeamKeys.add(key)
    }
  }

  const anyUnapproved = relevantTeams.some(
    (key) => pendingTeamKeys.has(key) && !approvedTeamKeys.has(key),
  )
  return verdict(anyUnapproved)
}
