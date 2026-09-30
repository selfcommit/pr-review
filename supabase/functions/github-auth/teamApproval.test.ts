import { describe, it, expect } from 'vitest'
import { decideTeamApproval, type TeamApprovalGraph } from './teamApproval'

const TEAMS = new Set(['stackblitz/core'])
const coreTeam = { __typename: 'Team', slug: 'core', organization: { login: 'stackblitz' } }
const viewer = { __typename: 'User', login: 'selfcommit' }

function approvedForCore(): NonNullable<TeamApprovalGraph['latestReviews']> {
  return {
    nodes: [
      {
        state: 'APPROVED',
        onBehalfOf: { nodes: [{ slug: 'core', organization: { login: 'stackblitz' } }] },
      },
    ],
  }
}

describe('decideTeamApproval', () => {
  // Regression: PR 7550. Viewer approved on behalf of their team several
  // times, then was personally re-requested. The card was hidden behind
  // "Show Team Reviewed" instead of appearing under Review Requested.
  it('shows the card when the viewer is personally re-requested after team approvals', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [{ requestedReviewer: viewer }] },
        latestReviews: approvedForCore(),
        timelineItems: {
          nodes: [
            { createdAt: '2026-09-08T10:00:00Z', requestedReviewer: coreTeam },
            { createdAt: '2026-09-08T10:00:00Z', requestedReviewer: viewer },
            { createdAt: '2026-09-29T15:00:00Z', requestedReviewer: viewer },
          ],
        },
      },
      'SelfCommit',
      TEAMS,
    )
    expect(verdict.team_approval_required).toBe(true)
    expect(verdict.latest_personal_request_at).toBe('2026-09-29T15:00:00Z')
  })

  it('hides the card when only the team was asked and it is already approved', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [] },
        latestReviews: approvedForCore(),
        timelineItems: { nodes: [{ createdAt: '2026-09-08T10:00:00Z', requestedReviewer: coreTeam }] },
      },
      'selfcommit',
      TEAMS,
    )
    expect(verdict.team_approval_required).toBe(false)
    expect(verdict.latest_personal_request_at).toBeNull()
  })

  it('shows the card while the viewer team is still pending without an approval', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [{ requestedReviewer: coreTeam }] },
        latestReviews: { nodes: [] },
        timelineItems: { nodes: [{ createdAt: '2026-09-08T10:00:00Z', requestedReviewer: coreTeam }] },
      },
      'selfcommit',
      TEAMS,
    )
    expect(verdict.team_approval_required).toBe(true)
  })

  it('hides the card when changes were requested and the viewer has not been re-asked', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [] },
        latestReviews: { nodes: [{ state: 'CHANGES_REQUESTED' }] },
        timelineItems: { nodes: [] },
      },
      'selfcommit',
      TEAMS,
    )
    expect(verdict.team_approval_required).toBe(false)
  })

  it('shows the card when changes were requested but the viewer was re-asked', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [{ requestedReviewer: viewer }] },
        latestReviews: { nodes: [{ state: 'CHANGES_REQUESTED' }] },
        timelineItems: { nodes: [{ createdAt: '2026-09-29T15:00:00Z', requestedReviewer: viewer }] },
      },
      'selfcommit',
      TEAMS,
    )
    expect(verdict.team_approval_required).toBe(true)
  })

  it('keeps the earliest request when there is no newer personal request', () => {
    const verdict = decideTeamApproval(
      {
        reviewRequests: { nodes: [{ requestedReviewer: viewer }] },
        latestReviews: { nodes: [] },
        timelineItems: {
          nodes: [
            { createdAt: '2026-09-08T10:00:00Z', requestedReviewer: viewer },
            { createdAt: '2026-09-20T10:00:00Z', requestedReviewer: { __typename: 'User', login: 'someoneelse' } },
          ],
        },
      },
      'selfcommit',
      TEAMS,
    )
    expect(verdict.latest_personal_request_at).toBe('2026-09-08T10:00:00Z')
  })

  it('defaults to showing the card when GitHub returned nothing', () => {
    expect(decideTeamApproval(null, 'selfcommit', TEAMS).team_approval_required).toBe(true)
  })
})
