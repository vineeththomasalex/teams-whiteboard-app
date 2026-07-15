import { useEffect, useRef, useState } from 'react'
import { useLiveShare } from './LiveShareContext'
/**
 * Additional interactions (no toolbar state change):
 * - Middle click (mouse button 1): Opens a fresh text input at the clicked point. Any active text input
 *   is committed first (if it has content). Does NOT change the selected tool in the toolbar.
 * - Right click + drag (mouse button 2): Temporarily erases using the configured eraser size, regardless
 *   of the currently selected tool. On mouse up the original tool/composite mode is restored.
 * - Context menu: Suppressed on the canvas to make right-drag erasing fluid.
 *
 * Notes:
 * - This approach avoids mutating the parent-facing drawingState.tool for transient gestures.
 * - Undo stack snapshots still occur for right-drag erasing because we reuse the normal stroke stop logic.
 */

interface PrivateCanvasProps {
  onCanvasReady?: (canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) => void
  onControlsReady?: (controls: any) => void
  isHost?: boolean
  userInfo?: {
    displayName?: string
    userPrincipalName?: string
    id?: string
    loginHint?: string
    userObjectId?: string
    aadObjectId?: string
  } | null
}

export interface DrawingState {
  tool: 'pen' | 'eraser' | 'text'
  color: string
  penSize: number
  eraserSize: number
  fontSize: number
  isDrawing: boolean
  lastPoint: { x: number; y: number } | null
}

