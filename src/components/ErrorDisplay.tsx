interface ErrorDisplayProps {
  error: Error
}

export function ErrorDisplay({ error }: ErrorDisplayProps) {
  return (
    <div className="error-container">
      <h2>Something went wrong</h2>
      <p>{error.message}</p>
      <button onClick={() => window.location.reload()}>
        Reload App
      </button>
    </div>
  )
}