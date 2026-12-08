import { Link } from 'react-router-dom'

import { EmptyState } from '../components/Feedback'

export function NotFoundPage() {
  return (
    <EmptyState title="Page not found">
      <Link to="/" className="text-indigo-600 hover:underline">
        Go to dashboard
      </Link>
    </EmptyState>
  )
}
