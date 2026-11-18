import { back, replace } from '../router'
import { Recorder } from './Recorder'
import { saveCapture } from './queue'

/** Mic -> Record screen. "That's everything" saves the capture and swaps to its words screen. */
export function CaptureScreen({ userId }: { userId: string }) {
  return (
    <Recorder
      onCancel={() => back('/')}
      onFinish={async (r) => {
        const id = await saveCapture(userId, r)
        replace('/review', `?id=${id}`)
      }}
    />
  )
}