export function PrivateCanvas({ onCanvasReady, onControlsReady, isHost = false, userInfo }: PrivateCanvasProps) {
  console.log('[PrivateCanvas] ===== COMPONENT MOUNT/RENDER =====', { userInfo })

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const contextRef = useRef<CanvasRenderingContext2D | null>(null)
  const textInputRef = useRef<HTMLInputElement>(null)
  const rightEraseRef = useRef(false) // tracks an in-progress right-button erase stroke

  // Component unmount cleanup logging
  useEffect(() => {
    console.log('[PrivateCanvas] Component mounted!')
    return () => {
      console.log('[PrivateCanvas] ===== COMPONENT UNMOUNTING =====')
    }
  }, [])

  // Live Share context
  const { bus, flags, loading: liveShareLoading } = useLiveShare()

  // Canvas editing state - private canvas should be enabled by default
  const [canvasEditingEnabled, setCanvasEditingEnabled] = useState(true)

  // Debug logging for canvas state changes
  useEffect(() => {
    console.log('[PrivateCanvas] Canvas editing enabled state changed to:', canvasEditingEnabled)
  }, [canvasEditingEnabled])

  // Undo/Redo stacks
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Save initial blank state on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      setUndoStack([canvas.toDataURL()]);
      setRedoStack([]);
    }
  }, []);

  // Save current canvas state to undo stack
  const saveToUndoStack = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      setUndoStack(prev => [...prev, canvas.toDataURL()]);
      setRedoStack([]); // Clear redo stack on new action
    }
  };

  const [drawingState, setDrawingState] = useState<DrawingState>({
    tool: 'pen',
    color: '#000000',
    penSize: 5,
    eraserSize: 20,
    fontSize: 16,
    isDrawing: false,
    lastPoint: null
  })
  const [textInput, setTextInput] = useState<{
    visible: boolean
    x: number
    y: number
    text: string
    fontSize: number
  }>({
    visible: false,
    x: 0,
    y: 0,
    text: '',
    fontSize: 16
  })

  /**
   * Commit active text input if it has content; otherwise hide it.
   * Returns true if a commit happened, false otherwise.
   */
  const commitOrHideActiveText = () => {
    if (!textInput.visible) return false
    if (textInput.text.trim()) {
      console.log('[PrivateCanvas] commitOrHideActiveText: committing text due to navigation away')
      commitText(textInput.text)
      return true
    }
    console.log('[PrivateCanvas] commitOrHideActiveText: hiding empty text input due to navigation away')
    setTextInput(prev => ({ ...prev, visible: false }))
    return false
  }

  useEffect(() => {
    console.log('[PrivateCanvas] ===== CANVAS INITIALIZATION STARTING =====')
    const canvas = canvasRef.current
    if (!canvas) {
      console.log('[PrivateCanvas] ❌ No canvas ref available!')
      return
    }
    console.log('[PrivateCanvas] ✅ Canvas ref found:', canvas)

    // Set up canvas
    const context = canvas.getContext('2d')
    if (!context) {
      console.log('[PrivateCanvas] ❌ Failed to get 2D context!')
      return
    }
    console.log('[PrivateCanvas] ✅ Canvas context obtained:', context)

    // Set canvas size to fill container - preserve existing content
    const resizeCanvas = () => {
      const rect = canvas.parentElement?.getBoundingClientRect()
      if (rect) {
        // Only resize if dimensions actually changed to prevent clearing content
        if (canvas.width !== rect.width || canvas.height !== rect.height) {
          // Save current canvas content before resize
          const imageData = context.getImageData(0, 0, canvas.width, canvas.height)

          canvas.width = rect.width
          canvas.height = rect.height

          // Restore canvas content after resize
          context.putImageData(imageData, 0, 0)

          // Set up drawing context properties
          context.lineCap = 'round'
          context.lineJoin = 'round'
          context.imageSmoothingEnabled = true
          console.log('[PrivateCanvas] Resized canvas to', canvas.width, canvas.height)
        }
      }
    }

    // Initial setup
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.imageSmoothingEnabled = true

    resizeCanvas()
    window.addEventListener('resize', resizeCanvas)

    contextRef.current = context
    console.log('[PrivateCanvas] ✅ Canvas initialized successfully!', {
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      hasContext: !!context,
      contextRef: !!contextRef.current
    })
    console.log('[PrivateCanvas] ===== CANVAS INITIALIZATION COMPLETE =====')
    onCanvasReady?.(canvas, context)

    return () => {
      window.removeEventListener('resize', resizeCanvas)
    }
  }, [onCanvasReady])

  // Live Share event listeners
  useEffect(() => {
    if (!bus || liveShareLoading) {
      console.log('[PrivateCanvas] Live Share bus not ready yet, skipping event listener setup')
      return
    }

    console.log('[PrivateCanvas] Setting up Live Share event listeners')

    const handleLiveShareEvent = (event: any) => {
      console.log('[PrivateCanvas] Received Live Share event:', event)

      switch (event.type) {
        case 'clearAll':
          console.log('[PrivateCanvas] Handling clearAll event')
          clearCanvas()
          break

        case 'enableCanvas':
          console.log('[PrivateCanvas] Ignoring enableCanvas event - private canvas should always be enabled')
          // Private canvases should not be controlled by collaborative editing state
          break

        case 'disableCanvas':
          console.log('[PrivateCanvas] Ignoring disableCanvas event - private canvas should always be enabled')
          // Private canvases should not be controlled by collaborative editing state
          break

        case 'shareCanvas':
          console.log('[PrivateCanvas] Handling shareCanvas event - exporting canvas data')
          const canvasData = exportCanvasData()
          if (canvasData && bus) {
            // Send back the canvas data to the stage
            bus.send({
              type: 'canvasData',
              ...canvasData
            })
            console.log('[PrivateCanvas] Canvas data sent to stage for user:', canvasData.userName)
          }
          break

        case 'send-content-to-all':
          console.log('[PrivateCanvas] Handling send-content-to-all event')
          // Only host should export and broadcast their canvas content
          if (isHost) {
            console.log('[PrivateCanvas] Host detected - exporting canvas content to share with all')
            const hostCanvasData = exportCanvasData()
            if (hostCanvasData && bus) {
              // Broadcast the host's canvas content to all clients
              bus.send({
                type: 'host-canvas-content',
                ...hostCanvasData,
                isFromHost: true
              })
              console.log('[PrivateCanvas] Host canvas content broadcasted to all clients')
            }
          } else {
            console.log('[PrivateCanvas] Non-host user - will wait for host canvas content to apply')
          }
          break

        case 'host-canvas-content':
          console.log('[PrivateCanvas] Received host canvas content')
          // Only apply if this is not the host (host doesn't overwrite their own canvas)
          if (!isHost && event.isFromHost) {
            console.log('[PrivateCanvas] Applying host canvas content to overwrite current canvas')
            importCanvasData(event)
          } else {
            console.log('[PrivateCanvas] Ignoring host canvas content - either this is the host or content not from host')
          }
          break

        default:
          console.log('[PrivateCanvas] Unhandled Live Share event type:', event.type)
      }
    }

    // Subscribe to Live Share events
    bus.on('received', handleLiveShareEvent)

    return () => {
      console.log('[PrivateCanvas] Cleaning up Live Share event listeners')
      bus.off('received', handleLiveShareEvent)
    }
  }, [bus, isHost, liveShareLoading, textInput.visible, textInput.text])

  // Initialize canvas editing state - Private canvas should always be enabled
  useEffect(() => {
    // Private canvas should always remain enabled regardless of Live Share collaborative state
    // This ensures private drawing spaces work independently of collaborative editing controls
    console.log('[PrivateCanvas] Ensuring private canvas is always enabled')
    setCanvasEditingEnabled(true)
  }, [flags, liveShareLoading])

  // Force canvas reinitialization after a delay (fix for stage reopening issues)
  useEffect(() => {
    const reinitTimer = setTimeout(() => {
      const canvas = canvasRef.current
      const context = contextRef.current
      if (canvas && context) {
        console.log('[PrivateCanvas] Force reinitializing canvas after delay...')

        // Force a resize to ensure canvas is properly sized
        const rect = canvas.parentElement?.getBoundingClientRect()
        if (rect && (canvas.width === 0 || canvas.height === 0 || canvas.width !== rect.width || canvas.height !== rect.height)) {
          console.log('[PrivateCanvas] Canvas has invalid size, forcing resize:', {
            currentSize: { width: canvas.width, height: canvas.height },
            targetSize: { width: rect.width, height: rect.height }
          })

          canvas.width = rect.width
          canvas.height = rect.height

          // Reinitialize context properties
          context.lineCap = 'round'
          context.lineJoin = 'round'
          context.imageSmoothingEnabled = true

          console.log('[PrivateCanvas] ✅ Canvas force reinitialized successfully!')
        } else {
          console.log('[PrivateCanvas] Canvas size appears correct, no reinitialization needed')
        }
      }
    }, 1000) // Wait 1 second after component mount

    return () => clearTimeout(reinitTimer)
  }, []) // Only run once on mount

  const getCanvasPoint = (event: React.MouseEvent | React.TouchEvent): { x: number; y: number } => {
    const canvas = canvasRef.current
    if (!canvas) {
      console.log('[PrivateCanvas] ❌ getCanvasPoint: No canvas ref!')
      return { x: 0, y: 0 }
    }

    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    console.log('[PrivateCanvas] getCanvasPoint: canvas state check', {
      hasCanvas: !!canvas,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      rectWidth: rect.width,
      rectHeight: rect.height,
      scaleX,
      scaleY,
      hasContext: !!contextRef.current
    })

    if ('touches' in event && event.touches.length > 0) {
      // Touch event
      const point = {
        x: (event.touches[0].clientX - rect.left) * scaleX,
        y: (event.touches[0].clientY - rect.top) * scaleY
      }
      console.log('[PrivateCanvas] Touch point:', point, 'from', event.touches[0].clientX, event.touches[0].clientY)
      return point
    } else {
      // Mouse event
      const mouseEvent = event as React.MouseEvent
      const point = {
        x: (mouseEvent.clientX - rect.left) * scaleX,
        y: (mouseEvent.clientY - rect.top) * scaleY
      }
      console.log('[PrivateCanvas] Mouse point:', point, 'from', mouseEvent.clientX, mouseEvent.clientY)
      return point
    }
  }

  const handleTextInput = (event: React.MouseEvent | React.TouchEvent) => {
    console.log('[PrivateCanvas] handleTextInput called, current textInput visible:', textInput.visible, 'text:', textInput.text)

    // Private canvas should always allow text input
    // if (!canvasEditingEnabled) {
    //   console.log('[PrivateCanvas] Canvas editing is disabled, preventing text input')
    //   return
    // }

    // If there's an existing text input, commit it first
    if (textInput.visible && textInput.text.trim()) {
      console.log('[PrivateCanvas] Committing existing text before creating new input:', textInput.text)
      commitText(textInput.text)
    }

    const point = getCanvasPoint(event)
    const canvas = canvasRef.current
    if (!canvas) return

    // Get canvas position relative to viewport
    const canvasRect = canvas.getBoundingClientRect()
    const displayX = canvasRect.left + (point.x * canvasRect.width / canvas.width)
    const displayY = canvasRect.top + (point.y * canvasRect.height / canvas.height)

    // Show text input at clicked position
    setTextInput({
      visible: true,
      x: displayX,
      y: displayY,
      text: '',
      fontSize: drawingState.fontSize
    })

    // Focus the input after a short delay to ensure it's rendered
    setTimeout(() => {
      textInputRef.current?.focus()
    }, 10)

    console.log('[PrivateCanvas] Showing text input at', { point, displayX, displayY })
  }

  const commitText = (textToCommit?: string) => {
    saveToUndoStack();
    const context = contextRef.current
    const canvas = canvasRef.current

    // Use current textInput state or provided text
    const finalText = textToCommit || textInput.text
    const finalFontSize = textInput.fontSize
    const finalX = textInput.x
    const finalY = textInput.y

    // Always hide the input first
    console.log('[PrivateCanvas] commitText: Hiding text input, finalText:', finalText)
    setTextInput(prev => ({ ...prev, visible: false }))

    // Only draw text if there's actually text to draw
    if (!finalText.trim() || !context || !canvas) {
      console.log('[PrivateCanvas] No text to commit or missing context/canvas')
      return
    }

    // Convert display coordinates back to canvas coordinates
    const canvasRect = canvas.getBoundingClientRect()
    const canvasX = ((finalX - canvasRect.left) / canvasRect.width) * canvas.width
    const canvasY = ((finalY - canvasRect.top) / canvasRect.height) * canvas.height

    // Set text properties
    context.globalCompositeOperation = 'source-over'
    context.fillStyle = drawingState.color
    context.font = `${finalFontSize}px "Comic Sans MS", cursive, sans-serif`
    context.textAlign = 'left'
    context.textBaseline = 'top'
    context.globalAlpha = 1

    // Draw the text
  context.fillText(finalText, canvasX, canvasY)
    console.log('[PrivateCanvas] Added text:', finalText, 'at', { canvasX, canvasY }, 'fontSize:', finalFontSize)
  }

  const handleTextInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commitText()
    } else if (e.key === 'Escape') {
      // Cancel without committing text
      console.log('[PrivateCanvas] handleTextInputKeyDown: Escape pressed, hiding text input with text:', textInput.text)
      setTextInput(prev => ({ ...prev, visible: false }))
    }
  }

  const handleTextInputWheel = (e: React.WheelEvent<HTMLInputElement>) => {
    e.preventDefault()
    const delta = e.deltaY > 0 ? -2 : 2 // Invert scroll direction for intuitive sizing
    const newSize = Math.max(10, Math.min(72, textInput.fontSize + delta))
    setTextInput(prev => ({ ...prev, fontSize: newSize }))
    console.log('[PrivateCanvas] Mouse wheel font size changed to:', newSize)
  }

  const handleTextInputBlur = (event: React.FocusEvent) => {
    console.log('[PrivateCanvas] handleTextInputBlur called! Event target:', event.target)
    // Use setTimeout to ensure this runs after any other state updates
    setTimeout(() => {
      // Get text from both the event target and the ref to ensure we capture it
      const eventText = (event.target as HTMLInputElement).value || ''
      const refText = textInputRef.current?.value || ''
      const stateText = textInput.text || ''

      // Use the longest/most complete text we can find
      const currentText = eventText || refText || stateText

      console.log('[PrivateCanvas] Blur event - eventText:', eventText, 'refText:', refText, 'stateText:', stateText, 'using:', currentText)

      if (currentText.trim()) {
        commitText(currentText)
      } else {
        // If no text, just hide the input
        console.log('[PrivateCanvas] handleTextInputBlur: No text to commit, hiding text input')
        setTextInput(prev => ({ ...prev, visible: false }))
      }
    }, 0)
  }

  const startDrawing = (event: React.MouseEvent | React.TouchEvent) => {
    event.preventDefault()

    console.log('[PrivateCanvas] startDrawing called - PRIVATE CANVAS ALWAYS ENABLED, tool:', drawingState.tool)

    // Private canvas should always allow drawing - ignore canvasEditingEnabled state
    // if (!canvasEditingEnabled) {
    //   console.log('[PrivateCanvas] Canvas editing is disabled, preventing drawing')
    //   return
    // }

    const point = getCanvasPoint(event)
    console.log('[PrivateCanvas] Start drawing at', point, 'with state', drawingState)

    // Handle text tool differently
    if (drawingState.tool === 'text') {
      handleTextInput(event)
      return
    }

    // If a floating text input is open (created by middle click) commit/hide it before starting stroke
    commitOrHideActiveText()

    setDrawingState(prev => ({
      ...prev,
      isDrawing: true,
      lastPoint: point
    }))

    const context = contextRef.current
    if (!context) {
      console.log('[PrivateCanvas] ❌ No context available for drawing!')
      return
    }
    console.log('[PrivateCanvas] ✅ Context available, starting drawing with tool:', drawingState.tool)

    // Set drawing properties based on current tool
    switch (drawingState.tool) {
      case 'pen':
        context.globalCompositeOperation = 'source-over'
        context.strokeStyle = drawingState.color
        context.lineWidth = drawingState.penSize
        context.globalAlpha = 1
        break
      case 'eraser':
        context.globalCompositeOperation = 'destination-out'
        context.lineWidth = drawingState.eraserSize
        break
    }

    context.beginPath()
    context.moveTo(point.x, point.y)
  }

  const draw = (event: React.MouseEvent | React.TouchEvent) => {
    if (!drawingState.isDrawing || drawingState.tool === 'text') {
      // Allow right-drag erase even if tool isn't eraser
      if (!rightEraseRef.current) return
    }

    event.preventDefault()
    const point = getCanvasPoint(event)
    const context = contextRef.current
    if (!context) return

    // Normal drawing or temporary right-erase
    context.lineTo(point.x, point.y)
    context.stroke()
    console.log('[PrivateCanvas] Draw to', point, rightEraseRef.current ? '(right-erase)' : '')

    setDrawingState(prev => ({ ...prev, lastPoint: point }))
  }

  const stopDrawing = () => {
    // Save to undo stack before ending the stroke
    if (drawingState.isDrawing) {
      saveToUndoStack();
    }
    setDrawingState(prev => ({
      ...prev,
      isDrawing: false,
      lastPoint: null
    }))

    const context = contextRef.current
    const canvas = canvasRef.current
    if (!context || !canvas) return

    context.beginPath()
    if (rightEraseRef.current) {
      // Reset composite mode after temporary erase
      context.globalCompositeOperation = 'source-over'
      rightEraseRef.current = false
    }
    console.log('[PrivateCanvas] Stop drawing')
  }

  const clearCanvas = () => {
    saveToUndoStack();
    const context = contextRef.current
    const canvas = canvasRef.current
    if (!context || !canvas) return
    context.clearRect(0, 0, canvas.width, canvas.height)
    console.log('[PrivateCanvas] Canvas cleared')
  }

  const exportCanvasData = () => {
    const canvas = canvasRef.current
    if (!canvas) {
      console.log('[PrivateCanvas] Cannot export canvas data - no canvas ref')
      return null
    }

    try {
      // Get canvas as base64 data URL
      const imageData = canvas.toDataURL('image/png')
      const canvasData = {
        imageData,
        width: canvas.width,
        height: canvas.height,
        userName: userInfo?.displayName || userInfo?.userPrincipalName || 'Unknown User',
        userId: userInfo?.id || userInfo?.userObjectId || userInfo?.aadObjectId || 'unknown',
        timestamp: Date.now()
      }

      console.log('[PrivateCanvas] Exported canvas data for user:', canvasData.userName)
      return canvasData
    } catch (error) {
      console.error('[PrivateCanvas] Error exporting canvas data:', error)
      return null
    }
  }

  const importCanvasData = (canvasData: any) => {
    const canvas = canvasRef.current
    const context = contextRef.current

    if (!canvas || !context || !canvasData?.imageData) {
      console.log('[PrivateCanvas] Cannot import canvas data - missing canvas, context, or image data')
      return
    }

    console.log('[PrivateCanvas] Importing canvas data from:', canvasData.userName || 'Unknown User')

    try {
      // Save current state to undo stack before overwriting
      saveToUndoStack()

      // Create image from the data URL
      const img = new window.Image()
      img.onload = () => {
        // Clear the current canvas
        context.clearRect(0, 0, canvas.width, canvas.height)

        // Draw the imported image, scaling it to fit the current canvas size
        context.drawImage(img, 0, 0, canvas.width, canvas.height)

        console.log('[PrivateCanvas] ✅ Canvas content successfully imported and applied')
      }

      img.onerror = (error) => {
        console.error('[PrivateCanvas] ❌ Failed to load imported image:', error)
      }

      img.src = canvasData.imageData
    } catch (error) {
      console.error('[PrivateCanvas] ❌ Error importing canvas data:', error)
    }
  }

  // Undo/Redo logic
  const undo = () => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    setUndoStack(prev => {
      if (prev.length <= 1 || !canvas || !context) {
        console.log('[PrivateCanvas] Undo: nothing to undo. Undo stack length:', prev.length);
        return prev;
      }
      const redoLength = redoStack.length;
      setRedoStack(r => [canvas.toDataURL(), ...r]);
      const last = prev[prev.length - 2];
      const img = new window.Image();
      img.onload = () => {
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.drawImage(img, 0, 0, canvas.width, canvas.height);
        console.log('[PrivateCanvas] Undo: restored previous state. Undo stack length:', prev.length - 1, 'Redo stack length:', redoLength + 1);
      };
      img.src = last;
      return prev.slice(0, -1);
    });
  };

  const redo = () => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    setRedoStack(prev => {
      if (prev.length === 0 || !canvas || !context) {
        console.log('[PrivateCanvas] Redo: nothing to redo. Redo stack length:', prev.length);
        return prev;
      }
      setUndoStack(u => {
        const img = new window.Image();
        img.onload = () => {
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(img, 0, 0, canvas.width, canvas.height);
          console.log('[PrivateCanvas] Redo: restored next state. Undo stack length:', u.length + 1, 'Redo stack length:', prev.length - 1);
        };
        img.src = prev[0];
        return [...u, prev[0]];
      });
      return prev.slice(1);
    });
  };

  // Expose methods for parent component to control drawing
  const setTool = (tool: DrawingState['tool']) => {
    console.log('[PrivateCanvas] Tool change requested to', tool, 'current textInput visible:', textInput.visible, 'text:', textInput.text)

    // If there's an active text input, commit it before changing tools
    if (textInput.visible && textInput.text.trim()) {
      console.log('[PrivateCanvas] Committing active text before tool change:', textInput.text)
      commitText(textInput.text)
    } else if (textInput.visible) {
      console.log('[PrivateCanvas] Hiding empty text input before tool change')
      setTextInput(prev => ({ ...prev, visible: false }))
    }

    setDrawingState(prev => {
      console.log('[PrivateCanvas] Tool changed to', tool)
      return { ...prev, tool }
    })
  }

  const setColor = (color: string) => {
    commitOrHideActiveText()
    setDrawingState(prev => {
      console.log('[PrivateCanvas] Color changed to', color)
      return { ...prev, color }
    })
  }

  const setPenSize = (size: number) => {
    commitOrHideActiveText()
    setDrawingState(prev => {
      console.log('[PrivateCanvas] Pen size changed to', size)
      return { ...prev, penSize: size }
    })
  }

  const setEraserSize = (size: number) => {
    commitOrHideActiveText()
    setDrawingState(prev => {
      console.log('[PrivateCanvas] Eraser size changed to', size)
      return { ...prev, eraserSize: size }
    })
  }

  const setFontSize = (size: number) => {
    commitOrHideActiveText()
    setDrawingState(prev => {
      console.log('[PrivateCanvas] Font size changed to', size)
      return { ...prev, fontSize: size }
    })
  }

  // Expose controls to parent component - only run once on mount to avoid canvas resets
  useEffect(() => {
    const controls = {
      setTool,
      setColor,
      setPenSize,
      setEraserSize,
      setFontSize,
      clearCanvas,
      undo,
      redo,
      drawingState
    }
    console.log('[PrivateCanvas] Exposing controls to parent (one time only)')
    onControlsReady?.(controls)
  }, []) // Empty dependency array - only run once on mount

  // Update the parent with current drawing state separately, without triggering canvas reset
  useEffect(() => {
    if (onControlsReady) {
      const controls = {
        setTool,
        setColor,
        setPenSize,
        setEraserSize,
        setFontSize,
        clearCanvas,
        undo,
        redo,
        drawingState
      }
      onControlsReady(controls)
    }
  }, [drawingState.tool, drawingState.penSize, drawingState.eraserSize, drawingState.fontSize, drawingState.color]) // Only update when these specific properties change

  // Outside click listener to commit/hide text input when clicking outside the active input and canvas
  useEffect(() => {
    if (!textInput.visible) return
    const handleDocMouseDown = (e: MouseEvent) => {
      const canvasEl = canvasRef.current
      const inputEl = textInputRef.current
      if (!canvasEl) return
      if (inputEl && (inputEl === e.target || inputEl.contains(e.target as Node))) return
      if (canvasEl === e.target || canvasEl.contains(e.target as Node)) return
      // Click outside both canvas and input => commit/hide
      commitOrHideActiveText()
    }
    document.addEventListener('mousedown', handleDocMouseDown)
    return () => document.removeEventListener('mousedown', handleDocMouseDown)
  }, [textInput.visible, textInput.text, textInput.x, textInput.y])

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => {
          // Suppress default context menu to allow right-drag erase
          e.preventDefault()
        }}
        onMouseDown={(e) => {
          console.log('[PrivateCanvas] Mouse down event - button:', e.button, 'PRIVATE CANVAS ALWAYS ENABLED')

          // Private canvas should always allow interaction - ignore canvasEditingEnabled state
          // if (!canvasEditingEnabled) {
          //   console.log('[PrivateCanvas] Canvas editing is disabled, preventing mouse interaction')
          //   return
          // }

          // Middle click => new text input (button 1)
          if (e.button === 1) {
            e.preventDefault()
            // Commit any active text first
            if (textInput.visible && textInput.text.trim()) {
              commitText(textInput.text)
            }
            handleTextInput(e)
            return
          }
          // Right click drag => temporary erase using eraser size
            if (e.button === 2) {
              e.preventDefault()
              const point = getCanvasPoint(e)
              const context = contextRef.current
              if (context) {
                rightEraseRef.current = true
                setDrawingState(prev => ({ ...prev, isDrawing: true, lastPoint: point }))
                context.globalCompositeOperation = 'destination-out'
                context.lineWidth = drawingState.eraserSize
                context.beginPath()
                context.moveTo(point.x, point.y)
              }
              return
            }
          startDrawing(e)
        }}
        onMouseMove={(e) => {
          draw(e)
        }}
        onMouseUp={(e) => {
          console.log('[PrivateCanvas] Mouse up event', e)
          stopDrawing()
        }}
        onMouseLeave={(e) => {
          console.log('[PrivateCanvas] Mouse leave event', e)
          stopDrawing()
        }}
        onTouchStart={(e) => {
          console.log('[PrivateCanvas] Touch start event - PRIVATE CANVAS ALWAYS ENABLED')
          // Private canvas should always allow touch interaction
          // if (!canvasEditingEnabled) {
          //   console.log('[PrivateCanvas] Canvas editing is disabled, preventing touch interaction')
          //   return
          // }
          startDrawing(e)
        }}
        onTouchMove={(e) => {
          console.log('[PrivateCanvas] Touch move event', e)
          draw(e)
        }}
        onTouchEnd={(e) => {
          console.log('[PrivateCanvas] Touch end event', e)
          stopDrawing()
        }}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none', // Prevent scrolling on touch
          cursor: drawingState.tool === 'eraser' ? 'grab' :
                  drawingState.tool === 'text' ? 'text' :
                  'url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'24\' height=\'24\' viewBox=\'0 0 24 24\'%3E%3Cpath fill=\'%23000\' d=\'M20.71 7.04c.39-.39.39-1.04 0-1.41l-2.34-2.34c-.37-.39-1.02-.39-1.41 0l-1.84 1.83 3.75 3.75M3 17.25V21h3.75L17.81 9.93l-3.75-3.75L3 17.25z\'/%3E%3C/svg%3E") 2 22, crosshair'
        }}
      />

      {/* Canvas disabled overlay - REMOVED for private canvas since it should always be enabled */}
      {/*
      {!canvasEditingEnabled && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          zIndex: 100
        }}>
          <div style={{
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            color: 'white',
            padding: '8px 16px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: 'bold'
          }}>
            Canvas editing is disabled
          </div>
        </div>
      )}
      */}

      {/* Text input overlay with mouse wheel resize */}
      {textInput.visible && (
        <div style={{
          position: 'fixed',
          left: textInput.x,
          top: textInput.y - 30, // Position message above input
          zIndex: 1000
        }}>
          {/* Instruction message */}
          <div style={{
            background: 'rgba(0, 0, 0, 0.8)',
            color: 'white',
            padding: '2px 6px',
            borderRadius: '4px',
            fontSize: '11px',
            marginBottom: '2px',
            whiteSpace: 'nowrap'
          }}>
            Mouse wheel to resize ({textInput.fontSize}px)
          </div>

          {/* Text input */}
          <input
            ref={textInputRef}
            type="text"
            value={textInput.text}
            onChange={(e) => setTextInput(prev => ({ ...prev, text: e.target.value }))}
            onKeyDown={handleTextInputKeyDown}
            onBlur={handleTextInputBlur}
            onWheel={handleTextInputWheel}
            style={{
              border: 'none',
              borderRadius: '0',
              padding: '0',
              fontSize: `${textInput.fontSize}px`,
              fontFamily: '"Comic Sans MS", cursive, sans-serif',
              color: drawingState.color,
              backgroundColor: 'transparent',
              outline: 'none',
              minWidth: '120px'
            }}
            placeholder="Type text..."
          />
        </div>
      )}
    </div>
  )
}