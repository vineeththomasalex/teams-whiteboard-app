import { useState, useCallback } from 'react'
import { PrivateCanvas } from './PrivateCanvas'
import { PrivateToolbar } from './PrivateToolbar'
import { HostActionsButton } from './HostActionsButton'
import { LiveShareProvider } from './LiveShareContext'

interface PrivateWhiteboardAppProps {
  userInfo?: {
    displayName?: string
    userPrincipalName?: string
    id?: string
    loginHint?: string
    userObjectId?: string
    aadObjectId?: string
  } | null
  meetingInfo?: {
    title?: string
    organizer?: { displayName?: string; userPrincipalName?: string; id?: string }
    isOrganizer?: boolean
  } | null
}

export function PrivateWhiteboardApp({ userInfo, meetingInfo }: PrivateWhiteboardAppProps) {
  const [canvasControls, setCanvasControls] = useState<any>(null)

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) => {
    console.log('[PrivateWhiteboardApp] Canvas ready:', canvas.width, 'x', canvas.height, canvas, context)
  }, [])

  const handleControlsReady = useCallback((controls: any) => {
    console.log('[PrivateWhiteboardApp] Controls ready:', controls)
    setCanvasControls(controls)
  }, [])

  console.log('[PrivateWhiteboardApp] Render', { canvasControls })

  return (
    <LiveShareProvider>
      <div className="whiteboard-container private-whiteboard">
        {canvasControls && (
          <PrivateToolbar canvasControls={canvasControls} userInfo={userInfo} meetingInfo={meetingInfo} />
        )}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          {/* Meeting info icon */}
          <HostActionsButton/>
          <div className="canvas-area">
            <div className="canvas-container">
              <PrivateCanvas
                onCanvasReady={handleCanvasReady}
                onControlsReady={handleControlsReady}
                isHost={Boolean(meetingInfo?.isOrganizer)}
                userInfo={userInfo}
              />
            </div>
          </div>
        </div>
      </div>
    </LiveShareProvider>
  )
}