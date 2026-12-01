import { fireEvent, render, screen } from '@testing-library/vue'
import { describe, expect, it } from 'vitest'
import HeroStage from '../../features/draw/components/HeroStage.vue'
import ChoiceOptionsSection from '../../features/draw/components/ChoiceOptionsSection.vue'
import type { ScryfallCard } from '../../lib/scryfall'

const card: ScryfallCard = { id: 'readable', scryfall_uri: 'https://scryfall.com/card/test/readable', name: 'Readable Commander', type_line: 'Legendary Creature', oracle_text: 'Draw a card.' }
const choiceProps = { choices: [{ id: 'a', cards: [card] }, { id: 'b', cards: [{ ...card, id: 'other', name: 'Other' }] }], isLoading: false, canRandomizeChoicePartner: () => false, onChoicePartner: () => {}, getPartnerButtonLabel: () => 'Find partner' }

describe('result card text disclosures', () => {
  it('conceals identifying text, exposes rules after reveal and resets the disclosure', async () => {
    const { container, rerender } = render(HeroStage, { props: { heroCards: [card], heroCardName: card.name, mode: 'commander', revealComplete: false } })
    expect(container.querySelector('details')).toBeNull()
    expect(screen.queryByText('Draw a card.')).not.toBeInTheDocument()
    await rerender({ revealComplete: true })
    const summary = screen.getByText('Card text', { selector: 'summary' })
    expect(summary).toHaveAccessibleName('Card text for Readable Commander')
    await fireEvent.click(summary)
    const details = container.querySelector('details')!
    details.open = true
    await fireEvent(details, new Event('toggle'))
    expect(screen.getByText('Draw a card.')).toBeVisible()
    await rerender({ heroCards: [{ ...card, id: 'replacement', oracle_text: '' }] })
    expect(container.querySelector('details')).not.toHaveAttribute('open')
    const replacement = container.querySelector('details')!; replacement.open = true
    await fireEvent(replacement, new Event('toggle'))
    expect(screen.getByText('No oracle text.')).toBeInTheDocument()
  })

  it('provides independent comparison disclosures and all face text without images', async () => {
    const dfc = { ...card, card_faces: [{ name: 'Front', type_line: 'Creature', oracle_text: 'Front rules' }, { name: 'Back', type_line: 'Land', oracle_text: 'Back rules' }] }
    const { container } = render(ChoiceOptionsSection, { props: { ...choiceProps, choices: [{ id: 'a', cards: [dfc] }, choiceProps.choices[1]!], revealComplete: true } })
    const disclosures = container.querySelectorAll('details')
    expect(disclosures).toHaveLength(2)
    disclosures[0]!.open = true
    await fireEvent(disclosures[0]!, new Event('toggle'))
    expect(screen.getByText('Front rules')).toBeVisible()
    expect(screen.getByText('Back rules')).toBeVisible()
    expect(disclosures[1]).not.toHaveAttribute('open')
  })
})
