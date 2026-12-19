import type { Metadata } from 'next'
import SessionsClient from './SessionsClient'
export const metadata: Metadata = { title: 'Sessions' }
export default function SessionsPage() {
  return <main className="min-h-dvh"><SessionsClient /></main>
}
