import { useState, useEffect } from 'react'

interface PrivateToolbarProps {
  canvasControls: {
    setTool: (tool: 'pen' | 'eraser' | 'text') => void
    setColor: (color: string) => void
    setPenSize: (size: number) => void
    setEraserSize: (size: number) => void
    setFontSize: (size: number) => void
    clearCanvas: () => void
    undo?: () => void
    redo?: () => void
    drawingState: {
      tool: 'pen' | 'eraser' | 'text'
      color: string
      penSize: number
      eraserSize: number
      fontSize: number
    }
  }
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
    host?: { displayName?: string; userPrincipalName?: string; id?: string }
  } | null
}

export function PrivateToolbar({ canvasControls, userInfo, meetingInfo }: PrivateToolbarProps) {
  const { setTool, setColor, setPenSize, setEraserSize, setFontSize, clearCanvas, drawingState } = canvasControls
  const [showPenSlider, setShowPenSlider] = useState(false)
  const [showEraserSlider, setShowEraserSlider] = useState(false)
  const [showTextSlider, setShowTextSlider] = useState(false)
  const [penSliderTimeout, setPenSliderTimeout] = useState<NodeJS.Timeout | null>(null)
  const [eraserSliderTimeout, setEraserSliderTimeout] = useState<NodeJS.Timeout | null>(null)
  const [textSliderTimeout, setTextSliderTimeout] = useState<NodeJS.Timeout | null>(null)

  const handleToolChange = (tool: 'pen' | 'eraser' | 'text') => {
    console.log('[PrivateToolbar] Tool button clicked:', tool)
    setTool(tool)
  }

  const handleColorChange = (color: string) => {
    console.log('[PrivateToolbar] Color button clicked:', color)
    setColor(color)
  }

  const handlePenSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const size = Number(e.target.value)
    console.log('[PrivateToolbar] Pen size changed:', size)
    // Auto-select pen tool when slider is used
    if (drawingState.tool !== 'pen') {
      handleToolChange('pen')
    }
    setPenSize(size)
  }

  const handleEraserSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const size = Number(e.target.value)
    console.log('[PrivateToolbar] Eraser size changed:', size)
    // Auto-select eraser tool when slider is used
    if (drawingState.tool !== 'eraser') {
      handleToolChange('eraser')
    }
    setEraserSize(size)
  }

  const handleFontSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const size = Number(e.target.value)
    console.log('[PrivateToolbar] Font size changed:', size)
    // Auto-select text tool when slider is used
    if (drawingState.tool !== 'text') {
      handleToolChange('text')
    }
    setFontSize(size)
  }

  const handleClear = () => {
    console.log('[PrivateToolbar] Clear button clicked')
    clearCanvas()
  }

  const handleUndo = () => {
    console.log('[PrivateToolbar] Undo button clicked');
    if (canvasControls.undo) {
      console.log('[PrivateToolbar] Calling canvasControls.undo');
      canvasControls.undo();
      console.log('[PrivateToolbar] canvasControls.undo call finished');
    } else {
      console.log('[PrivateToolbar] canvasControls.undo is not defined');
    }
  };
  const handleRedo = () => {
    console.log('[PrivateToolbar] Redo button clicked');
    if (canvasControls.redo) {
      console.log('[PrivateToolbar] Calling canvasControls.redo');
      canvasControls.redo();
      console.log('[PrivateToolbar] canvasControls.redo call finished');
    } else {
      console.log('[PrivateToolbar] canvasControls.redo is not defined');
    }
  };

  const handlePenSliderEnter = () => {
    if (penSliderTimeout) {
      clearTimeout(penSliderTimeout)
      setPenSliderTimeout(null)
    }
    // Close other sliders immediately
    setShowEraserSlider(false)
    setShowTextSlider(false)
    if (eraserSliderTimeout) {
      clearTimeout(eraserSliderTimeout)
      setEraserSliderTimeout(null)
    }
    if (textSliderTimeout) {
      clearTimeout(textSliderTimeout)
      setTextSliderTimeout(null)
    }
    setShowPenSlider(true)
  }

  const handlePenSliderLeave = () => {
    const timeout = setTimeout(() => {
      setShowPenSlider(false)
    }, 300) // 1 second delay
    setPenSliderTimeout(timeout)
  }

  const handleEraserSliderEnter = () => {
    if (eraserSliderTimeout) {
      clearTimeout(eraserSliderTimeout)
      setEraserSliderTimeout(null)
    }
    // Close other sliders immediately
    setShowPenSlider(false)
    setShowTextSlider(false)
    if (penSliderTimeout) {
      clearTimeout(penSliderTimeout)
      setPenSliderTimeout(null)
    }
    if (textSliderTimeout) {
      clearTimeout(textSliderTimeout)
      setTextSliderTimeout(null)
    }
    setShowEraserSlider(true)
  }

  const handleEraserSliderLeave = () => {
    const timeout = setTimeout(() => {
      setShowEraserSlider(false)
    }, 1000) // 1 second delay
    setEraserSliderTimeout(timeout)
  }

  const handleTextSliderEnter = () => {
    if (textSliderTimeout) {
      clearTimeout(textSliderTimeout)
      setTextSliderTimeout(null)
    }
    // Close other sliders immediately
    setShowPenSlider(false)
    setShowEraserSlider(false)
    if (penSliderTimeout) {
      clearTimeout(penSliderTimeout)
      setPenSliderTimeout(null)
    }
    if (eraserSliderTimeout) {
      clearTimeout(eraserSliderTimeout)
      setEraserSliderTimeout(null)
    }
    setShowTextSlider(true)
  }

  const handleTextSliderLeave = () => {
    const timeout = setTimeout(() => {
      setShowTextSlider(false)
    }, 1000) // 1 second delay
    setTextSliderTimeout(timeout)
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canvasControls]);

  return (
    <div className="toolbar">
      {/* Drawing Tools */}
      <div className="tool-group">
        <label style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '5px' }}>Tools:</label>

        {/* Pen with hover slider */}
        <div
          style={{ position: 'relative', display: 'block', width: '100%' }}
          onMouseEnter={handlePenSliderEnter}
          onMouseLeave={handlePenSliderLeave}
        >
          <button
            className={drawingState.tool === 'pen' ? 'selected' : ''}
            onClick={() => handleToolChange('pen')}
            style={{
              padding: '8px 12px',
              margin: '2px 0',
              border: drawingState.tool === 'pen' ? '2px solid #0078d4' : '1px solid #ccc',
              borderRadius: '4px',
              background: drawingState.tool === 'pen' ? '#e6f3ff' : 'white',
              cursor: 'pointer',
              width: '100%',
              textAlign: 'left'
            }}
          >
            ✏️ Pen
          </button>
          {showPenSlider && (
            <div style={{
              position: 'absolute',
              top: '0',
              left: '100%',
              marginLeft: '5px',
              zIndex: 10,
              background: 'white',
              border: '1px solid #ccc',
              borderRadius: '4px',
              padding: '8px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <input
                type="range"
                min="1"
                max="10"
                value={drawingState.penSize}
                onChange={handlePenSizeChange}
                style={{ width: '80px' }}
              />
              <div style={{ fontSize: '12px', textAlign: 'center' }}>{drawingState.penSize}px</div>
            </div>
          )}
        </div>

        {/* Eraser with hover slider */}
        <div
          style={{ position: 'relative', display: 'block', width: '100%' }}
          onMouseEnter={handleEraserSliderEnter}
          onMouseLeave={handleEraserSliderLeave}
        >
          <button
            className={drawingState.tool === 'eraser' ? 'selected' : ''}
            onClick={() => handleToolChange('eraser')}
            style={{
              padding: '8px 12px',
              margin: '2px 0',
              border: drawingState.tool === 'eraser' ? '2px solid #0078d4' : '1px solid #ccc',
              borderRadius: '4px',
              background: drawingState.tool === 'eraser' ? '#e6f3ff' : 'white',
              cursor: 'pointer',
              width: '100%',
              textAlign: 'left'
            }}
          >
            🧽 Eraser
          </button>
          {showEraserSlider && (
            <div style={{
              position: 'absolute',
              top: '0',
              left: '100%',
              marginLeft: '5px',
              zIndex: 10,
              background: 'white',
              border: '1px solid #ccc',
              borderRadius: '4px',
              padding: '8px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <input
                type="range"
                min="5"
                max="50"
                value={drawingState.eraserSize}
                onChange={handleEraserSizeChange}
                style={{ width: '80px' }}
              />
              <div style={{ fontSize: '12px', textAlign: 'center' }}>{drawingState.eraserSize}px</div>
            </div>
          )}
        </div>

        {/* Text with hover slider */}
        <div
          style={{ position: 'relative', display: 'block', width: '100%' }}
          onMouseEnter={handleTextSliderEnter}
          onMouseLeave={handleTextSliderLeave}
        >
          <button
            className={drawingState.tool === 'text' ? 'selected' : ''}
            onClick={() => handleToolChange('text')}
            style={{
              padding: '8px 12px',
              margin: '2px 0',
              border: drawingState.tool === 'text' ? '2px solid #0078d4' : '1px solid #ccc',
              borderRadius: '4px',
              background: drawingState.tool === 'text' ? '#e6f3ff' : 'white',
              cursor: 'pointer',
              width: '100%',
              textAlign: 'left'
            }}
          >
            📝 Text
          </button>
          {showTextSlider && (
            <div style={{
              position: 'absolute',
              top: '0',
              left: '100%',
              marginLeft: '5px',
              zIndex: 10,
              background: 'white',
              border: '1px solid #ccc',
              borderRadius: '4px',
              padding: '8px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}>
              <input
                type="range"
                min="10"
                max="72"
                value={drawingState.fontSize}
                onChange={handleFontSizeChange}
                style={{ width: '80px' }}
              />
              <div style={{ fontSize: '12px', textAlign: 'center' }}>{drawingState.fontSize}px</div>
            </div>
          )}
        </div>
      </div>

      {/* Color Picker */}
      <div className="tool-group">
        <label style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '5px' }}>Color:</label>
        <input
          type="color"
          value={drawingState.color}
          onChange={(e) => handleColorChange(e.target.value)}
          style={{
            width: '100%',
            height: '40px',
            margin: '2px 0',
            border: '1px solid #ccc',
            borderRadius: '4px',
            cursor: 'pointer'
          }}
        />
      </div>

      {/* Undo/Redo */}
      <div className="tool-group">
        <label style={{ fontSize: '14px', fontWeight: 'bold', marginBottom: '5px' }}>Actions:</label>
        <button onClick={handleUndo} style={{ padding: '8px 12px', margin: '2px 0', border: '1px solid #ccc', borderRadius: '4px', background: 'white', cursor: 'pointer', width: '100%' }}>↩️ Undo</button>
        <button onClick={handleRedo} style={{ padding: '8px 12px', margin: '2px 0', border: '1px solid #ccc', borderRadius: '4px', background: 'white', cursor: 'pointer', width: '100%' }}>↪️ Redo</button>
      </div>
      {/* Clear */}
      <div className="tool-group">
        <button
          onClick={handleClear}
          style={{
            padding: '8px 12px',
            margin: '2px 0',
            border: '1px solid #d13438',
            borderRadius: '4px',
            background: '#f8d7da',
            color: '#721c24',
            cursor: 'pointer',
            fontWeight: 'bold',
            width: '100%'
          }}
        >
          🗑️ Clear All
        </button>
      </div>
    </div>
  )
}