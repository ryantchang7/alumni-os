import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import PrivacyControlsClient from './PrivacyControlsClient'

export const metadata: Metadata = {
  title: 'Your data',
  description: 'Download everything the Clubhouse holds about you, or delete it.',
}

export default async function AccountPrivacyPage() {
  const session = await auth()
  if (!session?.accountId) redirect('/login?next=/account/privacy')
  return <PrivacyControlsClient />
}
