import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MarkdownContent } from '../MarkdownContent'

describe('MarkdownContent dark-mode readability (B5)', () => {
  it('uses secondary text in dark mode for paragraphs and list items while keeping headings and strong primary', () => {
    const markdown = [
      '## Key Summary',
      '',
      'Regular paragraph text with **important highlight** inside.',
      '',
      '- Bullet item text',
      '',
      '1. Numbered item text',
    ].join('\n')

    const { container } = render(<MarkdownContent content={markdown} />)

    const heading = screen.getByRole('heading', { name: 'Key Summary' })
    expect(heading).toHaveClass('text-text-primary')

    const strong = screen.getByText('important highlight')
    expect(strong.tagName).toBe('STRONG')
    expect(strong).toHaveClass('text-text-primary')

    const paragraph = container.querySelector('p')
    expect(paragraph).not.toBeNull()
    expect(paragraph).toHaveClass('text-text-primary', 'dark:text-text-secondary', 'leading-[1.65]')

    const listItems = container.querySelectorAll('li')
    expect(listItems).toHaveLength(2)
    listItems.forEach((li) => {
      expect(li).toHaveClass('text-text-primary', 'dark:text-text-secondary', 'leading-[1.65]')
    })
  })
})
