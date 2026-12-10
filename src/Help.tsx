import { HugeiconsIcon } from '@hugeicons/react'
import { HelpCircleIcon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from '@/components/liquid-glass/glass-dialog'

const isMac = /Mac/i.test(navigator.platform || navigator.userAgent)
export const MOD = isMac ? '⌘' : 'Ctrl'

const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded-md bg-current/10 px-1.5 py-0.5 font-sans text-[12px] font-medium whitespace-nowrap">{children}</kbd>
)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-[13px] font-semibold tracking-wide uppercase opacity-60">{title}</h3>
      <ul className="flex list-none flex-col gap-1.5 p-0 text-[14px] leading-snug">{children}</ul>
    </section>
  )
}

/** "How to use" in a glass pane. Opened by its button, by F1, or from the empty screen. */
export function Help({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogTrigger aria-label="Help" className="w-10 !px-0" icon={<HugeiconsIcon icon={HelpCircleIcon} />} />
      <GlassDialogContent className="w-[min(34rem,calc(100%-2rem))]">
        <GlassDialogTitle>How to use Face Blur</GlassDialogTitle>
        <GlassDialogDescription>Mark the faces on a photo, and Save writes a blurred copy next to it.</GlassDialogDescription>
        <div className="-mx-1 flex max-h-[calc(100dvh-15rem)] flex-col gap-4 overflow-y-auto px-1 text-left">
          <Section title="1 · Open a photo">
            <li>Drag a JPEG, PNG or HEIC photo onto the window, or press <b>Open</b> (<Key>{MOD} O</Key>).</li>
            <li>Opening another photo closes the current one <b>without saving</b>.</li>
          </Section>
          <Section title="2 · Mark the faces">
            <li>
              <b>Free-form</b> (<Key>F</Key>): hold the left mouse button and draw around a face. Let go and the shape closes by
              itself.
            </li>
            <li>
              <b>Ellipse</b> (<Key>E</Key>): drag from one corner to the other. Hold <Key>Shift</Key> for a circle.
            </li>
            <li>Mark as many areas as you need. Each one is blurred as soon as you let go.</li>
          </Section>
          <Section title="3 · Correct">
            <li>
              <b>Right-click inside an area</b> to delete just that area.
            </li>
            <li>
              <b>Undo</b> (<Key>{MOD} Z</Key>) removes the last area, <b>Clear</b> removes them all.
            </li>
            <li>
              <b>Blur strength</b>: higher hides more detail. <b>Feather</b>: how wide the soft edge around an area is, as a
              percentage of the area's size.
            </li>
            <li>
              <b>Outlines</b> shows the yellow dashed lines around the areas on screen. They are never saved.
            </li>
          </Section>
          <Section title="4 · Save">
            <li>
              <b>Save</b> (<Key>{MOD} S</Key>) writes a JPEG <b>in the same folder as the photo</b>, without asking, named with{' '}
              <b>_blurred</b> added: <i>IMG_0042.HEIC</i> → <i>IMG_0042_blurred.jpg</i>.
            </li>
            <li>
              Tick <b>Save to _blurred folder</b> (bottom right) to put the copy in a <b>_blurred</b> subfolder next to the photo
              instead: <i>_blurred/IMG_0042_blurred.jpg</i>. The folder is created if needed, and the choice is remembered.
            </li>
            <li>The original photo is never changed. A file with that name from an earlier save is replaced.</li>
            <li>The copy has no location (GPS), date or camera details.</li>
          </Section>
        </div>
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Got it</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
