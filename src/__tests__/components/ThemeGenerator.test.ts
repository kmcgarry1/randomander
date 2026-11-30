import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { defineComponent, ref } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import ThemeGeneratorDialog from '../../features/draw/components/ThemeGeneratorDialog.vue'
import ThemeResult from '../../features/draw/components/ThemeResult.vue'
afterEach(cleanup)
const props={targetName:'Atraxa',restricted:false,loading:false,error:''}
describe('theme scope dialog',()=> {
 it('explains scope and uses a labelled unchecked checkbox without generating',async()=> {
  const view=render(ThemeGeneratorDialog,{props})
  expect(screen.getByText(/This will generate from the entire list of EDHREC themes and tags/)).toBeInTheDocument()
  const checkbox=screen.getByRole('checkbox',{name:/Limit to this commander/})
  expect(checkbox).not.toBeChecked();expect(view.emitted().generate).toBeUndefined()
  await fireEvent.click(checkbox)
  expect(view.emitted()['update:restricted']).toEqual([[true]])
  expect(view.emitted().generate).toBeUndefined()
  await fireEvent.click(screen.getByRole('button',{name:'Generate'}))
  expect(view.emitted().generate).toHaveLength(1)
 })
 it('shows loading and retry feedback and allows cancellation',async()=> {
  const view=render(ThemeGeneratorDialog,{props:{...props,loading:true}})
  expect(screen.getByRole('button',{name:/Generating/})).toBeDisabled()
  expect(screen.getByRole('checkbox')).toBeDisabled()
  await view.rerender({loading:false,error:'No themes are associated. Uncheck the limit.'})
  expect(screen.getByRole('alert')).toHaveTextContent('No themes')
  await fireEvent.click(screen.getByRole('button',{name:'Try again'}));expect(view.emitted().generate).toHaveLength(1)
  await fireEvent.click(screen.getByRole('button',{name:'Cancel'}));expect(view.emitted().cancel).toHaveLength(1)
 })
 it('traps keyboard focus and restores the trigger on Escape',async()=> {
  render(defineComponent({components:{ThemeGeneratorDialog},setup(){return {open:ref(false)}},template:`<button @click="open=true">Open themes</button><ThemeGeneratorDialog v-if="open" target-name="Atraxa" :restricted="false" :loading="false" error="" @cancel="open=false" />`}))
  const user=userEvent.setup();const trigger=screen.getByRole('button',{name:'Open themes'})
  await user.click(trigger);await user.keyboard('{Shift>}{Tab}{/Shift}')
  expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  await user.keyboard('{Escape}');expect(screen.queryByRole('dialog')).not.toBeInTheDocument();await waitFor(()=>expect(trigger).toHaveFocus())
 })
 it('announces results and respects hidden/unavailable destinations',async()=> {
  const result={label:'Tokens',slug:'tokens',scope:'global' as const,href:'https://edhrec.com/tags/tokens/orzhov'}
  const view=render(ThemeResult,{props:{result,showLinks:true}})
  expect(screen.getByRole('status')).toHaveTextContent('Tokens')
  expect(screen.getByRole('link')).toHaveAttribute('href',result.href)
  await view.rerender({showLinks:false});expect(screen.queryByRole('link')).not.toBeInTheDocument()
  await view.rerender({showLinks:true,result:{...result,href:null}})
  expect(screen.queryByRole('link')).not.toBeInTheDocument();expect(screen.getByText(/unavailable/i)).toBeInTheDocument()
 })
})
