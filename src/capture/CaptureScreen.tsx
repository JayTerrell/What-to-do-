import { back, param, replace } from '../router'
import { Recorder } from './Recorder'
import { saveCapture } from './queue'

/** Mic -> Record screen. "That's everything" saves the capture and swaps to its words screen. */
export function CaptureScreen({ userId }: { userId: string }) {
  // Onboarding's last step is a first brain dump: same flow, with a heading, and Skip instead of Cancel.
  const first = param('first') === '1'
  // Journal mode (from the Journal's "Add an entry"): the whole recording becomes one journal entry.
  const journal = param('journal') === '1'
  return (
    <Recorder
      {...(first && {
        title: "What's on your plate?",
        sub: 'Say it all at once: tasks, projects, things you want, things you keep thinking about. Out of order is fine.',
        footnote: "Nothing is saved until you've seen it.",
        cancelLabel: 'Skip',
      })}
      {...(journal && { title: "How'd today go?" })}
      onCancel={() => (first ? replace('/') : back('/'))}
      onFinish={async (r) => {
        const id = await saveCapture(userId, r, journal ? 'journal' : null)
        replace('/review', `?id=${id}`)
      }}
    />
  )
}
