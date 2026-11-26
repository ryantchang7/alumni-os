import { requireFounderOr404 } from '@/lib/auth/founder-page-gate'
import ClubNoteClient from './ClubNoteClient'

export default async function ClubNotePage() {
  await requireFounderOr404()
  return <ClubNoteClient />
}
