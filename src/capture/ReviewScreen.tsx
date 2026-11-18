import { param } from '../router'
import { CaptureFlow } from './CaptureFlow'

/** /review?id=… : the words and review screens for one capture (just recorded, or opened from You). */
export function ReviewScreen({ userId }: { userId: string }) {
  const id = param('id')
  return id ? <CaptureFlow key={id} id={id} userId={userId} /> : null
}
