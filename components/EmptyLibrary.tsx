import { AddFeedForm } from './AddFeedForm'

/** A fresh library: the first subscription is the only thing to do. */
export function EmptyLibrary() {
  return (
    <div className="mx-auto max-w-xl space-y-4 py-16">
      <h1 className="text-xl font-bold">Add your first subscription</h1>
      <AddFeedForm />
    </div>
  )
}
