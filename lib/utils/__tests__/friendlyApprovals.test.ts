import { describe, it, expect } from 'vitest'
import { formatFriendlyApprovalQuestion } from '../friendlyApprovals'

describe('formatFriendlyApprovalQuestion', () => {
  it('rewrites technical Instagram tool approvals into friendly wording', () => {
    const result = formatFriendlyApprovalQuestion(
      'Approve execution of tool instagram_publish_post with caption "New launch!"',
      'instagram_publish_post'
    )
    expect(result.question).toBe('Post this on Instagram?')
    expect(result.wasRewritten).toBe(true)
    expect(result.preview).toContain('instagram_publish_post')
  })

  it('rewrites Gmail and Google Calendar prompts cleanly', () => {
    expect(
      formatFriendlyApprovalQuestion('Confirm sending email via gmail_send', 'gmail_send').question
    ).toBe('Send this email?')

    expect(
      formatFriendlyApprovalQuestion('Create event in gcalendar', 'gcalendar_create_event').question
    ).toBe('Add this to Google Calendar?')
  })

  it('cleans technical prefixes on general approval questions', () => {
    const result = formatFriendlyApprovalQuestion('Approval required: Publish weekly report')
    expect(result.question).toBe('Publish weekly report?')
  })
})
